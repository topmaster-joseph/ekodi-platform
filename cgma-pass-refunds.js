// 청계패스 취소·환불(2026-12-31 회장 지시): 손님의 취소 요청과 일부 환불 기록.
// 돈은 매장이 원래 결제수단으로 돌려주고, 여기에는 사실만 남긴다.
// 일부 환불 기준: 남은 주문액이 쿠폰 최소 주문액 이상이면 할인 유지, 못 미치면 할인액을 빼고 환불한다(지원금도 정산에서 뺀다).
// 할인을 빼면 손님이 오히려 더 내야 하는 경우는 일부 환불을 막고, 전체 환불 뒤 다시 결제하게 한다.
export const ASK_MS = 90 * 86400000;
const ASK_TIMES = 3;
export const refundTables = [
  // 거래 한 건의 누적 일부 환불. withdrawn=1 이면 할인(과 지원금)이 취소된 거래다.
  'CREATE TABLE IF NOT EXISTS cp_partials(order_id TEXT PRIMARY KEY, cancelled INTEGER NOT NULL, refunded INTEGER NOT NULL, withdrawn INTEGER NOT NULL, points_back INTEGER NOT NULL, times INTEGER NOT NULL, by_uid TEXT NOT NULL, noted INTEGER NOT NULL)',
  // ask: open(매장 확인 전) · done(환불 기록됨) · declined(매장이 답변) · withdrawn(손님이 거둠). amount 0 = 전체.
  'CREATE TABLE IF NOT EXISTS cp_refund_asks(order_id TEXT PRIMARY KEY, ask TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT NOT NULL, reply TEXT NOT NULL, times INTEGER NOT NULL, asked INTEGER NOT NULL)',
  "CREATE INDEX IF NOT EXISTS cp_asks_open ON cp_refund_asks(ask) WHERE ask='open'",
];
// 할인이 취소된 거래는 지원금 대상이 아니다. a = 거래번호가 들어 있는 SQL 열.
export const lostSupport = (a) => `EXISTS(SELECT 1 FROM cp_partials z WHERE z.order_id=${a} AND z.withdrawn=1)`;
export const openAsk = (a) => `EXISTS(SELECT 1 FROM cp_refund_asks k WHERE k.order_id=${a} AND k.ask='open')`;
export const REFUND_JOIN = ' LEFT JOIN cp_partials z ON z.order_id=r.id LEFT JOIN cp_refund_asks k ON k.order_id=r.id ';
export const REFUND_COLUMNS = 'o.minimum,z.cancelled,z.refunded,z.withdrawn,z.points_back,k.ask,k.amount ask_amount,k.note ask_note,k.reply ask_reply';
/**
 * 일부 환불 계산. 화면도 같은 함수를 쓰므로 바깥 이름을 참조하지 않는다.
 * cancel = 이번에 취소하는 상품값(할인 전 가격). 반환 refund = 이번에 손님에게 돌려줄 돈.
 */
export function partialPlan(o, cancel) {
  const used = Number(o.points) || 0, discount = Number(o.discount);
  const cancelled = (Number(o.cancelled) || 0) + cancel, left = Number(o.gross) - cancelled;
  const withdrawn = Boolean(Number(o.withdrawn)) || left < Number(o.minimum);
  const due = left - (withdrawn ? 0 : discount);
  const points = Math.max(0, Math.min(used, Math.floor(due / 100) * 100)), cash = due - points;
  const refund = Number(o.gross) - discount - used - (Number(o.refunded) || 0) - cash;
  return { cancelled, left, withdrawn, points_back: used - points, cash, refund, ok: Number.isSafeInteger(cancel) && cancel > 0 && left > 0 && refund > 0 };
}
const ACTIONS = new Set(['refund_ask', 'refund_unask', 'refund_decline', 'partial']);
export const isRefundAction = (a) => ACTIONS.has(a);
/** 매장이 환불·취소를 기록하면 열린 요청을 닫는다. */
export const closeAsk = (sql, order) => sql("UPDATE cp_refund_asks SET ask='done' WHERE order_id=? AND ask='open' AND (EXISTS(SELECT 1 FROM cp_orders WHERE id=cp_refund_asks.order_id AND state='cancelled'))", order);

export async function refundAction({ db, sql, all, one, check, word, num, cleanup, adjust }, user, b, now) {
  const { uid, member } = user, id = word(b.id, 64);
  if (b.action === 'refund_ask') {
    const amount = b.amount ? num(b.amount) : 0, note = String(b.note ?? '').trim() ? word(b.note, 100) : '';
    const [r] = await all(`SELECT r.gross,COALESCE(z.cancelled,0) cancelled,k.ask,COALESCE(k.times,0) times FROM cp_orders r ${REFUND_JOIN}
      WHERE r.id=? AND r.buyer=? AND r.state IN ('reported','problem','done') AND r.updated>=?`, id, uid, now - ASK_MS);
    check(r, '90일 안에 결제한 내 거래만 요청할 수 있습니다.', 409);
    check(r.ask !== 'open', '이미 매장에 요청했습니다.', 409);
    check(r.times < ASK_TIMES, '같은 거래는 세 번까지 요청할 수 있습니다. 매장이나 상인회에 직접 문의해 주세요.', 409);
    check(amount <= r.gross - r.cancelled, '취소할 금액이 남은 주문액보다 큽니다.');
    await one(`INSERT INTO cp_refund_asks VALUES(?,'open',?,?,'',1,?) ON CONFLICT(order_id) DO UPDATE
      SET ask='open',amount=excluded.amount,note=excluded.note,reply='',times=times+1,asked=excluded.asked WHERE ask!='open' AND times<${ASK_TIMES}`,
      id, amount === r.gross - r.cancelled ? 0 : amount, note, now);
    return { ok: true, id };
  }
  if (b.action === 'refund_unask') {
    await one("UPDATE cp_refund_asks SET ask='withdrawn' WHERE order_id=? AND ask='open' AND order_id IN (SELECT id FROM cp_orders WHERE buyer=?)", id, uid);
    return { ok: true, id };
  }
  check(member && b.confirm === true, '실제 거래를 확인하세요.', 403);
  const OWN = 'SELECT r.id FROM cp_orders r JOIN cp_offers o ON o.id=r.offer JOIN cp_stores s ON s.id=o.store WHERE s.owner=?';
  if (b.action === 'refund_decline') {
    await one(`UPDATE cp_refund_asks SET ask='declined',reply=? WHERE order_id=? AND ask='open' AND order_id IN (${OWN})`, word(b.note, 100), id, uid);
    return { ok: true, id };
  }
  // 일부 환불: 화면에서 본 금액(refund)과 지금 계산이 같을 때만 기록한다.
  const [o] = await all(`SELECT r.gross,o.discount,o.minimum,COALESCE((SELECT store_amt+cgma_amt FROM cp_point_holds WHERE order_id=r.id),0) points,
    COALESCE(z.cancelled,0) cancelled,COALESCE(z.refunded,0) refunded,COALESCE(z.withdrawn,0) withdrawn,COALESCE(z.points_back,0) points_back,COALESCE(z.times,0) times
    FROM cp_orders r JOIN cp_offers o ON o.id=r.offer ${REFUND_JOIN} WHERE r.id=? AND r.state='done' AND r.id IN (${OWN})`, id, uid);
  check(o, '완료된 우리 매장 거래만 일부 환불할 수 있습니다.', 409);
  const p = partialPlan(o, num(b.cancel));
  check(p.left > 0, '주문 전체를 취소할 때는 「전액 환불했음 기록」을 눌러 주세요.');
  check(p.ok, '할인을 빼면 손님에게 돌려줄 금액이 없습니다. 전체를 환불하고 다시 결제해 주세요.');
  check(p.refund === b.refund, '거래 내용이 바뀌었습니다. 새로고침한 뒤 금액을 다시 확인해 주세요.', 409);
  const n = o.times + 1, fresh = 'EXISTS(SELECT 1 FROM cp_partials WHERE order_id=? AND times=? AND by_uid=? AND noted=?)', mark = [id, n, uid, now];
  const r = await db.batch([
    sql(`INSERT INTO cp_partials SELECT id,?,?,?,?,1,?,? FROM cp_orders WHERE id=? AND state='done'
      ON CONFLICT(order_id) DO UPDATE SET cancelled=excluded.cancelled,refunded=excluded.refunded,withdrawn=excluded.withdrawn,points_back=excluded.points_back,times=times+1,by_uid=excluded.by_uid,noted=excluded.noted WHERE times=?`,
      p.cancelled, o.refunded + p.refund, p.withdrawn ? 1 : 0, p.points_back, uid, now, id, o.times),
    sql(`INSERT INTO cp_log SELECT ?,?,?,? WHERE ${fresh}`, id, 'partial:' + p.refund, uid, now, ...mark),
    sql(`UPDATE cp_refund_asks SET ask='done' WHERE order_id=? AND ask='open' AND ${fresh}`, id, ...mark),
    ...cleanup(sql, id, uid, now),
  ]);
  check(r[0].meta.changes >= 1, '거래가 바뀌었습니다. 새로고침하세요.', 409);
  // 적립은 남은 결제액 비율로 줄이고, 남은 금액보다 많이 쓴 적립금은 돌려준다.
  await adjust(db, id, n, p.cash, p.points_back - o.points_back, now);
  return { ok: true, id, refund: p.refund };
}
