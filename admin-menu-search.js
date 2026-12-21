// ADMIN-MENU-SEARCH-001 (2026-12-21 소유자 승인 보완안): 최고관리자 왼쪽 메뉴 맨 위 「메뉴 검색」.
// 메뉴가 길어 휴대폰에서 찾기 어려우므로, 글자를 넣으면 이름이 맞는 메뉴만 남긴다(화면 표시만, 권한·주소는 그대로).
// 왼쪽 메뉴는 다시 그려질 수 있으므로(admin-sidebar.js), 다시 그려질 때마다 같은 검색어를 다시 적용한다.
export const ADMIN_MENU_SEARCH_ID = 'ekodiAdminMenuSearch';

export function adminMenuMatches(label = '', query = '') {
  const q = String(query || '').replace(/\s+/g, '').toLowerCase();
  if (!q) return true;
  return String(label || '').replace(/[\s·]+/g, '').toLowerCase().includes(q.replace(/·/g, ''));
}

if (typeof document !== 'undefined' && !document.getElementById(ADMIN_MENU_SEARCH_ID)) {
  const sidebar = document.querySelector('.sidebar');
  const nav = sidebar?.querySelector('nav');
  if (sidebar && nav) {
    const style = document.createElement('style');
    style.textContent = `.ekodi-admin-menu-search{display:block;margin:6px 8px 4px;position:relative}
.ekodi-admin-menu-search input{width:100%;box-sizing:border-box;min-height:34px;padding:5px 30px 5px 10px;border-radius:9px;border:1px solid var(--admin-border,#d9e2ec);font:inherit;font-size:14px;background:var(--ekodi-ui-surface,#fff)}
.ekodi-admin-menu-search button{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:none;font-size:16px;cursor:pointer;color:#66768a}
.ekodi-admin-menu-search-empty{margin:4px 12px;font-size:12px;color:#66768a}
[data-ekodi-menu-search-hidden="true"]{display:none!important}`;
    document.head.append(style);
    const box = document.createElement('label');
    box.id = ADMIN_MENU_SEARCH_ID; box.className = 'ekodi-admin-menu-search';
    const input = document.createElement('input');
    input.type = 'search'; input.placeholder = '메뉴 검색'; input.setAttribute('aria-label', '관리자 메뉴 검색'); input.autocomplete = 'off';
    const clear = document.createElement('button'); clear.type = 'button'; clear.textContent = '×'; clear.setAttribute('aria-label', '검색어 지우기'); clear.hidden = true;
    const empty = document.createElement('p'); empty.className = 'ekodi-admin-menu-search-empty'; empty.textContent = '맞는 메뉴가 없습니다.'; empty.hidden = true;
    box.append(input, clear);
    nav.insertAdjacentElement('beforebegin', box);
    box.insertAdjacentElement('afterend', empty);

    function apply() {
      const q = input.value;
      let shown = 0;
      for (const details of nav.querySelectorAll('.admin-global-details')) {
        let inGroup = 0;
        for (const item of details.querySelectorAll('.admin-detail-item')) {
          const ok = adminMenuMatches(item.textContent || item.title || '', q);
          if (ok) { inGroup++; shown++; }
          if (ok) item.removeAttribute('data-ekodi-menu-search-hidden'); else item.setAttribute('data-ekodi-menu-search-hidden', 'true');
        }
        if (q && !inGroup) details.setAttribute('data-ekodi-menu-search-hidden', 'true'); else details.removeAttribute('data-ekodi-menu-search-hidden');
      }
      clear.hidden = !q; empty.hidden = !q || shown > 0;
    }
    input.addEventListener('input', apply);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { input.value = ''; apply(); }
      if (e.key === 'Enter') { const first = nav.querySelector('.admin-global-details .admin-detail-item:not([data-ekodi-menu-search-hidden])'); if (first) { e.preventDefault(); first.click(); } }
    });
    clear.addEventListener('click', () => { input.value = ''; apply(); input.focus(); });
    // 메뉴를 고르면 검색어를 비워 전체 메뉴로 돌아간다.
    nav.addEventListener('click', (e) => { if (input.value && e.target.closest('.admin-detail-item')) setTimeout(() => { input.value = ''; apply(); }, 0); });
    try { new MutationObserver(() => { if (input.value) apply(); }).observe(nav, { childList: true, subtree: true }); } catch {}
  }
}
