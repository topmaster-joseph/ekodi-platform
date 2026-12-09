// PERSONAL-CREDENTIAL-VAULT-001 stage 1: My EKODI account vault API (owner canary).
// - The Worker holds the KEK (PERSONAL_CREDENTIAL_VAULT_KEK secret); Supabase stores ciphertext only.
// - Every call is authenticated with the caller's own Supabase session and RLS keeps rows owner-scoped.
// - The list never decrypts. Reveal and delete require a sign-in made within the last 5 minutes.
// - Fail-closed: without PERSONAL_VAULT_ENABLED=true, the KEK and an allow-listed owner
//   (PERSONAL_VAULT_ALLOWED_SUBJECTS uuid or PERSONAL_VAULT_ALLOWED_EMAILS verified e-mail), nothing runs.
// - Secrets never reach logs, analytics, AI/MCP context or error bodies.
import {
  generatePersonalVaultKey,wrapPersonalVaultKey,unwrapPersonalVaultKey,
  encryptPersonalVaultSecret,decryptPersonalVaultSecret,personalCredentialVaultReady,
} from './personal-credential-vault.js';

export const VAULT_API_PREFIX='/api/vault';
export const VAULT_FRESH_AUTH_SECONDS=300;
// Pinned EKODI vault autofill extension (tools/ekodi-vault-extension, key in its manifest).
export const VAULT_EXTENSION_ORIGIN='chrome-extension://paklchpkapfiaanegpmnnaglfnkmbjlm';
const SECRET_KINDS=new Set(['password','recovery_code','api_key','totp_seed','secure_note']);
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const LIMITS=Object.freeze({site_url:300,display_name:80,account_label:80,login_hint:160,note:500,secret:4000});

const headers=Object.freeze({'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-robots-tag':'noindex, nofollow, noarchive','x-ekodi-vault':'PERSONAL-CREDENTIAL-VAULT-001'});
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const fail=(error,status)=>reply({ok:false,error},status);

function allowedSubjects(env){
  return new Set(String(env?.PERSONAL_VAULT_ALLOWED_SUBJECTS||'').split(',').map(s=>s.trim().toLowerCase()).filter(s=>UUID_RE.test(s)));
}
const EMAIL_RE=/^[^\s@,]{1,64}@[^\s@,]{1,190}\.[a-z]{2,}$/i;
function allowedEmails(env){
  return new Set(String(env?.PERSONAL_VAULT_ALLOWED_EMAILS||'').split(',').map(s=>s.trim().toLowerCase()).filter(s=>EMAIL_RE.test(s)));
}
export function vaultActorAllowed(env,actor){
  if(!actor)return false;
  if(allowedSubjects(env).has(actor.id))return true;
  return Boolean(actor.emailVerified&&actor.email&&allowedEmails(env).has(actor.email));
}
export function vaultActivation(env){
  if(String(env?.PERSONAL_VAULT_ENABLED||'')!=='true')return {ok:false,reason:'vault_not_enabled'};
  if(!personalCredentialVaultReady(env))return {ok:false,reason:'vault_key_missing'};
  if(!allowedSubjects(env).size&&!allowedEmails(env).size)return {ok:false,reason:'vault_owner_not_configured'};
  if(!env?.SUPABASE_URL||!env?.SUPABASE_PUBLISHABLE_KEY)return {ok:false,reason:'vault_data_unavailable'};
  return {ok:true};
}

function decodeJwtPayload(token){
  try{
    const part=String(token).split('.')[1]||'';
    const normal=part.replace(/-/g,'+').replace(/_/g,'/');
    return JSON.parse(atob(normal+'='.repeat((4-normal.length%4)%4)));
  }catch{return null}
}
// Latest sign-in moment of this session: the newest amr timestamp (Supabase), else iat.
export function lastSignInSeconds(payload){
  const stamps=(Array.isArray(payload?.amr)?payload.amr:[]).map(a=>Number(a?.timestamp)).filter(Number.isFinite);
  return stamps.length?Math.max(...stamps):Number(payload?.iat)||0;
}
export function isFreshSignIn(payload,nowSeconds=Math.floor(Date.now()/1000)){
  const at=lastSignInSeconds(payload);
  return at>0&&nowSeconds-at>=-60&&nowSeconds-at<=VAULT_FRESH_AUTH_SECONDS;
}

function clean(value,max){
  const text=String(value??'').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,'').trim();
  return text.length>max?null:text;
}
// Accepts 'missionfund.org', 'www.x.kr', 'http://…' or 'https://…' and stores https://host/path.
export function normalizeSiteUrl(value){
  const text=clean(value,LIMITS.site_url);
  if(text===null)return null;
  if(!text)return '';
  let candidate=text.replace(/^(https?):\/\/?/i,(m,scheme)=>scheme.toLowerCase()+'://');
  if(!/^[a-z][a-z0-9+.-]*:/i.test(candidate)||/^[a-z0-9-]+(\.[a-z0-9-]+)*:\d+/i.test(candidate))candidate='https://'+candidate.replace(/^\/+/,'');
  try{
    const u=new URL(candidate);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password)return null;
    const host=u.hostname.toLowerCase();
    if(!host.includes('.')||host.endsWith('.'))return null;
    u.protocol='https:';
    const path=u.pathname==='/'?'/':u.pathname;
    return (`https://${u.host}${path}`).slice(0,LIMITS.site_url);
  }catch{return null}
}
const cleanSite=normalizeSiteUrl;

// Same registrable site: exact host, or one host is a sub-domain of the other
// An item saved for missionfund.org also offers itself on on.missionfund.org, never the reverse.
export function siteMatchesHost(siteUrl,host){
  if(!siteUrl||!/^[a-z0-9.-]{3,253}$/.test(host)||!host.includes('.'))return false;
  let saved='';
  try{saved=new URL(siteUrl).hostname.toLowerCase()}catch{return false}
  const strip=h=>h.replace(/^www\./,'');
  const a=strip(saved),b=strip(host);
  return a.includes('.')&&(a===b||b.endsWith('.'+a));
}
export function validateNewItem(body){
  if(!body||typeof body!=='object')return {ok:false,error:'invalid_body'};
  const kind=String(body.secret_kind||'password');
  if(!SECRET_KINDS.has(kind))return {ok:false,error:'invalid_secret_kind'};
  const secret=typeof body.secret==='string'?body.secret:'';
  if(!secret||secret.length>LIMITS.secret)return {ok:false,error:'invalid_secret'};
  const item={
    site_url:cleanSite(body.site_url),
    display_name:clean(body.display_name,LIMITS.display_name),
    account_label:clean(body.account_label,LIMITS.account_label),
    login_hint:clean(body.login_hint,LIMITS.login_hint),
    note:clean(body.note,LIMITS.note),
    secret_kind:kind,
  };
  for(const [key,value] of Object.entries(item))if(value===null)return {ok:false,error:'invalid_'+key};
  if(!item.display_name)return {ok:false,error:'invalid_display_name'};
  return {ok:true,item,secret};
}

function rest(env,token,path,init={}){
  const base=String(env.SUPABASE_URL).replace(/\/$/,'');
  return fetch(`${base}/rest/v1/${path}`,{...init,headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`,'content-type':'application/json',accept:'application/json',...(init.headers||{})}});
}
async function rows(response){if(!response.ok)throw Object.assign(new Error('vault_data_error'),{status:502});return response.json()}
async function audit(env,token,action,itemId=null){
  try{await rest(env,token,'personal_vault_audit',{method:'POST',headers:{prefer:'return=minimal'},body:JSON.stringify({action,item_id:itemId})})}catch{}
}

async function authenticate(request,env){
  const auth=request.headers.get('authorization')||'';
  const token=auth.startsWith('Bearer ')?auth.slice(7).trim():'';
  if(!token||token.length>4096)return null;
  const base=String(env.SUPABASE_URL).replace(/\/$/,'');
  const res=await fetch(`${base}/auth/v1/user`,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`}});
  if(!res.ok)return null;
  const user=await res.json().catch(()=>null);
  const payload=decodeJwtPayload(token);
  const id=String(user?.id||'').toLowerCase();
  if(!UUID_RE.test(id)||String(payload?.sub||'').toLowerCase()!==id)return null;
  const email=String(user?.email||'').trim().toLowerCase();
  const emailVerified=Boolean(user?.email_confirmed_at||user?.confirmed_at);
  return {id,token,payload,email,emailVerified};
}

// A person uses a vault shared with them when there is one, otherwise their own.
// The vault owner's id is always the encryption context, so every member decrypts the same items.
async function vaultKey(env,actor,{create=false}={}){
  const found=await rows(await rest(env,actor.token,'personal_vault_keys?select=owner_id,vault_id,wrapped_key,wrapped_iv,key_version&order=created_at.asc&limit=20'));
  // A vault shared with this person wins: both top administrators then always see one vault.
  const k=found.find(r=>String(r.owner_id).toLowerCase()!==actor.id)||found[0];
  if(k){
    const ownerId=String(k.owner_id).toLowerCase();
    const dek=await unwrapPersonalVaultKey(env,{ownerPersonId:ownerId,vaultId:k.vault_id,wrappedKey:k.wrapped_key,iv:k.wrapped_iv,keyVersion:k.key_version});
    return {vaultId:k.vault_id,ownerId,dek,isOwner:ownerId===actor.id};
  }
  if(!create)return null;
  const vaultId=crypto.randomUUID();
  const dek=generatePersonalVaultKey();
  const wrapped=await wrapPersonalVaultKey(env,{ownerPersonId:actor.id,vaultId,dek});
  const res=await rest(env,actor.token,'personal_vault_keys',{method:'POST',headers:{prefer:'return=minimal'},body:JSON.stringify({vault_id:vaultId,wrapped_key:wrapped.wrappedKey,wrapped_iv:wrapped.iv,key_version:wrapped.keyVersion})});
  if(!res.ok)throw Object.assign(new Error('vault_data_error'),{status:502});
  await audit(env,actor.token,'vault_created');
  return {vaultId,ownerId:actor.id,dek,isOwner:true};
}

async function isVaultMember(env,actor){
  if(!actor.email||!actor.emailVerified)return false;
  const found=await rows(await rest(env,actor.token,`personal_vault_members?select=vault_id&member_email=eq.${encodeURIComponent(actor.email)}&limit=1`));
  return found.length>0;
}
export function normalizeMemberEmail(value){
  const email=String(value??'').trim().toLowerCase();
  return EMAIL_RE.test(email)&&email.length<=254?email:null;
}

const LIST_FIELDS='id,site_url,display_name,account_label,login_hint,secret_kind,note,created_at';

export async function handlePersonalVaultApi(request,env){
  const url=new URL(request.url);
  if(url.pathname!==VAULT_API_PREFIX&&!url.pathname.startsWith(VAULT_API_PREFIX+'/'))return null;
  const sub=url.pathname.slice(VAULT_API_PREFIX.length);
  if(sub==='/status'&&request.method==='GET'){
    const state=vaultActivation(env);
    return reply({ok:true,enabled:state.ok,reason:state.ok?null:state.reason,freshAuthSeconds:VAULT_FRESH_AUTH_SECONDS,aiAccess:false});
  }
  const state=vaultActivation(env);
  if(!state.ok)return fail(state.reason,503);
  if(request.method!=='GET'&&request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'&&request.method!=='DELETE')return fail('json_required',415);
  // Same-origin browser calls only: refuse cross-site requests.
  const origin=request.headers.get('origin');
  if(origin&&origin!==url.origin&&origin!=='https://ekodi.kr'&&origin!==VAULT_EXTENSION_ORIGIN)return fail('origin_forbidden',403);
  let actor;
  try{actor=await authenticate(request,env)}catch{return fail('auth_unavailable',502)}
  if(!actor)return fail('auth_required',401);
  let allowed=vaultActorAllowed(env,actor);
  if(!allowed){try{allowed=await isVaultMember(env,actor)}catch{allowed=false}}
  if(!allowed)return fail('vault_not_enabled_for_account',403);
  try{
    if(sub==='/items'&&request.method==='GET'){
      const raw=await rows(await rest(env,actor.token,`personal_vault_items?select=${LIST_FIELDS}&order=created_at.desc&limit=200`));
      // Defence in depth: project again so ciphertext can never leave through the list.
      const fields=LIST_FIELDS.split(',');
      let items=raw.map(row=>Object.fromEntries(fields.map(f=>[f,row?.[f]??''])));
      const host=String(url.searchParams.get('host')||'').trim().toLowerCase();
      if(host)items=items.filter(item=>siteMatchesHost(item.site_url,host));
      const keys=await rows(await rest(env,actor.token,'personal_vault_keys?select=owner_id&limit=20'));
      const own=keys.some(k=>String(k.owner_id).toLowerCase()===actor.id);
      return reply({ok:true,items,freshSignIn:isFreshSignIn(actor.payload),role:own?'owner':(keys.length?'member':'owner')});
    }
    if(sub==='/members'&&request.method==='GET'){
      const key=await vaultKey(env,actor);
      if(!key||!key.isOwner)return reply({ok:true,members:[],canManage:false});
      const members=await rows(await rest(env,actor.token,`personal_vault_members?select=member_email,created_at&vault_id=eq.${key.vaultId}&order=created_at.asc`));
      return reply({ok:true,members:members.map(m=>({email:m.member_email,created_at:m.created_at})),canManage:true});
    }
    if(sub==='/members'&&(request.method==='POST'||request.method==='DELETE')){
      if(!isFreshSignIn(actor.payload))return fail('reauth_required',401);
      const body=await request.json().catch(()=>null);
      const email=normalizeMemberEmail(body?.email);
      if(!email)return fail('invalid_email',400);
      if(email===actor.email)return fail('invalid_email',400);
      const key=await vaultKey(env,actor,{create:request.method==='POST'});
      if(!key||!key.isOwner)return fail('owner_only',403);
      if(request.method==='POST'){
        const res=await rest(env,actor.token,'personal_vault_members',{method:'POST',headers:{prefer:'return=minimal,resolution=ignore-duplicates'},body:JSON.stringify({vault_id:key.vaultId,member_email:email})});
        if(!res.ok)return fail('vault_data_error',502);
        await audit(env,actor.token,'member_added');
        return reply({ok:true},201);
      }
      const res=await rest(env,actor.token,`personal_vault_members?vault_id=eq.${key.vaultId}&member_email=eq.${encodeURIComponent(email)}`,{method:'DELETE',headers:{prefer:'return=representation'}});
      const removed=await rows(res);
      if(!removed.length)return fail('not_found',404);
      await audit(env,actor.token,'member_removed');
      return reply({ok:true});
    }
    if(sub==='/items'&&request.method==='POST'){
      const body=await request.json().catch(()=>null);
      const checked=validateNewItem(body);
      if(!checked.ok)return fail(checked.error,400);
      const key=await vaultKey(env,actor,{create:true});
      const itemId=crypto.randomUUID();
      const sealed=await encryptPersonalVaultSecret(key.dek,{ownerPersonId:key.ownerId,vaultId:key.vaultId,itemId,kind:checked.item.secret_kind,value:checked.secret});
      const res=await rest(env,actor.token,'personal_vault_items',{method:'POST',headers:{prefer:'return=minimal'},body:JSON.stringify({id:itemId,vault_id:key.vaultId,...checked.item,secret_ciphertext:sealed.ciphertext,secret_iv:sealed.iv,schema_version:sealed.schemaVersion})});
      if(!res.ok)return fail('vault_data_error',502);
      await audit(env,actor.token,'item_created',itemId);
      return reply({ok:true,id:itemId},201);
    }
    const match=sub.match(/^\/items\/([0-9a-f-]{36})(\/reveal)?$/);
    if(match&&UUID_RE.test(match[1])){
      const itemId=match[1];
      const reveal=Boolean(match[2]);
      if((reveal&&request.method==='POST')||(!reveal&&request.method==='DELETE')){
        if(!isFreshSignIn(actor.payload)){
          await audit(env,actor.token,'reveal_denied',itemId);
          return fail('reauth_required',401);
        }
        if(!reveal){
          const res=await rest(env,actor.token,`personal_vault_items?id=eq.${itemId}`,{method:'DELETE',headers:{prefer:'return=representation'}});
          const deleted=await rows(res);
          if(!deleted.length)return fail('not_found',404);
          await audit(env,actor.token,'item_deleted',itemId);
          return reply({ok:true});
        }
        const found=await rows(await rest(env,actor.token,`personal_vault_items?id=eq.${itemId}&select=id,vault_id,secret_kind,secret_ciphertext,secret_iv,schema_version&limit=1`));
        if(!found[0])return fail('not_found',404);
        const key=await vaultKey(env,actor);
        if(!key||key.vaultId!==found[0].vault_id)return fail('not_found',404);
        const secret=await decryptPersonalVaultSecret(key.dek,{ownerPersonId:key.ownerId,vaultId:key.vaultId,itemId,kind:found[0].secret_kind,ciphertext:found[0].secret_ciphertext,iv:found[0].secret_iv,schemaVersion:found[0].schema_version});
        await audit(env,actor.token,'item_revealed',itemId);
        return reply({ok:true,secret,maskAfterSeconds:30});
      }
    }
    return fail('not_found',404);
  }catch(error){
    // Bounded error code only: never a secret, ciphertext or stack.
    const code=/^(vault_data_error|PERSONAL_CREDENTIAL_KEK_VERSION_MISMATCH)$/.test(error?.message)?String(error.message).toLowerCase():'vault_operation_failed';
    return fail(code,error?.status||500);
  }
}
