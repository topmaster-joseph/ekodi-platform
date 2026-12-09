// Production runtime bridge. Activation requires an approved, isolated D1 binding,
// two secret keys, immutable tenant ID, signed-off policy and existing EKODI access registry.
// No default activation, credentials, resident records or administrator grants are embedded.
import {routeGuroPetitionOnline} from './guro-petition-online-route.js';
import {residentPetitionPolicyReady} from './guro-petition-online-form.js';
import {createResidentPetitionDurableStore} from './resident-petition-durable-store.js';
import {guroRetentionPolicyReady} from './guro-petition-retention.js';
import {principalFromSupabaseRequest} from './ekodi-principal.js';
const scopePath=/^\/guro(?:\/|$)/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const caps=new Set(['petition:read','petition:export','petition:review','petition:withdraw']);
const accessActions=new Set(['petition:list_names','petition:export_names','petition:export','petition:read_own','petition:prefill_own']);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
function rawKey(s){if(typeof s!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(s))throw Error('invalid_key');const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));if(b.length!==32)throw Error('invalid_key');return b}
const unavailable=()=>new Response('구로마을 온라인 접수 준비 중입니다.',{status:503,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'private, no-store','x-robots-tag':'noindex, nofollow, noarchive','x-content-type-options':'nosniff','x-ekodi-route':'guro-petition-runtime'}});
export function isGuroCentralAdminGrant(rows,workspaceId){
 return Array.isArray(rows)&&rows.some(r=>r?.site==='guro'&&r.tenant==='guro'&&r.tenant_id===workspaceId&&r.workspace_key==='tenant:'+workspaceId&&r.workspace_kind==='organization'&&r.role==='tenant_admin'&&r.status==='active'&&r.source==='registry');
}
export async function routeGuroPetitionProduction(request,env={},opts={}){
 const url=new URL(request.url);
 if(url.hostname!=='ekodi.kr'||!scopePath.test(url.pathname)||env.DATA_MODE!=='production'||env.DATA_ENABLED!=='true'||env.GURO_PETITION_ENABLED!=='true')return null;
 try{
  const policy=JSON.parse(env.GURO_PETITION_POLICY||'null'),db=env.GURO_PETITION_DB;
  if(env.GURO_PETITION_RETENTION_ENABLED!=='true'||!guroRetentionPolicyReady(policy)||!residentPetitionPolicyReady(policy)||!uuid.test(policy.workspaceId)||policy.tenantSlug!=='guro'||!db?.prepare||!db?.batch||env.SUPABASE_URL!=='https://renzehysxirjilvdxacv.supabase.co'||!env.SUPABASE_PUBLISHABLE_KEY)return unavailable();
  const aesBytes=rawKey(env.GURO_PETITION_KEY),rateBytes=rawKey(env.GURO_PETITION_RATE_KEY);
  if(hex(aesBytes)===hex(rateBytes))return unavailable();
  const key=await crypto.subtle.importKey('raw',aesBytes,{name:'AES-GCM'},false,['encrypt','decrypt']);
  const rateKey=await crypto.subtle.importKey('raw',rateBytes,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const now=opts.now||(()=>new Date()),principalFor=opts.principalFor||principalFromSupabaseRequest,fetcher=opts.fetcher||fetch;
  const store=createResidentPetitionDurableStore({db,key,now});
  const health=store.health;store.health=async()=>{try{if(!await health())return false;await db.prepare('SELECT bucket_key FROM resident_petition_rate LIMIT 0').all();await db.prepare('SELECT event_id FROM resident_petition_access_audit LIMIT 0').all();return true}catch{return false}};
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
  const validScope=s=>s.workspaceId===policy.workspaceId&&s.petitionId===policy.petitionId;
  const verify=async(req,scope)=>{
   if(!validScope(scope)||!caps.has(scope.capability))return null;
   const p=await principalFor(req);if(!p?.id||p.kind!=='user'||p.provider!=='supabase')return null;
   const authorization=req.headers.get('authorization');
   if(!authorization)return null;
   const endpoint=new URL('/functions/v1/access-api/workspaces',env.SUPABASE_URL);endpoint.searchParams.set('site','guro');
   const response=await fetcher(endpoint,{headers:{authorization,apikey:env.SUPABASE_PUBLISHABLE_KEY,origin:'https://ekodi.kr'},cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!response.ok)return null;
   const data=await response.json();
   return isGuroCentralAdminGrant(data?.workspaces,policy.workspaceId)?{allowed:true,actorId:p.id}:null;
  };
  const rateLimit=async(req,s)=>{
   if(!validScope(s))return false;
   // This header is supplied by the Cloudflare ingress, never by form data.
   const source=s.personId||req.headers.get('cf-connecting-ip');
   if(typeof source!=='string'||!source||source.length>240)return false;
   const clock=now(),at=clock.toISOString(),minute=Math.floor(+clock/60000);
   const action=s.action||'submit';
   const bucket=hex(await crypto.subtle.sign('HMAC',rateKey,new TextEncoder().encode(JSON.stringify([s.workspaceId,s.petitionId,action,source,minute]))));
   const until=new Date((minute+2)*60000).toISOString(),limit=action==='submit'?6:action==='public_list'?120:20; // public_list: many villagers share one mobile-carrier IP
   // Expired counters are cleaned within the approved private scope.
   await stmt('DELETE FROM resident_petition_rate WHERE workspace_id=? AND petition_id=? AND bucket_until<=?',s.workspaceId,s.petitionId,at).run();
   const row=await stmt('INSERT INTO resident_petition_rate(workspace_id,petition_id,bucket_key,bucket_until,hits) VALUES(?,?,?,?,1) ON CONFLICT(workspace_id,petition_id,bucket_key) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits',s.workspaceId,s.petitionId,bucket,until,limit).first();
   return Number.isInteger(row?.hits)&&row.hits<=limit;
  };
  const audit=async(req,event)=>{
   if(!validScope(event)||!accessActions.has(event.action)||!Number.isSafeInteger(event.count)||event.count<0)return false;
   const p=await principalFor(req);if(!p?.id||p.kind!=='user'||p.provider!=='supabase'||(event.actorId&&event.actorId!==p.id))return false;
   const r=await stmt('INSERT INTO resident_petition_access_audit(event_id,workspace_id,petition_id,actor_id,action,record_count,at) VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),event.workspaceId,event.petitionId,p.id,event.action,event.count,now().toISOString()).run();
   return r.success===true&&r.meta?.changes===1;
  };
  // Central vacant-site bootstrap is a separate authenticated owner operation.
  // A local token must never manufacture an administrator. The invitation
  // issue/accept adapter stays unavailable until approved by central governance.
  const result=await routeGuroPetitionOnline(request,{resolvePolicy:async slug=>slug==='guro'?policy:null,store,rateLimit,authorize:verify,audit,principalFor,now});
  if(!result)return new Response('Not Found',{status:404,headers:{'cache-control':'no-store','x-robots-tag':'noindex','x-ekodi-route':'guro-petition-runtime'}});
  const headers=new Headers(result.headers);headers.set('x-ekodi-route','guro-petition-runtime');
  return new Response(result.body,{status:result.status,headers});
 }catch{return unavailable()}
}
