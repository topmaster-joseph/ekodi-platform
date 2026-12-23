// 2026 Christmas worship & events — live broadcast tab on /church/christmas/2026 and /mission/christmas/2026.
// Owner request 2026-12-20: "성탄축하예배 및 행사를 페이지에서 바로 라이브방송".
// The page embeds the single EKODI Live church viewer (owner rule 2026-12-12: one broadcast module,
// one viewer). Hosting stays on the EKODI Live studio; who may go live is enforced server-side (403),
// the page only shows the studio shortcut to platform admins.
import {LIVE_VIEWER_SRC} from './christmas-2026-order-sheets.js';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const CHRISTMAS_LIVE_TITLE='2026 성탄축하예배 및 행사';
export const CHRISTMAS_LIVE_VIEW_URL='/live/church/?mode=viewer';
// 2026-12-20 owner: the host studio is opened inside 에코디교회 마이페이지 「사이트관리 › 방송설정」, not as a standalone page.
// 2026-12-24 owner: the broadcast opens inside the worship presenter, next to the script — not in 마이페이지.
export const CHRISTMAS_LIVE_STUDIO_URL='/ekodichurch/christmas/261225/presenter/?live=1';
// 2026-12-23 소유자 지시: 채플처럼 원고·스크린·휴대폰이 함께 넘어가는 예배 화면(christmas-261225-page.js).
export const CHRISTMAS_TOGETHER_URL='/ekodichurch/christmas/261225/';
export const CHRISTMAS_LIVE_SCHEDULE=Object.freeze([
 Object.freeze(['12월 25일(금) 오전 11:00','Fri 25 Dec · 11:00','성탄축하예배 · 에코디교회','Christmas worship · EKODI Church']),
 Object.freeze(['12월 25일(금) 오후 3:00','Fri 25 Dec · 15:00','성탄 축하모임 · 기념식사 · 비비큐 무안청계점','Celebration & meal · BBQ Muan Cheonggye'])
]);
export function renderLivePanel(english=false){
 const t=(ko,en)=>english?en:ko;
 return '<section class="services christmas-live-panel" id="live" data-christmas-panel aria-label="'+t('성탄축하 라이브 방송','Christmas live broadcast')+'">'+
  '<div class="section-heading"><h2>'+t('성탄축하 라이브 방송','Christmas live broadcast')+'</h2><p>'+t('현장에 오지 못하셔도 이 페이지에서 바로 함께하세요. 방송이 시작되면 자동으로 연결됩니다.','Join from this page. The player connects automatically when the broadcast starts.')+'</p></div>'+
  '<ul class="christmas-live-schedule">'+CHRISTMAS_LIVE_SCHEDULE.map(r=>'<li><strong>'+esc(english?r[1]:r[0])+'</strong> '+esc(english?r[3]:r[2])+'</li>').join('')+'</ul>'+
  '<div class="christmas-live-player"><iframe src="'+esc(LIVE_VIEWER_SRC)+'" title="'+t('에코디 성탄축하 라이브 방송','EKODI Christmas live broadcast')+'" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>'+
  '<p class="christmas-live-note">'+t('방송 시간이 아니면 대기 화면이 보입니다. 화면 아래에서 통역 언어를 고를 수 있습니다.','Outside broadcast hours a waiting screen is shown. Interpretation languages can be chosen below the player.')+'</p>'+
  '<div class="christmas-live-actions"><a class="button primary" href="'+CHRISTMAS_TOGETHER_URL+'" target="_blank" rel="noopener">'+t('성탄예배 화면과 함께 보기','Watch with the worship slides')+'</a><a class="button secondary" href="'+esc(CHRISTMAS_LIVE_VIEW_URL)+'" target="_blank" rel="noopener">'+t('새 창에서 크게 보기','Open in a new window')+'</a><button type="button" class="button secondary" data-christmas-live-share>'+t('방송 링크 공유','Share the live link')+'</button>'+
  '<a class="button secondary" data-christmas-order-admin hidden href="'+CHRISTMAS_TOGETHER_URL+'presenter/">'+t('성탄예배 진행 화면','Worship presenter')+'</a>'+
  '<a class="button secondary christmas-live-studio" data-christmas-order-admin hidden href="'+esc(CHRISTMAS_LIVE_STUDIO_URL)+'">'+t('라이브방송 시작','Start broadcast')+'</a></div>'+
  '<p class="christmas-live-share-status" data-christmas-live-share-status role="status" aria-live="polite"></p></section>';
}
