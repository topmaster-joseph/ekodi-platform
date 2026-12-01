(()=>{'use strict';
// 에코디선교회 정기총회 자료집 — 기본계획 · 회의안건 · 사역보고 · 결산 · 사역계획 · 예산(안) · 의결안건
// Member-only: data comes from /ekodimission/api/assembly/<year> with the viewer's EKODI login.
// Amounts not yet entered stay null and render blank; nothing is estimated here.
const root=document.querySelector('[data-mission-assembly]');
if(!root)return;
const year=String(root.getAttribute('data-mission-assembly')||'').replace(/[^0-9]/g,'');
const $=selector=>root.querySelector(selector);
const tabs=$('[data-assembly-tabs]'),content=$('[data-assembly-content]'),status=$('[data-assembly-status]');
const E=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const BLANK='<span class="assembly-blank" aria-label="미기입"></span>';
const won=value=>Number.isFinite(value)?Number(value).toLocaleString('ko-KR')+'원':BLANK;
const known=rows=>rows.every(row=>Number.isFinite(row.amount));
const sum=rows=>rows.reduce((total,row)=>total+(Number.isFinite(row.amount)?row.amount:0),0);
const total=rows=>known(rows)?won(sum(rows)):BLANK;
const TABS=[
 ['basic','기본계획'],['agenda','회의안건'],['report','2026 사역보고'],['settlement','2026 결산'],
 ['plan','2027 사역계획'],['budget','2027 예산(안)'],['resolutions','의결안건'],['all','전체 보기']
];
let data=null,active='basic';

function basic(d){
 const b=d.basic;
 const rows=[
  ['총회명',E(b.title)],['주제',E(b.theme)],['말씀',E(b.verse)],
  ['일시',E(b.date)+(b.dateConfirmed?'':' (안)')],
  ['장소',E(b.venue)+(b.venueConfirmed?'':' (예정)')],['참석 대상',E(b.audience)],['성원',E(b.quorum)],
  ['식사',E(b.meal)],['문의',E(b.contact)]
 ];
 return '<h2>기본계획</h2><dl class="assembly-plan">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
}
function agenda(d){
 const kind=k=>k==='심의·의결'?'vote':k==='보고'?'report':k==='예배'?'worship':'run';
 return '<h2>회의안건</h2><p class="assembly-hint">'+E(d.basic.date)+' · 의결은 총회 당일 출석 회원의 의견으로 진행합니다.</p><ol class="assembly-agenda">'
  +d.agenda.map(a=>'<li><div class="assembly-agenda-head"><span class="assembly-time">'+E(a.time)+'</span><span class="assembly-kind assembly-kind-'+kind(a.kind)+'">'+E(a.kind)+'</span></div><strong>'+E(a.title)+'</strong>'+(a.detail?'<p>'+E(a.detail)+'</p>':'')+'</li>').join('')+'</ol>';
}
function report(d){
 return '<h2>2026년 사역 보고</h2><p class="assembly-hint">2026년 1월 ~ 12월 · 선교회 활동 기록과 결과보고서에서 확인된 내용만 적었습니다. 확인되지 않은 수치는 「확인필요」로 표시합니다.</p><ol class="assembly-report">'
  +d.report.map(r=>{const todo=/확인필요/.test(r.metric||'');return '<li'+(todo?' class="is-todo"':'')+'><span class="assembly-period">'+E(r.period)+'</span><div><small>'+E(r.area)+'</small><strong>'+E(r.title)+'</strong><p>'+E(r.detail)+'</p>'+(r.metric?'<p class="assembly-metric">'+E(r.metric)+'</p>':'')+'</div></li>';}).join('')+'</ol>';
}
function money(rows,label,withBasis){
 return '<table class="assembly-table assembly-money"><caption>'+label+'</caption><thead><tr><th scope="col">항목</th><th scope="col">금액</th><th scope="col">'+(withBasis?'산출 근거':'비고')+'</th></tr></thead><tbody>'
  +rows.map(r=>'<tr><th scope="row">'+E(r.item)+'</th><td>'+won(r.amount)+'</td><td>'+E(withBasis?r.basis:r.note)+'</td></tr>').join('')
  +'</tbody><tfoot><tr><th scope="row">합계</th><td>'+total(rows)+'</td><td></td></tr></tfoot></table>';
}
function settlement(d){
 const s=d.settlement,ready=known(s.income)&&known(s.expense)&&Number.isFinite(s.carryIn);
 const balance=ready?won(s.carryIn+sum(s.income)-sum(s.expense)):BLANK;
 return '<h2>2026년 결산 보고</h2><p class="assembly-hint">'+E(s.note)+'</p>'
  +'<div class="assembly-summary"><div><span>전년도 이월금</span><strong>'+won(s.carryIn)+'</strong></div><div><span>수입 합계</span><strong>'+total(s.income)+'</strong></div><div><span>지출 합계</span><strong>'+total(s.expense)+'</strong></div><div><span>차기 이월금</span><strong>'+balance+'</strong></div></div>'
  +money(s.income,'수입',false)+money(s.expense,'지출',false)
  +'<section class="assembly-audit"><h3>감사 보고</h3><p>'+E(d.audit.text)+'</p><dl class="assembly-plan"><div><dt>감사</dt><dd>'+(d.audit.auditor?E(d.audit.auditor):BLANK)+'</dd></div><div><dt>감사 결과</dt><dd>'+(d.audit.result?E(d.audit.result):BLANK)+'</dd></div></dl></section>';
}
function plan(d){
 const p=d.plan;
 return '<h2>'+E(p.title)+'</h2><p class="assembly-lead">'+E(p.summary)+'</p><div class="assembly-goals">'
  +p.goals.map(g=>'<article><span class="assembly-goal-no">'+E(g.no)+'</span><small>'+E(g.area)+'</small><h3>'+E(g.title)+'</h3><p class="assembly-target">'+E(g.target)+'</p><p>'+E(g.detail)+'</p><p class="assembly-kpi">평가지표 · '+E(g.kpi)+'</p></article>').join('')
  +'</div><h3>분기별 일정(안)</h3><table class="assembly-table"><thead><tr><th scope="col">분기</th><th scope="col">주요 사역</th></tr></thead><tbody>'
  +p.calendar.map(c=>'<tr><th scope="row">'+E(c.quarter)+'</th><td>'+E(c.items)+'</td></tr>').join('')+'</tbody></table>';
}
function budget(d){
 const b=d.budget,inc=sum(b.income),exp=sum(b.expense);
 const balanced=inc===exp?'<p class="assembly-ok">수입과 지출이 '+won(inc)+'으로 균형을 이룹니다.</p>':'<p class="assembly-warn">수입 '+won(inc)+'과 지출 '+won(exp)+'이 일치하지 않습니다. 조정이 필요합니다.</p>';
 return '<h2>2027년 예산(안)</h2><p class="assembly-hint">'+E(b.note)+'</p>'+balanced+money(b.income,'수입(안)',true)+money(b.expense,'지출(안)',true);
}
function resolutions(d){
 return '<h2>의결안건</h2><p class="assembly-hint">각 의안은 보고와 질의를 마친 뒤 출석 회원의 의견을 물어 결정합니다.</p><ol class="assembly-resolutions">'
  +d.resolutions.map(r=>'<li><span>'+E(r.no)+'</span><div><strong>'+E(r.title)+'</strong><p>'+E(r.text)+'</p></div></li>').join('')+'</ol>'
  +'<h3>2027년 섬김이 명단</h3><table class="assembly-table"><thead><tr><th scope="col">역할</th><th scope="col">이름</th></tr></thead><tbody>'
  +(d.officers||[]).map(o=>'<tr><th scope="row">'+E(o.role)+'</th><td>'+(o.name?E(o.name):BLANK)+'</td></tr>').join('')+'</tbody></table>';
}
const RENDER={basic,agenda,report,settlement,plan,budget,resolutions};

function render(){
 tabs.replaceChildren(...TABS.map(([id,label])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(id===active));b.addEventListener('click',()=>{active=id;history.replaceState(null,'','#'+id);render();content.focus({preventScroll:true});});return b;}));
 const parts=active==='all'?Object.keys(RENDER):[active];
 content.innerHTML=parts.map(id=>'<section class="assembly-part" id="part-'+id+'">'+RENDER[id](data)+'</section>').join('')
  +(active==='all'?'<p class="assembly-print"><button type="button" data-assembly-print>자료집 인쇄 · PDF 저장</button></p>':'');
 const print=content.querySelector('[data-assembly-print]');if(print)print.addEventListener('click',()=>window.print());
}
const CENTRAL_AUTH_KEY='sb-renzehysxirjilvdxacv-auth-token';
const read=(store,key)=>{try{return store.getItem(key)||''}catch{return''}};
function tokens(){
 const list=[read(sessionStorage,'ekodi-auth-token')];
 for(const store of [localStorage,sessionStorage]){try{list.push(JSON.parse(read(store,CENTRAL_AUTH_KEY)||'null')?.access_token||'')}catch{}}
 try{list.push(window.EKODI_MY_AUTH?.getAccessToken?.()||'')}catch{}
 return list.filter((value,index,all)=>value&&all.indexOf(value)===index);
}
function loginPrompt(){
 tabs.replaceChildren();
 const back=location.pathname.startsWith('/mission')||location.pathname.startsWith('/ekodimission')?location.href:'https://ekodi.kr/mission/assembly/'+year;
 status.textContent='선교회 회원 전용 자료입니다.';
 content.innerHTML='<div class="assembly-login"><h2>로그인이 필요합니다</h2><p>총회 자료는 에코디에 로그인한 선교회 회원만 볼 수 있습니다.</p><a class="assembly-login-link" href="/auth/?site=mission&amp;return_to='+encodeURIComponent(back)+'">에코디 로그인</a></div>';
}
let loading=false;
async function load(){
 if(loading||data)return;loading=true;
 const fromHash=location.hash.slice(1);if(TABS.some(([id])=>id===fromHash))active=fromHash;
 let unavailable=false;
 try{
  for(const token of tokens()){
   let response;
   try{response=await fetch('/ekodimission/api/assembly/'+year,{headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store',credentials:'same-origin'});}
   catch{unavailable=true;continue}
   if(response.status===401)continue;
   if(!response.ok){unavailable=true;continue}
   const body=await response.json().catch(()=>null);
   const next=body?.assembly;
   if(next?.schema!=='ekodimission-assembly/v1'||String(next.year)!==year){unavailable=true;continue}
   data=next;status.textContent=next.statusLabel+' · 기준일 '+next.asOf;render();return;
  }
  if(unavailable){status.textContent='총회 자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';content.textContent='현재 총회 자료 연결을 확인할 수 없습니다.';tabs.replaceChildren();}
  else loginPrompt();
 }finally{loading=false}
}
window.addEventListener('ekodi:mission-auth-changed',()=>{if(!data)load();});
load();
})();
