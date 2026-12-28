import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handlePhotos, stripJpegMetadata, ensurePhotosSchema, MAX_UPLOAD_BYTES, MAX_THUMB_BYTES } from '../ekodi-photos.js';
import { encryptMailCredential } from '../mail-credential-vault.js';
import { scopesForCapability, GOOGLE_PHOTOS_PICKER_SCOPE } from '../mail-google-adapter.js';
import { isReservedPlatformRoot } from '../platform-route-registry.js';
import platformEntry from '../platform-router-entry-worker.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
function d1() {
  const db = new DatabaseSync(':memory:');
  const st = (sql, args = []) => ({ bind: (...v) => st(sql, v), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }) });
  return { raw: db, prepare: sql => st(sql), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
const seg = (m, text) => { const b = Buffer.from(text); return Buffer.concat([Buffer.from([0xff, m, (b.length + 2) >> 8, (b.length + 2) & 255]), b]); };
const jpeg = tag => new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, 'JFIF'), seg(0xe1, 'Exif GPS-SECRET'), seg(0xdb, 'table'), Buffer.from([0xff, 0xda, 0, 2]), Buffer.from(tag), Buffer.from([0xff, 0xd9])]));

async function setup(t, { scopes = `email ${GOOGLE_PHOTOS_PICKER_SCOPE}`, storageFails = false } = {}) {
  const DB = d1(), files = new Map(), thumbs = new Map(), calls = [];
  const env = { DB, MAIL_CREDENTIAL_KEY: 'k'.repeat(48), MAIL_GOOGLE_CLIENT_ID: 'id', MAIL_GOOGLE_CLIENT_SECRET: 'secret', MY_SUPABASE_URL: 'https://sb.test', MY_SUPABASE_PUBLISHABLE_KEY: 'pk',
    WORKSPACE_DOCUMENT_FILES: { put: async (k, v) => { thumbs.set(k, v); }, get: async k => (thumbs.has(k) ? { body: thumbs.get(k) } : null), delete: async k => { thumbs.delete(k); } },
    STORAGE: { fetch: async req => {
      const p = new URL(req.url).pathname;
      if (storageFails) return new Response('{}', { status: 502 });
      if (p.endsWith('/records')) { const b = await req.json(); assert.equal(b.storageRoute, 'media'); const id = `f${files.size + 1}`; files.set(id, Buffer.from(b.contentBase64, 'base64')); return Response.json({ ok: true, file: { id } }, { status: 201 }); }
      if (p.endsWith('/delete-file')) { files.delete((await req.json()).fileId); return Response.json({ ok: true }); }
      const f = files.get(p.split('/').pop()); return f ? new Response(f) : new Response('{}', { status: 404 });
    } } };
  await ensurePhotosSchema(DB);
  DB.raw.exec(`CREATE TABLE mail_accounts (id INTEGER PRIMARY KEY, email_address TEXT, provider TEXT, owner_type TEXT, owner_key TEXT, enabled INTEGER, connection_status TEXT, credential_ref TEXT, last_error TEXT, updated_at TEXT, created_by_email TEXT);
    CREATE TABLE mail_credentials (id TEXT, account_id INTEGER, credential_ciphertext TEXT, credential_iv TEXT, scopes TEXT, last_refreshed_at TEXT, updated_at TEXT);
    INSERT INTO mail_accounts VALUES (7,'topmaster.joseph@gmail.com','gmail','person','u1',1,'connected','c','','','topmaster.joseph@gmail.com');`);
  const enc = await encryptMailCredential(env, { refreshToken: 'r' });
  DB.raw.prepare('INSERT INTO mail_credentials VALUES (?,?,?,?,?,?,?)').run('c', 7, enc.ciphertext, enc.iv, scopes, '', '');
  const google = { ready: true, disabled: false, pages: [{ mediaItems: [
    { id: 'g1', type: 'PHOTO', createTime: '2026-12-25T01:00:00Z', mediaFile: { baseUrl: 'https://lh3.googleusercontent.com/g1', mimeType: 'image/jpeg', filename: 'a.jpg' } },
    { id: 'g2', type: 'VIDEO', mediaFile: { baseUrl: 'https://lh3.googleusercontent.com/g2', mimeType: 'video/mp4' } },
    { id: 'bad', type: 'PHOTO', mediaFile: { baseUrl: 'https://evil.example/x', mimeType: 'image/jpeg' } }], nextPageToken: 'p2' },
  { mediaItems: [{ id: 'g3', type: 'PHOTO', mediaFile: { baseUrl: 'https://lh3.googleusercontent.com/g3', mimeType: 'image/jpeg' } }] }] };
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const u = new URL(input.url || input); calls.push({ url: u.href, method: init.method || 'GET', auth: new Headers(init.headers).get('authorization') });
    const who = new Headers(init.headers || input.headers).get('authorization') || '';
    if (u.host === 'renzehysxirjilvdxacv.supabase.co') { if (u.pathname.endsWith('/user')) { const id = who.includes('other') ? 'u2' : 'u1'; return Response.json({ id, email: id === 'u1' ? 'topmaster.joseph@gmail.com' : 'member@example.com', email_confirmed_at: 'x' }); } return Response.json([]); }
    if (u.host === 'oauth2.googleapis.com') return Response.json({ access_token: 'gtoken' });
    if (u.host === 'photospicker.googleapis.com') {
      if (google.disabled) return Response.json({ error: { message: 'API has not been used in project', details: [{ reason: 'SERVICE_DISABLED' }] } }, { status: 403 });
      if (u.pathname === '/v1/sessions') return Response.json({ id: 'session-1', pickerUri: 'https://photos.google.com/picker/x', expireTime: new Date(Date.now() + 9e5).toISOString() });
      if (u.pathname.startsWith('/v1/sessions/')) return Response.json({ mediaItemsSet: google.ready });
      return Response.json(google.pages[u.searchParams.get('pageToken') === 'p2' ? 1 : 0]);
    }
    if (u.host === 'lh3.googleusercontent.com') return new Response(jpeg(u.pathname.slice(1, 3)));
    throw new Error('unexpected ' + u.host);
  });
  const api = async (path, method = 'GET', body, token = 'owner', extra = {}) => {
    const form = body instanceof FormData;
    return handlePhotos(new Request('https://ekodi.kr/api/photos' + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra }, ...(body ? { body: form ? body : JSON.stringify(body) } : {}) }), env);
  };
  const upload = tag => { const f = new FormData(); f.set('file', new Blob([jpeg(tag)]), 'p.jpg'); f.set('thumb', new Blob([jpeg('t')]), 't.jpg'); f.set('name', 'KakaoTalk.jpg'); return api('/upload', 'POST', f); };
  return { env, api, upload, files, thumbs, calls, google };
}

test('location metadata is removed and pixels are kept', () => {
  const out = Buffer.from(stripJpegMetadata(jpeg('PIXELS')));
  assert.equal(out.includes('GPS-SECRET'), false); assert.equal(out.includes('PIXELS'), true); assert.equal(out.includes('table'), true);
  assert.throws(() => stripJpegMetadata(new Uint8Array(Buffer.from('<svg onload=x>'))));
  assert.throws(() => stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1])));
});
test('management needs the super administrator; foreign origins are refused', async t => {
  const { api } = await setup(t);
  assert.equal((await api('/', 'GET', null, '')).status, 401);
  assert.equal((await api('/', 'GET', null, 'other')).status, 403);
  assert.equal((await api('/', 'GET', null, 'owner', { origin: 'https://evil.example' })).status, 403);
  const me = await (await api('/')).json(); assert.equal(me.accounts[0].photosScope, true); assert.equal(me.stats.count, 0);
});
test('upload stores one clean copy, dedupes, lists, deletes only the EKODI copy', async t => {
  const { api, upload, files, thumbs, calls } = await setup(t);
  const first = await upload('A'); assert.equal(first.status, 201); const { id } = await first.json();
  assert.equal((await (await upload('A')).json()).result, 'duplicate'); assert.equal(files.size, 1);
  assert.equal([...files.values()][0].includes('GPS-SECRET'), false);
  assert.equal((await (await api('/items')).json()).photos.length, 1);
  assert.equal((await api(`/items/${id}/thumb`)).headers.get('content-type'), 'image/jpeg');
  assert.equal((await (await api('/delete', 'POST', { ids: [id] })).json()).deleted, 1);
  assert.equal(files.size, 0); assert.equal(thumbs.size, 0);
  assert.equal(calls.some(c => c.url.includes('photospicker') || c.url.includes('photoslibrary')), false);
});
test('failed storage leaves nothing behind and says so', async t => {
  const { env, upload, files } = await setup(t, { storageFails: true });
  assert.equal((await upload('A')).status, 502); assert.equal(files.size, 0);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM photo_items').get().n, 0);
});
test('Google picker import: chosen photos only, pages, videos skipped, token never leaves Google', async t => {
  const { api, files, calls, google } = await setup(t);
  const start = await (await api('/import', 'POST', { accountId: 7 })).json();
  assert.equal(start.pickerUri, 'https://photos.google.com/picker/x/autoclose');
  google.ready = false; assert.equal((await (await api('/import/session-1')).json()).ready, false);
  const one = await (await api('/import/session-1', 'POST')).json();
  assert.deepEqual([one.added, one.skippedVideo, one.failed, one.done], [1, 1, 1, false]);
  const two = await (await api('/import/session-1', 'POST')).json(); assert.deepEqual([two.added, two.done], [1, true]);
  assert.equal(files.size, 2); assert.equal((await api('/import/session-1', 'POST')).status, 410);
  assert.equal(calls.some(c => c.url.includes('evil.example')), false);
  await api('/import', 'POST', { accountId: 7 }); assert.equal((await (await api('/import/session-1', 'POST')).json()).duplicate, 1);
  assert.equal(files.size, 2);
});
test('missing permission and switched-off Google API give their own guidance', async t => {
  const a = await setup(t, { scopes: 'email' });
  const denied = await a.api('/import', 'POST', { accountId: 7 }); assert.equal(denied.status, 409); assert.equal((await denied.json()).code, 'PHOTOS_SCOPE_REQUIRED');
  t.mock.restoreAll();
  const b = await setup(t); b.google.disabled = true;
  assert.equal((await (await b.api('/import', 'POST', { accountId: 7 })).json()).code, 'PHOTOS_API_DISABLED');
  assert.equal((await b.api('/import', 'POST', { accountId: 99 })).status, 404);
});
test('albums are private until consent, expose only their own photos, and close at once', async t => {
  const { api, upload } = await setup(t);
  const a = (await (await upload('A')).json()).id, b = (await (await upload('B')).json()).id;
  const album = (await (await api('/albums', 'POST', { title: '토요모임' })).json()).id;
  assert.equal((await (await api(`/albums/${album}/items`, 'POST', { ids: [a] })).json()).changed, 1);
  assert.equal((await api(`/albums/${album}/share`, 'POST', {})).status, 400);
  const { shareUrl } = await (await api(`/albums/${album}/share`, 'POST', { consent: true })).json();
  const token = shareUrl.match(/^https:\/\/ekodi\.kr\/photos\/a\/([0-9a-f]{48})$/)[1];
  const pub = await (await api(`/public/${token}`, 'GET', null, '')).json();
  assert.deepEqual(pub.photos.map(p => p.id), [a]); assert.doesNotMatch(JSON.stringify(pub), /KakaoTalk|topmaster|u1/);
  assert.equal((await api(`/public/${token}/${a}/full`, 'GET', null, '')).status, 200);
  assert.equal((await api(`/public/${token}/${b}/full`, 'GET', null, '')).status, 404);
  assert.equal((await api(`/public/${token}`, 'POST', {}, '')).status, 405);
  await api(`/albums/${album}/share`, 'DELETE');
  assert.equal((await api(`/public/${token}`, 'GET', null, '')).status, 404); assert.equal((await api(`/public/${token}/${a}/thumb`, 'GET', null, '')).status, 404);
  await api(`/albums/${album}`, 'DELETE'); assert.equal((await (await api('/items')).json()).photos.length, 2);
});
test('least-privilege Google scope, reserved address and routes', async () => {
  assert.deepEqual(scopesForCapability('photos').filter(s => s.startsWith('https')), [GOOGLE_PHOTOS_PICKER_SCOPE]);
  assert.equal(isReservedPlatformRoot('photos'), true); const edge = Number(eval(read('security-edge.js').match(/MAX_MUTATION_BODY_BYTES = ([\d* ]+);/)[1])); assert.ok(MAX_UPLOAD_BYTES + MAX_THUMB_BYTES + 65536 < edge, 'one upload fits the shared API body limit');
  let seen = '';
  const env = { ENVIRONMENT: 'test', MY: { fetch: async r => { seen = new URL(r.url).pathname; return new Response('<!doctype html>ok', { headers: { 'content-type': 'text/html' } }); } } };
  const get = p => platformEntry.fetch(new Request('https://ekodi.kr' + p), env, {});
  const page = await get('/photos'); assert.equal(page.status, 200); assert.equal(seen, '/my/photos/'); assert.match(page.headers.get('x-robots-tag'), /noindex/);
  await get('/photos/a/' + 'a'.repeat(48)); assert.equal(seen, '/my/photos/album');
  // ekodi.kr/photo 는 문화예술 '에코디포토'의 주소다. 가로채지 않는다.
  seen = ''; await get('/photo').catch(() => {}); assert.equal(seen.startsWith('/my/photos'), false);
  assert.equal((await get('/my/photos/?google=connected')).headers.get('location'), 'https://ekodi.kr/photos?google=connected');
});
test('migration equals the runtime schema', () => {
  const src = read('ekodi-photos.js'), sql = read('migrations/202612280010_photo_platform.sql');
  for (const m of sql.matchAll(/CREATE [^;]+(?=;)/g)) assert.ok(src.includes(m[0]), m[0].slice(0, 60));
});
test('photo screens paint their own light surface over the dark workspace shell', () => {
  // 2026-12-28 소유자 휴대폰 캡처: 공통 셸이 바탕을 #071522 로 칠해 글자가 보이지 않았다.
  const css = read('my/photos/styles.css');
  assert.match(css, /html:has\(body\.my-subpage:is\(\[data-ekodi-feature=photo-platform\],\[data-ekodi-feature=photo-album\]\)\)\{background:#f7f8f3!important;color-scheme:light\}/);
  assert.match(css, /body\.my-subpage\[data-ekodi-ui=USER\]:is\([^)]+\)\{background:#f7f8f3!important;color:#172033!important\}/);
  assert.match(css, /\.ph-grid \.ph-open img\{width:100%!important;height:100%!important/);
  assert.match(css, /\.ph-grid \.ph-open\{position:absolute!important;inset:0/);
});
test('uploading shows a fixed progress notice that always clears', () => {
  const app = read('my/photos/app.js');
  assert.match(read('my/photos/index.html'), /id="working"[^>]*role="status"[^>]*hidden/);
  assert.match(app, /working\(`업로드 중 · \$\{files\.length\}장 중/);
  assert.match(app, /finally\{busy=false;working\(''\)\}/);
  assert.match(read('my/photos/styles.css'), /\.ph-working\{position:fixed/);
});
