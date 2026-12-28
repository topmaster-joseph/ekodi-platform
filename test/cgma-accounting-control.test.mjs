import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaAccounting } from '../cgma-accounting-control.js';
import { isCgmaAccountingMemberPath, cgmaAccountingMemberPage } from '../cgma-accounting-member-page.js';

const BASE = '/api/control/storage/google';
const SHEET = 'https://docs.google.com/spreadsheets/d/TESTSHEET-not-real-0123456789/edit';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers:{ 'content-type':'application/json' } });

function d1() {
  const sqlite = new DatabaseSync(':memory:');
  const statement = (sql, params = []) => ({
    bind: (...next) => statement(sql, next),
    async first() { return sqlite.prepare(sql).get(...params) || null; },
    async all() { return { results:sqlite.prepare(sql).all(...params) }; },
    async run() { const r = sqlite.prepare(sql).run(...params); return { meta:{ changes:Number(r.changes) } }; },
  });
  return { sqlite, prepare:sql => statement(sql), async batch(list) { sqlite.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } };
}

const csv = rows => rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : v).join(',')).join('\n');
const LEDGER_CSV = csv([
  ['2026년 청계면상인회 수입지출 세부내역서'], ['수입'], ['지출'], ['-'], ['3. 세부내역'], ['일자', '구분', '항목', '통장기록 및 세부내역', '', '', '', '금액', '잔액'],
  ['251231', '-', '', '전년도', '', '', '', '2,347,412', '2,347,412'],
  ['260105', '수입', '기존회비', '가게A', '', '', '', '60,000', '2,407,412'],
  ['260107', '수입', '', '상점가,상점나', '', '', '', '780,000', '3,187,412'],
  ['', '수입', '기존회비', '', '', '', '', '', '3,187,412'],
  ['', '지출', '회의비', '다과', '', '', '', '-5,000', '3,182,412'],
  ['', '', '', '', '', '', '', '', ''],
]);
const BUDGET_CSV = csv([
  ['2026년 청계면상인회 예산 및 결산'], [], ['0. 통장현황', '용도', '은행명', '계좌번호', '', '잔액', '비고'],
  ['', '수입금 계좌', '신한', '111 222 333444', '', '', '회비'], ['', '적립금 계좌', '신협', '555 666 777888', '', '12,615', ''],
  ['1. 수입예산'], ['항목', '산출근거'], [], ['이월금', '2025년 결산 잔액', '', '', '', '', '2,347,412'], ['기존회비', '50명', '', '', '', '', '3,000,000'], ['합계'],
  [], ['2. 지출예산'], ['항목'], [], ['회의비', '임원', '', '', '', '', '500,000'], ['회의비', '운영위', '', '', '', '', '500,000'], ['홍보비', '현수막', '', '', '', '', '600,000'], ['합계'],
]);

function harness(role = 'manager', { platformAdmin = false } = {}) {
  const db = d1();
  let currentRole = role;
  const fetched = [];
  const deps = {
    base:BASE, json,
    adminSession:async () => platformAdmin ? ({ session:{ email:'chair@ekodi.kr', role:'super_admin' } }) : ({ response:json({}, 403) }),
    supabaseJson:async path => path.startsWith('/auth') ? { id:'u', email:`${currentRole}@cgma.kr` } : [{ tenant:'cheonggye', tenant_id:'x', authorization_role:currentRole === 'manager' ? 'admin' : 'member' }],
    workspaceSlugs:new Set(['cheonggye', 'cgma']), adminRoles:new Set(['admin', 'manager', 'owner']),
    fetch:async url => { fetched.push(url); return new Response(url.includes(encodeURIComponent('세부내역2026')) ? LEDGER_CSV : BUDGET_CSV, { headers:{ 'content-type':'text/csv; charset=utf-8' } }); },
  };
  const call = async (method, path = '', body, query = '?year=2026') => {
    const res = await handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting${path}${query}`, { method, headers:{ authorization:'Bearer a.b.c', 'content-type':'application/json' }, body:body && method !== 'GET' ? JSON.stringify(body) : undefined }), { DB:db }, deps);
    return { status:res.status, body:await res.json() };
  };
  return { call, db, fetched, as:next => { currentRole = next; } };
}

test('empty year offers a one-time sheet import only to managers', async () => {
  const h = harness('manager');
  const first = await h.call('GET');
  assert.equal(first.status, 200);
  assert.equal(first.body.empty, true);
  assert.equal(first.body.importAvailable, true);
  const imported = await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  assert.equal(imported.status, 201);
  assert.equal(imported.body.entries, 4); // 빈 줄(금액·내역 없음) 제외
  assert.equal(imported.body.balance, 3182412);
  const again = await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  assert.equal(again.status, 409, 'import must never run twice');
  const view = (await h.call('GET')).body;
  assert.equal(view.summary.balance, 3182412);
  // 2026-12-19: 시트의 옛 이름 '이월금'은 가져올 때 '전년도 이월금'으로 맞춘다.
  assert.equal(view.summary.income.items.find(i => i.name === '전년도 이월금').actual, 2347412);
  assert.equal(view.summary.expense.items.find(i => i.name === '회의비').budget, 1000000);
  assert.equal(view.summary.unclassified.length, 1);
  assert.equal(view.accounts.length, 2);
  assert.equal(view.accounts[1].balance, 12615);
  assert.equal(view.importAvailable, false);
});

test('member reads masked data and every write is refused', async () => {
  const h = harness('manager');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  h.as('member');
  const view = await h.call('GET');
  assert.equal(view.body.role, 'member');
  assert.equal(view.body.accounts[0].number, '****-3444');
  assert.equal(view.body.importAvailable, false);
  for (const [method, path] of [['POST', '/entries'], ['POST', '/budget'], ['POST', '/accounts'], ['POST', '/years'], ['POST', '/import'], ['GET', '/audit']])
    assert.equal((await h.call(method, path, { year:'2027' })).status, 403, `${method} ${path}`);
});

test('manager entry lifecycle with optimistic versioning and audit', async () => {
  const h = harness('manager');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  const created = await h.call('POST', '/entries', { date:'2026-11-28', kind:'지출', category:'홍보비', description:'명함', amount:'13,400' });
  assert.equal(created.status, 201);
  assert.equal((await h.call('POST', '/entries', { date:'2025-11-30', kind:'지출', category:'홍보비', description:'x', amount:1 })).status, 400, 'other-year date rejected');
  assert.equal((await h.call('POST', '/entries', { date:'2026-11-28', kind:'지출', category:'없는항목', description:'x', amount:1 })).status, 400);
  let view = (await h.call('GET')).body;
  const entry = view.entries.find(e => e.id === created.body.id);
  assert.equal(entry.amount, -13400);
  assert.equal(view.entries.at(-1).id, entry.id, 'latest date sorts last');
  const unclassified = view.entries.find(e => e.description.startsWith('상점가'));
  const fixed = await h.call('PUT', `/entries/${unclassified.id}`, { date:unclassified.date, kind:'수입', category:'기존회비', description:unclassified.description, amount:780000, version:unclassified.version });
  assert.equal(fixed.status, 200);
  assert.equal((await h.call('PUT', `/entries/${unclassified.id}`, { date:unclassified.date, kind:'수입', category:'기존회비', description:'stale', amount:1, version:unclassified.version })).status, 409, 'stale version rejected');
  view = (await h.call('GET')).body;
  assert.equal(view.summary.unclassified.length, 0);
  assert.equal(view.summary.income.items.find(i => i.name === '기존회비').actual, 840000);
  const opening = view.entries.find(e => e.kind === '이월');
  assert.equal((await h.call('DELETE', `/entries/${opening.id}`, { version:opening.version })).status, 409, 'opening row locked');
  const removed = await h.call('DELETE', `/entries/${entry.id}`, { version:entry.version });
  assert.equal(removed.status, 200);
  const auditLog = (await h.call('GET', '/audit')).body.items.map(i => i.action);
  assert.deepEqual(auditLog.slice(0, 4), ['entry-delete', 'entry-update', 'entry-create', 'sheet-import']);
  const deleted = JSON.parse((await h.call('GET', '/audit')).body.items[0].detail);
  assert.equal(deleted.removed.description, '명함', 'deleted row is recoverable from audit');
});

test('budget rename carries matching transactions; new year copies budget and carries balance', async () => {
  const h = harness('manager');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  let view = (await h.call('GET')).body;
  const meeting = view.budgetItems.find(i => i.name === '회의비' && i.basis === '임원');
  assert.equal((await h.call('PUT', `/budget/${meeting.id}`, { name:'회의비', basis:'임원 회의 10회', budget:'550,000', version:meeting.version })).status, 200);
  const promo = view.budgetItems.find(i => i.name === '홍보비');
  await h.call('POST', '/entries', { date:'2026-03-01', kind:'지출', category:'홍보비', description:'조끼', amount:118000 });
  assert.equal((await h.call('PUT', `/budget/${promo.id}`, { name:'홍보·인쇄비', basis:'현수막', budget:600000, version:promo.version })).status, 200);
  view = (await h.call('GET')).body;
  assert.equal(view.summary.expense.items.find(i => i.name === '홍보·인쇄비').actual, 118000);
  assert.equal(view.summary.expense.items.find(i => i.name === '회의비').budget, 1050000);
  assert.equal((await h.call('POST', '/budget', { direction:'out', name:'후원금', basis:'면민의 날', budget:300000 })).status, 201);
  const balance2026 = (await h.call('GET')).body.summary.balance;
  const started = await h.call('POST', '/years', { year:'2027' });
  assert.equal(started.status, 201);
  assert.equal(started.body.carry, balance2026);
  assert.equal((await h.call('POST', '/years', { year:'2027' })).status, 409);
  const y2027 = (await h.call('GET', '', null, '?year=2027')).body;
  assert.deepEqual(y2027.years, ['2027', '2026']);
  assert.equal(y2027.summary.balance, balance2026);
  assert.equal(y2027.summary.income.items.find(i => i.name === '전년도 이월금').budget, balance2026);
  assert.ok(y2027.budgetItems.some(i => i.name === '후원금'));
});

test('accounts can be added and edited, but never deleted (only the passbook photo is)', async () => {
  const h = harness('manager');
  const added = await h.call('POST', '/accounts', { purpose:'사업비 계좌', bank:'농협', number:'999 000 111 22', balance:'0', note:'' });
  assert.equal(added.status, 201);
  let account = (await h.call('GET')).body.accounts[0];
  assert.equal((await h.call('PUT', `/accounts/${account.id}`, { ...account, balance:'50,000', version:account.version })).status, 200);
  account = (await h.call('GET')).body.accounts[0];
  assert.equal(account.balance, 50000);
  const kept = await h.call('DELETE', `/accounts/${account.id}`, { version:account.version });
  assert.equal(kept.status, 409); assert.equal(kept.body.code, 'CGMA_ACCOUNTING_ACCOUNT_KEPT');
  assert.equal((await h.call('GET')).body.accounts.length, 1);
});

test('unauthenticated and DB-less requests are refused', async () => {
  const req = () => new Request(`https://ekodi.kr${BASE}/cheonggye-accounting`);
  assert.equal((await handleCgmaAccounting(req(), { DB:d1() }, { base:BASE, json })).status, 401);
  assert.equal((await handleCgmaAccounting(req(), {}, { base:BASE, json })).status, 503);
});

test('member page route and wiring', async () => {
  assert.ok(isCgmaAccountingMemberPath('/cgma/member/accounting/'));
  assert.ok(!isCgmaAccountingMemberPath('/cgma/member'));
  const moved = cgmaAccountingMemberPage();
  assert.equal(moved.status, 302, '수입·지출은 정회원 마이페이지 탭으로 보낸다');
  assert.equal(moved.headers.get('location'), '/cgma/member/?tab=accounting');
  const site = readFileSync(new URL('../site-worker.js', import.meta.url), 'utf8');
  for (const asset of ['cgma-accounting-ui.js', 'cgma-accounting.css', 'cgma-accounting-member.js']) assert.ok(site.includes(`'/cgma/admin/assets/${asset}','/${asset}'`), asset);
  const admin = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');
  assert.match(admin, /section==='accounting'\)return cgmaAccountingAdmin\(\)/);
  const storage = readFileSync(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
  const handler = storage.slice(storage.indexOf('export async function handleGoogleDriveStorageControl'));
  const at = handler.indexOf('CGMA_ACCOUNTING_PATH}`)');
  assert.ok(at > 0 && at < handler.indexOf('await ensureSchema(env.DB)'), 'accounting route is dispatched before generic storage admin auth');
});

test('import requires a sheet link, keeps it only as the manager source link', async () => {
  const h = harness('manager');
  assert.equal((await h.call('POST', '/import', { year:'2026' })).status, 400);
  assert.equal((await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET })).status, 201);
  assert.match(h.fetched[0], /gviz\/tq\?tqx=out:csv&headers=0&sheet=/);
  const dump = JSON.stringify(h.db.sqlite.prepare('SELECT * FROM cgma_acc_audit').all());
  assert.doesNotMatch(dump, /TESTSHEET/, 'link is not copied into the audit log');
  const manager = (await h.call('GET')).body;
  assert.equal(manager.sourceUrl, SHEET, 'imported sheet becomes the source link');
  h.as('member');
  assert.equal((await h.call('GET')).body.sourceUrl, '', 'members do not see it unless enabled');
  const source = readFileSync(new URL('../cgma-accounting-control.js', import.meta.url), 'utf8') + readFileSync(new URL('../cgma-accounting-core.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /spreadsheets\/d\/[A-Za-z0-9_-]{20,}/, 'no real sheet id in public source');
});

test('member accounting page is routed before the CGMA publication guard', () => {
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  const entry = router.slice(router.indexOf('const cooperativeGuard=await cooperativeLocatorGuard') - 600);
  const route = router.indexOf('isCgmaAccountingMemberPath(incomingUrl.pathname)');
  assert.ok(route > 0 && route < router.indexOf('const publicationGuard=await sitePublicationGuard(request,env)'));
  assert.match(entry, /legacyPlatformRouter\.fetch\(request,env,ctx\)/);
});

test('source link settings: managers only, https google links, optional member visibility', async () => {
  const h = harness('manager');
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:'http://evil.example/x' })).status, 400);
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:'javascript:alert(1)' })).status, 400);
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:SHEET, sourceVisibleToMembers:true })).status, 200);
  assert.equal((await h.call('GET')).body.settings.sourceVisibleToMembers, true);
  h.as('member');
  assert.equal((await h.call('GET')).body.sourceUrl, SHEET);
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:'' })).status, 403);
  h.as('manager');
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:'', sourceVisibleToMembers:false })).status, 200);
  assert.equal((await h.call('GET')).body.sourceUrl, '');
});

test('imported expenses with a category outside the budget can still be edited', async () => {
  const h = harness('manager');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  h.db.sqlite.prepare("UPDATE cgma_acc_entries SET category='기타' WHERE description='다과'").run();
  const entry = (await h.call('GET')).body.entries.find(e => e.description === '다과');
  const kept = await h.call('PUT', `/entries/${entry.id}`, { date:entry.date, kind:'지출', category:'기타', description:'다과(복사비)', amount:6000, version:entry.version });
  assert.equal(kept.status, 200, kept.body.error);
  const moved = (await h.call('GET')).body.entries.find(e => e.id === entry.id);
  assert.equal(moved.amount, -6000);
  assert.equal((await h.call('PUT', `/entries/${entry.id}`, { date:entry.date, kind:'지출', category:'새로운이름', description:'x', amount:1, version:moved.version })).status, 400, 'new unknown names still rejected');
  assert.equal((await h.call('PUT', `/entries/${entry.id}`, { date:entry.date, kind:'지출', category:'회의비', description:'다과', amount:6000, version:moved.version })).status, 200);
});

test('UI never depends on blocked browser dialogs', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(ui, /\b(prompt|confirm|alert)\(/);
  assert.match(ui, /data-budget-form/);
  assert.match(ui, /cgmaAccSettingsForm/);
});

test('public summary is hidden until a manager publishes the year, then exposes totals only', async () => {
  const h = harness('manager');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  const anon = async year => { const res = await handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting/public-summary?year=${year}`), { DB:h.db }, { base:BASE, json }); return { status:res.status, cors:res.headers.get('access-control-allow-origin'), body:await res.json() }; };
  assert.deepEqual((await anon('2026')).body, { ok:true, year:'2026', mode:'settlement', published:false });
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:SHEET, publicYears:['2026', 'abc'] })).status, 200);
  const pub = await anon('2026');
  assert.equal(pub.status, 200);
  assert.equal(pub.cors, '*');
  assert.equal(pub.body.published, true);
  assert.equal(pub.body.settled, true);
  assert.equal(pub.body.balance, 3182412);
  assert.equal(pub.body.expense.items.find(i => i.name === '회의비').budget, 1000000);
  const text = JSON.stringify(pub.body);
  // 2026-12-07: 결산 공개에는 통장현황(용도·은행·잔액)을 함께 내되, 계좌번호·거래 내역은 계속 내보내지 않는다.
  for (const secret of ['상점가', '가게A', '333444', 'TESTSHEET', 'entries', '"number"']) assert.ok(!text.includes(secret), `leaks ${secret}`);
  assert.ok(Array.isArray(pub.body.bankAccounts));
  assert.equal((await anon('20x6')).status, 400);
  assert.deepEqual((await h.call('GET')).body.settings.publicYears, ['2026']);
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:SHEET })).status, 200);
  assert.deepEqual((await h.call('GET')).body.settings.publicYears, ['2026'], 'saving the link keeps publish choices');
});

test('next-year carry follows later changes to the prior year', async () => {
  const h = harness('manager');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  await h.call('POST', '/years', { year:'2027' });
  await h.call('POST', '/entries', { date:'2026-11-20', kind:'지출', category:'회의비', description:'총회 다과', amount:50000 });
  const y2026 = (await h.call('GET')).body.summary.balance;
  const y2027 = (await h.call('GET', '', null, '?year=2027')).body;
  assert.equal(y2027.summary.balance, y2026);
  assert.equal(y2027.entries[0].amount, y2026);
});

test('managers land on the ledger entry view; ?tab= overrides', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  // 2026-12-20 회장 요청: 첫 화면은 누구나 총괄표
  assert.match(ui, /requestedTab : 'budget';/);
  assert.doesNotMatch(ui, /isManager\(\) \? 'ledger' : 'budget'/);
  assert.match(ui, /searchParams\.get\('tab'\)/);
  assert.match(ui, /cgmaAccPublicForm/);
});

test('CGMA admin home quick actions focus on association work, accounting first', () => {
  const admin = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');
  const home = admin.slice(admin.indexOf('function rootHome(){'), admin.indexOf("state('운영 홈')}", admin.indexOf('function rootHome(){')));
  assert.ok(home.indexOf("['accounting','수입·지출 입력'") < home.indexOf("['member','정회원명단'"));
  assert.match(home, /정기총회 참석관리/);
  for (const key of ['work', 'marketing', 'finance', 'tax', 'mail']) assert.match(home, new RegExp(`workspace!=='cgma'&&canSection\\('${key}'\\)`));
});

test('EKODI 최고관리자는 상인회 공간에서 회원 역할이어도 수입·지출을 바로 입력·수정한다', async () => {
  const chair = harness('member', { platformAdmin:true });
  const view = await chair.call('GET');
  assert.equal(view.status, 200);
  assert.equal(view.body.role, 'manager');
  const created = await chair.call('POST', '/entries', { date:'2026-12-04', kind:'지출', category:'기타', description:'다과', amount:12000 });
  assert.notEqual(created.status, 403, '최고관리자 쓰기 권한');
  assert.notEqual(created.body.code, 'CGMA_ACCOUNTING_FORBIDDEN');
  const member = harness('member');
  assert.equal((await member.call('GET')).body.role, 'member');
  assert.equal((await member.call('POST', '/entries', { date:'2026-12-04', kind:'지출', category:'기타', description:'다과', amount:12000 })).status, 403);
});

test('총회 공개는 같은 연도의 예산과 결산을 따로 공개하고, 새 연도는 올해·다음 해만 시작한다', async () => {
  const h = harness('manager');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  const thisYear = String(new Date(Date.now() + 9 * 3600 * 1000).getUTCFullYear());
  assert.equal((await h.call('PUT', '/settings', { sourceUrl:'', publicYears:['2026-budget'] })).status, 200);
  const pub = async (query) => { const res = await handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting/public-summary${query}`), { DB:h.db }, { base:BASE, json }); return res.json(); };
  assert.equal((await pub('?year=2026&mode=budget')).published, true, '2026년 예산 공개');
  assert.equal((await pub('?year=2026')).published, false, '결산은 따로 공개');
  await h.call('PUT', '/settings', { sourceUrl:'', publicYears:['2026', '2026-budget'] });
  assert.equal((await pub('?year=2026')).mode, 'settlement');
  assert.equal((await pub('?year=2026')).published, true);
  assert.deepEqual((await h.call('GET')).body.settings.publicYears, ['2026', '2026-budget']);

  const far = await h.call('POST', '/years', { year:String(Number(thisYear) + 2) });
  assert.equal(far.status, 400);
  assert.equal(far.body.code, 'CGMA_ACCOUNTING_YEAR_OUT_OF_RANGE');
  assert.equal((await h.call('POST', '/years', { year:'2026' })).status, thisYear === '2026' || thisYear === '2025' ? 409 : 400, '이미 있는 연도는 중복 불가');
});

test('a year started blank (only a 0원 시작 잔액 row) still offers the one-time sheet import', async () => {
  const h = harness('manager');
  await h.call('GET');
  h.db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES('blank-opening','2026','2026-01-01',0,'이월','이월금','시작 잔액',0,1,'t','t','t','t')`).run();
  const before = (await h.call('GET')).body;
  assert.equal(before.empty, true);
  assert.equal(before.importAvailable, true);
  const imported = await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  assert.equal(imported.status, 201);
  const view = (await h.call('GET')).body;
  assert.equal(view.summary.balance, 3182412);
  assert.equal(view.entries.filter(e => e.direction === 'opening').length, 1, 'placeholder opening row is replaced, not duplicated');
  assert.equal(view.empty, false);
  // 금액이 있는 시작 잔액은 실제 자료이므로 가져오기를 막는다.
  const h2 = harness('manager');
  await h2.call('GET');
  h2.db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES('real-opening','2026','2026-01-01',0,'이월','이월금','2025년 이월',1000,1,'t','t','t','t')`).run();
  assert.equal((await h2.call('POST', '/import', { year:'2026', sheetUrl:SHEET })).status, 409);
});

test('a next year started before the prior ledger existed ("시작 잔액") follows the prior balance once it is imported', async () => {
  const h = harness('manager');
  await h.call('GET');
  h.db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES('early-2027','2027','2027-01-01',0,'이월','이월금','시작 잔액',0,1,'t','t','t','t')`).run();
  assert.equal((await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET })).status, 201);
  const next = (await h.call('GET', '', undefined, '?year=2027')).body;
  const opening = next.entries.find(e => e.direction === 'opening');
  assert.equal(opening.amount, 3182412);
  assert.equal(opening.description, '2026년 이월');
  assert.equal(next.entries.filter(e => e.direction === 'opening').length, 1);
});

test('총무는 세부내역 표 안에서 바로 추가·수정한다(옆 입력폼 없음)', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /cgmaAccNewForm/);
  assert.match(ui, /cgmaAccEditForm/);
  assert.match(ui, /data-row-mode="\$\{mode\}"/);
  assert.match(ui, /form="\$\{formId\}"/, '표 안 입력칸은 form 속성으로 표 밖 폼에 연결');
  assert.doesNotMatch(ui, /<aside class="cgma-acc-side"/, '왼쪽 별도 입력폼 제거');
  // 줄을 한 번 누르면 바로 수정(두 번 누르기 대신).
  assert.match(ui, /closest\('tr\[data-row-edit\]'\)/);
  assert.doesNotMatch(ui, /addEventListener\('dblclick'/);
  assert.match(ui, /event\.key === 'Escape'/);
});

test('수입·지출 탭 순서·예산 총괄표·세부내역 구분/항목 조회 버튼', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  const order = [...ui.match(/const TABS = \[(.*)\];/)[1].matchAll(/\['(\w+)'/g)].map(m => m[1]);
  assert.deepEqual(order, ['budget', 'ledger', 'accounts', 'settings', 'audit']);
  assert.match(ui, /function summaryTable/);
  // 2026-12-20 회장 요청: 총괄표 하나에 항목 옆 산출근거, 별도 수입·지출 탭 없음.
  assert.doesNotMatch(ui, /sideTab|data-budget-side|cgma-acc-side-tabs/);
  // 2026-12-21 회장 요청: 구분(수입·지출)은 칸이 아니라 각 묶음 맨 위 머리줄 — 표는 6칸.
  assert.match(ui, /<thead><tr><th>항목<\/th><th class="basis-head">산출근거<\/th><th>예산액<\/th><th>집행액<\/th><th>잔액<\/th><th>집행률<\/th>/);
  assert.match(ui, /<div class="item-basis">/, "휴대폰은 항목 아래 산출근거");
  assert.match(ui, /<td class="basis">\$\{basisCell\(group\)\}<\/td>/);
  assert.match(ui, /budgetEditor\(editingLine, group, 6\)/, '산출근거 ✎ 수정은 총괄표 안에서');
  assert.match(ui, /년 수입·지출 총괄표<\/h3>/);
  assert.match(ui, /data-filter-kind/);
  assert.match(ui, /data-filter-category/);
  assert.match(ui, /data-jump-category/);
});

test('managers upload a passbook photo (final balance proof) per account and year; members cannot read it', async () => {
  const store = new Map();
  const R2_BUCKET = { put:async (k, v, o) => { store.set(k, { v:new Uint8Array(v), type:o?.httpMetadata?.contentType }); }, get:async k => store.has(k) ? { body:store.get(k).v } : null, delete:async k => { store.delete(k); } };
  const db = d1();
  let role = 'manager';
  const deps = { base:BASE, json, adminSession:async () => ({ response:json({}, 403) }), supabaseJson:async path => path.startsWith('/auth') ? { id:'u', email:`${role}@cgma.kr` } : [{ tenant:'cheonggye', tenant_id:'x', authorization_role:role === 'manager' ? 'admin' : 'member' }], workspaceSlugs:new Set(['cheonggye', 'cgma']), adminRoles:new Set(['admin', 'manager', 'owner']), fetch:async () => new Response('') };
  const raw = (method, path, body, headers = {}) => handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting${path}?year=2026`, { method, headers:{ authorization:'Bearer a.b.c', ...headers }, body }), { DB:db, R2_BUCKET }, deps);
  const jsonCall = async (method, path, body) => { const r = await raw(method, path, body ? JSON.stringify(body) : undefined, { 'content-type':'application/json' }); return { status:r.status, body:await r.json() }; };
  await jsonCall('GET', '');
  const created = await jsonCall('POST', '/accounts', { purpose:'수입금 계좌', bank:'신한', number:'111 222 333444', balance:'1493062' });
  assert.equal(created.status, 201);
  const id = created.body.id;
  assert.equal((await raw('POST', `/accounts/${id}/proof`, 'x', { 'content-type':'text/plain' })).status, 400);
  const up = await raw('POST', `/accounts/${id}/proof`, new Uint8Array([255, 216, 255, 1, 2, 3]), { 'content-type':'image/jpeg' });
  assert.equal(up.status, 201);
  const proofId = (await up.json()).id;
  const view = (await jsonCall('GET', '')).body;
  assert.equal(view.accounts.find(a => a.id === id).proof.id, proofId);
  const image = await raw('GET', `/proofs/${proofId}`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [255, 216, 255, 1, 2, 3]);
  role = 'member';
  assert.equal((await raw('GET', `/proofs/${proofId}`)).status, 403);
  role = 'manager';
  assert.equal((await jsonCall('DELETE', `/proofs/${proofId}`)).status, 200);
  assert.equal(store.size, 0);
  assert.equal((await jsonCall('GET', '')).body.accounts.find(a => a.id === id).proof, null);
});

test('passbook photo can be published to the assembly settlement; public image only while published and the year is public', async () => {
  const store = new Map();
  const R2_BUCKET = { put:async (k, v, o) => { store.set(k, { v:new Uint8Array(v), type:o?.httpMetadata?.contentType }); }, get:async k => store.has(k) ? { body:store.get(k).v } : null, delete:async k => { store.delete(k); } };
  const db = d1();
  let role = 'manager';
  const deps = { base:BASE, json, adminSession:async () => ({ response:json({}, 403) }), supabaseJson:async path => path.startsWith('/auth') ? { id:'u', email:`${role}@cgma.kr` } : [{ tenant:'cheonggye', tenant_id:'x', authorization_role:role === 'manager' ? 'admin' : 'member' }], workspaceSlugs:new Set(['cheonggye', 'cgma']), adminRoles:new Set(['admin', 'manager', 'owner']), fetch:async () => new Response('') };
  const env = { DB:db, R2_BUCKET };
  const raw = (method, path, body, headers = {}, auth = true) => handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting${path}${path.includes('?') ? '' : '?year=2026'}`, { method, headers:{ ...(auth ? { authorization:'Bearer a.b.c' } : {}), ...headers }, body }), env, deps);
  const jsonCall = async (method, path, body) => { const r = await raw(method, path, body ? JSON.stringify(body) : undefined, { 'content-type':'application/json' }); return { status:r.status, body:await r.json() }; };
  await jsonCall('GET', '');
  const id = (await jsonCall('POST', '/accounts', { purpose:'적립금 계좌', bank:'신협', number:'131 022 192472', balance:'12615' })).body.id;
  await jsonCall('POST', '/budget', { year:'2026', direction:'in', name:'기존회비', basis:'', budget:'100' });
  const proofId = (await (await raw('POST', `/accounts/${id}/proof`, new Uint8Array([255, 216, 255, 9]), { 'content-type':'image/jpeg' })).json()).id;
  const pub = (await raw('GET', `/public-proofs/${proofId}`, undefined, {}, false));
  assert.equal(pub.status, 404, 'not public before publish');
  assert.equal((await jsonCall('PUT', `/proofs/${proofId}/publish`, { published:'yes' })).status, 400);
  assert.equal((await jsonCall('PUT', `/proofs/${proofId}/publish`, { published:true })).status, 200);
  assert.equal((await jsonCall('GET', '')).body.accounts.find(a => a.id === id).proof.published, true);
  assert.equal((await raw('GET', `/public-proofs/${proofId}`, undefined, {}, false)).status, 404, 'year not published yet');
  assert.equal((await jsonCall('PUT', '/settings', { publicYears:['2026'] })).status, 200);
  const image = await raw('GET', `/public-proofs/${proofId}`, undefined, {}, false);
  assert.equal(image.status, 200);
  assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [255, 216, 255, 9]);
  const summary = await (await raw('GET', '/public-summary?year=2026', undefined, {}, false)).json();
  const reserve = summary.bankAccounts.find(a => a.purpose === '적립금 계좌');
  assert.equal(reserve.balance, 12615);
  assert.equal(reserve.proof.id, proofId);
  assert.ok(!JSON.stringify(summary).includes('192472'), 'account number stays private');
  role = 'member';
  assert.equal((await jsonCall('PUT', `/proofs/${proofId}/publish`, { published:false })).status, 403);
  role = 'manager';
  assert.equal((await jsonCall('PUT', `/proofs/${proofId}/publish`, { published:false })).status, 200);
  assert.equal((await raw('GET', `/public-proofs/${proofId}`, undefined, {}, false)).status, 404);
  assert.equal((await (await raw('GET', '/public-summary?year=2026', undefined, {}, false)).json()).bankAccounts[0].proof, null);
});

test('2027 reserve budget moves from income to expense once (never touches years with entries)', async () => {
  const db = d1();
  const { ensureAccountingSchema } = await import('../cgma-accounting-control.js');
  db.sqlite.exec(`CREATE TABLE cgma_acc_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`);
  db.sqlite.exec(`CREATE TABLE cgma_acc_budget (id TEXT PRIMARY KEY, year TEXT NOT NULL, direction TEXT NOT NULL, name TEXT NOT NULL, basis TEXT NOT NULL DEFAULT '', budget INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '')`);
  db.sqlite.exec(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget) VALUES ('a','2027','in','적립금','기존 적립금(신협통장)',0),('b','2027','out','적립금','상인 역량강화 적립금',600000),('c','2026','in','적립금','기존',0)`);
  await ensureAccountingSchema(db);
  // 2027은 이후 '조정된 2026 예산으로 교체'(2026-12-08)까지 적용된다: 수입 적립금 없음, 지출 적립금은 신협 이체.
  assert.equal(db.sqlite.prepare(`SELECT count(*) n FROM cgma_acc_budget WHERE year='2027' AND direction='in' AND name='적립금'`).get().n, 0);
  assert.equal(db.sqlite.prepare(`SELECT basis FROM cgma_acc_budget WHERE year='2027' AND direction='out' AND name='적립금'`).get().basis, '상인 역량강화 적립금 (신협 적립금 계좌로 이체)');
  assert.equal(db.sqlite.prepare(`SELECT basis FROM cgma_acc_budget WHERE id='c'`).get().basis, '기존', '2026 untouched');
  db.sqlite.exec(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget) VALUES ('d','2027','in','적립금','',0)`);
  await ensureAccountingSchema(db);
  assert.equal(db.sqlite.prepare(`SELECT count(*) n FROM cgma_acc_budget WHERE id='d'`).get().n, 1, 'runs once only');
});

test('통장현황 수정은 목록 줄에서 바로(엔터 저장·Esc 취소), 아래 양식은 추가 전용', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /form="cgmaAccAccountEditForm" name="purpose"/);
  assert.match(ui, /cgmaAccAccountEditForm\(form\)/);
  assert.match(ui, /editingAccount && event\.target\.closest\?\.\('\[data-account-row\]'\)/);
  assert.doesNotMatch(ui, /✎ 통장 수정/);
});

test('2027 budget is replaced once with the adjusted 2026 budget (balanced), only while 2027 has no real entries', async () => {
  const { ensureAccountingSchema } = await import('../cgma-accounting-control.js');
  const fresh = async (withEntry) => {
    const db = d1();
    db.sqlite.exec(`CREATE TABLE cgma_acc_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`);
    db.sqlite.exec(`CREATE TABLE cgma_acc_budget (id TEXT PRIMARY KEY, year TEXT NOT NULL, direction TEXT NOT NULL, name TEXT NOT NULL, basis TEXT NOT NULL DEFAULT '', budget INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '')`);
    db.sqlite.exec(`INSERT INTO cgma_acc_budget(id,year,direction,name,budget) VALUES ('x','2027','out','회의비',2000000),('y','2026','out','회의비',500000)`);
    if (withEntry) { await ensureAccountingSchema(db).catch(() => {}); }
    return db;
  };
  const db = await fresh(false);
  await ensureAccountingSchema(db);
  const rows = db.sqlite.prepare(`SELECT direction, sum(budget) AS total, count(*) AS n FROM cgma_acc_budget WHERE year='2027' GROUP BY direction ORDER BY direction`).all().map(r => ({ ...r }));
  // 2026-12-19: 지출에 차년도 이월금(0원) 줄이 더해져 13→14줄(합계는 그대로 균형).
  // 2026-12-19: 지출 후원금(+500,000)·물품후원·금전후원, 수입 물품후원·금전후원 추가, 기념품 −500,000 → 합계 그대로.
  assert.deepEqual(rows, [{ direction:'in', total:8047412, n:7 }, { direction:'out', total:8047412, n:17 }]);
  assert.equal(db.sqlite.prepare(`SELECT budget FROM cgma_acc_budget WHERE year='2027' AND name='정기(상반기)'`).get().budget, 800000);
  assert.equal(db.sqlite.prepare(`SELECT budget FROM cgma_acc_budget WHERE year='2027' AND name='정기(하반기)'`).get().budget, 800000);
  assert.equal(db.sqlite.prepare(`SELECT budget FROM cgma_acc_budget WHERE year='2026' AND name='회의비'`).get().budget, 500000, '2026 untouched');
});

test('통장사본은 목록의 [보기]나 사진을 눌러 크게 본다', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /data-proof-view="\$\{esc\(account\.proof\.id\)\}"/);
  assert.match(ui, /function openProofViewer\(id, kind = 'proof'\)/);
  assert.match(ui, /event\.key === 'Escape'\) close\(\)/);
});

test('2026-12-19 이월금: 직전 연도 장부가 없으면 총무가 금액·내역을 고치고(삭제 불가), 있으면 그 잔액을 따라가 잠긴다', async () => {
  const h = harness('manager');
  await h.call('GET');
  assert.equal((await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET })).status, 201);
  const view = (await h.call('GET')).body;
  assert.equal(view.openingEditable, true, '2025년 장부가 없으니 고칠 수 있다');
  const opening = view.entries.find(e => e.direction === 'opening');
  const fixed = await h.call('PUT', `/entries/${opening.id}`, { date:opening.date, kind:'이월', category:'이월금', description:'2025년 결산 잔액', amount:'2,400,000', version:opening.version });
  assert.equal(fixed.status, 200, JSON.stringify(fixed.body));
  const after = (await h.call('GET')).body;
  const changed = after.entries.find(e => e.direction === 'opening');
  assert.equal(changed.amount, 2400000);
  assert.equal(changed.description, '2025년 결산 잔액');
  assert.equal(changed.date, opening.date, '일자는 그대로');
  assert.equal(after.summary.balance - view.summary.balance, 2400000 - opening.amount, '잔액이 함께 바뀐다');
  assert.equal((await h.call('DELETE', `/entries/${opening.id}`, { version:changed.version })).status, 409, '이월 줄은 지울 수 없다');
  assert.equal((await h.call('PUT', `/entries/${opening.id}`, { description:'x', amount:'abc', version:changed.version })).status, 400);
  assert.equal((await h.call('PUT', `/entries/${opening.id}`, { description:'x', amount:'1', version:opening.version })).status, 409, '예전 판으로는 덮어쓰지 않는다');
  // 2027년은 2026년 장부가 있으므로 이월금이 그 잔액을 따라가고 잠긴다.
  h.db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES('00000000-0000-4000-8000-000000002027','2027','2027-01-01',0,'이월','이월금','2026년 이월',0,1,'t','t','t','t')`).run();
  const y2027 = (await h.call('GET', '', undefined, '?year=2027')).body;
  assert.equal(y2027.openingEditable, false);
  const carry = y2027.entries.find(e => e.direction === 'opening');
  const locked = await h.call('PUT', `/entries/${carry.id}`, { description:'x', amount:'1', version:carry.version }, '?year=2027');
  assert.equal(locked.status, 409);
  assert.match(locked.body.error, /2026년 장부의 잔액을 자동으로 따라갑니다/);
});

test('이월금 줄은 열 수 있을 때만 바로 수정(내역·금액만), 삭제 버튼 없음', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /const openingEditable = manage && data\.openingEditable === true;/);
  assert.match(ui, /function openingEditorRow\(values\)/);
  assert.match(ui, /<td>수입<input type="hidden" name="kind"\$\{f\} value="이월"><\/td>/);
  assert.doesNotMatch(ui.slice(ui.indexOf('function openingEditorRow'), ui.indexOf('// 조회 버튼용 항목 목록')), /data-delete/);
});

// 2026-12-19 회장 요청: 이월금 구분을 수입으로, 항목을 전년도 이월금(수입)·차년도 이월금(지출)으로 나눈다.
test('2026-12-19 carry split: migration renames 이월금, adds 차년도 이월금(0원) once, and re-pushes synced sheets', async () => {
  const { migrateCarrySplit, CARRY_SPLIT_MIGRATION } = await import('../cgma-accounting-control.js');
  const h = harness('manager');
  await h.call('GET');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  // 배포 전 상태를 흉내: 옛 이름으로 되돌리고 마이그레이션 표시를 지운다.
  h.db.sqlite.exec(`UPDATE cgma_acc_entries SET category='이월금' WHERE kind='이월'; UPDATE cgma_acc_budget SET name='이월금' WHERE name='전년도 이월금'; DELETE FROM cgma_acc_settings WHERE key='${CARRY_SPLIT_MIGRATION}';`);
  h.db.sqlite.exec(`INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('sheet_hash_2026','abc','t','t'),('sheet_dirty_2026','0','t','t')`);
  await migrateCarrySplit(h.db);
  await migrateCarrySplit(h.db); // 두 번 불러도 한 번만
  const q = sql => h.db.sqlite.prepare(sql).all().map(r => ({ ...r }));
  assert.deepEqual(q(`SELECT category FROM cgma_acc_entries WHERE kind='이월'`), [{ category:'전년도 이월금' }]);
  assert.equal(q(`SELECT * FROM cgma_acc_budget WHERE name='이월금'`).length, 0);
  assert.deepEqual(q(`SELECT direction, budget FROM cgma_acc_budget WHERE year='2026' AND name='차년도 이월금'`), [{ direction:'out', budget:0 }]);
  assert.match(q(`SELECT id FROM cgma_acc_budget WHERE name='차년도 이월금'`)[0].id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(q(`SELECT value FROM cgma_acc_settings WHERE key='sheet_dirty_2026'`), [{ value:'1' }], '시트와 연결된 연도는 웹 자료를 다시 쓴다');
  const view = (await h.call('GET')).body;
  const opening = view.entries.find(e => e.direction === 'opening');
  assert.equal(opening.category, '전년도 이월금');
  assert.equal(view.summary.income.items.find(i => i.name === '전년도 이월금').actual, 2347412);
  assert.equal(view.summary.income.budget, view.summary.income.items.reduce((n, i) => n + i.budget, 0));
});

test('2026-12-19 carry lines: 차년도 이월금은 남은 돈이 지출 맨 아래에 자동으로, 전년도 이월금은 수입 맨 위에 전년 최종 잔액으로', async () => {
  const h = harness('manager');
  await h.call('GET');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  assert.equal((await h.call('POST', '/budget', { direction:'out', name:'차년도 이월금', basis:'연말 잔액을 다음 해로', budget:0 })).status, 201);
  const dup = await h.call('POST', '/entries', { date:'2026-03-01', kind:'수입', category:'전년도 이월금', description:'중복', amount:1000 });
  assert.equal(dup.status, 400, '전년도 이월금은 시작 잔액 줄로만 잡힌다');
  const manual = await h.call('POST', '/entries', { date:'2026-12-31', kind:'지출', category:'차년도 이월금', description:'직접', amount:1000 });
  assert.equal(manual.status, 400, '차년도 이월금은 직접 입력하지 않는다(자동 계산)');
  const view = (await h.call('GET')).body, s = view.summary;
  const left = s.balance;
  assert.equal(s.carryForward, left);
  assert.equal(s.expense.items.at(-1).name, '차년도 이월금', '지출 맨 아래');
  assert.equal(s.expense.items.at(-1).actual, left, '올해 남은 돈 = 차년도 이월금 집행액');
  assert.equal(s.income.items[0].name, '전년도 이월금', '수입 맨 위');
  assert.equal(s.income.actual, s.expense.actual, '수입 합계 = 지출 합계');
  assert.equal(s.spent, s.income.actual - left);
  assert.ok(!s.checks.some(c => c.code === 'BALANCE_MISMATCH'));
  assert.equal(view.entries[0].direction, 'opening', '전년도 이월금 줄은 언제나 맨 앞');
  // 새 연도: 전년도 이월금(시작 잔액 줄·예산액) = 전년 차년도 이월금
  const started = await h.call('POST', '/years', { year:'2027' });
  assert.equal(started.body.carry, left);
  let y2027 = (await h.call('GET', '', null, '?year=2027')).body;
  const carryIn = () => y2027.summary.income.items.find(i => i.name === '전년도 이월금');
  assert.equal(y2027.entries[0].category, '전년도 이월금');
  assert.equal(carryIn().actual, left);
  assert.equal(carryIn().budget, left);
  assert.equal(y2027.summary.income.items[0].name, '전년도 이월금');
  // 2026년 장부가 바뀌면 2027년 전년도 이월금의 금액과 예산액이 함께 따라간다.
  await h.call('POST', '/entries', { date:'2026-11-30', kind:'수입', category:'기존회비', description:'늦은 회비', amount:60000 });
  y2027 = (await h.call('GET', '', null, '?year=2027')).body;
  assert.equal(y2027.entries.find(e => e.direction === 'opening').amount, left + 60000);
  assert.equal(carryIn().actual, left + 60000);
  assert.equal(carryIn().budget, left + 60000);
  assert.equal(carryIn().lines[0].basis, '2026년 결산 잔액');
  assert.equal((await h.call('GET')).body.summary.expense.items.at(-1).actual, left + 60000);
});

test('2026-12-19 carry split: 화면은 시작 잔액 줄을 수입 / 전년도 이월금으로 보이고 새 거래 항목에서 뺀다', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /const shownKind = entry => \(entry\.direction === 'opening' \? '수입' : entry\.kind\);/);
  assert.match(ui, /<td>\$\{esc\(shownKind\(entry\)\)\}<\/td><td>\$\{esc\(shownCategory\(entry\) \|\| UNCLASSIFIED\)\}<\/td>/);
  assert.match(ui, /categoriesFor\(kind\)\.filter\(name => !isCarryIn\(name\) && name !== CARRY_OUT\)/);
  // 차년도 이월금은 일자 없는 계산 줄로 세부내역 맨 아래에 보인다.
  assert.match(ui, /\.\.\.\(matches\(carryOutRow\) \? \[carryOutRow\] : \[\]\)\];/);
  assert.doesNotMatch(ui, /<td>이월<input/);
});

// 2026-12-28 회장 지시: 수입·지출 모두 전년 12월 1일 ~ 그해 11월 30일.
test('2026-12-28 회계연도: 12월 수입과 지출은 모두 다음 해 장부로 간다', async () => {
  const { ledgerYearFor } = await import('../cgma-accounting-core.js');
  assert.equal(ledgerYearFor({ date:'2026-12-14', kind:'수입', category:'신규회비' }), '2027');
  assert.equal(ledgerYearFor({ date:'2026-11-30', kind:'수입', category:'기존회비' }), '2026');
  assert.equal(ledgerYearFor({ date:'2026-12-14', kind:'지출', category:'회비' }), '2027');
  assert.equal(ledgerYearFor({ date:'2025-12-01', kind:'지출', category:'홍보비' }), '2026');
  assert.equal(ledgerYearFor({ date:'2026-11-30', kind:'지출', category:'홍보비' }), '2026');
  assert.equal(ledgerYearFor({ date:'2026-12-31', kind:'지출', category:'차년도 이월금' }), '2026');
  assert.equal(ledgerYearFor({ date:'2026-12-14', kind:'수입', category:'후원금' }), '2027');
  const h = harness('manager');
  await h.call('GET');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  const noNext = await h.call('POST', '/entries', { date:'2026-12-14', kind:'수입', category:'기존회비', description:'12월 회비', amount:60000 });
  assert.equal(noNext.status, 400, '다음 해 장부가 없으면 안내');
  assert.match(noNext.body.error, /12월 수입·지출은 2027년 장부/);
  assert.equal((await h.call('POST', '/years', { year:'2027' })).status, 201);
  const routed = await h.call('POST', '/entries', { date:'2026-12-14', kind:'수입', category:'기존회비', description:'12월 회비', amount:60000 });
  assert.equal(routed.status, 201);
  assert.equal(routed.body.year, '2027');
  assert.equal(routed.body.routed, true);
  const out = await h.call('POST', '/entries', { date:'2026-12-15', kind:'지출', category:'회의비', description:'12월 다과', amount:5000 });
  assert.equal(out.body.year, '2027');
  const y2026 = (await h.call('GET')).body, y2027 = (await h.call('GET', '', null, '?year=2027')).body;
  assert.ok(!y2026.entries.some(e => e.description === '12월 회비'));
  assert.ok(y2027.entries.some(e => e.description === '12월 회비' && e.date === '2026-12-14'));
  // 2027년 장부에서 2026-12 수입·지출을 바로 넣는다.
  assert.equal((await h.call('POST', '/entries', { date:'2026-12-16', kind:'수입', category:'기존회비', description:'12월 회비2', amount:60000 }, '?year=2027')).body.year, '2027');
  assert.equal((await h.call('POST', '/entries', { date:'2026-12-16', kind:'지출', category:'회의비', description:'다과2', amount:1000 }, '?year=2027')).body.year, '2027');
  // 수정으로 12월 회비가 되면 다음 해 장부로 옮긴다.
  const nov = y2026.entries.find(e => e.category === '기존회비');
  const moved = await h.call('PUT', `/entries/${nov.id}`, { date:'2026-12-01', kind:'수입', category:'기존회비', description:nov.description, amount:Math.abs(nov.amount), version:nov.version });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.year, '2027');
  assert.equal(moved.body.movedFrom, '2026');
  assert.ok((await h.call('GET', '', null, '?year=2027')).body.entries.some(e => e.id === nov.id));
  // 전체 돈은 그대로: 2026 잔액 + 2027 잔액(전년도 이월금 포함) 흐름이 맞는다.
  const a = (await h.call('GET')).body.summary, b = (await h.call('GET', '', null, '?year=2027')).body.summary;
  assert.equal(b.opening, a.carryForward, '2027 전년도 이월금 = 2026 차년도 이월금');
});

test('2026-12-19 fee year: 이미 올해 장부에 있는 12월 회비는 다음 해 장부가 있을 때 한 번 옮기고, 시트 연도는 다시 쓴다', async () => {
  const { migrateFeeYear, FEE_YEAR_MIGRATION } = await import('../cgma-accounting-control.js');
  const h = harness('manager');
  await h.call('GET');
  await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET });
  await h.call('POST', '/years', { year:'2027' });
  h.db.sqlite.exec(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES('00000000-0000-4000-8000-00000000f001','2026','2026-12-14',1,'수입','신규회비','홍인기',110000,1,'t','t','t','t'),('00000000-0000-4000-8000-00000000f002','2026','2026-12-13',1,'지출','총무비','총무',-100000,1,'t','t','t','t');
    DELETE FROM cgma_acc_settings WHERE key='${FEE_YEAR_MIGRATION}'; INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('sheet_hash_2026','h','t','t');`);
  await migrateFeeYear(h.db);
  await migrateFeeYear(h.db);
  const q = sql => h.db.sqlite.prepare(sql).all().map(r => ({ ...r }));
  assert.deepEqual(q(`SELECT year FROM cgma_acc_entries WHERE id LIKE '%f001'`), [{ year:'2027' }]);
  assert.deepEqual(q(`SELECT year FROM cgma_acc_entries WHERE id LIKE '%f002'`), [{ year:'2026' }], '12월 지출은 그대로');
  assert.deepEqual(q(`SELECT value FROM cgma_acc_settings WHERE key='sheet_dirty_2026'`), [{ value:'1' }]);
  const view = (await h.call('GET', '', null, '?year=2026')).body;
  assert.ok(view.summary.checks.some(c => c.code === 'LEDGER_YEAR'), '남은 12월 지출은 회계연도 이동 전이라 경고');
  h.db.sqlite.exec(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES('00000000-0000-4000-8000-00000000f003','2026','2026-12-20',1,'수입','기존회비','시트에서',60000,1,'t','t','t','t')`);
  assert.ok((await h.call('GET', '', null, '?year=2026')).body.summary.checks.some(c => c.code === 'LEDGER_YEAR'), '시트로 들어온 12월 회비는 경고');
});

test('2026-12-19 2027년 예산: 정기모임·정기총회 → 정기(상반기)·정기(하반기) (금액 그대로, 2027년만, 거래 항목도 함께)', async () => {
  const { migrateMeetingNames2027, MEETING_NAMES_MIGRATION } = await import('../cgma-accounting-control.js');
  const h = harness('manager');
  await h.call('GET');
  h.db.sqlite.exec(`DELETE FROM cgma_acc_settings WHERE key='${MEETING_NAMES_MIGRATION}';
    INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES
      ('m1','2027','out','정기모임','상반기 정기모임 식대 및 다과',800000,'',7,1,'t','t'),('m2','2027','out','정기총회','하반기 모임 및 정기총회 식대 및 다과',800000,'',8,1,'t','t'),
      ('m3','2026','out','정기총회','',800000,'',8,1,'t','t');
    INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES
      ('00000000-0000-4000-8000-0000000e2027','2027','2027-06-20',1,'지출','정기모임','상반기 모임 다과',-50000,1,'t','t','t','t'),
      ('00000000-0000-4000-8000-0000000e2026','2026','2026-12-17',1,'지출','정기총회','정기총회다과',-79500,1,'t','t','t','t');
    INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('sheet_hash_2027','h','t','t');`);
  const audits = () => Number(h.db.sqlite.prepare(`SELECT count(*) AS n FROM cgma_acc_audit WHERE action='meeting-names-migration'`).get().n);
  const before = audits();
  await migrateMeetingNames2027(h.db);
  await migrateMeetingNames2027(h.db);
  const q = sql => h.db.sqlite.prepare(sql).all().map(r => ({ ...r }));
  assert.deepEqual(q(`SELECT id,name,budget,basis FROM cgma_acc_budget WHERE id IN ('m1','m2','m3') ORDER BY id`), [
    { id:'m1', name:'정기(상반기)', budget:800000, basis:'상반기 정기모임 식대 및 다과' },
    { id:'m2', name:'정기(하반기)', budget:800000, basis:'하반기 모임 및 정기총회 식대 및 다과' },
    { id:'m3', name:'정기총회', budget:800000, basis:'' },
  ], '2026년은 그대로');
  assert.deepEqual(q(`SELECT year,category FROM cgma_acc_entries WHERE id LIKE '%0000000e20%' ORDER BY year`), [{ year:'2026', category:'정기총회' }, { year:'2027', category:'정기(상반기)' }]);
  assert.deepEqual(q(`SELECT value FROM cgma_acc_settings WHERE key='sheet_dirty_2027'`), [{ value:'1' }]);
  assert.equal(audits() - before, 1, '두 번 불러도 한 번만');
});

test('2026-12-19 2027년 예산: 지출 후원금 50만원(청계면민의날 후원)·기념품 −50만원, 수입·지출 물품후원·금전후원 추가', async () => {
  const { ensureAccountingSchema, migrateSupportItems2027, SUPPORT_ITEMS_MIGRATION } = await import('../cgma-accounting-control.js');
  const db = d1();
  db.sqlite.exec(`CREATE TABLE cgma_acc_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`);
  db.sqlite.exec(`CREATE TABLE cgma_acc_budget (id TEXT PRIMARY KEY, year TEXT NOT NULL, direction TEXT NOT NULL, name TEXT NOT NULL, basis TEXT NOT NULL DEFAULT '', budget INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '')`);
  db.sqlite.exec(`INSERT INTO cgma_acc_budget(id,year,direction,name,budget) VALUES ('x','2027','out','회의비',2000000)`);
  await ensureAccountingSchema(db);
  const order = dir => db.sqlite.prepare(`SELECT name, budget, basis FROM cgma_acc_budget WHERE year='2027' AND direction=? ORDER BY sort`).all(dir).map(r => ({ ...r }));
  const out = order('out'), inc = order('in');
  const names = list => list.map(r => r.name);
  assert.deepEqual(names(inc).slice(3, 6), ['후원금', '물품후원', '금전후원'], '수입: 후원금 다음에');
  const i = names(out).indexOf('축제비');
  assert.deepEqual(names(out).slice(i, i + 4), ['축제비', '후원금', '물품후원', '금전후원'], '지출: 축제비 다음에');
  assert.deepEqual(out.find(r => r.name === '후원금'), { name:'후원금', budget:500000, basis:'청계면민의날 후원' });
  assert.equal(out.find(r => r.name === '기념품').budget, 1100000, '기념품 1,600,000 → 1,100,000');
  assert.equal(out.reduce((a, r) => a + r.budget, 0), 8047412, '지출 합계 그대로');
  assert.equal(names(out).at(-1), '차년도 이월금', '차년도 이월금은 맨 끝 그대로');
  // 다시 불러도(표시를 지워도) 이미 있는 항목은 다시 넣지 않고 기념품도 또 빼지 않는다.
  db.sqlite.exec(`DELETE FROM cgma_acc_settings WHERE key='${SUPPORT_ITEMS_MIGRATION}'`);
  await migrateSupportItems2027(db);
  assert.equal(order('out').length, out.length);
  assert.equal(order('out').find(r => r.name === '기념품').budget, 1100000);
});

test('2026-12-19 지출 영수증: 총무가 거래마다 사진을 올리고(정회원은 못 봄), 거래를 지우면 함께 지워진다', async () => {
  const store = new Map();
  const R2_BUCKET = { put:async (k, v, o) => { store.set(k, { v:new Uint8Array(v), type:o?.httpMetadata?.contentType }); }, get:async k => store.has(k) ? { body:store.get(k).v } : null, delete:async k => { store.delete(k); } };
  const db = d1();
  let role = 'manager';
  const deps = { base:BASE, json, adminSession:async () => ({ response:json({}, 403) }), supabaseJson:async path => path.startsWith('/auth') ? { id:'u', email:`${role}@cgma.kr` } : [{ tenant:'cheonggye', tenant_id:'x', authorization_role:role === 'manager' ? 'admin' : 'member' }], workspaceSlugs:new Set(['cheonggye', 'cgma']), adminRoles:new Set(['admin', 'manager', 'owner']) };
  const raw = (method, path, body, headers = {}) => handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting${path}?year=2026`, { method, headers:{ authorization:'Bearer a.b.c', ...headers }, body }), { DB:db, R2_BUCKET }, deps);
  const jsonCall = async (method, path, body) => { const r = await raw(method, path, body ? JSON.stringify(body) : undefined, { 'content-type':'application/json' }); return { status:r.status, body:await r.json() }; };
  await jsonCall('GET', '');
  await jsonCall('POST', '/budget', { direction:'out', name:'운영비', basis:'', budget:'100000' });
  const made = await jsonCall('POST', '/entries', { date:'2026-11-18', kind:'지출', category:'운영비', description:'복사용지', amount:'12000' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const entryId = made.body.id;
  const jpg = new Uint8Array([255, 216, 255, 9]);
  assert.equal((await raw('POST', `/entries/${entryId}/receipts`, 'x', { 'content-type':'text/plain' })).status, 400, '사진만');
  const up1 = await raw('POST', `/entries/${entryId}/receipts`, jpg, { 'content-type':'image/jpeg' });
  const up2 = await raw('POST', `/entries/${entryId}/receipts`, jpg, { 'content-type':'image/jpeg' });
  assert.equal(up1.status, 201); assert.equal(up2.status, 201);
  const r1 = (await up1.json()).id;
  const view = (await jsonCall('GET', '')).body;
  assert.equal(view.receipts[entryId].length, 2, '한 거래에 여러 장');
  const image = await raw('GET', `/receipts/${r1}`);
  assert.equal(image.status, 200);
  assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [...jpg]);
  role = 'member';
  assert.equal((await raw('GET', `/receipts/${r1}`)).status, 403, '정회원은 영수증을 못 본다');
  assert.equal((await jsonCall('GET', '')).body.receipts, undefined, '정회원 화면에는 영수증 목록이 없다');
  assert.equal((await raw('POST', `/entries/${entryId}/receipts`, jpg, { 'content-type':'image/jpeg' })).status, 403);
  role = 'manager';
  assert.equal((await jsonCall('DELETE', `/receipts/${r1}`)).status, 200);
  assert.equal(store.size, 1);
  const entry = (await jsonCall('GET', '')).body.entries.find(e => e.id === entryId);
  assert.equal((await jsonCall('DELETE', `/entries/${entryId}`, { version:entry.version })).status, 200);
  assert.equal(store.size, 0, '거래를 지우면 영수증 사진도 지운다');
  assert.equal(db.sqlite.prepare(`SELECT count(*) AS n FROM cgma_acc_receipts`).get().n, 0);
});

test('시트에서 다시 가져와 거래 id가 바뀌어도 영수증은 같은 거래로 다시 이어진다', async () => {
  const { relinkReceipts } = await import('../cgma-accounting-control.js');
  const old = [
    { id:'o1', date:'2026-12-17', kind:'지출', category:'정기총회', description:'정기총회다과', amount:-79500 },
    { id:'o2', date:'2026-12-15', kind:'지출', category:'홍보비', description:'태화광고', amount:-120000 },
    { id:'o3', date:'2026-11-06', kind:'지출', category:'홍보비', description:'삭제된 거래', amount:-1 },
  ];
  const fresh = [
    { id:'n1', date:'2026-12-17', kind:'지출', category:'정기총회', description:'정기총회다과', amount:-79500 },
    { id:'n2', date:'2026-12-15', kind:'지출', category:'홍보비', description:'태화광고(현수막)', amount:-120000 },
  ];
  assert.deepEqual(relinkReceipts(old, fresh), [['o1', 'n1'], ['o2', 'n2']], '내역만 고친 거래는 일자·구분·금액으로 잇고, 없어진 거래는 잇지 않는다');
});

test('2026-12-19 탭: 총괄표 · 세부내역 · 통장현황 · 설정 · 변경이력 순서, 예산 대비 집행 → 총괄표', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  const tabs = ui.match(/const TABS = (\[.*\]);/)[1];
  assert.deepEqual([...tabs.matchAll(/\['(\w+)','([^']+)'/g)].map(m => m[2]), ['총괄표', '세부내역', '통장현황', '설정', '변경이력']);
  assert.doesNotMatch(tabs, /예산 대비 집행/);
  assert.match(tabs, /\['settings','설정', true\], \['audit','변경이력', true\]/, '설정·변경이력은 여전히 관리자만');
});

// 2026-12-20 회장 요청: 마이페이지(회원 화면)에서는 관리자도 관리 기능 없이 회원 화면만.
test('2026-12-20 member pages mount the accounting module as member view even for managers', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  const member = readFileSync(new URL('../cgma-accounting-member.js', import.meta.url), 'utf8');
  assert.match(ui, /viewAs = 'auto' \}\) \{/);
  assert.match(ui, /const isManager = \(\) => viewAs !== 'member' && data\?\.role === 'manager';/);
  assert.match(member, /viewAs: 'member'/);
  const admin = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');
  assert.doesNotMatch(admin, /viewAs: ?'member'/, '사이트관리는 관리 화면 그대로');
});

test('2026-12-28 지워진 통장 줄을 변경이력에서 한 번만 되살리고, 떨어져 나간 통장사본을 다시 잇는다', async () => {
  const { ensureAccountingSchema, ACCOUNT_RESTORE_MIGRATION } = await import('../cgma-accounting-control.js');
  const h = harness('manager'), q = sql => h.db.sqlite.prepare(sql);
  await ensureAccountingSchema(h.db);
  const add = q(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES(?,?,?,?)`);
  const row = (id, purpose, bank, number, sort) => ({ id, purpose, bank, number, balance:1000, note:'비고', sort, version:3 });
  q(`INSERT INTO cgma_acc_accounts(id,purpose,bank,number,balance,note,sort,version,updated_by,updated_at) VALUES('keep','적립금 계좌','신협','555 666',5,'',2,1,'t','t')`).run();
  add.run('account-delete', 'x', JSON.stringify({ removed:row('gone', '수입금 계좌', '신한', '111 222', 1) }), '2026-12-28T11:08:00.000Z');
  add.run('account-delete', 'x', JSON.stringify({ removed:row('old', '옛 통장', '농협', '999', 9) }), '2026-12-11T11:08:00.000Z');
  add.run('account-delete', 'x', JSON.stringify({ removed:row('dup', '적립금 계좌', '신협', '555-666', 2) }), '2026-12-28T11:09:00.000Z');
  add.run('account-proof-upload', 'x', JSON.stringify({ id:'p1', account:'lost-id', purpose:'수입금 계좌' }), '2026-12-11T00:00:00.000Z');
  q(`INSERT INTO cgma_acc_proofs(id,year,account_id,r2_key,content_type,uploaded_by,uploaded_at) VALUES('p1','2026','lost-id','k','image/jpeg','x','2026-12-11'),('p2','2026','unknown','k2','image/jpeg','x','2026-12-11')`).run();
  q(`INSERT INTO cgma_acc_proof_public(proof_id,published_by,published_at) VALUES('p1','x','t')`).run();
  q(`INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('sheet_hash_2026','abc','t','t')`).run();
  q(`DELETE FROM cgma_acc_settings WHERE key=?`).run(ACCOUNT_RESTORE_MIGRATION);
  const again = { sqlite:h.db.sqlite, prepare:h.db.prepare, batch:h.db.batch };
  await ensureAccountingSchema(again);
  const list = q(`SELECT id,purpose,number,balance,note FROM cgma_acc_accounts ORDER BY sort`).all();
  assert.deepEqual(list.map(a => a.id), ['gone', 'keep']);
  assert.equal(list[0].balance, 1000); assert.equal(list[0].note, '비고');
  assert.equal(q(`SELECT account_id a FROM cgma_acc_proofs WHERE id='p1'`).get().a, 'gone');
  assert.equal(q(`SELECT account_id a FROM cgma_acc_proofs WHERE id='p2'`).get().a, 'unknown', '용도를 모르는 사진은 그대로 둔다');
  assert.equal(q(`SELECT count(*) n FROM cgma_acc_proof_public`).get().n, 0, '다시 이은 사진은 공개를 꺼 둔다');
  assert.equal(q(`SELECT value v FROM cgma_acc_settings WHERE key='sheet_dirty_2026'`).get().v, '1', '시트에도 다시 쓴다');
  q(`DELETE FROM cgma_acc_accounts WHERE id='gone'`).run();
  await ensureAccountingSchema({ sqlite:h.db.sqlite, prepare:h.db.prepare, batch:h.db.batch });
  assert.equal(q(`SELECT count(*) n FROM cgma_acc_accounts`).get().n, 1, '한 번만 실행');
});
test('통장현황에는 통장 삭제 단추가 없고, 사진은 작게 줄여 「업로드하는 중」을 보이며 올린다', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8'), ev = readFileSync(new URL('../ledger-evidence-ui.js', import.meta.url), 'utf8');
  assert.doesNotMatch(ui, /data-account-delete|accountDelete/);
  assert.match(ui, />통장사본 삭제<\/button>/);
  assert.match(ui, /1400 \/ Math\.max/); assert.match(ui, /350_000/); assert.match(ui, /업로드하는 중…/);
  assert.match(ui, /note\?\.painted !== true/);
  assert.match(ev, /MAX_BYTES=450_000,MAX_AREA=1_900_000/); assert.match(ev, /업로드하는 중입니다…/);
});

test('2026-12-28 회계연도 변경: 이미 적힌 12월 거래를 다음 해 장부로 한 번 옮기고, 영수증·이월금이 따라간다', async () => {
  const { migrateFiscalYear, FISCAL_YEAR_MIGRATION } = await import('../cgma-accounting-control.js');
  const h = harness('manager'), q = sql => h.db.sqlite.prepare(sql).all().map(r => ({ ...r }));
  await h.call('GET'); await h.call('POST', '/import', { year:'2026', sheetUrl:SHEET }); await h.call('POST', '/years', { year:'2027' });
  const ins = (id, date, kind, category, amount) => h.db.sqlite.exec(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES('${id}','2026','${date}',1,'${kind}','${category}','${id}',${amount},1,'t','t','t','t')`);
  ins('dec-out', '2026-12-17', '지출', '정기총회', -900000); ins('dec-in', '2026-12-10', '수입', '후원금', 100000); ins('nov', '2026-11-30', '지출', '홍보비', -10000);
  h.db.sqlite.exec(`INSERT INTO cgma_acc_receipts(id,year,entry_id,r2_key,content_type,uploaded_by,uploaded_at) VALUES('r1','2026','dec-out','k','image/jpeg','t','t'); DELETE FROM cgma_acc_settings WHERE key='${FISCAL_YEAR_MIGRATION}'; INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('sheet_hash_2026','h','t','t')`);
  const total = q(`SELECT SUM(amount) n FROM cgma_acc_entries WHERE kind<>'이월'`)[0].n;
  await migrateFiscalYear(h.db);
  assert.deepEqual(q(`SELECT id,year,category FROM cgma_acc_entries WHERE id IN ('dec-out','dec-in','nov') ORDER BY id`), [{ id:'dec-in', year:'2027', category:'후원금' }, { id:'dec-out', year:'2027', category:'정기(하반기)' }, { id:'nov', year:'2026', category:'홍보비' }]);
  assert.equal(q(`SELECT year FROM cgma_acc_receipts WHERE id='r1'`)[0].year, '2027');
  assert.equal(q(`SELECT SUM(amount) n FROM cgma_acc_entries WHERE kind<>'이월'`)[0].n, total, '전체 금액은 그대로');
  assert.equal(q(`SELECT value v FROM cgma_acc_settings WHERE key='sheet_dirty_2026'`)[0].v, '1');
  assert.match(q(`SELECT detail d FROM cgma_acc_audit WHERE action='fiscal-year-migration' ORDER BY id DESC`)[0].d, /"dec-out","2026","정기총회"/, '원래 연도·항목을 남긴다');
  h.db.sqlite.exec(`DELETE FROM cgma_acc_settings WHERE key='sheet_dirty_2026' OR key='sheet_hash_2026'`);
  const a = (await h.call('GET')).body, b = (await h.call('GET', '', null, '?year=2027')).body;
  assert.equal(b.summary.opening, a.summary.carryForward);
  assert.ok(![a, b].some(v => v.summary.checks.some(c => c.code === 'LEDGER_YEAR')));
  ins('dec-late', '2026-12-20', '지출', '홍보비', -1); await migrateFiscalYear(h.db);
  assert.equal(q(`SELECT year FROM cgma_acc_entries WHERE id='dec-late'`)[0].year, '2026', '한 번만 실행');
});
