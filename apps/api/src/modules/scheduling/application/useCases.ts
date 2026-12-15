import type { Clock } from '../../../platform/clock'
import { DomainError, isBookingCodeCollision } from '../../../platform/errors'
import type { EventBus } from '../../../platform/events'
import type { EnrollmentPort } from '../../enrollment'
import { generateBookingCode } from '../domain/bookingCode'
import { overlaps } from '../domain/interval'
import { assertBlockCreatable, assertBookable, assertCancellable, assertCancellableByCoach, horizonEnd, type Block, type Booking } from '../domain/rules'
import type { SchedulingRepository } from './ports'

export interface SchedulingDeps {
  repo: SchedulingRepository
  enrollment: EnrollmentPort
  clock: Clock
  bus: EventBus
}

const MAX_BLOCKS_PER_REQUEST = 200
const MAX_RANGE_DAYS = 62
const DAY_MS = 86_400_000

export function createSchedulingUseCases({ repo, enrollment, clock, bus }: SchedulingDeps) {
  async function coachNameOf(coachId: string) {
    return (await enrollment.getCoach(coachId))?.name ?? 'Your coach'
  }

  const sessionView = (booking: Booking, block: Block, coachName: string) => ({
    id: booking.id, code: booking.code, status: booking.status, startsAt: block.startsAt, endsAt: block.endsAt,
    cancelledAt: booking.cancelledAt, coach: { id: block.coachId, name: coachName },
  })

  async function publishSessionEvent(
    event: { type: 'SessionBooked' } | { type: 'SessionCancelled'; cancelledBy: 'student' | 'coach' },
    booking: Booking,
    block: Block,
    coachName: string,
  ) {
    await bus.publish({
      ...event,
      bookingId: booking.id,
      code: booking.code,
      studentId: booking.studentId,
      coachId: block.coachId,
      coachName,
      startsAt: block.startsAt.toISOString(),
      endsAt: block.endsAt.toISOString(),
      occurredAt: clock.now().toISOString(),
    })
  }

  function assertRange(from: Date, to: Date) {
    if (to <= from || to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) {
      throw new DomainError('VALIDATION_ERROR', `The range must be positive and at most ${MAX_RANGE_DAYS} days.`)
    }
  }

  return {
    async createBlocks(coachId: string, items: { startsAt: Date; durationMinutes: number }[]) {
      if (items.length === 0 || items.length > MAX_BLOCKS_PER_REQUEST) {
        throw new DomainError('VALIDATION_ERROR', `Send between 1 and ${MAX_BLOCKS_PER_REQUEST} blocks.`)
      }
      const now = clock.now()
      const blocks = items.map((i) => ({ startsAt: i.startsAt, endsAt: new Date(i.startsAt.getTime() + i.durationMinutes * 60_000) }))
      blocks.forEach((b) => assertBlockCreatable(b, now))
      const sorted = [...blocks].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      for (let i = 1; i < sorted.length; i++) {
        if (overlaps(sorted[i - 1]!, sorted[i]!)) throw new DomainError('BLOCK_OVERLAP', 'Two of the new blocks overlap each other.')
      }
      // The exclusion constraint is the backstop for races with other requests.
      return repo.transaction((tx) => tx.insertBlocks(coachId, sorted))
    },

    async deleteBlock(coachId: string, blockId: string) {
      await repo.transaction(async (tx) => {
        const block = await tx.lockBlock(blockId)
        if (!block || block.coachId !== coachId) throw new DomainError('NOT_FOUND', 'Block not found.')
        if (await tx.activeBookingForBlock(blockId)) throw new DomainError('BLOCK_HAS_BOOKING', "This block has a booking and can't be deleted.")
        await tx.softDeleteBlock(blockId, clock.now())
      })
    },

    async listFreeSlots(coachId: string, from: Date, to: Date) {
      assertRange(from, to)
      const now = clock.now()
      const end = horizonEnd(now)
      const blocks = await repo.listFreeBlocks(coachId, from, to > end ? end : to, now)
      return blocks.map((b) => ({
        blockId: b.id, startsAt: b.startsAt, endsAt: b.endsAt,
        durationMinutes: Math.round((b.endsAt.getTime() - b.startsAt.getTime()) / 60_000),
      }))
    },

    async listCoachBlocks(coachId: string, from: Date, to: Date) {
      assertRange(from, to)
      const blocks = await repo.listCoachBlocks(coachId, from, to)
      const names = await enrollment.getNames(blocks.flatMap((b) => (b.booking ? [b.booking.studentId] : [])))
      return blocks.map((b) => ({
        id: b.id, startsAt: b.startsAt, endsAt: b.endsAt,
        booking: b.booking ? { id: b.booking.id, code: b.booking.code, studentName: names.get(b.booking.studentId) ?? 'Student' } : null,
      }))
    },

    async bookSession(studentId: string, blockId: string) {
      const eligibility = await enrollment.canBook(studentId)
      if (!eligibility.allowed) {
        if (eligibility.reason === 'SUSPENDED') throw new DomainError('STUDENT_SUSPENDED', "Your access is suspended, so you can't book new sessions.")
        throw new DomainError('NOT_FOUND', 'Student not found.')
      }
      let result: { booking: Booking; block: Block } | undefined
      for (let attempt = 0; attempt < 3 && !result; attempt++) {
        try {
          result = await repo.transaction(async (tx) => {
            await tx.lockStudent(studentId) // always student first, then block: no deadlocks
            const block = await tx.lockBlock(blockId)
            if (!block) throw new DomainError('NOT_FOUND', 'That time does not exist.')
            const now = clock.now()
            assertBookable({
              block, now,
              activeBooking: await tx.activeBookingForBlock(blockId),
              upcomingCount: await tx.countUpcomingBookings(studentId, now),
              overlappingSession: await tx.findOverlappingBooking(studentId, block.startsAt, block.endsAt),
            })
            const booking = await tx.insertBooking({ code: generateBookingCode(), blockId, studentId })
            return { booking, block }
          })
        } catch (err) {
          if (!isBookingCodeCollision(err) || attempt === 2) throw err
        }
      }
      if (!result) throw new Error('unreachable')
      const coachName = await coachNameOf(result.block.coachId)
      await publishSessionEvent({ type: 'SessionBooked' }, result.booking, result.block, coachName)
      return sessionView(result.booking, result.block, coachName)
    },

    async cancelSession(studentId: string, bookingId: string) {
      const { booking, block } = await repo.transaction(async (tx) => {
        const now = clock.now()
        const found = await tx.lockStudentBooking(bookingId, studentId)
        const block = found && (await tx.getBlock(found.blockId))
        if (!found || !block) throw new DomainError('NOT_FOUND', 'Session not found.')
        assertCancellable({ booking: found, block, now })
        return { booking: await tx.cancelBooking(bookingId, now), block }
      })
      const coachName = await coachNameOf(block.coachId)
      await publishSessionEvent({ type: 'SessionCancelled', cancelledBy: 'student' }, booking, block, coachName)
      return sessionView(booking, block, coachName)
    },

    /** The coach is unavailable, so the block is withdrawn too; otherwise the time would reopen to other students. */
    async cancelSessionAsCoach(coachId: string, bookingId: string) {
      const { booking, block } = await repo.transaction(async (tx) => {
        const now = clock.now()
        const found = await tx.lockCoachBooking(bookingId, coachId)
        const block = found && (await tx.getBlock(found.blockId))
        if (!found || !block) throw new DomainError('NOT_FOUND', 'Session not found.')
        assertCancellableByCoach({ booking: found, block, now })
        const booking = await tx.cancelBooking(bookingId, now)
        await tx.softDeleteBlock(block.id, now)
        return { booking, block }
      })
      const coachName = await coachNameOf(coachId)
      await publishSessionEvent({ type: 'SessionCancelled', cancelledBy: 'coach' }, booking, block, coachName)
      return sessionView(booking, block, coachName)
    },

    async listMyBookings(studentId: string, scope: 'upcoming' | 'all') {
      const rows = await repo.listBookingsForStudent(studentId, scope, clock.now())
      const names = await enrollment.getNames([...new Set(rows.map((r) => r.block.coachId))])
      return rows.map((r) => ({
        id: r.id, code: r.code, status: r.status, startsAt: r.block.startsAt, endsAt: r.block.endsAt,
        cancelledAt: r.cancelledAt, coach: { id: r.block.coachId, name: names.get(r.block.coachId) ?? 'Coach' },
      }))
    },
  }
}

export type SchedulingUseCases = ReturnType<typeof createSchedulingUseCases>
