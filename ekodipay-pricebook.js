// EKODIPAY-PRICEBOOK-001 — 에코디 전 사이트 판매 상품·가격표 (2026-12-13, 이슈 #12046 12단계).
// 최고관리자 지시(2026-12-13): "에코디AI 뿐만 아니라 다른 사이트에서도 모두 유형, 무형, 구독 상품 추천해서 가격책정 알아서 해."
// 원칙
//  • 에코디 헌법의 "기본 무료 + 저비용 고급서비스 구독": 시장 비교가보다 낮게, 월 9,900원을 기본 단위로.
//  • 모든 가격은 부가세 포함(원). 구독관리에서 같은 코드로 저장하면 그 값이 우선한다(DB가 이 표를 덮어씀).
//  • 지금 실제로 제공하는 서비스만 "판매(active)", 아직 기능이 없는 서비스는 "준비 중"으로 가격만 공개한다(토스 심사 정직성).
//  • 실결제는 유형별 상점 승인(EKODIPAY-CATEGORY-001) 후에만 열린다. 이 표는 가격 기준일 뿐 결제를 열지 않는다.
// 시장 비교(2026년 기준, 조사일 2026-12-13): 웹빌더 월 1~3만원대·관리형 홈페이지 월 3~5만원, 아임웹 교회 템플릿 제작 30만~77만원,
// ChatGPT Plus 월 20달러, 한컴독스 개인 연구독 월 약 4,084원, SNS 자동화 구축 55만~110만원(일회).

// v2026-12-28: 홈페이지 기본·비즈니스 월 수정 횟수를 요금 정본(HOMEPAGE_MAINTENANCE: S1 1회·S2 3회)과 통일 (최고관리자 결정, 안 A).
export const PRICEBOOK_VERSION = 'v2026-12-28';

/** 구독(자동결제) 요금제: 구독관리 요금제(ekodipay_plans)와 같은 모양. id 가 같으면 DB 값이 우선. */
export const PRICEBOOK_PLANS = Object.freeze([
  { id: 'homepage-basic', site: 'homepage', name: '홈페이지 기본', amount: 9900, interval: 'month', trialDays: 0, active: true,
    features: ['반응형 홈페이지 1개(ekodi.kr 주소)', '게시판·갤러리·지도·문의', '문구·사진 수정 요청 월 1회'], basis: '웹빌더 월 1~3만원대보다 낮게' },
  { id: 'homepage-business', site: 'homepage', name: '홈페이지 비즈니스', amount: 19900, interval: 'month', trialDays: 0, active: true,
    features: ['기본 전체', '연결 도메인', '검색·AI 노출 최적화', '수정 요청 월 3회'], basis: '관리형 월 3~5만원의 절반 수준' },
  { id: 'homepage-basic-year', site: 'homepage', name: '홈페이지 기본(연간)', amount: 99000, interval: 'year', trialDays: 0, active: true,
    features: ['기본과 같음', '연간 결제 시 2개월 할인'], basis: '월 9,900원 × 10개월' },
  { id: 'church-small', site: 'church', name: '작은교회 홈페이지', amount: 9900, interval: 'month', trialDays: 0, active: true,
    features: ['교회 홈페이지 1개', '예배·설교·주보·교회소식', '담당자 권한 나눔'], basis: '교회 템플릿 제작 30만원+웹빌더 월 요금 대비' },
  { id: 'church-plus', site: 'church', name: '교회 플러스', amount: 19900, interval: 'month', trialDays: 0, active: true,
    features: ['작은교회 전체', '방송·자동게시·다국어 안내', '교적·문서함'], basis: '제작비 없이 월 구독' },
  { id: 'ai-plus', site: 'ai', name: '에코디AI 플러스', amount: 9900, interval: 'month', trialDays: 0, active: true,
    features: ['무료 대화 전체', '유료 고급 모델(GPT·Claude) 대화', '하루 이용 한도 안에서'], basis: 'ChatGPT Plus 월 20달러의 약 1/3' },
  { id: 'office-personal', site: 'office', name: '에코디오피스 개인', amount: 3900, interval: 'month', trialDays: 0, active: false,
    features: ['준비 중: 문서·결재 통합', 'AI 문서 초안'], basis: '한컴독스 개인 연구독 월 약 4,084원보다 낮게' },
  { id: 'marketing-store', site: 'marketing', name: '마케팅AI 매장', amount: 29000, interval: 'month', trialDays: 0, active: false,
    features: ['준비 중: SNS 자동 게시·문구 생성', '승인 후 게시'], basis: 'SNS 자동화 구축 55만원(일회) 대비 월 구독' },
  { id: 'edu-member', site: 'edu', name: '에코디교육 멤버십', amount: 9900, interval: 'month', trialDays: 0, active: false,
    features: ['준비 중: AI 활용 강의 전체 수강', '월 1회 질의응답'], basis: '기본 단위 9,900원' },
  { id: 'biz-partner', site: 'biz', name: '에코디비즈 파트너', amount: 19900, interval: 'month', trialDays: 0, active: false,
    features: ['준비 중: 상권 마케팅 리포트', '견적·문서 자동화'], basis: '기본 단위의 2배' },
  { id: 'studio-care', site: 'studio', name: '스튜디오 유지관리', amount: 29000, interval: 'month', trialDays: 0, active: false,
    features: ['준비 중: 맞춤 기능 유지보수 월 3건'], basis: '맞춤 개발 유지보수 시장가보다 낮게' },
]);

/** 1회 결제 상품(유형·무형). price null = 견적형(가격표에 '견적' 표시, 결제링크로 개별 청구). */
export const PRICEBOOK_ONE_TIME = Object.freeze([
  { site: 'mall', category: 'physical', name: '에코디몰 실물상품', price: null, unit: '상품별', active: true, note: '상품마다 판매가 표시(도매가 기준)', url: '/ekodimall/' },
  { site: 'print', category: 'physical', name: '에코디인쇄 명함·현수막·전단 등', price: null, unit: '자동 견적', active: true, note: '주문 전 자동 견적 확인, 확정 후 결제', url: '/print/' },
  { site: 'books', category: 'digital', name: '에코디서점 전자책', price: null, unit: '도서별', active: true, note: '도서마다 정가 표시, 오디오북 무료 제공', url: '/books/' },
  { site: 'homepage', category: 'digital', name: '홈페이지 템플릿 세팅', price: 99000, unit: '1회', active: true, note: '자료를 주시면 템플릿에 넣어 개설', url: '/homepage/' },
  { site: 'homepage', category: 'digital', name: '홈페이지 맞춤 디자인', price: 290000, unit: '1회', active: true, note: '메인·서브 10쪽 이내, 수정 3회', url: '/homepage/' },
  { site: 'church', category: 'digital', name: '교회 홈페이지 맞춤 디자인', price: 190000, unit: '1회', active: true, note: '작은교회 우대가', url: '/homepage/' },
  { site: 'studio', category: 'digital', name: '로고·배너 디자인', price: 39000, unit: '1건', active: true, note: '시안 2개, 수정 2회', url: '/gongbang/' },
  { site: 'studio', category: 'digital', name: '맞춤 기능 개발', price: null, unit: '견적', active: true, note: '범위 확인 후 견적', url: '/gongbang/' },
  { site: 'edu', category: 'digital', name: 'AI 활용 1:1 코칭', price: 49000, unit: '1회 60분', active: true, note: '온라인 진행', url: '/edu/' },
  { site: 'marketing', category: 'digital', name: '매장 SNS 세팅', price: 99000, unit: '1회', active: true, note: '채널 3개 연결·첫 게시 10건', url: '/ekodibiz/' },
]);

export const SALE_LABEL = Object.freeze({ true: '판매', false: '준비 중' });
