export const TRAFFIC_CLASSIFIER_VERSION = '1.0.0';

const SEARCH_CRAWLER_MARKERS = Object.freeze([
  'googlebot', 'google-inspectiontool', 'bingbot', 'bingpreview', 'duckduckbot',
  'applebot', 'baiduspider', 'yandexbot', 'naverbot', 'yeti/', 'daum',
  'oai-searchbot', 'gptbot', 'chatgpt-user', 'claudebot', 'claude-searchbot',
  'perplexitybot', 'bytespider', 'amazonbot', 'ccbot', 'facebookexternalhit',
  'kakaotalk-scrap', 'slackbot', 'linkedinbot', 'twitterbot'
]);

const AUTOMATION_MARKERS = Object.freeze([
  'curl/', 'wget/', 'python-requests', 'python/', 'go-http-client', 'axios/',
  'libwww-perl', 'okhttp', 'java/', 'headlesschrome', 'phantomjs', 'selenium',
  'puppeteer', 'playwright', 'zgrab', 'masscan', 'nmap', 'httpx', 'sqlmap',
  'nikto', 'censys', 'securityresearch', 'developers.cloudflare.com/security-center',
  'uptimerobot', 'statuscake', 'checkly', 'synthetic-monitor'
]);

const LEGACY_SITE_ALIASES = Object.freeze({
  'ekodichurch.kr': 'church',
  'www.ekodichurch.kr': 'church',
  'ekodibiz.kr': 'biz',
  'www.ekodibiz.kr': 'biz',
  'cgma.or.kr': 'cgma',
  'www.cgma.or.kr': 'cgma',
  'seonammedi.kr': 'seonammedi',
  'www.seonammedi.kr': 'seonammedi',
  // 서남권국립의대.kr — the canonical Korean IDN host of the same site.
  'xn--3e0b8b58jw4co4mnpll3k.kr': 'seonammedi',
  'www.xn--3e0b8b58jw4co4mnpll3k.kr': 'seonammedi'
});
export function normalizeTrafficHost(value) {
  return String(value || '').trim().toLowerCase().replace(/\.$/, '').slice(0, 253);
}

export function trafficSiteIdForHost(value) {
  const host = normalizeTrafficHost(value);
  if (!host) return '';
  if (LEGACY_SITE_ALIASES[host]) return LEGACY_SITE_ALIASES[host];
  if (host === 'ekodi.kr' || host === 'www.ekodi.kr') return 'root';
  if (host.endsWith('.ekodi.kr')) {
    const label = host.slice(0, -'.ekodi.kr'.length).split('.')[0];
    return /^[a-z0-9-]{1,64}$/.test(label) ? label : 'ekodi';
  }
  return host.replace(/[^a-z0-9.-]/g, '').slice(0, 80);
}

// These are *site* identifiers, not arbitrary URL paths. Keep the public
// URL's first segment separate from the browser's self-reported service id.
// Cloudflare zone request aggregates remain host-scoped and are not split here.
export const ROOT_PATH_SITE_IDS = Object.freeze({
  ai:'ai', bible:'bible', books:'books', ekodibooks:'books', community:'community',
  ekodichurch:'church', church:'church', ekodimission:'mission', mission:'mission', ekodibiz:'biz',
  ekodimall:'mall', ekodilab:'lab', cgma:'cgma', cheonggye:'cheonggye',cgconnect:'cheonggye',
  seonammedi:'seonammedi', pgm:'pgm', jadam:'jadam', bbqcg:'bbqcg',
  pizzamaru:'pizzamaru', yogurt:'yogurt', cmpmyi:'cmpmyi',
  joseph:'joseph', live:'live', trade:'trade', journal:'journal',
  publishing:'publishing', invest:'invest', money:'money', social:'social',
  author:'author', business:'business', delivery:'delivery',
  edu:'edu', education:'edu', energy:'energy', support:'support', life:'life',
  management:'management', cafe:'cafe', messenger:'messenger',
  insurance:'insurance', work:'work', space:'space', experience:'experience',
  lab:'lab', pay:'pay', stores:'stores',
  // FOOTER-TRAFFIC-GUARANTEE (2026-11-09): every public ekodi.kr site prefix is
  // registered here; test/footer-traffic-site-registry.test.mjs fails when a new
  // public site ships without an entry (unregistered prefixes return not_site).
  ekodipay:'pay', mall:'mall', 'ekodi-church':'church', cgmurrc:'cgmurrc', raonsiuteo:'raonsiuteo',
  // Worker-routed sites without a dist root; found by the 2026-12-13 site sweep (footer stats 404).
  guro:'guro', homepage:'homepage', mnubiz:'mnubiz',
  jubilee:'jubilee', open:'open', 'business-coop':'business-coop',
  sosik:'sosik', qtin:'qtin', pyeonggongmok:'pyeonggongmok',
  'mokpo-presbytery':'mokpo-presbytery', proposal:'proposal', office:'office', promotion:'promotion', print:'print',
  notifications:'notifications', singles:'singles', learn:'learn', history:'history',
  'local-commerce':'local-commerce', org:'org', hub:'hub', funding:'funding',
  'ekodibiz/trade':'trade', 'ekodibiz/marketing-ai':'marketing',
  'ekodibiz/mall':'mall',
  // 2026-12-04: root-level EKODI public pages (국무회의 이력, 모두의 AI 대응 현황).
  cabinet:'cabinet', 'modu-ai':'modu-ai', pillars:'pillars', stats:'stats', trend:'trend',
  // 2026-12-08: public route-registry surfaces that were counted as root (footer showed 404):
  // 에코디공방, 개발자 포털, 연구, 봉사, 영상서재.
  gongbang:'gongbang', developer:'developer', research:'edu', volunteer:'volunteer', video:'video',
  // 2026-12-13 EKODI-PRESENCE-QR-001: 공통 QR 출석체크(/checkin) — footer showed 404 for the unregistered prefix.
  checkin:'checkin',
  // 2026-12-13 #12047: 에코디여행 허브(/travel) — 교회·선교회 공동 여행 계획.
  travel:'travel',
  // 2026-12-26: 마을공동체(/village) — 바닥글 방문 통계가 계속 '준비 중'이었다.
  village:'village',
  // 2026-12-28: 에코디입시(/admission) — 지역 대학 입시 무료 길잡이.
  admission:'admission',
  // 2026-12-31: 에코디헌법(/constitution) — 쉬운 헌법과 사이트별 적용 현황.
  constitution:'constitution'
});
const KNOWN_SITE_IDS = new Set(Object.values(ROOT_PATH_SITE_IDS));

// sitePath is a *short*, whitelisted route prefix supplied by the shared
// shell, never a raw URL, query, fragment or persistable visit path.
export function trafficSiteIdForVisit(host, sitePath = '', legacyServiceId = '') {
  const normalizedHost = normalizeTrafficHost(host);
  const hostSite = trafficSiteIdForHost(normalizedHost);
  if (normalizedHost.replace(/^www[.]/, '') !== 'ekodi.kr') return hostSite;
  const prefix = String(sitePath || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (prefix) {
    if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(prefix)) return 'root';
    const parts = prefix.split('/');
    return ROOT_PATH_SITE_IDS[prefix] || ROOT_PATH_SITE_IDS[parts[0]] || 'root';
  }
  // Old cached shells did not send sitePath. Keep their site counts intact
  // without accepting arbitrary site names from a public telemetry payload.
  const legacy = String(legacyServiceId || '').trim().toLowerCase();
  return KNOWN_SITE_IDS.has(legacy) ? legacy : 'root';
}

export function classifyTrafficUserAgent(value) {
  const raw = String(value || '').trim();
  const ua = raw.toLowerCase();
  if (/^ekodi-[a-z0-9-]+\//i.test(raw)) {
    return { category:'ekodi_internal', confidence:1, reason:'ekodi-user-agent' };
  }
  if (SEARCH_CRAWLER_MARKERS.some(marker => ua.includes(marker))) {
    return { category:'search_bot', confidence:0.99, reason:'known-crawler' };
  }
  if (!ua) return { category:'other_bot', confidence:0.94, reason:'empty-user-agent' };
  if (AUTOMATION_MARKERS.some(marker => ua.includes(marker))) {
    return { category:'other_bot', confidence:0.96, reason:'automation-user-agent' };
  }
  if (/\b(bot|crawler|spider|scanner|scraper)\b/i.test(raw)) {
    return { category:'other_bot', confidence:0.88, reason:'generic-bot-marker' };
  }
  return { category:'unclassified', confidence:0.35, reason:'browser-or-unknown' };
}
export function isAllowedTelemetryOrigin(origin, configuredOrigins = '') {
  let url;
  try { url = new URL(String(origin || '')); } catch { return false; }
  if (url.protocol !== 'https:') return false;
  const host = normalizeTrafficHost(url.hostname);
  if (host === 'ekodi.kr' || host.endsWith('.ekodi.kr') || LEGACY_SITE_ALIASES[host]) return true;
  const configured = new Set(String(configuredOrigins || '').split(',').map(item => item.trim()).filter(Boolean));
  return configured.has(url.origin);
}

export function emptyTrafficBuckets() {
  return {
    requestTotal:0,
    searchBotRequests:0,
    ekodiInternalRequests:0,
    otherBotRequests:0,
    unclassifiedRequests:0
  };
}

export function addClassifiedRequests(bucket, count, classification) {
  const value = Math.max(0, Number(count) || 0);
  bucket.requestTotal += value;
  if (classification.category === 'search_bot') bucket.searchBotRequests += value;
  else if (classification.category === 'ekodi_internal') bucket.ekodiInternalRequests += value;
  else if (classification.category === 'other_bot') bucket.otherBotRequests += value;
  else bucket.unclassifiedRequests += value;
  return bucket;
}

export function classifiedCoveragePercent(bucket) {
  const total = Math.max(0, Number(bucket?.requestTotal) || 0);
  if (!total) return 0;
  const classified = Math.max(0, Number(bucket.searchBotRequests) || 0)
    + Math.max(0, Number(bucket.ekodiInternalRequests) || 0)
    + Math.max(0, Number(bucket.otherBotRequests) || 0);
  return Math.round((classified / total) * 1000) / 10;
}