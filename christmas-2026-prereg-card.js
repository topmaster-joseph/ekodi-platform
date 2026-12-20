// Cute pre-registration guide shown above the Christmas registration form (owner request 2026-12-11).
export function renderPreregCard(english=false){
 const t=(ko,en)=>english?en:ko;
 const step=(icon,time,title,place)=>'<li><span class="xmas-prereg-icon" aria-hidden="true">'+icon+'</span><span class="xmas-prereg-time">'+time+'</span><strong>'+title+'</strong><small>'+place+'</small></li>';
 return '<aside class="xmas-prereg" data-christmas-prereg aria-labelledby="xmas-prereg-title">'+
  '<p class="xmas-prereg-kicker"><span aria-hidden="true">🎄</span> '+t('12월 25일(금) · 누구나 무료','Fri, Dec 25 · Free for everyone')+'</p>'+
  '<h3 id="xmas-prereg-title">'+t('함께 웃고 나누는 성탄의 하루','A Christmas day to laugh and share together')+'</h3>'+
  '<ol class="xmas-prereg-steps">'+
   step('⛪','11:00',t('성탄축하예배','Christmas worship'),t('에코디교회','EKODI Church'))+
   // 2026-12-20 소유자 지시: 15:00 축하모임, 16:00 기념식사로 나누고 젠가 놀이마당 문구는 삭제.
   step('🎉','15:00',t('축하모임','Celebration'),t('비비큐 무안청계점','bb.q Muan Cheonggye'))+
   step('🍗','16:00',t('기념식사','Celebration meal'),t('비비큐 무안청계점','bb.q Muan Cheonggye'))+
  '</ol>'+
  '<ul class="xmas-prereg-chips">'+
   '<li><span aria-hidden="true">👥</span> '+t('준비 인원 포함 총 50명','50 people in total, incl. helpers')+'</li>'+
   '<li><span aria-hidden="true">📅</span> '+t('12월 23일(수)까지 접수','Register by Wed, Dec 23')+'</li>'+
  '</ul>'+
  '<div class="xmas-prereg-bring"><strong>'+t('챙겨 오면 좋아요','Nice to bring')+'</strong>'+
   '<p><span aria-hidden="true">🎭</span> '+t('가면무도회 가면 — 다 함께 쓰면 더 즐거워요!','A masquerade mask — more fun together!')+'</p>'+
   '<p><span aria-hidden="true">🍪</span> '+t('함께 나눌 다과나 음식 (없어도 괜찮아요)','Snacks or food to share (optional)')+'</p></div>'+
  '<p class="xmas-prereg-foot">'+t('에코디선교회 · 목포 언약교회 연합','EKODI Mission · Mokpo Covenant Church')+'</p></aside>';
}
