# 6. OpenAPI-generated client

## Context

The web app and the API must not drift apart.

## Decision

Zod schemas are the source of truth for validation and responses. They generate the OpenAPI document (`apps/api/openapi.json`, git-ignored and rebuilt by `pnpm generate`), and orval generates a typed React Query client from it (`pnpm generate`). Block durations are an enum `[30, 60]` in the spec, and the UI reads it from the generated types.

## Consequences

A contract change that breaks the UI fails `pnpm typecheck`. Generated files are committed so a fresh clone runs without a generation step.
