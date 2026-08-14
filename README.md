# Smart Education Agent

Collaboration-ready, code-free monorepo skeleton for the Smart Education Agent MVP. The product scope and technical architecture are decided; application code and dependencies have intentionally not been generated so the team can create the base project together.

## Decided stack

- React + Vite + TypeScript
- Tailwind CSS
- React Router
- TanStack Query for server state and Zustand for client/UI state
- FastAPI modular monolith with REST `/api/v1`
- PostgreSQL with SQLAlchemy 2.0 and Alembic
- Supabase Auth with Google OAuth
- Gemini API through FastAPI only
- pnpm workspaces for JavaScript and uv for Python
- Vitest/React Testing Library, Pytest, and GitHub Actions

The authoritative list is `PROJECT_DECISIONS.md`.

## Repository layout

```text
.
|-- apps/
|   |-- web/                 # Empty React frontend workspace
|   `-- api/                 # Empty FastAPI backend workspace
|-- packages/
|   `-- shared/              # Empty shared-contract workspace
|-- docs/
|   |-- AI_ARCHITECTURE.md
|   |-- API_CONTRACT.md
|   |-- ARCHITECTURE.md
|   |-- DATABASE_SCHEMA.md
|   `-- GIT_WORKFLOW.md
|-- PROJECT_CONTEXT.md
|-- PROJECT_DECISIONS.md
`-- .env.example
```

Frontend placeholders exist for `auth`, `onboarding`, `dashboard`, `checkin`, `schedule`, `habits`, `profile`, and `analytics` under `apps/web/src/features`. `.gitkeep` files exist only because Git does not track empty directories.

## Read before coding

1. `PROJECT_CONTEXT.md` — MVP users, journey, included features, and exclusions.
2. `PROJECT_DECISIONS.md` — approved technical and delivery decisions.
3. `docs/ARCHITECTURE.md` — application boundaries and dependency direction.
4. `docs/DATABASE_SCHEMA.md` — tables, relationships, constraints, and migration rules.
5. `docs/API_CONTRACT.md` — REST endpoints, formats, errors, and compatibility rules.
6. `docs/AI_ARCHITECTURE.md` — Gemini data flow, output contract, privacy, and failure behavior.
7. `docs/GIT_WORKFLOW.md` — branch, review, CI, and merge process.

## Team start sequence

1. One teammate creates the base React and FastAPI applications according to the decided stack.
2. That base PR establishes pnpm/uv commands, linting, tests, CI, environment loading, database connection, and authentication boundaries.
3. The team reviews and merges the base before feature branches begin.
4. Each teammate then owns a focused feature branch and does not change shared architecture without an explicit PR discussion.

Do not install a different framework or silently reinterpret a `Decided` item. Propose the change in `PROJECT_DECISIONS.md` first.

## Current status

The repository contains documentation and empty placeholders only. There is no application code, dependency lockfile, generated schema, or production secret yet.

Copy `.env.example` only after the base applications establish their loading conventions. Real credentials belong in local ignored environment files and the approved hosting secret manager, never in Git.
