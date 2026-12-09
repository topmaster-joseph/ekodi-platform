// AUTH-INAPP-BROWSER-001 (2026-12-08): 카카오톡·네이버·인스타그램 등 앱 안의 브라우저에서
// 에코디 로그인(/auth)을 열면 Google이 정책상 로그인을 막는다(403 disallowed_useragent, 2021-09-30~).
// 또 앱 안의 브라우저는 휴대폰 기본 브라우저와 로그인 저장소가 따로라서, 한쪽에서 로그인해도 다른 쪽은
// 로그인되지 않은 것처럼 보인다. 그래서 로그인 화면에서만:
//  * 카카오톡: 같은 로그인 주소를 기본 브라우저로 자동으로 한 번 넘긴다(kakaotalk://web/openExternal).
//  * 그 밖의 안드로이드 앱 브라우저: Chrome으로 여는 버튼.
//  * 그 밖의 아이폰 앱 브라우저: 'Safari로 열기' 안내와 주소 복사 버튼.
// 카카오·네이버·이메일 로그인은 앱 안에서도 되므로 막지 않는다. 돌아갈 주소(returnTo)는 그대로 유지된다.
(function (root) {
  'use strict';
  const RULES = [
    ['kakaotalk', /KAKAOTALK/i],
    ['naver', /NAVER\(inapp|\bNAVER\//i],
    ['instagram', /Instagram/i],
    ['facebook', /FBAN|FBAV|FB_IAB/i],
    ['line', /\bLine\//i],
    ['band', /\bBAND\//i],
    ['daum', /DaumApps/i],
    ['webview', /;\s*wv\)/i],
  ];
  function detect(ua) {
    const s = String(ua || '');
    for (const [kind, re] of RULES) if (re.test(s)) return { kind, android: /Android/i.test(s), ios: /iPhone|iPad|iPod/i.test(s) };
    return null;
  }
  function kakaoExternalUrl(url) { return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(String(url)); }
  function androidChromeIntent(url) {
    const u = new URL(String(url));
    return 'intent://' + u.host + u.pathname + u.search + u.hash + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(u.href) + ';end';
  }
  // 어떤 행동을 할지 정한다(화면과 분리해 시험할 수 있게).
  function plan(ua, href) {
    const info = detect(ua);
    if (!info) return null;
    if (info.kind === 'kakaotalk') return { kind: info.kind, auto: kakaoExternalUrl(href), button: { label: '기본 브라우저로 열기', href: kakaoExternalUrl(href) } };
    if (info.android) return { kind: info.kind, auto: '', button: { label: 'Chrome으로 열기', href: androidChromeIntent(href) } };
    return { kind: info.kind, auto: '', button: null, copy: true };
  }
  const TRIED_KEY = 'ekodi-inapp-external-tried';
  function render(doc, p, href) {
    doc.documentElement.dataset.inappBrowser = p.kind;
    const box = doc.createElement('section');
    box.id = 'inappBrowserNotice';
    box.setAttribute('role', 'status');
    box.style.cssText = 'margin:0 0 14px;padding:12px 14px;border:1px solid #e0b84b;border-radius:10px;background:#fff8e1;color:#3d3200;font-size:14px;line-height:1.55';
    const p1 = doc.createElement('p');
    p1.style.margin = '0 0 8px';
    p1.textContent = '지금은 앱 안의 브라우저입니다. Google 로그인은 휴대폰 기본 브라우저(Chrome·Safari)에서만 됩니다. 카카오·네이버·이메일 로그인은 여기서도 됩니다.';
    box.append(p1);
    if (p.button) {
      const a = doc.createElement('a');
      a.href = p.button.href; a.textContent = p.button.label; a.id = 'inappOpenExternal';
      a.style.cssText = 'display:inline-block;padding:9px 14px;border-radius:8px;background:#1f6f5c;color:#fff;font-weight:700;text-decoration:none';
      box.append(a);
    }
    if (p.copy) {
      const tip = doc.createElement('p');
      tip.style.margin = '0 0 8px';
      tip.textContent = '화면 오른쪽 위(또는 아래)의 ⋯ 메뉴에서 「Safari로 열기」를 누르거나, 주소를 복사해 Safari에 붙여 넣어 주세요.';
      box.append(tip);
      const b = doc.createElement('button');
      b.type = 'button'; b.id = 'inappCopyLink'; b.textContent = '로그인 주소 복사';
      b.style.cssText = 'padding:9px 14px;border-radius:8px;border:1px solid #1f6f5c;background:#fff;color:#1f6f5c;font-weight:700';
      b.addEventListener('click', async () => {
        try { await root.navigator.clipboard.writeText(href); b.textContent = '복사했습니다'; } catch { b.textContent = '주소: ' + href; }
      });
      box.append(b);
    }
    const card = doc.querySelector('.auth-card') || doc.body;
    card.prepend(box);
  }
  function start() {
    const doc = root.document, href = root.location.href;
    const p = plan(root.navigator.userAgent, href);
    if (!p) return;
    const mount = () => render(doc, p, href);
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
    // 카카오톡은 한 탭에서 한 번만 자동으로 넘긴다(되돌아와도 반복하지 않음).
    // 화면을 다 그리고 안내를 띄운 뒤에 넘긴다: 넘기기가 처리되지 않는 환경에서도 로그인 화면은 남아 있어야 한다
    // (문서 읽는 중에 넘기면 읽기가 멈춰 빈 화면이 될 수 있음 — 에코디 브라우저 kakaotalk 프로필에서 확인, 2026-12-08).
    if (p.auto) {
      let tried = false;
      try { tried = root.sessionStorage.getItem(TRIED_KEY) === '1'; root.sessionStorage.setItem(TRIED_KEY, '1'); } catch {}
      if (!tried) {
        const go = () => root.setTimeout(() => { try { root.location.href = p.auto; } catch {} }, 600);
        if (doc.readyState === 'complete') go(); else root.addEventListener('load', go, { once: true });
      }
    }
  }
  root.EkodiInAppBrowser = Object.freeze({ detect, plan, kakaoExternalUrl, androidChromeIntent });
  if (root.document && root.location && root.navigator) start();
})(typeof window !== 'undefined' ? window : globalThis);
