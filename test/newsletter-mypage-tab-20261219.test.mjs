// 2026-12-19 소유자 지시: 머리글 「소식지」 → 마이페이지 「소식지」 탭(교회·선교회부터).
// 신청 전이면 받기 신청, 신청했으면 실제로 받은(SENT) 소식지 목록.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../ministry-news-core.js';
import { embedScript, NEWSLETTER_IN_MYPAGE, newsletterGroupId } from '../ekodi-newsletter-module.js';
import { createMemoryStore } from '../ministry-news-memory-store.js';

async function setup() {
  const store = createMemoryStore();
  const issue = (id, site, publishedAt, status = 'PUBLISHED') => store.createNewsletter({ id, site, periodLabel: `${publishedAt.slice(0, 7)} 주간`, title: `${id} 제목`, summary: `${id} 요약`, body: '', photos: [], status, publishedAt, createdAt: publishedAt });
  await issue('nl-1', 'church', '2026-12-01');
  await issue('nl-2', 'church', '2026-12-08');
  await issue('nl-3', 'church', '2026-12-15');
  await issue('nl-draft', 'church', '2026-12-16', 'DRAFT');
  await issue('nl-m', 'mission', '2026-12-10');
  const app = createApp({ store, authenticate: async () => ({ data: null }), authenticateMember: async req => (req.headers.get('authorization') === 'Bearer member' ? { userId: 'm1', email: 'Reader@Example.org' } : null), mailer: { status: async () => ({}) }, extraHeaders: {} });
  const call = (path, init = {}) => app(new Request(`https://ekodi.kr${path}`, { ...init, headers: { authorization: 'Bearer member', 'content-type': 'application/json', ...(init.headers || {}) } }));
  return { store, call };
}

test('my API lists published issues of the site and marks only issues actually sent to this email as received', async () => {
  const { store, call } = await setup();
  let d = await (await call('/api/sosik/my?site=church')).json();
  assert.equal(d.subscribed, false);
  assert.equal(d.since, '');
  assert.deepEqual(d.newsletters.map(n => n.id), ['nl-3', 'nl-2', 'nl-1'], '발행본만, 최신순, 다른 사이트 제외');
  assert.ok(d.newsletters.every(n => n.received === false && n.url.startsWith('https://ekodi.kr/sosik/ekodichurch/')));

  d = await (await call('/api/sosik/my?site=church', { method: 'PUT', body: JSON.stringify({ subscribed: true }) })).json();
  assert.equal(d.subscribed, true);
  assert.ok(d.since);
  const recipient = (await store.listRecipients(newsletterGroupId('church'))).find(r => r.email === 'reader@example.org');
  const claimed = await store.claimDelivery({ id: 'dlv-1', dispatchId: 'nl-2', groupId: newsletterGroupId('church'), recipientId: recipient.id, email: recipient.email });
  await store.finishDelivery(claimed, { status: 'SENT', messageId: 'm' });
  const failed = await store.claimDelivery({ id: 'dlv-2', dispatchId: 'nl-3', groupId: newsletterGroupId('church'), recipientId: recipient.id, email: recipient.email });
  await store.finishDelivery(failed, { status: 'FAILED', error: 'x' });
  d = await (await call('/api/sosik/my?site=church')).json();
  assert.deepEqual(d.newsletters.filter(n => n.received).map(n => n.id), ['nl-2'], '실패한 발송은 받은 것으로 치지 않는다');
  assert.ok(d.newsletters.find(n => n.id === 'nl-2').receivedAt);
  assert.equal((await call('/api/sosik/my?site=church', { headers: { authorization: 'Bearer nope' } })).status, 401);
});

test('church and mission headers lose the 소식지 button; the mypage panel is drawn by the embed script', () => {
  assert.deepEqual([...NEWSLETTER_IN_MYPAGE], ['ekodichurch', 'ekodimission', 'cgma'], '마이페이지가 있는 공개 소식지 사이트 모두(허브 제외)');
  const js = embedScript();
  assert.doesNotThrow(() => new Function(js));
  assert.match(js, /var nav=kind==='public'&&IN_MY\.indexOf\(seg\)>=0\?null:/);
  assert.match(js, /function nlPanel\(\)\{var host=document\.querySelector\('\[data-ekodi-newsletter-panel\]'\)/);
  assert.match(js, /'\/api\/sosik\/my\?site='\+encodeURIComponent\(key\)/);
  assert.match(js, /T\('소식지 받기 신청','Subscribe'\)/);
  assert.match(js, /T\('받은 소식지','Received newsletters'\)/);
  assert.match(js, /call\('PUT',\{subscribed:on\}\)/);
  assert.doesNotMatch(js, /innerHTML/, '패널은 DOM 으로만 그린다');
  assert.match(js, /"church":\{"slug":"ekodichurch","name":"에코디교회"\}/);
  assert.match(js, /"mission":\{"slug":"ekodimission","name":"에코디선교회"\}/);
  assert.match(js, /st\.href='\/sosik\/embed\.css\?v=1'/, '선교회 CSP(인라인 스타일 금지) — 바깥 스타일시트로');
  assert.doesNotMatch(js, /createElement\('style'\)/);
});

test('panel stylesheet is served from /sosik/embed.css', async () => {
  const { call } = await setup();
  const r = await call('/sosik/embed.css');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/css/);
  assert.match(await r.text(), /\.ekodi-nl__badge\[data-on="1"\]/);
});
