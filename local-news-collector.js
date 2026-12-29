// 지역소식 수집. 각 사이트의 robots.txt를 먼저 확인하고, 막혀 있거나 확인할 수 없으면 가져오지 않는다.
import { NEWS_SOURCES, NEWS_KEEP_DAYS, ensureNewsTables, parseFeed, parseItems, parseTable, selectItems, classify, unwanted } from './local-news-core.js';
const AGENT = 'EKODI-LocalNews', HEADERS = { 'user-agent': AGENT + '/1.0 (+https://ekodi.kr/cgconnect)', accept: 'application/rss+xml,application/atom+xml,application/xml,text/html;q=0.8' };
const MAX_BYTES = 3000000;

export function robotsAllows(text, path) {
  const groups = []; let g = null, open = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2];
    if (key === 'user-agent') { if (!open) groups.push(g = { agents: [], rules: [] }); g.agents.push(value.toLowerCase()); open = true; }
    else if (key === 'allow' || key === 'disallow') { open = false; if (g && value) g.rules.push([key === 'allow', value]); }
    else open = false;
  }
  const own = groups.filter((x) => x.agents.some((a) => a !== '*' && a && AGENT.toLowerCase().startsWith(a)));
  const rules = (own.length ? own : groups.filter((x) => x.agents.includes('*'))).flatMap((x) => x.rules);
  let best = null;
  for (const [allow, rule] of rules) {
    const re = new RegExp('^' + rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '\u0000').replace(/\$/g, '\\$').replace('\u0000', '$'));
    if (re.test(path) && (!best || rule.length > best[1] || (rule.length === best[1] && allow))) best = [allow, rule.length];
  }
  return best ? best[0] : true;
}
async function robotsFor(origin, fetchImpl, cache) {
  if (!cache.has(origin)) cache.set(origin, (async () => {
    try {
      const r = await fetchImpl(origin + '/robots.txt', { headers: HEADERS, signal: AbortSignal.timeout(15000) });
      if (r.ok) { const t = await r.text(); return /^\s*</.test(t) ? '' : t; }
      return r.status >= 400 && r.status < 500 && r.status !== 429 ? '' : null;
    } catch { return null; }
  })());
  return cache.get(origin);
}
async function read(source, fetchImpl, robots) {
  const u = new URL(source.feed), rules = await robotsFor(u.origin, fetchImpl, robots);
  if (rules === null) throw new Error('robots.txt를 확인할 수 없어 수집하지 않음');
  if (!robotsAllows(rules, u.pathname + u.search)) throw new Error('robots.txt가 자동 수집을 막음');
  const r = await fetchImpl(source.feed, { headers: HEADERS, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('응답 ' + r.status);
  if (Number(r.headers.get('content-length') || 0) > MAX_BYTES) throw new Error('응답이 너무 큼');
  const body = (await r.text()).slice(0, MAX_BYTES);
  return { table: parseTable, json: parseItems }[source.kind]?.(body, source) ?? parseFeed(body, source);
}
export async function collectNews(db, { fetchImpl = fetch, now = Date.now() } = {}) {
  await ensureNewsTables(db);
  const all = async (q, ...a) => (await db.prepare(q).bind(...a).all()).results || [];
  const at = new Date(now).toISOString(), robots = new Map(), report = [];
  const channels = (await all("SELECT id,name,category,feed FROM local_news_channels WHERE state='public' AND feed!=''")).map((c) => ({ ...c, kind: 'rss' }));
  const known = new Set((await all('SELECT link FROM local_news_items')).map((x) => x.link));
  for (const source of [...NEWS_SOURCES.filter((s) => s.kind !== 'link'), ...channels]) {
    let found = 0, added = 0, note = '';
    try {
      const raw = await read(source, fetchImpl, robots), items = selectItems(raw, source, now);
      found = items.length;
      if (!raw.length) note = '읽을 수 있는 글이 없음';
      for (const x of items) {
        if (known.has(x.link)) continue;
        known.add(x.link);
        await db.prepare("INSERT OR IGNORE INTO local_news_items(id,link,source,source_name,category,title,summary,published,state,origin,created) VALUES(?,?,?,?,?,?,?,?,'public','collect',?)")
          .bind(crypto.randomUUID(), x.link, x.source, x.sourceName, x.category, x.title, x.summary, x.published, at).run();
        added++;
      }
    } catch (e) { note = String(e?.message || e).slice(0, 120); }
    await db.prepare('INSERT INTO local_news_runs VALUES(?,?,?,?,?) ON CONFLICT(source) DO UPDATE SET checked=excluded.checked,found=excluded.found,added=excluded.added,note=excluded.note').bind(source.id, at, found, added, note).run();
    report.push({ source: source.id, found, added, note });
  }
  // 담당자가 손대지 않은 수집 글은 지금의 분류 규칙으로 다시 맞춘다.
  const byId = new Map([...NEWS_SOURCES, ...channels].map((s) => [s.id, s]));
  for (const x of await all("SELECT id,source,title,category FROM local_news_items WHERE origin='collect' AND reviewer='' AND state='public'")) {
    const source = byId.get(x.source);
    if (!source) continue;
    const category = classify(x.title, source);
    if (unwanted(x.title, source.kind)) await db.prepare('DELETE FROM local_news_items WHERE id=?').bind(x.id).run();
    else if (category !== x.category) await db.prepare('UPDATE local_news_items SET category=? WHERE id=?').bind(category, x.id).run();
  }
  // 오래된 수집 글은 지우고, 도배 방지용 발신 표시는 하루 뒤 지운다.
  await db.prepare("DELETE FROM local_news_items WHERE origin='collect' AND state='public' AND published<?").bind(new Date(now - NEWS_KEEP_DAYS * 86400000).toISOString().slice(0, 10)).run();
  const dayAgo = new Date(now - 86400000).toISOString();
  for (const t of ['local_news_items', 'local_news_channels']) await db.prepare('UPDATE ' + t + " SET sender='' WHERE sender!='' AND created<?").bind(dayAgo).run();
  return report;
}
