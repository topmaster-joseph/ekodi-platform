// 청계면상인회 수입·지출(예결산) API — 원본은 에코디 DB(D1, cgma_acc_* 테이블). 다른 조직 회계와 섞지 않는다.
// GET    {BASE}/cheonggye-accounting?year=2026        정회원(열람)·총무/임원(전체)
// POST   …/entries · PUT/DELETE …/entries/{id}         총무: 거래 입력·수정·삭제(version 일치 시)
// POST   …/budget  · PUT/DELETE …/budget/{id}          총무: 예산 항목 추가·수정·삭제
// POST   …/accounts· PUT/DELETE …/accounts/{id}        총무: 통장현황
// POST   …/years  {year}                               총무: 새 연도 시작(전년 예산 복사 + 전년 잔액 이월)
// POST   …/import {year}                               총무: 기존 구글시트 자료 1회 가져오기(해당 연도가 비어 있을 때만)
// GET    …/audit                                       총무: 최근 변경 이력
// PUT    …/settings {sourceUrl, sourceVisibleToMembers, publicYears, syncWithSource, syncPrefer}  총무: 원본 문서 링크·총회 공개 연도·원본 시트 동기화
// 원본 시트 동기화(syncWithSource): 원본 링크가 구글시트이면 조회 때 시트 변경을 불러오고, 웹 수정은 같은 시트에 다시 쓴다(cgma-accounting-sheet-sync.js).
// GET    …/public-summary?year=2026                    누구나: 총무가 공개한 연도의 항목별 예산·결산 합계만(거래·이름·계좌 없음)
import {
  buildEntries, accountingView, normalizeEntryInput, normalizeBudgetInput, normalizeAccountInput, toAmount,
  parseCsv, importRecordsFromSheet, ledgerSheetName, budgetSheetName, CARRY_IN, CARRY_OUT, isCarryIn, carryForwardOf, ledgerYearFor, fiscalYearOf,
} from './cgma-accounting-core.js';
import { readSheetYear, writeSheetYear, sheetIdFromUrl as syncSheetId } from './cgma-accounting-sheet-sync.js';

export const CGMA_ACCOUNTING_PATH = '/cheonggye-accounting';
// 최초 이전 전용: 총무가 붙여 넣은 기존 시트 링크(링크 공개 상태)에서 `세부내역{연도}`·`예결산{연도}` 탭을 CSV로 읽는다.
// 시트 주소는 저장소·DB에 남기지 않는다(쓰기 없음, 이전 후 사용하지 않음).
const sheetIdFromUrl = value => /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})/.exec(String(value || ''))?.[1] || '';

const readySchemas = new WeakSet();
const PROOF_TYPES = new Map([['image/jpeg','jpg'],['image/png','png'],['image/webp','webp']]);
const PROOF_MAX_BYTES = 5 * 1024 * 1024;
const RECEIPT_MAX_PER_ENTRY = 10;

export async function ensureAccountingSchema(db) {
  if (readySchemas.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_entries (id TEXT PRIMARY KEY, year TEXT NOT NULL, entry_date TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS cgma_acc_entries_year ON cgma_acc_entries(year, entry_date, seq)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_budget (id TEXT PRIMARY KEY, year TEXT NOT NULL, direction TEXT NOT NULL, name TEXT NOT NULL, basis TEXT NOT NULL DEFAULT '', budget INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS cgma_acc_budget_year ON cgma_acc_budget(year, direction, sort)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_proofs (id TEXT PRIMARY KEY, year TEXT NOT NULL, account_id TEXT NOT NULL, r2_key TEXT NOT NULL, content_type TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, uploaded_by TEXT NOT NULL, uploaded_at TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS cgma_acc_proofs_account ON cgma_acc_proofs(year, account_id, uploaded_at)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_proof_public (proof_id TEXT PRIMARY KEY, published_by TEXT NOT NULL, published_at TEXT NOT NULL)`),
    // 2026-12-19 회장 요청: 지출 거래마다 영수증 사진(찍거나 골라서 올림). 이미지는 통장사본과 같은 R2 저장소, 총무·임원만 본다.
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_receipts (id TEXT PRIMARY KEY, year TEXT NOT NULL, entry_id TEXT NOT NULL, r2_key TEXT NOT NULL, content_type TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, uploaded_by TEXT NOT NULL, uploaded_at TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS cgma_acc_receipts_entry ON cgma_acc_receipts(entry_id, uploaded_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS cgma_acc_receipts_year ON cgma_acc_receipts(year)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_accounts (id TEXT PRIMARY KEY, purpose TEXT NOT NULL, bank TEXT NOT NULL, number TEXT NOT NULL DEFAULT '', balance INTEGER, note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_acc_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, actor TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`),
  ]);
  await migrateReserveBudget(db);
  await migrateBudget2027FromAdjusted2026(db);
  await migrateCarrySplit(db);
  await migrateFeeYear(db);
  await migrateMeetingNames2027(db);
  await migrateSupportItems2027(db);
  await migrateAccountRestore(db);
  await migrateFiscalYear(db);
  readySchemas.add(db);
}

// 2026-12-08 회장 요청: 2027년 예산안을 조정된 2026년 예산(원본 시트 예결산2026)과 같은 항목·금액으로 맞춘다.
// 2027년 거래(이월 제외)가 하나도 없을 때 한 번만 실행. 이월금은 2026년 결산 후 실제 잔액으로 고친다.
const BUDGET_2027_MIGRATION = 'migration_budget_2027_from_2026_20261208';
const BUDGET_2027 = [
  ['in',CARRY_IN,'2026년 결산 잔액',2347412],['in','기존회비','기존회원 50명×연6만원',3000000],['in','신규회비','신규회원 20명×연11만원',2200000],['in','후원금','축제 및 행사 찬조',500000],['in','기타','예금 이자 등',0],
  ['out','회장비','회장 활동비 월 50,000원 × 12개월',0],['out','국장비','국장 활동비 월 50,000원 × 12개월',600000],['out','총무비','총무 활동비 월 50,000원 × 12개월',600000],['out','운영비','홈페이지, 복사용지 등 소모품',1000000],
  ['out','회의비','임원·운영위원 회의 식대 및 다과',500000],['out','정기(상반기)','상반기 정기모임 식대 및 다과',800000],['out','정기(하반기)','하반기 모임 및 정기총회 식대 및 다과',800000],['out','공과금','(사무실용 자담치킨 임차료 및 공과금 등 )',0],
  ['out','홍보비','현수막, 전단지 등 제작',1000000],['out','기념품','상반기, 하반기 겸 정기총회 기념품(연2회)',1600000],['out','축제비','골목축제 운영 경비/인건비',500000],['out','적립금','상인 역량강화 적립금 (신협 적립금 계좌로 이체)',600000],['out','예비비','예비비',47412],
  ['out',CARRY_OUT,'연말 잔액을 다음 해 전년도 이월금으로 넘김',0],
];
export async function migrateBudget2027FromAdjusted2026(db) {
  const done = await db.prepare(`SELECT value FROM cgma_acc_settings WHERE key=?`).bind(BUDGET_2027_MIGRATION).first();
  if (done) return;
  const at = new Date().toISOString();
  const used = await db.prepare(`SELECT count(*) AS n FROM cgma_acc_entries WHERE year='2027' AND kind<>'이월'`).first();
  const hasYear = await db.prepare(`SELECT count(*) AS n FROM cgma_acc_budget WHERE year='2027'`).first();
  const statements = [];
  if (Number(used?.n || 0) === 0 && Number(hasYear?.n || 0) > 0) {
    statements.push(db.prepare(`DELETE FROM cgma_acc_budget WHERE year='2027'`));
    BUDGET_2027.forEach(([direction, name, basis, budget], index) => statements.push(db.prepare(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,'',?,1,'system:budget-2027-migration',?)`).bind(crypto.randomUUID(), '2027', direction, name, basis, budget, index + 1, at)));
    statements.push(db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('budget-2027-from-2026','system',?,?)`).bind(JSON.stringify({ year:'2027', items:BUDGET_2027.length, income:8047412, expense:8047412 }), at));
  }
  statements.push(db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(BUDGET_2027_MIGRATION, statements.length ? 'done' : 'skipped', 'system', at));
  await db.batch(statements);
}

// 2026-12-07 회장 결정: 적립금은 수입 항목이 아니라 지출 '적립금'(신협 적립금 계좌로 이체)으로 처리한다.
// 원본 시트가 있는 2026년은 시트에서 바로 고쳤고, 시트가 없는 2027년 장부만 한 번 정리한다(이미 거래가 있으면 건드리지 않음).
const RESERVE_MIGRATION = 'migration_reserve_budget_20261207';
const RESERVE_BASIS = '상인 역량강화 적립금 (신협 적립금 계좌로 이체)';
export async function migrateReserveBudget(db) {
  const done = await db.prepare(`SELECT value FROM cgma_acc_settings WHERE key=?`).bind(RESERVE_MIGRATION).first();
  if (done) return;
  const at = new Date().toISOString();
  await db.batch([
    db.prepare(`DELETE FROM cgma_acc_budget WHERE year='2027' AND direction='in' AND name='적립금' AND budget=0 AND NOT EXISTS (SELECT 1 FROM cgma_acc_entries WHERE year='2027' AND category='적립금')`),
    db.prepare(`UPDATE cgma_acc_budget SET basis=?, version=version+1, updated_by='system:reserve-migration', updated_at=? WHERE year='2027' AND direction='out' AND name='적립금' AND basis<>?`).bind(RESERVE_BASIS, at, RESERVE_BASIS),
    db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(RESERVE_MIGRATION, 'done', 'system', at),
    db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('budget-reserve-migration','system',?,?)`).bind(JSON.stringify({ year:'2027', moved:'수입 적립금 → 지출 적립금' }), at),
  ]);
}

// 2026-12-19 회장 요청: 이월금 → 수입 '전년도 이월금' + 지출 '차년도 이월금'.
// 시작 잔액 줄(kind '이월')의 항목명과 예산 항목명을 바꾸고, 차년도 이월금(0원) 예산줄을 연도마다 한 번 넣는다.
// 시트와 연결된 연도는 웹 자료를 시트에 다시 쓰도록 표시(dirty)해, 옛 이름이 시트에서 거꾸로 들어오지 않게 한다.
export const CARRY_SPLIT_MIGRATION = 'migration_carry_split_20261219';
export const CARRY_OUT_BASIS = '연말 잔액을 다음 해 전년도 이월금으로 넘김';
export async function migrateCarrySplit(db) {
  const at = new Date().toISOString();
  // 먼저 표시를 차지한 쪽만 실행한다(동시 실행 시 예산줄 중복 방지).
  const claim = await db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(CARRY_SPLIT_MIGRATION, 'running', 'system', at).run();
  if (!Number(claim?.meta?.changes)) return;
  const years = await db.prepare(`SELECT year, MAX(sort) AS sort, SUM(CASE WHEN direction='out' AND name=? THEN 1 ELSE 0 END) AS has_out FROM cgma_acc_budget GROUP BY year`).bind(CARRY_OUT).all();
  const synced = await db.prepare(`SELECT key FROM cgma_acc_settings WHERE key LIKE 'sheet_hash_%' AND value<>''`).all();
  const statements = [
    db.prepare(`UPDATE cgma_acc_entries SET category=?, version=version+1, updated_by='system:carry-split', updated_at=? WHERE kind='이월' AND category<>?`).bind(CARRY_IN, at, CARRY_IN),
    db.prepare(`UPDATE cgma_acc_budget SET name=?, version=version+1, updated_by='system:carry-split', updated_at=? WHERE direction='in' AND name='이월금'`).bind(CARRY_IN, at),
  ];
  const added = [];
  for (const row of years.results || []) {
    if (Number(row.has_out)) continue;
    added.push(String(row.year));
    statements.push(db.prepare(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES(?,?,'out',?,?,0,'',?,1,'system:carry-split',?)`).bind(crypto.randomUUID(), String(row.year), CARRY_OUT, CARRY_OUT_BASIS, (Number(row.sort) || 0) + 1, at));
  }
  for (const row of synced.results || []) {
    const year = String(row.key).slice('sheet_hash_'.length);
    if (/^20\d{2}$/.test(year)) statements.push(db.prepare(`INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).bind(`sheet_dirty_${year}`, '1', 'system:carry-split', at));
  }
  statements.push(db.prepare(`UPDATE cgma_acc_settings SET value='done', updated_at=? WHERE key=?`).bind(at, CARRY_SPLIT_MIGRATION));
  statements.push(db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('carry-split-migration','system',?,?)`).bind(JSON.stringify({ renamed:'이월금 → 전년도 이월금', addedCarryOut:added }), at));
  await db.batch(statements);
}

// 2026-12-19 회장 요청: 2027년 예산의 「정기모임」·「정기총회」 이름을 「정기(상반기)」·「정기(하반기)」로 바꾼다.
// 금액·산출근거는 그대로, 2027년만(2026년 장부는 그대로). 같은 이름으로 적힌 2027년 지출 거래의 항목도 함께 바꿔 집행액이 끊기지 않게 하고,
// 시트와 연결돼 있으면 웹 자료를 시트에 다시 쓰도록 표시해 옛 이름이 거꾸로 들어오지 않게 한다.
export const MEETING_NAMES_MIGRATION = 'migration_meeting_names_2027_20261219';
export const MEETING_RENAMES_2027 = Object.freeze([['정기모임', '정기(상반기)'], ['정기총회', '정기(하반기)']]);
export async function migrateMeetingNames2027(db) {
  const at = new Date().toISOString();
  const claim = await db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(MEETING_NAMES_MIGRATION, 'running', 'system', at).run();
  if (!Number(claim?.meta?.changes)) return;
  const sheet = await db.prepare(`SELECT value FROM cgma_acc_settings WHERE key='sheet_hash_2027'`).first();
  const statements = [];
  for (const [from, to] of MEETING_RENAMES_2027) {
    statements.push(db.prepare(`UPDATE cgma_acc_budget SET name=?, version=version+1, updated_by='system:meeting-names', updated_at=? WHERE year='2027' AND direction='out' AND name=?`).bind(to, at, from));
    statements.push(db.prepare(`UPDATE cgma_acc_entries SET category=?, version=version+1, updated_by='system:meeting-names', updated_at=? WHERE year='2027' AND kind='지출' AND category=?`).bind(to, at, from));
  }
  if (sheet?.value) statements.push(db.prepare(`INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('sheet_dirty_2027','1','system:meeting-names',?) ON CONFLICT(key) DO UPDATE SET value='1',updated_by=excluded.updated_by,updated_at=excluded.updated_at`).bind(at));
  statements.push(db.prepare(`UPDATE cgma_acc_settings SET value='done', updated_at=? WHERE key=?`).bind(at, MEETING_NAMES_MIGRATION));
  statements.push(db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('meeting-names-migration','system',?,?)`).bind(JSON.stringify({ year:'2027', renamed:MEETING_RENAMES_2027.map(([a, b]) => `${a} → ${b}`) }), at));
  await db.batch(statements);
}

// 2026-12-19 회장 요청: 2027년 예산 — 지출 「후원금」 500,000원(청계면민의날 후원) 추가, 같은 금액을 「기념품」에서 뺀다(지출 합계 그대로).
// 수입·지출 모두에 「물품후원」·「금전후원」 항목(0원)을 더한다. 2027년 예산이 있을 때 한 번만, 이미 있는 항목은 다시 넣지 않는다.
export const SUPPORT_ITEMS_MIGRATION = 'migration_support_items_2027_20261219';
export const SUPPORT_ITEMS_2027 = Object.freeze({
  out:{ after:'축제비', items:[['후원금', '청계면민의날 후원', 500000], ['물품후원', '', 0], ['금전후원', '', 0]] },
  in:{ after:'후원금', items:[['물품후원', '', 0], ['금전후원', '', 0]] },
});
export async function migrateSupportItems2027(db) {
  const at = new Date().toISOString();
  const claim = await db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(SUPPORT_ITEMS_MIGRATION, 'running', 'system', at).run();
  if (!Number(claim?.meta?.changes)) return;
  const rows = (await db.prepare(`SELECT id,direction,name,budget,sort FROM cgma_acc_budget WHERE year='2027' ORDER BY sort`).all()).results || [];
  if (!rows.length) { await db.prepare(`UPDATE cgma_acc_settings SET value='skipped', updated_at=? WHERE key=?`).bind(at, SUPPORT_ITEMS_MIGRATION).run(); return; }
  const has = (direction, name) => rows.some(r => r.direction === direction && r.name === name);
  const statements = [], added = [];
  let giftCut = null;
  // 정렬 순서가 큰 쪽(지출)부터 넣어야 앞쪽(수입)을 넣을 때 함께 밀려도 순서가 맞다.
  for (const direction of ['out', 'in']) {
    const { after, items } = SUPPORT_ITEMS_2027[direction];
    const todo = items.filter(([name]) => !has(direction, name));
    if (!todo.length) continue;
    const anchor = rows.filter(r => r.direction === direction && r.name === after).map(r => Number(r.sort) || 0);
    const base = anchor.length ? Math.max(...anchor) : Math.max(0, ...rows.filter(r => r.direction === direction).map(r => Number(r.sort) || 0));
    statements.push(db.prepare(`UPDATE cgma_acc_budget SET sort=sort+? WHERE year='2027' AND sort>?`).bind(todo.length, base));
    todo.forEach(([name, basis, budget], index) => {
      statements.push(db.prepare(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES(?,'2027',?,?,?,?,'',?,1,'system:support-items',?)`).bind(crypto.randomUUID(), direction, name, basis, budget, base + 1 + index, at));
      added.push(`${direction === 'in' ? '수입' : '지출'} ${name} ${budget}원`);
    });
    if (direction === 'out' && todo.some(([name]) => name === '후원금')) {
      const gift = rows.filter(r => r.direction === 'out' && r.name === '기념품').sort((a, b) => Number(b.budget) - Number(a.budget))[0];
      if (gift && Number(gift.budget) >= 500000) {
        statements.push(db.prepare(`UPDATE cgma_acc_budget SET budget=budget-500000, version=version+1, updated_by='system:support-items', updated_at=? WHERE id=?`).bind(at, gift.id));
        giftCut = { from:Number(gift.budget), to:Number(gift.budget) - 500000 };
      }
    }
  }
  const sheet = await db.prepare(`SELECT value FROM cgma_acc_settings WHERE key='sheet_hash_2027'`).first();
  if (sheet?.value && statements.length) statements.push(db.prepare(`INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES('sheet_dirty_2027','1','system:support-items',?) ON CONFLICT(key) DO UPDATE SET value='1',updated_by=excluded.updated_by,updated_at=excluded.updated_at`).bind(at));
  statements.push(db.prepare(`UPDATE cgma_acc_settings SET value='done', updated_at=? WHERE key=?`).bind(at, SUPPORT_ITEMS_MIGRATION));
  statements.push(db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('support-items-migration','system',?,?)`).bind(JSON.stringify({ year:'2027', added, giftCut }), at));
  await db.batch(statements);
}

// 2026-12-19 회장 결정: 12월에 낸 회비는 다음 해 회비 수입. 이미 올해 장부에 있는 12월 회비를 다음 해 장부(있을 때만)로 한 번 옮긴다.
export const FEE_YEAR_MIGRATION = 'migration_fee_year_20261219';
export async function migrateFeeYear(db) {
  const at = new Date().toISOString();
  const claim = await db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(FEE_YEAR_MIGRATION, 'running', 'system', at).run();
  if (!Number(claim?.meta?.changes)) return;
  const rows = await db.prepare(`SELECT e.id, e.year FROM cgma_acc_entries e WHERE e.kind='수입' AND e.category LIKE '%회비%' AND substr(e.entry_date,6,2)='12' AND substr(e.entry_date,1,4)=e.year
    AND (EXISTS (SELECT 1 FROM cgma_acc_entries n WHERE n.year=CAST(CAST(e.year AS INTEGER)+1 AS TEXT)) OR EXISTS (SELECT 1 FROM cgma_acc_budget b WHERE b.year=CAST(CAST(e.year AS INTEGER)+1 AS TEXT)))`).all();
  const moved = rows.results || [];
  const synced = new Set(((await db.prepare(`SELECT key FROM cgma_acc_settings WHERE key LIKE 'sheet_hash_%' AND value<>''`).all()).results || []).map(row => String(row.key).slice('sheet_hash_'.length)));
  const statements = moved.map(row => db.prepare(`UPDATE cgma_acc_entries SET year=?, version=version+1, updated_by='system:fee-year', updated_at=? WHERE id=? AND year=?`).bind(String(Number(row.year) + 1), at, row.id, row.year));
  for (const year of new Set(moved.flatMap(row => [String(row.year), String(Number(row.year) + 1)]))) {
    if (synced.has(year)) statements.push(db.prepare(`INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).bind(`sheet_dirty_${year}`, '1', 'system:fee-year', at));
  }
  statements.push(db.prepare(`UPDATE cgma_acc_settings SET value='done', updated_at=? WHERE key=?`).bind(at, FEE_YEAR_MIGRATION));
  statements.push(db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('fee-year-migration','system',?,?)`).bind(JSON.stringify({ rule:'회비 12월~다음 해 11월', moved:moved.map(row => ({ id:row.id, from:row.year })) }), at));
  await db.batch(statements);
}

// 2026-12-28 회장 요청: 「삭제」를 눌러 지워진 통장 줄을 되살린다. 변경이력에 남은 그날의 삭제 기록(잔액·비고 포함)으로 한 번만 복구하고,
// 시트에서 다시 가져올 때 통장 id가 바뀌어 떨어져 나간(「삭제된 통장」) 통장사본도 올릴 때 적힌 용도로 다시 잇는다.
// 다시 이은 사진은 총회 공개를 꺼 둔다 — 총무가 확인하고 다시 켠다.
export const ACCOUNT_RESTORE_MIGRATION = 'migration_account_restore_20261228';
const accountKey = a => String(a?.number || '').replace(/\D/g, '') || `${String(a?.purpose || '').trim()}|${String(a?.bank || '').trim()}`;
const safeDetail = value => { try { return JSON.parse(value) || {}; } catch { return {}; } };
export async function migrateAccountRestore(db) {
  const at = new Date().toISOString();
  const claim = await db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(ACCOUNT_RESTORE_MIGRATION, 'running', 'system', at).run();
  if (!Number(claim?.meta?.changes)) return;
  const accounts = (await db.prepare(`SELECT id,purpose,bank,number FROM cgma_acc_accounts`).all()).results || [];
  const removed = (await db.prepare(`SELECT detail FROM cgma_acc_audit WHERE action='account-delete' AND created_at>='2026-12-28' ORDER BY id DESC`).all()).results || [];
  const known = new Set(accounts.map(accountKey)), restored = [], statements = [];
  for (const row of removed) {
    const a = safeDetail(row.detail).removed;
    if (!a?.id || !a.purpose || !a.bank || known.has(accountKey(a)) || accounts.some(b => b.purpose === a.purpose && b.bank === a.bank)) continue;
    known.add(accountKey(a)); restored.push(a);
    statements.push(db.prepare(`INSERT OR IGNORE INTO cgma_acc_accounts(id,purpose,bank,number,balance,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,'system:account-restore',?)`).bind(a.id, a.purpose, a.bank, a.number || '', a.balance ?? null, a.note || '', Number(a.sort) || 0, (Number(a.version) || 1) + 1, at));
  }
  const all = [...accounts, ...restored], ids = new Set(all.map(a => a.id)), relinked = [];
  const orphans = ((await db.prepare(`SELECT id,account_id FROM cgma_acc_proofs`).all()).results || []).filter(p => !ids.has(p.account_id));
  if (orphans.length) {
    const uploads = (await db.prepare(`SELECT detail FROM cgma_acc_audit WHERE action='account-proof-upload'`).all()).results || [];
    const purposeOf = new Map(uploads.map(row => safeDetail(row.detail)).filter(d => d.account).map(d => [d.account, d.purpose]));
    for (const p of orphans) {
      const same = all.filter(a => a.purpose === purposeOf.get(p.account_id));
      if (same.length !== 1) continue;
      relinked.push(p.id);
      statements.push(db.prepare(`UPDATE cgma_acc_proofs SET account_id=? WHERE id=?`).bind(same[0].id, p.id), db.prepare(`DELETE FROM cgma_acc_proof_public WHERE proof_id=?`).bind(p.id));
    }
  }
  if (restored.length) {
    const synced = (await db.prepare(`SELECT key FROM cgma_acc_settings WHERE key LIKE 'sheet_hash_%' AND value<>''`).all()).results || [];
    for (const row of synced) statements.push(saveSetting(db, `sheet_dirty_${String(row.key).slice('sheet_hash_'.length)}`, '1', 'system:account-restore'));
  }
  if (restored.length || relinked.length) statements.push(db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('account-restore','system',?,?)`).bind(JSON.stringify({ restored:restored.map(a => ({ id:a.id, purpose:a.purpose, bank:a.bank })), relinkedProofs:relinked }), at));
  statements.push(db.prepare(`UPDATE cgma_acc_settings SET value='done', updated_at=? WHERE key=?`).bind(at, ACCOUNT_RESTORE_MIGRATION));
  await db.batch(statements);
}

// 2026-12-28 회장 지시: 회계연도를 12월 1일 ~ 다음 해 11월 30일로. 이미 적힌 12월 수입·지출을 다음 해 장부(있을 때만)로 한 번 옮긴다.
// 옮긴 거래의 id·원래 연도·원래 항목을 변경이력에 남겨 되돌릴 수 있게 하고, 영수증도 같은 연도로 따라간다.
export const FISCAL_YEAR_MIGRATION = 'migration_fiscal_year_dec_nov_20261228';
export async function migrateFiscalYear(db) {
  const at = new Date().toISOString();
  const claim = await db.prepare(`INSERT OR IGNORE INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?)`).bind(FISCAL_YEAR_MIGRATION, 'running', 'system', at).run();
  if (!Number(claim?.meta?.changes)) return;
  const has = new Set((((await db.prepare(`SELECT year FROM cgma_acc_entries UNION SELECT year FROM cgma_acc_budget`).all()).results) || []).map(row => String(row.year)));
  const found = ((await db.prepare(`SELECT id,year,entry_date AS date,kind,category FROM cgma_acc_entries WHERE kind<>'이월' AND substr(entry_date,6,2)='12' AND substr(entry_date,1,4)=year`).all()).results) || [];
  const moved = found.map(row => ({ ...row, to:ledgerYearFor(row) })).filter(row => row.to && row.to !== String(row.year) && has.has(row.to));
  const renamed = new Map(MEETING_RENAMES_2027);
  const statements = [];
  for (const row of moved) {
    const category = row.to === '2027' && row.kind === '지출' ? renamed.get(row.category) || row.category : row.category;
    statements.push(db.prepare(`UPDATE cgma_acc_entries SET year=?, category=?, version=version+1, updated_by='system:fiscal-year', updated_at=? WHERE id=? AND year=?`).bind(row.to, category, at, row.id, row.year));
    statements.push(db.prepare(`UPDATE cgma_acc_receipts SET year=? WHERE entry_id=?`).bind(row.to, row.id));
  }
  const synced = new Set((((await db.prepare(`SELECT key FROM cgma_acc_settings WHERE key LIKE 'sheet_hash_%' AND value<>''`).all()).results) || []).map(row => String(row.key).slice('sheet_hash_'.length)));
  for (const year of new Set(moved.flatMap(row => [String(row.year), row.to]))) if (synced.has(year)) statements.push(saveSetting(db, `sheet_dirty_${year}`, '1', 'system:fiscal-year'));
  statements.push(db.prepare(`UPDATE cgma_acc_settings SET value='done', updated_at=? WHERE key=?`).bind(at, FISCAL_YEAR_MIGRATION));
  // 변경이력 한 줄은 4,000자까지라 40건씩 나눠 남긴다.
  for (let i = 0; i === 0 || i < moved.length; i += 40) statements.push(db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES('fiscal-year-migration','system',?,?)`).bind(JSON.stringify({ rule:'12월 1일 ~ 다음 해 11월 30일', moved:moved.slice(i, i + 40).map(row => [row.id, row.year, row.category]) }), at));
  await db.batch(statements);
}

async function accountingSession(request, env, deps) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return { response: deps.json({ authenticated:false, error:'로그인이 필요합니다.', code:'CGMA_ACCOUNTING_LOGIN_REQUIRED' }, 401) };
  if (token.split('.').length === 3) {
    try {
      const [user, raw] = await Promise.all([
        deps.supabaseJson('/auth/v1/user', token, env),
        deps.supabaseJson('/rest/v1/rpc/current_site_activity_contexts', token, env, { method:'POST', body:'{}' }),
      ]);
      const context = (Array.isArray(raw) ? raw : []).find(item => deps.workspaceSlugs.has(String(item?.tenant || '').trim().toLowerCase()));
      if (user?.id && user?.email && context?.tenant_id) {
        const workspaceRole = String(context.authorization_role || '').trim().toLowerCase();
        if (deps.adminRoles.has(workspaceRole)) return { session:{ email:String(user.email).toLowerCase(), role:'manager', workspaceRole } };
        // 상인회 공간에서는 일반 회원 역할이어도 EKODI 최고관리자(회장)면 총무·임원과 같이 바로 입력·수정한다.
        const admin = await deps.adminSession(request, env).catch(() => ({}));
        return { session:{ email:String(user.email).toLowerCase(), role:admin?.session ? 'manager' : 'member', workspaceRole } };
      }
    } catch (error) {
      const status = Number(error?.status || 0);
      if (status === 401 || status === 403) return { response: deps.json({ authenticated:false, error:'로그인이 만료되었습니다.', code:'CGMA_ACCOUNTING_AUTH_EXPIRED' }, 401) };
      console.error('CGMA accounting session failed', error);
      return { response: deps.json({ authenticated:false, error:'권한을 확인할 수 없습니다.', code:'CGMA_ACCOUNTING_AUTH_UNAVAILABLE' }, 503) };
    }
  }
  // 플랫폼 최고관리자 세션(비 JWT)은 기존 상인회 관리자 검증을 그대로 사용한다.
  const admin = await deps.adminSession(request, env);
  if (admin.session) return { session:{ email:String(admin.session.email || ''), role:'manager', workspaceRole:String(admin.session.role || '') } };
  if ([401, 403].includes(Number(admin.response?.status))) return { response: deps.json({ authenticated:false, error:'청계면상인회 정회원 또는 임원 계정으로 로그인해 주세요.', code:'CGMA_ACCOUNTING_MEMBER_REQUIRED' }, 403) };
  return admin;
}

async function readSettings(db) {
  const rows = await db.prepare(`SELECT key,value FROM cgma_acc_settings`).all();
  const map = Object.fromEntries((rows.results || []).map(row => [row.key, row.value]));
  // 공개 항목: '2026' = 그 연도 결산(지난·올해) 또는 예산(다음 연도), '2026-budget' = 올해·지난 연도의 예산만 공개.
  const publicYears = String(map.public_years || '').split(',').filter(validPublicKey).sort();
  return { sourceUrl:map.source_url || '', sourceVisibleToMembers:map.source_visible_members === '1', publicYears, syncWithSource:map.source_sync === '1' && Boolean(syncSheetId(map.source_url)), sheetState:map };
}
const saveSetting = (db, key, value, email) => db.prepare(`INSERT INTO cgma_acc_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).bind(key, value, email, new Date().toISOString());
const safeSourceUrl = value => { try { const url = new URL(String(value || '').trim()); return url.protocol === 'https:' && /(^|\.)google\.com$/.test(url.hostname) ? url.toString() : ''; } catch { return ''; } };
// 2026-12-19 회장 질문 「이월금은 왜 수정이 안 돼?」: 직전 연도 장부가 이 시스템에 없으면 이월금(시작 잔액)을 따라갈 곳이 없으므로
// 총무가 금액·내역을 직접 고칠 수 있다. 직전 연도 장부가 있으면 그 잔액을 자동으로 따라가므로(syncCarry) 잠근다. 이월 줄 삭제는 계속 막는다.
async function priorLedgerCount(db, year) {
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM cgma_acc_entries WHERE year=?`).bind(String(Number(year) - 1)).first();
  return Number(row?.n) || 0;
}
// 새 연도 시작으로 만든 이월 줄(‘YYYY년 이월’)은 직전 연도 장부가 바뀌면 잔액을 따라간다.
async function syncCarry(db, year) {
  const prior = String(Number(year) - 1);
  // 전년 장부가 없을 때 '새로 시작'으로 만든 '시작 잔액' 줄도, 전년 장부가 생기면 전년 이월로 따라가게 한다.
  const opening = await db.prepare(`SELECT id,amount,description FROM cgma_acc_entries WHERE year=? AND kind='이월' AND description IN (?, '시작 잔액') ORDER BY CASE WHEN description=? THEN 0 ELSE 1 END LIMIT 1`).bind(year, `${prior}년 이월`, `${prior}년 이월`).first();
  if (!opening) return;
  // 전년 장부에 '차년도 이월금'을 지출로 넘겼어도, 넘긴 그 금액이 올해 전년도 이월금이다.
  const row = await db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN kind='지출' AND category=? THEN 0 ELSE amount END),0) AS total FROM cgma_acc_entries WHERE year=?`).bind(CARRY_OUT, prior).first();
  if (!Number(row?.n)) return;
  const total = Number(row.total) || 0;
  const label = `${prior}년 이월`, at = new Date().toISOString();
  const changes = [];
  if (total !== Number(opening.amount) || opening.description !== label) changes.push(db.prepare(`UPDATE cgma_acc_entries SET amount=?,description=?,version=version+1,updated_by='system:carry',updated_at=? WHERE id=?`).bind(total, label, at, opening.id));
  // 2026-12-19 회장 결정: 수입의 전년도 이월금 예산액도 전년도 최종 이월금액(차년도 이월금)을 따라간다.
  const basis = `${prior}년 결산 잔액`;
  const stale = await db.prepare(`SELECT COUNT(*) AS n FROM cgma_acc_budget WHERE year=? AND direction='in' AND name IN (?, '이월금') AND (budget<>? OR basis<>?)`).bind(year, CARRY_IN, total, basis).first();
  if (Number(stale?.n)) changes.push(db.prepare(`UPDATE cgma_acc_budget SET budget=?, basis=?, version=version+1, updated_by='system:carry', updated_at=? WHERE year=? AND direction='in' AND name IN (?, '이월금')`).bind(total, basis, at, year, CARRY_IN));
  if (!changes.length) return;
  // 원본 시트와 연결된 연도면 바뀐 이월금을 시트에도 다시 쓴다.
  const synced = await db.prepare(`SELECT value FROM cgma_acc_settings WHERE key=?`).bind(`sheet_hash_${year}`).first();
  if (synced?.value) changes.push(saveSetting(db, `sheet_dirty_${year}`, '1', 'system:carry'));
  await db.batch(changes);
}
// CGMA-ACCOUNTING-WRITE-CANARY-001 (owner approval 2026-12-08): the system browser verifier may prove
// 'save works' only inside a sandbox year that has no Google Sheet tab (so the 원본 시트 is never written)
// and never touches a real ledger. Every other change by that account is refused here, server-side.
export const VERIFIER_EMAIL = 'browser-verifier@ekodi.kr';
export const CANARY_YEAR = '2000';
export function verifierMutationAllowed({ email, method, sub, year, entryYear }) {
  if (String(email || '').toLowerCase() !== VERIFIER_EMAIL) return true;
  if (method === 'POST' && sub === '/entries') return year === CANARY_YEAR;
  if (method === 'DELETE' && /^\/entries\/[0-9a-f-]{36}$/.test(sub)) return entryYear === CANARY_YEAR;
  return false;
}
const kstYear = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 4);
const validYear = value => /^20\d{2}$/.test(String(value || ''));
const validPublicKey = value => /^20\d{2}(-budget)?$/.test(String(value || ''));
const nowIso = () => new Date().toISOString();

async function listYears(db) {
  const rows = await db.prepare(`SELECT year FROM cgma_acc_entries UNION SELECT year FROM cgma_acc_budget`).all();
  return [...new Set((rows.results || []).map(row => String(row.year)).filter(validYear))].sort((a, b) => b.localeCompare(a));
}
// '새로 시작'만 눌러 0원 시작 잔액 한 줄만 있는 연도는 비어 있는 장부로 본다(구글시트 가져오기 허용).
export const isBlankYear = ({ entries = [], budget = {} } = {}) => !(budget.items || []).length
  && entries.every(entry => entry.direction === 'opening' && !Number(entry.amount));

async function loadYear(db, year) {
  let proofs = null;
  const [entries, budget, accounts] = await Promise.all([
    db.prepare(`SELECT id,entry_date AS date,seq,kind,category,description,amount,version FROM cgma_acc_entries WHERE year=? ORDER BY entry_date,seq`).bind(year).all(),
    db.prepare(`SELECT id,direction,name,basis,budget,note,sort,version FROM cgma_acc_budget WHERE year=? ORDER BY direction,sort,name`).bind(year).all(),
    db.prepare(`SELECT id,purpose,bank,number,balance,note,sort,version FROM cgma_acc_accounts ORDER BY sort,purpose`).all(),
    db.prepare(`SELECT p.id,p.account_id,p.uploaded_at,CASE WHEN x.proof_id IS NULL THEN 0 ELSE 1 END AS published FROM cgma_acc_proofs p LEFT JOIN cgma_acc_proof_public x ON x.proof_id=p.id WHERE p.year=? ORDER BY p.uploaded_at`).bind(year).all(),
  ]).then(([e, b, a, p]) => { proofs = p; return [e, b, a]; });
  const items = (budget.results || []).map(row => ({ ...row, budget:Number(row.budget) || 0 }));
  // 연도별 최신 통장사본(총회 결산 보고용 잔액 증빙) — 이미지는 총무만 /proofs/{id}로 본다.
  const latestProof = new Map((proofs?.results || []).map(row => [row.account_id, { id:row.id, uploadedAt:row.uploaded_at, published:Number(row.published) === 1 }]));
  // 이전에 찍은 사진까지 모두(최신순) — 총무가 다시 꺼내 볼 수 있게.
  const proofHistory = [...(proofs?.results || [])].reverse().map(row => ({ id:row.id, accountId:row.account_id, uploadedAt:row.uploaded_at, published:Number(row.published) === 1 }));
  return { entries:buildEntries(entries.results || []), budget:{ items, proofHistory, accounts:(accounts.results || []).map(row => ({ ...row, balance:row.balance == null ? null : Number(row.balance), proof:latestProof.get(row.id) || null })) } };
}
// 전년도 이월금은 시작 잔액 줄로만 잡히므로 새 수입 거래의 항목으로는 고를 수 없다(이중 집계 방지).
// 차년도 이월금도 올해 남은 돈으로 자동 계산하므로 직접 입력하지 않는다.
const categoriesOf = items => ({ in:[...new Set(items.filter(i => i.direction === 'in' && !isCarryIn(i.name)).map(i => i.name))], out:[...new Set(items.filter(i => i.direction === 'out' && i.name !== CARRY_OUT).map(i => i.name))] });
async function nextSeq(db, year, date) {
  const row = await db.prepare(`SELECT COALESCE(MAX(seq),0)+1 AS seq FROM cgma_acc_entries WHERE year=? AND entry_date=?`).bind(year, date).first();
  return Number(row?.seq || 1);
}
async function audit(db, session, action, detail) {
  try { await db.prepare(`INSERT INTO cgma_acc_audit(action,actor,detail,created_at) VALUES(?,?,?,?)`).bind(action, session.email, JSON.stringify(detail).slice(0, 4000), nowIso()).run(); }
  catch (error) { console.error('CGMA accounting audit failed', error); }
}

// 시트 자료로 해당 연도 D1 자료를 바꾼다(통장현황은 연도 공통이므로 시트 값으로 함께 맞춘다).
// 시트에서 다시 가져오면 거래 id가 새로 생기므로, 영수증은 같은 거래(일자·구분·항목·내역·금액, 없으면 일자·구분·금액이 하나뿐일 때)로 다시 잇는다.
// 이어지지 않은 영수증도 지우지 않는다(시트에서 그 거래를 되돌리면 다음 가져오기 때 다시 이어진다).
export function relinkReceipts(oldEntries, freshEntries) {
  const exact = e => [e.date, e.kind, e.category || '', String(e.description || '').trim(), Number(e.amount)].join('|');
  const loose = e => [e.date, e.kind, Number(e.amount)].join('|');
  const pool = (keyOf) => { const map = new Map(); for (const f of freshEntries) { const k = keyOf(f); if (!map.has(k)) map.set(k, []); map.get(k).push(f.id); } return map; };
  const byExact = pool(exact), byLoose = pool(loose), used = new Set(), moves = [];
  for (const o of oldEntries) {
    const pick = (byExact.get(exact(o)) || []).find(id => !used.has(id));
    if (pick) { used.add(pick); moves.push([o.id, pick]); }
  }
  for (const o of oldEntries) {
    if (moves.some(([from]) => from === o.id)) continue;
    const free = (byLoose.get(loose(o)) || []).filter(id => !used.has(id));
    if (free.length === 1) { used.add(free[0]); moves.push([o.id, free[0]]); }
  }
  return moves;
}
async function replaceYearFromSheet(db, year, records, actor) {
  const stamp = nowIso();
  const linked = ((await db.prepare(`SELECT e.id,e.entry_date AS date,e.kind,e.category,e.description,e.amount FROM cgma_acc_entries e WHERE e.year=? AND EXISTS (SELECT 1 FROM cgma_acc_receipts r WHERE r.entry_id=e.id)`).bind(year).all()).results) || [];
  const fresh = records.entries.map(e => ({ ...e, id:crypto.randomUUID(), date:e.date || `${year}-01-01` }));
  const moves = relinkReceipts(linked, fresh);
  // 같은 통장(계좌번호, 없으면 용도·은행)은 id를 그대로 써서 올려 둔 통장사본이 떨어져 나가지 않게 한다.
  const accountIds = new Map((((await db.prepare(`SELECT id,purpose,bank,number FROM cgma_acc_accounts`).all()).results) || []).map(a => [accountKey(a), a.id]));
  const accountId = a => { const id = accountIds.get(accountKey(a)); accountIds.delete(accountKey(a)); return id || crypto.randomUUID(); };
  await db.batch([
    db.prepare(`DELETE FROM cgma_acc_entries WHERE year=?`).bind(year),
    db.prepare(`DELETE FROM cgma_acc_budget WHERE year=?`).bind(year),
    ...(records.accounts.length ? [db.prepare(`DELETE FROM cgma_acc_accounts`)] : []),
    ...fresh.map(e => db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?)`).bind(e.id, year, e.date, e.seq, e.kind, e.category, e.description, e.amount, actor, stamp, actor, stamp)),
    ...moves.map(([from, to]) => db.prepare(`UPDATE cgma_acc_receipts SET entry_id=? WHERE entry_id=?`).bind(to, from)),
    ...records.budgetItems.map(b => db.prepare(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)`).bind(crypto.randomUUID(), year, b.direction, b.name, b.basis, b.budget, b.note || '', b.sort, actor, stamp)),
    ...records.accounts.map(a => db.prepare(`INSERT INTO cgma_acc_accounts(id,purpose,bank,number,balance,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,1,?,?)`).bind(accountId(a), a.purpose, a.bank, a.number, a.balance, a.note, a.sort, actor, stamp)),
  ]);
}
// 동기화 실패 사유(총무 화면 안내·원인 추적용). 토큰·주소 같은 비밀값은 담지 않고 단계·HTTP 상태·짧은 메시지만 남긴다.
export function syncFailure(error, stage) {
  const status = Number(error?.status) || 0;
  const message = String(error?.message || error || '').replace(/ya29\.[\w.-]+|Bearer\s+\S+|https?:\/\/\S+/g, '…').slice(0, 160);
  return { stage, status, reason:message };
}
// 조회·저장 전에: 시트가 마지막 동기화 이후 바뀌었으면 불러오고, 웹 수정이 시트에 아직 안 써졌으면(dirty) 먼저 쓴다.
async function syncBefore(db, env, deps, year, actor) {
  const settings = await readSettings(db);
  if (!settings.syncWithSource || !deps.sheetsAccess) return { enabled:false };
  const sheetId = syncSheetId(settings.sourceUrl);
  try {
    const access = await deps.sheetsAccess(env);
    const sheet = await readSheetYear(access, sheetId, year, deps.fetch);
    if (!sheet.available) return { enabled:true, ok:true, available:false };
    if (settings.sheetState[`sheet_dirty_${year}`] === '1') return await syncAfter(db, env, deps, year, actor, { access, sheet, sheetId });
    if (settings.sheetState[`sheet_hash_${year}`] === sheet.hash) return { enabled:true, ok:true, available:true, inSync:true };
    await replaceYearFromSheet(db, year, sheet.records, 'sheet:' + actor);
    await saveSetting(db, `sheet_hash_${year}`, sheet.hash, actor).run();
    await audit(db, { email:actor }, 'sheet-pull', { year, entries:sheet.records.entries.length, budgetItems:sheet.records.budgetItems.length });
    return { enabled:true, ok:true, available:true, pulled:true };
  } catch (error) {
    console.error('CGMA accounting sheet sync (pull) failed', year, error?.code || '', error?.status || '', error?.message || error);
    return { enabled:true, ok:false, code:error?.code || 'CGMA_SHEET_SYNC_FAILED', ...syncFailure(error, 'pull') };
  }
}
// 웹 수정 후: D1 자료를 시트의 같은 자리에 쓰고, 쓴 뒤의 시트 상태를 기준점으로 저장한다. 실패하면 다음 조회 때 다시 쓴다.
async function syncAfter(db, env, deps, year, actor, prepared = null) {
  const settings = prepared ? null : await readSettings(db);
  if (!prepared && (!settings.syncWithSource || !deps.sheetsAccess)) return { enabled:false };
  const sheetId = prepared?.sheetId || syncSheetId(settings.sourceUrl);
  try {
    const access = prepared?.access || await deps.sheetsAccess(env);
    const sheet = prepared?.sheet || await readSheetYear(access, sheetId, year, deps.fetch);
    if (!sheet.available) return { enabled:true, ok:true, available:false };
    const { entries, budget } = await loadYear(db, year);
    await writeSheetYear(access, sheetId, { year, entries, items:budget.items, accounts:budget.accounts, budgetValues:sheet.budgetValues, budgetTabId:sheet.budgetTabId }, deps.fetch);
    const after = await readSheetYear(access, sheetId, year, deps.fetch);
    await db.batch([saveSetting(db, `sheet_hash_${year}`, after.hash, actor), saveSetting(db, `sheet_dirty_${year}`, '0', actor)]);
    return { enabled:true, ok:true, available:true, pushed:true };
  } catch (error) {
    console.error('CGMA accounting sheet sync (push) failed', year, error?.code || '', error?.status || '', error?.message || error);
    await saveSetting(db, `sheet_dirty_${year}`, '1', actor).run().catch(() => {});
    return { enabled:true, ok:false, code:error?.code || 'CGMA_SHEET_SYNC_FAILED', ...syncFailure(error, 'push') };
  }
}

async function fetchSheetCsv(sheetId, tab, fetcher = fetch) {
  const response = await fetcher(`https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(tab)}`, { redirect:'follow' });
  const type = response.headers.get('content-type') || '';
  if (!response.ok || !/text\/csv/i.test(type)) throw Object.assign(new Error('SHEET_CSV_UNAVAILABLE'), { status:response.status });
  return parseCsv(await response.text());
}

export async function handleCgmaAccounting(request, env, deps) {
  const url = new URL(request.url);
  const root = `${deps.base}${CGMA_ACCOUNTING_PATH}`;
  if (!url.pathname.startsWith(root)) return null;
  const reply = (data, status = 200) => { const response = deps.json(data, status); response.headers.set('cache-control', 'no-store'); return response; };
  const db = env.DB;
  if (!db) return reply({ error:'회계 DB를 사용할 수 없습니다.', code:'CGMA_ACCOUNTING_DB_UNAVAILABLE' }, 503);

  // 총회 자료용 공개 요약: 로그인 없이, 총무가 공개로 지정한 연도만, 항목별 합계만 내보낸다.
  if (url.pathname === `${root}/public-summary` && ['GET', 'HEAD'].includes(request.method)) {
    const publicReply = data => { const response = reply(data); response.headers.set('access-control-allow-origin', '*'); response.headers.set('cache-control', 'public, max-age=60'); return response; };
    try {
      await ensureAccountingSchema(db);
      const year = String(url.searchParams.get('year') || '');
      if (!validYear(year)) return reply({ error:'연도를 확인해 주세요.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const settings = await readSettings(db);
      // mode=budget: 예산만 보는 화면. 'YYYY-budget' 또는 다음 연도의 'YYYY'가 공개되어 있으면 보인다.
      const budgetMode = url.searchParams.get('mode') === 'budget';
      const allowed = budgetMode ? settings.publicYears.includes(`${year}-budget`) || (settings.publicYears.includes(year) && Number(year) > Number(kstYear())) : settings.publicYears.includes(year);
      if (!allowed) return publicReply({ ok:true, year, mode:budgetMode ? 'budget' : 'settlement', published:false });
      await syncCarry(db, year);
      const { entries, budget } = await loadYear(db, year);
      if (!entries.length && !budget.items.length) return publicReply({ ok:true, year, mode:budgetMode ? 'budget' : 'settlement', published:false });
      const summary = accountingView({ year, years:[year], entries, budget, role:'member' }).summary;
      const pick = section => ({ budget:section.budget, actual:section.actual, items:section.items.map(group => ({ name:group.name, basis:group.auto === 'reserve' && !group.lines.some(line => line.basis && line.basis !== group.name) ? group.autoBasis : group.lines.map(line => line.basis).filter(Boolean).join(' / '), budget:group.budget, actual:group.actual, unclassified:Boolean(group.unclassified) })) });
      const activity = entries.filter(entry => entry.direction !== 'opening').length;
      // 결산 공개 때만 통장현황(용도·은행·잔액, 계좌번호 제외)과 총무가 '총회 공개'로 지정한 통장사본을 함께 낸다.
      const { budget:{ accounts } } = await loadYear(db, year);
      const bankAccounts = budgetMode ? [] : accounts.map(a => ({ purpose:a.purpose, bank:a.bank, balance:a.balance, note:a.note, proof:a.proof?.published ? { id:a.proof.id, uploadedAt:a.proof.uploadedAt } : null }));
      return publicReply({ ok:true, year, mode:budgetMode ? 'budget' : 'settlement', published:true, settled:activity > 0, bankAccounts, transactionCount:activity, opening:summary.opening, balance:summary.balance, carryForward:summary.carryForward, income:pick(summary.income), expense:pick(summary.expense), checkedAt:nowIso() });
    } catch (error) {
      console.error('CGMA accounting public summary failed', error);
      return reply({ error:'요약을 불러오지 못했습니다.', code:'CGMA_ACCOUNTING_FAILED' }, 500);
    }
  }

  // 총회 공개로 지정된 통장사본 이미지: 해당 연도 결산이 공개되어 있을 때만 로그인 없이 보인다.
  const publicProof = url.pathname.startsWith(`${root}/public-proofs/`) ? url.pathname.slice(root.length).match(/^\/public-proofs\/([0-9a-f-]{36})$/) : null;
  if (publicProof && ['GET', 'HEAD'].includes(request.method)) {
    try {
      await ensureAccountingSchema(db);
      const row = await db.prepare(`SELECT p.* FROM cgma_acc_proofs p JOIN cgma_acc_proof_public x ON x.proof_id=p.id WHERE p.id=?`).bind(publicProof[1]).first();
      const settings = row ? await readSettings(db) : null;
      if (!row || !settings.publicYears.includes(row.year) || !env.R2_BUCKET) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      const object = await env.R2_BUCKET.get(row.r2_key);
      if (!object) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      return new Response(object.body, { headers:{ 'content-type':row.content_type, 'cache-control':'public, max-age=300', 'x-content-type-options':'nosniff', 'content-disposition':'inline', 'access-control-allow-origin':'*' } });
    } catch (error) {
      console.error('CGMA accounting public proof failed', error);
      return reply({ error:'사진을 불러오지 못했습니다.', code:'CGMA_ACCOUNTING_FAILED' }, 500);
    }
  }

  const auth = await accountingSession(request, env, deps);
  if (!auth.session) return auth.response;
  const { session } = auth;
  const sub = url.pathname.slice(root.length) || '/';

  try {
    await ensureAccountingSchema(db);
    const years = await listYears(db);
    const requested = String(url.searchParams.get('year') || '');
    // 기본 조회 연도는 지금의 회계연도(12월부터는 다음 해 장부가 있을 때 그 장부). 지정한 연도가 있으면 그 연도.
    const fiscal = fiscalYearOf(new Date(Date.now() + 9 * 3600 * 1000).toISOString());
    const year = validYear(requested) ? requested : years.includes(fiscal) ? fiscal : kstYear();

    if (sub === '/' && request.method === 'GET') {
      const sync = await syncBefore(db, env, deps, year, session.email);
      await syncCarry(db, year);
      const { entries, budget } = await loadYear(db, year);
      const view = accountingView({ year, years:[...new Set([year, ...years])].sort((a, b) => b.localeCompare(a)), entries, budget, role:session.role });
      view.empty = isBlankYear({ entries, budget });
      view.importAvailable = session.role === 'manager' && view.empty;
      view.openingEditable = session.role === 'manager' && !(await priorLedgerCount(db, year));
      const settings = await readSettings(db);
      view.sourceUrl = session.role === 'manager' || settings.sourceVisibleToMembers ? settings.sourceUrl : '';
      if (session.role === 'manager') view.settings = { ...settings, sheetState:undefined };
      if (session.role === 'manager') {
        const rows = (await db.prepare(`SELECT id,entry_id,uploaded_at FROM cgma_acc_receipts WHERE year=? ORDER BY uploaded_at`).bind(year).all()).results || [];
        view.receipts = {};
        for (const row of rows) (view.receipts[row.entry_id] ||= []).push({ id:row.id, uploadedAt:row.uploaded_at });
      }
      view.sync = sync;
      view.checkedAt = nowIso();
      return reply(view);
    }

    if (session.role !== 'manager') return reply({ error:'수정은 총무·임원만 할 수 있습니다.', code:'CGMA_ACCOUNTING_FORBIDDEN' }, 403);
    if (String(session.email || '').toLowerCase() === VERIFIER_EMAIL && !['GET', 'HEAD'].includes(request.method)) {
      const target = sub.match(/^\/entries\/([0-9a-f-]{36})$/);
      const entryYear = target ? (await db.prepare(`SELECT year FROM cgma_acc_entries WHERE id=?`).bind(target[1]).first())?.year : '';
      if (!verifierMutationAllowed({ email:session.email, method:request.method, sub, year, entryYear:String(entryYear || '') })) {
        return reply({ error:'점검 계정은 점검용 연도(2000년) 거래 입력·삭제만 할 수 있습니다.', code:'CGMA_ACCOUNTING_VERIFIER_SANDBOX' }, 403);
      }
    }

    if (sub === '/audit' && request.method === 'GET') {
      const rows = await db.prepare(`SELECT action,actor,detail,created_at FROM cgma_acc_audit ORDER BY id DESC LIMIT 50`).all();
      return reply({ ok:true, items:rows.results || [] });
    }

    // ── 거래 영수증(지출 증빙 사진) ──
    const receiptMatch = sub.match(/^\/receipts\/([0-9a-f-]{36})$/);
    if (receiptMatch && request.method === 'GET') {
      const row = await db.prepare(`SELECT * FROM cgma_acc_receipts WHERE id=?`).bind(receiptMatch[1]).first();
      if (!row || !env.R2_BUCKET) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      const object = await env.R2_BUCKET.get(row.r2_key);
      if (!object) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      return new Response(object.body, { headers:{ 'content-type':row.content_type, 'cache-control':'private, no-store', 'x-content-type-options':'nosniff', 'content-disposition':'inline' } });
    }
    const receiptUpload = sub.match(/^\/entries\/([0-9a-f-]{36})\/receipts$/);
    if (receiptUpload && request.method === 'POST') {
      if (!env.R2_BUCKET) return reply({ error:'사진 저장소를 사용할 수 없습니다.', code:'CGMA_ACCOUNTING_STORAGE_UNAVAILABLE' }, 503);
      const entry = await db.prepare(`SELECT id,year,kind,category,description,amount FROM cgma_acc_entries WHERE id=?`).bind(receiptUpload[1]).first();
      if (!entry || entry.kind === '이월') return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      const type = String(request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!PROOF_TYPES.has(type)) return reply({ error:'JPG·PNG·WEBP 사진만 올릴 수 있습니다.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const have = await db.prepare(`SELECT COUNT(*) AS n FROM cgma_acc_receipts WHERE entry_id=?`).bind(entry.id).first();
      if (Number(have?.n) >= RECEIPT_MAX_PER_ENTRY) return reply({ error:`증빙은 한 거래에 ${RECEIPT_MAX_PER_ENTRY}장까지 올릴 수 있습니다.`, code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const bytes = await request.arrayBuffer();
      if (!bytes.byteLength || bytes.byteLength > PROOF_MAX_BYTES) return reply({ error:'사진은 5MB 이하로 올려 주세요.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const id = crypto.randomUUID(), stampNow = nowIso();
      const key = `cgma/accounting/receipts/${entry.year}/${entry.id}/${id}.${PROOF_TYPES.get(type)}`;
      await env.R2_BUCKET.put(key, bytes, { httpMetadata:{ contentType:type } });
      await db.prepare(`INSERT INTO cgma_acc_receipts(id,year,entry_id,r2_key,content_type,size,uploaded_by,uploaded_at) VALUES(?,?,?,?,?,?,?,?)`).bind(id, entry.year, entry.id, key, type, bytes.byteLength, session.email, stampNow).run();
      await audit(db, session, 'receipt-upload', { id, entry:entry.id, year:entry.year, category:entry.category, description:entry.description, amount:entry.amount, size:bytes.byteLength });
      return reply({ ok:true, id, uploadedAt:stampNow }, 201);
    }
    if (receiptMatch && request.method === 'DELETE') {
      const row = await db.prepare(`SELECT * FROM cgma_acc_receipts WHERE id=?`).bind(receiptMatch[1]).first();
      if (!row) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      await db.prepare(`DELETE FROM cgma_acc_receipts WHERE id=?`).bind(row.id).run();
      if (env.R2_BUCKET) await env.R2_BUCKET.delete(row.r2_key).catch(() => {});
      await audit(db, session, 'receipt-delete', { id:row.id, entry:row.entry_id, year:row.year });
      return reply({ ok:true, id:row.id });
    }

    // ── 통장사본(최종잔액 증빙 사진) ──
    const proofMatch = sub.match(/^\/proofs\/([0-9a-f-]{36})$/);
    if (proofMatch && request.method === 'GET') {
      const row = await db.prepare(`SELECT * FROM cgma_acc_proofs WHERE id=?`).bind(proofMatch[1]).first();
      if (!row || !env.R2_BUCKET) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      const object = await env.R2_BUCKET.get(row.r2_key);
      if (!object) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      return new Response(object.body, { headers:{ 'content-type':row.content_type, 'cache-control':'private, no-store', 'x-content-type-options':'nosniff', 'content-disposition':'inline' } });
    }
    const proofUpload = sub.match(/^\/accounts\/([0-9a-f-]{36})\/proof$/);
    if (proofUpload && request.method === 'POST') {
      if (!env.R2_BUCKET) return reply({ error:'사진 저장소를 사용할 수 없습니다.', code:'CGMA_ACCOUNTING_STORAGE_UNAVAILABLE' }, 503);
      const account = await db.prepare(`SELECT id,purpose FROM cgma_acc_accounts WHERE id=?`).bind(proofUpload[1]).first();
      if (!account) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      const type = String(request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!PROOF_TYPES.has(type)) return reply({ error:'JPG·PNG·WEBP 사진만 올릴 수 있습니다.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const proofYear = validYear(String(url.searchParams.get('year') || '')) ? String(url.searchParams.get('year')) : year;
      const bytes = await request.arrayBuffer();
      if (!bytes.byteLength || bytes.byteLength > PROOF_MAX_BYTES) return reply({ error:'사진은 5MB 이하로 올려 주세요.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const id = crypto.randomUUID(), stampNow = nowIso();
      const key = `cgma/accounting/proofs/${proofYear}/${account.id}/${id}.${PROOF_TYPES.get(type)}`;
      await env.R2_BUCKET.put(key, bytes, { httpMetadata:{ contentType:type } });
      await db.prepare(`INSERT INTO cgma_acc_proofs(id,year,account_id,r2_key,content_type,size,uploaded_by,uploaded_at) VALUES(?,?,?,?,?,?,?,?)`).bind(id, proofYear, account.id, key, type, bytes.byteLength, session.email, stampNow).run();
      await audit(db, session, 'account-proof-upload', { id, account:account.id, purpose:account.purpose, year:proofYear, size:bytes.byteLength });
      return reply({ ok:true, id, uploadedAt:stampNow }, 201);
    }
    const proofPublish = sub.match(/^\/proofs\/([0-9a-f-]{36})\/publish$/);
    if (proofPublish && request.method === 'PUT') {
      const row = await db.prepare(`SELECT id,year,account_id FROM cgma_acc_proofs WHERE id=?`).bind(proofPublish[1]).first();
      if (!row) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      const input = await request.json().catch(() => ({}));
      if (typeof input.published !== 'boolean') return reply({ error:'공개 여부를 확인해 주세요.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      if (input.published) await db.prepare(`INSERT OR REPLACE INTO cgma_acc_proof_public(proof_id,published_by,published_at) VALUES(?,?,?)`).bind(row.id, session.email, nowIso()).run();
      else await db.prepare(`DELETE FROM cgma_acc_proof_public WHERE proof_id=?`).bind(row.id).run();
      await audit(db, session, input.published ? 'account-proof-publish' : 'account-proof-unpublish', { id:row.id, account:row.account_id, year:row.year });
      return reply({ ok:true, id:row.id, published:input.published });
    }
    if (proofMatch && request.method === 'DELETE') {
      const row = await db.prepare(`SELECT * FROM cgma_acc_proofs WHERE id=?`).bind(proofMatch[1]).first();
      if (!row) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);
      await db.batch([db.prepare(`DELETE FROM cgma_acc_proofs WHERE id=?`).bind(row.id), db.prepare(`DELETE FROM cgma_acc_proof_public WHERE proof_id=?`).bind(row.id)]);
      if (env.R2_BUCKET) await env.R2_BUCKET.delete(row.r2_key).catch(() => {});
      await audit(db, session, 'account-proof-delete', { id:row.id, account:row.account_id, year:row.year });
      return reply({ ok:true, id:row.id });
    }

    const body = await request.json().catch(() => ({}));
    const stamp = nowIso();

    if (sub === '/settings' && request.method === 'PUT') {
      const raw = String(body.sourceUrl || '').trim();
      const sourceUrl = raw ? safeSourceUrl(raw) : '';
      if (raw && !sourceUrl) return reply({ error:'구글 문서·시트의 https 주소만 등록할 수 있습니다.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const statements = [saveSetting(db, 'source_url', sourceUrl, session.email), saveSetting(db, 'source_visible_members', body.sourceVisibleToMembers ? '1' : '0', session.email)];
      if (body.syncWithSource !== undefined) {
        const enable = Boolean(body.syncWithSource) && Boolean(syncSheetId(sourceUrl));
        if (body.syncWithSource && !enable) return reply({ error:'원본 시트 동기화는 구글 스프레드시트 링크를 원본으로 등록해야 켤 수 있습니다.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
        statements.push(saveSetting(db, 'source_sync', enable ? '1' : '0', session.email));
        // 처음 켤 때 기준: 'sheet'(기본) = 시트 내용으로 웹을 맞춤, 'web' = 웹 내용을 시트에 씀.
        if (enable) statements.push(saveSetting(db, `sheet_hash_${year}`, '', session.email), saveSetting(db, `sheet_dirty_${year}`, body.syncPrefer === 'web' ? '1' : '0', session.email));
      }
      if (Array.isArray(body.publicYears)) statements.push(saveSetting(db, 'public_years', [...new Set(body.publicYears.map(String).filter(validPublicKey))].sort().join(','), session.email));
      await db.batch(statements);
      await audit(db, session, 'settings-update', { syncWithSource:body.syncWithSource === undefined ? undefined : Boolean(body.syncWithSource), syncPrefer:body.syncPrefer, sourceUrlSet:Boolean(sourceUrl), sourceVisibleToMembers:Boolean(body.sourceVisibleToMembers), publicYears:Array.isArray(body.publicYears) ? body.publicYears : undefined });
      return reply({ ok:true });
    }
    const conflict = () => reply({ error:'그사이 다른 사람이 수정했습니다. 새로고침 후 다시 시도해 주세요.', code:'CGMA_ACCOUNTING_CONFLICT' }, 409);
    const syncedWrite = /^\/(entries|budget|accounts)(\/|$)/.test(sub) && ['POST', 'PUT', 'DELETE'].includes(request.method);
    if (syncedWrite) {
      const before = await syncBefore(db, env, deps, year, session.email);
      if (before.pulled) return reply({ error:'원본 시트에서 바뀐 내용을 먼저 불러왔습니다. 화면을 확인한 뒤 다시 저장해 주세요.', code:'CGMA_ACCOUNTING_SHEET_CHANGED' }, 409);
    }
    const synced = async (data, status = 200) => {
      if (!syncedWrite) return reply(data, status);
      const target = data?.year && validYear(data.year) ? data.year : year;
      const sync = await syncAfter(db, env, deps, target, session.email);
      // 다른 연도 장부로 옮긴 거래는 원래 연도 시트에서도 빠지도록 그 연도도 다시 쓴다.
      if (data?.movedFrom && validYear(data.movedFrom) && data.movedFrom !== target) await syncAfter(db, env, deps, data.movedFrom, session.email);
      return reply({ ...data, sync }, status);
    };
    const notFound = () => reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_ACCOUNTING_NOT_FOUND' }, 404);

    // ── 거래 ──
    if (sub === '/entries' && request.method === 'POST') {
      const { budget } = await loadYear(db, year);
      const input = normalizeEntryInput(body, categoriesOf(budget.items));
      if (!input.ok) return reply({ error:input.error, code:'CGMA_ACCOUNTING_INVALID' }, 400);
      // 장부 연도: 전년 12월 1일 ~ 그해 11월 30일. 다른 연도 장부에 들어갈 거래는 그 장부(있을 때)로 보낸다.
      const ledger = ledgerYearFor(input.entry);
      if (ledger !== year) {
        if (!years.includes(ledger)) return reply({ error:ledger === String(Number(input.entry.date.slice(0, 4)) + 1) ? `12월 수입·지출은 ${ledger}년 장부에 들어갑니다. 먼저 ‘새 연도 시작’으로 ${ledger}년 장부를 만들어 주세요.` : `${input.entry.date.slice(0, 7)} 거래는 ${ledger}년 장부에 넣어야 합니다. ${ledger}년 장부가 없습니다.`, code:'CGMA_ACCOUNTING_YEAR_MISMATCH' }, 400);
        const other = await syncBefore(db, env, deps, ledger, session.email);
        if (other.pulled) return reply({ error:`${ledger}년 원본 시트에서 바뀐 내용을 먼저 불러왔습니다. 다시 저장해 주세요.`, code:'CGMA_ACCOUNTING_SHEET_CHANGED' }, 409);
      }
      const id = crypto.randomUUID(), e = input.entry;
      await db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?)`).bind(id, ledger, e.date, await nextSeq(db, ledger, e.date), e.kind, e.category, e.description, e.amount, session.email, stamp, session.email, stamp).run();
      await audit(db, session, 'entry-create', { year:ledger, id, ...e });
      return synced({ ok:true, id, year:ledger, routed:ledger !== year }, 201);
    }
    const entryMatch = sub.match(/^\/entries\/([0-9a-f-]{36})$/);
    if (entryMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
      const id = entryMatch[1];
      const current = await db.prepare(`SELECT * FROM cgma_acc_entries WHERE id=?`).bind(id).first();
      if (!current) return notFound();
      if (current.kind === '이월') {
        if (request.method === 'DELETE') return reply({ error:'전년도 이월금 줄은 지울 수 없습니다. 금액·내역을 고쳐 주세요.', code:'CGMA_ACCOUNTING_OPENING_LOCKED' }, 409);
        const prior = String(Number(current.year) - 1);
        if (await priorLedgerCount(db, current.year)) return reply({ error:`전년도 이월금은 ${prior}년 장부의 잔액을 자동으로 따라갑니다. ${prior}년 장부에서 고쳐 주세요.`, code:'CGMA_ACCOUNTING_OPENING_LOCKED' }, 409);
        if (Number(body.version) !== Number(current.version)) return conflict();
        const raw = String(body.amount ?? '').replace(/[,원\s]/g, '');
        if (!/^-?\d+$/.test(raw)) return reply({ error:'전년도 이월금 금액을 숫자로 입력해 주세요.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
        const amount = toAmount(raw), description = String(body.description ?? '').trim().slice(0, 300) || current.description || '전년도';
        const result = await db.prepare(`UPDATE cgma_acc_entries SET description=?,amount=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=? AND kind='이월'`).bind(description, amount, session.email, stamp, id, current.version).run();
        if (!result.meta?.changes) return conflict();
        await audit(db, session, 'opening-update', { id, before:{ description:current.description, amount:current.amount }, after:{ description, amount } });
        return synced({ ok:true, id });
      }
      if (Number(body.version) !== Number(current.version)) return conflict();
      if (request.method === 'DELETE') {
        const result = await db.prepare(`DELETE FROM cgma_acc_entries WHERE id=? AND version=?`).bind(id, current.version).run();
        if (!result.meta?.changes) return conflict();
        const receipts = (await db.prepare(`SELECT id,r2_key FROM cgma_acc_receipts WHERE entry_id=?`).bind(id).all()).results || [];
        if (receipts.length) {
          await db.prepare(`DELETE FROM cgma_acc_receipts WHERE entry_id=?`).bind(id).run();
          if (env.R2_BUCKET) await Promise.all(receipts.map(r => env.R2_BUCKET.delete(r.r2_key).catch(() => {})));
        }
        await audit(db, session, 'entry-delete', { removed:current, receipts:receipts.length });
        return synced({ ok:true, id });
      }
      const { budget } = await loadYear(db, current.year);
      const input = normalizeEntryInput(body, categoriesOf(budget.items), current.category);
      if (!input.ok) return reply({ error:input.error, code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const ledger = ledgerYearFor(input.entry);
      if (ledger !== current.year) {
        if (!years.includes(ledger)) return reply({ error:`이 거래는 ${ledger}년 장부에 들어가야 합니다(회계연도는 전년 12월 1일 ~ 그해 11월 30일). ${ledger}년 장부를 먼저 만들어 주세요.`, code:'CGMA_ACCOUNTING_YEAR_MISMATCH' }, 400);
        const other = await syncBefore(db, env, deps, ledger, session.email);
        if (other.pulled) return reply({ error:`${ledger}년 원본 시트에서 바뀐 내용을 먼저 불러왔습니다. 다시 저장해 주세요.`, code:'CGMA_ACCOUNTING_SHEET_CHANGED' }, 409);
      }
      const e = input.entry, seq = e.date === current.entry_date && ledger === current.year ? current.seq : await nextSeq(db, ledger, e.date);
      const result = await db.prepare(`UPDATE cgma_acc_entries SET year=?,entry_date=?,seq=?,kind=?,category=?,description=?,amount=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=?`).bind(ledger, e.date, seq, e.kind, e.category, e.description, e.amount, session.email, stamp, id, current.version).run();
      if (!result.meta?.changes) return conflict();
      await audit(db, session, 'entry-update', { id, before:current, after:{ ...e, year:ledger } });
      return synced({ ok:true, id, year:ledger, routed:ledger !== current.year, movedFrom:ledger !== current.year ? current.year : undefined });
    }

    // ── 예산 항목 ──
    if (sub === '/budget' && request.method === 'POST') {
      const input = normalizeBudgetInput(body, { requireName:true });
      if (!input.ok) return reply({ error:input.error, code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const sort = await db.prepare(`SELECT COALESCE(MAX(sort),0)+1 AS sort FROM cgma_acc_budget WHERE year=? AND direction=?`).bind(year, input.direction).first();
      const id = crypto.randomUUID();
      await db.prepare(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,'',?,1,?,?)`).bind(id, year, input.direction, input.name, input.basis, input.budget, Number(sort?.sort || 1), session.email, stamp).run();
      await audit(db, session, 'budget-create', { year, id, name:input.name, direction:input.direction, basis:input.basis, budget:input.budget });
      return synced({ ok:true, id }, 201);
    }
    const budgetMatch = sub.match(/^\/budget\/([0-9a-f-]{36})$/);
    if (budgetMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
      const id = budgetMatch[1];
      const current = await db.prepare(`SELECT * FROM cgma_acc_budget WHERE id=?`).bind(id).first();
      if (!current) return notFound();
      if (Number(body.version) !== Number(current.version)) return conflict();
      if (request.method === 'DELETE') {
        const result = await db.prepare(`DELETE FROM cgma_acc_budget WHERE id=? AND version=?`).bind(id, current.version).run();
        if (!result.meta?.changes) return conflict();
        await audit(db, session, 'budget-delete', { removed:current });
        return synced({ ok:true, id });
      }
      const input = normalizeBudgetInput({ name:current.name, direction:current.direction, ...body });
      if (!input.ok) return reply({ error:input.error, code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const name = input.name || current.name;
      const result = await db.prepare(`UPDATE cgma_acc_budget SET name=?,basis=?,budget=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=?`).bind(name, input.basis, input.budget, session.email, stamp, id, current.version).run();
      if (!result.meta?.changes) return conflict();
      // 항목명을 바꾸면 같은 연도 거래의 항목도 함께 바꿔 집행액이 끊기지 않게 한다.
      if (name !== current.name) await db.prepare(`UPDATE cgma_acc_entries SET category=?,version=version+1,updated_by=?,updated_at=? WHERE year=? AND category=? AND kind=?`).bind(name, session.email, stamp, current.year, current.name, current.direction === 'in' ? '수입' : '지출').run();
      await audit(db, session, 'budget-update', { id, before:{ name:current.name, basis:current.basis, budget:current.budget }, after:{ name, basis:input.basis, budget:input.budget } });
      return synced({ ok:true, id });
    }

    // ── 통장현황 ──
    if (sub === '/accounts' && request.method === 'POST') {
      const input = normalizeAccountInput(body);
      if (!input.ok) return reply({ error:input.error, code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const id = crypto.randomUUID(), a = input.account;
      const sort = await db.prepare(`SELECT COALESCE(MAX(sort),0)+1 AS sort FROM cgma_acc_accounts`).first();
      await db.prepare(`INSERT INTO cgma_acc_accounts(id,purpose,bank,number,balance,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,1,?,?)`).bind(id, a.purpose, a.bank, a.number, a.balance, a.note, Number(sort?.sort || 1), session.email, stamp).run();
      await audit(db, session, 'account-create', { id, purpose:a.purpose, bank:a.bank });
      return synced({ ok:true, id }, 201);
    }
    const accountMatch = sub.match(/^\/accounts\/([0-9a-f-]{36})$/);
    if (accountMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
      const id = accountMatch[1];
      const current = await db.prepare(`SELECT * FROM cgma_acc_accounts WHERE id=?`).bind(id).first();
      if (!current) return notFound();
      // 2026-12-28 회장 요청: 삭제는 통장사본만. 통장 줄은 지우지 않는다(내용은 수정으로 고친다).
      if (request.method === 'DELETE') return reply({ error:'통장은 삭제하지 않습니다. 통장사본만 삭제할 수 있고, 통장 내용은 「수정」으로 고쳐 주세요.', code:'CGMA_ACCOUNTING_ACCOUNT_KEPT' }, 409);
      if (Number(body.version) !== Number(current.version)) return conflict();
      const input = normalizeAccountInput(body);
      if (!input.ok) return reply({ error:input.error, code:'CGMA_ACCOUNTING_INVALID' }, 400);
      const a = input.account;
      const result = await db.prepare(`UPDATE cgma_acc_accounts SET purpose=?,bank=?,number=?,balance=?,note=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=?`).bind(a.purpose, a.bank, a.number, a.balance, a.note, session.email, stamp, id, current.version).run();
      if (!result.meta?.changes) return conflict();
      await audit(db, session, 'account-update', { id, before:{ ...current, number:undefined }, after:{ ...a, number:undefined } });
      return synced({ ok:true, id });
    }

    // ── 새 연도 시작 ──
    if (sub === '/years' && request.method === 'POST') {
      const target = String(body.year || '');
      if (!validYear(target)) return reply({ error:'연도를 확인해 주세요.', code:'CGMA_ACCOUNTING_INVALID' }, 400);
      // 새 장부는 올해·다음 해까지만 연다(먼 미래 연도 실수 방지).
      if (![kstYear(), String(Number(kstYear()) + 1)].includes(target)) return reply({ error:`새 연도는 올해(${kstYear()}) 또는 다음 해(${Number(kstYear()) + 1})만 시작할 수 있습니다.`, code:'CGMA_ACCOUNTING_YEAR_OUT_OF_RANGE' }, 400);
      if (years.includes(target)) return reply({ error:`${target}년 장부가 이미 있습니다.`, code:'CGMA_ACCOUNTING_YEAR_EXISTS' }, 409);
      const prior = years.filter(y => y < target).sort((a, b) => b.localeCompare(a))[0];
      const statements = [];
      let carry = 0;
      if (prior) {
        const { entries, budget } = await loadYear(db, prior);
        carry = carryForwardOf(entries);
        const carryIn = item => item.direction === 'in' && isCarryIn(item.name);
        budget.items.forEach((item, index) => statements.push(db.prepare(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)`).bind(crypto.randomUUID(), target, item.direction, carryIn(item) ? CARRY_IN : item.name, carryIn(item) ? `${prior}년 결산 잔액` : item.basis, carryIn(item) ? carry : item.budget, item.note || '', index + 1, session.email, stamp)));
      }
      statements.push(db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES(?,?,?,0,'이월',?,?,?,1,?,?,?,?)`).bind(crypto.randomUUID(), target, `${target}-01-01`, CARRY_IN, prior ? `${prior}년 이월` : '시작 잔액', carry, session.email, stamp, session.email, stamp));
      await db.batch(statements);
      await audit(db, session, 'year-create', { year:target, prior:prior || null, carry });
      return reply({ ok:true, year:target, carry }, 201);
    }

    // ── 기존 구글시트 1회 가져오기 ──
    if (sub === '/import' && request.method === 'POST') {
      const target = String(body.year || year);
      const sheetId = sheetIdFromUrl(body.sheetUrl);
      if (!validYear(target) || !sheetId) return reply({ error:'기존 구글시트 주소를 확인해 주세요.', code:'CGMA_ACCOUNTING_IMPORT_SOURCE_INVALID' }, 400);
      const existing = await loadYear(db, target);
      if (!isBlankYear(existing)) return reply({ error:`${target}년 자료가 이미 있어 가져오지 않았습니다.`, code:'CGMA_ACCOUNTING_IMPORT_NOT_EMPTY' }, 409);
      let ledgerValues, budgetValues;
      try { [ledgerValues, budgetValues] = await Promise.all([fetchSheetCsv(sheetId, ledgerSheetName(target), deps.fetch), fetchSheetCsv(sheetId, budgetSheetName(target), deps.fetch)]); }
      catch (error) { console.error('CGMA sheet CSV import failed', error); return reply({ error:'기존 시트를 읽지 못했습니다. 시트 공유가 ‘링크가 있는 모든 사용자’인지 확인해 주세요.', code:'CGMA_ACCOUNTING_IMPORT_SOURCE_UNAVAILABLE' }, 502); }
      const records = importRecordsFromSheet({ ledgerValues, budgetValues, year:target });
      if (!records.entries.length || !records.budgetItems.length) return reply({ error:'시트에서 거래나 예산을 찾지 못했습니다.', code:'CGMA_ACCOUNTING_IMPORT_EMPTY' }, 422);
      const statements = [
        // 0원 시작 잔액 자리표시 줄은 시트의 전년도 이월로 대체한다.
        ...existing.entries.map(entry => db.prepare(`DELETE FROM cgma_acc_entries WHERE id=? AND year=? AND kind='이월' AND amount=0`).bind(entry.id, target)),
        ...records.entries.map(e => db.prepare(`INSERT INTO cgma_acc_entries(id,year,entry_date,seq,kind,category,description,amount,version,created_by,created_at,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?)`).bind(crypto.randomUUID(), target, e.date || `${target}-01-01`, e.seq, e.kind, e.category, e.description, e.amount, session.email, stamp, session.email, stamp)),
        ...records.budgetItems.map(b => db.prepare(`INSERT INTO cgma_acc_budget(id,year,direction,name,basis,budget,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,1,?,?)`).bind(crypto.randomUUID(), target, b.direction, b.name, b.basis, b.budget, b.note || '', b.sort, session.email, stamp)),
      ];
      const accountCount = await db.prepare(`SELECT COUNT(*) AS n FROM cgma_acc_accounts`).first();
      if (!Number(accountCount?.n)) statements.push(...records.accounts.map(a => db.prepare(`INSERT INTO cgma_acc_accounts(id,purpose,bank,number,balance,note,sort,version,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,1,?,?)`).bind(crypto.randomUUID(), a.purpose, a.bank, a.number, a.balance, a.note, a.sort, session.email, stamp)));
      const settings = await readSettings(db);
      if (!settings.sourceUrl && safeSourceUrl(body.sheetUrl)) statements.push(saveSetting(db, 'source_url', safeSourceUrl(body.sheetUrl), session.email));
      await db.batch(statements);
      const balance = records.entries.reduce((sum, e) => sum + e.amount, 0);
      await audit(db, session, 'sheet-import', { year:target, entries:records.entries.length, budgetItems:records.budgetItems.length, balance });
      return reply({ ok:true, year:target, entries:records.entries.length, budgetItems:records.budgetItems.length, balance }, 201);
    }

    return reply({ error:'Not Found', code:'CGMA_ACCOUNTING_ROUTE_NOT_FOUND' }, 404);
  } catch (error) {
    console.error('CGMA accounting failed', request.method, url.pathname, error);
    return reply({ error:'상인회 회계 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.', code:'CGMA_ACCOUNTING_FAILED' }, 500);
  }
}
