import { villageOperationStatusResponse, villageReadinessMarkup } from './village-operation-contract.js';
import { injectEkodiShell } from './ekodi-shell-injector.js';

const SECURITY_HEADERS={
  'x-content-type-options':'nosniff',
  'referrer-policy':'strict-origin-when-cross-origin',
  'permissions-policy':'camera=(), microphone=(), geolocation=()',
  'content-security-policy':"default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://ekodi.kr; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
};
function withHeaders(response){const headers=new Headers(response.headers);for(const [key,value] of Object.entries(SECURITY_HEADERS))headers.set(key,value);if(!headers.has('cache-control'))headers.set('cache-control',response.headers.get('content-type')?.includes('text/html')?'no-cache':'public, max-age=300');return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}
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
      const detail=/^\/villages\/dorim3\/?$/.test(readingPath);
      const admin=/^\/villages\/dorim3\/admin\/?$/.test(readingPath);
      const asset=/^\/villages\/(?:app\.js|styles\.css)$/.test(readingPath);
      if(!page&&!detail&&!admin&&!asset)return withHeaders(new Response(null,{status:404,headers:{'cache-control':'no-store'}}));
      const target=new URL(page||detail?'/villages/':admin?'/villages/dorim3/admin/':readingPath,url);
      target.search=url.search;
      const response=withHeaders(await env.ASSETS.fetch(new Request(target,request)));
      if(request.method==='HEAD')return new Response(null,{status:response.status,headers:response.headers});
      if(detail&&response.ok){
        const text=await response.text();
        const projected=text.replace('<title>에코디 마을공동체</title>','<title>도림3리 백련동마을 · 에코디 마을공동체</title>')
          .replace('href="https://ekodi.kr/community/villages"','href="https://ekodi.kr/village/dorim3"')
          .replace('class="village-main"','class="village-main" data-fixed-village="baengnyeondong"')
          .replace('<h1>에코디 마을공동체</h1>','<h1>도림3리 백련동마을</h1>')
          .replace('href="#directory">마을 찾기','href="/village">전체 마을')
          .replace('<section id="directory" class="panel">','<section id="directory" class="panel" hidden>')
          .replace('<section id="cooperation" class="panel" hidden>','<section id="cooperation" class="panel">')
          .replace('<a class="action" href="#toolkit">마을총회 준비</a>','<a class="action" href="#toolkit">마을총회 준비</a><a class="action" href="#cooperation">주민협력 준비안</a>')
          .replace('value="백련동마을">','value="백련동마을" readonly>')
          .replace('<a class="action" href="/my/">내 운영공간</a>','<a class="action" href="/village/dorim3/admin">마을 운영 준비</a>');
        const h=new Headers(response.headers);h.delete('content-length');h.delete('content-encoding');h.delete('etag');h.set('cache-control','no-cache');h.set('x-ekodi-village','dorim3');
        return injectEkodiShell(new Response(projected,{status:response.status,headers:h}),'community');
      }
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