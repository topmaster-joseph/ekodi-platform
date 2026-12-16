import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// YOUTUBE-DIRECT-UPLOAD-001 · 휴대폰 영상을 연결된 YouTube 채널로 바로 올린다.
// 영상은 에코디에 저장하지 않는다: 브라우저 → 에코디 게시 API → YouTube 업로드로 그대로 넘긴다.
// 사용 예: /my/youtube-upload/?site=ekodichurch  (교회 채널) · /my/youtube-upload/ (내 채널)
const config=window.EKODI_MY_CONFIG||{};
const $=id=>document.getElementById(id);
const enabled=Boolean(config.dataEnabled&&config.supabaseUrl&&config.supabasePublishableKey);
const sb=enabled?createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
export const API='https://ekodi.kr/marketing-publish-api';
export const MAX_BYTES=90*1024*1024;
export const SITE_LABELS=Object.freeze({ekodichurch:'에코디교회',ekodimission:'에코디선교회',ekodibiz:'에코디비즈'});

export function subjectFromLocation(href){
  const url=new URL(href);
  const site=String(url.searchParams.get('site')||'').trim().toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,60);
  return site?{type:'workspace',key:site,label:SITE_LABELS[site]||site}:{type:'person',key:'',label:'내'};
}
export function subjectQuery(subject){
  const q=new URLSearchParams({subject_type:subject.type});
  if(subject.key)q.set('subject_key',subject.key);
  return q.toString();
}
export function numberedTitle(base,index,total){
  const title=String(base||'').trim().slice(0,90);
  return total>1?`${title} (${index+1}/${total})`:title;
}
export function uploadErrorMessage(code){
  return ({
    VIDEO_TOO_LARGE:'영상이 너무 큽니다(90MB 이하).',
    CHANNEL_CONNECTION_RECONNECT_REQUIRED:'유튜브 연결이 끊어졌습니다. 위에서 다시 연결해 주세요.',
    YOUTUBE_CHANNEL_BINDING_MISMATCH:'연결된 구글 계정과 채널이 다릅니다. 다시 연결해 주세요.',
    SUBJECT_FORBIDDEN:'이 사이트의 채널을 관리할 권한이 없습니다.',
    SUBJECT_READ_ONLY:'이 사이트 채널은 읽기 권한만 있습니다.',
    AUTH_REQUIRED:'다시 로그인해 주세요.',
  })[code]||`올리지 못했습니다 (${code||'오류'}).`;
}

const subject=subjectFromLocation(location.href);
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
function status(id,text,kind=''){const el=$(id);el.textContent=text;el.className='yu-status'+(kind?' '+kind:'')}
let accessToken='';
const links=[];

const returnTo=new URL(location.href);returnTo.hash='';
const authUrl=new URL('https://ekodi.kr/auth/?site=my');
authUrl.searchParams.set('return_to',returnTo.href);
$('loginLink').href=authUrl.toString();

async function handoff(){
  if(!sb||!location.hash.startsWith('#'))return;
  const params=new URLSearchParams(location.hash.slice(1));
  const token=params.get('ekodi_token');
  if(!token)return;
  try{
    const {error}=await sb.auth.verifyOtp({token_hash:token,type:params.get('ekodi_type')||'email'});
    if(error){const {data:{session}}=await sb.auth.getSession();if(!session?.access_token)throw error}
  }finally{history.replaceState({},document.title,location.pathname+location.search)}
}

async function api(path,options={}){
  const sep=path.includes('?')?'&':'?';
  const r=await fetch(`${API}${path}${sep}${subjectQuery(subject)}`,{...options,headers:{'content-type':'application/json',authorization:`Bearer ${accessToken}`,...(options.headers||{})},cache:'no-store'});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(new Error(d.error||`HTTP_${r.status}`),{code:d.error||`HTTP_${r.status}`});
  return d;
}

function renderChannels(connections,channels){
  const youtube=channels.filter(c=>c.provider==='youtube'&&c.status==='active');
  const pending=connections.filter(c=>(c.discoveredChannels||[]).length&&/select/.test(String(c.status||'')));
  const pendingHtml=pending.map(c=>`<p>연결한 구글 계정에서 올릴 채널을 골라 주세요.</p>${(c.discoveredChannels||[]).map(ch=>`<button class="secondary" type="button" data-select="${esc(c.id)}" data-channel="${esc(ch.id)}">${esc(ch.title)} 선택</button>`).join(' ')}`).join('');
  const list=youtube.map(c=>`<li><strong>${esc(c.display_name||'YouTube')}</strong> · 연결됨</li>`).join('');
  $('channelBody').innerHTML=`${list?`<ul>${list}</ul>`:`<p>${esc(subject.label)} 유튜브 채널이 아직 연결되지 않았습니다. 채널 주인 구글 계정으로 한 번만 허용하면 됩니다.</p>`}${pendingHtml}<button class="${list?'ghost':'primary'}" type="button" data-connect>${list?'다른 채널 연결':'유튜브 채널 연결하기'}</button>`;
  $('channelSelect').innerHTML=youtube.map(c=>`<option value="${esc(c.id)}">${esc(c.display_name||'YouTube')}</option>`).join('');
  $('uploadCard').hidden=!youtube.length;
  $('channelBody').querySelector('[data-connect]')?.addEventListener('click',connect);
  $('channelBody').querySelectorAll('[data-select]').forEach(btn=>btn.addEventListener('click',()=>select(btn.dataset.select,btn.dataset.channel)));
}

async function load(){
  try{
    const [conn,chan]=await Promise.all([api('/v1/oauth/connections'),api('/v1/channels')]);
    renderChannels(conn.connections||[],chan.channels||[]);
    status('notice','');
  }catch(error){status('notice',uploadErrorMessage(error.code),'err')}
}
function channelMessage(text,kind=''){
  let el=document.getElementById('channelMsg');
  if(!el){el=document.createElement('p');el.id='channelMsg';el.setAttribute('role','status');$('channelBody').append(el)}
  el.textContent=text;el.className='yu-status'+(kind?' '+kind:'');
}
async function connect(event){
  const button=event?.currentTarget;if(button){button.disabled=true;button.textContent='구글 화면으로 이동하는 중…'}
  channelMessage('구글 연결 화면을 여는 중입니다.');
  try{const d=await api('/v1/oauth/youtube/start',{method:'POST',body:JSON.stringify({returnTo:location.origin+location.pathname+location.search})});location.assign(d.authorizeUrl)}
  catch(error){
    if(button){button.disabled=false;button.textContent='유튜브 채널 연결하기'}
    channelMessage(error.code==='CHANNEL_PLAN_UPGRADE_REQUIRED'?'이 사이트는 아직 채널 연결이 허용되지 않았습니다. 관리자에게 알려 주세요.':error.code==='CHANNEL_YOUTUBE_OAUTH_NOT_CONFIGURED'?'유튜브 연결 설정이 아직 준비되지 않았습니다. 관리자에게 알려 주세요.':uploadErrorMessage(error.code),'err');
  }
}
async function select(id,channel){
  try{await api(`/v1/oauth/connections/${encodeURIComponent(id)}/select`,{method:'POST',body:JSON.stringify({externalAccountId:channel})});await load()}
  catch(error){channelMessage(uploadErrorMessage(error.code),'err')}
}

function uploadOne(file,meta,row){
  return new Promise(resolve=>{
    const q=new URLSearchParams({title:meta.title,description:meta.description,privacy:meta.privacy});
    const xhr=new XMLHttpRequest();
    xhr.open('POST',`${API}/v1/channels/${encodeURIComponent(meta.channelId)}/videos?${q}&${subjectQuery(subject)}`);
    xhr.setRequestHeader('authorization',`Bearer ${accessToken}`);
    xhr.setRequestHeader('content-type',file.type||'video/mp4');
    const bar=row.querySelector('progress'),note=row.querySelector('span');
    xhr.upload.onprogress=e=>{if(e.lengthComputable){bar.value=e.loaded/e.total*100;note.textContent=bar.value>=100?'유튜브로 보내는 중…':`${Math.round(bar.value)}%`}};
    xhr.onload=()=>{let d={};try{d=JSON.parse(xhr.responseText||'{}')}catch{}
      if(xhr.status>=200&&xhr.status<300&&d.url){note.textContent='완료';resolve({ok:true,url:d.url,title:meta.title})}
      else{note.textContent=uploadErrorMessage(d.error);resolve({ok:false})}};
    xhr.onerror=()=>{note.textContent='네트워크 오류로 올리지 못했습니다.';resolve({ok:false})};
    xhr.send(file);
  });
}

async function uploadAll(){
  const files=[...$('files').files];
  const title=$('title').value.trim();
  if(!files.length){status('notice','영상을 골라 주세요.','err');return}
  if(!title){status('notice','제목을 입력해 주세요.','err');return}
  const big=files.find(f=>f.size>MAX_BYTES);
  if(big){status('notice',`${big.name}: ${uploadErrorMessage('VIDEO_TOO_LARGE')}`,'err');return}
  const button=$('uploadButton');button.disabled=true;
  $('fileList').innerHTML='';
  status('notice','올리는 중입니다. 화면을 닫지 마세요.');
  for(const [index,file] of files.entries()){
    const row=document.createElement('div');row.className='yu-file';
    row.innerHTML=`<strong>${esc(file.name)}</strong><progress max="100" value="0"></progress><span>대기</span>`;
    $('fileList').append(row);
    const result=await uploadOne(file,{channelId:$('channelSelect').value,title:numberedTitle(title,index,files.length),description:$('description').value,privacy:$('privacy').value},row);
    if(result.ok){links.push(result);$('resultCard').hidden=false;$('resultList').innerHTML=links.map(l=>`<li>${esc(l.title)}<br><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url)}</a></li>`).join('')}
  }
  button.disabled=false;
  status('notice',links.length?'완료되었습니다. 아래 링크를 쓰시면 됩니다.':'올리지 못했습니다.',links.length?'ok':'err');
}

async function start(){
  $('pageTitle').textContent=`${subject.label} 유튜브 채널로 영상 올리기`;
  if(!sb){status('notice','지금은 운영 데이터가 연결되지 않은 환경입니다.','err');return}
  try{await handoff()}catch{}
  const {data:{session}}=await sb.auth.getSession();
  accessToken=String(session?.access_token||'');
  $('loginLink').hidden=Boolean(accessToken);
  $('channelCard').hidden=!accessToken;
  if(!accessToken){status('notice','로그인하면 채널 연결과 영상 올리기가 열립니다.');return}
  status('notice','채널을 확인하고 있습니다.');
  await load();
}

if(typeof document!=='undefined'&&document.getElementById('uploadButton')){
  $('uploadButton').addEventListener('click',uploadAll);
  $('copyLinks').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(links.map(l=>l.url).join('\n'));status('notice','링크를 복사했습니다.','ok')}catch{status('notice','복사하지 못했습니다. 링크를 길게 눌러 복사해 주세요.','err')}});
  start();
}
