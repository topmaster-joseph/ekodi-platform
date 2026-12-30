// BIBLE-INVITATION-001 (최고관리자 지시 2026-12-30)
// 말씀대화 중 공동체가 필요해 보일 때만 토요모임·주일모임을 소개하고, 참여를 원하면 홈페이지와 연락처를 알린다.
// 시간·장소·연락처는 AI가 쓰지 않고 여기 등록한 공개 정보만 보여 준다.
export const GATHERINGS = Object.freeze([
  { name: '토요모임', host: '에코디선교회', when: '매주 토요일 오전 11시', about: '성경을 읽고 토론하며 함께 식사합니다. 처음 오셔도 좋습니다.', url: 'https://ekodi.kr/mission' },
  { name: '주일모임', host: '에코디교회', when: '매주 일요일 오전 11시', about: '함께 예배하고 말씀을 나눕니다.', url: 'https://ekodi.kr/church' },
]);
export const GATHERING_PLACE = '전남광주통합특별시 무안군 청계면 백련동1길 17-4, 1층 에코디교회';
export const GATHERING_CONTACT = Object.freeze({ name: '정찬균 목사', phone: '010-3501-8542' });

const CRISIS = /(죽고\s*싶|자살|자해|학대|폭행|폭력|맞았|때려|때렸|위협)/;
const REFUSE = /(않|싫|안\s*가|부담|말고|그만)/;
const JOIN = /((참여|참석|함께)\s*(하고|하려|할\s*수|해도|하면|신청|방법)|(모임|교회|예배)[^.?!]{0,14}(언제|어디|몇\s*시|시간|장소|주소|가고\s*싶|나가고\s*싶|가\s*보고|가도|있나요|있어요|알려|소개|추천)|(에코디|목사님)[^.?!]{0,10}(연락처|전화|주소|만나))/;
const NEED = /(외롭|외로|혼자|고립|나눌\s*사람|말할\s*사람|이야기할\s*사람|기도해\s*줄|같이\s*읽|함께\s*읽|공동체|신앙생활[^.?!]{0,10}(힘|어려|막막)|교회를?\s*(떠났|쉬고|안\s*다|못\s*나))/;
const HAS_CHURCH = /(우리|저희|다니는|섬기는|본)\s*교회/;

/** 'join' 참여 의사를 밝힘 · 'intro' 함께할 필요가 보임(최근에 소개한 적 없을 때만) · '' 권하지 않음 */
export function invitationKind(message = '', { invited = false } = {}) {
  const text = String(message);
  if (CRISIS.test(text)) return '';
  if (JOIN.test(text) && !REFUSE.test(text)) return 'join';
  if (!invited && NEED.test(text) && !REFUSE.test(text) && !HAS_CHURCH.test(text)) return 'intro';
  return '';
}

export function invitationCard(kind) {
  if (!kind) return null;
  const card = { kind, gatherings: GATHERINGS.map(({ url, ...item }) => (kind === 'join' ? { ...item, url } : item)) };
  if (kind === 'join') Object.assign(card, { place: GATHERING_PLACE, contact: GATHERING_CONTACT, note: '특별모임이 있는 주에는 시간이 달라질 수 있으니 홈페이지를 확인해 주세요.' });
  return card;
}

export function invitationInstruction(kind) {
  if (kind === 'join') return '사용자가 모임에 함께하고 싶어 한다. 반갑게 맞이하는 말을 한두 문장으로 짧게 하고, 안내는 아래에 있다고 알린다. 시간·장소·주소·연락처는 직접 적지 않는다.';
  if (kind === 'intro') return '먼저 사용자의 마음을 충분히 듣고 말씀으로 답한 뒤, 끝에 한 문장으로만 함께 말씀을 나누는 토요모임이나 주일모임이 열려 있다고 부담 없이 알린다. 시간·장소·연락처는 적지 않는다.';
  return '모임이나 교회 참석을 먼저 권하지 않는다.';
}
