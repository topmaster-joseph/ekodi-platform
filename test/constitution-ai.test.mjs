import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ARTICLES, CHECKS, GUIDE_VERSION, PILLARS, PREAMBLE, constitutionSites } from '../constitution-ai-catalog.js';
import { evaluateSite, legacyHosts, summarize } from '../constitution-ai-checks.mjs';
import { buildSnapshot, buildTasks, inspectSite } from '../scripts/constitution-ai-inspection.mjs';
import { CONSTITUTION_JS, constitutionHtml, isConstitutionPath, readConstitutionSnapshot, routeConstitution } from '../constitution-route.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';
import { ROOT_PATH_SITE_IDS } from '../traffic-intelligence.js';
// 옛 주소는 글자로 적지 않고 조립한다(하위도메인 금지 검사와 같은 원칙).
const old=l=>[l,'ekodi','kr'].join('.');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const good={status:200,finalUrl:'https://ekodi.kr/x',headers:{'x-content-type-options':'nosniff','content-security-policy':"frame-ancestors 'none'"},html:'<a href="/auth/?site=x&amp;return_to=https%3A%2F%2Fekodi.kr%2Fx">로그인</a>',cleanProbe:true};
const req=(p,m='GET')=>new Request('https://ekodi.kr'+p,{method:m});

test('풀이는 실제 원문 조항만 가리키고, 점검 항목과 조항이 서로 맞는다',()=>{
  const heads=read('CONSTITUTION.md').split('\n').filter(l=>l.startsWith('## ')).map(l=>l.match(/^## ([0-9A-Z-]+)\. /)?.[1]);
  for(const a of ARTICLES)for(const s of a.source.split(' · '))assert.ok(heads.includes(s),`${a.id}: §${s}`);
  for(const [k,c] of Object.entries(CHECKS))assert.ok(ARTICLES.find(a=>a.id===c.article)?.checks.includes(k),k);
  for(const a of ARTICLES)assert.equal(a.guard==='auto',a.checks.length>0,a.id);
  assert.deepEqual(PILLARS.map(p=>p.name),['에클레시아','코이노니아','디아스포라','희년']);
});
test('전문은 원문과 글자까지 같고, 네 기둥을 모두 담는다',()=>{
  const text=read('CONSTITUTION.md').split('## Preamble')[1].split('\n## ')[0];
  assert.deepEqual(text.trim().split('\n\n').slice(1),[...PREAMBLE]);
  for(const p of PILLARS)assert.ok(PREAMBLE.join('').includes(p.name),p.name);
  const c=JSON.parse(read('governance/constitution/constitution.json'));assert.equal(c.version,GUIDE_VERSION);assert.equal(c.preamble.grantsAuthority,false);
  assert.ok(constitutionHtml(null).includes(PREAMBLE[4]));
});
test('사이트 목록: 주소 중복 없음, 비공개로 돌린 매장 제외',()=>{
  const s=constitutionSites(),paths=s.map(x=>x.path);assert.equal(new Set(paths).size,paths.length);assert.equal(new Set(s.map(x=>x.id)).size,s.length);
  for(const p of ['/ekodichurch','/ekodimission','/cgma','/constitution'])assert.ok(paths.includes(p),p);
  for(const p of ['/jadam','/yogurt','/my','/mail'])assert.ok(!paths.includes(p),p);
});
test('정상 화면은 모두 지킴',()=>assert.ok(Object.values(evaluateSite(good)).every(c=>c.status==='pass')));
test('위반을 찾아낸다',()=>{
  const c=evaluateSite({...good,headers:{},html:`<script src="https://accounts.google.com/gsi/client"></script><a href="https://${old('auth')}/">x</a>`});
  for(const k of ['one_address','login_choice','browser_guard'])assert.equal(c[k].status,'fix',k);
  assert.equal(evaluateSite({...good,finalUrl:'https://ekodi.kr/auth/?site=x'}).guest_open.status,'fix');
  assert.equal(evaluateSite({...good,status:403}).guest_open.status,'fix');
  const leak='sk_live_'+'a'.repeat(24),s=evaluateSite({...good,html:good.html+leak}).no_secret;assert.equal(s.status,'fix');assert.ok(!s.note.includes(leak));
  assert.deepEqual(legacyHosts(`<p>https://${old('old')} 안내 글</p><img src="//${old('img')}/a"><a href="https://${old('www')}/">x</a>`),[old('img')]);
});
test('재지 못한 것은 지킴도 위반도 아니다',()=>{
  for(const input of [{},{...good,status:503},{...good,status:0,html:''}])assert.ok(Object.values(evaluateSite(input)).every(c=>c.status==='unknown'));
  assert.equal(evaluateSite({...good,html:'<p>x</p>'}).login_return.status,'unknown');
  assert.equal(evaluateSite({...good,cleanProbe:null}).clean_url.status,'unknown');
});
test('네트워크 장애는 재시도 뒤 확인 필요로 남는다',async()=>{
  let n=0;const r=await inspectSite({id:'x',name:'x',path:'/x'},{fetcher:async()=>{n++;throw new Error('down')},pause:async()=>{}});
  assert.equal(n,3);assert.equal(r.checks.guest_open.status,'unknown');
});
const fake=async(url,o)=>{assert.equal(o.method,undefined);if(o.redirect==='manual')return new Response(null,{status:308,headers:{location:url.split('?')[0]}});const res=new Response(url.endsWith('/bad')?`<a href="https://${old('auth')}/">x</a>`:good.html,{headers:good.headers});Object.defineProperty(res,'url',{value:url});return res};
const sites=[{id:'ok',name:'좋은곳',path:'/ok'},{id:'bad',name:'고칠곳',path:'/bad'}];
test('점검 → 수리작업 등록·종료',async()=>{
  const s=await buildSnapshot({sites,fetcher:fake,pause:async()=>{}});assert.equal(s.summary.sitesWithFix,1);assert.deepEqual(s.summary,summarize(s.sites));
  s.guideCurrent=true;let t=buildTasks(s);assert.equal(t.file.length,1);assert.match(t.file[0].title,/·bad\]/);assert.match(t.file[0].body,new RegExp(old('auth').replaceAll('.','\\.')));assert.ok(t.close.some(x=>x.includes('·ok]')));
  s.guideCurrent=false;t=buildTasks(s);assert.ok(t.file.some(x=>x.title.includes('쉬운헌법')),'원문이 바뀌면 풀이 갱신 작업');
  s.sites[0].httpStatus=503;assert.ok(!buildTasks(s).close.some(x=>x.includes('·ok]')),'읽지 못한 사이트의 작업은 닫지 않음');
});
test('화면: 점검 전에는 지켜진다고 하지 않고, 결과가 오면 보여 준다',async()=>{
  const empty=await (await routeConstitution(req('/constitution'),{})).text();assert.match(empty,/첫 점검 결과를 기다리고/);assert.doesNotMatch(empty,/class="cs-site"/);
  const s=await buildSnapshot({sites,fetcher:fake,pause:async()=>{}});const env={TREND_SNAPSHOTS:{get:async()=>({json:async()=>s})}};
  const html=await (await routeConstitution(req('/constitution'),env)).text();assert.match(html,/data-site-name="고칠곳" data-state="fix"/);assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)/);
  assert.match(constitutionHtml(s,Date.now()+4*86400000),/사흘 넘게/);
  s.sites[0].name='<img onerror=1>';assert.doesNotMatch(constitutionHtml(s),/<img/);
  assert.equal(await readConstitutionSnapshot({TREND_SNAPSHOTS:{get:async()=>{throw new Error('r2')}}}),null);
  assert.equal(await readConstitutionSnapshot({TREND_SNAPSHOTS:{get:async()=>({json:async()=>({schema:'x'})})}}),null);
});
test('주소·권한 경계',async()=>{
  assert.equal(isConstitutionPath('/constitutions'),false);assert.equal(await routeConstitution(req('/other'),{}),null);
  assert.equal((await routeConstitution(req('/constitution','POST'),{})).status,405);assert.equal((await routeConstitution(req('/constitution/zzz'),{})).status,302);
  assert.equal(await (await routeConstitution(req('/constitution','HEAD'),{})).text(),'');
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('constitution'));assert.equal(ROOT_PATH_SITE_IDS.constitution,'constitution');
  assert.match(read('platform-router-entry-worker.js'),/isConstitutionPath\(url\.pathname\)/);
  new vm.Script(CONSTITUTION_JS);assert.doesNotMatch(CONSTITUTION_JS,/innerHTML|fetch\(|localStorage|sendBeacon/);
  const wf=read('.github/workflows/ekodi-constitution-ai.yml');assert.match(wf,/contents: read/);assert.doesNotMatch(wf,/contents: write|pull-requests: write|wrangler@\S+ deploy/);
});
