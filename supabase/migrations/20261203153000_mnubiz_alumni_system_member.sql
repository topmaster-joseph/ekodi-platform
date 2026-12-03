-- EKODI-AUTH-BROWSER-001 (2026-12-03): system accounts (the EKODI authenticated browser
-- verifier) may hold a roster row to prove the logged-in member view, but never appear in
-- any member or officer list and never hold an officer role.
alter table public.mnubiz_alumni_members add column if not exists is_system boolean not null default false;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='mnubiz_alumni_members_system_not_officer') then
    alter table public.mnubiz_alumni_members add constraint mnubiz_alumni_members_system_not_officer
      check (not is_system or (officer_role is null and grade='associate'));
  end if;
end $$;

create or replace function public.mnubiz_alumni_directory()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); officer boolean:=public.mnubiz_alumni_is_officer();
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  if officer then
    return jsonb_build_object('ok',true,'scope','officer','members',coalesce((select jsonb_agg(public.mnubiz_alumni_row(m) order by m.name) from public.mnubiz_alumni_members m where not m.is_system),'[]'::jsonb));
  end if;
  if not exists(select 1 from public.mnubiz_alumni_members where user_id=uid and grade='regular') then
    raise exception 'REGULAR_MEMBER_REQUIRED' using errcode='42501';
  end if;
  return jsonb_build_object('ok',true,'scope','regular','members',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',m.id,'name',m.name,'grade',m.grade,'officer_role',m.officer_role,
    'company',case when m.show_company then m.company end,'position',case when m.show_position then m.position end,
    'occupation',case when m.show_occupation then m.occupation end,'region',case when m.show_region then m.region end,
    'phone',case when m.show_phone then m.phone end,'email',case when m.show_email then m.email end,
    'degree',case when m.show_degree then m.degree end,'bio',case when m.show_bio then m.bio end)) order by m.name)
    from public.mnubiz_alumni_members m where not m.is_system),'[]'::jsonb));
end $$;

revoke all on function public.mnubiz_alumni_directory() from public, anon;
grant execute on function public.mnubiz_alumni_directory() to authenticated;
