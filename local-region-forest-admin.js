function clientMain(){
  const root=document.documentElement;
  const host=document.querySelector('[data-forest-admin-root]');
  if(!host)return;
  const recordForm=host.querySelector('[data-forest-record-form]');
  const projectForm=host.querySelector('[data-forest-project-form]');
  const list=host.querySelector('[data-forest-admin-list]');
  const result=host.querySelector('[data-forest-result]');
  const projectResult=host.querySelector('[data-forest-project-result]');
  const resetButton=host.querySelector('[data-forest-reset]');
  const token=()=>sessionStorage.getItem('ekodi-auth-token')||(()=>{try{return JSON.parse(sessionStorage.getItem('ekodi-region-admin-session')||'null')?.accessToken||''}catch{return''}})();
  const categoryLabels={administration:'행정협의',research:'자료조사',field:'현장활동',participation:'주민참여',campus:'목포대',forest:'산림활동',commerce:'상권연계',media:'언론·홍보'};
  const statusLabels={completed:'완료',in_progress:'진행중',planned:'예정',waiting:'회신·대기'};
  const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=String(text);return node};
  async function api(pathname,options={}){
    const headers={...(options.headers||{})};const auth=token();if(auth)headers.authorization='Bearer '+auth;if(options.body&&!headers['content-type'])headers['content-type']='application/json';
    const response=await fetch(pathname,{...options,headers,cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||data.code||('http_'+response.status));return data;
  }
  function parseEvidence(value){
    return String(value||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).slice(0,12).map(line=>{const [label,...rest]=line.split('|');return{label:label.trim().slice(0,120),url:rest.join('|').trim().slice(0,600)}}).filter(item=>item.label);
  }
  function evidenceText(items){return (Array.isArray(items)?items:[]).map(item=>item.url?(item.label+'|'+item.url):item.label).join('\n')}
  function organizations(value){return String(value||'').split(',').map(v=>v.trim()).filter(Boolean).slice(0,20)}
  function resetRecord(){recordForm.reset();recordForm.elements.recordId.value='';recordForm.elements.occurredOn.value=new Date().toISOString().slice(0,10);result.textContent=''}
  function fillRecord(item){
    recordForm.elements.recordId.value=item.id||'';
    recordForm.elements.occurredOn.value=item.occurredOn||'';
    recordForm.elements.status.value=item.status||'completed';
    recordForm.elements.category.value=item.category||'administration';
    recordForm.elements.visibility.value=item.visibility||'public';
    recordForm.elements.title.value=item.title||'';
    recordForm.elements.summary.value=item.summary||'';
    recordForm.elements.organizations.value=(item.organizations||[]).join(', ');
    recordForm.elements.place.value=item.place||'';
    recordForm.elements.evidence.value=evidenceText(item.evidence);
    recordForm.elements.nextAction.value=item.nextAction||'';
    scrollTo({top:recordForm.getBoundingClientRect().top+scrollY-90,behavior:'smooth'});
  }
  function render(data){
    const project=data.project||{};
    projectForm.elements.phase.value=project.phase||'';
    projectForm.elements.statusText.value=project.statusText||'';
    projectForm.elements.nextStep.value=project.nextStep||'';
    list.replaceChildren();
    for(const item of data.records||[]){
      const row=el('article','record-row');
      const top=el('div','record-row__top');top.append(el('strong','',item.title),el('span','',item.occurredOn+' · '+(item.visibility==='public'?'공개':item.visibility==='private'?'비공개':'보관')));
      row.append(top);
      row.append(el('p','',[categoryLabels[item.category]||item.category,statusLabels[item.status]||item.status,item.place].filter(Boolean).join(' · ')));
      if(item.summary)row.append(el('p','',item.summary));
      const actions=el('div','record-actions');
      const edit=el('button','mini','수정');edit.type='button';edit.addEventListener('click',()=>fillRecord(item));
      const archive=el('button','mini danger','보관');archive.type='button';archive.disabled=item.visibility==='archived';archive.addEventListener('click',async()=>{if(!confirm('이 기록을 보관처리하시겠습니까? 공개화면에서는 숨겨지고 감사이력은 유지됩니다.'))return;try{await api('/api/local-operations/cheonggye/projects/forest/actions',{method:'POST',body:JSON.stringify({action:'archive_record',recordId:item.id})});await load()}catch(error){result.textContent=error.message}});
      actions.append(edit,archive);row.append(actions);list.append(row);
    }
    if(!list.children.length)list.append(el('div','loading','등록된 이력이 없습니다.'));
  }
  async function load(){const data=await api('/api/local-operations/cheonggye/projects/forest/admin');render(data);return data}
  recordForm.addEventListener('submit',async event=>{
    event.preventDefault();result.textContent='저장 중…';
    const f=recordForm.elements;const recordId=Number(f.recordId.value||0);
    const payload={action:recordId?'update_record':'create_record',recordId,occurredOn:f.occurredOn.value,status:f.status.value,category:f.category.value,visibility:f.visibility.value,title:f.title.value,summary:f.summary.value,organizations:organizations(f.organizations.value),place:f.place.value,evidence:parseEvidence(f.evidence.value),nextAction:f.nextAction.value};
    try{await api('/api/local-operations/cheonggye/projects/forest/actions',{method:'POST',body:JSON.stringify(payload)});result.textContent='저장되었습니다.';resetRecord();await load()}catch(error){result.textContent=error.message}
  });
  projectForm.addEventListener('submit',async event=>{
    event.preventDefault();projectResult.textContent='저장 중…';const f=projectForm.elements;
    try{await api('/api/local-operations/cheonggye/projects/forest/actions',{method:'POST',body:JSON.stringify({action:'update_project',phase:f.phase.value,statusText:f.statusText.value,nextStep:f.nextStep.value})});projectResult.textContent='저장되었습니다.';await load()}catch(error){projectResult.textContent=error.message}
  });
  resetButton.addEventListener('click',resetRecord);
  function ready(event){
    const access=event?.detail||root.__EKODI_REGION_ACCESS__;const capabilities=new Set(access?.capabilities||[]);
    if(!(access?.platform||capabilities.has('*')||capabilities.has('tenant.operations.manage'))){host.hidden=true;return}
    host.hidden=false;resetRecord();load().catch(error=>{list.replaceChildren(el('div','loading',error.message))});
    loadParcels().catch(error=>{parcelList.replaceChildren(el('div','loading',error.message))});
  }
  // ── 관리자 상단 탭
  const adminTabs=[...host.querySelectorAll('[data-forest-admin-tab]')];
  const adminPanels=[...host.querySelectorAll('[data-forest-admin-panel]')];
  function showAdminTab(key){
    if(!adminPanels.some(panel=>panel.dataset.forestAdminPanel===key))key='dashboard';
    for(const tab of adminTabs)tab.setAttribute('aria-selected',String(tab.dataset.forestAdminTab===key));
    for(const panel of adminPanels)panel.hidden=panel.dataset.forestAdminPanel!==key;
  }
  for(const tab of adminTabs)tab.addEventListener('click',event=>{event.preventDefault();history.replaceState(null,'','#'+tab.dataset.forestAdminTab);showAdminTab(tab.dataset.forestAdminTab)});
  showAdminTab(location.hash.slice(1)||'dashboard');
  // ── 후보지 관리
  const parcelForm=host.querySelector('[data-forest-parcel-form]');
  const parcelList=host.querySelector('[data-forest-admin-parcels]');
  const parcelResult=host.querySelector('[data-forest-parcel-result]');
  const dashboard=host.querySelector('[data-forest-admin-dashboard]');
  const verification=host.querySelector('[data-forest-admin-verification]');
  const weightsForm=host.querySelector('[data-forest-weights-form]');
  const weightsResult=host.querySelector('[data-forest-weights-result]');
  const factLabels={confirmed:'확인됨',notice:'고시값(재검증 전)',estimated:'추정',unverified:'확인필요'};
  const visibilityLabels={public:'공개',private:'비공개',archived:'보관'};
  let parcelCache=[];
  const PARCEL_FIELDS=['pnu','pnuStatus','ownership','ownershipStatus','areaSqm','areaStatus','schoolIncludedSqm','developableSqm','landCategory','managingAgency','zoning','mountainClass','access','slope','vegetation','graves','negotiation','estimatedCost','surveyor','verifiedOn','boundarySource','boundaryUpdatedOn','note'];
  function fillParcel(item){
    const f=parcelForm.elements;f.parcelId.value=item.id;f.lot.value=item.lot||'';
    for(const key of PARCEL_FIELDS)if(f[key])f[key].value=item[key]??'';
    f.geometry.value=item.geometry?JSON.stringify(item.geometry):'';f.evidence.value=evidenceText(item.evidence);
    showAdminTab('parcels');parcelForm.scrollIntoView({behavior:'smooth'});
  }
  function renderParcels(data){
    parcelCache=data.parcels||[];
    parcelList.replaceChildren();verification.replaceChildren();dashboard.replaceChildren();
    const summary=data.summary||{};
    dashboard.append(el('p','','등록 필지 '+(summary.total??0)+'건 · 공식 경계 '+(summary.withBoundary??0)+'필지 · 경계 미확인 '+(summary.withoutBoundary??0)+'필지 · 저장소 '+(data.storage==='database'?'DB':'코드 기준값(마이그레이션 적용 전)')));
    for(const o of summary.byOwnership||[])dashboard.append(el('p','',o.label+' '+o.count+'필지 · '+Number(o.areaSqm||0).toLocaleString('ko-KR')+'㎡'+(o.areaUnknown?' (+면적 미확인 '+o.areaUnknown+'건)':'')));
    for(const item of parcelCache){
      const row=el('article','record-row');
      const top=el('div','record-row__top');top.append(el('strong','','도림리 '+item.lot),el('span','',visibilityLabels[item.visibility]||item.visibility));row.append(top);
      row.append(el('p','',[(data.ownershipClasses||[]).find(c=>c.id===item.ownership)?.label,item.areaSqm!=null?Number(item.areaSqm).toLocaleString('ko-KR')+'㎡':'면적 확인필요',item.geometry?'공식 경계':'경계 미확인',item.evaluation?.status==='scored'?'평가 '+item.evaluation.total+'점':'평가 보류'].filter(Boolean).join(' · ')));
      const actions=el('div','record-actions');
      const edit=el('button','mini','수정');edit.type='button';edit.addEventListener('click',()=>fillParcel(item));actions.append(edit);
      for(const vis of ['public','private','archived']){if(vis===item.visibility)continue;const b=el('button','mini'+(vis==='archived'?' danger':''),visibilityLabels[vis]+' 전환');b.type='button';b.addEventListener('click',async()=>{if(!confirm('도림리 '+item.lot+'을(를) '+visibilityLabels[vis]+' 상태로 전환할까요? 감사이력에 기록됩니다.'))return;try{await api('/api/local-operations/cheonggye/projects/forest/parcels/actions',{method:'POST',body:JSON.stringify({action:'set_parcel_visibility',parcelId:item.id,lot:item.lot,visibility:vis})});await loadParcels()}catch(error){parcelResult.textContent=error.message}});actions.append(b)}
      row.append(actions);parcelList.append(row);
      const v=el('article','record-row');v.append(el('strong','','도림리 '+item.lot));
      v.append(el('p','','PNU '+(item.pnu||'없음')+' ['+(factLabels[item.pnuStatus]||'확인필요')+'] · 소유 ['+(factLabels[item.ownershipStatus]||'확인필요')+'] · 면적 ['+(factLabels[item.areaStatus]||'확인필요')+'] · 최종 검증일 '+(item.verifiedOn||'미검증')));
      verification.append(v);
    }
    if(data.weights&&weightsForm)for(const [key,value] of Object.entries(data.weights))if(weightsForm.elements[key])weightsForm.elements[key].value=value;
  }
  async function loadParcels(){const data=await api('/api/local-operations/cheonggye/projects/forest/parcels/admin');renderParcels(data);return data}
  parcelForm?.addEventListener('submit',async event=>{
    event.preventDefault();parcelResult.textContent='저장 중…';const f=parcelForm.elements;
    const parcel={};for(const key of PARCEL_FIELDS){if(!f[key])continue;const v=f[key].value.trim();if(v!=='')parcel[key]=v}
    if(f.geometry.value.trim()){try{parcel.geometry=JSON.parse(f.geometry.value)}catch{parcelResult.textContent='경계 GeoJSON 형식이 올바르지 않습니다.';return}}
    const evidence=parseEvidence(f.evidence.value);if(evidence.length)parcel.evidence=evidence;
    try{await api('/api/local-operations/cheonggye/projects/forest/parcels/actions',{method:'POST',body:JSON.stringify({action:'upsert_parcel',parcelId:f.parcelId.value.trim(),lot:f.lot.value.trim(),parcel})});parcelResult.textContent='저장되었습니다. 저장 후 다시 불러온 값을 확인하세요.';await loadParcels()}catch(error){parcelResult.textContent=error.message}
  });
  host.querySelector('[data-forest-parcel-reset]')?.addEventListener('click',()=>{parcelForm.reset();parcelResult.textContent=''});
  weightsForm?.addEventListener('submit',async event=>{
    event.preventDefault();const weights={};for(const input of weightsForm.querySelectorAll('input[type=number]'))weights[input.name]=Number(input.value);
    const total=Object.values(weights).reduce((a,b)=>a+b,0);if(total!==100){weightsResult.textContent='합계가 '+total+'점입니다. 100점으로 맞춰 주세요.';return}
    try{await api('/api/local-operations/cheonggye/projects/forest/parcels/actions',{method:'POST',body:JSON.stringify({action:'update_weights',weights})});weightsResult.textContent='저장되었습니다.';await loadParcels()}catch(error){weightsResult.textContent=error.message}
  });
  document.addEventListener('ekodi:region-access-ready',ready,{once:true});if(root.__EKODI_REGION_ACCESS__)ready({detail:root.__EKODI_REGION_ACCESS__});
}
export function localRegionForestAdminScript(){
  return new Response('(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n('+clientMain.toString()+')();})();',{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
}
