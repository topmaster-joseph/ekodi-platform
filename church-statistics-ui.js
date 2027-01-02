(()=>{
'use strict';
// 에코디교회 교세통계(CHURCH-STATISTICS-001): 총회 입력 순서대로 자동 집계 + 직접 입력 + 인쇄·내려받기.
const API='/storage/api/control/storage/google/sheet-ledger/roster/ekodichurch/statistics';
const SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token';
const PCK='https://new.pck.or.kr/cross/statistics_login.php';
const FORM_MODULE='/church-statistics-form.js?v=20270101a';
const root=document.querySelector('[data-sheet-ledger-admin="roster/ekodichurch"]');
if(!root)return;
function token(){
  try{const raw=localStorage.getItem(SESSION_KEY);if(!raw)return'';const v=JSON.parse(raw),s=v?.currentSession||v?.session||v;const a=String(s?.access_token||''),e=Number(s?.expires_at||0);return a&&(!e||e>Math.floor(Date.now()/1000)+30)?a:''}catch{return''}
}
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':v)}for(const k of kids.flat())if(k!=null)n.append(k instanceof Node?k:document.createTextNode(String(k)));return n};
const loginUrl=`/auth/?return_to=${encodeURIComponent(location.href)}`;
const won=v=>/^\d+$/.test(String(v??''))?Number(v).toLocaleString('ko-KR'):String(v||'');
const sum=p=>p.남+p.여;
const msg=el('p',{class:'sla-status',role:'status','aria-live':'polite'}),body=el('div',{class:'cst'});
root.replaceChildren(msg,body);
const say=(text,kind='')=>{msg.textContent=text;msg.dataset.kind=kind};
let FORM=null,pdfjs=null;
let state={data:null,year:'',busy:false,dirty:false},tables=[];
// 연결 끊김(휴대폰 망 전환·화면 꺼짐)은 fetch가 응답 없이 실패한다. 서버가 답한 오류와 구분한다.
const NETWORK='인터넷 연결이 끊겨 저장을 마치지 못했습니다. 입력한 내용은 그대로 있으니 잠시 뒤 저장을 다시 눌러 주세요.';
const wait=ms=>new Promise(done=>setTimeout(done,ms));
async function send(url,init){try{return await fetch(url,init)}catch(e){throw Object.assign(new Error('인터넷 연결이 끊겼습니다. 연결을 확인한 뒤 다시 시도해 주세요.'),{network:true,cause:e})}}
async function call(init={}){
  const t=token();if(!t)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});
  const r=await send(API+(state.year?`?year=${state.year}`:''),{...init,cache:'no-store',headers:{authorization:`Bearer ${t}`,'content-type':'application/json'}});
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.ok)throw Object.assign(new Error(d.error||`요청 실패(${r.status})`),{status:r.status,code:d.code});
  return d;
}
// 저장: 연결이 끊기면 먼저 원장을 다시 읽어 이미 저장됐는지 확인하고, 안 됐으면 다시 보낸다. 서버가 최종수정 값을 대조하므로 두 번 저장되지 않는다.
const plain=v=>String(v??'').replace(/[,\s원₩-]/g,'');
async function saveInput(values,before,detail={}){
  const init={method:'PUT',keepalive:true,body:JSON.stringify({values,detail,expect:before?{최종수정:before.최종수정}:null})};
  const stored=async()=>{const d=await call();return d.input&&d.input.최종수정!==before?.최종수정&&Object.entries(values).every(([k,v])=>plain(v)===plain(d.input[k]))&&Object.entries(detail).every(([k,v])=>plain(v)===plain(d.detail?.[k]))?d:null};
  for(const delay of [0,1000,3000]){
    if(delay){say('연결이 끊겨 저장 여부를 확인하고 다시 시도하는 중입니다.');await wait(delay)}
    try{
      if(delay){const d=await stored();if(d)return d}
      return await call(init);
    }catch(e){
      // 앞서 응답만 끊긴 저장이 원장에 들어가 있으면 충돌이 아니라 저장 완료다.
      if(e.code==='SHEET_LEDGER_CONFLICT'){const d=await stored().catch(()=>null);if(d)return d}
      if(!e.network)throw e;
    }
  }
  throw Object.assign(new Error(NETWORK),{network:true});
}
async function load(){
  if(!token()){body.replaceChildren(el('p',{},'교세통계는 사이트 관리자만 볼 수 있습니다. ',el('a',{href:loginUrl},'로그인')));say('');return}
  say('교인명부를 집계하는 중입니다.');
  try{FORM??=await import(FORM_MODULE);state.data=await call();state.year=String(state.data.report.year);state.dirty=false;render();say(`교인명부와 동기화됨 · ${new Date(state.data.syncedAt).toLocaleString('ko-KR')}`,'ok')}
  catch(e){say(e.message,'error');if(e.status===401)body.replaceChildren(el('a',{href:loginUrl},'다시 로그인'))}
}
function table(title,head,rows){
  tables.push([title,head,rows]);
  return el('div',{class:'cst-table'},el('table',{},el('caption',{},title),el('thead',{},el('tr',{},head.map((h,i)=>el('th',{scope:'col',class:i?'num':null},h)))),
    el('tbody',{},rows.map(r=>el('tr',{class:/(소계|총계|합계)$/.test(r[0])?'total':null},r.map((c,i)=>i?el('td',{class:'num'},String(c).replace('~','~\u200b')):el('th',{scope:'row'},c)))))));
}
const LONG=new Set(['부목사 현황','교회학교 현황','개척교회·부동산','국내선교비 내역','세계선교비 내역','메모','교회주소']);
const HINT={'노회·시찰':'예: ○○노회 ○○시찰','부목사 현황':'이름 · 부임일 등','교회학교 현황':'총회 표에 없는 참고 내용','개척교회·부동산':'교회명 · 주소 · 개척일자 · 소속노회 · 개척비용. 없으면 「없음」','국내선교비 내역':'분류 · 사역자 · 사역지 · 금액','세계선교비 내역':'선교국 · 선교사(기관) · 금액','교회창립':'예: 2024-02-03','담임구분':'예: 위임목사, 담임목사, 전도목사'};
const LABEL={사택전화:'사택 전화',담임연락처:'담임 휴대전화',담임구분:'담임 구분'};
// 해가 바뀌어도 대개 그대로인 항목은 지난해 값을 미리 넣어 둔다(저장을 눌러야 원장에 기록된다).
const STEADY=new Set(['교회명','노회·시찰','담임목사','교회주소','교회전화','지역구분','당회조직','자립구분','교회창립','이메일','홈페이지','사택전화','FAX','담임연락처','담임구분']);
// 지난해 값도 없을 때 미리 넣는 값: 교회 누리집 바닥글에 이미 공개된 정보뿐이다. 저장을 눌러야 원장에 기록된다.
const PUBLIC={교회명:'에코디교회','노회·시찰':'목포노회',담임목사:'정찬균',교회주소:'전남광주통합특별시 무안군 청계면 백련동1길 17-4, 1층',이메일:'ekodichurch@gmail.com',홈페이지:'https://ekodi.kr/ekodichurch/'};
const touch=()=>{state.dirty=true;recalc()};
// 직접 입력 칸 하나. detail이면 총회 서식의 세부 칸(이름 앞에 d:).
function field(name,{detail=false,label=LABEL[name]||name,money=false,choices=null}={}){
  const D=state.data,isMoney=money||(!detail&&D.money.includes(name)),show=v=>isMoney?won(v):v;
  const saved=(detail?D.detail:D.input)?.[name]??'',before=(detail?D.previousDetail:D.previous)?.[name]||'';
  const carried=!saved&&before&&STEADY.has(name)&&(!D.input?.최종수정||!Object.keys(D.detail||{}).length),known=!saved&&!before&&!D.input?.최종수정?PUBLIC[name]||'':'',v=saved||(carried?before:known);
  const long=!detail&&LONG.has(name),key=(detail?'d:':'')+name;
  const input=choices?el('select',{name:key},['',...choices].map(c=>el('option',{value:c,selected:c===v},c||'선택 안 함')))
    :long?el('textarea',{name:key,rows:'2',maxlength:'300',placeholder:HINT[name]},v):el('input',{name:key,value:show(v),inputmode:isMoney?'numeric':null,placeholder:HINT[name],autocomplete:'off'});
  input.addEventListener(choices?'change':'input',touch);
  if(isMoney)input.addEventListener('blur',()=>{const d=input.value.replace(/[,\s원₩]/g,'');if(/^\d+$/.test(d))input.value=won(d)});
  const again=before&&!v&&!isMoney?el('button',{type:'button',class:'cst-prev',onclick:()=>{input.value=show(before);touch()}},'지난해 값 넣기'):null;
  return el('label',{class:'sla-field'+(long?' cst-wide':'')},el('span',{},label+(isMoney?' (원)':'')),input,
    known?el('small',{class:'cst-was'},'누리집 정보를 넣어 두었습니다'):carried?el('small',{class:'cst-was'},'지난해 값을 넣어 두었습니다'):before&&isMoney?el('small',{class:'cst-was'},`지난해 ${won(before)}`):null,again);
}
const fields=(...names)=>el('div',{class:'sla-grid'},names.map(n=>field(n)));
const details=(names,opt={})=>el('div',{class:'sla-grid'},names.map(n=>field(n,{detail:true,...opt,choices:FORM.CHOICES[n]||null})));
const moneyGrid=names=>el('div',{class:'sla-grid cst-money'},names.map(n=>field(`재정.${n}`,{detail:true,money:true,label:n==='다음해 예산'?`${state.data.report.year+1}년도 교회 예산`:n==='재정지원 총액'?'자립대상 교회 재정지원 총액':/장학금/.test(n)?`${n} 지급 총액`:n})));
// 숫자 칸이 여러 줄인 표. cols: [이름 뒤에 붙는 칸, 머리글]
function inputTable(title,rows,cols,unit=''){
  const D=state.data,was=D.previousDetail||{},hasWas=rows.some(([,k])=>cols.some(([c])=>was[`${k}.${c}`]));
  return el('div',{class:'cst-table'},el('table',{},el('caption',{},title),el('thead',{},el('tr',{},['구분',...cols.map(c=>c[1]),...(hasWas?['지난해']:[])].map((h,i)=>el('th',{scope:'col',class:i?'num':null},h)))),
    el('tbody',{},rows.map(([label,key])=>el('tr',{},el('th',{scope:'row'},label),cols.map(([c,head])=>{const name=`${key}.${c}`,v=D.detail?.[name]||'';
      const input=c==='설치'?el('input',{type:'checkbox',name:`d:${name}`,value:'있음',checked:v==='있음','aria-label':`${label} ${head}`}):el('input',{name:`d:${name}`,value:v,inputmode:'decimal',placeholder:'0',autocomplete:'off','aria-label':`${label} ${head}`});
      input.addEventListener('input',touch);return el('td',{class:'num'},input)}),hasWas?el('td',{class:'num cst-was'},cols.map(([c])=>was[`${key}.${c}`]||(c==='설치'?'없음':'0')).join(' / ')+unit):null)))));
}
const section=(n,title,...kids)=>el('section',{class:'cst-section','data-n':String(n)},el('h2',{},n?`${n}. ${title}`:title),...kids);
// 긴 서식을 한 번에 한 구역씩 본다. 가려진 구역의 입력값도 함께 저장되고, 인쇄할 때는 모두 나온다.
const PARTS=[['기본정보',1],['교역자·제직',2],['교인수',3],['신급',4],['교인현황',5],['교회학교',6],['결산',7],['부동산·선교비',8,9,10],['메모',0]];
function wireParts(form){
  const sections=[...form.querySelectorAll('.cst-section')];
  const bar=el('div',{class:'cst-tabs cst-noprint',role:'tablist','aria-label':'교세통계 구역'},PARTS.map(([name],i)=>el('button',{type:'button',role:'tab',onclick:()=>show(i)},name)));
  const prev=el('button',{type:'button',onclick:()=>show(state.part-1,true)},'이전'),next=el('button',{type:'button',onclick:()=>show(state.part+1,true)},'다음');
  function show(i,move){
    state.part=Math.min(PARTS.length-1,Math.max(0,i));const on=PARTS[state.part].slice(1).map(String);
    sections.forEach(s=>s.classList.toggle('off',!on.includes(s.dataset.n)));
    [...bar.children].forEach((b,n)=>b.setAttribute('aria-selected',String(n===state.part)));
    prev.disabled=state.part===0;next.disabled=state.part===PARTS.length-1;
    if(move)bar.scrollIntoView({block:'start'});
  }
  form.prepend(bar);form.querySelector('.sla-actions').prepend(prev,next);show(state.part||0);
}
// 0명인 줄은 접어 두고 필요할 때 편다(인쇄·내려받기에는 모두 들어간다).
function foldZero(box){
  const rows=[...box.querySelectorAll('tbody tr')].filter(r=>[...r.querySelectorAll('td')].every(c=>!Number(c.textContent)));
  if(rows.length<4)return box;
  rows.forEach(r=>r.classList.add('zero'));box.classList.add('fold');
  const b=el('button',{type:'button',class:'cst-prev cst-noprint',onclick:()=>{const f=box.classList.toggle('fold');b.textContent=f?text:'0명인 줄 접기'}},''),text=b.textContent=`0명인 ${rows.length}줄 보기`;
  box.append(b);return box;
}
// 결산 소계·합계를 다시 더한다. 세부 칸을 하나라도 넣으면 총회가 해마다 받는 결산액 두 칸도 같이 맞춘다.
let recalc=()=>{};
function wireSums(form,sums){
  const read=()=>Object.fromEntries([...new FormData(form)].filter(([k])=>k.startsWith('d:')).map(([k,v])=>[k.slice(2),v]));
  recalc=(first=false)=>{
    const d=read(),S=Object.fromEntries(Object.keys(FORM.FINANCE).map(g=>[g,FORM.financeSum(d,g)]));
    for(const g of Object.keys(S))sums[g].textContent=`${g.slice(0,2)} ${g.slice(2)} 소계 ${won(S[g])}원`;
    const income=S.경상수입+S.자본수입,spend=S.경상지출+S.자본지출,any=FORM.hasFinance(d),E=form.elements;
    sums.총계.textContent=any?`수입총계 ${won(income)}원 · 지출총계 ${won(spend)}원${income===spend?'':` · 차이 ${won(Math.abs(income-spend))}원(총회 서식은 두 총계가 같습니다. 남은 금액은 차기이월금에 적습니다)`}`:'';
    if(any&&first!==true){E['수입 결산액'].value=won(income);E['지출 결산액'].value=won(spend)}
    if(any){E.경상수입.value=S.경상수입;E.경상지출.value=S.경상지출;E.선교비.value=['국내선교비','국외선교비'].reduce((n,k)=>n+Number(plain(d[`재정.${k}`])||0),0);for(const [k,c] of Object.entries(FORM.FINANCE_COLUMNS))E[c].value=plain(d[k])}
  };
  recalc(true);
}
const GRADE=a=>a===0?'/출생':a>=7&&a<=12?`/초${a-6}`:a>=13&&a<=15?`/중${a-12}`:a>=16&&a<=18?`/고${a-15}`:'';
// 교인 수 표의 숫자: 그해 총회 제출본이 있으면 제출한 숫자, 없으면 지금 명부로 센 숫자.
function counts(){
  const D=state.data,R=D.report,own=D.submission?.값,past=D.previousSubmission?.값,pick=(from,k)=>Number(from?.[k]||0);
  const live={};
  for(const r of R.ages)for(const k of ['전체','세례','원입'])for(const s of ['남','여'])live[`연령.${r.key}.${k}.${s}`]=r[k][s];
  for(const o of ['장로','권사','안수집사'])for(const s of ['남','여']){live[`제직.시무 ${o}.${s}`]=R.offices[o]?.시무[s];live[`제직.기타 ${o}.${s}`]=R.offices[o]?.['은퇴·기타'][s]}
  for(const s of ['남','여'])live[`제직.집사.${s}`]=(R.offices.집사?.시무[s]||0)+(R.offices.집사?.['은퇴·기타'][s]||0);
  for(const [row,level] of Object.entries(FORM.FAITH_ROWS))for(const s of ['남','여'])live[`신급.${row}.${s}`]=R.newly[level]?.[s];
  live.세대수=R.households;
  return{now:k=>pick(own||live,k),was:past?k=>pick(past,k):null,own:Boolean(own),past:Boolean(past)};
}
function countTables(){
  const C=counts(),R=state.data.report,year=R.year,both=(f,k)=>f(`${k}.남`)+f(`${k}.여`),last=C.was?[`${year-1}년 제출`]:[];
  const three=(k,sex='남여')=>[sex.includes('남')?C.now(`${k}.남`):'',sex.includes('여')?C.now(`${k}.여`):'',both(C.now,k),...(C.was?[both(C.was,k)]:[])];
  const add=(label,rows)=>[label,...rows[0].slice(1).map((_,i)=>rows.reduce((n,r)=>n+Number(r[i+1]||0),0))];
  const officers=Object.entries(FORM.OFFICERS).map(([n,sex])=>[n,...three(`제직.${n}`,sex)]);
  const ages=R.ages.map((r,i)=>{const k=`연령.${r.key}`;return[`${r.key}${i<19?GRADE(i):''} (${r.born.replace(' 이전',' 이하')})`,C.now(`${k}.전체.남`),C.now(`${k}.전체.여`),both(C.now,`${k}.전체`),C.now(`${k}.세례.남`),C.now(`${k}.세례.여`),both(C.now,`${k}.세례`),C.now(`${k}.원입.남`),C.now(`${k}.원입.여`),both(C.now,`${k}.원입`),...(C.was?[both(C.was,`${k}.전체`)]:[])]});
  const part=(a,b,label)=>[...ages.slice(a,b),add(label,ages.slice(a,b))];
  const adult=add('',ages.slice(13)),all=add('전체 교인수 총계',ages);
  const faith=Object.keys(FORM.FAITH_ROWS).map(n=>[n,...three(`신급.${n}`)]);
  return{C,total:all[3],baptized:all[6],
    officers:foldZero(table('제직',['구분','남','여','계',...last],[...officers,add('제직 총계',officers)])),
    ages:foldZero(table('교인수와 신급현황(만 나이)',['구분','전체 남','전체 여','전체 계','세례 남','세례 여','세례 계','원입 남','원입 여','원입 계',...last],
      [...part(0,7,'영유아 소계'),...part(7,13,'아동(초등) 소계'),...part(13,16,'중등 소계'),...part(16,19,'고등 소계'),...part(19,27,'청·장년·노년 소계'),['세례교인(중등 이상) 총계','','','',adult[4],adult[5],adult[6],'','','',...(C.was?['']:[])],all])),
    faith:table(`${year}년도 신급현황(한 해 세례·입교자만)`,['구분','남','여','계',...last],[...faith,add('합계',faith)])};
}
// ---- 총회 제출본(PDF) 불러오기 ----
async function readPdf(file){
  if(!pdfjs){pdfjs=await import('/church-pdf.min.mjs');pdfjs.GlobalWorkerOptions.workerSrc='/church-pdf.worker.min.mjs'}
  let doc;try{doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise}catch{throw new Error('PDF 파일을 열지 못했습니다. 총회 교세통계 출력 화면을 PDF로 저장한 파일인지 확인해 주세요.')}
  const pages=[];
  for(let n=1;n<=Math.min(doc.numPages,12);n++){const p=await doc.getPage(n),t=await p.getTextContent();pages.push({width:p.view[2]-p.view[0],items:t.items.filter(i=>i.str).map(i=>({str:i.str,x:i.transform[4],y:i.transform[5],w:i.width}))})}
  return FORM.parseAssemblyReport(pages);
}
function importCard(){
  const out=el('div',{class:'cst-import','aria-live':'polite'}),pick=el('input',{type:'file',accept:'application/pdf,.pdf','aria-label':'총회 교세통계 PDF 고르기'});
  pick.addEventListener('change',async()=>{
    const file=pick.files[0];if(!file)return;out.replaceChildren('PDF를 읽는 중입니다.');
    try{
      const r=await readPdf(file),S=r.summary,save=el('button',{type:'button',class:'cst-save'},`${r.year}년 총회 제출본으로 저장`);
      save.addEventListener('click',()=>storeSubmission(r,out));
      out.replaceChildren(el('p',{},el('strong',{},`${r.year}년 12월 31일 기준${r.submittedOn?` · ${r.submittedOn} 제출`:''}`)),
        el('p',{},`${r.columns.교회명||''} · 전체 교인 ${S.교인}명 · 세례교인 ${S.세례교인}명 · 수입 ${won(S.수입)}원 · 지출 ${won(S.지출)}원`),
        r.warnings.length?el('ul',{class:'cst-warn'},r.warnings.map(w=>el('li',{},`${w} 저장한 뒤 PDF와 대조해 주세요.`))):el('p',{class:'sla-note'},'읽은 숫자의 합이 PDF에 인쇄된 총계와 맞습니다.'),save);
    }catch(e){out.replaceChildren(el('p',{class:'cst-warn'},e.message))}
  });
  return el('details',{class:'sla-add cst-noprint'},el('summary',{},'총회에 낸 지난 교세통계 불러오기'),
    el('p',{class:'sla-note'},'총회 홈페이지에 로그인해 지난 교세통계의 출력 화면을 PDF로 저장한 뒤 그 파일을 고르세요. 저장하면 관리자만 보는 원장 문서에 보관되고, 다음 해 화면에 나란히 표시됩니다. PDF 파일 자체는 올라가지 않습니다.'),pick,out);
}
async function storeSubmission(r,out){
  if(state.busy)return;
  if(state.dirty&&!confirm('저장하지 않은 입력이 있습니다. 불러오면 사라집니다. 계속할까요?'))return;
  const back=state.year;state.busy=true;say('총회 제출본을 저장하는 중입니다.');
  try{
    state.year=String(r.year);const now=await call();
    if(now.submission&&!confirm(`${r.year}년 총회 제출본이 이미 있습니다. 이 파일로 바꿀까요?`)){say('');return}
    await call({method:'PUT',body:JSON.stringify({submission:{year:r.year,submittedOn:r.submittedOn,values:r.values,columns:r.columns},expect:now.input?{최종수정:now.input.최종수정}:null})});
    state.year=back;state.dirty=false;await load();say(`${r.year}년 총회 제출본을 저장했습니다. ${Number(back)===r.year+1?'아래 표와 입력칸에 지난해 값이 함께 표시됩니다.':`기준연도를 ${r.year+1}년으로 바꾸면 지난해 값으로 함께 표시됩니다.`}`,'ok');
  }catch(e){out.append(el('p',{class:'cst-warn'},e.message));say(e.message,'error')}finally{state.year=back;state.busy=false}
}
function guideCard(g,R){
  if(!g)return null;
  const day=864e5,now=Date.parse(new Date(Date.now()+9*3600e3).toISOString().slice(0,10)),open=Date.parse(g.opens),close=Date.parse(g.closes);
  const state=now<open?`입력 시작까지 ${(open-now)/day}일`:now<=close?`마감까지 ${(close-now)/day}일`:'입력 기간이 지났습니다';
  return el('details',{class:'sla-add cst-guide cst-noprint'},el('summary',{},`${R.year+1}년도 교세통계 입력 · ${state}`),
    el('p',{},`기준일 ${R.asOf} · 입력 기간 ${g.opens} ~ ${g.closes}(${g.presbytery} 마감 3월 말)`),
    el('p',{class:'sla-note'},`근거: ${g.source} · 문의: ${g.contact}. 교회 접속코드는 비밀번호와 같으니 이 화면의 메모에도 적지 마세요. 칸 이름과 순서는 총회 집계표(2025년 말 기준)와 같고, 일부 항목은 3년마다 입력해 올해 총회 화면에는 보이지 않을 수 있습니다.`));
}
function render(){
  const D=state.data,R=D.report,F=D.fields;tables=[];
  const thisYear=Number(new Date(Date.now()+9*3600e3).toISOString().slice(0,4));
  const year=el('select',{'aria-label':'기준연도'},[0,1,2,3].map(n=>thisYear-n).map(y=>el('option',{value:String(y),selected:String(y)===state.year},`${y}년 12월 31일 기준`)));
  year.addEventListener('change',()=>{if(state.dirty&&!confirm('저장하지 않은 입력이 있습니다. 그대로 다른 연도를 열까요?')){year.value=state.year;return}state.year=year.value;load()});
  const totals=D.ledgerTotals,need=R.incomplete,T=countTables(),sums=Object.fromEntries([...Object.keys(FORM.FINANCE),'총계'].map(k=>[k,el('p',{class:'cst-sum'})]));
  const SEXES=[['남','남'],['여','여']],group=(title,g)=>[el('p',{class:'sla-sub'},title),moneyGrid(FORM.FINANCE[g]),sums[g]];
  const legacy=['경상수입','경상지출','선교비','교육비','인건비','운영관리비','국내선교비','세계선교비'].map(n=>el('input',{type:'hidden',name:n,value:D.input?.[n]||''}));
  const schoolUsed=[D.detail,D.previousDetail].some(d=>Object.keys(d||{}).some(k=>k.startsWith('학교.')));
  const form=el('form',{class:'cst-form'},legacy,
    section(1,'교회 기본정보',fields('교회명','노회·시찰'),details(['지역구분','당회조직','자립구분','교회창립']),fields('교회주소','교회전화'),details(['사택전화','FAX','이메일','홈페이지'])),
    section(2,'교역자와 제직',fields('담임목사'),details(['담임연락처','담임구분']),inputTable('교역자 수(담임교역자는 빼고 입력)',FORM.CLERGY.map(n=>[n,`교역자.${n}`]),SEXES,'명'),T.officers),
    section(3,'교인수와 신급현황',
      el('p',{class:'cst-ref'},T.C.own?`${D.submission.제출일||`${R.year+1}년`}에 총회에 제출한 숫자입니다.`:'교인명부에서 센 숫자입니다. 성별과 생년월일이 있는 교인만 나이 표에 들어갑니다.'),
      !T.C.own&&R.noHousehold?el('p',{class:'sla-note'},`세대주가 비어 있는 ${R.noHousehold}명은 세대 수에 들어 있지 않습니다.`):null,T.ages),
    section(4,`${R.year}년도 신급현황`,T.faith),
    section(5,`${R.year}년도 교인현황`,T.C.own?null:el('p',{class:'sla-note'},`교인명부의 ${R.year}년 등록일 기준 새 등록: 남 ${R.newly.등록.남}명, 여 ${R.newly.등록.여}명. 초신자와 타 교인을 나누어 입력하세요.`),inputTable('교인현황',FORM.PRESENCE.map(n=>[`${n} 수`,`현황.${n}`]),SEXES,'명'),el('div',{class:'sla-grid'},field('현황.평균출석',{detail:true,label:'주일장년예배 평균 출석 인원'}))),
    section(6,'교회학교',Object.keys(R.school).length&&!T.C.own?table('명부의 교회학교 항목(참고)',['부서','인원'],Object.entries(R.school)):null,
      el('details',{class:'cst-more',open:schoolUsed},el('summary',{},'부서별 설치 여부와 교사 수'),el('p',{class:'sla-note'},'표시하지 않은 부서는 「없음」입니다.'),inputTable('교회학교',FORM.SCHOOLS.map(n=>[n,`학교.${n}`]),[['설치','설치'],['남','교사 남'],['여','교사 여']]))),
    section(7,'결산내역',
      el('p',{class:'sla-sub'},'총회가 해마다 받는 값'),fields(...F.totals),sums.총계,
      totals?el('p',{class:'cst-ref'},`수입지출 원장의 ${R.year}년 거래 합계: 수입 ${won(totals.수입)}원, 지출 ${won(totals.지출)}원 (${totals.건수}건) `,totals.건수?el('button',{type:'button',class:'cst-prev cst-noprint',onclick:()=>{form.elements['수입 결산액'].value=won(totals.수입);form.elements['지출 결산액'].value=won(totals.지출);state.dirty=true}},'이 합계 넣기'):null):null,
      el('p',{class:'sla-note'},'세부 항목은 노회 안내에 따라 입력합니다. 세부 항목을 넣으면 위 결산액이 자동으로 맞춰집니다.'),
      group('경상 수입','경상수입'),group('경상 지출','경상지출'),group('자본 수입','자본수입'),group('자본 지출','자본지출'),el('p',{class:'sla-sub'},'예산과 지원'),moneyGrid(FORM.FINANCE_EXTRA)),
    section(8,'개척교회와 교회부동산',inputTable('교회 부동산(㎡)',FORM.ESTATE.map(n=>[n,`부동산.${n}`]),[['기초','기초면적'],['연','연면적']],'㎡'),fields('개척교회·부동산')),
    section(9,'국내선교비 지원현황',fields('국내선교비 내역')),
    section(10,'세계선교비 지원현황',fields('세계선교비 내역')),
    section(0,'메모(총회 서식에 없음)',fields('부목사 현황','교회학교 현황','메모')),
    el('div',{class:'sla-actions cst-noprint'},el('button',{type:'submit'},`${R.year}년 입력값 저장`)));
  wireSums(form,sums);wireParts(form);
  form.addEventListener('submit',async ev=>{ev.preventDefault();if(state.busy)return;state.busy=true;say('저장하는 중입니다.');
    try{const all=[...new FormData(form)];state.data=await saveInput(Object.fromEntries(all.filter(([k])=>!k.startsWith('d:'))),D.input,Object.fromEntries(all.filter(([k,v])=>k.startsWith('d:')&&v!=='').map(([k,v])=>[k.slice(2),v])));state.dirty=false;render();say('저장했습니다. 원장 문서의 「교세통계」 탭에 기록되었습니다.','ok')}
    catch(e){say(e.message,'error')}finally{state.busy=false}});
  // 빈 안내(null)가 글자로 찍히지 않게 거른다.
  body.replaceChildren(...[
    el('div',{class:'cst-bar cst-noprint'},year,el('button',{type:'button',onclick:()=>window.print()},'인쇄 · PDF'),el('button',{type:'button',onclick:()=>download(form)},'엑셀용 내려받기'),el('a',{href:PCK,target:'_blank',rel:'noopener'},'총회 교세통계 열기')),
    el('p',{class:'cst-printonly'},`에코디교회 교세통계 · ${R.asOf} 기준`),
    el('dl',{class:'cst-kpi'},(T.C.own?[['전체 교인',`${T.total}명`],['세례교인 계',`${T.baptized}명`],['교인 세대',`${T.C.now('세대수')}세대`]]:[['전체 교인(재적)',`${R.total}명`],['세례교인 계',`${R.baptized}명`],['교인 세대',`${R.households}세대`],['휴면(재적에서 제외)',`${R.dormant}명`]]).map(([k,v])=>el('div',{},el('dt',{},k),el('dd',{},v)))),
    need.length&&!D.submission?el('details',{class:'sla-add cst-need cst-noprint'},el('summary',{},`명부에서 채울 교인 ${need.length}명`),el('p',{},'아래 항목이 비어 있으면 일부 표에서 빠집니다. ',el('a',{href:'/ekodichurch/my/?tab=site&admin=roster',target:'_top'},'교인명부'),'에서 입력하면 바로 반영됩니다.'),el('ul',{},need.map(p=>el('li',{},el('strong',{},p.이름),` ${p.항목.join(' · ')}`)))):null,
    guideCard(D.guide,R),form,importCard(),
    el('details',{class:'sla-add cst-noprint'},el('summary',{},'총회 입력 순서'),el('ol',{},['총회 홈페이지(pck.or.kr) → 「교세 통계 작성」','교회찾기로 교회를 고르고, 총회 우편물에 적힌 접속코드로 로그인','이 화면의 번호 순서대로 숫자를 옮겨 적기. 「다음」을 누르면 저장되고, 입력 기간 안에는 다시 고칠 수 있습니다','「최종 제출」을 누르면 더 고칠 수 없습니다. 누르기 전에 이 화면과 한 번 더 대조하고, 제출 뒤 수정은 소속 노회에 문의합니다'].map(t=>el('li',{},t)))),
    el('p',{class:'sla-note cst-noprint'},'교인 수는 저장할 때가 아니라 볼 때마다 지금 명부로 다시 셉니다. 총회에 제출한 숫자는 인쇄하거나 내려받아 보관해 주세요.')].filter(Boolean));
}
function download(form){
  // 셀이 수식으로 실행되지 않게 앞에 작은따옴표를 붙인다.
  const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s=`'${s}`;return `"${s.replace(/"/g,'""')}"`};
  const D=state.data,fd=new FormData(form),lines=[[`에코디교회 교세통계`,`${D.report.asOf} 기준`],[],['항목','값']];
  for(const [name,v] of fd)if(v!=='')lines.push([name.replace(/^d:/,'').replaceAll('.',' '),D.money.includes(name)||name.startsWith('d:재정.')?String(v).replace(/,/g,''):v]);
  const T=D.submission?.값;lines.push(['전체 교인',T?Object.entries(T).reduce((n,[k,v])=>/^연령\..+\.전체\./.test(k)?n+Number(v):n,0):D.report.total],['교인 세대',T?Number(T.세대수||0):D.report.households]);
  for(const [title,head,rows] of tables)lines.push([],[title],head,...rows);
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(l=>l.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=el('a',{href:url,download:`에코디교회_교세통계_${D.report.year}.csv`});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
window.addEventListener('beforeunload',e=>{if(state.dirty)e.preventDefault()});
const css=`.cst-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 10px;scroll-margin-top:8px}.cst-tabs button{font:inherit;font-size:.88rem;font-weight:700;padding:7px 13px;border:1px solid #cfd8d1;border-radius:999px;background:#fff;color:#33453b;cursor:pointer}.cst-tabs button[aria-selected=true]{background:#1d4d3c;border-color:#1d4d3c;color:#fff}@media screen{.cst-section.off,.cst-table.fold tr.zero{display:none}.cst-form .cst-section{border:1px solid #dfe6e0;border-radius:12px;background:#fff;padding:14px 16px;margin-top:10px}}.cst-form .sla-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.cst-form .sla-actions button:disabled{opacity:.4;cursor:default}.cst-form .sla-actions button[type=submit]{margin-left:auto;font-weight:700}.cst-was{color:#5b6875;font-size:.78rem}.cst-sum{margin:4px 0;font-size:.88rem;font-weight:700}.cst-table td input:not([type=checkbox]){font:inherit;width:100%;min-width:34px;box-sizing:border-box;padding:4px;border:1px solid #c9ced6;border-radius:5px;text-align:right;background:#fff}.cst-table td input[type=checkbox]{width:18px;height:18px}.cst-more summary{cursor:pointer;font-weight:600}.cst-import p{margin:4px 0;font-size:.9rem}.cst-warn{color:#b42318;font-size:.88rem}.cst-save{font:inherit;font-size:.9rem;padding:7px 14px;border:1px solid #1f4f8f;border-radius:8px;background:#1f4f8f;color:#fff;cursor:pointer}.sla-field select{font:inherit;width:100%;box-sizing:border-box;padding:6px 7px;border:1px solid #c9ced6;border-radius:6px;background:#fff}.sla-grid+.sla-grid{margin-top:8px}.sla-status{margin:4px 0;font-size:.9rem;color:#52606d}.sla-status[data-kind=error]{color:#b42318}.sla-status[data-kind=ok]{color:#1b7a3d}.sla-note{font-size:.84rem;color:#5b6875}.cst-bar{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.cst-bar select,.cst-bar button,.cst-bar a,.sla-actions button{font:inherit;font-size:.9rem;padding:6px 12px;border:1px solid #c9ced6;border-radius:8px;background:#fff;color:#1f2933;text-decoration:none;cursor:pointer}.sla-actions button[type=submit]{background:#1f4f8f;border-color:#1f4f8f;color:#fff}.sla-add{margin:8px 0;border:1px solid #e1e5ea;border-radius:10px;padding:6px 10px}.sla-add summary{cursor:pointer;font-weight:600}.cst-need{border-color:#efc98a;background:#fffaf0}.cst-need p{margin:4px 0;font-size:.88rem}.cst-need ul{margin:4px 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.88rem}.cst-section{border-top:2px solid #1d4d3c;padding:8px 0 12px;margin-top:12px}.cst-section h2{font-size:1.1rem;margin:0 0 10px}.sla-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.sla-field{display:flex;flex-direction:column;gap:2px;font-size:.86rem;min-width:0}.sla-field input,.sla-field textarea{font:inherit;width:100%;box-sizing:border-box;padding:6px 7px;border:1px solid #c9ced6;border-radius:6px;background:#fff}.sla-field textarea{resize:vertical}.cst-wide{grid-column:1/-1}.cst-prev{align-self:flex-start;font:inherit;font-size:.78rem;border:0;background:none;color:#1f4f8f;padding:0;cursor:pointer;text-decoration:underline}.cst-kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0}.cst-kpi div{border:1px solid #dfe6e0;border-radius:12px;padding:10px 14px;background:#fff}.cst-kpi dt{font-size:.8rem;color:#5b6875}.cst-kpi dd{margin:0;font-size:1.35rem;font-weight:800;color:#1d4d3c}.sla-sub{margin:8px 0 4px;font-size:.85rem;font-weight:700;color:#52606d}.cst-guide{border-color:#b9cdbd;background:#eef4f1}.cst-guide p{margin:3px 0;font-size:.88rem}.cst-ref{font-size:.88rem;margin:4px 0 8px}.cst-table{margin:8px 0}.cst-table table{width:100%;border-collapse:collapse;font-size:.86rem;font-variant-numeric:tabular-nums}.cst-table caption{text-align:left;font-weight:700;padding:4px 0}.cst-table th,.cst-table td{border:1px solid #dde2e8;padding:4px 6px;text-align:left;background:#fff;word-break:keep-all}.cst-table thead th{background:#eef4f1}.cst-table .num{text-align:right}.cst-table .total th,.cst-table .total td{font-weight:700;background:#f6f8fa}.cst-printonly{display:none}@media(max-width:640px){.cst-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.sla-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cst-table table{font-size:.72rem}.cst-table th,.cst-table td{padding:3px 2px}}@media print{.cst-noprint,.sla-status,.cst-prev,.accounting-title-row p,header,footer{display:none!important}.cst-printonly{display:block;font-weight:700}.cst-section{margin-top:6px;padding:4px 0}.sla-field textarea{resize:none;height:1.9em}.cst-table table{font-size:.74rem}.cst-table th,.cst-table td{padding:2px 5px}.cst-table tr{break-inside:avoid}.sla-field input,.sla-field textarea{border:0;border-bottom:1px solid #999;border-radius:0}.sla-field ::placeholder{color:transparent}}`;
document.head.append(el('style',{'data-church-statistics-style':''},css));
load();
})();
