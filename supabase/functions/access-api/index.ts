import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  buildSecurityContext,
  canonicalCapability,
  compareWithLegacy,
  compatibilityDecision,
  evaluatePolicy,
  policyCovers,
  safeAuditObject,
  type PolicyCoverage,
  type PolicyRule,
  type RiskLevel,
} from "../_shared/trust.ts";

const allowedOrigin=(origin:string|null)=>{
  if(!origin) return "https://auth.ekodi.kr";
  try{
    const u=new URL(origin);
    if(u.protocol==="https:"&&(u.hostname==="ekodi.kr"||u.hostname.endsWith(".ekodi.kr")||u.hostname==="ekodibiz.kr"||u.hostname.endsWith(".ekodibiz.kr")||u.hostname==="cgma.or.kr"||u.hostname==="www.cgma.or.kr"||u.hostname==="cheonggye-market.pages.dev"))return origin;
  }catch{}
  return "https://auth.ekodi.kr";
};
const cors=(req:Request)=>({
  "Access-Control-Allow-Origin":allowedOrigin(req.headers.get("Origin")),
  "Vary":"Origin",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"GET,POST,OPTIONS"
});
const json=(req:Request,body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors(req),"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const url=Deno.env.get("SUPABASE_URL")!;
const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,service,{auth:{persistSession:false}});
const clip=(v:unknown,n:number)=>String(v??"").trim().slice(0,n);
const plans=new Set(["standard","basic","pro","enterprise"]);
const tenantAdminSite=new Map<string,string>([["cgma","cheonggye"]]);

async function authClient(req:Request){
  const authorization=req.headers.get("Authorization");
  if(!authorization)return null;
  const db=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
  const {data,error}=await db.auth.getUser();
  if(error||!data.user)return null;
  return {db,user:data.user};
}
const BOOTSTRAP_SUPER_ADMIN_EMAILS=new Set(["topmaster.joseph@gmail.com","joseph@ekodi.kr"]);
// Sign-in is open to everyone through any enabled login path (Google, Naver, Kakao …).
// Every path resolves to one EKODI account; a verified EKODI account is necessary but
// never sufficient for privileged authorization.
async function ekodiAccount(userId:string){
  if(!userId)return null;
  const {data,error}=await admin.rpc("ekodi_account_for_auth_user",{p_auth_user_id:userId});
  if(error)throw error;
  return data&&typeof data==="object"?data as {person_id:string;auth_user_ids:string[];verified_emails:string[];providers:string[]}:null;
}
async function verifiedEkodiAccount(user:any){
  const account=await ekodiAccount(String(user?.id||""));
  return Boolean(account&&Array.isArray(account.verified_emails)&&account.verified_emails.length);
}
// Platform administration requires a server-granted role and a previously verified
// Google identity on the canonical EKODI Person, not simply the caller's email.
// A linked Naver/Kakao session may retain that Person's existing grants, but
// cannot manufacture an administrator by sending a matching email or metadata.
async function verifiedGoogleAdminEmails(account:{person_id:string;verified_emails:string[]}){
  const personId=String(account?.person_id||"").trim();
  const verified=new Set((Array.isArray(account?.verified_emails)?account.verified_emails:[])
    .map(value=>String(value||"").trim().toLowerCase()).filter(Boolean));
  if(!personId||!verified.size)return [];
  const {data,error}=await admin.from("login_identities")
    .select("email").eq("person_id",personId).eq("provider","google")
    .eq("status","active").eq("email_verified",true);
  if(error)throw error;
  // The account RPC emits Google emails only when auth.users confirms ownership.
  return [...new Set((data||[]).map(row=>String(row?.email||"").trim().toLowerCase())
    .filter(email=>verified.has(email)))];
}
async function platformAdmin(userId:string){
  const account=await ekodiAccount(userId);
  if(!account)return false;
  const googleEmails=await verifiedGoogleAdminEmails(account);
  if(!googleEmails.length)return false;
  const userIds=Array.isArray(account.auth_user_ids)&&account.auth_user_ids.length?account.auth_user_ids:[userId];
  const {data,error}=await admin.from("profiles").select("platform_admin").in("user_id",userIds).eq("platform_admin",true).limit(1);
  if(error)throw error;
  if(data?.length)return true;
  // Recovery allowlist is matched against a verified *Google* email, never
  // another provider's verified email on the same Person.
  return googleEmails.some(email=>BOOTSTRAP_SUPER_ADMIN_EMAILS.has(email));
}
async function tenantReviewerAuthorization(userId:string,tenantId:string|null){
  if(await platformAdmin(userId))return {allowed:true,roles:["platform_admin"],authority:"platform",role:"platform_admin"};
  if(!tenantId)return {allowed:false,roles:[] as string[],authority:"none",role:null};
  // Every explicitly linked login of the same EKODI Person inherits existing
  // tenant-scoped memberships, never a role in a different tenant.
  const linkedIds=await personAuthUserIds(userId);
  const {data,error}=await admin.from("tenant_members").select("role,status")
    .eq("tenant_id",tenantId).in("user_id",linkedIds).eq("status","active");
  if(error)throw error;
  const roles=[...new Set((data??[]).map((row:any)=>clip(row?.role,80)).filter(Boolean))];
  const role=roles.includes("platform_admin")?"platform_admin":roles.includes("tenant_admin")?"tenant_admin":null;
  return {allowed:Boolean(role),roles,authority:role==="platform_admin"?"platform":role==="tenant_admin"?"tenant":"none",role};
}
async function tenantBySlug(slug:string){
  if(!slug)return null;
  const {data}=await admin.from("tenants").select("id,slug,name").eq("slug",slug).maybeSingle();
  return data??null;
}
async function personAuthUserIds(userId:string){
  const {data:identity,error}=await admin.from("login_identities").select("person_id").eq("auth_user_id",userId).eq("status","active").maybeSingle();
  if(error)throw error;
  if(!identity?.person_id)return [userId];
  const {data,error:membersError}=await admin.from("login_identities").select("auth_user_id").eq("person_id",identity.person_id).eq("status","active");
  if(membersError)throw membersError;
  const ids=(data??[]).map((item:any)=>item.auth_user_id).filter(Boolean);
  return ids.length?[...new Set(ids)]:[userId];
}
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function lookupKind(query:string){
  return UUID_RE.test(query)?"person_id":EMAIL_RE.test(query)?"email":"ekodi_id";
}
// Exact-match resolution only; never a LIKE/prefix search.
async function lookupPersonIds(query:string):Promise<string[]>{
  const kind=lookupKind(query);
  if(kind==="person_id"){
    const {data,error}=await admin.from("people").select("id").eq("id",query.toLowerCase()).limit(1);
    if(error)throw error;
    return (data??[]).map((row:any)=>row.id);
  }
  if(kind==="ekodi_id"){
    if(!/^[A-Za-z0-9_.-]{3,64}$/.test(query))return [];
    const {data,error}=await admin.from("people").select("id").eq("ekodi_id",query).limit(1);
    if(error)throw error;
    return (data??[]).map((row:any)=>row.id);
  }
  const {data,error}=await admin.from("login_identities").select("person_id")
    .eq("email",query.toLowerCase()).limit(10);
  if(error)throw error;
  return [...new Set((data??[]).map((row:any)=>row.person_id).filter(Boolean))];
}
const subjectHint=(value:unknown)=>{const s=String(value??"");return s.length>4?"…"+s.slice(-4):"****";};
async function personAuthoritySummary(personId:string){
  const [{data:person,error:personError},{data:identities,error:identityError}]=await Promise.all([
    admin.from("people").select("id,ekodi_id,display_name,status,created_at").eq("id",personId).maybeSingle(),
    admin.from("login_identities")
      .select("id,auth_user_id,provider,provider_subject,email,email_verified,status,is_primary,linked_at,last_seen_at")
      .eq("person_id",personId).order("linked_at",{ascending:true})
  ]);
  if(personError)throw personError;
  if(identityError)throw identityError;
  const rows=identities??[];
  const userIds=[...new Set(rows.filter((r:any)=>r.status==="active").map((r:any)=>r.auth_user_id).filter(Boolean))];
  const verifiedEmails=[...new Set(rows.filter((r:any)=>r.status==="active"&&r.email_verified)
    .map((r:any)=>String(r.email||"").toLowerCase()).filter(Boolean))];
  const empty={data:[] as any[],error:null};
  const [profiles,memberships,grants,audit]=await Promise.all([
    userIds.length?admin.from("profiles").select("platform_admin").in("user_id",userIds):Promise.resolve(empty),
    userIds.length?admin.from("tenant_members").select("role,status,tenants(slug,name)").in("user_id",userIds):Promise.resolve(empty),
    verifiedEmails.length?admin.from("site_access_registry").select("email,site_key,role,status,source,plan,tenants(slug,name)").in("email",verifiedEmails):Promise.resolve(empty),
    admin.from("identity_audit_logs").select("action,provider,created_at").eq("person_id",personId)
      .order("created_at",{ascending:false}).limit(20)
  ]);
  for(const result of [profiles,memberships,grants,audit])if(result.error)throw result.error;
  const {data:merges,error:mergeError}=await admin.from("person_merge_requests")
    .select("id,status,survivor_person_id,absorbed_person_id,proven_provider,created_at,executed_at,reverted_at")
    .or(`survivor_person_id.eq.${personId},absorbed_person_id.eq.${personId}`)
    .in("status",["executed","reverted"]).order("created_at",{ascending:false}).limit(10);
  if(mergeError)throw mergeError;
  const hasGoogle=rows.some((r:any)=>r.provider==="google"&&r.status==="active"&&r.email_verified);
  return {
    person:{id:person?.id??personId,ekodiId:person?.ekodi_id??null,displayName:clip(person?.display_name,80)||null,
      status:person?.status??"unknown",createdAt:person?.created_at??null},
    identities:rows.map((r:any)=>({id:r.id,provider:r.provider,email:r.email,emailVerified:Boolean(r.email_verified),
      status:r.status,isPrimary:Boolean(r.is_primary),linkedAt:r.linked_at,lastSeenAt:r.last_seen_at,
      subject:subjectHint(r.provider_subject)})),
    authority:{
      platformAdminRole:(profiles.data??[]).some((p:any)=>p.platform_admin===true),
      verifiedGoogle:hasGoogle,
      // Same rule as platformAdmin(): a server role alone is not root authority without verified Google.
      platformAdminEffective:hasGoogle&&((profiles.data??[]).some((p:any)=>p.platform_admin===true)||
        verifiedEmails.some(email=>BOOTSTRAP_SUPER_ADMIN_EMAILS.has(email)&&
          rows.some((r:any)=>r.provider==="google"&&r.status==="active"&&r.email_verified&&String(r.email).toLowerCase()===email)))
    },
    tenantRoles:(memberships.data??[]).map((m:any)=>({tenant:m.tenants?{slug:m.tenants.slug,name:m.tenants.name}:null,role:m.role,status:m.status})),
    siteGrants:(grants.data??[]).map((g:any)=>({siteKey:g.site_key,tenant:g.tenants?{slug:g.tenants.slug,name:g.tenants.name}:null,
      role:g.role,status:g.status,source:g.source,plan:g.plan,email:g.email})),
    recentAudit:(audit.data??[]).map((a:any)=>({action:a.action,provider:a.provider,at:a.created_at})),
    merges:(merges??[]).map((m:any)=>({id:m.id,status:m.status,role:m.survivor_person_id===personId?"survivor":"absorbed",
      provider:m.proven_provider,executedAt:m.executed_at,revertedAt:m.reverted_at}))
  };
}
// Site administrators may only VIEW the login methods of members of the sites they
// administer; e-mails are masked and nothing in this view can change an account.
async function administeredTenantIds(userId:string){
  const linkedIds=await personAuthUserIds(userId);
  const {data,error}=await admin.from("tenant_members").select("tenant_id,role,status")
    .in("user_id",linkedIds).eq("status","active").in("role",["tenant_admin","platform_admin"]);
  if(error)throw error;
  return [...new Set((data??[]).map((row:any)=>row.tenant_id).filter(Boolean))] as string[];
}
const maskEmail=(value:unknown)=>{
  const email=String(value??"").trim();
  const at=email.indexOf("@");
  if(at<1)return email?"***":null;
  const local=email.slice(0,at),domain=email.slice(at+1);
  const dot=domain.lastIndexOf(".");
  const host=dot>0?domain.slice(0,dot):domain,tld=dot>0?domain.slice(dot):"";
  return `${local.slice(0,Math.min(2,local.length-1)||1)}***@${host.slice(0,1)}***${tld}`;
};
async function siteAdminMemberView(personId:string,tenantIds:string[]){
  const {data:rows,error}=await admin.from("login_identities")
    .select("auth_user_id,provider,email,email_verified,status,is_primary,linked_at,last_seen_at")
    .eq("person_id",personId).order("linked_at",{ascending:true});
  if(error)throw error;
  const userIds=[...new Set((rows??[]).filter((r:any)=>r.status==="active").map((r:any)=>r.auth_user_id).filter(Boolean))];
  if(!userIds.length||!tenantIds.length)return null;
  const {data:members,error:memberError}=await admin.from("tenant_members")
    .select("role,status,tenant_id,tenants(slug,name)").in("user_id",userIds).in("tenant_id",tenantIds);
  if(memberError)throw memberError;
  if(!(members??[]).length)return null; // not a member of a site this admin runs
  const {data:person}=await admin.from("people").select("ekodi_id,display_name,status").eq("id",personId).maybeSingle();
  return {
    person:{ekodiId:person?.ekodi_id??null,displayName:clip(person?.display_name,80)||null,status:person?.status??"unknown"},
    identities:(rows??[]).filter((r:any)=>r.status==="active").map((r:any)=>({provider:r.provider,email:maskEmail(r.email),
      emailVerified:Boolean(r.email_verified),status:r.status,isPrimary:Boolean(r.is_primary),linkedAt:r.linked_at,lastSeenAt:r.last_seen_at})),
    tenantRoles:(members??[]).map((m:any)=>({tenant:m.tenants?{slug:m.tenants.slug,name:m.tenants.name}:null,role:m.role,status:m.status}))
  };
}
// Step-up for account-changing admin actions: the administrator must have signed in
// (not merely refreshed a session) within the last 15 minutes.
const STEP_UP_MS=15*60*1000;
function recentSignIn(user:any){
  const at=Date.parse(String(user?.last_sign_in_at||""));
  return Number.isFinite(at)&&Date.now()-at<=STEP_UP_MS;
}
async function readReason(req:Request){
  const body=await req.json().catch(()=>null);
  return clip(body?.reason,500);
}
async function shadowPolicy(){
  const {data,error}=await admin.from("trust_policy_versions")
    .select("policy_version,capability_schema_version,projection_version,config,status")
    .in("status",["shadow","active"])
    .order("created_at",{ascending:false})
    .limit(1)
    .maybeSingle();
  if(error)throw error;
  return data??null;
}
async function trustAuditSalt(){
  const configured=Deno.env.get("TRUST_AUDIT_SALT")?.trim();
  if(configured)return configured;
  const {data,error}=await admin.rpc("trust_runtime_audit_salt");
  if(error||typeof data!=="string"||data.length<32)throw new Error("trust_audit_salt_missing");
  return data;
}
async function trustSubjectHash(subjectId:string){
  const salt=await trustAuditSalt();
  const bytes=new TextEncoder().encode(`${salt}:${subjectId}`);
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest)).map((byte)=>byte.toString(16).padStart(2,"0")).join("");
}
async function observeAccessTrustShadow(input:{
  subjectId:string;
  workspaceId:string|null;
  site:string;
  action:"pending.read"|"review";
  risk:RiskLevel;
  legacyAllowed:boolean;
  roles:string[];
}){
  try{
    const policy=await shadowPolicy();
    const context=buildSecurityContext({
      subjectId:input.subjectId,
      workspaceId:input.workspaceId,
      roles:input.roles,
      service:input.site,
      resource:"access-request",
      action:input.action,
      purpose:"authorization-migration",
      risk:input.risk,
      attributes:{migration_surface:"access-api",legacy_predicate:"tenantReviewer"},
    });
    const rules=Array.isArray(policy?.config?.rules)?policy.config.rules as PolicyRule[]:[];
    const coverage=Array.isArray(policy?.config?.coverage)?policy.config.coverage as PolicyCoverage[]:[];
    const candidateCovered=rules.length>0&&policyCovers(context,coverage);
    const capability=input.action==="pending.read"
      ?canonicalCapability("workspace","access","read")
      :canonicalCapability("workspace","access","review");
    const projectionProfile=input.roles.some((role)=>role==="platform_admin"||role==="tenant_admin")?"safe-admin":"workspace-member";
    const decision=candidateCovered
      ?evaluatePolicy(context,rules)
      :compatibilityDecision(input.legacyAllowed,{
        capabilities:[capability],
        projectionProfile,
        reason:"Outside explicit Trust migration coverage; mirrored access-api legacy reviewer authorization.",
      });
    const comparison=compareWithLegacy(input.legacyAllowed,decision,"shadow");
    const {error:auditError}=await admin.from("trust_shadow_decisions").insert({
      subject_hash:await trustSubjectHash(input.subjectId),
      workspace_id:input.workspaceId,
      service:input.site,
      resource:"access-request",
      action:input.action,
      purpose:"authorization-migration",
      risk:input.risk,
      legacy_allowed:comparison.legacyAllowed,
      trust_allowed:comparison.trustAllowed,
      effective_allowed:comparison.effectiveAllowed,
      parity:comparison.parity,
      severity:comparison.severity,
      policy_version:policy?.policy_version??decision.policyVersion,
      capability_schema_version:policy?.capability_schema_version??decision.capabilitySchemaVersion,
      projection_version:policy?.projection_version??decision.projectionVersion,
      projection_profile:decision.projectionProfile,
      rule_id:decision.ruleId,
      context_summary:safeAuditObject({
        roles:input.roles,
        migration_surface:"access-api",
        legacy_predicate:"tenantReviewer",
        candidate_policy_covered:candidateCovered,
        canonical_capability:capability,
      }),
    });
    if(auditError)throw auditError;
    if(comparison.severity!=="ok")console.warn("access-api trust shadow divergence",{action:input.action,severity:comparison.severity,parity:comparison.parity});
  }catch(error){
    // Shadow telemetry must never change the live legacy authorization result.
    console.error("access-api trust shadow observation failed",error);
  }
}
function validMarketingOrigin(origin:string){
  const fixed=["https://marketing.ekodi.kr","https://jadam.ekodi.kr","https://pizzamaru.ekodi.kr","https://yogurt.ekodi.kr","https://yogurtpurple.ekodi.kr"];
  if(fixed.includes(origin))return true;
  try{
    const target=new URL(origin);
    return target.protocol==="https:"&&/^[a-z0-9-]+\.ai\.ekodi\.kr$/i.test(target.hostname)&&target.origin===origin;
  }catch{return false}
}
function validHandoff(site:string,raw:string){
  // Existing legacy domains are temporary callback inputs, never canonical destinations.
  // Apex callbacks must match the requesting site's service path, not merely ekodi.kr origin.
  const canonicalPrefixes:Record<string,string[]>={
    cgma:["/cgma"], marketing:["/ekodibiz/marketing-ai"], biz:["/ekodibiz"],
    trade:["/ekodibiz/trade"], mall:["/ekodimall"], pay:["/ekodipay"],
    books:["/books"], church:["/ekodichurch"], lab:["/ekodilab"],
    mission:["/ekodimission"], community:["/community"], edu:["/edu"],
    media:["/media"], social:["/social"], energy:["/energy"], admin:["/admin"],
    seonammedi:["/seonammedi"]
  };
  const origins:Record<string,string[]>={
    cgma:["https://ekodi.kr","https://cgma.or.kr","https://cgma.ekodi.kr"],
    marketing:["https://marketing.ekodi.kr","https://jadam.ekodi.kr","https://pizzamaru.ekodi.kr","https://yogurt.ekodi.kr","https://yogurtpurple.ekodi.kr"],
    biz:["https://biz.ekodi.kr"],
    trade:["https://ekodi.kr","https://trade.biz.ekodi.kr","https://trade.ekodi.kr"],
    mall:["https://ekodi.kr"],
    pay:["https://ekodi.kr"],
    books:["https://books.ekodi.kr"],
    church:["https://ekodi.kr"],
    lab:["https://lab.ekodi.kr"],
    mission:["https://ekodi.kr"],
    community:["https://ekodi.kr"],
    edu:["https://edu.ekodi.kr"],
    media:["https://media.ekodi.kr"],
    admin:["https://admin.ekodi.kr"],
    portal:["https://ekodi.kr"],
    seonammedi:["https://seonammedi.kr","https://www.seonammedi.kr",new URL("https://서남권국립의대.kr").origin,new URL("https://www.서남권국립의대.kr").origin]
  };
  try{
    const target=new URL(raw);
    if(target.protocol!=="https:"||target.username||target.password)return null;
    if(site==="marketing"&&validMarketingOrigin(target.origin))return target.href;
    const platformPath=target.origin==="https://ekodi.kr"&&((site==="cgma"&&(target.pathname==="/cgma"||target.pathname.startsWith("/cgma/")))||(site==="mission"&&(target.pathname==="/ekodimission"||target.pathname.startsWith("/ekodimission/")))||(site==="church"&&(target.pathname==="/ekodichurch"||target.pathname.startsWith("/ekodichurch/")))||(site==="seonammedi"&&(target.pathname==="/seonammedi"||target.pathname.startsWith("/seonammedi/"))));
    const apexAllowed=target.origin==="https://ekodi.kr"&&(canonicalPrefixes[site]||[]).some(prefix=>target.pathname===prefix||target.pathname.startsWith(prefix+"/"));
    return (((origins[site]||[]).includes(target.origin)&&target.origin!=="https://ekodi.kr")||platformPath||apexAllowed)?target.href:null;
  }catch{return null}
}
function tenantSlugBase(name:string,email:string){
  const local=(email.split("@")[0]||"").normalize("NFKD").toLowerCase();
  const fromName=name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
  const fromEmail=local.replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
  return (fromName||fromEmail||"client").slice(0,40)||"client";
}
async function createMarketingTenant(row:any){
  if(row.tenant_id){
    const {data}=await admin.from("tenants").select("id,slug,name").eq("id",row.tenant_id).maybeSingle();
    return data??{id:row.tenant_id,slug:null,name:row.business_name||row.email};
  }
  const name=clip(row.business_name,160)||String(row.email);
  const base=tenantSlugBase(name,String(row.email));
  let created:any=null;
  let lastError:any=null;
  for(let attempt=0;attempt<4&&!created;attempt++){
    const suffix=attempt===0?"":`-${crypto.randomUUID().slice(0,6)}`;
    const slug=`${base}${suffix}`.slice(0,48);
    const settings={marketing_plan:plans.has(row.requested_plan)?row.requested_plan:"pro",onboarding_status:"approved",business_number:row.business_number||null,contact_phone:row.contact_phone||null,source:"marketing_pro_request"};
    const {data,error}=await admin.from("tenants").insert({slug,name,kind:"business",status:"active",settings}).select("id,slug,name").single();
    if(!error)created=data;
    else lastError=error;
  }
  if(!created)throw lastError||new Error("tenant_create_failed");
  return created;
}
async function ensurePrimaryStore(tenant:any,row:any){
  if(!tenant?.id)return null;
  const {data:existing}=await admin.from("stores").select("id,slug,name").eq("tenant_id",tenant.id).eq("slug","main").maybeSingle();
  if(existing)return existing;
  const name=clip(row.business_name,160)||tenant.name||String(row.email);
  const {data,error}=await admin.from("stores").insert({tenant_id:tenant.id,slug:"main",name,is_published:false,order_enabled:false}).select("id,slug,name").single();
  if(error)throw error;
  return data;
}
// Approving a non-marketing store registration creates that store in the site's tenant — published at once, the
// owner's 2026-12-08 decision (approval is the review) — and links
// the applicant to it. Store phone comes from the application note ('매장 전화: …'). (2026-12-08)
export function storeRegistrationPhone(note:unknown){
  const m=String(note??"").match(/^매장 전화:\s*(.+)$/m);
  const v=m?m[1].trim():"";
  return /^[0-9+\-() ]{6,20}$/.test(v)?v:null;
}
async function createRegisteredStore(row:any){
  if(!row?.tenant_id||!row?.business_name)return null;
  const slug=`s-${String(row.id).replace(/[^a-z0-9]/gi,"").slice(0,10).toLowerCase()}`;
  const {data:existing}=await admin.from("stores").select("id,slug,name").eq("tenant_id",row.tenant_id).eq("slug",slug).maybeSingle();
  if(existing)return existing;
  const {data,error}=await admin.from("stores").insert({tenant_id:row.tenant_id,slug,name:clip(row.business_name,160),public_phone:storeRegistrationPhone(row.applicant_note),is_published:true,order_enabled:false}).select("id,slug,name").single();
  if(error)throw error;
  return data;
}
async function syncPersonAccess(userId:string){
  const {error}=await admin.rpc("sync_person_access",{p_auth_user_id:userId});
  if(error&&!/initiator_person_required/i.test(error.message||""))throw error;
}

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response(null,{headers:cors(req)});
  const auth=await authClient(req);
  if(!auth)return json(req,{error:"unauthorized"},401);
  const requestUrl=new URL(req.url);
  const path=requestUrl.pathname.replace(/^\/access-api/,"")||"/";
  try{
    if(req.method==="GET"&&path==="/me"){
      const site=clip(requestUrl.searchParams.get("site"),60);
      if(!site)return json(req,{error:"site_required"},400);
      const {data,error}=await auth.db.rpc("current_site_access",{p_site_key:site});
      if(error)throw error;
      return json(req,{...data,user:{id:auth.user.id,email:auth.user.email??null,name:auth.user.user_metadata?.full_name??auth.user.user_metadata?.name??null}});
    }

    if(req.method==="GET"&&path==="/admin/person"){
      // Read-only Person authority lookup for platform administrators. Exact match
      // only (email, EKODI ID or internal Person ID) so it cannot enumerate members;
      // every lookup is itself written to identity_audit_logs.
      const query=clip(requestUrl.searchParams.get("q"),254);
      if(!await platformAdmin(auth.user.id)){
        // Site administrators: view-only, own-site members only, masked e-mails.
        const tenantIds=await administeredTenantIds(auth.user.id);
        if(!tenantIds.length)return json(req,{error:"platform_admin_required"},403);
        if(query.length<3)return json(req,{error:"query_too_short"},400);
        if(lookupKind(query)==="person_id")return json(req,{error:"lookup_by_email_or_ekodi_id"},400);
        const members=[];
        for(const personId of (await lookupPersonIds(query)).slice(0,5)){
          const view=await siteAdminMemberView(personId,tenantIds);
          if(view)members.push(view);
        }
        const {error:siteAuditError}=await admin.from("identity_audit_logs").insert({
          person_id:null,auth_user_id:auth.user.id,action:"site_admin.member_login_lookup",
          metadata:{matched:members.length,kind:lookupKind(query)}
        });
        if(siteAuditError)console.error("site admin lookup audit failed",siteAuditError.message);
        return json(req,{ok:true,mode:"site_admin_readonly",matched:members.length,people:members});
      }
      if(query.length<3)return json(req,{error:"query_too_short"},400);
      const personIds=await lookupPersonIds(query);
      const people=[];
      for(const personId of personIds.slice(0,5))people.push(await personAuthoritySummary(personId));
      const {error:auditError}=await admin.from("identity_audit_logs").insert({
        person_id:people.length===1?people[0].person.id:null,auth_user_id:auth.user.id,
        action:"admin.person_lookup",metadata:{matched:people.length,kind:lookupKind(query)}
      });
      if(auditError)console.error("person lookup audit failed",auditError.message);
      return json(req,{ok:true,mode:"platform_admin",matched:people.length,people});
    }

    const revertMatch=path.match(/^\/admin\/merges\/([0-9a-f-]{36})\/revert$/i);
    if(req.method==="POST"&&revertMatch){
      // Platform administrators can undo an owner-executed account merge. The DB function
      // restores exactly the identities recorded at execution and audits both Persons.
      if(!await platformAdmin(auth.user.id))return json(req,{error:"platform_admin_required"},403);
      if(!recentSignIn(auth.user))return json(req,{error:"reauth_required"},401);
      const reason=await readReason(req);
      if(reason.length<5)return json(req,{error:"reason_required"},400);
      const requestId=revertMatch[1].toLowerCase();
      const {data,error}=await admin.rpc("person_merge_revert",{p_request:requestId,p_actor:auth.user.id});
      if(error)throw error;
      if(data?.ok!==true)return json(req,{error:String(data?.error||"merge_revert_failed")},409);
      const {error:auditError}=await admin.from("identity_audit_logs").insert({
        person_id:null,auth_user_id:auth.user.id,action:"admin.merge_revert_reason",
        metadata:{mergeRequestId:requestId,reason}
      });
      if(auditError)console.error("merge revert reason audit failed",auditError.message);
      return json(req,{ok:true,restored:data.restored});
    }

    const detachMatch=path.match(/^\/admin\/identities\/([0-9a-f-]{36})\/detach$/i);
    if(req.method==="POST"&&detachMatch){
      // Platform administrators only (site administrators view, never change). The DB
      // function refuses the primary login, the last login and any login holding
      // payment / subscription / point records, and audits both Persons with the reason.
      if(!await platformAdmin(auth.user.id))return json(req,{error:"platform_admin_required"},403);
      if(!recentSignIn(auth.user))return json(req,{error:"reauth_required"},401);
      const reason=await readReason(req);
      if(reason.length<5)return json(req,{error:"reason_required"},400);
      const {data,error}=await admin.rpc("person_identity_admin_detach",{
        p_identity:detachMatch[1].toLowerCase(),p_actor:auth.user.id,p_reason:reason
      });
      if(error)throw error;
      if(data?.ok!==true){
        const code=String(data?.error||"detach_failed");
        return json(req,{error:code},code==="identity_not_found"?404:code==="reason_required"?400:409);
      }
      return json(req,{ok:true,detachmentId:data.detachmentId,newPersonId:data.newPersonId});
    }

    if(req.method==="GET"&&path==="/platform-authority"){
      const authority={ok:true,platformAdmin:await platformAdmin(auth.user.id),siteAdmin:false,stepUpFresh:recentSignIn(auth.user)};
      if(!authority.platformAdmin)authority.siteAdmin=(await administeredTenantIds(auth.user.id)).length>0;
      return json(req,authority);
    }

    if(req.method==="POST"&&path==="/site-admins/bootstrap"){
      // Special recovery path for a site without a single active administrator.
      // It is NOT an unrestricted role-grant endpoint; the database function
      // serializes vacancy checks and enforces site/tenant binding a second time.
      if(!await verifiedEkodiAccount(auth.user)||!await platformAdmin(auth.user.id))
        return json(req,{ok:false,error:"verified_google_super_admin_required"},403);
      const body=await req.json().catch(()=>null);
      const site=clip(body?.site,60).toLowerCase();
      const tenant=clip(body?.tenant,80).toLowerCase();
      const email=clip(body?.email,254).toLowerCase();
      if(!/^[a-z0-9][a-z0-9_-]{1,59}$/.test(site)||
         !/^[a-z0-9][a-z0-9_-]{1,79}$/.test(tenant)||
         !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))
        return json(req,{ok:false,error:"invalid_site_tenant_or_email"},400);
      const {data,error}=await admin.rpc("ekodi_bootstrap_vacant_site_admin",{
        p_actor_user_id:auth.user.id,p_tenant_slug:tenant,
        p_site_key:site,p_target_email:email
      });
      if(error)throw error;
      if(data?.ok!==true)return json(req,data??{ok:false,error:"bootstrap_denied"},
        data?.code==="SITE_ALREADY_HAS_ADMIN"?409:403);
      // If an EKODI account already holds this verified email (any login path),
      // update the derived workspace context without altering any other tenant.
      const {data:targetUsers,error:targetError}=await admin.from("login_identities")
        .select("auth_user_id").eq("email",email).eq("email_verified",true).eq("status","active").limit(1);
      if(targetError)throw targetError;
      let activationReady=!targetUsers?.[0]?.auth_user_id;
      if(targetUsers?.[0]?.auth_user_id){
        try{
          const {error:syncError}=await admin.rpc("apply_preregistered_access",{p_user_id:targetUsers[0].auth_user_id});
          if(syncError)throw syncError;
          await syncPersonAccess(targetUsers[0].auth_user_id);
          activationReady=true;
        }catch(error){
          console.error("site admin bootstrap: grant recorded but identity activation pending",error);
        }
      }
      return json(req,{...data,authentication:"ekodi_account_required",audit:"recorded",
        activation:activationReady?"ready_or_awaiting_ekodi_login":"pending_sync"},201);
    }

    if(req.method==="GET"&&path==="/workspaces"){
      const site=clip(requestUrl.searchParams.get("site"),60);
      if(!site)return json(req,{error:"site_required"},400);
      const {data,error}=await auth.db.rpc("current_site_workspaces",{p_site_key:site});
      if(error)throw error;
      return json(req,{workspaces:Array.isArray(data)?data:[],user:{id:auth.user.id,email:auth.user.email??null,name:auth.user.user_metadata?.full_name??auth.user.user_metadata?.name??null}});
    }

    if(req.method==="GET"&&path==="/reviewer"){
      const site=clip(requestUrl.searchParams.get("site"),60),tenantSlug=clip(requestUrl.searchParams.get("tenant"),80);
      if(!site||!tenantSlug)return json(req,{error:"site_and_tenant_required"},400);
      const tenant=await tenantBySlug(tenantSlug);
      if(!tenant)return json(req,{error:"tenant_not_found"},404);
      const reviewer=await tenantReviewerAuthorization(auth.user.id,tenant.id);
      if(!reviewer.allowed)return json(req,{allowed:false,error:"reviewer_required"},403);
      return json(req,{allowed:true,authority:reviewer.authority,role:reviewer.role,mode:"edit",scope:"tenant:"+tenant.slug,tenant:{id:tenant.id,slug:tenant.slug,name:tenant.name}});
    }

    if(req.method==="POST"&&path==="/request"){
      const body=await req.json();
      const site=clip(body?.site,60),tenantSlug=clip(body?.tenant,80),note=clip(body?.note,1000)||null;
      const requestedRole=["member","store_owner","store_staff"].includes(body?.role)?body.role:"member";
      const requestedPlan=plans.has(body?.plan)?body.plan:(site==="marketing"?"pro":"standard");
      const businessName=clip(body?.business_name,160)||null;
      const contactPhone=clip(body?.contact_phone,40)||null;
      const businessNumber=clip(body?.business_number,40)||null;
      if(!site)return json(req,{error:"site_required"},400);
      const cgmaJoin=site==="cgma"&&requestedRole==="member";
      if(cgmaJoin){
        if(tenantSlug!=="cheonggye"&&tenantSlug!=="cgma")return json(req,{error:"invalid_cgma_tenant"},400);
        const {data:verified,error:identityError}=await auth.db.rpc("cgma_member_join_identity");
        if(identityError||verified!==true)return json(req,{error:"identity_verification_required"},403);
        const {data:member,error:memberError}=await auth.db.rpc("cgma_member_join_status");
        if(memberError)throw memberError;
        if(member?.state==="approved")return json(req,{ok:true,already_authorized:true,accountLinked:true});
      }
      const {data:access}=await auth.db.rpc("current_site_access",{p_site_key:site});
      // A store registration (role store_owner/store_staff + 상호) is a separate request even for someone who is
      // already a member: "목록에 없는 점포 → 신규 점포 가입신청" (2026-12-08). Plain member requests keep the old rule.
      const storeRequest=site!=="marketing"&&requestedRole!=="member"&&!!businessName;
      if(!cgmaJoin){
      if(site!=="marketing"&&!storeRequest&&(access?.status==="active"||access?.status==="pre_registered"))return json(req,{ok:true,already_authorized:true,access});
      }
      const tenant=tenantSlug?await tenantBySlug(tenantSlug):null;
      if(tenantSlug&&!tenant)return json(req,{error:"tenant_not_found"},404);
      // Record the EKODI account's verified email so reviewers see the real person,
      // whichever login path this session came through.
      const requester=await ekodiAccount(auth.user.id).catch(()=>null);
      const email=String(cgmaJoin?(auth.user.email??""):(requester?.verified_emails?.[0]??auth.user.email??"")).toLowerCase();
      if(!email)return json(req,{error:"email_required"},400);
      const relatedUserIds=cgmaJoin?[auth.user.id]:await personAuthUserIds(auth.user.id);
      let q=admin.from("site_access_requests").select("id,status,requested_at,requested_plan,business_name").in("user_id",relatedUserIds).eq("site_key",site).eq("status","pending");
      q=tenant?.id?q.eq("tenant_id",tenant.id):q.is("tenant_id",null);
      if(storeRequest)q=q.eq("requested_role",requestedRole).eq("business_name",businessName);
      const {data:pendingRows,error:pendingError}=await q.limit(1);
      if(pendingError)throw pendingError;
      const pending=pendingRows?.[0]??null;
      if(pending)return json(req,{ok:true,already_pending:true,request:pending});
      const {data:created,error}=await admin.from("site_access_requests").insert({user_id:auth.user.id,email,site_key:site,tenant_id:tenant?.id??null,requested_role:requestedRole,requested_plan:requestedPlan,business_name:businessName,contact_phone:contactPhone,business_number:businessNumber,status:"pending",applicant_note:note}).select("id,site_key,requested_role,requested_plan,status,business_name,requested_at").single();
      if(error)throw error;
      return json(req,{ok:true,request:created},201);
    }

    if(req.method==="POST"&&path==="/handoff"){
      const body=await req.json();
      const site=clip(body?.site,60);
      const returnTo=validHandoff(site,clip(body?.return_to,500));
      const workspaceKey=clip(body?.workspace_key,180)||null;
      if(!site||!returnTo)return json(req,{error:"invalid_handoff_target"},400);
      const email=String(auth.user.email??"").trim().toLowerCase();
      if(!email)return json(req,{error:"email_required"},400);

      if(site==="portal"||site==="seonammedi"){
        const {data,error}=await admin.auth.admin.generateLink({type:"magiclink",email});
        const tokenHash=data?.properties?.hashed_token;
        if(error||!tokenHash){
          console.error(site+" handoff generateLink",error?.message||"missing_hashed_token");
          return json(req,{error:"handoff_token_issue_failed"},503);
        }
        return json(req,{ok:true,tokenHash,type:"email",returnTo,expiresFor:"single_use",workspace:null});
      }

      const {data:workspaceData,error:workspaceError}=await auth.db.rpc("current_site_workspaces",{p_site_key:site});
      if(workspaceError)throw workspaceError;
      const workspaces=Array.isArray(workspaceData)?workspaceData:[];
      let selected=workspaceKey
        ?workspaces.find((item:any)=>item?.workspace_key===workspaceKey)
        :workspaces.find((item:any)=>item?.source==="registry"&&item?.requires_handoff===true);
      if(!selected){
        const tenantSlug=tenantAdminSite.get(site)||null;
        const tenant=tenantSlug?await tenantBySlug(tenantSlug):null;
        const reviewer=tenant?await tenantReviewerAuthorization(auth.user.id,tenant.id):{allowed:false,authority:"none",role:null,roles:[] as string[]};
        if(reviewer.allowed&&tenant){
          selected={workspace_key:`reviewer:${tenant.slug}`,workspace_name:tenant.name,workspace_kind:"organization",tenant_id:tenant.id,tenant:tenant.slug,store_id:null,store_name:null,role:reviewer.role,status:"active",source:"reviewer",plan:"admin",requires_handoff:true,authority:reviewer.authority};
        }
      }
      if(!selected||selected.requires_handoff!==true||!["active","pre_registered"].includes(String(selected.status||""))){
        return json(req,{error:"site_access_required"},403);
      }

      const {data,error}=await admin.auth.admin.generateLink({type:"magiclink",email});
      const tokenHash=data?.properties?.hashed_token;
      if(error||!tokenHash){
        console.error("handoff generateLink",error?.message||"missing_hashed_token");
        return json(req,{error:"handoff_token_issue_failed"},503);
      }
      return json(req,{ok:true,tokenHash,type:"email",returnTo,expiresFor:"single_use",plan:selected.plan||"standard",workspace:selected});
    }

    if(req.method==="GET"&&path==="/pending"){
      const site=clip(requestUrl.searchParams.get("site"),60),tenantSlug=clip(requestUrl.searchParams.get("tenant"),80);
      if(!site)return json(req,{error:"site_required"},400);
      const tenant=tenantSlug?await tenantBySlug(tenantSlug):null;
      let reviewer=await tenantReviewerAuthorization(auth.user.id,tenant?.id??null);
      if(site==="cgma"&&tenant?.id==="c1b26bcc-05f8-4392-b665-ec5c44008e91"){
        const {data:allowed,error}=await auth.db.rpc("cgma_member_manager_context");
        if(error||allowed!==true)return json(req,{error:"reviewer_required"},403);
        reviewer={allowed:true,roles:["cgma_member_manager"],authority:"tenant",role:"cgma_member_manager"};
      }
      await observeAccessTrustShadow({subjectId:auth.user.id,workspaceId:tenant?.id??null,site,action:"pending.read",risk:"medium",legacyAllowed:reviewer.allowed,roles:reviewer.roles});
      if(!reviewer.allowed)return json(req,{error:"reviewer_required"},403);
      let q=admin.from("site_access_requests").select("id,user_id,email,site_key,tenant_id,requested_role,requested_plan,status,business_name,contact_phone,business_number,applicant_note,requested_at").eq("site_key",site).eq("status","pending").order("requested_at");
      if(tenant?.id)q=q.eq("tenant_id",tenant.id);
      const {data,error}=await q;
      if(error)throw error;
      return json(req,{requests:data??[]});
    }

    if(req.method==="POST"&&path==="/review"){
      const body=await req.json(),id=clip(body?.request_id,80),decision=body?.decision==="approve"?"approved":body?.decision==="reject"?"rejected":null,note=clip(body?.admin_note,1000)||null;
      if(!id||!decision)return json(req,{error:"request_and_decision_required"},400);
      const {data:row}=await admin.from("site_access_requests").select("*").eq("id",id).maybeSingle();
      if(!row||row.status!=="pending")return json(req,{error:"request_not_pending"},400);
      if(row.site_key==="cgma"&&row.requested_role==="member"){
        if(row.tenant_id!=="c1b26bcc-05f8-4392-b665-ec5c44008e91")return json(req,{error:"invalid_cgma_tenant"},400);
        const {data:allowed,error:managerError}=await auth.db.rpc("cgma_member_manager_context");
        if(managerError||allowed!==true)return json(req,{error:"reviewer_required"},403);
        if(decision==="approved"){
          const {data,error}=await auth.db.rpc("cgma_member_join_review",{p_request:id,p_method:body?.verification_method??"",p_confirmed:body?.membership_confirmed===true,p_note:note??""});
          if(error)return json(req,{error:String(error.message||"membership_verification_failed")},error.code==="42501"?403:409);
          return json(req,{ok:true,...data,tenant:null,store:null});
        }
        const {error}=await admin.from("site_access_requests").update({status:"rejected",admin_note:note,reviewed_by:auth.user.id,reviewed_at:new Date().toISOString()}).eq("id",id).eq("status","pending");
        if(error)throw error;
        return json(req,{ok:true,status:"rejected"});
      }
      const reviewer=await tenantReviewerAuthorization(auth.user.id,row.tenant_id);
      await observeAccessTrustShadow({subjectId:auth.user.id,workspaceId:row.tenant_id??null,site:clip(row.site_key,60),action:"review",risk:"high",legacyAllowed:reviewer.allowed,roles:reviewer.roles});
      if(!reviewer.allowed)return json(req,{error:"reviewer_required"},403);
      let tenant:any=null;
      let store:any=null;
      if(decision==="approved"){
        if(row.site_key==="marketing"){
          tenant=await createMarketingTenant(row);
          store=await ensurePrimaryStore(tenant,row);
        }else if(row.tenant_id){
          const {data}=await admin.from("tenants").select("id,slug,name").eq("id",row.tenant_id).maybeSingle();
          tenant=data??null;
          if(tenant&&(row.requested_role==="store_owner"||row.requested_role==="store_staff")&&row.business_name)store=await createRegisteredStore(row);
        }
        const targetTenantId=tenant?.id??row.tenant_id??null;
        const plan=plans.has(row.requested_plan)?row.requested_plan:"standard";
        const {error:regErr}=await admin.from("site_access_registry").upsert({email:String(row.email).toLowerCase(),site_key:row.site_key,tenant_id:targetTenantId,role:row.requested_role,status:"active",source:"approved_request",note,plan},{onConflict:"email,site_key,tenant_id,role"});
        if(regErr)throw regErr;
        const {error:applyErr}=await admin.rpc("apply_preregistered_access",{p_user_id:row.user_id});
        if(applyErr)throw applyErr;
        await syncPersonAccess(row.user_id);
        if(store?.id){
          const {error:storeMemberErr}=await admin.from("store_members").upsert({store_id:store.id,user_id:row.user_id,role:row.requested_role},{onConflict:"store_id,user_id,role"});
          if(storeMemberErr)throw storeMemberErr;
          await syncPersonAccess(row.user_id);
        }
        if(targetTenantId!==row.tenant_id){
          const {error:requestTenantErr}=await admin.from("site_access_requests").update({tenant_id:targetTenantId}).eq("id",id);
          if(requestTenantErr)throw requestTenantErr;
        }
      }
      const {error:updateErr}=await admin.from("site_access_requests").update({status:decision,admin_note:note,reviewed_by:auth.user.id,reviewed_at:new Date().toISOString()}).eq("id",id);
      if(updateErr)throw updateErr;
      return json(req,{ok:true,status:decision,tenant:tenant?{id:tenant.id,slug:tenant.slug,name:tenant.name}:null,store:store?{id:store.id,slug:store.slug,name:store.name}:null});
    }

    if(req.method==="GET"&&path==="/cgma/membership-bindings"){
      const {data,error}=await auth.db.rpc("cgma_member_join_list");
      if(error)return json(req,{error:"reviewer_required"},403);
      return json(req,{members:data??[]});
    }
    if(req.method==="POST"&&path==="/cgma/membership-revoke"){
      const body=await req.json();
      const {data,error}=await auth.db.rpc("cgma_member_join_revoke",{p_person:clip(body?.person_id,80),p_reason:clip(body?.reason,500)});
      if(error)return json(req,{error:String(error.message||"membership_revoke_failed")},error.code==="42501"?403:409);
      return json(req,{ok:true,...data});
    }
    return json(req,{error:"not_found"},404);
  }catch(error){
    console.error("access-api",error);
    return json(req,{error:"access_api_failed"},500);
  }
});