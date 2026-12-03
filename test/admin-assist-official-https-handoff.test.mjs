import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync(new URL('../admin-assist-dock.js',import.meta.url),'utf8');
const start=source.indexOf('  async function handleOfficialHttpsCommand(value){');
const end=source.indexOf('  async function submitAi(text){',start);
assert.ok(start>=0&&end>start);
const id='orch_abcdefghijklmnop';
const accepted={ok:true,accepted:true,code:'EKODI_ORCHESTRATOR_TASK_SUBMITTED',taskId:id,branchRef:'ai/ekodi-admin/'+id,state:'blocked',stateVersion:3,humanGate:{required:true},executionAuthorized:false,deploymentAuthorized:false,productionVerified:false};
const command='/배포 space PR #10772 검증된 코드의 보호 배포를 진행하라.';
function fixture({authenticated=true,origin='https://ekodi.kr',status=202,data=accepted,lookup={ok:true,task:{taskId:id,state:'blocked'}},switchOnFetch=false}={}){
 const calls=[],messages=[],notices=[];let sessionToken=authenticated?'synthetic-session':'';
 const sandbox={API:'https://ekodi.kr',location:{origin},state:{},token:()=>sessionToken,headers:()=>({authorization:'Bearer synthetic-session','content-type':'application/json'}),crypto:webcrypto,TextEncoder,Uint8Array,EXTERNAL_SECRET_RE:/(?:password|token)\s*[:=]/i,setTab(){},showStatus(...args){notices.push(args)},ensureSession:()=>({id:'test-session'}),addSessionMessage(...args){messages.push(args)},renderAi(){},refreshSummary:async()=>{},fetch:async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});if(switchOnFetch)sessionToken='different-synthetic-session';return{status,json:async()=>data}},api:async path=>{calls.push({path});return lookup}};
 vm.createContext(sandbox);vm.runInContext(source.slice(start,end)+'\nthis.handle=handleOfficialHttpsCommand;',sandbox);
 return {handle:sandbox.handle,calls,messages,notices};
}
test('explicit direct HTTPS command uses existing session and exact canonical endpoint with stable idempotency',async()=>{
 const f=fixture();
 assert.equal(await f.handle(command),true);
 assert.equal(await f.handle(command),true);
 assert.equal(f.calls.length,2);
 for(const call of f.calls){
  assert.equal(call.url,'https://ekodi.kr/api/control/ai/v8/orchestrator/submit');
  assert.equal(call.options.method,'POST');
  assert.equal(call.options.redirect,'error');
  assert.equal(call.options.headers.authorization,'Bearer synthetic-session');
  assert.equal(call.body.deploymentRequested,true);
  assert.equal(call.body.risk,'high');
  assert.equal(call.body.service,'space');
  assert.match(call.body.idempotencyKey,/^https_release_[a-f0-9]{64}$/);
 }
 assert.equal(f.calls[0].body.idempotencyKey,f.calls[1].body.idempotencyKey);
 assert.ok(f.messages.some(m=>m[0]==='assistant'&&m[1].includes(id)&&m[1].includes('실행·배포 완료는 아닙니다')));
 assert.ok(!JSON.stringify(f.messages).includes('synthetic-session'));
 assert.ok(!JSON.stringify(f.messages).includes('PR #10772'));
});
test('invalid, unauthenticated and off-origin official commands never execute or fall through',async()=>{
 for(const [options,cmd] of [[{authenticated:false},command],[{origin:'https://example.invalid'},command],[{},'/배포 space 짧음'],[{},'/배포 space password: secret 값 전송 요청']]){
  const f=fixture(options);assert.equal(await f.handle(cmd),true);assert.equal(f.calls.length,0);assert.equal(f.notices.length,1);
 }
 const f=fixture();assert.equal(await f.handle('일반 대화'),false);assert.equal(f.calls.length,0);
});
test('reject invalid receipts and query central task without claiming deployment',async()=>{
 for(const options of [{status:403},{data:{...accepted,accepted:false}},{data:{...accepted,branchRef:'ai/other/'+id}},{data:{...accepted,productionVerified:true}},{data:{...accepted,state:'failed'}},{data:{...accepted,humanGate:null}},{switchOnFetch:true}]){
  const f=fixture(options);assert.equal(await f.handle(command),true);assert.ok(f.messages.some(m=>m[2]?.status==='failed'));assert.ok(!f.messages.some(m=>m[1].includes('공식 작업번호를 받았습니다')));
 }
 const f=fixture();assert.equal(await f.handle('/작업 '+id),true);assert.equal(f.calls[0].path,'/api/control/ai/v8/orchestrator/tasks/'+id);assert.ok(f.messages.some(m=>m[1].includes('상태: blocked')));
});
test('official commands are consumed before general AI routing',()=>{
 const body=source.slice(end);assert.ok(body.indexOf('if(await handleOfficialHttpsCommand(value))return;')<body.indexOf('const history=beginConversationTurn(value)'));
});
