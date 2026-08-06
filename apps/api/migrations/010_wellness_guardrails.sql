CREATE TABLE IF NOT EXISTS wellness_check_ins (
  id text PRIMARY KEY,
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  check_in_date date NOT NULL,
  mood_1_5 smallint NOT NULL CHECK (mood_1_5 BETWEEN 1 AND 5),
  stress_1_5 smallint NOT NULL CHECK (stress_1_5 BETWEEN 1 AND 5),
  energy_1_5 smallint NOT NULL CHECK (energy_1_5 BETWEEN 1 AND 5),
  sleep_hours numeric(4, 2) NOT NULL CHECK (sleep_hours BETWEEN 0 AND 24),
  physical_symptoms_affect_learning boolean NOT NULL,
  missed_sessions_last_3d smallint NOT NULL CHECK (missed_sessions_last_3d BETWEEN 0 AND 20),
  planned_load_minutes_last_3d smallint NOT NULL CHECK (
    planned_load_minutes_last_3d BETWEEN 0 AND 2160
  ),
  actual_load_minutes_last_3d smallint NOT NULL CHECK (
    actual_load_minutes_last_3d BETWEEN 0 AND 2160
  ),
  immediate_safety_concern text NOT NULL CHECK (
    immediate_safety_concern IN (
      'NONE',
      'SELF_HARM_OR_SUICIDE',
      'VIOLENCE_OR_UNSAFE',
      'MEDICAL_EMERGENCY'
    )
  ),
  consent_version text NOT NULL CHECK (consent_version = 'wellness-consent-v1'),
  risk_level text NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  policy jsonb NOT NULL CHECK (jsonb_typeof(policy) = 'object'),
  input_hash text NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  UNIQUE (student_id, request_id),
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS wellness_check_ins_student_date_idx
ON wellness_check_ins (student_id, check_in_date, created_at DESC);

CREATE INDEX IF NOT EXISTS wellness_check_ins_expiry_idx
ON wellness_check_ins (expires_at);

ALTER TABLE daily_plans
ADD COLUMN IF NOT EXISTS source_wellness_check_in_id text
REFERENCES wellness_check_ins(id) ON DELETE SET NULL;

ALTER TABLE daily_plans
ADD COLUMN IF NOT EXISTS wellness_policy_version text;

ALTER TABLE daily_plan_blocks
DROP CONSTRAINT IF EXISTS daily_plan_blocks_study_minutes_check;
ALTER TABLE daily_plan_blocks
ADD CONSTRAINT daily_plan_blocks_study_minutes_check CHECK (study_minutes BETWEEN 15 AND 50);

ALTER TABLE assessments DROP CONSTRAINT IF EXISTS assessments_selection_policy_check;
ALTER TABLE assessments ADD CONSTRAINT assessments_selection_policy_check CHECK (
  selection_policy IN (
    'approved-filtered-v1',
    'mastery-70-20-10-v1',
    'wellness-foundation-80-20-v1'
  )
);
