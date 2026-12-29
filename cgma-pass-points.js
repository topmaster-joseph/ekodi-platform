// 청계패스 적립금(2단계, 2026-12-29 회장 지시: 「상가 5% + 상인회 5%, 상인회와 개별 상가 모두 부담할 수 있게」).
// - 매장이 「수납 확인」으로 완료한 거래의 실제 결제액(주문액 − 할인액)에 적립한다. 환불 기록 시 같은 만큼 되돌린다.
// - 부담은 둘로 나눠 기록한다: 매장 부담(매장이 스스로 정한 비율) + 상인회 부담(상인회 담당자가 정한 비율).
// - 돈을 맡거나 옮기지 않는다. 적립금은 현금으로 바꿀 수 없는 할인 전용 기록이며, 상인회 부담분은 사용 시 정산할 기준 장부다.
// - 처음 배포 상태는 「꺼짐」. 상인회 담당자가 비율을 확인하고 켜야 적립이 시작된다(상인회 비용이 생기는 결정).
export const POINT_MAX_RATE = 10; // 매장·상인회 각각 최대 10%
// 3단계 사용(2026-12-29 회장 결정): 상인회 적립분은 모든 정회원 매장, 매장 적립분은 적립해 준 매장에서만.
// 유효기간 적립일부터 1년, 한 번에 (주문액−할인액)의 50%까지. 같은 매장에서는 그 매장 적립분을 먼저 쓴다.
export const POINT_LIFE_MS = 365 * 86400000;
export const POINT_USE_CAP = 50; // %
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
];
const PROGRAM = 'cheonggye';
const rate = (v) => Number.isInteger(v) && v >= 0 && v <= POINT_MAX_RATE;
export const isPointAction = (a) => a === 'points_program' || a === 'points_store';

export async function program(db) {
  return (await db.prepare('SELECT enabled,cgma_rate,store_default FROM cp_point_program WHERE id=?').bind(PROGRAM).all()).results?.[0]
    || { enabled: 0, cgma_rate: 5, store_default: 5 };
}
/** 적립액: 원 단위 내림. 매장 부담·상인회 부담을 따로 계산한다. */
export function split(base, storeRate, cgmaRate) {
  return { store_part: Math.floor((base * storeRate) / 100), cgma_part: Math.floor((base * cgmaRate) / 100) };
}

/** 매장이 수납 확인으로 완료한 거래 1건에 적립. 프로그램이 꺼져 있으면 아무것도 하지 않는다. */
export async function earn(db, orderId, now) {
  const p = await program(db);
  if (!p.enabled) return null;
  const o = (await db.prepare(`SELECT r.id,r.buyer,r.gross,o.discount,o.store,(SELECT rate FROM cp_point_stores WHERE store=o.store) rate,
    COALESCE((SELECT store_amt+cgma_amt FROM cp_point_holds WHERE order_id=r.id),0) used
    FROM cp_orders r JOIN cp_offers o ON o.id=r.offer WHERE r.id=? AND r.state='done'`).bind(orderId).all()).results?.[0];
  if (!o) return null;
  // 적립금으로 낸 부분에는 다시 적립하지 않는다(실제로 낸 돈 기준).
  const base = Math.max(0, Number(o.gross) - Number(o.discount) - Number(o.used));
  const parts = split(base, o.rate == null ? 0 : Number(o.rate), Number(p.cgma_rate));
  if (!parts.store_part && !parts.cgma_part) return null;
  await db.prepare('INSERT OR IGNORE INTO cp_points VALUES(?,?,?,?,?,?,?,?)')
    .bind(o.id, 'earn', o.buyer, o.store, base, parts.store_part, parts.cgma_part, now).run();
  return parts;
}
/** 환불 기록된 거래의 적립을 같은 금액만큼 되돌린다(적립이 있었을 때만). */
export async function reverse(db, orderId, now) {
  await db.prepare(`INSERT OR IGNORE INTO cp_points SELECT order_id,'reverse',uid,store,-base,-store_part,-cgma_part,? FROM cp_points WHERE order_id=? AND kind='earn'`)
    .bind(now, orderId).run();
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
  for (const r of [...rows].sort((a, b) => a.at - b.at || (a.kind === 'earn' ? -1 : 1))) {
    const parts = [['cgma', Number(r.cgma_part)], [`s:${r.store}`, Number(r.store_part)]];
    for (const [bucket, v] of parts) {
      if (!v) continue;
      if (r.kind === 'earn' || r.kind === 'unuse') lots.push({ bucket, order: r.order_id, amount: v, expires: r.at + POINT_LIFE_MS });
      else if (r.kind === 'reverse') {
        const lot = lots.find((l) => l.bucket === bucket && l.order === r.order_id);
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
export function plan(w, store, base, want) {
  const cap = Math.floor((Math.max(0, base) * POINT_USE_CAP) / 100);
  const max = Math.min(cap, (w.stores[store] || 0) + w.cgma);
  const use = Math.min(want, max);
  const store_amt = Math.min(use, w.stores[store] || 0);
  return { cap, max, store_amt, cgma_amt: use - store_amt };
}
/** 쿠폰을 잡기 전에 확인: 요청한 사용액이 가능한지. 가능하면 나눔을 돌려준다. */
export async function checkUse(all, check, { uid, offer, gross, want, now }) {
  const o = (await all('SELECT store,discount FROM cp_offers WHERE id=?', offer))[0];
  check(o, '쿠폰을 찾을 수 없습니다.');
  const p = plan(await wallet(all, uid, now), o.store, Number(gross) - Number(o.discount), want);
  check(p.store_amt + p.cgma_amt === want, `이 매장에서 지금 쓸 수 있는 적립금은 ${p.max.toLocaleString('ko-KR')}원입니다. (결제액의 ${POINT_USE_CAP}%까지)`);
  return { store: o.store, ...p };
}
export async function hold(db, { orderId, uid, store, store_amt, cgma_amt, now }) {
  await db.prepare('INSERT INTO cp_point_holds VALUES(?,?,?,?,?,?)').bind(orderId, uid, store, store_amt, cgma_amt, now).run();
}
/** 수납 확인 완료: 잡아 둔 사용분을 확정(상인회분은 상인회가 그 매장에 정산할 금액). */
export async function confirmUse(db, orderId, now) {
  await db.prepare(`INSERT OR IGNORE INTO cp_points SELECT h.order_id,'use',h.uid,h.store,0,-h.store_amt,-h.cgma_amt,?
    FROM cp_point_holds h JOIN cp_orders r ON r.id=h.order_id WHERE h.order_id=? AND r.state='done' AND h.store_amt+h.cgma_amt>0`).bind(now, orderId).run();
}
/** 환불 기록: 쓴 적립금을 손님에게 돌려준다(새 1년). */
export async function undoUse(db, orderId, now) {
  await db.prepare(`INSERT OR IGNORE INTO cp_points SELECT order_id,'unuse',uid,store,0,-store_part,-cgma_part,? FROM cp_points WHERE order_id=? AND kind='use'`).bind(now, orderId).run();
}

export async function readPoints(all, { uid, member, manager }, now) {
  const p = (await all('SELECT enabled,cgma_rate,store_default FROM cp_point_program WHERE id=?', PROGRAM))[0] || { enabled: 0, cgma_rate: 5, store_default: 5 };
  const mine = await all(`SELECT x.order_id,x.kind,x.base,x.store_part,x.cgma_part,x.at,s.name FROM cp_points x JOIN cp_stores s ON s.id=x.store WHERE x.uid=? ORDER BY x.at DESC LIMIT 50`, uid);
  const w = await wallet(all, uid, now), names = Object.fromEntries((await all('SELECT id,name FROM cp_stores')).map((r) => [r.id, r.name]));
  const own = Object.entries(w.stores).filter(([, v]) => v > 0).map(([id, amount]) => ({ id, name: names[id] || '매장', amount }));
  const out = {
    points: {
      enabled: Boolean(p.enabled), cgmaRate: Number(p.cgma_rate), storeDefault: Number(p.store_default), max: POINT_MAX_RATE,
      useCap: POINT_USE_CAP, lifeDays: 365,
      balance: w.cgma + own.reduce((a, x) => a + x.amount, 0), fromStores: own.reduce((a, x) => a + x.amount, 0), fromCgma: w.cgma,
      wallet: { cgma: w.cgma, stores: w.stores }, storeWallets: own, expiring: w.expiring, history: mine,
      stores: member ? await all(`SELECT s.id,s.name,(SELECT rate FROM cp_point_stores WHERE store=s.id) rate,
        (SELECT COALESCE(SUM(store_part),0) FROM cp_points WHERE store=s.id AND kind IN ('earn','reverse')) given,
        (SELECT COALESCE(-SUM(cgma_part),0) FROM cp_points WHERE store=s.id AND kind IN ('use','unuse')) cgma_used
        FROM cp_stores s WHERE s.owner=?`, uid) : [],
    },
  };
  if (manager) {
    const since = new Date(now); since.setMonth(since.getMonth() - 11, 1); since.setHours(0, 0, 0, 0);
    // 상인회 부담 장부: 매장별·월별 합계(사용 시 정산 기준). 돈을 옮기지 않는다.
    out.points.ledger = await all(`SELECT s.name,strftime('%Y-%m',x.at/1000,'unixepoch','+9 hours') month,SUM(x.kind IN ('earn','reverse')) n,SUM(x.base) base,
      SUM(CASE WHEN x.kind IN ('earn','reverse') THEN x.store_part ELSE 0 END) store_part,SUM(CASE WHEN x.kind IN ('earn','reverse') THEN x.cgma_part ELSE 0 END) cgma_part,
      -SUM(CASE WHEN x.kind IN ('use','unuse') THEN x.cgma_part ELSE 0 END) cgma_used,-SUM(CASE WHEN x.kind IN ('use','unuse') THEN x.store_part ELSE 0 END) store_used
      FROM cp_points x JOIN cp_stores s ON s.id=x.store WHERE x.at>=? GROUP BY s.name,month ORDER BY month DESC,s.name`, since.getTime());
  }
  return out;
}

export async function pointAction({ sql, one, check }, user, b, now) {
  if (b.action === 'points_program') {
    check(user.manager && b.verified === true, '상인회 담당자 확인이 필요합니다.', 403);
    check(rate(b.cgma_rate) && rate(b.store_default) && [true, false].includes(b.enabled), '비율은 0~10% 사이 정수로 정해 주세요.');
    await one(`INSERT INTO cp_point_program(id,enabled,cgma_rate,store_default,actor,changed) VALUES(?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,cgma_rate=excluded.cgma_rate,store_default=excluded.store_default,actor=excluded.actor,changed=excluded.changed`,
      PROGRAM, b.enabled ? 1 : 0, b.cgma_rate, b.store_default, user.uid, now);
  } else {
    check(user.member, '상인회 회원 권한이 필요합니다.', 403);
    check(rate(b.rate), '비율은 0~10% 사이 정수로 정해 주세요.');
    check(typeof b.store === 'string' && /^[\w-]{8,64}$/.test(b.store));
    await one(`INSERT INTO cp_point_stores(store,rate,actor,changed) SELECT id,?,?,? FROM cp_stores WHERE id=? AND owner=?
      ON CONFLICT(store) DO UPDATE SET rate=excluded.rate,actor=excluded.actor,changed=excluded.changed`, b.rate, user.uid, now, b.store, user.uid);
  }
  return { ok: true };
}
