// Owner-supplied preparation photos for the 2026 Christmas outreach (2026-12-10).
// Files live in space/ and are served through EKODIMISSION_ASSETS (resized, metadata stripped).
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const PREP_PHOTO_BASE='/mission/assets/';
export const PREP_PHOTOS=[
 ['christmas-2026-prep-01.jpg',1400,1050,'초대장 용지 재단','Cutting the invitation card stock','함께 자를 대고 초대장 바탕 용지를 재단합니다.','Measuring and cutting the card stock together.'],
 ['christmas-2026-prep-02.jpg',1400,1050,'용지 펼치고 접기','Unrolling and folding the paper','큰 종이를 펼쳐 초대장 크기로 나눕니다.','Unrolling large sheets to divide them into invitation size.'],
 ['christmas-2026-prep-03.jpg',1400,1050,'자를 대고 자르기','Cutting with a ruler','반듯한 초대장을 위해 한 장 한 장 정성껏 자릅니다.','Each sheet is cut carefully for a clean card.'],
 ['christmas-2026-prep-04.jpg',1400,1050,'초대장 붙이기','Mounting the invitations','인쇄한 말씀 초대장을 색지 위에 붙입니다.','Mounting the printed Scripture invitations on colored card.'],
 ['christmas-2026-prep-05.jpg',1400,1050,'완성된 초대장','Finished invitations','서로 다른 말씀이 담긴 색색의 성탄 초대장이 완성되었습니다.','Colorful invitations, each carrying a different verse, are ready.'],
 ['christmas-2026-prep-06.jpg',1050,1400,'성탄축하예배 및 식사 안내 시안','Worship & meal flyer draft','12월 25일 성탄축하예배(11:00)와 성탄축하식사(15:00~17:00) 안내 시안입니다.','Draft flyer for Christmas worship (11:00) and the meal (15:00–17:00) on Dec 25.'],
 ['christmas-2026-prep-07.jpg',1400,1050,'지난 2024년 성탄 초대장','The 2024 Christmas invitation','2024년 성탄절에도 이웃을 초대했던 안내장입니다.','The card we used to invite neighbors at Christmas 2024.']
];
export function renderPrepPhotos(english=false){
 const t=(ko,en)=>english?en:ko;
 return '<section class="services christmas-photos" id="photos" data-christmas-panel data-christmas-photos><div class="section-heading"><h2>'+t('관련사진','Photos')+'</h2><p>'+t('성탄행사를 준비하는 사람들 — 초대장을 자르고, 붙이고, 한 장씩 마음을 담았습니다.','The people preparing Christmas — cutting, mounting and filling each invitation with care.')+'</p></div>'+
  '<h3 class="christmas-photos-title">'+t('성탄행사 준비','Preparing for Christmas')+' <small>2026.12</small></h3><ul class="christmas-photo-grid">'+
  PREP_PHOTOS.map(([f,w,h,ko,en,dko,den])=>'<li><a href="'+PREP_PHOTO_BASE+f+'" target="_blank" rel="noopener"><img src="'+PREP_PHOTO_BASE+f+'" width="'+w+'" height="'+h+'" loading="lazy" decoding="async" alt="'+esc(t(ko,en)+' — '+t(dko,den))+'"></a><div><strong>'+esc(t(ko,en))+'</strong><span>'+esc(t(dko,den))+'</span></div></li>').join('')+
  '</ul></section>';
}
