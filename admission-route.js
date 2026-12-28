// 에코디입시(EKODI ADMISSION) — ekodi.kr/admission/ (2026-12-28 소유자 지시: 별도 구축, 목포대부터, 무료 길잡이).
// 공개·읽기 전용. 로그인·서버 저장·외부 호출이 없고, 「내 전형 찾기」 답은 브라우저 밖으로 나가지 않는다.
import { ADMISSION_CHECKED, MOKPO_2027 as U, matchTracks, scheduleState } from './admission-catalog.js';
export const ADMISSION_ROUTE='ekodi-admission';
const PREFIX='/admission';
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
export function isAdmissionPath(p=''){return p===PREFIX||p.startsWith(PREFIX+'/')}
const headers=(type,extra={})=>({'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':ADMISSION_ROUTE,'cache-control':'public, max-age=300',...extra});
export async function routeAdmission(request){
  const url=new URL(request.url),head=request.method==='HEAD';
  if(!isAdmissionPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD','cache-control':'no-store'})});
  const send=(body,type,extra)=>new Response(head?null:body,{headers:headers(type+'; charset=utf-8',extra)});
  if(url.pathname===PREFIX+'/app.css')return send(ADMISSION_CSS,'text/css');
  if(url.pathname===PREFIX+'/app.js')return send(ADMISSION_JS,'text/javascript');
  if(url.pathname===PREFIX+'/health')return send(JSON.stringify({ok:true,service:ADMISSION_ROUTE,checked:ADMISSION_CHECKED,universities:[U.id],personalDataStored:false}),'application/json',{'cache-control':'no-store'});
  if(url.pathname!==PREFIX&&url.pathname!==PREFIX+'/')return new Response(head?null:'Not Found',{status:404,headers:headers('text/plain; charset=utf-8',{'cache-control':'no-store'})});
  return send(admissionHtml(),'text/html',{'content-security-policy':CSP});
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T=(ko,en)=>`<span data-ko="${esc(ko)}" data-en="${esc(en)}">${esc(ko)}</span>`;
const P=p=>T(p[0],p[1]);
const ext=(href,ko,en)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${T(ko,en)}</a>`;
export const ADMISSION_TABS=Object.freeze([['find','내 전형 찾기','Find my track'],['schedule','일정','Schedule'],['tracks','전형·인원','Tracks'],['docs','서류','Documents'],['money','장학금','Money'],['intl','외국인','International']]);
const QUESTIONS=[
  ['person','어떤 분인가요?','Who are you?',[['kr','한국 국적','Korean national'],['overseas','한국 국적, 외국에서 중·고교를 다님','Korean national schooled abroad'],['foreign','외국 국적','Foreign national']]],
  ['susi','2027학년도 수시에 합격했나요?','Admitted in the 2027 early round (수시)?',[['no','아니요','No'],['yes','예(충원·미등록 포함)','Yes (incl. waitlist, not enrolled)']]],
  ['age','2027.3.1 기준 만 나이','Age on Mar 1, 2027',[['u25','24세 이하','24 or under'],['25','25~29세','25–29'],['30','30세 이상','30 or over']]],
  ['work','일하고 있나요?','Working now?',[['none','아니요','No'],['job','재직·자영업·취업예정','Employed, self-employed or about to be'],['job3','재직 중이며 경력 3년 이상','Employed, 3+ years in total']]],
  ['csat','2027학년도 수능을 봤나요?','Took the 2027 CSAT?',[['yes','예','Yes'],['no','아니요','No']]],
  ['voc','특성화고 등을 졸업했나요?','Vocational high school graduate?',[['no','아니요','No'],['yes','예','Yes']]],
  ['local','호남권 고교 전 과정을 다녔나요?','All of high school in Honam?',[['no','아니요','No'],['yes','예','Yes']]],
  ['need','기초·차상위·한부모 지원대상인가요?','Low-income or single-parent support?',[['no','아니요','No'],['yes','예','Yes']]]
];
const won=n=>n===0?T('면제','Free'):n==null?T('확인필요','Check'):`${n.toLocaleString('en-US')}${T('원',' won')}`;
const seat=s=>s==='carry'?`<b class="ad-tag ad-carry">${T('이월인원만 · 확인필요','Leftover seats only · check')}</b>`:s==='some'?`<b class="ad-tag">${T('전형별 제한 인원','Limited by category')}</b>`:s==='check'?`<b class="ad-tag ad-carry">${T('모집 여부 확인필요','Check if open')}</b>`:`<b class="ad-tag ad-fixed">${T(s+'명',s+' seats')}</b>`;
const track=x=>`<article class="ad-track" data-track="${x.id}"><header><h3>${P(x.name)}</h3>${seat(x.seats)}</header><p class="ad-meta">${x.group==='-'?'':`<span>${T(x.group+'군','Group '+x.group)}</span>`}<span>${P(x.how)}</span><span>${T('전형료','Fee')} ${won(x.fee)}</span></p><p><strong>${T('자격','Who')}</strong> ${P(x.who)}</p><p class="ad-tip">${P(x.tip)}</p></article>`;
const rows=list=>`<dl class="ad-rows">${list.map(([a,b])=>`<div><dt>${P(a)}</dt><dd>${P(b)}</dd></div>`).join('')}</dl>`;
export function admissionHtml(){
  const S=U.sources,by=id=>U.tracks.find(x=>x.id===id);
  const units=g=>U.units.filter(u=>u[0]===g).map(u=>`<li>${esc(u[1])} <b>${u[2]}</b></li>`).join('');
  const panel=(id,body)=>`<section class="ad-panel" id="${id}" role="tabpanel" aria-labelledby="tab-${id}">${body}</section>`;
  return `<!doctype html><html lang="ko" data-ekodi-site-subject="admission"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>에코디입시 | 국립목포대 2027 정시 무료 길잡이</title><meta name="description" content="성인·만학도·외국인과 지역 수험생을 위한 무료 대학입시 길잡이. 국립목포대 2027학년도 정시의 전형 찾기, 일정, 서류, 등록금 지원을 공식 요강 기준으로 안내합니다.">
<link rel="canonical" href="https://ekodi.kr/admission/"><link rel="stylesheet" href="/admission/app.css"></head><body>
<header class="ad-top" data-ekodi-user-header-root="v1" role="banner"><div class="ad-top-in"><a class="ad-brand" href="/admission/" data-ekodi-header-home>${T('에코디입시','EKODI Admission')}</a><div class="ad-actions" data-ekodi-header-actions><div class="ad-lang" role="group" aria-label="Language"><button type="button" data-lang="ko" aria-pressed="true">KO</button><button type="button" data-lang="en" aria-pressed="false">EN</button></div></div></div></header>
<main class="ad-wrap" id="ekodiAdmission">
<section class="ad-hero"><img src="/edu/photos/ecosystem/learn-study.webp" srcset="/edu/photos/ecosystem/learn-study-m.webp 640w, /edu/photos/ecosystem/learn-study.webp 1280w" sizes="(max-width:1120px) 100vw, 1120px" width="1280" height="832" alt="" fetchpriority="high"><div class="ad-hero-copy"><p>${T('국립목포대학교 2027학년도 정시','Mokpo National University, 2027 regular admission')}</p><h1>${T('늦지 않았습니다. 내게 맞는 길부터 찾으세요.','It is not too late. Find the path that fits you.')}</h1><p class="ad-next" id="adNext" aria-live="polite">${T('원서접수 2027.1.4(월) 09:00 ~ 1.7(목) 18:00','Apply Jan 4 09:00 – Jan 7 18:00, 2027')}</p></div></section>
<p class="ad-notice"><strong>${T('최종 모집인원은 아직 확인되지 않았습니다.','Final seat numbers are not confirmed yet.')}</strong> ${T('수시 결과에 따라 바뀌니, 원서를 내기 전에 대학 공지를 꼭 확인하세요.','They change with early-round results. Check the university notice before applying.')} ${ext(S.notices,'정시 공지 보기','Official notices')}</p>
<nav class="ad-tabs" role="tablist" aria-label="에코디입시 메뉴">${ADMISSION_TABS.map(([id,ko,en],i)=>`<button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-controls="${id}" aria-selected="${i===0}">${T(ko,en)}</button>`).join('')}</nav>
${panel('find',`<h2>${T('지원자격이 맞는 전형을 찾아드립니다','See which tracks you may qualify for')}</h2><p class="ad-sub">${T('답은 저장하거나 보내지 않습니다. 합격 가능성을 예측하는 기능이 아닙니다.','Answers are never stored or sent. This does not predict admission.')}</p><div class="ad-form" id="adForm">${QUESTIONS.map(([k,ko,en,o])=>`<fieldset data-q="${k}"><legend>${T(ko,en)}</legend><div>${o.map(([v,a,b],i)=>`<label><input type="radio" name="ad-${k}" value="${v}"${i===0?' checked':''}>${T(a,b)}</label>`).join('')}</div></fieldset>`).join('')}</div><div id="adResult" aria-live="polite"></div>`)}
${panel('schedule',`<h2>${T('한국시간 기준 일정','Schedule (Korea time)')}</h2><ol class="ad-cal">${U.schedule.map(x=>`<li data-cal="${x.id}"><div><b>${P(x.title)}</b><span class="ad-state"></span></div><time>${P(x.when)}</time><p>${P(x.note)}</p></li>`).join('')}</ol><p class="ad-sub">${T('재외국민·외국인 전형은 서류 마감이 다릅니다. 「외국인」 탭을 보세요.','Overseas and foreign tracks have a different document deadline. See the International tab.')}</p>`)}
${panel('tracks',`<h2>${T('전형별 자격과 인원','Tracks and seats')}</h2><p class="ad-sub">${T('가·나·다군에 하나씩만 지원할 수 있습니다. 성인학습자·만학도·특성화고졸재직자는 모두 다군이라 그중 하나만 고릅니다. 수시 합격자는 등록하지 않았어도 지원할 수 없습니다.','One application per group (가, 나, 다). The three adult tracks are all in group 다, so choose one. Anyone admitted in the early round cannot apply, even if not enrolled.')}</p><div class="ad-list">${U.tracks.filter(x=>x.group!=='-').map(track).join('')}</div><h3>${T('성인학습자·만학도·재직자가 가는 곳: 미래설계융합학부','Adult tracks lead to: School of Future Design Convergence')}</h3><p>${U.lifeMajors.map(esc).join(' · ')}</p><h3>${T('수능일반 모집단위 · 가군','CSAT general · Group 가')}</h3><ul class="ad-units">${units('가')}</ul><h3>${T('수능일반 모집단위 · 다군','CSAT general · Group 다')}</h3><ul class="ad-units">${units('다')}</ul>`)}
${panel('docs',`<h2>${T('내게 필요한 서류','Documents you need')}</h2><p class="ad-sub">${T('모든 서류는 2026.12.1 이후 발급본이어야 합니다.','All documents must be issued on or after Dec 1, 2026.')}</p>${rows(U.docs)}<p>${ext(S.neis,'2004~2022학년도 졸업자 온라인 신청','Online records for 2004–2022 graduates')}</p><p><strong>${T('보낼 곳','Send to')}</strong> ${T('(58554) 전남광주통합특별시 무안군 청계면 영산로 1666, 국립목포대학교 대학본부(A1) 1층 입학관리과','Admissions Office, 1F Main Building (A1), Mokpo National University, 1666 Yeongsan-ro, Cheonggye-myeon, Muan-gun 58554, Korea')}</p>`)}
${panel('money',`<h2>${T('등록금, 이렇게 줄입니다','How to cut your tuition')}</h2>${rows(U.money)}<p>${ext(S.kosaf,'한국장학재단에서 신청','Apply at KOSAF')} ${ext(S.scholarship,'목포대 장학 안내','University scholarships')}</p>`)}
${panel('intl',`<h2>${T('외국인은 먼저 부모님 국적을 확인하세요','Foreign applicants: start with your parents’ nationality')}</h2><div class="ad-list">${track(by('intl'))}${track(by('overseas'))}</div>${rows([[['서류 마감 주의','Deadline warning'],['대학 홈페이지에는 1.13(수)까지로 적혀 있지만 요강 PDF에는 1.7(목) 18:00 도착분까지로 되어 있습니다. 이른 날짜에 맞추고 061-450-6003에 확인하세요.','The web page says Jan 13, but the official PDF says documents must arrive by Jan 7 18:00. Use the earlier date and confirm at +82-61-450-6003.']],[['모집하지 않는 곳','Not open'],['재외국민 및 외국인 전형은 간호학과, 사범대학, 약학과, 자율전공학부를 뽑지 않습니다. 글로벌자율전공학부는 요강의 표와 안내가 서로 달라 확인필요입니다.','Nursing, Education, Pharmacy and the open-major school are excluded. The guide is inconsistent about the Global Open Major School, so please check.']],[['한국에서 고등학교를 졸업했다면','If you finished high school in Korea'],['일반 정시에 지원할 수 있는지 입학관리과 061-450-6000에 확인하세요.','Ask Admissions (+82-61-450-6000) whether you may use the regular tracks.']]])}<p>${ext(S.overseas,'재외국민·외국인 요강','Overseas/foreign guide (Korean)')} ${ext(S.intl,'국제교류교육원','International Exchange Center')} ${ext(S.intlNews,'유학생 모집 예고 기사','News on the October intake (Korean)')}</p>`)}
<section class="ad-source"><h2>${T('문의와 출처','Contacts and sources')}</h2><ul class="ad-tel">${U.contacts.map(([n,p])=>`<li>${P(n)} <a href="tel:${p.replace(/-/g,'')}">${p}</a></li>`).join('')}</ul><p>${ext(S.guide,'공식 정시 모집요강','Official guide (Korean)')} ${ext(S.home,'목포대 입학안내','University admissions site')} ${ext(S.results,'합격자 조회','Results')}</p><p class="ad-sub">${T(`기준일 ${ADMISSION_CHECKED} · 국립목포대학교 2027학년도 정시모집요강 기준. 에코디입시는 대학과 관계없는 독립 무료 안내이며, 다른 점이 있으면 대학 공식 안내가 우선합니다.`,`Checked ${ADMISSION_CHECKED} against the official 2027 guide. EKODI Admission is a free, independent guide, not affiliated with the university. The official guide prevails.`)}</p></section>
</main><script src="/admission/app.js" defer></script></body></html>`;
}
export const ADMISSION_CSS=`:root{--ad-ink:#241a22;--ad-sub:#6a5b66;--ad-line:#e3d9e0;--ad-main:#7d1f4a;--ad-soft:#faf5f8}
body{margin:0;background:#fff}.ad-top,.ad-wrap{font-family:"Pretendard","Noto Sans KR",system-ui,sans-serif;color:var(--ad-ink);line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}
.ad-top{background:#fff;border-bottom:1px solid var(--ad-line);position:sticky;top:0;z-index:20}.ad-top-in{max-width:1120px;margin:0 auto;padding:8px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;box-sizing:border-box}
.ad-brand{font-weight:800;font-size:19px;color:var(--ad-main);text-decoration:none}.ad-actions{display:flex;align-items:center;gap:8px;white-space:nowrap}.ad-actions a{color:var(--ad-ink);font-size:15px;text-decoration:none}.ad-lang{display:flex}.ad-lang button{border:0;background:none;color:var(--ad-sub);font:600 14px/1 inherit;min-width:40px;min-height:40px;cursor:pointer}.ad-lang button[aria-pressed=true]{color:var(--ad-main);text-decoration:underline;text-underline-offset:5px}
.ad-wrap{max-width:1120px;margin:0 auto;padding:0 16px 40px;box-sizing:border-box}
.ad-hero{position:relative;margin:12px 0 0;border-radius:6px;overflow:hidden;background:#241a22;min-height:300px;display:flex;align-items:flex-end}.ad-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 32%}.ad-hero:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(28,14,22,.9) 0,rgba(28,14,22,.55) 55%,rgba(28,14,22,.05) 100%)}
.ad-hero-copy{position:relative;z-index:1;color:#fff;padding:24px;max-width:720px}.ad-hero-copy p{margin:0;font-size:16px;color:#fff}.ad-hero h1{margin:6px 0 12px;font-size:36px;line-height:1.25;letter-spacing:-.02em;color:#fff}.ad-hero .ad-next{display:inline-block;background:#fff;color:var(--ad-main);font-weight:700;padding:8px 12px;border-radius:4px}
.ad-notice{margin:12px 0;padding:10px 14px;background:#fff6dc;color:#4a3500;border-radius:4px;font-size:15px}
.ad-wrap a{color:var(--ad-main);font-weight:600;text-underline-offset:3px;margin-right:12px}
.ad-tabs{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:12px 0}.ad-tabs button{min-height:46px;border:1px solid var(--ad-line);border-radius:4px;background:#fff;color:var(--ad-ink);font:600 15px/1.2 inherit;font-family:inherit;cursor:pointer;padding:4px}.ad-tabs button[aria-selected=true]{background:var(--ad-main);border-color:var(--ad-main);color:#fff}
.ad-wrap :focus-visible,.ad-top :focus-visible{outline:3px solid #e2a13c;outline-offset:2px}
.ad-panel[hidden]{display:none}.ad-panel h2,.ad-source h2{font-size:22px;margin:16px 0 4px}.ad-panel h3{font-size:17px;margin:18px 0 6px}.ad-panel p{margin:6px 0}.ad-sub{color:var(--ad-sub);font-size:14px}
.ad-form{display:grid;grid-template-columns:repeat(2,1fr);gap:10px 24px;margin:10px 0}.ad-form fieldset{border:0;border-top:1px solid var(--ad-line);margin:0;padding:8px 0 0;min-width:0}.ad-form fieldset[hidden]{display:none}.ad-form legend{font-weight:700;padding:0;float:left;width:100%;margin-bottom:6px}.ad-form fieldset>div{clear:both;display:flex;flex-wrap:wrap;gap:6px}
.ad-form label{position:relative;display:inline-flex;align-items:center;min-height:42px;padding:0 12px;border:1px solid var(--ad-line);border-radius:4px;cursor:pointer;font-size:15px}.ad-form input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}.ad-form label:has(input:checked){border-color:var(--ad-main);background:var(--ad-soft);color:var(--ad-main);font-weight:700}.ad-form label:has(input:focus-visible){outline:3px solid #e2a13c;outline-offset:2px}
.ad-list,#adResult{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin:10px 0}#adResult>p,#adResult>h3{grid-column:1/-1;margin:4px 0}.ad-block{background:#fbe9e7;color:#6d1a10;padding:12px 14px;border-radius:4px}
.ad-track{border:1px solid var(--ad-line);border-radius:4px;padding:12px 14px}.ad-track header{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;position:static;background:none}.ad-track h3{margin:0}.ad-track p{margin:4px 0;font-size:15px}.ad-meta{color:var(--ad-sub)}.ad-meta>span:not(:last-child):after{content:" · "}.ad-tip{color:var(--ad-sub)}.ad-tag{font-size:13px;padding:2px 8px;border-radius:3px;background:#eee7ec;color:var(--ad-ink)}.ad-fixed{background:#e2f0e8;color:#14512f}.ad-carry{background:#fff0c9;color:#5a3f00}
.ad-cal{list-style:none;margin:8px 0;padding:0}.ad-cal li{display:grid;grid-template-columns:240px 270px 1fr;gap:4px 16px;padding:10px 0;border-top:1px solid var(--ad-line)}.ad-cal p{margin:0;font-size:15px;color:var(--ad-sub)}.ad-cal time{font-weight:600;font-size:15px}.ad-state{display:inline-block;margin-left:8px;font-size:13px;font-weight:700;color:var(--ad-main)}.ad-cal li[data-state=done]{opacity:.6}
.ad-rows{margin:8px 0}.ad-rows>div{display:grid;grid-template-columns:260px 1fr;gap:2px 16px;padding:9px 0;border-top:1px solid var(--ad-line)}.ad-rows dt{font-weight:700}.ad-rows dd{margin:0}
.ad-units{list-style:none;padding:0;margin:6px 0;display:flex;flex-wrap:wrap;gap:4px 16px;font-size:15px}.ad-units b{color:var(--ad-main)}
.ad-source{margin-top:24px;border-top:2px solid var(--ad-ink)}.ad-tel{list-style:none;padding:0;margin:8px 0;display:flex;flex-wrap:wrap;gap:6px 20px}
@media(max-width:760px){.ad-wrap{padding:0 10px 28px}.ad-top-in{padding:4px 10px}.ad-hero{min-height:250px;margin-top:8px}.ad-hero-copy{padding:16px}.ad-hero h1{font-size:27px}.ad-hero-copy p{font-size:15px}.ad-tabs{grid-template-columns:repeat(3,1fr);gap:5px}.ad-form,.ad-list,#adResult{grid-template-columns:1fr}.ad-cal li,.ad-rows>div{grid-template-columns:1fr;gap:1px}.ad-panel h2{font-size:20px;margin-top:10px}}`;
const CLIENT={schedule:U.schedule.map(({id,start,end,title})=>({id,start,end,title}))};
export const ADMISSION_JS=`(()=>{'use strict';
const __name=f=>f; // 배포 묶음 도구(esbuild keepNames)가 toString 함수에 끼워 넣는 호출을 받는다.
const D=${JSON.stringify(CLIENT).replace(/</g,'\\u003c')};
const matchTracks=${matchTracks.toString()};
const scheduleState=${scheduleState.toString()};
const $=id=>document.getElementById(id),all=(s,r)=>[...(r||document).querySelectorAll(s)];
let lang='ko';const L=(k,e)=>lang==='en'?e:k;
const tabs=all('.ad-tabs button'),panels=all('.ad-panel');
function open(id,focus){if(!tabs.some(b=>b.dataset.tab===id))id='find';tabs.forEach(b=>{const on=b.dataset.tab===id;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;if(on&&focus)b.focus()});panels.forEach(p=>{p.hidden=p.id!==id})}
function go(id,focus){open(id,focus);try{history.replaceState(null,'',location.pathname+location.search+'#'+id)}catch{}}
tabs.forEach((b,i)=>{b.onclick=()=>go(b.dataset.tab);b.onkeydown=e=>{const n=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:null;if(n===null)return;e.preventDefault();go(tabs[(n+tabs.length)%tabs.length].dataset.tab,true)}});
const answers=()=>Object.fromEntries(all('#adForm fieldset').map(f=>[f.dataset.q,(f.querySelector('input:checked')||{}).value]));
const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
function find(){const a=answers();all('#adForm fieldset').forEach(f=>{f.hidden=f.dataset.q!=='susi'&&f.dataset.q!=='person'&&(a.susi==='yes'||a.person!=='kr')});
 const r=matchTracks(a),box=$('adResult');box.replaceChildren();
 if(r.blocked){box.append(el('p',L('수시 합격자는 충원합격과 미등록을 포함해 정시와 추가모집에 지원할 수 없습니다. 이미 합격한 대학에 등록 일정을 확인하세요.','If you were admitted in the early round, including the waitlist and even if you did not enroll, you cannot apply in the regular or additional rounds. Check enrollment dates with that university.'),'ad-block'));return}
 box.append(el('h3',L('살펴볼 전형 '+r.ids.length+'개','Tracks to look at: '+r.ids.length)));
 if(r.ids.includes('adult')||r.ids.includes('mature'))box.append(el('p',L('「이월인원만」 표시는 수시에서 남은 자리가 있을 때만 뽑는다는 뜻입니다. 원서 전에 대학에 모집 여부를 확인하세요.','“Leftover seats only” means the track opens only if seats remain from the early round. Confirm before applying.'),'ad-sub'));
 r.ids.forEach(id=>{const src=document.querySelector('.ad-panel:not(#find) [data-track="'+id+'"]');if(src)box.append(src.cloneNode(true))})}
function badge(s){return s.state==='done'?L('마감','Closed'):s.state==='open'?(s.days?L('진행 중 · 마감 D-'+s.days,'Open · '+s.days+' days left'):L('오늘 마감','Ends today')):(s.days?'D-'+s.days:L('오늘 시작','Starts today'))}
function calendar(){const now=Date.now();let next=null;D.schedule.forEach(x=>{const s=scheduleState(x,now),li=document.querySelector('[data-cal="'+x.id+'"]');li.dataset.state=s.state;li.querySelector('.ad-state').textContent=badge(s);if(!next&&s.state!=='done'&&!x.id.startsWith('kosaf'))next={x,s}});
 $('adNext').textContent=next?(lang==='en'?next.x.title[1]:next.x.title[0])+' · '+badge(next.s):L('이번 정시 일정이 모두 끝났습니다. 다음 모집은 대학 공지를 확인하세요.','This round has ended. Check the university for the next one.')}
function setLang(v,save){lang=v==='en'?'en':'ko';document.documentElement.lang=lang;all('[data-ko][data-en]',$('ekodiAdmission')).concat(all('.ad-brand [data-ko]')).forEach(n=>{n.textContent=lang==='en'?n.dataset.en:n.dataset.ko});all('.ad-lang button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));if(save)try{localStorage.setItem('ekodi-admission-lang',lang)}catch{}calendar();find()}
all('.ad-lang button').forEach(b=>b.onclick=()=>setLang(b.dataset.lang,true));
$('adForm').addEventListener('change',find);window.addEventListener('hashchange',()=>open(location.hash.slice(1)));
let saved='ko';try{saved=localStorage.getItem('ekodi-admission-lang')||'ko'}catch{}
open(location.hash.slice(1)||'find');setLang(new URLSearchParams(location.search).get('lang')||saved);setInterval(calendar,60000);
})();`;
