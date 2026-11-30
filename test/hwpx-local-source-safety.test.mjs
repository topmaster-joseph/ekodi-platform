import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../my/docs/docs.js',import.meta.url),'utf8');
const range=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)+from.length));
test('HWPX import does not upload source on login alone',()=>{
  const importer=range('async function importFile(file)','function downloadBlob(');
  assert.match(importer,/await importHwpx\(file\)/);
  assert.doesNotMatch(importer,/uploadOriginalSource|saveCloud\(/);
});
test('HWPX original missing blocks export rather than new template fallback',()=>{
  const resolver=range('async function ensureRoundTripSourceBuffer','async function attachOriginalSource');
  assert.match(resolver,/current\.sourceFormat==='hwpx'\)throw new Error/);
  assert.match(resolver,/await loadOriginalBlob\(\)/);
});
test('cloud saving aborts if original HWPX is not durably linked',()=>{
  const save=range('async function saveCloud(version=true)','const snap=snapshotCurrent(),payload=');
  assert.match(save,/원본 저장 실패 · 계정 저장 중단','error'\);return/);
  assert.match(save,/current\.sourceFormat==='hwpx'&&!current\.sourceStoragePath/);
});
