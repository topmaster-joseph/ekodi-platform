import {annualDuesYear,parseAnnualDues,rosterDuesGrade,gradeForDues} from './cgma-annual-dues.mjs';
import {createCgmaDeliberationStorageAuthority,DELIBERATION_AUTHORITY_PATH} from './cgma-deliberation-storage-authority.mjs';
import { handleRosterSelfHttp, ROSTER_SELF_PATH } from './cgma-member-roster-http.mjs';
import { createRosterSelfService } from './cgma-member-roster-self.mjs';
import { createRosterLinkStore } from './cgma-member-roster-link-store.mjs';
import { createRosterProof, normalizeRosterInput } from './cgma-member-roster-proof.mjs';
import { parseActiveRoster, normalizeText } from './cgma-member-roster-match.mjs';
import { superviseConnection } from './integration-connection-supervisor.js';
import { marketingYouTubeOAuthErrorCode } from './marketing-youtube-oauth-error.js';
import { handleAdminSessionFastPath } from './admin-session-fastpath.js';
import { handleCgmaAccounting, CGMA_ACCOUNTING_PATH } from './cgma-accounting-control.js';
import { handleCgmaCheckin, CGMA_CHECKIN_PATH } from './cgma-checkin-api.js';

const BASE = '/api/control/storage/google';
const REDIRECT_URI = 'https://drive.ekodi.kr/api/control/storage/google/callback';
const CANONICAL_REDIRECT_URI = 'https://ekodi.kr/storage/api/control/storage/google/callback';
const MARKETING_YOUTUBE_CALLBACK = 'https://ekodi.kr/marketing-connect-api/oauth/youtube/callback';
const ALLOWED_GOOGLE_REDIRECT_URIS = new Set([REDIRECT_URI,CANONICAL_REDIRECT_URI]);
const ALLOWED_MARKETING_GOOGLE_REDIRECT_URIS = new Set([MARKETING_YOUTUBE_CALLBACK]);
const YOUTUBE_SCOPES = ['openid','email','https://www.googleapis.com/auth/youtube.upload','https://www.googleapis.com/auth/youtube.readonly'];
const GOOGLE_USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo';
// admin.ekodi.kr only redirects to the apex admin home and drops the path, so
// OAuth returns land on the canonical apex Storage screen (owner report 2026-12-05).
const ADMIN_ORIGIN = 'https://ekodi.kr';
const ADMIN_RETURN_PATH = '/admin/settings/storage';
const ADMIN_RETURN = `${ADMIN_ORIGIN}${ADMIN_RETURN_PATH}`;
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const CHEONGGYE_SPREADSHEET_ID = '1NNYUFgkle_vzSvR-HWM6EVhvfd5qdgJmF2ZYbK9gtlo';
const CHEONGGYE_SHEET_NAME = '웹관리';
const CHEONGGYE_SCOPE = 'cheonggye-merchant-association';
const CHEONGGYE_CONNECTION_CACHE_KEY = 'control/cheonggye/storage-connection.json';
const CHEONGGYE_ADMIN_SESSION_CACHE_PREFIX = 'control/cheonggye/admin-session/';
const CHEONGGYE_ADMIN_SESSION_FRESH_MS = 5 * 60 * 1000;
const CHEONGGYE_ADMIN_SESSION_STALE_MS = 30 * 60 * 1000;
const GOOGLE_REAUTH_REQUIRED = 'GOOGLE_REAUTH_REQUIRED';
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CHEONGGYE_WORKSPACE_SLUGS = new Set(['cheonggye','cgma']);
// platform_admin: current_site_activity_contexts는 검증된 최고관리자에게 모든 고객사이트를 이 역할로 돌려준다(관리자인데 '권한 없음'이던 원인).
const CHEONGGYE_WORKSPACE_ADMIN_ROLES = new Set(['platform_admin','tenant_admin','workspace_admin','owner','admin','manager','client_admin']);
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
];
const ROUTES = [
  ['core','01_CORE'], ['church','02_CHURCH'], ['biz','03_BIZ'], ['books','04_BOOKS'],
  ['community','05_COMMUNITY'], ['work','06_WORK'], ['education','07_EDUCATION'],
  ['media','08_MEDIA'], ['camp','09_CAMP'], ['backup','99_BACKUP'],
];
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function json(data, status = 200, sourceHeaders = new Headers()) {
  const headers = new Headers({
    'content-type':'application/json; charset=utf-8', 'cache-control':'no-store',
    'x-content-type-options':'nosniff', vary:'Origin',
  });
  for (const name of ['access-control-allow-origin','access-control-allow-headers','access-control-allow-methods','access-control-max-age']) {
    const value = sourceHeaders.get(name); if (value) headers.set(name, value);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

// Owner request 2026-12-06: a readable result page. The plain-language
// message comes first, technical codes are folded away, and the next step is a
// clear button back to the Storage screen.
function html(message, ok = false) {
  const title = ok ? 'Google Drive 연결 완료' : 'Google Drive 연결을 마치지 못했습니다';
  const raw = String(message || '');
  const codeMatch = raw.match(/\s*\(오류 코드: ([^)]*)\)\s*$/);
  const body = codeMatch ? raw.slice(0, codeMatch.index) : raw;
  const code = codeMatch ? codeMatch[1].replace(/[<>&"]/g, '') : '';
  const accent = ok ? '#127a4a' : '#b4441c';
  const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>`+
    `<body style="margin:0;background:#f4f6f9;font-family:system-ui,-apple-system,'Segoe UI','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#182438">`+
    `<main style="max-width:560px;margin:8vh auto;padding:0 16px"><section style="background:#fff;border:1px solid #dfe5ee;border-radius:16px;padding:28px 26px;box-shadow:0 6px 24px rgba(24,36,56,.06)">`+
    `<div style="width:44px;height:44px;border-radius:50%;background:${accent}1a;color:${accent};display:grid;place-items:center;font-size:22px;font-weight:800">${ok?'✓':'!'}</div>`+
    `<h1 style="font-size:22px;line-height:1.35;margin:16px 0 10px">${title}</h1>`+
    `<p style="font-size:15px;line-height:1.7;margin:0 0 20px;color:#33445c">${body}</p>`+
    `<a href="${ADMIN_RETURN}" style="display:inline-block;background:#182438;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">저장소 화면으로 돌아가기</a>`+
    (code ? `<details style="margin-top:22px;font-size:13px;color:#5b6b80"><summary style="cursor:pointer">기술 정보 (관리자 확인용)</summary><p style="margin:8px 0 0;word-break:break-all;font-family:ui-monospace,Consolas,monospace">${code}</p></details>` : '')+
    `</section></main></body></html>`;
  return new Response(page, {
    status:ok ? 200 : 400, headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}
  });
}

// 연결 실패 이유를 화면에 알려 관리자가 바로 다시 시도할 수 있게 한다(자격증명·토큰 값은 표시하지 않음).
export function oauthCallbackFailureMessage(error = {}) {
  const code = String(error?.code || '');
  const googleError = String(error?.googleError || '').replace(/[^a-z_]/gi, '').slice(0, 40);
  const retry = '<a href="/admin/settings/storage">Storage 화면</a>에서 「Google 연결」을 다시 눌러 주세요. 휴대폰 앱(카카오톡 등) 안의 브라우저보다 Chrome이나 PC에서 진행하면 안정적입니다.';
  if (code === 'GOOGLE_SCOPE_NOT_GRANTED' || /insufficient|permission/i.test(String(error?.message || '')))
    return `Google 권한 화면에서 일부 항목이 선택되지 않았습니다. 다시 연결하면서 <b>모든 항목에 체크</b>한 뒤 「계속」을 눌러 주세요. ${retry} (오류 코드: GOOGLE_SCOPE_NOT_GRANTED)`;
  if (googleError === 'invalid_grant')
    return `Google 인증 코드가 이미 사용되었거나 만료되었습니다. ${retry} (오류 코드: invalid_grant)`;
  if (code === 'GOOGLE_TOKEN_EXCHANGE_FAILED')
    return `Google 인증 코드를 교환하지 못했습니다. ${retry} (오류 코드: ${googleError || code})`;
  if (/^GOOGLE_DRIVE_API_403$/.test(code) && /accessNotConfigured|SERVICE_DISABLED|BILLING|billing|projectDenied|suspended/i.test(googleError))
    return `Google Cloud 프로젝트에서 Drive 사용이 막혀 있습니다(결제 계정 정지 또는 Drive API 비활성). 대표님이 Google Cloud 결제·API 상태를 복구해야 연결됩니다. (오류 코드: ${code}${googleError ? ' · ' + googleError : ''})`;
  const stage = String(error?.stage || '').replace(/[^A-Z_]/g, '');
  // Storage-side failures (D1/crypto) carry no secrets in their message, but
  // strip anything address- or token-like before showing a short reason.
  const detail = stage === 'CONNECTION_SAVE'
    ? String(error?.message || error?.name || '').replace(/\S+@\S+|[A-Za-z0-9_-]{24,}/g, '').replace(/[^A-Za-z0-9_.:() -]/g, '').trim().slice(0, 120)
    : '';
  return `Google Drive 계정 연결 중 오류가 발생했습니다. ${retry} (오류 코드: ${code.replace(/[^A-Z0-9_]/g, '') || 'GOOGLE_OAUTH_CALLBACK_FAILED'}${googleError ? ' · ' + googleError : ''}${stage ? ' · ' + stage : ''}${detail ? ' · ' + detail : ''})`;
}

// Google sign-in succeeded and the credential is saved, but the shared drive
// was not made ready. Say so instead of silently returning to the admin home.
export function primaryActivationMessage(result = {}) {
  const code = String(result?.code || 'PRIMARY_AUTO_ACTIVATE_FAILED').replace(/[^A-Z0-9_]/g, '').slice(0, 60);
  const detail = String(result?.detail || '').replace(/\S+@\S+|[A-Za-z0-9_-]{24,}/g, '').replace(/[<>&"]/g, '').trim().slice(0, 160);
  return `Google 계정 연결은 저장됐지만 EKODI 공유드라이브 준비가 끝나지 않았습니다. 이 화면을 캡처해 관리자(Claude)에게 보내 주세요. (오류 코드: ${code}${detail ? ' · ' + detail : ''})`;
}

function safeAdminReturnPath(value) {
  const candidate = String(value || '').trim();
  if (!candidate || candidate.length > 2048 || !candidate.startsWith('/') || candidate.startsWith('//')) return ADMIN_RETURN_PATH;
  try {
    const target = new URL(candidate, ADMIN_ORIGIN);
    if (target.origin !== ADMIN_ORIGIN) return ADMIN_RETURN_PATH;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch { return ADMIN_RETURN_PATH; }
}
function adminRedirect(returnTo = ADMIN_RETURN_PATH) {
  const location = new URL(safeAdminReturnPath(returnTo), ADMIN_ORIGIN).toString();
  return new Response(null, { status:303, headers:{ location, 'cache-control':'no-store', 'referrer-policy':'no-referrer' } });
}

function splitList(value) { return String(value || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean); }
function primaryDomains(env) {
  const configured = splitList(env.STORAGE_PRIMARY_GOOGLE_DOMAINS);
  return configured.length ? configured : ['ekodi.kr'];
}
function primaryAccountEmail(env) { return String(env.STORAGE_PRIMARY_GOOGLE_EMAIL || '').trim().toLowerCase(); }
function approvedSharedDriveEmails(env) {
  // Account whitelist is NOT a Google Drive permission grant. The actual
  // membership remains managed and audited by Google Shared Drive.
  return [...new Set([primaryAccountEmail(env),...splitList(env.STORAGE_SHARED_DRIVE_APPROVED_EMAILS)].filter(Boolean))];
}
function primarySharedDriveId(env) { return String(env.STORAGE_PRIMARY_SHARED_DRIVE_ID || '').trim(); }
function primarySharedDriveName(env) { return String(env.STORAGE_PRIMARY_SHARED_DRIVE_NAME || 'EKODI').trim() || 'EKODI'; }
function googleClientId(env) { return String(env.GOOGLE_DRIVE_CLIENT_ID || env.GOOGLE_CLIENT_ID || '').trim(); }
function googleOAuthRedirectUri(env) {
  const configured = String(env.GOOGLE_DRIVE_OAUTH_REDIRECT_URI || REDIRECT_URI).trim();
  return ALLOWED_GOOGLE_REDIRECT_URIS.has(configured) ? configured : REDIRECT_URI;
}
function stateGoogleOAuthRedirectUri(payload, env) {
  const pinned = String(payload?.redirectUri || '').trim();
  return ALLOWED_GOOGLE_REDIRECT_URIS.has(pinned) ? pinned : googleOAuthRedirectUri(env);
}
function marketingYouTubeDirectCallbackEnabled(env) { return String(env.MARKETING_YOUTUBE_DIRECT_CALLBACK_ENABLED || '').trim().toLowerCase() === 'true'; }
function marketingYouTubeRedirectUri(env) {
  if (!marketingYouTubeDirectCallbackEnabled(env)) return googleOAuthRedirectUri(env);
  const configured = String(env.MARKETING_YOUTUBE_OAUTH_REDIRECT_URI || MARKETING_YOUTUBE_CALLBACK).trim();
  return ALLOWED_MARKETING_GOOGLE_REDIRECT_URIS.has(configured) ? configured : MARKETING_YOUTUBE_CALLBACK;
}
function marketingYouTubeResultRedirect(marketingState,{ticket='',error=''}={}) {
  const target=new URL(MARKETING_YOUTUBE_CALLBACK);
  target.searchParams.set('state',String(marketingState||''));
  if(ticket) target.searchParams.set('ticket',String(ticket));
  if(error) target.searchParams.set('broker_error',String(error).slice(0,160));
  return new Response(null,{status:303,headers:{location:target.toString(),'cache-control':'no-store','referrer-policy':'no-referrer'}});
}
function ready(env) { return Boolean(googleClientId(env) && env.GOOGLE_DRIVE_CLIENT_SECRET && env.STORAGE_CREDENTIAL_KEY && env.DB); }
function b64url(bytes) {
  let binary=''; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
}
function fromB64url(value) {
  const normal = String(value).replace(/-/g,'+').replace(/_/g,'/');
  const binary = atob(normal + '='.repeat((4-normal.length%4)%4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function sha256(value) { return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(String(value)))); }
async function hmacKey(env) { return crypto.subtle.importKey('raw', await sha256(env.STORAGE_CREDENTIAL_KEY), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']); }
async function signState(env, payload) {
  const body = b64url(encoder.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env), encoder.encode(body)));
  return `${body}.${b64url(sig)}`;
}
async function readState(env, state) {
  const [body, sig] = String(state || '').split('.');
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(env), fromB64url(sig), encoder.encode(body));
  if (!ok) return null;
  try { return JSON.parse(decoder.decode(fromB64url(body))); } catch { return null; }
}
async function aesKey(env) { return crypto.subtle.importKey('raw', await sha256(env.STORAGE_CREDENTIAL_KEY), 'AES-GCM', false, ['encrypt','decrypt']); }
async function encryptCredential(env, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv}, await aesKey(env), encoder.encode(JSON.stringify(value))));
  return { ciphertext:b64url(cipher), iv:b64url(iv) };
}
async function decryptCredential(env, row) {
  const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:fromB64url(row.credential_iv)}, await aesKey(env), fromB64url(row.credential_ciphertext));
  return JSON.parse(decoder.decode(plain));
}
async function nonceHash(value) { return b64url(await sha256(value)); }

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS storage_connections (id TEXT PRIMARY KEY, provider TEXT NOT NULL DEFAULT 'google_drive', role TEXT NOT NULL, account_email TEXT NOT NULL, account_domain TEXT NOT NULL DEFAULT '', display_name TEXT NOT NULL DEFAULT '', drive_id TEXT NOT NULL DEFAULT '', drive_name TEXT NOT NULL DEFAULT '', drive_root_id TEXT NOT NULL DEFAULT '', archive_root_id TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'connected', credential_ciphertext TEXT NOT NULL, credential_iv TEXT NOT NULL, scopes TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_verified_at TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS storage_routes (service_key TEXT PRIMARY KEY, folder_key TEXT NOT NULL, folder_name TEXT NOT NULL, folder_id TEXT NOT NULL DEFAULT '', connection_role TEXT NOT NULL DEFAULT 'primary', updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS storage_oauth_states (nonce_hash TEXT PRIMARY KEY, admin_email TEXT NOT NULL, connection_role TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS storage_google_oauth_tickets (ticket_hash TEXT PRIMARY KEY, credential_ciphertext TEXT NOT NULL, credential_iv TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cheonggye_member_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, member_no INTEGER, admin_email TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`),
  ]);
  const now = new Date().toISOString();
  const seed = db.prepare(`INSERT OR IGNORE INTO storage_routes(service_key,folder_key,folder_name,connection_role,updated_at) VALUES(?,?,?,'primary',?)`);
  await db.batch(ROUTES.map(([key,name]) => seed.bind(key,name,name,now)));
}
async function adminSession(request, env) {
  const url = new URL(request.url); url.pathname='/api/session'; url.search='';
  const response = await handleAdminSessionFastPath(new Request(url, {method:'GET',headers:request.headers}), env);
  if (!response?.ok) return { response };
  const session = await response.clone().json();
  if (!session?.authenticated || !['super_admin','operator'].includes(String(session.role || ''))) return { response:json({error:'Storage 관리자 권한이 필요합니다.',code:'STORAGE_FORBIDDEN'},403,response.headers) };
  return { response, session };
}
function cheonggyeBearerToken(request) {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return '';
  const token = authorization.slice(7);
  return token && token.length <= 8192 ? token : '';
}
async function cheonggyeSupabaseJson(path, token, env, init = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, { ...init, headers:{ apikey:String(env.SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY), authorization:`Bearer ${token}`, 'content-type':'application/json', ...(init.headers || {}) }, cache:'no-store' });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(data?.message || data?.error || `SUPABASE_${response.status}`), { status:response.status });
  return data;
}
async function cheonggyeWorkspaceSession(request, env) {
  const token = cheonggyeBearerToken(request);
  if (!token || token.split('.').length !== 3) return null;
  try {
    const [user, raw] = await Promise.all([cheonggyeSupabaseJson('/auth/v1/user', token, env), cheonggyeSupabaseJson('/rest/v1/rpc/current_site_activity_contexts', token, env, {method:'POST',body:'{}'})]);
    const context = (Array.isArray(raw) ? raw : []).find(item => CHEONGGYE_WORKSPACE_SLUGS.has(String(item?.tenant || '').trim().toLowerCase()));
    const role = String(context?.authorization_role || '').trim().toLowerCase();
    if (!user?.id || !user?.email || !context?.tenant_id) return { response:json({authenticated:false,error:'청계면상인회 운영공간 권한이 필요합니다.',code:'CHEONGGYE_WORKSPACE_REQUIRED'},401) };
    if (!CHEONGGYE_WORKSPACE_ADMIN_ROLES.has(role)) return { response:json({authenticated:false,error:'정회원 명단 관리 권한이 없습니다.',code:'CHEONGGYE_MEMBER_FORBIDDEN'},403) };
    const session={authenticated:true,email:String(user.email).toLowerCase(),role,workspaceId:String(context.tenant_id),workspaceKey:String(context.workspace_key || `tenant:${context.tenant_id}`),authorityScope:'tenant'};
    return { response:json(session,200), session };
  } catch (error) {
    const status=Number(error?.status || 0);
    if (status===401 || status===403) return { response:json({authenticated:false,error:'운영공간 로그인이 만료되었습니다.',code:'CHEONGGYE_WORKSPACE_AUTH_EXPIRED'},401) };
    console.error('Cheonggye workspace session failed',error);
    return { response:json({authenticated:false,error:'운영공간 권한을 확인할 수 없습니다.',code:'CHEONGGYE_WORKSPACE_AUTH_UNAVAILABLE'},503) };
  }
}
async function cheonggyeAdminSessionCacheKey(request) {
  const token = cheonggyeBearerToken(request);
  return token ? `${CHEONGGYE_ADMIN_SESSION_CACHE_PREFIX}${b64url(await sha256(token))}.json` : '';
}
async function readCheonggyeAdminSessionCache(env, key) {
  if (!env.R2_BUCKET || !key) return null;
  try { const object=await env.R2_BUCKET.get(key); return object ? await object.json() : null; }
  catch(error) { console.error('Cheonggye admin session cache read failed',error); return null; }
}
async function writeCheonggyeAdminSessionCache(env, key, session) {
  if (!env.R2_BUCKET || !key || !session?.authenticated || !session?.expiresAt) return;
  const cached={authenticated:true,email:String(session.email||''),role:String(session.role||''),expiresAt:String(session.expiresAt),validatedAt:new Date().toISOString()};
  await env.R2_BUCKET.put(key,JSON.stringify(cached),{httpMetadata:{contentType:'application/json'}});
}
function cheonggyeCachedAdminResult(cached) {
  const session={authenticated:true,email:String(cached.email||''),role:String(cached.role||''),expiresAt:String(cached.expiresAt||'')};
  return { response:json(session,200), session };
}
async function cheonggyeAdminSession(request,env) {
  const bearer=cheonggyeBearerToken(request);
  if(!bearer)return {response:json({authenticated:false},401)};
  if(bearer.split('.').length===3){const workspace=await cheonggyeWorkspaceSession(request,env);if(workspace)return workspace;}
  const key=await cheonggyeAdminSessionCacheKey(request);
  if(!key)return {response:json({authenticated:false},401)};
  const cached=await readCheonggyeAdminSessionCache(env,key);
  const now=Date.now();
  const expiresAt=Date.parse(String(cached?.expiresAt||''));
  const validatedAt=Date.parse(String(cached?.validatedAt||''));
  const valid=Boolean(cached?.authenticated && ['super_admin','operator'].includes(String(cached.role||'')) && Number.isFinite(expiresAt) && expiresAt>now);
  const cacheAge=Number.isFinite(validatedAt) ? now-validatedAt : Number.POSITIVE_INFINITY;
  const fresh=valid && cacheAge<CHEONGGYE_ADMIN_SESSION_FRESH_MS;
  const outageFallbackAllowed=valid && cacheAge<CHEONGGYE_ADMIN_SESSION_STALE_MS;
  if(fresh)return cheonggyeCachedAdminResult(cached);
  try {
    const result=await adminSession(request,env);
    if(result.session){await writeCheonggyeAdminSessionCache(env,key,result.session);return result;}
    if(outageFallbackAllowed && Number(result.response?.status||0)>=500){console.warn('Cheonggye admin session using bounded cached validation during D1 outage');return cheonggyeCachedAdminResult(cached);}
    return result;
  } catch(error) {
    if(outageFallbackAllowed){console.warn('Cheonggye admin session using bounded cached validation after D1 exception',error);return cheonggyeCachedAdminResult(cached);}
    throw error;
  }
}
async function tokenRequest(env, body) {
  const response = await fetch(TOKEN_URL, { method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'}, body:new URLSearchParams(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error_description || `Google OAuth token exchange failed (${response.status})`);
    error.code = data.error === 'invalid_grant' ? GOOGLE_REAUTH_REQUIRED : 'GOOGLE_TOKEN_EXCHANGE_FAILED';
    error.googleError = String(data.error || '');
    error.providerCode = String(data.error || '');
    error.status = response.status;
    error.retryAfter = response.headers.get('retry-after') || '';
    throw error;
  }
  return data;
}
async function supervisedGoogleRefresh(env, refreshToken) {
  let token;
  const recovery = await superviseConnection({
    probe:async () => {
      token = await tokenRequest(env,{client_id:googleClientId(env),client_secret:String(env.GOOGLE_DRIVE_CLIENT_SECRET),refresh_token:String(refreshToken||''),grant_type:'refresh_token'});
      return {ok:true,status:200};
    },
    maxAttempts:3,
    delaysMs:[100,500,1500],
  });
  if (recovery.ok) return token;
  const reauth = ['reauth_required','permission_required'].includes(recovery.state);
  throw Object.assign(new Error(reauth ? GOOGLE_REAUTH_REQUIRED : 'GOOGLE_TOKEN_RECOVERY_FAILED'), {
    code:reauth ? GOOGLE_REAUTH_REQUIRED : 'GOOGLE_TOKEN_RECOVERY_FAILED',
    recoveryState:recovery.state,
  });
}
export async function refreshGoogleAccessToken(env,{refreshToken}={}) {
  if(!googleClientId(env)||!env.GOOGLE_DRIVE_CLIENT_SECRET) throw Object.assign(new Error('GOOGLE_OAUTH_BROKER_NOT_CONFIGURED'),{code:'GOOGLE_OAUTH_BROKER_NOT_CONFIGURED'});
  return supervisedGoogleRefresh(env,refreshToken);
}
async function createMarketingYouTubeTicket(env,{token,targetAccount='',authorizedEmail=''}={}) {
  if(!token?.access_token||!token?.refresh_token) throw Object.assign(new Error('YOUTUBE_REFRESH_TOKEN_MISSING'),{code:'YOUTUBE_REFRESH_TOKEN_MISSING'});
  const ticket=b64url(crypto.getRandomValues(new Uint8Array(32)));
  const encrypted=await encryptCredential(env,{access_token:String(token.access_token),refresh_token:String(token.refresh_token),expires_in:Number(token.expires_in||0),authorized_email:String(authorizedEmail||'').trim().toLowerCase(),target_account:String(targetAccount||'').trim().toLowerCase()});
  const now=new Date(), exp=new Date(now.getTime()+5*60*1000);
  await env.DB.prepare('DELETE FROM storage_google_oauth_tickets WHERE expires_at<=?').bind(now.toISOString()).run();
  await env.DB.prepare('INSERT INTO storage_google_oauth_tickets(ticket_hash,credential_ciphertext,credential_iv,expires_at,created_at) VALUES(?,?,?,?,?)').bind(await nonceHash(ticket),encrypted.ciphertext,encrypted.iv,exp.toISOString(),now.toISOString()).run();
  return ticket;
}
export async function startMarketingYouTubeOAuth(env,{state,accountHint}={}) {
  if(!ready(env)) throw Object.assign(new Error('GOOGLE_OAUTH_BROKER_NOT_CONFIGURED'),{code:'GOOGLE_OAUTH_BROKER_NOT_CONFIGURED'});
  await ensureSchema(env.DB); const marketingState=String(state||'').trim(); if(!marketingState) throw new Error('MARKETING_STATE_REQUIRED');
  const redirectUri=marketingYouTubeRedirectUri(env);
  const signed=await signState(env,{purpose:'marketing_youtube',marketingState,targetAccount:String(accountHint||'').trim().toLowerCase(),redirectUri,exp:Date.now()+10*60*1000});
  const params=new URLSearchParams({client_id:googleClientId(env),redirect_uri:redirectUri,response_type:'code',access_type:'offline',prompt:'consent select_account',include_granted_scopes:'true',scope:YOUTUBE_SCOPES.join(' '),state:signed});
  const hint=String(accountHint||'').trim(); if(hint) params.set('login_hint',hint);
  return {authorizationUrl:`${AUTH_URL}?${params}`,callbackUrl:redirectUri};
}
// Released through the orchestrator-dispatched Storage lane (deploy-storage.yml workflow_dispatch),
// because GITHUB_TOKEN merges do not emit main push events.
export async function finishMarketingYouTubeOAuth(env,{state,code,error}={}) {
  if(!ready(env)) throw Object.assign(new Error('GOOGLE_OAUTH_BROKER_NOT_CONFIGURED'),{code:'GOOGLE_OAUTH_BROKER_NOT_CONFIGURED'});
  await ensureSchema(env.DB);
  const payload=await readState(env,String(state||''));
  if(!payload||payload.purpose!=='marketing_youtube'||Number(payload.exp||0)<Date.now()) throw Object.assign(new Error('GOOGLE_OAUTH_STATE_INVALID'),{code:'GOOGLE_OAUTH_STATE_INVALID'});
  const marketingState=String(payload.marketingState||'').trim();
  if(!marketingState) throw Object.assign(new Error('MARKETING_STATE_REQUIRED'),{code:'MARKETING_STATE_REQUIRED'});
  const oauthError=String(error||'').trim();
  if(oauthError) return {marketingState,error:oauthError};
  const authCode=String(code||'').trim();
  if(!authCode) throw Object.assign(new Error('AUTHORIZATION_CODE_MISSING'),{code:'AUTHORIZATION_CODE_MISSING'});
  const redirectUri=String(payload.redirectUri||'').trim();
  if(!ALLOWED_MARKETING_GOOGLE_REDIRECT_URIS.has(redirectUri)) throw Object.assign(new Error('MARKETING_YOUTUBE_REDIRECT_URI_INVALID'),{code:'MARKETING_YOUTUBE_REDIRECT_URI_INVALID'});
  try {
    const token=await tokenRequest(env,{client_id:googleClientId(env),client_secret:String(env.GOOGLE_DRIVE_CLIENT_SECRET),code:authCode,grant_type:'authorization_code',redirect_uri:redirectUri});
    const targetAccount=String(payload.targetAccount||'').trim().toLowerCase();
    const profileResponse=await fetch(GOOGLE_USERINFO,{headers:{authorization:`Bearer ${token.access_token}`}});
    const profile=await profileResponse.json().catch(()=>({}));
    const authorizedEmail=profileResponse.ok?String(profile.email||'').trim().toLowerCase():'';
    if(targetAccount&&authorizedEmail!==targetAccount) throw Object.assign(new Error('YOUTUBE_TARGET_ACCOUNT_MISMATCH'),{code:'YOUTUBE_TARGET_ACCOUNT_MISMATCH',targetAccount,authorizedEmail});
    let ticket;
    try { ticket=await createMarketingYouTubeTicket(env,{token,targetAccount,authorizedEmail}); }
    catch (storeError) { console.warn('Marketing YouTube ticket store failed:',String(storeError?.code||storeError?.name||'error')); throw Object.assign(new Error('GOOGLE_OAUTH_TICKET_STORE_FAILED'),{code:'GOOGLE_OAUTH_TICKET_STORE_FAILED'}); }
    return {marketingState,ticket,targetAccount,authorizedEmail};
  } catch (error) {
    // OAuth state validation above remains fail-closed; never forward raw Google provider details.
    console.warn('Marketing YouTube OAuth finish failed:',marketingYouTubeOAuthErrorCode(error));
    return {marketingState,error:marketingYouTubeOAuthErrorCode(error)};
  }
}
export async function consumeMarketingYouTubeTicket(env,{ticket}={}) {
  await ensureSchema(env.DB); const raw=String(ticket||'').trim(); if(!raw) throw new Error('GOOGLE_OAUTH_TICKET_REQUIRED');
  const hash=await nonceHash(raw); const row=await env.DB.prepare('SELECT * FROM storage_google_oauth_tickets WHERE ticket_hash=? AND expires_at>?').bind(hash,new Date().toISOString()).first();
  if(!row) throw new Error('GOOGLE_OAUTH_TICKET_INVALID'); await env.DB.prepare('DELETE FROM storage_google_oauth_tickets WHERE ticket_hash=?').bind(hash).run();
  return decryptCredential(env,row);
}
async function accessToken(env, row) {
  const credential = await decryptCredential(env, row);
  if (!credential.refreshToken) {
    const error = new Error('Google refresh token missing'); error.code = GOOGLE_REAUTH_REQUIRED; throw error;
  }
  const token = await supervisedGoogleRefresh(env, credential.refreshToken);
  return token.access_token;
}
function needsGoogleReauth(error) { return String(error?.code || '') === GOOGLE_REAUTH_REQUIRED; }
function googleReauthResponse(error, role = 'primary', sourceHeaders = new Headers()) {
  if (!needsGoogleReauth(error)) return null;
  return json({error:'Google 연결을 자동으로 다시 확인합니다.',code:GOOGLE_REAUTH_REQUIRED,reconnectRole:role},401,sourceHeaders);
}
async function driveFetch(access, path, init = {}) {
  const headers = new Headers(init.headers || {}); headers.set('authorization', `Bearer ${access}`);
  if (init.body && !headers.has('content-type')) headers.set('content-type','application/json');
  const response = await fetch(`${DRIVE_API}${path}`, {...init,headers});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `Google Drive API failed (${response.status})`);
    error.status = response.status;
    // Safe, value-free reason (e.g. accessNotConfigured, SERVICE_DISABLED) so the
    // callback page can say why without exposing tokens or account data.
    error.googleError = String(data?.error?.errors?.[0]?.reason || data?.error?.details?.[0]?.reason || data?.error?.status || '');
    error.code = response.status === 401 ? GOOGLE_REAUTH_REQUIRED : `GOOGLE_DRIVE_API_${response.status}`;
    throw error;
  }
  return data;
}
async function about(access) { return driveFetch(access, '/about?fields=user(displayName,emailAddress,permissionId),storageQuota'); }
async function sheetsFetch(access, path, init = {}) {
  const headers = new Headers(init.headers || {}); headers.set('authorization', `Bearer ${access}`);
  if (init.body && !headers.has('content-type')) headers.set('content-type','application/json');
  const response = await fetch(`${SHEETS_API}${path}`, {...init,headers});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `Google Sheets API failed (${response.status})`;
    const error = new Error(message); error.status=response.status;
    if (response.status === 401 || (response.status === 403 && /insufficient.*scope/i.test(message))) error.code = GOOGLE_REAUTH_REQUIRED;
    throw error;
  }
  return data;
}
function sheetRange(range) { return encodeURIComponent(`'${CHEONGGYE_SHEET_NAME}'!${range}`); }
async function readCheonggyeConnectionCache(env) {
  if (!env.R2_BUCKET) return null;
  try { const object = await env.R2_BUCKET.get(CHEONGGYE_CONNECTION_CACHE_KEY); return object ? await object.json() : null; }
  catch (error) { console.error('Cheonggye connection cache read failed', error); return null; }
}
async function writeCheonggyeConnectionCache(env, row) {
  if (!env.R2_BUCKET || !row?.credential_ciphertext || !row?.credential_iv) return;
  const payload = { id:row.id || '', role:'primary', status:row.status || 'ready', credential_ciphertext:row.credential_ciphertext, credential_iv:row.credential_iv, cachedAt:new Date().toISOString() };
  await env.R2_BUCKET.put(CHEONGGYE_CONNECTION_CACHE_KEY, JSON.stringify(payload), { httpMetadata:{ contentType:'application/json' } });
}
async function primaryStorageConnection(env) {
  const cached = await readCheonggyeConnectionCache(env);
  if (cached?.credential_ciphertext && cached?.credential_iv) return cached;
  if (!env.DB) return null;
  const row = await env.DB.prepare(`SELECT * FROM storage_connections WHERE role='primary' AND status IN ('ready','connected') ORDER BY updated_at DESC LIMIT 1`).first();
  if (row) await writeCheonggyeConnectionCache(env,row).catch(error => console.error('Cheonggye connection cache warm failed',error));
  return row;
}
async function cheonggyeAccess(env) {
  const row = await primaryStorageConnection(env);
  if (!row) throw new Error('CGMA_PRIMARY_GOOGLE_DRIVE_NOT_READY');
  try { return { row, access: await accessToken(env,row) }; }
  catch (error) {
    // R2 캐시가 다시 승인하기 전의(이미 폐기된) 열쇠를 들고 있으면 매번 '연결 끊김'이 된다.
    // DB의 최신 기본 연결이 다른 열쇠면 그것으로 다시 시도하고, 성공하면 캐시를 고친다(자가 복구).
    if (!needsGoogleReauth(error) || !env.DB) throw error;
    const fresh = await env.DB.prepare(`SELECT * FROM storage_connections WHERE role='primary' AND status IN ('ready','connected') ORDER BY updated_at DESC LIMIT 1`).first();
    if (!fresh?.credential_ciphertext || fresh.credential_ciphertext === row.credential_ciphertext) throw error;
    const access = await accessToken(env,fresh);
    await writeCheonggyeConnectionCache(env,fresh).catch(cacheError => console.error('Cheonggye connection cache heal failed',cacheError));
    return { row:fresh, access };
  }
}
// Disabled until the official CGMA release verifies reviewer authority,
// the D1 migration, identity link approval and the assembly RSVP server boundary.
async function createCheonggyeRosterSelfService(request, env) {
  const token=cheonggyeBearerToken(request);
  if(!token || token.split('.').length!==3) return createRosterSelfService({identity:async()=>null});
  const proofSecret=String(env.STORAGE_CREDENTIAL_KEY||'');
  if(proofSecret.length<32||!env.DB) throw new Error('roster_self_unavailable');
  const proof=await createRosterProof(await sha256(proofSecret));
  let cachedIdentity;
  const identity=async()=>{
    if(cachedIdentity!==undefined)return cachedIdentity;
    try{
      const user=await cheonggyeSupabaseJson('/auth/v1/user',token,env);
      const record=await cheonggyeSupabaseJson('/rest/v1/rpc/current_ekodi_identity',token,env,{method:'POST',body:'{}'});
      cachedIdentity=record?.auth_user_id===user?.id&&record?.authenticated===true&&record?.canonical===true?record:null;
      return cachedIdentity;
    }catch(error){if(error?.status===401||error?.status===403){cachedIdentity=null;return null;}throw error;}
  };
  return createRosterSelfService({
    identity,
    joinStatus:()=>cheonggyeSupabaseJson('/rest/v1/rpc/cgma_member_join_status',token,env,{method:'POST',body:'{}'}),
    joinGrade:async subject=>gradeForDues(await cheonggyeAnnualDues(env),subject),
    membershipGrade:async(who,record,row)=>{
      if(record.auth_user_id!==who.auth_user_id)return 'review_required';
      const status=await cheonggyeSupabaseJson('/rest/v1/rpc/cgma_member_join_status',token,env,{method:'POST',body:'{}'});
      if(status?.state==='blocked'||status?.state==='unverified')return 'review_required';
      if(!['approved','unlinked'].includes(status?.state))throw Error('join_status_unavailable');
      return gradeForDues(await cheonggyeAnnualDues(env),status.state==='approved'?status.feeSubject:row);
    },
    store:createRosterLinkStore(env.DB),
    normalize:normalizeRosterInput,
    proof,
    rows:async()=>{
      const {access}=await cheonggyeAccess(env);
      const data=await sheetsFetch(access,`/${CHEONGGYE_SPREADSHEET_ID}/values/${sheetRange('A:I')}?majorDimension=ROWS`);
      return parseActiveRoster(data.values);
    },
    storeAllowed:async(id,row)=>{
      if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return false;
      const params=new URLSearchParams({select:'id,tenant_id,name,is_published',is_published:'eq.true',id:'eq.'+id,tenant_id:'eq.c1b26bcc-05f8-4392-b665-ec5c44008e91',limit:'2'});
      const stores=await cheonggyeSupabaseJson('/rest/v1/stores?'+params,token,env);
      return Array.isArray(stores)&&stores.length===1&&stores[0].id===id&&stores[0].is_published===true&&stores[0].tenant_id==='c1b26bcc-05f8-4392-b665-ec5c44008e91'&&normalizeText(stores[0].name)===row.store;
    },
    resolveStore:async(row)=>{
      const params=new URLSearchParams({select:'id,name',tenant_id:'eq.c1b26bcc-05f8-4392-b665-ec5c44008e91',is_published:'eq.true',limit:'1000'});
      const stores=await cheonggyeSupabaseJson('/rest/v1/stores?'+params,token,env);
      if(!Array.isArray(stores)||stores.length>=1000)return null;
      const matches=stores.filter(x=>normalizeText(x.name)===row.store);
      return matches.length===1?matches[0].id:null;
    },
    // No legacy admin, global admin or canonical-person fallback. Specific current-office
    // login binding must be independently approved and active in the authoritative DB.
    authorizeReviewer:async()=>env.CGMA_ROSTER_REVIEW_ENABLED==='true'&&await cheonggyeSupabaseJson('/rest/v1/rpc/cgma_roster_review_authority',token,env,{method:'POST',body:'{}'})===true,
    targetActive:async(user,person)=>await cheonggyeSupabaseJson('/rest/v1/rpc/cgma_roster_review_target',token,env,{method:'POST',body:JSON.stringify({p_user:user,p_person:person})})===true
  });
}

// 청계면상인회 정회원 명단: 원본은 총무가 관리하는 연도 탭(예: '26년', 회비납부순 · 연번/일자/상호/이름/금액/비고, 5~124행).
// 관리자 화면은 이 원본 탭을 직접 읽고 쓴다. '웹관리' 탭은 업종을 더한 동기 사본(연번·가입일·업종·상호·성명·비고)으로,
// 원본이 바뀌면 다음 조회 때 자동으로 맞춘다. 연번(A열)과 소계 수식(4행)은 건드리지 않는다.
const CHEONGGYE_ORIGINAL_FIRST_ROW = 5;
const CHEONGGYE_ORIGINAL_LAST_ROW = 124;
const cheonggyeA1 = (tab, range) => `'${String(tab).replaceAll("'","''")}'!${range}`;
const cheonggyeKey = (store, name) => `${String(store||'').replace(/\s+/g,'').toLowerCase()}|${String(name||'').replace(/\s+/g,'').toLowerCase()}`;
const cheonggyeDate = value => String(value||'').replace(/\s+/g,'').replace(/\.$/,'');
const cheonggyeAmount = value => { const digits=String(value??'').replace(/[^\d]/g,''); return digits ? Number(digits) : ''; };
async function cheonggyeOriginalTab(access) {
  const meta = await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}?fields=sheets(properties(sheetId,title))`);
  const years = (meta.sheets||[]).map(item => item.properties||{}).map(p => ({ ...p, year:Number((/^(\d{2})년$/.exec(String(p.title||'').trim())||[])[1]||0) })).filter(p => p.year);
  if (!years.length) throw new Error('CGMA_ORIGINAL_TAB_NOT_FOUND');
  years.sort((x,y) => y.year - x.year);
  return { title:years[0].title, sheetId:years[0].sheetId, previous:years.slice(1,4).map(p => ({ title:p.title, sheetId:p.sheetId, year:2000+p.year })) };
}
// 지난 연도 탭(예: '25년')은 관리자 화면에서 연도별로 '보기만' 한다(2026-12-07 회장 요청: 25년도 가입자 정리).
// 수정·삭제는 원본 시트에서만. 그 탭의 금액은 만원 단위('5' = 50,000원)로 적혀 있어 원 단위로 맞추고,
// 연번이 숫자인 줄만 회원으로 읽는다(제목·머리글·'소계' 줄 제외). 업종은 올해 웹관리 사본에서 같은 상호·성명으로 찾는다.
export function cheonggyeArchiveMembers(values, tab, categoryByKey = new Map()) {
  return (Array.isArray(values) ? values : []).map(row => Array.isArray(row) ? row : []).filter(row => /^\d+$/.test(String(row[0]||'').trim()) && (String(row[2]||'').trim() || String(row[3]||'').trim()))
    .map(row => { const raw = cheonggyeAmount(row[4]); const store = String(row[2]||'').trim(), name = String(row[3]||'').trim();
      return { no:Number(String(row[0]).trim()), joinedAt:cheonggyeDate(row[1]), category:categoryByKey.get(cheonggyeKey(store,name)) || '', store, name, amount: raw === '' ? '' : (raw < 1000 ? raw * 10000 : raw), note:String(row[5]||'').trim(), sheet:tab.title, archiveYear:tab.year, readonly:true }; });
}
async function cheonggyeArchive(snapshot) {
  const tabs = snapshot.original.previous || [];
  if (!tabs.length) return [];
  const data = await sheetsFetch(snapshot.access, `/${CHEONGGYE_SPREADSHEET_ID}/values:batchGet?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE&${tabs.map(t => 'ranges='+encodeURIComponent(cheonggyeA1(t.title,'A3:F300'))).join('&')}`);
  const categories = new Map(snapshot.mirror.map(row => [cheonggyeKey(row.store,row.name), row.category]).filter(([,c]) => c));
  return tabs.map((tab,i) => ({ year:tab.year, sheet:tab.title, members:cheonggyeArchiveMembers(data.valueRanges?.[i]?.values, tab, categories) }));
}
async function cheonggyeSnapshot(env, injectedAccess = null) {
  const access = injectedAccess || (await cheonggyeAccess(env)).access;
  const original = await cheonggyeOriginalTab(access);
  const ranges = [cheonggyeA1(original.title, `A${CHEONGGYE_ORIGINAL_FIRST_ROW}:F${CHEONGGYE_ORIGINAL_LAST_ROW}`), cheonggyeA1(CHEONGGYE_SHEET_NAME, 'A2:I')];
  const data = await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}/values:batchGet?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE&${ranges.map(r => 'ranges='+encodeURIComponent(r)).join('&')}`);
  const [orig=[], web=[]] = (data.valueRanges||[]).map(v => Array.isArray(v.values) ? v.values : []);
  const mirror = web.map(row => ({ no:Number(row[0]||0), joinedAt:String(row[1]||''), category:String(row[2]||''), store:String(row[3]||''), name:String(row[4]||''), note:String(row[5]||''), year:cheonggyeYear(row[6]), status:String(row[6]||''), phone:String(row[7]||''), memo:String(row[8]||'') }))
    .filter(row => row.no || row.store || row.name);
  const byKey = new Map(mirror.map(row => [cheonggyeKey(row.store,row.name), row]));
  const size = CHEONGGYE_ORIGINAL_LAST_ROW - CHEONGGYE_ORIGINAL_FIRST_ROW + 1;
  const slots = Array.from({ length:size }, (_,i) => { const row = orig[i] || [];
    return { sheetRow:CHEONGGYE_ORIGINAL_FIRST_ROW+i, no:Number(String(row[0]||'').replace(/[^\d]/g,''))||i+1, joinedAt:cheonggyeDate(row[1]), store:String(row[2]||'').trim(), name:String(row[3]||'').trim(), amount:cheonggyeAmount(row[4]), note:String(row[5]||'').trim() }; });
  const members = slots.filter(slot => slot.store || slot.name).map(slot => ({ ...slot, category:byKey.get(cheonggyeKey(slot.store,slot.name))?.category || '', year:byKey.get(cheonggyeKey(slot.store,slot.name))?.year || '', phone:byKey.get(cheonggyeKey(slot.store,slot.name))?.phone || '' }));
  return { access, original, slots, members, mirror };
}
// 가입연도(2026-12-09 회장 요청): 납부일자로 자동 계산하되(12월 납부=다음 연도), 관리자가 직접 고친 값은 '웹관리' 탭 G열에 둔다.
export function cheonggyeYear(value) { const m = /^\s*(\d{4})\s*년?\s*$/.exec(String(value ?? '')); return m && Number(m[1]) >= 2000 && Number(m[1]) <= 2100 ? m[1] : ''; }
// '웹관리' 탭 G~I열(상태·연락처·확인메모)은 사람이 직접 적은 값이다(2026-12-09 확인: G '상태'=active, H '연락처', I '확인메모').
// 원본 순서가 바뀌어 사본을 다시 쓸 때도 이 값들이 다른 회원 줄로 밀리지 않도록 상호·성명으로 찾아 함께 옮긴다.
// G열은 가입연도를 직접 고친 경우에만 연도를 쓰고, 그 밖에는 원래 적힌 상태 값을 그대로 둔다.
// 상호·성명을 고친 회원은 키가 바뀌므로, 새 명단에 더는 없는 옛 줄만 같은 연번으로 이어 준다.
const cheonggyeKeep = (mirror = [], members = []) => { const map = new Map(mirror.map(row => [cheonggyeKey(row.store,row.name), row]));
  const live = new Set(members.map(m => cheonggyeKey(m.store,m.name)));
  const orphan = new Map(mirror.filter(row => !live.has(cheonggyeKey(row.store,row.name)) && row.no).map(row => [row.no, row]));
  return m => map.get(cheonggyeKey(m.store,m.name)) || orphan.get(m.no) || {}; };
function cheonggyeMirrorRows(members, mirror = []) { const keep = cheonggyeKeep(mirror, members);
  return members.map(m => { const old = keep(m); const status = cheonggyeYear(old.status) ? '' : (old.status||'');
    return [m.no, m.joinedAt, m.category||'', m.store, m.name, m.note||'', m.year||status, m.phoneEdit !== undefined ? m.phoneEdit : (old.phone||''), old.memo||'']; }); }
function cheonggyeMirrorStale(snapshot) {
  const want = JSON.stringify(cheonggyeMirrorRows(snapshot.members, snapshot.mirror).map(r => r.map(String)));
  const have = JSON.stringify(snapshot.mirror.map(m => [m.no, m.joinedAt, m.category, m.store, m.name, m.note, m.status||'', m.phone||'', m.memo||''].map(String)));
  return want !== have;
}
async function cheonggyeWrite(snapshot, originalData = [], members = snapshot.members) {
  const rows = cheonggyeMirrorRows(members, snapshot.mirror);
  const pad = Math.max(0, snapshot.mirror.length - rows.length);
  const data = [...originalData, { range:cheonggyeA1(CHEONGGYE_SHEET_NAME, `A2:I${1+rows.length+pad}`), majorDimension:'ROWS', values:[...rows, ...Array.from({length:pad}, () => ['','','','','','','','',''])] }]
    .filter(item => item.values.length);
  if (!data.length) return;
  // RAW: 가입일 '25.12.26' 같은 문자열을 날짜로 바꾸지 않고, 금액은 숫자로 넣어 원본 소계(sum) 수식이 그대로 계산된다.
  await sheetsFetch(snapshot.access, `/${CHEONGGYE_SPREADSHEET_ID}/values:batchUpdate`, { method:'POST', body:JSON.stringify({ valueInputOption:'RAW', data }) });
}
const cheonggyeOriginalRow = m => [m.joinedAt, m.store, m.name, m.amount === '' || m.amount == null ? '' : Number(m.amount), m.note||''];
function parseCheonggye(values) {
  return values.slice(1).map((row,index) => ({ sheetRow:index+2, no:Number(row[0]||0), joinedAt:String(row[1]||''), category:String(row[2]||''), store:String(row[3]||''), name:String(row[4]||''), note:String(row[5]||'') }))
    .filter(row => row.no || row.joinedAt || row.category || row.store || row.name || row.note);
}
function normalizeMember(body = {}) {
  // 연락처는 원본 장부에 없고 '웹관리' H열에만 있다. 보낸 경우에만 고친다(phoneEdit), 안 보내면 기존 값 유지.
  const phone = Object.prototype.hasOwnProperty.call(body, 'phone') ? { phoneEdit:String(body.phone ?? '').replace(/[<>]/g,'').trim().slice(0,30) } : {};
  return { joinedAt:cheonggyeDate(body.joinedAt), category:String(body.category||'').trim(), store:String(body.store||'').trim(), name:String(body.name||'').trim(), amount:cheonggyeAmount(body.amount), note:String(body.note||'').trim(), year:cheonggyeYear(body.year), ...phone };
}
// 2026-12-11 회장 요청: 상인회 가입신청자·대상자 전체명단(2023~24 설문 응답 + 가입대상 목록)을 정리한 '상가명부' 탭.
// 같은 스프레드시트(정회원 명단)에 두고 관리자 메뉴 「상가 전체명부」에서 읽고 고친다. 보증금·월세·건의사항(비밀보장)은 옮기지 않았다.
// 열: A 번호 · B 구분 · C 상호 · D 대표자 · E 연락처 · F 주소 · G 사업자번호 · H 업종 · I 위치 · J 정회원번호 · K 최초접수 · L 메모
const CHEONGGYE_STORES_SHEET = '상가명부';
const CHEONGGYE_STORES_LAST_ROW = 1000;
export const CHEONGGYE_STORE_STATUSES = Object.freeze(['정회원','미가입(설문응답)','가입대상','가입거절','빈점포','폐업']);
const CHEONGGYE_STORE_FIELDS = Object.freeze(['status','store','rep','phone','address','bizNo','category','area','memberNo','firstAt','memo']);
const storeText = (value, max) => String(value ?? '').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,max);
export function normalizeStoreRecord(body = {}) {
  const r = { status:storeText(body.status,20), store:storeText(body.store,60), rep:storeText(body.rep,40), phone:storeText(body.phone,40), address:storeText(body.address,100),
    bizNo:storeText(body.bizNo,20), category:storeText(body.category,30), area:storeText(body.area,30), memberNo:String(body.memberNo ?? '').replace(/[^\d]/g,'').slice(0,4), firstAt:storeText(body.firstAt,20), memo:storeText(body.memo,300) };
  if (!CHEONGGYE_STORE_STATUSES.includes(r.status) || !r.store) return null;
  return r;
}
const storeRow = r => CHEONGGYE_STORE_FIELDS.map(key => r[key] ?? '');
export async function cheonggyeStoreList(access) {
  const data = await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}/values/${encodeURIComponent(cheonggyeA1(CHEONGGYE_STORES_SHEET, `A2:L${CHEONGGYE_STORES_LAST_ROW}`))}?valueRenderOption=FORMATTED_VALUE`);
  return (data.values||[]).map((v,i) => ({ row:i+2, no:Number(v[0]||0)||null, ...Object.fromEntries(CHEONGGYE_STORE_FIELDS.map((key,k) => [key, String(v[k+1]??'')])) })).filter(r => r.store);
}
export async function cheonggyeStoreUpdate(access, row, record) {
  const rows = await cheonggyeStoreList(access);
  if (!rows.some(r => r.row === row)) return false;
  await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}/values:batchUpdate`, { method:'POST', body:JSON.stringify({ valueInputOption:'RAW', data:[{ range:cheonggyeA1(CHEONGGYE_STORES_SHEET, `B${row}:L${row}`), majorDimension:'ROWS', values:[storeRow(record)] }] }) });
  return true;
}
export async function cheonggyeStoreAppend(access, record) {
  const rows = await cheonggyeStoreList(access);
  const row = Math.max(1, ...rows.map(r => r.row)) + 1;
  if (row > CHEONGGYE_STORES_LAST_ROW) throw new Error('CHEONGGYE_STORES_FULL');
  const no = Math.max(0, ...rows.map(r => r.no || 0)) + 1;
  await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}/values:batchUpdate`, { method:'POST', body:JSON.stringify({ valueInputOption:'RAW', data:[{ range:cheonggyeA1(CHEONGGYE_STORES_SHEET, `A${row}:L${row}`), majorDimension:'ROWS', values:[[String(no), ...storeRow(record)]] }] }) });
  return { row, no };
}
async function cheonggyeAudit(env, session, action, memberNo, detail = '') {
  const createdAt = new Date().toISOString();
  const event = { scope:CHEONGGYE_SCOPE, action, memberNo:memberNo||null, adminEmail:String(session?.email||''), detail:String(detail).slice(0,500), createdAt };
  if (env.R2_BUCKET) {
    const day = createdAt.slice(0,10).replaceAll('-','/');
    const key = `audit/cheonggye-members/${day}/${createdAt.replaceAll(':','-')}-${crypto.randomUUID()}.json`;
    try { await env.R2_BUCKET.put(key, JSON.stringify(event), { httpMetadata:{ contentType:'application/json' } }); } catch(error) { console.error('Cheonggye R2 audit failed',error); }
  }
  if (env.DB) {
    try { await env.DB.prepare(`INSERT INTO cheonggye_member_audit(action,member_no,admin_email,detail,created_at) VALUES(?,?,?,?,?)`).bind(action,memberNo||null,event.adminEmail,event.detail,createdAt).run(); }
    catch(error) { console.error('Cheonggye D1 audit unavailable; R2 audit retained',error); }
  }
}
async function cheonggyeAnnualDues(env) {
  const year=annualDuesYear(),{access}=await cheonggyeAccess(env);
  const range=encodeURIComponent(`'${String(year).slice(-2)}년'!A:F`);
  const data=await sheetsFetch(access,`/${CHEONGGYE_SPREADSHEET_ID}/values/${range}?majorDimension=ROWS`);
  return parseAnnualDues(data.values,year);
}
async function cheonggyeList(env, access = null) {
  const snapshot = await cheonggyeSnapshot(env, access);
  if (cheonggyeMirrorStale(snapshot)) await cheonggyeWrite(snapshot).catch(error => console.error('Cheonggye mirror sync failed', error));
  return snapshot.members.map(({ sheetRow, ...member }) => ({ ...member, sheet:snapshot.original.title }));
}
async function cheonggyeListWithArchive(env) {
  const snapshot = await cheonggyeSnapshot(env);
  if (cheonggyeMirrorStale(snapshot)) await cheonggyeWrite(snapshot).catch(error => console.error('Cheonggye mirror sync failed', error));
  let dues=null;try{dues=await cheonggyeAnnualDues(env)}catch{}
  const members = snapshot.members.map(({ sheetRow, ...member }) => {
    const matches=snapshot.mirror.filter(r=>normalizeText(r.store)===normalizeText(member.store)&&normalizeText(r.name)===normalizeText(member.name));
    return {...member,sheet:snapshot.original.title,membership:rosterDuesGrade(dues,{...member,status:matches.length===1?matches[0].status:''})};
  });
  // 지난 연도 탭을 못 읽어도 올해 명단은 그대로 보여 준다.
  const archive = await cheonggyeArchive(snapshot).catch(error => { console.error('Cheonggye archive read failed', error); return []; });
  return { members, archive, duesYear:annualDuesYear(),duesVerified:Boolean(dues) };
}
async function cheonggyeAppend(env, member, access = null) {
  const snapshot = await cheonggyeSnapshot(env, access);
  const lastFilled = snapshot.slots.reduce((last, slot, i) => (slot.store || slot.name) ? i : last, -1);
  const slot = snapshot.slots[lastFilled + 1];
  if (!slot) throw new Error('CGMA_ORIGINAL_FULL');
  const created = { ...member, no:slot.no, sheetRow:slot.sheetRow };
  await cheonggyeWrite(snapshot, [{ range:cheonggyeA1(snapshot.original.title, `B${slot.sheetRow}:F${slot.sheetRow}`), majorDimension:'ROWS', values:[cheonggyeOriginalRow(created)] }], [...snapshot.members, created]);
  return slot.no;
}
async function cheonggyeUpdate(env, no, member, access = null) {
  const snapshot = await cheonggyeSnapshot(env, access);
  const target = snapshot.members.find(row => Number(row.no) === Number(no));
  if (!target) return false;
  const next = { ...target, ...member };
  await cheonggyeWrite(snapshot, [{ range:cheonggyeA1(snapshot.original.title, `B${target.sheetRow}:F${target.sheetRow}`), majorDimension:'ROWS', values:[cheonggyeOriginalRow(next)] }],
    snapshot.members.map(row => row === target ? next : row));
  return true;
}
async function cheonggyeDelete(env, no, access = null) {
  // 원본의 연번은 고정이므로 지운 줄 아래의 회원을 한 칸씩 올리고 마지막 줄을 비운다(행 삭제로 소계 수식 범위가 줄지 않게).
  const snapshot = await cheonggyeSnapshot(env, access);
  const index = snapshot.slots.findIndex(slot => (slot.store || slot.name) && Number(slot.no) === Number(no));
  if (index < 0) return false;
  const lastFilled = snapshot.slots.reduce((last, slot, i) => (slot.store || slot.name) ? i : last, -1);
  const moved = snapshot.slots.slice(index + 1, lastFilled + 1);
  const values = [...moved.map(cheonggyeOriginalRow), ['','','','','']];
  const first = snapshot.slots[index].sheetRow;
  const remaining = []; let k = 0;
  for (const slot of snapshot.slots.slice(0, lastFilled + 1)) { if (slot === snapshot.slots[index]) continue; const base = snapshot.slots[k++];
    const m = snapshot.members.find(row => row.sheetRow === slot.sheetRow); if (m) remaining.push({ ...m, no:base.no, sheetRow:base.sheetRow }); }
  await cheonggyeWrite(snapshot, [{ range:cheonggyeA1(snapshot.original.title, `B${first}:F${first + values.length - 1}`), majorDimension:'ROWS', values }], remaining);
  return true;
}
async function connectionRows(env) {
  const rows = await env.DB.prepare(`SELECT id,provider,role,account_email,account_domain,display_name,drive_id,drive_name,drive_root_id,archive_root_id,status,scopes,created_by,created_at,updated_at,last_verified_at FROM storage_connections WHERE status != 'disabled' ORDER BY CASE role WHEN 'primary' THEN 0 ELSE 1 END, created_at`).all();
  return rows.results || [];
}
async function rowById(env, id) { return env.DB.prepare('SELECT * FROM storage_connections WHERE id=? AND status != ?').bind(id,'disabled').first(); }

// 공유드라이브 최상위(=드라이브 ID) 메타데이터와 이 계정의 역할로 drives.list와 같은 모양을 만든다.
// 관리자(organizer)만 canManageMembers, 쓰기 가능 역할만 canAddChildren(그룹으로 받은 권한은 인정하지 않아 더 엄격).
async function sharedDriveByMetadata(access, driveId, email) {
  const id = encodeURIComponent(driveId);
  const [file, perms] = await Promise.all([
    driveFetch(access, `/files/${id}?supportsAllDrives=true&fields=id,name,driveId,createdTime`),
    driveFetch(access, `/files/${id}/permissions?supportsAllDrives=true&fields=permissions(emailAddress,role,type)`),
  ]);
  if (!file?.id || file.id !== driveId) return null;
  const mine = (perms.permissions || []).find(p => p.type === 'user' && String(p.emailAddress || '').toLowerCase() === String(email || '').toLowerCase());
  const role = String(mine?.role || '');
  return { id:file.id, name:file.name, createdTime:file.createdTime, hidden:false,
    capabilities:{ canManageMembers:role === 'organizer', canAddChildren:['organizer','fileOrganizer','writer'].includes(role) } };
}
async function listDrives(env, row) {
  const access = await accessToken(env,row);
  const preferredId = primarySharedDriveId(env);
  const profile = await about(access);
  let shared;
  try { shared = await driveFetch(access, '/drives?pageSize=100&fields=drives(id,name,createdTime,hidden,capabilities(canAddChildren,canManageMembers))'); }
  catch (error) {
    // drives.list는 drive·drive.readonly 범위가 있어야 한다. 에코디는 drive.file·drive.metadata.readonly만
    // 요청하므로 403 insufficientPermissions가 난다. 지정된 공식 공유드라이브 하나만 메타데이터 범위로 확인한다.
    if (error?.status !== 403 || !preferredId) throw error;
    shared = { drives:[await sharedDriveByMetadata(access, preferredId, profile.user?.emailAddress)].filter(Boolean) };
  }
  const root = await driveFetch(access, '/files/root?fields=id,name&supportsAllDrives=true');
  const sharedDrives = (shared.drives || [])
    .filter(d => !d.hidden)
    .map(d => ({...d,rootId:d.id,type:'shared-drive',preferred:Boolean(preferredId && d.id === preferredId)}))
    .sort((a,b) => Number(b.preferred) - Number(a.preferred) || String(a.name).localeCompare(String(b.name),'ko'));
  return {
    account:profile.user,
    drives:[{id:'my-drive',name:'내 드라이브',rootId:root.id,type:'my-drive',preferred:false}, ...sharedDrives]
  };
}
async function createFolder(access, name, parentId) {
  return driveFetch(access, '/files?supportsAllDrives=true&fields=id,name,parents', {
    method:'POST', body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder',parents:[parentId]})
  });
}
function driveQueryValue(value) { return String(value).replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }
async function findFolder(access, name, parentId) {
  const q = `'${driveQueryValue(parentId)}' in parents and name = '${driveQueryValue(name)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const params = new URLSearchParams({
    q, spaces:'drive', pageSize:'10',
    supportsAllDrives:'true', includeItemsFromAllDrives:'true',
    fields:'files(id,name,parents)',
  });
  const result = await driveFetch(access, `/files?${params}`);
  return (result.files || [])[0] || null;
}
function isCanonicalSharedDrive(env, row) {
  const configuredId = primarySharedDriveId(env);
  return row.role === 'primary' && row.drive_id && row.drive_id !== 'my-drive' && (
    (configuredId && row.drive_id === configuredId) ||
    (!configuredId && String(row.drive_name || '').trim().toLowerCase() === primarySharedDriveName(env).toLowerCase())
  );
}
async function bootstrap(env, row) {
  if (!row.drive_root_id) throw new Error('저장할 Google Drive를 먼저 선택해 주세요.');
  const access = await accessToken(env,row);
  let archiveRoot = row.archive_root_id;
  if (!archiveRoot) {
    if (isCanonicalSharedDrive(env,row)) {
      archiveRoot = row.drive_root_id;
    } else {
      const existingArchive = await findFolder(access,'EKODI',row.drive_root_id);
      archiveRoot = existingArchive?.id || (await createFolder(access,'EKODI',row.drive_root_id)).id;
    }
    await env.DB.prepare('UPDATE storage_connections SET archive_root_id=?, updated_at=? WHERE id=?').bind(archiveRoot,new Date().toISOString(),row.id).run();
  }
  const routeRows = await env.DB.prepare(`SELECT service_key,folder_name,folder_id FROM storage_routes WHERE connection_role='primary' ORDER BY folder_name`).all();
  const created=[];
  for (const route of routeRows.results || []) {
    // A pre-existing route must already belong to the selected canonical drive.
    // Never silently repoint a live service to a different provider/tenant folder.
    const existing = await findFolder(access,route.folder_name,archiveRoot);
    if(route.folder_id && existing?.id !== route.folder_id)
      throw new Error('CANONICAL_STORAGE_ROUTE_PARENT_MISMATCH:'+route.service_key);
    if(route.folder_id) { created.push({serviceKey:route.service_key,name:route.folder_name,id:route.folder_id,reused:true}); continue; }
    const folder = existing || await createFolder(access,route.folder_name,archiveRoot);
    await env.DB.prepare('UPDATE storage_routes SET folder_id=?,updated_at=? WHERE service_key=?').bind(folder.id,new Date().toISOString(),route.service_key).run();
    created.push({serviceKey:route.service_key,name:route.folder_name,id:folder.id,reused:Boolean(existing)});
  }
  const now = new Date().toISOString();
  await env.DB.prepare(`UPDATE storage_connections SET status='ready',last_verified_at=?,updated_at=? WHERE id=?`).bind(now,now,row.id).run();
  return { archiveRootId:archiveRoot, folders:created };
}

// Shared by the admin buttons and the post-OAuth automatic activation. Every
// guard is identical on both paths; a failed guard leaves the staged connection
// as-is and never disables the serving primary.
async function selectDriveForConnection(env,row,driveId){
  if(row.role==='primary'&&primaryAccountEmail(env)&&String(row.account_email||'').trim().toLowerCase()!==primaryAccountEmail(env))
    return {status:403,body:{error:'기본 저장소는 지정된 EKODI Workspace 계정으로만 변경할 수 있습니다.',code:'PRIMARY_WORKSPACE_ACCOUNT_REQUIRED'}};
  let available;
  try { available=await listDrives(env,row); }
  catch(error) { console.error('Drive select list failed',error?.code||'',error?.googleError||'',error?.status||'',error); return {error,status:502,body:{error:'Google Drive 목록을 읽을 수 없습니다.',code:'DRIVE_LIST_FAILED',reason:[error?.code,error?.googleError,error?.recoveryState,error?.status].filter(Boolean).map(String).join(' ')}}; }
  const selected=available.drives.find(d => d.id === String(driveId || ''));
  if (!selected) return {status:400,body:{error:'이 계정에서 사용할 수 없는 Drive입니다.'}};
  if(row.role==='secondary'&&selected.id===primarySharedDriveId(env)&&
    !approvedSharedDriveEmails(env).includes(String(row.account_email||'').trim().toLowerCase()))
    return {status:403,body:{error:'이 계정은 EKODI 기본 공유드라이브 이용 계정으로 등록되지 않았습니다.',code:'SHARED_DRIVE_ACCOUNT_NOT_APPROVED'}};
  if(row.role==='primary'){
    const intendedId=primarySharedDriveId(env);
    const intendedName=primarySharedDriveName(env).toLowerCase();
    const intended=intendedId?selected.id===intendedId:String(selected.name||'').toLowerCase()===intendedName;
    const manager=selected.capabilities?.canManageMembers===true&&selected.capabilities?.canAddChildren===true;
    if(!intended||selected.type!=='shared-drive'||!manager)
      return {status:403,body:{error:'EKODI Workspace 공유드라이브의 관리자(Manager) 권한과 대상 Drive가 확인되어야 합니다.',code:'PRIMARY_SHARED_DRIVE_MANAGER_REQUIRED'}};
  }
  const now=new Date().toISOString();
  const canonicalRoot = row.role === 'primary' && selected.id === primarySharedDriveId(env) ? selected.rootId : '';
  await env.DB.prepare(`UPDATE storage_connections SET drive_id=?,drive_name=?,drive_root_id=?,archive_root_id=?,status='connected',last_verified_at=?,updated_at=? WHERE id=?`).bind(selected.id,selected.name,selected.rootId,canonicalRoot,now,now,row.id).run();
  // Never clear the active route map while another connection is serving.
  return {status:200,body:{ok:true,drive:selected,archiveRootId:canonicalRoot || null}};
}
async function bootstrapPrimaryConnection(env,row){
  if (row.role !== 'primary') return {status:409,body:{error:'EKODI 기본 폴더 구조는 primary Drive에만 생성합니다.'}};
  if(primaryAccountEmail(env)&&String(row.account_email||'').trim().toLowerCase()!==primaryAccountEmail(env))
    return {status:403,body:{error:'기본 저장소 관리자 계정이 일치하지 않습니다.',code:'PRIMARY_WORKSPACE_ACCOUNT_REQUIRED'}};
  if(!isCanonicalSharedDrive(env,row))
    return {status:403,body:{error:'공식 EKODI 공유드라이브가 선택되지 않았습니다.',code:'PRIMARY_SHARED_DRIVE_REQUIRED'}};
  try {
    const drives=await listDrives(env,row);
    const selected=drives.drives.find(d=>d.id===row.drive_id);
    if(!selected||selected.capabilities?.canManageMembers!==true||selected.capabilities?.canAddChildren!==true)
      return {status:403,body:{error:'공유드라이브 관리자 권한을 다시 확인해야 합니다.',code:'PRIMARY_SHARED_DRIVE_MANAGER_REQUIRED'}};
    // The primary OAuth credential also serves tenant-owned Cheonggye members
    // Sheets. Verify the account retains edit rights before replacing that
    // credential; never write a real member row as a permission probe.
    const candidateAccess=await accessToken(env,row);
    const sheetMeta=await driveFetch(candidateAccess,
      `/files/${encodeURIComponent(CHEONGGYE_SPREADSHEET_ID)}?supportsAllDrives=true&fields=id,mimeType,capabilities(canEdit)`);
    if(sheetMeta?.id!==CHEONGGYE_SPREADSHEET_ID||
       sheetMeta?.mimeType!=='application/vnd.google-apps.spreadsheet'||
       sheetMeta?.capabilities?.canEdit!==true)
      return {status:403,body:{error:'상인회 회원현황 시트 편집 권한이 확인되지 않아 기존 연결을 유지합니다.',code:'CHEONGGYE_SHEET_EDIT_ACCESS_REQUIRED'}};
    const result=await bootstrap(env,row);
    // Update the cached Sheets credential only after canonical routes are checked.
    const readyRow=await env.DB.prepare('SELECT * FROM storage_connections WHERE id=? AND status=?').bind(row.id,'ready').first();
    if(!readyRow) throw new Error('PRIMARY_WORKSPACE_CUTOVER_NOT_READY');
    await writeCheonggyeConnectionCache(env,readyRow);
    // The new canonical connection has passed Manager and route checks.
    await env.DB.prepare(`UPDATE storage_connections SET status='disabled',updated_at=? WHERE role='primary' AND id<>? AND status!='disabled'`).bind(new Date().toISOString(),row.id).run();
    return {status:200,body:{ok:true,...result}};
  } catch(error) { console.error('Drive bootstrap failed',error); return {error,status:502,body:{error:String(error.message || 'Drive 폴더 생성 실패'),code:'DRIVE_BOOTSTRAP_FAILED'}}; }
}
// SITE-STORAGE-PRIMARY-AUTO-ACTIVATE (owner request 2026-11-26): after a primary
// OAuth, select the configured canonical shared drive and build/repair its folder
// routes with the same guards as the admin buttons. Any refusal keeps the staged
// row for the manual buttons and leaves the serving connection untouched.
// 같은 계정 재승인: 공식 공유드라이브·폴더 연결은 그대로 두고, 새 열쇠로 상인회 시트 편집 권한만 확인한 뒤 캐시를 바꾼다.
async function refreshPrimaryCredentialInPlace(env,id){
  try {
    const row=await rowById(env,id);
    if(!row||row.role!=='primary'||!['ready','connected'].includes(String(row.status||''))||!isCanonicalSharedDrive(env,row)) return {ok:false,code:'PRIMARY_FULL_ACTIVATION_REQUIRED'};
    const access=await accessToken(env,row);
    const sheetMeta=await driveFetch(access,`/files/${encodeURIComponent(CHEONGGYE_SPREADSHEET_ID)}?supportsAllDrives=true&fields=id,capabilities(canEdit)`);
    if(sheetMeta?.id!==CHEONGGYE_SPREADSHEET_ID||sheetMeta?.capabilities?.canEdit!==true) return {ok:false,code:'CHEONGGYE_SHEET_EDIT_ACCESS_REQUIRED'};
    await writeCheonggyeConnectionCache(env,row);
    return {ok:true};
  } catch(error) { console.error('Primary in-place credential refresh failed',error?.code||'',error); return {ok:false,code:'PRIMARY_IN_PLACE_REFRESH_FAILED'}; }
}

async function autoActivatePrimary(env,id){
  const driveId=primarySharedDriveId(env);
  if(!driveId) return {ok:false,code:'PRIMARY_SHARED_DRIVE_ID_UNSET'};
  try {
    let row=await rowById(env,id); if(!row) return {ok:false,code:'CONNECTION_NOT_FOUND'};
    const picked=await selectDriveForConnection(env,row,driveId);
    if(picked.status!==200) return {ok:false,code:picked.body?.code||'DRIVE_SELECT_REFUSED',detail:String(picked.body?.reason||'')};
    row=await rowById(env,id);
    const built=await bootstrapPrimaryConnection(env,row);
    return built.status===200 ? {ok:true} : {ok:false,code:built.body?.code||'DRIVE_BOOTSTRAP_REFUSED',detail:String(built.body?.error||'')};
  } catch(error) { console.error('Primary auto-activation failed',error); return {ok:false,code:'PRIMARY_AUTO_ACTIVATE_FAILED'}; }
}

// 테스트 전용: 시트 접근 토큰을 직접 넘겨 원본·웹관리 동기 규칙을 검증한다(라우트는 사용하지 않음).
export const cheonggyeMemberSheetOps = Object.freeze({ list:cheonggyeList, create:cheonggyeAppend, update:cheonggyeUpdate, remove:cheonggyeDelete, normalize:normalizeMember });
export async function handleGoogleDriveStorageControl(request, env) {
  const url = new URL(request.url);
  if (url.hostname==='storage.internal' && (url.pathname === DELIBERATION_AUTHORITY_PATH || url.pathname.startsWith(DELIBERATION_AUTHORITY_PATH+'/'))) {
    // Existing Storage service and approval source; no separate member database.
    if (env.CGMA_DELIBERATION_AUTHORITY_ENABLED!=='true'||env.CGMA_ROSTER_SELF_ENABLED!=='true'||!env.DB) return json({error:'AUTHORITY_UNAVAILABLE'},503);
    const token=cheonggyeBearerToken(request);
    if(!token||token.split('.').length!==3)return json({error:'AUTH_REQUIRED'},401);
    const proofSecret=String(env.STORAGE_CREDENTIAL_KEY||'');
    if(proofSecret.length<32)return json({error:'AUTHORITY_UNAVAILABLE'},503);
    const proof=await createRosterProof(await sha256(proofSecret));
    const rpc=(name,body={})=>cheonggyeSupabaseJson('/rest/v1/rpc/'+name,token,env,{method:'POST',body:JSON.stringify(body)});
    const session=async()=>{try{return await rpc('cgma_deliberation_session_context')}catch(e){if(e?.status===401||e?.status===403)return null;throw e}};
    const links=createRosterLinkStore(env.DB);
    const authority=createCgmaDeliberationStorageAuthority({
      session,
      loadDues:()=>cheonggyeAnnualDues(env),
      joinStatus:()=>rpc('cgma_member_join_status'),
      joinDecisions:()=>rpc('cgma_member_join_decisions'),
      findLink:p=>links.find(p),
      listLinks:async()=>{const r=await env.DB.prepare("SELECT person_id,auth_user_id,tenant,state,proof,roster_no,store_id,reviewer_id FROM cgma_roster_links WHERE tenant='cheonggye' AND state='approved' LIMIT 1001").all();if(!Array.isArray(r?.results))throw Error('roster_unavailable');return r.results},
      proof,
      loadRows:async()=>{const {access}=await cheonggyeAccess(env);const data=await sheetsFetch(access,`/${CHEONGGYE_SPREADSHEET_ID}/values/${sheetRange('A:I')}?majorDimension=ROWS`);return data.values},
      storeAllowed:async(id,row)=>{const params=new URLSearchParams({select:'id,tenant_id,name,is_published',is_published:'eq.true',id:'eq.'+id,tenant_id:'eq.c1b26bcc-05f8-4392-b665-ec5c44008e91',limit:'2'});const stores=await cheonggyeSupabaseJson('/rest/v1/stores?'+params,token,env);return Array.isArray(stores)&&stores.length===1&&stores[0].id===id&&stores[0].is_published===true&&stores[0].tenant_id==='c1b26bcc-05f8-4392-b665-ec5c44008e91'&&normalizeText(stores[0].name)===row.store},
      targetActive:async(user,person)=>await rpc('cgma_deliberation_roster_target',{p_user:user,p_person:person})===true
    });
    return authority(request);
  }
  if (!url.pathname.startsWith(BASE)) return null;
  if (url.pathname === ROSTER_SELF_PATH || url.pathname === ROSTER_SELF_PATH+'/review') {
    return handleRosterSelfHttp(request,{
      enabled:env.CGMA_ROSTER_SELF_ENABLED==='true',
      serviceFactory:()=>createCheonggyeRosterSelfService(request,env)
    });
  }
  // 청계면상인회 수입·지출(예결산) — 정회원 열람 + 총무 수정, 원본은 에코디 DB(cgma_acc_*).
  if (url.pathname.startsWith(`${BASE}${CGMA_ACCOUNTING_PATH}`)) {
    return handleCgmaAccounting(request, env, {
      base:BASE, json, adminSession:cheonggyeAdminSession, supabaseJson:cheonggyeSupabaseJson,
      workspaceSlugs:CHEONGGYE_WORKSPACE_SLUGS, adminRoles:CHEONGGYE_WORKSPACE_ADMIN_ROLES,
      memberGrade:async(req,env)=>{
        const internal=new Request('https://storage.internal'+DELIBERATION_AUTHORITY_PATH+'/own-roster',{headers:{authorization:req.headers.get('authorization')||''}});
        const result=await handleGoogleDriveStorageControl(internal,env);
        if(!result?.ok)return 'review_required';
        const d=await result.json();return d.verified===true?d.membership:'review_required';
      },
      // 원본 구글시트 동기화: 정회원 명단과 같은 에코디 기본 Google 연결로 읽고 쓴다.
      sheetsAccess:async workerEnv => (await cheonggyeAccess(workerEnv)).access,
    });
  }
  // 청계면상인회 행사 현장 출석체크(QR): 공개 출석은 명단과 대조만 하고, 관리는 상인회 관리자 세션으로.
  if (url.pathname.startsWith(`${BASE}${CGMA_CHECKIN_PATH}`)) {
    return handleCgmaCheckin(request, env, {
      base:BASE, json, adminSession:cheonggyeAdminSession,
      rosterSource:async () => { const snapshot = await cheonggyeSnapshot(env); const stores = await cheonggyeStoreList(snapshot.access).catch(error => { console.error('CGMA checkin store registry unavailable', error?.message || error); return []; }); return { members:snapshot.members, stores }; },
    });
  }
  const isCheonggyeRoute = url.pathname.startsWith(`${BASE}/cheonggye-members`);
  if (!isCheonggyeRoute) {
    if (!env.DB) return json({error:'Storage registry database unavailable',code:'STORAGE_DB_UNAVAILABLE'},503);
    await ensureSchema(env.DB);
  }

  if (url.pathname === `${BASE}/callback` && request.method === 'GET') {
    if (!ready(env)) return html('Google Drive OAuth 환경설정이 아직 준비되지 않았습니다.');
    const payload = await readState(env,url.searchParams.get('state'));
    const code = url.searchParams.get('code');
    if (!payload || Number(payload.exp || 0) < Date.now()) return html('연결 요청이 만료되었거나 올바르지 않습니다.');
    const redirectUri=stateGoogleOAuthRedirectUri(payload,env);
    if(payload.purpose==='marketing_youtube'){
      const googleError=String(url.searchParams.get('error')||'').trim();
      if(googleError)return marketingYouTubeResultRedirect(payload.marketingState,{error:googleError==='access_denied'?'GOOGLE_OAUTH_ACCESS_DENIED':'GOOGLE_OAUTH_EXCHANGE_FAILED'});
      if(!code)return marketingYouTubeResultRedirect(payload.marketingState,{error:'AUTHORIZATION_CODE_MISSING'});
      try{
        const token=await tokenRequest(env,{client_id:googleClientId(env),client_secret:String(env.GOOGLE_DRIVE_CLIENT_SECRET),code,grant_type:'authorization_code',redirect_uri:redirectUri});
        if(!token.access_token||!token.refresh_token)return marketingYouTubeResultRedirect(payload.marketingState,{error:'YOUTUBE_REFRESH_TOKEN_MISSING'});
        const targetAccount=String(payload.targetAccount||'').trim().toLowerCase();
        const profileResponse=await fetch(GOOGLE_USERINFO,{headers:{authorization:`Bearer ${token.access_token}`}});
        const profile=await profileResponse.json().catch(()=>({}));
        const authorizedEmail=profileResponse.ok?String(profile.email||'').trim().toLowerCase():'';
        if(targetAccount&&authorizedEmail!==targetAccount)return marketingYouTubeResultRedirect(payload.marketingState,{error:'YOUTUBE_TARGET_ACCOUNT_MISMATCH'});
        const ticket=await createMarketingYouTubeTicket(env,{token,targetAccount,authorizedEmail});
        return marketingYouTubeResultRedirect(payload.marketingState,{ticket});
      }catch(error){const reason=marketingYouTubeOAuthErrorCode(error);console.warn('Marketing YouTube OAuth broker callback failed:',reason);return marketingYouTubeResultRedirect(payload.marketingState,{error:reason});}
    }
    if(!code)return html('연결 요청이 만료되었거나 올바르지 않습니다.');
    const hash = await nonceHash(payload.nonce);
    const stateRow = await env.DB.prepare('SELECT * FROM storage_oauth_states WHERE nonce_hash=? AND expires_at>?').bind(hash,new Date().toISOString()).first();
    if (!stateRow) return html('이미 사용되었거나 만료된 연결 요청입니다.');
    await env.DB.prepare('DELETE FROM storage_oauth_states WHERE nonce_hash=?').bind(hash).run();
    let stage = 'TOKEN_EXCHANGE';
    try {
      const token = await tokenRequest(env,{client_id:googleClientId(env),client_secret:String(env.GOOGLE_DRIVE_CLIENT_SECRET),code,grant_type:'authorization_code',redirect_uri:redirectUri});
      if (!token.refresh_token) return html('Google에서 장기 연결용 refresh token을 받지 못했습니다. 연결을 다시 시도해 주세요.');
      // Google 권한 화면에서 체크박스를 하나라도 빼면 Drive·시트 호출이 실패한다. 연결 전에 알려 다시 시도하게 한다.
      const granted = new Set(String(token.scope || '').split(/\s+/).filter(Boolean));
      const missingScopes = SCOPES.filter(scope => scope.startsWith('https://') && !granted.has(scope));
      if (token.scope && missingScopes.length) return html(oauthCallbackFailureMessage({ code:'GOOGLE_SCOPE_NOT_GRANTED' }));
      stage = 'DRIVE_PROFILE';
      const profile = await about(token.access_token);
      const email = String(profile.user?.emailAddress || '').trim().toLowerCase();
      const domain = email.split('@')[1] || '';
      if (payload.role === 'primary' && !primaryDomains(env).includes(domain)) return html(`기본 Drive는 ${primaryDomains(env).join(', ')} 조직 계정으로만 연결할 수 있습니다.`);
       // Require the canonical EKODI Workspace operator, not merely any @ekodi.kr account.
       // This check precedes disabling the previous connection; rejected OAuth keeps
       // the existing encrypted connection and route mapping unchanged.
       if (payload.role === 'primary' && primaryAccountEmail(env) && email !== primaryAccountEmail(env))
         return html(`EKODI 기본 공유드라이브는 ${primaryAccountEmail(env)} 계정으로만 연결할 수 있습니다.`);
       if (payload.role === 'secondary' && payload.accountHint && email !== payload.accountHint)
         return html('요청한 EKODI 공유드라이브 이용 계정과 Google에서 로그인한 계정이 일치하지 않습니다.');
      stage = 'CONNECTION_SAVE';
      const encrypted = await encryptCredential(env,{refreshToken:token.refresh_token});
      const now = new Date().toISOString();
      // idx_storage_primary_active allows only ONE non-disabled primary row, so a
      // second staged primary can never be inserted (owner hit UNIQUE on
      // 2026-12-05). Re-consenting the same canonical account refreshes that
      // row's credential in place and keeps its Drive/route mapping; a primary
      // of another account is never disabled here and the admin is told.
      if (payload.role === 'primary') {
        const existing = await env.DB.prepare(`SELECT id,account_email,status FROM storage_connections WHERE role='primary' AND status!='disabled' ORDER BY updated_at DESC LIMIT 1`).first();
        if (existing && String(existing.account_email||'').trim().toLowerCase() === email) {
          await env.DB.prepare(`UPDATE storage_connections SET credential_ciphertext=?,credential_iv=?,scopes=?,display_name=?,account_domain=?,updated_at=?,last_verified_at=? WHERE id=?`)
            .bind(encrypted.ciphertext,encrypted.iv,SCOPES.join(' '),String(profile.user?.displayName || ''),domain,now,now,existing.id).run();
          // 이미 공식 공유드라이브로 작동하던 같은 계정의 재승인은 열쇠만 바꾸면 된다.
          // (현재 권한 범위(drive.file·metadata)로는 공유드라이브 목록 API가 403이라
          //  전체 재활성화를 돌리면 '연결 확인 필요'로 끝나고 캐시가 옛 열쇠로 남았다.)
          const refreshed = await refreshPrimaryCredentialInPlace(env,existing.id);
          if (refreshed.ok) return adminRedirect(payload.returnTo);
          const activation = await autoActivatePrimary(env,existing.id);
          if (!activation.ok) return html(primaryActivationMessage(activation));
          return adminRedirect(payload.returnTo);
        }
        if (existing)
          return html('다른 계정의 기본 저장소 연결이 남아 있습니다. 관리자 화면에서 기존 연결을 해제한 뒤 다시 연결해 주세요. (오류 코드: PRIMARY_OTHER_ACCOUNT_ACTIVE)');
      }
      const id = crypto.randomUUID();
      // Stage new OAuth without revoking the existing verified primary.
      // Do not cut over until an administrator-verified shared drive is ready.
      await env.DB.prepare(`INSERT INTO storage_connections(id,provider,role,account_email,account_domain,display_name,status,credential_ciphertext,credential_iv,scopes,created_by,created_at,updated_at,last_verified_at) VALUES(?,'google_drive',?,?,?,?, 'connected',?,?,?,?,?,?,?)`)
        .bind(id,payload.role,email,domain,String(profile.user?.displayName || ''),encrypted.ciphertext,encrypted.iv,SCOPES.join(' '),payload.adminEmail,now,now,now).run();
      // Pending credentials must not overwrite the existing Sheets/Drive cache.
      if (payload.role === 'primary') {
        const activation = await autoActivatePrimary(env,id);
        if (!activation.ok) return html(primaryActivationMessage(activation));
      }
      return adminRedirect(payload.returnTo);
    } catch (error) { console.error('Google Drive OAuth callback failed',stage,error?.code||'',error?.googleError||'',error?.status||'',error); if (error && typeof error === 'object' && !error.stage) { try { error.stage = stage; } catch {} } return html(oauthCallbackFailureMessage(error)); }
  }

  if (url.pathname === `${BASE}/cheonggye-members/health` && request.method === 'GET') {
    try { const members=await cheonggyeList(env); return json({ok:true,scope:CHEONGGYE_SCOPE,source:'google-sheets',sheet:CHEONGGYE_SHEET_NAME,count:members.length,checkedAt:new Date().toISOString()}); }
    catch(error){ console.error('Cheonggye member health failed',error); return googleReauthResponse(error,'primary') || json({ok:false,scope:CHEONGGYE_SCOPE,source:'google-sheets',code:'CHEONGGYE_SHEET_UNAVAILABLE'},503); }
  }
  let auth;
  try { auth=isCheonggyeRoute ? await cheonggyeAdminSession(request,env) : await adminSession(request,env); }
  catch(error) { console.error('Storage admin session check failed',error); return json({error:'Storage admin authentication unavailable',code:'STORAGE_AUTH_UNAVAILABLE'},503); }
  if (!auth.session) return auth.response;
  if (url.pathname === `${BASE}/cheonggye-members` && request.method === 'GET') {
    try { const {members,archive,duesYear,duesVerified}=await cheonggyeListWithArchive(env); return json({ok:true,scope:CHEONGGYE_SCOPE,members,archive,duesYear,duesVerified,count:members.length,source:'google-sheets',sourceUrl:`https://docs.google.com/spreadsheets/d/${CHEONGGYE_SPREADSHEET_ID}/edit`,original:members[0]?.sheet||'',checkedAt:new Date().toISOString()},200,auth.response.headers); }
    catch(error){console.error('Cheonggye member list failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'청계면상인회 Google Sheet를 읽을 수 없습니다.',code:'CHEONGGYE_SHEET_READ_FAILED'},502,auth.response.headers);}
  }
  if (url.pathname === `${BASE}/cheonggye-members` && request.method === 'POST') {
    const member=normalizeMember(await request.json().catch(()=>({})));
    if(!member.joinedAt||!member.category||!member.store||!member.name)return json({error:'가입일, 업종, 상호, 성명을 확인해 주세요.',code:'CHEONGGYE_MEMBER_INVALID'},400,auth.response.headers);
    try{const no=await cheonggyeAppend(env,member);await cheonggyeAudit(env,auth.session,'create',no,`${member.store}/${member.name}`);return json({ok:true,no},201,auth.response.headers);}
    catch(error){console.error('Cheonggye member create failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'Google Sheet에 회원을 등록하지 못했습니다.',code:'CHEONGGYE_SHEET_WRITE_FAILED'},502,auth.response.headers);}
  }
  if (url.pathname === `${BASE}/cheonggye-members/stores` && request.method === 'GET') {
    try { const {access}=await cheonggyeAccess(env); const stores=await cheonggyeStoreList(access); return json({ok:true,scope:CHEONGGYE_SCOPE,stores,statuses:CHEONGGYE_STORE_STATUSES,count:stores.length,sourceUrl:`https://docs.google.com/spreadsheets/d/${CHEONGGYE_SPREADSHEET_ID}/edit`,sheet:CHEONGGYE_STORES_SHEET,checkedAt:new Date().toISOString()},200,auth.response.headers); }
    catch(error){console.error('Cheonggye store list failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'상가명부를 읽을 수 없습니다.',code:'CHEONGGYE_STORES_READ_FAILED'},502,auth.response.headers);}
  }
  if (url.pathname === `${BASE}/cheonggye-members/stores` && request.method === 'POST') {
    const record=normalizeStoreRecord(await request.json().catch(()=>({})));
    if(!record)return json({error:'구분과 상호를 확인해 주세요.',code:'CHEONGGYE_STORE_INVALID'},400,auth.response.headers);
    try{const {access}=await cheonggyeAccess(env);const added=await cheonggyeStoreAppend(access,record);await cheonggyeAudit(env,auth.session,'store-create',null,`row ${added.row} ${record.status}/${record.store}`);return json({ok:true,...added},201,auth.response.headers);}
    catch(error){console.error('Cheonggye store create failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'상가명부에 추가하지 못했습니다.',code:'CHEONGGYE_STORES_WRITE_FAILED'},502,auth.response.headers);}
  }
  const cheonggyeStoreMatch=url.pathname.match(new RegExp(`^${BASE}/cheonggye-members/stores/(\\d+)$`));
  if (cheonggyeStoreMatch && request.method === 'PUT') {
    const row=Number(cheonggyeStoreMatch[1]);const record=normalizeStoreRecord(await request.json().catch(()=>({})));
    if(!record||row<2||row>CHEONGGYE_STORES_LAST_ROW)return json({error:'구분과 상호를 확인해 주세요.',code:'CHEONGGYE_STORE_INVALID'},400,auth.response.headers);
    try{const {access}=await cheonggyeAccess(env);const found=await cheonggyeStoreUpdate(access,row,record);if(!found)return json({error:'상가명부 줄을 찾을 수 없습니다.',code:'CHEONGGYE_STORE_NOT_FOUND'},404,auth.response.headers);await cheonggyeAudit(env,auth.session,'store-update',null,`row ${row} ${record.status}/${record.store}`);return json({ok:true,row},200,auth.response.headers);}
    catch(error){console.error('Cheonggye store update failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'상가명부를 수정하지 못했습니다.',code:'CHEONGGYE_STORES_WRITE_FAILED'},502,auth.response.headers);}
  }
  const cheonggyeMemberMatch=url.pathname.match(new RegExp(`^${BASE}/cheonggye-members/(\\d+)$`));
  if(cheonggyeMemberMatch&&request.method==='PUT'){
    const no=Number(cheonggyeMemberMatch[1]);const member=normalizeMember(await request.json().catch(()=>({})));
    if(!member.joinedAt||!member.category||!member.store||!member.name)return json({error:'가입일, 업종, 상호, 성명을 확인해 주세요.',code:'CHEONGGYE_MEMBER_INVALID'},400,auth.response.headers);
    try{const found=await cheonggyeUpdate(env,no,member);if(!found)return json({error:'회원 번호를 찾을 수 없습니다.',code:'CHEONGGYE_MEMBER_NOT_FOUND'},404,auth.response.headers);await cheonggyeAudit(env,auth.session,'update',no,`${member.store}/${member.name}`);return json({ok:true,no},200,auth.response.headers);}
    catch(error){console.error('Cheonggye member update failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'Google Sheet의 회원 정보를 수정하지 못했습니다.',code:'CHEONGGYE_SHEET_WRITE_FAILED'},502,auth.response.headers);}
  }
  if(cheonggyeMemberMatch&&request.method==='DELETE'){
    const no=Number(cheonggyeMemberMatch[1]);
    try{const found=await cheonggyeDelete(env,no);if(!found)return json({error:'회원 번호를 찾을 수 없습니다.',code:'CHEONGGYE_MEMBER_NOT_FOUND'},404,auth.response.headers);await cheonggyeAudit(env,auth.session,'delete',no,'member row deleted');return json({ok:true,no},200,auth.response.headers);}
    catch(error){console.error('Cheonggye member delete failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'Google Sheet의 회원 정보를 삭제하지 못했습니다.',code:'CHEONGGYE_SHEET_WRITE_FAILED'},502,auth.response.headers);}
  }
  if (url.pathname === `${BASE}/status` && request.method === 'GET') {
    // Opening the storage admin finishes a staged primary OAuth (same guards as the
    // buttons) whenever a primary folder route is still unmapped or no primary is ready.
    let autoActivation=null;
    {
      const pending=await env.DB.prepare(`SELECT folder_id FROM storage_routes WHERE connection_role='primary' AND COALESCE(folder_id,'')=''`).all();
      const readyPrimary=await env.DB.prepare(`SELECT id FROM storage_connections WHERE role='primary' AND status='ready' LIMIT 1`).first();
      if((pending.results||[]).length||!readyPrimary){
        const staged=await env.DB.prepare(`SELECT id FROM storage_connections WHERE role='primary' AND status IN ('connecting','connected') AND LOWER(account_email)=? ORDER BY created_at DESC LIMIT 1`).bind(primaryAccountEmail(env)).first();
        if(staged?.id) autoActivation=await autoActivatePrimary(env,staged.id);
      }
    }
    const routes = await env.DB.prepare('SELECT service_key,folder_key,folder_name,folder_id,connection_role,updated_at FROM storage_routes ORDER BY folder_name').all();
    const connections=await connectionRows(env);
     const expected=primaryAccountEmail(env);
     const primary=connections.find(row=>row.role==='primary'&&row.status==='ready');
     return json({schemaVersion:1,configured:ready(env),primaryDomains:primaryDomains(env),
       primaryAccountEmail:expected,primaryAccountMatched:Boolean(expected&&primary&&String(primary.account_email||'').toLowerCase()===expected&&primary.drive_id===primarySharedDriveId(env)),
       approvedSharedDriveAccounts:approvedSharedDriveEmails(env).map(email=>{
         const conn=connections.find(item=>String(item.account_email||'').toLowerCase()===email&&item.drive_id===primarySharedDriveId(env));
         return {email,platformRole:email===expected?'canonical_steward':'approved_user',
           platformConnection:conn?.status||'not_connected',googleMembershipVerification:'google_provider_source_of_truth'};
       }),
       primarySharedDrive:{id:primarySharedDriveId(env),name:primarySharedDriveName(env)},
       redirectUri:googleOAuthRedirectUri(env),canonicalRedirectUri:CANONICAL_REDIRECT_URI,legacyRedirectUri:REDIRECT_URI,
       autoActivation,connections,routes:routes.results || [],policy:{primary:'Google Workspace Shared Drive EKODI',secondary:'migration or optional Google accounts',webDelivery:'Cloudflare R2 when needed',credentials:'AES-GCM encrypted at rest'}},200,auth.response.headers);
  }
  if (url.pathname === `${BASE}/oauth/start` && request.method === 'POST') {
    if (!ready(env)) return json({error:'Google Drive OAuth Secret 구성이 필요합니다.',code:'GOOGLE_DRIVE_NOT_CONFIGURED'},503,auth.response.headers);
    const body = await request.json().catch(() => ({})); const role = body.role === 'secondary' ? 'secondary' : 'primary'; const returnTo = safeAdminReturnPath(body.returnTo);
    const accountHint=role==='secondary'?String(body.accountHint||'').trim().toLowerCase():'';
    if(accountHint&&!approvedSharedDriveEmails(env).includes(accountHint))
      return json({error:'기본 공유드라이브에 등록되지 않은 계정입니다.',code:'SHARED_DRIVE_ACCOUNT_NOT_APPROVED'},403,auth.response.headers);
    const nonce=b64url(crypto.getRandomValues(new Uint8Array(24))); const now=new Date(); const exp=new Date(now.getTime()+10*60*1000);
    await env.DB.prepare('DELETE FROM storage_oauth_states WHERE expires_at<=?').bind(now.toISOString()).run();
    await env.DB.prepare('INSERT INTO storage_oauth_states(nonce_hash,admin_email,connection_role,expires_at,created_at) VALUES(?,?,?,?,?)').bind(await nonceHash(nonce),auth.session.email,role,exp.toISOString(),now.toISOString()).run();
    const redirectUri=googleOAuthRedirectUri(env);
    const state=await signState(env,{nonce,role,accountHint,adminEmail:auth.session.email,returnTo,redirectUri,exp:exp.getTime()});
    const reconnectRow=await env.DB.prepare(`SELECT account_email FROM storage_connections WHERE role=? AND status!='disabled' ORDER BY updated_at DESC LIMIT 1`).bind(role).first();
    const params=new URLSearchParams({client_id:googleClientId(env),redirect_uri:redirectUri,response_type:'code',access_type:'offline',prompt:'consent',include_granted_scopes:'true',scope:SCOPES.join(' '),state});
    if(role==='primary'&&primaryAccountEmail(env))params.set('login_hint',primaryAccountEmail(env));
     else if(accountHint)params.set('login_hint',accountHint);
     else if(reconnectRow?.account_email)params.set('login_hint',String(reconnectRow.account_email));
    return json({authorizeUrl:`${AUTH_URL}?${params}`,role},200,auth.response.headers);
  }
  const driveMatch=url.pathname.match(new RegExp(`^${BASE}/connections/([^/]+)/drives$`));
  if (driveMatch && request.method === 'GET') {
    const row=await rowById(env,decodeURIComponent(driveMatch[1])); if (!row) return json({error:'Drive 연결을 찾을 수 없습니다.'},404,auth.response.headers);
    try { return json(await listDrives(env,row),200,auth.response.headers); } catch(error) { console.error('Drive list failed',error); return googleReauthResponse(error,row.role,auth.response.headers) || json({error:'Google Drive 목록을 읽을 수 없습니다.',code:'DRIVE_LIST_FAILED'},502,auth.response.headers); }
  }
  const selectMatch=url.pathname.match(new RegExp(`^${BASE}/connections/([^/]+)/select$`));
  if (selectMatch && request.method === 'POST') {
    const row=await rowById(env,decodeURIComponent(selectMatch[1])); if (!row) return json({error:'Drive 연결을 찾을 수 없습니다.'},404,auth.response.headers);
    if(row.role==='primary'&&primaryAccountEmail(env)&&String(row.account_email||'').trim().toLowerCase()!==primaryAccountEmail(env))
      return json({error:'기본 저장소는 지정된 EKODI Workspace 계정으로만 변경할 수 있습니다.',code:'PRIMARY_WORKSPACE_ACCOUNT_REQUIRED'},403,auth.response.headers);
    const body=await request.json().catch(() => ({}));
    const result=await selectDriveForConnection(env,row,String(body.driveId || ''));
    if(result.error) return googleReauthResponse(result.error,row.role,auth.response.headers) || json(result.body,result.status,auth.response.headers);
    return json(result.body,200,auth.response.headers);
  }
  const bootstrapMatch=url.pathname.match(new RegExp(`^${BASE}/connections/([^/]+)/bootstrap$`));
  if (bootstrapMatch && request.method === 'POST') {
    const row=await rowById(env,decodeURIComponent(bootstrapMatch[1])); if (!row) return json({error:'Drive 연결을 찾을 수 없습니다.'},404,auth.response.headers);
    const result=await bootstrapPrimaryConnection(env,row);
    if(result.error) return googleReauthResponse(result.error,row.role,auth.response.headers) || json(result.body,result.status,auth.response.headers);
    return json(result.body,200,auth.response.headers);
  }
  const disconnectMatch=url.pathname.match(new RegExp(`^${BASE}/connections/([^/]+)$`));
  if (disconnectMatch && request.method === 'DELETE') {
    const row=await rowById(env,decodeURIComponent(disconnectMatch[1])); if (!row) return json({error:'Drive 연결을 찾을 수 없습니다.'},404,auth.response.headers);
    if(row.role==='primary'&&row.status==='ready')
      return json({error:'작동 중인 기본 저장소는 새 Workspace 관리 계정으로 전환한 뒤 해제할 수 있습니다.',code:'PRIMARY_DISCONNECT_REQUIRES_REPLACEMENT'},409,auth.response.headers);
    await env.DB.prepare(`UPDATE storage_connections SET status='disabled',credential_ciphertext='',credential_iv='',updated_at=? WHERE id=?`).bind(new Date().toISOString(),row.id).run();
    if (row.role === 'primary' && env.R2_BUCKET) {
      const cached=await readCheonggyeConnectionCache(env);
      if(cached?.id===row.id) await env.R2_BUCKET.delete(CHEONGGYE_CONNECTION_CACHE_KEY);
    }
    return json({ok:true},200,auth.response.headers);
  }
  return json({error:'Google Drive Storage endpoint not found'},404,auth.response.headers);
}
