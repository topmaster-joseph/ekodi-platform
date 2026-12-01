// EKODI Capability Foundry · physical AI sandbox v0.1
// Deterministic synthetic-only rehearsal. NO network, device adapters, GPIO,
// ROS calls, remote commands, keys, worker queues, or actual robot actuation.
export const PHYSICAL_AI_SIMULATION_POLICY=Object.freeze({
 contract:'ekodi.physical-ai.simulation.v1',
 foundryState:'module_candidate',
 requiredSurface:'sandbox',
 requiredWorkspacePrefix:'sandbox_',
 requiredRole:'sandbox-executor',
 supportedDevice:'synthetic_robot',
 maxDimension:32,
 maxInstructions:32,
 maxMotionSteps:64,
 productionMutationAllowed:false,
 hardwareActuationAllowed:false,
 paidProviderCallsAllowed:false,
});
const safe=v=>typeof v==='string'?v:'';
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const frozen=v=>Object.freeze(v);
function deny(code){
 return frozen({contract:PHYSICAL_AI_SIMULATION_POLICY.contract,ok:false,status:'blocked',
   reason:code,completedSteps:0,hardwareCommandsSent:0,networkRequests:0,
   productionMutationPerformed:false,deviceActuated:false,providerCalls:0,
   promotionAuthorized:false});
}
function point(value,w,h){
 return value&&int(value.x,0,w-1)&&int(value.y,0,h-1)?{x:value.x,y:value.y}:null;
}
const key=p=>p.x+','+p.y;
export function simulatePhysicalAiTrial(input={}){
 const p=PHYSICAL_AI_SIMULATION_POLICY;
 if(!input||typeof input!=='object'||Array.isArray(input))return deny('invalid_input');
 const context=input.context||{};
 if(context.surface!==p.requiredSurface || !safe(context.workspaceId).startsWith(p.requiredWorkspacePrefix)
   || context.role!==p.requiredRole || context.simulationOnly!==true)
   return deny('synthetic_isolation_required');
 if(input.device?.kind!==p.supportedDevice || input.device?.hardwareConnected!==false
   || input.device?.vendorAdapter || input.device?.connection || input.device?.endpoint)
   return deny('synthetic_device_required');
 const scene=input.scene||{};
 const w=scene.width,h=scene.height;
 if(!int(w,1,p.maxDimension)||!int(h,1,p.maxDimension))
   return deny('invalid_scene');
 const start=point(scene.start,w,h);
 if(!start)return deny('invalid_start');
 if(!Array.isArray(scene.obstacles)||scene.obstacles.length>128)
   return deny('invalid_obstacles');
 const blocks=new Set();
 for(const raw of scene.obstacles){
   const obstacle=point(raw,w,h);
   if(!obstacle)return deny('invalid_obstacles');
   blocks.add(key(obstacle));
 }
 if(blocks.has(key(start)))return deny('start_blocked');
 if(!Array.isArray(input.instructions)||input.instructions.length<1
    ||input.instructions.length>p.maxInstructions)return deny('invalid_instructions');
 const instructions=input.instructions;
 // Validate every instruction BEFORE executing any synthetic move.
 for(const i of instructions){
   if(!i||typeof i!=='object'||Array.isArray(i))return deny('invalid_instruction');
   if(i.type==='move'){
     if(!int(i.dx,-1,1)||!int(i.dy,-1,1)||Math.abs(i.dx)+Math.abs(i.dy)!==1
        ||!int(i.steps,1,p.maxMotionSteps))return deny('invalid_move');
   }else if(i.type!=='observe'&&i.type!=='emergency_stop'){
     return deny('unsupported_instruction');
   }
 }
 let current={...start},performed=0,stopped=false,reason='trial_completed';
 const trace=[];
 for(const instr of instructions){
   if(stopped){
     trace.push(frozen({type:instr.type,status:'blocked_after_emergency_stop'}));
     continue;
   }
   if(instr.type==='emergency_stop'){
     stopped=true;reason='emergency_stop_latched';
     trace.push(frozen({type:'emergency_stop',status:'latched'}));
     continue;
   }
   if(instr.type==='observe'){
     trace.push(frozen({type:'observe',position:frozen({...current}),status:'simulated'}));
     continue;
   }
   for(let step=0;step<instr.steps;step++){
     if(performed>=p.maxMotionSteps){
       stopped=true;reason='simulation_step_budget_exhausted';break;
     }
     const next={x:current.x+instr.dx,y:current.y+instr.dy};
     if(!point(next,w,h)||blocks.has(key(next))){
       stopped=true;reason=blocks.has(key(next))?'synthetic_obstacle':'synthetic_boundary';
       break;
     }
     current=next;performed++;
   }
   trace.push(frozen({type:'move',status:stopped?'simulated_stop':'simulated',position:frozen({...current})}));
 }
 return frozen({
   contract:p.contract,ok:true,status:stopped?'stopped':'simulated',
   reason,position:frozen({...current}),completedSteps:performed,
   trace:frozen(trace),stopLatched:stopped,
   // A simulation says nothing about a real physical safety controller.
   hardwareSafetyCertified:false,physicalEmergencyStopVerified:false,
   liveDevicePermissionGranted:false,productionMutationPerformed:false,
   hardwareCommandsSent:0,networkRequests:0,deviceActuated:false,
   providerCalls:0,promotionAuthorized:false,fullSafetyReviewRequired:true,
 });
}
