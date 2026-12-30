// EKODI-CHURCHES-001 (2026-12-08, issue #11544 phase 1): ekodi.kr/churches — 초교단 교회 구독 서비스 소개.
// Scope of this phase (owner-approved priority ①): public service introduction, the reference research
// registry seed and an honest subscription notice. Nothing here opens a church site, charges money,
// grants a role or reads tenant data. Every studio, theme and plan is labelled with its real status;
// unverified competitor facts are never shown (AI-CLAIM-INTEGRITY-001). Prices are proposals only —
// paid activation waits for an approved product policy under EKODIBIZ as merchant of record.
// The existing ekodi.kr/church (에코디교회) site is a separate tenant and is not touched here.
export const CHURCHES_ROUTE = 'churches';
const PREFIX = '/churches';
export const CHURCHES_VERSION = '2026-12-30.hero1';
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Status vocabulary shared by studios, themes and plans. Only "available" may be counted as built.
export const CHURCH_STATUS = Object.freeze({
  available: { ko: '이용 가능', en: 'Available' },
  building: { ko: '구축 중', en: 'In progress' },
  planned: { ko: '준비 예정', en: 'Planned' },
  proposal: { ko: '검토안', en: 'Proposal' },
});

// 12 studios. `reuse` names the existing EKODI service the studio must connect to instead of duplicating it.
export const CHURCH_STUDIOS = Object.freeze([
  ['design', '디자인 스튜디오', 'Design Studio', '테마·블록 조합, 색상·글꼴·로고, 기기별 미리보기, 버전 복원', 'homepage-design-catalog'],
  ['feature', '기능 스튜디오', 'Feature Studio', '필요한 기능만 켜고 끄기, 데이터는 보존', 'tenant-service-admin'],
  ['image', '이미지 스튜디오', 'Image Studio', '교회 사진 정리·최적화, 사용권 기록', 'storage'],
  ['content', '콘텐츠 스튜디오', 'Content Studio', '교회소개·공지·일정·소식 작성', 'site-board'],
  ['worship', '예배 스튜디오', 'Worship Studio', '예배안내·설교·주보·매일묵상', 'church-public-worship'],
  ['media', '미디어 스튜디오', 'Media Studio', '실시간 방송·영상·음성 자료', 'live'],
  ['admin', '행정 스튜디오', 'Administration Studio', '교적·심방·회의·정관(강화된 접근 통제)', 'office'],
  ['education', '교육 스튜디오', 'Education Studio', '교회학교·양육·소그룹·신청', 'education'],
  ['print', '인쇄 스튜디오', 'Print Studio', '주보·전단·현수막 인쇄물', 'print'],
  ['ai', 'AI 자동화 스튜디오', 'AI Automation Studio', '자연어 요청 → 미리보기 → 승인 후 적용', 'ai-orchestrator'],
  ['mission', '선교 스튜디오', 'Mission Studio', '선교·봉사·후원 소식', 'mission'],
  ['analytics', '분석 스튜디오', 'Analytics Studio', '방문·이용 통계와 운영진단(익명 집계)', 'stats'],
].map(([id, ko, en, summary, reuse]) => Object.freeze({ id, ko, en, summary, reuse, status: 'planned' })));

export const CHURCH_THEMES = Object.freeze([
  ['modern', '프리미엄 모던형', 'Premium Modern'], ['classic', '클래식 전통형', 'Classic Heritage'],
  ['rural', '농어촌 공동체형', 'Rural Community'], ['plant', '개척교회형', 'Church Plant'],
  ['nextgen', '다음세대형', 'Next Generation'], ['global', '글로벌 선교형', 'Global Mission'],
  ['word', '말씀·영성형', 'Word & Spirit'], ['multicultural', '다문화형', 'Multicultural'],
  ['large', '대형교회형', 'Large Church'], ['campus', '다중 캠퍼스형', 'Multi-campus'],
  ['worship', '예배 중심형', 'Worship-centered'], ['minimal', '미니멀형', 'Minimal'],
].map(([id, ko, en]) => Object.freeze({ id, ko, en, status: 'planned' })));

// Proposal values from the owner's brief. Not purchasable until an approved product policy exists.
export const CHURCH_PLAN_PROPOSALS = Object.freeze([
  ['jubilee', '희년 구독권', 'Jubilee', '무료 또는 지원형', 'Free or sponsored'],
  ['basic', '베이직', 'Basic', '월 9,900원', 'KRW 9,900 / month'],
  ['standard', '스탠다드', 'Standard', '월 19,900원', 'KRW 19,900 / month'],
  ['premium', '프리미엄', 'Premium', '월 39,900원', 'KRW 39,900 / month'],
  ['signature', '시그니처', 'Signature', '월 99,000원', 'KRW 99,000 / month'],
  ['network', '교단·노회·기관', 'Denomination & network', '별도 협의', 'By agreement'],
].map(([id, ko, en, priceKo, priceEn]) => Object.freeze({ id, ko, en, priceKo, priceEn, status: 'proposal' })));

// Reference research registry seed. Only facts we hold are recorded: name, public URL, category, date
// added. Design/feature/price/performance findings stay empty until a reviewer records them with evidence.
export const CHURCH_REFERENCES = Object.freeze([
  ['life-church', 'Life.Church', 'https://www.life.church/', 'overseas', 'US'],
  ['elevation', 'Elevation Church', 'https://www.elevationchurch.org/', 'overseas', 'US'],
  ['onnuri', '온누리교회', 'https://www.onnuri.org/', 'domestic', 'KR'],
  ['sarang', '사랑의교회', 'https://www.sarang.org/', 'domestic', 'KR'],
  ['subsplash', 'Subsplash', 'https://www.subsplash.com/', 'solution', 'US'],
  ['tithely', 'Tithe.ly', 'https://get.tithe.ly/', 'solution', 'US'],
  ['planning-center', 'Planning Center', 'https://www.planningcenter.com/', 'solution', 'US'],
  ['church-love', '처치러브', 'https://www.church-love.net/', 'solution', 'KR'],
  ['dimode', '디모드', 'https://www.dimode.co.kr/', 'solution', 'KR'],
  ['jesuson', '지저스온', 'https://www.jesuson.net/', 'solution', 'KR'],
  ['jesusweb', '지저스웹', 'https://jesusweb.kr/', 'solution', 'KR'],
].map(([id, name, url, category, country]) => Object.freeze({
  id, name, url, category, country, addedAt: '2026-12-08', lastReviewedAt: null, review: 'unverified', findings: null,
})).concat([
  // Reviewed from the vendor's public pages only (2026-12-09). Facts, not ratings; nothing copied.
  Object.freeze({
    id: 'webchurch', name: '웹처치', url: 'https://webchurch.co.kr/', category: 'solution', country: 'KR',
    addedAt: '2026-12-09', lastReviewedAt: '2026-12-09', review: 'reviewed',
    findings: Object.freeze({
      ko: '2000년부터 교회 홈페이지 제작·유지보수. 공개 요금: 원페이지형 월 9,900원(제작비 55,000원, 오픈 이벤트 0원), 템플릿형 제작비 198,000원·월 22,000/55,000원, 맞춤형 제작비 990,000원. 유지보수 범위를 배너·팝업 연 12회처럼 횟수로 밝히고, 11단계 제작 절차·누적 실적·유튜브 연동·영상상담·기존 게시물 이전을 안내함.',
      en: 'Church website builder since 2000. Public prices: one-page KRW 9,900/month (setup 55,000, waived in a launch event); template setup 198,000 with 22,000/55,000 monthly; custom setup 990,000. States maintenance scope as counts (e.g. 12 banner changes a year) and publishes an 11-step process, track record, YouTube linking, video consultation and migration of existing posts.',
      appliedKo: '에코디 홈페이지 구독에 진행 절차 공개, 교회용 유튜브 영상 연결·기존 자료 이전 상담 안내를 반영',
      appliedEn: 'Applied to the EKODI homepage service: a published process, YouTube linking and migration consultation for churches',
      sources: Object.freeze(['https://webchurch.co.kr/', 'https://webchurch.co.kr/sub/sub_repair.asp']),
    }),
  }),
]));
export const CHURCH_REFERENCES_REVIEWED = CHURCH_REFERENCES.filter((r) => r.review === 'reviewed').length;

const REF_CATEGORY = { domestic: ['국내 교회', 'Churches in Korea'], overseas: ['해외 교회', 'Churches abroad'], solution: ['전문 솔루션', 'Church software'] };
export const CHURCH_VALUES = Object.freeze([
  ['에클레시아', 'Ecclesia', '교회의 정체성과 자율성을 존중합니다. 신학·예배·직분의 결정은 각 교회의 몫입니다.', 'Each church keeps its own identity; theology, worship and offices remain the church’s decision.'],
  ['코이노니아', 'Koinonia', '교회와 교회, 교회와 지역을 연결합니다.', 'Connecting churches with one another and with their neighbourhoods.'],
  ['디아스포라', 'Diaspora', '한국어·영어를 기본으로 해외·다문화 사역을 돕습니다.', 'Korean and English by default, ready for overseas and multicultural ministry.'],
  ['희년', 'Jubilee', '규모와 재정에 관계없이 같은 디자인·성능·보안을 제공합니다.', 'The same design, performance and security for every church, whatever its size or budget.'],
]);

export function isChurchesPath(pathname = '') { return pathname === PREFIX || pathname.startsWith(PREFIX + '/'); }
const langOf = (url) => (url.searchParams.get('lang') === 'en' ? 'en' : 'ko');
const t = (lang, ko, en) => (lang === 'en' ? en : ko);
function headers(type, extra = {}) {
  return { 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-ekodi-route': CHURCHES_ROUTE, 'cache-control': 'public, max-age=300', ...extra };
}
const badge = (lang, status) => `<span class="ch-badge ch-${esc(status)}">${esc(CHURCH_STATUS[status][lang])}</span>`;

function page({ lang, path, title, description, body }) {
  const other = lang === 'en' ? 'ko' : 'en';
  const href = (l) => `${path}${l === 'en' ? '?lang=en' : ''}`;
  const nav = [['', t(lang, '서비스 소개', 'Overview')], ['/references', t(lang, '참고자료', 'References')], ['/subscribe', t(lang, '구독 안내', 'Subscription')]]
    .map(([p, label]) => { const to = PREFIX + p; return `<a href="${to}${lang === 'en' ? '?lang=en' : ''}"${to === path ? ' aria-current="page"' : ''}>${esc(label)}</a>`; }).join('');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="https://ekodi.kr${href(lang)}"><link rel="alternate" hreflang="ko" href="https://ekodi.kr${href('ko')}"><link rel="alternate" hreflang="en" href="https://ekodi.kr${href('en')}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="https://ekodi.kr${href(lang)}">
<meta name="robots" content="index,follow"><link rel="stylesheet" href="${PREFIX}/app.css?v=${CHURCHES_VERSION}"></head>
<body class="ch"><a class="ch-skip" href="#main">${t(lang, '본문 바로가기', 'Skip to content')}</a>
<header class="ch-top"><a class="ch-brand" href="${PREFIX}${lang === 'en' ? '?lang=en' : ''}">EKODI CHURCH</a><nav aria-label="${t(lang, '에코디 처치', 'EKODI Church')}">${nav}<a href="${href(other)}" hreflang="${other}" lang="${other}">${other === 'en' ? 'English' : '한국어'}</a></nav></header>
<main id="main">${body}</main>
<footer class="ch-foot"><p>${t(lang, '운영: 에코디비즈(EKODIBIZ) · 기술 제공: 에코디 플랫폼. 기존 에코디교회 홈페이지는', 'Operated by EKODIBIZ on the EKODI platform. The EKODI Church congregation site remains at')} <a href="/church">ekodi.kr/church</a>${t(lang, '에서 그대로 운영됩니다.', '.')}</p><p class="ch-ver">${esc(CHURCHES_VERSION)}</p></footer>
</body></html>`;
}

export function churchesHomeHtml(lang = 'ko') {
  const values = CHURCH_VALUES.map(([ko, en, dKo, dEn]) => `<li><strong>${esc(t(lang, ko, en))}</strong><span>${esc(t(lang, dKo, dEn))}</span></li>`).join('');
  const studios = CHURCH_STUDIOS.map((s) => `<li data-studio="${esc(s.id)}"><h3>${esc(t(lang, s.ko, s.en))}</h3>${lang === 'en' ? '' : `<p>${esc(s.summary)}</p>`}${badge(lang, s.status)}</li>`).join('');
  const themes = CHURCH_THEMES.map((th) => `<li data-theme="${esc(th.id)}" class="ch-theme ch-theme-${esc(th.id)}"><span class="ch-swatch" aria-hidden="true"></span><span>${esc(t(lang, th.ko, th.en))}</span>${badge(lang, th.status)}</li>`).join('');
  const body = `<section class="ch-hero" aria-labelledby="ch-h1"><p class="ch-kicker">${t(lang, '모든 교회를 위한 디지털 사역 플랫폼', 'A digital ministry platform for every church')}</p>
<h1 id="ch-h1">${t(lang, '작은 교회도, 큰 교회도<br>같은 품격의 홈페이지와 사역 도구를', 'The same quality of website and ministry tools<br>for every church, small or large')}</h1>
<p class="ch-lead">${t(lang, '교단과 규모에 관계없이 교회 홈페이지, 예배·말씀, 교육, 방송, 행정, 인쇄를 한곳에서. 지금은 1단계 구축 중이며, 실제로 준비된 것만 "이용 가능"으로 표시합니다.', 'Website, worship, education, media, administration and print in one place for churches of any denomination or size. We are in phase 1 and only mark something “Available” when it really is.')}</p>
<p class="ch-cta"><a class="ch-btn" href="${PREFIX}/subscribe${lang === 'en' ? '?lang=en' : ''}">${t(lang, '구독·상담 안내', 'Subscription & consultation')}</a><a class="ch-btn ch-ghost" href="${PREFIX}/references${lang === 'en' ? '?lang=en' : ''}">${t(lang, '참고자료 보기', 'See references')}</a></p></section>
<section aria-labelledby="ch-values"><h2 id="ch-values">${t(lang, '에코디 처치가 지키는 네 가지', 'Four commitments')}</h2><ul class="ch-values">${values}</ul></section>
<section aria-labelledby="ch-studios"><h2 id="ch-studios">${t(lang, '통합 스튜디오 12', 'Twelve studios in one place')}</h2><p class="ch-note">${t(lang, '각 스튜디오는 에코디의 기존 홈페이지·오피스·인쇄·교육·방송·AI 서비스를 연결해 만듭니다. 중복 서비스는 만들지 않습니다.', 'Each studio connects existing EKODI services rather than duplicating them.')}</p><ul class="ch-grid">${studios}</ul></section>
<section aria-labelledby="ch-themes"><h2 id="ch-themes">${t(lang, '테마 12종', 'Twelve themes')}</h2><p class="ch-note">${t(lang, '디자인과 교회 자료는 분리해 저장합니다. 테마를 바꿔도 교회 자료는 사라지지 않습니다.', 'Design and church content are stored separately, so changing theme never loses content.')}</p><ul class="ch-themes">${themes}</ul></section>
<section aria-labelledby="ch-trust"><h2 id="ch-trust">${t(lang, '공개 전에는 공개하지 않습니다', 'Nothing goes public before the church approves')}</h2>
<ul class="ch-list"><li>${t(lang, '교회 홈페이지는 교회 대표의 본인 확인과 공개 승인 뒤에만 공개됩니다.', 'A church site is published only after its representative is verified and approves.')}</li><li>${t(lang, '교적·헌금·상담·심방·미성년자 정보는 별도의 강한 접근 통제와 감사기록을 적용합니다.', 'Membership, giving, counselling, visitation and minors’ data get separate strict access control and audit logs.')}</li><li>${t(lang, 'AI는 목회자의 신학적 판단과 교회의 의사결정을 대신하지 않습니다.', 'AI never replaces pastoral or theological judgement or church decisions.')}</li><li>${t(lang, '해지할 때 교회 자료를 내보내고 안전하게 옮길 수 있습니다.', 'On cancellation, church data can be exported and moved safely.')}</li></ul></section>`;
  return page({ lang, path: PREFIX, title: t(lang, '에코디 처치 — 모든 교회를 위한 디지털 사역 플랫폼', 'EKODI Church — a digital ministry platform for every church'), description: t(lang, '교단과 규모에 관계없이 교회 홈페이지와 예배·교육·방송·행정·인쇄 도구를 함께 제공하는 에코디 처치 구독 서비스(1단계 구축 중).', 'EKODI Church subscription: church websites and ministry tools for every denomination and size (phase 1 in progress).'), body });
}

export function churchesReferencesHtml(lang = 'ko') {
  const groups = Object.entries(REF_CATEGORY).map(([cat, [ko, en]]) => {
    const rows = CHURCH_REFERENCES.filter((r) => r.category === cat).map((r) => `<tr data-ref="${esc(r.id)}"><th scope="row">${esc(r.name)}</th><td><a href="${esc(r.url)}" rel="noopener nofollow external">${esc(r.url.replace(/^https:\/\//, '').replace(/\/$/, ''))}</a></td><td>${esc(r.country)}</td><td>${esc(r.addedAt)}</td><td>${r.review === 'reviewed' && r.findings ? `<span class="ch-badge">${t(lang, `검토 완료 (${esc(r.lastReviewedAt)})`, `Reviewed (${esc(r.lastReviewedAt)})`)}</span><p class="ch-note" data-ref-findings="${esc(r.id)}">${esc(t(lang, r.findings.ko, r.findings.en))}</p><p class="ch-note">${esc(t(lang, r.findings.appliedKo, r.findings.appliedEn))}</p>` : `<span class="ch-badge ch-planned">${t(lang, '조사 전(미검증)', 'Not yet reviewed')}</span>`}</td></tr>`).join('');
    return `<section aria-labelledby="ref-${cat}"><h2 id="ref-${cat}">${esc(t(lang, ko, en))}</h2><div class="ch-table"><table><thead><tr><th scope="col">${t(lang, '이름', 'Name')}</th><th scope="col">${t(lang, '공개 주소', 'Public URL')}</th><th scope="col">${t(lang, '국가', 'Country')}</th><th scope="col">${t(lang, '등록일', 'Added')}</th><th scope="col">${t(lang, '검토 상태', 'Review')}</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }).join('');
  const body = `<section class="ch-page-head"><h1>${t(lang, '참고자료', 'References')}</h1><p class="ch-lead">${t(lang, '국내외 교회 홈페이지와 전문 솔루션의 공개 정보를 비교 연구합니다. 아직 검토하지 않은 항목에는 평가·가격·성능을 적지 않습니다. 다른 사이트의 코드·이미지·디자인은 복제하지 않습니다.', 'We study publicly available church websites and church software. Items not yet reviewed carry no ratings, prices or performance figures. We never copy other sites’ code, images or designs.')}</p><p class="ch-note">${t(lang, `등록 ${CHURCH_REFERENCES.length}건 · 검토 완료 ${CHURCH_REFERENCES_REVIEWED}건`, `${CHURCH_REFERENCES.length} registered · ${CHURCH_REFERENCES_REVIEWED} reviewed`)}</p></section>${groups}`;
  return page({ lang, path: `${PREFIX}/references`, title: t(lang, '참고자료 — 에코디 처치', 'References — EKODI Church'), description: t(lang, '에코디 처치가 비교 연구하는 국내외 교회 홈페이지와 전문 솔루션 목록과 검토 상태.', 'Church websites and software EKODI Church studies, with review status.'), body });
}

export function churchesSubscribeHtml(lang = 'ko') {
  const plans = CHURCH_PLAN_PROPOSALS.map((p) => `<li data-plan="${esc(p.id)}"><h3>${esc(t(lang, p.ko, p.en))}</h3><p class="ch-price">${esc(t(lang, p.priceKo, p.priceEn))}</p>${badge(lang, p.status)}</li>`).join('');
  const body = `<section class="ch-page-head"><h1>${t(lang, '구독 안내', 'Subscription')}</h1><p class="ch-lead">${t(lang, '아래 요금은 검토안입니다. 운영원가·AI 사용료·저장공간·지원 범위를 확인해 상품이 승인되기 전까지는 결제와 유료 개통을 받지 않습니다.', 'The prices below are proposals. No payment or paid activation is accepted until the product is approved after cost review.')}</p></section>
<section aria-labelledby="ch-plans"><h2 id="ch-plans">${t(lang, '구독권 검토안', 'Proposed plans')}</h2><ul class="ch-grid ch-plans">${plans}</ul>
<p class="ch-note">${t(lang, '디자인 품질·기본 성능·보안·접근성과 스튜디오 기본 편집은 모든 구독권에 같습니다. 상위 구독권은 전문 기능, AI 사용량, 저장공간, 운영지원 범위로만 달라집니다.', 'Design quality, baseline performance, security, accessibility and basic studio editing are the same on every plan. Higher plans differ only in specialist features, AI usage, storage and support.')}</p></section>
<section aria-labelledby="ch-consult"><h2 id="ch-consult">${t(lang, '지금 할 수 있는 것: 상담 신청', 'Available now: consultation')}</h2><p>${t(lang, '교회 홈페이지 상담은 에코디비즈 홈페이지 서비스 상담 창구로 받습니다. 상담 유형에서 기관·단체를 선택하고 교회명을 적어 주세요.', 'Church website consultations are received through the EKODIBIZ homepage service. Choose institution/community and add your church name.')}</p><p class="ch-cta"><a class="ch-btn" href="/homepage">${t(lang, '상담 신청하기', 'Request a consultation')}</a></p></section>`;
  return page({ lang, path: `${PREFIX}/subscribe`, title: t(lang, '구독 안내 — 에코디 처치', 'Subscription — EKODI Church'), description: t(lang, '에코디 처치 구독권 검토안과 상담 신청 안내. 상품 승인 전에는 결제를 받지 않습니다.', 'Proposed EKODI Church plans and consultation. No payment before product approval.'), body });
}

export const CHURCHES_CSS = `:root{--ink:#1c1a17;--muted:#5d564c;--paper:#fbf8f2;--card:#fff;--line:#e5ddcf;--accent:#7a4b1f;--accent2:#2f5d50;--gold:#b88a3b}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body.ch{margin:0;background:var(--paper);color:var(--ink);font:16px/1.7 "Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;overflow-x:hidden}
a{color:var(--accent)}a:focus-visible,.ch-btn:focus-visible{outline:3px solid var(--accent2);outline-offset:3px}
.ch-skip{position:absolute;left:-999px;top:0;background:#fff;padding:8px 12px}.ch-skip:focus{left:8px;z-index:10}
.ch-top{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;justify-content:space-between;max-width:1120px;margin:0 auto;padding:16px 20px}
.ch-brand{font-weight:800;letter-spacing:.14em;text-decoration:none;color:var(--ink)}
.ch-top nav{display:flex;flex-wrap:wrap;gap:4px 14px}.ch-top nav a{text-decoration:none;color:var(--muted);min-height:44px;display:inline-flex;align-items:center}.ch-top nav a[aria-current]{color:var(--ink);font-weight:700;border-bottom:2px solid var(--gold)}
main{max-width:1120px;margin:0 auto;padding:0 20px 48px}
.ch-hero{margin:8px 0 40px;padding:56px 28px;border-radius:24px;color:#fff;background:radial-gradient(120% 140% at 0% 0%,#3d6b5e 0%,#24413a 45%,#1a1714 100%)}
.ch-kicker{margin:0 0 8px;color:#e8d6ae;font-weight:700;letter-spacing:.04em}
.ch-hero h1{margin:0 0 16px;font-size:clamp(1.6rem,4.6vw,2.9rem);line-height:1.3;word-break:keep-all}
.ch-lead{max-width:760px;font-size:1.05rem;word-break:keep-all}.ch-hero .ch-lead{color:#f3ede2}
.ch-cta{display:flex;flex-wrap:wrap;gap:10px;margin:24px 0 0}
.ch-btn{display:inline-flex;align-items:center;min-height:48px;padding:10px 22px;border-radius:999px;background:var(--gold);color:#1a1714;font-weight:800;text-decoration:none}
.ch-ghost{background:transparent;color:inherit;border:2px solid currentColor}
h2{font-size:1.45rem;margin:40px 0 12px;word-break:keep-all}.ch-note{color:var(--muted);word-break:keep-all}
.ch-values{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.ch-values li{background:var(--card);border:1px solid var(--line);border-top:4px solid var(--gold);border-radius:16px;padding:18px}
.ch-values strong{display:block;font-size:1.1rem}.ch-values span{color:var(--muted);word-break:keep-all}
.ch-grid{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.ch-grid li{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px 18px}.ch-grid h3{margin:0 0 4px;font-size:1.05rem}.ch-grid p{margin:0 0 10px;color:var(--muted);font-size:.95rem;word-break:keep-all}
.ch-price{font-size:1.2rem;font-weight:800;color:var(--ink)!important}
.ch-badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.82rem;font-weight:700;border:1px solid}
.ch-available{color:#1f6b4a;border-color:#1f6b4a}.ch-building{color:#8a5a00;border-color:#8a5a00}.ch-planned{color:#5d564c;border-color:#a99f8f}.ch-proposal{color:#7a4b1f;border-color:#7a4b1f}
.ch-themes{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.ch-theme{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.ch-swatch{width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,#2f5d50,#b88a3b)}
.ch-theme-classic .ch-swatch{background:linear-gradient(135deg,#5a1f1f,#d8c08f)}.ch-theme-rural .ch-swatch{background:linear-gradient(135deg,#5f7d3a,#e5d3a1)}.ch-theme-plant .ch-swatch{background:linear-gradient(135deg,#c2622d,#f3e3c3)}.ch-theme-nextgen .ch-swatch{background:linear-gradient(135deg,#3a4bd6,#47c1b5)}.ch-theme-global .ch-swatch{background:linear-gradient(135deg,#1d4e89,#7fb8e6)}.ch-theme-word .ch-swatch{background:linear-gradient(135deg,#2c2a26,#c9b37e)}.ch-theme-multicultural .ch-swatch{background:linear-gradient(135deg,#c2410c,#0f766e)}.ch-theme-large .ch-swatch{background:linear-gradient(135deg,#111827,#9ca3af)}.ch-theme-campus .ch-swatch{background:linear-gradient(135deg,#334155,#38bdf8)}.ch-theme-worship .ch-swatch{background:linear-gradient(135deg,#4c1d95,#f0abfc)}.ch-theme-minimal .ch-swatch{background:#e7e2d8;border:1px solid #bdb5a6}
.ch-list{padding-left:1.2em}.ch-list li{margin:6px 0;word-break:keep-all}
.ch-page-head{margin:16px 0 8px}.ch-page-head h1{font-size:clamp(1.6rem,4vw,2.4rem);margin:0 0 8px}
.ch-table{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:14px}
table{border-collapse:collapse;width:100%;min-width:560px}th,td{text-align:left;padding:10px 14px;border-bottom:1px solid var(--line);vertical-align:top}thead th{background:#f3ede2;font-size:.9rem}
.ch-foot{max-width:1120px;margin:0 auto;padding:24px 20px 40px;color:var(--muted);border-top:1px solid var(--line);font-size:.92rem}.ch-ver{font-size:.8rem}

.ch-hero.has-photo{position:relative;overflow:hidden;min-height:clamp(320px,52vw,540px);display:flex;flex-direction:column;justify-content:flex-end;background:#1e2a26}.ch-hero-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}.ch-hero.has-photo::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,14,12,.28) 0%,rgba(10,14,12,.45) 40%,rgba(10,14,12,.8));z-index:1}.ch-hero.has-photo h1,.ch-hero.has-photo p{text-shadow:0 1px 3px rgba(0,0,0,.55)}.ch-hero.has-photo>:not(.ch-hero-img){position:relative;z-index:2}.ch-hero .ch-photo-note{margin:10px 0 0;font-size:.8rem;color:#e6e0d4}
.ch-preview-banner{margin:0;padding:10px 16px;background:#24413a;color:#f3ede2;text-align:center;font-size:.95rem;word-break:keep-all}
.ch-plans li{display:flex;flex-direction:column;gap:4px}
@media(max-width:480px){.ch-hero{padding:36px 18px;border-radius:18px}main,.ch-top,.ch-foot{padding-left:14px;padding-right:14px}}`;

export async function routeChurches(request) {
  const url = new URL(request.url);
  const head = request.method === 'HEAD';
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method Not Allowed', { status: 405, headers: headers('text/plain; charset=utf-8', { allow: 'GET, HEAD' }) });
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (path === `${PREFIX}/app.css`) return new Response(head ? null : CHURCHES_CSS, { status: 200, headers: headers('text/css; charset=utf-8', { 'cache-control': 'public, max-age=86400' }) });
  const lang = langOf(url);
  // 2026-12-10 결정: 교회 서비스는 별도 플랫폼 없이 홈페이지 구독의 '교회' 유형으로 통합한다.
  // 참고자료(벤치마킹 기록)만 남기고, 안내·구독 화면은 홈페이지 구독 교회 유형으로 영구 이동한다.
  if (path === PREFIX || path === `${PREFIX}/subscribe`) {
    return new Response(null, { status: 308, headers: headers('text/plain; charset=utf-8', { location: '/homepage?audience=church#church', 'cache-control': 'public, max-age=3600' }) });
  }
  const render = { [PREFIX]: churchesHomeHtml, [`${PREFIX}/references`]: churchesReferencesHtml, [`${PREFIX}/subscribe`]: churchesSubscribeHtml }[path];
  if (!render) {
    // Studio, admin and per-church paths are later phases; never fall through to a tenant resolver.
    const to = new URL('/homepage?audience=church', url);
    return new Response(null, { status: 302, headers: headers('text/plain; charset=utf-8', { location: to.pathname + to.search, 'cache-control': 'no-store' }) });
  }
  return new Response(head ? null : render(lang), { status: 200, headers: headers('text/html; charset=utf-8', { 'content-security-policy': CSP, 'content-language': lang, vary: 'accept-encoding' }) });
}
