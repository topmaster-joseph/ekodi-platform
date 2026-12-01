// Candidate server-only D1 adapter. Schema must be applied by the guarded release.
// No member names, phone numbers, raw claim data or credentials are persisted.
const changes=r=>Number(r?.meta?.changes||0);
const validProof=v=>typeof v==='string'&&/^v1:[a-f0-9]{64}$/.test(v);
const validId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const methods=new Set(['in_person','registered_contact']);
const HOUR=3600000, PENDING_TTL=7*86400000;
export function createRosterLinkStore(DB,{now=Date.now,version=()=>crypto.randomUUID()}={}){
 if(!DB?.prepare)throw Error('roster_store_unavailable');
 const find=async person=>validId(person)?DB.prepare("SELECT * FROM cgma_roster_links WHERE person_id=? AND tenant='cheonggye'").bind(person).first():null;
 return {
  find,
  async pending(){
   const r=await DB.prepare("SELECT person_id,auth_user_id,proof,version,updated_at FROM cgma_roster_links WHERE tenant='cheonggye' AND state='pending' AND updated_at>=? ORDER BY updated_at DESC,person_id LIMIT 101").bind(now()-PENDING_TTL).all();
   if(!Array.isArray(r?.results))throw Error('roster_queue_unavailable');
   if(r.results.length>100)throw Error('roster_queue_capacity');
   return r.results;
  },
  async submit(person,user,proof){
   if(!validId(person)||!validId(user)||!validProof(proof))throw Error('invalid_roster_claim');
   const at=now(),window=at-HOUR;
   const r=await DB.prepare(SQL_SUBMIT).bind(person,user,proof,version(),at,at,window,window,window).run();
   if(changes(r)===1)return 'pending';
   return (await find(person))?.state==='approved'?'already_approved':'limited';
  },
  async approve({personId,version:expected,proof,rosterNo,storeId,reviewerId,reviewMethod}){
   if(!validId(personId)||!validId(storeId)||!validId(reviewerId)||!validProof(proof)||!/^\d{1,12}$/.test(String(rosterNo))||!methods.has(reviewMethod)||typeof expected!=='string')return false;
   const at=now();
   const r=await DB.prepare(SQL_APPROVE).bind(version(),String(rosterNo),storeId,reviewerId,reviewMethod,at,personId,expected,proof,at-PENDING_TTL,personId,proof,String(rosterNo)).run();
   return changes(r)===1;
  },
  async revoke({personId,version:expected,reviewerId}){
   if(!validId(personId)||!validId(reviewerId)||typeof expected!=='string')return false;
   const r=await DB.prepare(SQL_REVOKE).bind(version(),reviewerId,now(),personId,expected).run();
   return changes(r)===1;
  }
 };
}

const SQL_SUBMIT=`INSERT INTO cgma_roster_links(person_id,auth_user_id,proof,state,version,window_start,attempts,updated_at) VALUES(?,?,?,'pending',?,?,1,?)
 ON CONFLICT(person_id) DO UPDATE SET auth_user_id=excluded.auth_user_id,proof=excluded.proof,state='pending',version=excluded.version,roster_no=NULL,store_id=NULL,reviewer_id=NULL,review_method=NULL,
 attempts=CASE WHEN cgma_roster_links.window_start<=? THEN 1 ELSE cgma_roster_links.attempts+1 END,
 window_start=CASE WHEN cgma_roster_links.window_start<=? THEN excluded.window_start ELSE cgma_roster_links.window_start END,updated_at=excluded.updated_at
 WHERE cgma_roster_links.tenant='cheonggye' AND cgma_roster_links.state<>'approved' AND (cgma_roster_links.window_start<=? OR cgma_roster_links.attempts<5)`;
const SQL_APPROVE=`UPDATE cgma_roster_links SET state='approved',version=?,roster_no=?,store_id=?,reviewer_id=?,review_method=?,updated_at=?
 WHERE person_id=? AND tenant='cheonggye' AND state='pending' AND version=? AND proof=? AND updated_at>=?
 AND NOT EXISTS(SELECT 1 FROM cgma_roster_links other WHERE other.state='approved' AND other.person_id<>? AND (other.proof=? OR other.roster_no=?))`;
const SQL_REVOKE=`UPDATE cgma_roster_links SET state='revoked',version=?,reviewer_id=?,updated_at=? WHERE person_id=? AND tenant='cheonggye' AND state='approved' AND version=?`;
