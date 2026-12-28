/**
 * CLOSED-STORE-HOLD-001 (2026-12-28 소유자 지시): 문 닫은 매장의 홈페이지를 비공개로 닫는다.
 *
 * 화면만 닫고 점포·메뉴·주문·회계 자료는 그대로 둔다. 다시 열려면 아래 목록에서 매장을 뺀다.
 * 관리자 화면(/admin·/live/admin)과 로그인 기반 마케팅 도구(/marketing)는 기존 권한 검사를 그대로 따른다.
 */
export const CLOSED_STORE_ROOTS=Object.freeze(['/jadam','/yogurt']);
const STAFF_SURFACES=Object.freeze(['/admin','/marketing','/live/admin']);
const under=(path,root)=>path===root||path.startsWith(root+'/');

export function isClosedStorePublicPath(pathname){
  const path=(String(pathname||'/').split(/[?#]/)[0].replace(/\/{2,}/g,'/').replace(/\/+$/,'')||'/').toLowerCase();
  const root=CLOSED_STORE_ROOTS.find(item=>under(path,item));
  return Boolean(root)&&!STAFF_SURFACES.some(surface=>under(path,root+surface));
}

export function closedStoreHoldResponse(request){
  if(!isClosedStorePublicPath(new URL(request.url).pathname))return null;
  const body='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive,nosnippet"><title>매장 홈페이지 비공개 | EKODI</title></head><body><main style="max-width:660px;margin:12vh auto;padding:24px;font:16px/1.7 system-ui,sans-serif;color:#1e3c31"><h1>매장 홈페이지 비공개</h1><p>이 매장의 홈페이지는 더 이상 공개하지 않습니다.</p><p><a href="https://ekodi.kr/" style="color:#105b45">에코디 홈으로 가기</a></p></main></body></html>';
  return new Response(String(request.method||'GET').toUpperCase()==='HEAD'?null:body,{status:404,headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'private, no-store, max-age=0',
    'x-robots-tag':'noindex, nofollow, noarchive, nosnippet','x-content-type-options':'nosniff','x-ekodi-route':'closed-store-hold',
  }});
}
