# Architecture Overview

The Smart Education Agent is a monorepo containing a React web application, a FastAPI modular monolith, and a shared-contract package. The repository currently contains documentation and empty placeholders only.

## System context

```text
Browser
  |
  | HTTPS + Supabase bearer JWT
  v
React web application
  |
  | REST /api/v1
  v
FastAPI modular monolith
  |                 |
  | SQLAlchemy      | Gemini SDK
  v                 v
PostgreSQL       Gemini API

Supabase Auth issues the user session; FastAPI verifies it.
```

The web application never connects directly to PostgreSQL or Gemini. Supabase Auth client calls are limited to provider-managed authentication and session handling.

## Workspace boundaries

### `apps/web`

The React + Vite + TypeScript frontend owns:

- routes and screen composition;
- Tailwind-based presentation;
- TanStack Query hooks and API integration;
- Zustand stores for client/UI state only;
- browser-side session integration with Supabase Auth;
- accessible loading, empty, error, and success states.

Server data remains in TanStack Query. Do not copy API resources into Zustand.

Feature-specific components, hooks, tests, and types stay under `src/features/<feature>` until genuinely reused.

### `apps/api`

The FastAPI modular monolith owns:

- JWT verification and authorization;
- REST request/response validation;
- business rules and cross-feature orchestration;
- SQLAlchemy persistence and Alembic migrations;
- dashboard and analytics aggregation;
- Gemini prompt construction, calls, and output validation.

Organize the backend by domain module rather than by generic technical folders. A module may contain its router, schemas, service flow, and persistence model together. Shared infrastructure such as configuration, database session management, authentication, and error handling stays in a small application core.

Do not split services or add a message broker for the MVP.

### `packages/shared`

This workspace owns deliberately shared contracts, especially TypeScript types generated from FastAPI OpenAPI. It must not contain backend Python models, frontend components, business logic, or secrets.

Generated API types are preferred over parallel handwritten request/response definitions.

## Dependency direction

```text
apps/web -----> packages/shared

apps/web ---- REST/OpenAPI ----> apps/api ----> PostgreSQL
                                     |
                                     `----------> Gemini API
```

- Applications may depend on shared contracts.
- Shared contracts do not depend on either application.
- Frontend features do not import another feature's internal files.
- Backend domain modules communicate through explicit public services or orchestration, not database-model imports scattered across modules.
- The database and AI provider never become browser dependencies.

## Frontend feature convention

Each placeholder currently contains only `.gitkeep`. Delete that marker when real files are added. Use only the folders a feature actually needs, for example:

```text
features/checkin/
|-- api/
|-- components/
|-- pages/
|-- types.ts
|-- index.ts
`-- README.md
```

Routing composition belongs at the application level. Reusable UI primitives may move to a shared frontend area only after at least two real usages demonstrate the common contract.

## Backend module convention

The base-project owner should create modules aligned with the API and schema domains:

```text
auth
profiles
checkins
habits
schedule
dashboard
analytics
ai
```

This list defines ownership, not mandatory nested boilerplate. Keep the full request flow readable and avoid unused layers.

## Data and time

- PostgreSQL is the source of truth.
- SQLAlchemy 2.0 is the ORM and Alembic owns migrations.
- Store timestamps in UTC; interpret calendar dates in the profile's IANA timezone.
- FastAPI derives user ownership from the verified token.
- The frontend cannot choose a record's `user_id`.
- Detailed schema rules are in `DATABASE_SCHEMA.md`.

## API and AI boundaries

- All application endpoints are REST under `/api/v1`.
- FastAPI's OpenAPI output is the machine-readable contract.
- Public API behavior follows `API_CONTRACT.md`.
- AI calls follow `AI_ARCHITECTURE.md`.
- AI is advisory and cannot mutate core data in the MVP.

## Deliberate MVP exclusions

- microservices;
- Nx, Turborepo, or another monorepo task runner;
- event brokers and background queues;
- GraphQL;
- direct frontend database or Gemini access;
- speculative abstractions for later features.

Add an excluded component only through a decision PR showing a current requirement that the existing architecture cannot meet cleanly.
