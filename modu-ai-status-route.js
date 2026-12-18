// EKODI-SOVEREIGN-AI-001 (2026-12-04): public status page ekodi.kr/modu-ai
// "EKODI 모두의 AI 대응 진행현황 및 지역교육 기획안" — the owner-approved response to the national
// 모두의 AI service (launch 2026-12-15). Read-only, no login, no secrets, no external calls.
// Facts come from public reporting of the 2026-12-01 국무회의; anything unconfirmed is shown as 확인필요.
import { MODU_AI_PUBLIC_SERVICES, MODU_AI_PUBLIC_SERVICE_POLICY } from './modu-ai-public-services.js';
import { DATA_CONTRIBUTION_POLICY } from './data-contribution-consent.js';

export const MODU_AI_ROUTE='modu-ai-status';
const PREFIX='/modu-ai';
export const MODU_AI_STATUS_AS_OF='2026-12-18';
const CSP="default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";

export function isModuAiStatusPath(pathname=''){return pathname===PREFIX||pathname.startsWith(PREFIX+'/')}
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function headers(type,extra={}){return{'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':MODU_AI_ROUTE,'cache-control':'public, max-age=300',...extra}}

export const MODU_AI_PROGRESS=Object.freeze([
  Object.freeze({key:'1',title:'국산 AI 연결 통로',detail:'Upstage Solar 연결 통로(비활성) + 모두의 AI 자리(공식 API 공개 전 잠금)',state:'done',stateLabel:'운영 배포 완료',next:'Upstage 무료 크레딧 키 발급 시 실제 연결'}),
  Object.freeze({key:'2',title:'AI가 읽는 지역 서비스',detail:'매장·주문·메뉴 구조화 데이터와 /llms.txt 제공',state:'done',stateLabel:'운영 중 확인',next:'BBQ QR 주문은 결제 개통 후 노출'}),
  Object.freeze({key:'3',title:'지역 디지털 포용 교육',detail:"청계면 상인·어르신 '모두의 AI 함께 써보기' 90분 과정, 교재 준비 완료",state:'ready',stateLabel:'교재 준비 완료',next:'청계면상인회와 일정·장소 협의'}),
  Object.freeze({key:'4',title:'데이터 배당 대비',detail:'선택 참여 동의 기록(기본 미동의·언제든 철회), 기도·상담·결제·개인정보 영구 제외',state:'ready',stateLabel:'운영 배포 · 스위치 꺼짐',next:'정부 기준 발표 후 사용 여부 결정'}),
  Object.freeze({key:'5',title:'공공서비스 바로가기',detail:'사이트별 바로가기 — 공식 주소 확인 전에는 링크 없이 준비 중 표시',state:'ready',stateLabel:'운영 배포 · 공식 목록 대기',next:'12/15 이후 31개 공공서비스 목록 연결'}),
  Object.freeze({key:'6',title:'독립 성능 검증',detail:"'해외 유료 AI의 90%' 같은 주장을 실제 업무 사례로 판정하는 검증기",state:'done',stateLabel:'배포 완료',next:'실업무 사례 50건 × 3회 확보'}),
]);

const PROGRAM=Object.freeze([
  ['0~15분','여는 이야기 — 나라에서 무료로 내놓은 AI 비서 소개'],
  ['15~35분','함께 설치·가입 (도우미 1명이 3분씩)'],
  ['35~60분','장사에 써보기 — 가게 소개·메뉴 설명·손님 문자'],
  ['60~80분','생활에 써보기 — 건강·행정 질문 (출시 후 실제 되는 기능만)'],
  ['80~90분','안전 수칙 5가지와 질문'],
]);
const SAFETY=Object.freeze(['주민등록번호·통장·카드 번호·비밀번호는 절대 입력하지 않기','다른 사람의 개인정보도 입력하지 않기','돈·건강·법에 관한 답은 꼭 사람(기관)에게 한 번 더 확인','"돈을 보내라", "링크를 눌러라"는 사기일 수 있어요','모르면 언제든 상인회나 에코디에 물어보기']);

export function moduAiStatusHtml(now=Date.now()){
  const ended=now>=Date.parse('2026-12-31T00:00:00+09:00');
  const practice=[
    ['상인','오늘 준비한 수량이 모두 팔렸어요. 단골에게 감사 인사를 담아 60자 이내로 써 줘.','비 오는 날 포장 주문을 안내하는 문구를 과장 없이 두 가지 써 줘.'],
    ['어르신','스마트폰 글씨를 크게 바꾸는 방법을 한 단계씩 알려 줘.','문자로 온 수상한 링크를 누르기 전에 무엇을 확인해야 할까?'],
    ['외국인 주민','버스가 어디서 출발하는지 묻는 말을 쉬운 한국어와 영어로 써 줘.','병원에서 통역을 요청할 때 쓰는 한국어 문장과 영어 뜻을 알려 줘.'],
    ['교육·행정','공개 입찰 공고에서 참가 자격과 제출 기한을 확인할 체크리스트를 만들어 줘.','초보 주민 대상 30분 스마트폰 교육을 세 단계로 나눠 줘.']
  ].map(([group,...examples])=>`<details><summary>${group}</summary>${examples.map((v,i)=>`<p><label>실습 ${i+1}<textarea rows="3" readonly>${esc(v)}</textarea></label></p>`).join('')}</details>`).join('');
  const quiz=['비밀번호를 입력해도 될까요?','답변에 나온 날짜를 그대로 믿어도 될까요?','손님 전화번호를 붙여 넣어도 될까요?','제안서 초안을 검토 없이 제출해도 될까요?','문자로 받은 링크에서 바로 결제해도 될까요?'].map((q,i)=>`<details><summary>${q}</summary><p>아니요. ${['인증 정보는 입력하지 마세요.','기관의 원문을 확인하세요.','가상 정보로 연습하세요.','사람이 검토하고 승인하세요.','공식 앱에서 거래 내용을 확인하세요.'][i]}</p></details>`).join('');
  const rows=MODU_AI_PROGRESS.map(item=>`<tr><th scope="row"><span class="ma-num">${esc(item.key)}</span>${esc(item.title)}</th><td>${esc(item.detail)}</td><td><span class="ma-state ma-${esc(item.state)}">${esc(item.stateLabel)}</span></td><td>${esc(item.next)}</td></tr>`).join('');
  const services=MODU_AI_PUBLIC_SERVICES.filter(entry=>entry.status!=='withdrawn').map(entry=>`<li><strong>${esc(entry.title)}</strong> <span class="ma-tag">${esc(entry.category)}</span> <span class="ma-muted">${entry.status==='confirmed'?'연결됨':'준비 중 · 확인필요'}</span></li>`).join('');
  const program=PROGRAM.map(([time,text])=>`<tr><th scope="row">${esc(time)}</th><td>${esc(text)}</td></tr>`).join('');
  const safety=SAFETY.map(text=>`<li>${esc(text)}</li>`).join('');
  const excluded='기도·상담·결제·개인정보·건강·미성년·비공개 메시지';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>모두의 AI 이용 안내 · 에코디</title>
<meta name="description" content="모두의 AI 전화와 웹 이용 방법, 청계면 주민 실습과 지역교육 안내">
<link rel="canonical" href="https://ekodi.kr/modu-ai"><link rel="stylesheet" href="${PREFIX}/app.css">
</head><body>
<main class="ma-wrap" id="moduAiStatus" data-modu-ai-status>
<header class="ma-head">
<p class="ma-kicker">에코디 이용 안내 · 정부 공식 사이트는 아닙니다</p>
<h1>모두의 AI <span>함께 써보기</span></h1>
<p class="ma-asof">출시 ${esc(MODU_AI_PUBLIC_SERVICE_POLICY.launchDate)} · 확인 ${esc(MODU_AI_STATUS_AS_OF)} · <a href="https://ai4all.go.kr/page/service">정부 서비스 안내</a></p>
</header>
<nav class="ma-links" aria-label="바로가기"><a href="#use">이용하기</a><a href="#practice">업무별 실습</a><a href="#maEdu">지역교육</a><a href="#quiz">안전 퀴즈</a><a href="#event">국민체험단</a><a href="#maProgress">연계현황</a></nav>
<section class="ma-card" id="use"><h2>무엇을 하고 싶으세요?</h2>
<div class="ma-links"><a href="tel:15321000">전화 1532-1000</a><a href="sms:15321000">문자 보내기</a></div>
<p><a href="https://all.adot.ai/">SKT A.ll</a> · 전화로 묻거나 전화 대행 알아보기</p>
<p><a href="https://ai4all.kakao.com/">카카오 톡톡박사</a> · 카카오톡으로 생활정보 찾기</p>
<p><a href="https://eeumcube.daum.net/">KT 이음큐브</a> · 검색, 입찰 공고와 교육자료 조사</p>
<p>각 서비스에서 본인인증과 요금 조건을 확인하세요. 신청·예약·결제는 본인이 내용을 확인하고 승인하세요.</p>
<p lang="en">Choose a service above. Never share passwords or private details.</p></section>
<section class="ma-card" id="practice"><h2>업무별 실습</h2><p>문장을 길게 눌러 복사하고 원하는 서비스를 직접 여세요. 답변은 초안입니다.</p>${practice}</section>
<section class="ma-card" id="quiz"><h2>안전 퀴즈</h2>${quiz}</section>
<section class="ma-card" id="event"><h2>국민체험단 · ${ended?'접수 종료':'12월 15~30일'}</h2><p>2026년 칭찬왕은 누구나, 감정사는 사전 등록자만 참여하는 행사입니다.</p><a href="https://ai4all.go.kr/page/press/experience">공식 안내 확인</a></section>

<section class="ma-card" aria-labelledby="maProgress"><h2 id="maProgress">진행현황</h2>
<div class="ma-table"><table><thead><tr><th scope="col">구분</th><th scope="col">주요내용</th><th scope="col">상태</th><th scope="col">다음 단계</th></tr></thead><tbody>${rows}</tbody></table></div>
</section>

<section class="ma-card" aria-labelledby="maEdu"><h2 id="maEdu">청계면 '모두의 AI' 함께 써보기</h2>
<p>청계면상인회와 에코디가 상인·어르신·주민과 함께 무료 국가 AI를 장사와 생활에 바로 써 보는 90분 모임입니다. 회차당 10~15명, 참가비는 없습니다. <strong>일정과 장소는 협의 중이며 확정되면 이곳에 알립니다.</strong></p>
<div class="ma-table"><table><thead><tr><th scope="col">시간</th><th scope="col">내용</th></tr></thead><tbody>${program}</tbody></table></div>
<p><a href="/edu/">에코디교육</a> · <a href="/learn/">에코디학습</a> · <a href="/community/villages">마을공동체</a></p><h3>꼭 지켜 주세요</h3><ol class="ma-list">${safety}</ol>
</section>

<section class="ma-card" aria-labelledby="maPublic"><h2 id="maPublic">공공서비스 바로가기 (준비 중)</h2>
<p>정부는 2026년 ${esc(MODU_AI_PUBLIC_SERVICE_POLICY.announcedCount2026)}개, 2027년 ${esc(MODU_AI_PUBLIC_SERVICE_POLICY.announcedCount2027)}개의 공공서비스를 모두의 AI에 연결한다고 밝혔습니다. 공식 목록과 주소가 확인되기 전에는 링크를 걸지 않습니다.</p>
<ul class="ma-list">${services}</ul>
</section>

<section class="ma-card" aria-labelledby="maData"><h2 id="maData">데이터 배당에 대한 에코디의 원칙</h2>
<ul class="ma-list"><li>참여는 본인이 고를 때만 — 기본값은 '동의 안 함'</li><li>동의와 철회는 언제든, 모든 이력을 기록</li><li>${esc(excluded)}은(는) 영구 제외</li><li>정부 기준이 확정되기 전에는 어떤 데이터도 외부로 보내지 않음 (현재 ${DATA_CONTRIBUTION_POLICY.externalTransfer?'외부 전송 있음':'외부 전송 없음'})</li></ul>
</section>

<p class="ma-foot">확인되지 않은 사항은 '확인필요'로 표시합니다. 서비스별 제공 내용은 공식 안내를 확인하세요.</p>
</main></body></html>`;
}

export const MODU_AI_CSS=`.ma-wrap{max-width:1080px;margin:0 auto;padding:18px 16px 48px;color:#1f2937;font-family:system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;line-height:1.65;text-align:left}
.ma-head{padding:8px 0 12px}.ma-kicker{margin:0;color:#2563eb;font-weight:700;font-size:.9rem}
.ma-head h1{margin:.2em 0;font-size:1.7rem;line-height:1.3}.ma-head h1 span{display:block;font-size:1.05rem;color:#4b5563;font-weight:600}
.ma-lead{margin:.4em 0;font-size:1rem}.ma-asof{margin:.2em 0;color:#6b7280;font-size:.85rem}
.ma-card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin:14px 0}
.ma-card h2{margin:0 0 .6em;font-size:1.2rem}.ma-card h3{margin:1em 0 .4em;font-size:1rem}
.ma-table{overflow-x:auto;-webkit-overflow-scrolling:touch}
.ma-table table{width:100%;border-collapse:collapse;font-size:.92rem;min-width:560px}
.ma-table th,.ma-table td{border-top:1px solid #e5e7eb;padding:8px 6px;vertical-align:top;text-align:left}
.ma-table thead th{background:#f3f6fb;border-top:0;font-weight:700}
.ma-num{display:inline-block;min-width:1.5em;height:1.5em;margin-right:6px;border-radius:50%;background:#1d4ed8;color:#fff;text-align:center;font-size:.8rem;line-height:1.5em}
.ma-state{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.8rem;font-weight:700;white-space:nowrap}
.ma-done{background:#dcfce7;color:#166534}.ma-ready{background:#e0e7ff;color:#3730a3}
.ma-list{margin:.4em 0;padding-left:1.3em}.ma-list li{margin:.25em 0}
.ma-tag{display:inline-block;padding:0 6px;border-radius:6px;background:#f3f4f6;font-size:.8rem}.ma-muted{color:#6b7280;font-size:.85rem}
.ma-foot{color:#6b7280;font-size:.85rem}
.ma-links{display:flex;flex-wrap:wrap;gap:6px}.ma-links a, .ma-card summary{cursor:pointer;padding:12px;background:#eaf2ff;color:#143a72;border-radius:10px;font-weight:700}.ma-card details{margin:6px 0}.ma-card textarea{display:block;width:100%;box-sizing:border-box;font:inherit;padding:8px}.ma-card:target{outline:2px solid #2563eb}.ma-card,.ma-card h2{scroll-margin-top:6rem}
@media (max-width:640px){.ma-head h1{font-size:1.4rem}.ma-table table{min-width:0}.ma-table thead{display:none}.ma-table tr{display:block;border-top:1px solid #e5e7eb;padding:6px 0}.ma-table th,.ma-table td{display:block;border:0;padding:3px 0}}`;

export async function routeModuAiStatus(request){
  const url=new URL(request.url);
  if(!isModuAiStatusPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
  const head=request.method==='HEAD';
  const path=url.pathname.replace(/\/+$/,'')||PREFIX;
  if(path===PREFIX+'/app.css')return new Response(head?null:MODU_AI_CSS,{headers:headers('text/css; charset=utf-8')});
  if(path!==PREFIX)return Response.redirect(new URL(PREFIX,url).toString(),302);
  return new Response(head?null:moduAiStatusHtml(),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP,'cache-control':'no-cache'})});
}
