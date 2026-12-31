// 청계면상인회 마이페이지(2026-12-13 회장 결정): 상인회 업무 메뉴(전용메뉴)는 관리자 화면이 아니라
// 상인회 사이트 안의 마이페이지 ekodi.kr/cgma/my/ 에서 탭으로 연다. 관리자 화면(/cgma/admin)에는 공통메뉴만 남는다.
//  - /cgma/my/            마이페이지(정적 화면 + 스크립트). 메뉴 목록은 서버(site-chrome/access)가 로그인 계정의 권한으로 계산한다.
//  - /cgma/admin/<전용키>  → 308 /cgma/my/?tab=<전용키>   (예전 주소·즐겨찾기 호환)
//  - /cgma/admin/<전용키>?embed=my  마이페이지 탭 안 같은 출처 프레임용(관리자 머리·왼쪽 메뉴 없이 본문만)
import { isPass, routePass } from './cgma-pass.js';
import { siteDedicatedKeys, WORKSPACE_ADMIN_MY_GROUPS } from './site-member-menu.js';
const PREFIX='/cgma/my';
const ROUTE='cgma-my';
// 머리·바닥은 상인회 사용자 화면과 같은 파일(/cgma/*.css, /cgma/site-shell.js)을 쓰므로 같은 출처만 허용한다.
// 통합 로그인 복귀(#ekodi_token) 처리를 위해 중앙 인증(Supabase) 주소 하나만 연결을 연다.
const CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
// 회의록 영수증·사진 첨부 화면(공통 모듈 ledger-evidence-ui.js 의 사본, build.mjs). cgma.or.kr 에서도 같은 경로로 열리도록 이 경로 아래 둔다.
const SCRIPTS=Object.freeze([PREFIX+'/app.js',PREFIX+'/evidence.js']);
// 관리자 화면 탐색이 마이페이지로 넘기는 상인회 전용 화면 키(site-member-menu 의 cgma 그룹 + 예전 키).
export const CGMA_DEDICATED_ADMIN_KEYS=Object.freeze([...new Set([...siteDedicatedKeys('cgma'),'applications'])]);
// 공통메뉴지만 마이페이지 탭 프레임으로도 여는 화면(프레임이 아니면 기존 관리자 화면 그대로).
// 2026-12-20: 사이트관리 「사이트 운영」 줄의 서비스 설정·관리자·권한도 마이페이지 프레임에서는 본문만.
// (운영 홈은 넣지 않는다 — 마이페이지 사이트관리와 겹치고, 안의 「열기」가 /cgma/my/ 라 프레임 안에 마이페이지가 겹쳐 열린다.)
// 2026-12-25: 사이트관리에 보이는 공통 화면은 모두 본문만 연다(채널관리·문서함 등에 관리자 왼쪽 메뉴와 제목이 한 번 더 나오던 문제).
export const CGMA_EMBED_COMMON_KEYS=Object.freeze([...new Set(WORKSPACE_ADMIN_MY_GROUPS.flatMap(g=>g.items.map(i=>i.key)))].filter(k=>k!=='overview'&&!siteDedicatedKeys('cgma').includes(k)));
export function isCgmaMyPath(pathname){return isPass(pathname)||pathname===PREFIX||String(pathname||'').startsWith(PREFIX+'/')}
function headers(extra={}){return {'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':ROUTE,'x-robots-tag':'noindex, nofollow',...extra}}
export async function routeCgmaMy(request,env,ctx){
  const url=new URL(request.url);
  if(isPass(url.pathname))return routePass(request,env,ctx);
  if(!isCgmaMyPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response('Method Not Allowed',{status:405,headers:headers({allow:'GET, HEAD'})});
  if(url.pathname===PREFIX||url.pathname===PREFIX+'/index.html'){const t=new URL(request.url);t.pathname=PREFIX+'/';return new Response(null,{status:308,headers:headers({location:t.toString()})})}
  const isPage=url.pathname===PREFIX+'/',isScript=SCRIPTS.includes(url.pathname);
  if(!isPage&&!isScript)return new Response('Not Found',{status:404,headers:headers()});
  if(!env?.ASSETS?.fetch)return new Response('My page unavailable',{status:503,headers:headers()});
  let asset;try{asset=await env.ASSETS.fetch(new Request(url.toString(),{method:request.method}))}catch{return new Response('My page unavailable',{status:503,headers:headers()})}
  if(asset.status!==200)return new Response('My page unavailable',{status:503,headers:headers()});
  const mime=String(asset.headers.get('content-type')||'').toLowerCase();
  if(isPage?!mime.includes('text/html'):!mime.includes('javascript'))return new Response('My page asset type unavailable',{status:503,headers:headers()});
  const response=new Response(asset.body,asset);
  for(const [k,v] of Object.entries(headers({'cache-control':isPage?'no-store':'public, max-age=300','x-ekodi-workspace':'cgma','referrer-policy':'same-origin'})))response.headers.set(k,v);
  // 마이페이지가 자체 탭 메뉴를 그리므로 공통 「내 전용메뉴」 주입은 건너뛴다(중복 방지).
  if(isPage){response.headers.set('content-security-policy',CSP);response.headers.set('x-ekodi-site-member-menu','v1');response.headers.set('x-frame-options','DENY')}
  return response;
}
// 상인회 관문(cgma-root-gateway)은 /cgma/admin 응답 중 x-ekodi-route: workspace-admin 만 통과시키므로 이동 응답도 같은 표시를 단다.
// /cgma/admin/<전용키>: 프레임(embed=my)이 아니면 마이페이지 탭으로 넘긴다. 그 외 경로는 null(기존 관리자 화면 그대로).
export function cgmaAdminHandoff(url){
  const m=/^\/cgma\/admin\/([a-z0-9-]+)\/?$/i.exec(url.pathname);
  if(!m)return null;
  const key=m[1].toLowerCase();
  // 2026-12-19 회장 요청: 공통메뉴 「서비스설정」도 마이페이지 사이트관리 탭 프레임(embed=my)에서는 오른쪽 본문만 보인다.
  if(CGMA_EMBED_COMMON_KEYS.includes(key))return url.searchParams.get('embed')==='my'?{embed:true,key}:null;
  if(!CGMA_DEDICATED_ADMIN_KEYS.includes(key))return null;
  if(url.searchParams.get('embed')==='my')return {embed:true,key};
  const target=new URL(url.toString());target.pathname=PREFIX+'/';target.search='';target.searchParams.set('tab',key==='applications'?'member':key);
  return {embed:false,key,response:new Response(null,{status:308,headers:headers({location:target.pathname+target.search,'x-ekodi-route':'workspace-admin'})})};
}
