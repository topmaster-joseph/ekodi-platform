// 2026 Christmas order-of-service sheets (owner request 2026-12-11): printable online and
// paired with the shared EKODI live viewer. Worship = 에코디교회, celebration meal = 에코디선교회.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const LIVE_VIEWER_SRC='/live/church/?mode=viewer&embed=church-online';
export const ORDER_SHEETS=Object.freeze([
 Object.freeze({id:'order-worship',org:'에코디교회 · EKODI CHURCH',title:'2026 성탄축하예배',sub:'Christmas Worship · 2026. 12. 25. (금) 오전 11:00',
  info:[['일시','2026년 12월 25일(금) 오전 11시'],['장소','에코디교회 (전남 무안군 청계면 백련동1길 17-4)'],['인도','정찬균 목사']],
  head:['순서','내용','담당'],rows:[
   ['예배로의 부름','이사야 9:6','인도자'],['경배 찬송','새찬송가 115장 「기쁘다 구주 오셨네」','다같이'],['신앙고백','사도신경','다같이'],
   ['성탄 찬송','새찬송가 122장 「참 반가운 성도여」','다같이'],['대표기도','',''],['성경봉독','누가복음 2:8–14',''],['특별찬양','',''],
   ['말씀','「우리에게 오신 예수님」','정찬균 목사'],['응답 찬송','새찬송가 109장 「고요한 밤 거룩한 밤」','다같이'],['봉헌 · 봉헌기도','','인도자'],
   ['성탄 인사 · 광고','오후 축하모임 · 기념식사 안내','인도자'],['송영 · 축도','','정찬균 목사']],
  notes:['예배 후 오후 3시, 에코디선교회 주관 「성탄 축하모임 · 기념식사」가 이어집니다 (비비큐 무안청계점, 예정).','누구나 환영 · 무료 | 사전등록 ekodi.kr/mission/christmas/2026'],
  foot:'에코디교회 · 문의 010-3501-8542'}),
 Object.freeze({id:'order-meal',org:'에코디선교회 · EKODI MISSION',title:'성탄 축하모임 · 기념식사',sub:'Christmas Celebration & Meal · 2026. 12. 25. (금) 15:00–17:00',
  info:[['일시','2026년 12월 25일(금) 오후 3시 – 5시'],['장소','비비큐 무안청계점 (예정)'],['대상','누구나 환영 · 무료 · 사전등록 (50명)']],
  head:['시간','내용','담당'],rows:[
   ['14:30','준비팀 도착 · 자리 배치 · 접수 준비','준비팀'],['15:00','접수 · 환영 (사전등록 확인, 명찰)','접수팀'],
   ['15:10','여는 인사 · 성탄 축하','정찬균 목사'],['15:15','감사기도',''],['15:20','함께 기념식사','다같이'],
   ['16:10','성탄 축하 나눔 — 성탄 격려 메시지 소개, 참석자 소감','진행자'],['16:30','함께 캐럴 부르기 · 선물 나눔','진행자'],
   ['16:50','기념사진 · 마침 기도','정찬균 목사'],['17:00','마침 · 정리','준비팀']],
  notes:['장소는 예정이며 확정되면 안내가 바뀝니다. 식사 인원과 메뉴는 사전등록 인원 기준으로 준비합니다.','사전등록 ekodi.kr/mission/christmas/2026'],
  foot:'에코디선교회 · 문의 010-3501-8542'})
]);
function sheet(s){
 return '<article class="christmas-order-sheet" id="'+s.id+'" data-christmas-order="'+s.id+'"><header><p class="christmas-order-org">'+esc(s.org)+'</p><h3>'+esc(s.title)+'</h3><p class="christmas-order-sub">'+esc(s.sub)+'</p></header>'+
  '<dl class="christmas-order-info">'+s.info.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+
  '<table class="christmas-order-table"><thead><tr>'+s.head.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
  s.rows.map(r=>'<tr><th scope="row">'+esc(r[0])+'</th><td>'+esc(r[1])+'</td><td>'+esc(r[2])+'</td></tr>').join('')+'</tbody></table>'+
  '<ul class="christmas-order-notes">'+s.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul><p class="christmas-order-foot">'+esc(s.foot)+'</p>'+
  '<div class="christmas-order-actions"><button type="button" class="button primary" data-christmas-print="'+s.id+'">이 순서지 인쇄</button><button type="button" class="button secondary" data-christmas-live-open="'+s.id+'">라이브 방송 보기</button><a class="button secondary" href="/live/church/" target="_blank" rel="noopener">새 창에서 방송 보기</a></div>'+
  '<div class="christmas-order-live" data-christmas-live="'+s.id+'" hidden><p>에코디 라이브 방송 — 방송 시간이 아니면 대기 화면이 보입니다.</p></div></article>';
}
export function renderOrderSheets(english=false){
 const t=(ko,en)=>english?en:ko;
 return '<section class="christmas-order-sheets" aria-labelledby="christmas-order-title"><div class="section-heading"><h2 id="christmas-order-title">'+t('예배 · 축하모임 순서지','Order of service')+'</h2><p>'+t('화면에서 보고, 바로 인쇄하고, 라이브 방송으로 함께하세요.','View, print and join the live broadcast.')+'</p></div><div class="christmas-order-grid">'+ORDER_SHEETS.map(sheet).join('')+'</div></section>';
}
