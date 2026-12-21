import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createImportQueue,registerFileLaunch,FILE_LAUNCH_EXTENSIONS} from '../my/docs/file-launch.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function harness({allowed=true,failName}={}){
 let consumer;const opened=[],reports=[];
 const queue={setConsumer(fn){consumer=fn}};
 assert.equal(registerFileLaunch({queue,canImport:()=>allowed,importFiles:async files=>{if(files[0].name===failName)throw Error('invalid');opened.push(files[0].name)},report:r=>reports.push(r)}),true);
 return {opened,reports,open:files=>consumer({files})};
}
const file=(name,size=12)=>({kind:'file',getFile:async()=>({name,size})});
test('normal start does not read or import files; no feature is safe',async()=>{const h=harness();await h.open([]);assert.deepEqual(h.reports,[]);assert.equal(registerFileLaunch({}),false)});
test('OS-selected HWPX and DOCX open as local imports',async()=>{const h=harness();await h.open([file('세미나.HWPX'),file('a.docx')]);assert.deepEqual(h.opened,['세미나.HWPX','a.docx']);assert.deepEqual(h.reports,[{opened:2,failed:0,reason:'ok'}])});
test('read-only mode does not even read file handles',async()=>{const h=harness({allowed:false});let reads=0;await h.open([{kind:'file',getFile:async()=>{reads++;return {name:'a.hwpx',size:1}}}]);assert.equal(reads,0);assert.equal(h.reports[0].reason,'readonly')});
test('extension, size, directory and bad format fail closed without preventing valid files',async()=>{const h=harness({failName:'bad.hwpx'});await h.open([file('scan.pdf'),file('big.hwpx',20*1024*1024+1),file('empty.hwpx',0),{kind:'directory'},file('bad.hwpx'),file('ok.hwpx')]);assert.deepEqual(h.opened,['ok.hwpx']);assert.equal(h.reports[0].failed,5)});
test('oversized handle batch never reads',async()=>{const h=harness();let reads=0;await h.open(Array.from({length:13},()=>({kind:'file',getFile:()=>{reads++}})));assert.equal(reads,0);assert.equal(h.reports[0].reason,'batch')});
test('queued local imports run serially and recover from a failed import',async()=>{const calls=[];const run=createImportQueue(async files=>{calls.push('start-'+files[0]);await Promise.resolve();calls.push('end-'+files[0]);if(files[0]==='bad')throw Error('bad')});await Promise.allSettled([run(['bad']),run(['good'])]);assert.deepEqual(calls,['start-bad','end-bad','start-good','end-good'])});
test('manifest declares only real supported native formats and canonical scope',()=>{const m=JSON.parse(read('my/docs/manifest.webmanifest'));assert.equal(m.id,'/my/docs/');assert.equal(m.start_url,'/my/docs/?mode=local');assert.equal(m.scope,'/my/docs/');assert.equal(m.file_handlers[0].action,'/my/docs/?mode=local');assert.deepEqual(Object.values(m.file_handlers[0].accept).flat().map(x=>x.slice(1)).sort(),[...FILE_LAUNCH_EXTENSIONS].sort());assert.match(read('my/docs/index.html'),/rel="manifest" href="\.\/manifest\.webmanifest"/);assert.match(read('my/docs/docs.js'),/registerFileLaunch\(\{queue:window\.launchQueue/);assert.match(read('my/docs/docs.js'),/canImport:\(\)=>!readOnlyView/);assert.match(read('my/docs/docs.js'),/importFiles:queueDocumentImport/)});
test('exact duplicate handle in one OS batch is imported only once; later user launches are allowed',async()=>{const h=harness(),handle=file('same.hwpx');await h.open([handle,handle]);await h.open([handle]);assert.deepEqual(h.opened,['same.hwpx','same.hwpx']);assert.equal(h.reports[0].opened,1)});
