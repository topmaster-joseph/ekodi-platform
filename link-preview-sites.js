// EKODI-LINK-PREVIEW-002 (owner request 2026-12-24): a shared link shows the image of the site it
// belongs to, not the platform-wide EKODI card. One entry per site; the image files live in
// shell/assets/og/sites/ and are rendered by scripts/render-link-preview-images.mjs from this table.
//
// - key: image file name.  - name: og:site_name and image alt.  - paths: public path prefixes (longest wins).
//
// EKODI-LINK-PREVIEW-003 (owner rule 2027-01-01: "항상 해당 사이트가 나오게, 없으면 만들어서"): every public
// site has its own entry and image. test/link-preview-sites.test.mjs fails when a registered site has none;
// `node scripts/render-link-preview-images.mjs --sync` adds the entry and draws the image.
// - shareNoindex: 'home' | 'all'. The site stays out of search engines, but people do share its link,
//   so its home page (or every page) may carry preview tags. Default: noindex pages stay untagged.
const ORIGIN = 'https://ekodi.kr';
export const LINK_PREVIEW_SITE_IMAGE_BASE = `${ORIGIN}/shell/assets/og/sites/`;
export const LINK_PREVIEW_SITE_IMAGE_VERSION = '1';

export const LINK_PREVIEW_SITES = Object.freeze([
  { key: 'christmas-2026-mission', name: '에코디선교회', paths: ['/mission/christmas/2026', '/ekodimission/christmas/2026'] },
  { key: 'christmas-2026-church', name: '에코디교회', paths: ['/church/christmas/2026', '/ekodichurch/christmas/2026'] },
  { key: 'church', name: '에코디교회', paths: ['/church', '/ekodichurch'] },
  { key: 'mission', name: '에코디선교회', paths: ['/mission', '/ekodimission'] },
  { key: 'trade', name: '에코디무역', paths: ['/ekodibiz/trade', '/trade', '/ekoditrade'] },
  { key: 'marketing', name: '에코디 마케팅AI', paths: ['/ekodibiz/marketing-ai'] },
  { key: 'ekodibiz', name: '에코디비즈', paths: ['/ekodibiz', '/biz'] },
  { key: 'homepage', name: '에코디 홈페이지 구독', paths: ['/homepage', '/churches'] },
  { key: 'bible', name: '에코디 말씀대화', paths: ['/bible'] },
  { key: 'print', name: '에코디인쇄', paths: ['/print'], shareNoindex: 'home' },
  { key: 'singles', name: '에코디 동행', paths: ['/singles'] },
  { key: 'lab', name: '에코디연구소', paths: ['/lab', '/ekodilab'] },
  { key: 'books', name: '에코디서점', paths: ['/books', '/ekodibooks'] },
  { key: 'publishing', name: '에코디출판', paths: ['/publishing'] },
  { key: 'edu', name: '에코디교육', paths: ['/edu', '/education'] },
  { key: 'learn', name: '에코디학습', paths: ['/learn'] },
  { key: 'insurance', name: '에코디보험', paths: ['/insurance'] },
  { key: 'village-dorim3', name: '도림3리 백련동마을', paths: ['/village/dorim3', '/village-dorim3'] },
  { key: 'village', name: '에코디 마을공동체', paths: ['/village'] },
  { key: 'cgpass', name: '청계패스', paths: ['/cgpass', '/cgma/pass', '/cheonggye/pass', '/local-commerce'], shareNoindex: 'all' },
  { key: 'cgconnect', name: '청계잇다', paths: ['/cgconnect', '/cheonggye'] },
  { key: 'cgma', name: '청계면상인회', paths: ['/cgma'] },
  { key: 'cgmurrc', name: '청계면 도시재생 주민협의체', paths: ['/cgmurrc'] },
  { key: 'mnubiz', name: '국립목포대학교 경영동문회', paths: ['/mnubiz'] },
  { key: 'mokdaehumun', name: '청계목대후문자율상권조합', paths: ['/mokdaehumun'], shareNoindex: 'home' },
  { key: 'policy', name: '에코디정책', paths: ['/policy'] },
  { key: 'stats', name: '에코디통계', paths: ['/stats'] },
  { key: 'admission', name: '에코디입시', paths: ['/admission'] },
  { key: 'trend', name: '에코디 트렌드', paths: ['/trend'] },
  { key: 'gongbang', name: '에코디공방', paths: ['/gongbang'] },
  { key: 'invest', name: '에코디투자', paths: ['/invest'] },
  { key: 'ai', name: 'EKODI 모두의 AI', paths: ['/ai'] },
  { key: 'live', name: 'EKODI Live', paths: ['/live'] },
  { key: 'funding', name: '에코디 펀딩', paths: ['/funding'] },
  { key: 'jubilee', name: '희년세상협동조합', paths: ['/jubilee'] },
  { key: 'open', name: '열린유통협동조합', paths: ['/open'] },
  { key: 'guro', name: '구로마을 주민 공동 탄원', paths: ['/guro'], shareNoindex: 'home' },
  { key: 'volunteer', name: '에코디 봉사', paths: ['/volunteer'], shareNoindex: 'all' },
  { key: 'journal', name: '에코디 저널', paths: ['/journal'] },
  { key: 'raonsiuteo', name: '라온시우터', paths: ['/raonsiuteo'] },
  { key: 'pyeonggongmok', name: '평공목', paths: ['/pyeonggongmok'] },
  { key: 'bnslove', name: '형제사랑회', paths: ['/bnslove'] },
  { key: 'seonammedi', name: '서남권국립의대', paths: ['/seonammedi'] },
  { key: 'promotion', name: '에코디 홍보광장', paths: ['/promotion'] },
  { key: 'management', name: '에코디경영', paths: ['/management'] },
  { key: 'life', name: '인생AI', paths: ['/life'] },
  { key: 'community', name: 'EKODI Community', paths: ['/community'] },
  { key: 'cafe', name: 'EKODI CAFE', paths: ['/cafe', '/ekodicafe'] },
  { key: 'mall', name: '에코디몰', paths: ['/mall', '/ekodimall'] },
  { key: 'jadam', name: '자담치킨 목포대점', paths: ['/jadam'] },
  { key: 'pizzamaru', name: '피자마루 목포대점', paths: ['/pizzamaru'] },
  { key: 'yogurt', name: '요거트퍼플 목포대점', paths: ['/yogurt'] },
  { key: 'bbqcg', name: 'BBQ 무안청계점', paths: ['/bbqcg'] },
  { key: 'cmpmyi', name: '목포대 후문 매장 안내', paths: ['/cmpmyi'] },
  { key: 'sosik', name: '에코디 소식지', paths: ['/sosik'] },
  { key: 'support', name: '에코디 기회AI', paths: ['/support'] },
  { key: 'delivery', name: '에코디 배달허브', paths: ['/delivery'] },
  { key: 'qtin', name: '큐티인 신청', paths: ['/qtin'] },
  { key: 'ekodipay', name: 'EKODI Pay', paths: ['/ekodipay'] },
  { key: 'author', name: 'Creator AI', paths: ['/author'] },
  { key: 'business', name: 'Business OS', paths: ['/business'] },
  { key: 'work', name: 'EKODI Work', paths: ['/work'] },
  { key: 'social', name: 'EKODI Social', paths: ['/social'] },
  { key: 'energy', name: 'Energy AI', paths: ['/energy'] },
  { key: 'shop', name: '쇼핑플랫폼', paths: ['/shop'] },
  { key: 'money', name: 'EKODI Money', paths: ['/money'] },
  { key: 'media', name: '에코디미디어', paths: ['/media'] },
  { key: 'hub', name: 'EKODI Hub', paths: ['/cloud', '/hub'] },
  { key: 'developer', name: 'EKODI Developer', paths: ['/developer'] },
  { key: 'experience', name: '에코디 체험', paths: ['/experience'] },
  { key: 'history', name: '에코디 역사', paths: ['/history'] },
  { key: 'research', name: 'EKODI Research', paths: ['/research'] },
  { key: 'tax', name: 'EKODI Tax', paths: ['/tax'] },
  { key: 'travel', name: '에코디여행', paths: ['/travel'], shareNoindex: 'all' },
  { key: 'video', name: '에코디 영상서재', paths: ['/video'] },
  { key: 'cinema', name: '에코디영화', paths: ['/cinema', '/film'], shareNoindex: 'home' },
  { key: 'reading', name: '에코디독서', paths: ['/reading'] },
  { key: 'music', name: '에코디뮤직', paths: ['/music'], shareNoindex: 'home' },
  { key: 'photos', name: '에코디사진', paths: ['/photos'], shareNoindex: 'home' },
  { key: 'mokpo-presbytery', name: '목포노회', paths: ['/mokpo-presbytery', '/mokpo-mission'] },
  { key: 'hammu', name: '함무시찰회', paths: ['/hammu'] },
]);

// Independent domains that show an EKODI site: the whole host belongs to that site.
const HOST_ROOTS = Object.freeze({
  'cgma.or.kr': '/cgma', 'www.cgma.or.kr': '/cgma',
  'seonammedi.kr': '/seonammedi', 'www.seonammedi.kr': '/seonammedi',
  'xn--3e0b8b58jw4co4mnpll3k.kr': '/seonammedi', 'www.xn--3e0b8b58jw4co4mnpll3k.kr': '/seonammedi',
});

// Not a site of their own: the platform home and its shared pages, and internal space records.
export const LINK_PREVIEW_PLATFORM_ROOTS = Object.freeze(new Set([
  '', 'privacy', 'terms', 'space', 'preview', 'ekodi', 'business-coop', 'cg',
]));

const BY_PATH = new Map(LINK_PREVIEW_SITES.flatMap(site => site.paths.map(path => [path, site])));

function longestPrefix(path) {
  for (let at = path; at; at = at.slice(0, at.lastIndexOf('/'))) {
    const site = BY_PATH.get(at);
    if (site) return site;
  }
  return null;
}

function normalize(pathname) {
  return ('/' + String(pathname || '').replace(/^\/+|\/+$/g, '')).replace(/\/{2,}/g, '/').toLowerCase();
}

// The site a public path belongs to, or null (platform home and shared pages keep the EKODI card).
export function linkPreviewSiteForPath(pathname) {
  const path = normalize(pathname);
  // /live/{site}/ is that site's broadcast page, not the EKODI Live service page.
  const live = /^\/live(\/.+)$/.exec(path);
  return (live && longestPrefix(live[1])) || longestPrefix(path);
}

export function linkPreviewSiteForUrl(value) {
  try {
    const url = new URL(value);
    if (url.hostname === 'ekodi.kr') return linkPreviewSiteForPath(url.pathname);
    const root = HOST_ROOTS[url.hostname];
    return root ? linkPreviewSiteForPath(root + url.pathname) : null;
  } catch { return null; }
}

export function linkPreviewSiteImage(site) {
  return `${LINK_PREVIEW_SITE_IMAGE_BASE}${site.key}.jpg?v=${LINK_PREVIEW_SITE_IMAGE_VERSION}`;
}

export function mayShareNoindex(pathname) {
  const site = linkPreviewSiteForPath(pathname);
  if (!site?.shareNoindex) return false;
  return site.shareNoindex === 'all' || site.paths.includes(normalize(pathname));
}

// EKODI-LINK-PREVIEW-004: a page of a space without an entry points at a card that is drawn from the live
// page as soon as that page is public (link-preview-card.js). '' for the platform home and shared pages.
export const LINK_PREVIEW_AUTO_BASE = `${ORIGIN}/shell/assets/og/auto/`;
export function linkPreviewAutoKey(pathname) {
  const root = normalize(pathname).split('/')[1] || '';
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(root) && !LINK_PREVIEW_PLATFORM_ROOTS.has(root) ? root : '';
}
export function linkPreviewAutoImageForUrl(value) {
  try {
    const url = new URL(value), key = url.hostname === 'ekodi.kr' ? linkPreviewAutoKey(url.pathname) : '';
    return key ? `${LINK_PREVIEW_AUTO_BASE}${key}.png?v=1` : '';
  } catch { return ''; }
}

// A registered site's own home address, e.g. /work (its inner pages may still be private).
export function isLinkPreviewSiteHome(pathname) {
  return Boolean(BY_PATH.get(normalize(pathname)));
}
