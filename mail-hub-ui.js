// EKODI-MAIL-HUB-UI-001 (2026-12-23): 메일함·주소록·휴대폰 알림·메일 관리를 한 줄의 같은 머리글로 묶는다.
// 소유자 요청: 통합메일함과 메일관리의 이질감 해소, 주소록·알림과 흩어지지 않게 일관된 디자인으로 한 화면에서 오가기.
// 색은 메일 관리 화면(밝은 남색 #1f3c88 · 배경 #f3f6fb)을 기준으로 통일한다.
// 최고관리자 전용(mail-hub-access.js): 로그인 전에는 '최고관리자 전용' 안내와 로그인 버튼, 다른 계정이면 계정 바꾸기 안내.

export const MAIL_HUB_LINKS = Object.freeze([
  { key: 'inbox', label: '메일함', href: '/mail/' },
  { key: 'contacts', label: '주소록', href: '/mail/contacts/' },
  { key: 'docs', label: '문서 관리', href: '/mail/admin#docs' },
  { key: 'alerts', label: '휴대폰 알림', href: '/mail/admin#setup' },
]);

// MAIL-INBOX-MANAGE-001 (2027-01-03 소유자 지시): 「메일 관리」는 머리글에서 빼고 「메일함」 안의 탭으로 합친다.
// 받은 메일(/mail/)과 계정 관리(/mail/admin) 화면이 같은 자리에 같은 탭 줄을 보인다. 주소와 권한은 그대로다.
export const MAIL_BOX_TABS = Object.freeze([
  { key: 'inbox', label: '받은 메일', href: '/mail/' },
  { key: 'accounts', label: '메일 계정', href: '/mail/admin#accounts' },
  { key: 'add', label: '계정 등록', href: '/mail/admin#add' },
  { key: 'google', label: '연결 설정', href: '/mail/admin#google' },
  { key: 'agent', label: 'AI 사용 승인', href: '/mail/admin#agent' },
]);
export const MAIL_BOX_CSS = `.mbox-tabs{display:flex;flex-wrap:wrap;gap:4px;background:#e7edf8;border-radius:12px;padding:4px;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif}.mbox-tabs[hidden]{display:none!important}.mbox-tabs a{flex:1 1 auto;text-align:center;text-decoration:none;white-space:nowrap;color:#334155!important;font-size:14px;font-weight:700;line-height:1.3;padding:8px 10px;border-radius:9px}.mbox-tabs a[aria-current="page"]{background:#fff;color:#14306e!important;box-shadow:0 1px 3px rgba(20,48,110,.14)}.mbox-tabs a:focus-visible{outline:3px solid #6386d9;outline-offset:2px}@media(max-width:640px){.mbox-tabs a{font-size:13px;padding:8px 7px}}`;
export function mailBoxTabs(active) {
  return `<nav class="mbox-tabs mhub-page" id="mailBoxTabs" aria-label="메일함 메뉴" data-mhub-content data-ekodi-mypage-content data-ekodi-keep-links>${MAIL_BOX_TABS.map((t) => `<a href="${t.href}" target="_top" data-mbox="${t.key}"${t.key === active ? ' aria-current="page"' : ''}>${t.label}</a>`).join('')}</nav>`;
}

// EKODI-MAIL-HUB-UI-002 (2026-12-23 소유자 지시): 네 화면의 가운데 폭을 같게(--mhub-width), 로그인 표시는 이 머리글 한 곳에만,
// 메뉴도 이 줄 하나로(메일 관리 안의 같은 이름 탭 줄은 숨김). 휴대폰에서는 메뉴가 둘째 줄로 내려간다.
export const MAIL_HUB_CSS = `:root{--mhub-width:1180px}html[data-mhub-frame][lang]{color-scheme:only light!important}header.mhub-head{display:block!important;position:sticky!important;top:0!important;z-index:20;width:auto!important;max-width:none!important;min-height:0!important;height:auto!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;backdrop-filter:none!important}.mhub-head+:is([data-ekodi-user-header-spacer],[data-ekodi-mobile-header-spacer]){display:none!important}.mhub,.mhub-page{width:min(var(--mhub-width),calc(100% - 24px))!important;max-width:none!important;margin-inline:auto!important;box-sizing:border-box}
.mhub{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap;margin-block:0;padding:8px 14px;background:#fff;border:1px solid #e3e8f0;border-top:0;border-radius:0 0 14px 14px;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#172033}
.mhub-brand{font-size:16px;font-weight:800;color:#14306e!important;text-decoration:none;white-space:nowrap}
.mhub-tabs{display:flex;gap:4px;background:#e7edf8;border-radius:12px;padding:4px;flex:1 1 420px;min-width:0}
.mhub-tabs a{flex:1 1 auto;display:flex;align-items:center;justify-content:center;text-align:center;word-break:keep-all;line-height:1.2;text-decoration:none;color:#334155!important;font-size:14px;font-weight:700;padding:8px 10px;border-radius:9px}
.mhub-tabs a[aria-current="page"]{background:#fff;color:#14306e!important;box-shadow:0 1px 3px rgba(20,48,110,.14)}
.mhub-account{display:flex;align-items:center;gap:10px;margin-left:auto;font-size:13px;min-width:0}
.mhub-account a{display:inline-flex!important;align-items:center;min-height:32px!important;padding:0!important;margin:0!important;border:0!important;background:none!important;color:#334155!important;text-decoration:none;font-weight:600;white-space:nowrap}.mhub-account a:hover{text-decoration:underline}
.mhub-account .mhub-me{display:block!important;font-size:13px;line-height:32px;font-weight:700;white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis}
.mhub>[data-ekodi-unified-auth]{display:none!important}
.mhub a:focus-visible{outline:3px solid #6386d9;outline-offset:2px}
.mhub-gate{max-width:560px;margin:48px auto;padding:28px 24px;background:#fff;border:1px solid #e3e8f0;border-radius:16px;text-align:center;color:#172033;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif}
.mhub-gate h2{margin:0 0 8px;font-size:20px;color:#14306e}.mhub-gate p{margin:0 0 18px;color:#5b6577;line-height:1.6;font-size:14px}
.mhub-gate a{display:inline-block;background:#1f3c88;color:#fff!important;text-decoration:none;border-radius:10px;padding:11px 18px;font-weight:700}
@media(max-width:1020px){.mhub-tabs{order:3;flex-basis:100%}}
@media(max-width:640px){header.mhub-head{position:static!important}.mhub,.mhub-page{width:calc(100% - 16px)!important}.mhub{padding:8px;border-radius:0 0 12px 12px}.mhub-brand{font-size:14px}.mhub-tabs{gap:2px;padding:3px}.mhub-tabs a{font-size:12.5px;padding:8px 3px;flex:1 1 0}.mhub-account{gap:9px;font-size:12px}.mhub-account .mhub-me{max-width:34vw}}
.mhub-foot{flex:none;margin:0!important;padding:0!important;border:0!important;background:transparent!important;color:#5b6577!important;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif}
.mhub-foot-in{width:min(var(--mhub-width),calc(100% - 24px));margin:0 auto;padding:7px 14px;box-sizing:border-box;display:flex!important;flex-direction:row!important;flex-wrap:wrap;align-items:center;justify-content:center!important;text-align:center;gap:2px 18px;font-size:12px;line-height:1.5;background:#fff;border:1px solid #e3e8f0;border-bottom:0;border-radius:14px 14px 0 0}
html[data-mhub-frame][lang] body .mhub-foot>.ekodi-footer-traffic.ekodi-footer-traffic{display:none!important}.mhub-foot-in>*{order:0!important;margin:0!important;width:auto!important;flex:none!important}.mhub-foot-in nav{display:flex!important;flex-wrap:wrap;justify-content:center;gap:2px 14px}.mhub-foot-in a{color:#334155!important;text-decoration:none;font-weight:600}.mhub-foot-in a:hover{text-decoration:underline}
@media(max-width:640px){.mhub-foot-in{width:calc(100% - 16px);padding:5px 8px;font-size:11px;gap:0 10px}.mhub-foot-in nav{gap:0 9px}}
@media(min-height:520px){html[data-mhub-frame][lang],html[data-mhub-frame][lang] body{height:100dvh!important;min-height:0!important;max-height:100dvh!important;overflow:hidden!important;margin:0!important;padding:0!important;background:#f3f6fb!important}html[data-mhub-frame][lang] body{display:flex!important;flex-direction:column!important}html[data-mhub-frame][lang] :is(body,.ma)>:is(header.mhub-head,.mhub-page){flex:none}html[data-mhub-frame][lang] :is(body,.ma)>main.mhub-page{flex:1 1 0!important;min-height:0!important;height:auto!important;max-height:none!important;overflow:hidden!important;margin-block:0!important;padding-block:0 10px!important}html[data-mhub-frame][lang] .mhub-scroll{overflow-y:auto!important;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#c3cde0 transparent}html[data-mhub-frame] .mhub-scroll:is(:focus,:focus-visible){outline:none!important}}`;

// EKODI-MAIL-HUB-FRAME-001 (2026-12-23 소유자 지시 「헤더와 푸터 메뉴 및 설정 동일하게 중앙에 스크롤 없이」):
// 다섯 화면이 머리글 – 내용 – 바닥글을 한 화면에 고정해 같은 자리에 보인다. 긴 목록만 카드 안(.mhub-scroll)에서 넘긴다.
// 화면이 아주 낮을 때(520px 미만)는 보통 페이지 스크롤로 되돌아간다. <html data-mhub-frame> 에서만 적용.
export function mailHubFooter() {
  return `<footer class="mhub-foot" data-ekodi-service-footer="true" aria-label="사이트 운영 및 법적 고지"><div class="mhub-foot-in"><span>© ${new Date().getFullYear()} EKODIBIZ. All rights reserved.</span><nav aria-label="법적 고지"><a href="https://ekodi.kr/privacy" target="_top">개인정보처리방침</a><a href="https://ekodi.kr/terms" target="_top">이용약관</a><a href="https://ekodi.kr/ekodibiz/refund" target="_top">환불정책</a><a href="mailto:ekodibiz@gmail.com">문의</a></nav></div></footer>`;
}

export function mailHubBar(active) {
  const tabs = MAIL_HUB_LINKS.map((l) => `<a href="${l.href}" target="_top" data-mhub="${l.key}"${l.key === active ? ' aria-current="page"' : ''}>${l.label}</a>`).join('');
  return `<nav class="mhub" aria-label="에코디 업무함" data-mhub-active="${active}" data-ekodi-keep-links><a class="mhub-brand" href="/mail/" target="_top">EKODI 업무함</a><div class="mhub-tabs">${tabs}</div><div class="mhub-account" data-ekodi-page-account><a class="mhub-me" id="mhubMe" href="/my/" target="_top" aria-label="마이페이지"></a><a href="https://ekodi.kr/auth/?site=mail&amp;select_account=1&amp;return_to=https%3A%2F%2Fekodi.kr%2Fmail%2F" target="_top" id="switchAccount" title="다른 계정으로 로그인">계정 바꾸기</a><a href="#logout" role="button" id="mhubLogout">로그아웃</a></div></nav>`;
}

const LOGOUT_URL = 'https://renzehysxirjilvdxacv.supabase.co/auth/v1/logout?scope=local';
const PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';

/** 페이지 안 스크립트에서 쓰는 공통 함수(문자열로 삽입). 백슬래시를 쓰지 않는다(템플릿 문자열 안전). */
export const MAIL_HUB_CLIENT_JS = `function mhubSyncActive(){const bar=document.querySelector?.('.mhub');if(!bar||bar.dataset.mhubActive==='inbox'||bar.dataset.mhubActive==='contacts')return;const key=location.hash==='#setup'||location.hash==='#help'?'alerts':location.hash==='#docs'?'docs':'inbox';bar.querySelectorAll('[data-mhub]').forEach(a=>{if(a.dataset.mhub===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})}
if(typeof addEventListener==='function')addEventListener('hashchange',mhubSyncActive);try{mhubSyncActive()}catch{}
async function mhubLogout(token){try{await fetch('${LOGOUT_URL}',{method:'POST',headers:{apikey:'${PUBLISHABLE_KEY}',authorization:'Bearer '+token},keepalive:true})}catch{}try{for(const store of [localStorage,sessionStorage])for(const key of Object.keys(store))if(key.startsWith('sb-')&&key.includes('-auth-token'))store.removeItem(key)}catch{}location.reload()}
function mhubBindLogout(getToken){const b=document.getElementById('mhubLogout');if(b)b.onclick=e=>{e.preventDefault();if(confirm('에코디에서 로그아웃할까요?'))mhubLogout(getToken())}}
function mhubGate(kind,href){const box=document.createElement('section');box.className='mhub-gate';box.setAttribute('role','alert');const h=document.createElement('h2');h.textContent='최고관리자 전용 페이지입니다';const p=document.createElement('p');p.textContent=kind==='denied'?'지금 로그인한 계정에는 이용 권한이 없습니다. 최고관리자 계정으로 바꿔 로그인해 주세요.':'에코디 메일함·주소록·휴대폰 알림은 최고관리자에게만 제공됩니다. 최고관리자 계정으로 로그인해 주세요.';const a=document.createElement('a');a.href=href;a.textContent=kind==='denied'?'계정 바꾸기':'로그인';box.append(h,p,a);const bar=document.querySelector('.mhub');document.querySelectorAll('[data-mhub-content]').forEach(el=>{el.hidden=true;el.style.display='none'});if(!document.querySelector('.mhub-gate'))(bar?bar.after(box):document.body.prepend(box))}
async function mhubCheck(token){try{const r=await fetch('/api/mail/control/hub-access',{headers:{authorization:'Bearer '+token},cache:'no-store'});const d=await r.json().catch(()=>({}));if(r.ok){const me=document.getElementById('mhubMe');if(me){me.textContent=d.email||'';me.title=(d.email?d.email+' · ':'')+'마이페이지';me.setAttribute('aria-label',me.title)}return d.allowed!==false}return r.status!==403}catch{return true}}
function mhubLoginUrl(site,switchAccount){const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site',site);if(switchAccount)u.searchParams.set('select_account','1');u.searchParams.set('return_to',location.href);return u.toString()}`;
