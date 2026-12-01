begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(15);
insert into public.homepage_subscription_requests(id,mode,audience,plan,display_name,email,status)
values('00000000-0000-4000-8000-107050000001','subscribe','personal','S1','Design fixture basic','design-owner@example.invalid','provisioned'),
('00000000-0000-4000-8000-107050000004','subscribe','business','S4','Design fixture extended','design-owner@example.invalid','provisioned');
insert into public.homepage_sites(slug,request_id,audience,plan,display_name,published)
values('hp-dddd0001','00000000-0000-4000-8000-107050000001','personal','S1','Design fixture basic',false),
('hp-dddd0004','00000000-0000-4000-8000-107050000004','business','S4','Design fixture extended',false);
set local role anon;
select is(public.homepage_design_read('hp-dddd0001'),null::jsonb,'anonymous cannot read a private design');
reset role;
set local role authenticated;
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":1}',0)->>'error','forbidden','no session cannot save');
select set_config('request.jwt.claims','{"email":"other-owner@example.invalid","role":"authenticated"}',true);
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":1}',0)->>'error','forbidden','other tenant owner cannot save');
select set_config('request.jwt.claims','{"email":"design-owner@example.invalid","role":"authenticated"}',true);
select is(public.homepage_design_save('hp-dddd0001','{"field":"food","index":500,"plan":"S4"}',0)->>'error','plan_limit','forged client plan cannot expand stored S1 rights');
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":1,"theme":0}',0)->>'error','plan_limit','S1 cannot set theme presets');
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":1,"modules":{"hero":"common-hero-01"}}',0)->>'error','plan_limit','S1 cannot pick additional common modules');
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":1,"order":["gallery","contact"]}',0)->>'error','plan_limit','S1 cannot reorder modules');
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":1,"aspect":"16/9"}',0)->>'error','plan_limit','S1 cannot use S4 tuning');
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":50}',0)->>'ok','true','S1 can save an entitled design');
select is(public.homepage_design_save('hp-dddd0001','{"field":"personal","index":2}',0)->>'error','version_conflict','stale revision cannot overwrite design');
select is(public.homepage_design_save('hp-dddd0001','{}',1,true)->>'ok','true','owner can restore the previous automatic design');
select is(public.homepage_design_save('hp-dddd0004','{"field":"food","index":500,"theme":3,"font":"serif","density":"airy","aspect":"16/9","alignment":"end","radius":"round","order":["news","gallery","contact"],"modules":{"contact":"common-contact-50"}}',0)->>'ok','true','S4 supports full composition and fine tuning');
select is(public.homepage_design_save('hp-dddd0004','{"field":"food","index":500,"modules":{"contact":"common-hero-01"}}',1)->>'error','invalid_module','role spoofing is rejected');
select is(public.homepage_design_read('hp-dddd0004')->>'revision','1','invalid write did not increment revision');
reset role;
select ok((select not published and plan='S1' from public.homepage_sites where slug='hp-dddd0001'),'design changes preserve publication and stored subscription');
select * from finish();
rollback;
