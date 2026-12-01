SELECT
 (SELECT count(*)=0 FROM information_schema.tables WHERE table_schema='public' AND table_name IN
 ('print_service_operators','print_requests','print_quotes','print_quote_acceptances','print_fulfillment_events','print_delivery_details')) AS fresh,
 (SELECT count(*)=6 FROM information_schema.tables WHERE table_schema='public' AND table_name IN
 ('print_service_operators','print_requests','print_quotes','print_quote_acceptances','print_fulfillment_events','print_delivery_details')) AS all_present,
 to_regclass('public.print_requests') IS NOT NULL AS request_present;
