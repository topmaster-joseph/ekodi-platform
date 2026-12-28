// 우리 동네, 함께 만드는 성탄 — Community cooperation hub for Christmas 2026.
// Phase 1 (2026-12-13): one shared surface for /mission and /church, no new database.
// Every submission reuses the existing, audited Christmas cooperation ledger
// (activity 261225-christmas-cooperation, guest RPC with honeypot + DB rate limit),
// so admins see it in the existing Christmas admin snapshot. Nothing here invents
// partners, results or coordinates: unconfirmed items are labelled as such.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const COOP_PAGES=Object.freeze(['','join','calendar','map','proposals','sharing','stories']);
export const COOP_CSS='/mission/assets/christmas-2026-cooperation.css?v=3';
export const COOP_JS='/mission/assets/christmas-2026-cooperation.js?v=1';
export const COOP_HERO='/mission/assets/christmas-2026-prep-09.jpg';
const PATH_RE=/^\/(mission|church|ekodimission)\/christmas\/2026\/cooperation(?:\/(join|calendar|map|proposals|sharing|stories))?\/?$/;
/** Returns {site,page} for a hub path, or null. */
export function cooperationRoute(pathname){
 const m=String(pathname||'').match(PATH_RE);if(!m)return null;
 return {site:m[1]==='church'?'church':'mission',page:m[2]||''};
}
export const COOP_TYPES=Object.freeze([
 ['message','성탄축하 메시지','Christmas greetings'],['promotion','공동 홍보','Joint promotion'],['street','거리 성탄축하','Street celebration'],
 ['volunteer','자원봉사','Volunteering'],['music','음악·공연','Music & performance'],['media','사진·영상 제작','Photo & video'],
 ['interpret','외국어 통역','Interpretation'],['space','공간 제공','Venue'],['food','음식 제공','Food'],['goods','물품 나눔','Goods to share'],
 ['care','이웃 돌봄','Caring for neighbors'],['own','자체 성탄 프로그램','Own Christmas program'],['table','공동체 식탁','Community table'],
 ['giving','자발적 재정 후원','Voluntary giving'],['new','새로운 활동 제안','New idea']]);
export const PARTICIPANT_TYPES=Object.freeze([['church','교회','Church'],['person','개인','Individual'],['family','가족','Family'],['group','단체','Organization'],['shop','상가','Shop'],['company','기업','Company'],['other','기타','Other']]);
// Programme templates A–H (spec §7). Editing/adding by partners comes with the phase-2 module.
const PROGRAMS=[
 ['A','찾아가는 거리 성탄축하','Street Christmas greetings','팀당 최대 5명 · 오전 10~12시, 오후 2~4시 · 성탄카드·간식 · 안전 체크리스트','Up to 5 per team · 10–12 am, 2–4 pm · cards & snacks · safety checklist','street'],
 ['B','한 교회 한 가정 사랑나눔','One church, one family','식품·생필품·겨울용품 · 받는 가정의 신원과 사진은 공개하지 않습니다','Food, essentials, winter goods · recipients are never identified or photographed publicly','care'],
 ['C','열린 성탄식탁','Open Christmas table','12월 25일 15:00~17:00 기본 식탁(정원 50명, 무료) · 교회·단체 자체 식탁도 함께 안내','Dec 25, 3–5 pm main table (50 seats, free) · partner tables welcome','table'],
 ['D','우리 동네 성탄의 빛','Lights of our neighborhood','참여 교회·상가 성탄 장식 · 공개에 동의한 장소만 지도에 표시','Decorations at churches and shops · only consenting places appear on the map','space'],
 ['E','성탄축하 영상 릴레이','Christmas video relay','10~30초 · 한국어·영어 등 다국어 · 유튜브 링크 등록 · 초상권 동의 후 관리자 검토 공개','10–30 s · any language · YouTube link · published after consent and review','media'],
 ['F','찾아가는 성탄 작은 음악회','Pop-up Christmas concerts','찬양팀·개인 음악인 · 장소 사용 동의와 저작권 조건 확인','Worship teams & musicians · venue consent and music rights checked','music'],
 ['G','희년의 선물상자','Jubilee gift boxes','나눌 수 있는 물품과 필요한 물품을 연결 · 위생·부적합 물품은 받지 않습니다','Matching goods offered with needs · unsafe items are declined','goods'],
 ['H','성탄 소망나무','Christmas wish tree','감사·소망·응원 메시지 · 기존 성탄 메시지 게시판과 하나로 운영','Thanks, hopes and cheers · the same shared message board','message']];
// Proposal targets (spec §13). Shown only as goals; actual results are never inferred.
export const COOP_TARGETS=Object.freeze([['지역교회','Local churches',10,'곳',''],['지역단체','Local groups',10,'곳',''],['협력상가','Partner shops',20,'곳',''],['개인 봉사자','Volunteers',30,'명',''],['성탄축하 전달','People greeted',1000,'명',''],['사랑나눔','Families supported',30,'가정','']]);
// Only places whose address the operator has confirmed. Venue "예정" stays unlocated.
export const COOP_PLACES=Object.freeze([
 {key:'church',ko:'에코디교회',en:'EKODI Church',roleKo:'성탄기념예배 · 12월 25일 11:00',roleEn:'Christmas worship · Dec 25, 11 am',addressKo:'전남광주통합특별시 무안군 청계면 백련동1길 17-4',addressEn:'17-4 Baengnyeondong 1-gil, Cheonggye-myeon, Muan-gun, Jeonnam-Gwangju Special Metropolitan City',verified:true},
 {key:'table',ko:'비비큐 무안청계점 (예정)',en:'BBQ Muan Cheonggye (planned)',roleKo:'성탄 식탁나눔 · 12월 25일 15:00~17:00',roleEn:'Open table · Dec 25, 3–5 pm',addressKo:'',addressEn:'',verified:false}]);
const NAV=[['','지역협력','Overview'],['join','협력 신청','Join'],['calendar','공동 일정','Calendar'],['map','성탄활동 지도','Map'],['proposals','활동 제안','Propose'],['sharing','나눔 연결','Sharing'],['stories','활동 이야기','Stories']];
const base=site=>'/'+(site==='church'?'church':'mission')+'/christmas/2026';
const pageHref=(site,page,english)=>base(site)+'/cooperation'+(page?'/'+page:'')+(english?'?lang=en':'');
const timeFmt=(v,english)=>{const d=new Date(v);return v&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat(english?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(d):''};
const KEY_RE=/^(?:261225-christmas-(?:worship|open-table|cooperation)|2612(?:18|19|20|21|22|23|24)-christmas-outreach-(?:am|pm))$/;

function calendarItems(catalog,english){
 const rows=(Array.isArray(catalog?.activities)?catalog.activities:[]).filter(a=>a&&KEY_RE.test(String(a.activity_key))&&!String(a.activity_key).endsWith('-cooperation')&&a.starts_at);
 const label=a=>{const k=a.activity_key;if(k.endsWith('-worship'))return english?'Christmas worship':'성탄기념예배';if(k.endsWith('-open-table'))return english?'Christmas open table':'성탄 식탁나눔';return (english?'Street greetings ':'거리 성탄축하 ')+(k.endsWith('-am')?(english?'(AM)':'(오전)'):(english?'(PM)':'(오후)'));};
 const kind=a=>a.activity_key.includes('-outreach-')?'street':a.activity_key.endsWith('-worship')?'worship':'table';
 return rows.map(a=>({key:a.activity_key,kind:kind(a),title:label(a),start:a.starts_at,end:a.ends_at||'',open:a.registration_open===true,remaining:Number.isInteger(a.remaining)?a.remaining:null})).sort((x,y)=>Date.parse(x.start)-Date.parse(y.start));
}
function shell(site,page,english,body,{title,description}){
 const church=site==='church',t=(ko,en)=>english?en:ko,canonical='https://ekodi.kr'+pageHref(site,page,false);
 const brand=church?t('에코디교회','EKODI Church'):t('에코디선교회','EKODI Mission');
 const nav='<nav class="coop-subnav" aria-label="'+esc(t('지역협력 메뉴','Cooperation menu'))+'"><a class="coop-back" href="'+esc(base(site)+(english?'?lang=en':''))+'">← '+esc(t('성탄축하 메인','Christmas home'))+'</a>'+NAV.map(([p,ko,en])=>'<a href="'+esc(pageHref(site,p,english))+'"'+(p===page?' aria-current="page"':'')+'>'+esc(t(ko,en))+'</a>').join('')+'<span class="coop-lang"><a href="'+esc(pageHref(site,page,false))+'"'+(!english?' aria-current="true"':'')+' lang="ko">한국어</a><a href="'+esc(pageHref(site,page,true))+'"'+(english?' aria-current="true"':'')+' lang="en">English</a></span></nav>';
 return '<!doctype html><html lang="'+(english?'en':'ko')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="index,follow"><title>'+esc(title)+' | '+esc(brand)+'</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(canonical)+'">'+
  '<meta property="og:type" content="website"><meta property="og:title" content="'+esc(t('우리 동네, 함께 만드는 성탄','Christmas Together in Our Community'))+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(canonical)+'"><meta property="og:image" content="https://ekodi.kr'+COOP_HERO+'"><meta name="twitter:card" content="summary_large_image">'+
  '<link rel="stylesheet" href="/mission/assets/site.css?v=christmas-shared-board-v1"><link rel="stylesheet" href="/mission/assets/shell.css"><link rel="stylesheet" href="'+COOP_CSS+'"><script src="/mission/assets/shell.js?v=christmas-shared-v4" defer></script><script src="/my/vendor/qrcode.min.js?v=20261001-local-1" defer></script><script src="'+COOP_JS+'" defer></script></head><body>'+
  '<header class="mission-site-header"><a class="mission-brand" href="/'+(church?'church':'mission')+'"><span><strong>'+esc(brand)+'</strong><small>'+(church?'EKODI CHURCH':'EKODI MISSION')+'</small></span></a><nav aria-label="주요 메뉴" data-mission-nav></nav></header>'+
  '<main class="coop-page" data-coop-page="'+esc(page||'hub')+'" data-coop-site="'+site+'" data-coop-locale="'+(english?'en':'ko')+'">'+nav+body+'</main>'+
  '<footer class="site-footer"><div><strong>'+esc(brand)+'</strong><p>'+esc(t('말씀대로 살아내고 살려내는 공동체, 에코디.','EKODI — a community that lives the Word and brings life.'))+'</p></div><p class="footnote">'+(church?'EKODI CHURCH · ekodi.kr/church':'EKODI MISSION · ekodi.kr/mission')+'</p></footer></body></html>';
}
function hero(site,english){
 const t=(ko,en)=>esc(english?en:ko);
 return '<section class="coop-hero"><figure class="coop-hero-media"><img src="'+COOP_HERO+'" width="1400" height="1050" alt="'+t('12월 12일 성탄 준비모임에서 이웃들이 한 테이블에 둘러앉아 카드를 만드는 모습','Neighbors making Christmas cards around one table at the Dec 12 preparation meeting')+'" fetchpriority="high" decoding="async"><figcaption>'+t('실제 사진 · 12월 12일 성탄 준비모임','Real photo · Dec 12 preparation meeting')+'</figcaption></figure><div class="coop-hero-copy"><p class="coop-kicker">CHRISTMAS TOGETHER · 2026</p><h1>'+t('우리 동네, 함께 만드는 성탄','Christmas Together in Our Community')+'</h1><p class="coop-lead">'+t('함께 축하하고, 함께 나누고, 함께 살아가는 우리 동네.','Celebrating, sharing and living together in our neighborhood.')+'</p><p class="coop-sub" lang="en">Christmas Together in Our Community</p><div class="coop-actions"><a class="coop-btn primary" href="'+esc(pageHref(site,'join',english))+'">'+t('함께 참여하기','Join in')+'</a><a class="coop-btn" href="'+esc(pageHref(site,'join',english))+'#church">'+t('지역교회 및 단체 협력','Churches & groups')+'</a><a class="coop-btn" href="'+esc(pageHref(site,'proposals',english))+'">'+t('성탄활동 제안하기','Propose an activity')+'</a><a class="coop-btn" href="'+esc(pageHref(site,'calendar',english))+'">'+t('공동 일정 보기','See the calendar')+'</a></div></div></section>';
}
function hubBody(site,english,catalog,partners=null){
 const t=(ko,en)=>esc(english?en:ko),main=base(site)+(english?'?lang=en':'');
 const cards=[
  ['street',main+'#outreach','성탄 거리축하','Street celebration','12.18~24 · 기존 신청 그대로','Dec 18–24 · existing sign-up'],
  ['table',main+'#event-guide','열린 성탄식탁','Open table','12.25 15:00 · 정원 50명','Dec 25, 3 pm · 50 seats'],
  ['church',pageHref(site,'join',english)+'#church','지역교회 협력','Church partnership','교단·규모와 관계없이','Any denomination or size'],
  ['group',pageHref(site,'join',english),'개인·단체 협력','People & groups','한 사람 한 나눔','One person, one gift'],
  ['tree',main+'#messages','성탄 소망나무','Wish tree','감사·소망·응원 메시지','Thanks, hopes, cheers'],
  ['gift',pageHref(site,'sharing',english),'희년 사랑나눔','Jubilee sharing','나눔 물품과 필요 연결','Match gifts with needs'],
  ['live','/'+(site==='church'?'church':'mission')+'/live','성탄축하 방송','Christmas live','에코디 방송','EKODI Live'],
  ['calendar',pageHref(site,'calendar',english),'공동 일정','Calendar','확정된 일정만 공개','Confirmed events only'],
  ['map',pageHref(site,'map',english),'성탄활동 지도','Activity map','검증된 장소만 표시','Verified places only'],
  ['idea',pageHref(site,'proposals',english),'활동 제안 및 참여','Propose & join','새로운 지역 활동','New local ideas']];
 const values=[['에클레시아','Ecclesia','지역사회 속으로 찾아가는 교회','A church that goes into its neighborhood'],['코이노니아','Koinonia','함께 먹고 나누는 공동체','A community that eats and shares together'],['디아스포라','Diaspora','국적과 문화를 넘어서는 환대','Welcome across nations and cultures'],['희년','Jubilee','나눔과 회복으로 지역 살리기','Restoring the neighborhood through sharing']];
 const principles=[['교단과 교회 규모에 관계없이 참여','Any denomination, any size'],['개인·단체는 종교와 국적에 관계없이 참여','People and groups of any faith or nationality'],['각 교회·단체의 독립성과 자율성 보장','Each church and group stays independent'],['기존 성탄예배와 자체 행사 존중','Your own services and events come first'],['회비·후원금·예배 참석 강요 없음','No fees, donations or attendance required'],['공공기관 협력과 종교활동의 예산·사업 범위 구분','Public partnerships kept separate from worship budgets'],['모든 참여기관의 동의와 개인정보 보호','Consent of every partner; privacy protected']];
 const items=calendarItems(catalog,english).filter(x=>!x.key.includes('-outreach-'));
 return hero(site,english)+
  '<section class="coop-section"><div class="coop-grid coop-menu">'+cards.map(([icon,href,ko,en,sko,sen])=>'<a class="coop-card" data-coop-icon="'+icon+'" href="'+esc(href)+'"><strong>'+t(ko,en)+'</strong><span>'+t(sko,sen)+'</span></a>').join('')+'</div></section>'+
  '<section class="coop-section coop-slogan"><p class="coop-quote">'+t('한 교회 한 활동, 한 단체 한 활동, 한 사람 한 나눔.','One church, one activity. One group, one activity. One person, one gift.')+'</p><p>'+t('모든 활동에 참여할 필요는 없습니다. 가능한 작은 일 하나로 함께해 주세요.','You don’t need to do everything — one small thing is enough.')+'</p></section>'+
  '<section class="coop-section"><h2>'+t('함께 지키는 마음','What we hold together')+'</h2><div class="coop-grid coop-values">'+values.map(([ko,en,dko,den])=>'<div class="coop-value"><strong>'+t(ko,en)+'</strong><span>'+t(dko,den)+'</span></div>').join('')+'</div><ul class="coop-principles">'+principles.map(([ko,en])=>'<li>'+t(ko,en)+'</li>').join('')+'</ul><p class="coop-note">'+t('에코디는 활동을 소유하거나 통제하지 않고, 사람과 공동체와 자원을 연결하고 돕습니다.','EKODI does not own or control the activities; it connects and supports people, communities and resources.')+'</p></section>'+
  '<section class="coop-section"><h2>'+t('함께할 수 있는 프로그램','Programs you can join')+'</h2><div class="coop-grid coop-programs">'+PROGRAMS.map(([code,ko,en,dko,den,type])=>'<article class="coop-program"><span class="coop-code">'+code+'</span><h3>'+t(ko,en)+'</h3><p>'+t(dko,den)+'</p><a href="'+esc(pageHref(site,'join',english))+'?type='+type+'">'+t('이 활동으로 참여','Join this')+' →</a></article>').join('')+'</div></section>'+
  '<section class="coop-section coop-split"><div><h2>'+t('2026 성탄 주요 일정','Key dates')+'</h2><ul class="coop-timeline">'+(items.length?items.map(x=>'<li><b>'+esc(timeFmt(x.start,english))+'</b><span>'+esc(x.title)+'</span></li>').join(''):'<li>'+t('일정 정보를 불러오지 못했습니다.','Schedule unavailable.')+'</li>')+'<li><b>'+t('12월 19~25일','Dec 19–25')+'</b><span>'+t('집중 활동기간','Focus week')+'</span></li></ul><p class="coop-note">'+t('모든 행사 무료. 확정되지 않은 모임은 공개하지 않습니다.','All free. Unconfirmed meetings are not listed.')+'</p></div><div><h2>'+t('2026 협력 목표','2026 goals')+'</h2><p class="coop-goal-flag">'+t('제안 목표입니다 · 실제 실적이 아닙니다','Proposed goals — not results')+'</p><dl class="coop-goals">'+COOP_TARGETS.map(([ko,en,n,uk])=>'<div><dt>'+t(ko,en)+'</dt><dd>'+esc(n.toLocaleString('ko-KR'))+(english?'':esc(uk))+'</dd></div>').join('')+'</dl><p class="coop-note">'+t('실제 참여 현황은 참여가 확인된 뒤에만 집계해 공개합니다.','Actual participation is published only after it is confirmed.')+'</p></div></section>'+
  partnersSection(english,partners)+shareBox(site,english);
}
const PARTNER_TYPE={church:['교회','Church'],group:['단체','Group'],shop:['상가','Shop'],person:['개인','Individual'],family:['가족','Family'],company:['기업','Company'],public:['공공기관','Public body'],other:['기타','Other']};
/** Partners arrive already filtered by the database (confirmed + consented). null = list unavailable. */
function partnersSection(english,partners){
 const t=(ko,en)=>esc(english?en:ko);
 if(!Array.isArray(partners))return '';
 const list=partners.filter(p=>p&&typeof p.name==='string'&&p.name.trim()).slice(0,60);
 return '<section class="coop-section coop-partners" data-coop-partners="'+list.length+'"><h2>'+t('함께하는 교회·단체','Partners')+'</h2>'+(list.length?'<ul class="coop-partner-list">'+list.map(p=>{const ty=PARTNER_TYPE[p.type]||PARTNER_TYPE.other;return '<li><strong>'+esc(p.name)+'</strong><span>'+t(ty[0],ty[1])+(p.area?' · '+esc(p.area):'')+'</span>'+(p.note?'<small>'+esc(p.note)+'</small>':'')+'</li>'}).join('')+'</ul>':'<p class="coop-note">'+t('참여가 확정되고 공개에 동의한 교회·단체가 이곳에 표시됩니다. 첫 번째 동역자가 되어 주세요.','Churches and groups appear here once they confirm and agree to be shown. Be the first!')+'</p>')+'</section>';
}
function shareBox(site,english){
 const t=(ko,en)=>esc(english?en:ko),url='https://ekodi.kr'+pageHref(site,'',false);
 return '<section class="coop-section coop-share" data-coop-share data-share-url="'+esc(url)+'"><div><h2>'+t('협력 제안 공유하기','Share this invitation')+'</h2><p>'+t('교회·단체·이웃에게 이 페이지를 전해 주세요. 공유는 받는 분이 직접 열어 보는 방식이며, 에코디가 대신 메시지를 보내지 않습니다.','Pass this page on. Sharing only hands over the link; EKODI never sends messages on your behalf.')+'</p><div class="coop-share-actions"><button type="button" class="coop-btn primary" data-share="native">'+t('공유하기 (카카오톡 등)','Share (KakaoTalk, etc.)')+'</button><button type="button" class="coop-btn" data-share="copy">'+t('링크 복사','Copy link')+'</button><a class="coop-btn" data-share="sms" href="sms:?&body='+esc(encodeURIComponent((english?'Christmas Together in Our Community ':'우리 동네, 함께 만드는 성탄 ')+url))+'">'+t('문자','SMS')+'</a><a class="coop-btn" data-share="mail" href="mailto:?subject='+esc(encodeURIComponent(english?'Christmas Together in Our Community':'우리 동네, 함께 만드는 성탄'))+'&body='+esc(encodeURIComponent(url))+'">'+t('이메일','Email')+'</a><button type="button" class="coop-btn" data-share="print">'+t('제안서 인쇄·PDF','Print / PDF')+'</button></div><p class="coop-share-url">'+esc(url)+'</p><p data-share-status role="status" aria-live="polite"></p></div><div class="coop-qr" data-coop-qr aria-label="'+t('이 페이지 QR코드','QR code for this page')+'"></div></section>';
}
function typeChecks(english,name='coopType'){
 return '<fieldset class="coop-checks"><legend>'+esc(english?'How would you like to help? (choose any)':'협력 유형 (복수 선택)')+'</legend>'+COOP_TYPES.map(([k,ko,en])=>'<label><input type="checkbox" name="'+name+'" value="'+k+'"><span>'+esc(english?en:ko)+'</span></label>').join('')+'</fieldset>';
}
function contactFields(english){
 const t=(ko,en)=>esc(english?en:ko);
 return '<div class="coop-fields"><label>'+t('담당자명','Contact name')+' *<input name="guestName" maxlength="80" autocomplete="name" required></label><label>'+t('이메일','Email')+' *<input name="email" type="email" maxlength="254" autocomplete="email" required></label><label>'+t('연락처 (선택)','Phone (optional)')+'<input name="phone" type="tel" maxlength="40" inputmode="tel" autocomplete="tel"></label></div>'+
  '<label class="coop-honeypot" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>'+
  '<fieldset class="coop-checks coop-visibility"><legend>'+t('공개 범위','Visibility')+'</legend><label><input type="radio" name="visibility" value="private" checked><span>'+t('비공개 (운영자만 확인)','Private (organizers only)')+'</span></label><label><input type="radio" name="visibility" value="name"><span>'+t('기관·단체명만 공개 동의','Show only our name')+'</span></label></fieldset>'+
  '<label class="coop-consent"><input type="checkbox" name="consent" required><span>'+t('[필수] 협력 연락과 운영을 위해 이름·이메일·연락처를 수집·이용하는 데 동의합니다. 연락처와 담당자 정보는 공개되지 않으며, 행사 종료 후 운영 기준에 따라 파기됩니다.','[Required] I agree that my name, email and phone are used to coordinate this cooperation. Contact details are never published and are deleted after the event per our retention policy.')+'</span></label>'+
  '<p class="coop-note">'+t('로그인 없이 접수됩니다. 접수 후 수정·취소와 지속 관리는 같은 이메일 계정으로 로그인해 접수번호를 연결하면 됩니다.','No sign-in needed. To edit or cancel later, sign in with an EKODI account using the same email and link your receipt number.')+'</p>';
}
function joinBody(site,english){
 const t=(ko,en)=>esc(english?en:ko);
 return '<section class="coop-section coop-form-wrap" id="church"><h1>'+t('협력 신청','Join the cooperation')+'</h1><p class="coop-lead">'+t('교회, 개인, 가족, 단체, 상가 누구나 원하는 방식으로 함께할 수 있습니다.','Churches, individuals, families, groups and shops are all welcome, in whatever way suits you.')+'</p>'+
  '<form class="coop-form" data-coop-form="join" novalidate><fieldset class="coop-checks coop-radio"><legend>'+t('참여 유형','Participant type')+' *</legend>'+PARTICIPANT_TYPES.map(([k,ko,en],i)=>'<label><input type="radio" name="ptype" value="'+k+'"'+(i===0?' checked':'')+'><span>'+t(ko,en)+'</span></label>').join('')+'</fieldset>'+
  '<div class="coop-fields"><label>'+t('교회·단체명 (개인은 비워 두세요)','Church / group name (blank for individuals)')+'<input name="organization" maxlength="80"></label><label>'+t('교단·소속 (해당 시)','Denomination / affiliation (if any)')+'<input name="affiliation" maxlength="40"></label><label>'+t('활동지역','Area')+'<input name="area" maxlength="40" placeholder="'+t('예: 청계면 도림리','e.g. Cheonggye-myeon')+'"></label><label>'+t('참여 가능 인원','People available')+'<input name="people" type="number" min="1" max="20" value="1"></label><label class="coop-wide">'+t('참여 가능 날짜·시간','Available dates & times')+'<input name="when" maxlength="60" placeholder="'+t('예: 12/20 오후, 12/24 오전','e.g. Dec 20 pm, Dec 24 am')+'"></label></div>'+
  typeChecks(english)+
  '<div class="coop-fields"><label class="coop-wide">'+t('제공 가능한 자원','What you can offer')+'<input name="offer" maxlength="80" placeholder="'+t('예: 찬양팀 5명, 떡 2말, 공간','e.g. 5 singers, rice cakes, a room')+'"></label><label class="coop-wide">'+t('필요한 지원','Support you need')+'<input name="need" maxlength="60"></label><label class="coop-wide">'+t('추가 제안','Anything else')+'<textarea name="details" maxlength="120" rows="3"></textarea></label></div>'+
  contactFields(english)+'<button class="coop-btn primary coop-submit" type="submit">'+t('협력 신청 접수','Submit')+'</button><div class="coop-result" data-coop-result role="status" aria-live="polite"></div></form>'+
  '<p class="coop-note">'+t('신청 내용은 에코디 성탄 협력 담당자가 확인한 뒤 연락드립니다. 참여 동의가 확인되기 전에는 어떤 기관명도 공개 협력기관으로 표시하지 않습니다. 문의: 010-3501-8542','The EKODI Christmas team will contact you. No organization is shown as a partner before its consent is confirmed. Contact: 010-3501-8542')+'</p></section>';
}
function proposalBody(site,english){
 const t=(ko,en)=>esc(english?en:ko);
 const flow=[['제안 검토','Review'],['협력자 모집','Find partners'],['일정 확정','Confirm date'],['실행','Run it'],['결과 공유','Share results']];
 return '<section class="coop-section coop-form-wrap"><h1>'+t('성탄활동 제안하기','Propose a Christmas activity')+'</h1><p class="coop-lead">'+t('우리 동네에 필요한 성탄 활동을 누구나 제안할 수 있습니다.','Anyone can propose a Christmas activity for our neighborhood.')+'</p><ol class="coop-flow">'+flow.map(([ko,en])=>'<li>'+t(ko,en)+'</li>').join('')+'</ol>'+
  '<form class="coop-form" data-coop-form="proposal" novalidate><input type="hidden" name="coopType" value="new"><div class="coop-fields"><label class="coop-wide">'+t('활동 제목','Title')+' *<input name="title" maxlength="50" required></label><label class="coop-wide">'+t('활동 취지','Purpose')+'<textarea name="details" maxlength="120" rows="3"></textarea></label><label>'+t('예정 일시','When')+'<input name="when" maxlength="40"></label><label>'+t('장소','Where')+'<input name="area" maxlength="40"></label><label>'+t('모집 인원','People needed')+'<input name="people" type="number" min="1" max="20" value="1"></label><label>'+t('예상 예산 (원)','Budget (KRW)')+'<input name="budget" maxlength="20" inputmode="numeric"></label><label class="coop-wide">'+t('필요한 자원·협력 요청','Resources & help needed')+'<input name="need" maxlength="60"></label><label class="coop-wide">'+t('제안기관 (개인은 비워 두세요)','Proposing group (blank for individuals)')+'<input name="organization" maxlength="80"></label></div>'+contactFields(english)+'<button class="coop-btn primary coop-submit" type="submit">'+t('활동 제안 접수','Submit proposal')+'</button><div class="coop-result" data-coop-result role="status" aria-live="polite"></div></form>'+
  '<p class="coop-note">'+t('제안은 운영자 검토 후 공개 여부를 정합니다. 공개된 제안에 공동참여하거나 자원을 보태는 기능은 다음 단계에서 열립니다. 지금은 협력 신청서에 해당 제안 제목을 적어 함께할 수 있습니다.','Proposals are published after review. Joining a published proposal online comes in the next phase; for now, mention its title in the join form.')+'</p></section>';
}
function sharingBody(site,english){
 const t=(ko,en)=>esc(english?en:ko);
 return '<section class="coop-section coop-form-wrap"><h1>'+t('희년 나눔 연결','Jubilee sharing')+'</h1><p class="coop-lead">'+t('나눌 수 있는 물품과 필요한 물품을 이어 드립니다.','We connect goods you can give with needs in the neighborhood.')+'</p><ul class="coop-principles"><li>'+t('받는 분의 이름·주소·사진은 공개하지 않습니다.','Recipients’ names, addresses and photos are never published.')+'</li><li>'+t('중복 지원 조정은 권한 있는 담당자 사이에서 최소한의 정보로만 합니다.','Only authorized coordinators share the minimum needed to avoid duplication.')+'</li><li>'+t('유통기한이 지났거나 위생상 부적합한 물품은 받지 않습니다.','Expired or unsafe items are declined.')+'</li></ul>'+
  '<form class="coop-form" data-coop-form="sharing" novalidate><fieldset class="coop-checks coop-radio"><legend>'+t('나눔 방향','Direction')+' *</legend><label><input type="radio" name="direction" value="give" checked><span>'+t('나눌 물품이 있어요','I can give')+'</span></label><label><input type="radio" name="direction" value="need"><span>'+t('필요한 물품이 있어요','We need something')+'</span></label></fieldset><input type="hidden" name="coopType" value="goods"><div class="coop-fields"><label class="coop-wide">'+t('물품과 수량','Items & quantity')+' *<input name="offer" maxlength="80" required placeholder="'+t('예: 쌀 10kg 3포, 겨울 담요 5장','e.g. 3 bags of rice, 5 blankets')+'"></label><label>'+t('전달 가능 지역','Area')+'<input name="area" maxlength="40"></label><label>'+t('가능한 날짜','When')+'<input name="when" maxlength="40"></label><label class="coop-wide">'+t('기관·단체명 (개인은 비워 두세요)','Group name (blank for individuals)')+'<input name="organization" maxlength="80"></label><label class="coop-wide">'+t('참고사항 (받는 분 개인정보는 적지 마세요)','Notes (no recipient personal data)')+'<textarea name="details" maxlength="120" rows="2"></textarea></label></div>'+contactFields(english)+'<button class="coop-btn primary coop-submit" type="submit">'+t('나눔 접수','Submit')+'</button><div class="coop-result" data-coop-result role="status" aria-live="polite"></div></form></section>';
}
function calendarBody(site,english,catalog){
 const t=(ko,en)=>esc(english?en:ko),items=calendarItems(catalog,english);
 const days=[...new Set(items.map(x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date(x.start))))];
 const filters=[['all','전체','All'],['worship','성탄예배','Worship'],['table','성탄식탁','Open table'],['street','거리축하','Street']];
 return '<section class="coop-section"><h1>'+t('공동 일정','Shared calendar')+'</h1><p class="coop-lead">'+t('공개가 확정된 일정만 보여 드립니다. 교회·단체의 자체 행사는 해당 기관의 승인 후 함께 표시됩니다.','Only confirmed public events are listed. Partner events appear after their own approval.')+'</p><div class="coop-filter" role="group" aria-label="'+t('활동별 보기','Filter')+'">'+filters.map(([k,ko,en],i)=>'<button type="button" data-coop-filter="'+k+'" aria-pressed="'+(i===0)+'">'+t(ko,en)+'</button>').join('')+'</div>'+
  (items.length?days.map(day=>'<div class="coop-day"><h2>'+esc(timeFmt(day+'T00:00:00+09:00',english).replace(/\s*\d{1,2}:\d{2}$/,'').replace(/\s*00:00$/,''))+'</h2><ul>'+items.filter(x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date(x.start))===day).map(x=>'<li data-coop-kind="'+x.kind+'"><b>'+esc(new Intl.DateTimeFormat(english?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(x.start)))+(x.end?'–'+esc(new Intl.DateTimeFormat(english?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(x.end))):'')+'</b><span>'+esc(x.title)+'</span><small>'+(x.open?(x.remaining===0?t('대기 신청','Waitlist'):t('접수 중','Open')):t('마감','Closed'))+'</small></li>').join('')+'</ul></div>').join(''):'<p>'+t('일정 정보를 불러오지 못했습니다.','Schedule unavailable.')+'</p>')+
  '<p><a class="coop-btn primary" href="'+esc(base(site)+(english?'?lang=en':'')+'#apply')+'">'+t('일정 참여 신청','Register for an event')+'</a></p></section>';
}
function mapBody(site,english){
 const t=(ko,en)=>esc(english?en:ko);
 return '<section class="coop-section"><h1>'+t('성탄활동 지도','Activity map')+'</h1><p class="coop-lead">'+t('주소가 확인되고 공개에 동의한 장소만 표시합니다. 개인 자택이나 나눔을 받는 가정의 위치는 표시하지 않습니다.','Only verified places that agreed to be shown appear here. Homes and recipient families are never shown.')+'</p><ul class="coop-places">'+COOP_PLACES.map(p=>'<li><strong>'+t(p.ko,p.en)+'</strong><span>'+t(p.roleKo,p.roleEn)+'</span>'+(p.verified?'<span>'+t(p.addressKo,p.addressEn)+'</span><a class="coop-btn" href="https://map.kakao.com/link/search/'+esc(encodeURIComponent(p.addressKo))+'" target="_blank" rel="noopener">'+t('카카오맵에서 보기','Open in Kakao Map')+'</a>':'<span class="coop-pending">'+t('장소 확정 후 주소를 공개합니다','Address will be shown once confirmed')+'</span>')+'</li>').join('')+'</ul><p class="coop-note">'+t('참여 교회·협력상가·공연 장소는 참여가 확정되고 주소가 검증되면 차례로 추가됩니다.','Partner churches, shops and concert spots are added once confirmed and verified.')+'</p></section>';
}
function storiesBody(site,english){
 const t=(ko,en)=>esc(english?en:ko),main=base(site)+(english?'?lang=en':'');
 return '<section class="coop-section"><h1>'+t('활동 이야기','Stories')+'</h1><p class="coop-lead">'+t('함께 준비하고 나눈 이야기를 모읍니다.','Stories of preparing and sharing together.')+'</p><div class="coop-grid coop-menu"><a class="coop-card" data-coop-icon="photo" href="'+esc(main)+'#photos"><strong>'+t('준비 사진','Preparation photos')+'</strong><span>'+t('실제 준비모임 사진','Real photos from our meetings')+'</span></a><a class="coop-card" data-coop-icon="tree" href="'+esc(main)+'#messages"><strong>'+t('성탄 소망나무','Wish tree')+'</strong><span>'+t('선교회·교회가 함께 보는 메시지','Messages shared on both sites')+'</span></a><a class="coop-card" data-coop-icon="live" href="/'+(site==='church'?'church':'mission')+'/live"><strong>'+t('성탄축하 방송','Christmas live')+'</strong><span>EKODI Live</span></a></div><p class="coop-note">'+t('활동 결과 사진은 본인(미성년자는 보호자)과 받는 분의 동의를 확인한 뒤 공개합니다.','Result photos are published only with consent (guardian consent for minors).')+'</p></section>';
}
export function renderCooperationPage(catalog,{site='mission',page='',lang='ko',partners=null}={}){
 site=site==='church'?'church':'mission';if(!COOP_PAGES.includes(page))return null;
 const english=String(lang).toLowerCase().startsWith('en');
 const t=(ko,en)=>english?en:ko;
 const meta={
  '':[t('우리 동네, 함께 만드는 성탄','Christmas Together in Our Community'),t('지역교회와 개인·단체가 함께 성탄의 기쁨을 나누는 청계면 지역협력 플랫폼','An open platform where churches, people and groups share Christmas joy in Cheonggye-myeon')],
  join:[t('협력 신청','Join the cooperation'),t('교회·개인·단체·상가 누구나 원하는 방식으로 성탄 협력에 참여하세요.','Churches, people, groups and shops can join in any way.')],
  calendar:[t('공동 일정','Shared calendar'),t('2026 성탄 공동 일정','Christmas 2026 shared calendar')],
  map:[t('성탄활동 지도','Activity map'),t('검증된 성탄활동 장소','Verified Christmas activity places')],
  proposals:[t('활동 제안','Propose an activity'),t('우리 동네 성탄 활동을 제안하세요.','Propose a Christmas activity for our neighborhood.')],
  sharing:[t('나눔 연결','Jubilee sharing'),t('나눌 물품과 필요한 물품을 연결합니다.','Connecting gifts with needs.')],
  stories:[t('활동 이야기','Stories'),t('함께 준비하고 나눈 성탄 이야기','Stories of Christmas together')]}[page];
 const body=page===''?hubBody(site,english,catalog,partners):page==='join'?joinBody(site,english):page==='calendar'?calendarBody(site,english,catalog):page==='map'?mapBody(site,english):page==='proposals'?proposalBody(site,english):page==='sharing'?sharingBody(site,english):storiesBody(site,english);
 return shell(site,page,english,body,{title:meta[0],description:meta[1]});
}
/** Builds the ledger note for the existing cooperation activity (≤500 chars, required prefix). */
export function buildCooperationNote(kind,f){
 const clean=(v,n)=>String(v??'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
 const typeLabel=k=>(COOP_TYPES.find(x=>x[0]===k)||[k,k])[1];
 const ptype=(PARTICIPANT_TYPES.find(x=>x[0]===f.ptype)||PARTICIPANT_TYPES[1])[1];
 const org=clean(f.organization,80)||(kind==='join'?ptype:'개인');
 const parts=[];
 const kindLabel={join:'협력 신청',proposal:'활동 제안',sharing:f.direction==='need'?'나눔 요청':'나눔 제공'}[kind]||'협력 신청';
 parts.push('['+kindLabel+'] 유형: '+ptype);
 if(f.title)parts.push('제목: '+clean(f.title,50));
 const types=(Array.isArray(f.types)?f.types:[]).filter(k=>COOP_TYPES.some(x=>x[0]===k));
 if(types.length)parts.push('협력: '+types.map(typeLabel).join(','));
 for(const [label,key,n] of [['소속','affiliation',40],['지역','area',40],['일정','when',60],['제공','offer',80],['필요','need',60],['예산','budget',20],['제안','details',120]])if(clean(f[key],n))parts.push(label+': '+clean(f[key],n));
 parts.push('공개: '+(f.visibility==='name'?'기관명 공개 동의':'비공개'));
 return ('기관·단체: '+org+'\n협력 내용: '+parts.join(' / ')).slice(0,500);
}
