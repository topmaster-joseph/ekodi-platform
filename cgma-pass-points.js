// 청계패스 적립금(2단계, 2026-12-29 회장 지시: 「상가 5% + 상인회 5%, 상인회와 개별 상가 모두 부담할 수 있게」).
// - 매장이 「수납 확인」으로 완료한 거래의 실제 결제액(주문액 − 할인액)에 적립한다. 환불 기록 시 같은 만큼 되돌린다.
// - 부담은 둘로 나눠 기록한다: 매장 부담(매장이 스스로 정한 비율) + 상인회 부담(상인회 담당자가 정한 비율).
// - 돈을 맡거나 옮기지 않는다. 적립금은 현금으로 바꿀 수 없는 할인 전용 기록이며, 상인회 부담분은 사용 시 정산할 기준 장부다.
// - 처음 배포 상태는 「꺼짐」. 상인회 담당자가 비율을 확인하고 켜야 적립이 시작된다(상인회 비용이 생기는 결정).
export const POINT_MAX_RATE = 10; // (예전 % 단위 표의 한도 — 예전 매장 비율을 읽을 때만 쓴다)
// 2026-12-29 15:44 회장 결정: 비율은 0.5% 단위(bp=1/100%)로, 적립 상한 결제액의 5%(상인회 2.5% + 가게 2.5%),
// 한 손님 월 적립 상한 1만 원, 한 가게 월 적립금 사용 한도(모든 손님 합계) 5만 원, 카드 결제는 승인번호 끝 4자리 확인.
// 2026-12-30: 상인회 적립은 상가가 적립에 참여(비율 > 0)한 거래에만 붙는다.
// 2026-12-31: 기본 적립(가게 기본 몫 + 상인회 몫)의 비율은 상인회 관리자만 정하고, 가게는 참여 여부만 고른다.
//   가게가 따로 더 주고 싶은 적립은 「추가 적립」 비율(0~10%, 가게 단독 부담)로 'bonus' 기록에 남긴다.
//   손님 월 적립 상한은 기본 적립(상인회가 함께하는 몫)에만 적용한다.
export const EXTRA_MAX_BP = 1000;
export const RULE_DEFAULTS = Object.freeze({ enabled: 0, cgma_bp: 250, store_default_bp: 250, total_bp: 500, earn_month_cap: 10000, use_store_month_cap: 50000 });
export const STAMP_TITLE = '적립 전용';
// 3단계 사용(2026-12-29 회장 결정): 상인회 적립분은 모든 정회원 매장, 매장 적립분은 적립해 준 매장에서만.
// 유효기간 적립일부터 1년, 한 번에 (주문액−할인액)의 50%까지. 같은 매장에서는 그 매장 적립분을 먼저 쓴다.
export const POINT_LIFE_MS = 365 * 86400000;
export const POINT_USE_CAP = 50; // %
// 금액 단위(2026-12-31 회장 제안): 적립은 10원 단위(미만 버림), 적립금 사용은 100원 단위.
export const EARN_UNIT = 10;
export const USE_UNIT = 100;
const unit = (v, u) => Math.floor(v / u) * u;
// 일부 환불은 '거래번호#1', '거래번호#2'로 남긴다(기록은 고치지 않고 덧붙인다).
const PIECES = "(order_id=? OR (order_id>=?||'#' AND order_id<?||'$'))";
const WAITING = "('held','reported','problem')";
export const pointTables = [
  "CREATE TABLE IF NOT EXISTS cp_point_program(id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, cgma_rate INTEGER NOT NULL DEFAULT 5, store_default INTEGER NOT NULL DEFAULT 5, actor TEXT NOT NULL DEFAULT '', changed INTEGER NOT NULL DEFAULT 0)",
  'CREATE TABLE IF NOT EXISTS cp_point_stores(store TEXT PRIMARY KEY, rate INTEGER NOT NULL, actor TEXT NOT NULL, changed INTEGER NOT NULL)',
  // kind: earn(적립) · reverse(환불로 되돌림). 거래 하나에 각각 한 번만.
  'CREATE TABLE IF NOT EXISTS cp_points(order_id TEXT NOT NULL, kind TEXT NOT NULL, uid TEXT NOT NULL, store TEXT NOT NULL, base INTEGER NOT NULL, store_part INTEGER NOT NULL, cgma_part INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(order_id,kind))',
  'CREATE INDEX IF NOT EXISTS cp_points_uid ON cp_points(uid,at)',
  // 쿠폰을 잡을 때 쓰기로 한 적립금. 매장이 수납 확인하면 cp_points 'use'로 확정, 취소되면 무시된다.
  'CREATE TABLE IF NOT EXISTS cp_point_holds(order_id TEXT PRIMARY KEY, uid TEXT NOT NULL, store TEXT NOT NULL, store_amt INTEGER NOT NULL, cgma_amt INTEGER NOT NULL, created INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS cp_points_store ON cp_points(store,at)',
  // 0.5% 단위 규칙(위 cp_point_program·cp_point_stores의 % 단위를 대신한다. 예전 매장 비율은 없을 때만 ×100으로 읽는다).
  'CREATE TABLE IF NOT EXISTS cp_point_rules(id TEXT PRIMARY KEY, enabled INTEGER NOT NULL, cgma_bp INTEGER NOT NULL, store_default_bp INTEGER NOT NULL, total_bp INTEGER NOT NULL, earn_month_cap INTEGER NOT NULL, use_store_month_cap INTEGER NOT NULL, actor TEXT NOT NULL, changed INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS cp_point_store_bp(store TEXT PRIMARY KEY, bp INTEGER NOT NULL, actor TEXT NOT NULL, changed INTEGER NOT NULL)', // 2026-12-31부터 bp>0 = 기본 적립 참여
  'CREATE TABLE IF NOT EXISTS cp_point_store_extra(store TEXT PRIMARY KEY, bp INTEGER NOT NULL, actor TEXT NOT NULL, changed INTEGER NOT NULL)',
  // 쿠폰 없이 적립만 하는 계산대 거래마다 만드는 숨은 「적립 전용」 쿠폰(할인 0원, 1장). 쿠폰 목록에는 보이지 않는다.
  // (거래마다 새로 만드는 이유: 쿠폰은 한 사람이 한 번만 쓰도록 묶여 있다 — cp_once)
  'CREATE TABLE IF NOT EXISTS cp_point_offers(offer TEXT PRIMARY KEY, store TEXT NOT NULL, created INTEGER NOT NULL)',
  // 매장이 수납 확인 때 적은 카드 승인번호 끝 4자리(카드 결제만).
  'CREATE TABLE IF NOT EXISTS cp_order_proofs(order_id TEXT PRIMARY KEY, approval TEXT NOT NULL, actor TEXT NOT NULL, at INTEGER NOT NULL)',
];
export const STAMP_EXCLUDE = 'o.id NOT IN (SELECT offer FROM cp_point_offers)';
/** 한국 시간 이번 달 1일 0시(ms). */
export function monthStart(now) {
  const k = new Date(now + 9 * 3600000);
  return Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - 9 * 3600000;
}
const STORE_BP = (col) => `COALESCE((SELECT bp FROM cp_point_store_bp WHERE store=${col}),(SELECT rate*100 FROM cp_point_stores WHERE store=${col}))`;
const PROGRAM = 'cheonggye';
const bpOk = (v, max) => Number.isInteger(v) && v >= 0 && v <= max && v % 50 === 0;
const won = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
export const isPointAction = (a) => a === 'points_program' || a === 'points_store' || a === 'points_extra';
const EARNED = "('earn','reverse','bonus','unbonus')"; // 적립(기본+추가)과 그 되돌림

export async function program(db) {
  return (await db.prepare('SELECT * FROM cp_point_rules WHERE id=?').bind(PROGRAM).all()).results?.[0] || { ...RULE_DEFAULTS };
}
/** 적립액(10원 단위 내림): 가게 비율은 (전체 상한 − 상인회 비율)을 넘지 않는다. */
export function split(base, storeBp, cgmaBp, totalBp = RULE_DEFAULTS.total_bp) {
  const c = Math.min(cgmaBp, totalBp), st = Math.max(0, Math.min(storeBp, totalBp - c));
  return { store_part: unit((base * st) / 10000, EARN_UNIT), cgma_part: unit((base * c) / 10000, EARN_UNIT) };
}
/** 한 손님 월 적립 상한: 남은 만큼만, 상인회·가게 비율대로 줄인다. */
export function capParts(parts, remaining) {
  const total = parts.store_part + parts.cgma_part;
  if (remaining <= 0) return { store_part: 0, cgma_part: 0 };
  if (total <= remaining) return parts;
  const cgma = unit((remaining * parts.cgma_part) / total, EARN_UNIT);
  return { store_part: unit(remaining, EARN_UNIT) - cgma, cgma_part: cgma };
}

/** 매장이 수납 확인으로 완료한 거래 1건에 적립. 프로그램이 꺼져 있으면 아무것도 하지 않는다. */
export async function earn(db, orderId, now) {
  const p = await program(db);
  if (!p.enabled) return null;
  const o = (await db.prepare(`SELECT r.id,r.buyer,r.gross,o.discount,o.store,${STORE_BP('o.store')} rate,
    COALESCE((SELECT bp FROM cp_point_store_extra WHERE store=o.store),0) extra,
    COALESCE((SELECT store_amt+cgma_amt FROM cp_point_holds WHERE order_id=r.id),0) used
    FROM cp_orders r JOIN cp_offers o ON o.id=r.offer JOIN cp_stores s ON s.id=o.store WHERE r.id=? AND r.state='done' AND s.state!='practice'`).bind(orderId).all()).results?.[0];
  if (!o) return null;
  // 적립금으로 낸 부분에는 다시 적립하지 않는다(실제로 낸 돈 기준).
  const base = Math.max(0, Number(o.gross) - Number(o.discount) - Number(o.used));
  // 가게 추가 적립(가게 단독 부담, 월 상한 밖).
  const bonus = unit((base * Math.min(Number(o.extra), EXTRA_MAX_BP)) / 10000, EARN_UNIT);
  if (bonus > 0) await db.prepare('INSERT OR IGNORE INTO cp_points VALUES(?,?,?,?,?,?,?,?)').bind(o.id, 'bonus', o.buyer, o.store, base, bonus, 0, now).run();
  // 기본 적립: 가게가 참여했을 때만, 비율은 상인회가 정한 가게 기본 몫 + 상인회 몫(2026-12-30·31 회장 결정).
  if (!(Number(o.rate) > 0)) return bonus ? { store_part: 0, cgma_part: 0, bonus } : null;
  const raw = split(base, Number(p.store_default_bp), Number(p.cgma_bp), Number(p.total_bp));
  const got = (await db.prepare(`SELECT COALESCE(SUM(store_part+cgma_part),0) n FROM cp_points WHERE uid=? AND kind IN ('earn','reverse') AND at>=?`).bind(o.buyer, monthStart(now)).all()).results?.[0]?.n || 0;
  const parts = capParts(raw, Number(p.earn_month_cap) - Number(got));
  if (!parts.store_part && !parts.cgma_part) return bonus ? { store_part: 0, cgma_part: 0, bonus } : null;
  await db.prepare('INSERT OR IGNORE INTO cp_points VALUES(?,?,?,?,?,?,?,?)')
    .bind(o.id, 'earn', o.buyer, o.store, base, parts.store_part, parts.cgma_part, now).run();
  return { ...parts, bonus };
}
/** 한 거래에서 아직 남은 kind 합계를 back으로 모두 되돌린다(일부 환불로 이미 되돌린 만큼은 뺀다). */
const undo = (db, id, kind, back, now) => db.prepare(`INSERT OR IGNORE INTO cp_points SELECT ?,?,uid,store,-SUM(base),-SUM(store_part),-SUM(cgma_part),? FROM cp_points
  WHERE ${PIECES} AND kind IN (?,?) GROUP BY uid,store HAVING SUM(store_part+cgma_part)!=0`).bind(id, back, now, id, id, id, kind, back).run();
/** 환불 기록된 거래의 적립을 남은 금액만큼 되돌린다(적립이 있었을 때만). */
export async function reverse(db, orderId, now) {
  await undo(db, orderId, 'earn', 'reverse', now);
  await undo(db, orderId, 'bonus', 'unbonus', now);
}
/** 일부 환불 n번째: 적립은 남은 결제액(cash) 비율로 줄이고, 쓴 적립금 중 back 만큼을 손님에게 돌려준다(상인회분 먼저). */
export async function adjustPartial(db, orderId, n, cash, back, now) {
  const rows = (await db.prepare(`SELECT * FROM cp_points WHERE ${PIECES}`).bind(orderId, orderId, orderId).all()).results || [];
  const sum = (kinds, k) => rows.filter((r) => kinds.includes(r.kind)).reduce((a, r) => a + Number(r[k]), 0);
  const add = (kind, r, base, st, cg) => db.prepare('INSERT OR IGNORE INTO cp_points VALUES(?,?,?,?,?,?,?,?)').bind(`${orderId}#${n}`, kind, r.uid, r.store, base, st, cg, now).run();
  for (const [kind, undoKind] of [['earn', 'reverse'], ['bonus', 'unbonus']]) {
    const first = rows.find((r) => r.kind === kind);
    if (!first || !(first.base > 0)) continue;
    const cut = (k) => Math.max(0, sum([kind, undoKind], k) - unit((Number(first[k]) * cash) / first.base, EARN_UNIT));
    const st = cut('store_part'), cg = cut('cgma_part');
    if (st + cg > 0) await add(undoKind, first, cash - sum([kind, undoKind], 'base'), -st, -cg);
  }
  const use = rows.find((r) => r.kind === 'use');
  if (use && back > 0) {
    const cg = Math.min(back, -sum(['use', 'unuse'], 'cgma_part')), st = Math.min(back - cg, -sum(['use', 'unuse'], 'store_part'));
    if (st + cg > 0) await add('unuse', use, 0, st, cg);
  }
}

/**
 * 손님 지갑: 적립(earn)을 1년짜리 묶음으로 보고, 사용(use)은 오래된 묶음부터 차감한다.
 * 환불로 되돌린 적립(reverse)은 그 거래 묶음에서 빼고, 사용 취소(unuse)는 새 1년 묶음으로 돌려준다.
 * 반환: { cgma, stores: { storeId: 금액 }, expiring: { at, amount } | null } — 쿠폰을 잡아 둔 사용분은 아직 빼지 않은 값.
 */
export function walletFrom(rows, now) {
  const lots = []; // { bucket, order, amount, expires }
  const alive = (t) => lots.filter((l) => l.amount > 0 && l.expires > t);
  const take = (bucket, amount, t) => {
    let left = amount;
    for (const l of alive(t).filter((x) => x.bucket === bucket).sort((a, b) => a.expires - b.expires)) {
      const d = Math.min(l.amount, left); l.amount -= d; left -= d; if (!left) break;
    }
  };
  for (const r of [...rows].sort((a, b) => a.at - b.at || ((a.kind === 'earn' || a.kind === 'bonus') ? -1 : 1))) {
    const parts = [['cgma', Number(r.cgma_part)], [`s:${r.store}`, Number(r.store_part)]];
    for (const [bucket, v] of parts) {
      if (!v) continue;
      if (r.kind === 'earn' || r.kind === 'bonus' || r.kind === 'unuse') lots.push({ bucket, order: r.order_id, amount: v, expires: r.at + POINT_LIFE_MS });
      else if (r.kind === 'reverse' || r.kind === 'unbonus') {
        const lot = lots.find((l) => l.bucket === bucket && l.order === String(r.order_id).split('#')[0]);
        const back = Math.min(lot ? lot.amount : 0, -v);
        if (lot) lot.amount -= back;
        if (-v > back) take(bucket, -v - back, r.at); // 이미 쓴 적립을 되돌리면 남은 적립에서 뺀다
      } else if (r.kind === 'use') take(bucket, -v, r.at);
    }
  }
  const live = alive(now), out = { cgma: 0, stores: {}, expiring: null };
  for (const l of live) {
    if (l.bucket === 'cgma') out.cgma += l.amount; else out.stores[l.bucket.slice(2)] = (out.stores[l.bucket.slice(2)] || 0) + l.amount;
  }
  const soon = live.sort((a, b) => a.expires - b.expires)[0];
  if (soon) out.expiring = { at: soon.expires, amount: live.filter((l) => l.expires - soon.expires < 31 * 86400000).reduce((a, l) => a + l.amount, 0) };
  return out;
}
/** 지금 쓸 수 있는 금액(잡아 둔 쿠폰의 사용분과, 완료됐지만 아직 확정 기록이 없는 사용분을 뺀 값). */
export async function wallet(all, uid, now) {
  const w = walletFrom(await all('SELECT order_id,kind,store,store_part,cgma_part,at FROM cp_points WHERE uid=?', uid), now);
  for (const h of await all(`SELECT h.store,h.store_amt,h.cgma_amt FROM cp_point_holds h JOIN cp_orders r ON r.id=h.order_id WHERE h.uid=? AND (r.state IN ${WAITING}
    OR (r.state='done' AND NOT EXISTS(SELECT 1 FROM cp_points x WHERE x.order_id=h.order_id AND x.kind='use')))`, uid)) {
    w.cgma = Math.max(0, w.cgma - Number(h.cgma_amt));
    if (h.store_amt) w.stores[h.store] = Math.max(0, (w.stores[h.store] || 0) - Number(h.store_amt));
  }
  return w;
}
/** 이 매장에서 이번 결제에 쓸 수 있는 최대 금액과 나눔(매장분 먼저). */
export function plan(w, store, base, want, storeLeft = Infinity) {
  const cap = Math.floor((Math.max(0, base) * POINT_USE_CAP) / 100);
  const max = unit(Math.max(0, Math.min(cap, (w.stores[store] || 0) + w.cgma, storeLeft)), USE_UNIT);
  const use = Math.min(want, max);
  const store_amt = Math.min(use, w.stores[store] || 0);
  return { cap, max, store_amt, cgma_amt: use - store_amt };
}
/** 쿠폰을 잡기 전에 확인: 요청한 사용액이 가능한지. 가능하면 나눔을 돌려준다. */
export async function checkUse(all, check, { uid, offer, gross, want, now }) {
  const o = (await all('SELECT store,discount FROM cp_offers WHERE id=?', offer))[0];
  check(o, '쿠폰을 찾을 수 없습니다.');
  check(want % USE_UNIT === 0, `적립금은 ${USE_UNIT}원 단위로 쓸 수 있습니다.`);
  const left = await storeLeft(all, o.store, now);
  const p = plan(await wallet(all, uid, now), o.store, Number(gross) - Number(o.discount), want, left);
  check(p.store_amt + p.cgma_amt === want, `이 매장에서 지금 쓸 수 있는 적립금은 ${p.max.toLocaleString('ko-KR')}원입니다. (결제액의 ${POINT_USE_CAP}%까지, 이 매장 이번 달 남은 사용 한도 ${Math.max(0, left).toLocaleString('ko-KR')}원)`);
  return { store: o.store, ...p };
}
/** 한 가게의 이번 달 적립금 사용 한도 중 남은 금액(확정 사용 + 잡아 둔 사용분을 뺀 값). */
export async function storeLeft(all, store, now) {
  const p = (await all('SELECT use_store_month_cap FROM cp_point_rules WHERE id=?', PROGRAM))[0] || RULE_DEFAULTS;
  const since = monthStart(now);
  const used = (await all(`SELECT COALESCE(-SUM(store_part+cgma_part),0) n FROM cp_points WHERE store=? AND kind IN ('use','unuse') AND at>=?`, store, since))[0]?.n || 0;
  const held = (await all(`SELECT COALESCE(SUM(h.store_amt+h.cgma_amt),0) n FROM cp_point_holds h JOIN cp_orders r ON r.id=h.order_id WHERE h.store=? AND h.created>=?
    AND (r.state IN ${WAITING} OR (r.state='done' AND NOT EXISTS(SELECT 1 FROM cp_points x WHERE x.order_id=h.order_id AND x.kind='use')))`, store, since))[0]?.n || 0;
  return Number(p.use_store_month_cap) - Number(used) - Number(held);
}
/** 쿠폰 없이 적립만 하는 계산대 거래용 숨은 쿠폰(거래마다 1장, 할인 0원, 하루 뒤 만료). */
export async function stampOffer({ sql, all, check }, store, now) {
  const p = (await all('SELECT enabled FROM cp_point_rules WHERE id=?', PROGRAM))[0];
  check(p?.enabled, '지금은 적립을 쉬고 있습니다.');
  const s = (await all("SELECT id FROM cp_stores WHERE id=? AND state='active'", store))[0];
  check(s, '이용 중인 매장이 아닙니다.');
  const id = crypto.randomUUID();
  await sql('INSERT INTO cp_point_offers(offer,store,created) VALUES(?,?,?)', id, store, now).run();
  await sql(`INSERT INTO cp_offers(id,store,title,minimum,discount,stock,expires) VALUES(?,?,?,1,0,1,?)`, id, store, STAMP_TITLE, now + 86400000).run();
  return id;
}
export async function hold(db, { orderId, uid, store, store_amt, cgma_amt, now }) {
  await db.prepare('INSERT INTO cp_point_holds VALUES(?,?,?,?,?,?)').bind(orderId, uid, store, store_amt, cgma_amt, now).run();
}
/** 수납 확인 완료: 잡아 둔 사용분을 확정(상인회분은 상인회가 그 매장에 정산할 금액). */
export async function confirmUse(db, orderId, now) {
  await db.prepare(`INSERT OR IGNORE INTO cp_points SELECT h.order_id,'use',h.uid,h.store,0,-h.store_amt,-h.cgma_amt,?
    FROM cp_point_holds h JOIN cp_orders r ON r.id=h.order_id WHERE h.order_id=? AND r.state='done' AND h.store_amt+h.cgma_amt>0`).bind(now, orderId).run();
}
/** 환불 기록: 쓴 적립금 중 아직 돌려주지 않은 만큼을 손님에게 돌려준다(새 1년). */
export async function undoUse(db, orderId, now) {
  await undo(db, orderId, 'use', 'unuse', now);
}

export async function readPoints(all, { uid, member, manager }, now) {
  const p = (await all('SELECT * FROM cp_point_rules WHERE id=?', PROGRAM))[0] || { ...RULE_DEFAULTS };
  const since = monthStart(now);
  const monthEarned = (await all(`SELECT COALESCE(SUM(store_part+cgma_part),0) n FROM cp_points WHERE uid=? AND kind IN ('earn','reverse') AND at>=?`, uid, since))[0]?.n || 0;
  const mine = await all(`SELECT x.order_id,x.kind,x.base,x.store_part,x.cgma_part,x.at,s.name FROM cp_points x JOIN cp_stores s ON s.id=x.store WHERE x.uid=? ORDER BY x.at DESC LIMIT 50`, uid);
  const w = await wallet(all, uid, now), names = Object.fromEntries((await all('SELECT id,name FROM cp_stores')).map((r) => [r.id, r.name]));
  const own = Object.entries(w.stores).filter(([, v]) => v > 0).map(([id, amount]) => ({ id, name: names[id] || '매장', amount }));
  const out = {
    points: {
      enabled: Boolean(p.enabled), cgmaBp: Number(p.cgma_bp), storeDefaultBp: Number(p.store_default_bp), totalBp: Number(p.total_bp),
      earnCap: Number(p.earn_month_cap), storeUseCap: Number(p.use_store_month_cap), monthEarned: Number(monthEarned),
      useCap: POINT_USE_CAP, lifeDays: 365,
      balance: w.cgma + own.reduce((a, x) => a + x.amount, 0), fromStores: own.reduce((a, x) => a + x.amount, 0), fromCgma: w.cgma,
      wallet: { cgma: w.cgma, stores: w.stores }, storeWallets: own, expiring: w.expiring, history: mine,
      stores: member ? await all(`SELECT s.id,s.name,${STORE_BP('s.id')} bp,COALESCE((SELECT bp FROM cp_point_store_extra WHERE store=s.id),0) extra,
        (SELECT COALESCE(-SUM(store_part+cgma_part),0) FROM cp_points WHERE store=s.id AND kind IN ('use','unuse') AND at>=${since}) month_used,
        (SELECT COALESCE(SUM(store_part),0) FROM cp_points WHERE store=s.id AND kind IN ${EARNED}) given,
        (SELECT COALESCE(-SUM(cgma_part),0) FROM cp_points WHERE store=s.id AND kind IN ('use','unuse')) cgma_used
        FROM cp_stores s WHERE s.owner=? AND s.state!='practice'`, uid) : [],
    },
  };
  if (manager) {
    const since = new Date(now); since.setMonth(since.getMonth() - 11, 1); since.setHours(0, 0, 0, 0);
    // 상인회 부담 장부: 매장별·월별 합계(사용 시 정산 기준). 돈을 옮기지 않는다.
    out.points.ledger = await all(`SELECT s.name,strftime('%Y-%m',x.at/1000,'unixepoch','+9 hours') month,COUNT(DISTINCT CASE WHEN x.kind IN ('earn','bonus') THEN x.order_id END) n,SUM(CASE WHEN x.kind IN ('earn','reverse') THEN x.base ELSE 0 END) base,
      SUM(CASE WHEN x.kind IN ${EARNED} THEN x.store_part ELSE 0 END) store_part,SUM(CASE WHEN x.kind IN ('bonus','unbonus') THEN x.store_part ELSE 0 END) bonus_part,SUM(CASE WHEN x.kind IN ('earn','reverse') THEN x.cgma_part ELSE 0 END) cgma_part,
      -SUM(CASE WHEN x.kind IN ('use','unuse') THEN x.cgma_part ELSE 0 END) cgma_used,-SUM(CASE WHEN x.kind IN ('use','unuse') THEN x.store_part ELSE 0 END) store_used
      FROM cp_points x JOIN cp_stores s ON s.id=x.store WHERE x.at>=? GROUP BY s.name,month ORDER BY month DESC,s.name`, since.getTime());
  }
  return out;
}

export async function pointAction({ sql, one, check }, user, b, now) {
  if (b.action === 'points_program') {
    check(user.manager && b.verified === true, '상인회 담당자 확인이 필요합니다.', 403);
    const total = RULE_DEFAULTS.total_bp;
    check([true, false].includes(b.enabled) && bpOk(b.cgma_bp, total) && bpOk(b.store_default_bp, total - b.cgma_bp), `비율은 0.5% 단위로, 상인회+가게가 ${total / 100}%를 넘지 않게 정해 주세요.`);
    check(won(b.earn_month_cap, 1000000) && won(b.use_store_month_cap, 100000000), '한도 금액을 확인해 주세요.');
    await one(`INSERT INTO cp_point_rules VALUES(?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,cgma_bp=excluded.cgma_bp,store_default_bp=excluded.store_default_bp,total_bp=excluded.total_bp,
      earn_month_cap=excluded.earn_month_cap,use_store_month_cap=excluded.use_store_month_cap,actor=excluded.actor,changed=excluded.changed`,
      PROGRAM, b.enabled ? 1 : 0, b.cgma_bp, b.store_default_bp, total, b.earn_month_cap, b.use_store_month_cap, user.uid, now);
  } else if (b.action === 'points_store') {
    // 기본 적립 참여 여부만 가게가 고른다(비율은 상인회가 정함). 예전 화면의 bp 값도 참여로 읽는다.
    check(user.member, '상인회 회원 권한이 필요합니다.', 403);
    const join = typeof b.join === 'boolean' ? b.join : Number(b.bp) > 0;
    check(typeof b.store === 'string' && /^[\w-]{8,64}$/.test(b.store));
    await one(`INSERT INTO cp_point_store_bp(store,bp,actor,changed) SELECT id,?,?,? FROM cp_stores WHERE id=? AND owner=? AND state!='practice'
      ON CONFLICT(store) DO UPDATE SET bp=excluded.bp,actor=excluded.actor,changed=excluded.changed`, join ? 1 : 0, user.uid, now, b.store, user.uid);
  } else {
    // 가게 추가 적립: 가게가 단독 부담하는 비율(0~10%, 0.5% 단위).
    check(user.member, '상인회 회원 권한이 필요합니다.', 403);
    check(bpOk(b.bp, EXTRA_MAX_BP), `추가 적립은 0.5% 단위로 ${EXTRA_MAX_BP / 100}%까지 정할 수 있습니다.`);
    check(typeof b.store === 'string' && /^[\w-]{8,64}$/.test(b.store));
    await one(`INSERT INTO cp_point_store_extra(store,bp,actor,changed) SELECT id,?,?,? FROM cp_stores WHERE id=? AND owner=? AND state!='practice'
      ON CONFLICT(store) DO UPDATE SET bp=excluded.bp,actor=excluded.actor,changed=excluded.changed`, b.bp, user.uid, now, b.store, user.uid);
  }
  return { ok: true };
}
