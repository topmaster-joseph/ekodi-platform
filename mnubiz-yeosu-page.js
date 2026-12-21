// MNUBIZ event: one canonical public description and member RSVP URL.
export const YEOSU_BASE='/mnubiz/seminars/yeosu-2027';
export const YEOSU_TITLE='2027 블루이코노미 산업세미나';
export const YEOSU_RSVP=YEOSU_BASE+'/rsvp';
const SITE='국립목포대학교 경영동문회';
export function isMnuBizYeosuPath(path){
  return [YEOSU_BASE,YEOSU_BASE+'/',YEOSU_RSVP,YEOSU_RSVP+'/'].includes(path);
}
export function mnubizYeosuNews(){
  return '<div class="mnubiz-empty"><span class="mnubiz-empty__date">2027.01</span><div><strong>'+YEOSU_TITLE+' (최종 계획)</strong><p>1월 7일(목)~9일(토) · 2박 3일 · 소노캄 여수(예정)</p><p><a href="'+YEOSU_BASE+'">행사 안내</a> · <a href="'+YEOSU_RSVP+'">참가 여부 회신</a></p><p>12월 24일(목)까지 회신해 주세요.</p></div></div>';
}
const SCHEDULE=[
  ['1월 7일(목)','오후','여수엑스포역 이동 및 집결'],
  ['','17:00~18:00','개회 · 연구성과 · AI 기반 해양자원 활용 비즈니스 모델 · 해양 현안'],
  ['','18:10~19:30','석식 및 연구교류회'],
  ['','19:40~20:30','숙소 체크인'],
  ['1월 8일(금)','09:30~12:00','AI 기반 수산물 유통·해양관광 디지털 마케팅 및 적용 방안'],
  ['','12:00~13:30','중식 및 연구 간담회'],
  ['','13:30~15:30','해양치유·해양바이오헬스 산업과 생성형 AI 특강'],
  ['','15:40~17:40','블루이코노미 지역혁신 및 대학-지역사회 협력 특강'],
  ['','17:40~','석식 및 학술회의 결과 간담회'],
  ['1월 9일(토)','08:00~09:30','조식 및 체크아웃'],
  ['','10:00~12:00','참가자 미니발표 · 종합토론 · 후속 공동연구 및 정책제안'],
  ['','12:00~12:50','중식 및 종합 총평'],
  ['','12:50~','여수엑스포역 이동 후 복귀']
];
function schedule(){
  return '<section class="mnubiz-block"><h2>진행 일정 · 12월 21일 최종 계획</h2><div class="yeosu-schedule">'+SCHEDULE.map(([d,t,s])=>'<div class="yeosu-schedule-row"><b>'+d+'</b><span>'+t+'</span><p>'+s+'</p></div>').join('')+'</div></section>';
}
function responsePanel(){
 return '<section class="mnubiz-block" id="rsvp"><h2>참가 여부 회신</h2>'+
 '<p id="rsvp-status" role="status" aria-live="polite">회원 인증 확인 중입니다.</p>'+
 '<div id="rsvp-auth" hidden><a id="rsvp-login" class="mnubiz-btn primary" href="/auth/?site=space">Google 통합 로그인</a></div>'+
 '<div id="rsvp-unlinked" hidden><a class="mnubiz-btn" href="/mnubiz/?view=my&amp;member=profile">동문회 회원 정보 확인</a></div>'+
 '<form id="rsvp-form" hidden><p id="rsvp-name"></p><fieldset><legend>참가 여부</legend>'+
 '<label><input type="radio" name="choice" value="full" required> 전체 일정 참석</label>'+
 '<label><input type="radio" name="choice" value="partial"> 부분 참석</label>'+
 '<label><input type="radio" name="choice" value="declined"> 불참</label></fieldset>'+
 '<fieldset id="rsvp-days" hidden><legend>참석할 날짜 (복수 선택 가능)</legend>'+
 '<label><input type="checkbox" name="day" value="1"> 1월 7일(목)</label>'+
 '<label><input type="checkbox" name="day" value="2"> 1월 8일(금)</label>'+
 '<label><input type="checkbox" name="day" value="4"> 1월 9일(토)</label></fieldset>'+
 '<p class="mnubiz-note">행사 준비를 위해 본인 회원 정보에 응답이 저장됩니다. 회장·총무 등 기존 권한을 가진 운영담당자만 명단을 확인할 수 있습니다.</p>'+
 '<button id="rsvp-save" type="submit" class="mnubiz-btn primary">회신 저장</button></form></section>'+
 '<section class="mnubiz-block" id="rsvp-admin" hidden><h2>참가 현황</h2><p id="rsvp-summary"></p>'+
 '<div class="mnubiz-actions"><button id="rsvp-refresh" type="button" class="mnubiz-btn">새로고침</button><button id="rsvp-export" type="button" class="mnubiz-btn">CSV 내보내기</button></div>'+
 '<div id="rsvp-roster" class="yeosu-roster" aria-live="polite"></div></section>';
}
export function renderMnuBizYeosuPage(path){
  const rsvp=path.startsWith(YEOSU_RSVP);
  const canonical=rsvp?YEOSU_RSVP:YEOSU_BASE;
  const title=rsvp?'참가 여부 회신 · '+YEOSU_TITLE:YEOSU_TITLE;
  const body='<section class="mnubiz-event-heading"><h1>'+YEOSU_TITLE+'</h1>'+
  '<p class="mnubiz-intro">해양자원의 효과적 활용을 위한 AI 기반 블루이코노미 산업 활성화</p>'+
  '<div class="mnubiz-info"><span><b>일시</b> 2027. 1. 7.(목)~9.(토) · 2박 3일</span><span><b>장소</b> 소노캄 여수 세미나실(예정)</span><span><b>주관</b> 국립목포대학교 경영학과</span><span><b>주최</b> 글로컬대학추진단</span></div>'+
  '<p class="mnubiz-note">참가 여부를 12월 24일(목)까지 회신해 주세요. 숙박·지원 등 세부사항은 확정 후 안내합니다.</p>'+
  (rsvp?'':'<div class="mnubiz-actions"><a class="mnubiz-btn primary" href="'+YEOSU_RSVP+'">참가 여부 회신</a></div>')+'</section>'+
  (rsvp?responsePanel()+schedule():schedule()+'<div class="mnubiz-actions"><a class="mnubiz-btn primary" href="'+YEOSU_RSVP+'">참가 여부 회신</a></div>');
  const html='<!doctype html><html lang="ko" data-ekodi-ui-surface="user-public" data-ekodi-site-subject="mnubiz" data-ekodi-user-header="default" data-ekodi-user-ai-entry="off"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="'+(rsvp?'noindex,nofollow,noarchive':'index,follow')+'"><title>'+title+' · '+SITE+'</title><link rel="canonical" href="https://ekodi.kr'+canonical+'"><link rel="stylesheet" href="/mnubiz/seminars/suncheon-2026/style.css"><link rel="stylesheet" href="'+YEOSU_BASE+'/style.css?v=1"></head>'+
  '<body><header class="site-header mnubiz-header" role="banner"><div class="mnubiz-wrap mnubiz-header__inner"><a class="mnubiz-brand" data-ekodi-header-home href="/mnubiz/"><span class="mnubiz-brand__mark">MNU</span><strong data-ekodi-header-site-name>'+SITE+'</strong></a><nav class="mnubiz-nav" data-ekodi-header-actions aria-label="주요 메뉴"><a href="/mnubiz/#news">동문회 행사</a><a href="'+YEOSU_BASE+'">행사 안내</a><a href="'+YEOSU_RSVP+'">참가 회신</a></nav></div></header>'+
  '<main class="mnubiz-event" id="main"><div class="mnubiz-wrap">'+body+'</div></main>'+
  (rsvp?'<script type="module" src="'+YEOSU_BASE+'/client.js?v=1"></script>':'')+'</body></html>';
  const headers={'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-workspace':'mnubiz','x-ekodi-site-subject':'mnubiz'};
  if(rsvp)headers['x-robots-tag']='noindex, nofollow, noarchive';
  return new Response(html,{headers});
}
