import { cooperativeLocatorAvailability } from './cooperative-locator.js';
export const MUSIC_PREVIEW_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; media-src blob:; img-src 'self' data:; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const MUSIC_PATHS = new Set(['/music','/music/','/music/index.html']);
const locator = Object.freeze({slug:'__music_preview__',workspaceId:'__music_preview__',publicSlug:'music'});
export async function routeMusicPreview(request,env){
  const url=new URL(request.url);
  if(url.hostname!=='ekodi.kr'||!MUSIC_PATHS.has(url.pathname)||!['GET','HEAD'].includes(request.method))return null;
  const check=await cooperativeLocatorAvailability(env,locator,request);
  if(!check.ok)return null; // Never seize a registered or unverified workspace locator.
  if(!env?.ASSETS?.fetch)return new Response('Music preview unavailable',{status:503,headers:{'cache-control':'no-store'}});
  const target=new URL('/_sites/music/',url);
  const upstream=await env.ASSETS.fetch(new Request(target,request));
  if(!upstream.ok)return new Response('Music preview unavailable',{status:503,headers:{'cache-control':'no-store'}});
  return new Response(request.method==='HEAD'?null:upstream.body,{status:200,headers:{
    'content-type':'text/html; charset=utf-8','content-security-policy':MUSIC_PREVIEW_CSP,'cache-control':'no-store',
    'x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer',
    'x-ekodi-route':'music-local-preview'
  }});
}
