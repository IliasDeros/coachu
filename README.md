# coachU

coachU is a coaching session booking app. Coaches publish availability, students book and cancel one-on-one sessions, and the enrollment team controls who may book. It replaces booking by text message and a shared spreadsheet.

It is the first version of a booking product, built as a take-home for ChallengeU. The focus is on a modular structure and on business rules that are explicit, enforced by the database and tested, rather than on the number of features or on visual polish.

- Backend: Node.js, Fastify, Prisma, PostgreSQL, TypeScript (strict)
- Frontend: React, Vite, TanStack Router and Query, Tailwind, shadcn/ui, date-fns
- Authentication: Clerk, with roles stored in our own database
- Tooling: pnpm workspaces, Docker Compose, Vitest, OpenAPI (generated client)

## Quick start

Requirements: Docker with Compose. For running tests or developing outside Docker you also need Node 24 (see `.nvmrc`) and pnpm 10 (`corepack enable`).

```bash
cp .env.example .env     # then add the Clerk dev keys (see "Signing in"), or set AUTH_MODE=dev
docker compose up --build
```

| What | URL |
|---|---|
| Web app | http://localhost:5173 |
| API and Swagger UI | http://localhost:3000/docs |
| Health check | http://localhost:3000/health |

On start, the `api` container applies the migrations, loads the seed data if the database is empty, and starts the server. The `web` container is the Vite **dev server** (it proxies `/api` to the API, so there is no CORS setup). A production build and static hosting are out of scope.

### Run the tests

```bash
# with Postgres from compose
docker compose up -d db
pnpm install
pnpm test

# or entirely in containers
docker compose run --rm api pnpm test
docker compose run --rm web pnpm test
```

Backend tests use a separate `coachu_test` database on the same Postgres. It is created and migrated automatically, and test files run one at a time.

### Develop without Docker for the apps

```bash
docker compose up -d db
pnpm install
pnpm db:deploy && pnpm db:seed
pnpm dev                 # API on :3000, web on :5173
```

Other useful scripts: `pnpm typecheck`, `pnpm lint`, `pnpm generate` (OpenAPI spec and typed client), `pnpm db:migrate`, `pnpm db:reset`.

## Signing in

Authentication is handled by [Clerk](https://clerk.com). The Clerk **development** keys are shared privately with the reviewers and are never committed. Put them in `.env`:

```
AUTH_MODE=clerk
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
```

All seeded users have `+clerk_test` email addresses. On a Clerk development instance, test mode is on, so you sign in with the email and the verification code `424242` (no email is sent). The first time someone signs in, the API links the Clerk account to the pre-registered profile that has the same verified email. An email with no profile gets "not registered".

**No Clerk account? Use dev mode.** Set `AUTH_MODE=dev` in `.env` and restart. The web app then shows a "pick a seeded user" screen and sends a dev token. Dev mode is refused at startup when `NODE_ENV=production`. Automated tests use the same dev adapter.

## Seed data

The seed runs once, on an empty database, and goes through the real use cases (so every rule applies to it). Passwords do not exist: sign in with the email and code `424242`, or with the dev-mode picker.

| Name | Role | Email | Time zone | Scenario |
|---|---|---|---|---|
| Alice Martin | coach | alice.coach+clerk_test@example.com | America/Toronto | 60-min blocks 09:00-12:00 and 13:00-17:00 local, weekdays, next 2 weeks |
| Bruno Lee | coach | bruno.coach+clerk_test@example.com | America/Vancouver | 30-min blocks 09:00-15:00 local |
| Chloe Dubois | coach | chloe.coach+clerk_test@example.com | Europe/Paris | 60-min blocks 14:00-18:00 local |
| Dana Smith | student | dana.student+clerk_test@example.com | America/Toronto | Normal, no bookings |
| Evan Brown | student | evan.student+clerk_test@example.com | America/Vancouver | Normal, 1 upcoming session |
| Farah Khan | student | farah.student+clerk_test@example.com | Europe/Paris | **Suspended**: keeps 1 upcoming session, cannot book |
| Gabe Wilson | student | gabe.student+clerk_test@example.com | America/Toronto | **At the cap**: 3 upcoming sessions |
| Hana Park | student | hana.student+clerk_test@example.com | America/Toronto | **Late-cancel demo**: a session starting in under 24 hours |
| Ira Admin | enrollment admin | ira.admin+clerk_test@example.com | America/Toronto | Registers, suspends and reactivates students |

Things to try:

- Sign in as Dana, pick a coach, book a time, then cancel it.
- Sign in as Gabe and try to book a fourth session. You get "3 upcoming sessions".
- Sign in as Farah: sessions are visible, booking is refused.
- Sign in as Hana and cancel the near session: "Please call your coach at the number on file."
- Sign in as Alice, open Availability, add recurring blocks, and see booked blocks with the student's name.
- Sign in as Ira, suspend Dana, then try to book as Dana.

## How the system is structured, and why

The brief says the business will change in specific ways: enrollment will move to another system, messages will be taken over by the communications team (adding SMS and email), and more cities may come. The structure is built so each of those changes touches one place.

```mermaid
flowchart LR
  subgraph Web [apps/web]
    Shell[App shell]-->Booking & Sessions & Availability & Students & Messages
  end
  Web -- "REST /api/v1 (typed client)" --> Platform
  subgraph API [apps/api]
    Platform[Platform: auth, errors, db, clock, event bus]
    Enrollment[Enrollment module]
    Scheduling[Scheduling module]
    Notifications[Notifications module]
    Platform --> Enrollment & Scheduling & Notifications
    Scheduling -- "EnrollmentPort" --> Enrollment
    Scheduling -. "SessionBooked / SessionCancelled" .-> Notifications
  end
  API --> DB[(PostgreSQL)]
```

### Backend: three modules and a thin platform

Each module is organised as `domain` (pure rules, no I/O), `application` (use cases) and `infra` (database and HTTP). A module may use another module only through its `index.ts`. A lint rule enforces this, and `domain/` never imports Fastify or Prisma.

| Module | Owns | Exposes | Depends on |
|---|---|---|---|
| **Enrollment** | Users, students (active or suspended), coach profiles, registration, suspension | `EnrollmentPort`: `canBook`, `getCoach`, `listCoaches`, `getNames` | nothing |
| **Scheduling** | Availability blocks, bookings and every booking rule | Routes for slots, blocks and bookings; the events `SessionBooked` and `SessionCancelled` | `EnrollmentPort`, `Clock` |
| **Notifications** | In-app messages | Routes for listing and marking messages read | Events only; it never imports Scheduling |
| **Platform** | Config, Fastify setup, authentication, problem+json errors, Prisma client, clock, in-process event bus, OpenAPI | | |

The seams that matter for the changes in the brief:

- **Enrollment moves to another system.** Scheduling asks `EnrollmentPort` whether a student may book and never reads enrollment tables. Moving Enrollment out means writing a new adapter for that interface (HTTP instead of Prisma) and dropping the foreign keys that currently tie the tables together (see trade-offs).
- **SMS and email.** Notifications sits behind a `NotificationChannel` interface. Today there is one in-app channel. SMS and email become new channels, owned by the communications team, and nothing in Scheduling changes: it only publishes events.
- **Testability.** The clock, the authentication verifier, the event bus and the enrollment port are injected, so rules are tested with a fixed clock and in-memory fakes.

### From business statements to enforced rules

| What the business said | Rule | Where it is enforced | Where it is tested |
|---|---|---|---|
| "A session is one coach and one student... can never happen again." | At most one active booking per block | Partial unique index on `Booking(blockId) WHERE status = 'BOOKED'`, a lock on the block row, and an application check | 10 students book one block at once: exactly one succeeds |
| "A coach can't be in two places at once." | A coach's live blocks never overlap | Exclusion constraint on `(coachId, time range)`, plus a domain check | Integration and concurrency tests |
| "No student can hold more than 3 upcoming sessions." | Fewer than 3 active future sessions before booking | Per-student lock, then count and insert in one transaction | Unit tests, and a concurrent test: 5 parallel bookings with 2 existing end at exactly 3 |
| Cancel "up to 24 hours before... that time opens up." | Cancel when `now <= start - 24h`; cancelling reopens the slot | Domain rule; the status change frees the unique index | Boundary tests: exactly 24h works, 24h minus 1 ms does not |
| "A suspended student can still see their sessions, but can't book." | Booking needs an active student; reading and cancelling are unaffected | `EnrollmentPort.canBook` | Unit and HTTP tests |
| In-app messages now, SMS and email later | Separate Notifications module | `NotificationChannel`, events | Handler and HTTP tests |
| Coaches and students in Toronto, Vancouver and Paris | UTC storage, zone-aware display | See "Time zones" | Frontend logic tests |

### Why the database enforces the rules

Checking a rule in application code is not enough when two requests arrive in the same instant: both pass the check, both write. So the invariants live in the database, and the application checks run first only to give friendly errors:

- one active booking per block: a partial unique index;
- no overlapping blocks per coach: an exclusion constraint (`btree_gist`), using half-open ranges so a 75-minute block followed by a 15-minute block is valid;
- a block must have a positive length: a check constraint;
- the cap and the no-overlapping-sessions rule for a student: both checked inside one transaction under a per-student advisory lock, so two bookings by the same student are serialised.

Prisma's schema language can't express the partial index or the exclusion constraint, so they are in a hand-written SQL migration. The concurrency tests exist to prove these guarantees, not just the happy path.

### Time zones

- All instants are stored and sent as UTC.
- Every profile stores an IANA zone (for example `America/Toronto`). Students adopt their browser's zone at first login and can change it from the header.
- The browser shows everything in the viewer's zone, `dd-MM-yyyy` and 24-hour times, using date-fns v4.
- Recurring availability ("Mon to Fri, 13:00-17:00, 4 weeks") is expanded **in the browser**, in the coach's zone, into explicit UTC blocks. The API accepts only explicit instants, so the server needs no recurrence or time-zone logic, and daylight-saving changes are handled where the wall-clock times are chosen. This is covered by pure-logic tests for Toronto, Vancouver and Paris.

### Frontend: one folder per feature

`apps/web/src/features` mirrors the backend: `booking`, `sessions`, `availability`, `students` and `messages`, plus a shared app shell (header, role-based navigation, route guards), the generated API client, the time helpers and the error-message map.

- **Student:** choose a coach, pick a day on a month calendar (days with no free time are disabled), pick a time, confirm. Steps are deep-linkable. "My sessions" has Upcoming and All tabs and a cancel action. "Messages" shows in-app messages, with an unread badge refreshed every 30 seconds.
- **Coach:** a day-view grid with a "now" line, a dialog for one block (30 or 60 minutes) and a dialog for recurring availability.
- **Enrollment admin:** register students, suspend and reactivate them.

### API contract

The Zod schemas in the API produce the OpenAPI document (`apps/api/openapi.json`, git-ignored), which generates a typed React Query client (`pnpm generate`). The 30 or 60 minute choice is an enum in that document, so the UI reads it from the generated types. Because the client is generated, a change that breaks the contract fails the TypeScript build; for that reason there are no component or end-to-end UI tests.

Errors are `application/problem+json` with a stable `code`:

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | No or invalid token |
| `NOT_REGISTERED` | 403 | Verified email has no profile |
| `FORBIDDEN` | 403 | Role or ownership check failed |
| `NOT_FOUND` | 404 | Unknown id |
| `VALIDATION_ERROR` | 400 | Invalid input |
| `SLOT_TAKEN` | 409 | Block already has an active booking |
| `SLOT_IN_PAST` | 409 | The block starts in the past |
| `STUDENT_SUSPENDED` | 403 | A suspended student tried to book |
| `SESSION_CAP_REACHED` | 409 | The student already has 3 upcoming sessions |
| `SESSION_OVERLAP` | 409 | The student already has a session overlapping that time |
| `CANCELLATION_WINDOW_CLOSED` | 409 | Less than 24 hours before the start, or already started |
| `ALREADY_CANCELLED` | 409 | The booking is not active |
| `BLOCK_OVERLAP` | 409 | The new block overlaps one of the coach's blocks |
| `BLOCK_IN_PAST` | 422 | The block starts in the past |
| `BLOCK_BEYOND_HORIZON` | 422 | The block starts more than 8 weeks ahead |
| `BLOCK_HAS_BOOKING` | 409 | A block with an active booking can't be deleted |
| `EMAIL_TAKEN` | 409 | A student with that email already exists |

## Database migrations

Migrations live in `apps/api/prisma/migrations`.

- **Create:** edit `schema.prisma`, then run `pnpm --filter @coachu/api prisma migrate dev --name <name>`. For anything Prisma can't express (extensions, partial indexes, exclusion constraints) use `--create-only`, edit the generated SQL by hand, then apply it. Add a `down.sql` next to it.
- **Apply:** `prisma migrate deploy` (the `api` container runs it on start; locally `pnpm db:deploy`).
- **Roll back:** Prisma Migrate has no automatic down migrations. In order of preference: (1) write a new forward migration that undoes the change; (2) if a migration failed halfway, repair the database by hand using that migration's `down.sql`, then run `prisma migrate resolve --rolled-back <migration_name>`; (3) in development only, `docker compose down -v` or `pnpm db:reset` rebuilds the database from scratch; (4) in production, restore from a backup. Each hand-written migration ships a `down.sql` for manual use. It is documentation for a human, not something Prisma runs.

## Technical choices beyond the required ones

| Choice | Why |
|---|---|
| Fastify 5 + Zod | Fast, small, with first-class schema validation. Zod schemas double as OpenAPI source and TypeScript types |
| Prisma | Readable data model and migrations, strong types. Constraints it can't express live in raw SQL migrations |
| PostgreSQL 17 | Partial unique indexes and exclusion constraints are what make the booking rules enforceable by the database |
| Clerk | Authentication is not the point of this exercise. Clerk covers sign-in, so the code only decides what a signed-in person may do |
| Tailwind + shadcn/ui | Accessible components that stay in the repo, with little custom CSS. The visual design is deliberately light |
| TanStack Router and Query | Typed, deep-linkable routes with route guards, and cached server state |
| orval | Generates the typed client and hooks from the OpenAPI document |
| date-fns v4 + `@date-fns/tz` | Zone-aware formatting and construction without a heavy dependency |
| Vitest | One test runner for backend and frontend |
| Node 24 LTS, pnpm 10 | Current long-term support; pnpm workspaces for the two apps |

Architecture decision records are in [`docs/adr`](docs/adr): modular monolith with ports, database-enforced invariants, Clerk for authentication with roles in our database, UTC storage with client-side recurrence expansion, in-process events, and the OpenAPI-generated client.

## Assumptions

The brief says anything it doesn't cover is our call, as long as it is written down. These are the calls:

1. Authentication is delegated to Clerk. Roles are our own data, one role per user. Coaches and the enrollment admin are created by the seed (there is no screen for that).
2. The enrollment team registers students, and a student's email must match the one they sign in with. There is no self sign-up.
3. A suspended student keeps their existing sessions and can read and cancel them (under the normal 24-hour rule), but cannot book anything new. *This is an assumption.*
4. A block is one bookable slot of any positive length. The API and the UI only offer 30 or 60 minutes, as the brief says. A coach who wants 30-minute sessions publishes 30-minute blocks; students can't book part of a block.
5. Any active student can book any coach. There is no coach-student assignment.
6. "Upcoming" means a booked session that starts in the future, across all coaches. Cancelled and past sessions don't count towards the cap of 3.
7. Cancelling is allowed when `now <= start - 24h` (exactly 24 hours before is allowed). Later attempts tell the student to call the coach at the number on file. We don't manage phone numbers.
8. A student may book a slot that starts within 24 hours (and then can't cancel it online). Past slots can't be booked. Availability can be published and booked up to 8 weeks ahead.
9. Coaches can't cancel a booked session or delete its block in this version (the API answers 409).
10. A student cannot hold two active sessions whose times overlap, even with different coaches (booking returns `SESSION_OVERLAP`). Back-to-back sessions are allowed. *This is an assumption:* the brief only says a session is one coach and one student. It is enforced under the per-student lock in the booking transaction, not by a database constraint, because booking times live on the block.
11. Notifications are in-app and for students only. Each message carries UTC instants and the UI formats them in the viewer's zone.
12. Each profile stores an IANA zone. Students adopt their browser's zone at first login. Changing a zone never rewrites stored UTC times.
13. A cancelled booking is kept (with a `cancelledAt`), so a block can have several bookings over time but only one active one.
14. A suspension that arrives while a booking is in flight may let that one booking through. This is accepted.
15. UI strings are English only. Translations are out of scope.

## Trade-offs

- **Foreign keys across modules.** Tables of different modules are linked by real foreign keys, for simplicity and referential integrity. The code boundary holds (modules talk through ports and events), but the schema couples them. Moving Enrollment to another system later means replacing the adapter and dropping those keys.
- **In-process events.** Events are published after the transaction commits and handled in the same process. If the process crashes between the commit and the handler, a notification can be lost. A transactional outbox fixes it (next steps).
- **Raw SQL for constraints.** Prisma can't express the partial index or the exclusion constraint, so those live in a hand-written migration, and the locks use raw queries inside Prisma transactions. It is a small cost for guarantees the database can actually enforce.
- **Blocks are the slots.** Simple rules and a simple unique index, at the cost of flexibility: students can't carve a shorter session out of a long block.
- **Dev server in Compose.** The `web` container runs the Vite dev server, to keep "one command" simple. It is not a production setup.
- **Clerk is a hosted service.** The app needs the Clerk development keys (or `AUTH_MODE=dev`) to run. The dev adapter exists so the project still runs and tests without an account.

## Out of scope

Translations (French and others), deployment and a production build, real SMS and email, payments, a cloud database, and a polished visual design.

## Next steps

- Enforce conventional commits with commitlint and husky (the history uses them by convention).
- Notify coaches as well as students.
- Let a coach cancel a booked session, and handle reassignment.
- Add a transactional outbox so events are never lost.
- French and other languages (UI strings already live in one file).
- Week views for coaches and students, and `.ics` export.
- Grey out slots that conflict with a student's own sessions in the booking calendar.
- Coach-student assignment, and an admin screen to manage coaches.
- SMS and email channels, owned by the communications team.
- Testcontainers instead of a shared Postgres for tests.
- A production build, deployment, rate limiting and pagination.
- Move Enrollment to its own service (new adapter, drop the cross-module foreign keys).

## How AI tools were used

AI tool used: **Claude**. It helped with the design interview that produced the plan, scaffolding, writing code and tests from that plan, and drafting this README. I reviewed everything and I'm accountable for every line, and I can explain and change any part of it in the follow-up interview.

## Time spent

_To fill in before submitting: roughly how long it took, and what was left for the next steps above._
