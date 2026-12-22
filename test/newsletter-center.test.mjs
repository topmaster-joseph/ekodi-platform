// 에코디 소식지 발행센터: 사이트별 AI 초안 → 사람 검토 → 공개. 공개 화면에는 공개 소식지만 나간다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createApp, SITES, newsletterPeriod, composeSiteNewsletter, conductNewsletterDrafts, canManageSite,
  renderSubscribe, renderAdmin,
} from '../ministry-news-core.js';
import { NEWSLETTER_SITES, siteBySlug, sitePath, embedScript, managedSitesFromContexts } from '../ekodi-newsletter-module.js';
import { createMemoryStore } from '../ministry-news-memory-store.js';

const operator = { userId: 'u1', email: 'joseph@ekodi.kr', role: 'operator', orgs: ['church', 'mission'], token: 't' };
const pastor = { userId: 'u2', email: 'p@x.kr', role: 'senior_pastor', orgs: ['church'], token: 't' };
const NOW = new Date('2026-12-01T00:00:00Z');

function item(id, org, kind, eventDate, visibility, title) {
  return { id, org, kind, eventDate, title, summary: `${title} 요약`, body: '', photos: [`https://ekodi.kr/sosik/photo/${id}.jpg`], visibility, status: 'active', createdAt: eventDate, updatedAt: eventDate };
}
async function setup(session = operator) {
  const store = createMemoryStore();
  for (const i of [
    item('a', 'church', 'news', '2026-11-08', 'public', '추수감사 주일모임'),
    item('b', 'church', 'prayer', '2026-11-20', 'public', '성탄 준비 기도'),
    item('c', 'church', 'news', '2026-11-15', 'partners', '후원자만 보는 소식'),
    item('d', 'mission', 'activity', '2026-11-11', 'report', '본부 보고 전용'),
    item('e', 'church', 'news', '2026-10-30', 'public', '지난달 소식'),
  ]) await store.createItem(i);
  const app = createApp({ store, authenticate: async () => ({ data: session }), authenticateMember: async req => (req.headers.get('authorization') === 'Bearer member' ? { userId: 'm1', email: 'Reader@Example.org' } : null), mailer: { status: async () => ({}) }, extraHeaders: {} });
  const call = (path, init = {}) => app(new Request(`https://ekodi.kr${path}`, { ...init, headers: { authorization: 'Bearer t', 'content-type': 'application/json', ...(init.headers || {}) } }));
  return { store, app, call };
}

test('period is the previous KST month', () => {
  assert.deepEqual(newsletterPeriod(NOW), { year: 2026, month: 11, from: '2026-11-01', to: '2026-11-30', label: '2026년 11월호' });
  assert.equal(newsletterPeriod(new Date('2027-01-01T00:00:00Z')).label, '2026년 12월호');
});

test('site AI uses only public records of its own site and month, in its own voice', () => {
  const store = { items: [
    item('a', 'church', 'news', '2026-11-08', 'public', '추수감사 주일모임'), item('c', 'church', 'news', '2026-11-15', 'partners', '후원자만 보는 소식'),
    item('m', 'mission', 'news', '2026-11-09', 'public', '선교회 소식'), item('e', 'church', 'news', '2026-10-30', 'public', '지난달 소식'),
  ] };
  const d = composeSiteNewsletter({ site: 'church', period: newsletterPeriod(NOW), items: store.items });
  assert.match(d.body, /추수감사 주일모임/);
  assert.doesNotMatch(d.body, /후원자만|선교회 소식|지난달 소식/);
  assert.match(d.body, new RegExp(SITES.church.ai.intro));
  assert.match(d.body, /## 함께 드리는 기도\n• \[확인필요/);
  assert.equal(d.title, '에코디교회 소식지 2026년 11월호');
  const cgma = composeSiteNewsletter({ site: 'cgma', period: newsletterPeriod(NOW), items: store.items });
  assert.match(cgma.body, /청계면 상인과 주민 여러분/);
  assert.equal(cgma.itemCount, 0);
});

test('central AI conducts every site once per weekly issue (idempotent)', async () => {
  const { store } = await setup();
  const sites = Object.keys(SITES).length;
  const first = await conductNewsletterDrafts({ store, now: NOW });
  assert.deepEqual(first.results.map(r => r.created), Array(sites).fill(true));
  const again = await conductNewsletterDrafts({ store, now: NOW });
  assert.deepEqual(again.results.map(r => r.created), Array(sites).fill(false), '같은 주는 한 번만(손대지 않은 초안은 새로 고침)');
  assert.equal((await store.listNewsletters()).length, sites);
  assert.ok((await store.listNewsletters()).every(n => n.status === 'DRAFT' && n.source === 'site_ai'));
});

test('drafts stay private until a reviewer publishes; [확인필요] blocks publishing', async () => {
  const { call } = await setup();
  const r = await call('/api/sosik/admin/newsletters/draft', { method: 'POST', body: JSON.stringify({ site: 'church' }) });
  assert.equal(r.status, 201);
  const n = (await r.json()).newsletter;
  let pub = await (await call('/sosik/ekodichurch')).text();
  assert.doesNotMatch(pub, /주간 소식 \(/);
  assert.equal((await call(`/sosik/ekodichurch/n/${n.id}`)).status, 404);
  assert.equal((await call(`/api/sosik/admin/newsletters/${n.id}/publish`, { method: 'POST', body: '{}' })).status, 409);
  const body = n.body.replace(/• \[확인필요[^\n]*\]/g, '• 성탄 예배를 함께 준비합니다');
  assert.equal((await call(`/api/sosik/admin/newsletters/${n.id}`, { method: 'PUT', body: JSON.stringify({ body }) })).status, 200);
  const ok = await call(`/api/sosik/admin/newsletters/${n.id}/publish`, { method: 'POST', body: '{}' });
  assert.equal(ok.status, 200);
  pub = await (await call('/sosik/ekodichurch')).text();
  assert.match(pub, /에코디교회 주간 소식 \(\d+\.\d+~\d+\.\d+\)/);
  // 다른 사이트 소식지 메뉴에는 보이지 않는다.
  assert.doesNotMatch(await (await call('/sosik/ekodimission')).text(), /에코디교회 주간 소식/);
  const view = await call(`/sosik/ekodichurch/n/${n.id}`);
  assert.equal(view.status, 200);
  assert.match(await view.text(), /<li>성탄 예배를 함께 준비합니다<\/li>/, "주간 초안: 채운 줄이 목록으로 보인다");
  assert.equal((await call(`/sosik/ekodimission/n/${n.id}`)).status, 404);
  const legacy = await call(`/sosik/n/${n.id}`);
  assert.equal(legacy.status, 301);
  assert.equal(legacy.headers.get('location'), `/sosik/ekodichurch/n/${n.id}`);
  const feed = await (await call('/api/sosik/newsletters?site=church')).json();
  assert.equal(feed.newsletters.length, 1);
  assert.equal((await (await call('/api/sosik/newsletters?site=mission')).json()).newsletters.length, 0);
  assert.equal((await call(`/api/sosik/admin/newsletters/${n.id}/hold`, { method: 'POST', body: '{}' })).status, 200);
  assert.equal((await call(`/sosik/ekodichurch/n/${n.id}`)).status, 404);
});

test('site managers only see their sites; central conduct is operator-only', async () => {
  assert.equal(canManageSite(pastor, 'church'), true);
  assert.equal(canManageSite(pastor, 'mission'), false);
  assert.equal(canManageSite(pastor, 'cgma'), false);
  assert.equal(canManageSite(operator, 'platform'), true);
  const { call } = await setup(pastor);
  assert.equal((await call('/api/sosik/admin/newsletters/draft', { method: 'POST', body: JSON.stringify({ site: 'cgma' }) })).status, 403);
  assert.equal((await call('/api/sosik/admin/newsletters/conduct', { method: 'POST', body: '{}' })).status, 403);
  const me = await (await call('/api/sosik/admin/me')).json();
  assert.deepEqual(me.sites.map(s => s.key), ['church']);
});

test('module registry: one entry per site gives every screen; users never pick other sites', async () => {
  for (const site of Object.values(NEWSLETTER_SITES)) {
    assert.equal(siteBySlug(site.slug), site);
    assert.ok(site.ai.sections.length === 3 && site.name && site.home && site.admin);
  }
  const { call } = await setup();
  const html = await (await call('/sosik/cgma')).text();
  assert.match(html, /<a class="brand" href="\/cgma">청계면상인회<\/a>/);
  assert.match(html, />소식지<\/a>/);
  assert.match(html, /href="\/sosik\/cgma\/my"/);
  assert.match(html, /"newsletter-cgma"/);
  assert.doesNotMatch(html, /sitePick|에코디선교회 소식지|newsletter-all/);
  const root = await (await call('/sosik')).text();
  assert.match(root, /EKODI 플랫폼 소식지/);
  assert.doesNotMatch(root, /<select/);
  assert.equal((await call('/sosik?site=cgma')).headers.get('location'), '/sosik/cgma');
  assert.equal((await call('/sosik/unknown-site')).status, 404);
});

test('my page shows and toggles only that site, for the signed-in member', async () => {
  const { call } = await setup();
  assert.match(await (await call('/sosik/ekodichurch/my')).text(), /내 소식지 설정/);
  assert.equal((await call('/api/sosik/my?site=church', { headers: { authorization: 'Bearer nope' } })).status, 401);
  const member = { authorization: 'Bearer member' };
  let d = await (await call('/api/sosik/my?site=church', { headers: member })).json();
  assert.equal(d.subscribed, false); assert.equal(d.email, 'reader@example.org');
  d = await (await call('/api/sosik/my?site=church', { method: 'PUT', headers: member, body: JSON.stringify({ subscribed: true }) })).json();
  assert.equal(d.subscribed, true);
  assert.equal((await (await call('/api/sosik/my?site=mission', { headers: member })).json()).subscribed, false);
  d = await (await call('/api/sosik/my?site=church', { method: 'PUT', headers: member, body: JSON.stringify({ subscribed: false }) })).json();
  assert.equal(d.subscribed, false);
});

test('site admin page is locked to its site; top admin picks a site to open the same view', async () => {
  const { call } = await setup();
  // 2026-12-19: 사이트 관리자 「소식지 관리」는 모든 사이트 같은 주간 화면(그 사이트로 고정).
  const siteAdmin = await (await call('/sosik/cgma/admin')).text();
  assert.match(siteAdmin, /<title>소식지 관리 · 청계면상인회<\/title>/);
  assert.match(siteAdmin, /\{"site":"cgma","publicPath":"\/sosik\/cgma"\}/);
  const hub = renderAdmin();
  assert.match(hub, /window\.__SOSIK_SITE__=null/);
  assert.match(hub, /id="nGo"/);
  assert.match(hub, /location\.href = '\/sosik\/' \+ encodeURIComponent\(\$\('nGo'\)\.value\) \+ '\/admin'/);
  const me = await (await call('/api/sosik/admin/me')).json();
  assert.deepEqual(me.sites.map(s => s.slug), ['ekodichurch', 'ekodimission', 'cgma', 'ekodi', 'ekodibiz', 'mnubiz', 'jubilee', 'open', 'mokpo-presbytery', 'hammu']);
});

test('site admins come from their tenant role; embed links each site to its own screens', () => {
  assert.deepEqual(managedSitesFromContexts([{ tenant: 'cgma', authorization_role: 'tenant_admin' }, { tenant: 'cgma', authorization_role: 'member' }, { tenant: 'other', authorization_role: 'tenant_admin' }]), ['cgma']);
  assert.equal(canManageSite({ role: 'tenant_admin', orgs: [], sites: ['cgma'] }, 'cgma'), true);
  assert.equal(canManageSite({ role: 'tenant_admin', orgs: [], sites: ['cgma'] }, 'church'), false);
  const js = embedScript();
  assert.doesNotThrow(() => new Function(js));
  assert.match(js, /"cgma":"cgma"/);
  assert.match(js, /소식지 관리/); assert.match(js, /내 소식지 설정/);
  const shell = readFileSync(new URL('../shell/shell.js', import.meta.url), 'utf8');
  assert.match(shell, /queueMicrotask\(startNewsletterLink\)/);
  assert.match(shell, /s\.src='\/sosik\/embed\.js'/);
});

test('mission-letter subscribe page no longer offers newsletters (those live in each site)', async () => {
  const { store, call } = await setup();
  const html = renderSubscribe(await store.listGroups());
  assert.doesNotMatch(html, /newsletter-/);
  const r = await call('/api/sosik/subscribe', { method: 'POST', body: JSON.stringify({ email: 'reader@example.org', groups: ['newsletter-cgma'], consent: true }) });
  assert.equal(r.status, 200);
  assert.equal((await call('/api/sosik/subscribe', { method: 'POST', body: JSON.stringify({ email: 'r@example.org', groups: ['newsletter-all'], consent: true }) })).status, 400);
  assert.equal(sitePath('mission', 'my'), '/sosik/ekodimission/my');
});

test('admin opens on the newsletter review tab; migration and schedule are in place', () => {
  const page = renderAdmin();
  assert.match(page, /<button data-tab="news" class="primary">⓪ 소식지 검토<\/button>/);
  assert.match(page, /id="btnSiteAi"/);
  assert.doesNotThrow(() => new Function(page.match(/<script>([\s\S]*)<\/script>/)[1]));
  const sql = readFileSync(new URL('../migrations/202611071600_ministry_news_hub.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS ministry_news_newsletters/);
  assert.match(sql, /UPDATE ministry_news_groups SET public_subscribe = 0 WHERE id = 'newsletter-all'/);
  const reg = readFileSync(new URL('../config/scheduled-jobs-registry.json', import.meta.url), 'utf8');
  assert.match(reg, /"cf:wrangler.ministry-news.toml:0 0 \* \* MON"/, "2026-12-19: 매주 월요일 사이트 소식지");
});
