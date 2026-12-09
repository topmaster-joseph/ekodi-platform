// BRAND-SHORT-PHASE1: read-only native brand home, without client redirects.
// The original ekodi.kr/ekodichurch and /ekodilab Pages gateways remain the
// authoritative owners of all assets, deep links, forms, roles and data.
// A static root may be exposed only when its real owner passes the brand check.
const PAGE_ROOTS=Object.freeze({
  '/church':Object.freeze({
    owner:'church',origin:'https://ekodi-church.pages.dev/',
    legacyRoot:'/ekodichurch',marker:'data-ekodi-character-context="church"',
  }),
  // Public document views only. The original Church Pages assets and board
  // remain the sole owner of content, authentication, writes and member roles.
  '/church/notices':Object.freeze({
    owner:'church',origin:'https://ekodi-church.pages.dev/notices/',
    legacyRoot:'/ekodichurch/notices',marker:'data-church-public-page="notices"',
  }),
  '/church/schedule':Object.freeze({
    owner:'church',origin:'https://ekodi-church.pages.dev/schedule/',
    legacyRoot:'/ekodichurch/schedule',marker:'data-church-public-page="schedule"',
  }),
  '/lab':Object.freeze({
    owner:'lab',origin:'https://ekodilab.pages.dev/',
    legacyRoot:'/ekodilab',marker:'에코디연구소',indexable:true,
  }),
  // Public privacy policy only. The Lab Pages origin stays the sole owner of
  // all assets, admin (/ekodilab/admin/*) and content; this is a read-only
  // GET/HEAD projection so the short-path site needs no /ekodilab fallback.
  '/lab/privacy':Object.freeze({
    owner:'lab',origin:'https://ekodilab.pages.dev/privacy.html',
    legacyRoot:'/ekodilab',marker:'에코디연구소',indexable:true,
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

// The Mall Pages homepage is authored with root-absolute /assets/, /seller/,
// /checkout/ and /auth/ links. <base> affects only relative URLs; without this
// narrowly-scoped rewrite those links escape to an unrelated SPACE storefront.
// Match the already-live /ekodimall gateway's HTML attribute behaviour. Never
// rewrite another brand or rewrite arbitrary JavaScript, tenant IDs or API data.
export function rewritePilotMallOwnedLinks(html,legacyRoot='/ekodimall'){
  const root=String(legacyRoot||'');
  if(root!=='/ekodimall')throw new Error('Mall owner prefix mismatch');
  return String(html??'').replace(
    /\b(href|src|action)=(["'])\/(?!\/|ekodimall(?:\/|[?#"']))([^"']*)\2/gi,
    (_,attribute,quote,suffix)=>`${attribute}=${quote}${root}/${suffix}${quote}`,
  );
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
    // Expose only two pre-verified, public Church info links on the short
    // landing; worship, devotion, membership, live and admin keep old routes.
    // The original /ekodichurch homepage HTML is never modified.
    if(spec.owner==='church'&&(path==='/church'||path==='/church/')){
      html=html.replaceAll('href="/ekodichurch/notices/"','href="/church/notices/"')
        .replaceAll('href="/ekodichurch/schedule/"','href="/church/schedule/"');
    }
    if(spec.owner==='mall')html=rewritePilotMallOwnedLinks(html,spec.legacyRoot);
    // A root promoted to its short canonical address serves that address as its
    // own canonical even while the origin is still pinned to the legacy path:
    // rewrite the origin's absolute legacy URLs (canonical, og:url/og:image,
    // sitemap) to the short root. Scoped to the ekodi.kr legacy prefix only, so
    // it never touches emails, relative assets, JS or another brand.
    if(spec.indexable)
      html=html.replaceAll('https://ekodi.kr'+spec.legacyRoot,'https://ekodi.kr/'+spec.owner);
    // Public Church notices/schedule documents already use root-absolute
    // /ekodichurch CSS/JS links. Injecting <base> there would turn #top
    // into navigation back to the legacy page; preserve short-document anchors.
    if(!(spec.owner==='church'&&spec.legacyRoot.startsWith('/ekodichurch/')))
      html=html.replace(/<head(?:\s[^>]*)?>/i,head=>head+'\n<base href="'+spec.legacyRoot+'/">');
  }
  const headers=new Headers(upstream.headers);
  for(const name of ['set-cookie','content-length','content-encoding','etag','location'])headers.delete(name);
  headers.set('content-type','text/html; charset=utf-8');
  headers.set('cache-control','no-store');
  // A root promoted to its short canonical address opts in to indexing; every
  // other pilot stays noindex until its own canonical switch is proven.
  headers.set('x-robots-tag',spec.indexable?'index, follow, max-image-preview:large':'noindex, follow');
  headers.set('x-content-type-options','nosniff');
  headers.set('x-ekodi-route','brand-short-native-home-pilot');
  headers.set('x-ekodi-owner-brand',spec.owner);
  headers.set('x-ekodi-legacy-owned-root',spec.legacyRoot);
  return new Response(method==='HEAD'?null:html,{status:200,headers});
}
