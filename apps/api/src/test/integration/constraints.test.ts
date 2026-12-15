import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { DomainError, isBookingCodeCollision, isExclusionViolation, isUniqueViolation } from '../../platform/errors'
import { PrismaSchedulingRepository } from '../../modules/scheduling/infra/prismaSchedulingRepository'
import { createBlock, createCoach, createStudent, testPrisma, truncate } from '../helpers'

const db = testPrisma()
const T = (iso: string) => new Date(iso)
beforeEach(() => truncate(db))
afterAll(() => db.$disconnect())

describe('partial unique index booking_one_active_per_block', () => {
  it('rejects a second BOOKED row, accepts one after the first is CANCELLED', async () => {
    const coach = await createCoach(db), s1 = await createStudent(db), s2 = await createStudent(db)
    const block = await createBlock(db, coach.id, T('2027-02-01T15:00Z'))
    const first = await db.booking.create({ data: { code: 'aaaaaaaa', blockId: block.id, studentId: s1.id } })
    const err = await db.booking.create({ data: { code: 'bbbbbbbb', blockId: block.id, studentId: s2.id } }).catch((e) => e)
    expect(isUniqueViolation(err)).toBe(true)
    expect(isBookingCodeCollision(err)).toBe(false)
    await db.booking.update({ where: { id: first.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } })
    await expect(db.booking.create({ data: { code: 'cccccccc', blockId: block.id, studentId: s2.id } })).resolves.toBeTruthy()
  })
})

describe('exclusion constraint availability_no_overlap', () => {
  it('rejects an overlapping live block', async () => {
    const c = await createCoach(db)
    await createBlock(db, c.id, T('2027-02-01T15:00Z'), 60)
    const err = await createBlock(db, c.id, T('2027-02-01T15:30Z'), 60).catch((e) => e)
    expect(isExclusionViolation(err)).toBe(true)
  })
  it('allows adjacent 75 min then 15 min', async () => {
    const c = await createCoach(db)
    await createBlock(db, c.id, T('2027-02-01T13:00Z'), 75)
    await expect(createBlock(db, c.id, T('2027-02-01T14:15Z'), 15)).resolves.toBeTruthy()
  })
  it('ignores soft-deleted blocks', async () => {
    const c = await createCoach(db)
    const b = await createBlock(db, c.id, T('2027-02-01T15:00Z'))
    await db.availabilityBlock.update({ where: { id: b.id }, data: { deletedAt: new Date() } })
    await expect(createBlock(db, c.id, T('2027-02-01T15:00Z'))).resolves.toBeTruthy()
  })
  it('lets different coaches overlap', async () => {
    const a = await createCoach(db), b = await createCoach(db)
    await createBlock(db, a.id, T('2027-02-01T15:00Z'))
    await expect(createBlock(db, b.id, T('2027-02-01T15:00Z'))).resolves.toBeTruthy()
  })
})

describe('check constraint block_positive_length', () => {
  it('rejects endsAt <= startsAt', async () => {
    const c = await createCoach(db)
    await expect(db.availabilityBlock.create({ data: { coachId: c.id, startsAt: T('2027-02-01T15:00Z'), endsAt: T('2027-02-01T15:00Z') } })).rejects.toBeTruthy()
  })
})

describe('error mapping', () => {
  it('maps the exclusion violation to BLOCK_OVERLAP through the repository', async () => {
    const c = await createCoach(db)
    await createBlock(db, c.id, T('2027-02-01T15:00Z'))
    const repo = new PrismaSchedulingRepository(db)
    const err = await repo.transaction((tx) => tx.insertBlocks(c.id, [{ startsAt: T('2027-02-01T15:30Z'), endsAt: T('2027-02-01T16:30Z') }])).catch((e) => e)
    expect(err).toBeInstanceOf(DomainError)
    expect(err.code).toBe('BLOCK_OVERLAP')
  })
  it('maps the unique-index violation to SLOT_TAKEN through the repository', async () => {
    const c = await createCoach(db), s1 = await createStudent(db), s2 = await createStudent(db)
    const block = await createBlock(db, c.id, T('2027-02-01T15:00Z'))
    await db.booking.create({ data: { code: 'aaaaaaaa', blockId: block.id, studentId: s1.id } })
    const repo = new PrismaSchedulingRepository(db)
    const err = await repo.transaction((tx) => tx.insertBooking({ code: 'dddddddd', blockId: block.id, studentId: s2.id })).catch((e) => e)
    expect(err).toBeInstanceOf(DomainError)
    expect(err.code).toBe('SLOT_TAKEN')
  })
})
