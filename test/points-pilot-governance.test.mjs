import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PILOT,PROPOSER,APPROVER,activate} from '../scripts/points-pilot-governance.mjs';

test('pilot stays inside the low-trust active-rule ceilings',()=>{
  const r=PILOT.rule.proposed;
  assert.ok(r.points<=5&&r.daily_cap<=50&&r.daily_events<=10);
  assert.equal(PILOT.rule.target.site_id,'church');assert.equal(PILOT.site.target.site_id,'church');
  assert.match(PROPOSER,/^ekodi-admin:[^@]+@[^@]+$/);assert.match(APPROVER,/^ekodi-admin:[^@]+@[^@]+$/);
  assert.notEqual(PROPOSER,APPROVER);
});

test('activation proposes then approves via RPC only and requires applied',async()=>{
  const calls=[];let n=0;
  const fetchImpl=async(url,init)=>{const body=JSON.parse(init.body);calls.push([url.split('/rpc/')[1],body]);
    const name=url.split('/rpc/')[1];
    const res=name==='ekodi_points_admin_propose'?{request_id:`r${++n}`,status:'pending'}:{request_id:body.p_request_id,status:'applied'};
    return {ok:true,status:200,text:async()=>JSON.stringify(res)};};
  const out=await activate({fetchImpl,key:'sb_secret_x',reason:'test reason long enough'});
  assert.deepEqual(out.map(o=>o.status),['applied','applied']);
  assert.deepEqual(calls.map(c=>c[0]),['ekodi_points_admin_propose','ekodi_points_admin_decide','ekodi_points_admin_propose','ekodi_points_admin_decide']);
  assert.equal(calls[0][1].p_actor,PROPOSER);assert.equal(calls[1][1].p_actor,APPROVER);
  await assert.rejects(activate({fetchImpl,key:'',reason:'x'}),/POINTS_PRODUCTION_SERVICE_KEY_REQUIRED/);
  const stale=async(url,init)=>({ok:true,status:200,text:async()=>JSON.stringify(url.includes('propose')?{request_id:'r',status:'pending'}:{request_id:'r',status:'stale'})});
  await assert.rejects(activate({fetchImpl:stale,key:'sb_secret_x',reason:'x'}),/NOT_APPLIED_STALE/);
});

test('workflow is manual and owner-instructed',()=>{
  const wf=readFileSync(new URL('../.github/workflows/points-pilot-governance.yml',import.meta.url),'utf8');
  assert.match(wf,/^on:\n  workflow_dispatch:/m);
  assert.ok(wf.includes("OWNER_INSTRUCTED_PILOT_CHURCH) node scripts/points-pilot-governance.mjs ;;"));
  assert.ok(wf.includes("OWNER_INSTRUCTED_ALL_SITES) node scripts/points-pilot-governance.mjs all ;;"));
});

test('all-sites activation covers every manifest site except my/space with bounded per-site rules',async()=>{
  const {allSites,siteSteps,activateAll}=await import('../scripts/points-pilot-governance.mjs');
  const {EKODI_SERVICE_MANIFEST}=await import('../ekodi-service-manifest.js');
  const sites=allSites(EKODI_SERVICE_MANIFEST.services);
  assert.equal(sites.length,35);
  assert.ok(!sites.some(s=>s.id==='my'||s.id==='space'));
  const r=siteSteps({id:'bible',name:'에코디 말씀대화'}).rule.proposed;
  assert.ok(r.points<=5&&r.daily_cap<=50&&r.daily_events<=10&&r.min_active_seconds>=60);
  const keys=[];let n=0;
  const fetchImpl=async(url,init)=>{const b=JSON.parse(init.body);if(b.p_request_key)keys.push(b.p_request_key);
    const res=url.includes('propose')?{request_id:`r${++n}`,status:'pending'}:{request_id:b.p_request_id,status:'applied'};
    return {ok:true,status:200,text:async()=>JSON.stringify(res)};};
  const out=await activateAll({fetchImpl,key:'sb_secret_x',reason:'test reason long enough',sites:sites.slice(0,2)});
  assert.equal(out.length,2);
  assert.deepEqual(keys,[`all-sites-${sites[0].id}-site-20261208`,`all-sites-${sites[0].id}-rule-20261208`,`all-sites-${sites[1].id}-site-20261208`,`all-sites-${sites[1].id}-rule-20261208`]);
});
