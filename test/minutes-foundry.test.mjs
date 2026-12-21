import test from 'node:test';
import assert from 'node:assert/strict';
import {createMinutes,editMinutes,submitReview,acknowledgeReading,reviewMinutes,approveMinutes,approvedShareEnvelope} from '../minutes-foundry/workflow.mjs';
import {runMinutesSample} from '../minutes-foundry/sample.mjs';
import {startLocalRecording} from '../minutes-foundry/recording.mjs';
import {runCapabilitySample} from '../capability-sample-runtime.js';
import foundry from '../config/capability-foundry.json' with {type:'json'};
import registry from '../config/capability-registry.json' with {type:'json'};
const AT='2026-12-21T00:00:00.000Z';
const editor={personId:'editor',workspaceId:'sandbox_a',active:true,principalType:'person',capabilities:['minutes:create','minutes:edit','minutes:read']};
const reviewer={...editor,personId:'reviewer',capabilities:['minutes:review','minutes:read']};
const approver={...editor,personId:'approver',capabilities:['minutes:approve','minutes:share','minutes:read']};
const doc={title:'가상 회의',summary:'가상 내용',decisions:[{text:'검토',status:'proposed'}],tasks:[]};
const config={id:'record1',workspaceId:'sandbox_a',sourceKind:'manual',participants:['editor','reviewer','approver'],reviewers:['reviewer'],approverId:'approver',document:doc};
const fixture=()=>createMinutes(config,editor,AT);
const code=expected=>e=>e.code===expected;
for (const scenario of ['personal','merchant','church']) test(`Minutes ${scenario} synthetic Foundry recipe`,()=>{
  const recipe=foundry.sampleRecipes.find(r=>r.id===`minutes-${scenario}-synthetic`);
  const result=runCapabilitySample({recipe,registry});
  assert.equal(result.state,'sample_verified'); assert.equal(result.serviceCreated,false); assert.equal(result.userServiceReady,false);
  const output=result.modules.find(m=>m.moduleId==='workflow.minutes-review').output;
  assert.equal(output.status,'approved');assert.equal(output.revision,2);assert.ok(Object.values(output.checks).every(Boolean));assert.equal(output.externalDelivery,false);
});
test('samples reject non-synthetic and unrecognized scenarios',()=>{
  assert.equal(runMinutesSample({synthetic:false,scenario:'personal'}).ok,false);
  assert.equal(runMinutesSample({synthetic:true,scenario:'__proto__'}).ok,false);
});
test('unknown identity, cross-tenant, missing capabilities and unverified room fail closed',()=>{
  assert.throws(()=>createMinutes(config,{...editor,principalType:'ai'},AT),code('workspace_access_denied'));
  assert.throws(()=>createMinutes(config,{...editor,workspaceId:'sandbox_b'},AT),code('workspace_access_denied'));
  assert.throws(()=>createMinutes(config,{...editor,capabilities:[]},AT),code('capability_denied'));
  assert.throws(()=>createMinutes({...config,sourceKind:'meet',verifiedRoomId:'room1'},editor,AT),code('room_not_verified'));
  assert.throws(()=>createMinutes({...config,reviewers:['approver']},editor,AT),code('independent_review_required'));
  assert.throws(()=>createMinutes({...config,document:{...doc,decisions:[{status:'agreed',text:'미확인'}]}},editor,AT),code('agreed_decision_requires_evidence'));
});
test('review version cannot be raced; editing invalidates old confirmation and keeps prior draft',()=>{
  const first=fixture(); let s=submitReview(first,editor,first.version,AT);
  s=reviewMinutes(s,{revision:1,outcome:'confirmed'},reviewer,s.version,AT);
  const old=s;
  s=editMinutes(s,{...doc,summary:'재작성'},editor,s.version,AT);
  assert.equal(s.revision,2);assert.deepEqual(s.checks,[]);assert.equal(s.revisions[0].checks[0].outcome,'confirmed');assert.equal(old.draft.summary,'가상 내용');
  assert.throws(()=>submitReview(s,editor,old.version,AT),code('stale_version'));
  s=submitReview(s,editor,s.version,AT);
  assert.throws(()=>approveMinutes(s,approver,s.version,AT),code('review_incomplete'));
  s=acknowledgeReading(s,reviewer,s.version,AT);
  assert.throws(()=>approveMinutes(s,approver,s.version,AT),code('review_incomplete'));
});
test('only designated human approver seals snapshot; private-share projection is scoped and not sent',()=>{
  let s=fixture();s=submitReview(s,editor,s.version,AT);s=reviewMinutes(s,{revision:s.revision,outcome:'confirmed',comment:'비공개 검수'},reviewer,s.version,AT);
  assert.throws(()=>approveMinutes(s,{...reviewer,capabilities:['minutes:approve']},s.version,AT),code('approval_denied'));
  s=approveMinutes(s,approver,s.version,AT);
  assert.throws(()=>editMinutes(s,doc,editor,s.version,AT),code('record_frozen'));
  assert.throws(()=>approvedShareEnvelope(s,approver,{...reviewer,workspaceId:'sandbox_b'},s.version,AT),code('workspace_access_denied'));
  assert.throws(()=>approvedShareEnvelope(s,approver,{...reviewer,personId:'nonparticipant'},s.version,AT),code('recipient_denied'));
  const out=approvedShareEnvelope(s,approver,reviewer,s.version,AT);assert.equal(out.deliveryStatus,'not_sent');assert.equal(out.snapshot.summary,'가상 내용');assert.equal(JSON.stringify(out).includes('비공개 검수'),false);
  assert.equal(out.dedupeKey,approvedShareEnvelope(s,approver,reviewer,s.version,AT).dedupeKey);
});
class Recorder extends EventTarget {
  constructor(){super();this.mimeType='audio/webm';this.state='inactive';}
  start(){this.state='recording';}
  pause(){this.state='paused';}
  resume(){this.state='recording';}
  stop(){this.state='inactive';this.dispatchEvent(Object.assign(new Event('dataavailable'),{data:new Blob(['test audio'],{type:'audio/webm'})}));this.dispatchEvent(new Event('stop'));}
}
function media(){let opened=0,closed=0;return {get opened(){return opened},get closed(){return closed},api:{async getUserMedia({audio,video}){assert.equal(audio,true);assert.equal(video,false);opened++;return {getTracks:()=>[{stop:()=>closed++}]};}}};}
const consent={accepted:true,purpose:'local-meeting-recording'};
test('microphone never opens without explicit consent; pause, resume and stop release tracks',async()=>{
  const m=media();await assert.rejects(()=>startLocalRecording({mediaDevices:m.api,Recorder}),/recording_consent_required/);assert.equal(m.opened,0);
  const recorder=await startLocalRecording({consent,mediaDevices:m.api,Recorder});assert.equal(recorder.state,'recording');recorder.pause();assert.equal(recorder.state,'paused');recorder.resume();assert.equal(recorder.state,'recording');const blob=await recorder.stop();assert.equal(blob.type,'audio/webm');assert.equal(blob.size,10);assert.equal(m.closed,1);assert.equal(recorder.state,'inactive');
});
test('capture fails closed at size bound and releases microphone',async()=>{
  const m=media();const recorder=await startLocalRecording({consent,mediaDevices:m.api,Recorder,maxBytes:1});await assert.rejects(recorder.stop(),/recording_size_limit/);assert.equal(m.closed,1);
});
