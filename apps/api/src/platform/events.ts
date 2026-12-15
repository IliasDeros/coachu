export interface SessionEventBase {
  bookingId: string
  code: string
  studentId: string
  coachId: string
  coachName: string
  startsAt: string
  endsAt: string
  occurredAt: string
}

export type DomainEvent =
  | ({ type: 'SessionBooked' } & SessionEventBase)
  | ({ type: 'SessionCancelled'; cancelledBy: 'student' | 'coach' } & SessionEventBase)

export type EventType = DomainEvent['type']
export type EventOf<T extends EventType> = Extract<DomainEvent, { type: T }>

export interface EventBus {
  publish(event: DomainEvent): Promise<void>
  subscribe<T extends EventType>(type: T, handler: (event: EventOf<T>) => Promise<void>): void
}

type Logger = { error: (obj: unknown, msg?: string) => void }

/**
 * Handlers run sequentially and are awaited (deterministic tests). A failing
 * handler is logged and never fails the caller: a notification problem must not
 * fail a booking.
 */
export class InProcessEventBus implements EventBus {
  private handlers = new Map<EventType, Array<(e: never) => Promise<void>>>()
  constructor(private logger: Logger = console) {}

  subscribe<T extends EventType>(type: T, handler: (event: EventOf<T>) => Promise<void>): void {
    const list = this.handlers.get(type) ?? []
    list.push(handler as (e: never) => Promise<void>)
    this.handlers.set(type, list)
  }

  async publish(event: DomainEvent): Promise<void> {
    for (const handler of this.handlers.get(event.type) ?? []) {
      try {
        await handler(event as never)
      } catch (err) {
        this.logger.error({ err, event: event.type }, 'event handler failed')
      }
    }
  }
}
