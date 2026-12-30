import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { latestDocumentIds, safeSourceUrl, WORKSPACE_DOCUMENT_TYPES } from '../workspace-documents-api.js';
import { channelConnectGuideModel, channelIdFromAddress } from '../channel-connect-guide-ui.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SEED = read('migrations/202612302330_ekodibiz_cert_and_kakao_channel.sql');
function db({ tenant = true } = {}) {
  const d = new DatabaseSync(':memory:');
  d.exec(read('migrations/202611091100_workspace_documents.sql'));
  d.exec(read('migrations/0083_external_account_control_center.sql'));
  d.exec('CREATE TABLE customer_tenants (id INTEGER PRIMARY KEY, slug TEXT, name TEXT, status TEXT)');
  if (tenant) d.exec("INSERT INTO customer_tenants VALUES (7,'ekodi-biz','에코디비즈','active')");
  return d;
}

test('certificate is filed once under 증명서 so the registration certificate keeps its own latest mark', () => {
  const d = db(); d.exec(SEED); d.exec(SEED);
  const rows = d.prepare("SELECT * FROM workspace_documents WHERE tenant_slug='ekodi-biz'").all();
  assert.equal(rows.length, 1);
  assert.ok(WORKSPACE_DOCUMENT_TYPES.includes(rows[0].doc_type));
  assert.equal(safeSourceUrl(rows[0].source_url), rows[0].source_url);
  const older = { id: 'reg', doc_type: '사업자등록증', holder: '에코디비즈', issued_on: '2026-07-01', created_at: '1' };
  assert.deepEqual([...latestDocumentIds([older, ...rows])].sort(), ['reg', rows[0].id].sort());
});

test('kakao channel is registered once and the channel screen reads it as done', () => {
  const d = db(); d.exec(SEED); d.exec(SEED);
  const rows = d.prepare('SELECT * FROM external_account_connections').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].workspace_id, '7');
  assert.equal(rows[0].provider_account_id, channelIdFromAddress('kakao_channel', 'https://pf.kakao.com/_RjyxhG'));
  assert.equal(d.prepare('SELECT count(*) n FROM external_account_audit').get().n, 1);
  const model = channelConnectGuideModel({ accounts: [{ channel: 'kakao_channel', status: rows[0].status, displayName: rows[0].display_name, providerAccountId: rows[0].provider_account_id }] });
  assert.equal(model.items.find(i => i.id === 'kakao_channel').state, 'done');
});

test('an existing registration or a missing tenant is left alone', () => {
  const d = db();
  d.exec("INSERT INTO external_account_connections (id,workspace_slug,provider,service_key,provider_account_id,display_name,created_by_user_id,created_by_email,created_at,updated_at) VALUES ('mine','ekodi-biz','kakao','channel','_RjyxhG','직접 등록','u','e','1','1')");
  d.exec(SEED);
  assert.deepEqual(d.prepare('SELECT id,display_name FROM external_account_connections').all().map(r => ({ ...r })), [{ id: 'mine', display_name: '직접 등록' }]);
  assert.equal(d.prepare('SELECT count(*) n FROM external_account_audit').get().n, 0);
  const none = db({ tenant: false }); none.exec(SEED);
  assert.equal(none.prepare('SELECT count(*) n FROM external_account_connections').get().n, 0);
});

test('public repository carries no identity numbers, issue numbers or emails', () => {
  assert.doesNotMatch(SEED, /\d{6}-[\d*]{7}|\d{4}-\d{3}-\d{4}-\d{3}|\d{3}-\d{2}-\d{5}|@/);
});
