/* EKODI Mall account chrome. Identity is verified by canonical auth, never by a stored label. */
(() => {
  'use strict';
  const key = 'sb-renzehysxirjilvdxacv-auth-token';
  const authOrigin = 'https://renzehysxirjilvdxacv.supabase.co';
  const publishable = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  // 통합 계정 주소(/my/) 링크는 공용 스크립트가 개별 사이트 머리글에서 정리하므로 몰 마이페이지로 연결한다.
  const MY_PAGE = '/ekodimall/?view=my';
  const hosts = [...document.querySelectorAll('[data-mall-account]')];
  // Older product/store/seller/checkout templates predate renderMallHeader.
  // Mount exactly the same account control without creating another header.
  if (!hosts.length) {
    const legacy = document.querySelector('header.header');
    if (legacy) {
      const host = document.createElement('span');
      host.className = 'mall-account';
      host.setAttribute('data-mall-account', '');
      host.setAttribute('aria-label', '내 계정');
      const login = document.createElement('a');
      login.className = 'mall-account-login';
      login.setAttribute('data-mall-login', '');
      login.textContent = '로그인';
      const signed = document.createElement('span');
      signed.className = 'mall-account-signed';
      signed.setAttribute('data-mall-signed', '');
      signed.hidden = true;
      // HEADER-NAME-MYPAGE-001 (소유자 2026-12-23): 이름을 누르면 마이페이지로 간다.
      const account = document.createElement('a');
      account.className = 'mall-account-id';
      account.href = MY_PAGE;
      account.setAttribute('data-mall-id', '');
      const logout = document.createElement('button');
      logout.type = 'button';
      logout.setAttribute('data-mall-logout', '');
      logout.textContent = '로그아웃';
      signed.append(account, logout);
      host.append(login, signed);
      // Keep visible even when the legacy nav is hidden on mobile.
      legacy.append(host);
      hosts.push(host);
    }
  }
  if (!hosts.length) return;
  let generation = 0;
  let signingOut = false;
  const read = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || 'null');
      const session = raw?.currentSession || raw?.session || raw;
      return { raw, session, token: session?.access_token || '' };
    } catch { return { raw: null, session: null, token: '' }; }
  };
  const loginHref = () => {
    const auth = new URL('/auth/', 'https://ekodi.kr');
    auth.searchParams.set('site', 'mall');
    const current = new URL(window.location.href);
    const safeReturn = current.origin === 'https://ekodi.kr' &&
      current.pathname.startsWith('/ekodimall')
      ? current.href : 'https://ekodi.kr/ekodimall/';
    auth.searchParams.set('return_to', safeReturn);
    return auth.href;
  };
  function showGuest() {
    displayedAccount = '';
    displayedAccountEmail = '';
    for (const host of hosts) {
      // 마이페이지에서는 공통 머리글이 계정 칸 일부를 정리할 수 있다. 없는 칸은 건너뛴다(없다고 멈추지 않는다).
      const login = host.querySelector('[data-mall-login]'), signed = host.querySelector('[data-mall-signed]'), id = host.querySelector('[data-mall-id]');
      if (login) login.hidden = false;
      if (signed) signed.hidden = true;
      if (id) id.textContent = '';
    }
  }
  function userLabel(user) {
    const email = String(user?.email || '').trim();
    // UI-only alias for this verified merchant identity; never a permission grant.
    if (email.toLowerCase() === 'bbqmuancg@gmail.com') return '비비큐청계점';
    const friendly = String(user?.user_metadata?.store_name ||
      user?.user_metadata?.display_name || user?.user_metadata?.full_name ||
      user?.user_metadata?.name || '').trim();
    if (friendly && friendly.length <= 32 && !friendly.includes('@')) return friendly;
    const linked = /^identity\+([a-z0-9_-]+)\.[^@]+@ekodi\.kr$/i.exec(email);
    if (linked) {
      const name = { kakao:'카카오', naver:'네이버', google:'구글', apple:'Apple', daum:'다음' }[linked[1].toLowerCase()];
      return (name || '연결') + ' 계정';
    }
    return email || String(user?.user_metadata?.user_name || user?.user_metadata?.preferred_username || '로그인 회원');
  }
  let displayedAccount = '';
  let displayedAccountEmail = '';
  let categoryObserver = null;
  // Only remove a duplicate signed-in account badge accidentally inserted into
  // the category nav; never remove a genuine product-category link.
  function tidyCategoryAccount() {
    if (!displayedAccount) return;
    const nav = document.querySelector?.('.mall-primary-nav');
    if (!nav?.children) return;
    const categories = {
      all:'전체상품', local:'로컬·특산물', general:'식품·건강',
      living:'생활·가전', book:'책·배움', digital:'디지털·구독', gift:'선물·기념품'
    };
    for (const item of [...nav.children]) {
      const label = String(item.textContent || '').trim();
      if (label !== displayedAccount && label !== displayedAccountEmail) continue;
      const category = item.dataset?.filterTarget;
      if (Object.prototype.hasOwnProperty.call(categories, category)) {
        item.textContent = categories[category];
      } else {
        item.remove();
      }
    }
  }
  function showMember(user) {
    const id = userLabel(user);
    displayedAccount = id;
    displayedAccountEmail = String(user?.email || '').trim();
    for (const host of hosts) {
      const login = host.querySelector('[data-mall-login]'), signed = host.querySelector('[data-mall-signed]');
      let slot = host.querySelector('[data-mall-id]');
      // 이름 칸이 이미 정리됐으면 다시 만든다: 이름이 없으면 마이페이지로 갈 길이 없다.
      if (!slot && signed?.prepend) {
        slot = document.createElement('a');
        slot.className = 'mall-account-id';
        slot.setAttribute('data-mall-id', '');
        signed.prepend(slot);
      }
      if (slot) {
        slot.href = MY_PAGE;
        slot.textContent = id;
        slot.title = id + ' · 마이페이지';
        slot.setAttribute?.('aria-label', id + ' · 마이페이지');
      }
      if (login) login.hidden = true;
      if (signed) signed.hidden = false;
    }
    tidyCategoryAccount();
    const nav = document.querySelector?.('.mall-primary-nav');
    if (nav && !categoryObserver && typeof MutationObserver === 'function') {
      categoryObserver = new MutationObserver(tidyCategoryAccount);
      categoryObserver.observe(nav, { childList:true, subtree:true, characterData:true });
    }
  }
  async function request(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6500);
    try { return await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' }); }
    finally { clearTimeout(timeout); }
  }
  async function currentToken() {
    const stored = read();
    if (!stored.token) return '';
    const expiry = Number(stored.session?.expires_at || 0);
    if (!expiry || expiry > Date.now() / 1000 + 45 || !stored.session?.refresh_token) return stored.token;
    try {
      const response = await request(authOrigin + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: publishable, 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token: stored.session.refresh_token })
      });
      if (!response.ok) return '';
      const result = await response.json();
      if (!result?.access_token) return '';
      const newer = read();
      // Another tab may have signed in/out while the old session was refreshing.
      if (newer.token !== stored.token) return newer.token;
      const updated = { ...stored.session, ...result,
        expires_at: Number(result.expires_at || 0) ||
          Math.floor(Date.now() / 1000) + Number(result.expires_in || 3600) };
      const merged = stored.raw?.currentSession
        ? { ...stored.raw, currentSession: updated }
        : stored.raw?.session ? { ...stored.raw, session: updated }
        : { ...stored.raw, ...updated };
      localStorage.setItem(key, JSON.stringify(merged));
      return updated.access_token;
    } catch { return ''; }
  }
  async function verify() {
    const version = ++generation;
    if (signingOut) return;
    let token = '';
    try { token = await currentToken(); } catch {}
    if (!token) { if (version === generation) showGuest(); return; }
    try {
      const response = await request(authOrigin + '/auth/v1/user', {
        headers: { apikey: publishable, authorization: 'Bearer ' + token, accept: 'application/json' }
      });
      if (!response.ok) throw new Error('session_unverified');
      const user = await response.json();
      if (version === generation && user?.id && read().token === token) showMember(user);
      else if (version === generation) showGuest();
    } catch {
      if (version === generation) showGuest();
    }
  }
  async function signOut() {
    if (signingOut) return;
    signingOut = true;
    ++generation;
    const previous = read();
    for (const host of hosts) {
      const button = host.querySelector('[data-mall-logout]');
      button.disabled = true;
      button.textContent = '로그아웃 중';
    }
    try {
      if (previous.token) await request(authOrigin + '/auth/v1/logout?scope=local', {
        method: 'POST', headers: { apikey: publishable, authorization: 'Bearer ' + previous.token }
      });
    } catch { /* Even when offline, the local session must be removed. */ }
    try {
      if (read().token === previous.token) {
        localStorage.removeItem(key);
        localStorage.removeItem('ekodi-books-buyer-session');
      }
    } catch {}
    showGuest();
    window.location.reload(); // Same URL, no arbitrary account-home redirect.
  }
  for (const host of hosts) {
    host.querySelector('[data-mall-login]').href = loginHref();
    host.querySelector('[data-mall-logout]').addEventListener('click', signOut);
  }
  window.addEventListener('pageshow', () => void verify());
  window.addEventListener('focus', () => void verify());
  window.addEventListener('storage', event => { if (event.key === key) void verify(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void verify();
  });
  void verify();
})();
