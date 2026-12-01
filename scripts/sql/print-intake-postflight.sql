SELECT
 (SELECT count(*)=6 AND bool_and(c.relrowsecurity)
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relname IN
 ('print_service_operators','print_requests','print_quotes','print_quote_acceptances','print_fulfillment_events','print_delivery_details')) AS all_rls,
 NOT has_table_privilege('anon','public.print_requests','select') AS anon_cannot_read_requests,
 NOT has_table_privilege('anon','public.print_delivery_details','select') AS anon_cannot_read_addresses,
 NOT has_table_privilege('authenticated','public.print_service_operators','insert') AS staff_grant_locked,
 NOT has_table_privilege('authenticated','public.print_requests','update') AS customer_orders_immutable,
 NOT has_table_privilege('authenticated','public.print_quotes','update') AS quote_immutable,
 NOT has_table_privilege('authenticated','public.print_quote_acceptances','update') AS approval_immutable,
 (SELECT public=false AND file_size_limit=20971520 AND
   allowed_mime_types @> ARRAY['application/pdf','image/jpeg','image/png']::text[]
  FROM storage.buckets WHERE id='ekodi-print-artwork') AS artwork_private,
 to_regprocedure('ekodi_print_private.guard_fulfillment_event()') IS NOT NULL AS fulfillment_gate,
 to_regprocedure('ekodi_print_private.guard_print_intake_rate()') IS NOT NULL AS intake_quota,
 (SELECT count(*)=0 FROM public.print_service_operators) AS operator_unseeded,
 (SELECT count(*)>=1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='print_quote_acceptances'
  AND policyname='print_acceptances_owner_exact_quote') AS approval_policy_present;
