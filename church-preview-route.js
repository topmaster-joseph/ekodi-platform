// EKODI-CHURCHES-007 (2026-12-10): private preview of a pre-built church homepage.
// ekodi.kr/churches/preview/<ch-slug>?t=<token>
// The church service lives inside the homepage subscription as its 'church' type (owner decision
// 2026-12-10), so this page previews what that subscription would give the church and links to it.
// Only a link issued by the homepage-subscription administrator (church_service_issue_preview) opens
// the page; every other request gets the same 404 a missing page gets. Responses are never cached,
// indexed, archived or given social-preview metadata, and the token never leaves via Referer.
// Nothing unverified is shown as fact: address, pastor and worship times stay '확인 후 채워집니다'.
import { PRIVATE_HEADERS } from './church-private-site.js';
import { HOMEPAGE_PLAN_FOR_AUDIENCE } from './ekodibiz-homepage-service-page.js';

export const CHURCH_PREVIEW_PREFIX = '/churches/preview/';
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const SLUG = /^ch-[abcdefghijkmnpqrstuvwxyz23456789]{10}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const CSP = "default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const isChurchPreviewPath = (pathname = '') => pathname.startsWith(CHURCH_PREVIEW_PREFIX);

const NOT_FOUND_HTML = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>페이지를 찾을 수 없습니다</title></head><body><main><h1>페이지를 찾을 수 없습니다</h1><p>주소를 다시 확인해 주세요.</p><p><a href="/">에코디 홈으로</a></p></main></body></html>';

function notFound(head) {
  return new Response(head ? null : NOT_FOUND_HTML, { status: 404, headers: { ...PRIVATE_HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'x-ekodi-route': 'churches-preview' } });
}

export function churchPreviewHtml(church) {
  const plans = Object.entries(HOMEPAGE_PLAN_FOR_AUDIENCE.church || {}).map(([plan, text]) => `<li><strong>${esc(plan)}</strong><span>${esc(text)}</span></li>`).join('');
  const until = (() => { try { return new Date(church.expires_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' }); } catch { return ''; } })();
  const where = [church.presbytery, church.district].filter(Boolean).map(esc).join(' · ');
  const hero = church.heroUrl ? `<img class="ch-hero-img" src="${esc(church.heroUrl)}" alt="${esc(church.name)}이 있는 지역 풍경과 교회를 그린 AI 연출 이미지" width="1600" height="900" decoding="async" fetchpriority="high" referrerpolicy="no-referrer" data-ch-hero-photo>` : '';
  const addr = church.address ? `<p class="ch-note" data-ch-address>${esc(church.address)}</p>` : '<p class="ch-note">교회 확인 후 채워집니다.</p>';
  const pastor = church.pastor_name ? `<p class="ch-lead" data-ch-pastor>담임목사 ${esc(church.pastor_name)}</p>` : '';
  const banner = church.admin_view
    ? '<p class="ch-preview-banner" role="note" data-ch-admin-view>최고관리자 <strong>확인용 미리보기</strong>입니다. 30분 동안만 열리고 교회에는 보이지 않습니다.</p>'
    : `<p class="ch-preview-banner" role="note">교회 승인 전 <strong>비공개 미리보기</strong>입니다. 검색되거나 공유 미리보기로 보이지 않으며${until ? `, ${esc(until)}까지 열립니다` : ''}.</p>`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive,nosnippet,noimageindex"><meta name="referrer" content="no-referrer">
<title>${esc(church.name)} 홈페이지 미리보기 (비공개)</title><link rel="stylesheet" href="/churches/app.css?v=2026-12-30.hero1"></head>
<body class="ch"><a class="ch-skip" href="#main">본문 바로가기</a>
${banner}
<main id="main">
<section class="ch-hero${hero ? ' has-photo' : ''}" aria-labelledby="ch-h1">${hero}<p class="ch-kicker">${where}</p><h1 id="ch-h1">${esc(church.name)}</h1>${pastor}
<p class="ch-lead">에코디 홈페이지 구독의 교회 유형으로 미리 준비한 화면입니다. 예배 시간·주소·담임목사 정보는 교회에서 확인해 주시면 채워 넣습니다.</p>${hero ? '<p class="ch-photo-note">대표 사진은 지역 풍경을 바탕으로 AI가 만든 연출 이미지입니다. 교회 실제 사진으로 바꿀 수 있습니다.</p>' : ''}</section>
<section aria-labelledby="ch-worship"><h2 id="ch-worship">예배 안내</h2><p class="ch-note">교회 확인 후 채워집니다.</p></section>
<section aria-labelledby="ch-news"><h2 id="ch-news">교회 소식</h2><p class="ch-note">주보·설교·행사 소식이 이곳에 실립니다.</p></section>
<section aria-labelledby="ch-visit"><h2 id="ch-visit">오시는 길</h2>${addr}</section>
<section aria-labelledby="ch-plan"><h2 id="ch-plan">요금제별로 더해지는 교회 기능</h2><ul class="ch-grid ch-plans">${plans}</ul>
<p class="ch-cta"><a class="ch-btn" href="/homepage?audience=church#church" rel="noreferrer">교회 홈페이지 구독 안내 보기</a></p></section>
</main>
<footer class="ch-foot"><p>이 미리보기는 공개된 노회 교회 목록을 바탕으로 만들었습니다. 공개 여부는 교회 대표의 확인과 승인으로만 결정됩니다.</p></footer>
</body></html>`;
}

export async function routeChurchPreview(request, { fetchImpl = fetch } = {}) {
  const url = new URL(request.url);
  const head = request.method === 'HEAD';
  if (!['GET', 'HEAD'].includes(request.method)) return notFound(head);
  const slug = url.pathname.slice(CHURCH_PREVIEW_PREFIX.length).replace(/\/+$/, '');
  const token = url.searchParams.get('t') || '';
  if (!SLUG.test(slug) || !TOKEN.test(token)) return notFound(head);
  let church = null;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/church_service_preview`, {
      method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_slug: slug, p_token: token }),
    });
    if (r.ok) church = await r.json().catch(() => null);
  } catch { church = null; }
  if (!church || typeof church !== 'object' || !church.name) return notFound(head);
  return new Response(head ? null : churchPreviewHtml({ ...church, heroUrl: `${CHURCH_PREVIEW_PREFIX}${slug}/hero?t=${token}` }), { status: 200, headers: { ...PRIVATE_HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'x-ekodi-route': 'churches-preview' } });
}
