import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { authorizeUrl, federatedAuthEmail, verifyAppleCode, verifyKakaoCode, verifyNaverCode, type VerifiedIdentity } from "./federated-providers.ts";

const SUPABASE_URL=Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_CLIENT_IDS={
  development:"483044030492-qvk96u0rvptsshat0pi8g522puq9ju16.apps.googleusercontent.com",
  staging:"483044030492-j9dml7tsb7vq4a4ud041ttctavlgdskg.apps.googleusercontent.com",
  production:"483044030492-ej1ie2boa4e01lglm75e9q1r6m25pkp2.apps.googleusercontent.com",
} as const;
const IDENTITY_ENV=String(Deno.env.get("EKODI_ENVIRONMENT")||Deno.env.get("ENVIRONMENT")||"production").trim().toLowerCase();
const GOOGLE_CLIENT_ID=String(Deno.env.get("GOOGLE_CLIENT_ID")||GOOGLE_CLIENT_IDS[IDENTITY_ENV as keyof typeof GOOGLE_CLIENT_IDS]||"").trim();
if(!Object.values(GOOGLE_CLIENT_IDS).includes(GOOGLE_CLIENT_ID as any))throw new Error("google_client_id_not_allowed_for_ekodi_environment");
const GOOGLE_ISSUERS=new Set(["accounts.google.com","https://accounts.google.com"]);
const GOOGLE_JWKS_URL="https://www.googleapis.com/oauth2/v3/certs";
const AUTH_ORIGINS=new Set(["https://ekodi.kr"]);
const CHALLENGE_MINUTES=10;
const admin=createClient(SUPABASE_URL,SERVICE_ROLE,{auth:{persistSession:false}});
const encoder=new TextEncoder();
let googleJwksCache:{keys:any[],expiresAt:number}={keys:[],expiresAt:0};

type ProviderAdapter={
  id:string;
  clientId?:string;
  redirect?:boolean;
  authorizeUrl?:(nonce:string)=>string;
  verify:(credential:string,nonce:string)=>Promise<VerifiedIdentity>;
};

const cors=(req:Request)=>{
  const origin=req.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin":origin&&AUTH_ORIGINS.has(origin)?origin:"null",
    "Access-Control-Allow-Headers":"content-type, apikey, x-client-info, authorization",
    "Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS",
    "Vary":"Origin"
  };
};
const json=(req:Request,body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors(req),"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const hex=(bytes:Uint8Array)=>[...bytes].map(b=>b.toString(16).padStart(2,"0")).join("");
async function sha256(value:string){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(value))))}
function b64bytes(value:string){const normalized=value.replace(/-/g,"+").replace(/_/g,"/");const padded=normalized+"=".repeat((4-normalized.length%4)%4);const binary=atob(padded);return Uint8Array.from(binary,c=>c.charCodeAt(0));}
function b64json(value:string){return JSON.parse(new TextDecoder().decode(b64bytes(value)));}

async function getGoogleKeys(){
  if(googleJwksCache.expiresAt>Date.now()&&googleJwksCache.keys.length)return googleJwksCache.keys;
  const r=await fetch(GOOGLE_JWKS_URL,{headers:{accept:"application/json"}});
  if(!r.ok)throw new Error("google_keys_unavailable");
  const d=await r.json();
  const maxAge=Number((r.headers.get("cache-control")||"").match(/max-age=(\d+)/)?.[1]||300);
  googleJwksCache={keys:Array.isArray(d.keys)?d.keys:[],expiresAt:Date.now()+Math.max(60,maxAge)*1000};
  return googleJwksCache.keys;
}
async function verifyGoogleSignature(jwk:any,h:string,p:string,s:string,payload:any,nonce:string){
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  const ok=await crypto.subtle.verify({name:"RSASSA-PKCS1-v1_5"},key,b64bytes(s),encoder.encode(`${h}.${p}`));
  if(!ok)throw new Error("google_signature_invalid");
  const now=Math.floor(Date.now()/1000);
  const aud=Array.isArray(payload.aud)?payload.aud.includes(GOOGLE_CLIENT_ID):payload.aud===GOOGLE_CLIENT_ID;
  if(!aud)throw new Error("google_audience_invalid");
  if(!GOOGLE_ISSUERS.has(payload.iss))throw new Error("google_issuer_invalid");
  if(!Number.isFinite(Number(payload.exp))||Number(payload.exp)<=now)throw new Error("google_token_expired");
  if(Number(payload.iat||now)>now+300)throw new Error("google_token_time_invalid");
  if(!payload.sub||!payload.email||payload.email_verified!==true)throw new Error("verified_google_email_required");
  if(payload.nonce!==nonce)throw new Error("google_nonce_invalid");
  return payload;
}
async function verifyGoogle(token:string,nonce:string):Promise<VerifiedIdentity>{
  const parts=String(token||"").split(".");
  if(parts.length!==3)throw new Error("google_token_invalid");
  const [h,p,s]=parts,header=b64json(h),payload=b64json(p);
  if(header.alg!=="RS256"||!header.kid)throw new Error("google_header_invalid");
  let keys=await getGoogleKeys();
  let jwk=keys.find((k:any)=>k.kid===header.kid&&k.kty==="RSA");
  if(!jwk){googleJwksCache.expiresAt=0;keys=await getGoogleKeys();jwk=keys.find((k:any)=>k.kid===header.kid&&k.kty==="RSA");}
  if(!jwk)throw new Error("google_key_not_found");
  const verified=await verifyGoogleSignature(jwk,h,p,s,payload,nonce);
  return {
    subject:String(verified.sub),
    email:String(verified.email).trim().toLowerCase(),
    emailVerified:verified.email_verified===true,
    displayName:String(verified.name||"").slice(0,120)||null
  };
}

// ── Redirect (authorization-code) providers: Naver, Kakao, Apple ──────────────────
// Dormant by default. A provider can sign anyone in only when BOTH gates open:
//   1) its secrets are present in this function's environment (adapter is registered), and
//   2) public.identity_providers.enabled = true for it (operator switch).
// Every provider resolves to the same EKODI account model (people + login_identities);
// login_identities.provider records which path a person authenticated through.
const FEDERATED_REDIRECT_URI=String(Deno.env.get("EKODI_FEDERATED_REDIRECT_URI")||"https://ekodi.kr/auth/").trim();
const envValue=(name:string)=>String(Deno.env.get(name)||"").trim();

const adapters=new Map<string,ProviderAdapter>([
  ["google",{id:"google",clientId:GOOGLE_CLIENT_ID,verify:verifyGoogle}]
]);
{
  const naverId=envValue("NAVER_CLIENT_ID"),naverSecret=envValue("NAVER_CLIENT_SECRET");
  if(naverId&&naverSecret)adapters.set("naver",{
    id:"naver",clientId:naverId,redirect:true,
    authorizeUrl:(nonce)=>authorizeUrl("https://nid.naver.com/oauth2.0/authorize",{response_type:"code",client_id:naverId,redirect_uri:FEDERATED_REDIRECT_URI,state:nonce}),
    verify:(code,nonce)=>verifyNaverCode(code,nonce,{clientId:naverId,clientSecret:naverSecret})
  });
  const kakaoId=envValue("KAKAO_REST_API_KEY"),kakaoSecret=envValue("KAKAO_CLIENT_SECRET");
  if(kakaoId)adapters.set("kakao",{
    id:"kakao",clientId:kakaoId,redirect:true,
    authorizeUrl:(nonce)=>authorizeUrl("https://kauth.kakao.com/oauth/authorize",{response_type:"code",client_id:kakaoId,redirect_uri:FEDERATED_REDIRECT_URI,state:nonce}),
    verify:(code,nonce)=>verifyKakaoCode(code,nonce,{clientId:kakaoId,clientSecret:kakaoSecret,redirectUri:FEDERATED_REDIRECT_URI})
  });
  // Apple needs a paid Apple Developer Program membership; it stays unregistered until
  // all four values are synced, and off until identity_providers.enabled is switched on.
  const apple={servicesId:envValue("APPLE_SERVICES_ID"),teamId:envValue("APPLE_TEAM_ID"),keyId:envValue("APPLE_KEY_ID"),privateKey:envValue("APPLE_PRIVATE_KEY")};
  if(apple.servicesId&&apple.teamId&&apple.keyId&&apple.privateKey)adapters.set("apple",{
    id:"apple",clientId:apple.servicesId,redirect:true,
    authorizeUrl:(nonce)=>authorizeUrl("https://appleid.apple.com/auth/authorize",{response_type:"code",response_mode:"query",client_id:apple.servicesId,redirect_uri:FEDERATED_REDIRECT_URI,state:nonce}),
    verify:(code,nonce)=>verifyAppleCode(code,nonce,{...apple,redirectUri:FEDERATED_REDIRECT_URI})
  });
}

async function authEmailFor(provider:string,profile:VerifiedIdentity){
  return adapters.get(provider)?.redirect?await federatedAuthEmail(provider,profile.subject):profile.email;
}
async function contactEmailFor(provider:string,profile:VerifiedIdentity){
  return profile.email||await federatedAuthEmail(provider,profile.subject);
}

async function enabledProvider(provider:string){
  const normalized=String(provider||"").trim().toLowerCase();
  const adapter=adapters.get(normalized);
  if(!adapter)return null;
  const {data,error}=await admin.from("identity_providers")
    .select("provider,display_name,strategy,enabled,supports_login,supports_link,requires_verified_email,sort_order")
    .eq("provider",normalized)
    .eq("enabled",true)
    .maybeSingle();
  if(error)throw error;
  return data?{...data,adapter}:null;
}

async function listProviders(req:Request){
  const {data,error}=await admin.from("identity_providers")
    .select("provider,display_name,strategy,supports_login,supports_link,requires_verified_email,sort_order")
    .eq("enabled",true)
    .order("sort_order",{ascending:true});
  if(error)throw error;
  const providers=(data??[]).filter((row:any)=>adapters.has(row.provider)).map((row:any)=>({
    id:row.provider,
    name:row.display_name,
    redirect:adapters.get(row.provider)?.redirect===true,
    strategy:row.strategy,
    supportsLogin:row.supports_login,
    supportsLink:row.supports_link,
    requiresVerifiedEmail:row.requires_verified_email
  }));
  return json(req,{providers},200);
}

// Operator readiness: which login paths have their keys installed and which are switched on.
// Booleans only — never key material. Lets the release lane and admins confirm that keys
// synced from repository secrets actually reached this function before a path is enabled.
async function providerReadiness(req:Request){
  const {data,error}=await admin.from("identity_providers")
    .select("provider,display_name,enabled,sort_order")
    .order("sort_order",{ascending:true});
  if(error)throw error;
  const providers=(data??[]).map((row:any)=>({
    id:row.provider,
    name:row.display_name,
    keysInstalled:adapters.has(row.provider),
    enabled:row.enabled===true,
    live:row.enabled===true&&adapters.has(row.provider)
  }));
  return json(req,{providers},200);
}

async function currentUser(req:Request){
  const authorization=req.headers.get("Authorization")||"";
  if(!authorization.startsWith("Bearer "))return null;
  const {data,error}=await admin.auth.getUser(authorization.slice(7));
  if(error||!data.user)return null;
  return data.user;
}

async function personForUser(userId:string){
  const {data,error}=await admin.from("login_identities").select("person_id").eq("auth_user_id",userId).eq("status","active").maybeSingle();
  if(error)throw error;
  return data?.person_id??null;
}

async function ekodiIdForPerson(personId:string|null){
  if(!personId)return null;
  const {data,error}=await admin.from("people").select("ekodi_id").eq("id",personId).maybeSingle();
  if(error)throw error;
  return data?.ekodi_id??null;
}

async function writeIdentityAudit(personId:string|null,authUserId:string|null,action:string,provider:string|null,identityId:string|null=null,metadata:Record<string,unknown>={}){
  const {error}=await admin.from("identity_audit_logs").insert({person_id:personId,auth_user_id:authUserId,action,provider,identity_id:identityId,metadata});
  if(error)console.error("identity audit",error.message);
}

// AUTH-HYBRID-002 (2026-12-04): new-device login notice (hybrid login recommendation 1).
// A coarse, privacy-light device profile (OS · browser · form factor) is derived from the
// User-Agent only; no IP, no fingerprinting script, nothing stored in the browser. The device
// key is a per-Person hash, so it cannot be correlated across people. Detection never blocks
// login: any failure returns null and the login proceeds exactly as before.
function loginDeviceProfile(req:Request){
  const ua=String(req.headers.get("User-Agent")||"").slice(0,400);
  const os=/Windows/i.test(ua)?"Windows":/iPhone|iPad|iPod/i.test(ua)?"iOS":/Android/i.test(ua)?"Android":/CrOS/i.test(ua)?"ChromeOS":/Mac OS X|Macintosh/i.test(ua)?"macOS":/Linux/i.test(ua)?"Linux":"기타";
  const browser=/KAKAOTALK/i.test(ua)?"카카오톡":/NAVER/i.test(ua)?"네이버앱":/SamsungBrowser/i.test(ua)?"삼성 인터넷":/Whale/i.test(ua)?"웨일":/Edg(e|A|iOS)?\//i.test(ua)?"Edge":/Firefox|FxiOS/i.test(ua)?"Firefox":/Chrome|CriOS/i.test(ua)?"Chrome":/Safari/i.test(ua)?"Safari":"기타";
  const kind=/iPad|Tablet/i.test(ua)?"tablet":/Mobi|iPhone|Android/i.test(ua)?"mobile":"desktop";
  return {label:`${os} · ${browser}`,kind,os,browser};
}
async function loginDeviceNotice(personId:string|null,req:Request){
  if(!personId)return null;
  try{
    const device=loginDeviceProfile(req);
    const deviceKey=(await sha256(`ekodi-login-device:v1:${personId}:${device.os}:${device.browser}:${device.kind}`)).slice(0,32);
    const {data,error}=await admin.from("identity_audit_logs").select("metadata").eq("person_id",personId).eq("action","identity.login").order("created_at",{ascending:false}).limit(200);
    if(error)throw error;
    const rows=data||[];
    const tracked=rows.some((row:any)=>typeof row?.metadata?.deviceKey==="string");
    const known=rows.some((row:any)=>row?.metadata?.deviceKey===deviceKey);
    // The first tracked login after this release only learns the device; it never alarms.
    return {deviceKey,deviceLabel:device.label,deviceKind:device.kind,newDevice:tracked&&!known};
  }catch(e){
    console.error("login device notice",String((e as any)?.message||e));
    return null;
  }
}

async function issueChallenge(req:Request,provider:string,purpose:"login"|"link",initiatorUserId:string|null=null){
  const config=await enabledProvider(provider);
  if(!config)return json(req,{error:"provider_unavailable"},404);
  if(purpose==="login"&&!config.supports_login)return json(req,{error:"provider_login_disabled"},403);
  if(purpose==="link"&&!config.supports_link)return json(req,{error:"provider_link_disabled"},403);
  const nonce=hex(crypto.getRandomValues(new Uint8Array(24)));
  const nonceHash=await sha256(nonce);
  const now=new Date(),expires=new Date(now.getTime()+CHALLENGE_MINUTES*60*1000);
  const storedPurpose=purpose==="login"?"login":`link_${provider}`;
  await admin.from("identity_challenges").delete().lte("expires_at",now.toISOString());
  const {error}=await admin.from("identity_challenges").insert({nonce_hash:nonceHash,expires_at:expires.toISOString(),purpose:storedPurpose,provider,initiator_user_id:initiatorUserId});
  if(error)throw error;
  return json(req,{provider,nonce,clientId:config.adapter.clientId??null,authorizeUrl:config.adapter.authorizeUrl?.(nonce)??null,expiresAt:expires.toISOString(),purpose},201);
}

async function consumeChallenge(nonce:string,provider:string,purpose:"login"|"link",initiatorUserId:string|null=null){
  if(!/^[a-f0-9]{48}$/i.test(nonce))return false;
  const hash=await sha256(nonce),now=new Date().toISOString();
  const storedPurpose=purpose==="login"?"login":`link_${provider}`;
  let query=admin.from("identity_challenges").select("nonce_hash,initiator_user_id,purpose,provider").eq("nonce_hash",hash).eq("purpose",storedPurpose).eq("provider",provider).gt("expires_at",now);
  query=initiatorUserId?query.eq("initiator_user_id",initiatorUserId):query.is("initiator_user_id",null);
  const {data}=await query.maybeSingle();
  if(!data)return false;
  await admin.from("identity_challenges").delete().eq("nonce_hash",hash);
  return true;
}

async function issueSupabaseLink(email:string){
  const {data,error}=await admin.auth.admin.generateLink({type:"magiclink",email});
  if(error||!data?.properties?.hashed_token||!data.user?.id){
    console.error("generateLink",error?.message||"missing_link_properties");
    throw new Error("identity_session_issue_failed");
  }
  return {user:data.user,tokenHash:data.properties.hashed_token};
}

async function syncPerson(userId:string){
  const {error}=await admin.rpc("sync_person_access",{p_auth_user_id:userId});
  if(error)throw error;
}

async function platformAdminForUser(userId:string){
  const {data,error}=await admin.from("profiles").select("platform_admin").eq("user_id",userId).maybeSingle();
  if(error){console.error("platform admin lookup",error.message);return false;}
  return data?.platform_admin===true;
}

async function recordEmailVerification(provider:string,subject:string,verified:boolean){
  // Only verified emails may satisfy email-keyed grants (see sync_person_access).
  const {error}=await admin.from("login_identities").update({email_verified:verified})
    .eq("provider",provider).eq("provider_subject",subject).eq("status","active");
  if(!error)return;
  // Google rows are verified by default, so a deployment that briefly precedes the
  // email_verified migration must not block Google sign-in. Other paths fail closed.
  if(provider==="google"&&verified){console.error("email_verified update skipped",error.message);return;}
  throw error;
}

async function accountProof(userId:string){
  const {data,error}=await admin.rpc("ekodi_account_for_auth_user",{p_auth_user_id:userId});
  if(error){console.error("ekodi_account_for_auth_user",error.message);return null;}
  return data??null;
}

// Redirect-provider logins (Naver, Kakao) sign the person into the EKODI account's
// primary auth user when one exists, so every feature — including those historically
// bound to a Google identity — sees the same account. The primary is preferred, then
// a Google identity, then the oldest link. A person with only this login path keeps
// its own auth user.
async function canonicalAccountSession(personId:string|null,link:{user:any;tokenHash:string}){
  if(!personId)return {...link,canonical:false};
  const {data,error}=await admin.from("login_identities")
    .select("auth_user_id,provider,is_primary,linked_at")
    .eq("person_id",personId).eq("status","active")
    .order("is_primary",{ascending:false}).order("linked_at",{ascending:true});
  if(error)throw error;
  const rows=data??[];
  const primary=rows.find((r:any)=>r.is_primary)??rows.find((r:any)=>r.provider==="google")??rows[0];
  if(!primary||primary.auth_user_id===link.user.id)return {...link,canonical:false};
  const {data:target,error:targetError}=await admin.auth.admin.getUserById(primary.auth_user_id);
  const email=String(target?.user?.email||"").trim().toLowerCase();
  if(targetError||!email){console.error("canonical account session",targetError?.message||"missing_email");return {...link,canonical:false};}
  const canonical=await issueSupabaseLink(email);
  if(canonical.user.id!==primary.auth_user_id){
    console.error("canonical account session mismatch",{expected:primary.auth_user_id,got:canonical.user.id});
    return {...link,canonical:false};
  }
  await syncPerson(canonical.user.id);
  return {...canonical,canonical:true};
}

async function exchangeProvider(req:Request,provider:string){
  const config=await enabledProvider(provider);
  if(!config)return json(req,{error:"provider_unavailable"},404);
  const body=await req.json().catch(()=>({}));
  const nonce=String(body?.nonce||"").trim();
  const credential=String(body?.credential||"").trim();
  if(!nonce||!credential)return json(req,{error:"credential_and_nonce_required"},400);
  if(!(await consumeChallenge(nonce,provider,"login",null)))return json(req,{error:"challenge_expired_or_used"},400);
  const profile=await config.adapter.verify(credential,nonce);
  if(config.requires_verified_email&&!profile.emailVerified)return json(req,{error:"verified_email_required"},400);
  const contactEmail=await contactEmailFor(provider,profile);
  const link=await issueSupabaseLink(await authEmailFor(provider,profile));
  const {data:personId,error:personError}=await admin.rpc("ensure_person_identity",{
    p_auth_user_id:link.user.id,
    p_provider:provider,
    p_provider_subject:profile.subject,
    p_email:contactEmail,
    p_display_name:profile.displayName
  });
  if(personError){
    console.error("ensure_person_identity",personError.message);
    const conflict=/already_linked|subject_conflict|requires_relink/i.test(personError.message||"");
    return json(req,{error:conflict?"identity_conflict":"person_identity_failed"},conflict?409:500);
  }
  await recordEmailVerification(provider,profile.subject,provider==="google"||profile.emailVerified===true);
  await syncPerson(link.user.id);
  const {error:legacyError}=await admin.rpc("apply_preregistered_access",{p_user_id:link.user.id});
  if(legacyError)console.error("apply_preregistered_access",legacyError.message);
  // Whatever door was used, the session is the EKODI account's canonical session.
  const session=adapters.get(provider)?.redirect?await canonicalAccountSession(personId,link):{...link,canonical:false};
  const platformAdmin=await platformAdminForUser(session.user.id);
  const ekodiId=await ekodiIdForPerson(personId);
  const device=await loginDeviceNotice(personId,req);
  await writeIdentityAudit(personId,session.user.id,"identity.login",provider,null,{platformAdmin,canonicalSession:session.canonical,loginAuthUser:link.user.id,...(device||{})});
  if(device?.newDevice)await writeIdentityAudit(personId,session.user.id,"identity.new_device",provider,null,{deviceKey:device.deviceKey,deviceLabel:device.deviceLabel,deviceKind:device.deviceKind});
  return json(req,{ok:true,provider,accountSession:session.canonical,tokenHash:session.tokenHash,type:"email",platformAdmin,ekodiId,newDevice:device?.newDevice===true,deviceLabel:device?.deviceLabel||null,user:{email:contactEmail,name:profile.displayName}},200);
}

// EMAIL-ID-001: public signup never opens until an operator has verified the
// Supabase Auth Confirm Email setting, EKODI Mail custom SMTP and delivery.
// All flags are independently required. This is NOT the channel OAuth switch.
function emailPasswordReady(){
  return Deno.env.get("EKODI_EMAIL_PASSWORD_ENABLED")==="true" &&
    Deno.env.get("EKODI_AUTH_EMAIL_CONFIRM_VERIFIED")==="true" &&
    Deno.env.get("EKODI_AUTH_SMTP_VERIFIED")==="true";
}
function emailPasswordReadiness(req:Request){
  return json(req,{enabled:emailPasswordReady(),sender:"EKODI Mail"},200);
}

async function sessionHandoff(req:Request,user:any){
  const email=String(user?.email||"").trim().toLowerCase();
  if(!email)return json(req,{error:"verified_email_required"},400);
  const personBeforeHandoff=await personForUser(user.id);
  // Google logins also use email-backed Supabase magic-link sessions. Only an
  // UNPROVISIONED password-style email user must pass these additional gates;
  // never block already-linked Google identities just because app_metadata
  // reports "email" for their underlying Supabase Auth user.
  const newEmailPerson=!personBeforeHandoff&&user.app_metadata?.provider==="email";
  if(newEmailPerson){
    if(!emailPasswordReady())return json(req,{error:"email_password_unavailable"},503);
    if(!user.email_confirmed_at)return json(req,{error:"verified_email_required"},403);
  }
  // Gate the account *before* minting a one-use session link. Link ownership
  // must be checked before provisioning the EKODI Person as well.
  const link=await issueSupabaseLink(email);
  if(link.user.id!==user.id){
    console.error("session handoff user mismatch",{source:user.id,target:link.user.id});
    return json(req,{error:"session_identity_mismatch"},409);
  }
  let personId=personBeforeHandoff;
  // Never infer the person from matching email text.
  if(newEmailPerson){
    const {data:created,error:createError}=await admin.rpc("ensure_person_identity",{
      p_auth_user_id:user.id,
      p_provider:"email",
      p_provider_subject:user.id,
      p_email:email,
      p_display_name:null
    });
    if(createError||!created){
      console.error("email EKODI person provisioning",createError?.message||"no_person");
      return json(req,{error:"ekodi_identity_unavailable"},503);
    }
    await recordEmailVerification("email",user.id,true);
    await syncPerson(user.id);
    personId=await personForUser(user.id);
    if(personId!==created)return json(req,{error:"ekodi_identity_mismatch"},409);
  }
  if(user.app_metadata?.provider==="email"&&!personId)
    return json(req,{error:"ekodi_identity_required"},409);
  const ekodiId=await ekodiIdForPerson(personId);
  if(user.app_metadata?.provider==="email"&&!ekodiId)return json(req,{error:"ekodi_id_unavailable"},503);
  const platformAdmin=await platformAdminForUser(user.id);
  return json(req,{ok:true,tokenHash:link.tokenHash,type:"email",platformAdmin,ekodiId,user:{id:user.id,email}},200);
}

async function listIdentities(req:Request,userId:string){
  const personId=await personForUser(userId);
  if(!personId)return json(req,{person:null,identities:[],reloginRequired:true},200);
  const ekodiId=await ekodiIdForPerson(personId);
  const {data,error}=await admin.from("login_identities")
    .select("id,provider,email,is_primary,status,linked_at,last_seen_at,auth_user_id")
    .eq("person_id",personId)
    .eq("status","active")
    .order("is_primary",{ascending:false})
    .order("linked_at",{ascending:true});
  if(error)throw error;
  const identities=(data??[]).map((identity:any)=>({
    id:identity.id,
    provider:identity.provider,
    email:identity.email,
    is_primary:identity.is_primary,
    status:identity.status,
    linked_at:identity.linked_at,
    last_seen_at:identity.last_seen_at,
    is_current:identity.auth_user_id===userId
  }));
  const account=await accountProof(userId);
  const verifiedEmails=Array.isArray(account?.verified_emails)?account.verified_emails:[];
  return json(req,{person:{id:personId,ekodiId,verifiedEmails,accountEmail:verifiedEmails[0]??null,providers:account?.providers??[]},identities,reloginRequired:false},200);
}

async function beginLink(req:Request,userId:string,provider:string){
  if(!(await personForUser(userId)))return json(req,{error:"relogin_required"},409);
  return issueChallenge(req,provider,"link",userId);
}

async function finishLink(req:Request,userId:string,provider:string){
  const config=await enabledProvider(provider);
  if(!config)return json(req,{error:"provider_unavailable"},404);
  const body=await req.json().catch(()=>({}));
  const nonce=String(body?.nonce||"").trim();
  const credential=String(body?.credential||"").trim();
  if(!nonce||!credential)return json(req,{error:"credential_and_nonce_required"},400);
  if(!(await consumeChallenge(nonce,provider,"link",userId)))return json(req,{error:"challenge_expired_or_used"},400);

  const profile=await config.adapter.verify(credential,nonce);
  if(config.requires_verified_email&&!profile.emailVerified)return json(req,{error:"verified_email_required"},400);
  const contactEmail=await contactEmailFor(provider,profile);
  const target=await issueSupabaseLink(await authEmailFor(provider,profile));
  // A second provider can belong to a second independently registered Person,
  // with its own paid D1 subscriptions and recurring billing keys. Supabase
  // cannot atomically reconcile that external ledger. Do not merge Person rows
  // just because both OAuth proofs passed: manual billing/role/points review
  // must happen first. Linking a previously unclaimed identity remains allowed.
  const initiatorPersonId=await personForUser(userId);
  const targetPersonId=await personForUser(target.user.id);
  if(targetPersonId&&targetPersonId!==initiatorPersonId){
    await writeIdentityAudit(initiatorPersonId,userId,"identity.merge_review_required",provider,null,{
      independentAccount:true
    });
    // Both logins are now proven by the same person. Record an owner-decided merge
    // request with a read-only inventory; nothing is moved until the owner approves.
    const mergeRequest=initiatorPersonId?await openMergeRequest(initiatorPersonId,targetPersonId,userId,target.user.id,provider):null;
    return json(req,{error:"account_merge_review_required",mergeRequest},409);
  }
  const {data:personId,error:linkError}=await admin.rpc("link_person_identity",{
    p_initiator_user_id:userId,
    p_target_user_id:target.user.id,
    p_provider:provider,
    p_provider_subject:profile.subject,
    p_email:contactEmail,
    p_display_name:profile.displayName
  });
  if(linkError){
    console.error("link_person_identity",linkError.message);
    if(/account_merge_review_required/i.test(linkError.message||""))
      return json(req,{error:"account_merge_review_required"},409);
    const conflict=/already_linked|target_account|identity_already|requires_relink/i.test(linkError.message||"");
    return json(req,{error:conflict?"identity_already_linked":"identity_link_failed"},conflict?409:500);
  }

  await recordEmailVerification(provider,profile.subject,provider==="google"||profile.emailVerified===true);
  await syncPerson(userId);
  if(target.user.id!==userId)await syncPerson(target.user.id);
  await writeIdentityAudit(personId,userId,"identity.linked",provider,null,{targetUserDifferent:target.user.id!==userId});
  const ekodiId=await ekodiIdForPerson(personId);
  const {data}=await admin.from("login_identities")
    .select("id,provider,email,is_primary,status,linked_at,last_seen_at")
    .eq("person_id",personId)
    .eq("status","active")
    .order("is_primary",{ascending:false})
    .order("linked_at",{ascending:true});
  return json(req,{ok:true,ekodiId,linked:{email:contactEmail,provider},identities:data??[]},200);
}

async function disconnectIdentity(req:Request,userId:string,identityId:string){
  if(!/^[0-9a-f-]{36}$/i.test(identityId))return json(req,{error:"identity_id_invalid"},400);
  const {data:personId,error}=await admin.rpc("disconnect_person_identity",{p_initiator_user_id:userId,p_identity_id:identityId});
  if(error){
    const message=String(error.message||"");
    if(/last_identity_cannot_disconnect/.test(message))return json(req,{error:"last_identity_cannot_disconnect"},409);
    if(/current_identity_cannot_disconnect/.test(message))return json(req,{error:"current_identity_cannot_disconnect"},409);
    if(/identity_not_found/.test(message))return json(req,{error:"identity_not_found"},404);
    throw error;
  }
  const ekodiId=await ekodiIdForPerson(personId);
  return json(req,{ok:true,ekodiId},200);
}


// ---- Owner-decided Person merge, phase 1 (request + inventory, no data movement) ----
function publicMergeRequest(row:any){
  if(!row)return null;
  return {id:row.id,status:row.status,provider:row.proven_provider,createdAt:row.created_at,
    expiresAt:row.expires_at,inventory:row.inventory??{}};
}
async function openMergeRequest(survivorPersonId:string,absorbedPersonId:string,initiatorUserId:string,provenUserId:string,provider:string){
  try{
    const {data:existing,error:existingError}=await admin.from("person_merge_requests").select("*")
      .eq("survivor_person_id",survivorPersonId).eq("absorbed_person_id",absorbedPersonId)
      .in("status",["pending","approved"]).maybeSingle();
    if(existingError)throw existingError;
    const {data:inventory,error:inventoryError}=await admin.rpc("person_merge_inventory",
      {p_survivor:survivorPersonId,p_absorbed:absorbedPersonId});
    if(inventoryError)throw inventoryError;
    const expiresAt=new Date(Date.now()+30*60*1000).toISOString();
    let row:any;
    if(existing){
      const {data,error}=await admin.from("person_merge_requests").update({inventory,expires_at:expiresAt,
        initiator_user_id:initiatorUserId,proven_user_id:provenUserId,proven_provider:provider})
        .eq("id",existing.id).select("*").single();
      if(error)throw error;row=data;
    }else{
      const {data,error}=await admin.from("person_merge_requests").insert({survivor_person_id:survivorPersonId,
        absorbed_person_id:absorbedPersonId,initiator_user_id:initiatorUserId,proven_user_id:provenUserId,
        proven_provider:provider,inventory,expires_at:expiresAt}).select("*").single();
      if(error)throw error;row=data;
    }
    await writeIdentityAudit(survivorPersonId,initiatorUserId,"identity.merge_requested",provider,null,{
      mergeRequestId:row.id,verdict:inventory?.verdict??null,absorbedRows:inventory?.absorbedRows??null
    });
    return publicMergeRequest(row);
  }catch(error){
    // The link stays refused either way; a missing request only means no report yet.
    console.error("merge request",(error as Error)?.message||error);
    return null;
  }
}
async function ownMergeRequest(userId:string,id:string){
  const personId=await personForUser(userId);
  if(!personId)return null;
  const {data,error}=await admin.from("person_merge_requests").select("*").eq("id",id).maybeSingle();
  if(error)throw error;
  // Only the surviving Person (the account that started the link) may see or act on it.
  return data&&data.survivor_person_id===personId?data:null;
}
async function getMergeRequest(req:Request,userId:string,id:string){
  const row=await ownMergeRequest(userId,id);
  if(!row)return json(req,{error:"not_found"},404);
  if(row.status==="pending"&&new Date(row.expires_at).getTime()<Date.now()){
    await admin.from("person_merge_requests").update({status:"expired"}).eq("id",row.id).eq("status","pending");
    row.status="expired";
  }
  return json(req,{ok:true,mergeRequest:publicMergeRequest(row)});
}
async function cancelMergeRequest(req:Request,userId:string,id:string){
  const row=await ownMergeRequest(userId,id);
  if(!row)return json(req,{error:"not_found"},404);
  if(row.status!=="pending")return json(req,{error:"merge_request_not_pending"},409);
  const {error}=await admin.from("person_merge_requests").update({status:"cancelled",decided_at:new Date().toISOString()})
    .eq("id",row.id).eq("status","pending");
  if(error)throw error;
  await writeIdentityAudit(row.survivor_person_id,userId,"identity.merge_cancelled",row.proven_provider,null,{mergeRequestId:row.id});
  return json(req,{ok:true,status:"cancelled"});
}

// Owner executes the merge. The DB function re-checks ownership, expiry and the
// inventory at decision time and refuses anything with payment or service data.
// Merge policy v1 (owner decision 2026-11-02): merging and detaching never move money.
// Permissions are combined; activity keeps the login it came from; nothing is refunded
// or split. The owner must acknowledge this exact policy before either action runs.
const MERGE_POLICY_VERSION="merge-policy-v1";
async function policyAcknowledged(req:Request){
  const body=await req.json().catch(()=>({}));
  return body?.policy===MERGE_POLICY_VERSION;
}
async function executeMergeRequest(req:Request,userId:string,id:string){
  const row=await ownMergeRequest(userId,id);
  if(!row)return json(req,{error:"not_found"},404);
  if(!await policyAcknowledged(req))return json(req,{error:"policy_acknowledgement_required",policy:MERGE_POLICY_VERSION},428);
  await writeIdentityAudit(row.survivor_person_id,userId,"identity.merge_policy_acknowledged",row.proven_provider,null,{mergeRequestId:row.id,policy:MERGE_POLICY_VERSION});
  const {data,error}=await admin.rpc("person_merge_execute",{p_request:row.id,p_actor:userId});
  if(error)throw error;
  if(data?.ok!==true){
    const code=String(data?.error||"merge_failed");
    const status=code==="merge_request_expired"?410:code==="merge_owner_required"?403:409;
    return json(req,{error:code,inventory:data?.inventory??null,blocking:data?.blocking??null},status);
  }
  return json(req,{ok:true,moved:data.moved});
}
// Owner detaches one login into a new, separate EKODI account (policy v1). The DB
// function refuses the current/primary/last login and any login holding payment,
// subscription or point records — those stay with the unified ID.
async function ownIdentity(userId:string,identityId:string){
  const personId=await personForUser(userId);
  if(!personId)return null;
  const {data,error}=await admin.from("login_identities").select("id,person_id,auth_user_id,provider,is_primary,status")
    .eq("id",identityId).eq("status","active").maybeSingle();
  if(error)throw error;
  return data&&data.person_id===personId?data:null;
}
async function detachPreview(req:Request,userId:string,identityId:string){
  const row=await ownIdentity(userId,identityId);
  if(!row)return json(req,{error:"identity_not_found"},404);
  const {data,error}=await admin.rpc("person_identity_detach_preview",{p_identity:identityId});
  if(error)throw error;
  const blocked=row.auth_user_id===userId?"detach_current_login":row.is_primary?"detach_primary_login":
    (data?.financialTables??0)>0?"detach_financial_records":null;
  return json(req,{ok:true,policy:MERGE_POLICY_VERSION,provider:row.provider,blocked,preview:data});
}
async function detachIdentity(req:Request,userId:string,identityId:string){
  const row=await ownIdentity(userId,identityId);
  if(!row)return json(req,{error:"identity_not_found"},404);
  if(!await policyAcknowledged(req))return json(req,{error:"policy_acknowledgement_required",policy:MERGE_POLICY_VERSION},428);
  const {data,error}=await admin.rpc("person_identity_detach",{p_identity:identityId,p_actor:userId,p_policy:MERGE_POLICY_VERSION});
  if(error)throw error;
  if(data?.ok!==true){
    const code=String(data?.error||"detach_failed");
    return json(req,{error:code,preview:data?.preview??null},code==="detach_owner_required"?403:409);
  }
  return json(req,{ok:true,newEkodiId:await ekodiIdForPerson(data.newPersonId)});
}
// MEMBER-CONSENT-001 (owner request 2026-12-03): one terms agreement per EKODI person, with an
// optional, member-chosen profile (name, phone, birth date, region) and per-channel marketing
// opt-in. Stored append-only in identity_audit_logs (action member.consent); the newest row wins.
const CONSENT_VERSION="ekodi-member-consent-2026-12-03";
const MARKETING_CHANNELS=["push","sms","email"] as const;
function consentText(value:unknown,max:number){return String(value??"").replace(/[\u0000-\u001f\u007f<>]/g,"").trim().slice(0,max);}
function normalizeConsent(body:any,now=new Date()):{ok:true,record:Record<string,unknown>}|{ok:false,error:string}{
  if(body?.version!==CONSENT_VERSION)return {ok:false,error:"consent_version_mismatch"};
  for(const key of ["terms","privacy","age14"])if(body?.[key]!==true)return {ok:false,error:`required_${key}`};
  const profile:Record<string,string>={};
  const name=consentText(body?.profile?.name,40);if(name)profile.name=name;
  const phone=consentText(body?.profile?.phone,20).replace(/[^0-9]/g,"");
  if(phone){if(!/^01[016789][0-9]{7,8}$/.test(phone))return {ok:false,error:"invalid_phone"};profile.phone=phone;}
  const birth=consentText(body?.profile?.birth,10);
  if(birth){
    const m=birth.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const d=m?new Date(Date.UTC(+m[1],+m[2]-1,+m[3])):null;
    if(!m||!d||d.getUTCMonth()!==+m[2]-1||d>now||+m[1]<1900)return {ok:false,error:"invalid_birth"};
    if(new Date(Date.UTC(+m[1]+14,+m[2]-1,+m[3]))>now)return {ok:false,error:"age_under_14"};
    profile.birth=birth;
  }
  const region=consentText(body?.profile?.region,40);if(region)profile.region=region;
  const marketing:Record<string,boolean>={};
  for(const key of MARKETING_CHANNELS)marketing[key]=body?.marketing?.[key]===true;
  return {ok:true,record:{version:CONSENT_VERSION,terms:true,privacy:true,age14:true,marketing,profile,agreedAt:now.toISOString()}};
}
async function latestConsent(personId:string|null,userId:string){
  let query=admin.from("identity_audit_logs").select("metadata,created_at").eq("action","member.consent").order("created_at",{ascending:false}).limit(1);
  query=personId?query.eq("person_id",personId):query.eq("auth_user_id",userId);
  const {data,error}=await query.maybeSingle();
  if(error)throw error;
  return data;
}
async function getConsent(req:Request,userId:string){
  const personId=await personForUser(userId);
  const row=await latestConsent(personId,userId);
  const meta=(row?.metadata??null) as any;
  return json(req,{ok:true,version:CONSENT_VERSION,current:meta?.version===CONSENT_VERSION,
    consent:meta?{version:meta.version??null,agreedAt:meta.agreedAt??row?.created_at??null,marketing:meta.marketing??{},profile:meta.profile??{}}:null});
}
async function saveConsent(req:Request,userId:string){
  let body:any=null;try{body=await req.json();}catch{body=null;}
  const result=normalizeConsent(body);
  if(!result.ok)return json(req,{error:result.error},422);
  const personId=await personForUser(userId);
  const {error}=await admin.from("identity_audit_logs").insert({person_id:personId,auth_user_id:userId,action:"member.consent",provider:null,metadata:result.record});
  if(error)throw error;
  return json(req,{ok:true,version:CONSENT_VERSION,current:true},201);
}

// ── 회원가입 보조 조회(2026-12-12 청계면상인회 회장 요청): 이메일 아이디 중복확인 · 아이디 찾기 ──
// 핵심 인증 경로(AUTH_ORIGINS)와 분리된 공개 조회 2개만 상인회 도메인에서도 허용한다.
// 비밀번호·토큰은 다루지 않으며, 아이디 찾기는 가려진 이메일만 돌려준다. 같은 IP 연속 조회는 제한한다.
const PUBLIC_EMAIL_ORIGINS=new Set(["https://ekodi.kr","https://cgma.or.kr","https://www.cgma.or.kr"]);
const publicEmailCors=(req:Request)=>{const origin=req.headers.get("Origin");return {"Access-Control-Allow-Origin":origin&&PUBLIC_EMAIL_ORIGINS.has(origin)?origin:"null","Access-Control-Allow-Headers":"content-type, apikey, x-client-info, authorization","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"};};
const publicEmailJson=(req:Request,body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...publicEmailCors(req),"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const PUBLIC_EMAIL_LIMIT=20,PUBLIC_EMAIL_WINDOW_MS=10*60*1000;
const publicEmailHits=new Map<string,number[]>();
export function publicEmailRateOk(key:string,now=Date.now()){
  const recent=(publicEmailHits.get(key)||[]).filter(t=>now-t<PUBLIC_EMAIL_WINDOW_MS);
  if(recent.length>=PUBLIC_EMAIL_LIMIT){publicEmailHits.set(key,recent);return false;}
  recent.push(now);publicEmailHits.set(key,recent);
  if(publicEmailHits.size>5000)publicEmailHits.clear();
  return true;
}
export function maskEmail(email:string){
  const [local,domain]=String(email||"").toLowerCase().split("@");
  if(!local||!domain)return "";
  const head=local.length<=2?local.slice(0,1):local.slice(0,2);
  return `${head}${"*".repeat(Math.max(3,local.length-head.length))}@${domain}`;
}
export function phoneDigits(value:unknown){return String(value??"").replace(/\D/g,"");}
const PUBLIC_EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
async function authEmailRegistered(email:string){
  const url=new URL(`${SUPABASE_URL}/auth/v1/admin/users`);
  url.searchParams.set("filter",email);url.searchParams.set("per_page","50");
  const res=await fetch(url,{headers:{apikey:SERVICE_ROLE,Authorization:`Bearer ${SERVICE_ROLE}`}});
  if(!res.ok)throw new Error(`auth_admin_lookup_${res.status}`);
  const body=await res.json().catch(()=>({}));
  const users=Array.isArray(body?.users)?body.users:[];
  return users.some((u:any)=>String(u?.email||"").toLowerCase()===email);
}
async function publicEmailRoute(req:Request,path:string){
  const origin=req.headers.get("Origin");
  if(!origin||!PUBLIC_EMAIL_ORIGINS.has(origin))return publicEmailJson(req,{error:"origin_not_allowed"},403);
  if(req.method!=="POST")return publicEmailJson(req,{error:"method_not_allowed"},405);
  const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
  if(!publicEmailRateOk(`${path}:${ip}`))return publicEmailJson(req,{error:"rate_limited"},429);
  let body:any=null;try{body=await req.json();}catch{body=null;}
  if(path==="/email/availability"){
    const email=String(body?.email||"").trim().toLowerCase();
    if(email.length>254||!PUBLIC_EMAIL_RE.test(email))return publicEmailJson(req,{error:"invalid_email"},422);
    const {data:linked,error}=await admin.from("login_identities").select("id").ilike("email",email).limit(1);
    if(error)throw error;
    const registered=(linked?.length??0)>0||await authEmailRegistered(email);
    return publicEmailJson(req,{available:!registered},200);
  }
  // 아이디 찾기: 상인회 가입신청 때 남긴 연락처와 성명이 모두 맞을 때만, 가려진 이메일을 보여 준다.
  const site=String(body?.site||"").trim().toLowerCase();
  const name=String(body?.name||"").trim().slice(0,40);
  const phone=phoneDigits(body?.phone);
  if(site!=="cgma"||name.length<2||phone.length<9||phone.length>12)return publicEmailJson(req,{error:"invalid_input"},422);
  const {data:rows,error}=await admin.from("site_access_requests").select("email,contact_phone,applicant_note").eq("site_key","cgma").limit(2000);
  if(error)throw error;
  const emails=new Set<string>();
  for(const row of rows??[]){
    if(phoneDigits(row.contact_phone)!==phone)continue;
    if(!String(row.applicant_note||"").includes(name))continue;
    const masked=maskEmail(row.email);if(masked)emails.add(masked);
  }
  return publicEmailJson(req,{emails:[...emails].slice(0,5)},200);
}

function providerFrom(path:string,suffix:string){
  const match=path.match(new RegExp(`^/providers/([a-z0-9_-]+)${suffix.replaceAll("/","\\/")}$`));
  return match?.[1]??null;
}

Deno.serve(async(req)=>{
  const publicPath=new URL(req.url).pathname.replace(/^\/identity-api/,"")||"/";
  if(publicPath==="/email/availability"||publicPath==="/email/find"){
    if(req.method==="OPTIONS")return new Response(null,{status:204,headers:publicEmailCors(req)});
    try{return await publicEmailRoute(req,publicPath);}
    catch(error){console.error("identity-api public email",error);return publicEmailJson(req,{error:"lookup_failed"},500);}
  }
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(req)});
  const origin=req.headers.get("Origin");
  if(!origin||!AUTH_ORIGINS.has(origin))return json(req,{error:"origin_not_allowed"},403);
  const path=new URL(req.url).pathname.replace(/^\/identity-api/,"")||"/";
  try{
    if(req.method==="GET"&&path==="/email/readiness")return emailPasswordReadiness(req);
    if(req.method==="GET"&&path==="/providers")return await listProviders(req);
    if(req.method==="GET"&&path==="/providers/readiness")return await providerReadiness(req);
    if(req.method==="POST"&&path==="/challenge")return await issueChallenge(req,"google","login",null);
    if(req.method==="POST"&&path==="/google/exchange")return await exchangeProvider(req,"google");

    const loginChallengeProvider=providerFrom(path,"/challenge");
    if(req.method==="POST"&&loginChallengeProvider)return await issueChallenge(req,loginChallengeProvider,"login",null);
    const loginExchangeProvider=providerFrom(path,"/exchange");
    if(req.method==="POST"&&loginExchangeProvider)return await exchangeProvider(req,loginExchangeProvider);

    const user=await currentUser(req);
    if(!user)return json(req,{error:"unauthorized"},401);

    if(req.method==="POST"&&path==="/session/handoff")return await sessionHandoff(req,user);
    if(req.method==="GET"&&path==="/consent")return await getConsent(req,user.id);
    if(req.method==="POST"&&path==="/consent")return await saveConsent(req,user.id);
    if(req.method==="GET"&&path==="/identities")return await listIdentities(req,user.id);
    if(req.method==="POST"&&path==="/google/link/challenge")return await beginLink(req,user.id,"google");
    if(req.method==="POST"&&path==="/google/link/exchange")return await finishLink(req,user.id,"google");

    const linkChallengeProvider=providerFrom(path,"/link/challenge");
    if(req.method==="POST"&&linkChallengeProvider)return await beginLink(req,user.id,linkChallengeProvider);
    const linkExchangeProvider=providerFrom(path,"/link/exchange");
    if(req.method==="POST"&&linkExchangeProvider)return await finishLink(req,user.id,linkExchangeProvider);

    const mergeMatch=path.match(/^\/merge-requests\/([0-9a-f-]{36})(\/cancel|\/execute)?$/i);
    if(mergeMatch&&req.method==="GET"&&!mergeMatch[2])return await getMergeRequest(req,user.id,mergeMatch[1].toLowerCase());
    if(mergeMatch&&req.method==="POST"&&mergeMatch[2]==="/cancel")return await cancelMergeRequest(req,user.id,mergeMatch[1].toLowerCase());
    if(mergeMatch&&req.method==="POST"&&mergeMatch[2]==="/execute")return await executeMergeRequest(req,user.id,mergeMatch[1].toLowerCase());
    const detachMatch=path.match(/^\/identities\/([0-9a-f-]{36})\/(detach-preview|detach)$/i);
    if(detachMatch&&req.method==="GET"&&detachMatch[2]==="detach-preview")return await detachPreview(req,user.id,detachMatch[1].toLowerCase());
    if(detachMatch&&req.method==="POST"&&detachMatch[2]==="detach")return await detachIdentity(req,user.id,detachMatch[1].toLowerCase());
    const identityMatch=path.match(/^\/identities\/([0-9a-f-]{36})$/i);
    if(req.method==="DELETE"&&identityMatch)return await disconnectIdentity(req,user.id,identityMatch[1]);
    return json(req,{error:"not_found"},404);
  }catch(e){
    console.error("identity-api",e);
    return json(req,{error:"identity_api_failed"},500);
  }
});