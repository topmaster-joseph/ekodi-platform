// 청계잇다 지역소식(2026-12-29 회장 지시). 대학·공공기관·상가의 공개 소식을 제목, 짧은 설명, 출처 링크로만 모은다.
// 본문과 사진은 복제하지 않는다. 누구나 보낸 소식·채널은 담당자 검토 뒤에만 공개한다.
export const NEWS_REGION = 'local:cheonggye';
export const NEWS_CATEGORIES = Object.freeze([
  { id: 'support', label: '지원·자금' },
  { id: 'grow', label: '교육·판로' },
  { id: 'events', label: '행사·축제' },
  { id: 'campus', label: '대학' },
  { id: 'public', label: '무안·행정' },
  { id: 'jobs', label: '일자리' },
  { id: 'shops', label: '상가·맛집' },
  { id: 'safety', label: '안전·환경' },
  { id: 'town', label: '동네뉴스' },
]);
const CATEGORY_IDS = new Set(NEWS_CATEGORIES.map((c) => c.id));
export const isNewsCategory = (id) => CATEGORY_IDS.has(id);
export const NEWS_KEEP_DAYS = 180;

const MOKPO = 'https://www.mokpo.ac.kr/bbs/www/';
const MUAN = 'https://www.muan.go.kr/www/openmuan/';
// 상인회 홈페이지에 있던 소식 8개 분야(2026-12-29 이관). 상인회 사이트가 이미 쓰는 공개 자료 주소에서 가져온다.
const market = (type, name, category) => ({ id: 'market-' + type, name, kind: 'json', category, page: '', feed: 'https://ekodi.kr/cgma/api/news?type=' + type });
const googleNews = (q) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=ko&gl=KR&ceid=KR:ko';
// page: 사람이 보는 주소, feed: 수집 주소. kind가 link면 수집하지 않고 채널 목록에만 보인다.
export const NEWS_SOURCES = Object.freeze([
  { id: 'mnu-notice', name: '국립목포대 일반공지', kind: 'rss', category: 'campus', page: 'https://www.mokpo.ac.kr/www/308/subview.do', feed: MOKPO + '148/rssList.do?row=50' },
  { id: 'mnu-academic', name: '국립목포대 학사공지', kind: 'rss', category: 'campus', page: 'https://www.mokpo.ac.kr/www/309/subview.do', feed: MOKPO + '149/rssList.do?row=50' },
  { id: 'mnu-jobs', name: '국립목포대 취업공지', kind: 'rss', category: 'jobs', page: 'https://www.mokpo.ac.kr/www/312/subview.do', feed: MOKPO + '151/rssList.do?row=50' },
  { id: 'mnu-media', name: '국립목포대 소식', kind: 'rss', category: 'campus', page: 'https://www.mokpo.ac.kr/www/395/subview.do', feed: MOKPO + '128/rssList.do?row=50' },
  { id: 'mnu-youtube', name: '국립목포대 유튜브', kind: 'rss', category: 'campus', page: 'https://www.youtube.com/channel/UCxm4lw_qATcnrFNboXcjkiA', feed: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCxm4lw_qATcnrFNboXcjkiA' },
  { id: 'mnu-blog', name: '국립목포대 블로그', kind: 'rss', category: 'campus', page: 'https://blog.naver.com/mymnu', feed: 'https://rss.blog.naver.com/mymnu.xml' },
  { id: 'mnu-instagram', name: '국립목포대 인스타그램', kind: 'link', category: 'campus', page: 'https://www.instagram.com/mnu__official' },
  { id: 'muan-notice', name: '무안군청 공지사항', kind: 'table', category: 'public', page: MUAN + 'new/notice', feed: MUAN + 'new/notice' },
  { id: 'muan-announcement', name: '무안군청 고시공고', kind: 'table', category: 'public', page: MUAN + 'new/announcement', feed: MUAN + 'new/announcement' },
  { id: 'muan-jobs', name: '무안군청 구인·구직', kind: 'table', category: 'jobs', page: MUAN + 'participation/job_offer', feed: MUAN + 'participation/job_offer' },
  { id: 'mss-notice', name: '중소벤처기업부 사업공고', kind: 'rss', category: 'support', page: 'https://www.mss.go.kr/site/smba/ex/bbs/List.do?cbIdx=310', feed: 'https://mss.go.kr/rss/smba/board/310.do' },
  market('support', '소상공인 지원사업', 'support'),
  market('finance', '소상공인 자금·대출', 'support'),
  market('education', '소상공인 교육·컨설팅', 'grow'),
  market('sales', '소상공인 판로·마케팅', 'grow'),
  market('event', '상권행사', 'events'),
  market('local', '무안·지역', 'public'),
  market('university', '목포대소식', 'campus'),
  market('safety', '안전·환경', 'safety'),
  { id: 'news-cheonggye', name: '청계면 뉴스', kind: 'news', category: 'town', page: '', feed: googleNews('무안 청계면') },
  { id: 'news-mnu', name: '국립목포대 뉴스', kind: 'news', category: 'campus', page: '', feed: googleNews('국립목포대') },
  { id: 'news-muan', name: '무안군 뉴스', kind: 'news', category: 'town', page: '', feed: googleNews('무안군 상권 OR 축제 OR 청년 OR 소상공인') },
  { id: 'cgma', name: '청계면상인회', kind: 'link', category: 'shops', page: 'https://ekodi.kr/cgma' },
  { id: 'bbqcg', name: 'BBQ 무안청계점', kind: 'link', category: 'shops', page: 'https://ekodi.kr/bbqcg' },
  { id: 'pizzamaru', name: '피자마루 목포대점', kind: 'link', category: 'shops', page: 'https://ekodi.kr/pizzamaru' },
]);

export const newsTables = [
  "CREATE TABLE IF NOT EXISTS local_news_items(id TEXT PRIMARY KEY, link TEXT NOT NULL UNIQUE, source TEXT NOT NULL, source_name TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', published TEXT NOT NULL DEFAULT '', state TEXT NOT NULL, origin TEXT NOT NULL, sender TEXT NOT NULL DEFAULT '', reviewer TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)",
  'CREATE INDEX IF NOT EXISTS local_news_items_list ON local_news_items(state,published)',
  "CREATE TABLE IF NOT EXISTS local_news_channels(id TEXT PRIMARY KEY, link TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', feed TEXT NOT NULL DEFAULT '', state TEXT NOT NULL, sender TEXT NOT NULL DEFAULT '', reviewer TEXT NOT NULL DEFAULT '', created TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS local_news_runs(source TEXT PRIMARY KEY, checked TEXT NOT NULL, found INTEGER NOT NULL, added INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '')",
];
const ready = new WeakSet();
export async function ensureNewsTables(db) {
  if (ready.has(db)) return;
  for (const q of newsTables) await db.prepare(q).run();
  // 행사·일정 날짜(등록하는 사람이 적는 값). 이미 있으면 그대로 둔다.
  try { await db.prepare("ALTER TABLE local_news_items ADD COLUMN event_date TEXT NOT NULL DEFAULT ''").run(); } catch (e) { if (!/duplicate column/i.test(String(e?.message || e))) throw e; }
  ready.add(db);
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };
const decode = (v) => String(v || '').replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, d, h, n) => {
  const code = d ? Number(d) : h ? parseInt(h, 16) : 0;
  if (code) return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
  return ENTITIES[n.toLowerCase()] ?? m;
});
/** 태그·개체를 없애고 한 줄 글로 만든다. RSS 설명은 한 번 더 이스케이프된 경우가 있어 두 번 푼다. */
export function plain(v, max = 300) {
  let s = String(v || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  for (let i = 0; i < 2; i++) s = decode(s).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<\/?[a-z][^>]*>/gi, ' ');
  return s.replace(/[\x00-\x1f\u200b\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
/** 짧은 설명만 남긴다. 연락처와 이메일은 원문에서 확인하도록 지운다. */
export function snippet(v) {
  const s = plain(v, 2000)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '')
    .replace(/(?:\+?82[-\s]?)?\(?0\d{1,2}\)?[-.\s]?\d{3,4}[-.\s]\d{4}/g, '')
    .replace(/\s+/g, ' ').trim().replace(/[\s(※*·-]*(문의|문의처|연락처|전화|이메일)\s*[:：]?\s*\)?$/, '');
  return s.length > 90 ? s.slice(0, 90).replace(/\s+\S*$/, '') + '…' : s;
}
export function newsDate(v) {
  // 목포대는 20261229, 중소벤처기업부는 20261229091552처럼 구분 없이 적는다.
  const s = plain(v, 60), m = s.match(/(20\d\d)[-./]\s?(\d{1,2})[-./]\s?(\d{1,2})/) || s.match(/^(20\d\d)([01]\d)([0-3]\d)(?:\d{6})?$/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t + 9 * 3600000).toISOString().slice(0, 10) : '';
}
export function newsLink(v, base) {
  try {
    const u = new URL(decode(String(v || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim(), base);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return '';
    if (u.hostname === 'www.mokpo.ac.kr' || u.hostname === 'www.muan.go.kr') u.protocol = 'https:';
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|jsessionid)/i.test(k)) u.searchParams.delete(k);
    u.pathname = u.pathname.replace(/;jsessionid=[^/]*/i, '');
    u.hash = '';
    return u.toString().slice(0, 500);
  } catch { return ''; }
}

const RULES = [
  ['jobs', /채용|구인|근로자 모집|직원 모집|알바|아르바이트|인턴 모집|강사 모집|모십니다|구합니다/],
  ['support', /소상공인|지원사업|정책자금|지원금|보조금|대출|융자|보증|바우처|창업|청년상가/],
  ['events', /축제|행사|공연|전시|대회|공모전|페스타|박람회|콘서트|체험/],
  ['grow', /교육|강좌|강연|특강|수강생|참여자|참가자|프로그램|아카데미|컨설팅|설명회|판로|입점/],
  ['safety', /안전|재난|환경|쓰레기|주차|위생|방역|이동중지|한파|폭설|단수|산불/],
];
/** 대학 글은 대학 탭에 두되 채용만 일자리로 보낸다. 그 밖의 글은 제목으로 분야를 정한다. */
export function classify(title, source) {
  if (['jobs', 'shops'].includes(source.category)) return source.category;
  const hit = RULES.find(([, re]) => re.test(title))?.[0];
  return hit && (source.category !== 'campus' || hit === 'jobs') ? hit : source.category;
}
// 검색으로 모은 공공기관 글에는 메뉴 화면이나 서식 파일이 섞여 있어 소식 제목만 고른다.
const REAL_NOTICE = /공고|모집|신청|안내|개최|접수|선정|지급|할인|축제|행사|특강|박람회|점검|지원사업|시행|운영|추진|열린다|연다/;
const NOT_NOTICE = /부서안내|직원안내|결과보고|수질현황|별지|서식|양식|^사진|평가 결과|기획서|\.(hwpx?|pdf|xlsx?)/i;
// 세부 분류(2026-12-29 회장 지시: 큰 분류는 선택 상자, 세부 분류는 한 번에 최종 글이 보이게). 제목으로 정하고, 맞는 것이 없으면 마지막 항목이다.
const DETAILS = {
  support: [['지원금·바우처', /바우처|지원금|보조금|캐시백|상품권/], ['대출·융자', /대출|융자|자금|보증/], ['창업', /창업|청년상가/], ['수출', /수출|글로벌|해외/], ['제조·기술', /제조|공장|스마트|기술|R&D|장비/], ['사업 공고']],
  grow: [['컨설팅·판로', /컨설|컨설턴트|판로|입점|마케팅/], ['교육·강좌']],
  events: [['할인 행사', /할인|캐시백|쿠폰|세일/], ['축제·공연', /축제|공연|콘서트|음악|전시|페스타/], ['대회·공모전', /대회|공모/], ['체험·모임']],
  campus: [['학사·수강', /학사|수강|졸업|휴학|복학|계절학기|성적|학점|전과|수업/], ['장학·등록금', /장학|등록금|학자금|근로/], ['비교과·특강', /프로그램|특강|비교과|상담|캠프|교육|아카데미|멘토/], ['입학', /입학|신입생|편입|입시|모집요강/], ['대학 소식']],
  public: [['모집·신청', /모집|신청|접수/], ['생활 안내']],
  jobs: [['정규직', /정규직|공개채용|공채/], ['인턴·계약직', /인턴|INTERN|계약직|기간제|체험형/i], ['알바·단기', /알바|아르바이트|단기|근로자/], ['설명회·취업 행사', /설명회|박람회|특강|프로그램/], ['그 밖의 채용']],
  shops: [['새 메뉴·상품', /메뉴|신상|출시|입고/], ['할인·이벤트', /할인|이벤트|쿠폰|세일/], ['가게 소식']],
  safety: [['날씨·재난', /한파|폭설|폭염|태풍|재난|산불|호우/], ['환경·위생', /환경|쓰레기|위생|방역|수질/], ['안전 안내']],
  town: [['동네 뉴스']],
};
export const detailOf = (category, title) => (DETAILS[category] || [['소식']]).find(([, re]) => !re || re.test(title))[0];
export const detailOrder = (category) => (DETAILS[category] || []).map(([name]) => name);

// 개인을 지목하는 공고와 사건·정치 기사는 자동으로 싣지 않는다.
const SKIP_NOTICE = /공시송달|개인정보|처리명령|체납|압류|반송|과태료|합격자|면접 대상|징계|입찰결과|통지서/;
const SKIP_NEWS = /사망|숨진|숨져|시신|살해|살인|성폭|성추행|추행|음주운전|구속|피의자|체포|자살|극단적|마약|폭행|횡령|참사|추락|탄핵|후보|선거|공천|정당|고소|고발|기소|혐의/;
const HERE = /무안|목포대|청계면|도림리|승달/;

/** 구글 뉴스 중계 주소는 방문자에게 막히는 일이 있어(2026-12-29 확인) 제목으로 원문을 찾는 검색 주소를 준다. */
export const isRelayLink = (link) => /^https?:\/\/news\.google\.com\//i.test(link);
export const findLink = (title, source) => 'https://search.naver.com/search.naver?query=' + encodeURIComponent((title.slice(0, 80) + ' ' + source).trim());

const field = (block, name) => block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'))?.[1] || '';
export function parseFeed(xml, source) {
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) throw new Error('피드 형식이 아님');
  return [...String(xml).matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map(([, , b]) => {
    const isNews = source.kind === 'news', publisher = plain(field(b, 'source'), 40);
    let title = plain(field(b, 'title'), 160);
    if (isNews && publisher && title.endsWith(' - ' + publisher)) title = title.slice(0, -publisher.length - 3).trim();
    const href = field(b, 'link') || b.match(/<link[^>]*\bhref=["']([^"']+)/i)?.[1];
    return {
      title, link: newsLink(href, source.feed),
      summary: isNews ? '' : snippet(field(b, 'description') || field(b, 'media:description') || field(b, 'summary')),
      published: newsDate(field(b, 'pubDate') || field(b, 'published') || field(b, 'dc:date') || field(b, 'updated')),
      sourceName: isNews && publisher ? publisher : source.name,
    };
  });
}
/** 상인회 소식 자료(JSON). 기관 안내 첫 화면으로 가는 대체 항목은 날짜가 없어 뒤에서 걸러진다. */
export function parseItems(body, source) {
  return (JSON.parse(body).items || []).map((x) => ({
    title: plain(x.title, 160).replace(/\s*\(상세화면\).*$/, '').replace(/\s[|｜](\s.*)?$/, ''),
    link: newsLink(x.url, source.feed), summary: '', published: newsDate(x.publishedAt), sourceName: plain(x.source, 40) || source.name,
  }));
}
/** 표로 된 게시판 목록: 한 줄(tr)에 제목 링크와 날짜가 함께 있는 것만 읽는다. */
export function parseTable(html, source) {
  return [...String(html).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].flatMap(([, row]) => {
    const anchors = [...row.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: m[1], text: plain(m[2], 160) }));
    const a = anchors.filter((x) => !/^(javascript:|#)/i.test(x.href)).sort((x, y) => y.text.length - x.text.length)[0];
    const dates = plain(row, 2000).match(/20\d\d-\d\d-\d\d/g);
    if (!a || !dates) return [];
    const title = a.text.replace(/(새로운\s?글|일반파일\s?첨부|첨부파일)/g, '').trim();
    return [{ title, link: newsLink(a.href, source.feed), summary: '', published: dates.at(-1), sourceName: source.name }];
  });
}
/** 제목만으로 싣지 않을 글을 가린다. 규칙이 바뀌면 이미 모은 글에도 다시 적용한다. */
export const unwanted = (title, kind) => title.length < 4 || SKIP_NOTICE.test(title)
  || (kind === 'json' && (title.length < 10 || !REAL_NOTICE.test(title) || NOT_NOTICE.test(title)))
  || (kind === 'news' && (SKIP_NEWS.test(title) || !HERE.test(title)));
/** 싣지 않을 것을 거르고 분야를 정한다. */
export function selectItems(items, source, now = Date.now()) {
  const oldest = new Date(now - NEWS_KEEP_DAYS * 86400000).toISOString().slice(0, 10), newest = new Date(now + 2 * 86400000).toISOString().slice(0, 10);
  const seen = new Set();
  return items.filter((x) => {
    if (unwanted(x.title, source.kind) || !x.link || !x.published || x.published < oldest || x.published > newest || seen.has(x.link)) return false;
    seen.add(x.link);
    return true;
  }).slice(0, 40).map((x) => ({
    ...x,
    source: source.id,
    category: classify(x.title, source),
    summary: x.summary && !x.title.includes(x.summary) ? x.summary : '',
  }));
}
/** 등록된 채널 주소에서 공식 피드를 찾는다. 피드가 없는 곳(인스타그램 등)은 링크로만 보인다. */
export function feedFor(link) {
  let u; try { u = new URL(link); } catch { return ''; }
  const host = u.hostname.replace(/^(www|m)\./, ''), first = u.pathname.split('/').filter(Boolean);
  if (host === 'youtube.com' && first[0] === 'channel' && /^UC[\w-]{20,24}$/.test(first[1] || '')) return 'https://www.youtube.com/feeds/videos.xml?channel_id=' + first[1];
  if (host === 'blog.naver.com' && /^[\w-]{3,40}$/.test(first[0] || '') && !/\.naver$/i.test(first[0])) return 'https://rss.blog.naver.com/' + first[0] + '.xml';
  if (/^[a-z0-9-]+\.tistory\.com$/.test(host)) return 'https://' + host + '/rss';
  return '';
}
