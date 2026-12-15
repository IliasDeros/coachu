// In-memory fakes for unit tests. A mutex stands in for the database locks.
import { generateBookingCode } from '../domain/bookingCode'
import type { Interval } from '../domain/interval'
import { overlaps } from '../domain/interval'
import type { Block, Booking } from '../domain/rules'
import type { BookingWithBlock, SchedulingRepository, SchedulingTx } from '../application/ports'
import { DomainError } from '../../../platform/errors'
import type { EventBus, DomainEvent, EventOf, EventType } from '../../../platform/events'
import type { EnrollmentPort } from '../../enrollment'

export class InMemorySchedulingRepository implements SchedulingRepository {
  blocks: Block[] = []
  bookings: Booking[] = []
  private chain: Promise<unknown> = Promise.resolve()
  private seq = 0
  private id = () => `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`

  async transaction<T>(work: (tx: SchedulingTx) => Promise<T>): Promise<T> {
    const run = this.chain.then(() => work(this.tx()))
    this.chain = run.catch(() => undefined)
    return run
  }

  addBlock(coachId: string, startsAt: Date, endsAt: Date): Block {
    const b: Block = { id: this.id(), coachId, startsAt, endsAt, deletedAt: null }
    this.blocks.push(b)
    return b
  }

  private blockOf = (id: string) => this.blocks.find((b) => b.id === id) ?? null

  private tx(): SchedulingTx {
    return {
      lockStudent: async () => {},
      lockBlock: async (id) => {
        const b = this.blockOf(id)
        return b && !b.deletedAt ? b : null
      },
      lockStudentBooking: async (id, studentId) => this.bookings.find((b) => b.id === id && b.studentId === studentId) ?? null,
      lockCoachBooking: async (id, coachId) => this.bookings.find((b) => b.id === id && this.blockOf(b.blockId)?.coachId === coachId) ?? null,
      getBlock: async (id) => this.blockOf(id),
      activeBookingForBlock: async (blockId) => this.bookings.find((b) => b.blockId === blockId && b.status === 'BOOKED') ?? null,
      countUpcomingBookings: async (studentId, now) =>
        this.bookings.filter((b) => b.studentId === studentId && b.status === 'BOOKED' && this.blockOf(b.blockId)!.startsAt > now).length,
      findOverlappingBooking: async (studentId, startsAt, endsAt) => {
        for (const b of this.bookings) {
          if (b.studentId !== studentId || b.status !== 'BOOKED') continue
          const blk = this.blockOf(b.blockId)!
          if (overlaps(blk, { startsAt, endsAt })) return { ...b, startsAt: blk.startsAt, endsAt: blk.endsAt }
        }
        return null
      },
      insertBooking: async ({ blockId, studentId }) => {
        if (this.bookings.some((b) => b.blockId === blockId && b.status === 'BOOKED')) throw new DomainError('SLOT_TAKEN', 'taken')
        const b: Booking = { id: this.id(), code: generateBookingCode(), blockId, studentId, status: 'BOOKED', createdAt: new Date(), cancelledAt: null }
        this.bookings.push(b)
        return b
      },
      cancelBooking: async (id, at) => {
        const b = this.bookings.find((x) => x.id === id)!
        b.status = 'CANCELLED'
        b.cancelledAt = at
        return b
      },
      softDeleteBlock: async (id, at) => {
        this.blockOf(id)!.deletedAt = at
      },
      insertBlocks: async (coachId, items) => {
        const live = this.blocks.filter((b) => b.coachId === coachId && !b.deletedAt)
        if (items.some((i) => live.some((b) => overlaps(b, i)))) throw new DomainError('BLOCK_OVERLAP', 'overlap')
        return items.map((i) => this.addBlock(coachId, i.startsAt, i.endsAt))
      },
    }
  }

  async listFreeBlocks(coachId: string, from: Date, to: Date, now: Date) {
    const start = from > now ? from : now
    return this.blocks
      .filter((b) => b.coachId === coachId && !b.deletedAt && b.startsAt >= start && b.startsAt < to && !this.bookings.some((k) => k.blockId === b.id && k.status === 'BOOKED'))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  }
  async listCoachBlocks(coachId: string, from: Date, to: Date) {
    return this.blocks
      .filter((b) => b.coachId === coachId && !b.deletedAt && b.startsAt >= from && b.startsAt < to)
      .map((b) => ({ ...b, booking: this.bookings.find((k) => k.blockId === b.id && k.status === 'BOOKED') ?? null }))
  }
  async listBookingsForStudent(studentId: string, scope: 'upcoming' | 'all', now: Date): Promise<BookingWithBlock[]> {
    return this.bookings
      .filter((b) => b.studentId === studentId)
      .map((b) => ({ ...b, block: this.blockOf(b.blockId)! }))
      .filter((b) => scope === 'all' || (b.status === 'BOOKED' && b.block.startsAt > now))
  }
}

export class FakeEnrollment implements EnrollmentPort {
  suspended = new Set<string>()
  coaches = new Map<string, { id: string; name: string; timezone: string }>()
  students = new Map<string, string>()
  async canBook(id: string) {
    if (!this.students.has(id)) return { allowed: false as const, reason: 'NOT_FOUND' as const }
    return this.suspended.has(id) ? { allowed: false as const, reason: 'SUSPENDED' as const } : { allowed: true as const }
  }
  async getCoach(id: string) { return this.coaches.get(id) ?? null }
  async listCoaches() { return [...this.coaches.values()] }
  async getNames(ids: string[]) {
    return new Map(ids.map((id) => [id, this.students.get(id) ?? this.coaches.get(id)?.name ?? 'Unknown'] as const))
  }
}

export class RecordingBus implements EventBus {
  events: DomainEvent[] = []
  async publish(e: DomainEvent) { this.events.push(e) }
  subscribe<T extends EventType>(_t: T, _h: (e: EventOf<T>) => Promise<void>) {}
}

export type { Interval }
