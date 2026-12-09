// Compose the existing card editor inside the single Print shell at build time.
export function composeCardStudio(shell, legacy) {
  const main=legacy.match(/<main class="wrap">([\s\S]*?)<\/main>/);
  if(!main)throw Error('Card studio main contract changed');
  const section=main[1]
    .replace(/<section class="intro">[\s\S]*?<\/section>/,'<div class="heading"><h2 id="card-title">명함 스튜디오</h2><p>양면 시안 선택 · QR 검토 · 인쇄 견적</p></div>')
    .replaceAll(' style="margin:0"','')
    .replace('인쇄 요청서 작성','통합 견적·제작 요청')
    .replace('인쇄업체 주문 페이지','인쇄업체 참고 페이지')
    .replace(/<p class="fineprint">[\s\S]*?<\/p>/,'<p class="fineprint">견적 요청은 에코디인쇄의 공통 접수 화면에서 진행합니다. PDF는 인쇄소의 최종 색상·재단 검수가 필요하며, 견적 요청은 결제나 발주가 아닙니다.</p>');
  const start=shell.indexOf('<section class="card-handoff"'), end=shell.indexOf('<section class="order-intake"');
  if(start<0||end<=start||!section.includes('id="frontPreview"')||!section.includes('id="request"'))throw Error('Card composition contract changed');
  const result=(shell.slice(0,start)+'<section id="cardHandoff" data-integrated-card-studio aria-labelledby="card-title">'+section+'</section><section id="editor" hidden></section>\n'+shell.slice(end))
    .replace('<link rel="stylesheet" href="/print/studio.css">','<link rel="stylesheet" href="/print/cards/cards.css">\n<link rel="stylesheet" href="/print/studio.css">')
    .replace('<script defer src="/print/orders.js"></script>','<script defer src="/print/orders.js"></script>\n<script defer src="/o2o-qr-vendor.js"></script>\n<script defer src="/print/cards/cards.js"></script>')
    .replace('<title>에코디인쇄 | 디자인부터 인쇄 요청까지</title>','<link rel="canonical" href="https://ekodi.kr/print/cards/"><title>명함 스튜디오 | 에코디인쇄</title>');
  const ids=[...result.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  if(new Set(ids).size!==ids.length)throw Error('Duplicate integrated card DOM IDs');
  return result;
}
