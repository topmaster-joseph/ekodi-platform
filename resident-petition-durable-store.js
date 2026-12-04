// Private D1 adapter; the host supplies a dedicated approved DB binding and an AES-GCM key.
// No keys are generated or persisted here. Never pass payloads into platform telemetry.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const scopeArgs=s=>[s.workspaceId,s.petitionId];
const payload=r=>({name:r.name,address:r.address,birthDate:r.birthDate,...(r.phone?{phone:r.phone}:{}),signature:r.signature,submissionId:r.submissionId,petitionVersion:r.petitionVersion,privacyVersion:r.privacyVersion,petitionConsent:r.petitionConsent,privacyConsent:r.privacyConsent});
const aad=(s,id)=>enc.encode(JSON.stringify(['resident-petition-v1',s.workspaceId,s.petitionId,id]));
const checkKey=k=>k?.type==='secret'&&k.algorithm?.name==='AES-GCM'&&k.algorithm?.length===256&&k.usages?.includes('encrypt')&&k.usages?.includes('decrypt');
export function createResidentPetitionDurableStore({db,key,now=()=>new Date()}={}){
 if(typeof db?.prepare!=='function'||typeof db?.batch!=='function'||!checkKey(key))throw Error('private_binding_required');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 async function seal(s,id,p){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(s,id)},key,enc.encode(JSON.stringify(p)));
  return {cipher:b64(cipher),iv:b64(iv)};
 }
 async function open(s,r){
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(r.payload_iv),additionalData:aad(s,r.submission_id)},key,unb64(r.payload_cipher));
  return JSON.parse(dec.decode(raw));
 }
 const find=(s,id)=>stmt('SELECT * FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND submission_id=?',...scopeArgs(s),id).first();
 return {
  async health(){
   try{await db.prepare('SELECT receipt_id FROM resident_petition_records LIMIT 0').all();await db.prepare('SELECT event_id FROM resident_petition_audit LIMIT 0').all();return true}catch{return false}
  },
  async submit(r){
   const p=payload(r),id=crypto.randomUUID(),encrypted=await seal(r,r.submissionId,p);
   await stmt("INSERT INTO resident_petition_records(workspace_id,petition_id,submission_id,receipt_id,status,payload_cipher,payload_iv,received_at,expires_at,owner_person_id) VALUES(?,?,?,?,'received_pending_review',?,?,?,?,?) ON CONFLICT(workspace_id,petition_id,submission_id) DO NOTHING",...scopeArgs(r),r.submissionId,id,encrypted.cipher,encrypted.iv,r.receivedAt,r.expiresAt,r.ownerPersonId||null).run();
   const row=await find(r,r.submissionId);
   if(!row||row.withdrawn_at||row.expires_at<=now().toISOString())throw Error('receipt_unavailable');
   if((row.owner_person_id||null)!==(r.ownerPersonId||null))throw Error('submission_owner_conflict');
   if(JSON.stringify(await open(r,row))!==JSON.stringify(p))throw Error('submission_conflict');
   return {id:row.receipt_id};
  },
  async listPrivate(s){
   const result=await stmt("SELECT * FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND status<>'withdrawn' AND expires_at>? ORDER BY received_at,receipt_id LIMIT 10001",...scopeArgs(s),now().toISOString()).all();
   if(!Array.isArray(result.results)||result.results.length>10000)throw Error('list_limit');
   return Promise.all(result.results.map(async r=>({...await open(s,r),workspaceId:r.workspace_id,petitionId:r.petition_id,receiptId:r.receipt_id,status:r.status,receivedAt:r.received_at,expiresAt:r.expires_at,withdrawnAt:r.withdrawn_at})));
  },
  async claimOwn(r){
   const event=crypto.randomUUID();
   const update=stmt("UPDATE resident_petition_records SET owner_person_id=?,last_event_id=? WHERE workspace_id=? AND petition_id=? AND receipt_id=? AND submission_id=? AND owner_person_id IS NULL AND status<>'withdrawn' AND expires_at>?",r.personId,event,...scopeArgs(r),r.receiptId,r.submissionId,r.at);
   const audit=stmt("INSERT INTO resident_petition_audit(event_id,workspace_id,petition_id,receipt_id,actor_id,action,at) SELECT ?,workspace_id,petition_id,receipt_id,?,'petition:claim_own',? FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND receipt_id=? AND last_event_id=?",event,r.personId,r.at,...scopeArgs(r),r.receiptId,event);
   const results=await db.batch([update,audit]);
   if(results.some(x=>x.success!==true))throw Error('transaction_failed');
   if(results[0].meta?.changes===1&&results[1].meta?.changes===1)return {outcome:'committed',auditCommitted:true};
   if(results[0].meta?.changes!==0||results[1].meta?.changes!==0)throw Error('audit_mismatch');
   const row=await stmt("SELECT owner_person_id FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND receipt_id=? AND submission_id=? AND status<>'withdrawn' AND expires_at>?",...scopeArgs(r),r.receiptId,r.submissionId,r.at).first();
   if(row?.owner_person_id===r.personId)return {outcome:'committed',auditCommitted:true};
   return {outcome:row?.owner_person_id?'already_claimed':'invalid'};
  },
  async listOwn(s){
   const result=await stmt("SELECT * FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND owner_person_id=? AND status<>'withdrawn' AND expires_at>? ORDER BY received_at,receipt_id LIMIT 1001",...scopeArgs(s),s.personId,now().toISOString()).all();
   if(!Array.isArray(result.results)||result.results.length>1000)throw Error('list_limit');
   return Promise.all(result.results.map(async r=>({...await open(s,r),workspaceId:r.workspace_id,petitionId:r.petition_id,ownerPersonId:r.owner_person_id,receiptId:r.receipt_id,status:r.status,receivedAt:r.received_at,expiresAt:r.expires_at})));
  },
  async transition(r){
   const valid=new Set(['received_pending_review','approved','rejected']);
   if(!Array.isArray(r.expectedStatuses)||!r.expectedStatuses.length||r.expectedStatuses.some(s=>!valid.has(s))||!['approved','rejected','withdrawn'].includes(r.newStatus)||!r.actorId)throw Error('bad_transition');
   const event=crypto.randomUUID(),erase=r.newStatus==='withdrawn';
   if(erase!==r.erasePersonalData)throw Error('bad_erasure');
   const placeholders=r.expectedStatuses.map(()=>'?').join(',');
   const update=stmt('UPDATE resident_petition_records SET status=?,last_event_id=?,owner_person_id=CASE WHEN ? THEN NULL ELSE owner_person_id END,withdrawn_at=CASE WHEN ? THEN ? ELSE withdrawn_at END,payload_cipher=CASE WHEN ? THEN NULL ELSE payload_cipher END,payload_iv=CASE WHEN ? THEN NULL ELSE payload_iv END WHERE workspace_id=? AND petition_id=? AND receipt_id=? AND expires_at>? AND status IN ('+placeholders+')',r.newStatus,event,erase?1:0,erase?1:0,r.at,erase?1:0,erase?1:0,...scopeArgs(r),r.receiptId,r.at,...r.expectedStatuses);
   const audit=stmt('INSERT INTO resident_petition_audit(event_id,workspace_id,petition_id,receipt_id,actor_id,action,at) SELECT ?,workspace_id,petition_id,receipt_id,?,?,? FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND receipt_id=? AND last_event_id=?',event,r.actorId,r.auditAction,r.at,...scopeArgs(r),r.receiptId,event);
   const results=await db.batch([update,audit]);
   if(results.some(x=>x.success!==true))throw Error('transaction_failed');
   if(results[0].meta?.changes===1&&results[1].meta?.changes===1)return {outcome:'committed',auditCommitted:true,status:r.newStatus};
   if(results[0].meta?.changes!==0||results[1].meta?.changes!==0)throw Error('audit_mismatch');
   const exists=await stmt('SELECT receipt_id FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND receipt_id=?',...scopeArgs(r),r.receiptId).first();
   return {outcome:exists?'conflict':'not_found'};
  },
  // Only call via the governed retention worker, with an approved retention schedule.
  async purgeExpired(s){
   return stmt('DELETE FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND expires_at<=?',...scopeArgs(s),now().toISOString()).run();
  }
 };
}
