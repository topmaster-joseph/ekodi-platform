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

const BASE = '/api/control/storage/google';
const REDIRECT_URI = 'https://drive.ekodi.kr/api/control/storage/google/callback';
const CANONICAL_REDIRECT_URI = 'https://ekodi.kr/storage/api/control/storage/google/callback';
const MARKETING_YOUTUBE_CALLBACK = 'https://ekodi.kr/marketing-connect-api/oauth/youtube/callback';
const ALLOWED_GOOGLE_REDIRECT_URIS = new Set([REDIRECT_URI,CANONICAL_REDIRECT_URI]);
const ALLOWED_MARKETING_GOOGLE_REDIRECT_URIS = new Set([MARKETING_YOUTUBE_CALLBACK]);
const YOUTUBE_SCOPES = ['openid','email','https://www.googleapis.com/auth/youtube.upload','https://www.googleapis.com/auth/youtube.readonly'];
const GOOGLE_USERINFO = 'https://openidconnect.googleapis.com/v1/userinfo';
const ADMIN_ORIGIN = 'https://admin.ekodi.kr';
const ADMIN_RETURN_PATH = '/#storage';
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
const CHEONGGYE_WORKSPACE_ADMIN_ROLES = new Set(['tenant_admin','workspace_admin','owner','admin','manager','client_admin']);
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

function html(message, ok = false) {
  const title = ok ? 'Google Drive 연결 완료' : 'Google Drive 연결 확인 필요';
  return new Response(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font-family:system-ui;padding:32px;max-width:680px;margin:auto"><h1>${title}</h1><p>${message}</p><p><a href="${ADMIN_RETURN}">EKODI 관리자 Storage로 돌아가기</a></p></body></html>`, {
    status:ok ? 200 : 400, headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}
  });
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
    if (response.status === 401) error.code = GOOGLE_REAUTH_REQUIRED;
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
  return { row, access: await accessToken(env,row) };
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

async function cheonggyeValues(env) {
  const { access } = await cheonggyeAccess(env);
  const data = await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}/values/${sheetRange('A:F')}?majorDimension=ROWS`);
  return { access, values:Array.isArray(data.values) ? data.values : [] };
}
function parseCheonggye(values) {
  return values.slice(1).map((row,index) => ({ sheetRow:index+2, no:Number(row[0]||0), joinedAt:String(row[1]||''), category:String(row[2]||''), store:String(row[3]||''), name:String(row[4]||''), note:String(row[5]||'') }))
    .filter(row => row.no || row.joinedAt || row.category || row.store || row.name || row.note);
}
function normalizeMember(body = {}) {
  return { joinedAt:String(body.joinedAt||'').trim(), category:String(body.category||'').trim(), store:String(body.store||'').trim(), name:String(body.name||'').trim(), note:String(body.note||'').trim() };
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
async function cheonggyeList(env) { const { values } = await cheonggyeValues(env); return parseCheonggye(values); }
async function cheonggyeListWithDues(env) {
  const {access}=await cheonggyeAccess(env);
  const data=await sheetsFetch(access,`/${CHEONGGYE_SPREADSHEET_ID}/values/${sheetRange('A:I')}?majorDimension=ROWS`);
  const rows=data.values;if(!Array.isArray(rows))throw Error('roster_unavailable');
  let snapshot=null;try{snapshot=await cheonggyeAnnualDues(env)}catch{}
  const members=parseCheonggye(rows).map(row=>({...row,membership:rosterDuesGrade(snapshot,{...row,status:String(rows[row.sheetRow-1]?.[6]??'').trim()})}));
  return {members,duesYear:annualDuesYear(),duesVerified:Boolean(snapshot)};
}
async function cheonggyeAppend(env, member) {
  const { access, values } = await cheonggyeValues(env); const members=parseCheonggye(values);
  const nextNo=members.reduce((max,row)=>Math.max(max,Number(row.no||0)),0)+1;
  const body=JSON.stringify({values:[[nextNo,member.joinedAt,member.category,member.store,member.name,member.note]]});
  await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}/values/${sheetRange('A:F')}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {method:'POST',body});
  return nextNo;
}
async function cheonggyeUpdate(env, no, member) {
  const { access, values }=await cheonggyeValues(env); const target=parseCheonggye(values).find(row=>Number(row.no)===Number(no));
  if(!target)return false;
  const range=sheetRange(`A${target.sheetRow}:F${target.sheetRow}`);
  const body=JSON.stringify({range:`'${CHEONGGYE_SHEET_NAME}'!A${target.sheetRow}:F${target.sheetRow}`,majorDimension:'ROWS',values:[[no,member.joinedAt,member.category,member.store,member.name,member.note]]});
  await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}/values/${range}?valueInputOption=USER_ENTERED`, {method:'PUT',body}); return true;
}
async function cheonggyeDelete(env, no) {
  const { access, values }=await cheonggyeValues(env); const target=parseCheonggye(values).find(row=>Number(row.no)===Number(no));
  if(!target)return false;
  const meta=await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}?fields=sheets(properties(sheetId,title))`);
  const sheet=(meta.sheets||[]).find(item=>item.properties?.title===CHEONGGYE_SHEET_NAME); if(!sheet)throw new Error('CGMA_SHEET_TAB_NOT_FOUND');
  const body=JSON.stringify({requests:[{deleteDimension:{range:{sheetId:sheet.properties.sheetId,dimension:'ROWS',startIndex:target.sheetRow-1,endIndex:target.sheetRow}}}]});
  await sheetsFetch(access, `/${CHEONGGYE_SPREADSHEET_ID}:batchUpdate`, {method:'POST',body}); return true;
}
async function connectionRows(env) {
  const rows = await env.DB.prepare(`SELECT id,provider,role,account_email,account_domain,display_name,drive_id,drive_name,drive_root_id,archive_root_id,status,scopes,created_by,created_at,updated_at,last_verified_at FROM storage_connections WHERE status != 'disabled' ORDER BY CASE role WHEN 'primary' THEN 0 ELSE 1 END, created_at`).all();
  return rows.results || [];
}
async function rowById(env, id) { return env.DB.prepare('SELECT * FROM storage_connections WHERE id=? AND status != ?').bind(id,'disabled').first(); }

async function listDrives(env, row) {
  const access = await accessToken(env,row);
  const [profile, shared] = await Promise.all([
    about(access), driveFetch(access, '/drives?pageSize=100&fields=drives(id,name,createdTime,hidden,capabilities(canAddChildren,canManageMembers))')
  ]);
  const root = await driveFetch(access, '/files/root?fields=id,name&supportsAllDrives=true');
  const preferredId = primarySharedDriveId(env);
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
  catch(error) { console.error('Drive select list failed',error); return {error,status:502,body:{error:'Google Drive 목록을 읽을 수 없습니다.',code:'DRIVE_LIST_FAILED'}}; }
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
async function autoActivatePrimary(env,id){
  const driveId=primarySharedDriveId(env);
  if(!driveId) return {ok:false,code:'PRIMARY_SHARED_DRIVE_ID_UNSET'};
  try {
    let row=await rowById(env,id); if(!row) return {ok:false,code:'CONNECTION_NOT_FOUND'};
    const picked=await selectDriveForConnection(env,row,driveId);
    if(picked.status!==200) return {ok:false,code:picked.body?.code||'DRIVE_SELECT_REFUSED'};
    row=await rowById(env,id);
    const built=await bootstrapPrimaryConnection(env,row);
    return built.status===200 ? {ok:true} : {ok:false,code:built.body?.code||'DRIVE_BOOTSTRAP_REFUSED'};
  } catch(error) { console.error('Primary auto-activation failed',error); return {ok:false,code:'PRIMARY_AUTO_ACTIVATE_FAILED'}; }
}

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
    try {
      const token = await tokenRequest(env,{client_id:googleClientId(env),client_secret:String(env.GOOGLE_DRIVE_CLIENT_SECRET),code,grant_type:'authorization_code',redirect_uri:redirectUri});
      if (!token.refresh_token) return html('Google에서 장기 연결용 refresh token을 받지 못했습니다. 연결을 다시 시도해 주세요.');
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
      const encrypted = await encryptCredential(env,{refreshToken:token.refresh_token});
      const id = crypto.randomUUID(); const now = new Date().toISOString();
      // Stage new OAuth without revoking the existing verified primary.
      // Do not cut over until an administrator-verified shared drive is ready.
      await env.DB.prepare(`INSERT INTO storage_connections(id,provider,role,account_email,account_domain,display_name,status,credential_ciphertext,credential_iv,scopes,created_by,created_at,updated_at,last_verified_at) VALUES(?,'google_drive',?,?,?,?, 'connected',?,?,?,?,?,?,?)`)
        .bind(id,payload.role,email,domain,String(profile.user?.displayName || ''),encrypted.ciphertext,encrypted.iv,SCOPES.join(' '),payload.adminEmail,now,now,now).run();
      // Pending credentials must not overwrite the existing Sheets/Drive cache.
      if (payload.role === 'primary') await autoActivatePrimary(env,id);
      return adminRedirect(payload.returnTo);
    } catch (error) { console.error('Google Drive OAuth callback failed',error); return html('Google Drive 계정 연결 중 오류가 발생했습니다.'); }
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
    try { const {members,duesYear,duesVerified}=await cheonggyeListWithDues(env); return json({ok:true,scope:CHEONGGYE_SCOPE,members,duesYear,duesVerified,count:members.length,source:'google-sheets',sourceUrl:`https://docs.google.com/spreadsheets/d/${CHEONGGYE_SPREADSHEET_ID}/edit`,checkedAt:new Date().toISOString()},200,auth.response.headers); }
    catch(error){console.error('Cheonggye member list failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'청계면상인회 Google Sheet를 읽을 수 없습니다.',code:'CHEONGGYE_SHEET_READ_FAILED'},502,auth.response.headers);}
  }
  if (url.pathname === `${BASE}/cheonggye-members` && request.method === 'POST') {
    const member=normalizeMember(await request.json().catch(()=>({})));
    if(!member.joinedAt||!member.category||!member.store||!member.name)return json({error:'가입일, 업종, 상호, 성명을 확인해 주세요.',code:'CHEONGGYE_MEMBER_INVALID'},400,auth.response.headers);
    try{const no=await cheonggyeAppend(env,member);await cheonggyeAudit(env,auth.session,'create',no,`${member.store}/${member.name}`);return json({ok:true,no},201,auth.response.headers);}
    catch(error){console.error('Cheonggye member create failed',error);return googleReauthResponse(error,'primary',auth.response.headers) || json({error:'Google Sheet에 회원을 등록하지 못했습니다.',code:'CHEONGGYE_SHEET_WRITE_FAILED'},502,auth.response.headers);}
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
