import type { Interval } from '../domain/interval'
import type { Block, Booking } from '../domain/rules'

export interface SchedulingTx {
  lockStudent(studentId: string): Promise<void>
  lockBlock(blockId: string): Promise<Block | null>
  /** Locks the booking only if it belongs to the student. */
  lockStudentBooking(bookingId: string, studentId: string): Promise<Booking | null>
  /** Locks the booking only if its block belongs to the coach. */
  lockCoachBooking(bookingId: string, coachId: string): Promise<Booking | null>
  getBlock(blockId: string): Promise<Block | null>
  activeBookingForBlock(blockId: string): Promise<Booking | null>
  countUpcomingBookings(studentId: string, now: Date): Promise<number>
  findOverlappingBooking(studentId: string, startsAt: Date, endsAt: Date): Promise<(Booking & Interval) | null>
  insertBooking(input: { code: string; blockId: string; studentId: string }): Promise<Booking>
  cancelBooking(bookingId: string, at: Date): Promise<Booking>
  softDeleteBlock(blockId: string, at: Date): Promise<void>
  insertBlocks(coachId: string, blocks: { startsAt: Date; endsAt: Date }[]): Promise<Block[]>
}

export type BookingWithBlock = Booking & { block: Block }

export interface SchedulingRepository {
  transaction<T>(work: (tx: SchedulingTx) => Promise<T>): Promise<T>
  listFreeBlocks(coachId: string, from: Date, to: Date, now: Date): Promise<Block[]>
  listCoachBlocks(coachId: string, from: Date, to: Date): Promise<(Block & { booking: Booking | null })[]>
  listBookingsForStudent(studentId: string, scope: 'upcoming' | 'all', now: Date): Promise<BookingWithBlock[]>
}
