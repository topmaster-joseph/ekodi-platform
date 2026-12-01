import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateMissionPageSource, missionPageEntries } from '../scripts/validate-ekodimission-shell-contract.mjs';
import { routeMissionAssemblyData } from '../space-worker.js';
import { MISSION_ASSEMBLY_2026 } from '../space/ekodimission-assembly-2026.data.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const env={SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
const TOKEN='Bearer '+'a'.repeat(40);
const call=(init={},fetchImpl)=>routeMissionAssemblyData(new Request('https://ekodi.kr/ekodimission/api/assembly/2026',init),env,{fetchImpl});

test('assembly page is a registered, shell-compliant, noindex page shell',async()=>{
  const [page,worker]=await Promise.all([read('space/ekodimission-assembly-2026.page'),read('space-worker.js')]);
  assert.equal(validateMissionPageSource(page,'assembly 2026'),true);
  assert.match(page,/<meta name="robots" content="noindex,nofollow,noarchive">/);
  assert.ok(page.includes('data-mission-assembly="2026"'));
  assert.ok(page.includes('로그인한 선교회 회원만'));
  assert.ok(!/\sstyle=/.test(page)&&!/<script>(?!<\/script>)/.test(page),'CSP forbids inline script/style');
  assert.ok(missionPageEntries(worker).some(e=>e.publicPath==='/ekodimission/assembly/2026'));
  assert.match(worker,/MISSION_NOINDEX_PATHS=new Set\(\[[^\]]*'\/ekodimission\/assembly\/2026'/);
});

test('member data is never a static asset',async()=>{
  const [worker,ignore,page]=await Promise.all([read('space-worker.js'),read('space/.assetsignore'),read('space/ekodimission-assembly-2026.page')]);
  assert.ok(!worker.includes('assembly-2026.json'),'no static JSON route');
  assert.ok(ignore.split('\n').map(s=>s.trim()).includes('ekodimission-assembly-2026.data.js'),'data module must be excluded from asset upload');
  await assert.rejects(read('space/ekodimission-assembly-2026.json'));
  assert.ok(!page.includes('"settlement"'),'page shell carries no data');
  const {default:worker2}=await import('../space-worker.js');
  const blocked=await worker2.fetch(new Request('https://ekodi.kr/ekodimission-assembly-2026.data.js'),{ASSETS:{fetch:()=>{throw new Error('assets must not be read')}}});
  assert.equal(blocked.status,404);
});

test('assembly API requires a valid EKODI login',async()=>{
  let upstreamCalls=0;
  const never=async()=>{upstreamCalls++;throw new Error('must not be called')};
  let res=await call({},never);
  assert.equal(res.status,401);assert.equal((await res.json()).error,'authentication_required');
  res=await call({headers:{authorization:'Bearer short'}},never);
  assert.equal(res.status,401);
  assert.equal(upstreamCalls,0);
  res=await call({method:'POST',headers:{authorization:TOKEN}},never);
  assert.equal(res.status,405);
  // Rejected or expired session.
  res=await call({headers:{authorization:TOKEN}},async()=>new Response('{}',{status:401}));
  assert.equal(res.status,401);
  assert.equal(JSON.stringify(await res.json()).includes('settlement'),false);
  // Auth upstream down: fail closed, no data.
  res=await call({headers:{authorization:TOKEN}},async()=>new Response('x',{status:500}));
  assert.equal(res.status,503);
  res=await call({headers:{authorization:TOKEN}},async()=>{throw new TypeError('network')});
  assert.equal(res.status,503);
  // 200 without a user id is not a login.
  res=await call({headers:{authorization:TOKEN}},async()=>new Response('{}',{status:200}));
  assert.equal(res.status,401);
});

test('logged-in member receives the assembly with private, noindex caching',async()=>{
  let seen;
  const res=await call({headers:{authorization:TOKEN}},async(url,init)=>{seen={url:String(url),init};return Response.json({id:'user-1'})});
  assert.equal(res.status,200);
  assert.equal(seen.url,'https://auth.example.test/auth/v1/user');
  assert.equal(seen.init.headers.authorization,TOKEN);
  assert.equal(res.headers.get('cache-control'),'private, no-store');
  assert.match(res.headers.get('x-robots-tag'),/noindex/);
  const body=await res.json();
  assert.equal(body.ok,true);
  assert.equal(body.assembly.schema,'ekodimission-assembly/v1');
});

test('assembly data: schedule confirmed, settlement/audit/officers left blank, budget balances',()=>{
  const d=MISSION_ASSEMBLY_2026;
  assert.equal(d.year,2026);
  assert.equal(d.basic.dateConfirmed,true);
  assert.equal(d.basic.date,'2026년 12월 19일(토) 오전 11:00~12:30');
  for(const row of [...d.settlement.income,...d.settlement.expense])assert.equal(row.amount,null,row.item);
  assert.equal(d.settlement.carryIn,null);
  assert.equal(d.audit.auditor,'');assert.equal(d.audit.result,'');
  assert.ok(d.officers.length>=4&&d.officers.every(o=>o.role&&o.name===''));
  const sum=rows=>rows.reduce((t,r)=>t+r.amount,0);
  assert.equal(sum(d.budget.income),sum(d.budget.expense));
  assert.equal(sum(d.budget.income),11000000);
  const raw=JSON.stringify(d);
  assert.doesNotMatch(raw,/01[016789]-?\d{3,4}-?\d{4}/);
  assert.doesNotMatch(raw,/@[a-z0-9.-]+\.[a-z]{2,}/i);
});

test('renderer uses the member API, shows a login prompt and renders blanks',async()=>{
  const js=await read('space/ekodimission-assembly.js');
  assert.ok(js.includes("fetch('/ekodimission/api/assembly/'+year"));
  assert.ok(js.includes("authorization:'Bearer '+token"));
  assert.ok(js.includes('/auth/?site=mission&amp;return_to='));
  assert.ok(js.includes("window.addEventListener('ekodi:mission-auth-changed'"));
  assert.ok(js.includes('assembly-blank')&&!js.includes('확인필요</span>'));
  assert.ok(js.includes('&amp;')&&js.includes('&lt;'),'escapes data');
});
