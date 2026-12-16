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
const moreButtons=[...root.querySelectorAll('[data-giving-more]')];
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
let data=null,more='',serial=0;
function render(){
  if(!data)return;
  const s=data.summary;
  const views={
    summary:()=>{
      const cards=el('div',{class:'accounting-cards'},
        el('article',{},el('span',{},'장부 수입'),el('strong',{},won(s.transactions.income))),
        el('article',{},el('span',{},'장부 지출'),el('strong',{},won(s.transactions.expense))),
        el('article',{},el('span',{},'장부 차액'),el('strong',{},signed(s.transactions.balance))));
      const rows=[
        {cells:[`${data.year}년 장부 거래 (${s.transactions.count}건)`,won(s.transactions.income),won(s.transactions.expense),signed(s.transactions.balance)]},
        {cells:[`월 정기 약정 (${s.monthlyPledge.count}건${s.monthlyPledge.undecided?` · 금액 미정 ${s.monthlyPledge.undecided}건`:''})`,won(s.monthlyPledge.income),won(s.monthlyPledge.expense),signed(s.monthlyPledge.balance)]},
        {cells:['정기 약정 연 환산(×12)',won(s.annualizedPledge.income),won(s.annualizedPledge.expense),signed(s.annualizedPledge.balance)]},
        ...data.months.filter(m=>m.estimate).map(m=>({cells:[`${m.month} 예상 결산`,won(m.estimate.income),won(m.estimate.expense),signed(m.estimate.balance)]})),
        ...data.years.filter(y=>y.year===data.year).map(y=>({cells:[`${y.year}년 ${y.kind}`,won(y.income),won(y.expense),signed(y.balance)]})),
      ];
      const acc=data.accounts.map(a=>({cells:[dirText(a.dir),a.account,`${a.count}건`,won(a.amount)]}));
      return [el('h3',{},'총괄표'),table(['구분','수입','지출','차액'],rows,[1,2,3]),el('h3',{},'계정별 장부 합계'),table(['구분','계정','건수','금액'],acc,[2,3])];
    },
    flows:()=>{
      const rows=data.transactions.map(r=>({cls:r.dir==='out'?'out':'',cells:[r.date,dirText(r.dir),r.account,r.name,won(r.amount),r.status||'']}));
      for(const p of data.pledges.filter(p=>p.dir==='out'))rows.push({cls:'out',cells:[p.cycle||'',dirText(p.dir),p.account,p.name,won(p.amount),p.status||'']});
      const total=s.transactions;
      rows.push({cls:'total',cells:['합계','','','',`수입 ${won(total.income)} · 지출 ${won(total.expense)}`,signed(total.balance)]});
      const months=data.months.map(m=>({cells:[m.month,won(m.income),won(m.expense),signed(m.balance)]}));
      return [el('h3',{},`${data.year}년 수입·지출 내역`),table(['일자·주기','구분','계정','후원자·항목','금액','상태'],rows,[4]),el('h3',{},'월별 소계'),table(['월','수입','지출','소계'],months,[1,2,3])];
    },
    donors:()=>{
      const rows=data.donors.map(d=>({cells:[d.name,d.account,won(d.amount),d.type==='거래'?d.when:`약정 · ${d.when||''}`,d.status||'',d.note||'']}));
      return [el('h3',{},'후원내역'),table(['후원자','계정','금액','일자·주기','상태','비고'],rows,[2])];
    },
    pledges:()=>{
      const rows=data.pledges.map(p=>({cls:p.dir==='out'?'out':'',cells:[dirText(p.dir),p.account,p.name,won(p.amount),p.cycle||'',p.status||'',p.note||'']}));
      return [el('h3',{},'정기 약정(예정)'),el('p',{class:'accounting-note'},'약정은 예정 금액이며, 실제 입금·지출이 확인되면 원장에 거래로 기록됩니다.'),table(['구분','계정','후원자·항목','금액','주기','상태','비고'],rows,[3])];
    },
    years:()=>{
      const out=[el('h3',{},`${data.year}년 결산·예산`)];
      const picked=data.years.filter(y=>y.year===data.year);
      if(!picked.length)out.push(el('p',{class:'accounting-note'},`${data.year}년 결산·예산이 원장에 없습니다. 위에서 연도를 바꿔 보세요.`));
      for(const y of picked){
        const rows=y.lines.map(l=>({cls:l.dir==='out'?'out':'',cells:[dirText(l.dir),l.account,won(l.amount)]}));
        rows.push({cls:'total',cells:['합계',`수입 ${won(y.income)} · 지출 ${won(y.expense)}`,signed(y.balance)]});
        out.push(el('h4',{},`${y.year}년 ${y.kind}`),table(['구분','항목','금액'],rows,[2]));
      }
      return out;
    },
  };
  const parts=[el('div',{class:'giving-summary'},...views.summary())];
  if(more&&views[more])parts.push(el('div',{class:'giving-more-panel'},...views[more]()));
  panels.replaceChildren(...parts);
  moreButtons.forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.givingMore===more)));
}
async function load(year){
  const id=++serial;
  status.hidden=false;status.textContent='원장을 불러오는 중입니다.';status.dataset.error='false';
  try{
    const q=new URLSearchParams();if(/^20\d{2}$/.test(year||''))q.set('year',year);
    const res=await fetch('/giving-ledger/'+encodeURIComponent(workspace)+(q.toString()?'?'+q:''),{headers:{accept:'application/json'},cache:'no-store'});
    const body=await res.json();
    if(id!==serial)return;
    if(!res.ok||body.ok!==true||body.workspace!==workspace)throw new Error(body.error||'LEDGER');
    data=body;
    if(yearSelect&&(!yearSelect.options.length||![...yearSelect.options].some(o=>o.value===body.year))){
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
moreButtons.forEach(b=>b.addEventListener('click',()=>{more=more===b.dataset.givingMore?'':b.dataset.givingMore;render();if(more)panels.querySelector('.giving-more-panel')?.scrollIntoView({behavior:'smooth',block:'start'})}));
if(yearSelect)yearSelect.addEventListener('change',()=>load(yearSelect.value));
load('');
})();
