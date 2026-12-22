import test from 'node:test';
import assert from 'node:assert/strict';
import { handleStorageGateway } from '../storage-gateway.js';

const localEnv = { DB: { prepare() { throw new Error('should not reach DB'); } }, STORAGE_CREDENTIAL_KEY: 'k', GOOGLE_DRIVE_CLIENT_SECRET: 's', EKODI_STORAGE_GATEWAY_KEY: 'gate-key' };
const req = (host, path, headers = {}) => new Request(`https://${host}/api/storage/v1/docs/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ fileId: 'abcdefgh123' }) });

test('Google Doc endpoints refuse public callers without the gateway key', async () => {
  for (const path of ['upsert', 'export', 'ensure']) {
    const res = await handleStorageGateway(req('public.example.org', path), localEnv);
    assert.equal(res.status, 401, path);
  }
});

test('Google Doc endpoints are reachable for the private service binding and fail closed on bad input', async () => {
  const res = await handleStorageGateway(req('storage.internal', 'upsert'), localEnv);
  const data = await res.json();
  assert.equal(res.status, 400, JSON.stringify(data));
  assert.equal(data.code, 'CANONICAL_STORAGE_ROUTE_REQUIRED');
});

// docs/ensure: one EKODI-created document per record type, against an in-memory Drive that enforces drive.file.
async function driveFixture() {
  const b64 = u => Buffer.from(u).toString('base64url');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('k')), 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify({ refreshToken: 'r' }))));
  const row = { drive_id: 'DRIVE', drive_name: 'EKODI', credential_iv: b64(iv), credential_ciphertext: b64(ct) };
  const env = { DB: { prepare: sql => ({ first: async () => row, bind: () => ({ first: async () => ({ service_key: 'church', folder_name: '02_CHURCH', folder_id: 'folder_church' }) }) }) }, STORAGE_CREDENTIAL_KEY: 'k', GOOGLE_DRIVE_CLIENT_SECRET: 's', GOOGLE_DRIVE_CLIENT_ID: 'c', STORAGE_PRIMARY_SHARED_DRIVE_ID: 'DRIVE' };
  const files = [{ id: 'foreign_doc_1', name: 'other app', text: 'secret', own: false, props: {} }]; let n = 0, raceOnce = false;
  const fetchImpl = async (input, init = {}) => {
    const u = new URL(String(input)), id = decodeURIComponent(u.pathname.split('/')[4] || '');
    if (u.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'a' });
    if (u.pathname.startsWith('/upload/')) {
      const body = Buffer.from(init.body).toString(); const meta = JSON.parse(body.split('\r\n\r\n')[1].split('\r\n--')[0]);
      if (raceOnce) { raceOnce = false; files.push({ id: 'racing_doc_0', name: meta.name, text: 'first', own: true, props: meta.appProperties }); }
      const f = { id: `created_doc_${++n}`, name: meta.name, own: true, props: meta.appProperties, parent: meta.parents[0], text: body.split('\r\n\r\n')[2].split('\r\n--')[0] }; files.push(f); return Response.json({ id: f.id });
    }
    if (!id) { assert.equal(u.searchParams.get('driveId'), 'DRIVE'); const v = /value='([^']+)'/.exec(u.searchParams.get('q'))[1]; return Response.json({ files: files.filter(f => f.own && f.props.ekodiRecordType === v).map(f => ({ id: f.id, createdTime: f.c, modifiedTime: f.m })) }); }
    const f = files.find(x => x.id === id); if (!f) return Response.json({}, { status: 404 });
    if (init.method === 'PATCH') { assert.equal(init.body, '{"trashed":true}'); files.splice(files.indexOf(f), 1); return Response.json({ id: f.id }); }
    if (init.method === 'DELETE') { files.splice(files.indexOf(f), 1); return new Response(null, { status: 204 }); }
    if (u.pathname.endsWith('/export')) return f.own ? new Response(f.text) : Response.json({}, { status: 403 });
    return Response.json({ id: f.id, driveId: 'DRIVE', mimeType: 'application/vnd.google-apps.document', name: f.name, modifiedTime: 't' });
  };
  return { env, files, race: () => { raceOnce = true; }, fetchImpl };
}
const call = async (env, path, body) => { const r = await handleStorageGateway(new Request(`https://storage.internal/api/storage/v1/docs/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), env); return { status: r.status, data: await r.json() }; };
test('docs/ensure creates once, then follows edits; a document made by another app stays unreadable', async t => {
  const f = await driveFixture(); t.mock.method(globalThis, 'fetch', f.fetchImpl);
  const base = { storageRoute: 'church', recordType: 'church-christmas-message-2026', title: '원본' };
  assert.equal((await call(f.env, 'export', { fileId: 'foreign_doc_1' })).data.code, 'CANONICAL_STORAGE_DOC_EXPORT_403');
  assert.equal((await call(f.env, 'ensure', { ...base, text: '' })).data.code, 'CANONICAL_STORAGE_DOC_NOT_CREATED');
  const a = await call(f.env, 'ensure', { ...base, text: '처음 글' }); assert.equal(a.status, 200, JSON.stringify(a)); assert.equal(a.data.created, true); assert.equal(a.data.text, '처음 글');
  assert.equal(f.files.at(-1).parent, 'folder_church'); f.files.at(-1).text = '고친 글';
  const b = await call(f.env, 'ensure', { ...base, text: '처음 글' }); assert.equal(b.data.created, false); assert.equal(b.data.text, '고친 글'); assert.equal(f.files.length, 2);
  assert.equal((await call(f.env, 'ensure', { ...base, recordType: "x' or 1" })).status, 400);
});
test('docs/ensure settles on one document when two first requests race', async t => {
  const f = await driveFixture(); t.mock.method(globalThis, 'fetch', f.fetchImpl); f.race();
  const r = await call(f.env, 'ensure', { storageRoute: 'church', recordType: 'church-christmas-message-2026', title: '원본', text: '둘째' });
  assert.equal(r.data.id, 'racing_doc_0'); assert.equal(r.data.created, false); assert.equal(f.files.filter(x => x.own).length, 1);
});
test('docs/ensure trashes only never-edited duplicates and keeps following the oldest', async t => {
  const f = await driveFixture(); t.mock.method(globalThis, 'fetch', f.fetchImpl);
  const props = { ekodiRecordType: 'church-christmas-message-2026' }, own = true, c = '2026-12-22T16:41:31Z';
  f.files.push({ id: 'oldest_doc', name: 'a', text: '원본', own, props, c, m: '2026-12-22T18:00:00Z' }, { id: 'twin_untouched', name: 'a', text: '원본', own, props, c: '2026-12-22T16:41:39Z', m: '2026-12-22T16:41:41Z' }, { id: 'twin_edited_', name: 'a', text: '고침', own, props, c: '2026-12-22T16:41:40Z', m: '2026-12-22T17:30:00Z' });
  const r = await call(f.env, 'ensure', { storageRoute: 'church', recordType: 'church-christmas-message-2026', title: '원본', text: '' });
  assert.equal(r.data.id, 'oldest_doc'); assert.deepEqual(f.files.filter(x => x.own).map(x => x.id), ['oldest_doc', 'twin_edited_']);
});
