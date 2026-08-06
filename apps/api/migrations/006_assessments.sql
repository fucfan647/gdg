CREATE TABLE IF NOT EXISTS question_sources (
  id text PRIMARY KEY,
  publisher text NOT NULL,
  source_url text,
  source_year smallint CHECK (source_year BETWEEN 1900 AND 2100),
  source_citation text NOT NULL,
  license_status text NOT NULL CHECK (
    license_status IN ('OWNED', 'OPEN_LICENSE', 'PERMISSION_GRANTED', 'INTERNAL_AUTHORED')
  ),
  checksum text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS question_contexts (
  id text PRIMARY KEY,
  source_id text NOT NULL REFERENCES question_sources(id),
  content text NOT NULL,
  media_refs jsonb NOT NULL CHECK (jsonb_typeof(media_refs) = 'array'),
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS question_revisions (
  id text PRIMARY KEY,
  question_id text NOT NULL,
  revision smallint NOT NULL CHECK (revision >= 1),
  is_current boolean NOT NULL,
  source_id text NOT NULL REFERENCES question_sources(id),
  source_revision smallint NOT NULL CHECK (source_revision >= 1),
  parent_context_id text REFERENCES question_contexts(id),
  content_hash text NOT NULL UNIQUE,
  subject_code text NOT NULL CHECK (subject_code IN ('MATH', 'PHYSICS', 'CHEMISTRY')),
  subject_name text NOT NULL,
  curriculum_version text NOT NULL,
  grade smallint NOT NULL CHECK (grade = 12),
  domain text NOT NULL,
  topic text NOT NULL,
  cognitive_level text NOT NULL CHECK (
    cognitive_level IN ('REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE', 'EVALUATE', 'CREATE')
  ),
  question_type text NOT NULL CHECK (
    question_type IN (
      'MCQ_SINGLE',
      'TRUE_FALSE_CLUSTER',
      'SHORT_ANSWER',
      'ESSAY',
      'READING_COMPREHENSION'
    )
  ),
  difficulty smallint NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
  stem text NOT NULL,
  options jsonb NOT NULL CHECK (jsonb_typeof(options) = 'array'),
  statements jsonb NOT NULL CHECK (jsonb_typeof(statements) = 'array'),
  answer_format text NOT NULL,
  estimated_minutes smallint NOT NULL CHECK (estimated_minutes BETWEEN 1 AND 120),
  media_refs jsonb NOT NULL CHECK (jsonb_typeof(media_refs) = 'array'),
  formulas_latex jsonb NOT NULL CHECK (jsonb_typeof(formulas_latex) = 'array'),
  explanation_preview text NOT NULL,
  validation_status text NOT NULL CHECK (
    validation_status IN ('DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED')
  ),
  reviewer_id text,
  conflict_flag boolean NOT NULL,
  visibility text NOT NULL CHECK (visibility IN ('PRIVATE', 'STUDENT')),
  created_at timestamptz NOT NULL,
  UNIQUE (question_id, revision)
);

CREATE UNIQUE INDEX IF NOT EXISTS question_revisions_current_idx
ON question_revisions (question_id)
WHERE is_current;

CREATE INDEX IF NOT EXISTS question_revisions_selection_idx
ON question_revisions (subject_code, difficulty, question_type)
WHERE is_current AND validation_status = 'APPROVED' AND visibility = 'STUDENT';

CREATE TABLE IF NOT EXISTS question_skills (
  question_revision_id text NOT NULL REFERENCES question_revisions(id) ON DELETE CASCADE,
  skill_id text NOT NULL,
  weight numeric(4, 3) NOT NULL CHECK (weight > 0 AND weight <= 1),
  PRIMARY KEY (question_revision_id, skill_id)
);

CREATE TABLE IF NOT EXISTS question_solutions (
  question_revision_id text PRIMARY KEY REFERENCES question_revisions(id) ON DELETE CASCADE,
  answer_private jsonb NOT NULL CHECK (jsonb_typeof(answer_private) = 'object'),
  numeric_tolerance numeric(12, 6) CHECK (numeric_tolerance >= 0),
  rubric jsonb NOT NULL CHECK (jsonb_typeof(rubric) = 'array'),
  explanation_steps jsonb NOT NULL CHECK (jsonb_typeof(explanation_steps) = 'array'),
  common_traps jsonb NOT NULL CHECK (jsonb_typeof(common_traps) = 'array'),
  visibility text NOT NULL CHECK (visibility = 'PRIVATE_AFTER_SUBMIT')
);

CREATE TABLE IF NOT EXISTS assessments (
  id text PRIMARY KEY,
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('IN_PROGRESS', 'SUBMITTED')),
  subject_code text NOT NULL CHECK (subject_code IN ('MATH', 'PHYSICS', 'CHEMISTRY')),
  selection_policy text NOT NULL CHECK (selection_policy = 'approved-filtered-v1'),
  submission_id uuid UNIQUE,
  created_at timestamptz NOT NULL,
  submitted_at timestamptz,
  CHECK (
    (status = 'IN_PROGRESS' AND submission_id IS NULL AND submitted_at IS NULL)
    OR (status = 'SUBMITTED' AND submission_id IS NOT NULL AND submitted_at IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS assessment_items (
  id text PRIMARY KEY,
  assessment_id text NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_revision_id text NOT NULL REFERENCES question_revisions(id),
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 15),
  selection_reason text NOT NULL,
  UNIQUE (assessment_id, position),
  UNIQUE (assessment_id, question_revision_id)
);

CREATE TABLE IF NOT EXISTS attempts (
  id text PRIMARY KEY,
  assessment_id text NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  assessment_item_id text NOT NULL REFERENCES assessment_items(id) ON DELETE CASCADE,
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  question_revision_id text NOT NULL REFERENCES question_revisions(id),
  response_json jsonb NOT NULL CHECK (jsonb_typeof(response_json) = 'object'),
  grading_status text NOT NULL CHECK (
    grading_status IN ('CORRECT', 'INCORRECT', 'PARTIAL', 'PENDING_REVIEW')
  ),
  score numeric(6, 5) CHECK (score BETWEEN 0 AND 1),
  max_score numeric(6, 5) NOT NULL CHECK (max_score = 1),
  solution_snapshot jsonb NOT NULL CHECK (jsonb_typeof(solution_snapshot) = 'object'),
  latency_ms integer CHECK (latency_ms BETWEEN 0 AND 7200000),
  confidence smallint CHECK (confidence BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL,
  UNIQUE (assessment_item_id),
  CHECK (
    (grading_status = 'PENDING_REVIEW' AND score IS NULL)
    OR (grading_status <> 'PENDING_REVIEW' AND score IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS attempts_student_question_idx
ON attempts (student_id, question_revision_id, created_at DESC);

CREATE TABLE IF NOT EXISTS learning_events (
  id text PRIMARY KEY,
  event_name text NOT NULL CHECK (event_name = 'learning.attempted'),
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  assessment_id text NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  attempt_id text NOT NULL UNIQUE REFERENCES attempts(id) ON DELETE CASCADE,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  occurred_at timestamptz NOT NULL
);
