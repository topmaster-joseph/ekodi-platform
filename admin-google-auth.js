import { isAllowedOrigin } from './auth-worker.js';
import { adminAuthorityForRole, authorizeEkodiAction } from './ekodi-authorization.js';
import { loadBillingIdentity } from './membership-identity.js';

const encoder = new TextEncoder();
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const ADMIN_ROLES = new Set(['super_admin', 'operator', 'viewer']);
const CHALLENGE_MINUTES = 10;
const SESSION_HOURS = 8;
// Disabled until Supabase Person RPC + admin capability checks have passed staging.
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const ekodiAdminBridgeEnabled = env => String(env.EKODI_ADMIN_FEDERATED_LOGIN_ENABLED || '') === 'true';
export function ekodiBridgeTargetsAdminConsole(returnTo) {
  try {
    const u = new URL(String(returnTo || ''));
    // EKODI serves every surface from the apex (zero-subdomain policy); any other
    // host, or the /admin console path, is treated as the Google-only console.
    if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'ekodi.kr') return true;
    return u.pathname === '/admin' || u.pathname.startsWith('/admin/');
  } catch { return true; }
}
const PRIVILEGED_MINUTES = 15;
const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
let jwksCache = { keys: [], expiresAt: 0 };
const schemaInitCache = new WeakMap();

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256(value) {
  return bytesToHex(await crypto.subtle.digest('SHA-256', encoder.encode(String(value || ''))));
}

function base64UrlBytes(value) {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function base64UrlJson(value) {
  return JSON.parse(new TextDecoder().decode(base64UrlBytes(value)));
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function validEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function cors(origin, env) {
  const headers = {
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
  if (origin && isAllowedOrigin(origin, env)) headers['access-control-allow-origin'] = origin;
  return headers;
}

function json(data, status, request, env) {
  const origin = request.headers.get('origin');
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...cors(origin, env),
    },
  });
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

function configuredGoogleClientId(env) {
  const value = String(env.GOOGLE_CLIENT_ID || '').trim();
  return value.endsWith('.apps.googleusercontent.com') ? value : '';
}

function configuredIdentityOrigin(env) {
  const value = String(env.GOOGLE_IDENTITY_ORIGIN || '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    const local = /^(localhost|127\.0\.0\.1)$/i.test(url.hostname);
    return (url.protocol === 'https:' || (url.protocol === 'http:' && local)) ? url.origin : '';
  } catch { return ''; }
}

function workspaceDomain(env) {
  return String(env.ADMIN_WORKSPACE_DOMAIN || '').trim().toLowerCase();
}
function protectedBootstrapEmails(env) {
  // Configured by the platform owner in each deployment environment, not by a caller.
  return new Set(String(env.ADMIN_GOOGLE_BOOTSTRAP_EMAILS || '')
    .split(',').map(normalizeEmail).filter(validEmail));
}

function isD1DailyReadLimit(error) {
  const code = String(error?.code || error?.cause?.code || '');
  const message = String(error?.message || error?.cause?.message || error || '');
  return code === '7500' || /daily row read limit/i.test(message) || /\bcode[:=\s]*7500\b/i.test(message);
}

function nextD1DailyResetIso(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)).toISOString();
}

function d1DailyLimitResponse(request, env) {
  return json({
    error: '관리자 인증 저장소의 일일 사용량 한도에 도달했습니다. 저장소 한도가 초기화된 뒤 다시 시도해 주세요.',
    code: 'AUTH_STORE_DAILY_LIMIT',
    retryAt: nextD1DailyResetIso(),
  }, 503, request, env);
}

async function ensureSchema(db, env) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      birth_hash TEXT NOT NULL,
      birth_salt TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'super_admin',
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(admin_id) REFERENCES admins(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER,
      action TEXT NOT NULL,
      resource TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY(admin_id) REFERENCES admins(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_google_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      google_sub TEXT UNIQUE,
      required_hd TEXT,
      display_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'operator',
      status TEXT NOT NULL DEFAULT 'active',
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS google_login_challenges (
      nonce_hash TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ekodi_admin_login_challenges (
      nonce_hash TEXT PRIMARY KEY, expires_at TEXT NOT NULL, created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS admin_privileged_sessions (
      token_hash TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(admin_id) REFERENCES admins(id)
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_admin_google_status ON admin_google_accounts(status, role)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_google_challenge_expiry ON google_login_challenges(expires_at)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_admin_privileged_expiry ON admin_privileged_sessions(expires_at)'),
  ]);

  const columns = await db.prepare('PRAGMA table_info(admins)').all();
  if (!columns.results.some(column => column.name === 'password_iterations')) {
    await db.prepare('ALTER TABLE admins ADD COLUMN password_iterations INTEGER NOT NULL DEFAULT 310000').run();
  }

  const bootstrap = [...protectedBootstrapEmails(env)];
  const hd = workspaceDomain(env);
  const now = new Date().toISOString();
  for (const email of bootstrap) {
    const requiredHd = hd && email.endsWith(`@${hd}`) ? hd : null;
    // The two deployment-designated recovery administrators must not silently
    // disappear after an unrelated admin-account edit or a worker restart.
    await db.prepare(`INSERT INTO admin_google_accounts
      (email, required_hd, role, status, created_at, updated_at)
      VALUES (?, ?, 'super_admin', 'active', ?, ?)
      ON CONFLICT(email) DO UPDATE SET role='super_admin', status='active',
        required_hd=excluded.required_hd, updated_at=excluded.updated_at
      WHERE admin_google_accounts.role <> 'super_admin'
         OR admin_google_accounts.status <> 'active'
         OR admin_google_accounts.required_hd IS NOT excluded.required_hd`)
      .bind(email, requiredHd, now, now).run();
    await db.prepare("UPDATE admins SET role='super_admin' WHERE lower(email)=? AND role <> 'super_admin'")
      .bind(email).run();
  }
}

async function ensureSchemaOnce(db, env) {
  if (!db || (typeof db !== 'object' && typeof db !== 'function')) return ensureSchema(db, env);
  let pending = schemaInitCache.get(db);
  if (!pending) {
    pending = ensureSchema(db, env).catch(error => {
      schemaInitCache.delete(db);
      throw error;
    });
    schemaInitCache.set(db, pending);
  }
  return pending;
}

async function writeAudit(db, adminId, action, resource, detail = '') {
  await db.prepare(`INSERT INTO audit_logs (admin_id, action, resource, detail, created_at)
    VALUES (?, ?, ?, ?, ?)`)
    .bind(adminId || null, action, resource, String(detail).slice(0, 500), new Date().toISOString()).run();
}

async function requestTokenHash(request) {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return '';
  const token = authorization.slice(7).trim();
  if (!token || token.length > 256) return '';
  return sha256(token);
}

async function authenticateAdmin(request, db) {
  const tokenHash = await requestTokenHash(request);
  if (!tokenHash) return null;
  const admin = await db.prepare(`SELECT admins.id, admins.email, admins.role, sessions.expires_at
    FROM sessions JOIN admins ON admins.id = sessions.admin_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?`)
    .bind(tokenHash, new Date().toISOString()).first();
  return admin ? { ...admin, tokenHash } : null;
}

async function privilegedUntil(db, admin) {
  if (!admin?.tokenHash) return null;
  const now = new Date().toISOString();
  await db.prepare('DELETE FROM admin_privileged_sessions WHERE expires_at <= ?').bind(now).run();
  const row = await db.prepare(`SELECT expires_at FROM admin_privileged_sessions
    WHERE token_hash = ? AND admin_id = ? AND expires_at > ?`)
    .bind(admin.tokenHash, admin.id, now).first();
  return row?.expires_at || null;
}

async function issueSession(db, adminId) {
  const token = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_HOURS * 60 * 60 * 1000);
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now.toISOString()).run();
  await db.prepare('DELETE FROM admin_privileged_sessions WHERE expires_at <= ?').bind(now.toISOString()).run();
  await db.prepare(`INSERT INTO sessions (token_hash, admin_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)`)
    .bind(tokenHash, adminId, expiresAt.toISOString(), now.toISOString()).run();
  return { token, expiresAt: expiresAt.toISOString() };
}

async function getGoogleKeys() {
  if (jwksCache.expiresAt > Date.now() && jwksCache.keys.length) return jwksCache.keys;
  const response = await fetch(JWKS_URL, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('Google 공개키를 확인할 수 없습니다.');
  const data = await response.json();
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] || 300);
  jwksCache = { keys: Array.isArray(data.keys) ? data.keys : [], expiresAt: Date.now() + Math.max(60, maxAge) * 1000 };
  return jwksCache.keys;
}

async function verifyGoogleIdToken(token, clientId, expectedNonce) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('Google 인증 토큰 형식이 올바르지 않습니다.');
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = base64UrlJson(encodedHeader);
  const payload = base64UrlJson(encodedPayload);
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Google 인증 서명 형식이 올바르지 않습니다.');
  const keys = await getGoogleKeys();
  const jwk = keys.find(key => key.kid === header.kid && key.kty === 'RSA');
  if (!jwk) {
    jwksCache.expiresAt = 0;
    const refreshed = await getGoogleKeys();
    const retry = refreshed.find(key => key.kid === header.kid && key.kty === 'RSA');
    if (!retry) throw new Error('Google 인증 공개키를 찾을 수 없습니다.');
    return verifyGoogleSignature(retry, encodedHeader, encodedPayload, encodedSignature, payload, clientId, expectedNonce);
  }
  return verifyGoogleSignature(jwk, encodedHeader, encodedPayload, encodedSignature, payload, clientId, expectedNonce);
}

async function verifyGoogleSignature(jwk, encodedHeader, encodedPayload, encodedSignature, payload, clientId, expectedNonce) {
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const verified = await crypto.subtle.verify(
    { name: 'RSASSA-PKCS1-v1_5' },
    key,
    base64UrlBytes(encodedSignature),
    encoder.encode(`${encodedHeader}.${encodedPayload}`),
  );
  if (!verified) throw new Error('Google 인증 서명을 확인할 수 없습니다.');
  const now = Math.floor(Date.now() / 1000);
  const audienceOk = Array.isArray(payload.aud) ? payload.aud.includes(clientId) : payload.aud === clientId;
  if (!audienceOk) throw new Error('Google 인증 대상이 EKODI와 일치하지 않습니다.');
  if (!GOOGLE_ISSUERS.has(payload.iss)) throw new Error('Google 인증 발급자를 확인할 수 없습니다.');
  if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) <= now) throw new Error('Google 인증 토큰이 만료되었습니다.');
  if (Number(payload.iat || now) > now + 300) throw new Error('Google 인증 토큰 시간이 올바르지 않습니다.');
  if (!payload.sub || !payload.email || payload.email_verified !== true) throw new Error('확인된 Google 계정이 필요합니다.');
  if (!expectedNonce || payload.nonce !== expectedNonce) throw new Error('Google 로그인 요청 확인값이 일치하지 않습니다.');
  return payload;
}

async function consumeChallenge(db, nonce) {
  if (!/^[a-f0-9]{48}$/i.test(String(nonce || ''))) return false;
  const nonceHash = await sha256(nonce);
  const now = new Date().toISOString();
  await db.prepare('DELETE FROM google_login_challenges WHERE expires_at <= ?').bind(now).run();
  const row = await db.prepare('SELECT nonce_hash FROM google_login_challenges WHERE nonce_hash = ? AND expires_at > ?')
    .bind(nonceHash, now).first();
  if (!row) return false;
  await db.prepare('DELETE FROM google_login_challenges WHERE nonce_hash = ?').bind(nonceHash).run();
  return true;
}

async function ensureAdminRow(db, account) {
  let admin = await db.prepare('SELECT id, email, role FROM admins WHERE email = ?').bind(account.email).first();
  if (admin) {
    if (admin.role !== account.role) {
      await db.prepare('UPDATE admins SET role = ? WHERE id = ?').bind(account.role, admin.id).run();
      admin.role = account.role;
    }
    return admin;
  }
  const randomHex = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const result = await db.prepare(`INSERT INTO admins
    (email, password_hash, password_salt, password_iterations, birth_hash, birth_salt, role, created_at)
    VALUES (?, ?, ?, 310000, ?, ?, ?, ?)`)
    .bind(account.email, randomHex, salt, randomHex, salt, account.role, new Date().toISOString()).run();
  return { id: result.meta.last_row_id, email: account.email, role: account.role };
}

async function handleLogin(request, env) {
  const clientId = configuredGoogleClientId(env);
  if (!clientId) return json({ error: 'Google 관리자 로그인이 아직 연결되지 않았습니다.', code: 'GOOGLE_CLIENT_ID_REQUIRED' }, 503, request, env);
  const body = await readJson(request);
  const nonce = String(body?.nonce || '').trim();
  const consumed = await consumeChallenge(env.DB, nonce);
  if (!consumed) return json({ error: '로그인 요청이 만료되었거나 이미 사용되었습니다.' }, 400, request, env);
  const payload = await verifyGoogleIdToken(body?.credential, clientId, nonce);
  const email = normalizeEmail(payload.email);
  const account = await env.DB.prepare(`SELECT * FROM admin_google_accounts WHERE email = ? AND status = 'active'`).bind(email).first();
  if (!account) return json({ error: '사전 등록되지 않은 Google 계정입니다.', code: 'GOOGLE_ACCOUNT_NOT_ALLOWED' }, 403, request, env);
  if (account.required_hd && String(payload.hd || '').toLowerCase() !== account.required_hd) {
    return json({ error: '등록된 Google Workspace 조직 계정으로 로그인해 주세요.' }, 403, request, env);
  }
  if (account.google_sub && account.google_sub !== payload.sub) {
    return json({ error: '사전 등록된 Google 계정과 고유 ID가 일치하지 않습니다.' }, 403, request, env);
  }
  const now = new Date().toISOString();
  if (!account.google_sub) {
    await env.DB.prepare(`UPDATE admin_google_accounts
      SET google_sub = ?, display_name = ?, last_login_at = ?, updated_at = ? WHERE id = ?`)
      .bind(payload.sub, String(payload.name || '').slice(0, 120), now, now, account.id).run();
    account.google_sub = payload.sub;
  } else {
    await env.DB.prepare('UPDATE admin_google_accounts SET display_name = ?, last_login_at = ?, updated_at = ? WHERE id = ?')
      .bind(String(payload.name || '').slice(0, 120), now, now, account.id).run();
  }
  const admin = await ensureAdminRow(env.DB, account);
  const session = await issueSession(env.DB, admin.id);
  await writeAudit(env.DB, admin.id, 'session.google_login', 'platform', `${email}:${payload.sub}`);
  return json({
    ok: true,
    email,
    name: payload.name || '',
    role: account.role,
    provider: 'google',
    authority: adminAuthorityForRole(account.role),
    ...session,
  }, 200, request, env);
}

function capabilityError(decision, request, env) {
  if (decision.code === 'ELEVATION_REQUIRED') {
    return json({
      error: '보호된 작업은 추가 Google 인증이 필요합니다.',
      code: 'ELEVATION_REQUIRED',
      privilegedSessionMinutes: PRIVILEGED_MINUTES,
    }, 403, request, env);
  }
  if (decision.code === 'CAPABILITY_FORBIDDEN' || decision.code === 'SCOPE_FORBIDDEN') {
    return json({ error: '이 작업에 필요한 관리자 권한이 없습니다.', code: decision.code }, 403, request, env);
  }
  return json({ error: '관리자 인증이 필요합니다.', code: 'AUTH_REQUIRED' }, 401, request, env);
}

async function requireCapability(request, env, capability) {
  const admin = await authenticateAdmin(request, env.DB);
  if (!admin) return { error: json({ error: '관리자 인증이 필요합니다.', code: 'AUTH_REQUIRED' }, 401, request, env) };
  const elevatedUntil = await privilegedUntil(env.DB, admin);
  const authority = adminAuthorityForRole(admin.role, {
    scope: { type:'platform', id:'global' },
    elevated: Boolean(elevatedUntil),
    elevatedUntil,
  });
  const decision = authorizeEkodiAction({
    authority,
    requiredCapabilities: [capability],
    resourceScope: { type:'platform', id:'global' },
  });
  if (!decision.allowed) return { error: capabilityError(decision, request, env), admin, authority };
  return { admin, authority };
}

async function elevationStatus(request, env) {
  const admin = await authenticateAdmin(request, env.DB);
  if (!admin) return json({ error: '관리자 인증이 필요합니다.', code: 'AUTH_REQUIRED' }, 401, request, env);
  const elevatedUntil = await privilegedUntil(env.DB, admin);
  return json({
    elevated: Boolean(elevatedUntil),
    elevatedUntil,
    privilegedSessionMinutes: PRIVILEGED_MINUTES,
    authority: adminAuthorityForRole(admin.role, { elevated:Boolean(elevatedUntil), elevatedUntil }),
  }, 200, request, env);
}

async function elevateSession(request, env) {
  const admin = await authenticateAdmin(request, env.DB);
  if (!admin) return json({ error: '관리자 인증이 필요합니다.', code: 'AUTH_REQUIRED' }, 401, request, env);
  const clientId = configuredGoogleClientId(env);
  if (!clientId) return json({ error: 'Google 관리자 인증이 연결되지 않았습니다.', code: 'GOOGLE_CLIENT_ID_REQUIRED' }, 503, request, env);
  const body = await readJson(request);
  const nonce = String(body?.nonce || '').trim();
  if (!await consumeChallenge(env.DB, nonce)) {
    return json({ error: '추가 인증 요청이 만료되었거나 이미 사용되었습니다.', code: 'ELEVATION_CHALLENGE_INVALID' }, 400, request, env);
  }
  const payload = await verifyGoogleIdToken(body?.credential, clientId, nonce);
  const email = normalizeEmail(payload.email);
  if (email !== normalizeEmail(admin.email)) {
    return json({ error: '현재 관리자와 동일한 Google 계정으로 인증해 주세요.', code: 'ELEVATION_ACCOUNT_MISMATCH' }, 403, request, env);
  }
  const account = await env.DB.prepare(`SELECT * FROM admin_google_accounts WHERE email = ? AND status = 'active'`).bind(email).first();
  if (!account) return json({ error: '활성 관리자 Google 계정을 찾을 수 없습니다.', code: 'GOOGLE_ACCOUNT_NOT_ALLOWED' }, 403, request, env);
  if (account.required_hd && String(payload.hd || '').toLowerCase() !== account.required_hd) {
    return json({ error: '등록된 Google Workspace 조직 계정으로 인증해 주세요.', code: 'GOOGLE_WORKSPACE_REQUIRED' }, 403, request, env);
  }
  if (account.google_sub && account.google_sub !== payload.sub) {
    return json({ error: '등록된 Google 계정의 고유 ID와 일치하지 않습니다.', code: 'ELEVATION_SUB_MISMATCH' }, 403, request, env);
  }
  if (!account.google_sub) {
    await env.DB.prepare('UPDATE admin_google_accounts SET google_sub = ?, updated_at = ? WHERE id = ?')
      .bind(payload.sub, new Date().toISOString(), account.id).run();
  }
  const now = new Date();
  const elevatedUntil = new Date(now.getTime() + PRIVILEGED_MINUTES * 60 * 1000).toISOString();
  await env.DB.prepare(`INSERT INTO admin_privileged_sessions(token_hash, admin_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(token_hash) DO UPDATE SET admin_id=excluded.admin_id, expires_at=excluded.expires_at, created_at=excluded.created_at`)
    .bind(admin.tokenHash, admin.id, elevatedUntil, now.toISOString()).run();
  await writeAudit(env.DB, admin.id, 'session.elevated', 'platform', `google:${elevatedUntil}`);
  return json({
    ok: true,
    elevated: true,
    elevatedUntil,
    privilegedSessionMinutes: PRIVILEGED_MINUTES,
    authority: adminAuthorityForRole(admin.role, { elevated:true, elevatedUntil }),
  }, 200, request, env);
}

async function revokeElevation(request, env) {
  const admin = await authenticateAdmin(request, env.DB);
  if (!admin) return json({ error: '관리자 인증이 필요합니다.', code: 'AUTH_REQUIRED' }, 401, request, env);
  await env.DB.prepare('DELETE FROM admin_privileged_sessions WHERE token_hash = ? AND admin_id = ?')
    .bind(admin.tokenHash, admin.id).run();
  await writeAudit(env.DB, admin.id, 'session.elevation_revoked', 'platform');
  return json({ ok:true, elevated:false }, 200, request, env);
}

async function listAccounts(request, env) {
  const gate = await requireCapability(request, env, 'admin:accounts.read');
  if (gate.error) return gate.error;
  const rows = await env.DB.prepare(`SELECT id, email, required_hd, display_name, role, status,
      CASE WHEN google_sub IS NULL THEN 0 ELSE 1 END AS googleBound,
      last_login_at, created_at, updated_at
    FROM admin_google_accounts ORDER BY CASE role WHEN 'super_admin' THEN 0 WHEN 'operator' THEN 1 ELSE 2 END, email`).all();
  return json({ accounts: rows.results || [], workspaceDomain: workspaceDomain(env) }, 200, request, env);
}

async function addAccount(request, env) {
  const gate = await requireCapability(request, env, 'admin:accounts.write');
  if (gate.error) return gate.error;
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  const role = String(body?.role || 'operator').trim();
  if (!validEmail(email) || !ADMIN_ROLES.has(role)) return json({ error: '이메일과 관리자 권한을 확인해 주세요.' }, 400, request, env);
  const hd = workspaceDomain(env);
  const requiredHd = hd && email.endsWith(`@${hd}`) ? hd : null;
  const now = new Date().toISOString();
  try {
    const result = await env.DB.prepare(`INSERT INTO admin_google_accounts
      (email, required_hd, role, status, created_at, updated_at)
      VALUES (?, ?, ?, 'active', ?, ?)`)
      .bind(email, requiredHd, role, now, now).run();
    await writeAudit(env.DB, gate.admin.id, 'admin_google.allow', 'admin-access', `${email}:${role}`);
    return json({ ok: true, id: result.meta.last_row_id, email, role, requiredHd }, 201, request, env);
  } catch (error) {
    if (String(error?.message || '').toLowerCase().includes('unique')) return json({ error: '이미 사전 등록된 Google 계정입니다.' }, 409, request, env);
    throw error;
  }
}

async function updateAccount(request, env, id) {
  const gate = await requireCapability(request, env, 'admin:accounts.write');
  if (gate.error) return gate.error;
  const body = await readJson(request);
  const role = String(body?.role || '').trim();
  const status = String(body?.status || '').trim();
  if (!ADMIN_ROLES.has(role) || !['active', 'disabled'].includes(status)) return json({ error: '권한과 상태를 확인해 주세요.' }, 400, request, env);
  const target = await env.DB.prepare('SELECT * FROM admin_google_accounts WHERE id = ?').bind(id).first();
  if (!target) return json({ error: '관리자 계정을 찾을 수 없습니다.' }, 404, request, env);
  if (protectedBootstrapEmails(env).has(normalizeEmail(target.email)) &&
      (role !== 'super_admin' || status !== 'active'))
    return json({ error: '지정된 최고관리자 복구 계정은 비활성화하거나 강등할 수 없습니다.', code: 'PROTECTED_SUPER_ADMIN' }, 409, request, env);
  if (target.email === gate.admin.email && status !== 'active') return json({ error: '현재 로그인한 최고관리자 계정은 비활성화할 수 없습니다.' }, 409, request, env);
  if (target.role === 'super_admin' && (role !== 'super_admin' || status !== 'active')) {
    const count = await env.DB.prepare(`SELECT COUNT(*) AS count FROM admin_google_accounts
      WHERE role = 'super_admin' AND status = 'active' AND id <> ?`).bind(id).first();
    if (Number(count.count) < 1) return json({ error: '활성 최고관리자는 최소 1명 이상 유지해야 합니다.' }, 409, request, env);
  }
  const now = new Date().toISOString();
  await env.DB.prepare('UPDATE admin_google_accounts SET role = ?, status = ?, updated_at = ? WHERE id = ?')
    .bind(role, status, now, id).run();
  const linkedAdmin = await env.DB.prepare('SELECT id FROM admins WHERE email = ?').bind(target.email).first();
  if (linkedAdmin) {
    // A disabled allowlist row must not leave a privileged legacy admins.role behind.
    await env.DB.prepare('UPDATE admins SET role = ? WHERE id = ?').bind(status === 'active' ? role : 'viewer', linkedAdmin.id).run();
    if (status === 'disabled') {
      await env.DB.prepare('DELETE FROM admin_privileged_sessions WHERE admin_id = ?').bind(linkedAdmin.id).run();
      await env.DB.prepare('DELETE FROM sessions WHERE admin_id = ?').bind(linkedAdmin.id).run();
    }
  }
  await writeAudit(env.DB, gate.admin.id, 'admin_google.update', 'admin-access', `${target.email}:${role}:${status}`);
  return json({ ok: true }, 200, request, env);
}

async function removeAccount(request, env, id) {
  const gate = await requireCapability(request, env, 'admin:accounts.write');
  if (gate.error) return gate.error;
  const target = await env.DB.prepare('SELECT * FROM admin_google_accounts WHERE id = ?').bind(id).first();
  if (!target) return json({ error: '관리자 계정을 찾을 수 없습니다.' }, 404, request, env);
  if (protectedBootstrapEmails(env).has(normalizeEmail(target.email)))
    return json({ error: '지정된 최고관리자 복구 계정은 삭제할 수 없습니다.', code: 'PROTECTED_SUPER_ADMIN' }, 409, request, env);
  if (target.email === gate.admin.email) return json({ error: '현재 로그인한 최고관리자 자신의 권한은 제거할 수 없습니다.' }, 409, request, env);
  if (target.role === 'super_admin' && target.status === 'active') {
    const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM admin_google_accounts WHERE role = 'super_admin' AND status = 'active' AND id <> ?").bind(id).first();
    if (Number(count.count) < 1) return json({ error: '활성 최고관리자는 최소 1명 이상 유지해야 합니다.' }, 409, request, env);
  }
  const linkedAdmin = await env.DB.prepare('SELECT id FROM admins WHERE email = ?').bind(target.email).first();
  if (linkedAdmin) {
    await env.DB.prepare('DELETE FROM admin_privileged_sessions WHERE admin_id = ?').bind(linkedAdmin.id).run();
    await env.DB.prepare('DELETE FROM sessions WHERE admin_id = ?').bind(linkedAdmin.id).run();
    // Removal revokes the legacy role as well, so no email-keyed path keeps platform scope.
    await env.DB.prepare("UPDATE admins SET role = 'viewer' WHERE id = ?").bind(linkedAdmin.id).run();
  }
  await env.DB.prepare('DELETE FROM admin_google_accounts WHERE id = ?').bind(id).run();
  await writeAudit(env.DB, gate.admin.id, 'admin_google.remove', 'admin-access', target.email + ':' + target.role + ':' + target.status);
  return json({ ok: true, removed: { id: target.id, email: target.email } }, 200, request, env);
}

// Alternate EKODI provider credentials are verified against Supabase Auth,
// then resolved to one signed-in Person. Nothing from the browser determines
// an administrator role or a payment/member plan.
// EKODI verifies Google ID tokens in identity-api and then issues a Supabase email
// session, so Supabase provider metadata never says "google". The canonical proof is
// EKODI's login_identities registry, read through identity-api /identities.
const EKODI_IDENTITY_API = `${SUPABASE_URL}/functions/v1/identity-api`;

// Google identities of the EKODI Person that authenticated the CURRENT session.
export function googleIdentitiesOf(payload = {}) {
  const out = [];
  for (const identity of Array.isArray(payload?.identities) ? payload.identities : []) {
    if (String(identity?.provider || '').toLowerCase() !== 'google') continue;
    if (identity?.status !== 'active' || identity?.is_current !== true) continue;
    const email = normalizeEmail(identity.email);
    if (validEmail(email)) out.push(Object.freeze({ email }));
  }
  return out;
}

// Same allowlist the console's own Google login enforces. Workspace-domain-locked
// accounts still need the direct Google proof (hd is not in the registry).
export function googleIdentityMatchesAccount(google = {}, account = {}) {
  if (!google?.email || !account?.email) return false;
  if (normalizeEmail(account.email) !== google.email) return false;
  if (account.required_hd) return false;
  return true;
}

async function serverConfirmsPlatformAdmin(token) {
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/access-api/platform-authority`,{
      headers:{apikey:SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`},
      cache:'no-store',
    });
    if (!response.ok) return false;
    return (await response.json().catch(()=>null))?.platformAdmin === true;
  } catch { return false; }
}

async function currentGoogleIdentities(token) {
  try {
    const response = await fetch(`${EKODI_IDENTITY_API}/identities`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}`, origin: 'https://ekodi.kr', 'cache-control': 'no-store' },
      cache: 'no-store',
    });
    if (!response.ok) return [];
    return googleIdentitiesOf(await response.json().catch(() => null));
  } catch { return []; }
}

async function handleEkodiAdminLogin(request, env) {
  const body = await readJson(request);
  const nonce = String(body?.nonce || '');
  if (!/^[a-f0-9]{48}$/i.test(nonce)) return json({error:'로그인 확인 요청이 올바르지 않습니다.'},400,request,env);
  // Owner decision 2026-11-01: the central EKODI admin console stays Google-only.
  // Owner decision 2026-12-04 (no duplicate login): a central EKODI session that was
  // itself proven by the SAME registered Google account (email + Google sub + hd) is
  // accepted for the console, so an administrator is not asked to log in twice.
  // Kakao/Naver/email sessions remain refused for the console.
  const consoleTarget = ekodiBridgeTargetsAdminConsole(body?.returnTo);
  const bearer = String(request.headers.get('authorization') || '');
  const token = bearer.startsWith('Bearer ') ? bearer.slice(7).trim() : '';
  if (!token || token.length > 8192) return json({error:'EKODI 인증 세션이 필요합니다.'},401,request,env);

  // Atomic single-use challenge, not a reusable cookie or provider email.
  const hash = await sha256(nonce);
  const consumed = await env.DB.prepare(`DELETE FROM ekodi_admin_login_challenges
    WHERE nonce_hash=? AND expires_at>? RETURNING nonce_hash`)
    .bind(hash,new Date().toISOString()).first();
  if (!consumed) return json({error:'로그인 인증 요청이 만료되었거나 이미 사용되었습니다.'},409,request,env);

  const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`,{
    headers:{apikey:SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`},
    cache:'no-store',
  });
  if (!userResponse.ok) return json({error:'EKODI 인증 세션을 확인할 수 없습니다.'},401,request,env);
  const user = await userResponse.json();
  if (!user?.id || !user?.email_confirmed_at || user?.is_anonymous===true)
    return json({error:'확인된 EKODI 계정으로 다시 로그인해 주세요.'},403,request,env);

  const identity = await loadBillingIdentity({
    accessToken:token, authUser:user, supabaseUrl:SUPABASE_URL,
    publishableKey:SUPABASE_PUBLISHABLE_KEY,
  });
  if (!identity?.personId || !identity?.ekodiId || !identity.verifiedEmails?.length)
    return json({error:'유효한 EKODI 회원 신원을 확인할 수 없습니다.'},403,request,env);

  let account=null;
  if (consoleTarget) {
    for (const google of await currentGoogleIdentities(token)) {
      const row = await env.DB.prepare(`SELECT * FROM admin_google_accounts
        WHERE email=? AND status='active'`).bind(google.email).first();
      if (row && googleIdentityMatchesAccount(google,row)) { account=row; break; }
    }
    // Owner decision 2026-12-06: the header already showed 「전체관리」 because the server
    // confirmed this account as super admin (access-api platformAdmin: a verified Google
    // identity on the same Person + platform role). The console honours that same server
    // check instead of asking the super admin to authenticate again, whatever login path
    // opened the current session. Operator/viewer accounts still need a Google session.
    if (!account && await serverConfirmsPlatformAdmin(token)) {
      for (const email of identity.verifiedEmails) {
        const row = await env.DB.prepare(`SELECT * FROM admin_google_accounts
          WHERE email=? AND status='active'`).bind(email).first();
        if (row && row.role === 'super_admin' && !row.required_hd) { account=row; break; }
      }
    }
    if (!account) return json({
      error:'EKODI 통합 관리자 화면은 등록된 Google 계정으로만 로그인할 수 있습니다.',code:'ADMIN_CONSOLE_GOOGLE_ONLY'
    },403,request,env);
  }
  if (!account) for (const email of identity.verifiedEmails) {
    const row = await env.DB.prepare(`SELECT * FROM admin_google_accounts
      WHERE email=? AND status='active'`).bind(email).first();
    // Workspace domain-locked accounts still require the original Google
    // Workspace proof. Alternate providers never bypass this restriction.
    if (row && !row.required_hd) { account=row; break; }
  }
  if (!account) return json({
    error:'이 EKODI 계정에는 승인된 관리자 권한이 없습니다.',code:'EKODI_ADMIN_GRANT_REQUIRED'
  },403,request,env);

  if (account.role === 'super_admin') {
    // For platform super-admin, independent Supabase authority is mandatory
    // in addition to D1 explicit allowlist. Never trust email alone.
    const authorityResponse = await fetch(`${SUPABASE_URL}/functions/v1/access-api/platform-authority`,{
      headers:{apikey:SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`},
      cache:'no-store',
    });
    const authority = authorityResponse.ok ? await authorityResponse.json().catch(()=>null) : null;
    if (authority?.platformAdmin !== true) return json({
      error:'서버의 최고관리자 권한 확인이 필요합니다.',code:'PLATFORM_AUTHORITY_REQUIRED'
    },403,request,env);
  }
  // Preserve D1's role/session authority and high-risk fresh Google step-up.
  // The alternative login never creates privileged (elevated) sessions.
  const admin = await ensureAdminRow(env.DB,account);
  const session = await issueSession(env.DB,admin.id);
  await writeAudit(env.DB,admin.id,consoleTarget?'session.ekodi_google_sso':'session.ekodi_login','platform',
    `ekodi_person:${identity.personId};admin:${account.id}`);
  return json({
    ok:true, email:account.email,role:account.role,provider:'ekodi',
    authority:adminAuthorityForRole(account.role),...session
  },200,request,env);
}

export async function handleAdminGoogleAuth(request, env) {
  const origin = request.headers.get('origin');
  if (!isAllowedOrigin(origin, env)) return json({ error: '허용되지 않은 요청입니다.' }, 403, request, env);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin, env) });
  const url = new URL(request.url);
  const path = url.pathname;
  const identityOrigin = configuredIdentityOrigin(env);
  const ekodiSensitive = path.startsWith('/api/ekodi/admin/') && path !== '/api/ekodi/admin/config';
  const identitySensitive = path.startsWith('/api/google/') || ekodiSensitive || (path === '/api/admin-access/elevation' && request.method === 'POST');
  if (ekodiSensitive && (!origin || !identityOrigin || origin !== identityOrigin)) {
    return json({error:'공식 EKODI 인증 화면에서만 관리자 인증을 진행할 수 있습니다.',code:'IDENTITY_ORIGIN_REQUIRED'},403,request,env);
  }
  if (identitySensitive && origin && identityOrigin && origin !== identityOrigin) {
    return json({ error: '현재 인증 환경에서 허용되지 않은 Google 로그인 Origin입니다.', code: 'IDENTITY_ORIGIN_MISMATCH' }, 403, request, env);
  }

  // This route is environment-backed. It must not consume D1 reads just to render the Google sign-in entry.
  if (request.method === 'GET' && path === '/api/ekodi/admin/config') {
    return json({enabled:ekodiAdminBridgeEnabled(env) && Boolean(identityOrigin),identityOrigin},200,request,env);
  }
  if (request.method === 'GET' && path === '/api/google/config') {
    const clientId = configuredGoogleClientId(env);
    return json({ enabled: Boolean(clientId), clientId, identityOrigin, mode: clientId ? 'google_allowlist' : 'password_fallback' }, 200, request, env);
  }
  if (!env.DB) return json({ error: '데이터베이스 연결이 설정되지 않았습니다.' }, 503, request, env);

  try {
    await ensureSchemaOnce(env.DB, env);
    if (request.method === 'POST' && path === '/api/ekodi/admin/challenge') {
      if (!ekodiAdminBridgeEnabled(env)) return json({error:'통합 관리자 인증은 아직 활성화되지 않았습니다.'},503,request,env);
      const nonce=bytesToHex(crypto.getRandomValues(new Uint8Array(24)));
      const now=new Date();
      await env.DB.prepare('DELETE FROM ekodi_admin_login_challenges WHERE expires_at<=?').bind(now.toISOString()).run();
      await env.DB.prepare('INSERT INTO ekodi_admin_login_challenges(nonce_hash,expires_at,created_at) VALUES (?,?,?)')
        .bind(await sha256(nonce),new Date(now.getTime()+5*60*1000).toISOString(),now.toISOString()).run();
      return json({nonce},201,request,env);
    }
    if (request.method === 'POST' && path === '/api/ekodi/admin/login') {
      if (!ekodiAdminBridgeEnabled(env)) return json({error:'통합 관리자 인증은 아직 활성화되지 않았습니다.'},503,request,env);
      return handleEkodiAdminLogin(request,env);
    }
    if (request.method === 'POST' && path === '/api/google/challenge') {
    if (!configuredGoogleClientId(env)) return json({ error: 'Google 관리자 로그인이 아직 연결되지 않았습니다.' }, 503, request, env);
    const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(24)));
    const nonceHash = await sha256(nonce);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CHALLENGE_MINUTES * 60 * 1000);
    await env.DB.prepare('DELETE FROM google_login_challenges WHERE expires_at <= ?').bind(now.toISOString()).run();
    await env.DB.prepare('INSERT INTO google_login_challenges (nonce_hash, expires_at, created_at) VALUES (?, ?, ?)')
      .bind(nonceHash, expiresAt.toISOString(), now.toISOString()).run();
    return json({ nonce, expiresAt: expiresAt.toISOString() }, 201, request, env);
  }
  if (request.method === 'POST' && path === '/api/google/login') return handleLogin(request, env);
  if (path === '/api/admin-access/elevation') {
    if (request.method === 'GET') return elevationStatus(request, env);
    if (request.method === 'POST') return elevateSession(request, env);
    if (request.method === 'DELETE') return revokeElevation(request, env);
  }
  if (request.method === 'GET' && path === '/api/admin-access/google-accounts') return listAccounts(request, env);
  if (request.method === 'POST' && path === '/api/admin-access/google-accounts') return addAccount(request, env);
  const match = path.match(/^\/api\/admin-access\/google-accounts\/(\d+)$/);
  if (request.method === 'PUT' && match) return updateAccount(request, env, Number(match[1]));
  if (request.method === 'DELETE' && match) return removeAccount(request, env, Number(match[1]));
    return json({ error: 'Google 관리자 인증 경로를 찾을 수 없습니다.' }, 404, request, env);
  } catch (error) {
    if (isD1DailyReadLimit(error)) return d1DailyLimitResponse(request, env);
    throw error;
  }
}
