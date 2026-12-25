// CHRISTMAS-VIDEOS-001 (2026-12-25 소유자 지시): 성탄축하 기념행사 및 식사 관련영상 탭.
// 영상 파일은 저장하지 않고 유튜브 링크로만 보여 준다(2026-11-21 영상 정책).
// 쇼츠를 유튜브에 올리면 아래 목록에 kind:'short' 한 줄을 추가한다 — 재생 화면과 공유 버튼이 함께 생긴다.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const CHRISTMAS_VIDEO_FRAME_ORIGIN='https://www.youtube-nocookie.com';
export const CHRISTMAS_VIDEOS=Object.freeze([
 Object.freeze({id:'pd_lfpyGcM0',kind:'full',ko:'우리에게 오신 예수님 | 성탄축하 기념식사',en:'Jesus came to us | Christmas celebration meal'})
]);
export const christmasVideoUrl=v=>v.kind==='short'?'https://www.youtube.com/shorts/'+v.id:'https://youtu.be/'+v.id;
export function christmasVideoCsp(csp){
 const s=String(csp||'');
 return !s||/frame-src/.test(s)?s:s.replace("object-src 'none'","object-src 'none'; frame-src 'self' "+CHRISTMAS_VIDEO_FRAME_ORIGIN);
}
export function renderVideosTab(english=false){return '<a href="#videos" data-christmas-tab="videos">'+(english?'Event videos':'기념행사·식사 영상')+'</a>';}
export function renderVideos(english=false,videos=CHRISTMAS_VIDEOS){
 const t=(ko,en)=>english?en:ko;
 const card=v=>{const title=t(v.ko,v.en),url=christmasVideoUrl(v);
  return '<li class="xmas-video is-'+(v.kind==='short'?'short':'full')+'"><div class="xmas-video-frame"><iframe src="'+CHRISTMAS_VIDEO_FRAME_ORIGIN+'/embed/'+esc(v.id)+'?rel=0&amp;playsinline=1" title="'+esc(title)+'" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>'+
   '<h3>'+esc(title)+'</h3><p class="xmas-video-link"><a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(url.replace('https://',''))+'</a></p>'+
   '<div class="xmas-video-actions"><button type="button" class="button primary" data-christmas-video-share="'+esc(url)+'" data-share-title="'+esc(title)+'">'+t('영상 공유','Share video')+'</button><a class="button secondary" href="'+esc(url)+'" target="_blank" rel="noopener">'+t('유튜브에서 보기','Watch on YouTube')+'</a></div></li>';};
 const full=videos.filter(v=>v.kind!=='short'),shorts=videos.filter(v=>v.kind==='short');
 return '<section class="services xmas-videos" id="videos" data-christmas-panel><h2>'+t('성탄축하 기념행사 및 식사 관련영상','Christmas celebration & meal videos')+'</h2>'+
  '<ul class="xmas-video-list">'+full.map(card).join('')+'</ul>'+
  (shorts.length?'<h3 class="xmas-video-shorts-title">'+t('쇼츠','Shorts')+'</h3><ul class="xmas-video-list is-shorts">'+shorts.map(card).join('')+'</ul>':'')+
  '<p class="xmas-video-status" data-christmas-video-status role="status" aria-live="polite"></p></section>';
}
