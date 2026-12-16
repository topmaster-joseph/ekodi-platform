select jsonb_build_object(
  'devices', to_regclass('public.my_sms_bridge_devices') is not null,
  'messages', to_regclass('public.my_sms_bridge_messages') is not null,
  'devices_rls', coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.my_sms_bridge_devices')),false),
  'messages_rls', coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.my_sms_bridge_messages')),false),
  'anon_closed', not has_table_privilege('anon','public.my_sms_bridge_messages','select'),
  'auth_closed', not has_table_privilege('authenticated','public.my_sms_bridge_messages','select'),
  'devices_closed', not has_table_privilege('authenticated','public.my_sms_bridge_devices','select'),
  'ingest', has_function_privilege('anon','public.my_sms_bridge_ingest(text,text,text,text,boolean,timestamptz,text)','execute'),
  'issue', has_function_privilege('authenticated','public.my_sms_bridge_issue_device(text)','execute'),
  'anon_no_issue', not has_function_privilege('anon','public.my_sms_bridge_issue_device(text)','execute'),
  'anon_no_inbox', not has_function_privilege('anon','public.my_sms_bridge_inbox(integer,text)','execute'),
  'purge', to_regprocedure('public.my_sms_bridge_purge()') is not null,
  'no_plain_token_column', not exists(select 1 from information_schema.columns where table_schema='public' and table_name='my_sms_bridge_devices' and column_name='token')
) as result;
