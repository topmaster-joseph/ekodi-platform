-- Read-only. fresh: private vendor pricing not yet installed. all_present: already applied.
SELECT
  to_regclass('public.print_vendor_costs') IS NULL AND to_regprocedure('public.print_price_quote(text,text,integer,text)') IS NULL AS fresh,
  to_regclass('public.print_vendor_costs') IS NOT NULL AND to_regclass('public.print_pricing_rule') IS NOT NULL
    AND to_regprocedure('public.print_price_quote(text,text,integer,text)') IS NOT NULL
    AND to_regprocedure('public.print_price_from()') IS NOT NULL AS all_present;
