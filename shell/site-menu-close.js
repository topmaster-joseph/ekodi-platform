// SITE-MENU-UX-001 (2026-12-13 소유자 지시): 모든 사이트 공통 메뉴 버튼 규칙.
// 1) 오른쪽 위 메뉴(햄버거) 버튼은 줄 3개로 보인다(줄 2개짜리 버튼에 가운데 줄을 하나 더한다).
// 2) 메뉴가 열려 있을 때 메뉴·버튼이 아닌 다른 곳을 누르거나 Esc를 누르면 메뉴가 자연스럽게 닫힌다.
// 각 사이트의 원래 토글 동작(button.click())으로 닫으므로 사이트별 상태(aria-expanded·클래스)가 어긋나지 않는다.
// SITE-MYPAGE-TABS-001 (2026-12-19): 공유 입구를 거치지 않는 자체 마이페이지(교회·상인회 등)도 이 공통 스크립트를 불러오므로,
// 마이페이지 주소(/{사이트}/my, /{사이트}/mypage, ?view=my)에서는 공통 마이페이지 탭을 한 번 붙인다(바닥글 /shell/user-ui-footer.js 와 같은 규칙).
(()=>{try{
  if(location.origin!=='https://ekodi.kr'||document.querySelector('script[src^="/shell/site-mypage.js"],script[src^="https://ekodi.kr/shell/site-mypage.js"]'))return;
  const parts=location.pathname.split('/').filter(Boolean).map(p=>p.toLowerCase());
  const reserved=['my','auth','admin','api','shell','workspace-api','privacy','terms','checkin'];
  if(!parts.length||reserved.includes(parts[0])||parts.includes('admin'))return;
  const mine=(parts.length===2&&(parts[1]==='my'||parts[1]==='mypage'))||new URLSearchParams(location.search).get('view')==='my';
  if(!mine)return;
  const sc=document.createElement('script');sc.src='/shell/site-mypage.js';sc.defer=true;sc.dataset.ekodiSiteMypageScript='menu-close';(document.body||document.documentElement).append(sc);
}catch{}})();
// SITE-MYPAGE-EVERY-SITE-001 (2026-12-25): 자체 머리글 사이트도 로그인하면 이름이 그 사이트 마이페이지로 간다(로그인한 브라우저에서만 불러온다).
(()=>{try{
  if(location.origin!=='https://ekodi.kr'||document.querySelector('script[src^="/shell/site-mypage-entry.js"]'))return;
  if(!Object.keys(localStorage).some(k=>/^sb-renzehysxirjilvdxacv-auth-token/.test(k)))return;
  const sc=document.createElement('script');sc.src='/shell/site-mypage-entry.js';sc.defer=true;(document.body||document.documentElement).append(sc);
}catch{}})();
(() => {
  if (window.__ekodiSiteMenuClose) return;
  window.__ekodiSiteMenuClose = 'v1';
  const SELECTOR = [
    'button.menu-button', '.church-shell-menu-button', 'button.menu-toggle', 'button.nav-toggle', 'button.hamburger',
    'button[data-menu-toggle]', 'button[aria-controls][aria-label*="메뉴"]', 'button[aria-controls][aria-label*="menu" i]'
  ].join(',');
  const OPEN_CLASSES = ['open', 'is-open', 'active', 'show', 'menu-open', 'nav-open'];
  const isBar = (el) => (el.tagName === 'SPAN' || el.tagName === 'I') && !el.textContent.trim() && !el.children.length;

  function ensureThreeBars(button) {
    if (!button || button.dataset.ekodiMenuBars) return;
    const kids = [...button.children];
    if (kids.length !== 2 || !kids.every(isBar) || button.textContent.trim()) { button.dataset.ekodiMenuBars = 'kept'; return; }
    const middle = kids[0].cloneNode(false);
    middle.removeAttribute('id');
    middle.dataset.ekodiMenuBar = 'middle';
    button.insertBefore(middle, kids[1]);
    try {
      const style = getComputedStyle(kids[0]);
      if (style.position === 'absolute' || style.position === 'fixed') {
        middle.style.top = '50%'; middle.style.bottom = 'auto'; middle.style.transform = 'translateY(-50%)';
      }
    } catch {}
    button.dataset.ekodiMenuBars = '3';
  }

  const controlled = (button) => {
    const ids = String(button.getAttribute('aria-controls') || '').split(/\s+/).filter(Boolean);
    return ids.map((id) => document.getElementById(id)).filter(Boolean);
  };
  const hasOpenClass = (el) => OPEN_CLASSES.some((name) => el.classList.contains(name));
  function isOpen(button) {
    const expanded = button.getAttribute('aria-expanded');
    if (expanded === 'true') return true;
    if (expanded === 'false') return false;
    return hasOpenClass(button) || controlled(button).some(hasOpenClass);
  }
  function insideMenu(button, target) {
    if (button.contains(target)) return true;
    const panels = controlled(button);
    if (panels.some((panel) => panel.contains(target))) return true;
    // 연결 대상이 표시되지 않은 사이트는 버튼이 속한 머리 영역(header) 안을 메뉴 영역으로 본다.
    if (!panels.length) { const header = button.closest('header, .site-header, [role="banner"]'); if (header && header.contains(target)) return true; }
    return false;
  }
  function closeMenu(button) {
    button.click();
    if (!isOpen(button)) return;
    // 사이트 토글이 닫지 못한 경우에만 상태를 직접 되돌린다.
    button.setAttribute('aria-expanded', 'false');
    for (const el of [button, ...controlled(button)]) for (const name of OPEN_CLASSES) el.classList.remove(name);
  }
  const openButtons = () => [...document.querySelectorAll(SELECTOR)].filter((button) => button.isConnected && isOpen(button));

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Node)) return;
    for (const button of openButtons()) if (!insideMenu(button, target)) closeMenu(button);
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    for (const button of openButtons()) { closeMenu(button); try { button.focus(); } catch {} }
  });

  const upgrade = (root = document) => { try { root.querySelectorAll(SELECTOR).forEach(ensureThreeBars); } catch {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => upgrade(), { once: true }); else upgrade();
  // 머리 영역을 늦게 그리는 사이트(교회 셸 등)도 같은 규칙을 받는다.
  try {
    let pending = false;
    new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; upgrade(); }); })
      .observe(document.documentElement, { childList: true, subtree: true });
  } catch {}
})();
