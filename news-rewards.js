// 청계잇다 새 일정 등록 보상(2026-12-29 회장 지시: 행사 7일 전까지 등록하고 검토 후 공개된 건, 건당 2,000원·1인 월 3건·월 10만 원).
// - 현금이 아니라 청계패스 「상인회 적립금」으로 준다. 모든 정회원 매장에서 쓰이고, 쓰일 때만 상인회가 매장에 정산한다.
// - 등록은 로그인 없이, 받을 때만 로그인한다. 등록자에게는 한 번만 보이는 보상 코드를 주고 해시만 저장한다.
// - 처음 배포 상태는 「꺼짐」. 임원회 의결 뒤 상인회 담당자가 켠다(상인회 비용이 생기는 결정).
// 청계잇다(소식)와 청계패스는 같은 D1을 쓴다. 소식 쪽은 대상 지정까지, 지급은 청계패스에서만 한다.
export const REWARD = Object.freeze({ amount: 2000, person: 3, budget: 100000, days: 7 });
export const rewardTables = [
  "CREATE TABLE IF NOT EXISTS cp_news_program(id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0, amount INTEGER NOT NULL, person INTEGER NOT NULL, budget INTEGER NOT NULL, actor TEXT NOT NULL DEFAULT '', changed INTEGER NOT NULL DEFAULT 0)",
  // state: waiting(검토 전·대상 아님) · ready(보상 대상, 받기 전) · paid(지급). 소식 한 건에 한 번만.
  "CREATE TABLE IF NOT EXISTS cp_news_rewards(news TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, state TEXT NOT NULL DEFAULT 'waiting', reviewer TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, uid TEXT, amount INTEGER NOT NULL DEFAULT 0, paid INTEGER)",
  'CREATE INDEX IF NOT EXISTS cp_news_paid ON cp_news_rewards(paid)',
];
const ready = new WeakSet();
async function ensure(db) {
  if (ready.has(db)) return;
  for (const q of rewardTables) await db.prepare(q).run();
  ready.add(db);
}
const PROGRAM = 'cheonggye', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const month = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 7);
const PAID_MONTH = "strftime('%Y-%m',paid/1000,'unixepoch','+9 hours')";
export async function codeHash(v) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('news-reward|' + String(v).toUpperCase().replace(/[^A-Z0-9]/g, '')));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function newCode() {
  let s = '';
  while (s.length < 10) for (const x of crypto.getRandomValues(new Uint8Array(16))) if (x < 248 && s.length < 10) s += LETTERS[x % 31];
  return s.slice(0, 5) + '-' + s.slice(5);
}
const shape = (p) => ({ enabled: Boolean(p?.enabled), amount: Number(p?.amount ?? REWARD.amount), person: Number(p?.person ?? REWARD.person), budget: Number(p?.budget ?? REWARD.budget), days: REWARD.days });
const readProgram = async (db) => shape((await db.prepare('SELECT * FROM cp_news_program WHERE id=?').bind(PROGRAM).all()).results?.[0]);

/** 소식 화면에 보일 안내. 꺼져 있으면 null. */
export async function rewardNotice(db) {
  await ensure(db);
  const p = await readProgram(db);
  return p.enabled ? { amount: p.amount, person: p.person, days: p.days } : null;
}
/** 등록 직후: 행사일이 7일 이상 남은 일정이면 보상 코드를 만든다. 원문은 이때 한 번만 돌려준다. */
export async function issueReward(db, { id, event, today, now }) {
  if (!event || (Date.parse(event) - Date.parse(today)) / 86400000 < REWARD.days || !(await rewardNotice(db))) return '';
  const code = newCode();
  await db.prepare('INSERT INTO cp_news_rewards(news,code,created) VALUES(?,?,?)').bind(id, await codeHash(code), now).run();
  return code;
}
/** 담당자 검토: 공개하면서 보상 대상으로 정하거나 푼다. 이미 지급한 건은 그대로 둔다. */
export async function markReward(db, id, on, email) {
  await ensure(db);
  await db.prepare("UPDATE cp_news_rewards SET state=?,reviewer=? WHERE news=? AND state!='paid'").bind(on ? 'ready' : 'waiting', on ? String(email || '').toLowerCase() : '', id).run();
}
export async function rewardStates(db) {
  await ensure(db);
  return new Map(((await db.prepare('SELECT news,state FROM cp_news_rewards ORDER BY created DESC LIMIT 1000').all()).results || []).map((r) => [r.news, r.state]));
}

// ---- 청계패스 쪽 ----
export const isRewardAction = (a) => a === 'news_program' || a === 'news_reward';
export async function readRewards(all, { uid, manager }, now) {
  const p = shape((await all('SELECT * FROM cp_news_program WHERE id=?', PROGRAM))[0]);
  const mine = await all("SELECT amount,paid FROM cp_news_rewards WHERE uid=? AND state='paid' ORDER BY paid DESC LIMIT 20", uid);
  const out = { news: { ...p, mine } };
  if (manager) {
    out.news.months = await all(`SELECT ${PAID_MONTH} month,count(*) n,sum(amount) amount FROM cp_news_rewards WHERE state='paid' GROUP BY month ORDER BY month DESC LIMIT 12`);
    out.news.ready = Number((await all("SELECT count(*) n FROM cp_news_rewards WHERE state='ready'"))[0]?.n || 0);
  }
  return out;
}
export async function rewardAction({ db, sql, all, one, check, word }, user, b, now) {
  const { uid } = user;
  if (b.action === 'news_program') {
    check(user.manager && b.verified === true, '상인회 담당자 확인이 필요합니다.', 403);
    const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
    check(typeof b.enabled === 'boolean' && whole(b.amount, 100, 10000) && b.amount % 100 === 0 && whole(b.person, 1, 30) && whole(b.budget, b.amount, 1000000), '건당 금액(100원 단위), 1인 건수, 월 총액을 확인해 주세요.');
    await one(`INSERT INTO cp_news_program(id,enabled,amount,person,budget,actor,changed) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,amount=excluded.amount,person=excluded.person,budget=excluded.budget,actor=excluded.actor,changed=excluded.changed`, PROGRAM, b.enabled ? 1 : 0, b.amount, b.person, b.budget, uid, now);
    return { ok: true };
  }
  const p = shape((await all('SELECT * FROM cp_news_program WHERE id=?', PROGRAM))[0]);
  check(p.enabled, '지금은 소식 등록 보상을 쉬고 있습니다.', 409);
  const code = await codeHash(word(b.code, 40)), [r] = await all('SELECT news,state,reviewer FROM cp_news_rewards WHERE code=?', code);
  check(r, '보상 코드를 다시 확인해 주세요.', 404);
  check(r.state !== 'paid', '이미 받은 보상입니다.', 409);
  check(r.state === 'ready', '아직 검토 중이거나 보상 대상이 아닌 소식입니다.', 409);
  // 검토한 사람이 자기가 승인한 보상을 받지 못하게 한다.
  check(user.email && user.email !== r.reviewer, user.email ? '직접 검토한 소식의 보상은 받을 수 없습니다.' : '이메일이 확인된 계정으로 로그인해 주세요.', 403);
  const m = month(now), IN = `state='paid' AND ${PAID_MONTH}=?`;
  const [u] = await all(`SELECT (SELECT count(*) FROM cp_news_rewards WHERE uid=? AND ${IN}) mine,(SELECT coalesce(sum(amount),0) FROM cp_news_rewards WHERE ${IN}) total`, uid, m, m);
  check(u.mine < p.person, `이번 달 보상 ${p.person}건을 모두 받았습니다. 이 코드는 다음 달에 쓸 수 있습니다.`, 409);
  check(u.total + p.amount <= p.budget, '이번 달 보상 예산이 모두 쓰였습니다. 이 코드는 다음 달에 쓸 수 있습니다.', 409);
  // 한도를 지급 문장 안에서 다시 확인해 동시 요청에도 넘지 않게 한다. 두 문장은 한 묶음으로 처리된다.
  const done = await db.batch([
    sql(`UPDATE cp_news_rewards SET state='paid',uid=?,amount=?,paid=? WHERE code=? AND state='ready'
      AND EXISTS(SELECT 1 FROM local_news_items WHERE id=cp_news_rewards.news AND state='public')
      AND (SELECT count(*) FROM cp_news_rewards WHERE uid=? AND ${IN})<? AND (SELECT coalesce(sum(amount),0) FROM cp_news_rewards WHERE ${IN})+?<=?`, uid, p.amount, now, code, uid, m, p.person, m, p.amount, p.budget),
    sql("INSERT OR IGNORE INTO cp_points(order_id,kind,uid,store,base,store_part,cgma_part,at) SELECT 'news:'||news,'earn',uid,'',0,0,amount,paid FROM cp_news_rewards WHERE code=? AND state='paid'", code),
  ]);
  check(done[0].meta.changes >= 1, '보상을 받지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.', 409);
  return { ok: true, amount: p.amount };
}
