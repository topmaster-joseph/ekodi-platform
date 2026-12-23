import { villageOperationStatusResponse, villageReadinessMarkup } from './village-operation-contract.js';
import { injectEkodiShell } from './ekodi-shell-injector.js';

const SECURITY_HEADERS={
  'x-content-type-options':'nosniff',
  'referrer-policy':'strict-origin-when-cross-origin',
  'permissions-policy':'camera=(), microphone=(), geolocation=()',
  'content-security-policy':"default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://ekodi.kr; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
};
function withHeaders(response){const headers=new Headers(response.headers);for(const [key,value] of Object.entries(SECURITY_HEADERS))headers.set(key,value);if(!headers.has('cache-control'))headers.set('cache-control',response.headers.get('content-type')?.includes('text/html')?'no-cache':'public, max-age=300');return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}
const VILLAGE_DORIM3=Object.freeze({slug:'dorim3',name:'백련동마을',province:'',county:'무안군',town:'청계면',ri:'도림3리',official:false});
async function registeredVillage(env,slug){
  if(!env.CONTROL_API?.fetch)return null;
  try{const r=await env.CONTROL_API.fetch(new Request('https://ekodi.kr/api/village',{headers:{accept:'application/json'}}));if(!r.ok)return null;return (await r.json()).villages?.find(v=>v.slug===slug)||null}catch{return null}
}
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
async function villageTemplate(response,headers,space){
  const values={NAME:space.name,SLUG:space.slug,REGION:[space.province,space.county,space.town,space.ri].filter(Boolean).join(' '),STATUS:space.official?'공식 운영 승인':'공식 운영 미승인 · 주민협력 시범 홈페이지'};
  const html=(await response.text()).replace(/\{\{(NAME|SLUG|REGION|STATUS)\}\}/g,(_,key)=>escapeHtml(values[key]));
  for(const name of ['content-length','content-encoding','etag'])headers.delete(name);
  return new Response(html,{status:response.status,headers});
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/health')return new Response(JSON.stringify({ok:true,service:'ekodi-community',socialRegistry:true,ekodiShell:true,contextModel:'person-space-role'}),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...SECURITY_HEADERS}});
    if(url.pathname==='/admin'||url.pathname==='/admin/')return Response.redirect('https://ekodi.kr/admin/community',307);
    // The public canonical entry is /community/reading; the Community asset root is /reading.
    const readingPath=url.pathname.replace(/^\/community(?=\/)/,'');
    if(/^\/villages\/dorim3\/operation-status\/?$/.test(readingPath))return withHeaders(villageOperationStatusResponse(request));
    if(readingPath==='/villages'||readingPath.startsWith('/villages/')){
      if(!['GET','HEAD'].includes(request.method))return withHeaders(new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}}));
      const page=readingPath==='/villages'||readingPath==='/villages/';
      const spacePath=/^\/villages\/([a-z][a-z0-9-]{1,38}[a-z0-9])(\/my)?\/?$/.exec(readingPath);
      const slug=spacePath?.[1]||'';
      const detail=Boolean(spacePath)&&!spacePath[2];
      const my=Boolean(spacePath?.[2]);
      const admin=/^\/villages\/dorim3\/admin\/?$/.test(readingPath);
      const asset=/^\/villages\/(?:app\.js|my\.js|live\.js|manage\.js|styles\.css)$/.test(readingPath);
      if(!page&&!detail&&!admin&&!my&&!asset)return withHeaders(new Response(null,{status:404,headers:{'cache-control':'no-store'}}));
      // 백련동마을은 확인된 공개자료를 담은 자체 화면을 쓰고, 그 밖의 마을은 등록이 확인될 때만 공통 화면을 연다.
      const space=slug==='dorim3'?VILLAGE_DORIM3:slug?await registeredVillage(env,slug):null;
      if(slug&&!space)return withHeaders(new Response(null,{status:404,headers:{'cache-control':'no-store'}}));
      const target=new URL(page?'/villages/':detail?(slug==='dorim3'?'/villages/dorim3/':'/villages/space/'):admin?'/villages/dorim3/admin/':my?'/villages/dorim3/my/':readingPath,url);
      target.search=url.search;
      const response=withHeaders(await env.ASSETS.fetch(new Request(target,request)));
      if(request.method==='HEAD'){const h=new Headers(response.headers);if(admin||my){h.set('x-robots-tag','noindex, nofollow');h.set('cache-control','no-store')}return new Response(null,{status:response.status,headers:h})}
      if(detail&&response.ok){const h=new Headers(response.headers);h.set('x-ekodi-village',slug);return injectEkodiShell(slug==='dorim3'?new Response(response.body,{status:response.status,headers:h}):await villageTemplate(response,h,space),'community')}
      if(my){const h=new Headers(response.headers);h.set('x-robots-tag','noindex, nofollow');h.set('cache-control','no-store');h.set('x-ekodi-village-my','integrated');return injectEkodiShell(await villageTemplate(response,h,space),'community')}
      if(admin){const h=new Headers(response.headers);h.set('x-robots-tag','noindex, nofollow');h.set('cache-control','no-store');h.set('x-ekodi-village-admin','preparation-only');const content=await response.text();h.delete('content-length');h.delete('content-encoding');h.delete('etag');return injectEkodiShell(new Response(content.replace('<!--VILLAGE-READINESS-->',villageReadinessMarkup()),{status:response.status,headers:h}),'community')}
      return page?injectEkodiShell(response,'community'):response;
    }
    if(readingPath==='/reading'||readingPath==='/reading/'){
      // Cloudflare static assets canonicalize an explicit index.html to /reading/, even
      // when invoked through ASSETS.fetch; fetching the directory URL avoids a
      // 307 Location: /reading/ that would escape the public /community mount.
      const assetRequest=new Request(new URL('/reading/',url),request);
      return injectEkodiShell(withHeaders(await env.ASSETS.fetch(assetRequest)),'community');
    }
    if(/^\/reading\/(?:app\.js|topics\.js|styles\.css)$/.test(readingPath)){
      const assetUrl=new URL(readingPath,url);
      assetUrl.search=url.search;
      const assetRequest=new Request(assetUrl,request);
      return withHeaders(await env.ASSETS.fetch(assetRequest));
    }
    return injectEkodiShell(withHeaders(await env.ASSETS.fetch(request)),'community');
  }
};