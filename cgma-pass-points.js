// 청계패스 적립금(2단계, 2026-12-29 회장 지시: 「상가 5% + 상인회 5%, 상인회와 개별 상가 모두 부담할 수 있게」).
// - 매장이 「수납 확인」으로 완료한 거래의 실제 결제액(주문액 − 할인액)에 적립한다. 환불 기록 시 같은 만큼 되돌린다.
// - 부담은 둘로 나눠 기록한다: 매장 부담(매장이 스스로 정한 비율) + 상인회 부담(상인회 담당자가 정한 비율).
// - 돈을 맡거나 옮기지 않는다. 적립금은 현금으로 바꿀 수 없는 할인 전용 기록이며, 상인회 부담분은 사용 시 정산할 기준 장부다.
// - 처음 배포 상태는 「꺼짐」. 상인회 담당자가 비율을 확인하고 켜야 적립이 시작된다(상인회 비용이 생기는 결정).
export const POINT_MAX_RATE = 10; // 매장·상인회 각각 최대 10%
export const pointTables = [
  "CREATE TABLE IF NOT EXISTS cp_point_program(id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, cgma_rate INTEGER NOT NULL DEFAULT 5, store_default INTEGER NOT NULL DEFAULT 5, actor TEXT NOT NULL DEFAULT '', changed INTEGER NOT NULL DEFAULT 0)",
  'CREATE TABLE IF NOT EXISTS cp_point_stores(store TEXT PRIMARY KEY, rate INTEGER NOT NULL, actor TEXT NOT NULL, changed INTEGER NOT NULL)',
  // kind: earn(적립) · reverse(환불로 되돌림). 거래 하나에 각각 한 번만.
  'CREATE TABLE IF NOT EXISTS cp_points(order_id TEXT NOT NULL, kind TEXT NOT NULL, uid TEXT NOT NULL, store TEXT NOT NULL, base INTEGER NOT NULL, store_part INTEGER NOT NULL, cgma_part INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(order_id,kind))',
  'CREATE INDEX IF NOT EXISTS cp_points_uid ON cp_points(uid,at)',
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
  const o = (await db.prepare(`SELECT r.id,r.buyer,r.gross,o.discount,o.store,(SELECT rate FROM cp_point_stores WHERE store=o.store) rate
    FROM cp_orders r JOIN cp_offers o ON o.id=r.offer WHERE r.id=? AND r.state='done'`).bind(orderId).all()).results?.[0];
  if (!o) return null;
  const base = Math.max(0, Number(o.gross) - Number(o.discount));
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

export async function readPoints(all, { uid, member, manager }, now) {
  const p = (await all('SELECT enabled,cgma_rate,store_default FROM cp_point_program WHERE id=?', PROGRAM))[0] || { enabled: 0, cgma_rate: 5, store_default: 5 };
  const mine = await all(`SELECT x.order_id,x.kind,x.base,x.store_part,x.cgma_part,x.at,s.name FROM cp_points x JOIN cp_stores s ON s.id=x.store WHERE x.uid=? ORDER BY x.at DESC LIMIT 50`, uid);
  const total = (await all('SELECT COALESCE(SUM(store_part),0) s,COALESCE(SUM(cgma_part),0) c FROM cp_points WHERE uid=?', uid))[0] || { s: 0, c: 0 };
  const out = {
    points: {
      enabled: Boolean(p.enabled), cgmaRate: Number(p.cgma_rate), storeDefault: Number(p.store_default), max: POINT_MAX_RATE,
      balance: Number(total.s) + Number(total.c), fromStores: Number(total.s), fromCgma: Number(total.c), history: mine,
      stores: member ? await all(`SELECT s.id,s.name,(SELECT rate FROM cp_point_stores WHERE store=s.id) rate,
        (SELECT COALESCE(SUM(store_part),0) FROM cp_points WHERE store=s.id) given FROM cp_stores s WHERE s.owner=?`, uid) : [],
    },
  };
  if (manager) {
    const since = new Date(now); since.setMonth(since.getMonth() - 11, 1); since.setHours(0, 0, 0, 0);
    // 상인회 부담 장부: 매장별·월별 합계(사용 시 정산 기준). 돈을 옮기지 않는다.
    out.points.ledger = await all(`SELECT s.name,strftime('%Y-%m',x.at/1000,'unixepoch','+9 hours') month,COUNT(*) n,SUM(x.base) base,SUM(x.store_part) store_part,SUM(x.cgma_part) cgma_part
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
