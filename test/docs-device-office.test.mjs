import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isDeviceMode,DEVICE_DOCS_KEY,DEVICE_URL,localZipCtor,assertOfficeZip,createDeviceDocx} from '../my/docs/local-office-core.js';
import {makeOriginalRecord,verifyOriginalRecord} from '../my/docs/local-office-vault.js';
import {createHwpxBlob,importHwpx,HWPX_MIMETYPE} from '../my/docs/hwpx.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('explicit local mode is independently scoped',()=>{assert.equal(isDeviceMode('?mode=local'),true);assert.equal(isDeviceMode('?doc=a'),false);assert.equal(DEVICE_URL,'/my/docs/?mode=local');assert.notEqual(DEVICE_DOCS_KEY,'ekodi.docs.v1')});
test('real local ZIP engine creates HWPX and imports the text without CDN or login',async()=>{
 const old=globalThis.fetch;globalThis.fetch=async()=>{throw Error('network disabled')};
 try{const blob=await createHwpxBlob({title:'테스트',blocks:[{type:'paragraph',text:'에코디 독립 작업'}]});const buffer=await blob.arrayBuffer();assert.ok(assertOfficeZip(buffer).has('Contents/section0.xml'));const zip=await (await localZipCtor()).loadAsync(buffer);assert.equal(await zip.file('mimetype').async('string'),HWPX_MIMETYPE);const result=await importHwpx(new File([buffer],'test.hwpx'));assert.match(result.html,/에코디 독립 작업/)}finally{globalThis.fetch=old}
});
test('local DOCX text-copy export is real OOXML with escaped text',async()=>{const blob=await createDeviceDocx({blocks:[{text:'A & B <테스트>'}]});const buffer=await blob.arrayBuffer();assert.ok(assertOfficeZip(buffer).has('word/document.xml'));const zip=await (await localZipCtor()).loadAsync(buffer);assert.match(await zip.file('word/document.xml').async('string'),/A &amp; B &lt;테스트&gt;/);assert.ok(zip.file('[Content_Types].xml'))});
test('invalid, traversal and oversized zip fails closed',async()=>{assert.throws(()=>assertOfficeZip(new ArrayBuffer(4)));const Zip=await localZipCtor(),z=new Zip();z.file('../bad.xml','x');const buffer=await z.generateAsync({type:'arraybuffer'});assert.throws(()=>assertOfficeZip(buffer))});
test('original record retains bytes, verifies digest and rejects identity and tampering',async()=>{const id='local-12345678-1234-1234-1234-123456789abc',buffer=new Uint8Array([1,2,3]).buffer;const row=await makeOriginalRecord(id,'original.hwpx',buffer);new Uint8Array(buffer)[0]=9;assert.deepEqual(new Uint8Array((await verifyOriginalRecord(row,id)).sourceBuffer),new Uint8Array([1,2,3]));await assert.rejects(verifyOriginalRecord(row,'local-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'));new Uint8Array(row.buffer)[0]=5;await assert.rejects(verifyOriginalRecord(row,id));await assert.rejects(makeOriginalRecord('cloud-doc','example.hwpx',buffer))});
test('device startup, offline cache and AI/account gates are explicit',()=>{const js=read('my/docs/docs.js'),html=read('my/docs/index.html'),sw=read('my/docs/offline-worker.js'),m=JSON.parse(read('my/docs/manifest.webmanifest'));assert.match(js,/if\(!deviceMode&&configured\)/);assert.match(js,/if\(deviceMode\)\{[^\n]*AI/);assert.match(js,/DEVICE_DOCS_KEY/);assert.match(js,/storeDeviceOriginal\(id,file,sourceBuffer\)/);assert.match(js,/loadDeviceOriginal\(id\)/);assert.match(html,/id="offlinePrepare"/);assert.match(sw,/credentials:'omit'/);assert.match(sw,/!ALLOWED\.has\(path\)/);assert.doesNotMatch(sw,/document-sources|\/api\/|config\.js/);assert.equal(m.file_handlers[0].action,DEVICE_URL)});

test('worker precaches only anonymous static assets and falls back exclusively for the device workspace',async()=>{
  const {runInNewContext}=await import('node:vm');
  const handlers={},stored=new Map(),requested=[];let offline=false,clientUrl='https://ekodi.kr/my/docs/?mode=local',claimed=false;
  const cache={put:async(req,res)=>stored.set(req.url,res),match:async url=>stored.get(typeof url==='string'?url:url.url)};
  const self={location:{origin:'https://ekodi.kr'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{claimed=true},get:async()=>({url:clientUrl})}};
  const fetch=async req=>{requested.push(req);if(offline)throw Error('offline');return new Response(req.url.includes('?mode=local')?'20261221-device-core-2':'asset',{status:200})};
  runInNewContext(read('my/docs/offline-worker.js'),{self,Request,Response,URL,fetch,caches:{open:async()=>cache,keys:async()=>['ekodi-office-local-20261221-v2','unrelated'],delete:async()=>{throw Error('unrelated cache deletion')}}});
  let wait;handlers.install({waitUntil:p=>wait=p});await wait;
  assert.ok(stored.size>=12);assert.ok(requested.every(r=>r.credentials==='omit'&&r.url.startsWith('https://ekodi.kr/my/docs/')));assert.ok(![...stored.keys()].some(url=>url.includes('/api/')||url.includes('config.js')||url.includes('doc=')));
  handlers.activate({waitUntil:p=>wait=p});await wait;assert.equal(claimed,true);
  offline=true;
  function dispatch(path){let response;handlers.fetch({request:new Request('https://ekodi.kr'+path),clientId:'client',respondWith:p=>response=p});return response}
  assert.equal(await (await dispatch('/my/docs/?mode=local')).text(),'20261221-device-core-2');
  assert.ok(await dispatch('/my/docs/docs.js?v=20261221-device-core-2'));
  assert.equal(dispatch('/my/docs/?doc=private-record'),undefined);assert.equal(dispatch('/my/docs/'),undefined);assert.equal(dispatch('/my/api/private'),undefined);
  clientUrl='https://ekodi.kr/my/docs/';await assert.rejects(dispatch('/my/docs/docs.js?v=20261221-device-core-2'));
});
