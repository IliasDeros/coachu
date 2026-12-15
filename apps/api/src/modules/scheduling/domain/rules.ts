import { DomainError } from '../../../platform/errors'
import { overlaps, type Interval } from './interval'

export const MAX_UPCOMING_SESSIONS = 3
export const CANCELLATION_NOTICE_HOURS = 24
export const BOOKING_HORIZON_WEEKS = 8

const HOUR_MS = 3_600_000
export const horizonEnd = (now: Date) => new Date(now.getTime() + BOOKING_HORIZON_WEEKS * 7 * 24 * HOUR_MS)

export interface Block extends Interval {
  id: string
  coachId: string
  deletedAt: Date | null
}

export interface Booking {
  id: string
  code: string
  blockId: string
  studentId: string
  status: 'BOOKED' | 'CANCELLED'
  createdAt: Date
  cancelledAt: Date | null
}

export function assertBlockCreatable(block: Interval, now: Date): void {
  if (block.endsAt <= block.startsAt) throw new DomainError('VALIDATION_ERROR', 'A block must end after it starts.')
  if (block.startsAt <= now) throw new DomainError('BLOCK_IN_PAST', 'Availability must start in the future.')
  if (block.startsAt > horizonEnd(now)) throw new DomainError('BLOCK_BEYOND_HORIZON', `Availability can be published up to ${BOOKING_HORIZON_WEEKS} weeks ahead.`)
}

export function assertBookable(input: {
  block: Block
  now: Date
  activeBooking: Booking | null
  upcomingCount: number
  overlappingSession: Interval | null
}): void {
  const { block, now, activeBooking, upcomingCount, overlappingSession } = input
  if (block.startsAt <= now) throw new DomainError('SLOT_IN_PAST', 'That time has already started.')
  if (activeBooking) throw new DomainError('SLOT_TAKEN', 'Someone else booked this time first.')
  if (overlappingSession && overlaps(block, overlappingSession)) {
    throw new DomainError('SESSION_OVERLAP', 'You already have a session at that time.')
  }
  if (upcomingCount >= MAX_UPCOMING_SESSIONS) {
    throw new DomainError('SESSION_CAP_REACHED', `You already have ${MAX_UPCOMING_SESSIONS} upcoming sessions.`)
  }
}

/** A coach can cancel any session that has not started; the 24-hour notice applies to students only. */
export function assertCancellableByCoach(input: { booking: Booking; block: Block; now: Date }): void {
  const { booking, block, now } = input
  if (booking.status !== 'BOOKED') throw new DomainError('ALREADY_CANCELLED', 'This session is already cancelled.')
  if (block.startsAt <= now) throw new DomainError('SESSION_STARTED', 'This session has already started.')
}

export function assertCancellable(input: { booking: Booking; block: Block; now: Date }): void {
  const { booking, block, now } = input
  if (booking.status !== 'BOOKED') throw new DomainError('ALREADY_CANCELLED', 'This session is already cancelled.')
  const deadline = block.startsAt.getTime() - CANCELLATION_NOTICE_HOURS * HOUR_MS
  if (now.getTime() > deadline) {
    throw new DomainError('CANCELLATION_WINDOW_CLOSED', 'Sessions can only be cancelled online up to 24 hours before they start. Please call your coach.')
  }
}
