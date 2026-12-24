/**
 * Strictly verify the emitted source against the known live HTML transformations.
 * Never silently normalize unknown content: every removed fragment belongs to a
 * specific, already-audited first-party or Cloudflare edge transformation.
 */
import { verificationMetaTags } from '../search-engine-verification.js';
import { linkPreviewTags } from '../link-preview-guarantee.js';

const origins=new Set(['https://ekodi.kr/seonammedi','https://seonammedi.kr']);
const adminExtension='<link rel="stylesheet" href="/site-publication-admin.css" data-ekodi-site-publication-admin-style><script src="/site-publication-admin.js" defer data-ekodi-site-publication-admin data-site-id="seonammedi"></script>';
const cfBeacon=/\n<script type="module" src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\/[a-zA-Z0-9]+" integrity="sha512-[a-zA-Z0-9+/=]+" data-cf-beacon='([^']+)' crossorigin="anonymous"><\/script>(?=\n<\/body>)/g;

// Cloudflare Bot Management / Bot Fight Mode "JavaScript detections" injects one
// inline script before </body> that loads a same-origin /cdn-cgi challenge script.
// Recognize only that exact shape: hex ray id, base64 token, same-origin jsd path,
// no external URL, no nested markup. Anything else stays a mismatch.
const cfJsd=/<script>window\.__CF\$cv\$params=\{r:'([0-9a-f]{16})',t:'([A-Za-z0-9+\/=]+)'((?:,[a-z]{1,8}:(?:'[A-Za-z0-9+\/=_.\-]*'|\d{1,6}))*)\};([^<]*)<\/script>(?=(?:\n?<script type="module" src="https:\/\/static\.cloudflareinsights\.com\/|<\/body>))/g;
// Cloudflare serves either the classic jsd loader or the newer precursor loader.
// The loader body is fixed edge code; only __CF$cv$params varies per request.
// Accept exactly these audited bodies (optionally with Cloudflare's CSP nonce).
// A body that merely *mentions* a jsd path is not trusted: arbitrary same-origin
// or protocol-relative script would otherwise be stripped as "Cloudflare".
// New Cloudflare templates fail closed with a diagnostic fragment for audit.
const CF_NONCE="(?:[a-z]\\.nonce='[A-Za-z0-9+\\/=]{0,128}';)?";
const CF_LOADER_BODIES=[
  new RegExp("^var a=document\\.createElement\\('script'\\);"+CF_NONCE.replace('[a-z]','a')+"a\\.src='\\/cdn-cgi\\/challenge-platform\\/scripts\\/jsd\\/main\\.js';document\\.getElementsByTagName\\('head'\\)\\[0\\]\\.appendChild\\(a\\);$"),
  new RegExp("^\\(function\\(\\)\\{if\\(!document\\.body\\)return;var s=document\\.createElement\\('script'\\);"+CF_NONCE.replace('[a-z]','s')+"s\\.src='\\/cdn-cgi\\/challenge-platform\\/scripts\\/precursor\\/main\\.js';document\\.head\\.appendChild\\(s\\);\\}\\)\\(\\);$"),
  // Verified owner read-only Cloudflare 2026-10-29 origin-aware precursor
  // loader. Only 16 lower-case hex ray query, first-party path, exact code.
  new RegExp(String.raw`^\(function\(\)\{if\(!document\.body\)return;var l=window\.location,o;try\{o=new URL\(l\.origin\)\.origin\}catch\(e\)\{try\{o=new URL\(new URL\(l\.href\)\.origin\)\.origin\}catch\(e\)\{o=''\}\}var u='\/cdn-cgi\/challenge-platform\/scripts\/precursor\/main\.js\?ray=[0-9a-f]{16}',s=document\.createElement\('script'\);s\.src=o\?new URL\(u,o\)\.href:u;document\.head\.appendChild\(s\);\}\)\(\);$`),
];

function stripCloudflareJsDetections(html){
  let count=0;
  const out=String(html).replace(cfJsd,(_m,_ray,_token,_extra,body)=>{
    count++;
    if(!CF_LOADER_BODIES.some(re=>re.test(body))){
      throw new Error('untrusted_cloudflare_js_detection_injection');
    }
    // Cloudflare inserts the tag verbatim immediately before </body>; remove only the tag.
    return '';
  });
  if(count>1)throw new Error('multiple_cloudflare_js_detection_injections');
  if(out.includes('__CF$cv$params')||out.includes('/cdn-cgi/challenge-platform/')){
    // Diagnostic fragment (public Cloudflare markup only) so the shape can be audited.
    const at=Math.max(0,Math.min(...['<script>window.__CF$cv$params','__CF$cv$params','/cdn-cgi/challenge-platform/'].map(m=>out.indexOf(m)).filter(i=>i>=0))-80);
    throw new Error('unrecognized_cloudflare_js_detection_injection fragment='+JSON.stringify(out.slice(at,at+900)));
  }
  return {html:out,count};
}

// Platform-wide first-party additions (2026-12): each is removed only as this exact text, at this exact place.
const siteMenuClose='<script src="https://ekodi.kr/shell/site-menu-close.js" defer data-ekodi-site-menu-close="v1"></script>';
const siteAiDesk='<link rel="stylesheet" href="/site-ai-desk.css" data-ekodi-site-ai-desk-style><script src="/site-ai-desk.js" defer data-ekodi-site-ai-desk data-site-key="seonammedi"></script>';
const contentGuardHead=/<link rel="stylesheet" href="\/__ekodi\/content-guard\.css\?v=(v\d+)" data-ekodi-content-guard-style="\1"><script src="\/__ekodi\/content-guard\.js\?v=\1" defer data-ekodi-content-guard="\1" data-ekodi-trace="([0-9A-F]{12})"><\/script>(?=\s*<\/head>)/;

// EKODI-LINK-PREVIEW-001 adds the missing Open Graph tags right before </head>. Rebuild that string from the
// published page with the same function and remove only an exact match.
function stripLinkPreview(html,published,page){
  if(!published)return html;
  const head=String(published).match(/<head\b[^>]*>[\s\S]*?<\/head\s*>/i)?.[0]||'';
  const found={properties:new Set(),title:head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'',description:'',canonical:head.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]*)"/i)?.[1]||''};
  for(const tag of head.match(/<meta\b[^>]*>/gi)||[]){
    const key=(tag.match(/\b(?:property|name)="([^"]+)"/i)?.[1]||'').toLowerCase();
    if(key.startsWith('og:')||key.startsWith('twitter:'))found.properties.add(key);
    if(key==='description'&&!found.description)found.description=tag.match(/\bcontent="([^"]*)"/i)?.[1]||'';
  }
  const path=page.replace(/index\.html$/,'');
  for(const url of ['https://ekodi.kr/seonammedi/'+path,'https://seonammedi.kr/'+path]){
    const exact=linkPreviewTags(found,url);
    for(const tags of [exact,exact.replaceAll('https://ekodi.kr/seonammedi/','https://seonammedi.kr/')]){
      if(tags&&html.split(tags+'</head>').length===2)return html.replace(tags+'</head>','</head>');
    }
  }
  return html;
}

function assertOrigin(origin){
  if(!origins.has(origin))throw new Error('unexpected_seonammedi_html_verification_origin');
}

export function expectedSeonamMediHtmlAtOrigin(sourceHtml,origin){
  assertOrigin(origin);
  if(origin!=='https://seonammedi.kr')return String(sourceHtml);
  // Only HTML src/href attributes are rewritten by the independent domain gateway.
  // Preserve OG URLs, text, scripts and every other byte.
  return String(sourceHtml).replace(/((?:href|src)=["'])\/seonammedi\//g,'$1/');
}

/**
 * Reproduce only the registered English customer gateway's first-party host
 * projection (HOST-PRESERVING-LINKS-20261105) for strict published-byte proof.
 * Never use it to mask unknown HTML or a new third-party host.
 */
export function projectedSeonamMediPublishedHtmlForProof(sourceHtml,origin){
  assertOrigin(origin);
  const html=String(sourceHtml);
  if(origin!=='https://seonammedi.kr')return html;
  return html
    .replaceAll('https://ekodi.kr/seonammedi/','https://seonammedi.kr/')
    .replaceAll('https://ekodi.kr/seonammedi','https://seonammedi.kr')
    .replace(/https:\/\/xn--3e0b8b58jw4co4mnpll3k\.kr(?=[\/"'<\s?#]|$)/gi,'https://seonammedi.kr');
}

export function normalizeSeonamMediLiveHtml(rawHtml,{origin,page,published=''}){
  assertOrigin(origin);
  const pageName=String(page||'');
  if(!['index.html','admin/index.html','finance/index.html','notices/index.html'].includes(pageName)){
    throw new Error('unexpected_seonammedi_html_verification_page');
  }
  const jsd=stripCloudflareJsDetections(rawHtml);
  let beacons=0;
  let html=jsd.html.replace(cfBeacon,(_markup,meta)=>{
    beacons++;
    let decoded={};
    try{decoded=JSON.parse(meta)}catch{throw new Error('untrusted_cloudflare_beacon_metadata')}
    if(!/^[a-f0-9]{32}$/.test(String(decoded.token||''))||
       !/^\d{4}\.\d{2}\.\d{1,2}$/.test(String(decoded.version||''))){
      throw new Error('untrusted_cloudflare_beacon_metadata');
    }
    return '';
  });
  if(beacons>1)throw new Error('multiple_cloudflare_beacon_injections');
  if(html.includes('static.cloudflareinsights.com'))throw new Error('unrecognized_cloudflare_beacon_injection');

  // SEARCH-REGISTER-001: the customer-domain gateway inserts the exact registered
  // search-engine ownership tags right after <head>. Remove only that exact
  // string at that exact position on the customer origin; anything else fails.
  if(origin==='https://seonammedi.kr'){
    const tags=verificationMetaTags('seonammedi.kr');
    if(tags){
      const head=html.match(/<head\b[^>]*>/i);
      if(!head)throw new Error('seonammedi_live_html_head_missing');
      const at=head.index+head[0].length;
      if(html.slice(at,at+tags.length)===tags)html=html.slice(0,at)+html.slice(at+tags.length);
    }
    if(/(?:google|naver)-site-verification/.test(html))throw new Error('unexpected_search_verification_injection');
  }

  if(html.split(siteMenuClose).length>2)throw new Error('multiple_site_menu_close_injections');
  html=html.replace(new RegExp(siteMenuClose.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=\\s*<\\/body>)'),'');
  if(pageName==='admin/index.html'){
    const guard=html.match(contentGuardHead);
    if(guard){
      const mark=` data-ekodi-content-guard="${guard[1]}" data-ekodi-trace="${guard[2]}"`;
      const root=html.match(/<html\b[^>]*>/i)?.[0]||'';
      if(!root.includes(mark))throw new Error('content_guard_root_mark_mismatch');
      html=html.replace(root,root.replace(mark,'')).replace(guard[0],'');
    }
    if(html.split(siteAiDesk).length>2)throw new Error('multiple_site_ai_desk_injections');
    html=html.replace(adminExtension+siteAiDesk,adminExtension);
    const count=html.split(adminExtension).length-1;
    if(count!==1)throw new Error('seonammedi_admin_publication_extension_contract_mismatch');
    html=html.replace(adminExtension,'');
  }else if(html.includes('data-ekodi-site-publication-admin-style')){
    throw new Error('unexpected_site_publication_injection_outside_admin');
  }
  html=stripLinkPreview(html,published,pageName);
  return Object.freeze({html,beacons,jsDetections:jsd.count,adminExtensionRemoved:pageName==='admin/index.html'});
}
