import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, parseItems, parseTable, classify, selectItems, snippet, feedFor, newsLink, NEWS_SOURCES } from '../local-news-core.js';
import { collectNews, robotsAllows } from '../local-news-collector.js';
import { readNews, submitNews, readNewsAdmin, reviewNews, handleLocalNews } from '../local-news-api.js';
import { legacyCheonggyeCanonicalPath } from '../regional-commerce-program-registry.js';
import { localRegionFromPath } from '../local-region-registry.js';

const NOW = Date.parse('2026-12-29T03:00:00Z');
function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...v) => st(q, v), run: async () => ({ meta: db.prepare(q).run(...a) }), all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) ?? null });
  return { prepare: (q) => st(q) };
}
const rss = (items) => '<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>' + items.map((x) => `<item><title><![CDATA[${x.t}]]></title><link>${x.l}</link><pubDate>${x.d}</pubDate><description><![CDATA[${x.s || ''}]]></description>${x.p ? `<source url="https://p.example">${x.p}</source>` : ''}</item>`).join('') + '</channel></rss>';
const req = (body, ip = '1.1.1.1') => new Request('https://ekodi.kr/api/local-operations/cheonggye/news/submit', { method: 'POST', headers: { origin: 'https://ekodi.kr', 'cf-connecting-ip': ip }, body: JSON.stringify(body) });
const item = { type: 'item', category: 'events', title: '청계 벼룩시장', summary: '토요일에 엽니다', link: 'https://example.com/a', source: '청계 주민모임' };
const send = (db, body, ip, now) => submitNews(db, req(body, ip), body, now);

test('피드에서 제목·설명·날짜·절대 주소를 읽고 연락처는 지운다', () => {
  const s = NEWS_SOURCES.find((x) => x.id === 'mnu-notice');
  const [x] = selectItems(parseFeed(rss([{ t: '2026 겨울 특강 수강생 모집 &amp; 안내', l: '/bbs/www/148/1/artclView.do', d: '20261224', s: '<p>문의 061-450-1234, a@b.ac.kr</p><script>x()</script>겨울 특강을 엽니다.' }]), s), s, NOW);
  assert.equal(x.title, '2026 겨울 특강 수강생 모집 & 안내');
  assert.equal(x.link, 'https://www.mokpo.ac.kr/bbs/www/148/1/artclView.do');
  assert.equal(x.published, '2026-12-24');
  assert.equal(x.category, 'campus');
  assert.doesNotMatch(x.summary, /061|@|script|x\(\)/);
  assert.ok(snippet('가'.repeat(300)).length <= 91);
});
test('게시판 표에서 글만 읽고 개인을 지목하는 공고는 뺀다', () => {
  const s = NEWS_SOURCES.find((x) => x.id === 'muan-announcement');
  const row = (t, h) => `<tr><td>1</td><td><a href="${h}">${t} <span>새로운글</span></a></td><td>청계면</td><td>2026-12-20</td></tr>`;
  const html = '<table><tr><th>번호</th></tr>' + row('청년상가 입주희망자 모집 공고', '?idx=1&amp;mode=view') + row('민방위 통지서 반송에 따른 공시송달 공고', '?idx=2') + row('이동', 'javascript:go(3)') + '</table>';
  const got = selectItems(parseTable(html, s), s, NOW);
  assert.deepEqual(got.map((x) => x.title), ['청년상가 입주희망자 모집 공고']);
  assert.equal(got[0].link, 'https://www.muan.go.kr/www/openmuan/new/announcement?idx=1&mode=view');
});
test('뉴스는 이 지역 소식만, 사건·정치 기사는 빼고 싣는다', () => {
  const s = NEWS_SOURCES.find((x) => x.id === 'news-cheonggye'), d = 'Mon, 28 Dec 2026 01:00:00 GMT';
  const got = selectItems(parseFeed(rss([
    { t: '무안 청계면 겨울 축제 열린다 - 남도신문', l: 'https://news.google.com/1', d, p: '남도신문' },
    { t: '서울 청계천 등불 행사 - 서울일보', l: 'https://news.google.com/2', d, p: '서울일보' },
    { t: '무안서 음주운전 사고 - 남도신문', l: 'https://news.google.com/3', d, p: '남도신문' },
    { t: '무안군 옛 소식 - 남도신문', l: 'https://news.google.com/4', d: 'Mon, 28 Dec 2020 01:00:00 GMT', p: '남도신문' },
  ]), s), s, NOW);
  assert.deepEqual(got.map((x) => [x.title, x.sourceName, x.category]), [['무안 청계면 겨울 축제 열린다', '남도신문', 'events']]);
});
test('상인회에 있던 8개 분야를 모두 이어받고, 소식이 아닌 화면은 뺀다', () => {
  const market = NEWS_SOURCES.filter((x) => x.kind === 'json');
  assert.deepEqual(market.map((x) => x.id.slice(7)), ['support', 'finance', 'education', 'sales', 'event', 'local', 'university', 'safety']);
  const d = 'Mon, 21 Dec 2026 01:00:00 GMT', it = (title, publishedAt = d) => ({ title, source: '중소벤처기업부', url: 'https://www.mss.go.kr/' + encodeURIComponent(title), publishedAt });
  const got = selectItems(parseItems(JSON.stringify({ items: [it('2027년 중앙부처 및 지방정부 창업지원사업 통합공고(상세화면) - 사업공고 - 알림소식'), it('자금지원'), it('【별지 3】 지방보조사업 운영 평가 서식'), it('소상공인 지원사업 통합공고 확인', '')] }), market[0]), market[0], NOW);
  assert.deepEqual(got.map((x) => [x.title, x.category, x.sourceName]), [['2027년 중앙부처 및 지방정부 창업지원사업 통합공고', 'support', '중소벤처기업부']]);
  const muan = { category: 'public', kind: 'table' };
  assert.deepEqual(['무안군 청년상가 입주희망자 모집', '겨울 음악 공연 안내', '한파 대비 안전 점검', '군보 발행', '기간제 채용 공고'].map((t) => classify(t, muan)), ['support', 'events', 'safety', 'public', 'jobs']);
});
test('이미 모은 글도 규칙이 바뀌면 다시 분류하고, 담당자가 고친 글은 그대로 둔다', async () => {
  const db = database(), off = { now: NOW, fetchImpl: async () => new Response('', { status: 503 }) };
  await collectNews(db, off);
  const add = (id, title, reviewer = '') => db.prepare("INSERT INTO local_news_items(id,link,source,source_name,category,title,published,state,origin,reviewer,created) VALUES(?,?,'market-event','무안군청','events',?,'2026-12-20','public','collect',?,'x')").bind(id, 'https://a.kr/' + id, title, reviewer).run();
  await add('1', '전라남도 동부지역본부 - 직원안내 | |'); await add('2', '2026년 무안군 민생안정지원금 지급 공고'); await add('3', '무안군 민생안정지원금 신청 안내', 'boss');
  await collectNews(db, off);
  assert.deepEqual((await readNews(db)).items.map((x) => [x.title.slice(0, 5), x.category]).sort(), [['2026년', 'support'], ['무안군 민', 'events']]);
});
test('robots.txt가 막거나 확인되지 않으면 읽지 않는다', async () => {
  assert.equal(robotsAllows('User-agent: *\nDisallow: /feeds/', '/feeds/videos.xml?x=1'), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /\nAllow: /bbs/*/rssList.do', '/bbs/www/148/rssList.do?row=50'), true);
  assert.equal(robotsAllows('User-agent: Yeti\nDisallow: /\n\nUser-agent: *\nDisallow:', '/a'), true);
  assert.equal(robotsAllows('User-agent: *\nDisallow: /*.xml$', '/mymnu.xml'), false);
  const db = database(), asked = [];
  const report = await collectNews(db, { now: NOW, fetchImpl: async (u) => {
    asked.push(u);
    if (u === 'https://www.mokpo.ac.kr/robots.txt') return new Response('', { status: 404 });
    if (u.startsWith('https://www.mokpo.ac.kr/bbs/www/148/')) return new Response(rss([{ t: '도서관 이용 안내', l: 'http://www.mokpo.ac.kr/bbs/www/148/9/artclView.do', d: '2026-12-28' }]));
    if (u.endsWith('/robots.txt') && u.includes('youtube')) return new Response('User-agent: *\nDisallow: /feeds/videos.xml');
    return new Response('', { status: 503 });
  } });
  assert.equal(report.find((x) => x.source === 'mnu-notice').added, 1);
  assert.match(report.find((x) => x.source === 'mnu-youtube').note, /막음/);
  assert.match(report.find((x) => x.source === 'muan-notice').note, /확인할 수 없어/);
  assert.equal(asked.some((u) => u.includes('muan.go.kr/www') || u.includes('videos.xml')), false);
  const news = await readNews(db);
  assert.deepEqual(news.items.map((x) => [x.title, x.source, x.category]), [['도서관 이용 안내', '국립목포대 일반공지', 'campus']]);
});
test('누구나 보낸 소식은 검토 전에는 보이지 않고, 공개하면 보인다', async () => {
  const db = database();
  await assert.rejects(send(db, { ...item, category: '' }), /분류/);
  await assert.rejects(send(db, { ...item, summary: '' }), /내용/);
  await assert.rejects(send(db, { ...item, source: '' }), /출처/);
  await assert.rejects(send(db, { ...item, link: '' }), /출처 주소/);
  await assert.rejects(send(db, { ...item, link: 'javascript:alert(1)' }), /출처 주소/);
  await assert.rejects(send(db, { ...item, title: '<img>' }), /기호/);
  await send(db, item);
  await assert.rejects(send(db, item), /이미 등록/);
  assert.equal((await readNews(db)).items.length, 0);
  const { pending } = await readNewsAdmin(db);
  assert.equal(pending.length, 1);
  assert.equal('sender' in pending[0], false);
  await reviewNews(db, { type: 'item', id: pending[0].id, state: 'public', category: 'town' }, 'boss@ekodi.kr');
  assert.deepEqual((await readNews(db)).items.map((x) => [x.title, x.category, x.source]), [['청계 벼룩시장', 'town', '청계 주민모임']]);
  await reviewNews(db, { type: 'item', id: pending[0].id, state: 'hidden' }, 'boss@ekodi.kr');
  assert.equal((await readNews(db)).items.length, 0);
});
test('하루 등록 수를 제한하고, 숨은 칸을 채운 자동 등록은 버린다', async () => {
  const db = database();
  for (let i = 0; i < 5; i++) await send(db, { ...item, link: 'https://example.com/' + i });
  await assert.rejects(send(db, { ...item, link: 'https://example.com/9' }), /5건/);
  await send(db, { ...item, link: 'https://example.com/9' }, '2.2.2.2');
  await send(db, { ...item, link: 'https://example.com/10', website: 'x' }, '3.3.3.3');
  assert.equal((await readNewsAdmin(db)).pending.length, 6);
});
test('가게 채널은 공개된 뒤에만 공식 피드를 자동으로 모은다', async () => {
  assert.equal(feedFor('https://blog.naver.com/myshop'), 'https://rss.blog.naver.com/myshop.xml');
  assert.equal(feedFor('https://blog.naver.com/PostView.naver?x=1'), '');
  assert.equal(feedFor('https://www.instagram.com/shop'), '');
  assert.equal(feedFor('http://169.254.169.254/latest'), '');
  assert.equal(newsLink('https://user:pw@example.com/'), '');
  const db = database(), hits = [];
  const fetchImpl = async (u) => { hits.push(u); return u.includes('myshop') ? new Response(rss([{ t: '겨울 메뉴 나왔어요', l: 'https://blog.naver.com/myshop/1', d: '2026-12-28', s: '따뜻한 국밥' }])) : new Response('', { status: 404 }); };
  await send(db, { type: 'channel', category: 'shops', title: '우리가게', summary: '국밥집', link: 'https://blog.naver.com/myshop' });
  await collectNews(db, { now: NOW, fetchImpl });
  assert.equal(hits.some((u) => u.includes('myshop')), false);
  const [c] = (await readNewsAdmin(db)).channels;
  await reviewNews(db, { type: 'channel', id: c.id, state: 'public' }, 'boss@ekodi.kr');
  await collectNews(db, { now: NOW, fetchImpl });
  const news = await readNews(db);
  assert.deepEqual(news.items.map((x) => [x.title, x.source, x.category]), [['겨울 메뉴 나왔어요', '우리가게', 'shops']]);
  assert.ok(news.channels.some((x) => x.name === '우리가게'));
});
test('검토는 관리 권한이 있어야 하고 다른 사이트에서는 등록할 수 없다', async () => {
  const env = { DB: database() }, json = (_, d, status = 200) => Response.json(d, { status });
  const tools = (ok) => ({ json, sameOrigin: (r) => r.headers.get('origin') === 'https://ekodi.kr', access: async () => { if (!ok) throw Object.assign(new Error('권한 없음'), { status: 403 }); return { email: 'boss@ekodi.kr' }; } });
  const post = (origin) => new Request('https://ekodi.kr/x', { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify(item) });
  assert.equal((await handleLocalNews(post('https://evil.example'), env, 'submit', tools(false))).status, 403);
  assert.equal((await handleLocalNews(post(''), env, 'submit', tools(false))).status, 403);
  assert.equal((await handleLocalNews(post('https://ekodi.kr'), env, 'submit', tools(false))).status, 201);
  assert.equal((await handleLocalNews(post('https://ekodi.kr'), env, 'actions', tools(false))).status, 403);
  assert.equal((await handleLocalNews(new Request('https://ekodi.kr/x'), env, 'admin', tools(false))).status, 403);
  assert.equal((await handleLocalNews(new Request('https://ekodi.kr/x'), env, 'admin', tools(true))).status, 200);
});
test('예전 /cheonggye 주소는 /cgconnect로 옮기고 게시판은 그대로 둔다', () => {
  assert.equal(legacyCheonggyeCanonicalPath('/cheonggye'), '/cgconnect');
  assert.equal(legacyCheonggyeCanonicalPath('/cheonggye/admin/news'), '/cgconnect/admin/news');
  assert.equal(legacyCheonggyeCanonicalPath('/cheonggye/pass'), '/cgpass');
  for (const p of ['/cheonggye/board', '/cheonggye/board/api/posts', '/cheonggyepass', '/bbqcheonggye', '/cgconnect']) assert.equal(legacyCheonggyeCanonicalPath(p), '', p);
  assert.equal(localRegionFromPath('/cgconnect/events').region.publicSlug, 'cheonggye');
  assert.equal(localRegionFromPath('/cheonggye'), null);
});
test('숨긴 단추와 입력칸은 모양 지정과 겹쳐도 보이지 않는다', async () => {
  const { newsSection } = await import('../local-news-ui.js');
  assert.match(newsSection(), /\.news-page \[hidden\]\{display:none!important\}/);
});
test('구글 중계 주소는 내보내지 않고, 원문이 있으면 원문만 남긴다', async () => {
  const db = database();
  await readNews(db);
  const add = (id, link, title) => db.prepare("INSERT INTO local_news_items(id,link,source,source_name,category,title,published,state,origin,created) VALUES(?,?,'x','무안군청','support',?,'2026-12-20','public','collect','x')").bind(id, link, title).run();
  await add('1', 'https://news.google.com/rss/articles/A', '무안군 지원금 안내'); await add('2', 'https://news.google.com/rss/articles/B', '창업지원사업 통합공고'); await add('3', 'https://www.mss.go.kr/v?1', '창업지원사업 통합 공고');
  const { items } = await readNews(db);
  assert.equal(JSON.stringify(items).includes('news.google.com'), false);
  assert.deepEqual(items.map((x) => [x.title, x.find]).sort(), [['무안군 지원금 안내', true], ['창업지원사업 통합 공고', false]]);
  assert.match(items.find((x) => x.find).link, /^https:\/\/search\.naver\.com\/search\.naver\?query=/);
  const s = NEWS_SOURCES.find((x) => x.id === 'mss-notice');
  assert.equal(selectItems(parseFeed(rss([{ t: '스마트공장 구축지원사업 모집', l: 'https://www.mss.go.kr/v?2', d: '20261224091552' }]), s), s, NOW)[0].published, '2026-12-24');
});
test('세부 분류는 제목으로 정하고, 다가오는 일정은 날짜가 지나면 빠진다', async () => {
  const { detailOf } = await import('../local-news-core.js');
  assert.deepEqual([['support', '소상공인 경영안정 바우처 지원사업'], ['support', '중소기업 정책자금 융자계획'], ['jobs', '2027년 공개채용(정규직)'], ['jobs', 'H1 INTERNSHIP PROGRAM'], ['campus', '청렴도 평가 결과'], ['town', '무엇이든']].map(([c, t]) => detailOf(c, t)), ['지원금·바우처', '대출·융자', '정규직', '인턴·계약직', '대학 소식', '동네 뉴스']);
  const db = database();
  await assert.rejects(send(db, { ...item, event: '2026-12-28' }, '1.1.1.1', NOW), /오늘 이후/);
  await assert.rejects(send(db, { ...item, event: '내일' }, '1.1.1.1', NOW), /날짜/);
  await send(db, { ...item, event: '2027-01-15' }, '1.1.1.1', NOW);
  const { pending: [p] } = await readNewsAdmin(db);
  assert.equal(p.event, '2027-01-15');
  assert.equal(p.early, 1);
  await send(db, { ...item, link: 'https://example.com/soon', event: '2027-01-02' }, '1.1.1.1', NOW);
  assert.equal((await readNewsAdmin(db)).pending.find((x) => x.event === '2027-01-02').early, 0);
  await reviewNews(db, { type: 'item', id: p.id, state: 'public' }, 'boss@ekodi.kr');
  assert.equal((await readNews(db, NOW)).items[0].event, '2027-01-15');
  assert.equal((await readNews(db, Date.parse('2027-01-16T00:00:00Z'))).items[0].event, '');
});
