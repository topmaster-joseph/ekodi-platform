// Canonical site-local navigation projection shared by the two existing EKODI Church admin runtimes.
// A tab navigates to the original owning route. This module never grants capabilities.
export const CHURCH_ADMIN_MENU = Object.freeze([
  {id:'office',scope:'common',label:'운영 · 문서',tabs:[
    {key:'confirmations',label:'지급 · 수령 확인',owner:'workspace',capability:'confirmations'},
    {key:'edocs',label:'전자문서 · 서명',owner:'workspace',capability:'access'},
    {key:'mail',label:'메일',owner:'workspace',capability:'connections'},
    {key:'work',label:'업무',owner:'workspace',capability:'operations'}
  ]},
  {id:'site',scope:'common',label:'사이트 설정',tabs:[
    {key:'chrome',label:'헤더 · 푸터',owner:'church',capability:'site'},
    {key:'design',label:'사이트 디자인',owner:'workspace',capability:'site'},
    {key:'languages',label:'다국어',owner:'workspace',capability:'language'}
  ]},
  {id:'services',scope:'common',label:'서비스설정',tabs:[
    {key:'services',label:'서비스설정',owner:'workspace',capability:'site'}
  ]},
  // 사용자·권한은 한 화면(교회 담당자 원장)으로 합친다. 운영메뉴 권한(members)은 그 화면 안에서 연결한다.
  // 운영 상태·기록(링크 모음)과 AI 목회비서(미연결 안내)는 기능이 없어 메뉴에서 뺀다.
  {id:'authority',scope:'common',label:'사용자 · 권한',tabs:[
    {key:'access',label:'사용자 · 권한',owner:'church',capability:'access'}
  ],aliases:['members']},
  {id:'home',scope:'dedicated',label:'교회 현황',tabs:[
    {key:'overview',label:'교회 현황',owner:'church',capability:'dashboard'}
  ]},
  // SITE-MY-CHANNEL-MENU-001 (2026-12-13 소유자 지시): 교회 채널·자동게시 설정은 교회 마이페이지 전용메뉴로 연다.
  {id:'channels',scope:'dedicated',label:'채널관리',tabs:[
    {key:'publishing',label:'채널 관리',owner:'workspace',capability:'marketing'},
    {key:'marketing',label:'마케팅 AI',owner:'workspace',capability:'marketing'}
  ]},
  {id:'people',scope:'dedicated',label:'교인 · 돌봄',tabs:[
    // 「교적 · 가정」은 2026-12-20 소유자 지시로 삭제(교인명부는 원장 › 교인명부).
    {key:'attendance',label:'개인별 출결',owner:'church',capability:'attendance'},
    // CHURCH-ROSTER-CARE-001 (2026-12-25 소유자 지시): 돌봄·후속은 교인명부로 합쳤다. 2027-01-03 소유자 지시로 이력 화면은 뺐다.
    {key:'care',label:'교인명부',owner:'church',capability:'care',href:'/ekodichurch/my/?tab=site&admin=roster'}
  ]},
  {id:'ministry',scope:'dedicated',label:'예배 · 사역',tabs:[
    {key:'worship',label:'예배 · 말씀',owner:'church',capability:'worship',href:'/ekodichurch/my/?tab=prep'},
    {key:'calendar',label:'일정',owner:'church',capability:'calendar'},
    {key:'ministry',label:'사역 · 팀',owner:'church',capability:'ministry'},
    {key:'reports',label:'사역보고',owner:'church',capability:'reports'},
    {key:'documents',label:'문서보관',owner:'church',capability:'reports'}
  ]},
  {id:'finance',scope:'dedicated',label:'재정 · 증빙',tabs:[
    {key:'offerings',label:'헌금관리',owner:'church',capability:'offerings'},
    {key:'banking',label:'통장 · 이체',owner:'church',capability:'financeManage'},
    {key:'accounting',label:'회계관리',owner:'church',capability:'financeManage'},
    {key:'receipts',label:'기부금영수증',owner:'church',capability:'receipts'}
  ]}
]);

// The same menu builder is serialized into both generated client scripts.
// Authorization is still enforced by each destination's own server-side gate.
export function mountChurchAdminNavigation(options){
  const {root,tabsRoot,groups,activeKey,activeOwner,canView,base='/ekodichurch/admin',showUnavailable=false}=options||{};
  if(!root||!tabsRoot)return;
  // SITE-AI-LAYOUT-REPAIR-001: the site AI's site-local layout (hidden menus, labels, alignment).
  // Self-contained because this function is serialized into the admin client scripts.
  const cache=globalThis.__ekodiAdminLayout||(globalThis.__ekodiAdminLayout={});
  const layout=options.layout||cache.value||null;
  if(!options.layout&&!cache.requested&&typeof fetch==='function'){
    cache.requested=true;
    const subject=String(base).split('/').filter(Boolean)[0]||'';
    fetch('/workspace-api/v1/site-chrome/admin-layout?subject_key='+encodeURIComponent(subject),{credentials:'omit',cache:'no-store'})
      .then(r=>r.ok?r.json():null)
      .then(data=>{
        const value=data&&data.layout?data.layout:null;cache.value=value;
        if(value&&((value.hidden||[]).length||Object.keys(value.labels||{}).length||value.align==='left'))mountChurchAdminNavigation({...options,layout:value});
      }).catch(()=>{cache.value=null;});
  }
  const hiddenKeys=new Set(layout&&Array.isArray(layout.hidden)?layout.hidden:[]);
  const labelOf=(key,fallback)=>(layout&&layout.labels&&typeof layout.labels[key]==='string'&&layout.labels[key])||fallback;
  if(layout&&layout.align==='left')document.documentElement.dataset.ekodiAdminAlign='left';
  root.replaceChildren();
  tabsRoot.replaceChildren();
  // One stable, deterministic menu outline across all Church admin routes.
  // The site's current server-authorized capability still determines clickability:
  // an unavailable row is inert text, never a link into a forbidden route.
  // A hidden menu stays reachable while it is the page being viewed, so the site AI can never strand a user.
  const visible = groups.map(group=>({...group,label:labelOf(group.id,group.label),tabs:group.tabs.filter(tab=>canView(tab)&&(!hiddenKeys.has(tab.key)||tab.key===activeKey)).map(tab=>({...tab,label:labelOf(tab.key,tab.label)}))}))
    .filter(group=>showUnavailable||group.tabs.length);
  // A tab may name its single owning surface (e.g. 예배준비실 in the church member page).
  const href = tab=>tab.href||base+'/'+tab.key;
  const activeGroup=visible.find(group=>group.tabs.some(tab=>tab.key===activeKey&&tab.owner===activeOwner))||visible.find(group=>(group.aliases||[]).includes(activeKey));
  // SITE-MY-DEDICATED-MENU-001 (2026-12-12 소유자 지시): 전용메뉴는 마이페이지 쪽, 공통메뉴는 사이트 관리자 쪽.
  // 공통메뉴 화면(사이트 관리)에서는 공통메뉴만 보이고 전용메뉴는 「마이페이지에서 열기」 한 줄로 넘긴다.
  // 전용메뉴 화면(마이페이지 업무)에서는 권한 있는 전용메뉴만 보이고 공통메뉴는 「사이트관리」 한 줄로 넘긴다.
  const myHref=options.myHref||String(base).replace(/\/admin\/?$/,'')+'/my/';
  const myContext=Boolean(activeGroup&&activeGroup.scope==='dedicated');
  if(typeof document!=='undefined'&&document.documentElement&&document.documentElement.dataset)document.documentElement.dataset.ekodiAdminMenuContext=myContext?'my':'admin';
  const settings=visible.find(group=>group.id==='services'&&group.scope==='common');
  // Keep Service Settings first within Common Menu without duplicating its destination.
  const groupsInOrder=[...(settings?[settings]:[]),...visible.filter(group=>group.scope==='common'&&group.id!=='services'),...visible.filter(group=>group.scope==='dedicated')];
  const commonGroups=groupsInOrder.filter(group=>group.scope==='common');
  const dedicatedGroups=groupsInOrder.filter(group=>group.scope==='dedicated');
  const usable=list=>list.filter(group=>group.tabs.length);
  const addHeading=text=>{
    const heading=document.createElement('div');
    heading.className='church-admin-nav-heading';
    heading.textContent=text;
    heading.setAttribute('role','heading');
    heading.setAttribute('aria-level','2');
    root.append(heading);
  };
  const addHandoff=(text,target,kind,title)=>{
    const link=document.createElement('a');
    link.href=target;link.textContent=text;
    link.dataset.adminNavGroup=kind;
    link.classList.add('church-admin-nav-handoff');
    // 마이페이지 「교회 관리」 탭 안(iframe)에서 열려도 마이페이지·사이트관리는 바깥 화면에서 연다.
    try{if(typeof window!=='undefined'&&window.top!==window.self)link.target='_top';}catch{link.target='_top';}
    if(title)link.setAttribute('title',title);
    root.append(link);
  };
  const addGroup=group=>{
    const selected=group===activeGroup;
    const first=selected?group.tabs.find(tab=>tab.key===activeKey&&tab.owner===activeOwner):group.tabs[0];
    const link=document.createElement(first?'a':'span');
    if(first)link.href=href(first);
    link.textContent=group.label;
    link.dataset.adminNavGroup=group.id;
    if(group.id==='services')link.classList.add('admin-nav-service-settings');
    if(selected){link.classList.add('active');link.setAttribute('aria-current','location');}
    if(!first){
      link.classList.add('church-admin-nav-unavailable');
      link.setAttribute('aria-disabled','true');
      link.setAttribute('title','현재 권한 또는 서비스설정에서 사용할 수 없는 메뉴');
    }
    root.append(link);
  };
  if(myContext){
    addHeading('마이페이지 · 전용메뉴');
    addHandoff('마이페이지',myHref,'my-home','내 마이페이지로 돌아갑니다');
    for(const group of dedicatedGroups)addGroup(group);
    const commonEntry=usable(commonGroups)[0];
    if(commonEntry){addHeading('공통메뉴');addHandoff('사이트관리',href(commonEntry.tabs[0]),'admin-common','공통메뉴(사이트 운영)는 사이트관리에서 다룹니다');}
  }else{
    if(commonGroups.length)addHeading('공통메뉴');
    for(const group of commonGroups)addGroup(group);
    if(usable(dedicatedGroups).length){addHeading('전용메뉴');addHandoff('마이페이지에서 열기',myHref+'#site-member-menu','my-dedicated','전용메뉴는 마이페이지에서 권한에 맞게 보입니다');}
  }
  if(activeGroup&&activeGroup.tabs.length>1){
    tabsRoot.hidden=false;
    tabsRoot.setAttribute('aria-label',activeGroup.label+' 세부 메뉴');
    for(const tab of activeGroup.tabs){
      const link=document.createElement('a');link.href=href(tab);link.textContent=tab.label;
      link.dataset.adminDetail=tab.key;
      if(tab.key===activeKey&&tab.owner===activeOwner){link.classList.add('active');link.setAttribute('aria-current','page');}
      tabsRoot.append(link);
    }
  }else{
    tabsRoot.hidden=true;
  }
}

export const CHURCH_ADMIN_NAV_CSS = `
html[data-ekodi-church-unified-admin="true"]{color-scheme:light}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav{display:grid;gap:2px;align-content:start}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav .church-admin-nav-heading{display:block;margin:12px 8px 5px;padding-top:10px;border-top:1px solid #e1e7ef;font-size:12px;font-weight:800;color:#526075;word-break:keep-all}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav .church-admin-nav-heading:first-child{margin-top:0;padding-top:0;border-top:0}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav a{font-size:13px;min-height:37px;line-height:1.4;word-break:keep-all;overflow-wrap:normal}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav a.active{font-weight:800}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav a.church-admin-nav-handoff{color:#1f4f9a;font-weight:700}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav a.church-admin-nav-handoff[data-admin-nav-group="my-dedicated"]::after,html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav a.church-admin-nav-handoff[data-admin-nav-group="admin-common"]::after{content:' →'}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav .church-admin-nav-unavailable{display:flex;align-items:center;min-height:37px;padding:8px 10px;color:#8b95a6;font-size:13px;line-height:1.4;opacity:.7;cursor:not-allowed;user-select:none}
html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav .church-admin-nav-unavailable[aria-disabled="true"]{pointer-events:none}
html[data-ekodi-church-unified-admin="true"] main{position:relative;min-width:0;padding:10px clamp(12px,2.2vw,28px) 22px}
html[data-ekodi-church-unified-admin="true"] main > *,html[data-ekodi-church-unified-admin="true"] main[data-ekodi-admin-main] > *{max-width:none!important;margin-left:0!important;margin-right:auto!important}
html[data-ekodi-church-unified-admin="true"] main #mainPanel{max-width:none!important;margin-left:0!important;margin-right:0!important;justify-content:start;text-align:left}
/* 교회 관리자에서는 '업무/운영 지표' 줄이 세부 탭과 중복되므로 숨기고 업무 화면만 보인다. */
html[data-ekodi-church-unified-admin="true"] .admin-view-tabs{display:none!important}
html[data-ekodi-admin-align="left"] main > *,html[data-ekodi-admin-align="left"] main #mainPanel{margin-left:0!important;margin-right:auto!important;max-width:none!important}
html[data-ekodi-church-unified-admin="true"] main .heading{margin-bottom:8px}
html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs{display:flex!important;flex-wrap:wrap;justify-content:flex-start!important;align-items:center;gap:6px;margin:0 0 8px!important;padding:0 0 8px;border-bottom:1px solid #e1e7ef;min-height:0;width:100%;box-sizing:border-box}
html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs[hidden]{display:none!important}
html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs a{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:8px 13px;border:1px solid #d8e0ec;border-radius:9px;background:#fff;color:#344256;font-size:13px;font-weight:650;text-align:center;text-decoration:none;word-break:keep-all}
html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs a:hover{background:#f1f5fa}
html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs a.active{border-color:#91b7f0;background:#eaf2ff;color:#173b7a;font-weight:850}
html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs a:focus-visible{outline:3px solid #2563eb;outline-offset:2px}
html[data-ekodi-church-unified-admin="true"] #mainPanel{min-width:0}
html[data-ekodi-church-unified-admin="true"] #mainPanel .table-wrap{overflow-x:auto;max-width:100%}
html[data-ekodi-church-unified-admin="true"] #mainPanel :is(input,select,textarea){color-scheme:light;background:#fff;color:#172033;border:1px solid #cbd5e1;border-radius:8px;min-height:40px;font-size:13px}
html[data-ekodi-church-unified-admin="true"] #mainPanel :is(input,select,textarea):focus-visible{outline:2px solid #2563eb;outline-offset:1px}
html[data-ekodi-church-unified-admin="true"] #mainPanel :is(input,select,textarea)::placeholder{color:#667085;opacity:1}
html[data-ekodi-church-unified-admin="true"] #mainPanel input[type="checkbox"]{min-height:18px;width:18px;accent-color:#1f3c88}
html[data-ekodi-church-unified-admin="true"] #mainPanel .trade-grid label{font-size:13px;line-height:1.4;word-break:keep-all}
html[data-ekodi-church-unified-admin="true"] #mainPanel .panel h2{font-size:16px}
/* All Church admin runtimes keep the semantic H1 for accessibility, while the
   duplicate visual heading/description consumes no layout height or width. */
html[data-ekodi-church-unified-admin="true"] .layout main > .heading{
  position:absolute!important;width:1px!important;height:1px!important;
  overflow:hidden!important;clip-path:inset(50%)!important;
  margin:0!important;padding:0!important;border:0!important;
  white-space:nowrap!important;display:block!important;
}
html[data-ekodi-church-unified-admin="true"] .layout main > .admin-view-tabs{
  justify-content:flex-start!important;margin:0 0 8px!important;
  padding:0 0 7px!important;min-height:0;
}
html[data-ekodi-church-unified-admin="true"] .layout main > .church-admin-detail-tabs{
  justify-content:flex-start!important;margin:0 0 8px!important;
}
html[data-ekodi-church-unified-admin="true"] .layout main > #mainPanel{margin-top:0}

html[data-ekodi-church-unified-admin="true"] .panel{padding:clamp(12px,1.6vw,20px)}
@media(max-width:900px){html[data-ekodi-church-unified-admin="true"] main{padding:9px 12px 18px}html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs{justify-content:flex-start}}
@media(max-width:620px){html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs{gap:5px}html[data-ekodi-church-unified-admin="true"] .church-admin-detail-tabs a{flex:1 1 auto;min-height:44px;padding:8px 10px}html[data-ekodi-church-unified-admin="true"] .sidebar #adminNav a{min-height:44px}}
`;
