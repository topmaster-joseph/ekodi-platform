// 청계패스: 매장·상인회·기관 부담 할인. 은행 거래, 예치금, 지급 지시 없음(부담 기록과 정산서는 cgma-pass-funds.js).
// 2026-12-28 회장 지시(상인·고객이 편한 구조): 로그인 전 쿠폰 보기, 결제 안 한 쿠폰 2시간 뒤 자동 반환,
// 매장이 손님 신고를 기다리지 않고 바로 수납 확인, 중지 매장의 남은 거래 처리와 이용 재개.
import { fundTables, FUND_JOIN, FUND_OPEN, FUND_PERSON, FUND_ELIGIBLE, domainKey, readFunds, isFundAction, fundAction, refundCleanup, MONEY_UNIT } from './cgma-pass-funds.js';
import { sponsorTables, isSponsorAction, sponsorAction, readSponsors, linkSponsor } from './cgma-pass-sponsors.js';
import { pointTables, isPointAction, pointAction, readPoints, earn, reverse, checkUse, hold, confirmUse, undoUse, stampOffer, STAMP_EXCLUDE, adjustPartial } from './cgma-pass-points.js';
import { refundTables, REFUND_JOIN, REFUND_COLUMNS, isRefundAction, refundAction, closeAsk, partialPlan } from './cgma-pass-refunds.js';
import { proofTables, PROOF_COLUMNS, PROOF_JOIN, PROOF_BODY, isProofAction, proofAction } from './cgma-pass-proofs.js';
import { isPracticeAction, practiceAction } from './cgma-pass-practice.js';
import { opinionTables, OPINION_QUESTIONS, submitOpinion, opinionRound, readOpinions, isOpinionAction, opinionAction } from './cgma-pass-opinions.js';
import { numberTables, NUMBER_COLUMN, isNumberAction, numberAction, readNumbers } from './cgma-pass-numbers.js';
import { alertTables, isAlertAction, alertAction, NOTIFY_AFTER, notifyOrder } from './cgma-pass-alerts.js';
import { rewardTables, isRewardAction, rewardAction, readRewards } from './news-rewards.js';
import { ownStoreRows } from './cgma-my-store-api.js';
import { cheonggyeHeader, cheonggyeHero, cheonggyeStyle, photo } from './cheonggye-chrome.js';
import { renderEkodiUserFooter } from './config/user-footer.js';
export const passRoot = '/cgma/pass';
// 확보만 하고 결제하지 않은 쿠폰을 다른 손님에게 돌려주기까지의 시간.
export const HOLD_MS = 2 * 60 * 60 * 1000;
// The independent CGMA gateway delegates /cgma/my/* to the shared worker.
function canonicalPath(path) {
  return path.replace(/^\/cgma\/my\/(?=pass(?:\/|$)|travel\/?$|join\/?$)/, '/cgma/');
}
export function isPass(path) {
  path=canonicalPath(path);
  return /^\/cgma\/(?:pass(?:\/(?:my|help|sponsor|api|app\.js|app\.webmanifest)?)?|travel\/?|join\/?|my\/sales\/?)$/.test(path);
}
const tables = [
  "CREATE TABLE IF NOT EXISTS cp_stores(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending', reviewer TEXT, changed INTEGER, UNIQUE(owner,name))",
  // 신청한 매장이 상가명단에서 골랐는지(list) 새로 추가 신청했는지(new). 승인 담당자가 대조할 때 본다.
  'CREATE TABLE IF NOT EXISTS cp_store_info(store TEXT PRIMARY KEY, source TEXT NOT NULL, address TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS cp_offers(id TEXT PRIMARY KEY, store TEXT NOT NULL, title TEXT NOT NULL, minimum INTEGER NOT NULL, discount INTEGER NOT NULL, stock INTEGER NOT NULL, expires INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1)',
  'CREATE TABLE IF NOT EXISTS cp_orders(id TEXT PRIMARY KEY, buyer TEXT NOT NULL, offer TEXT NOT NULL, gross INTEGER NOT NULL, method TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, actor TEXT NOT NULL)',
  "CREATE UNIQUE INDEX IF NOT EXISTS cp_once ON cp_orders(buyer,offer) WHERE state!='cancelled'",
  'CREATE INDEX IF NOT EXISTS cp_stock ON cp_orders(offer,state)',
  'CREATE INDEX IF NOT EXISTS cp_sales ON cp_orders(buyer,updated)',
  "CREATE INDEX IF NOT EXISTS cp_held ON cp_orders(created) WHERE state='held'",
  'CREATE TABLE IF NOT EXISTS cp_log(id TEXT, state TEXT, actor TEXT, at INTEGER)',
  'CREATE TRIGGER IF NOT EXISTS cp_history AFTER UPDATE OF state ON cp_orders BEGIN INSERT INTO cp_log VALUES(NEW.id,NEW.state,NEW.actor,NEW.updated); END',
  ...fundTables,
  ...pointTables,
  ...sponsorTables,
  ...rewardTables,
  ...refundTables,
  ...proofTables,
  ...alertTables,
  ...opinionTables,
  ...numberTables,
];
const initialized = new WeakSet();
export async function setup(db) {
  if (initialized.has(db)) return;
  await db.batch(tables.map((q) => db.prepare(q)));
  initialized.add(db);
}
function check(ok, message = '요청 내용을 확인해 주세요.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { passStatus: status });
}
function word(v, n = 35) {
  check(typeof v === 'string' && v.trim() && v.length <= n && !/[<>\x00-\x1f]/.test(v));
  return v.trim();
}
const num = (v, max = 10000000) => {
  check(Number.isSafeInteger(v) && v > 0 && v <= max);
  return v;
};
// 로그인 전에도 볼 수 있는 정보: 승인된 매장명과 지금 쓸 수 있는 쿠폰뿐. 계정·거래·수량은 내보내지 않는다.
export async function browse(db, now = Date.now()) {
  const rows = async (q, ...a) => (await db.prepare(q).bind(...a).all()).results;
  return {
    offers: await rows(
      `SELECT o.id,o.store,o.title,o.minimum,o.discount,o.expires,s.name,f.payer,(SELECT audience FROM cp_fund_terms WHERE fund=f.id) audience FROM cp_offers o JOIN cp_stores s ON o.store=s.id ${FUND_JOIN}
      WHERE s.state='active' AND o.active=1 AND o.expires>? AND ${STAMP_EXCLUDE}
      AND o.stock>(SELECT count(*) FROM cp_orders WHERE offer=o.id AND (state NOT IN ('cancelled','held') OR (state='held' AND created>=?)))
      AND ${FUND_OPEN}
      ORDER BY o.discount DESC LIMIT 100`,
      now,
      now - HOLD_MS,
      now,
    ),
    shops: await rows("SELECT id,name FROM cp_stores WHERE state='active' AND ?=? ORDER BY name", 1, 1),
    stamp: Boolean((await rows('SELECT enabled FROM cp_point_rules WHERE id=?', 'cheonggye'))[0]?.enabled),
  };
}
export async function transact(db, user, b, now = Date.now(), env = null) {
  const { uid, member, manager } = user;
  const sql = (q, ...a) => db.prepare(q).bind(...a);
  const all = async (q, ...a) => (await sql(q, ...a).all()).results;
  const one = async (q, ...a) => {
    const r = await sql(q, ...a).run();
    check(
      // D1은 이력 트리거가 쓴 행까지 셀 수 있어 1보다 클 수 있다. 조건은 모두 id 하나로 좁혀져 있다.
      r.meta.changes >= 1,
      '이미 처리됐거나 권한·기간·수량을 확인해야 합니다. 새로고침하세요.',
      409,
    );
  };
  const id = crypto.randomUUID();
  // 쿠폰 없이 적립만 하는 계산대 거래(2026-12-29): 매장의 숨은 「적립 전용」 쿠폰(할인 0원)으로 같은 확인 흐름을 탄다.
  if (b.action === 'stamp') b = { ...b, action: 'reserve', offer: await stampOffer({ sql, all, check }, word(b.store, 64), now) };
  const action = b.action;
  // 결제하지 않고 2시간이 지난 확보분은 자동 취소해 수량을 되돌린다(이력은 cp_log에 남는다).
  await sql(
    "UPDATE cp_orders SET state='cancelled',updated=?,actor='auto-expired' WHERE state='held' AND created<?",
    now,
    now - HOLD_MS,
  ).run();
  const listOf = (columns = '', join = '') =>
    'SELECT r.id,r.gross,r.method,r.state,r.created,r.updated,o.discount,o.title,s.name,s.id store,s.state shop_state,f.payer,fo.support,(SELECT approval FROM cp_order_proofs WHERE order_id=r.id) approval,' + NUMBER_COLUMN + ',COALESCE((SELECT store_amt+cgma_amt FROM cp_point_holds WHERE order_id=r.id),0) points,COALESCE((SELECT cgma_amt FROM cp_point_holds WHERE order_id=r.id),0) points_cgma,' + REFUND_COLUMNS + columns + ' FROM cp_orders r JOIN cp_offers o ON r.offer=o.id JOIN cp_stores s ON s.id=o.store ' + FUND_JOIN + REFUND_JOIN + join;
  if (isPointAction(action)) return pointAction({ sql, one, check }, user, b, now);
  if (isRewardAction(action)) return rewardAction({ db, sql, all, one, check, word }, user, b, now);
  if (isSponsorAction(action)) return sponsorAction({ sql, all, one, check, word, num }, user, b, now, id);
  if (isAlertAction(action)) return alertAction({ sql, one, check }, uid, b, now, env);
  if (isOpinionAction(action)) return opinionAction({ sql, one, check, word }, user, b, now);
  if (isNumberAction(action)) return numberAction({ db, sql, all, one, check, word, num }, user, b, now, id, env?.CGPASS_PROOF_FILES);
  if (isPracticeAction(action)) return practiceAction({ db, sql, all, check }, user, b, now, id, env?.CGPASS_PROOF_FILES);
  if (isProofAction(action)) return proofAction({ db, sql, all, one, check, word, num }, user, b, now, id, env?.CGPASS_PROOF_FILES);
  if (isRefundAction(action)) return refundAction({ db, sql, all, one, check, word, num, cleanup: refundCleanup, adjust: adjustPartial }, user, b, now);
  if (isFundAction(action)) {
    const r = await fundAction({ db, sql, all, one, check, word, num }, user, b, now, id);
    if (action === 'fund' && b.request) await linkSponsor(sql, word(b.request, 64), r.id, now);
    return r;
  }
  if (action === 'read') {
    const offers = await all(
      `SELECT o.*,s.name,f.payer,(SELECT audience FROM cp_fund_terms WHERE fund=f.id) audience,NOT ${FUND_ELIGIBLE} locked,
      (SELECT count(*) FROM cp_orders WHERE offer=o.id AND state!='cancelled') taken,
      EXISTS(SELECT 1 FROM cp_orders WHERE offer=o.id AND buyer=? AND state!='cancelled') used,
      s.owner=? mine
      FROM cp_offers o JOIN cp_stores s ON o.store=s.id ${FUND_JOIN}
      WHERE s.state='active' AND o.active=1 AND o.expires>? AND ${STAMP_EXCLUDE} AND ${FUND_OPEN} AND ${FUND_PERSON} ORDER BY o.expires LIMIT 500`,
      domainKey(user.email),
      uid,
      uid,
      uid,
      now,
      now,
      uid,
    );
    return {
      member,
      manager,
      offers,
      ...(await readFunds(all, user, now)),
      ...(await readPoints(all, user, now)),
      ...(await readSponsors(all, user, now)),
      ...(await readRewards(all, user, now)),
      ...(await readOpinions(all, user, now)),
      ...(await readNumbers(all, user, now)),
      shops: await all("SELECT id,name FROM cp_stores WHERE state='active' ORDER BY name"),
      stores: member ? await all('SELECT id,name,state FROM cp_stores WHERE owner=?', uid) : [],
      coupons: member
        ? await all(
            `SELECT o.id,o.store,o.title,o.minimum,o.discount,o.stock,o.expires,o.active,fo.fund,fo.support,f.payer,
            (SELECT count(*) FROM cp_orders WHERE offer=o.id AND state!='cancelled') taken
            FROM cp_offers o JOIN cp_stores s ON o.store=s.id ${FUND_JOIN} WHERE s.owner=? AND ${STAMP_EXCLUDE} ORDER BY o.active DESC,o.expires DESC LIMIT 100`,
            uid,
          )
        : [],
      review: manager
        ? await all('SELECT s.id,s.name,s.state,s.owner,i.source,i.address FROM cp_stores s LEFT JOIN cp_store_info i ON i.store=s.id WHERE s.state!=\'practice\' ORDER BY s.changed DESC')
        : [],
      purchases: await all(
        listOf() +
          "WHERE buyer=? ORDER BY (r.state IN ('held','reported','problem')) DESC,updated DESC LIMIT 100",
        uid,
      ),
      sales: member
        ? await all(
            listOf(PROOF_COLUMNS, PROOF_JOIN) +
              "WHERE s.owner=? ORDER BY (k.ask='open') DESC,(r.state IN ('held','reported','problem')) DESC,updated DESC LIMIT 200",
            uid,
          )
        : [],
    };
  }
  if (action === 'apply') {
    check(member, '상인회 회원 권한이 필요합니다.', 403);
    await one(
      'INSERT OR IGNORE INTO cp_stores(id,owner,name,changed) VALUES(?,?,?,?)',
      id,
      uid,
      word(b.name),
      now,
    );
    if (b.source) await sql('INSERT OR REPLACE INTO cp_store_info(store,source,address) VALUES(?,?,?)', id, b.source === 'new' ? 'new' : 'list', String(b.address || '').replace(/[<>\x00-\x1f]/g, '').slice(0, 80)).run();
  } else if (['approve', 'suspend', 'resume'].includes(action)) {
    check(manager && b.verified === true, '담당자 확인이 필요합니다.', 403);
    await one(
      'UPDATE cp_stores SET state=?,reviewer=?,changed=? WHERE id=? AND owner!=? AND state=?',
      action === 'suspend' ? 'paused' : 'active',
      uid,
      now,
      word(b.store, 64),
      uid,
      { approve: 'pending', suspend: 'active', resume: 'paused' }[action],
    );
  } else if (action === 'publish') {
    check(member, '회원 전용입니다.', 403);
    check(num(b.discount) < num(b.minimum), '할인액은 최소 주문액보다 작아야 합니다.');
    check(b.discount % MONEY_UNIT === 0, `할인액은 ${MONEY_UNIT}원 단위로 정해 주세요.`);
    await one(
      `INSERT INTO cp_offers(id,store,title,minimum,discount,stock,expires)
      SELECT ?,id,?,?,?,?,? FROM cp_stores WHERE id=? AND owner=? AND state='active'`,
      id,
      word(b.title),
      b.minimum,
      b.discount,
      num(b.stock, 10000),
      now + num(b.days, 365) * 86400000,
      word(b.store, 64),
      uid,
    );
  } else if (action === 'stop') {
    check(member, '회원 전용입니다.', 403);
    await one(
      'UPDATE cp_offers SET active=0 WHERE id=? AND active=1 AND store IN (SELECT id FROM cp_stores WHERE owner=?)',
      word(b.offer, 64),
      uid,
    );
  } else if (action === 'reserve') {
    check(['이체', '카드', '현금', '지역상품권'].includes(b.method));
    // 3단계(2026-12-29): 적립금 사용. 쿠폰을 잡기 전에 가능한지 먼저 확인한다.
    const want = b.points == null || b.points === '' ? 0 : Number(b.points);
    check(Number.isInteger(want) && want >= 0 && want <= 10000000, '적립금 사용액을 확인해 주세요.');
    const use = want ? await checkUse(all, check, { uid, offer: word(b.offer, 64), gross: num(b.gross), want, now }) : null;
    await one(
      `INSERT OR IGNORE INTO cp_orders
      SELECT ?,?,o.id,?,?,'held',?,?,? FROM cp_offers o JOIN cp_stores s ON s.id=o.store ${FUND_JOIN}
      WHERE o.id=? AND s.state='active' AND s.owner!=? AND o.active=1 AND o.expires>? AND o.minimum<=?
      AND o.stock>(SELECT count(*) FROM cp_orders WHERE offer=o.id AND state!='cancelled')
      AND NOT EXISTS(SELECT 1 FROM cp_orders WHERE buyer=? AND state='held') AND ${FUND_OPEN} AND ${FUND_PERSON} AND ${FUND_ELIGIBLE}`,
      id,
      uid,
      num(b.gross),
      b.method,
      now,
      now,
      uid,
      word(b.offer, 64),
      uid,
      now,
      b.gross,
      uid,
      now,
      uid,
      domainKey(user.email),
      uid,
    );
    if (use) await hold(db, { orderId: id, uid, store: use.store, store_amt: use.store_amt, cgma_amt: use.cgma_amt, now });
  } else if (action === 'report' || action === 'release') {
    await one(
      `UPDATE cp_orders SET state=?,updated=?,actor=? WHERE id=? AND buyer=? AND state='held'`,
      action === 'report' ? 'reported' : 'cancelled',
      now,
      uid,
      word(b.id, 64),
      uid,
    );
  } else {
    const target = { complete: 'done', problem: 'problem', cancel: 'cancelled', refund: 'cancelled' }[
      action
    ];
    check(member && typeof target === 'string' && b.confirm === true, '실제 거래를 확인하세요.', 403);
    // 카드 결제는 매장이 단말기 승인번호 끝 4자리를 적어야 완료된다(2026-12-29).
    const card = action === 'complete' && (await all('SELECT method FROM cp_orders WHERE id=?', word(b.id, 64)))[0]?.method === '카드';
    if (card) check(/^\d{4}$/.test(String(b.approval || '')), '카드 승인번호 끝 4자리를 적어 주세요.');
    const allowed = {
      // 매장이 실제 수납을 확인하는 것이 완료 기준이다. 손님이 「결제했습니다」를 누르지 않아도 된다.
      complete: ['held', 'reported', 'problem'],
      problem: ['held', 'reported', 'reported'],
      cancel: ['held', 'reported', 'problem'],
      refund: ['done', 'done', 'done'],
    }[action];
    await one(
      // 상인회·기관이 부담하는 쿠폰은 손님이 결제를 알린 뒤에만 매장이 완료할 수 있다(양쪽 확인).
      `UPDATE cp_orders SET state=?,updated=?,actor=? WHERE id=? AND state IN (?,?,?)
      AND (state!='held' OR ?='cancel' OR NOT EXISTS(SELECT 1 FROM cp_fund_offers x WHERE x.offer=cp_orders.offer))
      AND gross-(SELECT discount FROM cp_offers WHERE id=offer)-COALESCE((SELECT store_amt+cgma_amt FROM cp_point_holds WHERE order_id=cp_orders.id),0)-COALESCE((SELECT refunded FROM cp_partials WHERE order_id=cp_orders.id),0)=?
      AND offer IN (SELECT o.id FROM cp_offers o JOIN cp_stores s ON s.id=o.store WHERE s.owner=?)`,
      target,
      now,
      uid,
      word(b.id, 64),
      ...allowed,
      action,
      // 일부 환불 뒤 남은 결제액은 0원일 수 있다(적립금으로 낸 몫만 남은 경우).
      action === 'refund' && b.net === 0 ? 0 : num(b.net),
      uid,
    );
    if (card) await sql('INSERT OR REPLACE INTO cp_order_proofs VALUES(?,?,?,?)', word(b.id, 64), String(b.approval), uid, now).run();
    if (action === 'refund') await db.batch(refundCleanup(sql, word(b.id, 64), uid, now));
    if (target === 'cancelled') await closeAsk(sql, word(b.id, 64)).run();
    // 적립금(2026-12-29): 수납 확인 완료 시 적립, 환불 기록 시 되돌림. 적립 실패가 수납 확인을 되돌리지 않는다.
    try {
      if (action === 'complete') { await confirmUse(db, word(b.id, 64), now); await earn(db, word(b.id, 64), now); }
      if (action === 'refund') { await reverse(db, word(b.id, 64), now); await undoUse(db, word(b.id, 64), now); }
    } catch { /* 적립 기록 오류가 매장의 수납 확인을 막지 않는다 */ }
  }
  return { ok: true, id };
}
// 매장 연결에서 고를 목록: 내 계정에 연결된 가게 + 상인회 누리집에 공개된 상가명단(상호·주소·업종만).
export const DIRECTORY_URL = 'https://cgma.or.kr/api/merchants';
const sameName = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
export async function directory(req, env, get = fetch) {
  const json = async (url, init) => {
    const r = await get(url, { ...init, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('directory ' + r.status);
    return r.json();
  };
  const [own, list] = await Promise.allSettled([
    json(env.SUPABASE_URL + '/rest/v1/rpc/current_site_workspaces', {
      method: 'POST',
      headers: { authorization: req.headers.get('authorization'), apikey: env.SUPABASE_PUBLISHABLE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_site_key: 'marketing' }),
    }),
    json(DIRECTORY_URL, { headers: { accept: 'application/json' } }).then((d) => {
      if (!Array.isArray(d?.items) || !d.items.length) throw new Error('directory empty');
      return d;
    }).catch(async () => {
      // 누리집 명단을 못 읽으면 회원가입 화면이 쓰는 점포 명단으로 대신한다.
      const d = await json(env.SUPABASE_URL + '/functions/v1/core-api/public/stores?tenant=cheonggye', { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY } });
      return { items: (d.stores || []).map((x) => ({ name: x.name, address: x.public_address })) };
    }),
  ]);
  const items = [], seen = new Set();
  const add = (name, address, kind, mine) => {
    const clean = String(name || '').trim();
    if (!clean || clean.length > 35 || /[<>\x00-\x1f]/.test(clean) || seen.has(sameName(clean))) return;
    seen.add(sameName(clean));
    items.push({ name: clean, address: String(address || '').slice(0, 80), kind: String(kind || '').slice(0, 30), mine });
  };
  if (own.status === 'fulfilled') for (const x of ownStoreRows(own.value)) add(x.store_name || x.workspace_name, '', '', true);
  const mine = items.length;
  if (list.status === 'fulfilled') for (const x of list.value?.items || []) {
    const hit = items.slice(0, mine).find((i) => sameName(i.name) === sameName(x.name));
    if (hit) { hit.address = String(x.address || '').slice(0, 80); hit.kind = String(x.industry || '').slice(0, 30); }
    else add(x.name, x.address, x.industry, false);
  }
  items.sort((a, b) => b.mine - a.mine || a.name.localeCompare(b.name, 'ko'));
  return { items, failed: list.status !== 'fulfilled' };
}
// 명단에 없는 가게: 상인회의 기존 「신규 점포」 접수(access-api)로 보낸다. 사업자번호·연락처는 청계패스에 저장하지 않는다.
export function newStoreRequest(b) {
  const text = (v, n) => String(v || '').replace(/[<>\x00-\x1f]/g, ' ').trim().slice(0, n), digits = (v) => String(v || '').replace(/\D/g, '');
  const d = { store: word(b.name), bizNo: text(b.biz, 20), storePhone: text(b.phone, 20), type: text(b.kind, 30), address: text(b.address, 80), owner: text(b.boss, 30), ownerPhone: text(b.bossPhone, 20) };
  check(digits(d.bizNo).length === 10, '사업자등록번호 10자리를 확인해 주세요.');
  check(digits(d.storePhone).length >= 8 && digits(d.storePhone).length <= 11, '매장 전화번호를 확인해 주세요.');
  check(d.address, '매장 주소를 적어 주세요.');
  check(d.owner, '대표자 이름을 적어 주세요.');
  check(digits(d.ownerPhone).length >= 10 && digits(d.ownerPhone).length <= 11, '대표자 연락처를 확인해 주세요.');
  check(b.agree === true, '개인정보 수집·이용에 동의해 주세요.');
  const note = ['[청계면상인회 신규 점포 가입신청]', '접수 경로: 청계패스 매장 연결', '점포 명단 상태: 명단에 없는 신규 점포', `운영 상가명: ${d.store}`, `사업자등록번호: ${d.bizNo}`, `매장 전화: ${d.storePhone}`, `업종: ${d.type || '미입력'}`, `상가 주소: ${d.address}`, `대표자명: ${d.owner}`, `대표자 연락처: ${d.ownerPhone}`, '개인정보 수집·이용: 동의'].join('\n');
  return { site: 'cgma', tenant: 'cheonggye', role: 'store_owner', note, business_name: d.store, contact_phone: d.ownerPhone, business_number: d.bizNo };
}
async function prepareApply(req, env, body) {
  if (body.fresh === true) {
    const payload = newStoreRequest(body);
    const known = await directory(req, env);
    check(!known.items.some((i) => sameName(i.name) === sameName(payload.business_name)), '이미 상가목록에 있는 이름입니다. 목록에서 골라 주세요.', 409);
    const r = await fetch(env.SUPABASE_URL + '/functions/v1/access-api/request', {
      method: 'POST',
      headers: { authorization: req.headers.get('authorization'), apikey: env.SUPABASE_PUBLISHABLE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const v = await r.json().catch(() => ({}));
    check(r.ok && (v.request || v.already_pending), '추가등록 신청을 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.', 502);
    return { action: 'apply', name: payload.business_name, source: 'new', address: body.address };
  }
  const known = await directory(req, env), hit = known.items.find((i) => i.name === String(body.name || '').trim());
  check(hit, known.failed ? '상가목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' : '목록에서 매장을 골라 주세요.', known.failed ? 503 : 400);
  return { action: 'apply', name: hit.name, source: 'list', address: hit.address };
}
async function identity(req, env) {
  const token = req.headers.get('authorization') || '';
  check(/^Bearer [\w.-]+$/.test(token), '로그인이 필요합니다.', 401);
  const headers = {
    authorization: token,
    apikey: env.SUPABASE_PUBLISHABLE_KEY,
    'content-type': 'application/json',
  };
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers });
  check(r.ok, '다시 로그인해 주세요.', 401);
  const u = await r.json();
  check(u.id && !u.is_anonymous, '인증된 계정이 필요합니다.', 401);
  const ctx = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/current_site_activity_contexts', {
    method: 'POST',
    headers,
    body: '{}',
  });
  const rows = ctx.ok ? await ctx.json() : [];
  const role = rows.find(
    (x) => ['cgma', 'cheonggye'].includes(x.tenant) && x.tenant_id,
  )?.authorization_role;
  return {
    uid: u.id,
    // 확인된 이메일만 기관 담당자와 지원 대상 확인에 쓴다. 저장하지 않는다.
    email: u.email && (u.email_confirmed_at || u.confirmed_at) ? String(u.email).toLowerCase() : '',
    member: Boolean(role),
    manager: ['tenant_admin', 'workspace_admin', 'owner', 'platform_admin'].includes(role),
  };
}
// 앱 정보(manifest)는 아이폰·아이패드에만 준다. 안드로이드는 설치 없이 알림이 되므로 Chrome의 설치 안내가 뜨지 않게 한다(2026-12-31).
export const isApple = (ua) => /iPhone|iPad|iPod|Macintosh/.test(String(ua || ''));
export async function routePass(req, env, ctx) {
  const url = new URL(req.url),
    path = canonicalPath(url.pathname);
  const headers = {
    'cache-control': 'private, no-store',
    'x-ekodi-route': 'cgma-my',
    'x-robots-tag': 'noindex, nofollow',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'content-security-policy':
      "default-src 'self'; style-src 'unsafe-inline'; img-src 'self' data: https://ekodi.kr; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  };
  const reply = (body, status = 200) => Response.json(body, { status, headers });
  if (path === passRoot + '/api') {
    try {
      // 공개 쿠폰 목록은 읽기 전용이다. 로그인이 필요한 조회와 모든 변경은 아래 POST로만 받는다.
      if (req.method === 'GET') {
        await setup(env.DB);
        return reply(await browse(env.DB));
      }
      check(
        req.method === 'POST' &&
          (req.headers.get('origin') === url.origin || (url.hostname==='ekodi.kr' && req.headers.get('origin')==='https://cgma.or.kr')) &&
          req.headers.get('content-type') === 'application/json',
        '잘못된 요청입니다.',
        403,
      );
      const raw = await req.text();
      check(raw.length < PROOF_BODY, '사진이 너무 큽니다.');
      let body = {};
      try {
        body = JSON.parse(raw) || {};
      } catch {
        body = {};
      }
      check(raw.length < (body.action === 'proof_photo' ? PROOF_BODY : 4096));
      // 오픈 전 상인 의견은 로그인 없이 받는다(cgma-pass-opinions.js).
      if (body.action === 'opinion' || body.action === 'opinion_status') {
        await setup(env.DB);
        const sql = (q, ...a) => env.DB.prepare(q).bind(...a), all = async (q, ...a) => (await sql(q, ...a).all()).results;
        return reply(body.action === 'opinion' ? await submitOpinion({ sql, all, check }, body, req.headers.get('cf-connecting-ip')) : await opinionRound(all, Date.now()));
      }
      const user = await identity(req, env);
      if (['directory', 'apply'].includes(body.action)) check(user.member, '상인회 회원 권한이 필요합니다.', 403);
      if (body.action === 'directory') return reply(await directory(req, env));
      if (body.action === 'apply') body = await prepareApply(req, env, body);
      await setup(env.DB);
      const result = await transact(env.DB, user, body, Date.now(), env);
      if (NOTIFY_AFTER.has(body.action)) {
        const order = ['reserve', 'stamp', 'practice_order'].includes(body.action) ? result.id : body.id, work = notifyOrder(env, order);
        if (ctx?.waitUntil) ctx.waitUntil(work); else await work;
      }
      return reply(result);
    } catch (e) {
      return reply(
        { error: e.passStatus ? e.message : '연결 상태를 확인한 후 거래내역을 조회하세요.' },
        e.passStatus || 503,
      );
    }
  }
  if (!['GET', 'HEAD'].includes(req.method)) return reply({}, 405);
  if (/^\/cgma\/join\/?$/.test(path))
    return new Response(null,{status:302,headers:{...headers,location:'https://cgma.or.kr/member/?apply=1'}});
  // 아이폰은 「홈 화면에 추가」한 앱에서만 알림을 받을 수 있다. start_url 을 비워 추가한 화면(손님·매장)에서 열린다.
  if (path === passRoot + '/app.webmanifest') return Response.json({ name: '청계패스', short_name: '청계패스', scope: '/cgma/my/', display: 'standalone', background_color: '#f6f2ea', theme_color: '#143d2e', icons: [{ src: MAIN + '/notifications/icon.svg', sizes: 'any', type: 'image/svg+xml' }] }, { headers: { ...headers, 'content-type': 'application/manifest+json; charset=utf-8' } });
  const js = path === passRoot + '/app.js';
  headers['content-type'] = (js ? 'text/javascript' : 'text/html') + '; charset=utf-8';
  return new Response(req.method === 'HEAD' ? null : js ? clientScript : isApple(req.headers.get('user-agent')) ? html.replace('</title>', '</title><link rel="manifest" href="/cgma/my/pass/app.webmanifest">') : html, { headers });
}
// 청계패스 메인(/cgpass)과 같은 머리글·메뉴·사진 첫 화면(2026-12-30 회장 지시). 탭마다 사진이 다르고, 결제 중인 쿠폰이 있으면 사진을 접어 번호를 먼저 보인다.
const MAIN = 'https://ekodi.kr';
const hero = (tab, id, title, text, links = '') => `<template data-hero="${tab}">${cheonggyeHero(id, `<h1>${title}</h1><p>${text}</p>${links ? `<div class="cg-hero__go">${links}</div>` : ''}`, { origin: MAIN })}</template>`;
const heroes = [
  hero('쿠폰', 'shop', '우리 동네 매장 할인', '쿠폰을 고르고 매장에서 바로 결제하세요.', `<a href="/cgma/my/pass/help">쓰는 방법 보기</a><a href="${MAIN}/cgpass/sponsor">예산 참여 제안 보기</a>`),
  hero('내역', 'shelf', '내 이용내역', '쓴 쿠폰과 적립금을 확인합니다.'),
  hero('매장', 'maker', '내 매장', '쿠폰을 내고, 손님 결제를 확인합니다.'),
  hero('관리', 'plan', '지원 쿠폰 · 정산', '지원사업과 정산서를 관리합니다.'),
  hero('예산 참여', 'plan', '예산 참여 신청', '청계 매장 할인과 지역 행사에 예산을 보태 주세요.'),
  hero('도움말', 'street', '이용 방법', '손님과 매장이 쿠폰을 쓰는 순서입니다.'),
  hero('여행', 'street', '청계에서 한 끼', '무안을 여행하며 청계 매장 할인도 확인하세요.'),
].join('');
const guide = `<template id="guide"><section class="pics"><article>${photo('shelf', { origin: MAIN })}<h3>손님</h3><p>쿠폰을 고르고 직원에게 화면을 보여 준 뒤 매장에서 결제합니다.</p><a href="/cgma/my/pass/help">쓰는 방법 보기</a></article><article>${photo('maker', { origin: MAIN })}<h3>상인</h3><p>상인회 회원 매장이면 쿠폰을 내고 계산대 QR로 받을 수 있습니다.</p><a href="/cgma/my/sales">내 매장 연결</a></article><article>${photo('plan', { origin: MAIN })}<h3>기관·기업·단체</h3><p>할인 비용을 보태고, 실제로 쓰인 만큼만 매장에 지급합니다.</p><a href="${MAIN}/cgpass/sponsor">제안서 보기</a></article></section></template><template id="emptyPhoto">${photo('street', { origin: MAIN })}</template>`;
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>청계패스 · 청계면상인회</title><meta name="theme-color" content="#143d2e">${cheonggyeStyle}<style>
:root{color-scheme:only light}*{box-sizing:border-box}body{margin:0;background:#f6f2ea;color:#16312a;font:16px/1.65 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;word-break:keep-all}
main,#hero,#nav,.msgbox{width:min(1120px,calc(100% - 32px));margin-inline:auto}#hero{margin-top:18px}#hero .cg-hero{min-height:clamp(250px,30vw,350px)}#hero[hidden]{display:none}
main{min-height:36vh;padding-bottom:48px}main:not(.wide)>*{max-width:760px;margin-inline:auto}
.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}main a{color:#17503b;font-weight:650}
button,input,select{font:inherit;min-height:46px;border-radius:10px;border:1px solid #bdc9c0;padding:8px 14px}
button,.go{background:#fffdf9;color:#143d2e;cursor:pointer;font-weight:700}button.primary,main .go{background:#143d2e;color:#fff;border-color:#143d2e}
.go{display:flex;align-items:center;justify-content:center;min-height:48px;text-decoration:none;border-radius:10px;padding:8px 18px}.wide{width:100%}main.wide{width:min(1120px,calc(100% - 32px))}
#nav{display:flex;gap:4px;margin-top:22px;margin-bottom:22px;border-bottom:1px solid #ddd5c5}#nav button{flex:none;min-height:50px;padding:0 18px;border:0;border-radius:0;background:none;color:#3b5249;font-weight:650}#nav button[aria-pressed=true]{color:#0f3a2b;font-weight:850;box-shadow:inset 0 -3px #a8793b}
.cg-head__auth{gap:14px}.cg-head__auth button{min-height:44px;padding:0;border:0;background:none;color:#3b5249;font-size:15px}.cg-head__auth a{min-height:44px;display:inline-flex;align-items:center}
.lines{display:grid;gap:4px;margin:6px 0}.lines>details.line{margin:0;padding:0;border:1px solid #e4dccb;border-radius:10px;background:#fffdf8;box-shadow:none}.lines>details.line>summary{display:flex;align-items:center;gap:10px;margin:0;padding:8px 12px;min-height:0;cursor:pointer;list-style:none;font-size:14px;white-space:nowrap;overflow:hidden}.lines>details.line>summary::-webkit-details-marker{display:none}.lines>details.line>summary::before{content:none}.line>summary .w,.line>summary .m{color:#5d6b62;font-size:12px}.line>summary .c{font-weight:700;letter-spacing:.04em}.line>summary b{margin-left:auto}.line>summary .tag{font-size:11px;padding:1px 6px;margin:0}.line[open]>summary{border-bottom:1px solid #e4dccb}.line>article{margin:8px;border:0;box-shadow:none}@media(max-width:420px){.lines>details.line>summary{gap:7px;padding:8px 10px;font-size:13px}}
.subtabs{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 14px}.subtabs button{min-height:40px;padding:0 14px;border:1px solid #d8cfbd;border-radius:999px;background:#fffdf8;color:#3b4a40;font-weight:700;font-size:14px}.subtabs button.on{background:#173a2c;border-color:#173a2c;color:#fff}.subtabs .badge{display:inline-block;min-width:20px;padding:0 6px;margin-left:4px;border-radius:10px;background:#c08a3e;color:#fff;font-size:12px;line-height:20px}
main button:focus-visible,#nav button:focus-visible,.cg-head button:focus-visible,main a:focus-visible,summary:focus-visible{outline:3px solid #c08a3e;outline-offset:2px}
.offers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.offers>article{margin:0}.offers>article:has(form){grid-column:1/-1}
.empty{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);align-items:center;gap:26px;padding:0;overflow:hidden}.empty img{display:block;width:100%;height:100%;min-height:210px;max-height:260px;object-fit:cover}.empty>div{padding:22px 22px 22px 0}.empty .go{display:inline-flex}
.pics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;margin-top:44px}.pics article{margin:0;padding:0;border:0;background:none;box-shadow:none}.pics img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:14px;margin-bottom:14px;background:#e7e0d2}.pics a{display:inline-flex;min-height:44px;align-items:center;font-weight:800;text-underline-offset:4px}
input,select{display:block;width:100%;margin:4px 0 10px;background:white;color:#16312a}button:disabled{opacity:.6}
article,details{border:1px solid #e4dfd3;padding:20px;background:#fffdf9;border-radius:14px;margin:12px 0;box-shadow:0 14px 34px -28px rgba(16,34,27,.5);overflow-wrap:anywhere}
h1,h2,h3,p{margin:0 0 8px}h1{font-size:26px;letter-spacing:-.035em}h2{font-size:21px;letter-spacing:-.03em}h3{font-size:18px;letter-spacing:-.02em}main>h2{margin-top:26px}main small{color:#52645e}main strong{font-size:23px;color:#143d2e;display:block}summary{cursor:pointer;font-weight:bold;min-height:28px}
.ticket{border:2px solid #143d2e;text-align:center}.ticket .code{font-size:46px;letter-spacing:.12em;line-height:1.2}.ticket .row{justify-content:center}
.offer{display:flex;justify-content:space-between;align-items:center;gap:10px}.offer>div{min-width:0}.offer button,.offer .go{flex:none}
.steps{padding-left:22px;margin:0}.steps li{margin:4px 0}.done{color:#49655e}
.tag{display:inline-block;background:#efe6d3;color:#143d2e;border-radius:8px;padding:1px 8px;font-size:13px;font-weight:700}.bar{height:8px;border-radius:8px;background:#e4ebe8;overflow:hidden;margin:6px 0}.bar i{display:block;height:100%;background:#143d2e}
input[type=checkbox]{display:inline-block;width:20px;min-height:20px;margin:0 6px 0 0;vertical-align:middle}.need{border:2px solid #b7791f}.ask{text-align:left}.tag.no{background:#fbe3d6;color:#8a3412}.filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.filters button{min-height:44px;padding:6px 12px}.filters button[aria-pressed=true]{background:#143d2e;color:#fff;border-color:#143d2e}.pick{margin-top:10px;position:relative;display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:10px;border:1px solid #143d2e;font-weight:700;color:#143d2e;background:#fffdf9;cursor:pointer}.pick input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;cursor:pointer}.pick:focus-within{outline:3px solid #c08a3e;outline-offset:2px}.checks{max-height:260px;overflow:auto;margin:0 0 10px}.checks label{display:flex;gap:8px;align-items:center;min-height:44px}#proofs{width:min(94vw,720px);max-height:90vh;border:0;border-radius:14px;padding:16px;background:#fffdf9;color:#16312a}#proofs::backdrop{background:rgba(0,0,0,.6)}#proofs img{display:block;width:100%;height:auto;border-radius:10px;margin:10px 0 4px}.offer strong{white-space:nowrap}.asked{background:#fff1c8;border-radius:10px;padding:10px 12px}article details{box-shadow:none;padding:12px;margin:12px 0 0}#sheet td{white-space:pre-line;vertical-align:top}#sheet.paper td,#sheet.paper th{text-align:left;padding:8px 6px}#sheet.paper td:first-child{width:86px;font-weight:700}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{border-bottom:1px solid #dbe5e0;padding:5px 3px;text-align:right}td:first-child,th:first-child{text-align:left}
#msg:not(:empty){background:#fff1c8;padding:10px;border-radius:10px;margin-bottom:14px}.msgbox{position:sticky;top:5px;z-index:2}
.shops{max-height:300px;overflow:auto;border:1px solid #dbe5e0;border-radius:12px;margin:0 0 10px}.shops label{display:flex;gap:10px;align-items:center;min-height:48px;padding:7px 10px;border-bottom:1px solid #e8efec;cursor:pointer}.shops label:has(:checked){background:#efe6d3}.shops input{width:20px;min-height:20px;margin:0;flex:none}.agree{display:flex;align-items:flex-start;margin:6px 0 12px}.agree input{flex:none;margin:2px 8px 0 0}[hidden]{display:none!important}
#qr img,#qr canvas{max-width:100%;height:auto;margin:auto}#qr{padding:16px;background:white}
.print .page{border:1px solid #d9e2dc;border-radius:12px;padding:16px;margin:10px 0;background:#fff;text-align:center}.print .kicker{color:#5d7a6b;font-size:13px;margin:0}.print .big{font-size:22px;margin:6px 0}.print .parts{font-size:14px;color:#355;margin:0 0 8px}.print .steps{text-align:left;margin:10px auto;max-width:520px}.print .fine{font-size:12px;color:#667}.print table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}.print td{border-top:1px solid #e3e9e5;padding:6px 4px;vertical-align:top;text-align:left!important}.print td:first-child{white-space:nowrap;width:24%;font-weight:700}.print .staff{text-align:left}
@media print{@page{size:A4;margin:14mm}body{background:white}body>*:not(main),main>*:not(.qrbox):not(#sheet),.qrbox>*:not(.print),#sheet .row{display:none!important}.qrbox{border:0;text-align:center}.qrbox:not([open])>.print{display:block!important}
.print .page{border:0;margin:0;padding:0;page-break-after:always;break-after:page}.print .page:last-child{page-break-after:auto;break-after:auto}.print h2{font-size:34px;margin:8px 0}.print .big{font-size:30px}.print .parts{font-size:18px}.print .steps{font-size:19px;line-height:1.7;max-width:150mm}.print .staff .steps{font-size:16px}.print table{font-size:15px}.print .fine{font-size:13px}#qr{margin:8mm auto}}
.ekodi-user-ui-footer{border-top:1px solid #ddd5c5;background:#143028;color:#f4f7f5;font-size:13px;line-height:1.7}.ekodi-user-ui-footer__inner{width:min(1120px,calc(100% - 32px));margin:auto;padding:28px 0 30px;display:grid;justify-items:center;gap:14px;text-align:center}.ekodi-user-ui-footer__copy{display:grid;gap:6px}.ekodi-user-ui-footer__brand{font-size:14px;letter-spacing:.12em}.ekodi-user-ui-footer__business,.ekodi-user-ui-footer__address,.ekodi-user-ui-footer__links{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 16px}.ekodi-user-ui-footer a{color:#fff;font-weight:700;text-decoration:none}.ekodi-user-ui-footer__links a{min-height:44px;display:inline-flex;align-items:center}.ekodi-user-ui-footer__copyright,.ekodi-user-ui-footer__scope{color:#dbe5df}
@media(max-width:760px){main,main.wide,#hero,#nav,.msgbox{width:calc(100% - 24px)}#hero{margin-top:12px}#hero .cg-hero{min-height:240px}#hero .cg-hero__go{display:none}#nav{margin-top:12px;margin-bottom:14px}#nav button{flex:1;padding:0 2px}.offers,.pics{grid-template-columns:minmax(0,1fr)}.empty{grid-template-columns:minmax(0,1fr);gap:0}.empty img{min-height:0;height:170px}.empty>div{padding:18px}.empty .go{display:flex}article,details{padding:16px}}
</style></head><body>${cheonggyeHeader('pass', '/cgma/my/pass', { origin: MAIN })}
<div id="hero"></div><nav id="nav" aria-label="내 청계패스"></nav><div class="msgbox"><div id="msg" role="status"></div></div><main id="main"></main><dialog id="proofs" aria-label="증빙 사진"></dialog>${renderEkodiUserFooter()}${heroes}${guide}
<script defer src="/o2o-qr-vendor.js"></script><script defer src="/cgma/my/pass/app.js"></script></body></html>`;

const clientScript = String.raw`(function client(){
  const $=id=>document.getElementById(id),main=$('main'),msg=$('msg');
  const digits=n=>Number(n).toLocaleString('ko-KR')+'원';
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;');
  const button=(label,act,id='',style='')=>'<button type="button" class="'+style+'" data-act="'+act+'" data-id="'+esc(id)+'">'+label+'</button>';
  const card=(v,c='')=>'<article class="'+c+'">'+v+'</article>';
  const code=o=>o.id.slice(0,4).toUpperCase();
  const time=t=>new Date(t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'});
  const day=t=>new Date(t).toLocaleDateString('ko-KR',{month:'long',day:'numeric'});
  const param=new URLSearchParams(location.search);
  let tab=location.pathname.includes('sales')?'매장':location.pathname.includes('travel')?'여행':location.pathname.includes('help')?'도움말':location.pathname.includes('sponsor')?'예산 참여':location.pathname.endsWith('/my')?'내역':'쿠폰';
  let data,open=null,shop=param.get('store')||'',own='',busy=false,selected='',seen=0;
  const questions=${JSON.stringify(OPINION_QUESTIONS)};
  const waiting=['held','reported','problem'];
  // 서버와 같은 일부 환불 계산식
  const partialPlan=${partialPlan.toString()};
  const paid=o=>o.gross-o.discount-(o.points||0)-(o.refunded||0);
  const state={held:'결제 전',reported:'손님이 결제했다고 알림',problem:'확인 필요',cancelled:'취소됨',done:'사용 완료'};
  const settled={open:'매장 확인 전',confirmed:'지급 대기',dispute:'매장이 확인 요청',paid:'지급함',received:'받음'};
  const tag=o=>o.payer?'<span class="tag">'+esc(o.payer)+' 지원</span> ':'';
  const who={cgma:'상인회',agency:'기관'};
  let sheet=null,paper=null,edit=null,hist='전체',more=20;
  const methods=['카드','현금','이체','지역상품권'],kinds={deposit:'통장 입금',receipt:'현금영수증',transfer:'이체 입금'};
  const proven=o=>o.photos>0||Boolean(o.proof_kind);
  const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const phase={draft:'조건 정하는 중',agreed:'조건 확정 · 시작 전',active:'진행 중',closed:'종료'};
  const whenList=['매월 말일까지 모아 다음 달 10일까지','사업 종료 후 14일 이내 한 번에','사업 종료 후 30일 이내 한 번에'];
  const proofList=['정산서와 거래내역','매장 사업자등록증 사본','매장 통장 사본','매장 영수증(카드전표·현금영수증)','세금계산서 또는 계산서'];
  const presets=[[20000,2000],[30000,3000],[50000,5000]];
  const rule='일부만 취소하면 남은 주문이 쿠폰의 최소 주문액 이상일 때 할인을 그대로 두고, 그보다 적으면 할인액을 빼고 돌려드립니다. 할인을 빼면 돌려드릴 금액이 없을 때는 전체를 환불하고 다시 결제합니다.';
  const help=card('<h2>손님</h2><ol class="steps"><li>매장 QR을 휴대폰 카메라로 엽니다.</li><li>쿠폰을 고르고 주문금액을 넣습니다.</li><li>나온 화면을 직원에게 보여 주고 매장에서 결제합니다.</li></ol><p>쿠폰은 2시간 동안 잡아 둡니다. 확인이 늦어도 다시 결제하지 마세요.</p>')+
    card('<h2>취소·환불</h2><ol class="steps"><li>「내역」에서 「취소·환불 요청」을 누릅니다.</li><li>매장이 확인하고 원래 결제수단으로 돌려드립니다.</li><li>매장이 기록하면 쿠폰과 적립금이 정리됩니다.</li></ol><p>'+rule+'</p>')+
    card('<h2>매장</h2><ol class="steps"><li>「매장」에서 내 매장을 연결합니다.</li><li>쿠폰을 고르고 QR을 계산대에 둡니다.</li><li>손님 화면의 번호를 맞춰 보고, 실제로 돈을 받은 뒤 「수납 확인」을 누릅니다.</li></ol><p>내가 만든 쿠폰은 매장이 할인을 부담합니다. 상인회·기관 지원 쿠폰의 지원금은 정산서로 확인하고 매장이 직접 받습니다. 환불은 원래 결제수단으로 먼저 하고, 「전액 환불했음」이나 「일부 환불」을 꼭 기록해 주세요. 거래마다 카드는 영수증 사진을, 현금은 현금영수증이나 통장 입금을 「이용내역」에 남깁니다. 상인회·기관 지원 쿠폰은 증빙이 있어야 지원금이 정산됩니다.</p>')+
    card('<h2>예산을 보태고 싶은 분</h2><p>기업, 기관, 단체, 개인이 할인과 행사에 참여할 수 있습니다.</p><a href="https://ekodi.kr/cgpass/sponsor">예산 참여 제안서</a>')+
    card('<a href="https://ekodi.kr/travel/muan">무안 여행 안내</a>');
  function token(){
    try{const v=JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token')||'null');
    return (v?.currentSession||v?.session||v)?.access_token||''}catch{return ''}
  }
  async function api(action,fields={}){
    const r=await fetch('/cgma/my/pass/api',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token()},body:JSON.stringify({action,...fields})});
    const v=await r.json();if(!r.ok){if(r.status===401){signed=false;data=null;render();preview()}throw Error(v.error)}return v;
  }
  async function preview(){try{const r=await fetch('/cgma/my/pass/api');if(!r.ok)throw 0;open=await r.json()}catch{open={offers:[],shops:[],failed:true}}if(!data)render()}
  function ticket(o){
    const net=paid(o);
    return card(tag(o)+'<small>직원에게 이 화면을 보여 주세요</small><h2>'+esc(o.name)+'</h2><strong class="code">'+code(o)+'</strong><p>'+digits(o.gross)+(o.discount?' − '+digits(o.discount)+' 할인':'')+(o.points?' − 적립금 '+digits(o.points):'')+'</p><small>매장에서 결제할 금액 · '+esc(o.method)+'</small><strong>'+digits(net)+'</strong>'+
      (o.state==='held'?'<p><small>'+time(o.created+7200000)+'까지 쓸 수 있습니다. '+(o.payer?'결제한 뒤 「결제했습니다」를 꼭 눌러 주세요.':'매장이 확인하면 자동으로 완료됩니다.')+'</small></p><div class="row">'+(o.method==='이체'?button('금액 복사','copy',net):'')+(o.payer||o.method==='이체'?button(o.method==='이체'?'이체했습니다':'결제했습니다','report',o.id,'primary'):'')+button('사용 안 함','release',o.id)+'</div>'
        :'<p>'+(o.state==='problem'?'매장에서 확인하고 있습니다.':'매장 확인을 기다리고 있습니다.')+' 다시 결제하지 마세요.</p>'+askBox(o)),'ticket');
  }
  const askWhat=o=>o.ask_amount?digits(o.ask_amount)+'어치 취소':'전체 취소';
  // 손님: 취소·환불 요청. 돈은 매장이 돌려주고, 여기서는 매장에 알리기만 한다.
  function askBox(o){
    if(o.ask==='open')return '<p><span class="tag">매장 확인 중</span> '+askWhat(o)+'를 요청했습니다.</p>'+button('요청 거두기','refund_unask',o.id);
    if(!['reported','problem','done'].includes(o.state)||Date.now()-o.updated>90*86400000)return '';
    return (o.ask==='declined'?'<p><b>매장 답변:</b> '+esc(o.ask_reply)+'</p>':'')+'<details class="ask"><summary>취소·환불 요청</summary><form class="askform" data-id="'+esc(o.id)+'"><label>범위<select name="range"><option value="all">주문 전체</option><option value="part">일부만</option></select></label><label data-part hidden>취소할 상품값 (할인 전 가격, 원)<input name="amount" type="number" inputmode="numeric" min="1" max="'+(o.gross-(o.cancelled||0))+'"></label><label>매장에 남길 말 (선택)<input name="note" maxlength="100" placeholder="예: 카드 취소를 받았습니다"></label><p><small>'+rule+' 환불은 매장이 원래 결제수단으로 합니다.</small></p><button class="primary wide">매장에 요청하기</button></form></details>';
  }
  const partText=o=>o.refunded?'<p><small>일부 환불 '+digits(o.refunded)+' (상품값 '+digits(o.cancelled)+' 취소) · '+(o.withdrawn?'할인 취소됨':'할인 유지')+'</small></p>':'';
  function history(o){return card('<small>'+esc(o.name)+' · '+code(o)+' · '+time(o.updated)+'</small><h3>'+(o.state==='done'&&o.refunded?'일부 환불':state[o.state])+'</h3>'+digits(o.gross)+' − '+digits(o.discount)+(o.points?' − 적립금 '+digits(o.points):'')+' = <b>'+digits(o.gross-o.discount-(o.points||0))+'</b>'+partText(o)+askBox(o))}
  function planText(o,n){
    if(!(n>0))return '';const p=partialPlan(o,n);
    if(p.left<=0)return '주문 전체를 취소할 때는 「전액 환불했음 기록」을 눌러 주세요.';
    if(!p.ok)return '남은 주문이 '+digits(o.minimum)+'보다 적어 할인을 빼야 하는데, 빼면 돌려줄 금액이 없습니다. 전체를 환불하고 다시 결제해 주세요.';
    const back=p.points_back-(o.points_back||0);
    return '손님에게 돌려줄 금액 <strong>'+digits(p.refund)+'</strong><small>'+(p.withdrawn?(o.withdrawn?'할인은 이미 취소됐습니다.':'남은 주문이 최소 주문액보다 적어 할인 '+digits(o.discount)+'을 뺐습니다.'+(o.payer?' 지원금도 정산에서 빠집니다.':'')):o.discount?'할인은 그대로 둡니다.':'')+(back>0?' 적립금 '+digits(back)+'은 자동으로 돌아갑니다.':'')+'</small>';
  }
  function sale(o){
    const net=paid(o);
    let body='<div class="offer"><div><small><span class="tag">'+esc(o.method)+'</span> '+state[o.state]+' · '+time(o.created)+'</small><strong>'+code(o)+'</strong></div><div><small>'+(o.state==='done'?'받은 금액':'받을 금액')+'</small><strong>'+digits(net)+'</strong></div></div><p><small>주문 '+digits(o.gross)+' − 할인 '+digits(o.discount)+(o.points?' − 적립금 '+digits(o.points)+(o.points_cgma?' (상인회 정산 '+digits(o.points_cgma)+')':''):'')+(o.payer?' · '+esc(o.payer)+' 지원 '+digits(o.support):'')+(o.approval?' · 카드 승인 끝 '+esc(o.approval):'')+(o.number4?' · 번호 적립 끝 '+esc(o.number4):'')+'</small></p>';
    if(o.payer&&o.state==='held')body+='<p><small>지원 쿠폰은 손님이 「결제했습니다」를 눌러야 완료할 수 있습니다.</small></p>'+button('결제 안 함 · 취소','cancel',o.id);
    else if(waiting.includes(o.state))body+=button('수납 확인 · 완료','complete',o.id,'primary wide')+'<p></p><div class="row">'+(o.state!=='problem'?button('금액이 달라요','problem',o.id):'')+button('결제 안 함 · 취소','cancel',o.id)+'</div>';
    body+=partText(o);
    if(o.ask==='open')body+='<p class="asked"><b>손님이 '+askWhat(o)+'를 요청했습니다.</b>'+(o.ask_note?'<br>'+esc(o.ask_note):'')+'<br><small>원래 결제수단으로 돌려준 뒤 기록해 주세요. 지원 쿠폰은 확인이 끝나야 정산됩니다.</small></p>';
    body+=proofBox(o);
    if(o.state==='done')body+='<p></p><div class="row">'+button('전액 환불했음 기록','refund',o.id,o.ask==='open'&&!o.ask_amount?'primary':'')+(o.ask==='open'?button('환불 대상 아님','refund_decline',o.id):'')+'</div><details'+(o.ask==='open'&&o.ask_amount?' open':'')+'><summary>일부 환불</summary><form class="partial" data-id="'+esc(o.id)+'"><label>취소한 상품값 (할인 전 가격, 원)<input name="cancel" type="number" inputmode="numeric" min="1" max="'+(o.gross-(o.cancelled||0)-1)+'" value="'+(o.ask==='open'&&o.ask_amount||'')+'" required></label><p class="plan">'+(o.ask==='open'&&o.ask_amount?planText(o,o.ask_amount):'')+'</p><button class="primary wide">돌려준 뒤 일부 환불 기록</button></form></details>';
    else if(o.ask==='open')body+='<p></p>'+button('환불 대상 아님','refund_decline',o.id);
    return card(body);
  }
  // 증빙: 카드·지역상품권은 영수증 사진, 현금·이체는 입금 기록. 수납 확인을 막지 않고 나중에 남길 수 있다.
  const noteText=o=>o.proof_kind?kinds[o.proof_kind]+' · '+esc(o.paid_on)+(o.proof_kind==='receipt'?' · 승인 끝 '+esc(o.last4):' · '+digits(o.paid_amount))+(o.proof_memo?' · '+esc(o.proof_memo):''):'';
  function proofBox(o){
    if(!['done','cancelled'].includes(o.state)||(o.state==='cancelled'&&!proven(o)))return '';
    let b='<p><span class="tag'+(proven(o)?'':' no')+'">'+(proven(o)?'증빙 있음':'증빙 없음')+'</span> <small>'+noteText(o)+(o.proof_locked?' · 지급이 끝나 바꿀 수 없음':'')+'</small></p>'+(o.photos?button('증빙 사진 '+o.photos+'장 보기','proof_view',o.id):'');
    if(o.state!=='done'||o.proof_locked)return b;
    const cash=o.method==='현금',form=cash||o.method==='이체'?'<form class="proofnote" data-id="'+esc(o.id)+'">'+(cash?'<label>기록할 내용<select name="kind"><option value="receipt">현금영수증 발행</option><option value="deposit">통장에 입금</option></select></label>':'<input type="hidden" name="kind" value="transfer">')+'<label>'+(cash?'날짜':'입금된 날짜')+'<input name="paid_on" type="date" max="'+today()+'" value="'+(o.paid_on||today())+'" required></label><label>금액 (원)<input name="amount" type="number" inputmode="numeric" min="1" value="'+paid(o)+'" required></label>'+(cash?'<label data-last4>현금영수증 승인번호 끝 4자리<input name="last4" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required></label>':'')+'<label>메모 (선택, 계좌번호는 적지 마세요)<input name="memo" maxlength="60" placeholder="예: 신협 통장"></label><button class="primary wide">기록 저장</button></form>':'';
    return b+'<details><summary>'+(proven(o)?'증빙 고치기':'증빙 남기기')+'</summary><p></p>'+form+(o.photos<3?'<label class="pick">'+(form?'사진도 올리기 (선택)':'영수증 사진 찍기·올리기')+'<input type="file" accept="image/*" data-proof="'+esc(o.id)+'"></label><p><small>카드번호나 손님 이름이 보이면 가리고 찍어 주세요. 우리 매장'+(o.payer?'과 지원금 담당자':'')+'만 볼 수 있습니다.</small></p>':'')+(o.proof_kind?button('입금 기록 지우기','proof_unnote',o.id):'')+
      '<form class="methodfix" data-id="'+esc(o.id)+'"><label>결제수단이 다르면 바로잡기<select name="method">'+methods.map(m=>'<option '+(m===o.method?'selected':'')+'>'+m+'</option>').join('')+'</select></label><button class="wide">결제수단 바꾸기</button></form></details>';
  }
  // 이용내역 한 줄: 누르면 그 거래 카드(증빙·환불)가 펼쳐진다(2026-12-31). 자동 갱신돼도 펼친 줄은 그대로 둔다.
  const openLines=new Set();
  document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.dataset&&d.dataset.line){if(d.open)openLines.add(d.dataset.line);else openLines.delete(d.dataset.line)}},true);
  function saleLine(o){
    const t=new Date(o.updated),when=(t.getMonth()+1)+'.'+t.getDate()+' '+String(t.getHours()).padStart(2,'0')+':'+String(t.getMinutes()).padStart(2,'0');
    const st=o.state==='cancelled'?'<span class="tag no">환불</span>':proven(o)?'<span class="tag">증빙</span>':'<span class="tag no">미증빙</span>';
    return '<details class="line" data-line="'+esc(o.id)+'"'+(openLines.has(o.id)?' open':'')+'><summary><span class="w">'+when+'</span><span class="m">'+esc(o.method)+'</span><span class="c">'+esc(code(o))+'</span><b>'+digits(paid(o))+'</b>'+st+'</summary>'+sale(o)+'</details>';
  }
  function pastView(past){
    if(!past.length)return '';
    const done=past.filter(o=>o.state==='done'),miss=done.filter(o=>!proven(o)),cash=miss.filter(o=>o.method==='현금'&&!o.proof_locked).slice(0,50);
    const month=new Date();month.setDate(1);month.setHours(0,0,0,0);const now=done.filter(o=>o.updated>=month.getTime());
    const list=hist==='전체'?past:hist==='증빙 없음'?miss:past.filter(o=>o.method===hist);
    return '<h2>이용내역</h2>'+card('<b>이번 달 결제수단별</b><table><tr><th>구분</th><th>건수</th><th>받은 금액</th><th>증빙</th></tr>'+methods.filter(m=>now.some(o=>o.method===m)).map(m=>{const x=now.filter(o=>o.method===m);return '<tr><td>'+m+'</td><td>'+x.length+'</td><td>'+digits(x.reduce((a,o)=>a+paid(o),0))+'</td><td>'+x.filter(proven).length+'/'+x.length+'</td></tr>'}).join('')+'</table><p><small>최근 200건 안에서 셉니다.</small></p>')+
      (cash.length>1?'<details class="batch"><summary>현금 '+cash.length+'건 한 번에 입금 기록</summary><p><small>하루 현금을 모아 통장에 넣었다면 해당 거래를 고르고 입금 내용을 한 번만 적습니다.</small></p><form class="cashbatch"><div class="checks">'+cash.map(o=>'<label><input type="checkbox" name="ids" value="'+esc(o.id)+'" data-amount="'+paid(o)+'" checked>'+day(o.updated)+' · '+code(o)+' · '+digits(paid(o))+'</label>').join('')+'</div><p class="sum">'+cashSum(cash.reduce((a,o)=>a+paid(o),0),cash.reduce((a,o)=>a+paid(o),0))+'</p><label>입금한 날짜<input name="paid_on" type="date" max="'+today()+'" value="'+today()+'" required></label><label>통장에 넣은 금액 (원)<input name="amount" type="number" inputmode="numeric" min="1" value="'+cash.reduce((a,o)=>a+paid(o),0)+'" required></label><label>메모 (선택, 계좌번호는 적지 마세요)<input name="memo" maxlength="60" placeholder="예: 신협 통장"></label><button class="primary wide">고른 거래에 입금 기록</button></form></details><p></p>':'')+
      '<div class="filters">'+['전체',...methods.filter(m=>past.some(o=>o.method===m)),'증빙 없음'].map(t=>button(t+' '+(t==='전체'?past:t==='증빙 없음'?miss:past.filter(o=>o.method===t)).length,'hist',t).replace('<button','<button aria-pressed="'+(t===hist)+'"')).join('')+'</div>'+((list.length?'<div class="lines">'+list.slice(0,more).map(saleLine).join('')+'</div>':'')||card(hist==='증빙 없음'?'증빙이 빠진 거래가 없습니다.':'해당하는 거래가 없습니다.'))+(list.length>more?button('더 보기','more','','wide'):'');
  }
  function practiceCard(has){
    return card('<h2>연습하기 <span class="tag">담당자 전용</span></h2><p>매장 승인이나 기능을 켜기 전에 혼자 시험합니다. 30,000원 주문에 3,000원을 할인받은 가상 거래가 생기고, 켜 둔 휴대폰으로 알림이 갑니다.</p><div class="row">'+['카드','현금','이체'].map(m=>button(m+' 결제 연습','practice',m,m==='카드'?'primary':'')).join('')+'</div>'+(has?'<ol class="steps"><li>아래 「수납 확인」에서 확인을 누릅니다. 카드 승인번호는 아무 숫자 4자리나 적습니다.</li><li>「이용내역」에서 증빙을 남깁니다.</li><li><a href="/cgma/my/pass/my">「내역」</a>에서 손님이 되어 취소·환불을 요청해 봅니다.</li></ol>'+button('연습 기록 모두 지우기','practice_clear'):'')+'<p><small>손님에게 보이지 않으며 적립금·지원금·정산과 관계없습니다. 실제 돈은 오가지 않습니다.</small></p>');
  }
  const cashSum=(sum,amount)=>'고른 거래 합계 <b>'+digits(sum)+'</b>'+(amount&&amount!==sum?' · 입금액과 '+digits(Math.abs(amount-sum))+' 차이가 납니다. 메모에 이유를 적어 주세요.':'');
  async function showProofs(id,edit){
    const box=$('proofs');box.innerHTML='<p>불러오는 중입니다.</p>';box.showModal();
    try{
      const v=await api('proof_files',{id});let h='<div class="row"><b>증빙 사진</b><button type="button" data-act="proof_close">닫기</button></div>';
      for(const f of v.items){const x=await api('proof_file',{id,file:f.id});h+='<img alt="증빙 사진" src="'+esc(x.image)+'">'+(edit?button('이 사진 지우기','proof_remove',id).replace('<button','<button data-file="'+esc(f.id)+'"'):'')}
      box.innerHTML=h+(v.items.length?'':'<p>올린 사진이 없습니다.</p>');
    }catch(e){box.innerHTML='<p>'+esc(e.message)+'</p><button type="button" data-act="proof_close">닫기</button>'}
  }
  async function uploadProof(id,file){
    if(busy||!file)return;msg.textContent='사진을 올리는 중…';
    try{
      const {prepareImage}=await import('/cgma/my/evidence.js'),blob=await prepareImage(file);
      const image=await new Promise((done,fail)=>{const q=new FileReader();q.onload=()=>done(String(q.result).split(',')[1]);q.onerror=()=>fail(q.error);q.readAsDataURL(blob)});
      await run('proof_photo',{id,image});
    }catch(e){msg.textContent=e.message}
  }
  // 휴대폰 알림(기기마다 켠다). 알림을 받는 서비스 워커는 ekodi.kr 에 하나뿐이다.
  const PUSH='cgpass:push',pushed=()=>{try{return localStorage.getItem(PUSH)==='1'}catch{return false}},setPushed=v=>{try{v?localStorage.setItem(PUSH,'1'):localStorage.removeItem(PUSH)}catch{}};
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),installed=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  const subscription=async()=>(await navigator.serviceWorker?.getRegistration('/notifications/'))?.pushManager.getSubscription();
  function pushCard(){
    const text=tab==='매장'?'손님이 결제하거나 취소를 요청하면 이 휴대폰으로 알려 드립니다.':'매장이 결제를 확인하거나 환불 요청에 답하면 알려 드립니다.';
    if(location.hostname!=='ekodi.kr')return card('<h2>휴대폰 알림</h2><p>'+text+'</p><a class="go" href="https://ekodi.kr/cgma/my/'+(tab==='매장'?'sales':'pass/my')+'">ekodi.kr에서 알림 켜기</a>');
    return card('<h2>휴대폰 알림 '+(pushed()?'<span class="tag">켜짐</span>':'')+'</h2><p>'+text+'</p><div class="row">'+button(pushed()?'이 휴대폰 알림 끄기':'이 휴대폰으로 알림 받기','push_toggle','',pushed()?'':'primary')+(pushed()?button('알림 시험','push_try'):'')+'</div>'+(pushed()||!ios||installed?'':'<p><small>아이폰은 Safari의 공유 버튼에서 「홈 화면에 추가」한 뒤 그 아이콘으로 열어 켜 주세요.</small></p>'),pushed()||tab!=='매장'?'':'need');
  }
  async function pushOn(ask){
    if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window))throw Error(ios?'아이폰은 Safari에서 「홈 화면에 추가」한 뒤 그 아이콘으로 열어야 알림을 켤 수 있습니다.':'이 화면에서는 알림을 켤 수 없습니다. 카카오톡 같은 앱 안에서 열렸다면 Chrome이나 삼성 인터넷으로 열어 주세요.');
    if(Notification.permission!=='granted'&&(!ask||await Notification.requestPermission()!=='granted'))throw Error('알림이 차단되어 있습니다. 브라우저의 사이트 설정에서 알림을 허용해 주세요.');
    const reg=await navigator.serviceWorker.register('/notifications/sw.js',{scope:'/notifications/'});for(let i=0;!reg.active&&i<50;i++)await new Promise(q=>setTimeout(q,100));
    const {vapid}=await api('push_key'),want=Uint8Array.from(atob(vapid.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(vapid.length/4)*4,'=')),c=>c.charCodeAt(0));
    let sub=await reg.pushManager.getSubscription();
    if(sub){const have=sub.options?.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);if(!have||have.length!==want.length||!have.every((x,i)=>x===want[i])){await sub.unsubscribe();sub=null}}
    sub||=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:want});await api('push_on',{subscription:sub.toJSON()});
  }
  async function pushToggle(test){
    if(busy)return;busy=true;msg.textContent='확인 중…';let text;
    try{
      const sub=pushed()?await subscription():null;
      if(test){await api('push_test',{endpoint:sub?.endpoint||''});text='시험 알림을 보냈습니다. 몇 초 안에 휴대폰에 떠야 합니다.'}
      else if(pushed()){if(sub)await api('push_off',{endpoint:sub.endpoint});setPushed(false);text='이 휴대폰의 청계패스 알림을 껐습니다.'}
      else{await pushOn(true);setPushed(true);text='알림을 켰습니다. 「알림 시험」을 눌러 확인해 보세요.'}
    }catch(e){text=e.message}finally{busy=false}
    if(data)render();msg.textContent=text;
  }
  // 적립금(2026-12-29): 손님 잔액, 매장 부담 비율, 상인회 설정·장부. 비율은 0.5% 단위(bp=1/100%).
  const pct=bp=>(Number(bp)/100).toLocaleString('ko-KR')+'%';
  const bpOptions=(max,v,mark,zero)=>Array.from({length:Math.floor(max/50)+1},(_,i)=>i*50).map(b=>'<option value="'+b+'" '+(b===v?'selected':'')+'>'+pct(b)+(b===mark?' (상인회 권장)':'')+(b===0&&zero?' '+zero:'')+'</option>').join('');
  function pointsCard(){
    const p=data.points;if(!p||(!p.enabled&&!p.balance))return '';
    const rows=p.history.slice(0,10).map(x=>'<tr><td>'+esc(x.name)+' <small>'+day(x.at)+({reverse:' · 환불로 되돌림',use:' · 사용',unuse:' · 사용 취소',bonus:' · 매장 추가 적립',unbonus:' · 추가 적립 되돌림'}[x.kind]||'')+'</small></td><td>'+digits(x.store_part+x.cgma_part)+'</td></tr>').join('');
    const where='<table><tr><td>모든 정회원 매장에서 <small>(상인회 적립)</small></td><td>'+digits(p.fromCgma)+'</td></tr>'+(p.storeWallets||[]).map(x=>'<tr><td>'+esc(x.name)+'에서만 <small>(매장 적립)</small></td><td>'+digits(x.amount)+'</td></tr>').join('')+'</table>';
    return card('<small>내 청계 적립금</small><strong>'+digits(p.balance)+'</strong>'+where+'<p><small>쿠폰을 쓰거나 「적립만 하기」로 결제할 때 결제액의 '+p.useCap+'%까지 함께 쓸 수 있습니다. 적립일로부터 1년 동안 쓸 수 있습니다.'+(p.expiring&&p.expiring.at-Date.now()<31*86400000?' <b>'+day(p.expiring.at)+'에 '+digits(p.expiring.amount)+'이 사라집니다.</b>':'')+'</small></p>'+
      (p.enabled?'<p><small>적립에 참여한 매장에서 수납 확인이 끝난 결제액에 매장 몫과 상인회 몫('+pct(p.cgmaBp)+')이 함께 쌓이고, 매장이 추가 적립을 정했다면 더 쌓입니다. 기본 적립은 한 달에 '+digits(p.earnCap)+'까지이며, 이번 달 '+digits(p.monthEarned)+' 적립했습니다. 현금으로 바꿀 수 없습니다.</small></p>':'<p><small>지금은 새 적립을 쉬고 있습니다.</small></p>')+(rows?'<details><summary>적립 내역</summary><table>'+rows+'</table></details>':''));
  }
  // 소식 등록 보상(2026-12-29): 코드 입력과 상인회 설정
  function newsCard(){
    const n=data.news;if(!n||(!n.enabled&&!n.mine.length))return '';
    const rows=n.mine.map(x=>'<tr><td>'+day(x.paid)+'</td><td>'+digits(x.amount)+'</td></tr>').join('');
    return card('<h2>소식 등록 보상</h2>'+(n.enabled?'<p><small>청계잇다에 등록한 일정이 보상 대상으로 공개되면 적립금 '+digits(n.amount)+'을 드립니다. 한 사람이 한 달에 '+n.person+'건까지 받습니다.</small></p><form id="newsReward"><label>보상 코드<input name="code" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="ABCDE-23456" required></label><button class="primary wide">적립금 받기</button></form>':'<p><small>지금은 새 보상을 쉬고 있습니다.</small></p>')+(rows?'<details><summary>받은 보상</summary><table>'+rows+'</table></details>':''));
  }
  function newsManageCard(){
    const n=data.news;if(!n||!data.manager)return '';
    const box=(name,label,v,max)=>'<label>'+label+'<input name="'+name+'" type="number" inputmode="numeric" max="'+max+'" value="'+v+'" '+(name==='amount'?'step="100" min="100"':'min="1"')+' required></label>';
    return '<h2>소식 등록 보상</h2>'+card('<p><small>청계잇다에 행사 7일 전까지 등록되고, 담당자가 보상 대상으로 공개한 일정에 상인회 적립금을 드립니다. 손님이 적립금을 쓴 매장에 상인회가 그 금액을 정산합니다. 임원회 의결 뒤에 켜 주세요.</small></p><form id="newsProgram"><p><label><input type="checkbox" name="enabled" value="1" '+(n.enabled?'checked':'')+'><b>보상 켜기</b></label></p>'+box('amount','건당 적립금 (원)',n.amount,10000)+box('person','1인 월 건수',n.person,30)+box('budget','월 총액 (원)',n.budget,1000000)+'<button class="primary wide">저장</button></form><p><small>받기를 기다리는 보상 '+(n.ready||0)+'건</small></p>'+((n.months||[]).length?'<table><tr><th>월</th><th>건수</th><th>금액</th></tr>'+n.months.map(x=>'<tr><td>'+esc(x.month)+'</td><td>'+x.n+'</td><td>'+digits(x.amount)+'</td></tr>').join('')+'</table>':''),n.enabled?'':'need');
  }
  function pointsStoreCard(){
    const p=data.points,st=p&&p.stores.find(x=>x.id===own);if(!p||!st)return '';
    const joined=Number(st.bp)>0,extra=Number(st.extra)||0;
    return card('<h2>손님 적립 참여</h2>'+
      '<p><b>① 기본 적립</b> <small>— 비율은 상인회가 정합니다</small></p><p><small>참여하면 수납 확인한 결제액의 <b>우리 매장 '+pct(p.storeDefaultBp)+' + 상인회 '+pct(p.cgmaBp)+'</b>가 손님에게 함께 적립됩니다. 참여하지 않으면 상인회 적립도 없습니다.'+(p.enabled?'':' 상인회가 적립을 켜면 시작됩니다.')+'</small></p>'+
      '<form id="pointsJoin"><input type="hidden" name="join" value="'+(joined?'0':'1')+'"><button class="'+(joined?'':'primary ')+'wide">'+(joined?'기본 적립 참여 그만두기':'기본 적립 참여하기')+'</button></form><small>'+(joined?'지금 참여 중':'아직 참여하지 않았습니다.')+'</small>'+
      '<p><b>② 추가 적립</b> <small>— 우리 매장만 부담, 선택</small></p><p><small>단골에게 더 드리고 싶을 때 비율을 더 얹습니다. 추가 적립금은 우리 매장에서만 쓰입니다.</small></p>'+
      '<form id="pointsExtra"><label>추가 적립 비율<select name="bp">'+bpOptions(1000,extra,-1,'(추가 없음)')+'</select></label><button class="primary wide">추가 비율 저장</button></form>'+
      '<small>지금까지 우리 매장 부담 적립 '+digits(st.given||0)+'</small>'+
      '<p><small>이번 달 우리 매장에서 쓰인 적립금 '+digits(st.month_used||0)+' / 한도 '+digits(p.storeUseCap)+'</small></p>'+(st.cgma_used?'<p><small>손님이 우리 매장에서 쓴 상인회 적립금 누계 <b>'+digits(st.cgma_used)+'</b> — 상인회가 정산해 드립니다.</small></p>':''));
  }
  // 2026-12-31: 가게가 정한 비율이 찍힌 계산대 QR 안내문(손님용) + 직원용 간편 매뉴얼. A4 두 쪽으로 인쇄.
  function counterSheet(me){
    const p=data.points,st=p&&p.stores.find(x=>x.id===me.id),on=p&&p.enabled;
    const joined=st&&Number(st.bp)>0,extra=st?Number(st.extra)||0:0,base=joined?p.storeDefaultBp+p.cgmaBp:0,total=base+extra;
    const head=on&&total?'결제 금액의 <b>'+pct(total)+'</b> 적립':'카메라로 찍고 할인받으세요';
    const parts=on&&total?[joined?'우리 가게 '+pct(p.storeDefaultBp):'',joined?'청계면상인회 '+pct(p.cgmaBp):'',extra?'우리 가게 추가 '+pct(extra):''].filter(Boolean).join(' + '):'';
    const guest='<div class="page guest"><p class="kicker">청계패스 · 청계면상인회</p><h2>'+esc(me.name)+'</h2><p class="big">'+head+'</p>'+(parts?'<p class="parts">'+parts+'</p>':'')+'<div id="qr"></div>'+
      '<ol class="steps"><li>휴대폰 카메라로 QR을 찍어요</li><li>쿠폰을 고르거나 「쿠폰 없이 적립만 하기」에 금액을 넣어요</li><li>나온 화면을 직원에게 보여 주고 평소처럼 결제해요</li><li>직원이 확인하면 적립금이 바로 쌓여요</li></ol>'+
      (on?'<p class="fine">적립금은 1년 동안 결제액의 '+p.useCap+'%까지 쓸 수 있어요. 상인회 적립금은 모든 정회원 가게에서, 가게 적립금은 이 가게에서 써요. 현금으로 바꿀 수 없어요.</p>':'')+'</div>';
    const staff='<div class="page staff"><p class="kicker">'+esc(me.name)+' · 직원용 간편 매뉴얼</p><h2>청계패스 수납 확인</h2>'+
      '<ol class="steps"><li>손님 휴대폰 화면의 <b>확인번호 4자리</b>와 <b>낼 금액</b>을 봅니다.</li><li>평소처럼 결제를 받습니다(카드·현금·계좌이체·지역상품권).</li><li>청계패스 「매장」 화면에서 같은 번호를 찾아 <b>「수납 확인」</b>을 누릅니다.</li><li><b>카드 결제</b>는 단말기 영수증의 <b>승인번호 끝 4자리</b>를 적습니다.</li><li>금액이 다르면 「금액이 달라요」를 누르고 손님과 다시 확인합니다.</li></ol>'+
      '<table><tr><td>적립 비율</td><td>'+(on&&total?parts+' = <b>'+pct(total)+'</b>':on?'참여하지 않음':'상인회가 적립을 켜면 시작')+'</td></tr><tr><td>적립금 사용</td><td>손님 화면에 「적립금」이 빠진 금액만 받습니다'+(on?' · 이 가게 월 사용 한도 '+digits(p.storeUseCap):'')+'</td></tr><tr><td>환불</td><td>먼저 돈을 돌려준 뒤 「매장」 화면에서 「전액 환불했음 기록」 또는 「일부 환불」을 누릅니다. 적립금은 자동으로 정리됩니다</td></tr>'+(on&&data.numbers.enabled?'<tr><td>번호 적립</td><td>로그인이 어려운 손님은 결제 뒤 「번호로 적립하기」에 휴대폰번호를 넣습니다. 동의를 먼저 받습니다</td></tr>':'')+'<tr><td>정산</td><td>손님이 쓴 상인회 적립금은 상인회가 가게에 정산합니다</td></tr><tr><td>문의</td><td>청계면상인회 · 010-3501-8542</td></tr></table>'+
      '<p class="fine">비율을 바꾸면 이 안내문을 다시 인쇄해 주세요. 인쇄일 '+new Date().toLocaleDateString('ko-KR')+'</p></div>';
    return '<details class="qrbox"><summary>계산대 QR · 안내문 인쇄</summary><p><small>위 「손님 적립 참여」에서 정한 비율이 안내문에 그대로 찍힙니다. A4 두 쪽(손님용 안내문, 직원용 매뉴얼)으로 인쇄됩니다.</small></p><div class="print">'+guest+staff+'</div><div class="row">'+button('인쇄','print','','primary')+'<a id="link">손님 화면 보기</a></div></details>';
  }
  // 번호 적립(2026-12-31): 상인회가 켤 때만 손님·매장 화면에 나온다.
  const phoneBox=label=>'<label>'+label+'<input name="phone" type="tel" inputmode="tel" maxlength="13" autocomplete="off" placeholder="010-0000-0000" required></label>';
  function numberCard(){
    const n=data.numbers;if(!n||(!n.open&&!n.link))return '';
    if(n.claim)return card('<h2>휴대폰번호 연결</h2><small>매장 직원에게 이 번호를 보여 주세요</small><strong class="code">'+esc(n.claim.code)+'</strong><p>직원이 손님 휴대폰으로 전화를 걸어 본인 번호인지 확인합니다. 받지 않으셔도 됩니다.</p><p><small>'+time(n.claim.until)+'까지 쓸 수 있습니다.</small></p>'+button('새로고침','refresh'),'need');
    if(n.link)return card('<h2>휴대폰번호 연결</h2><p>끝자리 <b>'+esc(n.link.last4)+'</b> 번호가 연결되어 있습니다. 매장에서 번호만 말해도 이 계정에 쌓입니다.</p>'+button('번호 연결 끊기','number_unlink'));
    return card('<h2>휴대폰번호 연결</h2><p>매장에서 번호로 맡긴 적립금을 이 계정으로 옮깁니다. 매장에서 한 번만 확인하면 됩니다.</p><details><summary>내 번호 연결하기</summary><form id="numberClaim">'+phoneBox('내 휴대폰번호')+'<label class="agree"><input type="checkbox" required> 적립금을 찾기 위한 휴대폰번호 이용에 동의합니다. 번호는 알아볼 수 없게 바꿔 보관하고 끝 4자리만 남기며, 연결을 끊으면 지웁니다.</label><button class="primary wide">확인번호 받기</button></form></details>');
  }
  function numberStoreCard(){
    const n=data.numbers,p=data.points,st=p&&p.stores.find(x=>x.id===own);if(!n||(!n.enabled&&!n.open)||!st)return '';
    const ready=p.enabled&&(Number(st.bp)>0||Number(st.extra)>0);
    const give=!n.enabled?'':!ready?'<p><small>'+(p.enabled?'위 「손님 적립 참여」에서 참여하면 쓸 수 있습니다.':'상인회가 적립을 켜면 쓸 수 있습니다.')+'</small></p>':'<details><summary>적립 입력하기</summary><form id="numberGive">'+phoneBox('손님 휴대폰번호')+'<label>받은 금액 (원)<input name="gross" type="number" inputmode="numeric" min="1000" max="'+n.max+'" required></label><label>결제 방법<select name="method"><option>카드</option><option>현금</option><option>이체</option><option>지역상품권</option></select></label><label data-card>카드 승인번호 끝 4자리<input name="approval" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required></label><label class="agree"><input type="checkbox" name="agree" value="1" required> 손님께 「적립금을 보관하려고 휴대폰번호를 1년 동안 쓰며, 원하지 않으면 적립하지 않으셔도 됩니다」라고 알리고 동의를 받았습니다. 만 14세 이상입니다.</label><button class="primary wide">번호로 적립하기</button></form></details><p><small>결제를 받은 뒤에 적립합니다. 같은 번호는 하루 '+n.daily+'번, 한 번에 '+digits(n.max)+'까지입니다.</small></p>';
    return card('<h2>번호로 적립하기</h2><p>로그인이 어려운 손님은 휴대폰번호만 말하면 됩니다.</p>'+give+'<details><summary>손님 번호 확인해 주기</summary><p><small>손님이 적립금을 쓰려고 확인번호를 보여 주면, 손님 번호로 전화를 걸어 앞에 있는 휴대폰이 울리는지 봅니다.</small></p><form id="numberConfirm"><label>손님 화면의 확인번호 6자리<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" required></label>'+phoneBox('손님 휴대폰번호')+'<label class="agree"><input type="checkbox" required> 전화를 걸었고, 앞에 있는 손님 휴대폰이 울렸습니다.</label><button class="primary wide">본인 번호 확인</button></form></details>');
  }
  function numberManageCard(){
    const n=data.numbers;if(!n||!data.manager)return '';const s=n.stats||{};
    return '<h2>번호 적립</h2>'+card('<p><span class="tag'+(n.enabled?'':' no')+'">'+(n.enabled?'켜짐':'꺼짐')+'</span></p><p>로그인이 어려운 손님이 휴대폰번호만 말해도 적립됩니다. 쓸 때는 손님이 로그인하고 매장에서 번호를 한 번 확인합니다.</p>'+(n.enabled&&!data.points.enabled?'<p><b>위 「적립 켜기」가 꺼져 있어 아직 적립되지 않습니다.</b></p>':'')+'<form id="numberProgram"><input type="hidden" name="enabled" value="'+(n.enabled?'0':'1')+'"><button class="'+(n.enabled?'':'primary ')+'wide">'+(n.enabled?'번호 적립 끄기':'번호 적립 켜기')+'</button></form><p><small>찾아가지 않은 번호 '+(s.people||0)+'개 · '+digits(s.amount||0)+' · 연결된 손님 '+(s.linked||0)+'명<br>번호 원문은 저장하지 않으며, 찾아가지 않은 기록은 1년 뒤 정리됩니다. 켜고 끄는 것은 언제든 바꿀 수 있고, 꺼도 이미 맡긴 적립금은 손님이 찾을 수 있습니다.</small></p><details><summary>손님 요청으로 번호 지우기</summary><form id="numberForget">'+phoneBox('지울 휴대폰번호')+'<button class="wide">번호와 맡긴 적립금 지우기</button></form></details>',n.enabled?'':'need');
  }
  function pointsManageCard(){
    const p=data.points;if(!p||!data.manager)return '';
    const led=(p.ledger||[]).map(x=>'<tr><td>'+esc(x.month)+' '+esc(x.name)+' <small>'+x.n+'건</small></td><td>'+digits(x.store_part)+'</td><td>'+digits(x.cgma_part)+'</td><td><b>'+digits(x.cgma_used||0)+'</b></td></tr>').join('');
    const num=(n,l,v)=>'<label>'+l+'<input name="'+n+'" type="number" inputmode="numeric" min="0" step="1000" value="'+v+'" required></label>';
    return '<h2>청계 적립금</h2>'+card('<p><small>기본 적립 비율(매장 몫 + 상인회 몫, 합계 최대 '+pct(p.totalBp)+')은 여기서만 정합니다. 매장은 참여 여부만 고르고, 참여하지 않은 매장 거래에는 상인회도 적립하지 않습니다. 매장은 따로 추가 적립 비율(매장 단독 부담, 최대 10%)을 더 줄 수 있고, 손님 월 적립 상한은 기본 적립에만 적용됩니다. 상인회 적립금은 모든 정회원 매장에서, 매장 적립금은 적립해 준 매장에서만 쓰입니다(1년, 결제액의 '+p.useCap+'%까지). 청계패스는 돈을 맡지 않으며, 손님이 상인회 적립금을 쓴 매장에 상인회가 그 금액을 정산합니다. 카드 결제는 매장이 승인번호 끝 4자리를 적어야 완료됩니다.</small></p><form id="pointsProgram"><p><label><input type="checkbox" name="enabled" value="1" '+(p.enabled?'checked':'')+'><b>적립 켜기</b></label></p><label>상인회 부담 비율<select name="cgma_bp">'+bpOptions(p.totalBp,p.cgmaBp)+'</select></label><label>매장 기본 비율 <small>(참여 매장 모두 같음)</small><select name="store_default_bp">'+bpOptions(p.totalBp,p.storeDefaultBp)+'</select></label>'+num('earn_month_cap','한 손님 월 적립 상한 (원)',p.earnCap)+num('use_store_month_cap','한 가게 월 적립금 사용 한도 (원, 모든 손님 합계)',p.storeUseCap)+'<button class="primary wide">저장</button></form>',p.enabled?'':'need')+
      (led?'<details><summary>매장별·월별 적립 장부</summary><table><tr><th>월 · 매장</th><th>매장 적립</th><th>상인회 적립</th><th>상인회 적립 사용 (매장에 정산)</th></tr>'+led+'</table></details>':'');
  }
  // 쿠폰 없이 적립만 하기(계산대 QR로 들어온 매장)
  function stampForm(store){
    const o={store,discount:0},u=usable(o);
    return card('<h2>쿠폰 없이 적립만 하기</h2><p><small>쿠폰이 없어도 이 매장에서 낸 금액에 적립금이 쌓입니다.</small></p><form id="stamp"><label>결제할 금액 (원)<input name="gross" id="sgross" type="number" inputmode="numeric" min="1000" max="10000000" required></label><label>결제 방법<select name="method"><option>카드</option><option>현금</option><option>이체</option><option>지역상품권</option></select></label>'+(u?'<label>적립금 사용 <small>(쓸 수 있는 적립금 '+digits(u)+' · 결제액의 '+data.points.useCap+'%까지, 100원 단위)</small><input name="points" id="spoints" type="number" inputmode="numeric" min="0" step="100" value="0"></label>':'')+'<strong id="snet"></strong><button class="primary wide">적립 화면 만들기</button></form>');
  }
  function opts(rows,current){return rows.map(s=>'<option value="'+esc(s.id)+'" '+(current===s.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')}
  function loginTarget(){
    const u=new URL('/cgma/my/',location.origin);
    u.searchParams.set('passView',tab==='매장'?'sales':tab==='내역'?'history':tab==='예산 참여'?'sponsor':'offers');
    if(/^[a-f0-9-]{36}$/i.test(shop))u.searchParams.set('store',shop);
    return '/auth/?site=cgma&amp;direct=1&amp;return_to='+encodeURIComponent(u.href);
  }
  const shopSelect=shops=>shops.length>1||shop?'<select aria-label="사용 매장" id="shop"><option value="">전체 매장</option>'+opts(shops,shop)+'</select>':'';
  const offerText=o=>'<div>'+tag(o)+(o.audience?'<span class="tag">'+esc(o.audience)+'</span> ':'')+'<small>'+esc(o.name)+' · '+day(o.expires)+'까지</small><strong>'+digits(o.discount)+' 할인</strong><small>'+esc(o.title)+' · '+digits(o.minimum)+' 이상</small></div>';
  const usable=o=>{const p=data.points;return p&&p.wallet?(p.wallet.stores[o.store]||0)+p.wallet.cgma:0};
  function usePoints(o){
    const u=usable(o);if(!u)return '';
    return '<label>적립금 사용 <small>(이 매장에서 쓸 수 있는 적립금 '+digits(u)+' · 결제액의 '+data.points.useCap+'%까지, 100원 단위)</small><input name="points" id="points" type="number" inputmode="numeric" min="0" step="100" value="0"></label><div class="row">'+button('최대로 쓰기','maxpoints')+'</div><p></p>';
  }
  function useForm(o){
    return '<form id="reserve"><label>주문금액 (원)<input name="gross" id="gross" type="number" inputmode="numeric" min="'+o.minimum+'" max="10000000" value="'+o.minimum+'" required></label><div class="row">'+[1000,5000,10000].map(n=>button('+'+n.toLocaleString('ko-KR'),'add',n)).join('')+'</div><p></p><label>결제 방법<select name="method"><option>카드</option><option>현금</option><option>이체</option><option>지역상품권</option></select></label>'+usePoints(o)+'<strong id="net">결제할 금액 '+digits(o.minimum-o.discount)+'</strong><p><small>'+rule+'</small></p><button class="primary wide">쿠폰 쓰기</button></form>';
  }
  function publishForm(){
    return '<div class="row">'+presets.map(([m,d])=>button((m/10000)+'만원 이상 '+(d/1000)+'천원','preset',m+'-'+d)).join('')+'</div><p></p><form id="publish"><label>쿠폰 이름<input name="title" maxlength="35" value="청계패스 할인" required></label>'+
      [['minimum','최소 주문액 (원)',20000],['discount','할인액 (원, 100원 단위)',2000],['stock','발행 매수',20],['days','유효 일수',30]].map(([n,l,v])=>'<label>'+l+'<input type="number" inputmode="numeric" '+(n==='discount'?'min="100" step="100"':'min="1"')+' name="'+n+'" value="'+v+'" required></label>').join('')+'<p id="burden">매장 부담 최대 '+digits(40000)+'</p><button class="primary wide">쿠폰 발행</button></form>';
  }
  // 매장 연결: 등록된 상가목록에서 고르고, 없으면 추가등록을 함께 신청한다.
  let shopsAll=null,loadingShops=false;
  async function loadShops(){
    if((shopsAll&&!shopsAll.failed)||loadingShops)return;loadingShops=true;
    try{shopsAll=await api('directory')}catch{shopsAll={items:[],failed:true}}
    loadingShops=false;const box=$('connect');if(box)box.innerHTML=connectBody();
  }
  const consent='<label class="agree"><input type="checkbox" required> 본인 사업장이며 매장명과 쿠폰 공개에 동의합니다.</label>';
  function connectForm(){return '<div id="connect">'+(shopsAll?connectBody():'<p>상가목록을 불러오는 중입니다.</p>')+'</div>'}
  function connectBody(){
    const used=new Set(data.stores.map(x=>x.name)),items=shopsAll.items.filter(x=>!used.has(x.name));
    return (items.length?'<form id="apply"><label>내 매장 찾기<input id="shopFind" type="search" autocomplete="off" placeholder="상호 또는 주소"></label><div class="shops" role="radiogroup" aria-label="등록된 상가목록">'+items.map(x=>'<label data-find="'+esc((x.name+' '+x.address+' '+x.kind).replace(/\s+/g,'').toLowerCase())+'"><input type="radio" name="name" required value="'+esc(x.name)+'"><span><b>'+esc(x.name)+'</b>'+(x.mine?' <span class="tag">내 가게</span>':'')+'<br><small>'+esc([x.kind,x.address].filter(Boolean).join(' · ')||(x.mine?'내 계정에 연결된 가게':'주소 확인 중'))+'</small></span></label>').join('')+'</div><p id="shopNone" hidden>찾는 매장이 목록에 없습니다. 아래에서 추가등록을 신청해 주세요.</p>'+consent+'<button class="primary wide">고른 매장 연결 신청</button></form>':'<p>'+(shopsAll.failed?'상가목록을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.':'고를 수 있는 매장이 없습니다.')+'</p>')+
      '<p></p>'+button('목록에 없어요 · 추가등록 신청','shop_new','','wide')+
      '<form id="applyNew" hidden><p></p><h3>추가등록 신청</h3><p><small>상인회가 확인하면 상가목록에 등록되고 청계패스를 쓸 수 있습니다.</small></p>'+
      [['name','매장 이름','maxlength="35" required'],['biz','사업자등록번호','inputmode="numeric" maxlength="12" placeholder="000-00-00000" required'],['address','매장 주소','maxlength="80" placeholder="청계면 승달산길 00" required'],['kind','업종','maxlength="30" placeholder="예: 음식점"'],['phone','매장 전화','type="tel" maxlength="14" required'],['boss','대표자 이름','maxlength="30" autocomplete="name" required'],['bossPhone','대표자 연락처','type="tel" maxlength="14" autocomplete="tel" required']].map(([n,l,a])=>'<label>'+l+'<input name="'+n+'" '+a+'></label>').join('')+
      consent+'<label class="agree"><input type="checkbox" required> 등록 확인을 위한 개인정보(사업자번호·이름·연락처) 수집·이용에 동의합니다.</label><button class="primary wide">추가등록하고 연결 신청</button></form>';
  }
  function findShop(q){let n=0;q=q.replace(/\s+/g,'').toLowerCase();for(const l of document.querySelectorAll('.shops label')){const on=l.dataset.find.includes(q);l.hidden=!on;if(on)n++;else l.querySelector('input').checked=false}$('shopNone').hidden=n>0}
  let ssub='';
  function storeView(){
    const {stores,sales,coupons}=data,usable=stores.filter(s=>s.state!=='pending');
    if(!usable.some(s=>s.id===own))own=(usable.find(s=>s.state==='active')||usable[0])?.id||'';
    const me=stores.find(s=>s.id===own),live=me?.state==='active',mine=sales.filter(o=>o.store===own),wait=mine.filter(o=>waiting.includes(o.state)&&o.ask!=='open'),cp=coupons.filter(o=>o.store===own),now=Date.now();
    const running=cp.filter(o=>o.active&&o.expires>now),ended=cp.filter(o=>!(o.active&&o.expires>now));
    let out='',recv='',setup='',hist='',conn='';
    if(!data.member)return out+card('<p>상인회 회원 매장이 쿠폰을 낼 수 있습니다.</p><a class="go" href="/cgma/my/join">정회원 가입 신청</a>');
    if(!['paused','practice'].includes(me?.state)&&!running.length)out+=card('<h2>시작하기</h2><ol class="steps"><li class="'+(stores.length?'done':'')+'">내 매장 연결'+(stores.length?' ✓':'')+'</li><li class="'+(usable.length?'done':'')+'">상인회 확인'+(usable.length?' ✓':stores.length?' · 기다리는 중':'')+'</li><li>쿠폰 고르기</li><li>QR을 계산대에 두기</li></ol>');
    out+=pushCard();
    const practice=me?.state==='practice';
    if(data.member&&data.opinion.open)out+=card('<h2>오픈 전 의견을 들려주세요</h2><p>청계패스를 열기 전에 상인 여러분의 생각을 먼저 듣습니다. 1분이면 됩니다.</p><a class="go" href="'+OPINION+'">의견 보내기</a>');
    if(data.manager)out+=practiceCard(stores.some(s=>s.state==='practice'));
    if(own){
      if(usable.length>1)out+='<select id="own" aria-label="사업장">'+opts(usable,own)+'</select>';
      if(practice)out+='<p><span class="tag no">연습 중</span> <small>아래는 연습 매장입니다. 실제 매출과 정산에 들어가지 않습니다.</small></p>';
      else if(!live)out+=card('이용이 중지된 매장입니다. 남은 거래는 처리할 수 있고, 다시 시작하려면 상인회에 문의해 주세요.');
      const start=new Date();start.setHours(0,0,0,0);const doneToday=mine.filter(o=>o.state==='done'&&o.updated>=start.getTime());
      const asks=mine.filter(o=>o.ask==='open');
      if(asks.length)recv+='<h2>취소·환불 확인 '+asks.length+'건</h2>'+asks.map(sale).join('');
      recv+='<h2>수납 확인 '+(wait.length?wait.length+'건':'')+'</h2>'+(wait.map(sale).join('')||card('기다리는 손님이 없습니다. 이 화면을 열어 두면 자동으로 갱신됩니다.'))+
        card('<small>오늘 완료 '+doneToday.length+'건</small><strong>'+digits(doneToday.reduce((a,o)=>a+paid(o)+(o.points||0),0))+'</strong><small>할인해 드린 금액 '+digits(doneToday.reduce((a,o)=>a+(o.withdrawn?0:o.discount),0))+'</small>');
      setup+=pointsStoreCard()+(live?numberStoreCard():'');
      {
      const open=live?data.programs.filter(f=>!cp.some(o=>o.fund===f.id&&o.active)):[];
      if(open.length)setup+='<h2>참여할 수 있는 지원 쿠폰</h2>'+open.map(f=>card('<span class="tag">'+who[f.kind]+' · '+esc(f.payer)+'</span><h3>'+esc(f.title)+'</h3><p>'+digits(f.minimum)+' 이상 <b>'+digits(f.discount)+' 할인</b><br>지원금 '+digits(f.support)+(f.discount>f.support?' · 매장 부담 '+digits(f.discount-f.support):' · 매장 부담 없음')+'<br><small>매장당 '+f.stock+'매 · 1인 '+f.per_person+'회 · '+day(f.ends)+'까지</small></p>'+button('참여하기','join',f.id,'primary wide'))).join('');
      const due=data.owed.filter(o=>o.store===own),bills=data.settlements.filter(t=>t.store===own);
      if(due.length||bills.length)setup+='<h2>받을 지원금</h2>'+(due.length?card(due.map(o=>'<div class="offer"><div>'+esc(o.payer)+'<br><small>'+esc(o.title)+' · '+o.count+'건 · 정산서 만들기 전'+(o.unproven?' · <b>증빙 없는 '+o.unproven+'건은 정산되지 않습니다</b>':'')+'</small></div><b>'+digits(o.amount)+'</b></div>').join('')):'')+bills.map(t=>bill(t,false)).join('');
    }
      if(live){
        setup+=counterSheet(me);
        setup+='<details'+(running.length?'':' open')+'><summary>쿠폰 발행</summary>'+publishForm()+'</details>';
      }
      if(cp.length)setup+='<details><summary>내 쿠폰 '+running.length+'개 진행 중</summary>'+running.map(o=>'<div class="offer"><div>'+esc(o.title)+'<br><small>'+digits(o.minimum)+' 이상 '+digits(o.discount)+' · '+o.taken+'/'+o.stock+'매 · '+day(o.expires)+'까지</small></div>'+button('그만하기','stop',o.id)+'</div><p></p>').join('')+
        (live?ended.filter(o=>!o.fund).map(o=>'<div class="offer"><div>'+esc(o.title)+'<br><small>종료 · '+digits(o.minimum)+' 이상 '+digits(o.discount)+'</small></div>'+button('다시 발행','again',o.id)+'</div><p></p>').join(''):'')+'</details>';
      const past=mine.filter(o=>['done','cancelled'].includes(o.state)&&o.ask!=='open');
      hist=pastView(past);
    }
    conn='<h2>매장 연결</h2>'+card(stores.map(s=>'<p>'+esc(s.name)+' · '+({pending:'상인회 확인 중',active:'이용 중',paused:'중지됨',practice:'연습용'})[s.state]+'</p>').join('')+connectForm());
    // 2026-12-31 회장 요청: 수납 확인 · 이용내역 · 매장 연결을 탭으로, 누른 탭만 보인다(쿠폰·적립 설정은 따로 한 탭).
    const tabs=[own&&['수납 확인',recv,(mine.filter(o=>o.ask==='open').length+wait.length)],own&&hist&&['이용내역',hist,0],own&&setup&&['쿠폰·적립',setup,0],['매장 연결',conn,0]].filter(Boolean);
    if(!tabs.some(t=>t[0]===ssub))ssub=tabs[0][0];
    const cur=tabs.find(t=>t[0]===ssub);
    return out+'<div class="subtabs" role="tablist">'+tabs.map(([n,,c])=>'<button type="button" role="tab" data-act="ssub" data-id="'+esc(n)+'" aria-selected="'+(n===ssub)+'" class="'+(n===ssub?'on':'')+'">'+esc(n)+(c?' <span class="badge">'+c+'</span>':'')+'</button>').join('')+'</div><section role="tabpanel">'+cur[1]+'</section>';
  }
  // 정산서 한 장. 금액이 0보다 작으면 이미 지급한 뒤 환불된 거래를 돌려받는 정산이다.
  function bill(t,manage){
    const back=t.amount<0,at=' data-amount="'+t.amount+'"';
    const act=(label,a,style='')=>button(label,a,t.id,style).replace('<button','<button'+at);
    let b='<div class="offer"><div><small>'+esc(t.payer)+' · '+esc(t.title)+'</small><h3>'+esc(t.name)+'</h3><small>'+day(t.until)+'까지 '+t.count+'건 · '+settled[t.state]+(t.memo?' · '+esc(t.memo):'')+'</small></div><strong>'+digits(t.amount)+'</strong></div>'+(back?'<p><small>지급한 뒤 환불된 거래입니다. 매장이 돌려줄 금액입니다.</small></p>':'')+(t.asks?'<p><b>손님이 취소를 요청한 거래 '+t.asks+'건이 있습니다.</b> <small>매장 확인이 끝난 뒤 지급하세요.</small></p>':'')+(t.pays?'<p><small>결제 증빙 '+t.proofs+'/'+t.pays+'건'+(t.proofs<t.pays?(manage?' · 증빙이 모두 있어야 지급을 기록할 수 있습니다.':' · 「이용내역」에서 빠진 증빙을 남겨 주세요.'):'')+'</small></p>':'')+'<div class="row">';
    if(manage){
      if(['open','confirmed'].includes(t.state))b+=t.mine?'<small>본인 매장은 다른 담당자가 지급을 확인합니다.</small>':act(back?'돌려받음 기록':'지급했음 기록','pay','primary');
      if(data.manager&&['open','confirmed','dispute'].includes(t.state))b+=act('정산서 취소','void');
      if(data.manager&&t.state==='paid'&&!t.mine)b+=act('지급 기록 취소','unpay');
    }else{
      if(t.state==='open')b+=act('금액 맞아요','agree','primary');
      if(['open','confirmed'].includes(t.state))b+=act('금액이 달라요','dispute');
      if(t.state==='paid')b+=act(back?'확인했습니다':'받았습니다','received','primary');
    }
    return card(b+act('내역','bill')+'</div>');
  }
  // 조건을 정하는 사람: 기관이 지정된 사업은 그 담당자만, 상인회 부담 사업은 상인회 담당자.
  const decides=x=>x.officer?Boolean(x.officer_me):data.manager;
  function termsForm(x){
    const proofs=x.pay_proof?x.pay_proof.split(' · '):[proofList[0]],etc=proofs.filter(p=>!proofList.includes(p)).join(' · '),other=x.pay_when&&!whenList.includes(x.pay_when);
    return '<form class="terms" data-id="'+esc(x.id)+'"><label>지급시기<select name="when">'+whenList.map(w=>'<option '+(w===x.pay_when?'selected':'')+'>'+w+'</option>').join('')+'<option value="etc" '+(other?'selected':'')+'>직접 적기</option></select></label><input name="when_etc" maxlength="60" placeholder="직접 적기를 고른 경우 지급시기" value="'+(other?esc(x.pay_when):'')+'"><p>증빙방식</p>'+proofList.map((p,i)=>'<label><input type="checkbox" name="proof" value="'+p+'" '+(proofs.includes(p)?'checked':'')+'>'+p+'</label>').join('<br>')+'<p></p><input name="proof_etc" maxlength="60" placeholder="그 밖의 증빙 (선택)" value="'+esc(etc)+'"><button class="primary wide">지급시기와 증빙방식 확정</button></form>';
  }
  function fundCard(x){
    const before=['draft','agreed'].includes(x.state),mine=decides(x),need=!x.pay_when||x.state==='draft';
    let b='<span class="tag">'+who[x.kind]+' · '+esc(x.payer)+'</span> <small>'+(x.state==='active'&&x.ends<Date.now()?'기간 끝남':phase[x.state])+'</small><h3>'+esc(x.title)+'</h3><small>'+digits(x.minimum)+' 이상 '+digits(x.discount)+' 할인 · 지원 '+digits(x.support)+' · 예산 '+digits(x.budget)+'<br>대상 '+(x.audience?esc(x.audience):'누구나')+' · '+(before?'시작 후 '+x.days+'일':day(x.ends)+'까지 · 참여 매장 '+x.stores+'곳')+'<br>근거: '+esc(x.basis)+(data.manager&&x.officer?'<br>기관 담당자: '+esc(x.officer):'')+'</small><p></p>'+(x.kind==='agency'?'<div class="row">'+button('제안서','proposal',x.id)+button('협약서','agreement',x.id)+'</div>':'');
    if(x.note)b+='<p><b>기관 요청:</b> '+esc(x.note)+'</p>';
    if(x.pay_when)b+='<p><small>지급시기</small><br>'+esc(x.pay_when)+'<br><small>증빙방식</small><br>'+esc(x.pay_proof)+'</p>';
    if(x.state!=='closed'||!x.pay_when){
      if(mine&&(before||!x.pay_when))b+=(need?'<p><b>'+(x.kind==='agency'?'제안서와 협약서를 확인한 뒤 ':'')+'지급시기와 증빙방식을 먼저 정해 주세요.</b></p>'+termsForm(x):'<details><summary>지급시기·증빙방식 바꾸기</summary>'+termsForm(x)+'</details>')+(x.officer_me&&before?button('내용 수정 요청','fund_note',x.id):'');
      else if(before&&need)b+='<p>기관 담당자가 지급시기와 증빙방식을 정하면 시작할 수 있습니다.</p>';
    }
    if(before){
      if(data.manager)b+='<div class="row">'+(x.state==='agreed'?button('사업 시작','fund_start',x.id,'primary'):'')+(x.officer?button('담당자 안내 문구 복사','invite',x.id):'')+button('고치기','fund_edit',x.id)+button('등록 취소','fund_drop',x.id)+'</div>';
      else if(x.state==='agreed')b+='<p>조건이 확정됐습니다. 상인회가 시작하면 이 화면에서 진행 상황을 볼 수 있습니다.</p>';
    }else{
      b+='<div class="bar"><i style="width:'+Math.min(100,Math.round(x.used/x.budget*100))+'%"></i></div><table><tr><th>예산</th><th>사용·예약</th><th>정산 전</th><th>지급함</th></tr><tr><td>'+digits(x.budget)+'</td><td>'+digits(x.used)+'</td><td>'+digits(x.waiting)+'</td><td>'+digits(x.paid)+'</td></tr></table><p></p><div class="row">'+(data.manager&&x.pay_when&&(x.waiting>0||x.paid>0)?button('정산서 만들기','settle',x.id,x.waiting>0?'primary':''):'')+button('정산 자료','report',x.id)+(data.manager?(x.state==='active'?button('신규 사용 종료','fund_close',x.id):button('다시 열기','fund_reopen',x.id)):'')+'</div>';
    }
    if(x.audience&&['agreed','active'].includes(x.state))b+='<p></p><div class="row">'+button('대상 확인 코드 만들기','codes',x.id)+'<small>'+x.codes+'개 중 '+x.codes_used+'개 사용</small></div>';
    return card(b,mine&&need&&x.state!=='closed'?'need':'');
  }
  function fundForm(x){
    const v=x||{kind:'agency',payer:'',title:'',basis:'',minimum:20000,discount:5000,support:5000,budget:500000,stock:20,per_person:1,days:30,officer:'',audience:'',domains:''};
    const input=(n,l,x='')=>'<label>'+l+'<input name="'+n+'" type="number" inputmode="numeric" '+(n==='discount'||n==='support'?'min="100" step="100"':'min="1"')+' value="'+v[n]+'" required '+x+'></label>',text=(n,l,p,m,q='required')=>'<label>'+l+'<input name="'+n+'" maxlength="'+m+'" placeholder="'+p+'" value="'+esc(v[n]||'')+'" '+q+'></label>';
    return '<form id="fund"><label>부담 주체<select name="kind"><option value="agency" '+(v.kind==='agency'?'selected':'')+'>기관</option><option value="cgma" '+(v.kind==='cgma'?'selected':'')+'>상인회</option></select></label>'+text('payer','기관·단체 이름','예: 국립목포대학교',35)+'<div id="officer" '+(v.kind==='cgma'?'hidden':'')+'>'+text('officer','기관 담당자 로그인 이메일','담당자가 로그인할 때 쓰는 주소',120,v.kind==='cgma'?'':'required')+'</div>'+text('title','사업 이름 (손님에게 보임)','예: 개강맞이 할인',35)+text('basis','근거 (의결일 또는 협의 내용)','예: 임원회의 의결일과 안건명',120)+text('audience','지원 대상 (비우면 누구나)','예: 목포대 학생',35,'')+text('domains','학교·기관 이메일 자동 확인 (선택)','@ 뒤쪽 주소, 여러 개는 쉼표',120,'')+'<p><small>이 주소로 로그인한 사람은 코드 없이 바로 씁니다. 졸업생이나 직원도 같은 주소를 쓰면 함께 허용되니 비워 두면 코드로만 확인합니다.</small></p>'+input('minimum','최소 주문액 (원)')+input('discount','손님 할인액 (원, 100원 단위)')+input('support','그중 지원금 (원, 100원 단위)')+'<p id="share"></p>'+input('budget','총예산 (원)','max="1000000000"')+input('stock','매장당 발행 매수')+input('per_person','1인 사용 횟수')+input('days','기간 (시작일부터, 일)','max="365"')+'<button class="primary wide">'+(x?.id?'고친 내용 저장':'등록')+'</button>'+(x?'<p></p>'+button('그만두기','edit_cancel'):'')+'</form>';
  }
  function paperView(){
    const row=v=>esc(v),part=([t,v])=>t==='h1'||t==='h2'||t==='p'?'<'+t+'>'+row(v)+'</'+t+'>':t==='table'?'<table>'+v.map(([k,x])=>'<tr><td>'+row(k)+'</td><td>'+row(x)+'</td></tr>').join('')+'</table><p></p>':'<'+t+'>'+v.map(x=>'<li>'+row(x)+'</li>').join('')+'</'+t+'>';
    return '<div id="sheet" class="paper">'+paper.map(part).join('')+'<div class="row">'+button('인쇄','print','','primary')+button('돌아가기','back')+'</div></div>';
  }
  async function showPaper(kind,id){
    if(busy)return;busy=true;msg.textContent='확인 중…';
    try{paper=(await api('papers',{id}))[kind];msg.textContent='';render();scrollTo(0,0)}catch(e){msg.textContent=e.message}finally{busy=false}
  }
  function save(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
  async function makeCodes(id){
    const x=data.funds.find(f=>f.id===id),n=Number(window.prompt(x.audience+'에게 나눠 줄 코드를 몇 개 만들까요? (한 번에 500개까지)\n코드 파일은 지금 한 번만 받을 수 있습니다.','50'));
    if(!n||busy)return;busy=true;msg.textContent='만드는 중…';
    try{const v=await api('codes',{id,count:n,verified:true});save('cgpass-codes.csv','"번호","확인 코드"\r\n'+v.codes.map((c,i)=>(i+1)+',"'+c+'"').join('\r\n'));data=await api('read');render();msg.textContent='코드 '+v.codes.length+'개를 파일로 받았습니다. 한 사람에게 하나씩 나눠 주세요.'}catch(e){msg.textContent=e.message}finally{busy=false}
  }
  const applied={new:'접수됨 · 검토 전',talking:'상의 중',accepted:'사업으로 등록됨',declined:'진행하지 않음'};
  function sponsorView(){
    const back='<p><a href="https://ekodi.kr/cgpass/sponsor">제안서 다시 보기</a></p>';
    if(!data)return card('<p>답변과 협약을 이 화면에서 이어 가기 위해 로그인이 필요합니다.</p><a class="go" href="'+loginTarget()+'">로그인하고 신청하기</a>')+back;
    const mine=data.mySponsors,option=v=>v.map(x=>'<option>'+x+'</option>').join(''),budget=Number(param.get('budget'))||'';
    return mine.map(x=>card('<span class="tag">'+applied[x.state]+'</span><h3>'+esc(x.org)+'</h3><small>'+esc(x.area)+' · 희망 예산 '+digits(x.budget)+(x.audience?' · '+esc(x.audience):'')+'</small>'+(x.note?'<p><b>상인회 답변:</b> '+esc(x.note)+'</p>':'')+(x.state==='accepted'?'<p>「관리」에서 제안서와 협약서를 보고 지급시기와 증빙방식을 정해 주세요.</p>':['new','talking'].includes(x.state)?'<p></p>'+button('신청 거두기','sponsor_cancel',x.id):''))).join('')+
      '<details'+(mine.length?'':' open')+'><summary>새로 신청하기</summary><form id="sponsor"><label>구분<select name="kind">'+option(['기업','공공기관·대학','단체','개인'])+'</select></label><label>기업·기관·단체 이름 (개인은 성명)<input name="org" maxlength="35" required></label><label>담당자 성명<input name="person" maxlength="20" required></label><label>연락처 (선택)<input name="phone" type="tel" inputmode="tel" maxlength="20"></label><label>참여하고 싶은 분야<select name="area">'+option(['청계패스 할인쿠폰','청계잇다 행사·프로그램','함께 상의'])+'</select></label><label>희망 예산 (원)<input name="budget" type="number" inputmode="numeric" min="1000" max="1000000000" value="'+budget+'" required></label><label>돕고 싶은 대상 (선택)<input name="audience" maxlength="35" placeholder="예: 대학생, 어르신"></label><label>하고 싶은 말 (선택)<input name="message" maxlength="300"></label><p><small>이름, 이메일, 연락처는 신청 검토와 답변에만 씁니다. 진행하지 않게 된 신청은 6개월 뒤 지우고, 직접 거두시면 바로 지웁니다. 사업으로 이어진 신청은 사업 기록과 함께 보관합니다. 동의하지 않으면 신청할 수 없습니다.</small></p><label><input type="checkbox" name="agree" required>개인정보 수집에 동의합니다.</label><p></p><button class="primary wide">신청 보내기</button></form></details>'+back;
  }
  function sponsorCard(x){
    return card('<span class="tag">'+applied[x.state]+'</span> <small>'+day(x.created)+'</small><h3>'+esc(x.org)+' <small>'+esc(x.kind)+'</small></h3><p>'+esc(x.area)+' · 희망 예산 <b>'+digits(x.budget)+'</b>'+(x.audience?'<br>대상 '+esc(x.audience):'')+(x.message?'<br>'+esc(x.message):'')+'</p><small>'+esc(x.person)+' · '+esc(x.email)+(x.phone?' · '+esc(x.phone):'')+'</small>'+(x.note?'<p>보낸 답변: '+esc(x.note)+'</p>':'')+(['new','talking'].includes(x.state)?'<p></p><div class="row">'+(x.area==='청계잇다 행사·프로그램'?'':button('지원사업으로 등록','sponsor_fund',x.id,'primary'))+button('답변 남기기','sponsor_talk',x.id)+button('진행 안 함','sponsor_decline',x.id)+'</div>':''));
  }
  // 2026-12-31 회장 요청: 관리 탭의 세부 메뉴를 탭 버튼으로 나누고, 누른 메뉴의 내용만 보인다.
  let msub='';
  const OPINION='https://ekodi.kr/cgpass/opinion';
  function opinionView(){
    const p=data.opinion,list=p.list,named=list.map(x=>x.shop.replace(/\s+/g,'')).filter(Boolean),twice=x=>x.shop&&named.filter(n=>n===x.shop.replace(/\s+/g,'')).length>1;
    const chart=q=>{const base=list.filter(x=>x.answers[q.id]!==undefined);return card('<h3>'+esc(q.text)+'</h3>'+(base.length<list.length?'<small>나중에 더한 질문이라 '+base.length+'건만 답했습니다.</small>':'')+q.options.map(o=>{const n=base.filter(x=>q.many?x.answers[q.id].includes(o):x.answers[q.id]===o).length;return '<div>'+esc(o)+' <b>'+n+'건</b> <small>'+Math.round(n/(base.length||1)*100)+'%</small><div class="bar"><i style="width:'+Math.round(n/(base.length||1)*100)+'%"></i></div></div>'}).join(''))};
    return '<h2>오픈 전 상인 의견 '+list.length+'건</h2>'+card('<p><span class="tag'+(p.open?'':' no')+'">'+(p.open?'받는 중':'마감')+'</span> '+(p.closes?esc(p.closes)+'까지':'마감일 없음')+'</p><p><small>임원회 검토와 별개로 받는 참고 의견입니다. 임원회 의결을 대신하지 않습니다.</small></p><div class="row">'+button('상인들께 보낼 문구 복사','opinion_copy','','primary')+'<a class="go" href="'+OPINION+'">의견 화면 보기</a></div><details><summary>마감일·접수 상태 바꾸기</summary><form id="opinionRound"><label>마감일 (비우면 계속 받음)<input name="closes" type="date" min="'+today()+'" value="'+esc(p.closes)+'"></label><label class="agree"><input type="checkbox" name="running" value="1" '+(p.running?'checked':'')+'> 의견 받기</label><button class="primary wide">저장</button></form></details>')+
      (list.length?questions.map(chart).join('')+'<h2>적어 주신 의견</h2><div class="row">'+button('엑셀용 파일','opinion_csv')+'</div>'+list.map(x=>card('<b>'+(x.shop?esc(x.shop):'익명')+'</b>'+(twice(x)?' <span class="tag no">같은 이름 여러 건</span>':'')+' <small>'+time(x.created)+(x.phone?' · '+esc(x.phone):'')+'</small><p>'+esc(x.answers.join)+'</p>'+(x.message?'<p style="white-space:pre-line">'+esc(x.message)+'</p>':'')+'<details><summary>답변 모두 보기</summary>'+questions.map(q=>'<p><small>'+esc(q.text)+'</small><br>'+esc([].concat(x.answers[q.id]).join(', ')||'고르지 않음')+'</p>').join('')+button('이 의견 지우기','opinion_drop',x.id)+'</details>')).join('')+'<p><small>의견과 연락처는 접수한 날부터 180일 뒤 자동으로 지워집니다.</small></p>':card('아직 들어온 의견이 없습니다.'));
  }
  function opinionCsv(){
    const cell=v=>{let t=String(v);if('=+-@'.includes(t[0]||' '))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};
    save('cgpass-opinions.csv',[['접수','매장','연락처',...questions.map(q=>q.text),'의견'],...data.opinion.list.map(x=>[new Date(x.created).toLocaleString('ko-KR'),x.shop||'익명',x.phone,...questions.map(q=>[].concat(x.answers[q.id]).join(', ')),x.message])].map(l=>l.map(cell).join(',')).join('\r\n'));
  }
  function manageView(){
    const f=data.funds,ledger=data.ledger,todo=ledger.filter(t=>['open','confirmed','dispute'].includes(t.state)),past=ledger.filter(t=>!todo.includes(t));
    const sp=data.manager?data.sponsors.filter(x=>['new','talking'].includes(x.state)).length:0,rv=data.manager?data.review.filter(s=>s.state==='pending').length:0;
    const panels=[
      ['정산서',todo.length,()=>'<h2>처리할 정산서 '+(todo.length?todo.length+'건':'')+'</h2>'+(todo.map(t=>bill(t,true)).join('')||card('처리할 정산서가 없습니다.'))+(past.length?'<details><summary>지급한 정산서 '+past.length+'건</summary>'+past.map(t=>bill(t,true)).join('')+'</details>':'')],
      ['지원사업',0,()=>'<h2>지원사업</h2>'+(f.map(fundCard).join('')||card('등록한 지원사업이 없습니다.'))+(data.manager?'<details id="fundbox"'+(edit||!f.length?' open':'')+'><summary>'+(edit?.id?'지원사업 고치기':'지원사업 등록')+'</summary>'+fundForm(edit)+'</details>':'')],
      data.manager&&['예산 참여 신청',sp,()=>{const s=data.sponsors,todo=s.filter(x=>['new','talking'].includes(x.state)),rest=s.filter(x=>!todo.includes(x));return '<h2>예산 참여 신청 '+(todo.length?todo.length+'건':'')+'</h2>'+(todo.map(sponsorCard).join('')||card('검토할 신청이 없습니다.<br><a href="https://ekodi.kr/cgpass/sponsor">공개 제안서 보기</a>'))+(rest.length?'<details><summary>지난 신청 '+rest.length+'건</summary>'+rest.map(sponsorCard).join('')+'</details>':'')}],
      data.manager&&['청계 적립금',0,()=>pointsManageCard()+numberManageCard()],
      data.manager&&['상인 의견',0,()=>opinionView()],
      ['소식 보상',0,()=>newsManageCard()],
      data.manager&&['매장 확인',rv,()=>'<h2>매장 확인</h2><p><small>정회원 명부와 계정, 사업장 소유를 대조한 뒤 승인하세요. 본인 매장은 다른 담당자가 승인해야 합니다.</small></p>'+'<p><small>정회원 명부와 계정, 사업장 소유를 대조한 뒤 승인하세요. 본인 매장은 다른 담당자가 승인해야 합니다.</small></p>'+data.review.map(s=>card('<b>'+esc(s.name)+'</b> · '+({pending:'확인 대기',active:'이용 중',paused:'중지됨'})[s.state]+(s.source==='new'?' <span class="tag">추가등록 신청</span>':s.source==='list'?' <span class="tag">상가목록</span>':'')+'<br><small>'+(s.address?esc(s.address)+'<br>':'')+esc(s.owner)+'</small>'+(s.source==='new'&&s.state==='pending'?'<br><small>상가목록 등록은 상인회 사이트관리의 회원 승인 목록 「신규 점포」에서 따로 승인합니다.</small>':'')+'<br>'+(s.state==='pending'?button('확인 후 승인','approve',s.id,'primary'):s.state==='active'?button('이용 중지','suspend',s.id):button('이용 재개','resume',s.id)))).join('')],
    ].filter(Boolean).filter(x=>x[0]!=='소식 보상'||newsManageCard());
    if(edit)msub='지원사업';
    if(!panels.some(x=>x[0]===msub))msub=(panels.find(x=>x[1])||panels[0])[0];
    const cur=panels.find(x=>x[0]===msub);
    return '<p><small>청계패스는 돈을 맡지 않습니다. 부담 주체가 매장에 직접 지급하고, 여기에는 지급 사실만 기록합니다.</small></p>'+
      '<div class="subtabs" role="tablist">'+panels.map(([n,c])=>'<button type="button" role="tab" data-act="msub" data-id="'+esc(n)+'" aria-selected="'+(n===msub)+'" class="'+(n===msub?'on':'')+'">'+esc(n)+(c?' <span class="badge">'+c+'</span>':'')+'</button>').join('')+'</div>'+
      '<section role="tabpanel">'+cur[2]()+'</section>';
  }
  const proofText=o=>[o.approval?'승인 끝 '+o.approval:'',o.proof_kind?kinds[o.proof_kind]+' '+o.paid_on+(o.proof_kind==='receipt'?' 끝 '+o.last4:''):'',o.photos?'사진 '+o.photos+'장':''].filter(Boolean).map(esc).join(' · ')||'없음';
  function sheetView(){
    const rows=sheet.rows,sum=rows.reduce((a,o)=>a+o.support,0),names=[...new Set(rows.map(o=>o.name))];
    return '<div id="sheet"><h1>청계패스 지원금 정산서</h1><p>'+esc(rows[0].payer)+' · '+esc(rows[0].title)+'<br><small>작성 '+new Date().toLocaleDateString('ko-KR')+' · 청계면상인회</small></p><table><tr><th>매장</th><th>건수</th><th>지원금</th></tr>'+names.map(n=>{const x=rows.filter(o=>o.name===n);return '<tr><td>'+esc(n)+'</td><td>'+x.length+'</td><td>'+digits(x.reduce((a,o)=>a+o.support,0))+'</td></tr>'}).join('')+'<tr><th>합계</th><th>'+rows.length+'</th><th>'+digits(sum)+'</th></tr></table><h2>거래 내역</h2><table><tr><th>일시 · 번호</th><th>주문</th><th>할인</th><th>지원</th><th>결제 · 증빙</th></tr>'+rows.map(o=>'<tr><td>'+time(o.updated)+' · '+o.code.slice(0,4).toUpperCase()+'<br><small>'+esc(o.name)+(o.kind==='back'?' · 환불 차감':'')+'</small></td><td>'+digits(o.gross)+'</td><td>'+digits(o.discount)+'</td><td>'+digits(o.support)+'</td><td>'+esc(o.method)+'<br><small>'+proofText(o)+'</small>'+(o.photos?'<br>'+button('사진','proof_look',o.order_id):'')+'</td></tr>').join('')+'</table><p><small>손님 정보와 계좌번호는 담지 않습니다.</small></p><div class="row">'+button('인쇄','print','','primary')+button('엑셀용 파일','csv')+button('돌아가기','back')+'</div></div>';
  }
  function csv(){
    // 수식으로 해석될 수 있는 글자로 시작하는 이름은 글자로 고정한다.
    const cell=v=>{let t=String(v);if(typeof v==='string'&&'=+-@'.includes(t[0]||' '))t="'"+t;return '"'+t.replaceAll('"','""')+'"'};
    const lines=[['부담 주체','사업','매장','거래번호','일시','구분','주문액','할인액','지원금','결제','증빙','정산 상태','지급 기록'],...sheet.rows.map(o=>[o.payer,o.title,o.name,o.code,new Date(o.updated).toLocaleString('ko-KR'),o.kind==='back'?'환불 차감':'지급',o.gross,o.discount,o.support,o.method,proofText(o),settled[o.state],o.memo])];
    save('cgpass-settlement-'+new Date().toISOString().slice(0,10)+'.csv',lines.map(l=>l.map(cell).join(',')).join('\r\n'));
  }
  async function showSheet(fields){
    if(busy)return;busy=true;msg.textContent='확인 중…';
    try{const v=await api('statement',fields);if(v.rows.length){sheet=v;msg.textContent='';render();scrollTo(0,0)}else msg.textContent='아직 정산서에 담긴 거래가 없습니다.'}catch(e){msg.textContent=e.message}finally{busy=false}
  }
  // 메인과 같은 자리의 로그인 표시. 이름은 마이페이지로 간다.
  let signed=Boolean(token()),heroNow='',authNow='';
  function chrome(){
    let name='';
    if(signed){try{const v=JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token')||'null'),u=(v?.currentSession||v?.session||v)?.user||{},m=u.user_metadata||{};name=[m.display_name,m.full_name,m.name,String(u.email||'').split('@')[0]].map(x=>String(x||'').trim()).find(x=>x&&!x.includes('@'))||''}catch{}}
    const auth=signed?'<a href="/cgma/my/">'+esc([...(name||'마이페이지')].slice(0,12).join(''))+'</a><button type="button" data-act="logout">로그아웃</button>':'<a href="'+loginTarget()+'">로그인</a>';
    if(auth!==authNow)document.querySelector('[data-ekodi-header-actions]').innerHTML=authNow=auth;
    const live=tab==='쿠폰'&&data&&(selected||data.purchases.some(o=>waiting.includes(o.state)));
    const key=(paper||sheet)&&data||live?'':tab,box=$('hero');box.hidden=!key;
    if(key&&key!==heroNow){const t=document.querySelector('template[data-hero="'+key+'"]');box.replaceChildren(t.content.cloneNode(true));heroNow=key}
    main.className=!((paper||sheet)&&data)&&tab==='쿠폰'&&!live?'wide':'';
  }
  async function logout(){
    const t=token();
    if(pushed()){try{const sub=await subscription();if(sub)await api('push_off',{endpoint:sub.endpoint})}catch{}setPushed(false)}
    try{await fetch('https://renzehysxirjilvdxacv.supabase.co/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',authorization:'Bearer '+t},keepalive:true,credentials:'omit'})}catch{}
    try{for(const k of Object.keys(localStorage))if(/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/.test(k))localStorage.removeItem(k)}catch{}
    try{for(const k of Object.keys(sessionStorage))if(k==='ekodi-auth-token'||/session/i.test(k))sessionStorage.removeItem(k)}catch{}
    location.reload();
  }
  const none=(text,more='')=>card($('emptyPhoto').innerHTML+'<div><h2>'+text+'</h2>'+more+'</div>','empty');
  const guide=()=>$('guide').innerHTML;
  function render(){
    chrome();
    if(paper&&data){main.innerHTML=paperView();return}
    if(sheet&&data){main.innerHTML=sheetView();return}
    $('nav').innerHTML=['쿠폰','내역','매장',...(data&&(data.manager||data.funds.length)?['관리']:[]),'도움말'].map(t=>button(t,'tab',t).replace('<button','<button aria-pressed="'+(t===tab)+'"')).join('');
    document.title=(seen&&tab==='매장'?'('+seen+') ':'')+'청계패스 · 청계면상인회';
    if(tab==='예산 참여'){main.innerHTML=sponsorView();return}
    if(tab==='도움말'){main.innerHTML=help;return}
    if(tab==='여행'){main.innerHTML=card('<p>2026 무안 반값여행 모집은 마감됐습니다. 청계패스 할인과 군 환급은 별도입니다.</p><a href="https://ekodi.kr/travel/muan">에코디여행 · 무안 반값여행 안내</a><p></p><a href="https://www.muan.go.kr/www/openmuan/new/announcement?idx=34797&amp;mode=view">2026 무안 반값여행 공고</a><p></p>'+button('매장 쿠폰 보기','tab','쿠폰','primary'));return}
    if(!data){
      const login='<a class="go" href="'+loginTarget()+'">로그인</a>';
      if(tab==='매장'){main.innerHTML=card('<p>쿠폰 발행과 수납 확인은 로그인 후 할 수 있습니다.</p>'+login)+help;return}
      if(tab==='내역'){main.innerHTML=card('<p>내 쿠폰과 적립금은 로그인 후 볼 수 있습니다.</p>'+login);return}
      const rows=(open?.offers||[]).filter(o=>!shop||o.store===shop);
      const go='<a class="go" href="'+loginTarget()+'">로그인</a>';
      main.innerHTML=(shop&&open?.stamp?card('<p>쿠폰이 없어도 로그인하면 이 매장에서 낸 금액에 청계 적립금이 쌓입니다.</p><a class="go" href="'+loginTarget()+'">로그인하고 적립받기</a>'):'')+shopSelect(open?.shops||[])+(rows.length?'<div class="offers">'+rows.map(o=>card(offerText(o)+'<a class="go" href="'+loginTarget()+'">로그인하고 쓰기</a>','offer')).join('')+'</div>':!open?card('쿠폰을 불러오는 중입니다.'):open.failed?card('쿠폰을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.'):none('지금 쓸 수 있는 쿠폰이 없습니다.','<p>참여 매장이 준비되는 대로 이곳에 올라옵니다.</p>'+go))+guide();return;
    }
    const {offers,shops,purchases}=data;
    if(tab==='내역'){const live=purchases.filter(o=>waiting.includes(o.state)),past=purchases.filter(o=>!waiting.includes(o.state));main.innerHTML=pushCard()+pointsCard()+numberCard()+newsCard()+(live.map(ticket).join('')+past.map(history).join('')||card('아직 이용내역이 없습니다.'));return}
    if(tab==='쿠폰'){
      const live=purchases.filter(o=>waiting.includes(o.state)),held=live.some(o=>o.state==='held');
      const rows=offers.slice().sort((a,b)=>b.discount-a.discount).filter(o=>(!shop||o.store===shop)&&!o.used&&!o.mine&&o.taken<o.stock);
      const stampable=shop&&data.points&&data.points.enabled&&!held&&shops.some(x=>x.id===shop);
      main.innerHTML=live.map(ticket).join('')+(stampable?stampForm(shop):'')+(rows.length||live.length?'<h2>쓸 수 있는 쿠폰</h2>':'')+shopSelect(shops)+(held&&rows.length?'<p><small>위 쿠폰을 먼저 쓰거나 취소하면 다른 쿠폰을 쓸 수 있습니다.</small></p>':'')+
        (rows.length?'<div class="offers">'+rows.map(o=>selected===o.id?card(offerText(o)+(o.locked?'<form id="redeem"><label>확인 코드<input name="code" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="ABCDE-23456" required></label><p><small>'+esc(o.payer)+'에서 받은 코드를 한 번만 입력하면 됩니다. 코드는 한 사람만 쓸 수 있습니다.</small></p><button class="primary wide">확인</button></form>':useForm(o))):card(offerText(o)+(o.locked?button('대상 확인','unlock',o.id):held?'':button('쓰기','choose',o.id,'primary')),'offer')).join('')+'</div>':live.length?card('지금 쓸 수 있는 쿠폰이 없습니다.'):none('지금 쓸 수 있는 쿠폰이 없습니다.','<p>참여 매장이 준비되는 대로 이곳에 올라옵니다.</p>'))+(live.length||selected?'':guide());return;
    }
    if(tab==='관리'){main.innerHTML=data.manager||data.funds.length?manageView():card('권한이 없습니다.');if($('share'))share();return}
    main.innerHTML=storeView();if(data.member)loadShops();
    if($('qr')){const url=location.origin+(location.hostname==='cgma.or.kr'?'/pass':'/cgma/my/pass')+'?store='+own;$('link').href=url;if(window.QRCode)new window.QRCode($('qr'),{text:url,width:256,height:256})}
  }
  async function run(action,fields={},quiet=false){
    if(busy)return;
    busy=true;if(!quiet)msg.textContent='확인 중…';
    try{
      const result=action!=='read'?await api(action,fields):null;
      const first=!data;data=await api('read');selected='';if(action!=='read')edit=null;
      if(first&&!data.manager&&!data.member&&data.funds.length&&tab==='쿠폰'&&!shop)tab='관리';
      const n=data.sales.filter(o=>waiting.includes(o.state)||o.ask==='open').length;if(n>seen&&quiet&&navigator.vibrate)navigator.vibrate(200);seen=n;
      if(action==='reserve'||action==='stamp'){tab='쿠폰';scrollTo(0,0)}
      render();msg.textContent=action==='read'?'':({reserve:'쿠폰을 잡았습니다. 직원에게 화면을 보여 주세요.',stamp:'적립 화면을 만들었습니다. 직원에게 화면을 보여 주고 결제하세요.',complete:'수납을 확인했습니다.',publish:'쿠폰을 발행했습니다. 계산대 QR을 확인하세요.',apply:'신청했습니다. 상인회 확인 후 쿠폰을 낼 수 있습니다.',join:'참여했습니다. 손님에게 지원 쿠폰이 보입니다.',fund:'저장했습니다. 지급시기와 증빙방식이 정해지면 시작할 수 있습니다.',fund_terms:'지급시기와 증빙방식을 확정했습니다.',fund_note:'상인회에 요청을 남겼습니다.',fund_start:'사업을 시작했습니다. 매장이 참여하면 쿠폰이 나갑니다.',news_reward:'적립금을 받았습니다. 쿠폰을 쓸 때 함께 쓸 수 있습니다.',redeem:'대상을 확인했습니다. 이제 쿠폰을 쓸 수 있습니다.',sponsor:'신청을 받았습니다. 상인회가 검토한 뒤 이 화면에 답변을 남깁니다.',sponsor_cancel:'신청을 거두고 내용을 지웠습니다.',settle:'정산서를 만들었습니다. 매장이 금액을 확인할 수 있습니다.',pay:'지급 사실을 기록했습니다.',refund:'전액 환불을 기록했습니다.',partial:'일부 환불을 기록했습니다.',refund_ask:'매장에 요청했습니다. 환불은 매장이 합니다.',refund_unask:'요청을 거뒀습니다.',refund_decline:'손님에게 답변을 남겼습니다.',proof_photo:'증빙 사진을 올렸습니다.',proof_note:'증빙을 기록했습니다.',method:'결제수단을 바꿨습니다.',opinion_round:'의견 받는 기간을 저장했습니다.',number_claim:'확인번호를 만들었습니다. 직원에게 보여 주세요.',number_confirm:'본인 번호를 확인했습니다. 맡긴 적립금 '+digits(result?.moved||0)+'을 손님 계정으로 옮겼습니다.',number_give:result?.earned?'적립했습니다. '+digits(result.earned)+' (환불하면 자동으로 되돌립니다)':'거래를 기록했습니다. 이번 달 적립 상한에 닿아 새로 쌓인 금액은 없습니다.',number_unlink:'번호 연결을 끊었습니다. 쌓인 적립금은 그대로입니다.',number_program:'번호 적립 설정을 바꿨습니다.',number_forget:'번호와 맡긴 적립금을 지웠습니다.',practice_order:'연습 거래를 만들었습니다. 알림을 켰다면 휴대폰을 확인하고, 아래 「수납 확인」으로 가세요.',practice_clear:'연습 기록을 지웠습니다.'})[action]||'처리했습니다.';
      if(result?.unproven)msg.textContent+=' 증빙이 없는 '+result.unproven+'건은 빼고 만들었습니다.';
    }catch(e){if(!quiet)msg.textContent=action==='read'&&!signed?'':e.message}
    finally{busy=false}
  }
  const field=n=>document.querySelector('#publish [name='+n+']');
  function burden(){const b=$('burden');if(b)b.textContent='매장 부담 최대 '+digits(Number(field('discount').value)*Number(field('stock').value))}
  function share(){const v=n=>Number(document.querySelector('#fund [name='+n+']').value),d=v('discount')-v('support');$('share').textContent=d<0?'지원금이 할인액보다 큽니다.':d?'매장 부담 '+digits(d):'매장 부담 없음'}
  function pmax(o,n){return Math.floor(Math.min(usable(o),Math.max(0,n-o.discount)*(data.points?data.points.useCap:0)/100)/100)*100}
  function snet(){const g=Number($('sgross').value)||0,pt=$('spoints')?Math.max(0,Math.floor(Number($('spoints').value)||0)):0,mx=pmax({store:shop,discount:0},g);if($('spoints'))$('spoints').max=String(mx);$('snet').textContent=!g?'':pt>mx?'적립금은 '+digits(mx)+'까지 쓸 수 있습니다.':'매장에 낼 금액 '+digits(g-pt)}
  function net(){const o=data.offers.find(x=>x.id===selected),n=Number($('gross').value),pt=$('points')?Math.max(0,Math.floor(Number($('points').value)||0)):0;
    if($('points'))$('points').max=String(pmax(o,n));
    $('net').textContent=n<o.minimum?digits(o.minimum)+' 이상부터 쓸 수 있습니다.':pt>pmax(o,n)?'적립금은 '+digits(pmax(o,n))+'까지 쓸 수 있습니다.':'결제할 금액 '+digits(n-o.discount-pt)}
  document.onchange=e=>{if(e.target.name==='method'&&e.target.form?.id==='numberGive'){const l=e.target.form.querySelector('[data-card]'),on=e.target.value==='카드';l.hidden=!on;l.querySelector('input').required=on;return}if(e.target.dataset.proof){uploadProof(e.target.dataset.proof,e.target.files[0]);return}if(e.target.name==='kind'&&e.target.form.className==='proofnote'){const l=e.target.form.querySelector('[data-last4]'),on=e.target.value==='receipt';l.hidden=!on;l.querySelector('input').required=on;return}if(e.target.form?.className==='cashbatch')batchSum(e.target.form);if(e.target.name==='range'&&e.target.form.className==='askform'){const l=e.target.form.querySelector('[data-part]'),on=e.target.value==='part';l.hidden=!on;l.querySelector('input').required=on}if(e.target.name==='kind'&&e.target.form.id==='fund'){const c=e.target.value==='cgma',o=$('officer');o.hidden=c;o.querySelector('input').required=!c}if(e.target.id==='shop'){shop=e.target.value;selected='';render()}if(e.target.id==='own'){own=e.target.value;render()}};
  function batchSum(f){f.querySelector('.sum').innerHTML=cashSum([...f.querySelectorAll('[name=ids]:checked')].reduce((a,x)=>a+Number(x.dataset.amount),0),Number(f.querySelector('[name=amount]').value))}
  document.oninput=e=>{if(e.target.form?.className==='cashbatch'){batchSum(e.target.form);return}if(e.target.name==='cancel'&&e.target.form.className==='partial'){const o=data.sales.find(x=>x.id===e.target.form.dataset.id);e.target.form.querySelector('.plan').innerHTML=planText(o,Number(e.target.value));return}if(e.target.id==='shopFind'){findShop(e.target.value);return}if(e.target.id==='gross'||e.target.id==='points')net();if(e.target.id==='sgross'||e.target.id==='spoints')snet();if(e.target.closest?.('#publish'))burden();if(e.target.closest?.('#fund'))share()};
  document.onsubmit=e=>{
    e.preventDefault();const f=Object.fromEntries(new FormData(e.target));
    for(const k of ['gross','minimum','discount','stock','days','support','budget','per_person','points'])if(k in f)f[k]=Number(f[k]);
    if(e.target.id==='publish'){if(f.discount>=f.minimum){msg.textContent='할인액은 최소 주문액보다 작아야 합니다.';return}if(!confirm(digits(f.minimum)+' 이상 '+digits(f.discount)+' 할인, '+f.stock+'매\n매장 부담 최대 '+digits(f.discount*f.stock)+'\n발행할까요?'))return}
    if(e.target.id==='fund'){
      if(f.support>f.discount||f.discount>=f.minimum){msg.textContent='지원금은 할인액 이하, 할인액은 최소 주문액보다 작아야 합니다.';return}
      if(!confirm(f.payer+' 부담\n예산 '+digits(f.budget)+' · 쿠폰 1장 지원금 '+digits(f.support)+'\n근거: '+f.basis+'\n등록할까요?'))return;
      run('fund',{...f,...(edit?.id?{id:edit.id}:{}),...(edit?.request?{request:edit.request}:{}),verified:true});return;
    }
    if(e.target.id==='opinionRound'){run('opinion_round',{running:f.running==='1',closes:f.closes,verified:true});return}
    if(e.target.className==='proofnote'){run('proof_note',{ids:[e.target.dataset.id],kind:f.kind,paid_on:f.paid_on,amount:Number(f.amount),last4:f.kind==='receipt'?f.last4:'',memo:f.memo});return}
    if(e.target.className==='cashbatch'){const ids=[...e.target.querySelectorAll('[name=ids]:checked')].map(x=>x.value);if(!ids.length){msg.textContent='거래를 골라 주세요.';return}run('proof_note',{ids,kind:'deposit',paid_on:f.paid_on,amount:Number(f.amount),memo:f.memo});return}
    if(e.target.className==='methodfix'){
      const o=data.sales.find(x=>x.id===e.target.dataset.id);if(f.method===o.method){msg.textContent='바꿀 결제수단을 골라 주세요.';return}
      const approval=f.method==='카드'?window.prompt('카드 영수증의 승인번호 끝 4자리를 적어 주세요.'):'';if(approval===null)return;
      if(confirm('결제수단을 바꿀까요?\n'+o.method+' → '+f.method+(o.proof_kind?'\n적어 둔 입금 기록은 지워집니다.':'')))run('method',{id:o.id,method:f.method,approval:approval.trim()});return;
    }
    if(e.target.className==='askform'){run('refund_ask',{id:e.target.dataset.id,amount:f.range==='part'?Number(f.amount):0,note:f.note});return}
    if(e.target.className==='partial'){
      const o=data.sales.find(x=>x.id===e.target.dataset.id),n=Number(f.cancel),p=partialPlan(o,n);
      if(!p.ok){msg.textContent=planText(o,n);return}
      if(confirm('손님에게 '+digits(p.refund)+'을 원래 결제수단('+o.method+')으로 돌려줬습니까?'+(p.withdrawn&&!o.withdrawn?'\n남은 주문이 최소 주문액보다 적어 할인이 취소됩니다.':'')))run('partial',{id:o.id,cancel:n,refund:p.refund,confirm:true});return;
    }
    if(e.target.id==='applyNew'){run('apply',{...f,fresh:true,agree:true});return}
    if(e.target.id==='sponsor'){run('sponsor',{...f,agree:true});return}
    if(e.target.id==='redeem'){run('redeem',{code:f.code});return}
    if(e.target.id==='newsReward'){run('news_reward',{code:f.code});return}
    if(e.target.id==='newsProgram'){const on=f.enabled==='1',a=Number(f.amount),p=Number(f.person),t=Number(f.budget);if(confirm('소식 등록 보상 '+(on?'켜기':'끄기')+'\n건당 '+digits(a)+' · 1인 월 '+p+'건 · 월 총액 '+digits(t)+'\n적립금이 쓰이면 상인회가 매장에 정산할 비용입니다. 저장할까요?'))run('news_program',{enabled:on,amount:a,person:p,budget:t,verified:true});return}
    if(e.target.id==='pointsJoin'){const j=f.join==='1',p=data.points;if(confirm(j?'기본 적립에 참여합니다.\n수납 확인한 결제액의 우리 매장 '+pct(p.storeDefaultBp)+' + 상인회 '+pct(p.cgmaBp)+'가 손님에게 적립됩니다.':'기본 적립 참여를 그만둡니다.\n상인회 적립도 함께 멈춥니다.'))run('points_store',{store:own,join:j});return}
    if(e.target.id==='pointsExtra'){const r=Number(f.bp);if(confirm(r?'추가 적립 '+pct(r)+'\n수납 확인한 결제액의 '+pct(r)+'를 우리 매장이 더 적립해 드립니다. 저장할까요?':'추가 적립을 끕니다. 저장할까요?'))run('points_extra',{store:own,bp:r});return}
    if(e.target.id==='stamp'){run('stamp',{store:shop,gross:f.gross,method:f.method,points:f.points||0});return}
    if(e.target.id==='numberClaim'){run('number_claim',{phone:f.phone,agree:true});return}
    if(e.target.id==='numberGive'){if(confirm('끝자리 '+f.phone.slice(-4)+' 손님\n받은 금액 '+digits(f.gross)+' ('+f.method+')\n결제를 받았습니까? 적립을 기록합니다.'))run('number_give',{store:own,phone:f.phone,gross:f.gross,method:f.method,approval:f.method==='카드'?f.approval:'',agree:f.agree==='1',confirm:true});return}
    if(e.target.id==='numberConfirm'){run('number_confirm',{code:f.code,phone:f.phone,called:true});return}
    if(e.target.id==='numberProgram'){const on=f.enabled==='1';if(confirm(on?'번호 적립을 켭니다.\n적립에 참여한 모든 매장 화면에 「번호로 적립하기」가 바로 나옵니다.\n상인회 부담 비율과 월 상한은 지금 정한 그대로입니다.':'번호 적립을 끕니다.\n매장 화면에서 사라지고, 이미 맡긴 적립금은 손님이 계속 찾을 수 있습니다.'))run('number_program',{enabled:on,verified:true});return}
    if(e.target.id==='numberForget'){if(confirm('끝자리 '+f.phone.slice(-4)+' 번호의 기록과 아직 찾아가지 않은 적립금을 지웁니다. 되돌릴 수 없습니다. 지울까요?'))run('number_forget',{phone:f.phone,verified:true});return}
    if(e.target.id==='pointsProgram'){const on=f.enabled==='1',c=Number(f.cgma_bp),d=Number(f.store_default_bp),ec=Number(f.earn_month_cap),uc=Number(f.use_store_month_cap);if(c+d>data.points.totalBp){msg.textContent='상인회+매장 권장 비율이 '+pct(data.points.totalBp)+'를 넘습니다.';return}if(confirm('적립 '+(on?'켜기':'끄기')+'\n상인회 부담 '+pct(c)+' · 매장 권장 '+pct(d)+'\n한 손님 월 적립 상한 '+digits(ec)+' · 한 가게 월 사용 한도 '+digits(uc)+'\n상인회 부담분은 적립금이 쓰일 때 상인회가 매장에 정산할 비용입니다. 저장할까요?'))run('points_program',{enabled:on,cgma_bp:c,store_default_bp:d,earn_month_cap:ec,use_store_month_cap:uc,verified:true});return}
    if(e.target.className==='terms'){
      const list=[...e.target.querySelectorAll('[name=proof]:checked')].map(x=>x.value).concat(f.proof_etc.trim()||[]),when=f.when==='etc'?f.when_etc.trim():f.when;
      if(!when||!list.length){msg.textContent='지급시기와 증빙방식을 모두 정해 주세요.';return}
      if(confirm('지급시기: '+when+'\n증빙방식: '+list.join(' · ')+'\n협약 조건으로 확정할까요?'))run('fund_terms',{id:e.target.dataset.id,pay_when:when,pay_proof:list.join(' · '),verified:true});return;
    }
    run(e.target.id,{...f,offer:selected,store:own});
  };
  document.onclick=e=>{
    const {act,id}=e.target.dataset;if(!act||busy)return;
    if(act==='proof_close'){$('proofs').close();return}
    if(act==='proof_view'){showProofs(id,!data.sales.find(x=>x.id===id)?.proof_locked);return}
    if(act==='proof_look'){showProofs(id,false);return}
    if(act==='proof_remove'){if(confirm('이 사진을 지울까요? 되돌릴 수 없습니다.')){$('proofs').close();run(act,{id,file:e.target.dataset.file})}return}
    if(act==='opinion_copy'){const p=data.opinion;navigator.clipboard.writeText('[청계면상인회] 청계패스를 열기 전에 의견을 듣습니다.\n\n청계패스는 손님이 휴대폰으로 할인쿠폰을 골라 우리 매장에서 결제하는 방식입니다. 아직 정해진 것이 아니라서, 상인 여러분의 생각을 먼저 듣고 준비하려고 합니다.\n\n로그인 없이 1분이면 되고, 매장 이름은 적지 않으셔도 됩니다.'+(p.closes?'\n마감: '+p.closes:'')+'\n'+OPINION).then(()=>msg.textContent='문구를 복사했습니다. 상인회 단체방에 붙여 넣어 주세요.').catch(()=>msg.textContent='복사하지 못했습니다.');return}
    if(act==='opinion_csv'){opinionCsv();return}
    if(act==='practice'){run('practice_order',{method:id});return}
    if(act==='hist'){hist=id;more=20;const y=scrollY;render();scrollTo(0,y);return}
    if(act==='more'){more+=20;const y=scrollY;render();scrollTo(0,y);return}
    if(act==='push_toggle'||act==='push_try'){pushToggle(act==='push_try');return}
    if(act==='logout'){if(confirm('로그아웃할까요?'))logout();return}
    if(act==='back'){sheet=null;paper=null;render();return}
    if(act==='proposal'||act==='agreement'){showPaper(act,id);return}
    if(act==='codes'){makeCodes(id);return}
    if(act==='fund_edit'){edit=data.funds.find(x=>x.id===id);render();share();$('fundbox').scrollIntoView();return}
    if(act==='sponsor_fund'){
      const x=data.sponsors.find(s=>s.id===id);
      edit={request:x.id,kind:'agency',payer:x.org,title:'',basis:day(x.created)+' 예산 참여 신청',minimum:20000,discount:5000,support:5000,budget:x.budget,stock:20,per_person:1,days:30,officer:x.email,audience:'',domains:''};
      render();share();$('fundbox').scrollIntoView();msg.textContent='신청 내용을 옮겼습니다. 사업 이름과 금액을 확인하고 등록하세요.';return;
    }
    if(act==='sponsor_talk'||act==='sponsor_decline'){
      const note=window.prompt(act==='sponsor_talk'?'신청자에게 보일 답변을 적어 주세요.':'진행하지 않는 이유를 적어 주세요. 신청자에게 보입니다.');
      if(note&&note.trim())run('sponsor_reply',{id,state:act==='sponsor_talk'?'talking':'declined',note:note.trim().slice(0,200),verified:true});return;
    }
    if(act==='shop_new'){const n=$('applyNew'),q=$('shopFind')?.value.trim();n.hidden=!n.hidden;if(!n.hidden){const i=n.querySelector('[name=name]');if(q&&!i.value)i.value=q.slice(0,35);i.focus()}return}
    if(act==='refund_decline'){const note=window.prompt('손님에게 보일 이유를 적어 주세요.');if(note&&note.trim())run(act,{id,note:note.trim().slice(0,100),confirm:true});return}
    if(act==='refresh'){run('read');return}
    if(act==='number_unlink'){if(confirm('번호 연결을 끊을까요? 쌓인 적립금은 이 계정에 남습니다.'))run(act);return}
    if(act==='edit_cancel'){edit=null;render();return}
    if(act==='fund_note'){const note=window.prompt('상인회에 고쳐 달라고 할 내용을 적어 주세요.');if(note&&note.trim())run(act,{id,note:note.trim().slice(0,200)});return}
    if(act==='invite'){
      const x=data.funds.find(f=>f.id===id);
      navigator.clipboard.writeText('[청계패스] '+x.payer+' 담당자님, 「'+x.title+'」 제안서와 협약서를 확인해 주세요.\n1. '+location.origin+'/cgma/my/pass 에서 '+x.officer+' 계정으로 로그인합니다.\n2. 「관리」에서 제안서와 협약서를 봅니다.\n3. 지급시기와 증빙방식을 정하고 확정을 누릅니다.\n문의: 청계면상인회').then(()=>msg.textContent='안내 문구를 복사했습니다. 담당자에게 보내 주세요.').catch(()=>msg.textContent='복사하지 못했습니다.');return;
    }
    if(act==='csv'){csv();return}
    if(act==='bill'){showSheet({id});return}
    if(act==='report'&&data.funds.some(x=>x.id===id)){showSheet({fund:id});return}
    if(act==='tab'){sheet=null;paper=null;edit=null;tab=id;selected='';msg.textContent='';render();return}
    if(act==='ssub'){ssub=id;msg.textContent='';render();return}
    if(act==='msub'){msub=id;edit=null;msg.textContent='';render();scrollTo({top:Math.min(scrollY,($('nav')?.offsetTop||0)),behavior:'smooth'});return}
    if(act==='unlock'){selected=id;render();document.querySelector('#redeem [name=code]').focus();return}
    if(act==='choose'){selected=id;render();$('gross').focus();return}
    if(act==='maxpoints'){const o=data.offers.find(x=>x.id===selected);$('points').value=String(pmax(o,Number($('gross').value)));net();return}
    if(act==='add'){const g=$('gross');g.value=Number(g.value||0)+Number(id);net();return}
    if(act==='print'){window.print();return}
    if(act==='preset'||act==='again'){
      const c=act==='again'?data.coupons.find(x=>x.id===id):null,[m,d]=c?[c.minimum,c.discount]:id.split('-');
      field('minimum').value=m;field('discount').value=d;if(c){field('title').value=c.title;field('stock').value=c.stock;field('title').closest('details').open=true;field('title').scrollIntoView({block:'center'})}
      burden();return;
    }
    if(act==='copy'){navigator.clipboard.writeText(id).then(()=>msg.textContent='금액을 복사했습니다.').catch(()=>msg.textContent='금액을 직접 입력하세요.');return}
    const amount=Number(e.target.dataset.amount);
    if(act==='pay'){
      const memo=window.prompt(digits(Math.abs(amount))+(amount<0?'을 돌려받은':'을 실제로 지급한')+' 날짜와 증빙을 적어 주세요.\n예: 1월 15일 이체, 이체확인증 3번');
      if(memo&&memo.trim())run(act,{id,amount,memo:memo.trim().slice(0,120),verified:true});return;
    }
    if(act==='settle'){
      const d=new Date();d.setDate(1);d.setHours(0,0,0,0);
      const last=confirm('지난달까지 완료된 거래만 정산할까요?\n「취소」를 누르면 지금까지의 거래를 정산할지 다시 묻습니다.');
      if(last||confirm('지금까지 완료된 거래를 모두 정산할까요?'))run(act,{fund:id,until:last?d.getTime()-1:Date.now(),verified:true});return;
    }
    if(act==='join'){
      const f=data.programs.find(x=>x.id===id);
      if(confirm(f.title+'\n손님에게 '+digits(f.discount)+' 할인'+(f.discount>f.support?'\n매장 부담 '+digits(f.discount-f.support):'')+'\n지원금 '+digits(f.support)+'은 정산 후 '+f.payer+'에서 받습니다.\n참여할까요?'))run(act,{fund:id,store:own,confirm:true});return;
    }
    const o=data.sales.find(x=>x.id===id),pay=o?paid(o):0;
    const prompt={approve:'정회원 자격과 계정, 점포 소유를 확인했습니까?',suspend:'이 매장의 새 쿠폰 사용을 중지할까요? 남은 거래는 매장이 계속 처리할 수 있습니다.',resume:'이 매장의 이용을 다시 시작할까요?',report:'매장 계좌로 이체하셨습니까?',release:'결제하지 않은 쿠폰만 취소하세요. 취소할까요?',stop:'새 손님에게 이 쿠폰을 그만 보여 줄까요? 이미 잡은 손님은 쓸 수 있습니다.',complete:digits(pay)+'을 실제로 받았습니까?',problem:'금액 확인이 필요한 거래로 표시할까요?',cancel:'돈을 받지 않은 것을 확인했습니까?',refund:digits(pay)+'을 손님에게 실제로 환불했습니까?',refund_unask:'취소·환불 요청을 거둘까요?',proof_unnote:'입금 기록을 지울까요?',opinion_drop:'이 의견을 지울까요? 되돌릴 수 없습니다.',practice_clear:'연습 거래와 사진을 모두 지울까요? 실제 거래는 지워지지 않습니다.',agree:digits(amount)+' 정산이 맞습니까?',dispute:'상인회에 금액 확인을 요청할까요?',received:digits(Math.abs(amount))+(amount<0?' 반환을 확인했습니까?':'을 실제로 받았습니까?'),void:'이 정산서를 취소할까요? 거래는 다음 정산서에 다시 담깁니다.',unpay:'잘못 기록한 지급을 취소할까요?',fund_close:'새 손님의 사용을 끝낼까요? 이미 잡은 쿠폰과 정산은 그대로입니다.',fund_reopen:'다시 열까요?',sponsor_cancel:'신청을 거둘까요? 신청 내용과 연락처를 바로 지웁니다.',fund_start:(data.funds.find(x=>x.id===id)?.officer?'기관과 협약서에 서명을 마쳤습니까?\n':'')+'확정된 조건으로 사업을 시작할까요? 시작하면 금액을 고칠 수 없습니다.',fund_drop:'이 등록을 취소할까요?'};
    if(act==='complete'&&o&&o.method==='카드'){
      const ap=window.prompt(digits(pay)+' 카드 결제를 확인합니다.\n단말기 영수증의 승인번호 끝 4자리를 적어 주세요.');
      if(ap===null)return;if(!/^\d{4}$/.test(ap.trim())){msg.textContent='승인번호 끝 4자리 숫자를 적어 주세요.';return}
      run(act,{id,amount,net:pay,confirm:true,approval:ap.trim()});return;
    }
    if(confirm(prompt[act]))run(act,{id,amount,net:pay,offer:id,store:id,confirm:true,verified:true});
  };
  render();if(token())run('read').then(()=>{if(data&&pushed()&&location.hostname==='ekodi.kr')pushOn(false).catch(()=>setPushed(false))});else preview();
  // Keep the counter and the customer's ticket up to date without closing a form or an open section.
  setInterval(()=>{
    if(!data||busy||document.hidden||selected||main.querySelector('details[open]')||$('proofs').open)return;
    if((tab==='매장'&&own)||(tab==='내역'&&data.numbers.claim)||(['쿠폰','내역'].includes(tab)&&data.purchases.some(o=>waiting.includes(o.state)||o.ask==='open')))run('read',{},true);
  },20000);
} )();`;
