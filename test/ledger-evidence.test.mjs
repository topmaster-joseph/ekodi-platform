import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleSheetLedgerAdmin } from '../sheet-ledger-admin.js';
import { EVIDENCE_MAX_BYTES, EVIDENCE_MAX_FILES, sniffImageType } from '../ledger-evidence.js';

// LEDGER-EVIDENCE-001: 교회·선교회 수입지출 원장의 내역마다 증빙 이미지를 붙인다.
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const HEADER = ['일자', '구분', '계정', '후원자·항목', '금액', '유형', '주기', '상태', '비고'];
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
function d1() {
  const sqlite = new DatabaseSync(':memory:');
  const st = (sql, v = []) => ({ bind: (...a) => st(sql, a), first: async () => sqlite.prepare(sql).get(...v) ?? null, all: async () => ({ results: sqlite.prepare(sql).all(...v) }), run: async () => sqlite.prepare(sql).run(...v) });
  return { sqlite, prepare: sql => st(sql), batch: async list => { for (const s of list) await s.run(); } };
}
function r2() {
  const store = new Map();
  return { store, put: async (k, v) => { store.set(k, new Uint8Array(v)); }, get: async k => store.has(k) ? { body: store.get(k) } : null, delete: async k => { store.delete(k); } };
}
function sheets(initial) {
  const values = initial.map(r => [...r]);
  const json = d => Response.json(d);
  const fetcher = async (url, init = {}) => {
    const u = new URL(url), method = init.method || 'GET';
    if (u.searchParams.get('fields')) return json({ sheets: [{ properties: { sheetId: 0, title: '원장', index: 0, gridProperties: { columnCount: 26 } } }] });
    if (u.pathname.endsWith(':batchUpdate')) { const r = JSON.parse(init.body).requests[0].deleteDimension.range; values.splice(r.startIndex, 1); return json({}); }
    if (method === 'PUT') {
      const [, col, row] = /!([A-Z])(\d+):/.exec(decodeURIComponent(u.pathname));
      JSON.parse(init.body).values[0].forEach((v, i) => { (values[row - 1] ||= [])[col.charCodeAt(0) - 65 + i] = v; });
      return json({});
    }
    return json({ values });
  };
  return { values, fetcher };
}
function setup(rows = [['2026-12-20', '지출', '활동비', '현수막', '220000', '거래', '', '', '']]) {
  const db = d1(), bucket = r2(), sheet = sheets([HEADER, ...rows]);
  const who = { role: 'tenant_admin', tenant: 'ekodimission' };
  const deps = { fetch: sheet.fetcher, sheetsAccess: async () => 'token', evidence: { db, bucket },
    supabaseJson: async path => path.includes('/auth/') ? { email: 'admin@ekodi.kr' } : [{ tenant: who.tenant, authorization_role: who.role }] };
  const call = (method, path, body, auth = true) => handleSheetLedgerAdmin(new Request(`https://ekodi.kr/x${path}`, { method, body, headers: { ...(auth ? { authorization: 'Bearer a.b.c' } : {}), ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}) } }), `/sheet-ledger/${path}`, deps);
  const view = async (org = 'ekodimission') => (await call('GET', `giving/${org}`)).json();
  const upload = (row, expect, bytes = JPG, org = 'ekodimission') => { const fd = new FormData(); fd.set('file', new Blob([bytes], { type: 'image/jpeg' }), 'a.jpg'); fd.set('expect', JSON.stringify(expect)); return call('POST', `giving/${org}/rows/${row}/evidence`, fd); };
  return { db, bucket, sheet, who, deps, call, view, upload };
}

test('내역에 이미지를 여러 장 올리고, 보고, 지운다', async () => {
  const t = setup();
  let v = await t.view();
  assert.equal(v.ledger.evidenceColumn, '증빙번호');
  assert.deepEqual(v.evidence, {});
  let res = await t.upload(2, v.rows[0].values);
  const first = await res.json();
  assert.equal(res.status, 201, JSON.stringify(first));
  assert.match(first.evidenceId, /^E\d{6}-[0-9a-f]{12}$/);
  assert.equal(t.sheet.values[0][9], '증빙번호', '원장 오른쪽 끝에 열을 더한다');
  assert.equal(t.sheet.values[1][9], first.evidenceId);
  assert.deepEqual(t.sheet.values[1].slice(0, 9), ['2026-12-20', '지출', '활동비', '현수막', '220000', '거래', '', '', ''], '기존 값은 그대로');
  v = await t.view();
  res = await t.upload(2, v.rows[0].values);
  assert.equal((await res.json()).items.length, 2);
  const img = await t.call('GET', `giving/ekodimission/evidence/${first.items[0].id}`);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  assert.match(img.headers.get('cache-control'), /private, no-store/);
  assert.deepEqual(new Uint8Array(await img.arrayBuffer()), JPG);
  res = await t.call('DELETE', `giving/ekodimission/evidence/${first.items[0].id}`);
  assert.equal((await res.json()).items.length, 1);
  assert.equal(t.bucket.store.size, 1);
  assert.equal((await t.call('GET', `giving/ekodimission/evidence/${first.items[0].id}`)).status, 404);
  assert.equal(t.db.sqlite.prepare('SELECT deleted_by FROM ledger_evidence WHERE deleted_at IS NOT NULL').get().deleted_by, 'admin@ekodi.kr');
});

test('내역을 고치거나 위 행이 지워져도 증빙은 같은 내역을 따라간다', async () => {
  const t = setup([['2026-12-19', '수입', '후원', '사랑의연탄봉사 팀', '300000', '거래', '', '', ''], ['2026-12-20', '지출', '활동비', '현수막', '220000', '거래', '', '', '']]);
  const { evidenceId } = await (await t.upload(3, (await t.view()).rows[1].values)).json();
  let rows = (await t.view()).rows;
  // 화면이 증빙번호를 빼거나 바꿔 보내도 원래 번호를 지킨다.
  let res = await t.call('PUT', 'giving/ekodimission/rows/3', JSON.stringify({ values: { ...rows[1].values, 금액: '230000', 증빙번호: 'E261226-1234561234567' }, expect: rows[1].values }));
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  rows = (await t.view()).rows;
  await t.call('DELETE', 'giving/ekodimission/rows/2', JSON.stringify({ expect: rows[0].values }));
  const v = await t.view();
  assert.equal(v.rows[0].values.금액, '230000');
  assert.equal(v.rows[0].values.증빙번호, evidenceId);
  assert.equal(v.evidence[evidenceId].length, 1);
});

test('숫자만으로 된 증빙번호도 주민등록번호로 오인하지 않고, 새 내역은 번호 없이 시작한다', async () => {
  const t = setup();
  t.sheet.values[0][9] = '증빙번호'; t.sheet.values[1][9] = 'E261226-123456712345';
  const row = (await t.view()).rows[0];
  assert.equal((await t.call('PUT', 'giving/ekodimission/rows/2', JSON.stringify({ values: { ...row.values, 비고: '수정' }, expect: row.values }))).status, 200);
  assert.equal(t.sheet.values[1][9], 'E261226-123456712345');
  const made = await (await t.call('POST', 'giving/ekodimission/rows', JSON.stringify({ values: { ...row.values } }))).json();
  assert.equal(made.rows.at(-1).values.증빙번호, '', '다른 내역의 번호를 베껴 오지 않는다');
});

test('그 기관의 사이트 관리자만 올리고 볼 수 있다', async () => {
  const t = setup();
  const row = (await t.view()).rows[0].values;
  const { items } = await (await t.upload(2, row)).json();
  const path = `giving/ekodimission/evidence/${items[0].id}`;
  assert.equal((await t.call('GET', path, undefined, false)).status, 401);
  t.who.role = 'member';
  assert.equal((await t.call('GET', path)).status, 403);
  assert.equal((await t.upload(2, row)).status, 403);
  t.who.role = 'tenant_admin'; t.who.tenant = 'ekodi-church';
  assert.equal((await t.call('GET', path)).status, 403, '교회 관리자는 선교회 증빙을 못 본다');
  assert.equal((await t.call('GET', `giving/ekodichurch/evidence/${items[0].id}`)).status, 404, '교회 원장 주소로도 선교회 증빙은 나오지 않는다');
  assert.equal((await t.call('DELETE', `giving/ekodichurch/evidence/${items[0].id}`)).status, 404);
  assert.equal(t.bucket.store.size, 1);
});

test('이미지가 아니거나 크거나 장수를 넘거나 원장이 바뀌었으면 아무것도 저장하지 않는다', async () => {
  const t = setup();
  const row = (await t.view()).rows[0].values;
  assert.equal((await t.upload(2, row, new TextEncoder().encode('<svg onload=alert(1)>'))).status, 422);
  const big = new Uint8Array(EVIDENCE_MAX_BYTES + 1); big.set(JPG);
  assert.equal((await t.upload(2, row, big)).status, 422);
  assert.equal((await t.upload(2, { ...row, 금액: '1' })).status, 409);
  assert.equal(t.bucket.store.size, 0);
  assert.equal(t.sheet.values[1][9], undefined);
  for (let i = 0; i < EVIDENCE_MAX_FILES; i += 1) assert.equal((await t.upload(2, (await t.view()).rows[0].values)).status, 201);
  assert.equal((await t.upload(2, (await t.view()).rows[0].values)).status, 422);
  assert.equal(t.bucket.store.size, EVIDENCE_MAX_FILES);
  assert.equal(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
});

test('증빙 저장소가 멈춰도 원장은 열리고, 명부에는 증빙이 없다', async () => {
  const t = setup();
  t.deps.evidence = { db: { batch: async () => { throw new Error('down'); }, prepare: () => ({}) }, bucket: t.bucket };
  const v = await t.view();
  assert.equal(v.rows.length, 1); assert.equal(v.evidence, null);
  t.deps.evidence = undefined;
  assert.equal((await t.upload(2, v.rows[0].values)).status, 503);
  assert.equal(await t.call('POST', 'roster/ekodimission/rows/2/evidence', new FormData()), null);
});

test('화면 연결: 공통 모듈 배포 목록, 상인회는 수입 내역에도 증빙 버튼', () => {
  assert.ok(read('scripts/build.mjs').includes("'ledger-evidence-ui.js'"));
  assert.ok(read('site-worker.js').includes("'/ledger-evidence-ui.js'"));
  assert.ok(read('sheet-ledger-admin-ui.js').includes("import(EVIDENCE_UI)"));
  assert.match(read('google-drive-storage-control.js'), /evidence:\{ db:env\.DB, bucket:env\.R2_BUCKET \}/);
  assert.match(read('cgma-accounting-ui.js'), /\['out', 'in'\]\.includes\(entry\.direction\)/);
  assert.ok(!read('giving-ledger.js').includes('증빙번호'), '공개 회계공지에는 증빙번호를 내보내지 않는다');
});
