// EKODI-SITE-ERROR: independent, non-personalized document fallback.
// No session, workspace, tenant, query, external assets, or redirect.
const COPY=Object.freeze({
  403:['해당 페이지에 접근할 수 없습니다.','페이지 이용 권한을 확인해 주세요.','Access unavailable'],
  404:['요청하신 페이지를 찾을 수 없습니다.','주소가 변경되었거나 현재 이용할 수 없는 페이지입니다.','Page not found'],
  410:['현재 운영하지 않는 서비스입니다.','에코디 홈에서 이용 가능한 서비스를 확인해 주세요.','Service retired'],
  429:['잠시 후 다시 이용해 주세요.','요청이 일시적으로 많아 연결을 제한하고 있습니다.','Too many requests'],
  500:['서비스 연결이 원활하지 않습니다.','잠시 후 다시 시도해 주세요.','Something went wrong'],
  502:['서비스 연결에 문제가 발생했습니다.','잠시 후 다시 시도해 주세요.','Bad gateway'],
  503:['서비스 연결이 원활하지 않습니다.','잠시 후 다시 시도해 주세요.','Service temporarily unavailable'],
  504:['서비스 응답이 지연되고 있습니다.','잠시 후 다시 시도해 주세요.','Gateway timeout'],
});
const STYLE=`*{box-sizing:border-box}html{color-scheme:light}body{margin:0;background:#f6f8f5;color:#183b34;font:16px/1.65 system-ui,sans-serif;min-height:100vh;display:grid;grid-template-rows:auto 1fr auto}header,footer{padding:24px clamp(20px,6vw,72px)}header a{color:#173d34;text-decoration:none;font-weight:800;letter-spacing:.15em;font-size:22px}main{display:grid;place-items:center;padding:24px 20px 48px}.panel{max-width:580px;width:100%;text-align:center}.art{width:150px;height:150px;margin:auto;display:grid;place-items:center;background:#e3eee7;border:1px solid #d1e3da;border-radius:50%}.eyebrow{font-size:12px;letter-spacing:.18em;color:#48695d;font-weight:700;margin:30px 0 10px}h1{font-size:clamp(26px,5vw,42px);line-height:1.35;letter-spacing:-.04em;margin:0 0 18px;overflow-wrap:break-word}p{color:#405e55;margin:0 auto 24px;max-width:420px}.actions{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}.actions a{display:inline-flex;justify-content:center;align-items:center;min-height:48px;padding:12px 25px;border-radius:10px;text-decoration:none;font-weight:650;border:1px solid #244e41;color:#244e41}.actions .home{background:#244e41;color:#fff}a:focus-visible,summary:focus-visible{outline:3px solid #b37d23;outline-offset:4px}details{margin:28px auto 0;color:#405e55;font-size:14px}summary{cursor:pointer}details p{margin:12px auto 0}footer{text-align:center;color:#4b665d;font-size:12px;border-top:1px solid #dce6df}@media(max-width:360px){.actions a{width:100%}}`;
const STYLE_HASH='sZ/mBv2vgloRXZ+Zxryvdp4AdaAZRTXHYM64w5p2xHI=';
export const SITE_ERROR_ROUTE='site-error';
export function isSiteErrorResponse(response){return response?.headers?.get('x-ekodi-route')===SITE_ERROR_ROUTE&&response.status>=400;}
export function isSiteErrorDocument(request){
  if(!['GET','HEAD'].includes(request.method))return false;
  const path=new URL(request.url).pathname;
  if(/(?:^|\/)(?:api|assets|workspace-api|_ekodi|__ekodi|admin|auth|webhooks|mcp)(?:\/|$)/i.test(path)||/\.[a-z0-9]{1,8}\/?$/i.test(path))return false;
  const dest=request.headers.get('sec-fetch-dest');if(dest&&dest!=='document'&&dest!=='iframe')return false;
  const accept=request.headers.get('accept');
  return !accept||accept.split(',').some(part=>{const [type,...params]=part.trim().toLowerCase().split(';');const q=params.find(p=>/^\s*q\s*=/.test(p));return ['text/html','application/xhtml+xml','*/*'].includes(type.trim())&&(!q||Number(q.split('=')[1])>0);});
}
export function siteErrorResponse(request,status,{retryAfter}={}){
  if(!Object.hasOwn(COPY,status)||!isSiteErrorDocument(request))return null;
  const [title,description,english]=COPY[status];
  const body=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>${title} · EKODI</title><style>${STYLE}</style></head><body><header><a href="https://ekodi.kr/" aria-label="에코디 홈">EKODI</a></header><main><section class="panel" aria-labelledby="error-title"><div class="art" aria-hidden="true"><svg width="84" height="84" viewBox="0 0 84 84" fill="none" stroke="#244e41" stroke-width="3" stroke-linecap="round"><rect x="9" y="12" width="66" height="55" rx="8"/><path d="M9 25h66M19 19h1m7 0h1m7 0h1M34 35l-8 8a8 8 0 0011 11l5-5m8-15 6-6m-8 21 8-8a8 8 0 00-11-11l-5 5M32 29l-5-5M52 55l5 5"/></svg></div><div class="eyebrow">EKODI SERVICE GUIDE</div><h1 id="error-title">${title}</h1><p>${description}</p><nav class="actions" aria-label="서비스 안내"><a class="home" href="https://ekodi.kr/">에코디 홈으로 이동</a>${status===429||status>=500?'<a href="">다시 시도</a>':''}</nav><details lang="en"><summary>English</summary><p>${english}</p></details></section></main><footer>EKODI · 함께 연결되는 세상</footer></body></html>`;
  const headers=new Headers({'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=()','content-security-policy':`default-src 'none'; style-src 'sha256-${STYLE_HASH}'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,'x-ekodi-route':SITE_ERROR_ROUTE,'content-language':'ko'});
  if([429,503].includes(status)&&typeof retryAfter==='string'&&/^\d{1,6}$/.test(retryAfter))headers.set('retry-after',retryAfter);
  return new Response(request.method==='HEAD'?null:body,{status,headers});
}
// Only the SPACE worker's explicit generic nested fallback marker is evidence
// of this unsupported route. A generic root may be a real member workspace;
// do not infer nonexistence from store-profile failure.
export function replaceUnresolvedWorkspaceService(request,response){
  if(response?.headers?.get('x-ekodi-route')!=='space-workspace-service'||response.status!==200||!String(response.headers.get('content-type')||'').includes('text/html'))return null;
  const segments=new URL(request.url).pathname.split('/').filter(Boolean);
  return segments.length>1?siteErrorResponse(request,404):null;
}

// A generic root is a private membership-resolution document, not a public site.
export function isNeutralWorkspaceResponse(response){return response?.status===200&&response.headers.get('x-ekodi-route')==='space-workspace'&&response.headers.get('x-ekodi-space-route-mode')==='member-resolution';}
