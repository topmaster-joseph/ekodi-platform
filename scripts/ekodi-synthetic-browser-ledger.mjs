// Durable synthetic browser execution ledger. No production DB binding or authority.
// A consumed nonce is never reused; an interrupted write is reconciled, not replayed.
import {DatabaseSync} from 'node:sqlite';
const ID=/^[A-Za-z0-9_-]{8,100}$/;
const HASH=/^[a-f0-9]{64}$/;
const validId=x=>typeof x==='string'&&ID.test(x);
const validHash=x=>typeof x==='string'&&HASH.test(x);
const isTime=x=>Number.isSafeInteger(x)&&x>=0;
export function openSyntheticBrowserLedger(db,{clock=()=>Date.now()}={}){
 if(!(db instanceof DatabaseSync))throw Error('BROWSER_SYNTHETIC_LEDGER_REQUIRED');
 db.exec("CREATE TABLE IF NOT EXISTS synthetic_browser_runs(nonce TEXT PRIMARY KEY, task_id TEXT NOT NULL, plan_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('running','verified','needs_reconciliation')), started_at INTEGER NOT NULL, finished_at INTEGER, evidence_hash TEXT, completed_actions INTEGER, mutation_responses INTEGER, verified_downloads INTEGER)");
 const insert=db.prepare("INSERT INTO synthetic_browser_runs(nonce,task_id,plan_hash,expires_at,state,started_at) VALUES(?,?,?,?,'running',?) ON CONFLICT(nonce) DO NOTHING");
 const find=db.prepare('SELECT nonce,task_id,plan_hash,expires_at,state,started_at,finished_at,evidence_hash,completed_actions,mutation_responses,verified_downloads FROM synthetic_browser_runs WHERE nonce=?');
 const finish=db.prepare("UPDATE synthetic_browser_runs SET state=?,finished_at=?,evidence_hash=?,completed_actions=?,mutation_responses=?,verified_downloads=? WHERE nonce=? AND task_id=? AND plan_hash=? AND state='running'");
 const reconcile=db.prepare("UPDATE synthetic_browser_runs SET state='needs_reconciliation',finished_at=? WHERE state='running' AND expires_at<=?");
 const confirm=db.prepare("UPDATE synthetic_browser_runs SET state='verified',finished_at=?,evidence_hash=? WHERE nonce=? AND task_id=? AND plan_hash=? AND state='needs_reconciliation'");
 const validScope=s=>validId(s?.nonce)&&validId(s?.taskId)&&validHash(s?.planHash);
 return Object.freeze({
  async consumeNonce(scope){
   const now=clock();
   if(!validScope(scope)||!isTime(now)||!isTime(scope.expiresAt)||scope.expiresAt<=now)return false;
   return Number(insert.run(scope.nonce,scope.taskId,scope.planHash,scope.expiresAt,now).changes)===1;
  },
  recordResult(scope,receipt,{evidenceHash,independentlyVerified=false}={}){
   const now=clock();
   if(!validScope(scope)||!isTime(now)||!receipt||receipt.taskId!==scope.taskId||receipt.mode!=='isolated-synthetic'||receipt.productionVerified!==false||!validHash(evidenceHash))return false;
   for(const field of ['completedActions','successfulMutationResponses','verifiedDownloads','blockedRequests'])if(!Number.isSafeInteger(receipt[field])||receipt[field]<0||receipt[field]>200)return false;
   const verified=receipt.ok===true&&receipt.blockedRequests===0&&independentlyVerified===true;
   return Number(finish.run(verified?'verified':'needs_reconciliation',now,evidenceHash,receipt.completedActions,receipt.successfulMutationResponses,receipt.verifiedDownloads,scope.nonce,scope.taskId,scope.planHash).changes)===1;
  },
  recoverExpired(){
   const now=clock();if(!isTime(now))throw Error('BROWSER_LEDGER_CLOCK_INVALID');
   return Number(reconcile.run(now,now).changes);
  },
  reconcileVerified(scope,{evidenceHash,independentlyVerified=false}={}){
   const now=clock();
   if(!validScope(scope)||!isTime(now)||independentlyVerified!==true||!validHash(evidenceHash))return false;
   return Number(confirm.run(now,evidenceHash,scope.nonce,scope.taskId,scope.planHash).changes)===1;
  },
  get(nonce){if(!validId(nonce))return null;const row=find.get(nonce);return row?Object.freeze({...row}):null}
 });
}
