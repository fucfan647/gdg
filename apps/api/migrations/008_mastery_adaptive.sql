ALTER TABLE assessments
DROP CONSTRAINT IF EXISTS assessments_selection_policy_check;

ALTER TABLE assessments
ADD CONSTRAINT assessments_selection_policy_check
CHECK (selection_policy IN ('approved-filtered-v1', 'mastery-70-20-10-v1'));

ALTER TABLE assessment_items
ADD COLUMN IF NOT EXISTS selection_bucket text CHECK (
  selection_bucket IN ('TARGET', 'REVIEW', 'EXPLORE', 'BACKFILL')
);

ALTER TABLE assessment_items
ADD COLUMN IF NOT EXISTS mastery_probability_snapshot numeric(6, 5) CHECK (
  mastery_probability_snapshot BETWEEN 0.05 AND 0.98
);

CREATE TABLE IF NOT EXISTS mastery_states (
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  skill_id text NOT NULL,
  subject_code text NOT NULL CHECK (subject_code IN ('MATH', 'PHYSICS', 'CHEMISTRY')),
  probability numeric(6, 5) NOT NULL CHECK (probability BETWEEN 0.05 AND 0.98),
  uncertainty numeric(6, 5) NOT NULL CHECK (uncertainty BETWEEN 0.05 AND 1),
  evidence_count integer NOT NULL CHECK (evidence_count >= 1),
  error_tags jsonb NOT NULL CHECK (jsonb_typeof(error_tags) = 'array'),
  last_seen_at timestamptz NOT NULL,
  model_version text NOT NULL CHECK (model_version = 'elo-fractional-v1'),
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (student_id, skill_id)
);

CREATE INDEX IF NOT EXISTS mastery_states_student_subject_idx
ON mastery_states (student_id, subject_code, probability, uncertainty DESC);

CREATE TABLE IF NOT EXISTS mastery_events (
  id text PRIMARY KEY,
  event_name text NOT NULL CHECK (event_name = 'mastery.updated'),
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  skill_id text NOT NULL,
  attempt_id text NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  previous_probability numeric(6, 5) NOT NULL CHECK (
    previous_probability BETWEEN 0.05 AND 0.98
  ),
  new_probability numeric(6, 5) NOT NULL CHECK (new_probability BETWEEN 0.05 AND 0.98),
  evidence_score numeric(6, 5) NOT NULL CHECK (evidence_score BETWEEN 0 AND 1),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  model_version text NOT NULL CHECK (model_version = 'elo-fractional-v1'),
  occurred_at timestamptz NOT NULL,
  UNIQUE (attempt_id, skill_id)
);

CREATE INDEX IF NOT EXISTS mastery_events_student_skill_idx
ON mastery_events (student_id, skill_id, occurred_at DESC);
