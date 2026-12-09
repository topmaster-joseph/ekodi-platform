import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// 2026-12-09 owner report: the login screen sat on "로그인 화면을 불러오는 중" on mobile. Edge logs showed no
// identity-api request at all at that moment — the phone was still downloading supabase-js as an on-demand,
// unpinned jsDelivr build (one path waited 6 s, then 6 s more on esm.sh). It is now pinned and served from ekodi.kr.
const dir = new URL('../auth-site/', import.meta.url);
const VERSION = '2.120.0';

test('every auth module loads the pinned self-hosted supabase-js first', () => {
  for (const f of readdirSync(dir).filter(n => n.endsWith('.js') && n !== 'auth-supabase.js')) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /supabase-js@2\/\+esm|esm\.sh\/@supabase/, `${f} still loads an unpinned CDN build`);
    const cdn = [...src.matchAll(/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@([\d.]+)/g)];
    for (const m of cdn) assert.equal(m[1], VERSION, `${f}: CDN fallback must be the same pinned version`);
  }
  const client = readFileSync(new URL('client-auth.js', dir), 'utf8');
  assert.match(client, new RegExp(`import\\('\\./auth-supabase\\.js\\?v=${VERSION.replaceAll('.', '\\.')}'\\),6000,'supabase_cdn_timeout'`));
});

test('the bundle is a working supabase-js ESM build', async () => {
  const mod = await import(new URL('auth-supabase.js', dir).href);
  assert.equal(typeof mod.createClient, 'function');
  const client = mod.createClient('https://example.supabase.co', 'anon', { auth: { persistSession: false } });
  assert.equal(typeof client.auth.getSession, 'function');
});

test('served from ekodi.kr with a one-year cache, preloaded, and copied by the build', () => {
  const router = readFileSync(new URL('../canonical-surface-router.js', import.meta.url), 'utf8');
  assert.match(router, /const AUTH_IMMUTABLE_ASSETS=new Set\(\['\/auth-supabase\.js'\]\);/);
  assert.match(router, /AUTH_IMMUTABLE_ASSETS\.has\(stripped\)\?'public, max-age=31536000, immutable'/);
  assert.match(router, /'\/member-consent\.js','\/auth-supabase\.js'\]\);/);
  const html = readFileSync(new URL('index.html', dir), 'utf8');
  assert.match(html, new RegExp(`<link rel="modulepreload" href="/auth-supabase\\.js\\?v=${VERSION.replaceAll('.', '\\.')}">`));
  assert.match(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8'), /'auth-router\.js', 'auth-supabase\.js',/);
});
