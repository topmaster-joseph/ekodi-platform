// EKODI-EXPERT-COUNCIL-001 (소유자 승인 2027-01-01) — 전문가 회의가 고를 수 있는 실행안 목록.
//
// 전문가 AI 는 이 목록 안에서만 고른다. 밖으로 나가는 문구는 여기 적힌 그대로이고 AI 가 새로 쓰지 않는다.
// 바깥에 게시하거나 사람이 움직여야 하는 안은 모두 최고관리자가 한 번 승인해야 실행된다.
export const EXPERT_COUNCIL_POLICY = 'EKODI-EXPERT-COUNCIL-001';
export const HOMEPAGE_LANE = 'homepage';
const LINK = 'https://ekodi.kr/homepage';
const IMAGE = 'https://ekodi.kr/shell/assets/og/sites/homepage.jpg';
const PRICE = '제작비 0원 · 부가세 포함 월 9,900원부터';
const post = (id, label, audience, title, body) => Object.freeze({
  id: `social:${id}`, kind: 'social', label, audience, shareCode: `homepage-${id}`,
  title, caption: `${body}\n${PRICE}`, imageUrl: IMAGE, publicUrl: LINK,
});

export const HOMEPAGE_CHOICES = Object.freeze([
  post('store', '매장 대상 소셜 게시', '매장·가게', '우리 가게 홈페이지, 월 9,900원부터',
    '사진과 글만 보내 주세요. 만들고 고치는 일은 에코디가 맡겠습니다.\n가게 소개와 전화, 지도를 휴대폰 한 화면에 담아 드립니다.'),
  post('church', '교회 대상 소셜 게시', '교회', '우리 교회를 처음 만나는 한 페이지',
    '교회 소개와 전화, 오시는 길을 휴대폰에서 바로 볼 수 있게 담아 드립니다.\n사진과 글만 보내 주시면 에코디가 만들고 돌봅니다.'),
  post('group', '단체·기관 대상 소셜 게시', '단체·동문회·기관', '단체 홈페이지, 만들고 나서가 걱정이라면',
    '활동 소개와 연락처를 한 페이지에 정리해 드립니다.\n매달 정해진 횟수만큼 내용을 고쳐 드리니 담당자가 바뀌어도 이어집니다.'),
  Object.freeze({ id: 'visit:local', kind: 'visit', label: '이웃 매장 직접 안내', audience: '무안 청계면 매장',
    title: '가까운 매장 세 곳에 홈페이지 예시를 직접 보여 드리기', caption: '운영 중인 BBQ 무안청계점 화면을 휴대폰으로 보여 드리고 상담을 여쭙니다.' }),
]);
export const homepageChoice = id => HOMEPAGE_CHOICES.find(choice => choice.id === id) || null;

/** 소셜 게시 모듈이 읽는 승인된 안. 승인 전·정지·실패는 모두 null(게시하지 않음). */
export async function approvedHomepagePost(env = {}) {
  if (String(env.EXPERT_COUNCIL_ENABLED ?? 'true').toLowerCase() === 'false' || !env.DB?.prepare) return null;
  try {
    const row = await env.DB.prepare('SELECT phase,choice,paused FROM expert_council_state WHERE lane=?').bind(HOMEPAGE_LANE).first();
    if (row?.phase !== 'running' || Number(row.paused) === 1) return null;
    const choice = homepageChoice(row.choice);
    return choice?.kind === 'social' ? { ...choice, kind: 'homepage', name: choice.title, oneLine: choice.caption, price: 0 } : null;
  } catch { return null; }
}
