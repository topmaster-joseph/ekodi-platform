import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {PLATFORM_EXECUTION_SURFACES,platformExecutionSurfaceForPath} from '../platform-route-registry.js';
import {routeTravel,travelTripUrl,travelSeedTrips,TRAVEL_ORGS} from '../travel-hub.js';
import {routeMissionTripApi} from '../mission-trip-route.js';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const MIGRATION='supabase/migrations/20261213150000_ekodi_travel_cohosts.sql';
const ORG_CODES='supabase/migrations/20261213170000_ekodi_travel_org_codes.sql';
const HOST_ONLY='supabase/migrations/20261230080000_mission_trip_fukuoka_mission_only.sql';
const env={DATA_ENABLED:'true',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const helpers={json:(e,data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}}),withHeaders:(e,r)=>r};
const stub=responder=>{const calls=[];return{calls,fetchImpl:async(url,init)=>{calls.push({url:String(url),body:init?.body?JSON.parse(init.body):null,auth:init?.headers?.authorization});const r=await responder(String(url));return new Response(JSON.stringify(r.body),{status:r.status||200})}}};

test('route registry: canonical /travel goes to the space worker with its prefix',()=>{
  const entry=PLATFORM_EXECUTION_SURFACES.find(r=>r.id==='travel');assert.equal(platformExecutionSurfaceForPath('/travel/api/trips')?.id,'travel');
  assert.ok(entry);assert.equal(entry.prefix,'/travel');assert.equal(entry.binding,'SPACE');assert.equal(entry.preservePrefix,true);
});

test('api: database list with host links; seed fallback only when the store is unreachable',async()=>{
  const live=stub(()=>({body:{ok:true,trips:[{slug:'2027-fukuoka',host:'ekodimission',cohosts:[{org:'ekodichurch',role:'cohost'}]},{slug:'x-trip',host:'unknown-org',cohosts:[]}]}}));
  let r=await routeTravel(new Request('https://ekodi.kr/travel/api/trips?org=ekodichurch'),env,helpers,{fetchImpl:live.fetchImpl});
  let d=await r.json();assert.equal(r.status,200);assert.equal(d.source,'database');assert.equal(d.trips[0].url,'/mission/mission-trip/2027-fukuoka');
  assert.equal(d.trips[1].url,null,'unknown host gets no guessed link');assert.deepEqual(live.calls[0].body,{p_org:'ekodichurch'});assert.equal(live.calls[0].auth,undefined);
  assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('x-ekodi-route'),'travel-api');
  const missing=stub(()=>({status:404,body:{code:'PGRST202'}}));
  r=await routeTravel(new Request('https://ekodi.kr/travel/api/trips?org=ekodichurch'),env,helpers,{fetchImpl:missing.fetchImpl});d=await r.json();
  assert.equal(d.source,'bundled-seed');assert.equal(d.trips.length,0,'Fukuoka is hosted by EKODI Mission only');
  r=await routeTravel(new Request('https://ekodi.kr/travel/api/trips?org=ekodimission'),env,helpers,{fetchImpl:missing.fetchImpl});d=await r.json();assert.equal(d.trips.length,1);assert.deepEqual(d.trips[0].cohosts,[]);
  r=await routeTravel(new Request('https://ekodi.kr/travel/api/trips?org=nobody'),env,helpers,{fetchImpl:missing.fetchImpl});d=await r.json();assert.equal(d.trips.length,0);
  r=await routeTravel(new Request('https://ekodi.kr/travel/api/trips?org=Bad!'),env,helpers,{fetchImpl:live.fetchImpl});assert.equal(r.status,400);
  r=await routeTravel(new Request('https://ekodi.kr/travel/api/trips',{method:'POST'}),env,helpers,{fetchImpl:live.fetchImpl});assert.equal(r.status,405);
  const broken=stub(()=>({status:400,body:{message:'boom'}}));
  r=await routeTravel(new Request('https://ekodi.kr/travel/api/trips'),env,helpers,{fetchImpl:broken.fetchImpl});assert.equal(r.status,503,'a real database error is not hidden behind the seed');
});

test('page and assets: /travel serves the hub shell; honest non-agency principle on the page',async()=>{
  const page=await read('space/ekodi-travel.page');
  const assets={fetch:async req=>{const p=new URL(req.url).pathname;if(p==='/ekodi-travel.page')return new Response(page,{status:200});if(p==='/ekodi-travel.js')return new Response('js',{status:200});return new Response('nf',{status:404})}};
  let r=await routeTravel(new Request('https://ekodi.kr/travel'),{...env,ASSETS:assets},helpers);
  const html=await r.text();assert.equal(r.status,200);assert.equal(r.headers.get('x-ekodi-route'),'travel-page');assert.match(html,/data-travel/);
  assert.match(html,/여행사가 아니라/);assert.match(html,/대금을 받지 않습니다/);assert.match(html,/관광진흥법에 따라 등록된 여행사/);
  r=await routeTravel(new Request('https://ekodi.kr/travel/assets/travel.js'),{...env,ASSETS:assets},helpers);assert.equal(await r.text(),'js');
  r=await routeTravel(new Request('https://ekodi.kr/travel/nope'),{...env,ASSETS:assets},helpers);assert.equal(r.status,404);
});

test('helpers and client safety',async()=>{
  assert.equal(travelTripUrl({host:'ekodimission',slug:'2027-fukuoka'}),'/mission/mission-trip/2027-fukuoka');
  assert.equal(travelTripUrl({host:'ekodichurch',slug:'2027-fukuoka'}),null);assert.equal(travelTripUrl({host:'ekodimission',slug:'../x'}),null);
  assert.equal(travelSeedTrips()[0].host,'ekodimission');assert.ok(TRAVEL_ORGS.ekodichurch.ko);
  const client=await read('space/ekodi-travel.js');assert.doesNotMatch(client,/innerHTML|insertAdjacentHTML|document\.write|eval\(/);
  assert.match(client,/tr\.url\.startsWith\('\/'\)/,'only same-site trip links are rendered');
});

test('co-host admin action: validated locally, forwarded with the user token, permission decided in Supabase',async()=>{
  const s=stub(()=>({body:{ok:true}}));const BEARER='Bearer '+'a'.repeat(40);
  const post=body=>routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka',{method:'POST',headers:{'content-type':'application/json',origin:'https://ekodi.kr',authorization:BEARER},body:JSON.stringify(body)}),env,'/ekodimission/api/mission-trip/2027-fukuoka',{json:(d,st=200)=>new Response(JSON.stringify(d),{status:st})},{fetchImpl:s.fetchImpl});
  assert.equal((await post({action:'admin_cohost',org:'Bad Org',active:true})).status,400);assert.equal(s.calls.length,0);
  assert.equal((await post({action:'admin_cohost',org:'ekodichurch',active:true})).status,200);
  assert.equal(s.calls[0].url,'https://example.supabase.co/rest/v1/rpc/mission_trip_admin_set_cohost');assert.equal(s.calls[0].auth,BEARER);
  assert.deepEqual(s.calls[0].body,{p_slug:'2027-fukuoka',p_cohost:'ekodichurch',p_active:true,p_role:'cohost',p_workspace:'ekodimission'});
  const denied=stub(()=>({status:400,body:{message:'MISSION_TRIP_FORBIDDEN'}}));
  const r=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka',{method:'POST',headers:{'content-type':'application/json',origin:'https://ekodi.kr',authorization:BEARER},body:JSON.stringify({action:'admin_cohost',org:'ekodichurch',active:true})}),env,'/ekodimission/api/mission-trip/2027-fukuoka',{json:(d,st=200)=>new Response(JSON.stringify(d),{status:st})},{fetchImpl:denied.fetchImpl});
  assert.equal(r.status,403);
});

test('migration and lane: least privilege, listing-only co-hosts, wired into the guarded schema lane',async()=>{
  const sql=await read(MIGRATION);
  assert.match(sql,/alter table public\.mission_trip_cohosts enable row level security;\s*revoke all on table public\.mission_trip_cohosts from anon, authenticated, service_role;/);
  assert.match(sql,/grant execute on function public\.travel_public_list\(text\) to anon,authenticated;/);
  assert.match(sql,/revoke all on function public\.mission_trip_admin_set_cohost\(text,text,boolean,text,text\) from public,anon;/);
  assert.match(sql,/a:=public\.mission_trip_require_operator\(p_slug,p_workspace\);/,'only host operators manage co-hosts');
  assert.doesNotMatch(sql,/\b(drop\s+table|truncate|drop\s+column)\b/i);
  assert.doesNotMatch(sql.split('travel_public_list')[1].split('$$;')[0],/phone|email|applicant|party_size/,'public list never exposes member data');
  const [sh,post,wf,conv,worker]=await Promise.all([read('scripts/deploy-mission-trip-schema.sh'),read('scripts/sql/mission-trip-postflight.sql'),read('.github/workflows/deploy-mission-trip-schema.yml'),read('scripts/converge-orchestrated-pr-merge.mjs'),read('space-worker.js')]);
  assert.match(sh,/cat "\$travel"/);assert.match(post,/'travel_cohosts',/);assert.match(conv,/20261213150000_ekodi_travel_cohosts\.sql/);
  const pinned=/git hash-object supabase\/migrations\/20261213150000_ekodi_travel_cohosts\.sql\)" = '([0-9a-f]{40})'/.exec(wf)?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',MIGRATION],{encoding:'utf8'}).trim());
  const pinned2=/git hash-object supabase\/migrations\/20261213170000_ekodi_travel_org_codes\.sql\)" = '([0-9a-f]{40})'/.exec(wf)?.[1];
  assert.equal(pinned2,execFileSync('git',['hash-object',ORG_CODES],{encoding:'utf8'}).trim());
  assert.match(sh,/cat "\$orgcodes"/);assert.match(post,/'travel_org_codes',/);assert.match(sh,/cat "\$hostonly"/);assert.match(conv,/20261230080000_mission_trip_fukuoka_mission_only\.sql/);
  assert.equal(/20261230080000_mission_trip_fukuoka_mission_only\.sql\)" = '([0-9a-f]{40})'/.exec(wf)?.[1],execFileSync('git',['hash-object',HOST_ONLY],{encoding:'utf8'}).trim());
  for(const f of [sql,await read(ORG_CODES)])assert.doesNotMatch(f,/2027-fukuoka/,'re-applied files never re-seed a released co-host');assert.match(conv,/20261213170000_ekodi_travel_org_codes\.sql/);
  const oc=await read(ORG_CODES);assert.match(oc,/revoke all on function public\.travel_org_tenant\(text\) from public, anon, authenticated;/);assert.doesNotMatch(oc,/\b(drop\s+table|truncate|drop\s+column)\b/i);
  assert.match(worker,/import \{ routeTravel \} from '\.\/travel-hub\.js';/);assert.match(worker,/if\(\/\^\\\/travel\(\?:\\\/\|\$\)\/\.test\(url\.pathname\)\)/);
  assert.match(await read('space/ekodimission-mission-trip.js'),/api\('admin_cohost'/);
});

test('postgres: co-host listing and permissions',{skip:!process.env.MISSION_TRIP_PG_URL},()=>{
  const url=process.env.MISSION_TRIP_PG_URL;const q=sql=>execFileSync('psql',[url,'-v','ON_ERROR_STOP=1','-q','-At','-c',sql],{encoding:'utf8'}).trim();
  const run=file=>execFileSync('psql',[url,'-v','ON_ERROR_STOP=1','-q','-At','-f',file],{encoding:'utf8'});
  if(q("select count(*) from pg_namespace where nspname='private'")==='0')run('test/fixtures/mission-trip-pg-stub.sql');
  run('supabase/migrations/20261213100000_mission_trip_module.sql');
  // Order-independent: CI runs the module test first on the same database, which already seeds the co-host.
  q("delete from public.mission_trip_cohosts");run(MIGRATION);
  assert.equal(q("set role anon; select jsonb_array_length(public.travel_public_list(null)->'trips'->0->'cohosts')"),'0');
  run(ORG_CODES);run(MIGRATION);run(ORG_CODES);
  // Owner decision 2026-12-30: the church co-host is released once, logged, and not brought back or removed again afterwards.
  q("delete from public.mission_trip_audit where action='cohost_mission_only'");
  const seedCohost="insert into public.mission_trip_cohosts(activity_id,tenant_id) select id,public.travel_org_tenant('ekodichurch') from public.activities where metadata->>'trip_slug'='2027-fukuoka'";
  const cohosts=()=>q("set role anon; select jsonb_array_length(public.travel_public_list(null)->'trips'->0->'cohosts')");
  q(seedCohost);assert.equal(cohosts(),'1');run(HOST_ONLY);assert.equal(cohosts(),'0');
  run(MIGRATION);run(ORG_CODES);run(HOST_ONLY);assert.equal(cohosts(),'0');assert.equal(q("select count(*) from public.mission_trip_audit where action='cohost_mission_only'"),'1');
  q(seedCohost);run(HOST_ONLY);assert.equal(cohosts(),'1','a co-host an operator adds later is kept');
  assert.equal(q("set role anon; select public.travel_public_list(null)->'trips'->0->'cohosts'->0->>'org'"),'ekodichurch','co-host is exposed by org code, not tenant slug');
  assert.equal(q("set role anon; select public.travel_public_list('ekodichurch')->'trips'->0->>'host'"),'ekodimission');
  assert.equal(q("set role anon; select jsonb_array_length(public.travel_public_list('nobody')->'trips')"),'0');
  assert.throws(()=>q("set role anon; select public.mission_trip_admin_set_cohost('2027-fukuoka','ekodichurch',false)"),/permission denied/);
  q("insert into auth.users values ('00000000-0000-0000-0000-0000000000ee') on conflict do nothing; insert into public.people(id,display_name) values ('10000000-0000-0000-0000-0000000000ee','여행운영') on conflict do nothing; insert into public.login_identities(person_id,auth_user_id) values ('10000000-0000-0000-0000-0000000000ee','00000000-0000-0000-0000-0000000000ee') on conflict do nothing");
  const as=(op,sql)=>q(`set role authenticated; select set_config('test.uid','00000000-0000-0000-0000-0000000000ee',false),set_config('test.operator','${op}',false); ${sql}`);
  assert.throws(()=>as('',"select public.mission_trip_admin_set_cohost('2027-fukuoka','ekodichurch',false)"),/MISSION_TRIP_FORBIDDEN/);
  assert.throws(()=>as('on',"select public.mission_trip_admin_set_cohost('2027-fukuoka','ekodimission',true)"),/COHOST_IS_HOST/);
  as('on',"select public.mission_trip_admin_set_cohost('2027-fukuoka','ekodichurch',false)");
  assert.equal(q("set role anon; select jsonb_array_length(public.travel_public_list('ekodichurch')->'trips')"),'0','removed co-host no longer lists the trip');
  as('on',"select public.mission_trip_admin_set_cohost('2027-fukuoka','ekodichurch',true)");
  assert.equal(q("set role anon; select jsonb_array_length(public.travel_public_list('ekodichurch')->'trips')"),'1');
});

test('platform registration: reserved root, own footer-traffic site, slash form served',async()=>{
  const {isReservedPlatformRoot}=await import('../platform-route-registry.js');
  const {trafficSiteIdForVisit}=await import('../traffic-intelligence.js');
  assert.equal(isReservedPlatformRoot('travel'),true);assert.equal(trafficSiteIdForVisit('ekodi.kr','travel'),'travel');
  assert.match(await read('travel-hub.js'),/p==='\/travel'\|\|p==='\/travel\/'/);
});

test('mobile headers: signed-in account menu has its own wrapping slot; fixed mission header is opaque',async()=>{
  const page=await read('space/ekodi-travel.page');const css=await read('space/ekodi-travel.css');const mission=await read('space/ekodimission-shell.css');
  assert.match(page,/<div class="tv-actions" data-ekodi-header-actions><div class="tv-lang"/,'shared auth mounts in a dedicated actions slot, not the bare header');
  assert.match(css,/\.tv-lang button,\.tv-actions \.ekodi-pai-chip\{white-space:nowrap/,'button labels never break into vertical letters');
  assert.match(css,/@media\(max-width:600px\)\{\s*\.tv-top\{flex-wrap:wrap/);
  assert.match(mission,/\.mission-site-header\.ekodi-mobile-fixed-header\{background:var\(--mission-paper\)/,'content must not show through the fixed header');
});
