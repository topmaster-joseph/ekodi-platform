// 청계패스 결제 증빙(2026-12-31 회장 제안): 매장이 거래마다 결제수단을 확인하고 증빙을 남긴다.
// - 카드·지역상품권: 영수증 사진. 현금·이체: 입금(또는 현금영수증) 기록, 필요하면 사진도.
// - 증빙은 수납 확인을 막지 않는다. 바쁠 때는 나중에 남긴다.
// - 사진은 비공개 저장소에 두고 그 매장만 본다. 지원금이 걸린 거래만 상인회 담당자와 그 사업의 기관 담당자도 본다. 손님에게는 보이지 않는다.
// - 계좌번호·카드번호는 받지 않는다. 지원금 지급이 끝난 거래의 증빙은 바꾸거나 지울 수 없다.
import { addEvidence, evidenceImageResponse, listEvidence, removeEvidence, checkEvidenceImage, EVIDENCE_SCHEMA } from './ledger-evidence.js';
export const PROOF_SCOPE = 'cgpass';
export const PROOF_PHOTOS = 3;
export const PROOF_BODY = 900000;
export const METHODS = ['카드', '현금', '이체', '지역상품권'];
export const PROOF_KINDS = Object.freeze({ deposit: '통장 입금', receipt: '현금영수증', transfer: '이체 입금' });
export const proofTables = [
  ...EVIDENCE_SCHEMA,
  // 한 번의 입금으로 여러 현금 거래를 묶을 수 있다(batch가 같으면 같은 입금, amount는 그 입금 전체 금액).
  'CREATE TABLE IF NOT EXISTS cp_proof_notes(order_id TEXT PRIMARY KEY, proof_kind TEXT NOT NULL, paid_on TEXT NOT NULL, paid_amount INTEGER NOT NULL, last4 TEXT NOT NULL, memo TEXT NOT NULL, batch TEXT NOT NULL, by_uid TEXT NOT NULL, noted INTEGER NOT NULL)',
];
const PHOTOS = (a) => `(SELECT count(*) FROM ledger_evidence e WHERE e.scope='${PROOF_SCOPE}' AND e.entry_id=${a} AND e.deleted_at IS NULL)`;
export const hasProof = (a) => `(${PHOTOS(a)}>0 OR EXISTS(SELECT 1 FROM cp_proof_notes n WHERE n.order_id=${a}))`;
const paidOut = (a) => `EXISTS(SELECT 1 FROM cp_settlement_items i JOIN cp_settlements t ON t.id=i.settlement WHERE i.order_id=${a} AND i.kind='pay' AND t.state IN ('paid','received'))`;
// 매장 거래 목록에만 붙인다(손님 목록에는 넣지 않는다).
export const PROOF_COLUMNS = `,${PHOTOS('r.id')} photos,${paidOut('r.id')} proof_locked,n.proof_kind,n.paid_on,n.paid_amount,n.last4,n.memo proof_memo,n.batch`;
export const PROOF_JOIN = ' LEFT JOIN cp_proof_notes n ON n.order_id=r.id ';
const ACTIONS = new Set(['proof_photo', 'proof_files', 'proof_file', 'proof_remove', 'proof_note', 'proof_unnote', 'method']);
export const isProofAction = (a) => ACTIONS.has(a);
const day = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);
const encode = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };

export async function proofAction({ db, sql, all, one, check, word, num }, { uid, member, manager, email }, b, now, id, bucket) {
  const store = { db, bucket };
  const OWN = `SELECT r.id,r.method,r.state,${paidOut('r.id')} locked FROM cp_orders r JOIN cp_offers o ON o.id=r.offer JOIN cp_stores s ON s.id=o.store WHERE s.owner=? AND r.id=?`;
  const mine = async (order, change = true) => {
    check(member, '회원 전용입니다.', 403);
    const [o] = await all(OWN, uid, word(order, 64));
    check(o, '우리 매장 거래만 볼 수 있습니다.', 403);
    check(!change || !o.locked, '지원금 지급이 끝난 거래의 증빙은 바꿀 수 없습니다.', 409);
    return o;
  };
  const files = async (order) => (await listEvidence(store, PROOF_SCOPE, order))[order] || [];
  const safe = async (work) => { try { return await work(); } catch (e) { check(!/^EVIDENCE_/.test(e?.code || ''), e.message, e.status); throw e; } };
  if (b.action === 'proof_files' || b.action === 'proof_file') {
    const order = word(b.id, 64);
    const seen = (member && (await all(OWN, uid, order)).length > 0) || (await all(`SELECT 1 FROM cp_orders r JOIN cp_fund_offers fo ON fo.offer=r.offer JOIN cp_fund_terms q ON q.fund=fo.fund
      WHERE r.id=? AND r.state IN ('done','cancelled') AND (?=1 OR (q.officer!='' AND q.officer=?))`, order, manager ? 1 : 0, String(email || '').toLowerCase() || '!')).length > 0;
    check(seen, '이 거래의 증빙을 볼 권한이 없습니다.', 403);
    if (b.action === 'proof_files') return { items: await safe(() => files(order)) };
    const image = await safe(() => evidenceImageResponse(store, { scope: PROOF_SCOPE, id: word(b.file, 64), entryId: order }));
    return { image: `data:${image.headers.get('content-type')};base64,${encode(new Uint8Array(await image.arrayBuffer()))}` };
  }
  if (b.action === 'proof_photo') {
    const o = await mine(b.id);
    check(o.state === 'done', '수납 확인이 끝난 거래에 증빙을 올릴 수 있습니다.', 409);
    check(typeof b.image === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(b.image), '사진을 다시 골라 주세요.');
    let bytes; try { bytes = Uint8Array.from(atob(b.image), (c) => c.charCodeAt(0)); } catch { check(false, '사진을 다시 골라 주세요.'); }
    await safe(async () => checkEvidenceImage(bytes));
    check((await files(o.id)).length < PROOF_PHOTOS, `사진은 거래마다 ${PROOF_PHOTOS}장까지 올릴 수 있습니다.`, 409);
    await safe(() => addEvidence(store, { scope: PROOF_SCOPE, entryId: o.id, bytes, actor: uid }));
  } else if (b.action === 'proof_remove') {
    const o = await mine(b.id);
    await safe(() => removeEvidence(store, { scope: PROOF_SCOPE, id: word(b.file, 64), entryId: o.id, actor: uid }));
  } else if (b.action === 'proof_unnote') {
    const o = await mine(b.id);
    await one('DELETE FROM cp_proof_notes WHERE order_id=?', o.id);
  } else if (b.action === 'proof_note') {
    const ids = [...new Set(Array.isArray(b.ids) ? b.ids : [])];
    check(ids.length > 0 && ids.length <= 50, '거래를 1건부터 50건까지 골라 주세요.');
    check(Object.hasOwn(PROOF_KINDS, b.kind), '기록할 내용을 골라 주세요.');
    check(/^\d{4}-\d{2}-\d{2}$/.test(String(b.paid_on)) && Number.isFinite(Date.parse(b.paid_on)) && b.paid_on <= day(now), '날짜를 확인해 주세요.');
    const memo = String(b.memo ?? '').trim() ? word(b.memo, 60) : '', last4 = String(b.last4 ?? '').trim();
    // 계좌번호·카드번호가 메모에 섞이지 않게 한다.
    check(!/\d(?:[\s-]*\d){7,}/.test(memo), '계좌번호나 카드번호는 적지 마세요.');
    check(last4 === '' || /^\d{4}$/.test(last4), '승인번호는 끝 4자리만 적어 주세요.');
    check(b.kind !== 'receipt' || (last4 && ids.length === 1), '현금영수증은 거래마다 승인번호 끝 4자리를 적어 주세요.');
    const amount = num(b.amount, 1000000000), rows = [];
    for (const x of ids) {
      const o = await mine(x);
      check(o.state === 'done', '수납 확인이 끝난 거래만 기록할 수 있습니다.', 409);
      check((b.kind === 'transfer') === (o.method === '이체') && ['현금', '이체'].includes(o.method), '현금과 이체 거래만 결제수단에 맞게 기록할 수 있습니다.', 409);
      rows.push(o.id);
    }
    await db.batch(rows.map((x) => sql('INSERT OR REPLACE INTO cp_proof_notes VALUES(?,?,?,?,?,?,?,?,?)', x, b.kind, b.paid_on, amount, last4, memo, id, uid, now)));
  } else {
    // 손님이 고른 결제수단과 실제가 다르면 매장이 바로잡는다. 바꾼 사실은 이력에 남는다.
    const o = await mine(b.id);
    check(METHODS.includes(b.method) && b.method !== o.method, '바꿀 결제수단을 골라 주세요.');
    check(['held', 'reported', 'problem', 'done'].includes(o.state), '취소된 거래는 바꿀 수 없습니다.', 409);
    const card = o.state === 'done' && b.method === '카드';
    check(!card || /^\d{4}$/.test(String(b.approval || '')), '카드 승인번호 끝 4자리를 적어 주세요.');
    await db.batch([
      sql('UPDATE cp_orders SET method=? WHERE id=?', b.method, o.id),
      sql('INSERT INTO cp_log VALUES(?,?,?,?)', o.id, `method:${o.method}>${b.method}`, uid, now),
      sql('DELETE FROM cp_proof_notes WHERE order_id=?', o.id),
      card ? sql('INSERT OR REPLACE INTO cp_order_proofs VALUES(?,?,?,?)', o.id, String(b.approval), uid, now) : sql('DELETE FROM cp_order_proofs WHERE order_id=?', o.id),
    ]);
  }
  return { ok: true, id };
}
