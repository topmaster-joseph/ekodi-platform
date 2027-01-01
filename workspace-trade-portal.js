const CSS=`:root{font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#17251f;background:#f6f8f5;--ink:#17251f;--muted:#6b7b72;--line:#dce5df;--green:#173f2b;--paper:#fff}*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 86% 0,#e7f3e8 0,transparent 32rem),#f6f8f5;color:var(--ink)}a{color:inherit}button,input,select,textarea{font:inherit}.top{min-height:56px;display:flex;align-items:center;gap:10px;padding:0 max(18px,calc((100vw - 1120px)/2));border-bottom:1px solid var(--line);background:rgba(255,255,255,.92);position:sticky;top:0;z-index:20;backdrop-filter:blur(12px)}.brand{flex:0 0 auto;font-weight:900;text-decoration:none;white-space:nowrap}.top h1{flex:0 0 auto;margin:0;padding-left:10px;border-left:1px solid var(--line);font-size:14px;font-weight:700;white-space:nowrap}.account{margin-left:auto;min-width:0;display:flex;gap:8px;align-items:center;font-size:13px}.account a{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:none;font-weight:700}.account button{flex:0 0 auto;white-space:nowrap}.quiet,.button{border:1px solid #cfdad3;background:#fff;color:#31463a;border-radius:9px;padding:8px 11px;text-decoration:none;cursor:pointer}.button.primary{background:var(--green);border-color:var(--green);color:#fff}.shell{width:min(1120px,calc(100% - 32px));margin:14px auto 40px}.notice{margin:0 0 10px;padding:10px 12px;border:1px solid #d2ded6;border-radius:10px;background:#fff;font-size:13px}.notice:empty{display:none}.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;padding:5px;border:1px solid var(--line);border-radius:12px;background:#fff}.tabs button{flex:1 1 auto;min-height:44px;padding:8px 12px;border:0;border-radius:9px;background:transparent;color:#42564a;font-size:14px;font-weight:700;white-space:nowrap;cursor:pointer}.tabs button[aria-selected="true"]{background:var(--green);color:#fff}.tabs button:focus-visible{outline:3px solid #688f75;outline-offset:1px}details.form>summary{cursor:pointer;font-size:13px;font-weight:700}.picker{display:grid;gap:5px;margin-bottom:12px;font-size:12px;color:#687970}.picker select{width:100%;min-height:44px;border:1px solid #d7e1da;border-radius:9px;padding:9px;background:#fff;color:#17251f}.panel{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:18px;margin-top:12px}.panel h2{font-size:16px;margin:0 0 12px}.hidden{display:none!important}.company-tabs{display:flex;flex-wrap:wrap;gap:8px}.company-tab{border:1px solid var(--line);background:#fff;border-radius:10px;padding:10px 12px;flex:1 1 160px;max-width:360px;text-align:left;cursor:pointer}.company-tab.active{border-color:#688f75;background:#eef5ef}.company-tab strong{display:block;font-size:13px}.company-tab small,.empty{color:var(--muted);font-size:11px}.list,.timeline{display:grid;gap:8px}.row{border:1px solid #e4ebe6;border-radius:11px;padding:12px;cursor:pointer}.row.active{border-color:#71957c;background:#f1f6f2}.row-head{display:flex;justify-content:space-between;gap:12px}.row h3,.record h3{min-width:0;overflow-wrap:anywhere;font-size:14px;margin:0}.row-head .tag{flex:0 0 auto;align-self:flex-start;white-space:nowrap}.row p,.record p{font-size:12px;color:var(--muted);margin:5px 0}.tag{font-size:11px;padding:3px 7px;border-radius:999px;background:#eef2ef;color:#5f7167}.tag.official{background:#fff3d8;color:#845b12}.record{border-left:3px solid #a8bcae;padding:10px 12px;background:#fafcf9;border-radius:0 10px 10px 0}.record.confirmed{border-left-color:#477457}.record p{white-space:pre-wrap}.record small{color:#839088;font-size:10px}.actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}.form{margin-top:14px;padding-top:14px;border-top:1px solid #edf1ee}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.fields label{display:grid;gap:5px;font-size:11px;color:#687970}.fields .wide{grid-column:1/-1}.fields input,.fields select,.fields textarea{width:100%;border:1px solid #d7e1da;border-radius:9px;padding:9px;background:#fff;color:#17251f}.flash{min-height:18px;font-size:11px;color:#9b5c13;margin-top:8px}@media(max-width:760px){.company-tab{max-width:none}.fields{grid-template-columns:1fr}.fields .wide{grid-column:auto}.fields input,.fields select,.fields textarea,.picker select{font-size:16px}.shell{width:min(100% - 20px,1120px);margin-top:10px}.top{padding:0 12px}}`;

function client(){
  const productRoute=location.pathname.match(/^\/ekodibiz\/trade\/products\/([^/]+)\/supplier\/?$/i);
  const requestedProductCode=productRoute?decodeURIComponent(productRoute[1]):'';
  const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
  const KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const API=`${SUPABASE_URL}/functions/v1/workspace-api`;
  const WORKSPACE='ekoditrade';
  // Retain the one-use proof only in memory while its SDK loads. Never leave
  // handoff credentials in an address while a third-party script is pending.
  const handoffParams=new URLSearchParams(location.hash.slice(1));
  const pendingProof=handoffParams.get('ekodi_token');
  const pendingProofType=handoffParams.get('ekodi_type')||'email';
  if(pendingProof)history.replaceState(null,document.title,location.pathname+location.search);
  const $=id=>document.getElementById(id);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const roleLabel=r=>({workspace_admin:'에코디비즈 전체관리자',trade_admin:'무역 전체관리자',trade_manager:'거래 운영관리자',trade_viewer:'조회 관리자',counterparty_admin:'상대회사 관리자',counterparty_member:'상대회사 관계자'}[r]||r||'-');
  const STATUS={prospecting:'발굴',negotiating:'협의',contracted:'계약',in_progress:'진행',on_hold:'보류',completed:'완료',cancelled:'취소'};
  const TYPE={progress:'진행',milestone:'주요 단계',official:'공식',decision:'결정',document:'문서',note:'메모'};
  const RECORD={draft:'초안',confirmed:'확정',superseded:'대체됨'};
  const MEMBER={pre_registered:'사전등록',active:'활성',disabled:'중지'};
  let activeTab='work',started=false,sb=null,companies=[],company=null,access=null,engagements=[],engagement=null,records=[];
  // 화면에 이미 보이는 상태는 되풀이하지 않는다. 저장 결과와 실패만 한 줄로 알린다(빈 문구 = 숨김).
  const QUIET=new Set(['로그인 필요','회사 연결 대기','거래 불러오는 중','권한 없음','연결 확인 지연']);
  const state=text=>{started=true;$('pageState').textContent=QUIET.has(text)?'':text;};
  const TABS=['work','records','members'];
  function showTab(id){
    const available=TABS.filter(name=>!$('tab-'+name).hidden);activeTab=available.includes(id)?id:'work';
    for(const name of TABS){const on=name===activeTab;$('tab-'+name).setAttribute('aria-selected',String(on));$('tab-'+name).tabIndex=on?0:-1;$('panel-'+name).classList.toggle('hidden',!on);}
  }
  function bindTabs(){
    $('tradeTabs').onclick=event=>{const tab=event.target.closest('[data-tab]');if(tab)showTab(tab.dataset.tab);};
    $('tradeTabs').onkeydown=event=>{const list=TABS.filter(name=>!$('tab-'+name).hidden);const at=list.indexOf(activeTab);const next={ArrowRight:(at+1)%list.length,ArrowLeft:(at-1+list.length)%list.length,Home:0,End:list.length-1}[event.key];if(next===undefined)return;event.preventDefault();showTab(list[next]);$('tab-'+activeTab).focus();};
  }
  async function session(){const {data,error}=await sb.auth.getSession();if(error)throw error;return data.session;}
  async function api(path,options={}){const s=await session();if(!s?.access_token)throw Object.assign(new Error('login_required'),{status:401});const headers={apikey:KEY,Authorization:`Bearer ${s.access_token}`,...(options.body?{'content-type':'application/json'}:{})};const response=await fetch(`${API}${path}`,{method:options.method||'GET',headers,body:options.body?JSON.stringify(options.body):undefined,cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.error||`api_${response.status}`),{status:response.status});return data;}
  async function consume(){
    if(!pendingProof)return;
    const {error}=await sb.auth.verifyOtp({token_hash:pendingProof,type:pendingProofType});
    if(error)throw error;
  }
  function login(){
    const url=new URL('https://ekodi.kr/auth/');
    const original=new URL(location.href);original.hash='';
    url.searchParams.set('site','trade');
    url.searchParams.set('return_to',original.href);
    location.assign(url.href);
  }
  function signedOut(){
    $('accountEmail').classList.add('hidden');$('logout').classList.add('hidden');$('companyPanel').classList.add('hidden');$('workPanel').classList.add('hidden');$('introPanel').classList.remove('hidden');
    $('introPanel').innerHTML='<h2>거래 관계자 로그인</h2><p class="empty">에코디비즈 관계자와 사전에 등록된 상대회사 관계자만 이용할 수 있습니다. 처음 한 번 로그인해 계정을 연결합니다.</p><div class="actions"><button class="button primary" id="loginButton" type="button">로그인</button></div>';
    $('loginButton').onclick=login;state('로그인 필요');
  }
  function renderCompanies(){
    $('introPanel').classList.add('hidden');$('companyPanel').classList.remove('hidden');
    if(!companies.length){$('companyTabs').innerHTML='<p class="empty">현재 계정에 연결된 공급회사가 없습니다. 에코디비즈 담당자가 회사를 등록하고 관계자를 승인하면 이곳에 표시됩니다.</p>';$('workPanel').classList.add('hidden');state('회사 연결 대기');return;}
    $('companyTabs').innerHTML=companies.map(c=>`<button type="button" class="company-tab ${company?.id===c.id?'active':''}" data-company="${escape(c.id)}"><strong>${escape(c.display_name)}</strong><small>${escape(c.country_code||c.slug)} · ${escape(roleLabel(c.access_role))}</small></button>`).join('');
    document.querySelectorAll('[data-company]').forEach(button=>button.onclick=()=>selectCompany(button.dataset.company));
  }
  function renderTabs(members){
    const canManage=access?.can_manage_members===true;
    $('tab-work').textContent=`제품 · 업무 ${engagements.length}`;$('tab-records').textContent=`공유 · 기록 ${records.length}`;
    $('tab-members').textContent=Array.isArray(members)?`관계자 ${members.length}`:'관계자';$('tab-members').hidden=!canManage;
    showTab(activeTab);
  }
  function recordPicker(){
    if(engagements.length<2)return engagement?`<h2>${escape(engagement.title)}</h2>`:'';
    return `<label class="picker">거래 선택<select id="recordEngagement">${engagements.map(item=>`<option value="${escape(item.id)}" ${item.id===engagement?.id?'selected':''}>${escape(item.title)}</option>`).join('')}</select></label>`;
  }
  function engagementRows(){
    if(!engagements.length)return '<p class="empty">등록된 거래가 없습니다.</p>';
    return `<div class="list">${engagements.map(item=>`<div class="row ${engagement?.id===item.id?'active':''}" data-engagement="${escape(item.id)}"><div class="row-head"><h3>${escape(item.title)}</h3><span class="tag">${escape(STATUS[item.status]||item.status)}</span></div><p>${escape(item.code||'')} · ${escape(item.phase||'진행단계 미지정')}</p></div>`).join('')}</div>`;
  }
  function engagementForm(){
    if(!access?.can_write)return '';const item=engagement||{};
    const statuses=['prospecting','negotiating','contracted','in_progress','on_hold','completed','cancelled'];
    return `<details class="form"${item.id?'':' open'}><summary>${item.id?'거래정보 수정':'새 거래 등록'}</summary><form id="engagementForm"><div class="fields"><label>거래코드<input name="code" required maxlength="80" value="${escape(item.code||'')}"></label><label>상태<select name="status">${statuses.map(value=>`<option value="${value}" ${item.status===value?'selected':''}>${STATUS[value]}</option>`).join('')}</select></label><label class="wide">거래명<input name="title" required maxlength="240" value="${escape(item.title||'')}"></label><label>현재 단계<input name="phase" maxlength="120" value="${escape(item.phase||'')}"></label><label>목표일<input name="targetAt" type="date" value="${escape((item.target_at||'').slice(0,10))}"></label><label class="wide">요약<textarea name="summary" rows="3" maxlength="6000">${escape(item.summary||'')}</textarea></label></div><div class="actions"><button class="button primary" type="submit">${item.id?'거래정보 저장':'새 거래 등록'}</button></div><p class="flash" id="engagementFlash"></p></form></details>`;
  }
  function recordRows(){
    if(!engagement)return '<p class="empty">「제품 · 업무」 탭에서 거래를 선택하면 진행기록을 볼 수 있습니다.</p>';
    if(!records.length)return '<p class="empty">아직 공유된 진행기록이 없습니다.</p>';
    return `<div class="timeline">${records.map(item=>`<article class="record ${item.status==='confirmed'?'confirmed':''}"><div class="row-head"><h3>${escape(item.title)}</h3><span class="tag ${['official','decision'].includes(item.record_type)?'official':''}">${escape(TYPE[item.record_type]||item.record_type)} · ${escape(RECORD[item.status]||item.status)}</span></div><p>${escape(item.body||'')}</p><small>${escape(new Date(item.event_at).toLocaleString('ko-KR'))} · ${item.visibility==='shared'?'양사 공유':'내부'}</small><div class="actions">${item.visibility==='shared'?`<button class="button" type="button" data-ack="${escape(item.id)}">확인 기록</button>`:''}${access?.can_create_official&&item.status==='draft'?`<button class="button primary" type="button" data-confirm="${escape(item.id)}">공식 확정</button>`:''}</div></article>`).join('')}</div>`;
  }
  function recordForm(){
    if(!engagement||!access?.can_write)return '';
    const types=access?.can_create_official?['progress','milestone','official','decision','document','note']:['progress','milestone','document','note'];
    const visibility=access?.side==='ekodibiz'?'<option value="shared">양사 공유</option><option value="internal">에코디비즈 내부</option>':'<option value="shared">양사 공유</option>';
    return `<details class="form"><summary>기록 추가</summary><form id="recordForm"><div class="fields"><label>기록유형<select name="recordType">${types.map(value=>`<option value="${value}">${TYPE[value]}</option>`).join('')}</select></label><label>공개범위<select name="visibility">${visibility}</select></label><label class="wide">제목<input name="title" maxlength="240" required></label><label class="wide">내용<textarea name="body" rows="5" maxlength="12000"></textarea></label></div><div class="actions"><button class="button primary" type="submit">진행기록 추가</button></div><p class="flash" id="recordFlash"></p></form></details>`;
  }
  async function loadMembers(){if(!access?.can_manage_members)return null;try{return await api(`/trade/partner/companies/${company.id}/members`);}catch{return null;}}
  function memberPanel(data){
    if(!access?.can_manage_members){$('panel-members').innerHTML='';renderTabs();return;}
    const members=Array.isArray(data?.members)?data.members:[];renderTabs(data?members:null);
    $('panel-members').innerHTML=`${data?'':'<p class="flash">관계자 목록을 불러오지 못했습니다. 새로고침해 주세요.</p>'}${members.length?`<div class="list">${members.map(member=>`<div class="row"><div class="row-head"><h3>${escape(member.email)}</h3><span class="tag">${escape(roleLabel(member.role))}</span></div><p>${escape(MEMBER[member.status]||member.status)}</p></div>`).join('')}</div>`:data?'<p class="empty">등록된 회사 관계자가 없습니다.</p>':''}<form id="memberForm" class="form"><div class="fields"><label>이메일<input type="email" name="email" required maxlength="254"></label><label>권한<select name="role"><option value="counterparty_member">회사 관계자</option><option value="counterparty_admin">회사 관리자</option></select></label><label>상태<select name="status"><option value="pre_registered">사전등록</option><option value="active">활성</option><option value="disabled">중지</option></select></label></div><div class="actions"><button class="button primary" type="submit">관계자 저장</button></div><p class="flash" id="memberFlash"></p></form>`;
    $('memberForm').onsubmit=async event=>{event.preventDefault();const fd=new FormData(event.currentTarget);try{await api(`/trade/partner/companies/${company.id}/members`,{method:'POST',body:{email:fd.get('email'),role:fd.get('role'),status:fd.get('status')}});memberPanel(await loadMembers());state('관계자 저장 완료');}catch(error){$('memberFlash').textContent=error.message;}};
  }
  async function renderWork(){
    $('workPanel').classList.remove('hidden');renderTabs();$('engagementList').innerHTML=engagementRows();$('engagementEditor').innerHTML=engagementForm();$('recordPicker').innerHTML=recordPicker();$('recordList').innerHTML=recordRows();$('recordEditor').innerHTML=recordForm();
    document.querySelectorAll('[data-engagement]').forEach(element=>element.onclick=()=>selectEngagement(element.dataset.engagement));
    const picker=$('recordEngagement');if(picker)picker.onchange=()=>selectEngagement(picker.value);
    const engagementEditor=$('engagementForm');if(engagementEditor)engagementEditor.onsubmit=saveEngagement;
    const recordEditor=$('recordForm');if(recordEditor)recordEditor.onsubmit=saveRecord;
    document.querySelectorAll('[data-ack]').forEach(button=>button.onclick=()=>ackRecord(button.dataset.ack));
    document.querySelectorAll('[data-confirm]').forEach(button=>button.onclick=()=>confirmRecord(button.dataset.confirm));
    memberPanel(await loadMembers());
  }
  async function selectCompany(id){
    company=companies.find(item=>item.id===id)||companies[0];engagement=null;records=[];renderCompanies();state('거래 불러오는 중');
    const data=await api(`/trade/partner/companies/${company.id}/engagements`);access=data.access;engagements=Array.isArray(data.engagements)?data.engagements:[];engagement=(requestedProductCode?engagements.find(item=>String(item.code||'').toUpperCase()===requestedProductCode.toUpperCase()):null)||engagements[0]||null;
    if(engagement){const recordData=await api(`/trade/partner/engagements/${engagement.id}/records`);records=Array.isArray(recordData.records)?recordData.records:[];}
    await renderWork();state('');
  }
  async function selectEngagement(id){
    engagement=engagements.find(item=>item.id===id)||null;records=[];
    if(engagement){const data=await api(`/trade/partner/engagements/${engagement.id}/records`);records=Array.isArray(data.records)?data.records:[];}
    await renderWork();state('');
  }
  async function saveEngagement(event){
    event.preventDefault();const fd=new FormData(event.currentTarget);const target=fd.get('targetAt');
    try{await api(`/trade/partner/companies/${company.id}/engagements`,{method:'POST',body:{id:engagement?.id||null,code:fd.get('code'),title:fd.get('title'),summary:fd.get('summary'),status:fd.get('status'),phase:fd.get('phase'),targetAt:target?new Date(`${target}T12:00:00+09:00`).toISOString():null}});await selectCompany(company.id);state('제품 진행 저장 완료');}catch(error){$('engagementFlash').textContent=error.message;state('확인 필요');}
  }
  async function saveRecord(event){
    event.preventDefault();const fd=new FormData(event.currentTarget);
    try{await api(`/trade/partner/engagements/${engagement.id}/records`,{method:'POST',body:{recordType:fd.get('recordType'),visibility:fd.get('visibility'),title:fd.get('title'),body:fd.get('body')}});await selectEngagement(engagement.id);state('기록 추가 완료');}catch(error){$('recordFlash').textContent=error.message;state('확인 필요');}
  }
  async function ackRecord(id){try{await api(`/trade/partner/records/${id}/ack`,{method:'POST',body:{acknowledgement:'acknowledged'}});await selectEngagement(engagement.id);state('확인 기록됨');}catch(error){state(`확인 실패 · ${error.message}`);}}
  async function confirmRecord(id){try{await api(`/trade/partner/records/${id}/confirm`,{method:'POST',body:{}});await selectEngagement(engagement.id);state('공식 기록 확정');}catch(error){state(`확정 실패 · ${error.message}`);}}
  async function boot(){
    const mod=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');sb=mod.createClient(SUPABASE_URL,KEY,{auth:{detectSessionInUrl:false,persistSession:true}});await consume();const current=await session();
    if(!current){signedOut();return;}const person=current.user?.user_metadata||{};$('accountEmail').textContent=person.full_name||person.name||current.user?.email||'마이페이지';$('accountEmail').title=current.user?.email||'';$('accountEmail').classList.remove('hidden');$('logout').classList.remove('hidden');$('logout').onclick=async()=>{await sb.auth.signOut();signedOut();};
    try{
      await api('/trade/partner/claim',{method:'POST',body:{workspace:WORKSPACE}}).catch(()=>null);
      const data=await api(`/trade/partner/companies?workspace=${encodeURIComponent(WORKSPACE)}`);companies=Array.isArray(data.companies)?data.companies:[];renderCompanies();
      if(companies.length)await selectCompany(companies[0].id);else state('회사 연결 대기');
    }catch(error){$('introPanel').classList.remove('hidden');$('introPanel').innerHTML=`<h2>접근할 수 없습니다.</h2><p class="empty">에코디비즈 관계자 또는 승인된 무역 상대회사 관계자 계정이 필요합니다.</p><p class="flash">${escape(error.message)}</p>`;state('권한 없음');}
  }
  // Unavailable SDK/API calls must not leave the page stuck at "checking".
  const startupWatchdog=setTimeout(()=>{
    if(started)return;
    state('연결 확인 지연');
    $('introPanel').innerHTML='<h2>연결 확인이 지연되고 있습니다.</h2><p class="empty">계정이나 회사 권한이 확인되지 않았습니다. 안전하게 다시 시도해 주세요.</p><button class="button" id="tradeRetry" type="button">다시 확인</button>';
    $('tradeRetry').onclick=()=>location.reload();
  },12000);
  bindTabs();
  boot().catch(error=>{console.error('trade partner portal',error);signedOut();})
    .finally(()=>clearTimeout(startupWatchdog));
}

export function tradePartnerPage(){return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow,noarchive"><title>거래업무 · 에코디비즈</title><link rel="stylesheet" href="/workspace-trade-portal.css"></head><body><header class="top" data-ekodi-page-account><a class="brand" href="https://ekodi.kr/ekodibiz">EKODIBIZ</a><h1>거래업무</h1><div class="account"><a id="accountEmail" class="hidden" href="/ekodibiz/?view=my" data-ekodi-user-content></a><button id="logout" class="quiet hidden" type="button" data-ekodi-page-logout>로그아웃</button></div></header><main class="shell" data-surface="PRIVATE TRADE WORKSPACE"><p class="notice" id="pageState" role="status"></p><section id="introPanel" class="panel"><p class="empty">계정과 회사 연결을 확인하고 있습니다.</p></section><section id="companyPanel" class="hidden" aria-label="내 공급회사"><div id="companyTabs" class="company-tabs"></div></section><section id="workPanel" class="hidden"><div class="tabs" id="tradeTabs" role="tablist" aria-label="거래업무 메뉴"><button type="button" role="tab" id="tab-work" data-tab="work" aria-controls="panel-work" aria-selected="true">제품 · 업무</button><button type="button" role="tab" id="tab-records" data-tab="records" aria-controls="panel-records" aria-selected="false">공유 · 기록</button><button type="button" role="tab" id="tab-members" data-tab="members" aria-controls="panel-members" aria-selected="false" hidden>관계자</button></div><section class="panel" id="panel-work" role="tabpanel" aria-labelledby="tab-work"><div id="engagementList"></div><div id="engagementEditor"></div></section><section class="panel hidden" id="panel-records" role="tabpanel" aria-labelledby="tab-records"><div id="recordPicker"></div><div id="recordList"></div><div id="recordEditor"></div></section><section class="panel hidden" id="panel-members" role="tabpanel" aria-labelledby="tab-members"></section></section></main><script src="/workspace-trade-portal.js" defer></script></body></html>`,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; style-src 'self'; script-src 'self' https://cdn.jsdelivr.net; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://cdn.jsdelivr.net; img-src 'self' data: https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",'x-ekodi-route':'trade-partner-workspace'}})}
export function tradePartnerCss(){return new Response(CSS,{headers:{'content-type':'text/css; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}})}
// Wrangler/esbuild keepNames injects __name(...) calls into client.toString().
// The Worker's own helper is not part of that serialized browser function, so
// keep a private compatible helper in the served script itself.
export const TRADE_PORTAL_NAME_PRELUDE='(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n';
export function tradePartnerScript(){return new Response(`${TRADE_PORTAL_NAME_PRELUDE}(${client.toString()})();})();`,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}
export function isTradePartnerPath(pathname){return /^\/ekodibiz\/trade\/?$/i.test(pathname)||/^\/ekodibiz\/trade\/products\/[^/]+\/supplier\/?$/i.test(pathname)}
