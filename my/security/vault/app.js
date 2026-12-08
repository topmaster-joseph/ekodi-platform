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
    const reveal=el('button',{type:'button'},`${KIND_LABEL[item.secret_kind]||'비밀값'} 보기`);
    const remove=el('button',{type:'button',class:'ghost'},'삭제');
    reveal.addEventListener('click',async()=>{
      reveal.disabled=true;
      const out=await api(`/items/${item.id}/reveal`,{method:'POST',body:'{}'});
      reveal.disabled=false;
      secretSlot.replaceChildren();
      if(!out.ok){secretSlot.append(el('p',{class:'hint'},message(out.error)));return}
      const code=el('code',{},out.secret);
      const copy=el('button',{type:'button',class:'ghost'},'복사');
      copy.addEventListener('click',()=>navigator.clipboard?.writeText(out.secret).then(()=>{copy.textContent='복사됨'}).catch(()=>{}));
      secretSlot.append(code,copy,el('p',{class:'hint'},'30초 뒤 자동으로 가려집니다.'));
      setTimeout(()=>secretSlot.replaceChildren(),(out.maskAfterSeconds||30)*1000);
    });
    remove.addEventListener('click',async()=>{
      if(!confirm(`"${item.display_name}" 항목을 영구 삭제할까요?`))return;
      const out=await api(`/items/${item.id}`,{method:'DELETE'});
      if(!out.ok){secretSlot.replaceChildren(el('p',{class:'hint'},message(out.error)));return}
      await load();
    });
    const meta=[item.account_label,item.login_hint&&`아이디 ${item.login_hint}`,item.site_url].filter(Boolean).join(' · ');
    list.append(el('li',{class:'vault-item'},
      el('strong',{},item.display_name),
      el('span',{class:'meta'},meta||'—'),
      item.note?el('span',{class:'meta'},item.note):'',
      el('div',{class:'actions'},reveal,remove),
      secretSlot));
  }
}

async function load(){
  const out=await api('/items');
  if(!out.ok){$('#vaultStatus').textContent=message(out.error);renderItems([]);return}
  $('#vaultStatus').textContent=`저장된 계정 ${out.items.length}개`;
  $('#freshNote').textContent=out.freshSignIn?'방금 본인 확인을 마쳤습니다. 5분 동안 보기·삭제가 가능합니다.':'보기·삭제 전에 "본인 다시 확인"이 필요할 수 있습니다.';
  renderItems(out.items);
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
bootstrap();
