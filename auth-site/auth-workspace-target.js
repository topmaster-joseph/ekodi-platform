import { ekodiAuthLock } from './auth-lock.js?v=20261215-1';
import { createClient } from './auth-supabase.js?v=2.120.0';

const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const ACCESS=`${SUPABASE_URL}/functions/v1/access-api`;
const PERSON_WORKSPACE=`${SUPABASE_URL}/functions/v1/workspace-api`;
const PERSON_SCOPED_SITES=new Set(['social','energy']);
const params=new URLSearchParams(location.search);
const site=String(params.get('site')||'').trim().toLowerCase();
const requested=String(params.get('workspace')||'').trim();
const serviceDefaults={cgma:'https://ekodi.kr/cgma/',mission:'https://ekodi.kr/ekodimission/',church:'https://ekodi.kr/ekodichurch/',marketing:'https://ekodi.kr/ekodibiz/marketing-ai',biz:'https://ekodi.kr/ekodibiz',trade:'https://ekodi.kr/ekodibiz/trade',mall:'https://ekodi.kr/ekodimall',pay:'https://ekodi.kr/ekodipay',books:'https://ekodi.kr/books',lab:'https://ekodi.kr/ekodilab',community:'https://ekodi.kr/community',edu:'https://ekodi.kr/edu',media:'https://ekodi.kr/media',social:'https://ekodi.kr/social',energy:'https://ekodi.kr/energy'};
const serviceOrigins={
  cgma:['https://ekodi.kr','https://cgma.or.kr','https://cgma.ekodi.kr'],
  marketing:['https://marketing.ekodi.kr','https://jadam.ekodi.kr','https://pizzamaru.ekodi.kr','https://yogurt.ekodi.kr','https://yogurtpurple.ekodi.kr'],
  biz:['https://biz.ekodi.kr'],
  trade:['https://ekodi.kr','https://trade.biz.ekodi.kr','https://trade.ekodi.kr'],
  mall:['https://ekodi.kr'],
  pay:['https://ekodi.kr'],
  books:['https://ekodi.kr'],
  church:['https://ekodi.kr'],
  lab:['https://lab.ekodi.kr'],
  mission:['https://ekodi.kr'],
  community:['https://ekodi.kr'],
  edu:['https://ekodi.kr'],
  media:['https://media.ekodi.kr'],
  social:['https://social.ekodi.kr'],
  energy:['https://energy.ekodi.kr'],
};
const origins=serviceOrigins[site]||[];
const fallback=serviceDefaults[site]||`${origins[0]}/`;
if(!origins.length||!requested||requested.length>180||!/^[a-z]+:[a-zA-Z0-9:_-]+$/.test(requested))throw new Error('target_workspace_not_applicable');

function safeReturn(raw){
  try{const target=new URL(raw||fallback);const base=new URL(fallback);const canonicalPath=base.origin==='https://ekodi.kr'&&base.pathname!=='/'&&(target.pathname===base.pathname||target.pathname===base.pathname.replace(/\/$/,'')||target.pathname.startsWith(base.pathname.replace(/\/$/,'')+'/'));const platformPath=target.origin==='https://ekodi.kr'&&((site==='cgma'&&(target.pathname==='/cgma'||target.pathname.startsWith('/cgma/')))||(site==='mission'&&(target.pathname==='/ekodimission'||target.pathname.startsWith('/ekodimission/')))||(site==='church'&&(target.pathname==='/ekodichurch'||target.pathname.startsWith('/ekodichurch/')||(target.pathname==='/live/church'||target.pathname.startsWith('/live/church/')))));return target.protocol==='https:'&&((origins.includes(target.origin)&&target.origin!=='https://ekodi.kr')||platformPath||(target.origin==='https://ekodi.kr'&&canonicalPath))?target.href:fallback;}
  catch{return fallback;}
}
const returnTo=safeReturn(params.get('return_to'));
const sb=createClient(SUPABASE_URL,PUBLISHABLE_KEY,{auth:{detectSessionInUrl:true,persistSession:true,lock:ekodiAuthLock}});
const WORKSPACE_API=PERSON_SCOPED_SITES.has(site)?PERSON_WORKSPACE:ACCESS;
let routing=false;

async function routeToRequestedWorkspace(){
  if(routing||window.__EKODI_WORKSPACE_ROUTING)return false;
  const {data:{session}}=await sb.auth.getSession();
  if(!session?.access_token)return false;
  routing=true;
  try{
    const headers={apikey:PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`};
    const listResponse=await fetch(`${WORKSPACE_API}/workspaces?site=${encodeURIComponent(site)}`,{headers,cache:'no-store'});
    if(!listResponse.ok)throw new Error('workspace_list_failed');
    const listData=await listResponse.json();
    const workspaces=Array.isArray(listData?.workspaces)?listData.workspaces:[];
    const target=workspaces.find(item=>item?.workspace_key===requested&&item?.requires_handoff===true&&['active','pre_registered'].includes(String(item?.status||'')));
    if(!target){routing=false;return false;}
    const handoffResponse=await fetch(`${WORKSPACE_API}/handoff`,{
      method:'POST',headers:{...headers,'content-type':'application/json'},cache:'no-store',
      body:JSON.stringify({site,return_to:returnTo,workspace_key:requested}),
    });
    if(!handoffResponse.ok)throw new Error('workspace_handoff_failed');
    const handoff=await handoffResponse.json();
    if(!handoff?.tokenHash||!handoff?.returnTo)throw new Error('workspace_handoff_unavailable');
    const destination=new URL(handoff.returnTo);
    const fragment=new URLSearchParams({ekodi_token:handoff.tokenHash,ekodi_type:handoff.type||'email'});
    if(handoff.workspace?.workspace_key)fragment.set('ekodi_workspace',handoff.workspace.workspace_key);
    if(handoff.workspace?.tenant_id)fragment.set('ekodi_tenant',handoff.workspace.tenant_id);
    if(handoff.workspace?.store_id)fragment.set('ekodi_store',handoff.workspace.store_id);
    window.__EKODI_WORKSPACE_ROUTING=true;
    destination.hash=fragment.toString();
    location.assign(destination.href);
    return true;
  }catch(error){
    routing=false;
    console.error('EKODI targeted workspace handoff',error);
    return false;
  }
}

await routeToRequestedWorkspace();
sb.auth.onAuthStateChange((event)=>{if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED')queueMicrotask(()=>routeToRequestedWorkspace())});
