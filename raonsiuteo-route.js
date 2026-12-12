import {cooperativeLocatorAvailability} from './cooperative-locator.js';
import {injectEkodiShell} from './ekodi-shell-injector.js';

// Public-only content; existing workspace admin and authorization remain the shared owner's responsibility.
export const RAON_SITE=Object.freeze({slug:'raonsiuteo',publicSlug:'raonsiuteo',workspaceId:'raonsiuteo',name:'라온시우터',domain:'ekodi.kr/raonsiuteo'});
export function isRaonsiuteoPublicPath(path){return ['/raonsiuteo','/raonsiuteo/','/raonsiuteo/site.css'].includes(path)}
const unavailable=()=>new Response('라온시우터 사이트 준비 중입니다.',{status:503,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex'}});
export async function routeRaonsiuteoPublic(request,env,{availability=cooperativeLocatorAvailability,inject=injectEkodiShell,host=new URL(request.url).hostname}={}){
 const url=new URL(request.url);
 if(host!=='ekodi.kr'||!['GET','HEAD'].includes(request.method)||!isRaonsiuteoPublicPath(url.pathname))return null;
 // No public interception without the exact registered tenant. Never appropriate an occupied slug.
 if(!env?.DB?.prepare)return null;
 let tenant;try{tenant=await env.DB.prepare('SELECT id,slug,name,domain,status FROM customer_tenants WHERE slug=?').bind(RAON_SITE.slug).first()}catch{return null}
 if(!tenant||!Number.isSafeInteger(Number(tenant.id))||Number(tenant.id)<1||tenant.slug!==RAON_SITE.slug||tenant.name!==RAON_SITE.name||tenant.domain!==RAON_SITE.domain||tenant.status!=='active')return null;
 // SPACE and all D1 locator states must be checked, even for an existing registered row.
 if(!(env.SUPABASE_URL||env.MY_SUPABASE_URL)||!(env.SUPABASE_PUBLISHABLE_KEY||env.MY_SUPABASE_PUBLISHABLE_KEY))return unavailable();
 const check=await availability(env,RAON_SITE,request);
 if(!check?.ok||!env.ASSETS?.fetch)return unavailable();
 const css=url.pathname.endsWith('/site.css');
 const asset=new URL(request.url);asset.pathname=css?'/_sites/raonsiuteo.css':'/_sites/raonsiuteo';asset.search='';
 const res=await env.ASSETS.fetch(new Request(asset,request));
 if(!res.ok||!(res.headers.get('content-type')||'').includes(css?'text/css':'text/html'))return unavailable();
 const headers=new Headers(res.headers);headers.set('x-ekodi-route','raonsiuteo-public');headers.set('x-content-type-options','nosniff');headers.set('cache-control','no-cache');
 const response=new Response(request.method==='HEAD'?null:res.body,{status:res.status,headers});
 return css||request.method==='HEAD'?response:inject(response,'space','public',{existingHeader:true,contextKind:'public'});
}
