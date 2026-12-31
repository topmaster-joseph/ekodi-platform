// 청계패스 오픈 전 상인 의견수렴(2026-12-31 회장 지시). 임원회 검토와는 별개이며, 의견은 참고 자료이지 투표가 아니다.
// - 로그인 없이 1분 안에 답한다. 매장 이름과 연락처는 선택이다(비우면 익명).
// - 답변은 상인회 담당자만 본다. 180일이 지나면 지운다. 인터넷 주소는 저장하지 않고 하루짜리 해시로 도배만 막는다.
export const OPINION_KEEP_MS = 180 * 86400000;
export const OPINION_QUESTIONS = Object.freeze([
  { id: 'join', text: '청계패스가 열리면 참여하시겠습니까?', options: ['바로 참여하겠다', '조건을 보고 정하겠다', '다른 가게를 지켜보겠다', '참여하지 않겠다'] },
  { id: 'discount', text: '할인 비용은 어디까지 괜찮으십니까?', options: ['매장이 부담해도 괜찮다', '상인회나 기관과 나누면 괜찮다', '전액 지원될 때만 하겠다', '아직 모르겠다'] },
  { id: 'points', text: '손님 적립(매장 2.5% + 상인회 2.5%)은 어떻습니까?', options: ['찬성한다', '비율을 낮추면 좋겠다', '적립은 필요 없다', '아직 모르겠다'] },
  // 2026-12-31 회장 승인: 로그인이 어려운 손님을 위한 번호 적립이 필요한지 묻는다. 아직 없는 기능이다.
  { id: 'number', text: '손님이 휴대폰번호만 말해도 적립되는 방식이 필요하십니까? (지금은 손님이 로그인해야 적립됩니다)', options: ['꼭 필요하다', '있으면 좋겠다', '지금 방식이면 된다', '아직 모르겠다'] },
  { id: 'proof', text: '지원 쿠폰은 카드 영수증 사진이나 현금 기록이 있어야 정산됩니다. 하실 수 있겠습니까?', options: ['할 수 있다', '더 간단하면 하겠다', '바빠서 어렵다'] },
  { id: 'worry', text: '걱정되는 점을 모두 골라 주세요.', many: true, options: ['할인 비용', '휴대폰 사용이 어려움', '바쁜 시간의 확인', '증빙 올리기', '정산이 늦어짐', '손님이 적을 것 같음', '환불과 다툼', '걱정 없음'] },
]);
export const opinionTables = [
  "CREATE TABLE IF NOT EXISTS cp_opinions(id TEXT PRIMARY KEY, shop TEXT NOT NULL, phone TEXT NOT NULL, answers TEXT NOT NULL, message TEXT NOT NULL, sender TEXT NOT NULL, created INTEGER NOT NULL)",
  'CREATE INDEX IF NOT EXISTS cp_opinions_at ON cp_opinions(created)',
  'CREATE TABLE IF NOT EXISTS cp_opinion_round(id TEXT PRIMARY KEY, running INTEGER NOT NULL, closes TEXT NOT NULL, actor TEXT NOT NULL, changed INTEGER NOT NULL)',
];
const PER_SENDER = 5, TOTAL = 2000;
const kst = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);
/** 접수 상태. 마감일은 그날 밤 12시까지. 정한 적이 없으면 마감일 없이 접수 중이다. */
export async function opinionRound(all, now) {
  const [r] = await all("SELECT running,closes FROM cp_opinion_round WHERE id='pre-open'"), closes = r?.closes || '';
  return { open: r ? Boolean(r.running) && (!closes || kst(now) <= closes) : true, running: r ? Boolean(r.running) : true, closes };
}
async function sender(ip, now) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cgpass-opinion|' + kst(now) + '|' + (ip || 'unknown'))));
  return [...h.slice(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
/** 로그인하지 않은 상인의 의견 1건. */
export async function submitOpinion({ sql, all, check }, b, ip, now = Date.now()) {
  if (b.website) return { ok: true }; // 자동 등록 프로그램만 채우는 숨은 칸
  check((await opinionRound(all, now)).open, '의견 받는 기간이 끝났습니다. 상인회에 직접 말씀해 주세요.', 409);
  const line = (v, max, label) => { const t = String(v ?? '').replace(/\r\n?/g, '\n').trim(); check(t.length <= max, `${label}은(는) ${max}자까지 적을 수 있습니다.`); check(!/[<>]/.test(t) && !/[\x00-\x09\x0b-\x1f]/.test(t), '< > 기호는 쓸 수 없습니다.'); return t; };
  const answers = {};
  for (const q of OPINION_QUESTIONS) {
    const v = b.answers?.[q.id];
    if (q.many) {
      const list = [...new Set(Array.isArray(v) ? v : [])];
      check(list.every((x) => q.options.includes(x)), '답을 다시 골라 주세요.');
      answers[q.id] = list;
    } else { check(q.options.includes(v), `「${q.text}」에 답해 주세요.`); answers[q.id] = v; }
  }
  const shop = line(b.shop, 35, '매장 이름').replace(/\n/g, ' '), message = line(b.message, 500, '의견'), phone = String(b.phone || '').replace(/\D/g, '');
  check(!phone || /^0\d{8,10}$/.test(phone), '전화번호를 확인해 주세요.');
  check(!phone || b.agree === true, '연락처를 남기시려면 개인정보 수집에 동의해 주세요.');
  const from = await sender(ip, now), [n] = await all('SELECT count(*) total,sum(CASE WHEN sender=? THEN 1 ELSE 0 END) mine FROM cp_opinions', from);
  check(Number(n.mine || 0) < PER_SENDER && n.total < TOTAL, '오늘은 더 보낼 수 없습니다. 상인회에 직접 말씀해 주세요.', 429);
  await sql('DELETE FROM cp_opinions WHERE created<?', now - OPINION_KEEP_MS).run();
  await sql('INSERT INTO cp_opinions VALUES(?,?,?,?,?,?,?)', crypto.randomUUID(), shop, phone, JSON.stringify(answers), message, from, now).run();
  return { ok: true };
}
export async function readOpinions(all, { manager }, now) {
  const round = await opinionRound(all, now);
  if (!manager) return { opinion: { open: round.open, closes: round.closes } };
  await all('DELETE FROM cp_opinions WHERE created<?', now - OPINION_KEEP_MS);
  const list = (await all('SELECT id,shop,phone,answers,message,created FROM cp_opinions ORDER BY created DESC LIMIT ' + TOTAL)).map((x) => ({ ...x, answers: JSON.parse(x.answers) }));
  return { opinion: { ...round, list } };
}
export const isOpinionAction = (a) => a === 'opinion_round' || a === 'opinion_drop';
export async function opinionAction({ sql, one, check, word }, user, b, now) {
  check(user.manager && b.verified === true, '상인회 담당자만 할 수 있습니다.', 403);
  if (b.action === 'opinion_drop') { await one('DELETE FROM cp_opinions WHERE id=?', word(b.id, 64)); return { ok: true }; }
  const closes = String(b.closes || '');
  check(typeof b.running === 'boolean' && (closes === '' || (/^\d{4}-\d{2}-\d{2}$/.test(closes) && Number.isFinite(Date.parse(closes)))), '마감일을 확인해 주세요.');
  check(!b.running || !closes || closes >= kst(now), '마감일은 오늘 이후로 정해 주세요.');
  await sql("INSERT INTO cp_opinion_round VALUES('pre-open',?,?,?,?) ON CONFLICT(id) DO UPDATE SET running=excluded.running,closes=excluded.closes,actor=excluded.actor,changed=excluded.changed", b.running ? 1 : 0, closes, user.uid, now).run();
  return { ok: true };
}
