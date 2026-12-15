import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { buildTestApp, createBlock, createCoach, createStudent, DAY, HOUR, NOW, testPrisma, truncate } from '../helpers'

const db = testPrisma()
beforeEach(() => truncate(db))
afterAll(() => db.$disconnect())
const at = (ms: number) => new Date(NOW.getTime() + ms)

type App = Awaited<ReturnType<typeof buildTestApp>>['app']
const book = (app: App, auth: string, blockId: string) =>
  app.inject({ method: 'POST', url: '/api/v1/bookings', headers: { authorization: auth }, payload: { blockId } })
const tally = (rs: { statusCode: number; json: () => { code?: string } }[]) => ({
  ok: rs.filter((r) => r.statusCode === 201).length,
  codes: rs.filter((r) => r.statusCode !== 201).map((r) => r.json().code),
})

describe('concurrency guarantees (real Postgres)', () => {
  it('10 students book the same block: exactly one wins', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db)
    const block = await createBlock(db, coach.id, at(2 * DAY))
    const students = await Promise.all(Array.from({ length: 10 }, (_, i) => createStudent(db, `S${i}`)))
    const results = await Promise.all(students.map((s) => book(app, s.auth, block.id)))
    const { ok, codes } = tally(results)
    expect(ok).toBe(1)
    expect(codes).toEqual(Array(9).fill('SLOT_TAKEN'))
    expect(await db.booking.count({ where: { blockId: block.id, status: 'BOOKED' } })).toBe(1)
  })

  it('one student with 2 sessions books 5 blocks at once: ends at exactly 3', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db), student = await createStudent(db)
    const mk = (d: number) => createBlock(db, coach.id, at(d * DAY))
    for (const d of [2, 3]) await book(app, student.auth, (await mk(d)).id)
    const fresh = await Promise.all([4, 5, 6, 7, 8].map(mk))
    const { ok, codes } = tally(await Promise.all(fresh.map((b) => book(app, student.auth, b.id))))
    expect(ok).toBe(1)
    expect(codes).toEqual(Array(4).fill('SESSION_CAP_REACHED'))
    expect(await db.booking.count({ where: { studentId: student.id, status: 'BOOKED' } })).toBe(3)
  })

  it('one student books two overlapping blocks of different coaches at once: exactly one wins', async () => {
    const { app } = await buildTestApp()
    const c1 = await createCoach(db), c2 = await createCoach(db), student = await createStudent(db)
    const b1 = await createBlock(db, c1.id, at(2 * DAY)), b2 = await createBlock(db, c2.id, at(2 * DAY + 30 * 60_000))
    const { ok, codes } = tally(await Promise.all([book(app, student.auth, b1.id), book(app, student.auth, b2.id)]))
    expect(ok).toBe(1)
    expect(codes).toEqual(['SESSION_OVERLAP'])
  })

  it('two overlapping block-create requests at once: exactly one wins', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db)
    const create = (startsAt: Date) =>
      app.inject({ method: 'POST', url: '/api/v1/coaches/me/blocks', headers: { authorization: coach.auth }, payload: { blocks: [{ startsAt: startsAt.toISOString(), durationMinutes: 60 }] } })
    const { ok, codes } = tally(await Promise.all([create(at(2 * DAY)), create(at(2 * DAY + 30 * 60_000))]))
    expect(ok).toBe(1)
    expect(codes).toEqual(['BLOCK_OVERLAP'])
  })

  it('booking a block while it is deleted never yields both outcomes', async () => {
    const { app } = await buildTestApp()
    const coach = await createCoach(db), student = await createStudent(db)
    for (let i = 0; i < 5; i++) {
      const block = await createBlock(db, coach.id, at((2 + i) * DAY + HOUR))
      const [b, d] = await Promise.all([
        book(app, student.auth, block.id),
        app.inject({ method: 'DELETE', url: `/api/v1/coaches/me/blocks/${block.id}`, headers: { authorization: coach.auth } }),
      ])
      const booked = b.statusCode === 201, deleted = d.statusCode === 204
      expect(booked !== deleted).toBe(true)
      if (booked) expect(d.json().code).toBe('BLOCK_HAS_BOOKING')
      else expect(b.json().code).toBe('NOT_FOUND')
      await truncate(db)
      Object.assign(coach, await createCoach(db)); Object.assign(student, await createStudent(db))
    }
  })
})
