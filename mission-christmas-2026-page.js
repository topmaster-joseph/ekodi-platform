// #10593. Public catalog and authenticated self-service for the canonical Activity ledger.
// Public route is fail-closed until published records exist. No payment or fictitious sign-up.
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const keyPattern=/^(?:261225-christmas-(?:worship|open-table|cooperation)|2612(?:18|19|20|21|22|23|24)-christmas-outreach-(?:am|pm))$/;
const dateTime=value=>{
  if(!value)return '';
  const d=new Date(value);
  return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(d):'';
};
function eventCard(row){
  const title=escapeHtml(row.title),summary=escapeHtml(row.summary),venue=escapeHtml(row.venue);
  const capacity=Number.isInteger(row.capacity)&&row.capacity>0?row.capacity:null;
  const remaining=Number.isInteger(row.remaining)&&row.remaining>=0?Math.min(row.remaining,capacity??row.remaining):null;
  const start=dateTime(row.starts_at),end=dateTime(row.ends_at);
  return '<article class="service-card"><h3>'+title+'</h3><p>'+escapeHtml(start)+(end?' ~ '+escapeHtml(end):'')+'</p><p>'+venue+'</p><p>'+summary+'</p>'+
    (capacity===null?'':'<p>정원 '+capacity+'명'+(remaining===null?'':' · 잔여 '+remaining+'명')+'</p>')+
    '<p>참가비 무료</p></article>';
}
export function renderMissionChristmas2026(catalog){
  const rows=Array.isArray(catalog?.activities)?catalog.activities.filter(a=>a&&keyPattern.test(String(a.activity_key))):[];
  if(!rows.length)return null;
  const main=rows.filter(a=>a.activity_key.startsWith('261225-')&&!a.activity_key.endsWith('-cooperation'));
  const outreach=rows.filter(a=>a.activity_key.includes('-outreach-'));
  const openRows=rows.filter(a=>!a.activity_key.endsWith('-cooperation')&&a.registration_open===true&&new Date(a.starts_at).getTime()>Date.now());
  const partner=rows.find(a=>a.activity_key==='261225-christmas-cooperation'&&a.registration_open===true&&new Date(a.starts_at).getTime()>Date.now());
  const partnerForm=partner?'<form class="apply-form" data-christmas-partner><label>기관·단체명<input name="organization" maxlength="120" required></label><label>협력 희망 내용<textarea name="details" maxlength="340" rows="4" required></textarea></label><p>담당자의 기존 에코디 계정 연락처를 사용합니다. 협력 문의는 행사 참석 신청과 별개입니다.</p><label class="check-row"><input type="checkbox" name="consent" required><span>협력 문의 운영·연락을 위한 정보 이용 동의</span></label><button type="submit" class="apply-submit" disabled>협력 문의 접수·변경</button><button type="button" class="button secondary" data-christmas-partner-cancel disabled>협력 문의 취소</button></form><p data-christmas-partner-status role="status" aria-live="polite"></p>':'<p>협력 문의 접수 준비 중입니다.</p>';
  const form=openRows.length?'<form class="apply-form" data-christmas-form><fieldset><legend>참여할 일정 (복수 선택)</legend>'+openRows.map(a=>'<label class="check-row"><input type="checkbox" name="activity" value="'+escapeHtml(a.activity_key)+'"><span>'+escapeHtml(a.title)+' · '+escapeHtml(dateTime(a.starts_at))+'</span></label>').join('')+'</fieldset><div class="field-grid"><label>본행사 참여 인원 (본인 포함)<input name="partySize" type="number" min="1" max="20" value="1" required></label><label>홍보활동 희망 역할<select name="role"><option value="participant">현장에 맞게 참여</option><option value="mascot">캐릭터 인형탈</option><option value="card">초대장 나눔</option><option value="interpretation">통역·안내</option><option value="safety">안전 동행</option><option value="support">현장 지원</option></select></label><label class="field-wide">기타 필요한 사항 (선택)<textarea name="note" maxlength="500" rows="3"></textarea></label></div><p>홍보활동은 회차당 본인 1명만 신청됩니다.</p><label class="check-row"><input type="checkbox" name="consent" required><span>기존 에코디 계정 정보와 신청 정보를 행사 운영·연락에 이용하는 데 동의합니다.</span></label><button type="submit" class="apply-submit" disabled>참여 신청·변경</button><button type="button" class="button secondary" data-christmas-cancel disabled>선택 회차 취소</button></form>':'<p>온라인 신청 기능은 운영 검증 후 공개됩니다. 현재 이 페이지에서는 개인정보를 받지 않습니다.</p>';
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="index,follow"><title>2026년 성탄기념예배 및 식탁나눔 | 에코디선교회</title><meta name="description" content="2026년 에코디 성탄기념예배와 이웃과 함께하는 성탄의 식탁, 사전 거리 초대장 나눔 안내"><link rel="canonical" href="https://ekodi.kr/mission/christmas/2026"><link rel="stylesheet" href="/mission/assets/site.css"><link rel="stylesheet" href="/mission/assets/shell.css"><script src="/mission/assets/shell.js" defer></script><script src="/mission/assets/christmas-2026.js" defer></script></head><body>'+
    '<header class="mission-site-header"><a class="mission-brand" href="/mission"><span><strong>에코디선교회</strong><small>EKODI MISSION</small></span></a><nav aria-label="주요 메뉴" data-mission-nav></nav></header>'+
    '<main class="activity-detail event-page"><section class="open-table-hero"><div class="open-table-copy"><p class="eyebrow">CHRISTMAS 2026 · OPEN TABLE</p><h1>우리에게 오신 예수님, 함께 나누는 성탄의 식탁</h1><p>2026년 성탄, 예수님께서 우리에게 오신 기쁨을 함께 나누며 누구나 환대받는 식탁으로 초대합니다.</p><p>주최 에코디선교회 · 협력 에코디교회</p><div class="open-table-actions"><a class="button primary" href="#event-guide">예배·식탁나눔 안내</a><a class="button secondary" href="#outreach">홍보활동 안내</a><a class="button secondary" href="#cooperation">기관·단체 협력</a></div></div></section>'+
    '<section class="services" id="event-guide"><div class="section-heading"><h2>성탄기념예배 및 식탁나눔</h2><p>2026년 12월 25일 금요일 · 무료 참가</p></div><div class="service-grid">'+main.map(eventCard).join('')+'</div><p>함께 식사하고 서로의 이야기를 듣는 열린 식탁입니다.</p></section>'+
    '<section class="services" id="outreach"><div class="section-heading"><h2>성탄의 기쁨을 전하는 사람들</h2><p>12월 18~24일 · 캐릭터 인형탈 및 성탄 카드 초대장 나눔 · 회차별 최대 5명</p><p>인형탈 착용, 카드 배부, 통역 및 안내, 안전 동행에 함께할 분을 환영합니다. 실제 활동은 2명 이상으로 진행합니다.</p></div><div class="service-grid">'+outreach.map(eventCard).join('')+'</div></section>'+
    '<section class="services" id="cooperation"><div class="section-heading"><h2>기관·단체 협력</h2></div><p>성탄 식탁나눔의 취지에 공감하고 함께해 주실 교회, 기관, 단체, 지역 공동체를 환영합니다. 음식과 물품 나눔, 자원봉사, 통역, 행사 진행 등 다양한 방식으로 협력하실 수 있습니다.</p>'+partnerForm+'</section>'+
    '<section class="apply-section" aria-label="접수 안내"><h2>온라인 참여 신청</h2><p><a data-christmas-login href="/auth/?site=mission&amp;return_to=https%3A%2F%2Fekodi.kr%2Fmission%2Fchristmas%2F2026">에코디 통합 로그인</a></p>'+form+'<p role="status" data-christmas-status aria-live="polite"></p><div data-christmas-my></div></section></main>'+
    '<footer class="site-footer"><div><strong>에코디선교회</strong><p>말씀대로 살아내고, 곁을 내어주며, 사람과 공동체를 살려내는 선교.</p></div><p class="footnote">EKODI MISSION · ekodi.kr/mission</p></footer></body></html>';
}
