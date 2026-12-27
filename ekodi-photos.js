// EKODI-PHOTO-001 · 에코디사진 (ekodi.kr/photos)
// 원칙: 휴대폰·구글 포토의 원본은 구글 포토가 관리한다(자동 백업·삭제 동기화). 에코디는 본인이 고른 '공유용 사본'만 저장한다.
//  - 가져오기: Google Photos Picker API(본인이 고른 사진만 읽음). 전체 보관함을 읽거나 지우는 권한은 구글이 제공하지 않으며 요청하지도 않는다.
//  - 저장: 사본 원본은 EKODI 공유드라이브(storage gateway), 작은 미리보기는 R2(전송용, 정본 아님).
//  - 삭제: 에코디 사본만 지운다. 휴대폰·구글 포토는 절대 건드리지 않는다.
//  - 공개: 앨범 단위 비밀 링크. 사진 속 사람의 동의를 확인해야 켜지고, 언제든 끌 수 있다.
import { mailActor, personKeysOf, googleAccessForAccount } from './mail-control.js';
import { mailHubDenied, MAIL_HUB_DENIED_CODE } from './mail-hub-access.js';
import { hasGooglePhotosScope } from './mail-google-adapter.js';
import { bearerTokenClaims, delegatedClientFromClaims } from './ekodi-authorization.js';

export const PHOTOS_PREFIX = '/api/photos';
const PICKER_API = 'https://photospicker.googleapis.com/v1';
const STORAGE_API = 'https://storage.internal/api/storage/v1';
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
// API 공통 보호장치(security-edge)가 요청 본문을 2MB로 제한한다. 화면이 이 크기 아래로 줄여서 보낸다.
export const MAX_UPLOAD_BYTES = 1700 * 1024;
export const MAX_THUMB_BYTES = 200 * 1024;
const MAX_ALBUMS = 500;
const IMPORT_BATCH = 6;
const PAGE_SIZE = 60;
const ALLOWED_ORIGINS = new Set(['https://ekodi.kr']);
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

const baseHeaders = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow, noarchive' };
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: { ...baseHeaders, 'content-type': 'application/json; charset=utf-8' } }); }
const fail = (error, code, status = 400) => json({ error, code }, status);
const clean = (v, max = 120) => String(v ?? '').replace(/[\0-\x1f\x7f]/g, ' ').trim().slice(0, max);
async function readJson(request) { try { return await request.json(); } catch { return null; } }
const inList = keys => keys.map(() => '?').join(',');
const thumbKey = id => `photos/thumbs/${id}.jpg`;
const isoOrNull = v => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? new Date(t).toISOString() : null; };

export async function ensurePhotosSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS photo_items (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, source TEXT NOT NULL, source_ref TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', taken_at TEXT, file_id TEXT, file_size INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'uploading', created_at TEXT NOT NULL)`),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_photo_items_source ON photo_items(owner_key, source, source_ref)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_photo_items_owner ON photo_items(owner_key, state, created_at)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS photo_albums (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, title TEXT NOT NULL, share_token TEXT, consent_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_photo_albums_token ON photo_albums(share_token) WHERE share_token IS NOT NULL'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_photo_albums_owner ON photo_albums(owner_key, updated_at)'),
    db.prepare('CREATE TABLE IF NOT EXISTS photo_album_items (album_id TEXT NOT NULL, photo_id TEXT NOT NULL, added_at TEXT NOT NULL, PRIMARY KEY(album_id, photo_id))'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_photo_album_items_photo ON photo_album_items(photo_id)'),
    db.prepare('CREATE TABLE IF NOT EXISTS photo_picker_sessions (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, account_id INTEGER NOT NULL, page_token TEXT, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)'),
  ]);
}

// ---------- 이미지 확인 ----------
export function isJpeg(b) { return b?.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff; }
/** 촬영 위치 등 개인정보가 든 APP1(EXIF/XMP)·APP13(IPTC)·주석을 제거한다. 화소는 그대로다. */
export function stripJpegMetadata(bytes) {
  if (!isJpeg(bytes)) throw new Error('NOT_JPEG');
  const keep = [bytes.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) throw new Error('NOT_JPEG');
    const marker = bytes[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    if (marker === 0xda) { keep.push(bytes.subarray(i)); break; }
    const end = i + 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    if (end <= i + 3 || end > bytes.length) throw new Error('NOT_JPEG');
    if (marker !== 0xe1 && marker !== 0xed && marker !== 0xfe) keep.push(bytes.subarray(i, end));
    i = end;
  }
  const out = new Uint8Array(keep.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of keep) { out.set(p, at); at += p.length; }
  return out;
}
function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function sha256Hex(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}

// ---------- 저장 ----------
const bucket = env => env.PHOTO_THUMBS || env.WORKSPACE_DOCUMENT_FILES;
async function storageCall(env, path, init) {
  if (!env.STORAGE?.fetch) throw Object.assign(new Error('STORAGE_UNAVAILABLE'), { code: 'STORAGE_UNAVAILABLE' });
  const res = await env.STORAGE.fetch(new Request(`${STORAGE_API}${path}`, init));
  if (!res.ok) throw Object.assign(new Error(`STORAGE_${res.status}`), { code: 'STORAGE_FAILED', status: res.status });
  return res;
}
/** 같은 사진(같은 구글 사진 또는 같은 파일)은 한 번만 저장한다. 반환: 'added' | 'duplicate' */
export async function savePhoto(env, { ownerKey, keys = [ownerKey], source, sourceRef, title = '', takenAt = null, bytes, loadBytes, thumb = null }) {
  const db = env.DB;
  const old = await db.prepare(`SELECT id,state,created_at FROM photo_items WHERE owner_key IN (${inList(keys)}) AND source=? AND source_ref=?`).bind(...keys, source, sourceRef).first();
  if (old) {
    // 도중에 끊긴 저장(10분 지남)만 지우고 다시 시도한다.
    if (old.state === 'ready' || Date.now() - Date.parse(old.created_at) < 600000) return { result: 'duplicate', id: old.id };
    await db.prepare("DELETE FROM photo_items WHERE id=? AND state<>'ready'").bind(old.id).run();
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const reserved = await db.prepare('INSERT OR IGNORE INTO photo_items (id,owner_key,source,source_ref,title,taken_at,created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(id, ownerKey, source, sourceRef, clean(title), takenAt, now).run();
  if (!Number(reserved?.meta?.changes)) return { result: 'duplicate', id: null };
  let fileId = '';
  try {
    if (loadBytes) ({ bytes, thumb } = await loadBytes());
    const data = stripJpegMetadata(bytes);
    const small = thumb ? stripJpegMetadata(thumb) : null;
    if (data.length > MAX_FILE_BYTES) throw Object.assign(new Error('FILE_TOO_LARGE'), { code: 'FILE_TOO_LARGE' });
    const res = await storageCall(env, '/records', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
      storageRoute: 'media', spaceId: 'ekodi-photo', serviceId: 'ekodi-photo', recordType: 'shared-photo-copy', createdBy: ownerKey, retentionClass: 'operational',
      sourceModuleId: 'ekodi-photo', subfolderPath: `EKODI Photo/${now.slice(0, 7)}`, title: `${id}.jpg`, mimeType: 'image/jpeg', contentBase64: toBase64(data),
    }) });
    fileId = String((await res.json())?.file?.id || '');
    if (!fileId) throw Object.assign(new Error('STORAGE_NO_FILE'), { code: 'STORAGE_FAILED' });
    if (small && small.length <= MAX_THUMB_BYTES && bucket(env)) await bucket(env).put(thumbKey(id), small, { httpMetadata: { contentType: 'image/jpeg' } }).catch(e => console.error('Photo thumb', e?.message || e));
    await db.prepare("UPDATE photo_items SET file_id=?,file_size=?,state='ready' WHERE id=?").bind(fileId, data.length, id).run();
    return { result: 'added', id };
  } catch (error) {
    if (fileId) await storageCall(env, '/delete-file', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fileId }) }).catch(() => {});
    await bucket(env)?.delete?.(thumbKey(id)).catch(() => {});
    await db.prepare("DELETE FROM photo_items WHERE id=? AND state<>'ready'").bind(id).run();
    throw error;
  }
}
async function imageResponse(env, row, size, cache) {
  const headers = { ...baseHeaders, 'cache-control': cache, 'content-type': 'image/jpeg', 'content-disposition': 'inline' };
  if (size === 'thumb') {
    const object = await bucket(env)?.get(thumbKey(row.id));
    if (object?.body) return new Response(object.body, { headers });
  }
  const res = await storageCall(env, `/files/${encodeURIComponent(row.file_id)}`, { method: 'GET' });
  return new Response(res.body, { headers });
}

// ---------- 구글 포토 고르기 ----------
async function pickerFetch(token, path, init = {}) {
  const res = await fetch(`${PICKER_API}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.body ? { 'content-type': 'application/json' } : {}) } });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const reason = JSON.stringify(data?.error?.details || '') + String(data?.error?.message || '');
  const disabled = res.status === 403 && /SERVICE_DISABLED|has not been used|is disabled/i.test(reason);
  throw Object.assign(new Error(`PICKER_${res.status}`), { status: res.status, code: disabled ? 'PHOTOS_API_DISABLED' : res.status === 403 || res.status === 401 ? 'PHOTOS_SCOPE_REQUIRED' : 'PHOTOS_GOOGLE_ERROR' });
}
const googleImageHost = value => { try { const u = new URL(value); return u.protocol === 'https:' && u.hostname.endsWith('.googleusercontent.com'); } catch { return false; } };
async function googleImage(token, baseUrl, suffix, max) {
  // 열쇠(토큰)는 구글 이미지 서버에만 보낸다. 크기 지정(=w-h)으로 받은 사본을 쓰고, 저장 전에 위치정보를 한 번 더 지운다.
  if (!googleImageHost(baseUrl)) throw new Error('UNTRUSTED_IMAGE_HOST');
  const res = await fetch(`${baseUrl}${suffix}`, { headers: { authorization: `Bearer ${token}`, accept: 'image/jpeg' }, redirect: 'manual' });
  if (!res.ok) throw new Error(`GOOGLE_IMAGE_${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > max) throw Object.assign(new Error('FILE_TOO_LARGE'), { code: 'FILE_TOO_LARGE' });
  if (!isJpeg(bytes)) throw new Error('NOT_JPEG');
  return bytes;
}
async function gmailAccounts(db, keys) {
  return (await db.prepare(`SELECT a.*,c.scopes AS granted_scopes FROM mail_accounts a LEFT JOIN mail_credentials c ON c.account_id=a.id WHERE a.enabled=1 AND a.provider='gmail' AND a.owner_type='person' AND a.owner_key IN (${inList(keys)}) ORDER BY a.email_address`).bind(...keys).all()).results || [];
}
async function photosAccess(env, account) {
  const access = await googleAccessForAccount(env, env.DB, account);
  if (!hasGooglePhotosScope(access.scopes)) throw Object.assign(new Error('scope'), { code: 'PHOTOS_SCOPE_REQUIRED', status: 409 });
  return access.accessToken;
}
const GOOGLE_ERRORS = {
  PHOTOS_API_DISABLED: ['구글 쪽 「Google Photos Picker API」가 아직 꺼져 있습니다. 구글 연결 탭의 안내대로 한 번만 켜 주세요.', 409],
  PHOTOS_SCOPE_REQUIRED: ['구글 포토에서 고르기 권한을 먼저 연결해 주세요.', 409],
  MAIL_REAUTH_REQUIRED: ['구글 연결이 만료되었습니다. 구글 연결 탭에서 다시 연결해 주세요.', 409],
  MAIL_ACCOUNT_NOT_CONNECTED: ['구글 계정을 먼저 연결해 주세요.', 409],
  PHOTOS_GOOGLE_ERROR: ['구글 포토가 잠시 응답하지 않습니다. 조금 뒤 다시 시도해 주세요.', 502],
};
function googleFailure(error) {
  const code = GOOGLE_ERRORS[error?.code] ? error.code : 'PHOTOS_GOOGLE_ERROR';
  console.error('Photos Google', error?.code || error?.message || error);
  return fail(GOOGLE_ERRORS[code][0], code, GOOGLE_ERRORS[code][1]);
}
export async function importBatch(env, { token, session, ownerKey, keys }) {
  const query = new URLSearchParams({ sessionId: session.id, pageSize: String(IMPORT_BATCH) });
  if (session.page_token) query.set('pageToken', session.page_token);
  const page = await pickerFetch(token, `/mediaItems?${query}`);
  const out = { added: 0, duplicate: 0, skippedVideo: 0, failed: 0, ids: [] };
  for (const item of page.mediaItems || []) {
    const file = item.mediaFile || {};
    if (item.type === 'VIDEO' || String(file.mimeType || '').startsWith('video/')) { out.skippedVideo += 1; continue; }
    try {
      const saved = await savePhoto(env, { ownerKey, keys, source: 'google_photos', sourceRef: String(item.id), title: file.filename, takenAt: isoOrNull(item.createTime),
        loadBytes: async () => ({ bytes: await googleImage(token, file.baseUrl, '=w3072-h3072', MAX_FILE_BYTES), thumb: await googleImage(token, file.baseUrl, '=w400-h400', MAX_THUMB_BYTES).catch(() => null) }) });
      out[saved.result] += 1;
      if (saved.id) out.ids.push(saved.id);
    } catch (error) { out.failed += 1; console.error('Photo import', error?.code || error?.message || error); }
  }
  return { ...out, nextPageToken: page.nextPageToken || null };
}

// ---------- 응답 모양 ----------
const publicPhoto = r => ({ id: r.id, title: r.title, takenAt: r.taken_at, createdAt: r.created_at, source: r.source, size: r.file_size });
const albumUrl = token => (token ? `https://ekodi.kr/photos/a/${token}` : null);
const newToken = () => crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 16);

async function handlePublic(request, env, path) {
  const m = path.match(new RegExp(`^/public/([0-9a-f]{48})(?:/(${UUID})/(thumb|full))?$`));
  if (!m) return fail('앨범을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  if (request.method !== 'GET') return fail('허용되지 않은 요청입니다.', 'METHOD_NOT_ALLOWED', 405);
  await ensurePhotosSchema(env.DB);
  const album = await env.DB.prepare('SELECT * FROM photo_albums WHERE share_token=? AND consent_at IS NOT NULL').bind(m[1]).first();
  if (!album) return fail('공유가 끝났거나 없는 앨범입니다.', 'NOT_FOUND', 404);
  if (!m[2]) {
    const rows = (await env.DB.prepare("SELECT p.* FROM photo_album_items i JOIN photo_items p ON p.id=i.photo_id WHERE i.album_id=? AND p.state='ready' ORDER BY COALESCE(p.taken_at,p.created_at), p.id LIMIT 2000").bind(album.id).all()).results || [];
    // 공개 화면에는 파일 이름·올린 사람을 내보내지 않는다.
    return json({ ok: true, album: { title: album.title }, photos: rows.map(r => ({ id: r.id, takenAt: r.taken_at })) });
  }
  const row = await env.DB.prepare("SELECT p.* FROM photo_album_items i JOIN photo_items p ON p.id=i.photo_id WHERE i.album_id=? AND p.id=? AND p.state='ready'").bind(album.id, m[2]).first();
  if (!row) return fail('사진을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  return imageResponse(env, row, m[3], 'private, max-age=300');
}

export async function handlePhotos(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== PHOTOS_PREFIX && !url.pathname.startsWith(`${PHOTOS_PREFIX}/`)) return null;
  const origin = request.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) return fail('허용되지 않은 요청입니다.', 'ORIGIN_DENIED', 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  const db = env.DB;
  if (!db) return fail('데이터베이스가 연결되지 않았습니다.', 'DB_UNAVAILABLE', 503);
  const path = url.pathname.slice(PHOTOS_PREFIX.length) || '/';
  if (path.startsWith('/public/')) return handlePublic(request, env, path);

  if (delegatedClientFromClaims(bearerTokenClaims(request)).kind === 'delegated') return fail('외부 AI 연결로는 사진을 볼 수 없습니다.', 'DELEGATED_TOKEN_DENIED', 403);
  const actor = await mailActor(request, env);
  if (!actor) return fail('로그인이 필요합니다.', 'AUTH_REQUIRED', 401);
  if (mailHubDenied(actor, env)) return fail('에코디사진 관리는 최고관리자 전용입니다.', MAIL_HUB_DENIED_CODE, 403);
  await ensurePhotosSchema(db);
  const keys = personKeysOf(actor);
  const own = inList(keys);
  const method = request.method;

  if (method === 'GET' && path === '/') {
    const [stats, albums, accounts] = await Promise.all([
      db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(file_size),0) AS bytes FROM photo_items WHERE owner_key IN (${own}) AND state='ready'`).bind(...keys).first(),
      db.prepare(`SELECT a.*,(SELECT COUNT(*) FROM photo_album_items i WHERE i.album_id=a.id) AS n FROM photo_albums a WHERE a.owner_key IN (${own}) ORDER BY a.updated_at DESC LIMIT ${MAX_ALBUMS}`).bind(...keys).all(),
      gmailAccounts(db, keys),
    ]);
    return json({ ok: true, me: actor.email, stats: { count: Number(stats?.n || 0), bytes: Number(stats?.bytes || 0) },
      albums: (albums.results || []).map(a => ({ id: a.id, title: a.title, count: Number(a.n), shareUrl: albumUrl(a.share_token) })),
      accounts: accounts.map(a => ({ id: Number(a.id), email: a.email_address, connected: a.connection_status === 'connected', photosScope: hasGooglePhotosScope(a.granted_scopes) })) });
  }
  if (method === 'GET' && path === '/items') {
    const offset = Math.max(0, Math.min(100000, Number(url.searchParams.get('offset')) || 0));
    const album = clean(url.searchParams.get('album'), 40);
    const rows = album
      ? await db.prepare(`SELECT p.* FROM photo_album_items i JOIN photo_items p ON p.id=i.photo_id WHERE i.album_id=? AND p.owner_key IN (${own}) AND p.state='ready' ORDER BY COALESCE(p.taken_at,p.created_at) DESC, p.id LIMIT ? OFFSET ?`).bind(album, ...keys, PAGE_SIZE + 1, offset).all()
      : await db.prepare(`SELECT * FROM photo_items WHERE owner_key IN (${own}) AND state='ready' ORDER BY COALESCE(taken_at,created_at) DESC, id LIMIT ? OFFSET ?`).bind(...keys, PAGE_SIZE + 1, offset).all();
    const list = rows.results || [];
    return json({ ok: true, photos: list.slice(0, PAGE_SIZE).map(publicPhoto), nextOffset: list.length > PAGE_SIZE ? offset + PAGE_SIZE : null });
  }
  const image = path.match(new RegExp(`^/items/(${UUID})/(thumb|full)$`));
  if (method === 'GET' && image) {
    const row = await db.prepare(`SELECT * FROM photo_items WHERE id=? AND owner_key IN (${own}) AND state='ready'`).bind(image[1], ...keys).first();
    return row ? imageResponse(env, row, image[2], 'private, no-store') : fail('사진을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  }
  if (method === 'POST' && path === '/upload') {
    if (Number(request.headers.get('content-length') || 0) > MAX_UPLOAD_BYTES + MAX_THUMB_BYTES + 65536) return fail('사진 한 장은 1.7MB까지 올릴 수 있습니다.', 'FILE_TOO_LARGE', 413);
    let form; try { form = await request.formData(); } catch { return fail('사진 파일을 읽지 못했습니다.', 'INVALID_FORM'); }
    const file = form.get('file'), small = form.get('thumb');
    if (!file?.arrayBuffer || !file.size) return fail('사진을 선택해 주세요.', 'FILE_REQUIRED');
    if (file.size > MAX_UPLOAD_BYTES) return fail('사진 한 장은 1.7MB까지 올릴 수 있습니다.', 'FILE_TOO_LARGE', 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const thumb = small?.arrayBuffer && small.size <= MAX_THUMB_BYTES ? new Uint8Array(await small.arrayBuffer()) : null;
    if (!isJpeg(bytes) || (thumb && !isJpeg(thumb))) return fail('이 사진 형식은 올릴 수 없습니다.', 'UNSUPPORTED_IMAGE', 415);
    try {
      const saved = await savePhoto(env, { ownerKey: actor.userId, keys, source: 'upload', sourceRef: await sha256Hex(bytes), title: form.get('name'), takenAt: isoOrNull(form.get('takenAt')), bytes, thumb });
      return json({ ok: true, ...saved }, saved.result === 'added' ? 201 : 200);
    } catch (error) {
      if (error?.message === 'NOT_JPEG') return fail('사진 파일이 손상되어 올릴 수 없습니다.', 'UNSUPPORTED_IMAGE', 415);
      console.error('Photo upload', error?.code || error?.message || error);
      return fail('사진 저장소에 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'STORAGE_FAILED', 502);
    }
  }
  if (method === 'POST' && path === '/delete') {
    const ids = [...new Set((await readJson(request))?.ids || [])].map(String).filter(v => new RegExp(`^${UUID}$`).test(v)).slice(0, 20);
    if (!ids.length) return fail('지울 사진을 선택해 주세요.', 'IDS_REQUIRED');
    const rows = (await db.prepare(`SELECT * FROM photo_items WHERE id IN (${inList(ids)}) AND owner_key IN (${own}) AND state='ready'`).bind(...ids, ...keys).all()).results || [];
    let deleted = 0, failed = 0;
    for (const row of rows) {
      try {
        try { await storageCall(env, '/delete-file', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fileId: row.file_id }) }); }
        catch (error) { if (error.status !== 404) throw error; }
        await bucket(env)?.delete?.(thumbKey(row.id)).catch(() => {});
        await db.batch([db.prepare('DELETE FROM photo_album_items WHERE photo_id=?').bind(row.id), db.prepare('DELETE FROM photo_items WHERE id=?').bind(row.id)]);
        deleted += 1;
      } catch (error) { failed += 1; console.error('Photo delete', error?.code || error?.message || error); }
    }
    return json({ ok: failed === 0, deleted, failed });
  }

  // 앨범
  if (method === 'POST' && path === '/albums') {
    const title = clean((await readJson(request))?.title, 60);
    if (!title) return fail('앨범 이름을 입력해 주세요.', 'TITLE_REQUIRED');
    const count = await db.prepare(`SELECT COUNT(*) AS n FROM photo_albums WHERE owner_key IN (${own})`).bind(...keys).first();
    if (Number(count?.n) >= MAX_ALBUMS) return fail('앨범은 500개까지 만들 수 있습니다.', 'ALBUM_LIMIT', 409);
    const id = crypto.randomUUID(), now = new Date().toISOString();
    await db.prepare('INSERT INTO photo_albums (id,owner_key,title,created_at,updated_at) VALUES (?,?,?,?,?)').bind(id, actor.userId, title, now, now).run();
    return json({ ok: true, id }, 201);
  }
  const albumPath = path.match(new RegExp(`^/albums/(${UUID})(?:/(items|share))?$`));
  if (albumPath) {
    const album = await db.prepare(`SELECT * FROM photo_albums WHERE id=? AND owner_key IN (${own})`).bind(albumPath[1], ...keys).first();
    if (!album) return fail('앨범을 찾을 수 없습니다.', 'NOT_FOUND', 404);
    const now = new Date().toISOString();
    if (!albumPath[2] && method === 'PUT') {
      const title = clean((await readJson(request))?.title, 60);
      if (!title) return fail('앨범 이름을 입력해 주세요.', 'TITLE_REQUIRED');
      await db.prepare('UPDATE photo_albums SET title=?,updated_at=? WHERE id=?').bind(title, now, album.id).run();
      return json({ ok: true });
    }
    if (!albumPath[2] && method === 'DELETE') {
      await db.batch([db.prepare('DELETE FROM photo_album_items WHERE album_id=?').bind(album.id), db.prepare('DELETE FROM photo_albums WHERE id=?').bind(album.id)]);
      return json({ ok: true });
    }
    if (albumPath[2] === 'items' && (method === 'POST' || method === 'DELETE')) {
      const ids = [...new Set((await readJson(request))?.ids || [])].map(String).filter(v => new RegExp(`^${UUID}$`).test(v)).slice(0, 60);
      if (!ids.length) return fail('사진을 선택해 주세요.', 'IDS_REQUIRED');
      const change = method === 'POST'
        ? db.prepare(`INSERT OR IGNORE INTO photo_album_items (album_id,photo_id,added_at) SELECT ?,id,? FROM photo_items WHERE id IN (${inList(ids)}) AND owner_key IN (${own}) AND state='ready'`).bind(album.id, now, ...ids, ...keys)
        : db.prepare(`DELETE FROM photo_album_items WHERE album_id=? AND photo_id IN (${inList(ids)})`).bind(album.id, ...ids);
      const [done] = await db.batch([change, db.prepare('UPDATE photo_albums SET updated_at=? WHERE id=?').bind(now, album.id)]);
      return json({ ok: true, changed: Number(done?.meta?.changes || 0), shared: Boolean(album.share_token) });
    }
    if (albumPath[2] === 'share' && method === 'POST') {
      if ((await readJson(request))?.consent !== true) return fail('사진 속 사람(어린이는 보호자)의 공개 동의를 확인해 주세요.', 'CONSENT_REQUIRED');
      const token = album.share_token || newToken();
      await db.prepare('UPDATE photo_albums SET share_token=?,consent_at=?,updated_at=? WHERE id=?').bind(token, now, now, album.id).run();
      return json({ ok: true, shareUrl: albumUrl(token) });
    }
    if (albumPath[2] === 'share' && method === 'DELETE') {
      await db.prepare('UPDATE photo_albums SET share_token=NULL,consent_at=NULL,updated_at=? WHERE id=?').bind(now, album.id).run();
      return json({ ok: true });
    }
  }

  // 구글 포토에서 고르기
  if (method === 'POST' && path === '/import') {
    const accountId = Number((await readJson(request))?.accountId);
    const account = (await gmailAccounts(db, keys)).find(a => Number(a.id) === accountId);
    if (!account) return fail('구글 계정을 선택해 주세요.', 'ACCOUNT_NOT_FOUND', 404);
    try {
      const token = await photosAccess(env, account);
      const session = await pickerFetch(token, '/sessions', { method: 'POST', body: '{}' });
      const now = new Date();
      await db.batch([
        db.prepare('DELETE FROM photo_picker_sessions WHERE expires_at<?').bind(now.toISOString()),
        db.prepare('INSERT INTO photo_picker_sessions (id,owner_key,account_id,expires_at,created_at) VALUES (?,?,?,?,?)').bind(String(session.id), actor.userId, accountId, isoOrNull(session.expireTime) || new Date(now.getTime() + 3600000).toISOString(), now.toISOString()),
      ]);
      return json({ ok: true, sessionId: session.id, pickerUri: `${String(session.pickerUri).replace(/\/$/, '')}/autoclose` }, 201);
    } catch (error) { return googleFailure(error); }
  }
  const sessionPath = path.match(/^\/import\/([A-Za-z0-9_-]{6,200})$/);
  if (sessionPath && (method === 'GET' || method === 'POST')) {
    const session = await db.prepare(`SELECT * FROM photo_picker_sessions WHERE id=? AND owner_key IN (${own}) AND expires_at>?`).bind(sessionPath[1], ...keys, new Date().toISOString()).first();
    if (!session) return fail('고르기 시간이 지났습니다. 다시 시작해 주세요.', 'SESSION_EXPIRED', 410);
    const account = (await gmailAccounts(db, keys)).find(a => Number(a.id) === Number(session.account_id));
    if (!account) return fail('구글 계정을 찾을 수 없습니다.', 'ACCOUNT_NOT_FOUND', 404);
    try {
      const token = await photosAccess(env, account);
      if (method === 'GET') return json({ ok: true, ready: Boolean((await pickerFetch(token, `/sessions/${encodeURIComponent(session.id)}`)).mediaItemsSet) });
      const { nextPageToken, ...batch } = await importBatch(env, { token, session, ownerKey: actor.userId, keys });
      if (nextPageToken) await db.prepare('UPDATE photo_picker_sessions SET page_token=? WHERE id=?').bind(nextPageToken, session.id).run();
      else {
        await db.prepare('DELETE FROM photo_picker_sessions WHERE id=?').bind(session.id).run();
        await pickerFetch(token, `/sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' }).catch(() => {});
      }
      return json({ ok: true, ...batch, done: !nextPageToken });
    } catch (error) { return googleFailure(error); }
  }
  return fail('요청한 기능을 찾을 수 없습니다.', 'NOT_FOUND', 404);
}
