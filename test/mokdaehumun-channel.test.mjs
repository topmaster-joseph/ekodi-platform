import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { CHANNEL_API_PREFIX as P, OPINION_DAILY_LIMIT, cleanPost, handleMokdaehumunChannel, personalDataIn, publicPart } from '../mokdaehumun-channel-api.js';
import { mokdaehumunAssetPath, renderMokdaehumunMyPage, renderMokdaeHumunPublicPage, MOKDAEHUMUN_TABS } from '../mokdaehumun-public-page.js';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const U = { chair: '00000000-0000-4000-8000-000000000001', kim: '00000000-0000-4000-8000-000000000002', lee: '00000000-0000-4000-8000-000000000003', out: '00000000-0000-4000-8000-000000000004' };
const KEYS = { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) };
function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE customer_tenants (id INTEGER PRIMARY KEY,slug TEXT UNIQUE,name TEXT,domain TEXT,status TEXT,created_at TEXT);INSERT INTO customer_tenants VALUES (7,'mokdaehumun','조합','ekodi.kr/mokdaehumun','active','');INSERT INTO customer_tenants VALUES (8,'other','남','x','active','');");
  db.exec(read('migrations/0012_customer_access_grants.sql').split('INSERT OR IGNORE')[0]); db.exec(read('migrations/0090_access_governance.sql').split('\n').filter((l) => l.startsWith('ALTER TABLE customer_access_grants')).join('\n'));
  db.exec(read('migrations/202612232000_mokdaehumun_channel.sql'));
  const st = (sql, p = []) => ({ bind: (...a) => st(sql, a), async first() { return db.prepare(sql).get(...p) ?? null; }, async all() { return { results: db.prepare(sql).all(...p) }; }, async run() { const r = db.prepare(sql).run(...p); return { meta: { changes: Number(r.changes) } }; } });
  const env = { DB: { prepare: (s) => st(s), async batch(list) { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } } };
  const world = { now: Date.parse('2026-12-23T19:00:00+09:00'), operator: [], pushed: [], pushStatus: 201 };
  const call = async (who, path, method = 'GET', body, headers = {}) => {
    const request = new Request('https://ekodi.kr' + P + path, { method, headers: { origin: 'https://ekodi.kr', 'x-ekodi-channel-request': '1', ...headers }, body: body ? JSON.stringify(body) : undefined });
    const r = await handleMokdaehumunChannel(request, env, { now: () => world.now, principal: async () => who ? { id: 'person:' + U[who], email: who + '@example.org' } : null,
      resolveAuthority: async () => who === 'chair' ? { ok: true, scope: 'platform', email: 'chair@example.org' } : who === 'siteadmin' ? { ok: true, scope: 'tenant', email: 'siteadmin@example.org' } : { ok: false, status: who ? 403 : 401 },
      sendOperator: async (_e, m) => { world.operator.push(m); }, sendPush: async (d, m) => { world.pushed.push({ user: d.user_id, ...m }); return { ok: world.pushStatus < 300, status: world.pushStatus }; } });
    return { status: r.status, ...(await r.json()) };
  };
  const admit = async (who, relation) => { assert.equal((await call(who, '/join', 'POST', { name: who, shop: who + '식당', relation, agreed: true })).status, 201); assert.equal((await call('chair', `/people/${U[who]}/approve`, 'POST', {})).status, 200); };
  const publish = async (doc, extra = {}) => { const made = await call('chair', '/posts', 'POST', doc); assert.equal(made.status, 200); const r = await call('chair', `/posts/${made.id}/publish`, 'POST', { version: 1, ...extra }); assert.equal(r.status, 200, r.error); return made.id; };
  return { db, world, call, admit, publish };
}
const minutes = { kind: 'minutes', title: '상권활성화협의회 총회', on: '2026-12-04', summary: '요약문', body: '전문비밀', attendees: '홍길동', decisions: '결정 하나\n결정 둘', links: [{ url: 'https://drive.google.com/x', label: '자료비밀' }] };

test('the public sees minutes summary and decisions only, never the full text or members-only posts', async () => {
  const { call, publish, admit } = setup();
  await publish(minutes); await publish({ kind: 'notice', title: '조합원전용제목', body: 'x', audience: 'member' }); await publish({ kind: 'notice', title: '관계자제목', body: 'x', audience: 'approved' }); await publish({ kind: 'project', title: '공개사업', body: '내용', audience: 'public' });
  const pub = await call('', '/public'), s = JSON.stringify(pub);
  assert.deepEqual(pub.posts.map((p) => p.title).sort(), ['공개사업', '상권활성화협의회 총회']);
  assert.doesNotMatch(s, /전문비밀|홍길동|자료비밀|조합원전용제목|관계자제목|chair@/); assert.match(s, /결정 둘/);
  await admit('lee', 'stakeholder'); const lee = await call('lee', '/me');
  assert.equal(lee.role, 'stakeholder'); assert.doesNotMatch(JSON.stringify(lee), /전문비밀|홍길동|자료비밀|조합원전용제목/); assert.match(JSON.stringify(lee), /관계자제목/);
  await admit('kim', 'member'); const kim = await call('kim', '/me');
  assert.equal(kim.role, 'member'); assert.match(JSON.stringify(kim), /전문비밀/); assert.match(JSON.stringify(kim), /조합원전용제목/); assert.equal(kim.canManage, false);
});
test('nobody but the platform administrator can write, approve or read the management view', async () => {
  const { call, publish } = setup(); const id = await publish(minutes);
  assert.equal((await call('', '/me')).status, 401);
  for (const who of ['out', 'siteadmin']) for (const [p, m, b] of [['/manage', 'GET'], ['/posts', 'POST', minutes], ['/posts/' + id, 'PUT', minutes], [`/posts/${id}/publish`, 'POST', { version: 2 }], [`/people/${U.kim}/approve`, 'POST', {}], [`/opinions/${id}/answer`, 'POST', { reply: 'x' }]]) assert.equal((await call(who, p, m, b)).status, 403, who + p);
  assert.equal((await call('out', '/me')).posts, undefined);
  assert.equal((await call('out', '/opinions', 'POST', { subject: '제목', body: '내용' })).status, 403);
  assert.equal((await call('chair', '/posts', 'POST', minutes, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('chair', '/posts', 'POST', minutes, { 'x-ekodi-channel-request': '' })).status, 403);
});
test('a pending person has no access; revoking the ledger grant or removing the person ends it at once', async () => {
  const { db, call, publish, world } = setup(); await publish(minutes);
  assert.equal((await call('kim', '/join', 'POST', { name: '김', relation: 'member' })).status, 400);
  assert.equal((await call('kim', '/join', 'POST', { name: '김', relation: 'member', agreed: true })).status, 201);
  assert.equal(world.operator.length, 1); assert.doesNotMatch(JSON.stringify(world.operator), /김|kim/);
  let me = await call('kim', '/me'); assert.equal(me.role, 'none'); assert.equal(me.posts, undefined);
  await call('chair', `/people/${U.kim}/approve`, 'POST', {}); assert.equal((await call('kim', '/me')).role, 'member');
  assert.deepEqual({ ...db.prepare('SELECT tenant_id,role,enabled FROM customer_access_grants').get() }, { tenant_id: 7, role: 'member', enabled: 1 });
  db.exec('UPDATE customer_access_grants SET enabled=0'); assert.equal((await call('kim', '/me')).role, 'none');
  await call('chair', `/people/${U.kim}/approve`, 'POST', {}); assert.equal((await call('kim', '/me')).role, 'member');
  await call('kim', '/opinions', 'POST', { subject: '제목', body: '내용입니다' });
  assert.equal((await call('kim', '/leave', 'POST', {})).status, 200); assert.equal((await call('kim', '/me')).role, 'none');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM mokdaehumun_people').get().n, 0); assert.equal(db.prepare('SELECT enabled FROM customer_access_grants').get().enabled, 0); assert.equal(db.prepare('SELECT author_name FROM mokdaehumun_opinions').get().author_name, '');
});
test('approval and removal never change a person who holds another role', async () => {
  const { db, call } = setup(); db.exec("INSERT INTO customer_access_grants (tenant_id,email,role,enabled,created_at) VALUES (7,'kim@example.org','tenant_admin',0,''),(8,'kim@example.org','member',1,'')");
  await call('kim', '/join', 'POST', { name: '김', relation: 'member', agreed: true }); await call('chair', `/people/${U.kim}/approve`, 'POST', {}); await call('chair', `/people/${U.kim}/remove`, 'POST', {});
  assert.deepEqual(db.prepare('SELECT tenant_id,role,enabled FROM customer_access_grants ORDER BY tenant_id').all().map((r) => ({ ...r })), [{ tenant_id: 7, role: 'tenant_admin', enabled: 0 }, { tenant_id: 8, role: 'member', enabled: 1 }]);
});
test('editing keeps the confirmed text live, every confirmation is kept, and stale saves are refused', async () => {
  const { db, call, publish } = setup(); const id = await publish(minutes);
  assert.equal((await call('chair', '/posts/' + id, 'PUT', { ...minutes, summary: '고친 요약', version: 2 })).status, 200);
  assert.equal((await call('', '/public')).posts[0].summary, '요약문');
  assert.equal((await call('chair', '/posts/' + id, 'PUT', { ...minutes, version: 2 })).code, 'STALE_VERSION');
  assert.equal((await call('chair', `/posts/${id}/publish`, 'POST', { version: 2 })).code, 'STALE_VERSION');
  assert.equal((await call('chair', `/posts/${id}/publish`, 'POST', { version: 3 })).status, 200);
  const p = (await call('', '/public')).posts[0]; assert.equal(p.summary, '고친 요약'); assert.ok(p.amendedAt);
  assert.equal((await call('chair', `/posts/${id}/archive`, 'POST', { version: 4 })).status, 200);
  assert.equal((await call('', '/public')).posts.length, 0); assert.equal(db.prepare('SELECT COUNT(*) n FROM mokdaehumun_post_versions').get().n, 2);
});
test('invalid posts are refused and personal data in the public part needs a decision', async () => {
  const { call } = setup();
  for (const bad of [{ kind: 'x', title: 'a' }, { kind: 'constructor', title: 'a' }, { kind: 'notice' }, { kind: 'minutes', title: 'a', on: '2026-02-30' }, { kind: 'event', title: 'a' }, { kind: 'notice', title: 'a', links: [{ url: 'javascript:alert(1)' }] }]) assert.equal((await call('chair', '/posts', 'POST', bad)).status, 400, JSON.stringify(bad));
  assert.equal(cleanPost({ ...minutes, audience: 'public' }).audience, 'member');
  assert.equal(publicPart(cleanPost(minutes)).body, undefined);
  assert.equal(personalDataIn(cleanPost({ ...minutes, body: '010-1234-5678' })), ''); assert.equal(personalDataIn(cleanPost({ ...minutes, summary: '문의 010-1234-5678' })), 'confirm'); assert.equal(personalDataIn(cleanPost({ ...minutes, decisions: '770101-1234567' })), 'blocked'); assert.equal(personalDataIn(cleanPost({ ...minutes, summary: '2026-12-23 총 5,500,000원' })), '');
  const made = await call('chair', '/posts', 'POST', { kind: 'notice', title: '문의 010-1234-5678', body: 'x', audience: 'public' });
  assert.equal((await call('chair', `/posts/${made.id}/publish`, 'POST', { version: 1 })).code, 'PERSONAL_DATA_CONFIRM');
  assert.equal((await call('chair', `/posts/${made.id}/publish`, 'POST', { version: 1, personalOk: true })).status, 200);
});
test('opinions: only the author and administrator see them until both agree to share', async () => {
  const { call, admit, world } = setup(); await admit('kim', 'member'); await admit('lee', 'stakeholder'); world.operator.length = 0;
  await call('kim', '/opinions', 'POST', { subject: '비공개', body: '나만보기' }); await call('kim', '/opinions', 'POST', { subject: '공개희망', body: '같이보기', shareOk: true });
  assert.doesNotMatch(JSON.stringify(world.operator), /나만보기|비공개|kim/); assert.deepEqual((await call('lee', '/me')).shared, []);
  const m = await call('chair', '/manage'); for (const o of m.opinions) assert.equal((await call('chair', `/opinions/${o.id}/answer`, 'POST', { reply: '답변', shared: true })).status, 200);
  const lee = await call('lee', '/me'); assert.deepEqual(lee.shared.map((o) => o.subject), ['공개희망']); assert.doesNotMatch(JSON.stringify(lee.shared), /kim/);
  const own = (await call('kim', '/me')).opinions; assert.equal(own.every((o) => o.reply === '답변'), true);
  const id = own.find((o) => o.subject === '공개희망').id; assert.equal((await call('lee', `/opinions/${id}/withdraw`, 'POST', {})).status, 404); assert.equal((await call('kim', `/opinions/${id}/withdraw`, 'POST', {})).status, 200); assert.deepEqual((await call('lee', '/me')).shared, []);
  for (let i = 2; i < OPINION_DAILY_LIMIT; i++) assert.equal((await call('kim', '/opinions', 'POST', { subject: 's', body: '내용' })).status, 201);
  assert.equal((await call('kim', '/opinions', 'POST', { subject: 's', body: '내용' })).status, 429);
});
test('attendance is accepted only for a visible upcoming event that asks for it', async () => {
  const { call, admit, publish, world } = setup(); await admit('kim', 'member'); await admit('lee', 'stakeholder');
  const e = await publish({ kind: 'event', title: '설명회', on: '2026-12-23', rsvp: true, audience: 'member' }), n = await publish({ kind: 'event', title: '안내만', on: '2026-12-30', audience: 'public' });
  assert.equal((await call('kim', '/rsvp/' + e, 'POST', { answer: 'yes' })).status, 200); assert.equal((await call('kim', '/rsvp/' + e, 'POST', { answer: 'no' })).status, 200);
  assert.equal((await call('kim', '/rsvp/' + e, 'POST', { answer: 'x' })).status, 400); assert.equal((await call('lee', '/rsvp/' + e, 'POST', { answer: 'yes' })).status, 404); assert.equal((await call('kim', '/rsvp/' + n, 'POST', { answer: 'yes' })).status, 404);
  assert.deepEqual((await call('chair', '/manage')).rsvp.map((r) => [r.name, r.answer]), [['kim', 'no']]);
  world.now += 86400000; assert.equal((await call('kim', '/rsvp/' + e, 'POST', { answer: 'yes' })).code, 'EVENT_CLOSED');
});
test('push reaches only people who may read the post and hides members-only titles', async () => {
  const { db, call, admit, publish, world } = setup(); await admit('kim', 'member'); await admit('lee', 'stakeholder');
  const sub = (n) => ({ subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: KEYS } });
  assert.equal((await call('out', '/push', 'POST', sub('o'))).status, 403); assert.equal((await call('kim', '/push', 'POST', { subscription: { endpoint: 'https://evil.example/x', keys: KEYS } })).status, 400);
  await call('kim', '/push', 'POST', sub('k')); await call('lee', '/push', 'POST', sub('l'));
  await publish({ kind: 'notice', title: '전용제목', body: 'x', audience: 'member' }, { notify: true });
  assert.deepEqual(world.pushed.map((p) => p.user), [U.kim]); assert.doesNotMatch(JSON.stringify(world.pushed), /전용제목/); assert.match(world.pushed[0].targetPath, /^\/mokdaehumun\/my#post-/);
  world.pushed.length = 0; await publish({ kind: 'notice', title: '조용히', body: 'x', audience: 'public' }); assert.equal(world.pushed.length, 0);
  await publish(minutes, { notify: true }); assert.equal(world.pushed.length, 2); assert.equal(world.pushed[0].body, minutes.title);
  await call('chair', `/people/${U.kim}/remove`, 'POST', {}); world.pushed.length = 0; world.pushStatus = 410; await publish(minutes, { notify: true });
  assert.deepEqual(world.pushed.map((p) => p.user), [U.lee]); assert.equal(db.prepare('SELECT COUNT(*) n FROM mokdaehumun_push_devices').get().n, 0);
});
test('page shell carries no data or inline script and its assets are mapped', async () => {
  const html = await renderMokdaehumunMyPage().text(); assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)|<style|\son\w+=|010-/);
  for (const m of html.matchAll(/\/mokdaehumun\/assets\/[a-z.]+/g)) assert.ok(fs.existsSync(new URL('../space' + mokdaehumunAssetPath(m[0]), import.meta.url)), m[0]);
  assert.equal(mokdaehumunAssetPath('constructor'), ''); assert.doesNotMatch(read('space/mokdaehumun/my.js') + read('space/mokdaehumun/news.js'), /innerHTML|insertAdjacentHTML/);
  assert.match(read('customer-entry-worker.js'), /handleMokdaehumunChannel\(request, env, \{ ctx \}\)/);
});
test('every tab opens exactly one existing panel, only the first is open at start, and no link target is lost', async () => {
  const html = await renderMokdaeHumunPublicPage(new Request('https://ekodi.kr/mokdaehumun')).text();
  assert.match(html, /<html[^>]*data-ekodi-progressive-home="off"/); assert.match(html, /<header>.*data-ekodi-header-actions/);
  const panels = [...html.matchAll(/<section class="tab-panel" id="([a-z]+)"( hidden)?>/g)];
  assert.deepEqual(panels.map((m) => m[1]).sort(), MOKDAEHUMUN_TABS.map(([id]) => id).filter((id) => id[0] !== '/').sort()); assert.deepEqual(panels.filter((m) => !m[2]).map((m) => m[1]), ['news']);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.equal(html.split(`id="${id}"`).length, 2, id);
  const bar = html.slice(html.indexOf('id="mk-tabs"'), html.indexOf('</nav>'));
  assert.deepEqual([...bar.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]), ['새 소식', '행사 일정', '회의록', '사업현황', '사업예산', '라이브 방송', '조합 소개', '조합원 공간']);
  for (const id of ['news-list', 'minutes-list', 'event-list']) assert.equal(html.split(`id="${id}"`).length, 2, id);
});

test('최고관리자는 지난 일정에도 참석 응답을 대신 넣고 고치고 지운다', async () => {
  const { call, admit, publish, world } = setup(); await admit('kim', 'member');
  const e = await publish({ kind: 'event', title: '설명회', on: '2026-12-23', rsvp: true, audience: 'member' }), path = '/posts/' + e + '/rsvp';
  world.now += 3 * 86400000;
  assert.equal((await call('kim', path, 'POST', { userId: U.kim, answer: 'yes' })).status, 403); assert.equal((await call('siteadmin', path, 'POST', { userId: U.kim, answer: 'yes' })).status, 403);
  const answers = (r) => r.rsvp.map((x) => [x.user_id, x.answer]);
  assert.deepEqual(answers(await call('chair', path, 'POST', { userId: U.kim, answer: 'yes' })), [[U.kim, 'yes']]);
  assert.deepEqual(answers(await call('chair', path, 'POST', { userId: U.kim, answer: 'maybe' })), [[U.kim, 'maybe']]);
  assert.equal((await call('chair', path, 'POST', { userId: U.out, answer: 'yes' })).status, 404); assert.equal((await call('chair', path, 'POST', { userId: U.kim, answer: 'x' })).status, 400);
  assert.deepEqual(answers(await call('chair', path, 'POST', { userId: U.kim, answer: '' })), []);
});
