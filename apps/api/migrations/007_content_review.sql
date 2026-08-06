ALTER TABLE question_sources
ADD COLUMN IF NOT EXISTS created_by text;

UPDATE question_sources
SET created_by = 'migration'
WHERE created_by IS NULL;

ALTER TABLE question_sources
ALTER COLUMN created_by SET NOT NULL;

ALTER TABLE question_revisions
ADD COLUMN IF NOT EXISTS created_by text;

UPDATE question_revisions
SET created_by = 'migration'
WHERE created_by IS NULL;

ALTER TABLE question_revisions
ALTER COLUMN created_by SET NOT NULL;

ALTER TABLE question_revisions
ADD COLUMN IF NOT EXISTS review_note text;

ALTER TABLE question_revisions
ADD COLUMN IF NOT EXISTS submitted_for_review_at timestamptz;

ALTER TABLE question_revisions
ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE question_revisions
DROP CONSTRAINT IF EXISTS question_revisions_content_hash_key;

CREATE INDEX IF NOT EXISTS question_revisions_content_hash_idx
ON question_revisions (content_hash);

CREATE INDEX IF NOT EXISTS question_revisions_review_queue_idx
ON question_revisions (submitted_for_review_at, created_at)
WHERE validation_status = 'IN_REVIEW';

CREATE TABLE IF NOT EXISTS content_events (
  id text PRIMARY KEY,
  event_name text NOT NULL CHECK (event_name = 'content.approved'),
  question_id text NOT NULL,
  question_revision_id text NOT NULL UNIQUE REFERENCES question_revisions(id),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  occurred_at timestamptz NOT NULL
);
