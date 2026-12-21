import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const js=await readFile(new URL('../my/docs/docs.js',import.meta.url),'utf8');
const html=await readFile(new URL('../my/docs/index.html',import.meta.url),'utf8');
test('local HWPX originals remain document scoped during switching',()=>{
  assert.match(js,/localHwpxSources\.set\(id,\{sourceName:file\.name,sourceFile:file,sourceBuffer:buffer\}\)/);
  assert.match(js,/if\(!cloud&&localHwpxSources\.has\(current\.id\)\)Object\.assign\(current,localHwpxSources\.get\(current\.id\)\)/);
  assert.match(js,/const id=localId\(\);if\(ext==='hwpx'\)retainLocalHwpx\(id,file,sourceBuffer\)/);
  assert.match(js,/localHwpxSources\.delete\(snap\.id\)/);
  assert.match(js,/LOCAL_HWPX_SESSION_LIMIT=60\*1024\*1024/);
});
test('file selection imports multiple documents independently and flushes pending drafts',()=>{
  assert.match(html,/id="fileInput" type="file" multiple/);
  assert.match(js,/await queueDocumentImport\(files\)/);assert.match(js,/createImportQueue\(importDroppedFiles\)/);
  assert.match(js,/for\(const file of accepted\)await importFile\(file\)/);
  assert.match(js,/function openRow\(row,cloud=false\)\{[\s\S]{0,200}flushPendingLocalDraft\(\)/);
  assert.match(js,/clearTimeout\(saveTimer\);saveTimer=null;if\(current\.id&&!readOnlyView\)persistLocal\(\)/);
});
