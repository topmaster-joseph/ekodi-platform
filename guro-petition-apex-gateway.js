// Explicit, method-preserving gateway for the petition workspace.
// Never inject shared shell/discovery HTML into private responses or strict CSP pages.
const paths=new Set(['/guro','/guro/','/guro/api/petition','/guro/manage','/guro/manage/login','/guro/api/manage/list','/guro/manage/names','/guro/manage/roster','/guro/manage/review','/guro/api/admin-invite','/guro/api/admin-invite/accept','/guro/api/my/claim','/guro/api/my','/guro/api/my/prefill','/guro/my','/guro/invite','/guro/api/signers']);
const cartoon=/^\/guro\/cartoon\/(0\d|1[0-3])\.webp$/;
const safeHeaders={'cache-control':'private, no-store','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
const STYLE='*{box-sizing:border-box}body{margin:0;background:#f4f7f4;color:#183d33;font:16px/1.7 system-ui,sans-serif;overflow-wrap:break-word;word-break:keep-all}header,footer{background:#173f36;color:#fff;padding:18px 20px}main,.wrap{max-width:800px;margin:auto}main{padding:26px 16px 44px}h1{font-size:clamp(25px,5vw,38px);line-height:1.35;margin:12px 0}h2{font-size:21px;margin:0 0 10px}nav{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0}nav a{flex:1;min-width:100px;text-align:center;border:1px solid #8aa99a;padding:12px 6px;border-radius:9px;text-decoration:none;color:#173f36;background:#fff}section{border:1px solid #d4e0d8;background:#fff;border-radius:12px;padding:20px;margin:14px 0}.notice{padding:14px;background:#e9f0eb;border-left:4px solid #17634f}footer{font-size:13px;text-align:center}p{margin:8px 0}';
const HOME='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>구로마을 주민 공동 탄원</title><style>'+STYLE+'</style></head><body><header><div class="wrap">구로마을 주민 공동 탄원</div></header><main><h1>구로마을 악취 피해 해결을 위한 주민 공동 탄원</h1><p>주민의 생활환경 개선과 공동 탄원 활동을 위한 안내 공간입니다.</p><nav aria-label="주요 안내"><a href="#overview">내용 개요</a><a href="#petition">탄원서 취지</a><a href="#sign">연명부 작성</a></nav><section id="overview"><h2>내용 개요</h2><p>구로마을 주민들의 악취 피해 해결과 생활환경 개선을 위한 공동 활동을 안내합니다.</p></section><section id="petition"><h2>탄원서 취지</h2><p>주민들의 의견을 모아 관련 기관에 사실 확인과 적절한 조치를 요청하기 위한 공동 탄원입니다. 최종 탄원 문안은 확인 후 안내합니다.</p></section><section id="sign"><h2>연명부 작성</h2><p class="notice"><strong>온라인 접수 준비 중</strong><br>개인정보 보호 설정과 운영 권한 확인이 완료된 후 직접 서명 및 제출 기능을 제공합니다. 현재 화면에서는 개인정보를 입력하거나 제출할 수 없습니다.</p></section></main><footer>구로마을 주민 공동 탄원 안내</footer></body></html>';
async function infoPage(request){
 const hash=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(STYLE)))));
 return new Response(request.method==='HEAD'?null:HOME,{status:200,headers:{...safeHeaders,'content-type':'text/html; charset=utf-8','x-ekodi-route':'guro-petition-information','x-ekodi-intake':'disabled','x-frame-options':'DENY','content-security-policy':"default-src 'none'; style-src 'sha256-"+hash+"'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"}});
}
export async function routeGuroApex(request,env){
 const url=new URL(request.url);
 if(url.hostname!=='ekodi.kr'||!/^\/guro(?:\/|$)/.test(url.pathname))return null;
 const root=url.pathname==='/guro'||url.pathname==='/guro/';
 const readOnly=['GET','HEAD'].includes(request.method);
 // ADMIN-SITE-SCOPED-001: the site admin address /guro/admin opens this site's own admin (/guro/manage).
 if(url.pathname==='/guro/admin'||url.pathname==='/guro/admin/')return new Response(null,{status:307,headers:{...safeHeaders,location:'/guro/manage'}});
 if(!paths.has(url.pathname)&&!cartoon.test(url.pathname))return new Response('구로마을 페이지를 찾을 수 없습니다.',{status:404,headers:{...safeHeaders,'content-type':'text/plain; charset=utf-8'}});
 if(root&&!readOnly)return new Response(null,{status:405,headers:{...safeHeaders,allow:'GET, HEAD'}});
 const unavailable=()=>root&&readOnly?infoPage(request):new Response('구로마을 온라인 접수 준비 중입니다.',{status:503,headers:{...safeHeaders,'content-type':'text/plain; charset=utf-8'}});
 if(!env?.SPACE?.fetch)return unavailable();
 try{
  const upstream=await env.SPACE.fetch(request);
  if(upstream.headers.get('x-ekodi-route')!=='guro-petition-runtime')return unavailable();
  if(cartoon.test(url.pathname)){if(!readOnly||upstream.status!==200)return unavailable();const h=new Headers(upstream.headers);h.set('x-ekodi-workspace-gateway','space-service-binding');return new Response(upstream.body,{status:200,headers:h})}
  if(upstream.status>=300&&upstream.status<400)return unavailable();
  if(root&&(upstream.status!==200||!(upstream.headers.get('content-type')||'').includes('text/html')))return unavailable();
  const headers=new Headers(upstream.headers);
  for(const [name,value] of Object.entries(safeHeaders))headers.set(name,value);
  headers.set('x-ekodi-workspace-gateway','space-service-binding');
  return new Response(upstream.body,{status:upstream.status,headers});
 }catch{return unavailable()}
}
