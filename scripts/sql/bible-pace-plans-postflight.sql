-- Read-only proof that the whole-Bible plan schema is live, private and closed to anonymous callers.
select jsonb_build_object(
  'plans_table', to_regclass('public.bible_pace_plans') is not null,
  'plans_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.bible_pace_plans')), false),
  'progress_table', to_regclass('public.bible_pace_progress') is not null,
  'progress_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.bible_pace_progress')), false),
  'anon_no_select_plans', not has_table_privilege('anon', 'public.bible_pace_plans', 'select'),
  'anon_no_select_progress', not has_table_privilege('anon', 'public.bible_pace_progress', 'select'),
  'auth_no_delete_plans', not has_table_privilege('authenticated', 'public.bible_pace_plans', 'delete'),
  'auth_no_update_progress', not has_table_privilege('authenticated', 'public.bible_pace_progress', 'update'),
  'policies', (select count(*) = 6 from pg_policies where schemaname = 'public' and tablename in ('bible_pace_plans', 'bible_pace_progress')),
  'own_rows_only', (select bool_and(coalesce(qual, '') || coalesce(with_check, '') like '%auth.uid()%') from pg_policies where schemaname = 'public' and tablename in ('bible_pace_plans', 'bible_pace_progress'))
) as result;
