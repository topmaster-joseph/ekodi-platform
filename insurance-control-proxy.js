const PREFIX='/api/insurance/admin';
const APPROVED_BACKENDS=new Set(['https://ekodi-insurance-api-staging.ekodi-development.workers.dev','https://insurance-api.ekodi.kr']);

function json(data,status=200,sourceHeaders=null){
  const headers=new Headers({'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
  for(const name of ['access-control-allow-origin','access-control-allow-headers','access-control-allow-methods','access-control-max-age','vary']){
    const value=sourceHeaders?.get?.(name);if(value)headers.set(name,value);
  }
  return new Response(JSON.stringify(data),{status,headers});
}
function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms));}
async function centralSession(request,env,ctx,apiWorker){
  const url=new URL(request.url);url.pathname='/api/session';url.search='';
  const sessionRequest=new Request(url.toString(),{method:'GET',headers:request.headers});
  const response=await apiWorker.fetch(sessionRequest,env,ctx);
  if(!response.ok)return{response};
  const session=await response.clone().json();
  if(!session?.email)return{response:json({error:'admin_session_required'},401,response.headers)};
  return{response,session};
}
function mapPath(pathname){
  if(pathname===`${PREFIX}/consultations`)return'/api/internal/consultations';
  if(pathname==='/api/insurance/admin/support/content')return'/api/internal/support/content';
  const supportStatus=pathname.match(/^\/api\/insurance\/admin\/support\/content\/(sc_[a-z0-9-]{3,60})\/status$/);if(supportStatus)return`/api/internal/support/content/${supportStatus[1]}/status`;
  const supportItem=pathname.match(/^\/api\/insurance\/admin\/support\/content\/(sc_[a-z0-9-]{3,60})$/);if(supportItem)return`/api/internal/support/content/${supportItem[1]}`;
  const detail=pathname.match(/^\/api\/insurance\/admin\/consultations\/(con_[a-f0-9-]+)$/i);if(detail)return`/api/internal/consultations/${detail[1]}`;
  const status=pathname.match(/^\/api\/insurance\/admin\/consultations\/(con_[a-f0-9-]+)\/status$/i);if(status)return`/api/internal/consultations/${status[1]}/status`;
  if(pathname===`${PREFIX}/network/advisor-profile`)return'/api/internal/network/advisor-profile';
  if(pathname===`${PREFIX}/network/practice`)return'/api/internal/network/practice';
  if(pathname===`${PREFIX}/network/affiliations`)return'/api/internal/network/affiliations';
  const affiliation=pathname.match(/^\/api\/insurance\/admin\/network\/affiliations\/(aff_[a-z0-9-]+)$/i);if(affiliation)return`/api/internal/network/affiliations/${affiliation[1]}`;
  if(pathname===`${PREFIX}/network/connectors`)return'/api/internal/network/connectors';
  const connector=pathname.match(/^\/api\/insurance\/admin\/network\/connectors\/(cnx_[a-z0-9-]+)$/i);if(connector)return`/api/internal/network/connectors/${connector[1]}`;
  if(pathname===`${PREFIX}/network/work-summary`)return'/api/internal/network/work-summary';
  const projection=pathname.match(/^\/api\/insurance\/admin\/network\/projections\/(con_[a-z0-9-]+)$/i);if(projection)return`/api/internal/network/projections/${projection[1]}`;
  if(pathname===`${PREFIX}/network/partners`)return'/api/internal/network/partners';
  const partner=pathname.match(/^\/api\/insurance\/admin\/network\/partners\/(par_[a-z0-9-]+)$/i);if(partner)return`/api/internal/network/partners/${partner[1]}`;
  if(pathname===`${PREFIX}/network/catalog`)return'/api/internal/network/catalog';
  const catalog=pathname.match(/^\/api\/insurance\/admin\/network\/catalog\/(off_[a-z0-9-]+)$/i);if(catalog)return`/api/internal/network/catalog/${catalog[1]}`;
  if(pathname===`${PREFIX}/network/funnel`)return'/api/internal/network/funnel';
  const outcome=pathname.match(/^\/api\/insurance\/admin\/network\/outcomes\/(con_[a-z0-9-]+)$/i);if(outcome)return`/api/internal/network/outcomes/${outcome[1]}`;
  if(pathname===`${PREFIX}/obligations`)return'/api/internal/obligations';
  const obligation=pathname.match(/^\/api\/insurance\/admin\/obligations\/(obl_[a-z0-9-]{3,80})(\/events)?$/);if(obligation)return`/api/internal/obligations/${obligation[1]}${obligation[2]||''}`;
  if(pathname===`${PREFIX}/connector-health`)return'/api/internal/connector-health';
  const health=pathname.match(/^\/api\/insurance\/admin\/connector-health\/(cnx_[a-z0-9-]+)$/i);if(health)return`/api/internal/connector-health/${health[1]}`;
  return'';
}
function adminStatusToApi(value){return value==='working'?'reviewing':value}
function apiStatusToAdmin(value){return value==='reviewing'?'working':value}
function normalizeResponse(data){
  if(Array.isArray(data?.consultations))data.consultations=data.consultations.map(item=>({...item,status:apiStatusToAdmin(item.status)}));
  if(data?.consultation?.status)data.consultation.status=apiStatusToAdmin(data.consultation.status);
  if(data?.status)data.status=apiStatusToAdmin(data.status);
  return data;
}
// Production cutover: the Green insurance API is reached through a Cloudflare service binding
// (env.INSURANCE_API → ekodi-insurance-api-green), so no new ekodi.kr subdomain is needed.
function bindingUpstream(env){return env?.INSURANCE_API&&typeof env.INSURANCE_API.fetch==='function'?env.INSURANCE_API:null}
async function upstreamFetch(env,base,path,init){
  const binding=bindingUpstream(env);
  if(binding)return binding.fetch(new Request(`https://insurance-api.internal${path}`,init));
  return fetchInternal(base,path,init);
}
async function fetchInternal(base,path,init){
  const attempts=base==='https://ekodi-insurance-api-staging.ekodi-development.workers.dev'?8:1;
  let response;
  for(let attempt=1;attempt<=attempts;attempt+=1){
    response=await fetch(`${base}${path}`,init);
    if(response.status!==401||attempt===attempts)return response;
    try{await response.body?.cancel?.();}catch{}
    await sleep(750*attempt);
  }
  return response;
}
export async function handleInsuranceAdminProxy(request,env,ctx,apiWorker){
  if(request.method==='OPTIONS')return apiWorker.fetch(request,env,ctx);
  const auth=await centralSession(request,env,ctx,apiWorker);if(!auth.session)return auth.response;
  const incomingUrl=new URL(request.url);const upstreamPath=mapPath(incomingUrl.pathname);if(!upstreamPath)return json({error:'insurance_admin_endpoint_not_found'},404,auth.response.headers);
  if(!['GET','PATCH','PUT'].includes(request.method))return json({error:'method_not_allowed'},405,auth.response.headers);
  const base=String(env.INSURANCE_API_BASE||'').replace(/\/$/,'');
  const internalToken=String(env.INSURANCE_INTERNAL_TOKEN||'');
  if((!base&&!bindingUpstream(env))||!internalToken)return json({error:'insurance_admin_proxy_not_configured'},503,auth.response.headers);
  if(!bindingUpstream(env)&&!APPROVED_BACKENDS.has(base))return json({error:'unapproved_insurance_backend'},503,auth.response.headers);
  const headers=new Headers({'content-type':'application/json','x-ekodi-insurance-internal-token':internalToken,'x-ekodi-actor':String(auth.session.email).toLowerCase()});
  let body;
  if(['PATCH','PUT'].includes(request.method)){
    const input=await request.json().catch(()=>({}));
    body=JSON.stringify(request.method==='PATCH'&&upstreamPath.endsWith('/status')?{...input,status:adminStatusToApi(input.status)}:input);
  }
  const upstream=await upstreamFetch(env,base,`${upstreamPath}${incomingUrl.search}`,{method:request.method,headers,body});
  const text=await upstream.text();let data={};try{data=text?JSON.parse(text):{}}catch{data={error:'insurance_backend_invalid_response'}};
  return json(normalizeResponse(data),upstream.status,auth.response.headers);
}

export const INSURANCE_ADMIN_PREFIX=PREFIX;

// Public, same-origin entry for the insurance pages (ekodi.kr/insurance*). Only the endpoints the
// public pages use are forwarded; everything else is 404. Personal data is never logged here.
export const INSURANCE_PUBLIC_PREFIX='/api/insurance/public';
const PUBLIC_ROUTES=[
  {method:'GET',re:/^\/api\/advisor\/profile$/},
  {method:'GET',re:/^\/api\/network\/catalog$/},
  {method:'GET',re:/^\/api\/support\/content$/},
  {method:'POST',re:/^\/api\/consultations$/},
  {method:'POST',re:/^\/api\/consultations\/con_[a-f0-9-]+\/revoke$/i}
];
const PUBLIC_ORIGINS=new Set(['https://ekodi.kr']);
export async function handleInsurancePublicProxy(request,env){
  const url=new URL(request.url);
  const path=url.pathname.slice(INSURANCE_PUBLIC_PREFIX.length);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'cache-control':'no-store'}});
  if(!PUBLIC_ROUTES.some(route=>route.method===request.method&&route.re.test(path)))return json({error:'insurance_public_endpoint_not_found'},404);
  const origin=request.headers.get('origin');
  if(request.method!=='GET'&&origin&&!PUBLIC_ORIGINS.has(origin))return json({error:'origin_not_allowed'},403);
  const binding=bindingUpstream(env);
  if(!binding)return json({error:'insurance_service_unavailable'},503);
  const headers=new Headers({'accept':'application/json'});
  for(const name of ['content-type','cf-connecting-ip','user-agent','accept-language'])if(request.headers.get(name))headers.set(name,request.headers.get(name));
  const body=request.method==='POST'?await request.text():undefined;
  if(body&&body.length>16384)return json({error:'payload_too_large'},413);
  const upstream=await binding.fetch(new Request(`https://insurance-api.internal${path}${url.search}`,{method:request.method,headers,body}));
  const out=new Headers({'content-type':upstream.headers.get('content-type')||'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
  return new Response(upstream.body,{status:upstream.status,headers:out});
}
