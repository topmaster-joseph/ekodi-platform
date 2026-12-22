import './platform-maturity-admin.js';
import './domain-control-admin.js';
import './homepage-subscriptions-admin.js';
import './participation-admin.js';
import './admin-access-matrix.js';
import './admin-menu-templates.js';
import './admin-governance-policy.js';
import './admin-service-handoffs.js';
import './admin-context-shell-recovery.js';
import './admin-site-function-hub.js';
import './admin-menu-search.js';

// ADMIN-IA-V3 + ADMIN-LAYOUT-3L-001: platform-only super admin.
// 1차 group and 2차 menu are on the left; the active menu's 3차 detail routes are a
// button strip at the top of the workspace; settings render below it. Every detail
// route is an existing section id, so content wiring and deep links stay intact.
export const ADMIN_LAYOUT_MODEL = 'left-flat-menu-top-detail-v3';
export const ADMIN_MENU_GROUPS = Object.freeze([
// ADMIN-SITE-FUNCTION-HUB-001 (2026-12-21 소유자 지시): 플랫폼 전체 메뉴를 분류별로 먼저 모두 두고,
// 그 아래에 「사이트별 기능」(기능 → 사이트 선택 → 그 사이트 사이트관리의 같은 화면)을 둔다.
  { id: 'home', icon: '⌂', defaultSection: 'platform-overview', labels: { ko: '홈', en: 'Home' } },
  { id: 'ai', icon: 'AI', defaultSection: 'aiops', labels: { ko: 'AI 운영', en: 'AI Operations' } },
  { id: 'services', icon: '◇', defaultSection: 'engine-all', labels: { ko: '서비스·엔진', en: 'Services & Engines' } },
  { id: 'finance', icon: '₩', defaultSection: 'finance', labels: { ko: '재무', en: 'Finance' } },
  { id: 'ops', icon: '◎', defaultSection: 'deployments', labels: { ko: '운영·안정성', en: 'Operations & Reliability' } },
  { id: 'settings', icon: '⚙', defaultSection: 'public-site-controls', labels: { ko: '설정·연동', en: 'Settings & Integrations' } },
  { id: 'accounts', icon: '§', defaultSection: 'users-access', labels: { ko: '계정·보안', en: 'Accounts & Security' } },
  { id: 'sites', icon: '▦', defaultSection: 'sites-all', labels: { ko: '사이트별 기능', en: 'Site Functions' } },
]);

export const ADMIN_MENUS = Object.freeze([
  { id: 'governance-policy', group: 'home', labels: { ko: '헌법·운영정책', en: 'Constitution & Policies' }, sections: ['governance-policy'] },
  { id: 'dashboard', group: 'home', labels: { ko: '플랫폼 현황', en: 'Platform Overview' }, sections: ['platform-overview'] },
  { id: 'control', group: 'ai', labels: { ko: 'AI 운영센터', en: 'AI Operations Center' }, sections: ['aiops'] },
  // 검색노출·홍보 현황 (owner request 2026-11-03): one menu, four top tabs.
  { id: 'growth-intelligence', group: 'ai', labels: { ko: '검색노출·홍보 현황', en: 'Search & Promotion Status' }, sections: ['search-visibility', 'promotion-autopost', 'promotion-channels', 'growth-os'] },
  { id: 'automation-policy', group: 'ai', labels: { ko: 'AI 정책·사용 등급', en: 'AI Policies & Usage Tiers' }, sections: ['ai-settings', 'ai-membership'] },
  { id: 'engines', group: 'services', ownTabs: true, labels: { ko: '공통모듈 AI', en: 'Common Module AI' }, sections: ['engine-all', 'engine-core', 'engine-common', 'engine-operations', 'engine-professional', 'engine-ai', 'engine-integration', 'engine-preview'] },
  { id: 'platform-content', group: 'services', labels: { ko: '플랫폼 콘텐츠 서비스', en: 'Platform Content Services' }, sections: ['books', 'common-scripture', 'devotional', 'social', 'work'] },
  { id: 'activity-points', group: 'services', labels: { ko: '활동포인트 운영', en: 'Activity Points' }, sections: ['points'] },
  { id: 'homepage-subscriptions', group: 'services', labels: { ko: '홈페이지 구독 신청', en: 'Homepage Subscriptions' }, sections: ['homepage-subscriptions'] },
  // EKODI-PARTICIPATION-001: 사이트 선택 상자로 사이트별 QR 출석 접수 현황 파악·관리.
  { id: 'participation', group: 'services', labels: { ko: '참여관리', en: 'Participation' }, sections: ['participation'] },
  { id: 'revenue', group: 'finance', labels: { ko: '결제·정산', en: 'Payments & Settlement' }, sections: ['finance', 'paylink'] },
  { id: 'usage', group: 'finance', labels: { ko: '사용량·비용', en: 'Usage & Cost' }, sections: ['api-cost'] },
  { id: 'infrastructure-costs', group: 'finance', labels: { ko: '비용·인프라 관리', en: 'Infrastructure & Billing' }, sections: ['infra-costs'] },
  { id: 'health', group: 'ops', labels: { ko: '운영상태', en: 'Operational Health' }, sections: ['site-health'] },
  { id: 'domain-watch', group: 'ops', labels: { ko: '도메인', en: 'Domains' }, sections: ['domain-control'] },
  { id: 'releases', group: 'ops', labels: { ko: '배포·장애', en: 'Releases & Incidents' }, sections: ['deployments'] },
  { id: 'system', group: 'ops', labels: { ko: '시스템 구조', en: 'System Structure' }, sections: ['architecture', 'maturity'] },
  { id: 'infra', group: 'ops', labels: { ko: '실행 인프라', en: 'Execution Infrastructure' }, sections: ['devices', 'pos-agent'] },
  { id: 'design', group: 'settings', labels: { ko: '디자인·언어', en: 'Design & Language' }, sections: ['public-site-controls', 'language-status'] },
  { id: 'integrations', group: 'settings', labels: { ko: '연동·저장소', en: 'Integrations & Storage' }, sections: ['ai-module-spec', 'storage'] },
  { id: 'identity', group: 'accounts', labels: { ko: '계정·권한', en: 'Accounts & Access' }, sections: ['users-access', 'access-matrix', 'admins'] },
  { id: 'security', group: 'accounts', labels: { ko: '보안·감사', en: 'Security & Audit' }, sections: ['security', 'audit-records'] },
  { id: 'social-accounts', group: 'accounts', labels: { ko: '외부 채널 계정', en: 'External Channel Accounts' }, sections: ['social-accounts'] },
  // ADMIN-SITE-FUNCTION-HUB-001: 사이트별 기능 2차 = 기능 분류. 누르면 사이트 선택 상자로 사이트를 고르고,
  // 그 사이트 마이페이지 「사이트관리」의 같은 메뉴·화면이 아래에 열린다(admin-site-function-hub.js).
  // 예전 사이트 분류 메뉴(핵심·접근, 교회·공동체 …)는 왼쪽에서 빼고 주소(/admin/sites/sites-*)로만 남긴다(internal).
  { id: 'site-fn-all', group: 'sites', labels: { ko: '사이트별 전체', en: 'All Functions by Site' }, sections: ['site-fn-all'] },
  { id: 'site-fn-settings', group: 'sites', labels: { ko: '설정·운영', en: 'Settings & Operations' }, sections: ['site-fn-settings'] },
  { id: 'site-fn-members', group: 'sites', labels: { ko: '회원·권한', en: 'Members & Access' }, sections: ['site-fn-members'] },
  { id: 'site-fn-events', group: 'sites', labels: { ko: '행사·참여', en: 'Events & Participation' }, sections: ['site-fn-events'] },
  { id: 'site-fn-channels', group: 'sites', labels: { ko: '채널·소식', en: 'Channels & News' }, sections: ['site-fn-channels'] },
  { id: 'site-fn-ai', group: 'sites', labels: { ko: 'AI 기능', en: 'AI Functions' }, sections: ['site-fn-ai'] },
  { id: 'site-fn-finance', group: 'sites', labels: { ko: '재무·문서', en: 'Finance & Documents' }, sections: ['site-fn-finance'] },
  { id: 'site-fn-commerce', group: 'sites', labels: { ko: '매장·몰', en: 'Stores & Mall' }, sections: ['site-fn-commerce'] },
  { id: 'site-fn-etc', group: 'sites', labels: { ko: '기타 전용', en: 'Other Site Functions' }, sections: ['site-fn-etc'] },
  { id: 'site-fn-compare', group: 'sites', labels: { ko: '기능 비교표', en: 'Function Matrix' }, sections: ['site-fn-compare'] },
  { id: 'site-class-all', group: 'sites', siteClass: true, labels: { ko: '전체 사이트 목록', en: 'All Sites' }, sections: ['sites-all'] },
  { id: 'menu-templates', group: 'sites', labels: { ko: '관리자 메뉴 템플릿', en: 'Admin Menu Templates' }, sections: ['menu-templates'] },
]);

export const ADMIN_MENU_REGISTRY = Object.freeze([
  { id: 'governance-policy', group: 'home', icon: '§', labels: { ko: '헌법·운영정책', en: 'Constitution & Policies' }, superAdminOnly: true },
  { id: 'platform-overview', group: 'home', icon: '◉', delegateSection: 'health', labels: { ko: '플랫폼 전체현황', en: 'Platform Overview' } },
  { id: 'command-home', group: 'home', icon: '⌘', labels: { ko: '에코디와 대화하기', en: 'Talk with EKODI' }, internal: true },

  { id: 'engine-all', group: 'services', icon: '▦', delegateSection: 'common-services', engineCategory: 'all', labels: { ko: '기능별 공통모듈 AI', en: 'Common Module AI by Function' } },
  { id: 'engine-core', group: 'services', icon: '◆', delegateSection: 'common-services', engineCategory: 'core', labels: { ko: '핵심 엔진', en: 'Core Engines' } },
  { id: 'engine-common', group: 'services', icon: '◇', delegateSection: 'common-services', engineCategory: 'common', labels: { ko: '공통 엔진', en: 'Common Engines' } },
  { id: 'engine-operations', group: 'services', icon: '⚙', delegateSection: 'common-services', engineCategory: 'operations', labels: { ko: '운영 엔진', en: 'Operations Engines' } },
  { id: 'engine-professional', group: 'services', icon: 'P', delegateSection: 'common-services', engineCategory: 'professional', labels: { ko: '전문 엔진', en: 'Professional Engines' } },
  { id: 'engine-ai', group: 'services', icon: 'AI', delegateSection: 'common-services', engineCategory: 'ai', labels: { ko: 'AI 엔진', en: 'AI Engines' } },
  { id: 'engine-integration', group: 'services', icon: '↔', delegateSection: 'common-services', engineCategory: 'integration', labels: { ko: '연동 엔진', en: 'Integration Engines' } },
  { id: 'engine-preview', group: 'services', icon: '…', delegateSection: 'common-services', engineCategory: 'preview', labels: { ko: '체험·준비 중', en: 'Preview & Preparing' } },
  { id: 'service-modules', group: 'services', icon: '✓', delegateSection: 'common-services', engineCategory: 'service-modules', labels: { ko: '공통·전문 모듈 점검', en: 'Common & Professional Modules' }, internal: true },

  { id: 'site-fn-all', group: 'sites', icon: '▦', labels: { ko: '사이트별 전체 기능', en: 'All Functions by Site' }, superAdminOnly: true },
  { id: 'site-fn-settings', group: 'sites', icon: '⚙', labels: { ko: '사이트 설정·운영', en: 'Site Settings & Operations' }, superAdminOnly: true },
  { id: 'site-fn-members', group: 'sites', icon: 'U', labels: { ko: '회원·명부·권한', en: 'Members, Rosters & Access' }, superAdminOnly: true },
  { id: 'site-fn-events', group: 'sites', icon: '✓', labels: { ko: '행사·참여·사역', en: 'Events, Participation & Ministry' }, superAdminOnly: true },
  { id: 'site-fn-channels', group: 'sites', icon: '↗', labels: { ko: '채널·소식·홍보', en: 'Channels, News & Promotion' }, superAdminOnly: true },
  { id: 'site-fn-ai', group: 'sites', icon: 'AI', labels: { ko: 'AI 기능 (사이트 맞춤설정)', en: 'AI Functions (Site Settings)' }, superAdminOnly: true },
  { id: 'site-fn-finance', group: 'sites', icon: '₩', labels: { ko: '재무·회계·문서', en: 'Finance, Accounting & Documents' }, superAdminOnly: true },
  { id: 'site-fn-commerce', group: 'sites', icon: 'B', labels: { ko: '매장·몰·주문', en: 'Stores, Mall & Orders' }, superAdminOnly: true },
  { id: 'site-fn-etc', group: 'sites', icon: '…', labels: { ko: '기타 사이트 전용 기능', en: 'Other Site Functions' }, superAdminOnly: true },
  { id: 'site-fn-compare', group: 'sites', icon: '▤', labels: { ko: '사이트×기능 비교표', en: 'Site × Function Matrix' }, superAdminOnly: true },
  { id: 'sites-all', group: 'sites', icon: '▦', delegateSection: 'campus', siteGroup: 'all', labels: { ko: '전체 사이트', en: 'All Sites' } },
  { id: 'sites-core', group: 'sites', icon: '◆', delegateSection: 'campus', siteGroup: 'core', labels: { ko: '핵심·접근', en: 'Core & Access Sites' }, internal: true },
  { id: 'sites-business', group: 'sites', icon: 'B', delegateSection: 'campus', siteGroup: 'business', labels: { ko: '사업·상거래', en: 'Business & Commerce' }, internal: true },
  { id: 'sites-community', group: 'sites', icon: '◌', delegateSection: 'campus', siteGroup: 'community', labels: { ko: '교회·공동체', en: 'Church & Community' }, internal: true },
  { id: 'sites-clients', group: 'sites', icon: 'C', delegateSection: 'campus', siteGroup: 'clients', labels: { ko: '고객·협력', en: 'Clients & Brands' }, internal: true },
  { id: 'sites-knowledge', group: 'sites', icon: 'K', delegateSection: 'campus', siteGroup: 'knowledge', labels: { ko: '지식·콘텐츠', en: 'Knowledge & Content' }, internal: true },
  { id: 'sites-communication', group: 'sites', icon: '✉', delegateSection: 'campus', siteGroup: 'communication', labels: { ko: '소통·클라우드', en: 'Communication & Cloud' }, internal: true },
  { id: 'sites-worklife', group: 'sites', icon: 'W', delegateSection: 'campus', siteGroup: 'worklife', labels: { ko: '업무·생활', en: 'Work & Life' }, internal: true },
  { id: 'sites-other', group: 'sites', icon: '…', delegateSection: 'campus', siteGroup: 'other', labels: { ko: '기타', en: 'Other' }, internal: true },
  { id: 'menu-templates', group: 'sites', icon: '☰', labels: { ko: '관리자 메뉴 템플릿', en: 'Admin Menu Templates' }, superAdminOnly: true },
  { id: 'sites-preparing', group: 'sites', icon: '◔', delegateSection: 'campus', siteRelation: 'preparing', labels: { ko: '준비·비공개', en: 'Preparing & Private' }, internal: true },

  { id: 'sites-internal', group: 'sites', icon: 'I', delegateSection: 'campus', siteRelation: 'internal', labels: { ko: '내부 사이트', en: 'Internal Sites' }, internal: true },
  { id: 'sites-user', group: 'sites', icon: 'U', delegateSection: 'campus', siteRelation: 'user', labels: { ko: '사용자 사이트', en: 'User Sites' }, internal: true },
  { id: 'sites-customer-partner', group: 'sites', icon: 'C', delegateSection: 'campus', siteRelation: 'customer-partner', labels: { ko: '고객·협력 사이트', en: 'Customer & Partner Sites' }, internal: true },
  { id: 'sites-independent', group: 'sites', icon: 'D', delegateSection: 'campus', siteRelation: 'independent', labels: { ko: '독립 사이트', en: 'Independent Sites' }, internal: true },

  { id: 'users-access', group: 'accounts', icon: 'U', delegateSection: 'clients', labels: { ko: '전체 사용자·접근', en: 'All Users & Access' }, risk: 'high' },
  // EKODI-ACCESS-MATRIX-001: 사이트별 읽기·수정·삭제·결제 체크표. 확인창·변경 기록·되돌리기를 화면과 서버가 직접 갖고 있어 공통 위험 확인창은 겹쳐 쓰지 않는다.
  { id: 'access-matrix', group: 'accounts', icon: '✓', labels: { ko: '접근권한', en: 'Access Permissions' }, superAdminOnly: true },
  { id: 'security', group: 'accounts', icon: 'S', labels: { ko: '보안·인증 기록', en: 'Security & Identity Records' }, risk: 'high' },
  { id: 'admins', group: 'accounts', icon: '♙', labels: { ko: '관리자 계정·권한', en: 'Administrator Accounts & Access' }, risk: 'high', superAdminOnly: true },
  { id: 'social-accounts', group: 'accounts', icon: '↗', labels: { ko: '소셜계정 연결 현황', en: 'Social Account Connections' }, superAdminOnly: true },
  { id: 'growth-os', group: 'ai', icon: '↗', labels: { ko: '성장 종합 (Growth OS)', en: 'Growth OS Summary' }, superAdminOnly: true },
  { id: 'search-visibility', group: 'ai', icon: '◎', labels: { ko: '검색노출 현황', en: 'Search Visibility' }, superAdminOnly: true },
  // Aliases of the MarketingAI '게시 · 홍보' console and the channel registry (promotion-status-admin.js).
  { id: 'promotion-autopost', group: 'ai', icon: '↗', delegateSection: 'marketing-ai', labels: { ko: '홍보 자동게시 현황', en: 'Promotion Autopost Status' } },
  { id: 'promotion-channels', group: 'ai', icon: '◌', delegateSection: 'social-accounts', labels: { ko: '사이트별 채널관리', en: 'Channels by Site' } },
  { id: 'points', group: 'services', icon: 'P', labels: { ko: '사이트별 활동포인트', en: 'Site Activity Points' }, superAdminOnly: true, risk: 'high' },
  { id: 'ai-membership', group: 'ai', icon: '◈', labels: { ko: '사용자 AI 등급·한도', en: 'User AI Tiers & Limits' }, risk: 'high' },

  { id: 'work', group: 'services', icon: 'W', labels: { ko: '구인구직·채용', en: 'Jobs & Recruiting' }, href: 'https://ekodi.kr/work/admin', adminHandoff: true },
  { id: 'communication', group: 'sites', icon: '✉', labels: { ko: '일정·알림·메시지', en: 'Schedules, Alerts & Messages' }, internal: true, ownedBy: 'site-admin' },
  { id: 'community', group: 'sites', icon: '◌', labels: { ko: '행사·신청·예약', en: 'Events, Applications & Reservations' }, internal: true, ownedBy: 'site-admin' },
  { id: 'books', group: 'services', icon: 'B', labels: { ko: 'EKODI Books 출판', en: 'EKODI Books Publishing' } },
  { id: 'common-scripture', group: 'services', icon: '經', labels: { ko: '에코디 공통본문', en: 'EKODI Common Scripture' } },
  { id: 'devotional', group: 'services', icon: 'V', labels: { ko: '묵상 자동게시', en: 'Devotional Autopost' } },
  { id: 'social', group: 'services', icon: '↗', labels: { ko: '방송·채널·자동게시', en: 'Broadcast, Channels & Autopost' } },
  { id: 'finance', group: 'finance', icon: '₩', labels: { ko: '결제·회계 운영', en: 'Finance Operations' }, risk: 'high' },
  // EKODIPAY-LINK-009 (2026-12-12): 에코디페이 결제링크 관리(링크·QR·버튼 생성, 취소·환불, 월별 정리, 토스와 대조)로 바로 이동
  { id: 'paylink', group: 'finance', icon: 'L', labels: { ko: '결제링크', en: 'Payment Links' }, href: 'https://ekodi.kr/ekodipay/link/admin', adminHandoff: true, superAdminOnly: true },
  { id: 'tax', group: 'finance', icon: 'T', labels: { ko: '세금·증빙', en: 'Tax & Evidence' }, href: 'https://ekodi.kr/tax', adminHandoff: true, internal: true },

  // Merged duplicate: 홈 › 플랫폼 현황 (platform-overview) shows this same panel.
  { id: 'health', group: 'ops', icon: '◉', labels: { ko: '전체 운영상태', en: 'Overall Operational Health' }, internal: true, mergedInto: 'platform-overview' },
  { id: 'site-health', group: 'ops', icon: '✓', labels: { ko: '사이트 자동점검', en: 'Site Health Checks' }, superAdminOnly: true },
  { id: 'deployments', group: 'ops', icon: '↑', labels: { ko: '배포·변경 이력', en: 'Deployments & Change History' }, risk: 'high' },
  { id: 'aiops', group: 'ai', icon: 'AI', labels: { ko: 'AI 운영센터', en: 'AI Operations Center' }, risk: 'high', governance: { track: 'agent', changeClass: 'yellow', authorityContext: 'Person + Workspace + Role + Capability', controlPlane: true, globalPolicyMutation: 'super_admin' } },
  { id: 'devices', group: 'ops', icon: 'D', labels: { ko: '실행 인프라', en: 'Execution Infrastructure' }, risk: 'high', governance: { track: 'agent', changeClass: 'yellow', authorityContext: 'Person + Workspace + Role + Capability', controlPlane: true, globalPolicyMutation: 'super_admin' } },
  { id: 'pos-agent', group: 'ops', icon: 'POS', labels: { ko: 'POS Agent 설치·관리', en: 'POS Agent Install & Management' }, risk: 'high', superAdminOnly: true, governance: { track: 'agent', changeClass: 'yellow', authorityContext: 'Person + Workspace + Role + Capability', controlPlane: true, globalPolicyMutation: 'super_admin' } },
  { id: 'api-cost', group: 'finance', icon: '₩', labels: { ko: '사용량·비용', en: 'Usage & Cost' } },
  { id: 'infra-costs', group: 'finance', icon: '▤', labels: { ko: '비용·인프라 관리', en: 'Infrastructure & Billing' }, superAdminOnly: true, risk: 'high' },
  { id: 'architecture', group: 'ops', icon: '◇', labels: { ko: '시스템 구조', en: 'System Structure' } },
  { id: 'maturity', group: 'ops', icon: 'M5', labels: { ko: '플랫폼 성숙도', en: 'Platform Maturity' }, superAdminOnly: true },
  { id: 'domain-control', group: 'ops', icon: '◎', labels: { ko: '도메인 관제', en: 'Domain Monitoring' }, superAdminOnly: true },
  { id: 'homepage-subscriptions', group: 'services', icon: '▦', labels: { ko: '홈페이지 구독 신청', en: 'Homepage Subscriptions' }, superAdminOnly: true },
  { id: 'participation', group: 'services', icon: '✓', labels: { ko: '참여관리', en: 'Participation' }, superAdminOnly: true },
  { id: 'services', group: 'ops', icon: '▦', labels: { ko: '서비스·지표', en: 'Services & Metrics' }, internal: true },
  { id: 'policies', group: 'accounts', icon: '§', labels: { ko: '정책 내부경로', en: 'Policy Internal Route' }, internal: true },

  { id: 'public-site-controls', group: 'settings', icon: '▤', labels: { ko: '공통 UI·사이트 설정', en: 'Shared UI & Site Settings' }, risk: 'high' },
  { id: 'language-status', group: 'settings', icon: '文', labels: { ko: '언어·번역 현황', en: 'Language & Translation Status' } },
  { id: 'ai-module-spec', group: 'settings', icon: 'API', labels: { ko: '외부 연동·API', en: 'External Integrations & API' }, risk: 'high' },
  { id: 'storage', group: 'settings', icon: '▣', labels: { ko: '보관함·저장소', en: 'Archive & Storage' }, risk: 'high' },
  { id: 'ai-settings', group: 'ai', icon: '⚙', labels: { ko: 'AI·자동화 정책', en: 'AI & Automation Policies' }, risk: 'high', governance: { track:'agent', changeClass:'yellow', controlPlane:true, globalPolicyMutation:'super_admin' } },
  { id: 'audit-records', group: 'accounts', icon: '§', delegateSection: 'aiops', labels: { ko: '운영규칙·변경·감사기록', en: 'Operating Rules, Changes & Audit' }, risk: 'high' },

  { id: 'campus', group: 'sites', icon: '⌂', labels: { ko: '사이트 관리 원장', en: 'Site Management Registry' }, internal: true },
  { id: 'clients', group: 'sites', icon: 'C', labels: { ko: '사용자·사이트 권한', en: 'Users & Site Access' }, internal: true },
  { id: 'site-chrome', group: 'sites', icon: 'HF', labels: { ko: '사이트 헤더·푸터', en: 'Site Header & Footer' }, superAdminOnly: true, internal: true },
  { id: 'cmpmyi', group: 'sites', icon: '3', labels: { ko: '통합 매장 운영', en: 'Multi-store Operations' }, href: 'https://ekodi.kr/cmpmyi/admin', superAdminOnly: true, internal: true },
  { id: 'organization', group: 'sites', icon: '◌', labels: { ko: '조직·협업', en: 'Organizations' }, internal: true },
  { id: 'workspace', group: 'sites', icon: '▧', labels: { ko: '공간·자료', en: 'Workspaces & Files' }, internal: true },

  { id: 'common-services', group: 'services', icon: '▦', labels: { ko: '서비스 엔진 원장', en: 'Service Engine Registry' }, internal: true },
  { id: 'confirmations', group: 'services', icon: '✓', managementArea: 'common-services', labels: { ko: '지급·수령 확인', en: 'Payment & Receipt Confirmation' }, internal: true },
  { id: 'life-ai', group: 'services', icon: 'Q', labels: { ko: '인생AI', en: 'Life AI' }, internal: true },
  { id: 'personal-finance', group: 'services', icon: '₩', managementArea: 'professional-services', labels: { ko: '개인재무', en: 'Personal Finance' }, internal: true },
  { id: 'invest', group: 'services', icon: 'I', managementArea: 'professional-services', labels: { ko: '투자 AI', en: 'Invest AI' }, internal: true },
  { id: 'marketing-ai', group: 'services', icon: 'M', labels: { ko: '마케팅AI', en: 'Marketing AI' }, internal: true },
  { id: 'supply-network', group: 'services', icon: 'N', managementArea: 'professional-services', labels: { ko: '판매·공급망', en: 'Sales & Supply Network' }, internal: true },
  { id: 'insurance', group: 'services', icon: 'I', labels: { ko: '보험', en: 'Insurance' }, internal: true },
  { id: 'capabilities', group: 'services', icon: '⚡', labels: { ko: 'Capability Center', en: 'Capability Center' }, internal: true },
  { id: 'openai', group: 'services', icon: 'O', labels: { ko: 'OpenAI 작업공간', en: 'OpenAI' }, providerWorkspace: true, internal: true },
]);

export const ADMIN_MENU_CATEGORY_LABELS = Object.freeze({
  overview: { ko: '개요', en: 'Overview' },
  catalog: { ko: '서비스', en: 'Service Catalog' },
  sites: { ko: '사이트', en: 'Sites' },
  access: { ko: '사용자·권한', en: 'Users & Access' },
  content: { ko: '콘텐츠·운영', en: 'Content & Operations' },
  status: { ko: '상태·점검', en: 'Status & Checks' },
  releases: { ko: '배포·장애', en: 'Releases & Incidents' },
  devices: { ko: '기기·실행', en: 'Devices & Execution' },
  finance: { ko: '결제·비용', en: 'Payments & Costs' },
  security: { ko: '보안·감사', en: 'Security & Audit' },
  settings: { ko: '설정·기록', en: 'Settings & Records' },
  other: { ko: '기타', en: 'Other' },
});
const ADMIN_MENU_CATEGORY_ORDER = Object.freeze({
  home: ['overview','other'],
  sites: ['sites','access','content','other'],
  ai: ['releases','settings','other'],
  services: ['catalog','other'],
  finance: ['finance','other'],
  ops: ['status','releases','devices','other'],
  settings: ['settings','other'],
  accounts: ['access','security','other'],
});
const ADMIN_MENU_SECTION_CATEGORY = Object.freeze({
  'governance-policy':'overview','platform-overview':'overview','command-home':'overview',
  'engine-all':'catalog','engine-core':'catalog','engine-common':'catalog','engine-operations':'catalog','engine-professional':'catalog','engine-ai':'catalog','engine-integration':'catalog','engine-preview':'catalog','service-modules':'catalog',
  'site-fn-all':'sites','site-fn-settings':'sites','site-fn-members':'sites','site-fn-events':'sites','site-fn-channels':'sites','site-fn-ai':'sites','site-fn-finance':'sites','site-fn-commerce':'sites','site-fn-etc':'sites','site-fn-compare':'sites',
  'sites-all':'sites','menu-templates':'sites','sites-core':'sites','sites-business':'sites','sites-community':'sites','sites-clients':'sites','sites-knowledge':'sites','sites-communication':'sites','sites-worklife':'sites','sites-other':'sites','sites-preparing':'sites','sites-internal':'sites','sites-user':'sites','sites-customer-partner':'sites','sites-independent':'sites',campus:'sites',clients:'sites','site-chrome':'sites',cmpmyi:'sites',organization:'sites',workspace:'sites',
  'users-access':'access','access-matrix':'access',security:'security',admins:'access','social-accounts':'access','ai-membership':'access',
  work:'content',communication:'content',community:'content',books:'content','common-scripture':'content',devotional:'content',social:'content',finance:'finance',tax:'content',
  health:'status','site-health':'status',deployments:'releases',aiops:'releases',devices:'devices','pos-agent':'devices','api-cost':'finance','infra-costs':'finance',architecture:'status',maturity:'status','domain-control':'status',services:'status',
  'search-visibility':'status','promotion-autopost':'status','promotion-channels':'status','public-site-controls':'settings','language-status':'settings','ai-module-spec':'settings',storage:'settings','ai-settings':'settings','audit-records':'security',policies:'settings',
  'common-services':'catalog',confirmations:'catalog','life-ai':'catalog','personal-finance':'catalog',invest:'catalog','marketing-ai':'catalog','supply-network':'catalog',insurance:'catalog',capabilities:'catalog',openai:'catalog',
});

const BY_ID = new Map(ADMIN_MENU_REGISTRY.map(item => [item.id, item]));
const GROUP_BY_ID = new Map(ADMIN_MENU_GROUPS.map(group => [group.id, group]));

export function normalizeAdminLocale(value) { return String(value || '').toLowerCase().startsWith('en') ? 'en' : 'ko'; }
// ADMIN-RISK-GUARD-001: high-risk settings (payments, accounts, security, AI policy,
// integrations, releases, devices) are saved only after an explicit confirmation and
// every save is recorded with a one-step undo where the previous state is known.
export function isAdminRiskSection(id) { return getAdminMenuItem(id)?.risk === 'high'; }
export function getAdminMenuItem(id) { return BY_ID.get(String(id || '').trim()) || null; }
export function getAdminMenuLabel(id, locale = 'ko') { const item = getAdminMenuItem(id); const language = normalizeAdminLocale(locale); return item?.labels?.[language] || item?.labels?.ko || String(id || ''); }
export function getAdminMenuGroup(id) { return GROUP_BY_ID.get(String(id || '').trim()) || null; }
export function getAdminMenuGroupLabel(id, locale = 'ko') { const group = getAdminMenuGroup(id); const language = normalizeAdminLocale(locale); return group?.labels?.[language] || group?.labels?.ko || String(id || ''); }
export function getAdminMenuCategory(section) { return ADMIN_MENU_SECTION_CATEGORY[String(section || '').trim()] || 'other'; }
export function getAdminMenuCategoryLabel(category, locale = 'ko') { const language = normalizeAdminLocale(locale); const labels = ADMIN_MENU_CATEGORY_LABELS[category] || ADMIN_MENU_CATEGORY_LABELS.other; return labels?.[language] || labels?.ko || category || 'other'; }
export function adminMenuCategoryOrder(group) { const order = ADMIN_MENU_CATEGORY_ORDER[String(group || '').trim()] || ['other']; return [...order]; }
export function getAdminMenuGroupForSection(section) { return getAdminMenuItem(section)?.group || 'home'; }
export function getAdminMenuGroupDefault(id) { const group = getAdminMenuGroup(id); if (!group) return 'campus'; const explicit = ADMIN_MENU_REGISTRY.find(item => item.id === group.defaultSection && item.group === group.id && !item.internal && !item.superAdminOnly); if (explicit) return explicit.id; const firstVisibleChild = ADMIN_MENU_REGISTRY.find(item => item.group === group.id && !item.internal && !item.superAdminOnly); return firstVisibleChild?.id || 'campus'; }
export function adminMenuGroups() { return ADMIN_MENU_GROUPS.map(group => group.id); }
const MENU_BY_ID = new Map(ADMIN_MENUS.map(menu => [menu.id, menu]));
const MENU_BY_SECTION = new Map(ADMIN_MENUS.flatMap(menu => menu.sections.map(section => [section, menu])));
export function getAdminMenuForSection(section) { return MENU_BY_SECTION.get(String(section || '').trim()) || null; }
export function getAdminMenuById(id) { return MENU_BY_ID.get(String(id || '').trim()) || null; }
export function getAdminMenuMenuLabel(id, locale = 'ko') { const menu = getAdminMenuById(id); const language = normalizeAdminLocale(locale); return menu?.labels?.[language] || menu?.labels?.ko || String(id || ''); }
export function adminMenusForGroup(group) { return ADMIN_MENUS.filter(menu => menu.group === String(group || '').trim()); }
export function adminMenuTabs(section) { return [...(getAdminMenuForSection(section)?.sections || [])]; }
export function adminMenuOrder() {
  const ordered = ADMIN_MENUS.flatMap(menu => menu.sections).filter(id => { const item = BY_ID.get(id); return item && !item.internal; });
  const seen = new Set(ordered);
  const groupRank = new Map(ADMIN_MENU_GROUPS.map((group, index) => [group.id, index]));
  const rest = ADMIN_MENU_REGISTRY
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !item.internal && !seen.has(item.id))
    .sort((a, b) => (groupRank.get(a.item.group) ?? 999) - (groupRank.get(b.item.group) ?? 999) || a.index - b.index)
    .map(({ item }) => item.id);
  return [...ordered, ...rest];
}

if (typeof document !== 'undefined') {
  import('./admin-design-engine.js').catch(error => console.warn('[EKODI Admin] design engine bootstrap failed', error));
  import('./ai-operations-center-admin.js').catch(error => console.warn('[EKODI Admin] AI operations center bootstrap failed', error));
  import('./devotional-admin.js').catch(error => console.warn('[EKODI Admin] devotional bootstrap failed', error));
  import('./common-scripture-admin.js').catch(error => console.warn('[EKODI Admin] common scripture bootstrap failed', error));
  import('./search-visibility-admin.js').then(() => window.dispatchEvent(new CustomEvent('ekodi-nav-changed', { detail:{ feature:'search-visibility' } }))).catch(error => console.warn('[EKODI Admin] search visibility bootstrap failed', error));
  import('./social-account-admin.js').catch(error => console.warn('[EKODI Admin] social account inventory unavailable', error));
  import('./site-channel-boards-admin.js').catch(error => console.warn('[EKODI Admin] site channel boards unavailable', error));
  import('./promotion-status-admin.js').catch(error => console.warn('[EKODI Admin] promotion status tabs unavailable', error));
}