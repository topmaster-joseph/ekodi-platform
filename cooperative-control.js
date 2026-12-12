import { COOPERATIVES, cooperativeBySlug, cooperativeInitialState, cooperativePublicProjection } from './cooperative-registry.js';
import { cooperativeIdentity, cooperativeGrantForEmail, cooperativeGrantDecision, resolveCooperativeAccess } from './cooperative-core-access.js';
import { loadCooperativeProject, saveCooperativeProject, normalizeCooperativeState, cooperativeMemberProjection, coopPhone, coopBusinessNumber } from './cooperative-store.js';
import { cooperativePage, cooperativeOperationsPage } from './cooperative-page.js';
import { cooperativeCss, cooperativeScript } from './cooperative-ui.js';
import { cooperativeCharter } from './cooperative-charter.js';
import { COOPERATIVE_IMAGE_PATHS } from './cooperative-media.js';
import { cooperativeLocatorAvailability } from './cooperative-locator.js';
import { handleSignatureAdmin, handleSignatureSigner } from './cooperative-signatures.js';

const headers = (type = 'application/json; charset=utf-8') => ({
  'content-type': type, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin', 'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; base-uri 'none'; frame-ancestors 'self'; form-action 'self'",
});
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: headers() });
const trim = (value, max = 1000) => String(value ?? '').trim().slice(0, max);

export function cooperativeRoute(pathname) {
  const path = String(pathname || '').replace(/\/+$/, '');
  const platform = path.match(/^\/admin\/workspaces\/cooperatives\/([a-z0-9-]+)$/);
  const control = path.match(/^\/api\/control\/cooperatives\/([a-z0-9-]+)(\/.*)?$/);
  const local = path.match(/^\/([a-z0-9-]+)(\/.*)?$/);
  const slug = platform?.[1] || control?.[1] || local?.[1];
  const coop = cooperativeBySlug(slug);
  if (!coop) return null;
  return { coop, locator: slug, path: platform ? '/admin' : control ? '/api' + (control[2] || '') : local[2] || '/', platformContext: Boolean(platform || control) };
}

export async function cooperativeLocatorGuard(request, env) {
  const url = new URL(request.url);
  if (url.hostname !== 'ekodi.kr') return null;
  const route = cooperativeRoute(url.pathname);
  if (!route || route.platformContext) return null;
  if (route.locator !== route.coop.publicSlug && !['/', '/members', '/admin', '/sign'].includes(route.path)) return null;
  const availability = await cooperativeLocatorAvailability(env, route.coop, request);
  return availability.ok ? null : json({ ok: false, code: availability.code }, 503);
}

async function inputJson(request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw Object.assign(new Error('JSON_REQUIRED'), { status: 415 });
  const origin = request.headers.get('origin');
  if (origin !== 'https://ekodi.kr' || request.headers.get('sec-fetch-site') === 'cross-site') throw Object.assign(new Error('SAME_ORIGIN_REQUIRED'), { status: 403 });
  const raw = await request.text();
  if (raw.length > 262144) throw Object.assign(new Error('COOP_REQUEST_TOO_LARGE'), { status: 413 });
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch { throw Object.assign(new Error('COOP_INVALID_JSON'), { status: 400 }); }
}

async function application(request, env, coop) {
  const identity = await cooperativeIdentity(request, env);
  if (!identity) return json({ ok: false, code: 'COOP_LOGIN_REQUIRED' }, 401);
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT representative, business, message, status, updated_at FROM cooperative_applications WHERE workspace_id = ? AND person_id = ?')
      .bind(coop.workspaceId, identity.id).first();
    return json({ ok: true, application: row || null });
  }
  if (request.method !== 'POST') return json({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
  const body = await inputJson(request);
  if (body.workspaceId || body.slug || body.role || body.status || body.email) return json({ ok: false, code: 'COOP_IMMUTABLE_IDENTITY' }, 400);
  const representative = trim(body.representative, 80);
  if (!representative || body.consent !== true) return json({ ok: false, code: 'COOP_APPLICATION_CONSENT_REQUIRED' }, 400);
  const timestamp = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO cooperative_applications (workspace_id, person_id, email, representative, business, message, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    ON CONFLICT(workspace_id, person_id) DO UPDATE SET representative = excluded.representative, business = excluded.business, message = excluded.message, updated_at = excluded.updated_at`)
    .bind(coop.workspaceId, identity.id, identity.email, representative, trim(body.business, 160) || null, trim(body.message, 1000), timestamp, timestamp).run();
  return json({ ok: true, status: 'pending', grantsCreated: false }, 202);
}

// 조합원 자가 등록(2026-11-04): 로그인한 본인이 "조합원으로 등록할까요?"에 동의 체크하면
// 이 조합(tenant)에만 member 접근권한(관리 권한 없음)을 만들고 명부에 연결한다.
// 같은 이름의 미연결 명부 행이 정확히 하나면 그 행에 계정을 연결하고, 없으면 새 조합원 행을 추가한다.
async function join(request, env, coop) {
  const identity = await cooperativeIdentity(request, env);
  if (!identity?.email) return json({ ok: false, code: 'COOP_LOGIN_REQUIRED' }, 401);
  // 등록 화면에 "지금 로그인된 이메일"을 보여 주기 위한 본인 확인(본인 이메일만 반환).
  if (request.method === 'GET') {
    // 등록 전에 출자 1좌 금액과 출자금 입금 계좌를 안내한다(운영진이 등록한 경우에만).
    // 등록 전에는 1좌 금액과 납입 의무만 안내하고, 입금 계좌는 등록 후 조합원 공간에서 안내한다.
    const { state } = await loadCooperativeProject(env.DB, coop);
    return json({ ok: true, email: String(identity.email).trim().toLowerCase(), shareUnit: state.profile.shareUnit });
  }
  if (request.method !== 'POST') return json({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
  const body = await inputJson(request);
  if (Object.keys(body).some(key => !['consent', 'representative', 'business', 'phone', 'businessNumber', 'depositAgreement'].includes(key))) return json({ ok: false, code: 'COOP_SELF_FIELDS_ONLY' }, 400);
  if (body.consent !== true) return json({ ok: false, code: 'COOP_JOIN_CONSENT_REQUIRED' }, 400);
  if (body.depositAgreement !== true) return json({ ok: false, code: 'COOP_DEPOSIT_AGREEMENT_REQUIRED' }, 400);
  const representative = trim(body.representative, 80);
  if (!representative) return json({ ok: false, code: 'COOP_REPRESENTATIVE_REQUIRED' }, 400);
  const phone = coopPhone(body.phone);
  if (!phone) return json({ ok: false, code: phone === '' ? 'COOP_PHONE_REQUIRED' : 'COOP_PHONE_INVALID' }, 400);
  const businessNumber = coopBusinessNumber(body.businessNumber);
  if (businessNumber === null) return json({ ok: false, code: 'COOP_BUSINESS_NUMBER_INVALID' }, 400);
  const business = trim(body.business, 160) || null;
  const email = String(identity.email).trim().toLowerCase();
  const tenant = await env.DB.prepare('SELECT id, status FROM customer_tenants WHERE slug = ? LIMIT 1').bind(coop.slug).first();
  if (!tenant || tenant.status !== 'active') return json({ ok: false, code: 'COOP_TENANT_UNAVAILABLE' }, 503);
  const existing = await cooperativeGrantForEmail(env, coop, email);
  // 비활성·만료된 기존 권한(관리자가 막은 계정 등)은 자가 등록으로 되살리지 않는다.
  if (existing && !cooperativeGrantDecision(existing).allowed) return json({ ok: false, code: 'COOP_JOIN_BLOCKED' }, 403);
  const timestamp = new Date().toISOString();
  if (!existing) {
    await env.DB.prepare(`INSERT INTO customer_access_grants
        (tenant_id, email, role, enabled, created_at, principal_type, capabilities_json, denied_capabilities_json, note, visibility, updated_at)
      VALUES (?, ?, 'member', 1, ?, 'member', '[]', '[]', ?, 'private', ?)
      ON CONFLICT(tenant_id, email) DO NOTHING`)
      .bind(tenant.id, email, timestamp, 'cooperative self-join with explicit consent', timestamp).run();
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const project = await loadCooperativeProject(env.DB, coop);
    const state = project.state;
    if (!state.founders.some(f => f.accountEmail === email)) {
      const unlinked = state.founders.filter(f => !f.accountEmail && f.representative === representative);
      if (unlinked.length === 1) Object.assign(unlinked[0], { accountEmail: email, phone, ...(businessNumber ? { businessNumber } : {}), ...(business ? { business } : {}), });
      else state.founders.push({ id: `${coop.workspaceId}:member:${crypto.randomUUID()}`, representative, position: 'member',
        business, businessNumber: businessNumber || null, phone, industry: null, shares: null, consent: 'pending', accountEmail: email,
        payment: 'unpaid', paymentConfirmedAt: null });
      try {
        await saveCooperativeProject(env.DB, coop, state, project.revision, { identity, scope: 'self-join', role: 'member' });
      } catch (error) { if (error.status === 409 && attempt < 2) continue; throw error; }
    }
    break;
  }
  await env.DB.prepare(`INSERT INTO cooperative_applications (workspace_id, person_id, email, representative, business, message, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, '', 'joined', ?, ?)
    ON CONFLICT(workspace_id, person_id) DO UPDATE SET status = 'joined', representative = excluded.representative, business = COALESCE(excluded.business, cooperative_applications.business), updated_at = excluded.updated_at`)
    .bind(coop.workspaceId, identity.id, email, representative, business, timestamp, timestamp).run();
  return json({ ok: true, status: 'member', alreadyMember: Boolean(existing) });
}

export async function routeCooperative(request, env) {
  const url = new URL(request.url);
  if (url.hostname !== 'ekodi.kr') return null;
  const hubPath = url.pathname.replace(/\/+$/, '');
  if (COOPERATIVE_IMAGE_PATHS.has(url.pathname)) {
    if (!['GET', 'HEAD'].includes(request.method)) return json({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!env.ASSETS?.fetch) return json({ ok: false, code: 'COOP_ASSETS_UNAVAILABLE' }, 503);
    // This endpoint validates and serves a complete WebP. Avoid conditional or
    // range responses from ASSETS being mistaken for a missing/HTML asset.
    const assetHeaders = new Headers(request.headers);
    for (const name of ['if-match', 'if-none-match', 'if-modified-since', 'if-unmodified-since', 'if-range', 'range']) assetHeaders.delete(name);
    const asset = await env.ASSETS.fetch(new Request(request, { headers: assetHeaders }));
    if (asset.status !== 200 || asset.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'image/webp') {
      await asset.body?.cancel();
      return json({ ok: false, code: 'COOP_IMAGE_UNAVAILABLE' }, 404);
    }
    const h = new Headers(asset.headers);
    h.set('cache-control', 'public, max-age=31536000, immutable');
    h.set('x-content-type-options', 'nosniff');
    h.set('x-ekodi-route', 'cooperative-public-image');
    if (request.method === 'HEAD') await asset.body?.cancel();
    return new Response(request.method === 'HEAD' ? null : asset.body, { status: 200, headers: h });
  }
  if (['/business-coop/assets/app.css', '/business-coop/assets/app.js'].includes(hubPath) && ['GET', 'HEAD'].includes(request.method)) {
    const css = hubPath.endsWith('.css');
    return new Response(request.method === 'HEAD' ? null : css ? cooperativeCss() : cooperativeScript(), { headers: headers(css ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8') });
  }
  if (['/business-coop', '/business-coop/admin', '/admin/workspaces/cooperatives'].includes(hubPath) && ['GET', 'HEAD'].includes(request.method)) {
    const h = new Headers(headers('text/html; charset=utf-8')); h.set('x-robots-tag', 'noindex, nofollow, noarchive'); h.set('x-ekodi-route', 'cooperative-operations');
    return new Response(request.method === 'HEAD' ? null : cooperativeOperationsPage(hubPath.startsWith('/admin/')), { headers: h });
  }
  if (['/api/cooperatives/overview', '/api/control/cooperatives/overview'].includes(hubPath)) {
    if (request.method !== 'GET') return json({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
    if (!env.DB?.prepare) return json({ ok: false, code: 'COOP_DATABASE_UNAVAILABLE' }, 503);
    try {
    const identity = await cooperativeIdentity(request, env);
    if (!identity) return json({ ok: false, code: 'COOP_LOGIN_REQUIRED' }, 401);
    const platformContext = hubPath.startsWith('/api/control/');
    const cooperatives = [];
      for (const coop of COOPERATIVES) {
        const access = await resolveCooperativeAccess(request, env, coop, { administrative: true, platformContext });
        if (!access.allowed) continue;
        const project = await loadCooperativeProject(env.DB, coop);
        cooperatives.push({ workspaceId: coop.workspaceId, slug: coop.slug, publicSlug: coop.publicSlug, name: project.state.profile.name,
          chair: project.state.profile.chair, status: 'formation', revision: project.revision, updatedAt: project.updatedAt,
          representatives: project.state.founders.length, businessesRegistered: project.state.founders.filter(f => f.business).length,
          documentsReviewed: Object.values(project.state.documents).filter(d => d.status === 'reviewed').length,
          documentsTotal: Object.keys(project.state.documents).length,
          adminPath: platformContext ? '/admin/workspaces/cooperatives/' + coop.slug : '/' + coop.publicSlug + '/admin' });
      }
      if (!cooperatives.length) return json({ ok: false, code: platformContext ? 'PLATFORM_ADMIN_REQUIRED' : 'COOP_ADMIN_REQUIRED' }, 403);
      return json({ ok: true, authority: { scope: platformContext ? 'platform' : 'tenant' }, cooperatives });
    } catch { return json({ ok: false, code: 'COOP_SERVICE_UNAVAILABLE' }, 503); }
  }
  // Keep the retained browser drafts and their original modules out of generic
  // tenant/SPACE routing when the operations namespace is Worker-first.
  if (hubPath === '/business-coop' || hubPath.startsWith('/business-coop/')) {
    if (!['GET', 'HEAD'].includes(request.method)) return json({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
    const retained = new Set(['/business-coop/drafts', '/business-coop/drafts/index.html', '/business-coop/app.css', '/business-coop/legal-data.js', '/business-coop/admin/admin.js']);
    if (!retained.has(hubPath)) return json({ ok: false, code: 'COOP_ROUTE_NOT_FOUND' }, 404);
    if (!env.ASSETS?.fetch) return json({ ok: false, code: 'COOP_ASSETS_UNAVAILABLE' }, 503);
    const asset = await env.ASSETS.fetch(request);
    const response = new Response(asset.body, asset);
    response.headers.set('cache-control', 'no-store');
    response.headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    response.headers.set('x-content-type-options', 'nosniff');
    response.headers.set('x-ekodi-route', 'cooperative-retained-drafts');
    return response;
  }
  const route = cooperativeRoute(url.pathname);
  if (!route) return null;
  const { coop, locator, path, platformContext } = route;
  try {
    const humanPage = ['/', '/members', '/admin', '/sign'].includes(path);
    const canonicalRoot = url.pathname === '/' + coop.publicSlug;
    const locatorGuard = await cooperativeLocatorGuard(request, env);
    if (locatorGuard) return locatorGuard;
    if (!platformContext && (canonicalRoot || (locator === coop.slug && humanPage && ['GET', 'HEAD'].includes(request.method)))) {
      const target = new URL(request.url); target.pathname = '/' + coop.publicSlug + (path === '/' ? '/' : path);
      return new Response(null, { status: 308, headers: { ...headers(), location: target.href, 'x-ekodi-route': 'cooperative-canonical-root' } });
    }
    if (['GET', 'HEAD'].includes(request.method)) {
      if (path === '/assets/app.css' && !platformContext) return new Response(request.method === 'HEAD' ? null : cooperativeCss(), { headers: headers('text/css; charset=utf-8') });
      if (path === '/assets/app.js' && !platformContext) return new Response(request.method === 'HEAD' ? null : cooperativeScript(), { headers: headers('text/javascript; charset=utf-8') });
      if (['/', '/members', '/admin'].includes(path) || (path === '/sign' && !platformContext)) {
        const surface = path === '/' ? 'public' : path.slice(1);
        const h = new Headers(headers('text/html; charset=utf-8'));
        h.set('x-ekodi-route', `cooperative-${surface}`);
        h.set('x-ekodi-workspace-id', coop.workspaceId);
        if (surface !== 'public') h.set('x-robots-tag', 'noindex, nofollow, noarchive');
        return new Response(request.method === 'HEAD' ? null : cooperativePage(coop, surface, platformContext), { headers: h });
      }
    }
    if (!path.startsWith('/api/')) return json({ ok: false, code: 'COOP_ROUTE_NOT_FOUND' }, 404);
    if (path === '/api/public' && ['GET', 'HEAD'].includes(request.method) && !platformContext) {
      let state = cooperativeInitialState(coop);
      let source = 'formation-template';
      if (env.DB?.prepare) {
        try { state = (await loadCooperativeProject(env.DB, coop)).state; source = 'server'; } catch {}
      }
      return json({ ok: true, source, ...cooperativePublicProjection(coop, state) });
    }
    if (!env.DB?.prepare) return json({ ok: false, code: 'COOP_DATABASE_UNAVAILABLE' }, 503);
    if (path === '/api/application' && !platformContext) return application(request, env, coop);
    if (path === '/api/join' && !platformContext) return join(request, env, coop);
    // 서명·직인 요청 링크(로그인 없음): 링크 토큰이 곧 이 한 사람·한 서류에 대한 권한이다.
    if (path.startsWith('/api/sign/') && !platformContext) {
      const signed = await handleSignatureSigner(request, env, coop, path, await loadCooperativeProject(env.DB, coop), { headers });
      return signed || json({ ok: false, code: 'COOP_ROUTE_NOT_FOUND' }, 404);
    }
    const signatureAdmin = path === '/api/signatures' || path.startsWith('/api/signatures/') || path.startsWith('/api/documents/') || path === '/api/attachments';
    const administrative = path === '/api/project' || path === '/api/export' || signatureAdmin;
    const access = await resolveCooperativeAccess(request, env, coop, { administrative, platformContext });
    if (!access.allowed) return json({ ok: false, code: access.code }, access.status);
    const project = await loadCooperativeProject(env.DB, coop);
    if (signatureAdmin) {
      const handled = await handleSignatureAdmin(request, env, coop, path, project, access, { headers, inputJson });
      return handled || json({ ok: false, code: 'COOP_ROUTE_NOT_FOUND' }, 404);
    }
    if (path === '/api/me' && request.method === 'GET') return json({ ok: true, ...cooperativeMemberProjection(coop, project, access) });
    if (path === '/api/project' && request.method === 'GET') {
      const applications = await env.DB.prepare('SELECT person_id, email, representative, business, message, status, updated_at FROM cooperative_applications WHERE workspace_id = ? ORDER BY updated_at DESC LIMIT 100').bind(coop.workspaceId).all();
      return json({ ok: true, workspaceId: coop.workspaceId, ...project, authority: { scope: access.scope, role: access.role }, applications: applications.results || [] });
    }
    if (path === '/api/project' && request.method === 'PUT') {
      const body = await inputJson(request);
      if (Object.keys(body).some(key => !['revision', 'state'].includes(key))) return json({ ok: false, code: 'COOP_IMMUTABLE_IDENTITY' }, 400);
      const state = normalizeCooperativeState(body.state, coop, project.state);
      const existingAccounts = new Map(project.state.founders.map(f => [f.id, f.accountEmail]));
      for (const f of state.founders) if (f.accountEmail && f.accountEmail !== existingAccounts.get(f.id)) {
        const grant = await cooperativeGrantForEmail(env, coop, f.accountEmail);
        if (!cooperativeGrantDecision(grant).allowed) return json({ ok: false, code: 'COOP_ACCOUNT_GRANT_REQUIRED' }, 400);
      }
      return json({ ok: true, workspaceId: coop.workspaceId, ...(await saveCooperativeProject(env.DB, coop, state, body.revision, access)) });
    }
    if (path === '/api/charter' && request.method === 'GET') {
      const h = new Headers(headers('text/plain; charset=utf-8'));
      h.set('content-disposition', `attachment; filename="${coop.slug}-charter-draft.txt"`);
      return new Response(cooperativeCharter(coop, project.state), { headers: h });
    }
    if (path === '/api/export' && request.method === 'GET') {
      const h = new Headers(headers());
      h.set('content-disposition', `attachment; filename="${coop.slug}-formation.json"`);
      return new Response(JSON.stringify({ workspaceId: coop.workspaceId, slug: coop.slug, ...project }, null, 2), { headers: h });
    }
    // 명부 삭제(2026-11-07): 최고관리자(플랫폼)·조합 관리자(조합장)만. 조합장 예정 행은 삭제 불가.
    // 삭제된 사람의 자가 등록 조합원 권한(member, 관리 권한 없음)도 함께 회수한다. 관리자 권한은 건드리지 않는다.
    const founderPath = path.match(/^\/api\/founders\/([^/]+)$/);
    if (founderPath && request.method === 'DELETE') {
      if (!access.canAdmin) return json({ ok: false, code: 'COOP_ADMIN_REQUIRED' }, 403);
      const id = decodeURIComponent(founderPath[1]);
      const revision = Number(new URL(request.url).searchParams.get('revision'));
      const founder = project.state.founders.find(f => f.id === id);
      if (!founder) return json({ ok: false, code: 'COOP_FOUNDER_NOT_FOUND' }, 404);
      if (founder.position === 'chair-designate') return json({ ok: false, code: 'COOP_CHAIR_UNDELETABLE' }, 400);
      project.state.founders = project.state.founders.filter(f => f.id !== id);
      const result = await saveCooperativeProject(env.DB, coop, project.state, revision, access);
      if (founder.accountEmail) {
        await env.DB.prepare(`DELETE FROM customer_access_grants WHERE email = ? AND role = 'member' AND capabilities_json = '[]'
          AND tenant_id = (SELECT id FROM customer_tenants WHERE slug = ?)`).bind(founder.accountEmail, coop.slug).run();
        await env.DB.prepare("UPDATE cooperative_applications SET status = 'removed', updated_at = ? WHERE workspace_id = ? AND email = ?")
          .bind(new Date().toISOString(), coop.workspaceId, founder.accountEmail).run();
      }
      return json({ ok: true, workspaceId: coop.workspaceId, ...result, removed: id });
    }
    if (path === '/api/my-business' && request.method === 'PUT' && !platformContext) {
      const body = await inputJson(request);
      if (Object.keys(body).some(key => !['business', 'industry', 'phone', 'businessNumber', 'depositReported', 'revision'].includes(key))) return json({ ok: false, code: 'COOP_SELF_FIELDS_ONLY' }, 400);
      const founder = project.state.founders.find(f => f.accountEmail === access.identity.email);
      if (!founder) return json({ ok: false, code: 'COOP_ACCOUNT_NOT_LINKED' }, 403);
      if ('phone' in body) { const phone = coopPhone(body.phone); if (phone === null) return json({ ok: false, code: 'COOP_PHONE_INVALID' }, 400); founder.phone = phone || null; }
      if ('businessNumber' in body) { const number = coopBusinessNumber(body.businessNumber); if (number === null) return json({ ok: false, code: 'COOP_BUSINESS_NUMBER_INVALID' }, 400); founder.businessNumber = number || null; }
      // 조합원은 '입금했어요' 알림만 보낼 수 있고, 납입 확인(confirmed)은 운영진만 명부에서 바꾼다.
      if (body.depositReported === true && (founder.payment || 'unpaid') === 'unpaid') founder.payment = 'reported';
      if ('business' in body || 'industry' in body) {
        founder.business = trim(body.business, 160) || null;
        founder.industry = trim(body.industry, 160) || null;
      }
      const result = await saveCooperativeProject(env.DB, coop, project.state, body.revision, access);
      return json({ ok: true, ...cooperativeMemberProjection(coop, result, access) });
    }
    return json({ ok: false, code: 'COOP_ROUTE_NOT_FOUND' }, 404);
  } catch (error) {
    const status = Number(error.status) || 503;
    if (status >= 500) console.error('Cooperative request unavailable', coop.slug, error.code || error.message);
    return json({ ok: false, code: error.code || (status < 500 ? error.message : 'COOP_SERVICE_UNAVAILABLE') }, status);
  }
}
