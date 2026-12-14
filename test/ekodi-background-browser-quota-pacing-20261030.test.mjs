import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../scripts/ekodi-background-browser-worker.mjs',import.meta.url),'utf8');
test('native background browser paces desktop and mobile equally under CF quota policy',()=>{
  assert.ok(src.includes('const minimumGap=2200;'));
  assert.ok(!src.includes("task.deviceProfile.includes('mobile')?2200:500"));
  assert.ok(src.includes("if(quotaCircuit) return route.abort('blockedbyclient')"));
  assert.ok(src.includes("if(status===429 && new URL(res.url()).origin===ORIGIN)"));
  assert.ok(src.includes("if(status===429 || quotaCircuit)"));
  assert.ok(src.includes("if(quotaCircuit) fail('CF_QUOTA_CIRCUIT_OPEN'"));
});
test('quota error exposes only first party path and resource category, never query or body',()=>{
  assert.ok(src.includes("clean(new URL(res.url()).pathname,200)"));
  assert.ok(src.includes("resourceType:clean(res.request().resourceType(),40)"));
  assert.ok(src.includes("const quotaDetails=()=>quotaCircuit?' path='+quotaCircuit.path+' resource='+quotaCircuit.resourceType+(Object.keys(quotaCircuit.source||{}).length?' source='+JSON.stringify(quotaCircuit.source):''):'';"));
  // The 429 source keeps only an allowlist of non-secret identifying headers.
  const allow=/for\(const name of \[([^\]]+)\]\)if\(h\[name\]\)source\[name\]=clean\(h\[name\],120\);/.exec(src);
  assert.ok(allow,'header allowlist');
  for(const forbidden of ['cookie','set-cookie','authorization','location'])assert.ok(!allow[1].includes(`'${forbidden}'`),forbidden);
  assert.ok(src.includes("HTTP 429'+quotaDetails()"));
  assert.ok(!src.includes("quotaCircuit={status,path:clean(res.url()"));
  assert.ok(src.includes("no retry or further requests"));
});

test('every verification context carries the EKODI verifier UA token next to its honest identity',()=>{
  assert.ok(src.includes("export const VERIFIER_UA_TOKEN='EKODIVerifier/1';"));
  assert.ok(src.includes("HeadlessChrome/${browser.version()} Safari/537.36 ${VERIFIER_UA_TOKEN}`}"));
});
