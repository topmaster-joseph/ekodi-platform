// Owner-supplied preparation photos for the 2026 Christmas outreach (2026-12-10, 12-11, 12-12 meeting, 12-15 shop display, 12-22 pressed-flower cards) and of the Dec 25 celebration and meal (12-27).
// Files live in space/ and are served through EKODIMISSION_ASSETS (resized, metadata stripped).
// Shown as step tabs: each step button reveals only its own photos and one short line.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const PREP_PHOTO_BASE='/mission/assets/';
// [file,width,height,alt ko,alt en]
export const PREP_PHOTOS=[
 ['christmas-2026-prep-01.jpg',1400,1050,'자를 대고 초대장 바탕 용지를 재단하는 모습','Measuring the card stock'],
 ['christmas-2026-prep-02.jpg',1400,1050,'큰 종이를 펼쳐 초대장 크기로 나누는 모습','Dividing large sheets'],
 ['christmas-2026-prep-03.jpg',1400,1050,'한 장씩 반듯하게 자르는 모습','Cutting each sheet'],
 ['christmas-2026-prep-04.jpg',1400,1050,'인쇄한 말씀 초대장을 색지에 붙이는 모습','Mounting the printed verses'],
 ['christmas-2026-prep-08.jpg',1400,1050,'펜과 끈, 장식으로 초대장을 꾸미는 모습','Decorating with pens, ribbons and beads'],
 ['christmas-2026-prep-05.jpg',1400,1050,'색색의 완성된 말씀 초대장','The finished invitations'],
 ['christmas-2026-prep-06.jpg',1050,1400,'성탄축하예배 및 식사 안내 시안','The worship & meal flyer draft'],
 ['christmas-2026-prep-07.jpg',1400,1050,'2024년 성탄 초대장','The 2024 invitation'],
 ['christmas-2026-prep-09.jpg',1400,1050,'12일 준비모임, 다섯 명이 한 테이블에서 카드를 만드는 모습','Five friends making cards at one table'],
 ['christmas-2026-prep-10.jpg',1400,1050,'웃으며 리스 재료를 고르는 준비모임','Picking wreath materials, laughing together'],
 ['christmas-2026-prep-11.jpg',1400,1050,'글루건으로 리스를 붙이고 스티커를 다는 두 사람','Two volunteers gluing wreaths and labels'],
 ['christmas-2026-prep-12.jpg',1400,1050,'반짝이 리스를 하나씩 완성하는 손길','Finishing tinsel wreaths one by one'],
 ['christmas-2026-prep-13.jpg',1400,1050,'리본과 방울로 마무리하는 모습','Adding bows and bells'],
 ['christmas-2026-prep-14.jpg',1050,1400,'모임에 함께 온 아이들','The children who came along'],
 ['christmas-2026-prep-15.jpg',1050,1400,'완성한 리스 카드들을 들고 미소 짓는 봉사자','A volunteer smiling with her finished cards'],
 ['christmas-2026-prep-16.jpg',1050,1400,'초대장과 리스 카드를 함께 들어 보이는 봉사자','Invitation and wreath card, side by side'],
 ['christmas-2026-prep-17.jpg',1050,1400,'성탄축하예배 및 식사 초대장과 리스 카드','The worship & meal invitation with a wreath card'],
 ['christmas-2026-prep-18.jpg',1050,1400,'초록 리스 카드와 초대장을 든 모습','A green wreath card with the invitation'],
 ['christmas-2026-prep-19.jpg',1050,1400,'초대장을 받고 환하게 웃는 모습','A bright smile with the invitation'],
 ['christmas-2026-prep-20.jpg',1400,1050,'에코디 공간 테이블에 펼쳐 놓은 성탄 카드들','Christmas cards laid out at the EKODI space'],
 ['christmas-2026-prep-21.jpg',1400,1050,'청계면 가게 계산대에 놓인 성탄 리스 카드','Wreath cards on a Cheonggye shop counter'],
 ['christmas-2026-prep-22.jpg',1400,1050,'말린 꽃과 리본, 글루건으로 성탄 꽃 카드를 만드는 손길','Making a Christmas card with dried flowers, ribbon and a glue gun'],
 ['christmas-2026-prep-23.jpg',1050,1400,'완성한 꽃다발 성탄 카드 두 장을 들어 보이는 모습','Holding up two finished bouquet cards'],
 ['christmas-2026-prep-24.jpg',1050,1400,'가게에서 성탄 꽃 카드 두 장을 들고 눈웃음 짓는 모습','Smiling eyes behind two flower cards in a shop'],
 ['christmas-2026-prep-25.jpg',1050,1400,'성탄 초대장을 나누어 주러 가는 사람의 뒷모습','On the way to hand out Christmas invitations'],
 ['christmas-2026-prep-26.jpg',1400,788,'성탄 축하모임을 마치고 어린이와 어른이 함께 찍은 단체사진','Everyone together at the Christmas celebration'],
 ['christmas-2026-prep-27.jpg',1400,788,'촛불 끄기 게임을 응원하며 지켜보는 사람들','Cheering on the candle-blowing game'],
 ['christmas-2026-prep-28.jpg',1400,788,'빨대로 마시멜로를 옮기는 두 팀의 게임','Two teams moving marshmallows with straws'],
 ['christmas-2026-prep-29.jpg',1400,788,'산타 모자를 쓰고 몸짓으로 설명하는 게임','A gesture game in a Santa hat'],
 ['christmas-2026-prep-30.jpg',787,1400,'「동방박사」 낱말 카드를 들고 게임을 이끄는 진행자','The host leading a word-card game'],
 ['christmas-2026-prep-31.jpg',1400,788,'나란히 서서 미소 짓는 네 사람','Four friends smiling side by side'],
 ['christmas-2026-prep-32.jpg',1400,1400,'어깨동무하고 함께 웃는 세 사람','Three together, arms around each other'],
 ['christmas-2026-prep-33.jpg',1400,788,'아이들과 함께 자리에 앉은 참석자들','Guests seated with little ones'],
 ['christmas-2026-prep-34.jpg',1400,1049,'테이블마다 둘러앉아 식사하는 모습','Sharing the meal around the tables'],
 ['christmas-2026-prep-35.jpg',1400,788,'음식을 나누며 즐거워하는 아이들과 어른','Children and adults enjoying the food']
];
// Step video: [step key,file,poster,width,height,label ko,label en]
export const PREP_VIDEOS=[
 ['meeting','christmas-2026-prep-meeting.mp4','christmas-2026-prep-meeting-poster.jpg',1280,720,'12일 준비모임 영상','Video from the Dec 12 meeting']
];
// [key,step ko,step en,line ko,line en,photo indexes]
export const PREP_STEPS=[
 ['celebration','성탄 축하모임','Celebration','12월 25일, 아이부터 어른까지 한자리에 모여 게임과 웃음으로 성탄을 축하했어요.','On Dec 25, young and old gathered to celebrate Christmas with games and laughter.',[25,26,27,28,29,30,31,32]],
 ['meal','기념식사','The meal','한 식탁에 둘러앉아 따뜻한 음식과 이야기를 나눴어요.','Around the tables we shared warm food and stories.',[33,34]],
 ['cut','재단','Cut','종이를 펼치고, 재고, 자르며 시작했어요.','We began by unrolling, measuring and cutting.',[0,1,2]],
 ['mount','붙이기','Mount','한 구절씩 인쇄한 말씀을 색지 위에 붙였어요.','Each printed verse was mounted on colored card.',[3]],
 ['decorate','꾸미기','Decorate','펜과 리본, 작은 장식으로 저마다의 마음을 더했어요.','Pens, ribbons and little gems added each heart.',[4]],
 ['done','완성','Ready','서로 다른 말씀 500장이 거리로 나갈 준비를 마쳤어요.','500 cards, each a different verse, ready for the streets.',[5]],
 ['flyer','안내 시안','Flyer','예배와 식사로 초대하는 안내문도 함께 만들었어요.','An invitation to worship and the meal, too.',[6]],
 ['meeting','12일 모임','Dec 12','12일, 아이들까지 한자리에 모여 웃음 속에 손을 보탰어요.','On Dec 12, children and all, we gathered and lent a hand.',[8,9,10,11,12,13]],
 ['wreath','리스 카드','Wreaths','반짝이 리스 카드에 초대장을 곁들여 이웃에게 건넵니다.','Tinsel wreath cards travel with each invitation.',[14,15,16,17,18]],
 ['shops','가게 비치','In shops','완성한 성탄 카드를 청계면 가게 계산대에 놓아 이웃과 나눕니다.','Finished cards now sit on Cheonggye shop counters for neighbors.',[19,20]],
 ['flowers','꽃 카드','Flower cards','말린 꽃을 한 송이씩 엮어 "기뻐하라, 예수님이 나셨다"는 소식을 카드에 담고, 성탄 초대장을 나누러 길을 나섰어요.','Dried flowers, tied one by one, carry the news: Rejoice! Jesus is born! Then we set out to share the invitations.',[21,22,23,24]],
 ['2024','2024년','2024','2년 전에도 같은 마음으로 이웃을 초대했어요.','Two years ago we invited our neighbors the same way.',[7]]
];
export function renderPrepPhotos(english=false){
 const t=(ko,en)=>english?en:ko;
 const tabs=PREP_STEPS.map(([k,ko,en],i)=>'<button type="button" role="tab" id="photo-step-'+k+'" aria-controls="photo-panel-'+k+'" aria-selected="'+(i===0)+'" tabindex="'+(i===0?0:-1)+'" data-photo-step="'+k+'"><span class="xmas-step-no">'+String(i+1).padStart(2,'0')+'</span>'+esc(t(ko,en))+'</button>').join('');
 const panels=PREP_STEPS.map(([k,,,lko,len,idx],i)=>'<div role="tabpanel" id="photo-panel-'+k+'" aria-labelledby="photo-step-'+k+'" data-photo-panel="'+k+'"'+(i===0?'':' data-photo-later')+'><p class="xmas-step-line">'+esc(t(lko,len))+'</p><ul class="xmas-step-photos'+(idx.length>1?' multi':'')+(idx.length>3?' many':'')+'">'+
  PREP_VIDEOS.filter(v=>v[0]===k).map(([,vf,vp,vw,vh,vko,ven])=>'<li class="xmas-step-video"><video controls playsinline preload="none" width="'+vw+'" height="'+vh+'" poster="'+PREP_PHOTO_BASE+vp+'" aria-label="'+esc(t(vko,ven))+'" data-photo-video><source src="'+PREP_PHOTO_BASE+vf+'" type="video/mp4"></video></li>').join('')+
  idx.map(n=>{const [f,w,h,ako,aen]=PREP_PHOTOS[n];return '<li'+(h>w?' class="tall"':'')+'><a href="'+PREP_PHOTO_BASE+f+'" target="_blank" rel="noopener"><img src="'+PREP_PHOTO_BASE+f+'" width="'+w+'" height="'+h+'" loading="lazy" decoding="async" alt="'+esc(t(ako,aen))+'"></a></li>';}).join('')+'</ul></div>').join('');
 return '<section class="services christmas-photos" id="photos" data-christmas-panel data-christmas-photos><div class="xmas-photo-head"><p class="xmas-photo-kicker">✝ '+t('준비부터 성탄절까지','From preparation to Christmas Day')+'</p><h2>'+t('관련사진','Photos')+'</h2></div>'+
  '<div class="xmas-photo-steps" data-christmas-photo-steps><div class="xmas-step-tabs" role="tablist" aria-label="'+t('준비 단계','Preparation steps')+'">'+tabs+'</div>'+panels+'</div></section>';
}
