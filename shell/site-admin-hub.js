(()=>{
'use strict';
// SITE-ADMIN-HUB-001 (2026-12-13 소유자 지시): 헤더 「사이트관리」 → 그 사이트 마이페이지의 「관리」 탭.
// 사이트 머리글·바닥글은 마이페이지 그대로 두고, 그 사이트 전용 관리 메뉴만 탭으로 보여 준다.
// SITE-MY-DEDICATED-ONLY-001 (2026-12-14): 공통메뉴는 「공통메뉴 · 관리자 화면」 링크 하나(commonHref)로만 연다.
// 메뉴 목록은 서버(site-chrome/access)가 로그인 계정의 권한으로 계산하고, 각 관리 화면은 같은 출처
// 프레임(?embed=my)에서 본문만 열린다. 화면 표시용일 뿐이며 권한은 목적지 화면·API가 다시 확인한다.
if(window.__EKODI_SITE_ADMIN_HUB_BOOTED)return;
window.__EKODI_SITE_ADMIN_HUB_BOOTED=true;
// SITE-MYPAGE-TABS-001 (2026-12-19): 공유 입구를 거치지 않는 자체 마이페이지(교회·상인회 등)도 이 공통 스크립트를 불러오므로,
// 마이페이지 주소(/{사이트}/my, /{사이트}/mypage, ?view=my)에서는 공통 마이페이지 탭을 한 번 붙인다(바닥글 /shell/user-ui-footer.js 와 같은 규칙).
(()=>{try{
  if(location.origin!=='https://ekodi.kr'||document.querySelector('script[src^="/shell/site-mypage.js"],script[src^="https://ekodi.kr/shell/site-mypage.js"]'))return;
  const parts=location.pathname.split('/').filter(Boolean).map(p=>p.toLowerCase());
  const reserved=['my','auth','admin','api','shell','workspace-api','privacy','terms','checkin'];
  if(!parts.length||reserved.includes(parts[0])||parts.includes('admin'))return;
  const mine=(parts.length===2&&(parts[1]==='my'||parts[1]==='mypage'))||new URLSearchParams(location.search).get('view')==='my';
  if(!mine)return;
  const sc=document.createElement('script');sc.src='/shell/site-mypage.js';sc.defer=true;sc.dataset.ekodiSiteMypageScript='admin-hub';(document.body||document.documentElement).append(sc);
}catch{}})();
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const SITE_ACCESS='/workspace-api/v1/site-chrome/access';
const PLATFORM_ADMIN_ENTRY='/auth/?site=admin&direct=1&return_to='+encodeURIComponent('https://ekodi.kr/admin/');
// SITE-MYPAGE-TABS-001 (2026-12-19): 모든 사이트 마이페이지의 「사이트관리」 탭이 이 모듈을 쓴다(교회·선교회 한정 해제).
// 메뉴는 서버가 view=my 요청에 그 사이트·그 계정 권한으로 계산해 준다(등록 메뉴가 없으면 그 사이트 관리자 화면 하나).
const SUBJECT_RE=/^[a-z0-9][a-z0-9-]{0,60}$/;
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
  // SITE-ADMIN-HUB-FLAT-002 (2026-12-20 소유자 지시): 「{사이트} 사이트관리」 제목과 「공통메뉴 · 관리자 화면」 링크는 두지 않는다.
  // 탭 이름(사이트관리)과 겹치므로, 버튼 줄이 바로 보이게 한다. 공통메뉴는 플랫폼관리·{사이트}/admin 에서 연다.
  const top=el('div','ekodi-admin-hub__top');
  // 마이페이지 구분 탭 안에서는 「전체관리」가 옆 탭으로 따로 있으므로 링크를 겹쳐 두지 않는다.
  if(data?.platformAdmin===true&&!host.closest('[data-ekodi-site-mypage]')){const a=el('a','ekodi-admin-hub__platform','최고관리자 전용 · 전체관리 ↗');a.href=PLATFORM_ADMIN_ENTRY;top.append(a);}
  if(!top.childElementCount)top.hidden=true;
  const groupBar=el('div','ekodi-admin-hub__groups');groupBar.setAttribute('role','tablist');groupBar.setAttribute('aria-label','사이트관리 메뉴');
  const itemBar=el('div','ekodi-admin-hub__items');itemBar.setAttribute('role','tablist');itemBar.setAttribute('aria-label','세부 메뉴');
  const frame=el('iframe','ekodi-admin-hub__frame');frame.title='사이트관리 화면';frame.setAttribute('loading','lazy');
  const note=el('p','ekodi-admin-hub__note','메뉴를 고르면 아래에서 바로 열립니다. 권한은 각 화면이 다시 확인합니다.');
  host.append(top,groupBar,itemBar,frame,note);
  if(!groups.length){groupBar.hidden=itemBar.hidden=frame.hidden=true;note.textContent=commonHref?'이 사이트의 전용 관리 메뉴가 없습니다. 공통메뉴는 플랫폼관리 또는 사이트 관리자 화면에서 엽니다.':'이 사이트에서 맡은 관리 메뉴가 없습니다.';announce(subject,commonHref?1:0,data);return;}
  // SITE-ADMIN-HUB-CATEGORY-001 (2026-12-23 소유자 지시, FLAT-001·002 대체): 사이트관리 아래에는 분류명만 보이고,
  // 분류명을 누르면 그 분류의 세부 메뉴 탭이 바로 아래 줄에 열리며, 세부 탭을 누르면 그 아래에 내용이 보인다.
  // 세부 메뉴가 하나뿐인 분류는 누르면 바로 내용을 연다(같은 이름의 세부 탭 줄을 두지 않는다).
  const all=groups.flatMap(g=>g.items.map(i=>({...i,group:g.id,id:g.id+':'+i.key,label:i.label||g.label})));
  // 메뉴가 하나뿐이면(예: 그 사이트 관리자 화면 하나) 탭 이름과 겹치는 버튼 줄을 숨기고 바로 아래 화면만 보인다.
  if(all.length===1&&all[0].key==='home')groupBar.hidden=true;
  let openGroup='';
  function drawItems(groupId){
    openGroup=groupId;
    for(const b of groupBar.children)b.setAttribute('aria-selected',String(b.dataset.hubGroup===groupId));
    const list=all.filter(i=>i.group===groupId);
    itemBar.replaceChildren();
    if(list.length<2||groupBar.hidden){itemBar.hidden=true;return;}
    const g=groups.find(x=>x.id===groupId);itemBar.setAttribute('aria-label',(g?.label||'')+' 세부 메뉴');
    for(const i of list){
      const b=el('button','ekodi-admin-hub__item',i.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubItem=i.id;
      b.setAttribute('aria-selected',String(frame.dataset.hubItem===i.id));b.onclick=()=>open(i);itemBar.append(b);
    }
    itemBar.hidden=false;
  }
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
  // SITE-ADMIN-HUB-INVIEW-001 (2026-12-20 소유자 지시): 세부 메뉴를 누르면 스크롤하지 않아도 메뉴 바로 아래에 화면이 보이게 한다.
  // 앞 화면이 길어 아래로 내려가 있었으면 메뉴 줄을 고정 머리글 바로 밑으로 부드럽게 올리고, 새 화면이 다 열린 뒤 한 번 더 맞춘다.
  let picked=false;
  function headerOffset(){
    let bottom=0;
    for(const h of document.querySelectorAll('[data-ekodi-fixed-header], body > header, header.site-header, .ekodi-shell-header')){
      try{const cs=getComputedStyle(h);if(cs.position!=='fixed'&&cs.position!=='sticky')continue;const r=h.getBoundingClientRect();if(r.height>0&&r.top<=4)bottom=Math.max(bottom,r.bottom);}catch{}
    }
    return bottom;
  }
  function keepInView(){
    try{
      if(host.closest('[hidden]'))return;
      const bar=groupBar.hidden?frame:groupBar;const off=headerOffset()+8;
      const barTop=bar.getBoundingClientRect().top,frameTop=frame.getBoundingClientRect().top;
      if(barTop>=off-1&&frameTop<=window.innerHeight-160)return;
      const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({top:Math.max(0,window.scrollY+barTop-off),behavior:reduce?'auto':'smooth'});
    }catch{}
  }
  // SITE-ADMIN-HUB-FLAT-002: 프레임 안에는 다시 나오는 메뉴 줄(업무·운영 지표 보기 탭)과 사이트 머리글을 두지 않는다 —
  // 버튼을 누르면 실제 내용이 바로 보인다. 프레임 안 관리 화면 링크도 같은 프레임 모양(?embed=my)을 유지한다.
  function flattenFrame(){
    try{
      const doc=frame.contentDocument;if(!doc||!doc.body)return;
      // 프레임 문서의 CSP를 지키도록 새 스타일 태그 대신 요소의 style 속성(CSSOM)으로 숨긴다.
      for(const n of doc.querySelectorAll('[data-ekodi-admin-view-tabs],.admin-view-tabs,header[data-ekodi-user-header-root],.ekodi-user-ui-fallback-header'))n.style.setProperty('display','none','important');
      // 보기 탭을 숨겨도 「업무」 내용이 보이도록 지표 칸만 숨기고 업무 칸을 연다.
      const work=doc.getElementById('mainPanel'),metrics=doc.getElementById('summaryCards');
      if(work&&metrics&&doc.querySelector('[data-ekodi-admin-view-tabs]')){work.hidden=false;}
      for(const a of doc.querySelectorAll('a[href]')){
        try{const u=new URL(a.getAttribute('href'),frame.contentWindow.location.href);
          if(u.origin!==location.origin||!/^\/[a-z0-9][a-z0-9-]{0,60}\/admin\/[a-z0-9-]+\/?$/i.test(u.pathname)||u.searchParams.get('embed'))continue;
          u.searchParams.set('embed','my');a.setAttribute('href',u.pathname+u.search+u.hash);}catch{}
      }
    }catch{}
  }
  frame.addEventListener('load',()=>{
    fit(true);
    flattenFrame();
    try{const mo=new MutationObserver(()=>flattenFrame());const b=frame.contentDocument?.body;if(b)mo.observe(b,{childList:true,subtree:true});}catch{}
    try{resizeObserver?.disconnect();resizeObserver=new ResizeObserver(()=>fit(false));const d=frame.contentDocument;resizeObserver.observe(d.documentElement);if(d.body)resizeObserver.observe(d.body);}catch{}
    // 프레임 화면의 표·목록이 늦게 채워져도 안쪽 스크롤 막대가 생기지 않도록 몇 번 더 높이를 맞춘다.
    for(const ms of [250,800,2000])setTimeout(()=>fit(false),ms);
    if(picked){picked=false;requestAnimationFrame(keepInView);}
    // 프레임 안에서 다른 관리 화면으로 이동하면 위 메뉴도 따라 맞춘다.
    try{const path=frame.contentWindow.location.pathname;const current=new URL(frame.contentWindow.location.href);const hit=all.find(i=>{const u=new URL(i.href,location.origin);return u.pathname===path&&u.searchParams.get('activity')===current.searchParams.get('activity');});if(hit)highlight(hit,false);}catch{}
  });
  itemBar.hidden=true;
  function highlight(item,load){
    frame.dataset.hubItem=item.id;
    if(openGroup!==item.group)drawItems(item.group);
    for(const b of groupBar.children)b.setAttribute('aria-selected',String(b.dataset.hubGroup===item.group));
    for(const b of itemBar.children)b.setAttribute('aria-selected',String(b.dataset.hubItem===item.id));
    // 숨은 채로 준비만 할 때는 주소를 바꾸지 않는다(마이페이지를 열었는데 주소가 tab=site 로 바뀌어 새로고침하면 사이트관리가 열리던 문제).
    if(!host.closest('[hidden]'))try{const next=new URL(location.href);next.searchParams.set('tab',host.closest('[data-ekodi-site-mypage]')?'site':'admin');next.searchParams.set('admin',item.key);history.replaceState(history.state,'',next.pathname+next.search+next.hash);}catch{}
    if(load){const target=new URL(item.href,location.origin);if(frame.getAttribute('src')!==target.pathname+target.search)frame.setAttribute('src',target.pathname+target.search);}
  }
  function open(item){
    // 같은 마이페이지의 다른 탭(예: 예배준비실)이나 별도 화면으로 가는 메뉴는 현재 창에서 연다.
    if(item.top){location.assign(item.href);return;}
    picked=true;highlight(item,true);keepInView();
  }
  for(const g of groups){
    const list=all.filter(i=>i.group===g.id);if(!list.length)continue;
    const b=el('button','ekodi-admin-hub__group',g.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubGroup=g.id;b.setAttribute('aria-selected','false');
    // 분류를 누르면 세부 탭 줄을 연다. 세부 메뉴가 하나뿐이면 바로 그 내용을 연다.
    b.onclick=()=>{if(list.length===1)open(list[0]);else drawItems(g.id);};
    groupBar.append(b);
  }
  let wanted=new URLSearchParams(location.search).get('admin');
  // 교회 돌봄·후속은 교인명부로 합쳐졌다(예전 주소 ?admin=care).
  if(wanted==='care'&&!all.some(i=>i.key==='care'))wanted='roster';
  const first=all.find(i=>i.key===wanted&&!i.top)||all.find(i=>!i.top)||all[0];
  if(first&&!first.top)highlight(first,!host.closest('[hidden]'));
  // 관리 탭이 처음 보일 때 화면을 연다(숨은 동안 불필요하게 불러오지 않는다).
  const panel=host.closest('[role="tabpanel"]')||host.parentElement;
  if(panel&&window.MutationObserver){const mo=new MutationObserver(()=>{if(!panel.hidden&&!frame.getAttribute('src')&&first&&!first.top)highlight(first,true);});mo.observe(panel,{attributes:true,attributeFilter:['hidden']});}
  // 마이페이지 「사이트관리」 탭을 누르면 그 순간 바로 아래에 첫 화면을 연다(탭으로 옮겨진 뒤에도).
  host.__ekodiHubOpenFirst=()=>{if(!frame.getAttribute('src')&&first&&!first.top)highlight(first,true);};
  // SITE-MYPAGE-PERSONAL-001: 마이페이지 첫 화면의 「참여관리 열기」처럼 특정 메뉴를 바로 연다.
  // 자체 묶음 탭을 쓰는 사이트(에코디교회)가 세부 메뉴를 한 줄로 다시 그릴 수 있게 목록을 넘겨준다(이름·키만, 권한 아님).
  host.__ekodiHubItems=all.map(i=>({id:i.id,key:i.key,label:i.label,group:i.group}));
  host.__ekodiHubOpenKey=key=>{const hit=all.find(i=>i.key===key);if(hit)open(hit);};
  announce(subject,all.length,data);
}

let lastKey='';
async function run(){
  const host=document.querySelector('[data-ekodi-site-admin-hub]');if(!host)return;
  const subject=host.dataset.ekodiSiteAdminHub;if(!SUBJECT_RE.test(subject||''))return;
  const s=session();const key=(s?.user?.id||'-')+':'+subject;if(key===lastKey)return;lastKey=key;
  if(!s){host.replaceChildren();host.hidden=true;announce(subject,0,null);return;}
  try{
    const r=await fetch(SITE_ACCESS+'?subject_key='+encodeURIComponent(subject)+'&view=my',{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit'});
    mount(host,r.ok?await r.json():null);
  }catch{lastKey='';host.hidden=true;announce(subject,0,null);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
window.addEventListener('storage',e=>{if(!e.key||TOKEN_KEY.test(e.key))run();});
window.addEventListener('ekodi:auth-state',()=>{lastKey='';run();});
window.addEventListener('ekodi:site-mypage-tab',e=>{if(e?.detail?.tab!=='site')return;const host=document.querySelector('[data-ekodi-site-admin-hub]');try{host?.__ekodiHubOpenFirst?.();}catch{}});
})();
