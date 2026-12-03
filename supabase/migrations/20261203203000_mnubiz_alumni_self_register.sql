-- EKODI / 경영동문회 self registration (owner instruction 2026-12-03 20:24)
-- A logged-in user enters name + phone. The email is always the caller's verified login
-- email (never typed), so nobody can register someone else's address.
--  * name + phone (digits) match an unlinked roster row -> link it, keep its grade.
--  * otherwise -> new 준회원 row; 회장·총무 promote after dues review.
--  * an already linked row is never taken over.
create or replace function public.mnubiz_alumni_self_register(p_name text, p_phone text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); mail text; nm text:=btrim(coalesce(p_name,''));
  digits text:=regexp_replace(coalesce(p_phone,''),'\D','','g'); rec public.mnubiz_alumni_members; matched boolean:=false;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  if char_length(nm) not between 1 and 40 then raise exception 'NAME_REQUIRED' using errcode='22023'; end if;
  if digits !~ '^01[016789][0-9]{7,8}$' then raise exception 'PHONE_INVALID' using errcode='22023'; end if;
  select lower(u.email) into mail from auth.users u where u.id=uid and u.email_confirmed_at is not null;
  if mail is null then raise exception 'VERIFIED_EMAIL_REQUIRED' using errcode='42501'; end if;
  if exists(select 1 from public.mnubiz_alumni_members where user_id=uid) then raise exception 'ALREADY_REGISTERED' using errcode='23505'; end if;
  select * into rec from public.mnubiz_alumni_members
    where not is_system and btrim(name)=nm and regexp_replace(phone,'\D','','g')=digits
    order by created_at limit 1 for update;
  if found then
    if rec.user_id is not null then raise exception 'ALREADY_LINKED' using errcode='23505'; end if;
    if rec.email is not null and lower(rec.email)<>mail
       and exists(select 1 from public.mnubiz_alumni_members where lower(email)=mail and id<>rec.id) then
      raise exception 'EMAIL_IN_USE' using errcode='23505';
    end if;
    update public.mnubiz_alumni_members set user_id=uid, email=mail, updated_at=now() where id=rec.id returning * into rec;
    matched:=true;
  else
    if exists(select 1 from public.mnubiz_alumni_members where lower(email)=mail) then raise exception 'EMAIL_IN_USE' using errcode='23505'; end if;
    insert into public.mnubiz_alumni_members(user_id,name,email,phone,grade,dues_note)
    values(uid,nm,mail,regexp_replace(digits,'^(\d{3})(\d{3,4})(\d{4})$','\1-\2-\3'),'associate','자가 등록 '||to_char(now() at time zone 'Asia/Seoul','YYYY-MM-DD')||' (회비 확인 대기)')
    returning * into rec;
  end if;
  return jsonb_build_object('ok',true,'matched',matched,'member',public.mnubiz_alumni_row(rec));
end $$;
revoke all on function public.mnubiz_alumni_self_register(text,text) from public, anon;
grant execute on function public.mnubiz_alumni_self_register(text,text) to authenticated;
