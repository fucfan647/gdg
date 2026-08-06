CREATE TABLE IF NOT EXISTS students (
  id text PRIMARY KEY,
  grade smallint NOT NULL CHECK (grade = 12),
  timezone text NOT NULL,
  available_time_windows jsonb NOT NULL CHECK (jsonb_typeof(available_time_windows) = 'array'),
  target_sleep_window jsonb NOT NULL CHECK (jsonb_typeof(target_sleep_window) = 'object'),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS admission_goals (
  student_id text PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  exam_year smallint NOT NULL CHECK (exam_year BETWEEN 2025 AND 2100),
  target_total_score numeric(5, 2) NOT NULL CHECK (target_total_score BETWEEN 0 AND 60)
);

CREATE TABLE IF NOT EXISTS subject_goals (
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_code text NOT NULL,
  subject_name text NOT NULL,
  current_score numeric(4, 2) NOT NULL CHECK (current_score BETWEEN 0 AND 10),
  target_score numeric(4, 2) NOT NULL CHECK (target_score BETWEEN 0 AND 10),
  PRIMARY KEY (student_id, subject_code),
  CHECK (target_score >= current_score)
);
