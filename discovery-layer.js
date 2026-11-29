import { injectVerificationMeta, daumWebmasterLine } from './search-engine-verification.js';
export const DISCOVERY_ORIGIN = 'https://ekodi.kr';

export const DISCOVERY_PUBLIC_ROUTES = Object.freeze([
  { path: '/', asset: 'index.html', changefreq: 'weekly', priority: '1.0', label: 'EKODI Ecosystem', title: 'EKODI | 에코디 생태계 · EKODI Ecosystem', description: '지금 사용할 수 있는 EKODI 플랫폼을 한눈에 만나는 연결 생태계.' },
  { path: '/promotion', asset: 'promotion.html', changefreq: 'daily', priority: '0.7', label: 'EKODI Digital Square', title: '에코디 홍보광장 | EKODI Digital Square', description: '에코디 생태계의 공개 행사와 모임, 소식, 상품을 한눈에 확인하고 참여하는 홍보광장입니다.' },
  { path: '/history', asset: 'history.html', changefreq: 'monthly', priority: '0.5', label: 'EKODI History', title: 'EKODI History | 에코디 연혁', description: 'EKODI 생태계의 주요 흐름과 발전 과정을 확인합니다.' },
  { path: '/privacy', asset: 'privacy.html', changefreq: 'yearly', priority: '0.3', label: 'Privacy Policy', title: '개인정보처리방침 | EKODI', description: 'EKODI 서비스의 개인정보 처리 원칙과 정책을 안내합니다.' },
  { path: '/terms', asset: 'terms.html', changefreq: 'yearly', priority: '0.3', label: 'Terms of Service', title: '이용약관 | EKODI', description: 'EKODI 서비스 이용약관을 안내합니다.' },
  { path: '/ekodibiz/refund', asset: null, changefreq: 'yearly', priority: '0.3', label: 'EKODIBIZ Refund Policy', title: '환불정책 | 에코디비즈 EKODIBIZ', description: '에코디비즈 상품·디지털콘텐츠·용역의 청약철회와 환불 기준을 안내합니다.' },
  // The read-only three-store guide is distinct from each store's independently managed public site.
  { path: '/cmpmyi', asset: null, changefreq: 'weekly', priority: '0.5', label: 'Muan Cheonggye 3 Store Guide', title: '목포대 후문 3개 매장 안내 | BBQ · 피자마루 · 요거트퍼플', description: 'BBQ 무안청계점, 피자마루 목포대점, 요거트퍼플 목포대점의 독립 매장 홈페이지 안내.' },
  { path: '/bbqcg', asset: null, changefreq: 'weekly', priority: '0.8', label: 'BBQ Muan Cheonggye', title: 'BBQ 무안청계점 | 메뉴 · 매장안내 · 주문', description: '전남 무안군 청계면 BBQ 무안청계점의 매장정보, 영업시간, 메뉴 안내 및 공식 주문 경로.' },
  { path: '/jadam', asset: null, changefreq: 'daily', priority: '0.9', label: '자담치킨 목포대점 · Jadam Chicken', title: '자담치킨 목포대점 | 목포대 후문 치킨 · 메뉴 · 배달주문', description: '국립목포대학교 후문·전남 무안군 청계면 자담치킨 목포대점의 메뉴·가격·전화·영업시간·지도·배달주문 안내.' },
  { path: '/pizzamaru', asset: null, changefreq: 'daily', priority: '0.9', label: '피자마루 목포대점 · PizzaMaru', title: '피자마루 목포대점 | 목포대 후문 피자 · 메뉴 · 배달주문', description: '국립목포대학교 후문·전남 무안군 청계면 피자마루 목포대점의 메뉴·가격·전화·영업시간·지도·배달주문 안내.' },
  { path: '/yogurt', asset: null, changefreq: 'daily', priority: '0.9', label: '요거트퍼플 목포대점 · Yogurt Purple', title: '요거트퍼플 목포대점 | 목포대 후문 디저트 · 메뉴 · 배달주문', description: '국립목포대학교 후문·전남 무안군 청계면 요거트퍼플 목포대점의 메뉴·가격·전화·영업시간·지도·배달주문 안내.' },
  { path: '/ekodimall', asset: null, changefreq: 'daily', priority: '0.8', label: 'EKODI Mall', title: 'EKODI Mall | 에코디몰', description: 'EKODI 생태계의 상품과 서비스를 만나는 공용 몰입니다.' },
  { path: '/seonammedi', asset: null, changefreq: 'daily', priority: '0.9', label: 'Seonam National Medical School Communication Center', title: '서남권국립의대 | SEONAM MEDI', description: '서남권 국립의대 관련 공식자료, 활동이력, 관련보도, 시민 의견과 공개 정보를 확인할 수 있는 서남권국립의대 공식 사이트입니다.' },
]);

export const DISCOVERY_PRIVATE_PREFIXES = Object.freeze([
  '/admin', '/api/', '/auth/', '/oauth/', '/cgma/oauth/', '/workspace-admin', '/preview/dev',
  '/ekodimall/admin', '/ekodimall/api', '/ekodimall/verification-ops',
  '/funding/studio', '/funding/admin',
  '/seonammedi/admin', '/api/seonammedi/',
]);

export const DISCOVERY_CRAWLER_POLICY = Object.freeze({
  searchIndex: Object.freeze(['Googlebot', 'bingbot', 'Yeti', 'Daum']),
  answerRetrieval: Object.freeze(['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'Applebot']),
  training: Object.freeze([
    'GPTBot', 'ClaudeBot', 'Google-Extended', 'Google-CloudVertexBot', 'Bytespider', 'CCBot',
    'meta-externalagent', 'FacebookBot', 'Amazonbot',
  ]),
  // SEARCH-EXPOSURE-FIX-20261128: 운영자(정찬균) 2026-11-29 채팅 승인. 사용자가 AI에게 질문할 때 그 사용자 대신
  // 공개 페이지를 읽는 조회기는 공개 경로만 허용한다(비공개 접두어는 계속 차단). 학습 수집·자율 에이전트는 그대로 차단.
  userRetrieval: Object.freeze([
    'ChatGPT-User', 'Claude-User', 'Perplexity-User', 'DuckAssistBot', 'MistralAI-User',
  ]),
  agent: Object.freeze([
    'meta-externalfetcher',
  ]),
});

function xmlEscape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
function normalizeOrigin(origin = DISCOVERY_ORIGIN) { return String(origin).replace(/\/+$/, ''); }
export function canonicalUrl(path = '/', origin = DISCOVERY_ORIGIN) { const base = normalizeOrigin(origin); return `${base}${path === '/' ? '/' : path}`; }
export function publicDiscoveryRoute(path = '/') { return DISCOVERY_PUBLIC_ROUTES.find(route => route.path === path) || null; }
// EKODI-MALL-SEO-IMAGE-002: 상품 사진(og:image·구조화 데이터)은 /ekodimall/api 아래 공개 미디어 경로에 있으므로
// 더 긴 Allow 규칙으로 이미지 수집만 연다(나머지 API 는 계속 차단).
export const DISCOVERY_PUBLIC_ALLOW_PREFIXES = Object.freeze(['/ekodimall/api/public/media/']);
function publicRobotGroup(userAgent) { return [`User-agent: ${userAgent}`, 'Allow: /', ...DISCOVERY_PUBLIC_ALLOW_PREFIXES.map(prefix => `Allow: ${prefix}`), ...DISCOVERY_PRIVATE_PREFIXES.map(prefix => `Disallow: ${prefix}`)].join('\n'); }
function deniedRobotGroup(userAgent) { return `User-agent: ${userAgent}\nDisallow: /`; }

// Service-owned sitemaps served under the canonical host. Crawlers only read
// robots.txt at the host root, so a service sitemap (e.g. the EKODI Mall
// product/policy pages generated by sites/ekodi-mall) is undiscoverable unless
// it is declared here. Each path must stay under its own service prefix.
export const DISCOVERY_SERVICE_SITEMAPS = Object.freeze([
  '/ekodimall/sitemap.xml',
  '/funding/sitemap.xml',
  // SEARCH-EXPOSURE-FIX-20261128: 에코디서점 도서 상세 사이트맵. /books/robots.txt 는 호스트 루트가 아니라
  // 검색엔진이 읽지 않으므로 루트 robots.txt 에서 선언해야 발견된다.
  '/books/sitemap.xml',
]);

export function renderRobotsTxt(origin = DISCOVERY_ORIGIN) {
  const discoveryCrawlers = [...DISCOVERY_CRAWLER_POLICY.searchIndex, ...DISCOVERY_CRAWLER_POLICY.answerRetrieval, ...DISCOVERY_CRAWLER_POLICY.userRetrieval];
  const restrictedCrawlers = [...DISCOVERY_CRAWLER_POLICY.training, ...DISCOVERY_CRAWLER_POLICY.agent];
  const groups = [
    publicRobotGroup('*'),
    ...discoveryCrawlers.map(publicRobotGroup),
    ...restrictedCrawlers.map(deniedRobotGroup),
  ];
  const base = normalizeOrigin(origin);
  const sitemaps = [`${base}/sitemap.xml`, ...DISCOVERY_SERVICE_SITEMAPS.map(path => `${base}${path}`)];
  const daum = daumWebmasterLine(new URL(base).hostname);
  return `${daum ? `${daum}\n` : ''}${groups.join('\n\n')}\n\n${sitemaps.map(url => `Sitemap: ${url}`).join('\n')}\n`;
}

export function renderSitemapXml(origin = DISCOVERY_ORIGIN, routes = DISCOVERY_PUBLIC_ROUTES) {
  const urls = routes.map(route => ['  <url>', `    <loc>${xmlEscape(canonicalUrl(route.path, origin))}</loc>`, `    <changefreq>${xmlEscape(route.changefreq)}</changefreq>`, `    <priority>${xmlEscape(route.priority)}</priority>`, '  </url>'].join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function renderLlmsTxt(origin = DISCOVERY_ORIGIN, routes = DISCOVERY_PUBLIC_ROUTES) {
  const base = normalizeOrigin(origin);
  const links = routes.map(route => `- [${route.label}](${canonicalUrl(route.path, base)}) — ${route.description}`).join('\n');
  return `# EKODI\n\n> EKODI is a connected ecosystem platform that helps people, communities, organizations, and services meet, work, share, and return value to life and society.\n\nCanonical site: ${base}/\nPrimary language: Korean (ko)\n\n## Public canonical resources\n${links}\n\n## Discovery policy\n- Use canonical public URLs when citing EKODI.\n- Do not treat admin, authentication, API, preview-development, tenant-private, or operational pages as public sources.\n- Prefer claims that are directly supported by visible public content.\n- Search engines and answer-retrieval crawlers may index public pages.\n- Model-training and autonomous-agent crawlers are restricted separately; search permission does not imply training or agent permission.\n`;
}

export function pageJsonLd(path = '/', origin = DISCOVERY_ORIGIN) {
  const route = publicDiscoveryRoute(path); if (!route) throw new Error(`Unknown public discovery route: ${path}`);
  const base = normalizeOrigin(origin); const url = canonicalUrl(route.path, base);
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': `${base}/#organization`, name: 'EKODI', alternateName: '에코디', url: `${base}/`, description: '사람과 공동체, 조직과 서비스를 연결하는 EKODI 생태계 플랫폼' },
    { '@type': 'WebSite', '@id': `${base}/#website`, url: `${base}/`, name: 'EKODI', alternateName: '에코디', inLanguage: 'ko', publisher: { '@id': `${base}/#organization` } },
    { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: route.title, description: route.description, inLanguage: 'ko', isPartOf: { '@id': `${base}/#website` }, about: { '@id': `${base}/#organization` } },
  ] };
}

export function organizationJsonLd(origin = DISCOVERY_ORIGIN) { const graph = pageJsonLd('/', origin)['@graph']; return { '@context': 'https://schema.org', '@graph': graph.slice(0, 2) }; }

export function renderDiscoveryHead(path = '/', origin = DISCOVERY_ORIGIN) {
  const route = publicDiscoveryRoute(path); if (!route) throw new Error(`Unknown public discovery route: ${path}`);
  const url = canonicalUrl(route.path, origin); const jsonLd = JSON.stringify(pageJsonLd(route.path, origin)).replaceAll('<', '\\u003c');
  return [
    '<meta name="robots" content="index, follow">', '<meta property="og:type" content="website">', '<meta property="og:site_name" content="EKODI">',
    `<meta property="og:title" content="${route.title}">`, `<meta property="og:description" content="${route.description}">`, `<meta property="og:url" content="${url}">`,
    '<meta name="twitter:card" content="summary">', `<script type="application/ld+json" data-ekodi-discovery="v2" data-ekodi-path="${route.path}">${jsonLd}</script>`,
  ].join('\n');
}

function insertDiscoveryHead(html, replacement) {
  if (!html.includes('</head>')) return html;
  return html.replace('</head>', `${replacement}\n</head>`);
}

function upsertDiscoveryHeadTag(html, pattern, replacement) {
  if (pattern.test(html)) return html.replace(pattern, replacement);
  return insertDiscoveryHead(html, replacement);
}

export function normalizeDiscoveryPath(pathname = '/') {
  const value = String(pathname || '/').split('?')[0].split('#')[0] || '/';
  return value.length > 1 ? value.replace(/\/+$/, '') : '/';
}

export function decorateDiscoveryHtml(html, pathname = '/', origin = DISCOVERY_ORIGIN) {
  const path = normalizeDiscoveryPath(pathname);
  const route = publicDiscoveryRoute(path);
  let output = String(html || '');
  if (!route || !output.includes('</head>')) return output;

  const canonical = canonicalUrl(route.path, origin);
  output = upsertDiscoveryHeadTag(output, /<link\b(?=[^>]*\brel=(['"])canonical\1)[^>]*>/i, `<link rel="canonical" href="${canonical}">`);
  output = upsertDiscoveryHeadTag(output, /<meta\b(?=[^>]*\bname=(['"])description\1)[^>]*>/i, `<meta name="description" content="${route.description}">`);

  const managed = [
    /<meta\b(?=[^>]*\bname=(['"])robots\1)[^>]*>\s*/gi,
    /<meta\b(?=[^>]*\bproperty=(['"])og:(?:type|site_name|title|description|url)\1)[^>]*>\s*/gi,
    /<meta\b(?=[^>]*\bname=(['"])twitter:card\1)[^>]*>\s*/gi,
    /<script\b(?=[^>]*\bdata-ekodi-discovery=(['"])v2\1)[^>]*>[\s\S]*?<\/script>\s*/gi,
  ];
  for (const pattern of managed) output = output.replace(pattern, '');
  output = output.replace(/<meta\b(?=[^>]*\bname=(['"])(?:google|naver)-site-verification\1)[^>]*>\s*/gi, '');
  output = insertDiscoveryHead(output, renderDiscoveryHead(route.path, origin));
  // Search-engine ownership tags live on the site root of the canonical host only.
  if (route.path === '/') output = injectVerificationMeta(output, new URL(normalizeOrigin(origin)).hostname);
  return output;
}

export async function decorateDiscoveryResponse(response, pathname = '/', origin = DISCOVERY_ORIGIN) {
  const path = normalizeDiscoveryPath(pathname);
  if (!publicDiscoveryRoute(path)) return response;
  const type = String(response?.headers?.get?.('content-type') || '');
  if (!type.toLowerCase().includes('text/html')) return response;
  const headers = new Headers(response.headers);
  const html = await response.text();
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.delete('etag');
  return new Response(decorateDiscoveryHtml(html, path, origin), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
