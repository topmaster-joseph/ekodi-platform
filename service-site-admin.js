// SITE-ADMIN-SERVICE-PAGES-001 (owner 2026-12-25): 에코디서점·에코디교육·EKODI Invest·에코디페이도
// 다른 사이트처럼 그 사이트 안의 /{site}/admin 에서 관리한다(ADMIN-SITE-SCOPED-001).
// 이 페이지는 관리 메뉴의 껍데기만 그린다. 권한 확인은 브라우저가 공통 접근 API(서버 판정, fail-closed)에 묻고,
// 실제 작업 화면과 API는 각자 서버에서 권한을 다시 확인한다. 이 페이지는 업무·정산·개인 데이터를 싣지 않는다.

export const SERVICE_SITE_ADMIN_ASSET_VERSION='20261226-2';
const SCRIPT=`https://ekodi.kr/shell/service-site-admin.js?v=${SERVICE_SITE_ADMIN_ASSET_VERSION}`;
const STYLE=`https://ekodi.kr/shell/service-site-admin.css?v=${SERVICE_SITE_ADMIN_ASSET_VERSION}`;

// scope: 'site' = 이 사이트 안의 작업 화면, 'platform' = 아직 전체관리 도구에만 있는 작업(최고관리자에게만 보임).
const site=(value)=>Object.freeze({...value,cards:Object.freeze(value.cards.map(card=>Object.freeze(card)))});
export const SERVICE_SITE_ADMINS=Object.freeze({
  books:site({
    key:'books',serviceId:'books',name:'에코디서점',root:'/books/',admin:'/books/admin',
    status:{kind:'health',url:'https://ekodi.kr/books/health'},
    cards:[
      {scope:'site',title:'서점 화면 확인',href:'https://ekodi.kr/books/'},
      {scope:'site',title:'출판 서비스',href:'https://ekodi.kr/publishing/'},
      {scope:'platform',title:'도서·인세·유통·정산 작업',href:'https://ekodi.kr/admin/books#books'},
    ],
  }),
  edu:site({
    key:'edu',serviceId:'edu',name:'에코디교육',root:'/edu/',admin:'/edu/admin',
    status:{kind:'health',url:'https://ekodi.kr/edu/health'},
    cards:[
      {scope:'site',title:'교육·출강 요청 운영 데스크',href:'https://ekodi.kr/edu/pro/desk/'},
      {scope:'site',title:'강의 피드백',href:'https://ekodi.kr/edu/study/live/feedback/'},
      {scope:'site',title:'강사 서류 공유',href:'https://ekodi.kr/edu/study/live/docs/'},
      {scope:'site',title:'강사용 강의안',href:'https://ekodi.kr/edu/study/live/guide/'},
      {scope:'site',title:'강사 세션 열기',href:'https://ekodi.kr/edu/study/live/unlock/'},
      {scope:'site',title:'전문교육 공개 화면',href:'https://ekodi.kr/edu/pro/'},
    ],
  }),
  invest:site({
    key:'invest',serviceId:'invest',name:'EKODI Invest',root:'/invest/',admin:'/invest/admin',
    status:{kind:'invest-automation',url:'https://ekodi.kr/workspace-api/v1/invest/automation/status'},
    cards:[
      {scope:'site',title:'내 투자 관리',href:'https://ekodi.kr/invest/my'},
      {scope:'site',title:'투자기회',href:'https://ekodi.kr/invest/opportunities'},
      {scope:'site',title:'실사·Evidence',href:'https://ekodi.kr/invest/diligence'},
      {scope:'site',title:'자동운용',href:'https://ekodi.kr/invest/automation'},
      {scope:'platform',title:'투자 운영 관리',href:'https://ekodi.kr/admin/?route=invest&source=%2Finvest%2Fadmin'},
    ],
  }),
  ekodipay:site({
    key:'ekodipay',serviceId:'pay',name:'에코디페이',root:'/ekodipay/',admin:'/ekodipay/admin',
    status:{kind:'pay-health',url:'https://ekodi.kr/ekodipay/api/health',services:'https://ekodi.kr/ekodipay/api/services'},
    cards:[
      {scope:'site',title:'나의 구독',href:'https://ekodi.kr/ekodipay/link/subscribe'},
      {scope:'site',title:'테스트 결제 체험',href:'https://ekodi.kr/ekodipay/demo'},
      {scope:'site',title:'통합 운영 시안',href:'https://ekodi.kr/ekodipay/preview'},
      {scope:'platform',title:'결제·정산 운영',href:'https://ekodi.kr/admin?route=finance&source=ekodipay'},
    ],
  }),
});

// The page hero is a <div>, never <header>: the shared shell treats any <header> as the site header root.
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
// SITE-ADMIN-TABS-001 (owner 2026-12-26): 설명 문구 없이 기능별 탭 버튼, 누르면 그 기능만 보인다. 링크 연결 상태도 표시.
// Links are absolute https://ekodi.kr URLs: a base-path-aware proxy prefixes root-relative literals.
function tab(id,label,scope,selected){
  return `<button type="button" role="tab" class="ssa-tab" id="ssaTab-${id}" data-ssa-tab="${id}" aria-controls="ssaPanel-${id}" aria-selected="${selected}"${scope?` data-ssa-scope="${esc(scope)}"`:''}${scope==='platform'?' hidden':''}>${esc(label)}</button>`;
}
function panel(item,index){
  const id=`c${index}`;
  return `<div class="ssa-panel" role="tabpanel" id="ssaPanel-${id}" aria-labelledby="ssaTab-${id}" data-ssa-panel="${id}" data-ssa-scope="${esc(item.scope)}" hidden><h2>${esc(item.title)}</h2><p class="ssa-actions"><a class="ssa-open" href="${esc(item.href)}">화면 열기</a><span class="ssa-chip" data-ssa-link="${esc(item.href)}">링크 확인 중</span>${item.scope==='platform'?'<span class="ssa-chip ssa-chip-platform">전체관리 도구</span>':''}</p></div>`;
}
export function serviceSiteAdminHtml(key){
  const s=Object.hasOwn(SERVICE_SITE_ADMINS,key)?SERVICE_SITE_ADMINS[key]:null;if(!s)return '';
  const status=s.status||{};
  // The page hero is a <div>, never <header>: the shared shell treats any <header> as the site header root.
  return `<!doctype html><html lang="ko" data-ekodi-site-subject="${esc(s.key)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>${esc(s.name)} 사이트관리</title><link rel="stylesheet" href="${STYLE}"></head>`+
  `<body data-ekodi-site-subject="${esc(s.key)}"><main class="ssa" data-ssa-site="${esc(s.key)}" data-ssa-status-kind="${esc(status.kind||'')}" data-ssa-status-url="${esc(status.url||'')}" data-ssa-services-url="${esc(status.services||'')}">`+
  `<div class="ssa-head"><p class="ssa-eyebrow">사이트관리</p><h1>${esc(s.name)} 관리</h1><a class="ssa-back" href="https://ekodi.kr${esc(s.root)}">사이트로 돌아가기</a></div>`+
  `<section class="ssa-gate" id="ssaGate" role="status" aria-live="polite">권한을 확인하고 있습니다.</section>`+
  `<section class="ssa-body" id="ssaBody" hidden><div class="ssa-tabs" role="tablist" aria-label="${esc(s.name)} 관리 기능">${tab('status','운영 상태','',true)}${s.cards.map((c,i)=>tab(`c${i}`,c.title,c.scope,false)).join('')}</div>`+
  `<div class="ssa-panel" role="tabpanel" id="ssaPanel-status" aria-labelledby="ssaTab-status" data-ssa-panel="status"><div class="ssa-metrics"><article><span>운영 상태</span><strong id="ssaStatus">확인 중</strong><small id="ssaStatusDetail"></small></article><article><span>내 권한</span><strong id="ssaRole">-</strong></article></div></div>`+
  `${s.cards.map(panel).join('')}</section>`+
  `<noscript><p class="ssa-gate">이 화면은 권한 확인을 위해 JavaScript가 필요합니다.</p></noscript>`+
  `</main><script src="${SCRIPT}" defer></script></body></html>`;
}
const HEADERS=Object.freeze({
  'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','x-robots-tag':'noindex, nofollow',
  'x-content-type-options':'nosniff','referrer-policy':'same-origin',
  'content-security-policy':"default-src 'self'; script-src 'self' https://ekodi.kr; style-src 'self' https://ekodi.kr; img-src 'self' data: https:; connect-src 'self' https://ekodi.kr https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
});
// GET/HEAD only. Returns null for an unknown site so the caller keeps its own routing.
export function serviceSiteAdminResponse(key,request){
  const html=serviceSiteAdminHtml(key);if(!html)return null;
  if(request&&!['GET','HEAD'].includes(request.method))return new Response('Method Not Allowed',{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  return new Response(request?.method==='HEAD'?null:html,{status:200,headers:HEADERS});
}
