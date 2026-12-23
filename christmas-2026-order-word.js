// 2026 Christmas worship order sheet — back page: Scripture and hymns.
// Owner request 2026-12-20 23:47: 순서지에 찬양곡과 본문말씀을 넣고, 설교는 본문에 근거해
// 성탄의 기쁨만이 아니라 시대적 통찰과 개인 묵상·실제 적용까지 이어지게.
// 2026-12-22 소유자 지시: 말씀 개요~이번 주 실천은 최고관리자 전용 「성탄메시지」 탭(christmas-2026-message.js)으로 옮김.
// Scripture: 개역한글(1961, 저작권 보호기간 만료) — verified against bible.com version 88 on 2026-12-20.
// Hymn lyrics are NOT reproduced: the Korean 새찬송가 texts are under 한국찬송가공회 copyright,
// so the sheet lists number, title and the public-domain original only (lyrics: 찬송가·예배 PPT).
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ORDER_WORD=Object.freeze({
 'order-worship':Object.freeze({
  version:'개역한글',
  scripture:Object.freeze([
   Object.freeze({ref:'이사야 9:2, 6',verses:Object.freeze([
    ['2','흑암에 행하던 백성이 큰 빛을 보고 사망의 그늘진 땅에 거하던 자에게 빛이 비취도다'],
    ['6','이는 한 아기가 우리에게 났고 한 아들을 우리에게 주신바 되었는데 그 어깨에는 정사를 메었고 그 이름은 기묘자라, 모사라, 전능하신 하나님이라, 영존하시는 아버지라, 평강의 왕이라 할것임이라']])}),
   Object.freeze({ref:'누가복음 2:8–14',verses:Object.freeze([
    ['8','그 지경에 목자들이 밖에서 밤에 자기 양떼를 지키더니'],
    ['9','주의 사자가 곁에 서고 주의 영광이 저희를 두루 비취매 크게 무서워하는지라'],
    ['10','천사가 이르되 무서워 말라 보라 내가 온 백성에게 미칠 큰 기쁨의 좋은 소식을 너희에게 전하노라'],
    ['11','오늘날 다윗의 동네에 너희를 위하여 구주가 나셨으니 곧 그리스도 주시니라'],
    ['12','너희가 가서 강보에 싸여 구유에 누인 아기를 보리니 이것이 너희에게 표적이니라 하더니'],
    ['13','홀연히 허다한 천군이 그 천사와 함께 있어 하나님을 찬송하여 가로되'],
    ['14','지극히 높은 곳에서는 하나님께 영광이요 땅에서는 기뻐하심을 입은 사람들 중에 평화로다 하니라']])})
  ]),
  hymns:Object.freeze([
   ['기쁨의 찬송','새찬송가 115장 「기쁘다 구주 오셨네」','원곡 Joy to the World · 아이작 와츠(1719)'],
   ['성탄 찬양','새찬송가 122장 「참 반가운 성도여」','원곡 Adeste Fideles · 18세기 라틴 찬송'],
   ['기쁨의 응답','새찬송가 109장 「고요한 밤 거룩한 밤」','원곡 Stille Nacht · 모어 작사, 그루버 작곡(1818)']
  ])
 })
});
export function renderOrderWord(id){
 const w=ORDER_WORD[id];if(!w)return '';
 return '<section class="christmas-order-word" aria-label="본문말씀 · 찬양">'+
  '<div class="christmas-order-readings"><h4>본문말씀 <small>('+esc(w.version)+')</small></h4>'+
  w.scripture.map(s=>'<div class="christmas-order-scripture"><p class="ref">'+esc(s.ref)+'</p><p>'+s.verses.map(([n,t])=>'<span class="verse"><sup>'+esc(n)+'</sup>'+esc(t)+'</span>').join(' ')+'</p></div>').join('')+
  '</div><div class="christmas-order-songs"><h4>찬양</h4><ul class="christmas-order-hymns">'+w.hymns.map(([when,title,orig])=>'<li><b>'+esc(when)+'</b> '+esc(title)+'<small>'+esc(orig)+'</small></li>').join('')+'</ul>'+
  '<p class="christmas-order-hymn-note">가사는 찬송가와 예배 화면(PPT)으로 함께 부릅니다.</p></div>'+
  '</section>';
}
