import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// PERSONAL-CREDENTIAL-VAULT-001: the browser never stores a secret. A revealed value is shown
// for 30 seconds in memory only, then removed from the page.
const cfg=window.EKODI_MY_CONFIG||{};
const $=selector=>document.querySelector(selector);
const enabled=Boolean(cfg.dataEnabled&&cfg.supabaseUrl&&cfg.supabasePublishableKey);
const sb=enabled?createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
const API='/my/api/vault';
const KIND_LABEL={password:'비밀번호',recovery_code:'복구 코드',api_key:'API 키',totp_seed:'OTP 시드',secure_note:'보안 메모'};
const ERROR_LABEL={
  reauth_required:'보안을 위해 5분 안에 다시 로그인해야 합니다. "본인 다시 확인"을 눌러 주세요.',
  vault_not_enabled:'계정금고가 아직 켜지지 않았습니다.',vault_key_missing:'계정금고 암호 키가 아직 등록되지 않았습니다.',
  vault_owner_not_configured:'계정금고 사용자가 아직 지정되지 않았습니다.',vault_not_enabled_for_account:'이 계정은 아직 계정금고를 쓸 수 없습니다.',
  auth_required:'로그인이 필요합니다.',not_found:'항목을 찾지 못했습니다.',
  invalid_email:'이메일 주소를 확인해 주세요.',owner_only:'금고 주인만 공유를 관리할 수 있습니다.',
};
let session=null;

const text=(value)=>document.createTextNode(String(value??''));
function el(tag,attrs={},...children){
  const node=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs))k==='class'?node.className=v:node.setAttribute(k,v);
  for(const child of children)node.append(child instanceof Node?child:text(child));
  return node;
}
function message(code){return ERROR_LABEL[code]||'요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'}

function authTarget(){
  const target=new URL(cfg.authUrl||'https://ekodi.kr/auth/?site=my');
  target.searchParams.set('site','my');
  target.searchParams.set('return_to',location.href.split('#')[0]);
  return target.toString();
}
async function handoff(){
  if(!sb||!location.hash.startsWith('#'))return;
  const params=new URLSearchParams(location.hash.slice(1));
  const token=params.get('ekodi_token');
  if(!token)return;
  const {error}=await sb.auth.verifyOtp({token_hash:token,type:params.get('ekodi_type')||'email'});
  history.replaceState({},document.title,`${location.pathname}${location.search}`);
  if(error)throw error;
}
async function api(path,init={}){
  const {data}=await sb.auth.getSession();
  session=data.session;
  if(!session)return {ok:false,error:'auth_required'};
  const res=await fetch(API+path,{...init,headers:{'content-type':'application/json',authorization:`Bearer ${session.access_token}`,...(init.headers||{})},credentials:'omit',cache:'no-store'});
  return res.json().catch(()=>({ok:false,error:'vault_operation_failed'}));
}

function setAuthUi(){
  $('#authButton').textContent=enabled?(session?'로그아웃':'Google로 시작'):'운영 데이터 미연결';
  $('#authButton').disabled=!enabled;
  $('#loginGate').hidden=Boolean(session);
  $('#vaultWorkspace').hidden=!session;
}

function renderItems(items){
  const list=$('#itemList');
  list.replaceChildren();
  if(!items.length){list.append(el('li',{class:'hint'},'아직 저장된 계정이 없습니다.'));return}
  for(const item of items){
    const secretSlot=el('div',{class:'secret-slot'});
    const open=el('button',{type:'button'},'열기');
    const reveal=el('button',{type:'button',class:'ghost'},'보기');
    const remove=el('button',{type:'button',class:'ghost danger'},'삭제');
    // One tap: reveal, copy while this page still has focus, then open the site in a new tab
    // (still inside the click's 5-second user activation window).
    open.addEventListener('click',async()=>{
      open.disabled=true;
      const out=await api(`/items/${item.id}/reveal`,{method:'POST',body:'{}'});
      open.disabled=false;
      secretSlot.replaceChildren();
      if(!out.ok){secretSlot.append(el('span',{class:'hint'},message(out.error)));return}
      let copied=false;
      try{await navigator.clipboard.writeText(out.secret);copied=true}catch{}
      let opened=false;
      if(item.site_url){const tab=window.open(item.site_url,'_blank');if(tab){tab.opener=null;opened=true}}
      if(copied)secretSlot.append(el('span',{class:'hint'},opened||!item.site_url?'비밀번호를 복사했습니다. 열린 사이트의 비밀번호 칸에 붙여넣으세요.':'비밀번호를 복사했습니다. 팝업이 막혀 사이트를 열지 못했습니다.'));
      else secretSlot.append(el('code',{},out.secret),el('span',{class:'hint'},'복사가 막혀 직접 표시합니다. 30초 뒤 가려짐'));
      setTimeout(()=>secretSlot.replaceChildren(),(out.maskAfterSeconds||30)*1000);
    });
    reveal.addEventListener('click',async()=>{
      reveal.disabled=true;
      const out=await api(`/items/${item.id}/reveal`,{method:'POST',body:'{}'});
      reveal.disabled=false;
      secretSlot.replaceChildren();
      if(!out.ok){secretSlot.append(el('span',{class:'hint'},message(out.error)));return}
      const copy=el('button',{type:'button',class:'ghost'},'복사');
      copy.addEventListener('click',()=>navigator.clipboard?.writeText(out.secret).then(()=>{copy.textContent='복사됨'}).catch(()=>{}));
      secretSlot.append(el('code',{},out.secret),copy,el('span',{class:'hint'},'30초 뒤 가려짐'));
      setTimeout(()=>secretSlot.replaceChildren(),(out.maskAfterSeconds||30)*1000);
    });
    remove.addEventListener('click',async()=>{
      if(!confirm(`"${item.display_name}" 항목을 영구 삭제할까요?`))return;
      const out=await api(`/items/${item.id}`,{method:'DELETE'});
      if(!out.ok){secretSlot.replaceChildren(el('span',{class:'hint'},message(out.error)));return}
      await load();
    });
    let host='';
    try{host=item.site_url?new URL(item.site_url).hostname:''}catch{}
    const details=[item.account_label,item.login_hint,host].filter(Boolean).join(' · ');
    const line=el('div',{class:'line',title:[item.display_name,details,item.note].filter(Boolean).join(' · ')},el('strong',{},item.display_name),details?el('span',{},' · '+details):'');
    if(item.login_hint){
      line.classList.add('copyable');
      line.addEventListener('click',()=>navigator.clipboard?.writeText(item.login_hint).then(()=>{secretSlot.replaceChildren(el('span',{class:'hint'},'아이디를 복사했습니다.'));setTimeout(()=>secretSlot.replaceChildren(),4000)}).catch(()=>{}));
    }
    const row=el('li',{class:'vault-item'},line,el('div',{class:'actions'},open,reveal,remove));
    list.append(row);
    list.append(el('li',{},secretSlot));
  }
}

async function loadMembers(){
  const out=await api('/members');
  const card=$('#shareCard');
  card.hidden=!(out.ok&&out.canManage);
  if(card.hidden)return;
  const list=$('#memberList');
  list.replaceChildren();
  if(!out.members.length){list.append(el('li',{class:'hint'},'아직 함께 쓰는 사람이 없습니다.'));return}
  for(const member of out.members){
    const remove=el('button',{type:'button',class:'ghost'},'해제');
    remove.addEventListener('click',async()=>{
      if(!confirm(`${member.email} 의 공유를 해제할까요?`))return;
      const res=await api('/members',{method:'DELETE',body:JSON.stringify({email:member.email})});
      $('#memberStatus').textContent=res.ok?'공유를 해제했습니다.':message(res.error);
      await loadMembers();
    });
    list.append(el('li',{class:'vault-item'},el('div',{class:'line'},member.email),el('div',{class:'actions'},remove)));
  }
}

async function load(){
  const out=await api('/items');
  if(!out.ok){$('#vaultStatus').textContent=message(out.error);renderItems([]);return}
  $('#vaultStatus').textContent=`저장된 계정 ${out.items.length}개${out.role==='member'?' · 공유 금고':''}`;
  $('#freshNote').textContent=out.freshSignIn?'본인 확인 완료 · 5분 동안 열기·보기·삭제 가능':'열기·보기·삭제 전에 "본인 확인"이 필요할 수 있어요.';
  renderItems(out.items);
  await loadMembers();
}

async function bootstrap(){
  setAuthUi();
  const status=await fetch(API+'/status',{cache:'no-store'}).then(r=>r.json()).catch(()=>null);
  if(!status?.enabled){$('#vaultStatus').textContent=message(status?.reason)}
  if(!enabled)return;
  try{await handoff()}catch{}
  const {data}=await sb.auth.getSession();
  session=data.session;
  setAuthUi();
  if(session&&status?.enabled)await load();
}

$('#authButton').addEventListener('click',async()=>{
  if(!enabled)return;
  if(!session){location.assign(authTarget());return}
  await sb.auth.signOut();session=null;setAuthUi();
});
$('#gateLoginButton').addEventListener('click',()=>location.assign(authTarget()));
$('#reauthButton').addEventListener('click',async()=>{await sb.auth.signOut();location.assign(authTarget())});
$('#addForm').addEventListener('submit',async(event)=>{
  event.preventDefault();
  const form=event.currentTarget;
  const body=Object.fromEntries(new FormData(form).entries());
  body.secret_kind='password';
  $('#formStatus').textContent='암호화해서 저장하는 중…';
  const out=await api('/items',{method:'POST',body:JSON.stringify(body)});
  form.elements.secret.value='';
  if(!out.ok){$('#formStatus').textContent=message(out.error);return}
  form.reset();
  $('#formStatus').textContent='저장했습니다.';
  await load();
});
$('#memberForm').addEventListener('submit',async(event)=>{
  event.preventDefault();
  const form=event.currentTarget;
  const out=await api('/members',{method:'POST',body:JSON.stringify({email:form.elements.email.value})});
  $('#memberStatus').textContent=out.ok?'공유했습니다. 그 사람이 이메일로 로그인하면 같은 금고가 보입니다.':message(out.error);
  if(out.ok){form.reset();await loadMembers()}
});
bootstrap();
