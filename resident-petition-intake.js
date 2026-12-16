// Task guro-petition-20261202: reusable private resident-petition ingress.
// No live route, database binding, workspace authority, or publication is established by this module.
// The host must provide trusted policy, authenticated workspace authorization, durable idempotent
// storage, and a fail-closed abuse guard. Never place resident data in a public board or telemetry.
const json=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{
  'content-type':'application/json; charset=utf-8','cache-control':'no-store, private',
  'x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive',
  'referrer-policy':'no-referrer',...extra}});
const fail=(status,error)=>json({ok:false,error},status);
const str=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const date=/^\d{4}-\d{2}-\d{2}$/;
const ready=p=>p?.enabled===true&&p?.publicationApproved===true&&p?.privacyApproved===true&&
  str(p.workspaceId,128)&&str(p.petitionId,128)&&str(p.version,80)&&str(p.privacyVersion,80)&&
  str(p.controller,200)&&str(p.purpose,500)&&str(p.recipient,200)&&str(p.withdrawalContact,300)&&
  Number.isInteger(p.retentionDays)&&p.retentionDays>0&&p.retentionDays<=3650&&
  p.requireBirthDate===true;

export function normalizeKoreanMobile(value){
  if(typeof value!=='string'||value.length>20)return null;
  const digits=value.replace(/[\s-]/g,'');
  if(!/^01[016789]\d{7,8}$/.test(digits))return null;
  return digits.length===10?digits.slice(0,3)+'-'+digits.slice(3,6)+'-'+digits.slice(6):digits.slice(0,3)+'-'+digits.slice(3,7)+'-'+digits.slice(7);
}
export function normalizeResidentPetition(body,policy,today){
  if(!body||typeof body!=='object'||Array.isArray(body))return null;
  const name=str(body.name,60),address=str(body.address,240),birthDate=body.birthDate;
  // Contact is optional unless the trusted policy requires it; stored only as normalized digits-with-hyphens.
  let phone=null;
  if(body.phone!==undefined&&body.phone!==null&&body.phone!==''){phone=normalizeKoreanMobile(body.phone);if(!phone)return null}
  if(policy?.requirePhone===true&&!phone)return null;
  if(!name||!address||!date.test(typeof birthDate==='string'?birthDate:'')||
    birthDate<'1900-01-01'||birthDate>today)return null;
  const parsed=new Date(birthDate+'T00:00:00Z');
  if(!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==birthDate)return null;
  if(body.petitionVersion!==policy.version||body.privacyVersion!==policy.privacyVersion||
    body.petitionConsent!==true||body.privacyConsent!==true||
    !uuid.test(typeof body.submissionId==='string'?body.submissionId:''))return null;
  // Normalized strokes contain integer coordinates on a fixed 1000x500 canvas.
  const strokes=body.signature;
  if(!Array.isArray(strokes)||strokes.length<1||strokes.length>40)return null;
  let count=0,length=0;
  for(const stroke of strokes){
    if(!Array.isArray(stroke)||stroke.length<2||stroke.length>500)return null;
    let prev=null;
    for(const pt of stroke){
      if(!Array.isArray(pt)||pt.length!==2||!pt.every(Number.isInteger)||pt[0]<0||pt[0]>1000||pt[1]<0||pt[1]>500)return null;
      if(++count>2500)return null;
      if(prev)length+=Math.hypot(pt[0]-prev[0],pt[1]-prev[1]);
      prev=pt;
    }
  }
  if(length<20)return null;
  return {name,address,birthDate,...(phone?{phone}:{}),signature:strokes,submissionId:body.submissionId,
    petitionVersion:policy.version,privacyVersion:policy.privacyVersion,
    petitionConsent:true,privacyConsent:true};
}
async function boundedJson(request,max=32768){
  const reader=request.body?.getReader();
  if(!reader)throw Error('missing');
  const chunks=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
    if(total>max){await reader.cancel();throw Error('too_large')}chunks.push(value)}}
  finally{reader.releaseLock()}
  const bytes=new Uint8Array(total);let offset=0;
  for(const c of chunks){bytes.set(c,offset);offset+=c.length}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export async function handleResidentPetition(request,{policy,store,rateLimit,authorize,principalFor,now=()=>new Date()}={}){
  // Route mounting, trusted policy resolution, and store transaction semantics are host responsibilities.
  // No request body is consumed while disabled, or before rate limit/origin checks.
  if(!ready(policy)||!store||typeof store.submit!=='function'||typeof rateLimit!=='function'||
    typeof authorize!=='function')return fail(503,'intake_unavailable');
  if(request.method==='POST'){
    const origin=new URL(request.url).origin;
    if(request.headers.get('origin')!==origin||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return fail(403,'request_rejected');
    try{if(await rateLimit(request,{workspaceId:policy.workspaceId,petitionId:policy.petitionId})!==true)return fail(429,'try_later')}
    catch{return fail(503,'intake_unavailable')}
    let body;try{body=await boundedJson(request)}catch{return fail(400,'invalid_input')}
    let ownerPersonId=null;
    if(request.headers.has('authorization')){
      try{const principal=typeof principalFor==='function'?await principalFor(request):null;
        if(principal?.kind!=='user'||principal?.provider!=='supabase'||typeof principal.id!=='string'||!principal.id.startsWith('person:')||principal.id.length>240)return fail(401,'login_required');
        ownerPersonId=principal.id;
      }catch{return fail(401,'login_required')}
    }
    const received=now();
    const record=normalizeResidentPetition(body,policy,received.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}));
    if(!record)return fail(400,'invalid_input');
    // submit must atomically enforce scoped submission id uniqueness and reject different payloads
    // for the same id. It must encrypt/private-store the record and exclude it from logs/analytics.
    try{
      const receipt=await store.submit({...record,...(ownerPersonId?{ownerPersonId}:{}),workspaceId:policy.workspaceId,petitionId:policy.petitionId,
        receivedAt:received.toISOString(),expiresAt:new Date(+received+policy.retentionDays*86400000).toISOString()});
      if(!receipt||!uuid.test(receipt.id))return fail(503,'intake_unavailable');
      return json({ok:true,receiptId:receipt.id,status:'received_pending_review',...(ownerPersonId?{linkedToAccount:true}:{})},201);
    }catch{return fail(503,'intake_unavailable')}
  }
  // Only the trusted host's server-side scoped authorization may permit list/export.
  if(request.method==='GET'){
    try{if(await authorize(request,{workspaceId:policy.workspaceId,petitionId:policy.petitionId,capability:'petition:read'})!==true)return fail(403,'forbidden');
      if(typeof store.listPrivate!=='function')return fail(503,'intake_unavailable');
      const rows=await store.listPrivate({workspaceId:policy.workspaceId,petitionId:policy.petitionId});
      if(!Array.isArray(rows))return fail(503,'intake_unavailable');
      return json({ok:true,records:rows});
    }catch{return fail(503,'intake_unavailable')}
  }
  return json({ok:false,error:'method_not_allowed'},405,{allow:'GET, POST'});
}
