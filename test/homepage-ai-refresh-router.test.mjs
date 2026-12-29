import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../platform-router-entry-worker.js';

test('main router forwards POST /hp-xxxxxxxx/ai-refresh to Operating Space with the owner token, nothing else', async () => {
  let seen = null;
  const env = { SPACE: { fetch: async (r) => { seen = { method: r.method, path: new URL(r.url).pathname, auth: r.headers.get('authorization') }; return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }); } } };
  const r = await worker.fetch(new Request('https://ekodi.kr/hp-177806ec/ai-refresh', { method: 'POST', headers: { authorization: 'Bearer a.b.c', origin: 'https://ekodi.kr' } }), env, { waitUntil() {}, passThroughOnException() {} });
  assert.equal(r.status, 200);
  assert.deepEqual(seen, { method: 'POST', path: '/hp-177806ec/ai-refresh', auth: 'Bearer a.b.c' });
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const src = await readFile(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(src, /const HOMEPAGE_AI_REFRESH_PATH=\/\^\\\/hp-\[a-z0-9\]\{8\}\\\/ai-refresh\$\/;/);
  assert.match(src, /if\(request\.method==='POST'&&HOMEPAGE_AI_REFRESH_PATH\.test\(url\.pathname\)\)/);
});
