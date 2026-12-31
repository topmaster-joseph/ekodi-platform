// 청계패스 연습 매장(2026-12-31 회장 요청): 기능을 켜거나 매장 승인을 받기 전에 상인회 담당자가 혼자 시험한다.
// - 매장 상태가 'practice'라서 공개 목록·쿠폰·적립·지원사업·정산은 모두 이 매장을 건너뛴다. 승인으로 실제 매장이 되지도 않는다.
// - 연습 거래는 담당자 본인이 손님이자 매장이다. 수납 확인, 증빙, 환불, 알림은 실제와 같은 코드를 탄다.
import { listEvidence, removeEvidence } from './ledger-evidence.js';
import { PROOF_SCOPE } from './cgma-pass-proofs.js';
export const PRACTICE_NAME = '연습 매장';
export const PRACTICE_MAX = 20;
export const isPracticeAction = (a) => a === 'practice_order' || a === 'practice_clear';
const MINE = "SELECT o.id FROM cp_offers o JOIN cp_stores s ON s.id=o.store WHERE s.owner=? AND s.state='practice'";
export async function practiceAction({ db, sql, all, check }, { uid, manager }, b, now, id, bucket) {
  check(manager, '상인회 담당자만 연습할 수 있습니다.', 403);
  if (b.action === 'practice_order') {
    check(['카드', '현금', '이체'].includes(b.method), '결제 방법을 골라 주세요.');
    const [n] = await all(`SELECT count(*) n FROM cp_orders WHERE offer IN (${MINE})`, uid);
    check(n.n < PRACTICE_MAX, `연습은 ${PRACTICE_MAX}건까지입니다. 연습 기록을 지우고 다시 해 주세요.`, 409);
    const offer = crypto.randomUUID(), store = "(SELECT id FROM cp_stores WHERE owner=? AND name=? AND state='practice')";
    await db.batch([
      sql("INSERT OR IGNORE INTO cp_stores(id,owner,name,state,changed) VALUES(?,?,?,'practice',?)", crypto.randomUUID(), uid, PRACTICE_NAME, now),
      // 숨은 쿠폰 표에 함께 적어 어떤 쿠폰 목록에도 나오지 않게 한다.
      sql(`INSERT INTO cp_point_offers(offer,store,created) SELECT ?,id,? FROM cp_stores WHERE id=${store}`, offer, now, uid, PRACTICE_NAME),
      sql(`INSERT INTO cp_offers(id,store,title,minimum,discount,stock,expires) SELECT ?,id,'연습 쿠폰',20000,3000,1,? FROM cp_stores WHERE id=${store}`, offer, now + 86400000, uid, PRACTICE_NAME),
      sql(`INSERT INTO cp_orders SELECT ?,?,o.id,30000,?,?,?,?,? FROM cp_offers o WHERE o.id=?`, id, uid, b.method, b.method === '이체' ? 'reported' : 'held', now, now, uid, offer),
    ]);
    check((await all('SELECT 1 FROM cp_orders WHERE id=?', id)).length, `「${PRACTICE_NAME}」이라는 실제 매장이 있어 연습할 수 없습니다.`, 409);
    return { ok: true, id };
  }
  const orders = (await all(`SELECT id FROM cp_orders WHERE offer IN (${MINE})`, uid)).map((x) => x.id);
  const files = { db, bucket };
  for (const order of orders) {
    const [has] = await all('SELECT 1 FROM ledger_evidence WHERE scope=? AND entry_id=? AND deleted_at IS NULL', PROOF_SCOPE, order);
    if (has) for (const f of (await listEvidence(files, PROOF_SCOPE, order))[order] || []) await removeEvidence(files, { scope: PROOF_SCOPE, id: f.id, entryId: order, actor: uid });
  }
  const drop = (table, column) => sql(`DELETE FROM ${table} WHERE ${column} IN (SELECT id FROM cp_orders WHERE offer IN (${MINE}))`, uid);
  await db.batch([
    ...[['cp_refund_asks', 'order_id'], ['cp_partials', 'order_id'], ['cp_proof_notes', 'order_id'], ['cp_order_proofs', 'order_id'], ['cp_push_log', 'order_id'], ['cp_log', 'id']].map(([t, c]) => drop(t, c)),
    sql(`DELETE FROM cp_orders WHERE offer IN (${MINE})`, uid),
    sql(`DELETE FROM cp_point_offers WHERE offer IN (${MINE})`, uid),
    sql("DELETE FROM cp_offers WHERE store IN (SELECT id FROM cp_stores WHERE owner=? AND state='practice')", uid),
    sql("DELETE FROM cp_stores WHERE owner=? AND state='practice'", uid),
  ]);
  return { ok: true };
}
