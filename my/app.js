import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { applyPreferenceAction, buildPersonalizedServiceView, normalizePreference, normalizeSignal } from './progressive-personalization.js';
import { createEkodiActivityTracker } from './points-active-client.js';

const cfg=window.EKODI_MY_CONFIG||{};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
function enforceMyVisualIsolation(){
 document.querySelectorAll('.ekodi-main-ekodian').forEach(node=>node.remove());
}
window.addEventListener('ekodi:user-character-ready',enforceMyVisualIsolation);

const MODES={writer:'Writer',video:'Video',podcast:'Podcast',lecture:'Educator',research:'Research',visual:'Visual',mission:'Mission',ai:'AI Creator'};
const SERVICES=[
 ['church','에코디교회','https://ekodi.kr/ekodichurch'],['biz','에코디비즈','https://ekodi.kr/ekodibiz'],['books','에코디서점','https://ekodi.kr/books'],['author','Creator AI','https://ekodi.kr/author'],['lab','에코디연구소','https://ekodi.kr/ekodilab'],['community','커뮤니티','https://ekodi.kr/community'],['work','에코디워크 · 구인구직','https://ekodi.kr/work'],['social','EKODI Social','https://social.ekodi.kr'],['energy','Energy AI','https://energy.ekodi.kr'],['business','Business OS','https://ekodi.kr/business'],['mall','에코디몰','https://ekodi.kr/ekodimall'],['marketing','Marketing AI','https://ekodi.kr/ekodibiz/marketing-ai']
];
const OPEN_SSO_SITES=new Set(['social','energy']);
// Registered customer-owned entry points are eligible for credential handoff recovery,
// never for an unrequested cross-site navigation.
const SEONAMMEDI_RETURN_ORIGINS=new Set(['https://seonammedi.kr','https://www.seonammedi.kr','https://xn--3e0b8b58jw4co4mnpll3k.kr','https://www.xn--3e0b8b58jw4co4mnpll3k.kr']);
const SSO_SITES=new Set(['church','biz','books','author','lab','community','work','business','mall','marketing','social','energy']);
const TARGETABLE_WORKSPACE_SITES=new Set(['church','biz','books','lab','mall','marketing','social','energy']);
const WORKSPACE_ENTRY_PRIORITY=['biz','marketing','mall','church','books','lab','business','community','work','author','social','energy'];
const authUrl=cfg.authUrl||'https://ekodi.kr/auth/?site=my';
function signedOutLoginUrl(){
 const target=new URL(authUrl,location.origin);
 if(!target.searchParams.has('site'))target.searchParams.set('site','my');
 target.searchParams.set('return_to',location.origin+location.pathname+location.search+location.hash);
 return target.href;
}
function redirectSignedOutToLogin(){
 document.body.dataset.authState='redirect';
 location.replace(signedOutLoginUrl());
}
const enabled=Boolean(cfg.dataEnabled&&cfg.supabaseUrl&&cfg.supabasePublishableKey);
const PROFILE_API=enabled?`${cfg.supabaseUrl}/functions/v1/profile-api`:'';
const sb=enabled?createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
let session=null,items=[],access=new Map(),workspaces=new Map(),filter='all',activeWorkspaceKey='',profile=null,linkedIdentities=[],loginDevices=[],profileError='';
let personalizationPreferences=new Map(),personalizationSignals=[],ephemeralSignals=[],discoveryOpen=false;
window.EKODI_MY_AUTH=Object.freeze({getAccessToken:()=>String(session?.access_token||''),getUserId:()=>String(session?.user?.id||''),isSignedIn:()=>Boolean(session?.access_token)});
// Browser signals are not proof of reading or attending. A user must opt in
// during this page session; both platform DATA_ENABLED and POINTS_ENABLED
// must be explicitly active before the module can contact the point RPC.
const myPointsTracker = cfg.pointsEnabled===true && enabled
  ? createEkodiActivityTracker({supabase:sb,siteId:'my',enabled:true,
      onAward:()=>{const status=$('#activityPointsStatus');if(status)status.textContent='활동포인트 적립 여부는 내 포인트에서 확인할 수 있습니다.';}})
  : null;
function syncMyActivityTracker(){
  const toggle=$('#activityPointsOptIn'),box=$('#activityPointsControls'),status=$('#activityPointsStatus');
  if(!toggle||!box)return;
  const eligible=Boolean(myPointsTracker&&session?.access_token);
  box.hidden=!eligible;
  if(!eligible){myPointsTracker?.stop();toggle.checked=false;return;}
  const active=toggle.checked&&location.hash==='#activity'
    &&document.visibilityState==='visible';
  if(active){
    myPointsTracker.start();
    if(status)status.textContent='활동시간 측정 중 · 실제 적립은 사이트별 서버 정책과 일일 상한에 따릅니다.';
  }else{
    myPointsTracker.stop();
    if(status)status.textContent=toggle.checked
      ? '활동 화면을 벗어나 측정을 중지했습니다.'
      : '기본적으로 측정하지 않습니다. 동의하면 내 활동 탭에서만 측정합니다.';
  }
}
$('#activityPointsOptIn')?.addEventListener('change',syncMyActivityTracker);
document.addEventListener('visibilitychange',syncMyActivityTracker);
window.addEventListener('pagehide',()=>myPointsTracker?.stop());


const ACCESS_CONTEXT_RUNTIME='batched-snapshot-no-fanout-v3';
const ACCESS_SNAPSHOT_TTL_MS=5*60*1000;
const accessSnapshotKey=()=>session?.user?.id?`ekodi_my_access_snapshot_v2:${session.user.id}`:'';
function applyAccessPayload(siteKeys,payload){
 const accessBySite=payload?.access&&typeof payload.access==='object'?payload.access:null;
 const workspacesBySite=payload?.workspaces&&typeof payload.workspaces==='object'?payload.workspaces:null;
 if(!accessBySite||!workspacesBySite)return false;
 for(const id of siteKeys){
  access.set(id,accessBySite[id]||{status:'unregistered',plan:'free'});
  const rows=workspacesBySite[id];workspaces.set(id,Array.isArray(rows)?rows:[]);
 }
 return true;
}
function rememberAccessSnapshot(payload){
 const key=accessSnapshotKey();if(!key)return;
 try{sessionStorage.setItem(key,JSON.stringify({savedAt:Date.now(),access:payload.access,workspaces:payload.workspaces}))}catch{}
}
function cachedAccessSnapshot(){
 const key=accessSnapshotKey();if(!key)return null;
 try{const snapshot=JSON.parse(sessionStorage.getItem(key)||'null');if(!snapshot||Date.now()-Number(snapshot.savedAt||0)>ACCESS_SNAPSHOT_TTL_MS)return null;return snapshot}catch{return null}
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const mode=v=>MODES[v]?v:'writer';
const plan=v=>({free:'Free',basic:'Basic',pro:'Pro',enterprise:'Business',standard:'Standard'})[String(v||'free').toLowerCase()]||String(v||'Free');
const paid=v=>['standard','basic','pro','enterprise'].includes(String(v||'').toLowerCase());
const storedWorkspace=()=>{try{return localStorage.getItem('ekodi_my_active_workspace')||''}catch{return''}};
const rememberWorkspace=value=>{try{if(value)localStorage.setItem('ekodi_my_active_workspace',value);else localStorage.removeItem('ekodi_my_active_workspace')}catch{}};
const serviceDefinition=id=>SERVICES.find(([sid])=>sid===id)||null;
const FOCUS_HASHES=new Map([['#recommendations','recommendations'],['#money','money'],['#creator','creator'],['#personal-brand','personal-brand'],['#journey-preview','journey-preview'],['#life-channels','life-channels']]);
const TAB_HASHES=new Map([['#home','home'],['#intent','home'],['#intentPlanText','home'],['#platforms','services'],['#workspaces','services'],['#activity','activity'],['#memberHome','home'],['#account','account'],['#personal-ai','account']]);
const focusSurfaceKey=()=>FOCUS_HASHES.get(location.hash)||'';
const activeTabKey=()=>TAB_HASHES.get(location.hash)||(focusSurfaceKey()?'focus':'home');
function requestedReturnTarget(){
 const raw=new URLSearchParams(location.search).get('return_to');
 if(!raw)return null;
 try{
  const target=new URL(raw);
  if(target.protocol==='https:'&&!target.username&&!target.password&&SEONAMMEDI_RETURN_ORIGINS.has(target.origin))return{id:'seonammedi',url:target.href};
  const service=SERVICES.find(([, ,url])=>new URL(url).origin===target.origin);
  return service?{id:service[0],url:target.href}:null;
 }catch{return null}
}
function discardUnsafeReturnTarget(){
 const params=new URLSearchParams(location.search);
 if(!params.has('return_to')||requestedReturnTarget())return;
 params.delete('return_to');
 const query=params.toString();
 history.replaceState({},document.title,`${location.pathname}${query?`?${query}`:''}${location.hash}`);
}
function misroutedServiceReturn(){
 const raw=new URLSearchParams(location.search).get('return_to');
 const hash=new URLSearchParams(location.hash.slice(1));
 if(!raw||!hash.get('ekodi_token'))return null;
 try{
  const target=new URL(raw);
  const hostname=target.hostname.toLowerCase();
  const trusted=target.protocol==='https:'&&!target.username&&!target.password&&(hostname==='ekodi.kr'||hostname.endsWith('.ekodi.kr')||hostname==='cgma.or.kr'||SEONAMMEDI_RETURN_ORIGINS.has(target.origin));
  if(!trusted)return null;
  if(target.origin==='https://ekodi.kr'&&(target.pathname==='/my'||target.pathname.startsWith('/my/')))return null;
  target.hash=location.hash;
  return target;
 }catch{return null}
}
const MISROUTED_SERVICE_RETURN=misroutedServiceReturn();
if(!MISROUTED_SERVICE_RETURN)discardUnsafeReturnTarget();

async function handoff(){
 if(!sb||!location.hash.startsWith('#'))return;
 const p=new URLSearchParams(location.hash.slice(1)),token=p.get('ekodi_token');
 if(!token)return;
 const {error}=await sb.auth.verifyOtp({token_hash:token,type:p.get('ekodi_type')||'email'});
 history.replaceState({},document.title,`${location.pathname}${location.search}`);
 if(error)throw error;
}
function syncSurfaceState({scroll=false}={}){
 const signedIn=Boolean(session?.access_token),key=signedIn?focusSurfaceKey():'',tab=signedIn?activeTabKey():'home';
 document.body.dataset.authState=signedIn?'member':'guest';
 document.body.dataset.homeMode=signedIn&&key?'focus':'home';
 document.body.dataset.activeTab=tab;
 syncMyActivityTracker();
 // MY-HERO-ALL-TABS (owner request 2026-12-05): the greeting hero stays on top of 홈, 내 서비스
 // and 내 활동 (data-my-tab-also), so those tabs open under the same top screen.
 const tabAlso=section=>(section.dataset.myTabAlso||'').split(/\s+/).filter(Boolean);
 document.querySelectorAll('[data-my-tab-section]').forEach(section=>{section.hidden=signedIn?section.dataset.myTabSection!==tab&&!tabAlso(section).includes(tab):section.dataset.myTabSection!=='home'});
 if(signedIn&&tab==='account')syncAccountTabs();
 if(signedIn&&tab==='services')syncServiceTabs();
 document.querySelectorAll('[data-member-only]').forEach(section=>{section.hidden=!signedIn||(tab!=='home'&&!tabAlso(section).includes(tab))});
 document.querySelectorAll('[data-hero-tab]').forEach(link=>{if(link.dataset.heroTab===tab)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')});
 document.querySelectorAll('[data-home-view]').forEach(button=>button.classList.toggle('is-off-tab',tab!=='home'));
 syncHomePanels();
 document.querySelectorAll('[data-focus-surface]').forEach(section=>{section.hidden=!signedIn||section.dataset.focusSurface!==key});
 document.querySelectorAll('[data-focus-companion]').forEach(section=>{section.hidden=!signedIn||section.dataset.focusCompanion!==key});
 document.querySelectorAll('[data-my-tab-link]').forEach(link=>{
  const selected=link.dataset.myTabLink===tab;
  link.setAttribute('aria-selected',String(selected));
  if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 });
 const context=$('#memberContextLine');if(context)context.hidden=!signedIn;
 const compact=$('#workspaceCompact');if(compact)compact.hidden=!signedIn;
 if(scroll){
  requestAnimationFrame(()=>{
   const hero=$('#memberHero');
   if(!key&&location.hash!=='#intentPlanText'&&hero&&!hero.hidden&&tabAlso(hero).includes(tab)){window.scrollTo({top:0,behavior:'smooth'});return}
   const target=location.hash==='#intentPlanText'?$('#intentPlanText'):(key?document.getElementById(key):document.querySelector(`[data-my-tab-section="${tab}"]:not([hidden])`));
   target?.scrollIntoView({behavior:'smooth',block:'start'});
  });
 }
}
// One-glance layout (2026-11-02): sub-sections are a single row of tab buttons with
// the chosen content right below; the old card menu step is no longer shown.
const ACCOUNT_TABS=['basic','public','character','ai'];
let activeAccountTab='basic';
const PUBLIC_DETAIL_TABS=['profile','identity','sharing','inbox'];
let activePublicDetailTab='profile';
function syncPublicDetailTabs(){
 if(!PUBLIC_DETAIL_TABS.includes(activePublicDetailTab))activePublicDetailTab='profile';
 const selectedPanel=['identity','sharing'].includes(activePublicDetailTab)?'card':activePublicDetailTab;
 document.querySelectorAll('[data-public-tab]').forEach(button=>{
  const selected=button.dataset.publicTab===activePublicDetailTab;
  button.setAttribute('aria-selected',String(selected));
  button.tabIndex=selected?0:-1;
  button.classList.toggle('is-active',selected);
 });
 document.querySelectorAll('[data-public-panel]').forEach(panel=>{
  panel.hidden=activeAccountTab!=='public'||panel.dataset.publicPanel!==selectedPanel;
 });
 document.querySelectorAll('[data-public-card-pane]').forEach(panel=>{
  panel.hidden=activePublicDetailTab!==panel.dataset.publicCardPane;
 });
 const card=document.querySelector('[data-public-panel="card"]');
 if(card)card.setAttribute('aria-labelledby',activePublicDetailTab==='sharing'?'publicTabSharing':'publicTabIdentity');
}
function setPublicDetailTab(tab,{focus=false}={}){
 if(!PUBLIC_DETAIL_TABS.includes(tab))return;
 activePublicDetailTab=tab;
 syncPublicDetailTabs();
 try{sessionStorage.setItem('ekodi_my_public_detail_tab',tab)}catch{}
 if(focus)document.querySelector('[data-public-tab="'+tab+'"]')?.focus();
}
function initPublicDetailTabs(){
 try{const saved=sessionStorage.getItem('ekodi_my_public_detail_tab');if(PUBLIC_DETAIL_TABS.includes(saved))activePublicDetailTab=saved}catch{}
 document.querySelectorAll('[data-public-tab]').forEach(button=>{
  button.addEventListener('click',()=>setPublicDetailTab(button.dataset.publicTab));
  button.addEventListener('keydown',event=>{
   const current=PUBLIC_DETAIL_TABS.indexOf(button.dataset.publicTab);
   const next=event.key==='ArrowRight'?PUBLIC_DETAIL_TABS[(current+1)%PUBLIC_DETAIL_TABS.length]:
    event.key==='ArrowLeft'?PUBLIC_DETAIL_TABS[(current+PUBLIC_DETAIL_TABS.length-1)%PUBLIC_DETAIL_TABS.length]:
    event.key==='Home'?PUBLIC_DETAIL_TABS[0]:event.key==='End'?PUBLIC_DETAIL_TABS[PUBLIC_DETAIL_TABS.length-1]:null;
   if(!next)return;
   event.preventDefault();
   setPublicDetailTab(next,{focus:true});
  });
 });
 syncPublicDetailTabs();
}
function syncAccountTabs(){
 if(!ACCOUNT_TABS.includes(activeAccountTab))activeAccountTab='basic';
 const isMenu=false;
 // Owner request 2026-11-02: the card menu stays in place as the tab row; the chosen
 // section opens directly below it. The separate sub-tab strip is not used.
 document.querySelectorAll('[data-account-menu]').forEach(node=>{node.hidden=false});
 document.querySelectorAll('[data-account-nav]').forEach(node=>{node.hidden=true});
 document.querySelectorAll('[data-account-open]').forEach(button=>{const on=button.dataset.accountOpen===activeAccountTab;button.setAttribute('aria-pressed',String(on));button.classList.toggle('is-active',on)});
 document.querySelectorAll('[data-account-tab]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.accountTab===activeAccountTab)));
 document.querySelectorAll('[data-account-panel]').forEach(panel=>{panel.hidden=isMenu||panel.dataset.accountPanel!==activeAccountTab});
 syncPublicDetailTabs();
}
function setAccountTab(tab){
 if(tab==='security')tab='basic'; // Old stored selection opens account basics.
 if(!ACCOUNT_TABS.includes(tab))tab=activeAccountTab||'basic';
 activeAccountTab=tab;syncAccountTabs();
 try{sessionStorage.setItem('ekodi_my_account_tab',tab)}catch{}
}
function initAccountTabs(){
 try{const saved=sessionStorage.getItem('ekodi_my_account_tab');activeAccountTab=ACCOUNT_TABS.includes(saved)?saved:'basic'}catch{activeAccountTab='basic'}
 // Deep link from site AI / personal AI chooser: #personal-ai opens 내 AI (API key form) directly.
 if(location.hash==='#personal-ai')activeAccountTab='ai';
 document.querySelectorAll('[data-account-tab]').forEach(button=>button.addEventListener('click',()=>setAccountTab(button.dataset.accountTab||'basic')));
 document.querySelectorAll('[data-account-open]').forEach(button=>button.addEventListener('click',()=>setAccountTab(button.dataset.accountOpen||'basic')));
 document.querySelectorAll('[data-account-back]').forEach(button=>button.addEventListener('click',()=>setAccountTab('menu')));
 syncAccountTabs();
}

const SERVICES_TABS=['services','spaces','status'];
let activeServicesTab='services';
function syncServiceTabs(){
 if(!SERVICES_TABS.includes(activeServicesTab))activeServicesTab='services';
 const isMenu=false;
 document.querySelectorAll('[data-services-menu]').forEach(node=>{node.hidden=false});
 document.querySelectorAll('[data-services-nav]').forEach(node=>{node.hidden=true});
 document.querySelectorAll('[data-services-open]').forEach(button=>{const on=button.dataset.servicesOpen===activeServicesTab;button.setAttribute('aria-pressed',String(on));button.classList.toggle('is-active',on)});
 document.querySelectorAll('[data-services-tab]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.servicesTab===activeServicesTab)));
 document.querySelectorAll('[data-services-panel]').forEach(panel=>{panel.hidden=isMenu||panel.dataset.servicesPanel!==activeServicesTab});
}
function setServicesTab(tab){
 if(!SERVICES_TABS.includes(tab))tab=activeServicesTab||'services';
 activeServicesTab=tab;syncServiceTabs();
 try{sessionStorage.setItem('ekodi_my_services_tab',tab)}catch{}
}
function initServiceTabs(){
 activeServicesTab=location.hash==='#workspaces'?'spaces':'services';
 document.querySelectorAll('[data-services-tab]').forEach(button=>button.addEventListener('click',()=>setServicesTab(button.dataset.servicesTab||'services')));
 document.querySelectorAll('[data-services-open]').forEach(button=>button.addEventListener('click',()=>setServicesTab(button.dataset.servicesOpen||'services')));
 document.querySelectorAll('[data-services-back]').forEach(button=>button.addEventListener('click',()=>setServicesTab('menu')));
 syncServiceTabs();
}
let activeHomePanel='intent';
function syncHomePanels(){
 const signedIn=Boolean(session?.access_token),tab=signedIn?activeTabKey():'home';
 document.body.dataset.homePanel=activeHomePanel;
 // body carries data-home-panel as a state marker; it must never be treated as a panel.
 document.querySelectorAll('[data-home-panel]:not(body)').forEach(panel=>{
  if(!signedIn){panel.hidden=panel.id==='memberHome';return}
  panel.hidden=tab!=='home'||panel.dataset.homePanel!==activeHomePanel;
 });
 document.querySelectorAll('[data-home-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.homeView===activeHomePanel)));
}
function setHomePanel(panel,{focus=false}={}){
 if(!['intent','continue'].includes(panel))panel='intent';
 activeHomePanel=panel;
 try{sessionStorage.setItem('ekodi_my_home_panel',panel)}catch{}
 syncHomePanels();
 if(focus)requestAnimationFrame(()=>{
  const target=panel==='intent'?$('#intentPlanText'):$('#memberHome');
  target?.scrollIntoView({behavior:'smooth',block:'center'});
  if(panel==='intent')target?.focus?.();
 });
}
function initHomeWayfinder(){
 try{activeHomePanel=sessionStorage.getItem('ekodi_my_home_panel')||'intent'}catch{activeHomePanel='intent'}
 if(location.hash==='#memberHome')activeHomePanel='continue';
 if(location.hash==='#intent'||location.hash==='#intentPlanText')activeHomePanel='intent';
 document.querySelectorAll('[data-home-view]').forEach(button=>button.addEventListener('click',()=>{
 // From 내 서비스/내 활동 the hero's home buttons first return to the 홈 tab.
 if(activeTabKey()!=='home'){activeHomePanel=['intent','continue'].includes(button.dataset.homeView)?button.dataset.homeView:'intent';try{sessionStorage.setItem('ekodi_my_home_panel',activeHomePanel)}catch{}location.hash='#home';requestAnimationFrame(()=>setHomePanel(activeHomePanel,{focus:true}));return}
 setHomePanel(button.dataset.homeView||'intent',{focus:true});
}));
 syncHomePanels();
}

function recentActivityUi(){
 const host=$('#activityTimeline');if(!host)return;
 if(!session){host.innerHTML='<div class="empty"><strong>로그인하면 최근 활동을 확인할 수 있습니다.</strong></div>';return}
 const rows=[];
 const current=activeWorkspace();
 if(items[0])rows.push({kind:'작업',title:items[0].title||'최근 작업',body:'최근에 수정한 작업을 이어갑니다.',href:'#creator',time:items[0].updated_at||''});
 const signals=[...personalizationSignals,...ephemeralSignals].filter(signal=>signal?.service_id&&knownService(signal.service_id)).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
 const seen=new Set();
 for(const signal of signals){
  if(seen.has(signal.service_id))continue;seen.add(signal.service_id);
  const service=serviceDefinition(signal.service_id);if(!service)continue;
  rows.push({kind:'서비스',title:service[1],body:'최근 사용·관심 신호에서 이어갈 수 있습니다.',href:serviceRoute(service[0],service[2]),time:signal.created_at||''});
  if(rows.length>=4)break;
 }
 if(current)rows.push({kind:'공간',title:current.workspace_name||'현재 공간',body:'현재 선택된 Workspace 맥락입니다.',href:'#workspaces',time:''});
 const primary=[...personalizationView().pinned,...personalizationView().active][0];
 if(primary&&!rows.some(row=>row.href===serviceRoute(primary.id,primary.url)))rows.push({kind:'서비스',title:primary.name,body:'현재 사용 중인 서비스입니다.',href:serviceRoute(primary.id,primary.url),time:''});
 if(!rows.length){host.innerHTML='<div class="empty"><strong>아직 표시할 최근 활동이 없습니다.</strong><p>서비스를 사용하거나 작업을 만들면 여기에 이어서 할 항목이 나타납니다.</p></div>';return}
 host.innerHTML=rows.slice(0,5).map(row=>`<a class="activity-item" href="${esc(row.href)}"><small>${esc(row.kind)}</small><span><strong>${esc(row.title)}</strong><span>${esc(row.body)}</span></span><b aria-hidden="true">→</b></a>`).join('');
}

function authUi(){
 const label=session?'로그아웃':'Google로 시작';
 for(const b of [$('#authButton')])if(b){b.disabled=!enabled;b.textContent=enabled?label:'격리 스테이징'}
 syncSurfaceState();
}
function uniqueWorkspaces(){
 const map=new Map();
 for(const [sid,rows] of workspaces)for(const row of rows||[]){
  const key=row.workspace_key||`${sid}:${row.workspace_name||'workspace'}`;
  const found=map.get(key)||{...row,services:[],targets:[]};
  if(!found.services.includes(sid))found.services.push(sid);
  if(!found.targets.some(target=>target.site===sid))found.targets.push({site:sid,status:row.status||'',source:row.source||'',requires_handoff:row.requires_handoff===true});
  if(paid(row.plan)&&!paid(found.plan))found.plan=row.plan;
  map.set(key,found);
 }
 return [...map.values()];
}
function ensureActiveWorkspace(){
 const rows=uniqueWorkspaces();
 if(!rows.length){activeWorkspaceKey='';rememberWorkspace('');return null}
 const preferred=activeWorkspaceKey||storedWorkspace();
 const selected=rows.find(w=>w.workspace_key===preferred)||rows.find(w=>w.workspace_kind==='personal')||rows[0];
 activeWorkspaceKey=selected.workspace_key;rememberWorkspace(activeWorkspaceKey);return selected;
}
function activeWorkspace(){return uniqueWorkspaces().find(w=>w.workspace_key===activeWorkspaceKey)||ensureActiveWorkspace()}
function connected(id){
 const a=access.get(id)||{},rows=workspaces.get(id)||[];
 return ['active','pre_registered'].includes(a.status)||rows.some(r=>r.source==='synthetic'||r.status==='active');
}
const PERSONALIZATION_STORAGE_PREFIX='ekodi_my_personalization_v1';
const personalizationStorageKey=()=>session?.user?.id?`${PERSONALIZATION_STORAGE_PREFIX}:${session.user.id}`:'';
const serviceObjects=()=>SERVICES.map(([id,name,url],index)=>({id,name,url,order:index}));
const knownService=id=>SERVICES.some(([serviceId])=>serviceId===id);
function readLocalPreferences(){
 const key=personalizationStorageKey();if(!key)return new Map();
 try{const rows=JSON.parse(localStorage.getItem(key)||'[]');return new Map((Array.isArray(rows)?rows:[]).map(row=>{const pref=normalizePreference(row);return[pref.service_id,pref]}).filter(([id])=>knownService(id)))}catch{return new Map()}
}
function writeLocalPreferences(){
 const key=personalizationStorageKey();if(!key)return;
 try{localStorage.setItem(key,JSON.stringify([...personalizationPreferences.values()]))}catch{}
}
function personalizationView(){
 const current=activeWorkspace();
 return buildPersonalizedServiceView({services:serviceObjects(),connectedIds:SERVICES.filter(([id])=>connected(id)).map(([id])=>id),workspaceIds:current?.services||[],preferences:[...personalizationPreferences.values()],signals:[...personalizationSignals,...ephemeralSignals]});
}
function serviceRoute(id,url){
 const open=OPEN_SSO_SITES.has(id);
 if(!session||!SSO_SITES.has(id)||(!connected(id)&&!open))return url;
 const target=new URL('https://ekodi.kr/auth/');
 target.searchParams.set('site',id);target.searchParams.set('return_to',url);
 const current=activeWorkspace();
 if(current&&TARGETABLE_WORKSPACE_SITES.has(id)&&(current.services?.includes(id)||open))target.searchParams.set('workspace',current.workspace_key);
 return target.href;
}
function workspaceDestination(workspace){
 if(!workspace)return null;
 const contextual=requestedReturnTarget();
 if(contextual&&(workspace.services?.includes(contextual.id)||OPEN_SSO_SITES.has(contextual.id)))return contextual;
 const exactSites=(workspace.targets||[]).filter(target=>target.requires_handoff&&TARGETABLE_WORKSPACE_SITES.has(target.site)&&['active','pre_registered'].includes(String(target.status||''))).map(target=>target.site);
 const exactId=WORKSPACE_ENTRY_PRIORITY.find(id=>exactSites.includes(id));
 if(exactId){const service=serviceDefinition(exactId);return service?{id:service[0],url:service[2]}:null}
 if(workspace.workspace_kind==='personal')return null;
 const fallbackId=WORKSPACE_ENTRY_PRIORITY.find(id=>workspace.services?.includes(id)&&connected(id))||workspace.services?.find(id=>connected(id));
 const fallback=serviceDefinition(fallbackId);
 return fallback?{id:fallback[0],url:fallback[2]}:null;
}
function setActiveWorkspace(key){
 const selected=uniqueWorkspaces().find(w=>w.workspace_key===key);
 if(!selected)return null;
 activeWorkspaceKey=key;rememberWorkspace(key);identityUi();workspaceUi();platformUi();recentActivityUi();return selected;
}
function enterWorkspace(key){
 setActiveWorkspace(key);
}
function identityUi(){
 const email=session?.user?.email||'',meta=session?.user?.user_metadata||{},current=activeWorkspace();
 $('#identityName').textContent=session?(profile?.display_name||meta.full_name||meta.name||email.split('@')[0]||'EKODI Member'):'로그인 전';
 $('#identityEmail').textContent=session?'EKODI 통합 로그인 연결됨':'Google 인증 후 연결됩니다.';
 $('#workspaceKey').textContent=current?.workspace_key||(session?'workspace: connected':'workspace:…');
 $('#workspaceSummary').textContent=current?`${current.workspace_name||'내 Workspace'} · ${plan(current.plan)} · ${current.role||'member'}`:'로그인하면 마지막으로 사용한 공간을 기억하고 다른 공간으로 즉시 전환할 수 있습니다.';
 const paidCount=[...access.values()].filter(a=>paid(a.plan)).length;
 $('#accountPlan').textContent=session?(paidCount?`${paidCount} Paid Plan${paidCount>1?'s':''}`:'Free Member'):'Guest';
 const heroLead=$('#heroLead'),contextLine=$('#memberContextLine');
 if(heroLead)heroLead.textContent=session?(current?`${current.workspace_name||'내 공간'}의 맥락을 기준으로 필요한 것만 보여드립니다.`:'내 활동을 기준으로 필요한 것만 보여드립니다.'):'로그인하면 내 공간과 필요한 기능만 연결해 보여드립니다.';
 if(contextLine){contextLine.hidden=!session;contextLine.textContent=current?`현재 · ${current.workspace_name||'내 공간'} · ${plan(current.plan)}`:'현재 · 개인 맥락'}
 const compact=$('#workspaceCompact'),compactLabel=$('#workspaceCompactLabel');
 if(compact)compact.hidden=!session;
 if(compactLabel)compactLabel.textContent=current?.workspace_name||'개인';
 const memberGreeting=$('#memberGreetingName');
 if(memberGreeting){
  const memberName=profile?.display_name||meta.full_name||meta.name||email.split('@')[0]||'';
  memberGreeting.textContent=memberName?`안녕하세요, ${memberName}님!`:'안녕하세요!';
 }

}
function memberHomeUi(){
 const home=$('#memberHome'),grid=$('#memberFocusGrid'),title=$('#memberFocusTitle'),summary=$('#memberFocusSummary');
 if(!home||!grid||!title||!summary)return;
 if(!session){home.hidden=true;grid.innerHTML='';return}
 const current=activeWorkspace(),view=personalizationView(),primary=[...view.pinned,...view.active],next=primary[0]||view.recommended[0]||null;
 const email=session?.user?.email||'',meta=session?.user?.user_metadata||{},name=profile?.display_name||meta.full_name||meta.name||email.split('@')[0]||'EKODI Member';
 title.textContent=current?`${current.workspace_name||'내 공간'}에서 이어갈까요?`:`${name}님, 무엇을 도와드릴까요?`;
 summary.textContent=current?'현재 공간과 최근 사용 맥락을 기준으로 다음 행동을 세 가지만 골랐습니다.':'개인 맥락을 기준으로 필요한 시작점만 보여드립니다.';
 const cards=[];
 if(current){const destination=workspaceDestination(current);cards.push({kicker:'현재 공간',title:current.workspace_name||'내 공간',body:(current.services||[]).length?`${current.services.slice(0,3).join(' · ')} 맥락으로 이어갑니다.`:'이 공간의 최근 맥락을 이어갑니다.',href:destination?serviceRoute(destination.id,destination.url):'#workspaces'})}
 else cards.push({kicker:'공간',title:'내 공간 확인',body:'개인·사업·교회·단체 공간 중 지금 쓸 곳을 고릅니다.',href:'#workspaces'});
 if(next){const recommended=view.recommended.some(item=>item.id===next.id);cards.push({kicker:recommended?'추천':'이어가기',title:next.name,body:recommended?'최근 관심 신호에서 도움이 될 가능성이 있어 먼저 제안합니다.':'지금 사용 중인 서비스의 맥락을 이어갑니다.',href:recommended?'#platforms':serviceRoute(next.id,next.url)})}
 else cards.push({kicker:'AI',title:'하고 싶은 일로 시작',body:'서비스 이름 대신 원하는 결과를 말해 주세요.',href:'#intentPlanText'});
 if(items[0])cards.push({kicker:'최근 작업',title:items[0].title||'최근 작업 이어가기',body:'최근 창작·업무 흐름을 다시 엽니다.',href:'#creator'});
 else cards.push({kicker:'다음 단계',title:'나의 여정 확인',body:'필요한 다음 단계만 가볍게 확인합니다.',href:'/journey/'});
 grid.innerHTML=cards.slice(0,3).map(card=>`<a class="member-focus-card" href="${esc(card.href)}"><small>${esc(card.kicker)}</small><strong>${esc(card.title)}</strong><span>${esc(card.body)}</span><b aria-hidden="true">→</b></a>`).join('');
}
function profileUi(){
 const input=$('#displayName'),save=$('#saveProfile'),status=$('#profileStatus'),host=$('#linkedIdentityList');
 if(!input||!save||!status||!host)return;
 if(!enabled){input.disabled=true;save.disabled=true;status.textContent='격리 스테이징에서는 실제 개인 데이터를 읽지 않습니다.';host.innerHTML='<span class="identity-row muted-row">개인 데이터 연결이 비활성화되어 있습니다.</span>';return}
 if(!session){input.value='';input.disabled=true;save.disabled=true;status.className='profile-status';status.textContent='로그인하면 내 기본정보를 확인하고 수정할 수 있습니다.';host.innerHTML='<span class="identity-row muted-row">로그인 후 연결 계정을 확인합니다.</span>';return}
 if(profileError){input.value='';input.disabled=true;save.disabled=true;status.className='profile-status error';status.textContent=profileError;host.innerHTML='<span class="identity-row muted-row">연결 계정을 불러오지 못했습니다.</span>';return}
 input.disabled=false;save.disabled=false;input.value=profile?.display_name||'';status.className='profile-status';status.textContent='이 이름은 개인 정체성에 사용되며 사업장·단체 이름과 분리됩니다.';
 const providerName={google:'구글',kakao:'카카오·다음',naver:'네이버',apple:'Apple',microsoft:'Microsoft',passkey:'패스키'};
 // Redirect providers sign in with an internal alias address; show the provider, never the alias.
 const visibleEmail=email=>/^identity\+[a-z]+\.[a-f0-9]{32}@ekodi\.kr$/i.test(String(email||''))?'':String(email||'');
 host.innerHTML=linkedIdentities.length?linkedIdentities.map(identity=>{const name=providerName[identity.provider]||identity.provider||'로그인';const email=visibleEmail(identity.email);return `<span class="identity-row"><span><strong>${esc(name)}</strong>${email?` · ${esc(email)}`:''}</span>${identity.is_primary?'<b>기본</b>':'<b>연결됨</b>'}</span>`}).join(''):'<span class="identity-row muted-row">연결된 로그인 수단이 없습니다.</span>';
 renderLoginDevices();
}
// AUTH-HYBRID-002 (2026-12-04): 최근 로그인 기기 · 새 기기 알림 (하이브리드 로그인 권고 1).
function renderLoginDevices(){
 const box=document.getElementById('loginDeviceList');if(!box)return;
 if(!session||!enabled){box.innerHTML='<span class="identity-row muted-row">로그인 후 확인합니다.</span>';return}
 if(!loginDevices.length){box.innerHTML='<span class="identity-row muted-row">기기 기록은 다음 로그인부터 쌓입니다.</span>';return}
 const kindName={mobile:'휴대폰',tablet:'태블릿',desktop:'컴퓨터'};
 const day=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?'':`${d.getMonth()+1}.${d.getDate()}`};
 const fresh=loginDevices.filter(d=>d.is_new);
 box.innerHTML=(fresh.length?`<span class="identity-row device-alert" role="status"><span><strong>새 기기에서 로그인했습니다.</strong> 본인이 아니라면 아래 로그인 수단 관리에서 연결을 확인해 주세요.</span></span>`:'')+loginDevices.map(d=>`<span class="identity-row"><span><strong>${esc(d.label||'기기')}</strong> · ${esc(kindName[d.kind]||'기기')} · 최근 ${esc(day(d.last_seen_at))}</span>${d.is_new?'<b class="device-new">새 기기</b>':''}</span>`).join('');
}
function summaryUi(){
 const connectedCount=session?SERVICES.filter(([id])=>connected(id)).length:0;
 $('#serviceCount').textContent=String(connectedCount);
 $('#paidCount').textContent=String(SERVICES.filter(([id])=>paid(access.get(id)?.plan)||(workspaces.get(id)||[]).some(w=>paid(w.plan))).length);
 $('#workspaceCount').textContent=String(uniqueWorkspaces().length);
 $('#creatorCount').textContent=String(items.length);
}
function workspaceUi(){
 const host=$('#workspaceList');
 if(!enabled){host.innerHTML='<div class="empty"><strong>격리 스테이징에서는 실제 Workspace를 읽지 않습니다.</strong></div>';return}
 if(!session){host.innerHTML='<div class="empty"><strong>Google 인증 후 Workspace를 확인할 수 있습니다.</strong></div>';return}
 const rows=uniqueWorkspaces();ensureActiveWorkspace();
 if(!rows.length){host.innerHTML='<div class="empty"><strong>아직 연결된 Workspace가 없습니다.</strong><p>개인 서비스를 시작하거나 기관 초대를 받으면 여기에 나타납니다.</p></div>';return}
 host.innerHTML=rows.map(w=>{const active=w.workspace_key===activeWorkspaceKey,action=active?'?? ??':'? ?? ??';return `<button class="workspace-card workspace-button${w.workspace_key===activeWorkspaceKey?' selected':''}" type="button" data-workspace-key="${esc(w.workspace_key)}"><span class="workspace-icon">${w.workspace_kind==='business'?'사':w.workspace_kind==='organization'?'기':'개'}</span><span class="workspace-body"><small>${esc(w.workspace_kind||'personal')}</small><h3>${esc(w.workspace_name||'내 Workspace')}</h3><p>${esc((w.services||[]).join(' · '))}</p><span class="meta"><span>${esc(plan(w.plan))}</span><span>${esc(w.role||'member')}</span>${w.workspace_key===activeWorkspaceKey?'<span>현재 공간</span>':''}<span>${esc(action)}</span></span></span></button>`}).join('');
 host.querySelectorAll('[data-workspace-key]').forEach(button=>button.addEventListener('click',()=>enterWorkspace(button.dataset.workspaceKey||'')));
}
async function loadPersonalization(){
 personalizationPreferences=readLocalPreferences();personalizationSignals=[];ephemeralSignals=[];
 if(!sb||!session)return;
 const [prefResult,signalResult]=await Promise.all([
  sb.from('my_personalization_preferences').select('service_id,state,interest_score,last_engaged_at,dismissed_until,activated_at,updated_at'),
  sb.from('my_personalization_signals').select('service_id,source,signal_type,weight,created_at,expires_at').order('created_at',{ascending:false}).limit(100)
 ]);
 if(!prefResult.error){personalizationPreferences=new Map((prefResult.data||[]).map(row=>{const pref=normalizePreference(row);return[pref.service_id,pref]}));writeLocalPreferences()}else console.warn('personalization preferences fallback',prefResult.error);
 if(!signalResult.error)personalizationSignals=(signalResult.data||[]).map(normalizeSignal).filter(Boolean);else console.warn('personalization signals unavailable',signalResult.error);
}
async function personalize(serviceId,action){
 if(!session||!knownService(serviceId))return;
 const current=personalizationPreferences.get(serviceId)||{service_id:serviceId};
 const optimistic=applyPreferenceAction(current,action);
 personalizationPreferences.set(serviceId,optimistic);writeLocalPreferences();platformUi();
 window.dispatchEvent(new CustomEvent('ekodi:personalization-updated',{detail:{serviceId,action,view:personalizationView()}}));
 if(!sb)return;
 const {data,error}=await sb.rpc('set_my_personalization_preference',{p_service_id:serviceId,p_action:action});
 if(error){console.warn('personalization preference fallback',error);return}
 const row=Array.isArray(data)?data[0]:data;if(row){const saved=normalizePreference(row);personalizationPreferences.set(saved.service_id,saved);writeLocalPreferences();platformUi()}
}
function progressiveSurfaceUi(){
 const key=session?focusSurfaceKey():'';
 document.querySelectorAll('[data-progressive-services]').forEach(section=>{section.hidden=!session||section.dataset.focusSurface!==key});
}
function serviceCard(item,{recommended=false,discovery=false}={}){
 const {id,name,url}=item,a=access.get(id)||{},rows=workspaces.get(id)||[],on=connected(id),open=OPEN_SSO_SITES.has(id),ready=on||open,current=activeWorkspace();
 const best=rows.find(w=>w.workspace_key===current?.workspace_key)||rows.find(w=>paid(w.plan))||rows[0],p=best?.plan||a.plan||'free',route=serviceRoute(id,url);
 const inCurrent=Boolean(current?.services?.includes(id))||open;
 const description=recommended?'최근 관심과 현재 맥락을 바탕으로 제안합니다. 추가하기 전에는 홈에 고정하지 않습니다.':open?'현재 Workspace를 유지한 채 바로 열 수 있는 공용 서비스입니다.':on?(inCurrent?'현재 Workspace와 연결된 서비스입니다.':'통합 로그인으로 연결된 서비스입니다.'):'필요할 때 자유롭게 시작할 수 있습니다.';
 const badge=item.state==='pinned'?'고정':recommended?'추천':ready?plan(p):'Available';
 const pinAction=item.state==='pinned'?'unpin':'pin',pinLabel=item.state==='pinned'?'고정 해제':'항상 보기';
 const primary=ready?'열기':'둘러보기';
 const actions=recommended?`<button class="mini-action primary-mini" type="button" data-personalize-action="activate" data-service-id="${esc(id)}">내 에코디에 추가</button><button class="mini-action" type="button" data-personalize-action="dismiss" data-service-id="${esc(id)}">지금은 숨기기</button>`:`<button class="mini-action" type="button" data-personalize-action="${pinAction}" data-service-id="${esc(id)}">${pinLabel}</button>${!on&&item.state==='active'?`<button class="mini-action" type="button" data-personalize-action="dismiss" data-service-id="${esc(id)}">홈에서 숨기기</button>`:''}`;
 const restore=discovery&&item.dismissed?`<button class="mini-action" type="button" data-personalize-action="restore" data-service-id="${esc(id)}">다시 제안받기</button>`:'';
 return `<article class="platform-card${recommended?' recommended-card':''}" data-service-card="${esc(id)}"${recommended?' data-personalization-recommended="true"':''}><div class="platform-head"><h3>${esc(name)}</h3><span class="plan">${esc(badge)}</span></div><p>${esc(description)}</p><div class="meta"><span>${ready?'연결 가능':'미연결'}</span>${inCurrent?'<span>현재 공간</span>':''}${item.faded?'<span>오래 사용하지 않음</span>':''}</div><div class="platform-actions">${actions}${restore}<a class="card-link" data-service-link="${esc(id)}" href="${esc(route)}">${primary} →</a></div></article>`;
}
function bindPersonalizationActions(){
 document.querySelectorAll('[data-personalize-action][data-service-id]').forEach(button=>button.onclick=()=>personalize(button.dataset.serviceId||'',button.dataset.personalizeAction||''));
 document.querySelectorAll('[data-service-link]').forEach(link=>link.addEventListener('click',()=>{void personalize(link.dataset.serviceLink||'','engage')}));
}
function platformUi(){
 const host=$('#platformList'),discovery=$('#serviceDiscoveryList'),toggle=$('#discoverServicesButton');
 if(!host)return;
 if(!enabled){host.innerHTML='<div class="empty"><strong>격리 스테이징에서는 개인 접근권한을 읽지 않습니다.</strong><p>점진적 맞춤 UI와 인증 계약만 검증합니다.</p></div>';if(discovery)discovery.hidden=true;return}
 if(!session){host.innerHTML='<div class="empty"><strong>Google 인증 후 필요한 서비스만 나타납니다.</strong><p>처음부터 전체 기능을 펼쳐놓지 않습니다.</p></div>';if(discovery)discovery.hidden=true;if(toggle)toggle.hidden=true;progressiveSurfaceUi();return}
 const view=personalizationView(),primary=[...view.pinned,...view.active],sections=[];
 if(primary.length)sections.push(`<div class="personalization-group"><div class="personalization-label">지금 쓰는 서비스</div><div class="platform-grid">${primary.map(item=>serviceCard(item)).join('')}</div></div>`);
 if(view.recommended.length)sections.push(`<div class="personalization-group"><div class="personalization-label">관심이 보일 때만 제안</div><div class="platform-grid">${view.recommended.map(item=>serviceCard(item,{recommended:true})).join('')}</div></div>`);
 if(!sections.length)sections.push('<div class="empty"><strong>아직 홈에 꺼내둔 서비스가 없습니다.</strong><p>아래 관심 시작점을 누르거나, 필요한 기능이 생길 때 찾아보세요.</p></div>');
 host.innerHTML=sections.join('');
 if(toggle){toggle.hidden=false;toggle.textContent=discoveryOpen?'서비스 목록 닫기':'필요한 서비스 찾기';toggle.setAttribute('aria-expanded',String(discoveryOpen))}
 if(discovery){discovery.hidden=!discoveryOpen;discovery.innerHTML=discoveryOpen?`<div class="platform-grid discovery-grid">${view.available.map(item=>serviceCard(item,{discovery:true})).join('')||'<div class="empty"><strong>추가로 둘러볼 서비스가 없습니다.</strong></div>'}</div>`:''}
 bindPersonalizationActions();progressiveSurfaceUi();memberHomeUi();recentActivityUi();
 window.dispatchEvent(new CustomEvent('ekodi:personalization-rendered',{detail:{recommended:view.recommended.map(({id,name})=>({id,name})),active:primary.map(({id})=>id)}}));
}
function portfolioUi(){
 const host=$('#creatorList'),visible=filter==='all'?items:items.filter(i=>mode(i.creator_mode)===filter);
 if(!enabled){host.innerHTML='<div class="empty"><strong>격리 스테이징에서는 개인 데이터를 읽지 않습니다.</strong></div>';return}
 if(!session){host.innerHTML='<div class="empty"><strong>Google 인증 후 나의 창작물을 볼 수 있습니다.</strong></div>';return}
 if(!visible.length){host.innerHTML='<div class="empty"><strong>아직 My EKODI에 연결된 창작물이 없습니다.</strong><p>Creator AI에서 최종 승인 후 My EKODI에 등록하면 여기에 비공개로 연결됩니다.</p></div>';return}
 host.innerHTML=visible.map(i=>`<article class="portfolio-card"><small>${esc(MODES[mode(i.creator_mode)])}</small><h3>${esc(i.title||'제목 없는 창작물')}</h3><p>${esc(String(i.summary||'Creator AI에서 연결된 나의 창작물입니다.').slice(0,260))}</p><div class="meta"><span>${i.visibility==='public'?'공개':'비공개'}</span></div><div class="actions"><a class="secondary" href="${esc(serviceRoute('author','https://author.ekodi.kr/#projects'))}">Creator AI에서 열기</a></div></article>`).join('');
}
async function rpc(name,args){const {data,error}=await sb.rpc(name,args);if(error){console.warn(name,args,error);return null}return data}
async function callProfileApi(method='GET',body=null){
 if(!session?.access_token||!PROFILE_API)throw new Error('profile_session_required');
 const response=await fetch(PROFILE_API,{method,headers:{Authorization:`Bearer ${session.access_token}`,apikey:cfg.supabasePublishableKey,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data?.message||data?.error||'profile_api_failed');
 return data;
}
async function loadProfile(){
 profile=null;linkedIdentities=[];loginDevices=[];profileError='';
 if(!enabled||!session)return;
 try{
  const data=await callProfileApi();
  profile=data?.profile||null;linkedIdentities=Array.isArray(data?.identities)?data.identities:[];loginDevices=Array.isArray(data?.devices)?data.devices:[];
 }catch(error){
  console.warn('profile-api',error);profileError='기본정보를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.';
 }
}
async function loadAccess(){
 access=new Map();workspaces=new Map();if(!sb||!session)return;
 const siteKeys=SERVICES.map(([id])=>id);
 const payload=await rpc('my_dashboard_access_context',{p_site_keys:siteKeys});
 if(applyAccessPayload(siteKeys,payload)){rememberAccessSnapshot(payload);return}
 const snapshot=cachedAccessSnapshot();
 if(snapshot&&applyAccessPayload(siteKeys,snapshot)){console.warn('dashboard-access-context using recent snapshot');return}
 console.warn('dashboard-access-context unavailable; using safe defaults without per-service fan-out');
 for(const id of siteKeys){access.set(id,{status:'unregistered',plan:'free'});workspaces.set(id,[])}
}
async function loadPortfolio(){
 items=[];if(!sb||!session)return;
 const {data,error}=await sb.from('creator_portfolio_items').select('id,project_id,workspace_key,title,summary,creator_mode,status,visibility,updated_at').order('updated_at',{ascending:false});
 if(error)throw error;items=data||[];
}
function renderCoreMemberContext(){
 ensureActiveWorkspace();identityUi();profileUi();summaryUi();workspaceUi();platformUi();portfolioUi();memberHomeUi();recentActivityUi();syncSurfaceState();progressiveSurfaceUi();
}
async function loadDeferredMemberContext(expectedUserId){
 const results=await Promise.allSettled([loadPortfolio(),loadProfile(),loadPersonalization()]);
 if(expectedUserId!==String(session?.user?.id||''))return;
 for(const result of results)if(result.status==='rejected')console.warn('My EKODI deferred context',result.reason);
 renderCoreMemberContext();
}
async function loadAll(){
 const expectedUserId=String(session?.user?.id||'');
 await loadAccess();
 renderCoreMemberContext();
 if(!session)return;
 const schedule=globalThis.requestIdleCallback||((callback)=>setTimeout(callback,0));
 schedule(()=>{void loadDeferredMemberContext(expectedUserId)},{timeout:1200});
}
async function saveProfile(event){
 event.preventDefault();
 if(!session)return;
 const input=$('#displayName'),button=$('#saveProfile'),status=$('#profileStatus'),name=String(input?.value||'').trim().replace(/\s+/g,' ');
 if(!name||name.length>120){status.className='profile-status error';status.textContent='이름은 1자 이상 120자 이하로 입력해 주세요.';return}
 const old=button.textContent;button.disabled=true;input.disabled=true;button.textContent='저장 중…';status.className='profile-status';status.textContent='내 기본정보를 안전하게 저장하고 있습니다.';
 try{
  const data=await callProfileApi('PATCH',{display_name:name});
  profile=data?.profile||{display_name:name};linkedIdentities=Array.isArray(data?.identities)?data.identities:linkedIdentities;if(Array.isArray(data?.devices))loginDevices=data.devices;profileError='';
  identityUi();profileUi();memberHomeUi();status.className='profile-status success';status.textContent='저장되었습니다. EKODI 개인 이름에 바로 반영되었습니다.';
 }catch(error){
  console.error('profile save',error);status.className='profile-status error';status.textContent='저장하지 못했습니다. 기존 정보는 변경되지 않았습니다.';
 }finally{button.textContent=old;button.disabled=false;input.disabled=false}
}
function announceSession(){window.dispatchEvent(new CustomEvent('ekodi:my-session',{detail:{signedIn:Boolean(session?.access_token),userId:String(session?.user?.id||'')}}))}
async function authAction(){if(!enabled)return;if(!session){const target=new URL(authUrl);target.searchParams.set('return_to',location.href.split('#')[0]);location.assign(target.href);return}await sb.auth.signOut();session=null;await loadAll();authUi();announceSession()}

$('#authButton').addEventListener('click',authAction);$('#profileForm').addEventListener('submit',saveProfile);
$$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{filter=b.dataset.filter||'all';$$('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));portfolioUi()}));

const discoveryButton=$('#discoverServicesButton');
if(discoveryButton)discoveryButton.addEventListener('click',()=>{discoveryOpen=!discoveryOpen;platformUi()});
$$('[data-intent-service]').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.intentService||'';void personalize(id,'interest');location.hash='#platforms'}));
window.addEventListener('ekodi:personalization-signal',event=>{
 const raw=event?.detail||{},signal=normalizeSignal({...raw,created_at:raw.created_at||new Date().toISOString()});
 if(!session||!signal||!knownService(signal.service_id))return;
 ephemeralSignals=[signal,...ephemeralSignals.filter(item=>!(item.service_id===signal.service_id&&item.source===signal.source&&item.signal_type===signal.signal_type))].slice(0,30);
 platformUi();
});
window.addEventListener('hashchange',()=>{if(location.hash==='#memberHome')activeHomePanel='continue';if(location.hash==='#intent'||location.hash==='#intentPlanText')activeHomePanel='intent';if(location.hash==='#account')setAccountTab('menu');if(location.hash==='#personal-ai')setAccountTab('ai');if(location.hash==='#platforms')setServicesTab('menu');if(location.hash==='#workspaces')setServicesTab('spaces');syncSurfaceState({scroll:true});progressiveSurfaceUi();if(location.hash==='#activity')recentActivityUi()});

enforceMyVisualIsolation();
initAccountTabs();
initPublicDetailTabs();
initServiceTabs();
initHomeWayfinder();
const compactWorkspace=$('#workspaceCompact');if(compactWorkspace)compactWorkspace.addEventListener('click',()=>setServicesTab('spaces'));

if(MISROUTED_SERVICE_RETURN){
 location.replace(MISROUTED_SERVICE_RETURN.href);
}else if(!enabled){authUi();await loadAll()}else{
 try{await handoff()}catch(e){console.error('auth handoff',e)}
 const {data}=await sb.auth.getSession();session=data.session;
 // My EKODI is a personal space: a signed-out visitor never sees it and goes
 // straight to central login, returning here afterwards.
 if(!session){redirectSignedOutToLogin()}else{
  authUi();announceSession();
  try{await loadAll()}catch(e){console.error('My EKODI load',e)}
  sb.auth.onAuthStateChange(async(event,next)=>{
   // Stop consent-based activity measurement on sign-out or account switch.
   if(event==='SIGNED_OUT'||!next||(session?.user?.id&&next?.user?.id&&session.user.id!==next.user.id)){
    myPointsTracker?.stop();
    const toggle=$('#activityPointsOptIn');if(toggle)toggle.checked=false;
   }
   session=next;if(!session){redirectSignedOutToLogin();return}authUi();announceSession();await loadAll();
  });
 }
}
