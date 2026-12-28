// META-PAGE-PICKER-001 (2026-12-28 소유자 승인): 고른 페이지만 이 사이트에 연결한다. 실제 서버 코드를 메모리 DB로 끝까지 돌린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
registerHooks({ resolve: (s, c, n) => s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class WorkerEntrypoint{}', shortCircuit: true } : n(s, c) });
const worker = (await import('../marketing-growth-worker.js')).default;
const BASE = 'https://ekodi.kr/marketing-connect-api';
const PAGES = [{ id: '575', name: '에코디비즈', access_token: 'tok-biz', instagram_business_account: { id: 'ig1', username: 'ekodibiz' } }, { id: '600', name: '에코디선교회', access_token: 'tok-mission' }];
function setup(pages = PAGES) {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE marketing_oauth_states(state TEXT PRIMARY KEY,provider,mode,subject_type,subject_key,actor_id,actor_email,return_url,created_at,expires_at,used_at);
  CREATE TABLE marketing_oauth_state_registry(state,registry_connection_id,created_at);
  CREATE TABLE marketing_oauth_connections(id INTEGER PRIMARY KEY,subject_type,subject_key,provider,resource_type,external_id,display_name,token_ciphertext,token_expires_at,scopes_json,status,metadata_json,last_check_at,last_error,created_at,updated_at,UNIQUE(subject_type,subject_key,provider,resource_type,external_id));
  CREATE TABLE marketing_publish_channels(id INTEGER PRIMARY KEY,subject_type,subject_key,provider,channel_type,display_name,external_account_id,credential_ref,status,config_json,last_check_at,last_error,created_at,updated_at,UNIQUE(subject_type,subject_key,provider,channel_type,external_account_id));
  INSERT INTO marketing_publish_channels(subject_type,subject_key,provider,channel_type,external_account_id,status,config_json) VALUES('tenant','ekodi-biz','facebook','page','575','active','{}'),('tenant','ekodi-church','facebook','page','575','paused','{"autoPublishEnabled":false}');`);
  const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => { db.prepare(sql).run(...args); return {}; } });
  const env = { META_APP_ID: '1', META_APP_SECRET: 'secret', PUBLIC_BASE_URL: BASE, ALLOWED_ORIGINS: 'https://ekodi.kr', DB: { prepare: (s) => stmt(s), batch: async (l) => { for (const x of l) await x.run(); } } };
  globalThis.fetch = async (u) => Response.json(String(u).includes('/oauth/access_token') ? { access_token: 'user-token', expires_in: 5000 } : String(u).includes('/me/accounts') ? { data: pages } : { data: [] });
  const begin = async (key) => {
    db.prepare("INSERT INTO marketing_oauth_states VALUES(?,'meta','publish','tenant',?,'a','a@e.kr','https://ekodi.kr/x/admin/publishing','',?,NULL)").run('st-' + key, key, new Date(Date.now() + 6e5).toISOString());
    const r = await worker.fetch(new Request(`https://ekodi.kr/oauth/meta/callback?code=c&state=st-${key}`), env); const html = await r.text();
    return { r, html, token: html.match(/name="token" value="([^"]*)"/)?.[1], sealed: html.match(/name="sealed" value="([^"]*)"/)?.[1] };
  };
  const pick = (p, ids, act = 'connect') => { const f = new URLSearchParams({ token: p.token, sealed: p.sealed, act }); ids.forEach((i) => f.append('page', i)); return worker.fetch(new Request('https://ekodi.kr/oauth/meta/select', { method: 'POST', headers: { origin: 'https://ekodi.kr' }, body: f }), env); };
  const linked = (key) => db.prepare("SELECT external_id FROM marketing_oauth_connections WHERE subject_key=? ORDER BY id").all(key).map((x) => x.external_id);
  return { db, begin, pick, linked };
}
test('승인 직후에는 아무것도 저장하지 않고 고르는 화면을 보이며, 토큰을 드러내지 않는다', async () => {
  const t = setup(), p = await t.begin('ekodimission');
  assert.equal(p.r.status, 200); assert.match(p.html, /에코디선교회/); assert.match(p.html, /다른 사이트에서 사용 중/); assert.doesNotMatch(p.html, /tok-|user-token| checked/);
  assert.match(p.r.headers.get('content-security-policy'), /frame-ancestors 'none'/); assert.deepEqual(t.linked('ekodimission'), []);
});
test('고른 페이지만 그 사이트에 연결되고, 같은 양식은 두 번 쓸 수 없다', async () => {
  const t = setup(), p = await t.begin('ekodimission'), r = await t.pick(p, ['600']);
  assert.equal(r.status, 302); assert.match(r.headers.get('location'), /ekodi_connect=success/); assert.deepEqual(t.linked('ekodimission'), ['600']);
  assert.match((await t.pick(p, ['575'])).headers.get('location'), /ekodi_connect=error/); assert.deepEqual(t.linked('ekodimission'), ['600']);
});
test('잘못 붙어 자동게시를 꺼 둔 페이지 하나만 보여도 자동으로 다시 연결하지 않는다', async () => {
  const t = setup([PAGES[0]]), p = await t.begin('ekodi-church');
  assert.doesNotMatch(p.html, / checked/); assert.deepEqual(t.linked('ekodi-church'), []);
});
test('고르지 않으면 다시 묻고, 취소하면 연결하지 않으며, 바꿔치기한 양식은 거절한다', async () => {
  const t = setup(), a = await t.begin('ekodimission'), b = await t.begin('cgma');
  const again = await t.pick(a, []); assert.equal(again.status, 400); assert.match(await again.text(), /하나 이상 골라 주세요/);
  assert.match((await t.pick({ token: a.token, sealed: b.sealed }, ['600'])).headers.get('location'), /ekodi_connect=error/);
  assert.match((await t.pick({ token: a.token, sealed: 'v1.x.y' }, ['600'])).headers.get('location'), /ekodi_connect=error/);
  assert.match((await t.pick(a, ['600'], 'cancel')).headers.get('location'), /ekodi_connect=error/);
  assert.deepEqual([...t.linked('ekodimission'), ...t.linked('cgma')], []);
});
test('승인한 페이지가 없으면 지금처럼 이유를 알린다', async () => assert.match(decodeURIComponent((await setup([]).begin('cgma')).r.headers.get('location')), /페이지를\+찾지\+못했습니다/));
