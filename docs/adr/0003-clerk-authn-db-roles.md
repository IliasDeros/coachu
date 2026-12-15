# 3. Clerk for authentication, roles in our database

## Context

We do not want to build password handling, and enrollment (who may sign in, and as what) is the business's data.

## Decision

Clerk only proves who someone is. Roles and student status live in our database. The first time a Clerk user calls the API we link their Clerk id to the pre-registered profile with the same verified email; an unknown email gets `NOT_REGISTERED`. There are no webhooks. An `AuthVerifier` port has a Clerk adapter and a dev adapter (`AUTH_MODE=dev`, refused when `NODE_ENV=production`) used by tests and keyless runs.

## Consequences

Reviewers need the Clerk development keys, or dev mode. Signing in with a different Clerk account that uses an already linked email is refused.
