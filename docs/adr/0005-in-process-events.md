# 5. In-process events

## Context

Booking must notify the student without Scheduling knowing about notifications, and notification failures must never fail a booking.

## Decision

A typed in-process event bus. Scheduling publishes `SessionBooked` and `SessionCancelled` after the transaction commits. Handlers run sequentially and are awaited (deterministic tests); a handler error is logged and swallowed.

## Consequences

If the process crashes between commit and handler, a notification can be lost. A transactional outbox fixes this and is listed under next steps.
