import type { DomainEvent } from '../../../platform/events'
import type { NotificationChannel } from '../domain/notification'

const payloadOf = (e: Extract<DomainEvent, { type: 'SessionBooked' | 'SessionCancelled' }>) => ({
  ...('cancelledBy' in e ? { cancelledBy: e.cancelledBy } : {}),
  bookingId: e.bookingId, code: e.code, coachId: e.coachId, coachName: e.coachName,
  startsAt: e.startsAt, endsAt: e.endsAt, occurredAt: e.occurredAt,
})

export const onSessionBooked = (channel: NotificationChannel) => (e: Extract<DomainEvent, { type: 'SessionBooked' }>) =>
  channel.send({ userId: e.studentId, type: 'SESSION_BOOKED', payload: payloadOf(e) })

export const onSessionCancelled = (channel: NotificationChannel) => (e: Extract<DomainEvent, { type: 'SessionCancelled' }>) =>
  channel.send({ userId: e.studentId, type: 'SESSION_CANCELLED', payload: payloadOf(e) })
