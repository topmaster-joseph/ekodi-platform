/* EKODI Print hub: 내 시안 · 인쇄 주문 · 진행 현황.
   One simple screen per tab over the existing RLS-scoped tables:
   print_design_library (본인 시안), print_requests (주문 접수), print_quotes / acceptances / fulfillment_events (진행).
   No payment or supplier order is created here; a request is the quote/production intake. */
'use strict';
(()=>{
const view=document.body&&document.body.dataset?document.body.dataset.printView:'';
const root=document.getElementById('printHub');
if(!root||!['designs','orders','status'].includes(view))return;
const API='https://renzehysxirjilvdxacv.supabase.co',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',SESSION='sb-renzehysxirjilvdxacv-auth-token';
const KINDS=[['cards','명함'],['banners','현수막'],['flyers','전단지·초대장'],['posters','포스터'],['stickers','스티커'],['booklets','리플릿·책자']];
const KIND=Object.fromEntries(KINDS);
const FORMAT={cards:'명함 90×50 mm',banners:'3000×900 mm',flyers:'A4 210×297 mm',posters:'A3 297×420 mm',stickers:'업체 협의',booklets:'A5 148×210 mm'};
const QTY={cards:[100,200,500],banners:[1,2,3],flyers:[500,1000,2000],posters:[10,50,100],stickers:[100,500,1000],booklets:[100,300,500]};
const TYPES={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'};
const STEPS=['접수','견적','승인','제작','배송','완료'];
const uuid=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'');
const clean=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const day=v=>{const d=new Date(v);return isNaN(d)?'':(d.getMonth()+1)+'.'+d.getDate();};
function el(tag,attrs={},...kids){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v===undefined||v===null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(v===true)e.setAttribute(k,'');else e.setAttribute(k,String(v));}for(const c of kids.flat())if(c!==null&&c!==undefined&&c!==false)e.append(c);return e;}
function session(){try{const raw=JSON.parse(localStorage.getItem(SESSION)||'null'),s=raw?.currentSession||raw?.session||raw;if(!uuid(s?.user?.id)||!s?.access_token||Number(s.expires_at||0)*1000<Date.now()+30000)return null;return {id:s.user.id,token:s.access_token};}catch{return null}}
async function req(a,path,o={}){return fetch(API+path,{...o,headers:{apikey:KEY,authorization:'Bearer '+a.token,...(o.headers||{})},cache:'no-store'});}
async function json(a,path,o={}){const r=await req(a,path,o);if(!r.ok){const t=await r.text().catch(()=>'');throw Error(/daily_limit/.test(t)?'daily_limit':'http_'+r.status);}const t=await r.text();return t?JSON.parse(t):null;}
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
function designPath(a,row){if(!uuid(row.id)||row.owner_id!==a.id||!['pdf','png','jpg'].includes(row.file_extension))throw Error('invalid_row');return a.id+'/'+row.id+'/original.'+row.file_extension;}
const blobs=new Map();
async function designBlob(a,row){if(blobs.has(row.id))return blobs.get(row.id);const r=await req(a,'/storage/v1/object/authenticated/ekodi-print-designs/'+designPath(a,row));if(!r.ok)throw Error('file');const b=await r.blob();blobs.set(row.id,b);return b;}

const status=root.querySelector('#hubStatus');
function say(t,error=false){status.textContent=t;status.dataset.error=String(error);}
const body=root.querySelector('#hubBody');
let auth=null,designs=[],kind='';

function loginGate(){
  const back=encodeURIComponent('https://ekodi.kr/print/'+view+'/');
  body.replaceChildren(el('div',{class:'hub-empty'},el('a',{class:'button primary',href:'/auth/?site=print&return_to='+back,text:'로그인'})));
}
async function loadDesigns(){
  const rows=await json(auth,'/rest/v1/print_design_library?select=*&owner_id=eq.'+auth.id+'&order=created_at.desc&limit=500');
  designs=(Array.isArray(rows)?rows:[]).filter(r=>r.owner_id===auth.id&&uuid(r.id)&&KIND[r.product_key]);
}

/* ---------- 공통: 주문 세부 입력 ---------- */
function orderFields(row,compact=false){
  const qs=QTY[row.product_key]||[1,10,100];
  const qty=el('input',{type:'number',min:1,max:100000,step:1,value:qs[0],class:'hub-qty','aria-label':'수량'});
  const chips=el('span',{class:'hub-chips'},qs.map(q=>el('button',{type:'button',class:'chip',text:q.toLocaleString('ko-KR'),onclick:()=>{qty.value=q;}})));
  const sel=(label,opts)=>el('label',{},label,el('select',{},opts.map(o=>el('option',{text:o}))));
  const paper=el('label',{},'용지·재질',el('input',{maxlength:60,placeholder:row.product_key==='banners'?'현수막 천':'업체 추천'}));
  const sides=sel('면',row.product_key==='banners'?['단면','양면']:['양면','단면']);
  const color=sel('색상',['컬러','흑백']);
  const finish=sel('후가공',row.product_key==='banners'?['열재단·아일렛','각목·끈','없음']:['없음','코팅','재단만']);
  const fields={qty,paper:paper.querySelector('input'),sides:sides.querySelector('select'),color:color.querySelector('select'),finish:finish.querySelector('select')};
  const grid=el('div',{class:'hub-grid'},el('label',{},'수량',el('span',{class:'hub-qtyrow'},qty,chips)),paper,sides,color,finish);
  if(!compact){
    fields.due=el('input',{type:'date'});fields.recv=el('select',{},[['discuss','협의'],['pickup','직접 수령'],['courier','택배']].map(([v,t])=>el('option',{value:v,text:t})));
    fields.note=el('textarea',{rows:2,maxlength:400,placeholder:'추가 요청 (선택)'});
    grid.append(el('label',{},'희망 납기',fields.due),el('label',{},'수령',fields.recv),el('label',{class:'wide'},'요청사항',fields.note));
  }
  return {grid,fields};
}
function readFields(f,common){
  const q=Number(f.qty.value);if(!Number.isInteger(q)||q<1||q>100000)throw Error('qty');
  const c=common||{due:f.due?.value||'',recv:f.recv?.value||'discuss',note:f.note?.value||''};
  return {quantity:q,paper:clean(f.paper.value,60),sides:f.sides.value,color:f.color.value,finish:clean(f.finish.value,60)||'없음',due:/^\d{4}-\d{2}-\d{2}$/.test(c.due)?c.due:'',recv:['discuss','pickup','courier'].includes(c.recv)?c.recv:'discuss',note:clean(c.note,400)};
}
async function placeOrder(row,d){
  const id=crypto.randomUUID();
  const notes=['용지 '+(d.paper||'업체 추천'),d.sides,d.color,'후가공 '+d.finish,d.due?'희망 납기 '+d.due:'',d.note].filter(Boolean).join(' · ').slice(0,1000);
  const payload={id,request_key:crypto.randomUUID(),owner_id:auth.id,product_key:row.product_key,service_mode:'ready_to_print',
    format_label:clean(row.format_label,120)||FORMAT[row.product_key],quantity:d.quantity,finish:d.finish.slice(0,60),headline:clean(row.title,80),notes,
    design_snapshot:{source:'print_design_library',design_id:row.id,file_name:clean(row.file_name,180),sha256:row.sha256,byte_size:row.byte_size,paper:d.paper,sides:d.sides,color:d.color,due:d.due},
    fulfillment_mode:d.recv,terms_version:'print-request-2026-12'};
  const r=await req(auth,'/rest/v1/print_requests',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify(payload)});
  if(!r.ok){const t=await r.text().catch(()=>'');throw Error(/daily_limit/.test(t)?'daily_limit':'order');}
  // 인쇄 담당자가 받을 수 있게 시안 원본을 주문 파일함에 복사 (실패해도 주문은 유지, 진행 현황에서 표시)
  try{const b=await designBlob(auth,row);const up=await req(auth,'/storage/v1/object/ekodi-print-artwork/'+auth.id+'/'+id+'/'+crypto.randomUUID()+'.'+row.file_extension,{method:'POST',headers:{'content-type':b.type||Object.keys(TYPES).find(k=>TYPES[k]===row.file_extension),'x-upsert':'false'},body:b});return up.ok;}catch{return false;}
}
const orderError=e=>e.message==='daily_limit'?'하루 주문 한도(12건)를 넘었습니다. 내일 다시 신청하세요.':e.message==='qty'?'수량을 확인하세요.':'주문을 접수하지 못했습니다. 다시 시도하세요.';

/* ---------- 내 시안 ---------- */
let previewUrl='';
function kindTabs(onPick){
  const counts=Object.fromEntries(KINDS.map(([k])=>[k,designs.filter(r=>r.product_key===k).length]));
  return el('div',{class:'hub-kinds',role:'tablist'},KINDS.map(([k,n])=>el('button',{type:'button',role:'tab','aria-selected':String(k===kind),class:'hub-kind',onclick:()=>{kind=k;onPick();}},n,counts[k]?el('b',{text:String(counts[k])}):null)));
}
async function showDesign(row,box){
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
  const pv=el('div',{class:'hub-preview',text:'불러오는 중…'});
  const {grid,fields}=orderFields(row);
  const go=el('button',{type:'button',class:'button primary hub-go',text:'인쇄 주문하기'});
  go.addEventListener('click',async()=>{go.disabled=true;try{const d=readFields(fields);const attached=await placeOrder(row,d);say('주문 접수 · '+row.title+' '+d.quantity.toLocaleString('ko-KR')+'개'+(attached?'':' (파일 첨부 재확인 필요)'));go.replaceWith(el('a',{class:'button primary hub-go',href:'/print/status/',text:'접수됨 · 진행 현황 보기'}));}catch(e){say(orderError(e),true);go.disabled=false;}});
  box.replaceChildren(pv,el('p',{class:'hub-meta',text:row.format_label+' · '+row.file_extension.toUpperCase()+' · '+Math.ceil(row.byte_size/1024).toLocaleString('ko-KR')+'KB'}),grid,go);
  try{const b=await designBlob(auth,row);if(row.file_extension==='pdf'){previewUrl=URL.createObjectURL(b);pv.replaceChildren(el('a',{class:'button',href:previewUrl,target:'_blank',rel:'noopener',text:'PDF 열기'}));}else{previewUrl=URL.createObjectURL(b);pv.replaceChildren(el('img',{src:previewUrl,alt:row.title,decoding:'async'}));}}
  catch{pv.textContent='미리보기를 불러오지 못했습니다.';}
}
function renderDesigns(){
  if(!kind)kind=(KINDS.find(([k])=>designs.some(r=>r.product_key===k))||KINDS[1])[0];
  const list=el('div',{class:'hub-list'}),detail=el('div',{class:'hub-detail'});
  const file=el('input',{type:'file',accept:'.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',hidden:true});
  file.addEventListener('change',()=>file.files[0]&&upload(file.files[0]).finally(()=>{file.value='';}));
  const rows=designs.filter(r=>r.product_key===kind);
  for(const r of rows){
    const item=el('button',{type:'button',class:'hub-item'},el('strong',{text:r.title}),el('small',{text:r.format_label+' · '+day(r.created_at)}));
    item.addEventListener('click',()=>{for(const x of list.querySelectorAll('.hub-item'))x.setAttribute('aria-current','false');item.setAttribute('aria-current','true');showDesign(r,detail);detail.scrollIntoView({behavior:'smooth',block:'start'});});
    list.append(item);
  }
  if(!rows.length)list.append(el('p',{class:'hub-empty',text:'시안이 없습니다.'}));
  body.replaceChildren(kindTabs(renderDesigns),el('div',{class:'hub-bar'},el('a',{class:'button',href:'/print/'+(kind==='cards'?'cards':kind)+'/',text:'＋ 새로 만들기'}),el('button',{type:'button',class:'button',text:'＋ 파일 등록',onclick:()=>file.click()}),file),list,detail);
  if(rows[0])list.querySelector('.hub-item').click();
}
async function upload(f){
  const ext=TYPES[f.type];if(!ext||!f.size||f.size>20971520){say('PDF·PNG·JPG 20MB 이하만 등록됩니다.',true);return;}
  say('등록 중…');
  try{
    const hash=await sha(f),title=clean(f.name.replace(/\.[^.]+$/,''),80)||'새 시안';
    const row={id:crypto.randomUUID(),owner_id:auth.id,product_key:kind,title,format_label:FORMAT[kind],file_name:clean(f.name,180),file_extension:ext,sha256:hash,byte_size:f.size};
    const ins=await req(auth,'/rest/v1/print_design_library',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify(row)});
    if(ins.status===409){say('이미 등록된 파일입니다.');return;}
    if(!ins.ok)throw Error(ins.status===403?'quota':'insert');
    const up=await req(auth,'/storage/v1/object/ekodi-print-designs/'+designPath(auth,row),{method:'POST',headers:{'content-type':f.type,'x-upsert':'false'},body:f});
    if(!up.ok&&up.status!==409)throw Error('upload');
    await loadDesigns();renderDesigns();say('등록 완료 · '+title);
  }catch(e){say(e.message==='quota'?'보관함 한도(30건·150MB)에 도달했습니다.':'등록하지 못했습니다. 다시 시도하세요.',true);}
}

/* ---------- 인쇄 주문 (전체 목록에서 한꺼번에) ---------- */
function renderOrders(){
  const picked=new Map();
  const count={set textContent(n){submit.textContent=n==='0'?'주문할 시안을 선택하세요':'선택 '+n+'건 주문 신청';}};
  const submit=el('button',{type:'button',class:'button primary hub-go',disabled:true,text:'주문할 시안을 선택하세요'});
  const list=el('div',{class:'hub-orderlist'});
  for(const [k,n] of KINDS){
    const rows=designs.filter(r=>r.product_key===k);if(!rows.length)continue;
    list.append(el('h3',{class:'hub-group',text:n}));
    for(const r of rows){
      const {grid,fields}=orderFields(r,true);grid.hidden=true;
      const box=el('input',{type:'checkbox'});
      box.addEventListener('change',()=>{grid.hidden=!box.checked;if(box.checked)picked.set(r.id,{row:r,fields});else picked.delete(r.id);count.textContent=String(picked.size);submit.disabled=!picked.size;});
      list.append(el('div',{class:'hub-orderrow'},el('label',{class:'hub-pick'},box,el('span',{},el('strong',{text:r.title}),el('small',{text:r.format_label}))),grid));
    }
  }
  if(!designs.length){body.replaceChildren(el('p',{class:'hub-empty'},'시안이 없습니다. ',el('a',{href:'/print/designs/',text:'내 시안'}),'에서 등록하세요.'));return;}
  const due=el('input',{type:'date'}),recv=el('select',{},[['discuss','협의'],['pickup','직접 수령'],['courier','택배']].map(([v,t])=>el('option',{value:v,text:t}))),note=el('textarea',{rows:2,maxlength:400,placeholder:'공통 요청 (선택)'});
  const common=el('div',{class:'hub-grid hub-common'},el('label',{},'희망 납기',due),el('label',{},'수령',recv),el('label',{class:'wide'},'요청사항',note));
  submit.addEventListener('click',async()=>{
    submit.disabled=true;let ok=0,fail='',noFile=0;
    for(const {row,fields} of [...picked.values()]){
      try{const d=readFields(fields,{due:due.value,recv:recv.value,note:note.value});if(!(await placeOrder(row,d)))noFile++;ok++;}
      catch(e){fail=orderError(e);if(e.message==='daily_limit')break;}
    }
    say(ok?'주문 '+ok+'건 접수'+(noFile?' · 파일 첨부 재확인 '+noFile+'건':'')+(fail?' · '+fail:''):fail,!!fail);
    if(ok){submit.replaceWith(el('a',{class:'button primary hub-go',href:'/print/status/',text:'진행 현황 보기'}));}else submit.disabled=false;
  });
  body.replaceChildren(list,common,submit);
}

/* ---------- 진행 현황 ---------- */
async function renderStatus(){
  const rows=await json(auth,'/rest/v1/print_requests?select=id,owner_id,product_key,format_label,quantity,headline,notes,fulfillment_mode,created_at&order=created_at.desc&limit=100');
  if(!rows.length){body.replaceChildren(el('p',{class:'hub-empty'},'주문이 없습니다. ',el('a',{href:'/print/orders/',text:'인쇄 주문'}),'에서 신청하세요.'));return;}
  const ids=rows.map(r=>r.id).filter(uuid).join(',');const f='request_id=in.('+ids+')';
  const [quotes,accepts,events]=await Promise.all([json(auth,'/rest/v1/print_quotes?select=id,request_id,total_krw,valid_until&'+f),json(auth,'/rest/v1/print_quote_acceptances?select=request_id&'+f),json(auth,'/rest/v1/print_fulfillment_events?select=request_id,event_key,created_at&'+f+'&order=created_at.asc')]);
  const q=new Map(quotes.map(x=>[x.request_id,x])),acc=new Set(accepts.map(x=>x.request_id));
  const ev=new Map();for(const e of events){if(!ev.has(e.request_id))ev.set(e.request_id,new Set());ev.get(e.request_id).add(e.event_key);}
  const list=el('div',{class:'hub-statuslist'});
  for(const r of rows){
    const e=ev.get(r.id)||new Set();
    const step=e.has('completed')?5:e.has('shipped')?4:(e.has('production_started')||e.has('vendor_ordered')||e.has('payment_verified'))?3:acc.has(r.id)?2:q.has(r.id)?1:0;
    const bar=el('ol',{class:'hub-steps'},STEPS.map((s,i)=>el('li',{class:i<=step?'on':'',text:s})));
    const quote=q.get(r.id);let action=null;
    if(quote&&!acc.has(r.id)&&r.owner_id===auth.id){
      const live=new Date(quote.valid_until)>new Date();
      action=live?el('button',{type:'button',class:'button primary',text:'견적 '+won(quote.total_krw)+' 승인'}):el('small',{text:'견적 기한 만료 · 재견적 요청 필요'});
      if(live)action.addEventListener('click',async()=>{action.disabled=true;try{await json(auth,'/rest/v1/print_quote_acceptances',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({request_id:r.id,quote_id:quote.id,owner_id:auth.id,agreed_total_krw:quote.total_krw,terms_version:'print-quote-accept-2026-12'})});say('견적 승인 완료');renderStatus();}catch{say('승인하지 못했습니다. 다시 시도하세요.',true);action.disabled=false;}});
    }else if(quote)action=el('small',{text:'견적 '+won(quote.total_krw)});
    list.append(el('article',{class:'hub-card'},el('div',{class:'hub-cardhead'},el('strong',{text:r.headline}),el('small',{text:(KIND[r.product_key]||'')+' · '+Number(r.quantity).toLocaleString('ko-KR')+'개 · '+day(r.created_at)})),bar,e.has('issue_opened')?el('p',{class:'hub-issue',text:'확인 필요 사항이 있습니다. 담당자가 연락드립니다.'}):null,action));
  }
  body.replaceChildren(list);
}

async function start(){
  auth=session();
  if(!auth){loginGate();return;}
  try{
    if(view==='status'){await renderStatus();return;}
    await loadDesigns();
    view==='designs'?renderDesigns():renderOrders();
  }catch{say('불러오지 못했습니다. 새로고침해 주세요.',true);}
}
root.hidden=false;
start();
})();
