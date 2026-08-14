# Project Context

## Project

**Name:** Smart Education Agent

**Release:** MVP

**Primary user:** An individual learner who wants to plan study activity, maintain habits, reflect daily, and receive understandable progress insights.

The repository is a code-free monorepo skeleton. One teammate should create the agreed base applications before feature development is split across the team.

## MVP objective

Give a learner one simple loop:

1. sign in with Google;
2. complete a short profile and onboarding;
3. create study habits and schedule items;
4. submit one daily check-in;
5. view today's dashboard and basic weekly analytics;
6. explicitly request a personalized AI insight based on their own data.

The MVP succeeds when a learner can complete this loop without manual database work or assistance from the development team.

## Included features

### Authentication

- Sign in and sign out using Google through Supabase Auth.
- Restore an authenticated session.
- Protect authenticated application routes.

### Onboarding and profile

- Capture display name, timezone, education level, primary learning goal, and onboarding completion.
- Let the learner view and update their own profile.

### Daily check-in

- Submit at most one check-in per local calendar day.
- Record mood, energy, focus, and an optional note.
- View and update the learner's own check-in for that day.

### Habits

- Create, view, edit, archive, and restore personal study habits.
- Support daily and weekly frequency for the MVP.
- Record habit completion and show basic completion progress.

### Schedule

- Create, view, edit, complete, and delete personal schedule items.
- Store timestamps in UTC and present them in the profile timezone.
- No external calendar synchronization in the MVP.

### Dashboard

- Show today's schedule, active habits, today's check-in state, and a concise weekly progress summary.
- Dashboard data comes from one backend summary endpoint rather than multiple client-computed business rules.

### Analytics

- Show seven-day habit completion and check-in trends.
- Keep metrics descriptive; no predictive scoring in the MVP.

### AI insight

- Generate one structured insight when the learner explicitly requests it.
- Use recent check-ins, habit completion, schedule progress, and the learning goal.
- Return a short summary, up to three observations, and up to three suggested next actions.
- Treat suggestions as advisory; they never modify application data automatically.

## Out of scope for the MVP

- teacher, parent, administrator, classroom, or organization accounts;
- social features, messaging, leaderboards, or shared schedules;
- autonomous agents or automatic modification of habits and schedules;
- continuous chat, voice, file uploads, and document analysis;
- payments, subscriptions, push notifications, and external calendar sync;
- advanced forecasting, recommendation ranking, or model fine-tuning;
- offline-first support and native mobile applications.

An out-of-scope item requires a later decision before implementation.

## Feature work areas

Frontend placeholders live under `apps/web/src/features`:

- `auth`
- `onboarding`
- `dashboard`
- `checkin`
- `schedule`
- `habits`
- `profile`
- `analytics`

AI insight UI belongs to the feature that presents it—initially `dashboard`. Backend AI integration remains a dedicated internal module inside `apps/api`.

## Working principles

- Read this file and `PROJECT_DECISIONS.md` before starting work.
- Do not change a `Decided` item inside an unrelated feature PR.
- Keep feature-specific code inside its feature; move code to `packages/shared` only when it is intentionally shared across applications.
- The backend is the authority for validation, authorization, and business rules.
- Scope every user-owned database operation to the authenticated user.
- Store timestamps in UTC and convert them for display using the user's timezone.
- Never commit production secrets, tokens, private keys, or real user data.

## MVP acceptance gate

Before calling the MVP complete:

- every included user flow has written acceptance criteria and automated coverage for critical behavior;
- database migrations apply cleanly to an empty database;
- the API contract matches the generated OpenAPI schema;
- frontend and backend checks pass in CI;
- authorization tests prove one learner cannot read or mutate another learner's data;
- AI output is validated, failures are handled, and no Gemini credential is exposed to the browser.
