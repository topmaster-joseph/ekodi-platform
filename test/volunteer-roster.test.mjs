import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {routeVolunteer} from '../volunteer-module.js';

const makeEnv=()=>({
  DATA_ENABLED:'true',SUPABASE_URL:'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY:'test-public-key',
  ASSETS:{fetch:async()=>new Response('ok',{status:200})}
});
const handlers={
 json:(_env,data,status)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}}),
 withHeaders:(_env,response,route)=>{response.headers.set('x-ekodi-route',route);return response}
};
const route=(path,opts)=>routeVolunteer(new Request('https://ekodi.kr'+path,opts),makeEnv(),handlers);
const rosterRoute='/volunteer/api/admin/registrations';
const request=(action='list',opts={})=>({
 method:'POST',
 headers:{'content-type':'application/json','origin':'https://ekodi.kr',...(opts.headers||{})},
 body:JSON.stringify({action,campaign:'2026-coal-delivery'})
});

test('operator page prominently separates applicants and donors without exposing private registrations in initial HTML',async()=>{
 const response=await route('/volunteer/admin');
 assert.equal(response.status,200);
 assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
 const html=await response.text();
 assert.match(html,/연탄봉사 신청·후원 관리/);
 assert.match(html,/봉사 신청자 명단/);
 assert.match(html,/연탄 후원 약정/);
 assert.match(html,/data-volunteer-rows/);
 assert.match(html,/data-pledge-rows/);
 assert.match(html,/data-admin-table hidden/);
 assert.match(html,/data-v-lang="en"/);assert.match(html,/data-v-en="Event budget"/);assert.match(html,/data-v-en="Export settlement CSV"/);
 assert.match(html,/data-admin-tab="budget"/);
 assert.match(html,/data-admin-pane="budget"[^>]* hidden/);
 assert.match(html,/정산 잔액<\/span><\/small><strong data-finance-balance>미확인/);
 assert.match(html,/data-finance-controls hidden/);
 assert.match(html,/행사 전용 공통 회계 원장이 아직 연결되지 않았습니다/);
 assert.match(html,/data-admin-login[^>]+ hidden/);
 const css=await readFile(new URL('../space/volunteer.css',import.meta.url),'utf8');
 assert.match(css,/\[hidden\]\{display:none!important\}/);
 assert.match(css,/\.volunteer-admin-summary/);
});

test('volunteer-only administrator grants are database-isolated from EKODI Mission and other sites',async()=>{
 const sql=await readFile(new URL('../supabase/migrations/20261128143000_volunteer_site_scoped_admin_grants.sql',import.meta.url),'utf8');
 assert.match(sql,/create table if not exists public\.volunteer_site_admin_grants/);
 assert.match(sql,/auth\.uid\(\) is not null/);
 assert.match(sql,/g\.user_id=auth\.uid\(\)/);
 assert.match(sql,/create or replace function public\.volunteer_admin_registration_snapshot/);
 assert.match(sql,/a\.activity_type='volunteer'/);
 assert.match(sql,/p\.activity_id=v_activity\.id/);
 assert.match(sql,/create or replace function public\.volunteer_pledge_admin_confirm/);
 assert.match(sql,/volunteer_is_site_admin\(\)/);
 assert.match(sql,/volunteer_site_admin_audit/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on table public\.volunteer_site_admin_grants from public,anon,authenticated/);
 assert.match(sql,/revoke all on function public\.volunteer_admin_registration_snapshot\(text,text\) from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.volunteer_admin_registration_snapshot\(text,text\) to authenticated,service_role/);
 assert.doesNotMatch(sql,/insert into public\.tenant_members/);
 assert.doesNotMatch(sql,/update public\.site_access_registry/);
 assert.doesNotMatch(sql,/ohwon69@gmail\.com/i);
 const worker=await readFile(new URL('../volunteer-module.js',import.meta.url),'utf8');
 assert.match(worker,/rpc\(env,'volunteer_admin_registration_snapshot'/);
 assert.doesNotMatch(worker,/rpc\(env,'activity_admin_snapshot'/);
 const flow=await readFile(new URL('../.github/workflows/deploy-space.yml',import.meta.url),'utf8');
 assert.match(flow,/VOLUNTEER_ADMIN_MIGRATION: supabase\/migrations\/20261128143000_volunteer_site_scoped_admin_grants\.sql/);
 assert.match(flow,/promote "\$VOLUNTEER_ADMIN_DEV_PROJECT" dev/);
 assert.match(flow,/promote "\$SUPABASE_PROJECT_REF" prod/);
});

test('roster API is tenant operator only: rejects anonymous, forged origin and nonsnapshot actions',async()=>{
 const absent=await route(rosterRoute,request());
 assert.equal(absent.status,401);
 assert.equal((await absent.json()).error,'authentication_required');
 const cross=await route(rosterRoute,request('list',{headers:{origin:'https://untrusted.example'}}));
 assert.equal(cross.status,403);
 const forbiddenAction=await route(rosterRoute,request('confirm',{headers:{authorization:'Bearer ' + 'x'.repeat(35)}}));
 assert.equal(forbiddenAction.status,400);
});

test('roster API invokes volunteer-scoped admin snapshot, not the tenant-wide activity snapshot',async()=>{
 const existing=globalThis.fetch;
 const requests=[];
 globalThis.fetch=async(url,opts)=>{
  requests.push({url,authorization:opts.headers.authorization,body:JSON.parse(opts.body)});
  return new Response(JSON.stringify({
   workspace:{slug:'ekodimission'},
   participants:[{name:'private test fixture',phone:'000-0000-0000',party_size:1,status:'applied'}],
   summary:{total:1}
  }),{status:200,headers:{'content-type':'application/json'}});
 };
 try{
  const response=await route(rosterRoute,request('list',{headers:{authorization:'Bearer '+'f'.repeat(36)}}));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.ok,true);
  assert.equal(data.participants.length,1);
  assert.equal(requests.length,1);
  assert.equal(requests[0].url,'https://example.supabase.co/rest/v1/rpc/volunteer_admin_registration_snapshot');
  assert.equal(requests[0].authorization,'Bearer '+'f'.repeat(36));
  assert.equal(requests[0].body.p_workspace_slug,'ekodimission');
  assert.equal(requests[0].body.p_activity_key,'261205-coal-delivery');
 }finally{globalThis.fetch=existing}
});

test('denied backend operator authorization cannot expose the participant list',async()=>{
 const existing=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({message:'ACTIVITY_ADMIN_FORBIDDEN'}),{status:403,headers:{'content-type':'application/json'}});
 try{
  const response=await route(rosterRoute,request('list',{headers:{authorization:'Bearer '+'z'.repeat(40)}}));
  assert.equal(response.status,403);
  const data=await response.json();
  assert.equal(data.error,'forbidden');
  assert.equal(data.participants,undefined);
 }finally{globalThis.fetch=existing}
});

test('admin script renders applicant and donor counts separately, and hides data until authorization',async()=>{
 const source=await readFile(new URL('../space/volunteer.js',import.meta.url),'utf8');
 const makeElement=()=>({
  textContent:'',hidden:false,children:[],dataset:{},attributes:{},listeners:{},
  append(...children){this.children.push(...children)},
  replaceChildren(...children){this.children=[...children]},
  addEventListener(type,cb){this.listeners[type]=cb},
  setAttribute(k,v){this.attributes[k]=String(v)}
 });
 const nodes={
  '[data-admin-status]':makeElement(),'[data-admin-login]':makeElement(),'[data-admin-table]':makeElement(),
  '[data-volunteer-rows]':makeElement(),'[data-pledge-rows]':makeElement(),
  '[data-volunteer-count]':makeElement(),'[data-people-count]':makeElement(),'[data-pledge-count]':makeElement(),
  '[data-volunteer-subcount]':makeElement(),'[data-pledge-subcount]':makeElement(),
  '[data-admin-refresh]':makeElement(),
  '[data-budget-confirmed]':makeElement(),'[data-budget-pending]':makeElement(),'[data-budget-status]':makeElement()
 };
 const tabs=['applicants','pledges','budget'].map(key=>({...makeElement(),dataset:{adminTab:key}}));
 const panes=['applicants','pledges','budget'].map(key=>({...makeElement(),dataset:{adminPane:key},hidden:key!=='applicants'}));
 const admin={querySelector:s=>nodes[s],querySelectorAll:s=>s==='[data-admin-tab]'?tabs:s==='[data-admin-pane]'?panes:[]};
 const element=tag=>({...makeElement(),tagName:tag,colSpan:0});
 const requests=[];
 for(const lang of ['ko','en']){
 requests.length=0;
 const mock={
  location:{href:'https://ekodi.kr/volunteer/admin?lang='+lang},
  window:{addEventListener(){},EKODIMissionAuth:{getToken:()=> 'test-admin-token-'+ 'x'.repeat(36)}},
  document:{
   documentElement:{lang:'ko'},querySelectorAll(){return []},
   querySelector(sel){return sel==='[data-volunteer-admin]'?admin:null},
   createElement:element
  },
  Intl,Number,String,Date,JSON,Map,Promise,URL,
  sessionStorage:{getItem(){return null}},localStorage:{getItem(){return null}},
  fetch:async(path,opts)=>{
   requests.push({path,opts});
   return {
    ok:true,json:async()=>String(path).endsWith('registrations')
     ?{ok:true,participants:[
       {name:'Test Person A',phone:'010-1111-2222',party_size:1,status:'applied',submitted_at:'2026-11-26T00:12:00Z'},
       {name:'Test Person B',phone:'010-3333-4444',party_size:1,status:'applied',submitted_at:'2026-11-25T23:46:00Z'}
      ]}
     :{ok:true,pledges:[{id:'p1',status:'confirmed',amount_krw:13000,confirmed_at:'2026-11-30T01:00:00Z'},{id:'p2',status:'pending',amount_krw:26000},{id:'p3',status:'cancelled',amount_krw:39000}]}
   };
  }
 };
 vm.runInNewContext(source,mock,{filename:'volunteer.js'});
 for(let i=0;i<25;i++)await Promise.resolve();
 assert.equal(requests.length,2);
 assert.equal(nodes['[data-volunteer-count]'].textContent,'2');
 assert.equal(nodes['[data-people-count]'].textContent,'2');
 assert.equal(nodes['[data-pledge-count]'].textContent,'3');
 assert.equal(nodes['[data-budget-confirmed]'].textContent,lang==='en'?'13,000 KRW':'13,000원');
 assert.equal(nodes['[data-budget-pending]'].textContent,lang==='en'?'26,000 KRW':'26,000원');
 tabs[2].listeners.click();
 assert.deepEqual(panes.map(p=>p.hidden),[true,true,false]);
 assert.equal(tabs[2].attributes['aria-selected'],'true');
 tabs[0].listeners.click();
 assert.deepEqual(panes.map(p=>p.hidden),[false,true,true]);
 assert.equal(nodes['[data-volunteer-rows]'].children.length,2);
 assert.equal(nodes['[data-pledge-rows]'].children.length,3);
 assert.equal(nodes['[data-admin-table]'].hidden,false);
 assert.equal(nodes['[data-admin-login]'].hidden,true);
 assert.match(nodes['[data-admin-status]'].textContent,lang==='en'?/Volunteer applications: 2 records · Donation pledges: 3 records/:/봉사 신청자 2건 · 후원 약정 3건/);
 assert.equal(mock.document.documentElement.lang,lang);
 }
});

test('finance endpoint rejects anonymous and cross-origin requests',async()=>{
 const path='/volunteer/api/admin/finance';assert.equal((await route(path,request())).status,401);
 assert.equal((await route(path,request('list',{headers:{origin:'https://untrusted.example'}}))).status,403);
});

test('finance RPC forwards only the canonical campaign and rejects backend authorization failures',async()=>{
 const previous=globalThis.fetch;const calls=[];
 globalThis.fetch=async(url,opts)=>{calls.push({url,body:JSON.parse(opts.body)});return new Response(JSON.stringify({message:'VOLUNTEER_FINANCE_FORBIDDEN'}),{status:403});};
 try{
  const path='/volunteer/api/admin/finance';
  const response=await route(path,{method:'POST',headers:{origin:'https://ekodi.kr',authorization:'Bearer '+'x'.repeat(35),'content-type':'application/json'},body:JSON.stringify({action:'list',campaign:'2026-coal-delivery',workspace:'another-tenant'})});
  assert.equal(response.status,403);assert.equal((await response.json()).entries,undefined);
  assert.equal(calls.length,1);assert.match(calls[0].url,/volunteer_finance_command$/);
  assert.deepEqual(calls[0].body,{p_workspace_slug:'ekodimission',p_activity_key:'261205-coal-delivery',p_action:'list',p_payload:{}});
 }finally{globalThis.fetch=previous;}
});
test('production manifest asserts deployed budget controls rather than only the old roster',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../deploy/manifests/space.worker.json',import.meta.url),'utf8'));const probes=[];
 JSON.stringify(manifest,(k,v)=>{if(v&&v.url==='https://ekodi.kr/volunteer/admin'&&Array.isArray(v.expect))probes.push(v);return v;});
 assert.ok(probes.length);
 for(const p of probes)for(const marker of ['data-admin-tab="budget"','data-finance-controls hidden','data-finance-form','data-finance-plan','data-finance-export'])assert.ok(p.expect.includes(marker),marker);
});
