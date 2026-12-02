import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {runGuroPetitionRetention,guroRetentionPolicyReady} from '../guro-petition-retention.js';
const workspaceId='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000099',petitionId='synthetic';
const policy={tenantSlug:'guro',workspaceId,petitionId,privacyApproved:true,retentionApproved:true,retentionDays:30,auditRetentionDays:90};
const now=()=>new Date('2026-12-03T00:00:00.000Z');
function setup(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../resident-petition/sql/001_private_intake.sql',import.meta.url),'utf8'));
 const make=(sql,args=[])=>({bind:(...args)=>make(sql,args),run:async()=>({success:true,meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}})});
 const db={prepare:s=>make(s),batch:async commands=>{sqlite.exec('BEGIN');try{const rows=[];for(const c of commands)rows.push(await c.run());sqlite.exec('COMMIT');return rows}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 const env={DATA_MODE:'production',GURO_PETITION_RETENTION_ENABLED:'true',GURO_PETITION_POLICY:JSON.stringify(policy),GURO_PETITION_DB:db};
 function addRecord(scope,id,expires){sqlite.prepare("INSERT INTO resident_petition_records(workspace_id,petition_id,submission_id,receipt_id,status,payload_cipher,payload_iv,received_at,expires_at) VALUES(?,?,?,?,'received_pending_review','synthetic-cipher','synthetic-iv',?,?)").run(scope,petitionId,id,id,'2026-08-01T00:00:00.000Z',expires)}
 function addAudit(scope,id,at){sqlite.prepare("INSERT INTO resident_petition_audit(event_id,workspace_id,petition_id,receipt_id,actor_id,action,at) VALUES(?,?,?,?,?,'petition:claim_own',?)").run(id,scope,petitionId,id,'person:synthetic',at);sqlite.prepare("INSERT INTO resident_petition_access_audit(event_id,workspace_id,petition_id,actor_id,action,record_count,at) VALUES(?,?,?,?,'petition:read_own',1,?)").run(id,scope,petitionId,'person:synthetic',at)}
 return {sqlite,env,addRecord,addAudit};
}
test('retention is disabled by default and requires explicit scoped policy',async()=>{
 const {sqlite,env}=setup();
 assert.deepEqual(await runGuroPetitionRetention({},now),{ok:true,skipped:true});
 assert.deepEqual(await runGuroPetitionRetention({...env,DATA_MODE:'isolated-staging'},now),{ok:true,skipped:true});
 for(const patch of [{retentionApproved:false},{auditRetentionDays:undefined},{retentionDays:0},{workspaceId:'guro'},{tenantSlug:'other'}]){assert.equal(guroRetentionPolicyReady({...policy,...patch}),false);await assert.rejects(runGuroPetitionRetention({...env,GURO_PETITION_POLICY:JSON.stringify({...policy,...patch})},now),/APPROVED_SCOPE_REQUIRED/)}
 sqlite.close();
});
test('retention atomically removes only expired scoped rows and independently aged audit data',async()=>{
 const {sqlite,env,addRecord,addAudit}=setup(),old='2026-08-01T00:00:00.000Z',fresh='2026-12-02T00:00:00.000Z',future='2026-12-04T00:00:00.000Z';
 addRecord(workspaceId,'expired',now().toISOString());addRecord(workspaceId,'fresh',future);addRecord(other,'other-expired',old);
 addAudit(workspaceId,'old-audit',old);addAudit(workspaceId,'fresh-audit',fresh);addAudit(other,'other-audit',old);
 for(const [scope,id,expiry] of [[workspaceId,'old',fresh],[workspaceId,'fresh',future],[other,'other',old]])sqlite.prepare('INSERT INTO resident_petition_rate(workspace_id,petition_id,bucket_key,bucket_until,hits) VALUES(?,?,?,?,1)').run(scope,petitionId,id,expiry);
 const result=await runGuroPetitionRetention({...env,GURO_PETITION_ENABLED:'false'},now);
 assert.deepEqual(result,{ok:true,skipped:false,expiredRecords:1,expiredCounters:1,expiredReviewAudit:1,expiredAccessAudit:1});
 assert.deepEqual(sqlite.prepare('SELECT receipt_id FROM resident_petition_records ORDER BY receipt_id').all().map(x=>x.receipt_id),['fresh','other-expired']);
 for(const table of ['resident_petition_audit','resident_petition_access_audit'])assert.deepEqual(sqlite.prepare('SELECT event_id FROM '+table+' ORDER BY event_id').all().map(x=>x.event_id),['fresh-audit','other-audit']);
 assert.deepEqual(await runGuroPetitionRetention(env,now),{ok:true,skipped:false,expiredRecords:0,expiredCounters:0,expiredReviewAudit:0,expiredAccessAudit:0});
 sqlite.close();
});
