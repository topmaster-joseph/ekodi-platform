-- SEARCH-EXPOSURE-FIX-20261128 / item 4 (operator approval 2026-11-29):
-- Read-only follow-up queue for the operator deadline alert.
-- Returns ONLY an opaque reference, the received time and status of open requests.
-- No name, email, phone, plan or message leaves this function, so a publishable key may call it.
create or replace function public.homepage_followup_queue()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'ref', substr(md5('hp-followup:' || r.id::text), 1, 16),
    'created_at', r.created_at,
    'status', r.status
  ) order by r.created_at), '[]'::jsonb)
  from public.homepage_subscription_requests r
  where r.status in ('received', 'provisioned')
    and r.created_at > now() - interval '21 days';
$$;

revoke all on function public.homepage_followup_queue() from public;
grant execute on function public.homepage_followup_queue() to anon, authenticated;
