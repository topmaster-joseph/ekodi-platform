// CHANNEL-CENTER-UNIFIED-001: 채널 계정별 수정·삭제와 최고관리자의 등록 사이트 권한.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../marketing-publishing-worker.js';
import { resolveChannelAutomationSubject } from '../channel-automation-subject.js';
import { channelStatusRows, channelStatusBoardHtml } from '../channel-status-board-ui.js';

function d1(db) {
  const wrap = (sql, args = []) => ({
    bind: (...next) => wrap(sql, next.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v))),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) || null,
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare: (sql) => wrap(sql), batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
function setup() {
  const db = new DatabaseSync(':memory:');
  const table = (sql, name) => { const s = readFileSync(new URL('../migrations/' + sql, import.meta.url), 'utf8'); return s.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${name} \\([\\s\\S]*?\\n\\);`))[0]; };
  db.exec('PRAGMA foreign_keys=OFF;');
  for (const name of ['marketing_publish_channels', 'marketing_content_items', 'marketing_publication_jobs', 'marketing_publication_audit']) db.exec(table('0026_marketing_publication_queue.sql', name));
  for (const t of ['marketing_publish_channels', 'marketing_content_items', 'marketing_publication_jobs', 'marketing_publication_audit']) { try { db.exec(`ALTER TABLE ${t} ADD COLUMN workspace_id TEXT NOT NULL DEFAULT ''`); } catch {} }
  db.exec(table('0028_marketing_growth_connectors.sql', 'marketing_oauth_connections'));
  db.exec("CREATE TABLE channel_oauth_connections(id TEXT,owner_type TEXT,owner_key TEXT,credential_ciphertext TEXT,credential_iv TEXT,status TEXT,updated_at TEXT)");
  db.exec("CREATE TABLE channel_site_bindings(id INTEGER PRIMARY KEY,subject_type TEXT,subject_key TEXT,workspace_id TEXT,channel_id INTEGER,service_id TEXT,role TEXT,is_default INTEGER,auto_archive INTEGER,archive_category TEXT,priority INTEGER,enabled INTEGER,created_at TEXT,updated_at TEXT)");
  db.exec("CREATE TABLE customer_tenants(id INTEGER PRIMARY KEY,slug TEXT,name TEXT,status TEXT); INSERT INTO customer_tenants VALUES(1,'ekodi-church','에코디교회','active'),(2,'closedsite','닫힘','suspended')");
  const t = '2026-12-24T00:00:00Z';
  const ch = db.prepare("INSERT INTO marketing_publish_channels(id,subject_type,subject_key,provider,channel_type,display_name,external_account_id,credential_ref,status,config_json,created_at,updated_at) VALUES(?,'tenant',?,?,?,?,?,'','active','{}',?,?)");
  ch.run(1, 'ekodi-church', 'instagram', 'business', '교회 인스타', '111', t, t); ch.run(2, 'ekodi-church', 'youtube', 'video', '교회 유튜브', 'UC1', t, t); ch.run(3, 'cgma', 'instagram', 'business', '상인회', '111', t, t);
  const con = db.prepare("INSERT INTO marketing_oauth_connections(id,subject_type,subject_key,provider,resource_type,external_id,token_ciphertext,created_at,updated_at) VALUES(?,'tenant',?,'instagram','account','111','SECRET',?,?)");
  con.run(1, 'ekodi-church', t, t); con.run(2, 'cgma', t, t);
  const job = db.prepare("INSERT INTO marketing_publication_jobs(id,subject_type,subject_key,content_id,channel_id,scheduled_at,status,created_at,updated_at) VALUES(?,'tenant','ekodi-church',1,1,?,?,?,?)");
  job.run(1, t, 'scheduled', t, t); job.run(2, t, 'published', t, t);
  db.exec("INSERT INTO channel_site_bindings(subject_type,subject_key,channel_id,service_id) VALUES('tenant','ekodi-church',1,'church')");
  const env = { DB: d1(db), CONTROL_API: { fetch: async () => Response.json({ authenticated: true, email: 'owner@example.test', role: 'super_admin' }) } };
  const call = (method, path, body, site = 'ekodi-church') => worker.fetch(new Request(`https://ekodi.kr${path}?subject_type=tenant&subject_key=${site}`, { method, headers: { authorization: 'Bearer ' + 'a'.repeat(64), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env, {});
  return { db, env, call };
}

test('edit changes only the name and public link of that site channel', async () => {
  const { db, call } = setup();
  assert.equal((await call('PUT', '/v1/channels/1', { displayName: '에코디교회', publicUrl: 'https://www.instagram.com/ekodichurch/' })).status, 200);
  const row = db.prepare('SELECT display_name,config_json,status FROM marketing_publish_channels WHERE id=1').get();
  assert.equal(row.display_name, '에코디교회'); assert.equal(JSON.parse(row.config_json).publicUrl, 'https://www.instagram.com/ekodichurch/'); assert.equal(row.status, 'active');
  assert.equal((await call('PUT', '/v1/channels/1', { displayName: 'x', publicUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('PUT', '/v1/channels/1', { displayName: ' ' })).status, 400);
  assert.equal((await call('PUT', '/v1/channels/3', { displayName: '남의 채널' })).status, 404, 'other site channel');
});

test('delete cancels pending posts, wipes this site credential, keeps history and other sites', async () => {
  const { db, call } = setup();
  assert.equal((await call('DELETE', '/v1/channels/3')).status, 404, 'other site channel');
  assert.equal((await call('DELETE', '/v1/channels/1')).status, 200);
  assert.deepEqual(db.prepare('SELECT status FROM marketing_publication_jobs ORDER BY id').all().map((r) => r.status), ['cancelled', 'published']);
  assert.deepEqual(db.prepare('SELECT status,token_ciphertext AS t FROM marketing_oauth_connections ORDER BY id').all().map((r) => [r.status, r.t]), [['revoked', ''], ['active', 'SECRET']]);
  assert.equal(db.prepare('SELECT count(*) AS n FROM channel_site_bindings').get().n, 0);
  assert.equal((await call('DELETE', '/v1/channels/1')).status, 404, 'already deleted');
  assert.equal((await call('PUT', '/v1/channels/1/settings', { autoPublishEnabled: true })).status, 404, 'a deleted channel cannot be switched on');
  assert.equal(db.prepare("SELECT count(*) AS n FROM marketing_publication_audit WHERE action='channel_deleted'").get().n, 1);
});

test('super admin reaches registered sites without a directory row; suspended and unknown stay closed', async () => {
  const { env } = setup();
  const session = { id: 'admin:o', email: 'o', platformAdmin: true, adminRole: 'super_admin', contexts: [] };
  const central = { id: 'u', email: 'o', centralAdmin: true, contexts: [] };
  const member = { id: 'm', email: 'm', centralAdmin: false, contexts: [] };
  for (const actor of [session, central]) {
    const s = await resolveChannelAutomationSubject(env, actor, 'tenant', 'mnubiz');
    assert.equal(s.key, 'mnubiz'); assert.equal(s.writable, true);
    assert.equal(await resolveChannelAutomationSubject(env, actor, 'tenant', 'closedsite'), null);
    assert.equal(await resolveChannelAutomationSubject(env, actor, 'tenant', 'not-a-site'), null);
  }
  assert.equal(await resolveChannelAutomationSubject(env, member, 'tenant', 'mnubiz'), null, 'ordinary login is not widened');
});

test('board offers edit and delete per account; growth honours the shared site authority', () => {
  const html = channelStatusBoardHtml({ rows: channelStatusRows({ publishChannels: [{ id: 7, provider: 'youtube', display_name: '<b>', status: 'credentials_required', config_json: '{}' }] }), siteKey: 'cgma' });
  assert.match(html, /data-csb-edit="7"/); assert.match(html, /data-csb-delete="7"/); assert.doesNotMatch(html, /<b>/);
  assert.doesNotMatch(channelStatusBoardHtml({ rows: channelStatusRows({ publishChannels: [{ id: 7, provider: 'youtube', status: 'active' }] }), editable: false }), /data-csb-(edit|delete)/);
  const growth = readFileSync(new URL('../marketing-growth-worker.js', import.meta.url), 'utf8');
  assert.match(growth, /resolveChannelAutomationSubject\(env,actor,'tenant',params\.key\)/);
  assert.match(growth, /deleted_by_admin/);
});

// CHANNEL-DELETE-LIST-001 (2026-12-26): 삭제는 됐는데 사이트관리 화면이 읽는 /v1/automation 목록에는 「꺼짐」으로 다시 나오던 문제.
test('a deleted channel disappears from every list the site admin screen reads', () => {
  const src = readFileSync(new URL('../marketing-publishing-worker.js', import.meta.url), 'utf8');
  const lists = src.match(/FROM marketing_publish_channels WHERE subject_type=\? AND subject_key=\?[^`]{0,80}ORDER BY id DESC/g) || [];
  assert.ok(lists.length >= 2);
  for (const sql of lists) assert.match(sql, /removedAt/);
});
