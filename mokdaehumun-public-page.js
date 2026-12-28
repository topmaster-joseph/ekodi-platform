// Public, read-only cooperative homepage for 청계목대후문자율상권조합.
// Sources: notice dated 2026-11-23; 주민커뮤니티지원 기본계획(청목자26-005호, 2026-11-01);
// 의안 제2026-2호 「2차년도 세부시행계획(안) 심의·의결」(2026-12-04, 제1회).
// Events and budgets are data-driven: add a row to MOKDAEHUMUN_EVENTS / MOKDAEHUMUN_BUDGETS to register more.
// Per-person salary calculations from the source are intentionally not published (only category totals).
export const MOKDAEHUMUN_MEETING=Object.freeze({
  id:'mokdaehumun-assembly-20261204',
  title:'청계목대후문자율상권활성화협의회 총회',
  publishedOn:'2026-11-23',
  startsAt:'2026-12-04T15:00:00+09:00',
  endsAt:null,
  venue:'청계목대후문자율상권관리위원회 사무소',
  address:'전남광주통합특별시 무안군 청계면 승달산길 17-4',
  audience:'상권관리 협의회의원',
  agenda:Object.freeze(['상권활성화사업 1차년도 사업의 사업 기간 연장(안) 결의의 건','상권활성화사업 2차년도 사업계획(안) 결의의 건']),
  issuer:'청계목대후문자율상권조합 이사장 양경근'
});

const NEEDS='확인필요';
export const MOKDAEHUMUN_EVENTS=Object.freeze([
  Object.freeze({id:'mokdaehumun-assembly-20261204',date:'2026-12-04',when:'2026년 12월 4일(금) 오후 3시',title:'상권활성화협의회 총회 · 2차년도 세부시행계획(안) 심의·의결',status:'개최',place:'청계목대후문자율상권관리위원회 사무소',detail:'의안 제2026-2호(제안: 청계목대후문자율상권협동조합). 의결 결과는 회의록 확인 후 게시합니다.',budgetRef:'year2'}),
  Object.freeze({id:'mokdaehumun-residents-briefing-20261223',date:'2026-12-23',when:'2026년 12월 23일(수) · 시간 '+NEEDS,title:'주민 전체 설명회',status:'예정',place:'장소 '+NEEDS,detail:'목대후문 상권 활성화 비전 공유와 향후 계획(토요야시장·특화상품 등) 소개. 예산 1,120,000원.',budgetRef:'community'}),
  Object.freeze({id:'mokdaehumun-merchant-survey-2026',date:'2026-12-24',when:'2026년 12월 이후',title:'상인 설문조사',status:'예정',place:'자율상권 지역 내 상인 60명',detail:'주민커뮤니티 사업과 상권 활성화에 대한 의견 청취. 답례품 960,000원.',budgetRef:'community'}),
  Object.freeze({id:'mokdaehumun-resident-survey-2026',date:'2026-12-24',when:'2026년 12월 이후',title:'주민 설문조사',status:'예정',place:'지역민 120명',detail:'상권 활성화에 대한 의견 청취. 답례품 1,920,000원.',budgetRef:'community'}),
  Object.freeze({id:'mokdaehumun-year2-2027',date:'2027-01-01',when:'2027년 1월 1일 ~ 12월 31일',title:'상권활성화사업 2차년도 시행',status:'무안군 승인 요청 예정',place:'무안군 청계면 승달산길 일대',detail:'협의회 의결 후 무안군 승인 요청. 설문조사 자료를 기초로 사업계획을 편성·운영합니다.',budgetRef:'year2'})
]);

// Amounts in 원 unless noted. Ratios are recomputed from the amounts.
export const MOKDAEHUMUN_BUDGETS=Object.freeze({
  community:Object.freeze({title:'주민커뮤니티지원 기본계획',source:'청목자26-005호 · 기안 2026년 11월 1일',total:4000000,lines:Object.freeze([
    ['주민 전체 설명회',1120000,'현수막 100,000 · 식대 900,000(45명×2만원) · 출판인쇄 120,000'],
    ['상인 설문조사',960000,'답례품 60명×1.6만원'],
    ['주민 설문조사',1920000,'답례품 120명×1.6만원']
  ])}),
  fiveYear:Object.freeze({title:'5개년 사업예산(국비·지방비 각 50%)',unit:'천원',rows:Object.freeze([['1년차',450000],['2년차',750000],['3년차',600000],['4년차',600000],['5년차',600000]]),total:3000000}),
  year2:Object.freeze({title:'2차년도(2027) 사업예산',unit:'천원',total:750000,period:'2027년 1월 1일 ~ 12월 31일',groups:Object.freeze([
    ['상생기반 조성',Object.freeze([['점포 아트테리어 지원',162000,'점포 내·외부 노후환경 개선']])],
    ['상권 매력도 증진',Object.freeze([['지역커뮤니티 운영',30000,'풀뿌리 지역민 소통으로 상인역량 강화'],['조합특화상품 개발',20000,'지역전통주 복원 및 개발']])],
    ['상권 지속가능성 향상',Object.freeze([['창업인큐베이팅 지원',10000,'1대1 매칭 일일 창업체험'],['다변화업종 전환창업 지원',250000,'상권 앵커업소(볼링장 등) 유치'],['야시장 운영',50000,'승달산 등반체험·지역전통주와 함께하는 토요야시장 기반조성'],['로컬페스타 운영',60000,'토요야시장 연계'],['체험체류형 아이디어 개발',30000,'토요야시장 연계']])],
    ['거버넌스 구축',Object.freeze([['상권관리기구 운영(간접사업비)',138000,'상권관리자 채용 및 사업관리 · 인건비 98,179 / 운영비 등 39,821']])]
  ])})
});

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const won=n=>Number(n).toLocaleString('ko-KR');
const DIRECT_TOTAL=612000;

function eventRows(){
  return MOKDAEHUMUN_EVENTS.map(e=>`<article id="event-${esc(e.id)}"><div><small>${esc(e.status)}</small><time datetime="${esc(e.date)}">${esc(e.when)}</time><strong>${esc(e.title)}</strong><p>${esc(e.place)}<br>${esc(e.detail)}</p><a href="#budget-${esc(e.budgetRef)}">관련 예산 보기</a></div></article>`).join('');
}
function budgetCards(){
  const b=MOKDAEHUMUN_BUDGETS;
  const community=`<article id="budget-community"><small>${esc(b.community.source)}</small><h3>${esc(b.community.title)} · ${won(b.community.total)}원</h3><dl>${b.community.lines.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${won(v)}원</dd></div>`).join('')}<div><dt>합계</dt><dd>${won(b.community.total)}원</dd></div></dl><p>${b.community.lines.map(([k,,n])=>esc(k)+': '+esc(n)).join('<br>')}</p></article>`;
  const five=`<article id="budget-five-year"><small>단위 ${esc(b.fiveYear.unit)}</small><h3>${esc(b.fiveYear.title)}</h3><dl>${b.fiveYear.rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${won(v)}</dd></div>`).join('')}<div><dt>5년 합계</dt><dd>${won(b.fiveYear.total)}</dd></div></dl></article>`;
  const year2=`<article id="budget-year2"><small>단위 ${esc(b.year2.unit)} · ${esc(b.year2.period)}</small><h3>${esc(b.year2.title)} · ${won(b.year2.total)}천원</h3><p>직접사업비 ${won(DIRECT_TOTAL)} · 간접사업비 138,000 (비율은 직접사업비 대비, 금액 기준 재계산)</p>${b.year2.groups.map(([g,items])=>`<h4>${esc(g)}</h4><dl>${items.map(([k,v,n])=>`<div><dt>${esc(k)}</dt><dd>${won(v)}${k.includes('간접')?'':' · '+(v/DIRECT_TOTAL*100).toFixed(1)+'%'}</dd></div>`).join('')}</dl><p>${items.map(([k,,n])=>esc(k)+': '+esc(n)).join('<br>')}</p>`).join('')}</article>`;
  return community+five+year2;
}

function cooperativeOverview(){
  const projects=MOKDAEHUMUN_BUDGETS.year2.groups.map(([name,items])=>{
    const total=items.reduce((sum,[,value])=>sum+value,0);
    return `<details><summary>${esc(name)} · ${won(total*1000)}원</summary><dl>${items.map(([key,value,note])=>`<div><dt>${esc(key)}</dt><dd>${won(value*1000)}원</dd></div><div><dt>${esc(note)}</dt></div>`).join('')}</dl></details>`;
  }).join('');
  return `<section class="tab-panel" id="projects" hidden><div class="org-wrap">
    <h2 class="sr-only">사업현황</h2><div class="org-head"><p>사업을 선택하면 세부 내역이 열립니다.</p></div>
    <div class="org-finance">
      <article><small>상권활성화 · 2027년 계획안</small><h3>2차년도 사업 9건 · 7억 5천만원</h3>
      <p>의결 결과와 군 승인 여부 확인 전입니다. 아래 금액은 계획액입니다.</p>${projects}<p><a href="#budget-year2">전체 예산 보기</a></p></article>
      <article><small>도시재생 · 주민제안사업</small><h3>청계막걸리 되살림 프로젝트</h3>
      <p>2026년 12월 8일 교부 결정 · 총 550만원</p>
      <details><summary>교육·실습 계획과 재원</summary><p>현장교육 5회 · 체험 2회 · 자체 실습 10회</p><p>지원금 500만원 · 자부담 50만원<br>실제 집행액과 잔액은 확인 전입니다.</p>
      <p>공문상 종료월은 2027년 3월, 실행계획상 종료월은 1월입니다. 집행 및 정산 기한은 별도 확인이 필요합니다.</p></details></article>
    </div></div></section>
    <section class="tab-panel" id="minutes" hidden><div class="org-wrap"><h2 class="sr-only">회의록</h2><div class="org-head"><p>회의록 전문은 조합원 로그인 후 볼 수 있습니다.</p></div>
    <div class="org-finance" id="minutes-list" aria-live="polite"></div><div class="org-finance"><article><small>2026년 12월 4일 · 의결 결과 미확인</small><h3>상권활성화협의회 총회</h3>
    ${MOKDAEHUMUN_MEETING.agenda.map((item,i)=>`<details><summary>${i+1}. ${esc(item)}</summary><p>회의록 확인 대기 · <a href="${i===0?'#notice':'#budget-year2'}">${i===0?'총회 공고':'관련 예산안'} 보기</a></p></details>`).join('')}
    </article></div></div></section>`;
}

// MOKDAEHUMUN-TABS-001 (2026-12-23 회장 지시): 탭을 누르면 그 내용만 바로 아래에 열리고, 탭 줄은 위에 고정된다.
// 한 번에 한 화면만 보이므로 공통 「더보기」 접기는 쓰지 않는다(data-ekodi-progressive-home="off").
// 머리글에는 로그인 자리(data-ekodi-header-actions)만 둔다. 공통 로그인 표시가 그 안에 들어간다.
// 순서(2026-12-23 회장 요청): 자주 보는 소식·일정·회의록 → 사업과 예산 → 방송·소개 → 로그인이 필요한 조합원 공간. '/'로 시작하면 다른 화면이다.
export const MOKDAEHUMUN_TABS=Object.freeze([['news','새 소식'],['schedule','행사 일정'],['minutes','회의록'],['projects','사업현황'],['budget','사업예산'],['/mokdaehumun/live/','라이브 방송'],['about','조합 소개'],['/mokdaehumun/my','조합원 공간']]);
const siteHeader=()=>'<header><div class="org-wrap org-top"><a class="org-brand" href="/mokdaehumun">청계목대후문자율상권조합</a><div class="mk-actions" data-ekodi-header-actions></div></div></header>';
const tabBar=()=>`<nav class="mk-tabs" id="mk-tabs" aria-label="조합 메뉴">${MOKDAEHUMUN_TABS.map(([id,label],i)=>`<a href="${id[0]==='/'?id:'#'+id}"${i?'':' aria-current="page"'}>${label}</a>`).join('')}</nav>`;
const noticeCard=m=>`<article id="${m.id}"><small>공지 · 공고일 <time datetime="${m.publishedOn}">2026년 11월 23일</time></small><h3>${m.title}</h3><p>아래와 같은 사항으로 총회를 개최하오니 상권활성화협의회원 여러분의 많은 참여 바랍니다.</p><h4>주요 안건</h4><ol>${m.agenda.map(a=>'<li>'+a+'</li>').join('')}</ol><p>참석 대상: ${m.audience}</p><p>${m.issuer}</p><p>${m.venue}<br>${m.address} · <time datetime="${m.startsAt}">2026년 12월 4일(금) 오후 3시</time></p></article>`;

export function renderMokdaeHumunPublicPage(request){
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  const m=MOKDAEHUMUN_MEETING;
  const html=`<!doctype html><html lang="ko" data-ekodi-ui-surface="user-public" data-ekodi-organization="mokdaehumun" data-ekodi-progressive-home="off"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>청계목대후문자율상권조합</title><meta name="description" content="청계목대후문자율상권조합 기본정보, 총회 공지, 행사 일정과 사업예산"><meta name="robots" content="noindex,nofollow,noarchive"><link rel="canonical" href="https://ekodi.kr/mokdaehumun"><link rel="stylesheet" href="/_ekodi/space/organization.css"><link rel="stylesheet" href="/mokdaehumun/assets/my.css?v=20261223d"></head><body>${siteHeader()}<main class="mk"><h1 class="sr-only">청계목대후문자율상권조합</h1>${tabBar()}<section class="tab-panel" id="news"><div class="org-wrap"><h2 class="sr-only">새 소식</h2><div class="org-finance" id="news-list" aria-live="polite"></div><div class="org-finance" id="notice">${noticeCard(m)}</div></div></section>${cooperativeOverview()}<section class="tab-panel" id="schedule" hidden><div class="org-wrap"><h2 class="sr-only">행사 일정</h2><div class="org-finance" id="event-list" aria-live="polite"></div><div class="org-attendance">${eventRows()}</div></div></section><section class="tab-panel" id="budget" hidden><div class="org-wrap"><h2 class="sr-only">사업예산</h2><div class="org-head"><p>기본계획·세부시행계획(안) 기준 요약입니다. 개인별 보수 산출내역은 공개하지 않습니다.</p></div><div class="org-finance">${budgetCards()}</div></div></section><section class="tab-panel" id="about" hidden><div class="org-wrap"><h2 class="sr-only">조합 소개</h2><div class="org-officers"><article><small>명칭</small><strong>청계목대후문자율상권조합</strong></article><article><small>공고문상 이사장</small><strong>양경근</strong></article><article><small>상권 위치·면적</small><strong>무안군 청계면 승달산길 일대</strong><span>65,700㎡ · 사업체 103개(빈 점포 24개) · 상점가 1개</span></article><article><small>총회 개최 장소</small><strong>${m.venue}</strong><span>${m.address}</span></article></div><p class="org-empty">기본정보는 2026년 11월 23일 공고문과 2026년 12월 4일 의안 기준입니다. 추가 조직정보는 확인 후 안내합니다.</p></div></section></main><footer class="org-foot"><div class="org-wrap"><span>청계목대후문자율상권조합</span></div></footer><script type="module" src="/mokdaehumun/assets/news.js?v=20261223d"></script></body></html>`;
  return new Response(request.method==='HEAD'?null:html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive','x-content-type-options':'nosniff'}});
}

// MOKDAEHUMUN-CHANNEL-001: 조합원 마이페이지 틀. 내용은 로그인한 브라우저가 /api/mokdaehumun/channel 에서 받는다(이 HTML 에는 개인정보가 없다).
export const isMokdaehumunMyPath=path=>path==='/mokdaehumun/my'||path==='/mokdaehumun/my/';
const CHANNEL_ASSETS=Object.freeze({'/mokdaehumun/assets/my.js':'/mokdaehumun/my.js','/mokdaehumun/assets/news.js':'/mokdaehumun/news.js','/mokdaehumun/assets/my.css':'/mokdaehumun/my.css'});
export const mokdaehumunAssetPath=path=>Object.hasOwn(CHANNEL_ASSETS,path)?CHANNEL_ASSETS[path]:'';
export function renderMokdaehumunMyPage(){
  const html=`<!doctype html><html lang="ko" data-ekodi-ui-surface="user-public" data-ekodi-organization="mokdaehumun" data-ekodi-progressive-home="off"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>마이페이지 · 청계목대후문자율상권조합</title><meta name="robots" content="noindex,nofollow,noarchive"><link rel="canonical" href="https://ekodi.kr/mokdaehumun/my"><link rel="stylesheet" href="/_ekodi/space/organization.css"><link rel="stylesheet" href="/mokdaehumun/assets/my.css?v=20261223d"></head><body>${siteHeader()}<main class="mk ch" id="main" data-ekodi-site-mypage-native="mokdaehumun"><h1 class="sr-only">조합원 마이페이지</h1><nav class="mk-tabs" id="ch-tabs" aria-label="마이페이지 메뉴" hidden></nav><p class="ch-say" id="ch-say" role="status" aria-live="polite"></p><div id="ch-view"><p class="muted">로그인 상태를 확인하고 있습니다.</p></div></main><footer class="org-foot"><div class="org-wrap"><span>청계목대후문자율상권조합</span><a href="/mokdaehumun">조합 첫 화면</a></div></footer><script type="module" src="/mokdaehumun/assets/my.js?v=20261226a"></script></body></html>`;
  return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive','x-content-type-options':'nosniff'}});
}
