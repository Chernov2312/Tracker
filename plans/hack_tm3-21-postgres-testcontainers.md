# PostgreSQL Testcontainers Implementation Plan

> Run the steps in order using `executing-plans`.

**Goal:** Verify the MVP PostgreSQL schema against a fresh PostgreSQL 17 instance.

**Architecture:** One Vitest suite owns a disposable `postgres:17-alpine` container. It applies the existing Drizzle migrations and exercises the tables through the existing database client. The integration suite runs through an explicit npm command and closes the database connection before stopping the container.

**Tech stack:** TypeScript, Vitest, Drizzle, PostgreSQL 17, and `@testcontainers/postgresql`.

**Spec:** [MVP data model](../specs/001-mvp.md#модель-данных) and Sfera task `hack_tm3-21`.

## Task 1. Exercise the migrated schema

- [x] Add `apps/api/src/db/postgres.integration.test.ts`. Verify the email uniqueness constraint, rejection of missing exam owners and missing ticket exams, the default and valid ticket statuses, rejection of an invalid status, and cascading deletes scoped to the affected owner.
- [x] Add the PostgreSQL Testcontainers module as an API dev dependency and update `package-lock.json`. Wire `npm run test:integration` at the root to the API workspace's integration suite. Keep `npm test` usable without Docker.
- [x] Document the integration command and its Docker prerequisite in `README.md`.
- [x] Run `npm run typecheck`, `npm run build`, `npm test` and `npm run test:integration`. Confirm every integration case runs and the container is removed.

Publish the checked changes from the task branch in an MR to `main` linked to `hack_tm3-21`.
