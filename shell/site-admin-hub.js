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

// options(최고관리자 화면 전용): subject, syncUrl:false(이 화면 주소를 바꾸지 않음), wanted(처음 열 메뉴 키), onSelect(메뉴를 열 때 알림).
function mount(host,data,options={}){
  const subject=options.subject||host.dataset.ekodiSiteAdminHub;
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
  if(data?.platformAdmin===true&&!options.subject&&!host.closest('[data-ekodi-site-mypage]')){const a=el('a','ekodi-admin-hub__platform','최고관리자 전용 · 전체관리 ↗');a.href=PLATFORM_ADMIN_ENTRY;top.append(a);}
  if(!top.childElementCount)top.hidden=true;
  const groupBar=el('div','ekodi-admin-hub__groups');groupBar.setAttribute('role','tablist');groupBar.setAttribute('aria-label','사이트관리 메뉴');
  const itemBar=el('div','ekodi-admin-hub__items');itemBar.setAttribute('role','tablist');itemBar.setAttribute('aria-label','세부 메뉴');
  const subBar=el('div','ekodi-admin-hub__subs');subBar.setAttribute('role','tablist');subBar.hidden=true;
  const frame=el('iframe','ekodi-admin-hub__frame');frame.title='사이트관리 화면';frame.setAttribute('loading','lazy');
  const note=el('p','ekodi-admin-hub__note','');note.setAttribute('role','status');note.hidden=true;
  host.append(top,groupBar,itemBar,subBar,note,frame);
  if(!groups.length){groupBar.hidden=itemBar.hidden=frame.hidden=true;note.hidden=false;note.textContent=commonHref?'이 사이트의 전용 관리 메뉴가 없습니다. 공통메뉴는 플랫폼관리 또는 사이트 관리자 화면에서 엽니다.':'이 사이트에서 맡은 관리 메뉴가 없습니다.';announce(subject,commonHref?1:0,data);return;}
  // SITE-ADMIN-HUB-CATEGORY-001 (2026-12-23 소유자 지시, FLAT-001·002 대체): 사이트관리 아래에는 분류명만 보이고,
  // 분류명을 누르면 그 분류의 세부 메뉴 탭이 바로 아래 줄에 열린다.
  // SITE-ADMIN-HUB-SPLIT-001 (2026-12-25 소유자 지시): 1차 메뉴를 누르면 첫 세부 메뉴의 내용까지 바로 보인다(한 번 더 누르지 않는다).
  // 세부 메뉴가 하나뿐이면 세부 탭 줄을 두지 않는다. 안내 문구·프레임 안 스크롤 막대도 두지 않는다.
  const all=groups.flatMap(g=>g.items.map(i=>({...i,group:g.id,id:g.id+':'+i.key,label:i.label||g.label})));
  // SITE-CHROME-UNIFY-002: 버튼 줄에 없는 화면을 주소로 열면(?admin=키) 그 화면만 버튼으로 더해 연다.
  const asked=options.wanted??new URLSearchParams(location.search).get('admin');
  const extra=(Array.isArray(hub?.extras)?hub.extras:[]).find(i=>i.key===asked&&safeHref(i.href));
  if(extra&&!all.some(i=>i.key===asked)){const g=groups[0];all.push({...extra,group:g.id,id:g.id+':'+extra.key});}
  // 외부 연결 복귀·특정 행사처럼 관리 주소에 붙어 온 값(aq)은 처음 여는 화면에 한 번만 넘기고 주소에서 지운다.
  let passed='';
  if(options.syncUrl!==false)try{const at=new URL(location.href);passed=at.searchParams.get('aq')||'';if(passed){at.searchParams.delete('aq');history.replaceState(history.state,'',at.pathname+at.search+at.hash);}}catch{}
  // 메뉴가 하나뿐이면(예: 그 사이트 관리자 화면 하나) 탭 이름과 겹치는 버튼 줄을 숨기고 바로 아래 화면만 보인다.
  if(all.length===1&&all[0].key==='home')groupBar.hidden=true;
  let openGroup='';
  const setOf=i=>i.set?.id||i.id;
  function drawSubs(item){
    const list=item.set?all.filter(i=>i.group===item.group&&setOf(i)===setOf(item)):[];
    const key=list.length>1?item.group+'/'+setOf(item):'';
    if(subBar.dataset.hubSubs!==key){
      subBar.dataset.hubSubs=key;subBar.setAttribute('aria-label',(item.set?.label||'')+' 할 일');
      subBar.replaceChildren(...(key?list:[]).map(i=>{const b=el('button','ekodi-admin-hub__sub',i.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubItem=i.id;b.onclick=()=>open(i);return b;}));
    }
    subBar.hidden=!key;
    for(const b of subBar.children)b.setAttribute('aria-selected',String(b.dataset.hubItem===item.id));
  }
  function drawItems(groupId){
    openGroup=groupId;
    for(const b of groupBar.children)b.setAttribute('aria-selected',String(b.dataset.hubGroup===groupId));
    const list=all.filter(i=>i.group===groupId);
    itemBar.replaceChildren();
    if(list.length<2||groupBar.hidden){itemBar.hidden=true;return;}
    const g=groups.find(x=>x.id===groupId);itemBar.setAttribute('aria-label',(g?.label||'')+' 세부 메뉴');
    // SITE-ADMIN-HUB-3LEVEL-001 (2026-12-26): 서버가 묶음(set)을 준 메뉴는 2차에 대상, 3차에 그 대상의 할 일을 보인다. 묶음이 없는 사이트는 전과 같다.
    if(list.some(i=>i.set)){
      const ids=[...new Set(list.map(setOf))];
      for(const id of ids){
        const i=list.find(x=>setOf(x)===id);
        const b=el('button','ekodi-admin-hub__item',i.set?.label||i.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubSet=id;b.setAttribute('aria-selected','false');
        b.onclick=()=>{if(current&&current.group===groupId&&setOf(current)===id&&frame.getAttribute('src')){keepInView();return;}open(i);};itemBar.append(b);
      }
      itemBar.hidden=ids.length<2;return;
    }
    for(const i of list){
      const b=el('button','ekodi-admin-hub__item',i.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubItem=i.id;
      b.setAttribute('aria-selected',String(frame.dataset.hubItem===i.id));b.onclick=()=>open(i);itemBar.append(b);
    }
    itemBar.hidden=false;
  }
  let resizeObserver=null,current=null;
  // ── 세부 메뉴 보기(view): 같은 화면 안의 탭·구역을 2차 메뉴로 나눠 보인다. 화면을 다시 불러오지 않고 숨김 규칙과 안쪽 탭만 바꾼다. ──
  // 프레임 문서의 CSP를 지키도록 스타일 태그 대신 그 문서의 CSSStyleSheet(adoptedStyleSheets)를 쓴다. 화면이 다시 그려져도 규칙은 남는다.
  const SELECTOR=/^[^{}@;<\\]{1,240}$/;
  const viewOf=item=>item?.view&&typeof item.view==='object'?item.view:{};
  const query=(selector)=>{if(typeof selector!=='string'||!SELECTOR.test(selector))return null;try{return frame.contentDocument?.querySelector(selector)||null;}catch{return null;}};
  // studio:true 는 항상, 'wide' 는 준비실이 2단으로 놓이는 PC 폭에서만 화면 높이를 쓴다(tenant-live.css 의 배치 기준과 같다).
  const isStudio=()=>{const s=viewOf(current).studio;if(s!=='wide')return Boolean(s);try{const w=frame.contentWindow;return w.matchMedia('(min-width:901px)').matches&&!w.matchMedia('(pointer:coarse) and (orientation:portrait)').matches;}catch{return false;}};
  let viewDoc=null,viewSheet=null,scrolls=false,dialogTop=16;
  function paintView(){
    try{
      const w=frame.contentWindow,d=frame.contentDocument;if(!w||!d?.body)return;
      if(viewDoc!==d){viewSheet=new w.CSSStyleSheet();d.adoptedStyleSheets=[...d.adoptedStyleSheets,viewSheet];viewDoc=d;}
      const view=viewOf(current),rules=[];
      for(const s of Array.isArray(view.hide)?view.hide:[])if(typeof s==='string'&&SELECTOR.test(s))rules.push(s+'{display:none!important}');
      if(!isStudio()){
        // 화면 전체 높이(100vh)를 기준으로 잡힌 여백을 풀어 내용만큼만 차지하게 하고, 스크롤은 바깥 페이지 하나만 쓴다.
        rules.push('html,body,.layout{height:auto!important;min-height:0!important}','html{overflow-y:'+(scrolls?'auto':'hidden')+'!important}','body:has(.ekodi-sai-fab){padding-bottom:64px!important}');
        // 프레임이 길어도 확인 창이 지금 보고 있는 자리에 뜨게 한다.
        rules.push('dialog:modal{top:'+dialogTop+'px!important;bottom:auto!important;margin:0 auto!important}');
      }
      viewSheet.replaceSync('');
      for(const rule of rules)try{viewSheet.insertRule(rule,viewSheet.cssRules.length);}catch{}
    }catch{}
  }
  const isOn=(node,view)=>{try{return node.matches(typeof view.active==='string'&&SELECTOR.test(view.active)?view.active:'[aria-selected="true"],[aria-expanded="true"],[aria-pressed="true"]');}catch{return false;}};
  let settled=true,clicked=new WeakSet(),settleTimer=0,submitted=null;
  function startView(){
    settled=false;clicked=new WeakSet();submitted=null;clearTimeout(settleTimer);settleTimer=setTimeout(()=>{settled=true;},4000);
    paintView();syncView();
  }
  function press(node){if(clicked.has(node))return;clicked.add(node);node.click();}
  function syncView(){
    if(!current||!frame.contentDocument?.body)return;
    const view=viewOf(current);
    if(view.open){const box=query(view.open);if(box&&box.tagName==='DETAILS'&&!box.open)box.open=true;}
    // 등록이 끝나 양식이 새로 그려졌으면 같은 화면의 목록으로 돌아간다(실패하면 양식이 그대로 남으므로 옮기지 않는다).
    if(submitted&&!submitted.isConnected){
      submitted=null;
      const list=all.find(i=>i.group===current.group&&i.href===current.href&&!viewOf(i).form&&(viewOf(i).click||'')===(view.click||''));
      if(list){show(list);return;}
    }
    if(!settled){
      if(view.click){const tab=query(view.click);if(tab){if(!isOn(tab,view))press(tab);if(isOn(tab,view))settled=true;}}
      else if(view.off){const tab=query(view.off);if(tab)press(tab);else settled=true;}
      else settled=true;
      return;
    }
    // 화면 안에서 다른 구역이 열리면(예: 목록의 「편집」 → 모임 정보 입력) 위 2차 메뉴도 따라 바뀐다.
    const mine=view.click?query(view.click):null;
    if((view.click&&!mine)||(mine&&isOn(mine,view)))return;
    const next=all.find(i=>{if(i===current||i.href!==current.href)return false;const v=viewOf(i),tab=v.click?query(v.click):null;return Boolean(tab&&isOn(tab,v));});
    if(next)show(next);
  }
  function show(item){highlight(item,false);paintView();fit();}
  // 높이는 내용에 맞춘다. 화면 높이에 따라 커지는 내용(100vh 등)이 끝없이 늘어나면 멈추고 그때만 안쪽 스크롤을 허용한다.
  const MAX_HEIGHT=20000;let grown=0;
  function allowScroll(on){if(scrolls===on)return;scrolls=on;paintView();}
  function fit(reset){
    try{const w=frame.contentWindow,doc=frame.contentDocument;if(!doc?.body||host.closest('[hidden]'))return;
      if(isStudio()){frame.style.height=Math.max(560,window.innerHeight-headerOffset()-(72+(itemBar.hidden?0:52)+(subBar.hidden?0:46)))+'px';return;}
      if(reset){grown=0;allowScroll(false);}
      const body=doc.body,gap=parseFloat(w.getComputedStyle(body).marginBottom)||0;
      let h=Math.ceil(Math.max(body.getBoundingClientRect().bottom+w.scrollY+gap,body.scrollHeight));
      // 본문 밖으로 넘친 내용(겹친 여백 등)이 잘리지 않게 한다.
      const root=doc.documentElement;if(root.scrollHeight>root.clientHeight)h=Math.max(h,root.scrollHeight);
      h=Math.max(doc.querySelector('.ekodi-sai-panel:not([hidden])')?640:320,h);
      const cur=frame.getBoundingClientRect().height;
      if(h<=cur&&cur-h<=2)return;
      if(h>cur&&++grown>60||h>MAX_HEIGHT){allowScroll(true);h=Math.min(h,MAX_HEIGHT);if(grown>60)return;}
      frame.style.height=h+'px';}catch{}
  }
  let queued=false;
  function refresh(){if(queued)return;queued=true;setTimeout(()=>{queued=false;flattenFrame();syncView();fit(false);},30);}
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
      // SITE-CHROME-UNIFY-001: 자체 관리 화면이 가진 사이트 헤더·푸터는 바깥 마이페이지의 것과 겹치므로 프레임 안에서는 숨긴다.
      for(const n of doc.querySelectorAll('.ekodi-user-ui-footer,[data-ekodi-user-footer-root],body>header,body>footer,.ekc-header,.ekc-footer,.mhub-head,.mhub-foot'))n.style.setProperty('display','none','important');
      // 로그인 화면은 프레임 안에서 열리지 않으므로 바깥 창에서 연다.
      for(const a of doc.querySelectorAll('a[href]')){try{const u=new URL(a.getAttribute('href'),frame.contentWindow.location.href);if(u.origin===location.origin&&u.pathname.startsWith('/auth/'))a.target='_top';}catch{}}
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
  let loadTimer=0;
  function loading(on){clearTimeout(loadTimer);note.hidden=!on;note.textContent=on?'불러오는 중…':'';frame.style.visibility=on?'hidden':'';if(on)frame.style.height='360px';if(on)loadTimer=setTimeout(()=>loading(false),12000);}
  frame.addEventListener('load',()=>{
    if(!frame.getAttribute('src'))return;
    // 관리자 로그인이 따로 필요한 화면은 프레임 안에서 로그인 창이 열리지 않는다. 빈칸 대신 바깥 창에서 로그인하는 길을 보인다.
    let reachable=false;try{reachable=Boolean(frame.contentDocument?.body);}catch{}
    if(!reachable){loading(false);frame.style.height='0';note.hidden=false;note.textContent='';
      const a=el('a','ekodi-admin-hub__platform','관리자 로그인하고 열기');const at=new URL((current||all[0]).href,location.origin);
      a.href='/auth/?site=admin&direct=1&return_to='+encodeURIComponent('https://ekodi.kr'+at.pathname);note.append(a);return;}
    // 프레임 안에서 다른 관리 화면으로 이동하면 위 메뉴도 따라 맞춘다.
    try{const at=new URL(frame.contentWindow.location.href);const same=i=>{const u=new URL(i.href,location.origin);return u.pathname===at.pathname&&u.searchParams.get('activity')===at.searchParams.get('activity');};if(!current||!same(current)){const hit=all.find(same);if(hit)highlight(hit,false);}}catch{}
    flattenFrame();startView();fit(true);loading(false);
    try{
      const w=frame.contentWindow,d=frame.contentDocument;
      new w.MutationObserver(refresh).observe(d.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','open','aria-selected','aria-expanded','aria-pressed']});
      resizeObserver?.disconnect();resizeObserver=new w.ResizeObserver(()=>fit(false));resizeObserver.observe(d.body);
      d.addEventListener('submit',e=>{if(viewOf(current).form){submitted=e.target;setTimeout(()=>{if(submitted===e.target)submitted=null;},30000);}},true);
      w.addEventListener('click',e=>{const link=e.target?.closest?.('a[href]');if(link){try{const u=new URL(link.getAttribute('href'),w.location.href);if(u.origin===location.origin&&u.pathname.startsWith('/auth/'))link.target='_top';}catch{}}},true);
      d.addEventListener('click',()=>{grown=0;const y=Math.max(16,Math.round(headerOffset()-frame.getBoundingClientRect().top)+16);if(y!==dialogTop){dialogTop=y;paintView();}},true);
    }catch{}
    if(picked){picked=false;requestAnimationFrame(keepInView);}
  });
  window.addEventListener('resize',()=>{grown=0;if(viewOf(current).studio==='wide')paintView();fit(false);});
  itemBar.hidden=true;
  function highlight(item,load){
    current=item;frame.dataset.hubItem=item.id;
    if(openGroup!==item.group)drawItems(item.group);
    for(const b of groupBar.children)b.setAttribute('aria-selected',String(b.dataset.hubGroup===item.group));
    for(const b of itemBar.children)b.setAttribute('aria-selected',String(b.dataset.hubSet?b.dataset.hubSet===setOf(item):b.dataset.hubItem===item.id));
    drawSubs(item);
    // 숨은 채로 준비만 할 때는 주소를 바꾸지 않는다(마이페이지를 열었는데 주소가 tab=site 로 바뀌어 새로고침하면 사이트관리가 열리던 문제).
    if(options.syncUrl!==false)if(!host.closest('[hidden]'))try{const next=new URL(location.href);next.searchParams.set('tab',host.closest('[data-ekodi-site-mypage]')?'site':'admin');next.searchParams.set('admin',item.key);history.replaceState(history.state,'',next.pathname+next.search+next.hash);}catch{}
    try{options.onSelect?.(item);}catch{}
    if(load){
      const target=new URL(item.href,location.origin);
      if(passed&&item.key===asked){for(const [k,v] of new URLSearchParams(passed))if(k!=='embed')target.searchParams.set(k,v);passed='';}
      const src=target.pathname+target.search;
      let here='';try{here=frame.contentWindow.location.pathname;}catch{}
      // 같은 화면의 다른 세부 메뉴는 다시 불러오지 않고 보기만 바꾼다(입력하던 내용도 남는다).
      if(frame.getAttribute('src')===src&&here===target.pathname){if(note.hidden){startView();fit(true);}}
      else{loading(true);frame.setAttribute('src',src);}
    }
  }
  function open(item){
    // 같은 마이페이지의 다른 탭(예: 예배준비실)이나 별도 화면으로 가는 메뉴는 현재 창에서 연다.
    if(item.top){location.assign(item.href);return;}
    picked=true;highlight(item,true);keepInView();
  }
  for(const g of groups){
    const list=all.filter(i=>i.group===g.id);if(!list.length)continue;
    const b=el('button','ekodi-admin-hub__group',g.label);b.type='button';b.setAttribute('role','tab');b.dataset.hubGroup=g.id;b.setAttribute('aria-selected','false');
    // 1차 메뉴를 누르면 세부 탭 줄과 첫 세부 메뉴의 내용이 함께 열린다.
    b.onclick=()=>{if(current?.group===g.id&&frame.getAttribute('src')&&!frame.hidden){keepInView();return;}open(list[0]);};
    groupBar.append(b);
  }
  let wanted=options.wanted??new URLSearchParams(location.search).get('admin');
  // 교회 돌봄·후속은 교인명부로 합쳐졌다(예전 주소 ?admin=care).
  if(wanted==='care'&&!all.some(i=>i.key==='care'))wanted='roster';
  // 합쳐진 메뉴의 예전 주소(예: ?admin=marketing → 채널관리).
  if(wanted&&!all.some(i=>i.key===wanted)&&typeof hub.aliases?.[wanted]==='string')wanted=hub.aliases[wanted];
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

// SITE-ADMIN-SAME-DESIGN-001 (2026-12-26 소유자 지시): 최고관리자 「사이트별 기능」도 이 부품으로 그려 사이트관리와 디자인이 같다.
window.EKODISiteAdminHub=Object.freeze({mount});

// SITE-ADMIN-HUB-ONCE-001 (2026-12-26 소유자 지시: 여는 동안 화면이 여러 번 바뀐다)
// 공통 마이페이지 탭(/shell/site-mypage.js)이 이 자리를 「사이트관리」 탭으로 옮기는 화면에서는, 옮긴 뒤 한 번만 그린다.
// 예전에는 옮기기 전에 한 번, 옮긴 뒤에 또 한 번 그려 메뉴와 화면이 두 번 떴다. 탭 스크립트가 못 오면 6초 뒤 여기서 그린다.
let waited=false,waitTimer=0;
function willBeAdopted(host){
  if(waited||host.closest('[data-ekodi-site-mypage]')||document.querySelector('[data-ekodi-site-mypage-native]'))return false;
  return Boolean(window.__EKODI_SITE_MYPAGE_BOOTED||document.querySelector('script[src*="/shell/site-mypage.js"]'));
}
let lastKey='';
async function run(){
  const host=document.querySelector('[data-ekodi-site-admin-hub]');if(!host)return;
  const subject=host.dataset.ekodiSiteAdminHub;if(!SUBJECT_RE.test(subject||''))return;
  const s=session();const key=(s?.user?.id||'-')+':'+subject;if(key===lastKey)return;lastKey=key;
  if(!s){host.replaceChildren();host.hidden=true;announce(subject,0,null);return;}
  if(willBeAdopted(host)){lastKey='';if(!waitTimer)waitTimer=setTimeout(()=>{waited=true;run();},6000);return;}
  // 탭 스크립트가 방금 받은 같은 계정의 응답을 넘겨주면 다시 묻지 않는다(화면 표시용 — 권한은 목적지가 확인한다).
  const given=host.__ekodiHubAccess;delete host.__ekodiHubAccess;
  if(given?.data&&given.user===s.user?.id){mount(host,given.data);return;}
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
