import test from 'node:test';
import assert from 'node:assert/strict';
import foundry from '../config/capability-foundry.json' with {type:'json'};
test('physical AI is candidate-only, not an automatically reusable production capability',()=>{
 const match=foundry.modules.filter(m=>m.id==='physical-ai.synthetic-safety-trial');
 assert.equal(match.length,1);
 const mod=match[0];
 assert.equal(mod.family,'safety_verification');
 assert.equal(mod.kind,'pure_module');
 assert.equal(mod.actionTier,'observe');
 assert.equal(mod.state,'module_candidate');
 assert.equal(foundry.sampleRecipes.some(r=>r.modules.includes(mod.id)),false);
});
test('no vendor-specific hardware capability is introduced into shared Foundry',()=>{
 const mod=foundry.modules.find(m=>m.id==='physical-ai.synthetic-safety-trial');
 assert.match(mod.implementation,/ekodi-physical-ai-simulation/);
 assert.doesNotMatch(mod.implementation,/ros|open-rmf|motor|actuator/i);
});
