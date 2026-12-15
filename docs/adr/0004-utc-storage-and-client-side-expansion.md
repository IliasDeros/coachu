# 4. UTC storage and client-side recurrence expansion

## Context

Coaches and students are in Toronto, Vancouver and Paris, and recurring availability must keep the same wall-clock time across daylight saving changes.

## Decision

Every instant is stored as `timestamptz` in UTC and travels as a UTC ISO string. Each profile stores an IANA zone. Recurring availability is expanded in the browser, per local day in the coach's zone with `@date-fns/tz`, into explicit UTC instants; the API never sees a recurrence rule.

## Consequences

The API stays simple and zone-free, and DST is handled where the zone is known. Pure-logic tests cover DST dates. A recurrence is not stored, so editing a series later is a next step. Offsets are never hard-coded in tests, because tz databases change (British Columbia has moved to permanent daylight time in recent releases).
