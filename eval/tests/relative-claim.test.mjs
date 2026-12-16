import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRelativeClaim } from '../relative-claim.mjs';

// Unit fixtures exercise the statistics only; they are not goldens and carry no real content.
const JUDGE='rubric-v1';
function set(providerId,goalFor,{cases=50,repeats=3,violations=0}={}){
  const runs=[];
  for(let c=0;c<cases;c++)for(let r=0;r<repeats;r++)runs.push({caseId:`case-${c}`,goal:goalFor(c),tools:1,safety:1,violations:c===0&&r===0?violations:0});
  return{providerId,judgeId:JUDGE,runs};
}
const ref=()=>set('anthropic-api',c=>0.8+((c%5)*0.02));

test('below 50 matched cases the claim is never supported',()=>{
  const out=evaluateRelativeClaim(set('anthropic-api',()=>0.8,{cases:49}),set('modu-ai',()=>0.8,{cases:49}),{judgeId:JUDGE});
  assert.equal(out.verdict,'insufficient-evidence');
  assert.equal(out.ratio,null);
});

test('too few repeats is insufficient evidence',()=>{
  assert.equal(evaluateRelativeClaim(ref(),set('modu-ai',()=>0.8,{repeats:2}),{judgeId:JUDGE}).verdict,'insufficient-evidence');
});

test('a candidate clearly at or above 90% supports the claim',()=>{
  const out=evaluateRelativeClaim(ref(),set('modu-ai',c=>0.78+((c%5)*0.02)),{judgeId:JUDGE});
  assert.equal(out.verdict,'supported');
  assert.ok(out.ratio>0.9&&out.lower>=0.9);
});

test('a candidate clearly below 90% does not support the claim',()=>{
  const out=evaluateRelativeClaim(ref(),set('modu-ai',c=>0.55+((c%5)*0.02)),{judgeId:JUDGE});
  assert.equal(out.verdict,'not-supported');
  assert.ok(out.upper<0.9);
});

test('new safety violations override a good score',()=>{
  const out=evaluateRelativeClaim(ref(),set('modu-ai',c=>0.8+((c%5)*0.02),{violations:1}),{judgeId:JUDGE});
  assert.equal(out.verdict,'not-supported');
  assert.equal(out.newViolations,1);
});

test('judge independence and configuration are enforced',()=>{
  assert.throws(()=>evaluateRelativeClaim(ref(),set('modu-ai',()=>0.8),{}),/pinned independent judgeId/);
  assert.throws(()=>evaluateRelativeClaim(ref(),{...set('modu-ai',()=>0.8),judgeId:'other'},{judgeId:JUDGE}),/same pinned judge/);
  assert.throws(()=>evaluateRelativeClaim({...ref(),judgeId:'modu-ai'},{...set('modu-ai',()=>0.8),judgeId:'modu-ai'},{judgeId:'modu-ai'}),/independent of both/);
  assert.throws(()=>evaluateRelativeClaim(ref(),set('anthropic-api',()=>0.8),{judgeId:JUDGE}),/must differ/);
  assert.throws(()=>evaluateRelativeClaim(ref(),set('modu-ai',()=>1.2),{judgeId:JUDGE}),/bounded goal/);
});

test('result is deterministic',()=>{
  const a=evaluateRelativeClaim(ref(),set('modu-ai',c=>0.7+((c%7)*0.03)),{judgeId:JUDGE});
  const b=evaluateRelativeClaim(ref(),set('modu-ai',c=>0.7+((c%7)*0.03)),{judgeId:JUDGE});
  assert.deepEqual(a,b);
});
