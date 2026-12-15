# 2. Database-enforced invariants

## Context

Double bookings and overlapping availability are the failures the business cares most about. Application checks alone lose races between concurrent requests.

## Decision

The database is the guarantee; application checks only give friendly errors. A partial unique index allows one `BOOKED` row per block. A GiST exclusion constraint (`btree_gist`) forbids overlapping live blocks of one coach, using half-open ranges so touching blocks are fine. A check constraint requires positive length. The 3-session cap and the student-overlap rule cannot be expressed as constraints, so they run under a per-student `pg_advisory_xact_lock` in the booking transaction. Block creation takes a per-coach advisory lock too, because two concurrent overlapping inserts can otherwise deadlock inside the exclusion check.

## Consequences

Prisma cannot express these constraints, so they live in a hand-written migration with a `down.sql` for manual rollback, and locks use raw queries. Concurrency tests (10 parallel bookings, 5 parallel cap bookings, overlapping blocks, book versus delete) prove the guarantees against a real Postgres.
