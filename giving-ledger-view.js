(()=>{
'use strict';
// 교회·선교회 회계공지: 후원 공개원장(구글시트) 실시간 집계를 총괄표·수입지출 내역·후원 명단으로 표시한다.
const root=document.querySelector('[data-giving-ledger]');
if(!root)return;
const workspace=root.dataset.givingLedger;
const panels=document.getElementById('givingPanels');
const status=document.getElementById('givingStatus');
const synced=document.getElementById('givingSynced');
const yearSelect=document.getElementById('accountingYear');
const tabs=[...root.querySelectorAll('[data-giving-tab]')];
if(!panels||!status||!synced)return;
const won=n=>n==null?'미정':Number(n).toLocaleString('ko-KR')+'원';
const signed=n=>(n<0?'−':'')+Math.abs(n).toLocaleString('ko-KR')+'원';
const dirText=d=>d==='in'?'수입':'지출';
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(k==='class')n.className=v;else n.setAttribute(k,v)}for(const k of kids)n.append(k instanceof Node?k:document.createTextNode(String(k??'')));return n};
const td=(v,cls)=>el('td',cls?{class:cls}:{},v);
function table(head,rows,numeric=[]){
  const t=el('table',{class:'giving-table stack'});
  t.append(el('thead',{},el('tr',{},...head.map((h,i)=>el('th',numeric.includes(i)?{class:'num'}:{},h)))));
  const b=el('tbody');
  if(!rows.length)b.append(el('tr',{class:'empty-row'},el('td',{colspan:String(head.length),class:'empty'},'원장에 입력된 자료가 없습니다.')));
  for(const r of rows)b.append(el('tr',r.cls?{class:r.cls}:{},...r.cells.map((c,i)=>{const cell=td(c,numeric.includes(i)?'num':'');cell.dataset.l=head[i]||'';return cell})));
  t.append(b);
  // 휴대폰: 항목명은 맨 위 한 번만, 각 줄은 '이름 · 보조정보 | 금액' 한 줄 목록
  const pick=re=>head.findIndex((h,i)=>!numeric.includes(i)&&re.test(h));
  const lead=[pick(/후원자/),pick(/항목/),pick(/계정/),pick(/구분/),0].find(i=>i>=0);
  const nums=numeric;
  const rest=head.map((_,i)=>i).filter(i=>i!==lead&&!nums.includes(i));
  const list=el('div',{class:'gl-list'});
  list.append(el('div',{class:'gl-head'},el('span',{},[head[lead],...rest.map(i=>head[i])].filter(Boolean).slice(0,3).join(' · ')),el('span',{},nums.map(i=>head[i]).join(' / '))));
  if(!rows.length)list.append(el('div',{class:'gl-row gl-empty'},'원장에 입력된 자료가 없습니다.'));
  for(const r of rows){
    let title=r.cells[lead],others=rest;
    if(title===''||title==null){const f=rest.find(i=>r.cells[i]!==''&&r.cells[i]!=null);title=f==null?'':r.cells[f];others=rest.filter(i=>i!==f);}
    const sub=others.map(i=>r.cells[i]).filter(v=>v!==''&&v!=null).join(' · ');
    list.append(el('div',{class:'gl-row'+(r.cls?' '+r.cls:'')},el('div',{class:'gl-main'},el('strong',{},title??''),sub?el('small',{},sub):''),el('div',{class:'gl-num'},nums.map(i=>r.cells[i]).join(' / '))));
  }
  return el('div',{class:'gl-block'},el('div',{class:'accounting-table-wrap gl-table'},t),list);
}
// 상인회 수입·지출 총괄표와 같은 모양: 수입·지출 묶음 머리줄, 항목 · 예산액 · 집행액 · 잔액 · 집행률, 소계와 수지 차액.
function overviewTable(o){
  const settledOnly=o.settled&&!o.budgeted;
  const budget=n=>n==null?(settledOnly?'—':'미정'):signed(n);
  const remain=n=>n==null?'—':n<0?el('span',{class:'go-neg'},signed(n)):signed(n);
  const rate=(a,b)=>b?`${Math.round(a/b*1000)/10}%`:'—';
  const line=(name,x,cls)=>el('tr',cls?{class:cls}:{},name,td(budget(x.budget),'num'),td(signed(x.actual),'num'),td(remain(x.remain),'num'),td(rate(x.actual,x.budget),'num go-rate'));
  const group=(kind,label,x)=>[
    el('tr',{class:'go-group go-'+kind},el('th',{scope:'rowgroup',colspan:'5'},label)),
    ...x.items.flatMap(i=>[line(el('th',{scope:'row'},i.name),i,i.basis?'go-has-basis':''),...(i.basis?[el('tr',{class:'go-basis'},el('td',{colspan:'5'},i.basis))]:[])]),
    line(el('th',{scope:'row'},label+' 소계'),x,'go-sub')];
  const b=o.balance;
  return el('div',{class:'go-wrap'},el('table',{class:'go-table'},
    el('thead',{},el('tr',{},el('th',{scope:'col'},'항목'),...['예산액','집행액','잔액'].map(h=>el('th',{scope:'col',class:'num'},h)),el('th',{scope:'col',class:'num go-rate'},'집행률'))),
    el('tbody',{},...group('in','수입',o.income),...group('out','지출',o.expense)),
    el('tfoot',{},el('tr',{},el('th',{scope:'row'},'수지 차액',el('small',{},'수입 − 지출')),td(b.budget==null?budget(null):remain(b.budget),'num'),td(remain(b.actual),'num'),td('','num'),td('','num go-rate')))));
}
let data=null,active='summary',serial=0;
function render(){
  if(!data)return;
  const s=data.summary;
  const views={
    summary:()=>{
      const o=data.overview;
      const notes=[];
      if(o.settled)notes.push('집행액은 그해 결산 금액입니다.');
      else notes.push('집행액은 실제 입금·지출로 원장에 기록된 금액만 합산합니다. 정기 약정은 세부내역에서 따로 봅니다.');
      if(!o.budgeted)notes.push(o.settled?'이 해의 예산은 원장에 없습니다.':`${data.year}년 예산은 아직 원장에 없어 「미정」으로 표시합니다.`);
      if(o.unverified)notes.push(`집행액에는 아직 확인이 필요한 기록 ${o.unverified}건이 들어 있습니다.`);
      return [el('h3',{},`${data.year}년 수입·지출 총괄표`),el('p',{class:'go-period'},`${data.year}.1.1. ~ ${data.year}.12.31. · 예산 대비 집행`),overviewTable(o),el('p',{class:'accounting-note'},notes.join(' '))];
    },
    flows:()=>{
      const rows=data.transactions.map(r=>({cls:r.dir==='out'?'out':'',cells:[r.date,dirText(r.dir),r.account,r.name,won(r.amount),r.status||'']}));
      const total=s.transactions;
      if(rows.length)rows.push({cls:'total',cells:['합계','','','',`수입 ${won(total.income)} · 지출 ${won(total.expense)}`,signed(total.balance)]});
      const months=[];
      for(const m of data.months){
        if(m.income||m.expense||!m.estimate)months.push({cells:[m.month,won(m.income),won(m.expense),signed(m.balance)]});
        if(m.estimate)months.push({cells:[`${m.month} (예상)`,won(m.estimate.income),won(m.estimate.expense),signed(m.estimate.balance)]});
      }
      const pledges=data.pledges.map(p=>({cls:p.dir==='out'?'out':'',cells:[p.cycle||'',dirText(p.dir),p.account,p.name,won(p.amount),p.status||'']}));
      const out=[el('h3',{},`${data.year}년 세부내역`),table(['일자','구분','계정','후원자·항목','금액','상태'],rows,[4])];
      if(months.length)out.push(el('h3',{},'월별 소계'),table(['월','수입','지출','소계'],months,[1,2,3]));
      if(pledges.length)out.push(el('h3',{},'정기 약정(예정)'),el('p',{class:'accounting-note'},`매월 약정 합계는 수입 ${won(s.monthlyPledge.income)} · 지출 ${won(s.monthlyPledge.expense)}입니다. 예정 금액이라 집행액에는 넣지 않습니다.`),table(['주기','구분','계정','후원자·항목','금액','상태'],pledges,[4]));
      return out;
    },
    donors:()=>{
      const rows=data.donors.map(d=>({cells:[d.name,d.account,won(d.amount),d.type==='거래'?d.when:`약정 · ${d.when||''}`,d.status||'',d.note||'']}));
      return [el('h3',{},'후원내역'),table(['후원자','계정','금액','일자·주기','상태','비고'],rows,[2])];
    },
  };
  panels.replaceChildren(el('div',{role:'tabpanel',class:'giving-panel'},...(views[active]||views.summary)()));
  tabs.forEach(b=>b.setAttribute('aria-selected',String(b.dataset.givingTab===active)));
}
async function load(year){
  const id=++serial;
  status.hidden=false;status.textContent='원장을 불러오는 중입니다.';status.dataset.error='false';
  try{
    const q=new URLSearchParams();if(/^20\d{2}$/.test(year||''))q.set('year',year);
    const res=await fetch('/giving-ledger/'+encodeURIComponent(workspace)+(q.toString()?'?'+q:''),{headers:{accept:'application/json'},cache:'no-store'});
    const body=await res.json();
    if(id!==serial)return;
    if(!res.ok||body.ok!==true||body.workspace!==workspace||!body.overview)throw new Error(body.error||'LEDGER');
    data=body;
    if(yearSelect){
      const years=[...new Set([body.year,...(body.availableYears||[]),...[...yearSelect.options].map(o=>o.value)])].filter(v=>/^20\d{2}$/.test(v)).sort().reverse();
      yearSelect.replaceChildren(...years.map(v=>{const o=el('option',{value:v},v+'년');o.selected=v===body.year;return o}));
    }
    status.textContent='';status.hidden=true;
    synced.textContent=`원장 문서와 실시간 연동(최대 1분 지연) · 조회 ${new Date(body.syncedAt).toLocaleString('ko-KR')}`;
    render();
  }catch(e){
    if(id!==serial)return;
    status.textContent='원장을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';status.dataset.error='true';
  }
}
const bank=document.getElementById('givingBank');
const bankTotal=document.querySelector('[data-total="income"]');
if(bank&&bankTotal){const reveal=()=>{if(/\d/.test(bankTotal.textContent||''))bank.hidden=false};new MutationObserver(reveal).observe(bankTotal,{childList:true,characterData:true,subtree:true});reveal();}
// 사이트 머리와 공통 셸이 각각 넣는 '로그인' 표시가 겹치면 하나만 남긴다.
function dedupeLogin(){
  const seen=new Set();
  const nodes=[...document.querySelectorAll('a,button')].filter(n=>!n.closest('main,footer,[data-ekodi-service-footer]'));
  const loggedIn=nodes.some(n=>(n.textContent||'').replace(/\s+/g,'')==='로그아웃'&&n.getClientRects().length);
  if(loggedIn)for(const n of nodes)if((n.textContent||'').replace(/\s+/g,'')==='로그인'){n.style.display='none';n.setAttribute('aria-hidden','true');}
  for(const n of document.querySelectorAll('a,button')){
    if(n.closest('main,footer,[data-ekodi-service-footer]'))continue;
    const t=(n.textContent||'').replace(/\s+/g,'');
    if(t!=='로그인'&&t!=='로그아웃')continue;
    if(seen.has(t)){n.style.display='none';n.setAttribute('aria-hidden','true');}else if(n.offsetParent!==null||n.getClientRects().length)seen.add(t);
  }
}
dedupeLogin();
{const mo=new MutationObserver(dedupeLogin);mo.observe(document.body,{childList:true,subtree:true});setTimeout(()=>mo.disconnect(),8000);}
tabs.forEach(b=>b.addEventListener('click',()=>{active=b.dataset.givingTab;render()}));
if(yearSelect)yearSelect.addEventListener('change',()=>load(yearSelect.value));
load('');
})();
