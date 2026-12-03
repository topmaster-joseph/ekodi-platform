import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openSyntheticBrowserLedger} from '../scripts/ekodi-synthetic-browser-ledger.mjs';
const evidenceHash='b'.repeat(64);
const scope={nonce:'synthetic-once-01',taskId:'synthetic-task-01',planHash:'a'.repeat(64),expiresAt:2000};
const receipt={taskId:scope.taskId,mode:'isolated-synthetic',productionVerified:false,ok:true,completedActions:3,successfulMutationResponses:1,verifiedDownloads:0,blockedRequests:0};
test('consumed grant survives process restart and expired runs are reconciled, never replayed',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'ekodi-synthetic-ledger-')),file=join(dir,'ledger.sqlite');let db,now=1000;
 try{
  db=new DatabaseSync(file);let ledger=openSyntheticBrowserLedger(db,{clock:()=>now});
  assert.equal(await ledger.consumeNonce(scope),true);
  db.close();db=null;
  db=new DatabaseSync(file);ledger=openSyntheticBrowserLedger(db,{clock:()=>now});
  assert.equal(await ledger.consumeNonce(scope),false);
  assert.equal(ledger.get(scope.nonce).state,'running');
  now=2001;assert.equal(ledger.recoverExpired(),1);
  assert.equal(ledger.get(scope.nonce).state,'needs_reconciliation');
  assert.equal(await ledger.consumeNonce({...scope,expiresAt:3000}),false);
  assert.equal(ledger.reconcileVerified(scope,{evidenceHash}),false);
  assert.equal(ledger.reconcileVerified({...scope,planHash:'c'.repeat(64)},{evidenceHash,independentlyVerified:true}),false);
  assert.equal(ledger.reconcileVerified(scope,{evidenceHash,independentlyVerified:true}),true);
  assert.equal(ledger.get(scope.nonce).state,'verified');
 }finally{db?.close();rmSync(dir,{recursive:true,force:true})}
});
test('a successful browser response alone does not prove independent persistence',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const ledger=openSyntheticBrowserLedger(db,{clock:()=>1000});
  assert.equal(await ledger.consumeNonce(scope),true);
  assert.equal(ledger.recordResult(scope,{...receipt,productionVerified:true},{evidenceHash,independentlyVerified:true}),false);
  assert.equal(ledger.recordResult(scope,receipt,{evidenceHash}),true);
  assert.equal(ledger.get(scope.nonce).state,'needs_reconciliation');
  assert.equal(ledger.recordResult(scope,receipt,{evidenceHash,independentlyVerified:true}),false);
  const next={...scope,nonce:'synthetic-once-02'};
  assert.equal(await ledger.consumeNonce(next),true);
  assert.equal(ledger.recordResult(next,receipt,{evidenceHash,independentlyVerified:true}),true);
  assert.equal(ledger.get(next.nonce).state,'verified');
 }finally{db.close()}
});
