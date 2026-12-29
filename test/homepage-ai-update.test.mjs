import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { serveHomepageAiRefresh, parseHomepageAiJson, homepageAiPrompt, HOMEPAGE_AI_ROUTE, HOMEPAGE_AI_MODELS } from '../homepage-ai-update.js';
import { renderHomepageSiteHtml } from '../homepage-subscription-site.js';
import { ekodiBizHomepageRoute } from '../ekodibiz-homepage-service-page.js';

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.test-token-value';
const env = (ai) => ({ SUPABASE_URL: 'https://db.example', SUPABASE_PUBLISHABLE_KEY: 'pk', AI: ai });
const req = (method = 'POST', headers = { authorization: `Bearer ${TOKEN}`, origin: 'https://ekodi.kr' }) => new Request('https://ekodi.kr/hp-177806ec/ai-refresh', { method, headers });
const materials = { ok: true, display_name: '샘플교회', audience: 'community', site: { headline: '', intro: '' }, brief: { mood: '따뜻하게', menus: ['예배 안내', '오시는 길'], copy_text: '주일 오전 11시 예배' } };

function db(calls, overrides = {}) {
  return async (url, init) => {
    const fn = url.split('/rpc/')[1]; calls.push({ fn, auth: init.headers.authorization, body: JSON.parse(init.body) });
    const out = overrides[fn] ?? (fn === 'homepage_materials_get' ? materials : { ok: true, ai_content: JSON.parse(init.body).p_content, applied_at: 'now' });
    return new Response(JSON.stringify(out), { status: 200 });
  };
}

test('route shape and model order (70B first, 8B fallback)', () => {
  assert.ok(HOMEPAGE_AI_ROUTE.test('/hp-177806ec/ai-refresh'));
  assert.ok(!HOMEPAGE_AI_ROUTE.test('/hp-177806ec/ai-refresh/x'));
  assert.match(HOMEPAGE_AI_MODELS[0], /llama-3\.3-70b/);
});

test('needs POST, same origin and the owner token; DB decides permission with that token', async () => {
  assert.equal((await serveHomepageAiRefresh(req('GET'), env({}), 'hp-177806ec')).status, 405);
  assert.equal((await serveHomepageAiRefresh(req('POST', {}), env({}), 'hp-177806ec')).status, 401);
  assert.equal((await serveHomepageAiRefresh(req('POST', { authorization: `Bearer ${TOKEN}`, origin: 'https://evil.example' }), env({}), 'hp-177806ec')).status, 403);
  const calls = [];
  const r = await serveHomepageAiRefresh(req(), env({ run: async () => ({}) }), 'hp-177806ec', { fetchImpl: db(calls, { homepage_materials_get: { ok: false, error: 'forbidden' } }) });
  assert.equal(r.status, 403);
  assert.equal(calls[0].auth, `Bearer ${TOKEN}`);
});

test('generates with Workers AI, falls back to the smaller model, applies with the owner token', async () => {
  const calls = [], tried = [];
  const ai = { run: async (model, input) => { tried.push(model); assert.equal(input.messages[0].role, 'system');
    if (tried.length === 1) throw new Error('capacity');
    return { response: '설명입니다 {"tagline":"함께 걷는 교회","about":{"title":"소개","body":"따뜻한 공동체"},"services":[{"title":"예배 안내","body":"주일 오전 11시"}],"faq":[]} 끝' }; } };
  const r = await serveHomepageAiRefresh(req(), env(ai), 'hp-177806ec', { fetchImpl: db(calls) });
  const d = await r.json();
  assert.equal(r.status, 200); assert.equal(d.ok, true);
  assert.deepEqual(tried, HOMEPAGE_AI_MODELS);
  assert.equal(d.model, HOMEPAGE_AI_MODELS[1]);
  const apply = calls.find((c) => c.fn === 'homepage_ai_apply');
  assert.equal(apply.auth, `Bearer ${TOKEN}`);
  assert.equal(apply.body.p_slug, 'hp-177806ec');
  assert.equal(apply.body.p_content.services[0].title, '예배 안내');
});

test('limits and failures surface as clear errors', async () => {
  const ai = { run: async () => ({ response: '{"tagline":"x"}' }) };
  const limited = await serveHomepageAiRefresh(req(), env(ai), 'hp-177806ec', { fetchImpl: db([], { homepage_ai_apply: { ok: false, error: 'ai_daily_limit', limit: 10 } }) });
  assert.equal(limited.status, 429);
  const bad = await serveHomepageAiRefresh(req(), env({ run: async () => ({ response: 'no json' }) }), 'hp-177806ec', { fetchImpl: db([]) });
  assert.equal(bad.status, 502);
  const empty = await serveHomepageAiRefresh(req(), env(ai), 'hp-177806ec', { fetchImpl: db([], { homepage_materials_get: { ...materials, brief: {}, site: {} } }) });
  assert.equal(empty.status, 400);
  assert.equal(parseHomepageAiJson('앞 {"a":1} 뒤').a, 1);
  assert.equal(parseHomepageAiJson('[1,2]'), null);
});

test('prompt forbids invented facts and carries the materials', () => {
  const [sys, user] = homepageAiPrompt(materials);
  assert.match(sys.content, /지어내지 않는다/);
  assert.match(user.content, /예배 안내, 오시는 길/);
  assert.match(user.content, /주일 오전 11시 예배/);
});

test('site renders AI about/services/faq and the logo; customer headline wins', () => {
  const site = { published: true, audience: 'community', display_name: '샘플교회', headline: '직접 쓴 제목', intro: '', logo: 'hp-177806ec/logo-a.png',
    ai_content: { tagline: 'AI 한 줄', about: { title: '우리 교회', body: '따뜻한 공동체입니다' }, services: [{ title: '예배 안내', body: '주일 오전 11시' }], faq: [{ q: '주차되나요?', a: '교회 앞 주차장' }] } };
  const { html } = renderHomepageSiteHtml(site, 'hp-177806ec', 'https://media.example/', { aiPhotos: false });
  assert.match(html, /직접 쓴 제목/);
  assert.match(html, /따뜻한 공동체입니다/);
  assert.match(html, /예배 안내/);
  assert.match(html, /주차되나요\?/);
  assert.match(html, /<img class="hp-foot-logo" src="https:\/\/media\.example\/hp-177806ec\/logo-a\.png"/);
  const noTitle = renderHomepageSiteHtml({ ...site, headline: '' }, 'hp-177806ec', '', {}).html;
  assert.match(noTitle, /AI 한 줄/);
  const evil = renderHomepageSiteHtml({ ...site, ai_content: { about: { body: '<script>alert(1)</script>' } } }, 'hp-177806ec', '', {}).html;
  assert.doesNotMatch(evil, /<script>alert/);
});

test('mypage runs AI after saving materials and offers regenerate/undo; admin has a work queue tab', async () => {
  const src = await readFile(new URL('../homepage-owner-mypage.js', import.meta.url), 'utf8');
  assert.match(src, /if\(kind==='brief'\)\{aiRefresh\(\);\}/);
  assert.match(src, /fetch\('\/'\+SLUG\+'\/ai-refresh',\{method:'POST',headers:\{authorization:'Bearer '\+t\}\}\)/);
  assert.match(src, /data-ai-run/); assert.match(src, /data-ai-revert/); assert.match(src, /homepage_ai_revert/);
  const u = new URL('https://ekodi.kr/homepage/admin?view=work');
  const h = await ekodiBizHomepageRoute(new Request(u), u).text();
  assert.match(h, /data-view="work"/); assert.match(h, /id="workRoot"/);
  assert.match(h, /homepage_admin_work_queue/); assert.match(h, /homepage_change_request_set_status/); assert.match(h, /homepage_materials_mark_reviewed/);
  for (const s of h.match(/<script>([\s\S]*?)<\/script>/g) || []) assert.doesNotThrow(() => new Function(s.replace(/<\/?script>/g, '')));
});

test('migration: owner/admin gates, cleaned AI content, public feed, daily limit', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261229230000_homepage_ai_auto_update_admin_queue.sql', import.meta.url), 'utf8');
  for (const fn of ['homepage_ai_apply', 'homepage_ai_revert', 'homepage_ai_status']) assert.match(sql.slice(sql.indexOf(`function public.${fn}(`), sql.indexOf(`function public.${fn}(`) + 900), /homepage_can_manage\(v_slug\)/, fn);
  for (const fn of ['homepage_admin_work_queue', 'homepage_change_request_set_status', 'homepage_materials_mark_reviewed']) assert.match(sql.slice(sql.indexOf(`function public.${fn}(`), sql.indexOf(`function public.${fn}(`) + 300), /homepage_subscription_is_admin\(\)/, fn);
  assert.match(sql, /m\.ai_run_count >= 10/);
  assert.match(sql, /'<\[\^>\]\*>'/);
  assert.match(sql, /'ai_content',coalesce\(v_ai,'\{\}'::jsonb\),'logo',v_logo/);
  assert.match(sql, /where slug = v_slug and coalesce\(trim\(headline\),''\) = ''/);
  const deploy = await readFile(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
  assert.match(deploy, /apply_migration "supabase\/migrations\/20261229230000_homepage_ai_auto_update_admin_queue\.sql"/);
  assert.match(deploy, /- 'homepage-ai-update\.js'/);
});
