// 청계패스 지원 쿠폰과 정산(2026-12-28 회장 지시: 상인회·상가·기관 부담 쿠폰 정산).
// 돈을 맡거나 옮기지 않는다. 누가 얼마를 부담하는지와 실제 지급 사실만 기록하고, 지급은 부담 주체가 매장에 직접 한다.
// 계좌번호와 손님 정보는 정산 자료에 담지 않는다.
import { papers } from './cgma-pass-papers.js';
import { lostSupport, openAsk } from './cgma-pass-refunds.js';
import { hasProof } from './cgma-pass-proofs.js';
export const MONEY_UNIT = 100; // 할인액·지원금은 100원 단위(2026-12-31)
export const FUND_KINDS = Object.freeze({ cgma: '상인회', agency: '기관' });
export const fundTables = [
  "CREATE TABLE IF NOT EXISTS cp_funds(id TEXT PRIMARY KEY, kind TEXT NOT NULL, payer TEXT NOT NULL, title TEXT NOT NULL, basis TEXT NOT NULL, minimum INTEGER NOT NULL, discount INTEGER NOT NULL, support INTEGER NOT NULL, per_person INTEGER NOT NULL, stock INTEGER NOT NULL, budget INTEGER NOT NULL, ends INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'active', actor TEXT NOT NULL, created INTEGER NOT NULL, changed INTEGER NOT NULL)",
  'CREATE TABLE IF NOT EXISTS cp_fund_offers(offer TEXT PRIMARY KEY, fund TEXT NOT NULL, store TEXT NOT NULL, support INTEGER NOT NULL, UNIQUE(fund,store))',
  "CREATE TABLE IF NOT EXISTS cp_settlements(id TEXT PRIMARY KEY, fund TEXT NOT NULL, store TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', until INTEGER NOT NULL, memo TEXT NOT NULL DEFAULT '', actor TEXT NOT NULL, created INTEGER NOT NULL, changed INTEGER NOT NULL)",
  // 거래 한 건은 지급(pay) 한 번, 지급 뒤 환불되면 차감(back) 한 번만 정산에 들어간다.
  'CREATE TABLE IF NOT EXISTS cp_settlement_items(order_id TEXT NOT NULL, kind TEXT NOT NULL, settlement TEXT NOT NULL, support INTEGER NOT NULL, PRIMARY KEY(order_id,kind))',
  // 2026-12-29 회장 지시: 기관 담당자가 지급시기와 증빙방식을 먼저 정하고, 지원 대상을 확인한다.
  "CREATE TABLE IF NOT EXISTS cp_fund_terms(fund TEXT PRIMARY KEY, officer TEXT NOT NULL DEFAULT '', audience TEXT NOT NULL DEFAULT '', domains TEXT NOT NULL DEFAULT '', days INTEGER NOT NULL DEFAULT 30, pay_when TEXT NOT NULL DEFAULT '', pay_proof TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', agreed INTEGER NOT NULL DEFAULT 0, agreed_by TEXT NOT NULL DEFAULT '')",
  // 코드는 해시만 저장한다. 원문은 만든 순간 한 번만 내려받는다.
  'CREATE TABLE IF NOT EXISTS cp_fund_codes(code TEXT PRIMARY KEY, fund TEXT NOT NULL, uid TEXT, used INTEGER)',
  'CREATE INDEX IF NOT EXISTS cp_codes ON cp_fund_codes(fund)',
  'CREATE TABLE IF NOT EXISTS cp_fund_people(fund TEXT NOT NULL, uid TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(fund,uid))',
  // 조건 확정 단계가 생기기 전에 등록된 사업에도 빈 조건을 만들어, 정산 전에 정하게 한다.
  'INSERT OR IGNORE INTO cp_fund_terms(fund) SELECT id FROM cp_funds',
  'CREATE INDEX IF NOT EXISTS cp_items ON cp_settlement_items(settlement)',
  'CREATE INDEX IF NOT EXISTS cp_settle ON cp_settlements(store,state)',
  'CREATE TRIGGER IF NOT EXISTS cp_settle_history AFTER UPDATE OF state ON cp_settlements BEGIN INSERT INTO cp_log VALUES(NEW.id,NEW.state,NEW.actor,NEW.changed); END',
  'CREATE TRIGGER IF NOT EXISTS cp_fund_history AFTER UPDATE OF state ON cp_funds BEGIN INSERT INTO cp_log VALUES(NEW.id,NEW.state,NEW.actor,NEW.changed); END',
];
export const FUND_JOIN = ' LEFT JOIN cp_fund_offers fo ON fo.offer=o.id LEFT JOIN cp_funds f ON f.id=fo.fund ';
// 이미 쓰였거나 잡혀 있는 지원금. 취소된 거래는 예산으로 돌아간다.
const USED = "(SELECT coalesce(sum(x.support),0) FROM cp_fund_offers x JOIN cp_orders y ON y.offer=x.offer WHERE x.fund=f.id AND y.state!='cancelled' AND NOT " + lostSupport('y.id') + ')';
// 바인딩 1개: 현재 시각.
export const FUND_OPEN = ` (fo.offer IS NULL OR (f.state='active' AND f.ends>? AND ${USED}+fo.support<=f.budget)) `;
// 바인딩 1개: 구매자.
export const FUND_PERSON = " (fo.offer IS NULL OR (SELECT count(*) FROM cp_fund_offers x JOIN cp_orders y ON y.offer=x.offer WHERE x.fund=f.id AND y.buyer=? AND y.state!='cancelled')<f.per_person) ";
// 바인딩 2개: 쉼표로 감싼 확인된 이메일 도메인, 구매자. 대상이 정해진 사업은 확인된 사람만 쓴다.
export const FUND_ELIGIBLE = " (fo.offer IS NULL OR NOT EXISTS(SELECT 1 FROM cp_fund_terms q WHERE q.fund=f.id AND q.audience!='' AND instr(','||q.domains||',',?)=0 AND NOT EXISTS(SELECT 1 FROM cp_fund_people p WHERE p.fund=f.id AND p.uid=?))) ";
export const domainKey = (email) => ',' + (String(email || '').split('@')[1] || '!').toLowerCase() + ',';
const officerKey = (email) => String(email || '').toLowerCase() || '!';
const AMOUNT = '(SELECT coalesce(sum(support),0) FROM cp_settlement_items WHERE settlement=t.id)';
const UNPAID = "('open','confirmed','dispute')";

export async function readFunds(all, { uid, member, manager, email }, now) {
  const who = officerKey(email);
  const settlements = (where, ...a) =>
    all(
      `SELECT t.id,t.fund,t.store,t.state,t.until,t.memo,t.created,t.changed,s.name,s.owner=? mine,f.title,f.payer,f.kind,${AMOUNT} amount,
      (SELECT count(*) FROM cp_settlement_items WHERE settlement=t.id) count,
      (SELECT count(*) FROM cp_settlement_items i WHERE i.settlement=t.id AND i.kind='pay' AND ${openAsk('i.order_id')}) asks,
      (SELECT count(*) FROM cp_settlement_items i WHERE i.settlement=t.id AND i.kind='pay') pays,
      (SELECT count(*) FROM cp_settlement_items i WHERE i.settlement=t.id AND i.kind='pay' AND ${hasProof('i.order_id')}) proofs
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
          `SELECT fo.store,f.payer,f.title,count(*) count,sum(fo.support) amount,sum(CASE WHEN ${hasProof('r.id')} THEN 0 ELSE 1 END) unproven FROM cp_orders r JOIN cp_fund_offers fo ON fo.offer=r.offer JOIN cp_funds f ON f.id=fo.fund JOIN cp_stores s ON s.id=fo.store
          WHERE s.owner=? AND r.state='done' AND NOT ${lostSupport('r.id')} AND NOT EXISTS(SELECT 1 FROM cp_settlement_items i WHERE i.order_id=r.id AND i.kind='pay') GROUP BY fo.store,f.id`,
          uid,
        )
      : [],
    settlements: member ? await settlements('AND s.owner=?', uid) : [],
    // 담당자는 모든 사업을, 기관 담당자는 본인이 지정된 사업만 본다.
    funds: await all(
      `SELECT f.id,f.kind,f.payer,f.title,f.basis,f.minimum,f.discount,f.support,f.per_person,f.stock,f.budget,f.ends,f.state,
      q.officer,q.audience,q.domains,q.days,q.pay_when,q.pay_proof,q.note,q.agreed,q.officer=? officer_me,${USED} used,(SELECT count(*) FROM cp_fund_offers WHERE fund=f.id) stores,
      (SELECT count(*) FROM cp_fund_codes WHERE fund=f.id) codes,(SELECT count(*) FROM cp_fund_codes WHERE fund=f.id AND uid IS NOT NULL) codes_used,
      (SELECT coalesce(sum(x.support),0) FROM cp_fund_offers x JOIN cp_orders y ON y.offer=x.offer WHERE x.fund=f.id AND y.state='done' AND NOT ${lostSupport('y.id')} AND NOT EXISTS(SELECT 1 FROM cp_settlement_items i WHERE i.order_id=y.id AND i.kind='pay')) waiting,
      (SELECT coalesce(sum(i.support),0) FROM cp_settlement_items i JOIN cp_settlements t ON t.id=i.settlement WHERE t.fund=f.id AND t.state IN ('paid','received')) paid
      FROM cp_funds f JOIN cp_fund_terms q ON q.fund=f.id WHERE f.state!='dropped' AND (?=1 OR q.officer=?) ORDER BY f.state='closed',f.created DESC LIMIT 100`,
      who,
      manager ? 1 : 0,
      who,
    ),
    ledger: await settlements('AND (?=1 OR t.fund IN (SELECT fund FROM cp_fund_terms WHERE officer=?))', manager ? 1 : 0, who),
  };
}

const ACTIONS = new Set(['fund', 'fund_close', 'fund_reopen', 'join', 'settle', 'agree', 'dispute', 'received', 'pay', 'unpay', 'void', 'statement', 'fund_terms', 'fund_note', 'fund_start', 'fund_drop', 'codes', 'redeem', 'papers']);
export const isFundAction = (action) => ACTIONS.has(action);

export async function fundAction({ db, sql, all, one, check, word, num }, user, b, now, id) {
  const { uid, member, manager } = user;
  const action = b.action;
  const mustManage = () => check(manager && b.verified === true, '상인회 담당자만 할 수 있습니다.', 403);
  const ref = () => word(b.id, 64);
  const who = officerKey(user.email);
  const isOfficer = async (fund) => (await all('SELECT 1 FROM cp_fund_terms WHERE fund=? AND officer=?', fund, who)).length > 0;
  const mustRun = async (fund) => check(b.verified === true && (manager || (await isOfficer(fund))), '이 사업의 담당자만 할 수 있습니다.', 403);
  const plain = (v, max) => (String(v ?? '').trim() ? word(v, max) : '');
  if (action === 'fund') {
    mustManage();
    check(Object.hasOwn(FUND_KINDS, b.kind), '부담 주체를 선택하세요.');
    check(num(b.discount) < num(b.minimum), '할인액은 최소 주문액보다 작아야 합니다.');
    check(num(b.support) <= b.discount, '지원금은 할인액보다 클 수 없습니다.');
    check(b.discount % MONEY_UNIT === 0 && b.support % MONEY_UNIT === 0, `할인액과 지원금은 ${MONEY_UNIT}원 단위로 정해 주세요.`);
    check(num(b.budget, 1000000000) >= b.support, '예산은 쿠폰 한 장의 지원금보다 커야 합니다.');
    const officer = b.kind === 'agency' ? word(b.officer, 120).toLowerCase() : '';
    check(b.kind !== 'agency' || /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(officer), '기관 담당자의 이메일을 확인하세요.');
    check(!officer || officer !== who, '기관 담당자는 등록하는 사람과 다른 사람이어야 합니다.');
    const audience = plain(b.audience, 35);
    const domains = plain(b.domains, 120).toLowerCase().split(',').map((x) => x.trim().replace(/^@/, '')).filter(Boolean);
    check(domains.every((x) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x)), '이메일 주소의 @ 뒤쪽만 적어 주세요.');
    check(!domains.length || audience, '지원 대상을 먼저 적어 주세요.');
    const days = num(b.days, 365), values = [b.kind, word(b.payer), word(b.title), word(b.basis, 120), b.minimum, b.discount, b.support, num(b.per_person, 100), num(b.stock, 10000), b.budget, now + days * 86400000];
    if (b.id) {
      // 조건을 고치면 기관이 다시 확인해야 한다. 시작한 사업의 금액은 고칠 수 없다.
      const r = await db.batch([
        sql("UPDATE cp_funds SET kind=?,payer=?,title=?,basis=?,minimum=?,discount=?,support=?,per_person=?,stock=?,budget=?,ends=?,state='draft',actor=?,changed=? WHERE id=? AND state IN ('draft','agreed')", ...values, uid, now, ref()),
        sql("UPDATE cp_fund_terms SET officer=?,audience=?,domains=?,days=?,note='',agreed=0,agreed_by='' WHERE fund=? AND EXISTS(SELECT 1 FROM cp_funds WHERE id=fund AND state='draft')", officer, audience, domains.join(','), days, ref()),
      ]);
      check(r[0].meta.changes >= 1, '이미 시작한 사업은 고칠 수 없습니다. 새로 등록하세요.', 409);
      return { ok: true, id: b.id };
    }
    await db.batch([
      sql("INSERT INTO cp_funds VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?,?)", id, ...values, uid, now, now),
      sql('INSERT INTO cp_fund_terms(fund,officer,audience,domains,days) VALUES(?,?,?,?,?)', id, officer, audience, domains.join(','), days),
    ]);
    return { ok: true, id };
  } else if (action === 'fund_terms') {
    // 기관 담당자가 지정된 사업은 그 사람만, 상인회 부담 사업은 상인회 담당자가 정한다.
    check(b.verified === true, '내용을 확인해 주세요.', 403);
    const r = await db.batch([
      sql(
        "UPDATE cp_fund_terms SET pay_when=?,pay_proof=?,note='',agreed=?,agreed_by=? WHERE fund=? AND (officer=? OR (officer='' AND ?=1)) AND EXISTS(SELECT 1 FROM cp_funds WHERE id=fund AND (state IN ('draft','agreed') OR (state!='dropped' AND cp_fund_terms.pay_when='')))",
        word(b.pay_when, 120), word(b.pay_proof, 200), now, uid, ref(), who, manager ? 1 : 0,
      ),
      sql("UPDATE cp_funds SET state='agreed',actor=?,changed=? WHERE id=? AND state='draft' AND EXISTS(SELECT 1 FROM cp_fund_terms WHERE fund=cp_funds.id AND agreed>0)", uid, now, ref()),
    ]);
    check(r[0].meta.changes >= 1, '지정된 기관 담당자만 시작 전에 정할 수 있습니다.', 403);
  } else if (action === 'fund_note') {
    const r = await db.batch([
      sql("UPDATE cp_fund_terms SET note=?,agreed=0,agreed_by='' WHERE fund=? AND officer=? AND EXISTS(SELECT 1 FROM cp_funds WHERE id=fund AND state IN ('draft','agreed'))", word(b.note, 200), ref(), who),
      sql("UPDATE cp_funds SET state='draft',actor=?,changed=? WHERE id=? AND state='agreed' AND EXISTS(SELECT 1 FROM cp_fund_terms WHERE fund=cp_funds.id AND agreed=0)", uid, now, ref()),
    ]);
    check(r[0].meta.changes >= 1, '지정된 기관 담당자만 시작 전에 요청할 수 있습니다.', 403);
  } else if (action === 'fund_start') {
    mustManage();
    await one(
      "UPDATE cp_funds SET state='active',ends=?+(SELECT days FROM cp_fund_terms WHERE fund=cp_funds.id)*86400000,actor=?,changed=? WHERE id=? AND state='agreed' AND EXISTS(SELECT 1 FROM cp_fund_terms WHERE fund=cp_funds.id AND agreed>0 AND pay_when!='' AND pay_proof!='')",
      now, uid, now, ref(),
    );
  } else if (action === 'fund_drop') {
    mustManage();
    await one("UPDATE cp_funds SET state='dropped',actor=?,changed=? WHERE id=? AND state IN ('draft','agreed')", uid, now, ref());
  } else if (action === 'codes') {
    await mustRun(ref());
    const count = num(b.count, 500);
    const [f] = await all("SELECT (SELECT count(*) FROM cp_fund_codes WHERE fund=q.fund) n FROM cp_fund_terms q JOIN cp_funds f ON f.id=q.fund WHERE q.fund=? AND q.audience!='' AND f.state IN ('agreed','active')", ref());
    check(f, '지원 대상을 정한 사업의 조건이 확정된 뒤 만들 수 있습니다.', 409);
    check(f.n + count <= 20000, '한 사업의 코드는 20,000개까지 만들 수 있습니다.', 409);
    const codes = Array.from({ length: count }, newCode);
    await sql('INSERT INTO cp_fund_codes(code,fund) SELECT value,? FROM json_each(?)', ref(), JSON.stringify(await Promise.all(codes.map(hash)))).run();
    return { ok: true, codes };
  } else if (action === 'redeem') {
    const code = await hash(word(b.code, 40));
    const r = await db.batch([
      sql("UPDATE cp_fund_codes SET uid=?,used=? WHERE code=? AND uid IS NULL AND EXISTS(SELECT 1 FROM cp_funds WHERE id=fund AND state IN ('agreed','active')) AND NOT EXISTS(SELECT 1 FROM cp_fund_people p WHERE p.fund=cp_fund_codes.fund AND p.uid=?)", uid, now, code, uid),
      sql('INSERT OR IGNORE INTO cp_fund_people SELECT fund,uid,? FROM cp_fund_codes WHERE code=? AND uid=?', now, code, uid),
    ]);
    check(r[0].meta.changes >= 1, '이미 썼거나 맞지 않는 코드입니다. 받은 곳에 확인해 주세요.', 409);
  } else if (action === 'papers') {
    check(manager || (await isOfficer(ref())), '이 사업의 담당자만 볼 수 있습니다.', 403);
    const [f] = await all("SELECT f.*,q.audience,q.days,q.pay_when,q.pay_proof FROM cp_funds f JOIN cp_fund_terms q ON q.fund=f.id WHERE f.id=? AND f.state!='dropped'", ref());
    check(f, '사업을 찾을 수 없습니다.', 404);
    return papers(f);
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
    check((await all("SELECT 1 FROM cp_fund_terms WHERE fund=? AND agreed>0 AND pay_when!=''", fund)).length, '지급시기와 증빙방식을 먼저 정해 주세요.', 409);
    const stores = await all('SELECT store FROM cp_fund_offers WHERE fund=?', fund);
    let count = 0;
    for (const { store } of stores) {
      const sid = crypto.randomUUID();
      const r = await db.batch([
        // 손님의 취소 요청을 매장이 아직 확인하지 않았거나 결제 증빙이 없는 거래는 다음 정산으로 미룬다(2026-12-31 회장 결정: 증빙 필수).
        sql(`INSERT OR IGNORE INTO cp_settlement_items SELECT r.id,'pay',?,fo.support FROM cp_orders r JOIN cp_fund_offers fo ON fo.offer=r.offer WHERE fo.fund=? AND fo.store=? AND r.state='done' AND r.updated<=? AND NOT ${lostSupport('r.id')} AND NOT ${openAsk('r.id')} AND ${hasProof('r.id')}`, sid, fund, store, until),
        sql(`INSERT OR IGNORE INTO cp_settlement_items SELECT p.order_id,'back',?,-p.support FROM cp_settlement_items p JOIN cp_settlements t ON t.id=p.settlement JOIN cp_orders r ON r.id=p.order_id WHERE p.kind='pay' AND t.state IN ('paid','received') AND t.fund=? AND t.store=? AND (r.state='cancelled' OR ${lostSupport('r.id')})`, sid, fund, store),
        sql("INSERT INTO cp_settlements(id,fund,store,until,actor,created,changed) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cp_settlement_items WHERE settlement=?)", sid, fund, store, until, uid, now, now, sid),
      ]);
      count += r[2].meta.changes >= 1 ? 1 : 0;
    }
    const [left] = await all(`SELECT count(*) n FROM cp_orders r JOIN cp_fund_offers fo ON fo.offer=r.offer WHERE fo.fund=? AND r.state='done' AND r.updated<=? AND NOT ${lostSupport('r.id')} AND NOT ${hasProof('r.id')} AND NOT EXISTS(SELECT 1 FROM cp_settlement_items i WHERE i.order_id=r.id AND i.kind='pay')`, fund, until);
    check(count > 0, left.n ? `결제 증빙이 없는 거래 ${left.n}건만 남아 있어 정산할 수 없습니다. 매장에 증빙을 요청해 주세요.` : '새로 정산할 거래가 없습니다.', 409);
    return { ok: true, count, unproven: left.n };
  } else if (['agree', 'dispute', 'received'].includes(action)) {
    check(member && b.confirm === true, '내용을 확인해 주세요.', 403);
    const [to, a, c] = { agree: ['confirmed', 'open', 'open'], dispute: ['dispute', 'open', 'confirmed'], received: ['received', 'paid', 'paid'] }[action];
    await one(
      `UPDATE cp_settlements AS t SET state=?,actor=?,changed=? WHERE id=? AND state IN (?,?) AND ${AMOUNT}=? AND store IN (SELECT id FROM cp_stores WHERE owner=?)`,
      to, uid, now, ref(), a, c, Number(b.amount), uid,
    );
  } else if (action === 'pay') {
    const [t] = await all('SELECT fund FROM cp_settlements WHERE id=?', ref());
    check(t, '정산서를 찾을 수 없습니다.', 404);
    await mustRun(t.fund);
    const [miss] = await all(`SELECT count(*) n FROM cp_settlement_items i WHERE i.settlement=? AND i.kind='pay' AND NOT ${hasProof('i.order_id')}`, ref());
    check(!miss.n, `결제 증빙이 없는 거래가 ${miss.n}건 있습니다. 매장이 증빙을 남긴 뒤 지급해 주세요.`, 409);
    // 본인 매장의 지급 확인은 다른 담당자가 한다. 화면에 보인 금액과 지금 금액이 다르면 거절한다.
    await one(
      `UPDATE cp_settlements AS t SET state='paid',memo=?,actor=?,changed=? WHERE id=? AND state IN ('open','confirmed') AND ${AMOUNT}=? AND store IN (SELECT id FROM cp_stores WHERE owner!=?)`,
      word(b.memo, 120), uid, now, ref(), Number(b.amount), uid,
    );
  } else if (action === 'unpay') {
    mustManage();
    await one(
      `UPDATE cp_settlements SET state='open',memo='',actor=?,changed=? WHERE id=? AND state='paid' AND store IN (SELECT id FROM cp_stores WHERE owner!=?) AND NOT EXISTS(SELECT 1 FROM cp_settlement_items p JOIN cp_orders r ON r.id=p.order_id WHERE p.settlement=cp_settlements.id AND p.kind='pay' AND (r.state!='done' OR ${lostSupport('r.id')}))`,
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
    const scope = b.fund ? word(b.fund, 64) : (await all('SELECT fund FROM cp_settlements WHERE id=?', ref()))[0]?.fund || '';
    const all_stores = manager || (await isOfficer(scope));
    check(member || all_stores, '권한이 없습니다.', 403);
    return {
      rows: await all(
        `SELECT t.id settlement,t.state,t.memo,s.name,f.payer,f.title,i.kind,i.support,substr(r.id,1,8) code,r.updated,r.gross-COALESCE((SELECT cancelled FROM cp_partials WHERE order_id=r.id),0) gross,o.discount,r.method,r.id order_id,(SELECT count(*) FROM ledger_evidence e WHERE e.scope='cgpass' AND e.entry_id=r.id AND e.deleted_at IS NULL) photos,
        (SELECT approval FROM cp_order_proofs WHERE order_id=r.id) approval,n.proof_kind,n.paid_on,n.last4
        FROM cp_settlement_items i JOIN cp_settlements t ON t.id=i.settlement JOIN cp_funds f ON f.id=t.fund JOIN cp_stores s ON s.id=t.store JOIN cp_orders r ON r.id=i.order_id JOIN cp_offers o ON o.id=r.offer LEFT JOIN cp_proof_notes n ON n.order_id=r.id
        WHERE (t.id=? OR t.fund=?) AND t.state!='void' AND (?=1 OR s.owner=?) ORDER BY s.name,r.updated LIMIT 5000`,
        b.id ? ref() : '', b.fund ? word(b.fund, 64) : '', all_stores ? 1 : 0, uid,
      ),
    };
  }
  return { ok: true, id };
}
// 환불: 아직 지급 전이면 정산서에서 빼고 매장이 다시 확인하게 한다. 이미 지급했으면 다음 정산서에서 차감된다.
export function refundCleanup(sql, order, uid, now) {
  const unpaid = `SELECT i.settlement FROM cp_settlement_items i JOIN cp_settlements t ON t.id=i.settlement JOIN cp_orders r ON r.id=i.order_id WHERE i.order_id=? AND i.kind='pay' AND (r.state='cancelled' OR ${lostSupport('r.id')}) AND t.state IN ${UNPAID}`;
  return [
    sql(`UPDATE cp_settlements SET state='open',actor=?,changed=? WHERE id IN (${unpaid})`, uid, now, order),
    sql(`DELETE FROM cp_settlement_items WHERE order_id=? AND kind='pay' AND settlement IN (${unpaid})`, order, order),
  ];
}
// 헷갈리는 글자(0,O,1,I,L)를 뺀 10자리. 로그인한 사람만 입력할 수 있다.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function newCode() {
  let out = '';
  while (out.length < 10) for (const n of crypto.getRandomValues(new Uint8Array(16))) if (n < 248 && out.length < 10) out += LETTERS[n % 31];
  return out.slice(0, 5) + '-' + out.slice(5);
}
async function hash(code) {
  const clean = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cgpass:' + clean));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
