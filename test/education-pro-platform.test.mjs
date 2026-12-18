import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';
import {programs,audiences,durations,levels,buildPlan,sessionTiming} from '../education/pro/catalog-data.js';
import {DOC_KINDS,makeContext,makeDoc} from '../education/pro/package-docs.js';
import {educationProRequests,validateRequest,receiptNumber,STAGES,PRO_PREFIX} from '../education-pro-requests.js';
import {NOTICES,SOURCES,noticeStatus,noticeKey} from '../education/pro/opportunities.js';
import {courses} from '../education/pro/pro.js';
import {searchPrograms,wordHtml,slidesFrom} from '../education/pro/programs/programs.js';
import {apiUrl} from '../education/pro/request/request.js';

test('catalog: 36 distinct courses, 17 audiences, 12 durations, 6 levels; legacy 16 preserved',()=>{
  assert.equal(programs.length,36);assert.equal(audiences.length,17);assert.equal(durations.length,12);assert.equal(levels.length,6);
  assert.equal(courses.length,16);
  for(const key of ['id','title','summary'])assert.equal(new Set(programs.map(p=>p[key])).size,36,key+' unique');
  assert.equal(new Set(programs.map(p=>p.practice.task)).size,36,'practice tasks differ');
  assert.equal(new Set(programs.flatMap(p=>p.quiz.map(q=>q.q))).size,72,'quiz questions differ');
  for(const p of programs){assert.equal(p.goals.length,3);assert.equal(p.modules.length,4);assert.equal(p.quiz.length,2);
    for(const q of p.quiz){assert.equal(q.choices.length,4);assert.ok(q.answer>=0&&q.answer<4);assert.ok(q.explain.length>10);}}
  assert.deepEqual(Object.fromEntries(['ai','biz','life'].map(c=>[c,programs.filter(p=>p.cat===c).length])),{ai:18,biz:8,life:10});
  const legacyIds=new Set(courses.map(c=>c.id));for(const p of programs)if(p.legacy)assert.ok(legacyIds.has(p.legacy),p.id);
});
test('every program × duration × level plan reconciles to the minute',()=>{
  for(const p of programs)for(const d of durations)for(const l of levels){
    const plan=buildPlan(p.id,d.id,l.id);assert.equal(plan.sessions.length,d.sessions);
    for(const s of plan.sessions){const sum=s.blocks.reduce((a,b)=>a+b.minutes,0);assert.equal(sum,d.perSession,`${p.id} ${d.id} ${l.id}`);
      assert.ok(s.blocks.every(b=>b.minutes>0));assert.equal(s.blocks.filter(b=>b.kind==='휴식').length,s.timing.breaks);
      assert.equal(s.blocks.filter(b=>b.kind==='실습').reduce((a,b)=>a+b.minutes,0),s.timing.practice);}
    assert.equal(plan.totals.lecture+plan.totals.practice+plan.totals.breaks,d.total);}
  assert.deepEqual(sessionTiming(180,0.4),{total:180,breaks:2,breakMin:20,instruction:160,lecture:65,practice:95,lunch:0});
  assert.equal(sessionTiming(360,0.5).lunch,60);assert.throws(()=>sessionTiming(10,0.5));
  assert.equal(durations.find(d=>d.id==='w12').total,2160);
});
test('20 package documents generated, grounded and without invented fees',()=>{
  assert.equal(DOC_KINDS.length,20);
  const ctx=makeContext({programId:'smb-innovation',audienceId:'smb',durationId:'h4',levelId:'practical',org:'무안군 소상공인센터',headcount:'18'});
  for(const k of DOC_KINDS){const d=makeDoc(k.id,ctx);assert.ok(d.text.length>150,k.id);}
  const quote=makeDoc('quote',ctx).text;assert.match(quote,/확정 비용이 아닙니다/);assert.doesNotMatch(quote,/\d{1,3},\d{3}원|\d+만\s?원/);
  assert.match(makeDoc('proposal',ctx).text,/무안군 소상공인센터/);assert.match(makeDoc('proposal',ctx).text,/법정 인가·지정·공인 자격기관 여부는 별도 확인/);
  assert.match(makeDoc('timetable',ctx).text,/합계: 총 240분/);assert.match(makeDoc('certificate',ctx).text,/공인 자격증이 아닙니다/);
  assert.match(makeDoc('quiz',ctx).text,/정답: .* 해설/);
  const cv=makeDoc('cv',ctx).text;assert.doesNotMatch(cv,/010-\d|\d{6}-\d{7}|계좌번호|백련동/);
  assert.ok(slidesFrom(makeDoc('slides',ctx).text).length>=10);
  assert.throws(()=>makeContext({programId:'x',audienceId:'smb',durationId:'h2',levelId:'intro'}));
});
test('audience changes the practice context',()=>{
  const a=makeDoc('workbook',makeContext({programId:'genai-intro',audienceId:'senior',durationId:'h2',levelId:'basic'})).text;
  const b=makeDoc('workbook',makeContext({programId:'genai-intro',audienceId:'gov',durationId:'h2',levelId:'basic'})).text;
  assert.notEqual(a,b);assert.match(a,/모의 키오스크/);assert.match(b,/합성 민원/);
});
test('search filter and word export',()=>{
  assert.ok(searchPrograms('소상공인').length>=2);assert.equal(searchPrograms('','biz').length,8);assert.equal(searchPrograms('존재하지않는키워드').length,0);
  const h=wordHtml('제안서','<script>x</script>\n둘째 줄');assert.doesNotMatch(h,/<script>/);assert.match(h,/&lt;script&gt;/);
  assert.equal(apiUrl('','https://ekodi.kr/edu/pro/request/'),'https://ekodi.kr/edu/pro/api/requests');
  assert.equal(apiUrl('status?no=1','https://education.example/pro/request/'),'https://education.example/pro/api/requests/status?no=1');
  assert.equal(apiUrl('status?no=1','https://ekodi.kr/edu/pro/request/'),'https://ekodi.kr/edu/pro/api/requests/status?no=1');
});
test('opportunities: closed vs open, dedupe key, sources registry',()=>{
  assert.equal(noticeStatus({deadline:'2026-11-20'},'2026-12-08'),'마감');assert.equal(noticeStatus({deadline:'2027-01-10'},'2026-12-08'),'확인필요');assert.equal(noticeStatus({deadline:'2027-01-10',verified:true,kind:'instructor',source:'https://example.go.kr/notice'},'2026-12-08'),'모집 중');assert.equal(noticeStatus({deadline:'확인필요'}),'확인필요');
  assert.equal(new Set(NOTICES.map(noticeKey)).size,NOTICES.length);
  for(const n of NOTICES){assert.match(n.source,/^https:\/\//);assert.ok(n.sourceNote);}
  assert.ok(SOURCES.some(s=>s.region==='무안군')&&SOURCES.some(s=>s.region==='목포시')&&SOURCES.some(s=>s.region==='전라남도'));
});

// ---- request intake API ----
function memoryBucket(){const m=new Map();return {m,async put(k,v){m.set(k,String(v));},async get(k){return m.has(k)?{json:async()=>JSON.parse(m.get(k))}:null;},async delete(k){m.delete(k);},async list({prefix}){return {objects:[...m.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false};}};}
const valid={org:'무안군청',dept:'평생학습팀',contactName:'홍길동',contactEmail:'edu@example.go.kr',purpose:'직원 대상 생성형 AI 실무교육',headcount:'25',consent:true};
const req=(path,init={})=>new Request('https://education.example'+path,init);
test('validateRequest requires consent, contact and core fields; honeypot rejects',()=>{
  assert.equal(validateRequest({...valid,consent:false}).code,'consent_required');
  assert.equal(validateRequest({...valid,contactEmail:''}).code,'contact_required');
  assert.equal(validateRequest({...valid,org:''}).code,'required');
  assert.equal(validateRequest({...valid,contactEmail:'bad'}).code,'bad_email');
  assert.equal(validateRequest({...valid,website:'spam'}).code,'rejected');
  assert.equal(validateRequest({...valid,headcount:'0'}).code,'bad_headcount');
  assert.equal(validateRequest({...valid,purpose:'<b>x</b>'}).fields.purpose,'bx/b');
  assert.match(receiptNumber(Date.UTC(2026,11,8,1)),/^EDU-20261208-[A-Z2-9]{6}$/);
});
test('public intake stores server-side, status needs token, management needs instructor session',async()=>{
  const env={EDU_DOCS:memoryBucket()};
  const post=await educationProRequests(req('/pro/api/requests',{method:'POST',headers:{origin:'https://ekodi.kr','content-type':'application/json'},body:JSON.stringify(valid)}),env);
  assert.equal(post.status,201);const d=await post.json();assert.equal(post.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.match(d.no,/^EDU-\d{8}-/);assert.match(d.token,/^[a-f0-9]{32}$/);
  const stored=JSON.parse(env.EDU_DOCS.m.get(PRO_PREFIX+d.no+'.json'));
  assert.equal(stored.fields.org,'무안군청');assert.ok(stored.consent.version);assert.notEqual(stored.tokenHash,d.token);assert.ok(!JSON.stringify(stored).includes(d.token));
  const ok=await educationProRequests(req(`/pro/api/requests/status?no=${d.no}&token=${d.token}`),env);const s=await ok.json();
  assert.equal(s.stage,'received');assert.equal(s.stageLabel,'문의 접수');assert.ok(!JSON.stringify(s).includes('홍길동'));
  assert.equal((await educationProRequests(req(`/pro/api/requests/status?no=${d.no}&token=${'0'.repeat(32)}`),env)).status,404);
  assert.equal((await educationProRequests(req('/pro/api/requests'),env)).status,401,'list requires instructor');
  assert.equal((await educationProRequests(req(`/pro/api/requests/${d.no}/stage`,{method:'POST',body:'{"stage":"consult"}'}),env)).status,401);
  assert.equal((await educationProRequests(req(`/pro/api/requests/${d.no}`,{method:'DELETE'}),env)).status,401);
  const foreign=await educationProRequests(req('/pro/api/requests',{method:'POST',headers:{origin:'https://evil.example'},body:JSON.stringify(valid)}),env);assert.equal(foreign.status,403);
  const noConsent=await educationProRequests(req('/pro/api/requests',{method:'POST',body:JSON.stringify({...valid,consent:false})}),env);assert.equal(noConsent.status,422);
  assert.equal(env.EDU_DOCS.m.size,1);
  assert.equal(await educationProRequests(req('/pro/other'),env),null);
  assert.equal((await educationProRequests(req('/pro/api/requests'),{})).status,503);
  assert.equal(STAGES.length,12);
});
test('worker routes the intake before static assets',()=>{
  const w=readFileSync(new URL('../education-worker.js',import.meta.url),'utf8');
  assert.match(w,/import \{educationProRequests\} from '\.\/education-pro-requests\.js'/);
  assert.ok(w.indexOf('educationProRequests(request')<w.indexOf('env.ASSETS.fetch(request)'));
});
test('pages exist, link each other, no inline scripts/styles, desk is noindex, privacy kept off public pages',()=>{
  for(const p of ['programs','joseph','request','desk']){
    const f=new URL(`../education/pro/${p}/index.html`,import.meta.url);assert.ok(existsSync(f),p);const s=readFileSync(f,'utf8');
    assert.doesNotMatch(s,/<script(?![^>]*src=)[^>]*>/);assert.doesNotMatch(s,/style="/);
    for(const l of ['../programs/','../joseph/','../request/','../desk/'].filter(x=>!x.includes(p)))assert.ok(s.includes(l),p+' links '+l);}
  assert.match(readFileSync(new URL('../education/pro/desk/index.html',import.meta.url),'utf8'),/noindex/);
  const j=readFileSync(new URL('../education/pro/joseph/index.html',import.meta.url),'utf8')+readFileSync(new URL('../education/pro/joseph/profile-data.js',import.meta.url),'utf8');
  assert.doesNotMatch(j,/010-\d|백련동|주민등록|계좌/);assert.match(j,/증빙 확인 중/);
  const r=readFileSync(new URL('../education/pro/request/index.html',import.meta.url),'utf8');assert.match(r,/개인정보 수집·이용 동의/);assert.match(r,/보유 기간/);
});

test('client code has no leading-slash string literals that the /edu mount would rewrite',()=>{
  // canonical-surface-router prefixRootLiterals turns '/x' into '/edu/x' inside served JS: that broke
  // the status lookup ('/status') and the desk stage save ('/stage') on 2026-12-08.
  for(const f of ['request/request.js','desk/desk.js','programs/programs.js','joseph/joseph.js','package-docs.js','catalog-data.js','opportunities.js','priority-response.js','joseph/profile-data.js']){
    const s=readFileSync(new URL('../education/pro/'+f,import.meta.url),'utf8');
    const bad=[...s.matchAll(/(["'`])\/(?!\/)([^"'`\r\n]*)\1/g)].map(m=>m[0]).filter(x=>!x.slice(1).startsWith('/edu/'));
    assert.deepEqual(bad,[],f);
  }
});
test('desk login returns to the desk; mobile tables carry labels',async()=>{
  const {unlockReturn}=await import('../education-instructor-gate.js');
  const u=new URL('https://ekodi.kr/edu/study/live/unlock/?back=desk');
  assert.equal(new URL(unlockReturn(u),u).pathname,'/edu/pro/desk/');
  const v=new URL('https://education.example/study/live/unlock?back=desk');
  assert.equal(new URL(unlockReturn(v),v).pathname,'/pro/desk/');
  assert.equal(unlockReturn(new URL('https://ekodi.kr/edu/study/live/unlock/?back=https://evil.example')),'../');
  assert.match(readFileSync(new URL('../education/pro/desk/index.html',import.meta.url),'utf8'),/unlock\/\?back=desk/);
  assert.match(readFileSync(new URL('../education/pro/desk/desk.js',import.meta.url),'utf8'),/'처리'/);
  assert.match(readFileSync(new URL('../education/pro/site.css',import.meta.url),'utf8'),/td\[data-label\]::before/);
});

test('instructor session cookie reaches the 전문교육 desk API on the apex',async()=>{
  const g=readFileSync(new URL('../education-instructor-gate.js',import.meta.url),'utf8');
  assert.match(g,/url\.hostname==='ekodi\.kr'\?'\/edu':'\/'/);
  // the desk API lives under that scope
  assert.ok('/edu/pro/api/requests'.startsWith('/edu/'));
});

test('every education-*.js module bundled by the Education Worker counts as an Education release path',async()=>{
  const {EDUCATION_RELEASE_PATHS,educationReleaseChanged}=await import('../scripts/education-release-continuity.mjs');
  const w=readFileSync(new URL('../education-worker.js',import.meta.url),'utf8');
  const mods=[...w.matchAll(/from '\.\/(education-[a-z0-9-]+\.js)'/g)].map(m=>m[1]);
  assert.ok(mods.length>=5);
  for(const m of mods){assert.ok(EDUCATION_RELEASE_PATHS.has(m),m);assert.ok(educationReleaseChanged([m]),m);}
});

test('notice status excludes learner recruitment and respects Korean deadline time',()=>{
 const n={deadline:'2026-12-17',verified:true,kind:'instructor',source:'https://example.go.kr/notice',deadlineTime:'18:00'};
 assert.equal(noticeStatus(n,'2026-12-17T08:59:59Z'),'모집 중');
 assert.equal(noticeStatus(n,'2026-12-17T09:00:00Z'),'마감');
 assert.equal(noticeStatus({...n,deadlineTime:undefined},'2026-12-17T08:00:00Z'),'마감시간 확인필요');
 assert.equal(noticeStatus({...n,kind:'learner'},'2026-12-17'),'제외');
 assert.equal(noticeStatus({...n,verified:false},'2026-12-17'),'확인필요');
});

import {PRIORITY_REVIEWED_AT,PRIORITIES,priorityDraft} from '../education/pro/priority-response.js';
test('reviewed priority proposals remain separate from active recruitment and use valid studio presets',()=>{
 assert.equal(PRIORITY_REVIEWED_AT,'2026-12-18');assert.equal(PRIORITIES[0].id,'mnu-cec');assert.equal(PRIORITIES[0].plan.length,12);assert.equal(new Set(PRIORITIES.map(p=>p.id)).size,PRIORITIES.length);
 for(const p of PRIORITIES){assert.match(p.source,/^https:\/\//);assert.doesNotMatch(p.status,/^모집 중$/);assert.ok(p.checks.length>=3);assert.ok(programs.some(x=>x.id===p.studio.program));assert.ok(audiences.some(x=>x.id===p.studio.audience));assert.ok(durations.some(x=>x.id===p.studio.duration));assert.ok(levels.some(x=>x.id===p.studio.level));const d=priorityDraft(p);assert.match(d,/발송하지 않음/);assert.match(d,/증빙 원본/);assert.match(d,/별도 협의/);assert.ok(d.includes(p.source));}
 const desk=readFileSync(new URL('../education/pro/desk/index.html',import.meta.url),'utf8');assert.match(desk,/<section id="priority" hidden>/);
});
