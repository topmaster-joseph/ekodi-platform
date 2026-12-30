import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { allowedInspectionSites, findingStage, normalizeFinding, readSiteAiHistory, receiveSiteInspection, siteAiRepairProfile } from '../site-ai-work-history.js';
import { siteAiHistoryAsset, withAiHistoryMenu } from '../site-ai-history-page.js';
import { handleSiteAiDesk } from '../site-ai-desk.js';
import { siteAdminCatalog } from '../site-chrome-runtime.js';
import { classifySiteAdminItem } from '../admin-site-functions.js';
import { releaseStalledSiteImprovement } from '../ekodi-site-improvement-scheduler.js';
import { inspectionPayload } from '../scripts/site-ai-inspection-submit.mjs';

const W = 'topmaster-joseph/ekodi-platform/.github/workflows/';
const FLEET = `${W}ekodi-site-ai-fleet-inspection.yml@refs/heads/main`;
const CHURCH = `${W}ekodi-site-ai-self-inspection.yml@refs/heads/main`;
const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');
function d1() {
  const sql = new DatabaseSync(':memory:');
  const wrap = (text, args = []) => ({ bind: (...a) => wrap(text, a), first: async () => sql.prepare(text).get(...args) ?? null,
    all: async () => ({ results: sql.prepare(text).all(...args) }), run: async () => ({ meta: { changes: Number(sql.prepare(text).run(...args).changes) } }) });
  return { sql, prepare: text => wrap(text), batch: async list => { for (const s of list) await s.run(); } };
}
function harness() {
  const DB = d1();
  DB.sql.exec('CREATE TABLE ai_command_tasks(id TEXT PRIMARY KEY,state TEXT,updated_at TEXT)');
  const tasks = [], pushes = [];
  const ingest = async (_env, payload) => { tasks.push(payload); DB.sql.prepare('INSERT INTO ai_command_tasks VALUES(?,?,?)').run(payload.taskId, payload.event.requiresHumanDecision ? 'human_gate' : 'queued', ''); return { id: payload.taskId }; };
  return { env: { DB }, DB, tasks, pushes, deps: { ingest, notifyOwner: async (_e, m) => pushes.push(m), runId: '7' } };
}
const overflow = where => ({ kind: 'horizontal_overflow', where, repairClass: 'site_layout' });

test('사이트 AI가 먼저, 재량을 넘으면 중앙 AI, 돈·권한 오류는 최고관리자', () => {
  assert.equal(siteAiRepairProfile('ekodimission'), 'content');
  for (const key of ['ekodi-biz', 'ekodi-cafe', 'ekoditrade', 'gongbang']) assert.equal(siteAiRepairProfile(key), 'money', key);
  const layout = normalizeFinding(overflow('/ekodimission/admin/overview'));
  assert.equal(findingStage(layout, 'ekodimission'), 'site_self');
  assert.equal(findingStage(layout, 'ekodi-biz'), 'central_review');
  assert.equal(findingStage(normalizeFinding({ kind: 'panel_empty', where: '/ekodimission/admin/overview', repairClass: 'site_or_engine' }), 'ekodimission'), 'central_review');
  assert.equal(findingStage(normalizeFinding({ kind: 'error_marker', marker: 'auth_wall', where: '/ekodimission/admin/finance' }), 'ekodimission'), 'owner');
  assert.equal(findingStage(normalizeFinding(overflow('/ekodimission/admin/finance')), 'ekodimission'), 'site_self');
});

test('접수는 허용된 점검 작업과 사이트만, 구조 정보만 받는다', async () => {
  assert.deepEqual(allowedInspectionSites(CHURCH), { ekodichurch: 'ekodi-church' });
  assert.equal(allowedInspectionSites(FLEET).ekodicafe, 'ekodi-cafe');
  assert.equal(allowedInspectionSites(FLEET).cgma, undefined);
  assert.deepEqual(allowedInspectionSites(`${W}other.yml@refs/heads/main`), {});
  assert.equal(normalizeFinding({ kind: 'x', where: '/a' }), null);
  assert.equal(normalizeFinding({ kind: 'panel_empty', where: 'https://evil.example/' }), null);
  const h = harness();
  const r = await receiveSiteInspection(h.env, { site: 'ekodichurch', audits: 1, findings: [] }, { workflowRef: FLEET, ...h.deps });
  assert.equal(r.status, 403);
  assert.deepEqual(inspectionPayload({ site: 's', device: 'desktop', audits: 1, findings: [{ kind: 'duplicate_menu', where: '/a', detail: '메뉴 이름', key: 'k', repairClass: 'site_menu' }] }).findings,
    [{ kind: 'duplicate_menu', where: '/a', repairClass: 'site_menu' }]);
});

test('문제 → 과제 한 건 → 같은 문제는 합침 → 해결 확인, 이상 없음은 하루 한 줄', async () => {
  const h = harness();
  const send = (findings, now) => receiveSiteInspection(h.env, { site: 'ekodimission', device: 'desktop', audits: 5, findings }, { workflowRef: FLEET, ...h.deps, now });
  const bad = [overflow('/ekodimission'), { kind: 'error_marker', marker: 'auth_wall', where: '/ekodimission/admin/finance', repairClass: 'site_or_engine' }];
  const first = await send(bad);
  assert.deepEqual(Object.keys(first.body.stages), ['site_self', 'owner']);
  assert.equal(h.tasks.length, 2);
  assert.equal(h.tasks[0].event.requiresHumanDecision, false);
  assert.equal(h.tasks[0].delegation.siteAiMayMerge, false);
  assert.equal(h.tasks[1].event.requiresHumanDecision, true);
  assert.equal(h.pushes.length, 1);
  assert.equal((await send(bad)).body.stages.site_self.attached, true);
  assert.equal(h.tasks.length, 2);
  h.DB.sql.exec("UPDATE ai_command_tasks SET state='verified' WHERE state='queued'");
  await send([]); await send([]); await send([]);
  const history = await readSiteAiHistory(h.DB, 'mission');
  assert.equal(history.siteKey, 'ekodimission');
  assert.equal(history.waitingOwner, 1);
  assert.equal(history.items.filter(i => i.title === '재점검 해결 확인').length, 1);
  assert.equal(history.items.filter(i => /이상 없음/.test(i.summary)).length, 0);
  assert.equal(history.items.find(i => i.title === '사이트 AI 자율개선 시작').progress, 'done');
  assert.doesNotMatch(JSON.stringify(history), /@/);
});

test('이력 조회는 그 사이트 관리자와 최고관리자만, 접수는 서명된 작업만', async () => {
  const h = harness();
  const call = (path, init, over = {}) => handleSiteAiDesk(new Request('https://ekodi.kr/api/site-ai' + path, init), h.env, {
    resolveIdentity: async r => (r.headers.get('authorization') ? { email: 'a@b.c' } : null), canOpenHistory: async (_e, _w, site) => site === 'ekodimission', ...over });
  const auth = { headers: { authorization: 'Bearer t' } };
  assert.equal((await call('/history?site=ekodimission', {})).status, 401);
  assert.equal((await call('/history?site=ekodi-biz', auth)).status, 403);
  const ok = await call('/history?site=ekodimission', auth);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).policyId, 'SITE-AI-WORK-HISTORY-001');
  const post = { method: 'POST', body: JSON.stringify({ site: 'ekodimission', audits: 3, findings: [] }) };
  assert.equal((await call('/inspections', post)).status, 401);
  assert.equal((await call('/inspections', { ...post, ...auth }, { verifyOidc: async () => ({ ok: false, reason: 'signature_invalid' }) })).status, 403);
  assert.equal((await call('/inspections', { ...post, ...auth }, { verifyOidc: async () => ({ ok: true, workflowRef: FLEET, runId: '1' }) })).status, 200);
  assert.equal((await call('/inspections', { ...post, headers: { authorization: 'Bearer t', origin: 'https://ekodi.kr' } }, { verifyOidc: async () => ({ ok: true, workflowRef: FLEET }) })).status, 400);
});

test('모든 사이트의 사이트관리와 최고관리자 「사이트별 기능 › AI 기능」이 같은 이력 화면을 연다', () => {
  const { sites } = siteAdminCatalog({ tenants: [{ slug: 'ekodi-church', name: '에코디교회', status: 'active' }, { slug: 'cgma', name: '상인회', status: 'active' }] });
  assert.ok(sites.length > 10);
  for (const site of sites) {
    if (!site.groups.length) continue;
    const item = site.groups.flatMap(g => g.items).find(i => i.key === 'ai-history');
    assert.equal(item?.href, `/site-ai-history?site=${site.subject}&embed=my`, site.subject);
    assert.equal(classifySiteAdminItem(item), 'ai');
  }
  const hub = { groups: [] };
  assert.equal(withAiHistoryMenu(withAiHistoryMenu(hub, 'gongbang'), 'gongbang').groups.length, 1);
  assert.equal(withAiHistoryMenu(null, 'gongbang'), null);
});

test('이력 화면은 스스로 권한을 주지 않고 같은 출처 프레임에서만 열린다', async () => {
  const page = siteAiHistoryAsset(new Request('https://ekodi.kr/site-ai-history?site=ekodimission&embed=my'));
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(await page.text(), /AI 작업이력/);
  const js = await siteAiHistoryAsset(new Request('https://ekodi.kr/site-ai-history.js')).text();
  assert.doesNotThrow(() => new Function(js));
  assert.doesNotMatch(js, /innerHTML/);
  assert.equal(siteAiHistoryAsset(new Request('https://ekodi.kr/site-ai-desk.js')), null);
});

test('EKODI-IMPROVEMENT-STALL-001: 하루 넘게 멈춘 개선만 닫고 다음 사이트로 넘긴다', async () => {
  const DB = d1();
  DB.sql.exec(`CREATE TABLE ekodi_site_improvement_runs(run_day TEXT PRIMARY KEY,site_id TEXT,site_index INT,task_id TEXT,state TEXT,error TEXT,updated_at TEXT);
    CREATE TABLE ekodi_site_improvement_state(id TEXT,cursor_index INT,updated_at TEXT);INSERT INTO ekodi_site_improvement_state VALUES('singleton',3,'');
    CREATE TABLE ai_control_jobs(task_id TEXT,state TEXT,updated_at TEXT);INSERT INTO ai_control_jobs VALUES('t1','queued','');
    CREATE TABLE ai_control_tasks(id TEXT,state TEXT,error TEXT,created_by TEXT,updated_at TEXT);INSERT INTO ai_control_tasks VALUES('t1','running','','ekodi-site-improvement-scheduler','');
    INSERT INTO ekodi_site_improvement_runs VALUES('2026-12-20:morning','cgma',3,'t1','running','','2026-12-20T01:00:00.000Z'),('2026-12-20:lunch','cgma',3,'t2','pr_open','','2026-12-20T01:00:00.000Z')`);
  const now = new Date('2026-12-31T00:00:00Z');
  assert.equal((await releaseStalledSiteImprovement({ DB }, { now: new Date('2026-12-20T20:00:00Z') })).released, false);
  assert.equal((await releaseStalledSiteImprovement({ DB }, { now })).released, true);
  assert.equal((await releaseStalledSiteImprovement({ DB }, { now })).reason, 'no_stalled_run');
  assert.equal(DB.sql.prepare('SELECT cursor_index c FROM ekodi_site_improvement_state').get().c, 4);
  assert.equal(DB.sql.prepare("SELECT state s FROM ai_control_jobs").get().s, 'failed');
  assert.equal(DB.sql.prepare("SELECT state s FROM ekodi_site_improvement_runs WHERE run_day='2026-12-20:lunch'").get().s, 'pr_open');
  assert.match(await read('ai-control-worker.js'), /await releaseStalledSiteImprovement\(env\);\s+const release=await reconcileSiteImprovementRelease\(env\);/);
});

test('두 점검 작업이 결과를 이력에 남기고 비밀값을 쓰지 않는다', async () => {
  for (const f of ['ekodi-site-ai-self-inspection', 'ekodi-site-ai-fleet-inspection']) {
    const wf = await read(`.github/workflows/${f}.yml`);
    assert.match(wf, /id-token: write/);
    assert.match(wf, /site-ai-inspection-submit\.mjs/);
  }
});

test('사이트AI 점검이 찾은 결함: 에코디 카페 관리 화면이 자기 테넌트(ekodi-cafe)를 알아본다', async () => {
  const src = await read('workspace-admin-page.js');
  const block = src.slice(src.indexOf('function preferredWorkspaceSlug'), src.indexOf('async function loadWorkspaceContext'));
  const slugs = new Function('workspace', 'service', `${block}; return [preferredWorkspaceSlug(), [...workspaceSlugs()]];`);
  assert.equal(slugs('ekodicafe', '')[0], 'ekodi-cafe');
  assert.ok(slugs('ekodicafe', '')[1].includes('ekodi-cafe'));
});
