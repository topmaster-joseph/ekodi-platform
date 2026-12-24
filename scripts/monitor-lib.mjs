import { readFileSync } from 'node:fs';
import { EKODI_SERVICE_MANIFEST } from '../ekodi-service-manifest.js';

const marketingTenants = JSON.parse(
  readFileSync(new URL('../config/marketing-tenants.json', import.meta.url), 'utf8')
);

const INFRA_SITES = [
  ['root', 'EKODI Root', 'ekodi.kr'],
  ['admin', 'EKODI Control Center', 'ekodi.kr/admin', 'https://ekodi.kr/admin/'],
  ['auth', 'EKODI Auth', 'ekodi.kr/auth', 'https://ekodi.kr/auth/'],
  ['auth-client-js', 'EKODI Auth Client', 'ekodi.kr/auth', 'https://ekodi.kr/auth/client-auth.js'],
  ['auth-router-js', 'EKODI Auth Router', 'ekodi.kr/auth', 'https://ekodi.kr/auth/auth-router.js'],
  ['ai-gateway', 'EKODI AI Gateway', 'ai.ekodi.kr'],
  ['api', 'EKODI API', 'ekodi.kr', 'https://ekodi.kr/api/health'],
  ['finance', 'EKODI Finance API', 'ekodi.kr/api/finance', 'https://ekodi.kr/api/finance/health'],
  ['marketing-publish-api', 'Marketing Publishing API', 'ekodi.kr/marketing-publish-api', 'https://ekodi.kr/marketing-publish-api/health'],
  ['shell-js', 'EKODI Shell JS', 'ekodi.kr', 'https://ekodi.kr/shell/shell.js'],
  ['shell-workspace', 'EKODI Workspace CSS', 'ekodi.kr', 'https://ekodi.kr/shell/workspace.css']
];

const COMMUNITY_CONNECT_SITES = [
  ['community-health', 'Community Health', 'ekodi.kr/community', 'https://ekodi.kr/community/health'],
  ['community-connect', 'EKODI Connect', 'ekodi.kr/community', 'https://ekodi.kr/community/connect/'],
  ['community-connect-app', 'EKODI Connect App', 'ekodi.kr/community', 'https://ekodi.kr/community/connect/app.js'],
  [
    'connect-api-auth-gate',
    'EKODI Connect API Auth Gate',
    'renzehysxirjilvdxacv.supabase.co',
    'https://renzehysxirjilvdxacv.supabase.co/functions/v1/connect-api/health',
    [401]
  ]
];

const BUSINESS_CHAIN_SITES = [
  ['business-health', 'Business OS Health', 'ekodi.kr/business', 'https://ekodi.kr/business/health'],
  ['business-config', 'Business OS Runtime Config', 'ekodi.kr/business', 'https://ekodi.kr/business/config.js'],
  ['business-workspaces', 'Business OS Workspaces', 'ekodi.kr/business', 'https://ekodi.kr/business/api/workspaces'],
  ['business-auth-entry', 'Business OS Auth Entry', 'ekodi.kr/auth', 'https://ekodi.kr/auth/?site=business&return_to=https%3A%2F%2Fekodi.kr%2Fbusiness%2F'],
  ['business-auth-module', 'Business OS Auth Module', 'ekodi.kr', 'https://ekodi.kr/auth/business-auth.js?v=20260826-free-fallback-1'],
  ['business-biz', 'EKODIBIZ Business Hub', 'ekodi.kr/ekodibiz', 'https://ekodi.kr/ekodibiz/'],
  ['business-pay', 'EKODI Business Pay', 'ekodi.kr/ekodibiz/pay', 'https://ekodi.kr/ekodibiz/pay/'],
  ['business-mail', 'EKODI Business Mail', 'ekodi.kr/ekodibiz/mail', 'https://ekodi.kr/ekodibiz/mail/'],
  ['business-trade', 'EKODI Business Trade', 'ekodi.kr/ekoditrade', 'https://ekodi.kr/ekoditrade/']
];

const SERVICE_SITES = EKODI_SERVICE_MANIFEST.services
  .filter(service => service.state !== 'planned')
  .map(service => [
    service.id,
    service.name,
    new URL(service.url).hostname,
    service.url
  ]);

const MARKETING_TENANT_SITES = marketingTenants.tenants.map(row => [
  `marketing-tenant-${row.tenant}`,
  `${row.name} Marketing AI`,
  // A retired alias (redirect_only) is not watched as a service: the canonical ekodi.kr path is.
  row.aliasState === 'redirect_only' ? new URL(row.canonicalUrl).hostname : row.domain,
  row.aliasState === 'redirect_only' ? row.canonicalUrl : `https://${row.domain}${row.landingPath || '/'}`
]);

const MARKETING_PUBLIC_SITES = marketingTenants.tenants
  .filter(row => row.publicSiteDomain)
  .map(row => [
    `marketing-public-${row.tenant}`,
    `${row.name} public site`,
    row.publicSiteDomain,
    `https://${row.publicSiteDomain}/`
  ]);

const MARKETING_PRIVATE_SITES = marketingTenants.tenants
  .filter(row => row.privateSiteDomain && row.visibility === 'private')
  .map(row => [
    `marketing-private-${row.tenant}`,
    `${row.name} private site`,
    row.privateSiteDomain,
    `https://${row.privateSiteDomain}/`
  ]);

const MARKETING_ALIAS_SITES = marketingTenants.tenants.flatMap(row =>
  (row.legacyDomains || []).map((domain, index) => [
    `marketing-alias-${row.tenant}-${index + 1}`,
    `${row.name} legacy alias`,
    domain,
    `https://${domain}/`
  ])
);

// These are intentionally still marked planned in the service manifest, but their
// public endpoints are already live and therefore remain part of operational checks.
const LIVE_PRELAUNCH_SITES = [
  ['prelaunch-mail', 'EKODI Mail', 'ekodi.kr', 'https://ekodi.kr/mail'],
  ['prelaunch-live', 'EKODI Live', 'ekodi.kr', 'https://ekodi.kr/live'],
  ['prelaunch-cloud', 'EKODI Cloud', 'ekodi.kr', 'https://ekodi.kr/cloud']
];

const EXTRA_SITES = [
  ['mission', '에코디선교회', 'youtube.com/@ekodicommunity', 'https://youtube.com/@ekodicommunity'],
  // 에코디공방 (#11160): the page must load, and an invalid estimate must be refused (400)
  // by the Gongbang surface itself — a generic workspace fallback would answer 200 instead.
  ['gongbang', '에코디공방', 'ekodi.kr/gongbang', 'https://ekodi.kr/gongbang/'],
  ['gongbang-surface', '에코디공방 화면 경로', 'ekodi.kr/gongbang', 'https://ekodi.kr/gongbang/api/estimate?module=monitor-probe&quantity=1', [400]]
];

function uniqueSites(sites) {
  const seen = new Set();
  return sites.filter(site => {
    const key = `${site[0]}|${site[3] || `https://${site[2]}`}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const SITE_DEFINITIONS = Object.freeze(uniqueSites([
  ...INFRA_SITES,
  ...COMMUNITY_CONNECT_SITES,
  ...BUSINESS_CHAIN_SITES,
  ...SERVICE_SITES,
  ...MARKETING_TENANT_SITES,
  ...MARKETING_PUBLIC_SITES,
  ...MARKETING_PRIVATE_SITES,
  ...MARKETING_ALIAS_SITES,
  ...LIVE_PRELAUNCH_SITES,
  ...EXTRA_SITES
]));

export function classifyStatus(httpStatus, responseTime) {
  if (!Number.isInteger(httpStatus) || httpStatus < 200 || httpStatus >= 400) return 'offline';
  return responseTime > 2000 ? 'degraded' : 'online';
}

function classifyExpectedStatus(httpStatus, responseTime, expectedStatuses) {
  if (!Array.isArray(expectedStatuses) || expectedStatuses.length === 0) {
    return classifyStatus(httpStatus, responseTime);
  }
  if (!expectedStatuses.includes(httpStatus)) return 'offline';
  return responseTime > 2000 ? 'degraded' : 'online';
}

export async function checkSite(
  [id, name, domain, targetUrl, expectedStatuses],
  { fetchImpl = fetch, clock = () => performance.now(), now = () => new Date() } = {}
) {
  const url = targetUrl || `https://${domain}`;
  const started = clock();
  const checkedAt = now().toISOString();

  try {
    const response = await fetchImpl(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
      headers: { 'user-agent': 'EKODI-Monitor/3.2' }
    });
    await response.body?.cancel();
    const responseTime = Math.round(clock() - started);
    return {
      id,
      name,
      domain,
      url,
      status: classifyExpectedStatus(response.status, responseTime, expectedStatuses),
      httpStatus: response.status,
      responseTime,
      checkedAt,
      expectedStatuses: Array.isArray(expectedStatuses) ? [...expectedStatuses] : null,
      error: null
    };
  } catch (error) {
    return {
      id,
      name,
      domain,
      url,
      status: 'offline',
      httpStatus: null,
      responseTime: Math.round(clock() - started),
      checkedAt,
      expectedStatuses: Array.isArray(expectedStatuses) ? [...expectedStatuses] : null,
      error: error?.name === 'TimeoutError' ? 'timeout' : String(error?.message || error)
    };
  }
}

export function buildPayload(results, generatedAt = new Date().toISOString()) {
  return {
    generatedAt,
    summary: {
      total: results.length,
      online: results.filter(site => site.status === 'online').length,
      degraded: results.filter(site => site.status === 'degraded').length,
      offline: results.filter(site => site.status === 'offline').length
    },
    sites: results
  };
}

function operationalSignature(payload) {
  return JSON.stringify((payload?.sites || []).map(site => ({
    id: site.id,
    status: site.status,
    httpStatus: site.httpStatus,
    error: site.error
  })));
}

export function shouldPublish(previous, next, now = Date.now(), maxAgeMs = 6 * 60 * 60 * 1000) {
  if (!previous?.generatedAt || operationalSignature(previous) !== operationalSignature(next)) return true;
  const previousTime = Date.parse(previous.generatedAt);
  return !Number.isFinite(previousTime) || now - previousTime >= maxAgeMs;
}
