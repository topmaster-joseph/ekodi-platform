(()=>{
'use strict';
// 에코디교회 교세통계(CHURCH-STATISTICS-001): 총회 입력 순서대로 자동 집계 + 직접 입력 + 인쇄·내려받기.
const API='/storage/api/control/storage/google/sheet-ledger/roster/ekodichurch/statistics';
const SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token';
const PCK='https://www.pck.or.kr/';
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
async function saveInput(values,before){
  const init={method:'PUT',keepalive:true,body:JSON.stringify({values,expect:before?{최종수정:before.최종수정}:null})};
  const stored=async()=>{const d=await call();return d.input&&d.input.최종수정!==before?.최종수정&&Object.entries(values).every(([k,v])=>plain(v)===plain(d.input[k]))?d:null};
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
  try{state.data=await call();state.year=String(state.data.report.year);state.dirty=false;render();say(`교인명부와 동기화됨 · ${new Date(state.data.syncedAt).toLocaleString('ko-KR')}`,'ok')}
  catch(e){say(e.message,'error');if(e.status===401)body.replaceChildren(el('a',{href:loginUrl},'다시 로그인'))}
}
function table(title,head,rows){
  tables.push([title,head,rows]);
  return el('div',{class:'cst-table'},el('table',{},el('caption',{},title),el('thead',{},el('tr',{},head.map((h,i)=>el('th',{scope:'col',class:i?'num':null},h)))),
    el('tbody',{},rows.map(r=>el('tr',{class:r[0]==='계'?'total':null},r.map((c,i)=>i?el('td',{class:'num'},String(c).replace('~','~\u200b')):el('th',{scope:'row'},c)))))));
}
const LONG=new Set(['부목사 현황','교회학교 현황','개척교회·부동산','국내선교비 내역','세계선교비 내역','메모','교회주소']);
const HINT={'노회·시찰':'예: ○○노회 ○○시찰','부목사 현황':'이름 · 부임일 등. 없으면 「없음」','교회학교 현황':'부서별 교사 수 등 명부에 없는 내용','개척교회·부동산':'토지·건물 소유 또는 임대, 면적 등. 없으면 「없음」','국내선교비 내역':'지원 대상 · 연간 금액','세계선교비 내역':'지원 대상 · 연간 금액'};
function field(name){
  const D=state.data,money=D.money.includes(name),v=D.input?.[name]??'',before=D.previous?.[name]||'';
  const input=LONG.has(name)?el('textarea',{name,rows:'2',maxlength:'300',placeholder:HINT[name]},v):el('input',{name,value:money?won(v):v,inputmode:money?'numeric':null,placeholder:HINT[name],autocomplete:'off'});
  input.addEventListener('input',()=>{state.dirty=true});
  if(money)input.addEventListener('blur',()=>{const d=input.value.replace(/[,\s원₩]/g,'');if(/^\d+$/.test(d))input.value=won(d)});
  return el('label',{class:'sla-field'+(LONG.has(name)?' cst-wide':'')},el('span',{},name+(money?' (원)':'')),input,
    !v&&before?el('button',{type:'button',class:'cst-prev',onclick:()=>{input.value=money?won(before):before;state.dirty=true}},'지난해 값 넣기'):null);
}
const fields=(...names)=>el('div',{class:'sla-grid'},names.map(field));
const section=(n,title,...kids)=>el('section',{class:'cst-section'},el('h2',{},n?`${n}. ${title}`:title),...kids);
function guideCard(g,R){
  if(!g)return null;
  const day=864e5,now=Date.parse(new Date(Date.now()+9*3600e3).toISOString().slice(0,10)),open=Date.parse(g.opens),close=Date.parse(g.closes);
  const state=now<open?`입력 시작까지 ${(open-now)/day}일`:now<=close?`마감까지 ${(close-now)/day}일`:'입력 기간이 지났습니다';
  return el('div',{class:'sla-add cst-guide cst-noprint'},el('strong',{},`${R.year+1}년도 교세통계 입력 · ${state}`),
    el('p',{},`기준일 ${R.asOf} · 입력 기간 ${g.opens} ~ ${g.closes}(${g.presbytery} 마감 3월 말)`),
    el('p',{class:'sla-note'},`근거: ${g.source} · 문의: ${g.contact}. 교회 접속코드는 비밀번호와 같으니 이 화면의 메모에도 적지 마세요.`));
}
function render(){
  const D=state.data,R=D.report,F=D.fields;tables=[];
  const thisYear=Number(new Date(Date.now()+9*3600e3).toISOString().slice(0,4));
  const year=el('select',{'aria-label':'기준연도'},[0,1,2,3].map(n=>thisYear-n).map(y=>el('option',{value:String(y),selected:String(y)===state.year},`${y}년 12월 31일 기준`)));
  year.addEventListener('change',()=>{if(state.dirty&&!confirm('저장하지 않은 입력이 있습니다. 그대로 다른 연도를 열까요?')){year.value=state.year;return}state.year=year.value;load()});
  const total=(rows,keys)=>['계',...keys.map(f=>rows.reduce((n,r)=>n+f(r),0))];
  const officeRows=Object.entries(R.offices).map(([k,o])=>[k,o.시무.남,o.시무.여,o['은퇴·기타'].남,o['은퇴·기타'].여,sum(o.시무)+sum(o['은퇴·기타'])]);
  const col=[r=>r.원입.남,r=>r.원입.여,r=>r.세례.남,r=>r.세례.여,r=>r.전체.남,r=>r.전체.여,r=>sum(r.전체)];
  const faithRows=Object.entries(R.faith).filter(([k,c])=>k!=='미입력'||c.계).map(([k,c])=>[k,c.남,c.여,c.미입력,c.계]);
  const totals=D.ledgerTotals;
  const need=R.incomplete;
  const form=el('form',{class:'cst-form'},
    section(1,'기본정보',fields(...F.basic)),
    section(2,'교역자와 제직',table('직분별(성별·시무구분을 입력한 교인)',['구분','시무 남','시무 여','은퇴·기타 남','은퇴·기타 여','계'],[...officeRows,['계',...[1,2,3,4,5].map(i=>officeRows.reduce((n,r)=>n+r[i],0))]])),
    section(3,'부목사 등록',fields('부목사 현황')),
    section(4,'교인수와 신급현황',
      el('dl',{class:'cst-kpi'},[['전체 교인(재적)',`${R.total}명`],['세례교인 계',`${R.baptized}명`],['교인 세대',`${R.households}세대`],['휴면(재적에서 제외)',`${R.dormant}명`]].map(([k,v])=>el('div',{},el('dt',{},k),el('dd',{},v)))),
      R.noHousehold?el('p',{class:'sla-note'},`세대주가 비어 있는 ${R.noHousehold}명은 세대 수에 들어 있지 않습니다.`):null,
      table('신급별',['구분','남','여','성별 미입력','계'],faithRows),
      table('연령별(성별·생년월일을 입력한 교인)',['나이','출생연도','원입 남','원입 여','세례 남','세례 여','전체 남','전체 여','계'],[...R.ages.map(r=>[r.key,r.born,...col.map(f=>f(r))]),['계','',...total(R.ages,col).slice(1)]]),
      table(`${R.year}년 새로 등록·세례(등록일·신급일 기준)`,['구분','남','여','계'],Object.entries(R.newly).map(([k,p])=>[k==='등록'?'새 등록':k,p.남,p.여,sum(p)]))),
    section(5,'교회학교',Object.keys(R.school).length?table('부서별(명부의 교회학교 항목)',['부서','인원'],Object.entries(R.school)):el('p',{class:'sla-note'},'교인명부에 교회학교 부서가 입력된 교인이 없습니다.'),fields('교회학교 현황')),
    section(6,'결산내역',
      el('p',{class:'sla-sub'},'총회가 해마다 받는 값'),fields(...F.totals),
      totals?el('p',{class:'cst-ref'},`수입지출 원장의 ${R.year}년 거래 합계: 수입 ${won(totals.수입)}원, 지출 ${won(totals.지출)}원 (${totals.건수}건) `,totals.건수?el('button',{type:'button',class:'cst-prev cst-noprint',onclick:()=>{form.elements['수입 결산액'].value=won(totals.수입);form.elements['지출 결산액'].value=won(totals.지출);state.dirty=true}},'이 합계 넣기'):null):null,
      el('p',{class:'sla-sub'},'세부 결산 · 노회 안내에 따라 입력'),
      fields(...F.settlement)),
    section(7,'개척교회와 교회부동산',fields('개척교회·부동산')),
    section(8,'국내선교비 지원현황',fields('국내선교비','국내선교비 내역')),
    section(9,'세계선교비',fields('세계선교비','세계선교비 내역')),
    section(0,'메모',fields('메모')),
    el('div',{class:'sla-actions cst-noprint'},el('button',{type:'submit'},`${R.year}년 입력값 저장`)));
  form.addEventListener('submit',async ev=>{ev.preventDefault();if(state.busy)return;state.busy=true;say('저장하는 중입니다.');
    try{state.data=await saveInput(Object.fromEntries(new FormData(form)),D.input);state.dirty=false;render();say('저장했습니다. 원장 문서의 「교세통계」 탭에 기록되었습니다.','ok')}
    catch(e){say(e.message,'error')}finally{state.busy=false}});
  body.replaceChildren(
    el('div',{class:'cst-bar cst-noprint'},year,el('button',{type:'button',onclick:()=>window.print()},'인쇄 · PDF'),el('button',{type:'button',onclick:()=>download(form)},'엑셀용 내려받기'),el('a',{href:PCK,target:'_blank',rel:'noopener'},'총회 홈페이지 열기')),
    el('p',{class:'cst-printonly'},`에코디교회 교세통계 · ${R.asOf} 기준`),
    need.length?el('details',{class:'sla-add cst-need cst-noprint',open:true},el('summary',{},`명부에서 채울 교인 ${need.length}명`),el('p',{},'아래 항목이 비어 있으면 일부 표에서 빠집니다. 「교인명부」에서 입력하면 바로 반영됩니다.'),el('ul',{},need.map(p=>el('li',{},el('strong',{},p.이름),` ${p.항목.join(' · ')}`)))):null,
    guideCard(D.guide,R),
    D.verifiedForm?null:el('p',{class:'sla-note cst-noprint'},'부문 순서와 연령 구간은 총회 공개 자료를 따랐습니다. 총회 입력 서식의 세부 칸과는 아직 대조하지 않았고, 일부 항목은 3년 주기 입력이라 총회 화면에 보이지 않을 수 있습니다.'),
    form,
    el('details',{class:'sla-add cst-noprint'},el('summary',{},'총회 입력 순서'),el('ol',{},['총회 홈페이지(pck.or.kr) → 「교세 통계 작성」','교회찾기로 교회를 고르고, 총회 우편물에 적힌 접속코드로 로그인','이 화면의 번호 순서대로 숫자를 옮겨 적기. 「다음」을 누르면 저장되고, 입력 기간 안에는 다시 고칠 수 있습니다','「최종 제출」을 누르면 더 고칠 수 없습니다. 누르기 전에 이 화면과 한 번 더 대조하고, 제출 뒤 수정은 소속 노회에 문의합니다'].map(t=>el('li',{},t)))),
    el('p',{class:'sla-note cst-noprint'},'교인 수는 저장할 때가 아니라 볼 때마다 지금 명부로 다시 셉니다. 총회에 제출한 숫자는 인쇄하거나 내려받아 보관해 주세요.'));
}
function download(form){
  // 셀이 수식으로 실행되지 않게 앞에 작은따옴표를 붙인다.
  const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s=`'${s}`;return `"${s.replace(/"/g,'""')}"`};
  const D=state.data,fd=new FormData(form),lines=[[`에코디교회 교세통계`,`${D.report.asOf} 기준`],[],['항목','값']];
  for(const [name,v] of fd)lines.push([name,D.money.includes(name)?String(v).replace(/,/g,''):v]);
  lines.push(['전체 교인',D.report.total],['세례교인 계',D.report.baptized],['교인 세대',D.report.households]);
  for(const [title,head,rows] of tables)lines.push([],[title],head,...rows);
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(l=>l.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=el('a',{href:url,download:`에코디교회_교세통계_${D.report.year}.csv`});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
window.addEventListener('beforeunload',e=>{if(state.dirty)e.preventDefault()});
const css=`.sla-status{margin:4px 0;font-size:.9rem;color:#52606d}.sla-status[data-kind=error]{color:#b42318}.sla-status[data-kind=ok]{color:#1b7a3d}.sla-note{font-size:.84rem;color:#5b6875}.cst-bar{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.cst-bar select,.cst-bar button,.cst-bar a,.sla-actions button{font:inherit;font-size:.9rem;padding:6px 12px;border:1px solid #c9ced6;border-radius:8px;background:#fff;color:#1f2933;text-decoration:none;cursor:pointer}.sla-actions button[type=submit]{background:#1f4f8f;border-color:#1f4f8f;color:#fff}.sla-add{margin:8px 0;border:1px solid #e1e5ea;border-radius:10px;padding:6px 10px}.sla-add summary{cursor:pointer;font-weight:600}.cst-need{border-color:#efc98a;background:#fffaf0}.cst-need p{margin:4px 0;font-size:.88rem}.cst-need ul{margin:4px 0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.88rem}.cst-section{border-top:2px solid #1d4d3c;padding:8px 0 12px;margin-top:12px}.cst-section h2{font-size:1.05rem;margin:0 0 6px}.sla-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px 10px}.sla-field{display:flex;flex-direction:column;gap:2px;font-size:.86rem;min-width:0}.sla-field input,.sla-field textarea{font:inherit;width:100%;box-sizing:border-box;padding:6px 7px;border:1px solid #c9ced6;border-radius:6px;background:#fff}.sla-field textarea{resize:vertical}.cst-wide{grid-column:1/-1}.cst-prev{align-self:flex-start;font:inherit;font-size:.78rem;border:0;background:none;color:#1f4f8f;padding:0;cursor:pointer;text-decoration:underline}.cst-kpi{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:4px 0}.cst-kpi div{border:1px solid #e1e5ea;border-radius:8px;padding:6px 8px;background:#fff}.cst-kpi dt{font-size:.8rem;color:#5b6875}.cst-kpi dd{margin:0;font-weight:700}.sla-sub{margin:8px 0 4px;font-size:.85rem;font-weight:700;color:#52606d}.cst-guide{border-color:#b9cdbd;background:#eef4f1}.cst-guide p{margin:3px 0;font-size:.88rem}.cst-ref{font-size:.88rem;margin:4px 0 8px}.cst-table{margin:8px 0}.cst-table table{width:100%;border-collapse:collapse;font-size:.86rem;font-variant-numeric:tabular-nums}.cst-table caption{text-align:left;font-weight:700;padding:4px 0}.cst-table th,.cst-table td{border:1px solid #dde2e8;padding:4px 6px;text-align:left;background:#fff;word-break:keep-all}.cst-table thead th{background:#eef4f1}.cst-table .num{text-align:right}.cst-table .total th,.cst-table .total td{font-weight:700;background:#f6f8fa}.cst-printonly{display:none}@media(max-width:640px){.cst-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.sla-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cst-table table{font-size:.72rem}.cst-table th,.cst-table td{padding:3px 2px}}@media print{.cst-noprint,.sla-status,.cst-prev,.accounting-title-row p,header,footer{display:none!important}.cst-printonly{display:block;font-weight:700}.cst-section{margin-top:6px;padding:4px 0}.sla-field textarea{resize:none;height:1.9em}.cst-table table{font-size:.74rem}.cst-table th,.cst-table td{padding:2px 5px}.cst-table tr{break-inside:avoid}.sla-field input,.sla-field textarea{border:0;border-bottom:1px solid #999;border-radius:0}.sla-field ::placeholder{color:transparent}}`;
document.head.append(el('style',{'data-church-statistics-style':''},css));
load();
})();
