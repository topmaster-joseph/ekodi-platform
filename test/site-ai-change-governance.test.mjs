import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  centralReviewSiteAiChange,
  classifySiteAiChange,
  describeSiteAiChangeGovernance,
  ensureSiteAiGovernanceSchema,
  foreignPathsIn,
  readSiteAiOperationsJournal,
  recordSiteAiActivity,
  siteAiProfileFor,
} from '../site-ai-change-governance.js';
import { handleSiteAiDesk, readSiteAiDeskOverview, setSiteAiSitePolicy } from '../site-ai-desk.js';
import { ensureEkodiCommandLedger } from '../ekodi-command-ledger.js';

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

const chrome = (subjectKey = 'ekodi-church', canonicalPath = '/ekodichurch') => ({
  version:1, updatedAt:'2026-12-01T00:00:00.000Z', siteName:'사이트', subjectKey, canonicalPath,
  header:{ siteName:'사이트', tagline:'', homeLabel:'홈' }, footer:{ brand:'사이트', operator:{}, contact:{ email:'a@ekodi.kr' } },
});

function harness(siteKey = 'ekodi-church', canonicalPath = '/ekodichurch') {
  const calls = { escalations:[], builds:[], invoked:0 };
  const deps = {
    resolveIdentity:async () => ({ email:'admin@ekodi.kr', subjectKey:'person:1' }),
    readChrome:async (_env, key) => (key === siteKey ? chrome(siteKey, canonicalPath) : null),
    putChrome:async () => null,
    canManage:async (_env, _who, key) => key === siteKey,
    connection:async () => ({ connected:['openai-api'], preferred:'openai-api' }),
    invokeAi:async () => { calls.invoked += 1; return { ok:false, code:'PERSONAL_AI_NOT_CONNECTED' }; },
    escalate:async (_env, payload) => { calls.escalations.push(payload); return `task_siteai_${payload.id}`; },
    submitBuild:async (_env, payload) => { calls.builds.push(payload); return `task_siteai_build_${payload.id}`; },
    scorecard:async () => null,
  };
  const env = { DB:d1(), ALLOWED_ORIGINS:'https://ekodi.kr' };
  const send = (instruction) => handleSiteAiDesk(new Request(`https://ekodi.kr/api/site-ai/proposals?site=${siteKey}`, {
    method:'POST', headers:{ 'content-type':'application/json', authorization:'Bearer t', origin:'https://ekodi.kr' }, body:JSON.stringify({ instruction }),
  }), env, deps);
  return { env, deps, calls, send };
}

test('three tiers: text → site_self, code/menu/style → central_review, core → owner', () => {
  assert.equal(classifySiteAiChange({ instruction:'한 줄 소개를 따뜻하게', siteKey:'ekodi-church' }).tier, 'site_self');
  const menu = classifySiteAiChange({ instruction:'메뉴에 주보 탭 추가', siteKey:'ekodi-church' });
  assert.equal(menu.tier, 'central_review');
  assert.deepEqual(menu.kinds.map(k => k.id), ['menu']);
  assert.equal(classifySiteAiChange({ instruction:'버튼 색상과 글꼴을 바꿔줘', siteKey:'mission' }).tier, 'central_review');
  assert.equal(classifySiteAiChange({ instruction:'새 페이지 기능 추가', siteKey:'cgma' }).tier, 'central_review');
  for (const core of ['결제 버튼 추가', '관리자 추가해줘', '도메인 바꿔', 'API 키 넣어', '이용약관 수정', '사이트 삭제', '모든 사이트 메뉴 통일', '헌법 바꿔'])
    assert.equal(classifySiteAiChange({ instruction:core, siteKey:'ekodi-church' }).tier, 'owner', core);
});

test('money sites keep structure changes with the super administrator', () => {
  assert.equal(siteAiProfileFor('mall').profile, 'money');
  assert.equal(siteAiProfileFor('pizzamaru').profile, 'money');
  assert.equal(siteAiProfileFor('ekodi-church').profile, 'content');
  assert.equal(siteAiProfileFor('cgma').profile, 'community');
  const c = classifySiteAiChange({ instruction:'메뉴 순서 바꿔', siteKey:'mall' });
  assert.equal(c.tier, 'owner');
  assert.equal(c.reason, 'money_site_structure');
});

test('central review: approves own-site build, sends cross-site to owner, rejects unsafe or overflowing', () => {
  const classification = classifySiteAiChange({ instruction:'메뉴에 /ekodichurch/news 탭 추가', siteKey:'ekodi-church' });
  const ok = centralReviewSiteAiChange({ classification, instruction:'메뉴에 /ekodichurch/news 탭 추가', siteKey:'ekodi-church', canonicalPath:'/ekodichurch' });
  assert.equal(ok.verdict, 'approved');
  assert.equal(ok.executionAuthorized, false);
  assert.equal(ok.releasePlan.siteAiMayMerge, false);
  assert.equal(ok.releasePlan.siteAiMayDeploy, false);
  assert.ok(ok.releasePlan.retainedSafeguards.includes('automatic_rollback'));
  const cross = centralReviewSiteAiChange({ classification, instruction:'메뉴에 /mall 링크 추가', siteKey:'ekodi-church', canonicalPath:'/ekodichurch' });
  assert.equal(cross.verdict, 'needs_owner');
  assert.equal(cross.reason, 'cross_site_paths');
  assert.equal(centralReviewSiteAiChange({ classification, instruction:'메뉴 탭 추가해줘요', siteKey:'ekodi-church', openRequests:5 }).verdict, 'rejected');
  assert.equal(centralReviewSiteAiChange({ classification, instruction:'메뉴', siteKey:'ekodi-church' }).verdict, 'rejected');
  assert.equal(centralReviewSiteAiChange({ classification:classifySiteAiChange({ instruction:'소개 바꿔' }), instruction:'소개 바꿔줘요요', siteKey:'x' }).verdict, 'rejected');
  assert.deepEqual(foreignPathsIn('/church/about 과 /ekodichurch/x 그리고 /mall', ['/ekodichurch', '/church']), ['/mall']);
});

test('central review honours a breached covenant floor when a scorecard exists', () => {
  const classification = classifySiteAiChange({ instruction:'스타일 색상 바꿔줘', siteKey:'ekodi-church' });
  const scorecard = { sites:{ church:{ floorsOk:false } }, breachedFloors:['x'], unmeasuredFloors:[] };
  const review = centralReviewSiteAiChange({ classification, instruction:'스타일 색상 바꿔줘', siteKey:'ekodi-church', scorecard });
  assert.equal(review.verdict, 'needs_owner');
});

test('end-to-end: site AI build request → central approval → ledger task → journal shows in-progress', async () => {
  const h = harness();
  const response = await h.send('메뉴에 주보 탭을 추가하고 버튼 색상을 바꿔줘');
  assert.equal(response.status, 202);
  const data = await response.json();
  assert.equal(data.tier, 'central_review');
  assert.equal(data.verdict, 'approved');
  assert.equal(data.proposal.status, 'central_approved');
  assert.equal(h.calls.invoked, 0, 'no AI spend on routing');
  assert.equal(h.calls.builds.length, 1);
  assert.equal(h.calls.escalations.length, 0);
  const journal = await readSiteAiOperationsJournal(h.env.DB);
  assert.equal(journal.inProgress.length, 1);
  assert.equal(journal.inProgress[0].taskStateKo, '확인필요');
  const events = journal.activity.map(a => a.event);
  assert.ok(events.includes('build_requested'));
  assert.ok(events.includes('central_approved'));
});

test('journal reads live ledger task state (queued → verified = done)', async () => {
  const h = harness();
  await ensureEkodiCommandLedger(h.env.DB);
  h.deps.submitBuild = async (_env, payload) => {
    const id = `task_siteai_build_${payload.id}`;
    const now = new Date().toISOString();
    h.env.DB.raw.prepare("INSERT INTO ai_command_tasks(id,goal,state,created_at,updated_at,next_attempt_at) VALUES(?,?,?,?,?,?)").run(id, 'g', 'queued', now, now, now);
    return id;
  };
  await h.send('글꼴과 여백 스타일을 정리해줘');
  let journal = await readSiteAiOperationsJournal(h.env.DB);
  assert.equal(journal.inProgress[0].taskStateKo, '개발 대기');
  h.env.DB.raw.prepare("UPDATE ai_command_tasks SET state='verified'").run();
  journal = await readSiteAiOperationsJournal(h.env.DB);
  assert.equal(journal.inProgress.length, 0);
  assert.equal(journal.changeRequests[0].progress, 'done');
});

test('core requests go to the super administrator and are journaled', async () => {
  const h = harness();
  const data = await (await h.send('회원 권한 관리자 추가해줘')).json();
  assert.equal(data.tier, 'owner');
  assert.equal(data.proposal.status, 'escalated');
  assert.equal(h.calls.escalations.length, 1);
  assert.equal(h.calls.builds.length, 0);
  const overview = await readSiteAiDeskOverview(h.env);
  assert.equal(overview.journal.changeRequests[0].verdict, 'needs_owner');
  assert.ok(overview.journal.activity.some(a => a.event === 'owner_requested'));
  assert.equal(overview.governance.policyId, 'EKODI-SITE-AI-CHANGE-GOV-001');
});

test('money-site structure change never becomes an automatic build', async () => {
  const h = harness('mall', '/mall');
  const data = await (await h.send('메뉴 순서를 바꿔 주세요')).json();
  assert.equal(data.tier, 'owner');
  assert.equal(h.calls.builds.length, 0);
});

test('central rejection when the queue is full; pause/resume is journaled', async () => {
  const h = harness();
  for (let i = 0; i < 5; i += 1) await h.send(`메뉴에 탭 ${i} 추가해 주세요`);
  const response = await h.send('메뉴에 탭 하나 더 추가해 주세요');
  assert.equal(response.status, 422);
  assert.equal((await response.json()).proposal.status, 'central_rejected');
  await setSiteAiSitePolicy(h.env, { siteKey:'ekodi-church', enabled:false, reason:'점검' }, 'owner@ekodi.kr');
  const journal = await readSiteAiOperationsJournal(h.env.DB, { siteKey:'ekodi-church' });
  assert.equal(journal.activity[0].event, 'site_paused');
  assert.equal(journal.activity[0].actorRole, 'super_admin');
});

test('activity log is append-only, ignores unknown events and never throws', async () => {
  const db = d1();
  await ensureSiteAiGovernanceSchema(db);
  assert.equal(await recordSiteAiActivity(db, { event:'drop_everything', siteKey:'x' }), null);
  assert.ok(await recordSiteAiActivity(db, { event:'text_applied', siteKey:'x' }));
  assert.equal(await recordSiteAiActivity({ prepare:() => { throw new Error('down'); } }, { event:'text_applied' }), null);
  assert.ok(describeSiteAiChangeGovernance().record.includes('site_ai_activity_log'));
});
