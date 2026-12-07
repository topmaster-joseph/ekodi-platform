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

export async function missionPrepRoom(request,fetcher=fetch){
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
  return new Response(request.method==='HEAD'?null:html,{status:200,headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-ekodi-route':'mission-prep-room',
    'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'strict-origin-when-cross-origin','x-robots-tag':'noindex, nofollow',
    'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://ekodi.kr"
  }});
}
