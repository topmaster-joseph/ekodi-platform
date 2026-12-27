const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me';
export const MAIL_GOOGLE_REDIRECT_URI = 'https://ekodi.kr/api/mail/control/oauth/google/callback';
export const GMAIL_READ_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
// EKODI-CONTACTS-BOOK-001: 에코디 주소록 ↔ Google 주소록 양방향 동기화(People API, 민감 범위).
export const GOOGLE_CONTACTS_SCOPE = 'https://www.googleapis.com/auth/contacts';
// EKODI-PHOTO-001: 본인이 고른 사진만 읽는 Google Photos Picker 권한(보관함 전체 조회·삭제 권한 아님).
export const GOOGLE_PHOTOS_PICKER_SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
const BASE_SCOPES = ['openid', 'email', 'profile'];

export function googleMailClientId(env) {
  return String(env.MAIL_GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_ID || '').trim();
}
function googleMailClientSecret(env) { return String(env.MAIL_GOOGLE_CLIENT_SECRET || '').trim(); }
export function googleMailConfigured(env) { return Boolean(googleMailClientId(env) && googleMailClientSecret(env)); }
export function scopesForCapability(capability = 'read') {
  const cap = String(capability || 'read').toLowerCase();
  const scopes = [...BASE_SCOPES];
  if (cap === 'read' || cap === 'read_send') scopes.push(GMAIL_READ_SCOPE);
  if (cap === 'send' || cap === 'read_send') scopes.push(GMAIL_SEND_SCOPE);
  if (cap === 'contacts') scopes.push(GOOGLE_CONTACTS_SCOPE);
  if (cap === 'photos') scopes.push(GOOGLE_PHOTOS_PICKER_SCOPE);
  return scopes;
}
export function googleMailAuthorizeUrl(env, { state, loginHint = '', capability = 'read' }) {
  const params = new URLSearchParams({
    client_id: googleMailClientId(env), redirect_uri: MAIL_GOOGLE_REDIRECT_URI,
    response_type: 'code', access_type: 'offline', prompt: 'consent',
    include_granted_scopes: 'true', scope: scopesForCapability(capability).join(' '), state,
  });
  if (loginHint) params.set('login_hint', loginHint);
  return `${AUTH_URL}?${params}`;
}async function tokenRequest(env, body) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    const error = new Error(data.error_description || data.error || `GOOGLE_TOKEN_${response.status}`);
    // EKODI-MAIL-REAUTH-DETECT-001: Google 오류 종류(invalid_grant·invalid_client 등, 비밀값 아님)를 남겨 재연결 필요 여부를 구분한다.
    error.code = 'GOOGLE_TOKEN_EXCHANGE_FAILED'; error.status = response.status; error.googleError = String(data.error || '').slice(0, 60); throw error;
  }
  return data;
}
export function exchangeGoogleMailCode(env, code) {
  return tokenRequest(env, {
    client_id: googleMailClientId(env), client_secret: googleMailClientSecret(env),
    code: String(code || ''), grant_type: 'authorization_code', redirect_uri: MAIL_GOOGLE_REDIRECT_URI,
  });
}
export function refreshGoogleMailToken(env, refreshToken) {
  return tokenRequest(env, {
    client_id: googleMailClientId(env), client_secret: googleMailClientSecret(env),
    refresh_token: String(refreshToken || ''), grant_type: 'refresh_token',
  });
}
async function gmailFetch(accessToken, path, init = {}) {
  const headers = new Headers(init.headers || {}); headers.set('authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const retryable = String(init.method || 'GET').toUpperCase() === 'GET';
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`${GMAIL_API}${path}`, { ...init, headers, cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (response.ok) return data;
    const reason = String(data?.error?.errors?.[0]?.reason || data?.error?.status || '').slice(0, 60);
    // Gmail 은 요청이 몰리면 429 뿐 아니라 403(rateLimitExceeded)로도 답한다. 권한 거부와 구분하고, 읽기는 잠깐 뒤 한 번 더 시도한다.
    const limited = response.status === 429 || (response.status === 403 && /rateLimit|quota/i.test(reason));
    if (retryable && attempt === 0 && (limited || response.status >= 500)) { await new Promise((r) => setTimeout(r, 600)); continue; }
    const error = new Error(data?.error?.message || `GMAIL_${response.status}`); error.status = limited ? 429 : response.status; error.googleReason = reason; throw error;
  }
}
export function googleMailProfile(accessToken) { return gmailFetch(accessToken, '/profile'); }function decodeBase64Url(value = '') {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  try { return decodeURIComponent(Array.from(atob(padded), c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')); }
  catch { return ''; }
}
function headerValue(message, name) {
  const headers = message?.payload?.headers || [];
  return String(headers.find(h => String(h.name).toLowerCase() === name.toLowerCase())?.value || '');
}
function summarize(message) {
  return {
    id: message.id, threadId: message.threadId, from: headerValue(message, 'From'),
    subject: headerValue(message, 'Subject') || '(제목 없음)', date: headerValue(message, 'Date'),
    snippet: String(message.snippet || ''), unread: Array.isArray(message.labelIds) && message.labelIds.includes('UNREAD'),
  };
}
function flattenParts(part, out = []) { if (!part) return out; out.push(part); for (const child of part.parts || []) flattenParts(child, out); return out; }
function messageBody(message) {
  const parts = flattenParts(message?.payload);
  const plain = parts.find(p => p.mimeType === 'text/plain' && p.body?.data);
  if (plain) return decodeBase64Url(plain.body.data).slice(0, 200000);
  const html = parts.find(p => p.mimeType === 'text/html' && p.body?.data);
  if (html) return decodeBase64Url(html.body.data).replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s{3,}/g, '\n\n').trim().slice(0, 200000);
  return decodeBase64Url(message?.payload?.body?.data || '').slice(0, 200000);
}function attachments(message) {
  return flattenParts(message?.payload).filter(p => p.filename && p.body?.attachmentId).map(p => ({
    filename: p.filename, mimeType: p.mimeType || 'application/octet-stream', size: Number(p.body?.size || 0), attachmentId: p.body.attachmentId,
  }));
}
export async function listGoogleMailMessages(accessToken, { q = '', pageToken = '', maxResults = 30, inboxOnly = true } = {}) {
  const params = new URLSearchParams({ maxResults: String(Math.max(1, Math.min(50, Number(maxResults) || 30))) });
  if (inboxOnly) params.set('labelIds', 'INBOX');
  if (q) params.set('q', String(q).slice(0, 200)); if (pageToken) params.set('pageToken', String(pageToken).slice(0, 512));
  const list = await gmailFetch(accessToken, `/messages?${params}`);
  // 한 통이 실패해도(방금 삭제된 메일 등) 계정 전체 목록을 버리지 않는다. 모두 실패하면 그 원인을 그대로 알린다.
  let firstError = null;
  const settled = await Promise.all((list.messages || []).map(item => gmailFetch(accessToken, `/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`).then(summarize).catch((error) => { firstError ||= error; return null; })));
  const details = settled.filter(Boolean);
  if (firstError && !details.length) throw firstError;
  return { messages: details, nextPageToken: list.nextPageToken || null, resultSizeEstimate: Number(list.resultSizeEstimate || 0) };
}
// Fetch immutable source identity without downloading the message body or attachments.
// Approval must independently re-read the referenced Gmail message under the same account.
export async function getGoogleMailMessageMetadata(accessToken, messageId) {
  const id=String(messageId||'');
  if(!/^[A-Za-z0-9_-]{5,128}$/.test(id)) throw Object.assign(new Error('INVALID_MESSAGE_ID'),{code:'INVALID_MESSAGE_ID',status:400});
  const message=await gmailFetch(accessToken,`/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
  return summarize(message);
}
export async function getGoogleMailMessage(accessToken, messageId) {
  const message = await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}?format=full`);
  return { ...summarize(message), to: headerValue(message, 'To'), cc: headerValue(message, 'Cc'), body: messageBody(message), attachments: attachments(message) };
}
function encodeRaw(value) {
  const bytes = new TextEncoder().encode(value); let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function sanitizeHeader(value) { return String(value || '').replace(/[\r\n]+/g, ' ').trim(); }function encodeMimeWord(value) {
  // 제목·파일 이름의 한글을 RFC 2047 방식으로 표기한다(메일 앱에서 깨지지 않게).
  const text = sanitizeHeader(value);
  if (/^[\x20-\x7e]*$/.test(text)) return text;
  const bytes = new TextEncoder().encode(text); let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}
function wrap76(base64) { return String(base64).replace(/.{1,76}/g, '$&\r\n').trim(); }
export async function sendGoogleMailMessage(accessToken, { to, cc = '', bcc = '', replyTo = '', subject = '', body = '', attachments = [] }) {
  const head = [
    `To: ${sanitizeHeader(to)}`,
    ...(cc ? [`Cc: ${sanitizeHeader(cc)}`] : []),
    ...(bcc ? [`Bcc: ${sanitizeHeader(bcc)}`] : []),
    ...(replyTo ? [`Reply-To: ${sanitizeHeader(replyTo)}`] : []),
  ];
  const files = (Array.isArray(attachments) ? attachments : []).filter((a) => a && a.base64);
  if (!files.length) {
    const lines = [...head, `Subject: ${encodeMimeWord(subject)}`,
      'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', '', String(body || '')];
    return gmailFetch(accessToken, '/messages/send', { method: 'POST', body: JSON.stringify({ raw: encodeRaw(lines.join('\r\n')) }) });
  }
  // JOURNAL-SUBMISSIONS-20261113: 원고 파일 첨부(multipart/mixed).
  const boundary = `ekodi_${crypto.randomUUID().replace(/-/g, '')}`;
  const parts = [...head, `Subject: ${encodeMimeWord(subject)}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${boundary}"`, '',
    `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', '', String(body || '')];
  for (const file of files) {
    const name = encodeMimeWord(String(file.filename || 'attachment').replace(/["\\]/g, '_'));
    const type = sanitizeHeader(file.contentType || 'application/octet-stream');
    parts.push(`--${boundary}`, `Content-Type: ${type}; name="${name}"`, 'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${name}"`, '', wrap76(file.base64));
  }
  parts.push(`--${boundary}--`, '');
  return gmailFetch(accessToken, '/messages/send', { method: 'POST', body: JSON.stringify({ raw: encodeRaw(parts.join('\r\n')) }) });
}
export function scopeSet(value) { return new Set(String(value || '').split(/\s+/).filter(Boolean)); }
export function hasGoogleReadScope(value) { return scopeSet(value).has(GMAIL_READ_SCOPE); }
export function hasGoogleSendScope(value) { return scopeSet(value).has(GMAIL_SEND_SCOPE); }
export function hasGooglePhotosScope(value) { return scopeSet(value).has(GOOGLE_PHOTOS_PICKER_SCOPE); }
export function hasGoogleContactsScope(value) { return scopeSet(value).has(GOOGLE_CONTACTS_SCOPE); }
// The id_token arrives directly from Google's token endpoint over TLS, so its email claim
// identifies the consenting account without needing a Gmail scope (contacts-only consent).
export function emailFromGoogleIdToken(idToken) {
  try {
    const part = String(idToken || '').split('.')[1] || '';
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')));
    return json?.email_verified === false ? '' : String(json?.email || '').trim().toLowerCase();
  } catch { return ''; }
}
