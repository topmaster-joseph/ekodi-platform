-- XMAS-LOGIN-CONTACT-001 (2026-12-20 소유자 지적): 교회·선교회에 로그인되어 있는데도 「계정에 연락처가 없어」 비회원 양식으로 넘어가던 문제.
-- 로그인 계정의 확인된 이메일(auth.users.email_confirmed_at)이 사람 연락처(person_contacts)에 없으면, 그 이메일을 본인 연락처로 등록한다.
-- 본인 계정만 대상(auth.uid()), 이미 연락처가 있으면 아무것도 바꾸지 않는다. 같은 이메일이 다른 사람에게 이미 있으면 건드리지 않는다.
create or replace function public.person_ensure_login_email_contact()
returns boolean
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_person uuid:=private.current_person_id();
  v_email text;
begin
  if auth.uid() is null or v_person is null then return false; end if;
  if exists(select 1 from public.person_contacts where person_id=v_person and kind in ('phone','email') and coalesce(normalized_value,'')<>'') then return true; end if;
  select lower(trim(u.email)) into v_email from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null;
  if coalesce(v_email,'')='' or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then return false; end if;
  insert into public.person_contacts(person_id,kind,value,normalized_value,is_primary,verified,consent_basis,source_channel)
  values(v_person,'email',v_email,v_email,true,true,'account_login','ekodi_login')
  on conflict(kind,normalized_value) do nothing;
  return exists(select 1 from public.person_contacts where person_id=v_person and kind='email' and normalized_value=v_email);
end;
$$;
revoke all on function public.person_ensure_login_email_contact() from public,anon,authenticated,service_role;
grant execute on function public.person_ensure_login_email_contact() to authenticated;
comment on function public.person_ensure_login_email_contact() is
  'XMAS-LOGIN-CONTACT-001: registers the signed-in account''s confirmed login email as the person''s own contact when the person has none.';
