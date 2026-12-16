import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// MY-SMS-BRIDGE-001 · 문자 트리거 관리 화면. 모든 읽기·쓰기는 본인 세션의 RPC로만 한다.
// 연결은 "주소 하나"로 끝낸다: 전달 앱에는 /my/api/sms-bridge/in/<키> 주소만 넣으면 된다.
const config=window.EKODI_MY_CONFIG||{};
const $=id=>document.getElementById(id);
const enabled=Boolean(config.dataEnabled&&config.supabaseUrl&&config.supabasePublishableKey);
const sb=enabled?createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
export const INGEST_BASE='https://ekodi.kr/my/api/sms-bridge/in/';
export const APP_PACKAGE='kr.ekodi.sms';
export const APP_RELEASE_URL='/my/sms/download/release.json';
const isAndroid=/Android/i.test(navigator.userAgent||'');

// 에코디 문자앱에 연결 주소를 넘기는 안드로이드 링크. 앱은 ekodi.kr 문자함 주소만 받아들이고 연결 전에 한 번 더 묻는다.
export function appConnectHref(url){
  const fallback=encodeURIComponent('https://ekodi.kr/my/sms/?app=missing#app');
  return `intent://connect?url=${encodeURIComponent(url)}#Intent;scheme=ekodisms;package=${APP_PACKAGE};S.browser_fallback_url=${fallback};end`;
}

async function loadAppRelease(){
  try{
    const response=await fetch(APP_RELEASE_URL,{cache:'no-store'});
    const release=await response.json();
    if(!response.ok||release.available!==true||!/^[a-f0-9]{64}$/.test(String(release.sha256||'')))throw new Error('pending');
    $('appVersion').textContent=`· v${release.versionName} · ${Math.max(1,Math.round(Number(release.sizeBytes||0)/1024))}KB`;
    $('appSha').textContent=release.sha256;
    $('appDownload').hidden=false;
    status('appPending',isAndroid?'':'안드로이드 휴대폰의 브라우저에서 이 페이지를 열어 내려받으세요.');
  }catch{
    $('appDownload').hidden=true;
    $('appSha').textContent='준비 중';
    status('appPending','앱 설치 파일을 준비하고 있습니다. 그동안은 아래 "다른 문자 전달 앱" 방법으로 연결할 수 있습니다.');
  }
}
const CATEGORY_LABEL={otp:'인증(가림)',smishing_suspect:'⚠ 스미싱 의심',payment:'결제',delivery:'택배',schedule:'일정',ad:'광고',other:'기타'};
let category='';
let issuedUrl='';
let devices=[];

const returnTo=new URL(location.href);returnTo.hash='';
const authUrl=new URL('https://ekodi.kr/auth/?site=my');
authUrl.searchParams.set('return_to',returnTo.href);
$('loginLink').href=authUrl.toString();

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const when=value=>value?new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'아직 없음';
function status(id,text,kind=''){const el=$(id);el.textContent=text;el.className='sms-status'+(kind?' '+kind:'')}

// Same one-time My EKODI auth handoff as /my/app.js and /my/points/app.js.
let handoffOnce=null;
function handoff(){return handoffOnce||=redeemHandoff()}
async function redeemHandoff(){
  if(!sb||!location.hash.startsWith('#'))return;
  const params=new URLSearchParams(location.hash.slice(1));
  const token=params.get('ekodi_token');
  if(!token)return;
  try{
    const {error}=await sb.auth.verifyOtp({token_hash:token,type:params.get('ekodi_type')||'email'});
    if(error){const {data:{session}}=await sb.auth.getSession();if(!session?.access_token)throw error}
  }finally{history.replaceState({},document.title,location.pathname+location.search)}
}

async function rpc(name,args={}){
  const {data,error}=await sb.rpc(name,args);
  if(error)throw new Error(error.message||'요청 실패');
  return data||{};
}

function renderDevices(list=[]){
  devices=list;
  const active=list.filter(d=>d.active);
  $('connectState').textContent=active.length?`· 연결 ${active.length}대`:'';
  $('deviceList').innerHTML=active.map(d=>`<li><span><strong>${esc(d.label)}</strong> · 마지막 수신 ${esc(when(d.last_seen_at))}</span><button class="ghost danger" type="button" data-revoke="${esc(d.id)}">연결 해제</button></li>`).join('');
  if(active.length&&!issuedUrl)$('connectStart').querySelector('p').textContent='이미 만든 연결이 있습니다. 에코디 문자앱을 연결하려면 위의 "에코디 문자앱에 바로 연결"을 누르세요. 다른 앱용 주소가 필요하면 새로 만드세요(최대 3대).';
}
function renderInbox(messages=[]){
  status('inboxStatus',messages.length?'':'아직 받은 문자가 없습니다.');
  $('inboxList').innerHTML=messages.map(m=>`<li class="${esc(m.category)}"><div class="sms-meta"><span class="sms-tag">${esc(CATEGORY_LABEL[m.category]||'기타')}</span><span>${esc(m.sender)}</span><time datetime="${esc(m.received_at)}">${esc(when(m.received_at))}</time></div><p class="sms-body">${esc(m.body)}</p></li>`).join('');
}
async function load(){
  try{
    const state=await rpc('my_sms_bridge_status');
    renderDevices(state.devices||[]);
    $('inboxCount').textContent=`· 최근 30일 ${Number(state.message_count||0)}건`;
    const inbox=await rpc('my_sms_bridge_inbox',{p_limit:100,p_category:category||null});
    renderInbox(inbox.messages||[]);
  }catch(error){status('inboxStatus',`문자함을 불러오지 못했습니다: ${error.message}`,'err')}
}

async function issue(){
  $('issueButton').disabled=true;
  try{
    const result=await rpc('my_sms_bridge_issue_device',{p_label:'내 휴대폰'});
    if(result.ok!==true){alert(result.error==='device_limit'?'휴대폰은 최대 3대까지 연결됩니다. 아래에서 쓰지 않는 연결을 먼저 해제하세요.':'주소를 만들지 못했습니다.');return}
    issuedUrl=INGEST_BASE+result.token;
    $('ingestUrl').textContent=issuedUrl;
    $('appConnect').href=appConnectHref(issuedUrl);
    if(!isAndroid)$('appConnect').textContent='에코디 문자앱 연결은 안드로이드 휴대폰에서';
    $('connectStart').hidden=true;$('connectDone').hidden=false;
    await load();
  }catch(error){alert(error.message)}
  finally{$('issueButton').disabled=false}
}

// 한 번 누르면: 새 연결 주소를 만들고 곧바로 에코디 문자앱을 연다(주소 복사·붙여넣기 없음).
// 브라우저가 서버 응답 뒤의 자동 앱 열기를 막을 수 있으므로, 주소가 준비되면 "앱 열기" 링크를 직접 누르게 한다.
// 아직 한 번도 문자를 받지 않은 이전 앱 연결은 새 연결로 대체한다(누를 때마다 연결이 쌓이지 않게).
// 앱이 열리면 이 페이지가 가려진다(visibilitychange). 2.5초 뒤에도 그대로 보이면 앱이 안 열린 것으로 보고 안내한다.
const APP_NOT_OPENED='앱이 열리지 않았습니다. ① 에코디 문자앱이 설치되어 있지 않다면 위의 "에코디 문자앱 내려받기"로 먼저 설치한 뒤 "에코디 문자앱 열기"를 다시 누르세요. ② 이미 설치했다면 아래 "주소 복사"를 누르고 앱에서 "복사한 주소 붙여넣기"를 누르세요.';
const APP_MISSING='에코디 문자앱이 이 휴대폰에 설치되어 있지 않아 열 수 없었습니다. 위의 "에코디 문자앱 내려받기"로 설치한 뒤, "에코디 문자앱에 바로 연결"을 다시 누르세요.';
let appLeftPage=false;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')appLeftPage=true});
window.addEventListener('pagehide',()=>{appLeftPage=true});
function openApp(){
  appLeftPage=false;
  try{location.href=appConnectHref(issuedUrl)}catch{}
  setTimeout(()=>{if(!appLeftPage&&document.visibilityState==='visible')status('appQuickStatus',APP_NOT_OPENED,'err')},2500);
}
export function appMissingFromUrl(href){
  try{return new URL(href).searchParams.get('app')==='missing'}catch{return false}
}
function showOpenLink(){
  const href=appConnectHref(issuedUrl);
  $('appConnect').href=href;
  $('appOpenLink').href=href;
  $('appOpenLink').hidden=false;
  $('appQuickConnect').hidden=true;
  $('ingestUrl').textContent=issuedUrl;
  $('connectStart').hidden=true;$('connectDone').hidden=false;
  status('appQuickStatus','연결 주소가 준비됐습니다. 앱이 자동으로 안 열리면 위의 "에코디 문자앱 열기"를 누르고, 앱에서 "연결"을 누르세요.','ok');
}
async function quickConnect(){
  const button=$('appQuickConnect');
  button.disabled=true;
  status('appQuickStatus','연결 주소를 만들고 있습니다…');
  try{
    const stale=devices.filter(d=>d.active&&d.label==='에코디 문자앱'&&!d.last_seen_at);
    for(const d of stale){try{await rpc('my_sms_bridge_revoke_device',{p_device_id:d.id})}catch{}}
    const result=await rpc('my_sms_bridge_issue_device',{p_label:'에코디 문자앱'});
    if(result.ok!==true){status('appQuickStatus',result.error==='device_limit'?'휴대폰은 최대 3대까지 연결됩니다. 아래 휴대폰 연결에서 쓰지 않는 연결을 먼저 해제하세요.':'연결 주소를 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.','err');return}
    issuedUrl=INGEST_BASE+result.token;
    showOpenLink();
    openApp();
    await load();
  }catch(error){status('appQuickStatus',`연결하지 못했습니다: ${error.message}`,'err')}
  finally{button.disabled=false}
}

async function sendTest(){
  if(!issuedUrl)return;
  status('testResult','테스트 문자를 보내는 중입니다…');
  try{
    const response=await fetch(issuedUrl,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({from:'EKODI',text:'[에코디 테스트] 문자 트리거 연결이 정상입니다.'})});
    const data=await response.json().catch(()=>({}));
    if(response.ok&&data.ok){status('testResult','✅ 연결 정상! 문자함에 테스트 문자가 들어왔습니다.','ok');await load()}
    else status('testResult',`연결 확인 실패 (${data.error||response.status}). 잠시 뒤 다시 시도해 주세요.`,'err');
  }catch{status('testResult','네트워크 오류로 테스트하지 못했습니다.','err')}
}

async function start(){
  loadAppRelease();
  if(appMissingFromUrl(location.href)){status('appQuickStatus',APP_MISSING,'err');try{const clean=new URL(location.href);clean.searchParams.delete('app');history.replaceState(null,'',clean.pathname+clean.search+clean.hash)}catch{}}
  if(!sb){status('notice','지금은 운영 데이터가 연결되지 않은 환경입니다.','err');return}
  try{await handoff()}catch{}
  const {data:{session}}=await sb.auth.getSession();
  const signedIn=Boolean(session?.access_token);
  $('loginLink').hidden=signedIn;
  $('smsWorkspace').hidden=!signedIn;
  $('smsInbox').hidden=!signedIn;
  if(!signedIn){status('notice','로그인하면 내 문자함과 연결 주소가 열립니다. 문자는 본인만 볼 수 있습니다.');return}
  status('notice','');
  $('appQuickConnect').hidden=!isAndroid;
  await load();
}

$('issueButton').addEventListener('click',issue);
$('appQuickConnect').addEventListener('click',quickConnect);
$('appOpenLink').addEventListener('click',event=>{if(!issuedUrl)return;event.preventDefault();openApp()});
$('copyUrl').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(issuedUrl);status('testResult','주소를 복사했습니다. 전달 앱의 웹훅 주소 칸에 붙여넣으세요.','ok')}catch{status('testResult','복사가 막혔습니다. 주소를 길게 눌러 직접 복사하세요.','err')}});
$('testButton').addEventListener('click',sendTest);
$('deviceList').addEventListener('click',async event=>{
  const id=event.target?.dataset?.revoke;if(!id)return;
  if(!confirm('이 휴대폰 연결을 해제할까요? 해제하면 그 주소로는 문자가 더 들어오지 않습니다.'))return;
  await rpc('my_sms_bridge_revoke_device',{p_device_id:id});await load();
});
document.querySelector('.sms-filters').addEventListener('click',event=>{
  const button=event.target.closest('[data-category]');if(!button)return;
  category=button.dataset.category||'';
  document.querySelectorAll('.sms-filters .chip').forEach(chip=>chip.classList.toggle('current',chip===button));
  load();
});
$('purgeButton').addEventListener('click',async()=>{
  if(!confirm('저장된 문자를 모두 지울까요? 되돌릴 수 없습니다.'))return;
  const result=await rpc('my_sms_bridge_purge');status('inboxStatus',`${Number(result.deleted||0)}건을 지웠습니다.`,'ok');await load();
});
if(sb)sb.auth.onAuthStateChange(event=>{if(event==='SIGNED_IN'||event==='SIGNED_OUT')start()});
start();
