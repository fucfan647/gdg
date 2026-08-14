# MVP REST API Contract

This document is the implementation contract between `apps/web` and `apps/api`. FastAPI's generated OpenAPI document must match it. If implementation changes the public behavior, update this file in the same pull request.

## Base conventions

- Base path: `/api/v1`
- Media type: `application/json`
- Authentication: `Authorization: Bearer <Supabase access token>`
- Identifiers: UUID strings
- Timestamps: ISO 8601 UTC strings ending in `Z`
- Calendar dates: `YYYY-MM-DD` in the learner's profile timezone
- Request and response fields: `snake_case`
- Unknown request fields are rejected.
- The backend derives the current user from the bearer token; requests never contain an ownership `user_id`.

`GET /health` is the only unversioned, unauthenticated operational endpoint.

## Success responses

Single-resource endpoints return the resource directly. Collection endpoints return:

```json
{
  "items": [],
  "page": {
    "limit": 20,
    "offset": 0,
    "total": 0
  }
}
```

The default `limit` is 20 and the maximum is 100. Use `limit` and `offset` only on endpoints whose data can grow beyond a small fixed result.

Creation returns `201 Created`. Successful updates return `200 OK`. Successful deletion with no body returns `204 No Content`.

## Error responses

All application errors use one shape:

```json
{
  "error": {
    "code": "checkin_already_exists",
    "message": "A check-in already exists for this date.",
    "details": {
      "checkin_date": "2026-08-13"
    }
  }
}
```

`code` is stable and machine-readable. `message` is safe for display but is not an API identifier. `details` is an object and may be empty.

Use these status codes consistently:

| Status | Meaning |
| --- | --- |
| `400` | Invalid operation that is not field validation |
| `401` | Missing, invalid, or expired authentication |
| `403` | Authenticated but not permitted |
| `404` | Resource not found within the current user's scope |
| `409` | Uniqueness or state conflict |
| `422` | Request field validation failed |
| `429` | Rate limit reached |
| `500` | Unexpected internal failure; no stack trace or secret in the response |
| `502` | Upstream AI provider failure |
| `504` | Upstream AI provider timeout |

Do not reveal whether another user's resource exists. Return `404` when a resource is outside the authenticated user's scope.

## Endpoint inventory

### Session and profile

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/users/me` | Return current application user and onboarding state |
| `GET` | `/profile/me` | Return the current learner profile |
| `PATCH` | `/profile/me` | Update allowed profile fields |

Supabase handles OAuth initiation, callback, session refresh, and sign-out. FastAPI does not accept or store passwords.

### Check-ins

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/checkins` | Create the authenticated learner's check-in |
| `GET` | `/checkins` | List own check-ins; filters: `date_from`, `date_to`, `limit`, `offset` |
| `GET` | `/checkins/{checkin_id}` | Return one own check-in |
| `PATCH` | `/checkins/{checkin_id}` | Update one own check-in |

There is no check-in delete endpoint in the MVP. Creating a second check-in for the same local date returns `409 checkin_already_exists`.

### Habits and completion logs

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/habits` | Create a habit |
| `GET` | `/habits` | List own habits; filter: `status=active|archived|all` |
| `GET` | `/habits/{habit_id}` | Return one own habit |
| `PATCH` | `/habits/{habit_id}` | Update one own habit |
| `POST` | `/habits/{habit_id}/archive` | Archive a habit |
| `POST` | `/habits/{habit_id}/restore` | Restore an archived habit |
| `PUT` | `/habits/{habit_id}/logs/{log_date}` | Create or replace completion for one date |
| `GET` | `/habits/{habit_id}/logs` | List completion logs; filters: `date_from`, `date_to` |

`PUT` is idempotent for one habit and date. Archived habits remain readable but do not accept new completion logs.

### Schedule

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/schedule-items` | Create a schedule item |
| `GET` | `/schedule-items` | List own items; filters: `starts_from`, `starts_to`, `status`, `limit`, `offset` |
| `GET` | `/schedule-items/{item_id}` | Return one own item |
| `PATCH` | `/schedule-items/{item_id}` | Update one own item or its status |
| `DELETE` | `/schedule-items/{item_id}` | Delete one own item |

The backend rejects an `ends_at` value that is not later than `starts_at`.

### Dashboard and analytics

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/dashboard/today` | Return today's schedule, active habits, check-in state, and weekly summary |
| `GET` | `/analytics/weekly` | Return seven-day check-in and habit metrics; optional `week_start` |

These endpoints own aggregation rules. The frontend must not independently define completion rates or date-window behavior.

### AI insights

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/ai/insights` | Generate and store a validated insight for an explicit user request |
| `GET` | `/ai/insights` | List own prior insights with `limit` and `offset` |
| `GET` | `/ai/insights/{insight_id}` | Return one own insight |

The create request contains an optional `period_start` and `period_end`, not arbitrary prompt text. The backend chooses the prompt and reads allowed source data itself.

The insight response contains:

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "period_start": "2026-08-07",
  "period_end": "2026-08-13",
  "summary": "Your study routine was most consistent in the morning.",
  "observations": [
    "Habit completion improved on days with a scheduled study block."
  ],
  "suggested_actions": [
    "Schedule one focused study block for tomorrow morning."
  ],
  "created_at": "2026-08-13T08:00:00Z"
}
```

The API returns at most three observations and three suggested actions. Suggestions are plain advisory text, not executable commands.

## Compatibility rules

- Adding an optional response field is backward-compatible.
- Removing or renaming a field, changing its type, or changing endpoint semantics requires a new API version or a coordinated migration agreed in a pull request.
- Generated TypeScript types may be derived from OpenAPI and placed in `packages/shared`; do not maintain conflicting handwritten duplicates.
- Examples in tests and documentation use synthetic data only.
