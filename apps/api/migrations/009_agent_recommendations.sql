CREATE TABLE IF NOT EXISTS agent_recommendations (
  id text PRIMARY KEY,
  student_id text NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  recommendation_date date NOT NULL,
  learning_goal text NOT NULL CHECK (char_length(learning_goal) BETWEEN 1 AND 500),
  plan_id text NOT NULL REFERENCES daily_plans(id) ON DELETE RESTRICT,
  plan_version integer NOT NULL CHECK (plan_version >= 1),
  input_hash char(64) NOT NULL,
  context_snapshot jsonb NOT NULL CHECK (jsonb_typeof(context_snapshot) = 'object'),
  output jsonb NOT NULL CHECK (jsonb_typeof(output) = 'object'),
  prompt_version text NOT NULL CHECK (prompt_version = 'gemini-advisor-v1'),
  model_id text NOT NULL,
  model_version text NOT NULL,
  prompt_token_count integer CHECK (prompt_token_count >= 0),
  candidate_token_count integer CHECK (candidate_token_count >= 0),
  total_token_count integer CHECK (total_token_count >= 0),
  generated_at timestamptz NOT NULL,
  UNIQUE (student_id, request_id)
);

CREATE INDEX IF NOT EXISTS agent_recommendations_student_date_idx
ON agent_recommendations (student_id, recommendation_date, generated_at DESC);
