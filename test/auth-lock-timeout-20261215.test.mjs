import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// 2026-12-15 회장 보고 "로그인이 너무 오래 걸려": 탭 사이 로그인 잠금을 기한 없이 기다리던 문제.
const { ekodiAuthLock, EKODI_AUTH_LOCK_WAIT_MS } = await import('../auth-site/auth-lock.js');

function fakeLocks() {
  const held = new Set();
  return { held, request(name, opts, cb) {
    return new Promise((resolve, reject) => {
      const tryGet = () => { if (!held.has(name)) { held.add(name); Promise.resolve(cb()).then(v => { held.delete(name); resolve(v); }, e => { held.delete(name); reject(e); }); return true; } return false; };
      if (tryGet()) return;
      const t = setInterval(() => { if (tryGet()) clearInterval(t); }, 20);
      opts?.signal?.addEventListener('abort', () => { clearInterval(t); const e = new Error('aborted'); e.name = 'AbortError'; reject(e); });
    });
  } };
}

test('a lock held elsewhere no longer stalls login: proceeds after the short wait', async () => {
  const locks = fakeLocks(); Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true });
  locks.held.add('lock:sb-auth'); // another tab/client keeps the lock forever
  const started = Date.now();
  const v = await ekodiAuthLock('lock:sb-auth', -1, async () => 'ran');
  const waited = Date.now() - started;
  assert.equal(v, 'ran');
  assert.ok(waited >= EKODI_AUTH_LOCK_WAIT_MS - 50 && waited < EKODI_AUTH_LOCK_WAIT_MS + 1000, `waited ${waited}ms`);
});

test('a free lock runs immediately inside the lock; errors still surface; no locks API runs directly', async () => {
  const locks = fakeLocks(); Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true });
  let inside = false;
  const started = Date.now();
  await ekodiAuthLock('lock:x', -1, async () => { inside = locks.held.has('lock:x'); });
  assert.ok(inside); assert.ok(Date.now() - started < 200);
  await assert.rejects(ekodiAuthLock('lock:x', -1, async () => { throw new Error('boom'); }), /boom/);
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
  assert.equal(await ekodiAuthLock('lock:x', -1, async () => 7), 7);
});

test('every auth-site Supabase client uses the short lock, and the asset is served', () => {
  for (const f of readdirSync(new URL('../auth-site/', import.meta.url)).filter(n => n.endsWith('.js') && n !== 'auth-supabase.js' && n !== 'auth-lock.js')) {
    const src = readFileSync(new URL(`../auth-site/${f}`, import.meta.url), 'utf8');
    if (!/createClient\(SUPABASE_URL|sdk\.createClient\(/.test(src)) continue;
    assert.match(src, /lock:\s*ekodiAuthLock/, f);
    assert.match(src, /import \{ ekodiAuthLock \} from '\.\/auth-lock\.js\?v=/, f);
  }
  const router = readFileSync(new URL('../canonical-surface-router.js', import.meta.url), 'utf8');
  assert.match(router, /AUTH_ASSETS=new Set\(\[[^\]]*'\/auth-lock\.js'/);
  assert.match(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8'), /'auth-lock\.js'/);
});
