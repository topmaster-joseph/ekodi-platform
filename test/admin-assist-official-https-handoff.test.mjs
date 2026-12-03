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
const ready={ok:true,code:'EKODI_ORCHESTRATOR_SESSION_READY',sessionAuthenticated:true,canonicalAdminVerified:true,taskSubmissionAllowed:true,taskStatusAllowed:true,authority:'ekodi-orchestrator',transport:'first-party-https',executionAuthorized:false,deploymentAuthorized:false,productionVerified:false};
const command='/배포 space PR #10772 검증된 코드의 보호 배포를 진행하라.';
function fixture({authenticated=true,origin='https://ekodi.kr',status=202,data=accepted,lookup={ok:true,task:{taskId:id,state:'blocked'}},switchOnFetch=false,readiness=ready,readinessStatus=200,switchOnProof=false}={}){
 const calls=[],messages=[],notices=[];let sessionToken=authenticated?'synthetic-session':'';
 const sandbox={API:'https://ekodi.kr',location:{origin},state:{},token:()=>sessionToken,headers:()=>({authorization:'Bearer synthetic-session','content-type':'application/json'}),crypto:webcrypto,TextEncoder,Uint8Array,EXTERNAL_SECRET_RE:/(?:password|token)\s*[:=]/i,setTab(){},showStatus(...args){notices.push(args)},ensureSession:()=>({id:'test-session'}),addSessionMessage(...args){messages.push(args)},renderAi(){},refreshSummary:async()=>{},fetch:async(url,options)=>{calls.push({url,options,body:options.body?JSON.parse(options.body):null});if(url.endsWith('/orchestrator/session')){if(switchOnProof)sessionToken='other-session';return{status:readinessStatus,json:async()=>readiness}}if(switchOnFetch)sessionToken='different-synthetic-session';return{status,json:async()=>data}},api:async path=>{calls.push({path});return lookup}};
 vm.createContext(sandbox);vm.runInContext(source.slice(start,end)+'\nthis.handle=handleOfficialHttpsCommand;',sandbox);
 return {handle:sandbox.handle,calls,messages,notices};
}
test('explicit direct HTTPS command uses existing session and exact canonical endpoint with stable idempotency',async()=>{
 const f=fixture();
 assert.equal(await f.handle(command),true);
 assert.equal(await f.handle(command),true);
 assert.equal(f.calls.length,4);
 const posts=f.calls.filter(c=>c.options.method==='POST');assert.equal(posts.length,2);
 for(const call of posts){
  assert.equal(call.url,'https://ekodi.kr/api/control/ai/v8/orchestrator/submit');
  assert.equal(call.options.method,'POST');
  assert.equal(call.options.redirect,'error');
  assert.equal(call.options.headers.authorization,'Bearer synthetic-session');
  assert.equal(call.body.deploymentRequested,true);
  assert.equal(call.body.risk,'high');
  assert.equal(call.body.service,'space');
  assert.match(call.body.idempotencyKey,/^https_release_[a-f0-9]{64}$/);
 }
 assert.equal(posts[0].body.idempotencyKey,posts[1].body.idempotencyKey);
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
 const f=fixture();assert.equal(await f.handle('/작업 '+id),true);assert.equal(f.calls[1].path,'/api/control/ai/v8/orchestrator/tasks/'+id);assert.ok(f.messages.some(m=>m[1].includes('상태: blocked')));
});
test('official commands are consumed before general AI routing',()=>{
 const body=source.slice(end);assert.ok(body.indexOf('if(await handleOfficialHttpsCommand(value))return;')<body.indexOf('const history=beginConversationTurn(value)'));
});

test('connection proof never submits work, denies absent authority or stale session',async()=>{
 const f=fixture();assert.equal(await f.handle('/실행연결'),true);assert.equal(f.calls.length,1);assert.equal(f.calls[0].options.method,'GET');assert.equal(f.calls[0].body,null);assert.ok(f.messages.some(m=>m[1].includes('공식 작업 접수·조회 권한이 검증')));
 for(const opts of [{readinessStatus:401},{readiness:{...ready,canonicalAdminVerified:false}},{readiness:{...ready,taskSubmissionAllowed:false}},{readiness:{...ready,deploymentAuthorized:true}},{switchOnProof:true}]){
  const denied=fixture(opts);assert.equal(await denied.handle(command),true);assert.equal(denied.calls.length,1);assert.ok(denied.messages.some(m=>m[2]?.status==='failed'));
 }
});
test('server readiness uses authenticated session, canonical registry, both capabilities, no new authority',()=>{
 const server=readFileSync(new URL('../ai-command-control.js',import.meta.url),'utf8');
 const start=server.indexOf('// Read-only proof that the existing logged-in administrator');
 const end=server.indexOf('// Official first-party task submission',start);assert.ok(start>=0&&end>start);
 const route=server.slice(start,end);assert.ok(route.includes("request.method !== 'GET'"));assert.ok(route.includes("url.origin !== 'https://ekodi.kr'"));assert.ok(route.includes("requirePlatformSuperAdmin('ai:read')"));assert.ok(route.includes("requirePlatformSuperAdmin('ai:operate')"));assert.ok(route.includes("resolveOrchestratorPlatformAdminIdentity(env, auth.session)"));assert.ok(route.includes("deploymentAuthorized:false"));assert.ok(!route.includes("submitOrchestratorTask("));assert.ok(!route.includes("approveOrchestratorTask("));assert.ok(server.indexOf('const auth = await sessionCheck(request, env);')<start);
});

test('first-party connect control invokes only the existing authenticated connection check',()=>{
 assert.match(source,/id="ekodiAssistConnectExecution"/);
 const start=source.indexOf("const connectButton=root.querySelector('#ekodiAssistConnectExecution')");
 const end=source.indexOf("input.addEventListener('keydown'",start);
 assert.ok(start>=0&&end>start);
 const handlers=source.slice(start,end);
 assert.ok(handlers.includes("await submitAi('/실행연결')"));
 assert.ok(handlers.includes("connectButton.disabled=true"));
 assert.ok(handlers.includes("finally{connectButton.disabled=false}"));
 const formHandler=handlers.slice(handlers.indexOf("form.addEventListener('submit'"));
 assert.ok(formHandler.includes("if(target==='ekodi'||/^\\/(?:배포|작업|실행연결)(?:\\s|$)/u.test(text))".replaceAll('\\\\','\\')));
 assert.ok(formHandler.indexOf("submitAi(text);return")<formHandler.indexOf("handoffCommand(target,text)"));
});
