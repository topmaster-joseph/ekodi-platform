// CHRISTMAS-SLIDESHOW-001 (2026-12-25 소유자 지시): 성탄행사 사진을 멈추지 않고 돌려 보여 주는 별도 탭.
// 사진 정본은 christmas-2026-prep-photos.js 하나다. 관련사진에 사진을 추가하면 슬라이드쇼에도 자동으로 들어간다.
import {PREP_PHOTOS,PREP_STEPS,PREP_PHOTO_BASE} from './christmas-2026-prep-photos.js';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function slideshowPhotos(english=false){
 return PREP_STEPS.flatMap(([, ko,en,lko,len,idx])=>idx.map(n=>{const [f,,,ako,aen]=PREP_PHOTOS[n];return {src:PREP_PHOTO_BASE+f,alt:english?aen:ako,step:english?en:ko,line:english?len:lko};}));
}
export function renderSlideshowTab(english=false){return '<a href="#slideshow" data-christmas-tab="slideshow">'+(english?'Slideshow':'사진 슬라이드쇼')+'</a>';}
export function renderSlideshow(english=false){
 const t=(ko,en)=>english?en:ko,photos=slideshowPhotos(english),first=photos[0];
 return '<section class="services xmas-show-panel" id="slideshow" data-christmas-panel><h2>'+t('사진 슬라이드쇼','Photo slideshow')+'</h2>'+
  '<div class="xmas-show" data-christmas-show data-photos="'+esc(JSON.stringify(photos))+'">'+
  '<div class="xmas-show-stage" data-show-stage><img class="xmas-show-back" data-show-back alt="" aria-hidden="true"><img class="xmas-show-photo is-on" data-show-photo src="'+esc(first.src)+'" alt="'+esc(first.alt)+'" loading="lazy" decoding="async"><img class="xmas-show-photo" data-show-photo alt="" aria-hidden="true">'+
  '<p class="xmas-show-caption"><strong data-show-step>'+esc(first.step)+'</strong><span data-show-line>'+esc(first.line)+'</span></p></div>'+
  '<div class="xmas-show-controls" data-show-controls hidden><button type="button" data-show-prev>'+t('이전','Previous')+'</button><button type="button" data-show-toggle>'+t('일시정지','Pause')+'</button><button type="button" data-show-next>'+t('다음','Next')+'</button>'+
  '<label>'+t('넘김','Every')+' <select data-show-speed>'+[4,7,10,15].map(s=>'<option value="'+s+'"'+(s===7?' selected':'')+'>'+s+t('초','s')+'</option>').join('')+'</select></label><output data-show-position>1 / '+photos.length+'</output>'+
  '<button type="button" class="xmas-show-full" data-show-full>'+t('전체화면','Full screen')+'</button></div></div></section>';
}
