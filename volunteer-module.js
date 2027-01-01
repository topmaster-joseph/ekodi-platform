// Shared EKODI Volunteer module. Campaigns may belong to distinct tenant workspaces.
const CAMPAIGNS=Object.freeze({
  '2026-coal-delivery':Object.freeze({
    slug:'2026-coal-delivery',workspace:'ekodimission',key:'261205-coal-delivery',
    title:'제12회 사랑의 연탄 배달',category:'연탄 나눔 · 지역 봉사',
    date:'2026년 12월 5일(토) 오전 10시',deadline:'2026년 12월 3일(목) 오후 11시 59분',
    venue:'목포 서산초등학교 후문 버스 정류장',capacity:50,
    unitPrice:1300,bank:'농협 351-1185-2874-13',accountHolder:'토끼와거북',
    host:'목포국제기독학교, (사)Hearts&Hands, 에코디선교회, 믿음회, 목포크리스찬아카데미, 목포평강교회, 목포장로교회, 목포충현교회, 목포예찬교회',
    organizer:'토끼와거북',contact:'061-274-1007 / 010-6603-8877',
    summary:'이웃의 겨울을 따뜻하게 하는 연탄 배달에 함께해 주세요. 직접 봉사하거나 연탄을 후원할 수 있습니다.'
  })
});
export const volunteerCampaigns=CAMPAIGNS;
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeJson=(respond,value,status=200)=>respond({ok:status<400,...value},status);
const page=(title,body,robots='index,follow')=>
'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="'+robots+'"><link rel="stylesheet" href="/volunteer/assets/volunteer.css"><title>'+escapeHtml(title)+' | 에코디 봉사</title><meta name="description" content="에코디 봉사 · 현장 참여와 나눔을 연결하는 온라인 봉사 신청"></head><body><a class="skip" href="#main" data-v-i18n="skip">본문으로 건너뛰기</a><header class="site-top"><a class="logo" href="/volunteer"><span class="symbol">E</span><span><strong data-v-i18n="brand">에코디 봉사</strong><small>EKODI VOLUNTEER</small></span></a><nav><a href="/volunteer" data-v-i18n="navActivities">활동 찾기</a><a href="/volunteer/admin" data-v-i18n="navAdmin">활동 관리</a><a href="/" data-v-i18n="navEkodi">에코디</a></nav></header><main id="main">'+body+'</main><footer class="site-bottom"><strong data-v-i18n="brand">에코디 봉사</strong><span data-v-i18n="footer">나눔을 약속으로 끝내지 않고, 이웃의 삶으로 연결합니다.</span><a href="/privacy" data-v-i18n="privacyLink">개인정보처리방침</a></footer><script src="/volunteer/assets/volunteer.js" defer></script></body></html>';
const VOLUNTEER_REAL_HERO='/volunteer/assets/main.jpg';
const COAL_MAIN_IMAGE='https://d2ol7oe51mr4n9.cloudfront.net/user_3IgFYuI0BG12rOdEtYmFORAqXKR/b92a8103-0ca0-427e-aa18-c2ba667c711c.png';
const COAL_ORIGINAL_FLYER='https://d2ol7oe51mr4n9.cloudfront.net/user_3IgFYuI0BG12rOdEtYmFORAqXKR/0e814c8e-34ca-4768-b1c0-66c3f6a61a53.jpg';
/* Source copy transcribed from the original 2026-12-05 12th coal-delivery flyer.
   Keep its testimony, scripture references, history, supporters and application
   information intact; presentation can change without rewriting the source. */
// 2026-12-05 field photos: resized to 1280px, EXIF/GPS stripped and every face blurred
// before commit because participant/guardian publication consent was not confirmed.
const COAL_PHOTO_BASE='/volunteer/assets/coal-2026/';
const COAL_PHOTOS=Object.freeze([
 ['20','「사랑의 연탄배달」 현수막을 든 참여 교회·학교 봉사자 단체 사진',1024,576],
 ['21','정자 아래 모여 출발 전 안내와 기도를 나누는 봉사자들',1024,576],
 ['15','트럭에서 연탄을 내리는 봉사자들',1024,577],
 ['16','트럭에서 인도로 연탄을 넘겨받는 학생들',1024,577],
 ['18','큰길에서 골목까지 길게 이어진 연탄 릴레이',1024,577],
 ['22','트럭에서 골목 계단 위까지 이어진 연탄 릴레이',576,1024],
 ['23','2번지 대문 앞 오르막을 따라 연탄을 전달하는 봉사자들',576,1024],
 ['24','우비를 입고 언덕 골목을 오르는 봉사자들',1024,576],
 ['44','위에서 내려다본 파란 지붕 집 앞 골목의 봉사자들',1024,576],
 ['48','다음 집을 향해 골목을 오르는 봉사 행렬',576,1024],
 ['01','골목 계단에서 손에서 손으로 연탄을 전달하는 봉사자들',1024,577],
 ['02','이웃집 대문 앞에서 연탄을 건네받는 학생들',1024,577],
 ['04','비 오는 골목을 오르며 연탄을 나르는 청년들',1024,577],
 ['05','계단 위 이웃집으로 이어지는 연탄 릴레이',1024,577],
 ['06','언덕 위 마을로 연탄을 올리는 학생',1024,577],
 ['07','어른과 학생이 함께 연탄을 주고받는 모습',1024,577],
 ['08','지붕 옆 난간 길에서 이어지는 연탄 전달',1024,577],
 ['10','지붕 아래 골목에 줄지어 선 봉사자들',1024,577],
 ['25','웃으며 연탄 두 장을 함께 나르는 아이와 어른',576,1024],
 ['26','3번지 골목에서 연탄을 건네는 봉사자',1024,576],
 ['27','연탄을 주고받으며 웃는 청소년들',1024,576],
 ['28','4번지 골목에 늘어선 학생 릴레이',1024,576],
 ['29','연탄을 들고 서로를 챙기는 학생들',1024,576],
 ['30','좁은 골목을 지나 연탄을 넘기는 학생들',1024,576],
 ['45','계단 난간을 잡고 웃으며 다음 연탄을 기다리는 학생들',576,1024],
 ['31','계단에서 함께 연탄을 받쳐 드는 청소년들',576,1024],
 ['32','파란 지붕 담장 아래에서 연탄을 나르는 아이들',1024,576],
 ['33','지붕 옆 난간에서 연탄을 주고받는 봉사자',1024,576],
 ['34','담장 너머로 연탄을 건네는 봉사자',1024,576],
 ['35','3-2번지 골목 계단의 연탄 릴레이',1024,576],
 ['53','5-1번지 앞에서 아이에게 연탄을 건네는 봉사자',1024,576],
 ['50','연탄을 품에 안고 나르는 아이',1024,576],
 ['51','비 속에서 활짝 웃으며 연탄을 받는 봉사자',1024,576],
 ['52','연탄을 들고 손가락 인사를 하는 청소년',576,1024],
 ['55','돌담 골목에서 연탄을 주고받는 청소년들',576,1024],
 ['54','노란 벽 앞에서 봉사자를 격려하는 어른',1024,576],
 ['36','담장 위에서 연탄을 받아 올리는 청년',576,1024],
 ['37','계단 위에서 연탄을 받아 드는 봉사자',576,1024],
 ['38','정관암 앞 계단을 오르는 봉사 행렬',1024,576],
 ['39','우비를 여미며 출발을 준비하는 아이들',576,1024],
 ['40','아이에게 우비를 씌워 주는 봉사자',1024,576],
 ['41','위에서 내려다본 계단 골목의 연탄 릴레이',576,1024],
 ['12','배달을 마치고 연탄 묻은 장갑으로 인사하는 봉사자들',1024,577],
 ['13','검게 물든 장갑을 들어 보이는 봉사자',1024,577],
 ['14','비 속에서도 웃으며 인사하는 봉사자',1024,577],
 ['42','연탄 묻은 장갑으로 인사하는 봉사자들',1024,576],
 ['47','연탄 검댕이 묻은 얼굴로 웃는 청소년들',1024,576],
 ['49','검게 물든 장갑을 정리하는 아이',1024,576],
 ['46','난간에 기대어 마을을 바라보는 아이',1024,576],
 ['43','봉사를 마치고 가로수길을 달려가는 아이들',576,1024],
 ['19','연탄을 받으신 어르신 댁을 찾아 인사하는 모습',577,1024]
]);
function coalPhotoFigure([id,caption,w,h],eager){
 const portrait=h>w,src=COAL_PHOTO_BASE+id+'.jpg';
 return '<figure class="volunteer-photo'+(portrait?' portrait':'')+'"><a href="'+src+'" target="_blank" rel="noopener" aria-label="사진 '+id+' 크게 보기"><img src="'+src+'" width="'+w+'" height="'+h+'" alt="'+escapeHtml(caption)+'" loading="'+(eager?'eager':'lazy')+'" decoding="async"></a><figcaption>'+escapeHtml(caption)+'</figcaption></figure>';
}
function coalPhotosPage(c){
 const grid=COAL_PHOTOS.map((photo,i)=>coalPhotoFigure(photo,i<2)).join('');
 return page(c.title+' 현장 사진','<section class="wrap volunteer-photos" data-volunteer-photos><div class="volunteer-detail-toolbar"><a class="back" href="/volunteer/activities/'+escapeHtml(c.slug)+'">← 활동 안내로</a></div><p class="eyebrow">FIELD PHOTOS · 2026.12.05</p><h1>'+escapeHtml(c.title)+' 현장 사진</h1><p class="volunteer-photos-lead">2026년 12월 5일(토), 비가 오는 가운데 학생·청년·학부모·목회자들이 목포 유달동 골목 계단을 따라 이웃집마다 연탄을 손에서 손으로 전달했습니다. 함께해 주신 모든 분께 감사드립니다.</p><p class="volunteer-photos-privacy">참여자 보호를 위해 사진 속 얼굴은 흐리게 처리했습니다. 게시 사진 삭제·수정 요청: '+escapeHtml(c.contact)+'</p>'+coalThanksSection(c)+'<div class="volunteer-photo-grid">'+grid+'</div></section>');
}
function coalPhotoTeaser(c){
 return '<section class="wrap volunteer-photo-teaser" data-volunteer-photo-teaser><div><p class="eyebrow">2026.12.05 · 배달 완료</p><h2>연탄 배달을 함께 마쳤습니다</h2><p>현장 사진 '+COAL_PHOTOS.length+'장을 확인하세요. 얼굴은 흐리게 처리했습니다.</p><a class="cta" href="/volunteer/activities/'+escapeHtml(c.slug)+'/photos">현장 사진 보기 →</a></div><div class="volunteer-photo-teaser-thumbs">'+['20','18','27'].map(id=>COAL_PHOTOS.find(p=>p[0]===id)).map(([id,caption,w,h])=>'<img src="'+COAL_PHOTO_BASE+id+'.jpg" width="'+w+'" height="'+h+'" alt="'+escapeHtml(caption)+'" loading="lazy" decoding="async">').join('')+'</div></section>';
}
// 2026-12-18 thank-you letter from 오원옥 목사 (사랑의 연탄배달), scanned page cropped to the text.
const COAL_THANKS_IMAGE='/volunteer/assets/coal-2026/thanks-letter.jpg';
function coalThanksSection(c){
 const photos=['20','12','19'].map(id=>COAL_PHOTOS.find(p=>p[0]===id)).filter(Boolean).map(([id,caption,w,h])=>'<figure><img src="'+COAL_PHOTO_BASE+id+'.jpg" width="'+w+'" height="'+h+'" alt="'+escapeHtml(caption)+'" loading="lazy" decoding="async"><figcaption>'+escapeHtml(caption)+'</figcaption></figure>').join('');
 return '<section class="wrap volunteer-thanks" data-volunteer-thanks><p class="eyebrow">THANK YOU · 2026.12.18</p><h2>12회 사랑의 연탄 배달을 마치고 · 감사의 말씀</h2>'
 +'<div class="volunteer-thanks-body"><a class="volunteer-thanks-letter" href="'+COAL_THANKS_IMAGE+'" target="_blank" rel="noopener" aria-label="감사의 말씀 원문 크게 보기"><img src="'+COAL_THANKS_IMAGE+'" width="769" height="663" alt="제12회 사랑의 연탄 배달 감사의 말씀 원문 (2026년 12월 18일, 오원옥 목사)" loading="lazy" decoding="async"></a>'
 +'<div class="volunteer-thanks-text"><p>처음으로 비를 맞으며 연탄을 배달했지만, 끝까지 함께 협력해 잘 마쳤습니다. 학부모와 자녀, 청소년과 청년, 외국인까지 한마음으로 이웃의 따뜻한 겨울을 이루었습니다.</p>'
 +'<ul class="volunteer-thanks-figures"><li><b>모금</b> 56명·교회·선교단체·시민단체·사업체 4,914,000원</li><li>연탄 두 가정 135만원 · 난방비 네 가정 100만원</li><li>조부모 학생 장학금·청소년단체 71만원 · 선교사·선교단체 80만원</li><li>독거노인·장애형제 50만원 · 배달 비품·간식·사무비 36만원 · 잔액 19만원</li></ul>'
 +'<p>2027년에도 11월 마지막 주 토요일에 행복한 얼굴로 다시 만나기를 소망합니다.</p><p class="volunteer-thanks-sign">2026년 12월 18일 · 사랑의 연탄배달 오원옥 목사</p></div></div>'
 +'<div class="volunteer-thanks-photos">'+photos+'</div></section>';
}
const COAL_SOURCE=Object.freeze({
 title:'12회 사랑의 연탄 배달',
 timing:'2026년12월5일(토) 오전 10시, 봉사시간 인정',
 lead:'지역교회와 목포국제기독학교, 기독시민단체, 선교단체와 함께 12회 사랑의 연탄배달을 합니다.',
 faith:'하나님께서는 죄 없는 유일한 아들 예수님을 이 땅에 보내시고 우리의 죄를 대신하여 십자가 죽으심과 부활을 믿는 우리에게 죽음과 사망에서 구원하여 생명을 주셨습니다. 주는 것이 받는 것보다 복이 있다(행20:35), 가난한 자를 불쌍히 여기는 것은 여호와께 꾸어 드리는 것이니 그의 선행을 그에게 갚아 주시리라(잠19:17) 자기의 재물을 가난한 사람들에게 아낌없이 나누어 주었으니, 그의 의로움은 영원히 남을 것이며(시112:9) 라는 말씀대로 순종하는 삶이 복된 인생입니다.',
 history:'작년에 55명의 초중고, 대학청년, 학부모, 목회자, 외국인 유학생들이 참석한 가운데 310만원 연탄 기부금을 모아 연탄, 난방 보일러기름, 다문화 유학생, 우크라이나 아동, 장애형제를 지원하였습니다. 금년에도 유달동 주민센터의 추천을 받아 사랑의 연탄배달과 난방 보일러 등 사랑의 나눔을 하게 되어 기쁘고 기대 됩니다.',
 children:'연탄 한 장 친구들이 돼지 저금통과 용돈을 모아 연탄을 구입하고 추운 날씨에도 이마에 땀방울을 흘리면서 참여하는데 “삶으로 가르치는 것만이 남는다”는 말처럼 자녀들에게 살아있는 교육과 더불어 살아가는 아름다운 추억을 만들 것입니다. 건강하고 좋은 추억을 먹고 자란 우리 자녀가 건강하게 자라나며 이웃을 섬기는 멋진 친구들이 됩니다. 함께해요.',
 registration:'신청 마감 연장: 12월 3일(목) 오후 11시 59분까지. 선착순 50명(신청서, 전화, 문자, 구글폼 신청 가능)',
 support:'연탄(1장 1,300원), 보일러등유 오십만원',
 commitment:'연탄 기부도 하고 기쁜 마음과 몸으로 사랑의 봉사를 신청합니다.'
});
const languageSwitch='<div class="volunteer-language" role="group" aria-label="Language / 언어"><button type="button" data-v-lang="ko" aria-pressed="true">한국어</button><button type="button" data-v-lang="en" aria-pressed="false">English</button></div>';
// Only static, server-authored markup is annotated here; user records are never translated.
const staticLanguage=(html,labels)=>{
 for(const [ko,en] of Object.entries(labels)){
  const mark=' data-v-en="'+escapeHtml(en)+'"';
  html=html.replaceAll('>'+ko+'<','><span'+mark+'>'+ko+'</span><');
 }
 // Options cannot contain spans. Move translation marker onto the option itself.
 return html.replace(/(<option[^>]*>)<span data-v-en="([^"]*)">([^<]*)<\/span><\/option>/g,(_m,start,en,ko)=>start.slice(0,-1)+' data-v-en="'+en+'">'+ko+'</option>');
};
function homePage(){
  const c=CAMPAIGNS['2026-coal-delivery'],route='/volunteer/activities/'+encodeURIComponent(c.slug);
  const other=Object.values(CAMPAIGNS).filter(item=>item.slug!==c.slug);
  const more=other.length?'<section class="wrap volunteer-other"><h2>다른 봉사활동</h2><div class="campaign-grid">'+other.map(a=>'<article class="campaign"><h3>'+escapeHtml(a.title)+'</h3><p>'+escapeHtml(a.date)+'</p><a class="cta" href="/volunteer/activities/'+encodeURIComponent(a.slug)+'">신청하기</a></article>').join('')+'</div></section>':'';
  const brand='<a class="volunteer-brand-banner volunteer-real-hero" href="#volunteer-activities" aria-label="에코디 봉사활동 보기"><img src="'+VOLUNTEER_REAL_HERO+'" width="1280" height="448" alt="비 오는 골목에서 이웃과 봉사자들이 손에서 손으로 연탄을 전달하는 에코디 봉사 현장" loading="eager" fetchpriority="high" decoding="async"><span class="volunteer-real-hero-text"><span class="volunteer-real-hero-kicker" data-v-en="EKODI Volunteer">EKODI 봉사</span><strong data-v-en="Serving together, a warmer neighborhood">함께하는 봉사, 더 따뜻한 지역사회</strong><small data-v-en="Hand to hand, neighbor to neighbor">손에서 손으로, 이웃에서 이웃으로</small></span></a>';
  const coal='<a class="volunteer-coal-link" href="'+route+'" data-volunteer-coal-link aria-label="연탄봉사 안내 열기 - 제12회 사랑의 연탄 배달"><img src="'+COAL_PHOTO_BASE+'01.jpg" width="1280" height="721" alt="골목 계단에서 연탄을 전달하는 봉사자들" loading="lazy" decoding="async"><span class="volunteer-coal-link-body"><span class="volunteer-coal-link-status" data-v-en="Completed · Dec 5, 2026">2026.12.05 배달 완료</span><strong data-v-en="Briquette volunteering guide">연탄봉사 안내</strong><span data-v-en="12th Love Briquette Delivery · activity record and 19 field photos">제12회 사랑의 연탄 배달 · 활동 내용과 현장 사진 '+COAL_PHOTOS.length+'장</span><span class="cta" data-v-en="Open briquette volunteering guide">연탄봉사 안내 보기 →</span></span></a>';
  return page('봉사활동','<section class="wrap volunteer-main"><div class="volunteer-detail-toolbar">'+languageSwitch+'</div><h1 class="visually-hidden" data-v-en="EKODI Volunteer">에코디 봉사</h1><h2 data-v-en="12th Love Briquette Delivery" hidden data-v-english-summary>제12회 사랑의 연탄 배달</h2>'+brand+'<div id="volunteer-activities" class="volunteer-activity-feature">'+coal+'</div></section>'+more);
}
// Lightweight, original vector scenes: decorative art, live bilingual captions.
function activityIllustrations(){
 const person=(x,y,coat,hat,elder=false)=>'<g transform="translate('+x+' '+y+')"><path d="M-22 65V43Q-22 23 0 23T22 43V65" fill="'+coat+'"/><path d="M-14 65v12M14 65v12" stroke="#344741" stroke-width="9" stroke-linecap="round"/><circle cy="5" r="17" fill="#f5cba7"/><path d="M-17 3Q-23-22 0-22T17 3Z" fill="'+hat+'"/><path d="M-18 1h36" stroke="'+hat+'" stroke-width="7" stroke-linecap="round"/><circle cx="-6" cy="7" r="1.6" fill="#4b352e"/><circle cx="6" cy="7" r="1.6" fill="#4b352e"/><path d="M-5 13q5 5 10 0" stroke="#ad6855" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="-11" cy="12" r="3" fill="#e6a48c"/><circle cx="11" cy="12" r="3" fill="#e6a48c"/>'+(elder?'<path d="M-13 8h8m10 0h8M-5 8h10" stroke="#76695c" fill="none"/>':'<path d="M-13 24q13 8 26 0" stroke="#e2b266" stroke-width="7" fill="none" stroke-linecap="round"/>')+'</g>';
 const coal=(x,y,scale=1)=>'<g transform="translate('+x+' '+y+') scale('+scale+')"><path d="M-19 0v24q19 12 38 0V0" fill="#3c4141"/><ellipse rx="19" ry="8" fill="#656b68"/><g fill="#202a28"><ellipse cx="-10" cy="-1" rx="3" ry="2"/><ellipse cy="-3" rx="3" ry="2"/><ellipse cx="10" cy="-1" rx="3" ry="2"/><ellipse cx="-5" cy="3" rx="3" ry="2"/><ellipse cx="6" cy="3" rx="3" ry="2"/></g></g>';
 const heart=(x,y)=>'<path transform="translate('+x+' '+y+')" d="M0 5C-15-7-2-18 5-9 12-18 25-7 5 10Z" fill="#df786c"/>';
 const scene=(art,bg)=>'<svg class="volunteer-scene" viewBox="0 0 180 112" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg"><rect width="180" height="112" rx="15" fill="'+bg+'"/><path d="M0 94q46-16 90 0t90 0v18H0Z" fill="#fff" opacity=".65"/>'+art+'</svg>';
 const cards=[
 ['meet','모임',scene(person(48,32,'#809a84','#f1c47a')+person(91,29,'#356b52','#315742')+person(133,34,'#be895f','#82939b')+'<path d="M107 55l13-17" stroke="#356b52" stroke-width="10" stroke-linecap="round"/><circle cx="121" cy="37" r="6" fill="#f5cba7"/>','#f8ead7')],
 ['deliver','배달',scene(person(58,27,'#356b52','#315742')+person(121,32,'#719b79','#f3ce8a')+coal(58,69,.88)+coal(121,74,.82)+'<path d="M40 81h11m15 0h10m29 5h10m15 0h10" stroke="#f3ddd1" stroke-width="8" stroke-linecap="round"/>','#e9f1e4')],
 ['share','나눔',scene('<path d="M17 48L90 6l73 42v58H17Z" fill="#d7aa7b"/><path d="M10 49L90 3l80 46" stroke="#986748" stroke-width="9" fill="none" stroke-linecap="round"/><rect x="66" y="44" width="50" height="62" rx="5" fill="#f8d99b"/>'+person(59,34,'#9c775f','#a4a5a0',true)+person(121,34,'#bd8786','#c4bab1',true)+heart(86,16),'#f7e9d3')],
 ['support','후원',scene(person(89,27,'#658e6d','#ebc48b')+coal(89,64,1.12)+heart(139,30)+'<path d="M68 80h10m23 0h10" stroke="#f4d3ba" stroke-width="10" stroke-linecap="round"/>','#f8e5dc')],
 ['prepare','준비',scene('<path d="M24 67v-18q0-6 5-6t5 6v7-22q0-5 5-5t5 5v19-26q0-5 5-5t5 5v27-17q0-5 5-5t5 5v26q0 21-20 25H35Z" fill="#e4a58e" stroke="#ae6856" stroke-width="2"/><path d="M79 48q0-28 23-28t23 28Z" fill="#f4d5a1"/><circle cx="102" cy="16" r="7" fill="#e5aa64"/><rect x="77" y="45" width="50" height="10" rx="4" fill="#d6aa6c"/><path d="M142 39l-12 7-13 18 12 8 7-11v39h35V61l7 11 12-8-13-18-12-7-11 8Z" transform="translate(-11 0)" fill="#6e9679" stroke="#416b51" stroke-width="2"/><path d="M143 49v49m-17-27h34m-34 13h34" stroke="#416b51" stroke-width="2" fill="none"/>','#edf1e5')]
 ];
 return '<div class="volunteer-visual" id="activity-info" data-volunteer-visual><h2 data-v-i18n="activityInfo">활동 안내</h2><div class="volunteer-scenes">'+cards.map(([key,label,art])=>'<figure class="volunteer-scene-card" data-activity-scene="'+key+'">'+art+'<figcaption data-v-i18n="scene_'+key+'">'+label+'</figcaption></figure>').join('')+'</div><div class="volunteer-facts"><div><span data-v-i18n="dateLabel">일시</span><strong data-v-i18n="compactDate">12월 5일(토) 10시</strong><span data-v-i18n="compactHours">봉사시간 인정</span></div><div><span data-v-i18n="venueLabel">모임 장소</span><strong data-v-i18n="compactVenue">목포 서산초 후문 버스 정류장</strong></div><div><span data-v-i18n="capacityLabel">참가 정원</span><strong data-v-i18n="compactCapacity">50명</strong></div><div><span data-v-i18n="donationInfo">연탄 후원 안내</span><strong data-v-i18n="priceEach">연탄 1장 1,300원</strong></div></div><p class="volunteer-prepare-short" data-v-i18n="compactSafety">따뜻한 옷과 장갑 · 현장 안전 안내 준수</p></div>';
}
function detailPage(c){
 const t=(key,korean)=>'<span data-v-i18n="'+key+'">'+korean+'</span>';
 const fields='<div class="field-grid"><label>'+t('name','이름')+' <span class="required">*</span><input name="name" maxlength="80" autocomplete="name" required data-v-placeholder="namePlaceholder" placeholder="이름을 입력하세요"></label><label>'+t('phone','연락처')+' <span class="required">*</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="40" required placeholder="010-0000-0000"></label><label>'+t('affiliation','소속(선택)')+'<input name="affiliation" maxlength="120" data-v-placeholder="affiliationPlaceholder" placeholder="교회·학교·단체 또는 개인"></label><input type="hidden" name="mode" value="volunteer"></div>';
 const volunteer='<div class="choice" data-volunteer-party><label>'+t('partySize','봉사 참여 인원 (본인 포함)')+'<input name="partySize" type="number" min="1" max="20" step="1" value="1" required></label><p data-v-i18n="capacityNotice">참여 정원 50명입니다. 초과 접수 시 대기자로 등록될 수 있습니다.</p></div>';
 const pledge='<div class="choice" data-volunteer-pledge hidden><label>'+t('bricks','후원할 연탄 수량 (장)')+'<input name="bricks" type="number" min="1" max="10000" step="1" value="10" disabled></label><p><strong data-pledge-total>13,000원</strong> · '+t('perBriquette','연탄 1장 1,300원')+'</p><p data-v-i18n="donationPayment">후원 신청만으로 입금이 완료되지는 않습니다. 아래 계좌로 별도 이체해 주세요.</p></div>';
 const consent='<label class="check"><input name="privacyConsent" type="checkbox" required><span><strong data-v-i18n="privacyHeading">개인정보 수집·이용에 동의합니다. *</strong> <span data-v-i18n="privacyDetails">신청자는 만 14세 이상이거나 보호자입니다. 만 14세 미만은 보호자가 대신 신청해 주세요. 수집 항목: 이름·연락처·선택한 소속·신청 내용. 목적: 행사 신청 확인, 현장 안내, 후원 약정 및 연락. 행사 운영과 확인에 필요한 기간만 이용하며, 삭제 등 문의는 행사 연락처로 요청할 수 있습니다. 신청현황에는 이름과 연락처 일부를 가려 누구나 볼 수 있게 표시합니다.</span></span></label><label class="check"><input name="photoConsent" type="checkbox"><span data-v-i18n="photoConsent">활동 사진·영상 촬영 및 게시에 동의합니다. 만 14세 미만은 보호자가 동의해 주세요. (선택, 거부해도 신청 가능)</span></label>';
 const form='<form id="volunteer-form" data-volunteer-form data-campaign="'+escapeHtml(c.slug)+'" novalidate><h2 data-v-i18n="formTitle">봉사 참여 신청서</h2><p class="subtle" data-v-i18n="guestNote">로그인하지 않아도 신청할 수 있습니다. 필수 정보만 입력해 주세요.</p><div class="honeypot" aria-hidden="true"><label>홈페이지<input name="website" tabindex="-1" autocomplete="off"></label></div>'+fields+volunteer+pledge+'<label class="note-label">'+t('note','전달할 말씀 (선택)')+'<textarea name="note" maxlength="500" rows="3" data-v-placeholder="notePlaceholder" placeholder="현장 도움이 필요하거나 주최 측에 알릴 사항"></textarea></label>'+consent+'<button class="cta apply" type="submit" data-v-i18n="submit">신청 접수하기</button><p role="status" aria-live="polite" class="form-status" data-status tabindex="-1"></p></form>';
 const info='<aside class="sidecard" id="activity-details"><p class="eyebrow">EVENT INFORMATION</p><h2 data-v-i18n="activityInfo">활동 안내</h2><dl><div><dt data-v-i18n="dateLabel">일시</dt><dd data-v-i18n="eventDate">'+escapeHtml(c.date)+'</dd></div><div><dt data-v-i18n="venueLabel">모임 장소</dt><dd data-v-i18n="venue">'+escapeHtml(c.venue)+'</dd></div><div><dt data-v-i18n="deadlineLabel">신청 마감</dt><dd data-v-i18n="deadline">'+escapeHtml(c.deadline)+'</dd></div><div><dt data-v-i18n="capacityLabel">참가 정원</dt><dd>'+c.capacity+'<span data-v-i18n="peopleUnit">명</span></dd></div><div><dt data-v-i18n="organizerLabel">주관</dt><dd data-v-i18n="organizer">'+escapeHtml(c.organizer)+'</dd></div><div><dt data-v-i18n="contactLabel">연락처</dt><dd>'+escapeHtml(c.contact)+'</dd></div></dl><p class="volunteer-side-footnote" data-v-i18n="sourceRegistration">'+escapeHtml(COAL_SOURCE.registration)+'</p><a href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(c.venue)+'" target="_blank" rel="noopener noreferrer" data-v-i18n="mapLink">모임 장소 지도 보기</a></aside>';
 const donation='<aside class="sidecard" data-volunteer-donation-info hidden><h3 data-v-i18n="donationInfo">연탄 후원 안내</h3><p class="volunteer-source-support" data-v-i18n="sourceSupport">'+escapeHtml(COAL_SOURCE.support)+'</p><p data-v-i18n="priceEach">연탄 1장 '+c.unitPrice.toLocaleString('ko-KR')+'원</p><p class="bank">'+escapeHtml(c.bank)+'</p><p data-v-i18n="accountHolder">예금주: '+escapeHtml(c.accountHolder)+'</p><p class="subtle" data-v-i18n="bankCaveat">은행 이체는 별도로 진행합니다. 입금 여부는 담당자가 확인합니다.</p></aside>';
 const storyline='<section class="wrap volunteer-story" aria-labelledby="volunteer-story-heading">'+
  '<div class="volunteer-story-lead"><p class="eyebrow" data-v-i18n="storyEyebrow">사랑의 연탄배달</p><h2 id="volunteer-story-heading" data-v-i18n="storyHeading">'+escapeHtml(COAL_SOURCE.title)+'</h2>'+
  '<p class="volunteer-story-first" data-v-i18n="storyLead">'+escapeHtml(COAL_SOURCE.lead)+'</p>'+
  '<p class="volunteer-story-commitment" data-v-i18n="storyCommitment">'+escapeHtml(COAL_SOURCE.commitment)+'</p></div>'+
  '<details class="volunteer-story-detail"><summary data-v-i18n="storyExpand">함께 나누는 믿음과 지난해의 이야기 읽기</summary>'+
  '<div class="volunteer-story-copy"><h3 data-v-i18n="storyFaithTitle">말씀을 따라 나누는 삶</h3>'+
  '<p data-v-i18n="storyFaith">'+escapeHtml(COAL_SOURCE.faith)+'</p>'+
  '<h3 data-v-i18n="storyHistoryTitle">지난해의 나눔과 올해의 소망</h3>'+
  '<p data-v-i18n="storyHistory">'+escapeHtml(COAL_SOURCE.history)+'</p>'+
  '<h3 data-v-i18n="storyChildrenTitle">아이들과 함께하는 살아 있는 교육</h3>'+
  '<p data-v-i18n="storyChildren">'+escapeHtml(COAL_SOURCE.children)+'</p></div></details>'+
  '<details class="volunteer-story-detail volunteer-source-original"><summary data-v-i18n="storyOriginal">원본 안내문과 신청서 보기</summary>'+
  '<a href="'+COAL_ORIGINAL_FLYER+'" rel="noopener noreferrer" target="_blank" aria-label="원본 안내문 확대 보기">'+
  '<img src="'+COAL_ORIGINAL_FLYER+'" width="992" height="1403" loading="lazy" decoding="async" alt="12회 사랑의 연탄 배달: 원본 행사 사진, 안내문, 신청서"></a></details>'+
  '</section>';
 const quick='<div class="volunteer-event-quick"><p class="volunteer-service visually-hidden" data-v-i18n="sourceTiming">'+escapeHtml(COAL_SOURCE.timing)+'</p>'+
  '<p class="volunteer-application-deadline visually-hidden" data-v-i18n="sourceRegistration">'+escapeHtml(COAL_SOURCE.registration)+'</p>'+
  '<p class="volunteer-extended-deadline"><span data-v-i18n="compactDeadline">신청 마감 12월 3일(목) 23:59</span><span class="visually-hidden" data-v-i18n="deadlineChange">신청 마감 연장: 2026년 12월 3일(목) 오후 11시 59분까지 · 원본 이미지의 11월 27일은 종전 일정입니다.</span></p>'+
  '<div class="volunteer-event-actions" role="group" aria-label="활동 선택 / Activity selection"><a class="outline" data-v-apply-mode="info" data-v-i18n="activityTab" aria-current="true" href="#activity-info">활동안내</a><a class="outline" data-v-i18n="startApplication" data-v-apply-mode="volunteer" href="#volunteer-form">봉사 신청하기</a>'+
  '<a class="outline" data-v-apply-mode="pledge" data-v-i18n="applyDonation" href="#volunteer-form">후원 신청하기</a></div></div>';
 const hero='<section class="wrap volunteer-event-head"><div class="volunteer-detail-toolbar"><a class="back" href="/volunteer" data-v-i18n="back">← 봉사활동 목록</a><div class="volunteer-language" role="group" aria-label="Language / 언어"><button type="button" data-v-lang="ko" aria-pressed="true">한국어</button><button type="button" data-v-lang="en" aria-pressed="false">English</button></div><a class="outline volunteer-admin-link" href="/volunteer/admin" data-v-i18n="adminLink">관리자 페이지</a></div><h1 class="visually-hidden" data-v-i18n="eventTitle">'+escapeHtml(c.title)+'</h1><div class="volunteer-coal-banner"><img src="'+COAL_MAIN_IMAGE+'" width="1672" height="448" alt="'+escapeHtml(c.title)+' - '+escapeHtml(c.date)+'" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer"></div>'+quick+'<div class="volunteer-event-bar"><span data-registration-state data-v-i18n="checking">실시간 접수 확인 중</span></div></section>';
 return page(c.title,hero+(c.slug==='2026-coal-delivery'?coalPhotoTeaser(c)+coalThanksSection(c):'')+'<div data-activity-panel><section class="wrap volunteer-info-panel">'+activityIllustrations()+'<details class="volunteer-story-detail volunteer-event-details"><summary data-v-i18n="detailsMore">자세한 활동 안내</summary>'+info+'</details></section><details class="wrap volunteer-extended-story"><summary data-v-i18n="storyMore">행사 취지와 원본 안내문</summary>'+storyline+'<section class="wrap caveat"><h2 data-v-i18n="safetyTitle">참여 전 확인사항</h2><p data-v-i18n="safetyNote">행사 당일 안전 안내에 따라 이동하고, 추운 날씨에 대비해 따뜻한 옷과 장갑을 준비해 주세요. 행사 시간은 오전 10시 모임 기준이며 종료 시각은 현장 안내를 따릅니다.</p><p>'+t('partnerLabel','주최:')+' <span data-v-i18n="partners">'+escapeHtml(c.host)+'</span></p><p data-v-i18n="organizerFooter">주관: 토끼와거북</p></section></details></div><section class="wrap volunteer-application-panel" data-apply-panel hidden>'+form+donation+'</section><section class="wrap volunteer-applicants" aria-labelledby="volunteer-applicants-title"><h2 id="volunteer-applicants-title">신청현황</h2><div data-activity-applicants="/volunteer/api/campaigns/'+escapeHtml(c.slug)+'/applicants"></div></section><script src="/volunteer/assets/activity-applicants.js" defer></script>');
}
function adminPage(){
 const header='<section class="wrap volunteer-admin-head"><div class="volunteer-admin-heading"><a class="back" href="/volunteer/activities/2026-coal-delivery">← 연탄봉사 신청페이지</a><span class="eyebrow">OPERATOR</span></div><h1>연탄봉사 신청·후원 관리</h1><p>봉사 신청자와 연탄 후원 약정은 별도로 접수·관리됩니다. 개인정보는 권한 있는 운영진만 확인할 수 있습니다.</p></section>';
 const summary='<div class="volunteer-admin-summary" aria-label="활동 신청 현황" data-v-en-aria="Application summary"><div><small>봉사 신청</small><strong data-volunteer-count>—</strong><span>건</span></div><div><small>참여 인원</small><strong data-people-count>—</strong><span>명</span></div><div><small>후원 약정</small><strong data-pledge-count>—</strong><span>건</span></div></div>';
 const applicants='<section class="volunteer-admin-section" data-applicant-section data-admin-pane="applicants" id="volunteer-admin-applicants" role="tabpanel" aria-labelledby="volunteer-tab-applicants"><div class="volunteer-admin-section-title"><h2>봉사 신청자 명단</h2><span data-volunteer-subcount></span></div><div class="table-scroll"><table><thead><tr><th>신청자</th><th>연락처</th><th>인원</th><th>상태</th><th>신청 일시</th></tr></thead><tbody data-volunteer-rows></tbody></table></div></section>';
 const donors='<section class="volunteer-admin-section" data-pledge-section data-admin-pane="pledges" id="volunteer-admin-pledges" role="tabpanel" aria-labelledby="volunteer-tab-pledges" hidden><div class="volunteer-admin-section-title"><h2>연탄 후원 약정</h2><span data-pledge-subcount></span></div><div class="table-scroll"><table><thead><tr><th>이름</th><th>후원 장수</th><th>약정액</th><th>상태</th><th>입금 확인</th></tr></thead><tbody data-pledge-rows></tbody></table></div></section>';
 const tabs='<div class="volunteer-admin-tabs" role="tablist" aria-label="연탄봉사 관리 메뉴" data-v-en-aria="Briquette delivery management"><button type="button" role="tab" data-admin-tab="applicants" id="volunteer-tab-applicants" aria-controls="volunteer-admin-applicants" aria-selected="true">봉사 신청자</button><button type="button" role="tab" data-admin-tab="pledges" id="volunteer-tab-pledges" aria-controls="volunteer-admin-pledges" aria-selected="false" tabindex="-1">후원 신청자</button><button type="button" role="tab" data-admin-tab="budget" id="volunteer-tab-budget" aria-controls="volunteer-admin-budget" aria-selected="false" tabindex="-1">예산관리</button></div>';
 const budget='<section class="volunteer-admin-section" data-admin-pane="budget" id="volunteer-admin-budget" role="tabpanel" aria-labelledby="volunteer-tab-budget" hidden><h2>행사 예산관리</h2><div class="volunteer-budget-summary"><div><small>입금 확인 후원금</small><strong data-budget-confirmed>—</strong></div><div><small>미입금 후원 약정</small><strong data-budget-pending>—</strong></div><div><small>총수입</small><strong data-finance-income>미확인</strong></div><div><small>총지출</small><strong data-finance-expense>미확인</strong></div><div><small>정산 잔액</small><strong data-finance-balance>미확인</strong></div></div><p class="subtle" data-budget-status role="status">후원 원장 확인 전입니다.</p><p class="volunteer-budget-notice" data-finance-notice>행사 전용 공통 회계 원장이 아직 연결되지 않았습니다. 입금 확인 후원금은 후원 약정 원장의 관리자 확인액이며 전체 수입이나 은행 잔액이 아닙니다. 원장 연결 확인 전에는 수입·지출 등록 및 정산 확정을 사용할 수 없습니다.</p><div data-finance-controls hidden><p role="status" data-finance-message></p><form data-finance-plan><h3>예산계획</h3><label>예상 수입<input name="income" type="number" min="0" max="100000000000" step="1" required></label><label>예상 지출<input name="expense" type="number" min="0" max="100000000000" step="1" required></label><button type="submit" class="cta">예산 저장</button></form><form data-finance-form><h3>수입·지출 등록</h3><p class="subtle">입금 확인 후원금은 자동 집계됩니다. 동일 후원금은 다시 등록하지 마세요.</p><label>거래일<input name="date" type="date" required></label><label>분류<select name="category" required><optgroup label="수입" data-v-en-label="Income"><option value="other_income">기타 수입</option><option value="opening_funds">이월·지원금</option></optgroup><optgroup label="지출" data-v-en-label="Expenses"><option value="briquettes">연탄 구입</option><option value="heating_oil">난방유</option><option value="transport">운송비</option><option value="supplies">물품비</option><option value="other_expense">기타 지출</option></optgroup></select></label><label>금액(원)<input name="amount" type="number" min="1" max="100000000000" step="1" required></label><label>내용<input name="description" maxlength="300" required></label><label>증빙번호·참조<input name="evidence" maxlength="500"></label><button class="cta" type="submit">저장</button><button class="outline" type="button" data-finance-reset>새로 입력</button></form><h3>거래 원장</h3><label>시작일<input type="date" data-finance-from></label><label>종료일<input type="date" data-finance-to></label><button class="outline" type="button" data-finance-export>정산 CSV 저장</button><div class="table-scroll"><table><thead><tr><th>일자</th><th>구분</th><th>내용</th><th>금액</th><th>증빙</th><th>관리</th></tr></thead><tbody data-finance-rows></tbody></table></div></div></section>';
 const body=header+'<section class="wrap volunteer-admin-body" data-volunteer-admin><p role="status" aria-live="polite" data-admin-status>관리자 인증을 확인하고 있습니다.</p><a data-admin-login class="cta" href="/auth/?site=space&return_to=https%3A%2F%2Fekodi.kr%2Fvolunteer%2Fadmin" hidden>관리자 로그인</a><div data-admin-table hidden>'+summary+'<button type="button" class="outline" data-admin-refresh>현황 새로고침</button>'+tabs+applicants+donors+budget+'<p class="subtle">이름·전화번호 등 개인정보는 외부에 공유하거나 공개 게시하지 마세요.</p></div></section>';
 return page('봉사 신청·후원 관리','<div class="wrap volunteer-detail-toolbar">'+languageSwitch+'</div>'+staticLanguage(body,{"← 연탄봉사 신청페이지":"← Briquette delivery application","연탄봉사 신청·후원 관리":"Briquette Delivery Management","봉사 신청자와 연탄 후원 약정은 별도로 접수·관리됩니다. 개인정보는 권한 있는 운영진만 확인할 수 있습니다.":"Volunteer applications and donation pledges are managed separately. Only authorized operators may view personal information.","봉사 신청":"Applications","참여 인원":"Participants","후원 약정":"Donation pledges","건":" records","명":" people","봉사 신청자 명단":"Volunteer applications","신청자":"Applicant","연락처":"Phone","인원":"People","상태":"Status","신청 일시":"Submitted at","연탄 후원 약정":"Briquette donation pledges","이름":"Name","후원 장수":"Briquettes","약정액":"Pledged amount","입금 확인":"Confirm payment","봉사 신청자":"Volunteers","후원 신청자":"Donors","예산관리":"Budget","행사 예산관리":"Event budget","입금 확인 후원금":"Confirmed donations","미입금 후원 약정":"Unpaid pledges","총수입":"Total income","총지출":"Total expenses","정산 잔액":"Balance","예산계획":"Budget plan","예상 수입":"Planned income","예상 지출":"Planned expenses","예산 저장":"Save budget","수입·지출 등록":"Record income or expense","입금 확인 후원금은 자동 집계됩니다. 동일 후원금은 다시 등록하지 마세요.":"Confirmed donations are included automatically. Do not record the same donation again.","거래일":"Transaction date","분류":"Category","기타 수입":"Other income","이월·지원금":"Opening funds / support","연탄 구입":"Briquettes","난방유":"Heating oil","운송비":"Transport","물품비":"Supplies","기타 지출":"Other expenses","금액(원)":"Amount (KRW)","내용":"Description","증빙번호·참조":"Evidence reference","저장":"Save","새로 입력":"New entry","거래 원장":"Transaction ledger","시작일":"From","종료일":"To","정산 CSV 저장":"Export settlement CSV","일자":"Date","구분":"Category","금액":"Amount","증빙":"Evidence","관리":"Actions","관리자 로그인":"Admin sign-in","현황 새로고침":"Refresh","이름·전화번호 등 개인정보는 외부에 공유하거나 공개 게시하지 마세요.":"Do not share or publish names, phone numbers or other personal information."}),'noindex,nofollow,noarchive');
}
function isAvailable(c){return c&&typeof c==='object';}
async function rpc(env,name,args,token=''){
 if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return {ok:false,status:503};
 try{
  const headers={apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json','cache-control':'no-store'};
  if(token)headers.authorization=token;
  const r=await fetch(env.SUPABASE_URL+'/rest/v1/rpc/'+encodeURIComponent(name),{method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
  const data=await r.json().catch(()=>null);
  return {ok:r.ok,status:r.status,data};
 }catch{return {ok:false,status:503}}
}
export async function routeVolunteer(request,env,{json,withHeaders}){
 const u=new URL(request.url),p=u.pathname.replace(/\/+$/,'')||'/';
 const send=(obj,status=200)=>safeJson((data,code)=>json(env,data,code),obj,status);
 if(p==='/volunteer/assets/volunteer.css'||p==='/volunteer/assets/volunteer.js'||p==='/volunteer/assets/activity-applicants.js'){
  if(!['GET','HEAD'].includes(request.method))return send({error:'method_not_allowed'},405);
  const target=new URL(request.url);target.pathname=p.slice('/volunteer/assets'.length);target.search='';
  const response=await env.ASSETS.fetch(new Request(target.toString(),request));
  return withHeaders(env,response,'volunteer-asset');
 }
 if(p==='/volunteer/assets/main.jpg'){
  if(!['GET','HEAD'].includes(request.method))return send({error:'method_not_allowed'},405);
  const target=new URL(request.url);target.pathname='/volunteer-main-real.jpg';target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),{method:request.method}));
  return withHeaders(env,new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,headers:{'content-type':'image/jpeg','cache-control':asset.ok?'public, max-age=86400':'no-store'}}),'volunteer-photo');
 }
 if(p===COAL_THANKS_IMAGE){
  if(!['GET','HEAD'].includes(request.method))return send({error:'method_not_allowed'},405);
  const target=new URL(request.url);target.pathname='/volunteer-coal-thanks-2026.jpg';target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),{method:request.method}));
  return withHeaders(env,new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,headers:{'content-type':'image/jpeg','cache-control':asset.ok?'public, max-age=86400':'no-store'}}),'volunteer-photo');
 }
 const photoAsset=p.match(/^\/volunteer\/assets\/coal-2026\/([0-9]{2})\.jpg$/);
 if(photoAsset&&COAL_PHOTOS.some(photo=>photo[0]===photoAsset[1])){
  if(!['GET','HEAD'].includes(request.method))return send({error:'method_not_allowed'},405);
  const target=new URL(request.url);target.pathname='/volunteer-coal-2026/'+photoAsset[1]+'.jpg';target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),{method:request.method}));
  const response=withHeaders(env,new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,headers:{'content-type':'image/jpeg','cache-control':asset.ok?'public, max-age=86400':'no-store'}}),'volunteer-photo');
  return response;
 }
 const photosPage=p.match(/^\/volunteer\/activities\/([a-z0-9-]{3,80})\/photos$/);
 if(photosPage&&['GET','HEAD'].includes(request.method)){
  const c=CAMPAIGNS[photosPage[1]];
  if(!c||c.slug!=='2026-coal-delivery')return withHeaders(env,new Response('Not Found',{status:404}),'volunteer-not-found');
  return withHeaders(env,new Response(request.method==='HEAD'?null:coalPhotosPage(c),{status:200,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}}),'volunteer-public');
 }
 const match=p.match(/^\/volunteer\/activities\/([a-z0-9-]{3,80})$/);
 if(['GET','HEAD'].includes(request.method)&&(p==='/volunteer'||p==='/volunteer/admin'||match)){
  const content=p==='/volunteer'?homePage():p==='/volunteer/admin'?adminPage():isAvailable(CAMPAIGNS[match[1]])?detailPage(CAMPAIGNS[match[1]]):null;
  if(!content)return withHeaders(env,new Response('Not Found',{status:404}),'volunteer-not-found');
  const response=withHeaders(env,new Response(request.method==='HEAD'?null:content,{status:200,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}}),'volunteer-public');
  if(p==='/volunteer/admin')response.headers.set('x-robots-tag','noindex, nofollow, noarchive');
  return response;
 }
 const api=p.match(/^\/volunteer\/api\/campaigns\/([a-z0-9-]{3,80})\/(status|apply|applicants)$/);
 if(api){
  const c=CAMPAIGNS[api[1]];
  if(!c)return send({error:'not_found'},404);
  if(api[2]==='applicants'){
   // ACTIVITY-APPLICANTS-001: the database function already masks every value.
   if(request.method!=='GET')return send({error:'method_not_allowed'},405);
   const result=await rpc(env,'activity_public_applicants',{p_workspace_slug:c.workspace,p_activity_key:c.key});
   if(!result.ok||!result.data?.ok)return send({error:'applicants_unavailable'},503);
   return send(result.data);
  }
  if(api[2]==='status'){
   if(request.method!=='GET')return send({error:'method_not_allowed'},405);
   const result=await rpc(env,'volunteer_campaign_public_status',{p_workspace_slug:c.workspace,p_activity_key:c.key});
   if(!result.ok||!result.data?.ok)return send({error:'status_unavailable',message:'접수 상태를 확인할 수 없습니다.'},503);
   return send({campaign:c.slug,...result.data});
  }
  if(request.method!=='POST')return send({error:'method_not_allowed'},405);
  const origin=request.headers.get('origin')||'';
  if(origin&&origin!=='https://ekodi.kr')return send({error:'origin_not_allowed'},403);
  if(Number(request.headers.get('content-length')||0)>10000)return send({error:'payload_too_large'},413);
  const data=await request.json().catch(()=>null);
  if(!data||typeof data!=='object')return send({error:'invalid_json'},400);
  if(String(data.website||'').trim())return send({error:'submission_rejected'},400);
  const mode=String(data.mode||'');
  const name=String(data.name||'').trim(),phone=String(data.phone||'').trim();
  const affiliation=String(data.affiliation||'').trim(),note=String(data.note||'').trim();
  const partySize=Number(data.partySize||0),bricks=Number(data.bricks||0);
  if(!['volunteer','pledge','both'].includes(mode)||!name||name.length>80||!/^(\+?[0-9][0-9\- ]{7,39})$/.test(phone)||affiliation.length>120||note.length>500||!Number.isInteger(partySize)||!Number.isInteger(bricks)||bricks<0||bricks>10000||(mode!=='pledge'&&(partySize<1||partySize>20))||(mode==='pledge'&&partySize!==0)||(mode==='volunteer'&&bricks!==0)||(mode!=='volunteer'&&bricks<1)||data.privacyConsent!==true)return send({error:'invalid_application',message:'필수 항목과 개인정보 동의를 확인해 주세요.'},400);
  const saved=await rpc(env,'volunteer_submit_application',{p_workspace_slug:c.workspace,p_activity_key:c.key,p_mode:mode,p_name:name,p_phone:phone,p_party_size:partySize,p_bricks:bricks,p_affiliation:affiliation,p_privacy_consent:true,p_photo_consent:data.photoConsent===true,p_note:note});
  if(!saved.ok){
   const detail=String(saved.data?.message||'');
   if(/APPLICATION_CLOSED|VOLUNTEER_DEADLINE_PASSED/.test(detail))return send({error:'application_closed',message:'신청 기한이 종료되었습니다.'},409);
   if(/CONTACT_IDENTITY_CONFLICT/.test(detail))return send({error:'contact_conflict',message:'연락처 등록 정보를 확인해 주세요. 담당자에게 문의해 주세요.'},409);
   return send({error:'application_unavailable',message:'신청 저장을 확인할 수 없습니다. 담당자에게 문의해 주세요.'},503);
  }
  if(!saved.data?.ok||!saved.data?.receipt_id)return send({error:'persistence_unverified',message:'신청 저장을 확인하지 못했습니다.'},503);
  return send({receiptId:saved.data.receipt_id,participationStatus:saved.data.participation_status||'',pledgeStatus:saved.data.pledge_status||'',message:'신청이 접수되었습니다.'});
 }
 if(p==='/volunteer/api/admin/finance'){
  if(request.method!=='POST')return send({error:'method_not_allowed'},405);
  if(request.headers.get('origin')!=='https://ekodi.kr')return send({error:'origin_not_allowed'},403);
  const token=String(request.headers.get('authorization')||'');
  if(!/^Bearer \S{20,}$/i.test(token))return send({error:'authentication_required'},401);
  const raw=await request.text();if(raw.length>12000)return send({error:'payload_too_large'},413);
  let data;try{data=JSON.parse(raw)}catch{return send({error:'invalid_json'},400)}
  const campaign=CAMPAIGNS[String(data?.campaign||'')],action=String(data?.action||'');
  if(!campaign)return send({error:'not_found'},404);
  if(!['list','add','edit','cancel','plan'].includes(action))return send({error:'invalid_action'},400);
  const result=await rpc(env,'volunteer_finance_command',{p_workspace_slug:campaign.workspace,p_activity_key:campaign.key,p_action:action,p_payload:data.payload||{}},token);
  if(!result.ok)return send({error:result.status===403?'forbidden':result.status===400?'invalid_entry':'admin_unavailable'},[400,401,403,409].includes(result.status)?result.status:503);
  if(!result.data?.ok)return send({error:'persistence_unverified'},503);
  return send(result.data);
 }
 if(p==='/volunteer/api/admin/pledges'||p==='/volunteer/api/admin/registrations'){
  if(request.method!=='POST')return send({error:'method_not_allowed'},405);
  const origin=request.headers.get('origin')||'';
  if(origin&&origin!=='https://ekodi.kr')return send({error:'origin_not_allowed'},403);
  const token=String(request.headers.get('authorization')||'');
  if(!/^Bearer \S{20,}$/i.test(token))return send({error:'authentication_required'},401);
  const data=await request.json().catch(()=>null);
  const c=CAMPAIGNS[String(data?.campaign||'')];
  if(!c)return send({error:'not_found'},404);
  const action=String(data?.action||'');
  const roster=p==='/volunteer/api/admin/registrations';
  const result=roster&&action==='list'
   ?await rpc(env,'volunteer_admin_registration_snapshot',{p_workspace_slug:c.workspace,p_activity_key:c.key},token)
   :!roster&&action==='list'
    ?await rpc(env,'volunteer_pledge_admin_snapshot',{p_workspace_slug:c.workspace,p_activity_key:c.key},token)
    :!roster&&action==='confirm'&&/^[0-9a-f-]{36}$/i.test(String(data?.pledgeId||''))
     ?await rpc(env,'volunteer_pledge_admin_confirm',{p_pledge_id:String(data.pledgeId)},token)
     :null;
  if(!result)return send({error:'invalid_action'},400);
  if(!result.ok)return send({error:result.status===403?'forbidden':'admin_unavailable'},result.status===401?401:result.status===403?403:503);
  return send(result.data&&typeof result.data==='object'?result.data:{result:result.data});
 }
 return withHeaders(env,new Response('Not Found',{status:404}),'volunteer-not-found');
}
