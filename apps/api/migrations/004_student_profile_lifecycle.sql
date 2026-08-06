ALTER TABLE students
ALTER COLUMN auth_user_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS students_auth_user_id_unique_idx
ON students (auth_user_id);
