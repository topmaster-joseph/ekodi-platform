import { detailOf, detailOrder, NEWS_CATEGORIES, NEWS_SOURCES, isNewsCategory, ensureNewsTables, feedFor, findLink, isRelayLink, newsLink, plain } from './local-news-core.js';
import { issueReward, markReward, rewardNotice, rewardStates } from './news-rewards.js';
const DAILY = 5, WAITING = 300;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const need = (ok, message, status) => { if (!ok) throw fail(message, status); };
function text(v, max, label) {
  need(typeof v === 'string' && v.trim(), label + '을(를) 적어 주세요.');
  need(v.trim().length <= max, label + '은(는) ' + max + '자까지 적을 수 있습니다.');
  need(!/[<>]/.test(v), '< > 기호는 쓸 수 없습니다.');
  return plain(v, max);
}
const titleKey = (t) => t.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
async function sender(request, now) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const day = new Date(now).toISOString().slice(0, 10);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('local-news|' + day + '|' + ip)));
  return [...h.slice(0, 6)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const koreaDay = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);
export async function readNews(db, now = Date.now()) {
  await ensureNewsTables(db);
  const all = async (q, ...a) => (await db.prepare(q).bind(...a).all()).results || [], today = koreaDay(now);
  // 한 분야가 목록을 채우지 않도록 분야마다 최근 40건씩 읽는다.
  const rows = await all("SELECT category,title,summary,link,source_name,published,event_date FROM (SELECT *,row_number() OVER (PARTITION BY category ORDER BY published DESC,created DESC) n FROM local_news_items WHERE state='public') WHERE n<=40 OR event_date>=? ORDER BY published DESC", today);
  const seen = new Set();
  // 같은 글이 원문 주소로도 있으면 그쪽을 남긴다.
  const direct = new Set(rows.filter((x) => !isRelayLink(x.link)).map((x) => titleKey(x.title)));
  const items = rows.filter((x) => !isRelayLink(x.link) || !direct.has(titleKey(x.title))).filter((x) => { const k = titleKey(x.title); return !seen.has(k) && seen.add(k); }).map((x) => ({ category: x.category, title: x.title, summary: x.summary, link: isRelayLink(x.link) ? findLink(x.title, x.source_name) : x.link, find: isRelayLink(x.link), source: x.source_name, date: x.published, detail: detailOf(x.category, x.title), event: x.event_date >= today ? x.event_date : '' }));
  const added = await all("SELECT name,category,summary,link FROM local_news_channels WHERE state='public' ORDER BY created DESC LIMIT 200");
  const channels = [...NEWS_SOURCES.filter((s) => s.page).map((s) => ({ name: s.name, category: s.category, summary: '', link: s.page })), ...added];
  // 「전체」는 분야마다 새 글을 하나씩 돌아가며 보여 한 기관이 화면을 채우지 않게 한다.
  const turn = new Map();
  for (const x of items) { turn.set(x.category, (turn.get(x.category) || 0) + 1); x.turn = turn.get(x.category); }
  const [run] = await all('SELECT max(checked) checked FROM local_news_runs');
  return { categories: NEWS_CATEGORIES.map((c) => ({ ...c, details: detailOrder(c.id) })), items, channels, checked: run?.checked || '', reward: await rewardNotice(db) };
}
export async function submitNews(db, request, body, now = Date.now()) {
  await ensureNewsTables(db);
  if (body.website) return { ok: true }; // 자동 등록 프로그램만 채우는 숨은 칸
  need(['item', 'channel'].includes(body.type), '등록할 종류를 골라 주세요.');
  need(isNewsCategory(body.category), '분류를 골라 주세요.');
  const channel = body.type === 'channel';
  const title = text(body.title, channel ? 40 : 100, channel ? '채널 이름' : '제목'), summary = text(body.summary, 200, '내용');
  const link = newsLink(/^https?:\/\//i.test(String(body.link || '').trim()) ? body.link : 'https://' + String(body.link || '').trim());
  need(body.link && link, '출처 주소를 확인해 주세요.');
  const from = await sender(request, now), since = new Date(now - 86400000).toISOString(), at = new Date(now).toISOString();
  const count = async (q, ...a) => Number((await db.prepare(q).bind(...a).first())?.n || 0);
  const mine = await count('SELECT (SELECT count(*) FROM local_news_items WHERE sender=? AND created>?)+(SELECT count(*) FROM local_news_channels WHERE sender=? AND created>?) n', from, since, from, since);
  need(mine < DAILY, '하루에 ' + DAILY + '건까지 등록할 수 있습니다. 내일 다시 등록해 주세요.', 429);
  const waiting = await count("SELECT (SELECT count(*) FROM local_news_items WHERE state='pending')+(SELECT count(*) FROM local_news_channels WHERE state='pending') n");
  need(waiting < WAITING, '검토할 등록이 많아 잠시 받지 않습니다. 며칠 뒤 다시 등록해 주세요.', 429);
  const table = channel ? 'local_news_channels' : 'local_news_items';
  need(!(await count('SELECT count(*) n FROM ' + table + ' WHERE link=?', link)) && !(channel && NEWS_SOURCES.some((s) => s.page === link)), '이미 등록된 주소입니다.', 409);
  const event = channel ? '' : String(body.event || '').trim();
  need(!event || (/^20\d\d-\d\d-\d\d$/.test(event) && !Number.isNaN(Date.parse(event)) && event >= koreaDay(now)), '행사·일정 날짜는 오늘 이후로 적어 주세요.');
  const id = crypto.randomUUID();
  if (channel) await db.prepare("INSERT INTO local_news_channels(id,link,name,category,summary,feed,state,sender,created) VALUES(?,?,?,?,?,?,'pending',?,?)").bind(id, link, title, body.category, summary, feedFor(link), from, at).run();
  else await db.prepare("INSERT INTO local_news_items(id,link,source,source_name,category,title,summary,published,state,origin,sender,created,event_date) VALUES(?,?,'submit',?,?,?,?,?,'pending','submit',?,?,?)")
    .bind(id, link, text(body.source, 40, '출처 이름'), body.category, title, summary, koreaDay(now), from, at, event).run();
  // 보상 코드 오류가 소식 등록을 막지 않는다.
  const code = channel ? '' : await issueReward(db, { id, event, today: koreaDay(now), now }).catch((e) => { console.error('news reward', e?.message); return ''; });
  return code ? { ok: true, code } : { ok: true };
}
export async function readNewsAdmin(db) {
  await ensureNewsTables(db);
  const all = async (q) => (await db.prepare(q).all()).results || [];
  const item = "id,link,source_name source,category,title,summary,published date,state,origin,event_date event,(event_date!='' AND julianday(event_date)-julianday(date(created,'+9 hours'))>=7) early";
  const chan = "id,link,name title,category,summary,state,(feed!='') collects";
  const names = new Map(NEWS_SOURCES.map((s) => [s.id, s.name]));
  const channels = await all('SELECT ' + chan + " FROM local_news_channels ORDER BY state!='pending',created DESC LIMIT 300");
  for (const c of channels) names.set(c.id, c.title);
  const rewards = await rewardStates(db), withReward = (rows) => rows.map((x) => (rewards.has(x.id) ? { ...x, reward: rewards.get(x.id) } : x));
  return {
    categories: NEWS_CATEGORIES, channels,
    pending: withReward(await all('SELECT ' + item + " FROM local_news_items WHERE state='pending' ORDER BY created LIMIT 300")),
    recent: withReward(await all('SELECT ' + item + " FROM local_news_items WHERE state!='pending' ORDER BY created DESC,published DESC LIMIT 100")),
    runs: (await all('SELECT * FROM local_news_runs ORDER BY source')).map((r) => ({ ...r, name: names.get(r.source) || r.source })),
  };
}
export async function reviewNews(db, body, email) {
  await ensureNewsTables(db);
  need(['item', 'channel'].includes(body.type) && ['public', 'hidden'].includes(body.state), '처리할 내용을 확인해 주세요.');
  const table = body.type === 'channel' ? 'local_news_channels' : 'local_news_items', name = body.type === 'channel' ? 'name' : 'title';
  const row = await db.prepare('SELECT category,summary,' + name + ' title FROM ' + table + ' WHERE id=?').bind(String(body.id || '')).first();
  need(row, '이미 처리했거나 없는 등록입니다.', 404);
  const category = body.category ?? row.category;
  need(isNewsCategory(category), '분류를 골라 주세요.');
  await db.prepare('UPDATE ' + table + ' SET state=?,category=?,' + name + "=?,summary=?,reviewer=?,sender='' WHERE id=?")
    .bind(body.state, category, body.title === undefined ? row.title : text(body.title, 160, '제목'), body.summary === undefined ? row.summary : text(body.summary, 200, '내용'), String(email || ''), String(body.id)).run();
  if (body.type === 'item' && (body.state === 'hidden' || typeof body.reward === 'boolean')) await markReward(db, String(body.id), body.state === 'public' && body.reward === true, email);
  return { ok: true };
}
/** /api/local-operations/cheonggye/news[/submit|/admin|/actions]. access는 관리 권한 확인 함수다. */
export async function handleLocalNews(request, env, route, { json, access, sameOrigin }) {
  try {
    if (request.method === 'GET' && !route) return json(request, await readNews(env.DB));
    if (request.method === 'POST' && (route === 'submit' || route === 'actions')) {
      need(sameOrigin(request) && request.headers.get('origin'), '허용되지 않은 요청입니다.', 403);
      const manager = route === 'actions' ? await access() : null;
      const raw = await request.text();
      need(raw.length < 4096, '내용이 너무 깁니다.', 413);
      let body; try { body = JSON.parse(raw); } catch { throw fail('요청 내용을 확인해 주세요.'); }
      need(body && typeof body === 'object', '요청 내용을 확인해 주세요.');
      return json(request, route === 'submit' ? await submitNews(env.DB, request, body) : await reviewNews(env.DB, body, manager.email), route === 'submit' ? 201 : 200);
    }
    if (request.method === 'GET' && route === 'admin') { await access(); return json(request, await readNewsAdmin(env.DB)); }
    return json(request, { error: 'method_not_allowed' }, 405);
  } catch (e) {
    if (!e.status) console.error('local news', e?.message);
    return json(request, { error: e.status ? e.message : '잠시 뒤 다시 시도해 주세요.' }, e.status || 500);
  }
}
