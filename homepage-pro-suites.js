// 구독 홈페이지 유형별 전문 기능 묶음(HOMEPAGE-PRO-SUITES-001, 2026-12-25 소유자 지시)
// 「교회 홈페이지뿐 아니라 구독 홈페이지의 산업이나 주제 분야별 맞춤형 전문 기능을 제공하는 고급서비스로」
// 각 유형은 그 분야 사람들이 실제로 매일 쓰는 일(예약·명부·신청·회비·체크인 등)을 전문 기능으로 묶고,
// 요금제가 오를수록 용량·성능이 커진다. 공통 엔진: homepage-pro-engine.js, 교회: homepage-church-ministry.js.
// 기존 에코디 엔진을 연결한다(새 플랫폼을 만들지 않음): 예약·알림(홈페이지 구독), QR 체크인(presence_qr_checkin),
// 상권 통계(에코디통계), 결제(ekodipay-core, 상품별 상점 아이디), 명부·권한(tenant-admin-policy).
import { proRow as row, defineProSuite, proEntitlements, proAllows, proMatrixHtml, PRO_MATRIX_CSS, PRO_PLANS } from './homepage-pro-engine.js';
import { CHURCH_SUITE } from './homepage-church-ministry.js';

const STORAGE = row('ops', 'storage', '저장공간(사진·자료)', 'auto', { S1: '1GB', S2: '5GB', S3: '20GB', S4: '100GB' }, { S1: 1, S2: 5, S3: 20, S4: 100 }, 'GB');
const seats = (label) => row('ops', 'staffSeats', label, 'setup', { S1: '1명', S2: '2명', S3: '5명', S4: '15명' }, { S1: 1, S2: 2, S3: 5, S4: 15 }, '명');
const SUPPORT = row('ops', 'support', '응답 속도', 'auto', { S1: '2영업일', S2: '1영업일', S3: '1영업일', S4: '당일(평일)' });
const OPS_AREA = { id: 'ops', name: '운영 성능', summary: '저장공간·관리 계정·응답' };
const STORAGE_ADDON = { id: 'storage', label: '저장공간 +50GB', monthly: 5000, step: 50 };
const SEAT_ADDON = (label) => ({ id: 'staffSeats', label, monthly: 5000, step: 5 });
const AI = (label, area = 'promo') => row(area, 'aiDraft', label, 'setup', { S1: null, S2: null, S3: '월 4건', S4: '월 20건' }, { S3: 4, S4: 20 }, '건/월');

export const BUSINESS_SUITE = defineProSuite({
  id: 'business', name: '매장·기업', tagline: '예약 · 단골 · 상권 홍보',
  areas: [
    { id: 'sales', name: '예약·주문', summary: '전화 대신 홈페이지에서 받기' },
    { id: 'crm', name: '단골·고객', summary: '한 번 온 손님이 다시 오도록' },
    { id: 'promo', name: '홍보·상권', summary: '검색과 동네 상권에서 먼저 보이게' },
    OPS_AREA,
  ],
  matrix: [
    row('sales', 'catalog', '메뉴·상품 등록', 'auto', { S1: '10개', S2: '50개', S3: '200개', S4: '1,000개' }, { S1: 10, S2: 50, S3: 200, S4: 1000 }, '개'),
    row('sales', 'booking', '예약·견적 접수와 휴대폰 알림', 'setup', { S1: null, S2: null, S3: '월 200건', S4: '무제한' }, { S3: 200, S4: Infinity }, '건/월'),
    row('sales', 'order', '온라인 주문·결제', 'setup', { S1: null, S2: null, S3: null, S4: '제공(결제대행 수수료 실비)' }),
    row('crm', 'reviews', '리뷰 모음·답글 초안', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 월간 분석' }),
    row('crm', 'customers', '단골 고객 명부(동의한 고객)', 'setup', { S1: null, S2: null, S3: '300명', S4: '3,000명' }, { S3: 300, S4: 3000 }, '명'),
    row('crm', 'coupon', '쿠폰·스탬프', 'planned', { S1: null, S2: null, S3: null, S4: '제공' }),
    row('promo', 'search', '네이버·구글 검색 등록, 기본 SEO/AEO', 'auto', { S1: null, S2: '제공', S3: '제공', S4: '제공 + 키워드 점검' }),
    row('promo', 'district', '상권 리포트(에코디통계 기반)', 'setup', { S1: null, S2: null, S3: '월간', S4: '주간' }),
    AI('소식·이벤트 글 AI 초안'),
    row('promo', 'social', '소셜 자동게시(게시 전 승인)', 'setup', { S1: null, S2: null, S3: '1채널', S4: '3채널' }, { S3: 1, S4: 3 }, '채널'),
    STORAGE, seats('직원 관리 계정'), SUPPORT,
  ],
  addons: [{ id: 'booking', label: '예약 접수 +200건', monthly: 5000, step: 200 }, { id: 'customers', label: '단골 명부 +1,000명', monthly: 5000, step: 1000 }, STORAGE_ADDON, SEAT_ADDON('직원 계정 +5명')],
  summary: { S1: '가게 소개·위치·연락처', S2: '메뉴·소식 + 검색 노출', S3: '예약 접수·단골·상권 리포트', S4: '주문·결제·단골 3,000명' },
});

export const INSTITUTION_SUITE = defineProSuite({
  id: 'institution', name: '기관·학교', tagline: '신청 접수 · 교육 운영 · 공지 자료',
  areas: [
    { id: 'apply', name: '신청·접수', summary: '프로그램 신청을 한곳에서' },
    { id: 'edu', name: '교육·강좌', summary: '수강생과 출석까지' },
    { id: 'notice', name: '공지·자료', summary: '찾기 쉬운 공지와 자료실' },
    OPS_AREA,
  ],
  matrix: [
    row('apply', 'programs', '프로그램·사업 안내 페이지', 'auto', { S1: '1개', S2: '5개', S3: '20개', S4: '무제한' }, { S1: 1, S2: 5, S3: 20, S4: Infinity }, '개'),
    row('apply', 'applications', '신청서 접수와 담당자 알림', 'setup', { S1: null, S2: null, S3: '월 300건', S4: '무제한' }, { S3: 300, S4: Infinity }, '건/월'),
    row('apply', 'survey', '만족도 조사', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 결과 보고서' }),
    row('edu', 'learners', '수강생 명부', 'setup', { S1: null, S2: null, S3: '100명', S4: '1,000명' }, { S3: 100, S4: 1000 }, '명'),
    row('edu', 'checkin', 'QR 출석 체크', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 출석률 통계' }),
    row('edu', 'certificate', '수료증 발급', 'planned', { S1: null, S2: null, S3: null, S4: '제공' }),
    row('notice', 'board', '공지·보도자료 게시판', 'auto', { S1: null, S2: '제공', S3: '제공', S4: '제공 + 예약 게시' }),
    row('notice', 'library', '자료실(PDF·한글 파일)', 'setup', { S1: null, S2: '50개', S3: '300개', S4: '무제한' }, { S2: 50, S3: 300, S4: Infinity }, '개'),
    row('notice', 'lang', '다국어 안내', 'setup', { S1: null, S2: null, S3: null, S4: '1개 언어' }, { S4: 1 }, '개 언어'),
    STORAGE, seats('담당자 계정'), SUPPORT,
  ],
  addons: [{ id: 'learners', label: '수강생 +500명', monthly: 5000, step: 500 }, { id: 'lang', label: '다국어 +1개 언어', monthly: 5000, step: 1 }, STORAGE_ADDON, SEAT_ADDON('담당자 계정 +5명')],
  summary: { S1: '기관 소개·찾아오는 길', S2: '공지·자료실', S3: '신청 접수·수강생·QR 출석', S4: '수강생 1,000명·다국어' },
});

export const COMMUNITY_SUITE = defineProSuite({
  id: 'community', name: '단체', tagline: '회원 · 모임 · 회비 · 후원',
  areas: [
    { id: 'members', name: '회원', summary: '명부와 회원 소식' },
    { id: 'meet', name: '모임', summary: '일정과 참석 응답' },
    { id: 'money', name: '회비·후원', summary: '투명한 안내와 기록' },
    OPS_AREA,
  ],
  matrix: [
    row('members', 'roster', '회원 명부', 'setup', { S1: null, S2: '50명', S3: '300명', S4: '1,000명' }, { S2: 50, S3: 300, S4: 1000 }, '명'),
    row('members', 'join', '가입 신청 접수와 알림', 'setup', { S1: null, S2: '접수', S3: '접수·알림', S4: '접수·알림·승인 절차' }),
    row('members', 'memberSpace', '회원 전용 공간(로그인)', 'planned', { S1: null, S2: null, S3: null, S4: '제공' }),
    row('meet', 'calendar', '모임 일정표', 'auto', { S1: null, S2: '제공', S3: '제공', S4: '제공' }),
    row('meet', 'rsvp', '참석 응답·출석 체크', 'setup', { S1: null, S2: null, S3: '참석 응답', S4: '참석 응답 + QR 출석' }),
    row('meet', 'minutes', '회의록 보관', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 의결 기록' }),
    row('money', 'dues', '회비 안내(계좌·QR, 대행 없음)', 'setup', { S1: null, S2: null, S3: '안내', S4: '안내 + 납부 확인 기록' }),
    row('money', 'donation', '후원 안내·후원자 감사 소식', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공' }),
    row('money', 'receipt', '기부금영수증 발급 지원', 'planned', { S1: null, S2: null, S3: null, S4: '제공(지정 단체)' }),
    STORAGE, seats('운영진 계정'), SUPPORT,
  ],
  addons: [{ id: 'roster', label: '회원 명부 +300명', monthly: 5000, step: 300 }, STORAGE_ADDON, SEAT_ADDON('운영진 계정 +5명')],
  summary: { S1: '단체 소개·연락처', S2: '모임 소식·회원 50명', S3: '회원 300명·참석 응답·회의록', S4: '회원 1,000명·회비 기록' },
});

export const ORGANIZATION_SUITE = defineProSuite({
  id: 'organization', name: '조직', tagline: '회원사 · 의결 · 공동 홍보',
  areas: [
    { id: 'directory', name: '회원사', summary: '상인회·협회·조합 회원을 한눈에' },
    { id: 'govern', name: '의결·공지', summary: '회의와 결정을 기록으로' },
    { id: 'joint', name: '공동 홍보', summary: '회원사를 함께 알리기' },
    OPS_AREA,
  ],
  matrix: [
    row('directory', 'membersOrg', '회원사 명부·소개 페이지', 'setup', { S1: null, S2: '30곳', S3: '200곳', S4: '1,000곳' }, { S2: 30, S3: 200, S4: 1000 }, '곳'),
    row('directory', 'map', '회원사 지도', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 업종 필터' }),
    row('govern', 'minutesOrg', '회의록·의결 기록', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 확정 권한 관리' }),
    row('govern', 'notify', '회원 공지 알림', 'setup', { S1: null, S2: '이메일', S3: '휴대폰·이메일', S4: '휴대폰·이메일 + 예약 발송' }),
    row('govern', 'duesOrg', '회비 관리(납부 기록)', 'setup', { S1: null, S2: null, S3: null, S4: '제공' }),
    row('joint', 'campaign', '공동 이벤트·쿠폰 페이지', 'setup', { S1: null, S2: null, S3: '월 1건', S4: '월 4건' }, { S3: 1, S4: 4 }, '건/월'),
    row('joint', 'district', '상권 리포트(에코디통계 기반)', 'setup', { S1: null, S2: null, S3: '월간', S4: '주간' }),
    AI('공지·홍보 글 AI 초안', 'joint'),
    STORAGE, seats('사무국 계정'), SUPPORT,
  ],
  addons: [{ id: 'membersOrg', label: '회원사 +200곳', monthly: 5000, step: 200 }, STORAGE_ADDON, SEAT_ADDON('사무국 계정 +5명')],
  summary: { S1: '조직 소개·연락처', S2: '공지·회원사 30곳', S3: '회원사 200곳·의결 기록·공동 홍보', S4: '회원사 1,000곳·회비 관리' },
});

export const EVENT_SUITE = defineProSuite({
  id: 'event', name: '행사·프로젝트', tagline: '참가 신청 · 현장 체크인 · 결과 공유',
  areas: [
    { id: 'apply', name: '참가 신청', summary: '신청부터 안내 문자까지' },
    { id: 'site', name: '현장 운영', summary: 'QR 체크인과 실시간 안내' },
    { id: 'after', name: '결과 공유', summary: '사진·설문·결과 보고' },
    OPS_AREA,
  ],
  matrix: [
    row('apply', 'registrants', '참가 신청 인원', 'setup', { S1: null, S2: '50명', S3: '300명', S4: '3,000명' }, { S2: 50, S3: 300, S4: 3000 }, '명'),
    row('apply', 'paid', '유료 참가 결제', 'setup', { S1: null, S2: null, S3: null, S4: '제공(결제대행 수수료 실비)' }),
    row('apply', 'program', '프로그램·연사 페이지', 'auto', { S1: '1쪽', S2: '제공', S3: '제공', S4: '제공 + 다국어 1개' }),
    row('site', 'qr', 'QR 체크인', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 실시간 현황' }),
    row('site', 'notice', '참가자 안내 알림', 'setup', { S1: null, S2: '이메일', S3: '휴대폰·이메일', S4: '휴대폰·이메일 + 예약 발송' }),
    row('after', 'gallery', '현장 사진 앨범', 'auto', { S1: null, S2: '50장', S3: '300장', S4: '1,000장' }, { S2: 50, S3: 300, S4: 1000 }, '장'),
    row('after', 'surveyEv', '만족도 설문', 'setup', { S1: null, S2: null, S3: '제공', S4: '제공 + 결과 보고서' }),
    row('after', 'certificate', '참가 확인서 발급', 'planned', { S1: null, S2: null, S3: null, S4: '제공' }),
    STORAGE, seats('운영 계정'), SUPPORT,
  ],
  addons: [{ id: 'registrants', label: '참가 신청 +500명', monthly: 5000, step: 500 }, STORAGE_ADDON, SEAT_ADDON('운영 계정 +5명')],
  summary: { S1: '행사 한 페이지 안내', S2: '일정·소식 + 신청 50명', S3: '신청 300명·QR 체크인·설문', S4: '유료 참가·3,000명 명단' },
});

export const PERSONAL_SUITE = defineProSuite({
  id: 'personal', name: '개인', tagline: '포트폴리오 · 의뢰 · 수강생',
  areas: [
    { id: 'portfolio', name: '포트폴리오', summary: '작품과 경력을 보기 좋게' },
    { id: 'work', name: '의뢰·예약', summary: '문의가 일이 되도록' },
    { id: 'class', name: '수강·고객', summary: '강의와 고객 관리' },
    OPS_AREA,
  ],
  matrix: [
    row('portfolio', 'works', '작품·경력 등록', 'auto', { S1: '6개', S2: '30개', S3: '100개', S4: '300개' }, { S1: 6, S2: 30, S3: 100, S4: 300 }, '개'),
    row('portfolio', 'resume', '이력서 PDF 내려받기', 'auto', { S1: null, S2: '제공', S3: '제공', S4: '제공' }),
    row('work', 'inquiry', '강의·의뢰 문의 접수와 알림', 'setup', { S1: null, S2: '접수', S3: '접수·알림', S4: '접수·알림·견적서' }),
    row('work', 'schedule', '상담 일정 예약', 'setup', { S1: null, S2: null, S3: '월 50건', S4: '무제한' }, { S3: 50, S4: Infinity }, '건/월'),
    row('class', 'students', '수강생·고객 명부', 'setup', { S1: null, S2: null, S3: '50명', S4: '300명' }, { S3: 50, S4: 300 }, '명'),
    row('class', 'paidClass', '유료 클래스 결제', 'setup', { S1: null, S2: null, S3: null, S4: '제공(결제대행 수수료 실비)' }),
    row('class', 'newsletter', '소식지(뉴스레터) 발송', 'planned', { S1: null, S2: null, S3: null, S4: '월 4회' }, { S4: 4 }, '회/월'),
    STORAGE, seats('관리 계정'), SUPPORT,
  ],
  addons: [{ id: 'students', label: '수강생 +300명', monthly: 5000, step: 300 }, STORAGE_ADDON],
  summary: { S1: '나를 소개하는 명함 한 장', S2: '작품 30개·문의 접수', S3: '상담 예약·수강생 50명', S4: '유료 클래스·수강생 300명' },
});

export const HOMEPAGE_PRO_SUITES = Object.freeze({
  personal: PERSONAL_SUITE, business: BUSINESS_SUITE, institution: INSTITUTION_SUITE, church: CHURCH_SUITE,
  community: COMMUNITY_SUITE, organization: ORGANIZATION_SUITE, event: EVENT_SUITE,
});

export const homepageProSummaryByAudience = () => Object.fromEntries(Object.entries(HOMEPAGE_PRO_SUITES).map(([k, s]) => [k, s.summary]));
const suiteOf = (audience) => HOMEPAGE_PRO_SUITES[audience] || HOMEPAGE_PRO_SUITES.business;
export const homepageProEntitlements = (audience, plan, addons = {}) => proEntitlements(suiteOf(audience), plan, addons);
export const homepageProAllows = (audience, plan, featureId, opts = {}) => proAllows(suiteOf(audience), plan, featureId, opts);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;

// 안내 화면: 유형마다 펼침 상자(details) 하나. 스크립트 없이 열리고, ?audience= 로 고른 유형은 서버가 open으로 내보낼 수 있다.
export function homepageProSuitesHtml({ planNames = {}, labelNames = {}, statusLabels = {}, open = 'church' } = {}) {
  return Object.values(HOMEPAGE_PRO_SUITES).map((s) => `<details class="pro-suite" id="pro-${s.id}" data-homepage-pro="${s.id}"${s.id === open ? ' open' : ''}>
      <summary>${esc(s.name)} <small>${esc(s.tagline)}</small></summary>
      <div class="pro-suite-body">${proMatrixHtml(s, { planNames, labelNames, statusLabels, dataAttr: s.id === 'church' ? 'data-homepage-church-ministry' : 'data-homepage-pro-suite' })}
      <p><b>용량만 더 필요할 때</b></p><ul class="cm-addons" data-homepage-pro-addons="${s.id}"${s.id === 'church' ? ' data-homepage-church-addons' : ''}>${s.addons.map((a) => `<li>${esc(a.label)} 월 ${won(a.monthly)}</li>`).join('')}</ul></div>
    </details>`).join('\n');
}
export { PRO_MATRIX_CSS, PRO_PLANS };
