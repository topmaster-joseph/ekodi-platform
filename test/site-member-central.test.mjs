import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCentralPeople,searchCentralPeople,applyCentralLogins,loginSeenAt,createCentralMembers} from '../site-member-central.js';

const T='11111111-1111-4111-8111-111111111111';
const registry=[
  {email:'Hong@naver.test',role:'member',status:'active',note:null,tenant_id:T},
  {email:'lead@gmail.test',role:'tenant_admin',status:'active',note:'김총무 · 사이트 관리자',tenant_id:T},
  {email:'gone@gmail.test',role:'tenant_admin',status:'revoked',note:'이전 · 사이트 관리자',tenant_id:T},
];
const requests=[{email:'hong@naver.test',business_name:'더 에이치 세무회계',applicant_note:'[정회원 신청]\n신청자 성명: 홍길동\n연락처: 01000000000'}];

test('members are found by name, store or e-mail, one row per person',()=>{
  const people=buildCentralPeople(registry,requests);
  assert.equal(people.length,2);
  for(const q of ['홍길','에이치세무','HONG@'])assert.equal(searchCentralPeople(people,q)[0]?.email,'hong@naver.test',q);
  assert.equal(searchCentralPeople(people,'김총무')[0].isAdmin,true);
  assert.deepEqual(searchCentralPeople(people,'  '),[]);
  assert.ok(!JSON.stringify(people).includes('01000000000'),'phone numbers are not carried into the search list');
});

test('only a proven login turns 「로그인 전」 into 활성; stopped accounts stay stopped',()=>{
  const lookup={people:[{identities:[{email:'a@x.test',status:'active',emailVerified:true,lastSeenAt:'2026-12-27T00:00:00Z'},{email:'b@x.test',status:'active',emailVerified:false,lastSeenAt:'2026-12-27T00:00:00Z'}]}]};
  assert.equal(loginSeenAt(lookup,'A@x.test'),'2026-12-27T00:00:00Z');
  assert.equal(loginSeenAt(lookup,'b@x.test'),'');
  const out=applyCentralLogins([{email:'a@x.test',status:'pre_registered'},{email:'c@x.test',status:'pre_registered'},{email:'d@x.test',status:'disabled'}],new Map([['a@x.test','2026'],['d@x.test','2026']]));
  assert.deepEqual(out.map(m=>m.status),['active','pre_registered','disabled']);
});

function server({allowWrite=true}={}){
  const rows=registry.map(r=>({...r,email:r.email.toLowerCase()})),calls=[];
  const fetcher=async(url,o={})=>{
    const u=new URL(url),method=o.method||'GET';calls.push({method,path:u.pathname,auth:o.headers.authorization,body:o.body});
    const reply=(b,status=200)=>new Response(b===null?null:JSON.stringify(b),{status});
    if(u.pathname.endsWith('site_access_requests'))return reply(requests);
    const email=(u.searchParams.get('email')||'').slice(3);
    if(method==='POST'){const b=JSON.parse(o.body);if(!allowWrite)return reply({message:'row-level security'},403);const i=rows.findIndex(r=>r.email===b.email&&r.role===b.role);if(i<0)rows.push(b);else rows[i]=b;return reply(null,201)}
    if(method==='PATCH'){if(allowWrite)rows.filter(r=>r.email===email&&r.role==='tenant_admin').forEach(r=>{r.status='revoked'});return reply(null,204)}
    return reply(email?rows.filter(r=>r.email===email&&r.role==='tenant_admin'):rows);
  };
  return {rows,calls,fetcher};
}

test('registering and revoking an admin is written to, and read back from, the central roster with the user token',async()=>{
  const s=server(),c=createCentralMembers({workspace:'cgma',getToken:async()=>'user-token',fetcher:s.fetcher});
  await c.load();await c.grant('Hong@naver.test','홍길동');
  const row=s.rows.find(r=>r.email==='hong@naver.test'&&r.role==='tenant_admin');
  assert.equal(row.status,'active');assert.equal(row.tenant_id,T);assert.equal(row.site_key,'cgma');
  assert.equal(s.rows.find(r=>r.role==='member').status,'active','membership is kept');
  await c.revoke('hong@naver.test');assert.equal(row.status,'revoked');
  assert.ok(s.calls.every(x=>x.auth==='Bearer user-token'));
});

test('a refused write is reported, never shown as done',async()=>{
  const s=server({allowWrite:false}),c=createCentralMembers({workspace:'cgma',getToken:async()=>'t',fetcher:s.fetcher});
  await c.load();await assert.rejects(c.grant('hong@naver.test'),/row-level/);
  await assert.rejects(c.revoke('lead@gmail.test'),/중앙 명단에 저장되지 않았습니다/);
});

test('other sites have no central roster access from this screen',async()=>{
  const s=server(),c=createCentralMembers({workspace:'ekodimission',getToken:async()=>'t',fetcher:s.fetcher});
  assert.deepEqual(await c.load(),[]);assert.equal(s.calls.length,0);await assert.rejects(c.grant('x@x.test'));
});

test('module is published, holds no service key, and first use is stamped on the site roster',()=>{
  const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
  assert.ok(read('scripts/build.mjs').includes("'site-member-central.js'"));
  assert.ok(read('site-worker.js').includes("'/site-member-central.js'"));
  assert.doesNotMatch(read('site-member-central.js'),/service_role|sb_secret/);
  assert.match(read('workspace-admin-page.js'),/data\.authority\?\.scope==='platform'/);
  assert.match(read('tenant-access-authority.js'),/SET last_verified_at=\?[^`]*last_verified_at IS NULL/);
});
