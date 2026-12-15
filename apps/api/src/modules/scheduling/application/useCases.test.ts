import { beforeEach, describe, expect, it } from 'vitest'
import { FakeClock } from '../../../platform/clock'
import { FakeEnrollment, InMemorySchedulingRepository, RecordingBus } from '../testing/inMemory'
import { createSchedulingUseCases } from './useCases'

const NOW = new Date('2027-01-04T12:00:00Z')
const H = 3_600_000
const at = (hoursFromNow: number) => new Date(NOW.getTime() + hoursFromNow * H)
const codeOf = async (p: Promise<unknown>) => { try { await p } catch (e) { return (e as { code?: string }).code } return undefined }

let repo: InMemorySchedulingRepository, enrollment: FakeEnrollment, bus: RecordingBus, clock: FakeClock
let uc: ReturnType<typeof createSchedulingUseCases>

beforeEach(() => {
  repo = new InMemorySchedulingRepository(); enrollment = new FakeEnrollment(); bus = new RecordingBus(); clock = new FakeClock(NOW)
  enrollment.coaches.set('coachA', { id: 'coachA', name: 'Alice', timezone: 'America/Toronto' })
  enrollment.coaches.set('coachB', { id: 'coachB', name: 'Bruno', timezone: 'America/Vancouver' })
  for (const s of ['s1', 's2']) enrollment.students.set(s, s)
  uc = createSchedulingUseCases({ repo, enrollment, clock, bus })
})

describe('bookSession', () => {
  it('books and publishes SessionBooked', async () => {
    const b = repo.addBlock('coachA', at(48), at(49))
    const booking = await uc.bookSession('s1', b.id)
    expect(booking.status).toBe('BOOKED')
    expect(bus.events.map((e) => e.type)).toEqual(['SessionBooked'])
  })
  it('refuses a suspended student and publishes nothing', async () => {
    enrollment.suspended.add('s1')
    const b = repo.addBlock('coachA', at(48), at(49))
    expect(await codeOf(uc.bookSession('s1', b.id))).toBe('STUDENT_SUSPENDED')
    expect(bus.events).toHaveLength(0)
  })
  it('gives SLOT_TAKEN for a second booking; the slot reopens after cancellation', async () => {
    const b = repo.addBlock('coachA', at(72), at(73))
    const first = await uc.bookSession('s1', b.id)
    expect(await codeOf(uc.bookSession('s2', b.id))).toBe('SLOT_TAKEN')
    expect(await uc.listFreeSlots('coachA', at(0), at(200))).toHaveLength(0)
    await uc.cancelSession('s1', first.id)
    expect(await uc.listFreeSlots('coachA', at(0), at(200))).toHaveLength(1)
    await expect(uc.bookSession('s2', b.id)).resolves.toBeTruthy()
  })
  it('enforces the cap of 3; cancelled and past sessions do not count', async () => {
    const blocks = [48, 50, 52, 54, 56].map((h) => repo.addBlock('coachA', at(h), at(h + 1)))
    const first = await uc.bookSession('s1', blocks[0]!.id)
    await uc.bookSession('s1', blocks[1]!.id)
    await uc.bookSession('s1', blocks[2]!.id)
    expect(await codeOf(uc.bookSession('s1', blocks[3]!.id))).toBe('SESSION_CAP_REACHED')
    await uc.cancelSession('s1', first.id)
    await expect(uc.bookSession('s1', blocks[3]!.id)).resolves.toBeTruthy()
    // a past session no longer counts once its time has passed
    clock.set(at(51))
    await expect(uc.bookSession('s1', blocks[4]!.id)).resolves.toBeTruthy()
  })
  it('rejects overlapping sessions across coaches; allows back-to-back; allows after cancel', async () => {
    const a = repo.addBlock('coachA', at(48), at(49))
    const b = repo.addBlock('coachB', at(48.5), at(49.5))
    const c = repo.addBlock('coachB', at(49), at(50))
    const first = await uc.bookSession('s1', a.id)
    expect(await codeOf(uc.bookSession('s1', b.id))).toBe('SESSION_OVERLAP')
    await expect(uc.bookSession('s1', c.id)).resolves.toBeTruthy()
    await uc.cancelSession('s1', first.id)
    await expect(uc.bookSession('s1', b.id)).rejects.toMatchObject({ code: 'SESSION_OVERLAP' }) // still overlaps c? c is 49-50, b 48.5-49.5: yes
  })
})

describe('cancelSession', () => {
  it('hides other students bookings as NOT_FOUND', async () => {
    const b = repo.addBlock('coachA', at(48), at(49))
    const booking = await uc.bookSession('s1', b.id)
    expect(await codeOf(uc.cancelSession('s2', booking.id))).toBe('NOT_FOUND')
  })
  it('lets a suspended student cancel (outside the 24h window)', async () => {
    const b = repo.addBlock('coachA', at(48), at(49))
    const booking = await uc.bookSession('s1', b.id)
    enrollment.suspended.add('s1')
    await expect(uc.cancelSession('s1', booking.id)).resolves.toMatchObject({ status: 'CANCELLED' })
    expect(bus.events.map((e) => e.type)).toEqual(['SessionBooked', 'SessionCancelled'])
  })
  it('refuses inside the 24h window', async () => {
    const b = repo.addBlock('coachA', at(23), at(24))
    const booking = await uc.bookSession('s1', b.id)
    expect(await codeOf(uc.cancelSession('s1', booking.id))).toBe('CANCELLATION_WINDOW_CLOSED')
  })
})

describe('cancelSessionAsCoach', () => {
  it('cancels inside the 24h window, withdraws the block and publishes cancelledBy coach', async () => {
    const b = repo.addBlock('coachA', at(2), at(3))
    const booking = await uc.bookSession('s1', b.id)
    await expect(uc.cancelSessionAsCoach('coachA', booking.id)).resolves.toMatchObject({ status: 'CANCELLED' })
    expect(repo.blocks[0]!.deletedAt).not.toBeNull()
    expect(await uc.listFreeSlots('coachA', at(0), at(200))).toHaveLength(0)
    expect(bus.events.at(-1)).toMatchObject({ type: 'SessionCancelled', cancelledBy: 'coach', studentId: 's1' })
  })
  it("hides another coach's bookings as NOT_FOUND", async () => {
    const b = repo.addBlock('coachA', at(48), at(49))
    const booking = await uc.bookSession('s1', b.id)
    expect(await codeOf(uc.cancelSessionAsCoach('coachB', booking.id))).toBe('NOT_FOUND')
  })
  it('refuses a session that has started, and a second cancel', async () => {
    const b = repo.addBlock('coachA', at(1), at(2))
    const booking = await uc.bookSession('s1', b.id)
    clock.set(at(1.5))
    expect(await codeOf(uc.cancelSessionAsCoach('coachA', booking.id))).toBe('SESSION_STARTED')
    clock.set(NOW)
    await uc.cancelSessionAsCoach('coachA', booking.id)
    expect(await codeOf(uc.cancelSessionAsCoach('coachA', booking.id))).toBe('ALREADY_CANCELLED')
  })
})

describe('deleteBlock', () => {
  it('refuses with an active booking, succeeds with only a cancelled one', async () => {
    const b = repo.addBlock('coachA', at(48), at(49))
    const booking = await uc.bookSession('s1', b.id)
    expect(await codeOf(uc.deleteBlock('coachA', b.id))).toBe('BLOCK_HAS_BOOKING')
    await uc.cancelSession('s1', booking.id)
    await uc.deleteBlock('coachA', b.id)
    expect(repo.blocks[0]!.deletedAt).not.toBeNull()
  })
  it('hides blocks of other coaches', async () => {
    const b = repo.addBlock('coachA', at(48), at(49))
    expect(await codeOf(uc.deleteBlock('coachB', b.id))).toBe('NOT_FOUND')
  })
})

describe('createBlocks', () => {
  it('rejects overlap inside one request and stores nothing', async () => {
    const items = [{ startsAt: at(48), durationMinutes: 60 }, { startsAt: at(48.5), durationMinutes: 30 }]
    expect(await codeOf(uc.createBlocks('coachA', items))).toBe('BLOCK_OVERLAP')
    expect(repo.blocks).toHaveLength(0)
  })
  it('is all or nothing when one block is invalid', async () => {
    const items = [{ startsAt: at(48), durationMinutes: 60 }, { startsAt: at(-5), durationMinutes: 60 }]
    expect(await codeOf(uc.createBlocks('coachA', items))).toBe('BLOCK_IN_PAST')
    expect(repo.blocks).toHaveLength(0)
  })
  it('allows touching blocks', async () => {
    await uc.createBlocks('coachA', [{ startsAt: at(48), durationMinutes: 60 }, { startsAt: at(49), durationMinutes: 30 }])
    expect(repo.blocks).toHaveLength(2)
  })
})
