# 1. Modular monolith with ports

## Context

The brief says enrollment will move to another system next year, notifications will be taken over by another team, and more cities may come. A microservice split now would be premature, but the seams must be real.

## Decision

One deployable API with three modules (Enrollment, Scheduling, Notifications) and a thin platform layer. Modules are split into domain, application and infra, and talk to each other only through the other module's `index.ts`: a port (`EnrollmentPort`, `NotificationChannel`) or an event. An ESLint `no-restricted-imports` rule enforces the boundary, and `domain/` may not import Fastify, Prisma or `infra/`.

## Consequences

Moving Enrollment out means writing one new adapter for `EnrollmentPort`. The database still has real foreign keys across modules (a documented trade-off), so those must be dropped at that point. Unit tests run against in-memory fakes of the ports.
