import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaAccounting } from '../cgma-accounting-control.js';

// 원본 시트 형식(세부내역2026: 7행~ A일자·B구분·C항목·D내역·H금액·I잔액 수식 / 예결산2026: 통장현황·수입예산·지출예산 블록)을
// 흉내 내는 가짜 Google Sheets. 값 읽기·쓰기와 행 추가·삭제만 다룬다.
const BASE = '/api/control/storage/google';
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/TESTSHEET-not-real-0123456789/edit';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers:{ 'content-type':'application/json' } });

function d1() {
  const sqlite = new DatabaseSync(':memory:');
  const statement = (sql, params = []) => ({
    bind: (...next) => statement(sql, next),
    async first() { return sqlite.prepare(sql).get(...params) || null; },
    async all() { return { results:sqlite.prepare(sql).all(...params) }; },
    async run() { const r = sqlite.prepare(sql).run(...params); return { meta:{ changes:Number(r.changes) } }; },
  });
  return { prepare:sql => statement(sql), async batch(list) { sqlite.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } };
}

function fakeSheet() {
  const tabs = { '세부내역2026':[], '예결산2026':[] };
  const put = (tab, row, col, values) => { const t = tabs[tab]; t[row-1] = t[row-1] || []; values.forEach((v, i) => { t[row-1][col+i] = v; }); };
  put('세부내역2026', 6, 0, ['일자','구분','항목','통장기록 및 세부내역','','','','금액','잔액']);
  put('세부내역2026', 7, 0, [251231,'-','','전년도','','','',2347412,2347412]);
  put('세부내역2026', 8, 0, [260105,'수입','기존회비','가게A','','','',60000,'=if(B8="", ,I7+H8)']);
  put('세부내역2026', 9, 0, [260107,'지출','홍보비','현수막','','','',-104000,'=if(B9="", ,I8+H9)']);
  for (let r = 10; r <= 369; r++) put('세부내역2026', r, 8, [`=if(B${r}="", ,I${r-1}+H${r})`]);
  const b = [
    ['2026년 청계면상인회 예산 및 결산'], [], ['0. 통장현황','용도','은행명','계좌번호','','잔액','비고'],
    ['','수입금 계좌','신한','100 000 000000','','','회비'], ['','적립금 계좌','신협','131 000 000000','',12615,'역량강화'],
    ['1. 수입예산','','','','','','기준일자 : '], ['항목','산출근거 (내역)','','','','','2026년\n예산액(원)','2026년\n수입액(원)','비고'], [],
    ['이월금','2025년 결산 잔액','','','','',2347412,'=SUMIF(x)'], ['기존회비','50명×6만원','','','','',3000000,'=SUMIF(x)'], ['합계','','','','','','=SUM(G9:G10)','=SUM(H9:H10)'],
    [], ['2. 지출예산','','','','','','기준일자 : '], ['항목','산출근거 (내역)','','','','','예산','지출','비고'], [],
    ['홍보비','현수막','','','','',600000,'=SUMIF(x)'], ['회의비','다과','','','','',500000,'=SUMIF(x)'], ['합계','','','','','','=SUM(G16:G17)','=SUM(H16:H17)'],
  ];
  b.forEach((row, i) => put('예결산2026', i + 1, 0, row));
  const parse = a1 => { const m = /^'(.+)'!([A-Z])(\d+)(?::([A-Z])(\d+))?$/.exec(a1); return { tab:m[1].replaceAll("''","'"), c0:m[2].charCodeAt(0)-65, r0:+m[3], c1:(m[4]||m[2]).charCodeAt(0)-65, r1:+(m[5]||m[3]) }; };
  const log = [];
  const fetcher = async (url, init = {}) => {
    const u = new URL(url); const path = decodeURIComponent(u.pathname);
    if (u.searchParams.get('fields')) return json({ sheets:Object.keys(tabs).map((title, i) => ({ properties:{ title, sheetId:i + 1 } })) });
    if (path.endsWith('/values:batchGet')) return json({ valueRanges:u.searchParams.getAll('ranges').map(a1 => { const r = parse(a1); const rows = [];
      for (let i = r.r0; i <= Math.min(r.r1, tabs[r.tab].length); i++) rows.push(((tabs[r.tab][i-1]) || []).slice(r.c0, r.c1 + 1).map(v => typeof v === 'string' && v.startsWith('=') ? 0 : v ?? ''));
      return { range:a1, values:rows }; }) });
    const body = JSON.parse(init.body || '{}'); log.push({ path, body });
    if (path.endsWith('/values:batchUpdate')) { for (const d of body.data) { const r = parse(d.range); d.values.forEach((row, i) => put(r.tab, r.r0 + i, r.c0, row)); } return json({}); }
    if (path.endsWith(':batchUpdate')) { for (const q of body.requests) { const t = tabs['예결산2026'];
      if (q.insertDimension) t.splice(q.insertDimension.range.startIndex, 0, ...Array.from({ length:q.insertDimension.range.endIndex - q.insertDimension.range.startIndex }, () => []));
      if (q.deleteDimension) t.splice(q.deleteDimension.range.startIndex, q.deleteDimension.range.endIndex - q.deleteDimension.range.startIndex); } return json({}); }
    throw new Error('unexpected ' + url);
  };
  return { tabs, fetcher, log, put };
}

function harness() {
  const db = d1(); const sheet = fakeSheet();
  const deps = { base:BASE, json, adminSession:async () => ({ response:json({}, 403) }),
    supabaseJson:async path => path.startsWith('/auth') ? { id:'u', email:'chongmu@cgma.kr' } : [{ tenant:'cheonggye', tenant_id:'x', authorization_role:'admin' }],
    workspaceSlugs:new Set(['cheonggye']), adminRoles:new Set(['admin']), fetch:sheet.fetcher, sheetsAccess:async () => 'token' };
  const call = async (method, path = '', body) => { const res = await handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting${path}?year=2026`, { method, headers:{ authorization:'Bearer a.b.c', 'content-type':'application/json' }, body:body ? JSON.stringify(body) : undefined }), {}, deps); return { status:res.status, body:await res.json() }; };
  const env = { DB:db };
  const callEnv = async (method, path = '', body) => { const res = await handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting${path}?year=2026`, { method, headers:{ authorization:'Bearer a.b.c', 'content-type':'application/json' }, body:body ? JSON.stringify(body) : undefined }), env, deps); return { status:res.status, body:await res.json() }; };
  return { call:callEnv, sheet, unused:call };
}
const ledgerRow = (sheet, row) => Array.from(sheet.tabs['세부내역2026'][row - 1].slice(0, 8), v => v ?? '');

test('원본 시트 동기화를 켜면 시트 내용으로 웹을 맞추고, 웹 입력은 시트 같은 자리에 쓴다', async () => {
  const h = harness();
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:SHEET_URL, syncWithSource:true })).status, 200);
  const first = await h.call('GET');
  assert.equal(first.body.sync.pulled, true);
  assert.deepEqual(first.body.entries.map(e => [e.kind, e.category, e.amount]), [['이월','전년도 이월금',2347412],['수입','기존회비',60000],['지출','홍보비',-104000]]);
  assert.equal((await h.call('GET')).body.sync.inSync, true, '두 번째 조회는 그대로');

  const created = await h.call('POST', '/entries', { date:'2026-02-01', kind:'지출', category:'회의비', description:'임원회의 다과', amount:12000 });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.sync.pushed, true);
  assert.deepEqual(ledgerRow(h.sheet, 10), [260201,'지출','회의비','임원회의 다과','','','',-12000]);
  assert.match(h.sheet.tabs['세부내역2026'][9][8], /^=if\(B10/, '잔액 수식 유지');
  assert.equal((await h.call('GET')).body.sync.inSync, true, '웹이 쓴 뒤 시트 상태가 기준점');
});

test('시트에서 직접 고친 내용은 다음 조회 때 웹에 반영되고, 저장 직전 바뀌면 먼저 불러와 다시 저장을 요청한다', async () => {
  const h = harness();
  await h.call('PUT', '/settings', { sourceUrl:SHEET_URL, syncWithSource:true });
  await h.call('GET');
  h.sheet.put('세부내역2026', 10, 0, [260210,'수입','기존회비','가게B','','','',60000]);
  const view = await h.call('GET');
  assert.equal(view.body.sync.pulled, true);
  assert.ok(view.body.entries.some(e => e.description === '가게B'));

  h.sheet.put('세부내역2026', 11, 0, [260211,'수입','기존회비','가게C','','','',60000]);
  const blocked = await h.call('POST', '/entries', { date:'2026-02-12', kind:'수입', category:'기존회비', description:'가게D', amount:60000 });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, 'CGMA_ACCOUNTING_SHEET_CHANGED');
  assert.ok((await h.call('GET')).body.entries.some(e => e.description === '가게C'), '시트 변경을 덮어쓰지 않음');
});

test('예산 항목을 웹에서 추가·삭제하면 시트에 행을 넣고 빼며 집행액 수식을 둔다', async () => {
  const h = harness();
  await h.call('PUT', '/settings', { sourceUrl:SHEET_URL, syncWithSource:true });
  await h.call('GET');
  const added = await h.call('POST', '/budget', { direction:'out', name:'축제비', basis:'골목축제', budget:500000 });
  assert.equal(added.status, 201, JSON.stringify(added.body));
  const budget = h.sheet.tabs['예결산2026'];
  const row = budget.findIndex(r => r?.[0] === '축제비') + 1;
  assert.ok(row > 0);
  assert.equal(budget[row - 1][6], 500000);
  assert.match(budget[row - 1][7], /^=SUMIF\('세부내역2026'!\$C\$7:\$C\$369,A\d+,/);
  assert.equal(budget[row][0], '합계', '합계 행 바로 위에 추가');
  const view = await h.call('GET');
  assert.equal(view.body.sync.inSync, true);
  const festival = view.body.summary.expense.items.find(i => i.name === '축제비').lines[0];
  const removed = await h.call('DELETE', `/budget/${festival.id}`, { version:festival.version });
  assert.equal(removed.status, 200, JSON.stringify(removed.body));
  assert.equal(h.sheet.tabs['예결산2026'].findIndex(r => r?.[0] === '축제비'), -1);
});

test('동기화를 켜지 않으면 시트를 읽거나 쓰지 않는다', async () => {
  const h = harness();
  const view = await h.call('GET');
  assert.equal(view.body.sync.enabled, false);
  assert.equal(h.sheet.log.length, 0);
});

test('2026-12-19 carry split: 시작 잔액 줄은 시트에 수입 / 전년도 이월금으로 쓰고, 다시 읽어도 시작 잔액으로 본다', async () => {
  const { buildSheetWrite } = await import('../cgma-accounting-sheet-sync.js');
  const { importRecordsFromSheet } = await import('../cgma-accounting-core.js');
  const budgetValues = [['1. 수입예산'], ['항목'], ['전년도 이월금','2025년 결산 잔액','','','','',2347412], ['합계'], ['2. 지출예산'], ['항목'], ['차년도 이월금','','','','','',0], ['합계']];
  const out = buildSheetWrite({ year:'2026', entries:[{ date:'2026-01-01', kind:'이월', category:'전년도 이월금', description:'전년도', amount:2347412 }], items:[], accounts:[], budgetValues, budgetTabId:1 });
  // 2026-12-19: 전년도 이월금 줄은 일자 없이 맨 위, 차년도 이월금 줄(남은 돈, 일자 없음)은 맨 아래
  assert.deepEqual(out.ledgerData[0].values[0], ['', '수입', '전년도 이월금', '전년도']);
  assert.deepEqual(out.ledgerData[0].values[1], ['', '지출', '차년도 이월금', '2027년으로 이월']);
  assert.deepEqual(out.ledgerData[1].values.slice(0, 2), [[2347412], [-2347412]]);
  const header = [['일자','구분','항목','내역','','','','금액']];
  const back = importRecordsFromSheet({ year:'2026', ledgerValues:[...header, ['','수입','전년도 이월금','전년도','','','',2347412], [260102,'수입','기존회비','가','','','',60000], ['','지출','차년도 이월금','2027년으로 이월','','','',-2407412]], budgetValues:[['1. 수입예산'], ['항목'], ['이월금','',0,0,0,0,100], ['합계']] });
  assert.deepEqual(back.entries.map(e => [e.date, e.kind, e.category]), [['2025-12-31','이월','전년도 이월금'], ['2026-01-02','수입','기존회비']], '차년도 이월금 줄은 계산 줄이라 가져오지 않는다');
  assert.equal(back.budgetItems[0].name, '전년도 이월금', '옛 이름 이월금은 전년도 이월금으로 맞춘다');
});
