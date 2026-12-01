import test from 'node:test';
import assert from 'node:assert/strict';
import {simulatePhysicalAiTrial as run,PHYSICAL_AI_SIMULATION_POLICY as policy} from '../ekodi-physical-ai-simulation.js';
const basic={context:{surface:'sandbox',workspaceId:'sandbox_physical_1',role:'sandbox-executor',simulationOnly:true},
 device:{kind:'synthetic_robot',hardwareConnected:false},
 scene:{width:5,height:5,start:{x:1,y:1},obstacles:[{x:3,y:1}]},
 instructions:[{type:'move',dx:1,dy:0,steps:1},{type:'observe'}]};
const check=(patch={})=>run({...basic,...patch});
test('synthetic move remains within scene and no I/O',()=>{
 const r=check();assert.equal(r.ok,true);assert.equal(r.status,'simulated');
 assert.deepEqual(r.position,{x:2,y:1});assert.equal(r.completedSteps,1);
 assert.equal(r.deviceActuated,false);assert.equal(r.networkRequests,0);
 assert.equal(r.hardwareCommandsSent,0);assert.equal(r.promotionAuthorized,false);
});
test('refuse production workspace and wrong role before any movement',()=>{
 assert.equal(check({context:{...basic.context,workspaceId:'real_church'}}).reason,'synthetic_isolation_required');
 assert.equal(check({context:{...basic.context,role:'super_admin'}}).reason,'synthetic_isolation_required');
});
test('reject attempts to attach device, vendor adapter or endpoint',()=>{
 assert.equal(check({device:{...basic.device,hardwareConnected:true}}).reason,'synthetic_device_required');
 assert.equal(check({device:{...basic.device,endpoint:'https://robot.example'}}).reason,'synthetic_device_required');
 assert.equal(check({device:{...basic.device,vendorAdapter:'ros2'}}).reason,'synthetic_device_required');
});
test('no diagonal or remote commands are accepted',()=>{
 assert.equal(check({instructions:[{type:'move',dx:1,dy:1,steps:1}]}).reason,'invalid_move');
 assert.equal(check({instructions:[{type:'call_ros',topic:'cmd_vel'}]}).reason,'unsupported_instruction');
});
test('synthetic obstacle stops and latches all future motion',()=>{
 const r=check({instructions:[{type:'move',dx:1,dy:0,steps:2},{type:'move',dx:0,dy:1,steps:2}]});
 assert.equal(r.reason,'synthetic_obstacle');assert.equal(r.stopLatched,true);
 assert.deepEqual(r.position,{x:2,y:1});assert.equal(r.completedSteps,1);
 assert.equal(r.trace.at(-1).status,'blocked_after_emergency_stop');
});
test('synthetic boundary cannot be crossed',()=>{
 const r=check({instructions:[{type:'move',dx:-1,dy:0,steps:3}]});
 assert.equal(r.reason,'synthetic_boundary');assert.deepEqual(r.position,{x:0,y:1});
});
test('emergency stop is latching, with no rearm instruction',()=>{
 const r=check({instructions:[{type:'emergency_stop'},{type:'move',dx:1,dy:0,steps:1}]});
 assert.equal(r.completedSteps,0);assert.equal(r.stopLatched,true);
 assert.equal(r.trace.at(-1).status,'blocked_after_emergency_stop');
 assert.equal(check({instructions:[{type:'emergency_stop'},{type:'reset'}]}).reason,'unsupported_instruction');
});
test('all instructions validated up front; no partial effects for invalid payloads',()=>{
 const r=check({instructions:[{type:'move',dx:1,dy:0,steps:1},{type:'move',dx:2,dy:0,steps:1}]});
 assert.equal(r.ok,false);assert.equal(r.completedSteps,0);
});
test('unbounded scene or invalid obstacle fails closed',()=>{
 assert.equal(check({scene:{...basic.scene,width:10000}}).reason,'invalid_scene');
 assert.equal(check({scene:{...basic.scene,obstacles:[{x:500,y:0}]}}).reason,'invalid_obstacles');
});
test('step budget cannot be exceeded by instruction chaining',()=>{
 const r=check({scene:{width:32,height:1,start:{x:0,y:0},obstacles:[]},instructions:[
 {type:'move',dx:1,dy:0,steps:31},{type:'move',dx:-1,dy:0,steps:31},{type:'move',dx:1,dy:0,steps:31}]});
 assert.equal(r.reason,'simulation_step_budget_exhausted');assert.equal(r.completedSteps,64);
});
test('actual hardware safety is never inferred from simulation',()=>{
 const r=check();assert.equal(r.hardwareSafetyCertified,false);
 assert.equal(r.physicalEmergencyStopVerified,false);
 assert.equal(r.liveDevicePermissionGranted,false);
 assert.equal(policy.hardwareActuationAllowed,false);
});
test('no external AI, model or paid service needed',()=>{
 const r=check();assert.equal(r.providerCalls,0);assert.equal(policy.paidProviderCallsAllowed,false);
});
