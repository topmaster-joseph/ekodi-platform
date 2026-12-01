-- EKODI PRINT MVP: owner-scoped requests, operator-issued quotes, explicit customer approval.
-- NO automatic payment, vendor order, shipping claim, or staff self-grant.
-- A designated EKODI admin must provision print_operators through protected operations.
CREATE TABLE IF NOT EXISTS public.print_service_operators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('operator','manager')),
  active boolean NOT NULL DEFAULT true,
  granted_by uuid,
  granted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.print_service_operators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_service_operators FROM anon, authenticated;
GRANT SELECT ON public.print_service_operators TO authenticated;
CREATE POLICY "print_operator_see_own" ON public.print_service_operators
  FOR SELECT TO authenticated USING (user_id=(select auth.uid()));

CREATE TABLE IF NOT EXISTS public.print_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  product_key text NOT NULL CHECK (product_key IN ('cards','banners','flyers','posters','stickers','booklets')),
  service_mode text NOT NULL CHECK (service_mode IN ('design_and_print','ready_to_print','design_only')),
  format_label text NOT NULL CHECK (length(format_label) BETWEEN 2 AND 120),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 100000),
  finish text NOT NULL DEFAULT '일반' CHECK (length(finish) BETWEEN 1 AND 60),
  headline text NOT NULL CHECK (length(headline) BETWEEN 1 AND 80),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 1000),
  design_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(design_snapshot)='object' AND octet_length(design_snapshot::text)<=8000),
  fulfillment_mode text NOT NULL DEFAULT 'discuss' CHECK (fulfillment_mode IN ('discuss','pickup','courier')),
  terms_version text NOT NULL CHECK (terms_version='print-request-2026-12'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS print_requests_owner_recent_idx ON public.print_requests(owner_id,created_at DESC);
ALTER TABLE public.print_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_requests FROM anon,authenticated;
GRANT SELECT,INSERT ON public.print_requests TO authenticated;
CREATE POLICY "print_request_owner_view_or_staff" ON public.print_requests
  FOR SELECT TO authenticated
  USING (owner_id=(select auth.uid()) OR EXISTS(
    SELECT 1 FROM public.print_service_operators po WHERE po.user_id=(select auth.uid()) AND po.active
  ));
CREATE POLICY "print_request_owner_submit" ON public.print_requests
  FOR INSERT TO authenticated
  WITH CHECK (owner_id=(select auth.uid()) AND terms_version='print-request-2026-12');

CREATE TABLE IF NOT EXISTS public.print_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE REFERENCES public.print_requests(id) ON DELETE RESTRICT,
  operator_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  printing_krw integer NOT NULL CHECK (printing_krw BETWEEN 1 AND 100000000),
  shipping_krw integer NOT NULL DEFAULT 0 CHECK (shipping_krw BETWEEN 0 AND 10000000),
  total_krw integer GENERATED ALWAYS AS (printing_krw+shipping_krw) STORED,
  vat_included boolean NOT NULL DEFAULT true CHECK(vat_included),
  quote_notes text NOT NULL DEFAULT '' CHECK(length(quote_notes)<=1000),
  valid_until timestamptz NOT NULL CHECK(valid_until>now()),
  issued_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS print_quotes_request_idx ON public.print_quotes(request_id);
ALTER TABLE public.print_quotes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_quotes FROM anon,authenticated;
GRANT SELECT,INSERT ON public.print_quotes TO authenticated;
CREATE POLICY "print_quotes_owner_or_staff_view" ON public.print_quotes
  FOR SELECT TO authenticated
  USING (EXISTS(
    SELECT 1 FROM public.print_requests pr WHERE pr.id=request_id AND
      (pr.owner_id=(select auth.uid()) OR EXISTS(
        SELECT 1 FROM public.print_service_operators po WHERE po.user_id=(select auth.uid()) AND po.active))
  ));
CREATE POLICY "print_quotes_staff_issue_only" ON public.print_quotes
  FOR INSERT TO authenticated
  WITH CHECK (operator_id=(select auth.uid()) AND EXISTS(
    SELECT 1 FROM public.print_service_operators po WHERE po.user_id=(select auth.uid()) AND po.active
  ) AND EXISTS(SELECT 1 FROM public.print_requests pr WHERE pr.id=request_id));

CREATE TABLE IF NOT EXISTS public.print_quote_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE REFERENCES public.print_requests(id) ON DELETE RESTRICT,
  quote_id uuid NOT NULL UNIQUE REFERENCES public.print_quotes(id) ON DELETE RESTRICT,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  agreed_total_krw integer NOT NULL CHECK(agreed_total_krw BETWEEN 1 AND 110000000),
  terms_version text NOT NULL CHECK(terms_version='print-quote-accept-2026-12'),
  accepted_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.print_quote_acceptances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_quote_acceptances FROM anon,authenticated;
GRANT SELECT,INSERT ON public.print_quote_acceptances TO authenticated;
CREATE POLICY "print_acceptances_owner_or_staff_view" ON public.print_quote_acceptances
  FOR SELECT TO authenticated
  USING (owner_id=(select auth.uid()) OR EXISTS(
    SELECT 1 FROM public.print_service_operators po WHERE po.user_id=(select auth.uid()) AND po.active));
CREATE POLICY "print_acceptances_owner_exact_quote" ON public.print_quote_acceptances
  FOR INSERT TO authenticated WITH CHECK (
    owner_id=(select auth.uid()) AND terms_version='print-quote-accept-2026-12'
    AND EXISTS(
      SELECT 1 FROM public.print_requests r
      JOIN public.print_quotes q ON q.request_id=r.id
      WHERE r.id=request_id AND r.owner_id=(select auth.uid())
        AND q.id=quote_id AND q.total_krw=agreed_total_krw AND q.valid_until>now()
    )
  );

-- Supplier/fulfillment is a human-reviewed ledger, not a payment or external order API.
CREATE TABLE IF NOT EXISTS public.print_fulfillment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.print_requests(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  event_key text NOT NULL CHECK(event_key IN ('artwork_reviewed','payment_verified','vendor_ordered','production_started','shipped','completed','issue_opened')),
  evidence_ref text NOT NULL CHECK(length(evidence_ref) BETWEEN 8 AND 240),
  note text NOT NULL DEFAULT '' CHECK(length(note)<=500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS print_fulfillment_events_request_idx ON public.print_fulfillment_events(request_id,created_at);
ALTER TABLE public.print_fulfillment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_fulfillment_events FROM anon,authenticated;
GRANT SELECT,INSERT ON public.print_fulfillment_events TO authenticated;
CREATE POLICY "print_events_owner_or_staff_view" ON public.print_fulfillment_events
  FOR SELECT TO authenticated
  USING(EXISTS(SELECT 1 FROM public.print_requests r WHERE r.id=request_id AND
      (r.owner_id=(select auth.uid()) OR EXISTS(
        SELECT 1 FROM public.print_service_operators po WHERE po.user_id=(select auth.uid()) AND po.active))));
CREATE POLICY "print_events_authorized_operator_only" ON public.print_fulfillment_events
  FOR INSERT TO authenticated WITH CHECK (
    actor_id=(select auth.uid())
    AND EXISTS(SELECT 1 FROM public.print_service_operators po
      WHERE po.user_id=(select auth.uid()) AND po.active)
    AND EXISTS(SELECT 1 FROM public.print_quote_acceptances qa
      WHERE qa.request_id=request_id)
  );

-- Restricted artwork uploads: private, no anonymous reads, no SVG/HTML scripts,
-- scoped to a request owner; only append, never client overwrite/delete.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('ekodi-print-artwork','ekodi-print-artwork',false,20971520,ARRAY['image/jpeg','image/png','application/pdf'])
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "print_artwork_owner_or_staff_read" ON storage.objects
  FOR SELECT TO authenticated
  USING(bucket_id='ekodi-print-artwork' AND EXISTS(
    SELECT 1 FROM public.print_requests r WHERE r.id::text=(storage.foldername(name))[2]
      AND (r.owner_id=(select auth.uid()) OR EXISTS(
        SELECT 1 FROM public.print_service_operators po WHERE po.user_id=(select auth.uid()) AND po.active))
  ));
CREATE POLICY "print_artwork_owner_new_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK(bucket_id='ekodi-print-artwork'
    AND array_length(storage.foldername(name),1)=2
    AND (storage.foldername(name))[1]=(select auth.uid())::text
    AND name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}\.(pdf|png|jpe?g)$'
    AND EXISTS(SELECT 1 FROM public.print_requests r WHERE r.id::text=(storage.foldername(name))[2]
      AND r.owner_id=(select auth.uid()))
  );


-- Explicit fulfillment address, requested only AFTER quote approval.
-- Address is never exposed on public screens, search projections, or unauthenticated requests.
CREATE TABLE IF NOT EXISTS public.print_delivery_details (
  request_id uuid PRIMARY KEY REFERENCES public.print_requests(id) ON DELETE RESTRICT,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  recipient_name text NOT NULL CHECK(length(recipient_name) BETWEEN 2 AND 80),
  recipient_phone text NOT NULL CHECK(length(recipient_phone) BETWEEN 9 AND 24),
  postcode text NOT NULL CHECK(length(postcode) BETWEEN 4 AND 12),
  address_line1 text NOT NULL CHECK(length(address_line1) BETWEEN 5 AND 240),
  address_line2 text NOT NULL DEFAULT '' CHECK(length(address_line2)<=160),
  delivery_note text NOT NULL DEFAULT '' CHECK(length(delivery_note)<=200),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.print_delivery_details ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_delivery_details FROM anon,authenticated;
GRANT SELECT,INSERT ON public.print_delivery_details TO authenticated;
CREATE POLICY "print_delivery_only_owner_or_verified_staff_read" ON public.print_delivery_details
  FOR SELECT TO authenticated USING (
    owner_id=(select auth.uid())
    OR EXISTS(SELECT 1 FROM public.print_service_operators po WHERE po.user_id=(select auth.uid()) AND po.active)
  );
CREATE POLICY "print_delivery_only_after_customer_quote_approval" ON public.print_delivery_details
  FOR INSERT TO authenticated WITH CHECK (
    owner_id=(select auth.uid())
    AND EXISTS(
      SELECT 1 FROM public.print_requests r
      JOIN public.print_quote_acceptances qa ON qa.request_id=r.id
      WHERE r.id=request_id AND r.owner_id=(select auth.uid()) AND r.fulfillment_mode='courier'
    )
  );

-- Validate stage order inside a private trigger, never by self-querying the RLS policy.
-- Operator action is evidence-only; it does NOT send funds or place a supplier order.
CREATE SCHEMA IF NOT EXISTS ekodi_print_private;
REVOKE ALL ON SCHEMA ekodi_print_private FROM PUBLIC;
CREATE OR REPLACE FUNCTION ekodi_print_private.guard_fulfillment_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  is_manager boolean;
  fulfillment text;
  prerequisite text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.print_quote_acceptances a WHERE a.request_id=NEW.request_id
  ) THEN
    RAISE EXCEPTION 'print_quote_not_accepted' USING ERRCODE='23514';
  END IF;
  IF NEW.event_key<>'issue_opened' AND EXISTS(
    SELECT 1 FROM public.print_fulfillment_events e
    WHERE e.request_id=NEW.request_id AND e.event_key=NEW.event_key
  ) THEN
    RAISE EXCEPTION 'print_event_already_recorded' USING ERRCODE='23505';
  END IF;
  IF NEW.event_key='payment_verified' THEN
    SELECT EXISTS(
      SELECT 1 FROM public.print_service_operators po
      WHERE po.user_id=(select auth.uid()) AND po.role='manager' AND po.active
    ) INTO is_manager;
    IF NOT is_manager THEN
      RAISE EXCEPTION 'print_payment_manager_only' USING ERRCODE='42501';
    END IF;
  END IF;
  prerequisite=CASE NEW.event_key
    WHEN 'vendor_ordered' THEN 'payment_verified'
    WHEN 'production_started' THEN 'vendor_ordered'
    WHEN 'shipped' THEN 'production_started'
    WHEN 'completed' THEN 'shipped'
    ELSE NULL
  END;
  IF NEW.event_key='completed' THEN
    SELECT fulfillment_mode INTO fulfillment FROM public.print_requests
    WHERE id=NEW.request_id;
    IF fulfillment IN ('pickup','discuss') THEN prerequisite='production_started'; END IF;
  END IF;
  IF prerequisite IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM public.print_fulfillment_events e
    WHERE e.request_id=NEW.request_id AND e.event_key=prerequisite
  ) THEN
    RAISE EXCEPTION 'print_event_missing_prerequisite' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION ekodi_print_private.guard_fulfillment_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER print_guard_fulfillment_event
BEFORE INSERT ON public.print_fulfillment_events
FOR EACH ROW EXECUTE FUNCTION ekodi_print_private.guard_fulfillment_event();

-- Bound intake volume to protect production free-tier quota; new accounts cannot spam unbounded requests.
CREATE SCHEMA IF NOT EXISTS ekodi_print_private;
REVOKE ALL ON SCHEMA ekodi_print_private FROM PUBLIC;
CREATE OR REPLACE FUNCTION ekodi_print_private.guard_print_intake_rate()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE recent_count integer;
BEGIN
  SELECT count(*) INTO recent_count FROM public.print_requests
  WHERE owner_id=NEW.owner_id AND created_at>now()-interval '24 hours';
  IF recent_count>=12 THEN
    RAISE EXCEPTION 'print_intake_daily_limit' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION ekodi_print_private.guard_print_intake_rate() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS print_intake_daily_quota ON public.print_requests;
CREATE TRIGGER print_intake_daily_quota BEFORE INSERT ON public.print_requests
FOR EACH ROW EXECUTE FUNCTION ekodi_print_private.guard_print_intake_rate();

COMMENT ON TABLE public.print_requests IS 'One-stop print: customer quote request only; no payment or manufacturing execution.';
COMMENT ON TABLE public.print_quotes IS 'Staff-issued immutable KRW quote; self-issued quotes forbidden by operator RLS.';
COMMENT ON TABLE public.print_quote_acceptances IS 'Immutable explicit customer consent to exact valid quote amount; not a payment receipt.';
