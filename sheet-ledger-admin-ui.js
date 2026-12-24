(()=>{
'use strict';
// 원장 관리(사이트 관리자): 구글시트 원장을 웹에서 등록·수정·삭제한다. 저장하면 시트에 바로 쓰이고, 시트에서 고친 내용은 다시 불러오면 보인다.
const API='/storage/api/control/storage/google/sheet-ledger';
const SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token';
const roots=[...document.querySelectorAll('[data-sheet-ledger-admin]')];
if(!roots.length)return;
function token(){
  try{const raw=localStorage.getItem(SESSION_KEY);if(!raw)return'';const v=JSON.parse(raw),s=v?.currentSession||v?.session||v;const a=String(s?.access_token||''),e=Number(s?.expires_at||0);return a&&(!e||e>Math.floor(Date.now()/1000)+30)?a:''}catch{return''}
}
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':v)}for(const k of kids)if(k!=null)n.append(k instanceof Node?k:document.createTextNode(String(k)));return n};
const won=v=>/^\d+$/.test(String(v||''))?Number(v).toLocaleString('ko-KR'):v;
function mount(root){
  const key=root.dataset.sheetLedgerAdmin;
  const optional=root.hasAttribute('data-sheet-ledger-optional');
  const loginUrl=`/auth/?return_to=${encodeURIComponent(location.href)}`;
  let state={ledger:null,rows:[],editing:null,busy:false,filter:'',care:null,statistics:null,openRow:null,tab:'care',careEditing:'',view:'',year:'',statOpen:false};
  const yearQuery=()=>state.year?`?year=${state.year}`:'';
  const msg=el('p',{class:'sla-status',role:'status','aria-live':'polite'});
  const body=el('div',{class:'sla-body'});
  root.replaceChildren(msg,body);
  const say=(text,kind='')=>{msg.textContent=text;msg.dataset.kind=kind};
  async function call(path,init={}){
    const t=token();if(!t)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});
    const r=await fetch(API+path,{...init,cache:'no-store',headers:{authorization:`Bearer ${t}`,'content-type':'application/json',...(init.headers||{})}});
    const d=await r.json().catch(()=>({}));
    if(!r.ok||!d.ok)throw Object.assign(new Error(d.error||`요청 실패(${r.status})`),{status:r.status,code:d.code});
    return d;
  }
  function apply(d,quiet){state.ledger=d.ledger;state.rows=d.rows||[];state.care=d.care||null;state.statistics=d.statistics||null;state.careEditing='';state.editing=null;render();if(!quiet)say(`원장과 동기화됨 · ${new Date(d.syncedAt||Date.now()).toLocaleString('ko-KR')} · ${state.rows.length}건`,'ok')}
  async function load(){
    if(!token()){if(optional){root.hidden=true;return}body.replaceChildren(el('p',{},'이 원장은 사이트 관리자만 볼 수 있습니다. ',el('a',{href:loginUrl},'로그인')));say('');return}
    say('원장을 불러오는 중입니다.');
    try{apply(await call(`/${key}${yearQuery()}`));root.hidden=false}
    catch(e){if(optional&&(e.status===401||e.status===403)){root.hidden=true;return}root.hidden=false;say(e.message,'error');if(e.status===401)body.replaceChildren(el('a',{href:loginUrl},'다시 로그인'))}
  }
  function field(col,value){
    const L=state.ledger,choices=L.choices[col];
    const id=`sla-${key.replace('/','-')}-${col}`;
    let input;
    if(choices&&L.required.includes(col)){input=el('select',{id,name:col},...choices.map(c=>el('option',{value:c,selected:c===value},c)))}
    else{input=el('input',{id,name:col,value:value||'',inputmode:L.numeric.includes(col)?'numeric':null,placeholder:L.dates.includes(col)?'2026-12-20':(choices?choices.join('·'):''),list:choices?`${id}-list`:null,autocomplete:'off'})}
    return el('label',{class:'sla-field'},el('span',{},col+(L.required.includes(col)?' *':'')),input,choices&&!L.required.includes(col)?el('datalist',{id:`${id}-list`},...choices.map(c=>el('option',{value:c}))):null);
  }
  function form(row){
    const L=state.ledger,values=row?.values||{};
    const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
    const init=row?values:Object.fromEntries(L.columns.map(c=>[c,L.dates[0]===c?today:'']));
    const f=el('form',{class:'sla-form'},el('div',{class:'sla-grid'},...L.columns.map(c=>field(c,init[c]))));
    if(L.maskColumn)f.append(el('label',{class:'sla-check'},el('input',{type:'checkbox',name:'__mask',checked:!row}),`개인 후원자면 이름 가운데 글자 가리기(공개원장 규칙)`));
    f.append(el('div',{class:'sla-actions'},el('button',{type:'submit'},row?'수정 저장':'원장에 등록'),row?el('button',{type:'button',onclick:()=>{state.editing=null;render()}},'취소'):null));
    f.addEventListener('submit',async ev=>{
      ev.preventDefault();if(state.busy)return;state.busy=true;
      const fd=new FormData(f),vals={};for(const c of L.columns)vals[c]=String(fd.get(c)||'');
      say('원장에 저장하는 중입니다.');
      try{apply(await call(row?`/${key}/rows/${row.row}`:`/${key}/rows`,{method:row?'PUT':'POST',body:JSON.stringify({values:vals,expect:row?.values,maskName:fd.get('__mask')==='on'})}));say(row?'수정했습니다. 원장 문서에도 반영되었습니다.':'등록했습니다. 원장 문서에도 반영되었습니다.','ok')}
      catch(e){say(e.message,'error');if(e.code==='SHEET_LEDGER_CONFLICT')load()}
      finally{state.busy=false}
    });
    return f;
  }
  async function remove(row){
    const label=Object.values(row.values).filter(Boolean).slice(0,4).join(' · ');
    if(!confirm(`원장 ${row.row}행을 삭제합니다.\n${label}\n\n원장 문서(구글시트)에서도 지워집니다. 시트의 '버전 기록'에서 되돌릴 수 있습니다.`))return;
    say('삭제하는 중입니다.');
    try{apply(await call(`/${key}/rows/${row.row}`,{method:'DELETE',body:JSON.stringify({expect:row.values})}));say('삭제했습니다. 원장 문서에서도 지워졌습니다.','ok')}
    catch(e){say(e.message,'error');if(e.code==='SHEET_LEDGER_CONFLICT')load()}
  }
  function render(){
    const L=state.ledger;if(!L)return;
    if(state.care||L.stats?.length)return renderChurch();
    const q=state.filter.trim();
    const rows=q?state.rows.filter(r=>Object.values(r.values).some(v=>String(v).includes(q))):state.rows;
    const head=el('div',{class:'sla-head'},el('h2',{},L.title),el('div',{class:'sla-links'},el('a',{href:L.sheetUrl,target:'_blank',rel:'noopener'},'원장 문서 열기'),el('button',{type:'button',onclick:load},'다시 불러오기')));
    const search=el('input',{type:'search',class:'sla-search',placeholder:'검색',value:state.filter,'aria-label':'원장 검색'});
    search.addEventListener('input',()=>{state.filter=search.value;const pos=search.selectionStart;render();const s=body.querySelector('.sla-search');s?.focus();s?.setSelectionRange(pos,pos)});
    const table=el('table',{class:'sla-table'},el('thead',{},el('tr',{},el('th',{},'행'),...L.columns.map(c=>el('th',{class:L.numeric.includes(c)?'num':null},c)),el('th',{},'관리'))));
    const tb=el('tbody');
    if(!rows.length)tb.append(el('tr',{},el('td',{colspan:String(L.columns.length+2),class:'empty'},'원장에 입력된 자료가 없습니다.')));
    for(const r of rows){
      if(state.editing===r.row){tb.append(el('tr',{class:'sla-editing'},el('td',{colspan:String(L.columns.length+2)},form(r))));continue}
      tb.append(el('tr',{},el('td',{'data-l':'행'},String(r.row)),...L.columns.map(c=>el('td',{'data-l':c,class:L.numeric.includes(c)?'num':null},L.numeric.includes(c)?won(r.values[c]):r.values[c])),el('td',{class:'sla-row-actions'},el('button',{type:'button',onclick:()=>{state.editing=r.row;render()}},'수정'),el('button',{type:'button',class:'danger',onclick:()=>remove(r)},'삭제'))));
    }
    table.append(tb);
    body.replaceChildren(head,el('details',{class:'sla-add'},el('summary',{},'+ 새 항목 등록'),form(null)),search,el('div',{class:'sla-table-wrap'},table),el('p',{class:'sla-note'},L.visibility==='public'?'이 원장은 회계공지에 공개됩니다(최대 1분 뒤 반영). 주민등록번호·계좌번호는 넣지 않습니다.':'이 명부는 비공개입니다. 사이트 관리자만 볼 수 있으며 주민등록번호·계좌번호는 넣지 않습니다.'));
  }
  // ---------- 에코디교회 교인명부(CHURCH-ROSTER-CARE-001) ----------
  // 명단에서 교인을 누르면 바로 아래에 「돌봄·후속 이력」과 「교인정보」가 열린다. 교세통계 항목은 모두 선택 입력이다.
  const isOpen=r=>r.상태==='대기'||r.상태==='진행';
  const today=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
  const phoneText=v=>{const s=String(v||'');return /^01\d{9}$/.test(s)?`${s.slice(0,3)}-${s.slice(3,7)}-${s.slice(7)}`:s};
  const recordsOf=row=>{const id=row.values[state.ledger.idColumn];return id&&state.care?state.care.records.filter(r=>r.교인번호===id).sort((a,b)=>(b.일자+b.최종수정).localeCompare(a.일자+a.최종수정)):[]};
  const memberRef=row=>({row:row.row,name:row.values.이름,id:row.values[state.ledger.idColumn]||''});
  const sameMember=(a,b)=>Boolean(a&&b)&&a.row===b.row&&a.values.이름===b.values.이름;
  async function save(path,method,payload,done){
    if(state.busy)return false;state.busy=true;say('원장에 저장하는 중입니다.');
    try{apply(await call(path+yearQuery(),{method,body:JSON.stringify(payload)}),true);say(done,'ok');return true}
    catch(e){say(e.message,'error');if(e.code==='SHEET_LEDGER_CONFLICT'){const text=e.message;await load();say(text,'error')}return false}
    finally{state.busy=false}
  }
  function control(col,value,{required=false,choices=null,strict=false,date=false,long=false,suggest=null,hint=''}={}){
    const v=String(value||'');let input;
    if(strict){const list=[...(required?[]:['']),...choices];if(v&&!list.includes(v))list.push(v);input=el('select',{name:col},...list.map(c=>el('option',{value:c,selected:c===v},c||'선택 안 함')))}
    else if(long)input=el('textarea',{name:col,rows:'2',maxlength:'300',placeholder:hint},v);
    else{const id=`slc-${++uid}`;input=el('input',{name:col,type:date&&(!v||/^\d{4}-\d{2}-\d{2}$/.test(v))?'date':col==='연락처'?'tel':'text',value:v,placeholder:hint||null,required,list:suggest?id:null,autocomplete:'off'});
      if(suggest)return el('label',{class:'sla-field'},el('span',{},col+(required?' *':'')),input,el('datalist',{id},...suggest.map(c=>el('option',{value:c}))))}
    return el('label',{class:'sla-field'+(long?' sla-wide':'')},el('span',{},col+(required?' *':'')),input);
  }
  function memberForm(row){
    const L=state.ledger,v=row?row.values:{구분:'교인',상태:'재적',등록일:today()};
    const names=[...new Set(state.rows.flatMap(r=>[r.values.세대주,r.values.이름]).filter(Boolean))];
    const make=(c,hint)=>control(c,c==='연락처'?phoneText(v[c]):v[c],{required:L.required.includes(c),choices:L.choices[c],strict:L.strict.includes(c)||c==='구분'||c==='상태',date:L.dates.includes(c),suggest:c==='세대주'?names:L.choices[c],hint});
    const statCols=['생년월일',...L.stats.flatMap(c=>c==='시무구분'?['직분·역할',c]:[c])],basic=L.columns.filter(c=>!L.required.includes(c)&&!statCols.includes(c)&&c!==L.idColumn);
    const f=el('form',{class:'sla-form'},
      el('div',{class:'sla-grid'},...L.required.map(c=>make(c,c==='연락처'?'본인 번호가 없으면 보호자 번호':''))),
      el('p',{class:'sla-sub'},'선택 · 교세통계 항목'),el('div',{class:'sla-grid'},...statCols.map(c=>make(c,c==='세대주'?'같은 가정은 같은 이름으로':''))),
      el('p',{class:'sla-sub'},'선택 · 기본 정보'),el('div',{class:'sla-grid'},...basic.map(c=>make(c))),
      el('div',{class:'sla-actions'},el('button',{type:'submit'},row?'수정 저장':'교인 등록'),row?el('button',{type:'button',class:'danger',onclick:()=>removeMember(row)},'명부에서 삭제'):null));
    f.addEventListener('submit',async ev=>{ev.preventDefault();const fd=new FormData(f),vals={};for(const c of L.columns)vals[c]=String(fd.get(c)??v[c]??'');
      await save(row?`/${key}/rows/${row.row}`:`/${key}/rows`,row?'PUT':'POST',{values:vals,expect:row?.values},row?'교인정보를 수정했습니다.':`${vals.이름} 님을 등록했습니다.`)});
    return f;
  }
  function removeMember(row){
    if(!confirm(`${row.values.이름} 님을 교인명부에서 삭제합니다.\n원장 문서(구글시트)에서도 지워지며, 시트의 '버전 기록'에서 되돌릴 수 있습니다.\n\n이명·별세는 삭제하지 말고 상태를 바꾸면 기록이 남습니다.`))return;
    save(`/${key}/rows/${row.row}`,'DELETE',{expect:row.values},'삭제했습니다.');
  }
  function careForm(row,rec){
    const C=state.care,v=rec||{일자:today(),유형:'심방',상태:''};
    const f=el('form',{class:'sla-form sla-care-form'},el('div',{class:'sla-grid'},
      control('일자',v.일자,{date:true}),control('유형',v.유형,{choices:C.types,strict:true,required:true}),
      control('내용',v.내용,{long:true,hint:'한 일·확인한 일을 짧게 (상담 전문·민감한 내용은 적지 않습니다)'}),
      control('다음 행동',v['다음 행동'],{long:true,hint:'다음에 할 일'}),control('예정일',v.예정일,{date:true}),
      rec?control('상태',v.상태,{choices:C.statuses,strict:true,required:true}):control('상태','',{choices:C.statuses,strict:true})),
      rec?null:el('p',{class:'sla-note'},'상태를 고르지 않으면 다음 행동이나 예정일이 있을 때 「대기」, 없으면 「완료」로 기록합니다.'),
      el('div',{class:'sla-actions'},el('button',{type:'submit'},rec?'이력 수정':'이력 등록'),rec?el('button',{type:'button',onclick:()=>{state.careEditing='';drawTable()}},'취소'):null));
    f.addEventListener('submit',async ev=>{ev.preventDefault();const vals=Object.fromEntries(new FormData(f));
      if(!vals.내용&&!vals['다음 행동']){say('내용이나 다음 행동 가운데 하나는 입력해 주세요.','error');return}
      if(rec)await save(`/${key}/care/${rec.기록번호}`,'PUT',{values:vals,expect:rec},'이력을 수정했습니다.');
      else await save(`/${key}/care`,'POST',{values:vals,member:memberRef(row)},`${row.values.이름} 님의 이력을 등록했습니다.`)});
    return f;
  }
  function careHistory(row){
    const list=recordsOf(row);
    const item=r=>state.careEditing===r.기록번호?el('li',{},careForm(row,r)):el('li',{class:isOpen(r)?'open':null},
      el('div',{class:'sla-care-top'},el('strong',{},`${r.일자} · ${r.유형}`),el('span',{class:'sla-badge','data-s':r.상태},r.상태)),
      r.내용?el('p',{},r.내용):null,
      r['다음 행동']||r.예정일?el('p',{class:'sla-next'},`다음 행동: ${r['다음 행동']||'-'}${r.예정일?` · 예정 ${r.예정일}`:''}`):null,
      el('div',{class:'sla-row-actions'},isOpen(r)?el('button',{type:'button',onclick:()=>save(`/${key}/care/${r.기록번호}`,'PUT',{values:{상태:'완료'},expect:r},'완료로 기록했습니다.')},'완료 처리'):null,
        el('button',{type:'button',onclick:()=>{state.careEditing=r.기록번호;drawTable()}},'수정'),
        el('button',{type:'button',class:'danger',onclick:()=>{if(confirm(`${r.일자} ${r.유형} 이력을 삭제합니다. 원장 문서의 「돌봄이력」에서도 지워집니다.`))save(`/${key}/care/${r.기록번호}`,'DELETE',{expect:r},'이력을 삭제했습니다.')}},'삭제')),
      el('details',{class:'sla-log'},el('summary',{},`변경 기록${r.완료일?` · 완료 ${r.완료일}`:''}`),el('pre',{},r.변경이력||'-')));
    return el('div',{},el('details',{class:'sla-add',open:!list.length},el('summary',{},'+ 돌봄·후속 기록'),careForm(row,null)),
      list.length?el('ol',{class:'sla-care-list'},...list.map(item)):el('p',{class:'sla-note'},'아직 돌봄 이력이 없습니다.'));
  }
  function detail(row){
    const tabs=[state.care?['care','돌봄·후속 이력']:null,state.ledger.readOnly?null:['info','교인정보']].filter(Boolean);
    if(!tabs.some(([k])=>k===state.tab))state.tab=tabs[0]?.[0]||'';
    return el('div',{class:'sla-detail'},el('div',{class:'sla-tabs',role:'tablist'},...tabs.map(([k,label])=>el('button',{type:'button',role:'tab','aria-selected':String(k===state.tab),onclick:()=>{state.tab=k;state.careEditing='';drawTable()}},label))),
      state.tab==='care'?careHistory(row):state.tab==='info'?memberForm(row):null);
  }
  function toggle(row){state.openRow=sameMember(state.openRow,row)?null:row;state.careEditing='';drawTable()}
  let tableHost=null,uid=0;
  function drawTable(){
    const L=state.ledger,q=state.filter.trim(),digits=q.replace(/\D/g,'');
    const need=r=>['성별','생년월일','신급'].some(c=>!r.values[c]);
    const rows=state.rows.filter(r=>(!q||Object.entries(r.values).some(([c,v])=>c!==L.idColumn&&String(v).includes(q))||(digits.length>3&&String(r.values.연락처||'').includes(digits)))
      &&(state.view==='open'?recordsOf(r).some(isOpen):state.view==='need'?need(r):true));
    const cols=L.readOnly?['구분','상태']:['연락처','구분','상태','직분·역할','신급','생년월일'];
    const span=String(cols.length+1+(state.care?1:0));
    const tb=el('tbody');
    if(!rows.length)tb.append(el('tr',{},el('td',{colspan:span,class:'empty'},'해당하는 교인이 없습니다.')));
    for(const r of rows){
      const open=sameMember(state.openRow,r),list=recordsOf(r),waiting=list.filter(isOpen).length;
      tb.append(el('tr',{class:'sla-member'+(open?' on':''),onclick:e=>{if(!e.target.closest('button,a'))toggle(r)}},
        el('td',{'data-l':'이름'},el('button',{type:'button',class:'sla-name','aria-expanded':String(open),onclick:()=>toggle(r)},r.values.이름)),
        ...cols.map(c=>el('td',{'data-l':c},c==='연락처'?phoneText(r.values[c]):r.values[c]||'')),
        state.care?el('td',{'data-l':'돌봄'},waiting?el('span',{class:'sla-badge','data-s':'대기'},`후속 ${waiting}`):null,list.length?` 최근 ${list[0].일자}`:''):null));
      if(open)tb.append(el('tr',{class:'sla-editing'},el('td',{colspan:span},detail(r))));
    }
    tableHost.replaceChildren(el('table',{class:'sla-table'},el('thead',{},el('tr',{},el('th',{},'이름'),...cols.map(c=>el('th',{},c)),state.care?el('th',{},'돌봄'):null)),tb));
  }
  function followUps(){
    if(!state.care)return null;
    const byId=new Map(state.rows.map(r=>[r.values[state.ledger.idColumn],r]));
    const list=state.care.records.filter(r=>isOpen(r)&&byId.has(r.교인번호)).sort((a,b)=>(a.예정일||'9999').localeCompare(b.예정일||'9999'));
    if(!list.length)return null;
    const now=today();
    return el('details',{class:'sla-add',open:true},el('summary',{},`확인할 후속 ${list.length}건`),el('ul',{class:'sla-follow'},...list.map(r=>el('li',{},el('button',{type:'button',onclick:()=>{state.filter='';state.view='';state.openRow=byId.get(r.교인번호);state.tab='care';state.careEditing='';render();body.querySelector('.sla-member.on')?.scrollIntoView({block:'center'})}},
      `${r.이름} · ${r.유형}${r['다음 행동']?` · ${r['다음 행동']}`:''} `,el('span',{class:'sla-badge','data-s':r.예정일&&r.예정일<now?'지남':r.상태},r.예정일?(r.예정일<now?`지남 ${r.예정일}`:r.예정일):r.상태))))));
  }
  function statistics(){
    const S=state.statistics;if(!S)return null;
    const grid=(caption,head,data)=>el('div',{class:'sla-table-wrap'},el('table',{class:'sla-table sla-stat'},el('caption',{},caption),el('thead',{},el('tr',{},el('th',{},'구분'),...head.map(h=>el('th',{class:'num'},h)))),el('tbody',{},...Object.entries(data).filter(([k,c])=>k!=='미입력'||c.계).map(([k,c])=>el('tr',{},el('th',{scope:'row'},k),...head.map(h=>el('td',{class:'num'},String(c[h]))))))));
    const miss=Object.entries(S.missing).filter(([,n])=>n).map(([k,n])=>`${k} ${n}명`).join(' · ');
    const select=el('select',{'aria-label':'통계 기준연도'},...[0,1,2,3].map(n=>Number(today().slice(0,4))-n).map(y=>el('option',{value:String(y),selected:y===S.year},`${y}년 말 기준`)));
    select.addEventListener('change',()=>{state.year=select.value;state.statOpen=true;load()});
    const d=el('details',{class:'sla-add',open:state.statOpen},el('summary',{},'교세통계 집계'),el('div',{class:'sla-links'},select),
      el('p',{},`재적 ${S.total}명 · 세례교인 계 ${S.baptized}명 · 세대 ${S.households} · 휴면 ${S.dormant}명(재적 집계에서 제외)`),
      miss?el('p',{class:'sla-miss'},`아직 입력하지 않은 항목: ${miss}`):null,
      el('div',{class:'sla-stats'},grid('신급별',['남','여','미입력','계'],S.faith),grid('연령대별',['남','여','미입력','계'],S.ages),grid('직분별',['시무','은퇴·기타','미입력','계'],S.offices)),
      el('p',{class:'sla-note'},'명부에 적힌 현재 상태로 셉니다. 연령대는 총회 공표표의 출생연도 구간을 따르며, 결산·부동산·선교비 항목은 여기에 포함되지 않습니다. 제출 전에 총회 입력 화면의 안내와 대조해 주세요.'));
    d.addEventListener('toggle',()=>{state.statOpen=d.open});
    return d;
  }
  function renderChurch(){
    const L=state.ledger;
    if(state.openRow){const id=state.openRow.values[L.idColumn];state.openRow=state.rows.find(r=>id?r.values[L.idColumn]===id:sameMember(r,state.openRow))||null}
    const search=el('input',{type:'search',class:'sla-search',placeholder:'이름·연락처 검색',value:state.filter,'aria-label':'교인 검색'});
    search.addEventListener('input',()=>{state.filter=search.value;drawTable()});
    const views=[['','전체'],state.care?['open','후속 있음']:null,L.readOnly?null:['need','통계 항목 미입력']].filter(Boolean);
    const view=el('select',{'aria-label':'보기'},...views.map(([v,t])=>el('option',{value:v,selected:v===state.view},t)));
    view.addEventListener('change',()=>{state.view=view.value;drawTable()});
    tableHost=el('div',{class:'sla-table-wrap'});
    const parts=[el('div',{class:'sla-head'},el('h2',{},`교인 ${state.rows.length}명`),el('div',{class:'sla-links'},L.sheetUrl?el('a',{href:L.sheetUrl,target:'_blank',rel:'noopener'},'원장 문서 열기'):null,el('button',{type:'button',onclick:load},'다시 불러오기'))),
      followUps(),L.readOnly?null:el('details',{class:'sla-add'},el('summary',{},'+ 새 교인 등록'),memberForm(null)),
      el('div',{class:'sla-links sla-filter'},search,view),tableHost,statistics(),
      el('p',{class:'sla-note'},'이 명부는 비공개입니다. 주민등록번호·계좌번호와 상담 전문은 적지 않습니다.')].filter(Boolean);
    body.replaceChildren(...parts);drawTable();
  }
  load();
}
const css=`.sla-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:8px 0}.sla-head h2{margin:0;font-size:1.1rem}.sla-links{display:flex;gap:8px;align-items:center}.sla-links a,.sla-links button,.sla-actions button,.sla-row-actions button{font:inherit;font-size:.88rem;padding:5px 10px;border:1px solid #c9ced6;border-radius:8px;background:#fff;color:#1f2933;cursor:pointer;text-decoration:none}.sla-actions button[type=submit]{background:#1f4f8f;color:#fff;border-color:#1f4f8f}.sla-row-actions{white-space:nowrap}.sla-row-actions button.danger{color:#b42318;border-color:#f1b8b3}.sla-status{margin:4px 0;font-size:.9rem;color:#52606d}.sla-status[data-kind=error]{color:#b42318}.sla-status[data-kind=ok]{color:#1b7a3d}.sla-add{margin:8px 0;border:1px solid #e1e5ea;border-radius:10px;padding:6px 10px}.sla-add summary{cursor:pointer;font-weight:600}.sla-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 10px;margin:8px 0}.sla-field{display:flex;flex-direction:column;gap:2px;font-size:.85rem}.sla-field input,.sla-field select{font:inherit;padding:5px 7px;border:1px solid #c9ced6;border-radius:6px;min-width:0}.sla-check{display:flex;gap:6px;align-items:center;font-size:.85rem;margin:4px 0}.sla-actions{display:flex;gap:6px;margin-top:6px}.sla-search{width:100%;max-width:280px;font:inherit;padding:5px 8px;border:1px solid #c9ced6;border-radius:8px;margin:4px 0}.sla-table-wrap{overflow-x:auto}.sla-table{width:100%;border-collapse:collapse;font-size:.88rem}.sla-table th,.sla-table td{border-bottom:1px solid #e9ecf0;padding:5px 6px;text-align:left;vertical-align:top}.sla-table .num{text-align:right}.sla-table td.empty{text-align:center;color:#7b8794}.sla-note{font-size:.82rem;color:#7b8794}@media(max-width:640px){.sla-table thead{display:none}.sla-table tr{display:block;border-bottom:1px solid #e1e5ea;padding:4px 0}.sla-table td{display:flex;gap:8px;border:0;padding:2px 4px}.sla-table td[data-l]::before{content:attr(data-l);min-width:64px;color:#7b8794}.sla-table td.num{text-align:left}}.sla-field textarea{font:inherit;padding:5px 7px;border:1px solid #c9ced6;border-radius:6px;min-width:0;resize:vertical}.sla-wide{grid-column:span 2}.sla-sub{margin:8px 0 0;font-size:.85rem;font-weight:700;color:#52606d}.sla-links{flex-wrap:wrap}.sla-links select{font:inherit;font-size:.88rem;padding:5px 8px;border:1px solid #c9ced6;border-radius:8px;background:#fff}.sla-member{cursor:pointer}.sla-member:hover,.sla-member.on{background:#eef4f1}.sla-name{font:inherit;font-weight:700;color:#1f4f8f;background:none;border:0;padding:0;cursor:pointer;text-align:left}.sla-badge{display:inline-block;font-size:.78rem;padding:1px 7px;border-radius:999px;background:#e9ecf0;color:#3e4c59}.sla-badge[data-s=대기]{background:#fff1d6;color:#8a4b00}.sla-badge[data-s=진행]{background:#dcebff;color:#1f4f8f}.sla-badge[data-s=완료]{background:#dff3e6;color:#1b6b38}.sla-badge[data-s=지남]{background:#fde3e0;color:#a5211a}.sla-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.sla-tabs button{font:inherit;font-size:.88rem;padding:5px 12px;border:1px solid #c9ced6;border-radius:999px;background:#fff;color:#1f2933;cursor:pointer}.sla-tabs button[aria-selected=true]{background:#1d4d3c;border-color:#1d4d3c;color:#fff}.sla-detail{padding:2px 0 8px;cursor:default}.sla-care-list,.sla-follow{list-style:none;margin:6px 0;padding:0;display:grid;gap:6px}.sla-care-list>li{border:1px solid #e1e5ea;border-left:3px solid #c9ced6;border-radius:8px;padding:8px 10px;background:#fff}.sla-care-list>li.open{border-left-color:#d9822b}.sla-care-list p{margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}.sla-next{color:#52606d}.sla-care-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.sla-care-list .sla-row-actions{display:flex;flex-wrap:wrap;gap:6px}.sla-log{font-size:.8rem;color:#7b8794;margin-top:4px}.sla-log pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0}.sla-follow button{font:inherit;font-size:.9rem;width:100%;text-align:left;padding:6px 8px;border:1px solid #e1e5ea;border-radius:8px;background:#fff;color:#1f2933;cursor:pointer}.sla-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px}.sla-stat caption{text-align:left;font-weight:700;padding:4px 0}.sla-miss{color:#8a4b00}.sla-actions button.danger{color:#b42318;border-color:#f1b8b3}@media(max-width:640px){.sla-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.sla-field input,.sla-field select,.sla-field textarea{width:100%;box-sizing:border-box}.sla-table,.sla-table tbody{display:block}.sla-member td:empty{display:none}.sla-stat{display:table;width:100%}.sla-table.sla-stat tbody{display:table-row-group}.sla-stat thead{display:table-header-group}.sla-stat tr{display:table-row}.sla-table.sla-stat td,.sla-table.sla-stat th{display:table-cell;padding:4px}.sla-table.sla-stat td.num,.sla-table.sla-stat th.num{text-align:right}.sla-table td[colspan]{display:block}}`;
document.head.append(el('style',{'data-sheet-ledger-admin-style':''},css));
roots.forEach(mount);
})();
