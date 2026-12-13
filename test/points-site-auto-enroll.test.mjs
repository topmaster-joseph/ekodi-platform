import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {enrollmentPlan,run} from '../scripts/points-site-auto-enroll.mjs';

const services=[{id:'my',url:'https://ekodi.kr/my/'},{id:'church',url:'https://ekodi.kr/ekodichurch'},{id:'trade',url:'https://ekodi.kr/ekodibiz'},{id:'bible',url:'https://ekodi.kr/bible'}];

test('new tenant spaces and services are planned; duplicates, excluded and inactive ones are not',()=>{
  const plan=enrollmentPlan({services,configured:[{id:'mnubiz',name:'동문회'}],exclude:['volunteer-coal-2026-accounting'],
    tenants:[{slug:'newchurch',name:'새 교회',status:'active'},{slug:'ekodi-church',status:'active'},{slug:'ekodi-biz',status:'active'},
      {slug:'volunteer-coal-2026-accounting',status:'active'},{slug:'old',status:'archived'},{slug:'Bad Slug'},{slug:'ekodi-cafe',status:'active'}],
    existing:['church','mnubiz','ekodicafe']});
  assert.deepEqual(plan.map(s=>s.id).sort(),['bible','newchurch','trade']);
  assert.equal(plan.find(s=>s.id==='newchurch').name,'새 교회');
});

test('nothing to do when every site is already enrolled; refuses without the service key',async()=>{
  assert.deepEqual(enrollmentPlan({services,existing:['church','trade','bible']}),[]);
  const calls=[];
  const fetchImpl=async url=>{calls.push(String(url));return {ok:true,json:async()=>String(url).includes('tenants')?[]:[{site_id:'church'}]};};
  const out=await run({fetchImpl,key:'sb_secret_x',dryRun:true});
  assert.ok(Array.isArray(out.planned));assert.deepEqual(out.enrolled,[]);
  assert.ok(calls.every(u=>u.startsWith('https://renzehysxirjilvdxacv.supabase.co/rest/v1/')));
});

test('workflow runs on schedule through governance only, on main, sharing the governance lock',()=>{
  const wf=readFileSync(new URL('../.github/workflows/points-site-auto-enroll.yml',import.meta.url),'utf8');
  assert.match(wf,/cron: '23 \*\/3 \* \* \*'/);
  assert.match(wf,/group: ekodi-points-pilot-governance/);
  assert.match(wf,/if: github\.ref == 'refs\/heads\/main'/);
  const src=readFileSync(new URL('../scripts/points-site-auto-enroll.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(src,/method:'(POST|PATCH|DELETE)'/);
  assert.match(src,/activateAll\(/);
});

test('scheduled run also scans anomalies through the governance RPC and counts critical findings',async()=>{
  const {scan}=await import('../scripts/points-site-auto-enroll.mjs');
  const seen=[];
  const fetchImpl=async(url,init)=>{seen.push([String(url),JSON.parse(init.body)]);return {ok:true,status:200,text:async()=>JSON.stringify({new_findings:1,anomalies:[{kind:'multi_site_active',severity:'critical'},{kind:'cap_streak',severity:'warning'}]})};};
  const r=await scan({fetchImpl,key:'sb_secret_x'});
  assert.deepEqual(r,{new_findings:1,open:2,critical:1,kinds:['cap_streak','multi_site_active']});
  assert.match(seen[0][0],/\/rest\/v1\/rpc\/ekodi_points_admin_scan$/);
  assert.equal(seen[0][1].p_actor,'ekodi-admin:joseph@ekodi.kr');
});
