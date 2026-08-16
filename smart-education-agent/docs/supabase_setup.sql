# Supabase Database Setup — Smart Education Agent

## 1. Bảng `profiles`

Bảng này được tự động tạo row khi user đăng ký qua Google OAuth,
thông qua trigger `on_auth_user_created`.

```sql
-- Tạo bảng profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  grade_level TEXT DEFAULT 'lop_12'
    CHECK (grade_level IN ('lop_10', 'lop_11', 'lop_12', 'on_thi_lai', 'other')),
  primary_goal TEXT DEFAULT 'university_exam'
    CHECK (primary_goal IN ('university_exam', 'improve_grades')),
  target_exam_group TEXT,
  selected_subjects JSONB DEFAULT '[]'::jsonb,
  daily_focus_target_minutes INTEGER DEFAULT 90,
  study_time_preference TEXT DEFAULT 'morning'
    CHECK (study_time_preference IN ('morning', 'afternoon', 'evening', 'flexible')),
  is_onboarded BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index cho truy vấn profile theo user
CREATE INDEX IF NOT EXISTS idx_profiles_id ON public.profiles(id);
```

## 2. Trigger tự tạo profile khi user mới đăng ký

```sql
-- Function tạo profile tự động
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    NEW.raw_user_meta_data ->> 'avatar_url'
  );
  RETURN NEW;
END;
$$;

-- Trigger kích hoạt sau khi user mới được tạo trong auth.users
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
```

## 3. Row Level Security (RLS)

```sql
-- Bật RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Policy: User chỉ xem được profile của chính mình
CREATE POLICY "Users can view own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

-- Policy: User chỉ cập nhật được profile của chính mình
CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Policy: Cho phép insert qua trigger (service role)
CREATE POLICY "Service role can insert profiles"
  ON public.profiles
  FOR INSERT
  WITH CHECK (true);
```

## 4. Cấu hình Google OAuth trên Supabase

1. Vào **Supabase Dashboard** → **Authentication** → **Providers**
2. Bật **Google** provider
3. Điền **Client ID** và **Client Secret** từ Google Cloud Console
4. Vào **URL Configuration** → **Redirect URLs**, thêm:
   - `http://localhost:3000/auth/callback` (development)
   - `https://your-domain.com/auth/callback` (production)

## 5. Updated at trigger

```sql
-- Function cập nhật updated_at tự động
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();
```
