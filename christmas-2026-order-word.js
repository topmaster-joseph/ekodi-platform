// 2026 Christmas worship order sheet — back page: Scripture, hymns and the message outline.
// Owner request 2026-12-20 23:47: 순서지에 찬양곡과 본문말씀을 넣고, 설교는 본문에 근거해
// 성탄의 기쁨만이 아니라 시대적 통찰과 개인 묵상·실제 적용까지 이어지게.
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
  ]),
  message:Object.freeze({
   title:'우리에게 오신 예수님',
   text:'이사야 9:2, 6 · 누가복음 2:8–14',
   preacher:'정찬균 목사',
   thesis:'하나님은 어둠이 걷힌 뒤에 오시지 않고, 어둠 한가운데로 가장 낮은 모습으로 오셔서 두려움보다 큰 기쁨이 되셨습니다.',
   points:Object.freeze([
    ['어둠 속으로 오신 빛','사 9:2','빛은 “흑암에 행하던 백성”에게 비쳤습니다. 성탄은 형편이 좋아진 사람들의 축제가 아니라, 그늘진 땅에 사는 사람들에게 먼저 찾아온 하나님의 방문입니다.'],
    ['두려움보다 큰 소식','눅 2:9–11','천사의 첫마디는 “무서워 말라”였습니다. 기쁨은 두려움이 없어진 상태가 아니라, 두려움보다 더 큰 소식 — “오늘 너희를 위하여 구주가 나셨다” — 을 듣는 것입니다.'],
    ['구유라는 표적','눅 2:12','하나님이 주신 표적은 궁전이 아니라 강보와 구유였습니다. 그분을 만나는 자리는 화려한 곳보다 낮은 곳, 소외된 곳, 우리 곁의 작은 자리입니다.'],
    ['평강의 왕, 땅의 평화','사 9:6 · 눅 2:14','평강의 왕이 오셔서 하늘의 영광이 땅의 평화로 내려왔습니다. 그 평화는 이제 사람과 사람 사이, 가정과 마을 안에서 이루어져야 할 몫입니다.']
   ]),
   insight:Object.freeze([
    '연결은 많은데 더 외로운 시대 — 첫 성탄의 소식은 화면이 아니라, 밤에 일하던 목자들에게 사람의 얼굴로 왔습니다.',
    '불안과 분열의 소식이 가득한 시대 — 천사는 편을 가르지 않고 “온 백성에게 미칠” 기쁨을 전했습니다.',
    '지역이 비어 가는 시대 — 베들레헴도 작은 고을이었습니다. 하나님은 변두리에서 일하시고, 청계의 작은 교회와 식탁도 그 자리입니다.'
   ]),
   meditation:Object.freeze([
    '지금 내 삶의 “그늘진 땅”은 어디입니까? 그곳에 빛이 비친다면 무엇이 달라질까요?',
    '내가 붙들고 있는 두려움은 무엇입니까? 오늘 “무서워 말라”는 말씀을 그 두려움 앞에 세워 봅시다.',
    '나는 하나님을 화려한 자리에서만 찾고 있지 않습니까? 내 곁의 “구유”는 어디입니까?'
   ]),
   practice:Object.freeze([
    '성탄 주간, 연락이 끊긴 한 사람에게 먼저 안부를 전합니다(전화·문자·방문).',
    '오후 성탄 식탁(오후 3시)에 혼자 성탄을 보낼 이웃 한 사람을 초대합니다.',
    '이번 주 매일 밤 5분, 누가복음 2:8–14를 소리 내어 읽고 그날의 두려움 하나를 “좋은 소식”으로 바꾸어 기도합니다.'
   ])
  })
 })
});
export function renderOrderWord(id){
 const w=ORDER_WORD[id];if(!w)return '';const m=w.message;
 const list=(cls,items)=>'<ul class="'+cls+'">'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
 return '<section class="christmas-order-word" aria-label="본문말씀 · 찬양 · 말씀 개요">'+
  '<h4>본문말씀 <small>('+esc(w.version)+')</small></h4>'+
  w.scripture.map(s=>'<div class="christmas-order-scripture"><p class="ref">'+esc(s.ref)+'</p><p>'+s.verses.map(([n,t])=>'<sup>'+esc(n)+'</sup>'+esc(t)).join(' ')+'</p></div>').join('')+
  '<h4>찬양</h4><ul class="christmas-order-hymns">'+w.hymns.map(([when,title,orig])=>'<li><b>'+esc(when)+'</b> '+esc(title)+'<small>'+esc(orig)+'</small></li>').join('')+'</ul>'+
  '<p class="christmas-order-hymn-note">가사는 찬송가와 예배 화면(PPT)으로 함께 부릅니다.</p>'+
  '<h4>말씀 「'+esc(m.title)+'」 <small>'+esc(m.text)+' · '+esc(m.preacher)+'</small></h4>'+
  '<p class="christmas-order-thesis">'+esc(m.thesis)+'</p>'+
  '<ol class="christmas-order-points">'+m.points.map(([h,ref,body])=>'<li><b>'+esc(h)+'</b> <small>'+esc(ref)+'</small><span>'+esc(body)+'</span></li>').join('')+'</ol>'+
  '<h5>오늘의 시대 앞에서</h5>'+list('christmas-order-insight',m.insight)+
  '<div class="christmas-order-apply"><div><h5>묵상 질문</h5>'+list('christmas-order-meditation',m.meditation)+'</div>'+
  '<div><h5>이번 주 실천</h5>'+list('christmas-order-practice',m.practice)+'</div></div>'+
  '</section>';
}
