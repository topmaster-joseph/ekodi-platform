SELECT
 (to_regclass('public.print_operator_activation_audit') IS NULL
  AND to_regprocedure('public.print_activate_manager()') IS NULL) AS fresh,
 (to_regclass('public.print_operator_activation_audit') IS NOT NULL
  AND to_regprocedure('public.print_activate_manager()') IS NOT NULL) AS all_present;
