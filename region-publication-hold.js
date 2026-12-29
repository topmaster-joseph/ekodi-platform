/**
 * Cheonggye regional publication policy.
 *
 * 2026-12-29 owner decision: 청계잇다(/cgconnect) and 청계패스(/cgpass) are public.
 * This replaces the region-wide hold kept until then. 국민의숲(가칭) stays private
 * under the owner's separate decision of 2026-12-28: its page, public scripts and
 * anonymous read APIs answer 404 while admin access and records are unchanged.
 *
 * Set CHEONGGYE_PUBLICATION_HOLD back to true to withhold the whole region again.
 * A database/publication-dashboard toggle cannot open what is listed here.
 */
export const CHEONGGYE_PUBLICATION_HOLD=false;
export const CHEONGGYE_PRIVATE_ROOTS=Object.freeze(['/cgconnect/forest','/cheonggye/forest']);
const PRIVATE_ASSETS=new Set(['/cgconnect/local-region-forest-public.js','/cgconnect/local-region-forest-leaflet.js','/cgconnect/local-region-forest-leaflet.css']);

const ADMIN_CLIENT_ASSETS=new Set([
  '/cgconnect/local-region-admin-auth.js',
  '/cgconnect/local-region-access-admin.js',
  '/cgconnect/local-region-operations-admin.js',
  '/cgconnect/local-region-module-admin.js',
  '/cgconnect/local-region-forest-admin.js',
  '/cgconnect/local-region-forest-cadastre-frame',
  '/cgconnect/local-region-forest-cadastre-frame.js',
  '/cgconnect/cheonggyepass-vendor-intake-ui.js',
]);

function cleanPath(pathname){
  const path=String(pathname||'/').split(/[?#]/)[0].replace(/\/+$/,'').toLowerCase();
  return path||'/';
}
function under(path,root){return path===root||path.startsWith(root+'/');}

export function isCheonggyeUnreleasedPublicPath(pathname){
  const path=cleanPath(pathname);
  if(ADMIN_CLIENT_ASSETS.has(path))return false;
  if(PRIVATE_ASSETS.has(path)||CHEONGGYE_PRIVATE_ROOTS.some(root=>under(path,root)))return true;
  if(!CHEONGGYE_PUBLICATION_HOLD)return false;
  if(under(path,'/cgconnect/admin')||under(path,'/cgpass/admin')||under(path,'/cheonggyepass/admin'))return false;
  return under(path,'/cgconnect')||under(path,'/cgpass')||under(path,'/cheonggyepass');
}

/** Only previously anonymous, public-read ledger endpoints are withheld.
 * Authenticated admin reads and writes keep their existing ownership gates.
 */
export function isCheonggyeUnreleasedPublicApi(pathname,method='GET'){
  if(String(method).toUpperCase()!=='GET')return false;
  const path=cleanPath(pathname);
  if(/^\/api\/local-operations\/cheonggye\/projects\/forest(?:\/parcels)?$/.test(path))return true;
  if(!CHEONGGYE_PUBLICATION_HOLD)return false;
  return /^\/api\/local-operations\/cheonggye\/(?:modules|projects)\/[a-z0-9-]+(?:\/parcels)?$/.test(path);
}

function privateHeaders(contentType){
  return {
    'content-type':contentType,
    'cache-control':'private, no-store, max-age=0',
    'x-robots-tag':'noindex, nofollow, noarchive, nosnippet',
    'x-content-type-options':'nosniff',
    'x-ekodi-route':'regional-private-hold',
    'x-ekodi-region-publication':'private-owner-release-required',
  };
}

export function cheonggyePublicHoldResponse(request){
  if(!isCheonggyeUnreleasedPublicPath(new URL(request.url).pathname))return null;
  const method=String(request.method||'GET').toUpperCase();
  const body='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive,nosnippet"><title>서비스 비공개 | EKODI</title></head><body><main style="max-width:660px;margin:12vh auto;padding:24px;font:16px/1.7 system-ui,sans-serif;color:#1e3c31"><h1>서비스 비공개</h1><p>청계 지역 서비스는 화면과 기능 개선을 위해 외부 공개를 중단했습니다.</p><p>검수와 운영 승인을 마친 후 공개합니다.</p></main></body></html>';
  return new Response(method==='HEAD'?null:body,{status:404,headers:privateHeaders('text/html; charset=utf-8')});
}

export function cheonggyePublicApiHoldResponse(request){
  if(!isCheonggyeUnreleasedPublicApi(new URL(request.url).pathname,request.method))return null;
  return new Response(JSON.stringify({ok:false,code:'REGIONAL_PUBLICATION_PRIVATE',message:'서비스 비공개'}),{
    status:404,headers:privateHeaders('application/json; charset=utf-8'),
  });
}
