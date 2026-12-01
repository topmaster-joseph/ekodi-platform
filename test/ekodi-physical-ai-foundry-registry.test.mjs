import {runCapabilitySample,availableSampleModules} from '../capability-sample-runtime.js';
import capabilityRegistry from '../config/capability-registry.json' with {type:'json'};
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
 assert.equal(foundry.sampleRecipes.filter(r=>r.modules.includes(mod.id)).length,1);
});
test('no vendor-specific hardware capability is introduced into shared Foundry',()=>{
 const mod=foundry.modules.find(m=>m.id==='physical-ai.synthetic-safety-trial');
 assert.match(mod.implementation,/ekodi-physical-ai-simulation/);
 assert.doesNotMatch(mod.implementation,/ros|open-rmf|motor|actuator/i);
});

test('physical AI candidate is executable only as synthetic Foundry sample',()=>{
 const recipe=foundry.sampleRecipes.find(r=>r.id==='physical-ai-synthetic-safety');
 assert.ok(recipe);
 assert.ok(availableSampleModules().includes('physical-ai.synthetic-safety-trial'));
 const result=runCapabilitySample({recipe,registry:capabilityRegistry});
 assert.equal(result.state,'sample_verified');
 assert.equal(result.userServiceReady,false);
 assert.equal(result.serviceCreated,false);
 assert.equal(result.evidence.productionMutation,false);
 const physical=result.modules.find(x=>x.moduleId==='physical-ai.synthetic-safety-trial');
 assert.equal(physical.ok,true);
 assert.equal(physical.output.stopLatched,true);
 assert.equal(physical.output.hardwareCommandsSent,0);
 assert.equal(physical.output.physicalEmergencyStopVerified,false);
});
