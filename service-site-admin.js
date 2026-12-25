// SITE-ADMIN-SERVICE-PAGES-001 (owner 2026-12-25): 에코디서점·에코디교육·EKODI Invest·에코디페이도
// 다른 사이트처럼 그 사이트 안의 /{site}/admin 에서 관리한다(ADMIN-SITE-SCOPED-001).
// 이 페이지는 관리 메뉴의 껍데기만 그린다. 권한 확인은 브라우저가 공통 접근 API(서버 판정, fail-closed)에 묻고,
// 실제 작업 화면과 API는 각자 서버에서 권한을 다시 확인한다. 이 페이지는 업무·정산·개인 데이터를 싣지 않는다.

export const SERVICE_SITE_ADMIN_ASSET_VERSION='20261226-1';
const SCRIPT=`https://ekodi.kr/shell/service-site-admin.js?v=${SERVICE_SITE_ADMIN_ASSET_VERSION}`;
const STYLE=`https://ekodi.kr/shell/service-site-admin.css?v=${SERVICE_SITE_ADMIN_ASSET_VERSION}`;

// scope: 'site' = 이 사이트 안의 작업 화면, 'platform' = 아직 전체관리 도구에만 있는 작업(최고관리자에게만 보임).
const site=(value)=>Object.freeze({...value,cards:Object.freeze(value.cards.map(card=>Object.freeze(card)))});
export const SERVICE_SITE_ADMINS=Object.freeze({
  books:site({
    key:'books',serviceId:'books',name:'에코디서점',root:'/books/',admin:'/books/admin',
    summary:'도서 판매와 출간 운영을 이 사이트에서 관리합니다.',
    status:{kind:'health',url:'/books/health'},
    cards:[
      {scope:'site',title:'서점 화면 확인',href:'/books/',body:'방문자에게 보이는 도서 목록·판매 화면을 엽니다.'},
      {scope:'site',title:'출판 서비스',href:'/publishing/',body:'원고 접수부터 출간까지의 출판 화면을 엽니다.'},
      {scope:'platform',title:'도서·인세·유통·정산 작업',href:'/admin/books#books',body:'도서 등록·공개, 인세, 유통, 정산 작업은 지금 전체관리 서점 도구에서 처리합니다.'},
    ],
  }),
  edu:site({
    key:'edu',serviceId:'edu',name:'에코디교육',root:'/edu/',admin:'/edu/admin',
    summary:'교육·출강 요청과 강의 운영을 이 사이트에서 관리합니다.',
    status:{kind:'health',url:'/edu/health'},
    cards:[
      {scope:'site',title:'교육·출강 요청 운영 데스크',href:'/edu/pro/desk/',body:'접수된 교육·출강 요청을 단계별로 처리합니다.'},
      {scope:'site',title:'강의 피드백',href:'/edu/study/live/feedback/',body:'강의별 설문 응답 요약을 봅니다. 요약은 강사 세션에서만 열립니다.'},
      {scope:'site',title:'강사 서류 공유',href:'/edu/study/live/docs/',body:'강사 본인 서류를 기한이 있는 링크로 공유합니다. 강사 세션이 필요합니다.'},
      {scope:'site',title:'강사용 강의안',href:'/edu/study/live/guide/',body:'강사 전용 세부 강의안입니다. 강사 세션이 필요합니다.'},
      {scope:'site',title:'강사 세션 열기',href:'/edu/study/live/unlock/',body:'강사 전용 화면을 쓰기 위한 세션을 엽니다.'},
      {scope:'site',title:'전문교육 공개 화면',href:'/edu/pro/',body:'방문자에게 보이는 전문교육 안내 화면을 엽니다.'},
    ],
  }),
  invest:site({
    key:'invest',serviceId:'invest',name:'EKODI Invest',root:'/invest/',admin:'/invest/admin',
    summary:'투자 분석·연결 서비스의 운용 상태를 이 사이트에서 관리합니다. 실거래는 기본 잠금입니다.',
    status:{kind:'invest-automation',url:'/workspace-api/v1/invest/automation/status'},
    cards:[
      {scope:'site',title:'내 투자 관리',href:'/invest/my',body:'투자목표·정책·관심기회·포트폴리오와 승인된 계좌연결 상태를 봅니다.'},
      {scope:'site',title:'투자기회',href:'/invest/opportunities',body:'검토 대상 투자기회 화면을 엽니다.'},
      {scope:'site',title:'실사·Evidence',href:'/invest/diligence',body:'실사 근거와 반대근거 기록 화면을 엽니다.'},
      {scope:'site',title:'자동운용',href:'/invest/automation',body:'Shadow·Simulation 우선 자동운용 화면을 엽니다.'},
      {scope:'platform',title:'투자 운영 관리',href:'/admin/?route=invest&source=%2Finvest%2Fadmin',body:'운용정책·전략·승인 게이트 설정은 지금 전체관리 투자 도구에서 처리합니다.'},
    ],
  }),
  ekodipay:site({
    key:'ekodipay',serviceId:'pay',name:'에코디페이',root:'/ekodipay/',admin:'/ekodipay/admin',
    summary:'공통 결제 기반의 연결 상태를 이 사이트에서 확인합니다. 실결제는 사람 승인 전까지 비활성입니다.',
    status:{kind:'pay-health',url:'/ekodipay/api/health',services:'/ekodipay/api/services'},
    cards:[
      {scope:'site',title:'나의 구독',href:'/ekodipay/link/subscribe',body:'구독 연결 화면을 엽니다.'},
      {scope:'site',title:'테스트 결제 체험',href:'/ekodipay/demo',body:'실제 돈이 오가지 않는 체험 화면입니다.'},
      {scope:'site',title:'통합 운영 시안',href:'/ekodipay/preview',body:'결제 운영 화면 시안입니다. 실제 정산 데이터는 없습니다.'},
      {scope:'platform',title:'결제·정산 운영',href:'/admin?route=finance&source=ekodipay',body:'정산·환불·재무 기록은 지금 전체관리 재무 도구에서 처리합니다.'},
    ],
  }),
});

// The page hero is a <div>, never <header>: the shared shell treats any <header> as the site header root.
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function card(item){
  const label=item.scope==='platform'?'전체관리 도구':'이 사이트 화면';
  return `<a class="ssa-card" data-ssa-scope="${esc(item.scope)}" href="${esc(item.href)}"${item.scope==='platform'?' hidden':''}><small>${label}</small><h3>${esc(item.title)}</h3><p>${esc(item.body)}</p></a>`;
}
export function serviceSiteAdminHtml(key){
  const s=Object.hasOwn(SERVICE_SITE_ADMINS,key)?SERVICE_SITE_ADMINS[key]:null;if(!s)return '';
  const status=s.status||{};
  return `<!doctype html><html lang="ko" data-ekodi-site-subject="${esc(s.key)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>${esc(s.name)} 사이트관리</title><link rel="stylesheet" href="${STYLE}"></head>`+
  `<body data-ekodi-site-subject="${esc(s.key)}"><main class="ssa" data-ssa-site="${esc(s.key)}" data-ssa-status-kind="${esc(status.kind||'')}" data-ssa-status-url="${esc(status.url||'')}" data-ssa-services-url="${esc(status.services||'')}">`+
  `<div class="ssa-head"><p class="ssa-eyebrow">사이트관리</p><h1>${esc(s.name)} 관리</h1><p>${esc(s.summary)}</p><a class="ssa-back" href="${esc(s.root)}">사이트로 돌아가기</a></div>`+
  `<section class="ssa-gate" id="ssaGate" role="status" aria-live="polite">권한을 확인하고 있습니다.</section>`+
  `<section class="ssa-body" id="ssaBody" hidden><div class="ssa-metrics"><article><span>운영 상태</span><strong id="ssaStatus">확인 중</strong><small id="ssaStatusDetail"></small></article><article><span>내 권한</span><strong id="ssaRole">-</strong><small>실제 작업 화면은 서버에서 권한을 다시 확인합니다.</small></article></div>`+
  `<h2>관리 메뉴</h2><div class="ssa-grid">${s.cards.map(card).join('')}</div><p class="ssa-note" id="ssaPlatformNote" hidden>일부 작업은 아직 전체관리 도구에만 있어 최고관리자에게만 보입니다.</p></section>`+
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
