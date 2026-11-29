// BRAND-SHORT-PHASE1: read-only native brand home, without client redirects.
// The original ekodi.kr/ekodichurch and /ekodilab Pages gateways remain the
// authoritative owners of all assets, deep links, forms, roles and data.
// A static root may be exposed only when its real owner passes the brand check.
const PAGE_ROOTS=Object.freeze({
  '/church':Object.freeze({
    owner:'church',origin:'https://ekodi-church.pages.dev/',
    legacyRoot:'/ekodichurch',marker:'data-ekodi-character-context="church"',
  }),
  '/lab':Object.freeze({
    owner:'lab',origin:'https://ekodilab.pages.dev/',
    legacyRoot:'/ekodilab',marker:'에코디연구소',
  }),
  '/mall':Object.freeze({
    owner:'mall',origin:'https://ekodi-mall.pages.dev/',
    legacyRoot:'/ekodimall',marker:'EKODI MALL',
  }),
});

export function nativeBrandHomeSpec(pathname=''){
  const path=String(pathname||'').replace(/\/$/,'');
  return PAGE_ROOTS[path]||null;
}

function failClosed(owner,status=503){
  return new Response('Brand site temporarily unavailable',{
    status,
    headers:{
      'cache-control':'no-store','content-type':'text/plain; charset=utf-8',
      'x-robots-tag':'noindex, nofollow, noarchive',
      'x-content-type-options':'nosniff',
      'x-ekodi-route':'brand-short-owner-unavailable',
      'x-ekodi-owner-brand':owner,
    },
  });
}

// Only an anonymous public HTML landing is proxied. No authenticated headers,
// cookies, POST bodies, subpaths, or admin operations cross into Pages domains.
export async function routeNativeBrandHome(request,externalFetch=globalThis.fetch){
  const path=new URL(request.url).pathname;
  const spec=nativeBrandHomeSpec(path);
  if(!spec)return null;
  const method=String(request.method||'GET').toUpperCase();
  if(method!=='GET'&&method!=='HEAD'){
    const response=failClosed(spec.owner,405);
    response.headers.set('allow','GET, HEAD');
    return response;
  }
  let upstream;
  try{
    upstream=await externalFetch(spec.origin,{
      method,redirect:'manual',headers:{accept:'text/html'},
    });
  }catch{return failClosed(spec.owner)}
  // No upstream 301/302/307/308 or non-HTML content can become a public handoff.
  if(upstream.status!==200||!String(upstream.headers.get('content-type')||'').toLowerCase().includes('text/html'))
    return failClosed(spec.owner);
  let html='';
  if(method==='GET'){
    try{html=await upstream.text()}catch{return failClosed(spec.owner)}
    if(!html.includes(spec.marker)||!/<head(?:\s[^>]*)?>/i.test(html)||/<base\b/i.test(html))
      return failClosed(spec.owner,502);
    // Source HTML still uses relative assets. Keep them on the *existing* site
    // during this pilot; outgoing deep links also keep the old, proven owner.
    html=html.replace(/<head(?:\s[^>]*)?>/i,head=>head+'\n<base href="'+spec.legacyRoot+'/">');
  }
  const headers=new Headers(upstream.headers);
  for(const name of ['set-cookie','content-length','content-encoding','etag','location'])headers.delete(name);
  headers.set('content-type','text/html; charset=utf-8');
  headers.set('cache-control','no-store');
  headers.set('x-robots-tag','noindex, follow');
  headers.set('x-content-type-options','nosniff');
  headers.set('x-ekodi-route','brand-short-native-home-pilot');
  headers.set('x-ekodi-owner-brand',spec.owner);
  headers.set('x-ekodi-legacy-owned-root',spec.legacyRoot);
  return new Response(method==='HEAD'?null:html,{status:200,headers});
}
