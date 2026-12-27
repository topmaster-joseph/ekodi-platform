import authWorker from './auth-worker.js';
import { handleAgeVerificationRequest, pruneAgeVerification, ageVerificationAdminSnapshot } from './age-verification-core.js';
import { sandboxConfiguration, startInicisSandbox, finishInicisSandbox } from './age-verification-sandbox.js';
import { handlePointsControl } from './points-control.js';
import { handleMailControl } from './mail-control.js';
import { handleContacts, runContactsSchedule, CONTACTS_PREFIX, syncContactsAfterWrite } from './ekodi-contacts.js';
import { handlePhotos, PHOTOS_PREFIX } from './ekodi-photos.js';
import { handleUserCommand, USER_COMMAND_PREFIX } from './ekodi-user-command.js';
import { handleMailDocuments, runMailDocumentsSchedule } from './mail-document-workflow.js';
import { EKODI_SERVICE_MANIFEST } from './ekodi-service-manifest.js';
import { handleLanguageAutomationPublic, handleLanguageTenantAdmin, languageStatusForAdmin, runLanguageAutomation, setLanguagePublication } from './language-automation.js';
import { remotePowerSnapshot, requestRemoteWake } from './remote-power-control.js';
import { analyzeServiceFleet, evaluateTechnologyCandidate } from './evolution-intelligence-runtime.js';
import { evolutionStoreSummary, listEvolutionRecommendations, persistEvolutionReport } from './evolution-intelligence-store.js';
import { analyzeCapabilityEcosystem, capabilityEcosystemSnapshot } from './ekodi-self-automation-engine.js';
import { pruneAdminAssistConversations } from './admin-assist-retention.js';
import { buildPublicPreviewProjection } from './preview-public-projection.js';
import { handleAccessMatrix } from './access-matrix-control.js';
import { listSiteChromeSettings, putSiteChromeSettings } from './site-chrome-runtime.js';
import { platformMaturityProjection } from './platform-maturity-control.js';
import { handleLearningControl } from './learning-control.js';
import { buildEkodiOwnerReport, latestEkodiOwnerReport, listEkodiOwnerReports, persistEkodiOwnerReport } from './ekodi-owner-report.js';
import { ensureSitePublicationRows, getSitePublicationSetting, handleSitePublicationApi, listSitePublicationSettings, putSitePublicationSetting, sitePublicationGuard } from './site-publication-runtime.js';
import { handleAdminConfirmations, handleConfirmationPublic, handleWorkspaceConfirmations } from './payment-receipt-confirmation-control.js';
import { handlePartnerNewsAdmin, handlePartnerNewsPublic } from './church-partner-news.js';

// Provider service registry only. Customer organizations and their sites are managed as
// customer tenants/workspaces through the customer directory, never as EKODI services.
const SERVICE_CATALOG = [
  { id: 'root', name: 'EKODI Root', domain: 'ekodi.kr', url: 'https://ekodi.kr', group: 'platform', defaultState: 'active', defaultMonitor: true },
  { id: 'admin', name: 'EKODI Control Center', domain: 'ekodi.kr/admin', url: 'https://ekodi.kr/admin', group: 'platform', defaultState: 'active', defaultMonitor: true },
  { id: 'api', name: 'EKODI API', domain: 'ekodi.kr', url: 'https://ekodi.kr/api/health', group: 'platform', defaultState: 'active', defaultMonitor: false },
  { id: 'biz', name: '에코디비즈', domain: 'biz.ekodi.kr', url: 'https://biz.ekodi.kr', group: 'business', defaultState: 'planned', defaultMonitor: false },
  { id: 'trade', name: 'EKODI Global Trading', domain: 'ekodi.kr/ekodibiz/trade', url: 'https://ekodi.kr/ekodibiz/trade', group: 'business', defaultState: 'planned', defaultMonitor: false },
  { id: 'mall', name: '에코디몰', domain: 'ekodi.kr/ekodimall', url: 'https://ekodi.kr/ekodimall', group: 'business', defaultState: 'active', defaultMonitor: true },
  { id: 'pay', name: '에코디결제', domain: 'ekodi.kr/ekodipay', url: 'https://ekodi.kr/ekodipay', group: 'business', defaultState: 'planned', defaultMonitor: false },
  { id: 'insurance', name: '에코디보험', domain: 'ekodi.kr/insurance', url: 'https://ekodi.kr/insurance', group: 'business', defaultState: 'planned', defaultMonitor: false },
  { id: 'books', name: '에코디북스', domain: 'books.ekodi.kr', url: 'https://ekodi.kr/books', group: 'knowledge', defaultState: 'active', defaultMonitor: true },
  { id: 'lab', name: '에코디연구소', domain: 'ekodi.kr/ekodilab', url: 'https://ekodi.kr/ekodilab', group: 'knowledge', defaultState: 'active', defaultMonitor: true },
  { id: 'edu', name: 'EKODI Education', domain: 'edu.ekodi.kr', url: 'https://ekodi.kr/education', group: 'knowledge', defaultState: 'planned', defaultMonitor: false },
  { id: 'learn', name: 'EKODI Learning Fabric', domain: 'ekodi.kr/learn', url: 'https://ekodi.kr/learn', group: 'knowledge', defaultState: 'active', defaultMonitor: true },
  { id: 'media', name: '에코디미디어', domain: 'media.ekodi.kr', url: 'https://media.ekodi.kr', group: 'knowledge', defaultState: 'planned', defaultMonitor: false },
  { id: 'church', name: '에코디교회', domain: 'ekodi.kr/ekodichurch', url: 'https://ekodi.kr/ekodichurch', group: 'ministry', defaultState: 'active', defaultMonitor: true },
  { id: 'community', name: '커뮤니티', domain: 'ekodi.kr/community', url: 'https://ekodi.kr/community', group: 'ministry', defaultState: 'active', defaultMonitor: true },
  { id: 'social', name: 'EKODI Social', domain: 'ekodi.kr/social', url: 'https://ekodi.kr/social', group: 'platform', defaultState: 'active', defaultMonitor: true }
];

const VALID_STATES = new Set(['planned', 'active', 'paused']);
const CONTROL_PREFIX = '/api/control';
const PUBLIC_SITE_PREFIX = `${CONTROL_PREFIX}/public-sites`;
const DEVELOPMENT_WORKER = 'https://ekodi-platform-development.ekodi-development.workers.dev';
const ACCOUNT_SERVICE_TARGETS = Object.freeze(EKODI_SERVICE_MANIFEST.services
  .filter(service => service.state !== 'planned')
  .map(service => Object.freeze({
    id: service.id,
    name: service.name,
    host: new URL(service.url).hostname,
    path: `${new URL(service.url).pathname}${new URL(service.url).search}`
  })));

function controlJson(data, status, headers = new Headers()) {
  const responseHeaders = new Headers();
  responseHeaders.set('content-type', 'application/json; charset=utf-8');
  responseHeaders.set('cache-control', 'no-store');
  responseHeaders.set('x-content-type-options', 'nosniff');
  for (const name of ['access-control-allow-origin', 'access-control-allow-headers', 'access-control-allow-methods', 'access-control-max-age', 'vary']) {
    const value = headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}

let controlCatalogSeedPromise;
async function ensureControlCatalog(db) {
  if (controlCatalogSeedPromise) return controlCatalogSeedPromise;
  controlCatalogSeedPromise = (async () => {
    const now = new Date().toISOString();
    const seed = db.prepare(`INSERT OR IGNORE INTO service_controls
      (service_id, state, monitor_enabled, note, updated_at)
      VALUES (?, ?, ?, '', ?)`);
    await db.batch(SERVICE_CATALOG.map(service => seed.bind(
      service.id, service.defaultState, service.defaultMonitor ? 1 : 0, now
    )));
    await ensureSitePublicationRows({ DB: db });
  })();
  try { await controlCatalogSeedPromise; }
  catch (error) { controlCatalogSeedPromise = null; throw error; }
}

async function publicSiteSnapshot(env) {
  return listSitePublicationSettings(env);
}

async function probeEnvironmentService(environment, target) {
  const isDevelopment = environment === 'development';
  const url = isDevelopment
    ? `${DEVELOPMENT_WORKER}${target.path || '/'}`
    : `https://${target.host}${target.path || '/'}`;
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), 8000);
  try {
    const headers = { 'user-agent': 'EKODI-Account-Monitor/1.0' };
    if (isDevelopment) headers['x-ekodi-staging-host'] = target.host;
    const response = await fetch(url, { redirect: 'follow', signal: controller.signal, headers });
    await response.body?.cancel();
    const responseMs = Date.now() - startedAt;
    const status = response.status >= 200 && response.status < 400
      ? (responseMs > 3000 ? 'degraded' : 'online')
      : 'offline';
    return { environment, ...target, status, httpStatus: response.status, responseMs, detail: response.ok ? '' : `HTTP ${response.status}`, checkedAt: new Date().toISOString() };
  } catch (error) {
    return { environment, ...target, status: 'offline', httpStatus: null, responseMs: Date.now() - startedAt, detail: error?.name === 'AbortError' ? 'timeout' : String(error?.message || 'network error').slice(0, 160), checkedAt: new Date().toISOString() };
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency(items, limit, operation) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await operation(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

async function runCloudflareEnvironmentChecks(env) {
  await ensureControlCatalog(env.DB);
  const jobs = [
    ...ACCOUNT_SERVICE_TARGETS.map(target => ({ environment: 'production', target })),
    ...ACCOUNT_SERVICE_TARGETS.map(target => ({ environment: 'development', target }))
  ];
  const checks = await mapWithConcurrency(jobs, 6, ({ environment, target }) => probeEnvironmentService(environment, target));
  const upsert = env.DB.prepare(`INSERT INTO cloudflare_environment_checks
    (environment, service_id, service_name, host, status, http_status, response_ms, detail, checked_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(environment, service_id) DO UPDATE SET
      service_name=excluded.service_name, host=excluded.host, status=excluded.status,
      http_status=excluded.http_status, response_ms=excluded.response_ms,
      detail=excluded.detail, checked_at=excluded.checked_at`);
  await env.DB.batch(checks.map(check => upsert.bind(
    check.environment, check.id, check.name, check.host, check.status,
    check.httpStatus, check.responseMs, check.detail, check.checkedAt
  )));
  return checks;
}

function environmentSummary(environment, rows) {
  const services = rows.filter(row => row.environment === environment).map(row => ({
    id: row.service_id,
    name: row.service_name,
    host: row.host,
    status: row.status,
    httpStatus: row.http_status,
    responseTime: row.response_ms,
    detail: row.detail || '',
    checkedAt: row.checked_at
  }));
  const offline = services.filter(service => service.status === 'offline').length;
  const degraded = services.filter(service => service.status === 'degraded').length;
  return {
    id: environment,
    name: environment === 'production' ? 'EKODI Production' : 'EKODI Development',
    accountId: environment === 'production' ? '6986…d797' : '46aa…c0f',
    deploymentBranch: environment === 'production' ? 'main' : 'development',
    status: offline ? 'offline' : degraded ? 'degraded' : 'online',
    summary: { total: services.length, online: services.length - offline - degraded, degraded, offline },
    checkedAt: services.reduce((latest, service) => service.checkedAt > latest ? service.checkedAt : latest, ''),
    services
  };
}

async function cloudflareAccountSnapshot(env, force = false) {
  await ensureControlCatalog(env.DB);
  const latest = await env.DB.prepare('SELECT MAX(checked_at) AS checked_at FROM cloudflare_environment_checks').first();
  const stale = !latest?.checked_at || Date.now() - Date.parse(latest.checked_at) > 30 * 60 * 1000;
  if (force || stale) await runCloudflareEnvironmentChecks(env);
  const rows = await env.DB.prepare('SELECT * FROM cloudflare_environment_checks ORDER BY environment, service_name').all();
  return {
    generatedAt: new Date().toISOString(),
    accounts: ['production', 'development'].map(environment => environmentSummary(environment, rows.results))
  };
}

async function sessionCheck(request, env) {
  const url = new URL(request.url);
  url.pathname = '/api/session';
  url.search = '';
  const sessionRequest = new Request(url.toString(), {
    method: 'GET',
    headers: request.headers
  });
  const response = await authWorker.fetch(sessionRequest, env);
  if (!response.ok) return { response };
  return { response, session: await response.clone().json() };
}

async function adminIdForSession(env, session) {
  const row = await env.DB.prepare('SELECT id FROM admins WHERE email = ?').bind(session.email).first();
  return row?.id || null;
}

async function writeAudit(env, session, action, resource, detail = '') {
  const adminId = await adminIdForSession(env, session);
  await env.DB.prepare(`INSERT INTO audit_logs
    (admin_id, action, resource, detail, created_at)
    VALUES (?, ?, ?, ?, ?)`)
    .bind(adminId, action, resource, String(detail).slice(0, 500), new Date().toISOString()).run();
}

async function writeSitePublicationAudit(env, payload) {
  const site = payload?.site, authority = payload?.authority;
  const adminId = authority?.platformSession ? await adminIdForSession(env, authority.platformSession) : null;
  const detail = JSON.stringify({
    siteId: site?.id || '',
    publicStatus: site?.publicStatus || '',
    actor: authority?.actor || '',
    scope: authority?.scope || 'site'
  }).slice(0,500);
  await env.DB.prepare(`INSERT INTO audit_logs (admin_id, action, resource, detail, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(adminId, 'site_publication.update', site?.canonicalUrl || site?.id || 'site', detail, new Date().toISOString()).run();
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function probeService(service) {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), 8000);
  try {
    const response = await fetch(service.url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'EKODI-Control-Center/4.0' }
    });
    const responseMs = Date.now() - startedAt;
    const httpStatus = response.status;
    let status = 'offline';
    if (httpStatus >= 200 && httpStatus < 400) status = responseMs > 2500 ? 'degraded' : 'online';
    else if (httpStatus >= 400 && httpStatus < 500) status = 'degraded';
    return {
      serviceId: service.id,
      status,
      httpStatus,
      responseMs,
      detail: response.ok ? '' : `HTTP ${httpStatus}`,
      checkedAt: new Date().toISOString()
    };
  } catch (error) {
    return {
      serviceId: service.id,
      status: 'offline',
      httpStatus: null,
      responseMs: Date.now() - startedAt,
      detail: error?.name === 'AbortError' ? 'timeout' : String(error?.message || 'network error').slice(0, 160),
      checkedAt: new Date().toISOString()
    };
  } finally {
    clearTimeout(timer);
  }
}

function serviceCheckHour(iso) {
  return `${String(iso || "").slice(0, 13)}:00:00.000Z`;
}

async function runChecks(env) {
  await ensureControlCatalog(env.DB);
  const controls = await env.DB.prepare('SELECT * FROM service_controls').all();
  const byId = new Map(controls.results.map(row => [row.service_id, row]));
  const targets = SERVICE_CATALOG.filter(service => {
    const control = byId.get(service.id);
    return control?.state === 'active' && Boolean(control?.monitor_enabled);
  });
  const checks = await Promise.all(targets.map(probeService));
  if (checks.length) {
    const raw = env.DB.prepare(`INSERT INTO service_checks
      (service_id, status, http_status, response_ms, detail, checked_at)
      VALUES (?, ?, ?, ?, ?, ?)`);
    const latest = env.DB.prepare(`INSERT INTO service_check_latest
      (service_id, status, http_status, response_ms, detail, checked_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(service_id) DO UPDATE SET
        status=excluded.status, http_status=excluded.http_status, response_ms=excluded.response_ms,
        detail=excluded.detail, checked_at=excluded.checked_at`);
    const hourly = env.DB.prepare(`INSERT INTO service_check_hourly
      (service_id, bucket_start, checks, online_checks, degraded_checks, offline_checks, response_ms_total, max_response_ms)
      VALUES (?, ?, 1, ?, ?, ?, ?, ?)
      ON CONFLICT(service_id, bucket_start) DO UPDATE SET
        checks=service_check_hourly.checks+1,
        online_checks=service_check_hourly.online_checks+excluded.online_checks,
        degraded_checks=service_check_hourly.degraded_checks+excluded.degraded_checks,
        offline_checks=service_check_hourly.offline_checks+excluded.offline_checks,
        response_ms_total=service_check_hourly.response_ms_total+excluded.response_ms_total,
        max_response_ms=CASE
          WHEN excluded.max_response_ms IS NULL THEN service_check_hourly.max_response_ms
          WHEN service_check_hourly.max_response_ms IS NULL THEN excluded.max_response_ms
          ELSE MAX(service_check_hourly.max_response_ms, excluded.max_response_ms)
        END`);
    const statements = [];
    for (const check of checks) {
      const values = [check.serviceId, check.status, check.httpStatus, check.responseMs, check.detail, check.checkedAt];
      statements.push(raw.bind(...values), latest.bind(...values));
      statements.push(hourly.bind(check.serviceId, serviceCheckHour(check.checkedAt), check.status==='online'?1:0,
        check.status==='degraded'?1:0, check.status==='offline'?1:0, Number(check.responseMs || 0), check.responseMs));
    }
    await env.DB.batch(statements);
  }
  const retentionCutoff = new Date(Date.now() - 30 * 86400000).toISOString();
  const rollupCutoff = new Date(Date.now() - 32 * 86400000).toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM service_checks WHERE checked_at < ?').bind(retentionCutoff),
    env.DB.prepare('DELETE FROM service_check_hourly WHERE bucket_start < ?').bind(rollupCutoff)
  ]);
  return checks;
}

async function newestCheckTime(env) {
  const row = await env.DB.prepare('SELECT checked_at FROM service_check_latest ORDER BY checked_at DESC LIMIT 1').first();
  return row?.checked_at || null;
}

async function serviceSnapshot(env) {
  await ensureControlCatalog(env.DB);
  const statsSince = new Date(Date.now() - 24 * 60 * 60 * 1000);
  statsSince.setUTCMinutes(0, 0, 0);
  const [controls, latest, stats] = await Promise.all([
    env.DB.prepare('SELECT * FROM service_controls').all(),
    env.DB.prepare('SELECT * FROM service_check_latest').all(),
    env.DB.prepare(`SELECT service_id,
        SUM(checks) AS checks,
        SUM(online_checks) AS online_checks,
        SUM(degraded_checks) AS degraded_checks,
        SUM(offline_checks) AS offline_checks,
        ROUND(CASE WHEN SUM(checks) > 0 THEN CAST(SUM(response_ms_total) AS REAL) / SUM(checks) ELSE NULL END) AS avg_response_ms,
        MAX(max_response_ms) AS max_response_ms
      FROM service_check_hourly
      WHERE bucket_start >= ?
      GROUP BY service_id`)
      .bind(statsSince.toISOString()).all()
  ]);
  const controlById = new Map(controls.results.map(row => [row.service_id, row]));
  const latestById = new Map(latest.results.map(row => [row.service_id, row]));
  const statsById = new Map(stats.results.map(row => [row.service_id, row]));
  return SERVICE_CATALOG.map(service => {
    const control = controlById.get(service.id);
    const check = latestById.get(service.id);
    const metric = statsById.get(service.id);
    const checks = Number(metric?.checks || 0);
    const availableChecks = Number(metric?.online_checks || 0) + Number(metric?.degraded_checks || 0);
    return {
      id: service.id, name: service.name, domain: service.domain, url: service.url, group: service.group,
      state: control?.state || service.defaultState,
      monitorEnabled: Boolean(control?.monitor_enabled), note: control?.note || '', updatedAt: control?.updated_at || '',
      latest: check ? { status: check.status, httpStatus: check.http_status, responseTime: check.response_ms,
        detail: check.detail || '', checkedAt: check.checked_at } : null,
      stats24h: {
        checks,
        availabilityPercent: checks ? Math.round((availableChecks / checks) * 10000) / 100 : null,
        averageResponseTime: metric?.avg_response_ms ?? null,
        maxResponseTime: metric?.max_response_ms ?? null,
        online: Number(metric?.online_checks || 0), degraded: Number(metric?.degraded_checks || 0),
        offline: Number(metric?.offline_checks || 0)
      }
    };
  });
}

async function overview(env) {
  await ensureControlCatalog(env.DB);
  const newest = await newestCheckTime(env);
  const stale = !newest || Date.now() - new Date(newest).getTime() > 12 * 60 * 1000;
  if (stale) await runChecks(env);

  const services = await serviceSnapshot(env);
  const monitored = services.filter(service => service.state === 'active' && service.monitorEnabled && service.latest);
  const summary = {
    total: monitored.length,
    online: monitored.filter(service => service.latest.status === 'online').length,
    degraded: monitored.filter(service => service.latest.status === 'degraded').length,
    offline: monitored.filter(service => service.latest.status === 'offline').length
  };
  const stateSummary = {
    active: services.filter(service => service.state === 'active').length,
    planned: services.filter(service => service.state === 'planned').length,
    paused: services.filter(service => service.state === 'paused').length,
    monitored: services.filter(service => service.monitorEnabled).length
  };
  const sites = monitored.map(service => ({
    id: service.id,
    name: service.name,
    domain: service.domain,
    url: service.url,
    status: service.latest.status,
    httpStatus: service.latest.httpStatus,
    responseTime: service.latest.responseTime,
    checkedAt: service.latest.checkedAt,
    availability24h: service.stats24h.availabilityPercent,
    averageResponse24h: service.stats24h.averageResponseTime
  }));
  return {
    schemaVersion: 5,
    generatedAt: new Date().toISOString(),
    summary,
    states: stateSummary,
    sites,
    services
  };
}

async function publicPreviewSnapshot(env) {
  await ensureControlCatalog(env.DB);
  const [serviceRows, environmentRows] = await Promise.all([
    env.DB.prepare('SELECT service_id, status, http_status, response_ms, checked_at FROM service_check_latest').all(),
    env.DB.prepare("SELECT service_id, status, http_status, response_ms, checked_at FROM cloudflare_environment_checks WHERE environment = 'production'").all().catch(() => ({ results:[] }))
  ]);
  const latest = new Map();
  for (const row of [...(environmentRows.results || []), ...(serviceRows.results || [])]) {
    const id = String(row.service_id || '');
    if (!id) continue;
    const previous = latest.get(id);
    if (!previous || String(row.checked_at || '') > String(previous.checkedAt || '')) {
      latest.set(id, { status:row.status, httpStatus:row.http_status, responseTime:row.response_ms, checkedAt:row.checked_at });
    }
  }
  return { generatedAt:new Date().toISOString(), services:[...latest.entries()].map(([id, item]) => ({ id, latest:item })) };
}

const PUBLIC_PREVIEW_PATH = '/api/public/preview/map';
const PUBLIC_PREVIEW_ORIGINS = new Set(['https://ekodi.kr']);

function publicPreviewHeaders(request) {
  const headers = new Headers({
    'content-type':'application/json; charset=utf-8',
    'cache-control':'public, max-age=15, s-maxage=30, stale-while-revalidate=60',
    'x-content-type-options':'nosniff',
    'referrer-policy':'no-referrer',
    'vary':'Origin',
  });
  const origin = String(request.headers.get('origin') || '');
  if (PUBLIC_PREVIEW_ORIGINS.has(origin)) headers.set('access-control-allow-origin', origin);
  return headers;
}

async function handlePublicPreview(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== PUBLIC_PREVIEW_PATH) return null;
  if (request.method === 'OPTIONS') {
    const headers = publicPreviewHeaders(request);
    headers.set('access-control-allow-methods', 'GET, OPTIONS');
    headers.set('access-control-max-age', '86400');
    return new Response(null, { status:204, headers });
  }
  if (request.method !== 'GET') return controlJson({ error:'Method not allowed' }, 405);
  const origin = String(request.headers.get('origin') || '');
  if (origin && !PUBLIC_PREVIEW_ORIGINS.has(origin)) return controlJson({ error:'Origin not allowed' }, 403);
  try {
    const projection = buildPublicPreviewProjection(await publicPreviewSnapshot(env), {
      scope:url.searchParams.get('scope') || 'ekodi',
      mode:url.searchParams.get('mode') || 'platform',
    });
    return new Response(JSON.stringify(projection), { status:200, headers:publicPreviewHeaders(request) });
  } catch (error) {
    if (error instanceof TypeError) return controlJson({ error:'Unsupported preview scope or mode' }, 400);
    throw error;
  }
}

async function evolutionSnapshot(env, force = false) {
  if (force) await runChecks(env);
  const controlOverview = await overview(env);
  const live = analyzeServiceFleet(controlOverview, {
    sourceUrl: 'https://admin.ekodi.kr/#ai-ops'
  });
  await persistEvolutionReport(env.DB, live);
  const [recommendations, store] = await Promise.all([
    listEvolutionRecommendations(env.DB, { limit: 100 }),
    evolutionStoreSummary(env.DB)
  ]);
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    policy: 'verification_first_security_native_self_evolving',
    live,
    store,
    recommendations
  };
}

async function ownerReportSnapshot(env, options = {}) {
  const force = options.force === true;
  const persist = options.persist === true;
  if (force) await runChecks(env);
  const controlOverview = await overview(env);
  const liveEvolution = options.evolution || await evolutionSnapshot(env);
  const previous = await latestEkodiOwnerReport(env.DB);
  const current = buildEkodiOwnerReport({
    overview: controlOverview,
    evolution: liveEvolution,
    previous,
    generatedAt: new Date().toISOString(),
  });
  const persistence = persist
    ? await persistEkodiOwnerReport(env.DB, current)
    : { persisted:false, reason:'read_only_projection' };
  const reports = await listEkodiOwnerReports(env.DB, { limit: Math.max(1, Math.min(50, Number(options.limit || 10) || 10)) });
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    reportOwner: 'ekodi-orchestrator',
    chatgptTriggerRequired: false,
    current,
    latestPersisted: reports[0] || null,
    reports,
    persistence,
  };
}

async function handleControl(request, env) {
  if (!env.DB) return controlJson({ error: '데이터베이스 연결이 설정되지 않았습니다.' }, 503);
  const auth = await sessionCheck(request, env);
  if (!auth.session) return auth.response;
  await ensureControlCatalog(env.DB);

  const url = new URL(request.url);
  const path = url.pathname;

  const pointsOverview = await handlePointsControl(request, env, auth.session, auth.response.headers);
  if(pointsOverview)return pointsOverview;

  if (path === `${CONTROL_PREFIX}/confirmations` || path.startsWith(`${CONTROL_PREFIX}/confirmations/`)) {
    const response = await handleAdminConfirmations(request, env, auth.session);
    if (response) return response;
  }

  // KG Inicis TEST sandbox is guarded by the platform's Google-only super-admin
  // session. It never writes age_verification_grants or changes service eligibility.
  const ageSandboxBase = `${CONTROL_PREFIX}/age-verification/sandbox`;
  if (path === ageSandboxBase || path === ageSandboxBase + '/start' || path === ageSandboxBase + '/finish') {
    if (String(auth.session.role || '') !== 'super_admin')
      return controlJson({ error: 'super_admin_required' }, 403, auth.response.headers);
    if (request.method === 'GET' && path === ageSandboxBase)
      return controlJson(sandboxConfiguration(env), 200, auth.response.headers);
    if (request.method !== 'POST' || path === ageSandboxBase)
      return controlJson({ error: 'method_not_allowed' }, 405, auth.response.headers);
    if (request.headers.get('origin') !== 'https://ekodi.kr')
      return controlJson({ error: 'origin_not_allowed' }, 403, auth.response.headers);
    const body = await readJson(request);
    if (!body || typeof body !== 'object' || Array.isArray(body))
      return controlJson({ error: 'invalid_payload' }, 400, auth.response.headers);
    const allowed = path.endsWith('/start') ? [] : ['identityVerificationId'];
    if (Object.keys(body).some(k => !allowed.includes(k)))
      return controlJson({ error: 'invalid_payload' }, 400, auth.response.headers);
    const adminId = await adminIdForSession(env, auth.session);
    const result = path.endsWith('/start')
      ? await startInicisSandbox(env, adminId)
      : await finishInicisSandbox(env, adminId, body.identityVerificationId);
    return controlJson(result.body, result.status, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/age-verification`) {
    return controlJson(await ageVerificationAdminSnapshot(env), 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/overview`) {
    return controlJson(await overview(env), 200, auth.response.headers);
  }

  const accessMatrix = await handleAccessMatrix(request, env, auth.session);
  if (accessMatrix) {
    if (accessMatrix.status === 200 && request.method !== 'GET') await writeAudit(env, auth.session, 'access-matrix.change', accessMatrix.body.site, `revision ${accessMatrix.body.revision}`);
    return controlJson(accessMatrix.body, accessMatrix.status, auth.response.headers);
  }

  if (path === `${CONTROL_PREFIX}/site-chrome`) {
    if (String(auth.session.role || '') !== 'super_admin') return controlJson({ error: '최고관리자 권한이 필요합니다.' }, 403, auth.response.headers);
    if (request.method === 'GET') return controlJson({ sites: await listSiteChromeSettings(env) }, 200, auth.response.headers);
  }

  const siteChromeMatch = path.match(/^\/api\/control\/site-chrome\/([a-z0-9-]+)$/);
  if (siteChromeMatch && request.method === 'PUT') {
    if (String(auth.session.role || '') !== 'super_admin') return controlJson({ error: '최고관리자 권한이 필요합니다.' }, 403, auth.response.headers);
    const body = await readJson(request);
    if (!body || typeof body !== 'object') return controlJson({ error: '헤더·푸터 설정 형식을 확인해 주세요.' }, 400, auth.response.headers);
    const site = await putSiteChromeSettings(env, siteChromeMatch[1], body, auth.session.email);
    if (!site) return controlJson({ error: '관리 대상 사이트를 찾을 수 없습니다.' }, 404, auth.response.headers);
    await writeAudit(env, auth.session, 'site_chrome.update', site.subjectKey, JSON.stringify({ siteName: site.siteName, version: site.version }));
    return controlJson({ site }, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === PUBLIC_SITE_PREFIX) {
    if (auth.session.role !== 'super_admin') return controlJson({ error: '최고관리자 권한이 필요합니다.', code: 'SITE_PUBLICATION_FORBIDDEN' }, 403, auth.response.headers);
    return controlJson({ sites: await publicSiteSnapshot(env) }, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/language-status`) {
    return controlJson(await languageStatusForAdmin(env), 200, auth.response.headers);
  }

  const languagePublicationMatch = path.match(/^\/api\/control\/language-status\/([a-z0-9-]+)\/([A-Za-z0-9-]+)$/);
  if (languagePublicationMatch && request.method === 'PUT') {
    const body = await readJson(request);
    if (!body || typeof body !== 'object') return controlJson({ error: '언어 게시 설정 형식을 확인해 주세요.' }, 400, auth.response.headers);
    const result = await setLanguagePublication(env, { serviceIdValue: languagePublicationMatch[1], localeValue: languagePublicationMatch[2], publicationStatus: body.publicationStatus, actor: auth.session.email || auth.session.role || 'platform-admin', source: 'platform-super-admin' });
    if (!result.ok) return controlJson({ error: result.error }, result.status || 400, auth.response.headers);
    await writeAudit(env, auth.session, 'language.publication.update', languagePublicationMatch[1] + ':' + result.locale, JSON.stringify({ publicationStatus: result.publicationStatus }));
    return controlJson(result, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/platform-maturity`) {
    if (auth.session.role !== 'super_admin') return controlJson({ error: '최고관리자 권한이 필요합니다.', code: 'PLATFORM_MATURITY_FORBIDDEN' }, 403, auth.response.headers);
    return controlJson(platformMaturityProjection(), 200, auth.response.headers);
  }

  const publicSiteMatch = path.match(/^\/api\/control\/public-sites\/([a-z0-9-]+)$/);
  if (publicSiteMatch && request.method === 'PUT') {
    if (auth.session.role !== 'super_admin') return controlJson({ error: '최고관리자 권한이 필요합니다.', code: 'SITE_PUBLICATION_FORBIDDEN' }, 403, auth.response.headers);
    const siteId = publicSiteMatch[1];
    const current = await getSitePublicationSetting(env, siteId);
    if (!current) return controlJson({ error: '관리 대상 공개 사이트가 아닙니다.' }, 404, auth.response.headers);
    const body = await readJson(request);
    if (!body || typeof body !== 'object') return controlJson({ error: '공개 사이트 설정 형식을 확인해 주세요.' }, 400, auth.response.headers);
    const adminId = await adminIdForSession(env, auth.session);
    const result = await putSitePublicationSetting(env, siteId, body, adminId);
    if (!result.ok) return controlJson({ error: result.error }, result.status || 400, auth.response.headers);
    await writeAudit(env, auth.session, 'site_publication.update', current.canonicalUrl, JSON.stringify({ publicStatus: result.site.publicStatus, siteId }));
    return controlJson({ site: result.site }, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/evolution`) {
    return controlJson(await evolutionSnapshot(env), 200, auth.response.headers);
  }

  if (request.method === 'POST' && path === `${CONTROL_PREFIX}/evolution/check`) {
    const snapshot = await evolutionSnapshot(env, true);
    await writeAudit(env, auth.session, 'evolution.check', 'platform', 'manual platform evolution analysis');
    return controlJson(snapshot, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/owner-report`) {
    const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || 10) || 10));
    return controlJson(await ownerReportSnapshot(env, { limit, persist:false }), 200, auth.response.headers);
  }

  if (request.method === 'POST' && path === `${CONTROL_PREFIX}/owner-report/check`) {
    const snapshot = await ownerReportSnapshot(env, { force:true, persist:true, limit:10 });
    await writeAudit(env, auth.session, 'owner-report.check', 'platform', JSON.stringify({
      category: snapshot.current?.category || '',
      importance: snapshot.current?.importance || '',
      persisted: snapshot.persistence?.persisted === true,
      reportOwner: 'ekodi-orchestrator',
    }));
    return controlJson(snapshot, 200, auth.response.headers);
  }

  if (request.method === 'POST' && path === `${CONTROL_PREFIX}/evolution/technology/evaluate`) {
    const body = await readJson(request);
    if (!body || typeof body !== 'object') {
      return controlJson({ error: '기술 후보 형식을 확인해 주세요.' }, 400, auth.response.headers);
    }
    const recommendation = evaluateTechnologyCandidate(body);
    const report = {
      schemaVersion: 1,
      generatedAt: recommendation.verifiedAt,
      recommendations: [recommendation]
    };
    await persistEvolutionReport(env.DB, report);
    await writeAudit(
      env,
      auth.session,
      'evolution.technology.evaluate',
      recommendation.target,
      JSON.stringify({ id: recommendation.id, score: recommendation.score, evidenceGrade: recommendation.evidenceGrade })
    );
    return controlJson({ recommendation }, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/capability-ecosystem`) {
    return controlJson(await capabilityEcosystemSnapshot(env.DB), 200, auth.response.headers);
  }

  if (request.method === 'POST' && path === `${CONTROL_PREFIX}/capability-ecosystem/analyze`) {
    const snapshot = await analyzeCapabilityEcosystem(env.DB);
    await writeAudit(env, auth.session, 'capability.ecosystem.analyze', 'platform', JSON.stringify({
      patterns: snapshot.patterns.length,
      candidates: snapshot.candidates.length,
      productionMutation: false,
    }));
    return controlJson(snapshot, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/cloudflare-accounts`) {
    return controlJson(await cloudflareAccountSnapshot(env), 200, auth.response.headers);
  }

  if (request.method === 'POST' && path === `${CONTROL_PREFIX}/cloudflare-accounts/check`) {
    const snapshot = await cloudflareAccountSnapshot(env, true);
    await writeAudit(env, auth.session, 'cloudflare.accounts.check', 'platform', 'manual account and subservice health check');
    return controlJson(snapshot, 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/remote/devices`) {
    await writeAudit(env, auth.session, 'remote.devices.list', 'remote-power', 'remote power inventory viewed');
    return controlJson({ ok: true, ...remotePowerSnapshot(env) }, 200, auth.response.headers);
  }

  const remoteWakeMatch = path.match(/^\/api\/control\/remote\/devices\/([a-z0-9-]+)\/wake$/);
  if (remoteWakeMatch && request.method === 'POST') {
    const deviceId = remoteWakeMatch[1];
    const result = await requestRemoteWake(env, deviceId);
    await writeAudit(env, auth.session, 'remote.device.wake', `remote-power:${deviceId}`, JSON.stringify({ status: result.status, code: result.body?.code || '', ok: Boolean(result.body?.ok) }));
    return controlJson(result.body, result.status, auth.response.headers);
  }

  if (request.method === 'POST' && path === `${CONTROL_PREFIX}/check`) {
    await runChecks(env);
    await writeAudit(env, auth.session, 'service.check', 'platform', 'manual service health check');
    return controlJson(await overview(env), 200, auth.response.headers);
  }

  if (request.method === 'GET' && path === `${CONTROL_PREFIX}/services`) {
    return controlJson({ services: await serviceSnapshot(env) }, 200, auth.response.headers);
  }

  const serviceMatch = path.match(/^\/api\/control\/services\/([a-z0-9-]+)$/);
  if (serviceMatch && request.method === 'PUT') {
    const serviceId = serviceMatch[1];
    const service = SERVICE_BY_ID.get(serviceId);
    if (!service) return controlJson({ error: '관리 대상 서비스가 아닙니다.' }, 404, auth.response.headers);
    const body = await readJson(request);
    if (!body || typeof body !== 'object') return controlJson({ error: '서비스 설정 형식을 확인해 주세요.' }, 400, auth.response.headers);
    const state = String(body.state || '').trim();
    if (!VALID_STATES.has(state)) return controlJson({ error: '서비스 상태는 planned, active, paused 중 하나여야 합니다.' }, 400, auth.response.headers);
    const monitorEnabled = Boolean(body.monitorEnabled);
    const note = String(body.note || '').trim().slice(0, 500);
    const adminId = await adminIdForSession(env, auth.session);
    const updatedAt = new Date().toISOString();
    await env.DB.prepare(`UPDATE service_controls
      SET state = ?, monitor_enabled = ?, note = ?, updated_at = ?, updated_by = ?
      WHERE service_id = ?`)
      .bind(state, monitorEnabled ? 1 : 0, note, updatedAt, adminId, serviceId).run();
    await writeAudit(env, auth.session, 'service.update', service.domain, JSON.stringify({ state, monitorEnabled, note }));
    const services = await serviceSnapshot(env);
    return controlJson({ service: services.find(item => item.id === serviceId) }, 200, auth.response.headers);
  }

  const historyMatch = path.match(/^\/api\/control\/services\/([a-z0-9-]+)\/history$/);
  if (historyMatch && request.method === 'GET') {
    const serviceId = historyMatch[1];
    if (!SERVICE_BY_ID.has(serviceId)) return controlJson({ error: '관리 대상 서비스가 아닙니다.' }, 404, auth.response.headers);
    const hours = Math.max(1, Math.min(168, Math.trunc(Number(url.searchParams.get('hours')) || 24)));
    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
    const rows = await env.DB.prepare(`SELECT status, http_status, response_ms, detail, checked_at
      FROM service_checks
      WHERE service_id = ? AND checked_at >= ?
      ORDER BY checked_at DESC
      LIMIT 1000`).bind(serviceId, since).all();
    return controlJson({ serviceId, hours, checks: rows.results.map(row => ({
      status: row.status,
      httpStatus: row.http_status,
      responseTime: row.response_ms,
      detail: row.detail || '',
      checkedAt: row.checked_at
    })) }, 200, auth.response.headers);
  }

  return controlJson({ error: 'Control API endpoint not found' }, 404, auth.response.headers);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Shared age verification gateway is a guarded EKODI Core capability, not a new service/worker.
    const ageVerificationResponse = await handleAgeVerificationRequest(request, env);
    if (ageVerificationResponse) return ageVerificationResponse;
    const confirmationPublicResponse = await handleConfirmationPublic(request, env);
    if (confirmationPublicResponse) return confirmationPublicResponse;
    // 교회 협력소식: 공개 조회는 무인증, 관리는 사이트관리자·최고관리자.
    const partnerNewsPublicResponse = await handlePartnerNewsPublic(request, env);
    if (partnerNewsPublicResponse) return partnerNewsPublicResponse;
    const partnerNewsAdminResponse = await handlePartnerNewsAdmin(request, env, {
      onAudit: payload => writeAudit(env, { email: payload.actor, role: payload.authority }, payload.action, payload.resource, payload.detail),
    });
    if (partnerNewsAdminResponse) return partnerNewsAdminResponse;
    const workspaceConfirmationResponse = await handleWorkspaceConfirmations(request, env);
    if (workspaceConfirmationResponse) return workspaceConfirmationResponse;

    const sitePublicationApi = await handleSitePublicationApi(request, env, { platformSessionCheck: sessionCheck, onAudit: payload => writeSitePublicationAudit(env, payload) });
    if (sitePublicationApi) return sitePublicationApi;
    const publicationGuard = await sitePublicationGuard(request, env);
    if (publicationGuard) return publicationGuard;

    const publicPreviewResponse = await handlePublicPreview(request, env);
    if (publicPreviewResponse) return publicPreviewResponse;
    const tenantLanguageResponse = await handleLanguageTenantAdmin(request, env);
    if (tenantLanguageResponse) return tenantLanguageResponse;

    const languageResponse = await handleLanguageAutomationPublic(request, env);
    if (languageResponse) return languageResponse;
    const learningResponse = await handleLearningControl(request, env);
    if (learningResponse) return learningResponse;
    // EKODI-CMD-AUTH-12485: MCP 없이 쓰는 소유자 범위 명령 게이트웨이(/api/ekodi/auth|commands|delegations|contact-rules).
    if (url.pathname.startsWith(`${USER_COMMAND_PREFIX}/`)) {
      try {
        const syncRequest = request.method === 'POST' ? request.clone() : null;
        const response = await handleUserCommand(request, env);
        if (response && syncRequest && response.ok && /^\/api\/ekodi\/commands\/?$/.test(url.pathname)) ctx?.waitUntil?.(syncContactsAfterWrite(syncRequest, env));
        if (response) return response;
      } catch (error) {
        console.error('User command API error', error?.message || 'error');
        return new Response(JSON.stringify({ ok: false, code: 'USER_COMMAND_ERROR' }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
      }
    }
    // EKODI-PHOTO-001: 에코디사진(공유용 사본·앨범). 공개 앨범 링크 외에는 최고관리자 전용.
    if (url.pathname === PHOTOS_PREFIX || url.pathname.startsWith(`${PHOTOS_PREFIX}/`)) {
      try {
        const response = await handlePhotos(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Photos API error', error?.message || error);
        return new Response(JSON.stringify({ error: '사진 처리 중 오류가 발생했습니다.', code: 'PHOTOS_ERROR' }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
      }
    }
    // EKODI-CONTACTS-BOOK-001: 에코디 주소록(본인 전용) + Google 주소록 동기화.
    if (url.pathname === CONTACTS_PREFIX || url.pathname.startsWith(`${CONTACTS_PREFIX}/`)) {
      try {
        const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !url.pathname.endsWith('/google/sync');
        const syncRequest = mutating ? request.clone() : null;
        const response = await handleContacts(request, env);
        if (response && syncRequest && response.ok) ctx?.waitUntil?.(syncContactsAfterWrite(syncRequest, env));
        if (response) return response;
      } catch (error) {
        console.error('Contacts API error', error?.message || error);
        return new Response(JSON.stringify({ error: '주소록 처리 중 오류가 발생했습니다.', code: 'CONTACTS_ERROR' }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
      }
    }
    if (url.pathname.startsWith('/api/mail/control/documents')) {
      return handleMailDocuments(request, env);
    }
    if (url.pathname.startsWith('/api/mail/control')) {
      try {
        const response = await handleMailControl(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Mail control API error', error);
        return new Response(JSON.stringify({ error: '메일 관리 API 처리 중 오류가 발생했습니다.', code: 'MAIL_CONTROL_ERROR' }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
        });
      }
    }
    if (request.method === 'OPTIONS') return authWorker.fetch(request, env, ctx);
    if (url.pathname.startsWith(CONTROL_PREFIX)) {
      try {
        return await handleControl(request, env);
      } catch (error) {
        console.error('Control API error', error);
        return controlJson({ error: '통합 운영 API 처리 중 오류가 발생했습니다.', code: 'CONTROL_API_ERROR' }, 500);
      }
    }
    return authWorker.fetch(request, env, ctx);
  },

  async scheduled(_controller, env, ctx) {
    ctx.waitUntil((async () => {
      await Promise.all([
        runChecks(env),
        cloudflareAccountSnapshot(env),
        pruneAgeVerification(env),
        runMailDocumentsSchedule(env).catch(error => { console.error('Mail document schedule failed', error); return null; }),
        runContactsSchedule(env).catch(error => { console.error('Contacts schedule failed', error?.message || error); return null; })
      ]);
      const [evolution] = await Promise.all([
        evolutionSnapshot(env),
        runLanguageAutomation(env),
        analyzeCapabilityEcosystem(env.DB),
        // Admin AI conversation text expires on the existing cron; no new schedule.
        pruneAdminAssistConversations(env.DB),
      ]);
      await ownerReportSnapshot(env, { persist:true, evolution, limit:10 });
    })().catch(error => console.error('Scheduled service, account, or evolution check failed', error)));
  }
};