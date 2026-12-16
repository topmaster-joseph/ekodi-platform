// CGMA assembly self-RSVP broker. Only this server calls the narrow service-role RPC.
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=v=>typeof v==='string'&&ID.test(v);
const result=(status,http=200)=>({http,data:{status,...(status==='saved'?{ok:true}:{})}});
function normalizePhone(v){
 if(typeof v!=='string'||!/^[+0-9()\s-]+$/u.test(v))return '';
 let p=v.replace(/[^0-9]/g,'');
 if(p.startsWith('82'))p='0'+p.slice(2);
 return /^0[0-9]{8,10}$/.test(p)?p:'';
}
async function boundedJson(req){
 if((req.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/json'||!req.body)return null;
 const reader=req.body.getReader();let bytes=0,body='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>4096){await reader.cancel();return null;}body+=decoder.decode(value,{stream:true});}
  const parsed=JSON.parse(body+decoder.decode());
  return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:null;
 }catch{return null;}finally{reader.releaseLock();}
}
const errorStatus={
 verified_rsvp_unavailable:['unavailable',503],trusted_server_required:['unavailable',503],
 identity_required:['identity_required',401],invalid_choice:['invalid_input',400],invalid_contact:['invalid_input',400],
 stale_revision:['stale_revision',409],attendance_locked:['attendance_locked',409],roster_verification_stale:['verification_required',409],
 store_not_eligible:['verification_required',409],store_already_registered:['store_already_registered',409],
 pending_proxy_request:['pending_proxy_request',409],special_request_store_mismatch:['special_request_store_mismatch',409],application_closed:['application_closed',409],membership_fees_unconfirmed:['membership_fees_unconfirmed',409],membership_approval_required:['membership_approval_required',409]
};
export async function submitCgmaVerifiedRsvp(req,deps){
 try{
  if(!deps.enabled)return result('unavailable',503);
  if(req.method!=='POST')return result('method_not_allowed',405);
  if(req.headers.get('origin')!=='https://ekodi.kr')return result('forbidden',403);
  const bearer=req.headers.get('authorization')||'';
  if(!/^Bearer [^\s]{1,8192}$/.test(bearer)||!validId(deps.userId))return result('identity_required',401);
  const p=await boundedJson(req);
  if(!p||!['참석','불참'].includes(p.choice)||!Number.isSafeInteger(p.publishedRevision)||p.publishedRevision<1)return result('invalid_input',400);
  const identity=await deps.identity();
  if(identity?.authenticated!==true||identity?.canonical!==true||identity.auth_user_id!==deps.userId||!validId(identity.person_id))return result('identity_required',401);
  let store=null,name=null,phone=null,verifiedAt=null;
  if(p.choice==='참석'){
   if(p.participationType!=='self'||!validId(p.storeId)||typeof p.name!=='string')return result('invalid_input',400);
   name=p.name.normalize('NFC').trim();phone=normalizePhone(p.phone);
   if(!name||name.length>100||!phone)return result('invalid_input',400);
   // Timestamp before the authoritative roster read, never supplied by the browser.
   verifiedAt=new Date(deps.now()).toISOString();
   const proof=await deps.roster(bearer);
   if(proof?.status==='unavailable')return result('unavailable',503);
   if(proof?.status!=='confirmed'||proof.membership!=='regular'||!validId(proof.profile?.storeId)||proof.profile.storeId!==p.storeId)return result('verification_required',409);
   store=proof.profile.storeId;
  }
  const rpc=await deps.write({p_user:deps.userId,p_person:identity.person_id,p_choice:p.choice,p_store:store,p_name:name,p_phone:phone,p_published_revision:p.publishedRevision,p_verified_at:verifiedAt});
  if(rpc?.error){const e=errorStatus[rpc.error.message];return e?result(e[0],e[1]):result('unavailable',503);}
  return rpc?.data?.ok===true?result('saved'):result('unavailable',503);
 }catch{return result('unavailable',503);}
}

export async function readCgmaMaterials(req,deps){
 try{
  if(!deps.enabled)return result('unavailable',503);
  if(req.method!=='GET')return result('method_not_allowed',405);
  if(req.headers.get('origin')!=='https://ekodi.kr')return result('forbidden',403);
  const bearer=req.headers.get('authorization')||'';
  if(!/^Bearer [^\s]{1,8192}$/.test(bearer)||!validId(deps.userId))return result('identity_required',401);
  const identity=await deps.identity();
  if(identity?.authenticated!==true||identity?.canonical!==true||identity.auth_user_id!==deps.userId||!validId(identity.person_id))return result('identity_required',401);
  const at=new Date(deps.now()).toISOString();
  const proof=await deps.roster(bearer);
  if(proof?.status==='unavailable')return result('unavailable',503);
  if(proof?.status!=='confirmed'||proof.membership!=='regular'||!validId(proof.profile?.storeId))return result('verification_required',403);
  const rpc=await deps.read({p_user:deps.userId,p_person:identity.person_id,p_verified_at:at});
  if(rpc?.error)return result('unavailable',503);
  const d=rpc?.data;
  if(d?.status==='withheld')return result('withheld');
  if(!['agenda_only','released'].includes(d?.status)||!Number.isSafeInteger(d.publishedRevision)||!Array.isArray(d.agenda))return result('unavailable',503);
  const agenda=d.agenda.map(({time,kind,title,detail})=>({time,kind,title,detail}));
  if(d.status==='agenda_only')return {http:200,data:{status:'agenda_only',publishedRevision:d.publishedRevision,agenda}};
  if(!Array.isArray(d.materials?.progress)||!Array.isArray(d.materials?.budgetLines)||!Number.isFinite(d.materials?.budgetTotal))return result('unavailable',503);
  return {http:200,data:{status:'released',publishedRevision:d.publishedRevision,agenda,materials:{progress:d.materials.progress.map(({period,title,detail})=>({period,title,detail})),budgetLines:d.materials.budgetLines.map(({item,basis,qty,unit,amount})=>({item,basis,qty,unit,amount})),budgetTotal:d.materials.budgetTotal}}};
 }catch{return result('unavailable',503);}
}
