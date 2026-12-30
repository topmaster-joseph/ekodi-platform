import {resolveHomepageDesign} from './homepage-design-catalog.js';
import {HOMEPAGE_DESIGN_CSS,designVariables,renderDesignModule} from './homepage-design-view.js';
import {homepagePhotoPath,homepagePhotosEnabled,HOMEPAGE_PHOTO_NOTE,isChurchSite,CHURCH_HERO_KEY} from './homepage-photo.js';
// EKODIBIZ 홈페이지 구독으로 자동 개설되는 사이트(https://ekodi.kr/hp-xxxxxxxx) 공개 화면.
// 데이터: public.homepage_site_public(p_slug) — 공개 전(준비 중)에는 이름·연락처를 노출하지 않는다.
// 개인·매장·기관·단체·조직·행사 공용 한 페이지 템플릿 + 검색엔진용 구조화 데이터(JSON-LD).
export const HOMEPAGE_SITE_SLUG = /^hp-[a-z0-9]{8}$/;

export function isHomepageSubscriptionSlug(slug = '') {
  return HOMEPAGE_SITE_SLUG.test(String(slug || '').toLowerCase());
}

const AUDIENCE = Object.freeze({
  personal: { label: '개인', schema: 'Person' },
  business: { label: '매장·기업', schema: 'LocalBusiness' },
  institution: { label: '기관·학교', schema: 'Organization' },
  community: { label: '단체', schema: 'Organization' },
  organization: { label: '조직', schema: 'Organization' },
  event: { label: '행사·프로젝트', schema: 'Event' },
});

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tel = (v) => String(v || '').replace(/[^0-9+]/g, '');
const safeHttps = (v) => { try { const u = new URL(String(v || '')); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };

export async function fetchHomepageSite(slug, env, fetchImpl = fetch) {
  if (!isHomepageSubscriptionSlug(slug) || !env?.SUPABASE_URL || !env?.SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const r = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/homepage_site_public`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_slug: String(slug).toLowerCase() }),
    });
    if (!r.ok) return null;
    const d = await r.json().catch(() => null);
    if(d && d.published){
      try{const dr=await fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/homepage_design_read`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({p_slug:String(slug).toLowerCase()})});
        if(dr.ok){const pref=await dr.json();if(pref?.ok&&pref.design){d.design=pref.design;if(pref.plan)d.plan=pref.plan;}}}
      catch{/* Existing sites remain available while the design schema converges. */}
    }
    return d && typeof d === 'object' ? d : null;
  } catch { return null; }
}

export function homepageSiteJsonLd(site, url) {
  const a = AUDIENCE[site.audience] || AUDIENCE.business;
  const ld = { '@context': 'https://schema.org', '@type': a.schema, name: site.display_name, url };
  if (site.intro) ld.description = site.intro;
  if (site.hero_url) ld.image = site.hero_url;
  if (site.phone && a.schema !== 'Event') ld.telephone = site.phone;
  if (site.address) {
    if (a.schema === 'Event') ld.location = { '@type': 'Place', name: site.address, address: site.address };
    else ld.address = site.address;
  }
  if (a.schema === 'LocalBusiness' && site.hours) ld.openingHours = site.hours;
  return JSON.stringify(ld).replace(/</g, '\\u003c');
}

const CSS = `:root{color-scheme:light dark;--bg:#f7f7f3;--card:#fff;--text:#17211c;--muted:#59635d;--line:#dfe4df;--accent:#1f6b4f;--soft:#eef5f0}
@media(prefers-color-scheme:dark){:root{--bg:#101512;--card:#18201b;--text:#edf4ef;--muted:#b0bbb4;--line:#344038;--accent:#8fd2ad;--soft:#202c25}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;line-height:1.7}
main{flex:1;width:100%;max-width:880px;margin:0 auto;padding:28px 16px 48px}
section{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:clamp(18px,4vw,34px);margin-bottom:16px}
.kicker{display:inline-block;padding:3px 10px;border-radius:999px;background:var(--soft);color:var(--accent);font-size:14px;font-weight:800}
h1{margin:.4rem 0;font-size:clamp(1.7rem,6vw,2.4rem);letter-spacing:-.03em}h2{margin:0 0 .6rem;font-size:1.15rem}
p,li,dd{color:var(--muted)}dd a{color:var(--accent)}dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0}dt{font-weight:800}dd{margin:0}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.btn{display:inline-flex;align-items:center;min-height:46px;padding:10px 18px;border-radius:999px;border:2px solid var(--accent);color:var(--accent);font-weight:800;text-decoration:none}.btn.primary{background:var(--accent);color:#fff}
@media(prefers-color-scheme:dark){.btn.primary{color:#0d1a14}}
/* 2026-12-25: 공용 작업공간 셸(workspace.css)이 body 글자·배경을 어두운 테마로 덮어 제목이 흰 바탕에 안 보이던 문제 — 구독 사이트는 자기 디자인 색을 끝까지 유지한다. */
html[data-ekodi-shell-surface] body.design-site.design-site,html body.design-site.design-site{background:var(--bg)!important;color:var(--text)!important}
.design-site :where(h1,h2,h3,h4){color:var(--text)}
footer{width:min(1120px,calc(100% - 32px));margin:0 auto 24px;padding:28px 0 18px;border-top:1px solid var(--line);color:var(--muted);font-size:14px;line-height:1.7}footer a{color:var(--accent)}footer p{margin:.3rem 0}.hp-foot-main{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:20px 40px;align-items:start}.hp-foot-logo{display:block;max-width:140px;max-height:56px;width:auto;height:auto;object-fit:contain;margin-bottom:8px}.hp-foot-name{display:block;font-size:1.15rem;color:var(--text);letter-spacing:-.02em}.hp-foot-tag{margin:.2rem 0 0}.hp-foot-info{list-style:none;margin:0;padding:0;display:grid;gap:4px}.hp-foot-info b{display:inline-block;min-width:4.5em;color:var(--text);font-weight:600}.hp-foot-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.hp-foot-links a{display:inline-flex;align-items:center;min-height:40px;padding:6px 14px;border:1px solid var(--line);border-radius:999px;text-decoration:none;font-size:13px;font-weight:600}.hp-foot-bottom{margin-top:22px;padding-top:14px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 18px;font-size:12px}.hp-foot-bottom p{margin:0}@media(max-width:700px){.hp-foot-main{grid-template-columns:1fr}.hp-foot-bottom{flex-direction:column}}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.hero{display:block;width:100%;max-height:420px;object-fit:cover;border-radius:18px;margin-bottom:16px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.gallery figure{margin:0}.gallery img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block}.gallery figcaption{font-size:12px;color:var(--muted)}
.events{list-style:none;padding:0;margin:0}.events li{padding:8px 0;border-bottom:1px solid var(--line)}.events p{margin:.2rem 0 0}.post{padding:10px 0;border-bottom:1px solid var(--line)}.post h3{margin:0}.post .date{margin:0;font-size:12px}`;

function shell({ title, description, canonical, robots, jsonLd = '', body, design = null, note = '', footer = '' }) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${robots}"><link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:type" content="website">
<style>${CSS}${HOMEPAGE_DESIGN_CSS}</style>${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}</head><body data-ekodi-stats="off" data-ekodi-customer-site="homepage-subscription"${design ? ` class="design-site" data-font="${design.font}" data-density="${design.density}" data-radius="${design.radius}" style="${designVariables(design)}"` : ''}>${body}
${footer || `<footer data-site-shell="footer">${note ? `<p data-homepage-photo-note>${esc(note)}</p>` : ''}<p class="hp-foot-credit">이 홈페이지는 <a href="https://ekodi.kr/homepage">에코디 홈페이지 구독</a>으로 운영됩니다 · © ${new Date().getFullYear()} EKODI(에코디)</p></footer>`}</body></html>`;
}

const MEDIA_PATH = /^hp-[a-z0-9]{8}\/[A-Za-z0-9._-]{1,120}$/;
export function homepageMediaUrl(base, path) {
  if (!base || !MEDIA_PATH.test(String(path || ''))) return '';
  return `${base}${String(path).split('/').map(encodeURIComponent).join('/')}`;
}
const nl2br = (v) => esc(v).replace(/\n/g, '<br>');
const kdate = (v) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${Number(m[2])}월 ${Number(m[3])}일` : ''; };

export function renderHomepageSiteHtml(site, slug, mediaBase = '', { aiPhotos = false } = {}) {
  const canonical = `https://ekodi.kr/${String(slug).toLowerCase()}`;
  if (!site) return { status: 404, html: shell({ title: '페이지를 찾을 수 없습니다 · EKODI', description: '요청한 홈페이지가 없습니다.', canonical, robots: 'noindex,nofollow', body: `<main><section><h1>페이지를 찾을 수 없습니다</h1><p>주소를 다시 확인해 주세요.</p></section></main>` }) };
  if (!site.published) return { status: 200, html: shell({ title: '홈페이지 준비 중 · EKODI', description: '홈페이지를 준비하고 있습니다.', canonical, robots: 'noindex,nofollow', body: `<main data-homepage-site="preparing"><section><span class="kicker">준비 중</span><h1>홈페이지를 준비하고 있습니다</h1><p>신청이 접수되어 개설 준비가 진행 중입니다. 공개되면 이 주소에서 바로 볼 수 있습니다.</p></section></main>` }) };
  const a = AUDIENCE[site.audience] || AUDIENCE.business;
  const name = site.display_name || '';
  const phone = String(site.phone || '').trim();
  const address = String(site.address || '').trim();
  const hours = String(site.hours || '').trim();
  const links = (Array.isArray(site.links) ? site.links : []).map((l) => ({ label: String(l?.label || '').slice(0, 40), url: safeHttps(l?.url) })).filter((l) => l.label && l.url).slice(0, 8);
  const map = address ? `https://map.naver.com/p/search/${encodeURIComponent(address)}` : '';
  const info = [phone && `<dt>전화</dt><dd><a href="tel:${esc(tel(phone))}">${esc(phone)}</a></dd>`, address && `<dt>${a.schema === 'Event' ? '장소' : '주소'}</dt><dd>${esc(address)}</dd>`, hours && `<dt>${a.schema === 'Event' ? '일정' : '운영시간'}</dt><dd>${esc(hours)}</dd>`].filter(Boolean).join('');
  const ownHero = homepageMediaUrl(mediaBase, site.hero);
  const ownGallery = (Array.isArray(site.gallery) ? site.gallery : []).map((g) => ({ url: homepageMediaUrl(mediaBase, g?.path), caption: String(g?.caption || '') })).filter((g) => g.url);
  // 고객 사진이 없으면 사이트 맞춤 실사 연출 사진으로 채운다(고객 사진이 올라오면 그 사진이 항상 우선).
  const hero = ownHero || (aiPhotos ? 'https://ekodi.kr' + homepagePhotoPath(slug, 'hero') + (isChurchSite(site) ? `?k=${CHURCH_HERO_KEY}` : '') : '');
  const gallery = ownGallery.length ? ownGallery : (aiPhotos ? ['g1', 'g2'].map((r) => ({ url: 'https://ekodi.kr' + homepagePhotoPath(slug, r), caption: '' })) : []);
  const usesAiPhotos = aiPhotos && (!ownHero || !ownGallery.length);
  const posts = Array.isArray(site.posts) ? site.posts : [];
  const events = Array.isArray(site.events) ? site.events : [];
  const design=resolveHomepageDesign(site,slug);
  const moduleId=role=>`common-${role}-${String(design.modules[role]||((design.module.layout+design.module.narrative*3+['hero','about','services','gallery','news','events','contact','links','process','faq'].indexOf(role)*7-1)%50+1)).padStart(2,'0')}`;
  const sectionLabels={personal:['활동·연락 안내','작품과 활동'],franchise:['지점 이용 안내','공간과 서비스'],brand:['방문·이용 안내','브랜드와 공간'],food:['방문·이용 안내','음식과 공간'],build:['작업 상담 안내','공간과 작업'],service:['이용·교육 안내','서비스와 교육 현장'],farm:['구매·방문 안내','산지와 상품'],nonprofit:['모임·참여 안내','공동체 활동'],institution:['기관 이용 안내','교육·사업 현장'],organization:['조직·참여 안내','주요 활동'],event:['행사 안내','행사와 장소']}[design.field.id]||['안내','사진'];
  const sections={};
  // 홈페이지구독AI가 자료로 만든 소개·메뉴 설명·자주 묻는 질문(2026-12-29). 고객이 쓴 제목·소개가 항상 우선.
  const ai = site.ai_content && typeof site.ai_content === 'object' ? site.ai_content : {};
  if(ai.about?.body)sections.about=renderDesignModule(moduleId('about'),{id:'about',title:ai.about.title||'소개',body:ai.about.body},design);
  if(Array.isArray(ai.services)&&ai.services.length)sections.services=renderDesignModule(moduleId('services'),{id:'services',title:'안내',items:ai.services.slice(0,8).map(x=>({title:x.title,body:x.body}))},design);
  if(Array.isArray(ai.faq)&&ai.faq.length)sections.faq=renderDesignModule(moduleId('faq'),{id:'faq',title:'자주 묻는 질문',items:ai.faq.slice(0,6).map(x=>({title:x.q,body:x.a}))},design);
  if(info)sections.contact=renderDesignModule(moduleId('contact'),{id:'info',title:sectionLabels[0],items:[phone&&{title:'전화',body:phone},address&&{title:a.schema==='Event'?'장소':'주소',body:address},hours&&{title:a.schema==='Event'?'일정':'운영시간',body:hours}].filter(Boolean)},design);
  if(gallery.length)sections.gallery=renderDesignModule(moduleId('gallery'),{title:sectionLabels[1],items:gallery.map((g,i)=>({image:g.url,caption:g.caption,alt:g.caption||`${name} 사진 ${i+1}`}))},design);
  if(events.length)sections.events=renderDesignModule(moduleId('events'),{title:'일정',items:events.map(e=>({title:e.title,date:kdate(e.event_date)+(e.event_time?' '+e.event_time:''),body:[e.place,e.note].filter(Boolean).join(' · ')}))},design);
  if(posts.length)sections.news=renderDesignModule(moduleId('news'),{id:'posts',title:'소식',items:posts.map(x=>({title:x.title,body:x.body,date:kdate(x.created_at)}))},design);
  const ordered=[...design.order,...Object.keys(sections)].filter((role,i,all)=>all.indexOf(role)===i&&sections[role]);
  const actions=[phone&&{url:'tel:'+tel(phone),label:'전화하기'},map&&{url:map,label:'지도 보기'},...links].filter(Boolean);
  const body = `<main data-homepage-site="${esc(slug)}" data-design-id="${design.module.id}" data-design-version="${design.module.version}">
${renderDesignModule(moduleId('hero'),{kicker:a.label,title:site.headline||ai.tagline||name,body:site.intro||ai.tagline||'',image:hero,imageAlt:name,artwork:!hero,actions},design)}
${ordered.map(role=>sections[role]).join('')}
</main>`;
  // 2026-12-25 소유자 지시 「구독 홈페이지 푸터를 개선해」: 고객 사이트의 푸터는 고객이 주인공 — 이름·연락처·바로가기·고객 저작권을 앞에,
  // 에코디 제작 표기와 AI 사진 안내는 맨 아래 한 줄로 작게. EKODI 저작 표기를 포함해 공용 푸터가 따로 덧붙이지 않게 한다.
  const year = new Date().getFullYear();
  const logoUrl = homepageMediaUrl(mediaBase, site.logo);
  const footInfo = [phone && `<li><b>전화</b><a href="tel:${esc(tel(phone))}">${esc(phone)}</a></li>`, address && `<li><b>${a.schema === 'Event' ? '장소' : '주소'}</b>${esc(address)}</li>`, hours && `<li><b>${a.schema === 'Event' ? '일정' : '운영시간'}</b>${esc(hours)}</li>`].filter(Boolean).join('');
  const footLinks = actions.map((x) => `<a href="${esc(x.url)}"${/^https:/.test(x.url) ? ' rel="noopener"' : ''}>${esc(x.label)}</a>`).join('');
  const footer = `<footer data-site-shell="footer" data-homepage-footer="v2"><div class="hp-foot-main"><div>${logoUrl ? `<img class="hp-foot-logo" src="${esc(logoUrl)}" alt="${esc(name)} 로고" width="120" height="48" loading="lazy">` : ''}<strong class="hp-foot-name">${esc(name)}</strong>${a.label ? `<p class="hp-foot-tag">${esc(a.label)}</p>` : ''}${footLinks ? `<nav class="hp-foot-links" aria-label="바로가기">${footLinks}</nav>` : ''}</div>${footInfo ? `<ul class="hp-foot-info">${footInfo}</ul>` : ''}</div><div class="hp-foot-bottom"><p class="hp-foot-copy">© ${year} ${esc(name)}</p><p class="hp-foot-credit">${usesAiPhotos ? `<span data-homepage-photo-note>${esc(HOMEPAGE_PHOTO_NOTE)}</span> · ` : ''}제작 <a href="https://ekodi.kr/homepage">에코디 홈페이지 구독</a> · © ${year} EKODI(에코디)</p></div></footer>`;
  return { status: 200, html: shell({ title: `${name} · EKODI`, description: site.intro || name, canonical, robots: 'index,follow', jsonLd: homepageSiteJsonLd(site, canonical), body, design, footer }) };
}

export async function renderHomepageSubscriptionSite(request, env, slug, fetchImpl = fetch) {
  const site = await fetchHomepageSite(slug, env, fetchImpl);
  const { status, html } = renderHomepageSiteHtml(site, slug, env?.SUPABASE_URL ? `${env.SUPABASE_URL}/storage/v1/object/public/homepage-media/` : '', { aiPhotos: homepagePhotosEnabled(env) });
  return new Response(request.method === 'HEAD' ? null : html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': site?.published ? 'public, max-age=120' : 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'x-ekodi-route': 'space-homepage-subscription',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
}
