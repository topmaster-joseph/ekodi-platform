// SITE-NEWSLETTER-WEEKLY-001 (2026-12-19 회장 지시): 사이트마다 같은 「소식지 관리」 —
// 매주 사이트 AI 초안 → 검토·수정 → 공개/보류 → 구독자 발송. 상인회는 상권 관련 공개 출처를 모은다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApp, createSiteNewsletterDraft, conductNewsletterDrafts, SITES } from '../ministry-news-core.js';
import { createMemoryStore } from '../ministry-news-memory-store.js';
import { weekPeriod, collectSiteSources, sourceSections, composeWeeklyNewsletter, newsletterMailBody, SITE_SOURCES, WEEKLY_CRON } from '../site-newsletter-weekly.js';
import { renderSiteNewsletterAdmin } from '../site-newsletter-admin-page.js';
import { newsletterAdminHref, managedSitesFromContexts, canManageSite, embedScript } from '../ekodi-newsletter-module.js';
import { siteSourcesFor } from '../ministry-news-worker.js';

const SAT = new Date('2026-12-19T12:00:00Z'); // 토요일 21시(KST)
const MON = new Date('2026-12-21T00:00:00Z'); // 월요일 09시(KST) — 주간 자동 초안 시각

test('주간 호수: 이번 주·지난주(KST 월~일), 달을 넘는 주 이름', () => {
  const cur = weekPeriod(SAT, { current: true });
  assert.deepEqual([cur.from, cur.to, cur.label, cur.short], ['2026-12-14', '2026-12-20', '2026년 12월 14일~20일 주간', '12.14~12.20']);
  assert.deepEqual([weekPeriod(SAT).from, weekPeriod(SAT).to], ['2026-12-07', '2026-12-13']);
  const auto = weekPeriod(MON);
  assert.equal(auto.label, cur.label, '월요일 자동 초안 = 방금 끝난 주(관리자가 주중에 만든 초안과 같은 호)');
  assert.equal(weekPeriod(new Date('2027-01-04T00:00:00Z')).label, '2026년 12월 28일~1월 3일 주간');
  assert.equal(cur.endMs - cur.startMs, 7 * 86400000);
  assert.equal(new Date(cur.startMs).toISOString(), '2026-12-13T15:00:00.000Z', 'KST 월요일 0시');
});

// 실제 상인회 공개 API 모양(2026-12-19 ekodi.kr/cgma/api/* 응답 기준)
const FEEDS = {
  '/api/notices': { items: [
    { id: 7, title: '12월 정기총회 결과 안내', content: '…', category: '회의', created_at: '2026-12-17 04:10:00' },
    { id: 1, title: '청계면상인회 홈페이지 공지 게시판을 시작합니다', category: '공지', created_at: '2026-07-29 13:44:47' },
  ] },
  '/api/schedule?month=2026-12': { items: [
    { title: '소상공인 AI 활용교육 8회', category: '교육', startDate: '2026-12-23', startTime: '14:00', place: '상인회 사무실', link: 'https://cgma.or.kr/programs/ai-marketing-2026/' },
    { title: '지난 교육', startDate: '2026-12-03' },
  ] },
  '/api/schedule?month=2027-01': { items: [{ title: '신년 상인회 모임', startDate: '2027-01-02', category: '회의' }] },
  '/api/news?type=support': { items: [
    { title: '소상공인 경영안정 바우처 지원사업 시행 수정 공고', source: '중소벤처기업부', url: 'https://news.google.com/rss/articles/A1', publishedAt: 'Mon, 14 Dec 2026 15:19:01 GMT' },
    { title: '소상공인24 서비스 점검 안내', source: '소상공인24', url: 'https://news.google.com/rss/articles/OLD', publishedAt: 'Tue, 20 Dec 2022 12:51:45 GMT' },
  ] },
  '/api/news?type=finance': { items: [{ title: '소상공인 경영안정 바우처 지원사업 시행 수정 공고', source: '소상공인24', url: 'https://news.google.com/rss/articles/DUP', publishedAt: 'Mon, 14 Dec 2026 01:00:00 GMT' }] },
  '/api/news?type=local': { items: [{ title: '무안군 겨울 축제 참여 상가 모집', source: '무안군', url: 'https://news.google.com/rss/articles/L1', publishedAt: 'Wed, 16 Dec 2026 02:00:00 GMT' }] },
  '/api/news?type=safety': { items: [{ title: '겨울철 화재 예방 안내', source: '무안군', url: 'http://insecure.example/x', publishedAt: 'Thu, 17 Dec 2026 02:00:00 GMT' }] },
};
function fakeFetch({ downFirstOrigin = true } = {}) {
  const calls = [];
  const fetcher = async (url) => {
    calls.push(url);
    if (downFirstOrigin && url.startsWith(SITE_SOURCES.cgma.origins[0])) throw new Error('down');
    const path = url.replace(/^https:\/\/(cgma\.or\.kr|ekodi\.kr\/cgma)/, '');
    const body = FEEDS[path] || { items: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetcher, calls };
}

test('상인회 출처: 앞 주소가 안 되면 다음 공개 주소로, 공지·일정·8개 공고를 모은다', async () => {
  const { fetcher, calls } = fakeFetch();
  const period = weekPeriod(SAT, { current: true });
  const src = await collectSiteSources({ site: 'cgma', period, fetcher });
  assert.equal(src.reached, 10); assert.equal(src.total, 10);
  assert.equal(src.notices.length, 2); assert.equal(src.schedule.length, 3);
  assert.ok(calls.some(u => u === 'https://cgma.or.kr/api/notices'), '두 번째 주소(cgma.or.kr)로 넘어간다');
  assert.equal(await collectSiteSources({ site: 'cgma', period, fetcher: async () => { throw new Error('x'); } }), null, '하나도 닿지 않으면 null');
  assert.equal(await collectSiteSources({ site: 'church', period, fetcher }), null, '출처가 없는 사이트');
});

test('상권 섹션: 그 주에 올라온 것만, 같은 제목 한 번, 다가오는 2주 일정, https 링크만', async () => {
  const { fetcher } = fakeFetch();
  const period = weekPeriod(SAT, { current: true });
  const sources = await collectSiteSources({ site: 'cgma', period, fetcher });
  const sections = sourceSections({ site: 'cgma', period, sources, now: SAT });
  const by = Object.fromEntries(sections.map(s => [s.label, s.lines]));
  assert.deepEqual(Object.keys(by), ['상인회 소식', '다가오는 일정 (2주)', '지원사업 · 자금', '지역 · 행사', '안전 · 환경']);
  assert.equal(by['상인회 소식'].length, 1, '7월 공지는 빠진다');
  assert.match(by['상인회 소식'][0], /^• 12월 정기총회 결과 안내 \(상인회 회의 · 12\.17\) \| https:\/\/cgma\.or\.kr\/notices\/7$/);
  assert.deepEqual(by['다가오는 일정 (2주)'].map(l => l.split(' (')[0]), ['• 소상공인 AI 활용교육 8회', '• 신년 상인회 모임']);
  assert.equal(by['지원사업 · 자금'].length, 1, '2022년 공고와 같은 제목 중복은 빠진다');
  assert.match(by['지원사업 · 자금'][0], /중소벤처기업부 · 12\.15\) \| https:\/\/news\.google\.com\/rss\/articles\/A1$/);
  assert.doesNotMatch(by['안전 · 환경'][0], /http:\/\//, 'https 가 아닌 링크는 싣지 않는다');
});

test('상인회 주간 초안: 상권소식 제목·머리말·원문 확인 안내, 소식이 없으면 [확인필요]', async () => {
  const { fetcher } = fakeFetch();
  const period = weekPeriod(SAT, { current: true });
  const sources = await collectSiteSources({ site: 'cgma', period, fetcher });
  const d = composeWeeklyNewsletter({ site: 'cgma', period, sources, now: SAT });
  assert.equal(d.title, '청계면상인회 주간 상권소식 (12.14~12.20)');
  assert.match(d.body, /^청계면 상인 여러분/);
  assert.match(d.body, /## 지원사업 · 자금\n• 소상공인 경영안정 바우처/);
  assert.match(d.body, /각 기관 원문에서 꼭 확인/);
  assert.doesNotMatch(d.body, /\[확인필요/);
  assert.equal(d.needsReview, false); assert.equal(d.itemCount, 6);
  assert.match(d.summary, /^12월 정기총회 결과 안내 · /);
  const empty = composeWeeklyNewsletter({ site: 'cgma', period, sources: null, now: SAT });
  assert.equal(empty.itemCount, 0); assert.equal(empty.needsReview, true); assert.match(empty.body, /\[확인필요: 이번 주에 모인 소식이 없습니다/);
});

const operator = { userId: 'u1', email: 'topmaster.joseph@gmail.com', role: 'operator', orgs: ['church', 'mission'], token: 't' };
function harness({ session = operator, sender = { address: 'cgma4989@gmail.com', ready: true } } = {}) {
  const store = createMemoryStore();
  const sent = [];
  const mailer = { status: async () => ({ church: { address: 'ekodichurch@gmail.com', ready: true }, cgma: sender }), send: async (s, key, msg) => { sent.push({ key, ...msg }); return `m${sent.length}`; } };
  const { fetcher } = fakeFetch();
  const app = createApp({ store, authenticate: async () => ({ data: session }), mailer, extraHeaders: {}, siteSources: siteSourcesFor({}, fetcher), clock: () => new Date(SAT) });
  const call = (path, init = {}) => app(new Request(`https://ekodi.kr${path}`, { ...init, headers: { authorization: 'Bearer t', 'content-type': 'application/json', ...(init.headers || {}) } }));
  const j = async (path, init) => { const r = await call(path, init); return { status: r.status, body: await r.json() }; };
  return { store, call, j, sent };
}

test('월요일 자동: 소식이 없는 사이트는 건너뛰고, 손대지 않은 초안은 새로 고치고, 사람이 고친 초안은 그대로', async () => {
  const { store } = harness();
  const { fetcher } = fakeFetch();
  const sources = siteSourcesFor({}, fetcher);
  const auto = await conductNewsletterDrafts({ store, now: MON, sources, scheduled: true });
  const cg = auto.results.find(r => r.site === 'cgma');
  assert.equal(cg.created, true);
  assert.ok(auto.results.filter(r => r.site !== 'cgma').every(r => r.skipped === 'empty'), '모인 소식이 없는 사이트는 빈 초안을 만들지 않는다');
  const again = await createSiteNewsletterDraft({ store, site: 'cgma', now: new Date(MON.getTime() + 3600e3), sources });
  assert.equal(again.refreshed, true, '손대지 않은 자동 초안은 최신 출처로 새로 고침');
  const n = again.newsletter;
  await store.updateNewsletter(n.id, { body: n.body + '\n• 회장님 추가 문장', updatedAt: new Date().toISOString() });
  const kept = await createSiteNewsletterDraft({ store, site: 'cgma', now: new Date(MON.getTime() + 7200e3), sources });
  assert.equal(kept.refreshed, undefined); assert.match(kept.newsletter.body, /회장님 추가 문장/);
  assert.equal((await store.listNewsletters()).filter(x => x.site === 'cgma').length, 1, '같은 주는 한 호');
});

test('관리 화면 API: 이번 주 초안 → 수정 → 공개 → 테스트 메일 → 구독자 발송(공개한 호만, 한 사람에 한 번)', async () => {
  const { store, j, sent } = harness();
  for (const email of ['a@example.org', 'b@example.org', 'gone@example.org']) await store.upsertRecipient({ groupId: 'newsletter-cgma', name: '', email, phone: '', consentSource: 'my_page', consentBy: email });
  const gone = (await store.listRecipients('newsletter-cgma')).find(r => r.email === 'gone@example.org');
  await store.updateRecipient(gone.id, { unsubscribedAt: new Date().toISOString() });
  const status = await j('/api/sosik/admin/site-status?site=cgma');
  assert.equal(status.status, 200);
  assert.deepEqual([status.body.subscribers, status.body.sender.address, status.body.sender.ready, status.body.schedule, status.body.hasSources], [2, 'cgma4989@gmail.com', true, '매주 월요일 오전 9시', true]);
  const made = await j('/api/sosik/admin/newsletters/draft', { method: 'POST', body: JSON.stringify({ site: 'cgma', current: true }) });
  assert.equal(made.status, 201); assert.match(made.body.message, /초안을 만들었습니다 \(소식 \d+건\)/);
  const id = made.body.newsletter.id;
  assert.equal((await j(`/api/sosik/admin/newsletters/${id}/send`, { method: 'POST', body: '{}' })).status, 409, '공개 전에는 발송하지 않는다');
  assert.equal((await j(`/api/sosik/admin/newsletters/${id}/publish`, { method: 'POST', body: '{}' })).status, 200);
  const test1 = await j(`/api/sosik/admin/newsletters/${id}/test`, { method: 'POST', body: '{}' });
  assert.equal(test1.status, 200); assert.equal(sent.at(-1).to, 'topmaster.joseph@gmail.com'); assert.equal(sent.at(-1).key, 'cgma');
  assert.match(sent.at(-1).subject, /^\[테스트\] 청계면상인회 주간 상권소식/);
  const send = await j(`/api/sosik/admin/newsletters/${id}/send`, { method: 'POST', body: '{}' });
  assert.equal(send.status, 200); assert.equal(send.body.sentNow, 2);
  assert.deepEqual(sent.slice(-2).map(m => m.to).sort(), ['a@example.org', 'b@example.org'], '수신거부한 사람은 빠진다');
  assert.match(sent.at(-1).body, /웹에서 보기: https:\/\/ekodi\.kr\/sosik\/cgma\/n\/nl-/);
  assert.match(sent.at(-1).body, /더 받지 않으시려면: https:\/\/ekodi\.kr\/sosik\/unsubscribe\?t=/);
  assert.match(sent.at(-1).body, /\n {2}https:\/\/news\.google\.com\/rss\/articles\/A1/, '원문 주소는 다음 줄');
  const twice = await j(`/api/sosik/admin/newsletters/${id}/send`, { method: 'POST', body: '{}' });
  assert.equal(twice.body.sentNow, 0); assert.match(twice.body.message, /이미 모든 구독자에게 보냈습니다/);
  const list = await j('/api/sosik/admin/newsletters?site=cgma');
  assert.equal(list.body.newsletters[0].sentCount, 2); assert.match(list.body.newsletters[0].issuePath, /^\/sosik\/cgma\/n\/nl-/);
});

test('발송 메일이 연결되지 않으면 연결 주소와 함께 멈춘다', async () => {
  const { j } = harness({ sender: { address: 'cgma4989@gmail.com', ready: false, reason: '에코디 메일에 아직 연결되지 않은 계정입니다' } });
  const made = await j('/api/sosik/admin/newsletters', { method: 'POST', body: JSON.stringify({ site: 'cgma', title: '' }) });
  const r = await j(`/api/sosik/admin/newsletters/${made.body.newsletter.id}/test`, { method: 'POST', body: '{}' });
  assert.equal(r.status, 409); assert.equal(r.body.connectUrl, 'https://ekodi.kr/mail/admin');
  assert.match(made.body.newsletter.periodLabel, /주간$/, '직접 쓰기도 이번 주 호');
});

test('사이트 관리자는 자기 사이트만: 상인회 관리자(cheonggye 테넌트)도 상인회 소식지를 관리한다', async () => {
  assert.deepEqual(managedSitesFromContexts([{ tenant: 'cheonggye', authorization_role: 'tenant_admin' }]), ['cgma']);
  const admin = { userId: 'u9', email: 'chongmu@cgma.kr', role: 'tenant_admin', orgs: [], sites: ['cgma'], token: 't' };
  const { j } = harness({ session: admin });
  assert.equal((await j('/api/sosik/admin/site-status?site=cgma')).status, 200);
  assert.equal((await j('/api/sosik/admin/site-status?site=mnubiz')).status, 403);
  assert.equal(canManageSite(admin, 'church'), false);
});

test('공개 미리보기(저장 안 함)와 공개 호의 원문 링크', async () => {
  const { call, j } = harness();
  const pv = await call('/api/sosik/preview?site=cgma');
  assert.equal(pv.status, 200); assert.match(pv.headers.get('cache-control'), /max-age=1800/);
  const body = await pv.json();
  assert.equal(body.sourcesReached, '10/10'); assert.ok(body.itemCount > 0);
  const made = await j('/api/sosik/admin/newsletters/draft', { method: 'POST', body: JSON.stringify({ site: 'cgma' }) });
  await j(`/api/sosik/admin/newsletters/${made.body.newsletter.id}/publish`, { method: 'POST', body: '{}' });
  const issue = await (await call(`/sosik/cgma/n/${made.body.newsletter.id}`)).text();
  assert.match(issue, /<a href="https:\/\/news\.google\.com\/rss\/articles\/A1" target="_blank" rel="noopener nofollow">원문<\/a>/);
  assert.match(await (await call('/sosik/cgma')).text(), /매주 전합니다/);
});

test('모든 사이트 같은 관리 화면: 사이트 고정·자체 머리는 프레임에서 숨김·사용자 자료는 textContent', async () => {
  for (const key of Object.keys(SITES)) {
    const page = renderSiteNewsletterAdmin(key);
    assert.match(page, new RegExp(`"site":"${key}"`));
    assert.match(page, /이번 주 초안 만들기/); assert.match(page, /매주 월요일 오전 9시/);
    const script = page.match(/<script>[^<]*?\((function siteNewsletterAdminClient[\s\S]*?)\)\((\{.*?\})\);<\/script>/);
    assert.ok(script, key); assert.doesNotThrow(() => new Function(`return (${script[1]})`), key);
    assert.doesNotMatch(script[1], /innerHTML/, '목록·본문은 textContent 로만');
  }
  assert.match(renderSiteNewsletterAdmin('cgma'), /지난주 상권 소식을 모아/);
  assert.match(renderSiteNewsletterAdmin('church'), /편지·보고 발송 화면 ↗/, '교회·선교회는 편지·보고 화면 링크도');
  assert.doesNotMatch(renderSiteNewsletterAdmin('cgma'), /편지·보고 발송 화면/);
});

test('배포 번들러의 __name 이 붙어도 관리 화면 스크립트가 멈추지 않는다', () => {
  const page = renderSiteNewsletterAdmin('mission');
  const script = page.match(/<script>([^<]*?\(function siteNewsletterAdminClient[\s\S]*?)<\/script>/)[1];
  // 운영 번들처럼 안쪽 함수마다 __name(fn, "이름") 호출을 넣어 실행한다. 로그인 전이면 로그인 안내가 보여야 한다.
  const bundled = script.replace("const API = '/api/sosik/admin';", "$& __name(h, 'h'); __name(load, 'load');");
  assert.notEqual(bundled, script);
  const nodes = {}; const el = id => (nodes[id] ||= { hidden: id === 'need' || id === 'app' });
  const win = {}; win.top = win.self = win;
  new Function('document', 'window', 'location', 'localStorage', 'sessionStorage', bundled)(
    { getElementById: el, referrer: '' }, win, { href: 'https://ekodi.kr/sosik/ekodimission/admin' }, { getItem: () => null }, { getItem: () => '' });
  assert.equal(nodes.need.hidden, false);
  assert.match(nodes.loginLink.href, /return_to=/);
});

test('사이트관리 메뉴 주소와 공개 머리글 링크 범위', () => {
  assert.equal(newsletterAdminHref('cgma'), '/sosik/cgma/admin?embed=my');
  assert.equal(newsletterAdminHref('ekodi-church'), '/sosik/ekodichurch/admin?embed=my');
  assert.equal(newsletterAdminHref('ekodi-biz'), '/sosik/ekodibiz/admin?embed=my');
  assert.equal(newsletterAdminHref('mokpo-presbytery'), '/sosik/mokpo-presbytery/admin?embed=my');
  assert.equal(newsletterAdminHref('unknown-site'), '');
  assert.doesNotMatch(embedScript(), /mnubiz/, '새 사이트는 첫 호 전까지 머리글에 「소식지」를 자동으로 달지 않는다');
});

test('배포 설정: 매주 월요일 cron, 상인회 발송 메일, 배포 레인이 새 파일을 본다', () => {
  const toml = readFileSync(new URL('../wrangler.ministry-news.toml', import.meta.url), 'utf8');
  assert.ok(toml.includes(`"${WEEKLY_CRON}"`));
  assert.match(WEEKLY_CRON, / MON$/, 'Cloudflare 는 1=일요일 — 요일은 이름으로 적는다');
  assert.match(toml, /SENDER_CGMA = "cgma4989@gmail\.com"/);
  const wf = readFileSync(new URL('../.github/workflows/deploy-ministry-news.yml', import.meta.url), 'utf8');
  for (const f of ['site-newsletter-weekly.js', 'site-newsletter-admin-page.js', 'ekodi-newsletter-module.js', 'test/site-newsletter-weekly.test.mjs']) assert.ok(wf.includes(`'${f}'`), f);
  assert.match(wf, /node --test test\/ministry-news-hub\.test\.mjs test\/site-newsletter-weekly\.test\.mjs/);
  const sql = readFileSync(new URL('../migrations/202611071600_ministry_news_hub.sql', import.meta.url), 'utf8');
  assert.match(sql, /'newsletter-mnubiz', 'shared'/);
});

test('메일 본문: 소제목은 ■, 주소는 다음 줄, 수신거부 링크', () => {
  const n = { site: 'cgma', title: '청계면상인회 주간 상권소식 (12.14~12.20)', body: '머리말\n\n## 지원사업 · 자금\n• 공고 (기관 · 12.15) | https://x.example/a' };
  const text = newsletterMailBody(n, { name: '정찬균', unsubToken: 'tok' }, { issueUrl: 'https://ekodi.kr/sosik/cgma/n/nl-1' });
  assert.match(text, /^정찬균 님께\n\n청계면상인회 주간 상권소식/);
  assert.match(text, /■ 지원사업 · 자금\n• 공고 \(기관 · 12\.15\)\n {2}https:\/\/x\.example\/a/);
  assert.match(text, /\?t=tok$/);
});

test('모든 사이트 「사이트관리」에 같은 「소식 · 소식지 관리」 탭(권한 있을 때), 상인회는 자체 마이페이지에', async () => {
  const { siteAdminHubMenuForSite } = await import('../site-member-menu.js');
  // SITE-ADMIN-HUB-CATEGORY-001 (2026-12-23): 선교회는 소식지 관리가 「소통 · 홍보」 분류 안에 있으므로 메뉴 키(sosik)로 찾는다.
  const tab = (subject, opts) => (siteAdminHubMenuForSite(subject, opts)?.groups || []).flatMap(g => g.items).find(i => i.key === 'sosik') || null;
  assert.equal(tab('ekodi-church', { platformAdmin: true }).href, '/sosik/ekodichurch/admin?embed=my');
  assert.equal(tab('ekodimission', { platformAdmin: true }).href, '/sosik/ekodimission/admin?embed=my');
  for (const [subject, root, slug] of [['mnubiz', '/mnubiz/admin', 'mnubiz'], ['jubilee', '/jubilee/admin', 'jubilee'], ['open', '/open/admin', 'open'], ['ekodi-biz', '/ekodibiz/admin', 'ekodibiz'], ['mokpo-presbytery', '/mokpo-presbytery/admin', 'mokpo-presbytery'], ['hammu', '/hammu/admin', 'hammu']]) {
    const t = tab(subject, { role: 'tenant_admin', canManage: true, adminRoot: root, workspaceAdmin: true });
    assert.deepEqual([t?.label, t?.href], ['소식지 관리', `/sosik/${slug}/admin?embed=my`], subject);
  }
  assert.equal(tab('cgma', { platformAdmin: true, adminRoot: '/cgma/admin', workspaceAdmin: true }), null, '상인회는 /cgma/my/ 사이트관리 첫 줄에 이미 있다');
  assert.equal(tab('mnubiz', { role: 'viewer', canManage: true, adminRoot: '/mnubiz/admin', workspaceAdmin: true }), null, '조회 권한에는 없다');
  assert.deepEqual(managedSitesFromContexts([{ tenant: 'mnubiz', authorization_role: 'admin' }, { tenant: 'hammu', authorization_role: 'member' }]), ['mnubiz']);
});
