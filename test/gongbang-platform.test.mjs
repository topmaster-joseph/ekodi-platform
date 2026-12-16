import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../experience-worker.js';
import { GONGBANG_META, GONGBANG_MODULES, estimateGongbang, getGongbangCatalog } from '../gongbang-catalog.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';

// The EKODI shell injector uses the Workers HTMLRewriter; pass responses through in Node.
if (typeof globalThis.HTMLRewriter === 'undefined') globalThis.HTMLRewriter = class { on() { return this; } transform(response) { return response; } };

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/^﻿/, '');
const html = '<!doctype html><html><head><title>t</title></head><body>에코디공방</body></html>';
const env = { ASSETS: { fetch: async (req) => {
  const p = new URL(req.url).pathname;
  if(p === '/gongbang/') return new Response(html, { headers:{ 'content-type':'text/html; charset=utf-8' } });
  if(p === '/gongbang/member.js') return new Response('1', { headers:{ 'content-type':'text/javascript' } });
  if(p === '/gongbang/app.js') return new Response('1', { headers:{ 'content-type':'text/javascript' } });
  if(p === '/gongbang/img/craft.webp') return new Response('w', { headers:{ 'content-type':'image/webp' } });
  if(p === '/gongbang/styles.css') return new Response('a{}', { headers:{ 'content-type':'text/css' } });
  return new Response('nf', { status:404 });
} } };
const call = (path, init) => worker.fetch(new Request('https://ekodi.kr' + path, init), env);

test('gongbang is registered as a reserved path on the shared Experience runtime', () => {
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('gongbang'));
  const src = read('platform-route-registry.js');
  assert.match(src, /id:'gongbang',prefix:'\/gongbang',binding:'EXPERIENCE',preservePrefix:true,basePathAware:true/);
  // Mounted on the experience runtime: the worker imports the surface module.
  assert.match(read('experience-worker.js'), /from '\.\/gongbang-surface\.js'/);
});

test('catalog is honest: no charge on this surface, staff-issued pay links, no personal data', () => {
  const c = getGongbangCatalog();
  assert.equal(c.meta.payments, 'staff-issued-link');
  assert.equal(c.meta.paymentMerchant, 'EKODIBIZ');
  assert.equal(c.meta.intake, 'signed-in-members');
  assert.equal(c.meta.dataPolicy, 'no-personal-data');
  assert.ok(GONGBANG_MODULES.length >= 10);
  for(const m of GONGBANG_MODULES){
    assert.ok(['live','linked','preparing'].includes(m.status));
    assert.equal(m.items.length, m.itemsEn.length);
    if(m.status === 'linked') assert.match(m.link, /^\/[a-z]+\/$/);
  }
  assert.equal(GONGBANG_META.canonicalOrigin, 'https://ekodi.kr/gongbang/');
});

test('estimate is always unconfirmed and rejects bad input', () => {
  const r = estimateGongbang({ module:'goods', quantity:'40', level:'standard' });
  assert.equal(r.ok, true); assert.equal(r.confirmed, false);
  assert.ok(r.min > 0 && r.max >= r.min);
  for(const bad of [{ module:'__proto__', quantity:'1' }, { module:'constructor', quantity:'1' }, { module:'goods', quantity:'0' },
    { module:'goods', quantity:'-3' }, { module:'goods', quantity:'1e3' }, { module:'goods', quantity:'10001' },
    { module:'goods', quantity:'5', level:'__proto__' }, { module:'market', quantity:'5' }, { module:'partner', quantity:'5' }]){
    const x = estimateGongbang(bad); assert.equal(x.ok, false, JSON.stringify(bad)); assert.equal(x.confirmed, false);
  }
});

test('pages render through the shared shell', async () => {
  for(const p of ['/gongbang/', '/gongbang/order/', '/gongbang/flow/', '/gongbang/craft/', '/gongbang/print/', '/gongbang/my/', '/gongbang/join/']){
    const r = await call(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.equal(r.headers.get('x-ekodi-shell'), 'v2');
    const csp = r.headers.get('content-security-policy');
    assert.match(csp, /connect-src [^;]*https:\/\/renzehysxirjilvdxacv\.supabase\.co/);
    assert.doesNotMatch(csp, /script-src [^;]*supabase/);
  }
  const bare = await call('/gongbang');
  assert.equal(bare.status, 308); assert.equal(bare.headers.get('location'), '/gongbang/');
});

test('apis: health, catalog, estimate, honest intake, admin redirect, 404', async () => {
  const h = await (await call('/gongbang/health')).json();
  assert.equal(h.service, 'ekodi-gongbang'); assert.equal(h.sideEffects, 'none');
  assert.equal((await call('/gongbang/api/catalog')).status, 200);
  const e = await call('/gongbang/api/estimate?module=craft&quantity=3&level=premium');
  assert.equal(e.status, 200); assert.equal((await e.json()).confirmed, false);
  assert.equal((await call('/gongbang/api/estimate?module=nope&quantity=3')).status, 400);
  const req = await call('/gongbang/api/requests', { method:'POST', body:'{}' });
  assert.equal(req.status, 503); const body = await req.json();
  assert.equal(body.confirmed, false); assert.ok(!('requestId' in body));
  assert.equal((await call('/gongbang/', { method:'POST' })).status, 405);
  for(const p of ['/gongbang/manage', '/gongbang/admin', '/gongbang/admin/services']){
    const adm = await call(p);
    assert.equal(adm.status, 307, p); assert.equal(adm.headers.get('location'), '/gongbang/my/');
  }
  assert.equal((await call('/gongbang/secret/../x')).status, 404);
  assert.equal((await call('/gongbang/nothing-here/')).status, 404);
  assert.equal((await call('/gongbang/img/craft.webp')).status, 200);
  assert.equal((await call('/gongbang/img/x.png')).status, 404);
});

test('front-end has no inline script, no external hosts and keeps plans on-device only', () => {
  const page = read('experience/gongbang/index.html');
  assert.doesNotMatch(page, /<script>(?!\s*<\/script>)/);
  assert.doesNotMatch(page, /src="https?:\/\/(?!ekodi\.kr)/);
  const app = read('experience/gongbang/app.js');
  assert.match(app, /localStorage/);
  assert.doesNotMatch(app, /fetch\([^)]*https?:\/\//);
  assert.match(app, /const esc =/);
});

test('every module has an optimized real-photo image and the hero is present', () => {
  for(const id of [...GONGBANG_MODULES.map((m) => m.id), 'hero']){
    const st = fs.statSync(new URL(`../experience/gongbang/img/${id}.webp`, import.meta.url));
    assert.ok(st.size > 5000 && st.size < 250000, `${id}.webp size ${st.size}`);
  }
  assert.match(read('experience/gongbang/index.html'), /AI로 생성한 연출 이미지/);
});

test('member client is owner-scoped, admin calls go through admin-only RPCs, no service key', () => {
  const m = read('experience/gongbang/member.js');
  assert.match(m, /sb_publishable_/);
  assert.doesNotMatch(m, /service_role|sb_secret_|eyJhbGciOi/);
  assert.match(m, /owner_id=eq\.' \+ a\.id/);
  assert.match(m, /rpc\/' \+ fn/);
  assert.match(m, /gongbang-request-2026-12/);
  // Login handoff (#ekodi_token) is consumed once, removed from the address bar, then verified.
  assert.match(m, /history\.replaceState\(null, '', location\.pathname \+ location\.search\);\n\s+if\(\/\^\[A-Za-z0-9_-\]/);
  assert.match(m, /'\/auth\/v1\/verify'/);
  assert.match(read('experience/gongbang/app.js'), /await MB\(\)\.ready/);
  const app = read('experience/gongbang/app.js');
  assert.match(app, /gb-consent/);
  assert.match(app, /010-3501-8542/); // common rule: contact person on every form
  assert.match(m, /'\/auth\/\?site=gongbang&return_to=' \+ encodeURIComponent\(target\)/);
  // Login returns to the exact Gongbang page (common rule: back to the page before login).
  assert.match(read('auth-site/client-auth.js'), /gongbang:\{name:'에코디공방',returnTo:'https:\/\/ekodi\.kr\/gongbang\/',origins:\['https:\/\/ekodi\.kr'\]/);
});

test('fields are shown as an accessible tab menu with one panel', () => {
  const app = read('experience/gongbang/app.js');
  assert.match(app, /role="tablist"/);
  assert.match(app, /role=tab/);
  assert.match(app, /role="tabpanel"/);
  assert.match(app, /aria-selected/);
  assert.match(app, /ArrowRight/);
});

// Owner-approved 2026-12-12: AI 창작공방 member drafts via Workers AI.
import { handleAiImage } from '../gongbang-surface.js';
const aiJson = (d, s=200) => new Response(JSON.stringify(d), { status:s, headers:{ 'content-type':'application/json' } });
const JPEG = Buffer.from([0xff,0xd8,0xff,0xe0,1,2,3]).toString('base64');
const userOk = async (url) => { if(String(url).endsWith('/auth/v1/user')) return aiJson({ id:'11111111-1111-4111-8111-111111111111', email_confirmed_at:'2026-01-01' }); throw new Error('unexpected ' + url); };
const aiReq = (headers={}, body={ prompt:'원목 머그 받침' }) => new Request('https://ekodi.kr/gongbang/api/ai-image', { method:'POST', headers:{ 'content-type':'application/json', ...headers }, body:JSON.stringify(body) });

test('ai-image: needs the AI binding, a verified member, a prompt, and respects the per-member limiter', async () => {
  const AI = { run: async () => ({ image:JPEG }) };
  assert.equal((await handleAiImage(aiReq(), {}, { json:aiJson, fetchImpl:userOk })).status, 503);
  assert.equal((await handleAiImage(aiReq(), { AI }, { json:aiJson, fetchImpl:userOk })).status, 401);
  const bad = async () => aiJson({}, 401);
  assert.equal((await handleAiImage(aiReq({ authorization:'Bearer ' + 'x'.repeat(40) }), { AI }, { json:aiJson, fetchImpl:bad })).status, 401);
  const auth = { authorization:'Bearer ' + 'a'.repeat(40) };
  assert.equal((await handleAiImage(aiReq(auth, { prompt:' ' }), { AI }, { json:aiJson, fetchImpl:userOk })).status, 400);
  const limited = { AI, GONGBANG_AI_IMAGE_LIMITER:{ limit: async ({ key }) => ({ success: !key.endsWith('1111') }) } };
  assert.equal((await handleAiImage(aiReq(auth), limited, { json:aiJson, fetchImpl:userOk })).status, 429);
  const ok = await handleAiImage(aiReq(auth), { AI }, { json:aiJson, fetchImpl:userOk });
  assert.equal(ok.status, 200); assert.equal(ok.headers.get('content-type'), 'image/jpeg');
  assert.equal(ok.headers.get('x-ekodi-ai-generated'), 'true'); assert.equal(ok.headers.get('x-ekodi-ai-confirmed'), 'false');
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.equal((await handleAiImage(new Request('https://ekodi.kr/gongbang/api/ai-image'), { AI }, { json:aiJson })).status, 405);
});

test('ai-image wiring: Workers AI binding + per-member limiter on the Experience runtime, page labels drafts as AI', () => {
  for(const f of ['wrangler.experience.toml','wrangler.experience.staging.toml']){
    const toml = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.match(toml, /\[ai\]\s*\nbinding = "AI"/); assert.match(toml, /name = "GONGBANG_AI_IMAGE_LIMITER"/);
  }
  const app = fs.readFileSync(new URL('../experience/gongbang/app.js', import.meta.url), 'utf8');
  assert.match(app, /aiNote:'AI 생성 참고 시안입니다/); assert.match(app, /aiNote:'AI-generated reference draft/);
  assert.doesNotMatch(app, /createObjectURL/, 'CSP img-src allows data: only');
  assert.match(app, /mod\.id === 'ai'\)\{ const tx = view\.querySelector\('\.txt'\); if\(tx\)\{ tx\.insertAdjacentHTML\('beforeend', aiDraftBox\(\)\); bindAiDraft\(tx\);/, '/gongbang/ai/ detail page shows the draft form');
});
