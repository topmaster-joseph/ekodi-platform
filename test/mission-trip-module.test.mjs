import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {computeMissionTripBudget,sanitizeMissionTripPlan,publicMissionTripPlan,missionTripPostError,missionTripApplicationError,isMissionTripSlug,missionTripReadiness,MISSION_TRIP_ITEM_STATUSES,MISSION_TRIP_PARTNER_STATUSES} from '../mission-trip-core.js';
import {MISSION_TRIP_2027_FUKUOKA as SEED} from '../space/mission-trip-2027-fukuoka.data.js';
import {routeMissionTripApi,routeMissionTripPage,missionTripPageSlug,missionTripApiSlug,buildMissionTripAiPrompt} from '../mission-trip-route.js';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const MIGRATION='supabase/migrations/20261213100000_mission_trip_module.sql';
const env={DATA_ENABLED:'true',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const h={json:(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}})};
const BEARER='Bearer '+'a'.repeat(40);
function stub(responder){const calls=[];const fetchImpl=async(url,init)=>{calls.push({url:String(url),init,body:init?.body?JSON.parse(init.body):null});const r=await responder(String(url),init);return new Response(JSON.stringify(r.body),{status:r.status||200})};return{calls,fetchImpl}}

test('budget: initial proposal is 521,000 per person, 10% mission subsidy and 469,000 fee for 7 people',()=>{
  const b=computeMissionTripBudget(SEED.budget);
  assert.equal(b.people,7);assert.equal(b.perPerson,521000);assert.equal(b.total,3647000);
  assert.equal(b.subsidyRate,10);assert.equal(b.subsidyPerPerson,52000);assert.equal(b.feePerPerson,469000);assert.equal(b.subsidyPerPerson,SEED.budget.subsidyPerPerson);
  const odd=computeMissionTripBudget(SEED.budget,{people:9});assert.equal(odd.subsidyPerPerson%1000,0);assert.equal(odd.feePerPerson%1000,0);assert.ok(odd.subsidyTotal+odd.feeTotal>=odd.total,'rounding never leaves a shortfall');
  assert.equal(computeMissionTripBudget(SEED.budget,{subsidyPerPerson:100000}).feePerPerson,421000);
  assert.ok(b.perPersonJpy>58000&&b.perPersonJpy<66000,'JPY conversion uses the recorded planning rate');
  const lodging=b.lines.find(l=>l.key==='lodging');assert.equal(lodging.perPerson,60000,'two shared-room nights in Fukuoka, one on board');
});
test('budget: odd headcount rounds rooms up and fixed costs split',()=>{
  const b=computeMissionTripBudget({people:9,items:[{key:'room',kind:'room',amount:100000,roomCapacity:2,nights:3},{key:'bus',kind:'fixed',amount:900000}]});
  assert.equal(b.lines[0].rooms,5);assert.equal(b.lines[0].total,1500000);assert.equal(b.lines[1].perPerson,100000);
  assert.equal(computeMissionTripBudget(SEED.budget,{people:4}).people,4);
});
test('seed: honest proposal — nothing confirmed, partners uncontacted, Muan marked unavailable',()=>{
  assert.equal(SEED.basic.stage,'proposal');assert.equal(SEED.basic.startDate,'2027-01-17');assert.equal(SEED.basic.endDate,'2027-01-20');assert.match(SEED.basic.organizer.ko,/^에코디선교회 주관$/);assert.equal(SEED.basic.capacity,7);assert.equal(SEED.budget.people,SEED.basic.capacity);
  assert.equal(SEED.schedule.days.length,4);
  for(const d of SEED.schedule.days)for(const i of d.items){assert.ok(MISSION_TRIP_ITEM_STATUSES.includes(i.status),i.id);assert.notEqual(i.status,'confirmed',i.id)}
  for(const p of SEED.partners.items){assert.equal(p.contactStatus,'not_contacted',p.key);assert.ok(MISSION_TRIP_PARTNER_STATUSES.includes(p.contactStatus))}
  assert.equal(SEED.transport.options.find(o=>o.key==='muan').status,'unavailable');
  assert.equal(SEED.budget.subsidyStatus,'proposed');assert.equal(SEED.budget.feeStatus,'proposed');
  assert.equal(SEED.lodging.candidates.length,0,'no unverified lodging is presented as real');
  assert.equal(SEED.basic.hero.src,'','no unverified photo is presented as a real place');
  const text=JSON.stringify(SEED);assert.doesNotMatch(text,/010-?\d{4}-?\d{4}/,'no personal phone numbers');
  assert.equal(missionTripReadiness(SEED.prep).total,9);
  assert.equal(SEED.proposal.values.map(v=>v.key).join(),'ecclesia,koinonia,diaspora,jubilee');
  for(const o of SEED.transport.options.filter(o=>o.sources))for(const s of o.sources)assert.match(s.url,/^https:\/\//);
});
test('seed: every user-facing title is trilingual',()=>{
  for(const k of ['title','theme','organizer','dateLabel','stageLabel'])for(const l of ['ko','en','ja'])assert.ok(SEED.basic[k][l],`${k}.${l}`);
  for(const d of SEED.schedule.days)for(const l of ['ko','en','ja'])assert.ok(d.title[l]);
});
test('plan: Busan ferry both ways, optional onsen on an open day, glanceable days and one-tap polls',()=>{
  const ids=SEED.schedule.days.map(d=>d.items.map(i=>i.id));const item=id=>SEED.schedule.days.flatMap(d=>d.items).find(i=>i.id===id);
  assert.equal(item('d1-sail').time,'22:30');assert.equal(item('d2-arrive').time,'07:30');assert.equal(item('d4-sail').time,'12:30');assert.equal(item('d4-busan').time,'18:30');
  assert.match(item('d3-onsen').place.ko,/나미하노유/);assert.match(item('d3-onsen').prep.ko,/참여는 자유.*문신.*입장 불가.*전화로 확인/);
  // Port Tower and Shin-Shin close on Wednesdays: both sit on Monday the 18th. The island needs a same-day boat back.
  assert.ok(ids[1].includes('d2-porttower')&&ids[1].includes('d2-lunch'));assert.equal(SEED.schedule.days[1].date,'2027-01-18');assert.equal(item('d3-ainoshima').time,'09:20');assert.equal(item('d3-return').time,'13:50');
  const spots=SEED.schedule.spots;assert.deepEqual(['main','beach','island'].map(k=>spots.filter(x=>x.kind===k).length),[6,2,2]);
  for(const x of spots){assert.ok(x.title.ko&&x.title.en&&x.title.ja&&x.note.ja);assert.match(x.url,/^https:/);assert.ok(x.day===null||[2,3].includes(x.day));if(x.kind==='main')assert.ok(x.day,'recommended places are in the plan')}
  assert.equal(new Set(ids.flat()).size,ids.flat().length);
  for(const d of SEED.schedule.days){assert.equal(d.highlights.length,2);for(const l of ['ko','en','ja'])for(const x of [...(d.day<4?[d.stay]:[]),...d.highlights])assert.ok(x[l]);assert.deepEqual(d.items.map(i=>i.time),d.items.map(i=>i.time).sort())}
  assert.equal(SEED.transport.options[0].key,'ferry');assert.deepEqual(SEED.polls.filter(p=>p.quick).map(p=>p.key),['course','sea','onsen']);
});
test('core validation',()=>{
  assert.ok(isMissionTripSlug('2027-fukuoka'));assert.ok(!isMissionTripSlug('Bad Slug'));assert.ok(!isMissionTripSlug('a'));
  assert.equal(missionTripPostError({kind:'notice',body:'hello'}),'POST_KIND_INVALID');
  assert.equal(missionTripPostError({kind:'opinion',body:' '}),'POST_BODY_REQUIRED');
  assert.equal(missionTripPostError({kind:'opinion',body:'좋아요',target:'item:d1-depart'}),'');
  assert.equal(missionTripApplicationError({name:'홍길동',phone:'010-1234-5678'}),'PRIVACY_CONSENT_REQUIRED');
  assert.equal(missionTripApplicationError({name:'홍길동',phone:'010-1234-5678',consent:true,companions:9}),'COMPANIONS_INVALID');
  assert.equal(missionTripApplicationError({name:'홍길동',phone:'010-1234-5678',consent:true}),'');
  assert.equal(missionTripApplicationError({cancel:true}),'');
  assert.throws(()=>sanitizeMissionTripPlan([]),/PLAN_INVALID/);
  assert.throws(()=>sanitizeMissionTripPlan({schedule:{days:[{items:[{status:'done'}]}]}}),/ITEM_STATUS_INVALID/);
  const clean=sanitizeMissionTripPlan({...SEED,evil:{x:1}});assert.equal(clean.evil,undefined);assert.ok(clean.schedule);
  const pub=publicMissionTripPlan({budget:{items:[{key:'a',actual:5,receipts:['x']}],ledger:[1]},partners:{items:[{key:'p',privateLog:'x',contactPerson:'y'}]}});
  assert.equal(pub.budget.items[0].actual,undefined);assert.equal(pub.budget.ledger,undefined);assert.equal(pub.partners.items[0].privateLog,undefined);
});

test('migration: seed embedded verbatim, additive only, least-privilege grants',async()=>{
  const sql=await read(MIGRATION);
  const m=/\$seed\$([\s\S]*?)\$seed\$/.exec(sql);assert.ok(m);assert.deepEqual(JSON.parse(m[1]),JSON.parse(JSON.stringify(SEED)));
  assert.doesNotMatch(sql,/\b(drop\s+table|truncate|drop\s+column|delete\s+from\s+public\.(activities|activity_participations|people))\b/i);
  for(const t of ['mission_trip_posts','mission_trip_votes','mission_trip_interests','mission_trip_application_details','mission_trip_audit']){
    assert.match(sql,new RegExp(`alter table public\\.${t} enable row level security;\\s*revoke all on table public\\.${t} from anon, authenticated, service_role;`));
  }
  const fns=[...sql.matchAll(/create or replace function public\.([a-z_]+)\(/g)].map(x=>x[1]);
  for(const fn of fns)assert.match(sql,new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public`),fn);
  const anonGrants=[...sql.matchAll(/grant execute on function public\.([a-z_]+)\([^)]*\) to anon/g)].map(x=>x[1]).sort();
  assert.deepEqual(anonGrants,['mission_trip_public_list','mission_trip_public_snapshot']);
  assert.match(sql,/if not public\.activity_is_workspace_operator\(a\.workspace_tenant_id\) then raise exception 'MISSION_TRIP_FORBIDDEN'/);
  assert.match(sql,/on conflict\(activity_id,person_id\) do update/,'one application per person per trip');
  assert.match(sql,/v_state:='waitlist'/,'capacity overflow goes to waitlist');
  assert.doesNotMatch(sql.replace(/\$seed\$[\s\S]*?\$seed\$/,''),/passport[a-z_]*\s+(text|jsonb|varchar|bytea)/i,'no column stores passport data');
});

test('postflight: runs as a read-only role (no RPC execution, privilege checks only)',async()=>{
  const sql=await read('scripts/sql/mission-trip-postflight.sql');
  assert.doesNotMatch(sql,/public\.mission_trip_[a-z_]+\(\s*'/,'read-only role cannot execute mission trip RPCs');
  assert.match(sql,/'seed_published',exists\(select 1 from public\.activities/);
});

test('seed text repair: verbatim seed, guarded to untouched revision 1 with U+FFFD; deploy body is ASCII-only',async()=>{
  const repair=await read('supabase/migrations/20261213120000_mission_trip_seed_text_repair.sql');
  const m=/\$seed\$([\s\S]*?)\$seed\$/.exec(repair);assert.ok(m);assert.deepEqual(JSON.parse(m[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(repair,/coalesce\(a\.metadata->>'revision','1'\)='1'/,'operator edits (revision>1) are never overwritten');
  assert.match(repair,/position\(chr\(65533\) in \(a\.metadata->'plan'\)::text\)>0/,'only corrupted plans are touched');
  const sh=await read('scripts/deploy-mission-trip-schema.sh');
  assert.doesNotMatch(sh,/jq -Rs/,'raw UTF-8 request bodies are not used');
  assert.match(sh,/\[\\u007f-\\uffff\]/);assert.match(sh,/non-ASCII request body refused/);assert.match(sh,/cat "\$repair"/);
  assert.match(await read('scripts/sql/mission-trip-postflight.sql'),/'seed_text_clean',not exists/);
  assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261213120000_mission_trip_seed_text_repair\.sql/);
  const wf=await read('.github/workflows/deploy-mission-trip-schema.yml');
  const pinned=/git hash-object supabase\/migrations\/20261213120000_mission_trip_seed_text_repair\.sql\)" = '([0-9a-f]{40})'/.exec(wf)?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object','supabase/migrations/20261213120000_mission_trip_seed_text_repair.sql'],{encoding:'utf8'}).trim());
});

test('ferry/onsen plan update: verbatim seed, only an untouched revision 1, previous plan kept for rollback, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20261228030000_mission_trip_fukuoka_ferry_onsen.sql';const sql=await read(file);
  const m=/\$seed\$([\s\S]*?)\$seed\$/.exec(sql);assert.deepEqual(JSON.parse(m[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/coalesce\(a\.metadata->>'revision','1'\)='1'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$ferry"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261228030000_mission_trip_fukuoka_ferry_onsen\.sql/);
  const pinned=/20261228030000_mission_trip_fukuoka_ferry_onsen\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('dates/budget plan update: verbatim seed, only the untouched revision 2, previous plan and dates kept, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20261230070000_mission_trip_fukuoka_dates_budget.sql';const sql=await read(file);
  assert.deepEqual(JSON.parse(/\$seed\$([\s\S]*?)\$seed\$/.exec(sql)[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/a\.metadata->>'revision'='2'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$dates"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261230070000_mission_trip_fukuoka_dates_budget\.sql/);
  const pinned=/20261230070000_mission_trip_fukuoka_dates_budget\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('New Year/sea plan update: verbatim seed, only the untouched revision 3, previous plan and dates kept, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20261230090000_mission_trip_fukuoka_new_year_sea.sql';const sql=await read(file);
  assert.deepEqual(JSON.parse(/\$seed\$([\s\S]*?)\$seed\$/.exec(sql)[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/a\.metadata->>'revision'='3'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$newyear"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261230090000_mission_trip_fukuoka_new_year_sea\.sql/);
  const pinned=/20261230090000_mission_trip_fukuoka_new_year_sea\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('train saver plan update: verbatim seed, only the untouched revision 4, previous plan and dates kept, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20261230100000_mission_trip_fukuoka_train_saver.sql';const sql=await read(file);
  assert.deepEqual(JSON.parse(/\$seed\$([\s\S]*?)\$seed\$/.exec(sql)[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/a\.metadata->>'revision'='4'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$train"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261230100000_mission_trip_fukuoka_train_saver\.sql/);
  const pinned=/20261230100000_mission_trip_fukuoka_train_saver\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('ferry fare and 10% subsidy update: verbatim seed, only the untouched revision 5, previous plan and dates kept, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20261230110000_mission_trip_fukuoka_ferry_subsidy10.sql';const sql=await read(file);
  assert.deepEqual(JSON.parse(/\$seed\$([\s\S]*?)\$seed\$/.exec(sql)[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/a\.metadata->>'revision'='5'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$ferrysub"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261230110000_mission_trip_fukuoka_ferry_subsidy10\.sql/);
  const pinned=/20261230110000_mission_trip_fukuoka_ferry_subsidy10\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('17 January dates update: verbatim seed, only the untouched revision 6, previous plan and dates kept, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20261230120000_mission_trip_fukuoka_dates_0117.sql';const sql=await read(file);
  assert.deepEqual(JSON.parse(/\$seed\$([\s\S]*?)\$seed\$/.exec(sql)[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/a\.metadata->>'revision'='6'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$dates0117"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261230120000_mission_trip_fukuoka_dates_0117\.sql/);
  const pinned=/20261230120000_mission_trip_fukuoka_dates_0117\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('Saver update: verbatim seed, only the untouched revision 7, previous plan and dates kept, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20270101030000_mission_trip_fukuoka_saver.sql';const sql=await read(file);
  assert.deepEqual(JSON.parse(/\$seed\$([\s\S]*?)\$seed\$/.exec(sql)[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/a\.metadata->>'revision'='7'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$saver"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20270101030000_mission_trip_fukuoka_saver\.sql/);
  const pinned=/20270101030000_mission_trip_fukuoka_saver\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('Seven people update: verbatim seed, only the untouched revision 8, previous plan and dates kept, pinned in the guarded lane',async()=>{
  const file='supabase/migrations/20270101050000_mission_trip_fukuoka_seven.sql';const sql=await read(file);
  assert.deepEqual(JSON.parse(/\$seed\$([\s\S]*?)\$seed\$/.exec(sql)[1]),JSON.parse(JSON.stringify(SEED)));
  assert.match(sql,/a\.metadata->>'revision'='8'/);assert.match(sql,/'plan',x\.before_plan/);
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$seven"/);assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20270101050000_mission_trip_fukuoka_seven\.sql/);
  const pinned=/20270101050000_mission_trip_fukuoka_seven\.sql\)" = '([0-9a-f]{40})'/.exec(await read('.github/workflows/deploy-mission-trip-schema.yml'))?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',file],{encoding:'utf8'}).trim());
});

test('api: falls back to the reviewed seed only when the store is unreachable',async()=>{
  const missing=stub(()=>({status:404,body:{code:'PGRST202',message:'Could not find the function'}}));
  let r=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka'),env,'/ekodimission/api/mission-trip/2027-fukuoka',h,{fetchImpl:missing.fetchImpl});
  let d=await r.json();assert.equal(r.status,200);assert.equal(d.source,'bundled-seed');assert.equal(d.writable,false);assert.equal(d.plan.basic.slug,'2027-fukuoka');
  assert.equal(r.headers.get('cache-control'),'no-store');
  const unpublished=stub(()=>({body:{ok:false,error:'TRIP_NOT_FOUND'}}));
  r=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka'),env,'/ekodimission/api/mission-trip/2027-fukuoka',h,{fetchImpl:unpublished.fetchImpl});
  assert.equal(r.status,404,'an operator-unpublished trip is not resurrected from the seed');
  const live=stub(()=>({body:{ok:true,source:'database',plan:{basic:{}},stats:{},posts:[]}}));
  r=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka'),env,'/ekodimission/api/mission-trip/2027-fukuoka',h,{fetchImpl:live.fetchImpl});
  d=await r.json();assert.equal(d.source,'database');assert.equal(d.writable,true);
  assert.equal(live.calls[0].init.headers.authorization,undefined,'public reads never forward user credentials');
  assert.deepEqual(live.calls[0].body,{p_slug:'2027-fukuoka',p_workspace:'ekodimission'});
  r=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip'),env,'/ekodimission/api/mission-trip',h,{fetchImpl:missing.fetchImpl});
  d=await r.json();assert.equal(d.trips[0].slug,'2027-fukuoka');
});

test('api: member actions require origin + bearer, validate locally, and forward the user token',async()=>{
  const s=stub(()=>({body:{ok:true}}));
  const post=(body,headers={})=>routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka',{method:'POST',headers:{'content-type':'application/json',origin:'https://ekodi.kr',...headers},body:JSON.stringify(body)}),env,'/ekodimission/api/mission-trip/2027-fukuoka',h,{fetchImpl:s.fetchImpl});
  assert.equal((await post({action:'me'})).status,401);
  assert.equal((await post({action:'me'},{origin:'https://evil.example',authorization:BEARER})).status,403);
  let r=await post({action:'apply',form:{name:'홍길동',phone:'010-1234-5678'}},{authorization:BEARER});
  assert.equal(r.status,400);assert.equal((await r.json()).error,'PRIVACY_CONSENT_REQUIRED');assert.equal(s.calls.length,0,'invalid input never reaches the database');
  r=await post({action:'vote',poll:'duration',options:['3n4d']},{authorization:BEARER});assert.equal(r.status,200);
  assert.equal(s.calls[0].url,'https://example.supabase.co/rest/v1/rpc/mission_trip_vote');assert.equal(s.calls[0].init.headers.authorization,BEARER);
  assert.deepEqual(s.calls[0].body,{p_slug:'2027-fukuoka',p_poll:'duration',p_options:['3n4d'],p_workspace:'ekodimission'});
  assert.equal((await post({action:'nope'},{authorization:BEARER})).status,400);
  assert.equal((await post({action:'admin_create',slug:'Bad!'},{authorization:BEARER})).status,400);
});

test('api: database permission errors map to clear statuses',async()=>{
  for(const [code,status] of [['MISSION_TRIP_FORBIDDEN',403],['MISSION_TRIP_AUTH_REQUIRED',401],['PLAN_REVISION_CONFLICT',409],['APPLICATION_CLOSED',409]]){
    const s=stub(()=>({status:400,body:{message:code}}));
    const r=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka',{method:'POST',headers:{'content-type':'application/json',origin:'https://ekodi.kr',authorization:BEARER},body:JSON.stringify({action:'admin_state'})}),env,'/ekodimission/api/mission-trip/2027-fukuoka',h,{fetchImpl:s.fetchImpl});
    assert.equal(r.status,status,code);assert.equal((await r.json()).error,code);
  }
});

test('ai summary: operator-checked first, proposal only, no personal data in prompt',async()=>{
  const s=stub(url=>url.endsWith('mission_trip_admin_state')?{body:{ok:true,plan:SEED,posts:[{kind:'opinion',body:'일정이 빡빡해요',author:'홍○○'},{kind:'notice',body:'공지',official:true}]}}:{body:{}});
  let prompt=null;const aiEnv={...env,AI:{run:async(model,input)=>{prompt=input;return{response:'1) 일정 여유 요청'}}}};
  const r=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka',{method:'POST',headers:{'content-type':'application/json',origin:'https://ekodi.kr',authorization:BEARER},body:JSON.stringify({action:'ai_summary'})}),aiEnv,'/ekodimission/api/mission-trip/2027-fukuoka',h,{fetchImpl:s.fetchImpl});
  const d=await r.json();assert.equal(r.status,200);assert.equal(d.proposal.approved,false);assert.equal(d.proposal.kind,'ai_proposal');
  const text=JSON.stringify(prompt);assert.ok(text.includes('일정이 빡빡해요'));assert.ok(!text.includes('홍○○'));assert.ok(!text.includes('공지'));
  const denied=stub(()=>({status:400,body:{message:'MISSION_TRIP_FORBIDDEN'}}));
  const r2=await routeMissionTripApi(new Request('https://ekodi.kr/ekodimission/api/mission-trip/2027-fukuoka',{method:'POST',headers:{'content-type':'application/json',origin:'https://ekodi.kr',authorization:BEARER},body:JSON.stringify({action:'ai_summary'})}),aiEnv,'/ekodimission/api/mission-trip/2027-fukuoka',h,{fetchImpl:denied.fetchImpl});
  assert.equal(r2.status,403);
  assert.equal(buildMissionTripAiPrompt(SEED,[]).length,2);
});

test('page: one shell for index and every trip, slug-aware metadata and a map-only frame policy',async()=>{
  assert.equal(missionTripPageSlug('/ekodimission/mission-trip'),'');assert.equal(missionTripPageSlug('/ekodimission/mission-trip/2027-fukuoka'),'2027-fukuoka');
  assert.equal(missionTripPageSlug('/ekodimission/mission-trips'),null);assert.equal(missionTripApiSlug('/ekodimission/api/mission-trip/x/y'),null);
  const page=await read('space/ekodimission-mission-trip.page');
  const assetEnv={ASSETS:{fetch:async()=>new Response(page,{status:200,headers:{'content-type':'text/html'}})}};
  const respond=r=>{r.headers.set('content-security-policy',"default-src 'self'; object-src 'none'; upgrade-insecure-requests");return r};
  const r=await routeMissionTripPage(new Request('https://ekodi.kr/ekodimission/mission-trip/2027-fukuoka'),assetEnv,'/ekodimission/mission-trip/2027-fukuoka',{respond});
  const html=await r.text();
  assert.match(html,/<title>2027 에코디 후쿠오카 선교여행 · 에코디선교회<\/title>/);assert.match(html,/data-mission-trip-slug="2027-fukuoka"/);
  assert.match(html,/rel="canonical" href="https:\/\/ekodi\.kr\/mission\/mission-trip\/2027-fukuoka"/);assert.doesNotMatch(html,/__MISSION_TRIP_/);
  assert.match(r.headers.get('content-security-policy'),/frame-src https:\/\/www\.openstreetmap\.org;/);
  const index=await routeMissionTripPage(new Request('https://ekodi.kr/ekodimission/mission-trip'),assetEnv,'/ekodimission/mission-trip',{respond});
  assert.match(await index.text(),/data-mission-trip-slug=""/);
});

test('wiring: space worker routes, assets, header menu, private data guard, release lane',async()=>{
  const [worker,shell,ignore,client,converge,wf,manifest]=await Promise.all([read('space-worker.js'),read('space/ekodimission-shell.js'),read('space/.assetsignore'),read('space/ekodimission-mission-trip.js'),read('scripts/converge-orchestrated-pr-merge.mjs'),read('.github/workflows/deploy-mission-trip-schema.yml'),read('deploy/manifests/space.worker.json')]);
  assert.match(worker,/import \{ routeMissionTripApi, routeMissionTripPage \} from '\.\/mission-trip-route\.js';/);
  assert.match(worker,/\['\/ekodimission\/assets\/mission-trip\.js','\/ekodimission-mission-trip\.js'\]/);
  assert.match(worker,/request\.method==='POST'&&\/\^\\\/ekodimission\\\/api\\\/mission-trip\\\/\[a-z0-9-\]\{3,48\}\$\/\.test\(missionWritePath\)/);
  // 2026-12-20 소유자 지시: 선교여행은 헤더에서 빼고 「활동」 메뉴 안(선교여행 탭)으로 옮긴다.
  assert.ok(!shell.includes("href:'/ekodimission/mission-trip',label:'선교여행'"));
  assert.match(await read('space/ekodimission-activities.page'),/href="\/ekodimission\/mission-trip" data-mission-tab-link="trip">선교여행</);
  // 다섯 갈래 탭은 모든 화면을 빠짐없이 한 번씩 담고, 비로그인으로는 새 신청만 보낼 수 있다.
  const keys=client.match(/const TAB_KEYS=\[([^\]]+)\]/)[1].match(/[a-z]+/g),grouped=client.match(/const TAB_GROUPS=(\[.*\]);/)[1].matchAll(/'([a-z]+)'(?!,\[)/g);
  assert.deepEqual([...grouped].map(m=>m[1]).sort(),[...keys].sort());
  assert.match(client,/if\(!bearer&&action!=='apply'\)/);
  assert.match(ignore,/mission-trip-2027-fukuoka\.data\.js/);
  assert.doesNotMatch(client,/innerHTML|insertAdjacentHTML|document\.write|eval\(/,'client never injects HTML');
  assert.match(client,/function go\(k\)\{if\(!data\)return;/,'tab navigation waits for trip data (trip list page has none)');
  assert.match(await read('space/ekodimission-mission-trip.css'),/\.mt-page \[hidden\]\{display:none!important\}/,'hidden action bar/strip/tabs stay hidden');
  assert.match(converge,/deploy-mission-trip-schema\.yml\/dispatches/);
  assert.match(wf,/deploy-mission-trip-schema\.sh lxcxwbdwwojjkgybbqii[\s\S]*deploy-mission-trip-schema\.sh renzehysxirjilvdxacv/);
  assert.match(manifest,/https:\/\/ekodi\.kr\/mission\/mission-trip\/2027-fukuoka/);
  const pinned=/git hash-object supabase\/migrations\/20261213100000_mission_trip_module\.sql\)" = '([0-9a-f]{40})'/.exec(wf)?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',MIGRATION],{encoding:'utf8'}).trim(),'workflow pins the current reviewed migration blob');
});

// Real PostgreSQL proof (local or CI with psql + MISSION_TRIP_PG_URL). Skipped when unavailable.
test('postgres: migration + permission scenario',{skip:!process.env.MISSION_TRIP_PG_URL},()=>{
  const url=process.env.MISSION_TRIP_PG_URL;const run=file=>execFileSync('psql',[url,'-v','ON_ERROR_STOP=1','-q','-At','-f',file],{encoding:'utf8'});
  run('test/fixtures/mission-trip-pg-stub.sql');run(MIGRATION);run(MIGRATION);
  // The guarded lane applies module + repair + travel co-hosts in one transaction; the postflight checks all of them.
  run('supabase/migrations/20261213150000_ekodi_travel_cohosts.sql');
  run('supabase/migrations/20261213170000_ekodi_travel_org_codes.sql');
  run('supabase/migrations/20261225120000_activity_public_applicants.sql');
  assert.match(run('test/fixtures/mission-trip-pg-scenario.sql'),/SCENARIO_OK/);
  run('supabase/migrations/20261227130000_mission_trip_guest_apply.sql');run('supabase/migrations/20261227130000_mission_trip_guest_apply.sql');
  assert.match(run('test/fixtures/mission-trip-pg-guest-scenario.sql'),/GUEST_OK/);
  // Repair proof: corrupt like the first release, repair, then the postflight is clean and idempotent.
  execFileSync('psql',[url,'-v','ON_ERROR_STOP=1','-q','-c',"update public.activities set metadata=jsonb_set(metadata,'{revision}','1') || jsonb_build_object('plan',replace((metadata->'plan')::text,'적정하다','적'||chr(65533)||'하다')::jsonb) where metadata->>'trip_slug'='2027-fukuoka'"]);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"seed_text_clean": false/);
  run('supabase/migrations/20261213120000_mission_trip_seed_text_repair.sql');run('supabase/migrations/20261213120000_mission_trip_seed_text_repair.sql');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"seed_text_clean": true/);
  // Ferry/onsen update proof: applies once to an untouched old plan, keeps the old plan in the audit, never touches operator edits.
  const q=sql=>execFileSync('psql',[url,'-v','ON_ERROR_STOP=1','-q','-At','-c',sql],{encoding:'utf8'}).trim();const FERRY='supabase/migrations/20261228030000_mission_trip_fukuoka_ferry_onsen.sql';
  const where="where metadata->>'trip_slug'='2027-fukuoka'",audits="select count(*) from public.mission_trip_audit where action='plan_ferry_onsen'";
  run(FERRY);assert.equal(q(audits),'0','a fresh install already has the new plan');
  q(`update public.activities set metadata=metadata||'{"revision":1,"plan":{"polls":[],"old":true}}'::jsonb ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_ferry_onsen": false/);
  run(FERRY);run(FERRY);
  assert.equal(q(audits),'1');assert.equal(q(`select metadata->>'revision' from public.activities ${where}`),'2');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_ferry_onsen'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_ferry_onsen": true/);
  q(`update public.activities set metadata=metadata||'{"plan":{"operator":true}}'::jsonb ${where}`);run(FERRY);
  assert.equal(q(`select metadata->'plan'->>'operator' from public.activities ${where}`),'true');
  // Dates/budget update proof: skips operator edits, applies once to the untouched revision 2, moves the dates, keeps the old plan.
  const DATES='supabase/migrations/20261230070000_mission_trip_fukuoka_dates_budget.sql';const moved="select count(*) from public.mission_trip_audit where action='plan_dates_budget'";
  q(`update public.activities set metadata=metadata||'{"revision":3}'::jsonb ${where}`);run(DATES);assert.equal(q(moved),'0','operator revision is never overwritten');
  q(`update public.activities set metadata=metadata||'{"revision":2,"plan":{"old":true}}'::jsonb,starts_at='2027-01-18T05:00:00+09:00' ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_dates_budget": false/);
  run(DATES);run(DATES);assert.equal(q(moved),'1');
  assert.equal(q(`select metadata->>'revision'||' '||(metadata->'plan'->'basic'->>'startDate')||' '||to_char(starts_at at time zone 'Asia/Seoul','MM-DD HH24:MI') from public.activities ${where}`),'3 2027-01-17 01-17 13:00');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_dates_budget'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_dates_budget": true/);
  // New Year/sea update proof: operator edits skipped, applies once to the untouched revision 3, previous plan kept.
  const SEA='supabase/migrations/20261230090000_mission_trip_fukuoka_new_year_sea.sql';const sea="select count(*) from public.mission_trip_audit where action='plan_new_year_sea'";
  q(`update public.activities set metadata=metadata||'{"revision":4,"plan":{"operator":true}}'::jsonb ${where}`);run(SEA);assert.equal(q(sea),'0','operator revision is never overwritten');
  q(`update public.activities set metadata=metadata||'{"revision":3,"plan":{"old":true}}'::jsonb,starts_at='2027-01-10T13:00:00+09:00' ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_new_year_sea": false/);
  run(SEA);run(SEA);assert.equal(q(sea),'1');
  assert.equal(q(`select metadata->>'revision'||' '||(metadata->'plan'->'basic'->>'startDate')||' '||to_char(starts_at at time zone 'Asia/Seoul','MM-DD HH24:MI')||' '||to_char(ends_at at time zone 'Asia/Seoul','MM-DD') from public.activities ${where}`),'4 2027-01-17 01-17 13:00 01-20');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_new_year_sea'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_new_year_sea": true/);
  // Train saver proof: operator edits skipped, applies once to the untouched revision 4, previous plan kept.
  const TRAIN='supabase/migrations/20261230100000_mission_trip_fukuoka_train_saver.sql';const train="select count(*) from public.mission_trip_audit where action='plan_train_saver'";
  q(`update public.activities set metadata=metadata||'{"revision":5,"plan":{"operator":true}}'::jsonb ${where}`);run(TRAIN);assert.equal(q(train),'0','operator revision is never overwritten');
  q(`update public.activities set metadata=metadata||'{"revision":4,"plan":{"old":true}}'::jsonb ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_train_saver": false/);
  run(TRAIN);run(TRAIN);assert.equal(q(train),'1');
  assert.equal(q(`select metadata->>'revision'||' '||(metadata->'plan'->'budget'->>'subsidyPerPerson')||' '||to_char(starts_at at time zone 'Asia/Seoul','MM-DD HH24:MI') from public.activities ${where}`),'5 52000 01-17 13:00');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_train_saver'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_train_saver": true/);
  // Ferry fare and 10% subsidy proof: operator edits skipped, applies once to the untouched revision 5, previous plan kept.
  const FERRY10='supabase/migrations/20261230110000_mission_trip_fukuoka_ferry_subsidy10.sql';const ferry10="select count(*) from public.mission_trip_audit where action='plan_ferry_subsidy10'";
  q(`update public.activities set metadata=metadata||'{"revision":6,"plan":{"operator":true}}'::jsonb ${where}`);run(FERRY10);assert.equal(q(ferry10),'0','operator revision is never overwritten');
  q(`update public.activities set metadata=metadata||'{"revision":5,"plan":{"old":true}}'::jsonb ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_ferry_subsidy10": false/);
  run(FERRY10);run(FERRY10);assert.equal(q(ferry10),'1');
  assert.equal(q(`select metadata->>'revision'||' '||(metadata->'plan'->'budget'->>'subsidyPerPerson')||' '||to_char(starts_at at time zone 'Asia/Seoul','MM-DD HH24:MI') from public.activities ${where}`),'6 52000 01-17 13:00');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_ferry_subsidy10'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_ferry_subsidy10": true/);
  // 17 January dates proof: operator edits skipped, applies once to the untouched revision 6, both timestamps move, previous plan kept.
  const D17='supabase/migrations/20261230120000_mission_trip_fukuoka_dates_0117.sql';const d17="select count(*) from public.mission_trip_audit where action='plan_dates_0117'";
  q(`update public.activities set metadata=metadata||'{"revision":7,"plan":{"operator":true}}'::jsonb ${where}`);run(D17);assert.equal(q(d17),'0','operator revision is never overwritten');
  q(`update public.activities set metadata=metadata||'{"revision":6,"plan":{"old":true}}'::jsonb,starts_at='2027-01-03T13:00:00+09:00',ends_at='2027-01-06T23:30:00+09:00' ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_dates_0117": false/);
  run(D17);run(D17);assert.equal(q(d17),'1');
  assert.equal(q(`select metadata->>'revision'||' '||(metadata->'plan'->'basic'->>'startDate')||' '||to_char(starts_at at time zone 'Asia/Seoul','MM-DD HH24:MI')||' '||to_char(ends_at at time zone 'Asia/Seoul','MM-DD') from public.activities ${where}`),'7 2027-01-17 01-17 13:00 01-20');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_dates_0117'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_dates_0117": true/);
  // Saver proof: operator edits skipped, applies once to the untouched revision 7, both timestamps move, previous plan kept.
  const M27='supabase/migrations/20270101030000_mission_trip_fukuoka_saver.sql';const m27="select count(*) from public.mission_trip_audit where action='plan_saver'";
  q(`update public.activities set metadata=metadata||'{"revision":8,"plan":{"operator":true}}'::jsonb ${where}`);run(M27);assert.equal(q(m27),'0','operator revision is never overwritten');
  q(`update public.activities set metadata=metadata||'{"revision":7,"plan":{"old":true}}'::jsonb,starts_at='2027-01-17T13:00:00+09:00',ends_at='2027-01-20T23:30:00+09:00' ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_saver": false/);
  run(M27);run(M27);assert.equal(q(m27),'1');
  assert.equal(q(`select metadata->>'revision'||' '||(metadata->'plan'->'basic'->>'startDate')||' '||to_char(starts_at at time zone 'Asia/Seoul','MM-DD HH24:MI')||' '||to_char(ends_at at time zone 'Asia/Seoul','MM-DD') from public.activities ${where}`),'8 2027-01-17 01-17 13:00 01-20');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_saver'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_saver": true/);
  // Seven people proof: operator edits skipped, applies once to the untouched revision 8, both timestamps move, previous plan kept.
  const M7P='supabase/migrations/20270101050000_mission_trip_fukuoka_seven.sql';const m7p="select count(*) from public.mission_trip_audit where action='plan_seven_people'";
  q(`update public.activities set metadata=metadata||'{"revision":9,"plan":{"operator":true}}'::jsonb ${where}`);run(M7P);assert.equal(q(m7p),'0','operator revision is never overwritten');
  q(`update public.activities set metadata=metadata||'{"revision":8,"plan":{"old":true}}'::jsonb,capacity=10,starts_at='2027-01-17T13:00:00+09:00',ends_at='2027-01-20T23:30:00+09:00' ${where}`);
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_seven": false/);
  run(M7P);run(M7P);assert.equal(q(m7p),'1');
  assert.equal(q(`select metadata->>'revision'||' '||(metadata->'plan'->'basic'->>'startDate')||' '||to_char(starts_at at time zone 'Asia/Seoul','MM-DD HH24:MI')||' '||to_char(ends_at at time zone 'Asia/Seoul','MM-DD') from public.activities ${where}`),'9 2027-01-17 01-17 13:00 01-20');
  assert.equal(q("select before_value->'plan'->>'old' from public.mission_trip_audit where action='plan_seven_people'"),'true');
  assert.match(run('scripts/sql/mission-trip-postflight.sql'),/"fukuoka_seven": true/);
  assert.equal(q(`select capacity||' '||(select before_value->>'capacity' from public.mission_trip_audit where action='plan_seven_people') from public.activities ${where}`),'7 10');
});
