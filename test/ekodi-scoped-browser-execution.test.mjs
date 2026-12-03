import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {validateSyntheticBrowserPlan,authorizeSyntheticBrowserPlan,createSyntheticRequestGate} from '../scripts/ekodi-scoped-browser-execution.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519'),clock=()=>1000000;
const body='{"synthetic":true}',hash=createHash('sha256').update(body).digest('hex');
const plan=()=>({version:1,mode:'isolated-synthetic',taskId:'synthetic-task-01',nonce:'synthetic-nonce-01',origin:'http://127.0.0.1:54321',startPath:'/form',issuedAt:999000,expiresAt:1020000,actions:[{type:'fill',selector:'#name',value:'Synthetic'},{type:'click',selector:'#submit'},{type:'assertText',selector:'#result',text:'Saved'}],requests:[{method:'GET',path:'/form',maxCalls:1},{method:'POST',path:'/submit',bodySha256:hash,maxCalls:1}]});
function envelope(p){const payload=JSON.stringify(p);return {payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64url')}}
test('reject production/external origins, arbitrary actions, ambiguous selectors and missing verification',()=>{
 assert.equal(validateSyntheticBrowserPlan(plan()).mode,'isolated-synthetic');
 for(const patch of [{origin:'https://ekodi.kr'},{origin:'http://localhost:54321'},{origin:'http://127.0.0.1:99999'},{origin:'http://127.0.0.1:54321/'},{mode:'production'},{actions:[{type:'evaluate',script:'alert(1)'}]},{actions:[{type:'click',selector:'button'}]},{actions:[{type:'click',selector:'#save'}]},{requests:[{method:'POST',path:'/submit',maxCalls:1}]},{startPath:'/../admin'},{credentials:'synthetic'}])assert.throws(()=>validateSyntheticBrowserPlan({...plan(),...patch}));
});
test('exact signed grant expires and can be consumed only once',async()=>{
 const used=new Set(),authority={trustedPublicKey:publicKey,clock,consumeNonce:async({nonce})=>{if(used.has(nonce))return false;used.add(nonce);return true}};
 const g=envelope(plan());
 await assert.rejects(authorizeSyntheticBrowserPlan({...g,payload:g.payload+' '},authority),/SIGNATURE_INVALID/);
 await assert.rejects(authorizeSyntheticBrowserPlan(envelope({...plan(),expiresAt:999999}),authority),/EXPIRED/);
 await assert.rejects(authorizeSyntheticBrowserPlan(g,{...authority,consumeNonce:undefined}),/GRANT_REQUIRED/);
 assert.equal((await authorizeSyntheticBrowserPlan(g,authority)).taskId,'synthetic-task-01');
 await assert.rejects(authorizeSyntheticBrowserPlan(g,authority),/REPLAY_OR_UNAVAILABLE/);
});
test('network gate matches exact scope, body, expiration and mutation budget',()=>{
 const p=plan();let now=clock();const gate=createSyntheticRequestGate(p,()=>now);
 assert.equal(gate('GET',p.origin+'/form',null),true);
 assert.equal(gate('GET',p.origin+'/form',null),false);
 assert.equal(gate('POST',p.origin+'/submit?extra=1',Buffer.from(body)),false);
 assert.equal(gate('POST','https://ekodi.kr/submit',Buffer.from(body)),false);
 assert.equal(gate('POST',p.origin+'/other',Buffer.from(body)),false);
 assert.equal(gate('POST',p.origin+'/submit',Buffer.from('tampered')),false);
 assert.equal(gate('POST',p.origin+'/submit',Buffer.from(body)),true);
 assert.equal(gate('POST',p.origin+'/submit',Buffer.from(body)),false);
 now=p.expiresAt;assert.equal(gate('GET',p.origin+'/form',null),false);
});

test('upload action requires bounded synthetic file identity and digest, never a local path',()=>{
 const action={type:'upload',selector:'#file',fileId:'fixture-file-01',fileSha256:hash,fileName:'synthetic-proof.txt',mimeType:'text/plain',size:20};
 const p=plan();p.actions.unshift(action);assert.doesNotThrow(()=>validateSyntheticBrowserPlan(p));
 for(const patch of [{fileName:'../secret.txt'},{fileName:'document.pdf'},{fileSha256:'bad'},{size:65537},{mimeType:'application/octet-stream'},{path:'/etc/passwd'},{fileId:'../file'}])assert.throws(()=>validateSyntheticBrowserPlan({...p,actions:[{...action,...patch},...p.actions.slice(1)]}),/BROWSER_FILE_SCOPE_INVALID/);
});

test('download requires the same signed bounded metadata and only one download per task',()=>{
 const action={type:'download',selector:'#download',fileId:'fixture-download-01',fileSha256:hash,fileName:'synthetic-proof.txt',mimeType:'text/plain',size:20};
 const p=plan();p.actions.unshift(action);assert.doesNotThrow(()=>validateSyntheticBrowserPlan(p));
 for(const patch of [{fileName:'../secret.txt'},{fileSha256:'bad'},{size:65537},{path:'/tmp/result'}])assert.throws(()=>validateSyntheticBrowserPlan({...p,actions:[{...action,...patch},...p.actions.slice(1)]}),/BROWSER_FILE_SCOPE_INVALID/);
 assert.throws(()=>validateSyntheticBrowserPlan({...p,actions:[action,...p.actions]}),/BROWSER_DOWNLOAD_BUDGET_INVALID/);
});
