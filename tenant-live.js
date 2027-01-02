(()=>{'use strict';
const API='/api/realtime',SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co',PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',cfg=document.body.dataset,$=id=>document.getElementById(id),params=new URLSearchParams(location.search),LANDSCAPE={width:1280,height:720},PORTRAIT={width:720,height:1280};
const state={room:null,pc:null,session:null,local:null,screen:null,program:null,canvas:null,ctx:null,canvasStream:null,animationFrame:null,remote:new MediaStream(),hosting:false,isLive:false,closing:false,viewerMutedFallback:false,viewerTracks:[],viewerLanguage:'original',recording:null,studioPrepared:false,destinationCatalogLoaded:false,overlayDrag:null,overlays:new Map(),extraCameras:new Map(),participantPulls:new Map(),participantPublish:null,presenterHidden:false,chatMessages:[],chatTimer:null,participantTimer:null,participantWatchMode:'',managementCameraTimer:null,managementCameraPair:null,managementDeviceKey:'',managementDeviceStream:null,managementDevicePc:null,managementDeviceSession:null,managementFacing:'environment',orientation:'landscape',cameraFit:'contain',liveTimer:null,liveStartedAt:0};
const LANGUAGE_LABELS=Object.freeze({original:'원음',ko:'한국어',en:'English',zh:'中文',ja:'日本語',vi:'Tiếng Việt',mn:'Монгол'});
// 교회 마이페이지 안(같은 출처 프레임)에서 열면 교회 사이트의 로그인(Supabase 저장 세션)을 그대로 쓴다.
// 이전에는 플랫폼 로그인 표식만 보아, 마이페이지로 로그인한 진행자도 「방송 시작」이 권한 확인에서 멈췄다(2026-12-24).
function siteSessionToken(){try{const raw=localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token');const s=raw&&JSON.parse(raw);const v=s&&(s.currentSession||s.session||s);return v&&v.access_token&&Number(v.expires_at||0)>Date.now()/1000+30?v.access_token:''}catch{return''}}
function token(){try{return sessionStorage.getItem('ekodi-auth-token')||siteSessionToken()}catch{return siteSessionToken()}}
// 2026-12-25: 마이페이지에 로그인해 있어도 저장 세션의 접근 토큰이 만료되면(약 1시간) 방송설정이 「로그인 후 선택」으로 보였다.
// 같은 출처 마이페이지(교회)의 토큰 갱신 함수를 먼저 쓰고, 없으면 저장 세션의 갱신 토큰으로 한 번 새로 받아 같은 자리에 저장한다.
let siteRefreshing=null;
async function siteSessionRefresh(){
  try{const fn=window.parent!==window&&window.parent.ekodiChurchToken;if(typeof fn==='function'){const t=await fn();if(t)return t}}catch{}
  const KEY='sb-renzehysxirjilvdxacv-auth-token';
  siteRefreshing??=(async()=>{try{const raw=JSON.parse(localStorage.getItem(KEY)||'null');const cur=raw&&(raw.currentSession||raw.session||raw);if(!cur?.refresh_token)return '';
    const r=await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({refresh_token:cur.refresh_token})});
    const data=await r.json().catch(()=>null);if(!r.ok||!data?.access_token)return '';
    const latest=JSON.parse(localStorage.getItem(KEY)||'null');const now=latest&&(latest.currentSession||latest.session||latest);
    if(now?.access_token!==cur.access_token)return siteSessionToken();
    const next={...cur,...data,expires_at:Number(data.expires_at)||Math.floor(Date.now()/1000)+Number(data.expires_in||3600)};
    localStorage.setItem(KEY,JSON.stringify(raw.currentSession?{...raw,currentSession:next}:raw.session?{...raw,session:next}:{...raw,...next}));return next.access_token}catch{return ''}finally{setTimeout(()=>{siteRefreshing=null},0)}})();
  return siteRefreshing;
}
const REFRESH_KEY='ekodi-auth-refresh-token';let refreshing=null;
function jwtExp(value){try{const part=String(value||'').split('.')[1];if(!part)return 0;return Number(JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/'))).exp)||0}catch{return 0}}
function storeSession(data){const access=data?.access_token||data?.session?.access_token||'',refresh=data?.refresh_token||data?.session?.refresh_token||'';try{if(access)sessionStorage.setItem('ekodi-auth-token',access);if(refresh)sessionStorage.setItem(REFRESH_KEY,refresh)}catch{}return access}
// 비공개 테스트 녹화본은 옆 패널 안 작은 화면이 아니라 화면 가운데 큰 창으로 먼저 보여 준다(2026-12-24 소유자 요청).
function openRehearsalReview(video){
  let shade=document.getElementById('rehearsalReview');
  if(!shade){
    shade=document.createElement('div');shade.id='rehearsalReview';shade.className='rehearsal-review';shade.setAttribute('role','dialog');shade.setAttribute('aria-modal','true');shade.setAttribute('aria-label','테스트 녹화 확인');
    shade.innerHTML='<div class="rehearsal-review-box"><div class="rehearsal-review-head"><strong>테스트 녹화 확인</strong><button type="button" class="rehearsal-review-close">닫기</button></div><div class="rehearsal-review-slot"></div><p>이 녹화본은 이 기기에만 있고 어디에도 송출되지 않았습니다.</p></div>';
    document.body.append(shade);
    const close=()=>{const v=shade.querySelector('video');if(v){v.pause();shade.dataset.home&&document.getElementById(shade.dataset.home)?.after(v)}shade.hidden=true};
    shade.querySelector('.rehearsal-review-close').addEventListener('click',close);
    shade.addEventListener('click',e=>{if(e.target===shade)close()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!shade.hidden)close()});
  }
  const marker=video.previousElementSibling;
  if(marker){if(!marker.id)marker.id='rehearsalPlaybackAnchor';shade.dataset.home=marker.id}
  shade.querySelector('.rehearsal-review-slot').append(video);
  shade.hidden=false;
  video.play().catch(()=>{});
}
async function ensureFreshToken(){const current=token()||await siteSessionRefresh();if(!current)return '';const exp=jwtExp(current);if(!exp||exp-600>Date.now()/1000)return current;let refresh='';try{refresh=sessionStorage.getItem(REFRESH_KEY)||''}catch{}if(!refresh)return current;refreshing??=fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({refresh_token:refresh})}).then(async response=>{const data=await response.json().catch(()=>({}));if(response.ok)storeSession(data)}).catch(()=>{}).finally(()=>{refreshing=null});await refreshing;return token()}
window.EKODI_LIVE_AUTH=ensureFreshToken;
// Keep the host signed in for the whole broadcast: refresh well before the 1h access token expires.
setInterval(()=>{if(token())void ensureFreshToken()},4*60*1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token())void ensureFreshToken()});
const churchInlineViewer=cfg.tenant==='ekodichurch'&&location.pathname==='/live/church/'&&params.get('mode')==='viewer'&&params.get('embed')==='church-online';
// view=full keeps the guide and participation panel beside the video (one-screen window on event pages).
if(churchInlineViewer)document.documentElement.dataset[params.get('view')==='full'?'churchLiveFull':'churchLiveInline']='true';
// 에코디교회 마이페이지 「방송설정」 안에 열린 방송 준비실: 교회 머리글·바닥글은 바깥 페이지가 이미 보여 준다.
const churchStudioEmbed=cfg.tenant==='ekodichurch'&&location.pathname==='/live/church/'&&params.get('mode')==='studio'&&params.get('embed')==='church-mypage'&&window.top!==window;
if(churchStudioEmbed)document.documentElement.dataset.churchStudioEmbed='true';
// SITE-MYPAGE-LIVE-SETTINGS-001: 사이트 마이페이지 사이트관리 안(?embed=my)에서는 머리글·바닥글 없이 준비실만 보인다.
const siteStudioEmbed=params.get('mode')==='studio'&&params.get('embed')==='my'&&window.top!==window;
if(siteStudioEmbed)document.documentElement.dataset.siteStudioEmbed='true';
function embedReturnTo(){try{return window.top.location.href}catch{return location.href}}
async function bootstrapAuthHandoff(){const hash=new URLSearchParams(location.hash.replace(/^#/,''));const tokenHash=hash.get('ekodi_token');if(!tokenHash)return false;history.replaceState(null,'',location.pathname+location.search);const response=await fetch(`${SUPABASE_URL}/auth/v1/verify`,{method:'POST',headers:{apikey:PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({token_hash:tokenHash,type:hash.get('ekodi_type')||'email'})});const data=await response.json().catch(()=>({}));const access=data?.access_token||data?.session?.access_token||'';if(!response.ok||!access)throw new Error(data?.msg||data?.error_description||'login_handoff_failed');storeSession(data);return true}
function headers(json=false,session=false){const h=new Headers();if(token())h.set('authorization',`Bearer ${token()}`);if(json)h.set('content-type','application/json');if(session&&state.session?.accessKey)h.set('x-ekodi-session-key',state.session.accessKey);return h}
async function api(path,options={}){await ensureFreshToken();const response=await fetch(`${API}${path}`,{...options,headers:headers(Boolean(options.body),Boolean(options.session)),cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok){const e=new Error(data.error||`HTTP ${response.status}`);e.status=response.status;e.data=data;throw e}return data}
async function sessionApi(path,accessKey,options={}){await ensureFreshToken();const h=headers(Boolean(options.body),false);if(accessKey)h.set('x-ekodi-session-key',accessKey);const response=await fetch(`${API}${path}`,{...options,headers:h,cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok){const e=new Error(data.error||`HTTP ${response.status}`);e.status=response.status;e.data=data;throw e}return data}
function show(id){for(const key of ['entryView','studioView','viewerView'])$(key)?.classList.add('hidden');$(id)?.classList.remove('hidden')}
function note(message,target='statusLog'){if($(target))$(target).textContent=message}
function setControlState(kind,active,label=''){const map={camera:['cameraControlState','cameraButton','카메라'],mic:['micControlState','micButton','마이크'],screen:['screenControlState','screenButton','화면공유']},entry=map[kind];if(!entry)return;const status=$(entry[0]),button=$(entry[1]),text=label||`${entry[2]} ${active?'켜짐':'꺼짐'}`;if(status){status.textContent=text;status.dataset.active=String(Boolean(active))}button?.setAttribute('aria-pressed',String(Boolean(active)))}
function elapsedLabel(ms){const total=Math.max(0,Math.floor(ms/1000)),hours=Math.floor(total/3600),minutes=Math.floor((total%3600)/60),seconds=total%60;return hours?`${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`:`${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`}
function updateLiveElapsed(){const el=$('liveElapsed');if(el)el.textContent=state.liveStartedAt?elapsedLabel(Date.now()-state.liveStartedAt):'00:00'}
function startLiveElapsed(){clearInterval(state.liveTimer);state.liveStartedAt=Date.now();updateLiveElapsed();state.liveTimer=setInterval(updateLiveElapsed,1000)}
function stopLiveElapsed(){clearInterval(state.liveTimer);state.liveTimer=null;state.liveStartedAt=0;updateLiveElapsed()}
function login(){const embedded=churchStudioEmbed;const returnTo=embedded?'https://ekodi.kr/ekodichurch/my/?tab=broadcast':siteStudioEmbed?embedReturnTo():location.href;const target=`/auth/?site=${encodeURIComponent(cfg.authSite||cfg.tenant)}&return_to=${encodeURIComponent(returnTo)}`;if(embedded){try{window.top.location.href=target;return}catch{}}location.href=target}
function showHostAccessRecovery(message){
  const status=$('hostAccessStatus'),loginButton=$('hostAccessLogin');
  if(status){status.textContent=message;status.classList.remove('hidden')}
  if(loginButton){loginButton.classList.remove('hidden');loginButton.href=`/auth/?site=${encodeURIComponent(cfg.authSite||cfg.tenant)}&select_account=1&return_to=${encodeURIComponent(churchStudioEmbed?'https://ekodi.kr/ekodichurch/my/?tab=broadcast':location.href)}`;if(churchStudioEmbed)loginButton.target='_top'}
  note(message);
}
async function verifyHostAccess(){
  if(!(await ensureFreshToken())){
    showHostAccessRecovery('로그인한 뒤 방송 진행자 권한을 확인해 주세요.');
    return false;
  }
  try{
    const result=await api('/host-access?tenant='+encodeURIComponent(cfg.tenant));
    if(result.authorized!==true){showHostAccessRecovery('현재 계정에는 이 방송의 진행 권한이 없습니다.');return false}
    $('hostAccessStatus')?.classList.add('hidden');
    $('hostAccessLogin')?.classList.add('hidden');
    window.dispatchEvent(new CustomEvent('ekodi-live-auth-ready'));
    return true;
  }catch(error){
    if(error.status===401||error.status===403){
      showHostAccessRecovery(error.status===403
        ?'이 Google 계정에는 방송 진행 권한이 없습니다. 에코디교회 관리자 계정을 선택해 다시 로그인하세요.'
        :'로그인이 만료됐습니다. 계정을 다시 선택해 주세요.');
      return false;
    }
    note('방송 권한 확인 실패: '+error.message+' · 연결 상태를 확인하고 다시 시도하세요.');
    return false;
  }
}
async function waitIce(pc){if(pc.iceGatheringState==='complete')return;await new Promise(resolve=>{const timer=setTimeout(resolve,2500);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve()}},{once:false})})}
function providerDescription(data){return data?.provider?.sessionDescription||data?.provider?.data?.sessionDescription||data?.sessionDescription||null}
function broadcastSelection(){const destinationIds=[...document.querySelectorAll('#externalDestinations input[data-destination]:checked')].map(input=>input.value).filter(Boolean);return {broadcastMode:destinationIds.length?'ekodi+external':'ekodi',destinationIds,multistream:destinationIds.length>0}}
function destinationReason(value){return ({channel_connection_required:'채널 연결 필요',live_provider_not_supported:'실시간 송출 미지원',live_permission_required:'실시간 권한 준비 필요',distribution_engine_pending:'이 화면에서 바로 보내기는 준비 중'})[value]||'사용 준비 필요'}
// 송출 엔진이 없으면 채널 권한을 켜도 이 화면에서 외부로 나가지 않는다. 채널 주인에게 권한을 켜라고 안내하지 않는다(2026-12-30).
function engineMissing(channel){return Boolean(channel.connected)&&['youtube','facebook'].includes(channel.provider)&&!channel.distributionReady}
function pendingReason(channel){return engineMissing(channel)?'distribution_engine_pending':channel.reason}
function openEncoderSimulcast(){selectStudioTab('송출');document.querySelector('[data-live-simulcast]')?.scrollIntoView({behavior:'smooth',block:'center'})}
function renderExternalDestinations(channels=[],cloud=false){
  const root=$('externalDestinations');if(!root)return;
  // 클라우드 중계장치를 쓰면 채널 켜고 끄기는 아래 「동시송출」 한 곳에서만 한다.
  root.hidden=cloud;if($('refreshDestinationsButton'))$('refreshDestinationsButton').closest('.external-head').hidden=cloud;if(cloud){root.replaceChildren();return}
  root.replaceChildren();
  if(!channels.length){const empty=document.createElement('small');empty.textContent='연결된 외부 방송 채널이 없습니다. 사이트 관리자에서 채널을 연결한 뒤 다시 확인하세요.';root.append(empty);return}
  for(const channel of channels){
    const label=document.createElement('label');label.className='destination-row';
    const input=document.createElement('input');input.type='checkbox';input.value=channel.id;input.dataset.destination='true';input.disabled=!channel.selectable;
    const copy=document.createElement('span');const strong=document.createElement('strong');strong.textContent=channel.label||channel.provider;const small=document.createElement('small');small.textContent=channel.selectable?'동시방송 선택 가능':destinationReason(pendingReason(channel));copy.append(strong,small);label.append(input,copy);root.append(label);
  }
}
// 관리자 전용 연결 설정(2026-12-13): 송출 채널 카탈로그는 사이트 방송 관리자에게만 열리므로,
// 불러오기에 성공했을 때만 스튜디오 위쪽에 채널별 연결 단계를 바로 보여 준다.
// 채널 연결은 이 사이트의 사이트관리 › 채널관리에서 한다(서버가 사이트별 주소를 알려 준다).
const PROVIDER_NAMES={youtube:'YouTube',facebook:'Facebook',instagram:'Instagram',naver:'네이버',kakao:'카카오',tiktok:'TikTok',x:'X'};
function connectionSteps(channel){
  const live=['youtube','facebook'].includes(channel.provider);
  return [
    ['계정 연결',Boolean(channel.connected),'채널 연결 화면에서 계정을 연결하세요.'],
    ['실시간 지원',live,'이 채널은 실시간 동시방송을 지원하지 않습니다.'],
    ...(engineMissing(channel)?[]:[['실시간 권한',Boolean(channel.liveConfigured),'채널에서 실시간 스트리밍 권한을 켜야 합니다.']]),
    ['송출 엔진',Boolean(channel.distributionReady),'채널은 정상입니다. 이 화면에서 바로 보내는 기능이 아직 준비되지 않았습니다. 지금은 방송 PC의 OBS로 동시 송출할 수 있습니다.']
  ];
}
function renderConnectionCheck(data){
  const box=$('connectionCheck'),body=$('connectionCheckBody'),summary=$('connectionCheckSummary');if(!box||!body)return;
  if(data?.cloudRelay){renderCloudConnectionCheck(data,{box,body,summary});return}
  const channels=Array.isArray(data?.channels)?data.channels:[];
  const ready=channels.filter(channel=>channel.selectable).length;
  box.hidden=false;
  box.dataset.state=channels.length&&ready===channels.length?'ready':ready?'partial':'internal';
  summary.textContent=channels.length?`EKODI 방송 정상 · 외부 ${ready}/${channels.length} 송출 가능`:'EKODI 방송 정상 · 외부 채널 없음';
  body.replaceChildren();
  const row=(name,detail,ok,hint)=>{const item=document.createElement('div');item.className='connection-row';item.dataset.ok=String(ok);const mark=document.createElement('span');mark.className='connection-mark';mark.textContent=ok?'✓':'!';mark.setAttribute('aria-label',ok?'정상':'확인 필요');const copy=document.createElement('div');const strong=document.createElement('strong');strong.textContent=name;const small=document.createElement('small');small.textContent=detail;copy.append(strong,small);if(hint){const help=document.createElement('em');help.textContent=hint;copy.append(help)}item.append(mark,copy);return item};
  body.append(row(data?.internal?.label||'EKODI 내부 방송 · 자동 저장','항상 켜짐 · 방송과 녹화는 EKODI에 저장됩니다',true,''));
  for(const channel of channels){
    const steps=connectionSteps(channel);const firstMissing=steps.find(step=>!step[1]);
    const name=`${PROVIDER_NAMES[channel.provider]||channel.provider} · ${channel.label||''}`.replace(/ · $/,'');
    const detail=steps.map(([label,ok])=>`${ok?'✓':'✕'} ${label}`).join('  ');
    body.append(row(name,detail,Boolean(channel.selectable),channel.selectable?'':(firstMissing?.[2]||destinationReason(channel.reason))));
  }
  const links=document.createElement('div');links.className='connection-links';
  const connect=document.createElement('a');connect.href=cfg.channelAdmin||'';connect.target='_blank';connect.rel='noopener';connect.textContent=channels.length?'채널 연결 관리':'외부 채널 연결하기';
  const manage=document.createElement('a');manage.href=`${cfg.livePath||location.pathname}admin/`;manage.textContent='방송 관리 화면';
  const encoder=document.createElement('button');encoder.type='button';encoder.textContent='OBS 동시 송출 열기';encoder.addEventListener('click',openEncoderSimulcast);
  links.append(...(channels.some(engineMissing)?[encoder]:[]),...(cfg.channelAdmin?[connect]:[]),manage);body.append(links);
  if(box.dataset.state!=='ready'&&!state.connectionCheckOpened&&!connectionCheckFolded()){state.connectionCheckOpened=true;setConnectionCheckOpen(true)}
}
// EKODI-LIVE-RELAY-CLOUD-001: 유튜브·페이스북은 스트림 키만 등록하면 방송 시작과 함께 나간다.
function renderCloudConnectionCheck(data,{box,body,summary}){
  const saved=data.cloudRelay.destinations||[],on=saved.filter(d=>d.enabled);
  box.hidden=false;box.dataset.state=on.length?'ready':'partial';
  summary.textContent=on.length?`EKODI 방송 정상 · ${on.map(d=>PROVIDER_NAMES[d.platform]||d.label).join('·')} 함께 송출`:'EKODI 방송 정상 · 외부 채널은 스트림 키 등록 필요';
  const row=(name,detail,ok)=>{const item=document.createElement('div');item.className='connection-row';item.dataset.ok=String(ok);const mark=document.createElement('span');mark.className='connection-mark';mark.textContent=ok?'✓':'!';mark.setAttribute('aria-label',ok?'정상':'확인 필요');const copy=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=name;small.textContent=detail;copy.append(strong,small);item.append(mark,copy);return item};
  body.replaceChildren(row(data?.internal?.label||'EKODI 내부 방송 · 자동 저장','항상 켜짐 · 방송과 녹화는 EKODI에 저장됩니다',true));
  for(const id of [...new Set(['youtube','facebook',...saved.map(d=>d.platform)])]){
    const mine=saved.filter(d=>d.platform===id),active=mine.filter(d=>d.enabled);
    body.append(row(PROVIDER_NAMES[id]||mine[0]?.label||id,active.length?`스트림 키 등록됨 (${active[0].keyHint}) · 방송을 시작하면 함께 나갑니다`:mine.length?'등록됐지만 꺼져 있습니다 · 송출 탭에서 켜세요':'스트림 키를 아직 등록하지 않았습니다',active.length>0));
  }
  const links=document.createElement('div');links.className='connection-links';const open=document.createElement('button');open.type='button';open.textContent=on.length?'송출 채널 관리':'스트림 키 등록하기';open.addEventListener('click',openDeliveryTab);links.append(open);body.append(links);
}
function openDeliveryTab(){const tab=document.querySelector('.studio-tab[data-tab="송출"]');if(!tab)return;tab.click();tab.scrollIntoView({block:'start',behavior:'smooth'})}
// 한 번 접으면 이 기기에서는 다음에도 접힌 채로 시작한다.
function connectionCheckFolded(){try{return localStorage.getItem('ekodi-live-connection-folded')==='1'}catch{return false}}
function setConnectionCheckOpen(open){const body=$('connectionCheckBody'),toggle=$('connectionCheckToggle');if(!body||!toggle)return;body.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'접기':'자세히'}
async function loadExternalDestinations(){
  if(!(await ensureFreshToken())){renderExternalDestinations([]);const root=$('externalDestinations');if(root)root.querySelector('small').textContent='외부 방송 채널은 로그인 후 선택할 수 있습니다.';return false}
  try{const data=await api(`/destinations/catalog?tenant=${encodeURIComponent(cfg.tenant)}`);state.destinationCatalogLoaded=true;renderExternalDestinations(data.channels||[],Boolean(data.cloudRelay));renderConnectionCheck(data);return true}
  catch(error){state.destinationCatalogLoaded=false;if((error.status===401||error.status===403)&&$('connectionCheck'))$('connectionCheck').hidden=true;const root=$('externalDestinations');if(root){const auth=error.status===401||error.status===403;root.innerHTML='';const msg=document.createElement('small');msg.textContent=auth?'로그인 세션이 만료됐거나 이 계정에 방송 관리 권한이 없습니다. 아래에서 다시 로그인하면 외부 채널을 불러옵니다. (내부 방송·자동 저장은 정상)':`외부 채널을 불러오지 못했습니다(${error.message}). 내부 방송과 자동 저장은 정상적으로 사용할 수 있습니다.`;root.append(msg);if(auth){const a=document.createElement('a');a.className='studio-host-login';a.rel='nofollow';a.textContent='다시 로그인 · 진행자 권한 확인';a.href=`/auth/?site=${encodeURIComponent(cfg.authSite||cfg.tenant)}&select_account=1&return_to=${encodeURIComponent(location.href)}`;root.append(a)}}note(`외부 채널 확인 실패: ${error.message}`);return false}
}
// Site identity and permission remain server-owned. Query parameters only choose
// a bounded activity label; they never grant hosting, channel or tenant access.
function activityRoomMode(){
  if(cfg.tenant!=='ekodichurch')return cfg.roomMode;
  const activity=params.get('activity')||'sunday';
  return ({sunday:'worship',prayer:'worship',fellowship:'meeting',event:'meeting',mission:'public_broadcast',live:'public_broadcast'})[activity]||'worship';
}
async function createRoom(){const body={tenant:cfg.tenant,mode:activityRoomMode(),title:(params.get('title')||'').slice(0,150)||cfg.defaultTitle,interactiveParticipants:6,languages:0,durationMinutes:180,recording:true,publicViewers:true,ai:true,...broadcastSelection()};if(state.testMode)Object.assign(body,{publicViewers:false,recording:false,title:'[시험] '+body.title.slice(0,140)});try{return await api('/rooms',{method:'POST',body:JSON.stringify(body)})}catch(error){if(error.status===401){login();return null}if(error.status===402&&error.data?.subscriptionUrl){location.href=error.data.subscriptionUrl;return null}throw error}}
async function createSession(roomId,role){const data=await api(`/rooms/${encodeURIComponent(roomId)}/sessions`,{method:'POST',body:JSON.stringify({role})});state.session=data.session;state.pc=new RTCPeerConnection({iceServers:data.iceServers||[]});state.pc.onconnectionstatechange=()=>{$('connectionState')&&($('connectionState').textContent=state.pc.connectionState)};return data}
function liveRemoteTracks(){return state.remote.getTracks().filter(track=>track.readyState==='live')}
async function waitForRemoteTracks(timeoutMs=5000){if(liveRemoteTracks().length)return liveRemoteTracks();const started=Date.now();while(Date.now()-started<timeoutMs){await new Promise(resolve=>setTimeout(resolve,150));if(liveRemoteTracks().length)return liveRemoteTracks()}return []}
async function closeViewerSession(){const roomId=state.room?.id,session=state.session;if(roomId&&session)await api(`/rooms/${roomId}/sessions/${session.id}/leave`,{method:'POST',session:true,body:'{}'}).catch(()=>{});state.pc?.close();state.pc=null;state.session=null;state.remote.getTracks().forEach(track=>track.stop());state.remote=new MediaStream();if($('viewerVideo'))$('viewerVideo').srcObject=null}
function attachViewerTracks(event){const incoming=event.streams?.length?event.streams.flatMap(stream=>stream.getTracks()):[event.track];for(const track of incoming)if(track&&!state.remote.getTracks().some(item=>item.id===track.id))state.remote.addTrack(track);const video=$('viewerVideo');if(!video)return;video.srcObject=state.remote;$('viewerEmpty')?.classList.add('hidden');video.play?.().catch(error=>{if(error?.name!=='NotAllowedError')return;video.muted=true;state.viewerMutedFallback=true;video.play?.().catch(()=>{})})}
function viewerTrackSelection(tracks,language=state.viewerLanguage){
  const rows=(tracks||[]).map(track=>({trackName:track.track_name||track.trackName,kind:track.media_kind||track.kind,sourceType:track.source_type||track.sourceType,languageCode:String(track.language_code||track.languageCode||'').toLowerCase()})).filter(track=>track.trackName);
  const videos=rows.filter(track=>track.kind==='video'),programVideos=videos.filter(track=>track.sourceType==='program'),audio=rows.filter(track=>track.kind==='audio');
  const selected=[...(programVideos.length?programVideos:videos).slice(0,1)];
  let chosen=null;
  if(language&&language!=='original')chosen=audio.find(track=>track.sourceType==='translation'&&track.languageCode===String(language).toLowerCase())||null;
  if(!chosen)chosen=audio.find(track=>track.sourceType!=='translation')||audio[0]||null;
  if(chosen)selected.push(chosen);
  return selected;
}
function renderInterpretationAvailability(tracks=[]){
  const available=new Set((tracks||[]).filter(track=>(track.source_type||track.sourceType)==='translation').map(track=>String(track.language_code||track.languageCode||'').toLowerCase()).filter(Boolean));
  const select=$('viewerListenLanguage');if(!select)return;
  for(const option of select.options){if(option.value==='original'){option.disabled=false;continue}option.dataset.available=available.has(option.value)?'true':'false'}
  const status=$('interpretationState');if(status)status.textContent=state.viewerLanguage==='original'?'원음':available.has(state.viewerLanguage)?LANGUAGE_LABELS[state.viewerLanguage]||state.viewerLanguage:'통역 준비 중';
}
async function connectViewerMedia(id,tracks,language=state.viewerLanguage){await createSession(id,'viewer');state.pc.ontrack=attachViewerTracks;const selected=viewerTrackSelection(tracks,language);const pulled=await api(`/rooms/${id}/sessions/${state.session.id}/pull`,{method:'POST',session:true,body:JSON.stringify({tracks:selected.map(track=>({trackName:track.trackName}))})});if(pulled.empty)return {ok:false,empty:true};const offer=providerDescription(pulled);if(!offer?.sdp)throw new Error('media_server_offer_missing');await state.pc.setRemoteDescription(offer);const answer=await state.pc.createAnswer();await state.pc.setLocalDescription(answer);await waitIce(state.pc);await api(`/rooms/${id}/sessions/${state.session.id}/renegotiate`,{method:'PUT',session:true,body:JSON.stringify({sessionDescription:state.pc.localDescription})});const received=await waitForRemoteTracks();return {ok:received.length>0,empty:false,received:received.length}}
function viewerRoomLink(roomId){
  const query=new URLSearchParams({room:String(roomId)});
  if(cfg.tenant==='ekodichurch'){
    const activity=params.get('activity');
    if(['sunday','prayer','fellowship','event','mission','live'].includes(activity))query.set('activity',activity);
    const date=params.get('date');
    if(/^20\d{2}-\d{2}-\d{2}$/.test(date||''))query.set('date',date);
  }
  return location.origin+cfg.livePath+'?'+query.toString();
}
function openViewerWindow(){const url=$('shareLink')?.value;if(!url)return note('먼저 방송을 준비해 주세요.');const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';document.body.appendChild(link);link.click();link.remove();note('시청 화면을 새 탭으로 열었습니다. 송출 스튜디오는 그대로 유지합니다.')}
function hostExitCleanup(){if(!state.hosting||!state.isLive||state.closing||!state.room)return;state.isLive=false;stopLiveElapsed();const roomId=encodeURIComponent(state.room.id);if(state.session)fetch(`${API}/rooms/${roomId}/sessions/${state.session.id}/leave`,{method:'POST',headers:headers(true,true),body:'{}',keepalive:true,cache:'no-store'}).catch(()=>{});fetch(`${API}/rooms/${roomId}/status`,{method:'POST',headers:headers(true,false),body:JSON.stringify({status:'ended'}),keepalive:true,cache:'no-store'}).catch(()=>{})}
function setSourceVideo(id,stream){const video=$(id);if(!video)return;video.srcObject=stream;video.play?.().catch(()=>{})}
function drawContained(ctx,video,x,y,w,h){ctx.fillStyle='#090b0a';ctx.fillRect(x,y,w,h);if(!video?.videoWidth||!video?.videoHeight)return;const scale=Math.min(w/video.videoWidth,h/video.videoHeight),dw=video.videoWidth*scale,dh=video.videoHeight*scale;ctx.drawImage(video,x+(w-dw)/2,y+(h-dh)/2,dw,dh)}
function drawCovered(ctx,video,x,y,w,h){if(!video?.videoWidth||!video?.videoHeight){ctx.fillStyle='#142019';ctx.fillRect(x,y,w,h);return}const scale=Math.max(w/video.videoWidth,h/video.videoHeight),sw=w/scale,sh=h/scale,sx=(video.videoWidth-sw)/2,sy=(video.videoHeight-sh)/2;ctx.drawImage(video,sx,sy,sw,sh,x,y,w,h)}
function programBox(){const stage=$('programStage');if(!stage)return null;const rect=stage.getBoundingClientRect();if(!rect.width||!rect.height)return null;const target=state.canvas?state.canvas.width/state.canvas.height:16/9;let width=rect.width,height=rect.height,left=0,top=0;if(width/height>target){width=height*target;left=(rect.width-width)/2}else if(width/height<target){height=width/target;top=(rect.height-height)/2}return {rect,left,top,width,height}}
function overlayDefaults(type,index=0){if(type==='slides')return {x:.04,y:.62,w:.92,h:.32};if(type==='order')return {x:.7,y:.06,w:.27,h:.62};const video=type!=='chat';return {x:Math.min(.72,.04+(index%3)*.29),y:Math.min(.72,.08+Math.floor(index/3)*.22),w:video ? .26 : .34,h:video ? .146 : .38}}
function createOverlayVideo(stream,id){const video=document.createElement('video');video.className='source-video';video.autoplay=true;video.playsInline=true;video.muted=true;video.srcObject=stream;video.dataset.overlayVideo=id;$('programStage')?.append(video);video.play?.().catch(()=>{});return video}
function ensureOverlay(id,{type='video',label='소스',stream=null}={}){let overlay=state.overlays.get(id);if(!overlay){overlay={id,type,label,visible:false,...overlayDefaults(type,state.overlays.size),stream:null,video:null};state.overlays.set(id,overlay)}overlay.label=label||overlay.label;overlay.type=type;if(stream&&overlay.stream!==stream){overlay.stream=stream;overlay.video?.remove?.();overlay.video=createOverlayVideo(stream,id)}syncOverlayHandles();return overlay}
function overlayHandle(id){const layer=$('programOverlayLayer');if(!layer)return null;let h=[...layer.querySelectorAll('[data-program-overlay]')].find(node=>node.dataset.programOverlay===id);if(h)return h;const overlay=state.overlays.get(id);if(!overlay)return null;h=document.createElement('div');h.className='program-drag-handle';h.dataset.programOverlay=id;const label=document.createElement('span');label.textContent=overlay.label;const close=document.createElement('button');close.type='button';close.className='overlay-remove';close.textContent='×';close.addEventListener('click',event=>{event.stopPropagation();removeOverlay(id)});const grip=document.createElement('i');grip.className='overlay-resize';grip.dataset.overlayResize='true';grip.title='끌어서 크기 조절';grip.setAttribute('aria-hidden','true');h.title='끌어서 이동 · 모서리로 자유 크기 조절(Shift: 비율 유지) · 휠로 확대/축소';h.tabIndex=0;h.setAttribute('role','group');h.setAttribute('aria-label',`${overlay.label} 소스 (방향키 이동, +/- 크기)`);h.append(label,close,grip);layer.append(h);h.addEventListener('wheel',event=>{event.preventDefault();scaleOverlay(id,event.deltaY<0?1.06:1/1.06)},{passive:false});h.addEventListener('keydown',event=>overlayKey(event,id));h.addEventListener('pointerdown',beginOverlayDrag);h.addEventListener('pointermove',moveOverlayDrag);h.addEventListener('pointerup',endOverlayDrag);h.addEventListener('pointercancel',endOverlayDrag);return h}
function syncOverlayHandles(){const box=programBox();if(!box)return;for(const overlay of state.overlays.values()){const h=overlayHandle(overlay.id);if(!h)continue;h.classList.toggle('hidden',!overlay.visible);if(!overlay.visible)continue;h.style.left=`${box.left+overlay.x*box.width}px`;h.style.top=`${box.top+overlay.y*box.height}px`;h.style.width=`${overlay.w*box.width}px`;h.style.height=`${overlay.h*box.height}px`;h.querySelector('span').textContent=overlay.label}}
// LIVE-LAYOUT-003 (2026-12-31): 예배 배치는 PPT(왼쪽)와 지금 순서(진행자 영상 위)를 이미 그린다. 같은 내용의 겹침 창을 켜면
// 방송에는 안 나가는 빈 테두리만 글자를 가리므로 켜지 않는다. 채팅·추가 카메라·참여자는 이 배치 위에도 실제로 그린다.
const LAYOUT_OWNED=new Set(['presenter','slides','order']);
function worshipLayoutActive(){return Boolean(state.worshipLayout&&!document.documentElement.classList.contains('slides-on'))}
function dropLayoutOwned(){let changed=false;for(const o of state.overlays.values())if(LAYOUT_OWNED.has(o.id)&&o.visible){o.visible=false;changed=true}if(changed)renderSourceCards()}
function addOverlay(id){const overlay=state.overlays.get(id);if(!overlay)return;if(LAYOUT_OWNED.has(id)&&worshipLayoutActive())return note('PPT·지금 순서·진행자 영상은 「화면 배치」에서 고릅니다.');if(id==='presenter'){if(!state.screen)return note('발표자는 화면공유 중에 방송화면에 추가할 수 있습니다.');state.presenterHidden=false}overlay.visible=true;syncOverlayHandles();renderSourceCards()}
function removeOverlay(id){const overlay=state.overlays.get(id);if(!overlay)return;if(id==='presenter')state.presenterHidden=true;overlay.visible=false;syncOverlayHandles();renderSourceCards()}
const OVERLAY_MIN=.06;
function clampOverlay(o){o.w=Math.max(OVERLAY_MIN,Math.min(1,o.w));o.h=Math.max(OVERLAY_MIN,Math.min(1,o.h));o.x=Math.max(0,Math.min(1-o.w,o.x));o.y=Math.max(0,Math.min(1-o.h,o.y));return o}
function scaleOverlay(id,factor){const o=state.overlays.get(id);if(!o)return;const cx=o.x+o.w/2,cy=o.y+o.h/2,ratio=o.w/o.h;let w=o.w*factor;if(w>1)w=1;let h=w/ratio;if(h>1){h=1;w=h*ratio}o.w=w;o.h=h;o.x=cx-w/2;o.y=cy-h/2;clampOverlay(o);syncOverlayHandles()}
function overlayKey(event,id){const o=state.overlays.get(id);if(!o)return;const step=event.shiftKey?.05:.01,moves={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};if(moves[event.key]){o.x+=moves[event.key][0];o.y+=moves[event.key][1];clampOverlay(o);syncOverlayHandles();event.preventDefault()}else if(event.key==='+'||event.key==='='){scaleOverlay(id,1.08);event.preventDefault()}else if(event.key==='-'||event.key==='_'){scaleOverlay(id,1/1.08);event.preventDefault()}else if(event.key==='Delete'||event.key==='Backspace'){removeOverlay(id);event.preventDefault()}}
function beginOverlayDrag(event){if(event.target.closest('.overlay-remove'))return;if(event.button!=null&&event.button>0)return;const handle=event.currentTarget,id=handle.dataset.programOverlay,overlay=state.overlays.get(id),box=programBox();if(!overlay||!box)return;const rect=handle.getBoundingClientRect(),resize=Boolean(event.target.closest('[data-overlay-resize]'));state.overlayDrag={id,pointerId:event.pointerId,mode:resize?'resize':'move',offsetX:event.clientX-rect.left,offsetY:event.clientY-rect.top,startX:event.clientX,startY:event.clientY,startW:overlay.w,startH:overlay.h,keepRatio:false};try{handle.setPointerCapture?.(event.pointerId)}catch{}handle.classList.add(resize?'resizing':'dragging');handle.focus?.({preventScroll:true});event.preventDefault()}
function moveOverlayDrag(event){const drag=state.overlayDrag;if(!drag||drag.pointerId!==event.pointerId)return;const overlay=state.overlays.get(drag.id),box=programBox();if(!overlay||!box)return;if(drag.mode==='resize'){let w=drag.startW+(event.clientX-drag.startX)/box.width,h=drag.startH+(event.clientY-drag.startY)/box.height;if(drag.keepRatio||event.shiftKey){const ratio=drag.startW/drag.startH;h=w/ratio}overlay.w=Math.max(OVERLAY_MIN,Math.min(1-overlay.x,w));overlay.h=Math.max(OVERLAY_MIN,Math.min(1-overlay.y,h));syncOverlayHandles();return}const left=box.rect.left+box.left,top=box.rect.top+box.top;overlay.x=Math.max(0,Math.min(1-overlay.w,(event.clientX-left-drag.offsetX)/box.width));overlay.y=Math.max(0,Math.min(1-overlay.h,(event.clientY-top-drag.offsetY)/box.height));syncOverlayHandles()}
function endOverlayDrag(event){if(!state.overlayDrag||state.overlayDrag.pointerId!==event.pointerId)return;event.currentTarget.classList.remove('dragging','resizing');try{event.currentTarget.releasePointerCapture?.(event.pointerId)}catch{}state.overlayDrag=null}
function drawChatOverlay(ctx,overlay,w,h){const x=Math.round(overlay.x*w),y=Math.round(overlay.y*h),ow=Math.round(overlay.w*w),oh=Math.round(overlay.h*h);ctx.save();ctx.fillStyle='rgba(16,21,18,.82)';ctx.fillRect(x,y,ow,oh);ctx.fillStyle='#fff';ctx.font='700 20px sans-serif';ctx.fillText('실시간 채팅',x+16,y+28);let line=y+58;for(const row of state.chatMessages.slice(-6)){ctx.fillStyle='#b9d1c1';ctx.font='700 14px sans-serif';ctx.fillText(String(row.displayName||'참여자').slice(0,16),x+16,line);ctx.fillStyle='#fff';ctx.font='500 16px sans-serif';let text=String(row.message||'').slice(0,70);while(ctx.measureText(text).width>ow-32&&text.length>4)text=text.slice(0,-2);ctx.fillText(text,x+16,line+20);line+=46;if(line>y+oh-18)break}ctx.restore()}
// LIVE-GUIDE-MISSION-001 (2026-12-24): 방송 화면에 겹치는 PPT·순서지(안내 패널과 같은 현재 장을 그린다).
function wrapText(ctx,text,maxWidth){const out=[];let line='';for(const ch of String(text||'')){const next=line+ch;if(ctx.measureText(next).width>maxWidth&&line){out.push(line);line=ch.trim()?ch:''}else line=next}if(line)out.push(line);return out}
function drawGuideOverlay(ctx,overlay,w,h){const g=state.guide;if(!g)return;const x=Math.round(overlay.x*w),y=Math.round(overlay.y*h),ow=Math.round(overlay.w*w),oh=Math.round(overlay.h*h);ctx.save();ctx.beginPath();ctx.rect(x,y,ow,oh);ctx.clip();ctx.fillStyle='rgba(13,33,27,.86)';ctx.fillRect(x,y,ow,oh);const pad=Math.max(12,Math.round(oh*.07));
  if(overlay.type==='order'){const size=Math.max(14,Math.min(26,Math.round(oh/16)));ctx.fillStyle='#cfe3d6';ctx.font=`700 ${Math.round(size*.8)}px sans-serif`;ctx.fillText(g.kicker||'',x+pad,y+pad+size*.8);let line=y+pad+size*2.2;(g.steps||[]).forEach((row,i)=>{if(line>y+oh-pad)return;const on=i===g.current;ctx.fillStyle=on?'#ffe08a':'#ffffff';ctx.font=`${on?800:600} ${size}px sans-serif`;let t=String(i+1).padStart(2,'0')+'  '+row[0];while(ctx.measureText(t).width>ow-pad*2&&t.length>4)t=t.slice(0,-2);ctx.fillText(t,x+pad,line);line+=size*1.25;if(row[1]){ctx.fillStyle='#b9d1c1';ctx.font=`500 ${Math.round(size*.72)}px sans-serif`;let d=row[1];while(ctx.measureText(d).width>ow-pad*2-size*1.6&&d.length>4)d=d.slice(0,-2);ctx.fillText(d,x+pad+size*1.6,line);line+=size*1.05}line+=size*.35});ctx.restore();return}
  const title=Math.max(18,Math.min(54,Math.round(oh/5.2))),body=Math.round(title*.62);ctx.fillStyle='#cfe3d6';ctx.font=`700 ${Math.round(body*.8)}px sans-serif`;ctx.fillText(g.kicker||'',x+pad,y+pad+body*.8);ctx.fillStyle='#ffffff';ctx.font=`800 ${title}px sans-serif`;let line=y+pad+body*.8+title*1.15;for(const t of wrapText(ctx,g.title||'',ow-pad*2).slice(0,2)){ctx.fillText(t,x+pad,line);line+=title*1.15}ctx.font=`500 ${body}px sans-serif`;ctx.fillStyle='#eef5f0';for(const row of g.lines||[]){for(const t of wrapText(ctx,row,ow-pad*2)){if(line>y+oh-pad)break;ctx.fillText(t,x+pad,line);line+=body*1.35}}ctx.restore()}
function drawOverlays(ctx,w,h){for(const overlay of state.overlays.values()){if(!overlay.visible)continue;if(overlay.type==='chat'){drawChatOverlay(ctx,overlay,w,h);continue}if(overlay.type==='slides'||overlay.type==='order'){drawGuideOverlay(ctx,overlay,w,h);continue}if(!overlay.video?.videoWidth)continue;const x=Math.round(overlay.x*w),y=Math.round(overlay.y*h),ow=Math.round(overlay.w*w),oh=Math.round(overlay.h*h);ctx.fillStyle='#f6f1e8';ctx.fillRect(x-3,y-3,ow+6,oh+6);drawCovered(ctx,overlay.video,x,y,ow,oh)}}
// LIVE-WORSHIP-LAYOUT-001 (2026-12-28 소유자 지시): 예배 배치 — 왼쪽 3분의 2에는 지금 순서 제목과 말씀(또는 악보 이미지),
// 오른쪽 위에는 방송 제목과 지금 순서, 오른쪽 아래에는 인도자·기도자 카메라를 자동으로 놓는다.
// 진행자가 「다음」을 누르면 순서지·PPT가 넘어가고 이 배치가 그대로 따라간다. 「예배 배치」 버튼으로 켜고 끈다.
const WORSHIP_IMAGES=new Map();
function worshipImage(src){if(typeof src!=='string'||!/^\/[^/]/.test(src))return null;let img=WORSHIP_IMAGES.get(src);if(!img){img=new Image();img.decoding='async';img.onload=()=>scheduleDraw();img.src=src;WORSHIP_IMAGES.set(src,img)}return img.complete&&img.naturalWidth?img:null}
// LIVE-LAYOUT-002 (2026-12-31 소유자 지시): 영상 위 제목이 단어 중간에서 끊기고, 카메라가 세로로 좁게 잘리며,
// 순서 이름이 사람을 가리던 문제를 고친다. 제목 카드 → 영상(4:3) → 지금 순서·다음 순서를 따로 놓는다.
function wrapWords(ctx,text,maxWidth){const out=[];let line='';for(const word of String(text||'').split(/\s+/).filter(Boolean)){const next=line?line+' '+word:word;if(ctx.measureText(next).width<=maxWidth){line=next;continue}if(line)out.push(line);if(ctx.measureText(word).width<=maxWidth){line=word;continue}const parts=wrapText(ctx,word,maxWidth);line=parts.pop()||'';out.push(...parts)}if(line)out.push(line);return out}
function clipRound(ctx,x,y,w,h,r){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h)}
const LIVE_FONT='"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';
function programHeading(){const m=state.programMeta||{},title=m.title||String($('roomTitle')?.textContent||document.body.dataset.defaultTitle||''),org=m.org||document.body.dataset.name||'';return {org:title.includes(org)?'':org,when:m.when||'',title,sub:m.sub||''}}
function drawTextPane(ctx,g,x,y,w,h,unit,shown=[]){
  ctx.save();clipRound(ctx,x,y,w,h,x?unit*.02:0);ctx.clip();ctx.fillStyle='#f7f2e8';ctx.fillRect(x,y,w,h);
  const img=g.fullImage?worshipImage(g.image):null;
  if(img){const sc=Math.min(w/img.naturalWidth,h/img.naturalHeight),dw=img.naturalWidth*sc,dh=img.naturalHeight*sc,gx=(w-dw)/2,gy=(h-dh)/2,nw=img.naturalWidth,nh=img.naturalHeight;ctx.fillStyle='#ffffff';ctx.fillRect(x,y,w,h);
    // 글자·악보는 자르지 않고, 남는 칸은 PPT 가장자리 색을 이어 칠해 왼쪽을 가득 채운다.
    if(gy>=1){ctx.drawImage(img,0,0,nw,1,x,y,w,gy+1);ctx.drawImage(img,0,nh-1,nw,1,x,y+h-gy-1,w,gy+1)}if(gx>=1){ctx.drawImage(img,0,0,1,nh,x,y,gx+1,h);ctx.drawImage(img,nw-1,0,1,nh,x+w-gx-1,y,gx+1,h)}
    ctx.drawImage(img,x+gx,y+gy,dw,dh);ctx.restore();return}
  const pad=Math.round(w*.06),iw=w-pad*2,small=Math.round(unit*.032),title=Math.round(unit*.074);
  ctx.textBaseline='alphabetic';ctx.fillStyle='#7a5c2e';ctx.font=`700 ${small}px ${LIVE_FONT}`;const plain=v=>String(v||'').replace(/\s*\*$/,'').trim(),kicker=shown.some(v=>plain(v)===plain(g.kicker))?'':plain(g.kicker);if(kicker)ctx.fillText(wrapWords(ctx,kicker,iw)[0]||'',x+pad,y+pad+small);
  ctx.fillStyle='#1c3a2e';ctx.font=`800 ${title}px ${LIVE_FONT}`;let line=y+pad+(kicker?small+title*1.4:title);
  for(const t of wrapWords(ctx,String(g.title||'').replace(/\s*\*$/,''),iw).slice(0,3)){ctx.fillText(t,x+pad,line);line+=title*1.22}
  // 준비 중 표시(확인필요)는 방송에 내보내지 않는다.
  const rows=(g.lines||[]).map(String).filter(row=>row.trim()&&!/확인\s*필요/.test(row)),bottom=y+h-pad;line-=title*.35;
  let size=Math.round(unit*.054),wrapped=[];const floor=Math.round(Math.min(unit,h)*.032);
  for(;;size--){ctx.font=`500 ${size}px ${LIVE_FONT}`;wrapped=rows.flatMap(row=>wrapWords(ctx,row,iw));if(size<=floor||line+wrapped.length*size*1.5<=bottom)break}
  ctx.fillStyle='#1d2a24';for(const t of wrapped){line+=size*1.5;if(line>bottom)break;ctx.fillText(t,x+pad,line)}
  ctx.restore();
}
function programSteps(g){const steps=g.steps||[],text=row=>row?[row[0],row[1]].map(v=>String(v||'').replace(/\s*\*$/,'').trim()).filter(v=>v&&!/확인\s*필요/.test(v)).join(' · '):'';return {now:text(steps[g.current]),next:text(steps[g.current>=0?g.current+1:0])}}
// LIVE-LAYOUT-004 (2027-01-03 소유자 지시): 방송 제목과 지금 순서를 진행자 영상 바로 위 한 칸에 모은다.
// 지금 순서는 이 칸 맨 아래(넓은 칸은 오른쪽)에 고정하고, 같은 문구는 한 번만 쓴다.
function drawInfoCard(ctx,g,x,y,w,h,unit){
  const {now,next}=programSteps(g),m=programHeading(),pad=Math.round(unit*.03),wide=w>h*2,hasStep=Boolean(now||next),split=wide&&hasStep?Math.round(w*.52):w,small=Math.round(unit*.027);
  const fit=(text,width,max,min,rows)=>{let size=max,lines=[];for(;;size--){ctx.font=`800 ${size}px ${LIVE_FONT}`;lines=wrapWords(ctx,text,width);if(lines.length<=rows||size<=min)break}return {size,lines:lines.slice(0,rows)}};
  ctx.save();clipRound(ctx,x,y,w,h,unit*.02);ctx.clip();ctx.fillStyle='#1c3a2e';ctx.fillRect(x,y,w,h);
  let bottom=y+h;
  if(hasStep){
    const sx=wide?x+split:x,sw=wide?w-split:w,step=fit(now||next,sw-pad*2,Math.round(unit*.046),Math.round(unit*.03),2),after=now&&next?small*1.9:0,sh=wide?h:Math.round(pad*2+small+step.lines.length*step.size*1.3+after),sy=y+h-sh;
    ctx.fillStyle='#142a21';ctx.fillRect(sx,sy,sw,sh);let line=sy+pad+small*.9;
    ctx.fillStyle='#e3b768';ctx.font=`700 ${small}px ${LIVE_FONT}`;ctx.fillText(now?'지금 순서':'첫 순서',sx+pad,line);
    ctx.fillStyle='#ffffff';ctx.font=`800 ${step.size}px ${LIVE_FONT}`;for(const t of step.lines){line+=step.size*1.3;ctx.fillText(t,sx+pad,line)}
    if(after){ctx.fillStyle='#a9c3b4';ctx.font=`500 ${small}px ${LIVE_FONT}`;ctx.fillText(wrapWords(ctx,'다음  '+next,sw-pad*2)[0]||'',sx+pad,line+after)}
    if(!wide)bottom=sy;
  }
  ctx.fillStyle='#e3b768';ctx.fillRect(x,y,Math.max(4,Math.round(unit*.008)),bottom-y);
  const iw=split-pad*2,title=fit(m.title,iw,Math.round(unit*.056),Math.round(unit*.036),2),end=bottom-pad*.5;let line=y+pad*.8;
  const rows=(text,size,color,max)=>{ctx.font=`600 ${size}px ${LIVE_FONT}`;for(const t of wrapWords(ctx,text,iw).slice(0,max)){if(line+size>end)return;ctx.fillStyle=color;ctx.fillText(t,x+pad,line+size);line+=size*1.4}};
  rows([m.org,m.when].filter(Boolean).join('  ·  '),small,'#cfe3d6',2);
  ctx.fillStyle='#ffffff';ctx.font=`800 ${title.size}px ${LIVE_FONT}`;for(const t of title.lines){if(line+title.size>end)break;ctx.fillText(t,x+pad,line+title.size);line+=title.size*1.24}
  line+=small*.4;if(m.sub&&!now.includes(m.sub)&&!m.title.includes(m.sub))rows(m.sub,Math.round(unit*.029),'#e8efe9',2);
  ctx.restore();
}
function drawCameraCard(ctx,camera,x,y,w,h,unit){
  ctx.save();clipRound(ctx,x,y,w,h,unit*.02);ctx.clip();drawCovered(ctx,camera,x,y,w,h);
  if(!camera?.videoWidth){ctx.fillStyle='#a9c3b4';ctx.font=`600 ${Math.round(unit*.03)}px ${LIVE_FONT}`;ctx.textAlign='center';ctx.fillText('카메라 준비 중',x+w/2,y+h/2);ctx.textAlign='start'}
  ctx.restore();
}
// 화면공유는 왼쪽 PPT 칸에만 들어간다. 진행자 영상·제목·지금 순서는 그대로 둔다.
function drawLeftPane(ctx,g,screen,x,y,w,h,unit,shown){
  if(!screen)return drawTextPane(ctx,g,x,y,w,h,unit,shown);
  ctx.save();clipRound(ctx,x,y,w,h,x?unit*.02:0);ctx.clip();drawContained(ctx,screen,x,y,w,h);ctx.restore();
}
// 왼쪽 칸이 차지하는 폭: 말씀 크게 2/3 · 반반 1/2 · 영상 크게 1/3. 말씀 전부·영상 전부는 한 칸만 쓴다.
const LAYOUT_SHARE={text:2/3,half:1/2,video:1/3};
function drawWorshipLayout(ctx,w,h,camera,screen=null){
  const g=state.guide||{},mode=state.programLayout||'text',unit=Math.min(w,h),gap=Math.round(w*.012);
  ctx.save();ctx.textAlign='start';ctx.textBaseline='alphabetic';ctx.fillStyle='#0d1a15';ctx.fillRect(0,0,w,h);
  if(mode==='text-full'){drawLeftPane(ctx,g,screen,0,0,w,h,unit*1.35);ctx.restore();return}
  if(mode==='video-full'){
    // 2026-12-31 소유자 지시: 영상을 가리지 않게 제목을 맨 아래에 작게 둔다.
    drawCovered(ctx,camera,0,0,w,h);const m=programHeading(),{now}=programSteps(g),big=Math.round(unit*.036),small=Math.round(unit*.023),left=Math.round(unit*.034),bar=Math.max(3,Math.round(unit*.005)),x=left+bar+Math.round(unit*.014),base=h-Math.round(unit*.026),top=base-Math.round(small*1.5)-big;
    const shade=ctx.createLinearGradient(0,top-big*1.4,0,h);shade.addColorStop(0,'rgba(9,20,15,0)');shade.addColorStop(.5,'rgba(9,20,15,.62)');shade.addColorStop(1,'rgba(9,20,15,.86)');ctx.fillStyle=shade;ctx.fillRect(0,top-big*1.4,w,h-top+big*1.4);
    ctx.fillStyle='#e3b768';ctx.fillRect(left,top+big*.12,bar,base-top);
    ctx.fillStyle='#ffffff';ctx.font=`700 ${big}px ${LIVE_FONT}`;ctx.fillText(wrapWords(ctx,m.title,w-x-left)[0]||'',x,top+big*.95);
    ctx.fillStyle='#e8efe9';ctx.font=`500 ${small}px ${LIVE_FONT}`;ctx.fillText(wrapWords(ctx,[m.org,m.when,now||m.sub].filter(Boolean).join('  ·  '),w-x-left)[0]||'',x,base);
    ctx.restore();return;
  }
  const shown=[(g.steps||[])[g.current]?.[0],programHeading().title].filter(Boolean);
  if(h>w){ // 세로 방송(9:16): 제목·지금 순서 → 영상 → 내용
    const iw=w-gap*2,ih=Math.round(h*.16),vh=Math.round(h*({half:.36,video:.48}[mode]||.28)),vy=gap*2+ih,ty=vy+vh+gap;
    drawInfoCard(ctx,g,gap,gap,iw,ih,unit);drawCameraCard(ctx,camera,gap,vy,iw,vh,unit);drawLeftPane(ctx,g,screen,gap,ty,iw,h-ty-gap,unit,shown);ctx.restore();return;
  }
  const share=LAYOUT_SHARE[mode]||2/3,leftW=Math.round(w*share)-Math.round(gap*1.5),rightX=gap+leftW+gap,rightW=w-rightX-gap;
  // 장이 바뀌어도 영상과 지금 순서의 자리는 움직이지 않는다.
  const ch=Math.round(rightW*(share>.6?3/4:9/16)),cy=h-gap-ch;
  drawLeftPane(ctx,g,screen,gap,gap,leftW,h-gap*2,unit,shown);
  drawInfoCard(ctx,g,rightX,gap,rightW,cy-gap*2,unit);
  drawCameraCard(ctx,camera,rightX,cy,rightW,ch,unit);
  ctx.restore();
}
function renderWorshipLayoutButton(){const b=$('worshipLayoutSource');if(!b)return;b.setAttribute('aria-pressed',String(Boolean(state.worshipLayout)));b.classList.toggle('active',Boolean(state.worshipLayout));const span=b.querySelector('span');if(span)span.textContent=state.worshipLayout?'켜짐 · 끄기':'켜기'}
function drawProgram(){if(!state.ctx||!state.canvas)return;const ctx=state.ctx,w=state.canvas.width,h=state.canvas.height,camera=$('cameraSource'),screen=$('screenSource');if(state.blackout){ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);scheduleDraw();return}if(worshipLayoutActive()){dropLayoutOwned();drawWorshipLayout(ctx,w,h,camera,state.screen&&screen?.videoWidth?screen:null);drawOverlays(ctx,w,h);syncOverlayHandles();scheduleDraw();return}ctx.fillStyle='#090b0a';ctx.fillRect(0,0,w,h);if(state.screen&&screen?.videoWidth){drawContained(ctx,screen,0,0,w,h);const presenter=ensureOverlay('presenter',{type:'video',label:'발표자',stream:state.local});presenter.visible=!state.presenterHidden}else{(state.cameraFit==='cover'?drawCovered:drawContained)(ctx,camera,0,0,w,h);const presenter=state.overlays.get('presenter');if(presenter)presenter.visible=false}drawOverlays(ctx,w,h);syncOverlayHandles();scheduleDraw()}
// requestAnimationFrame stops while the studio tab is hidden, which froze the
// published program for every viewer; fall back to a timer when hidden.
function scheduleDraw(){cancelAnimationFrame(state.animationFrame);clearTimeout(state.drawTimer);if(document.hidden)state.drawTimer=setTimeout(drawProgram,100);else state.animationFrame=requestAnimationFrame(drawProgram)}
// Keep a phone studio awake while live: a sleeping screen suspends the camera.
async function keepAwake(on){try{if(on&&!state.wakeLock&&navigator.wakeLock?.request){state.wakeLock=await navigator.wakeLock.request('screen');state.wakeLock.addEventListener?.('release',()=>{state.wakeLock=null})}else if(!on&&state.wakeLock){await state.wakeLock.release();state.wakeLock=null}}catch{}}
document.addEventListener('visibilitychange',()=>{if(state.canvas)scheduleDraw();if(!state.isLive)return;if(document.hidden)state.hiddenWhileLive=true;else{void keepAwake(true);if(state.hiddenWhileLive){state.hiddenWhileLive=false;note('방송 중에는 이 화면을 켜 둔 채로 두세요. 다른 앱으로 가거나 화면이 꺼지면 시청자 영상이 멈춥니다.')}}});
function ensureProgram(){if(state.program)return state.program;const canvas=document.createElement('canvas');const size=state.orientation==='portrait'?PORTRAIT:LANDSCAPE;canvas.width=size.width;canvas.height=size.height;state.canvas=canvas;state.ctx=canvas.getContext('2d',{alpha:false});if(typeof canvas.captureStream!=='function'){state.program=state.local;$('mainVideo').srcObject=state.local;return state.program}state.canvasStream=canvas.captureStream(30);state.program=new MediaStream([...state.canvasStream.getVideoTracks(),...state.local.getAudioTracks()]);$('mainVideo').srcObject=state.program;$('mainVideo').play?.().catch(()=>{});drawProgram();return state.program}
function setProgramOrientation(value){state.orientation=value==='portrait'?'portrait':'landscape';if(state.canvas){const size=state.orientation==='portrait'?PORTRAIT:LANDSCAPE;state.canvas.width=size.width;state.canvas.height=size.height}const stage=$('programStage');stage?.classList.toggle('portrait',state.orientation==='portrait');for(const [id,pressed] of [['landscapeButton',state.orientation==='landscape'],['portraitButton',state.orientation==='portrait']]){const button=$(id);if(button){button.classList.toggle('active',pressed);button.setAttribute('aria-pressed',String(pressed))}}syncOverlayHandles();note(state.orientation==='portrait'?'세로 9:16 방송 화면으로 전환했습니다.':'가로 16:9 방송 화면으로 전환했습니다.')}
function setCameraFit(value){state.cameraFit=value==='cover'?'cover':'contain';note(state.cameraFit==='contain'?'카메라를 맞춤 표시합니다. 주변이 잘리지 않습니다.':'카메라를 화면에 꽉 채워 표시합니다.')}
// LIVE-CAMERA-DIAGNOSE-001 (2027-01-03 소유자 지시: 영상 카메라 문제 해결)
// 1) 권한이 열리기 전에 열어 둔 바깥 페이지는 카메라를 계속 막는다 → 방송 중이 아니면 한 번만 스스로 새로고침한다.
// 2) 마이크가 없거나 막혔으면 영상만이라도 켠다. 3) 막힌 곳(사이트·윈도우·선택 안 함)을 구분해 알려 준다.
const RELOAD_KEY='ekodi-live-policy-reload';
function pageBlocksCamera(){const policy=document.permissionsPolicy||document.featurePolicy;try{return typeof policy?.allowsFeature==='function'&&!policy.allowsFeature('camera')}catch{return false}}
function refreshStalePage(){if(state.isLive||state.room)return false;try{if(Date.now()-Number(sessionStorage.getItem(RELOAD_KEY)||0)<120000)return false;sessionStorage.setItem(RELOAD_KEY,String(Date.now()));window.top.location.reload();return true}catch{return false}}
async function devicePermission(name){try{return (await navigator.permissions.query({name})).state}catch{return ''}}
async function openStudioDevices(){
  const video={width:{ideal:1280},height:{ideal:720}},audio={echoCancellation:true,noiseSuppression:true};state.micMissing=false;
  if(pageBlocksCamera())throw Object.assign(new Error('page_policy'),{hint:refreshStalePage()?'화면을 최신으로 바꾸는 중입니다.':'이 화면이 예전 상태로 열려 있습니다. F5를 눌러 새로고침해 주세요.'});
  try{return await navigator.mediaDevices.getUserMedia({video,audio})}catch(error){
    const [camera,mic]=await Promise.all([devicePermission('camera'),devicePermission('microphone')]);
    const denied=error?.name==='NotAllowedError';
    if(!denied||(mic==='denied'&&camera!=='denied'))try{const stream=await navigator.mediaDevices.getUserMedia({video,audio:false});state.micMissing=true;return stream}catch{}
    if(denied)error.hint=/by system/i.test(error.message||'')?'윈도우가 카메라를 막고 있습니다. 윈도우 설정 → 개인 정보 → 카메라에서 「앱이 카메라에 액세스하도록 허용」을 켜 주세요.':camera==='denied'?'이 사이트의 카메라가 「차단」으로 저장되어 있습니다. 주소창 왼쪽 아이콘 → 카메라·마이크를 켠 뒤 새로고침해 주세요.':'「카메라」를 누르고 주소창 아래 허용 창에서 「허용」을 눌러 주세요.';
    throw error;
  }
}
const micNote=()=>state.micMissing?'영상만 켰습니다. 마이크를 찾지 못했거나 막혀 있어 소리는 나가지 않습니다.':'';
async function acquireCamera(){if(state.local){setControlState('camera',state.local.getVideoTracks().some(track=>track.readyState==='live'),'카메라 준비');const audio=state.local.getAudioTracks()[0];setControlState('mic',Boolean(audio?.enabled),audio?.enabled?'마이크 켜짐':'마이크 꺼짐');return state.local}const stream=await openStudioDevices();state.local=stream;setSourceVideo('cameraSource',stream);$('programPlaceholder')?.classList.add('hidden');ensureProgram();setControlState('camera',true,'카메라 준비');const audio=stream.getAudioTracks()[0];setControlState('mic',Boolean(audio?.enabled),audio?.enabled?'마이크 켜짐':'마이크 꺼짐');return stream}
function sourceCard(id,label,{subtitle='화면에 추가',onDelete=null}={}){
  const card=document.createElement('div');card.className='source-card-row';card.draggable=true;card.dataset.overlayId=id;
  const copy=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=label;small.textContent=subtitle;copy.append(strong,small);
  const add=document.createElement('button');add.type='button';add.textContent=state.overlays.get(id)?.visible?'화면에서 빼기':'추가';add.addEventListener('click',()=>state.overlays.get(id)?.visible?removeOverlay(id):addOverlay(id));card.append(copy,add);
  if(onDelete){const del=document.createElement('button');del.type='button';del.className='source-delete';del.textContent='연결 해제';del.addEventListener('click',onDelete);card.append(del)}
  card.addEventListener('dragstart',event=>event.dataTransfer?.setData('text/ekodi-overlay',id));return card;
}
function renderSourceCards(){
  const presenter=$('presenterOverlaySource');if(presenter){const active=state.overlays.get('presenter')?.visible;presenter.querySelector('span').textContent=active?'빼기':'추가';presenter.classList.toggle('active',Boolean(active))}
  const chat=$('chatOverlaySource');if(chat){const active=state.overlays.get('chat')?.visible;chat.querySelector('span').textContent=active?'빼기':'추가';chat.classList.toggle('active',Boolean(active))}
  for(const [id,el] of [['slides','slidesOverlaySource'],['order','orderOverlaySource']]){const card=$(el);if(card){const active=state.overlays.get(id)?.visible;card.querySelector('span').textContent=active?'빼기':'추가';card.classList.toggle('active',Boolean(active))}}
  const cameras=$('extraCameraSources');if(cameras){cameras.replaceChildren();for(const [id,item] of state.extraCameras)cameras.append(sourceCard(id,item.label,{onDelete:()=>disconnectExtraCamera(id)}))}
  const managed=$('managementCameraSources'),participants=$('participantSources');if(managed)managed.replaceChildren();if(participants)participants.replaceChildren();
  for(const [id,item] of state.participantPulls){const card=sourceCard(id,item.label,{subtitle:item.ready?'추가':'연결 중'});if(item.kind==='management_camera')managed?.append(card);else participants?.append(card)}
}
async function refreshCameraDevices(){
  if(!navigator.mediaDevices?.enumerateDevices)return;const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'),primary=state.local?.getVideoTracks?.()[0]?.getSettings?.().deviceId||'';
  for(const select of [$('extraCameraSelect'),$('participantCameraSelect')].filter(Boolean)){const selected=select.value;select.replaceChildren(new Option(select.id==='extraCameraSelect'?'추가 카메라 선택':'카메라 선택',''));for(const [i,d] of devices.entries()){if(select.id==='extraCameraSelect'&&d.deviceId===primary)continue;select.append(new Option(d.label||`카메라 ${i+1}`,d.deviceId))}if([...select.options].some(o=>o.value===selected))select.value=selected}
}
async function connectExtraCamera(){const deviceId=$('extraCameraSelect')?.value;if(!deviceId)return note('추가할 카메라를 선택해 주세요.');const existing=[...state.extraCameras.values()].find(item=>item.deviceId===deviceId);if(existing){addOverlay(existing.id);return}try{const stream=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:deviceId},width:{ideal:1280},height:{ideal:720}},audio:false}),label=$('extraCameraSelect').selectedOptions?.[0]?.textContent||'추가 카메라',id=`camera:${crypto.randomUUID()}`,overlay=ensureOverlay(id,{type:'video',label,stream});state.extraCameras.set(id,{id,deviceId,label,stream,overlay});renderSourceCards();note(`${label} 연결됨`)}catch(error){note(`추가 카메라 연결 실패: ${error.message}`)}}
function disconnectExtraCamera(id){const item=state.extraCameras.get(id);if(!item)return;item.stream.getTracks().forEach(t=>t.stop());item.overlay?.video?.remove?.();state.extraCameras.delete(id);state.overlays.delete(id);syncOverlayHandles();renderSourceCards()}
function qrMatrixV5(text){
  const bytes=[...new TextEncoder().encode(String(text||''))];if(bytes.length>100)throw new Error('qr_payload_too_long');
  const bits=[],push=(value,count)=>{for(let i=count-1;i>=0;i--)bits.push((value>>>i)&1)};push(4,4);push(bytes.length,8);for(const byte of bytes)push(byte,8);
  const capacity=108*8;for(let i=0;i<Math.min(4,capacity-bits.length);i++)bits.push(0);while(bits.length%8)bits.push(0);
  const data=[];for(let i=0;i<bits.length;i+=8){let value=0;for(let j=0;j<8;j++)value=(value<<1)|(bits[i+j]||0);data.push(value)}for(let pad=0;data.length<108;pad++)data.push(pad%2?0x11:0xec);
  const exp=new Uint8Array(512),log=new Uint8Array(256);let x=1;for(let i=0;i<255;i++){exp[i]=x;log[x]=i;x<<=1;if(x&0x100)x^=0x11d}for(let i=255;i<512;i++)exp[i]=exp[i-255];
  const mul=(a,b)=>!a||!b?0:exp[log[a]+log[b]];let gen=[1];for(let i=0;i<26;i++){const next=new Array(gen.length+1).fill(0);for(let j=0;j<gen.length;j++){next[j]^=gen[j];next[j+1]^=mul(gen[j],exp[i])}gen=next}
  const ecc=new Array(26).fill(0);for(const byte of data){const factor=byte^ecc[0];ecc.shift();ecc.push(0);for(let j=0;j<26;j++)ecc[j]^=mul(gen[j+1],factor)}
  const stream=[];for(const byte of [...data,...ecc])for(let i=7;i>=0;i--)stream.push((byte>>>i)&1);
  const size=37,m=Array.from({length:size},()=>Array(size).fill(null));
  const finder=(row,col)=>{for(let r=-1;r<=7;r++)for(let c=-1;c<=7;c++){const y=row+r,z=col+c;if(y<0||z<0||y>=size||z>=size)continue;m[y][z]=r>=0&&r<=6&&c>=0&&c<=6&&(r===0||r===6||c===0||c===6||(r>=2&&r<=4&&c>=2&&c<=4))}};
  finder(0,0);finder(size-7,0);finder(0,size-7);
  for(const cy of [6,30])for(const cx of [6,30]){if(m[cy][cx]!==null)continue;for(let r=-2;r<=2;r++)for(let c=-2;c<=2;c++)m[cy+r][cx+c]=Math.abs(r)===2||Math.abs(c)===2||(r===0&&c===0)}
  for(let i=8;i<size-8;i++){if(m[i][6]===null)m[i][6]=i%2===0;if(m[6][i]===null)m[6][i]=i%2===0}
  const digit=v=>{let n=0;while(v){n++;v>>>=1}return n},format=mask=>{const dataBits=(1<<3)|mask;let d=dataBits<<10;while(digit(d)-digit(0x537)>=0)d^=0x537<<(digit(d)-digit(0x537));return ((dataBits<<10)|d)^0x5412},fmt=format(0);
  for(let i=0;i<15;i++){const bit=((fmt>>>i)&1)===1;if(i<6)m[i][8]=bit;else if(i<8)m[i+1][8]=bit;else m[size-15+i][8]=bit}
  for(let i=0;i<15;i++){const bit=((fmt>>>i)&1)===1;if(i<8)m[8][size-i-1]=bit;else if(i<9)m[8][15-i]=bit;else m[8][15-i-1]=bit}m[size-8][8]=true;
  let row=size-1,inc=-1,index=0;for(let col=size-1;col>0;col-=2){if(col===6)col--;for(;;){for(let c=0;c<2;c++){const xcol=col-c;if(m[row][xcol]!==null)continue;let dark=index<stream.length?stream[index++]===1:false;if((row+xcol)%2===0)dark=!dark;m[row][xcol]=dark}row+=inc;if(row<0||row>=size){row-=inc;inc=-inc;break}}}
  return m;
}
function drawManagementCameraQr(text){const canvas=$('managementCameraQr');if(!canvas)return;const matrix=qrMatrixV5(text),quiet=4,scale=4,size=matrix.length+quiet*2;canvas.width=canvas.height=size*scale;const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';for(let y=0;y<matrix.length;y++)for(let x=0;x<matrix.length;x++)if(matrix[y][x])ctx.fillRect((x+quiet)*scale,(y+quiet)*scale,scale,scale)}
function managementPairLabel(status){return ({issued:'QR 생성',pending:'승인 대기',approved:'승인됨',connected:'연결됨',revoked:'해제됨',expired:'만료'})[status]||status}
function renderManagementCameraPairs(rows=[]){const root=$('managementCameraPairs');if(!root)return;root.replaceChildren();let pending=0,connected=0;for(const row of rows){if(row.status==='pending')pending++;if(row.status==='connected')connected++;const item=document.createElement('div');item.className='pair-row';const copy=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=row.label||'관리 카메라';small.textContent=managementPairLabel(row.status);copy.append(strong,small);const actions=document.createElement('div');actions.className='pair-row-actions';if(row.status==='pending'){const approve=document.createElement('button');approve.type='button';approve.textContent='승인';approve.addEventListener('click',()=>decideManagementCameraPair(row.id,'approved'));actions.append(approve)}if(!['revoked','expired'].includes(row.status)){const revoke=document.createElement('button');revoke.type='button';revoke.textContent='해제';revoke.addEventListener('click',()=>decideManagementCameraPair(row.id,'revoked'));actions.append(revoke)}item.append(copy,actions);root.append(item)}const stateEl=$('managementCameraState');if(stateEl)stateEl.textContent=connected?`${connected}대 연결`:pending?`${pending}대 승인 대기`:'대기'}
async function ensureRoomForManagementCamera(){if(state.room)return state.room;if(!token()){login();return null}const created=await createRoom();if(!created)return null;state.room=created.room;if($('roomTitle'))$('roomTitle').textContent=state.room.title;if($('shareLink'))$('shareLink').value=viewerRoomLink(state.room.id);$('roomLinks')?.classList.remove('hidden');return state.room}
function selectStudioTab(name){const tab=[...document.querySelectorAll('.studio-tab')].find(b=>b.dataset.tab===name);tab?.click()}
function onManagementCameraConnected(row){state.managementSeen??=new Set();if(state.managementSeen.has(row.id))return;state.managementSeen.add(row.id);state.managementAutoShow=true;const dialog=$('managementCameraDialog');if(dialog?.open)dialog.close();selectStudioTab('참여');note('QR 관리카메라가 연결되었습니다. 영상이 들어오면 방송 화면에 자동으로 올립니다.');if(state.participantWatchMode!=='host')startParticipantMonitoring()}
async function refreshManagementCameraPairs(){if(!state.room||!token())return;try{const data=await api(`/rooms/${encodeURIComponent(state.room.id)}/management-cameras`),pairs=data.pairs||[];renderManagementCameraPairs(pairs);const approved=pairs.find(row=>row.status==='approved');if(approved&&$('managementCameraState'))$('managementCameraState').textContent='승인됨 · 휴대폰 연결 중';for(const row of pairs.filter(row=>row.status==='connected'))onManagementCameraConnected(row);if(pairs.some(row=>row.status==='connected'))await refreshParticipantSources()}catch(error){note(`QR카메라 확인 실패: ${error.message}`)}}
function startManagementCameraPolling(){clearTimeout(state.managementCameraTimer);const poll=async()=>{if(!state.room)return;await refreshManagementCameraPairs();if($('managementCameraDialog')?.open)state.managementCameraTimer=setTimeout(poll,3000)};void poll()}
async function openManagementCameraDialog(){const dialog=$('managementCameraDialog');if(state.managementCameraPair&&$('managementCameraUrl')?.value){if(dialog&&!dialog.open)dialog.showModal();await refreshManagementCameraPairs();startManagementCameraPolling();return}await createManagementCameraPair()}
async function createManagementCameraPair(){const room=await ensureRoomForManagementCamera();if(!room)return;try{const data=await api(`/rooms/${encodeURIComponent(room.id)}/management-cameras`,{method:'POST',body:JSON.stringify({label:'관리 카메라'})});state.managementCameraPair=data.pair;$('managementCameraUrl').value=data.cameraUrl;drawManagementCameraQr(data.cameraUrl);const dialog=$('managementCameraDialog');if(dialog&&!dialog.open)dialog.showModal();await refreshManagementCameraPairs();startManagementCameraPolling()}catch(error){note(`QR카메라 생성 실패: ${error.message}`)}}
async function decideManagementCameraPair(id,status){if(!state.room)return;try{await api(`/rooms/${encodeURIComponent(state.room.id)}/management-cameras/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify({status})});await refreshManagementCameraPairs()}catch(error){note(`QR카메라 처리 실패: ${error.message}`)}}
function managementDeviceKey(pairCode){const key=`ekodi-live-camera:${pairCode}`;try{let value=localStorage.getItem(key)||'';if(value)return value;const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);value=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(key,value);return value}catch{const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')}}
async function managementCameraApi(pairCode,action,options={}){const h=new Headers(options.headers||{});if(state.managementDeviceKey)h.set('x-ekodi-camera-key',state.managementDeviceKey);if(options.body&&!h.has('content-type'))h.set('content-type','application/json');const response=await fetch(`${API}/management-cameras/${encodeURIComponent(pairCode)}/${action}`,{...options,headers:h,cache:'no-store'}),data=await response.json().catch(()=>({}));if(!response.ok){const error=new Error(data.error||`HTTP ${response.status}`);error.status=response.status;throw error}return data}
// LIVE-QR-CAMERA-SWITCH-001 (2026-12-31): 안드로이드는 카메라를 한 번에 하나만 열 수 있어, 켜진 카메라를 먼저 끈 뒤 반대쪽을 연다.
// 휴대폰이 앞 카메라를 놓아 주는 데 시간이 걸리면 잠시 뒤 다시 시도하고, 끝내 안 되면 원래 카메라로 돌아온다.
const cameraFacingName=facing=>facing==='user'?'전면 카메라':'후면 카메라';
function cameraErrorText(error){const name=error?.name||'';return name==='NotAllowedError'||name==='SecurityError'?'카메라 권한이 꺼져 있습니다. 브라우저 주소창의 자물쇠에서 카메라를 허용해 주세요.':name==='NotFoundError'||name==='OverconstrainedError'?'이 휴대폰에서 그 카메라를 찾지 못했습니다.':name==='NotReadableError'||name==='AbortError'?'카메라를 열지 못했습니다. 카메라를 쓰는 다른 앱을 닫고 다시 눌러 주세요.':String(error?.message||'카메라를 열지 못했습니다.')}
async function openFacingCamera(facing,exact){
  const size={width:{ideal:1280},height:{ideal:720}},plans=exact?[{exact:facing},{exact:facing},{ideal:facing}]:[{ideal:facing},{ideal:facing}];let last;
  for(const [index,facingMode] of plans.entries()){
    if(index)await new Promise(resolve=>setTimeout(resolve,350*index));
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode,...size},audio:false}),got=stream.getVideoTracks()[0]?.getSettings?.().facingMode;
      if(exact&&got&&got!==facing){stream.getTracks().forEach(track=>track.stop());throw Object.assign(new Error('camera_facing_missing'),{name:'NotFoundError'})}
      return stream;
    }catch(error){last=error;if(['NotAllowedError','SecurityError'].includes(error?.name))break}
  }
  throw last;
}
async function useManagementDeviceStream(stream){
  state.managementDeviceStream=stream;const preview=$('managementCameraPreview');if(preview){preview.srcObject=stream;preview.play?.().catch(()=>{})}
  const sender=state.managementDevicePc?.getSenders().find(item=>item.track?.kind==='video'||item===state.managementDeviceSender);if(sender){state.managementDeviceSender=sender;await sender.replaceTrack(stream.getVideoTracks()[0])}
  return stream;
}
function stopManagementDeviceStream(){state.managementDeviceStream?.getTracks?.().forEach(track=>track.stop());state.managementDeviceStream=null}
async function acquireManagementDeviceCamera(){const live=state.managementDeviceStream?.getVideoTracks?.().some(track=>track.readyState==='live');if(live)return state.managementDeviceStream;stopManagementDeviceStream();return useManagementDeviceStream(await openFacingCamera(state.managementFacing,false))}
async function publishManagementDeviceCamera(pairCode){if(state.managementDeviceSession||!state.managementDeviceStream)return;const created=await managementCameraApi(pairCode,'session',{method:'POST',body:'{}'}),session=created.session,pc=new RTCPeerConnection({iceServers:created.iceServers||[]});for(const track of state.managementDeviceStream.getTracks())pc.addTrack(track,state.managementDeviceStream);const offer=await pc.createOffer();await pc.setLocalDescription(offer);await waitIce(pc);const tracks=trackPayload(pc,state.managementDeviceStream,'camera');const published=await sessionApi(`/rooms/${encodeURIComponent(created.pair.roomId)}/sessions/${encodeURIComponent(session.id)}/publish`,session.accessKey,{method:'POST',body:JSON.stringify({sessionDescription:pc.localDescription,tracks})}),answer=providerDescription(published);if(!answer?.sdp)throw new Error('media_server_answer_missing');await pc.setRemoteDescription(answer);state.managementDevicePc=pc;state.managementDeviceSession=session;if(state.managementDeviceStream)await useManagementDeviceStream(state.managementDeviceStream);note('연결됨','managementCameraDeviceStatus')}
function pollManagementDeviceApproval(pairCode){clearTimeout(state.managementCameraTimer);const poll=async()=>{try{const data=await managementCameraApi(pairCode,'status');const status=data.pair?.status||'';note(managementPairLabel(status),'managementCameraDeviceStatus');if(['approved','connected'].includes(status)){await publishManagementDeviceCamera(pairCode);return}if(['revoked','expired'].includes(status))return}catch(error){note(error.status===410?'만료됨':'승인 확인 실패','managementCameraDeviceStatus');return}state.managementCameraTimer=setTimeout(poll,1800)};void poll()}
async function connectManagementDeviceCamera(){const pairCode=cfg.cameraPair;if(!pairCode)return;try{state.managementDeviceKey=managementDeviceKey(pairCode);await acquireManagementDeviceCamera();await managementCameraApi(pairCode,'request',{method:'POST',body:JSON.stringify({deviceKey:state.managementDeviceKey,label:'관리 카메라'})});note('승인 대기','managementCameraDeviceStatus');pollManagementDeviceApproval(pairCode)}catch(error){note(`연결 실패: ${cameraErrorText(error)}`,'managementCameraDeviceStatus')}}
async function switchManagementDeviceCamera(){
  if(state.managementSwitching)return;state.managementSwitching=true;
  const button=$('managementCameraSwitch'),before=state.managementFacing,target=before==='environment'?'user':'environment',say=text=>note(text,'managementCameraDeviceStatus');if(button)button.disabled=true;say('카메라 바꾸는 중');
  try{
    stopManagementDeviceStream();
    try{await useManagementDeviceStream(await openFacingCamera(target,true));state.managementFacing=target;say(cameraFacingName(target)+(state.managementDeviceSession?' · 연결됨':''))}
    catch(error){
      const reason=cameraErrorText(error);
      try{await useManagementDeviceStream(await openFacingCamera(before,false));say(`${reason} ${cameraFacingName(before)}로 계속합니다.`)}
      catch{say(`${reason} 「카메라 연결」을 눌러 다시 켜 주세요.`)}
    }
  }finally{state.managementSwitching=false;if(button)button.disabled=false}
}
function setupProgramDrop(){const stage=$('programStage');if(!stage)return;stage.addEventListener('dragover',event=>{if(event.dataTransfer?.types?.includes('text/ekodi-overlay')){event.preventDefault();stage.classList.add('drop-ready')}});stage.addEventListener('dragleave',()=>stage.classList.remove('drop-ready'));stage.addEventListener('drop',event=>{event.preventDefault();stage.classList.remove('drop-ready');const id=event.dataTransfer?.getData('text/ekodi-overlay');if((id==='slides'||id==='order')&&state.guide)ensureOverlay(id,{type:id,label:id==='slides'?'PPT':'순서지'});if(id)addOverlay(id)})}
function trackPayload(pc,stream,source='camera',languageCode=''){return pc.getTransceivers().filter(t=>t.sender?.track&&stream.getTracks().includes(t.sender.track)).map((t,index)=>({mid:t.mid,trackName:`${source}-${t.sender.track.kind}-${Date.now()}-${index}`,kind:t.sender.track.kind,sourceType:t.sender.track.kind==='audio'?'microphone':source,languageCode:languageCode||null}))}
async function publishStream(stream,source='camera'){for(const track of stream.getTracks())state.pc.addTrack(track,stream);const offer=await state.pc.createOffer();await state.pc.setLocalDescription(offer);await waitIce(state.pc);const tracks=trackPayload(state.pc,stream,source);if(tracks.some(t=>!t.mid))throw new Error('media_negotiation_not_ready');const data=await api(`/rooms/${state.room.id}/sessions/${state.session.id}/publish`,{method:'POST',session:true,body:JSON.stringify({sessionDescription:state.pc.localDescription,tracks})});const answer=providerDescription(data);if(!answer?.sdp)throw new Error('media_server_answer_missing');await state.pc.setRemoteDescription(answer)}

const RECORD_PART_TARGET=6*1024*1024;
function recordingMime(){for(const type of ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'])if(globalThis.MediaRecorder?.isTypeSupported?.(type))return type;return 'video/webm'}
async function uploadRecordingBlob(rec,blob,part){
  await ensureFreshToken();
  const response=await fetch(`${API}/rooms/${encodeURIComponent(state.room.id)}/recordings/${encodeURIComponent(rec.id)}/parts/${part}`,{method:'PUT',headers:{authorization:`Bearer ${token()}`,'content-type':rec.mime},body:blob});
  const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||`recording_part_${response.status}`);return data;
}
// LIVE-RECORDING-002 (2026-12-30): 저장소는 마지막을 뺀 모든 조각의 크기가 같아야 합쳐진다. 남는 부분은 다음 조각으로 넘기고,
// 올리기가 끊기면 몇 번 다시 보내며, 그래도 안 된 조각은 방송이 끝날 때 한 번 더 보낸다.
async function sendRecordingPart(rec,item,waits=[1000,3000,8000,20000]){
  for(let tries=0;;tries++){
    try{await uploadRecordingBlob(rec,item.blob,item.part);rec.sent++;return true}
    catch(error){if(tries>=waits.length)return false;await new Promise(done=>setTimeout(done,waits[tries]))}
  }
}
function flushRecordingPart(rec,force=false){
  if(!rec||!rec.pending.length||(!force&&rec.pendingBytes<RECORD_PART_TARGET))return;
  let rest=new Blob(rec.pending,{type:rec.mime});
  while(rest.size>=RECORD_PART_TARGET||(force&&rest.size)){
    const item={part:rec.part++,blob:rest.slice(0,RECORD_PART_TARGET,rec.mime)};rest=rest.slice(RECORD_PART_TARGET,rest.size,rec.mime);
    rec.queue=rec.queue.then(()=>sendRecordingPart(rec,item)).then(ok=>{if(!ok){rec.missing.push(item);note('녹화 저장 지연 · 방송 계속')}});
  }
  rec.pending=rest.size?[rest]:[];rec.pendingBytes=rest.size;
}
async function startRecording(){
  if(!state.room||!(state.program||state.local)||!globalThis.MediaRecorder)return false;
  try{
    const mime=recordingMime(),created=await api(`/rooms/${state.room.id}/recordings`,{method:'POST',body:JSON.stringify({mimeType:mime,title:state.room.title,retentionDays:180})});
    const rec={id:created.recording.id,mime,part:1,pending:[],pendingBytes:0,queue:Promise.resolve(),missing:[],sent:0,media:null};
    const media=new MediaRecorder(state.program||state.local,{mimeType:mime});rec.media=media;state.recording=rec;
    media.ondataavailable=event=>{if(!event.data?.size)return;rec.pending.push(event.data);rec.pendingBytes+=event.data.size;flushRecordingPart(rec,false)};
    media.onerror=event=>{note(`녹화 오류: ${event.error?.message||'recording_error'}. 방송은 계속됩니다.`)};
    media.start(5000);note('방송 중 · 녹화 중');return true;
  }catch(error){note('녹화 준비 실패 · 방송 계속');return false}
}
async function stopRecording(){
  const rec=state.recording;if(!rec)return null;
  if(rec.media?.state!=='inactive')await new Promise(resolve=>{rec.media.addEventListener('stop',resolve,{once:true});rec.media.stop()});
  flushRecordingPart(rec,true);await rec.queue;
  for(const item of rec.missing.splice(0))if(!await sendRecordingPart(rec,item,[2000,5000]))rec.missing.push(item);
  try{
    if(!rec.sent){await api(`/rooms/${state.room.id}/recordings/${rec.id}/abort`,{method:'POST',body:'{}'}).catch(()=>{});return null}
    const done=await api(`/rooms/${state.room.id}/recordings/${rec.id}/finalize`,{method:'POST',body:'{}'});
    note(done.archive?.ok?'종료 · 녹화 보관 완료':'종료 · 녹화 저장 완료');return done;
  }catch(error){note('종료 · 녹화 확인 필요');return null}
  finally{state.recording=null}
}
function cameraErrorText(error,prefix='카메라 사용 불가'){const name=error?.name||'';if(error?.hint)return `${prefix}: ${error.hint}`;if(name==='NotReadableError'||/could not start video source/i.test(error?.message||''))return `${prefix}: 카메라를 다른 앱이나 탭(QR카메라 화면, 영상통화 등)이 쓰고 있습니다. 그 화면을 닫고 「카메라」를 다시 눌러 주세요.`;if(name==='NotAllowedError')return `${prefix}: 카메라·마이크 권한을 허용해 주세요(주소창 왼쪽 자물쇠 → 권한).`;if(name==='NotFoundError')return `${prefix}: 연결된 카메라를 찾지 못했습니다.`;return `${prefix}: ${error?.message||error}`}
async function prepareStudio(){show('studioView');note('준비 중');try{await acquireCamera();await refreshCameraDevices();state.studioPrepared=true;$('goLiveButton').disabled=false;studioTabs?.postMessage({type:'claim',id:studioTabId});await loadExternalDestinations();note(micNote()||'준비 완료');return true}catch(error){state.studioPrepared=false;$('goLiveButton').disabled=true;note(cameraErrorText(error,'준비 실패'));return false}}
// Host auto-recovery (2026-11-07): a network blip must not silently end the worship broadcast.
// On a failed/stuck publisher connection, open a fresh media session and republish the same program
// to the same live room; viewers re-pull automatically.
function watchHostConnection(){const pc=state.pc;if(!pc)return;pc.addEventListener('connectionstatechange',()=>{if(state.pc!==pc||!state.room||state.closing)return;const c=pc.connectionState;if(c==='connected'){clearTimeout(state.hostRecoverTimer);setHostLinkState('ok');return}if(c==='failed')void recoverHostPublish();else if(c==='disconnected'){setHostLinkState('unstable');clearTimeout(state.hostRecoverTimer);state.hostRecoverTimer=setTimeout(()=>{if(state.pc===pc&&pc.connectionState!=='connected')void recoverHostPublish()},5000)}})}
function setHostLinkState(kind){const badge=$('programBadge');if(!badge||!state.isLive)return;badge.dataset.link=kind;if(kind==='ok'&&/재연결|불안정/.test(badge.textContent))badge.textContent='LIVE';if(kind==='unstable')badge.textContent='LIVE · 연결 불안정';if(kind==='recovering')badge.textContent='LIVE · 재연결 중'}
async function recoverHostPublish(){
  if(state.hostRecovering||!state.room||state.closing)return;state.hostRecovering=true;setHostLinkState('recovering');let attempt=0;
  try{
    while(state.room&&!state.closing&&(state.isLive||state.hosting)){
      attempt++;note(`송출 연결이 끊겨 자동으로 다시 연결하고 있습니다 (${attempt}회차) — 방송은 종료되지 않았습니다.`);
      try{
        if(navigator.onLine===false)throw new Error('offline');
        const old=state.session,oldPc=state.pc;
        if(old)await api(`/rooms/${encodeURIComponent(state.room.id)}/sessions/${encodeURIComponent(old.id)}/leave`,{method:'POST',session:true,body:'{}'}).catch(()=>{});
        try{oldPc?.close()}catch{}
        await createSession(state.room.id,'owner');
        await publishStream(state.program||ensureProgram()||state.local,'program');
        watchHostConnection();setHostLinkState('ok');note('송출이 다시 연결되었습니다. 방송은 계속 진행 중입니다.');return;
      }catch(error){await new Promise(r=>setTimeout(r,Math.min(15000,2000*attempt)))}
    }
  }finally{state.hostRecovering=false}
}
window.addEventListener('online',()=>{if(state.room&&(state.isLive||state.hosting)&&state.pc&&state.pc.connectionState!=='connected')void recoverHostPublish()});
async function startHost(){if(state.room&&state.session&&state.pc)return true;if(state.hosting)return false;state.hosting=true;show('studioView');note('연결 중');try{if(!state.room){const created=await createRoom();if(!created){state.hosting=false;return false}state.room=created.room}$('roomTitle').textContent=state.room.title;$('shareLink').value=viewerRoomLink(state.room.id);$('roomLinks').classList.remove('hidden');const stream=state.local||await acquireCamera(),program=ensureProgram()||stream;await api(`/rooms/${state.room.id}/status`,{method:'POST',body:JSON.stringify({status:'starting'})});await createSession(state.room.id,'owner');await publishStream(program,'program');watchHostConnection();startChatPolling();startParticipantMonitoring();await refreshManagementCameraPairs();note('송출 준비 완료');window.dispatchEvent(new CustomEvent('ekodi:live:room',{detail:{tenant:cfg.tenant,roomId:state.room.id,role:'host'}}));return true}catch(error){state.hosting=false;$('goLiveButton').disabled=false;note(`연결 실패: ${error.message}`);return false}}
async function goLive(){if(!state.room)return;try{await api(`/rooms/${state.room.id}/status`,{method:'POST',body:JSON.stringify({status:'live'})});state.isLive=true;void keepAwake(true);showLiveShare(!state.testMode);window.dispatchEvent(new CustomEvent('ekodi:live:room-live',{detail:{stream:state.program||state.local,test:state.testMode||null}}));$('programBadge').textContent=state.testMode?'시험방송':'LIVE';$('liveState').textContent='방송 중';$('goLiveButton').disabled=true;$('goLiveButton').textContent='방송 중';$('endLiveButton').disabled=false;$('endLiveButton').classList.remove('hidden');startLiveElapsed();if(state.testMode){armTestStop();note('시험방송 중 · 홈페이지에는 나오지 않고 녹화하지 않습니다. 5분 뒤 자동으로 끝납니다.')}else{note('방송 중 · 자동 녹화');await startRecording()}}catch(error){$('goLiveButton').disabled=false;note(`방송 시작 실패: ${error.message}`)}}
// Church-only local rehearsal. No realtime room, WebRTC session, API broadcast or uploads.
let localRehearsalRecorder=null,localRehearsalPieces=[],localRehearsalObjectUrl=null;
function localRehearsalStatus(message){const el=$('localRehearsalStatus');if(el)el.textContent=message}
function releaseLocalRehearsal(){
  if(localRehearsalObjectUrl){URL.revokeObjectURL(localRehearsalObjectUrl);localRehearsalObjectUrl=null}
}
async function startLocalRehearsal(){
  if(cfg.tenant!=='ekodichurch'||!$('localRehearsalStart'))return;
  if(state.isLive||state.hosting||state.room||state.closing)return localRehearsalStatus('방송 연결 중에는 비공개 테스트를 시작할 수 없습니다.');
  if(localRehearsalRecorder?.state==='recording')return;
  if(typeof MediaRecorder==='undefined')return localRehearsalStatus('이 브라우저에서는 테스트 녹화를 지원하지 않습니다.');
  const start=$('localRehearsalStart'),stop=$('localRehearsalStop');
  start.disabled=true;
  try{
    if(!state.studioPrepared){const ok=await prepareStudio();if(!ok)throw new Error('카메라와 마이크 준비에 실패했습니다.')}
    const stream=ensureProgram()||state.local;
    if(!stream?.getVideoTracks?.().some(t=>t.readyState==='live'))throw new Error('카메라 영상이 준비되지 않았습니다.');
    if(!stream?.getAudioTracks?.().some(t=>t.readyState==='live'&&t.enabled))throw new Error('마이크가 꺼져 있거나 사용할 수 없습니다.');
    const formats=['video/webm;codecs=vp8,opus','video/webm','video/mp4'];
    const mime=formats.find(type=>MediaRecorder.isTypeSupported?.(type));
    const recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);
    const playback=$('localRehearsalPlayback');
    if(playback){playback.pause();playback.removeAttribute('src');playback.load();playback.classList.add('hidden')}
    releaseLocalRehearsal();localRehearsalPieces=[];
    recorder.ondataavailable=event=>{if(event.data?.size)localRehearsalPieces.push(event.data)};
    recorder.onerror=()=>localRehearsalStatus('테스트 녹화 오류가 발생했습니다. 장비와 브라우저 권한을 확인하세요.');
    recorder.onstop=()=>{
      start.disabled=false;stop.disabled=true;localRehearsalRecorder=null;
      if(!localRehearsalPieces.length)return localRehearsalStatus('녹화 데이터가 없습니다. 장비 상태를 확인하세요.');
      const blob=new Blob(localRehearsalPieces,{type:recorder.mimeType||'video/webm'});
      localRehearsalObjectUrl=URL.createObjectURL(blob);
      if(playback){playback.src=localRehearsalObjectUrl;playback.classList.remove('hidden');openRehearsalReview(playback)}
      localRehearsalStatus('비공개 녹화 완료. 큰 화면에서 영상·음성을 확인하세요(닫은 뒤에는 아래 작은 화면에서 다시 볼 수 있습니다). 서버 수신은 아직 테스트하지 않았습니다.');
    };
    recorder.start(1000);
    localRehearsalRecorder=recorder;stop.disabled=false;
    localRehearsalStatus('내 기기에서만 테스트 녹화 중입니다. 말하고 화면 구성을 바꿔 보세요. 종료 후 녹화본을 재생하세요.');
  }catch(error){
    start.disabled=false;stop.disabled=true;
    localRehearsalStatus('테스트 준비 실패: '+String(error?.message||error));
  }
}
function stopLocalRehearsal(){
  if(localRehearsalRecorder?.state==='recording')localRehearsalRecorder.stop();
  if($('localRehearsalStop'))$('localRehearsalStop').disabled=true;
}
window.addEventListener('pagehide',()=>{
  if(localRehearsalRecorder?.state==='recording'){
    localRehearsalRecorder.onstop=null;
    try{localRehearsalRecorder.stop()}catch{}
  }
  releaseLocalRehearsal();
});
async function startBroadcast(){
  if(localRehearsalRecorder?.state==='recording'){localRehearsalStatus('먼저 비공개 테스트 녹화를 중지하고 영상을 확인하세요.');return}
  // Check server-side tenant authority before allocating rooms, provider sessions,
  // recording resources or any external broadcast destination.
  if(!await verifyHostAccess())return;
  if(!state.studioPrepared){const prepared=await prepareStudio();if(!prepared)return}
  $('goLiveButton').disabled=true;
  const ready=await startHost();if(!ready){$('goLiveButton').disabled=false;return}
  await goLive();
}
async function endLive(){if(!state.room)return;state.closing=true;try{await api(`/rooms/${state.room.id}/status`,{method:'POST',body:JSON.stringify({status:'ending'})});await stopRecording();if(state.session)await api(`/rooms/${state.room.id}/sessions/${state.session.id}/leave`,{method:'POST',session:true,body:'{}'}).catch(()=>{});state.pc?.close();cleanupCollaboration();for(const id of [...state.extraCameras.keys()])disconnectExtraCamera(id);state.local?.getTracks().forEach(t=>t.stop());state.screen?.getTracks().forEach(t=>t.stop());state.canvasStream?.getTracks().forEach(t=>t.stop());cancelAnimationFrame(state.animationFrame);clearTimeout(state.drawTimer);void keepAwake(false);showLiveShare(false);await api(`/rooms/${state.room.id}/status`,{method:'POST',body:JSON.stringify({status:'ended'})});state.isLive=false;stopLiveElapsed();setControlState('camera',false);setControlState('mic',false);setControlState('screen',false);$('programBadge').textContent='종료';$('liveState').textContent='방송 종료';$('endLiveButton').disabled=true;$('endLiveButton').classList.add('hidden');$('goLiveButton').textContent='방송 종료됨';if(!state.recording)note('방송이 종료되었습니다.');await resetHostAfterEnd();window.dispatchEvent(new CustomEvent('ekodi:live:room-ended',{detail:{tenant:cfg.tenant}}))}catch(error){note(`방송 종료 처리 실패: ${error.message}`)}finally{state.closing=false}}
// After a broadcast ends, return the studio to a ready preview so the host never sits on a black program monitor.
async function resetHostAfterEnd(){
  for(const t of [...(state.local?.getTracks?.()||[]),...(state.screen?.getTracks?.()||[]),...(state.canvasStream?.getTracks?.()||[])])try{t.stop()}catch{}
  Object.assign(state,{room:null,pc:null,session:null,local:null,screen:null,program:null,canvas:null,ctx:null,canvasStream:null,animationFrame:null,hosting:false,isLive:false,studioPrepared:false,presenterHidden:false,managementCameraPair:null,managementAutoShow:false});state.managementSeen?.clear?.();
  for(const [id,overlay] of [...state.overlays]){if(id!=='presenter'&&id!=='chat'){overlay.video?.remove?.();state.overlays.delete(id)}else overlay.visible=false}
  syncOverlayHandles();renderSourceCards();setSourceVideo('screenSource',null);
  $('roomLinks')?.classList.add('hidden');
  const badge=$('programBadge');if(badge)badge.textContent='종료됨';if($('liveState'))$('liveState').textContent='방송 종료';
  const go=$('goLiveButton');if(go){go.textContent='방송 시작';go.disabled=true}
  const ok=await prepareStudio();
  if(badge)badge.textContent='대기';
  note(ok?'방송이 종료되었습니다. 카메라 미리보기로 돌아왔습니다 — 새 방송을 바로 시작할 수 있습니다.':'방송이 종료되었습니다. 카메라를 다시 켜 주세요.');
}
// 화면공유 방식(전체 화면·앱 창·브라우저 탭)은 브라우저 선택창의 첫 탭을 고르는 힌트다.
// Moved from the retired /ekodichurch/live/ studio (2026-12-12) so every site uses one module.
const SHARE_SURFACES={screen:'monitor',window:'window',tab:'browser'};
function displayMediaOptions(){const mode=$('shareModeSelect')?.value;return {video:{frameRate:{ideal:15,max:30},displaySurface:SHARE_SURFACES[mode]||'monitor'},audio:false}}
async function shareScreen(){if(!state.local)return note('먼저 카메라를 준비해 주세요.');if(state.screen){state.screen.getTracks().forEach(track=>track.stop());state.screen=null;setSourceVideo('screenSource',null);state.presenterHidden=false;removeOverlay('presenter');setControlState('screen',false);return note('화면공유 종료')}try{const stream=await navigator.mediaDevices.getDisplayMedia(displayMediaOptions());state.screen=stream;state.presenterHidden=false;setSourceVideo('screenSource',stream);setControlState('screen',true,'화면공유 중');const presenter=ensureOverlay('presenter',{type:'video',label:'발표자',stream:state.local});presenter.visible=!worshipLayoutActive();syncOverlayHandles();renderSourceCards();stream.getVideoTracks()[0]?.addEventListener('ended',()=>{state.screen=null;state.presenterHidden=false;setSourceVideo('screenSource',null);removeOverlay('presenter');setControlState('screen',false)},{once:true});note(!worshipLayoutActive()?'화면공유 중':state.programLayout==='video-full'?'화면공유 준비됨 — 「영상 전부」에서는 보이지 않습니다. 다른 화면 배치를 고르면 PPT 자리에 나옵니다.':'화면공유 중 — PPT 자리에 나옵니다.')}catch(error){if(error.name!=='NotAllowedError')note(`화면공유 실패: ${error.message}`)}}
function renderChatMessages(){for(const id of ['studioChatMessages','viewerChatMessages']){const root=$(id);if(!root)continue;root.replaceChildren();for(const row of state.chatMessages.slice(-80)){const item=document.createElement('div');item.className='chat-message';const meta=document.createElement('span');meta.textContent=row.displayName||'참여자';const p=document.createElement('p');p.textContent=row.message||'';item.append(meta,p);root.append(item)}root.scrollTop=root.scrollHeight}}
async function refreshChat(){if(!state.room)return;try{const data=await api(`/rooms/${encodeURIComponent(state.room.id)}/chat`);state.chatMessages=data.messages||[];renderChatMessages();if($('studioChatState'))$('studioChatState').textContent='연결';if($('viewerChatState'))$('viewerChatState').textContent='연결'}catch{}}
function collaborationPollDelay(kind){if(document.visibilityState==='hidden')return 30000;return kind==='chat'?8000:kind==='approval'?5000:10000}
function startChatPolling(){clearTimeout(state.chatTimer);const poll=async()=>{if(!state.room)return;await refreshChat();state.chatTimer=setTimeout(poll,collaborationPollDelay('chat'))};void poll()}
async function sendChat(inputId,label){const input=$(inputId),message=input?.value?.trim();if(!message||!state.room)return;input.disabled=true;try{await api(`/rooms/${encodeURIComponent(state.room.id)}/chat`,{method:'POST',body:JSON.stringify({message,displayName:label})});input.value='';await refreshChat()}catch(error){note(`채팅 전송 실패: ${error.message}`,inputId.startsWith('viewer')?'viewerStatus':'statusLog')}finally{input.disabled=false;input.focus()}}
function renderParticipationRequests(rows=[]){const root=$('participantRequests');if(!root)return;root.replaceChildren();const pending=rows.filter(r=>r.status==='pending'),stateEl=$('participantRequestState');if(stateEl)stateEl.textContent=`${pending.length}건 대기`;if(!pending.length){const empty=document.createElement('small');empty.textContent='참여 카메라 요청 없음';root.append(empty);return}for(const row of pending){const item=document.createElement('div');item.className='participant-request';const name=document.createElement('strong');name.textContent=row.displayName||'참여자';const actions=document.createElement('div'),approve=document.createElement('button'),reject=document.createElement('button');approve.type=reject.type='button';approve.textContent='승인';reject.textContent='거절';approve.addEventListener('click',()=>decideParticipation(row.id,'approved'));reject.addEventListener('click',()=>decideParticipation(row.id,'rejected'));actions.append(approve,reject);item.append(name,actions);root.append(item)}}
async function decideParticipation(id,status){if(!state.room)return;try{await api(`/rooms/${encodeURIComponent(state.room.id)}/participation-requests/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify({status})});await refreshParticipantSources()}catch(error){note(`참여 요청 처리 실패: ${error.message}`)}}
async function ensureParticipantPull(source){const kind=source.sourceRole==='management_camera'?'management_camera':'participant',id=`${kind}:${source.actorKey}`;if(state.participantPulls.has(id))return state.participantPulls.get(id);const created=await api(`/rooms/${encodeURIComponent(state.room.id)}/sessions`,{method:'POST',body:JSON.stringify({role:'viewer'})}),session=created.session,pc=new RTCPeerConnection({iceServers:created.iceServers||[]}),stream=new MediaStream(),label=source.displayName||'참여자 카메라',overlay=ensureOverlay(id,{type:'video',label,stream}),item={id,label,kind,source,session,pc,stream,overlay,ready:false};state.participantPulls.set(id,item);renderSourceCards();pc.ontrack=event=>{for(const track of event.streams?.[0]?.getTracks?.()||[event.track])if(!stream.getTracks().some(x=>x.id===track.id))stream.addTrack(track);item.ready=true;overlay.video?.play?.().catch(()=>{});if(kind==='management_camera'&&state.managementAutoShow&&!item.autoShown){item.autoShown=true;addOverlay(id);note(`${label}을(를) 방송 화면에 올렸습니다. 끌어서 위치·크기를 조절하세요.`)}renderSourceCards()};const pulled=await sessionApi(`/rooms/${encodeURIComponent(state.room.id)}/sessions/${encodeURIComponent(session.id)}/pull`,session.accessKey,{method:'POST',body:JSON.stringify({tracks:(source.tracks||[]).map(track=>({trackName:track.trackName}))})});if(!pulled.empty){const offer=providerDescription(pulled);if(offer?.sdp){await pc.setRemoteDescription(offer);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await waitIce(pc);await sessionApi(`/rooms/${encodeURIComponent(state.room.id)}/sessions/${encodeURIComponent(session.id)}/renegotiate`,session.accessKey,{method:'PUT',body:JSON.stringify({sessionDescription:pc.localDescription})})}}return item}
async function refreshParticipantSources(){if(!state.room||!token())return;try{const [requests,sources]=await Promise.all([api(`/rooms/${encodeURIComponent(state.room.id)}/participation-requests`),api(`/rooms/${encodeURIComponent(state.room.id)}/participant-sources`)]);renderParticipationRequests(requests.requests||[]);for(const source of (sources.sources||[]).slice(0,8)){const kind=source.sourceRole==='management_camera'?'management_camera':'participant',id=`${kind}:${source.actorKey}`;if(!state.participantPulls.has(id))await ensureParticipantPull(source).catch(()=>{})}renderSourceCards()}catch{}}
function startParticipantMonitoring(){state.participantWatchMode='host';clearTimeout(state.participantTimer);const poll=async()=>{if(!state.room||state.participantWatchMode!=='host')return;await refreshParticipantSources();state.participantTimer=setTimeout(poll,collaborationPollDelay('participant'))};void poll()}
async function requestCameraParticipation(){if(!state.room)return;if(!token())return login();try{await api(`/rooms/${encodeURIComponent(state.room.id)}/participation-requests`,{method:'POST',body:JSON.stringify({displayName:'참여자'})});if($('participantCameraState'))$('participantCameraState').textContent='승인 대기';startParticipantApprovalPolling()}catch(error){note(`카메라 참여 요청 실패: ${error.message}`,'viewerStatus')}}
function startParticipantApprovalPolling(){state.participantWatchMode='approval';clearTimeout(state.participantTimer);const poll=async()=>{if(!state.room||!token()||state.participantWatchMode!=='approval')return;try{const data=await api(`/rooms/${encodeURIComponent(state.room.id)}/participation-request/me`),status=data.request?.status;if($('participantCameraState'))$('participantCameraState').textContent=status==='approved'?'승인됨':status==='rejected'?'거절됨':status==='pending'?'승인 대기':'대기';if(status==='approved'&&!state.participantPublish)await startParticipantCameraPublish();if(status==='rejected'){state.participantWatchMode='';return}}catch{}state.participantTimer=setTimeout(poll,collaborationPollDelay('approval'))};void poll()}
async function startParticipantCameraPublish(){if(state.participantPublish||!state.room)return;try{const deviceId=$('participantCameraSelect')?.value,speakingLanguage=$('participantSpeakLanguage')?.value||'ko',stream=await navigator.mediaDevices.getUserMedia({video:deviceId?{deviceId:{exact:deviceId},width:{ideal:1280},height:{ideal:720}}:{width:{ideal:1280},height:{ideal:720}},audio:{echoCancellation:true,noiseSuppression:true}}),preview=$('participantCameraPreview');if(preview){preview.srcObject=stream;preview.classList.remove('hidden');preview.play?.().catch(()=>{})}const created=await api(`/rooms/${encodeURIComponent(state.room.id)}/sessions`,{method:'POST',body:JSON.stringify({role:'presenter'})}),session=created.session,pc=new RTCPeerConnection({iceServers:created.iceServers||[]});for(const track of stream.getTracks())pc.addTrack(track,stream);const offer=await pc.createOffer();await pc.setLocalDescription(offer);await waitIce(pc);const tracks=trackPayload(pc,stream,'camera',speakingLanguage),published=await sessionApi(`/rooms/${encodeURIComponent(state.room.id)}/sessions/${encodeURIComponent(session.id)}/publish`,session.accessKey,{method:'POST',body:JSON.stringify({sessionDescription:pc.localDescription,tracks})}),answer=providerDescription(published);if(!answer?.sdp)throw new Error('media_server_answer_missing');await pc.setRemoteDescription(answer);state.participantPublish={pc,session,stream};if($('participantCameraState'))$('participantCameraState').textContent='카메라 송출 중'}catch(error){if($('participantCameraState'))$('participantCameraState').textContent='연결 실패';note(`카메라 연결 실패: ${error.message}`,'viewerStatus')}}
function cleanupCollaboration(){clearTimeout(state.chatTimer);clearTimeout(state.participantTimer);state.chatTimer=null;state.participantTimer=null;state.participantWatchMode='';for(const item of state.participantPulls.values()){item.pc?.close();item.stream?.getTracks?.().forEach(t=>t.stop());item.overlay?.video?.remove?.()}state.participantPulls.clear();if(state.participantPublish){state.participantPublish.pc?.close();state.participantPublish.stream?.getTracks?.().forEach(t=>t.stop());state.participantPublish=null}}
// Viewers follow the host: when the room leaves 'live' (or media drops), clear the frozen frame and wait for the next broadcast.
const VIEWER_STATUS_POLL_MS=10000,VIEWER_NEXT_POLL_MS=30000;
function startViewerEndWatch(id){
  clearTimeout(state.viewerEndTimer);clearInterval(state.viewerFreezeTimer);let failures=0;
  const stillLive=async()=>{
    // Public tenant status first (works for anonymous and expired-login viewers), room detail as a fallback.
    try{const live=await api(`/live?tenant=${encodeURIComponent(cfg.tenant)}`);if(live&&typeof live.live==='boolean'){failures=0;return Boolean(live.live&&live.room&&live.room.id===id)}}catch{}
    try{const d=await api(`/rooms/${encodeURIComponent(id)}`);failures=0;return d.room?.status==='live'}catch{failures++;return failures<3}
  };
  const tick=async()=>{if(state.hosting||!state.room||state.room.id!==id)return;if(!await stillLive())return void viewerBroadcastEnded();if(state.viewerStalled){state.viewerStalled=false;note('영상이 멈춰 자동으로 다시 연결합니다.','viewerStatus');clearInterval(state.viewerFreezeTimer);await closeViewerSession();void joinViewer(id);return}state.viewerEndTimer=setTimeout(tick,VIEWER_STATUS_POLL_MS)};
  state.viewerEndTimer=setTimeout(tick,VIEWER_STATUS_POLL_MS);
  state.viewerEndCheck=()=>{clearTimeout(state.viewerEndTimer);state.viewerEndTimer=setTimeout(tick,1500)};
  const pc=state.pc;pc?.addEventListener?.('connectionstatechange',()=>{if(state.pc!==pc)return;if(pc.connectionState==='failed'){state.viewerStalled=true;state.viewerEndCheck?.()}else if(pc.connectionState==='disconnected'){setTimeout(()=>{if(state.pc===pc&&pc.connectionState!=='connected'){state.viewerStalled=true;state.viewerEndCheck?.()}},6000)}});
  for(const track of state.remote.getTracks()){track.addEventListener?.('ended',()=>state.viewerEndCheck?.());track.addEventListener?.('mute',()=>state.viewerEndCheck?.())}
  // Frozen-frame guard: if the picture stops advancing for ~12s, check status right away.
  const video=$('viewerVideo');let lastTime=-1,stalled=0;
  state.viewerFreezeTimer=setInterval(()=>{if(!video||state.room?.id!==id||!video.srcObject){clearInterval(state.viewerFreezeTimer);return}const t=video.currentTime;if(t===lastTime&&!video.paused){if(++stalled>=3){stalled=0;state.viewerStalled=true;state.viewerEndCheck?.()}}else{stalled=0;lastTime=t}},4000);
}
async function viewerBroadcastEnded(message='방송이 종료되었습니다.'){clearTimeout(state.viewerEndTimer);clearInterval(state.viewerFreezeTimer);state.viewerEndCheck=null;await closeViewerSession();const empty=$('viewerEmpty');if(empty){empty.textContent=`${message} 다음 방송이 시작되면 자동으로 연결됩니다.`;empty.classList.remove('hidden')}note('방송 종료','viewerStatus');waitNextBroadcast()}
function waitNextBroadcast(){clearTimeout(state.viewerNextTimer);const tick=async()=>{if(state.hosting)return;try{const live=await api(`/live?tenant=${encodeURIComponent(cfg.tenant)}`);if(live.live&&live.room){void joinViewer(live.room.id);return}}catch{}state.viewerNextTimer=setTimeout(tick,VIEWER_NEXT_POLL_MS)};state.viewerNextTimer=setTimeout(tick,VIEWER_NEXT_POLL_MS)}
// 에코디 심야기도회: 매주 일~목 23:30 (KST). 교회·선교회 라이브에서 기도회 시간대(22:30~다음날 01:30)에
// 방송 중이 아니면 준비 안내를 표시한다.
const MIDNIGHT_PRAYER_TENANTS=new Set(['ekodichurch','ekodimission']);
const MIDNIGHT_PRAYER_IDLE='지금은 에코디 심야기도회 방송 준비중입니다';
function midnightPrayerWindow(at=new Date()){
  const k=new Date(at.getTime()+9*3600e3),day=k.getUTCDay(),minutes=k.getUTCHours()*60+k.getUTCMinutes();
  if(minutes>=22*60+30)return day<=4;
  if(minutes<90)return day>=1&&day<=5;
  return false;
}
// 2026 성탄축하예배(12/25 11:00 KST): 심야기도회 시간이 끝난 01:30부터 예배가 끝나는 13:00까지 표시하고 자동으로 사라진다.
const CHRISTMAS_WORSHIP_IDLE='지금은 성탄축하예배 방송 준비중입니다';
const christmasWorshipWindow=(at=new Date())=>at>=new Date('2026-12-25T01:30:00+09:00')&&at<new Date('2026-12-25T13:00:00+09:00');
function idleViewerText(fallback,at=new Date()){if(!MIDNIGHT_PRAYER_TENANTS.has(String(cfg.tenant||'')))return fallback;return midnightPrayerWindow(at)?MIDNIGHT_PRAYER_IDLE:christmasWorshipWindow(at)?CHRISTMAS_WORSHIP_IDLE:fallback}
async function joinViewer(roomId=''){clearTimeout(state.viewerNextTimer);show('viewerView');note('연결 중','viewerStatus');try{let id=roomId;if(!id){const live=await api(`/live?tenant=${encodeURIComponent(cfg.tenant)}`);if(!live.live||!live.room){$('viewerEmpty').textContent=idleViewerText('현재 방송 없음 · 방송이 시작되면 자동으로 연결됩니다.');$('viewerEmpty').classList.remove('hidden');note(idleViewerText('현재 방송 없음'),'viewerStatus');waitNextBroadcast();return}id=live.room.id}let detail=await api(`/rooms/${encodeURIComponent(id)}`);state.room=detail.room;window.dispatchEvent(new CustomEvent('ekodi:live:room',{detail:{tenant:cfg.tenant,roomId:state.room.id,role:'viewer'}}));state.viewerTracks=detail.tracks||[];renderInterpretationAvailability(state.viewerTracks);$('viewerTitle').textContent=state.room.title||cfg.defaultTitle;startChatPolling();await refreshCameraDevices().catch(()=>{});if(state.room.status!=='live'){if(['ending','ended'].includes(state.room.status)){await viewerBroadcastEnded();return}note(idleViewerText('방송 준비 중'),'viewerStatus');if(idleViewerText('')){$('viewerEmpty').textContent=MIDNIGHT_PRAYER_IDLE;$('viewerEmpty').classList.remove('hidden')}waitNextBroadcast();return}let lastError=null;for(let attempt=0;attempt<5;attempt++){try{const result=await connectViewerMedia(id,state.viewerTracks,state.viewerLanguage);if(result.empty)lastError=new Error('media_tracks_not_ready');else if(result.ok){const translated=state.viewerLanguage!=='original'&&state.viewerTracks.some(track=>(track.source_type||track.sourceType)==='translation'&&String(track.language_code||track.languageCode||'').toLowerCase()===state.viewerLanguage);note(translated?`${LANGUAGE_LABELS[state.viewerLanguage]||state.viewerLanguage} 통역`:(state.viewerLanguage==='original'?'수신 중':'통역 준비 중 · 원음'),'viewerStatus');startViewerEndWatch(id);return}else lastError=new Error('publisher_media_unavailable')}catch(error){lastError=error}if(attempt<4){note('다시 연결 중','viewerStatus');await closeViewerSession();await new Promise(resolve=>setTimeout(resolve,800));detail=await api(`/rooms/${encodeURIComponent(id)}`);state.room=detail.room;state.viewerTracks=detail.tracks||[];renderInterpretationAvailability(state.viewerTracks);if(state.room.status!=='live')throw new Error('broadcast_no_longer_live')}}if(lastError?.message==='media_tracks_not_ready'){$('viewerEmpty').textContent='송출 준비 중';note('송출 준비 중','viewerStatus');waitNextBroadcast();return}if(lastError?.message==='publisher_media_unavailable'){$('viewerEmpty').textContent='영상 없음';note('영상 확인 필요','viewerStatus');waitNextBroadcast();return}throw lastError}catch(error){const text=error.status===401?'로그인한 분만 볼 수 있는 방송입니다. 공개 방송이 시작되면 자동으로 연결됩니다.':'방송에 다시 연결하고 있습니다. 잠시만 기다려 주세요.';$('viewerEmpty').textContent=text;$('viewerEmpty').classList.remove('hidden');note(text,'viewerStatus');waitNextBroadcast()}}
async function switchViewerLanguage(value){state.viewerLanguage=LANGUAGE_LABELS[value]?value:'original';if($('viewerListenLanguage'))$('viewerListenLanguage').value=state.viewerLanguage;if(!state.room){renderInterpretationAvailability(state.viewerTracks);return}try{const detail=await api(`/rooms/${encodeURIComponent(state.room.id)}`);state.viewerTracks=detail.tracks||[];renderInterpretationAvailability(state.viewerTracks);if(state.room.status!=='live')return;await closeViewerSession();const result=await connectViewerMedia(state.room.id,state.viewerTracks,state.viewerLanguage);const translated=state.viewerLanguage!=='original'&&state.viewerTracks.some(track=>(track.source_type||track.sourceType)==='translation'&&String(track.language_code||track.languageCode||'').toLowerCase()===state.viewerLanguage);if(result.ok)note(translated?`${LANGUAGE_LABELS[state.viewerLanguage]} 통역`:(state.viewerLanguage==='original'?'원음':'통역 준비 중 · 원음'),'viewerStatus')}catch(error){note(`언어 전환 실패: ${error.message}`,'viewerStatus')}}
async function refreshLive(){try{const live=await api(`/live?tenant=${encodeURIComponent(cfg.tenant)}`);$('liveState').textContent=live.live?'현재 LIVE':'현재 대기';if(live.live)$('joinButton').textContent='현재 방송 참여하기'}catch{$('liveState').textContent='상태 확인 필요'}}
ensureOverlay('presenter',{type:'video',label:'발표자'});ensureOverlay('chat',{type:'chat',label:'실시간 채팅'});
setupProgramDrop();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible'||!state.room)return;startChatPolling();if(state.participantWatchMode==='host')startParticipantMonitoring();else if(state.participantWatchMode==='approval')startParticipantApprovalPolling()});
$('presenterOverlaySource')?.addEventListener('dragstart',event=>event.dataTransfer?.setData('text/ekodi-overlay','presenter'));
$('presenterOverlaySource')?.addEventListener('click',()=>state.overlays.get('presenter')?.visible?removeOverlay('presenter'):addOverlay('presenter'));
$('chatOverlaySource')?.addEventListener('dragstart',event=>event.dataTransfer?.setData('text/ekodi-overlay','chat'));
$('chatOverlaySource')?.addEventListener('click',()=>state.overlays.get('chat')?.visible?removeOverlay('chat'):addOverlay('chat'));
// LIVE-GUIDE-MISSION-001: PPT·순서지 겹치기 소스(교회·선교회 라이브). 안내 패널의 현재 장을 받아 그린다.
for(const [id,el,label] of [['slides','slidesOverlaySource','PPT'],['order','orderOverlaySource','순서지']]){const card=$(el);if(!card)continue;card.addEventListener('dragstart',event=>event.dataTransfer?.setData('text/ekodi-overlay',id));card.addEventListener('click',()=>{if(state.overlays.get(id)?.visible)return removeOverlay(id);if(!state.guide)return note('공개된 순서지·PPT를 불러온 뒤 방송 화면에 추가할 수 있습니다.');ensureOverlay(id,{type:id,label});addOverlay(id)})}
addEventListener('ekodi:live:guide',event=>{state.guide=event.detail||null});
addEventListener('ekodi:live:blackout',event=>{state.blackout=Boolean(event.detail)}); // 진행화면 「화면 가리기」
// LIVE-PROGRAM-001: 고른 방송 종류의 제목·날짜·배치를 방송 화면과 방 만들기에 쓴다.
addEventListener('ekodi:live:program',event=>{const d=event.detail||{};state.programMeta=d.meta||null;state.programLayout=d.layout||'text';if($('programStage'))$('programStage').dataset.layout=state.programLayout;if(d.activity)params.set('activity',d.activity);if(d.meta?.title)params.set('title',d.meta.title);if($('roomTitle')&&d.meta?.title&&!state.room)$('roomTitle').textContent=d.meta.title;if(state.canvas)scheduleDraw()});
// LIVE-TEST-001: 시험방송 — 비공개 방, 녹화 없음, 유튜브만(고른 경우), 5분 뒤 자동 종료.
let testStopTimer=null;
function armTestStop(){clearTimeout(testStopTimer);testStopTimer=setTimeout(()=>{if(state.testMode&&state.isLive)void endLive()},5*60*1000)}
async function startTestBroadcast(youtube){if(state.isLive||state.hosting)return;if(state.room)return note('이미 방송방이 준비되어 있습니다. 화면을 새로고침한 뒤 시험방송을 눌러 주세요.');$('testLivePanel').hidden=true;state.testMode={youtube};await startBroadcast();if(!state.isLive){/* 시작에 실패한 비공개 시험방을 다음 실제 방송이 이어 쓰지 않게 정리한다. */const room=state.room;if(room)await api(`/rooms/${encodeURIComponent(room.id)}/status`,{method:'POST',body:JSON.stringify({status:'ended'})}).catch(()=>{});try{state.pc?.close()}catch{}Object.assign(state,{room:null,session:null,pc:null,hosting:false,testMode:null});$('goLiveButton').disabled=!state.studioPrepared}}
addEventListener('ekodi:live:youtube-auto',event=>{const help=$('testLiveYoutubeHelp');if(help)help.hidden=Boolean(event.detail?.ready);if($('testLiveYoutube'))$('testLiveYoutube').textContent=event.detail?.ready?'유튜브까지 시험 (일부 공개)':'유튜브까지 시험'});
$('testLiveButton')?.addEventListener('click',()=>{const box=$('testLivePanel');box.hidden=!box.hidden;if(!box.hidden)box.scrollIntoView({block:'end'})});
$('testLiveYoutube')?.addEventListener('click',()=>void startTestBroadcast(true));
$('testLiveInternal')?.addEventListener('click',()=>void startTestBroadcast(false));
addEventListener('ekodi:live:room-ended',()=>{clearTimeout(testStopTimer);state.testMode=null});
// LIVE-SINGLE-TAB-001: 준비실을 두 탭에서 열면 나중에 연 탭만 카메라를 쓴다. 방송 중인 탭은 건드리지 않는다.
const studioTabs='BroadcastChannel' in window&&!cfg.cameraPair?new BroadcastChannel('ekodi-live-studio-'+cfg.tenant):null,studioTabId=Math.random().toString(36).slice(2);
if(studioTabs)studioTabs.onmessage=event=>{const m=event.data||{};if(m.id===studioTabId)return;if(m.type==='claim'){if(state.isLive||state.hosting){studioTabs.postMessage({type:'busy',id:studioTabId});return}if(!state.studioPrepared)return;state.local?.getTracks().forEach(track=>track.stop());state.local=null;state.studioPrepared=false;setControlState('camera',false);setControlState('mic',false);note('다른 탭에서 방송 준비실을 열어 이 탭의 카메라·마이크를 껐습니다. 여기서 쓰려면 「카메라」를 누르세요.')}else if(m.type==='busy'&&!state.isLive)note('다른 탭에서 이미 방송 중입니다. 그 탭에서 계속해 주세요.')};
// LIVE-WORSHIP-LAYOUT-001: 교회·선교회 방송은 예배 배치를 기본으로 켠다(화면공유 중에는 화면공유가 우선).
if($('worshipLayoutSource')){state.worshipLayout=true;renderWorshipLayoutButton();$('worshipLayoutSource').addEventListener('click',()=>{state.worshipLayout=!state.worshipLayout;renderWorshipLayoutButton();if(state.canvas)scheduleDraw()})}
$('connectExtraCameraButton')?.addEventListener('click',connectExtraCamera);
$('landscapeButton')?.addEventListener('click',()=>setProgramOrientation('landscape'));
$('portraitButton')?.addEventListener('click',()=>setProgramOrientation('portrait'));
$('cameraFitSelect')?.addEventListener('change',event=>setCameraFit(event.target.value));
$('refreshParticipantSourcesButton')?.addEventListener('click',refreshParticipantSources);
$('studioChatForm')?.addEventListener('submit',event=>{event.preventDefault();void sendChat('studioChatInput','방송자')});
$('viewerChatForm')?.addEventListener('submit',event=>{event.preventDefault();void sendChat('viewerChatInput','참여자')});
$('requestSpeakButton')?.addEventListener('click',requestCameraParticipation);
$('viewerListenLanguage')?.addEventListener('change',event=>void switchViewerLanguage(event.target.value));
$('openManagementCameraButton')?.addEventListener('click',()=>void openManagementCameraDialog());
$('newManagementCameraPairButton')?.addEventListener('click',()=>void createManagementCameraPair());
$('copyManagementCameraUrlButton')?.addEventListener('click',async()=>{const value=$('managementCameraUrl')?.value||'';if(value)await navigator.clipboard?.writeText?.(value);note('QR카메라 링크 복사됨')});
$('managementCameraDialog')?.addEventListener('close',()=>{clearTimeout(state.managementCameraTimer);state.managementCameraTimer=null});
$('managementCameraConnect')?.addEventListener('click',()=>void connectManagementDeviceCamera());
$('managementCameraSwitch')?.addEventListener('click',()=>void switchManagementDeviceCamera());
$('refreshDestinationsButton')?.addEventListener('click',()=>{if(!token())return login();loadExternalDestinations()});
$('connectionCheckRefresh')?.addEventListener('click',()=>{if(!token())return login();$('connectionCheckSummary').textContent='확인 중';loadExternalDestinations()});
$('connectionCheckToggle')?.addEventListener('click',()=>{const open=Boolean($('connectionCheckBody')?.hidden);setConnectionCheckOpen(open);try{localStorage.setItem('ekodi-live-connection-folded',open?'0':'1')}catch{}});
$('localRehearsalStart')?.addEventListener('click',startLocalRehearsal);
$('localRehearsalStop')?.addEventListener('click',stopLocalRehearsal);
$('hostButton')?.addEventListener('click',prepareStudio);$('joinButton')?.addEventListener('click',()=>joinViewer());$('goLiveButton')?.addEventListener('click',startBroadcast);$('endLiveButton')?.addEventListener('click',()=>{if(state.isLive&&!confirm('현재 방송을 종료할까요?'))return;void endLive()});$('screenButton')?.addEventListener('click',shareScreen);$('cameraButton')?.addEventListener('click',async()=>{try{const live=state.local?.getVideoTracks?.().find(track=>track.readyState==='live');if(live){live.enabled=!live.enabled;$('cameraButton').textContent=live.enabled?'카메라':'카메라 꺼짐';setControlState('camera',live.enabled,live.enabled?'카메라 켜짐':'카메라 꺼짐');return note(live.enabled?'카메라를 켰습니다.':'카메라를 껐습니다.')}await acquireCamera();await refreshCameraDevices();note(micNote()||'카메라 준비 완료')}catch(error){setControlState('camera',false,'카메라 사용 불가');note(cameraErrorText(error))}});$('micButton')?.addEventListener('click',()=>{const track=state.local?.getAudioTracks?.()[0];if(!track)return note(micNote()||'먼저 카메라·마이크를 준비해 주세요.');track.enabled=!track.enabled;$('micButton').textContent=track.enabled?'마이크':'마이크 꺼짐';setControlState('mic',track.enabled,track.enabled?'마이크 켜짐':'마이크 꺼짐')});$('copyLinkButton')?.addEventListener('click',async()=>{await navigator.clipboard?.writeText?.($('shareLink').value);note('링크 복사됨')});$('openViewerButton')?.addEventListener('click',openViewerWindow);addEventListener('pagehide',hostExitCleanup);addEventListener('beforeunload',event=>{if(!state.hosting||!state.isLive||state.closing)return;event.preventDefault();event.returnValue='' });
window.addEventListener('resize',syncOverlayHandles);
window.addEventListener('ekodi:live:relay-changed',()=>{if(token())void loadExternalDestinations()});
if(cfg.cameraPair){state.managementDeviceKey=managementDeviceKey(cfg.cameraPair);note('대기','managementCameraDeviceStatus');addEventListener('pagehide',()=>{clearTimeout(state.managementCameraTimer);state.managementDevicePc?.close();state.managementDeviceStream?.getTracks?.().forEach(track=>track.stop())})}else{void bootstrapAuthHandoff().catch(error=>note(`로그인 연결 실패: ${error.message}`,'entryNote')).finally(()=>{if(params.get('mode')==='studio'){/* 관리자는 카메라를 켜기 전에도 연결 설정을 바로 본다. 권한 없는 계정은 서버가 403으로 막고 패널은 숨겨진 채 유지. */if(token())void loadExternalDestinations();prepareStudio();}
else if(churchInlineViewer || params.get('mode')==='viewer' || params.get('room')){
  void joinViewer(params.get('room')||'');
  if(churchInlineViewer)window.setInterval(()=>{
    if(document.visibilityState==='visible'&&!state.room&&!state.pc)void joinViewer();
  },45000);
}else refreshLive()})}
// After 방송 시작, show the public viewing link right under the button so the
// host can copy it or send it (KakaoTalk etc.) without leaving the studio.
function liveViewerUrl(){const u=new URL(location.pathname,location.origin);u.searchParams.set('mode','viewer');return u.href}
function showLiveShare(on){const box=document.getElementById('liveShare');if(!box)return;box.classList.toggle('hidden',!on);if(!on)return;const url=liveViewerUrl();const input=document.getElementById('liveShareUrl');input.value=url;document.getElementById('liveShareOpen').href=url;const send=document.getElementById('liveShareSend');send.hidden=!navigator.share}
})();
/* LIVE-STUDIO-PLAIN-001 (2026-12-31 소유자 지시): 같은 상태를 두 번 적지 않고, 영상 아래 빈 곳에 방송 종류·배치·넘기기를 둔다. */
(()=>{
  const view=document.querySelector('#studioView.studio-plain');if(!view)return;
  // 예배 진행화면(/worship/…) 안의 방송 칸은 슬라이드가 미리보기를 대신하므로 예전 구성을 그대로 쓴다.
  let dock=false;try{dock=window.parent!==window&&/\/worship(\/|$)/.test(window.parent.location.pathname)}catch{}
  if(dock){view.classList.remove('studio-plain');view.querySelector('.studio-under')?.remove();return}
  const $=id=>document.getElementById(id),pager=$('studioPager'),move=$('churchHostPrev')?.parentElement||document.querySelector('#programProgress .program-progress-move');
  if(pager&&move)pager.append(move);
  const badge=$('programBadge');if(badge){const paint=()=>{badge.hidden=badge.textContent.trim()==='대기'};new MutationObserver(paint).observe(badge,{childList:true,characterData:true,subtree:true});paint()}
  // 이 기기 녹화 시험은 「시험방송」 안에, 송출 요약 한 줄은 「방송 시작」 바로 위에 둔다.
  const rehearsal=view.querySelector('.church-rehearsal'),test=$('testLivePanel'),check=$('connectionCheck'),actions=view.querySelector('.broadcast-actions');
  // LIVE-STUDIO-EMBED-FIT-001: 마이페이지 안에서는 창을 내용만큼 늘려 스크롤을 바깥 하나로 만든다.
  const root=document.documentElement;
  if(root.dataset.churchStudioEmbed||root.dataset.siteStudioEmbed){
    root.classList.add('studio-embed');let host=null;try{host=window.frameElement}catch{}
    const main=document.querySelector('main');
    if(host&&main&&'ResizeObserver' in window){const fit=()=>{const h=Math.ceil(main.getBoundingClientRect().bottom+window.scrollY);if(h>300&&!view.classList.contains('hidden'))host.style.setProperty('min-height',h+2+'px','important')};new ResizeObserver(fit).observe(main);addEventListener('resize',fit);addEventListener('pagehide',()=>host.style.removeProperty('min-height'));fit()}
  }
  if(rehearsal&&test)test.append(rehearsal);if(check&&actions)actions.prepend(check);
})();
/* Studio settings as tabs (2026-11-01): one section at a time so the whole panel fits one screen. */
(()=>{
  const panel=document.querySelector('#studioView .compact-panel');if(!panel||panel.dataset.tabs)return;
  const sections=[...panel.querySelectorAll(':scope>details')];if(!sections.length)return;
  const names=[['compact-settings','화면'],['source-manager','소스'],['participant-manager','참여'],['live-chat-box','채팅'],['live-interpretation-section','통역'],['delivery-settings','송출'],['church-host-guide','예배'],['program-progress','진행'],['program-content','내용']];
  const label=d=>(names.find(([cls])=>d.classList.contains(cls))||[0,d.querySelector('summary')?.textContent?.trim()||'설정'])[1];
  // 방송 준비실(교회·선교회·비즈)은 비슷한 탭을 묶어 한눈에 보이게 한다.
  const merged=document.querySelector('#studioView.studio-plain')?{소스:'화면',채팅:'참여',예배:'내용'}:{},group=name=>merged[name]||name;
  panel.dataset.tabs='true';panel.classList.add('studio-tabbed');
  const bar=document.createElement('div');bar.className='studio-tabs';bar.setAttribute('role','tablist');bar.setAttribute('aria-label','스튜디오 설정');
  const body=document.createElement('div');body.className='studio-tab-body';
  sections[0].before(bar);bar.after(body);
  let saved='';try{saved=group(localStorage.getItem('ekodi-live-studio-tab')||'')}catch{}
  const groups=[];for(const d of sections){const name=group(label(d));let g=groups.find(item=>item.name===name);if(!g)groups.push(g={name,panes:[]});g.panes.push(d)}
  const buttons=groups.map((g,i)=>{const id=`studioTab${i}`;g.panes.forEach((d,k)=>{d.id||(d.id=`studioPane${i}${k||''}`);d.setAttribute('role','tabpanel');d.setAttribute('aria-labelledby',id);body.append(d)});const b=document.createElement('button');b.type='button';b.id=id;b.className='studio-tab';b.setAttribute('role','tab');b.setAttribute('aria-controls',g.panes.map(d=>d.id).join(' '));b.textContent=g.name;b.dataset.tab=g.name;b.addEventListener('click',()=>select(i));bar.append(b);return b});
  function select(index,focus=false){groups.forEach((g,i)=>{const on=i===index;for(const d of g.panes){d.classList.toggle('studio-pane-active',on);if(on&&!d.open)d.open=true}buttons[i].classList.toggle('active',on);buttons[i].setAttribute('aria-selected',String(on));buttons[i].tabIndex=on?0:-1});body.scrollTop=0;if(focus)buttons[index].focus();try{localStorage.setItem('ekodi-live-studio-tab',buttons[index].dataset.tab)}catch{}}
  bar.addEventListener('keydown',e=>{const cur=buttons.indexOf(document.activeElement);if(cur<0)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();select((cur+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length,true)}});
  for(const d of sections)d.querySelector(':scope>summary')?.addEventListener('click',e=>e.preventDefault());
  const start=Math.max(0,buttons.findIndex(b=>b.dataset.tab===saved));
  const worshipTab=document.body.dataset.tenant==='ekodichurch'?buttons.findIndex(b=>b.dataset.tab===group('예배')):-1;
  // ?studioTab=delivery: 교회 마이페이지 「채널설정」 버튼이 송출(채널) 탭을 바로 연다(2026-12-24).
  const wantTab={delivery:'송출',worship:'예배',chat:'채팅'}[new URLSearchParams(location.search).get('studioTab')||''];
  const wanted=wantTab?buttons.findIndex(b=>b.dataset.tab===group(wantTab)):-1;
  const progressTab=buttons.findIndex(b=>b.dataset.tab==='진행'),known=buttons.some(b=>b.dataset.tab===saved);
  select(wanted>=0?wanted:progressTab>=0&&!known?progressTab:saved?Math.max(0,start):(worshipTab>=0?worshipTab:0));
  // 「송출 채널 · 스트림 키」로 들어오면 연결 설정이 길어도 그 탭이 바로 보이게 한다.
  if(wanted>=0)setTimeout(()=>{if(!document.getElementById('studioView')?.classList.contains('hidden'))buttons[wanted].scrollIntoView({block:'start'})},1200);
})();


/* LIVE-GUIDE-MISSION-001: 선교회 토요모임 행(church_worship_materials, saturday) → 라이브 순서지·PPT·나눔원고.
 * 순서는 모임준비실 기본 순서(여는찬양·말씀 읽기·하브루타 나눔·결단찬양·마침기도)와 같다. 성경 원문은 싣지 않는다(요약 원고만). */
function missionGuidePacket(row){
  const text=v=>String(v||'').trim();
  const songsFor=slot=>text(row?.songs).split(/\r?\n/).map(l=>l.trim().match(/^([^:：]{1,20})[:：]\s*(.*)$/)).filter(m=>m&&m[1].trim()===slot).map(m=>m[2].trim()).join(', ');
  const script=(Array.isArray(row?.sermon?.sections)?row.sermon.sections:[]).map(x=>({title:text(x?.title).slice(0,80),paras:(Array.isArray(x?.paras)?x.paras:[]).map(text).filter(Boolean).map(v=>v.slice(0,1200)).slice(0,12)})).filter(x=>x.title&&x.paras.length).slice(0,10);
  const questions=(script.find(x=>/질문/.test(x.title))||{paras:[]}).paras;
  const opening=songsFor('여는찬양')||'곡 미정',closing=songsFor('결단찬양')||'곡 미정',title=text(row?.title),scripture=text(row?.scripture)||'공통본문 확인필요',preacher=text(row?.preacher);
  const steps=[['여는찬양',opening],['말씀 읽기',scripture],['하브루타 나눔',[title&&'「'+title+'」',preacher].filter(Boolean).join(' · ')],['결단찬양',closing],['마침기도','인도자']];
  const K='EKODI MISSION';
  const slides=[{kicker:K,title:'에코디선교회 토요모임',lines:[[text(row?.service_date),text(row?.service_time)].filter(Boolean).join(' · '),title].filter(Boolean)},
    {kicker:K,title:'여는찬양',lines:opening.split(/\s*,\s*/)},
    {kicker:K,title:'말씀 읽기',lines:[scripture,title].filter(Boolean)},
    {kicker:K,title:'하브루타 나눔',lines:[title,preacher].filter(Boolean)},
    ...questions.slice(0,8).map((q,i)=>({kicker:K,title:'하브루타 나눔 · 질문 '+(i+1),lines:[q]})),
    {kicker:K,title:'결단찬양',lines:closing.split(/\s*,\s*/)},
    {kicker:K,title:'마침기도',lines:[text(row?.prayer)||'인도자']},
    ...(text(row?.notice)?[{kicker:K,title:'모임 소식',lines:[text(row.notice)]}]:[])];
  return {steps,slides,script};
}
/* Church-only guide: official public worship packet + server-owned presentation cursor.
 * A viewer can navigate locally; only the authorized broadcast host can publish changes.
 */
(()=>{
  'use strict';
  // LIVE-GUIDE-MISSION-001 (2026-12-24 소유자 지시): 에코디선교회 토요모임도 같은 안내(순서지·PPT·나눔원고, 진행자 따라가기).
  const TENANT=document.body?.dataset.tenant||'';
  const MISSION=TENANT==='ekodimission'&&/^\/(?:ekodi)?mission\/live\/?$/.test(location.pathname);
  if(!MISSION&&(TENANT!=='ekodichurch'||location.pathname!=='/live/church/'))return;
  const KICKER=MISSION?'EKODI MISSION':'EKODI CHURCH';
  // 공개 승인 확인(익명·읽기 전용). 이 값들은 위 방송 모듈 안쪽 상수라 여기서 다시 둔다(없으면 ReferenceError 로 안내가 늘 '확인 불가'였다).
  const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co',PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const $=id=>document.getElementById(id), guide=$('churchLiveGuide');
  if(!guide||!$('churchHostGuide'))return;
  const params=new URLSearchParams(location.search);
  const PROGRAMS=[...(MISSION?['saturday']:['sunday']),'prayer','fellowship','event','mission','live'];
  let activity=PROGRAMS.includes(params.get('activity'))?params.get('activity'):PROGRAMS[0],programSlides=null,programCustom=false,loadSeq=0;
  const ISO=/^20\d{2}-\d{2}-\d{2}$/;
  const meeting={
    prayer:['모임 시작','말씀 읽기','기도 제목 나눔','함께 기도','마침'],
    fellowship:['환영과 소개','말씀 또는 주제','함께 나눔','서로를 위한 기도','마무리'],
    event:['모임 안내','순서 안내','주제 진행','질문과 나눔','마무리'],
    mission:['사역 안내','현장 이야기','함께 나눔','기도와 협력','마무리'],
    live:['환영합니다','함께 나눔','마무리']
  };

  // Guide UI localization is intentionally distinct from translated audio/captions.
  // Only fixed interface terms and recognized liturgy labels are localized;
  // Scripture, names, slide copy and other published source material remain untouched.
  const GUIDE_UI={
    ko:['예배·모임 진행 안내','안내 언어','안내 + 영상','영상 집중','안내 집중','순서지','안내 PPT','진행자 따라가기','이전','다음','공식 예배자료 열기','현재 안내','진행 안내만 번역합니다. 설교·PPT 원문과 통역 음성은 별도입니다.'],
    en:['Worship & meeting guide','Guide language','Guide + video','Video focus','Guide focus','Order of service','Presentation','Follow presenter','Previous','Next','Open official materials','Current item','Only guide labels are translated. Sermon, presentation text and interpreted audio are separate.'],
    zh:['礼拜与聚会指南','导览语言','指南 + 视频','专注视频','专注指南','礼拜程序','演示文稿','跟随主持人','上一项','下一项','查看官方资料','当前项目','仅翻译导览标签。讲道、PPT 正文及传译音频均为独立内容。'],
    ja:['礼拝・集会ガイド','案内言語','案内 + 映像','映像に集中','案内に集中','礼拝順序','発表資料','司会者に追従','前へ','次へ','公式資料を見る','現在の項目','翻訳は案内表示のみです。説教・PPT本文・通訳音声は別です。'],
    vi:['Hướng dẫn thờ phượng & nhóm họp','Ngôn ngữ hướng dẫn','Hướng dẫn + video','Tập trung video','Tập trung hướng dẫn','Thứ tự thờ phượng','Bài trình chiếu','Theo người dẫn','Trước','Tiếp','Mở tài liệu chính thức','Mục hiện tại','Chỉ dịch nhãn hướng dẫn. Bài giảng, nội dung slide và âm thanh phiên dịch là riêng biệt.'],
    mn:['Мөргөл ба цуглааны хөтөч','Хөтчийн хэл','Хөтөч + дүрс','Дүрсэнд төвлөрөх','Хөтөчид төвлөрөх','Мөргөлийн дараалал','Танилцуулга','Хөтлөгчийг дагах','Өмнөх','Дараах','Албан материалыг нээх','Одоогийн хэсэг','Зөвхөн хөтчийн шошгыг орчуулна. Номлол, слайд болон орчуулгын дуу тусдаа.']
  };
  const LITURGY={
    en:{'예배부름':'Call to Worship','공동체 고백':'Community Confession','경배찬양':'Praise','대표기도':'Opening Prayer','헌신찬양':'Song of Dedication','성경봉독':'Scripture Reading','말씀나눔':'Sharing the Word','나눔기도':'Prayer of Sharing','결단찬양':'Response Song','교회소식':'Church Notices','주기도문':"Lord's Prayer",'입례찬송':'Entrance Hymn','회개찬송':'Confession Hymn','말씀찬송':'Hymn before the Word','파송찬송':'Sending Hymn'},
    zh:{'예배부름':'宣召','공동체 고백':'共同体认信','경배찬양':'赞美','대표기도':'代表祷告','헌신찬양':'奉献赞美','성경봉독':'宣读圣经','말씀나눔':'分享神的话语','나눔기도':'分享祷告','결단찬양':'回应诗歌','교회소식':'教会消息','주기도문':'主祷文','입례찬송':'入堂诗','회개찬송':'认罪诗歌','말씀찬송':'讲道前诗歌','파송찬송':'差遣诗歌'},
    ja:{'예배부름':'招詞','공동체 고백':'共同体の告白','경배찬양':'賛美','대표기도':'代表祈祷','헌신찬양':'献身の賛美','성경봉독':'聖書朗読','말씀나눔':'みことばの分かち合い','나눔기도':'分かち合いの祈り','결단찬양':'応答賛美','교회소식':'教会のお知らせ','주기도문':'主の祈り','입례찬송':'入堂賛美','회개찬송':'悔い改めの賛美','말씀찬송':'みことばの賛美','파송찬송':'派遣の賛美'},
    vi:{'예배부름':'Kêu gọi thờ phượng','공동체 고백':'Tuyên xưng cộng đồng','경배찬양':'Ngợi khen','대표기도':'Cầu nguyện đại diện','헌신찬양':'Thánh ca dâng mình','성경봉독':'Đọc Kinh Thánh','말씀나눔':'Chia sẻ Lời Chúa','나눔기도':'Cầu nguyện chia sẻ','결단찬양':'Thánh ca đáp ứng','교회소식':'Thông báo hội thánh','주기도문':'Bài cầu nguyện Chúa dạy','입례찬송':'Thánh ca nhập lễ','회개찬송':'Thánh ca ăn năn','말씀찬송':'Thánh ca trước Lời Chúa','파송찬송':'Thánh ca sai đi'},
    mn:{'예배부름':'Мөргөлд урих','공동체 고백':'Нийтийн итгэлийн тунхаг','경배찬양':'Магтан дуу','대표기도':'Төлөөлөх залбирал','헌신찬양':'Өөрийгөө зориулах магтан дуу','성경봉독':'Библи унших','말씀나눔':'Үгийг хуваалцах','나눔기도':'Хамтын залбирал','결단찬양':'Хариу магтан дуу','교회소식':'Чуулганы мэдээ','주기도문':'Эзэний залбирал','입례찬송':'Орох магтан дуу','회개찬송':'Гэмшлийн магтан дуу','말씀찬송':'Үгийн өмнөх магтан дуу','파송찬송':'Илгээх магтан дуу'}
  };
  let guideLanguage='ko',guideLanguageManual=false;
  try{
    const saved=sessionStorage.getItem('ekodi:church:guide-language');
    if(saved&&Object.hasOwn(GUIDE_UI,saved)){guideLanguage=saved;guideLanguageManual=true}
  }catch{}
  function translatedOrder(source){
    const original=String(source||'');
    if(guideLanguage==='ko')return original;
    const base=original.replace(/^\*\s*/,'').split(/\s+[—–]\s+/)[0].trim();
    const translated=LITURGY[guideLanguage]?.[base];
    return translated?translated+' · '+original:original;
  }
  function guideLanguageTo(value,manual=false){
    if(!Object.hasOwn(GUIDE_UI,value))return;
    guideLanguage=value;if(manual)guideLanguageManual=true;
    const t=GUIDE_UI[value],ids=['churchGuideHeading','churchGuideLanguageLabel',null,null,null,'churchGuideOrderTab','churchGuideSlidesTab','churchGuideFollow','churchGuidePrev','churchGuideNext','churchGuideSource',null,'churchGuideLanguageNote'];
    ids.forEach((id,i)=>{if(id&&$(id))$(id).textContent=t[i]});
    // 선교회 토요모임: 제목·바로가기는 선교회 표기(다른 언어는 안내 표기 그대로, 바로가기만 선교회 홈).
    if(MISSION){if(value==='ko')$('churchGuideHeading').textContent='토요모임 진행 안내';$('churchGuideSource').textContent=value==='ko'?'에코디선교회 홈':'EKODI Mission'}
    document.querySelectorAll('button[data-church-view]').forEach((button,i)=>{if(t[i+2])button.textContent=t[i+2]});
    $('churchGuideLanguage').value=value;
    guide.lang=value;
    if(manual){try{sessionStorage.setItem('ekodi:church:guide-language',value)}catch{}}
    render();
  }
  let date='',scripture='',deck='',steps=[],slides=[],script=[],index=0,revision=0,room='',role='',busy=false,following=true,tab='order';
  const status=msg=>{$('churchGuideStatus').textContent=msg};
  const hostStatus=msg=>{$('churchHostGuideStatus').textContent=msg};
  const count=()=>slides.length||steps.length||1;
  function todayKst(){
    const values=Object.fromEntries(new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
    return values.year+'-'+values.month+'-'+values.day;
  }
  // The static weekly registry lists prepared drafts too. Its status is not an
  // authorization decision: the Church's existing public review gate uses
  // church_worship_materials.is_published, so the LIVE companion must agree.
  // This is a one-shot, anonymous, read-only check; fail closed on outages.
  async function publishedSundays(dates){
    const candidates=[...new Set(dates.filter(day=>ISO.test(day)))].slice(0,16);
    if(!candidates.length)return new Set();
    const query=new URLSearchParams({
      select:'service_date',service_type:'eq.sunday',is_published:'eq.true',
      service_date:'in.('+candidates.join(',')+')',limit:'16'
    });
    const requestUrl=SUPABASE_URL+'/rest/v1/church_worship_materials?'+query;
    const signal=typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(8000):undefined;
    const response=await fetch(requestUrl,{cache:'no-store',credentials:'omit',signal,
      headers:{apikey:PUBLISHABLE_KEY,authorization:'Bearer '+PUBLISHABLE_KEY,accept:'application/json'}});
    if(!response.ok)throw Error('publication_lookup_unavailable');
    const rows=await response.json();
    if(!Array.isArray(rows))throw Error('publication_lookup_invalid');
    return new Set(rows.filter(row=>row&&candidates.includes(row.service_date)).map(row=>row.service_date));
  }
  function tabTo(name){
    if(name==='slides'&&!slides.length)return;
    if(name==='script'&&!script.length)return;
    tab=name;
    $('churchGuideOrder').hidden=name!=='order';$('churchGuideSlides').hidden=name!=='slides';
    if($('churchGuideScript'))$('churchGuideScript').hidden=name!=='script';
    $('churchGuideOrderTab').setAttribute('aria-selected',String(name==='order'));
    $('churchGuideSlidesTab').setAttribute('aria-selected',String(name==='slides'));
    $('churchGuideScriptTab')?.setAttribute('aria-selected',String(name==='script'));
  }
  // 나눔원고 본문 요약 다음의 핵심 이미지(WORSHIP-KEY-IMAGES-001). 표시 규칙은 교회 worship/key-images.js 하나만 쓴다. 못 읽으면 글만 보인다.
  function placeKeyImages(box){
    if(!script.length||!date)return;
    const put=()=>void window.EkodiKeyImages?.place(box,'h4',{date,service:'saturday',passage:scripture}).catch(()=>{});
    if(window.EkodiKeyImages)return put();
    if(document.querySelector('script[data-key-images]'))return;
    const tag=document.createElement('script');tag.src='/ekodichurch/worship/key-images.js?v=20270101';tag.dataset.keyImages='v1';tag.onload=put;tag.onerror=()=>tag.remove();document.head.append(tag);
  }
  function renderScript(){
    const box=$('churchGuideScriptBody'),tabButton=$('churchGuideScriptTab');if(!box||!tabButton)return;
    tabButton.disabled=!script.length;box.replaceChildren();
    for(const section of script){
      const h=document.createElement('h4');h.textContent=section.title;box.append(h);
      if(/질문/.test(section.title)){const ol=document.createElement('ol');for(const text of section.paras){const li=document.createElement('li');li.textContent=text;ol.append(li)}box.append(ol)}
      else for(const text of section.paras){const p=document.createElement('p');p.textContent=text;box.append(p)}
    }
    placeKeyImages(box);
  }
  function viewTo(name){
    if(!['split','video','guide'].includes(name))return;
    $('viewerView').dataset.churchView=name;
    document.querySelectorAll('button[data-church-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.churchView===name)));
    try{sessionStorage.setItem('ekodi:church:live-view',name)}catch{}
  }
  function render(){
    index=Math.max(0,Math.min(count()-1,index));
    $('churchGuideFollow').setAttribute('aria-pressed',String(following));
    $('churchGuideCount').textContent=(index+1)+' / '+count();
    $('churchHostProgress').textContent=(index+1)+' / '+count();
    $('churchGuidePrev').disabled=index===0;$('churchGuideNext').disabled=index>=count()-1;
    $('churchHostPrev').disabled=busy||Boolean(room&&role!=='host')||index===0;
    $('churchHostNext').disabled=busy||Boolean(room&&role!=='host')||index>=count()-1;
    $('churchGuideSlidesTab').disabled=!slides.length;
    if(!slides.length&&tab==='slides')tabTo('order');
    const slide=slides[index]||null;
    const title=String(slide?.title||steps[index]?.[0]||'진행 안내');
    $('churchGuideCurrent').textContent=GUIDE_UI[guideLanguage][11]+' · '+title.replace(/\s+/g,' ');
    $('churchGuideSlideKicker').textContent=String(slide?.kicker||KICKER);
    $('churchGuideSlideTitle').textContent=title;
    const lines=$('churchGuideSlideLines');lines.replaceChildren();
    for(const row of (Array.isArray(slide?.lines)?slide.lines:[]).slice(0,14)){
      const p=document.createElement('p');p.textContent=String(row).slice(0,1000);lines.append(p);
    }
    const list=$('churchGuideOrderList');list.replaceChildren();
    // PPT 제목이 영어(Call to Worship)여도 머리글(예배부름)로 순서를 찾는다.
    const stepName=value=>String(value||'').replace(/[*\s]+/g,'').toLocaleLowerCase(),byTitle=steps.findIndex(row=>title.toLocaleLowerCase().includes(String(row[0]).toLocaleLowerCase()));
    const found=byTitle>=0?byTitle:steps.findIndex(row=>stepName(row[0])&&stepName(row[0])===stepName(slide?.kicker));
    const current=found>=0?found:(slides.length? -1:Math.min(index,steps.length-1));
    steps.forEach((row,i)=>{
      const li=document.createElement('li');if(i===current){li.className='active';li.setAttribute('aria-current','step')}
      const number=document.createElement('span');number.className='order-number';number.textContent=String(i+1).padStart(2,'0');
      const info=document.createElement('div'),strong=document.createElement('strong');strong.textContent=translatedOrder(row[0]);info.append(strong);
      if(row[1]){const small=document.createElement('small');small.textContent=String(row[1]);info.append(small)}
      li.append(number,info);list.append(li);
    });
    // 방송 화면 겹치기(PPT·순서지 소스)가 같은 장을 그리도록 현재 안내를 알린다.
    try{dispatchEvent(new CustomEvent('ekodi:live:guide',{detail:{kicker:String(slide?.kicker||KICKER),title,image:typeof slide?.image==='string'?slide.image:'',fullImage:Boolean(slide?.score||slide?.cover),lines:(Array.isArray(slide?.lines)?slide.lines:[]).map(String).slice(0,8),steps:steps.map(r=>[String(r[0]),String(r[1]||'')]),current}}))}catch{}
  }
  async function load(){
    const seq=++loadSeq;
    if(activity==='saturday')return loadMission(seq);
    if(activity!=='sunday'){
      slides=programSlides||[];script=[];date='';
      steps=programSlides?programSlides.map(slide=>[slide.title,'']):(meeting[activity]||meeting.fellowship).map(text=>[text,'']);
      // 내용을 고친 방송은 시청 화면의 기본 순서와 장 수가 달라 따로 구분한다.
      deck=(programCustom?'program-':'meeting-')+activity;
      $('churchGuideDate').textContent='모임 기본 순서';
      status('모임용 예시 순서입니다. 실제 내용은 진행자가 안내합니다. 발표자료는 방송 화면공유를 사용하세요.');
      hostStatus('');render();return;
    }
    try{
      const specified=params.get('date');
      if(specified!==null&&!ISO.test(specified))throw Error('invalid date');
      if(specified){
        // Explicitly opening an archive is not permission to show a prepared draft.
        const approved=await publishedSundays([specified]);
        if(!approved.has(specified))throw Error('worship_not_approved');
        date=specified;
      }else{
        const response=await fetch('/ekodichurch/worship/weekly.json',{cache:'no-store',credentials:'omit'});
        if(!response.ok)throw Error('weekly list unavailable');
        const list=await response.json();
        if(list?.schema!=='ekodi.church.worship.index.v1'||!Array.isArray(list.services))throw Error('invalid weekly list');
        const days=[...new Set(list.services.filter(item=>ISO.test(item?.date)&&item.page==='/ekodichurch/worship/'+item.date+'/').map(item=>item.date))].sort();
        if(!days.length)throw Error('no worship packet');
        const anchor=Date.parse(todayKst()+'T00:00:00Z');
        const daysAway=item=>Math.round((Date.parse(item+'T00:00:00Z')-anchor)/86400000);
        // Only the current week's services need a public approval lookup.
        const candidates=days.filter(item=>daysAway(item)>=-3&&daysAway(item)<=6);
        const approved=await publishedSundays(candidates);
        days.splice(0,days.length,...candidates.filter(item=>approved.has(item)));
        const upcoming=days.find(item=>daysAway(item)>=0&&daysAway(item)<=6);
        const recent=days.slice().reverse().find(item=>daysAway(item)<0&&daysAway(item)>=-3);
        date=upcoming||recent||'';
        if(!date)throw Error('no_current_published_worship');
      }
      const response=await fetch('/ekodichurch/worship/'+date+'/materials.json',{cache:'no-store',credentials:'omit'});
      if(!response.ok)throw Error('packet unavailable');
      const packet=await response.json();
      if(packet?.schema!=='ekodi.worship.materials.v1'||packet.site!=='ekodichurch'||packet.date!==date||!Array.isArray(packet.slides)||packet.slides.length<1||packet.slides.length>120)throw Error('invalid packet');
      if(seq!==loadSeq)return;
      slides=packet.slides.map(slide=>typeof slide?.image==='string'?{...slide,image:slide.image.replace(/^\.\//,'/ekodichurch/worship/'+date+'/')}:slide);steps=Array.isArray(packet.order)?packet.order.filter(x=>Array.isArray(x)&&x.length>=2).map(x=>[String(x[0]),String(x[1])]):[];
      deck='worship-'+date;$('churchGuideDate').textContent=date+' · 주일예배';
      $('churchGuideSource').href='/ekodichurch/worship/'+date+'/';
      status('공식 순서지·PPT '+slides.length+'장 연결됨 · 원본 언어로 표시');
      hostStatus('');render();
      if(role==='viewer')void readCursor();
    }catch(error){
      if(seq!==loadSeq)return;
      steps=[['예배자료 확인','최종 검토 후 공개된 주보·PPT만 표시합니다.']];slides=[];deck='';
      $('churchGuideDate').textContent='공개 자료 확인 필요';
      const unavailable=error?.message==='publication_lookup_unavailable'||error?.message==='publication_lookup_invalid';
      status(unavailable?'공개 승인 확인 서버에 연결할 수 없습니다. 자료는 보호되며 방송 영상은 계속 시청할 수 있습니다.':'이번 주 공개 승인된 순서지·PPT가 없습니다. 지난 주보나 미승인 자료는 표시하지 않으며, 영상은 시청할 수 있습니다.');
      hostStatus('예배자료는 교회 마이페이지에서 최종 검토·공개 승인한 뒤 시청자에게 표시됩니다.');render();
    }
  }
  // 선교회 토요모임: 공개 승인(is_published)된 saturday 행 하나로 순서지·PPT·나눔원고를 만든다(원본은 모임준비실).
  async function loadMission(seq){
    try{
      const specified=params.get('date');
      if(specified!==null&&!ISO.test(specified))throw Error('invalid date');
      const shift=n=>new Date(Date.parse(todayKst()+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
      const query=new URLSearchParams({select:'service_date,service_time,scripture,title,preacher,songs,prayer,notice,sermon',service_type:'eq.saturday',is_published:'eq.true',order:'service_date.asc',limit:'8'});
      if(specified)query.set('service_date','eq.'+specified);else{query.append('service_date','gte.'+shift(-3));query.append('service_date','lte.'+shift(6))}
      const signal=typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(8000):undefined;
      const response=await fetch(SUPABASE_URL+'/rest/v1/church_worship_materials?'+query,{cache:'no-store',credentials:'omit',signal,headers:{apikey:PUBLISHABLE_KEY,authorization:'Bearer '+PUBLISHABLE_KEY,accept:'application/json'}});
      if(!response.ok)throw Error('publication_lookup_unavailable');
      const rows=await response.json();if(!Array.isArray(rows))throw Error('publication_lookup_invalid');
      const today=todayKst(),pick=rows.find(r=>r?.service_date>=today)||rows.filter(r=>r?.service_date<today).pop();
      if(!pick)throw Error('no_current_published_saturday');
      const packet=missionGuidePacket(pick);
      date=pick.service_date;scripture=String(pick.scripture||'');steps=packet.steps;slides=packet.slides;script=packet.script;deck='saturday-'+date;
      $('churchGuideDate').textContent=date+' · 에코디선교회 토요모임';
      status('공개된 토요모임 순서지·PPT '+slides.length+'장'+(script.length?'·나눔원고':'')+' 연결됨');
      hostStatus('');
      renderScript();render();
      if(role==='viewer')void readCursor();
    }catch(error){
      if(seq!==loadSeq)return;
      steps=[['토요모임 순서지 확인','모임준비실에서 최종 검토·공개한 순서지만 표시합니다.']];slides=[];script=[];deck='';
      $('churchGuideDate').textContent='공개 자료 확인 필요';
      console.warn('[EKODI Live mission guide]',error?.message||error);
      const unavailable=error?.message!=='no_current_published_saturday';
      status(unavailable?'공개 승인 확인 서버에 연결할 수 없습니다. 방송 영상은 계속 시청할 수 있습니다.':'이번 주 공개된 토요모임 순서지가 없습니다. 방송 영상은 계속 시청할 수 있습니다.');
      hostStatus('토요모임 순서지는 선교회 모임준비실에서 「검토 완료 · 공개」를 누르면 여기와 시청 화면에 연결됩니다.');renderScript();render();
    }
  }
  // MISSION-PRESENTER-001: 진행화면(아래)이 같은 순서지·원고·위치를 쓴다. 값을 읽고 장을 옮기는 일만 한다.
  if(MISSION)window.EkodiLiveDeck=Object.freeze({read:()=>({slides,steps,script,index,date,activity,kicker:KICKER,busy:busy||Boolean(room&&role!=='host')}),go:n=>move(n-index,true)});
  const endpoint=()=>'/api/realtime/rooms/'+encodeURIComponent(room)+'/presentation';
  async function move(delta,asHost){
    if(busy)return;const next=Math.max(0,Math.min(count()-1,index+delta));if(index===next)return;
    // 방송 전에는 이 화면에서만 미리 넘겨 본다. 방송을 시작하면 첫 화면부터 다시 시작한다.
    if(asHost&&!room){index=next;render();return}
    if(!asHost){index=next;following=false;render();status('내가 직접 넘기는 중 · 진행자 따라가기로 다시 전환할 수 있습니다.');return}
    if(role!=='host'||!room||!deck)return;
    const previous=index;busy=true;index=next;render();
    try{
      const bearer=sessionStorage.getItem('ekodi-auth-token')||'';if(!bearer)throw Error('인증 필요');
      const res=await fetch(endpoint(),{method:'PUT',cache:'no-store',headers:{authorization:'Bearer '+bearer,'content-type':'application/json'},body:JSON.stringify({deckId:deck,index:next})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok||data?.presentation?.index!==next)throw Error(data.error||'서버 동기화 거부');
      revision=Number(data.presentation.revision)||revision;
      hostStatus('현재 진행 공유 완료 · '+(next+1)+' / '+count());
    }catch(error){index=previous;hostStatus('공유 실패 · '+error.message+' · 이전 순서 유지')}
    finally{busy=false;render()}
  }
  async function readCursor(){
    if(!following||role!=='viewer'||!room||!deck||document.visibilityState==='hidden')return;
    try{
      const headers=new Headers(),bearer=sessionStorage.getItem('ekodi-auth-token');
      if(bearer)headers.set('authorization','Bearer '+bearer);
      const res=await fetch(endpoint(),{cache:'no-store',credentials:'omit',headers});
      if(res.status===429||res.status===1027){following=false;status('서버 요청 제한으로 자동 동기화가 중지되었습니다. 자료를 직접 넘길 수 있습니다.');return}
      if(!res.ok)throw Error('cursor unavailable');
      const data=await res.json(),cursor=data?.presentation;
      if(!cursor||cursor.deckId!==deck||!Number.isInteger(cursor.index)||cursor.index<0||cursor.index>=count())return;
      const next=Number(cursor.revision)||0;
      if(next>=revision){revision=next;index=cursor.index;render();status('진행자 따라가는 중 · '+(index+1)+' / '+count())}
    }catch{status('진행자 동기화 확인 중 · 자료 직접 보기는 가능합니다.')}
  }
  window.addEventListener('ekodi:live:room',event=>{
    const info=event.detail||{};
    if(info.tenant!==TENANT||!/^room_[a-zA-Z0-9_-]+$/.test(String(info.roomId||'')))return;
    if(room!==info.roomId){revision=0;index=0}
    room=info.roomId;role=info.role==='host'?'host':'viewer';render();
    if(role==='host')hostStatus('');
    else void readCursor();
  });
  window.addEventListener('ekodi:live:program',event=>{
    const d=event.detail||{};if(!PROGRAMS.includes(d.activity))return;
    const same=d.activity===activity;if(same&&!d.slides&&(slides.length||steps.length))return;
    activity=d.activity;programSlides=d.slides||null;programCustom=Boolean(d.custom);if(!same)index=0;void load();
  });
  window.addEventListener('ekodi:live:room-ended',event=>{
    if(event.detail?.tenant!==TENANT)return;role='';room='';revision=0;index=0;render();
    hostStatus('방송 종료 · 다음 방송에서는 새 진행상황으로 시작합니다.');
  });
  $('churchGuidePrev').addEventListener('click',()=>void move(-1,false));
  $('churchGuideNext').addEventListener('click',()=>void move(1,false));
  $('churchHostPrev').addEventListener('click',()=>void move(-1,true));
  $('churchHostNext').addEventListener('click',()=>void move(1,true));
  $('churchGuideFollow').addEventListener('click',()=>{following=true;void readCursor();status('진행자 진행상황을 확인하고 있습니다.')});
  $('churchGuideLanguage').addEventListener('change',event=>guideLanguageTo(event.target.value,true));
  $('viewerListenLanguage')?.addEventListener('change',event=>{
    if(!guideLanguageManual)guideLanguageTo(event.target.value==='original'?'ko':event.target.value);
  });

  document.querySelectorAll('button[data-church-view]').forEach(button=>button.addEventListener('click',()=>viewTo(button.dataset.churchView)));
  document.querySelectorAll('[data-church-material]').forEach(button=>button.addEventListener('click',()=>tabTo(button.dataset.churchMaterial)));
  try{viewTo(sessionStorage.getItem('ekodi:church:live-view')||'split')}catch{viewTo('split')}
  tabTo('order');guideLanguageTo(guideLanguage);void load();
  const poll=setInterval(()=>{if(role==='viewer')void readCursor()},15000);
  addEventListener('pagehide',()=>clearInterval(poll),{once:true});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&role==='viewer')void readCursor()});
document.getElementById('liveShareCopy')?.addEventListener('click',async event=>{const url=liveViewerUrl();const btn=event.currentTarget;try{await navigator.clipboard.writeText(url);btn.textContent='복사됨 ✓'}catch{const input=document.getElementById('liveShareUrl');input.select();btn.textContent='길게 눌러 복사'}setTimeout(()=>{btn.textContent='링크 복사'},2000)});
document.getElementById('liveShareSend')?.addEventListener('click',()=>{const title=document.title||'실시간 예배';navigator.share?.({title,text:title+' 실시간 방송',url:liveViewerUrl()}).catch(()=>{})});
})();


// EKODI-LIVE-WECHAT-001: WeChat's in-app browser can block autoplay or WebRTC playback on
// some devices. Viewers opening the link inside WeChat get a bilingual (ko/zh) hint to
// open the same page in the system browser, plus a one-tap link copy.
(function wechatViewerHint(){
  try{
    if(!/MicroMessenger/i.test(navigator.userAgent||''))return;
    const box=document.getElementById('wechatViewerNote');if(!box)return;
    box.hidden=false;document.body.classList.add('in-wechat');
    const copy=document.getElementById('wechatCopyLink');
    copy?.addEventListener('click',async()=>{const url=location.href;try{await navigator.clipboard.writeText(url);copy.textContent='복사됨 · 已复制'}catch{window.prompt('링크 · 链接',url)}});
  }catch{}
})();

/* LIVE-PROGRAM-BIZ-001 (2026-12-31 소유자 지시): 에코디비즈 방송 「진행」 탭.
 * 고른 방송의 안내 화면을 목록으로 보여 주고, 누르거나 이전·다음으로 왼쪽 화면을 넘긴다. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id),list=$('programPages');if(!list)return;
  let slides=[],index=0,activity='';
  function render(){
    index=Math.max(0,Math.min(slides.length-1,index));const slide=slides[index]||{title:'',lines:[]};
    $('programCount').textContent=slides.length?`${index+1} / ${slides.length}`:'내용 없음';
    $('programPrev').disabled=index<=0;$('programNext').disabled=index>=slides.length-1;
    list.replaceChildren(...slides.map((row,i)=>{
      const li=document.createElement('li'),b=document.createElement('button'),t=document.createElement('strong');b.type='button';t.textContent=row.title;b.append(t);
      if(row.lines[0]){const small=document.createElement('small');small.textContent=row.lines.join(' · ');b.append(small)}
      if(i===index){b.className='active';b.setAttribute('aria-current','step')}
      b.addEventListener('click',()=>{index=i;render()});li.append(b);return li;
    }));
    dispatchEvent(new CustomEvent('ekodi:live:guide',{detail:{kicker:slide.kicker||'',title:slide.title,image:'',fullImage:false,lines:slide.lines.slice(0,14),steps:slides.map(row=>[row.title,'']),current:slides.length?index:-1}}));
  }
  addEventListener('ekodi:live:program',event=>{const d=event.detail||{};if(d.activity!==activity){activity=d.activity;index=0}slides=Array.isArray(d.slides)?d.slides:[];render()});
  addEventListener('ekodi:live:room-ended',()=>{index=0;render()});
  $('programPrev').addEventListener('click',()=>{index-=1;render()});
  $('programNext').addEventListener('click',()=>{index+=1;render()});
})();

/* LIVE-PROGRAM-001 (2026-12-31 소유자 지시): 주일예배만이 아니라 예정된 기도회·모임과 수시 라이브도 고른다.
 * 교회·선교회 일정에서 지금 또는 바로 다음 방송을 자동으로 고르고, 제목·날짜·왼쪽 화면을 그 방송에 맞춘다.
 * 왼쪽 화면 문구는 「내용」 탭에서 고치며 사이트별로 저장된다(진행자 권한은 서버가 확인). */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id),picker=$('programSelect');if(!picker||!$('programPicker'))return;
  const TENANT=document.body.dataset.tenant||'',MISSION=TENANT==='ekodimission',BIZ=TENANT==='ekodi-biz',ORG=BIZ?'에코디비즈':MISSION?'에코디선교회':'에코디교회',MAIN=BIZ?'':MISSION?'saturday':'sunday';
  const params=new URLSearchParams(location.search),API='/api/realtime/cloud-relay/programs';
  const NAMES={sunday:'주일예배',saturday:'토요모임',prayer:'기도회',fellowship:'모임·나눔',event:'행사',mission:'선교 현장',live:'실시간 라이브',showcase:'사업 소개',homepage:'홈페이지 구독 안내','ai-agency':'AI 구매·결제 위탁 안내',seminar:'교육·설명회',consult:'상담·질의응답'};
  // 에코디비즈는 예배 일정이 없으므로 사업 방송만 고른다. 요금·기한처럼 바뀌는 값은 기본 문구에 적지 않고 공식 안내 주소를 보여 준다.
  const BIZ_TYPES=['showcase','homepage','ai-agency','seminar','consult','event','live'],LAST='ekodi-live-last-program:'+TENANT;
  const BIZ_SUB={showcase:'ekodi.kr/ekodibiz',homepage:'신청 ekodi.kr/homepage','ai-agency':'신청 ekodi.kr/ekodibiz',seminar:'ekodi.kr/ekodibiz',consult:'문의 ekodibiz@gmail.com',event:'ekodi.kr/ekodibiz',live:'ekodi.kr/ekodibiz'};
  const LAYOUT={sunday:'text',saturday:'text',prayer:'half',fellowship:'half',event:'half',mission:'video-full',live:'video-full',showcase:'text',homepage:'text','ai-agency':'text',seminar:'text',consult:'half'};
  const DEFAULT_TEXT={
    prayer:'모임 시작\n잠시 후 기도회를 시작합니다\n\n말씀 읽기\n함께 말씀을 읽습니다\n\n기도 제목 나눔\n기도 제목을 채팅으로 남겨 주세요\n\n함께 기도\n한마음으로 기도합니다\n\n마침\n함께해 주셔서 감사합니다',
    fellowship:'환영과 소개\n잠시 후 모임을 시작합니다\n\n말씀 또는 주제\n\n함께 나눔\n\n서로를 위한 기도\n\n마무리\n함께해 주셔서 감사합니다',
    event:'모임 안내\n잠시 후 시작합니다\n\n순서 안내\n\n주제 진행\n\n질문과 나눔\n질문을 채팅으로 남겨 주세요\n\n마무리\n함께해 주셔서 감사합니다',
    mission:'사역 안내\n\n현장 이야기\n\n함께 나눔\n\n기도와 협력\n\n마무리\n함께해 주셔서 감사합니다',
    live:'환영합니다\n잠시 후 방송을 시작합니다\n\n함께 나눔\n\n마무리\n함께해 주셔서 감사합니다'
  };
  if(BIZ)Object.assign(DEFAULT_TEXT,{
    showcase:'에코디비즈를 소개합니다\n가치를 발견하고, 실행 가능한 사업으로\n\n함께하는 일\n프로그램 개발 · AI와 디지털 운영\n쇼핑몰 · 마케팅 · 컨설팅\n태양광 · 무역 · 도서출판\n\n바로 이용하실 수 있습니다\n홈페이지 제작·구독\n에코디인쇄: 명함·현수막·전단지·포스터\n\n질문과 상담\n궁금한 점을 채팅으로 남겨 주세요\n\n문의 안내\nekodi.kr/ekodibiz\nekodibiz@gmail.com\n010-3501-8542',
    homepage:'홈페이지 구독 안내\n직접 만들지 않으셔도 됩니다\n자료만 주시면 만들고, 고치고, 지켜 드립니다\n\n누구에게 맞나요\n개인 · 매장과 기업 · 기관과 학교\n교회 · 단체와 조직 · 행사\n\n이렇게 진행합니다\n1. 유형과 요금 고르기\n2. 사진·글 전달\n3. 첫 결제 확인 후 공개\n4. 매달 정해진 횟수만큼 수정\n\n운영 중인 홈페이지\nBBQ 무안청계점\n에코디교회\n국립목포대 경영동문회\n\n질문과 상담\n궁금한 점을 채팅으로 남겨 주세요\n\n요금 확인과 신청\nekodi.kr/homepage\n010-3501-8542',
    'ai-agency':'AI 구매·결제 위탁 안내\n기관과 개인의 AI 서비스 계약과 결제를 맡아 드립니다\n\n이렇게 진행합니다\n1. 위탁신청\n2. 견적 검토\n3. 조건 동의 후 계약·결제\n4. 이용과 정산\n\n꼭 확인해 주세요\n신청은 견적 요청이며, 아직 계약이나 결제가 아닙니다\n위탁기간이 끝나도 공급사 구독 해지는 따로 확인합니다\n\n질문과 상담\n궁금한 점을 채팅으로 남겨 주세요\n\n신청 안내\nekodi.kr/ekodibiz\nekodibiz@gmail.com',
    seminar:'환영합니다\n잠시 후 시작합니다\n\n오늘의 주제\n\n핵심 내용\n\n함께 해보기\n\n질문과 답변\n질문을 채팅으로 남겨 주세요\n\n마무리\n함께해 주셔서 감사합니다',
    consult:'상담을 시작합니다\n궁금한 점을 채팅으로 남겨 주세요\n전화번호 같은 개인정보는 채팅에 적지 마세요\n\n질문과 답변\n\n개별 상담 안내\nekodibiz@gmail.com\n010-3501-8542',
    event:'행사 안내\n잠시 후 시작합니다\n\n순서 안내\n\n현장 소식\n\n질문과 나눔\n질문을 채팅으로 남겨 주세요\n\n마무리\n함께해 주셔서 감사합니다'
  });
  const CACHE='ekodi-live-schedule-v1',KEEP='ekodi-live-layout:'+TENANT;
  // 서버가 아직 모르는 배치(말씀 전부·영상 전부)는 이 기기에 기억한다. 서버가 그대로 저장해 주면 서버 값만 쓴다.
  let kept={};try{kept=JSON.parse(localStorage.getItem(KEEP)||'{}')||{}}catch{}
  const keepLayout=(activity,layout)=>{if(layout)kept[activity]=layout;else delete kept[activity];try{localStorage.setItem(KEEP,JSON.stringify(kept))}catch{}};
  let options=[],saved={},current=null,ready=false,locked=false,touched=false;
  const say=text=>{$('programStatus').textContent=text};
  const kst=at=>new Date(at).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
  function whenText(date,time){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return '';
    const day='일월화수목금토'[new Date(date+'T00:00:00Z').getUTCDay()],[,m,d]=date.split('-').map(Number);
    if(!/^\d{1,2}:\d{2}$/.test(time||''))return `${m}월 ${d}일(${day})`;
    const [h,min]=time.split(':').map(Number);return `${m}월 ${d}일(${day}) ${h<12?'오전':'오후'} ${h%12||12}시${min?` ${min}분`:''}`;
  }
  function shortWhen(start){const day=kst(start),[,m,d]=day.split('-').map(Number),time=new Date(start+9*3600000).toISOString().slice(11,16);return `${day===kst(Date.now())?'오늘':day===kst(Date.now()+86400000)?'내일':`${m}/${d}(${'일월화수목금토'[new Date(day+'T00:00:00Z').getUTCDay()]})`} ${time}`}
  const kindOf=item=>item.kind==='recurring-worship'?'sunday':item.kind==='recurring-meeting'?'saturday':item.kind==='recurring-prayer'?'prayer':/기도/.test(item.title)?'prayer':'event';
  // 한 줄을 비우면 다음 화면: 첫 줄은 제목, 나머지는 내용.
  const toSlides=text=>String(text||'').split(/\n\s*\n/).map(block=>block.split('\n').map(row=>row.trim()).filter(Boolean)).filter(rows=>rows.length).slice(0,60).map(rows=>({title:rows[0],lines:rows.slice(1,15)}));
  function scheduled(items,now=Date.now()){
    return items.filter(item=>item&&/^\d{1,2}:\d{2}$/.test(item.time||'')&&(item.source===TENANT||item.kind==='recurring-prayer')).map(item=>({item,start:Date.parse(`${item.date}T${item.time.padStart(5,'0')}:00+09:00`)}))
      .filter(row=>row.start>now-3*3600000&&row.start<now+7*86400000+3600000).sort((a,b)=>a.start-b.start).slice(0,12)
      .map(({item,start})=>{const activity=kindOf(item);return {key:`${item.date}|${item.time}|${item.title}`,activity,start,title:['sunday','saturday'].includes(activity)?`${ORG} ${NAMES[activity]}`:String(item.title).slice(0,80),when:whenText(item.date,item.time),sub:String(item.description||'').slice(0,80)}});
  }
  // 지금 진행 중(시작 1시간 전~2시간 뒤)인 방송을 먼저, 없으면 바로 다음 방송.
  const pickDefault=(rows,now=Date.now())=>rows.find(row=>row.start-3600000<=now&&now<=row.start+2*3600000)||rows.find(row=>row.start>now)||null;
  const manual=()=>BIZ?BIZ_TYPES.map(activity=>({key:'type|'+activity,activity,title:`${ORG} ${NAMES[activity]}`,when:whenText(kst(Date.now())),sub:BIZ_SUB[activity]})):['live','prayer','fellowship','event','mission',MAIN].map(activity=>({key:'type|'+activity,activity,title:activity==='live'?`${ORG} 실시간 라이브`:`${ORG} ${NAMES[activity]}`,when:activity===MAIN?'':whenText(kst(Date.now())),sub:''}));
  function paintOptions(){
    const group=(label,rows,text)=>{const g=document.createElement('optgroup');g.label=label;for(const row of rows){const o=document.createElement('option');o.value=row.key;o.textContent=text(row);g.append(o)}return g};
    const plan=options.filter(row=>row.start),free=options.filter(row=>!row.start);
    picker.replaceChildren(...(plan.length?[group('예정된 방송',plan,row=>`${shortWhen(row.start)} ${row.title}`)]:[]),group('바로 시작',free,row=>NAMES[row.activity]));
    if(current)picker.value=current.key;
  }
  function apply(){
    if(!current)return;const own=saved[current.activity]||{},main=current.activity===MAIN,text=own.text||DEFAULT_TEXT[current.activity]||'';
    const title=own.title&&!current.start?own.title:current.title,layout=kept[current.activity]||own.layout||LAYOUT[current.activity];
    $('programLayoutSelect').value=layout;document.querySelectorAll('.program-layout-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===layout)));$('programEditor').hidden=main;$('programPublished').hidden=!main;
    if(!main){if(document.activeElement!==$('programText'))$('programText').value=text;if(document.activeElement!==$('programTitle'))$('programTitle').value=title;$('programTitle').disabled=Boolean(current.start)}
    window.dispatchEvent(new CustomEvent('ekodi:live:program',{detail:{activity:current.activity,layout,custom:Boolean(own.text),slides:main?null:toSlides(text).map(slide=>({...slide,kicker:title})),meta:{org:title.includes(ORG)?'':ORG,title,when:current.when,sub:current.sub}}}));
  }
  async function call(method,payload){
    await window.EKODI_LIVE_AUTH?.();const token=sessionStorage.getItem('ekodi-auth-token')||'';
    const res=await fetch(method==='GET'?`${API}?tenant=${encodeURIComponent(TENANT)}`:API,{method,cache:'no-store',headers:{...(token?{authorization:'Bearer '+token}:{}),...(payload?{'content-type':'application/json'}:{})},body:payload?JSON.stringify({tenant:TENANT,...payload}):undefined});
    const data=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(new Error(data.error||'HTTP '+res.status),{status:res.status});return data;
  }
  async function loadSaved(tries=0){try{saved=(await call('GET')).programs||{};apply()}catch{if(tries<2)setTimeout(()=>void loadSaved(tries+1),4000)}}
  async function save(patch,done){
    const activity=current.activity,own=saved[activity]||{};
    try{const data=await call('POST',{activity,title:own.title||'',text:own.text||'',layout:own.layout||'',...patch});saved={...saved,[activity]:data.program};if(patch.layout&&data.program?.layout===patch.layout)keepLayout(activity,'');apply();say(done)}
    catch(error){say(error.status===401||error.status===403?'방송 관리자 로그인을 확인한 뒤 다시 저장해 주세요.':'저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.')}
  }
  function links(){
    $('programPublishedText').textContent=MISSION?'토요모임의 왼쪽 화면은 모임준비실에서 공개한 순서지가 그대로 나옵니다. 고칠 곳은 아래에서 엽니다.':'주일예배의 왼쪽 화면은 공개된 예배자료(PPT)와 주보 순서가 그대로 나옵니다. 고칠 곳은 아래에서 엽니다.';
    const rows=MISSION?[['모임준비실','/ekodimission/my/?tab=site&admin=saturday'],['찬양설정','/mission/praise']]:[['주보설정','/ekodichurch/my/?tab=prep'],['찬양설정','/church/praise']];
    $('programPublishedLinks').replaceChildren(...rows.map(([label,href])=>{const a=document.createElement('a');a.href=href;a.textContent=label;a.target='_blank';a.rel='noopener';return a}));
  }
  async function start(){
    if(ready)return;ready=true;options=manual();
    if(BIZ){
      let last='';try{last=localStorage.getItem(LAST)||''}catch{}
      const want=params.get('activity')||last,title=String(params.get('title')||'').slice(0,80);
      current=options.find(row=>row.activity===want)||options[0];if(title)current.title=title;paintOptions();apply();void loadSaved();return;
    }
    links();
    const asked=NAMES[params.get('activity')]?params.get('activity'):MAIN,title=String(params.get('title')||'').slice(0,80),fixed=Boolean(title||params.get('date')||params.get('studioTab')||NAMES[params.get('activity')]||asked!==MAIN);
    current=options.find(row=>row.activity===asked)||options.at(-1);if(title)current.title=title;paintOptions();apply();void loadSaved();
    // 일정 응답은 몇 초 걸린다: 지난번 일정을 먼저 보여 주고 새 일정으로 바꾼다. 그 사이 직접 고른 방송은 덮어쓰지 않는다.
    const use=items=>{
      const rows=scheduled(items),free=options.filter(row=>!row.start);options=[...rows,...free];
      const same=current?.start?rows.find(row=>row.key===current.key):null;if(same)current=same;else if(current?.start&&!locked)current=free.find(row=>row.activity===current.activity)||free[0];
      const next=locked||touched||title||params.get('date')?null:fixed?pickDefault(rows.filter(row=>row.activity===asked)):pickDefault(rows);if(next)current=next;
      paintOptions();if(!locked)apply();
    };
    try{const kept=JSON.parse(localStorage.getItem(CACHE)||'[]');if(Array.isArray(kept)&&kept.length)use(kept)}catch{}
    try{
      const res=await fetch('/ekodichurch/board/api/shared-schedules',{cache:'no-store',credentials:'omit'}),data=await res.json();if(!res.ok||!Array.isArray(data.items))throw new Error('schedule_unavailable');
      use(data.items);$('programPicker').dataset.schedule='ready';try{localStorage.setItem(CACHE,JSON.stringify(data.items.slice(0,40)))}catch{}
    }catch{say('일정을 불러오지 못했습니다. 방송 종류를 직접 고르세요.')}
  }
  picker.addEventListener('change',()=>{const next=options.find(row=>row.key===picker.value);if(!next||locked)return;touched=true;current=next;if(BIZ)try{localStorage.setItem(LAST,next.activity)}catch{}say('');apply()});
  document.querySelectorAll('.program-layout-tabs button').forEach(b=>b.addEventListener('click',()=>{const select=$('programLayoutSelect');if(!current||select.value===b.dataset.layout)return;select.value=b.dataset.layout;select.dispatchEvent(new Event('change'))}));
  $('programLayoutSelect').addEventListener('change',event=>{const layout=event.target.value;keepLayout(current.activity,layout);saved={...saved,[current.activity]:{...(saved[current.activity]||{}),layout}};apply();void save({layout},'화면 배치를 저장했습니다.')});
  $('programSave').addEventListener('click',()=>{const text=$('programText').value.trim();void save({text:text===DEFAULT_TEXT[current.activity]?'':text,...(current.start?{}:{title:$('programTitle').value.trim()})},'저장했습니다. 왼쪽 화면에 바로 반영됩니다.')});
  $('programReset').addEventListener('click',()=>{if(confirm(`${NAMES[current.activity]}의 왼쪽 화면을 기본 내용으로 되돌릴까요?`)){$('programText').blur();void save({text:'',title:''},'기본 내용으로 되돌렸습니다.')}});
  // 방송 중에는 방송 종류를 바꾸지 않는다(내용·배치는 바꿀 수 있다).
  addEventListener('ekodi:live:room',event=>{if(event.detail?.role==='host'){locked=true;picker.disabled=true}});
  addEventListener('ekodi:live:room-ended',()=>{locked=false;picker.disabled=false});
  if(params.get('mode')==='studio')void start();else $('hostButton')?.addEventListener('click',()=>void start());
})();
/* MISSION-PRESENTER-001 (2027-01-03 소유자 지시: 선교회 사이트관리를 에코디교회처럼)
 * ?mode=studio&console=1 — 교회 진행화면(ekodi-church worship/presenter.js)과 같은 배치: 위 방송 버튼 / 왼쪽 원고 / 오른쪽 방송 화면 / 아래 넘기기.
 * 방송 엔진·순서지·장비 설정은 위 준비실 것을 그대로 옮겨 쓴다(같은 기능을 새로 만들지 않는다). 「방송 시작」은 사람이 누른다. */
(()=>{
  'use strict';
  const params=new URLSearchParams(location.search),api=window.EkodiLiveDeck,view=document.getElementById('studioView');
  if(!api||!view||params.get('mode')!=='studio'||params.get('console')!=='1')return;
  const $=id=>document.getElementById(id),stage=$('programStage'),panel=view.querySelector('.compact-panel'),layouts=view.querySelector('.program-layout');
  if(!stage||!panel)return;
  const saturday=(params.get('activity')||'saturday')==='saturday',name=saturday?'토요모임':(params.get('title')||'행사').slice(0,60);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const button=(act,text,cls='')=>{const b=el('button',cls,text);b.type='button';b.dataset.act=act;return b};
  const link=(href,text)=>{const a=el('a','',text);a.href=href;a.target='_blank';a.rel='noopener';return a};
  document.documentElement.classList.add('mpz-on');
  const card=el('div','mpz-card'),root=el('div','mpz'),heading=el('strong','',name+' 진행화면');
  if(document.documentElement.dataset.siteStudioEmbed){
    const bar=el('div','mpz-cardbar'),full=new URL(location.href);full.searchParams.delete('embed');full.hash='';
    bar.append(heading,link(full.pathname+full.search,'새 창으로 열기'));card.append(bar);
  }
  const top=el('header','mpz-top'),title=el('h1','',name+' 진행'),when=el('span'),tools=el('div','mpz-tools'),links=el('nav','mpz-links');
  title.append(when);tools.setAttribute('role','group');tools.setAttribute('aria-label','방송과 화면');links.setAttribute('aria-label','바로가기');
  const liveButton=button('live','라이브방송 열기','mpz-strong'),scriptButton=button('script','나눔원고');scriptButton.hidden=true;scriptButton.setAttribute('aria-pressed','false');
  tools.append(liveButton,button('stage','스크린 열기'),button('vertical','9:16 열기'),button('share','링크 보내기'));
  links.append(scriptButton,...(saturday?[link('/mission/my/?tab=site&admin=saturday','순서지편집'),link('/mission/praise','찬양설정')]:[button('content','내용편집')]));
  top.append(title,tools,links);
  const talk=el('section','mpz-talk'),script=el('div','mpz-script'),sizes=el('div','mpz-bar'),upnext=button('next','','mpz-upnext'),upText=el('span');
  talk.setAttribute('aria-label','원고');script.setAttribute('aria-live','polite');script.tabIndex=0;
  const smaller=button('smaller','가 −'),bigger=button('bigger','가 +');smaller.setAttribute('aria-label','글자 작게');bigger.setAttribute('aria-label','글자 크게');
  sizes.append(smaller,bigger);upnext.append(upText);talk.append(script,sizes,upnext);
  const showBox=el('section','mpz-show'),preview=el('div','mpz-preview'),progress=el('div','mpz-prog'),progressBar=el('i'),bar=el('div','mpz-bar');
  showBox.setAttribute('aria-label','방송 화면');progress.setAttribute('aria-hidden','true');progress.append(progressBar);preview.append(stage);
  const black=button('blackout','화면 가리기'),printScript=button('print-script','원고 인쇄');black.setAttribute('aria-pressed','false');printScript.hidden=true;
  bar.append(black,button('fullscreen','전체화면'),printScript,button('print-order','순서지 인쇄'));
  showBox.append(preview,progress);if(layouts)showBox.append(layouts);showBox.append(bar);
  const live=el('section','mpz-live');live.hidden=true;live.id='mpzLive';live.setAttribute('aria-label','방송 설정');live.append(panel);liveButton.setAttribute('aria-controls','mpzLive');liveButton.setAttribute('aria-expanded','false');
  const foot=el('section','mpz-foot'),nav=el('div','mpz-bar mpz-nav'),prev=button('prev','이전'),next=button('next','다음'),count=el('span','mpz-count'),picker=el('select'),status=el('p','mpz-status');
  foot.setAttribute('aria-label','순서 넘기기');picker.setAttribute('aria-label','순서 고르기');status.setAttribute('role','status');nav.append(prev,count,next,picker);foot.append(nav,status);
  root.append(top,talk,showBox,live,foot);card.append(root);view.prepend(card);
  const say=text=>{status.textContent=text};
  const clean=value=>String(value||'').replace(/\s+/g,' ').trim();
  let size=22;try{size=Number(localStorage.getItem('ekodi-presenter-size'))||22}catch{}
  const resize=by=>{size=Math.min(44,Math.max(14,size+by));script.style.fontSize=size+'px';try{localStorage.setItem('ekodi-presenter-size',String(size))}catch{}};resize(0);
  let whole=false,dark=false,screen=null,pickerKey='';
  const pages=d=>d.slides.length?d.slides:d.steps.map(r=>({title:r[0],lines:[r[1]].filter(Boolean)}));
  const openLive=on=>{live.hidden=!on;liveButton.textContent=on?'방송설정 닫기':'라이브방송 열기';liveButton.setAttribute('aria-expanded',String(on))};
  function writeScript(box,sections){for(const s of sections){box.append(el('h3','',s.title));for(const t of s.paras)box.append(el('p','',t))}}
  function sync(){
    const d=api.read(),list=pages(d),page=list[d.index]||{},following=list[d.index+1];
    when.textContent=saturday&&d.date?Number(d.date.slice(5,7))+'.'+d.date.slice(8)+' 11:00':'';
    // 교회와 같이 날짜와 「다음 자료 준비 전」 표시는 위쪽 흰 줄에 둔다(한국 날짜 기준).
    if(saturday&&d.date)heading.textContent=d.date.slice(5).replace('-','/')+' 토요모임 진행화면'+(d.date<new Date(Date.now()+324e5).toISOString().slice(0,10)?' (다음 모임 자료 공개 전)':'');
    count.textContent=(d.index+1)+' / '+Math.max(1,list.length);prev.disabled=d.busy||d.index===0;next.disabled=upnext.disabled=d.busy||d.index>=list.length-1;picker.disabled=d.busy;
    upText.textContent=following?'다음 화면 · '+clean(following.title):'마지막 화면입니다.';progressBar.style.width=(d.index+1)/Math.max(1,list.length)*100+'%';
    const key=list.map(p=>clean(p.title)).join('\n');
    if(key!==pickerKey){pickerKey=key;picker.replaceChildren(...list.map((p,i)=>{const o=el('option','',(i+1)+'. '+clean(p.title));o.value=String(i);return o}))}
    picker.value=String(d.index);
    scriptButton.hidden=printScript.hidden=!d.script.length;if(!d.script.length)whole=false;scriptButton.setAttribute('aria-pressed',String(whole));
    script.replaceChildren();
    if(whole)writeScript(script,d.script);
    else{
      script.append(el('h3','',clean(page.title)||'순서지를 확인하고 있습니다.'));for(const t of page.lines||[])script.append(el('p','',String(t)));
      // 「하브루타 나눔」 첫 장에는 나눔원고를 함께 둔다(질문은 다음 장마다 하나씩 나온다).
      if(clean(page.title)==='하브루타 나눔')writeScript(script,d.script.filter(s=>!/질문/.test(s.title)));
    }
    drawScreen();
  }
  // 스크린(프로젝터)·9:16 창: 지금 장의 글만 크게 보인다. 이 화면에서 넘기면 함께 바뀐다.
  function drawScreen(){
    if(!screen||screen.closed)return;
    const d=api.read(),page=pages(d)[d.index]||{},doc=screen.document,body=doc.body;if(!body)return;
    body.replaceChildren();body.style.cssText='margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4vmin;box-sizing:border-box;padding:6vmin;text-align:center;word-break:keep-all;font-family:"Malgun Gothic","Apple SD Gothic Neo",sans-serif;background:'+(dark?'#000':'#fffaf0')+';color:#173730';
    if(dark)return;
    const add=(text,style)=>{const n=doc.createElement('div');n.textContent=text;n.style.cssText=style;body.append(n)};
    add(clean(page.kicker||d.kicker),'font-size:2.6vmin;font-weight:700;color:#8a6a1f');add(clean(page.title),'font-size:8vmin;font-weight:800;line-height:1.25');
    for(const t of page.lines||[])add(String(t),'font-size:5vmin;line-height:1.5;white-space:pre-wrap');
  }
  function openScreen(vertical){
    screen=window.open('','ekodi-mission-screen'+(vertical?'-9x16':''),vertical?'popup,width=450,height=800':'popup,width=1280,height=720');
    if(!screen)return say('새 창이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    screen.document.title=name+' 스크린';screen.onkeydown=event=>{if(/^f$/i.test(event.key))void screen.document.documentElement.requestFullscreen?.();else if(['ArrowRight',' ','PageDown'].includes(event.key))step(1);else if(['ArrowLeft','PageUp'].includes(event.key))step(-1)};
    drawScreen();say(vertical?'세로 9:16 화면을 열었습니다.':'스크린을 열었습니다. 프로젝터 화면으로 옮긴 뒤 F를 누르면 전체화면이 됩니다.');
  }
  function printOut(kind){
    const d=api.read(),w=window.open('','ekodi-mission-print','popup,width=820,height=1000');if(!w)return say('새 창이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    const doc=w.document,body=doc.body,add=(tag,text)=>{const n=doc.createElement(tag);n.textContent=text;body.append(n)};
    doc.title=(kind==='script'?'나눔원고':'순서지')+' '+d.date;body.replaceChildren();body.style.cssText='margin:24px;font:16px/1.7 "Malgun Gothic",sans-serif;color:#111;word-break:keep-all';
    add('h1','에코디선교회 '+name+(kind==='script'?' 나눔원고':' 순서지'));if(d.date)add('p',d.date);
    if(kind==='script')for(const s of d.script){add('h2',s.title);for(const t of s.paras)add('p',t)}else d.steps.forEach((r,i)=>add('p',(i+1)+'. '+r[0]+(r[1]?' — '+r[1]:'')));
    w.focus();w.print();
  }
  const step=delta=>void api.go(api.read().index+delta);
  const viewer=()=>$('liveShareUrl')?.value||$('shareLink')?.value||'https://ekodi.kr/mission/live/';
  root.addEventListener('click',async event=>{
    const act=event.target.closest('[data-act]')?.dataset.act;if(!act)return;
    if(act==='prev')step(-1);else if(act==='next')step(1);
    else if(act==='smaller')resize(-2);else if(act==='bigger')resize(2);
    else if(act==='live')openLive(live.hidden);
    else if(act==='content'){openLive(true);panel.querySelector('.studio-tab[data-tab="내용"]')?.click()}
    else if(act==='script'){whole=!whole;sync();script.scrollTop=0}
    else if(act==='stage')openScreen(false);else if(act==='vertical')openScreen(true);
    else if(act==='blackout'){dark=!dark;black.textContent=dark?'화면 보이기':'화면 가리기';black.setAttribute('aria-pressed',String(dark));dispatchEvent(new CustomEvent('ekodi:live:blackout',{detail:dark}));drawScreen();say(dark?'방송 화면과 스크린을 가렸습니다. 소리는 그대로 나갑니다.':'')}
    else if(act==='fullscreen')stage.requestFullscreen?.().catch(()=>say('이 브라우저에서는 전체화면을 열 수 없습니다.'));
    else if(act==='print-script')printOut('script');else if(act==='print-order')printOut('order');
    else if(act==='share'){const url=viewer();try{if(navigator.share){await navigator.share({title:'에코디선교회 '+name,url});return}}catch{return}try{await navigator.clipboard.writeText(url);say('시청 주소를 복사했습니다.')}catch{window.prompt('시청 주소',url)}}
  });
  picker.addEventListener('change',()=>void api.go(Number(picker.value)||0));
  addEventListener('ekodi:live:guide',sync);
  // 준비실의 안내(장비·권한·송출·자료)는 접어 둔 칸에 있어도 아래 한 줄에서 보인다.
  for(const id of ['statusLog','churchHostGuideStatus']){const node=$(id);if(node)new MutationObserver(()=>{const text=clean(node.textContent);if(text&&text!=='준비')say(text)}).observe(node,{childList:true,characterData:true,subtree:true})}
  // 로그인·권한 확인이 필요하면 그 버튼이 있는 칸을 펼친다.
  const login=$('hostAccessLogin');if(login){const reveal=()=>{if(!login.classList.contains('hidden'))openLive(true)};new MutationObserver(reveal).observe(login,{attributes:true,attributeFilter:['class']});reveal()}
  sync();
})();
