// Initial public, read-only cooperative homepage. Source: supplied notice dated 2026-11-23.
export const MOKDAEHUMUN_MEETING=Object.freeze({
  id:'mokdaehumun-assembly-20261204',
  title:'청계목대후문자율상권활성화협의회 총회',
  publishedOn:'2026-11-23',
  startsAt:'2026-12-04T15:00:00+09:00',
  endsAt:null,
  venue:'청계목대후문자율상권관리위원회 사무소',
  address:'전남 무안군 청계면 승달산길 17-4',
  audience:'상권관리 협의회의원',
  agenda:Object.freeze(['상권활성화사업 1차년도 사업의 사업 기간 연장(안) 결의의 건','상권활성화사업 2차년도 사업계획(안) 결의의 건']),
  issuer:'청계목대후문자율상권조합 이사장 양경근'
});
export function renderMokdaeHumunPublicPage(request){
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  const m=MOKDAEHUMUN_MEETING;
  const html=`<!doctype html><html lang="ko" data-ekodi-ui-surface="user-public" data-ekodi-organization="mokdaehumun"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>청계목대후문자율상권조합</title><meta name="description" content="청계목대후문자율상권조합 기본정보, 총회 공지 및 일정"><meta name="robots" content="noindex,nofollow,noarchive"><link rel="canonical" href="https://ekodi.kr/mokdaehumun"><link rel="stylesheet" href="/_ekodi/space/organization.css"></head><body><header><div class="org-wrap org-top"><a class="org-brand" href="/mokdaehumun">목대후문자율상권조합</a><a href="/auth/?site=space&amp;return_to=https%3A%2F%2Fekodi.kr%2Fmokdaehumun">로그인</a></div></header><main><section class="org-hero"><div class="org-wrap"><div class="org-kicker">CHEONGGYE · MOKPO NATIONAL UNIVERSITY BACK GATE</div><h1>청계목대후문<br>자율상권조합</h1><p class="org-lead">조합의 기본정보와 공지, 주요 일정을 확인하는 공간입니다.</p><nav class="org-quick" aria-label="조합 메뉴"><a href="#notice">공지사항</a><a href="#schedule">일정</a><a href="#about">조합 소개</a><a href="/mokdaehumun/live/">라이브 방송</a></nav></div></section><section class="org-section" id="notice"><div class="org-wrap"><div class="org-head"><h2>공지사항</h2><p>공고일 <time datetime="${m.publishedOn}">2026년 11월 23일</time></p></div><article class="org-finance"><article id="${m.id}"><h3>${m.title}</h3><p>아래와 같은 사항으로 총회를 개최하오니 상권활성화협의회원 여러분의 많은 참여 바랍니다.</p><h4>주요 안건</h4><ol>${m.agenda.map(a=>'<li>'+a+'</li>').join('')}</ol><p>참석 대상: ${m.audience}</p><p>${m.issuer}</p><a href="#schedule">일시 및 장소 확인</a></article></article></div></section><section class="org-section" id="schedule"><div class="org-wrap"><div class="org-head"><h2>주요 일정</h2></div><div class="org-attendance"><article><div><time datetime="${m.startsAt}">2026년 12월 4일(금) 오후 3시</time><strong>${m.title}</strong><p>${m.venue}<br>${m.address}</p><a href="#${m.id}">총회 공고 보기</a></div></article></div></div></section><section class="org-section" id="about"><div class="org-wrap"><div class="org-head"><h2>조합 기본정보</h2></div><div class="org-officers"><article><small>명칭</small><strong>청계목대후문자율상권조합</strong></article><article><small>공고문상 이사장</small><strong>양경근</strong></article><article><small>총회 개최 장소</small><strong>${m.venue}</strong><span>${m.address}</span></article></div><p class="org-empty">기본정보는 2026년 11월 23일 공고문 기준입니다. 추가 조직정보는 확인 후 안내합니다.</p></div></section></main><footer class="org-foot"><div class="org-wrap"><span>청계목대후문자율상권조합 · EKODI</span><a href="/mokdaehumun">홈으로</a></div></footer></body></html>`;
  return new Response(request.method==='HEAD'?null:html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive','x-content-type-options':'nosniff'}});
}
