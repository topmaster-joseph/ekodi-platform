// SITE-MYPAGE-EVERY-SITE-001 (2026-12-25 소유자 지시): 모든 사이트에서 로그인하면 머리글의 이름이 그 사이트 마이페이지로 간다.
// 공통 머리글 로그인 표시(/shell/unified-user-auth.js)를 쓰지 않는 자체 머리글 사이트(허브·인쇄·펀딩·오피스 등)를 위한 보완이다:
//  - 머리글에 통합 계정 화면(/my/)으로 가는 이름 링크가 있으면 그 사이트 마이페이지로 바꾸고,
//  - 마이페이지로 가는 링크가 없으면 이름 링크 하나를 더한다.
// 로그인하지 않았으면 아무것도 하지 않는다. 화면 표시용이며 권한이 아니다(마이페이지·API가 서버에서 다시 확인한다).
(()=>{
'use strict';
if(window.__EKODI_SITE_MYPAGE_ENTRY)return;
window.__EKODI_SITE_MYPAGE_ENTRY=true;
if(location.origin!=='https://ekodi.kr')return;
const TOKEN_KEY=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
const OWN_MY={ekodichurch:'/ekodichurch/my/',church:'/ekodichurch/my/',ekodimission:'/ekodimission/my/',mission:'/ekodimission/my/',cgma:'/cgma/my/',invest:'/invest/my/',singles:'/singles/my/',gongbang:'/gongbang/my/',mokdaehumun:'/mokdaehumun/my'};
const NO_MYPAGE=new Set(['my','space','cheonggye','cgconnect','stores','org','media','marketing','meet','pay','ekodibooks','shop']);
const RESERVED=new Set(['auth','admin','api','shell','workspace-api','privacy','terms','checkin']);
const parts=location.pathname.split('/').filter(Boolean).map(p=>p.toLowerCase());
const first=parts[0]||'';
if(!/^[a-z0-9][a-z0-9-]{0,60}$/.test(first)||NO_MYPAGE.has(first)||RESERVED.has(first)||parts.includes('admin')||new URLSearchParams(location.search).has('embed'))return;
const target=OWN_MY[first]||(['stats','trend','history','hub','trade','promotion'].includes(first)?'/'+first+'?view=my':'/'+first+'/?view=my');
function session(){
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null');const s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&s?.user?.id&&Number(s.expires_at||0)*1000>Date.now()+15000)return s;
    }
  }catch{}
  return null;
}
const isEn=()=>/^en(?:-|$)/i.test(document.documentElement.getAttribute('lang')||'');
function nameOf(s){const m=s.user.user_metadata||{};return String(m.display_name||m.full_name||m.name||m.nickname||String(s.user.email||'').split('@')[0]||'').trim().slice(0,20);}
const shown=n=>n.getClientRects().length>0;
const goesToMy=url=>url.origin===location.origin&&(url.pathname+url.search===target||/^\/[a-z0-9-]+\/(?:my|mypage)\/?$/.test(url.pathname)||url.searchParams.get('view')==='my');
function apply(){
  const old=document.querySelector('[data-ekodi-mypage-entry]');
  const s=session();if(!s){old?.remove();return;}
  // 화면 전체의 머리글만 본다(본문 글·카드 안의 header 는 제외).
  const headers=[...document.querySelectorAll('header')].filter(h=>!h.closest('article,section,dialog,[data-ekodi-site-mypage]')&&shown(h));
  if(!headers.length)return;
  let has=false;
  for(const a of headers.flatMap(h=>[...h.querySelectorAll('a[href]')])){
    if(a===old||(a.getAttribute('href')||'').startsWith('#'))continue;
    let url;try{url=new URL(a.href,location.href);}catch{continue;}
    if(url.origin===location.origin&&/^\/my\/?$/.test(url.pathname)&&!url.search&&!url.hash&&!/EKODI|에코디/i.test(a.textContent)){a.href=target;url=new URL(target,location.origin);}
    if(goesToMy(url)&&shown(a))has=true;
  }
  if(has||headers.some(h=>h.querySelector('[data-ekodi-auth-action="my"]'))){old?.remove();return;}
  if(old&&shown(old))return;
  old?.remove();
  const header=headers[0];
  const spots=[...header.querySelectorAll('[data-ekodi-header-actions],.header-actions,.nav-actions,.top-actions,nav')].filter(shown);
  // 단추 묶음(화면 전환 탭)에는 넣지 않는다 — 링크가 있는 메뉴나 머리글 끝에 둔다.
  const spot=spots.find(n=>n.tagName!=='NAV')||spots.find(n=>n.querySelector('a[href]'))||(header.children.length===1&&header.firstElementChild.children.length>1?header.firstElementChild:header);
  const a=document.createElement('a');
  a.href=target;a.dataset.ekodiMypageEntry='v1';a.textContent=nameOf(s)||(isEn()?'My page':'마이페이지');
  a.title=isEn()?'My page':'마이페이지';a.setAttribute('aria-label',a.textContent+' · '+a.title);
  for(const [k,v] of [['display','inline-flex'],['align-items','center'],['min-height','40px'],['white-space','nowrap'],['font-weight','700'],['color','inherit'],['text-decoration','none']])a.style.setProperty(k,v);
  spot.append(a);
  // 로그인했는데 사이트 자체의 「로그인」 링크가 남아 있으면 이름과 겹쳐 보이지 않게 숨긴다(로그아웃하면 새로 읽으며 다시 보인다).
  for(const n of headers.flatMap(h=>[...h.querySelectorAll('a[href]')]))if(n!==a&&/^(?:로그인|log ?in|sign ?in)$/i.test(n.textContent.trim())&&/\/auth\/?$/.test(new URL(n.href,location.href).pathname))n.style.setProperty('display','none','important');
}
// 사이트가 자기 계정 표시를 그릴 시간을 준 뒤 확인하고, 늦게 그리는 사이트를 위해 한 번 더 맞춘다.
const plan=()=>{for(const ms of [1500,4000,9000])setTimeout(apply,ms);};
if(document.readyState==='complete')plan();else window.addEventListener('load',plan,{once:true});
window.addEventListener('ekodi:auth-state',()=>setTimeout(apply,300));
window.addEventListener('storage',e=>{if(TOKEN_KEY.test(e.key||''))apply();});
})();
