import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routeChurchPreview, isChurchPreviewPath, churchPreviewHtml } from '../church-preview-route.js';

const SLUG = 'ch-abcdefghjk';
const TOK = 'a'.repeat(64);
const church = { name: '평산교회', presbytery: '목포노회', district: '함무시찰', denomination: '대한예수교장로회', site_state: 'preview', expires_at: '2026-12-17T00:00:00Z' };
const req = (p, m = 'GET') => new Request(`https://ekodi.kr${p}`, { method: m });
const fake = (body, ok = true) => { const calls = []; const f = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status: ok ? 200 : 500 }); }; f.calls = calls; return f; };

test('a valid issued link opens a private, uncached, unindexed preview', async () => {
  const f = fake(church);
  const res = await routeChurchPreview(req(`/churches/preview/${SLUG}?t=${TOK}`), { fetchImpl: f });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /no-store/);
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  const html = await res.text();
  assert.ok(html.includes('평산교회') && html.includes('비공개 미리보기') && html.includes('확인 후 채워집니다'));
  assert.doesNotMatch(html, /og:|twitter:|<script/i);
  assert.ok(html.includes('/homepage?audience=church#church'));
  assert.equal(f.calls.length, 1);
  assert.match(f.calls[0].url, /\/rest\/v1\/rpc\/church_service_preview$/);
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { p_slug: SLUG, p_token: TOK });
});

test('every other request is the same 404, without calling the database for malformed input', async () => {
  const f = fake(null);
  const bodies = new Set();
  for (const p of [`/churches/preview/${SLUG}?t=${TOK}`, `/churches/preview/${SLUG}`, `/churches/preview/${SLUG}?t=xyz`, '/churches/preview/mokpo-church?t=' + TOK, '/churches/preview/']) {
    const res = await routeChurchPreview(req(p), { fetchImpl: f });
    assert.equal(res.status, 404, p);
    assert.match(res.headers.get('cache-control'), /no-store/);
    bodies.add(await res.text());
  }
  assert.equal(bodies.size, 1, 'indistinguishable 404s');
  assert.equal(f.calls.length, 1, 'only the well-formed request reached the database');
  assert.equal((await routeChurchPreview(req(`/churches/preview/${SLUG}?t=${TOK}`), { fetchImpl: async () => { throw new Error('down'); } })).status, 404, 'fails closed');
  assert.equal((await routeChurchPreview(req(`/churches/preview/${SLUG}?t=${TOK}`), { fetchImpl: fake({ x: 1 }) })).status, 404);
  assert.equal((await routeChurchPreview(req(`/churches/preview/${SLUG}?t=${TOK}`, 'POST'), { fetchImpl: f })).status, 404);
});

test('router sends previews straight to the preview route, before the shared shell', () => {
  assert.equal(isChurchPreviewPath('/churches/preview/x'), true);
  assert.equal(isChurchPreviewPath('/churches/references'), false);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  const a = router.indexOf('isChurchPreviewPath(url.pathname))return routeChurchPreview(request);');
  const b = router.indexOf('isChurchesPath(url.pathname)){const churches');
  assert.ok(a > 0 && a < b);
});

test('preview text never presents unverified facts', () => {
  const html = churchPreviewHtml({ ...church, name: '<b>x</b>' });
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.doesNotMatch(html, /주소:|담임목사:|예배 시간:/);
});

test('migration: hashed tokens, admin-only issue/revoke, anonymous read returns safe fields only, promoted by the space lane', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261210090000_church_service_preview.sql', import.meta.url), 'utf8');
  assert.match(sql, /token_hash bytea not null unique/);
  assert.doesNotMatch(sql, /\btoken text\b/);
  assert.match(sql, /least\(greatest\(coalesce\(p_days, 7\), 1\), 14\)/);
  for (const fn of ['church_service_issue_preview', 'church_service_revoke_previews']) {
    const body = sql.slice(sql.indexOf(`function public.${fn}`), sql.indexOf('end $$;', sql.indexOf(`function public.${fn}`)));
    assert.match(body, /homepage_subscription_is_admin\(\)/, fn);
  }
  const preview = sql.slice(sql.indexOf('function public.church_service_preview('), sql.indexOf('end $$;', sql.indexOf('function public.church_service_preview(')));
  assert.doesNotMatch(preview, /address|pastor|private_slug'/);
  assert.match(sql, /grant execute on function public\.church_service_preview\(text, text\) to anon, authenticated/);
  assert.doesNotMatch(sql, /grant execute on function public\.church_service_(issue|revoke)[^;]*anon/);
  const wf = readFileSync(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
  const dev = wf.indexOf('apply_dev_migration "supabase/migrations/20261210090000_church_service_preview.sql"');
  const prod = wf.indexOf('apply_migration "supabase/migrations/20261210090000_church_service_preview.sql"');
  assert.ok(dev > 0 && prod > dev);
});

test('site management: church pre-build lives in the homepage 사이트관리 (moved from /admin 2026-12-28)', () => {
  const src = readFileSync(new URL('../ekodibiz-homepage-service-page.js', import.meta.url), 'utf8');
  assert.ok(src.includes('교회 사전 구축'));
  for (const rpc of ['church_service_registry_list', 'church_service_issue_preview', 'church_service_revoke_previews']) assert.ok(src.includes(`'${rpc}'`), rpc);
  assert.ok(src.includes('is_platform_admin'), 'authorization stays in the DB functions');
});
