// 국립목포대학교 경영동문회 · 회원 공간 (/mnubiz/members)
// The server renders only an empty shell. Member data is fetched by the browser through
// checked Supabase functions (mnubiz_alumni_*), so nothing personal is ever embedded here.
const BASE='/mnubiz/members';
const SITE='국립목포대학교 경영동문회';
export const MNUBIZ_MEMBER_FIELDS=Object.freeze([
  ['company','상호'],['position','직책'],['occupation','직업'],['region','지역'],
  ['birth_date','생년월일'],['address','주소'],
  ['phone','휴대폰'],['email','이메일'],['degree','학위·과정'],['bio','자기소개']
]);
export function isMnuBizMembersPath(pathname){return pathname===BASE||pathname===BASE+'/';}
export function isMnuBizNetworkAlias(pathname){return pathname==='/mnubiz/network'||pathname==='/mnubiz/network/';}
export function mnubizNetworkRedirect(){return new Response(null,{status:308,headers:{location:'https://ekodi.kr'+BASE+'#mb-directory','cache-control':'no-store'}});}
export function isMnuBizMembersAsset(pathname){return pathname===BASE+'/client.js'||pathname===BASE+'/style.css';}
// SITE-MYPAGE-MEMBERS-001: embed — 경영동문회 마이페이지 안 탭(같은 출처 프레임, ?embed=my)에서는 사이트 머리글·소개 없이 본문만.
// 영역마다 data-ekodi-member-pane 을 달아 마이페이지가 탭 하나에 한 영역만 보이게 한다(권한 판단은 그대로 회원 공간 화면·서버 RPC).
export function renderMnuBizMembersPage({embed=false}={}){
  const fieldRows=MNUBIZ_MEMBER_FIELDS.map(([key,label])=>{
    const input=key==='bio'
      ?'<textarea name="'+key+'" maxlength="500" rows="3"></textarea>'
      :key==='email'?'<input name="email" type="email" readonly title="이메일 변경은 회장·총무에게 요청하세요.">'
      :key==='birth_date'?'<input name="birth_date" type="date" min="1900-01-01" max="2015-12-31">'
      :key==='address'?'<input name="address" maxlength="200" autocomplete="street-address">'
      :'<input name="'+key+'" maxlength="80">';
    const check=key==='phone'?'<label><input type="checkbox" name="show_phone" checked disabled> 필수 공개</label>':'<label><input type="checkbox" name="show_'+key+'"> 공개</label>';
    return '<tr><th scope="row">'+label+'</th><td>'+input+'</td><td class="mb-check">'+check+'</td></tr>';
  }).join('');
  const body=(embed?'':'<section class="mb-head"><p class="mb-tag">MEMBERS ONLY</p><h1>동문회 회원 공간</h1>'+
  '<p class="mb-intro">내 정보를 확인하고 항목마다 공개 여부를 고를 수 있습니다. 이름은 항상 공개되고, 나머지 항목은 체크한 것만 정회원에게 보입니다.</p></section>')+
  '<p id="mb-status" class="mb-status" role="status" aria-live="polite">로그인 상태를 확인하고 있습니다.</p>'+
  '<div id="mb-auth" hidden><a class="mb-btn primary" id="mb-login" href="https://ekodi.kr/auth/?site=space">에코디 통합 로그인</a>'+
  '<p class="mb-note">동문회에 등록한 이메일로 로그인하면 회원 정보가 자동으로 연결됩니다.</p></div>'+
  '<section data-ekodi-member-pane="guide" class="mb-block" id="guide"><h2>회원 안내</h2>'+'<p><b>조직</b> 지도교수 윤철호 · 회장 임동섭 · 총무 정찬균. 국립목포대학교 총동문회 산하 경영동문회로, 회원 상호 간 우의 증진과 모교 발전에 기여합니다.</p>'+'<p><b>회원 등급</b> 월 정기회비를 납부하는 회원은 정회원, 미납 회원은 준회원입니다(운영세부규칙). 회장·총무가 회비 납부를 확인해 등급을 변경합니다. 준회원은 본인 정보만 볼 수 있습니다.</p>'+'<p><b>모임·회비</b> 매 학기 1회 정기모임(변동 가능). 정회원 월 10,000원(소급 납부 가능). 무사유·무통지로 6개월 이상 미납하면 회원 자격이 보류됩니다. 납입 계좌는 총무에게 문의하세요.</p>'+'<p class="mb-note">근거: 경영동문회 운영세부규칙, 경영동문회 회칙(안). 회칙은 아직 「안」 단계이며 총회 의결 전입니다.</p></section>'+'<section data-ekodi-member-pane="register" id="mb-quick" class="mb-block" hidden><h2>공통 프로필로 바로 가입</h2>'+'<p class="mb-note">에코디 공통 프로필에 저장된 정보를 동의한 항목만 동문회에 제공합니다. 동의는 언제든 이 화면에서 바꾸거나 철회할 수 있습니다.</p>'+'<dl id="mb-notice" class="mb-notice"></dl>'+'<form id="mb-quick-form"><ul id="mb-quick-items" class="mb-items"></ul>'+'<div class="mb-actions"><button class="mb-btn primary" type="submit">필수 항목(이름·휴대폰) 동의하고 가입</button>'+'<button class="mb-btn" type="button" id="mb-quick-manual">동의하지 않고 직접 입력</button></div></form></section>'+'<section data-ekodi-member-pane="register" id="mb-register" class="mb-block" hidden><h2>회원 등록</h2>'+'<p class="mb-note">이름과 휴대폰 번호를 입력하면 등록됩니다. 동문회 명단에 있는 분은 기존 정보와 자동으로 연결되고, 처음 오신 분은 준회원으로 등록된 뒤 회장·총무가 회비를 확인해 정회원으로 바꿉니다.</p>'+'<form id="mb-reg-form" class="mb-add"><input name="name" placeholder="이름" maxlength="40" required autocomplete="name">'+'<input name="phone" placeholder="휴대폰 번호" maxlength="20" required inputmode="tel" autocomplete="tel">'+'<input name="email" type="email" readonly title="로그인한 이메일로 등록됩니다">'+'<label class="mb-save-profile" id="mb-reg-save-wrap" hidden><input type="checkbox" name="save_profile"> 이름·휴대폰을 에코디 공통 프로필에 저장하고 동문회 제공에 동의 (다른 사이트 가입 때 다시 쓰기)</label>'+'<button class="mb-btn primary" type="submit">등록</button></form></section>'+'<section data-ekodi-member-pane="profile" id="mb-profile" class="mb-block" hidden><h2>내 정보</h2><p id="mb-grade" class="mb-grade"></p>'+
  '<form id="mb-form"><div class="mb-table"><table class="mb-profile-table"><thead><tr><th>항목</th><th>내용</th><th>공개 여부</th></tr></thead><tbody>'+
  '<tr><th scope="row">이름</th><td><input name="name" maxlength="40" required></td><td class="mb-check"><label><input type="checkbox" checked disabled> 필수 공개</label></td></tr>'+
  fieldRows+'</tbody></table></div>'+
  '<div class="mb-actions"><button class="mb-btn primary" type="submit">확인·저장</button></div></form>'+'<div id="mb-share" class="mb-share" hidden><h3>에코디 공통 프로필 공유</h3><p id="mb-share-state" class="mb-note"></p>'+'<ul id="mb-share-items" class="mb-items"></ul><div class="mb-actions"><button class="mb-btn" type="button" id="mb-share-save">공유 항목 저장</button>'+'<button class="mb-btn" type="button" id="mb-share-off">공유 모두 철회</button><a class="mb-btn" href="/my/profile/">공통 프로필 고치기</a></div></div></section>'+
  '<section data-ekodi-member-pane="directory" id="mb-directory" class="mb-block" hidden><h2>동문 명단</h2><p class="mb-note">정회원에게만 보이며, 이름·연락처와 각 회원이 공개한 항목만 표시됩니다.</p>'+
  '<div class="mb-table"><table class="mb-cards"><thead><tr><th>이름</th><th>상호</th><th>직책</th><th>직업</th><th>지역</th><th>생년월일</th><th>주소</th><th>휴대폰</th><th>이메일</th></tr></thead><tbody id="mb-dir-rows"></tbody></table></div></section>'+
  '<section data-ekodi-member-pane="admin" id="mb-admin" class="mb-block" hidden><h2>회원 관리 (회장·총무)</h2><div class="mb-actions"><a class="mb-btn" target="_top" href="/mnubiz/seminars/yeosu-2027/rsvp#rsvp-admin">여수 세미나 참가 현황</a></div>'+
  '<p class="mb-note">회비 납부 여부를 확인한 뒤 정회원·준회원을 변경합니다. 변경할 때 확인 내용(예: 2026년 12월 회비 확인)을 꼭 적어 주세요. 준회원은 본인 정보만 볼 수 있습니다.</p>'+
  '<div class="mb-table"><table class="mb-cards"><thead><tr><th>이름</th><th>연락처</th><th>로그인 이메일</th><th>연결</th><th>등급</th><th>회비 확인 내용</th><th>처리</th></tr></thead><tbody id="mb-admin-rows"></tbody></table></div>'+
  '<h3>회원 추가</h3><form id="mb-add" class="mb-add"><input name="name" placeholder="이름" maxlength="40" required><input name="phone" placeholder="휴대폰" maxlength="30"><input name="email" type="email" placeholder="이메일(선택)"><button class="mb-btn" type="submit">추가</button></form></section>';
  const html='<!doctype html><html lang="ko" data-ekodi-ui-surface="user-public" data-ekodi-site-subject="mnubiz" data-ekodi-user-header="default" data-ekodi-user-ai-entry="off"'+(embed?' data-ekodi-member-embed="my"':'')+'><head>'+
  '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'+
  '<meta name="robots" content="noindex,nofollow,noarchive"><title>회원 공간 · '+SITE+'</title>'+
  '<link rel="canonical" href="https://ekodi.kr'+BASE+'"><link rel="stylesheet" href="'+BASE+'/style.css?v=20261219a">'+
  '</head><body>'+(embed?'':'<header class="site-header mnubiz-header" role="banner"><div class="mb-wrap mb-header">'+
  '<a class="mb-brand" data-ekodi-header-home href="/mnubiz/"><span class="mb-mark">MNU</span><span><strong data-ekodi-header-site-name>'+SITE+'</strong><small>BUSINESS ALUMNI</small></span></a>'+
  '<nav class="mb-nav" data-ekodi-header-actions aria-label="주요 메뉴"><a href="/mnubiz/">동문회</a><a href="'+BASE+'">회원 공간</a></nav></div></header>')+
  '<main id="main"><div class="mb-wrap">'+body+'</div></main>'+
  '<script type="module" src="'+BASE+'/client.js?v=20261219a"></script></body></html>';
  return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',
    'x-robots-tag':'noindex, nofollow, noarchive','x-ekodi-workspace':'mnubiz','x-ekodi-site-subject':'mnubiz'}});
}
