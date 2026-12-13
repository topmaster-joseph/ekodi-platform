// 청계면상인회 행사 현장 출석(QR) 페이지 on canonical ekodi.kr paths (no subdomain):
//   /cgma/checkin/?e=<행사코드>   정회원 출석(공개, 명단 대조는 서버)
//   /cgma/checkin/admin/          행사 만들기·QR·출석 현황(관리자, 권한은 서버가 확인)
// Static page + script only; all data goes through the Storage Control API (/storage/api/control/storage/google/cgma-checkin).
const PREFIX='/cgma/checkin';
const ROUTE='cgma-checkin';
const CSP="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const DOCUMENTS=new Map([[PREFIX+'/','public'],[PREFIX+'/admin/','admin']]);
const SCRIPTS=new Set([PREFIX+'/app.js',PREFIX+'/admin/app.js',PREFIX+'/admin/qr.js']);
export function isCgmaCheckinPath(pathname){
  return pathname===PREFIX||String(pathname||'').startsWith(PREFIX+'/');
}
function policyResponse(status,message,extra={}){
  return new Response(message,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':ROUTE,'x-robots-tag':'noindex, nofollow',...extra}});
}
export async function routeCgmaCheckin(request,env){
  const url=new URL(request.url);
  if(!isCgmaCheckinPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return policyResponse(405,'Method Not Allowed',{allow:'GET, HEAD'});
  for(const base of [PREFIX,PREFIX+'/admin']){
    if(url.pathname===base||url.pathname===base+'/index.html'){
      const target=new URL(request.url);target.pathname=base+'/';
      return policyResponse(308,null,{location:target.toString()});
    }
  }
  const kind=DOCUMENTS.get(url.pathname);
  const isScript=SCRIPTS.has(url.pathname);
  if(!kind&&!isScript)return policyResponse(404,'Not Found');
  if(!env?.ASSETS?.fetch)return policyResponse(503,'Check-in page unavailable');
  let asset;
  // Conditional headers are stripped: a 304 from the asset binding must not become a 503 here.
  try{asset=await env.ASSETS.fetch(new Request(url.toString(),{method:request.method}))}catch{return policyResponse(503,'Check-in page unavailable')}
  if(asset.status!==200)return policyResponse(503,'Check-in page unavailable');
  const mime=String(asset.headers.get('content-type')||'').toLowerCase();
  if(kind?!mime.includes('text/html'):!mime.includes('javascript'))return policyResponse(503,'Check-in asset type unavailable');
  const response=new Response(asset.body,asset);
  response.headers.set('cache-control',kind?'no-store':'public, max-age=300');
  response.headers.set('x-content-type-options','nosniff');
  response.headers.set('x-ekodi-route',ROUTE);
  response.headers.set('x-ekodi-workspace','cgma');
  response.headers.set('referrer-policy','no-referrer');
  response.headers.set('x-robots-tag','noindex, nofollow');
  // 관리 화면은 상인회 마이페이지 탭(같은 출처 프레임)에 들어갈 수 있다. 공개 출석 화면은 프레임 금지 그대로.
  if(kind==='admin'){response.headers.set('content-security-policy',CSP.replace("frame-ancestors 'none'","frame-ancestors 'self'"));response.headers.set('x-frame-options','SAMEORIGIN')}
  else if(kind)response.headers.set('content-security-policy',CSP);
  return response;
}
