// 사이트 관리자 「소식지 관리」 화면 (SITE-NEWSLETTER-WEEKLY-001, 2026-12-19 회장 지시)
// 모든 사이트가 같은 화면·같은 구조를 쓴다: 사이트 AI 주간 초안 목록 → 검토·수정 → 공개/보류 → 구독자 발송.
// 사이트마다 다른 것은 이름·어조·출처뿐이다(NEWSLETTER_SITES·SITE_SOURCES). 권한은 /api/sosik/admin 이 서버에서 다시 확인한다.
import { NEWSLETTER_SITES as SITES, sitePath } from './ekodi-newsletter-module.js';
import { WEEKLY_SCHEDULE_LABEL, WEEKLY_MODULE_VERSION } from './site-newsletter-weekly.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `:root{--ink:#16231d;--muted:#5d6b64;--line:#dfe7e2;--bg:#f6f8f6;--green:#1f6a4b;--soft:#e9f3ee;--warn:#8a5a00;--warnbg:#fff6df;--red:#a33a2c}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:"Pretendard","Noto Sans KR",system-ui,sans-serif;line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:var(--green)}.wrap{max-width:980px;margin:0 auto;padding:14px 14px 28px}html.in-frame .wrap{padding:6px 4px 16px}html.in-frame body{background:transparent}
h1{font-size:clamp(20px,4.6vw,26px);letter-spacing:-.04em;line-height:1.25;margin:0 0 4px}.lead{color:var(--muted);margin:0 0 10px;font-size:14px;word-break:keep-all}
.head{background:#fff;border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:0 0 10px}
.facts{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}.fact{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:4px 10px;font-size:13px;background:#fbfcfb;word-break:keep-all}
.fact.bad{border-color:#f0d9a8;background:var(--warnbg);color:var(--warn)}.fact.ok{border-color:#cfe5d9;background:var(--soft)}
.bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:36px;border:1px solid var(--line);border-radius:10px;padding:0 12px;background:#fff;color:var(--ink);font:inherit;font-size:14px;font-weight:700;text-decoration:none;cursor:pointer;white-space:nowrap}
.btn.p{background:var(--green);border-color:var(--green);color:#fff}.btn.warn{border-color:#e6c98a;color:var(--warn)}.btn:disabled{opacity:.55;cursor:wait}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}.chip{border:1px solid var(--line);border-radius:999px;background:#fff;padding:5px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.chip[aria-pressed="true"]{background:var(--green);border-color:var(--green);color:#fff}
.msg{min-height:1.2em;font-size:13px;margin:0 0 8px;color:var(--muted)}.msg.ok{color:var(--green)}.msg.err{color:var(--red)}
.list{display:grid;gap:8px}.row{background:#fff;border:1px solid var(--line);border-radius:14px;overflow:hidden}.row.open{border-color:#9cc7b2;box-shadow:0 4px 18px rgba(20,63,53,.08)}
.row-main{display:grid;gap:3px;width:100%;text-align:left;border:0;background:none;padding:12px 14px;font:inherit;color:inherit;cursor:pointer}
.row-main strong{font-size:16px;letter-spacing:-.02em;word-break:keep-all}.sum{color:var(--muted);font-size:13px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;color:var(--muted)}
.st{display:inline-block;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:800}.st-DRAFT{background:var(--warnbg);color:var(--warn)}.st-PUBLISHED{background:var(--soft);color:var(--green)}.st-HELD{background:#eef0f3;color:#55606b}
.ed{border-top:1px solid var(--line);padding:12px 14px;display:grid;gap:8px;background:#fbfcfb}
.ed label{display:grid;gap:3px;font-size:12px;font-weight:800;color:var(--muted)}
.ed input,.ed textarea{width:100%;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;font-weight:400;color:var(--ink);background:#fff}
.ed textarea{resize:vertical;line-height:1.55}.hint{font-size:12px;color:var(--muted);margin:0;word-break:keep-all}
.need-review{font-size:12px;color:var(--warn);background:var(--warnbg);border-radius:8px;padding:6px 8px;margin:0}
.empty{border:1px dashed var(--line);border-radius:14px;padding:24px 14px;text-align:center;color:var(--muted);background:#fff;font-size:14px}
.top{background:#fff;border-bottom:1px solid var(--line)}.top .wrap{display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:10px;padding-bottom:10px}.brand{font-weight:800;color:var(--ink);text-decoration:none}
html.in-frame body>header.top{display:none}
@media(max-width:560px){.wrap{padding:10px 8px 20px}.head{padding:12px}.btn{min-height:34px;padding:0 10px;font-size:13px}.row-main{padding:10px 12px}.ed{padding:10px 12px}}`;

// 브라우저에서 도는 화면 코드(함수 그대로 직렬화). 사용자 자료는 textContent 로만 넣는다.
function siteNewsletterAdminClient(CFG) {
  const API = '/api/sosik/admin';
  const $ = (id) => document.getElementById(id);
  const ST = { DRAFT: '검토 대기', PUBLISHED: '공개', HELD: '보류' };
  const state = { list: [], status: null, filter: 'all', open: '', busy: false };
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  }
  function token() {
    try { const v = JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token') || 'null'); const s = v?.currentSession || v?.session || v; if (s?.access_token && (!s.expires_at || s.expires_at > Date.now() / 1000 + 30)) return s.access_token; } catch { /* 없음 */ }
    try { return sessionStorage.getItem('ekodi-auth-token') || ''; } catch { return ''; }
  }
  async function api(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, cache: 'no-store', headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' } });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) throw Object.assign(new Error('로그인이 필요합니다.'), { login: true });
    if (!r.ok) throw Object.assign(new Error(d.error || ('오류 ' + r.status)), { data: d });
    return d;
  }
  function say(text, kind) { const m = $('msg'); m.textContent = text || ''; m.className = 'msg' + (kind ? ' ' + kind : ''); }
  function needLogin() {
    $('need').hidden = false; $('app').hidden = true;
    const u = new URL('https://ekodi.kr/auth/'); u.searchParams.set('return_to', (window.top === window.self ? location.href : document.referrer || location.href)); $('loginLink').href = u.href;
  }
  function fmtDate(v) { return String(v || '').slice(0, 10).replace(/-/g, '.'); }
  function renderFacts() {
    const s = state.status; const box = $('facts'); box.replaceChildren();
    if (!s) return;
    box.append(h('span', { class: 'fact', text: '구독자 ' + s.subscribers + '명' }));
    const sender = s.sender || {};
    box.append(h('span', { class: 'fact ' + (sender.ready ? 'ok' : 'bad'), title: sender.reason || '' }, '발송 메일 ', h('b', { text: sender.address || '미지정' }), ' · ' + (sender.ready ? '연결됨' : '발송 미연결')));
    if (!sender.ready && s.connectUrl) box.append(h('a', { class: 'fact bad', href: s.connectUrl, target: '_blank', rel: 'noopener', text: '메일 연결하기 ↗' }));
    box.append(h('span', { class: 'fact', text: '자동 초안 ' + s.schedule }));
    box.append(h('a', { class: 'fact', href: CFG.publicPath, target: '_blank', rel: 'noopener', text: '공개 화면 ↗' }));
  }
  function renderChips() {
    const counts = { all: state.list.length, DRAFT: 0, PUBLISHED: 0, HELD: 0 };
    for (const n of state.list) counts[n.status] = (counts[n.status] || 0) + 1;
    const box = $('chips'); box.replaceChildren();
    for (const [key, label] of [['all', '전체'], ['DRAFT', '검토 대기'], ['PUBLISHED', '공개'], ['HELD', '보류']]) {
      box.append(h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state.filter === key), onclick: () => { state.filter = key; render(); } }, label + ' ' + counts[key]));
    }
  }
  function editor(n) {
    const canApprove = state.status?.canApprove !== false;
    const ed = h('div', { class: 'ed' });
    const title = h('input', { id: 'eTitle', maxlength: '200' }); title.value = n.title || '';
    const summary = h('textarea', { id: 'eSummary', rows: '2', maxlength: '600' }); summary.value = n.summary || '';
    const body = h('textarea', { id: 'eBody', rows: '16' }); body.value = n.body || '';
    ed.append(h('label', {}, '제목', title), h('label', {}, '요약(목록·메일 미리보기)', summary), h('label', {}, '본문', body));
    if (/\[확인필요/.test(n.body + n.summary)) ed.append(h('p', { class: 'need-review', text: '[확인필요] 표시가 있습니다. 채우거나 지운 뒤 공개할 수 있습니다.' }));
    ed.append(h('p', { class: 'hint', text: '「## 」로 시작하면 소제목, 「• 」로 시작하면 목록입니다. 줄 끝 「| https://…」는 공개 화면에서 원문 링크가 됩니다.' }));
    const save = () => act('저장', () => api('/newsletters/' + encodeURIComponent(n.id), { method: 'PUT', body: JSON.stringify({ title: title.value, summary: summary.value, body: body.value }) }), '저장했습니다.');
    const saveThen = (label, path, done, ask) => async () => {
      if (ask && !window.confirm(ask)) return;
      await act(label, async () => {
        if (title.value !== n.title || summary.value !== n.summary || body.value !== n.body) await api('/newsletters/' + encodeURIComponent(n.id), { method: 'PUT', body: JSON.stringify({ title: title.value, summary: summary.value, body: body.value }) });
        return api('/newsletters/' + encodeURIComponent(n.id) + '/' + path, { method: 'POST', body: '{}' });
      }, done);
    };
    const bar = h('div', { class: 'bar' },
      h('button', { type: 'button', class: 'btn', onclick: save }, '저장'),
      canApprove && n.status !== 'PUBLISHED' ? h('button', { type: 'button', class: 'btn p', onclick: saveThen('공개', 'publish') }, '공개') : null,
      canApprove && n.status !== 'HELD' ? h('button', { type: 'button', class: 'btn warn', onclick: saveThen('보류', 'hold') }, '보류') : null,
      h('button', { type: 'button', class: 'btn', onclick: saveThen('테스트 메일', 'test') }, '나에게 테스트 메일'),
      canApprove && n.status === 'PUBLISHED' ? h('button', { type: 'button', class: 'btn p', onclick: saveThen('발송', 'send', null, '구독자 ' + (state.status?.subscribers ?? 0) + '명에게 「' + n.title + '」을(를) 메일로 보냅니다. 계속할까요?') }, '구독자에게 발송') : null,
      n.status === 'PUBLISHED' && n.issuePath ? h('a', { class: 'btn', href: n.issuePath, target: '_blank', rel: 'noopener' }, '공개 화면 ↗') : null,
      h('button', { type: 'button', class: 'btn', onclick: () => { state.open = ''; render(); } }, '닫기'));
    ed.append(bar);
    if (n.status !== 'PUBLISHED') ed.append(h('p', { class: 'hint', text: '구독자 발송은 공개한 뒤에 할 수 있습니다.' }));
    return ed;
  }
  function render() {
    renderFacts(); renderChips();
    const box = $('list'); box.replaceChildren();
    const rows = state.list.filter(n => state.filter === 'all' || n.status === state.filter);
    if (!rows.length) { box.append(h('div', { class: 'empty', text: state.list.length ? '이 상태의 소식지가 없습니다.' : '아직 소식지가 없습니다. 「이번 주 초안 만들기」를 눌러 보세요. 다음 자동 초안: ' + (state.status?.schedule || '매주 월요일 오전 9시') })); return; }
    for (const n of rows) {
      const open = state.open === n.id;
      const meta = h('span', { class: 'meta' }, h('b', { class: 'st st-' + n.status, text: ST[n.status] || n.status }), n.periodLabel || '', ' · ', n.source === 'site_ai' ? '사이트 AI 자동' : '직접 작성',
        n.sentCount ? ' · 발송 ' + n.sentCount + '명' : '', n.publishedAt ? ' · 공개 ' + fmtDate(n.publishedAt) : '');
      const row = h('article', { class: 'row' + (open ? ' open' : ''), 'data-id': n.id },
        h('button', { type: 'button', class: 'row-main', 'aria-expanded': String(open), onclick: () => { state.open = open ? '' : n.id; render(); } }, meta, h('strong', { text: n.title || '(제목 없음)' }), n.summary ? h('span', { class: 'sum', text: n.summary }) : null));
      if (open) row.append(editor(n));
      box.append(row);
    }
  }
  async function act(label, fn, done) {
    if (state.busy) return; state.busy = true; say(label + ' 중…');
    for (const b of document.querySelectorAll('.btn')) b.disabled = true;
    try { const d = await fn(); if (d?.newsletter) state.open = d.newsletter.id; await load(true); say(done || d?.message || (label + ' 완료'), 'ok'); }
    catch (e) { if (e.login) return needLogin(); say(e.message + (e.data?.connectUrl ? ' → ' + e.data.connectUrl : ''), 'err'); }
    finally { state.busy = false; for (const b of document.querySelectorAll('.btn')) b.disabled = false; }
  }
  async function load(quiet) {
    if (!token()) return needLogin();
    try {
      const [list, status] = await Promise.all([api('/newsletters?site=' + encodeURIComponent(CFG.site)), api('/site-status?site=' + encodeURIComponent(CFG.site))]);
      state.list = list.newsletters || []; state.status = status; $('app').hidden = false; $('need').hidden = true;
      if (!quiet && !state.open) { const first = state.list.find(n => n.status === 'DRAFT'); if (first) state.open = first.id; }
      render();
    } catch (e) { if (e.login) return needLogin(); say(e.message, 'err'); $('app').hidden = false; }
  }
  $('mk').onclick = () => act('이번 주 초안 만들기', () => api('/newsletters/draft', { method: 'POST', body: JSON.stringify({ site: CFG.site, current: true }) }), null);
  $('mn').onclick = () => act('새 소식지', () => api('/newsletters', { method: 'POST', body: JSON.stringify({ site: CFG.site, title: '' }) }), '새 소식지를 만들었습니다. 내용을 쓰고 저장해 주세요.');
  load();
}

export function renderSiteNewsletterAdmin(siteOrKey) {
  const site = typeof siteOrKey === 'string' ? SITES[siteOrKey] : siteOrKey;
  if (!site) throw new Error('unknown_site');
  const focus = site.weekly?.focus || '';
  const cfg = { site: site.key, publicPath: sitePath(site) };
  const center = site.orgs?.some(o => o === 'church' || o === 'mission')
    ? `<a class="btn" href="/sosik/admin" target="_blank" rel="noopener">편지·보고 발송 화면 ↗</a>` : '';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>소식지 관리 · ${esc(site.name)}</title><meta name="robots" content="noindex"><meta name="ekodi-newsletter-site" content="${esc(site.key)}"><meta name="ekodi-module" content="${WEEKLY_MODULE_VERSION}">
<style>${CSS}</style><script>/* 사이트 마이페이지 「사이트관리」 탭(같은 출처 프레임) 안에서는 자체 머리를 숨긴다. */if(window.top!==window.self)document.documentElement.classList.add('in-frame')</script></head><body>
<header class="top"><div class="wrap"><a class="brand" href="${esc(site.home)}">${esc(site.name)}</a><a href="${esc(sitePath(site))}">소식지 공개 화면</a></div></header>
<main class="wrap">
<section class="head" aria-labelledby="nlTitle"><h1 id="nlTitle">${esc(site.name)} 소식지 관리</h1>
<p class="lead">${esc(WEEKLY_SCHEDULE_LABEL)}, 사이트 AI가 지난주 ${focus ? `${esc(focus)} ` : ''}소식을 모아 초안을 만듭니다. 목록에서 검토·수정한 뒤 공개와 구독자 발송을 정해 주세요. 초안은 공개하기 전까지 보이지 않습니다.</p>
<div class="facts" id="facts"></div>
<div class="bar"><button class="btn p" type="button" id="mk">이번 주 초안 만들기</button><button class="btn" type="button" id="mn">직접 쓰기</button>${center}</div></section>
<section id="need" class="head" hidden><p>소식지를 관리하려면 로그인해 주세요.</p><a class="btn p" id="loginLink" href="https://ekodi.kr/auth/" target="_top">로그인</a></section>
<div id="app" hidden><nav class="chips" id="chips" aria-label="상태별 보기"></nav><p class="msg" id="msg" role="status" aria-live="polite"></p><section class="list" id="list" aria-label="소식지 목록"></section></div>
</main>
<script>/* 배포 번들러가 함수에 붙이는 __name 도우미(없으면 화면이 통째로 멈춘다) */var __name=function(f){return f};(${siteNewsletterAdminClient.toString()})(${JSON.stringify(cfg).replace(/</g, '\\u003c')});</script>
</body></html>`;
}
