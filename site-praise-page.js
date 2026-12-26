// 찬양설정 화면 (EKODI-PRAISE-SITE-ADDRESS-005, 2026-12-27 소유자 지시)
// 정식 주소: 교회 https://ekodi.kr/church/praise · 선교회 https://ekodi.kr/mission/praise. 각 사이트와 같은 머리글·바닥글을 쓴다.
// 내용(양식·스크립트)은 ekodi-church Pages /praise/ 한 곳이 가지고, 이 파일은 사이트 틀만 입힌다. 권한은 데이터베이스 함수가 지킨다.
// 예전 주소(/ekodichurch/praise/, /ekodimission/praise/)와 이미 보낸 날짜별 링크(#t=)는 새 주소로 이어진다(# 뒤는 브라우저가 유지한다).
import { SITE_CHROME } from './public-accounting-notice-page.js';
const ORIGIN='https://ekodi-church.pages.dev/praise/';
const SITES=Object.freeze({
  church:Object.freeze({chrome:'ekodichurch',name:'에코디교회',meeting:'주일모임',path:'/church/praise'}),
  mission:Object.freeze({chrome:'ekodimission',name:'에코디선교회',meeting:'토요모임',path:'/mission/praise'}),
});
const ROUTE=/^\/(church|mission|ekodichurch|ekodimission)\/praise(?:\/(?:index\.html)?)?$/i;
export function isSitePraisePath(pathname){return ROUTE.test(String(pathname||''))}
export async function sitePraisePage(request,fetcher=fetch){
  const url=new URL(request.url),match=url.pathname.match(ROUTE);
  if(!match)return null;
  if(!['GET','HEAD'].includes(request.method))return new Response('Method Not Allowed',{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  const site=SITES[match[1].toLowerCase().replace(/^ekodi/,'')];
  if(url.pathname!==site.path)return new Response(null,{status:302,headers:{location:site.path+url.search,'cache-control':'no-store','x-ekodi-route':'site-praise'}});
  let html='';
  try{
    const upstream=await fetcher(ORIGIN,{headers:{accept:'text/html'},cf:{cacheTtl:0}});
    if(!upstream.ok)throw new Error('praise_'+upstream.status);
    html=await upstream.text();
  }catch{
    return new Response('<!doctype html><meta charset="utf-8"><title>찬양설정 점검 중</title><p>찬양 입력 화면을 잠시 불러올 수 없습니다. 잠시 후 다시 열어 주세요.</p>',{status:503,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','retry-after':'30'}});
  }
  if(!/\/ekodichurch\/praise\/app\.js/.test(html)||!/<header class="top">[\s\S]*?<\/header>/.test(html)||!html.includes('</main>'))return new Response('Praise page unavailable',{status:503,headers:{'cache-control':'no-store'}});
  // 마이페이지 「사이트관리 › 찬양설정」(?embed=my)은 그 화면의 머리글·바닥글 안에 있으므로 본문만 보인다.
  const embed=url.searchParams.get('embed')==='my',chrome=SITE_CHROME[site.chrome];
  html=html.replace(/<title>[^<]*<\/title>/,`<title>찬양설정 · ${site.name} ${site.meeting}</title>`)
    .replace(/<header class="top">[\s\S]*?<\/header>/,()=>embed?'':chrome.header);
  if(!embed){
    // 사이트 스타일을 먼저, 찬양 화면 스타일(.praise-page 안에만 적용)을 나중에 둔다.
    html=html.replace(/<html lang="ko">/,`<html lang="ko" data-ekodi-service="${site.chrome}" data-ekodi-shell-surface="public"${chrome.htmlAttrs||''}>`)
      .replace(/<link rel="stylesheet"/,()=>chrome.styles.map(href=>`<link rel="stylesheet" href="${href}">`).join('')+'<link rel="stylesheet"')
      .replace('</head>',()=>chrome.scripts.map(src=>`<script src="${src}" defer></script>`).join('')+'</head>')
      .replace('<body>',()=>`<body${chrome.bodyAttrs.replace('"accounting"','"praise"')}>`)
      .replace('</main>',()=>'</main>'+chrome.footer);
  }
  return new Response(request.method==='HEAD'?null:html,{status:200,headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-ekodi-route':'site-praise',
    'x-content-type-options':'nosniff','x-frame-options':embed?'SAMEORIGIN':'DENY','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow',
    'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors "+(embed?"'self'":"'none'")+"; base-uri 'self'; form-action 'self'; object-src 'none'"
  }});
}
