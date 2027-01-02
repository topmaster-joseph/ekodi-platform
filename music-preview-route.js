import { cooperativeLocatorAvailability } from './cooperative-locator.js';
import { publicMusicCatalog } from './music-catalog.js';
export const MUSIC_PREVIEW_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; media-src blob:; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src https://www.youtube-nocookie.com";
const MUSIC_PATHS = new Set(['/music','/music/','/music/index.html','/music/api/catalog']);
const locator = Object.freeze({slug:'__music_preview__',workspaceId:'__music_preview__',publicSlug:'music'});
export async function routeMusicPreview(request,env){
  const url=new URL(request.url);
  if(url.hostname!=='ekodi.kr'||!MUSIC_PATHS.has(url.pathname)||!['GET','HEAD'].includes(request.method))return null;
  const check=await cooperativeLocatorAvailability(env,locator,request);
  if(!check.ok)return null; // Never seize a registered or unverified workspace locator.
  if(url.pathname==='/music/api/catalog')return new Response(request.method==='HEAD'?null:JSON.stringify(publicMusicCatalog()),{status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'music-public-catalog'}});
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
