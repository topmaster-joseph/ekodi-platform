// EKODI · Sign in with ChatGPT (OpenAI) connector
// 한 번 ChatGPT 계정으로 로그인 → OpenAI가 발급한 토큰을 서버에서 암호화 보관 →
// 이후 에코디 모든 사이트에서 개인 계정 선택만으로 본인 ChatGPT 플랜 사용량으로 응답.
//
// 활성 조건: OpenAI가 호스팅 웹앱용 client ID를 발급(신청 필요)하고
// 서버 비밀값 OPENAI_SIWC_CLIENT_ID 가 등록되어 있어야 한다. 없으면 enabled:false.
// 엔드포인트·스코프는 OpenAI 문서 변경에 대비해 env로 교체 가능하게 둔다.

const DEFAULTS = Object.freeze({
  authorizeUrl:'https://auth.openai.com/api/accounts/authorize',
  tokenUrl:'https://auth.openai.com/api/accounts/oauth/token',
  redirectUri:'https://ekodi.kr/api/user-ai/oauth/chatgpt/callback',
  resource:'https://api.openai.com/v1',
  scopes:'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
  planScope:'chatgpt.tokens.use.direct',
});
const STATE_TTL_MS = 10 * 60 * 1000;
const encoder = new TextEncoder();

function clean(value, max = 2048) { return String(value ?? '').trim().slice(0, max); }

export function chatgptSignInConfig(env = {}) {
  const clientId = clean(env.OPENAI_SIWC_CLIENT_ID, 256);
  return Object.freeze({
    enabled:Boolean(clientId),
    clientId,
    clientSecret:clean(env.OPENAI_SIWC_CLIENT_SECRET, 512),
    authorizeUrl:clean(env.OPENAI_SIWC_AUTHORIZE_URL) || DEFAULTS.authorizeUrl,
    tokenUrl:clean(env.OPENAI_SIWC_TOKEN_URL) || DEFAULTS.tokenUrl,
    redirectUri:clean(env.OPENAI_SIWC_REDIRECT_URI) || DEFAULTS.redirectUri,
    resource:clean(env.OPENAI_SIWC_RESOURCE) || DEFAULTS.resource,
    scopes:clean(env.OPENAI_SIWC_SCOPES) || DEFAULTS.scopes,
    planScope:DEFAULTS.planScope,
  });
}

function b64url(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function randomToken(size = 32) { return b64url(crypto.getRandomValues(new Uint8Array(size))); }
export async function pkceChallenge(verifier) {
  return b64url(await crypto.subtle.digest('SHA-256', encoder.encode(verifier)));
}

/** 로그인 후 돌아갈 주소는 에코디 도메인만 허용(오픈 리다이렉트 차단). */
export function safeReturnTo(value) {
  try {
    const url = new URL(String(value || ''), 'https://ekodi.kr/my/');
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:') return 'https://ekodi.kr/my/#personal-ai';
    if (host === 'ekodi.kr' || host.endsWith('.ekodi.kr')) return url.toString();
  } catch {}
  return 'https://ekodi.kr/my/#personal-ai';
}

export async function buildAuthorizeRequest(config, { state, verifier, nonce }) {
  const url = new URL(config.authorizeUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', config.scopes);
  url.searchParams.set('resource', config.resource);
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', await pkceChallenge(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'consent');
  return url.toString();
}

async function tokenRequest(config, params, fetchImpl = globalThis.fetch) {
  const body = new URLSearchParams({ client_id:config.clientId, resource:config.resource, ...params });
  if (config.clientSecret) body.set('client_secret', config.clientSecret);
  const response = await fetchImpl(config.tokenUrl, {
    method:'POST',
    headers:{ 'content-type':'application/x-www-form-urlencoded', accept:'application/json' },
    body:body.toString(),
  });
  let data = null;
  try { data = await response.json(); } catch {}
  if (!response.ok || !data?.access_token) throw new Error(`CHATGPT_SIGNIN_TOKEN_HTTP_${response.status}`);
  return data;
}

/** 토큰 응답 → 서버에 암호화 저장할 묶음. 플랜 사용 권한이 없으면 연결하지 않는다. */
export function tokenBundle(config, data, previous = {}) {
  const granted = clean(data.scope || previous.scope || '', 4096).split(/\s+/).filter(Boolean);
  const expiresIn = Number(data.expires_in);
  return {
    access_token:clean(data.access_token, 8192),
    refresh_token:clean(data.refresh_token || previous.refresh_token || '', 8192),
    expires_at:Date.now() + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600) * 1000,
    scope:granted.join(' '),
    planUsage:granted.length ? granted.includes(config.planScope) : Boolean(previous.planUsage ?? true),
  };
}

export async function exchangeAuthorizationCode(config, { code, verifier }, fetchImpl) {
  const data = await tokenRequest(config, { grant_type:'authorization_code', code:clean(code, 4096), code_verifier:verifier, redirect_uri:config.redirectUri }, fetchImpl);
  return tokenBundle(config, data);
}

export async function refreshTokenBundle(config, bundle, fetchImpl) {
  if (!bundle?.refresh_token) throw new Error('CHATGPT_SIGNIN_REFRESH_UNAVAILABLE');
  const data = await tokenRequest(config, { grant_type:'refresh_token', refresh_token:bundle.refresh_token }, fetchImpl);
  return tokenBundle(config, data, bundle);
}

export function needsRefresh(bundle, now = Date.now()) {
  return !bundle?.access_token || Number(bundle.expires_at || 0) <= now + 60_000;
}

export const CHATGPT_SIGNIN_CONTRACT = Object.freeze({
  version:'2026-11-29.1',
  provider:'chatgpt-plan',
  stateTtlMs:STATE_TTL_MS,
  defaults:DEFAULTS,
  activation:'OPENAI_SIWC_CLIENT_ID (OpenAI 발급 client ID) 등록 시 자동 활성',
});
