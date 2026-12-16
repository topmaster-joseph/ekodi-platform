// EKODI Super Administrator Fast Release Lane (Constitution 8D, v1.27.11, owner-approved 2026-12-04).
//
// Owner instruction (2026-12-04 08:20/08:23 KST): "최고관리자가 진행할 때는 원칙의 예외로 바로 반영되게,
// 사이트AI나 사이트 관리자가 진행할 때는 절차대로" — approved design: only the human-approval wait is
// removed for a DB-verified platform super administrator. Automatic CI, staging, backup, live verification,
// automatic rollback and audit stay. Money, permission/auth, destructive data, secrets and constitutional
// changes still require one explicit super administrator confirmation (the existing human gate).
//
// Authority is never taken from the request body. Only `authority` resolved server-side from the
// `admins` table (role=super_admin) may open the lane. Site AI, site administrators, workspace roles,
// members and any agent identity fall back to the standard procedure.

export const OWNER_FAST_LANE_POLICY_ID='EKODI-OWNER-FAST-LANE-20261204';
export const OWNER_FAST_LANE_MODE='owner_fast_lane';

// Categories that keep one confirmation even for the super administrator.
export const OWNER_FAST_LANE_CONFIRM_CATEGORIES=Object.freeze({
  money:/(결제|금전|환불|정산|송금|이체|입금|출금|청구|요금|구독료|적립금|포인트\s*(지급|차감|변경)|후원금|\b(payment|payments|refund|payout|settlement|billing|invoice|checkout|toss|tosspayments)\b)/i,
  permission:/(권한|역할\s*변경|관리자\s*(추가|지정|해제)|로그인|인증|\b(oauth|rbac|permission|permissions|grant|grants|auth|authn|authz|authorization|login|signin|mfa|2fa)\b)/i,
  destructive:/(삭제|제거|초기화|폐기|\b(drop\s+table|truncate|delete\s+from|destructive|purge|wipe)\b)/i,
  secrets:/(비밀키|비밀값|시크릿|api\s*키|자격증명|\b(secret|secrets|credential|credentials|api[-_ ]?key|private\s*key|(access|refresh|bearer|oauth)[-_ ]?token)\b)/i,
  constitution:/(헌법|강제실행규칙|\b(constitution|amendment)\b)/i,
});
const CONFIRM_CHANGE_CLASSES=new Set(['constitutional_change','permission_expansion','destructive_data','secrets','money','payment','finance','auth','security_boundary']);
const STANDARD_AGENT_PATTERN=/^(site-ai|siteai|site_ai)/i;

function text(value,max=2000){return String(value??'').trim().slice(0,max)}
function safeStringify(value){try{return JSON.stringify(value??{})}catch{return ''}}

export function classifyOwnerFastLane({authority=null,intent='',target={},risk='normal',agent=''}={}){
  const role=text(authority?.role,80).toLowerCase();
  if(role!=='super_admin'){
    return Object.freeze({policyId:OWNER_FAST_LANE_POLICY_ID,lane:'standard',eligible:false,confirmRequired:false,reason:'not_platform_super_admin',categories:Object.freeze([])});
  }
  if(STANDARD_AGENT_PATTERN.test(text(agent,40))){
    return Object.freeze({policyId:OWNER_FAST_LANE_POLICY_ID,lane:'standard',eligible:false,confirmRequired:false,reason:'site_ai_actor_uses_standard_procedure',categories:Object.freeze([])});
  }
  const haystack=`${text(intent,4000)}\n${text(safeStringify(target),4000)}`;
  const categories=Object.entries(OWNER_FAST_LANE_CONFIRM_CATEGORIES).filter(([,pattern])=>pattern.test(haystack)).map(([name])=>name);
  const declared=[target?.changeClass,...(Array.isArray(target?.categories)?target.categories:[])].map(value=>text(value,60).toLowerCase()).filter(Boolean);
  for(const value of declared){if(CONFIRM_CHANGE_CLASSES.has(value)&&!categories.includes(value))categories.push(value)}
  if(categories.length){
    return Object.freeze({policyId:OWNER_FAST_LANE_POLICY_ID,lane:'owner_confirm_once',eligible:false,confirmRequired:true,reason:'sensitive_category_requires_one_confirmation',categories:Object.freeze(categories)});
  }
  return Object.freeze({policyId:OWNER_FAST_LANE_POLICY_ID,lane:OWNER_FAST_LANE_MODE,eligible:true,confirmRequired:false,reason:'verified_super_admin_non_sensitive_change',categories:Object.freeze([]),risk:text(risk,20)||'normal'});
}

// Builds the exact human-approval record the command plane already validates
// (validHumanApproval in ekodi-command-plane.js). The approver is the verified
// super administrator who submitted the task; the record is marked as a fast-lane
// self-approval so audits can tell it apart from an explicit approve_task call.
export function ownerFastLaneApproval({taskId,authority,decision,approvedAt=new Date().toISOString(),stateVersion=1}={}){
  if(!decision?.eligible||text(authority?.role,80).toLowerCase()!=='super_admin')return null;
  const id=text(taskId,160),by=text(authority?.personId,160);
  if(!id||!by)return null;
  return Object.freeze({
    kind:'owner-fast-lane-approval',approved:true,taskId:id,scope:'task',approvedByRole:'super_admin',approvedBy:by,approvedAt,
    expectedStateVersion:stateVersion,approvalId:`approval_${id}_v${stateVersion}`,
    mode:OWNER_FAST_LANE_MODE,policyId:OWNER_FAST_LANE_POLICY_ID,
    retainedSafeguards:Object.freeze(['required_ci','guarded_staging_and_production_lane','pre_release_backup','production_verification','automatic_rollback','audit_event']),
  });
}
