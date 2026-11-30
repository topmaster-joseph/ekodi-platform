import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const js=await readFile(new URL('../my/docs/docs.js',import.meta.url),'utf8');
const html=await readFile(new URL('../my/docs/index.html',import.meta.url),'utf8');
const save=js.slice(js.indexOf('async function saveLocalHwpxCopy(){'),js.indexOf('async function exportFile(kind){'));
test('round-trip mode predicate is defined before editor initialization',()=>{
  assert.match(js,/function roundTripMode\(\)\{return current\.sourceFormat==='hwpx'\|\|sourceExtension\(\)==='hwpx'\}/);
});
test('local HWPX save uses existing source and verifies bytes without an upload',()=>{
  assert.match(save,/showSaveFilePicker/);
  assert.match(save,/handle\.name\.toLowerCase\(\)===originalName/);
  assert.match(save,/createRoundTripHwpxBlob/);
  assert.match(save,/handle\.createWritable/);
  assert.match(save,/handle\.getFile/);
  assert.match(save,/a\.some\(\(byte,i\)=>byte!==b\[i\]\)/);
  assert.match(save,/readOnlyView/);
  assert.doesNotMatch(save,/uploadOriginalSource|saveCloud|createHwpxBlob/);
});
test('local save control is wired to the actual handler',()=>{
  assert.match(html,/id="saveLocalHwpxCopy"/);
  assert.match(js,/\$\('#saveLocalHwpxCopy'\)\?\.addEventListener\('click'/);
});
