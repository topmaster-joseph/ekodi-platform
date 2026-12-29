// 청계잇다·청계패스 예산 참여 신청(2026-12-29 회장 지시: 불특정 다수에게 제안서를 공개하고 신청을 받는다).
// 신청은 계약이나 모금이 아니다. 이 단계에서 돈을 받지 않으며, 상인회 검토 → 협약 → 지원사업 등록으로 이어진다.
export const sponsorTables = [
  "CREATE TABLE IF NOT EXISTS cp_sponsors(id TEXT PRIMARY KEY, uid TEXT NOT NULL, email TEXT NOT NULL, org TEXT NOT NULL, person TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, area TEXT NOT NULL, budget INTEGER NOT NULL, audience TEXT NOT NULL DEFAULT '', message TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL DEFAULT '', fund TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, changed INTEGER NOT NULL)",
  'CREATE INDEX IF NOT EXISTS cp_sponsor_uid ON cp_sponsors(uid)',
];
export const SPONSOR_KINDS = Object.freeze(['기업', '공공기관·대학', '단체', '개인']);
export const SPONSOR_AREAS = Object.freeze(['청계패스 할인쿠폰', '청계잇다 행사·프로그램', '함께 상의']);
// 진행하지 않기로 한 신청의 개인정보는 6개월 뒤 지운다.
export const KEEP_MS = 180 * 86400000;
const ACTIONS = new Set(['sponsor', 'sponsor_reply', 'sponsor_cancel']);
export const isSponsorAction = (a) => ACTIONS.has(a);

export async function readSponsors(all, { uid, manager }, now) {
  if (manager) await all("DELETE FROM cp_sponsors WHERE state='declined' AND changed<?", now - KEEP_MS);
  return {
    mySponsors: await all('SELECT id,org,kind,area,budget,audience,state,note,created FROM cp_sponsors WHERE uid=? ORDER BY created DESC LIMIT 10', uid),
    sponsors: manager
      ? await all("SELECT id,email,org,person,phone,kind,area,budget,audience,message,state,note,fund,created FROM cp_sponsors ORDER BY state!='new',created DESC LIMIT 200")
      : [],
  };
}
export async function sponsorAction({ sql, all, one, check, word, num }, user, b, now, id) {
  const plain = (v, max) => (String(v ?? '').trim() ? word(v, max) : '');
  if (b.action === 'sponsor') {
    check(user.email, '이메일이 확인된 계정으로 로그인해 주세요.', 403);
    check(b.agree === true, '개인정보 수집에 동의해 주세요.');
    check(SPONSOR_KINDS.includes(b.kind) && SPONSOR_AREAS.includes(b.area), '신청 내용을 확인해 주세요.');
    check(![b.org, b.person, b.audience, b.message].some((v) => /[<>]/.test(String(v ?? ''))), '< > 기호는 쓸 수 없습니다. 빼고 다시 보내 주세요.');
    const phone = String(b.phone || '').replace(/[^0-9]/g, '');
    check(!phone || /^0\d{8,10}$/.test(phone), '전화번호를 확인해 주세요.');
    const [{ n }] = await all("SELECT count(*) n FROM cp_sponsors WHERE uid=? AND state IN ('new','talking')", user.uid);
    check(n < 3, '검토 중인 신청이 3건 있습니다. 답변을 받은 뒤 다시 신청해 주세요.', 409);
    await sql("DELETE FROM cp_sponsors WHERE state='declined' AND changed<?", now - KEEP_MS).run();
    await one(
      "INSERT INTO cp_sponsors VALUES(?,?,?,?,?,?,?,?,?,?,?,'new','','',?,?)",
      id, user.uid, user.email, word(b.org), word(b.person, 20), phone, b.kind, b.area, num(b.budget, 1000000000), plain(b.audience, 35), plain(b.message, 300), now, now,
    );
  } else if (b.action === 'sponsor_reply') {
    check(user.manager && b.verified === true, '상인회 담당자만 할 수 있습니다.', 403);
    check(['talking', 'declined'].includes(b.state), '처리 상태를 확인해 주세요.');
    await one("UPDATE cp_sponsors SET state=?,note=?,changed=? WHERE id=? AND state IN ('new','talking')", b.state, word(b.note, 200), now, word(b.id, 64));
  } else {
    // 신청자가 거두면 신청 기록과 연락처를 바로 지운다.
    await one("DELETE FROM cp_sponsors WHERE id=? AND uid=? AND state IN ('new','talking')", word(b.id, 64), user.uid);
  }
  return { ok: true, id };
}
/** 신청을 지원사업으로 등록하면 서로 연결한다. */
export const linkSponsor = (sql, request, fund, now) =>
  sql("UPDATE cp_sponsors SET state='accepted',fund=?,note='',changed=? WHERE id=? AND state IN ('new','talking')", fund, now, String(request)).run();
