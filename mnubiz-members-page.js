// 국립목포대학교 경영동문회 · 회원공간
// The HTML carries only general bylaw/organization guidance. Business listings (login) and the
// member roster (login + member verification code) are fetched client-side under Supabase RLS/RPC.
const BASE='/mnubiz/members';
const SITE='국립목포대학교 경영동문회';
export function isMnuBizMembersPath(pathname){return pathname===BASE||pathname===BASE+'/';}
export function isMnuBizNetworkAlias(pathname){return pathname==='/mnubiz/network'||pathname==='/mnubiz/network/';}
export function mnubizNetworkRedirect(){return new Response(null,{status:308,headers:{location:'https://ekodi.kr'+BASE+'#network','cache-control':'no-store'}});}
export function renderMnuBizMembersPage(){
  const html='<!doctype html><html lang="ko" data-ekodi-ui-surface="user-public" data-ekodi-site-subject="mnubiz" data-ekodi-user-header="default" data-ekodi-user-ai-entry="off"><head>'+
  '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'+
  '<meta name="robots" content="noindex,nofollow,noarchive">'+
  '<title>회원공간 · '+SITE+'</title>'+
  '<link rel="stylesheet" href="/mnubiz/seminars/suncheon-2026/style.css?v=20261031">'+
  '</head><body><header class="site-header mnubiz-header" role="banner"><div class="mnubiz-wrap mnubiz-header__inner">'+
  '<a class="mnubiz-brand" data-ekodi-header-home href="/mnubiz/"><span class="mnubiz-brand__mark">MNU</span><span><strong data-ekodi-header-site-name>'+SITE+'</strong><small>BUSINESS ALUMNI</small></span></a>'+
  '<nav class="mnubiz-nav" data-ekodi-header-actions aria-label="회원공간 메뉴"><a href="/mnubiz/">동문회</a><a href="#guide">회원 안내</a><a href="#network">동문 네트워크</a><a href="#roster">회원명부</a></nav></div></header>'+
  '<main class="mnubiz-event" id="main"><div class="mnubiz-wrap">'+
  '<section class="mnubiz-event-heading"><p class="mnubiz-tag">MEMBERS · 회원공간</p><h1>회원공간</h1>'+
  '<p class="mnubiz-intro">회원 안내와 동문 네트워크는 로그인 후, 회원명부는 로그인과 회원 인증코드 확인을 거친 뒤 볼 수 있습니다.</p>'+
  '<p id="members-message" role="status" aria-live="polite">로그인 상태를 확인하고 있습니다.</p>'+
  '<div id="members-auth" hidden><a class="mnubiz-btn primary" id="members-login" href="https://ekodi.kr/auth/?site=space">에코디 통합 로그인</a></div></section>'+
  '<div id="members-area" hidden>'+
  '<section class="mnubiz-block" id="guide"><h2>회원 안내</h2>'+
  '<div class="mnubiz-two"><article><h3>조직</h3><p>지도교수 윤철호 · 회장 임동섭 · 총무 정찬균</p><p>국립목포대학교 총동문회 산하 경영동문회로, 회원 상호 간 우의 증진과 모교 발전에 기여하는 것을 목적으로 합니다.</p></article>'+
  '<article><h3>회원 구분</h3><p>정회원 · 특별회원 · 명예회원(회칙안 제6조). 운영세부규칙상 월 정기회비를 납부하는 회원을 정회원으로, 미납 회원을 준회원으로 구분합니다.</p></article></div>'+
  '<div class="mnubiz-two"><article><h3>모임</h3><p>매 학기 1회 정기모임(변동 가능), 필요 시 비정기 모임.</p></article>'+
  '<article><h3>회비</h3><p>정회원 월 10,000원(소급 납부 가능), 학위 수여 시 후원금. 무사유·무통지로 6개월 이상 미납하면 회원 자격이 보류됩니다. 납입 계좌는 총무에게 문의하세요.</p></article></div>'+
  '<p class="mnubiz-note">근거: 경영동문회 운영세부규칙, 경영동문회 회칙(안). 회칙은 아직 「안」 단계이며 총회 의결 전입니다.</p></section>'+
  '<section class="mnubiz-block" id="network"><h2>동문 네트워크</h2><p>동문이 운영하는 사업체의 상호와 업종·업태만 표시합니다.</p>'+
  '<div class="mnubiz-table-scroll"><table><thead><tr><th>상호</th><th>업종 · 업태</th></tr></thead><tbody id="network-rows"><tr><td colspan="2">조회 중</td></tr></tbody></table></div></section>'+
  '<section class="mnubiz-block" id="roster"><h2>회원명부</h2><p>회원명부는 추가 인증이 필요합니다. 총무에게 받은 회원 인증코드를 입력하세요. 15분 안에 5회 틀리면 잠시 잠깁니다.</p>'+
  '<form id="roster-form"><label>회원 인증코드<input name="code" type="password" autocomplete="off" minlength="4" maxlength="64" required></label><div class="full"><button type="submit" class="mnubiz-btn primary">명부 보기</button></div></form>'+
  '<div id="roster-list" hidden><div class="mnubiz-table-scroll"><table><thead><tr><th>이름</th><th>구분</th><th>소속·직함</th><th>참여 행사</th></tr></thead><tbody id="roster-rows"></tbody></table></div></div>'+
  '</section></div>'+
  '</div></main>'+
  '<div class="mnubiz-service-note">EKODI · 국립목포대학교 경영동문회 · 회원 전용 화면</div>'+
  '<script type="module" src="'+BASE+'/client.js?v=20261203"></script></body></html>';
  return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive','x-ekodi-workspace':'mnubiz','x-ekodi-site-subject':'mnubiz'}});
}
