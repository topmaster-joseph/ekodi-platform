import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateMissionPageSource, missionPageEntries } from '../scripts/validate-ekodimission-shell-contract.mjs';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('assembly page is a registered, shell-compliant, noindex member page',async()=>{
  const [page,worker]=await Promise.all([read('space/ekodimission-assembly-2026.page'),read('space-worker.js')]);
  assert.equal(validateMissionPageSource(page,'assembly 2026'),true);
  assert.match(page,/<meta name="robots" content="noindex,nofollow,noarchive">/);
  assert.ok(page.includes('data-mission-assembly="2026"'));
  assert.ok(!/<script>(?!<\/script>)/.test(page)&&!/\sstyle=/.test(page),'CSP forbids inline script/style');
  assert.ok(missionPageEntries(worker).some(e=>e.publicPath==='/ekodimission/assembly/2026'&&e.assetPath==='/ekodimission-assembly-2026.page'));
  for(const asset of ['assembly.css','assembly.js','assembly-2026.json'])assert.ok(worker.includes(`'/ekodimission/assets/${asset}'`),asset);
  assert.match(worker,/MISSION_NOINDEX_PATHS=new Set\(\[[^\]]*'\/ekodimission\/assembly\/2026'/);
});

test('assembly data never invents settlement numbers and the 2027 budget balances',async()=>{
  const data=JSON.parse(await read('space/ekodimission-assembly-2026.json'));
  assert.equal(data.schema,'ekodimission-assembly/v1');
  assert.equal(data.year,2026);
  // 2026 actuals stay null (rendered 확인필요) until reconciled against bank records.
  for(const row of [...data.settlement.income,...data.settlement.expense])assert.equal(row.amount,null,row.item);
  assert.equal(data.settlement.carryIn,null);
  const sum=rows=>rows.reduce((t,r)=>t+r.amount,0);
  assert.equal(sum(data.budget.income),sum(data.budget.expense));
  assert.equal(sum(data.budget.income),11000000);
  for(const row of [...data.budget.income,...data.budget.expense])assert.ok(Number.isInteger(row.amount)&&row.amount>=0,row.item);
  assert.ok(data.resolutions.some(r=>r.title.includes('결산')));
  assert.ok(data.resolutions.some(r=>r.title.includes('예산')));
  // No personal contact data on a member page.
  const raw=JSON.stringify(data);
  assert.doesNotMatch(raw,/01[016789]-?\d{3,4}-?\d{4}/);
  assert.doesNotMatch(raw,/@[a-z0-9.-]+\.[a-z]{2,}/i);
});

test('assembly renderer escapes data and marks unknown amounts as 확인필요',async()=>{
  const js=await read('space/ekodimission-assembly.js');
  assert.ok(js.includes("const NEEDS='<span class=\"assembly-needs\">확인필요</span>'"));
  assert.ok(js.includes('&amp;')&&js.includes('&lt;'));
  assert.ok(js.includes("fetch('/ekodimission/assets/assembly-'+year+'.json'"));
});
