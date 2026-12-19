// 에코디 소식지 모듈 (EKODI-NEWSLETTER-MODULE-001, 2026-12-12 최고관리자 지시)
//
// 재사용 원칙: 사이트를 하나 더하려면 NEWSLETTER_SITES 에 한 줄(주소·이름·관리 권한·사이트 AI 지침)만 더한다.
// 그러면 그 사이트에 아래 화면이 자동으로 생긴다 — 새 라우트·새 배포 설정은 필요 없다.
//   /sosik/<slug>           사이트 '소식지' 메뉴: 그 사이트 소식지만 보이고, 그 사이트 소식지만 받기 신청
//   /sosik/<slug>/n/<id>    소식지 한 호 보기
//   /sosik/<slug>/my        마이페이지 '소식지 받기 설정': 로그인한 내 메일로 그 사이트 소식지 받기/그만받기
//   /sosik/<slug>/admin     사이트 관리자 메뉴 '소식지 관리': 그 사이트 소식지 초안 검토·공개·보류
//   /sosik/admin            최고관리자: 사이트를 고르면 그 사이트 관리 화면이 그대로 열린다
//   /sosik/embed.js         어느 사이트에나 넣으면 머리글에 '소식지', 관리자 화면에 '소식지 관리' 링크를 단다
//
// 일반 이용자는 여러 사이트를 고르지 않는다. 각 사이트를 이용하다가 그 사이트의 '소식지' 메뉴에서 받을지 정한다.

export const NEWSLETTER_BASE = '/sosik';
export const NEWSLETTER_MODULE_VERSION = 'ekodi-newsletter-module-1';

export const NEWSLETTER_SITES = Object.freeze({
  church: Object.freeze({
    key: 'church', slug: 'ekodichurch', tenant: 'ekodichurch', name: '에코디교회', home: '/ekodichurch', admin: '/ekodichurch/admin', orgs: ['church'], manager: 'church',
    ai: Object.freeze({ role: '에코디교회 사이트 AI', tone: '따뜻한 목회 서신',
      intro: '주님의 은혜와 평강을 전합니다. 지난 한 달 에코디교회 공동체가 함께 걸어온 이야기를 나눕니다.',
      sections: ['이달의 교회 이야기', '함께 지나온 걸음', '함께 드리는 기도'],
      closing: '늘 기도로 함께해 주셔서 감사합니다. 에코디교회 드림',
      need: ['주일모임·토요모임·심야기도회 등 이달의 예배와 모임', '교회 공동체가 함께한 일', '교회와 지역을 위한 기도제목 2~3가지'] }),
    weekly: Object.freeze({ title: '에코디교회 주간 소식', focus: '교회 공동체', intro: '주님의 은혜와 평강을 전합니다. 지난 한 주 에코디교회 공동체가 함께한 소식을 나눕니다.' }),
  }),
  mission: Object.freeze({
    key: 'mission', slug: 'ekodimission', tenant: 'ekodimission', name: '에코디선교회', home: '/ekodimission', admin: '/ekodimission/admin', orgs: ['mission'], manager: 'mission',
    ai: Object.freeze({ role: '에코디선교회 사이트 AI', tone: '현장을 전하는 선교 편지',
      intro: '외국인 이웃과 함께한 한 달, 무안 선교 현장의 소식을 전합니다.',
      sections: ['선교 현장 소식', '사역의 기록', '선교 기도제목'],
      closing: '기도와 후원으로 함께하는 동역자 여러분께 감사드립니다. 에코디선교회 드림',
      need: ['외국인 이웃 모임·방문·지원 소식 (본인 동의 받은 내용만)', '이달의 사역 기록', '외국인 이웃과 사역자를 위한 기도제목'] }),
    weekly: Object.freeze({ title: '에코디선교회 주간 선교소식', focus: '선교 현장', intro: '외국인 이웃과 함께한 한 주, 무안 선교 현장의 소식을 전합니다.' }),
  }),
  cgma: Object.freeze({
    // 인증·참여 테넌트는 cheonggye(checkin-route.js) — 사이트 관리자 맥락은 두 이름 모두 받는다.
    key: 'cgma', slug: 'cgma', tenant: 'cgma', tenants: Object.freeze(['cgma', 'cheonggye']), name: '청계면상인회', home: '/cgma', admin: '/cgma/admin', orgs: [], manager: 'site',
    ai: Object.freeze({ role: '청계면상인회 사이트 AI', tone: '정중하고 실용적인 상인회 안내',
      intro: '청계면 상인과 주민 여러분, 이달의 상인회 소식을 알려 드립니다.',
      sections: ['상인회 소식', '행사·공지', '회원 가게 소식'],
      closing: '청계면 골목 상권을 함께 살려 주셔서 감사합니다. 청계면상인회 드림',
      need: ['이달 상인회 회의·활동', '다가오는 행사와 공지', '새로 소개할 회원 가게'] }),
    // 2026-12-19 회장 지시: 상인회는 매주 상권 관련 소식(상인회 공지·일정, 공식기관 지원사업·자금·교육·판로·지역·안전 공고)을 모은다.
    weekly: Object.freeze({ title: '청계면상인회 주간 상권소식', focus: '상권', intro: '청계면 상인 여러분, 지난 한 주 우리 상권에 도움이 될 상인회 소식과 지원사업·교육·지역 공고를 모았습니다.' }),
  }),
  platform: Object.freeze({
    key: 'platform', slug: 'ekodi', tenant: '', name: 'EKODI 플랫폼', home: '/', admin: '/admin', orgs: ['shared'], manager: 'operator',
    ai: Object.freeze({ role: 'EKODI 플랫폼 AI', tone: '명료한 서비스 소식',
      intro: '이달 EKODI 플랫폼에서 새로 생기고 나아진 것을 알려 드립니다.',
      sections: ['새 기능과 개선', '운영 기록', '다음 달 계획'],
      closing: 'EKODI는 교회·선교·지역을 잇는 디지털 섬김을 계속하겠습니다. EKODI 드림',
      need: ['이달 새로 연 기능·사이트', '고친 점과 운영 소식', '다음 달 계획'] }),
    weekly: Object.freeze({ title: 'EKODI 주간 플랫폼 소식', focus: '플랫폼', intro: '지난 한 주 EKODI 플랫폼에서 새로 생기고 나아진 것을 알려 드립니다.' }),
  }),
  // 2026-12-19 회장 지시: 소식지 관리는 사이트마다 사이트관리 메뉴에 같은 구조로 둔다(사이트 맞춤 어조·출처).
  biz: siteProfile({ key: 'biz', slug: 'ekodibiz', tenant: 'ekodibiz', tenants: ['ekodibiz', 'ekodi-biz'], name: '에코디비즈', tone: '신뢰를 주는 비즈니스 안내',
    sections: ['비즈 소식', '거래·사업 기록', '다음 계획'], need: ['이번 주 거래·견적·납품 소식', '새 상품·서비스', '다음 주 계획'], focus: '비즈니스' }),
  mnubiz: siteProfile({ key: 'mnubiz', slug: 'mnubiz', tenant: 'mnubiz', name: '국립목포대학교 경영동문회', tone: '정겨운 동문 소식',
    sections: ['동문회 소식', '모임·행사 기록', '동문 소식'], need: ['동문회 모임·행사', '회원 동정과 소식', '다가오는 일정'], focus: '동문회' }),
  jubilee: siteProfile({ key: 'jubilee', slug: 'jubilee', tenant: 'jubilee', name: '희년세상협동조합', tone: '함께 나누는 조합 소식',
    sections: ['조합 소식', '사업 기록', '조합원 안내'], need: ['조합 운영 소식', '이번 주 사업 기록', '조합원 안내 사항'], focus: '조합' }),
  open: siteProfile({ key: 'open', slug: 'open', tenant: 'open', name: '열린유통협동조합', tone: '실용적인 조합 소식',
    sections: ['조합 소식', '유통·판매 기록', '조합원 안내'], need: ['조합 운영 소식', '이번 주 유통·판매 기록', '조합원 안내 사항'], focus: '유통' }),
  mokpo: siteProfile({ key: 'mokpo', slug: 'mokpo-presbytery', tenant: 'mokpo-presbytery', name: '목포노회', tone: '정중한 노회 소식',
    sections: ['노회 소식', '부서·위원회 활동', '기도제목'], need: ['노회 회의·행사', '부서·위원회 활동', '노회와 교회를 위한 기도제목'], focus: '노회' }),
  hammu: siteProfile({ key: 'hammu', slug: 'hammu', tenant: 'hammu', name: '함무시찰회', tone: '정중한 시찰회 소식',
    sections: ['시찰회 소식', '교회 소식', '기도제목'], need: ['시찰회 모임·행사', '시찰 내 교회 소식', '시찰회를 위한 기도제목'], focus: '시찰회' }),
});
// 사이트 하나의 소식지 설정(주소·이름·사이트 AI 어조·주간 머리말). 소식 기록이 없는 사이트는 직접 쓰기로 시작한다.
function siteProfile({ key, slug, tenant, tenants = [tenant], name, tone, sections, need, focus }) {
  return Object.freeze({
    // publicLink:false — 사이트 머리글에 「소식지」 링크를 자동으로 달지 않는다(관리 메뉴만). 첫 호를 내면 켤 수 있다.
    key, slug, tenant, tenants: Object.freeze(tenants), name, home: `/${slug}`, admin: `/${slug}/admin`, orgs: Object.freeze([]), manager: 'site', publicLink: false,
    ai: Object.freeze({ role: `${name} 사이트 AI`, tone, intro: `${name}의 소식을 전합니다.`, sections: Object.freeze(sections), closing: `늘 함께해 주셔서 감사합니다. ${name} 드림`, need: Object.freeze(need) }),
    weekly: Object.freeze({ title: `${name} 주간 소식`, focus, intro: `${name}의 지난 한 주 소식을 전합니다.` }),
  });
}

// 사이트관리자로 표시되는 역할(site-member-menu ROLE_LABELS 의 「사이트관리자」·대표·점주)만 그 사이트 소식지를 관리한다.
export const SITE_ADMIN_ROLES = Object.freeze(new Set(['tenant_admin', 'store_owner', 'platform_admin', 'workspace_admin', 'admin', 'client_admin', 'owner']));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function siteKey(value) { return Object.hasOwn(NEWSLETTER_SITES, value) ? value : ''; }
export function siteBySlug(slug) { return Object.values(NEWSLETTER_SITES).find(s => s.slug === String(slug || '').toLowerCase()) || null; }
export function sitePath(site, sub = '') {
  const s = typeof site === 'string' ? NEWSLETTER_SITES[site] : site;
  return `${NEWSLETTER_BASE}/${s.slug}${sub ? `/${sub}` : ''}`;
}
export function issuePath(n) { return sitePath(n.site, `n/${encodeURIComponent(n.id)}`); }
export function newsletterGroupId(key) { return `newsletter-${key}`; }
// 사이트 마이페이지 「사이트관리 → 소식지 관리」 주소. 사이트 구분값·주소 첫 경로·테넌트 어느 것으로도 찾는다.
const SUBJECT_ALIASES = Object.freeze({ 'ekodi-church': 'church', ekodichurch: 'church', ekodimission: 'mission', 'ekodi-biz': 'biz', 'mokpo-presbytery': 'mokpo' });
export function newsletterSiteForSubject(subject = '') {
  const v = String(subject || '').trim().toLowerCase(); if (!v) return null;
  const key = SUBJECT_ALIASES[v] || v;
  return NEWSLETTER_SITES[key] || Object.values(NEWSLETTER_SITES).find(s => s.slug === v || s.tenant === v || (s.tenants || []).includes(v)) || null;
}
export function newsletterAdminHref(subject = '') {
  const s = newsletterSiteForSubject(subject);
  return s && s.key !== 'platform' ? `${NEWSLETTER_BASE}/${s.slug}/admin?embed=my` : '';
}
// 사이트 관리 권한: 최고관리자는 모든 사이트, 그 밖에는 그 사이트 관리자만.
export function canManageSite(session, key) {
  const s = NEWSLETTER_SITES[key]; if (!s || !session) return false;
  if (session.role === 'operator') return true;
  if ((session.sites || []).includes(key)) return true;
  return (s.manager === 'church' || s.manager === 'mission') && (session.orgs || []).includes(s.manager);
}
// 로그인 사용자의 사이트 활동 맥락(current_site_activity_contexts)에서 관리하는 사이트를 찾는다.
export function managedSitesFromContexts(contexts = []) {
  const out = [];
  for (const c of Array.isArray(contexts) ? contexts : []) {
    const tenant = String(c?.tenant || '').toLowerCase(); const role = String(c?.authorization_role || '').toLowerCase();
    if (!tenant || !SITE_ADMIN_ROLES.has(role)) continue;
    const s = Object.values(NEWSLETTER_SITES).find(x => x.tenant === tenant || (x.tenants || []).includes(tenant));
    if (s && !out.includes(s.key)) out.push(s.key);
  }
  return out;
}

/* ---------------------------------------------------------------- 화면 ---- */
const CSS = `:root{--ink:#16231d;--muted:#5d6b64;--line:#dfe7e2;--bg:#f6f8f6;--green:#1f6a4b;--soft:#e9f3ee}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:"Pretendard","Noto Sans KR",system-ui,sans-serif;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:var(--green)}.wrap{max-width:860px;margin:0 auto;padding:0 16px}
.top{background:#fff;border-bottom:1px solid var(--line)}.top .wrap{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding-top:12px;padding-bottom:12px}
.brand{font-weight:800;font-size:18px;color:var(--ink);text-decoration:none;letter-spacing:-.03em}.menu{display:flex;gap:5px;flex-wrap:wrap}
.menu a{border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:13px;color:var(--ink);text-decoration:none;white-space:nowrap;background:#fff}.menu a.on{background:var(--green);border-color:var(--green);color:#fff}
h1{font-size:clamp(25px,6vw,36px);letter-spacing:-.045em;line-height:1.22;margin:26px 0 8px}.lead{color:var(--muted);margin:0 0 18px}
.box{background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px 18px;margin:0 0 12px}
.sub{background:linear-gradient(135deg,#1f6a4b,#2f7d5a);color:#fff;border:0}.sub p{color:#e3f0e8;margin:2px 0 10px;font-size:13px}.sub form{display:flex;gap:6px;flex-wrap:wrap}
.sub input[type=email]{flex:1 1 200px;border:0;border-radius:12px;padding:10px 12px;font:inherit}.sub label.c{flex-basis:100%;font-size:12px;color:#e3f0e8;display:flex;gap:6px;align-items:flex-start}
.btn{display:inline-block;border:1px solid var(--line);border-radius:12px;padding:9px 14px;background:#fff;color:var(--ink);font:inherit;font-size:14px;text-decoration:none;cursor:pointer}.btn.p{background:var(--green);border-color:var(--green);color:#fff;font-weight:700}.sub .btn{background:#fff;color:var(--green);border-color:#fff;font-weight:700}
.list{display:grid;gap:10px;margin:6px 0 20px}.it{display:grid;grid-template-columns:84px 1fr;gap:14px;align-items:start}.it .cv{width:84px;height:84px;border-radius:14px;object-fit:cover;background:linear-gradient(135deg,#dfeee5,#f3ead6);display:block}
.it h2{font-size:17px;margin:2px 0 4px;letter-spacing:-.03em}.it h2 a{color:inherit;text-decoration:none}.it p{margin:0;color:var(--muted);font-size:14px}.meta{font-size:12px;color:var(--muted);display:flex;gap:8px;flex-wrap:wrap}
.issue h2{font-size:18px;margin:22px 0 6px}.issue ul{padding-left:18px}.ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;margin-top:14px}.ph img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px}
.empty{border:1px dashed var(--line);border-radius:18px;padding:30px 16px;text-align:center;color:var(--muted);background:#fff}.msg{font-size:13px;margin:6px 0 0}.hp{position:absolute;left:-9999px}
.foot{color:var(--muted);font-size:12px;padding:24px 16px 36px}.state{font-size:20px;font-weight:800;margin:4px 0 10px}
@media(max-width:520px){.it{grid-template-columns:64px 1fr}.it .cv{width:64px;height:64px}}`;

function shell({ site, title, description, canonical, active, body, noindex = false }) {
  const link = (href, label, key) => `<a href="${href}"${key === active ? ' class="on" aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta name="ekodi-newsletter-site" content="${esc(site.key)}"><style>${CSS}html.in-frame body>header.top,html.in-frame body>footer.foot{display:none}html.in-frame main.wrap{padding-top:8px}</style><script>/* 사이트 마이페이지 탭(같은 출처 프레임) 안에서는 소식지 자체 머리·바닥을 숨긴다(2026-12-13). */if(window.top!==window.self)document.documentElement.classList.add('in-frame')</script></head><body>
<header class="top"><div class="wrap"><a class="brand" href="${esc(site.home)}">${esc(site.name)}</a><nav class="menu" aria-label="${esc(site.name)} 소식지 메뉴">${link(esc(site.home), '사이트 홈', 'home')}${link(sitePath(site), '소식지', 'list')}${link(sitePath(site, 'my'), '내 소식지 설정', 'my')}</nav></div></header>
<main class="wrap">${body}</main>
<footer class="wrap foot">${esc(site.name)} 소식지 · 에코디 소식지 모듈로 발행합니다 · <a href="${sitePath(site, 'admin')}">사이트 관리자</a></footer></body></html>`;
}

function subscribeBox(site) {
  return `<section class="box sub" aria-label="소식지 받기"><strong>${esc(site.name)} 소식지 받기</strong><p>새 소식지가 공개되면 메일로 보내 드립니다. 언제든 그만 받을 수 있어요. 로그인했다면 <a href="${sitePath(site, 'my')}" style="color:#fff">내 소식지 설정</a>에서 한 번에 켤 수 있습니다.</p>
<form id="nlSub"><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><input type="email" name="email" required placeholder="메일 주소" aria-label="메일 주소"><button class="btn" type="submit">받기 신청</button>
<label class="c"><input type="checkbox" name="consent" required> <span>소식지 발송을 위해 메일 주소를 수집·이용하는 데 동의합니다(수신거부 시까지 보관).</span></label></form><p class="msg" id="nlMsg" role="status"></p></section>
<script>(function(){var f=document.getElementById('nlSub');if(!f)return;f.onsubmit=async function(e){e.preventDefault();var m=document.getElementById('nlMsg');m.textContent='신청하는 중…';
try{var r=await fetch('/api/sosik/subscribe',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:f.email.value,website:f.website.value,consent:f.consent.checked,groups:[${JSON.stringify(newsletterGroupId(site.key))}]})});var d=await r.json().catch(function(){return{}});m.textContent=r.ok?(d.message||'신청되었습니다.'):(d.error||'신청하지 못했습니다.');if(r.ok)f.reset();}catch(x){m.textContent='잠시 후 다시 시도해 주세요.';}};})();</script>`;
}

export function renderSiteNewsletters(site, newsletters = []) {
  const issues = newsletters.filter(n => n.status === 'PUBLISHED' && n.site === site.key);
  const rows = issues.map(n => `<article class="box it">${n.photos?.[0] ? `<img class="cv" src="${esc(n.photos[0])}" alt="" loading="lazy">` : '<span class="cv" aria-hidden="true"></span>'}<div><div class="meta"><span>${esc(n.periodLabel || '')}</span><time>${esc(String(n.publishedAt || '').slice(0, 10))}</time></div>
<h2><a href="${issuePath(n)}">${esc(n.title)}</a></h2>${n.summary ? `<p>${esc(n.summary)}</p>` : ''}</div></article>`).join('');
  return shell({ site, active: 'list', title: `소식지 · ${site.name}`, description: `${site.name}에서 발행한 소식지`, canonical: `https://ekodi.kr${sitePath(site)}`,
    body: `<h1>${esc(site.name)} 소식지</h1><p class="lead">${esc(site.name)}의 소식을 모아 매주 전합니다.</p>${subscribeBox(site)}
<section class="list" aria-label="발행된 소식지">${rows || '<div class="empty">첫 소식지를 준비하고 있습니다.</div>'}</section>` });
}

// 「제목 (기관 · 날짜) | https://…」 → 제목 + 원문 링크(새 창). 주소는 https 만.
function inlineLink(text) {
  const m = / \| (https:\/\/[^\s"'<>]+)$/.exec(text);
  if (!m) return esc(text);
  return `${esc(text.slice(0, m.index))} <a href="${esc(m[1])}" target="_blank" rel="noopener nofollow">원문</a>`;
}
function issueBody(text) {
  const out = []; let list = [];
  const flush = () => { if (list.length) { out.push(`<ul>${list.join('')}</ul>`); list = []; } };
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith('## ')) { flush(); out.push(`<h2>${esc(line.slice(3))}</h2>`); continue; }
    if (/^[•\-*] /.test(line)) { list.push(`<li>${inlineLink(line.slice(2))}</li>`); continue; }
    flush(); out.push(`<p>${esc(line)}</p>`);
  }
  flush(); return out.join('\n');
}
export function renderSiteIssue(site, n) {
  return shell({ site, active: 'list', title: `${n.title} · ${site.name}`, description: n.summary || `${site.name} 소식지`, canonical: `https://ekodi.kr${issuePath(n)}`,
    body: `<article class="box issue" style="margin-top:22px"><div class="meta"><span>${esc(n.periodLabel || '')}</span><time>${esc(String(n.publishedAt || '').slice(0, 10))}</time></div>
<h1 style="margin-top:6px">${esc(n.title)}</h1>${issueBody(n.body)}${n.photos?.length ? `<div class="ph">${n.photos.map(src => `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}</div>` : ''}</article>
${subscribeBox(site)}<p><a class="btn" href="${sitePath(site)}">← ${esc(site.name)} 소식지 목록</a></p>` });
}

// 마이페이지 '소식지 받기 설정' — 그 사이트 하나만 보인다. 로그인한 메일 주소로만 켜고 끈다.
export function renderSiteMy(site) {
  const client = `(function(){var SITE=${JSON.stringify(site.key)};var $=function(i){return document.getElementById(i)};
function tok(){try{var v=JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token')||'null');if(v&&v.access_token&&(!v.expires_at||v.expires_at>Date.now()/1000+60))return v.access_token}catch(e){}try{var t=sessionStorage.getItem('ekodi-auth-token');if(t)return t}catch(e){}return ''}
function login(){var u=new URL('https://ekodi.kr/auth/');u.searchParams.set('return_to',location.href);location.href=u.href}
async function call(method,body){var r=await fetch('/api/sosik/my?site='+SITE,{method:method,cache:'no-store',headers:{authorization:'Bearer '+tok(),'content-type':'application/json'},body:body?JSON.stringify(body):undefined});var d=await r.json().catch(function(){return{}});if(r.status===401){throw Object.assign(new Error('login'),{login:true})}if(!r.ok)throw new Error(d.error||'잠시 후 다시 시도해 주세요.');return d}
function show(d){$('who').textContent=d.email;$('state').textContent=d.subscribed?'받는 중':'받지 않음';$('tg').textContent=d.subscribed?'그만 받기':'소식지 받기';$('tg').className='btn'+(d.subscribed?'':' p');$('tg').dataset.on=d.subscribed?'1':'';$('box').hidden=false;$('need').hidden=true}
async function load(){if(!tok()){$('need').hidden=false;return}try{show(await call('GET'))}catch(x){if(x.login){$('need').hidden=false}else{$('msg').textContent=x.message}}}
$('lg').onclick=login;$('tg').onclick=async function(){$('msg').textContent='저장하는 중…';try{var d=await call('PUT',{subscribed:!$('tg').dataset.on});show(d);$('msg').textContent=d.subscribed?'이제 새 소식지를 메일로 받습니다.':'더 이상 보내지 않습니다.'}catch(x){$('msg').textContent=x.login?'다시 로그인해 주세요.':x.message}};load();})();`;
  return shell({ site, active: 'my', noindex: true, title: `내 소식지 설정 · ${site.name}`, description: `${site.name} 소식지 받기 설정`, canonical: '',
    body: `<h1>내 소식지 설정</h1><p class="lead">${esc(site.name)} 소식지를 메일로 받을지 정합니다. 다른 사이트 설정은 각 사이트에서 따로 정합니다.</p>
<section class="box" id="need" hidden><p>내 메일 주소로 설정하려면 로그인해 주세요.</p><button class="btn p" type="button" id="lg">로그인</button></section>
<section class="box" id="box" hidden><div class="meta">받는 메일 <strong id="who"></strong></div><div class="state" id="state"></div><button class="btn" type="button" id="tg"></button><p class="msg" id="msg" role="status"></p></section>
<script>${client}</script>` });
}

// 머리글 「소식지」를 마이페이지 안 「소식지」 탭으로 옮긴 사이트(2026-12-19 소유자 지시: 교회·선교회부터).
// 이 사이트들의 사용자 화면 머리글에는 소식지 버튼을 달지 않고, 마이페이지의 [data-ekodi-newsletter-panel] 자리에서
// 신청 전이면 「소식지 받기 신청」, 신청했으면 받은 소식지 목록을 보인다.
// 2026-12-20 「계속」: 마이페이지가 있는 모든 등록 사이트로 넓힌다(허브 'ekodi'는 마이페이지가 없어 머리글 링크 유지).
export const NEWSLETTER_HEADER_KEEP = Object.freeze(['ekodi']);
export const NEWSLETTER_IN_MYPAGE = Object.freeze(Object.values(NEWSLETTER_SITES).filter(s => s.tenant && s.publicLink !== false && !NEWSLETTER_HEADER_KEEP.includes(s.tenant)).map(s => s.tenant));

// 소식지 패널 모양 — 바깥 스타일시트(/sosik/embed.css)로만 싣는다(선교회 CSP는 인라인 스타일을 막는다).
export const NEWSLETTER_PANEL_CSS = '.ekodi-nl{display:grid;gap:14px;max-width:760px}.ekodi-nl__card{border:1px solid rgba(31,64,50,.14);border-radius:18px;background:#fff;padding:18px 20px;display:grid;gap:10px}.ekodi-nl__head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.ekodi-nl__head strong{font-size:17px}.ekodi-nl__badge{display:inline-flex;align-items:center;min-height:26px;padding:0 11px;border-radius:999px;font-size:12px;font-weight:800;background:#eef2ef;color:#4b5d55}.ekodi-nl__badge[data-on="1"]{background:#e3f1e8;color:#1f6a43}.ekodi-nl__lead{margin:0;color:#4b5a53;line-height:1.6}.ekodi-nl__note{margin:0;color:#6b7a73;font-size:12.5px;line-height:1.55}.ekodi-nl__row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.ekodi-nl__btn{min-height:42px;padding:0 18px;border-radius:999px;border:1px solid rgba(31,64,50,.22);background:#fff;color:#1f3a2e;font:inherit;font-weight:800;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}.ekodi-nl__btn--primary{background:#2f5d4a;border-color:#2f5d4a;color:#fff}.ekodi-nl__btn[disabled]{opacity:.6;cursor:progress}.ekodi-nl__msg{margin:0;min-height:1em;font-size:13px;color:#2f5d4a}.ekodi-nl__msg:empty{display:none}.ekodi-nl h3{margin:4px 0 0;font-size:15px}.ekodi-nl__list{list-style:none;margin:0;padding:0;display:grid;gap:8px}.ekodi-nl__list li a{display:grid;gap:3px;padding:12px 14px;border:1px solid rgba(31,64,50,.12);border-radius:14px;background:#fbfcfb;color:inherit;text-decoration:none}.ekodi-nl__list li a:hover,.ekodi-nl__list li a:focus-visible{border-color:#2f5d4a;background:#fff}.ekodi-nl__list strong{font-size:15px;line-height:1.4}.ekodi-nl__list small{color:#6b7a73;font-size:12.5px}.ekodi-nl__list p{margin:2px 0 0;color:#4b5a53;font-size:13.5px;line-height:1.5}.ekodi-nl__empty{margin:0;padding:12px 14px;border-radius:14px;background:#f5f7f5;color:#5b6a63;font-size:13.5px}.ekodi-nl__all{justify-self:start;color:#2f5d4a;font-weight:800;text-decoration:none}';

// 마이페이지 「소식지」 패널(모든 사이트 공용). 로그인한 본인 메일로만 신청·해지(/api/sosik/my), 화면은 DOM 으로만 그린다(HTML 주입 없음).
const NEWSLETTER_PANEL_JS = String.raw`function nlPanel(){var host=document.querySelector('[data-ekodi-newsletter-panel]');if(!host||host.getAttribute('data-ekodi-newsletter-ready'))return;
var key=host.getAttribute('data-ekodi-newsletter-panel')||KEY[seg]||'';var site=SITE[key];if(!site)return;host.setAttribute('data-ekodi-newsletter-ready','1');
host.setAttribute('data-auto-i18n-ignore','');host.setAttribute('data-ekodi-user-content','');
var EN=String(new URLSearchParams(location.search).get('lang')||document.documentElement.lang||'').toLowerCase().indexOf('en')===0;function T(ko,en){return EN?en:ko}
if(!document.querySelector('link[data-ekodi-nl-style]')){var st=document.createElement('link');st.rel='stylesheet';st.href='/sosik/embed.css?v=1';st.setAttribute('data-ekodi-nl-style','v1');document.head.appendChild(st)}
function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n}
function tok(){var re=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;var stores=[];try{stores.push(localStorage)}catch(e){}try{stores.push(sessionStorage)}catch(e){}for(var i=0;i<stores.length;i++){try{for(var j=0;j<stores[i].length;j++){var k=stores[i].key(j)||'';if(!re.test(k))continue;try{var raw=JSON.parse(stores[i].getItem(k)||'null');var s=raw&&(raw.currentSession||raw.session||raw);if(s&&s.access_token&&!(Number(s.expires_at)&&Number(s.expires_at)*1000<=Date.now()+15000))return s.access_token}catch(e){}}}catch(e){}}try{return sessionStorage.getItem('ekodi-auth-token')||''}catch(e){return ''}}
function day(v){return String(v||'').slice(0,10)}
function list(items,emptyText){if(!items.length)return el('p','ekodi-nl__empty',emptyText);var ul=el('ul','ekodi-nl__list');items.forEach(function(n){var li=el('li'),a=el('a');a.href=String(n.url||'').indexOf('https://ekodi.kr/')===0?n.url:'/sosik/'+site.slug;a.appendChild(el('strong','',n.title||T('소식지','Newsletter')));var meta=[n.periodLabel,day(n.publishedAt)];if(n.received&&n.receivedAt)meta.push(T('받음 ','Received ')+day(n.receivedAt));a.appendChild(el('small','',meta.filter(Boolean).join(' · ')));if(n.summary)a.appendChild(el('p','',n.summary));li.appendChild(a);ul.appendChild(li)});return ul}
var busy=false;
function frame(on,lead){host.replaceChildren();var wrap=el('div','ekodi-nl'),card=el('section','ekodi-nl__card'),head=el('div','ekodi-nl__head');head.appendChild(el('strong','',T(site.name+' 소식지',site.name+' newsletter')));var badge=el('span','ekodi-nl__badge',on===true?T('받는 중','Subscribed'):on===false?T('받지 않음','Not subscribed'):T('로그인 필요','Sign in'));badge.setAttribute('data-on',on===true?'1':'');head.appendChild(badge);card.appendChild(head);card.appendChild(el('p','ekodi-nl__lead',lead));wrap.appendChild(card);host.appendChild(wrap);return {wrap:wrap,card:card}}
function message(card){var m=el('p','ekodi-nl__msg');m.setAttribute('role','status');card.appendChild(m);return m}
function allLink(wrap){var a=el('a','ekodi-nl__all',T('소식지 전체 보기 →','All newsletters →'));a.href='/sosik/'+site.slug;wrap.appendChild(a)}
function loginHref(){var u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site',key);var back=new URL(location.href);back.searchParams.set('tab','newsletter');u.searchParams.set('return_to',back.href);return u.href}
async function call(method,body){var r=await fetch('/api/sosik/my?site='+encodeURIComponent(key),{method:method,cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+tok(),'content-type':'application/json',accept:'application/json'},body:body?JSON.stringify(body):undefined});var d=await r.json().catch(function(){return {}});if(r.status===401)throw Object.assign(new Error('login'),{login:true});if(!r.ok)throw new Error(d.error||T('잠시 후 다시 시도해 주세요.','Please try again shortly.'));return d}
async function recent(){try{var r=await fetch('/api/sosik/newsletters?site='+encodeURIComponent(key)+'&limit=5',{cache:'no-store',headers:{accept:'application/json'}});var d=r.ok?await r.json():{};return Array.isArray(d.newsletters)?d.newsletters:[]}catch(e){return []}}
async function guest(){var f=frame(null,T('로그인하면 '+site.name+' 소식지를 받기 신청하고, 받은 소식지를 이곳에서 모아 볼 수 있습니다.','Sign in to subscribe to the '+site.name+' newsletter and keep the issues you receive here.'));var row=el('div','ekodi-nl__row'),a=el('a','ekodi-nl__btn ekodi-nl__btn--primary',T('로그인','Sign in'));a.href=loginHref();row.appendChild(a);f.card.appendChild(row);f.wrap.appendChild(el('h3','',T('최근 소식지','Recent newsletters')));var items=await recent();f.wrap.appendChild(list(items,T('첫 소식지를 준비하고 있습니다.','The first newsletter is on its way.')));allLink(f.wrap)}
function paint(d){var items=Array.isArray(d.newsletters)?d.newsletters:[];if(!d.subscribed){var f=frame(false,T(d.email+' 메일로 새 소식지를 받아 보세요.','Receive new newsletters at '+d.email+'.'));f.card.appendChild(el('p','ekodi-nl__note',T('신청하면 소식지 발송을 위해 로그인한 메일 주소를 이용합니다. 언제든 그만 받을 수 있습니다.','Your sign-in email is used only to send this newsletter. You can stop at any time.')));var row=el('div','ekodi-nl__row'),b=el('button','ekodi-nl__btn ekodi-nl__btn--primary',T('소식지 받기 신청','Subscribe'));b.type='button';b.setAttribute('data-ekodi-newsletter-action','subscribe');row.appendChild(b);f.card.appendChild(row);var m=message(f.card);b.onclick=function(){toggle(true,b,m)};f.wrap.appendChild(el('h3','',T('최근 소식지','Recent newsletters')));f.wrap.appendChild(list(items.slice(0,5),T('첫 소식지를 준비하고 있습니다.','The first newsletter is on its way.')));allLink(f.wrap);return}
var got=items.filter(function(n){return n.received}),rest=items.filter(function(n){return !n.received});var g=frame(true,T('받는 메일 '+d.email,'Delivered to '+d.email));g.wrap.appendChild(el('h3','',T('받은 소식지','Received newsletters')));g.wrap.appendChild(list(got,T('아직 이 메일로 받은 소식지가 없습니다. 다음 소식지부터 보내 드립니다.','No issue has been sent to this email yet. The next one will be.')));if(rest.length){g.wrap.appendChild(el('h3','',T('최근 발행 소식지','Recently published')));g.wrap.appendChild(list(rest.slice(0,5),''))}allLink(g.wrap);var row=el('div','ekodi-nl__row'),b=el('button','ekodi-nl__btn',T('그만 받기','Unsubscribe'));b.type='button';b.setAttribute('data-ekodi-newsletter-action','unsubscribe');row.appendChild(b);g.card.appendChild(row);var m=message(g.card);b.onclick=function(){if(window.confirm(T(site.name+' 소식지를 그만 받을까요?','Stop receiving the '+site.name+' newsletter?')))toggle(false,b,m)}}
async function toggle(on,b,m){if(busy)return;busy=true;b.disabled=true;m.textContent=T('저장하는 중…','Saving…');try{var d=await call('PUT',{subscribed:on});paint(d);var mm=host.querySelector('.ekodi-nl__msg');if(mm)mm.textContent=on?T('신청되었습니다. 새 소식지를 메일로 보내 드립니다.','Subscribed. New issues will be emailed to you.'):T('더 이상 보내지 않습니다.','You will no longer receive it.')}catch(x){if(x.login){void guest()}else{m.textContent=x.message;b.disabled=false}}finally{busy=false}}
async function load(){if(busy)return;if(!tok()){void guest();return}frame(null,T('소식지 정보를 확인하고 있습니다.','Checking your newsletter…'));try{paint(await call('GET'))}catch(x){if(x.login){void guest();return}var f=frame(null,T('소식지 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.','Could not load the newsletter. Please try again shortly.'));var b=el('button','ekodi-nl__btn',T('다시 시도','Try again'));b.type='button';b.onclick=load;f.card.appendChild(b)}}
var last=tok();function again(){var now=tok();if(now!==last){last=now;void load()}}
window.addEventListener('storage',again);window.addEventListener('ekodi:auth-state',again);window.addEventListener('ekodi:mission-auth-changed',again);window.addEventListener('focus',again);void load()}`;

// 어느 사이트에나 넣을 수 있는 연결 스크립트. 현재 주소의 첫 경로로 사이트를 찾아
// 머리글 메뉴에 '소식지', 관리자 화면에 '소식지 관리' 링크를 한 번만 단다. 등록되지 않은 사이트에서는 아무 일도 하지 않는다.
// NEWSLETTER_IN_MYPAGE 사이트는 사용자 화면 머리글에 달지 않고, 마이페이지 「소식지」 패널을 그린다.
export function embedScript() {
  const map = Object.fromEntries(Object.values(NEWSLETTER_SITES).filter(s => s.tenant && s.publicLink !== false).map(s => [s.tenant, s.slug]));
  // 패널도 머리글 링크와 같은 범위(publicLink:false 사이트는 첫 호 전까지 제외).
  const shown = Object.values(NEWSLETTER_SITES).filter(s => s.tenant && s.publicLink !== false);
  const keys = Object.fromEntries(shown.map(s => [s.tenant, s.key]));
  const sites = Object.fromEntries(shown.map(s => [s.key, { slug: s.slug, name: s.name }]));
  return `/* ${NEWSLETTER_MODULE_VERSION} embed */(function(){var MAP=${JSON.stringify(map)};var KEY=${JSON.stringify(keys)};var SITE=${JSON.stringify(sites)};var IN_MY=${JSON.stringify(NEWSLETTER_IN_MYPAGE)};var seg=(location.pathname.split('/')[1]||'').toLowerCase();var slug=MAP[seg];
${NEWSLETTER_PANEL_JS}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',nlPanel);else nlPanel();
if(!slug||document.querySelector('[data-ekodi-newsletter-link]'))return;
var p=location.pathname;var my=/^\\/[^/]+\\/(my|mypage)(\\/|$)/.test(p)||/(?:^|[?&])view=my(?:&|$)/.test(location.search);var kind=/^\\/[^/]+\\/admin(\\/|$)/.test(p)?'admin':'public';
function link(k){var a=document.createElement('a');a.href='${NEWSLETTER_BASE}/'+slug+(k==='public'?'':'/'+k);a.textContent=k==='admin'?'소식지 관리':(k==='my'?'내 소식지 설정':'소식지');a.setAttribute('data-ekodi-newsletter-link',k);return a}
/* 2026-12-19: 교회·선교회는 머리글 「소식지」를 마이페이지 「소식지」 탭으로 옮겼다(관리 화면의 '소식지 관리'는 그대로) */
var a=link(kind);var nav=kind==='public'&&IN_MY.indexOf(seg)>=0?null:document.querySelector('[data-ekodi-newsletter-slot]:not([data-ekodi-newsletter-slot="my"])')||document.querySelector('header nav')||document.querySelector('nav');if(nav){a.className=(nav.querySelector('a')||{}).className||'';nav.appendChild(a)}
/* 마이페이지: 공통 마이페이지의 소식지 자리(data-ekodi-newsletter-slot="my")에 소식지 패널(신청·받은 목록)을 그린다 */
function placeMy(){var slot=document.querySelector('[data-ekodi-newsletter-slot="my"]');if(!slot||document.querySelector('[data-ekodi-newsletter-panel]'))return;var host=document.createElement('div');host.setAttribute('data-ekodi-newsletter-panel',KEY[seg]||'');slot.appendChild(host);nlPanel()}
if(my){placeMy();window.addEventListener('ekodi:site-mypage',placeMy)}})();`;
}
