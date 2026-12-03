// Genuine Chromium UI proof, isolated loopback only; no production or account data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {executeSyntheticBrowserPlan} from './ekodi-scoped-browser-execution.mjs';
const html='<!doctype html><html><meta charset="utf-8"><link rel="icon" href="/favicon.ico"><body><label>Label<input id="name"></label><select id="kind"><option value="a">A</option><option value="b">B</option></select><label><input id="agree" type="checkbox">Agree</label><button id="submit">Submit</button><p id="result">Pending</p><script>document.querySelector("#submit").onclick=async()=>{const r=await fetch("/submit",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:document.querySelector("#name").value,kind:document.querySelector("#kind").value,agree:document.querySelector("#agree").checked})});if(r.ok)document.querySelector("#result").textContent="Verified saved"}</script></body></html>';
let writes=0,stored=null;
const server=createServer(async(req,res)=>{
 if(req.method==='GET'&&req.url==='/form'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(html)}
 if(req.method==='GET'&&req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
 if(req.method==='POST'&&req.url==='/submit'){
  const chunks=[];for await(const c of req)chunks.push(c);
  stored=JSON.parse(Buffer.concat(chunks));writes++;res.writeHead(201,{'content-type':'application/json'});return res.end('{"ok":true}')
 }
 res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try{
 const {publicKey,privateKey}=generateKeyPairSync('ed25519'),used=new Set(),now=Date.now();
 const authority={trustedPublicKey:publicKey,consumeNonce:async({nonce})=>{if(used.has(nonce))return false;used.add(nonce);return true}};
 const fixture={name:'Synthetic member',kind:'b',agree:true};
 const hash=createHash('sha256').update(JSON.stringify(fixture)).digest('hex');
 const p={version:1,mode:'isolated-synthetic',taskId:'synthetic-browser-proof',nonce:'synthetic-run-unique',origin:'http://127.0.0.1:'+server.address().port,startPath:'/form',issuedAt:now,expiresAt:now+120000,actions:[{type:'fill',selector:'#name',value:fixture.name},{type:'select',selector:'#kind',value:'b'},{type:'check',selector:'#agree'},{type:'click',selector:'#submit'},{type:'assertText',selector:'#result',text:'Verified saved'}],requests:[{method:'GET',path:'/form',maxCalls:1},{method:'GET',path:'/favicon.ico',maxCalls:2},{method:'POST',path:'/submit',bodySha256:hash,maxCalls:1}]};
 const payload=JSON.stringify(p),envelope={payload,signature:sign(null,Buffer.from(payload),privateKey).toString('base64url')};
 const receipt=await executeSyntheticBrowserPlan(envelope,authority);
 assert.equal(receipt.ok,true,JSON.stringify(receipt));
 assert.equal(receipt.productionVerified,false);
 assert.equal(receipt.successfulMutationResponses,1);
 assert.equal(writes,1);assert.deepEqual(stored,fixture);
 assert.ok(!JSON.stringify(receipt).includes(fixture.name));
 await assert.rejects(executeSyntheticBrowserPlan(envelope,authority),/REPLAY_OR_UNAVAILABLE/);
 assert.equal(writes,1);
 console.log('EKODI_SCOPED_BROWSER_SYNTHETIC_OK: fill, select, check, submit, verified save, replay denied');
}finally{await new Promise(resolve=>server.close(resolve))}
