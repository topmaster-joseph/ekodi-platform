// 청계패스 번호 적립(2026-12-31 회장 지시: 「구축하고 선택 시 바로 사용할 수 있게 비활성화」).
// - 처음 배포 상태는 「꺼짐」. 상인회 담당자가 「관리 → 청계 적립금」에서 켜면 바로 쓴다.
// - 로그인이 어려운 손님은 휴대폰번호만 말하고, 매장이 결제를 받은 뒤 적립을 맡긴다. 쓰려면 본인이 로그인해 번호를 연결해야 한다.
// - 번호 원문은 저장하지 않는다. 열쇠(R2)로 만든 해시와 끝 4자리만 남긴다. DB만으로는 번호를 되짚을 수 없다.
// - 본인 확인은 문자 대신 매장이 그 번호로 전화를 걸어 앞에 있는 손님의 휴대폰이 울리는지 본다(문자 비용 없음).
// - 맡긴 적립은 보통 거래와 같은 cp_orders·cp_points에 임시 손님('phone:해시')으로 남아 환불·상한·장부가 그대로 적용된다.
import { program, stampOffer, earn, POINT_LIFE_MS } from './cgma-pass-points.js';
export const NUMBER_MAX = 300000; // 한 번에 맡길 수 있는 결제액
export const NUMBER_DAILY = 2; // 같은 번호·같은 매장 하루 횟수
export const CLAIM_MS = 10 * 60000;
const TRIES = 5, KEY = 'cgpass-keys/number-v1', PROGRAM = 'cheonggye';
export const numberTables = [
  'CREATE TABLE IF NOT EXISTS cp_number_program(id TEXT PRIMARY KEY, enabled INTEGER NOT NULL, key_id TEXT NOT NULL, actor TEXT NOT NULL, changed INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS cp_number_deposits(order_id TEXT PRIMARY KEY, last4 TEXT NOT NULL, actor TEXT NOT NULL, created INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS cp_number_links(phone TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE, last4 TEXT NOT NULL, actor TEXT NOT NULL, linked INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS cp_number_claims(uid TEXT PRIMARY KEY, phone TEXT NOT NULL, code TEXT NOT NULL UNIQUE, tries INTEGER NOT NULL, created INTEGER NOT NULL)',
];
export const NUMBER_COLUMN = '(SELECT last4 FROM cp_number_deposits WHERE order_id=r.id) number4';
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
const PENDING = "buyer LIKE 'phone:%' AND buyer!='phone:gone'";
/** 번호를 해시로 바꾸는 열쇠. 없으면 처음 한 번 만들고, 만든 적이 있는데 사라졌으면 멈춘다. */
async function keyOf(bucket, all, check) {
  check(bucket?.get && bucket?.put, '번호 적립 보관함이 연결되지 않았습니다.', 503);
  let o = await bucket.get(KEY);
  if (!o) {
    const known = (await all('SELECT key_id FROM cp_number_program WHERE id=?', PROGRAM))[0]?.key_id;
    check(!known, '번호 적립 열쇠를 찾을 수 없습니다. 상인회 담당자에게 알려 주세요.', 503);
    await bucket.put(KEY, hex(crypto.getRandomValues(new Uint8Array(32))), { onlyIf: { etagDoesNotMatch: '*' } });
    o = await bucket.get(KEY);
  }
  const raw = await new Response(o?.body).text();
  check(/^[0-9a-f]{64}$/.test(raw), '번호 적립 열쇠를 읽지 못했습니다. 잠시 후 다시 해 주세요.', 503);
  return raw;
}
export function phoneOf(v, check) {
  const d = String(v || '').replace(/[\s.-]/g, '');
  check(/^01[016789]\d{7,8}$/.test(d), '휴대폰번호를 확인해 주세요.');
  return d;
}
async function hash(raw, phone) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(phone))).slice(0, 40);
}
const state = async (all) => (await all('SELECT enabled,key_id FROM cp_number_program WHERE id=?', PROGRAM))[0] || { enabled: 0, key_id: '' };
/** 끈 뒤에도 이미 맡긴 적립은 찾을 수 있어야 한다. */
const waiting = async (all) => Boolean((await all(`SELECT 1 x FROM cp_orders WHERE ${PENDING} LIMIT 1`))[0]);

export async function readNumbers(all, { uid, manager }, now) {
  const on = Boolean((await state(all)).enabled), claim = (await all('SELECT code,created FROM cp_number_claims WHERE uid=? AND created>?', uid, now - CLAIM_MS))[0];
  const link = (await all('SELECT last4,linked FROM cp_number_links WHERE uid=?', uid))[0] || null;
  const out = { enabled: on, open: on || (await waiting(all)), link, claim: claim ? { code: claim.code, until: claim.created + CLAIM_MS } : null, max: NUMBER_MAX, daily: NUMBER_DAILY };
  if (manager) {
    out.stats = (await all(`SELECT (SELECT COUNT(DISTINCT buyer) FROM cp_orders WHERE ${PENDING}) people,(SELECT COALESCE(SUM(store_part+cgma_part),0) FROM cp_points WHERE uid LIKE 'phone:%' AND uid!='phone:gone') amount,(SELECT COUNT(*) FROM cp_number_links) linked`))[0];
  }
  return { numbers: out };
}
export const isNumberAction = (a) => ['number_program', 'number_give', 'number_claim', 'number_confirm', 'number_unlink', 'number_forget'].includes(a);
const forget = (sql, who) => [
  sql('DELETE FROM cp_number_deposits WHERE order_id IN (SELECT id FROM cp_orders WHERE buyer=?)', who),
  sql("UPDATE cp_points SET uid='phone:gone' WHERE uid=?", who),
  sql("UPDATE cp_orders SET buyer='phone:gone' WHERE buyer=?", who),
];
export async function numberAction({ db, sql, all, one, check, word, num }, { uid, member, manager }, b, now, id, bucket) {
  const a = b.action, st = await state(all);
  // 1년이 지나 쓸 수 없는 번호 기록은 지운다.
  const old = now - POINT_LIFE_MS;
  await db.batch([
    sql(`UPDATE cp_points SET uid='phone:gone' WHERE uid LIKE 'phone:%' AND at<?`, old),
    sql(`UPDATE cp_orders SET buyer='phone:gone' WHERE ${PENDING} AND created<?`, old),
    sql('DELETE FROM cp_number_deposits WHERE created<?', old),
    sql('DELETE FROM cp_number_claims WHERE created<=?', now - CLAIM_MS),
  ]);
  if (a === 'number_program') {
    check(manager && b.verified === true && typeof b.enabled === 'boolean', '상인회 담당자 확인이 필요합니다.', 403);
    let keyId = st.key_id;
    if (b.enabled) keyId = (await hash(await keyOf(bucket, all, check), 'key')).slice(0, 12);
    check(!st.key_id || keyId === st.key_id, '번호 적립 열쇠가 바뀌었습니다. 운영자에게 알려 주세요.', 503);
    await one('INSERT INTO cp_number_program VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,key_id=excluded.key_id,actor=excluded.actor,changed=excluded.changed', PROGRAM, b.enabled ? 1 : 0, keyId, uid, now);
    return { ok: true };
  }
  if (a === 'number_unlink') { await one('DELETE FROM cp_number_links WHERE uid=?', uid); return { ok: true }; }
  if (a === 'number_give') check(st.enabled, '번호 적립은 아직 열지 않았습니다.', 409);
  else check(st.enabled || (await waiting(all)), '번호 적립은 아직 열지 않았습니다.', 409);

  const phone = phoneOf(b.phone, check), key = await hash(await keyOf(bucket, all, check), phone), last4 = phone.slice(-4), guest = 'phone:' + key;
  if (a === 'number_give') {
    check(member && b.confirm === true, '실제로 결제를 받은 매장만 적립할 수 있습니다.', 403);
    check(b.agree === true, '손님께 번호 이용 동의를 받아 주세요.');
    const store = word(b.store, 64), gross = num(b.gross);
    check(gross >= 1000 && gross <= NUMBER_MAX, `번호 적립은 1,000원부터 ${NUMBER_MAX.toLocaleString('ko-KR')}원까지 할 수 있습니다.`);
    check(['이체', '카드', '현금', '지역상품권'].includes(b.method));
    check(b.method !== '카드' || /^\d{4}$/.test(String(b.approval || '')), '카드 승인번호 끝 4자리를 적어 주세요.');
    check((await all("SELECT 1 x FROM cp_stores WHERE id=? AND owner=? AND state='active'", store, uid))[0], '이용 중인 내 매장이 아닙니다.', 403);
    check((await program(db)).enabled, '지금은 적립을 쉬고 있습니다.');
    const rate = (await all('SELECT COALESCE((SELECT bp FROM cp_point_store_bp WHERE store=?),(SELECT rate FROM cp_point_stores WHERE store=?),0)+COALESCE((SELECT bp FROM cp_point_store_extra WHERE store=?),0) n', store, store, store))[0].n;
    check(rate > 0, '먼저 「손님 적립 참여」에서 적립에 참여해 주세요.');
    const buyer = (await all('SELECT uid FROM cp_number_links WHERE phone=?', key))[0]?.uid || guest;
    check(buyer !== uid, '내 매장에서 내 번호로는 적립할 수 없습니다.');
    const day = Math.floor((now + 9 * 3600000) / 86400000) * 86400000 - 9 * 3600000;
    const today = await all("SELECT r.gross,r.created FROM cp_orders r JOIN cp_number_deposits d ON d.order_id=r.id JOIN cp_offers o ON o.id=r.offer WHERE r.buyer=? AND o.store=? AND r.state='done' AND r.created>=?", buyer, store, day);
    check(today.length < NUMBER_DAILY, `같은 번호는 한 매장에서 하루 ${NUMBER_DAILY}번까지 적립할 수 있습니다.`, 409);
    check(!today.some((x) => x.gross === gross && now - x.created < 60000), '방금 같은 금액을 적립했습니다. 이용내역을 확인해 주세요.', 409);
    const offer = await stampOffer({ sql, all, check }, store, now);
    await db.batch([
      sql("INSERT INTO cp_orders VALUES(?,?,?,?,?,'done',?,?,?)", id, buyer, offer, gross, b.method, now, now, uid),
      sql("INSERT INTO cp_log VALUES(?,'done',?,?)", id, uid, now),
      sql('INSERT INTO cp_number_deposits VALUES(?,?,?,?)', id, last4, uid, now),
      ...(b.method === '카드' ? [sql('INSERT INTO cp_order_proofs VALUES(?,?,?,?)', id, String(b.approval), uid, now)] : []),
    ]);
    const got = await earn(db, id, now);
    return { ok: true, id, earned: got ? got.store_part + got.cgma_part + got.bonus : 0 };
  }
  if (a === 'number_claim') {
    check(b.agree === true, '번호 이용에 동의해 주세요.');
    let code; // 지금 쓰이는 번호와 겹치지 않는 6자리
    do code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0'); while ((await all('SELECT 1 x FROM cp_number_claims WHERE code=?', code))[0]);
    await sql('INSERT OR REPLACE INTO cp_number_claims VALUES(?,?,?,0,?)', uid, key, code, now).run();
    return { ok: true };
  }
  if (a === 'number_confirm') {
    check(manager || (member && (await all("SELECT 1 x FROM cp_stores WHERE owner=? AND state='active' LIMIT 1", uid))[0]), '이용 중인 매장이나 상인회 담당자만 확인할 수 있습니다.', 403);
    check(b.called === true, '그 번호로 전화를 걸어 손님 휴대폰이 울리는지 확인해 주세요.');
    const c = (await all('SELECT uid,phone,tries FROM cp_number_claims WHERE code=?', String(b.code || '').trim()))[0];
    check(c, '확인번호가 맞지 않거나 10분이 지났습니다. 손님 화면에서 다시 만들어 주세요.', 409);
    check(c.uid !== uid, '본인 번호는 다른 매장이나 담당자가 확인해야 합니다.', 403);
    if (c.phone !== key) {
      if (c.tries + 1 >= TRIES) await sql('DELETE FROM cp_number_claims WHERE uid=?', c.uid).run(); else await sql('UPDATE cp_number_claims SET tries=tries+1 WHERE uid=?', c.uid).run();
      check(false, '손님이 화면에 넣은 번호와 다릅니다. 번호를 다시 확인해 주세요.', 409);
    }
    // 내 매장이 내 번호에 맡긴 적립은 옮기지 않는다(스스로 적립 방지).
    const mine = 'SELECT id FROM cp_stores WHERE owner=?';
    const moved = (await all(`SELECT COALESCE(SUM(store_part+cgma_part),0) n FROM cp_points WHERE uid=? AND store NOT IN (${mine})`, guest, c.uid))[0].n;
    await db.batch([
      sql('DELETE FROM cp_number_links WHERE phone=? OR uid=?', key, c.uid),
      sql('INSERT INTO cp_number_links VALUES(?,?,?,?,?)', key, c.uid, last4, uid, now),
      sql(`UPDATE cp_points SET uid=? WHERE uid=? AND store NOT IN (${mine})`, c.uid, guest, c.uid),
      sql(`UPDATE cp_orders SET buyer=? WHERE buyer=? AND offer NOT IN (SELECT o.id FROM cp_offers o JOIN cp_stores s ON s.id=o.store WHERE s.owner=?)`, c.uid, guest, c.uid),
      sql('DELETE FROM cp_number_claims WHERE uid=?', c.uid),
    ]);
    return { ok: true, moved };
  }
  // number_forget: 손님이 지워 달라고 한 번호. 맡긴 적립과 연결을 함께 지운다.
  check(manager && b.verified === true, '상인회 담당자 확인이 필요합니다.', 403);
  const link = (await all('SELECT uid FROM cp_number_links WHERE phone=?', key))[0];
  await db.batch([
    ...(link ? [sql('DELETE FROM cp_number_deposits WHERE last4=? AND order_id IN (SELECT id FROM cp_orders WHERE buyer=?)', last4, link.uid)] : []),
    ...forget(sql, guest), sql('DELETE FROM cp_number_links WHERE phone=?', key), sql('DELETE FROM cp_number_claims WHERE phone=?', key),
  ]);
  return { ok: true };
}
