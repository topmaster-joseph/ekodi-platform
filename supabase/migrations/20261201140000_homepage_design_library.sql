-- Additive, owner-scoped design preferences. No customer records are copied.
alter table public.homepage_sites add column if not exists design jsonb;
alter table public.homepage_sites add column if not exists design_previous jsonb;
alter table public.homepage_sites add column if not exists design_revision integer not null default 0;

create or replace function public.homepage_design_read(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.homepage_sites%rowtype; pref jsonb;
begin
 select * into s from public.homepage_sites where slug=lower(trim(p_slug));
 if not found then return null; end if;
 if not s.published and not public.homepage_can_manage(s.slug) then return null; end if;
 select coalesce(s.design,r.options->'design','{}'::jsonb) into pref from public.homepage_subscription_requests r where r.id=s.request_id;
 return jsonb_build_object('ok',true,'plan',s.plan,'audience',s.audience,'design',pref,'revision',s.design_revision,'can_restore',s.design_previous is not null);
end $$;

create or replace function public.homepage_design_save(p_slug text,p_design jsonb,p_expected_revision integer,p_restore boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
 s public.homepage_sites%rowtype; d jsonb; v_index integer; pair record; role text; profile integer; rank integer; new_revision integer;
 roles text[] := array['hero','about','services','gallery','news','events','contact','links','process','faq'];
begin
 if not public.homepage_can_manage(lower(trim(p_slug))) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
 select * into s from public.homepage_sites where slug=lower(trim(p_slug)) for update;
 if not found then return jsonb_build_object('ok',false,'error','not_found'); end if;
 if p_expected_revision is null or s.design_revision<>p_expected_revision then return jsonb_build_object('ok',false,'error','version_conflict'); end if;
 if p_restore and s.design_previous is null then return jsonb_build_object('ok',false,'error','no_previous_design'); end if;
 d := case when p_restore then s.design_previous else p_design end;
 if d is null or jsonb_typeof(d)<>'object' then return jsonb_build_object('ok',false,'error','invalid_design'); end if;
 -- Empty previous value means the original deterministic automatic design.
 if not (p_restore and d='{}'::jsonb) then
  if coalesce(d->>'field','') not in ('personal','franchise','brand','food','build','service','farm','nonprofit','institution','organization','event') then return jsonb_build_object('ok',false,'error','invalid_field'); end if;
  if jsonb_typeof(d->'index') is distinct from 'number' or coalesce(d->>'index','') !~ '^[0-9]{1,3}$' then return jsonb_build_object('ok',false,'error','invalid_index'); end if;
  v_index := (d->>'index')::integer;
  if v_index<1 or v_index>(case when s.plan='S1' then 50 else 500 end) then return jsonb_build_object('ok',false,'error','plan_limit'); end if;
  if d ? 'modules' then
   if jsonb_typeof(d->'modules')<>'object' then return jsonb_build_object('ok',false,'error','invalid_modules'); end if;
   if s.plan='S1' and d->'modules'<>'{}'::jsonb then return jsonb_build_object('ok',false,'error','plan_limit'); end if;
   for pair in select key,value from jsonb_each_text(d->'modules') loop
    if not pair.key=any(roles) or pair.value !~ ('^common-'||pair.key||'-[0-9]{2}$') then return jsonb_build_object('ok',false,'error','invalid_module'); end if;
    profile := right(pair.value,2)::integer; rank := (array_position(roles,pair.key)-1)*50+profile;
    if profile<1 or profile>50 or rank>(case when s.plan='S2' then 200 else 500 end) then return jsonb_build_object('ok',false,'error','plan_limit'); end if;
   end loop;
  end if;
  if d ? 'order' then
   if jsonb_typeof(d->'order')<>'array' then return jsonb_build_object('ok',false,'error','invalid_order'); end if;
   if s.plan not in ('S3','S4') and jsonb_array_length(d->'order')>0 then return jsonb_build_object('ok',false,'error','plan_limit'); end if;
   if jsonb_array_length(d->'order')>9 then return jsonb_build_object('ok',false,'error','invalid_order'); end if;
   for role in select jsonb_array_elements_text(d->'order') loop
    if not role=any(roles) or role='hero' then return jsonb_build_object('ok',false,'error','invalid_order'); end if;
   end loop;
   if (select count(*) from jsonb_array_elements_text(d->'order'))<>(select count(distinct value) from jsonb_array_elements_text(d->'order')) then return jsonb_build_object('ok',false,'error','invalid_order'); end if;
  end if;
  if (d ? 'theme' or d ? 'font') and s.plan='S1' then return jsonb_build_object('ok',false,'error','plan_limit'); end if;
  if d ? 'theme' and (jsonb_typeof(d->'theme') is distinct from 'number' or coalesce(d->>'theme','') !~ '^[0-9]$') then return jsonb_build_object('ok',false,'error','invalid_theme'); end if;
  if d ? 'font' and coalesce(d->>'font','') not in ('sans','serif','rounded') then return jsonb_build_object('ok',false,'error','invalid_font'); end if;
  if d ? 'density' and (s.plan not in ('S3','S4') or coalesce(d->>'density','') not in ('compact','balanced','airy')) then return jsonb_build_object('ok',false,'error','plan_limit'); end if;
  if (d ? 'aspect' or d ? 'alignment' or d ? 'radius') and s.plan<>'S4' then return jsonb_build_object('ok',false,'error','plan_limit'); end if;
  if d ? 'aspect' and coalesce(d->>'aspect','') not in ('auto','1/1','4/5','16/9') then return jsonb_build_object('ok',false,'error','invalid_aspect'); end if;
  if d ? 'alignment' and coalesce(d->>'alignment','') not in ('auto','start','center','end') then return jsonb_build_object('ok',false,'error','invalid_alignment'); end if;
  if d ? 'radius' and coalesce(d->>'radius','') not in ('auto','square','soft','round') then return jsonb_build_object('ok',false,'error','invalid_radius'); end if;
  -- Unknown metadata is discarded; preferences cannot change plan/publication/content.
  select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into d from jsonb_each(d) where key in ('field','index','modules','order','theme','font','density','aspect','alignment','radius');
  d := d || jsonb_build_object('version','2026-12-01.1');
 end if;
 update public.homepage_sites set design=d,design_previous=coalesce(s.design,(select r.options->'design' from public.homepage_subscription_requests r where r.id=s.request_id),'{}'::jsonb),design_revision=s.design_revision+1,updated_at=now() where slug=s.slug returning design_revision into new_revision;
 return jsonb_build_object('ok',true,'revision',new_revision,'design',d);
end $$;
revoke all on function public.homepage_design_read(text) from public;
revoke all on function public.homepage_design_save(text,jsonb,integer,boolean) from public;
grant execute on function public.homepage_design_read(text) to anon,authenticated;
grant execute on function public.homepage_design_save(text,jsonb,integer,boolean) to authenticated;
