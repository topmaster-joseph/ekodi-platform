-- Read-only proof: tables exist with RLS, anon cannot read costs, only quote functions are public.
SELECT
  to_regclass('public.print_vendor_costs') IS NOT NULL AS vendor_table,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.print_vendor_costs'::regclass) AS vendor_rls,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.print_pricing_rule'::regclass) AS rule_rls,
  NOT has_table_privilege('anon','public.print_vendor_costs','SELECT') AS anon_no_cost_read,
  NOT has_table_privilege('authenticated','public.print_vendor_costs','DELETE') AS no_delete,
  EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='print_vendor_costs_manager') AS manager_policy,
  has_function_privilege('anon','public.print_price_quote(text,text,integer,text)','EXECUTE') AS quote_public,
  has_function_privilege('anon','public.print_price_from()','EXECUTE') AS from_public,
  NOT has_function_privilege('anon','public.print_is_manager()','EXECUTE') AS manager_check_private,
  (SELECT count(*) = 1 FROM public.print_pricing_rule) AS one_rule;
