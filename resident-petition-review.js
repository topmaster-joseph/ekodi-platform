// Private petition review/withdrawal lifecycle. No direct route or privileges are granted.
// The host supplies the existing identity, scoped authorization and an atomic durable store.
// transition() must compare-and-set state and record the audit event in the same transaction.
const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer'};
const json=(status,value)=>new Response(JSON.stringify(value),{status,headers});
const fail=(status,error)=>json(status,{ok:false,error});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validId=v=>typeof v==='string'&&uuid.test(v);
const isText=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
const transitions=Object.freeze({
 approve:{from:['received_pending_review'],to:'approved',capability:'petition:review'},
 reject:{from:['received_pending_review'],to:'rejected',capability:'petition:review'},
 withdraw:{from:['received_pending_review','approved','rejected'],to:'withdrawn',capability:'petition:withdraw'}
});
async function readBounded(request){
 const reader=request.body?.getReader();if(!reader)throw Error('missing');
 let chunks=[],size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();throw Error('size')}chunks.push(value)}}
 finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export async function handleResidentPetitionReview(request,{policy,store,authorize,now=()=>new Date()}={}){
 if(request.method!=='POST')return fail(405,'method_not_allowed');
 if(policy?.enabled!==true||policy?.privacyApproved!==true||policy?.publicationApproved!==true||
 !isText(policy.workspaceId,128)||!isText(policy.petitionId,128)||typeof store?.transition!=='function'||typeof authorize!=='function')return fail(503,'review_unavailable');
 if(request.headers.get('origin')!==new URL(request.url).origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return fail(403,'forbidden');
 let input;try{input=await readBounded(request)}catch{return fail(400,'invalid_input')}
 if(!input||!validId(input.receiptId)||typeof input.action!=='string'||!Object.hasOwn(transitions,input.action))return fail(400,'invalid_input');
 const rule=transitions[input.action],scope={workspaceId:policy.workspaceId,petitionId:policy.petitionId};
 try{
  const principal=await authorize(request,{...scope,capability:rule.capability});
  // Actor is derived only from the verified server principal, never the request body.
  if(principal?.allowed!==true||!isText(principal.actorId,128))return fail(403,'forbidden');
  const at=now().toISOString();
  const result=await store.transition({...scope,receiptId:input.receiptId,expectedStatuses:rule.from.slice(),
   newStatus:rule.to,at,requireUnexpired:true,actorId:principal.actorId,auditAction:'petition:'+input.action,
   // Withdrawn payload and signature must be erased, keeping only minimal non-content audit metadata.
   erasePersonalData:input.action==='withdraw'});
  if(result?.outcome==='not_found')return fail(404,'not_found');
  if(result?.outcome==='conflict')return fail(409,'state_conflict');
  if(result?.outcome!=='committed'||result.auditCommitted!==true||result.status!==rule.to)return fail(503,'review_unavailable');
  return json(200,{ok:true,status:rule.to});
 }catch{return fail(503,'review_unavailable')}
}
