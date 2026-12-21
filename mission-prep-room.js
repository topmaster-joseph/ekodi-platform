// 에코디선교회 모임준비실 (2026-12-07)
// 교회 예배준비실과 같은 준비 콘솔(ekodi-church Pages /mypage/)을 선교회 주소에서 엽니다.
// 콘솔은 경로(/ekodimission/)를 보고 선교회 권한(site_key mission)·토요모임만 다룹니다.
// 저장 권한은 데이터베이스 규칙(mission tenant_admin → saturday 행)만이 지킵니다.
export const MISSION_PREP_PATH='/ekodimission/prep/';
const CONSOLE_ORIGIN='https://ekodi-church.pages.dev/mypage/';

export function missionPrepRedirect(pathname){
  const path=String(pathname||'');
  // 예전 관리자 토요모임 화면과 다른 표기 주소는 모임준비실 한 곳으로 모읍니다.
  if(/^\/(?:ekodimission|mission)\/admin\/saturday\/?$/i.test(path)||/^\/ekodimission\/prep$/i.test(path)||/^\/mission\/prep\/?$/i.test(path)){
    return new Response(null,{status:302,headers:{location:MISSION_PREP_PATH,'cache-control':'no-store'}});
  }
  return null;
}
export function isMissionPrepPath(pathname){return /^\/ekodimission\/prep\/(?:index\.html)?$/i.test(String(pathname||''))}

export const MISSION_PREP_EMBED_CSS='body>header.topbar,.console-head,#prepRoomSwitch,.prep-room-switch{display:none!important}body{background:transparent!important}main.wrap{padding-top:8px!important;margin-top:0!important}';
export const MISSION_PREP_HUB='/ekodimission/my/?tab=site&admin=saturday';
export function isMissionPrepStandalone(request){try{return new URL(request.url).searchParams.has('standalone')}catch{return false}}
export function isMissionPrepEmbed(request){try{return new URL(request.url).searchParams.get('embed')==='my'}catch{return false}}
export async function missionPrepRoom(request,fetcher=fetch){
  // SITE-ADMIN-UNIFY-001 (2026-12-21 소유자 지시): 모임준비실을 따로 열지 않는다 — 옛 주소로 들어오면 선교회 「사이트관리 › 토요모임」으로
  // 보낸다(그 화면은 선교회 메뉴만 있고 위쪽에 플랫폼관리 탭이 있다). ?standalone 은 비상용으로 그대로 연다(교회 예배준비실과 같은 규칙).
  if(!isMissionPrepEmbed(request)&&!isMissionPrepStandalone(request))return new Response(null,{status:302,headers:{location:MISSION_PREP_HUB,'cache-control':'no-store','x-ekodi-route':'mission-prep-room'}});
  let html='';
  try{
    const upstream=await fetcher(CONSOLE_ORIGIN,{headers:{accept:'text/html'},cf:{cacheTtl:0}});
    if(!upstream.ok)throw new Error('console_'+upstream.status);
    html=await upstream.text();
  }catch{
    return new Response('<!doctype html><meta charset="utf-8"><title>모임준비실 점검 중</title><p>에코디선교회 모임준비실을 잠시 불러올 수 없습니다. 잠시 후 다시 열어 주세요.</p>',{status:503,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','retry-after':'30'}});
  }
  if(!/\/ekodichurch\/mypage\/app\.js/.test(html))return new Response('Mission prep console unavailable',{status:503,headers:{'cache-control':'no-store'}});
  html=html
    .replace(/<title>[^<]*<\/title>/,'<title>에코디선교회 모임준비실 · 토요모임 순서지·PPT</title>')
    .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="에코디선교회 모임준비실 · 토요모임 순서지·PPT 준비와 최종 검토"><meta name="robots" content="noindex,nofollow">');
  // SITE-ADMIN-HUB-FLAT-002 (2026-12-20 소유자 지시): 선교회 마이페이지 「사이트관리 › 토요모임」은 이 화면을 같은 출처
  // 프레임(?embed=my)으로 바로 아래에 연다. 그때는 준비실 머리글·제목·교회 예배준비실 바로가기를 숨기고 토요모임 내용만 보인다.
  const embed=isMissionPrepEmbed(request);
  if(embed)html=html.replace('</head>','<style data-ekodi-mission-prep-embed>'+MISSION_PREP_EMBED_CSS+'</style></head>');
  return new Response(request.method==='HEAD'?null:html,{status:200,headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-ekodi-route':'mission-prep-room',
    'x-content-type-options':'nosniff','x-frame-options':embed?'SAMEORIGIN':'DENY','referrer-policy':'strict-origin-when-cross-origin','x-robots-tag':'noindex, nofollow',
    'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors "+(embed?"'self'":"'none'")+"; base-uri 'self'; form-action 'self' https://ekodi.kr"
  }});
}

// 에코디선교회 찬양 담당자 입력 (EKODI-PRAISE-COLLAB-001, 2026-12-14)
// 교회와 같은 찬양 입력 화면(ekodi-church Pages /praise/)을 선교회 주소에서 엽니다.
// 화면은 링크 토큰(#t=)으로 어느 모임인지 알고, 저장 권한은 데이터베이스 함수만이 지킵니다.
export const MISSION_PRAISE_PATH='/ekodimission/praise/';
const PRAISE_ORIGIN='https://ekodi-church.pages.dev/praise/';
export function isMissionPraisePath(pathname){return /^\/ekodimission\/praise\/(?:index\.html)?$/i.test(String(pathname||''))}
export async function missionPraisePage(request,fetcher=fetch){
  let html='';
  try{
    const upstream=await fetcher(PRAISE_ORIGIN,{headers:{accept:'text/html'},cf:{cacheTtl:0}});
    if(!upstream.ok)throw new Error('praise_'+upstream.status);
    html=await upstream.text();
  }catch{
    return new Response('<!doctype html><meta charset="utf-8"><title>찬양 입력 점검 중</title><p>찬양 입력 화면을 잠시 불러올 수 없습니다. 잠시 후 다시 열어 주세요.</p>',{status:503,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','retry-after':'30'}});
  }
  if(!/\/ekodichurch\/praise\/app\.js/.test(html))return new Response('Mission praise page unavailable',{status:503,headers:{'cache-control':'no-store'}});
  html=html.replace(/<title>[^<]*<\/title>/,'<title>찬양 순서 입력 · 에코디선교회 토요모임</title>');
  return new Response(request.method==='HEAD'?null:html,{status:200,headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-ekodi-route':'mission-praise',
    'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow',
    'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"
  }});
}
