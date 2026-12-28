import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  applyChangesToChrome,
  buildSiteAiPrompt,
  centralScreenInstruction,
  chromeToken,
  editableSnapshot,
  extractSiteAiJson,
  handleSiteAiDesk,
  readSiteAiDeskOverview,
  setSiteAiSitePolicy,
  validateSiteAiChanges,
} from '../site-ai-desk.js';
import { injectSiteAiDesk, siteAiDeskAsset, siteAiDeskSubjectFor } from '../site-ai-desk-ui.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind:(...next) => stmt(sql, next),
    first:async () => db.prepare(sql).get(...args) ?? null,
    all:async () => ({ results:db.prepare(sql).all(...args) }),
    run:async () => { const r = db.prepare(sql).run(...args); return { meta:{ changes:Number(r.changes) } }; },
  });
  return { raw:db, prepare:sql => stmt(sql), batch:async list => { for (const s of list) await s.run(); return []; } };
}

const baseChrome = () => ({
  version:3, updatedAt:'2026-11-30T00:00:00.000Z', siteName:'에코디교회', subjectKey:'ekodi-church',
  header:{ siteName:'에코디교회', tagline:'함께 걷는 교회', homeLabel:'홈', homeUrl:'https://ekodi.kr/ekodichurch', accountingNotice:true },
  footer:{ brand:'에코디교회', operator:{ name:'에코디교회', representative:'정찬균', representativeLabel:'대표', registrationLabel:'고유번호', businessRegistrationNumber:'307-82-82097' },
    contact:{ address:'전남광주통합특별시 무안군', email:'ekodichurch@gmail.com', emailHref:'mailto:ekodichurch@gmail.com' }, precedenceNotice:'안내', legalLinks:[] },
});

function harness({ admin = true, ai = null, connected = ['openai-api'] } = {}) {
  let chrome = baseChrome();
  const calls = { escalations:[], builds:[], invoked:0, puts:[] };
  const deps = {
    resolveIdentity:async request => (request.headers.get('authorization') ? { email:'Admin@Ekodi.kr', subjectKey:'person:1' } : null),
    readChrome:async (_env, key) => (key === 'ekodi-church' ? structuredClone(chrome) : null),
    putChrome:async (_env, key, next, by) => {
      calls.puts.push({ key, next, by });
      chrome = { ...chrome, version:chrome.version + 1, updatedAt:new Date(Date.now() + calls.puts.length).toISOString(), header:{ ...chrome.header, ...next.header }, footer:{ ...chrome.footer, ...next.footer } };
      return structuredClone(chrome);
    },
    canManage:async (_env, who, key) => admin && key === 'ekodi-church' && who.email === 'admin@ekodi.kr',
    connection:async () => ({ connected, preferred:'openai-api', vaultReady:true }),
    invokeAi:async (_env, _identity, input) => { calls.invoked += 1; calls.prompt = input.message; return ai ? ai(input) : { ok:false, code:'PERSONAL_AI_NOT_CONNECTED' }; },
    escalate:async (_env, payload) => { calls.escalations.push(payload); return `task_siteai_${payload.id}`; },
    submitBuild:async (_env, payload) => { calls.builds.push(payload); return `task_siteai_build_${payload.id}`; },
    scorecard:async () => null,
  };
  const env = { DB:d1(), ALLOWED_ORIGINS:'https://ekodi.kr' };
  const send = (path, { method = 'GET', body, auth = true, origin = 'https://ekodi.kr' } = {}) => {
    const headers = { 'content-type':'application/json' };
    if (auth) headers.authorization = 'Bearer test-token';
    if (origin) headers.origin = origin;
    return handleSiteAiDesk(new Request(`https://ekodi.kr${path}`, { method, headers, body:body ? JSON.stringify(body) : undefined }), env, deps);
  };
  return { env, deps, calls, send, chrome:() => chrome };
}

const okAi = changes => () => ({ ok:true, provider:'openai-api', model:'test', text:'```json\n' + JSON.stringify({ summary:'소개 문구 변경', changes, outOfScope:[] }) + '\n```' });

test('central charter escalates money, access, code and legal requests', () => {
  assert.equal(centralScreenInstruction('결제 금액을 바꿔줘').escalate, true);
  assert.equal(centralScreenInstruction('관리자 추가해줘').categories[0].id, 'access');
  assert.equal(centralScreenInstruction('새 페이지를 만들어줘').escalate, true);
  assert.equal(centralScreenInstruction('사업자등록번호 수정').escalate, true);
  assert.equal(centralScreenInstruction('한 줄 소개를 따뜻하게 바꿔줘').escalate, false);
  assert.equal(centralScreenInstruction('비밀번호는 1234').sensitive, true);
});

test('post-validation keeps only allowlisted, safe, changed text', () => {
  const chrome = baseChrome();
  const r = validateSiteAiChanges({ changes:[
    { field:'header.tagline', value:'성탄의 기쁨을 함께 나누는 교회' },
    { field:'footer.operator.businessRegistrationNumber', value:'123' },
    { field:'header.homeUrl', value:'https://evil.example' },
    { field:'header.homeLabel', value:'<script>alert(1)</script>' },
    { field:'footer.precedenceNotice', value:'https://phish.example 방문' },
    { field:'footer.contact.email', value:'not-an-email' },
    { field:'header.siteName', value:'에코디교회' },
    { field:'header.tagline', value:'dup' },
    { field:'footer.brand', value:'카드 1234-5678-1234-5678' },
    { field:'footer.brand', value:'[REDACTED_EMAIL]' },
  ] }, chrome);
  assert.deepEqual(r.accepted.map(c => c.field), ['header.tagline']);
  assert.equal(r.accepted[0].before, '함께 걷는 교회');
  const reasons = Object.fromEntries(r.rejected.map(x => [x.field + ':' + x.reason, true]));
  assert.ok(reasons['footer.operator.businessRegistrationNumber:not_editable']);
  assert.ok(reasons['header.homeUrl:not_editable']);
  assert.ok(reasons['header.homeLabel:unsafe_content']);
  assert.ok(reasons['footer.precedenceNotice:unsafe_content']);
  assert.ok(reasons['footer.contact.email:invalid_email']);
  assert.ok(reasons['header.siteName:no_change']);
  assert.ok(reasons['header.tagline:duplicate']);
  assert.ok(reasons['footer.brand:sensitive_content']);
});

test('json extraction tolerates fences and rejects garbage', () => {
  assert.equal(extractSiteAiJson('설명\n```json\n{"summary":"x","changes":[]}\n```').summary, 'x');
  assert.equal(extractSiteAiJson('no json here'), null);
  assert.equal(extractSiteAiJson('[1,2]'), null);
});

test('prompt stays within personal adapter limits and lists only editable fields', () => {
  const prompt = buildSiteAiPrompt({ siteName:'에코디교회', snapshot:editableSnapshot(baseChrome()), instruction:'가'.repeat(5000) });
  assert.ok(prompt.length <= 3800);
  assert.ok(prompt.includes('header.tagline'));
  assert.ok(!prompt.includes('businessRegistrationNumber'));
});

test('email change also updates mailto link; token reflects version and time', () => {
  const next = applyChangesToChrome(baseChrome(), [{ field:'footer.contact.email', after:'new@ekodi.kr' }]);
  assert.equal(next.footer.contact.emailHref, 'mailto:new@ekodi.kr');
  assert.equal(chromeToken(baseChrome()), '3:2026-11-30T00:00:00.000Z');
});

test('non-admin and anonymous callers are refused; other sites are invisible', async () => {
  const anon = harness();
  assert.equal((await anon.send('/api/site-ai/status?site=ekodi-church', { auth:false })).status, 401);
  const outsider = harness({ admin:false });
  assert.equal((await outsider.send('/api/site-ai/status?site=ekodi-church')).status, 403);
  assert.equal((await outsider.send('/api/site-ai/status?site=other-site')).status, 404);
  const foreign = harness();
  assert.equal((await foreign.send('/api/site-ai/status?site=ekodi-church', { origin:'https://evil.example' })).status, 403);
  assert.equal((await foreign.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개 바꿔줘' }, origin:null })).status, 403);
});

test('end-to-end: propose with own AI → preview → apply → verify → rollback', async () => {
  const h = harness({ ai:okAi([{ field:'header.tagline', value:'성탄의 기쁨을 나누는 교회' }]) });
  const status = await (await h.send('/api/site-ai/status?site=ekodiChurch'.replace('ekodiChurch', 'ekodichurch'))).json();
  assert.equal(status.ok, true);
  assert.equal(status.siteKey, 'ekodi-church');
  assert.equal(status.rules.ekodiPaidApi, false);

  const proposed = await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'한 줄 소개를 성탄 분위기로' } });
  assert.equal(proposed.status, 200);
  const { proposal } = await proposed.json();
  assert.equal(proposal.status, 'proposed');
  assert.equal(proposal.canApply, true);
  assert.equal(h.calls.puts.length, 0, 'proposal must not change the site');
  assert.ok(h.calls.prompt.includes('header.tagline'));

  const applied = await (await h.send(`/api/site-ai/proposals/${proposal.id}/apply?site=ekodi-church`, { method:'POST', body:{} })).json();
  assert.equal(applied.ok, true);
  assert.equal(applied.allVerified, true);
  assert.equal(h.chrome().header.tagline, '성탄의 기쁨을 나누는 교회');
  assert.ok(h.calls.puts[0].by.startsWith('site-ai:admin@ekodi.kr'));

  const again = await h.send(`/api/site-ai/proposals/${proposal.id}/apply?site=ekodi-church`, { method:'POST', body:{} });
  assert.equal(again.status, 409, 'double apply refused');

  const rolled = await (await h.send(`/api/site-ai/proposals/${proposal.id}/rollback?site=ekodi-church`, { method:'POST', body:{} })).json();
  assert.equal(rolled.ok, true);
  assert.equal(h.chrome().header.tagline, '함께 걷는 교회');
});

test('stale proposal and conflicting rollback never overwrite later edits', async () => {
  const h = harness({ ai:okAi([{ field:'header.tagline', value:'새 소개' }]) });
  const { proposal } = await (await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개 바꿔' } })).json();
  await h.deps.putChrome(h.env, 'ekodi-church', { header:{ homeLabel:'처음' }, footer:{} }, 'other');
  const stale = await h.send(`/api/site-ai/proposals/${proposal.id}/apply?site=ekodi-church`, { method:'POST', body:{} });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).code, 'SITE_AI_PROPOSAL_STALE');

  const h2 = harness({ ai:okAi([{ field:'header.tagline', value:'새 소개' }]) });
  const p2 = (await (await h2.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개 바꿔' } })).json()).proposal;
  await h2.send(`/api/site-ai/proposals/${p2.id}/apply?site=ekodi-church`, { method:'POST', body:{} });
  await h2.deps.putChrome(h2.env, 'ekodi-church', { header:{ homeLabel:'처음' }, footer:{} }, 'other');
  const conflict = await h2.send(`/api/site-ai/proposals/${p2.id}/rollback?site=ekodi-church`, { method:'POST', body:{} });
  assert.equal(conflict.status, 409);
  assert.equal(h2.chrome().header.homeLabel, '처음');
});

test('out-of-scope requests go to central without spending AI calls', async () => {
  const h = harness({ ai:okAi([]) });
  const response = await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'결제 버튼 추가하고 디자인 전체 개편해줘' } });
  assert.equal(response.status, 202);
  const data = await response.json();
  assert.equal(data.proposal.status, 'escalated');
  assert.equal(h.calls.invoked, 0);
  assert.equal(h.calls.escalations.length, 1);
  assert.ok(data.proposal.escalationTaskId.startsWith('task_siteai_'));
});

test('AI-declared out-of-scope items are escalated alongside valid edits', async () => {
  const h = harness({ ai:() => ({ ok:true, provider:'openai-api', model:'m', text:JSON.stringify({ summary:'s', changes:[{ field:'footer.brand', value:'에코디 공동체' }], outOfScope:['메뉴 순서 변경'] }) }) });
  const data = await (await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'바닥글 이름 바꾸고 순서도 정리해' } })).json();
  assert.equal(data.proposal.status, 'proposed');
  assert.deepEqual(data.proposal.outOfScope, ['메뉴 순서 변경']);
  // 메뉴는 이제 사이트 AI 범위(중앙 AI 검토) — 핵심 문제 에스컬레이션이 아니라 개발 과제로 간다.
  assert.equal(h.calls.escalations.length, 0);
  assert.equal(h.calls.builds.length, 1);
  assert.ok(data.proposal.escalationTaskId.startsWith('task_siteai_build_'));
});

test('no personal AI connected → clear connect guidance, no EKODI paid fallback', async () => {
  const h = harness({ connected:[] });
  const response = await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개 바꿔줘' } });
  assert.equal(response.status, 409);
  const data = await response.json();
  assert.equal(data.code, 'SITE_AI_PERSONAL_AI_REQUIRED');
  assert.equal(data.connectUrl, 'https://ekodi.kr/my/#personal-ai');
});

test('sensitive input is never sent to AI', async () => {
  const h = harness({ ai:okAi([]) });
  const response = await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'주민번호 넣어줘' } });
  assert.equal(response.status, 400);
  assert.equal(h.calls.invoked, 0);
});

test('central pause stops proposals and applies; overview reports it', async () => {
  const h = harness({ ai:okAi([{ field:'header.tagline', value:'x 소개' }]) });
  const { proposal } = await (await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개' } })).json();
  assert.equal((await setSiteAiSitePolicy(h.env, { siteKey:'ekodichurch', enabled:false, reason:'점검' }, 'owner')).ok, true);
  assert.equal((await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개' } })).status, 423);
  assert.equal((await h.send(`/api/site-ai/proposals/${proposal.id}/apply?site=ekodi-church`, { method:'POST', body:{} })).status, 423);
  const status = await (await h.send('/api/site-ai/status?site=ekodi-church')).json();
  assert.equal(status.enabled, false);
  assert.equal(status.pausedReason, '점검');
  const overview = await readSiteAiDeskOverview(h.env);
  const site = overview.sites.find(s => s.siteKey === 'ekodi-church');
  assert.equal(site.enabled, false);
  assert.equal(site.counts.proposed, 1);
  assert.equal((await setSiteAiSitePolicy(h.env, { siteKey:'ekodi-church', enabled:'no' })).ok, false);
});

test('global kill switch disables the desk', async () => {
  const h = harness({ ai:okAi([{ field:'header.tagline', value:'y 소개' }]) });
  h.env.SITE_AI_DESK_ENABLED = 'false';
  assert.equal((await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개' } })).status, 423);
});

test('daily limit protects the admin account', async () => {
  const h = harness({ ai:okAi([{ field:'header.tagline', value:'z 소개' }]) });
  await h.send('/api/site-ai/status?site=ekodi-church');
  const now = new Date().toISOString();
  for (let i = 0; i < 20; i += 1) h.env.DB.raw.prepare("INSERT INTO site_ai_proposals(id,site_key,actor_email,status,created_at) VALUES(?,?,?,?,?)").run(`sai_seed${i}`, 'ekodi-church', 'admin@ekodi.kr', 'rejected', now);
  assert.equal((await h.send('/api/site-ai/proposals?site=ekodi-church', { method:'POST', body:{ instruction:'소개' } })).status, 429);
});

test('ui asset is served and subject keys are canonical and safe', async () => {
  const js = siteAiDeskAsset(new Request('https://ekodi.kr/site-ai-desk.js'));
  assert.equal(js.headers.get('content-type'), 'application/javascript; charset=utf-8');
  const body = await js.text();
  assert.ok(!body.includes('innerHTML'));
  assert.equal(siteAiDeskAsset(new Request('https://ekodi.kr/other.js')), null);
  assert.equal(siteAiDeskSubjectFor({ id:'ekodichurch' }), 'ekodi-church');
  assert.equal(siteAiDeskSubjectFor({ id:'cgma', tenantSlug:'cheonggye' }), 'cgma');
  assert.equal(siteAiDeskSubjectFor({ id:'ekodi' }), '');
  assert.equal(siteAiDeskSubjectFor({ id:'x" onload="y' }), '');
  const untouched = new Response('<html></html>', { headers:{ 'content-type':'text/html' } });
  assert.equal(injectSiteAiDesk(untouched, { id:'ekodi-church' }, { SITE_AI_DESK_ENABLED:'false' }), untouched);
});
