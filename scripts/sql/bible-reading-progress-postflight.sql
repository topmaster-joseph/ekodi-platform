-- Read-only proof that the Bible reading progress schema is live, private and closed to anonymous callers.
select jsonb_build_object(
  'progress_table', to_regclass('public.bible_reading_progress') is not null,
  'progress_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.bible_reading_progress')), false),
  'settings_table', to_regclass('public.bible_reading_settings') is not null,
  'settings_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.bible_reading_settings')), false),
  'anon_no_select_progress', not has_table_privilege('anon', 'public.bible_reading_progress', 'select'),
  'anon_no_select_settings', not has_table_privilege('anon', 'public.bible_reading_settings', 'select'),
  'auth_no_update_progress', not has_table_privilege('authenticated', 'public.bible_reading_progress', 'update'),
  'auth_no_delete_settings', not has_table_privilege('authenticated', 'public.bible_reading_settings', 'delete'),
  'policies', (select count(*) = 6 from pg_policies where schemaname = 'public' and tablename in ('bible_reading_progress', 'bible_reading_settings')),
  'own_rows_only', (select bool_and(coalesce(qual, '') || coalesce(with_check, '') like '%auth.uid()%') from pg_policies where schemaname = 'public' and tablename in ('bible_reading_progress', 'bible_reading_settings'))
) as result;
