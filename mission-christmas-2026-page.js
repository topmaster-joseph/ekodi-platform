// #10593. Public catalog and authenticated self-service for the canonical Activity ledger.
// Public route is fail-closed until published records exist. No payment or fictitious sign-up.
import {christmasEnglish,christmasRowText,localizeChristmasMarkup} from './mission-christmas-2026-locale.js';
import {christmasScene} from './mission-christmas-2026-scenes.js';
import {renderInvitationGallery} from './christmas-2026-invitation-gallery.js';
import {renderPrepPhotos} from './christmas-2026-prep-photos.js';
import {renderSlideshowTab,renderSlideshow} from './christmas-2026-slideshow.js';
import {renderVideosTab,renderVideos} from './christmas-2026-videos.js';
import {renderOrderSheets} from './christmas-2026-order-sheets.js';
import {renderPreregCard} from './christmas-2026-prereg-card.js';
import {renderLivePanel} from './christmas-2026-live-panel.js';
import {renderMessageTab,renderMessagePanel} from './christmas-2026-message.js';
import {renderChristmasCampaign,christmasMessageBoard,christmasDetailPath,christmasLoginPath,CHRISTMAS_CAMPAIGN_CSS,CHRISTMAS_MESSAGE_JS} from './christmas-2026-campaign.js';
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const keyPattern=/^(?:261225-christmas-(?:worship|open-table|cooperation)|2612(?:18|19|20|21|22|23|24)-christmas-outreach-(?:am|pm))$/;
const dateTime=(value,english=false)=>{
  if(!value)return '';
  const d=new Date(value);
  return Number.isFinite(d.getTime())?new Intl.DateTimeFormat(english?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(d):'';
};
function eventCard(row,english=false){
  const kind=row.activity_key.endsWith('-worship')?'worship':'table';
  const title=escapeHtml(christmasRowText(row.title,'title',english)),summary=escapeHtml(christmasRowText(row.summary,'summary',english)),venue=escapeHtml(christmasRowText(row.venue,'venue',english));
  const capacity=Number.isInteger(row.capacity)&&row.capacity>0?row.capacity:null;
  const remaining=Number.isInteger(row.remaining)&&row.remaining>=0?Math.min(row.remaining,capacity??row.remaining):null;
  const start=dateTime(row.starts_at,english),end=dateTime(row.ends_at,english);
  return '<article class="service-card christmas-visual-card">'+christmasScene(kind)+'<div class="christmas-visual-copy"><h3>'+title+'</h3><p class="christmas-card-time">'+escapeHtml(start)+(end?' ~ '+escapeHtml(end):'')+'</p><p>'+venue+'</p>'+
    (capacity===null?'':english?'<p>Capacity: '+capacity+(remaining===null?'':' · Available: '+remaining)+'</p>':'<p>정원 '+capacity+'명'+(remaining===null?'':' · 잔여 '+remaining+'명')+'</p>')+
    (english?'<p>Free admission</p>':'<p>참가비 무료</p>')+
    (summary?'<details class="christmas-more"><summary>'+(english?'Details':'자세히')+'</summary><p>'+summary+'</p></details>':'')+'</div></article>';
}
function visualRoles(english){
 const items=[['mascot','인형탈','Mascot costumes'],['card','초대장 나눔','Invitation cards'],['interpretation','통역·안내','Interpretation & guidance'],['safety','안전 동행','Safety support']];
 return '<div class="christmas-role-grid">'+items.map(([key,ko,en])=>'<div class="christmas-role-card">'+christmasScene(key)+'<strong>'+escapeHtml(english?en:ko)+'</strong></div>').join('')+'</div>';
}
function outreachSchedule(rows,english){
 const days=[...new Set(rows.map(a=>a.activity_key.slice(4,6)))];
 const timeOnly=value=>{const d=new Date(value);return value&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat(english?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(d):'';};
 const venues=[...new Set(rows.map(a=>String(a.venue||'')).filter(Boolean))];
 const summaries=[...new Set(rows.map(a=>String(a.summary||'')).filter(Boolean))];
 return '<div class="christmas-outreach-schedule"><h3>'+(english?'Session schedule':'활동 일정')+'</h3>'+
  (venues.length===1?'<p class="christmas-venue">'+escapeHtml(christmasRowText(venues[0],'venue',english))+'</p>':'')+
  days.map(day=>'<div class="christmas-session-day"><strong>'+(english?'Dec '+day:'12월 '+day+'일')+'</strong><div class="christmas-session-slots">'+rows.filter(a=>a.activity_key.slice(4,6)===day).map(a=>{
   const title=escapeHtml(christmasRowText(a.title,'title',english));
   const remaining=Number.isInteger(a.remaining)&&a.remaining>=0?a.remaining:null;
   const capacity=Number.isInteger(a.capacity)&&a.capacity>0?a.capacity:null;
   return '<div class="christmas-session-slot" aria-label="'+title+'"><b>'+escapeHtml(timeOnly(a.starts_at))+(a.ends_at?'–'+escapeHtml(timeOnly(a.ends_at)):'')+'</b><small>'+
    (a.registration_open!==true?(english?'Closed':'마감'):remaining===null?(english?'Open':'접수 중'):remaining===0?(english?'Waitlist':'대기 신청'):(english?'Available: '+remaining+(capacity?' / '+capacity:''):'잔여 '+remaining+(capacity?' / '+capacity:'')+'명'))+
    '</small>'+(venues.length>1&&a.venue?'<span>'+escapeHtml(christmasRowText(a.venue,'venue',english))+'</span>':'')+'</div>';
  }).join('')+'</div></div>').join('')+
  (summaries.length?'<details class="christmas-more"><summary>'+(english?'Activity details':'활동 상세 안내')+'</summary>'+summaries.map(s=>'<p>'+escapeHtml(christmasRowText(s,'summary',english))+'</p>').join('')+'</details>':'')+'</div>';
}
function scheduleChoices(rows,english=false){
  const label=(a,short=false)=>'<label class="check-row christmas-choice"><input type="checkbox" name="activity" value="'+escapeHtml(a.activity_key)+'"><span>'+escapeHtml(short?(a.activity_key.endsWith('-am')?(english?'10 am':'오전 10:00'):(english?'2 pm':'오후 14:00')):a.activity_key.endsWith('-worship')?(english?'Christmas Worship · 11 am':'성탄기념예배 · 11:00'):(english?'Christmas Open Table · 3–5 pm':'성탄 식탁나눔 · 15:00~17:00'))+'</span></label>';
  const main=rows.filter(a=>!a.activity_key.includes('-outreach-')),out=rows.filter(a=>a.activity_key.includes('-outreach-'));
  const days=[...new Set(out.map(a=>a.activity_key.slice(4,6)))];
  return '<fieldset class="christmas-schedule-choices"><legend>참여 일정 (복수 선택)</legend>'+main.map(a=>label(a)).join('')+
    (out.length?'<details class="christmas-day-picker"><summary>거리 홍보활동 일정 선택 <small>12월 18~24일</small></summary>'+days.map(day=>'<div class="christmas-day-row"><strong>'+(english?'Dec '+escapeHtml(day):'12월 '+escapeHtml(day)+'일')+'</strong><div>'+out.filter(a=>a.activity_key.slice(4,6)===day).map(a=>label(a,true)).join('')+'</div></div>').join('')+'</details>':'')+'</fieldset>';
}
const guestIdentity='<div class="field-grid"><label>이름<input name="guestName" autocomplete="name" maxlength="80" required></label><label>이메일 (나중에 로그인할 계정)<input name="email" type="email" autocomplete="email" maxlength="254" required></label><label>연락처 (선택)<input name="phone" type="tel" autocomplete="tel" maxlength="40"></label><label class="christmas-honeypot" aria-hidden="true">웹사이트<input name="website" tabindex="-1" autocomplete="off"></label></div>';
const guestConsent='<label class="check-row"><input type="checkbox" name="consent" required><span>행사 접수·연락 및 추후 본인 확인을 위한 개인정보 수집·이용에 동의합니다. 신청자는 만 14세 이상이거나 보호자입니다. 만 14세 미만은 보호자가 대신 신청해 주세요.</span></label><p class="christmas-privacy-note">수집 항목: 이름, 이메일, 선택 연락처, 신청 정보. 행사 운영 및 본인 신청 연결에 사용합니다. 접수번호를 보관해 주세요.</p>';


export function renderMissionChristmas2026(catalog,{lang='ko',site='mission',orderSheets}={}){
  const church=site==='church';site=church?'church':'mission';
  const english=christmasEnglish(lang);
  const rows=Array.isArray(catalog?.activities)?catalog.activities.filter(a=>a&&keyPattern.test(String(a.activity_key))):[];
  if(!rows.length)return null;
  const main=rows.filter(a=>a.activity_key.startsWith('261225-')&&!a.activity_key.endsWith('-cooperation'));
  const outreach=rows.filter(a=>a.activity_key.includes('-outreach-'));
  const openRows=rows.filter(a=>!a.activity_key.endsWith('-cooperation')&&a.registration_open===true&&new Date(a.starts_at).getTime()>Date.now());
  const partner=rows.find(a=>a.activity_key==='261225-christmas-cooperation'&&a.registration_open===true&&new Date(a.starts_at).getTime()>Date.now());
  const partnerForm=partner?'<form class="apply-form" data-christmas-partner><label>기관·단체명<input name="organization" maxlength="120" required></label><label>협력 희망 내용<textarea name="details" maxlength="340" rows="4" required></textarea></label><p>담당자의 기존 에코디 계정 연락처를 사용합니다. 협력 문의는 행사 참석 신청과 별개입니다.</p><label class="check-row"><input type="checkbox" name="consent" required><span>협력 문의 운영·연락을 위한 정보 이용 동의</span></label><button type="submit" class="apply-submit" disabled>협력 문의 접수·변경</button><button type="button" class="button secondary" data-christmas-partner-cancel disabled>협력 문의 취소</button></form><p data-christmas-partner-status role="status" aria-live="polite"></p>':'<p>협력 문의 접수 준비 중입니다.</p>';
  const form=openRows.length?'<form class="apply-form" data-christmas-form>'+scheduleChoices(openRows,english)+'<div class="field-grid"><label>본행사 참여 인원 (본인 포함)<input name="partySize" type="number" min="1" max="20" value="1" required></label><label>홍보활동 희망 역할<select name="role"><option value="participant">현장에 맞게 참여</option><option value="mascot">캐릭터 인형탈</option><option value="card">초대장 나눔</option><option value="interpretation">통역·안내</option><option value="safety">안전 동행</option><option value="support">현장 지원</option></select></label><label class="field-wide">기타 필요한 사항 (선택)<textarea name="note" maxlength="500" rows="3"></textarea></label></div><div class="christmas-member-contact" data-member-contact hidden><label>연락처 (휴대폰 또는 이메일)<input name="contact" maxlength="120" autocomplete="tel" inputmode="text"></label><p>에코디 계정에 연락처가 없어 한 번만 입력해 주세요. 입력한 연락처는 내 계정에 저장됩니다.</p></div><p>홍보활동은 회차당 본인 1명만 신청됩니다.</p><label class="check-row"><input type="checkbox" name="consent" required><span>기존 에코디 계정 정보와 신청 정보를 행사 운영·연락에 이용하는 데 동의합니다.</span></label><button type="submit" class="apply-submit" disabled>참여 신청·변경</button><button type="button" class="button secondary" data-christmas-cancel disabled>선택 회차 취소</button></form>':'<p>온라인 신청 기능은 운영 검증 후 공개됩니다. 현재 행사 참여 신청은 받지 않습니다.</p>';
  const guestReady=catalog?.guest_registration_ready===true;
  const guestForm=guestReady&&openRows.length?'<form class="apply-form christmas-guest-form" data-christmas-guest="event" hidden>'+guestIdentity+scheduleChoices(openRows,english)+'<div class="field-grid"><label>본행사 참여 인원 (본인 포함)<input name="partySize" type="number" min="1" max="20" value="1" required></label><label>홍보활동 희망 역할<select name="role"><option value="participant">현장에 맞게 참여</option><option value="mascot">캐릭터 인형탈</option><option value="card">초대장 나눔</option><option value="interpretation">통역·안내</option><option value="safety">안전 동행</option><option value="support">현장 지원</option></select></label><label class="field-wide">기타 필요한 사항 (선택)<textarea name="note" maxlength="500" rows="2"></textarea></label></div><p>홍보활동은 회차당 본인 1명만 신청됩니다.</p>'+guestConsent+'<button class="apply-submit" type="submit">참여 신청 접수</button><div data-guest-result role="status" aria-live="polite"></div></form>':'';
  const guestPartner=guestReady&&partner?'<form class="apply-form christmas-guest-form" data-christmas-guest="cooperation" hidden><h3>기관·단체 협력 신청</h3>'+guestIdentity+'<label>기관·단체명<input name="organization" maxlength="120" required></label><label>협력 희망 내용<textarea name="details" maxlength="340" rows="3" required></textarea></label>'+guestConsent+'<button class="apply-submit" type="submit">협력 문의 접수</button><div data-guest-result role="status" aria-live="polite"></div></form>':'';
  // CHRISTMAS-APPLY-TABS-001 (2026-12-20 소유자 지시): 신청 화면이 산만하지 않게 「회원으로 신청하기」·「비회원으로 신청하기」
  // 두 탭 버튼만 나란히 두고, 누른 쪽 양식만 연다. 같은 일정 선택이 두 번 보이지 않는다.
  const loginHref='/auth/?site=mission&amp;return_to=https%3A%2F%2Fekodi.kr%2Fmission%2Fchristmas%2F2026%23apply';
  const memberLogin='<div class="christmas-member-login" data-christmas-login><p>'+(english?'Sign in with your EKODI account to register, and to view, change or cancel your registrations.':'로그인하면 바로 신청하고, 신청내역을 확인·변경·취소할 수 있습니다.')+'</p><a class="button primary" href="'+loginHref+'">'+(english?'Sign in':'로그인')+'</a></div>';
  const claimForm=guestReady?'<details class="christmas-claim" data-christmas-claim-box hidden><summary>'+(english?'Link a registration I made as a guest':'비회원으로 신청했던 내역 연결')+'</summary><form data-christmas-claim hidden><label>비로그인 접수번호<input name="receipt" maxlength="48" pattern="[a-f0-9]{48}" autocomplete="off" required></label><button class="button secondary" type="submit">내 신청내역 연결</button><p data-claim-status role="status" aria-live="polite"></p></form></details>':'';
  const memberPane=memberLogin+form+'<p role="status" data-christmas-status aria-live="polite"></p><div data-christmas-my></div>'+claimForm;
  const applyBody=guestForm?'<div class="christmas-apply-switch" role="tablist" aria-label="'+(english?'How to register':'신청 방법')+'" data-apply-switch><button type="button" role="tab" id="apply-tab-member" aria-controls="apply-pane-member" aria-selected="false" data-apply-mode="member">'+(english?'Register as a member':'회원으로 신청하기')+'</button><button type="button" role="tab" id="apply-tab-guest" aria-controls="apply-pane-guest" aria-selected="false" data-apply-mode="guest">'+(english?'Register as a guest':'비회원으로 신청하기')+'</button></div><p class="christmas-apply-hint" data-apply-hint>'+(english?'Choose how to register above.':'위에서 신청 방법을 선택해 주세요.')+'</p><div class="christmas-apply-pane" id="apply-pane-member" role="tabpanel" aria-labelledby="apply-tab-member" data-apply-pane="member" hidden>'+memberPane+'</div><div class="christmas-apply-pane" id="apply-pane-guest" role="tabpanel" aria-labelledby="apply-tab-guest" data-apply-pane="guest" hidden><p class="christmas-guest-signed" data-guest-signed hidden>'+(english?'You are signed in. Please use “Register as a member”.':'지금 로그인되어 있습니다. 「회원으로 신청하기」를 이용해 주세요.')+'</p>'+guestForm+'</div>':'<div class="christmas-apply-pane" data-apply-pane="member">'+memberPane+'</div>';
  const html='<!doctype html><html lang="'+(english?'en':'ko')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="index,follow"><title>2026년 성탄기념예배 및 식탁나눔 | 에코디선교회</title><meta name="description" content="2026년 에코디 성탄기념예배와 이웃과 함께하는 성탄의 식탁, 사전 거리 초대장 나눔 안내"><link rel="canonical" href="https://ekodi.kr/mission/christmas/2026"><link rel="stylesheet" href="/mission/assets/site.css?v=christmas-shared-board-v1"><link rel="stylesheet" href="/mission/assets/shell.css"><link rel="stylesheet" href="'+CHRISTMAS_CAMPAIGN_CSS+'&amp;gallery=1"><script src="/mission/assets/shell.js?v=christmas-shared-v4" defer></script><script src="/mission/assets/christmas-2026.js?v=videos-v1" defer></script><script src="'+CHRISTMAS_MESSAGE_JS+'" defer></script></head><body>'+
    '<header class="mission-site-header"><a class="mission-brand" href="/mission"><span><strong>에코디선교회</strong><small>EKODI MISSION</small></span></a><nav aria-label="주요 메뉴" data-mission-nav></nav></header>'+
    '<main class="activity-detail event-page christmas-page" data-christmas-page data-christmas-site="'+site+'" data-christmas-locale="'+(english?'en':'ko-KR')+'">'+renderChristmasCampaign(english,{site,overview:false})+'<nav class="christmas-tabs" aria-label="성탄행사 세부 안내" data-christmas-tabs><a href="#outreach" data-christmas-tab="outreach">홍보활동</a><a href="#event-guide" data-christmas-tab="event-guide">예배·식탁나눔</a><a href="#live" data-christmas-tab="live" class="christmas-live-tab">'+(english?'Live broadcast':'라이브 방송')+'</a>'+renderMessageTab(english)+'<a href="#cooperation" data-christmas-tab="cooperation">기관·단체 협력</a><a href="#apply" data-christmas-tab="apply">신청·내 현황</a></nav>'+
    '<section class="services" id="event-guide" data-christmas-panel><div class="section-heading"><h2>성탄기념예배 및 식탁나눔</h2><p>2026년 12월 25일 금요일 · 무료 참가</p></div><div class="service-grid">'+main.map(a=>eventCard(a,english)).join('')+'</div><p><a class="button primary" href="#apply">예배·식탁나눔 신청</a> <a class="button secondary" href="#live">'+(english?'Watch live':'라이브 방송 보기')+'</a></p></section>'+
    '<section class="services" id="outreach" data-christmas-panel><div class="section-heading"><h2>성탄의 기쁨을 전하는 사람들</h2><p>'+(english?'Dec 18–24 · 2–5 people per team · Free':'12월 18~24일 · 회차별 2~5명 · 무료')+'</p></div>'+visualRoles(english)+'<!-- invitation-gallery-slot -->'+'<div class="christmas-print-admin" data-christmas-print-admin hidden><strong>'+(english?'Print artwork (super admin)':'인쇄 시안 관리 · 최고관리자')+'</strong><a class="button secondary" href="https://ekodi.kr/print/#print-banners">'+(english?'Banner artwork':'성탄 현수막 시안·견적')+'</a><a class="button secondary" href="https://ekodi.kr/print/#print-flyers">'+(english?'Invitation artwork':'말씀 초대장 500종 시안·견적')+'</a><a class="button secondary" href="https://ekodi.kr/print/#print-status">'+(english?'Quote status':'견적·주문 현황')+'</a></div>'+outreachSchedule(outreach,english)+'<p><a class="button primary" href="#apply">홍보활동 참여 신청</a></p></section>'+
    renderLivePanel(english)+renderMessagePanel(english)+'<section class="services" id="cooperation" data-christmas-panel><div class="section-heading"><h2>기관·단체 협력</h2></div><div class="christmas-partnership-visual">'+christmasScene('partnership')+'<div><strong>'+(english?'Food · Supplies · Volunteering · Interpretation':'음식 · 물품 · 봉사 · 통역')+'</strong><p>'+(english?'Churches, organizations and neighbors welcome.':'교회·기관·단체·지역 공동체를 환영합니다.')+'</p></div></div>'+'<p class="christmas-coop-hub-link"><a class="button primary" href="/'+site+'/christmas/2026/cooperation'+(english?'?lang=en':'')+'">'+(english?'Christmas Together in Our Community — all ways to cooperate →':'우리 동네, 함께 만드는 성탄 · 지역협력 전체 보기 →')+'</a></p>'+guestPartner+partnerForm+'</section>'+
    '<section class="apply-section" id="apply" data-christmas-panel aria-label="접수 안내"><h2>온라인 참여 신청</h2>'+renderPreregCard(english)+'<div class="christmas-apply-main christmas-apply-simple">'+applyBody+'</div></section><section class="christmas-messages-panel" id="messages" data-christmas-panel aria-label="'+(english?'Christmas messages':'성탄 격려 메시지')+'">'+christmasMessageBoard(english)+'</section></main>'+
    '<footer class="site-footer"><div><strong>에코디선교회</strong><p>말씀대로 살아내고, 곁을 내어주며, 사람과 공동체를 살려내는 선교.</p></div><p class="footnote">EKODI MISSION · ekodi.kr/mission</p></footer></body></html>';
  const localized=localizeChristmasMarkup(html,english).replace('<!-- invitation-gallery-slot -->',renderInvitationGallery(english))
    .replace('<a href="#apply" data-christmas-tab="apply">','<a href="#photos" data-christmas-tab="photos">'+(english?'Photos':'관련사진')+'</a>'+renderSlideshowTab(english)+renderVideosTab(english)+'<a href="#messages" data-christmas-tab="messages">'+(english?'Leave a Christmas message':'성탄축하 및 격려 메시지 남기기')+'</a><a href="#apply" data-christmas-tab="apply">')
    .replace('<section class="apply-section" id="apply"',renderPrepPhotos(english)+renderSlideshow(english)+renderVideos(english)+'<section class="apply-section" id="apply"')
    .replace('</section><section class="services" id="outreach"',renderOrderSheets(english,orderSheets)+'</section><section class="services" id="outreach"')
    .replace(/<a href="#apply" data-christmas-tab="apply">[^<]*<\/a>/,'');
  let result=localized.replaceAll('/auth/?site=mission&amp;return_to=https%3A%2F%2Fekodi.kr%2Fmission%2Fchristmas%2F2026%23apply',escapeHtml(christmasLoginPath(site,english)));
  if(church){
    result=result.replace('<link rel="canonical" href="https://ekodi.kr/mission/christmas/2026">','<link rel="canonical" href="https://ekodi.kr/church/christmas/2026">')
      .replace(/(<title>[^<]*)(에코디선교회|EKODI Mission)(<\/title>)/,(_,a,b,c)=>a+(english?'EKODI Church':'에코디교회')+c)
      .replace('class="mission-brand" href="/mission"','class="mission-brand" href="/church"')
      .replace(/(<a class="mission-brand"[^>]*><span><strong>)(에코디선교회|EKODI Mission)(<\/strong><small>)EKODI MISSION(<\/small>)/,(_,a,b,c,d)=>a+(english?'EKODI Church':'에코디교회')+c+'EKODI CHURCH'+d)
      .replace(/(<footer class="site-footer"><div><strong>)(에코디선교회|EKODI Mission)(<\/strong>)/,(_,a,b,c)=>a+(english?'EKODI Church':'에코디교회')+c)
      .replace('EKODI MISSION · ekodi.kr/mission','EKODI CHURCH · ekodi.kr/church');
  }
  return result;
}
