(()=>{
'use strict';
const TRACKING_QUERY_KEYS=new Set(['gclid','dclid','fbclid','msclkid','ttclid','twclid','li_fat_id','srsltid','igshid','mc_cid','mc_eid','_ga','_gl','_hsenc','_hsmi']);
function cleanTrackingQueryFromAddressBar(){
  try{
    const url=new URL(location.href);
    let changed=false;
    for(const key of [...url.searchParams.keys()]){
      const normalized=String(key||'').trim().toLowerCase();
      if(!normalized.startsWith('utm_')&&!TRACKING_QUERY_KEYS.has(normalized))continue;
      url.searchParams.delete(key);
      changed=true;
    }
    if(changed)history.replaceState(history.state,'',`${url.pathname}${url.search}${url.hash}`);
  }catch{}
}
cleanTrackingQueryFromAddressBar();

const script=document.currentScript;
if(window.__EKODI_SHELL_BOOTED)return;
window.__EKODI_SHELL_BOOTED=true;

const SHELL_ORIGIN='https://ekodi.kr/shell';
const MANIFEST_URL=`${SHELL_ORIGIN}/manifest.json`;
const THEME_URL=`${SHELL_ORIGIN}/theme.json`;
const AUTH='https://ekodi.kr/auth/';
const MY='https://ekodi.kr/my/';
const TRAFFIC_TELEMETRY='https://ekodi.kr/api/telemetry/visit';
const explicitService=String(script?.dataset?.ekodiService||'').trim().toLowerCase();
const hidden=script?.dataset?.ekodiShell==='off';
const requestedSurface=normalizeSurface(script?.dataset?.ekodiSurface||'workspace');
const memberGateMode=String(script?.dataset?.ekodiMemberGate||'shared').trim().toLowerCase();
const fragment=new URLSearchParams(location.hash.startsWith('#')?location.hash.slice(1):'');
const handedWorkspace=fragment.get('ekodi_workspace')||'';
const handedTenant=fragment.get('ekodi_tenant')||'';
const handedStore=fragment.get('ekodi_store')||'';

const FALLBACK_THEME={
  version:7,
  workspace:{background:'#071522',surface:'#0B1D2E',surfaceRaised:'#10263A',border:'#24425E',text:'#F4F7FB',muted:'#9FB1C3',focus:'#8EC8FF',radius:'16px'},
  rules:{
    stableSurfaces:['workspace','admin','form','document','data'],
    publicSurfaces:['public'],
    dynamicSurfaces:['transition','bridge','loading','handoff'],
    publicDynamicMustNotChange:['siteLayout','contentOrder','navigationPosition','buttonGeometry','fontScale','focusTreatment','contrastFloor','safeArea','authMeaning','serviceIdentity']
  },
  services:{
    social:{accent:'#70B7FF',public:{motif:'signal',companion:'#6CF0E1'}},
    church:{accent:'#D8B66A',public:{motif:'paper',companion:'#8FBFA7'}},
    business:{accent:'#59C9B6',public:{motif:'grid',companion:'#F0B45A'}},
    biz:{accent:'#C8A96B',public:{motif:'paper',companion:'#8F7A5B'}},
    books:{accent:'#C99084',public:{motif:'paper',companion:'#8B2742'}},
    trade:{accent:'#58D7F2',public:{motif:'grid',companion:'#80E3FF'}},
    lab:{accent:'#E39463',public:{motif:'paper',companion:'#5C92C8'}},
    learn:{accent:'#6FBF8F',public:{motif:'flow',companion:'#F1C84B'}},
    my:{accent:'#7CC7FF',public:{motif:'orbit',companion:'#B5A2FF'}}
  },
  publicExperience:{
    enabled:true,
    timezone:'Asia/Seoul',
    rotation:'weekly-deterministic',
    cycleDays:7,
    refreshMinutes:60,
    variants:[
      {id:'quiet',selectorMix:10,railOpacity:.68},
      {id:'clear',selectorMix:14,railOpacity:.78},
      {id:'bright',selectorMix:18,railOpacity:.86}
    ],
    documentLoadAmbientVariation:{
      enabled:true,
      trigger:'top-level-navigation-or-reload',
      stableForDocumentLifetime:true,
      approvedPaletteOnly:true,
      maxBackgroundMixPercent:6,
      variants:[
        {id:'mist-1',backgroundMix:2},
        {id:'mist-2',backgroundMix:3},
        {id:'mist-3',backgroundMix:4},
        {id:'mist-4',backgroundMix:5},
        {id:'mist-5',backgroundMix:6}
      ]
    },
    seasonOffsets:{winter:0,spring:1,summer:2,autumn:3},
    motifs:{
      orbit:['linear-gradient(90deg,var(--accent),var(--companion),var(--accent))'],
      flow:['linear-gradient(90deg,var(--accent),var(--companion))'],
      grid:['linear-gradient(90deg,var(--accent),var(--companion) 50%,var(--accent))'],
      paper:['linear-gradient(90deg,var(--accent),var(--companion) 62%,var(--accent))'],
      signal:['linear-gradient(90deg,var(--accent),var(--companion),var(--accent),var(--companion))'],
      stage:['linear-gradient(90deg,var(--accent),var(--companion) 50%,var(--accent))']
    }
  },
  transition:{variants:[{id:'deep-current',ambientBackground:'linear-gradient(145deg,#06111C,#0B2033)'}]}
};

let manifest=null;
let theme=FALLBACK_THEME;
let service=null;
let root=null;
let panel=null;
let surface=requestedSurface;
let cycleTimer=null;
let memberGateTimer=null;
let memberGateRoot=null;
const DOCUMENT_LOAD_SEED=(()=>{
  const injected=String(document.documentElement.dataset.ekodiVisualSeed||'').trim();
  if(injected)return hashText(injected);
  try{const values=new Uint32Array(1);crypto.getRandomValues(values);return values[0]>>>0;}
  catch{return (Date.now()^Math.floor((globalThis.performance?.timeOrigin||0))^hashText(location.href))>>>0;}
})();
let memberGateOwnedInert=false;
let state={workspaceKey:'',workspaceName:'',role:'',personName:'',tenantId:'',storeId:''};

function normalizeSurface(value){const v=String(value||'workspace').trim().toLowerCase();return /^[a-z-]{1,24}$/.test(v)?v:'workspace';}
function safeWorkspace(value){const v=String(value||'').trim();return /^[a-z]+:[a-zA-Z0-9:_-]{1,170}$/.test(v)?v:'';}
function storageKey(id){return `ekodi_shell_context:${id||'unknown'}`;}
function readStored(id){try{const raw=localStorage.getItem(storageKey(id));const parsed=raw?JSON.parse(raw):null;return parsed&&typeof parsed==='object'?parsed:{};}catch{return{};}}
function writeStored(){if(!service?.id)return;try{localStorage.setItem(storageKey(service.id),JSON.stringify({...state,updatedAt:new Date().toISOString()}));}catch{}}
function inferredWorkspaceName(key){if(!key)return'공간 선택';if(key.startsWith('person:'))return'개인 공간';if(key.startsWith('store:'))return'사업장 공간';if(key.startsWith('tenant:'))return'기관·단체 공간';if(key.startsWith('church:'))return'교회 공간';if(key.startsWith('community:'))return'커뮤니티 공간';if(key.startsWith('project:'))return'프로젝트 공간';return'현재 공간';}
function isDynamicSurface(value=surface){return (theme.rules?.dynamicSurfaces||[]).includes(value);}
function isPublicSurface(value=surface){return (theme.rules?.publicSurfaces||['public']).includes(value);}
function serviceTheme(){return theme.services?.[service?.id]||{};}
function trafficDailySessionId(){
  const day=new Date().toISOString().slice(0,10);const key=`ekodi_traffic_daily:${service?.id||explicitService||'site'}:${day}`;
  for(const storage of [localStorage,sessionStorage]){try{const existing=storage.getItem(key);if(existing)return existing;}catch{}}
  try{const prefix=`ekodi_traffic_daily:${service?.id||explicitService||'site'}:`;for(let i=localStorage.length-1;i>=0;i--){const oldKey=localStorage.key(i)||'';if(oldKey.startsWith(prefix)&&oldKey!==key)localStorage.removeItem(oldKey);}}catch{}
  let sid='';try{sid=crypto.randomUUID().replace(/-/g,'_');}catch{const bytes=new Uint8Array(18);crypto.getRandomValues(bytes);sid=[...bytes].map(v=>v.toString(16).padStart(2,'0')).join('');}
  for(const storage of [localStorage,sessionStorage]){try{storage.setItem(key,sid);break;}catch{}}
  return sid;
}
function sendTrafficBeacon(){
  if(!service||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return;
  if(surface==='admin'||surface==='data'||surface==='document'||surface==='form')return;
  const sid=trafficDailySessionId();if(!sid)return;
  const route=location.pathname.split('/').filter(Boolean);
  // A user-controlled top-level slug may contain a name or private identifier.
  // Report only canonical EKODI service roots; never transmit arbitrary paths.
  const trafficKnownRoots=new Set('ai bible books ekodibooks community church ekodichurch ekodimission mission ekodibiz ekodimall ekodilab cgma cheonggye cgconnect seonammedi pgm jadam bbqcg pizzamaru yogurt cmpmyi joseph live trade journal publishing invest money social author business delivery edu education energy support life management cafe messenger insurance work space experience lab pay stores ekodipay mall ekodi-church cgmurrc jubilee open business-coop sosik qtin pyeonggongmok mokpo-presbytery proposal office promotion print notifications singles learn history local-commerce org hub funding cabinet modu-ai pillars stats trend gongbang developer research volunteer video checkin raonsiuteo travel guro homepage mnubiz village admission constitution'.split(' '));
  const routeRoot=String(route[0]||'').toLowerCase();
  const first=trafficKnownRoots.has(routeRoot)?routeRoot:'';
  const child=first==='ekodibiz'&&['trade','marketing-ai','mall'].includes(String(route[1]||'').toLowerCase())
    ?`/${route[1].toLowerCase()}`:'';
  // Send only a known route prefix; do not transmit user IDs, queries or full paths.
  const body=JSON.stringify({sid,site_id:service.id,site_path:first+child,surface});
  try{if(navigator.sendBeacon?.(TRAFFIC_TELEMETRY,body))return;}catch{}
  try{fetch(TRAFFIC_TELEMETRY,{method:'POST',mode:'cors',keepalive:true,headers:{'content-type':'text/plain;charset=UTF-8'},body}).catch(()=>{});}catch{}
}

function hashText(value){
  let hash=2166136261;
  for(const ch of String(value||'')){hash^=ch.charCodeAt(0);hash=Math.imul(hash,16777619);}
  return hash>>>0;
}
function seoulDate(now=new Date()){
  const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
  const values=Object.fromEntries(formatter.formatToParts(now).map(part=>[part.type,part.value]));
  return {key:`${values.year}-${values.month}-${values.day}`,year:Number(values.year),month:Number(values.month),day:Number(values.day)};
}
function seasonForMonth(month){if([3,4,5].includes(month))return'spring';if([6,7,8].includes(month))return'summer';if([9,10,11].includes(month))return'autumn';return'winter';}
function transitionVariant(){
  const variants=theme.transition?.variants||[];
  if(!variants.length)return null;
  const date=seoulDate();
  const ordinal=Math.floor(Date.UTC(date.year,date.month-1,date.day)/86400000);
  const seed=hashText(service?.id||explicitService||'ekodi');
  return variants[(ordinal+seed)%variants.length];
}
function publicVariant(){
  const config=theme.publicExperience||FALLBACK_THEME.publicExperience;
  if(!config?.enabled||!isPublicSurface())return null;
  const date=seoulDate();
  const ordinal=Math.floor(Date.UTC(date.year,date.month-1,date.day)/86400000);
  const cycleDays=Math.max(1,Number(config.cycleDays)||7);
  const cycleIndex=Math.floor(ordinal/cycleDays);
  const season=seasonForMonth(date.month);
  const identity=serviceTheme();
  const publicIdentity=identity.public||{};
  const motif=publicIdentity.motif||'orbit';
  const companion=publicIdentity.companion||identity.accent||FALLBACK_THEME.workspace.focus;
  const seed=hashText(`${service?.id||explicitService||'ekodi'}:${motif}`);
  const seasonOffset=Number(config.seasonOffsets?.[season]||0);
  const variants=config.variants||[];
  const variant=variants.length?variants[(cycleIndex+seed+seasonOffset)%variants.length]:{id:'quiet',selectorMix:10,railOpacity:.68};
  const motifVariants=config.motifs?.[motif]||config.motifs?.orbit||[];
  const rail=motifVariants.length?motifVariants[(cycleIndex+(seed>>>5)+seasonOffset)%motifVariants.length]:'linear-gradient(90deg,var(--accent),var(--companion))';
  const mix=Math.min(24,Math.max(6,Number(variant.selectorMix)||10));
  const ambient=config.documentLoadAmbientVariation||FALLBACK_THEME.publicExperience.documentLoadAmbientVariation||{};
  const ambientVariants=ambient.variants||[];
  const ambientVariant=ambientVariants.length?ambientVariants[(DOCUMENT_LOAD_SEED+seed+seasonOffset)%ambientVariants.length]:{id:'mist-1',backgroundMix:2};
  const maxBackgroundMix=Math.min(6,Math.max(1,Number(ambient.maxBackgroundMixPercent)||6));
  const backgroundMix=Math.min(maxBackgroundMix,Math.max(1,Number(ambientVariant.backgroundMix)||2));
  return {
    enabled:true,
    mode:config.rotation||'weekly-deterministic',
    timezone:config.timezone||'Asia/Seoul',
    dateKey:date.key,
    cycleKey:`${date.year}-w${cycleIndex}`,
    ambientCycleKey:`load-${DOCUMENT_LOAD_SEED.toString(36)}`,
    season,
    motif,
    companion,
    variant:variant.id||'quiet',
    ambientVariant:ambientVariant.id||'mist-1',
    rail,
    railOpacity:Math.min(1,Math.max(.45,Number(variant.railOpacity)||.72)),
    backgroundMix,
    backgroundTint:'color-mix(in srgb,var(--ekodi-public-accent) 55%,var(--ekodi-public-companion))',
    selectorBackground:`linear-gradient(145deg,color-mix(in srgb,var(--accent) ${mix}%,#071522),rgba(7,21,34,.96))`,
    selectorBorder:`color-mix(in srgb,var(--accent) ${Math.min(42,mix+18)}%,#24425e)`,
    selectorShadow:`0 10px 30px rgba(0,0,0,.28),0 0 24px color-mix(in srgb,var(--accent) ${Math.min(28,mix+6)}%,transparent)`
  };
}
function resolvedTheme(){
  const workspace={...FALLBACK_THEME.workspace,...theme.workspace};
  const identity=serviceTheme();
  const transition=isDynamicSurface()?transitionVariant():null;
  const publicExperience=publicVariant();
  return {
    version:theme.version||2,
    surface,
    dynamic:Boolean(transition||publicExperience),
    serviceId:service?.id||explicitService||'',
    identity:identity.identity||'',
    accent:identity.accent||workspace.focus,
    companion:publicExperience?.companion||identity.accent||workspace.focus,
    ambientBackground:transition?.ambientBackground||workspace.background,
    variant:publicExperience?`public-${publicExperience.variant}`:(transition?.id||'stable-workspace'),
    publicExperience,
    tokens:workspace
  };
}
function applyHostTokens(){
  const value=resolvedTheme();
  const html=document.documentElement;
  html.dataset.ekodiShell='v2';
  html.dataset.ekodiShellSurface=value.surface;
  html.dataset.ekodiShellDynamic=value.dynamic?'true':'false';
  html.style.setProperty('--ekodi-shell-bg',value.tokens.background);
  html.style.setProperty('--ekodi-shell-surface',value.tokens.surface);
  html.style.setProperty('--ekodi-shell-surface-raised',value.tokens.surfaceRaised);
  html.style.setProperty('--ekodi-shell-border',value.tokens.border);
  html.style.setProperty('--ekodi-shell-text',value.tokens.text);
  html.style.setProperty('--ekodi-shell-muted',value.tokens.muted);
  html.style.setProperty('--ekodi-shell-focus',value.tokens.focus);
  html.style.setProperty('--ekodi-shell-accent',value.accent);
  html.style.setProperty('--ekodi-shell-radius',value.tokens.radius);
  html.style.setProperty('--ekodi-shell-ambient',value.ambientBackground);
  html.style.setProperty('--ekodi-public-accent',value.accent);
  html.style.setProperty('--ekodi-public-companion',value.companion);
  if(value.publicExperience){
    html.dataset.ekodiShellSeason=value.publicExperience.season;
    html.dataset.ekodiShellPublicCycle=value.publicExperience.cycleKey;
    html.dataset.ekodiShellPublicMotif=value.publicExperience.motif;
    html.style.setProperty('--ekodi-public-rail',value.publicExperience.rail);
    html.style.setProperty('--ekodi-public-background-tint',value.publicExperience.backgroundTint);
    html.style.setProperty('--ekodi-public-background-mix',String(value.publicExperience.backgroundMix));
    window.dispatchEvent(new CustomEvent('ekodi:public-experience',{detail:{...value.publicExperience,serviceId:value.serviceId,accent:value.accent}}));
  }else{
    delete html.dataset.ekodiShellSeason;
    delete html.dataset.ekodiShellPublicCycle;
    delete html.dataset.ekodiShellPublicMotif;
    html.style.removeProperty('--ekodi-public-rail');
    html.style.removeProperty('--ekodi-public-background-tint');
    html.style.removeProperty('--ekodi-public-background-mix');
  }
  html.dataset.ekodiVisualState='ready';
  window.dispatchEvent(new CustomEvent('ekodi:shell-theme',{detail:value}));
  return value;
}
function mergeContext(next={}){
  const workspaceKey=safeWorkspace(next.workspaceKey??next.workspace_key??state.workspaceKey);
  state={...state,workspaceKey,workspaceName:String(next.workspaceName??next.workspace_name??state.workspaceName??'').trim().slice(0,120),role:String(next.role??state.role??'').trim().slice(0,80),personName:String(next.personName??next.person_name??state.personName??'').trim().slice(0,120),tenantId:String(next.tenantId??next.tenant_id??state.tenantId??'').trim().slice(0,120),storeId:String(next.storeId??next.store_id??state.storeId??'').trim().slice(0,120)};
  if(!state.workspaceName&&state.workspaceKey)state.workspaceName=inferredWorkspaceName(state.workspaceKey);
  writeStored();render();
  window.dispatchEvent(new CustomEvent('ekodi:shell-context',{detail:{...state,serviceId:service?.id||''}}));
  return {...state};
}
function setSurface(next){surface=normalizeSurface(next);applyHostTokens();render();reconcileMemberGate();return resolvedTheme();}
function currentReturn(){const u=new URL(location.href);u.hash='';return u.href;}
function myUrl(){const u=new URL(MY);u.searchParams.set('return_to',currentReturn());return u.href;}

function memberPolicy(){return service?.userAccessPolicy||null;}
function guestPublicException(){const p=location.pathname.toLowerCase();return p==='/health'||p.startsWith('/health/')||p.startsWith('/api/')||p.includes('callback')||/(?:^|\/)(?:privacy|terms|legal|policy)(?:[.\/-]|$)/.test(p);}
function canonicalPublicUserSurface(){const host=location.hostname.toLowerCase(),path=location.pathname.toLowerCase();if(host!=='ekodi.kr')return false;if(path==='/my'||path.startsWith('/my/')||path==='/admin'||path.startsWith('/admin/')||path==='/auth'||path.startsWith('/auth/')||path==='/api'||path.startsWith('/api/')||path==='/mcp'||path.startsWith('/mcp/')||path==='/webhooks'||path.startsWith('/webhooks/')||path==='/health'||path.startsWith('/health/')||path.startsWith('/w/'))return false;return true;}
function memberGateApplies(){if(isPublicSurface()||canonicalPublicUserSurface())return false;const p=memberPolicy();const explicitWorkspace=location.pathname.toLowerCase().startsWith('/w/')||new URLSearchParams(location.search).has('workspace');return Boolean(memberGateMode!=='service-owned'&&p&&p.guestMode==='guide-only'&&p.minimumTier==='free'&&!guestPublicException()&&surface==='workspace'&&explicitWorkspace);}
function handoffPending(){try{return new URLSearchParams(location.hash.startsWith('#')?location.hash.slice(1):'').has('ekodi_token');}catch{return false;}}
function localMemberSession(){
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)||'';if(!/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(key))continue;let parsed;try{parsed=JSON.parse(localStorage.getItem(key)||'null');}catch{continue;}const s=parsed?.currentSession||parsed?.session||parsed;const token=String(s?.access_token||'');const user=s?.user;const exp=Number(s?.expires_at||0);if(token&&user?.id&&(!exp||exp*1000>Date.now()-60000))return true;}}catch{}return false;
}
function memberLoginUrl(){const u=new URL(AUTH);u.searchParams.set('site',service?.id||explicitService||'portal');u.searchParams.set('return_to',currentReturn());return u.href;}
function workspaceUiAvailable(){return localMemberSession()&&!handoffPending();}
function syncWorkspaceUiVisibility(){
  const available=workspaceUiAvailable();
  document.documentElement.dataset.ekodiWorkspaceSelector=available?'member':'hidden';
  if(!root)return available;
  const button=root.querySelector('.pill');
  if(button){button.hidden=!available;button.setAttribute('aria-hidden',available?'false':'true');}
  if(!available&&panel){panel.hidden=true;button?.setAttribute('aria-expanded','false');}
  return available;
}
const CAPABILITY_LABELS=Object.freeze({marketing:'마케팅',content:'콘텐츠 제작',publishing:'출판',analytics:'성과 분석',community:'커뮤니티',groups:'그룹',messages:'메시지',events:'일정·행사',scripture:'성경',conversation:'대화',reflection:'묵상',business:'사업 운영',operations:'운영 관리',dashboard:'대시보드',jobs:'일자리',talent:'인재',recruiting:'채용',creator:'창작',writing:'글쓰기',media:'미디어',books:'도서',catalog:'목록',storefront:'서점',commerce:'상거래',research:'연구',projects:'프로젝트',knowledge:'지식',social:'소셜',channels:'채널',messaging:'메신저',energy:'에너지',investment:'투자 분석',payments:'결제',education:'교육',courses:'과정',learning:'학습',files:'파일',collaboration:'협업'});
function capabilitySummary(){const labels=(service?.capabilities||[]).slice(0,4).map(value=>CAPABILITY_LABELS[value]||String(value).replace(/-/g,' '));return labels.length?`${labels.join(' · ')} 기능을 제공합니다.`:'EKODI 공통서비스입니다.';}
function clearMemberGate(){if(memberGateRoot){memberGateRoot.remove();memberGateRoot=null;}if(memberGateOwnedInert&&document.body){document.body.inert=false;memberGateOwnedInert=false;}}
function renderMemberGate(mode='guest'){
  if(memberGateRoot?.dataset?.mode===mode)return;clearMemberGate();if(document.body&&!document.body.inert){document.body.inert=true;memberGateOwnedInert=true;}
  const host=document.createElement('div');host.dataset.ekodiMemberGate='v1';host.dataset.mode=mode;host.style.cssText='position:fixed;inset:0;z-index:2147482850;display:grid;place-items:center;padding:24px;background:#071522;font-family:Inter,"Noto Sans KR",system-ui,sans-serif;color:#f4f7fb';
  const shadow=host.attachShadow({mode:'open'});const wrap=document.createElement('section');wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label',String(service?.name||'EKODI')+' 회원 안내');
  wrap.innerHTML='<style>*{box-sizing:border-box}.card{width:min(620px,100%);border:1px solid #24425e;border-radius:24px;padding:30px;background:#0b1d2e;box-shadow:0 28px 80px rgba(0,0,0,.42)}.eyebrow{font-size:12px;font-weight:850;letter-spacing:.14em;color:#8ec8ff}.card h1{margin:10px 0 12px;font-size:clamp(30px,7vw,48px);line-height:1.05}.card p{margin:0;color:#b6c5d3;line-height:1.75}.features{margin-top:14px;color:#dce8f2;font-size:14px;font-weight:750}.note{margin-top:18px;padding:14px 16px;border-radius:14px;background:#10263a;color:#dce8f2;font-size:14px}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 18px;border-radius:12px;text-decoration:none;font-weight:850}.primary{background:#f4f7fb;color:#071522}.secondary{border:1px solid #31506e;color:#dce8f2}.small{margin-top:18px;color:#8296aa;font-size:12px}@media(max-width:560px){.card{padding:24px 20px}.actions{display:grid}.actions a{width:100%}}</style><div class="card"><div class="eyebrow">EKODI COMMON SERVICE</div><h1></h1><p></p><div class="features"></div><div class="note"></div><div class="actions"></div><div class="small">공개는 안내까지, 이용은 무료회원부터.</div></div>';

  wrap.querySelector('h1').textContent=service?.name||'EKODI';wrap.querySelector('p').textContent='이 공통서비스의 실제 기능과 콘텐츠는 로그인한 EKODI 무료회원 이상에게 제공합니다.';
  wrap.querySelector('.features').textContent=capabilitySummary();
  wrap.querySelector('.note').textContent=mode==='handoff'?'Google 인증을 서비스에 연결하고 있습니다.':'로그인 전에는 서비스 기본 안내만 제공되며 실제 작업공간과 개인 데이터는 로그인 후 열립니다.';
  const actions=wrap.querySelector('.actions');if(mode==='handoff'){const span=document.createElement('span');span.textContent='인증 연결 중…';span.className='primary';span.style.cssText='display:inline-flex;align-items:center;min-height:46px;padding:0 18px;border-radius:12px;font-weight:850';actions.append(span);}else{const login=document.createElement('a');login.href=memberLoginUrl();login.className='primary';login.textContent='Google로 무료 시작';const info=document.createElement('a');info.href='https://ekodi.kr/#start';info.className='secondary';info.textContent='서비스 안내';actions.append(login,info);}
  shadow.append(wrap);document.documentElement.append(host);memberGateRoot=host;
}
function reconcileMemberGate(){syncWorkspaceUiVisibility();if(!memberGateApplies()){clearMemberGate();document.documentElement.dataset.ekodiMemberAccess='not-applicable';return;}if(localMemberSession()){clearMemberGate();document.documentElement.dataset.ekodiMemberAccess='member';return;}const mode=handoffPending()?'handoff':'guest';document.documentElement.dataset.ekodiMemberAccess=mode;renderMemberGate(mode);}
function startMemberGate(){reconcileMemberGate();if(memberGateTimer)clearInterval(memberGateTimer);memberGateTimer=setInterval(reconcileMemberGate,2000);window.addEventListener('storage',reconcileMemberGate);window.addEventListener('focus',reconcileMemberGate);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reconcileMemberGate();});window.addEventListener('ekodi:auth-state',reconcileMemberGate);}

function serviceUrl(target){
  if(!target?.url)return MY;
  if(target.id==='my')return myUrl();
  if(!target.sso)return target.url;
  const auth=new URL(AUTH);auth.searchParams.set('site',target.id);auth.searchParams.set('return_to',target.url);
  if(state.workspaceKey&&target.targetable)auth.searchParams.set('workspace',state.workspaceKey);
  return auth.href;
}
function navigate(target){const found=typeof target==='string'?manifest?.services?.find(s=>s.id===target):target;if(found)location.assign(serviceUrl(found));}
function el(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
function render(){
  if(!root||!service)return;
  const themeValue=resolvedTheme();
  const publicMode=isPublicSurface();
  const name=root.querySelector('[data-space]');
  if(name)name.textContent=publicMode?service.name:(state.workspaceName||inferredWorkspaceName(state.workspaceKey));
  const role=root.querySelector('[data-role]');
  if(role){
    role.textContent=publicMode?'EKODI 다음 행동':(state.role||service.shortName||service.name);
    role.hidden=!role.textContent;
  }
  const person=root.querySelector('[data-person]');
  if(person){
    person.textContent=publicMode?'':(state.personName||'');
    person.hidden=!person.textContent;
  }
  const contextHint=root.querySelector('[data-context-hint]');
  if(contextHint)contextHint.textContent=publicMode?'EKODI · 필요한 일 → 추천 → 선택':'EKODI · 사람 → 공간 → 기능';
  const wrap=root.querySelector('.wrap');
  if(wrap){
    wrap.style.setProperty('--accent',themeValue.accent);
    wrap.style.setProperty('--companion',themeValue.companion);
    wrap.style.setProperty('--selector-bg',themeValue.publicExperience?.selectorBackground||'rgba(7,21,34,.94)');
    wrap.style.setProperty('--selector-border',themeValue.publicExperience?.selectorBorder||'#24425e');
    wrap.style.setProperty('--selector-shadow',themeValue.publicExperience?.selectorShadow||'0 10px 30px rgba(0,0,0,.28)');
    wrap.style.setProperty('--public-rail',themeValue.publicExperience?.rail||'none');
    wrap.style.setProperty('--rail-opacity',String(themeValue.publicExperience?.railOpacity||0));
  }
  const rail=root.querySelector('.public-rail');
  if(rail)rail.hidden=!publicMode;
  syncWorkspaceUiVisibility();
}
const INTENT_PRESETS=Object.freeze([
  {label:'공동체 · 사역',query:'교회 예배 말씀 묵상 공동체 모임 기도 사역',preferred:['church','bible','community']},
  {label:'일 · 사업',query:'사업 경영 마케팅 홍보 일 프로젝트 채용',preferred:['marketing','management','work','business','biz']},
  {label:'콘텐츠 · 지식',query:'콘텐츠 글 출판 책 연구 소셜 창작',preferred:['author','publishing','lab','social','books']},
]);
function suggestionWords(value){return String(value||'').toLowerCase().split(/[\s,./·]+/).map(v=>v.trim()).filter(v=>v.length>1);}
function suggestedServices(query='',preferred=[]){
  const words=suggestionWords(query);const preferredRank=new Map(preferred.map((id,index)=>[id,Math.max(2,18-index*3)]));
  const currentCaps=new Set(service?.capabilities||[]);
  return (manifest?.services||[]).filter(item=>item.state!=='planned'&&item.id!==service?.id&&item.id!=='my').map(item=>{
    const text=`${item.id} ${item.name} ${item.shortName||''} ${(item.capabilities||[]).join(' ')} ${item.group||''}`.toLowerCase();
    let score=preferredRank.get(item.id)||0;if(item.group&&item.group===service?.group)score+=4;
    for(const capability of item.capabilities||[])if(currentCaps.has(capability))score+=2;
    for(const word of words)if(text.includes(word))score+=5;
    return {item,score};
  }).sort((a,b)=>b.score-a.score||(a.item.order||999)-(b.item.order||999)).slice(0,3).map(entry=>entry.item);
}
function renderSuggestionRows(container,query='',preferred=[]){
  container.replaceChildren();for(const item of suggestedServices(query,preferred)){
    const row=el('button',undefined,'service');row.type='button';const left=el('span');left.append(el('b',item.shortName||item.name));
    const hint=el('small',(item.capabilities||[]).slice(0,2).map(value=>CAPABILITY_LABELS[value]||value).join(' · '));row.append(left,hint);row.addEventListener('click',()=>navigate(item));container.append(row);
  }
}
function closePanel(){if(panel)panel.hidden=true;}
function buildUi(){
  if(hidden||!service||document.querySelector('[data-ekodi-shell-root]'))return;
  const host=document.createElement('div');host.dataset.ekodiShellRoot='2';host.style.cssText='position:fixed;z-index:2147483000;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));font-family:Inter,"Noto Sans KR",system-ui,sans-serif';
  const shadow=host.attachShadow({mode:'open'});
  const style=document.createElement('style');style.textContent=`:host{all:initial}.wrap{--accent:#8ec8ff;--companion:#b5a2ff;--selector-bg:rgba(7,21,34,.94);--selector-border:#24425e;--selector-shadow:0 10px 30px rgba(0,0,0,.28);--public-rail:none;--rail-opacity:0;position:relative;font-family:Inter,"Noto Sans KR",system-ui,sans-serif;color:#f4f7fb}.public-rail{position:fixed;z-index:2147482999;left:0;right:0;top:0;height:max(3px,env(safe-area-inset-top));min-height:3px;background:var(--public-rail);opacity:var(--rail-opacity);pointer-events:none}.public-rail[hidden]{display:none}.pill{display:flex;align-items:center;gap:8px;border:1px solid var(--selector-border);background:var(--selector-bg);backdrop-filter:blur(16px);box-shadow:var(--selector-shadow);border-radius:999px;padding:7px 9px 7px 11px;color:#f4f7fb;cursor:pointer;max-width:min(360px,calc(100vw - 24px));min-height:42px}.pill[hidden]{display:none!important}.pill:focus-visible,.action:focus-visible,.service:focus-visible,.footer a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.dot{width:8px;height:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent);flex:0 0 auto}.labels{min-width:0;text-align:left}.space{display:block;font-size:12px;font-weight:850;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:250px}.sub{display:flex;gap:6px;align-items:center;font-size:9px;color:#9fb1c3;margin-top:2px;white-space:nowrap}.chev{font-size:10px;color:#9fb1c3}.panel{position:absolute;right:0;top:calc(100% + 8px);width:min(326px,calc(100vw - 24px));max-height:min(72vh,560px);overflow:auto;background:#0b1d2e;border:1px solid color-mix(in srgb,var(--accent) 22%,#24425e);box-shadow:0 20px 56px rgba(0,0,0,.42);border-radius:16px;padding:10px;color:#f4f7fb}.panel[hidden]{display:none}.head{padding:6px 7px 10px;border-bottom:1px solid #18344d}.head strong{display:block;font-size:13px}.head small{display:block;color:#9fb1c3;font-size:9px;margin-top:3px}.action{width:100%;display:flex;justify-content:space-between;align-items:center;gap:10px;border:1px solid #23445f;background:#10263a;border-radius:11px;padding:10px;margin-top:9px;text-align:left;cursor:pointer;color:#f4f7fb;font-size:10px;font-weight:800}.services{display:grid;gap:3px;margin-top:8px}.service{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;border:0;background:transparent;border-radius:10px;padding:9px;cursor:pointer;text-align:left;color:#eaf0f6}.service:hover{background:#10263a}.service b{font-size:10px}.service small{font-size:8px;color:#91a6ba}.current{background:#10263a;box-shadow:inset 2px 0 0 var(--accent)}.footer{display:flex;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid #18344d}.footer a{flex:1;text-decoration:none;color:#dce7f0;background:#10263a;border-radius:9px;padding:8px;text-align:center;font-size:9px;font-weight:800}@media(max-width:560px){.pill{max-width:230px}.panel{width:min(304px,calc(100vw - 20px))}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important;animation:none!important}}`;
  const wrap=el('div',undefined,'wrap');
  const rail=el('div',undefined,'public-rail');rail.hidden=true;rail.setAttribute('aria-hidden','true');wrap.append(rail);
  const button=el('button',undefined,'pill');button.type='button';button.setAttribute('aria-label','EKODI 현재 공간과 다음 행동 열기');button.setAttribute('aria-expanded','false');
  button.append(el('span','', 'dot'));
  const labels=el('span',undefined,'labels');const space=el('span','공간 선택','space');space.dataset.space='1';const sub=el('span',undefined,'sub');const person=el('span','',undefined);person.dataset.person='1';const role=el('span',service.shortName||service.name);role.dataset.role='1';sub.append(person,role);labels.append(space,sub);button.append(labels,el('span','▾','chev'));
  panel=el('div',undefined,'panel');panel.hidden=true;
  const head=el('div',undefined,'head');const contextHint=el('small','EKODI · 필요한 일 → 추천 → 선택');contextHint.dataset.contextHint='1';head.append(el('strong',service.name),contextHint);panel.append(head);
  const switcher=el('button',undefined,'action');switcher.type='button';switcher.append(el('span','내 공간 · My EKODI'),el('span','→'));switcher.addEventListener('click',()=>location.assign(myUrl()));panel.append(switcher);
  const prompt=el('small','원하는 일을 고르거나 적어보세요');prompt.style.cssText='display:block;margin:10px 7px 3px;color:#9fb1c3;font-size:9px';panel.append(prompt);
  const quick=el('div',undefined,'services');
  for(const intent of INTENT_PRESETS){const row=el('button',undefined,'service');row.type='button';row.append(el('b',intent.label),el('small','추천 3개'));row.addEventListener('click',()=>{input.value=intent.label;renderSuggestionRows(suggestions,intent.query,intent.preferred);});quick.append(row);}panel.append(quick);
  const form=document.createElement('form');form.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;margin-top:9px';form.setAttribute('role','search');
  const input=document.createElement('input');input.type='search';input.autocomplete='off';input.placeholder='무엇을 하시나요?';input.setAttribute('aria-label','하고 싶은 일 입력');input.style.cssText='min-width:0;height:38px;padding:0 10px;border:1px solid #23445f;border-radius:10px;background:#071522;color:#f4f7fb;font:700 10px Inter,"Noto Sans KR",system-ui,sans-serif;outline:none';
  const search=el('button','찾기','action');search.type='submit';search.style.cssText='width:auto;margin:0;padding:0 12px;justify-content:center';form.append(input,search);panel.append(form);
  const suggestions=el('div',undefined,'services');suggestions.setAttribute('aria-live','polite');panel.append(suggestions);renderSuggestionRows(suggestions);
  form.addEventListener('submit',event=>{event.preventDefault();const query=input.value.trim();if(!query){input.focus();return;}renderSuggestionRows(suggestions,query);});
  const catalog=document.createElement('details');catalog.style.cssText='margin-top:8px;padding-top:8px;border-top:1px solid #18344d';const summary=document.createElement('summary');summary.textContent='모든 서비스 보기';summary.style.cssText='cursor:pointer;padding:6px 7px;color:#9fb1c3;font-size:9px;font-weight:800';catalog.append(summary);
  const allServices=el('div',undefined,'services');for(const item of (manifest.services||[]).filter(s=>s.state!=='planned'&&s.id!=='my'&&!s.selectorHidden).sort((a,b)=>(a.order||999)-(b.order||999))){const row=el('button',undefined,`service${item.id===service.id?' current':''}`);row.type='button';const left=el('span');left.append(el('b',item.shortName||item.name));const hint=el('small',item.id===service.id?'현재 서비스':(item.capabilities||[]).slice(0,2).map(value=>CAPABILITY_LABELS[value]||value).join(' · '));row.append(left,hint);row.addEventListener('click',()=>navigate(item));allServices.append(row);}catalog.append(allServices);panel.append(catalog);
  const footer=el('div',undefined,'footer');const my=el('a','My EKODI');my.href=myUrl();const rootLink=el('a','EKODI');rootLink.href='https://ekodi.kr/';footer.append(my,rootLink);panel.append(footer);
  button.addEventListener('click',()=>{panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',panel.hidden?'false':'true');});
  document.addEventListener('click',event=>{if(!event.composedPath().includes(host)){closePanel();button.setAttribute('aria-expanded','false');}},{capture:true});
  wrap.append(button,panel);shadow.append(style,wrap);document.documentElement.append(host);root=shadow;render();
}
function refreshThemeCycle(){if(!service)return;applyHostTokens();render();}

function applyProgressiveHomeFocus(){
  if(document.documentElement.dataset.ekodiProgressiveHome==='off')return;
  if(!service){document.documentElement.dataset.ekodiVisualState='ready';return;}
  const requested=document.documentElement.dataset.ekodiHomeFocusRequest==='v1';
  if(!requested&&(surface!=='public'||['church','ekodi'].includes(service.id)))return;
  if(requested&&(service.id==='church'||!['public','workspace'].includes(surface)))return;
  let canonicalPublic=false;
  if(!requested){
    try{
      const home=new URL(service.url);const clean=value=>(value.replace(/\/+$/,'')||'/').toLowerCase();
      canonicalPublic=location.hostname.toLowerCase()===home.hostname.toLowerCase()&&clean(location.pathname)===clean(home.pathname);
    }catch{}
  }
  if(!requested&&!canonicalPublic)return;
  const run=()=>{
    if(document.documentElement.dataset.ekodiProgressiveHomeApplied==='v1'||document.querySelector('[data-ekodi-progressive-reveal="v1"]'))return;
    const main=document.querySelector('[data-ekodi-user-canvas],main,[role="main"]');
    if(!main)return;
    const direct=[...main.children].filter(node=>node.matches?.('section,article,aside,.section,.panel,.content-section,[data-section]'));
    const candidates=direct.length>=3?direct:[...main.querySelectorAll(':scope > div > section,:scope > div > article,:scope > div > .section,:scope > div > .panel')].slice(0,12);
    const operator=/(owner|admin|manager|representative|pastor|director|대표|관리|목사|소장)/i.test(String(state.role||''));
    const mobile=matchMedia('(max-width:640px)').matches;
    const visibleCount=mobile?(operator?2:1):2;
    if(candidates.length<=visibleCount)return;
    document.documentElement.dataset.ekodiProgressiveHomeApplied='v1';
    document.documentElement.dataset.ekodiHomeFocus='v1';
    document.documentElement.dataset.ekodiHomeFocusDensity=visibleCount===1?'focused':'balanced';
    const defaultHidden=candidates.slice(2);
    const hidden=visibleCount===2?defaultHidden:candidates.slice(visibleCount);
    hidden.forEach((node,index)=>{node.dataset.ekodiProgressiveHidden='1';node.hidden=true;if(!node.id)node.id=`ekodi-home-secondary-${index+1}`;});
    const toggle=document.createElement('button');
    toggle.type='button';toggle.dataset.ekodiProgressiveReveal='v1';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',hidden.map(node=>node.id).join(' '));
    const labels=()=>/^ko/i.test(document.documentElement.lang||'ko')?['더보기','간단히']:['More','Less'];
    const sync=expanded=>{hidden.forEach(node=>{node.hidden=!expanded;});toggle.setAttribute('aria-expanded',expanded?'true':'false');toggle.textContent=labels()[expanded?1:0];};
    const hashTarget=()=>{if(!location.hash)return null;try{return document.getElementById(decodeURIComponent(location.hash.slice(1)));}catch{return null;}};
    const revealHashTarget=()=>{const target=hashTarget();if(target&&hidden.some(node=>node===target||node.contains(target)))sync(true);};
    toggle.addEventListener('click',()=>sync(toggle.getAttribute('aria-expanded')!=='true'));
    window.addEventListener('hashchange',revealHashTarget);
    sync(false);revealHashTarget();candidates[visibleCount-1].after(toggle);
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else queueMicrotask(run);
}

function startCycleRefresh(){
  if(cycleTimer)clearInterval(cycleTimer);
  const minutes=Math.max(15,Number(theme.publicExperience?.refreshMinutes)||60);
  cycleTimer=setInterval(refreshThemeCycle,minutes*60000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshThemeCycle();});
}
async function fetchJson(url){const response=await fetch(url,{mode:'cors'});if(!response.ok)throw new Error(`${new URL(url).pathname}_${response.status}`);return response.json();}
// Site-wide activity-time points for signed-in members (owner policy
// 2026-12-04). Server-measured and server-gated; a site without an enabled
// active rule stops the clock on the first reply. Never blocks the page.
// Tenant spaces (e.g. /ekodichurch) are injected as service "space"; the points
// site is the manifest service whose canonical path owns the current page
// (owner report 2026-12-07: 에코디교회 earned 0 P because siteId was "space").
function pointsSiteIdFor(currentService,services,pathname){
  const root='/'+(String(pathname||'/').split('/').filter(Boolean)[0]||'');
  const owner=(services||[]).find(item=>{try{const p=new URL(item.url).pathname.replace(/\/+$/,'');return p.length>1&&p===root;}catch{return false;}});
  if(owner?.id)return owner.id;
  // Owner 2026-12-08 22:17 KST "포인트 대상은 전체로": a tenant space without a
  // manifest service earns on its own points site, named by its path root.
  const slug=root.slice(1).toLowerCase();
  if(currentService?.id==='space')return /^[a-z0-9][a-z0-9_-]{1,63}$/.test(slug)?slug:'';
  return currentService?.id||'';
}
function startPointsPresence(){
  if(!service?.id||service.id==='my'||location.hostname.toLowerCase()!=='ekodi.kr'||!localMemberSession()||handoffPending())return;
  const siteId=pointsSiteIdFor(service,manifest?.services,location.pathname);
  if(!siteId||siteId==='my'||siteId==='space')return;
  import('/points-presence.js').then(m=>m.startPresence({siteId})).catch(()=>{});
}
// 에코디 소식지 모듈: 사이트 안에 '소식지'(공개)·'내 소식지 설정'(마이페이지)·'소식지 관리'(관리자) 링크를 단다.
// 어느 사이트가 소식지를 쓰는지는 /sosik/embed.js 가 사이트 목록으로 판단하고, 등록되지 않은 사이트에서는 아무 일도 하지 않는다.
function startNewsletterLink(){
  if(location.hostname.toLowerCase()!=='ekodi.kr')return;
  const seg=(location.pathname.split('/')[1]||'').toLowerCase();
  if(!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(seg)||seg==='sosik'||document.querySelector('script[data-ekodi-newsletter-embed]'))return;
  const s=document.createElement('script');s.src='/sosik/embed.js';s.defer=true;s.setAttribute('data-ekodi-newsletter-embed','v1');document.head.append(s);
}
async function boot(){
  // Both files are public and independent. Start together so the first render
  // does not wait for one network round-trip before requesting the other.
  // Their HTTP cache lifetimes are owned by the Shell Worker.
  const [manifestResult,themeResult]=await Promise.allSettled([
    fetchJson(MANIFEST_URL),
    fetchJson(THEME_URL),
  ]);
  if(manifestResult.status!=='fulfilled'){
    console.warn('EKODI Shell manifest unavailable',manifestResult.reason);
    document.documentElement.dataset.ekodiVisualState='ready';
    return;
  }
  manifest=manifestResult.value;
  if(themeResult.status==='fulfilled'){
    const remoteTheme=themeResult.value;
    if(remoteTheme&&typeof remoteTheme==='object')theme={...FALLBACK_THEME,...remoteTheme,workspace:{...FALLBACK_THEME.workspace,...remoteTheme.workspace},rules:{...FALLBACK_THEME.rules,...remoteTheme.rules},publicExperience:{...FALLBACK_THEME.publicExperience,...remoteTheme.publicExperience,motifs:{...FALLBACK_THEME.publicExperience.motifs,...remoteTheme.publicExperience?.motifs}},services:{...FALLBACK_THEME.services,...remoteTheme.services}};
  }else console.warn('EKODI Shell theme fallback active',themeResult.reason);
  const host=location.hostname.toLowerCase();
  service=manifest.services.find(item=>item.id===explicitService)||manifest.services.find(item=>{try{return new URL(item.url).hostname===host;}catch{return false;}})||null;
  if(!service)return;
  startMemberGate();
  const stored=readStored(service.id);state={...state,...stored};
  if(handedWorkspace)state.workspaceKey=safeWorkspace(handedWorkspace);
  if(handedTenant)state.tenantId=handedTenant.slice(0,120);
  if(handedStore)state.storeId=handedStore.slice(0,120);
  if(!state.workspaceName&&state.workspaceKey)state.workspaceName=inferredWorkspaceName(state.workspaceKey);
  writeStored();applyHostTokens();buildUi();applyProgressiveHomeFocus();startCycleRefresh();queueMicrotask(sendTrafficBeacon);queueMicrotask(startPointsPresence);queueMicrotask(startNewsletterLink);
}
window.EKODIShell={
  setContext:mergeContext,
  getContext:()=>({...state,serviceId:service?.id||explicitService||''}),
  getTheme:resolvedTheme,
  setSurface,
  navigate,
  open:()=>{if(panel&&workspaceUiAvailable())panel.hidden=false;},
  close:closePanel,
  myUrl
};
// AUTH-RETURN-CONTINUITY-001 v1.27.3: every login link returns to the exact pre-login page.
// A central /auth link without return_to is stamped with the current page before navigation.
function stampLoginReturn(event){try{const a=event.target?.closest?.('a[href]');if(!a)return;const u=new URL(a.getAttribute('href'),location.href);if(u.origin!==new URL(AUTH).origin||!(u.pathname==='/auth'||u.pathname==='/auth/'))return;if(u.searchParams.get('return_to')||u.searchParams.get('returnTo'))return;u.searchParams.set('return_to',currentReturn());a.href=u.href;}catch{}}
document.addEventListener('click',stampLoginReturn,true);
window.addEventListener('ekodi:context-change',event=>mergeContext(event.detail||{}));
window.addEventListener('ekodi:surface-change',event=>setSurface(event.detail?.surface||event.detail||'workspace'));
// AUTH-UNUSED-HANDOFF-ERASE-20261231: a page that never consumes the one-time login value kept it in the
// address bar (seen on /mnubiz), where a copied link could carry it. Pages that do consume it read it while
// loading; whatever is still there 15 s after load is unused, so remove only those fields.
function eraseUnusedLoginHandoff(){
  try{
    const hash=new URLSearchParams(location.hash.replace(/^#/,''));
    if(!hash.has('ekodi_token'))return false;
    hash.delete('ekodi_token');hash.delete('ekodi_type');
    const rest=hash.toString();
    history.replaceState(history.state,'',location.pathname+location.search+(rest?'#'+rest:''));
    return true;
  }catch{return false;}
}
function scheduleHandoffErase(done){
  if(window.__EKODI_HANDOFF_ERASE_SCHEDULED||!location.hash.includes('ekodi_token='))return;
  window.__EKODI_HANDOFF_ERASE_SCHEDULED=true;
  const start=()=>setTimeout(()=>{if(eraseUnusedLoginHandoff())done?.();},15000);
  if(document.readyState==='complete')start();else window.addEventListener('load',start,{once:true});
}
scheduleHandoffErase(()=>{syncWorkspaceUiVisibility();});
void boot();
})();
