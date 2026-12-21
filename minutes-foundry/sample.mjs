import {createMinutes,editMinutes,submitReview,acknowledgeReading,reviewMinutes,approveMinutes,approvedShareEnvelope} from './workflow.mjs';
const AT = '2026-12-21T00:00:00.000Z';
const scenarios = Object.freeze({
  personal: {sourceKind:'manual', label:'개인 가상모임'},
  merchant: {sourceKind:'offline', label:'상인회 가상모임'},
  church: {sourceKind:'meet', label:'교회 가상모임'},
});
const actor=(workspaceId,personId,capabilities,extra={})=>({workspaceId,personId,capabilities,active:true,principalType:'person',...extra});
const blocked=(fn,code)=>{try{fn();return false}catch(e){return e.code===code}};
// Intentionally builds fixtures here rather than accepting arbitrary personal data.
// Only named synthetic scenarios are accepted; no raw audio or participant information enters the sample.
export function runMinutesSample(input={}) {
  if(input.synthetic!==true || !Object.hasOwn(scenarios,input.scenario)) return {ok:false,error:'synthetic_scenario_required',serviceCreated:false};
  const {sourceKind,label}=scenarios[input.scenario], ws='sandbox_'+input.scenario;
  const editor=actor(ws,'synthetic_editor',['minutes:create','minutes:edit','minutes:read'],sourceKind==='meet'?{verifiedRoomId:'synthetic_room'}:{});
  const reviewer=actor(ws,'synthetic_reviewer',['minutes:review','minutes:read']);
  const approver=actor(ws,'synthetic_approver',['minutes:approve','minutes:read','minutes:share']);
  const doc={title:label,summary:'가상 안건을 논의했습니다.',decisions:[{text:'추가 검토',status:'deferred'}],tasks:[{text:'가상 후속 확인',assigneeId:null,dueDate:null}]};
  let s=createMinutes({id:'synthetic_minutes',workspaceId:ws,sourceKind,verifiedRoomId:sourceKind==='meet'?'synthetic_room':null,participants:[editor.personId,reviewer.personId,approver.personId],reviewers:[reviewer.personId],approverId:approver.personId,document:doc},editor,AT);
  const draftShareBlocked=blocked(()=>approvedShareEnvelope(s,approver,reviewer,s.version,AT),'approved_current_version_required');
  s=submitReview(s,editor,s.version,AT);
  s=acknowledgeReading(s,reviewer,s.version,AT);
  const readIsNotApproval=blocked(()=>approveMinutes(s,approver,s.version,AT),'review_incomplete');
  const crossTenantBlocked=blocked(()=>reviewMinutes(s,{revision:s.revision,outcome:'confirmed'},{...reviewer,workspaceId:'sandbox_other'},s.version,AT),'workspace_access_denied');
  s=reviewMinutes(s,{revision:s.revision,outcome:'changes_requested',comment:'가상 수정 요청'},reviewer,s.version,AT);
  const rejectedApprovalBlocked=blocked(()=>approveMinutes(s,approver,s.version,AT),'approval_denied');
  const oldRevision=s.revision;
  s=editMinutes(s,{...doc,summary:'가상 수정 반영'},editor,s.version,AT);
  s=submitReview(s,editor,s.version,AT);
  const staleReviewBlocked=blocked(()=>reviewMinutes(s,{revision:oldRevision,outcome:'confirmed'},reviewer,s.version,AT),'stale_revision');
  s=reviewMinutes(s,{revision:s.revision,outcome:'confirmed'},reviewer,s.version,AT);
  s=approveMinutes(s,approver,s.version,AT);
  const approved=approvedShareEnvelope(s,approver,reviewer,s.version,AT);
  const frozen=blocked(()=>editMinutes(s,doc,editor,s.version,AT),'record_frozen');
  const inactiveRecipientBlocked=blocked(()=>approvedShareEnvelope(s,approver,{...reviewer,active:false},s.version,AT),'workspace_access_denied');
  const checks={draftShareBlocked,readIsNotApproval,crossTenantBlocked,rejectedApprovalBlocked,staleReviewBlocked,frozen,inactiveRecipientBlocked,shareNotSent:approved.deliveryStatus==='not_sent',snapshotProjection:!Object.hasOwn(approved.snapshot,'participants')&&!Object.hasOwn(approved.snapshot,'checks')};
  return {ok:Object.values(checks).every(Boolean),scenario:input.scenario,checks,revision:s.revision,status:s.state,sourceKind,syntheticOnly:true,serviceCreated:false,realMeetingRecorded:false,externalDelivery:false,persisted:false};
}
