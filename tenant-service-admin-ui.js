// Render-only UI helper. Server-side RPC is the authority for all reads and writes.
// The sidebar projects a menu section when ANY ready linked service remains selected.
// This summary is informational: role/capability filtering and server authorization remain authoritative.
export function summarizeTenantServiceMenuProjection(items=[]){
  if(!Array.isArray(items))return [];
  const groups=new Map();
  for(const item of items){
    const navSection=String(item?.navSection||'').trim();
    if(!navSection||item?.readiness!=='ready')continue;
    if(!groups.has(navSection))groups.set(navSection,{
      navSection,labels:[],services:[],selectedCount:0,total:0
    });
    const group=groups.get(navSection);
    const label=String(item.categoryLabel||'서비스').trim();
    if(!group.labels.includes(label))group.labels.push(label);
    group.services.push(String(item.label||item.key||''));
    group.total++;
    if(item.menuVisible===true)group.selectedCount++;
  }
  return [...groups.values()].map(group=>({
    ...group,
    state:group.selectedCount===0?'hidden':group.selectedCount===group.total?'visible':'partial'
  }));
}

// Presentation-only suggestions: never modify a tenant preference or confer capabilities.
// The catalog snapshot and its readiness flags remain authoritative.
export function recommendTenantServicePreset(siteKey,items=[]){
  // Self-contained because the admin runtime serializes this function for the browser.
  const presets={
    ministry:{label:'교회·선교 사역',keys:['members','events','channels','posthistory','accounting','documents','analytics']},
    business:{label:'기업·업무 운영',keys:['members','accounting','payments','channels','marketing','documents','analytics']},
    mall:{label:'쇼핑몰·판매 운영',keys:['members','payments','channels','autopost','marketing','analytics']},
    association:{label:'지역·단체 운영',keys:['members','events','channels','marketing','documents','accounting','analytics']},
    research:{label:'연구·교육 운영',keys:['members','events','documents','mail','analytics']}
  };
  const siteProfiles={
    ekodichurch:'ministry','ekodi-church':'ministry',ekodimission:'ministry',
    ekodibiz:'business','ekodi-biz':'business',ekoditrade:'business',
    ekodimall:'mall',cgma:'association',cheonggye:'association',
    'cheonggye-local':'association',ekodilab:'research','ekodi-lab':'research'
  };
  const profile=siteProfiles[String(siteKey||'').trim().toLowerCase()];
  const preset=presets[profile];
  if(!preset||!Array.isArray(items))return null;
  const candidates=items.filter(item=>preset.keys.includes(String(item?.key||'')));
  const available=candidates.filter(item=>item.readiness==='ready');
  const needsSelection=available.filter(item=>item.menuVisible!==true);
  return {
    profile, label:preset.label, readyCount:available.length,
    selectedCount:available.length-needsSelection.length,
    unavailableCount:candidates.length-available.length,
    recommended:available.map(item=>({key:item.key,label:item.label,selected:item.menuVisible===true})),
    missing:needsSelection.map(item=>({key:item.key,label:item.label}))
  };
}

export const TENANT_SERVICE_CSS = ".tenant-service-preview summary{cursor:pointer;font-weight:750;font-size:13px;color:#1e293b}.tenant-service-preview[open] summary{margin-bottom:6px}.tenant-services p.tenant-service-overview{margin:0;font-size:12.5px;color:#334155;font-variant-numeric:tabular-nums}.tenant-service-recommendation summary{cursor:pointer;font-weight:750;font-size:13px;color:#1e293b}.tenant-service-recommendation[open] summary{margin-bottom:4px}.tenant-service-row strong[role=button],.tenant-ai-tools h4[role=button]{cursor:pointer}.tenant-service-row strong[role=button]::after,.tenant-ai-tools h4[role=button]::after{content:\" ⓘ\";font-size:11px;font-weight:600;color:#98a2b3}.tenant-service-row strong[aria-expanded=true]::after{color:#155eef}.tenant-service-row p[hidden],.tenant-ai-tools p[hidden]{display:none}.tenant-service-row{padding:9px 13px}.tenant-service-panel .tenant-service-filters button{min-height:34px;padding:5px 10px}.tenant-service-filters{display:flex;gap:6px;flex-wrap:wrap;min-width:0}.tenant-service-filters button{min-height:44px;border:1px solid #dce3ec;border-radius:9px;background:#fff;padding:8px 12px;font:inherit;font-size:12px;font-weight:700;color:#475569;cursor:pointer;word-break:keep-all}.tenant-service-filters button[aria-pressed=true]{background:#eaf2ff;color:#114fa0;border-color:#91b7ef}.tenant-service-filters button:focus-visible{outline:2px solid #155eef;outline-offset:2px}.tenant-service-empty{padding:16px;color:#64748b;font-size:12px;text-align:center}.tenant-service-panel [data-service-filter-count]{white-space:normal}.tenant-service-recommendation{border:1px solid #dfe5ed;border-radius:12px;padding:12px 14px;display:grid;gap:6px;min-width:0}.tenant-service-recommendation strong{color:#1e293b;font-size:14px}.tenant-service-recommendation p{margin:0;font-size:12px;word-break:keep-all}.tenant-service-recommendation [data-preset-items]{color:#334155;overflow-wrap:break-word}.tenant-service-preview{border:1px solid #e1e7ef;border-radius:12px;padding:12px;min-width:0}.tenant-service-preview h3{font-size:14px;margin:0 0 6px}.tenant-service-preview p{margin:0;word-break:keep-all}.tenant-services{display:grid;gap:14px;min-width:0}.tenant-services>header{display:grid;gap:5px}.tenant-services>header h2{font-size:18px;margin:0;color:#1f2937}.tenant-services p{color:#64748b;font-size:12px;line-height:1.6;word-break:keep-all}.tenant-service-overview{display:flex;gap:7px;flex-wrap:wrap}.tenant-service-overview span{font-size:12px;color:#334155;background:#f5f7fb;border:1px solid #e0e6ee;border-radius:8px;padding:7px 10px}.tenant-service-overview strong{font-variant-numeric:tabular-nums;color:#16468d;margin-left:4px}.tenant-service-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:2px 0 4px;border-bottom:1px solid #e4e8ef}.tenant-service-tabs button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:8px 12px;border:1px solid #dce3ec;border-radius:9px;background:#fff;font:inherit;font-size:12px;font-weight:750;color:#475569;cursor:pointer;word-break:keep-all}.tenant-service-tabs button[aria-selected=true]{color:#114fa0;background:#eaf2ff;border-color:#91b7ef}.tenant-service-tabs button:focus-visible,.tenant-service-row button:focus-visible{outline:2px solid #155eef;outline-offset:2px}.tenant-service-tabs small{font-size:11px;color:inherit;opacity:.8}.tenant-service-panel{display:grid;gap:10px;min-width:0}.tenant-service-panel>header{display:flex;justify-content:space-between;align-items:center;gap:10px}.tenant-service-panel>header h3{margin:0;font-size:15px;color:#1e293b}.tenant-service-panel>header small{font-size:12px;color:#64748b}.tenant-service-list{border:1px solid #e1e7ef;border-radius:12px;overflow:hidden}.tenant-service-row{display:flex;align-items:center;justify-content:space-between;gap:14px;border-top:1px solid #edf0f5;padding:13px 15px;min-width:0;background:#fff}.tenant-service-row:first-child{border-top:0}.tenant-service-row>div{min-width:0}.tenant-service-row strong{font-size:14px;color:#1e293b;word-break:keep-all}.tenant-service-row p{margin:4px 0;font-size:12px}.tenant-service-row small{color:#64748b;font-size:11px;word-break:keep-all}.tenant-service-row button{min-height:40px;min-width:96px;flex:0 0 auto;padding:8px 11px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#334155;font-size:12px;font-weight:700;cursor:pointer}.tenant-service-row button[aria-pressed=true]{border-color:#9bbce5;color:#0b4fb3;background:#eaf3ff}.tenant-service-row button:disabled{opacity:.65;cursor:not-allowed}.tenant-service-error{background:#fff8f8;border:1px solid #efc1c1;border-radius:8px;padding:10px;color:#8a2525!important}.tenant-service-hint{margin:0;padding:9px 11px;border-radius:8px;background:#f8fafc;border:1px solid #e5e9f0}/* 2026-12-11 회장 요청: 업무 분류 탭은 가로 3개씩, 서비스 줄은 이름 옆에 설정 버튼(모바일도 한 줄) */.tenant-service-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.tenant-service-tabs button{min-height:36px;padding:5px 4px;min-width:0;font-size:12px;gap:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tenant-service-row{flex-direction:row;align-items:center;gap:8px;padding:7px 10px}.tenant-service-row>div{flex:1}.tenant-service-row strong{display:inline-block}.tenant-service-more small{display:block}.tenant-service-more[hidden]{display:none}.tenant-service-row button{min-width:64px;min-height:30px;padding:4px 8px;font-size:12px;width:auto;align-self:center}@media(max-width:620px){.tenant-service-tabs button{font-size:11.5px}.tenant-service-panel>header{align-items:flex-start;flex-direction:column;gap:2px}}.tenant-ai-tools{display:grid;gap:10px;min-width:0;margin-top:12px;border-top:1px solid #e5e7eb;padding-top:14px}.tenant-ai-tools>header{display:grid;gap:4px}.tenant-ai-tools>header h4{font-size:15px;margin:0;color:#1e293b}.tenant-ai-tools-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;min-width:0}.tenant-ai-tools-row>div{min-width:0}.tenant-ai-tools-row strong{font-size:13px;word-break:keep-all}.tenant-ai-tools-row p{margin:3px 0;word-break:keep-all}.tenant-ai-tools-row button{min-height:40px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;font:inherit;font-size:12px;cursor:pointer;color:#334155;white-space:normal;word-break:keep-all}.tenant-ai-tools-row button[aria-pressed=true]{border-color:#91b7ef;background:#eaf2ff;color:#114fa0}.tenant-ai-tools-row button:disabled{opacity:.55;cursor:not-allowed}@media(max-width:620px){.tenant-ai-tools-row{flex-direction:column;align-items:stretch}.tenant-ai-tools-row button{width:100%;min-height:44px}}/* 2026-12-11 회장 요청: 줄간격 최소화 */.tenant-services{gap:6px}.tenant-services p{line-height:1.35}.tenant-service-recommendation,.tenant-service-preview{padding:6px 10px;border-radius:9px;gap:3px}.tenant-service-recommendation summary,.tenant-service-preview summary{font-size:12.5px}.tenant-service-tabs{gap:4px;padding:0 0 4px}.tenant-service-tabs button{min-height:30px;padding:3px 4px;border-radius:7px}.tenant-service-panel{gap:5px}.tenant-service-panel>header{gap:0}.tenant-service-panel>header h3{font-size:14px;line-height:1.25}.tenant-service-panel>header small{font-size:11.5px;line-height:1.25}.tenant-service-panel .tenant-service-filters{gap:4px}.tenant-service-panel .tenant-service-filters button{min-height:28px;padding:2px 9px;border-radius:7px}.tenant-service-list{border-radius:9px}.tenant-service-row{padding:4px 8px;gap:6px}.tenant-service-row strong{font-size:13px;line-height:1.3}.tenant-service-row p{margin:2px 0;line-height:1.35}.tenant-service-row button{min-height:26px;min-width:58px;padding:2px 7px;border-radius:7px}.tenant-ai-tools{gap:5px;margin-top:6px;padding-top:6px}.tenant-ai-tools-row{padding:6px 8px;gap:6px}";

export function renderTenantServiceAdmin(root,{items=[],error='',onToggle,aiTools=[],aiError='',onAiToggle,siteKey=''}={}){
  if(!root||typeof root.replaceChildren!=='function')return;
  const elt=(tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  };
  // 2026-12-11: 화면 제목(서비스설정)과 설명이 위에 이미 있어 안쪽 제목·설명은 두지 않는다(반복 문구 제거).
  // 구성은 단계식: ① 한 줄 현황 → ② 업무 분류 탭 → ③ 분류 안에서 사용 상태 필터 → ④ 서비스 줄(이름을 누르면 설명).
  const wrap=elt('section','tenant-services');
  wrap.setAttribute('aria-label','서비스설정');
  if(error){
    const alert=elt('p','tenant-service-error',error);
    alert.setAttribute('role','alert');
    wrap.append(alert);
  }
  if(!items.length){
    wrap.append(elt('p','tenant-service-hint','서비스 설정 원장을 아직 불러오지 못했습니다. 기존 운영 메뉴는 유지됩니다.'));
    root.replaceChildren(wrap);
    return;
  }
  const ready=items.filter(item=>item.readiness==='ready');
  const visible=ready.filter(item=>item.menuVisible===true);
  const overview=elt('p','tenant-service-overview',`전체 ${items.length} · 표시 중 ${visible.length} · 설정 가능 ${ready.length} · 연동·준비 필요 ${items.length-ready.length}`);
  wrap.append(overview);
  const suggestion=recommendTenantServicePreset(siteKey,items);
  if(suggestion&&suggestion.readyCount){
    const note=elt('details','tenant-service-recommendation');
    note.dataset.presetProfile=suggestion.profile;
    note.append(elt('summary','','업무 유형별 추천 · '+suggestion.label+' '+suggestion.selectedCount+'/'+suggestion.readyCount));
    note.append(elt('p','','추천 '+suggestion.readyCount+'개 중 '+suggestion.selectedCount+'개 선택됨 · 기존 설정을 자동 변경하지 않습니다.'));
    const names=elt('p','',suggestion.missing.length?'추가 검토할 메뉴 서비스: '+suggestion.missing.map(item=>item.label).join(' · '):'추천된 설정 가능 서비스는 모두 선택되어 있습니다.');
    names.setAttribute('data-preset-items','');
    note.append(names);
    wrap.append(note);
  }
  // Presentation-only filters. This never writes preferences or changes server authority.
  const filters=elt('nav','tenant-service-filters');
  filters.setAttribute('aria-label','서비스 사용 상태 필터');
  const filterNames=[['all','전체'],['selected','사용 중'],['unselected','미사용'],['unready','준비 필요']];
  const filterNodes=new Map();
  const validFilter=key=>filterNames.some(([id])=>id===key)?key:'all';
  let activeFilter=validFilter(root.dataset.tenantServiceFilter);
  for(const [key,label] of filterNames){
    const filterButton=elt('button','',label);
    filterButton.type='button';
    filterButton.dataset.serviceFilter=key;
    filterButton.setAttribute('aria-pressed',String(key===activeFilter));
    filterButton.addEventListener('click',()=>{
      activeFilter=key;
      root.dataset.tenantServiceFilter=key;
      for(const [id,node] of filterNodes)node.setAttribute('aria-pressed',String(id===key));
      const activeCategory=root.dataset.tenantServiceCategory;
      if(activeCategory)renderCategory(activeCategory);
    });
    filterNodes.set(key,filterButton);
    filters.append(filterButton);
  }
  const categories=[...new Set(items.map(item=>String(item.category||'other')))];
  const tabs=elt('nav','tenant-service-tabs');
  tabs.setAttribute('role','tablist');
  tabs.setAttribute('aria-label','업무별 서비스 분류');
  const panel=elt('section','tenant-service-panel');
  panel.id='tenant-service-category-panel';
  panel.setAttribute('role','tabpanel');
  panel.tabIndex=0;
  const tabNodes=new Map();
  const readiness={ready:'메뉴 설정 가능',setup_required:'연동·승인 필요',planned:'준비 중'};
  const menuProjection=summarizeTenantServiceMenuProjection(items);
  function renderCategory(category){
    root.dataset.tenantServiceCategory=category;
    const inCategory=items.filter(item=>String(item.category||'other')===category);
    const entries=inCategory.filter(item=>{
      if(activeFilter==='selected')return item.readiness==='ready'&&item.menuVisible===true;
      if(activeFilter==='unselected')return item.readiness==='ready'&&item.menuVisible!==true;
      if(activeFilter==='unready')return item.readiness!=='ready';
      return true;
    });
    const selectedTab=tabNodes.get(category);
    panel.setAttribute('aria-labelledby',selectedTab.id);
    for(const [key,tab] of tabNodes){
      tab.setAttribute('aria-selected',String(key===category));
      tab.tabIndex=key===category?0:-1;
    }
    const title=elt('header');
    title.append(elt('h3','',inCategory[0]?.categoryLabel||'서비스'),elt('small','',entries.length+' / '+inCategory.length+'개 서비스'));
    title.lastChild?.setAttribute('data-service-filter-count','');
    const list=elt('div','tenant-service-list');
    for(const item of entries){
      const row=elt('div','tenant-service-row');
      const body=elt('div');
      const name=elt('strong','',item.label);
      // 설명·준비 상태·같은 메뉴 안내는 한 묶음으로 접어 두고 이름을 누르면 펼친다(버튼에 상태가 이미 보임).
      const desc=elt('div','tenant-service-more');desc.hidden=true;desc.append(elt('p','',item.description));
      name.setAttribute('role','button');name.tabIndex=0;name.title='눌러서 설명 보기';name.setAttribute('aria-expanded','false');
      const toggleDesc=()=>{desc.hidden=!desc.hidden;name.setAttribute('aria-expanded',String(!desc.hidden))};
      name.addEventListener('click',toggleDesc);name.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault?.();toggleDesc()}});
      desc.append(elt('small','',readiness[item.readiness]||'상태 확인 필요'));
      body.append(name,desc);
      const relatedMenu=menuProjection.find(group=>group.navSection===item.navSection);
      if(relatedMenu?.total>1){
        desc.append(elt('small','','같은 메뉴에 연결된 서비스 '+relatedMenu.total+'개 · 하나만 해제해도 메뉴가 남을 수 있습니다.'));
      }
      const readyToChange=item.readiness==='ready';
      const button=elt('button','',readyToChange?(item.menuVisible?'사용 중':'미사용'):(readiness[item.readiness]||'준비 중'));
      button.type='button';
      button.dataset.serviceKey=item.key;
      button.setAttribute('aria-label',item.label+' 서비스 메뉴 표시 선택 '+(item.menuVisible?'해제':'설정'));
      button.setAttribute('aria-pressed',String(readyToChange&&item.menuVisible===true));
      button.disabled=!readyToChange||typeof onToggle!=='function';
      button.addEventListener('click',async()=>{
        if(button.disabled)return;
        const next=!item.menuVisible;
        if(item.risk==='high'&&!window.confirm(item.label+' 관리자 메뉴 표시를 '+(next?'켭니다.':'끕니다.')+' 실제 기능 실행·과금·자동게시 설정에는 영향을 주지 않습니다. 진행하시겠습니까?'))return;
        button.disabled=true;
        try{await onToggle(item,next)}finally{if(button.isConnected)button.disabled=false}
      });
      row.append(body,button);
      list.append(row);
    }
    if(!entries.length)list.append(elt('p','tenant-service-empty','해당 조건에 맞는 서비스가 없습니다.'));
    panel.replaceChildren(title,filters,list);
    if(category==='ai'){
      const tools=elt('section','tenant-ai-tools');
      tools.append(elt('header','',undefined));
      const heading=tools.querySelector('header');
      const aiNote=elt('p','','도구 선택은 해당 사이트의 운영 준비 목록입니다. AI 호출, 외부 계정 연결, 비용 및 자동화 실행 권한은 기존 별도 승인 체계를 따릅니다.');aiNote.hidden=true;const aiTitle=elt('h4','','AI 도구 · 사이트별 사용 후보');aiTitle.setAttribute('role','button');aiTitle.tabIndex=0;aiTitle.title='눌러서 설명 보기';aiTitle.addEventListener('click',()=>{aiNote.hidden=!aiNote.hidden});heading.append(aiTitle,aiNote);
      if(aiError){const errorNode=elt('p','tenant-service-error',aiError);errorNode.setAttribute('role','alert');tools.append(errorNode);}
      if(!aiTools.length)tools.append(elt('p','tenant-service-hint','AI 도구 원장을 아직 불러오지 못했습니다. 기존 사이트 서비스설정은 계속 사용할 수 있습니다.'));
      for(const tool of aiTools){
        const row=elt('div','tenant-ai-tools-row');
        const detail=elt('div');
        detail.append(elt('strong','',tool.name),elt('p','',tool.category+' · '+(tool.connectionMode==='existing-provider'?'기존 공급자 관리에서 연결':'외부 서비스 · API 연동 심사 필요')));
        const button=elt('button','',tool.selected?'사용 후보 등록됨':'사용 후보 등록');
        button.type='button';
        button.dataset.aiToolId=tool.id;
        button.setAttribute('aria-label',tool.name+' '+(tool.selected?'사이트 사용 후보 해제':'사이트 사용 후보 등록'));
        button.setAttribute('aria-pressed',String(tool.selected===true));
        button.disabled=typeof onAiToggle!=='function';
        button.addEventListener('click',async()=>{
          if(button.disabled)return;
          button.disabled=true;
          try{await onAiToggle(tool,!tool.selected);}finally{if(button.isConnected)button.disabled=false;}
        });
        row.append(detail,button);tools.append(row);
      }
      panel.append(tools);
    }
  }
  for(const category of categories){
    const entry=items.find(item=>String(item.category||'other')===category);
    const tab=elt('button','',entry.categoryLabel||'기타');
    tab.type='button';
    tab.id='tenant-service-tab-'+tabNodes.size;
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    tab.append(elt('small','',String(items.filter(item=>String(item.category||'other')===category).length)));
    tab.addEventListener('click',()=>renderCategory(category));
    tab.addEventListener('keydown',event=>{
      if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
      event.preventDefault();
      const next=(categories.indexOf(category)+(event.key==='ArrowRight'?1:-1)+categories.length)%categories.length;
      tabNodes.get(categories[next])?.focus();
      renderCategory(categories[next]);
    });
    tabNodes.set(category,tab);
    tabs.append(tab);
  }
  wrap.append(tabs,panel);
  // Preview uses the same server snapshot, not an optimistic or capability-expanding menu.
  // 2026-12-11: 연결 현황·안내 문구는 접어 두고 제목을 누르면 펼친다(관리자 화면 공통 원칙).
  const preview=elt('details','tenant-service-preview');
  preview.append(elt('summary','','관리자 메뉴 연결 현황 '+menuProjection.filter(group=>group.state!=='hidden').length+'/'+menuProjection.length));
  preview.append(elt('p','','서비스 원장 기준입니다. 실제 메뉴는 사이트 유형과 담당자 권한에 따라 달라집니다. 메뉴를 숨겨도 자료는 삭제되지 않으며, 메뉴를 표시해도 새로운 권한이 부여되거나 자동 실행되지 않습니다.'));
  if(!menuProjection.length)preview.append(elt('p','','현재 연결된 준비 완료 메뉴가 없습니다.'));
  for(const group of menuProjection){
    const status=group.state==='hidden'?'숨김':group.state==='partial'?'일부 사용 · 메뉴 유지':'표시 대상';
    preview.append(elt('p','',group.labels.join(' · ')+' ('+group.navSection+') — '+status+' · '+group.selectedCount+'/'+group.total+'개 서비스 선택'));
  }
  wrap.append(preview);

  root.replaceChildren(wrap);
  const selected=root.dataset.tenantServiceCategory;
  renderCategory(categories.includes(selected)?selected:categories[0]);
}
