# MVP AI Architecture

The MVP uses Gemini to produce a structured, advisory learning insight from the authenticated learner's existing application data. It is not an autonomous agent and has no direct write access to core data.

## Request flow

```text
Learner clicks “Generate insight”
               |
               v
React web application
               |
               | POST /api/v1/ai/insights + Supabase bearer token
               v
FastAPI authentication and request validation
               |
               v
Load minimum authorized data from PostgreSQL
               |
               v
Build versioned server-side prompt
               |
               v
Gemini API structured response
               |
               v
Validate with Pydantic
               |
               +---- invalid/provider error ----> safe API error
               |
               v
Store validated insight and return it to the learner
```

## Trust boundaries

- The browser never receives `GEMINI_API_KEY` and never calls Gemini directly.
- FastAPI derives the learner UUID from the verified Supabase JWT.
- The client cannot choose a different `user_id` or submit arbitrary source records.
- Gemini output is untrusted until it passes the strict Pydantic output model.
- AI output is treated as content, never as SQL, HTML, code, or an executable action.

## Allowed input

For the requested date window, FastAPI may use:

- profile timezone, education level, and learning goal;
- numeric mood, energy, and focus values;
- habit titles, frequency, and completion totals;
- schedule titles, durations, and completion status;
- aggregate weekly metrics computed by the backend.

Free-text check-in notes are excluded from the first MVP implementation. Adding them requires an explicit privacy decision and UI disclosure.

Never send authentication tokens, email addresses, provider identifiers, secrets, database IDs, or data belonging to another user.

## Output contract

Gemini must return structured JSON equivalent to:

```json
{
  "summary": "One concise summary.",
  "observations": ["Up to three evidence-based observations."],
  "suggested_actions": ["Up to three small, practical next actions."]
}
```

Validation rules:

- `summary`: required, 1–500 characters;
- `observations`: 1–3 strings, each 1–300 characters;
- `suggested_actions`: 1–3 strings, each 1–300 characters;
- no extra fields;
- no URLs, executable instructions, diagnoses, grades presented as facts, or claims unsupported by the supplied data.

The API stores only output that passes validation.

## Prompt management

- Prompts live in the backend AI module, not in frontend code or environment variables.
- Every prompt has an application-controlled version such as `insight-v1`.
- Store `prompt_version` and the exact deployed Gemini model name with each result.
- Prompt changes require tests with fixed synthetic fixtures and review in a focused pull request.
- Do not place user data in system instructions; insert it only into the designated structured context section.

## Failure behavior

- Use a bounded upstream timeout of 20 seconds.
- Retry once only for a transient rate-limit or provider 5xx response, with short jittered backoff.
- Do not retry authentication errors, invalid requests, safety refusals, or output-validation failures.
- Return `429` for an application/provider rate limit, `502` for provider or validation failure, and `504` for timeout.
- Do not store a partial or invalid insight.
- The frontend keeps existing user data usable and presents a retry action; it must not fabricate fallback AI content.

## MVP limits

- One generation request may cover at most 30 days.
- Apply a per-user application rate limit before calling Gemini.
- Only one insight generation runs concurrently per user.
- Generation is synchronous for the MVP; add a job queue only when measured latency or load requires it.
- The model cannot call tools, browse, execute code, or invoke application endpoints.
- The model cannot create, edit, complete, archive, or delete habits, check-ins, profiles, or schedule items.

## Safety and privacy

- The UI labels results as AI-generated suggestions.
- Suggested actions require the learner to perform any corresponding application change manually.
- Do not ask Gemini for medical, mental-health, or high-stakes educational diagnoses.
- Log operational metadata such as latency, status, model, and prompt version, but not assembled prompts or learner content.
- Do not expose provider error bodies directly to the client.
- Data retention and deletion must follow the owning user's account-deletion flow.

## Required tests

- an unauthenticated request cannot generate an insight;
- one learner cannot use another learner's data;
- the selected date window is enforced and limited to 30 days;
- only allowed fields enter the model context;
- valid structured output is accepted and stored;
- extra, missing, or oversized output fields are rejected;
- timeout, rate limit, safety refusal, and provider failure return the documented safe errors;
- no Gemini credential is present in the frontend build or API response.
