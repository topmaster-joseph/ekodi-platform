// THREADS-MOBILE-CONNECT-001 · ADMIN-SITE-REAL-SCREEN-001 · CHANNEL-SHARED-HOLD-001 (2026-12-27 소유자 신고)
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { applyPlatformSecurityHeaders } from '../platform-security-policy.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const framed = (path, h = {}) => applyPlatformSecurityHeaders(new Response('<html>', { headers: { 'content-type': 'text/html', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'" } }), new Request('https://ekodi.kr' + path, { headers: { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'same-origin', ...h } }));

test('실제 사이트관리 화면은 최고관리자 화면 안에서만 프레임으로 열린다', () => {
  for (const p of ['/ekodichurch/my/?tab=site&embed=admin', '/ekodimission/my/?tab=site&admin=publishing&embed=admin', '/ekodibiz/?view=my&tab=site&embed=admin', '/ekodibiz/trade/?view=my&tab=site&embed=admin']) {
    const r = framed(p); assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN', p); assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  }
  for (const [p, h] of [['/ekodichurch/my/?tab=site'], ['/ekodichurch/my/?embed=admin'], ['/ekodichurch/?tab=site&embed=admin'], ['/auth/my/?tab=site&embed=admin'], ['/ekodichurch/my/?tab=site&embed=admin', { 'sec-fetch-site': 'cross-site' }], ['/ekodichurch/my/?tab=site&embed=admin', { 'sec-fetch-dest': 'document' }]])
    assert.equal(framed(p, h).headers.get('x-frame-options'), 'DENY', p);
});
test('Threads 승인은 휴대폰에서 새 창 없이 브라우저 주소로 열고, 실패한 창은 사유를 보이며 남는다', () => {
  const g = read('marketing-growth-worker.js'), w = read('workspace-admin-page.js');
  assert.match(g, /https:\/\/www\.threads\.com\/oauth\/authorize\//); assert.match(g, /url\.hash = 'weblink'/);
  assert.match(w, /if\(!popup&&!sameTab\)popup=window\.open/); assert.match(w, /if\(callbackOk\)setTimeout\(\(\)=>window\.close\(\),120\)/);
});
test('교회에 잘못 붙은 에코디비즈 채널만 자동게시가 꺼진다', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE marketing_publish_channels(id INTEGER,subject_type,subject_key,provider,display_name,status,config_json,updated_at);
  CREATE TABLE marketing_publication_jobs(id INTEGER,subject_type,subject_key,channel_id,status,updated_at);
  INSERT INTO marketing_publish_channels VALUES(1,'tenant','ekodi-church','facebook','에코디비즈','active','{"autoPublishEnabled":true,"oauthConnectionId":7}',''),(2,'tenant','ekodi-church','instagram','@ekodibiz','active','{}',''),(3,'tenant','ekodi-church','youtube','에코디교회','active','{"autoPublishEnabled":true}',''),(4,'tenant','ekodi-biz','facebook','에코디비즈','active','{"autoPublishEnabled":true}','');
  INSERT INTO marketing_publication_jobs VALUES(1,'tenant','ekodi-church',1,'scheduled',''),(2,'tenant','ekodi-church',1,'published',''),(3,'tenant','ekodi-church',3,'scheduled',''),(4,'tenant','ekodi-biz',4,'scheduled','')`);
  db.exec(read('migrations/202612272130_church_unintended_meta_autopost_off.sql'));
  const c = db.prepare('SELECT status,config_json FROM marketing_publish_channels ORDER BY id').all();
  assert.deepEqual(c.map((x) => x.status), ['paused', 'paused', 'active', 'active']);
  assert.deepEqual(JSON.parse(c[0].config_json), { autoPublishEnabled: false, oauthConnectionId: 7, autoPublishSource: 'manual' });
  assert.deepEqual(db.prepare('SELECT status FROM marketing_publication_jobs ORDER BY id').all().map((x) => x.status), ['cancelled', 'published', 'scheduled', 'scheduled']);
});
