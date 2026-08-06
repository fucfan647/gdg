CREATE TABLE IF NOT EXISTS daily_plans (
  id text PRIMARY KEY,
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  plan_date date NOT NULL,
  version smallint NOT NULL CHECK (version >= 1),
  is_current boolean NOT NULL,
  timezone text NOT NULL,
  plan_status text NOT NULL CHECK (
    plan_status IN ('NORMAL', 'REDUCED_LOAD', 'RECOVERY', 'URGENT_SAFETY')
  ),
  total_study_minutes smallint NOT NULL CHECK (total_study_minutes BETWEEN 0 AND 720),
  load_change_percent smallint NOT NULL CHECK (load_change_percent BETWEEN -100 AND 50),
  assumptions jsonb NOT NULL CHECK (jsonb_typeof(assumptions) = 'array'),
  algorithm_version text NOT NULL,
  source_profile_updated_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  UNIQUE (student_id, plan_date, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS daily_plans_current_student_date_idx
ON daily_plans (student_id, plan_date)
WHERE is_current;

CREATE TABLE IF NOT EXISTS daily_plan_blocks (
  id text PRIMARY KEY,
  plan_id text NOT NULL REFERENCES daily_plans(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 12),
  start_time time NOT NULL,
  end_time time NOT NULL,
  subject_code text NOT NULL CHECK (subject_code IN ('MATH', 'PHYSICS', 'CHEMISTRY')),
  subject_name text NOT NULL,
  topic text NOT NULL,
  activity text NOT NULL,
  method text NOT NULL CHECK (
    method IN (
      'ACTIVE_RECALL',
      'SPACED_REPETITION',
      'GUIDED_EXAMPLE',
      'TIMED_PRACTICE',
      'ERROR_REVIEW',
      'INTERLEAVING',
      'LIGHT_REVIEW'
    )
  ),
  expected_outcome text NOT NULL,
  intensity text NOT NULL CHECK (intensity IN ('LOW', 'MEDIUM', 'HIGH')),
  break_after_minutes smallint NOT NULL CHECK (break_after_minutes BETWEEN 0 AND 30),
  study_minutes smallint NOT NULL CHECK (study_minutes BETWEEN 25 AND 50),
  UNIQUE (plan_id, position),
  CHECK (end_time > start_time)
);
