// SITE-HISTORY-MANAGE-001 (2026-12-27 소유자 지시): 연혁관리 권한·메뉴 위치·링크.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { historyLink, renderPublicHistory } from '../church-history-worker.js';
import space from '../space-worker.js';
import { siteAdminHubMenu } from '../site-member-menu.js';
import { layoutSiteAdminHub } from '../site-admin-hub-layout.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SEEDS = ['migrations/0093_church_history_archive.sql', 'migrations/202612272200_site_history_management.sql'];
function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE customer_tenants(id INTEGER,slug TEXT,status TEXT);
    CREATE TABLE customer_access_grants(tenant_id INTEGER,email TEXT,role TEXT,enabled INTEGER,expires_at TEXT,denied_capabilities_json TEXT);
    INSERT INTO customer_tenants VALUES(1,'ekodi-church','active'),(2,'ekodimission','active');`);
  for (const file of SEEDS) db.exec(read(file));
  const prepare = (sql) => { let args = []; const st = () => db.prepare(sql); const api = {
    bind(...a) { args = a; return api; }, async first() { return st().get(...args) ?? null; }, async all() { return { results: st().all(...args) }; }, async run() { return st().run(...args); } }; return api; };
  return { db, env: { DB: { prepare, async batch(list) { for (const item of list) await item.run(); } } } };
}
// 중앙 로그인·권한 서버 흉내: token → 계정과 권한
const PEOPLE = {
  super: { email: 'super@example.com', platformAdmin: true },
  missionAdmin: { email: 'mission-admin@example.com', contexts: [{ site: 'mission', tenant: 'ekodimission', authorization_role: 'tenant_admin' }] },
  grantAdmin: { email: 'grant@example.com' },
  pastor: { email: 'pastor@example.com', staff: 'pastor' },
  care: { email: 'care@example.com', staff: 'care_staff' },
  member: { email: 'member@example.com', contexts: [{ site: 'mission', tenant: 'ekodimission', authorization_role: 'member' }] },
};
function central(t, { platformDown = false } = {}) {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input?.url || input)), token = new Headers(init.headers).get('authorization')?.slice(7), who = PEOPLE[token];
    if (url.pathname === '/auth/v1/user') return who ? Response.json({ id: 'id-' + token, email: who.email, email_confirmed_at: 'x' }) : new Response('{}', { status: 401 });
    if (url.pathname.endsWith('/platform-authority')) { if (platformDown) throw new Error('down'); return Response.json({ platformAdmin: who?.platformAdmin === true }); }
    if (url.pathname.endsWith('/current_site_activity_contexts')) return Response.json(who?.contexts || []);
    if (url.pathname.endsWith('/church-pastor-api')) return Response.json(who?.staff ? [{ role: who.staff }] : []);
    return new Response('{}', { status: 404 });
  };
}
const API = { church: '/api/church/admin/history', mission: '/api/mission/admin/history' };
const call = async (env, path, token, method = 'GET', body) => {
  const response = await worker.fetch(new Request('https://ekodi.kr' + path, { method, headers: token ? { authorization: 'Bearer ' + token } : {}, body: body && JSON.stringify(body) }), env, { waitUntil() {} });
  return { status: response.status, headers: response.headers, data: await response.clone().json().catch(() => null), text: await response.text() };
};

test('최고관리자는 두 사이트, 사이트관리자는 자기 사이트만 연혁을 관리한다', async (t) => {
  central(t); const { db, env } = database();
  db.exec("INSERT INTO customer_access_grants VALUES(1,'Grant@example.com','client_admin',1,NULL,'[]')");
  const can = async (site, token) => { const r = await call(env, API[site], token); return r.status === 200 ? r.data.canWrite : r.status; };
  assert.deepEqual([await can('church', 'super'), await can('mission', 'super')], [true, true]);
  assert.deepEqual([await can('church', 'missionAdmin'), await can('mission', 'missionAdmin')], [403, true]);
  assert.deepEqual([await can('church', 'grantAdmin'), await can('mission', 'grantAdmin')], [true, 403]);
  assert.deepEqual([await can('church', 'pastor'), await can('mission', 'pastor')], [true, 403]);
  assert.deepEqual([await can('church', 'care'), await can('church', 'member'), await can('mission', 'member')], [false, 403, 403]);
  assert.deepEqual([await can('church', ''), await can('mission', 'nobody')], [401, 401]);
  for (const [method, path] of [['POST', ''], ['PUT', '/community-opening-2018-08-13'], ['DELETE', '/community-opening-2018-08-13']])
    assert.equal((await call(env, API.church + path, 'care', method, method === 'DELETE' ? undefined : { title: 'x' })).status, 403, method);
  db.exec("UPDATE customer_access_grants SET enabled=0");
  assert.equal(await can('church', 'grantAdmin'), 403);
  db.exec("UPDATE customer_access_grants SET enabled=1,denied_capabilities_json='[\"tenant.history.manage\"]'");
  assert.equal(await can('church', 'grantAdmin'), 403);
});

test('권한 서버를 확인하지 못하면 열지 않고 잠시 후 다시 하라고 알린다', async (t) => {
  central(t, { platformDown: true }); const { env } = database();
  const r = await call(env, API.mission, 'member');
  assert.equal(r.status, 503); assert.match(r.data.error, /잠시 후/);
  assert.equal((await call(env, API.mission, 'missionAdmin')).status, 200);
});

test('등록·수정·삭제가 공개 연혁에 바로 나오고, 지운 기록은 다시 배포해도 되살아나지 않는다', async (t) => {
  central(t); const { db, env } = database();
  const titles = async () => (await call(env, '/api/mission/history')).data.items.map((i) => i.title);
  assert.equal((await titles()).length, 18);
  const made = await call(env, API.mission, 'super', 'POST', { startDate: '2026-11-01', title: '새 행사', visibility: 'public', linkUrl: 'https://ekodi.kr/mission/activities' });
  assert.equal(made.status, 201); assert.equal(made.data.entry.linkUrl, '/mission/activities');
  assert.ok((await titles()).includes('새 행사'));
  assert.equal((await call(env, API.mission + '/' + encodeURIComponent(made.data.entry.id), 'super', 'PUT', { ...made.data.entry, title: '고친 행사', visibility: 'private' })).status, 200);
  assert.ok(!(await titles()).some((v) => /새 행사|고친 행사/.test(v)));
  assert.equal((await call(env, API.mission + '/mission-history-20260821-05', 'super', 'DELETE')).status, 200);
  for (const file of SEEDS) db.exec(read(file));
  const list = (await call(env, '/api/mission/history')).data;
  assert.ok(!list.items.some((i) => i.title === '제주 여름캠프')); assert.deepEqual(list.hidden, ['history-20260821-05']);
  assert.equal((await call(env, API.church, 'super')).data.entries.some((e) => e.title === '고친 행사'), false);
  assert.equal((await call(env, API.mission, 'super', 'POST', { title: 'x', linkUrl: 'javascript:alert(1)' })).status, 400);
  assert.deepEqual(db.prepare('SELECT action FROM church_history_audit_logs ORDER BY id').all().map((r) => r.action), ['mission.history.create', 'mission.history.update', 'mission.history.delete']);
});

test('공개 자료에는 내부 근거와 편집자가 없다', async () => {
  const { env } = database();
  assert.deepEqual(Object.keys((await call(env, '/api/mission/history')).data.items[0]).sort(), ['date', 'day', 'keys', 'link', 'recurring', 'title', 'year']);
});

test('연결 주소는 우리 사이트 경로나 https 주소만 받는다', () => {
  assert.equal(historyLink('https://ekodi.kr/a?b=1#c'), '/a?b=1#c');
  assert.equal(historyLink('https://example.com/x'), 'https://example.com/x');
  assert.equal(historyLink(''), '');
  for (const bad of ['javascript:alert(1)', 'http://ekodi.kr/a', 'abc', 'https://a:b@ekodi.kr/', '//']) assert.equal(historyLink(bad), null, bad);
  assert.equal(historyLink('//evil.example/x'), 'https://evil.example/x');
  assert.match(renderPublicHistory([{ start_date: '2026-12-27', title: '제3회 공동의회', link_url: '/ekodichurch/assembly/2026/' }]), /<span><a href="\/ekodichurch\/assembly\/2026\/">제3회 공동의회<\/a><\/span>/);
});

test('선교회 연혁 페이지는 저장된 연혁을 쓰고, 읽지 못하면 적어 둔 연혁을 보인다', async () => {
  const { env, db } = database();
  const get = async (history) => (await space.fetch(new Request('https://ekodi.kr/mission/history'), { CHURCH_HISTORY: history, ASSETS: { fetch: async (r) => new Response(read('space' + new URL(r.url).pathname)) } }, {})).text();
  const binding = { fetch: (r) => worker.fetch(r, env, { waitUntil() {} }) };
  const text = (html) => html.slice(html.indexOf('<ol'), html.indexOf('</ol>')).replace(/<\/li>/g, '\n').replace(/<[^>]*>/g, '');
  const stored = await get(binding), fallback = await get({ fetch: async () => new Response('', { status: 500 }) });
  // 옮겨 저장한 연혁은 지금 보이는 연혁과 같은 내용이다(같은 날짜 안의 순서만 다를 수 있다).
  const lines = (html) => text(html).split('\n').map((v) => v.trim()).filter(Boolean).sort();
  assert.deepEqual(lines(stored), lines(fallback));
  assert.match(stored, /<a href="\/volunteer\/activities\/2026-coal-delivery\/photos">제12회 사랑의 연탄 배달<\/a>/);
  assert.match(stored, /<a href="\/mission\/christmas\/2026#event-guide">성탄기념예배<\/a>/);
  // ?meeting= 이 있어야 활동 페이지가 그날 모임까지 연다.
  assert.ok(stored.includes('href="/mission/activities?meeting=2025-06-21#saturday-2025-06-21"'));
  assert.ok(read('space/ekodimission-history.js').includes("'/ekodimission/activities?meeting='+meeting.date+'#saturday-'+meeting.date"));
  assert.match(stored, /<span>제주 여름캠프<\/span>/);
  db.exec("UPDATE history_entry_meta SET deleted_at='x' WHERE entry_id='mission-history-20260821-05'");
  assert.doesNotMatch(await get(binding), /제주 여름캠프/);
});

test('연혁관리는 두 사이트 「사이트관리」 안에 있고 같은 출처 프레임으로 열린다', async () => {
  const { env } = database();
  for (const [subject, path] of [['ekodi-church', '/ekodichurch'], ['ekodimission', '/ekodimission']]) {
    const hub = layoutSiteAdminHub(siteAdminHubMenu(subject, { platformAdmin: true }), subject);
    const items = hub.groups.flatMap((g) => g.items).filter((i) => i.label === '연혁관리');
    assert.equal(items.length, 1); assert.equal(items[0].href, path + '/admin/history?embed=my');
    const page = await call(env, items[0].href);
    assert.equal(page.status, 200); assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.match(page.text, /data-history-embed="my"/); assert.doesNotMatch(page.text, /site-admin-handoff/);
    assert.match((await call(env, path + '/admin/history')).text, /\/shell\/site-admin-handoff\.js/);
  }
  const keys = (role) => (siteAdminHubMenu('ekodi-church', { role })?.groups || []).flatMap((g) => g.items).map((i) => i.key);
  assert.ok(keys('pastor').includes('history')); assert.ok(!keys('care_staff').includes('history') && !keys('church_media').includes('history'));
});

test('연혁 저장 파일만 바뀌어도 연혁 배포가 실행된다', () => {
  assert.deepEqual(JSON.parse(read('config/worker-deploy-lanes.json')).workers['wrangler.church-history.toml'].watch_files, SEEDS);
});
