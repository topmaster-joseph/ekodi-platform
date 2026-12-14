(()=>{
'use strict';
// SITE-ADMIN-HUB-001 (2026-12-13 소유자 지시): 헤더 「사이트관리」 → 그 사이트 마이페이지의 「관리」 탭.
// 사이트 머리글·바닥글은 마이페이지 그대로 두고, 그 사이트 전용 관리 메뉴만 탭으로 보여 준다.
// SITE-MY-DEDICATED-ONLY-001 (2026-12-14): 공통메뉴는 「공통메뉴 · 관리자 화면」 링크 하나(commonHref)로만 연다.
// 메뉴 목록은 서버(site-chrome/access)가 로그인 계정의 권한으로 계산하고, 각 관리 화면은 같은 출처
// 프레임(?embed=my)에서 본문만 열린다. 화면 표시용일 뿐이며 권한은 목적지 화면·API가 다시 확인한다.
if(window.__EKODI_SITE_ADMIN_HUB_BOOTED)return;
window.__EKODI_SITE_ADMIN_HUB_BOOTED=true;
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const SITE_ACCESS='/workspace-api/v1/site-chrome/access';
const PLATFORM_ADMIN_ENTRY='/auth/?site=admin&direct=1&return_to='+encodeURIComponent('https://ekodi.kr/admin/');
const SUBJECTS=new Set(['ekodi-church','ekodimission']);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function session(){
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null');const s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&Number(s.expires_at||0)*1000>Date.now()+15000)return s;
    }
  }catch{}
  return null;
}
const safeHref=href=>typeof href==='string'&&href.startsWith('/')&&!href.startsWith('//');
function announce(subject,count,data){try{window.dispatchEvent(new CustomEvent('ekodi:site-admin-hub',{detail:{subject,count,platformAdmin:data?.platformAdmin===true}}));}catch{}}

function mount(host,data){
  const subject=host.dataset.ekodiSiteAdminHub;
  const hub=data?.adminHub;
  const groups=(Array.isArray(hub?.groups)?hub.groups:[]).map(g=>({...g,items:(g.items||[]).filter(i=>safeHref(i.href))})).filter(g=>g.items.length);
  host.replaceChildren();host.classList.add('ekodi-admin-hub');
  const commonHref=safeHref(hub?.commonHref)?hub.commonHref:'';
  if(!groups.length&&!commonHref&&data?.platformAdmin!==true){host.hidden=true;announce(subject,0,data);return;}
  host.hidden=false;
  const top=el('div','ekodi-admin-hub__top');
  top.append(el('strong','ekodi-admin-hub__title',(hub?.label?hub.label+' ':'')+'사이트관리'));
  if(commonHref){const c=el('a','ekodi-admin-hub__platform','공통메뉴 · 관리자 화면 ↗');c.href=commonHref;c.dataset.hubCommon='';top.append(c);}
  if(data?.platformAdmin===true){const a=el('a','ekodi-admin-hub__platform','최고관리자 전용 · 전체관리 ↗');a.href=PLATFORM_ADMIN_ENTRY;top.append(a);}
  const groupBar=el('div','ekodi-admin-hub__groups');groupBar.setAttribute('role','tablist');groupBar.setAttribute('aria-label','사이트관리 메뉴');
  const itemBar=el('div','ekodi-admin-hub__items');itemBar.setAttribute('role','tablist');itemBar.setAttribute('aria-label','세부 메뉴');
  const frame=el('iframe','ekodi-admin-hub__frame');frame.title='사이트관리 화면';frame.setAttribute('loading','lazy');
  const note=el('p','ekodi-admin-hub__note','메뉴를 고르면 아래에서 바로 열립니다. 권한은 각 화면이 다시 확인합니다.');
  host.append(top,groupBar,itemBar,frame,note);
  if(!groups.length){groupBar.hidden=itemBar.hidden=frame.hidden=true;note.textContent=commonHref?'이 사이트의 전용 관리 메뉴가 없습니다. 공통메뉴는 위 관리자 화면에서 엽니다.':'이 사이트에서 맡은 관리 메뉴가 없습니다.';announce(subject,commonHref?1:0,data);return;}
  const all=groups.flatMap(g=>g.items.map(i=>({...i,group:g.id})));
  let resizeObserver=null;
  // Fit to content without a feedback loop: a framed page whose height follows the frame (100vh/min-height)
  // reports scrollHeight == frame height, so "+8" grew the frame forever (blank area up to 6000px).
  function fit(reset){
    try{const doc=frame.contentDocument;if(!doc)return;
      if(reset)frame.style.height='520px';
      const h=Math.max(doc.documentElement.scrollHeight,doc.body?.scrollHeight||0),cur=frame.getBoundingClientRect().height;
      if(!reset&&Math.abs(h-cur)<=16)return;
      frame.style.height=Math.max(520,Math.min(h,6000))+'px';}catch{}
  }
  frame.addEventListener('load',()=>{
    fit(true);
    try{resizeObserver?.disconnect();resizeObserver=new ResizeObserver(fit);resizeObserver.observe(frame.contentDocument.documentElement);}catch{}
    // 프레임 안에서 다른 관리 화면으로 이동하면 위 메뉴도 따라 맞춘다.
    try{const path=frame.contentWindow.location.pathname;const hit=all.find(i=>new URL(i.href,location.origin).pathname===path);if(hit)highlight(hit,false);}catch{}
  });
  function highlight(item,load){
    for(const b of groupBar.children)b.setAttribute('aria-selected',String(b.dataset.hubGroup===item.group));
    const g=groups.find(x=>x.id===item.group);
    itemBar.replaceChildren();itemBar.hidden=!g||g.items.length<2;
    for(const i of g?.items||[]){const b=el('button','ekodi-admin-hub__item',i.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubItem=i.key;b.setAttribute('aria-selected',String(i.key===item.key));b.onclick=()=>open(i);itemBar.append(b);}
    try{const next=new URL(location.href);next.searchParams.set('tab','admin');next.searchParams.set('admin',item.key);history.replaceState(history.state,'',next.pathname+next.search+next.hash);}catch{}
    if(load){const target=new URL(item.href,location.origin);if(frame.getAttribute('src')!==target.pathname+target.search)frame.setAttribute('src',target.pathname+target.search);}
  }
  function open(item){
    // 같은 마이페이지의 다른 탭(예: 예배준비실)이나 별도 화면으로 가는 메뉴는 현재 창에서 연다.
    if(item.top){location.assign(item.href);return;}
    highlight(item,true);
  }
  for(const g of groups){
    const b=el('button','ekodi-admin-hub__group',g.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubGroup=g.id;b.setAttribute('aria-selected','false');
    b.onclick=()=>open(g.items.find(i=>!i.top)||g.items[0]);
    groupBar.append(b);
  }
  const wanted=new URLSearchParams(location.search).get('admin');
  const first=all.find(i=>i.key===wanted&&!i.top)||all.find(i=>!i.top)||all[0];
  if(first&&!first.top)highlight(first,!host.closest('[hidden]'));
  // 관리 탭이 처음 보일 때 화면을 연다(숨은 동안 불필요하게 불러오지 않는다).
  const panel=host.closest('[role="tabpanel"]')||host.parentElement;
  if(panel&&window.MutationObserver){const mo=new MutationObserver(()=>{if(!panel.hidden&&!frame.getAttribute('src')&&first&&!first.top)highlight(first,true);});mo.observe(panel,{attributes:true,attributeFilter:['hidden']});}
  announce(subject,all.length,data);
}

let lastKey='';
async function run(){
  const host=document.querySelector('[data-ekodi-site-admin-hub]');if(!host)return;
  const subject=host.dataset.ekodiSiteAdminHub;if(!SUBJECTS.has(subject))return;
  const s=session();const key=(s?.user?.id||'-')+':'+subject;if(key===lastKey)return;lastKey=key;
  if(!s){host.replaceChildren();host.hidden=true;announce(subject,0,null);return;}
  try{
    const r=await fetch(SITE_ACCESS+'?subject_key='+encodeURIComponent(subject),{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit'});
    mount(host,r.ok?await r.json():null);
  }catch{lastKey='';host.hidden=true;announce(subject,0,null);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
window.addEventListener('storage',e=>{if(!e.key||TOKEN_KEY.test(e.key))run();});
window.addEventListener('ekodi:auth-state',()=>{lastKey='';run();});
})();
