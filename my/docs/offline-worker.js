// Explicitly enabled by the device-only workspace. Cache only public, fixed app shell assets.
const CACHE='ekodi-office-local-20261221-v2';
const BASE='/my/docs/';
const LOCAL=BASE+'?mode=local';
const ASSETS=[LOCAL,BASE+'docs.css?v=20260908-docs-ui-4',BASE+'docs-readability.css?v=20260910-readability-verified',BASE+'docs-focus.css?v=20260909-focus-1',BASE+'docs-focus.js?v=20260909-focus-1',BASE+'docs.js?v=20261221-device-core-2',BASE+'file-launch.js?v=20261221-native-open-1',BASE+'hwpx.js?v=20261221-device-core-2',BASE+'local-office-core.js?v=20261221-device-core-2',BASE+'local-office-vault.js?v=20261221-device-core-2',BASE+'vendor/jszip-3.10.1.min.js',BASE+'Skeleton.hwpx',BASE+'manifest.webmanifest',BASE+'icon-192.png',BASE+'icon-512.png'];
const ALLOWED=new Set(ASSETS);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // No authorization/cookies; no user document or config API cached. Validate shell version.
  const responses=await Promise.all(ASSETS.map(async path=>{
    const req=new Request(new URL(path,self.location.origin),{credentials:'omit',cache:'reload',redirect:'error'}),res=await fetch(req);
    if(!res.ok||res.type==='opaque')throw Error('offline asset unavailable');
    if(path===LOCAL&&!(await res.clone().text()).includes('20261221-device-core-2'))throw Error('offline shell version mismatch');
    return [req,res];
  }));
  await Promise.all(responses.map(([req,res])=>cache.put(req,res)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('ekodi-office-local-')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url),path=url.pathname+url.search;
  if(req.method!=='GET'||url.origin!==self.location.origin||!ALLOWED.has(path))return;
  // Account and document deep-links, APIs, login redirects and external resources never match the allowlist.
  event.respondWith((async()=>{
    if(path!==LOCAL){const client=await self.clients.get(event.clientId);if(!client||new URL(client.url).pathname+new URL(client.url).search!==LOCAL)return fetch(req)}
    try{return await fetch(req)}catch{const cache=await caches.open(CACHE);return await cache.match(req.url)||Response.error()}
  })());
});
