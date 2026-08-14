# MVP Database Schema

This document defines the minimum application schema for the MVP. It is a contract for implementation, not a migration file. SQLAlchemy models and Alembic migrations must preserve these names, ownership rules, constraints, and relationships unless `PROJECT_DECISIONS.md` is changed through a pull request.

## Conventions

- PostgreSQL is the database.
- Table and column names use `snake_case`.
- Application identifiers use UUIDs.
- Timestamp columns use `timestamptz` and are stored in UTC.
- User-facing calendar dates use PostgreSQL `date` and are interpreted in the profile timezone.
- Mutable tables include `created_at` and `updated_at` where applicable.
- The backend generates UUIDs and timestamps; clients do not choose ownership fields.
- Passwords and OAuth credentials are never stored in application tables.

## Relationships

```text
Supabase auth.users
        |
        | 1:1
        v
      users -------- 1:1 -------- profiles
        |
        | 1:N
        +---- checkins
        +---- habits -------- 1:N -------- habit_logs
        +---- schedule_items
        `---- ai_insights
```

## Tables

### `users`

Application identity linked to the provider-managed Supabase user.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | Primary key; references Supabase `auth.users.id`; never client-supplied |
| `role` | `text` | Required; MVP value is `learner` |
| `created_at` | `timestamptz` | Required; server default |
| `updated_at` | `timestamptz` | Required; maintained by the application |

Do not duplicate passwords, provider access tokens, or refresh tokens here.

### `profiles`

One learner profile per user.

| Column | Type | Rules |
| --- | --- | --- |
| `user_id` | `uuid` | Primary key and foreign key to `users.id`; cascade on user deletion |
| `display_name` | `text` | Required; 1–100 characters |
| `timezone` | `text` | Required IANA timezone, such as `Asia/Ho_Chi_Minh` |
| `education_level` | `text` | Optional; maximum 100 characters |
| `learning_goal` | `text` | Optional; maximum 1,000 characters |
| `onboarding_completed_at` | `timestamptz` | Nullable until onboarding is complete |
| `created_at` | `timestamptz` | Required |
| `updated_at` | `timestamptz` | Required |

### `checkins`

One daily reflection per learner and local calendar date.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | Required foreign key to `users.id`; cascade on user deletion |
| `checkin_date` | `date` | Required; interpreted in the profile timezone |
| `mood` | `smallint` | Required; integer from 1 to 5 |
| `energy` | `smallint` | Required; integer from 1 to 5 |
| `focus` | `smallint` | Required; integer from 1 to 5 |
| `note` | `text` | Optional; maximum 2,000 characters |
| `created_at` | `timestamptz` | Required |
| `updated_at` | `timestamptz` | Required |

Constraint: unique (`user_id`, `checkin_date`).

### `habits`

A learner-owned recurring study habit.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | Required foreign key to `users.id`; cascade on user deletion |
| `title` | `text` | Required; 1–120 characters |
| `description` | `text` | Optional; maximum 1,000 characters |
| `frequency` | `text` | Required; `daily` or `weekly` |
| `target_count` | `smallint` | Required; positive integer; daily habits use `1` |
| `archived_at` | `timestamptz` | Nullable; non-null means hidden from active work |
| `created_at` | `timestamptz` | Required |
| `updated_at` | `timestamptz` | Required |

### `habit_logs`

A dated completion record for a habit.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `habit_id` | `uuid` | Required foreign key to `habits.id`; cascade on habit deletion |
| `log_date` | `date` | Required; interpreted in the owner's profile timezone |
| `completed` | `boolean` | Required |
| `created_at` | `timestamptz` | Required |
| `updated_at` | `timestamptz` | Required |

Constraint: unique (`habit_id`, `log_date`). Ownership is derived through `habits.user_id` and must be checked by the backend.

### `schedule_items`

A learner-owned planned activity.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | Required foreign key to `users.id`; cascade on user deletion |
| `title` | `text` | Required; 1–160 characters |
| `description` | `text` | Optional; maximum 2,000 characters |
| `starts_at` | `timestamptz` | Required |
| `ends_at` | `timestamptz` | Required; later than `starts_at` |
| `status` | `text` | Required; `planned`, `completed`, or `cancelled` |
| `created_at` | `timestamptz` | Required |
| `updated_at` | `timestamptz` | Required |

### `ai_insights`

Validated AI output retained for the learner who requested it.

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | Required foreign key to `users.id`; cascade on user deletion |
| `period_start` | `date` | Required source-data window start |
| `period_end` | `date` | Required source-data window end |
| `result` | `jsonb` | Required; validated against the output contract in `AI_ARCHITECTURE.md` |
| `model_name` | `text` | Required deployed Gemini model identifier |
| `prompt_version` | `text` | Required application prompt version |
| `created_at` | `timestamptz` | Required |

Do not store the assembled prompt, secrets, or raw authentication data. Avoid duplicating free-text check-in notes in this table.

## Required indexes

- `checkins (user_id, checkin_date desc)`
- `habits (user_id, archived_at)`
- `habit_logs (habit_id, log_date desc)`
- `schedule_items (user_id, starts_at)`
- `ai_insights (user_id, created_at desc)`

Primary-key and unique constraints create their normal PostgreSQL indexes in addition to the list above.

## Ownership and deletion

- Every application query starts from the authenticated Supabase user UUID.
- Clients cannot send or override `user_id`.
- A learner may only read and mutate their own rows.
- Deleting an account cascades through application-owned data after the product presents explicit confirmation.
- Habits are archived for normal user removal; schedule items may be hard-deleted in the MVP.
- Logs and insights cannot outlive their owning user or habit.

Authorization must be enforced in FastAPI even if PostgreSQL Row Level Security is also enabled.

## Migration rules

- Alembic is the only supported way to change the application schema.
- Every schema-changing PR includes an upgrade and a tested downgrade when technically safe.
- A migration must apply to an empty database and to the previous committed schema.
- Never rewrite an Alembic migration that has already reached `main`; create a new migration.
- Seed scripts may use synthetic local data only and must not contain real user information.
