const cfg=window.EKODI_MANAGEMENT_CONFIG||{};
const SESSION_KEY='ekodi-management-session';
const SELECTION_KEY='ekodi-management-selection-v1';
const $=id=>document.getElementById(id);
const state={session:null,catalog:[],selection:null,spaces:[],spacesRequest:0,selectedWorkspace:null,managementView:'spaces',siteDiagnosis:null,siteDiagnosisEpoch:0,siteAiCollaboration:null,siteAiCollaborationEpoch:0};

const CENTRAL_SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token',SSO_SUPPRESS_KEY='ekodi-management-sso-suppress-v1';
// 중앙 EKODI 로그인(같은 ekodi.kr 출처의 Supabase 세션)을 이어받아 다시 로그인하지 않는다. 이 탭에서 로그아웃한 경우에만 이어받지 않는다.
function centralSession(){try{if(sessionStorage.getItem(SSO_SUPPRESS_KEY)==='1')return null}catch{}try{const raw=JSON.parse(localStorage.getItem(CENTRAL_SESSION_KEY)||'null');const d=raw?.currentSession||raw;if(!d?.access_token||!d?.refresh_token||!d?.user?.id)return null;const expiresIn=Number(d.expires_in||3600);return{accessToken:d.access_token,refreshToken:d.refresh_token,expiresIn,expiresAt:Number(d.expires_at||0)||Math.floor(Date.now()/1000)+expiresIn,user:{id:d.user.id,email:d.user.email||''},source:'central'}}catch{return null}}
function writeCentralSession(v){if(v?.source!=='central')return;try{const prev=JSON.parse(localStorage.getItem(CENTRAL_SESSION_KEY)||'null')||{};localStorage.setItem(CENTRAL_SESSION_KEY,JSON.stringify({...prev,access_token:v.accessToken,refresh_token:v.refreshToken,expires_at:v.expiresAt,expires_in:v.expiresIn,token_type:'bearer',user:prev.user||v.user}))}catch{}}
function suppressCentralSession(){try{sessionStorage.setItem(SSO_SUPPRESS_KEY,'1')}catch{}}
function allowCentralSession(){try{sessionStorage.removeItem(SSO_SUPPRESS_KEY)}catch{}}
function storedSession(){
  const fresh=value=>Boolean(value?.accessToken&&value?.refreshToken&&value?.user?.id&&Number(value.expiresAt||0)>Math.floor(Date.now()/1000)+30);
  try{
    const value=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');
    if(fresh(value)&&value.source!=='central')return value;
  }catch{}
  sessionStorage.removeItem(SESSION_KEY);
  const central=centralSession();
  return fresh(central)?central:null;
}
function activeSession(){return Boolean(state.session?.accessToken&&state.session?.user?.id&&Number(state.session?.expiresAt||0)>Math.floor(Date.now()/1000)+30)}
// A still-open member page must not retain prior tenant information after token expiry.
// The 30-second buffer matches activeSession() and avoids making nearly expired API calls.
let sessionExpiryTimer=null;
function cancelSessionExpiryTimer(){
  if(sessionExpiryTimer!==null&&typeof clearTimeout==='function')clearTimeout(sessionExpiryTimer);
  sessionExpiryTimer=null;
}
function sessionExpiredWhileOpen(){
  if(!state.session||activeSession())return false;
  clearSession();
  return true;
}
function watchSessionExpiry(){
  cancelSessionExpiryTimer();
  if(sessionExpiredWhileOpen()||!state.session||typeof setTimeout!=='function')return;
  const remaining=Math.max(0,(Number(state.session.expiresAt)-30)*1000-Date.now());
  const currentToken=state.session.accessToken,currentUser=state.session.user.id;
  const id=setTimeout(()=>{
    // A cancelled callback may race with account rotation. Never clear the new
    // account's timer registration from an obsolete callback.
    if(sessionExpiryTimer!==id)return;
    sessionExpiryTimer=null;
    if(state.session?.accessToken!==currentToken||state.session?.user?.id!==currentUser)return;
    if(!sessionExpiredWhileOpen())watchSessionExpiry();
  },Math.min(remaining,2147480000));
  sessionExpiryTimer=id;
}
function selectionKey(){return activeSession()?`${SELECTION_KEY}:${state.session.user.id}`:null}
function saveSession(value){cancelSessionExpiryTimer();clearSpaces();resetRequestRouting();state.session=value;state.selection=null;state.managementView='spaces';sessionStorage.setItem(SESSION_KEY,JSON.stringify(value));renderIdentity();watchSessionExpiry();if(state.catalog.length)renderMemberPicker()}
function clearSession(){cancelSessionExpiryTimer();state.session=null;state.selection=null;state.managementView='spaces';clearSpaces();resetRequestRouting();$('memberModuleLinks').replaceChildren();sessionStorage.removeItem(SESSION_KEY);renderIdentity()}
function storedSelection(){
  const fallback={workspaceKind:'person',modules:['chief','marketing']};
  const key=selectionKey();
  if(!key)return fallback;
  try{
    const value=JSON.parse(localStorage.getItem(key)||'null');
    if(value&&typeof value.workspaceKind==='string'&&Array.isArray(value.modules)){
      const kind=value.workspaceKind==='organization'?'institution':value.workspaceKind;
      const workspaceKind=['person','business','institution','community','project','franchise'].includes(kind)?kind:'person';
      return {workspaceKind,modules:value.modules.filter(id=>typeof id==='string'&&id.length<=48)};
    }
  }catch{}
  return fallback;
}
function authUrl(){
  const canonical=new URL('https://ekodi.kr/auth/');
  canonical.searchParams.set('site','management');
  const source=new URL(location.href);
  source.hash='';
  const valid=source.protocol==='https:'&&source.hostname==='ekodi.kr'&&(source.pathname==='/management'||source.pathname.startsWith('/management/'));
  canonical.searchParams.set('return_to',valid?source.href:'https://ekodi.kr/management/');
  return canonical.href;
}
// Workbench views are presentation-only. No workspace, subscription or authorization is mutated.
const MANAGEMENT_VIEWS=Object.freeze([
  {key:'spaces',tab:'viewSpaces',panel:'memberSpacePanel'},
  {key:'ai',tab:'viewAi',panel:'memberAiPanel'},
  {key:'growth',tab:'viewGrowth',panel:'growthManagement'},
  {key:'assistant',tab:'viewAssistant',panel:'chiefCard'}
]);
function setManagementView(key){
  if(!activeSession())return;
  const selected=MANAGEMENT_VIEWS.some(view=>view.key===key)?key:'spaces';
  state.managementView=selected;
  const grid=$('memberPanelGrid');
  if(grid)grid.hidden=selected!=='spaces'&&selected!=='ai';
  for(const view of MANAGEMENT_VIEWS){
    const active=view.key===selected,tab=$(view.tab),panel=$(view.panel);
    if(panel)panel.hidden=!active;
    if(tab){
      // The real HTML tab is an Element; tolerate minimal legacy DOM test doubles.
      if(typeof tab.setAttribute==='function')tab.setAttribute('aria-selected',active?'true':'false');
      tab.tabIndex=active?0:-1;
    }
  }
}
// Decision guide uses verified membership and selected-module state only.
function renderNextAction(mode='ready'){
  const text=$('workbenchNextText'),button=$('workbenchNextButton');
  if(!text||!button)return;
  button.disabled=false;
  if(!activeSession()){
    text.textContent='로그인 후 중앙에서 확인된 운영 공간을 선택할 수 있습니다.';
    button.textContent='운영 공간 확인';button.dataset.view='spaces';return;
  }
  if(mode==='checking'){
    text.textContent='운영 공간 소속과 역할을 다시 확인하고 있습니다. 이전 공간의 결과는 표시하지 않습니다.';
    button.textContent='확인 중';button.dataset.view='spaces';button.disabled=true;return;
  }
  if(mode==='unavailable'){
    text.textContent='권한 확인을 완료하지 못했습니다. 운영 공간에서 새로고침하여 다시 확인하세요.';
    button.textContent='운영 공간 확인';button.dataset.view='spaces';return;
  }
  const space=selectedVerifiedWorkspace();
  if(!space){
    text.textContent='먼저 중앙에서 확인된 운영 공간을 선택하세요. 선택만으로 권한은 변경되지 않습니다.';
    button.textContent='운영 공간 확인';button.dataset.view='spaces';return;
  }
  if(!new Set(state.selection?.modules||[]).has('growth')){
    text.textContent=space.name+'의 성장·운영 상태를 살펴보려면 필요한 전문 AI를 먼저 선택하세요.';
    button.textContent='전문 AI 선택';button.dataset.view='ai';return;
  }
  text.textContent=space.name+'의 공식 연결 상태를 확인할 수 있습니다. 실적은 직접 조회하고 출처를 확인한 뒤 판단하세요.';
  button.textContent='성장 흐름 확인';button.dataset.view='growth';
}
function moveManagementView(event,key){
  const index=MANAGEMENT_VIEWS.findIndex(view=>view.key===key);
  if(index<0)return;
  let next=index;
  if(event.key==='ArrowRight')next=(index+1)%MANAGEMENT_VIEWS.length;
  else if(event.key==='ArrowLeft')next=(index+MANAGEMENT_VIEWS.length-1)%MANAGEMENT_VIEWS.length;
  else if(event.key==='Home')next=0;
  else if(event.key==='End')next=MANAGEMENT_VIEWS.length-1;
  else return;
  event.preventDefault();
  setManagementView(MANAGEMENT_VIEWS[next].key);
  $(MANAGEMENT_VIEWS[next].tab).focus?.();
}
function renderIdentity(){
  const member=activeSession();document.body.dataset.member=member?'1':'0';$('memberApp').hidden=!member;
  // EKODI common Shell owns header account actions; member body owns logout.
  const start=document.querySelector('.cta-row .button');if(start)start.href=authUrl();
  if(member){
    $('memberMeta').textContent=`에코디 회원 · ${state.session?.user?.email||'회원'} · 기능 선택형`;
    setManagementView(state.managementView);
  }else if($('workbenchScope'))$('workbenchScope').textContent='현재 공간 미선택';
}
function clearSpaces(){
  resetSiteDiagnosis();
  state.spacesRequest+=1;
  state.spaces=[];
  state.selectedWorkspace=null;
  if($('workbenchScope'))$('workbenchScope').textContent='현재 공간 미선택';
  renderNextAction();
  $('verifiedSpacesList').replaceChildren();
  $('selectedWorkspaceStatus').textContent='현재 작업 공간을 선택하지 않았습니다.';
  $('spacesStatus').textContent='로그인 후 내 운영 공간을 확인할 수 있습니다.';
  renderGrowthWorkspace();
  renderSiteDiagnosis();
}
function validSpaceUrl(slug){
  if(typeof slug!=='string'||!(/^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(slug)))return null;
  return `https://ekodi.kr/${slug}`;
}
function storeSummaryIsValid(data,space){
  const metrics=data?.summary;
  return Boolean(data?.dataPolicy==='verified-read-only'
    &&data?.workspace?.id===space.id&&data?.workspace?.slug===space.slug
    &&data?.workspace?.kind==='store'&&metrics
    &&['canonicalMenuCount','platformListingCount','connectedChannelCount']
      .every(key=>Number.isSafeInteger(metrics[key])&&metrics[key]>=0)
    &&typeof metrics.orderEnabled==='boolean');
}
function buildStoreReadinessChecks(summary){
  const checks=[];
  if(summary.canonicalMenuCount===0)checks.push('메뉴 원본이 0개로 조회됩니다. 공식 매장 메뉴의 등록·동기화 상태를 확인하세요.');
  if(summary.canonicalMenuCount===0&&summary.platformListingCount>0)checks.push('판매채널 등록 항목이 있으나 공식 메뉴 원본이 0개입니다. 원본 데이터 연결·동기화를 확인하세요.');
  if(summary.connectedChannelCount===0)checks.push('연결된 판매채널이 0개로 조회됩니다. 실제 채널 사용 여부와 연결 상태를 확인하세요.');
  if(summary.canonicalMenuCount>0&&summary.platformListingCount===0)checks.push('메뉴 원본은 있으나 판매채널 등록 항목이 0개로 조회됩니다. 채널 등록 상태를 확인하세요.');
  if(!summary.orderEnabled)checks.push('주문 기능이 비활성으로 조회됩니다. 실제 운영 방식에 맞는 설정인지 확인하세요.');
  if(!checks.length)checks.push('기초 운영 지표가 확인됐습니다. 매출·재고·주문의 실적 분석은 해당 원본 데이터가 연결된 후에 판단해야 합니다.');
  return checks;
}
function renderStoreReadiness(summary){
  const section=document.createElement('div');section.className='store-readiness';
  const heading=document.createElement('strong');heading.textContent='경영비서AI · 기초 운영 점검';
  const list=document.createElement('ul');
  for(const message of buildStoreReadinessChecks(summary)){
    const item=document.createElement('li');item.textContent=message;list.append(item);
  }
  const note=document.createElement('p');note.className='note';note.textContent='확인된 KPI 4개에 대한 규칙 기반 안내입니다. 매출 예측, 주문·가격 변경 또는 자동 업무 실행은 하지 않습니다.';
  section.append(heading,list,note);
  return section;
}
function storeKpiRow(label,value){
  const cell=document.createElement('div');cell.className='store-kpi-cell';
  const term=document.createElement('dt');term.textContent=label;
  const amount=document.createElement('dd');amount.textContent=String(value);
  cell.append(term,amount);return cell;
}
const STORE_OPERATION_SECTIONS=Object.freeze([
  {id:'menu',label:'메뉴'},
  {id:'channels',label:'판매채널'},
  {id:'orders',label:'주문'},
  {id:'customers',label:'고객'},
  {id:'sales',label:'매출'},
  {id:'inventory',label:'재고'},
  {id:'settlement',label:'정산'}
]);
function validStoreOperations(value){
  if(!value||value.status!=='verified-read-only')return false;
  for(const [group,maximum] of [['menu',40],['channels',24]]){
    const record=value[group];
    if(!record||!Number.isSafeInteger(record.total)||record.total<0
      ||!Number.isSafeInteger(record.shown)||record.shown<0||record.shown>maximum
      ||record.shown>record.total||!Array.isArray(record.items)
      ||record.items.length!==record.shown)return false;
  }
  return value.menu.items.every(item=>typeof item?.name==='string'&&item.name.length>0
    &&item.name.length<=100&&typeof item.category==='string'
    &&(item.basePrice===null||(typeof item.basePrice==='number'&&Number.isFinite(item.basePrice)&&item.basePrice>=0))
    &&typeof item.availability==='string')
    &&value.channels.items.every(item=>typeof item?.provider==='string'&&item.provider.length>0
      &&item.provider.length<=50&&typeof item.name==='string'&&typeof item.connectionStatus==='string');
}
function storeOperationItem(primary,secondary){
  const item=document.createElement('li');
  const title=document.createElement('strong');title.textContent=primary;
  const note=document.createElement('span');note.textContent=secondary;
  item.append(title,note);return item;
}
const FINANCIAL_SECTION_IDS=new Set(['orders','customers','sales','settlement']);
const FINANCIAL_READ_ROLES=new Set(['store_owner','tenant_admin','platform_admin']);
function validBusinessAggregate(data,space){
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  const money=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1e13;
  if(!data||data.dataPolicy!=='verified-business-aggregate-read-only'
    ||data.workspace?.id!==space.id||data.workspace?.slug!==space.slug
    ||data.workspace?.kind!=='store'||data.timezone!=='Asia/Seoul'
    ||data.coverage!=='ekodi-recorded-completed-orders-only'
    ||data.source!=='business_os_store_admin_snapshot'
    ||typeof data.asOf!=='string'||!Number.isFinite(Date.parse(data.asOf))
    ||!count(data.orders?.completedCount)||!money(data.orders?.averageTicket)
    ||!money(data.sales?.recordedCompletedSales)
    ||!count(data.customers?.identifiedToday)||!count(data.customers?.newFromBaseOrders)
    ||data.customers.newFromBaseOrders>data.customers.identifiedToday
    ||!['internal-aggregate','not-connected'].includes(data.settlement?.status))return false;
  if(data.settlement.status==='internal-aggregate'
    &&!['cashIn','cashOut','costTotal'].every(key=>money(data.settlement[key])))return false;
  return true;
}
function renderBusinessAggregate(body,sectionId,data){
  const stamp=document.createElement('p');stamp.textContent=
    '조회 기준: '+new Date(data.asOf).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 한국시간';
  body.append(stamp);
  const grid=document.createElement('dl');grid.className='store-kpi-grid';
  let disclaimer='';
  const format=n=>n.toLocaleString('ko-KR')+'원';
  if(sectionId==='orders'){
    grid.append(storeKpiRow('오늘 기록된 완료 주문',data.orders.completedCount+'건'),
      storeKpiRow('완료 주문 평균 결제액',format(data.orders.averageTicket)));
    disclaimer='에코디 시스템에 기록된 완료 주문만 집계합니다. 배달앱·POS의 모든 주문을 포함한다고 보장하지 않습니다.';
  }else if(sectionId==='sales'){
    grid.append(storeKpiRow('오늘 기록된 완료 주문액',format(data.sales.recordedCompletedSales)));
    disclaimer='에코디가 수집한 완료 주문의 합계이며, 전체 사업 매출이나 은행 입금액이 아닙니다.';
  }else if(sectionId==='customers'){
    grid.append(storeKpiRow('오늘 식별 가능한 주문 고객',data.customers.identifiedToday+'명'),
      storeKpiRow('오늘 첫 주문으로 기록된 고객',data.customers.newFromBaseOrders+'명'));
    disclaimer='기본 주문에 식별정보가 기록된 고객만 포함합니다. 외부 플랫폼 고객 전체를 나타내지 않습니다.';
  }else if(data.settlement.status==='internal-aggregate'){
    grid.append(storeKpiRow('내부 집계 현금수입',format(data.settlement.cashIn)),
      storeKpiRow('내부 집계 현금지출',format(data.settlement.cashOut)),
      storeKpiRow('내부 집계 비용',format(data.settlement.costTotal)));
    disclaimer='에코디에 등록된 일별 내부 재무 집계입니다. 은행 입금·PG 정산 검증 자료가 아닙니다.';
  }else{
    const note=document.createElement('p');note.textContent='공식 내부 일별 재무 집계가 연결되지 않았습니다. 0원으로 간주하지 않습니다.';
    body.append(note);return;
  }
  body.append(grid);
  const note=document.createElement('p');note.className='note';note.textContent=disclaimer;body.append(note);
}
function renderStoreOperations(operations,space,stillCurrent){
  const section=document.createElement('section');section.className='store-operations';
  const heading=document.createElement('strong');heading.textContent='매장 운영 상세 · 공식 원본';
  const tabs=document.createElement('div');tabs.className='store-operation-tabs';
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label','운영 항목 선택');
  const body=document.createElement('div');body.className='store-operation-body';
  const valid=validStoreOperations(operations);
  const buttons=[];
  const aggregate={status:'idle',data:null};
  let activeSection='menu';
  const show=sectionId=>{
    activeSection=sectionId;
    for(const button of buttons)button.setAttribute('aria-pressed',button.dataset.section===sectionId?'true':'false');
    body.replaceChildren();
    const header=document.createElement('strong');header.textContent=STORE_OPERATION_SECTIONS.find(item=>item.id===sectionId).label;
    body.append(header);
    if(FINANCIAL_SECTION_IDS.has(sectionId)){
      const notice=document.createElement('p');
      if(!FINANCIAL_READ_ROLES.has(space.role)){
        notice.textContent='이 집계는 매장 소유자 또는 기관 관리자 권한이 필요합니다.';
        body.append(notice);return;
      }
      if(aggregate.status==='idle'){
        aggregate.status='loading';
        void loadBusinessAggregate();
      }
      if(aggregate.status==='loading'){
        notice.textContent='공식 완료 주문·경영 집계를 확인하고 있습니다.';
        body.append(notice);return;
      }
      if(aggregate.status==='forbidden'){
        notice.textContent='현재 계정은 이 매장의 집계 조회 권한이 없습니다.';
        body.append(notice);return;
      }
      if(aggregate.status!=='ready'){
        notice.textContent='공식 경영 집계를 확인할 수 없습니다. 0건 또는 0원으로 간주하지 않습니다.';
        body.append(notice);return;
      }
      renderBusinessAggregate(body,sectionId,aggregate.data);return;
    }
    if(['menu','channels'].includes(sectionId)){
      if(!valid){
        const note=document.createElement('p');note.textContent='공식 운영 데이터의 상세 목록을 확인할 수 없습니다. 현재 숫자를 0건으로 판단하지 않습니다.';body.append(note);return;
      }
      const record=operations[sectionId];
      const count=document.createElement('p');
      count.textContent=`원본 ${record.total}건 · 표시 ${record.shown}건`;
      body.append(count);
      if(record.items.length===0){const empty=document.createElement('p');empty.textContent='공식 원본에 등록된 항목이 없습니다.';body.append(empty);return}
      const list=document.createElement('ul');list.className='store-operation-list';
      for(const item of record.items){
        if(sectionId==='menu'){
          const price=item.basePrice===null?'가격 미확인':`${item.basePrice.toLocaleString('ko-KR')}원`;
          list.append(storeOperationItem(item.name,[item.category||'분류 미확인',price,item.availability||'판매 상태 미확인'].join(' · ')));
        }else list.append(storeOperationItem(item.name||item.provider,[item.provider,item.connectionStatus||'연결 상태 미확인'].join(' · ')));
      }
      body.append(list);
      if(record.total>record.shown){const note=document.createElement('p');note.textContent='목록 일부만 표시했습니다. 공식 운영 공간에서 전체 항목을 확인해 주세요.';body.append(note)}
      return;
    }
    const notice=document.createElement('p');notice.textContent='현재 이 경영플랫폼에 검증된 해당 항목의 실적 원본이 연결되지 않았습니다. 0건 또는 0원으로 표시하지 않습니다.';
    body.append(notice);
  };
  async function loadBusinessAggregate(){
    if(!stillCurrent())return;
    const token=state.session?.accessToken;
    if(!token){aggregate.status='unavailable';return}
    try{
      const path='/api/store-business-summary?slug='+encodeURIComponent(space.slug);
      const response=await fetch(path,{method:'GET',headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store'});
      if(!stillCurrent())return;
      if(response.status===401){clearSession();return}
      if(response.status===403){aggregate.status='forbidden';}
      else if(!response.ok){aggregate.status='unavailable';}
      else{
        const data=await response.json();
        if(!stillCurrent())return;
        aggregate.data=validBusinessAggregate(data,space)?data:null;
        aggregate.status=aggregate.data?'ready':'unavailable';
      }
    }catch{
      if(!stillCurrent())return;
      aggregate.status='unavailable';
    }
    if(stillCurrent()&&FINANCIAL_SECTION_IDS.has(activeSection))show(activeSection);
  }
  for(const item of STORE_OPERATION_SECTIONS){
    const button=document.createElement('button');button.type='button';button.className='store-operation-tab';
    button.dataset.section=item.id;button.textContent=item.label;
    button.addEventListener('click',()=>show(item.id));tabs.append(button);buttons.push(button);
  }
  const note=document.createElement('p');note.className='note';note.textContent='매장 회원 권한으로 조회된 읽기 전용 정보입니다. 주문·가격·재고·정산을 변경하지 않습니다.';
  section.append(heading,tabs,body,note);
  show('menu');return section;
}
async function loadStoreSummary(space,host,button){
  if(!activeSession()||space.kind!=='store'||!validSpaceUrl(space.slug))return;
  const token=state.session.accessToken,userId=state.session.user.id,epoch=state.spacesRequest;
  if(!state.spaces.some(item=>item.id===space.id&&item.slug===space.slug&&item.kind==='store'))return;
  button.disabled=true;host.replaceChildren();host.textContent='매장 운영현황을 확인하고 있습니다.';
  const stillCurrent=()=>activeSession()&&state.session.accessToken===token
    &&state.session.user.id===userId&&epoch===state.spacesRequest
    &&state.spaces.some(item=>item.id===space.id&&item.slug===space.slug&&item.kind==='store');
  try{
    const path='/api/store-summary?slug='+encodeURIComponent(space.slug);
    const response=await fetch(path,{method:'GET',headers:{authorization:`Bearer ${token}`,accept:'application/json'},cache:'no-store'});
    if(!stillCurrent())return;
    if(response.status===401){clearSession();return}
    if(!response.ok)throw new Error('store_kpi_'+response.status);
    const data=await response.json();
    if(!stillCurrent())return;
    if(!storeSummaryIsValid(data,space))throw new Error('invalid_store_kpi_projection');
    const grid=document.createElement('dl');grid.className='store-kpi-grid';
    grid.append(
      storeKpiRow('메뉴 원본',data.summary.canonicalMenuCount),
      storeKpiRow('판매채널 등록',data.summary.platformListingCount),
      storeKpiRow('연결 채널',data.summary.connectedChannelCount),
      storeKpiRow('주문 설정',data.summary.orderEnabled?'활성':'비활성')
    );
    host.replaceChildren(grid,renderStoreReadiness(data.summary),renderStoreOperations(data.operations,space,stillCurrent));
  }catch(error){
    if(!stillCurrent())return;
    host.replaceChildren();host.textContent='운영현황을 확인할 수 없습니다. 잠시 후 다시 조회해 주세요.';
    console.error('management store read-only summary',error);
  }finally{if(stillCurrent())button.disabled=false}
}
function selectedVerifiedWorkspace(){
  if(!activeSession()||!state.selectedWorkspace)return null;
  return state.spaces.find(space=>space.id===state.selectedWorkspace.id
    &&space.slug===state.selectedWorkspace.slug&&space.status==='active')||null;
}
// Site-by-site diagnosis: a bounded, evidence-based draft for ONE centrally verified
// workspace. Absence of a source is unknown, not zero or an operational failure.
function siteDiagnosisKey(space){
  return space?[space.id,space.slug,space.kind,space.role].join('|'):'';
}
function resetSiteDiagnosis(){
  state.siteDiagnosisEpoch+=1;
  state.siteDiagnosis=null;
  state.siteAiCollaborationEpoch+=1;
  state.siteAiCollaboration=null;
}
// Site-AI status is the existing SITE-AI-DESK-001 server-authorized read-only
// endpoint. It confirms Desk policy/proposals, NEVER actual agent heartbeat/liveness.
const SITE_AI_DESK_CONTRACT='EKODI-SITE-AI-DESK-001';
const SITE_AI_STATES=new Set(['proposed','applying','applied','rejected','rolled_back','escalated','central_approved','central_rejected','expired','failed']);
function verifiedSiteAiDeskStatus(data,space){
  if(!data||data.ok!==true||data.policyId!==SITE_AI_DESK_CONTRACT||data.siteKey!==space.slug
    ||typeof data.enabled!=='boolean'||!Array.isArray(data.proposals)||!Array.isArray(data.changeRequests))return null;
  const proposals=data.proposals.slice(0,12).filter(item=>SITE_AI_STATES.has(item?.status));
  const requests=data.changeRequests.slice(0,8).filter(item=>item&&typeof item==='object');
  // Never expose provider credentials, user emails, raw proposal text or cross-site details.
  return Object.freeze({
    enabled:data.enabled,
    proposed:proposals.filter(p=>p.status==='proposed').length,
    applied:proposals.filter(p=>p.status==='applied').length,
    central:proposals.filter(p=>p.status==='central_approved'||p.status==='escalated').length,
    requestCount:requests.length,
    checkedAt:new Date().toISOString()
  });
}
function renderSiteAiCollaboration(){
  const button=$('siteAiCollaborationCheck'),status=$('siteAiCollaborationStatus');
  const summary=$('siteAiCollaborationSummary'),link=$('siteAiCollaborationOpen');
  if(!button||!status||!summary||!link)return;
  const space=selectedVerifiedWorkspace();
  const eligible=Boolean(activeSession()&&space?.status==='active'&&validSpaceUrl(space.slug));
  button.disabled=!eligible;
  link.hidden=!eligible;
  link.href=eligible?validSpaceUrl(space.slug)+'/admin/services':'#';
  summary.replaceChildren();
  if(!eligible){
    status.textContent='운영 공간을 선택하면 해당 사이트 AI의 관리 상태를 확인할 수 있습니다.';
    return;
  }
  const record=state.siteAiCollaboration?.key===siteDiagnosisKey(space)?state.siteAiCollaboration:null;
  if(!record){
    status.textContent='사이트AI 데스크 미조회 · 실제 AI 가동 여부 미검증';
    return;
  }
  if(record.pending){
    button.disabled=true;
    status.textContent='선택한 사이트의 관리 권한과 AI 데스크를 확인 중입니다.';
    return;
  }
  if(record.error){
    status.textContent=record.error==='login'
      ?'에코디 로그인 또는 사이트AI 인증을 다시 확인해야 합니다. 경영 로그인 권한은 변경되지 않았습니다.'
      :record.error==='forbidden'
        ?'해당 사이트AI의 관리자 권한이 없습니다. 중앙에서 확인된 작업공간 소속과 사이트AI 관리권한은 서로 다를 수 있습니다.'
        :'해당 사이트AI 데스크 상태를 확인하지 못했습니다. 가동이나 장애로 판정하지 않습니다.';
    return;
  }
  const desk=record.desk;
  if(!desk)return;
  status.textContent='사이트AI 데스크 권한 확인됨 · 정책 '+(desk.enabled?'활성':'일시정지')
    +' · 실제 AI 실행·가동 상태는 별도 검증 필요';
  const items=[
    ['사이트AI 상태',desk.enabled?'관리 데스크 사용 가능':'관리 데스크 일시정지'],
    ['최근 제안(최대 12건)','검토 대기 '+desk.proposed+' · 적용 '+desk.applied+' · 중앙 협업 '+desk.central],
    ['중앙 변경 요청(최대 8건)',desk.requestCount+'건의 요청 메타데이터 확인'],
    ['근거',SITE_AI_DESK_CONTRACT+' · '+desk.checkedAt+' 조회']
  ];
  for(const [name,value] of items){
    const row=document.createElement('div'),label=document.createElement('strong'),detail=document.createElement('span');
    label.textContent=name;detail.textContent=value;row.append(label,detail);summary.append(row);
  }
}
async function checkSiteAiCollaboration(){
  const space=selectedVerifiedWorkspace();
  if(!activeSession()||space?.status!=='active'||!validSpaceUrl(space.slug))return;
  const epoch=++state.siteAiCollaborationEpoch,key=siteDiagnosisKey(space);
  const serial=state.spacesRequest,token=state.session.accessToken,userId=state.session.user.id;
  const isCurrent=()=>{
    const selected=selectedVerifiedWorkspace();
    return activeSession()&&state.session?.accessToken===token&&state.session?.user?.id===userId
      &&serial===state.spacesRequest&&epoch===state.siteAiCollaborationEpoch&&siteDiagnosisKey(selected)===key;
  };
  state.siteAiCollaboration={key,pending:true};renderSiteAiCollaboration();
  try{
    // Same apex, authenticated by the existing Supabase identity. The native Site
    // AI Desk independently checks canManageSiteSubject; Management cannot grant it.
    const response=await fetch('/api/site-ai/status?site='+encodeURIComponent(space.slug),{
      method:'GET',cache:'no-store',credentials:'same-origin',redirect:'error',
      headers:{authorization:'Bearer '+token,accept:'application/json'}
    });
    if(!isCurrent())return;
    if(response.status===401||response.status===403){
      state.siteAiCollaboration={key,error:response.status===401?'login':'forbidden'};
      renderSiteAiCollaboration();return;
    }
    if(!response.ok)throw new Error('site_ai_desk_unavailable');
    const data=await response.json();
    if(!isCurrent())return;
    const desk=verifiedSiteAiDeskStatus(data,space);
    if(!desk)throw new Error('site_ai_desk_scope_mismatch');
    state.siteAiCollaboration={key,desk};renderSiteAiCollaboration();
  }catch{
    if(!isCurrent())return;
    state.siteAiCollaboration={key,error:'unavailable'};
    renderSiteAiCollaboration();
  }
}

function siteDiagnosisReport(space,snapshot=null){
  if(!space||space.status!=='active')return{areas:[],actions:[],evidenceCount:0};
  const metrics=space.kind==='store'&&storeSummaryIsValid(snapshot,space)?snapshot.summary:null;
  const areas=[
    {name:'운영공간·권한',verified:true,details:'중앙 회원 소속에서 활성 상태와 현재 역할을 확인했습니다. 사이트 자체의 정상 가동을 뜻하지 않습니다.'},
    {name:'사이트 접근·안정성',verified:false,details:'현재 사이트의 응답시간·오류율·배포 건강 기록이 이 화면에 연결되지 않았습니다.'},
    {name:'검색·홍보',verified:false,details:'공식 검색엔진 노출·유입 및 홍보 게시 승인·성과 자료가 연결되지 않았습니다.'},
    {name:'고객 경험·전환',verified:false,details:'방문·문의·예약·전환 측정 자료가 연결되지 않았습니다.'},
    {name:'운영·성과 원본',verified:Boolean(metrics),details:metrics
      ?'공식 매장 운영자료: 메뉴 '+metrics.canonicalMenuCount+'개, 채널 등록 '+metrics.platformListingCount+'개, 연결 채널 '+metrics.connectedChannelCount+'개, 주문 설정 '+(metrics.orderEnabled?'활성':'비활성')+'. 전체 주문액·매출 또는 손익을 뜻하지 않습니다.'
      :'사이트 유형별 운영·주문·매출 원본이 이 진단에 연결되지 않았습니다.'}
  ];
  const actions=[];
  if(metrics){
    for(const note of buildStoreReadinessChecks(metrics)){
      if(/확인됐습니다/.test(note))continue;
      actions.push({priority:'P1',title:'공식 매장 운영자료 점검',reason:note,source:'중앙 권한으로 조회한 매장 운영 스냅샷'});
    }
  }
  actions.push(
    {priority:'P2',title:'사이트 가동·접속 근거 연결',reason:'공식 사이트 상태점검에서 URL별 실제 응답과 오류 이력을 확인한 뒤 개선 여부를 결정합니다.',source:'사이트 상태점검 자료 미연결'},
    {priority:'P2',title:'검색·홍보 실측 자료 연결',reason:'사이트별 검색 콘솔·홍보 승인 기록과 공개 페이지를 확인하고 실측 전후를 비교합니다.',source:'검색·홍보 자료 미연결'},
    {priority:'P2',title:'방문·문의·전환 측정 설계',reason:'동의·권한 범위 내에서 사이트별 사용자 여정을 연결하고 전환 실측 후 개선합니다.',source:'고객 경험 자료 미연결'}
  );
  if(!metrics)actions.push({priority:'P2',title:'해당 사이트의 경영자료 원본 연결',reason:'운영·성과 출처 및 접근권한을 먼저 확인합니다. 미연결을 매출 0원이나 장애로 분류하지 않습니다.',source:'운영·성과 자료 미연결'});
  return{areas,actions,evidenceCount:areas.filter(area=>area.verified).length,metrics};
}
function renderSiteDiagnosis(){
  const selector=$('siteDiagnosisWorkspace'),status=$('siteDiagnosisStatus');
  const evidence=$('siteDiagnosisEvidence'),actions=$('siteDiagnosisActions');
  if(!selector||!status||!evidence||!actions)return;
  selector.replaceChildren();
  const prompt=document.createElement('option');prompt.value='';prompt.textContent='진단할 운영 공간 선택';selector.append(prompt);
  const space=selectedVerifiedWorkspace();
  renderSiteAiCollaboration();
  for(const [index,item] of state.spaces.entries()){
    if(item.status!=='active'||!validSpaceUrl(item.slug))continue;
    const option=document.createElement('option');option.value=String(index);
    option.textContent=item.name+' · '+item.kind;
    selector.append(option);
  }
  const index=state.spaces.findIndex(item=>space&&item.id===space.id&&item.slug===space.slug);
  selector.value=index>=0?String(index):'';
  evidence.replaceChildren();actions.replaceChildren();
  const draft=$('siteDiagnosisDraftWrap');if(draft)draft.hidden=true;
  if($('siteDiagnosisDraft'))$('siteDiagnosisDraft').value='';
  const run=$('siteDiagnosisRun'),plan=$('siteDiagnosisPlan');
  if(run)run.disabled=!space||space.kind!=='store';
  if(plan)plan.disabled=!space;
  if(!space){
    status.textContent='중앙에서 권한이 확인된 사이트를 선택하세요. 다른 조직은 진단하지 않습니다.';
    return;
  }
  const stateResult=state.siteDiagnosis;
  const scoped=stateResult?.key===siteDiagnosisKey(space)?stateResult:null;
  const report=siteDiagnosisReport(space,scoped?.data||null);
  const pending=Boolean(scoped?.pending);
  if(run)run.disabled=run.disabled||pending;
  status.textContent=pending?'해당 매장의 공식 운영자료 확인 중 · 이전 결과는 표시하지 않습니다.'
    :scoped?.error?'공식 운영자료를 확인할 수 없습니다. 미연결로 유지합니다. 임의의 수치로 진단하지 않습니다.'
    :space.name+' · 검증된 근거 '+report.evidenceCount+'/'+report.areas.length+'개 영역 (건강점수 아님)';
  for(const area of report.areas){
    const card=document.createElement('article');card.className='site-diagnosis-area';
    card.dataset.evidence=area.verified?'verified':'unknown';
    const title=document.createElement('strong');title.textContent=area.name;
    const badge=document.createElement('small');badge.textContent=area.verified?'근거 확인':'자료 미확인';
    const info=document.createElement('p');info.textContent=area.details;
    card.append(title,badge,info);evidence.append(card);
  }
  const heading=document.createElement('h4');heading.textContent='개선 검토 우선순위 · 실행 전 승인 필요';actions.append(heading);
  const list=document.createElement('ol');list.className='site-diagnosis-tasks';
  for(const item of report.actions){
    const li=document.createElement('li');const title=document.createElement('strong');
    title.textContent=item.priority+' · '+item.title;
    const detail=document.createElement('p');detail.textContent=item.reason;
    const source=document.createElement('small');source.textContent='근거: '+item.source+' · 상태: 검토 전';
    li.append(title,detail,source);list.append(li);
  }
  actions.append(list);
}
async function runSiteDiagnosis(){
  const space=selectedVerifiedWorkspace();
  if(!activeSession()||space?.kind!=='store'||!validSpaceUrl(space.slug))return;
  const epoch=++state.siteDiagnosisEpoch,key=siteDiagnosisKey(space);
  const token=state.session.accessToken,actor=state.session.user.id,serial=state.spacesRequest;
  const isCurrent=()=>{
    const current=selectedVerifiedWorkspace();
    return activeSession()&&state.session?.accessToken===token&&state.session?.user?.id===actor
      &&serial===state.spacesRequest&&epoch===state.siteDiagnosisEpoch&&siteDiagnosisKey(current)===key;
  };
  state.siteDiagnosis={key,pending:true,data:null};renderSiteDiagnosis();
  try{
    const response=await fetch('/api/store-summary?slug='+encodeURIComponent(space.slug),{
      method:'GET',cache:'no-store',headers:{authorization:'Bearer '+token,accept:'application/json'}
    });
    if(!isCurrent())return;
    if(response.status===401){clearSession();return}
    if(!response.ok)throw new Error('site_diagnosis_read_unavailable');
    const data=await response.json();
    if(!isCurrent())return;
    if(!storeSummaryIsValid(data,space))throw new Error('site_diagnosis_contract_mismatch');
    state.siteDiagnosis={key,pending:false,data};renderSiteDiagnosis();
  }catch(error){
    if(!isCurrent())return;
    state.siteDiagnosis={key,pending:false,error:'unavailable',data:null};
    renderSiteDiagnosis();
    console.error('management site diagnosis read-only',error);
  }
}
function prepareSiteDiagnosisDraft(){
  const space=selectedVerifiedWorkspace();
  if(!activeSession()||!space)return;
  const scoped=state.siteDiagnosis?.key===siteDiagnosisKey(space)?state.siteDiagnosis:null;
  const report=siteDiagnosisReport(space,scoped?.data||null);
  const lines=[
    '[에코디경영] 사이트별 경영진단·개선 검토 초안',
    '작성 시각: '+new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}),
    '대상 사이트: '+space.name,'공간 ID: '+space.id,'공간 유형: '+space.kind,
    '현재 회원 역할: '+space.role,'확인용 주소: '+(validSpaceUrl(space.slug)||'미확인'),
    '검증된 근거 영역: '+report.evidenceCount+'/'+report.areas.length+' (성과·건강점수 아님)',
    '근거: EKODI 중앙 소속 확인'+(report.metrics?' · 읽기 전용 공식 매장 운영 스냅샷':' · 추가 경영 원본 미연결'),
    '', '[분야별 현황]'
  ];
  for(const area of report.areas)lines.push('- '+area.name+' ['+(area.verified?'근거 확인':'자료 미확인')+']: '+area.details);
  const collaboration=state.siteAiCollaboration?.key===siteDiagnosisKey(space)?state.siteAiCollaboration:null;
  lines.push('','[사이트관리AI 협업 확인]');
  if(collaboration?.desk){
    lines.push('사이트AI 데스크: 관리자 권한 확인 · 정책 '+(collaboration.desk.enabled?'활성':'일시정지'));
    lines.push('중앙 변경 요청 메타데이터: '+collaboration.desk.requestCount+'건 (최근 최대 8건)');
    lines.push('사이트AI 실행/가동: 별도 서명된 증거 없음 · 미검증');
  }else lines.push('사이트AI 데스크: 미조회 또는 별도 관리자 권한 미확인 · 실제 실행 미검증');
  lines.push('진단안 전달: 해당 사이트의 사이트AI 관리화면에서 검토 후 접수; 이 초안은 자동 전송하지 않음.');
  lines.push('','[개선과제 초안 — 승인 전]');
  report.actions.forEach((item,index)=>lines.push((index+1)+'. '+item.priority+' '+item.title+' / '+item.reason+' / '+item.source));
  lines.push('','[승인 및 실증 원칙]','- 사이트 책임자·중앙 오케스트레이터가 원본과 권한을 확인하고 변경 범위를 승인할 것.',
    '- 수정 → 회귀 테스트 → 보호 병합 → 스테이징 → 운영 배포 → 재진단으로 증거를 축적할 것.',
    '- 본 문서는 이 브라우저에 표시한 초안이며 자동 저장·전송·게시·결제·배포되지 않음.');
  const editor=$('siteDiagnosisDraft'),wrap=$('siteDiagnosisDraftWrap');
  if(!editor||!wrap)return;editor.value=lines.join('\n');wrap.hidden=false;
  const label=$('siteDiagnosisCopyStatus');
  if(label)label.textContent='검토 초안이 생성됐습니다. 저장·전송되지 않았습니다.';
}
async function copySiteDiagnosisDraft(){
  if(!activeSession()||!selectedVerifiedWorkspace())return;
  const editor=$('siteDiagnosisDraft'),status=$('siteDiagnosisCopyStatus');
  if(!editor||!editor.value||$('siteDiagnosisDraftWrap')?.hidden)return;
  const content=editor.value;
  try{
    if(typeof navigator==='undefined'||!navigator.clipboard?.writeText)throw new Error('clipboard_not_supported');
    await navigator.clipboard.writeText(content);
    if(status)status.textContent='개선 검토 초안을 복사했습니다. 자동 접수되지는 않습니다.';
  }catch{
    if(typeof editor.select==='function')editor.select();
    if(status)status.textContent='자동 복사를 지원하지 않는 환경입니다. 텍스트를 선택해 직접 복사해 주세요.';
  }
}

// Growth journey is a workspace-scoped readiness guide, not an invented cross-tenant KPI report.
function renderGrowthWorkspace(){
  const host=$('growthWorkspaceDetails'),status=$('growthWorkspaceStatus');
  if(!host||!status)return;
  host.replaceChildren();
  const space=selectedVerifiedWorkspace();
  if(!space){
    status.textContent='내 운영 공간에서 활성 상태인 공간을 먼저 선택해 주세요. 다른 조직의 정보는 조회하지 않습니다.';
    return;
  }
  const selected=new Set(state.selection?.modules||[]);
  if(!selected.has('growth')){
    status.textContent=space.name+' · AI 성장·홍보 관리 모듈을 선택해 저장하면 준비 안내를 볼 수 있습니다.';
    return;
  }
  status.textContent=space.name+' · '+space.role+' · 현재 선택한 공간의 성장 관리 준비 안내';
  const states=[
    ['검색엔진 등록·노출','공식 공급자 실측 자료 미연결'],
    ['무료·유료 홍보 게시','사이트별 실제 게시·승인 이력 미연결'],
    ['유입·문의·예약','전환 추적 데이터 미연결'],
    ['주문·매출·재방문','성과 자료 미연결']
  ];
  const list=document.createElement('dl');list.className='growth-state-list';
  for(const [label,detail] of states){
    const item=document.createElement('div');
    const name=document.createElement('dt');name.textContent=label;
    const value=document.createElement('dd');value.textContent=detail;
    item.append(name,value);list.append(item);
  }
  host.append(list);
  // Only the already-authorized store snapshot may supply readiness metrics.
  // SEO impressions, attribution and external platform sales remain unknown.
  if(space.kind==='store'&&validSpaceUrl(space.slug)){
    const probe=document.createElement('button');probe.type='button';
    probe.className='secondary';probe.textContent='공식 매장 운영지표 조회';
    const output=document.createElement('div');output.className='growth-store-readiness';
    output.setAttribute('role','status');output.setAttribute('aria-live','polite');
    probe.addEventListener('click',async()=>{
      if(!activeSession()||selectedVerifiedWorkspace()?.id!==space.id
        ||selectedVerifiedWorkspace()?.slug!==space.slug)return;
      const token=state.session.accessToken,actor=state.session.user.id,epoch=state.spacesRequest;
      const isCurrent=()=>activeSession()&&state.session.accessToken===token
        &&state.session.user.id===actor&&state.spacesRequest===epoch
        &&selectedVerifiedWorkspace()?.id===space.id
        &&selectedVerifiedWorkspace()?.slug===space.slug
        &&new Set(state.selection?.modules||[]).has('growth')
        &&output.isConnected;
      probe.disabled=true;output.replaceChildren();
      output.textContent='해당 매장의 공식 운영 정보를 확인하고 있습니다.';
      try{
        const response=await fetch('/api/store-summary?slug='+encodeURIComponent(space.slug),{
          method:'GET',headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store'
        });
        if(!isCurrent())return;
        if(response.status===401){clearSession();return}
        if(!response.ok)throw new Error('readiness_unavailable');
        const data=await response.json();
        if(!isCurrent())return;
        if(!storeSummaryIsValid(data,space))throw new Error('readiness_contract_mismatch');
        const source=document.createElement('p');source.className='note';
        source.textContent='공식 EKODI 매장 원본 · 현재 공간 전용 · 읽기 전용';
        const summary=document.createElement('dl');summary.className='store-kpi-grid';
        summary.append(
          storeKpiRow('메뉴 원본',data.summary.canonicalMenuCount),
          storeKpiRow('판매채널 등록',data.summary.platformListingCount),
          storeKpiRow('연결 채널',data.summary.connectedChannelCount),
          storeKpiRow('주문 설정',data.summary.orderEnabled?'활성':'비활성')
        );
        const caveat=document.createElement('p');caveat.className='note';
        caveat.textContent='이는 매장 운영 준비 지표이며 검색노출·광고 효과·전체 주문액·매출 성과가 아닙니다.';
        output.replaceChildren(source,summary,caveat);
      }catch(error){
        if(!isCurrent())return;
        output.textContent='공식 운영지표를 확인할 수 없습니다. 미연결 상태로 유지합니다.';
        console.error('management growth verified store readiness',error);
      }finally{if(isCurrent())probe.disabled=false}
    });
    host.append(probe,output);
  }
  // Financial outcomes are not inferred from campaign/job counts: read an existing
  // owner-authorized aggregate and retain its explicit source/coverage caveat.
  if(space.kind==='store'&&FINANCIAL_READ_ROLES.has(space.role)&&validSpaceUrl(space.slug)){
    const action=document.createElement('button');action.type='button';
    action.className='secondary';action.textContent='공식 완료 주문·매출 조회';
    const panel=document.createElement('div');panel.className='growth-store-outcomes';
    panel.setAttribute('role','status');panel.setAttribute('aria-live','polite');
    action.addEventListener('click',async()=>{
      const current=selectedVerifiedWorkspace();
      if(!activeSession()||current?.id!==space.id||current?.slug!==space.slug
        ||current?.role!==space.role||!FINANCIAL_READ_ROLES.has(current.role))return;
      const token=state.session.accessToken,actor=state.session.user.id,epoch=state.spacesRequest;
      const stillCurrent=()=>{
        const now=selectedVerifiedWorkspace();
        return activeSession()&&state.session.accessToken===token
          &&state.session.user.id===actor&&state.spacesRequest===epoch
          &&now?.id===space.id&&now?.slug===space.slug&&now?.role===space.role
          &&FINANCIAL_READ_ROLES.has(now.role)
          &&new Set(state.selection?.modules||[]).has('growth')
          &&panel.isConnected;
      };
      action.disabled=true;panel.replaceChildren();
      panel.textContent='공식 완료 주문·매출 집계를 확인하고 있습니다.';
      try{
        const response=await fetch('/api/store-business-summary?slug='+encodeURIComponent(space.slug),{
          method:'GET',headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store'
        });
        if(!stillCurrent())return;
        if(response.status===401){clearSession();return}
        if(response.status===403){panel.textContent='현재 계정에는 매장 실적 조회 권한이 없습니다.';return}
        if(!response.ok)throw new Error('growth_store_outcomes_unavailable');
        const data=await response.json();
        if(!stillCurrent())return;
        if(!validBusinessAggregate(data,space))throw new Error('growth_store_outcomes_invalid');
        const heading=document.createElement('strong');
        heading.textContent='에코디 기록 기반 매장 실적 · '+new Date(data.asOf).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
        const grid=document.createElement('dl');grid.className='store-kpi-grid';
        grid.append(
          storeKpiRow('완료 주문',data.orders.completedCount+'건'),
          storeKpiRow('기록된 완료 주문액',data.sales.recordedCompletedSales.toLocaleString('ko-KR')+'원'),
          storeKpiRow('식별된 주문 고객',data.customers.identifiedToday+'명'),
          storeKpiRow('첫 주문 기록 고객',data.customers.newFromBaseOrders+'명')
        );
        const disclaimer=document.createElement('p');disclaimer.className='note';
        disclaimer.textContent='출처: '+data.source+' · 에코디에 기록된 완료 주문만 포함하며 POS·배달앱·은행의 전체 매출 또는 홍보 전환 성과가 아닙니다.';
        panel.replaceChildren(heading,grid,disclaimer);
      }catch(error){
        if(!stillCurrent())return;
        panel.textContent='공식 매장 실적을 확인할 수 없습니다. 미연결 상태로 유지합니다.';
        console.error('management growth verified store outcomes',error);
      }finally{if(stillCurrent())action.disabled=false}
    });
    host.append(action,panel);
  }
  const isManager=['owner','admin','workspace_admin','tenant_admin','store_owner','platform_admin','manager'].includes(String(space.role||'').toLowerCase());
  const note=document.createElement('p');note.className='note';
  note.textContent=isManager
    ?'이 공간의 운영 담당자라면 사이트별 공식 홍보 연결 및 근거 확인을 진행할 수 있습니다. 실제 실행 권한은 연결 서비스에서 별도로 확인합니다.'
    :'현재 공간의 조회·실무 권한으로 안내를 확인합니다. 홍보 발행과 외부 계정 연결은 권한을 가진 관리자가 수행해야 합니다.';
  host.append(note);
  const url=validSpaceUrl(space.slug);
  if(url){
    const a=document.createElement('a');a.href=url;a.className='module-launch';
    a.textContent='선택한 운영 공간 열기';a.rel='noopener noreferrer';
    host.append(a);
  }
}
function renderSelectedWorkspace(){
  const space=selectedVerifiedWorkspace();
  if($('workbenchScope'))$('workbenchScope').textContent=space?`현재 공간 · ${space.name}`:'현재 공간 미선택';
  renderNextAction();
  $('selectedWorkspaceStatus').textContent=space
    ?`현재 작업 공간: ${space.name} · ${space.role||'member'}`
    :'현재 작업 공간을 선택하지 않았습니다.';
  const host=$('verifiedSpacesList');
  for(const card of host.children){
    const select=Array.from(card.children||[]).find(element=>element.className==='space-select');
    if(!select)continue;
    const selected=Boolean(space&&select.dataset.workspaceId===space.id&&select.dataset.workspaceSlug===space.slug);
    select.textContent=selected?'현재 작업 공간':'작업 공간으로 선택';
    select.setAttribute('aria-pressed',selected?'true':'false');
  }
  renderGrowthWorkspace();
  renderSiteDiagnosis();
}
function selectVerifiedWorkspace(space){
  if(!activeSession()||space.status!=='active')return;
  const allowed=state.spaces.some(item=>item.id===space.id&&item.slug===space.slug&&item.status==='active');
  if(!allowed)return;
  if(siteDiagnosisKey(selectedVerifiedWorkspace())!==siteDiagnosisKey(space))resetSiteDiagnosis();
  state.selectedWorkspace={id:space.id,slug:space.slug};
  renderSelectedWorkspace();
}
function renderVerifiedSpaces(){
  const host=$('verifiedSpacesList');host.replaceChildren();
  if(!activeSession())return;
  state.spaces.forEach(space=>{
    const card=document.createElement('article');card.className='verified-space';
    const name=document.createElement('strong');name.textContent=space.name;
    const role=document.createElement('small');role.textContent=`역할: ${space.role||'member'} · ${space.kind||'공간'}`;
    card.append(name,role);
    const url=validSpaceUrl(space.slug);
    if(url){const link=document.createElement('a');link.href=url;link.textContent='공간 열기';link.className='space-entry';card.append(link)}
    if(space.status==='active'&&url){
      const select=document.createElement('button');select.type='button';select.className='space-select';
      select.dataset.workspaceId=space.id;select.dataset.workspaceSlug=space.slug;
      select.textContent='작업 공간으로 선택';select.setAttribute('aria-pressed','false');
      select.addEventListener('click',()=>selectVerifiedWorkspace(space));
      card.append(select);
    }
    if(space.kind==='store'&&space.status==='active'&&url){
      const button=document.createElement('button');button.type='button';button.className='store-kpi-button';button.textContent='운영현황 조회';
      const panel=document.createElement('div');panel.className='store-kpi-panel';panel.setAttribute('role','status');panel.setAttribute('aria-live','polite');
      button.addEventListener('click',()=>loadStoreSummary(space,panel,button));
      card.append(button,panel);
    }
    host.append(card);
  });
  renderSelectedWorkspace();
}
async function loadVerifiedSpaces(){
  if(!activeSession()){clearSpaces();return}
  const prior=selectedVerifiedWorkspace();
  const previous=prior?{id:prior.id,slug:prior.slug,kind:prior.kind,role:prior.role}:null;
  const token=state.session.accessToken,userId=state.session.user.id,serial=++state.spacesRequest;
  resetSiteDiagnosis();
  state.spaces=[];state.selectedWorkspace=null;$('verifiedSpacesList').replaceChildren();
  renderSiteDiagnosis();
  // Clear previously rendered tenant-scoped growth and finance immediately while
  // membership re-verification is pending, not only after the fetch resolves.
  renderGrowthWorkspace();
  $('selectedWorkspaceStatus').textContent='운영 공간 권한을 다시 확인하고 있습니다.';
  if($('workbenchScope'))$('workbenchScope').textContent='운영 공간 권한 재확인 중';
  renderNextAction('checking');
  $('spacesStatus').textContent='중앙 회원 권한을 확인하고 있습니다.';
  try{
    const response=await fetch('/api/spaces',{method:'GET',headers:{authorization:`Bearer ${token}`,accept:'application/json'},cache:'no-store'});
    if(serial!==state.spacesRequest||!activeSession()||state.session.user.id!==userId||state.session.accessToken!==token)return;
    if(response.status===401){clearSession();return}
    if(!response.ok)throw new Error('spaces_'+response.status);
    const data=await response.json();
    if(!Array.isArray(data.spaces)||data.scope!=='authenticated-member-only')throw new Error('spaces_invalid');
    if(serial!==state.spacesRequest||!activeSession())return;
    state.spaces=data.spaces.filter(space=>space&&typeof space.id==='string'&&typeof space.name==='string'&&typeof space.slug==='string').slice(0,200);
    const confirmed=previous&&state.spaces.find(space=>space.status==='active'
      &&space.id===previous.id&&space.slug===previous.slug
      &&space.kind===previous.kind&&space.role===previous.role);
    if(confirmed)state.selectedWorkspace={id:confirmed.id,slug:confirmed.slug};
    renderVerifiedSpaces();
    $('spacesStatus').textContent=state.spaces.length?`접근 가능한 운영 공간 ${state.spaces.length}곳 · 중앙 권한 확인 완료`:'현재 계정에 연결된 운영 공간이 없습니다.';
  }catch(error){
    if(serial!==state.spacesRequest||!activeSession())return;
    resetSiteDiagnosis();
    state.spaces=[];state.selectedWorkspace=null;$('verifiedSpacesList').replaceChildren();
    renderGrowthWorkspace();renderSiteDiagnosis();
    $('selectedWorkspaceStatus').textContent='현재 작업 공간을 선택하지 않았습니다.';
    if($('workbenchScope'))$('workbenchScope').textContent='운영 공간 권한 확인 실패';
    renderNextAction('unavailable');
    $('spacesStatus').textContent='운영 공간을 불러오지 못했습니다. 계정이나 권한이 변경되지는 않았습니다.';
    console.error('management workspace read-only',error);
  }
}
function sessionExpiry(value){const explicit=Number(value?.expiresAt||0);return explicit>0?explicit:Math.floor(Date.now()/1000)+Number(value?.expiresIn||3600)}
async function exchangeCentralToken(){
  const params=new URLSearchParams(location.hash.slice(1));const tokenHash=params.get('ekodi_token');if(!tokenHash)return false;
  history.replaceState(null,'',location.pathname+location.search);
  const response=await fetch('/api/auth/exchange',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tokenHash,type:params.get('ekodi_type')||'email'})});
  const data=await response.json();if(!response.ok)throw new Error(data.error||'auth_exchange_failed');data.expiresAt=sessionExpiry(data);allowCentralSession();saveSession(data);history.replaceState(null,'',location.pathname+location.search);return true;
}
async function loadCatalog(){
  const response=await fetch('/api/catalog',{headers:{accept:'application/json'}});if(!response.ok)throw new Error(`catalog_${response.status}`);const data=await response.json();state.catalog=Array.isArray(data.modules)?data.modules:[];renderPublicCatalog();renderMemberPicker();
}
function renderPublicCatalog(){
  const host=$('publicModuleGrid');host.replaceChildren();
  state.catalog.forEach(module=>{const card=document.createElement('article');card.className='module-card';card.dataset.state=module.state;const strong=document.createElement('strong');strong.textContent=module.name;const copy=document.createElement('p');copy.textContent=module.description||moduleDescription(module.id);const small=document.createElement('small');small.textContent=module.state==='existing'?'기존 서비스 연결':module.state==='foundation'?'기초 설계 · 준비 중':'준비 중';card.append(strong,copy,small);host.append(card)});
}
function moduleDescription(id){return({growth:'선택한 운영 공간의 검색노출·홍보·유입·매출 연결 준비 상태를 보여줍니다. 실측 데이터 연결 전에는 결과를 표시하지 않습니다.',chief:'전체 전문 AI를 연결하고 다음 행동을 제안합니다.',marketing:'콘텐츠·캠페인·채널 운영을 맡습니다.',menu:'여러 판매채널의 메뉴 원본과 매핑을 한곳에서 관리합니다.',order:'QR·포장·배달앱 등 들어오는 주문 흐름을 관리합니다.',review:'여러 채널의 리뷰를 모아 분석하고 답변 초안을 만듭니다.',customer:'고객·재방문·휴면·관계 흐름을 관리합니다.',sales:'매출 변화와 메뉴·채널 성과를 분석합니다.',inventory:'재고·품절·발주 신호를 관리합니다.',delivery:'주문 이후 배달 배정과 상태를 관리합니다.',settlement:'채널별 정산·수수료·손익을 맞춥니다.',staff:'근무·업무·교육 흐름을 관리합니다.',booking:'예약·변경·알림·노쇼를 관리합니다.'})[id]||'전문 경영 기능을 담당합니다.'}
function renderMemberPicker(){
  if(!activeSession()){$('memberModuleLinks').replaceChildren();renderGrowthWorkspace();return}
  if(!state.selection)state.selection=storedSelection();$('workspaceKind').value=state.selection.workspaceKind||'person';const selected=new Set(state.selection.modules||[]);const host=$('memberModuleGrid');host.replaceChildren();
  state.catalog.forEach(module=>{const label=document.createElement('label');label.className='module-choice';const input=document.createElement('input');input.type='checkbox';input.value=module.id;input.checked=selected.has(module.id);const text=document.createElement('span');const strong=document.createElement('strong');strong.textContent=module.name;const small=document.createElement('small');small.textContent=module.state==='existing'?'기존 서비스 연결':module.state==='foundation'?'기초 설계 · 준비 중':'준비 중';text.append(strong,small);label.append(input,text);host.append(label)});
  renderModuleLaunches();
  renderGrowthWorkspace();
  renderSiteDiagnosis();
  renderNextAction();
}
function safeModuleUrl(module){
  if(module?.id!=='marketing'||module.state!=='existing'||module.reuseExisting!==true)return null;
  try{
    const url=new URL(module.url);
    if(url.origin==='https://ekodi.kr'&&url.pathname==='/ekodibiz/marketing-ai'&&!url.search&&!url.hash&&!url.username&&!url.password)return url.href;
  }catch{}
  return null;
}
function renderModuleLaunches(){
  const host=$('memberModuleLinks');host.replaceChildren();
  if(!activeSession())return;
  let count=0;
  const selected=new Set(state.selection?.modules||[]);
  for(const module of state.catalog){
    if(!selected.has(module.id))continue;
    const url=safeModuleUrl(module);
    if(!url)continue;
    const link=document.createElement('a');link.href=url;link.className='module-launch';link.textContent=module.name+' 열기';
    host.append(link);count++;
  }
  const note=document.createElement('p');note.className='note';
  note.textContent=count?'연결 서비스에서 별도로 회원·이용권한을 확인합니다.':'선택한 전문 AI 가운데 현재 연결 가능한 서비스가 없습니다. 준비 중인 기능은 실행되지 않습니다.';
  host.append(note);
}
const REQUEST_KEYWORDS=Object.freeze({
  growth:['검색노출','검색유입','추천','홍보성과','전환율','경영성과','브랜드 성장','사이트별 보고'],
  marketing:['마케팅','홍보','광고','콘텐츠','검색노출','블로그','인스타','릴스','캠페인'],
  menu:['메뉴','상품명','메뉴판','옵션','가격표'],
  order:['주문','접수','포장','주문서','qr'],
  review:['리뷰','후기','평점','댓글','답글'],
  customer:['고객','재방문','단골','회원관리','휴면'],
  sales:['매출','판매량','수익','매출액','매출분석'],
  inventory:['재고','품절','발주','재료'],
  delivery:['배달','배송','라이더','배차'],
  settlement:['정산','수수료','입금','손익'],
  staff:['직원','근무','근태','교육'],
  booking:['예약','노쇼','방문일정']
});
function resetRequestRouting(){
  const input=$('managementRequest');if(input)input.value='';
  $('requestMatches').replaceChildren();
  $('requestRoutingStatus').textContent='요청을 입력하면 관련 전문 AI를 안내합니다.';
}
function classifyManagementRequest(value){
  const normalized=String(value||'').toLowerCase().trim().slice(0,500);
  if(normalized.length<2)return [];
  return state.catalog.map((module,index)=>{
    const keywords=REQUEST_KEYWORDS[module.id]||[];
    const matched=keywords.filter(word=>normalized.includes(word));
    return {module,index,score:matched.length};
  }).filter(item=>item.score>0)
    .sort((a,b)=>b.score-a.score||a.index-b.index)
    .slice(0,3);
}
function routeManagementRequest(){
  const host=$('requestMatches');host.replaceChildren();
  const status=$('requestRoutingStatus');
  if(!activeSession()){status.textContent='로그인한 회원만 업무 안내를 사용할 수 있습니다.';return}
  const prompt=String($('managementRequest').value||'').trim().slice(0,500);
  if(prompt.length<2){status.textContent='해결하고 싶은 업무를 두 글자 이상 입력해 주세요.';return}
  if(!state.catalog.length){status.textContent='전문 AI 목록을 확인하지 못했습니다. 다시 접속해 주세요.';return}
  const matches=classifyManagementRequest(prompt);
  if(!matches.length){status.textContent='일치하는 분야를 찾지 못했습니다. 위의 전문 AI 목록에서 직접 선택해 주세요.';return}
  const chosen=new Set(state.selection?.modules||[]);
  for(const {module} of matches){
    const card=document.createElement('article');card.className='request-match';
    const title=document.createElement('h3');title.textContent=module.name;
    const stateLabel=document.createElement('small');
    stateLabel.textContent=module.state==='existing'?'기존 서비스 연결':module.state==='foundation'?'기초 설계 · 준비 중':'준비 중';
    const copy=document.createElement('p');copy.textContent=module.description||moduleDescription(module.id);
    card.append(title,stateLabel,copy);
    const link=safeModuleUrl(module);
    if(link&&chosen.has(module.id)){
      const open=document.createElement('a');open.href=link;open.className='module-launch';open.textContent=module.name+' 열기';
      card.append(open);
    }else if(link){
      const hint=document.createElement('p');hint.className='note';hint.textContent='이용할 AI 선택에서 해당 서비스를 선택·저장하면 열 수 있습니다.';
      card.append(hint);
    }else{
      const hint=document.createElement('p');hint.className='note';hint.textContent='아직 연결되지 않은 기능입니다. 업무 실행은 시작되지 않습니다.';
      card.append(hint);
    }
    host.append(card);
  }
  status.textContent=`관련 전문 분야 ${matches.length}개를 찾았습니다. 입력한 문장의 단어를 기준으로 분류한 안내이며 실제 업무를 실행하지 않았습니다.`;
}
function useRequestExample(value){
  if(!activeSession())return;
  $('managementRequest').value=value;
  routeManagementRequest();
}
function saveSelection(){
  if(!activeSession()){location.assign(authUrl());return}
  const modules=[...document.querySelectorAll('#memberModuleGrid input:checked')].map(input=>input.value);state.selection={workspaceKind:$('workspaceKind').value,modules};localStorage.setItem(selectionKey(),JSON.stringify(state.selection));$('saveStatus').textContent=`이 브라우저에 저장됨 · ${modules.length}개 AI 선택 · 이용권한은 각 서비스가 별도로 확인합니다.`;renderModuleLaunches();renderGrowthWorkspace();renderNextAction();
}
function logout(){suppressCentralSession();clearSession();location.hash='';$('saveStatus').textContent='로그아웃했습니다. 기능을 이용하려면 다시 로그인해야 합니다.'}
async function boot(){
  state.session=storedSession();renderIdentity();watchSessionExpiry();try{await exchangeCentralToken()}catch(error){console.error('management auth exchange',error);clearSession()}
  try{await loadCatalog()}catch(error){console.error(error);$('publicModuleGrid').textContent='서비스 목록을 불러오지 못했습니다.'}
  if(activeSession())await loadVerifiedSpaces();
}

for(const view of MANAGEMENT_VIEWS){
  const tab=$(view.tab);
  if(!tab)continue;
  tab.addEventListener('click',()=>setManagementView(view.key));
  tab.addEventListener('keydown',event=>moveManagementView(event,view.key));
}
// Background browsers can pause timers; check again when the page becomes visible.
if(typeof document.addEventListener==='function')
  document.addEventListener('visibilitychange',()=>{sessionExpiredWhileOpen()});
if(typeof window.addEventListener==='function'){
  window.addEventListener('focus',()=>{sessionExpiredWhileOpen()});
  window.addEventListener('pageshow',()=>{sessionExpiredWhileOpen()});
}
$('workbenchNextButton').addEventListener('click',()=>{
  const target=$('workbenchNextButton').dataset.view;
  setManagementView(target||'spaces');
});
$('routeRequest').addEventListener('click',routeManagementRequest);
$('exampleSales').addEventListener('click',()=>useRequestExample('매출을 늘리고 싶어요'));
$('exampleMenu').addEventListener('click',()=>useRequestExample('배달앱 메뉴를 한 번에 관리하고 싶어요'));
$('exampleReview').addEventListener('click',()=>useRequestExample('리뷰 대응이 밀렸어요'));
$('exampleOrder').addEventListener('click',()=>useRequestExample('주문을 한곳에서 보고 싶어요'));
$('siteDiagnosisWorkspace').addEventListener('change',()=>{
  const index=Number($('siteDiagnosisWorkspace').value);
  if($('siteDiagnosisWorkspace').value===''||!Number.isSafeInteger(index))return;
  const space=state.spaces[index];
  if(space&&space.status==='active'&&validSpaceUrl(space.slug))selectVerifiedWorkspace(space);
});
$('siteAiCollaborationCheck').addEventListener('click',checkSiteAiCollaboration);
$('siteDiagnosisRun').addEventListener('click',runSiteDiagnosis);
$('siteDiagnosisPlan').addEventListener('click',prepareSiteDiagnosisDraft);
$('siteDiagnosisCopy').addEventListener('click',copySiteDiagnosisDraft);
$('refreshSpaces').addEventListener('click',loadVerifiedSpaces);
$('saveSelection').addEventListener('click',saveSelection);$('logoutButton').addEventListener('click',logout);
boot();
