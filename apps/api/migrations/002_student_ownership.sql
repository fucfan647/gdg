ALTER TABLE students
ADD COLUMN IF NOT EXISTS auth_user_id text;

CREATE INDEX IF NOT EXISTS students_auth_user_id_idx
ON students (auth_user_id);
