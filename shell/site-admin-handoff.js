(()=>{
'use strict';
// SITE-ADMIN-SAME-DESIGN-001 (2026-12-26 소유자 지시): 사이트관리는 최고관리자가 열어도 그 사이트 「사이트관리」와 같은 디자인으로.
// 예전 독립 관리자 주소(/{사이트}/admin/{메뉴})를 창에서 바로 열면, 같은 메뉴가 있는 그 사이트 마이페이지 「사이트관리」로 이어 준다.
//  - 갈 곳은 서버(site-chrome/access)가 이 계정 권한으로 계산한 메뉴에 같은 화면이 있을 때만 정한다. 없으면 이 화면에 그대로 둔다.
//  - 프레임 안, 로그인 전, 로그인·채널 인증에서 돌아오는 중(주소에 다른 값이 있을 때)에는 아무것도 하지 않는다.
//  - 화면 이동만 한다. 권한은 목적지 화면·API가 다시 확인한다.
if(window.__EKODI_SITE_ADMIN_HANDOFF)return;
window.__EKODI_SITE_ADMIN_HANDOFF=true;
const clean=p=>String(p||'').replace(/\/+$/,'');
function pick(data,here){
  const hub=data?.adminHub,entry=String(data?.adminUrl||'');
  if(data?.canManage!==true||!Array.isArray(hub?.groups)||!/^\/(?!\/)/.test(entry)||!/[?&]tab=site(?:&|$)/.test(entry))return'';
  const at=new URL(here),path=clean(at.pathname),params=[...at.searchParams];
  const items=hub.groups.flatMap(g=>Array.isArray(g?.items)?g.items:[]).filter(i=>typeof i?.href==='string'&&/^\/(?!\/)/.test(i.href)&&i.key);
  const url=i=>new URL(i.href,at.origin);
  const hit=items.find(i=>{const u=url(i);return clean(u.pathname)===path&&params.every(([k,v])=>u.searchParams.get(k)===v);});
  if(hit)return entry+'&admin='+encodeURIComponent(hit.key);
  if(params.length)return'';
  const section=/\/admin\/([a-z0-9-]+)$/i.exec(path)?.[1]?.toLowerCase()||'';
  const root=section?path.slice(0,-section.length-1):path;
  if(!items.some(i=>clean(url(i).pathname).startsWith(root+'/')))return'';
  const alias=section&&hub.aliases&&Object.hasOwn(hub.aliases,section)?hub.aliases[section]:'';
  if(alias)return entry+'&admin='+encodeURIComponent(alias);
  return !section||section==='overview'?entry:'';
}
if(window.__EKODI_SITE_ADMIN_HANDOFF_TEST){window.__EKODI_SITE_ADMIN_HANDOFF_TEST.pick=pick;return;}
try{if(window.top!==window.self||window.opener||window.name==='ekodi_channel_oauth_popup')return;}catch{return;}
const slug=location.pathname.split('/').filter(Boolean)[0]?.toLowerCase()||'';
if(!/^[a-z0-9][a-z0-9-]{0,60}$/.test(slug)||new URLSearchParams(location.search).has('embed'))return;
const TOKEN_KEY=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
function token(){
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null'),s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&Number(s.expires_at||0)*1000>Date.now()+15000)return s.access_token;
    }
  }catch{}
  return'';
}
const root=document.documentElement;let shown=0;
const reveal=()=>{clearTimeout(shown);root.style.removeProperty('visibility');};
async function go(bearer){
  // 예전 디자인이 잠깐 보였다 바뀌지 않게 확인하는 동안만 가린다(늦으면 그대로 보인다).
  root.style.setProperty('visibility','hidden');shown=setTimeout(reveal,3000);
  let touched=false;for(const type of ['pointerdown','keydown','input'])addEventListener(type,()=>{touched=true;},{once:true,capture:true});
  try{
    const r=await fetch('/workspace-api/v1/site-chrome/access?subject_key='+encodeURIComponent(slug)+'&view=my',{headers:{authorization:'Bearer '+bearer,accept:'application/json'},cache:'no-store',credentials:'omit'});
    const target=r.ok?pick(await r.json(),location.href):'';
    // 답이 늦어 화면이 먼저 보였더라도 옮긴다. 다만 이미 누르거나 입력하기 시작했으면 그대로 둔다.
    if(target&&!touched){location.replace(target);return;}
  }catch{}
  reveal();
}
// 로그인에서 막 돌아온 경우(#ekodi_token)에는 화면이 로그인을 저장할 때까지 잠깐 기다린다.
const returning=/ekodi_token=/.test(location.hash);let tries=0;
(function wait(){const t=/ekodi_token=/.test(location.hash)?'':token();if(t)void go(t);else if(returning&&++tries<=24)setTimeout(wait,250);})();
})();
