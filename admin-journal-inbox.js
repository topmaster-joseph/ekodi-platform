/* JOURNAL-EDITOR-ALERTS-20261113 · JOURNAL-PILL-TITLE-20261206 — 최고관리자 메인 왼쪽 타이틀 옆 '저널 새 소식 n' (조용한 표시: 소리·푸시 없음). */
(() => {
'use strict';
if (window.__ekodiJournalInbox) return;
window.__ekodiJournalInbox = true;
const TOKEN_KEY = 'ekodi-auth-token';
const KIND = { letter: '독자 편지', submission: '원고 투고', essay: '에코디언 에세이' };
const token = () => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let pill = null, panel = null, data = null;

async function api(method = 'GET', body = null) {
  const t = token(); if (!t) return null;
  const r = await fetch('/api/control/journal-inbox', { method, cache: 'no-store', credentials: 'same-origin',
    headers: { authorization: `Bearer ${t}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return r.ok ? r.json() : null;
}
// JOURNAL-PILL-TITLE-20261206: 알림은 메인 왼쪽 타이틀('EKODI Control') 바로 옆에 둔다.
// 타이틀이 없는 화면에서만 예전처럼 오른쪽 위에 떠 있는 표시로 돌아간다.
const FLOAT_CSS = 'position:fixed;top:12px;right:16px;z-index:9000;min-height:36px;padding:6px 14px;margin:0;border:1px solid #7a1f1f;border-radius:999px;background:#fff;color:#7a1f1f;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.08);cursor:pointer';
const INLINE_CSS = 'position:static;vertical-align:middle;margin:0 0 0 10px;min-height:28px;padding:3px 11px;border:1px solid #7a1f1f;border-radius:999px;background:#fff;color:#7a1f1f;font:600 12px/1.2 system-ui,sans-serif;box-shadow:none;cursor:pointer';
function titleAnchor() {
  const pick = (doc) => { try { return doc?.querySelector('.topbar strong') || null; } catch { return null; } };
  const frame = document.getElementById('ekodiControlHomeFrame');
  const region = document.getElementById('ekodiControlHome');
  if (frame && region && !region.hidden) {
    let inner = null; try { inner = frame.contentDocument; } catch { inner = null; }
    const t = pick(inner); if (t) return t;
  }
  return pick(document);
}
function place() {
  if (!pill) return;
  const anchor = titleAnchor();
  if (anchor) {
    if (pill.parentNode !== anchor) { if (panel) { panel.remove(); panel = null; } anchor.appendChild(pill); }
    if (pill.style.position !== 'static') pill.style.cssText = INLINE_CSS;
  } else {
    if (pill.parentNode !== document.body) { if (panel) { panel.remove(); panel = null; } document.body.appendChild(pill); }
    if (pill.style.position !== 'fixed') pill.style.cssText = FLOAT_CSS;
  }
}
function ensurePill() {
  if (pill) return pill;
  pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'ekodi-journal-inbox-pill';
  pill.setAttribute('aria-haspopup', 'dialog');
  pill.style.cssText = FLOAT_CSS;
  pill.addEventListener('click', toggle);
  place();
  return pill;
}
function render() {
  const n = Number(data?.newCount || 0);
  if (!n) { if (pill) pill.hidden = true; return; }
  ensurePill();
  pill.hidden = false;
  pill.textContent = `저널 새 소식 ${n}`;
  pill.setAttribute('aria-label', `에코디저널 새 소식 ${n}건 보기`);
}
function toggle() {
  if (panel) { panel.remove(); panel = null; return; }
  const doc = pill.ownerDocument || document;
  panel = doc.createElement('div');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '에코디저널 새 소식');
  panel.style.cssText = 'position:fixed;top:56px;right:16px;z-index:9001;width:min(420px,calc(100vw - 32px));max-height:70vh;overflow:auto;padding:16px;background:#fff;border:1px solid #d9d4c7;border-radius:12px;box-shadow:0 18px 40px rgba(0,0,0,.14);font:14px/1.6 system-ui,sans-serif;color:#121212';
  const items = (data?.items || []).map((i) => `<li style="padding:10px 0;border-bottom:1px solid #eee;${i.seen_at ? 'opacity:.6' : ''}">
    <strong style="color:#7a1f1f;font-size:12px">${esc(KIND[i.kind] || i.kind)}</strong>
    <div>${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.title)}</a>` : esc(i.title)}</div>
    <div style="font-size:12px;color:#5d5850">${esc(i.sender_name || '')}${i.detail ? ' · ' + esc(i.detail) : ''} · ${esc(new Date(i.received_at).toLocaleString('ko-KR'))}</div></li>`).join('');
  panel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <strong>에코디저널 새 소식</strong>
      <button type="button" data-seen style="min-height:36px;padding:4px 12px;border:1px solid #121212;background:#fff;border-radius:8px;cursor:pointer">모두 확인</button></div>
    <p style="margin:6px 0 0;font-size:12px;color:#5d5850">독자 편지·투고는 매일 저녁 6시 요약 메일로도 받습니다. 에코디언 에세이는 투고 메일 24시간 뒤 게재됩니다.</p>
    <ul style="list-style:none;margin:8px 0 0;padding:0">${items || '<li>새 소식이 없습니다.</li>'}</ul>`;
  panel.querySelector('[data-seen]').addEventListener('click', async () => {
    await api('POST', { action: 'seen' }).catch(() => null);
    await refresh();
    if (panel) { panel.remove(); panel = null; }
  });
  if (pill.style.position === 'static') {   // 타이틀 옆 알림 바로 아래, 왼쪽 정렬로 연다
    const r = pill.getBoundingClientRect();
    const vw = doc.documentElement.clientWidth || 800;
    panel.style.top = `${Math.round(r.bottom + 8)}px`;
    panel.style.right = 'auto';
    panel.style.left = `${Math.max(16, Math.min(Math.round(r.left), vw - 436))}px`;
  }
  doc.body.appendChild(panel);
}
async function refresh() {
  try { data = await api(); } catch { data = null; }
  render();
}
refresh();
setInterval(place, 1500);             // 화면 전환·임베드 로드 뒤에도 타이틀 옆 자리를 지킨다
setInterval(refresh, 10 * 60_000);   // 10분에 한 번 조용히 갱신
})();
