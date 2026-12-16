// EKODI-authenticated first-use invitation + guest receipt ownership.
// Authority must be the existing central EKODI grant service, not a parallel local admin role.
// The host supplies verified EKODI principal resolution and atomic grant/claim adapters.
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers});
const fail=(status,error)=>json(status,{ok:false,error});
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const encoder=new TextEncoder();
const validId=v=>typeof v==='string'&&uuid.test(v);
const validToken=v=>typeof v==='string'&&tokenPattern.test(v);
const normalizedEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())?v.trim().toLowerCase():null;
const hex=bytes=>[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function hash(v){return hex(await crypto.subtle.digest('SHA-256',encoder.encode(v)))}
function newToken(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
const capabilities=Object.freeze(['petition:read','petition:review','petition:withdraw','petition:export']);
async function bounded(request){
 const reader=request.body?.getReader();if(!reader)throw Error('missing');
 const chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();throw Error('size')}chunks.push(value)}}finally{reader.releaseLock()}
 const result=new Uint8Array(size);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(result));
}
function validPrincipal(p){return p?.kind==='user'&&typeof p.id==='string'&&p.id.length<=240&&p.id.startsWith('person:')&&p.provider==='supabase'&&typeof p.email==='string'&&p.email.length>0}
export async function handleResidentPetitionIdentity(request,{policy,principalFor,authority,store,rateLimit,audit,now=()=>new Date()}={}){
 const path=new URL(request.url).pathname;
 const action=({'/guro/api/admin-invite':'issue','/guro/api/admin-invite/accept':'accept','/guro/api/my/claim':'claim','/guro/api/my':'mine','/guro/api/my/prefill':'prefill'})[path];
 if(!action)return null;
 if(policy?.enabled!==true||policy?.privacyApproved!==true||policy?.publicationApproved!==true||!policy.workspaceId||!policy.petitionId||typeof principalFor!=='function'||typeof rateLimit!=='function')return fail(503,'unavailable');
 const method=['mine','prefill'].includes(action)?'GET':'POST';
 if(request.method!==method)return fail(405,'method_not_allowed');
 if(method==='POST'&&(request.headers.get('origin')!==new URL(request.url).origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')))return fail(403,'forbidden');
 const scope={workspaceId:policy.workspaceId,petitionId:policy.petitionId};
 try{
  const principal=await principalFor(request);if(!validPrincipal(principal))return fail(401,'login_required');
  if(await rateLimit(request,{...scope,action,personId:principal.id})!==true)return fail(429,'try_later');
  const clock=now(),at=clock.toISOString();
  if(action==='mine'||action==='prefill'){
   if(typeof store?.listOwn!=='function'||typeof audit!=='function')return fail(503,'unavailable');
   const records=await store.listOwn({...scope,personId:principal.id});
   if(!Array.isArray(records)||records.length>1000||records.some(r=>r.workspaceId!==scope.workspaceId||r.petitionId!==scope.petitionId||r.ownerPersonId!==principal.id))return fail(503,'unavailable');
   if(await audit(request,{...scope,actorId:principal.id,action:action==='prefill'?'petition:prefill_own':'petition:read_own',count:records.length,at})!==true)return fail(503,'unavailable');
   if(action==='prefill'){
    const latest=records.filter(r=>r.status!=='rejected').sort((a,b)=>String(b.receivedAt||'').localeCompare(String(a.receivedAt||'')))[0];
    return json(200,{ok:true,profile:latest?{name:latest.name,address:latest.address,birthDate:latest.birthDate}:null});
   }
   return json(200,{ok:true,records:records.map(r=>({receiptId:r.receiptId,name:r.name,address:r.address,birthDate:r.birthDate,signature:r.signature,status:r.status,receivedAt:r.receivedAt,petitionVersion:r.petitionVersion}))});
  }
  const input=await bounded(request).catch(()=>null);if(!input)return fail(400,'invalid_input');
  if(action==='issue'){
   if(typeof authority?.mayIssuePetitionInvite!=='function'||typeof authority?.issuePetitionInvite!=='function')return fail(503,'unavailable');
   if(await authority.mayIssuePetitionInvite(principal,scope)!==true)return fail(403,'forbidden');
   const targetEmail=normalizedEmail(input.targetEmail);
   if(!targetEmail)return fail(400,'target_email_required');
   const token=newToken(),tokenHash=await hash(token);
   const expiresAt=new Date(+clock+72*3600000).toISOString();
   const issued=await authority.issuePetitionInvite({...scope,tokenHash,issuerPersonId:principal.id,targetEmail,capabilities:[...capabilities],expiresAt,at});
   if(issued?.committed!==true||issued.auditCommitted!==true)return fail(503,'unavailable');
   return json(201,{ok:true,inviteUrl:new URL('/guro/invite#'+token,request.url).href,expiresAt});
  }
  if(action==='accept'){
   if(!validToken(input.token))return fail(400,'invalid_input');
   if(typeof authority?.acceptPetitionInviteAtomically!=='function')return fail(503,'unavailable');
   // Must atomically check the designated verified email, consume one unexpired invite, bind the first verified person, grant only
   // the four petition capabilities in the existing EKODI authority registry, and audit.
   // Same-person retries may succeed idempotently; a different person may never succeed.
   const result=await authority.acceptPetitionInviteAtomically({...scope,tokenHash:await hash(input.token),personId:principal.id,email:principal.email,capabilities:[...capabilities],at});
   if(result?.outcome==='invalid'||result?.outcome==='already_claimed'||result?.outcome==='email_mismatch')return fail(403,'invite_unavailable');
   if(result?.outcome!=='committed'||result.auditCommitted!==true||result.personId!==principal.id)return fail(503,'unavailable');
   return json(200,{ok:true,role:'petition_admin',next:'/guro/manage'});
  }
  if(!validId(input.receiptId)||!validId(input.claimCode))return fail(400,'invalid_input');
  if(typeof store?.claimOwn!=='function')return fail(503,'unavailable');
  // The private client-generated submission UUID is a separate possession proof, not the receipt.
  // Names, addresses and birthdays alone never establish identity or record ownership.
  const result=await store.claimOwn({...scope,receiptId:input.receiptId,submissionId:input.claimCode,personId:principal.id,at});
  if(result?.outcome==='invalid'||result?.outcome==='already_claimed')return fail(403,'claim_unavailable');
  if(result?.outcome!=='committed'||result.auditCommitted!==true)return fail(503,'unavailable');
  return json(200,{ok:true,next:'/guro/my'});
 }catch{return fail(503,'unavailable')}
}
