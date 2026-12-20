-- CHRISTMAS-MEMBER-CONTACT-001 (2026-12-20 소유자 지시): 로그인한 회원은 회원 양식 그대로 두고, 계정에 없는 연락처만 한 칸 입력받는다.
-- 본인(auth.uid()의 사람)에게만 연락처 하나(휴대폰 또는 이메일)를 추가한다. 이미 연락처가 있으면 아무것도 바꾸지 않는다.
-- 같은 연락처가 다른 사람에게 이미 있으면 옮기거나 덮어쓰지 않고 false를 돌려준다(본인 확인 없이 남의 연락처를 가져가지 않음).
create or replace function public.person_set_own_contact(p_contact text)
returns boolean
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_person uuid:=private.current_person_id();
  v_raw text:=left(trim(coalesce(p_contact,'')),254);
  v_kind text;
  v_norm text;
begin
  if auth.uid() is null or v_person is null then return false; end if;
  if exists(select 1 from public.person_contacts where person_id=v_person and kind in ('phone','email') and coalesce(normalized_value,'')<>'') then return true; end if;
  if v_raw ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    v_kind:='email';v_norm:=lower(v_raw);
  else
    v_norm:=regexp_replace(v_raw,'[^0-9+]','','g');
    if length(v_norm)<8 or length(v_norm)>20 or v_norm !~ '^\+?[0-9]+$' then return false; end if;
    v_kind:='phone';v_raw:=left(v_raw,40);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('activity-'||v_kind||':'||v_norm,0));
  insert into public.person_contacts(person_id,kind,value,normalized_value,is_primary,consent_basis,source_channel)
  values(v_person,v_kind,v_raw,v_norm,true,'activity_registration','member_self_contact')
  on conflict(kind,normalized_value) do nothing;
  return exists(select 1 from public.person_contacts where person_id=v_person and kind=v_kind and normalized_value=v_norm);
end;
$$;
revoke all on function public.person_set_own_contact(text) from public,anon,authenticated,service_role;
grant execute on function public.person_set_own_contact(text) to authenticated;
comment on function public.person_set_own_contact(text) is
  'CHRISTMAS-MEMBER-CONTACT-001: adds one phone or email to the signed-in person when the person has no contact; never takes over a contact owned by someone else.';
