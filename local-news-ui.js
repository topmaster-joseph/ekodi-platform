// 청계잇다 지역소식 화면: 분야 탭, 소식 목록, 채널 목록, 누구나 등록하는 양식. 관리자는 검토 화면.
import { NEWS_CATEGORIES } from './local-news-core.js';
const GROUPS = [{ id: 'all', label: '전체 분야' }, ...NEWS_CATEGORIES, { id: 'channels', label: '홈페이지·SNS' }];
const style = `<style>.news-page [hidden]{display:none!important}.news-pick{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.news-pick [data-q]{flex:1;min-width:180px;max-width:420px;min-height:50px;border:1px solid #b9c6bd;border-radius:10px;padding:0 14px;font:inherit;font-size:15px;background:#fff;color:#16312a}.news-pick [data-q]:focus{outline:3px solid #9cc3ad;outline-offset:1px}.news-pick label{display:flex;align-items:center;gap:10px;font-weight:800}.news-pick [data-detail]{display:none}
.news-tabs{position:sticky;top:0;z-index:20;background:#ece4d3;border:1px solid #dccfb6;border-radius:12px;padding:2px 14px!important;box-shadow:0 2px 6px rgba(60,48,20,.08)}
.news-page .news-list{margin-top:14px}
@media(max-width:760px){.news-page .news-tabs{position:static;box-shadow:none}.news-page .news-pick{flex-wrap:wrap}.news-page .news-pick [data-q]{order:3;flex:1 1 100%;max-width:none;min-height:42px}.news-page .news-pick{position:sticky;top:0;z-index:20;background:var(--sand,#f6f1e7);padding:6px 0;box-shadow:0 1px 0 #d9d2c3}.news-page .news-pick label{flex:1;min-width:0;gap:6px}.news-page .news-pick select{min-height:44px;max-width:none;min-width:0;width:100%}.news-page .news-pick [data-detail]{display:block;flex:1;min-height:44px;min-width:0;border:1px solid #b9c6bd;border-radius:10px;padding:0 10px;font:inherit;font-weight:750;background:#fff;color:#16312a}}.news-pick select{min-height:50px;flex:1;max-width:320px;border:1px solid #b9c6bd;border-radius:10px;padding:0 12px;font:inherit;font-weight:750;background:#fff;color:#16312a}.news-tabs{display:flex;flex-wrap:wrap;gap:4px 18px;margin:10px 0 6px}.news-tabs button{min-height:44px;padding:0;border:0;border-bottom:2px solid transparent;background:none;color:#48594f;font:inherit;font-size:15px;font-weight:650;cursor:pointer}.news-tabs button span{margin-left:4px;font-size:13px;color:#66766d}.news-tabs button[aria-selected="true"]{border-color:#a8793b;color:#0f3a2b;font-weight:850}
.news-reward{display:flex!important;align-items:center;gap:8px;min-height:44px}.news-reward input{width:20px!important;min-height:20px!important;flex:none}.news-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:36px;border-top:1px solid #16312a}.news-list article{border-bottom:1px solid #ddd7ca;padding:15px 0;min-width:0}@media(max-width:760px){.news-list{grid-template-columns:minmax(0,1fr)}}.news-list h3{margin:0 0 3px;font-size:16px;line-height:1.45}.news-list h3 a{display:block;text-decoration:none;color:#164735}.news-list h3 a:hover{text-decoration:underline}.news-list p{margin:0;font-size:14px;line-height:1.55;color:#45584f}.news-list small{display:block;margin-top:4px;font-size:13px;color:#5a6d64}.news-more{width:100%;margin-top:10px}
.news-form{margin-top:14px;border:1px solid #d6e0d9;border-radius:14px;background:#fffdf8;padding:4px 15px}.news-form summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:850;font-size:15px}.news-form form{display:grid;gap:10px;padding-bottom:14px}.news-form label{display:grid;gap:4px;font-size:14px;font-weight:750}.news-form input,.news-form select,.news-form textarea,.news-row input,.news-row select,.news-row textarea{width:100%;min-height:44px;border:1px solid #bdcfca;border-radius:10px;padding:9px 11px;font:inherit;background:#fff;color:#16312a}.news-hp{position:absolute;left:-9999px}
.news-page button.button{border:0;font:inherit;font-weight:800;cursor:pointer}.news-page button.button.light{background:#fff;color:#173f32;border:1px solid #b9cdc2}.news-msg{margin:10px 0;padding:11px 13px;border-radius:12px;background:#fff1cc}.news-row{display:grid;gap:8px;border:1px solid #d6e0d9;border-radius:14px;background:#fffdf8;padding:13px;margin-bottom:9px}.news-row div{display:flex;gap:8px;flex-wrap:wrap}.news-row a{overflow-wrap:anywhere}</style>`;
const options = NEWS_CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join('');
const PLACE = { events: 'events', jobs: 'jobs', commerce: 'shops', directory: 'public' };
export const newsCategoryForModule = (id) => (id === 'news' ? 'all' : PLACE[id] || '');

export function newsSection(initial = 'all') {
  return `${style}<section class="section news-page" id="news" data-news="${initial}" aria-label="청계 지역소식"><div class="section-head"><div><h2>청계 지역소식</h2><p class="section-note">대학, 공공기관, 상가의 공개 소식을 모았습니다. 제목을 누르면 원문이나 원문을 찾는 검색 화면으로 갑니다.</p></div></div>
<div class="news-pick"><label>분야<select data-group>${GROUPS.map((t) => `<option value="${t.id}"${t.id === initial ? ' selected' : ''}>${t.label}</option>`).join('')}</select></label><input type="search" data-q placeholder="소식 검색 (제목·출처)" aria-label="지역소식 검색" maxlength="40" autocomplete="off"><select data-detail aria-label="세부 분류"></select></div><div class="news-tabs" role="tablist" aria-label="세부 분류"></div>
<div class="news-list" id="news-list" role="tabpanel" aria-live="polite"><p>소식을 불러오고 있습니다.</p></div><button type="button" class="button light news-more" hidden>더 보기</button>
<details class="news-form"><summary>소식이나 우리 가게 채널 등록하기</summary><form><label>무엇을 등록하나요<select name="type"><option value="item">소식 한 건</option><option value="channel">홈페이지·블로그·SNS 채널</option></select></label><label>분류<select name="category" required><option value="">골라 주세요</option>${options}</select></label><label><span data-title>제목</span><input name="title" maxlength="100" required></label><label>내용<textarea name="summary" maxlength="200" rows="3" required placeholder="200자 이내로 간단히"></textarea></label><label data-event>행사·일정 날짜 (있을 때만)<input name="event" type="date"></label><label data-source>출처 이름<input name="source" maxlength="40" required placeholder="예: 청계면사무소"></label><label>출처 주소<input name="link" inputmode="url" maxlength="500" required placeholder="https://"></label><label class="news-hp" aria-hidden="true">비워 두세요<input name="website" tabindex="-1" autocomplete="off"></label><small data-reward hidden></small><small>로그인 없이 등록할 수 있습니다. 담당자가 분류, 내용, 출처를 검토한 뒤 공개합니다. 전화번호 같은 개인정보는 적지 마세요.</small><button class="button">등록하기</button></form></details><p class="news-msg" role="status" hidden></p></section><script src="/cgconnect/local-news.js" defer></script>`;
}
export const newsAdminSection = () => `${style}<section class="section news-page" data-news-admin hidden><div class="section-head"><div><h2>지역소식 검토</h2><p class="section-note">분류, 내용, 출처를 확인하고 공개해 주세요.</p></div></div><p class="news-msg" role="status" hidden></p><h3>검토할 소식</h3><div data-pending></div><h3>채널</h3><div data-channels></div><details class="news-form"><summary>공개 중이거나 숨긴 소식</summary><div data-recent></div></details><details class="news-form"><summary>자동 수집 상태</summary><div data-runs></div></details></section>`;

function publicClient() {
  const root = document.querySelector('[data-news]'); if (!root) return;
  const list = root.querySelector('.news-list'), more = root.querySelector('.news-more'), form = root.querySelector('form'), msg = root.querySelector('.news-msg'), pick = root.querySelector('[data-group]'), bar = root.querySelector('.news-tabs'), sub = root.querySelector('[data-detail]'), q = root.querySelector('[data-q]');
  let group = root.dataset.news, detail = '', data = null, shown = 10;
  const wanted = location.hash.match(/^#news-([a-z]+)$/)?.[1]; if ([...pick.options].some((o) => o.value === wanted)) group = wanted;
  const el = (name, text, cls) => { const n = document.createElement(name); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  const say = (t) => { msg.textContent = t; msg.hidden = !t; };
  const day = (d) => { const [y, m, n] = d.split('-').map(Number); return m + '월 ' + n + '일(' + '일월화수목금토'[new Date(Date.UTC(y, m - 1, n)).getUTCDay()] + ')'; };
  const SOON = '다가오는 일정', key = (x) => x.category + '|' + x.detail;
  const inGroup = () => data.items.filter((x) => group === 'all' || x.category === group);
  // 글이 있는 세부 분류만 개수와 함께 보여, 누르면 바로 최종 글이 나오게 한다.
  function details() {
    const rows = inGroup(), count = new Map(); for (const x of rows) count.set(key(x), (count.get(key(x)) || 0) + 1);
    const soon = rows.filter((x) => x.event).length;
    return [['', '모두', rows.length], ...(soon ? [[SOON, SOON, soon]] : []), ...data.categories.flatMap((c) => c.details.map((d) => [c.id + '|' + d, d, count.get(c.id + '|' + d)])).filter((d) => d[2])];
  }
  function render() {
    pick.value = group; if (!data) return;
    const label = Object.fromEntries(data.categories.map((c) => [c.id, c.label])), channels = group === 'channels';
    const tabs = channels ? [] : details(); if (!tabs.some((t) => t[0] === detail)) detail = '';
    bar.hidden = tabs.length < 2;
    // 휴대폰에서는 위에 붙는 한 줄(분야·세부 분류 선택)로 스크롤 중에도 바로 바꾼다(2026-12-31).
    sub.hidden = tabs.length < 2; sub.replaceChildren(...tabs.map(([id, name, n]) => { const o = el('option', name + ' ' + n); o.value = id; o.selected = id === detail; return o; }));
    bar.replaceChildren(...tabs.map(([id, name, n]) => { const b = el('button', name); b.type = 'button'; b.dataset.tab = id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'news-list'); b.setAttribute('aria-selected', String(id === detail)); b.tabIndex = id === detail ? 0 : -1; b.append(el('span', String(n))); return b; }));
    let rows = channels ? data.channels.map((c) => ({ ...c, title: c.name })) : inGroup();
    if (detail === SOON) rows = rows.filter((x) => x.event).sort((a, b) => a.event.localeCompare(b.event));
    else if (detail) rows = rows.filter((x) => key(x) === detail);
    else if (group === 'all') rows = [...rows].sort((a, b) => a.turn - b.turn || b.date.localeCompare(a.date));
    // 검색(2027-01-01): 제목·요약·출처·세부 분류에 낱말이 모두 들어간 소식만.
    const words = (q.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) rows = rows.filter((x) => { const t = [x.title, x.summary, x.source, x.detail, x.name].join(' ').toLowerCase(); return words.every((w) => t.includes(w)); });
    list.replaceChildren(...rows.slice(0, shown).map((x) => {
      const card = el('article'), h = el('h3'), a = el('a', x.title);
      a.href = x.link; a.target = '_blank'; a.rel = 'noopener nofollow ugc'; h.append(a);
      card.append(h);
      if (x.summary) card.append(el('p', x.summary));
      let host = ''; try { host = new URL(x.link).hostname.replace(/^www\./, ''); } catch {}
      card.append(el('small', (x.event ? '일정 ' + day(x.event) + ' · ' : '') + (channels ? label[x.category] + ' · 출처 ' + host : x.detail + ' · 출처 ' + x.source + ' · ' + x.date.slice(2).replaceAll('-', '.') + (x.find ? ' · 검색으로 원문 찾기' : ''))));
      return card;
    }));
    if (!rows.length) list.append(el('p', (q.value || '').trim() ? '「' + q.value.trim() + '」에 맞는 소식이 없습니다. 다른 낱말이나 「전체 분야」로 찾아보세요.' : '아직 등록된 소식이 없습니다. 아래에서 첫 소식을 등록해 주세요.'));
    more.hidden = rows.length <= shown;
  }
  pick.addEventListener('change', () => { group = pick.value; detail = ''; shown = 10; history.replaceState(null, '', '#news-' + group); render(); });
  // 위에 붙은 분류를 눌렀을 때 목록 첫 줄로 올려 바뀐 목록을 바로 보이게 한다.
  const toList = (stick) => { if (stick.getBoundingClientRect().top <= 1) scrollTo({ top: list.getBoundingClientRect().top + scrollY - stick.offsetHeight - 8, behavior: 'smooth' }); };
  bar.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; detail = b.dataset.tab; shown = 10; render(); toList(bar); });
  let qt; q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { shown = 10; render(); }, 180); });
  sub.addEventListener('change', () => { detail = sub.value; shown = 10; render(); toList(root.querySelector('.news-pick')); });
  pick.addEventListener('change', () => toList(root.querySelector('.news-pick')));
  bar.addEventListener('keydown', (e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; e.preventDefault(); const t = [...bar.children], n = (t.findIndex((b) => b.dataset.tab === detail) + step + t.length) % t.length; t[n].click(); bar.children[n].focus(); });
  more.addEventListener('click', () => { shown += 12; render(); });
  const f = form.elements;
  f.type.addEventListener('change', () => { const c = f.type.value === 'channel'; form.querySelector('[data-title]').textContent = c ? '채널 이름' : '제목'; for (const n of form.querySelectorAll('[data-source],[data-event]')) n.hidden = c; if (c) f.event.value = ''; f.source.required = !c; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const b = form.querySelector('button'); b.disabled = true; say('');
    try {
      const r = await fetch('/api/local-operations/cheonggye/news/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '등록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      form.reset(); f.type.dispatchEvent(new Event('change')); root.querySelector('details').open = false; say('등록했습니다. 담당자가 검토한 뒤 공개합니다.' + (d.code ? ' 보상 코드는 ' + d.code + ' 입니다. 다시 볼 수 없으니 화면을 저장해 두세요. 보상 대상으로 공개되면 청계패스의 「내역」에서 코드를 넣고 적립금을 받을 수 있습니다.' : ''));
    } catch (x) { say(x.message); }
    b.disabled = false;
  });
  render();
  fetch('/api/local-operations/cheonggye/news', { cache: 'no-store' }).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => { data = d; render(); const r = d.reward, note = form.querySelector('[data-reward]'); if (r) { note.textContent = '새 행사·일정을 ' + r.days + '일 전까지 날짜와 함께 등록하면, 검토 후 공개된 건에 청계패스 적립금 ' + r.amount.toLocaleString('ko-KR') + '원을 드립니다(1인 월 ' + r.person + '건, 월 예산 안에서). 이미 알려진 일정과 자기 가게 홍보는 제외됩니다.'; note.hidden = false; } }).catch(() => list.replaceChildren(el('p', '소식을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.')));
}
function adminClient() {
  const root = document.querySelector('[data-news-admin]'); if (!root) return;
  const API = '/api/local-operations/cheonggye/news/', msg = root.querySelector('.news-msg'), at = (n) => root.querySelector('[data-' + n + ']');
  const token = () => sessionStorage.getItem('ekodi-auth-token') || (() => { try { return JSON.parse(sessionStorage.getItem('ekodi-region-admin-session') || 'null')?.accessToken || ''; } catch { return ''; } })();
  const el = (name, text, cls) => { const n = document.createElement(name); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  const say = (t) => { msg.textContent = t; msg.hidden = !t; };
  const state = { pending: '검토 전', public: '공개', hidden: '숨김' };
  async function api(path, body) {
    const r = await fetch(API + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { authorization: 'Bearer ' + token(), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '처리하지 못했습니다.'); return d;
  }
  function row(x, type, categories) {
    const box = el('article', '', 'news-row'), a = el('a', x.link), title = el('input'), summary = el('textarea'), cat = el('select'), acts = el('div');
    a.href = x.link; a.target = '_blank'; a.rel = 'noopener nofollow';
    title.value = x.title; title.maxLength = 160; title.setAttribute('aria-label', '제목'); summary.value = x.summary; summary.maxLength = 200; summary.setAttribute('aria-label', '내용');
    cat.setAttribute('aria-label', '분류'); for (const c of categories) { const o = el('option', c.label); o.value = c.id; cat.append(o); } cat.value = x.category;
    const act = (label, to, cls) => { const b = el('button', label, 'button ' + cls); b.type = 'button'; b.onclick = async () => { b.disabled = true; try { await api('actions', { type, id: x.id, state: to, title: title.value, summary: summary.value, category: cat.value, ...(x.reward && x.reward !== 'paid' ? { reward: tick.checked } : {}) }); await load(); say(to === 'public' ? '공개했습니다.' : '숨겼습니다.'); } catch (e) { say(e.message); b.disabled = false; } }; acts.append(b); };
    act(x.state === 'public' ? '고친 내용 저장' : '공개', 'public', ''); if (x.state !== 'hidden') act(x.state === 'pending' ? '공개 안 함' : '숨기기', 'hidden', 'light');
    const pay = el('label', '', 'news-reward'), tick = el('input'); tick.type = 'checkbox'; tick.checked = x.reward === 'ready'; pay.append(tick, el('span', '보상 대상 (새 일정이고 출처를 확인했으며 자기 가게 홍보가 아님)'));
    box.append(el('small', state[x.state] + (x.source ? ' · 출처 ' + x.source : '') + (x.event ? ' · 일정 ' + x.event + (x.early ? ' (7일 전 등록)' : '') : '') + (type === 'channel' ? (x.collects ? ' · 공개하면 새 글을 자동으로 모읍니다' : ' · 링크만 보입니다') : '')), cat, title, summary, a, ...(x.reward === 'paid' ? [el('small', '보상 지급 완료')] : x.reward ? [pay] : []), acts);
    return box;
  }
  async function load() {
    const d = await api('admin'), fill = (n, rows, empty) => at(n).replaceChildren(...(rows.length ? rows : [el('p', empty, 'muted')]));
    fill('pending', d.pending.map((x) => row(x, 'item', d.categories)), '검토할 소식이 없습니다.');
    fill('channels', d.channels.map((x) => row(x, 'channel', d.categories)), '등록된 채널이 없습니다.');
    fill('recent', d.recent.map((x) => row(x, 'item', d.categories)), '소식이 없습니다.');
    fill('runs', d.runs.map((r) => el('p', r.name + ' · ' + new Date(r.checked).toLocaleString('ko-KR') + ' · ' + (r.note || r.found + '건 확인, ' + r.added + '건 추가'))), '아직 수집하지 않았습니다.');
  }
  const ready = () => { root.hidden = false; load().catch((e) => say(e.message)); };
  if (document.documentElement.__EKODI_REGION_ACCESS__) ready(); else document.addEventListener('ekodi:region-access-ready', ready, { once: true });
}
const script = (fn) => new Response('(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n(' + fn.toString() + ')();})();', { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
export const localNewsScript = () => script(publicClient);
export const localNewsAdminScript = () => script(adminClient);
