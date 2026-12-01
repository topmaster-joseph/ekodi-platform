// Server-side, feature-gated HTTP adapter for CGMA roster self-service.
// This route never exposes the administrator roster endpoint or grants roles.
export const ROSTER_SELF_PATH='/api/control/storage/google/cheonggye-members/self';
const ORIGIN='https://ekodi.kr';
const MAX_BODY=4096;
function json(data,status=200){
 return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','vary':'Origin'}});
}
async function boundedBody(request){
 const type=(request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(type!=='application/json')return {error:415};
 if(!request.body)return {error:400};
 const reader=request.body.getReader();let size=0;const decoder=new TextDecoder('utf-8',{fatal:true});let data='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();return {error:413};}data+=decoder.decode(value,{stream:true});}
  data+=decoder.decode();
  const body=JSON.parse(data);if(!body||Array.isArray(body)||typeof body!=='object')return {error:400};
  return {body:{store:body.store,name:body.name,phone:body.phone}};
 }catch{return {error:400};}finally{reader.releaseLock();}
}
export async function handleRosterSelfHttp(request,{enabled,serviceFactory}){
 const url=new URL(request.url);
 if(url.pathname!==ROSTER_SELF_PATH)return null;
 if(!enabled)return json({status:'unavailable'},503);
 const method=request.method,origin=request.headers.get('origin');
 if(method!=='GET'&&method!=='POST')return json({status:'method_not_allowed'},405);
 if((origin&&origin!==ORIGIN)||(method==='POST'&&origin!==ORIGIN))return json({status:'forbidden'},403);
 if(!/^Bearer [^\s]{1,8192}$/.test(request.headers.get('authorization')||''))return json({status:'identity_required'},401);
 let payload;
 if(method==='POST'){const parsed=await boundedBody(request);if(parsed.error)return json({status:'invalid_input'},parsed.error);payload=parsed.body;}
 try {
  const service=await serviceFactory(request);
  const result=method==='GET'?await service.read(request):await service.submit(request,payload);
  // No arbitrary HTTP status or fields from downstream adapters.
  const allowed=new Set(['confirmed','verification_required','review_pending','identity_required','invalid_input','already_linked','retry_later','unavailable']);
  if(!allowed.has(result?.data?.status))return json({status:'unavailable'},503);
  const state=result.data.status;
  const expected={confirmed:200,verification_required:200,review_pending:method==='POST'?202:200,identity_required:401,invalid_input:400,already_linked:409,retry_later:429,unavailable:503};
  if(result.status!==expected[state])return json({status:'unavailable'},503);
  if(state==='confirmed'&&method==='GET'){
   const p=result.data.profile;if(!p||!['storeId','store','name','phone'].every(k=>typeof p[k]==='string'&&p[k].length))return json({status:'unavailable'},503);
   return json({status:state,profile:{storeId:p.storeId,store:p.store,name:p.name,phone:p.phone}},200);
  }
  if(state==='confirmed')return json({status:'unavailable'},503);
  return json({status:state},result.status);
 }catch{return json({status:'unavailable'},503);}
}
