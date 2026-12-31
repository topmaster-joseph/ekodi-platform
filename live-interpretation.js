/* EKODI Live add-ons: multilingual interpretation captions + external simulcast.
   Shared by every tenant live page (tenant-live-page.js). Independent of
   tenant-live.js: it reads the same auth token and talks to /api/realtime. */
(()=>{
'use strict';
const API='/api/realtime';
const body=document.body;
const tenant=body?.dataset?.tenant||'';
if(!tenant)return;
const $=id=>document.getElementById(id);
const LANGS={ko:['한국어','ko-KR'],en:['English','en-US'],zh:['中文','zh-CN'],ja:['日本語','ja-JP'],vi:['Tiếng Việt','vi-VN'],mn:['Монгол','mn-MN'],uz:['Oʻzbek','uz-UZ'],ru:['Русский','ru-RU'],th:['ไทย','th-TH'],id:['Bahasa Indonesia','id-ID'],ne:['नेपाली','ne-NP'],tl:['Filipino','fil-PH'],es:['Español','es-ES'],fr:['Français','fr-FR'],my:['မြန်မာ','my-MM'],km:['ខ្មែរ','km-KH'],lo:['ລາວ','lo-LA'],ms:['Bahasa Melayu','ms-MY'],bn:['বাংলা','bn-BD'],hi:['हिन्दी','hi-IN'],ur:['اردو','ur-PK'],si:['සිංහල','si-LK'],kk:['Қазақ','kk-KZ'],ar:['العربية','ar-SA'],tr:['Türkçe','tr-TR'],de:['Deutsch','de-DE'],pt:['Português','pt-BR']};
const DEFAULT_TARGETS=['en','zh','ja','vi','mn'];
const el=(tag,attrs={},children=[])=>{const node=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='text')node.textContent=v;else if(k.startsWith('on'))node.addEventListener(k.slice(2),v);else node.setAttribute(k,v===true?'':String(v))}for(const child of [].concat(children))if(child!=null)node.append(child);return node};
function token(){try{return sessionStorage.getItem('ekodi-auth-token')||''}catch{return ''}}
async function api(path,{method='GET',payload}={}){
  // 방송실(tenant-live.js)이 마이페이지 로그인까지 확인·갱신한 토큰을 받아 쓴다(2026-12-25: 마이페이지 안 송출 설정 401 방지).
  let auth='';try{auth=(await window.EKODI_LIVE_AUTH?.())||''}catch{}
  auth=auth||token();
  const headers={accept:'application/json'};
  if(auth)headers.authorization=`Bearer ${auth}`;
  if(payload!==undefined)headers['content-type']='application/json';
  const response=await fetch(API+path,{method,headers,credentials:'same-origin',body:payload===undefined?undefined:JSON.stringify(payload)});
  const data=await response.json().catch(()=>({ok:false,error:'invalid_response'}));
  if(!response.ok||data.ok===false)throw Object.assign(new Error(data.error||`http_${response.status}`),{status:response.status,data});
  return data;
}
const q=`tenant=${encodeURIComponent(tenant)}`;
const ERR={destination_label_required:'채널 이름을 적어 주세요.',destination_label_duplicate:'같은 이름의 채널이 이미 있습니다.',cloud_relay_not_ready:'중계장치가 잠시 응답하지 않습니다. 에코디 방송은 정상입니다.',relay_no_enabled_destination:'켜 둔 외부 채널이 없습니다.',authentication_required:'로그인 세션이 만료됐습니다. 다시 로그인해 주세요.',tenant_host_permission_required:'이 사이트의 방송 관리자 권한이 필요합니다.',stream_not_configured:'동시송출 엔진(Cloudflare Stream)이 아직 켜지지 않았습니다.',invalid_stream_key:'스트림 키를 다시 확인해 주세요.',ingest_host_not_allowed_for_platform:'선택한 플랫폼의 송출 주소가 아닙니다.',ingest_url_must_be_rtmp:'송출 주소는 rtmp:// 또는 rtmps:// 로 시작해야 합니다.',ingest_url_must_be_rtmps:'이 채널은 rtmps:// 주소만 사용할 수 있습니다.',target_language_required:'통역할 언어를 하나 이상 고르세요.',caption_session_ended:'통역 자막이 종료되었습니다.',speech_recognition_unavailable:'서버 음성 인식을 쓸 수 없습니다. 직접 입력하세요.',caption_audio_invalid:'음성 조각이 너무 깁니다. 잠시 뒤 다시 시도하세요.',stream_input_not_created:'먼저 송출 주소를 만드세요.',simulcast_destination_limit:'동시송출 채널은 최대 10개입니다.',relay_device_not_bound:'먼저 송출 PC를 지정하세요.',relay_binding_super_admin_required:'송출 PC 지정은 에코디 플랫폼 소유자 계정만 할 수 있습니다.',relay_device_not_found:'송출 PC를 찾을 수 없습니다.'};
const say=error=>ERR[error?.message]||ERR[error?.data?.error]||'처리하지 못했습니다. 잠시 뒤 다시 시도하세요.';

/* ---------------- viewer captions ---------------- */
const viewer={after:0,session:'',lang:'original',voice:false,timer:0,lines:[],spoken:Infinity,overlays:new Set()};
function captionLang(){const select=$('viewerListenLanguage')||$('streamListenLanguage');return select?.value||'original'}
// Speech recognition invents these lines on silence (well-known Korean
// subtitle-credit hallucinations); they are never real speech in a service.
function isNoiseCaption(text){
  const t=String(text||'').replace(/\s+/g,' ').trim();
  if(!t)return true;
  return /한글\s*자막\s*(by|제공)|자막\s*제공|시청해\s*주셔서\s*감사|구독(과|,)?\s*좋아요|MBC\s*뉴스|^(고맙습니다|감사합니다)[.!]?$/i.test(t);
}
// Captions belong to a running broadcast: an interpretation session left open
// after a broadcast ended must not paint lines over the "현재 방송 없음" screen.
function stagePlaying(overlay){
  const video=overlay.parentElement?.querySelector('video');
  return !!video&&!video.paused&&!video.ended&&video.readyState>=2;
}
function renderCaptions(){
  for(const overlay of viewer.overlays){
    overlay.replaceChildren(...viewer.lines.slice(-2).map(line=>el('p',{text:line,dir:'auto'})));
    overlay.hidden=!viewer.lines.length||!stagePlaying(overlay);
  }
}
function speak(text,lang){
  if(!viewer.voice||!('speechSynthesis' in window)||lang==='original')return;
  const utter=new SpeechSynthesisUtterance(text);utter.lang=(LANGS[lang]||[])[1]||lang;utter.rate=1.05;
  speechSynthesis.speak(utter);
}
async function pollCaptions(){
  clearTimeout(viewer.timer);
  if(document.hidden||!viewer.overlays.size){viewer.timer=setTimeout(pollCaptions,4000);return}
  const lang=captionLang();
  if(lang!==viewer.lang){viewer.lang=lang;viewer.after=0;viewer.lines=[];viewer.spoken=Infinity;renderCaptions()}
  let delay=1500;
  try{
    const data=await api(`/captions?${q}&lang=${encodeURIComponent(lang)}&after=${viewer.after}`);
    if(!data.session){viewer.session='';viewer.lines=[];delay=6000}
    else{
      if(data.session.id!==viewer.session){viewer.session=data.session.id;viewer.after=0;viewer.lines=[];viewer.spoken=Infinity}
      const firstLoad=viewer.spoken===Infinity;
      for(const seg of data.segments||[]){
        if(isNoiseCaption(seg.text))continue;
        viewer.lines.push(seg.text);
        if(!firstLoad)speak(seg.text,data.lang);
      }
      viewer.lines=viewer.lines.slice(-6);
      viewer.after=data.next||viewer.after;viewer.spoken=viewer.after;
      for(const node of document.querySelectorAll('[data-caption-state]'))node.textContent=`자막 ${LANGS[data.lang]?.[0]||data.lang}`;
    }
    renderCaptions();
  }catch{delay=8000}
  viewer.timer=setTimeout(pollCaptions,delay);
}
function attachCaptionOverlay(stage){
  if(!stage||stage.querySelector('.live-caption-overlay'))return;
  const overlay=el('div',{class:'live-caption-overlay','aria-live':'polite',hidden:true});
  stage.append(overlay);viewer.overlays.add(overlay);
}
function voiceToggle(){
  const wrap=el('label',{class:'live-caption-voice'},[el('input',{type:'checkbox',onchange:e=>{viewer.voice=e.target.checked;if(!viewer.voice&&'speechSynthesis' in window)speechSynthesis.cancel()}}),el('span',{text:'통역 음성으로 듣기'}),el('small',{'data-caption-state':'',text:'자막 대기'})]);
  if(!('speechSynthesis' in window))wrap.querySelector('input').disabled=true;
  return wrap;
}
function setupViewer(){
  attachCaptionOverlay(document.querySelector('#viewerView .viewer-stage'));
  const select=$('viewerListenLanguage');
  if(select){
    for(const [code,[label]] of Object.entries(LANGS))if(!select.querySelector(`option[value="${code}"]`))select.append(el('option',{value:code,text:label}));
    select.closest('section')?.append(voiceToggle());
    select.addEventListener('change',()=>{viewer.after=0;pollCaptions()});
  }
}

/* ---------------- external stream (RTMPS encoder) viewer ---------------- */
async function setupStreamViewer(){
  const entry=$('entryView');if(!entry)return;
  try{
    const [sfu,stream]=await Promise.all([api(`/live?${q}`).catch(()=>({live:false})),api(`/simulcast/public?${q}`)]);
    if(sfu.live||!stream.live||!stream.player)return;
    const options=[el('option',{value:'original',text:'원음 자막'}),...Object.entries(LANGS).map(([code,[label]])=>el('option',{value:code,text:label}))];
    const select=el('select',{id:'streamListenLanguage','aria-label':'자막 언어'},options);
    select.addEventListener('change',()=>{viewer.after=0;pollCaptions()});
    const stage=el('div',{class:'stage live-stream-stage'},[el('iframe',{src:stream.player,title:'실시간 방송',allow:'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen',allowfullscreen:true,loading:'lazy'})]);
    const section=el('section',{class:'live-stream-viewer',id:'streamViewer'},[stage,el('div',{class:'interpretation-box language-control'},[el('div',{class:'source-head'},[el('strong',{text:'자막·통역 언어'})]),select,voiceToggle()])]);
    entry.after(section);
    attachCaptionOverlay(stage);
    const state=$('liveState');if(state)state.textContent='방송 중';
  }catch{}
}

/* ---------------- studio: interpretation console ---------------- */
function setupConsole(){
  const host=document.querySelector('[data-live-interpretation-console]');if(!host)return;
  const st={session:null,recog:null,listening:false,queue:Promise.resolve()};
  const sourceSelect=el('select',{'aria-label':'원어'},Object.entries(LANGS).map(([code,[label]])=>el('option',{value:code,text:label,selected:code==='ko'})));
  const targetSummary=el('summary',{class:'live-lang-summary','aria-label':'변환어 선택'});
  const targetList=el('div',{class:'live-lang-picks live-lang-menu',role:'group','aria-label':'변환어'},Object.entries(LANGS).map(([code,[label]])=>el('label',{},[el('input',{type:'checkbox',value:code,checked:DEFAULT_TARGETS.includes(code)}),el('span',{text:label})])));
  const targets=el('details',{class:'live-lang-dropdown'},[targetSummary,targetList]);
  const syncTargets=()=>{const picked=[...targetList.querySelectorAll('input')].filter(x=>x.checked&&!x.disabled);const names=picked.map(x=>LANGS[x.value][0]);targetSummary.textContent=names.length?(names.length>2?`${names.slice(0,2).join(', ')} 외 ${names.length-2}개`:names.join(', ')):'변환어를 선택하세요'};
  const syncSourceLock=()=>{for(const box of targetList.querySelectorAll('input')){const same=box.value===sourceSelect.value;box.closest('label').classList.toggle('is-source',same);if(same)box.checked=false}syncTargets()};
  targetList.addEventListener('change',syncTargets);targetSummary.addEventListener('click',e=>{if(targets.classList.contains('is-locked'))e.preventDefault()});sourceSelect.addEventListener('change',syncSourceLock);
  document.addEventListener('click',e=>{if(targets.open&&!targets.contains(e.target))targets.open=false});
  const state=el('span',{class:'live-addon-state',text:'대기'});
  const preview=el('p',{class:'live-caption-preview',text:'통역 자막을 시작하면 여기 원문과 번역이 보입니다.'});
  const startBtn=el('button',{type:'button',class:'primary',text:'통역 자막 시작'});
  const micBtn=el('button',{type:'button',text:'음성 자동 인식',disabled:true,'aria-pressed':'false'});
  const input=el('input',{maxlength:'400',autocomplete:'off',placeholder:'직접 입력 후 Enter',disabled:true});
  const form=el('form',{class:'chat-form'},[input,el('button',{type:'submit',text:'보내기',disabled:true})]);
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  syncSourceLock();
  const note=el('small',{class:'live-addon-note',text:'방송 마이크 소리를 짧게 끊어 서버에서 인식합니다(휴대폰 방송 중에도 동작). 통역자가 직접 입력해도 됩니다.'});
  host.replaceChildren(el('div',{class:'source-head'},[el('strong',{text:'통역 상태'}),state]),el('div',{class:'live-lang-row'},[el('label',{class:'live-inline'},[el('span',{text:'원어'}),sourceSelect]),el('div',{class:'live-inline'},[el('span',{text:'변환어'}),targets])]),el('div',{class:'live-console-actions'},[startBtn,micBtn]),form,preview,note);
  const setRunning=on=>{startBtn.textContent=on?'통역 자막 종료':'통역 자막 시작';micBtn.disabled=!on;input.disabled=!on;form.querySelector('button').disabled=!on;sourceSelect.disabled=on;targets.classList.toggle('is-locked',on);if(on)targets.open=false;for(const box of targetList.querySelectorAll('input'))box.disabled=on};
  const send=text=>{const clean=String(text||'').trim();if(!clean||!st.session||isNoiseCaption(clean))return;st.queue=st.queue.then(async()=>{try{const data=await api(`/captions/sessions/${encodeURIComponent(st.session.id)}/segments`,{method:'POST',payload:{text:clean}});const t=data.translations.map(x=>`${x.lang.toUpperCase()}${x.status==='failed'?'(원문)':''}: ${x.text}`).join('\n');preview.textContent=`${data.source.text}\n${t}`;state.textContent=`송출 중 · #${data.seq} · ${data.latencyMs}ms`}catch(error){state.textContent=say(error);if(error.message==='caption_session_ended'){st.session=null;stopMic();setRunning(false)}}})};
  const showResult=(data,clean)=>{if(!data||data.empty)return;const t=(data.translations||[]).map(x=>`${x.lang.toUpperCase()}${x.status==='failed'?'(원문)':''}: ${x.text}`).join('\n');preview.textContent=`${data.source?.text||clean||''}\n${t}`;state.textContent=`송출 중 · #${data.seq} · ${data.latencyMs}ms`};
  const sendAudio=b64=>{if(!st.session)return;st.queue=st.queue.then(async()=>{try{showResult(await api(`/captions/sessions/${encodeURIComponent(st.session.id)}/audio`,{method:'POST',payload:{audio:b64}}))}catch(error){state.textContent=error.message==='speech_recognition_failed'?'음성 인식이 잠시 지연됩니다 · 계속 듣는 중':say(error);if(error.message==='caption_session_ended'){st.session=null;stopMic();setRunning(false)}}})};
  // Server speech recognition: capture the same microphone as the broadcast
  // (a phone cannot run its own speech recognizer while the broadcast holds
  // the mic), cut it at pauses into 16 kHz mono WAV chunks and send them.
  const wav=(samples,rate)=>{const out=new DataView(new ArrayBuffer(44+samples.length*2));const w=(o,t)=>{for(let i=0;i<t.length;i++)out.setUint8(o+i,t.charCodeAt(i))};w(0,'RIFF');out.setUint32(4,36+samples.length*2,true);w(8,'WAVE');w(12,'fmt ');out.setUint32(16,16,true);out.setUint16(20,1,true);out.setUint16(22,1,true);out.setUint32(24,rate,true);out.setUint32(28,rate*2,true);out.setUint16(32,2,true);out.setUint16(34,16,true);w(36,'data');out.setUint32(40,samples.length*2,true);for(let i=0;i<samples.length;i++){const v=Math.max(-1,Math.min(1,samples[i]));out.setInt16(44+i*2,v<0?v*0x8000:v*0x7fff,true)}return new Uint8Array(out.buffer)};
  const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s)};
  const resample=(data,from,to)=>{if(from===to)return data;const ratio=from/to,out=new Float32Array(Math.floor(data.length/ratio));for(let i=0;i<out.length;i++){const a=Math.floor(i*ratio),b=Math.min(data.length,Math.floor((i+1)*ratio));let sum=0;for(let j=a;j<b;j++)sum+=data[j];out[i]=sum/Math.max(1,b-a)}return out};
  async function startServerMic(){
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx||!navigator.mediaDevices?.getUserMedia)return false;
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
    let ctx;try{ctx=new Ctx({sampleRate:16000})}catch{ctx=new Ctx()}
    await ctx.resume?.().catch(()=>{});
    const source=ctx.createMediaStreamSource(stream),proc=ctx.createScriptProcessor(4096,1,1),rate=ctx.sampleRate;
    let chunks=[],length=0,silentMs=0,voiced=false;
    const flush=()=>{const merged=new Float32Array(length);let o=0;for(const c of chunks){merged.set(c,o);o+=c.length}const had=voiced;chunks=[];length=0;silentMs=0;voiced=false;if(had)sendAudio(b64(wav(resample(merged,rate,16000),16000)))};
    proc.onaudioprocess=event=>{const data=event.inputBuffer.getChannelData(0);let sum=0;for(let i=0;i<data.length;i++)sum+=data[i]*data[i];const rms=Math.sqrt(sum/data.length),ms=data.length/rate*1000;chunks.push(new Float32Array(data));length+=data.length;if(rms>0.012){voiced=true;silentMs=0}else silentMs+=ms;const sec=length/rate;if((voiced&&sec>=1.5&&silentMs>=700)||sec>=9)flush();else if(!voiced&&sec>=3){chunks=[];length=0;silentMs=0}if(rms>0.012&&st.listening)micBtn.textContent='듣는 중 · 끄기'};
    source.connect(proc);proc.connect(ctx.destination);
    st.capture={stream,ctx,source,proc,flush};
    return true;
  }
  function stopMic(){st.listening=false;try{st.recog?.stop()}catch{}st.recog=null;const c=st.capture;st.capture=null;if(c){try{c.flush()}catch{}try{c.source.disconnect();c.proc.disconnect()}catch{}c.stream.getTracks().forEach(t=>t.stop());c.ctx.close?.().catch(()=>{})}micBtn.setAttribute('aria-pressed','false');micBtn.textContent='음성 자동 인식'}
  async function startMic(){
    if(!st.session||st.listening)return;
    st.listening=true;micBtn.setAttribute('aria-pressed','true');micBtn.textContent='자동 인식 끄기';
    try{if(await startServerMic()){state.textContent='음성 인식 중 · 말씀이 끝나면 자막이 나갑니다';return}}catch(error){state.textContent=error?.name==='NotAllowedError'?'마이크 권한을 허용해 주세요.':'마이크를 열 수 없습니다. 직접 입력하세요.';stopMic();return}
    if(!SR){stopMic();state.textContent='이 브라우저는 음성 인식을 지원하지 않습니다. 직접 입력하세요.';return}
    const recog=new SR();recog.lang=(LANGS[sourceSelect.value]||LANGS.ko)[1];recog.continuous=true;recog.interimResults=true;
    recog.onresult=event=>{let interim='';for(let i=event.resultIndex;i<event.results.length;i++){const r=event.results[i];if(r.isFinal)send(r[0].transcript);else interim+=r[0].transcript}if(interim)preview.textContent=`… ${interim}`};
    recog.onerror=event=>{if(['not-allowed','service-not-allowed','audio-capture'].includes(event.error)){stopMic();state.textContent=event.error==='audio-capture'?'다른 앱이 마이크를 쓰고 있어 음성 인식을 못 합니다. 직접 입력하세요.':'마이크 권한을 허용해 주세요.'}};
    recog.onend=()=>{if(st.listening)setTimeout(()=>{try{recog.start()}catch{}},250)};
    st.recog=recog;try{recog.start()}catch{}
  }
  micBtn.addEventListener('click',()=>st.listening?stopMic():void startMic());
  form.addEventListener('submit',e=>{e.preventDefault();send(input.value);input.value=''});
  startBtn.addEventListener('click',async()=>{
    startBtn.disabled=true;
    try{
      if(st.session){stopMic();await api(`/captions/sessions/${encodeURIComponent(st.session.id)}/end`,{method:'POST',payload:{}}).catch(()=>{});st.session=null;setRunning(false);state.textContent='종료'}
      else{
        const picked=[...targetList.querySelectorAll('input:checked')].map(x=>x.value).filter(x=>x!==sourceSelect.value);if(!picked.length){state.textContent=ERR.target_language_required;targets.open=true;return}
        const data=await api('/captions/sessions',{method:'POST',payload:{tenant,sourceLang:sourceSelect.value,targetLangs:picked}});
        st.session=data.session;setRunning(true);
        state.textContent=`시작 · ${data.session.targetLangs.map(x=>x.toUpperCase()).join(' ')}${data.trimmedByPlan?` (요금제 한도로 ${data.trimmedByPlan}개 제외)`:''}`;
        void startMic();
      }
    }catch(error){state.textContent=say(error)}
    finally{startBtn.disabled=false}
  });
}

/* ---------------- studio: simulcast panel ---------------- */
function setupSimulcast(){
  const host=document.querySelector('[data-live-simulcast]');if(!host)return;
  const status=el('span',{class:'live-addon-state',text:'확인 전'});
  const content=el('div',{class:'live-simulcast-body'});
  const refresh=el('button',{type:'button',text:'확인',onclick:()=>load()});
  host.replaceChildren(el('div',{class:'external-head'},[el('strong',{text:'유튜브·페이스북·인스타그램 동시송출'}),refresh]),status,content);
  let authFailed=false;
  window.addEventListener('ekodi-live-auth-ready',()=>{if(authFailed){authFailed=false;load()}});
  const fail=error=>{if(error?.status===401||error?.status===403)authFailed=true;status.textContent=say(error);const url=error?.data?.loginUrl;if(error?.status===401||url){const link=el('a',{class:'studio-host-login',rel:'nofollow',text:'다시 로그인 · 진행자 권한 확인',href:url||`/auth/?site=${encodeURIComponent(body.dataset.authSite||tenant)}&select_account=1&return_to=${encodeURIComponent(location.href)}`});content.replaceChildren(link)}else content.replaceChildren()};
  const copyBtn=value=>el('button',{type:'button',text:'복사',onclick:async e=>{try{await navigator.clipboard.writeText(value);e.target.textContent='복사됨'}catch{}}});

  // EKODI-owned relay (EKODI-SIMULCAST-RELAY-001): OBS on the broadcast PC →
  // EKODI Device Agent → YouTube / Facebook / Instagram / other RTMP at once.
  // 채널 추가를 쉽게(2026-12-25 소유자 지시: 스트림 키 찾기·복잡한 메뉴·채널마다 입력·송출 확인이 어렵다).
  // 플랫폼 큰 버튼 하나 → ① 그 플랫폼의 라이브 관리 화면 열기 ② 스트림 키 복사 ③ 붙여넣고 저장. 서버 주소는 자동(필요한 곳만 입력).
  const GUIDE={
    youtube:{icon:'▶',steps:['아래 「YouTube 라이브 관리 열기」를 누릅니다.','「스트림 키」 옆 복사 버튼을 누릅니다.','돌아와서 「붙여넣기」 → 「저장」을 누릅니다.']},
    facebook:{icon:'f',steps:['컴퓨터에서 「Facebook 라이브 관리 열기」를 누릅니다. 휴대폰에서는 바로 방송하는 화면이 열려 키가 보이지 않습니다.','게시할 페이지를 고르고 「스트리밍 소프트웨어」를 선택합니다.','고급 설정에서 「영구 스트림 키」를 켜고 스트림 키를 복사합니다. 켜 두면 다음 방송에도 같은 키를 씁니다.','컴퓨터의 이 화면으로 돌아와 「붙여넣기」 → 「저장」을 누릅니다.','방송하는 날에는 이 화면에서 방송을 시작한 뒤, Facebook 화면에서도 「라이브 방송하기」를 한 번 더 눌러야 공개됩니다.']},
    instagram:{icon:'◎',steps:['컴퓨터에서 「Instagram 라이브 관리 열기」를 누릅니다(프로페셔널 계정).','「스트림 URL」과 「스트림 키」를 하나씩 복사합니다.','돌아와서 두 칸에 붙여넣고 「저장」을 누릅니다. 인스타그램 키는 방송마다 새로 받습니다.']},
  };
  const channelForm=(platforms,onAdded,enabled=true)=>{
    const wrap=el('div',{class:'live-simulcast-add live-simulcast-wizard'});
    const title=el('strong',{class:'live-simulcast-add-title',text:'＋ 채널 추가'});
    const picks=el('div',{class:'live-simulcast-picks'});
    const panel=el('div',{class:'live-simulcast-steps',hidden:true});
    wrap.append(title,picks,panel);
    const open=p=>{
      const g=GUIDE[p.id]||{steps:['방송 서비스의 라이브 관리 화면에서 서버 주소와 스트림 키를 복사합니다.','아래 칸에 붙여넣고 「저장」을 누릅니다.']};
      picks.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.platform===p.id)));
      const url=el('input',{placeholder:'서버 주소 (rtmps://…)','aria-label':'송출 서버 주소',value:p.defaultUrl||''});
      const key=el('input',{type:'password',placeholder:'스트림 키를 붙여넣으세요',autocomplete:'off','aria-label':'스트림 키'});
      const paste=target=>el('button',{type:'button',text:'붙여넣기',onclick:async()=>{try{target.value=(await navigator.clipboard.readText()).trim();target.dispatchEvent(new Event('input'))}catch{target.focus();status.textContent='붙여넣기 권한이 없어요. 칸을 길게 눌러 붙여넣기 하세요.'}}});
      const save=el('button',{type:'submit',class:'primary',text:'저장',disabled:!enabled});
      const form=el('form',{class:'live-simulcast-key'},[
        el('details',{class:'live-simulcast-adv'},[el('summary',{text:'스트림 키 찾는 방법'}),el('ol',{},g.steps.map(t=>el('li',{text:t})))]),
        p.keyHelpUrl?el('a',{class:'live-simulcast-open',target:'_blank',rel:'noopener',href:p.keyHelpUrl,text:`${p.label} 라이브 관리 열기 ↗`}):el('span'),
        p.defaultUrl?el('details',{class:'live-simulcast-adv'},[el('summary',{text:'서버 주소(자동 입력됨)'}),url]):el('label',{class:'live-simulcast-field'},[el('span',{text:'스트림 URL'}),url,paste(url)]),
        el('label',{class:'live-simulcast-field'},[el('span',{text:'스트림 키'}),key,paste(key)]),
        save]);
      form.addEventListener('submit',async e=>{e.preventDefault();
        if(!key.value.trim()){status.textContent='스트림 키를 붙여넣어 주세요.';key.focus();return}
        if(!/^rtmps?:\/\//.test(url.value.trim())){status.textContent='스트림 URL(rtmps://로 시작)을 붙여넣어 주세요.';url.focus();return}
        save.disabled=true;
        try{await onAdded({platform:p.id,url:url.value.trim(),streamKey:key.value.trim(),label:`에코디 ${p.label}`});key.value='';status.textContent=`${p.label} 채널을 연결했습니다.`;panel.hidden=true}
        catch(error){status.textContent=say(error)}finally{save.disabled=!enabled}});
      panel.replaceChildren(form);panel.hidden=false;key.focus();
    };
    for(const p of platforms){
      const g=GUIDE[p.id];
      picks.append(el('button',{type:'button','data-platform':p.id,'aria-pressed':'false',class:'live-simulcast-pick',onclick:()=>open(p)},[el('b',{text:g?.icon||'＋'}),el('span',{text:p.label})]));
    }
    if(!enabled)wrap.append(el('small',{class:'live-addon-note',text:'먼저 위에서 송출 PC를 지정하면 채널을 연결할 수 있습니다.'}));
    return wrap;
  };
  // 송출 상태를 한 줄로(켜짐·꺼짐·오류) — 「제대로 나가는지」 바로 보이게.
  const banner=(tone,text)=>el('p',{class:`live-simulcast-banner live-simulcast-banner--${tone}`,role:'status',text});

  // EKODI-owned relay (EKODI-SIMULCAST-RELAY-001): OBS on the broadcast PC →
  // EKODI Device Agent → YouTube / Facebook / Instagram / other RTMP at once.
  async function renderRelay(){
    let r;
    try{r=await api(`/relay?${q}`)}catch(error){fail(error);return}
    const nodes=[el('p',{class:'live-addon-note',text:'에코디 송출 PC가 방송 하나를 받아 유튜브·페이스북 등 여러 채널로 동시에 내보냅니다. 추가 비용이 없습니다.'})];
    const addRelay=payload=>api('/relay/destinations',{method:'POST',payload:{tenant,...payload}});
    if(!r.binding){
      status.textContent='① 송출 PC 지정 → ② 채널 추가';
      if(!r.canBind){
        nodes.push(el('p',{class:'live-addon-note',text:'송출 PC 지정은 에코디 플랫폼 소유자 계정으로 로그인해야 할 수 있습니다. 지정 후 바로 아래에서 채널을 추가합니다.'}));
        nodes.push(channelForm(r.platforms||[],async()=>{throw new Error('relay_device_not_bound')},false));
        content.replaceChildren(...nodes);return;
      }
      let list;try{list=await api(`/relay/devices?${q}`)}catch(error){fail(error);return}
      const box=el('div',{class:'destination-options'},[el('strong',{class:'live-simulcast-add-title',text:'① 송출 PC 지정'})]);
      for(const d of list.devices){
        box.append(el('div',{class:'live-simulcast-row'},[el('label',{},[el('b',{text:d.label||d.hostname||d.id}),el('small',{text:`${d.hostname||''} · ${d.online?'온라인':'오프라인'} · Agent ${d.agentVersion||'?'}${d.relayCapable?'':' · 업데이트 필요'}`})]),el('button',{type:'button',class:d.online?'primary':'',text:'이 PC로 지정',onclick:async e=>{e.target.disabled=true;try{await api('/relay/bind',{method:'POST',payload:{tenant,deviceId:d.id}});status.textContent='송출 PC를 지정했습니다. 이제 채널을 추가하세요.';await load()}catch(error){status.textContent=say(error);e.target.disabled=false}}})]));
      }
      if(!list.devices.length)box.append(el('small',{},['등록된 PC가 없습니다. ',el('a',{href:'/admin/ops/devices',target:'_blank',rel:'noopener',text:'에코디 관리자 → 기기'}),'에서 방송 PC를 등록하세요.']));
      nodes.push(box,channelForm(r.platforms||[],async()=>{throw new Error('relay_device_not_bound')},false));
      content.replaceChildren(...nodes);return;
    }
    const dev=r.binding.device||{},last=r.lastResult?.relay;
    const running=last?.running,armed=r.binding.armed;
    status.textContent=!dev.online?'송출 PC 오프라인':armed?(running?'동시송출 대기 중 — OBS에서 방송을 시작하세요':'동시송출 준비 중'):'동시송출 꺼짐';
    const on=r.destinations.filter(d=>d.enabled).map(d=>d.label);
    nodes.push(!dev.online?banner('bad','⚠ 송출 PC가 꺼져 있어 외부 채널로 나가지 않습니다. 송출 PC를 켜 주세요.')
      :last?.lastError?banner('bad','⚠ 송출 오류: '+last.lastError)
      :armed&&running?banner('ok',`● 지금 ${on.join('·')||'채널'}(으)로 함께 나가고 있습니다.`)
      :armed?banner('wait',`◐ 준비됨 — 방송을 시작하면 ${on.join('·')||'켜 둔 채널'}(으)로 함께 나갑니다.`)
      :banner('off','○ 동시송출이 꺼져 있습니다. 아래 「동시송출 켜기」를 누르세요.'));
    nodes.push(el('small',{class:'live-addon-note',text:`송출 PC: ${dev.label||dev.hostname||r.binding.deviceId} · ${dev.online?'온라인':'오프라인'} · Agent ${dev.agentVersion||'?'}${dev.relayCapable?'':' (Agent 업데이트 필요)'}${r.pendingCommands?` · 처리 대기 ${r.pendingCommands}건`:''}`}));
    if(last?.lastError)nodes.push(el('small',{class:'live-addon-note',text:'최근 오류: '+last.lastError}));
    const list=el('div',{class:'destination-options'});
    for(const d of r.destinations){
      const toggle=el('input',{type:'checkbox',checked:d.enabled,onchange:async e=>{try{await api(`/relay/destinations/${encodeURIComponent(d.id)}`,{method:'POST',payload:{tenant,enabled:e.target.checked}})}catch(error){e.target.checked=!e.target.checked;status.textContent=say(error)}}});
      list.append(el('div',{class:'live-simulcast-row'},[el('label',{},[toggle,el('b',{text:d.label}),el('small',{text:`${d.ingestHost} · ${d.keyHint}`})]),el('button',{type:'button',text:'삭제',onclick:async()=>{if(!confirm(`${d.label} 채널을 삭제할까요?`))return;try{await api(`/relay/destinations/${encodeURIComponent(d.id)}`,{method:'DELETE',payload:{tenant}});await load()}catch(error){status.textContent=say(error)}}})]));
    }
    if(!r.destinations.length)list.append(el('small',{text:'연결된 채널이 없습니다. 아래에서 유튜브·페이스북·인스타그램을 추가하세요.'}));
    const act=(label,path,cls)=>el('button',{type:'button',class:cls||'',text:label,onclick:async e=>{e.target.disabled=true;try{await api(path,{method:'POST',payload:{tenant}});status.textContent='송출 PC에 전달했습니다. 10초 안에 반영됩니다.';setTimeout(load,12000)}catch(error){status.textContent=say(error)}finally{e.target.disabled=false}}});
    const obs=el('details',{class:'live-simulcast-obs'},[el('summary',{text:'OBS 연결 정보'}),el('div',{class:'live-simulcast-secret'},[el('label',{},[el('span',{text:'OBS 서버'}),el('input',{readonly:true,value:r.ingest.server}),copyBtn(r.ingest.server)]),el('label',{},[el('span',{text:'스트림 키'}),el('input',{readonly:true,value:r.ingest.streamKey}),copyBtn(r.ingest.streamKey)]),el('small',{class:'live-addon-note',text:r.ingest.note})])]);
    nodes.push(list,channelForm(r.platforms||[],addRelay,true),el('div',{class:'live-console-actions'},[armed?act('모든 채널 한 번에 끄기','/relay/disarm'):act('모든 채널 한 번에 켜기','/relay/arm','primary'),act('상태 확인','/relay/status')]),obs);
    content.replaceChildren(...nodes);
  }
  /* EKODI-LIVE-RELAY-CLOUD-001: 이 브라우저가 방송 화면을 에코디 중계장치로 보내고, 중계장치가 켜 둔 채널로 함께 내보낸다. */
  const STATE={live:'송출 중',connecting:'연결 중',retrying:'다시 연결 중',stalled:'신호 끊김',ended:'종료',idle:'대기'};
  const sender={stream:null,recorder:null,ws:null,on:false,tries:0,timer:0,outputs:[],message:''};
  const relayMime=()=>['video/webm;codecs=h264,opus','video/webm;codecs=avc1.42E01F,opus','video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1.42E01F,opus'].find(t=>globalThis.MediaRecorder?.isTypeSupported?.(t))||'';
  let cloud=null,liveTest=null;
  const goesOut=d=>d.enabled&&(!liveTest||d.platform==='youtube');
  const errorHint=o=>/refused|timed? ?out|resolve/i.test(o.error||'')?'채널에 연결하지 못했습니다':'스트림 키가 맞는지, 채널에서 라이브를 쓸 수 있는지 확인하세요';
  // YOUTUBE-LIVE-AUTO-001: 방송을 시작하면 유튜브 제목·공개 상태를 스스로 맞춘다.
  let yt=null,ytLive=null;
  const YT_WHY={youtube_live_not_enabled:'이 유튜브 채널은 아직 실시간 방송을 쓸 수 없습니다. 전화번호 인증 뒤 하루쯤 걸립니다.',youtube_live_permission:'유튜브 권한이 만료되었습니다. 「유튜브 자동 설정 켜기」를 다시 눌러 주세요.',youtube_live_quota:'유튜브의 오늘 방송 만들기 한도를 넘었습니다.',youtube_live_privacy:'유튜브가 공개 상태를 다르게 만들어 내보내지 않았습니다.'};
  const youtubeRow={id:'youtube_auto',platform:'youtube',label:'YouTube(자동)',enabled:true};
  const outRows=()=>{const rows=cloud?.destinations||[];return yt?.ready&&!rows.some(d=>d.platform==='youtube')?[...rows,youtubeRow]:rows};
  async function loadYoutube(){try{yt=await api(`/cloud-relay/youtube?${q}`)}catch{yt=null}window.dispatchEvent(new CustomEvent('ekodi:live:youtube-auto',{detail:{ready:Boolean(yt?.ready)}}));return yt}
  async function startYoutube(){
    const own=(cloud?.destinations||[]).filter(d=>d.platform==='youtube'),off=own.length>0&&!own.some(d=>d.enabled);
    // 방송 중 다른 채널을 켜고 꺼도 이미 나가는 유튜브 방송은 그대로 이어 간다.
    if(ytLive?.active){if(off)stopYoutube();return true}
    ytLive=null;if(off)return true;if(!yt)await loadYoutube();if(!yt?.ready)return true;
    try{ytLive=await api('/cloud-relay/youtube/start',{method:'POST',payload:{tenant,title:document.getElementById('roomTitle')?.textContent.replace(/^\[시험\]\s*/,'')||'',...(liveTest?{test:true}:{})}})}catch{ytLive={active:false,reason:'youtube_live_failed'}}
    // 자동 설정을 켠 채널의 시험방송은, 일부 공개로 만들지 못하면 유튜브로 내보내지 않는다.
    if(ytLive.reason==='youtube_live_permission')renderCloud();
    return ytLive.active||ytLive.reason==='youtube_off'||!liveTest;
  }
  function stopYoutube(){if(!ytLive?.active)return;const watchUrl=ytLive.watchUrl;ytLive=null;setTimeout(()=>void api('/cloud-relay/youtube/stop',{method:'POST',payload:{tenant,watchUrl}}).catch(()=>{}),2500)}
  async function connectYoutube(note){
    const tab=window.open('about:blank','ekodi-youtube-connect');
    try{
      const auth=(await window.EKODI_LIVE_AUTH?.())||token(),key=yt?.subjectKey||tenant;
      const response=await fetch(`/marketing-connect-api/v1/connect/youtube/start?subject_type=tenant&subject_key=${encodeURIComponent(key)}`,{method:'POST',headers:{authorization:`Bearer ${auth}`,'content-type':'application/json'},body:JSON.stringify({live:true,returnUrl:`https://ekodi.kr${location.pathname}?ekodi_youtube=1`})});
      const data=await response.json().catch(()=>({}));if(!response.ok||!/^https:\/\/accounts\.google\.com\//.test(data.authorizationUrl||''))throw new Error(data.error||'connect_failed');
      if(tab)tab.location.replace(data.authorizationUrl);else location.assign(data.authorizationUrl);
      note.textContent=`새 창에서 ${data.targetAccount?data.targetAccount+' ':''}구글 계정을 고른 뒤 ${yt?.expected?`「${yt.expected}」 채널을 고르고 `:''}모두 허용해 주세요.`;
    }catch(error){tab?.close();note.textContent=/FORBIDDEN|READ_ONLY|AUTH/.test(error.message)?'채널을 연결할 권한이 없습니다. 최고관리자 계정으로 로그인해 주세요.':'구글 연결을 시작하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'}
  }
  if('BroadcastChannel' in window){const done=new BroadcastChannel('ekodi-live-youtube');done.onmessage=()=>void loadYoutube().then(()=>cloud&&renderCloud())}
  function youtubeBox(){
    if(!yt)return null;const note=el('small',{role:'status'});
    if(yt.ready&&ytLive?.reason!=='youtube_live_permission')return el('div',{class:'live-youtube-auto live-youtube-auto--on'},[el('b',{text:`✓ 유튜브 자동 설정 · ${yt.channel}`}),...(ytLive?.watchUrl?[el('a',{href:ytLive.watchUrl,target:'_blank',rel:'noopener',text:'유튜브에서 보기'})]:[])]);
    return el('div',{class:'live-youtube-auto'},[el('button',{type:'button',class:'primary',text:'유튜브 자동 설정 켜기',onclick:()=>void connectYoutube(note)}),el('small',{text:'구글에서 한 번만 허용하면 됩니다.'}),note]);
  }
  function relayBanner(){
    const on=outRows().filter(goesOut);
    if(liveTest&&!liveTest.youtube)return ['wait','◐ 시험방송 중 — 에코디 안에서만 확인하고 외부로 나가지 않습니다.'];
    if(!on.length)return ['off','○ 켜 둔 외부 채널이 없습니다.'];
    if(ytLive&&!ytLive.active&&liveStream&&ytLive.reason!=='youtube_off')return ['bad',`⚠ 유튜브 자동 설정 실패: ${YT_WHY[ytLive.reason]||'잠시 뒤 다시 시도해 주세요.'}${liveTest?' 안전을 위해 유튜브로 보내지 않습니다.':cloud?.destinations?.some(d=>d.platform==='youtube'&&d.enabled)?' 등록해 둔 스트림 키로 내보냅니다.':''}`];
    if(!sender.on)return ['wait',`◐ 준비됨 · ${on.map(d=>d.label).join('·')}`];
    if(sender.message)return ['bad','⚠ '+sender.message];
    const live=sender.outputs.filter(o=>o.state==='live').length,bad=sender.outputs.find(o=>['retrying','stalled'].includes(o.state));
    if(bad){const d=on.find(x=>x.id===bad.id);return ['bad',`⚠ ${d?.label||'외부 채널'}: 다시 연결 중 — ${errorHint(bad)}`]}
    return live&&live===sender.outputs.length?['ok',`● ${liveTest?'시험방송: ':''}나가는 중 · ${on.map(d=>d.label).join('·')}`]:['wait','◐ 채널에 연결하는 중 (30초쯤)'];
  }
  function paintRelay(){
    const node=content.querySelector('.live-simulcast-banner');if(!node||!cloud)return;
    const [tone,text]=relayBanner();node.className=`live-simulcast-banner live-simulcast-banner--${tone}`;if(node.textContent!==text)node.textContent=text;
    for(const small of content.querySelectorAll('[data-relay-state]')){const o=sender.outputs.find(x=>x.id===small.dataset.relayState);small.textContent=sender.on&&o?STATE[o.state]||o.state:''}
  }
  function stopSender(){
    sender.on=false;clearTimeout(sender.timer);sender.outputs=[];sender.message='';
    const {recorder,ws}=sender;sender.recorder=sender.ws=null;
    try{if(recorder&&recorder.state!=='inactive')recorder.stop()}catch{}
    setTimeout(()=>{try{ws?.close(1000)}catch{}},800);paintRelay();
  }
  async function connectSender(){
    clearTimeout(sender.timer);if(!sender.on)return;
    const retry=text=>{if(!sender.on)return;sender.message=text;paintRelay();clearTimeout(sender.timer);sender.timer=setTimeout(connectSender,Math.min(15000,1500*2**Math.min(sender.tries++,4)))};
    let ticket;
    try{ticket=await api('/cloud-relay/ticket',{method:'POST',payload:{tenant,...(liveTest?{test:true}:{})}})}
    catch(error){if(error.message==='relay_no_enabled_destination'){sender.on=false;paintRelay();return}retry('중계장치에 연결하지 못해 다시 시도합니다. 에코디 방송은 계속됩니다.');return}
    if(!sender.on)return;
    const ws=new WebSocket(ticket.ingestUrl);sender.ws=ws;
    const lost=()=>{if(sender.ws!==ws)return;sender.ws=null;const r=sender.recorder;sender.recorder=null;try{if(r&&r.state!=='inactive')r.stop()}catch{}retry('중계 연결이 끊겨 다시 연결합니다. 에코디 방송은 계속됩니다.')};
    ws.onclose=lost;ws.onerror=()=>{try{ws.close()}catch{}};
    ws.onmessage=event=>{let m;try{m=JSON.parse(event.data)}catch{return}if(m.type!=='status'||sender.ws!==ws)return;sender.outputs=m.outputs||[];if(m.receiving){sender.tries=0;sender.message=''}paintRelay()};
    ws.onopen=()=>{
      if(!sender.on||sender.ws!==ws){ws.close();return}
      sender.message='';
      const recorder=new MediaRecorder(sender.stream,{mimeType:relayMime(),videoBitsPerSecond:3000000,audioBitsPerSecond:128000,videoKeyFrameIntervalDuration:2000});sender.recorder=recorder;
      let chain=Promise.resolve();
      recorder.ondataavailable=event=>{if(!event.data?.size)return;chain=chain.then(async()=>{const bytes=await event.data.arrayBuffer();if(ws.readyState!==1)return;
        // 인터넷이 느려 밀리면 묵은 신호를 버리고 지금 화면부터 다시 보낸다.
        if(ws.bufferedAmount>8*1024*1024){ws.close();return}
        ws.send(bytes)}).catch(()=>{})};
      recorder.onerror=()=>{try{ws.close()}catch{}};
      recorder.start(500);paintRelay();
    };
  }
  async function startSender(stream){
    if(!stream||sender.on)return;
    if(liveTest&&!liveTest.youtube){paintRelay();return}
    try{cloud=await api(`/cloud-relay?${q}`)}catch{return}
    if(!relayMime()&&(yt?.ready||cloud.destinations?.some(goesOut))){sender.stream=stream;sender.on=true;sender.message='이 브라우저는 외부 동시송출을 지원하지 않습니다. PC의 Chrome 또는 Edge로 방송해 주세요.';paintRelay();return}
    if(!(await startYoutube())){paintRelay();return}
    if(liveStream!==stream){stopYoutube();return}
    if(!cloud.destinations?.some(goesOut)&&!ytLive?.active){paintRelay();return}
    sender.stream=stream;sender.on=true;sender.tries=0;
    void connectSender();
  }
  // 방송 중에 채널을 켜고 끄면 곧바로 새 목록으로 다시 연결한다.
  async function relayChanged(){window.dispatchEvent(new CustomEvent('ekodi:live:relay-changed'));const stream=liveStream;if(stream){const had=sender.on;if(had){stopSender();await new Promise(r=>setTimeout(r,1000))}await startSender(stream)}await load()}
  let liveStream=null;
  window.addEventListener('ekodi:live:room-live',event=>{liveStream=event.detail?.stream||null;liveTest=event.detail?.test||null;void startSender(liveStream)});
  window.addEventListener('ekodi:live:room-ended',()=>{liveStream=null;liveTest=null;stopSender();stopYoutube()});
  // LIVE-DEST-EDIT-001: 목록에서 바로 이름·스트림 키를 고치거나 삭제한다.
  function destinationRow(d,toggle){
    const auto=d.platform==='youtube'&&yt?.ready,row=el('div',{class:'live-simulcast-row'}),path=`/cloud-relay/destinations/${encodeURIComponent(d.id)}`;
    const view=()=>row.replaceChildren(el('label',{},[toggle,el('b',{text:d.label}),el('small',{text:auto?'자동':`키 ${d.keyHint}`}),el('small',{'data-relay-state':d.id})]),el('button',{type:'button',text:'수정',onclick:edit}));
    const edit=()=>{
      const name=el('input',{value:d.label,maxlength:'40','aria-label':'채널 이름',autocomplete:'off'}),key=el('input',{type:'password',placeholder:`새 스트림 키 (비우면 그대로 ${d.keyHint})`,'aria-label':'새 스트림 키',autocomplete:'off'});
      const run=async(button,work,ok)=>{button.disabled=true;try{await work();await relayChanged();status.textContent=ok}catch(error){status.textContent=say(error);button.disabled=false}};
      const form=el('form',{class:'live-simulcast-edit'},[name,key,el('div',{class:'live-simulcast-edit-actions'},[el('button',{type:'submit',class:'primary',text:'저장'}),el('button',{type:'button',text:'취소',onclick:view}),el('button',{type:'button',class:'danger',text:'삭제',onclick:e=>{if(confirm(`${d.label} 채널을 삭제할까요?`))void run(e.target,()=>api(`${path}?${q}`,{method:'DELETE'}),'삭제했습니다.')}})])]);
      form.addEventListener('submit',e=>{e.preventDefault();if(!name.value.trim()){status.textContent='채널 이름을 적어 주세요.';name.focus();return}void run(form.querySelector('[type=submit]'),()=>api(path,{method:'POST',payload:{tenant,label:name.value.trim(),streamKey:key.value.trim()}}),'저장했습니다.')});
      row.replaceChildren(form);name.focus();
    };
    view();return row;
  }
  function renderCloud(){
    const [tone,text]=relayBanner();status.textContent='';
    const list=el('div',{class:'destination-options'});
    for(const d of cloud.destinations){
      const toggle=el('input',{type:'checkbox',checked:d.enabled,onchange:async e=>{e.target.disabled=true;try{await api(`/cloud-relay/destinations/${encodeURIComponent(d.id)}`,{method:'POST',payload:{tenant,enabled:e.target.checked}});await relayChanged()}catch(error){e.target.checked=!e.target.checked;e.target.disabled=false;status.textContent=say(error)}}});
      list.append(destinationRow(d,toggle));
    }
    if(!cloud.destinations.length)list.append(el('small',{text:'아직 연결된 채널이 없습니다.'}));
    const add=channelForm(cloud.platforms||[],async payload=>{await api('/cloud-relay/destinations',{method:'POST',payload:{tenant,...payload}});await relayChanged()},true);
    content.replaceChildren(...[youtubeBox()].filter(Boolean),banner(tone,text),list,add);
    paintRelay();
  }
  async function load(retried=false){
    status.textContent='확인 중';
    try{[cloud]=await Promise.all([api(`/cloud-relay?${q}`),loadYoutube()]);renderCloud();return}
    catch(error){
      if(!retried&&error?.status===401){await new Promise(r=>setTimeout(r,1200));try{await window.EKODI_LIVE_AUTH?.()}catch{}return load(true)}
      if(error?.status===401||error?.status===403){fail(error);return}
    }
    let data;
    try{data=await api(`/simulcast?${q}`)}catch(error){
      // The panel can open before the login handoff finishes; refresh once and retry before showing re-login.
      if(!retried&&error?.status===401){await new Promise(r=>setTimeout(r,1200));try{await window.EKODI_LIVE_AUTH?.()}catch{}return load(true)}
      fail(error);return}
    if(!data.configured){await renderRelay();return}
    const nodes=[];
    if(!data.input){
      status.textContent='송출 주소 없음';
      nodes.push(el('button',{type:'button',class:'primary',text:'송출 주소 만들기',onclick:async e=>{e.target.disabled=true;try{await api('/simulcast/input',{method:'POST',payload:{tenant}});await load()}catch(error){status.textContent=say(error);e.target.disabled=false}}}));
      content.replaceChildren(...nodes);return;
    }
    status.textContent=data.input.state==='connected'?'방송 신호 수신 중':'방송 신호 대기 (OBS·Larix에서 송출 시작)';
    const secret=el('div',{class:'live-simulcast-secret'});
    nodes.push(el('button',{type:'button',text:'인코더 주소·키 보기',onclick:async()=>{try{const s=await api('/simulcast/input/reveal',{method:'POST',payload:{tenant}});secret.replaceChildren(el('label',{},[el('span',{text:'서버(URL)'}),el('input',{readonly:true,value:s.rtmpsUrl}),copyBtn(s.rtmpsUrl)]),el('label',{},[el('span',{text:'스트림 키'}),el('input',{readonly:true,type:'password',value:s.streamKey}),copyBtn(s.streamKey)]),el('small',{class:'live-addon-note',text:s.warning}))}catch(error){status.textContent=say(error)}}}),secret);
    const list=el('div',{class:'destination-options'});
    for(const out of data.outputs){
      const toggle=el('input',{type:'checkbox',checked:out.enabled,onchange:async e=>{try{await api(`/simulcast/outputs/${encodeURIComponent(out.id)}`,{method:'POST',payload:{enabled:e.target.checked}})}catch(error){e.target.checked=!e.target.checked;status.textContent=say(error)}}});
      list.append(el('div',{class:'live-simulcast-row'},[el('label',{},[toggle,el('b',{text:out.label}),el('small',{text:`${out.ingestHost} · ${out.keyHint}`})]),el('button',{type:'button',text:'삭제',onclick:async()=>{if(!confirm(`${out.label} 동시송출을 삭제할까요?`))return;try{await api(`/simulcast/outputs/${encodeURIComponent(out.id)}`,{method:'DELETE'});await load()}catch(error){status.textContent=say(error)}}})]));
    }
    if(!data.outputs.length)list.append(el('small',{text:'연결된 채널이 없습니다.'}));
    const add=channelForm(data.platforms||[],async payload=>{await api('/simulcast/outputs',{method:'POST',payload:{tenant,...payload}});await load()},true);
    const live=data.input.state==='connected',on=data.outputs.filter(o=>o.enabled).map(o=>o.label);
    nodes.unshift(live?banner(on.length?'ok':'wait',on.length?`● 방송 신호 수신 중 — ${on.join('·')}(으)로 함께 나갑니다.`:'◐ 방송 신호는 들어오지만 켜 둔 외부 채널이 없습니다.'):banner('off','○ 아직 방송 신호가 없습니다. 방송을 시작하면 켜 둔 채널로 나갑니다.'));
    nodes.push(list,add);
    content.replaceChildren(...nodes);
  }
  host.closest('details')?.addEventListener('toggle',e=>{if(e.target.open)load()},{once:true});
  if(!host.closest('details'))load();
}

// 구글 동의를 마치고 돌아온 새 창: 방송 준비 화면에 알리고 스스로 닫는다.
function finishYoutubeConnect(){
  const p=new URLSearchParams(location.search);if(p.get('ekodi_youtube')!=='1'||!p.get('ekodi_connect'))return false;
  const ok=p.get('ekodi_connect')==='success';try{const c=new BroadcastChannel('ekodi-live-youtube');c.postMessage({ok});setTimeout(()=>c.close(),500)}catch{}
  document.body.replaceChildren(el('main',{class:'live-youtube-done'},[el('h1',{text:ok?'유튜브 연결을 마쳤습니다':'유튜브를 연결하지 못했습니다'}),el('p',{text:ok?'이 창을 닫고 방송 준비 화면으로 돌아가세요.':'구글 계정과 채널을 확인한 뒤 방송 준비 화면에서 다시 눌러 주세요.'}),...(ok?[]:[el('p',{text:'확인 코드: '+String(p.get('reason')||'').replace(/[^A-Za-z0-9_ .:-]/g,'').slice(0,80)})]),el('button',{type:'button',text:'창 닫기',onclick:()=>window.close()})]));
  if(ok)setTimeout(()=>window.close(),2500);return true;
}
function boot(){if(finishYoutubeConnect())return;setupViewer();setupConsole();setupSimulcast();setupStreamViewer();pollCaptions();document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollCaptions()})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
