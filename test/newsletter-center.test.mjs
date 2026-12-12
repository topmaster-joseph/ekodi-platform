// 에코디 소식지 발행센터: 사이트별 AI 초안 → 사람 검토 → 공개. 공개 화면에는 공개 소식지만 나간다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createApp, SITES, CENTER_NAME, newsletterPeriod, composeSiteNewsletter, conductNewsletterDrafts, canManageSite,
  renderPublicFeed, renderSubscribe, renderAdmin,
} from '../ministry-news-core.js';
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
  const app = createApp({ store, authenticate: async () => ({ data: session }), mailer: { status: async () => ({}) }, extraHeaders: {} });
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

test('central AI conducts every site once per issue (idempotent)', async () => {
  const { store } = await setup();
  const first = await conductNewsletterDrafts({ store, now: NOW });
  assert.deepEqual(first.results.map(r => r.created), [true, true, true, true]);
  const again = await conductNewsletterDrafts({ store, now: NOW });
  assert.deepEqual(again.results.map(r => r.created), [false, false, false, false]);
  assert.ok((await store.listNewsletters()).every(n => n.status === 'DRAFT' && n.source === 'site_ai'));
});

test('drafts stay private until a reviewer publishes; [확인필요] blocks publishing', async () => {
  const { call } = await setup();
  const r = await call('/api/sosik/admin/newsletters/draft', { method: 'POST', body: JSON.stringify({ site: 'church' }) });
  assert.equal(r.status, 201);
  const n = (await r.json()).newsletter;
  let pub = await (await call('/sosik')).text();
  assert.doesNotMatch(pub, /소식지 2026년 11월호/);
  assert.equal((await call(`/sosik/n/${n.id}`)).status, 404);
  assert.equal((await call(`/api/sosik/admin/newsletters/${n.id}/publish`, { method: 'POST', body: '{}' })).status, 409);
  const body = n.body.replace(/• \[확인필요[^\n]*\]/g, '• 성탄 예배를 함께 준비합니다');
  assert.equal((await call(`/api/sosik/admin/newsletters/${n.id}`, { method: 'PUT', body: JSON.stringify({ body }) })).status, 200);
  const ok = await call(`/api/sosik/admin/newsletters/${n.id}/publish`, { method: 'POST', body: '{}' });
  assert.equal(ok.status, 200);
  pub = await (await call('/sosik?site=church')).text();
  assert.match(pub, /에코디교회 소식지 2026년 11월호|에코디교회 소식지 \d{4}년 \d+월호/);
  const view = await call(`/sosik/n/${n.id}`);
  assert.equal(view.status, 200);
  assert.match(await view.text(), /<h2>함께 드리는 기도<\/h2>/);
  const feed = await (await call('/api/sosik/newsletters?site=church')).json();
  assert.equal(feed.newsletters.length, 1);
  assert.equal((await (await call('/api/sosik/newsletters?site=mission')).json()).newsletters.length, 0);
  assert.equal((await call(`/api/sosik/admin/newsletters/${n.id}/hold`, { method: 'POST', body: '{}' })).status, 200);
  assert.equal((await call(`/sosik/n/${n.id}`)).status, 404);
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

test('public page: center name on line 1, menu with all-view and site picker on line 2', () => {
  const html = renderPublicFeed([], '', []);
  assert.match(html, new RegExp(`<a class="brand" href="/sosik">${CENTER_NAME}</a><nav class="subnav"`));
  assert.match(html, />전체 보기</);
  assert.match(html, /<select id="sitePick" name="site"[^>]*onchange="this.form.submit\(\)"/);
  for (const s of Object.values(SITES)) assert.match(html, new RegExp(`<option value="${s.key}">${s.name}</option>`));
  assert.match(html, /\/sosik\/subscribe\?site=all/);
  assert.match(html, />관리</);
  assert.doesNotMatch(html, /에코디 사역소식/);
  const legacy = renderPublicFeed([], 'church', []);
  assert.match(legacy, /<h1>에코디교회 소식지<\/h1>/);
});

test('subscribe pre-checks the chosen newsletter; all-subscription exists', async () => {
  const { store, call } = await setup();
  const groups = await store.listGroups();
  assert.match(renderSubscribe(groups, 'all'), /value="newsletter-all" checked/);
  assert.match(renderSubscribe(groups, 'mission'), /value="newsletter-mission" checked/);
  const r = await call('/api/sosik/subscribe', { method: 'POST', body: JSON.stringify({ email: 'reader@example.org', groups: ['newsletter-all'], consent: true }) });
  assert.equal(r.status, 200);
});

test('admin opens on the newsletter review tab; migration and schedule are in place', () => {
  const page = renderAdmin();
  assert.match(page, /<button data-tab="news" class="primary">⓪ 소식지 검토<\/button>/);
  assert.match(page, /id="btnSiteAi"/);
  assert.doesNotThrow(() => new Function(page.match(/<script>([\s\S]*)<\/script>/)[1]));
  const sql = readFileSync(new URL('../migrations/202611071600_ministry_news_hub.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS ministry_news_newsletters/);
  assert.match(sql, /'newsletter-all', 'shared'/);
  const reg = readFileSync(new URL('../config/scheduled-jobs-registry.json', import.meta.url), 'utf8');
  assert.match(reg, /"cf:wrangler.ministry-news.toml:0 0 1 \* \*"/);
});
