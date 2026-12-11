// Owner-supplied preparation photos for the 2026 Christmas outreach (2026-12-10, 12-11).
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
 ['christmas-2026-prep-07.jpg',1400,1050,'2024년 성탄 초대장','The 2024 invitation']
];
// [key,step ko,step en,line ko,line en,photo indexes]
export const PREP_STEPS=[
 ['cut','재단','Cut','종이를 펼치고, 재고, 자르며 시작했어요.','We began by unrolling, measuring and cutting.',[0,1,2]],
 ['mount','붙이기','Mount','한 구절씩 인쇄한 말씀을 색지 위에 붙였어요.','Each printed verse was mounted on colored card.',[3]],
 ['decorate','꾸미기','Decorate','펜과 리본, 작은 장식으로 저마다의 마음을 더했어요.','Pens, ribbons and little gems added each heart.',[4]],
 ['done','완성','Ready','서로 다른 말씀 500장이 거리로 나갈 준비를 마쳤어요.','500 cards, each a different verse, ready for the streets.',[5]],
 ['flyer','안내 시안','Flyer','예배와 식사로 초대하는 안내문도 함께 만들었어요.','An invitation to worship and the meal, too.',[6]],
 ['2024','2024년','2024','2년 전에도 같은 마음으로 이웃을 초대했어요.','Two years ago we invited our neighbors the same way.',[7]]
];
export function renderPrepPhotos(english=false){
 const t=(ko,en)=>english?en:ko;
 const tabs=PREP_STEPS.map(([k,ko,en],i)=>'<button type="button" role="tab" id="photo-step-'+k+'" aria-controls="photo-panel-'+k+'" aria-selected="'+(i===0)+'" tabindex="'+(i===0?0:-1)+'" data-photo-step="'+k+'"><span class="xmas-step-no">'+String(i+1).padStart(2,'0')+'</span>'+esc(t(ko,en))+'</button>').join('');
 const panels=PREP_STEPS.map(([k,,,lko,len,idx],i)=>'<div role="tabpanel" id="photo-panel-'+k+'" aria-labelledby="photo-step-'+k+'" data-photo-panel="'+k+'"'+(i===0?'':' data-photo-later')+'><p class="xmas-step-line">'+esc(t(lko,len))+'</p><ul class="xmas-step-photos'+(idx.length>1?' multi':'')+'">'+
  idx.map(n=>{const [f,w,h,ako,aen]=PREP_PHOTOS[n];return '<li><a href="'+PREP_PHOTO_BASE+f+'" target="_blank" rel="noopener"><img src="'+PREP_PHOTO_BASE+f+'" width="'+w+'" height="'+h+'" loading="lazy" decoding="async" alt="'+esc(t(ako,aen))+'"></a></li>';}).join('')+'</ul></div>').join('');
 return '<section class="services christmas-photos" id="photos" data-christmas-panel data-christmas-photos><div class="xmas-photo-head"><p class="xmas-photo-kicker">✝ '+t('준비하는 사람들','Behind the invitations')+'</p><h2>'+t('관련사진','Photos')+'</h2></div>'+
  '<div class="xmas-photo-steps" data-christmas-photo-steps><div class="xmas-step-tabs" role="tablist" aria-label="'+t('준비 단계','Preparation steps')+'">'+tabs+'</div>'+panels+'</div></section>';
}
