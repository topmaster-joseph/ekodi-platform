import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleWorkspaceMinutes, parseMinutesAi, MINUTES_AI_DAILY_LIMIT } from '../workspace-minutes-api.js';
import { cleanMinutes, defaultMeetingTypes, minutesAdminPath, minutesSite, minutesSiteFromPath, withMinutesMenu } from '../workspace-minutes-core.js';
import { isMinutesPagePath, routeMinutesPage, MINUTES_APP_JS } from '../workspace-minutes-page.js';
import { handleSiteChromeApi, siteAdminCatalog } from '../site-chrome-runtime.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(read('migrations/202612230100_workspace_minutes.sql'));
  db.exec("CREATE TABLE customer_tenants (id INTEGER PRIMARY KEY, slug TEXT, name TEXT, status TEXT); INSERT INTO customer_tenants (slug,name,status) VALUES ('ekodi-church','에코디교회','active'),('jubilee-distribution','희년세상협동조합','active'),('jadam','자담치킨','active')");
  const stmt = (sql, b = []) => ({ bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...b) ?? null, all: async () => ({ results: db.prepare(sql).all(...b) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...b).changes) } }) });
  return { raw: db, prepare: (sql) => stmt(sql) };
}
const USERS = { root: { scope: 'platform' }, a: { scope: 'tenant', site: 'ekodimission' }, b: { scope: 'tenant', site: 'ekodimission' }, c: { scope: 'tenant', site: 'ekodi-church' }, member: null };
function client(env) {
  return async (who, method, path, body, headers = {}) => {
    const res = await handleWorkspaceMinutes(new Request('https://ekodi.kr/api/workspace-minutes' + path, { method, headers: method === 'GET' ? headers : { 'x-ekodi-minutes-request': '1', origin: 'https://ekodi.kr', ...headers }, body: body ? JSON.stringify(body) : undefined }), env, {
      resolveAuthority: async (_r, _e, { tenantSlug }) => { if (!who) return { ok: false, status: 401 }; const u = USERS[who]; return u && (u.scope === 'platform' || u.site === tenantSlug) ? { ok: true, scope: u.scope, email: `${who}@ekodi.kr` } : { ok: false, status: 403 }; } });
    return { status: res.status, data: await res.json() };
  };
}
const DOC = { title: '12월 임원회의', meetingType: '임원회의', meetingOn: '2026-12-20', discussion: '비공개 논의', decisions: [{ text: '예산 확정', status: 'agreed' }, { text: '장소 미정', status: 'nonsense' }], tasks: [{ text: '공지', owner: '총무', due: '2026-12-31' }] };

test('off by default: site admins are refused until a super admin turns the site on; members and anonymous never get in', async () => {
  const env = { DB: d1() }, call = client(env);
  assert.equal((await call('', 'GET', '/ekodimission')).status, 401);
  assert.equal((await call('member', 'GET', '/ekodimission')).status, 403);
  assert.equal((await call('a', 'GET', '/ekodimission')).data.code, 'MODULE_DISABLED');
  assert.equal((await call('a', 'POST', '/ekodimission', DOC)).status, 403);
  assert.equal((await call('a', 'PUT', '/sites/ekodimission', { enabled: true })).status, 403);
  assert.equal((await call('a', 'GET', '/overview')).status, 403);
  assert.equal((await call('root', 'PUT', '/sites/ekodimission', { enabled: true })).status, 200);
  assert.equal((await call('root', 'PUT', '/sites/unknown-site', { enabled: true })).status, 404);
  assert.equal((await call('a', 'GET', '/ekodimission')).status, 200);
  await call('root', 'PUT', '/sites/ekodimission', { enabled: false });
  assert.equal((await call('a', 'GET', '/ekodimission')).status, 403);
});

test('draft → review → changes → approve; approved is frozen, amended as a new record; stale saves are refused', async () => {
  const env = { DB: d1() }, call = client(env);
  await call('root', 'PUT', '/sites/ekodimission', { enabled: true });
  assert.equal((await call('a', 'POST', '/ekodimission', { title: '날짜 없음' })).status, 400);
  const { data: { id } } = await call('a', 'POST', '/ekodimission', DOC);
  const got = (await call('b', 'GET', `/ekodimission/${id}`)).data.minutes;
  assert.equal(got.decisions[1].status, 'check');
  assert.equal((await call('b', 'PUT', `/ekodimission/${id}`, { ...DOC, title: '고침', version: 1 })).data.revision, 2);
  assert.equal((await call('a', 'PUT', `/ekodimission/${id}`, { ...DOC, version: 1 })).data.code, 'STALE_VERSION');
  assert.equal((await call('a', 'POST', `/ekodimission/${id}/approve`, { version: 2 })).data.code, 'STATE_CONFLICT');
  assert.equal((await call('a', 'POST', `/ekodimission/${id}/submit`, { version: 2 })).data.state, 'review');
  assert.equal((await call('b', 'POST', `/ekodimission/${id}/changes`, { version: 3 })).data.code, 'COMMENT_REQUIRED');
  assert.equal((await call('b', 'POST', `/ekodimission/${id}/changes`, { version: 3, comment: '날짜 확인' })).data.state, 'changes_requested');
  assert.equal((await call('a', 'POST', `/ekodimission/${id}/submit`, { version: 4 })).status, 200);
  assert.equal((await call('b', 'POST', `/ekodimission/${id}/approve`, { version: 5 })).data.state, 'approved');
  assert.equal((await call('a', 'PUT', `/ekodimission/${id}`, { ...DOC, version: 6 })).data.code, 'APPROVED_LOCKED');
  assert.equal((await call('a', 'POST', `/ekodimission/${id}/archive`, { version: 6 })).data.code, 'APPROVED_LOCKED');
  const amended = await call('a', 'POST', `/ekodimission/${id}/amend`, { version: 6 });
  assert.equal(amended.status, 201);
  assert.equal((await call('a', 'GET', `/ekodimission/${amended.data.id}`)).data.minutes.amendsId, id);
  assert.equal((await call('a', 'GET', `/ekodimission/${id}`)).data.minutes.state, 'approved');
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM workspace_minutes_revisions WHERE minutes_id=?').get(id).n, 2);
});

test('independent approval setting blocks the author and last editor', async () => {
  const env = { DB: d1() }, call = client(env);
  await call('root', 'PUT', '/sites/ekodimission', { enabled: true });
  assert.deepEqual((await call('a', 'PUT', '/ekodimission/settings', { meetingTypes: ['임원회의', '임원회의', ' '], independentApproval: true })).data.settings, { enabled: true, meetingTypes: ['임원회의'], independentApproval: true });
  const { data: { id } } = await call('a', 'POST', '/ekodimission', DOC);
  await call('a', 'POST', `/ekodimission/${id}/submit`, { version: 1 });
  assert.equal((await call('a', 'POST', `/ekodimission/${id}/approve`, { version: 2 })).data.code, 'INDEPENDENT_APPROVAL_REQUIRED');
  assert.equal((await call('b', 'POST', `/ekodimission/${id}/approve`, { version: 2 })).status, 200);
});

test('sites are isolated and the central overview carries counts only', async () => {
  const env = { DB: d1() }, call = client(env);
  for (const s of ['mission', 'church']) await call('root', 'PUT', `/sites/${s}`, { enabled: true });
  const { data: { id } } = await call('a', 'POST', '/ekodimission', DOC);
  assert.equal((await call('c', 'GET', `/ekodimission/${id}`)).status, 403);
  assert.equal((await call('c', 'GET', `/church/${id}`)).status, 404);
  assert.equal((await call('c', 'PUT', `/ekodichurch/${id}`, { ...DOC, version: 1 })).status, 404);
  const { data } = await call('root', 'GET', '/overview');
  assert.equal(data.sites.find((s) => s.site === 'ekodimission').writing, 1);
  assert.equal(data.totals.enabled, 2);
  assert.equal(data.sites.some((s) => s.site === 'jadam'), false);
  assert.doesNotMatch(JSON.stringify(data), /임원회의|비공개/);
  assert.equal(new Set(data.sites.map((s) => s.site)).size, data.sites.length);
});

test('writes need the same-origin marker', async () => {
  const env = { DB: d1() }, call = client(env);
  assert.equal((await call('root', 'PUT', '/sites/ekodimission', { enabled: true }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('root', 'PUT', '/sites/ekodimission', { enabled: true }, { 'x-ekodi-minutes-request': '' })).status, 403);
});

test('AI only returns an unsaved draft, is capped per day, and fails without inventing text', async () => {
  const env = { DB: d1(), AI: { run: async () => ({ response: '설명 {"title":"회의","meetingType":"없는 종류","decisions":[{"text":"미정","status":"approved"}]}' }) } }, call = client(env);
  await call('root', 'PUT', '/sites/ekodimission', { enabled: true });
  const notes = '오늘 회의에서 예산과 장소를 이야기했고 장소는 정하지 못했다.';
  const ok = await call('a', 'POST', '/ekodimission/ai-draft', { notes });
  assert.equal(ok.data.saved, false); assert.equal(ok.data.draft.meetingType, ''); assert.equal(ok.data.draft.decisions[0].status, 'check');
  assert.equal((await call('a', 'GET', '/ekodimission')).data.minutes.length, 0);
  env.AI.run = async () => ({ response: '모르겠습니다' });
  assert.equal((await call('a', 'POST', '/ekodimission/ai-draft', { notes })).data.code, 'AI_FAILED');
  for (let i = 0; i < MINUTES_AI_DAILY_LIMIT; i++) env.DB.raw.prepare("INSERT INTO workspace_minutes_events VALUES (?,?,'','ai-draft','','',?)").run('x' + i, 'ekodimission', new Date().toISOString());
  assert.equal((await call('a', 'POST', '/ekodimission/ai-draft', { notes })).status, 429);
  assert.equal(parseMinutesAi({ response: '{broken' }), null);
  assert.doesNotMatch(JSON.stringify(env.DB.raw.prepare('SELECT * FROM workspace_minutes_events').all()), /예산과 장소/);
});

test('page: one screen per site admin path, /minutes/ hands off to the super-admin console, never indexed', async () => {
  assert.equal(minutesSiteFromPath('/ekodichurch/admin/minutes'), 'ekodi-church');
  assert.equal(minutesSiteFromPath('/seonammedi/admin/minutes'), '');
  assert.equal(minutesSiteFromPath('/admin/admin/minutes'), '');
  assert.equal(minutesAdminPath('church'), '/ekodichurch/admin/minutes');
  assert.equal(minutesSite('../x'), '');
  assert.equal(isMinutesPagePath('/minutesx'), false);
  const hub = routeMinutesPage(new Request('https://ekodi.kr/minutes/'));
  assert.equal(hub.status, 302); assert.equal(hub.headers.get('location'), 'https://ekodi.kr/admin/services/engine-common?service=minutes');
  const page = routeMinutesPage(new Request('https://ekodi.kr/jubilee/admin/minutes?embed=my'));
  assert.equal(page.status, 200); assert.match(page.headers.get('x-robots-tag'), /noindex/); assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(await page.text(), /data-site="jubilee-distribution"/);
  assert.equal(page.headers.get('x-ekodi-newsletter-embed'), 'v1');
  assert.doesNotMatch(MINUTES_APP_JS, /innerHTML/);
  assert.notDeepEqual(defaultMeetingTypes('church'), defaultMeetingTypes('jubilee'));
  assert.equal(cleanMinutes({ meetingOn: '2026-02-31' }).meetingOn, '');
});

test('사이트관리 menu and the super-admin catalog show 회의록 only for enabled sites', () => {
  const hub = { groups: [{ id: 'x', items: [{ key: 'overview' }] }] };
  const next = withMinutesMenu(hub, 'jubilee');
  assert.deepEqual(next.groups.at(-1).items[0], { key: 'minutes', label: '회의록', href: '/jubilee/admin/minutes?embed=my', top: false });
  assert.equal(withMinutesMenu(next, 'jubilee'), next);
  const tenants = [{ slug: 'jubilee', name: '희년세상협동조합', status: 'active' }, { slug: 'ekodi-church', name: '에코디교회', status: 'active' }];
  const has = (catalog, subject) => catalog.sites.find((s) => s.subject === subject).groups.some((g) => g.items.some((i) => i.key === 'minutes'));
  const on = siteAdminCatalog({ tenants, minutesSites: new Set(['ekodi-church']) });
  assert.equal(has(on, 'ekodi-church'), true); assert.equal(has(on, 'jubilee'), false);
  assert.equal(has(siteAdminCatalog({ tenants }), 'ekodi-church'), false);
  assert.equal(typeof handleSiteChromeApi, 'function');
  const chrome = read('site-chrome-runtime.js');
  assert.equal(chrome.split('return siteAccessWithModules(env,body,who.email);').length - 1, 4);
});

test('상인회 keeps its own minutes: the common module links to it and never opens a second record', async () => {
  const env = { DB: d1() }, call = client(env);
  assert.equal(minutesSite('cgma'), ''); assert.equal(minutesAdminPath('cgma'), ''); assert.equal(isMinutesPagePath('/cgma/admin/minutes'), false);
  assert.equal((await call('root', 'POST', '/cgma', DOC)).status, 404);
  const { data } = await call('root', 'GET', '/overview');
  assert.deepEqual(data.own, [{ site: 'cgma', name: '청계면상인회', path: '/cgma/my/?tab=minutes-admin' }]);
  assert.equal(data.sites.some((s) => s.site === 'cgma'), false);
});

test('cooperatives and 청계잇다 use their public path but the registered workspace slug, and are routed before the cooperative site', async () => {
  assert.equal(minutesSite('jubilee'), 'jubilee-distribution'); assert.equal(minutesAdminPath('open-distribution'), '/open/admin/minutes');
  assert.equal(minutesSiteFromPath('/cheonggye/admin/minutes'), 'cheonggye-local');
  const env = { DB: d1() }, call = client(env);
  assert.equal((await call('root', 'PUT', '/sites/jubilee', { enabled: true })).data.site, 'jubilee-distribution');
  const row = (await call('root', 'GET', '/overview')).data.sites.filter((s) => s.name === '희년세상협동조합');
  assert.equal(row.length, 1); assert.equal(row[0].enabled, true); assert.equal(row[0].path, '/jubilee/admin/minutes');
  const router = read('platform-router-entry-worker.js');
  assert.ok(router.indexOf('return routeMinutesPage(request)') < router.indexOf('await routeCooperative(request,env)'));
});
