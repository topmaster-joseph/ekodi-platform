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
  let state={ledger:null,rows:[],editing:null,busy:false,filter:''};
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
  function apply(d){state.ledger=d.ledger;state.rows=d.rows||[];state.editing=null;render();say(`원장과 동기화됨 · ${new Date(d.syncedAt||Date.now()).toLocaleString('ko-KR')} · ${state.rows.length}건`,'ok')}
  async function load(){
    if(!token()){if(optional){root.hidden=true;return}body.replaceChildren(el('p',{},'이 원장은 사이트 관리자만 볼 수 있습니다. ',el('a',{href:loginUrl},'로그인')));say('');return}
    say('원장을 불러오는 중입니다.');
    try{apply(await call(`/${key}`));root.hidden=false}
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
    try{apply(await call(`/${key}/rows/${row.row}?expect=${encodeURIComponent(JSON.stringify(row.values))}`,{method:'DELETE'}));say('삭제했습니다. 원장 문서에서도 지워졌습니다.','ok')}
    catch(e){say(e.message,'error');if(e.code==='SHEET_LEDGER_CONFLICT')load()}
  }
  function render(){
    const L=state.ledger;if(!L)return;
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
  load();
}
const css=`.sla-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:8px 0}.sla-head h2{margin:0;font-size:1.1rem}.sla-links{display:flex;gap:8px;align-items:center}.sla-links a,.sla-links button,.sla-actions button,.sla-row-actions button{font:inherit;font-size:.88rem;padding:5px 10px;border:1px solid #c9ced6;border-radius:8px;background:#fff;color:#1f2933;cursor:pointer;text-decoration:none}.sla-actions button[type=submit]{background:#1f4f8f;color:#fff;border-color:#1f4f8f}.sla-row-actions{white-space:nowrap}.sla-row-actions button.danger{color:#b42318;border-color:#f1b8b3}.sla-status{margin:4px 0;font-size:.9rem;color:#52606d}.sla-status[data-kind=error]{color:#b42318}.sla-status[data-kind=ok]{color:#1b7a3d}.sla-add{margin:8px 0;border:1px solid #e1e5ea;border-radius:10px;padding:6px 10px}.sla-add summary{cursor:pointer;font-weight:600}.sla-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 10px;margin:8px 0}.sla-field{display:flex;flex-direction:column;gap:2px;font-size:.85rem}.sla-field input,.sla-field select{font:inherit;padding:5px 7px;border:1px solid #c9ced6;border-radius:6px;min-width:0}.sla-check{display:flex;gap:6px;align-items:center;font-size:.85rem;margin:4px 0}.sla-actions{display:flex;gap:6px;margin-top:6px}.sla-search{width:100%;max-width:280px;font:inherit;padding:5px 8px;border:1px solid #c9ced6;border-radius:8px;margin:4px 0}.sla-table-wrap{overflow-x:auto}.sla-table{width:100%;border-collapse:collapse;font-size:.88rem}.sla-table th,.sla-table td{border-bottom:1px solid #e9ecf0;padding:5px 6px;text-align:left;vertical-align:top}.sla-table .num{text-align:right}.sla-table td.empty{text-align:center;color:#7b8794}.sla-note{font-size:.82rem;color:#7b8794}@media(max-width:640px){.sla-table thead{display:none}.sla-table tr{display:block;border-bottom:1px solid #e1e5ea;padding:4px 0}.sla-table td{display:flex;gap:8px;border:0;padding:2px 4px}.sla-table td[data-l]::before{content:attr(data-l);min-width:64px;color:#7b8794}.sla-table td.num{text-align:left}}`;
document.head.append(el('style',{'data-sheet-ledger-admin-style':''},css));
roots.forEach(mount);
})();
