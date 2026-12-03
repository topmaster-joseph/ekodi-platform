// Genuine Chromium UI proof, isolated loopback only; no production or account data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {openSyntheticBrowserLedger} from './ekodi-synthetic-browser-ledger.mjs';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {executeSyntheticBrowserPlan} from './ekodi-scoped-browser-execution.mjs';
const html='<!doctype html><html><meta charset="utf-8"><link rel="icon" href="/favicon"><body><label>Label<input id="name"></label><select id="kind"><option value="a">A</option><option value="b">B</option></select><label><input id="agree" type="checkbox">Agree</label><button id="submit">Submit</button><p id="result">Pending</p><script>document.querySelector("#submit").onclick=async()=>{const r=await fetch("/submit",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:document.querySelector("#name").value,kind:document.querySelector("#kind").value,agree:document.querySelector("#agree").checked})});if(r.ok)document.querySelector("#result").textContent="Verified saved"}</script></body></html>';
const uploadHtml='<!doctype html><html><meta charset="utf-8"><link rel="icon" href="/favicon"><body><input type="file" id="file"><button id="send">Upload</button><p id="result">Pending</p><script>document.querySelector("#send").onclick=async()=>{const file=document.querySelector("#file").files[0];if(!file)return;const r=await fetch("/upload",{method:"POST",headers:{"content-type":"text/plain"},body:await file.arrayBuffer()});if(r.ok)document.querySelector("#result").textContent="Verified upload"}</script></body></html>';
const downloadBytes=Buffer.from('Synthetic document download proof','utf8');
const downloadHtml='<!doctype html><html><meta charset="utf-8"><link rel="icon" href="/favicon"><body><a id="download" href="/download-file" download="synthetic-download.txt">Download</a><p id="result">Ready for verification</p></body></html>';
let writes=0,stored=null,uploaded=null,uploadCount=0;
const server=createServer(async(req,res)=>{
 if(req.method==='GET'&&req.url==='/download-form'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(downloadHtml)}
 if(req.method==='GET'&&req.url==='/download-file'){res.writeHead(200,{'content-type':'text/plain','content-disposition':'attachment; filename="synthetic-download.txt"','content-length':downloadBytes.length});return res.end(downloadBytes)}
 if(req.method==='GET'&&req.url==='/upload-form'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(uploadHtml)}
 if(req.method==='POST'&&req.url==='/upload'){const chunks=[];for await(const chunk of req)chunks.push(chunk);uploaded=Buffer.concat(chunks);uploadCount++;res.writeHead(201,{'content-type':'application/json'});return res.end('{"ok":true}')}
 if(req.method==='GET'&&req.url==='/form'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(html)}
 if(req.method==='GET'&&req.url==='/favicon'){res.writeHead(204);return res.end()}
 if(req.method==='POST'&&req.url==='/submit'){
  const chunks=[];for await(const c of req)chunks.push(c);
  stored=JSON.parse(Buffer.concat(chunks));writes++;res.writeHead(201,{'content-type':'application/json'});return res.end('{"ok":true}')
 }
 res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const db=new DatabaseSync(':memory:'),ledger=openSyntheticBrowserLedger(db);
try{
 const {publicKey,privateKey}=generateKeyPairSync('ed25519'),now=Date.now();
 const authority={trustedPublicKey:publicKey,consumeNonce:ledger.consumeNonce};
 const fixture={name:'Synthetic member',kind:'b',agree:true};
 const hash=createHash('sha256').update(JSON.stringify(fixture)).digest('hex');
 const p={version:1,mode:'isolated-synthetic',taskId:'synthetic-browser-proof',nonce:'synthetic-run-unique',origin:'http://127.0.0.1:'+server.address().port,startPath:'/form',issuedAt:now,expiresAt:now+120000,actions:[{type:'fill',selector:'#name',value:fixture.name},{type:'select',selector:'#kind',value:'b'},{type:'check',selector:'#agree'},{type:'click',selector:'#submit'},{type:'assertText',selector:'#result',text:'Verified saved'}],requests:[{method:'GET',path:'/form',maxCalls:1},{method:'GET',path:'/favicon',maxCalls:2},{method:'POST',path:'/submit',bodySha256:hash,maxCalls:1}]};
 const payload=JSON.stringify(p),envelope={payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64url')};
 const receipt=await executeSyntheticBrowserPlan(envelope,authority);
 assert.equal(receipt.ok,true,JSON.stringify(receipt));
 assert.equal(receipt.productionVerified,false);
 assert.equal(receipt.successfulMutationResponses,1);
 assert.equal(writes,1);assert.deepEqual(stored,fixture);
 const scope={nonce:p.nonce,taskId:p.taskId,planHash:createHash('sha256').update(payload).digest('hex')};
 assert.equal(ledger.recordResult(scope,receipt,{evidenceHash:hash,independentlyVerified:true}),true);assert.equal(ledger.get(p.nonce).state,'verified');
 assert.ok(!JSON.stringify(receipt).includes(fixture.name));
 await assert.rejects(executeSyntheticBrowserPlan(envelope,authority),/REPLAY_OR_UNAVAILABLE/);
 assert.equal(writes,1);
 const bytes=Buffer.from('Synthetic document proof only','utf8'),fileSha256=createHash('sha256').update(bytes).digest('hex'),fileId='fixture-file-01';
 const uploadPlan={...p,nonce:'synthetic-upload-unique',startPath:'/upload-form',issuedAt:Date.now(),expiresAt:Date.now()+120000,actions:[{type:'upload',selector:'#file',fileId,fileSha256,fileName:'synthetic-proof.txt',mimeType:'text/plain',size:bytes.length},{type:'click',selector:'#send'},{type:'assertText',selector:'#result',text:'Verified upload'}],requests:[{method:'GET',path:'/upload-form',maxCalls:1},{method:'GET',path:'/favicon',maxCalls:2},{method:'POST',path:'/upload',bodySha256:fileSha256,maxCalls:1}]};
 const grant=(plan)=>{const payload=JSON.stringify(plan);return {payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64url')}};
 const resolver=async id=>{assert.equal(id,fileId);return bytes};
 const bad=await executeSyntheticBrowserPlan(grant({...uploadPlan,nonce:'synthetic-upload-bad'}),{...authority,resolveSyntheticFile:async()=>Buffer.from('wrong bytes')});
 assert.equal(bad.ok,false);assert.equal(uploadCount,0);
 const uploadReceipt=await executeSyntheticBrowserPlan(grant(uploadPlan),{...authority,resolveSyntheticFile:resolver});
 assert.equal(uploadReceipt.ok,true,JSON.stringify(uploadReceipt));assert.equal(uploadReceipt.successfulMutationResponses,1);assert.equal(uploadCount,1);assert.deepEqual(uploaded,bytes);
 const downloadPlan={...p,nonce:'synthetic-download-unique',startPath:'/download-form',issuedAt:Date.now(),expiresAt:Date.now()+120000,actions:[{type:'download',selector:'#download',fileId:'fixture-download-01',fileSha256:createHash('sha256').update(downloadBytes).digest('hex'),fileName:'synthetic-download.txt',mimeType:'text/plain',size:downloadBytes.length},{type:'assertText',selector:'#result',text:'Ready for verification'}],requests:[{method:'GET',path:'/download-form',maxCalls:1},{method:'GET',path:'/favicon',maxCalls:2},{method:'GET',path:'/download-file',maxCalls:1}]};
 let savedDownloads=0;
 const sink=async file=>{assert.equal(file.fileId,'fixture-download-01');assert.deepEqual(file.bytes,downloadBytes);savedDownloads++;return true};
 const wrongDownload=await executeSyntheticBrowserPlan(grant({...downloadPlan,nonce:'synthetic-download-bad',actions:[{...downloadPlan.actions[0],fileSha256:'0'.repeat(64)},downloadPlan.actions[1]]}),{...authority,acceptSyntheticFile:sink});
 assert.equal(wrongDownload.ok,false);assert.equal(savedDownloads,0);
 const downloadReceipt=await executeSyntheticBrowserPlan(grant(downloadPlan),{...authority,acceptSyntheticFile:sink});
 assert.equal(downloadReceipt.ok,true,JSON.stringify(downloadReceipt));assert.equal(downloadReceipt.verifiedDownloads,1);assert.equal(savedDownloads,1);
 console.log('EKODI_SCOPED_BROWSER_SYNTHETIC_OK: fill, select, check, submit, verified save, replay denied, hash-bound upload and download');
}finally{db.close();await new Promise(resolve=>server.close(resolve))}
