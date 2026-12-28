// 청계패스 지원 쿠폰과 정산(2026-12-28 회장 지시: 상인회·상가·기관 부담 쿠폰 정산).
// 돈을 맡거나 옮기지 않는다. 누가 얼마를 부담하는지와 실제 지급 사실만 기록하고, 지급은 부담 주체가 매장에 직접 한다.
// 계좌번호와 손님 정보는 정산 자료에 담지 않는다.
export const FUND_KINDS = Object.freeze({ cgma: '상인회', agency: '기관' });
export const fundTables = [
  "CREATE TABLE IF NOT EXISTS cp_funds(id TEXT PRIMARY KEY, kind TEXT NOT NULL, payer TEXT NOT NULL, title TEXT NOT NULL, basis TEXT NOT NULL, minimum INTEGER NOT NULL, discount INTEGER NOT NULL, support INTEGER NOT NULL, per_person INTEGER NOT NULL, stock INTEGER NOT NULL, budget INTEGER NOT NULL, ends INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'active', actor TEXT NOT NULL, created INTEGER NOT NULL, changed INTEGER NOT NULL)",
  'CREATE TABLE IF NOT EXISTS cp_fund_offers(offer TEXT PRIMARY KEY, fund TEXT NOT NULL, store TEXT NOT NULL, support INTEGER NOT NULL, UNIQUE(fund,store))',
  "CREATE TABLE IF NOT EXISTS cp_settlements(id TEXT PRIMARY KEY, fund TEXT NOT NULL, store TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', until INTEGER NOT NULL, memo TEXT NOT NULL DEFAULT '', actor TEXT NOT NULL, created INTEGER NOT NULL, changed INTEGER NOT NULL)",
  // 거래 한 건은 지급(pay) 한 번, 지급 뒤 환불되면 차감(back) 한 번만 정산에 들어간다.
  'CREATE TABLE IF NOT EXISTS cp_settlement_items(order_id TEXT NOT NULL, kind TEXT NOT NULL, settlement TEXT NOT NULL, support INTEGER NOT NULL, PRIMARY KEY(order_id,kind))',
  'CREATE INDEX IF NOT EXISTS cp_items ON cp_settlement_items(settlement)',
  'CREATE INDEX IF NOT EXISTS cp_settle ON cp_settlements(store,state)',
  'CREATE TRIGGER IF NOT EXISTS cp_settle_history AFTER UPDATE OF state ON cp_settlements BEGIN INSERT INTO cp_log VALUES(NEW.id,NEW.state,NEW.actor,NEW.changed); END',
  'CREATE TRIGGER IF NOT EXISTS cp_fund_history AFTER UPDATE OF state ON cp_funds BEGIN INSERT INTO cp_log VALUES(NEW.id,NEW.state,NEW.actor,NEW.changed); END',
];
export const FUND_JOIN = ' LEFT JOIN cp_fund_offers fo ON fo.offer=o.id LEFT JOIN cp_funds f ON f.id=fo.fund ';
// 이미 쓰였거나 잡혀 있는 지원금. 취소된 거래는 예산으로 돌아간다.
const USED = "(SELECT coalesce(sum(x.support),0) FROM cp_fund_offers x JOIN cp_orders y ON y.offer=x.offer WHERE x.fund=f.id AND y.state!='cancelled')";
// 바인딩 1개: 현재 시각.
export const FUND_OPEN = ` (fo.offer IS NULL OR (f.state='active' AND f.ends>? AND ${USED}+fo.support<=f.budget)) `;
// 바인딩 1개: 구매자.
export const FUND_PERSON = " (fo.offer IS NULL OR (SELECT count(*) FROM cp_fund_offers x JOIN cp_orders y ON y.offer=x.offer WHERE x.fund=f.id AND y.buyer=? AND y.state!='cancelled')<f.per_person) ";
const AMOUNT = '(SELECT coalesce(sum(support),0) FROM cp_settlement_items WHERE settlement=t.id)';
const UNPAID = "('open','confirmed','dispute')";

export async function readFunds(all, { uid, member, manager }, now) {
  const settlements = (where, ...a) =>
    all(
      `SELECT t.id,t.fund,t.store,t.state,t.until,t.memo,t.created,t.changed,s.name,s.owner=? mine,f.title,f.payer,f.kind,${AMOUNT} amount,
      (SELECT count(*) FROM cp_settlement_items WHERE settlement=t.id) count
      FROM cp_settlements t JOIN cp_stores s ON s.id=t.store JOIN cp_funds f ON f.id=t.fund
      WHERE t.state!='void' AND EXISTS(SELECT 1 FROM cp_settlement_items WHERE settlement=t.id) ${where} ORDER BY t.created DESC,s.name LIMIT 300`,
      uid,
      ...a,
    );
  return {
    // 매장이 참여할 수 있는 지원사업. 근거 문서와 예산 총액은 담당자에게만 보인다.
    programs: member
      ? await all(
          `SELECT id,kind,payer,title,minimum,discount,support,per_person,stock,ends FROM cp_funds f WHERE state='active' AND ends>? AND ${USED}+support<=budget ORDER BY ends`,
          now,
        )
      : [],
    owed: member
      ? await all(
          `SELECT fo.store,f.payer,f.title,count(*) count,sum(fo.support) amount FROM cp_orders r JOIN cp_fund_offers fo ON fo.offer=r.offer JOIN cp_funds f ON f.id=fo.fund JOIN cp_stores s ON s.id=fo.store
          WHERE s.owner=? AND r.state='done' AND NOT EXISTS(SELECT 1 FROM cp_settlement_items i WHERE i.order_id=r.id AND i.kind='pay') GROUP BY fo.store,f.id`,
          uid,
        )
      : [],
    settlements: member ? await settlements('AND s.owner=?', uid) : [],
    funds: manager
      ? await all(
          `SELECT f.*,${USED} used,(SELECT count(*) FROM cp_fund_offers WHERE fund=f.id) stores,
          (SELECT coalesce(sum(x.support),0) FROM cp_fund_offers x JOIN cp_orders y ON y.offer=x.offer WHERE x.fund=f.id AND y.state='done') done,
          (SELECT coalesce(sum(x.support),0) FROM cp_fund_offers x JOIN cp_orders y ON y.offer=x.offer WHERE x.fund=f.id AND y.state='done' AND NOT EXISTS(SELECT 1 FROM cp_settlement_items i WHERE i.order_id=y.id AND i.kind='pay')) waiting,
          (SELECT coalesce(sum(i.support),0) FROM cp_settlement_items i JOIN cp_settlements t ON t.id=i.settlement WHERE t.fund=f.id AND t.state IN ('paid','received')) paid
          FROM cp_funds f ORDER BY f.state,f.created DESC LIMIT 100`,
        )
      : [],
    ledger: manager ? await settlements('') : [],
  };
}

const ACTIONS = new Set(['fund', 'fund_close', 'fund_reopen', 'join', 'settle', 'agree', 'dispute', 'received', 'pay', 'unpay', 'void', 'statement']);
export const isFundAction = (action) => ACTIONS.has(action);

export async function fundAction({ db, sql, all, one, check, word, num }, user, b, now, id) {
  const { uid, member, manager } = user;
  const action = b.action;
  const mustManage = () => check(manager && b.verified === true, '상인회 담당자만 할 수 있습니다.', 403);
  const ref = () => word(b.id, 64);
  if (action === 'fund') {
    mustManage();
    check(Object.hasOwn(FUND_KINDS, b.kind), '부담 주체를 선택하세요.');
    check(num(b.discount) < num(b.minimum), '할인액은 최소 주문액보다 작아야 합니다.');
    check(num(b.support) <= b.discount, '지원금은 할인액보다 클 수 없습니다.');
    check(num(b.budget, 1000000000) >= b.support, '예산은 쿠폰 한 장의 지원금보다 커야 합니다.');
    await one(
      "INSERT INTO cp_funds VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?)",
      id, b.kind, word(b.payer), word(b.title), word(b.basis, 120),
      b.minimum, b.discount, b.support, num(b.per_person, 100), num(b.stock, 10000), b.budget,
      now + num(b.days, 365) * 86400000, uid, now, now,
    );
  } else if (action === 'fund_close' || action === 'fund_reopen') {
    mustManage();
    const close = action === 'fund_close';
    await one('UPDATE cp_funds SET state=?,actor=?,changed=? WHERE id=? AND state=?', close ? 'closed' : 'active', uid, now, ref(), close ? 'active' : 'closed');
  } else if (action === 'join') {
    check(member && b.confirm === true, '참여 조건을 확인해 주세요.', 403);
    const fund = word(b.fund, 64), store = word(b.store, 64);
    // 그만둔 뒤 다시 참여하면 기존 쿠폰을 되살린다(지원사업·매장마다 쿠폰은 하나).
    const again = await sql(
      "UPDATE cp_offers SET active=1 WHERE active=0 AND id=(SELECT offer FROM cp_fund_offers WHERE fund=? AND store=?) AND store IN (SELECT id FROM cp_stores WHERE owner=? AND state='active') AND EXISTS(SELECT 1 FROM cp_funds WHERE id=? AND state='active' AND ends>?)",
      fund, store, uid, fund, now,
    ).run();
    if (again.meta.changes >= 1) return { ok: true };
    const r = await db.batch([
      sql(
        "INSERT OR IGNORE INTO cp_fund_offers SELECT ?,f.id,s.id,f.support FROM cp_funds f JOIN cp_stores s ON s.id=? WHERE f.id=? AND s.owner=? AND s.state='active' AND f.state='active' AND f.ends>?",
        id, store, fund, uid, now,
      ),
      sql(
        'INSERT INTO cp_offers(id,store,title,minimum,discount,stock,expires) SELECT x.offer,x.store,f.title,f.minimum,f.discount,f.stock,f.ends FROM cp_fund_offers x JOIN cp_funds f ON f.id=x.fund WHERE x.offer=?',
        id,
      ),
    ]);
    check(r[0].meta.changes >= 1, '이미 참여했거나 참여할 수 없는 사업입니다. 새로고침하세요.', 409);
  } else if (action === 'settle') {
    mustManage();
    const fund = word(b.fund, 64), until = Math.min(now, num(b.until, 1e14));
    const stores = await all('SELECT store FROM cp_fund_offers WHERE fund=?', fund);
    let count = 0;
    for (const { store } of stores) {
      const sid = crypto.randomUUID();
      const r = await db.batch([
        sql("INSERT OR IGNORE INTO cp_settlement_items SELECT r.id,'pay',?,fo.support FROM cp_orders r JOIN cp_fund_offers fo ON fo.offer=r.offer WHERE fo.fund=? AND fo.store=? AND r.state='done' AND r.updated<=?", sid, fund, store, until),
        sql("INSERT OR IGNORE INTO cp_settlement_items SELECT p.order_id,'back',?,-p.support FROM cp_settlement_items p JOIN cp_settlements t ON t.id=p.settlement JOIN cp_orders r ON r.id=p.order_id WHERE p.kind='pay' AND t.state IN ('paid','received') AND t.fund=? AND t.store=? AND r.state='cancelled'", sid, fund, store),
        sql("INSERT INTO cp_settlements(id,fund,store,until,actor,created,changed) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cp_settlement_items WHERE settlement=?)", sid, fund, store, until, uid, now, now, sid),
      ]);
      count += r[2].meta.changes >= 1 ? 1 : 0;
    }
    check(count > 0, '새로 정산할 거래가 없습니다.', 409);
    return { ok: true, count };
  } else if (['agree', 'dispute', 'received'].includes(action)) {
    check(member && b.confirm === true, '내용을 확인해 주세요.', 403);
    const [to, a, c] = { agree: ['confirmed', 'open', 'open'], dispute: ['dispute', 'open', 'confirmed'], received: ['received', 'paid', 'paid'] }[action];
    await one(
      `UPDATE cp_settlements AS t SET state=?,actor=?,changed=? WHERE id=? AND state IN (?,?) AND ${AMOUNT}=? AND store IN (SELECT id FROM cp_stores WHERE owner=?)`,
      to, uid, now, ref(), a, c, Number(b.amount), uid,
    );
  } else if (action === 'pay') {
    mustManage();
    // 본인 매장의 지급 확인은 다른 담당자가 한다. 화면에 보인 금액과 지금 금액이 다르면 거절한다.
    await one(
      `UPDATE cp_settlements AS t SET state='paid',memo=?,actor=?,changed=? WHERE id=? AND state IN ('open','confirmed') AND ${AMOUNT}=? AND store IN (SELECT id FROM cp_stores WHERE owner!=?)`,
      word(b.memo, 120), uid, now, ref(), Number(b.amount), uid,
    );
  } else if (action === 'unpay') {
    mustManage();
    await one(
      "UPDATE cp_settlements SET state='open',memo='',actor=?,changed=? WHERE id=? AND state='paid' AND store IN (SELECT id FROM cp_stores WHERE owner!=?) AND NOT EXISTS(SELECT 1 FROM cp_settlement_items p JOIN cp_orders r ON r.id=p.order_id WHERE p.settlement=cp_settlements.id AND p.kind='pay' AND r.state!='done')",
      uid, now, ref(), uid,
    );
  } else if (action === 'void') {
    mustManage();
    const r = await db.batch([
      sql(`UPDATE cp_settlements SET state='void',actor=?,changed=? WHERE id=? AND state IN ${UNPAID}`, uid, now, ref()),
      sql("DELETE FROM cp_settlement_items WHERE settlement IN (SELECT id FROM cp_settlements WHERE id=? AND state='void')", ref()),
    ]);
    check(r[0].meta.changes >= 1, '이미 지급했거나 취소된 정산서입니다. 새로고침하세요.', 409);
  } else if (action === 'statement') {
    check(member || manager, '권한이 없습니다.', 403);
    return {
      rows: await all(
        `SELECT t.id settlement,t.state,t.memo,s.name,f.payer,f.title,i.kind,i.support,substr(r.id,1,8) code,r.updated,r.gross,o.discount,r.method
        FROM cp_settlement_items i JOIN cp_settlements t ON t.id=i.settlement JOIN cp_funds f ON f.id=t.fund JOIN cp_stores s ON s.id=t.store JOIN cp_orders r ON r.id=i.order_id JOIN cp_offers o ON o.id=r.offer
        WHERE (t.id=? OR t.fund=?) AND t.state!='void' AND (?=1 OR s.owner=?) ORDER BY s.name,r.updated LIMIT 5000`,
        b.id ? ref() : '', b.fund ? word(b.fund, 64) : '', manager ? 1 : 0, uid,
      ),
    };
  }
  return { ok: true, id };
}
// 환불: 아직 지급 전이면 정산서에서 빼고 매장이 다시 확인하게 한다. 이미 지급했으면 다음 정산서에서 차감된다.
export function refundCleanup(sql, order, uid, now) {
  const unpaid = `SELECT i.settlement FROM cp_settlement_items i JOIN cp_settlements t ON t.id=i.settlement JOIN cp_orders r ON r.id=i.order_id WHERE i.order_id=? AND i.kind='pay' AND r.state='cancelled' AND t.state IN ${UNPAID}`;
  return [
    sql(`UPDATE cp_settlements SET state='open',actor=?,changed=? WHERE id IN (${unpaid})`, uid, now, order),
    sql(`DELETE FROM cp_settlement_items WHERE order_id=? AND kind='pay' AND settlement IN (${unpaid})`, order, order),
  ];
}
