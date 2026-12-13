import {mountAdminRowLinkClick} from './admin-row-link.js';
import { ekodiBizAdminScopeSnapshot } from './ekodibiz-admin-registry.js';
import { tenantAdminPolicySnapshot } from './tenant-admin-policy.js';
function tradeAdminClient(ADMIN_HUB, POLICY){
  const route=location.pathname.replace(/\/+$/,'').match(/^\/([^/]+)\/trade\/admin(?:\/([^/]+))?(?:\/.*)?$/i);
  if(!route)return;
  const workspaceUrlSlug=route[1].toLowerCase();
  const workspace=workspaceUrlSlug==='ekodibiz'?'ekoditrade':workspaceUrlSlug;
  const section=(route[2]||'overview').toLowerCase();
  const routeParts=location.pathname.replace(/\/+$/,'').split('/').filter(Boolean);
  const productCode=section==='products'&&routeParts.length>4?decodeURIComponent(routeParts.slice(4).join('/')):'';
  if(['publishing','marketing','channels'].includes(section))return;
  const API='https://renzehysxirjilvdxacv.supabase.co/functions/v1/workspace-api';
  const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const base=`/${workspaceUrlSlug}/trade/admin`;
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const roleLabel={workspace_admin:'에코디비즈 전체관리자',trade_admin:'무역 전체관리자',trade_manager:'거래 운영관리자',trade_viewer:'조회 관리자'};
  const scopeLabel=value=>value==='all'?'전체 거래회사':'선택 거래회사';
  const adminHubScopes=Array.isArray(ADMIN_HUB?.scopes)?ADMIN_HUB.scopes:[];
  let sb=null,access=null,companies=[],admins=[],commercial={buyers:[],quotations:[],contracts:[]};
  let authorizedAdminScopes=new Set();
  const hasSiteAdminRole=role=>String(role||'').trim().toLowerCase()!=='platform_admin'&&(POLICY.roleCapabilities[String(role||'').trim().toLowerCase()]||[]).includes('*');
  async function loadAuthorizedAdminScopes(){
    authorizedAdminScopes=new Set();
    if(access?.role!=='workspace_admin')return;
    // A successful /trade/context check proves this particular site only.
    authorizedAdminScopes.add('trade');
    try{
      const {data,error}=await sb.rpc('current_site_activity_contexts');
      if(error||!Array.isArray(data))return;
      for(const scope of adminHubScopes){
        if((scope.tenantSlugs||[]).some(alias=>data.some(row=>String(row?.tenant||'').trim().toLowerCase()===alias&&hasSiteAdminRole(row?.authorization_role))))authorizedAdminScopes.add(scope.id);
      }
    }catch{ /* Fail closed: don't reveal other sites when the scope ledger is unavailable. */ }
  }

  function state(text){if($('pageState'))$('pageState').textContent=text;}
  function renderAdminScopeSwitcher(){const host=$('adminScopeSwitcher');if(!host)return;host.replaceChildren();if(access?.role!=='workspace_admin'||!adminHubScopes.length){host.hidden=true;return}host.hidden=false;host.dataset.ekodibizSiteSwitch='true';host.dataset.adminScopeCurrent='trade';host.setAttribute('aria-label','관리 사이트 전환');const label=document.createElement('span');label.className='admin-scope-label';label.textContent='사이트 전환';host.append(label);const select=document.createElement('select');select.className='admin-scope-select';select.setAttribute('aria-label','관리 사이트 전환');for(const scope of adminHubScopes.filter(item=>authorizedAdminScopes.has(item.id))){const option=document.createElement('option');option.value=scope.adminHref;option.textContent=scope.label;option.dataset.adminScope=scope.id;option.title=scope.description||scope.label;option.selected=scope.id==='trade';select.append(option)}select.onchange=()=>{if(select.value)location.assign(select.value)};host.append(select)}
  function card(label,value,small=''){return `<article class="card"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(small)}</small></article>`;}
  function sectionTitle(title,copy){$('pageTitle').textContent=title;$('pageCopy').textContent=copy;document.title=`${title} · 에코디비즈`;}
  function sectionHref(key){return key==='overview'?`${base}/overview`:`${base}/${key}`;}
  function renderSecondaryNav(){
    const sub=$('sectionNav');if(!sub)return;sub.replaceChildren();sub.hidden=true;
  }
  function setHeader(){
    $('workspaceName').textContent='에코디비즈';$('scopeLabel').textContent='에코디비즈';$('serviceName').textContent='무역거래 관리';
    $('breadcrumb').textContent='에코디비즈 / 무역거래 / ADMIN';$('publicLink').href=`/${workspaceUrlSlug}/trade`;$('publicLink').textContent='관계자 화면';    const nav=$('adminNav');nav.replaceChildren();
    [['overview','홈'],['companies','공급사'],['buyers','바이어'],['products','제품'],['quotations','견적·원가'],['contracts','계약'],['reports','보고서'],['pipeline','도입진행'],['publishing','채널 · 게시'],['access','권한']].forEach(([key,label])=>{
      const a=document.createElement('a');a.href=sectionHref(key);a.dataset.adminGroup=key;a.textContent=label;
      if(key===section)a.classList.add('active');nav.append(a);
    });
    renderSecondaryNav();
  }
  async function currentSession(){const {data,error}=await sb.auth.getSession();if(error)throw error;return data.session;}
  async function consumeHandoff(){
    const params=new URLSearchParams(location.hash.slice(1));const token=params.get('ekodi_token');if(!token)return;
    const {error}=await sb.auth.verifyOtp({token_hash:token,type:params.get('ekodi_type')||'email'});if(error)throw error;
    history.replaceState({},document.title,location.pathname+location.search);
  }
  async function api(path,options={}){
    const session=await currentSession();if(!session?.access_token)throw Object.assign(new Error('login_required'),{status:401});
    const headers={apikey:SUPABASE_KEY,Authorization:`Bearer ${session.access_token}`,...(options.body?{'content-type':'application/json'}:{})};
    const response=await fetch(`${API}${path}`,{method:options.method||'GET',headers,body:options.body?JSON.stringify(options.body):undefined,cache:'no-store'});
    const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.error||`api_${response.status}`),{status:response.status,code:data.error});return data;
  }
  function authRequired(){
    sectionTitle('무역거래 관리자','에코디비즈 권한으로 거래회사별 관리 범위를 확인합니다.');
    $('summaryCards').innerHTML=[card('운영공간','무역거래','에코디비즈 하위서비스'),card('현재 상태','로그인 전','거래회사 데이터 비공개'),card('권한 범위','역할 + 회사','최소 범위만 투영'),card('관계자 화면','사용 가능','관리화면과 분리')].join('');
    const target=new URL('/auth/',location.origin);target.searchParams.set('site','trade');target.searchParams.set('direct','1');target.searchParams.set('return_to',location.origin+location.pathname);
    $('mainPanel').innerHTML=`<h2>무역거래 관리자 인증</h2><p class="empty">로그인 후 에코디비즈 전체 권한 또는 지정된 거래회사 범위만 표시합니다. 로그인 전에는 거래회사·위임관리자·권한 정보를 노출하지 않습니다.</p><div class="actions"><a class="button primary" href="${esc(target.href)}">Google 계정으로 관리자 확인</a><a class="button" href="/${workspaceUrlSlug}/trade">관계자 화면 보기</a></div>`;
    state('인증 필요');
  }
  function accessSummary(){
    if(section==='access'&&access?.can_manage_access){const active=admins.filter(a=>a.status==='active').length,all=admins.filter(a=>a.scope_mode==='all').length,selected=admins.filter(a=>a.scope_mode==='selected').length;
      $('summaryCards').innerHTML=[card('위임 관리자',admins.length+'명','무역 권한 등록'),card('활성 관리자',active+'명','현재 접근 가능'),card('전체 범위',all+'명','모든 거래회사'),card('지정 범위',selected+'명','선택 회사만')].join('');return;}
    const selected=access?.scope_mode==='selected'?companies.length:'전체';
    $('summaryCards').innerHTML=[card('내 권한',roleLabel[access?.role]||access?.role||'-','에코디비즈 무역'),card('회사 범위',scopeLabel(access?.scope_mode),access?.scope_mode==='selected'?`${selected}개 지정`:'모든 거래회사'),card('수정',access?.can_write?'가능':'조회만','역할 기반'),card('권한관리',access?.can_manage_access?'가능':'불가','테넌트 경계')].join('');
  }  async function loadContext(){const data=await api(`/trade/context?workspace=${encodeURIComponent(workspace)}`);access=data.access;if(!access?.allowed)throw Object.assign(new Error(access?.reason||'trade_access_required'),{status:403});}
  async function loadCompanies(){const data=await api(`/trade/companies?workspace=${encodeURIComponent(workspace)}`);access=data.access||access;companies=Array.isArray(data.companies)?data.companies:[];}
  async function loadAdmins(){if(!access?.can_manage_access){admins=[];return;}const data=await api(`/trade/admins?workspace=${encodeURIComponent(workspace)}`);admins=Array.isArray(data.admins)?data.admins:[];}
  async function loadCommercial(){const data=await api(`/trade/commercial?workspace=${encodeURIComponent(workspace)}`);commercial={buyers:Array.isArray(data.buyers)?data.buyers:[],quotations:Array.isArray(data.quotations)?data.quotations:[],contracts:Array.isArray(data.contracts)?data.contracts:[]};}
  function companyRows(){
    if(!companies.length)return '<p class="empty">현재 권한 범위에 등록된 거래회사가 없습니다.</p>';
    return `<div class="table-wrap"><table><thead><tr><th>회사</th><th>국가</th><th>등록번호</th><th>상태</th><th></th></tr></thead><tbody>${companies.map(c=>`<tr><td><strong>${esc(c.display_name)}</strong><br><small>${esc(c.legal_name||c.slug)}</small></td><td>${esc(c.country_code||'-')}</td><td>${esc(c.registration_no||'-')}</td><td><span class="tag ${c.status==='active'?'live':'warn'}">${esc(c.status)}</span></td><td>${access?.can_manage_companies?`<button class="button trade-edit-company" data-id="${esc(c.id)}" type="button">수정</button>`:''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function companyForm(company={}){
    if(!access?.can_manage_companies)return '';
    return `<form id="tradeCompanyForm" class="trade-form"><input type="hidden" name="id" value="${esc(company.id||'')}"><div class="trade-grid"><label>표시 회사명<input name="displayName" required maxlength="180" value="${esc(company.display_name||'')}"></label><label>고유 slug<input name="slug" required maxlength="100" pattern="[a-z0-9][a-z0-9-]{0,98}" value="${esc(company.slug||'')}"></label><label>법인명<input name="legalName" maxlength="240" value="${esc(company.legal_name||'')}"></label><label>국가 코드<input name="countryCode" maxlength="8" placeholder="CN" value="${esc(company.country_code||'')}"></label><label>회사/사업자 등록번호<input name="registrationNo" maxlength="120" value="${esc(company.registration_no||'')}"></label><label>상태<select name="status"><option value="active" ${company.status!=='paused'&&company.status!=='archived'?'selected':''}>운영</option><option value="paused" ${company.status==='paused'?'selected':''}>일시중지</option><option value="archived" ${company.status==='archived'?'selected':''}>보관</option></select></label></div><div class="actions"><button class="button primary" type="submit">${company.id?'회사정보 저장':'거래회사 등록'}</button><button class="button" type="button" id="tradeCompanyReset">취소</button></div><p class="trade-flash" id="tradeCompanyFlash"></p></form>`;
  }
  function bindCompanyForm(){
    const form=$('tradeCompanyForm');if(!form)return;
    form.addEventListener('submit',async event=>{event.preventDefault();const data=Object.fromEntries(new FormData(form));try{state('저장 중');await api('/trade/companies',{method:'POST',body:{workspace,id:data.id||null,slug:data.slug,displayName:data.displayName,legalName:data.legalName,countryCode:data.countryCode,registrationNo:data.registrationNo,status:data.status}});await loadCompanies();renderCompanies();state('저장 완료');}catch(error){$('tradeCompanyFlash').textContent=`저장 실패: ${error.message}`;state('확인 필요');}});
    $('tradeCompanyReset')?.addEventListener('click',()=>renderCompanies());
  }
  function renderCompanies(editId=''){
    if(!editId&&location.hash==='#editor')editId='__new__';
    sectionTitle('거래회사','내 권한 범위에 포함된 무역거래 상대회사를 관리합니다.');accessSummary();
    const company=companies.find(item=>item.id===editId)||{};const editing=Boolean(editId);
    $('mainPanel').innerHTML=`<section id="list"><div class="panel-head"><div><h2>거래회사 목록</h2><p class="empty">회사별 데이터와 권한 범위의 기준이 되는 거래처 원장입니다.</p></div>${access?.can_manage_companies?'<button class="button primary" id="tradeCompanyAdd" type="button">거래회사 등록</button>':''}</div>${companyRows()}</section>${access?.can_manage_companies&&editing?`<section id="editor" class="editor-shell"><h2>${company.id?'거래회사 수정':'거래회사 등록'}</h2>${companyForm(company)}</section>`:''}`;
    document.querySelectorAll('.trade-edit-company').forEach(btn=>btn.addEventListener('click',()=>renderCompanies(btn.dataset.id||'')));$('tradeCompanyAdd')?.addEventListener('click',()=>renderCompanies('__new__'));bindCompanyForm();if(editing)document.querySelector('.editor-shell')?.scrollIntoView({block:'nearest'});state(access?.scope_mode==='all'?'전체 범위':'지정 범위');
  }
  function companyScopeChecks(selected=[]){
    if(!companies.length)return '<p class="empty">먼저 거래회사를 등록해 주세요.</p>';
    const set=new Set(selected.map(String));return `<div class="trade-company-checks">${companies.filter(c=>c.status!=='archived').map(c=>`<label><input type="checkbox" name="companyIds" value="${esc(c.id)}" ${set.has(String(c.id))?'checked':''}><span>${esc(c.display_name)}</span><small>${esc(c.country_code||c.slug)}</small></label>`).join('')}</div>`;
  }  function adminRows(list=admins){
    if(!list.length)return '<p class="empty">조건에 맞는 위임 관리자가 없습니다.</p>';
    return `<div class="table-wrap"><table><thead><tr><th>관리자</th><th>역할</th><th>관리 범위</th><th>상태</th><th>최근 변경</th><th></th></tr></thead><tbody>${list.map(a=>{const names=a.scope_mode==='all'?'모든 거래회사':(a.companies||[]).map(c=>c.name).join(', ')||'미지정';const changed=a.updated_at||a.created_at;return `<tr><td><strong>${esc(a.email)}</strong></td><td>${esc(roleLabel[a.role]||a.role)}</td><td>${esc(names)}</td><td><span class="tag ${a.status==='active'?'live':'warn'}">${a.status==='active'?'활성':'중지'}</span></td><td>${changed?esc(new Date(changed).toLocaleDateString('ko-KR')):'-'}</td><td><button type="button" class="button trade-edit-admin" data-id="${esc(a.id)}">수정</button></td></tr>`;}).join('')}</tbody></table></div>`;
  }
  function adminForm(admin={}){
    if(!access?.can_manage_access)return '';
    const selected=(admin.companies||[]).map(item=>item.id);
    return `<form id="tradeAdminForm" class="trade-form"><div class="trade-grid"><label>관리자 이메일<input name="email" type="email" required maxlength="254" value="${esc(admin.email||'')}"></label><label>관리자 역할<select name="role"><option value="trade_admin" ${admin.role==='trade_admin'?'selected':''}>무역 전체관리자</option><option value="trade_manager" ${admin.role==='trade_manager'?'selected':''}>거래 운영관리자</option><option value="trade_viewer" ${admin.role==='trade_viewer'?'selected':''}>조회 관리자</option></select></label><label>회사 관리범위<select name="scopeMode" id="tradeScopeMode"><option value="all" ${admin.scope_mode!=='selected'?'selected':''}>모든 거래회사</option><option value="selected" ${admin.scope_mode==='selected'?'selected':''}>선택한 회사만</option></select></label><label>상태<select name="status"><option value="active" ${admin.status!=='disabled'?'selected':''}>활성</option><option value="disabled" ${admin.status==='disabled'?'selected':''}>중지</option></select></label></div><div id="tradeCompanyScope" class="trade-scope-box"><strong>관리할 회사</strong>${companyScopeChecks(selected)}</div><div class="actions"><button class="button primary" type="submit">관리자 권한 저장</button><button class="button" type="button" id="tradeAdminReset">취소</button></div><p class="trade-flash" id="tradeAdminFlash"></p></form>`;
  }
  function bindAdminForm(){
    const form=$('tradeAdminForm');if(!form)return;const scope=$('tradeScopeMode'),scopeBox=$('tradeCompanyScope');
    const sync=()=>scopeBox?.classList.toggle('hidden',scope?.value!=='selected');sync();scope?.addEventListener('change',sync);
    form.addEventListener('submit',async event=>{event.preventDefault();const fd=new FormData(form);const companyIds=fd.getAll('companyIds').map(String);if(fd.get('scopeMode')==='selected'&&!companyIds.length){$('tradeAdminFlash').textContent='선택 범위에는 한 개 이상의 거래회사를 지정해야 합니다.';return;}try{state('권한 저장 중');await api('/trade/admins',{method:'POST',body:{workspace,email:fd.get('email'),role:fd.get('role'),scopeMode:fd.get('scopeMode'),companyIds,status:fd.get('status')}});await loadAdmins();renderAccess();state('권한 저장 완료');}catch(error){$('tradeAdminFlash').textContent=`저장 실패: ${error.message}`;state('확인 필요');}});
    $('tradeAdminReset')?.addEventListener('click',()=>renderAccess());
  }
  function roleGuide(){return '<section id="roles" style="margin-top:18px"><h2>역할 · 권한 기준</h2><div class="role-guide"><article class="role-card"><strong>무역 전체관리자</strong><p>무역 업무를 총괄합니다. 회사 범위는 전체 또는 지정 범위로 제한할 수 있습니다.</p></article><article class="role-card"><strong>거래 운영관리자</strong><p>허용된 거래회사 업무를 수정·운영합니다. 플랫폼 전체 권한은 상속하지 않습니다.</p></article><article class="role-card"><strong>조회 관리자</strong><p>허용된 거래회사 범위의 정보를 조회합니다. 변경 권한은 부여하지 않습니다.</p></article></div></section>';}
  function renderAccess(editId=''){
    sectionTitle('관리자 · 권한','역할(Role)과 관리범위(Scope)를 분리해 무역 담당자의 최소 권한을 지정합니다.');accessSummary();
    if(!access?.can_manage_access){$('mainPanel').innerHTML='<h2>권한 경계</h2><p class="empty">관리자 등록과 회사 범위 변경은 에코디비즈 전체관리자만 할 수 있습니다. 현재 계정에는 지정된 회사 업무만 표시합니다.</p>';state('위임 권한');return;}
    const admin=admins.find(item=>item.id===editId)||{};const editing=Boolean(editId);
    $('mainPanel').innerHTML=`<section id="admins"><div class="panel-head"><div><h2>관리자</h2><p class="empty">위임된 무역 관리자 ${admins.length}명. 검색과 필터로 권한 상태를 확인합니다.</p></div><button class="button primary" id="tradeAdminAdd" type="button">관리자 추가</button></div><div class="panel-tools"><input id="tradeAdminSearch" type="search" placeholder="이메일 검색" aria-label="관리자 이메일 검색"><select id="tradeAdminRole"><option value="">모든 역할</option><option value="trade_admin">무역 전체관리자</option><option value="trade_manager">거래 운영관리자</option><option value="trade_viewer">조회 관리자</option></select><select id="tradeAdminStatus"><option value="">모든 상태</option><option value="active">활성</option><option value="disabled">중지</option></select></div><div id="tradeAdminRows">${adminRows()}</div></section>${editing?`<section class="editor-shell"><h2>${admin.id?'관리자 권한 수정':'관리자 추가'}</h2>${adminForm(admin)}</section>`:''}${roleGuide()}`;    const bindRows=()=>document.querySelectorAll('.trade-edit-admin').forEach(btn=>btn.addEventListener('click',()=>renderAccess(btn.dataset.id||'')));
    bindRows();$('tradeAdminAdd')?.addEventListener('click',()=>renderAccess('__new__'));
    const apply=()=>{const q=String($('tradeAdminSearch')?.value||'').trim().toLowerCase(),role=$('tradeAdminRole')?.value||'',status=$('tradeAdminStatus')?.value||'';const filtered=admins.filter(a=>(!q||String(a.email||'').toLowerCase().includes(q))&&(!role||a.role===role)&&(!status||a.status===status));$('tradeAdminRows').innerHTML=adminRows(filtered);bindRows();};
    $('tradeAdminSearch')?.addEventListener('input',apply);$('tradeAdminRole')?.addEventListener('change',apply);$('tradeAdminStatus')?.addEventListener('change',apply);bindAdminForm();if(editing)document.querySelector('.editor-shell')?.scrollIntoView({block:'nearest'});state('전체관리자');
  }
  async function loadCompanyEngagements(company){
    const data=await api(`/trade/partner/companies/${company.id}/engagements`);
    return {company,access:data.access,engagements:Array.isArray(data.engagements)?data.engagements:[]};
  }
  async function loadAllEngagements(){
    const rows=[];
    for(const company of companies){
      try{rows.push(await loadCompanyEngagements(company));}
      catch(error){console.warn('trade engagement load failed',company.id,error);}
    }
    return rows;
  }
  function phaseLabel(value){
    const map={supplier_check:'공급사 확인',sample:'샘플',certification:'인증',contract:'계약',import:'수입',sales_ready:'판매준비',sales:'영업·판매',after_sales:'A/S'};
    return map[String(value||'').toLowerCase()]||value||'미지정';
  }
  function productStatusLabel(value){
    const map={prospecting:'검토',negotiating:'협의',contracted:'계약',in_progress:'진행',on_hold:'보류',completed:'완료',cancelled:'종료'};
    return map[value]||value||'-';
  }
  function productEditor(companyId=''){
    if(!access?.can_write)return '';
    const options=companies.filter(c=>c.status!=='archived').map(c=>`<option value="${esc(c.id)}" ${c.id===companyId?'selected':''}>${esc(c.display_name)}</option>`).join('');
    return `<section class="editor-shell"><h2>제품 · 사업 등록</h2><p class="empty">공급사별 제품을 하나의 거래 진행건으로 등록하고 계약·인증·샘플·수입·영업 진행을 함께 관리합니다.</p><form id="tradeProductForm" class="trade-form"><div class="trade-grid"><label>공급사<select name="companyId" required>${options}</select></label><label>제품 코드<input name="code" maxlength="80" required placeholder="YUANFENG-3KW"></label><label>제품명<input name="title" maxlength="240" required placeholder="Yuanfeng 엔진예열기 3.0kW"></label><label>현재 단계<select name="phase"><option value="supplier_check">공급사 확인</option><option value="sample">샘플</option><option value="certification">인증</option><option value="contract">계약</option><option value="import">수입</option><option value="sales_ready">판매준비</option><option value="sales">영업·판매</option><option value="after_sales">A/S</option></select></label><label>상태<select name="status"><option value="prospecting">검토</option><option value="negotiating">협의</option><option value="contracted">계약</option><option value="in_progress">진행</option><option value="on_hold">보류</option><option value="completed">완료</option></select></label><label>목표일<input name="targetAt" type="date"></label><label class="wide">요약<textarea name="summary" rows="4" maxlength="6000" placeholder="제품 사양, 한국 판매 목표, 주요 협의사항"></textarea></label></div><div class="actions"><button class="button primary" type="submit">제품 등록</button></div><p class="trade-flash" id="tradeProductFlash"></p></form></section>`;
  }
  function bindProductEditor(){
    const form=$('tradeProductForm');if(!form)return;
    form.addEventListener('submit',async event=>{
      event.preventDefault();const fd=new FormData(form);const target=fd.get('targetAt');
      try{
        state('제품 저장 중');
        await api(`/trade/partner/companies/${fd.get('companyId')}/engagements`,{method:'POST',body:{code:fd.get('code'),title:fd.get('title'),summary:fd.get('summary'),status:fd.get('status'),phase:fd.get('phase'),targetAt:target?new Date(`${target}T12:00:00+09:00`).toISOString():null}});
        await renderProducts();state('제품 등록 완료');
      }catch(error){$('tradeProductFlash').textContent=`저장 실패: ${error.message}`;state('확인 필요');}
    });
  }
  async function renderProducts(){
    sectionTitle('제품 관리','공급사별 제품과 한국 판매 프로젝트를 한 화면에서 관리합니다.');
    accessSummary();state('제품 불러오는 중');
    const groups=await loadAllEngagements();
    const products=groups.flatMap(group=>group.engagements.map(item=>({...item,company:group.company})));
    const rows=products.length?`<div class="table-wrap"><table><thead><tr><th>공급사</th><th>제품</th><th>단계</th><th>상태</th><th>목표일</th><th>공급자 공유</th></tr></thead><tbody>${products.map(p=>`<tr><td><strong>${esc(p.company.display_name)}</strong><br><small>${esc(p.company.country_code||p.company.slug)}</small></td><td><strong>${esc(p.title)}</strong><br><small>${esc(p.code)}</small></td><td><span class="tag">${esc(phaseLabel(p.phase))}</span></td><td>${esc(productStatusLabel(p.status))}</td><td>${p.target_at?esc(new Date(p.target_at).toLocaleDateString('ko-KR')):'-'}</td><td><div class="actions"><a class="button" href="/${workspaceUrlSlug}/trade/products/${encodeURIComponent(p.code)}/supplier">공급자</a><a class="button" href="/${workspaceUrlSlug}/trade/products/${encodeURIComponent(p.code)}">소비자</a><a class="button" href="${base}/products/${encodeURIComponent(p.code)}">하위관리</a></div></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">등록된 제품이 없습니다. 공급사를 등록한 뒤 첫 제품을 등록해 주세요.</p>';
    $('mainPanel').innerHTML=`<section><div class="panel-head"><div><h2>전체 제품</h2><p class="empty">제품은 공급사에 연결되며 공급자는 자신의 회사 범위 안에서 해당 진행건과 공유기록만 확인합니다.</p></div></div>${rows}</section>${productEditor(companies[0]?.id||'')}`;
    bindProductEditor();state(`제품 ${products.length}건`);
  }
  function specsToText(specs=[]){
    return (Array.isArray(specs)?specs:[]).map(item=>`${item?.label||''}: ${item?.value||''}`.trim()).filter(Boolean).join('\n');
  }
  function specsFromText(text=''){
    return String(text||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
      const idx=line.indexOf(':');
      return idx>0?{label:line.slice(0,idx).trim(),value:line.slice(idx+1).trim()}:{label:line,value:''};
    }).slice(0,40);
  }
  async function loadPublicProfile(engagementId){
    const {data,error}=await sb.from('trade_product_public_profiles').select('*').eq('engagement_id',engagementId).maybeSingle();
    if(error)throw error;return data||null;
  }
  function publicProfileForm(product,profile={}){
    if(!access?.can_write)return '<p class="empty">현재 권한은 조회 전용입니다.</p>';
    return `<form id="tradePublicProfileForm" class="trade-form">
      <div class="trade-grid">
        <label>소비자 상품명<input name="publicName" required maxlength="240" value="${esc(profile.public_name||product.title||'')}"></label>
        <label>브랜드<input name="brand" maxlength="120" value="${esc(profile.brand||'')}"></label>
        <label>모델<input name="model" maxlength="120" value="${esc(profile.model||'')}"></label>
        <label>판매가(원)<input name="price" type="number" min="0" step="1" value="${profile.list_price_krw??''}"></label>
        <label>판매 상태<select name="saleStatus">
          <option value="preparing" ${profile.sale_status!=='available'&&profile.sale_status!=='sold_out'&&profile.sale_status!=='discontinued'?'selected':''}>판매 준비중</option>
          <option value="available" ${profile.sale_status==='available'?'selected':''}>구매 가능</option>
          <option value="sold_out" ${profile.sale_status==='sold_out'?'selected':''}>품절</option>
          <option value="discontinued" ${profile.sale_status==='discontinued'?'selected':''}>판매 종료</option>
        </select></label>
        <label>공개 상태<select name="publicationStatus">
          <option value="draft" ${profile.publication_status!=='published'?'selected':''}>비공개</option>
          <option value="published" ${profile.publication_status==='published'?'selected':''}>소비자 공개</option>
        </select></label>
        <label class="wide">한 줄 설명<textarea name="shortDescription" rows="3" maxlength="1200">${esc(profile.short_description||'')}</textarea></label>
        <label class="wide">공개 사양<textarea name="specs" rows="6" placeholder="정격전압: 220V&#10;정격출력: 3.0kW">${esc(specsToText(profile.public_specs))}</textarea></label>
        <label class="wide">에코디몰 구매 URL<input name="mallUrl" type="url" placeholder="https://ekodi.kr/ekodimall/p/..." value="${esc(profile.mall_public_url||'')}"></label>
        <label class="wide">대표 이미지 URL<input name="imageUrl" type="url" placeholder="https://..." value="${esc(profile.image_url||'')}"></label>
        <label class="wide">배송·설치 안내<textarea name="fulfillment" rows="3" maxlength="1600">${esc(profile.fulfillment||'')}</textarea></label>
        <label class="wide">A/S 안내<textarea name="afterSalesNote" rows="3" maxlength="1600">${esc(profile.after_sales_note||'')}</textarea></label>
      </div>
      <div class="actions"><button class="button primary" type="submit">소비자 공개정보 저장</button></div>
      <p class="empty">‘구매 가능’은 판매가와 에코디몰 구매 URL이 모두 있어야 저장됩니다. 공개상태가 ‘소비자 공개’일 때만 비로그인 사용자가 확인할 수 있습니다.</p>
      <p class="trade-flash" id="tradePublicProfileFlash"></p>
    </form>`;
  }
  function bindPublicProfileForm(product,profile){
    const form=$('tradePublicProfileForm');if(!form)return;
    form.addEventListener('submit',async event=>{
      event.preventDefault();const fd=new FormData(form);
      const price=String(fd.get('price')||'').trim();
      const saleStatus=String(fd.get('saleStatus')||'preparing');
      const mallUrl=String(fd.get('mallUrl')||'').trim();
      if(saleStatus==='available'&&(!price||!mallUrl)){
        $('tradePublicProfileFlash').textContent='구매 가능 상태에는 판매가와 에코디몰 구매 URL이 모두 필요합니다.';return;
      }
      const session=await currentSession();
      const row={
        engagement_id:product.id,product_code:product.code,
        public_name:String(fd.get('publicName')||product.title).trim(),
        brand:String(fd.get('brand')||'').trim(),model:String(fd.get('model')||'').trim(),
        short_description:String(fd.get('shortDescription')||'').trim(),
        public_specs:specsFromText(fd.get('specs')),
        list_price_krw:price?Number(price):null,
        sale_status:saleStatus,
        publication_status:String(fd.get('publicationStatus')||'draft'),
        mall_public_url:mallUrl||null,
        image_url:String(fd.get('imageUrl')||'').trim()||null,
        fulfillment:String(fd.get('fulfillment')||'').trim(),
        after_sales_note:String(fd.get('afterSalesNote')||'').trim(),
        updated_by:session?.user?.id||null,
        updated_at:new Date().toISOString()
      };
      try{
        state('공개정보 저장 중');
        const {error}=await sb.from('trade_product_public_profiles').upsert(row,{onConflict:'engagement_id'});
        if(error)throw error;
        $('tradePublicProfileFlash').textContent='저장했습니다.';
        await renderProductDetail(product.code);
      }catch(error){
        $('tradePublicProfileFlash').textContent=`저장 실패: ${error.message||error}`;state('확인 필요');
      }
    });
  }
  async function renderProductDetail(code){
    sectionTitle('제품 하위관리','제품 하나를 독립 운영 단위로 관리합니다.');
    accessSummary();state('제품 불러오는 중');
    const groups=await loadAllEngagements();
    const product=groups.flatMap(group=>group.engagements.map(item=>({...item,company:group.company}))).find(item=>String(item.code).toUpperCase()===String(code).toUpperCase());
    if(!product){$('mainPanel').innerHTML='<h2>제품을 찾을 수 없습니다.</h2><p class="empty">제품 코드 또는 관리 범위를 확인해 주세요.</p>';state('제품 없음');return;}
    const profile=await loadPublicProfile(product.id).catch(error=>{console.warn('public profile load failed',error);return null;});
    const publicUrl=`/${workspaceUrlSlug}/trade/products/${encodeURIComponent(product.code)}`;
    const supplierUrl=`${publicUrl}/supplier`;
    const saleLabel=profile?.sale_status==='available'?'구매 가능':profile?.sale_status==='sold_out'?'품절':profile?.sale_status==='discontinued'?'판매 종료':'판매 준비중';
    const publishLabel=profile?.publication_status==='published'?'소비자 공개':'비공개';
    $('mainPanel').innerHTML=`<section><div class="panel-head"><div><h2>${esc(product.title)}</h2><p class="empty">${esc(product.company.display_name)} · ${esc(product.code)}</p></div><span class="tag">${esc(phaseLabel(product.phase))}</span></div><div class="role-guide"><article class="role-card"><strong>에코디 구매·운영</strong><p>공급가·계약·인증·수입·판매정책·내부 의사결정을 관리합니다. 공급자와 소비자에게 비공개인 내부 영역입니다.</p></article><article class="role-card"><strong>공급자 협업</strong><p>공급자는 자기 회사의 이 제품에 한해 진행상황·요청·문서·공식기록을 공유합니다.</p><p><a class="button" href="${supplierUrl}">공급자 페이지</a></p></article><article class="role-card"><strong>소비자 구매</strong><p>현재 ${esc(publishLabel)} · ${esc(saleLabel)}. 공개 사양·판매가·배송/A/S 정보만 표시합니다.</p><p><a class="button primary" href="${publicUrl}">소비자 상품페이지</a></p></article></div></section><section style="margin-top:18px"><h2>제품 운영</h2><div class="service-list"><div class="service-row"><div><strong>현재 단계</strong><p>${esc(phaseLabel(product.phase))} · ${esc(productStatusLabel(product.status))}</p></div><a href="${base}/pipeline">전체 도입진행</a></div><div class="service-row"><div><strong>공급회사</strong><p>${esc(product.company.display_name)} · ${esc(product.company.country_code||product.company.slug)}</p></div><a href="${base}/companies">공급사 관리</a></div><div class="service-row"><div><strong>소비자 판매 채널</strong><p>${profile?.mall_public_url?'에코디몰 상품 연결됨':'에코디몰 상품 연결 대기'} · 결제·주문·배송 상태는 에코디몰이 담당합니다.</p></div><a href="/ekodimall/admin/products">에코디몰 상품관리</a></div></div></section><section class="editor-shell" style="margin-top:18px"><h2>소비자 공개 · 판매 설정</h2>${publicProfileForm(product,profile||{})}</section>`;
    bindPublicProfileForm(product,profile||{});
    state('제품 하위관리');
  }
  async function renderPipeline(){
    sectionTitle('도입 진행','계약·샘플·인증·수입·판매 준비를 제품별로 추적합니다.');
    accessSummary();state('진행현황 불러오는 중');
    const groups=await loadAllEngagements();
    const products=groups.flatMap(group=>group.engagements.map(item=>({...item,company:group.company})));
    const steps=['supplier_check','sample','certification','contract','import','sales_ready','sales','after_sales'];
    const cards=steps.map(step=>{
      const list=products.filter(p=>String(p.phase||'').toLowerCase()===step);
      return `<article class="role-card"><strong>${esc(phaseLabel(step))} · ${list.length}건</strong><p>${list.length?list.slice(0,4).map(p=>esc(p.title)+' · '+esc(p.company.display_name)).join('<br>'):'현재 제품 없음'}</p></article>`;
    }).join('');
    $('mainPanel').innerHTML=`<section><h2>제품 도입 8단계</h2><p class="empty">① 공급사 확인 → ② 샘플 → ③ 인증 → ④ 계약 → ⑤ 수입 → ⑥ 판매준비 → ⑦ 영업·판매 → ⑧ A/S. 각 단계의 상세 협의와 문서는 공급자 업무공간의 공유·공식 기록으로 남깁니다.</p><div class="role-guide">${cards}</div></section><section style="margin-top:18px"><h2>운영 원칙</h2><div class="service-list"><div class="service-row"><div><strong>에코디비즈 총괄 중간관리자</strong><p>전체 공급사·제품·단계를 조회하고 제품 등록, 진행상태 조정, 공급자 권한·공유 범위를 관리합니다.</p></div><a href="${base}/products">제품 관리</a></div><div class="service-row"><div><strong>제품 공급자</strong><p>자기 회사와 연결된 제품·거래만 보고 진행기록·문서·요청사항을 공유합니다. 다른 공급사 정보와 에코디 내부기록은 보이지 않습니다.</p></div><a href="/${workspaceUrlSlug}/trade">공급자 업무공간</a></div></div></section>`;
    state(`제품 ${products.length}건`);
  }
  const money=(value,currency='USD')=>new Intl.NumberFormat('ko-KR',{style:'currency',currency:currency||'USD',maximumFractionDigits:2}).format(Number(value)||0);
  function renderBuyers(){
    sectionTitle('바이어 관리','국가·담당자·WeChat·이메일을 포함한 바이어 원장을 관리합니다.');accessSummary();
    const rows=commercial.buyers.length?`<div class="table-wrap"><table><thead><tr><th>회사</th><th>국가</th><th>담당자</th><th>WeChat</th><th>Email</th><th>상태</th></tr></thead><tbody>${commercial.buyers.map(b=>`<tr><td><strong>${esc(b.company_name)}</strong></td><td>${esc(b.country_code||'-')}</td><td>${esc(b.contact_name||'-')}</td><td>${esc(b.wechat||'-')}</td><td>${esc(b.email||'-')}</td><td>${esc(b.status)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">등록된 바이어가 없습니다.</p>';
    const form=access?.can_write?`<section class="editor-shell"><h2>바이어 등록</h2><form id="tradeBuyerForm" class="trade-form"><div class="trade-grid"><label>회사명<input name="companyName" required maxlength="240"></label><label>국가 코드<input name="countryCode" maxlength="8" placeholder="US"></label><label>담당자<input name="contactName" maxlength="160"></label><label>WeChat<input name="wechat" maxlength="160"></label><label>Email<input name="email" type="email" maxlength="254"></label><label>상태<select name="status"><option value="active">운영</option><option value="paused">일시중지</option><option value="archived">보관</option></select></label></div><div class="actions"><button class="button primary" type="submit">바이어 저장</button></div><p id="tradeBuyerFlash" class="trade-flash"></p></form></section>`:'';
    $('mainPanel').innerHTML=`<section><h2>바이어 목록</h2>${rows}</section>${form}`;
    $('tradeBuyerForm')?.addEventListener('submit',async event=>{event.preventDefault();const fd=new FormData(event.currentTarget);try{state('바이어 저장 중');await api('/trade/buyers',{method:'POST',body:{workspace,...Object.fromEntries(fd)}});await loadCommercial();renderBuyers();state('바이어 저장 완료');}catch(error){$('tradeBuyerFlash').textContent=error.message;state('확인 필요');}});state(`바이어 ${commercial.buyers.length}개`);
  }
  async function productOptions(){const groups=await loadAllEngagements();return groups.flatMap(group=>group.engagements.map(item=>({...item,company:group.company})));}
  async function renderQuotations(){
    sectionTitle('견적 · 원가','구매·운송·검수·포장·보험 비용을 합산해 이익과 마진을 자동 계산합니다.');accessSummary();const products=await productOptions();
    const rows=commercial.quotations.length?`<div class="table-wrap"><table><thead><tr><th>견적번호</th><th>바이어</th><th>제품</th><th>매출</th><th>총원가</th><th>이익</th><th>마진</th><th></th></tr></thead><tbody>${commercial.quotations.map(q=>{const margin=Number(q.revenue)?Number(q.profit)/Number(q.revenue)*100:0;return `<tr><td><strong>${esc(q.quotation_no)}</strong><br><small>${esc(q.status)}</small></td><td>${esc(q.buyer_name)}</td><td>${esc(q.product_title||'-')}</td><td>${esc(money(q.revenue,q.currency))}</td><td>${esc(money(q.total_cost,q.currency))}</td><td>${esc(money(q.profit,q.currency))}</td><td>${margin.toFixed(1)}%</td><td><button class="button trade-print-quote" data-id="${esc(q.id)}" type="button">영문/PDF</button></td></tr>`}).join('')}</tbody></table></div>`:'<p class="empty">등록된 견적이 없습니다.</p>';
    const buyerOptions=commercial.buyers.filter(b=>b.status==='active').map(b=>`<option value="${esc(b.id)}">${esc(b.company_name)}</option>`).join('');
    const productList=products.map(p=>`<option value="${esc(p.id)}" data-supplier="${esc(p.company.id)}">${esc(p.title)} · ${esc(p.company.display_name)}</option>`).join('');
    const form=access?.can_write?`<section class="editor-shell"><h2>견적 작성</h2><form id="tradeQuoteForm" class="trade-form"><div class="trade-grid"><label>바이어<select name="buyerId" required><option value="">선택</option>${buyerOptions}</select></label><label>제품<select name="engagementId" id="quoteProduct" required><option value="">선택</option>${productList}</select><input type="hidden" name="supplierId" id="quoteSupplier"><label>통화<select name="currency"><option>USD</option><option>KRW</option><option>CNY</option><option>EUR</option></select></label><label>수량<input name="quantity" type="number" min="0.01" step="0.01" value="1" required></label><label>판매 단가<input name="unitPrice" type="number" min="0" step="0.01" value="0" required></label><label>구매원가<input name="purchase" type="number" min="0" step="0.01" value="0"></label><label>운송<input name="shipping" type="number" min="0" step="0.01" value="0"></label><label>검수<input name="inspection" type="number" min="0" step="0.01" value="0"></label><label>포장<input name="packing" type="number" min="0" step="0.01" value="0"></label><label>보험<input name="insurance" type="number" min="0" step="0.01" value="0"></label><label>기타<input name="other" type="number" min="0" step="0.01" value="0"></label><label>유효일<input name="validUntil" type="date"></label><label>상태<select name="status"><option value="draft">작성중</option><option value="sent">발송</option><option value="accepted">수락</option></select></label><label class="wide">메모<textarea name="notes" rows="3" maxlength="6000"></textarea></label></div><div id="quoteCalc" class="empty">금액을 입력하면 원가·이익·마진을 계산합니다.</div><div class="actions"><button class="button primary" type="submit">자동번호로 견적 저장</button></div><p id="tradeQuoteFlash" class="trade-flash"></p></form></section>`:'';
    $('mainPanel').innerHTML=`<section><h2>견적 목록</h2>${rows}</section>${form}`;
    const quoteForm=$('tradeQuoteForm');if(quoteForm){const calc=()=>{const fd=new FormData(quoteForm),n=k=>Number(fd.get(k))||0,revenue=n('quantity')*n('unitPrice'),cost=['purchase','shipping','inspection','packing','insurance','other'].reduce((s,k)=>s+n(k),0),profit=revenue-cost,margin=revenue?profit/revenue*100:0;$('quoteCalc').textContent=`매출 ${money(revenue,fd.get('currency'))} · 총원가 ${money(cost,fd.get('currency'))} · 이익 ${money(profit,fd.get('currency'))} · 마진 ${margin.toFixed(1)}%`;};quoteForm.addEventListener('input',calc);$('quoteProduct').addEventListener('change',event=>{$('quoteSupplier').value=event.target.selectedOptions[0]?.dataset.supplier||'';});quoteForm.addEventListener('submit',async event=>{event.preventDefault();try{await api('/trade/quotations',{method:'POST',body:{workspace,...Object.fromEntries(new FormData(quoteForm))}});await loadCommercial();await renderQuotations();state('견적 저장 완료');}catch(error){$('tradeQuoteFlash').textContent=error.message;}});calc();}
    document.querySelectorAll('.trade-print-quote').forEach(button=>button.addEventListener('click',()=>printQuotation(commercial.quotations.find(q=>q.id===button.dataset.id))));state(`견적 ${commercial.quotations.length}건`);
  }
  function printQuotation(q){if(!q)return;const popup=window.open('','_blank');if(!popup)return state('팝업 허용 필요');popup.opener=null;const margin=Number(q.revenue)?Number(q.profit)/Number(q.revenue)*100:0;popup.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(q.quotation_no)}</title><style>body{font:14px Arial;color:#172033;margin:48px}h1{font-size:28px}table{width:100%;border-collapse:collapse;margin-top:30px}th,td{border:1px solid #ccd4df;padding:12px;text-align:left}.total{font-weight:700}small{color:#667085}@media print{button{display:none}}</style></head><body><h1>EKODI Global Trading · Quotation</h1><p><strong>${esc(q.quotation_no)}</strong><br><small>Buyer: ${esc(q.buyer_name)} · Product: ${esc(q.product_title||'-')} · Valid until: ${esc(q.valid_until||'-')}</small></p><table><tr><th>Quantity</th><th>Unit Price</th><th>Revenue</th><th>Total Cost</th><th>Profit / Margin</th></tr><tr><td>${esc(q.quantity)}</td><td>${esc(money(q.unit_price,q.currency))}</td><td>${esc(money(q.revenue,q.currency))}</td><td>${esc(money(q.total_cost,q.currency))}</td><td class="total">${esc(money(q.profit,q.currency))} / ${margin.toFixed(1)}%</td></tr></table><p>${esc(q.notes||'')}</p><button onclick="print()">Print / Save PDF</button></body></html>`);popup.document.close();}
  function renderContracts(){
    sectionTitle('계약 관리','수락된 견적을 계약으로 전환하고 계약금·잔금·납품일을 추적합니다.');accessSummary();
    const rows=commercial.contracts.length?`<div class="table-wrap"><table><thead><tr><th>계약번호</th><th>견적</th><th>바이어</th><th>상태</th><th>계약금</th><th>잔금</th><th>납품일</th></tr></thead><tbody>${commercial.contracts.map(c=>`<tr><td><strong>${esc(c.contract_no)}</strong></td><td>${esc(c.quotation_no)}</td><td>${esc(c.buyer_name)}</td><td>${esc(c.status)}</td><td>${esc(money(c.deposit_amount))}</td><td>${esc(money(c.balance_amount))}</td><td>${esc(c.delivery_date||'-')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">등록된 계약이 없습니다.</p>';
    const options=commercial.quotations.filter(q=>!commercial.contracts.some(c=>c.quotation_id===q.id)).map(q=>`<option value="${esc(q.id)}">${esc(q.quotation_no)} · ${esc(q.buyer_name)}</option>`).join('');
    const form=access?.can_write?`<section class="editor-shell"><h2>계약 등록</h2><form id="tradeContractForm" class="trade-form"><div class="trade-grid"><label>견적<select name="quotationId" required><option value="">선택</option>${options}</select></label><label>상태<select name="status"><option value="preparing">준비</option><option value="signed">서명</option><option value="deposit_paid">계약금</option><option value="balance_paid">잔금</option><option value="delivering">납품중</option><option value="completed">완료</option></select></label><label>계약금<input name="deposit" type="number" min="0" step="0.01" value="0"></label><label>잔금<input name="balance" type="number" min="0" step="0.01" value="0"></label><label>납품일<input name="deliveryDate" type="date"></label><label class="wide">메모<textarea name="notes" rows="3" maxlength="6000"></textarea></label></div><div class="actions"><button class="button primary" type="submit">자동번호로 계약 저장</button></div><p id="tradeContractFlash" class="trade-flash"></p></form></section>`:'';
    $('mainPanel').innerHTML=`<section><h2>계약 목록</h2>${rows}</section>${form}`;$('tradeContractForm')?.addEventListener('submit',async event=>{event.preventDefault();try{await api('/trade/contracts',{method:'POST',body:{workspace,...Object.fromEntries(new FormData(event.currentTarget))}});await loadCommercial();renderContracts();state('계약 저장 완료');}catch(error){$('tradeContractFlash').textContent=error.message;}});state(`계약 ${commercial.contracts.length}건`);
  }
  function renderReports(){
    sectionTitle('이익 보고서','제품·거래·월별 예상이익을 동일한 원가 기준으로 집계합니다.');accessSummary();const quotes=commercial.quotations.filter(q=>q.status!=='cancelled');
    const revenue=quotes.reduce((s,q)=>s+Number(q.revenue||0),0),cost=quotes.reduce((s,q)=>s+Number(q.total_cost||0),0),profit=revenue-cost,margin=revenue?profit/revenue*100:0;
    const byProduct=new Map(),byMonth=new Map();for(const q of quotes){const product=q.product_title||'미지정',month=String(q.created_at||'').slice(0,7)||'미지정';byProduct.set(product,(byProduct.get(product)||0)+Number(q.profit||0));byMonth.set(month,(byMonth.get(month)||0)+Number(q.profit||0));}
    const list=map=>[...map.entries()].sort((a,b)=>b[1]-a[1]).map(([label,value])=>`<div class="service-row"><div><strong>${esc(label)}</strong><p>예상이익</p></div><span>${esc(money(value))}</span></div>`).join('')||'<p class="empty">집계할 견적이 없습니다.</p>';
    $('summaryCards').innerHTML=[card('예상 매출',money(revenue),'전체 견적'),card('총 원가',money(cost),'원가 6항목'),card('예상 이익',money(profit),'매출 - 원가'),card('평균 마진',margin.toFixed(1)+'%','예상이익 / 매출')].join('');$('mainPanel').innerHTML=`<section><h2>제품별 이익</h2><div class="service-list">${list(byProduct)}</div></section><section style="margin-top:18px"><h2>월별 이익</h2><div class="service-list">${list(byMonth)}</div></section>`;state('보고서 계산 완료');
  }
  function renderOverview(){
    sectionTitle('운영 홈','내 거래 범위와 다음 관리 행동을 한눈에 확인합니다.');accessSummary();
    const visible=companies.length,active=companies.filter(c=>c.status==='active').length;
    $('mainPanel').innerHTML=`<section id="scope"><h2>현재 관리 범위</h2><div class="service-list"><div class="service-row"><div><strong>${esc(scopeLabel(access?.scope_mode))}</strong><p>${access?.scope_mode==='all'?'현재와 앞으로 등록되는 모든 거래회사를 관리합니다.':`지정된 ${visible}개 거래회사만 접근합니다.`}</p></div><a href="${base}/companies">거래회사 보기</a></div><div class="service-row"><div><strong>활성 거래회사 ${active}개</strong><p>회사별 데이터와 업무는 동일한 권한 범위로 제한합니다.</p></div>${access?.can_manage_access?`<a href="${base}/access">관리자 지정</a>`:'<span class="tag">위임됨</span>'}</div></div></section>`;
    state(access?.role==='workspace_admin'?'전체관리자':'범위 관리자');
  }
  async function boot(){
    setHeader();
    try{
      const mod=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      sb=mod.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{detectSessionInUrl:false,persistSession:true}});
      $('workspaceLogout')?.addEventListener('click',async()=>{try{await sb.auth.signOut();}finally{location.assign(base);}});
      await consumeHandoff();const session=await currentSession();if(!session){authRequired();return;}
      await loadContext();await loadAuthorizedAdminScopes();renderAdminScopeSwitcher();await loadCompanies();if(section==='access')await loadAdmins();
      if(['overview','buyers','quotations','contracts','reports'].includes(section))await loadCommercial();
      if(section==='companies')renderCompanies();else if(section==='buyers')renderBuyers();else if(section==='products'&&productCode)await renderProductDetail(productCode);else if(section==='products')await renderProducts();else if(section==='quotations')await renderQuotations();else if(section==='contracts')renderContracts();else if(section==='reports')renderReports();else if(section==='pipeline')await renderPipeline();else if(section==='access')renderAccess();else renderOverview();
    }catch(error){
      console.error('trade admin bootstrap',error);if(error.status===401||error.message==='login_required'){authRequired();return;}
      sectionTitle('무역거래 관리자','현재 계정의 에코디비즈 무역 권한을 확인합니다.');$('summaryCards').innerHTML=card('접근','제한됨','권한 확인');
      $('mainPanel').innerHTML=`<h2>접근할 수 없습니다.</h2><p class="empty">에코디비즈 전체관리자이거나 하나 이상의 거래회사에 위임된 관리자만 사용할 수 있습니다.</p><p class="trade-flash">${esc(error.message)}</p>`;state('권한 없음');
    }
  }
  boot();
}

export function workspaceTradeAdminScript(){return new Response(`;((__name)=>{(${mountAdminRowLinkClick.toString()})();})((target)=>target);\n(${tradeAdminClient.toString()})(${JSON.stringify(ekodiBizAdminScopeSnapshot())},${JSON.stringify(tenantAdminPolicySnapshot())});`,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}
