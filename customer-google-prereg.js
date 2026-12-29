import authWorker, { isAllowedOrigin } from './auth-worker.js';
import { handleAdminGoogleAuth } from './admin-google-auth.js';
import { stringifyCapabilityList, validateAccessGrantInput, accessGrantExpired, accessGrantIsActive } from './access-governance.js';
import { accessMatrixDecision } from './access-matrix-core.js';
import { accessGrantManagementDecision, resolveTenantAccessAuthority, tenantGrantCapabilityDecision } from './tenant-access-authority.js';
import { principalFromSupabaseRequest } from './ekodi-principal.js';

const TENANTS = Object.freeze([
  { slug: 'ekodibiz', name: '에코디비즈', domain: 'ekodi.kr/ekodibiz', realm: 'ekodibiz-client' },
  { slug: 'ekodimall', name: '에코디몰', domain: 'ekodi.kr/ekodimall', realm: 'ekodimall-client' },
  { slug: 'ekodibiz-trade', name: '에코디비즈 무역', domain: 'ekodi.kr/ekodibiz/trade', realm: 'ekodibiz-trade-client' },
  { slug: 'ekodichurch', name: '에코디교회', domain: 'ekodi.kr/ekodichurch', realm: 'ekodichurch-client' },
  { slug: 'ekodimission', name: '에코디선교회', domain: 'ekodi.kr/ekodimission', realm: 'ekodimission-client' },
  { slug: 'cgma', name: '청계면상인회', domain: 'ekodi.kr/cgma', realm: 'cgma-client' },
  { slug: 'cheonggye-local', name: '청계잇다 지역플랫폼', domain: 'ekodi.kr/cgconnect', realm: 'portal' },
  { slug: 'cheonggye-pass', name: '청계패스', domain: 'ekodi.kr/cgpass', realm: 'portal' },
  { slug: 'cmpmyi', name: '통합 매장 운영', domain: 'ekodi.kr/cmpmyi', realm: 'cmpmyi-client' },
  { slug: 'jadam', name: '자담치킨 목포대점', domain: 'jadam.ekodi.kr', realm: 'jadam-client' },
  { slug: 'pizzamaru', name: '피자마루 목포대점', domain: 'pizzamaru.ekodi.kr', realm: 'pizzamaru-client' },
  { slug: 'yogurt', name: '요거트퍼플 목포대점', domain: 'yogurt.ekodi.kr', realm: 'yogurt-client' },
]);

const TENANT_REALMS = Object.freeze(Object.fromEntries(TENANTS.map(item => [item.slug, item.realm])));
const ROLE_LABELS = Object.freeze({
  owner: '사이트 책임관리자', admin: '사이트 관리자', manager: '운영책임자',
  marketer: '마케팅담당자', accountant: '회계담당자', staff: '실무담당자', member: '회원', viewer: '조회·검수자',
  tenant_admin: '사이트 책임관리자 · 호환', workspace_admin: '사이트 책임관리자 · 호환',
  store_owner: '점주/책임자', marketing_manager: '마케팅담당자', hq_manager: '본사담당자',
  accounting_manager: '회계담당자', senior_pastor: '담임목사/책임관리자', pastor: '목회자', care_staff: '돌봄담당자', church_media: '미디어 담당', church_education: '교육 담당', church_mission: '선교·봉사 담당',
  external_vendor: '외부업체', external_developer: '외부개발자', client_admin: '점주/책임자 · 기존', client_editor: '마케팅담당자 · 기존', client_viewer: '조회·검수자 · 기존',
});
const ROLE_SET = new Set(Object.keys(ROLE_LABELS));

const BULK_ACCESS_TEMPLATES = Object.freeze({
  member_active: Object.freeze({ role:'member', enabled:1, label:'회원 · 활성' }),
  viewer_active: Object.freeze({ role:'viewer', enabled:1, label:'조회·검수자 · 활성' }),
  client_viewer_active: Object.freeze({ role:'client_viewer', enabled:1, label:'조회·검수자 · 기존 · 활성' }),
  disable: Object.freeze({ role:null, enabled:0, label:'현재 역할 유지 · 중지' }),
});
const BULK_ACCESS_LIMIT = 50;

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeDisplayName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 120);
}

function displayNameNote(value) {
  const displayName = normalizeDisplayName(value);
  return displayName ? `display-name:${displayName}` : '';
}

function normalizeTenant(value) {
  const tenant = String(value || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,79}$/.test(tenant) ? tenant : '';
}

function normalizeRole(value) {
  const role = String(value || '').trim().toLowerCase();
  return ROLE_SET.has(role) ? role : '';
}

function normalizeVisibility(value) {
  const visibility = String(value || '').trim().toLowerCase();
  return ['private','public'].includes(visibility) ? visibility : 'private';
}

function validEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizeCapability(value) {
  const capability = String(value || '').trim().toLowerCase();
  return capability.length <= 160 && /^[a-z0-9][a-z0-9._:-]{0,159}$/.test(capability) ? capability : '';
}

const CAPABILITY_DECISION_LABELS = Object.freeze({
  CAPABILITY_REQUIRED: '확인할 권한을 선택해 주세요.',
  GRANT_NOT_FOUND: '등록된 접근권한이 없습니다.',
  GRANT_DISABLED: '접근권한이 중지되어 있습니다.',
  GRANT_EXPIRED: '접근권한이 만료되었습니다.',
  GRANT_INACTIVE: '현재 활성 접근권한이 아닙니다.',
  EXPLICIT_DENY: '명시적으로 차단된 권한입니다.',
  ROLE_WILDCARD: '역할의 전체 권한 범위에 포함되며 명시적 차단 대상이 아닙니다.',
  ROLE_ALLOW: '현재 역할에 포함된 권한입니다.',
  EXPLICIT_ALLOW: '이 멤버십에 명시적으로 추가된 권한입니다.',
  NOT_GRANTED: '현재 역할 또는 개별 권한에 포함되지 않습니다.',
});

function cors(origin, env) {
  const headers = {
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
  if (origin && isAllowedOrigin(origin, env)) headers['access-control-allow-origin'] = origin;
  return headers;
}

function json(data, status, request, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...cors(request.headers.get('origin'), env),
    },
  });
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

export async function ensureCustomerAccessSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS customer_tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      domain TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS customer_access_grants (
      tenant_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      created_by INTEGER,
      last_verified_at TEXT,
      principal_type TEXT NOT NULL DEFAULT 'member',
      github_username TEXT NOT NULL DEFAULT '',
      capabilities_json TEXT NOT NULL DEFAULT '[]',
      denied_capabilities_json TEXT NOT NULL DEFAULT '[]',
      expires_at TEXT,
      note TEXT NOT NULL DEFAULT '',
      visibility TEXT NOT NULL DEFAULT 'private',
      updated_at TEXT,
      updated_by INTEGER,
      PRIMARY KEY (tenant_id, email),
      FOREIGN KEY(tenant_id) REFERENCES customer_tenants(id)
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_customer_access_grants_email ON customer_access_grants(email)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS customer_access_grant_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      email TEXT NOT NULL,
      actor_email TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      before_json TEXT NOT NULL DEFAULT '{}',
      after_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY(tenant_id) REFERENCES customer_tenants(id)
    )`),
  ]);

  try { await db.prepare("ALTER TABLE customer_access_grants ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'").run(); } catch {}

  const now = new Date().toISOString();
  const seed = db.prepare(`INSERT OR IGNORE INTO customer_tenants (slug, name, domain, status, created_at)
    VALUES (?, ?, ?, 'active', ?)`);
  await db.batch(TENANTS.map(tenant => seed.bind(tenant.slug, tenant.name, tenant.domain, now)));
  await db.prepare("UPDATE customer_tenants SET domain = 'ekodi.kr/cgma' WHERE slug = 'cgma' AND domain <> 'ekodi.kr/cgma'").run();
  // Existing CGPASS tenant/grants retain their IDs. Upgrade only known EKODI path aliases.
  await db.prepare("UPDATE OR IGNORE customer_tenants SET domain = 'ekodi.kr/cgpass' WHERE slug = 'cheonggye-pass' AND lower(trim(domain)) IN ('ekodi.kr/cheonggye/pass','ekodi.kr/cheonggyepass')").run();
  await db.prepare("UPDATE OR IGNORE customer_tenants SET domain = 'ekodi.kr/cgconnect' WHERE slug = 'cheonggye-local' AND lower(trim(domain)) = 'ekodi.kr/cheonggye'").run();
  await db.prepare("UPDATE customer_tenants SET domain = 'yogurt.ekodi.kr' WHERE slug = 'yogurt' AND domain <> 'yogurt.ekodi.kr'").run();

  try {
    await db.prepare(`INSERT OR IGNORE INTO customer_access_grants
      (tenant_id, email, role, enabled, created_at, last_verified_at)
      SELECT m.tenant_id, lower(trim(u.email)), m.role,
        CASE WHEN u.status = 'active' AND m.status <> 'disabled' THEN 1 ELSE 0 END,
        m.created_at, u.last_login_at
      FROM customer_memberships m
      JOIN customer_users u ON u.id = m.user_id
      WHERE trim(u.email) <> ''`).run();
  } catch {
    // Legacy tables may not exist in isolated tests. The migration performs this backfill in production.
  }
}

async function adminSession(request, env) {
  const url = new URL(request.url);
  url.pathname = '/api/session';
  url.search = '';
  const response = await authWorker.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers }), env);
  if (!response.ok) return null;
  return response.json();
}

async function requirePlatformElevation(request, env) {
  const url = new URL(request.url);
  url.pathname = '/api/admin-access/elevation';
  url.search = '';
  const response = await handleAdminGoogleAuth(new Request(url.toString(), {
    method:'GET',
    headers:request.headers,
  }), env);
  const data = await response.clone().json().catch(() => ({}));
  if (!response.ok || data?.elevated !== true) {
    return {
      ok:false,
      status:response.status >= 500 ? 503 : 403,
      code:response.status >= 500 ? 'ACCESS_ELEVATION_UNAVAILABLE' : 'ELEVATION_REQUIRED',
      error:response.status >= 500
        ? '추가 인증 상태를 확인할 수 없습니다.'
        : '일괄 권한 변경에는 Google 추가 인증이 필요합니다.',
    };
  }
  return { ok:true, elevatedUntil:data.elevatedUntil || '' };
}

async function adminId(db, session) {
  const row = await db.prepare('SELECT id FROM admins WHERE email = ?').bind(session.email).first();
  return row?.id || null;
}

async function writeAdminAudit(db, session, action, resource, detail = '') {
  const id = await adminId(db, session);
  await db.prepare(`INSERT INTO audit_logs (admin_id, action, resource, detail, created_at)
    VALUES (?, ?, ?, ?, ?)`)
    .bind(id, action, resource, String(detail).slice(0, 500), new Date().toISOString()).run();
}

async function writeGrantAudit(db, tenantId, email, session, action, before = {}, after = {}) {
  await db.prepare(`INSERT INTO customer_access_grant_audit
    (tenant_id, email, actor_email, action, before_json, after_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(tenantId, email, String(session?.email || '').toLowerCase(), action,
      JSON.stringify(before || {}).slice(0, 4000), JSON.stringify(after || {}).slice(0, 4000), new Date().toISOString()).run();
}

async function tenantBySlug(db, slug) {
  return db.prepare('SELECT id, slug, name, domain, status FROM customer_tenants WHERE slug = ?').bind(slug).first();
}

function accessStatus(row) {
  if (Number(row.enabled) !== 1) return 'disabled';
  if (accessGrantExpired(row)) return 'expired';
  return row.last_verified_at ? 'active' : 'pre_registered';
}

function publicAccessRow(row) {
  return {
    email: row.email,
    displayName: row.display_name || '',
    role: row.role,
    roleLabel: ROLE_LABELS[row.role] || row.role,
    principalType: row.principal_type || 'member',
    githubUsername: row.github_username || '',
    expiresAt: row.expires_at || '',
    status: accessStatus(row),
    userStatus: Number(row.enabled) === 1 && !accessGrantExpired(row) ? 'active' : 'disabled',
    lastLoginAt: row.last_verified_at || row.user_last_login_at || '',
    createdAt: row.created_at,
    visibility: normalizeVisibility(row.visibility),
  };
}

const AUDIT_FIELD_LABELS = Object.freeze({
  role: '역할',
  enabled: '사용 상태',
  principal_type: '계정 유형',
  github_username: 'GitHub',
  capabilities_json: '추가 허용 권한',
  denied_capabilities_json: '명시적 차단 권한',
  expires_at: '만료',
  visibility: '목록 공개',
});

function parseAuditJson(value) {
  try {
    const parsed = JSON.parse(String(value || '{}'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function sanitizedAuditValue(field, value) {
  if (field === 'capabilities_json' || field === 'denied_capabilities_json') {
    try {
      const parsed = Array.isArray(value) ? value : JSON.parse(String(value || '[]'));
      return [...new Set((Array.isArray(parsed) ? parsed : []).map(item => String(item || '').trim()).filter(Boolean))].slice(0, 40);
    } catch {
      return [];
    }
  }
  if (value == null || value === '') return '';
  if (field === 'enabled') return Number(value) === 1 ? '활성' : '중지';
  if (field === 'visibility') return normalizeVisibility(value) === 'public' ? '공개' : '비공개';
  return String(value).slice(0, 240);
}

export function sanitizedGrantAuditChanges(beforeRaw, afterRaw) {
  const before = parseAuditJson(beforeRaw);
  const after = parseAuditJson(afterRaw);
  const fields = Object.keys(AUDIT_FIELD_LABELS);
  const changes = [];
  for (const field of fields) {
    const beforeValue = sanitizedAuditValue(field, before[field]);
    const afterValue = sanitizedAuditValue(field, after[field]);
    if (JSON.stringify(beforeValue) === JSON.stringify(afterValue)) continue;
    changes.push({
      field,
      label: AUDIT_FIELD_LABELS[field],
      before: beforeValue,
      after: afterValue,
    });
  }
  return changes;
}

async function evaluateAccessCapability(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant || tenant.status !== 'active') return json({ error: '등록된 사이트가 아닙니다.' }, 404, request, env);
  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug: slug, accessItem: 'members' });
  if (!authority.ok) return json({ error: '이 사이트의 사용자·권한을 확인할 권한이 없습니다.', code: authority.code }, authority.status || 403, request, env);

  const url = new URL(request.url);
  const email = normalizeEmail(url.searchParams.get('email'));
  const capability = normalizeCapability(url.searchParams.get('capability'));
  if (!validEmail(email)) return json({ error: '권한을 확인할 이메일을 입력해 주세요.' }, 400, request, env);
  if (!capability) return json({ error: CAPABILITY_DECISION_LABELS.CAPABILITY_REQUIRED, code: 'CAPABILITY_REQUIRED' }, 400, request, env);

  const grant = await env.DB.prepare(`SELECT role, enabled, principal_type, github_username,
      capabilities_json, denied_capabilities_json, expires_at
    FROM customer_access_grants
    WHERE tenant_id = ? AND lower(trim(email)) = ?`)
    .bind(tenant.id, email).first();

  const decision = tenantGrantCapabilityDecision(grant || null, capability);
  const reason = decision.reason || 'NOT_GRANTED';
  return json({
    tenant: { slug: tenant.slug, name: tenant.name },
    email,
    role: grant?.role || '',
    roleLabel: grant?.role ? (ROLE_LABELS[grant.role] || grant.role) : '',
    capability: decision.capability || capability,
    allowed: Boolean(decision.allowed),
    reason,
    reasonLabel: CAPABILITY_DECISION_LABELS[reason] || '현재 정책 기준으로 확인할 수 없습니다.',
  }, 200, request, env);
}

async function listAccessAudit(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant || tenant.status !== 'active') return json({ error: '등록된 사이트가 아닙니다.' }, 404, request, env);
  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug: slug, accessItem: 'members' });
  if (!authority.ok) return json({ error: '이 사이트의 사용자·권한 변경기록을 조회할 권한이 없습니다.', code: authority.code }, authority.status || 403, request, env);

  const url = new URL(request.url);
  const email = normalizeEmail(url.searchParams.get('email'));
  if (!validEmail(email)) return json({ error: '변경기록을 확인할 이메일을 입력해 주세요.' }, 400, request, env);
  const requestedLimit = Number.parseInt(url.searchParams.get('limit') || '10', 10);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 20) : 10;

  const rows = await env.DB.prepare(`SELECT action, actor_email, before_json, after_json, created_at
    FROM customer_access_grant_audit
    WHERE tenant_id = ? AND lower(trim(email)) = ?
    ORDER BY id DESC
    LIMIT ?`).bind(tenant.id, email, limit).all();

  const history = (rows.results || []).map(row => ({
    action: String(row.action || '').slice(0, 80),
    actorEmail: normalizeEmail(row.actor_email),
    createdAt: row.created_at || '',
    changes: sanitizedAuditChanges(row.before_json, row.after_json),
  }));

  return json({
    tenant: { slug: tenant.slug, name: tenant.name },
    email,
    history,
  }, 200, request, env);
}

async function preregister(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant || tenant.status !== 'active') return json({ error: '등록된 사이트가 아닙니다.' }, 404, request, env);
  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug: slug, accessItem: 'members' });
  if (!authority.ok) return json({ error: '이 사이트의 사용자·권한 관리 권한이 없습니다.', code: authority.code }, authority.status || 403, request, env);
  const session = { email: authority.email };

  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  const role = normalizeRole(body?.role || 'member');
  const displayName = normalizeDisplayName(body?.displayName);
  const visibility = normalizeVisibility(body?.visibility);
  if (!validEmail(email) || !role) return json({ error: '고객 이메일 또는 권한을 확인해 주세요.' }, 400, request, env);

  const grantInput = validateAccessGrantInput({
    role,
    principalType: body?.principalType,
    githubUsername: body?.githubUsername,
    expiresAt: body?.expiresAt,
    capabilities: body?.capabilities,
    deniedCapabilities: body?.deniedCapabilities,
  });
  if (!grantInput.ok) {
    const messages = {
      GITHUB_USERNAME_REQUIRED: '외부개발자는 GitHub 사용자명이 필요합니다.',
      EXPIRY_REQUIRED: '외부협력 권한은 접근 만료일이 필요합니다.',
      INVALID_EXPIRY: '접근 만료일은 현재보다 이후여야 합니다.',
      EXPIRY_TOO_LONG: '외부개발자 접근기간은 최대 180일까지 설정할 수 있습니다.',
    };
    return json({ error: messages[grantInput.error] || '접근권한 설정을 확인해 주세요.', code: grantInput.error }, 400, request, env);
  }

  const existing = await env.DB.prepare(`SELECT role, enabled, last_verified_at, principal_type, github_username, capabilities_json,
      denied_capabilities_json, expires_at
    FROM customer_access_grants WHERE tenant_id = ? AND email = ?`).bind(tenant.id, email).first();
  const decision = accessGrantManagementDecision(authority, { email, role: existing?.role || '' }, { role });
  if (!decision.ok) return json({ error: '자기 자신 또는 책임관리자의 보호 권한은 사이트 관리자가 변경할 수 없습니다.', code: decision.code }, 403, request, env);
  const createdBy = await adminId(env.DB, session);
  const now = new Date().toISOString();
  const after = {
    role,
    enabled: 1,
    principal_type: grantInput.principalType,
    github_username: grantInput.githubUsername,
    capabilities_json: stringifyCapabilityList(grantInput.allowed),
    denied_capabilities_json: stringifyCapabilityList(grantInput.denied),
    expires_at: grantInput.expiresAt || null,
    visibility,
  };

  await env.DB.prepare(`INSERT INTO customer_access_grants
      (tenant_id, email, role, enabled, created_at, created_by, last_verified_at, principal_type, github_username,
       capabilities_json, denied_capabilities_json, expires_at, visibility, updated_at, updated_by)
    VALUES (?, ?, ?, 1, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tenant_id, email) DO UPDATE SET
      role = excluded.role,
      enabled = 1,
      created_by = excluded.created_by,
      principal_type = excluded.principal_type,
      github_username = excluded.github_username,
      capabilities_json = excluded.capabilities_json,
      denied_capabilities_json = excluded.denied_capabilities_json,
      expires_at = excluded.expires_at,
      visibility = excluded.visibility,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by`)
    .bind(tenant.id, email, role, now, createdBy, grantInput.principalType, grantInput.githubUsername,
      stringifyCapabilityList(grantInput.allowed), stringifyCapabilityList(grantInput.denied), grantInput.expiresAt || null, visibility, now, createdBy).run();
  if (displayName) {
    await env.DB.prepare('UPDATE customer_access_grants SET note = ? WHERE tenant_id = ? AND email = ?')
      .bind(displayNameNote(displayName), tenant.id, email).run();
  }

  await writeGrantAudit(env.DB, tenant.id, email, session, existing ? 'grant.update' : 'grant.create', existing || {}, after);
  await writeAdminAudit(env.DB, session, 'customer.access.upsert', tenant.domain, JSON.stringify({ email, role, principalType: grantInput.principalType, expiresAt: grantInput.expiresAt || '' }));

  return json({
    ok: true,
    account: {
      email,
      displayName,
      role,
      principalType: grantInput.principalType,
      githubUsername: grantInput.githubUsername,
      expiresAt: grantInput.expiresAt || '',
      visibility,
      status: existing?.last_verified_at ? 'active' : 'pre_registered',
      tenant: tenant.slug,
      loginUrl: `https://ekodi.kr/auth/?site=${TENANT_REALMS[slug] || `${slug}-client`}`,
    },
  }, existing ? 200 : 201, request, env);
}

async function revokeAccess(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant) return json({ error: '등록된 사이트가 아닙니다.' }, 404, request, env);
  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug: slug, accessItem: 'members', accessAction: 'delete' });
  if (!authority.ok) return json({ error: '이 사이트의 사용자·권한 관리 권한이 없습니다.', code: authority.code }, authority.status || 403, request, env);
  const session = { email: authority.email };
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  if (!validEmail(email)) return json({ error: '접근권한을 회수할 이메일을 확인해 주세요.' }, 400, request, env);
  const existing = await env.DB.prepare(`SELECT role, enabled, last_verified_at, principal_type, github_username, capabilities_json,
      denied_capabilities_json, expires_at FROM customer_access_grants WHERE tenant_id = ? AND email = ?`).bind(tenant.id, email).first();
  if (!existing) return json({ error: '등록된 접근권한을 찾을 수 없습니다.' }, 404, request, env);
  const decision = accessGrantManagementDecision(authority, { email, role: existing.role }, { role: existing.role });
  if (!decision.ok) return json({ error: '자기 자신 또는 책임관리자의 권한은 사이트 관리자가 중지할 수 없습니다.', code: decision.code }, 403, request, env);
  const updatedBy = await adminId(env.DB, session);
  const now = new Date().toISOString();
  await env.DB.prepare(`UPDATE customer_access_grants SET enabled = 0, updated_at = ?, updated_by = ? WHERE tenant_id = ? AND email = ?`)
    .bind(now, updatedBy, tenant.id, email).run();
  await writeGrantAudit(env.DB, tenant.id, email, session, 'grant.revoke', existing, { ...existing, enabled: 0 });
  await writeAdminAudit(env.DB, session, 'customer.access.revoke', tenant.domain, JSON.stringify({ email, role: existing.role }));
  return json({ ok: true, email, tenant: tenant.slug, status: 'disabled' }, 200, request, env);
}

async function updateAccess(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant) return json({ error: '등록된 사이트가 아닙니다.' }, 404, request, env);
  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug: slug, accessItem: 'members' });
  if (!authority.ok) return json({ error: '이 사이트의 사용자·권한을 수정할 권한이 없습니다.', code: authority.code }, authority.status || 403, request, env);
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  if (!validEmail(email)) return json({ error: '수정할 이메일을 확인해 주세요.' }, 400, request, env);
  const existing = await env.DB.prepare(`SELECT role, enabled, last_verified_at, principal_type, github_username,
      capabilities_json, denied_capabilities_json, expires_at, visibility
    FROM customer_access_grants WHERE tenant_id = ? AND email = ?`).bind(tenant.id, email).first();
  if (!existing) return json({ error: '등록된 접근권한을 찾을 수 없습니다.' }, 404, request, env);

  const nextRole = normalizeRole(body?.role || existing.role);
  const decision = accessGrantManagementDecision(authority, { email, role: existing.role }, { role: nextRole });
  if (!decision.ok) return json({ error: '보호된 책임관리자 권한은 이 화면에서 변경할 수 없습니다.', code: decision.code }, 403, request, env);

  const roleChanged = nextRole !== normalizeRole(existing.role);
  const validated = validateAccessGrantInput({
    role: nextRole,
    principalType: existing.principal_type,
    githubUsername: body?.githubUsername ?? (roleChanged ? '' : existing.github_username),
    expiresAt: body?.expiresAt ?? (roleChanged ? '' : existing.expires_at),
    capabilities: body?.capabilities ?? (roleChanged ? [] : existing.capabilities_json),
    deniedCapabilities: body?.deniedCapabilities ?? (roleChanged ? [] : existing.denied_capabilities_json),
  });
  if (!validated.ok) return json({ error: '접근권한 설정을 확인해 주세요.', code: validated.error }, 400, request, env);

  const enabled = body?.enabled === false || body?.status === 'disabled' ? 0 : 1;
  // 사용 중지는 회수와 같으므로 접근권한 표의 「삭제」가 있어야 한다.
  if (!enabled && Number(existing.enabled) === 1 && authority.scope !== 'platform') {
    const matrix = await accessMatrixDecision(env, { site: slug, item: 'members', action: 'delete', email: authority.email });
    if (!matrix.allowed) return json({ error: '접근권한을 회수할 권한이 없습니다.', code: matrix.code }, matrix.status, request, env);
  }
  const visibility = normalizeVisibility(body?.visibility ?? existing.visibility);
  const now = new Date().toISOString();
  const updatedBy = await adminId(env.DB, { email: authority.email });
  await env.DB.prepare(`UPDATE customer_access_grants
    SET role=?, enabled=?, principal_type=?, github_username=?, capabilities_json=?, denied_capabilities_json=?,
        expires_at=?, visibility=?, updated_at=?, updated_by=?
    WHERE tenant_id=? AND email=?`)
    .bind(nextRole, enabled, validated.principalType, validated.githubUsername,
      stringifyCapabilityList(validated.allowed), stringifyCapabilityList(validated.denied), validated.expiresAt || null,
      visibility, now, updatedBy, tenant.id, email).run();
  // 이 사이트 명단에 보이는 이름만 바꾼다(계정 이름은 그대로).
  const displayName = normalizeDisplayName(body?.displayName);
  if (displayName) {
    await env.DB.prepare('UPDATE customer_access_grants SET note = ? WHERE tenant_id = ? AND email = ?')
      .bind(displayNameNote(displayName), tenant.id, email).run();
  }
  const after = { role: nextRole, enabled, principal_type: validated.principalType, github_username: validated.githubUsername,
    capabilities_json: stringifyCapabilityList(validated.allowed), denied_capabilities_json: stringifyCapabilityList(validated.denied),
    expires_at: validated.expiresAt || null, visibility };
  await writeGrantAudit(env.DB, tenant.id, email, { email: authority.email }, 'grant.update', existing, after);
  return json({ ok:true, email, tenant:tenant.slug, role:nextRole, enabled:Boolean(enabled), visibility }, 200, request, env);
}


async function bulkApplyAccessTemplate(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant || tenant.status !== 'active') return json({ error:'등록된 사이트가 아닙니다.' }, 404, request, env);

  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug:slug, accessItem:'members' });
  if (!authority.ok) return json({ error:'이 사이트의 사용자·권한을 수정할 권한이 없습니다.', code:authority.code }, authority.status || 403, request, env);
  if (authority.scope !== 'platform') {
    return json({ error:'일괄 권한 변경은 최고관리자 플랫폼 범위에서만 사용할 수 있습니다.', code:'ACCESS_BULK_PLATFORM_ONLY' }, 403, request, env);
  }

  const elevation = await requirePlatformElevation(request, env);
  if (!elevation.ok) return json({ error:elevation.error, code:elevation.code }, elevation.status, request, env);

  const body = await readJson(request);
  const templateId = String(body?.template || '').trim();
  const template = BULK_ACCESS_TEMPLATES[templateId];
  if (!template) return json({ error:'지원하지 않는 일괄 권한 템플릿입니다.', code:'ACCESS_BULK_TEMPLATE_INVALID' }, 400, request, env);

  const emails = [...new Set((Array.isArray(body?.emails) ? body.emails : []).map(normalizeEmail).filter(validEmail))];
  if (!emails.length) return json({ error:'변경할 사용자를 선택해 주세요.', code:'ACCESS_BULK_EMPTY' }, 400, request, env);
  if (emails.length > BULK_ACCESS_LIMIT) {
    return json({ error:`한 번에 최대 ${BULK_ACCESS_LIMIT}명까지 변경할 수 있습니다.`, code:'ACCESS_BULK_LIMIT', limit:BULK_ACCESS_LIMIT }, 400, request, env);
  }

  const session = { email:authority.email };
  const updatedBy = await adminId(env.DB, session);
  const results = [];
  let changed = 0;

  for (const email of emails) {
    const existing = await env.DB.prepare(`SELECT role, enabled, last_verified_at, principal_type, github_username,
        capabilities_json, denied_capabilities_json, expires_at, visibility
      FROM customer_access_grants WHERE tenant_id = ? AND email = ?`)
      .bind(tenant.id, email).first();

    if (!existing) {
      results.push({ email, ok:false, code:'ACCESS_NOT_FOUND' });
      continue;
    }

    const nextRole = template.role || normalizeRole(existing.role);
    const decision = accessGrantManagementDecision(authority, { email, role:existing.role }, { role:nextRole });
    if (!decision.ok) {
      results.push({ email, ok:false, code:decision.code });
      continue;
    }

    const roleChanged = nextRole !== normalizeRole(existing.role);
    const validated = validateAccessGrantInput({
      role:nextRole,
      principalType:existing.principal_type,
      githubUsername:roleChanged ? '' : existing.github_username,
      expiresAt:roleChanged ? '' : existing.expires_at,
      capabilities:roleChanged ? [] : existing.capabilities_json,
      deniedCapabilities:roleChanged ? [] : existing.denied_capabilities_json,
    });
    if (!validated.ok) {
      results.push({ email, ok:false, code:validated.error });
      continue;
    }

    const nextEnabled = template.enabled;
    const sameRole = nextRole === normalizeRole(existing.role);
    const sameEnabled = Number(existing.enabled) === Number(nextEnabled);
    if (sameRole && sameEnabled) {
      results.push({ email, ok:true, changed:false, role:nextRole, enabled:Boolean(nextEnabled) });
      continue;
    }

    const now = new Date().toISOString();
    const allowedJson = stringifyCapabilityList(validated.allowed);
    const deniedJson = stringifyCapabilityList(validated.denied);
    await env.DB.prepare(`UPDATE customer_access_grants
      SET role=?, enabled=?, principal_type=?, github_username=?, capabilities_json=?, denied_capabilities_json=?,
          expires_at=?, updated_at=?, updated_by=?
      WHERE tenant_id=? AND email=?`)
      .bind(nextRole, nextEnabled, validated.principalType, validated.githubUsername, allowedJson, deniedJson,
        validated.expiresAt || null, now, updatedBy, tenant.id, email).run();

    const after = {
      role:nextRole,
      enabled:nextEnabled,
      principal_type:validated.principalType,
      github_username:validated.githubUsername,
      capabilities_json:allowedJson,
      denied_capabilities_json:deniedJson,
      expires_at:validated.expiresAt || null,
      visibility:existing.visibility,
    };
    await writeGrantAudit(env.DB, tenant.id, email, session, 'grant.update', existing, after);
    results.push({ email, ok:true, changed:true, role:nextRole, enabled:Boolean(nextEnabled) });
    changed += 1;
  }

  await writeAdminAudit(env.DB, session, 'customer.access.bulk-template', tenant.domain, JSON.stringify({
    tenant:tenant.slug,
    template:templateId,
    requested:emails.length,
    changed,
    rejected:results.filter(item => !item.ok).length,
  }));

  return json({
    ok:true,
    tenant:{ slug:tenant.slug, name:tenant.name },
    template:{ id:templateId, label:template.label },
    requested:emails.length,
    changed,
    rejected:results.filter(item => !item.ok).length,
    elevatedUntil:elevation.elevatedUntil,
    results,
  }, 200, request, env);
}

async function listAccessUsers(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant) return json({ error: '등록된 사이트가 아닙니다.' }, 404, request, env);
  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug: slug, accessItem: 'members' });
  if (!authority.ok) return json({ error: '이 사이트의 사용자·권한을 조회할 권한이 없습니다.', code: authority.code }, authority.status || 403, request, env);

  const rows = await env.DB.prepare(`SELECT
      a.email, a.role, a.enabled, a.created_at, a.last_verified_at, a.principal_type, a.github_username, a.expires_at, a.visibility,
      COALESCE(u.display_name, '') AS display_name,
      COALESCE(u.last_login_at, '') AS user_last_login_at
    FROM customer_access_grants a
    LEFT JOIN customer_users u ON lower(trim(u.email)) = a.email
    WHERE a.tenant_id = ?
    ORDER BY a.email`).bind(tenant.id).all();

  return json({ tenant: { slug: tenant.slug, name: tenant.name, domain: tenant.domain }, users: rows.results.map(publicAccessRow) }, 200, request, env);
}

// Site administrator roster: roles that operate a site/space (not ordinary members or viewers).
export const SITE_ADMIN_ROSTER_ROLES = Object.freeze([
  'owner','admin','manager','staff','marketer','accountant','store_owner','hq_manager','marketing_manager',
  'accounting_manager','senior_pastor','pastor','care_staff','church_media','church_education','church_mission','external_vendor','external_developer',
  'tenant_admin','workspace_admin','client_admin','client_editor',
]);
const SITE_ADMIN_ROSTER_ROLE_SET = new Set(SITE_ADMIN_ROSTER_ROLES);

async function siteAdminRosterAuthority(request, env, tenant) {
  const authority = await resolveTenantAccessAuthority(request, env, { tenantSlug: tenant.slug, accessItem: 'members', accessAction: 'write' });
  if (authority.ok) return { ok: true, canManage: true, scope: authority.scope, email: authority.email, role: authority.role };
  // Read-only: an active site administrator of this site may see who else administers it.
  const principal = await principalFromSupabaseRequest(request);
  const email = normalizeEmail(principal?.email);
  if (!email) return { ok: false, status: 401, code: 'ACCESS_AUTH_REQUIRED' };
  const grant = await env.DB.prepare(`SELECT role, enabled, principal_type, expires_at, last_verified_at
    FROM customer_access_grants WHERE tenant_id = ? AND lower(trim(email)) = ?`).bind(tenant.id, email).first();
  if (!grant || !accessGrantIsActive(grant) || !SITE_ADMIN_ROSTER_ROLE_SET.has(normalizeRole(grant.role))) {
    return { ok: false, status: 403, code: 'SITE_ADMIN_ROSTER_FORBIDDEN' };
  }
  return { ok: true, canManage: false, scope: 'tenant-readonly', email, role: normalizeRole(grant.role) };
}

// SUPER-ADMIN-ROSTER-001 (소유자 요청 2026-12-24): 최고관리자는 모든 사이트에 자동 권한이 있으므로 모든 사이트 명단에
// 「최고관리자」로 표시한다. 기준은 권한 판정(tenant-access-authority.js platformSuperAdminRow)과 같다. 사이트별 등록 행은 만들지 않는다.
async function listPlatformSuperAdmins(env) {
  const rows = await env.DB.prepare(`SELECT lower(trim(g.email)) AS email, COALESCE(NULLIF(u.display_name, ''), g.display_name, '') AS display_name
    FROM admins a JOIN admin_google_accounts g ON lower(trim(g.email)) = lower(trim(a.email))
    LEFT JOIN customer_users u ON lower(trim(u.email)) = lower(trim(g.email))
    WHERE a.role = 'super_admin' AND g.role = 'super_admin' AND g.status = 'active'
    ORDER BY g.email`).all().catch(() => ({ results: [] }));
  return (rows?.results || []).map(row => ({
    email: row.email, displayName: row.display_name || '', role: 'super_admin', roleLabel: '최고관리자',
    status: 'active', visibility: 'private', platform: true,
  }));
}
function withSuperAdmins(superAdmins, admins) {
  const emails = new Set(superAdmins.map(item => item.email));
  return [...superAdmins, ...admins.filter(item => !emails.has(item.email))];
}

async function listSiteAdminRoster(request, env, slug) {
  const tenant = await tenantBySlug(env.DB, slug);
  if (!tenant) return json({ error: '등록된 사이트가 아닙니다.' }, 404, request, env);
  const access = await siteAdminRosterAuthority(request, env, tenant);
  if (!access.ok) return json({ error: '이 사이트의 관리자 목록을 볼 권한이 없습니다.', code: access.code }, access.status || 403, request, env);
  const rows = await env.DB.prepare(`SELECT
      a.email, a.role, a.enabled, a.created_at, a.last_verified_at, a.principal_type, a.github_username, a.expires_at, a.visibility,
      COALESCE(u.display_name, '') AS display_name,
      COALESCE(u.last_login_at, '') AS user_last_login_at
    FROM customer_access_grants a
    LEFT JOIN customer_users u ON lower(trim(u.email)) = a.email
    WHERE a.tenant_id = ?
    ORDER BY a.email`).bind(tenant.id).all();
  const admins = (rows.results || [])
    .filter(row => SITE_ADMIN_ROSTER_ROLE_SET.has(normalizeRole(row.role)))
    .map(row => {
      const item = publicAccessRow(row);
      if (!access.canManage) { delete item.githubUsername; }
      return item;
    });
  const superAdmins = await listPlatformSuperAdmins(env);
  return json({
    tenant: { slug: tenant.slug, name: tenant.name, domain: tenant.domain },
    viewer: { email: access.email, role: access.role, scope: access.scope, canManage: access.canManage },
    roles: SITE_ADMIN_ROSTER_ROLES.filter(role => ROLE_SET.has(role)).map(role => ({ role, label: ROLE_LABELS[role] || role })),
    admins: withSuperAdmins(superAdmins, admins),
  }, 200, request, env);
}

async function listDirectory(request, env) {
  const session = await adminSession(request, env);
  if (!session) return json({ error: 'EKODI 관리자 인증이 필요합니다.' }, 401, request, env);

  const [tenantRows, memberRows] = await Promise.all([
    env.DB.prepare(`SELECT
        t.slug, t.name, t.domain, t.status,
        COUNT(a.email) AS members,
        SUM(CASE WHEN a.enabled = 1 AND (a.expires_at IS NULL OR a.expires_at > ?) AND a.last_verified_at IS NOT NULL THEN 1 ELSE 0 END) AS active_users,
        SUM(CASE WHEN a.enabled = 1 AND (a.expires_at IS NULL OR a.expires_at > ?) AND a.last_verified_at IS NULL THEN 1 ELSE 0 END) AS google_pending
      FROM customer_tenants t
      LEFT JOIN customer_access_grants a ON a.tenant_id = t.id
      GROUP BY t.id
      ORDER BY t.name`).bind(new Date().toISOString(), new Date().toISOString()).all(),
    env.DB.prepare(`SELECT
        a.email, a.role, a.enabled, a.created_at, a.last_verified_at, a.principal_type, a.github_username, a.expires_at, a.visibility,
        t.slug, t.name AS tenant_name, t.domain, t.status AS tenant_status,
        COALESCE(u.display_name, '') AS display_name,
        COALESCE(u.last_login_at, '') AS user_last_login_at
      FROM customer_access_grants a
      JOIN customer_tenants t ON t.id = a.tenant_id
      LEFT JOIN customer_users u ON lower(trim(u.email)) = a.email
      ORDER BY t.name, a.email`).all(),
  ]);

  const members = memberRows.results.map(row => ({
    ...publicAccessRow(row),
    tenant: {
      slug: row.slug,
      name: row.tenant_name,
      domain: row.domain,
      status: row.tenant_status,
    },
  }));

  const roleCounts = new Map();
  for (const member of members) roleCounts.set(member.role, (roleCounts.get(member.role) || 0) + 1);
  const roles = [...roleCounts.entries()]
    .map(([role, count]) => ({ role, label: ROLE_LABELS[role] || role, count }))
    .sort((left, right) => left.label.localeCompare(right.label, 'ko'));

  const tenants = tenantRows.results.map(row => ({
    slug: row.slug,
    name: row.name,
    domain: row.domain,
    status: row.status,
    members: Number(row.members || 0),
    activeUsers: Number(row.active_users || 0),
    googlePending: Number(row.google_pending || 0),
  }));

  const superAdmins = await listPlatformSuperAdmins(env);
  return json({
    superAdmins,
    summary: {
      uniqueGoogleAccounts: new Set(members.map(member => member.email)).size,
      memberships: members.length,
      tenants: tenants.length,
      active: members.filter(member => member.status === 'active').length,
      pending: members.filter(member => member.status === 'pre_registered').length,
      externalCollaborators: members.filter(member => member.principalType === 'external_collaborator').length,
      expired: members.filter(member => member.status === 'expired').length,
    },
    tenants,
    roles,
    members,
  }, 200, request, env);
}

export async function handleGoogleCustomerPreregistration(request, env) {
  if (!env.DB) return json({ error: '데이터베이스 연결이 설정되지 않았습니다.' }, 503, request, env);
  const origin = request.headers.get('origin');
  if (origin && !isAllowedOrigin(origin, env)) return json({ error: '허용되지 않은 요청입니다.' }, 403, request, env);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin, env) });
  await ensureCustomerAccessSchema(env.DB);

  const path = new URL(request.url).pathname;
  if (request.method === 'GET' && path === '/api/customers/directory') {
    return listDirectory(request, env);
  }

  const preregisterMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/pre-register$/);
  if (request.method === 'POST' && preregisterMatch) {
    const slug = normalizeTenant(preregisterMatch[1]);
    if (!slug) return json({ error: '등록된 고객사가 아닙니다.' }, 404, request, env);
    return preregister(request, env, slug);
  }

  const evaluateMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/access\/evaluate$/);
  if (request.method === 'GET' && evaluateMatch) {
    const slug = normalizeTenant(evaluateMatch[1]);
    if (!slug) return json({ error: '등록된 고객사가 아닙니다.' }, 404, request, env);
    return evaluateAccessCapability(request, env, slug);
  }

  const auditMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/access\/audit$/);
  if (request.method === 'GET' && auditMatch) {
    const slug = normalizeTenant(auditMatch[1]);
    if (!slug) return json({ error: '등록된 고객사가 아닙니다.' }, 404, request, env);
    return listAccessAudit(request, env, slug);
  }

  const bulkTemplateMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/access\/bulk-template$/);
  if (request.method === 'POST' && bulkTemplateMatch) {
    const slug = normalizeTenant(bulkTemplateMatch[1]);
    if (!slug) return json({ error:'등록된 고객사가 아닙니다.' }, 404, request, env);
    return bulkApplyAccessTemplate(request, env, slug);
  }

  const revokeMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/access\/revoke$/);
  if (request.method === 'POST' && revokeMatch) {
    const slug = normalizeTenant(revokeMatch[1]);
    if (!slug) return json({ error: '등록된 고객사가 아닙니다.' }, 404, request, env);
    return revokeAccess(request, env, slug);
  }

  const updateMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/access\/update$/);
  if (request.method === 'POST' && updateMatch) {
    const slug = normalizeTenant(updateMatch[1]);
    if (!slug) return json({ error: '등록된 고객사가 아닙니다.' }, 404, request, env);
    return updateAccess(request, env, slug);
  }

  const rosterMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/admin-roster$/);
  if (request.method === 'GET' && rosterMatch) {
    const slug = normalizeTenant(rosterMatch[1]);
    if (!slug) return json({ error: '등록된 고객사가 아닙니다.' }, 404, request, env);
    return listSiteAdminRoster(request, env, slug);
  }

  const usersMatch = path.match(/^\/api\/customers\/tenants\/([a-z0-9-]+)\/users$/);
  if (request.method === 'GET' && usersMatch) {
    const slug = normalizeTenant(usersMatch[1]);
    if (!slug) return json({ error: '등록된 고객사가 아닙니다.' }, 404, request, env);
    return listAccessUsers(request, env, slug);
  }

  return null;
}
