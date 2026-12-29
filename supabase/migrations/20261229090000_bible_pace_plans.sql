-- EKODI-BIBLE-READING-PLAN-001 stage 3: whole-Bible-once plans (3, 6 and 12 months).
-- Additive and idempotent. Members read and write only their own rows; nothing is public.
-- Progress is stored by plan day, not calendar date, so moving the start date keeps every check
-- on the passage that was read. It is a private record and is never used to rate faith.

CREATE TABLE IF NOT EXISTS public.bible_pace_plans (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id text NOT NULL CHECK (plan_id IN ('whole-3m','whole-6m','whole-12m')),
  start_date date NOT NULL CHECK (start_date BETWEEN DATE '2000-01-01' AND DATE '2200-12-31'),
  run_id uuid NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id)
);
ALTER TABLE public.bible_pace_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bible_pace_plans FROM anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.bible_pace_plans TO authenticated;
GRANT ALL ON public.bible_pace_plans TO service_role;

DROP POLICY IF EXISTS "bible_pace_plans_own_select" ON public.bible_pace_plans;
CREATE POLICY "bible_pace_plans_own_select" ON public.bible_pace_plans
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_pace_plans_own_insert" ON public.bible_pace_plans;
CREATE POLICY "bible_pace_plans_own_insert" ON public.bible_pace_plans
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_pace_plans_own_update" ON public.bible_pace_plans;
CREATE POLICY "bible_pace_plans_own_update" ON public.bible_pace_plans
  FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE IF NOT EXISTS public.bible_pace_progress (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id text NOT NULL CHECK (plan_id IN ('whole-3m','whole-6m','whole-12m')),
  day_number integer NOT NULL CHECK (day_number BETWEEN 1 AND 365),
  column_id text NOT NULL CHECK (column_id IN ('ot','nt')),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id, day_number, column_id)
);
ALTER TABLE public.bible_pace_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bible_pace_progress FROM anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON public.bible_pace_progress TO authenticated;
GRANT ALL ON public.bible_pace_progress TO service_role;

DROP POLICY IF EXISTS "bible_pace_progress_own_select" ON public.bible_pace_progress;
CREATE POLICY "bible_pace_progress_own_select" ON public.bible_pace_progress
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_pace_progress_own_insert" ON public.bible_pace_progress;
CREATE POLICY "bible_pace_progress_own_insert" ON public.bible_pace_progress
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "bible_pace_progress_own_delete" ON public.bible_pace_progress;
CREATE POLICY "bible_pace_progress_own_delete" ON public.bible_pace_progress
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
