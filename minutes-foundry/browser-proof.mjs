// Optional local synthetic proof. Does not use user microphones, external origins or live records.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const code=await readFile(new URL('./recording.mjs',import.meta.url));
const server=createServer((req,res)=>{
  if(req.url==='/recording.mjs'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(code);return;}
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><meta charset="utf-8"><button id="start">가상 녹음 시작</button><script type="module">import {startLocalRecording} from "/recording.mjs";document.getElementById("start").onclick=async()=>{try{window.capture=await startLocalRecording({consent:{accepted:true,purpose:"local-meeting-recording"}})}catch(e){window.captureError=e.message}};</script>');return;}
  res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  const origin=`http://127.0.0.1:${server.address().port}`;
  browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox']});
  const context=await browser.newContext({permissions:['microphone']});
  const page=await context.newPage();
  const external=[];page.on('request',r=>{if(!r.url().startsWith(origin))external.push(r.url())});
  await page.goto(origin);await page.locator('#start').click();
  await page.waitForFunction(()=>window.capture || window.captureError);
  assert.equal(await page.evaluate(()=>window.captureError),undefined);
  await page.waitForTimeout(1200);
  const result=await page.evaluate(async()=>{const state=window.capture.state;window.capture.pause();const paused=window.capture.state;window.capture.resume();const resumed=window.capture.state;const blob=await window.capture.stop();return {state,paused,resumed,stopped:window.capture.state,bytes:blob.size,type:blob.type}});
  assert.equal(result.state,'recording');assert.equal(result.paused,'paused');assert.equal(result.resumed,'recording');assert.equal(result.stopped,'inactive');assert.ok(result.bytes>0);assert.ok(result.type.startsWith('audio/'));assert.deepEqual(external,[]);
  console.log(JSON.stringify({ok:true,syntheticFakeMicrophone:true,actualAudioDeviceUsed:false,externalRequests:external.length,...result}));
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
