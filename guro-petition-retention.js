// Scheduled private retention only. No HTTP endpoint; no resident data in output/logs.
// Intake may be paused while retention continues. Never default to a guessed retention term.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanId=s=>typeof s==='string'&&s.length>0&&s.length<=128&&/^[A-Za-z0-9._:-]+$/.test(s);
const days=n=>Number.isInteger(n)&&n>=1&&n<=3650;
export function guroRetentionPolicyReady(policy){return policy?.tenantSlug==='guro'&&policy?.privacyApproved===true&&policy?.retentionApproved===true&&uuid.test(policy.workspaceId||'')&&cleanId(policy.petitionId)&&days(policy.retentionDays)&&days(policy.auditRetentionDays)}
export async function runGuroPetitionRetention(env={},now=()=>new Date()){
 if(env.DATA_MODE!=='production'||env.GURO_PETITION_RETENTION_ENABLED!=='true')return {ok:true,skipped:true};
 const policy=JSON.parse(env.GURO_PETITION_POLICY||'null'),db=env.GURO_PETITION_DB;
 if(!guroRetentionPolicyReady(policy)||!db?.prepare||!db?.batch)throw Error('GURO_RETENTION_APPROVED_SCOPE_REQUIRED');
 const at=now(),stamp=at.toISOString(),auditCutoff=new Date(+at-policy.auditRetentionDays*86400000).toISOString();
 const scoped=(sql,cutoff)=>db.prepare(sql).bind(policy.workspaceId,policy.petitionId,cutoff);
 // Remove only expired rows for this exact immutable workspace and petition.
 // An independent audit period applies to pseudonymous access and review events.
 const results=await db.batch([
  scoped('DELETE FROM resident_petition_records WHERE workspace_id=? AND petition_id=? AND expires_at<=?',stamp),
  scoped('DELETE FROM resident_petition_rate WHERE workspace_id=? AND petition_id=? AND bucket_until<=?',stamp),
  scoped('DELETE FROM resident_petition_audit WHERE workspace_id=? AND petition_id=? AND at<=?',auditCutoff),
  scoped('DELETE FROM resident_petition_access_audit WHERE workspace_id=? AND petition_id=? AND at<=?',auditCutoff),
 ]);
 if(!Array.isArray(results)||results.length!==4||results.some(x=>x?.success!==true||!Number.isSafeInteger(x.meta?.changes)||x.meta.changes<0))throw Error('GURO_RETENTION_BATCH_UNCONFIRMED');
 return {ok:true,skipped:false,expiredRecords:results[0].meta.changes,expiredCounters:results[1].meta.changes,expiredReviewAudit:results[2].meta.changes,expiredAccessAudit:results[3].meta.changes};
}
