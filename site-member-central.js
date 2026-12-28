// SITE-ADMIN-MEMBER-SEARCH-001 (2026-12-28 회장 지시): 관리자 등록 때 기존 회원을 검색해 고르고, 실제 로그인 여부로 상태를 표시한다.
// 배경: 관리자·권한 화면은 사이트 명단(customer_access_grants)만 보는데 회의록·회계 등은 중앙 로그인 명단(site_access_registry)을 본다.
//  - 사이트 명단의 last_verified_at 은 옛 로그인 경로에서만 기록돼, 통합로그인으로 쓰는 관리자가 계속 「인증 대기」로 보였다.
//  - 사이트 명단에만 등록하면 회의록·회계가 열리지 않았다. 「사이트 관리자」로 등록하면 중앙 명단에도 함께 등록한다.
// 권한: 중앙 명단은 최고관리자 본인의 로그인 토큰으로만 읽고 쓴다(DB의 is_platform_admin 규칙이 판정, 서비스 키 없음).
const URL_BASE='https://renzehysxirjilvdxacv.supabase.co';
const KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
export const CENTRAL_MEMBER_SITES=Object.freeze({cgma:'cgma'});
export const CENTRAL_ADMIN_GRANT_ROLES=Object.freeze(['owner','admin']);
const CENTRAL_LABELS=Object.freeze({tenant_admin:'사이트 관리자',store_owner:'점주',store_staff:'점포 직원',member:'정회원',platform_admin:'최고관리자'});
const RANK=['platform_admin','tenant_admin','store_owner','store_staff','member'];
const LIVE=new Set(['active','pre_registered']);
const lower=value=>String(value||'').trim().toLowerCase();
const line=(note,label)=>(String(note||'').match(new RegExp('^'+label+':[ \\t]*(.+)$','m'))||[])[1]?.trim()||'';
const compact=value=>lower(value).replace(/\s+/g,'');

// 중앙 명단 + 가입신청 → 이메일당 한 사람. 이름은 신청서의 성명, 없으면 명단 메모의 이름을 쓴다.
export function buildCentralPeople(registry=[],requests=[]){
  const people=new Map();
  const person=email=>{const key=lower(email);if(!people.has(key))people.set(key,{email:key,name:'',store:'',roles:[]});return people.get(key)};
  for(const row of registry){if(!lower(row?.email)||!LIVE.has(row.status))continue;const p=person(row.email);p.roles.push(String(row.role));
    const named=String(row.note||'').match(/^([가-힣]{2,5}) · /);if(named&&!p.name)p.name=named[1]}
  for(const row of requests){const p=people.get(lower(row?.email));if(!p)continue;p.name=line(row.applicant_note,'신청자 성명')||p.name;p.store=String(row.business_name||'').trim()||p.store}
  return [...people.values()].map(p=>{const role=RANK.find(item=>p.roles.includes(item))||p.roles[0]||'';return {...p,role,roleLabel:CENTRAL_LABELS[role]||role,isAdmin:role==='tenant_admin'||role==='platform_admin'}})
    .sort((a,b)=>(a.name||a.email).localeCompare(b.name||b.email,'ko'));
}
export function searchCentralPeople(people=[],query=''){
  const q=compact(query);return q?people.filter(p=>compact([p.name,p.store,p.email].join(' ')).includes(q)).slice(0,8):[];
}
// 명단의 「로그인 전」을 실제 로그인 기록으로 바로잡는다. 중지·만료는 건드리지 않는다.
export function applyCentralLogins(members=[],logins=new Map()){
  return members.map(m=>{const seen=logins.get(lower(m.email));return m.status==='pre_registered'&&seen?{...m,status:'active',lastLoginAt:m.lastLoginAt||seen}:m});
}
export function loginSeenAt(lookup,email){
  const seen=(lookup?.people||[]).flatMap(p=>p.identities||[]).filter(i=>i.status==='active'&&i.emailVerified&&lower(i.email)===lower(email)).map(i=>i.lastSeenAt||i.linkedAt).filter(Boolean).sort();
  return seen.at(-1)||'';
}

export function createCentralMembers({workspace,getToken,fetcher=(...args)=>fetch(...args)}){
  const site=CENTRAL_MEMBER_SITES[lower(workspace)]||'';
  async function call(path,options={}){
    const token=await getToken();if(!token)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});
    const response=await fetcher(URL_BASE+path,{...options,cache:'no-store',headers:{apikey:KEY,authorization:'Bearer '+token,'content-type':'application/json',...(options.headers||{})}});
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw Object.assign(new Error(data?.message||data?.error||'중앙 명단 오류 '+response.status),{status:response.status});
    return data;
  }
  let tenantId='',people=[];
  async function load(){
    if(!site)return people;
    const [registry,requests]=await Promise.all([
      call('/rest/v1/site_access_registry?select=email,role,status,note,tenant_id&site_key=eq.'+site+'&limit=1000'),
      call('/rest/v1/site_access_requests?select=email,business_name,applicant_note,requested_at&site_key=eq.'+site+'&status=eq.approved&order=requested_at.asc&limit=1000'),
    ]);
    const tenants=[...new Set((registry||[]).map(row=>row.tenant_id).filter(Boolean))];
    tenantId=tenants.length===1?tenants[0]:'';
    people=buildCentralPeople(registry||[],requests||[]);return people;
  }
  async function logins(emails=[]){
    const found=new Map();
    await Promise.all(emails.slice(0,20).map(async email=>{try{const at=loginSeenAt(await call('/functions/v1/access-api/admin/person?q='+encodeURIComponent(email)),email);if(at)found.set(lower(email),at)}catch{/* 확인하지 못하면 원래 상태를 그대로 둔다 */}}));
    return found;
  }
  async function verify(email,expected){
    const rows=await call('/rest/v1/site_access_registry?select=status&site_key=eq.'+site+'&role=eq.tenant_admin&email=eq.'+encodeURIComponent(lower(email)));
    if((rows||[]).some(row=>LIVE.has(row.status))!==expected)throw new Error('중앙 명단에 저장되지 않았습니다. 최고관리자 계정인지 확인해 주세요.');
  }
  async function grant(email,name=''){
    if(!site||!tenantId)throw new Error('중앙 명단에서 이 사이트를 확인하지 못했습니다.');
    const row={email:lower(email),site_key:site,tenant_id:tenantId,role:'tenant_admin',status:'active',source:'site_admin_screen',note:(name?name+' · ':'')+'사이트 관리자',plan:'standard',updated_at:new Date().toISOString()};
    await call('/rest/v1/site_access_registry?on_conflict=email,site_key,tenant_id,role',{method:'POST',headers:{prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row)});
    await verify(email,true);
  }
  async function revoke(email){
    if(!site)return;
    await call('/rest/v1/site_access_registry?site_key=eq.'+site+'&role=eq.tenant_admin&email=eq.'+encodeURIComponent(lower(email)),{method:'PATCH',headers:{prefer:'return=minimal'},body:JSON.stringify({status:'revoked',updated_at:new Date().toISOString()})});
    await verify(email,false);
  }
  return {site,load,logins,grant,revoke,find:email=>people.find(p=>p.email===lower(email))||null,search:query=>searchCentralPeople(people,query)};
}

export function mountMemberSearch({form,central}){
  const doc=form.ownerDocument,el=(tag,attrs={},text='')=>{const n=doc.createElement(tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text)n.textContent=text;return n};
  const input=el('input',{type:'search',placeholder:'이름, 상호, 이메일로 찾기',autocomplete:'off','data-member-search':''});
  const label=el('label',{style:'grid-column:1/-1;width:100%'},'기존 회원 검색');label.append(input);
  const list=el('div',{'data-member-search-results':'',role:'group','aria-label':'회원 검색 결과',style:'grid-column:1/-1;width:100%;display:grid;gap:6px'});
  const show=()=>{
    const query=input.value.trim();if(!query){list.replaceChildren();return}
    const found=central.search(query);
    if(!found.length){list.replaceChildren(el('p',{class:'empty',style:'margin:0'},'로그인한 회원 중에는 없습니다. 아래에 이름과 로그인 이메일을 직접 입력해 주세요.'));return}
    list.replaceChildren(...found.map(p=>{
      const button=el('button',{type:'button',class:'button',style:'display:block;width:100%;height:auto;min-height:44px;text-align:left;white-space:normal;overflow-wrap:anywhere'});
      button.append(el('strong',{},[p.name||'이름 미등록',p.store].filter(Boolean).join(' · ')),el('br'),el('small',{},p.email+' · '+p.roleLabel));
      button.onclick=()=>{form.elements.displayName.value=p.name;form.elements.email.value=p.email;if(p.isAdmin&&[...form.elements.role.options].some(o=>o.value==='admin'))form.elements.role.value='admin';input.value='';list.replaceChildren(el('p',{class:'empty',style:'margin:0'},(p.name||p.email)+(p.isAdmin?' 님은 이미 중앙 명단의 사이트 관리자입니다. 등록하면 이 목록에도 표시됩니다.':' 님을 선택했습니다. 권한을 확인하고 「등록 · 재활성」을 눌러 주세요.')))};
      return button;
    }));
  };
  input.addEventListener('input',show);input.addEventListener('keydown',event=>{if(event.key==='Enter')event.preventDefault()});
  form.prepend(label,list);
}
