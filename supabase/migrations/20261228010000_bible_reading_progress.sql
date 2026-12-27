-- EKODI-BIBLE-READING-PLAN-001 stage 2: per-member reading progress and plan settings.
-- Additive and idempotent. Members read and write only their own rows; nothing is public.
-- Reading progress is a private record for the member and is never used to rate faith.
-- The standard plan itself lives in the repository (bible/data/plans) and is never written here.

CREATE TABLE IF NOT EXISTS public.bible_reading_progress (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id text NOT NULL CHECK (plan_id IN ('mccheyne')),
  reading_date date NOT NULL CHECK (reading_date BETWEEN DATE '2000-01-01' AND DATE '2200-12-31'),
  column_id text NOT NULL CHECK (column_id IN ('family-1','family-2','secret-1','secret-2')),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id, reading_date, column_id)
);
CREATE INDEX IF NOT EXISTS bible_reading_progress_user_recent_idx
  ON public.bible_reading_progress(user_id, plan_id, reading_date DESC);
ALTER TABLE public.bible_reading_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bible_reading_progress FROM anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON public.bible_reading_progress TO authenticated;
GRANT ALL ON public.bible_reading_progress TO service_role;

DROP POLICY IF EXISTS "bible_reading_progress_own_select" ON public.bible_reading_progress;
CREATE POLICY "bible_reading_progress_own_select" ON public.bible_reading_progress
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_reading_progress_own_insert" ON public.bible_reading_progress;
CREATE POLICY "bible_reading_progress_own_insert" ON public.bible_reading_progress
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_reading_progress_own_delete" ON public.bible_reading_progress;
CREATE POLICY "bible_reading_progress_own_delete" ON public.bible_reading_progress
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE IF NOT EXISTS public.bible_reading_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id text NOT NULL DEFAULT 'mccheyne' CHECK (plan_id IN ('mccheyne')),
  mode text NOT NULL DEFAULT 'one-year' CHECK (mode IN ('one-year','two-year')),
  start_year integer NOT NULL DEFAULT 2027 CHECK (start_year BETWEEN 2000 AND 2200),
  timezone text NOT NULL DEFAULT 'Asia/Seoul' CHECK (timezone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$' AND length(timezone) <= 64),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bible_reading_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bible_reading_settings FROM anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.bible_reading_settings TO authenticated;
GRANT ALL ON public.bible_reading_settings TO service_role;

DROP POLICY IF EXISTS "bible_reading_settings_own_select" ON public.bible_reading_settings;
CREATE POLICY "bible_reading_settings_own_select" ON public.bible_reading_settings
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_reading_settings_own_insert" ON public.bible_reading_settings;
CREATE POLICY "bible_reading_settings_own_insert" ON public.bible_reading_settings
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_reading_settings_own_update" ON public.bible_reading_settings;
CREATE POLICY "bible_reading_settings_own_update" ON public.bible_reading_settings
  FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
