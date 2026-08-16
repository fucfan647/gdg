# Database Schema (PostgreSQL / Supabase)

## Tables

### 1. `profiles`
- `id` (UUID, PK, references `auth.users`)
- `email` (TEXT, NOT NULL)
- `full_name` (TEXT, NOT NULL)
- `avatar_url` (TEXT)
- `grade_level` (TEXT: lop_10, lop_11, lop_12, on_thi_lai, other)
- `primary_goal` (TEXT: university_exam, improve_grades)
- `target_exam_group` (TEXT: A00, A01, B00, C00, D01, etc.)
- `selected_subjects` (TEXT[] or JSONB)
- `daily_focus_target_minutes` (INTEGER, DEFAULT 90)
- `study_time_preference` (TEXT: morning, afternoon, evening)
- `is_onboarded` (BOOLEAN, DEFAULT FALSE)
- `created_at` (TIMESTAMPTZ, DEFAULT NOW())
- `updated_at` (TIMESTAMPTZ, DEFAULT NOW())

### 2. `daily_checkins`
- `id` (UUID, PK)
- `user_id` (UUID, FK -> profiles.id)
- `checkin_date` (DATE, NOT NULL)
- `mood_score` (INTEGER, 1-5)
- `energy_score` (INTEGER, 1-5)
- `stress_level` (INTEGER, 1-5)
- `note` (TEXT)
- `created_at` (TIMESTAMPTZ, DEFAULT NOW())

### 3. `habits`
- `id` (UUID, PK)
- `user_id` (UUID, FK -> profiles.id)
- `title` (TEXT, NOT NULL)
- `category` (TEXT)
- `frequency` (TEXT: daily, weekly)
- `is_active` (BOOLEAN, DEFAULT TRUE)
- `created_at` (TIMESTAMPTZ)

### 4. `habit_logs`
- `id` (UUID, PK)
- `habit_id` (UUID, FK -> habits.id)
- `user_id` (UUID, FK -> profiles.id)
- `completed_date` (DATE, NOT NULL)
- `created_at` (TIMESTAMPTZ)

### 5. `schedules`
- `id` (UUID, PK)
- `user_id` (UUID, FK -> profiles.id)
- `subject_id` (TEXT, NOT NULL)
- `title` (TEXT, NOT NULL)
- `start_time` (TIMESTAMPTZ, NOT NULL)
- `end_time` (TIMESTAMPTZ, NOT NULL)
- `difficulty_level` (TEXT: low, medium, high)
- `status` (TEXT: pending, in_progress, completed)
