// EKODI-MAIL-HUB-UI-001 (2026-12-23): 메일함·주소록·휴대폰 알림·메일 관리를 한 줄의 같은 머리글로 묶는다.
// 소유자 요청: 통합메일함과 메일관리의 이질감 해소, 주소록·알림과 흩어지지 않게 일관된 디자인으로 한 화면에서 오가기.
// 색은 메일 관리 화면(밝은 남색 #1f3c88 · 배경 #f3f6fb)을 기준으로 통일한다.
// 최고관리자 전용(mail-hub-access.js): 로그인 전에는 '최고관리자 전용' 안내와 로그인 버튼, 다른 계정이면 계정 바꾸기 안내.

export const MAIL_HUB_LINKS = Object.freeze([
  { key: 'inbox', label: '메일함', href: '/mail/' },
  { key: 'contacts', label: '주소록', href: '/mail/contacts/' },
  { key: 'alerts', label: '휴대폰 알림', href: '/mail/admin#setup' },
  { key: 'admin', label: '메일 관리', href: '/mail/admin#accounts' },
]);

export const MAIL_HUB_CSS = `.mhub{width:100%;max-width:var(--mhub-width,1180px);margin:0 auto;box-sizing:border-box;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 16px;background:#fff;border:1px solid #e3e8f0;border-top:0;border-radius:0 0 14px 14px;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#172033}
.mhub-brand{font-size:16px;font-weight:800;color:#14306e!important;text-decoration:none;white-space:nowrap}
.mhub-tabs{display:flex;gap:4px;background:#e7edf8;border-radius:12px;padding:4px;flex:1 1 auto;min-width:0;overflow-x:auto;scrollbar-width:none}
.mhub-tabs a{flex:1 1 auto;text-align:center;white-space:nowrap;text-decoration:none;color:#334155!important;font-size:14px;font-weight:700;padding:8px 12px;border-radius:9px}
.mhub-tabs a[aria-current="page"]{background:#fff;color:#14306e!important;box-shadow:0 1px 3px rgba(20,48,110,.14)}
.mhub .switch{margin-left:auto}.mhub-me{font-size:12px;color:#5b6577;white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis}
.mhub-gate{max-width:560px;margin:48px auto;padding:28px 24px;background:#fff;border:1px solid #e3e8f0;border-radius:16px;text-align:center;color:#172033;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif}
.mhub-gate h2{margin:0 0 8px;font-size:20px;color:#14306e}.mhub-gate p{margin:0 0 18px;color:#5b6577;line-height:1.6;font-size:14px}
.mhub-gate a{display:inline-block;background:#1f3c88;color:#fff!important;text-decoration:none;border-radius:10px;padding:11px 18px;font-weight:700}
@media(max-width:640px){.mhub{padding:8px 10px;gap:6px;border-radius:0 0 12px 12px}.mhub-brand{font-size:14px}.mhub-tabs{order:3;flex-basis:100%}.mhub-tabs a{font-size:13px;padding:8px 6px}.mhub-me{display:none}}`;

export function mailHubBar(active) {
  const tabs = MAIL_HUB_LINKS.map((l) => `<a href="${l.href}" target="_top" data-mhub="${l.key}"${l.key === active ? ' aria-current="page"' : ''}>${l.label}</a>`).join('');
  return `<nav class="mhub" aria-label="에코디 업무함" data-mhub-active="${active}"><a class="mhub-brand" href="/mail/" target="_top">EKODI 업무함</a><div class="mhub-tabs">${tabs}</div><span class="mhub-me" id="mhubMe"></span></nav>`;
}

/** 페이지 안 스크립트에서 쓰는 공통 함수(문자열로 삽입). 백슬래시를 쓰지 않는다(템플릿 문자열 안전). */
export const MAIL_HUB_CLIENT_JS = `function mhubSyncActive(){const bar=document.querySelector?.('.mhub');if(!bar||bar.dataset.mhubActive==='inbox'||bar.dataset.mhubActive==='contacts')return;const key=location.hash==='#setup'||location.hash==='#help'?'alerts':'admin';bar.querySelectorAll('[data-mhub]').forEach(a=>{if(a.dataset.mhub===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})}
if(typeof addEventListener==='function')addEventListener('hashchange',mhubSyncActive);try{mhubSyncActive()}catch{}
function mhubGate(kind,href){const box=document.createElement('section');box.className='mhub-gate';box.setAttribute('role','alert');const h=document.createElement('h2');h.textContent='최고관리자 전용 페이지입니다';const p=document.createElement('p');p.textContent=kind==='denied'?'지금 로그인한 계정에는 이용 권한이 없습니다. 최고관리자 계정으로 바꿔 로그인해 주세요.':'에코디 메일함·주소록·휴대폰 알림은 최고관리자에게만 제공됩니다. 최고관리자 계정으로 로그인해 주세요.';const a=document.createElement('a');a.href=href;a.textContent=kind==='denied'?'계정 바꾸기':'로그인';box.append(h,p,a);const bar=document.querySelector('.mhub');document.querySelectorAll('[data-mhub-content]').forEach(el=>{el.hidden=true;el.style.display='none'});if(!document.querySelector('.mhub-gate'))(bar?bar.after(box):document.body.prepend(box))}
async function mhubCheck(token){try{const r=await fetch('/api/mail/control/hub-access',{headers:{authorization:'Bearer '+token},cache:'no-store'});const d=await r.json().catch(()=>({}));if(r.ok){const me=document.getElementById('mhubMe');if(me)me.textContent=d.email||'';return d.allowed!==false}return r.status!==403}catch{return true}}
function mhubLoginUrl(site,switchAccount){const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site',site);if(switchAccount)u.searchParams.set('select_account','1');u.searchParams.set('return_to',location.href);return u.toString()}`;
