// Compose the dedicated EKODI Print workspace paths (/print/designs/, /print/orders/)
// from the single Print shell. The existing RLS-scoped library, order intake and
// owner workspace scripts are reused unchanged; only the visible sections differ.
export const PRINT_VIEWS=Object.freeze({
  designs:{
    title:'내 시안 | 에코디인쇄',
    heading:'내 디자인 보관함',
    lead:'모든 품목의 원본 시안을 서버에 비공개로 보관하고, 원본 무결성을 확인한 뒤 다시 견적에 사용합니다.',
    note:'서버 보관함은 에코디 중앙 인증과 서버 권한 검증을 거친 최고관리자 계정에 먼저 열립니다. 일반 회원용 보관함은 권한 정책 검증 후 단계적으로 엽니다.'
  },
  status:{
    title:'진행 현황 | 에코디인쇄',
    heading:'진행 현황',
    lead:'주문한 인쇄물별 진행 단계를 확인합니다.',
    note:'견적 승인은 결제나 발주가 아닙니다.'
  },
  orders:{
    title:'인쇄 주문 | 에코디인쇄',
    heading:'인쇄 주문센터',
    lead:'시안 선택 → 규격·수량 → 견적 요청 → 최종 승인 → 제작 진행을 한 화면에서 관리합니다.',
    note:'견적 승인은 결제나 발주가 아닙니다. 인쇄업체 계약과 결제 연동이 검증되기 전에는 주문 완료나 결제 성공을 표시하지 않습니다.'
  }
});
export function composePrintView(shell, view){
  const v=PRINT_VIEWS[view];
  if(!v)throw Error('Unknown print view '+view);
  const main='<main class="container">';
  if(!shell.includes(main)||!shell.includes('<body>')||!shell.includes('id="printDesignLibrary"')||!shell.includes('id="dashboardTitle"'))throw Error('Print view composition contract changed');
  const back=encodeURIComponent('https://ekodi.kr/print/'+view+'/');
  const intro='<section class="view-intro" id="printViewIntro" aria-labelledby="printViewTitle"><p class="eyebrow">EKODI PRINT</p><h1 id="printViewTitle">'+v.heading+'</h1><p>'+v.lead+'</p><p class="disclaimer">'+v.note+'</p><p class="view-login" id="printViewLogin"><a class="button" href="/auth/?site=print&amp;return_to='+back+'">에코디 통합 로그인</a></p></section>';
  return shell
    .replace('<body>','<body data-print-view="'+view+'">')
    .replace(main,main+'\n'+intro)
    .replace('<title>에코디인쇄 | 디자인부터 인쇄 요청까지</title>','<link rel="canonical" href="https://ekodi.kr/print/'+view+'/"><title>'+v.title+'</title>');
}
