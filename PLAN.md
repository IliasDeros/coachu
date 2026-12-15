# coachU: implementation plan

Hand this file to an implementing agent. It is the single source of truth for the ChallengeU "Coaching Session Booking" take-home. Everything in it was decided in a design interview with the owner (Ilias). Where something is unspecified, make the smallest reasonable choice, write it into the README "Assumptions" section and do not ask.

## 0. Ground rules for the implementing agent

- **Do not run `git commit`, `git push` or create branches until the owner says so.** `git init` and staging are fine. Section 13 lists the commit boundaries to use *when told to commit*. The assignment says history must not be squashed.
- Conventional Commits (v1.0.0) by hand when committing, e.g. `feat(scheduling): enforce session cap`. No commitlint or husky (that is a documented next step).
- TypeScript `strict: true` everywhere. No `any` without a comment saying why.
- The assignment values **modularity, clear business rules, tests and explained decisions over feature count and visual polish**. When in doubt, cut UI polish, never cut tests or rule clarity.
- Library APIs and package names move. Before using Prisma, Clerk, orval, shadcn, TanStack Router, `fastify-type-provider-zod` and `@date-fns/tz`, read their current docs and adapt the snippets here. Intent matters more than exact syntax.
- Branding is **coachU** everywhere (header, titles, package scope `@coachu/*`, database `coachu`, README). Do not use the name or look of any third-party booking product, and no hero image. Use generic seed names (section 8).
- UI is English only. Translations are out of scope (say so in the README), but keep UI strings in one place (`apps/web/src/messages/strings.ts`).
- AI tools used, for the README: Claude (only).

## 1. Product summary (from the assignment, version 2.0)

ChallengeU coaches meet enrolled students for short one-on-one video sessions. Replace text messages and a shared spreadsheet with a booking product.

Roles:

| Role | Needs |
|---|---|
| Coach | Publish availability for the coming weeks in blocks of 30 or 60 min; never be booked twice at the same time |
| Student | Find a coach's open times for a given week, in their own time zone; book; see upcoming sessions; cancel |
| Enrollment team (`enrollment_admin`) | Register students; suspend or reactivate their access |

Business statements and how we honour each:

| Statement | Rule | Enforced by | Tested by |
|---|---|---|---|
| One coach, one student per session; two students must never get the same time | At most one active booking per block | Partial unique index on `Booking(blockId) WHERE status='BOOKED'`, plus a block row lock and an app-level check | HTTP concurrency test: 10 parallel bookings, exactly one wins |
| A coach's blocks must never overlap | No two live blocks of one coach overlap (half-open ranges, so 13:00-14:15 followed by 14:15-14:30 is fine) | `EXCLUDE USING gist` constraint, plus domain `overlaps()` | Integration + concurrency tests |
| No student holds more than 3 upcoming sessions | Count of `BOOKED` bookings whose block starts in the future must be < 3 before booking | Per-student advisory lock, then count and insert in one transaction | Unit + concurrent test (5 parallel bookings by one student with 2 existing ends at exactly 3) |
| A student cannot be in two places either (our assumption, the brief is silent) | A student cannot hold two active sessions whose times overlap, even with different coaches; back-to-back is fine | Same per-student advisory lock as the cap, then an overlap check against the student's active bookings in the same transaction (no DB constraint: booking times live on the block) | Unit tests + concurrency test: two overlapping blocks of different coaches booked at once, exactly one wins |
| A student may cancel up to 24h before; the time then opens for others | `now <= startsAt - 24h` else `CANCELLATION_WINDOW_CLOSED`; cancelling reopens the slot | Domain rule + status change (unique index frees the slot) | Unit boundary tests (exactly 24h ok, 24h minus 1 ms closed) |
| Suspended student can still see sessions but cannot book | Booking requires an active student; reads and cancels are unaffected | `EnrollmentPort.canBook` | Unit + HTTP |
| Enrollment is their data and will move to another system next year | Scheduling never touches enrollment internals | `EnrollmentPort` interface, module-boundary lint rule | Use-case tests run with an in-memory port |
| In-app messages now; SMS and email later, owned by another team | Notifications is a separate module behind a channel interface | `NotificationChannel` port, events from Scheduling | Handler tests |
| Coaches and students are in Toronto, Vancouver, Paris | UTC storage, IANA zone per profile, zone-aware UI | UTC ISO strings in the API, date-fns in the browser | Frontend pure-logic tests |

## 2. Decisions

| Area | Decision |
|---|---|
| Repo | pnpm workspaces monorepo: `apps/api`, `apps/web`. Node 24 LTS (`.nvmrc`, Docker). pnpm 10 via corepack |
| Backend | Fastify 5, Zod 4 + `fastify-type-provider-zod`, `@fastify/swagger` + `@fastify/swagger-ui`, Pino |
| DB | PostgreSQL 17 in Docker (pin 17; do not move to 18 without checking the data-volume path change). Prisma ORM; hand-edited SQL migration for constraints Prisma cannot express |
| Auth | Clerk (authentication only). Roles live in our DB. First login links the Clerk user to a pre-registered profile by verified email. No webhooks. `AUTH_MODE=dev` adapter for tests and keyless runs |
| API | REST under `/api/v1`. Zod is the source of truth, generating OpenAPI, which generates a typed React Query client via orval (`pnpm generate`). Swagger UI at `/docs` |
| Frontend | Vite, React 19, TypeScript, TanStack Router + Query, Tailwind, shadcn/ui, date-fns v4 + `@date-fns/tz` |
| Tests | Vitest in `apps/api` (unit, Prisma integration, `fastify.inject` HTTP, concurrency) and a few pure-logic Vitest tests in `apps/web`. No component or E2E tests |
| Ops | `docker compose up` starts `db`, `api` (migrate, seed if empty, serve) and `web` (Vite dev server with `/api` proxy) |
| Events | In-process typed event bus, published after commit. Outbox is a documented next step |
| Time | All instants are UTC. Recurring availability is expanded **in the browser** in the coach's zone; the API only receives explicit UTC instants |

Deviations from the design board that the agent must follow:
1. The 3-session cap uses a **per-student Postgres advisory lock** (`pg_advisory_xact_lock`) instead of `SELECT ... FOR UPDATE` on the student row. Reason: that row belongs to the Enrollment module, and Scheduling must not touch its tables.
2. Blocks are **soft-deleted** (`deletedAt`) so cancelled-booking history stays intact. The exclusion constraint ignores soft-deleted blocks.
3. Block creation takes `{startsAt, durationMinutes: 30 | 60}` so the 30/60 limit is an enum in the OpenAPI spec and the UI reads it from generated types. The domain stores `startsAt` and `endsAt` and accepts any positive length.
4. Added later by the owner: a student cannot hold two overlapping active sessions (`SESSION_OVERLAP`, section 6.5). It is a README assumption.

## 3. Repository layout

```
coachu/
  PLAN.md                      (this file; keep or remove, owner's call)
  README.md
  .env.example
  .nvmrc                       (24)
  package.json                 (private, workspaces scripts)
  pnpm-workspace.yaml
  tsconfig.base.json
  docker-compose.yml
  Dockerfile                   (one dev image used by api and web)
  .dockerignore
  docs/adr/0001-modular-monolith-and-ports.md
           0002-database-enforced-invariants.md
           0003-clerk-authn-db-roles.md
           0004-utc-storage-and-client-side-expansion.md
           0005-in-process-events.md
           0006-openapi-generated-client.md
  apps/
    api/
      package.json             (@coachu/api)
      tsconfig.json
      vitest.config.ts
      prisma/
        schema.prisma
        migrations/<ts>_init/migration.sql
        migrations/<ts>_constraints/migration.sql   (hand-written)
        migrations/<ts>_constraints/down.sql        (manual rollback, not run by Prisma)
        seed.ts
      scripts/generate-openapi.ts
      openapi.json             (generated, committed)
      src/
        main.ts                (composition root: real deps, listen)
        app.ts                 (buildApp(deps): used by main and tests)
        platform/
          config.ts            (env parsing with Zod; refuses AUTH_MODE=dev in production)
          clock.ts             (Clock port, SystemClock, FakeClock for tests)
          db.ts                (PrismaClient factory, transaction helper)
          events.ts            (EventBus port + InProcessEventBus)
          errors.ts            (DomainError, HTTP mapping, problem+json handler)
          auth/                (AuthVerifier port, clerk.ts, dev.ts, plugin.ts, guards.ts)
          openapi.ts
        modules/
          enrollment/
            index.ts           (public surface: EnrollmentPort, registerEnrollmentModule)
            domain/            (student.ts, errors.ts)
            application/       (registerStudent, suspend, reactivate, listStudents, resolveActor, updateTimezone)
            infra/             (prismaEnrollmentRepository.ts, http/routes.ts, http/schemas.ts)
          scheduling/
            index.ts           (registerSchedulingModule; exports event types)
            domain/            (rules.ts, interval.ts, errors.ts, events.ts, bookingCode.ts)
            application/       (ports.ts, createBlocks, deleteBlock, listFreeSlots, listCoachBlocks, bookSession, cancelSession, listMyBookings)
            infra/             (prismaSchedulingRepository.ts, http/routes.ts, http/schemas.ts)
          notifications/
            index.ts
            domain/            (notification.ts)
            application/       (onSessionBooked, onSessionCancelled, listNotifications, markRead)
            infra/             (inAppChannel.ts, prismaNotificationRepository.ts, http/routes.ts)
        test/
          globalSetup.ts       (creates coachu_test DB if missing, runs migrate deploy)
          helpers.ts           (buildTestApp, factories, truncate)
    web/
      package.json             (@coachu/web)
      vite.config.ts           (proxy /api to VITE_API_PROXY_TARGET, default http://localhost:3000)
      orval.config.ts
      components.json          (shadcn)
      src/
        main.tsx
        app/                   (router.tsx, providers.tsx, Shell.tsx, Header.tsx, guards.ts)
        api/                   (fetcher.ts = orval mutator, generated/*)
        auth/                  (AuthProvider.tsx, ClerkAuth.tsx, DevAuth.tsx, DevLogin.tsx, NotRegistered.tsx)
        time/                  (zone.ts, format.ts, ranges.ts, expandRecurring.ts, *.test.ts)
        messages/              (strings.ts, errors.ts, errors.test.ts)
        features/
          booking/             (BookingPage.tsx, CoachPicker.tsx, SlotCalendar.tsx, TimeButtons.tsx, ConfirmStep.tsx, Stepper.tsx)
          sessions/            (SessionsPage.tsx, SessionCard.tsx, CancelDialog.tsx)
          availability/        (AvailabilityPage.tsx, DayGrid.tsx, BlockDialog.tsx, RecurringDialog.tsx)
          students/            (StudentsPage.tsx, RegisterStudentDialog.tsx)
          messages/            (MessagesPage.tsx, UnreadBadge.tsx)
        components/ui/         (shadcn generated)
```

Boundary rule (enforce with `no-restricted-imports` or `eslint-plugin-boundaries`): code in `modules/X` may import from `modules/Y` only through `modules/Y/index.ts`, and may import `platform/*`. `domain/` imports nothing from `infra/`, Fastify or Prisma.

## 4. Tooling, scripts, environment

Root `package.json` scripts: `dev` (`pnpm -r --parallel dev`), `build`, `typecheck`, `lint`, `test` (`pnpm -r test`), `generate` (api openapi, then web orval), `db:migrate` (`prisma migrate dev`), `db:deploy`, `db:seed`, `db:reset`.

`apps/api` scripts: `dev` (`tsx watch src/main.ts`), `start` (`tsx src/main.ts`), `test` (`vitest run`), `openapi` (`tsx scripts/generate-openapi.ts`), `db:*` wrappers around Prisma.

`apps/web` scripts: `dev` (`vite --host`), `build`, `test` (`vitest run`), `generate` (`orval`).

`.env.example` (no real keys; the owner shares real Clerk dev keys privately with ChallengeU):

```
# Database (compose service name `db` is used inside containers)
POSTGRES_USER=coachu
POSTGRES_PASSWORD=coachu
POSTGRES_DB=coachu
DB_PORT=5432
DATABASE_URL=postgresql://coachu:coachu@localhost:5432/coachu
TEST_DATABASE_URL=postgresql://coachu:coachu@localhost:5432/coachu_test

# API
PORT=3000
LOG_LEVEL=info
NODE_ENV=development

# Auth: "clerk" (default) or "dev" (seeded user picker, NEVER for production)
AUTH_MODE=clerk
CLERK_PUBLISHABLE_KEY=pk_test_replace_me
CLERK_SECRET_KEY=sk_test_replace_me

# Web (Vite reads VITE_*)
VITE_CLERK_PUBLISHABLE_KEY=pk_test_replace_me
```

Compose maps `AUTH_MODE` to the web container's `VITE_AUTH_MODE`, and overrides `DATABASE_URL` to use host `db` inside containers.

Config module (`platform/config.ts`) parses env with Zod, fails fast with a readable message, and **throws if `NODE_ENV=production && AUTH_MODE=dev`**. In `clerk` mode it requires both Clerk keys.

## 5. Database

### 5.1 `schema.prisma` (adapt generator and datasource syntax to the current Prisma major)

Rules: every instant is `@db.Timestamptz(3)` (the exclusion constraint needs `timestamptz`); ids are UUIDs; emails are stored lowercase.

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql" }

enum Role { COACH STUDENT ENROLLMENT_ADMIN }
enum StudentStatus { ACTIVE SUSPENDED }
enum BookingStatus { BOOKED CANCELLED }
enum NotificationType { SESSION_BOOKED SESSION_CANCELLED }

// ===================== Enrollment module =====================
model User {
  id                String   @id @default(uuid()) @db.Uuid
  email             String   @unique              // lowercase
  name              String
  role              Role
  timezone          String   @default("America/Toronto")  // IANA
  timezoneConfirmed Boolean  @default(false)      // false: web adopts the browser zone once
  clerkUserId       String?  @unique
  createdAt         DateTime @default(now()) @db.Timestamptz(3)
  student           Student?
  coach             Coach?
  notifications     Notification[]
}

model Student {
  userId   String        @id @db.Uuid
  status   StudentStatus @default(ACTIVE)
  user     User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  bookings Booking[]
}

model Coach {
  userId String              @id @db.Uuid
  user   User                @relation(fields: [userId], references: [id], onDelete: Cascade)
  blocks AvailabilityBlock[]
}

// ===================== Scheduling module =====================
model AvailabilityBlock {
  id        String    @id @default(uuid()) @db.Uuid
  coachId   String    @db.Uuid
  startsAt  DateTime  @db.Timestamptz(3)
  endsAt    DateTime  @db.Timestamptz(3)
  deletedAt DateTime? @db.Timestamptz(3)
  createdAt DateTime  @default(now()) @db.Timestamptz(3)
  coach     Coach     @relation(fields: [coachId], references: [userId], onDelete: Restrict)
  bookings  Booking[]
  @@index([coachId, startsAt])
}

model Booking {
  id          String        @id @default(uuid()) @db.Uuid
  code        String        @unique              // 8 lowercase alphanumerics
  blockId     String        @db.Uuid
  studentId   String        @db.Uuid
  status      BookingStatus @default(BOOKED)
  createdAt   DateTime      @default(now()) @db.Timestamptz(3)
  cancelledAt DateTime?     @db.Timestamptz(3)
  block       AvailabilityBlock @relation(fields: [blockId], references: [id], onDelete: Restrict)
  student     Student           @relation(fields: [studentId], references: [userId], onDelete: Restrict)
  @@index([studentId, status])
  @@index([blockId])
}

// ===================== Notifications module =====================
model Notification {
  id        String           @id @default(uuid()) @db.Uuid
  userId    String           @db.Uuid
  type      NotificationType
  payload   Json
  readAt    DateTime?        @db.Timestamptz(3)
  createdAt DateTime         @default(now()) @db.Timestamptz(3)
  user      User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId, readAt])
}
```

Cross-module foreign keys are real (decision: simplicity). README trade-off: the modules are decoupled in code but coupled in the schema; moving Enrollment out later means replacing the adapter and dropping those FKs. Keep a comment banner per module in the schema file.

### 5.2 Hand-written migration (`prisma migrate dev --create-only --name constraints`, then edit the SQL)

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A block must have a positive length.
ALTER TABLE "AvailabilityBlock"
  ADD CONSTRAINT block_positive_length CHECK ("endsAt" > "startsAt");

-- A coach's live blocks never overlap. [) ranges: touching blocks are fine.
ALTER TABLE "AvailabilityBlock"
  ADD CONSTRAINT availability_no_overlap
  EXCLUDE USING gist ("coachId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE ("deletedAt" IS NULL);

-- At most one active booking per block (cancelled ones free the slot).
CREATE UNIQUE INDEX booking_one_active_per_block
  ON "Booking" ("blockId") WHERE "status" = 'BOOKED';
```

`down.sql` (documentation, run manually): drop the index and both constraints. After adding the migration, run `prisma migrate dev` once more and confirm Prisma reports **no drift**. If it tries to drop the partial index, keep the SQL as is and document the workaround in the README.

### 5.3 Error mapping for DB-level violations

- Prisma `P2002` on `Booking` insert: if the target is the `code` column, regenerate the code and retry up to 3 times; otherwise it is the partial unique index, so throw `SLOT_TAKEN`.
- Exclusion violation (Postgres `23P01`, constraint `availability_no_overlap`; Prisma usually surfaces it as a raw/unknown request error, so inspect the error's `meta`/`message`/cause for the code or constraint name): throw `BLOCK_OVERLAP`.
- The app-level checks run first for friendly errors. The DB constraints are the guarantee when requests race.

## 6. Backend

### 6.1 Platform

- `buildApp(deps)` takes `{ prisma, clock, bus, authVerifier, config }` and returns a configured Fastify instance. `main.ts` wires real deps; tests wire fakes. Register Zod validator and serializer compilers, `@fastify/swagger` with `jsonSchemaTransform`, and swagger UI at `/docs`.
- `GET /health` → `{ "status": "ok" }` (no auth, not versioned).
- Everything else is under `/api/v1` and requires authentication unless stated.
- Pino logging; redact `req.headers.authorization`.
- **Errors**: domain code throws `DomainError(code, message)`. One Fastify error handler maps to RFC 9457 `application/problem+json`:

```json
{ "type": "https://coachu.local/problems/SLOT_TAKEN", "title": "Slot taken", "status": 409,
  "detail": "Someone else booked this time first.", "code": "SLOT_TAKEN" }
```

Validation errors use `code: "VALIDATION_ERROR"`, status 400, plus an `errors` array of `{path, message}`.

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | No or invalid token |
| `NOT_REGISTERED` | 403 | Verified email has no profile (not registered by enrollment) |
| `FORBIDDEN` | 403 | Role or ownership check failed |
| `NOT_FOUND` | 404 | Unknown id (also used when a caller must not learn another user's resource exists) |
| `VALIDATION_ERROR` | 400 | Bad input |
| `SLOT_TAKEN` | 409 | Block already has an active booking |
| `SLOT_IN_PAST` | 409 | Block start is not in the future |
| `STUDENT_SUSPENDED` | 403 | Suspended student tried to book |
| `SESSION_CAP_REACHED` | 409 | Student already has 3 upcoming sessions |
| `SESSION_OVERLAP` | 409 | Student already has an active session overlapping this time |
| `CANCELLATION_WINDOW_CLOSED` | 409 | Less than 24h before start, or already started |
| `ALREADY_CANCELLED` | 409 | Booking is not active |
| `BLOCK_OVERLAP` | 409 | New block overlaps a live block of the same coach |
| `BLOCK_IN_PAST` | 422 | Block starts in the past |
| `BLOCK_BEYOND_HORIZON` | 422 | Block starts more than 8 weeks ahead |
| `BLOCK_HAS_BOOKING` | 409 | Cannot delete a block with an active booking |
| `EMAIL_TAKEN` | 409 | Student email already exists |

### 6.2 Auth and roles

Port:

```ts
interface AuthIdentity {
  provider: 'clerk' | 'dev';
  externalId?: string;                 // Clerk user id
  getVerifiedEmail(): Promise<string>; // lowercase
}
interface AuthVerifier { authenticate(req: FastifyRequest): Promise<AuthIdentity | null>; }
```

- **ClerkAuthVerifier**: register `@clerk/fastify` (`clerkPlugin`), read `getAuth(req).userId`. `getVerifiedEmail()` calls `clerkClient.users.getUser(userId)` and returns the primary email only if its verification status is verified. Only called when the Clerk id is not yet linked.
- **DevAuthVerifier** (`AUTH_MODE=dev`): `Authorization: Bearer dev:<email>`. Tests use it. Also expose `GET /api/v1/dev/users` (list of seeded users for the picker) **only in dev mode**.
- **Actor resolution** (Enrollment application service `resolveActor`): look up `User` by `clerkUserId`; if missing, get the verified email, find the user by email; none → 403 `NOT_REGISTERED`; found but already linked to a different Clerk id → 403 `NOT_REGISTERED`; otherwise store `clerkUserId` and continue. Dev identities skip linking. Result: `request.actor = { userId, role }`.
- Guards: `requireRole('coach' | 'student' | 'enrollment_admin', ...)` as route `preHandler`s. Ownership (student cancels only their own booking; coach deletes only their own block) is checked inside use cases; non-owner gets `NOT_FOUND`.
- Role is single-valued per user (`User.role`).

### 6.3 Events

```ts
type DomainEvent =
  | { type: 'SessionBooked';    bookingId; code; studentId; coachId; coachName; startsAt: string; endsAt: string; occurredAt: string }
  | { type: 'SessionCancelled'; bookingId; code; studentId; coachId; coachName; startsAt: string; endsAt: string; occurredAt: string };
interface EventBus { publish(e: DomainEvent): Promise<void>; subscribe<T extends DomainEvent['type']>(type: T, h: (e: Extract<DomainEvent,{type:T}>) => Promise<void>): void; }
```

`InProcessEventBus.publish` runs handlers sequentially and **catches and logs handler errors** (a notification failure must never fail a booking). It awaits handlers so tests are deterministic. Publish happens **after** the transaction commits. README next step: transactional outbox, because a crash between commit and handler can lose a message.

### 6.4 Enrollment module

Public surface (`modules/enrollment/index.ts`):

```ts
interface EnrollmentPort {
  canBook(studentId: string): Promise<{ allowed: true } | { allowed: false; reason: 'NOT_FOUND' | 'SUSPENDED' }>;
  getCoach(coachId: string): Promise<{ id: string; name: string; timezone: string } | null>;
  listCoaches(): Promise<{ id: string; name: string; timezone: string }[]>;
  getNames(userIds: string[]): Promise<Map<string, string>>;
}
```

Use cases: `resolveActor`, `getMe`, `updateTimezone`, `registerStudent` (creates `User(role STUDENT)` + `Student(ACTIVE)`, email lowercased, `EMAIL_TAKEN` on conflict), `suspend`, `reactivate` (both idempotent), `listStudents`.

Routes:

| Method and path | Role | Notes |
|---|---|---|
| `GET /api/v1/me` | any | `{ id, email, name, role, timezone, timezoneConfirmed, studentStatus? }` |
| `PATCH /api/v1/me` | any | body `{ timezone }` (validated IANA zone); sets `timezoneConfirmed=true` |
| `GET /api/v1/coaches` | student | `[{ id, name, timezone }]` (served via the port) |
| `GET /api/v1/students` | enrollment_admin | `[{ id, name, email, status }]` |
| `POST /api/v1/students` | enrollment_admin | body `{ name, email, timezone? }`, 201 |
| `POST /api/v1/students/:id/suspend` | enrollment_admin | 200 student |
| `POST /api/v1/students/:id/reactivate` | enrollment_admin | 200 student |

### 6.5 Scheduling module

Ports (`application/ports.ts`):

```ts
interface SchedulingTx {  // everything runs on one transaction
  lockStudent(studentId: string): Promise<void>;                 // pg_advisory_xact_lock(hashtextextended(id,0))
  lockBlock(blockId: string): Promise<Block | null>;             // SELECT ... FOR UPDATE WHERE deletedAt IS NULL
  lockBooking(bookingId: string): Promise<Booking | null>;       // SELECT ... FOR UPDATE
  activeBookingForBlock(blockId: string): Promise<Booking | null>;
  countUpcomingBookings(studentId: string, now: Date): Promise<number>; // BOOKED with block.startsAt > now
  findOverlappingBooking(studentId: string, startsAt: Date, endsAt: Date): Promise<Booking | null>; // BOOKED whose block overlaps [startsAt, endsAt)
  insertBooking(input): Promise<Booking>;
  cancelBooking(bookingId: string, at: Date): Promise<Booking>;
  softDeleteBlock(blockId: string, at: Date): Promise<void>;
  insertBlocks(coachId: string, blocks: {startsAt: Date; endsAt: Date}[]): Promise<Block[]>;
}
interface SchedulingRepository {
  transaction<T>(work: (tx: SchedulingTx) => Promise<T>): Promise<T>;
  listFreeBlocks(coachId: string, from: Date, to: Date, now: Date): Promise<Block[]>;
  listCoachBlocks(coachId: string, from: Date, to: Date): Promise<(Block & { booking: Booking | null })[]>;
  listBookingsForStudent(studentId: string, scope: 'upcoming' | 'all', now: Date): Promise<(Booking & { block: Block })[]>;
}
```

Provide a Prisma implementation (`$transaction(async tx => ...)` with `$queryRaw` for locks) and an **in-memory fake** for unit tests (a mutex stands in for the locks).

Constants in `domain/rules.ts` (single place): `MAX_UPCOMING_SESSIONS = 3`, `CANCELLATION_NOTICE_HOURS = 24`, `BOOKING_HORIZON_WEEKS = 8`. Allowed API durations `[30, 60]` live in the HTTP schema only.

Domain (pure functions, no I/O):

- `overlaps(a, b)`: half-open intervals; `a.start < b.end && b.start < a.end`.
- `assertBlockCreatable(block, now)`: `endsAt > startsAt`; start in future (`BLOCK_IN_PAST`); start ≤ now + 8 weeks (`BLOCK_BEYOND_HORIZON`).
- `assertBookable({ block, now, activeBooking, upcomingCount, overlappingBooking })`: checks in this order: start must be after now (`SLOT_IN_PAST`); no active booking on the block (`SLOT_TAKEN`); the student has no active session overlapping the block, using `overlaps()` (`SESSION_OVERLAP`); `upcomingCount < 3` (`SESSION_CAP_REACHED`).
- `assertCancellable({ booking, block, now })`: status BOOKED (`ALREADY_CANCELLED`); `now <= block.startsAt - 24h` (`CANCELLATION_WINDOW_CLOSED`).
- `generateBookingCode()`: 8 chars from `a-z0-9`, via `crypto.randomInt`.

Use cases:

1. **createBlocks(coachId, items[])**: reject empty or more than 200 items; compute `endsAt = startsAt + durationMinutes`; validate each with `assertBlockCreatable`; check overlaps inside the request itself (`BLOCK_OVERLAP`); then one transaction inserting all (the exclusion constraint is the backstop, mapping `23P01` to `BLOCK_OVERLAP`). All or nothing.
2. **deleteBlock(coachId, blockId)**: transaction; `lockBlock`; not found or not owned → `NOT_FOUND`; any active booking → `BLOCK_HAS_BOOKING`; else `softDeleteBlock`.
3. **listFreeSlots(coachId, from, to)**: window clamped to `[now, now + 8 weeks]`; blocks without an active booking and not deleted; ordered by `startsAt`. Max range 62 days. Returns `{ blockId, startsAt, endsAt, durationMinutes }`.
4. **listCoachBlocks(coachId, from, to)**: own blocks with `booking: { id, code, studentId, studentName } | null`. Student names come from `EnrollmentPort.getNames`.
5. **bookSession(studentId, blockId)**:
   1. `EnrollmentPort.canBook(studentId)`: `NOT_FOUND` → `NOT_FOUND`; `SUSPENDED` → `STUDENT_SUSPENDED`. (A suspension racing a booking is accepted and documented.)
   2. `transaction`: `lockStudent` → `lockBlock` (missing → `NOT_FOUND`; always lock student before block, to avoid deadlocks) → `activeBookingForBlock` → `countUpcomingBookings` → `findOverlappingBooking(studentId, block.startsAt, block.endsAt)` → `assertBookable` → `insertBooking` (retry on code collision; unique-index violation → `SLOT_TAKEN`).
   3. After commit publish `SessionBooked` (coach name via `EnrollmentPort.getCoach`).
6. **cancelSession(studentId, bookingId)**: transaction; `lockBooking`; wrong owner or missing → `NOT_FOUND`; load the block; `assertCancellable`; `cancelBooking`. Publish `SessionCancelled` after commit. Allowed for suspended students.
7. **listMyBookings(studentId, scope)**: `upcoming` = `BOOKED` and `block.startsAt > now`; `all` = everything, newest first. Include coach name.

Routes:

| Method and path | Role | Body / query → result |
|---|---|---|
| `GET /api/v1/coaches/:coachId/slots?from=&to=` | student | ISO instants → `[{ blockId, startsAt, endsAt, durationMinutes }]` |
| `GET /api/v1/coaches/me/blocks?from=&to=` | coach | `[{ id, startsAt, endsAt, booking: { id, code, studentName } \| null }]` |
| `POST /api/v1/coaches/me/blocks` | coach | `{ blocks: [{ startsAt, durationMinutes: 30 \| 60 }] }` (1 to 200) → 201 blocks |
| `DELETE /api/v1/coaches/me/blocks/:blockId` | coach | 204, or 409 `BLOCK_HAS_BOOKING` |
| `POST /api/v1/bookings` | student | `{ blockId }` → 201 booking |
| `GET /api/v1/bookings/mine?scope=upcoming\|all` | student | `[{ id, code, status, startsAt, endsAt, cancelledAt, coach: { id, name } }]` |
| `POST /api/v1/bookings/:id/cancel` | student | 200 booking |

Register `/coaches/me/blocks` before `/coaches/:coachId/slots`, so `me` is never read as an id.

### 6.6 Notifications module

- Subscribes at startup (`registerNotificationsModule({ bus, ... })`) to `SessionBooked` and `SessionCancelled`, and writes `Notification { userId: studentId, type, payload }` via `NotificationChannel`. Payload = the event fields (instants as UTC ISO; the UI formats them in the viewer's zone).
- `NotificationChannel { send(message): Promise<void> }`; only `InAppChannel` exists. README: SMS and email become new adapters owned by the communications team; this module knows nothing about bookings beyond the event contract.
- Students only. Coach notification is a README next step.

| Method and path | Role | Result |
|---|---|---|
| `GET /api/v1/notifications?unread=true` | any | `{ items: [{ id, type, payload, readAt, createdAt }], unreadCount }`, newest first |
| `POST /api/v1/notifications/:id/read` | any (own) | 200 notification (idempotent) |

### 6.7 OpenAPI generation

`scripts/generate-openapi.ts`: build the app with fake deps (no DB connection), `await app.ready()`, write `app.swagger()` to `apps/api/openapi.json`. Give every route a `tags`, `summary`, `operationId` (orval uses it for hook names, e.g. `listCoachSlots`) and typed response schemas, including the problem+json shape for 4xx. Commit the generated file.

## 7. Frontend

### 7.1 Setup

- Vite + React + TypeScript strict; Tailwind; shadcn components: button, card, dialog, alert-dialog, tabs, calendar (react-day-picker), select, input, label, badge, sonner toast, table, checkbox, dropdown-menu, skeleton, alert.
- Theme tokens (CSS variables, light styling): primary purple `#46306a`; available-time button bg `#d9e8fb` (light blue) with dark text; selected time = primary; muted grey for disabled days; weekend labels muted red `#b0555a`; today in bold.
- Orval (`orval.config.ts`): input `../api/openapi.json`, client `react-query`, mode `tags-split`, custom mutator `src/api/fetcher.ts` (base `/api/v1`, adds `Authorization: Bearer <token>`, parses problem+json into an `ApiError { status, code, detail }`). Output `src/api/generated` (committed).
- TanStack Query defaults: no retry on 4xx, `staleTime` 10 s. Slots queries refetch on window focus.

### 7.2 Auth (frontend)

`VITE_AUTH_MODE` = `clerk` | `dev`.

- `clerk`: `ClerkProvider` (current Clerk React package, check docs); signed-out users see Clerk's sign-in; the fetcher gets the token from `useAuth().getToken()`.
- `dev`: `DevLogin` page calls `GET /api/v1/dev/users`, user picks, email stored in `localStorage`, fetcher sends `Bearer dev:<email>`. Header shows "Dev mode" badge and a switch-user action.
- On any `403 NOT_REGISTERED` show `NotRegistered`: "Your email isn't registered with coachU. Contact the enrollment team." with a sign-out button.
- After `GET /me`: if `timezoneConfirmed === false`, call `PATCH /me` once with `Intl.DateTimeFormat().resolvedOptions().timeZone`.

### 7.3 Time helpers (`src/time`, date-fns v4 + `@date-fns/tz`)

All of these are pure and covered by tests.

- `zone.ts`: `viewerZone` comes from `/me.timezone`. List of zones via `Intl.supportedValuesOf('timeZone')`.
- `format.ts`: `formatDate(iso, zone)` → `dd-MM-yyyy`; `formatTime(iso, zone)` → `HH:mm`; `formatRange`.
- `ranges.ts`: `monthRangeUtc(year, month, zone)` → `{ from, to }` UTC ISO covering the visible calendar month in the viewer's zone, clamped to now..horizon; `dayKey(iso, zone)` → `yyyy-MM-dd`; `groupByDay(slots, zone)`; `dayRangeUtc(dateKey, zone)`.
- `expandRecurring.ts`:

```ts
expandRecurring({
  zone: string,                       // coach's zone
  startDate: string,                  // 'yyyy-MM-dd' in that zone (first day to consider)
  weeks: number,                      // 1..8
  weekdays: (1|2|3|4|5|6|7)[],        // ISO weekdays
  windowStart: 'HH:mm', windowEnd: 'HH:mm',
  durationMinutes: 30 | 60,
  now: Date, horizonWeeks: 8,
}): { blocks: { startsAt: string; durationMinutes: 30 | 60 }[]; skipped: number }
```

  Walk each day in the zone, build blocks back to back from `windowStart` while they fit before `windowEnd`, construct each with `TZDate` in that zone, output UTC ISO. Skip blocks in the past or beyond the horizon (count them in `skipped`). DST days produce correct wall-clock times because expansion happens per local day.
- `messages/errors.ts`: map `ApiError.code` to user text (plain strings in `strings.ts`):
  - `SLOT_TAKEN` → "Someone just booked that time. Pick another."
  - `STUDENT_SUSPENDED` → "Your access is suspended, so you can't book new sessions. Contact the enrollment team."
  - `SESSION_CAP_REACHED` → "You already have 3 upcoming sessions. Cancel one to book another."
  - `SESSION_OVERLAP` → "You already have a session at that time. Cancel it first or pick another time."
  - `CANCELLATION_WINDOW_CLOSED` → "Please call your coach at the number on file." (we do not manage phone numbers)
  - `BLOCK_OVERLAP` → "That overlaps with another availability block."
  - `BLOCK_HAS_BOOKING` → "This block has a booking and can't be deleted."
  - anything else → generic message with the problem `detail`.

### 7.4 Shell and routes

Header (slim bar, no hero image): coachU brand; role-based nav; unread badge (students); time-zone selector (`PATCH /me`); user menu (Clerk `UserButton` or dev switch). Dates `dd-MM-yyyy`, times 24h, always in the viewer's zone. Route guards in TanStack Router `beforeLoad` by role; unauthorised roles redirect to their home.

| Role | Nav | Home |
|---|---|---|
| student | Book, My sessions, Messages | `/book` |
| coach | Availability | `/availability` |
| enrollment_admin | Students | `/students` |

### 7.5 Screens

**Booking (student)**: routes `/book` (search params `coachId`, `month`, `date`) and `/book/$coachId/$date/$time` (confirm step; `date` is `yyyy-MM-dd` and `time` is `HH:mm` in the viewer's zone).
- Stepper: "Time" then "Confirm" (purple bar, like a wizard).
- Label "Your time: HH:mm <zone>" top right.
- Left column: coach picker (card per coach with city/zone); after a time is chosen, a summary card with coach name and duration.
- Right: month calendar (Mon to Sun) limited to the current month through the horizon month. Only days with free slots are enabled; past, empty and beyond-horizon days are greyed. Slots come from `GET /coaches/:id/slots` for the visible month range. "Available start times" shows buttons per slot (start time, small duration caption such as "60 min"); legend "Available".
- Confirm step: read-only summary (student name and email from `/me`, coach, date, time and end in the viewer's zone, duration) with Back and Confirm. Resolve the slot by fetching that day's slots and matching the local start time; if absent show "This time is no longer available" with a link back.
- On success: toast and navigate to `/sessions`. On `SLOT_TAKEN`: return to the Time step for that day, refetch, show the message. `STUDENT_SUSPENDED`, `SESSION_CAP_REACHED` and `SESSION_OVERLAP`: inline alert, confirm disabled.

**My sessions (student)**: `/sessions`; tabs Upcoming and All; a card per session: Date (`dd-MM-yyyy HH:mm`), Ends at, Coach, Booking code, Status (Confirmed or Cancelled). Cancel button with an alert-dialog ("Cancel this session?"); on `CANCELLATION_WINDOW_CLOSED` show the "call your coach" message. "Book more" button to `/book`. A suspended student sees a banner and no Book entry (the API still enforces).

**Messages (student)**: `/messages`; list newest first, unread emphasised, "Mark read". Text built from the payload, e.g. "Session booked with {coach} on {dd-MM-yyyy} at {HH:mm} (code {code})" and "Session cancelled ...". The header badge uses `useListNotifications({ unread: true })` with `refetchInterval: 30_000`.

**Availability (coach)**: `/availability`; day-view hourly grid in the coach's zone (plain CSS grid, no calendar library; about 100 lines), default 06:00 to 22:00, 64 px per hour, absolutely positioned blocks by minutes. Controls: previous / next day, "Today", date label (`Tuesday, 15-12-2026` style). A "now" line on today. Free blocks light blue; booked blocks solid purple with student name and code. Click an empty cell: `BlockDialog` (start time prefilled, duration 30 or 60 from the generated enum). "Add recurring availability" button: `RecurringDialog` (weekdays, start and end time, duration, number of weeks 1 to 8, live preview "N blocks, M skipped") that calls `expandRecurring` and posts one bulk request. Selecting a free block offers Delete; a booked block shows why it cannot be deleted (409 text). A week view is a README next step.

**Students (enrollment admin)**: `/students`; table (name, email, status badge, action button Suspend or Reactivate); "Register student" dialog (name, email, optional zone). Note on the form: the email must be the one the student signs in with.

### 7.6 Frontend tests (Vitest, pure logic only)

- `expandRecurring`: a plain Toronto week (Mon to Fri 13:00 to 17:00, 60 min yields 4 per day, UTC offsets right); a window crossing the US spring-forward date (Toronto and Vancouver: 2027-03-14) keeps 13:00 wall-clock; Paris around 2027-03-28 and 2027-10-31; 30-min blocks; blocks that do not fit the window are dropped; past and beyond-horizon blocks counted in `skipped`.
- `ranges`: month range in each of the three zones; `groupByDay` puts a late-evening Toronto slot on the right local day for a Paris viewer.
- `errors`: every code maps to its message; unknown code falls back.
No component or E2E tests (the generated client catches API drift at compile time).

## 8. Seed data (`prisma/seed.ts`)

Runs only when the `User` table is empty. DB only, no Clerk calls. Uses the real use cases (`createBlocks`, `bookSession`) so rules are exercised and notifications are created. All emails use the Clerk test-mode subaddress `+clerk_test`, so on a Clerk **development** instance a reviewer signs in with the email and code `424242` (this only works for dev instances with test mode on). Linking happens on first login by verified email.

| Name | Role | Email | Zone | Scenario |
|---|---|---|---|---|
| Alice Martin | coach | alice.coach+clerk_test@example.com | America/Toronto | Blocks 09:00-12:00 and 13:00-17:00 local, 60 min |
| Bruno Lee | coach | bruno.coach+clerk_test@example.com | America/Vancouver | Blocks 09:00-15:00 local, 30 min |
| Chloe Dubois | coach | chloe.coach+clerk_test@example.com | Europe/Paris | Blocks 14:00-18:00 local, 60 min |
| Dana Smith | student | dana.student+clerk_test@example.com | America/Toronto | Normal: no bookings |
| Evan Brown | student | evan.student+clerk_test@example.com | America/Vancouver | Normal: 1 upcoming session |
| Farah Khan | student | farah.student+clerk_test@example.com | Europe/Paris | **Suspended**: has 1 upcoming session, cannot book |
| Gabe Wilson | student | gabe.student+clerk_test@example.com | America/Toronto | **At cap**: 3 upcoming sessions |
| Hana Park | student | hana.student+clerk_test@example.com | America/Toronto | **Late-cancel demo**: 1 session starting in under 24h |
| Ira Admin | enrollment_admin | ira.admin+clerk_test@example.com | America/Toronto | Registers, suspends, reactivates |

Generation: for each coach, weekday blocks for the next 14 days in the coach's local hours (zone-aware), future only. Create Hana's near session **first** (a 60-min block on Alice starting at the next whole hour plus 3 hours, booked by Hana), and make the generator skip any candidate overlapping existing blocks so the exclusion constraint is never hit. Gabe's three bookings and Evan's, Farah's must use blocks more than 48h away (they must stay cancellable for demos). One student's seeded sessions must never overlap each other, because the seed goes through `bookSession`, which now rejects that. The seed is idempotent by the emptiness check. The README "Seed data" section reproduces this table plus the sign-in instructions, including the `AUTH_MODE=dev` fallback.

## 9. Docker, run, migrate, roll back

`docker-compose.yml`:

- `db`: `postgres:17-alpine`; env from `.env`; named volume `pgdata`; healthcheck `pg_isready -U $POSTGRES_USER -d $POSTGRES_DB`; port `${DB_PORT:-5432}:5432`.
- `api`: built from the root `Dockerfile`; `env_file: .env` with `DATABASE_URL` overridden to host `db`; `depends_on: db: condition: service_healthy`; command: migrate deploy, then seed, then start. Port 3000. Healthcheck on `/health`.
- `web`: same image; command `pnpm --filter @coachu/web dev --host`; env `VITE_API_PROXY_TARGET=http://api:3000`, `VITE_AUTH_MODE=${AUTH_MODE}`, `VITE_CLERK_PUBLISHABLE_KEY`; `depends_on: api`. Port 5173. The browser calls `/api/...` on 5173 and Vite proxies it, so there is no CORS.
- README states plainly that `web` is a dev server, not a production build (production build and static hosting are a next step).

`Dockerfile` (dev image): `node:24-slim`, install `openssl`, `corepack enable`, copy the repo, `pnpm install --frozen-lockfile`, `pnpm --filter @coachu/api prisma generate`. `.dockerignore`: `node_modules`, `.git`, `dist`.

Run and test commands (document exactly):

```
cp .env.example .env            # then paste the Clerk dev keys, or set AUTH_MODE=dev
docker compose up --build       # web: http://localhost:5173  api: http://localhost:3000/docs

# tests (Postgres must be up)
docker compose up -d db && pnpm install && pnpm test
# or entirely in containers
docker compose run --rm api pnpm test
docker compose run --rm web pnpm test
```

Local dev without containers for the apps: `docker compose up -d db`, then `pnpm install && pnpm db:deploy && pnpm db:seed && pnpm dev`.

Migrations (README section):

- **Create**: edit `schema.prisma`, run `pnpm --filter @coachu/api prisma migrate dev --name <name>`. For anything Prisma cannot express (partial unique index, exclusion constraint, extension) use `--create-only`, hand-edit the SQL, then apply, and add a `down.sql` beside it.
- **Apply**: `prisma migrate deploy` (the `api` container does this at boot).
- **Roll back**: Prisma Migrate has no automatic down migrations. Options, in order: (1) write a forward migration that undoes the change (normal approach); (2) for a migration that failed halfway, fix the database by hand using its `down.sql`, then `prisma migrate resolve --rolled-back <migration_name>`; (3) dev only: `docker compose down -v` (drops the volume) or `pnpm db:reset`; (4) production: restore from backup. State that each hand-written migration ships a `down.sql` for manual use.

## 10. Backend test plan (`apps/api`, Vitest)

`vitest.config.ts`: `fileParallelism: false` (files run serially), `globalSetup: src/test/globalSetup.ts` (connect to the maintenance DB, `CREATE DATABASE coachu_test` if missing, run `prisma migrate deploy` against `TEST_DATABASE_URL`), `setupFiles` for truncation. Integration and HTTP tests truncate all tables in `beforeEach`. Use a Prisma pool large enough for 10+ concurrent transactions (for example `connection_limit=20` in the test URL). `FakeClock` is settable; tests never use the real clock.

1. **Unit, domain**
   - `overlaps`: overlapping, contained, touching (13:00-14:15 and 14:15-14:30 do **not** overlap), identical.
   - `assertBlockCreatable`: past, beyond 8 weeks, ok, zero or negative length.
   - `assertBookable`: past slot, taken slot, cap at 2 vs 3, overlapping own session (partial overlap, fully contained, identical; back-to-back is allowed), suspended is handled in the port test.
   - `assertCancellable`: exactly 24h before ok; 24h minus 1 ms closed; after start closed; already cancelled.
   - Booking code: format and length.
2. **Unit, use cases with in-memory fakes** (fake `SchedulingRepository`, fake `EnrollmentPort`, fake bus)
   - Book happy path publishes `SessionBooked`; suspended student gets `STUDENT_SUSPENDED` and no event.
   - Second booking of the same block gives `SLOT_TAKEN`; after cancellation the slot appears in `listFreeSlots` again and can be rebooked.
   - Cap: cancelled and past sessions do not count; the fourth booking fails.
   - Overlap: booking a block that overlaps the student's active session (even with another coach) gives `SESSION_OVERLAP`; back-to-back sessions are fine; after cancelling the first session the overlapping block can be booked.
   - Cancel by non-owner gives `NOT_FOUND`; suspended student can still cancel (when allowed by time).
   - Delete block: with active booking `BLOCK_HAS_BOOKING`; with only a cancelled booking succeeds (soft delete).
   - `createBlocks`: overlap within one request rejected; all-or-nothing.
3. **Integration (real Postgres, Prisma)**
   - Partial unique index: second `BOOKED` row for a block fails; a new one after the first is `CANCELLED` succeeds.
   - Exclusion constraint: overlapping live block fails; adjacent 75 min then 15 min succeeds; a soft-deleted block does not block a new overlapping one; different coaches may overlap.
   - Check constraint rejects `endsAt <= startsAt`.
   - Error mapping: `23P01` becomes `BLOCK_OVERLAP`, unique violation becomes `SLOT_TAKEN`.
4. **HTTP (`fastify.inject`, dev auth adapter, FakeClock)**
   - No token 401; wrong role 403; unregistered email 403 `NOT_REGISTERED`; Clerk-id linking path via a fake identity (link on first request, reject when already linked elsewhere).
   - End-to-end flow: coach creates blocks, student lists slots, books, sees the session in `mine`, cancels more than 24h ahead; the slot reappears.
   - Late cancel returns 409 `CANCELLATION_WINDOW_CLOSED` with a `application/problem+json` body.
   - Suspended student: `GET /bookings/mine` ok, `POST /bookings` 403 `STUDENT_SUSPENDED`; reactivation restores booking.
   - Fourth booking gives 409 `SESSION_CAP_REACHED`.
   - Booking an overlapping block of a second coach gives 409 `SESSION_OVERLAP` as problem+json.
   - Delete booked block gives 409; student cannot call coach routes.
   - Notifications: booking and cancellation each create one in-app notification for the student only; read marks `readAt`; unread count correct.
   - `/docs` serves; the OpenAPI document contains `durationMinutes` enum `[30, 60]`.
   - `AUTH_MODE=dev` with `NODE_ENV=production` fails config parsing.
5. **Concurrency (real Postgres)**
   - 10 different students book the same block at once via `Promise.allSettled`: exactly one 201, nine 409 `SLOT_TAKEN`; exactly one active booking row.
   - One student with 2 existing upcoming sessions books 5 different blocks at once: exactly 1 succeeds, 4 get `SESSION_CAP_REACHED`; the student ends with exactly 3.
   - One student books two overlapping blocks of different coaches at once: exactly one succeeds, the other gets `SESSION_OVERLAP`.
   - Two overlapping block-create requests at once: exactly one succeeds, the other `BLOCK_OVERLAP`.
   - Booking a block while it is being deleted: outcomes are consistent (either booked and delete returns `BLOCK_HAS_BOOKING`, or deleted and booking returns `NOT_FOUND`; never both).

## 11. README outline (follow the assignment checklist)

1. What coachU is, in three lines.
2. **Quick start**: one command to run, one to test; Clerk key setup; `AUTH_MODE=dev` fallback; URLs (web 5173, API 3000, `/docs`).
3. **Seed data** table (section 8) and sign-in instructions (`+clerk_test` emails and code 424242).
4. **Architecture and why**: three modules and the platform, the ports (`EnrollmentPort`, `NotificationChannel`, `AuthVerifier`, `Clock`), events, layering, diagram (Mermaid is fine). Map each business statement to its rule, enforcement and test (the table in section 1). Explain how Enrollment could move out (swap the adapter, drop FKs).
5. **Double-booking and invariants**: the three DB-level guarantees plus locks, and the concurrency tests that prove them.
6. **Time zones**: UTC storage, per-profile zones, client-side recurring expansion and why.
7. **API**: `/docs`, generated client, `pnpm generate`, problem+json and the error-code table.
8. **Migrations**: create, apply, roll back (section 9).
9. **Tech choices beyond the required** (backend server Fastify, ORM Prisma, CSS Tailwind + shadcn, Node 24, Postgres 17, Clerk, orval, date-fns) with one line each.
10. **Assumptions** (section 12) and **Trade-offs**.
11. **Out of scope** (translations, deployment, real SMS and email, payments, polished UI, cloud DB).
12. **Next steps** (section 12).
13. **AI tools used**: Claude, and how it was used (design interview, scaffolding, test writing); owner is accountable for every line.
14. How long it took and what would be done with more time.

ADRs (`docs/adr`, each about 10 to 20 lines: Context, Decision, Consequences): modular monolith with ports; database-enforced invariants (and the Prisma raw-SQL trade-off); Clerk for authentication with roles in our DB; UTC storage and client-side recurrence expansion; in-process events (and the outbox next step); OpenAPI-generated client.

## 12. Assumptions and next steps (write both into the README)

Assumptions:
1. Authentication is delegated to Clerk. Roles are our data, one role per user. Coaches and the admin are created by the seed only (no UI for it).
2. The enrollment team registers students. A student's email must match the email they sign in with; no self sign-up.
3. Suspended students keep their existing sessions and can read and cancel them (cancellation under the normal 24h rule); they cannot create new bookings. *This is an assumption.*
4. A block is one bookable slot of any positive length. The API and UI only offer 30 or 60 minutes; the domain accepts more flexibility.
5. Any active student can book any coach. No coach-student assignment.
6. "Upcoming" means `BOOKED` with a start in the future, across all coaches. Cancelled and past sessions do not count toward the cap.
7. Cancellation is allowed when `now <= start - 24h` (exactly 24h is allowed). Later attempts tell the student to call the coach at the number on file; we do not manage phone numbers.
8. Students may book a slot starting within 24h (they then cannot cancel it). No booking in the past. Availability can be published and booked up to 8 weeks ahead.
9. Coaches cannot cancel a booked session or delete its block in this version (409).
10. A student cannot hold two active sessions whose times overlap, even with different coaches (booking returns `SESSION_OVERLAP`); back-to-back sessions are allowed. *This is an assumption:* the brief only says a session is one coach and one student. It is enforced under the per-student lock in the booking transaction, not by a database constraint, because booking times live on the block.
11. Notifications are in-app and for students only. Payloads carry UTC instants and the UI formats them in the viewer's zone.
12. Each profile stores an IANA zone; students adopt the browser zone at first login and can change it. Zone changes do not rewrite stored UTC data.
13. Real foreign keys between modules (simplicity over strict decoupling).
14. In-process events may lose a notification if the process crashes between commit and handler.
15. The compose `web` service is a dev server. UI strings are English only.
16. A suspension that races a booking in flight may let that one booking through (accepted).

Next steps: commitlint and husky to enforce conventional commits; notify coaches too; coach-initiated cancellation with reassignment; transactional outbox; French and other languages; week view for coaches and students; `.ics` export; coach-student assignment; SMS and email channels owned by the communications team; Testcontainers instead of a shared Postgres; production web build and deployment; rate limiting and pagination; grey out slots that conflict with the student's own sessions in the booking calendar; admin UI to manage coaches; moving Enrollment to its own service (replace `EnrollmentPort` adapter, drop FKs).

## 13. Build order, acceptance and commit boundaries

Priorities if time runs short: P0 backend rules and tests, P1 student flow, P2 coach grid and admin, P3 polish. Stop at the time limit and move the rest into README next steps.

| Step | Work | Done when | Commit when told (suggested message) |
|---|---|---|---|
| M0 | Monorepo, tsconfig, tooling, Dockerfile, compose, `.env.example`, empty app shells, boundary lint rule | `docker compose up` starts db and a `/health` API and a blank web page | `chore: scaffold monorepo, tooling and docker compose` |
| M1 | Prisma schema, migrations (including hand SQL and `down.sql`), config, platform (errors, clock, bus, db) | Integration tests for the three constraints pass | `feat(db): schema and database-enforced invariants` |
| M2 | Auth: verifier port, Clerk and dev adapters, guards, `resolveActor`, `/me` | HTTP auth tests pass | `feat(auth): clerk and dev authentication with db-backed roles` |
| M3 | Enrollment module and routes | Admin can register, suspend, reactivate via `inject` | `feat(enrollment): student registration and access control` |
| M4 | Scheduling domain, use cases, in-memory fakes, routes, domain and use-case tests | Unit and HTTP flow tests pass | `feat(scheduling): availability, booking and cancellation rules` |
| M5 | Concurrency tests, error mapping for DB violations | The three concurrency tests pass reliably (run them 20 times) | `test(scheduling): concurrency guarantees` |
| M6 | Notifications module and routes | Book and cancel create student notifications | `feat(notifications): in-app messages from session events` |
| M7 | OpenAPI script, Swagger UI, seed, `pnpm generate` | `/docs` works, seed runs on empty DB, generated client compiles | `feat(api): openapi spec, generated client and seed data` |
| M8 | Web shell, auth, time helpers and their tests, booking flow, sessions, messages | A seeded student can sign in (dev mode), book, see, cancel | `feat(web): student booking, sessions and messages` |
| M9 | Coach grid and dialogs, admin screen | Coach adds recurring blocks; admin suspends a student and booking is then refused | `feat(web): coach availability and enrollment admin screens` |
| M10 | README, ADRs, assumptions, seed table, final pass | Definition of done below | `docs: readme, assumptions and architecture decisions` |

Definition of done:

- [ ] `cp .env.example .env && docker compose up --build` gives a working app (Clerk keys or `AUTH_MODE=dev`), seed loaded
- [ ] `pnpm test` (or the container equivalent) green: unit, integration, HTTP, concurrency, web logic
- [ ] `pnpm typecheck` and `pnpm lint` clean, including the module-boundary rule
- [ ] `pnpm generate` leaves no diff
- [ ] Every business statement in section 1 has an enforcement and a test, and the README says where
- [ ] No third-party booking product branding anywhere; "coachU" used consistently
- [ ] No secrets committed; `.env` ignored
- [ ] README covers every item of the assignment's checklist, assumptions, trade-offs, next steps and AI usage
- [ ] Nothing committed or pushed without the owner's go-ahead

## 14. Splitting the work across sessions (keeps each session short and cheap)

Use one fresh agent session per row. Short contexts cost far less than one long run and fit a usage-limited plan (for example, one or two sessions per five-hour window). Sessions never overlap in files they own, so each can start from the repo state alone.

| Session | Milestones | Read only these sections of this file | Exit criteria (verify before ending) |
|---|---|---|---|
| S1: Foundation | M0, M1 | 0, 2, 3, 4, 5, 9 | `/health` answers; `docker compose up -d db` works; migrations apply on a fresh DB with **no Prisma drift**; the three constraint integration tests (unique, exclusion, check) pass |
| S2: Identity | M2, M3 | 0, 6.1, 6.2, 6.4 | Dev-auth HTTP tests pass (401, 403, `NOT_REGISTERED`, Clerk-id linking via a fake identity); admin can register, suspend and reactivate students through `inject`; Enrollment exposes `EnrollmentPort` through `index.ts` |
| S3: Core rules | M4, M5 | 0, 1, 5.3, 6.1 (errors), 6.3, 6.5, 10 (items 1, 2, 3, 4, 5) | Unit, use-case, integration and HTTP flow tests pass; the three concurrency tests (plus the overlap-vs-session one) pass **20 times in a row**; no Fastify or Prisma import in any `domain/` folder |
| S4: Notifications and contract | M6, M7 | 0, 6.3, 6.6, 6.7, 8, 10 (HTTP notification tests) | Booking and cancelling create student notifications; `pnpm generate` runs and leaves a stable diff; `/docs` serves; seed loads on an empty DB and the seeded scenarios behave as the table says |
| S5: Student app | M8 | 0, 2, 7 (all), 6.5 and 6.6 route tables | Pure-logic web tests pass; in `AUTH_MODE=dev` a seeded student can pick a coach, book, see the session, cancel, and read messages; late-cancel and suspended states show the right text |
| S6: Coach, admin, docs | M9, M10 | 0, 7.5 (Availability, Students), 9, 11, 12, 13 | Coach creates recurring blocks and a booked block shows the student; admin suspends a student and the booking is then refused; README and ADRs complete; the definition-of-done checklist is fully ticked |

Rules for every session:

1. **Start prompt** (adapt the names): "Read `PLAN.md` sections <list from the table> and `PROGRESS.md`. Implement <milestones>. Do not commit or push. Run the tests named in the exit criteria and fix failures. Then update `PROGRESS.md` and stop."
2. **`PROGRESS.md`** at the repo root is the hand-off note. At the end of each session the agent appends: what is done, what is next, decisions or deviations from this plan, library versions and API quirks discovered, exact commands for running things, and any failing or skipped test with the reason. Keep it under 80 lines. Do not stage it for a commit unless the owner asks; remove it before submission or fold the useful parts into the README.
3. **Context discipline**: do not re-read this whole file; read only the sections listed. Run only the tests relevant to the work (`vitest run <path>`), then the full suite once at the end. Summarise long command output instead of pasting it. Do not re-read files the session just wrote.
4. **Stop at the exit criteria.** If a milestone is blocked (for example Docker is unavailable in the sandbox), note it in `PROGRESS.md`, use the fallback (local Postgres), and continue.
5. **Between sessions the owner**: skim the diff, run `docker compose up --build` on their machine once after S1 and again after S5, and confirm before the next session starts. Commit only when the owner says so, using the messages in section 13.
6. **If time or usage runs short**, drop work in this order: S6's admin screen polish, the coach recurring dialog (keep the single-block dialog), the messages page (keep the API), and move them to README next steps. Never drop S3 (rules and concurrency tests).

## 15. Items the owner must supply

- Clerk **development** instance keys (`CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`), with email-code sign-in enabled and test mode on. Shared privately with ChallengeU, never committed.
- The GitHub repository URL and the decision on when to start committing.
