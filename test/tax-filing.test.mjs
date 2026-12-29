import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { handleTaxFiling, isTaxFilingPath } from '../tax-filing-api.js';
import { crc32, currentPeriod, deadlines, fileKind, hasResidentNumber, recentPeriods, taxFilingSet, weekdayDue } from '../tax-filing-core.js';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
import { storeAdminScript, storeAdminCanAccess, storeAdminPage } from '../store-admin-engine.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const enc = (t) => new TextEncoder().encode(t);
const PDF = enc('%PDF-1.7 sample');
function world() {
  const db = new DatabaseSync(':memory:');
  db.exec(read('migrations/202611091100_workspace_documents.sql')); db.exec(read('migrations/202612291600_tax_filing.sql'));
  const stmt = (sql, binds = []) => ({ bind: (...b) => stmt(sql, b), first: async () => db.prepare(sql).get(...binds) ?? null, all: async () => ({ results: db.prepare(sql).all(...binds) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...binds).changes) } }) });
  const map = new Map();
  const get = async (k) => (map.has(k) ? { body: new Blob([map.get(k)]).stream(), arrayBuffer: async () => new Uint8Array(map.get(k)).buffer } : null);
  return { db, map, env: { DB: { prepare: (sql) => stmt(sql) }, WORKSPACE_DOCUMENT_FILES: { put: async (k, v) => { map.set(k, new Uint8Array(v)); }, get, head: async (k) => (map.has(k) ? {} : null), delete: async (k) => { map.delete(k); } } } };
}
const allow = (tenant) => async (_r, _e, o) => (o.tenantSlug === tenant ? { ok: true, scope: 'tenant', email: 'a@x' } : { ok: false, status: 403 });
const deny = async () => ({ ok: false, status: 401 });
const HEAD = { origin: 'https://ekodi.kr', 'x-ekodi-doc-request': '1' };
const call = (env, path, init = {}, who = allow('pizzamaru')) => handleTaxFiling(new Request('https://ekodi.kr/api/tax-filing' + path, init), env, { resolveAuthority: who });
const post = (env, path, body, who) => call(env, path, { method: 'POST', headers: { ...HEAD, 'content-type': 'application/json' }, body: JSON.stringify(body) }, who);
const upload = (env, site, slot, name, bytes, who, note = '', headers = HEAD) => { const f = new FormData(); f.set('period', '2026-2'); f.set('slot', slot); f.set('note', note); f.set('file', new File([bytes], name)); return call(env, `/${site}/files`, { method: 'POST', headers, body: f }, who); };

test('period, weekend deadlines, file kinds and resident numbers', () => {
  assert.equal(currentPeriod('2026-12-29'), '2026-2'); assert.equal(currentPeriod('2027-01-10'), '2026-2'); assert.equal(currentPeriod('2027-02-01'), '2027-1'); assert.equal(currentPeriod('2027-08-01'), '2027-2');
  assert.deepEqual(recentPeriods('2026-12-29', 3), ['2026-2', '2026-1', '2025-2']);
  assert.deepEqual(deadlines('2026-2').map((d) => d.due), ['2027-01-25', '2027-01-11']);
  assert.equal(weekdayDue('2026-07-25'), '2026-07-27');
  assert.equal(fileKind('a.pdf', PDF.buffer).mime, 'application/pdf'); assert.equal(fileKind('a.pdf', enc('hello').buffer), null); assert.equal(fileKind('a.html', PDF.buffer), null); assert.equal(fileKind('a.constructor', PDF.buffer), null);
  assert.equal(hasResidentNumber('홍길동 900101-1234567'), true); assert.equal(hasResidentNumber('578-11-00815 / 010-1234-5678'), false);
  assert.equal(crc32(enc('123456789')), 0xcbf43926);
});

test('Jadam and Pizzamaru share one box; EKODIBIZ is separate and never crosses', async () => {
  assert.equal(taxFilingSet('jadam'), taxFilingSet('pizzamaru')); assert.notEqual(taxFilingSet('ekodibiz'), taxFilingSet('pizzamaru')); assert.equal(taxFilingSet('constructor'), null);
  const { env } = world(); const biz = allow('ekodi-biz');
  const { id } = await (await upload(env, 'jadam', 'pos', '자담 포스.pdf', PDF)).json();
  const pizza = await (await call(env, '/pizzamaru?period=2026-2')).json();
  assert.equal(pizza.slots.find((s) => s.key === 'pos').files[0].id, id); assert.equal(pizza.ready, 1);
  assert.equal((await (await call(env, '/ekodibiz?period=2026-2', {}, biz)).json()).fileCount, 0);
  assert.equal((await call(env, `/ekodibiz/files/${id}`, {}, biz)).status, 404);
  assert.equal((await call(env, '/pizzamaru', {}, biz)).status, 403); assert.equal((await call(env, '/pizzamaru', {}, deny)).status, 401); assert.equal((await call(env, '/yogurt')).status, 404);
  const bbq = allow('bbqcg'); assert.notEqual(taxFilingSet('bbqcg'), taxFilingSet('pizzamaru'));
  assert.equal((await (await call(env, '/bbqcg?period=2026-2', {}, bbq)).json()).fileCount, 0); assert.equal((await call(env, `/bbqcg/files/${id}`, {}, bbq)).status, 404);
  assert.equal((await call(env, '/bbqcg')).status, 403); assert.equal((await call(env, '/pizzamaru', {}, bbq)).status, 403);
  const file = await call(env, `/pizzamaru/files/${id}`); assert.deepEqual(new Uint8Array(await file.arrayBuffer()), PDF); assert.match(file.headers.get('content-disposition'), /^attachment/);
});

test('uploads refuse foreign origins, disguised files and resident numbers', async () => {
  const { env, map } = world();
  assert.equal((await upload(env, 'pizzamaru', 'pos', 'a.pdf', PDF, undefined, '', { origin: 'https://evil.example', 'x-ekodi-doc-request': '1' })).status, 403);
  assert.equal((await upload(env, 'pizzamaru', 'pos', 'a.pdf', PDF, undefined, '', {})).status, 403);
  assert.equal((await upload(env, 'pizzamaru', 'pos', 'a.xlsx', enc('no'))).status, 415);
  assert.equal((await upload(env, 'pizzamaru', 'consent', 'a.pdf', PDF)).status, 400);
  assert.equal((await upload(env, 'pizzamaru', 'payroll', 'p.csv', enc('이름,번호\n가,900101-1234567'))).status, 422);
  assert.equal(map.size, 0);
});

test('one link delivers the same files and a real ZIP, and stops when revoked or expired', async () => {
  const { env, db, map } = world();
  map.set('workspace/pizzamaru/documents/r.pdf', PDF);
  db.prepare("INSERT INTO workspace_documents (id,tenant_slug,doc_type,file_key,file_name,content_type,size_bytes,created_at,updated_at) VALUES ('wdoc-00000000-0000-0000-0000-000000000001','pizzamaru','사업자등록증','workspace/pizzamaru/documents/r.pdf','등록증.pdf','application/pdf',15,'2026','2026'),('wdoc-00000000-0000-0000-0000-000000000002','pizzamaru','신분증','workspace/pizzamaru/documents/r.pdf','신분증.pdf','application/pdf',15,'2026','2026')").run();
  const csv = enc('\ufeff날짜,매출\n2026-07-01,1000');
  await upload(env, 'pizzamaru', 'baemin', '매출<b>.csv', csv); await upload(env, 'jadam', 'baemin', '매출<b>.csv', csv);
  const share = await (await post(env, '/pizzamaru/shares', { period: '2026-2', days: 99 })).json(); assert.equal(share.days, 14);
  const path = new URL(share.url).pathname.replace('/api/tax-filing', '');
  const page = await call(env, path, {}, deny), html = await page.text();
  assert.equal(page.status, 200); assert.match(html, /등록증\.pdf/); assert.doesNotMatch(html, /신분증|<b>|<script/); assert.match(page.headers.get('x-robots-tag'), /noindex/);
  assert.equal((await call(env, `${path}/files/wdoc-00000000-0000-0000-0000-000000000002`, {}, deny)).status, 404);
  const zip = await call(env, path + '/zip', {}, deny), bytes = Buffer.from(await zip.arrayBuffer());
  assert.equal(String(bytes.length), zip.headers.get('content-length'));
  const at = join(mkdtempSync(join(tmpdir(), 'tax-')), 'a.zip'); writeFileSync(at, bytes);
  const names = JSON.parse(execFileSync('python3', ['-c', 'import zipfile,json,sys\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nprint(json.dumps(z.namelist()))', at]).toString());
  assert.deepEqual(names, ['02_사업자등록증/등록증.pdf', '04_배달의민족 신고자료/매출_b_.csv', '04_배달의민족 신고자료/매출_b__2.csv']);
  assert.equal(db.prepare('SELECT access_count n FROM tax_filing_shares').get().n, 1);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM tax_filing_shares').all()), new RegExp(path.split('/')[2]));
  await post(env, '/pizzamaru/shares/revoke', { period: '2026-2' });
  for (const p of [path, path + '/zip']) assert.equal((await call(env, p, {}, deny)).status, 404);
  const again = new URL((await (await post(env, '/pizzamaru/shares', { period: '2026-2' })).json()).url).pathname.replace('/api/tax-filing', '');
  db.exec("UPDATE tax_filing_shares SET expires_at='2020-01-01T00:00:00Z'"); assert.equal((await call(env, again, {}, deny)).status, 404);
});

test('removed files leave the list and marks count as ready', async () => {
  const { env, map } = world(); const { id } = await (await upload(env, 'pizzamaru', 'cash', 'c.pdf', PDF)).json();
  assert.equal((await post(env, `/pizzamaru/files/${id}/remove`, {})).status, 200); assert.equal(map.size, 1);
  await post(env, '/pizzamaru/marks', { period: '2026-2', slot: 'yogiyo', mark: 'na' }); await post(env, '/pizzamaru/marks', { period: '2026-2', slot: 'consent', mark: 'done' });
  assert.equal((await post(env, '/pizzamaru/marks', { period: '2026-2', slot: 'consent', mark: 'na' })).status, 400);
  const d = await (await call(env, '/pizzamaru?period=2026-2')).json(); assert.equal(d.ready, 2); assert.equal(d.fileCount, 0);
  assert.equal((await post(env, '/pizzamaru/shares', { period: '2026-2' })).status, 409);
});

test('the tab is in both site menus for managers only, and the screens load the shared module', async () => {
  const keys = (key, root, role) => (siteAdminHubMenuForSite(key, { role, canManage: true, adminRoot: root, workspaceAdmin: key === 'ekodi-biz' })?.groups || []).flatMap((g) => g.items);
  assert.equal(keys('pizzamaru', '/pizzamaru/admin', 'tenant_admin').find((i) => i.key === 'tax-filing').href, '/pizzamaru/admin/tax-filing?embed=my');
  assert.equal(keys('ekodi-biz', '/ekodibiz/admin', 'tenant_admin').find((i) => i.key === 'tax-filing').href, '/ekodibiz/admin/tax-filing?embed=my');
  assert.equal(keys('bbqcg', '/bbqcg/admin', 'tenant_admin').find((i) => i.key === 'tax-filing').href, '/bbqcg/admin/tax-filing?embed=my'); assert.ok(!keys('bbqcg', '/bbqcg/admin', 'store_staff').some((i) => i.key === 'tax-filing')); assert.ok(!keys('yogurt', '/yogurt/admin', 'tenant_admin').some((i) => i.key === 'tax-filing')); assert.ok(!keys('pizzamaru', '/pizzamaru/admin', 'store_staff').some((i) => i.key === 'tax-filing'));
  assert.equal(storeAdminCanAccess('store_staff', 'tax-filing'), false); assert.equal(storeAdminCanAccess('tenant_admin', 'tax-filing'), true);
  new Function('return async()=>{' + (await storeAdminScript().text()) + '}');
  assert.match(await storeAdminPage({ slug: 'jadam', name: '자담', pathname: '/jadam/admin/tax-filing' }).text(), /세금신고/);
  assert.match(read('workspace-admin-page.js'), /section==='tax-filing'\)return taxFilingAdmin\(\)/);
  assert.match(read('customer-entry-worker.js'), /isTaxFilingPath\(path\)/); assert.equal(isTaxFilingPath('/api/tax-filingx'), false);
  const js = await (await call({}, '/app.js')).text(); assert.match(js, /export\{mount as mountTaxFiling\}/); assert.doesNotMatch(js, /style="/);
});

test('the site bundler never tries to resolve the runtime screen module as a local file', () => {
  // 2026-12-29 배포 실패: 글자 그대로의 import('/api/…')는 Worker 묶음 단계에서 로컬 파일로 해석돼 빌드가 멈춘다.
  for (const file of ['store-admin-engine.js', 'workspace-admin-page.js']) {
    assert.match(read(file), /import\(location\.origin\+'\/api\/tax-filing\/app\.js/);
    assert.doesNotMatch(read(file), /import\(\s*['"`]\/api\//);
  }
});

test('a store owner known only to the store ledger can open that store box; blocked or foreign accounts cannot', async () => {
  const { env, db } = world();
  db.exec("CREATE TABLE customer_tenants (id INTEGER, slug TEXT); CREATE TABLE customer_access_grants (tenant_id INTEGER, email TEXT, enabled INTEGER, expires_at TEXT); INSERT INTO customer_tenants VALUES (1,'pizzamaru'),(2,'bbqcg'),(3,'ekodi-biz')");
  db.exec(read('migrations/' + readdirSync(new URL('../migrations/', import.meta.url)).find((f) => read('migrations/' + f).includes('CREATE TABLE IF NOT EXISTS site_access_rules') || read('migrations/' + f).includes('access_matrix_rules'))));
  const asked = [], options = { resolveAuthority: async () => ({ ok: false, status: 403 }), principal: async () => ({ email: 'owner@x' }), fetch: async (_u, o) => { const slug = JSON.parse(o.body).p_slug; asked.push(slug); return new Response('{}', { status: slug === 'pizzamaru' ? 200 : 403 }); } };
  const open = (site) => handleTaxFiling(new Request('https://ekodi.kr/api/tax-filing/' + site, { headers: { authorization: 'Bearer t' } }), env, options);
  assert.equal((await open('pizzamaru')).status, 200); assert.equal((await open('bbqcg')).status, 403); assert.equal((await open('ekodibiz')).status, 403);
  assert.deepEqual(asked, ['pizzamaru', 'bbqcg']);
  db.exec("INSERT INTO customer_access_grants VALUES (1,'owner@x',0,NULL)"); assert.equal((await open('pizzamaru')).status, 403);
});
