/* EKODI Print hub: 내 시안 · 인쇄 주문 · 진행 현황.
   One simple screen per tab over the existing RLS-scoped tables:
   print_design_library (본인 시안), print_requests (주문 접수), print_quotes / acceptances / fulfillment_events (진행).
   No payment or supplier order is created here; a request is the quote/production intake. */
'use strict';
/* 모든 인쇄 화면 공용: 편집기에서 만든 시안을 본인 '내 시안' 보관함(RLS)에 저장하고 행 id를 돌려준다. */
(()=>{
  const API='https://renzehysxirjilvdxacv.supabase.co',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',SESSION='sb-renzehysxirjilvdxacv-auth-token';
  const KINDS=['cards','banners','flyers','posters','stickers','booklets'],TYPES={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'};
  const uuid=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'');
  const clean=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
  function session(){try{const raw=JSON.parse(localStorage.getItem(SESSION)||'null'),s=raw?.currentSession||raw?.session||raw;if(!uuid(s?.user?.id)||!s?.access_token||Number(s.expires_at||0)*1000<Date.now()+30000)return null;return {id:s.user.id,token:s.access_token};}catch{return null}}
  const req=(a,path,o={})=>fetch(API+path,{...o,headers:{apikey:KEY,authorization:'Bearer '+a.token,...(o.headers||{})},cache:'no-store'});
  window.EKODIPrintSaveDesign=async function({blob,kind,title,format,fileName}){
    const a=session();if(!a)throw Error('login');
    const ext=TYPES[blob&&blob.type];if(!ext||!KINDS.includes(kind)||!blob.size||blob.size>20971520)throw Error('file');
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
    const row={id:crypto.randomUUID(),owner_id:a.id,product_key:kind,title:clean(title,80)||'새 시안',format_label:clean(format,120)||'업체 협의',file_name:clean(fileName,180)||('design.'+ext),file_extension:ext,sha256:sha,byte_size:blob.size};
    const ins=await req(a,'/rest/v1/print_design_library',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify(row)});
    if(ins.status===409){const r=await req(a,'/rest/v1/print_design_library?select=id&owner_id=eq.'+a.id+'&sha256=eq.'+sha+'&product_key=eq.'+kind+'&limit=1');const j=r.ok?await r.json():[];if(uuid(j[0]?.id))return j[0].id;throw Error('insert');}
    if(!ins.ok)throw Error(ins.status===403?'quota':'insert');
    const up=await req(a,'/storage/v1/object/ekodi-print-designs/'+a.id+'/'+row.id+'/original.'+ext,{method:'POST',headers:{'content-type':blob.type,'x-upsert':'false'},body:blob});
    if(!up.ok&&up.status!==409)throw Error('upload');
    return row.id;
  };
})();
(()=>{
const view=document.body&&document.body.dataset?document.body.dataset.printView:'';
const root=document.getElementById('printHub');
if(!root||!['designs','orders','status'].includes(view))return;
const API='https://renzehysxirjilvdxacv.supabase.co',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',SESSION='sb-renzehysxirjilvdxacv-auth-token';
const KINDS=[['cards','명함'],['banners','현수막'],['flyers','전단지·초대장'],['posters','포스터'],['stickers','스티커'],['booklets','리플릿·책자']];
const KIND=Object.fromEntries(KINDS);
const FORMAT={cards:'명함 90×50 mm',banners:'3000×900 mm',flyers:'A4 210×297 mm',posters:'A3 297×420 mm',stickers:'업체 협의',booklets:'A5 148×210 mm'};
const QTY={cards:[100,200,500],banners:[1,2,3],flyers:[500,1000,2000],posters:[10,50,100],stickers:[100,500,1000],booklets:[100,300,500]};
const UNIT={cards:'매',banners:'개',flyers:'장',posters:'장',stickers:'장',booklets:'부'};
const TYPES={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'};
const STEPS=['접수','견적','승인','제작','배송','완료'];
const uuid=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'');
const clean=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const day=v=>{const d=new Date(v);return isNaN(d)?'':(d.getMonth()+1)+'.'+d.getDate();};
/* 같은 시안(품목 + 괄호·공백을 뺀 제목)은 최신 1건만 보여 준다. 이전 판은 서버에 그대로 남아 복구할 수 있다. */
/* 표시 제목: 승인 원본은 지문(SHA-256)으로 manifest 의 짧은 제목(소속 · 이름)을 쓴다. 저장된 행은 바꾸지 않는다. */
let LABELS=new Map();
async function loadLabels(){try{const r=await fetch('/print/originals/manifest.json',{cache:'no-store',credentials:'omit'});const l=r.ok?await r.json():[];LABELS=new Map((Array.isArray(l)?l:[]).filter(p=>/^[a-f0-9]{64}$/.test(p.hash)&&p.title).map(p=>[p.hash,String(p.title)]));}catch{LABELS=new Map();}}
const titleOf=r=>(r&&LABELS.get(r.sha256))||(r&&r.title)||'';
const norm=t=>clean(t,200).replace(/\([^)]*\)|\[[^\]]*\]/g,'').replace(/\s+/g,'').toLowerCase();
function latestOnly(rows){
  const groups=new Map();
  for(const r of rows){const k=r.product_key+'|'+norm(titleOf(r));if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
  return [...groups.values()].map(g=>{g.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));const top=g[0];
    return Object.assign({},top,{_preview:top.file_extension==='pdf'?(g.find(x=>x.file_extension!=='pdf')||null):null,_versions:g.length,_ids:g.map(x=>x.id)});});
}
/* 희망 납기: 오늘(한국 시간)부터 4일 이후만 */
const DUE_DAYS=4;
function minDue(now=Date.now()){const k=new Date(now+9*3600e3);k.setUTCDate(k.getUTCDate()+DUE_DAYS);return k.toISOString().slice(0,10);}
const dueInput=()=>el('input',{type:'date',min:minDue(),'aria-describedby':'hubDueHint'});
const dueHint=()=>el('small',{class:'hub-hint',id:'hubDueHint',text:'오늘부터 '+DUE_DAYS+'일 이후 날짜만 선택할 수 있습니다 ('+minDue()+'부터).'});
/* 단가 기준 자동 견적: unit-prices.json 에서 소유자가 확정(confirmed:true)한 품목만 금액을 보여 준다. */
let PRICES=null;
async function loadPrices(){try{const r=await fetch('/print/unit-prices.json',{cache:'no-store'});PRICES=r.ok?await r.json():null;}catch{PRICES=null;}}
function areaM2(label){const m=String(label||'').match(/(\d{2,5})\s*[×x*]\s*(\d{2,5})\s*mm/i);return m?(Number(m[1])*Number(m[2]))/1e6:0;}
/* 기본 사양(최저가 기준): 이 사양만 자동 견적·결제. 다른 용지·코팅·후가공은 담당자 문의. */
const BASIC={cards:{paper:'스노우 250g 무코팅',sides:['단면','양면'],finish:'재단만 (90×50)'},flyers:{paper:'아트지 100g',sides:['단면','양면'],finish:'재단만'},
  banners:{paper:'현수막천',sides:['단면'],finish:'열재단'},posters:{paper:'스노우 200g',sides:['단면'],finish:'재단만'},
  stickers:{paper:'아트지 스티커',sides:['단면'],finish:'사각 재단'},booklets:{paper:'스노우 150g',sides:['양면'],finish:'접지'}};
/* 2026-12-09 소유자 지시: 외주처·원가는 내부 정보. 원가 품목의 판매가는 Supabase print_price_quote()가 계산해
   판매가만 돌려준다(관리자에게만 원가·업체 포함). 원가표가 없는 품목만 공개 단가표(items)로 계산한다. 서버 결제 금액도 같은 함수. */
const QUOTES=new Map();
const quoteKey=(k,l,q,s)=>[k,l,q,s||'단면'].join('|');
async function fetchQuote(k,l,q,s){
  const key=quoteKey(k,l,q,s),c=QUOTES.get(key);if(c)return c.p;
  const p=(async()=>{try{const r=await fetch(API+'/rest/v1/rpc/print_price_quote',{method:'POST',cache:'no-store',headers:{apikey:KEY,authorization:'Bearer '+(auth&&auth.token||KEY),'content-type':'application/json'},body:JSON.stringify({p_product:k,p_label:String(l||''),p_qty:Math.trunc(q)||0,p_sides:s||'단면'})});
    return r.ok?await r.json():undefined;}catch{return undefined;}})();
  const entry={p};QUOTES.set(key,entry);entry.v=await p;entry.done=true;return entry.v;
}
function estimate(row,qty,o={}){
  if(!(qty>0))return null;
  const c=QUOTES.get(quoteKey(row.product_key,row.format_label,qty,o.sides));
  if(!c||!c.done)return undefined;                 // 계산 중 — fetchQuote 후 다시 그린다
  if(c.v&&Number(c.v.sale)>0)return Number(c.v.sale);
  if(c.v===undefined)return null;                  // 조회 실패: 담당자 견적
  const p=PRICES&&PRICES.items&&PRICES.items[row.product_key];
  if(!p||p.confirmed!==true||!(Number(p.unit_krw)>0)||!(qty>0))return null;
  const label=String(row.format_label||'');
  if(p.label_match&&!new RegExp(p.label_match).test(label))return null;   // 단가 기준과 다른 규격(예: 다쪽 책자)은 담당자 견적
  const setup=Number(p.setup_krw)||0;let t;
  if(p.basis==='per_m2'){const a=areaM2(label);if(!a)return null;t=setup+a*p.unit_krw*qty;}
  else if(p.basis==='per_100')t=setup+Math.ceil(qty/100)*p.unit_krw;
  else{const n=Number((label.match(/(\d+)\s*분할/)||[])[1])||1;t=setup+p.unit_krw*Math.ceil(qty/n);}   // N분할 재단은 원지 매수 기준
  if(o.sides==='양면'&&Number(p.duplex_factor)>1)t*=Number(p.duplex_factor);
  if(o.color==='흑백'&&Number(p.mono_factor)>0&&Number(p.mono_factor)<1)t*=Number(p.mono_factor);
  return Math.round(saleFromCost(Math.max(t,Number(p.min_krw)||0))/10)*10;
}
/* 단가표 금액은 외주 원가(부가세 포함 소비자가). 판매가(부가세 별도) = 원가 ÷ (1+부가세율) × (1+마진율) */
function saleFromCost(cost){const q=(PRICES&&PRICES.pricing)||{};const vat=Number(q.vat_rate),m=Number(q.margin);
  return q.cost_vat_included?cost/(1+(vat>=0?vat:0.1))*(1+(m>=0?m:0.1)):cost;}
/* 제작비·배송비 (소유자 지시 2026-12-08): 직접 제작 0원 · 제작 의뢰 30,000원(부가세 별도).
   택배 배송비 3,000원(부가세 포함) — 부가세 포함 상품금액 30,000원 이하일 때만, 초과 시 무료. 직접 수령·협의는 0원. */
const FEES=()=>Object.assign({design_request_krw:30000,shipping_krw:3000,free_shipping_over_krw:30000},(PRICES&&PRICES.fees)||{});
function shippingFor(goodsVatIncl,recv){const f=FEES();return recv==='courier'&&goodsVatIncl>0&&goodsVatIncl<=f.free_shipping_over_krw?f.shipping_krw:0;}
function quoteText(print,design,recv){
  if(!print)return '자동 견적 준비 중 · 접수 후 담당자가 견적을 드립니다'+(design?' (제작 의뢰 '+won(design)+' 별도)':'');
  const sub=print+design,inc=withVat(sub),ship=shippingFor(inc,recv);
  return '인쇄 '+won(print)+(design?' + 제작 '+won(design):' · 직접 제작 0원')+' = '+won(sub)+' (부가세 별도) · 부가세 포함 '+won(inc)
    +(recv==='courier'?' · 배송비 '+(ship?won(ship)+' (3만 원 이하 주문)':'무료'):' · 택배 시 3만 원 이하 배송비 3,000원')
    +' · 결제 예정 '+won(inc+ship)+' · 단가 기준 '+PRICES.version;
}
/* 견적을 한눈에: 1줄 결제 예정(큰 글씨) · 2줄 내역 · 3줄 배송·단가 기준 (전체 문장은 aria-label/title) */
function quoteLines(node,main,sub,note,full){
  node.replaceChildren(el('strong',{class:'q-main',text:main}),sub?el('span',{class:'q-sub',text:sub}):null,note?el('small',{class:'q-note',text:note}):null);
  node.setAttribute('aria-label',full);node.title=full;
}
function paintQuote(node,print,design,recv){
  const full=quoteText(print,design,recv);
  if(!print){node.textContent=full;node.removeAttribute('aria-label');return;}
  const sub=print+design,inc=withVat(sub),ship=shippingFor(inc,recv);
  quoteLines(node,'결제 예정 '+won(inc+ship),'인쇄 '+won(print)+' · 제작 '+won(design)+' · 부가세 포함',
    (recv==='courier'?(ship?'배송비 '+won(ship)+' 포함':'배송비 무료'):'택배 시 3만 원 이하 배송비 3,000원')+' · 단가 '+PRICES.version,full);
}
const withVat=v=>Math.round(v*(1+Number((PRICES&&PRICES.pricing&&PRICES.pricing.vat_rate)??0.1))/10)*10;
const estimateText=v=>v?'자동 견적 '+won(v)+' (부가세 별도) · 부가세 포함 '+won(withVat(v))+' · 단가 기준 '+PRICES.version:'자동 견적 준비 중 · 접수 후 담당자가 견적을 드립니다';
function el(tag,attrs={},...kids){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v===undefined||v===null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(v===true)e.setAttribute(k,'');else e.setAttribute(k,String(v));}for(const c of kids.flat())if(c!==null&&c!==undefined&&c!==false)e.append(c);return e;}
function session(){try{const raw=JSON.parse(localStorage.getItem(SESSION)||'null'),s=raw?.currentSession||raw?.session||raw;if(!uuid(s?.user?.id)||!s?.access_token||Number(s.expires_at||0)*1000<Date.now()+30000)return null;return {id:s.user.id,token:s.access_token};}catch{return null}}
async function req(a,path,o={}){return fetch(API+path,{...o,headers:{apikey:KEY,authorization:'Bearer '+a.token,...(o.headers||{})},cache:'no-store'});}
async function json(a,path,o={}){const r=await req(a,path,o);if(!r.ok){const t=await r.text().catch(()=>'');throw Error(/daily_limit/.test(t)?'daily_limit':'http_'+r.status);}const t=await r.text();return t?JSON.parse(t):null;}
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
function designPath(a,row){if(!uuid(row.id)||row.owner_id!==a.id||!['pdf','png','jpg'].includes(row.file_extension))throw Error('invalid_row');return a.id+'/'+row.id+'/original.'+row.file_extension;}
const blobs=new Map();
// Owner delete (RLS 20261207223000: own row/file only). File first while the row still authorizes it, prove it is gone, then the row.
async function deleteDesign(a,row){
  const p=designPath(a,row);
  const del=await req(a,'/storage/v1/object/ekodi-print-designs',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({prefixes:[p]})});
  if(!del.ok)throw Error('delete_file');
  if((await req(a,'/storage/v1/object/authenticated/ekodi-print-designs/'+p)).ok)throw Error('delete_file');
  const r=await req(a,'/rest/v1/print_design_library?id=eq.'+encodeURIComponent(row.id)+'&owner_id=eq.'+encodeURIComponent(a.id),{method:'DELETE',headers:{prefer:'return=representation'}});
  if(!r.ok||(await r.json()).length!==1)throw Error('delete_row');
  blobs.delete(row.id);
}
async function designBlob(a,row){if(blobs.has(row.id))return blobs.get(row.id);const r=await req(a,'/storage/v1/object/authenticated/ekodi-print-designs/'+designPath(a,row));if(!r.ok)throw Error('file');const b=await r.blob();blobs.set(row.id,b);return b;}

const status=root.querySelector('#hubStatus');
function say(t,error=false){status.textContent=t;status.dataset.error=String(error);}
const body=root.querySelector('#hubBody');
let auth=null,designs=[],kind='',ownHashes=new Set(),prepared=[],placed=[];
/* 카드 결제(토스, /print/pay — 서버가 단가표로 금액을 다시 계산) */
const payHref=ids=>'/print/pay/?ids='+ids.filter(uuid).join(',');
const payButton=ids=>el('a',{class:'button primary hub-go hub-pay',href:payHref(ids),text:'카드 결제하기'});

function loginGate(){
  const back=encodeURIComponent('https://ekodi.kr/print/'+view+'/');
  body.replaceChildren(el('div',{class:'hub-empty'},el('a',{class:'button primary',href:'/auth/?site=print&return_to='+back,text:'로그인'})));
}
async function loadDesigns(){
  const rows=await json(auth,'/rest/v1/print_design_library?select=*&owner_id=eq.'+auth.id+'&order=created_at.desc&limit=500');
  const own=(Array.isArray(rows)?rows:[]).filter(r=>r.owner_id===auth.id&&uuid(r.id)&&KIND[r.product_key]);
  ownHashes=new Set(own.map(r=>r.sha256));
  designs=latestOnly(own);
}
/* 최고관리자 전용: 플랫폼이 준비한 승인 원본(/print/originals/manifest.json)을 지문 확인 후 본인 내 시안에 등록.
   같은 제목이면 새 판(최신본)으로 표시되고 이전 판은 보관된다. */
async function loadPrepared(){
  prepared=[];
  try{
    const admin=await json(auth,'/rest/v1/rpc/is_platform_admin',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    if(admin!==true)return;
    const r=await fetch('/print/originals/manifest.json',{cache:'no-store',credentials:'omit'});if(!r.ok)return;
    const list=await r.json();
    prepared=(Array.isArray(list)?list:[]).filter(p=>KIND[p.kind]&&/^[a-f0-9]{64}$/.test(p.hash)&&Number.isInteger(p.bytes)&&/^\/print\/originals\/[a-z0-9-]+\.(?:png|jpg|pdf)$/.test(p.source)&&!ownHashes.has(p.hash));
  }catch{prepared=[];}
}
/* 자동 등록: 최고관리자가 내 시안·인쇄 주문을 열면 아직 없는 승인 원본을 버튼 없이 등록한다.
   한 번 자동 등록한 원본(지문)은 이 브라우저에서 다시 자동 등록하지 않는다 → 직접 삭제한 시안이 되살아나지 않음. */
const AUTO_KEY='ekodi-print-auto-imported';
function autoDone(){try{return new Set(JSON.parse(localStorage.getItem(AUTO_KEY)||'[]'));}catch{return new Set();}}
async function autoImportPrepared(){
  const done=autoDone(),todo=prepared.filter(p=>!done.has(p.hash));
  if(!todo.length)return;
  say('승인 원본 '+todo.length+'건을 내 시안에 자동 등록하는 중…');
  await importPrepared(null,todo);
  try{for(const p of todo)done.add(p.hash);localStorage.setItem(AUTO_KEY,JSON.stringify([...done].slice(-200)));}catch{}
}
async function importPrepared(btn,items=prepared){
  if(btn)btn.disabled=true;let ok=0;const bad=[];
  for(const p of items){
    try{
      const r=await fetch(p.source,{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('source');const b=await r.blob();
      if(b.size!==p.bytes||await sha(b)!==p.hash)throw Error('integrity');
      await window.EKODIPrintSaveDesign({blob:new Blob([b],{type:p.type}),kind:p.kind,title:p.title,format:p.format,fileName:p.name});ok++;
    }catch{bad.push(p.title);}
  }
  await loadDesigns();await loadPrepared();if(view==='designs')renderDesigns();
  say('승인 원본 '+ok+'건 등록'+(bad.length?' · 실패 '+bad.length+'건 다시 시도하세요':''),bad.length>0);
}

/* ---------- 공통: 주문 세부 입력 ---------- */
function orderFields(row,compact=false){
  const qs=QTY[row.product_key]||[1,10,100];
  const qty=el('input',{type:'number',min:1,max:100000,step:1,value:qs[0],class:'hub-qty','aria-label':'수량'});
  const est=el('p',{class:'hub-estimate','aria-live':'polite'});
  const refresh=()=>{const n=Number(qty.value),o={sides:fields.sides.value,color:fields.color.value};let print=estimate(row,n,o);
    if(print===undefined){fetchQuote(row.product_key,row.format_label,n,o.sides).then(()=>{if(Number(qty.value)===n&&fields.sides.value===o.sides)refresh();});est.textContent='견적 계산 중…';est.dataset.priced='false';fields.print=null;return null;}
    const design=fields.design.value==='request'?FEES().design_request_krw:0,v=print?print+design:null;
    fields.print=print;fields.designFee=design;
    paintQuote(est,print,design,fields.recv?fields.recv.value:'');est.dataset.priced=String(!!v);
    // 금액이 바뀔 때만 '견적 확인' 체크를 해제한다 (주문 버튼의 재계산으로는 해제하지 않음)
    const key=String(v)+'|'+(v?shippingFor(withVat(v),fields.recv?fields.recv.value:''):0);if(est.dataset.amount!==key){est.dataset.amount=key;est.dispatchEvent(new Event('estimate'));}return v;};
  qty.addEventListener('input',refresh);
  const unit=UNIT[row.product_key]||'개';
  const step=d=>{const n=Math.min(100000,Math.max(1,(Number(qty.value)||0)+d*(qs[0]>=100?qs[0]:1)));qty.value=n;refresh();};
  const chips=el('span',{class:'hub-chips','aria-label':'빠른 수량 선택'},qs.map(q=>el('button',{type:'button',class:'chip',text:q.toLocaleString('ko-KR')+unit,'aria-label':q.toLocaleString('ko-KR')+unit+'로 설정',onclick:()=>{qty.value=q;refresh();}})));
  const stepper=el('span',{class:'hub-stepper'},el('button',{type:'button',class:'chip',text:'−','aria-label':'수량 줄이기',onclick:()=>step(-1)}),qty,el('span',{class:'hub-unit',text:unit}),el('button',{type:'button',class:'chip',text:'+','aria-label':'수량 늘리기',onclick:()=>step(1)}));
  const sel=(label,opts)=>el('label',{},label,el('select',{},opts.map(o=>el('option',{text:o}))));
  /* 2026-12-09 소유자 지시: 외주처 최저가 기준의 기본 사양으로만 판매한다(다른 용지·후가공은 문의). */
  const B=BASIC[row.product_key]||BASIC.booklets;
  const paper=el('label',{},'용지·재질',el('input',{value:B.paper,readonly:true,'aria-readonly':'true',class:'hub-fixed'}),el('small',{class:'hub-hint',text:'최저가 기본 사양 · 다른 용지·코팅·후가공은 문의'}));
  const sides=sel('면',B.sides);
  const color=sel('색상',['컬러']);
  const design=el('label',{},'디자인',el('select',{},[['self','직접 제작 (0원)'],['request','제작 의뢰 (+30,000원)']].map(([v,t])=>el('option',{value:v,text:t}))));
  const finish=sel('후가공',[B.finish]);
  const fields={qty,est,refresh,paper:paper.querySelector('input'),sides:sides.querySelector('select'),color:color.querySelector('select'),finish:finish.querySelector('select'),design:design.querySelector('select')};
  fields.sides.addEventListener('change',refresh);fields.design.addEventListener('change',refresh);fields.color.addEventListener('change',refresh);
  const qtyLabel=el('label',{},'수량',el('span',{class:'hub-qtyrow'},stepper,chips));
  const grid=el('div',{class:'hub-grid'},qtyLabel,paper,sides,color,finish,design);
  if(!compact){
    fields.due=dueInput();fields.recv=el('select',{},[['discuss','협의'],['pickup','직접 수령'],['courier','택배']].map(([v,t])=>el('option',{value:v,text:t})));
    fields.recv.addEventListener('change',refresh);
    fields.note=el('textarea',{rows:2,maxlength:400,placeholder:'추가 요청 (선택)'});
    /* 내 시안 상세: 입력을 탭 3개로 나눠 한 화면에 보이게 한다 */
    const panes=[['수량·사양',[qtyLabel,paper,sides,color,finish,design]],['납기·수령',[el('label',{},'희망 납기',fields.due,dueHint()),el('label',{},'수령',fields.recv)]],['요청사항',[el('label',{class:'wide'},'요청사항',fields.note)]]];
    const tabs=el('div',{class:'hub-subtabs',role:'tablist'}),wrap=el('div',{class:'hub-tabbed'},tabs);
    panes.forEach(([t,kids],i)=>{
      const pane=el('div',{class:'hub-grid hub-pane',role:'tabpanel',hidden:i!==0},kids);
      const b=el('button',{type:'button',role:'tab',class:'hub-subtab','aria-selected':String(i===0),text:t});
      b.addEventListener('click',()=>{for(const x of tabs.children)x.setAttribute('aria-selected',String(x===b));for(const p of wrap.querySelectorAll('.hub-pane'))p.hidden=p!==pane;});
      tabs.append(b);wrap.append(pane);
    });
    refresh();return {grid:wrap,fields};
  }
  grid.append(est);refresh();
  return {grid,fields};
}
function readFields(f,common){
  const q=Number(f.qty.value);if(!Number.isInteger(q)||q<1||q>100000)throw Error('qty');
  const c=common||{due:f.due?.value||'',recv:f.recv?.value||'discuss',note:f.note?.value||''};
  if(c.due&&(!/^\d{4}-\d{2}-\d{2}$/.test(c.due)||c.due<minDue()))throw Error('due');
  const est=f.refresh?f.refresh():null;
  return {estimate:est,print:f.print||null,designFee:f.designFee||0,designRequest:f.design&&f.design.value==='request',quantity:q,paper:clean(f.paper.value,60),sides:f.sides.value,color:f.color.value,finish:clean(f.finish.value,60)||'없음',due:/^\d{4}-\d{2}-\d{2}$/.test(c.due)?c.due:'',recv:['discuss','pickup','courier'].includes(c.recv)?c.recv:'discuss',note:clean(c.note,400)};
}
async function placeOrder(row,d){
  const id=crypto.randomUUID();
  const notes=[d.designRequest?'디자인 제작 의뢰(30,000원)':'',d.shipping?'택배 배송비 '+won(d.shipping):'','용지 '+(d.paper||'업체 추천'),d.sides,d.color,'후가공 '+d.finish,d.due?'희망 납기 '+d.due:'',d.note].filter(Boolean).join(' · ').slice(0,1000);
  const payload={id,request_key:crypto.randomUUID(),owner_id:auth.id,product_key:row.product_key,service_mode:d.designRequest?'design_and_print':'ready_to_print',
    format_label:clean(row.format_label,120)||FORMAT[row.product_key],quantity:d.quantity,finish:d.finish.slice(0,60),headline:clean(titleOf(row),80),notes,
    design_snapshot:{source:'print_design_library',design_id:row.id,file_name:clean(row.file_name,180),sha256:row.sha256,byte_size:row.byte_size,paper:d.paper,sides:d.sides,color:d.color,due:d.due,estimate_krw:d.estimate||null,print_krw:d.print||null,design_fee_krw:d.designFee||0,shipping_krw:d.shipping||0,price_version:d.estimate?PRICES.version:null},
    fulfillment_mode:d.recv,terms_version:'print-request-2026-12'};
  const r=await req(auth,'/rest/v1/print_requests',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify(payload)});
  if(!r.ok){const t=await r.text().catch(()=>'');throw Error(/daily_limit/.test(t)?'daily_limit':'order');}
  if(d.estimate)placed.push(id);   // 자동 견적 주문은 바로 카드 결제로 이어진다
  // 인쇄 담당자가 받을 수 있게 시안 원본을 주문 파일함에 복사 (실패해도 주문은 유지, 진행 현황에서 표시)
  try{const b=await designBlob(auth,row);const up=await req(auth,'/storage/v1/object/ekodi-print-artwork/'+auth.id+'/'+id+'/'+crypto.randomUUID()+'.'+row.file_extension,{method:'POST',headers:{'content-type':b.type||Object.keys(TYPES).find(k=>TYPES[k]===row.file_extension),'x-upsert':'false'},body:b});return up.ok;}catch{return false;}
}
const orderError=e=>e.message==='due'?'희망 납기는 '+minDue()+' 이후 날짜로 선택하세요.':e.message==='quote'?'자동 견적 금액을 확인했다고 체크해 주세요.':e.message==='daily_limit'?'하루 주문 한도(12건)를 넘었습니다. 내일 다시 신청하세요.':e.message==='qty'?'수량을 확인하세요.':'주문을 접수하지 못했습니다. 다시 시도하세요.';

/* ---------- 내 시안 ---------- */
let previewUrl='';
function kindTabs(onPick){
  const counts=Object.fromEntries(KINDS.map(([k])=>[k,designs.filter(r=>r.product_key===k).length]));
  return el('div',{class:'hub-kinds',role:'tablist'},KINDS.map(([k,n])=>el('button',{type:'button',role:'tab','aria-selected':String(k===kind),class:'hub-kind',onclick:()=>{kind=k;onPick();}},n,counts[k]?el('b',{text:String(counts[k])}):null)));
}
/* PDF 첫 페이지 미리보기 */
/* 플랫폼이 이미 제공하는 pdf.js 4.10.38 (church-pdf.min.mjs, 같은 출처) 재사용 */
async function pdfDoc(blob){
  const pdfjs=await import('/church-pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='/church-pdf.worker.min.mjs';
  return pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false}).promise;
}
async function pdfPage(doc,n,maxW){
  const page=await doc.getPage(n),base=page.getViewport({scale:1}),vp=page.getViewport({scale:Math.min(2.5,maxW/base.width)});
  const c=el('canvas',{class:'hub-pdfpage',width:Math.round(vp.width),height:Math.round(vp.height),role:'img','aria-label':'PDF '+n+'쪽 미리보기'});
  await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
  return c;
}
async function pdfCanvas(blob,maxW=1600){const doc=await pdfDoc(blob);return {canvas:await pdfPage(doc,1,maxW),pages:doc.numPages};}
/* 모든 쪽 미리보기(명함 앞·뒷면 등). 최대 8쪽 */
async function pdfAllPages(blob,maxW=1600){
  const doc=await pdfDoc(blob),n=Math.min(doc.numPages,8),out=[];
  for(let i=1;i<=n;i++)out.push(el('figure',{class:'hub-pdffig'},await pdfPage(doc,i,maxW),el('figcaption',{class:'hub-meta',text:i+' / '+doc.numPages+'쪽'+(doc.numPages===2?(i===1?' · 앞면':' · 뒷면'):'')})));
  return {figs:out,pages:doc.numPages};
}
let previewSeq=0;
async function showDesign(row,box){
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
  const seq=++previewSeq;
  const pv=el('div',{class:'hub-preview',text:'미리보기 불러오는 중…'});
  const {grid,fields}=orderFields(row);
  const confirm=el('label',{class:'hub-confirm',hidden:true},el('input',{type:'checkbox'}),' 금액 확인');
  const ok=confirm.querySelector('input');
  const go=el('button',{type:'button',class:'button primary hub-go',text:'인쇄 주문하기'});
  const gate=()=>{const priced=fields.est.dataset.priced==='true';confirm.hidden=!priced;if(!priced)ok.checked=false;go.disabled=priced&&!ok.checked;go.textContent=priced&&!ok.checked?'금액 확인 후 주문':'인쇄 주문하기';};
  fields.est.addEventListener('estimate',()=>{ok.checked=false;gate();});ok.addEventListener('change',gate);gate();
  go.addEventListener('click',async()=>{go.disabled=true;placed.length=0;try{const d=readFields(fields);if(d.estimate&&!ok.checked)throw Error('quote');d.shipping=d.estimate?shippingFor(withVat(d.estimate),d.recv):0;const attached=await placeOrder(row,d);say('주문 접수 · '+row.title+' '+d.quantity.toLocaleString('ko-KR')+'개'+(d.estimate?' · 견적 '+won(d.estimate):'')+(attached?'':' (파일 첨부 재확인 필요)'));const ids=placed.splice(0);go.replaceWith(ids.length?payButton(ids):el('a',{class:'button primary hub-go',href:'/print/status/',text:'접수됨 · 진행 현황 보기'}));}catch(e){say(orderError(e),true);gate();}});
  const versions=row._versions>1?' · 이전 판 '+(row._versions-1)+'건 보관':'';
  const remove=el('button',{type:'button',class:'button hub-delete',text:'이 시안 삭제'});
  remove.addEventListener('click',async()=>{
    if(!window.confirm('「'+titleOf(row)+'」 시안('+day(row.created_at)+' 판)을 삭제할까요?\n원본 파일도 함께 지워지며 되돌릴 수 없습니다.\n이미 접수한 인쇄 주문에는 영향이 없습니다.'))return;
    remove.disabled=true;
    try{await deleteDesign(auth,row);await loadDesigns();renderDesigns();say('「'+titleOf(row)+'」 시안을 원본 파일과 함께 삭제했습니다.'+(row._versions>1?' 이전 판이 최신본으로 표시됩니다.':''));}
    catch{say('삭제를 끝내지 못했습니다. 잠시 뒤 다시 눌러 주세요. (원본이 먼저 지워졌다면 다시 눌러 목록에서도 정리됩니다)',true);remove.disabled=false;}
  });
  box.replaceChildren(pv,el('p',{class:'hub-meta',text:row.format_label+' · '+row.file_extension.toUpperCase()+' · '+Math.ceil(row.byte_size/1024).toLocaleString('ko-KR')+'KB · '+day(row.created_at)+versions}),grid,remove,el('div',{class:'hub-orderbar'},fields.est,confirm,go));
  try{
    const b=await designBlob(auth,row);if(seq!==previewSeq)return;
    previewUrl=URL.createObjectURL(b);
    if(row.file_extension!=='pdf'){pv.replaceChildren(el('img',{src:previewUrl,alt:titleOf(row),decoding:'async'}));return;}
    const open=el('a',{class:'button hub-open',href:previewUrl,target:'_blank',rel:'noopener',text:'PDF 원본 열기'});
    try{const {figs,pages}=await pdfAllPages(b);if(seq!==previewSeq)return;pv.replaceChildren(...figs,pages>8?el('p',{class:'hub-meta',text:'9쪽부터는 PDF 원본에서 확인하세요.'}):'',open);}
    catch{
      if(row._preview){const img=await designBlob(auth,row._preview);if(seq!==previewSeq)return;pv.replaceChildren(el('img',{src:URL.createObjectURL(img),alt:titleOf(row),decoding:'async'}),open);}
      else pv.replaceChildren(el('p',{text:'PDF 미리보기를 그리지 못했습니다.'}),open);
    }
  }catch{if(seq===previewSeq)pv.textContent='미리보기를 불러오지 못했습니다.';}
}
function renderDesigns(){
  /* 편집기에서 막 저장한 시안(#d=<id>)이면 그 품목 탭과 시안을 바로 연다 */
  const want=(location.hash.match(/^#d=([0-9a-f-]{36})$/i)||[])[1];
  const target=want&&designs.find(r=>r.id===want);
  if(target){kind=target.product_key;history.replaceState(null,'',location.pathname);}
  if(!kind)kind=(KINDS.find(([k])=>designs.some(r=>r.product_key===k))||KINDS[1])[0];
  const list=el('div',{class:'hub-list hub-designtabs',role:'tablist','aria-label':'내 시안'}),detail=el('div',{class:'hub-detail'});
  const file=el('input',{type:'file',accept:'.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',hidden:true});
  file.addEventListener('change',()=>file.files[0]&&upload(file.files[0]).finally(()=>{file.value='';}));
  const rows=designs.filter(r=>r.product_key===kind);
  for(const r of rows){
    const item=el('button',{type:'button',class:'hub-item',role:'tab',title:titleOf(r)},el('strong',{text:titleOf(r)}),el('small',{text:r.format_label+' · '+day(r.created_at)}));
    item.addEventListener('click',()=>{for(const x of list.querySelectorAll('.hub-item'))x.setAttribute('aria-current','false');item.setAttribute('aria-current','true');item.scrollIntoView({block:'nearest',inline:'nearest'});showDesign(r,detail);});
    list.append(item);
  }
  if(!rows.length)list.append(el('p',{class:'hub-empty',text:'시안이 없습니다.'}));
  body.replaceChildren(kindTabs(renderDesigns),el('div',{class:'hub-bar'},el('a',{class:'button',href:'/print/'+(kind==='cards'?'cards':kind)+'/',text:'＋ 새로 만들기'}),el('button',{type:'button',class:'button',text:'＋ 파일 등록',onclick:()=>file.click()}),file,prepared.length?el('button',{type:'button',class:'button primary',text:'준비된 시안 '+prepared.length+'건 등록',onclick:e=>importPrepared(e.currentTarget)}):null),list,detail);
  const pick=target?[...list.querySelectorAll('.hub-item')][rows.indexOf(rows.find(r=>r.id===target.id||norm(titleOf(r))===norm(titleOf(target))))]:null;
  (pick||list.querySelector('.hub-item'))?.click();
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
const reorderId=(()=>{try{const v=new URLSearchParams(location.search).get('reorder');return uuid(v)?v:'';}catch{return '';}})();
const reorderQty=(()=>{try{const n=Math.floor(Number(new URLSearchParams(location.search).get('qty')));return n>0&&n<=1000000?n:0;}catch{return 0;}})();
function renderOrders(){
  const picked=new Map();
  const recvSel=el('select',{},[['discuss','협의'],['pickup','직접 수령'],['courier','택배']].map(([v,t])=>el('option',{value:v,text:t})));
  const submit=el('button',{type:'button',class:'button primary hub-go',disabled:true,text:'주문할 시안을 선택하세요'});
  const total=el('p',{class:'hub-estimate hub-total','aria-live':'polite'});
  const confirm=el('label',{class:'hub-confirm',hidden:true},el('input',{type:'checkbox'}),' 금액 확인');
  const ok=confirm.querySelector('input');
  const gate=()=>{
    const items=[...picked.values()],priced=items.map(x=>x.fields.refresh()).filter(Boolean),sum=priced.reduce((a,b)=>a+b,0);
    const inc=withVat(sum),ship=shippingFor(inc,recvSel.value);
    const totalFull=!items.length?'':priced.length?'자동 견적 합계 '+won(sum)+' (인쇄+제작, 부가세 별도) · 부가세 포함 '+won(inc)+(recvSel.value==='courier'?' · 배송비 '+(ship?won(ship):'무료'):' · 택배 시 3만 원 이하 배송비 3,000원')+' · 결제 예정 '+won(inc+ship)+(priced.length<items.length?' · '+(items.length-priced.length)+'건은 접수 후 담당자 견적':''):'자동 견적 준비 중 · 접수 후 담당자가 견적을 드립니다';
    confirm.hidden=!priced.length;if(!priced.length)ok.checked=false;
    submit.disabled=!items.length||(priced.length>0&&!ok.checked);
    if(items.length&&priced.length)quoteLines(total,'결제 예정 '+won(inc+ship)+' · '+items.length+'건','인쇄+제작 '+won(sum)+' · 부가세 포함'+(priced.length<items.length?' · '+(items.length-priced.length)+'건 담당자 견적':''),recvSel.value==='courier'?(ship?'배송비 '+won(ship)+' 포함':'배송비 무료'):'택배 시 3만 원 이하 배송비 3,000원',totalFull);else{total.textContent=totalFull;total.removeAttribute('aria-label');}
    submit.textContent=!items.length?'주문할 시안을 선택하세요':priced.length&&!ok.checked?'금액 확인 후 주문':items.length+'건 주문 신청';
  };
  const list=el('div',{class:'hub-orderlist'});
  for(const [k,n] of KINDS){
    const rows=designs.filter(r=>r.product_key===k);if(!rows.length)continue;
    const sec=el('section',{class:'hub-ordergroup','data-kind':k},el('h3',{class:'hub-group',text:n}));list.append(sec);
    for(const r of rows){
      const {grid,fields}=orderFields(r,true);grid.hidden=true;
      fields.est.addEventListener('estimate',()=>{if(picked.has(r.id)){ok.checked=false;gate();}});
      const box=el('input',{type:'checkbox'});
      if(reorderId&&(r.id===reorderId||(r._ids||[]).includes(reorderId)))queueMicrotask(()=>{if(reorderQty>0){fields.qty.value=reorderQty;fields.refresh();}box.checked=true;box.dispatchEvent(new Event('change'));box.closest('.hub-orderrow').scrollIntoView({block:'center'});say('이전 주문 시안을 선택했습니다. 수량·납기를 확인하고 주문하세요.');});
      box.addEventListener('change',()=>{grid.hidden=!box.checked;if(box.checked)picked.set(r.id,{row:r,fields});else picked.delete(r.id);ok.checked=false;gate();});
      sec.append(el('div',{class:'hub-orderrow'},el('label',{class:'hub-pick'},box,el('span',{},el('strong',{text:titleOf(r)}),el('small',{text:r.format_label}))),grid));
    }
  }
  if(!designs.length){body.replaceChildren(el('p',{class:'hub-empty'},'시안이 없습니다. ',el('a',{href:'/print/designs/',text:'내 시안'}),'에서 등록하세요.'));return;}
  ok.addEventListener('change',gate);recvSel.addEventListener('change',()=>{ok.checked=false;gate();});
  const due=dueInput(),recv=recvSel,note=el('textarea',{rows:2,maxlength:400,placeholder:'공통 요청 (선택)'});
  /* 내 시안과 같은 탭 구조: 품목 탭(선택 수 표시) → 시안 목록 → 공통 입력 탭 → 하단 고정 주문 바 */
  const groups=[...list.querySelectorAll('.hub-ordergroup')];
  const kinds=[['all','전체',designs.length],...KINDS.filter(([k])=>groups.some(g=>g.dataset.kind===k)).map(([k,n])=>[k,n,designs.filter(r=>r.product_key===k).length])];
  const ktabs=el('div',{class:'hub-kinds',role:'tablist','aria-label':'품목'});
  const pickCount=k=>[...picked.values()].filter(x=>k==='all'||x.row.product_key===k).length;
  const paintTabs=()=>{for(const b of ktabs.children){const c=pickCount(b.dataset.kind);b.querySelector('i').textContent=c?'선택 '+c:'';}};
  for(const [k,n,c] of kinds){
    const b=el('button',{type:'button',role:'tab',class:'hub-kind','data-kind':k,'aria-selected':String(k==='all')},n,el('b',{text:String(c)}),el('i',{class:'hub-picked'}));
    b.addEventListener('click',()=>{for(const x of ktabs.children)x.setAttribute('aria-selected',String(x===b));for(const g of groups){g.hidden=k!=='all'&&g.dataset.kind!==k;g.querySelector('.hub-group').hidden=k!=='all';}});
    ktabs.append(b);
  }
  list.addEventListener('change',paintTabs);
  const cpanes=[['납기·수령',[el('label',{},'희망 납기',due,dueHint()),el('label',{},'수령',recv)]],['요청사항',[el('label',{class:'wide'},'공통 요청사항',note)]]];
  const ctabs=el('div',{class:'hub-subtabs',role:'tablist'}),common=el('div',{class:'hub-tabbed hub-common'},ctabs);
  cpanes.forEach(([t,kids],i)=>{
    const pane=el('div',{class:'hub-grid hub-pane',role:'tabpanel',hidden:i!==0},kids);
    const b=el('button',{type:'button',role:'tab',class:'hub-subtab','aria-selected':String(i===0),text:t});
    b.addEventListener('click',()=>{for(const x of ctabs.children)x.setAttribute('aria-selected',String(x===b));for(const p of common.querySelectorAll('.hub-pane'))p.hidden=p!==pane;});
    ctabs.append(b);common.append(pane);
  });
  submit.addEventListener('click',async()=>{
    if(due.value&&due.value<minDue()){say(orderError(Error('due')),true);return;}
    submit.disabled=true;placed.length=0;let done=0,fail='',noFile=0;
    const sumPriced=[...picked.values()].map(x=>x.fields.refresh()).filter(Boolean).reduce((a,b)=>a+b,0);let shipLeft=shippingFor(withVat(sumPriced),recv.value);
    for(const {row,fields} of [...picked.values()]){
      try{const d=readFields(fields,{due:due.value,recv:recv.value,note:note.value});if(d.estimate&&!ok.checked)throw Error('quote');d.shipping=d.estimate?shipLeft:0;if(!(await placeOrder(row,d)))noFile++;if(d.shipping)shipLeft=0;done++;}
      catch(e){fail=orderError(e);if(['daily_limit','due','quote'].includes(e.message))break;}
    }
    say(done?'주문 '+done+'건 접수'+(noFile?' · 파일 첨부 재확인 '+noFile+'건':'')+(fail?' · '+fail:''):fail,!!fail);
    if(done){const ids=placed.splice(0);submit.replaceWith(ids.length?payButton(ids):el('a',{class:'button primary hub-go',href:'/print/status/',text:'진행 현황 보기'}));}else gate();
  });
  body.replaceChildren(ktabs,list,common,el('div',{class:'hub-orderbar'},total,confirm,submit));
}

/* ---------- 진행 현황 ---------- */
/* 주문/배송조회: 썸네일 · 상태(희망 납기) · 견적 · 재주문 */
const STATUS_TEXT=['접수 완료 · 견적 준비 중','견적 도착 · 승인 대기','견적 승인 · 결제 확인 대기','제작 진행 중','배송 중','제작·배송 완료'];
async function statusThumb(row,box){
  try{const b=await designBlob(auth,row);
    if(row.file_extension!=='pdf'){box.replaceChildren(el('img',{src:URL.createObjectURL(b),alt:'',decoding:'async'}));return;}
    const {canvas}=await pdfCanvas(b,360);box.replaceChildren(canvas);
  }catch{box.textContent=KIND[row.product_key]||'시안';}
}
/* ---------- 발주 관리 (print_service_operators 관리자 전용, 2026-12-09) ----------
   판매가·외주 예상원가·마진을 모두 부가세 별도로 보여 주고, 견적 발행 → (고객 승인) → 입금 확인 → 외주 발주 → 제작 → 발송 → 완료를
   기존 RLS 원장(print_quotes / print_fulfillment_events)에 기록한다. 외주 주문·결제 자체는 관리자가 직접 한다(자동 결제·자동 발주 없음). */
function marginText(r,q){
  const s=r.design_snapshot||{},sale=Number(s.estimate_krw)||0,print=Number(s.print_krw)||sale,design=Number(s.design_fee_krw)||0,cost=q&&Number(q.cost)>0?Number(q.cost):null;
  if(!sale)return '판매가 견적 전 · 마진 계산 불가';
  if(cost===null)return '판매가 '+won(sale)+' (부가세 별도) · 외주 원가 확인필요';
  const m=print-cost;
  return '판매가 '+won(sale)+(design?' (인쇄 '+won(print)+' + 제작 '+won(design)+')':'')+' · 외주 원가 약 '+won(cost)+' · 인쇄 마진 '+won(m)+' ('+Math.round(m/print*100)+'%) · 모두 부가세 별도 · 내부 정보';
}
function vendorSpec(r){const s=r.design_snapshot||{};return [KIND[r.product_key],r.format_label,s.paper,s.sides,s.color,s.finish,Number(r.quantity).toLocaleString('ko-KR')+(UNIT[r.product_key]||'개'),s.due?'희망 납기 '+s.due:'',r.fulfillment_mode==='courier'?'택배':r.fulfillment_mode==='pickup'?'직접 수령':'수령 협의',r.headline].filter(Boolean).join(' / ');}
const NEXT=[['payment_verified','입금 확인','입금자명·거래번호'],['vendor_ordered','외주 발주 완료','외주처 주문번호'],['production_started','제작 시작','메모'],['shipped','발송','송장번호'],['completed','완료','메모']];
function managerPanel(r,quote,accepted,events,refresh,paid){
  const act=el('div',{class:'hub-cardact'}),snap=r.design_snapshot||{};
  const margin=el('p',{class:'hub-margin',text:'외주 원가 확인 중… (내부 정보)'}),vendorLink=el('span');
  const copy=el('button',{type:'button',class:'button',text:'발주 사양 복사'});
  copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(vendorSpec(r));say('발주 사양을 복사했습니다.');}catch{say(vendorSpec(r));}});
  act.append(vendorLink,copy);
  fetchQuote(r.product_key,r.format_label,Number(r.quantity)||0,snap.sides).then(q=>{margin.textContent=marginText(r,q);
    if(q&&q.url)vendorLink.replaceWith(el('a',{class:'button',href:q.url,target:'_blank',rel:'noopener',text:(q.vendor||'외주처')+'에서 주문'}));});
  const record=async(key,label,hint)=>{
    const t=clean(prompt(label+' — '+hint+'을(를) 입력하세요','')||'',200);if(!t)return;
    try{await json(auth,'/rest/v1/print_fulfillment_events',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({request_id:r.id,actor_id:auth.id,event_key:key,evidence_ref:(label+': '+t).slice(0,240)})});say(label+' 기록 완료');refresh();}
    catch{say(label+'을(를) 기록하지 못했습니다. 앞 단계를 먼저 기록하세요.',true);}
  };
  if(paid){
    act.append(el('small',{text:'카드 결제 완료 '+won(paid.amount)+(paid.paidAt?' · '+String(paid.paidAt).slice(0,16).replace('T',' '):'')}));
    const step=!paid.vendor?['vendor','외주 발주 완료','외주처 주문번호']:(!paid.shipped&&r.fulfillment_mode==='courier')?['shipped','발송','송장번호']:!paid.completed?['completed','완료','']:null;
    if(step){const b=el('button',{type:'button',class:'button primary',text:step[1]+' 기록'});
      b.addEventListener('click',async()=>{const ref=step[0]==='completed'?'완료':clean(prompt(step[1]+' — '+step[2]+'을(를) 입력하세요','')||'',200);if(!ref)return;b.disabled=true;
        try{const x=await fetch('/print/pay/api/admin/progress',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+auth.token},body:JSON.stringify({orderId:paid.orderId,step:step[0],ref})});if(!x.ok)throw Error();say(step[1]+' 기록 완료');refresh();}
        catch{say(step[1]+'을(를) 기록하지 못했습니다.',true);b.disabled=false;}});act.append(b);}
  }else if(!quote){
    const sale=Number(snap.estimate_krw)||0;
    if(sale){const inc=withVat(sale),ship=Number(snap.shipping_krw)||0,b=el('button',{type:'button',class:'button primary',text:'견적 발행 '+won(inc+ship)+' (부가세 포함)'});
      b.addEventListener('click',async()=>{b.disabled=true;try{await json(auth,'/rest/v1/print_quotes',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({request_id:r.id,operator_id:auth.id,printing_krw:inc,shipping_krw:ship,quote_notes:'자동 견적 · 단가 기준 '+(PRICES.version||''),valid_until:new Date(Date.now()+7*864e5).toISOString()})});say('견적을 발행했습니다. 고객 승인 후 입금을 확인하세요.');refresh();}catch{say('견적을 발행하지 못했습니다.',true);b.disabled=false;}});
      act.append(b);}
  }else if(!accepted)act.append(el('small',{text:'견적 '+won(quote.total_krw)+' · 고객 승인 대기'}));
  else{const n=NEXT.find(([k])=>!events.has(k)&&!(k==='shipped'&&r.fulfillment_mode!=='courier'));
    if(n){const b=el('button',{type:'button',class:'button primary',text:n[1]+' 기록'});b.addEventListener('click',()=>record(...n));act.append(b);}}
  return el('div',{class:'hub-manager'},margin,act);
}
async function renderStatus(){
  const rows=await json(auth,'/rest/v1/print_requests?select=id,owner_id,product_key,format_label,quantity,headline,notes,fulfillment_mode,design_snapshot,created_at&order=created_at.desc&limit=100');
  const ops=await json(auth,'/rest/v1/print_service_operators?select=role,active&user_id=eq.'+auth.id).catch(()=>[]);
  const manager=Array.isArray(ops)&&ops.some(o=>o.active);
  let pay={items:{}};try{const pr=await fetch('/print/pay/api/status?ids='+rows.map(r=>r.id).filter(uuid).slice(0,100).join(','),{headers:{authorization:'Bearer '+auth.token},cache:'no-store'});if(pr.ok)pay=await pr.json();}catch{}
  const paidOf=id=>(pay.items||{})[id]||null;
  if(!rows.length){body.replaceChildren(el('p',{class:'hub-empty'},'주문이 없습니다. ',el('a',{href:'/print/orders/',text:'인쇄 주문'}),'에서 신청하세요.'));return;}
  const ids=rows.map(r=>r.id).filter(uuid).join(',');const f='request_id=in.('+ids+')';
  const designIds=[...new Set(rows.map(r=>r.design_snapshot&&r.design_snapshot.design_id).filter(uuid))];
  const [quotes,accepts,events,lib]=await Promise.all([json(auth,'/rest/v1/print_quotes?select=id,request_id,total_krw,valid_until&'+f),json(auth,'/rest/v1/print_quote_acceptances?select=request_id&'+f),json(auth,'/rest/v1/print_fulfillment_events?select=request_id,event_key,created_at&'+f+'&order=created_at.asc'),
    designIds.length?json(auth,'/rest/v1/print_design_library?select=id,owner_id,product_key,title,file_extension,file_name,sha256,byte_size&id=in.('+designIds.join(',')+')').catch(()=>[]):Promise.resolve([])]);
  const q=new Map(quotes.map(x=>[x.request_id,x])),acc=new Set(accepts.map(x=>x.request_id)),designOf=new Map((lib||[]).map(x=>[x.id,x]));
  const ev=new Map();for(const e of events){if(!ev.has(e.request_id))ev.set(e.request_id,new Set());ev.get(e.request_id).add(e.event_key);}
  const list=el('div',{class:'hub-statuslist'}),thumbs=[];
  for(const r of rows){
    const e=ev.get(r.id)||new Set(),snap=r.design_snapshot||{};
    const paid=paidOf(r.id);
    const step=paid?(paid.completed?5:paid.shipped?4:paid.vendor?3:2):e.has('completed')?5:e.has('shipped')?4:(e.has('production_started')||e.has('vendor_ordered')||e.has('payment_verified'))?3:acc.has(r.id)?2:q.has(r.id)?1:0;
    const bar=el('ol',{class:'hub-steps'},STEPS.map((s,i)=>el('li',{class:i<=step?'on':'',text:s})));
    const quote=q.get(r.id);let action=null;
    if(quote&&!acc.has(r.id)&&r.owner_id===auth.id){
      const live=new Date(quote.valid_until)>new Date();
      action=live?el('button',{type:'button',class:'button primary',text:'견적 '+won(quote.total_krw)+' 승인'}):el('small',{text:'견적 기한 만료 · 재견적 요청 필요'});
      if(live)action.addEventListener('click',async()=>{action.disabled=true;try{await json(auth,'/rest/v1/print_quote_acceptances',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({request_id:r.id,quote_id:quote.id,owner_id:auth.id,agreed_total_krw:quote.total_krw,terms_version:'print-quote-accept-2026-12'})});say('견적 승인 완료');renderStatus();}catch{say('승인하지 못했습니다. 다시 시도하세요.',true);action.disabled=false;}});
    }
    const price=paid?'카드 결제 완료 '+won(paid.amount)+' (부가세 포함)':quote?won(quote.total_krw):snap.estimate_krw?'자동 견적 '+won(snap.estimate_krw)+' (부가세 별도)':'견적 준비 중';
    if(!paid&&!quote&&snap.estimate_krw&&r.owner_id===auth.id&&pay.payReady!==false)action=el('a',{class:'button primary hub-pay',href:payHref([r.id]),text:'카드 결제'});
    const state=(paid&&step===2?'결제 완료 · 외주 발주 준비 중':STATUS_TEXT[step])+(snap.due&&step<4?' (희망 납기 '+snap.due.replace(/-/g,'.')+')':'');
    const design=designOf.get(snap.design_id),thumb=el('div',{class:'hub-thumb','aria-hidden':'true',text:KIND[r.product_key]||'시안'});
    if(design)thumbs.push([design,thumb]);
    const reorder=uuid(snap.design_id)&&r.owner_id===auth.id?el('a',{class:'button hub-reorder',href:'/print/orders/?reorder='+snap.design_id+'&qty='+Number(r.quantity),text:'재주문'}):null;
    list.append(el('article',{class:'hub-card hub-ordercard'},thumb,
      el('div',{class:'hub-orderinfo'},el('strong',{text:r.headline}),
        el('small',{text:[KIND[r.product_key],r.format_label,snap.paper,snap.sides,Number(r.quantity).toLocaleString('ko-KR')+'개'].filter(Boolean).join(' / ')}),
        el('b',{class:'hub-price',text:price}),el('p',{class:'hub-state'+(step>=5?' done':''),text:state}),
        e.has('issue_opened')?el('p',{class:'hub-issue',text:'확인 필요 사항이 있습니다. 담당자가 연락드립니다.'}):null),
      bar,el('div',{class:'hub-cardact'},action,reorder),manager?managerPanel(r,quote,acc.has(r.id),e,renderStatus,paid):null));
  }
  body.replaceChildren(list);
  for(const [d,t] of thumbs.slice(0,20))await statusThumb(d,t);
}

async function start(){
  auth=session();
  if(!auth){loginGate();return;}
  try{
    if(view==='status'){await loadPrices();await renderStatus();return;}
    await loadLabels();
    await Promise.all([loadDesigns(),loadPrices()]);
    await loadPrepared();
    if(prepared.length)await autoImportPrepared();
    view==='designs'?renderDesigns():renderOrders();
  }catch{say('불러오지 못했습니다. 새로고침해 주세요.',true);}
}
root.hidden=false;
start();
})();
