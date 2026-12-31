import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_FILES, isRepairable } from '../scripts/constitution-site-repair.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const text=read('CONSTITUTION.md');const c=JSON.parse(read('governance/constitution/constitution.json'));
const section=id=>text.split(`\n## ${id}. `)[1].split('\n## ')[0];

test('조항 번호는 한 번씩만 쓰고 2A가 2B보다 앞선다',()=>{
  const ids=[...text.matchAll(/^## ([0-9][0-9A-Z-]*)\. /gm)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);assert.ok(ids.indexOf('2A')<ids.indexOf('2B'));assert.ok(ids.includes('8B-1'));
});
test('어긋났던 네 곳이 같은 말을 한다',()=>{
  assert.match(section('3A-0'),/any approved login method \(Section 3A-1\)/);assert.doesNotMatch(section('3A-0'),/Google/);
  assert.match(section('10'),/removal inventory under Section 2/);
  assert.match(section('9'),/\*\*C3\*\*: domain topology change/);assert.doesNotMatch(section('9').match(/\*\*C2\*\*.*/)[0],/domain topology/);
  assert.match(c.changeControl.C3,/domain topology/);assert.doesNotMatch(c.changeControl.C2,/topology/);
  assert.match(section('12'),/bounded standing delegation under Section 9/);
  assert.equal(c.evolutionPolicy.productionChangeApprovalMode,'explicit_or_preapproved_bounded_standing_delegation');
});
test('사이트 자동 수리의 한도는 실제 도구와 같다',()=>{
  const p=c.siteRepairStandingDelegationPolicy;assert.equal(p.maxFilesPerRun,MAX_FILES);assert.equal(p.newAuthorityGranted,false);
  assert.ok(c.changeControl.protectedPaths.includes(p.implementation));
  for(const f of ['login.js','pay/checkout.js','permission.js','admin/index.html','supabase/x.js','secret.js','test/x.js','.github/workflows/deploy.yml'])assert.equal(isRepairable(f),false,f);
});
