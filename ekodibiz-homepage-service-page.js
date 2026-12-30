import { homepageProSummaryByAudience, homepageProSuitesHtml, PRO_MATRIX_CSS } from './homepage-pro-suites.js';
import {DESIGN_FIELDS,DESIGN_LAYOUTS,DESIGN_ENTITLEMENTS} from './homepage-design-catalog.js';
import {homepageDesignLibraryResponse,homepageDesignPlanTable} from './homepage-design-view.js';
import {homepageDesignOwnerClient,HOMEPAGE_OWNER_EDITOR_VERSION} from './homepage-design-client.js';
import { homepageOwnerMypagePath, homepageOwnerMypageResponse } from './homepage-owner-mypage.js';
// EKODIBIZ 홈페이지 구독 서비스 — 화면 탭(신청·요금제·업종별 기능·이용 기준) + 단계형 신청(유형→요금제 설명→결제·추가→상담/바로 구독)
// Canonical public page: https://ekodi.kr/homepage , 관리자: https://ekodi.kr/homepage/admin
// 기존 신청·자동 개설 RPC를 재사용하고 공통 문의 API로 담당자에게 제안·후속 업무를 알린다.
// 예상 구독료 계산은 estimateHomepageSubscription() 하나만 정본으로 쓰고, 같은 함수 원문을 브라우저에 그대로 싣는다.
import { buildHomepageSalesPlan } from './homepage-sales-automation.js';
import { EKODIBIZ_OPERATOR, EKODIBIZ_CHROME_CSS, ekodiBizHeaderHtml, ekodiBizFooterHtml } from './ekodibiz-refund-policy-page.js';
export const EKODIBIZ_HOMEPAGE_SERVICE_PATH = '/homepage';
export const EKODIBIZ_HOMEPAGE_SERVICE_URL = 'https://ekodi.kr/homepage';
export const EKODIBIZ_HOMEPAGE_ADMIN_PATH = '/homepage/admin';
export const EKODIBIZ_HOMEPAGE_SERVICE_VERSION = 'v0.6-2026-11-22';
export const EKODIBIZ_HOMEPAGE_CONTACT_SOURCE = 'ekodibiz-homepage-subscription';
export const EKODIBIZ_HOMEPAGE_SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const EKODIBIZ_HOMEPAGE_SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';

// 기능별 실제 제공 상태 (코드 검토 2026-11-21). auto=신청 즉시 자동, setup=개설 후 담당자가 기존 에코디 기능으로 설정,
// planned=준비 중 — 제공 전에는 해당 기능 금액을 청구하지 않는다.
export const FEATURE_STATUS = Object.freeze({
  auto: { label: '자동 개설', note: '바로 구독 신청 즉시 사이트 주소가 만들어지고, 공개 승인 후 바로 열립니다.' },
  setup: { label: '개설 후 설정', note: '공개 후 2영업일 안에 담당자가 에코디 기능으로 연결해 드립니다.' },
  planned: { label: '준비 중', note: '준비 중인 기능은 제공 전까지 해당 금액을 청구하지 않습니다.' },
});
export function featureStatus(text = '') {
  const t = String(text).trim().replace(/^S\d \+ /, '');
  if (/리뷰 모음|온라인 주문·결제|회원·포인트|POS/.test(t)) return 'planned';
  if (/^소개 1페이지|^모바일 최적화|^보안\(SSL\)·호스팅|^방문통계|SEO\/AEO|직접 올리기|^사진 \d+장/.test(t)) return 'auto';
  return 'setup';
}

const OPERATOR = EKODIBIZ_OPERATOR;

// 요금 정본 (부가세 포함, 원)
export const HOMEPAGE_PRICING = Object.freeze({
  taxIncluded: true,
  plans: {
    S1: { id: 'S1', name: 'S1 기본형', setup: 0, monthly: 9900, includes: { booking: false, social: 0, lang: 0, payment: false },
      scope: '소개 1페이지(글·사진·활동 또는 서비스·전화·지도·외부 링크), 대표 이미지·사진 6장 직접 올리기, 모바일 최적화, 보안(SSL)·호스팅, 방문통계, 월 1회 수정' },
    S2: { id: 'S2', name: 'S2 소식형', setup: 0, monthly: 19900, includes: { booking: false, social: 0, lang: 0, payment: false },
      scope: '5~7페이지(메뉴/서비스·갤러리·소식·오시는 길), 사진 20장·게시판(소식)·일정표 직접 올리기, 네이버·구글 검색 등록, 기본 SEO/AEO, 문의폼, 월 3회 수정' },
    S3: { id: 'S3', name: 'S3 운영형', setup: 0, monthly: 29900, includes: { booking: true, social: 1, lang: 0, payment: false },
      scope: 'S2 + 사진 50장, 예약/견적 신청·휴대폰 알림, 리뷰 모음, 소식글 AI 초안 월 4건, 소셜 자동게시 1채널, 월간 성과 리포트, 월 5회 기본 수정' },
    S4: { id: 'S4', name: 'S4 확장형', setup: 0, monthly: 49900, includes: { booking: true, social: 1, lang: 1, payment: true },
      scope: 'S3 + 사진 100장, 온라인 주문·결제, 회원·포인트, POS·예약 시스템 연동, 다국어 1개, 전담 관리, 월 10회 수정' },
  },
  addons: { page: 2000, booking: 5000, social: 5000, lang: 5000, payment: 10000 },
  oneTime: { logo: 50000, photo: 50000 },
  discounts: { member: 0.2, nonprofit: 0.3 },
  contract: { '12': 1, monthly: 1, annual: 10 / 12 },
  // 2027 새해 이벤트(2026-12-09 결정): 기간 안에 연납으로 신규 신청하면 로고 디자인 1회 무료.
  events: [{ id: 'newyear-2027', label: '2027 새해 이벤트 · 연납 신청 로고 디자인 무료', start: '2026-12-09T00:00:00+09:00', end: '2027-02-28T23:59:59+09:00', contract: 'annual', waive: 'logo' }],
});

// 유지보수(수정) 기준 (2026-12-09 결정) — 화면·테스트가 같은 값을 쓴다.
export const HOMEPAGE_MAINTENANCE = Object.freeze({
  monthlyEdits: Object.freeze({ S1: 1, S2: 3, S3: 5, S4: 10 }),
  rules: Object.freeze([
    '수정 1회 = 한 번의 요청에 담긴 글·사진·연락처 등 바꿀 곳 5군데 이내',
    '요청 후 2영업일 안에 반영하고 완료를 알려 드립니다',
    '쓰지 않은 수정 횟수는 다음 달로 넘어가지 않습니다',
    'S2 이상은 디자인 테마 교체 연 1회 포함 (자료는 그대로 유지)',
    '새 기능 개발·전면 재디자인·대량 자료 입력은 횟수와 별도로 미리 견적을 안내합니다',
    '장애·보안 문제 조치는 횟수에 넣지 않고 무료로 처리합니다',
  ]),
});

/**
 * 월 예상 구독료 계산 (정본). 브라우저에도 이 함수 원문이 그대로 실린다 — 바깥 변수를 참조하지 말 것.
 * sel: { plan, pages, booking, social, lang, payment, logo, photo, member, nonprofit, contract }
 */
export function estimateHomepageSubscription(pricing, sel) {
  var P = pricing, s = sel || {};
  var plan = Object.prototype.hasOwnProperty.call(P.plans, s.plan) ? P.plans[s.plan] : P.plans.S1;
  var inc = plan.includes, a = P.addons;
  // Keep this serialized function self-contained after Worker keepNames bundling.
  var quantities = {};
  for (var key of ['pages', 'social', 'lang']) {
    var value = Math.floor(Number(s[key]) || 0);
    quantities[key] = Math.max(0, Math.min(50, value));
  }
  var lines = [{ label: plan.name, amount: plan.monthly }];
  var pages = quantities.pages;
  if (pages) lines.push({ label: '추가 페이지 ' + pages + '개', amount: pages * a.page });
  if (s.booking && !inc.booking) lines.push({ label: '예약/견적 신청', amount: a.booking });
  var social = Math.max(0, quantities.social - inc.social);
  if (social) lines.push({ label: '소셜 자동게시 ' + social + '채널', amount: social * a.social });
  var lang = Math.max(0, quantities.lang - inc.lang);
  if (lang) lines.push({ label: '다국어 ' + lang + '개', amount: lang * a.lang });
  if (s.payment && !inc.payment) lines.push({ label: '온라인 결제', amount: a.payment });
  var subtotal = 0;
  for (var i = 0; i < lines.length; i++) subtotal += lines[i].amount;
  var discountRate = Math.max(s.member ? P.discounts.member : 0, s.nonprofit ? P.discounts.nonprofit : 0);
  var contract = Object.prototype.hasOwnProperty.call(P.contract, s.contract) ? s.contract : 'monthly';
  var monthly = Math.round(subtotal * (1 - discountRate) * P.contract[contract] / 100) * 100;
  var now = typeof s.now === 'number' ? s.now : Date.now();
  var events = [];
  var evs = P.events || [];
  for (var ei = 0; ei < evs.length; ei++) {
    var ev = evs[ei];
    if (now >= Date.parse(ev.start) && now <= Date.parse(ev.end) && (!ev.contract || ev.contract === contract) && s[ev.waive]) events.push({ id: ev.id, label: ev.label, amount: -P.oneTime[ev.waive] });
  }
  var waived = 0;
  for (var wi = 0; wi < events.length; wi++) waived += -events[wi].amount;
  var setup = plan.setup + (s.logo ? P.oneTime.logo : 0) + (s.photo ? P.oneTime.photo : 0) - waived;
  var yearly = contract === 'annual' ? Math.round(subtotal * (1 - discountRate) * 10 / 100) * 100 : monthly * 12;
  if (contract === 'annual') monthly = Math.round(yearly / 12);
  var firstPayment = setup + (contract === 'annual' ? yearly : monthly);
  return { plan: plan.id, lines: lines, subtotal: subtotal, discountRate: discountRate, contract: contract, monthly: monthly, setup: setup, yearly: yearly, firstPayment: firstPayment, events: events };
}

// 유형별 안내 (탭) — preset 은 계산기 기본 선택값
export const HOMEPAGE_TYPES = Object.freeze([
  { id: 'franchise', name: '프랜차이즈형', summary: '본사 사이트가 못 하는 "우리 동네 지점" 검색 노출에 집중합니다.',
    features: ['지점 전용 소개(주소·영업시간·주차)', '지점 소식·이벤트 게시', '배달앱·전화 주문 바로가기', '네이버·구글 리뷰 모음', '지역 검색 최적화(지도·플레이스 연동)', '인스타그램 등 소셜 1채널 자동게시'],
    caution: '본사 상표·디자인 사용 승인 후 착수, 메뉴·가격은 본사 기준과 일치', preset: { plan: 'S2', social: 1 } },
  { id: 'brand', name: '독립브랜드형', summary: '우리 가게만의 이야기와 얼굴을 만듭니다.',
    features: ['브랜드 스토리·대표 인사', '기존 로고 게시(로고 제작은 선택)' , '상품·서비스 소개', '예약/문의 접수와 휴대폰 알림', '소식글 AI 초안 월 4건', '소셜 1채널 자동게시'],
    caution: '사진·이야기 자료 제공 필요', preset: { plan: 'S3' } },
  { id: 'food', name: '음식업종형', summary: '메뉴를 보고 바로 찾아오거나 예약하게 합니다.',
    features: ['사진 메뉴판·가격', '원산지 표시', '영업시간·휴무 안내', '예약 접수', '테이블 QR 메뉴', '배달앱 바로가기'],
    caution: '메뉴 변경이 잦으면 S3, 온라인 주문·결제는 S4', preset: { plan: 'S2', booking: true } },
  { id: 'build', name: '건축·인테리어형', summary: '시공 사례로 신뢰를 보여 주고 견적 문의를 받습니다.',
    features: ['시공 사례 포트폴리오(전·후 사진)', '견적 신청서·즉시 휴대폰 알림', '면허·등록 정보', '시공 가능 지역', '고객 후기', '소식글 AI 초안 월 4건'],
    caution: '사례 사진 확보·고객 동의 필요', preset: { plan: 'S3' } },
  { id: 'service', name: '서비스업형', summary: '미용·학원 등 예약이 중요한 업종에 맞춥니다.',
    features: ['서비스·가격 안내', '예약 접수', '전문가·강사 소개', '공지사항', '오시는 길'],
    caution: '업종별 광고 규제 확인', preset: { plan: 'S2', booking: true } },
  { id: 'farm', name: '농수산 직판형', summary: '무안 특산물을 소비자에게 직접 팝니다.',
    features: ['상품·산지 이야기', '온라인 주문·결제', '택배·배송 안내', '회원·포인트', '에코디몰 연계 판매'],
    caution: '통신판매업 신고·결제 심사 필요', preset: { plan: 'S4' } },
  { id: 'church', name: '교회형', summary: '예배 안내부터 주보·설교·새가족까지, 요금제별로 필요한 만큼 갖춥니다.',
    features: ['예배 시간·오시는 길·주차 안내', '담임목사 인사·교회 소개·연혁', '주보 게시(S2부터)', '설교 영상 유튜브 연결(S2부터)', '새가족 등록·상담/심방 신청(S3부터)', '기존 홈페이지 자료 이전 상담', '비영리·종교단체 30% 할인'],
    caution: '헌금은 교회 계좌·QR 안내만 표시하며 에코디가 대신 받지 않습니다. 교인 개인정보는 교회 관리자만 봅니다.', preset: { plan: 'S2', nonprofit: true } },
  { id: 'nonprofit', name: '단체·비영리형', summary: '단체 소식과 일정을 부담 없이 알립니다.',
    features: ['단체 소개·연혁', '일정·행사 안내', '소식·자료실', '오시는 길', '활동 영상 유튜브 연결', '기존 홈페이지 자료 이전 상담', '비영리 30% 할인'],
    caution: '후원금 결제 기능은 별도 검토', preset: { plan: 'S2', nonprofit: true } },
]);

export const HOMEPAGE_AUDIENCES = Object.freeze([
  { id: 'personal', name: '개인', examples: '프리랜서 · 강사 · 작가 · 구직자', guide: '프로필과 활동·작품, 연락처를 담은 소개 페이지로 시작하세요.' },
  { id: 'business', name: '매장·기업', examples: '동네 가게 · 소상공인 · 소기업', guide: '상품·서비스 소개, 영업시간과 전화·지도를 한 페이지에 담아보세요.' },
  { id: 'institution', name: '기관·학교', examples: '교육기관 · 연구소 · 공공기관', guide: '기관 소개와 사업·교육 안내, 담당 연락처를 한 페이지에서 안내하세요.' },
  // 교회는 별도 플랫폼 없이 홈페이지 구독 안의 독립 유형으로 제공한다(2026-12-10 결정). 저장은 기존 단체(community) 유형 + segment=church.
  { id: 'church', name: '교회', examples: '지역 교회 · 개척교회 · 선교회', guide: '예배 시간과 오시는 길부터 주보·설교 영상·새가족 안내까지, 요금제에 맞춰 교회 홈페이지를 갖추세요. 비영리·종교단체 30% 할인이 적용됩니다.', submitAs: 'community' },
  { id: 'community', name: '단체', examples: '동호회 · 비영리 · 시민단체', guide: '단체의 사명과 모임·활동, 참여 문의를 한 페이지에서 알려보세요.' },
  { id: 'organization', name: '조직', examples: '상인회 · 협회 · 협동조합 · 부서', guide: '조직 소개와 주요 활동, 담당자 연락처를 한 페이지에서 시작하세요.' },
  { id: 'event', name: '행사·프로젝트', examples: '세미나 · 캠페인 · 기간별 사업', guide: '목적과 일정·장소, 참여 안내 링크를 담은 한 페이지로 시작하세요.' },
]);

// 교회 유형 요금제별 기능(2026-12-10, 최고관리자 위임으로 확정). status: auto=자동 개설, setup=개설 후 설정, planned=준비 중(제공 전 미청구).
// 2026-12-25 소유자 지시: 교회 구독은 목양·교적·방송 사역 맞춤 고급 서비스 — 요금제별 성능·용량 차이는 homepage-church-ministry.js 한 곳에서 정한다.
export const HOMEPAGE_CHURCH_PLAN_FEATURES = Object.freeze({
  S1: Object.freeze([['교회 소개·예배 시간·오시는 길', 'auto'], ['예배당·모임 사진 6장', 'auto'], ['저장공간 1GB · 사역자 계정 1명', 'auto'], ['월 1회 수정', 'auto']]),
  S2: Object.freeze([['S1 전체 + 주보 게시·교회 소식', 'auto'], ['새가족 등록 접수', 'setup'], ['교적 50명 · 명단 출석', 'setup'], ['유튜브 예배 영상·라이브 연결', 'setup'], ['저장공간 5GB · 계정 2명 · 월 3회 수정', 'auto']]),
  S3: Object.freeze([['S2 전체', 'auto'], ['목양: 심방·상담 신청, 교인별 돌봄 기록', 'setup'], ['교적 300명 · QR 출석 · 교세통계 항목', 'setup'], ['에코디 라이브 월 8시간 · 720p · 다시보기 30일', 'setup'], ['저장공간 20GB · 계정 5명 · 월 5회 수정', 'auto']]),
  S4: Object.freeze([['S3 전체', 'auto'], ['목양: 구역·목장별 권한 열람, 새가족 정착 4주 후속', 'setup'], ['교적 1,000명 · 출석 추이 · 연말 교세 보고서', 'setup'], ['라이브 월 30시간 · 1080p · 다시보기 1년 · 순서지·PPT 겹치기', 'setup'], ['실시간 통역 자막 1개 언어', 'planned'], ['저장공간 100GB · 계정 15명 · 월 10회 수정', 'auto']]),
});

// 유형별 요금제 설명(2026-12-10): 같은 S1~S4라도 유형에 맞는 쓰임새로 안내한다.
// 2026-12-25: 유형별 요금제 설명은 유형별 전문 기능 묶음(homepage-pro-suites.js)의 요약에서 가져온다.
export const HOMEPAGE_PLAN_FOR_AUDIENCE = Object.freeze(homepageProSummaryByAudience());

export const HOMEPAGE_ADDON_TEXT = Object.freeze([
  ['추가 페이지', '페이지당 월 2,000원'],
  ['예약/견적 신청', '월 5,000원 (S3·S4 포함)'],
  ['소셜 자동게시', '채널당 월 5,000원 (S3·S4 1채널 포함, 게시 전 승인)'],
  ['다국어', '언어당 월 5,000원 (S4 1개 포함)'],
  ['온라인 결제', '월 10,000원 + 결제대행(PG) 수수료 실비 (S4 포함)'],
  ['추가 수정', '건당 5,000원 (1건 = 30분 이내 작업)'],
  ['로고 디자인', '1회 50,000원'],
  ['사진 촬영', '1회 50,000원 (외부 촬영 시 실비)'],
  ['도메인', '에코디 기본 주소 포함 · 별도 고객 도메인 등록·갱신은 선택 시 실비'],
  ['광고 운영 대행', '광고비의 10% (최소 월 30,000원, 광고비는 고객 직접 결제)'],
]);

const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 사용자 안내·신청·내 홈페이지 관리: /homepage  ·  꼭 필요한 관리자 기능: /homepage/admin
// 예전 /ekodibiz/homepage 계열 주소는 완전히 폐지했다(리디렉션 없음).
export function isEkodiBizHomepageServicePath(pathname = '') {
  return /^\/homepage\/?$/i.test(String(pathname || ''));
}
export function isEkodiBizHomepageAdminPath(pathname = '') {
  return /^\/homepage\/admin\/?$/i.test(String(pathname || ''));
}
export function ekodiBizHomepageRoute(request, url) {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const head = request.method === 'HEAD';
  if (/^\/homepage\/designs\/?$/.test(url.pathname)) return homepageDesignLibraryResponse(url,{head});
  if (isEkodiBizHomepageServicePath(url.pathname)) return ekodiBizHomepageServiceResponse({ head });
  if (isEkodiBizHomepageAdminPath(url.pathname)) return ekodiBizHomepageAdminResponse({ head, ...homepageAdminViewOptions(url) });
  // 2026-12-26: 사이트별 마이페이지(자료등록 /homepage/my/hp-…/materials · 운영관리 /homepage/my/hp-…/manage)
  const mine = homepageOwnerMypagePath(url.pathname);
  if (mine) return homepageOwnerMypageResponse({ ...mine, head, clientHelpers: CLIENT_HELPERS });
  return null;
}

// 사용자 페이지와 관리자 페이지가 함께 쓰는 로그인·권한 도우미(브라우저용). 권한은 DB 함수가 다시 확인한다.
const SALES_CLIENT = `var hpSalesBuild=${buildHomepageSalesPlan.toString()},hpSalesEstimate=${estimateHomepageSubscription.toString()},hpSalesPricing=${JSON.stringify(HOMEPAGE_PRICING)},hpSalesAudiences=${JSON.stringify(HOMEPAGE_AUDIENCES)};
function hpSales(r){return hpSalesBuild(r,hpSalesPricing,hpSalesAudiences,hpSalesEstimate);}
function hpSalesPanel(r){var p=hpSales(r);return '<details class="hp-sales"><summary>'+hpEsc(p.nextAction)+(p.overdue?' · 접수 기준 기한 경과':'')+'</summary><p class="note">접수 기록으로 만든 영업 초안입니다. 실제 연락·결제 여부는 별도 확인합니다. 추가 옵션은 접수 원문을 확인해 주세요.</p><p>첫 답변 기준일: '+(p.dueAt?hpEsc(new Date(p.dueAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})):'해당 없음')+'</p><label>유형별 제안문<textarea readonly rows="10" aria-label="유형별 제안문">'+hpEsc(p.draft)+'</textarea></label><button type="button" class="ghost" data-hp-copy>제안문 복사</button>'+(p.needsResponse?'<label>후속 안내 초안<textarea readonly rows="4" aria-label="후속 안내 초안">'+hpEsc(p.followupDraft)+'</textarea></label><ul>'+p.tasks.map(function(t){return '<li>'+hpEsc(t.label)+(t.dueAt?' · '+hpEsc(new Date(t.dueAt).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})):'')+'</li>';}).join('')+'</ul>':'')+'<p class="note" data-copy-status role="status"></p></details>';}
function hpBindSales(root){root.addEventListener('click',async function(e){var b=e.target.closest('[data-hp-copy]');if(!b)return;var d=b.closest('.hp-sales'),t=d.querySelector('textarea'),st=d.querySelector('[data-copy-status]');try{await navigator.clipboard.writeText(t.value);st.textContent='제안문을 복사했습니다.';}catch(err){t.focus();t.select();st.textContent='제안문을 선택했습니다. 복사해 주세요.';}});}`;
const CLIENT_HELPERS = SALES_CLIENT + `var SB='https://renzehysxirjilvdxacv.supabase.co',SBK='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',SKEY='sb-renzehysxirjilvdxacv-auth-token';
function hpEsc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function hpSession(){try{var d=JSON.parse(localStorage.getItem(SKEY)||'null');return d&&d.access_token?d:null;}catch(e){return null;}}
async function hpToken(){var s=hpSession();if(!s)return '';var now=Math.floor(Date.now()/1000);if(Number(s.expires_at||0)>now+60)return s.access_token;if(!s.refresh_token)return '';
  var r=await fetch(SB+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:SBK,'content-type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});
  var d=await r.json().catch(function(){return null;});if(!r.ok||!d||!d.access_token)return '';
  try{localStorage.setItem(SKEY,JSON.stringify(Object.assign({},s,d,{expires_at:d.expires_at||now+Number(d.expires_in||3600)})));}catch(e){}return d.access_token;}
var HP_RETRY_SAFE=/^(homepage_subscription_publish|homepage_subscription_admin_list|homepage_my_requests|homepage_site_manage|homepage_materials_get|homepage_site_operations|homepage_ai_status|homepage_admin_work_queue|homepage_change_request_set_status|homepage_materials_mark_reviewed|church_service_registry_list|church_service_registry_update|church_service_admin_view)$/;
async function hpRpc(name,body){var t=await hpToken();if(!t){var e=new Error('login_required');e.code='login_required';throw e;}
  var r,req=function(){return fetch(SB+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:SBK,authorization:'Bearer '+t,'content-type':'application/json'},cache:'no-store',body:JSON.stringify(body||{})});};
  // 2026-12-30: 휴대폰 네트워크가 잠깐 끊기면 'Failed to fetch'로 끝나던 문제 — 같은 결과가 되는 요청(조회·공개 전환·상태 변경)은 1초 뒤 한 번 다시 보낸다.
  try{r=await req();}catch(netErr){if(!HP_RETRY_SAFE.test(name)){var ne=new Error('인터넷 연결이 잠시 끊겼습니다. 연결을 확인한 뒤 다시 눌러 주세요.');ne.code='network';throw ne;}
    await new Promise(function(ok){setTimeout(ok,1000);});try{r=await req();}catch(again){var ae=new Error('인터넷 연결이 잠시 끊겼습니다. 연결을 확인한 뒤 다시 눌러 주세요.');ae.code='network';throw ae;}}
  var d=await r.json().catch(function(){return {};});if(!r.ok)throw new Error(d.message||('요청 실패 ('+r.status+')'));
  if(d&&d.ok===false){var x=new Error({forbidden:'권한이 없습니다.',not_found:'대상을 찾을 수 없습니다.',invalid_phone:'전화번호를 확인해 주세요.',login_required:'로그인이 필요합니다.',plan_limit:'현재 요금제에서 쓸 수 없거나 한도를 넘었습니다.',invalid_date:'날짜를 확인해 주세요.',title_required:'제목을 입력해 주세요.',source_required:'확인 출처를 적어 주세요.',too_many:'더 이상 추가할 수 없습니다.',invalid_path:'사진 경로가 올바르지 않습니다.'}[d.error]||d.error);x.code=d.error;throw x;}return d;}
function hpLogin(back){return 'https://ekodi.kr/auth/?return_to='+encodeURIComponent(back);}
var HP_STATUS={received:'상담 접수',provisioned:'개설됨·공개 대기',published:'공개 중',cancelled:'해지·취소'};
var HP_AUD={personal:'개인',business:'매장·기업',institution:'기관·학교',community:'단체',organization:'조직',event:'행사·프로젝트'};
function hpWon(n){return n==null?'-':Number(n).toLocaleString('ko-KR')+'원';}
async function hpPublish(slug,value){if(!window.confirm(value?slug+' 홈페이지를 공개할까요? 첫 결제를 확인한 뒤 공개해 주세요.':slug+' 홈페이지를 비공개로 전환할까요?'))return false;await hpRpc('homepage_subscription_publish',{p_slug:slug,p_published:value});return true;}
function hpAdminRow(r){var url=r.site_slug?'https://ekodi.kr/'+encodeURIComponent(r.site_slug):'';
  var tell=(r.published&&r.email&&r.site_slug)?'<a class="ghost" data-hp-tell="1" href="mailto:'+encodeURIComponent(r.email)+'?subject='+encodeURIComponent('[에코디] 홈페이지가 공개되었습니다')+'&body='+encodeURIComponent(r.display_name+'님, 홈페이지가 공개되었습니다.\\n\\n주소: https://ekodi.kr/'+r.site_slug+'\\n자료등록: https://ekodi.kr/homepage/my/'+r.site_slug+'/materials\\n운영관리: https://ekodi.kr/homepage/my/'+r.site_slug+'/manage\\n\\n궁금한 점은 이 메일로 답장해 주세요.\\n에코디비즈 드림')+'">공개 안내 메일</a>':'';
  var btn=r.site_slug?(r.published?'<button type="button" class="ghost" data-hp-publish="'+hpEsc(r.site_slug)+'" data-hp-value="false">비공개로 전환</button>':'<button type="button" class="primary" data-hp-publish="'+hpEsc(r.site_slug)+'" data-hp-value="true">공개</button>'):'';
  return '<article class="hp-row'+(r.published?' is-pub':(r.site_slug?' is-wait':''))+'"><div><strong>'+hpEsc(r.display_name)+'</strong><p class="note">'+(r.mode==='subscribe'?'바로 구독':'상담')+' · '+hpEsc(HP_STATUS[r.status]||r.status)+' · '+hpEsc(HP_AUD[r.audience]||r.audience)+' · '+hpEsc(r.plan)+' · 월 '+hpWon(r.monthly_estimate)+' · '+hpEsc(r.email||'')+(r.phone?' · '+hpEsc(r.phone):'')+'</p>'+((r.church_address||r.church_pastor)?'<p class="note" data-hp-church-facts>교회 주소: '+hpEsc(r.church_address||'-')+' · 담임목사: '+hpEsc(r.church_pastor||'-')+'</p>':'')+'</div><div class="hp-side">'+(url?'<a href="'+hpEsc(url)+'" target="_blank" rel="noopener">'+hpEsc(r.site_slug)+'</a>':'')+btn+tell+'</div>'+hpSalesPanel(r)+'</article>';}
function hpBindPublish(root,after){root.addEventListener('click',async function(e){var b=e.target.closest('[data-hp-publish]');if(!b)return;b.disabled=true;try{if(await hpPublish(b.getAttribute('data-hp-publish'),b.getAttribute('data-hp-value')==='true'))await after();else b.disabled=false;}catch(err){b.disabled=false;alert('처리하지 못했습니다: '+err.message);}});}`;

const SHARED_ROW_CSS = `.hp-row{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;border:1px solid var(--line);border-left:4px solid var(--line);border-radius:12px;padding:10px 14px;background:var(--card);margin-bottom:8px}.hp-row.is-wait{border-left-color:#d99a2b}.hp-row.is-pub{border-left-color:#1f9d6b}.hp-row p{margin:.2rem 0 0}.hp-sales{grid-column:1/-1;border-top:1px solid var(--line);padding-top:10px}.hp-sales summary{cursor:pointer;font-weight:700;min-height:44px}.hp-sales button{min-height:44px;padding:8px 14px;font:inherit;cursor:pointer}.hp-sales textarea{display:block;width:100%;max-width:100%;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);padding:10px;font:inherit;font-size:14px;line-height:1.6}.hp-sales label{display:block;margin:10px 0}.hp-side{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.hp-side button,.mine-card button{min-height:40px;padding:6px 14px;border-radius:999px;font:inherit;font-weight:800;cursor:pointer}.primary{background:var(--accent);color:#fff;border:0}.ghost{background:transparent;color:var(--accent);border:2px solid var(--accent)}
@media(max-width:640px){.hp-row{grid-template-columns:1fr}.hp-side{justify-content:flex-start}}`;

export function ekodiBizHomepageServiceHtml() {
  const o = OPERATOR, P = HOMEPAGE_PRICING;
  const plans = Object.values(P.plans);
  const planRows = plans.map((p) => `<tr><th scope="row">${esc(p.name)}</th><td data-label="기능·개발 범위">${esc(p.scope)}</td><td class="num" data-label="제작비">${won(p.setup)}</td><td class="num" data-label="월 구독료"><strong>${won(p.monthly)}</strong></td></tr>`).join('');
  const addonRows = HOMEPAGE_ADDON_TEXT.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td data-label="요금">${esc(b)}</td></tr>`).join('');
  const tabs = HOMEPAGE_TYPES.map((t, i) => `<button type="button" role="tab" id="tab-${t.id}" aria-controls="panel-${t.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(t.name)}</button>`).join('');
  const panels = HOMEPAGE_TYPES.map((t, i) => {
    const est = estimateHomepageSubscription(P, { contract: 'monthly', ...t.preset });
    return `<div class="panel" role="tabpanel" id="panel-${t.id}" aria-labelledby="tab-${t.id}"${i === 0 ? '' : ' hidden'}>
      <h3>${esc(t.name)}</h3><p>${esc(t.summary)}</p>
      <ul class="feat status-list">${t.features.map((f) => { const k = featureStatus(f); return `<li><span class="st st-${k}">${FEATURE_STATUS[k].label}</span> ${esc(f)}</li>`; }).join('')}</ul>
      <p class="rec">추천 구성: <strong>${esc(est.lines.map((l) => l.label).join(' + '))}</strong>${t.preset.logo ? ' + 로고(1회)' : ''}${t.preset.nonprofit ? ' · 비영리 할인' : ''}<br>예상 월 구독료 <strong class="big">${won(est.monthly)}</strong> · 제작비 ${won(est.setup)}</p>
      <p class="note">유의: ${esc(t.caution)}</p>
      <button type="button" class="ghost" data-preset="${esc(JSON.stringify({ type: t.name, ...t.preset }))}">이 구성으로 계산·신청하기</button>
    </div>`;
  }).join('');
  const planOptions = plans.map((p) => `<option value="${p.id}">${esc(p.name)} (월 ${won(p.monthly)})</option>`).join('');
  const audienceCards = HOMEPAGE_AUDIENCES.map((a, i) => `<label class="audience-choice"><input type="radio" name="audience" value="${a.id}"${i === 0 ? ' checked' : ''}><span><strong>${esc(a.name)}</strong><small>${esc(a.examples)}</small></span></label>`).join('');
  const planCards = plans.map((p, i) => `<label class="plan-choice"><input type="radio" name="planChoice" value="${p.id}"${i === 0 ? ' checked' : ''}><span><strong>${esc(p.name)}</strong><b class="pc-price">${won(p.monthly)}<span class="per">/월</span></b><small data-plan-for="${p.id}">${esc(HOMEPAGE_PLAN_FOR_AUDIENCE[HOMEPAGE_AUDIENCES[0].id][p.id])}</small></span></label>`).join('');
  const planDetails = plans.map((p, i) => `<div class="plan-info" data-plan="${p.id}"${i === 0 ? '' : ' hidden'}><h4>${esc(p.name)} · 월 ${won(p.monthly)} <small>(제작비 ${won(p.setup)} · 부가세 포함)</small></h4><p data-plan-info-for="${p.id}">${esc(HOMEPAGE_PLAN_FOR_AUDIENCE[HOMEPAGE_AUDIENCES[0].id][p.id])}에 맞습니다.</p><ul class="feat status-list">${p.scope.split(/,\s*/).map((f) => { const k = featureStatus(f); return `<li><span class="st st-${k}">${FEATURE_STATUS[k].label}</span> ${esc(f)}</li>`; }).join('')}</ul></div>`).join('');
  const typeOptions = HOMEPAGE_TYPES.map((t) => `<option>${esc(t.name)}</option>`).join('');
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>개인·기관·단체 홈페이지 구독 요금·신청 | 에코디비즈 EKODIBIZ</title>
  <meta name="description" content="월 9,900원부터. 제작비 0원, 부가세 포함 월 9,900원부터 월 단위로 이용합니다. 업종별 기능 안내와 예상 구독료 계산, 상담 신청.">
  <link rel="canonical" href="${EKODIBIZ_HOMEPAGE_SERVICE_URL}">
  <meta name="robots" content="index,follow">
  <style>${PRO_MATRIX_CSS}
    :root{color-scheme:light;--bg:#f7f7f3;--card:#fff;--text:#17211c;--muted:#59635d;--line:#dfe4df;--accent:#1f6b4f;--soft:#eef5f0;--ok:#1f6b4f;--err:#a3302a}
    *{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;line-height:1.7}
    main{flex:1;width:100%;max-width:calc(var(--biz-page) + 2*var(--biz-gutter));margin:0 auto;padding:28px var(--biz-gutter) 64px}
    section{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:clamp(18px,4vw,34px);margin-bottom:18px}
    h1{margin:0 0 .4rem;font-size:clamp(1.6rem,5vw,2.3rem);letter-spacing:-.03em}h2{margin:0 0 .7rem;font-size:1.2rem}h3{margin:.2rem 0 .3rem;font-size:1.08rem}
    p,li,td{color:var(--muted)}.lead{font-size:1.04rem}.badge{display:inline-block;padding:3px 10px;border-radius:999px;background:var(--soft);color:var(--accent);font-size:14px;font-weight:800}
    .cta{display:inline-flex;align-items:center;min-height:46px;padding:10px 20px;border-radius:999px;background:var(--accent);color:#fff;font-weight:800;text-decoration:none;margin-top:8px}
    .table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:.93rem;min-width:620px}
    th,td{border:1px solid var(--line);padding:9px 11px;text-align:left;vertical-align:top}thead th{background:var(--soft);color:var(--text)}tbody th{color:var(--text);white-space:nowrap}.num{text-align:right;white-space:nowrap}
    ul{padding-left:1.2rem}.note{font-size:.88rem}
    [role=tablist]{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
    [role=tab]{flex:0 0 auto;min-height:44px;padding:8px 14px;border:1px solid var(--line);border-radius:999px;background:var(--bg);color:var(--text);font:inherit;font-size:14px;font-weight:700;cursor:pointer}
    [role=tab][aria-selected=true]{background:var(--accent);border-color:var(--accent);color:#fff}
    .panel{border:1px solid var(--line);border-radius:14px;padding:16px 18px;background:var(--bg)}
    .feat{columns:2;column-gap:24px}.feat li{break-inside:avoid}.rec{color:var(--text)}.big{font-size:1.25rem;color:var(--accent)}
    .ghost{min-height:44px;padding:8px 16px;border:1px solid var(--accent);border-radius:999px;background:transparent;color:var(--accent);font:inherit;font-weight:800;cursor:pointer}
    form,.step,.audience-grid,fieldset{min-width:0}form,.step{grid-template-columns:minmax(0,1fr)}
    form{display:grid;gap:12px}.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}.row3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
    label{display:grid;gap:6px;font-size:14px;font-weight:700;color:var(--text)}
    input,select,textarea{width:100%;min-height:44px;border:1px solid var(--line);border-radius:10px;padding:10px 12px;font:inherit;background:var(--bg);color:var(--text)}textarea{min-height:100px}
    fieldset{border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:0;display:grid;gap:10px}legend{font-weight:800;padding:0 6px}
    .checks{display:flex;flex-wrap:wrap;gap:6px 18px}.chk{display:flex;gap:8px;align-items:center;font-weight:500;font-size:14px}.chk input{width:auto;min-height:auto}
    .calc{position:sticky;bottom:8px;z-index:3;border:2px solid var(--accent);border-radius:14px;padding:12px 16px;background:var(--card);box-shadow:0 6px 20px rgba(0,0,0,.08)}
    .calc .total{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}.calc .total strong{font-size:1.5rem;color:var(--accent)}
    .calc details{font-size:14px;color:var(--muted)}.calc ul{margin:.3rem 0}
    .trap{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}.consent{display:flex;gap:8px;align-items:flex-start;font-weight:500;font-size:14px}.consent input{width:auto;min-height:auto;margin-top:5px}
    button[type=submit]{min-height:48px;border:0;border-radius:999px;background:var(--accent);color:#fff;font-weight:800;font-size:15px;cursor:pointer}button[disabled]{opacity:.6}
    .status{min-height:1.4em;font-weight:700}.status.ok{color:var(--ok)}.status.error{color:var(--err)}
    .done{display:none;padding:18px;border-radius:14px;background:var(--soft);border:1px solid var(--line)}.done strong{color:var(--text)}
    .service-details{border:1px solid var(--line);border-radius:14px;margin-bottom:18px;background:var(--card)}.service-details>summary{padding:16px 20px;font-weight:800;cursor:pointer}.service-details>section{margin:0;border:0;border-top:1px solid var(--line);border-radius:0}.calc{position:static}
    .audience-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.audience-choice{position:relative;display:flex;gap:9px;align-items:flex-start;border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--bg);cursor:pointer}.audience-choice:has(input:checked){border:2px solid var(--accent);padding:13px;background:var(--soft)}.audience-choice input{width:18px;min-height:18px;height:18px;margin-top:5px;accent-color:var(--accent);flex:none}.audience-choice strong{display:block;font-size:16px}.audience-choice small{display:block;color:var(--muted);font-weight:400;font-size:14px;margin-top:4px}.audience-guide{margin:0;padding:12px;background:var(--soft);border-radius:10px;color:var(--text)}@media(max-width:640px){.audience-grid{grid-template-columns:1fr 1fr}.audience-choice{padding:11px}.audience-choice:has(input:checked){padding:10px}}
    .page-tabs{position:sticky;top:var(--biz-header-h);z-index:4;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;padding:8px 0;margin:0 0 12px;background:var(--bg)}.page-panel{scroll-margin-top:68px}
    .page-tabs [role=tab]{font-size:15px;padding:8px 6px;line-height:1.3;word-break:keep-all}
    .hero{padding:clamp(16px,3vw,26px)}.hero .lead{margin:.3rem 0}
    .step{border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:grid;gap:10px;background:var(--card)}.step h3{display:flex;align-items:center;gap:8px;margin:0}.step .num{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--accent);color:#fff;font-size:14px}
    .plan-choice,.audience-choice{word-break:keep-all;overflow-wrap:anywhere}.plan-choice>span,.audience-choice>span{min-width:0}.pc-price .per{font-size:.78em;font-weight:700;margin-left:1px;opacity:.8}.plan-grid .plan-choice b.pc-price{white-space:nowrap}@media(max-width:420px){.plan-grid .plan-choice{padding:10px 9px;gap:6px}.plan-grid .plan-choice b.pc-price{font-size:14.5px}}@media(max-width:340px){.plan-grid .plan-choice b.pc-price{font-size:13px}}
    .plan-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.plan-choice{display:flex;gap:8px;align-items:flex-start;border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--bg);cursor:pointer}.plan-choice:has(input:checked){border:2px solid var(--accent);padding:11px;background:var(--soft)}.plan-choice input{width:18px;min-height:18px;height:18px;margin-top:4px;accent-color:var(--accent);flex:none}.plan-choice strong,.plan-choice b{display:block}.plan-choice b{color:var(--accent);font-size:16px}.plan-choice small{display:block;color:var(--muted);font-weight:400;font-size:13px;line-height:1.5;margin-top:4px}
    .plan-detail{border-left:4px solid var(--accent);background:var(--soft);border-radius:10px;padding:12px 16px}.plan-detail h4{margin:0 0 .2rem;font-size:1.02rem}.plan-detail p{margin:0 0 .3rem;color:var(--text)}.plan-detail ul{margin:.2rem 0}
    .addons{display:grid;gap:10px}.addons[open]{padding-bottom:4px}
    .actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}button.secondary{background:transparent;color:var(--accent);border:2px solid var(--accent)}
    .st{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:800;margin-right:4px;vertical-align:1px}.st-auto{background:#1f6b4f;color:#fff}.st-setup{background:#e7eefb;color:#21437a}.st-planned{background:#f6ecd9;color:#7a4b06}.status-list{columns:1;list-style:none;padding-left:0}.status-list li{margin:.25rem 0}.legend{line-height:2}
    ${SHARED_ROW_CSS}
    .mine-card{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:12px;background:var(--card);display:grid;gap:8px}.mine-card h3{margin:0}.mine-card form{display:grid;gap:8px}.admin-box{border:2px dashed var(--accent);border-radius:14px;padding:12px 14px;margin-top:14px}.mgr-box summary{font-weight:800;cursor:pointer;min-height:40px;display:flex;align-items:center}.mgr h4{margin:.9rem 0 .3rem}.thumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}.thumbs figure{margin:0;display:grid;gap:4px}.thumbs img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}.thumbs button{min-height:32px;padding:2px 8px;font-size:12px}.file{display:inline-flex;gap:8px;align-items:center;font-weight:700;margin:.4rem 0}.file input{min-height:auto;border:0;padding:0}.mgr .item{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid var(--line)}.mgr .item button{min-height:30px;padding:2px 10px;font-size:12px}.mgr form{display:grid;gap:6px;margin-bottom:8px}
    .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
    @media(max-width:640px){.plan-grid{grid-template-columns:1fr 1fr}.page-tabs{gap:4px;padding:6px 0}.page-tabs [role=tab]{min-height:48px;padding:4px 2px;border-radius:12px;font-size:13px}.actions{grid-template-columns:1fr}}
    :focus-visible{outline:2px solid var(--accent);outline-offset:3px}
    .value-line{font-weight:700}.value-points{list-style:none;padding:0;margin:12px 0 0;display:grid;gap:6px}.value-points li{font-size:15px;color:var(--muted,#555)}.value-points strong{color:var(--text);margin-right:6px}
    .process{margin:18px 0}.process h2{font-size:18px;margin:0 0 8px}.process-list{margin:0;padding-left:22px;display:grid;gap:6px}.process-list strong{margin-right:8px}.process-list span{font-size:14px;color:var(--muted,#555)}.event-banner{margin:12px 0 0;padding:10px 14px;border-radius:12px;background:var(--soft,#f4efe6);font-size:15px}.event-banner strong{margin-right:6px}.maint{margin:6px 0 10px}.showcase{margin:18px 0}.showcase h2{font-size:18px;margin:0 0 8px}.showcase-list{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.showcase-list li{border:1px solid var(--line);border-radius:12px;padding:10px 12px}.showcase-list a{font-weight:800;display:block}.showcase-list span{font-size:13px;color:var(--muted,#555)}
    @media(max-width:640px){.showcase-list{grid-template-columns:1fr}}
    @media(max-width:640px){.row,.row3{grid-template-columns:1fr}.feat{columns:1}table{min-width:0}thead{display:none}tr{display:block;border:1px solid var(--line);border-radius:12px;margin-bottom:10px;padding:4px 0}th,td{display:block;border:0;padding:6px 12px}tbody th{white-space:normal;background:var(--soft);border-radius:12px 12px 0 0;margin-top:-4px}td[data-label]::before{content:attr(data-label);display:block;font-size:13px;font-weight:800;color:var(--text)}.num{text-align:left}}

    /* 2026-12-09 호감형 디자인: 따뜻한 크림·딥그린·앰버, 휴대폰 완성 예시, 아이콘 카드, 단계 카드 */
    :root{--bg:#faf7f0;--warm:#f3ead8;--amber:#c9822b}
    .hp-hero{display:grid;grid-template-columns:1.25fr .9fr;gap:clamp(18px,4vw,40px);align-items:center;background:linear-gradient(135deg,var(--card) 0%,var(--soft) 58%,var(--warm) 100%);border:0;box-shadow:0 18px 50px rgba(23,33,28,.10);overflow:hidden;position:relative}
    .hp-hero::after{content:"";position:absolute;right:-90px;top:-90px;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,rgba(201,130,43,.22),transparent 70%);pointer-events:none}
    .hp-hero,.value-points,.process-list,.event-banner{word-break:keep-all}.hp-hero h1{font-size:clamp(1.75rem,5.4vw,2.7rem);line-height:1.25;margin:.6rem 0 .7rem}.hp-hero h1 em{font-style:normal;color:var(--accent);background:linear-gradient(transparent 62%,rgba(201,130,43,.28) 62%)}
    .hp-cta-row{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 6px}.hp-cta-row .cta{margin:0;box-shadow:0 8px 20px rgba(31,107,79,.25)}.ghost-link{background:transparent!important;color:var(--accent)!important;border:2px solid var(--accent);box-shadow:none!important}
    .hp-price-note{font-size:14px;margin:.4rem 0 0}.hp-mine-link{display:inline-flex;align-items:center;min-height:44px;color:var(--accent);font-weight:800;text-underline-offset:3px}
    .hp-phone{margin:0;justify-self:center;width:min(270px,100%)}.hp-phone figcaption{text-align:center;font-size:12px;color:var(--muted);margin-top:8px}
    .hp-phone-screen{border:9px solid #1b221e;border-radius:34px;overflow:hidden;background:var(--card);box-shadow:0 24px 50px rgba(0,0,0,.22);transform:rotate(2deg)}
    .hp-phone-screen>img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover}
    .hp-phone-body{padding:12px 14px 14px;display:grid;gap:4px}.hp-phone-body small{color:var(--accent);font-weight:800;font-size:11px}.hp-phone-body strong{font-size:17px;color:var(--text)}.hp-phone-body span{font-size:12px;color:var(--muted)}
    .hp-phone-btns{display:flex;gap:6px;margin:6px 0}.hp-phone-btns i{font-style:normal;flex:1;text-align:center;padding:6px 0;border-radius:999px;background:var(--accent);color:#fff;font-size:11px;font-weight:800}.hp-phone-btns i+i{background:transparent;color:var(--accent);border:1.5px solid var(--accent)}
    .hp-phone-gal{display:grid;grid-template-columns:1fr 1fr;gap:6px}.hp-phone-gal img{width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block}
    .event-banner{display:flex!important;gap:10px;align-items:center;margin:0 0 18px!important;padding:12px 16px!important;border-radius:14px!important;background:linear-gradient(90deg,rgba(201,130,43,.16),rgba(201,130,43,.06))!important;border:1px solid rgba(201,130,43,.35);color:var(--text);font-size:14.5px!important}
    .event-banner strong{flex:0 0 auto;padding:3px 10px;border-radius:999px;background:var(--amber);color:#fff}
    .value-points{list-style:none!important;padding:0!important;margin:0 0 18px!important;display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px!important}
    .value-points li{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;display:grid;gap:4px;align-content:start;font-size:14px!important;line-height:1.55;transition:transform .2s,box-shadow .2s}
    .value-points li:hover{transform:translateY(-3px);box-shadow:0 12px 26px rgba(23,33,28,.10)}
    .value-points strong{font-size:16px;margin:0!important}.hp-ico{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:var(--soft);color:var(--accent);margin-bottom:6px}.hp-ico svg{width:22px;height:22px}
    .process-list{list-style:none!important;padding:0!important;counter-reset:step;display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px!important}
    .process-list li{counter-increment:step;position:relative;border:1px solid var(--line);border-radius:14px;padding:14px 14px 14px 56px;background:var(--bg);display:grid;gap:2px}
    .process-list li::before{content:counter(step);position:absolute;left:14px;top:14px;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--accent);color:#fff;font-weight:900;font-size:14px}
    .process-list strong{color:var(--text)}
    .showcase-list li{position:relative;overflow:hidden;padding:16px 16px 14px!important;border-radius:14px!important;transition:transform .2s}.showcase-list li:hover{transform:translateY(-2px)}
    .showcase-list li::before{content:"";position:absolute;inset:0 0 auto 0;height:5px;background:var(--accent)}.showcase-list li.sc-store::before{background:#d2572b}.showcase-list li.sc-church::before{background:var(--amber)}
    .showcase-list a,.showcase-list a:visited{color:var(--text)!important;text-decoration:none}.showcase-list a::after{content:" →";color:var(--accent)}
    @media(max-width:860px){.value-points{grid-template-columns:1fr 1fr}.process-list{grid-template-columns:1fr 1fr}}
    @media(max-width:640px){.hp-hero{grid-template-columns:1fr}.hp-phone{width:min(230px,78%)}.value-points{grid-template-columns:1fr 1fr}.value-points li{padding:13px}.process-list{grid-template-columns:1fr}.event-banner{flex-direction:column;align-items:flex-start}}
    @media(max-width:340px){.plan-grid,.audience-grid{grid-template-columns:minmax(0,1fr)}.page-tabs [role=tab]{font-size:12px;letter-spacing:-.03em}}${EKODIBIZ_CHROME_CSS}
    @media(prefers-reduced-motion:reduce){.value-points li,.showcase-list li{transition:none}.hp-phone-screen{transform:none}}
  </style>
</head>
<body>
${ekodiBizHeaderHtml('homepage')}
<main data-ekodibiz-homepage-service="${EKODIBIZ_HOMEPAGE_SERVICE_VERSION}" data-homepage-owner-editor-version="${HOMEPAGE_OWNER_EDITOR_VERSION}">
  <section class="hero hp-hero">
    <div class="hp-hero-copy">
      <span class="badge">제작비 0원 · 월 9,900원부터</span>
      <h1>우리 가게, 우리 교회의 첫인상을<br><em>월 9,900원</em>으로</h1>
      <p class="lead value-line" data-homepage-value-line>직접 만들지 않으셔도 됩니다.<br>자료만 주시면 만들고, 고치고, 지켜 드립니다.</p>
      <div class="hp-cta-row"><a class="cta" href="#apply" data-goto="apply" data-hp-cta="apply">바로 시작하기</a><a class="cta ghost-link" href="#process">어떻게 만드나요?</a></div>
      <p class="hp-price-note">처음 내는 금액 9,900원 · 12개월 이용 합계 118,800원</p>
      <p class="hp-price-note">이미 이용 중이신가요? <a class="hp-mine-link" href="#mine" data-goto="minePanel">내 홈페이지 열기</a></p>
    </div>
    <figure class="hp-phone" aria-label="완성 홈페이지 예시 화면">
      <div class="hp-phone-screen">
        <img src="/gongbang/img/food.webp" alt="수제청 공방 홈페이지 예시 대표 사진" width="900" height="675" loading="eager" decoding="async">
        <div class="hp-phone-body">
          <small>공방·매장 · 무안 청계면</small>
          <strong>청계 수제청 공방</strong>
          <span>제철 과일로 한 병씩 정성껏 담급니다</span>
          <div class="hp-phone-btns"><i>전화하기</i><i>지도 보기</i></div>
          <div class="hp-phone-gal"><img src="/gongbang/img/market.webp" alt="" width="900" height="675" loading="lazy" decoding="async"><img src="/gongbang/img/class.webp" alt="" width="900" height="675" loading="lazy" decoding="async"></div>
        </div>
      </div>
      <figcaption>완성 예시 화면 · 사진은 AI 연출 이미지</figcaption>
    </figure>
  </section>

  <p class="event-banner" data-homepage-event="newyear-2027"><strong>새해 이벤트</strong> 2월 28일까지 연납 신청 시 로고 디자인(5만 원) 무료</p>

  <ul class="value-points" aria-label="에코디 홈페이지 구독의 차이">
    <li><span class="hp-ico"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M13 7l4 4"/></svg></span><strong>대신 만들어 드립니다</strong> 사진·글만 보내 주세요</li>
    <li><span class="hp-ico"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg></span><strong>찾아가 상담합니다</strong> 무안 청계면에서 직접</li>
    <li><span class="hp-ico"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18l5-5 3 3 7-7"/><path d="M14 9h5v5"/></svg></span><strong>홍보까지 잇습니다</strong> 소셜·QR 주문·방문통계</li>
    <li data-homepage-photo-promise><span class="hp-ico"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg></span><strong>사진 없이도 완성</strong> 분야 맞춤 실사 사진 자동</li>
  </ul>

  <section class="process" id="process" aria-labelledby="processTitle" data-homepage-process>
    <h2 id="processTitle">진행 절차</h2>
    <ol class="process-list">
      <li><strong>신청</strong><span>유형·요금 고르기</span></li>
      <li><strong>주소 생성</strong><span>신청 즉시 자동</span></li>
      <li><strong>자료 전달</strong><span>사진·글·로고, 기존 자료 이전</span></li>
      <li><strong>결제·공개</strong><span>첫 결제 확인 후 공개</span></li>
      <li><strong>기능 설정</strong><span>2영업일 안에 도와드림</span></li>
      <li><strong>관리</strong><span>매달 정해진 횟수만큼 수정</span></li>
    </ol>
  </section>

  <section class="showcase" id="showcase" aria-labelledby="showcaseTitle" data-homepage-showcase>
    <h2 id="showcaseTitle">에코디로 운영 중인 홈페이지</h2>
    <ul class="showcase-list">
      <li class="sc-store"><a href="/bbqcg">BBQ 무안청계점</a><span>매장 · 메뉴 안내와 QR 주문</span></li>
      <li class="sc-church"><a href="/church">에코디교회</a><span>교회 · 예배·소식·연혁</span></li>
      <li class="sc-group"><a href="/mnubiz">국립목포대 경영동문회</a><span>단체 · 회원공간과 소식</span></li>
    </ul>
  </section>

  <div class="page-tabs" role="tablist" aria-label="홈페이지 구독 안내" id="pageTabs">
    <button type="button" role="tab" id="ptab-apply" aria-controls="apply" aria-selected="true" tabindex="0">구독 신청</button>
    <button type="button" role="tab" id="ptab-plans" aria-controls="plansPanel" aria-selected="false" tabindex="-1">요금제 비교</button>
    <button type="button" role="tab" id="ptab-types" aria-controls="typesPanel" aria-selected="false" tabindex="-1">업종별 기능</button>
    <button type="button" role="tab" id="ptab-rules" aria-controls="rulesPanel" aria-selected="false" tabindex="-1">이용 기준</button>
    <button type="button" role="tab" id="ptab-mine" aria-controls="minePanel" aria-selected="false" tabindex="-1">내 홈페이지</button>
  </div>

  <section id="apply" class="page-panel" role="tabpanel" aria-labelledby="ptab-apply">
    <h2 id="applyTitle" class="sr-only">유형 선택하고 구독 신청</h2>
    <form id="hpForm" novalidate>
      <div class="step"><h3><span class="num">1</span>유형 선택</h3>
        <div class="audience-grid" role="group" aria-label="홈페이지 이용 유형">${audienceCards}</div>
        <p class="audience-guide" id="audienceGuide" aria-live="polite">${esc(HOMEPAGE_AUDIENCES[0].guide)}</p>
      </div>
      <div class="step"><h3><span class="num">2</span>요금제 선택</h3>
        <input type="hidden" id="plan" value="S1">
        <div class="plan-grid" role="radiogroup" aria-label="요금제">${planCards}</div>
        <div class="plan-detail" id="planDetail" aria-live="polite">${planDetails}</div>
        <p class="note legend">${Object.entries(FEATURE_STATUS).map(([k, v]) => `<span class="st st-${k}">${v.label}</span> ${esc(v.note)}`).join('<br>')}</p>
      </div>
      <div class="step"><h3><span class="num">3</span>결제 방식 · 추가 선택</h3>
        <div class="row3">
          <label>납부 방식 <select id="contract"><option value="monthly">월납 · 표시 요금 그대로</option><option value="annual">연납 · 12개월분 선납 (2개월 할인)</option></select></label>
          <label>청계면상인회 회원 <select id="member"><option value="">아니오</option><option value="y">예 (20% 할인)</option><option value="join">가입 희망</option></select></label>
          <label class="chk" style="align-self:end"><input id="nonprofit" type="checkbox"> 비영리·종교단체 (30% 할인)</label>
        </div>
        <details class="addons"><summary>추가 기능 선택 (필요할 때만)</summary>
          <label>세부 업종·유형 <select id="type"><option value="">선택 사항</option>${typeOptions}<option>기타</option></select></label>
          <div class="row3">
            <label>추가 페이지 수 <input id="pages" type="number" min="0" max="50" value="0" inputmode="numeric"></label>
            <label>소셜 자동게시 채널 수 <input id="social" type="number" min="0" max="10" value="0" inputmode="numeric"></label>
            <label>다국어 수 <input id="lang" type="number" min="0" max="10" value="0" inputmode="numeric"></label>
          </div>
          <div class="checks">
            <label class="chk"><input id="booking" type="checkbox"> 예약/견적 신청 (월 5,000원 · S3·S4는 기본 포함)</label>
            <label class="chk"><input id="payment" type="checkbox"> 온라인 결제 (월 10,000원)</label>
            <label class="chk"><input id="logo" type="checkbox"> 로고 디자인 (1회 50,000원)</label>
            <label class="chk"><input id="photo" type="checkbox"> 사진 촬영 (1회 50,000원)</label>
          </div>
        </details>
      </div>
      <div class="calc" id="calc" aria-live="polite">
        <div class="total"><span><span id="calcMonthlyLabel">월 예상 구독료</span> <small>(부가세 포함)</small></span><strong id="calcMonthly">-</strong></div>
        <div class="note" id="calcSub">-</div>
        <details><summary>계산 내역 보기</summary><ul id="calcLines"></ul><p id="calcNote"></p></details>
      </div>
      <details class="step"><summary>내 유형에 맞는 이용 제안 미리 보기</summary><pre id="salesPreview" style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:14px"></pre></details>
      <div class="step"><h3>우리다운 디자인 선택</h3><p>공통 디자인 모듈 500개와 11개 분야별 500개씩의 구성을 바탕으로 글·사진에 맞춰 배치를 보정합니다.</p><a id="designBrowse" href="/homepage/designs">디자인 둘러보기·선택</a><input id="designChoice" type="hidden"><p id="designChoiceLabel" class="note" aria-live="polite">선택하지 않으면 홈페이지 주소에 맞는 추천 디자인을 자동 적용합니다.</p></div>
      <div class="step"><h3><span class="num">4</span>신청자 정보</h3>
        <div class="row">
          <label>이름·기관·단체명 * <input id="business" maxlength="80" required autocomplete="organization"></label>
          <label>회신 이메일 * <input id="email" type="email" maxlength="254" required autocomplete="email"></label>
        </div>
        <div class="row">
          <label>담당자 이름 (선택) <input id="name" maxlength="40" autocomplete="name"></label>
          <label>전화번호 <span class="note">(바로 구독 신청 시 필수)</span> <input id="phone" maxlength="20" inputmode="tel" autocomplete="tel" placeholder="010-0000-0000"></label>
        </div>
        <details><summary>추가 요청 남기기 (선택)</summary>
          <label>현재 홈페이지·SNS 주소 <input id="current" maxlength="300" placeholder="없으면 비워 두세요"></label>
          <div id="churchFields" class="church-fields" hidden data-church-apply-fields><label>교회 주소 <input id="churchAddress" maxlength="200" autocomplete="street-address" placeholder="예: 전남 무안군 일로읍 ○○길 12"></label><label>담임목사 <input id="churchPastor" maxlength="40" placeholder="예: 홍길동"></label><p class="note">적어 주신 주소는 홈페이지 「오시는 길」에 바로 쓰입니다. 담임목사 이름은 홈페이지 제작에 참고합니다.</p></div>
          <label>원하는 기능·요청사항 <textarea id="message" maxlength="3000" placeholder="예: 개인 소개, 단체 소식, 행사 일정"></textarea></label>
        </details>
      </div>
      <label class="trap" aria-hidden="true">Website <input id="website" tabindex="-1" autocomplete="off"></label>
      <label class="consent"><input id="consent" type="checkbox" required><span>상담·구독 진행을 위해 이름·기관·단체명과 이메일, 입력한 담당자·연락처를 수집하고 상담 완료 후 1년간 보관하는 데 동의합니다. (<a href="/privacy">개인정보처리방침</a>)</span></label>
      <label class="consent"><input id="terms" type="checkbox"><span>바로 구독 신청 시: 선택한 요금제·납부 방식과 <a href="#rulesPanel" data-goto="rulesPanel">이용 기준</a>·<a href="/ekodibiz/refund">환불정책</a>을 확인했습니다.</span></label>
      <div class="actions">
        <button id="send" type="submit" data-mode="consult" class="secondary">상담 신청</button>
        <button id="subscribe" type="submit" data-mode="subscribe">바로 구독 신청</button>
      </div>
      <p class="note">상담 신청: 담당자가 1영업일 이내 연락드립니다. 바로 구독 신청: 신청 즉시 홈페이지 주소(ekodi.kr/hp-…)가 자동으로 만들어지고, 첫 결제 안내를 이메일·문자로 보내드립니다. 첫 결제 확인 후 공개됩니다. 결제 전까지 요금은 청구되지 않습니다.</p>
      <div id="status" class="status" role="status" aria-live="polite"></div>
    </form>
    <div id="done" class="done" role="status"><strong id="doneTitle">신청이 정상 접수되었습니다.</strong><p id="doneText">담당자가 1영업일 이내 연락드리겠습니다.</p><p id="doneMyWrap" hidden><a id="doneMy" class="cta" href="/homepage/my">자료등록 시작하기 →</a> <a id="doneManage" href="/homepage/my">운영관리</a></p><details><summary>신청 구성 이용 제안</summary><pre id="doneProposal" style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit"></pre></details><p>기타 문의: 담당자 ${o.manager} · ${o.phone} · <a href="mailto:${o.email}">${o.email}</a></p></div>
  </section>

  <section id="plansPanel" class="page-panel" role="tabpanel" aria-labelledby="ptab-plans" hidden>
    <h2 id="plans">기본 요금제 <span class="note">(제작비 0원 · 월납 · 부가세 포함)</span></h2>
    <div class="table-wrap"><table><thead><tr><th>요금제</th><th>기능·개발 범위</th><th>제작비</th><th>월 구독료</th></tr></thead><tbody>${planRows}
      <tr><th scope="row">맞춤 개발</th><td data-label="기능·개발 범위">요금제 밖 전용 기능(외부 시스템 연동 등)</td><td class="num" data-label="제작비">견적</td><td class="num" data-label="월 구독료">기능별 유지비</td></tr></tbody></table></div>
    <p class="note legend">${Object.entries(FEATURE_STATUS).map(([k, v]) => `<span class="st st-${k}">${v.label}</span> ${esc(v.note)}`).join('<br>')}<br>기능별 제공 상태는 구독 신청 탭의 요금제 설명과 업종별 기능 탭에 표시됩니다.</p>
    <p class="note">표시된 금액으로 매월 이용합니다. 최소 약정기간과 월납 할증이 없습니다. 첫 달만 적용되는 행사 가격이 아닌 기본 월 요금입니다. 연납은 선택할 수 있으며, 12개월 이용료를 10개월 금액으로 선납합니다.</p>
    <h2>구독 단계별 디자인·맞춤화</h2>${homepageDesignPlanTable()}
    <h2 id="addons">추가 옵션</h2>
    <div class="table-wrap"><table><thead><tr><th>옵션</th><th>요금</th></tr></thead><tbody>${addonRows}</tbody></table></div>
  </section>

  <section id="typesPanel" class="page-panel" role="tabpanel" aria-labelledby="ptab-types" hidden>
    <h2 id="types">업종·유형별 제공 기능</h2>
    <p>기본형부터 시작할 수 있습니다. 아래 구성과 추가 기능은 필요에 따라 선택합니다.</p>
    <div role="tablist" aria-label="업종·유형 선택" class="type-tabs">${tabs}</div>
    ${panels}
    <h3 id="pro">유형별 전문 기능</h3>
    <p class="cm-lead">홈페이지에 그 분야의 일을 돕는 전문 도구를 함께 드립니다. 요금제가 오를수록 더 많은 인원·건수, 더 넓은 저장공간을 씁니다.</p>
    <span id="church"></span>
    ${homepageProSuitesHtml({ open: '', labelNames: Object.fromEntries(Object.entries(HOMEPAGE_PRICING.plans).map(([k, v]) => [k, v.name])), planNames: Object.fromEntries(Object.entries(HOMEPAGE_PRICING.plans).map(([k, v]) => [k, `${v.name} · 월 ${won(v.monthly)}`])), statusLabels: Object.fromEntries(Object.entries(FEATURE_STATUS).map(([k, v]) => [k, v.label])) })}
    <p class="note">명부·교적·상담처럼 민감한 기록은 그 단체가 정한 역할만 볼 수 있고, 열람할 때마다 기록이 남습니다. 상담 내용 전문은 저장하지 않습니다.</p>
    <p class="note">교회는 비영리·종교단체 30% 할인이 적용됩니다. 준비 중인 기능은 제공 전까지 요금을 청구하지 않습니다.</p>
  </section>

  <section id="rulesPanel" class="page-panel" role="tabpanel" aria-labelledby="ptab-rules" hidden>
    <h2 id="maintenance">유지보수(수정) 기준</h2>
    <table class="maint" data-homepage-maintenance><thead><tr><th scope="col">요금제</th><th scope="col">월 수정 횟수</th></tr></thead><tbody>${Object.entries(HOMEPAGE_MAINTENANCE.monthlyEdits).map(([k, v]) => `<tr><th scope="row">${esc(HOMEPAGE_PRICING.plans[k].name)}</th><td data-label="월 수정 횟수">월 ${v}회</td></tr>`).join('')}</tbody></table>
    <ul>${HOMEPAGE_MAINTENANCE.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    <h2 id="discount">할인 · 서비스 기준</h2>
    <ul>
      <li>청계면상인회 회원 월 구독료 20% 할인, 비영리·종교단체 30% 할인 (중복 시 큰 할인 1개만 적용)</li>
      <li>모든 표준 요금제 제작비 0원. 표준 서식·고객 제공 자료 기준이며, 사례 공개 동의는 이용 조건에 포함되지 않습니다.</li>
      <li>월 단위 이용이며 다음 이용월 결제 전 해지를 신청할 수 있습니다. 월납 이용에는 잔여 약정 위약금이 없습니다.</li>
      <li>에코디 기본 주소 이용료는 구독에 포함됩니다. 별도로 구매한 고객 명의 도메인·글·사진은 고객 소유입니다. 해지 시 도메인 이전과 자료 백업 파일을 무료로 제공 (해지 후 30일 이내 요청)</li>
      <li>첫 월 이용료는 홈페이지 공개일부터 계산합니다. 취소·환불과 선택한 추가 작업의 정산 기준은 신청 전 안내하며, 상세 기준은 환불정책에서 확인할 수 있습니다.</li>
      <li>수정 1건 = 30분 이내의 글·사진·가격 교체. 평일 1영업일 이내 응답, 2영업일 이내 반영</li>
      <li>요금 변경은 30일 전 안내하며 다음 이용기간의 적용 여부를 확인할 수 있습니다. 자세한 기준은 <a href="/ekodibiz/refund">환불정책</a>을 따릅니다.</li>
    </ul>
    <p class="note">예상 구독료는 안내용이며 최종 금액은 개설 전 안내로 확정됩니다. 선택한 유료 기능, 고객 명의 별도 도메인 등록·갱신료, 결제대행 수수료와 광고비는 추가 선택 시에만 발생합니다. 기타 문의: 담당자 ${o.manager} · <a href="tel:${o.phone.replace(/-/g, '')}">${o.phone}</a> · <a href="mailto:${o.email}">${o.email}</a></p>
  </section>

  <section id="minePanel" class="page-panel" role="tabpanel" aria-labelledby="ptab-mine" hidden>
    <h2 id="mine">내 홈페이지</h2>
    <p>신청할 때 쓴 이메일 계정으로 로그인하면 사이트마다 <b>자료등록</b>(정보·사진·로고·원고)과 <b>운영관리</b>(제작 진행·소식·수정 요청) 화면을 쓸 수 있습니다. <a href="/homepage/my">사이트별 마이페이지 열기 →</a></p>
    <div id="mineBody" aria-live="polite"><p class="note">이 탭을 열면 내 신청을 불러옵니다.</p></div>
  </section>
</main>
${ekodiBizFooterHtml('homepage')}
<script>(function(){
  var DESIGN_FIELDS=${JSON.stringify(DESIGN_FIELDS)},DESIGN_LAYOUTS=${JSON.stringify(DESIGN_LAYOUTS)},DESIGN_RIGHTS=${JSON.stringify(DESIGN_ENTITLEMENTS)};
  function designPreference(){var m=v('designChoice').match(/^([a-z]+)-([0-9]{3})$/);return m&&DESIGN_FIELDS.some(function(f){return f.id===m[1];})&&Number(m[2])>=1&&Number(m[2])<=500?{field:m[1],index:Number(m[2])}:null;}
  var PRICING=${JSON.stringify(P)};
  var AUDIENCES=${JSON.stringify(HOMEPAGE_AUDIENCES)};
  var PLAN_FOR=${JSON.stringify(HOMEPAGE_PLAN_FOR_AUDIENCE)};
  function planForAudience(){var cf=document.getElementById('churchFields');if(cf)cf.hidden=audience().id!=='church';var m=PLAN_FOR[audience().id]||PLAN_FOR.personal;[].slice.call(document.querySelectorAll('[data-plan-for]')).forEach(function(el){el.textContent=m[el.getAttribute('data-plan-for')]||'';});[].slice.call(document.querySelectorAll('[data-plan-info-for]')).forEach(function(el){el.textContent=(m[el.getAttribute('data-plan-info-for')]||'')+'에 맞습니다.';});var pro=document.querySelector('[data-homepage-pro="'+audience().id+'"]');if(pro)pro.open=true;}
  var estimate=${estimateHomepageSubscription.toString()};
  var salesBuild=${buildHomepageSalesPlan.toString()};
  function $(id){return document.getElementById(id);}
  function v(id){return ($(id).value||'').trim();}
  function won(n){return Number(n).toLocaleString('ko-KR')+'원';}
  function audience(){var selected=document.querySelector('[name=audience]:checked');return AUDIENCES.find(function(a){return a.id===(selected&&selected.value);})||AUDIENCES[0];}
  [].slice.call(document.querySelectorAll('[name=audience]')).forEach(function(input){input.addEventListener('change',function(){if(audience().id==='church'&&$('nonprofit')){$('nonprofit').checked=true;}$('audienceGuide').textContent=audience().guide;planForAudience();update();});});
  function tabset(list){list.forEach(function(t,i){t.addEventListener('click',function(){pick(list,t);});t.addEventListener('keydown',function(e){var k=e.key,j=k==='ArrowRight'?i+1:k==='ArrowLeft'?i-1:k==='Home'?0:k==='End'?list.length-1:null;if(j===null)return;e.preventDefault();var n=list[(j+list.length)%list.length];pick(list,n);n.focus();});});}
  function pick(list,t){list.forEach(function(x){var on=x===t;x.setAttribute('aria-selected',on);x.tabIndex=on?0:-1;$(x.getAttribute('aria-controls')).hidden=!on;});}
  var pageTabs=[].slice.call(document.querySelectorAll('#pageTabs [role=tab]'));
  var typeTabs=[].slice.call(document.querySelectorAll('.type-tabs [role=tab]'));
  tabset(pageTabs);tabset(typeTabs);
  // 머리글 실제 높이에 맞춰 탭 줄을 바로 아래에 붙인다(글자 크기를 키운 휴대폰 포함).
  var bar=document.querySelector('.topbar');function fitHeader(){document.documentElement.style.setProperty('--biz-header-h',Math.round(bar.getBoundingClientRect().height)+'px');}
  fitHeader();if('ResizeObserver' in window)new ResizeObserver(fitHeader).observe(bar);
  // 탭 줄은 위에 고정돼 있어 화면 기준으로는 늘 보인다. 이동은 선택한 내용의 첫머리로 한다.
  function showPanel(t,force){var p=$(t.getAttribute('aria-controls'));if(force||p.getBoundingClientRect().top<bar.offsetHeight+$('pageTabs').offsetHeight)p.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'});}
  pageTabs.forEach(function(t){t.addEventListener('click',function(){showPanel(t,false);});});
  function openPage(panelId){var t=pageTabs.find(function(x){return x.getAttribute('aria-controls')===panelId;});if(t){pick(pageTabs,t);showPanel(t,true);}}
  [].slice.call(document.querySelectorAll('[data-goto]')).forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();openPage(a.getAttribute('data-goto'));});});
  if(location.hash==='#plans')openPage('plansPanel');else if(location.hash==='#types')openPage('typesPanel');else if(location.hash==='#discount')openPage('rulesPanel');else if(location.hash==='#mine')openPage('minePanel');
  function setPlan(id){$('plan').value=id;[].slice.call(document.querySelectorAll('[name=planChoice]')).forEach(function(r){r.checked=r.value===id;});[].slice.call(document.querySelectorAll('.plan-info')).forEach(function(d){d.hidden=d.getAttribute('data-plan')!==id;});}
  [].slice.call(document.querySelectorAll('[name=planChoice]')).forEach(function(r){r.addEventListener('change',function(){setPlan(r.value);update();});});
  function sel(){return{plan:v('plan'),pages:v('pages'),social:v('social'),lang:v('lang'),booking:$('booking').checked,payment:$('payment').checked,logo:$('logo').checked,photo:$('photo').checked,member:v('member')==='y',nonprofit:$('nonprofit').checked,contract:v('contract')};}
  var last=null;
  function update(){var inc=PRICING.plans[v('plan')].includes;
    ['booking','payment'].forEach(function(k){var input=$(k);if(input.disabled&&!inc[k])input.checked=false;input.disabled=inc[k];if(inc[k])input.checked=true;});
    var e=estimate(PRICING,sel());last=e;
    var dp=designPreference(),df=DESIGN_FIELDS.find(function(f){return f.id===(dp&&dp.field);})||DESIGN_FIELDS.find(function(f){return f.audience===audience().id;})||DESIGN_FIELDS[2];
    $('designBrowse').href='/homepage/designs?field='+df.id+'&plan='+e.plan;
    $('designChoiceLabel').textContent=dp?(dp.index>DESIGN_RIGHTS[e.plan].designs?'선택한 디자인은 S2 이상에서 이용할 수 있습니다. 현재 단계의 디자인을 다시 고르거나 요금제를 변경해 주세요.':df.name+' · '+df.topics[Math.floor((dp.index-1)/50)]+' · '+DESIGN_LAYOUTS[(dp.index-1+df.layoutOffset)%50].name):'선택하지 않으면 홈페이지 주소에 맞는 추천 디자인을 자동 적용합니다.';
    $('salesPreview').textContent=salesBuild({display_name:v('business'),audience:audience().id,plan:e.plan,contract:e.contract,options:sel()},PRICING,AUDIENCES,estimate).draft;
    $('calcMonthlyLabel').textContent=e.contract==='annual'?'월 환산 약':'월 예상 구독료';
    $('calcMonthly').textContent=won(e.monthly);
    $('calcSub').textContent=PRICING.plans[e.plan].name+' · '+(e.contract==='annual'?'연납 '+won(e.yearly):'연간 '+won(e.yearly))+' · 제작비 '+won(e.setup)+' · 첫 결제 예상 '+won(e.firstPayment);
    $('calcLines').innerHTML=e.lines.map(function(l){return '<li>'+l.label+': 월 '+won(l.amount)+'</li>';}).join('');
    $('calcNote').textContent=(e.events&&e.events.length?e.events.map(function(x){return x.label;}).join(' · ')+' · ':'')+(e.discountRate?'할인 '+Math.round(e.discountRate*100)+'% 적용 · ':'')+(e.contract==='annual'?'연납 12개월 선납 · 2개월 할인 · ':'월 단위 이용 · ')+'부가세 포함 · 할인 금액은 100원 단위 반올림 · 연납 월 환산은 1원 단위 반올림';
  }
  ['business','pages','social','lang','booking','payment','logo','photo','member','nonprofit','contract'].forEach(function(id){$(id).addEventListener('input',update);$(id).addEventListener('change',update);});
  [].slice.call(document.querySelectorAll('[data-preset]')).forEach(function(b){b.addEventListener('click',function(){var p=JSON.parse(b.getAttribute('data-preset'));
    $('type').value=p.type;setPlan(p.plan);$('pages').value=0;$('social').value=p.social||0;$('lang').value=0;
    ['booking','payment','logo','photo'].forEach(function(k){$(k).disabled=false;$(k).checked=!!p[k];});$('nonprofit').checked=!!p.nonprofit;update();openPage('apply');});});
  var dq=new URLSearchParams(location.search),requestedPlan=dq.get('plan');$('designChoice').value=dq.get('design')||'';var initialDesign=designPreference(),initialField=DESIGN_FIELDS.find(function(f){return f.id===(initialDesign&&initialDesign.field);});if(initialField){var ar=document.querySelector('[name=audience][value='+initialField.audience+']');if(ar)ar.checked=true;}var qa=dq.get('audience');if(qa&&/^[a-z]+$/.test(qa)){var qr=document.querySelector('[name=audience][value='+qa+']');if(qr){qr.checked=true;qr.dispatchEvent(new Event('change'));}}planForAudience();setPlan(Object.prototype.hasOwnProperty.call(PRICING.plans,requestedPlan)?requestedPlan:'S1');update();
  var f=$('hpForm'),s=$('status'),d=$('done'),btns=[$('send'),$('subscribe')];
  f.addEventListener('submit',async function(e){e.preventDefault();s.className='status';
    var mode=(e.submitter&&e.submitter.getAttribute('data-mode'))||'consult',sub=mode==='subscribe';
    if(!v('business')||!v('email')){s.className='status error';s.textContent='* 표시 항목을 모두 입력해 주세요.';return;}
    if(sub&&!v('phone')){s.className='status error';s.textContent='바로 구독 신청은 결제 안내를 위해 전화번호가 필요합니다.';$('phone').focus();return;}
    if(v('phone')&&!/^[0-9+\\-\\s()]{8,20}$/.test(v('phone'))){s.className='status error';s.textContent='연락처를 확인해 주세요.';return;}
    if(!$('consent').checked){s.className='status error';s.textContent='개인정보 수집·이용에 동의해 주세요.';return;}
    if(sub&&!$('terms').checked){s.className='status error';s.textContent='바로 구독 신청은 요금제·이용 기준 확인에 체크해 주세요.';return;}
    var dp=designPreference();if(dp&&dp.index>DESIGN_RIGHTS[v('plan')].designs){s.className='status error';s.textContent='현재 구독 단계의 디자인을 선택해 주세요.';return;}
    update();var c=last;btns.forEach(function(x){x.disabled=true;});s.textContent='신청서를 보내고 있습니다.';
    var cm={'12':'월납 (기존 선택값)',annual:'연납 · 12개월 선납',monthly:'월납 · 최소 약정기간 없음'}[c.contract];
    var head=sub?'[홈페이지 바로 구독 신청]':'[홈페이지 구독 상담 신청]';
    var msg=[head,'신청 방식: '+(sub?'바로 구독 신청 (요금·이용기준 확인 동의)':'상담 신청'),'이용 유형: '+audience().name,'이름·기관·단체명: '+v('business'),'담당자: '+v('name'),'연락처: '+v('phone'),'이메일: '+v('email'),'디자인 요청: '+(v('designChoice')||'자동 추천'),'업종·유형: '+(v('type')||'-'),'현재 홈페이지·SNS: '+(v('current')||'-'),(audience().id==='church'?'교회 주소: '+(v('churchAddress')||'-'):''),(audience().id==='church'?'담임목사: '+(v('churchPastor')||'-'):''),'상인회 회원: '+$('member').options[$('member').selectedIndex].text,'비영리: '+($('nonprofit').checked?'예':'아니오'),'-',
      '[선택 구성 · 예상 금액(부가세 포함)]'].concat(c.lines.map(function(l){return '- '+l.label+': 월 '+won(l.amount);}),[$('logo').checked?'- 로고 디자인(1회)':'',$('photo').checked?'- 사진 촬영(1회)':'','납부 방식: '+cm+(c.discountRate?' · 할인 '+Math.round(c.discountRate*100)+'%':''),'월 예상 구독료: '+won(c.monthly),'제작비: '+won(c.setup)+(c.events&&c.events.length?' ('+c.events.map(function(x){return x.label;}).join(', ')+')':''),'첫 결제 예상: '+won(c.firstPayment),'-','개인정보 동의: 예','요청사항: '+(v('message')||'-')]).filter(function(x){return x!=='';}).join('\\n');
    var prov=null;
    try{var pr=await fetch('${EKODIBIZ_HOMEPAGE_SUPABASE_URL}/rest/v1/rpc/homepage_subscription_submit',{method:'POST',headers:{apikey:'${EKODIBIZ_HOMEPAGE_SUPABASE_KEY}','content-type':'application/json'},cache:'no-store',body:JSON.stringify({p:{mode:mode,audience:audience().submitAs||audience().id,plan:c.plan,contract:c.contract,monthly_estimate:c.monthly,display_name:v('business'),email:v('email'),phone:v('phone'),contact_name:v('name'),message:v('message'),consent:$('consent').checked,terms:$('terms').checked,website:v('website'),options:{segment:audience().id,design:designPreference()||(audience().id==='church'?{field:'nonprofit'}:{}),pages:v('pages'),social:v('social'),lang:v('lang'),booking:$('booking').checked,payment:$('payment').checked,logo:$('logo').checked,photo:$('photo').checked,member:v('member'),nonprofit:$('nonprofit').checked,type:v('type'),current:v('current'),church_address:audience().id==='church'?v('churchAddress'):'',church_pastor:audience().id==='church'?v('churchPastor'):''}}})});
      prov=await pr.json().catch(function(){return null;});
    }catch(err){prov=null;}
    if(prov&&prov.ok===false){var em={rate_limited:'같은 이메일로 오늘 신청이 많습니다. 내일 다시 시도하거나 전화로 문의해 주세요.',busy:'신청이 많아 잠시 후 다시 시도해 주세요.',phone_required:'바로 구독 신청은 전화번호가 필요합니다.',terms_required:'요금제·이용 기준 확인에 체크해 주세요.',consent_required:'개인정보 수집·이용에 동의해 주세요.',invalid_email:'이메일 주소를 확인해 주세요.',invalid_phone:'연락처를 확인해 주세요.'};s.className='status error';s.textContent=em[prov.error]||'신청 처리에 실패했습니다. ${o.phone} 로 연락 주세요.';btns.forEach(function(x){x.disabled=false;});return;}
    if(prov&&prov.site_url)msg+='\\n-\\n자동 개설 주소(공개 승인 전): '+prov.site_url+'\\n요청 ID: '+prov.request_id;else if(prov&&prov.request_id)msg+='\\n-\\n요청 ID: '+prov.request_id;else msg+='\\n-\\n자동 접수 기록 실패: 수동 확인 필요';
    try{var r=await fetch('/mail/api/contact',{method:'POST',headers:{'content-type':'application/json'},cache:'no-store',body:JSON.stringify({name:v('name')||v('business'),email:v('email'),subject:(sub?'홈페이지 바로 구독 신청 · ':'홈페이지 구독 상담 신청 · ')+v('business')+' · 월 '+won(c.monthly),message:msg,website:v('website'),site:'ekodibiz',source:'${EKODIBIZ_HOMEPAGE_CONTACT_SOURCE}',sourceUrl:location.href,homepageSales:{display_name:v('business'),audience:audience().id,plan:c.plan,contract:c.contract,options:sel()}})});
      var data=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(data.error||'신청서 전송에 실패했습니다.');
      $('doneProposal').textContent=$('salesPreview').textContent;
      $('doneTitle').textContent=sub?'구독 신청이 정상 접수되었습니다.':'신청이 정상 접수되었습니다.';
      $('doneText').textContent=sub?(prov&&prov.site_url?'홈페이지 주소가 자동으로 만들어졌습니다: '+prov.site_url+' — 첫 결제 확인 후 공개됩니다. ':'')+'선택하신 '+PRICING.plans[c.plan].name+' (월 '+won(c.monthly)+') 기준으로 1영업일 이내 첫 결제 안내를 이메일·문자로 보내드립니다. 지금 「자료등록」 화면에서 로그인하면 사진·로고·원고를 바로 올릴 수 있습니다.':'담당자가 1영업일 이내 연락드리겠습니다.';
      var mySlug=prov&&prov.site_url?(String(prov.site_url).match(/hp-[a-z0-9]{8}/)||[])[0]:'';if(sub&&mySlug){$('doneMy').href='/homepage/my/'+mySlug+'/materials';$('doneManage').href='/homepage/my/'+mySlug+'/manage';$('doneMyWrap').hidden=false;}
      f.style.display='none';d.style.display='block';d.scrollIntoView({behavior:'smooth',block:'center'});
    }catch(err){if(prov&&prov.ok&&prov.request_id){$('doneTitle').textContent='신청이 저장되었습니다.';$('doneText').textContent='접수번호: '+prov.request_id+' · 담당자 알림 전달이 지연되고 있습니다. 관리자는 저장된 신청을 확인할 수 있습니다. 중복 신청 없이 기다려 주세요.';$('doneProposal').textContent=$('salesPreview').textContent;f.style.display='none';d.style.display='block';d.scrollIntoView({behavior:'smooth',block:'center'});}else{s.className='status error';s.textContent=(err&&err.message||'신청서 전송에 실패했습니다.')+' 계속 안 되면 ${o.phone} 로 연락 주세요.';btns.forEach(function(x){x.disabled=false;});}}
  });
})();</script>
<script>(function(){
  ${CLIENT_HELPERS}
  var box=document.getElementById('mineBody'),loaded=false;
  function linesToLinks(t){return String(t||'').split('\\n').map(function(l){var i=l.indexOf('|');return i<0?null:{label:l.slice(0,i).trim(),url:l.slice(i+1).trim()};}).filter(function(x){return x&&x.label&&x.url;});}
  function linksToLines(a){return (Array.isArray(a)?a:[]).map(function(x){return x.label+' | '+x.url;}).join('\\n');}
  function card(r){var h='<article class="mine-card"><h3>'+hpEsc(r.display_name)+'</h3><p class="note">'+(r.mode==='subscribe'?'바로 구독':'상담')+' · '+hpEsc(HP_STATUS[r.status]||r.status)+' · '+hpEsc(r.plan)+' · 월 '+hpWon(r.monthly_estimate)+'</p>';
    if(r.site_slug){h+='<p>홈페이지 주소: <a href="https://ekodi.kr/'+hpEsc(r.site_slug)+'" target="_blank" rel="noopener">ekodi.kr/'+hpEsc(r.site_slug)+'</a> '+(r.published?'(공개 중)':'(공개 대기 — 첫 결제 확인 후 공개)')+'</p>'+
      '<p class="my-links" data-my-links><a class="cta" href="/homepage/my/'+hpEsc(r.site_slug)+'/materials">자료등록</a> <a class="ghost-link" href="/homepage/my/'+hpEsc(r.site_slug)+'/manage">운영관리</a></p>'+
      '<form data-slug="'+hpEsc(r.site_slug)+'"><label>제목 <input name="headline" maxlength="120" value="'+hpEsc(r.headline||'')+'"></label><label>소개 <textarea name="intro" maxlength="1200">'+hpEsc(r.intro||'')+'</textarea></label>'+
      '<div class="row"><label>전화 <input name="phone" maxlength="20" inputmode="tel" value="'+hpEsc(r.phone||'')+'"></label><label>주소·장소 <input name="address" maxlength="200" value="'+hpEsc(r.address||'')+'"></label></div>'+
      '<label>운영시간·일정 <input name="hours" maxlength="200" value="'+hpEsc(r.hours||'')+'"></label><label>링크 (한 줄에 하나: 이름 | https://주소) <textarea name="links" placeholder="인스타그램 | https://instagram.com/...">'+hpEsc(linksToLines(r.links))+'</textarea></label>'+
      '<button type="submit" class="primary">저장</button><span class="status" role="status"></span></form>'+
      '<details class="mgr-box" open><summary>사진 · 게시판 · 일정표</summary><div class="mgr" data-mgr="'+hpEsc(r.site_slug)+'"><p class="note">불러오는 중입니다.</p></div></details>';}
    else h+='<p class="note">상담 신청입니다. 담당자가 연락드린 뒤 바로 구독으로 전환하면 홈페이지 주소가 만들어집니다.</p>';
    return h+'</article>';}
  var MEDIA=SB+'/storage/v1/object/public/homepage-media/';
  function mediaUrl(p){return MEDIA+String(p).split('/').map(encodeURIComponent).join('/');}
  async function shrink(file){var img=await createImageBitmap(file);var k=Math.min(1,1600/Math.max(img.width,img.height));var c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return await new Promise(function(res){c.toBlob(res,'image/jpeg',0.85);});}
  async function storageCall(method,name,blob){var t=await hpToken();if(!t){var e=new Error('로그인이 필요합니다.');e.code='login_required';throw e;}
    var r=await fetch(SB+'/storage/v1/object/homepage-media/'+name,{method:method,headers:Object.assign({apikey:SBK,authorization:'Bearer '+t},blob?{'content-type':'image/jpeg','x-upsert':'false'}:{}),body:blob||undefined});
    if(!r.ok&&method!=='DELETE')throw new Error('사진 저장에 실패했습니다 ('+r.status+')');}
  var PLAN_NOTE='S2 이상 요금제에서 사용할 수 있습니다.';
  function renderMgr(el,d){var L=d.limits||{},media=d.media||[],hero=media.filter(function(m){return m.kind==='hero';})[0],gal=media.filter(function(m){return m.kind==='gallery';});
    var h='<h4>대표 이미지</h4>'+(hero?'<div class="thumbs"><figure><img src="'+hpEsc(mediaUrl(hero.path))+'" alt=""><button type="button" class="ghost" data-del-media="'+hpEsc(hero.id)+'">삭제</button></figure></div>':'<p class="note">아직 없습니다. 홈페이지 맨 위에 크게 보입니다.</p>')+
      '<label class="file">'+(hero?'대표 이미지 바꾸기':'대표 이미지 올리기')+' <input type="file" accept="image/*" data-up="hero"></label>';
    h+='<h4>갤러리 <span class="note">('+gal.length+' / '+(L.gallery||0)+'장)</span></h4><div class="thumbs">'+gal.map(function(m){return '<figure><img src="'+hpEsc(mediaUrl(m.path))+'" alt="" loading="lazy"><button type="button" class="ghost" data-del-media="'+hpEsc(m.id)+'">삭제</button></figure>';}).join('')+'</div>'+
      (gal.length<(L.gallery||0)?'<label class="file">사진 추가 (여러 장 가능) <input type="file" accept="image/*" multiple data-up="gallery"></label>':'<p class="note">현재 요금제의 갤러리 한도('+(L.gallery||0)+'장)를 모두 사용했습니다.</p>');
    h+='<h4>게시판(소식)</h4>'+(L.board?'<form data-post><input name="title" maxlength="120" placeholder="제목" required><textarea name="body" maxlength="5000" placeholder="내용"></textarea><button type="submit" class="primary">소식 올리기</button></form>'+(d.posts||[]).map(function(p){return '<div class="item"><b>'+hpEsc(p.title)+'</b> <span class="note">'+hpEsc(String(p.created_at||'').slice(0,10))+'</span> <button type="button" class="ghost" data-del-post="'+hpEsc(p.id)+'">삭제</button></div>';}).join(''):'<p class="note">'+PLAN_NOTE+'</p>');
    h+='<h4>일정표</h4>'+(L.schedule?'<form data-event><div class="row"><input name="event_date" type="date" required><input name="event_time" maxlength="40" placeholder="시간 (예: 오전 10시)"></div><input name="title" maxlength="120" placeholder="일정 이름" required><input name="place" maxlength="120" placeholder="장소"><button type="submit" class="primary">일정 추가</button></form>'+(d.events||[]).map(function(e){return '<div class="item"><b>'+hpEsc(e.event_date)+'</b> '+hpEsc(e.event_time||'')+' '+hpEsc(e.title)+(e.place?' · '+hpEsc(e.place):'')+' <button type="button" class="ghost" data-del-event="'+hpEsc(e.id)+'">삭제</button></div>';}).join(''):'<p class="note">'+PLAN_NOTE+'</p>');
    el.innerHTML=h+'<p class="status" role="status"></p>';el.dispatchEvent(new CustomEvent('homepage-manager-rendered',{bubbles:true}));}
  async function loadMgr(slug){var el=box.querySelector('[data-mgr="'+slug+'"]');if(!el)return;try{renderMgr(el,await hpRpc('homepage_site_manage',{p_slug:slug}));}catch(e){el.innerHTML='<p class="status error">'+hpEsc(e.message)+'</p>';}}
  function mgrOf(t){var el=t.closest('[data-mgr]');return el?{el:el,slug:el.getAttribute('data-mgr'),st:el.querySelector('.status')}:null;}
  function say(m,txt,ok){if(m&&m.st){m.st.className='status '+(ok?'ok':'error');m.st.textContent=txt;}}
  box.addEventListener('change',async function(e){var inp=e.target.closest('input[data-up]');if(!inp||!inp.files||!inp.files.length)return;var m=mgrOf(inp),kind=inp.getAttribute('data-up');inp.disabled=true;say(m,'사진을 올리는 중입니다.',true);
    try{for(var i=0;i<inp.files.length;i++){var name=m.slug+'/'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)+'.jpg';await storageCall('POST',name,await shrink(inp.files[i]));
        try{var r=await hpRpc('homepage_media_add',{p_slug:m.slug,p_kind:kind,p_path:name,p_caption:null});if(r.replaced_path)await storageCall('DELETE',r.replaced_path);}catch(err){await storageCall('DELETE',name);throw err;}}
      await loadMgr(m.slug);var nm=box.querySelector('[data-mgr="'+m.slug+'"]');if(nm)say({st:nm.querySelector('.status')},'저장했습니다.',true);}catch(err){say(m,err.message);inp.disabled=false;}});
  box.addEventListener('click',async function(e){var b=e.target.closest('[data-del-media],[data-del-post],[data-del-event]');if(!b)return;var m=mgrOf(b);if(!window.confirm('삭제할까요?'))return;b.disabled=true;
    try{if(b.hasAttribute('data-del-media')){var r=await hpRpc('homepage_media_delete',{p_id:b.getAttribute('data-del-media')});if(r.path)await storageCall('DELETE',r.path);}
      else if(b.hasAttribute('data-del-post'))await hpRpc('homepage_post_delete',{p_id:b.getAttribute('data-del-post')});
      else await hpRpc('homepage_event_delete',{p_id:b.getAttribute('data-del-event')});await loadMgr(m.slug);}catch(err){b.disabled=false;say(m,err.message);}});
  box.addEventListener('submit',async function(e){var f=e.target.closest('form[data-post],form[data-event]');if(!f)return;e.preventDefault();var m=mgrOf(f),btn=f.querySelector('button');btn.disabled=true;
    try{if(f.hasAttribute('data-post'))await hpRpc('homepage_post_save',{p_slug:m.slug,p_id:null,p_title:f.title.value,p_body:f.body.value});
      else await hpRpc('homepage_event_save',{p_slug:m.slug,p_id:null,p:{title:f.title.value,event_date:f.event_date.value,event_time:f.event_time.value,place:f.place.value}});await loadMgr(m.slug);}catch(err){btn.disabled=false;say(m,err.message);}});
  async function loadAdmin(){var w=document.getElementById('adminWaiting');try{var d=await hpRpc('homepage_subscription_admin_list',{p_limit:200});var rows=(d.requests||[]).filter(function(r){return r.site_slug&&!r.published;});w.innerHTML=rows.length?rows.map(hpAdminRow).join(''):'<p class="note">공개를 기다리는 홈페이지가 없습니다.</p>';}catch(e){w.innerHTML='<p class="status error">'+hpEsc(e.message)+'</p>';}}
  async function load(){box.innerHTML='<p class="note">불러오는 중입니다.</p>';
    try{var d=await hpRpc('homepage_my_requests',{});var h='<p class="note">로그인 계정: '+hpEsc(d.email)+'</p>';
      h+=(d.requests||[]).length?d.requests.map(card).join(''):'<p>이 계정으로 접수된 신청이 없습니다. 신청할 때 쓴 이메일 계정으로 로그인했는지 확인해 주세요.</p>';
      if(d.is_admin)h+='<section class="admin-box"><h3>관리자 · 공개 대기</h3><div id="adminWaiting"><p class="note">불러오는 중입니다.</p></div><p><a href="/homepage/admin">전체 신청 관리 →</a></p></section>';
      box.innerHTML=h;[].forEach.call(box.querySelectorAll('[data-mgr]'),function(el){loadMgr(el.getAttribute('data-mgr'));});if(d.is_admin){hpBindPublish(document.getElementById('adminWaiting'),loadAdmin);loadAdmin();}
    }catch(e){if(e.code==='login_required')box.innerHTML='<p>신청할 때 쓴 이메일 계정으로 로그인해 주세요.</p><a class="cta" href="'+hpLogin('https://ekodi.kr/homepage#mine')+'">로그인하고 내 홈페이지 관리</a>';else box.innerHTML='<p class="status error">불러오지 못했습니다: '+hpEsc(e.message)+'</p>';}}
  box.addEventListener('submit',async function(e){var f=e.target.closest('form[data-slug]');if(!f)return;e.preventDefault();var st=f.querySelector('.status'),b=f.querySelector('button');b.disabled=true;st.className='status';st.textContent='저장 중입니다.';
    try{await hpRpc('homepage_site_owner_update',{p_slug:f.getAttribute('data-slug'),p:{headline:f.headline.value,intro:f.intro.value,phone:f.phone.value,address:f.address.value,hours:f.hours.value,links:linesToLinks(f.links.value)}});st.className='status ok';st.textContent='저장했습니다. 공개 중인 홈페이지는 몇 분 안에 바뀝니다.';}
    catch(err){st.className='status error';st.textContent=err.message;}b.disabled=false;});
  ${homepageDesignOwnerClient()}
  function maybe(){if(!loaded&&!document.getElementById('minePanel').hidden){loaded=true;load();}}
  document.getElementById('ptab-mine').addEventListener('click',maybe);
  [].slice.call(document.querySelectorAll('[data-goto="minePanel"]')).forEach(function(a){a.addEventListener('click',function(){setTimeout(maybe,0);});});
  maybe();
})();</script>
</body>
</html>`;
}

// HOMEPAGE-SITE-MANAGE-001 (2026-12-28 소유자 지시): 최고관리자 /admin 의 '홈페이지 구독 신청' 메뉴를
// 홈페이지 사이트 마이페이지 「사이트관리」로 이관했다. 같은 화면이 ?embed=my 로 마이페이지 안에 열린다.
// 권한은 화면이 아니라 DB 함수(homepage_subscription_admin_list 등, is_platform_admin)가 다시 확인한다.
export const HOMEPAGE_ADMIN_FILTERS = Object.freeze(['sales', 'all', 'waiting', 'published', 'consult']);
export const HOMEPAGE_ADMIN_VIEWS = Object.freeze(['requests', 'churches', 'work']);
export function homepageAdminViewOptions(url) {
  const q = url?.searchParams;
  const filter = q?.get('f'), view = q?.get('view');
  return { embed: ['my', 'admin'].includes(q?.get('embed')), filter: HOMEPAGE_ADMIN_FILTERS.includes(filter) ? filter : 'all', view: HOMEPAGE_ADMIN_VIEWS.includes(view) ? view : 'requests' };
}
export function ekodiBizHomepageAdminHtml({ embed = false, filter = 'all', view = 'requests' } = {}) {
  const o = OPERATOR;
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>홈페이지 구독 관리 | 에코디비즈</title>
  <meta name="robots" content="noindex,nofollow">
  <style>
    :root{color-scheme:light;--bg:#f7f7f3;--card:#fff;--text:#17211c;--muted:#59635d;--line:#dfe4df;--accent:#1f6b4f;--soft:#eef5f0}
    *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;line-height:1.6}
    body{min-height:100vh;display:flex;flex-direction:column}main{flex:1;width:min(var(--biz-page),calc(100% - 2*var(--biz-gutter)));margin:0 auto}
    main{padding:22px 0 60px}h1{margin:.2rem 0}.note{color:var(--muted);font-size:.9rem}a{color:var(--accent)}
    .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0}.cards div{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:10px 14px}.cards b{display:block;font-size:24px}
    .filters{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.filters button{min-height:38px;padding:4px 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--text);font:inherit;font-weight:700;cursor:pointer}.filters button[aria-pressed=true]{background:var(--accent);color:#fff;border-color:var(--accent)}.ch-name{all:unset;cursor:pointer;color:var(--accent);text-decoration:underline;text-underline-offset:3px}.ch-name:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.ch-group{margin:18px 0 6px;font-size:1.05rem}.ch-group small{font-weight:400;color:var(--muted,#667)}
    .status.error{color:#b3261e;font-weight:700}.cta{display:inline-flex;min-height:44px;align-items:center;padding:8px 18px;border-radius:999px;background:var(--accent);color:#fff;font-weight:800;text-decoration:none}
    ${SHARED_ROW_CSS}
    .tab{display:inline-flex;align-items:center;min-height:38px;padding:4px 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--text);font-weight:700;text-decoration:none}.tab[aria-current=page]{background:var(--accent);color:#fff;border-color:var(--accent)}
    body.embed{background:transparent}body.embed main{width:100%;padding:4px 2px 24px}.church input{display:block;width:100%;margin-top:4px;font:inherit;padding:6px 8px}
    @media(max-width:640px){.cards{grid-template-columns:1fr 1fr}}${EKODIBIZ_CHROME_CSS}
  </style>
</head>
<body${embed ? ' class="embed"' : ''}>
${embed ? '' : ekodiBizHeaderHtml('homepage')}
<main data-ekodibiz-homepage-admin="${EKODIBIZ_HOMEPAGE_SERVICE_VERSION}" data-view="${view}">
  ${embed ? '' : `<h1>홈페이지 사이트관리</h1>
  <nav class="filters" aria-label="사이트관리 화면"><a class="tab" href="?view=requests" aria-current="${view === 'requests' ? 'page' : 'false'}">구독 신청</a><a class="tab" href="?view=churches" aria-current="${view === 'churches' ? 'page' : 'false'}">교회 사전 구축</a><a class="tab" href="?view=work" aria-current="${view === 'work' ? 'page' : 'false'}">제작 요청</a></nav>`}
  ${view === 'work'
    ? '<p class="note">고객이 자료등록 화면에서 제출한 맞춤 제작 자료와 운영관리 화면에서 보낸 수정 요청입니다. 처리 상태를 바꾸면 고객 운영관리 화면에 바로 보입니다.</p><div id="workRoot" aria-live="polite"><p class="note">불러오는 중입니다.</p></div>'
    : view === 'churches'
    ? '<p class="note">비공개로 미리 만든 교회 홈페이지의 미리보기 링크(7일)를 만들거나 취소합니다. 교회에 보낼 때만 링크를 만드세요.</p><div id="churchRoot" aria-live="polite"><p class="note">불러오는 중입니다.</p></div>'
    : '<p class="note">상담·바로 구독 신청 목록입니다. 바로 구독 신청은 주소가 자동으로 만들어져 비공개로 기다리며, 첫 결제를 확인한 뒤 [공개]를 누르면 열립니다. 일상적인 내용 수정은 <a href="/homepage#mine">내 홈페이지</a>에서 합니다.</p><div id="adminRoot" aria-live="polite"><p class="note">불러오는 중입니다.</p></div>'}
</main>
${embed ? '' : ekodiBizFooterHtml()}
<script>(function(){
  ${CLIENT_HELPERS}
  var root=document.getElementById('adminRoot'),rows=[],filter=${JSON.stringify(filter)};
  var CH_STATE={draft:'준비 중(비공개)',preview:'미리보기 링크 발급됨',approved:'교회 승인',published:'공개 중',existing_ekodi_site:'기존 에코디 사이트'};
  var churchRoot=document.getElementById('churchRoot'),churches=[],issued={};
  function when(v){var d=new Date(v);return isNaN(d)?'':d.toLocaleDateString('ko-KR');}
  var chTab='all';
  function chGroup(c){return (c.presbytery||'노회 미상')+' · '+(c.district||'시찰 미상');}
  function renderChurches(){if(!churches.length){churchRoot.innerHTML='<p class="note">등록된 사전 구축 교회가 없습니다.</p>';return;}
    var groups=[],count={};churches.forEach(function(c){var g=chGroup(c);if(!(g in count)){count[g]=0;groups.push(g);}count[g]++;});
    if(chTab!=='all'&&!(chTab in count))chTab='all';var pres=[];churches.forEach(function(c){var x=c.presbytery||'노회 미상';if(pres.indexOf(x)<0)pres.push(x);});
    var tabs='<div class="filters" role="tablist" aria-label="노회·시찰회" data-ch-tabs><button type="button" role="tab" data-ch-tab="all" aria-selected="'+(chTab==='all')+'" aria-pressed="'+(chTab==='all')+'">'+hpEsc(pres.length===1?pres[0]+' 전체':'전체')+' '+churches.length+'</button>'+
      groups.map(function(g){return '<button type="button" role="tab" data-ch-tab="'+hpEsc(g)+'" aria-selected="'+(chTab===g)+'" aria-pressed="'+(chTab===g)+'">'+hpEsc(pres.length===1?g.replace(/^.* · /,''):g)+' '+count[g]+'</button>';}).join('')+'</div>';
    var shown=churches.filter(function(c){return chTab==='all'||chGroup(c)===chTab;}),last='';
    churchRoot.innerHTML=tabs+'<p class="note">교회 이름을 누르면 관리자 확인용 미리보기(30분)가 새 창으로 열립니다.</p>'+shown.map(function(c){var own=c.site_state==='existing_ekodi_site',link=issued[String(c.id)],g=chGroup(c),hd=g!==last?'<h3 class="ch-group" data-ch-group>'+hpEsc(g)+' <small>'+count[g]+'곳</small></h3>':'';last=g;
      var title=own?(c.existing_homepage?'<a href="'+hpEsc(c.existing_homepage)+'" target="_blank" rel="noopener"><strong>'+hpEsc(c.name)+'</strong></a>':'<strong>'+hpEsc(c.name)+'</strong>'):'<button type="button" class="ch-name" data-ch-view="'+hpEsc(c.id)+'" aria-label="'+hpEsc(c.name)+' 미리보기 열기"><strong>'+hpEsc(c.name)+'</strong></button>';
      return hd+'<article class="hp-row church"><div>'+title+'<p class="note">'+hpEsc(c.presbytery||'')+' · '+hpEsc(c.district||'')+' · '+hpEsc(CH_STATE[c.site_state]||c.site_state)+' · '+(c.address_known?'주소 확인됨':'주소 확인필요')+' · '+(c.pastor_known?'담임목사 확인됨':'담임목사 확인필요')+'</p>'+
        ((c.address||c.pastor_name)?'<p class="note" data-ch-facts>'+(c.address?'주소: '+hpEsc(c.address):'')+(c.address&&c.pastor_name?' · ':'')+(c.pastor_name?'담임: '+hpEsc(c.pastor_name)+' 목사':'')+(c.facts_source?' <small>(출처: '+hpEsc(c.facts_source)+')</small>':'')+'</p>':'')+
        (own?'':'<details class="ch-edit"><summary>주소·담임목사 '+((c.address||c.pastor_name)?'고치기':'입력')+'</summary><form data-ch-edit="'+hpEsc(c.id)+'"><label class="note">주소<input name="address" maxlength="200" value="'+hpEsc(c.address||'')+'" placeholder="전남 무안군 …"></label><label class="note">담임목사 이름<input name="pastor" maxlength="40" value="'+hpEsc(c.pastor_name||'')+'" placeholder="홍길동"></label><label class="note">확인 출처(필수)<input name="source" maxlength="200" value="'+hpEsc(c.facts_source||'제135회 정기회 회원명부')+'"></label><button type="submit" class="primary">저장</button></form></details>')+
        (link?'<label class="note">미리보기 링크 ('+hpEsc(link.until)+'까지)<input readonly value="'+hpEsc(link.url)+'" data-ch-link aria-label="'+hpEsc(c.name)+' 미리보기 링크"></label>':'')+'</div><div class="hp-side">'+
        (own?(c.existing_homepage?'<a href="'+hpEsc(c.existing_homepage)+'" target="_blank" rel="noopener">기존 홈페이지</a>':''):'<button type="button" class="primary" data-ch-issue="'+hpEsc(c.id)+'">미리보기 링크 만들기</button><button type="button" class="ghost" data-ch-revoke="'+hpEsc(c.id)+'">링크 모두 취소</button>')+'</div></article>';}).join('');}
  async function loadChurches(){try{var d=await hpRpc('church_service_registry_list',{});churches=Array.isArray(d.churches)?d.churches:[];renderChurches();}
    catch(e){churchRoot.innerHTML=e.code==='login_required'?'<p>관리자 계정으로 로그인해 주세요.</p><a class="cta" href="'+hpLogin(location.href)+'" target="_top">로그인</a>':'<p class="status error">교회 목록을 불러오지 못했습니다: '+hpEsc(e.message)+'</p>';}}
  var workRoot=document.getElementById('workRoot');
  if(workRoot){var WST={received:'접수',in_progress:'처리 중',done:'완료',declined:'반려'};
    function renderWork(d){var ms=d.materials||[],cs=d.changes||[],open=cs.filter(function(c){return c.status==='received'||c.status==='in_progress';}).length,fresh=ms.filter(function(m){return m.submitted_at&&(!m.reviewed_at||m.reviewed_at<m.updated_at);}).length;
      workRoot.innerHTML='<div class="cards"><div>처리할 수정 요청<b>'+open+'</b></div><div>확인할 제출 자료<b>'+fresh+'</b></div><div>자료 등록 사이트<b>'+ms.length+'</b></div><div>전체 수정 요청<b>'+cs.length+'</b></div></div>'+
        '<h2>수정 요청</h2>'+(cs.length?cs.map(function(c){return '<article class="hp-row" data-work-change="'+hpEsc(c.id)+'"><div><strong>'+hpEsc(c.title)+'</strong><p class="note">'+hpEsc(c.display_name)+' · '+hpEsc(c.plan)+' · '+hpEsc(when(c.created_at))+' · <a href="https://ekodi.kr/'+hpEsc(c.slug)+'" target="_blank" rel="noopener">사이트</a> · <a href="/homepage/my/'+hpEsc(c.slug)+'/manage">운영관리</a></p>'+(c.body?'<p>'+hpEsc(c.body)+'</p>':'')+'</div><div class="hp-side"><label class="note">상태 <select data-work-status="'+hpEsc(c.id)+'">'+Object.keys(WST).map(function(k){return '<option value="'+k+'"'+(k===c.status?' selected':'')+'>'+WST[k]+'</option>';}).join('')+'</select></label></div></article>';}).join(''):'<p class="note">받은 수정 요청이 없습니다.</p>')+
        '<h2>제출 자료</h2>'+(ms.length?ms.map(function(m){var isNew=m.submitted_at&&(!m.reviewed_at||m.reviewed_at<m.updated_at);return '<article class="hp-row"><div><strong>'+hpEsc(m.display_name)+'</strong> '+(m.submitted_at?(isNew?'<span class="badge">새 제출</span>':'<span class="note">확인함</span>'):'<span class="note">임시 저장</span>')+'<p class="note">'+hpEsc(m.plan)+' · 최근 수정 '+hpEsc(when(m.updated_at))+' · 로고 '+(m.has_logo?'있음':'없음')+' · 메뉴 '+Number(m.menus||0)+'개 · 원고 '+Number(m.copy_chars||0)+'자 · AI 반영 '+(m.ai_applied_at?hpEsc(when(m.ai_applied_at)):'아직')+'</p>'+(m.notes?'<p>요청: '+hpEsc(m.notes)+'</p>':'')+'</div><div class="hp-side"><a href="/homepage/my/'+hpEsc(m.slug)+'/materials">자료 보기</a>'+(isNew?'<button type="button" class="ghost" data-work-reviewed="'+hpEsc(m.slug)+'">확인 완료</button>':'')+'</div></article>';}).join(''):'<p class="note">등록된 자료가 없습니다.</p>');}
    async function loadWork(){try{renderWork(await hpRpc('homepage_admin_work_queue',{p_limit:200}));}
      catch(e){workRoot.innerHTML=e.code==='login_required'?'<p>관리자 계정으로 로그인해 주세요.</p><a class="cta" href="'+hpLogin(location.href)+'" target="_top">로그인</a>':(e.code==='forbidden'?'<p class="status error">플랫폼 관리자 계정이 아닙니다.</p>':'<p class="status error">불러오지 못했습니다: '+hpEsc(e.message)+'</p>');}}
    workRoot.addEventListener('change',async function(e){var sel=e.target.closest('[data-work-status]');if(!sel)return;sel.disabled=true;try{await hpRpc('homepage_change_request_set_status',{p_id:sel.getAttribute('data-work-status'),p_status:sel.value});await loadWork();}catch(er){sel.disabled=false;window.alert('바꾸지 못했습니다: '+er.message);}});
    workRoot.addEventListener('click',async function(e){var b=e.target.closest('[data-work-reviewed]');if(!b)return;b.disabled=true;try{await hpRpc('homepage_materials_mark_reviewed',{p_slug:b.getAttribute('data-work-reviewed')});await loadWork();}catch(er){b.disabled=false;window.alert('처리하지 못했습니다: '+er.message);}});
    loadWork();return;}
  if(churchRoot)churchRoot.addEventListener('submit',async function(e){var f=e.target.closest('form[data-ch-edit]');if(!f)return;e.preventDefault();var btn=f.querySelector('button');btn.disabled=true;
      try{await hpRpc('church_service_registry_update',{p_id:Number(f.getAttribute('data-ch-edit')),p_address:f.address.value,p_pastor:f.pastor.value,p_source:f.source.value});await loadChurches();}
      catch(er){btn.disabled=false;window.alert(er.message==='source_required'||/출처/.test(er.message)?'확인 출처를 적어 주세요.':'저장하지 못했습니다: '+er.message);}});
  if(churchRoot){churchRoot.addEventListener('click',async function(e){var f=e.target.closest('[data-ch-link]');if(f){f.select();return;}
    var t=e.target.closest('[data-ch-tab]');if(t){chTab=t.getAttribute('data-ch-tab');renderChurches();return;}
    var v=e.target.closest('[data-ch-view]');if(v){var win=window.open('about:blank','_blank');v.disabled=true;
      try{var dv=await hpRpc('church_service_admin_view',{p_registry_id:Number(v.getAttribute('data-ch-view'))});if(win&&!win.closed){win.opener=null;win.location.replace(dv.url);}else location.href=dv.url;}
      catch(er){if(win)win.close();window.alert('미리보기를 열지 못했습니다: '+er.message);}finally{v.disabled=false;}return;}
    var b=e.target.closest('[data-ch-issue],[data-ch-revoke]');if(!b)return;var id=b.getAttribute('data-ch-issue')||b.getAttribute('data-ch-revoke'),revoke=b.hasAttribute('data-ch-revoke');
    var name=(churches.find(function(c){return String(c.id)===String(id);})||{}).name||'';if(revoke&&!window.confirm(name+'의 미리보기 링크를 모두 취소할까요?'))return;b.disabled=true;
    try{if(revoke){await hpRpc('church_service_revoke_previews',{p_registry_id:Number(id)});delete issued[String(id)];}else{var d=await hpRpc('church_service_issue_preview',{p_registry_id:Number(id),p_days:7,p_note:null});issued[String(id)]={url:d.url,until:when(d.expires_at)};}await loadChurches();}
    catch(er){b.disabled=false;window.alert('처리하지 못했습니다: '+er.message);}});loadChurches();return;}
  function render(){var w=rows.filter(function(r){return r.site_slug&&!r.published;}).length,p=rows.filter(function(r){return r.published;}).length,c=rows.filter(function(r){return r.mode==='consult';}).length;
    rows.sort(function(a,b){var x=hpSales(a),y=hpSales(b);return Number(y.needsResponse)-Number(x.needsResponse)||(Date.parse(x.dueAt)||Infinity)-(Date.parse(y.dueAt)||Infinity);});
    var shown=rows.filter(function(r){return (filter==='sales'&&hpSales(r).needsResponse)||filter==='all'||(filter==='waiting'&&r.site_slug&&!r.published)||(filter==='published'&&r.published)||(filter==='consult'&&r.mode==='consult');});
    root.innerHTML='<div class="cards"><div>전체<b>'+rows.length+'</b></div><div>공개 대기<b>'+w+'</b></div><div>공개 중<b>'+p+'</b></div><div>상담<b>'+c+'</b></div></div>'+
      '<div class="filters" role="group" aria-label="상태">'+[['sales','영업 대기'],['all','전체'],['waiting','공개 대기'],['published','공개 중'],['consult','상담']].map(function(f){return '<button type="button" data-f="'+f[0]+'" aria-pressed="'+(filter===f[0])+'">'+f[1]+'</button>';}).join('')+'</div>'+
      '<div id="adminList">'+(shown.length?shown.map(hpAdminRow).join(''):'<p class="note">해당하는 신청이 없습니다.</p>')+'</div>';}
  async function load(){try{var d=await hpRpc('homepage_subscription_admin_list',{p_limit:200});rows=d.requests||[];render();}
    catch(e){if(e.code==='login_required')root.innerHTML='<p>관리자 계정으로 로그인해 주세요.</p><a class="cta" href="'+hpLogin(location.href)+'" target="_top">로그인</a>';
      else if(e.code==='forbidden')root.innerHTML='<p class="status error">플랫폼 관리자 계정이 아닙니다.</p><p><a href="/homepage#mine">내 홈페이지로 이동</a></p>';
      else root.innerHTML='<p class="status error">불러오지 못했습니다: '+hpEsc(e.message)+'</p>';}}
  root.addEventListener('click',function(e){var b=e.target.closest('[data-f]');if(!b)return;filter=b.getAttribute('data-f');render();});
  hpBindPublish(root,load);hpBindSales(root);
  load();
})();</script>
</body>
</html>`;
}

export function ekodiBizHomepageAdminResponse({ head = false, embed = false, filter = 'all', view = 'requests' } = {}) {
  return new Response(head ? null : ekodiBizHomepageAdminHtml({ embed, filter, view }), {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'x-robots-tag': 'noindex, nofollow',
      'content-security-policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; img-src 'self' data:; form-action 'self'; frame-ancestors ${embed ? "'self'" : "'none'"}; base-uri 'self'`,
      'x-ekodi-route': 'ekodibiz-homepage-admin',
    },
  });
}

export function ekodiBizHomepageServiceResponse({ head = false } = {}) {
  return new Response(head ? null : ekodiBizHomepageServiceHtml(), {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=300, s-maxage=600',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; img-src 'self' data: https:; form-action 'self'; frame-ancestors 'none'; base-uri 'self'",
      'x-ekodi-route': 'ekodibiz-homepage-service',
    },
  });
}


