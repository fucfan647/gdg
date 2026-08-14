# Git and Pull Request Workflow

## One-time repository settings

After publishing to GitHub, protect `main` with these required rules:

- require a pull request before merging;
- require at least one approval;
- dismiss stale approvals when new commits are pushed;
- require conversation resolution;
- require the documented status checks once CI exists;
- block force pushes and branch deletion.

No teammate, including repository administrators during normal work, pushes feature code directly to `main`.

## Base-project PR first

Before feature work begins, one teammate creates a `chore/base-project` branch and implements only the agreed foundations:

- React + Vite + TypeScript, Tailwind, React Router, TanStack Query, and Zustand wiring;
- FastAPI, SQLAlchemy 2.0, Alembic, Pydantic, and uv project setup;
- pnpm workspace configuration;
- environment loading with no committed secrets;
- Supabase JWT verification boundary;
- lint, typecheck, test, and build commands;
- GitHub Actions for required CI checks.

The base PR must not implement product features. Feature branches start only after this PR is reviewed and merged.

## Start work

Update local `main`, then create a focused branch:

```bash
git switch main
git pull --ff-only
git switch -c feature/checkin-form
```

Supported prefixes:

- `feature/` for product work;
- `fix/` for bug fixes;
- `docs/` for documentation only;
- `chore/` for tooling and maintenance.

Use short kebab-case names, for example `feature/dashboard-summary` or `fix/auth-redirect`.

## Commit and publish a branch

Keep commits small and descriptive:

```bash
git add apps/web/src/features/checkin
git commit -m "feat(checkin): add daily response form"
git push -u origin feature/checkin-form
```

Recommended commit prefixes are `feat`, `fix`, `docs`, `test`, `refactor`, and `chore`.

Do not commit directly generated environment files, local databases, credentials, production data, or dependency folders.

## Open a pull request

- Target `main`.
- Keep one product concern per PR.
- Explain the behavior and link its issue/task.
- Include screenshots for visible UI changes.
- Add test instructions and identify any deferred work.
- Call out changes to shared contracts or project decisions.
- Request review from at least one teammate who did not author the change.
- Confirm database changes include an Alembic migration.
- Confirm API behavior changes update `docs/API_CONTRACT.md` and generated OpenAPI types.
- Confirm AI behavior changes update `docs/AI_ARCHITECTURE.md` and its contract tests.

Required CI checks after the base-project PR establishes them:

- frontend lint;
- frontend typecheck;
- frontend tests;
- frontend production build;
- backend lint/format check;
- backend Pytest suite;
- Alembic migration validation on an empty PostgreSQL database;
- secret scanning if enabled in the GitHub organization.

Prefer squash merging so `main` stays readable. Delete the remote feature branch after merge.

## Avoid merge conflicts

- Do not reformat unrelated files.
- Coordinate before editing shared layout, root configuration, or `packages/shared`.
- Sync long-lived work with `main` before requesting final review.
- Split architectural changes from feature implementation when practical.

## Publish this local repository

Create an empty GitHub repository named `smart-education-agent` without adding a README, license, or `.gitignore`, then run one of the following from this repository.

HTTPS:

```bash
git remote add origin https://github.com/<YOUR_ORG_OR_USERNAME>/smart-education-agent.git
git push -u origin main
```

SSH:

```bash
git remote add origin git@github.com:<YOUR_ORG_OR_USERNAME>/smart-education-agent.git
git push -u origin main
```

If GitHub CLI is installed and authenticated, the equivalent command is:

```bash
gh repo create smart-education-agent --private --source=. --remote=origin --push
```
