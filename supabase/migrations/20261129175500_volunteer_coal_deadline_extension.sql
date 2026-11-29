-- Owner-approved extension: 12th coal-delivery volunteers/donors may apply
-- through the whole day of December 3, 2026 in Asia/Seoul.
-- The stored cutoff is exclusive: 2026-12-04 00:00:00 +09:00.
-- Existing registrations, pledges, audit records and capacity are untouched.
do $extension$
declare
  v_activity public.activities%rowtype;
  v_current text;
begin
  select a.* into v_activity
  from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
  where t.slug='ekodimission'
    and a.activity_key='261205-coal-delivery'
    and a.activity_type='volunteer'
  for update of a;
  if not found then raise exception 'VOLUNTEER_CAMPAIGN_MISSING';end if;
  if v_activity.status<>'published' or v_activity.visibility<>'public'
     or v_activity.capacity<>50 then
    raise exception 'VOLUNTEER_CAMPAIGN_INVALID';
  end if;
  v_current:=v_activity.metadata->>'registration_deadline';
  if v_current not in (
    '2026-11-27T12:00:00+09:00',
    '2026-12-04T00:00:00+09:00'
  ) then
    raise exception 'UNEXPECTED_COAL_DEADLINE';
  end if;
  update public.activities
     set registration_open=true,
         metadata=jsonb_set(
          jsonb_set(
           jsonb_set(metadata,
            '{registration_deadline}',
            to_jsonb('2026-12-04T00:00:00+09:00'::text),true),
           '{registration_deadline_previous}',
           to_jsonb('2026-11-27T12:00:00+09:00'::text),true),
          '{registration_extension_note}',
          to_jsonb('owner-approved Dec 3 inclusive (KST) 2026-11-29'::text),true)
   where id=v_activity.id;
end
$extension$;
