import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// MY-SMS-BRIDGE-001 · 문자 트리거 관리 화면. 모든 읽기·쓰기는 본인 세션의 RPC로만 한다.
const cfg=window.EKODI_MY_CONFIG||{};
const $=selector=>document.querySelector(selector);
const enabled=Boolean(cfg.dataEnabled&&cfg.supabaseUrl&&cfg.supabasePublishableKey);
const sb=enabled?createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
const INGEST_URL='https://ekodi.kr/my/api/sms-bridge/ingest';
const CATEGORY_LABEL={otp:'인증(가림)',smishing_suspect:'⚠ 스미싱 의심',payment:'결제',delivery:'택배',schedule:'일정',ad:'광고',other:'기타'};
let session=null;
let category='';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const when=value=>value?new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'아직 없음';

function authTarget(){
  const target=new URL(cfg.authUrl||'https://ekodi.kr/auth/?site=my');
  target.searchParams.set('site','my');
  target.searchParams.set('return_to',location.href.split('#')[0]);
  return target.href;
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
function setAuthUi(){
  $('#authButton').textContent=enabled?(session?'로그아웃':'Google로 시작'):'운영 데이터 미연결';
  $('#authButton').disabled=!enabled;
  $('#gateLoginButton').disabled=!enabled;
  $('#loginGate').hidden=Boolean(session);
  $('#smsWorkspace').hidden=!session;
}
async function rpc(name,args={}){
  const {data,error}=await sb.rpc(name,args);
  if(error)throw new Error(error.message||'요청 실패');
  return data||{};
}

function renderDevices(devices=[]){
  const list=$('#deviceList');
  if(!devices.length){list.innerHTML='<li>연결된 휴대폰이 없습니다.</li>';return}
  list.innerHTML=devices.map(d=>`<li><span><strong>${esc(d.label)}</strong> · ${d.active?'연결됨':'해제됨'} · 마지막 수신 ${esc(when(d.last_seen_at))}</span>${d.active?`<button class="ghost danger" type="button" data-revoke="${esc(d.id)}">연결 해제</button>`:''}</li>`).join('');
}
function renderInbox(messages=[]){
  $('#inboxStatus').textContent=messages.length?'':'아직 받은 문자가 없습니다. 휴대폰 전달 앱에서 테스트 문자를 보내 보세요.';
  $('#inboxList').innerHTML=messages.map(m=>`<li class="${esc(m.category)}"><div class="sms-meta"><span class="sms-tag">${esc(CATEGORY_LABEL[m.category]||'기타')}</span><span>${esc(m.sender)}</span><time datetime="${esc(m.received_at)}">${esc(when(m.received_at))}</time></div><p class="sms-body">${esc(m.body)}</p></li>`).join('');
}
async function load(){
  try{
    const status=await rpc('my_sms_bridge_status');
    renderDevices(status.devices||[]);
    $('#inboxCount').textContent=`최근 30일 ${Number(status.message_count||0)}건`;
    const inbox=await rpc('my_sms_bridge_inbox',{p_limit:100,p_category:category||null});
    renderInbox(inbox.messages||[]);
  }catch(error){
    $('#inboxStatus').textContent=`문자 트리거를 불러오지 못했습니다: ${error.message}`;
  }
}

async function issue(event){
  event.preventDefault();
  try{
    const result=await rpc('my_sms_bridge_issue_device',{p_label:$('#deviceLabel').value.trim()||null});
    if(result.ok!==true){alert(result.error==='device_limit'?'휴대폰은 최대 3대까지 연결할 수 있습니다. 쓰지 않는 연결을 먼저 해제하세요.':'연결 키를 만들지 못했습니다.');return}
    $('#issuedToken').textContent=result.token;
    $('#ingestUrl').textContent=INGEST_URL;
    $('#examplePayload').textContent=JSON.stringify({token:result.token,from:'{{FromNumber}}',text:'{{Text}}',received_at:'{{OccurredAt}}'},null,2);
    $('#issued').hidden=false;
    $('#deviceLabel').value='';
    await load();
  }catch(error){alert(error.message)}
}

async function boot(){
  $('#authButton').addEventListener('click',async()=>{if(!enabled)return;if(!session){location.assign(authTarget());return}await sb.auth.signOut()});
  $('#gateLoginButton').addEventListener('click',()=>enabled&&location.assign(authTarget()));
  $('#issueForm').addEventListener('submit',issue);
  $('#copyToken').addEventListener('click',()=>navigator.clipboard?.writeText($('#issuedToken').textContent||''));
  $('#deviceList').addEventListener('click',async event=>{
    const id=event.target?.dataset?.revoke;if(!id)return;
    if(!confirm('이 휴대폰 연결을 해제할까요? 해제 후에는 이 키로 문자가 들어오지 않습니다.'))return;
    await rpc('my_sms_bridge_revoke_device',{p_device_id:id});await load();
  });
  document.querySelector('.sms-filters').addEventListener('click',event=>{
    const button=event.target.closest('[data-category]');if(!button)return;
    category=button.dataset.category||'';
    document.querySelectorAll('.sms-filters .chip').forEach(chip=>chip.classList.toggle('current',chip===button));
    load();
  });
  $('#purgeButton').addEventListener('click',async()=>{
    if(!confirm('저장된 문자를 모두 지울까요? 되돌릴 수 없습니다.'))return;
    const result=await rpc('my_sms_bridge_purge');$('#inboxStatus').textContent=`${Number(result.deleted||0)}건을 지웠습니다.`;await load();
  });
  if(sb){
    try{await handoff()}catch{}
    session=(await sb.auth.getSession()).data.session;
    sb.auth.onAuthStateChange((_event,next)=>{const was=Boolean(session);session=next;setAuthUi();if(session&&!was)load()});
  }
  setAuthUi();
  if(session)await load();
}
boot();
