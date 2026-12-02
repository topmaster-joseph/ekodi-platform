// Explicit, method-preserving gateway for the petition workspace.
// Never inject shared shell/discovery HTML into private responses or strict CSP pages.
const paths=new Set(['/guro','/guro/','/guro/api/petition','/guro/manage','/guro/manage/login','/guro/api/manage/list','/guro/manage/names','/guro/manage/roster','/guro/manage/review','/guro/api/admin-invite','/guro/api/admin-invite/accept','/guro/api/my/claim','/guro/api/my','/guro/api/my/prefill','/guro/my','/guro/invite']);
const safeHeaders={'cache-control':'private, no-store','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
export async function routeGuroApex(request,env){
 const url=new URL(request.url);
 if(url.hostname!=='ekodi.kr'||!paths.has(url.pathname))return null;
 const unavailable=()=>new Response('구로마을 온라인 접수 준비 중입니다.',{status:503,headers:{...safeHeaders,'content-type':'text/plain; charset=utf-8'}});
 if(!env?.SPACE?.fetch)return unavailable();
 try{
  const upstream=await env.SPACE.fetch(request);
  if(upstream.headers.get('x-ekodi-route')!=='guro-petition-runtime')return unavailable();
  // Never propagate an upstream redirect or cacheable response.
  if(upstream.status>=300&&upstream.status<400)return unavailable();
  const headers=new Headers(upstream.headers);
  for(const [name,value] of Object.entries(safeHeaders))headers.set(name,value);
  headers.set('x-ekodi-workspace-gateway','space-service-binding');
  return new Response(upstream.body,{status:upstream.status,headers});
 }catch{return unavailable()}
}
