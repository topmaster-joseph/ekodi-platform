import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const hub=readFileSync(new URL('print-studio/hub.js',root),'utf8');
const css=readFileSync(new URL('print-studio/studio.css',root),'utf8');
const cards=readFileSync(new URL('business-card-studio/cards.js',root),'utf8');
const cardHtml=readFileSync(new URL('business-card-studio/index.html',root),'utf8');
const prices=JSON.parse(readFileSync(new URL('print-studio/unit-prices.json',root),'utf8'));
const pick=(src,name)=>{const i=src.indexOf(name);assert.ok(i>=0,name);let d=0,j=src.indexOf('{',i);for(let k=j;k<src.length;k++){if(src[k]==='{')d++;else if(src[k]==='}'&&!--d)return src.slice(i,k+1);}};

const clean=(v,n)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const helpers=new Function('clean',['const titleOf=r=>r.title;',hub.match(/const norm=.*\n/)[0],pick(hub,'function latestOnly('),'const DUE_DAYS=4;',pick(hub,'function minDue('),'return {latestOnly,minDue};'].join('\n'))(clean);

test('duplicate designs collapse to the newest one, PDF keeps an image sibling for preview',()=>{
  const rows=[
    {id:'a',product_key:'flyers',title:'비비큐 무안청계점·피자마루 목포대점 공동 홍보전단지',file_extension:'png',created_at:'2026-12-07T01:00:00Z'},
    {id:'b',product_key:'flyers',title:'비비큐 무안청계점·피자마루 목포대점 공동 홍보전단지 (인쇄용 PDF)',file_extension:'pdf',created_at:'2026-12-07T02:00:00Z'},
    {id:'c',product_key:'banners',title:'2026 에코디 성탄행사 현수막',file_extension:'pdf',created_at:'2026-12-07T00:00:00Z'},
    {id:'d',product_key:'cards',title:'2026 에코디 성탄행사 현수막',file_extension:'pdf',created_at:'2026-12-07T03:00:00Z'}
  ];
  const out=helpers.latestOnly(rows);
  assert.equal(out.length,3,'same title in a different product is not merged');
  const flyer=out.find(r=>r.product_key==='flyers');
  assert.equal(flyer.id,'b');assert.equal(flyer._versions,2);assert.equal(flyer._preview.id,'a');
  assert.match(hub,/designs=latestOnly\(/);
});

test('due date: today (KST) + 4 days is the earliest, enforced on input and on submit',()=>{
  assert.equal(helpers.minDue(Date.parse('2026-12-07T13:47:00Z')),'2026-12-11');
  assert.equal(helpers.minDue(Date.parse('2026-12-07T15:30:00Z')),'2026-12-12','after KST midnight');
  assert.match(hub,/type:'date',min:minDue\(\)/);
  assert.ok(!/el\('input',\{type:'date'\}\)/.test(hub),'no unrestricted date input left');
  assert.match(hub,/c\.due<minDue\(\)\)\)throw Error\('due'\)/);
});

test('auto quote shows only owner-confirmed unit prices and must be acknowledged before ordering',()=>{
  assert.equal(prices.vat,'별도');
  for(const [k,v] of Object.entries(prices.items)){assert.equal(v.confirmed,true,k);assert.ok(v.unit_krw>0&&v.min_krw>0,k);}
  assert.match(hub,/p\.confirmed!==true/);
  assert.match(hub,/if\(d\.estimate&&!ok\.checked\)throw Error\('quote'\)/);
  assert.match(hub,/estimate_krw:d\.estimate\|\|null,print_krw:d\.print\|\|null,design_fee_krw:/);
  assert.match(hub,/fetch\('\/print\/unit-prices\.json'/);
});

test('sub-category tabs stay on screen and PDFs preview through the same-origin pdf.js',()=>{
  assert.match(css,/\.hub-kinds\{position:sticky;top:0/);
  assert.match(hub,/import\('\/church-pdf\.min\.mjs'\)/);
  assert.match(hub,/workerSrc='\/church-pdf\.worker\.min\.mjs'/);
  assert.match(hub,/isEvalSupported:false/);
});

test('card studio previews the picked card and saves it to 내 시안 (own RLS row, no duplicate original)',()=>{
  assert.match(cardHtml,/id="pickPreview"/);
  assert.match(cardHtml,/id="saveDesign" disabled>내 시안에 저장/);
  assert.match(cards,/\$\('pickPreview'\)\.innerHTML=/);
  assert.match(cards,/product_key=eq\.cards&sha256=eq\./);
  assert.match(cards,/owner_id:a\.id,product_key:'cards'/);
  assert.match(cards,/ekodi-print-designs\/'\+a\.id\+'\/'\+row\.id\+'\/original\.pdf'/);
  assert.match(cards,/\$\('saveDesign'\)\.disabled=!good/);
});

test('estimate: vendor items wait for the server quote (sale only); items without a cost row use the public table',()=>{
  const PRICES=prices,auth=null,API='x',KEY='k',areaM2=l=>{const m=String(l||'').match(/(\d{2,5})\s*[×x*]\s*(\d{2,5})\s*mm/i);return m?(Number(m[1])*Number(m[2]))/1e6:0;};
  const saleFromCost=c=>c/1.1*1.1;
  const src=hub.slice(hub.indexOf('const QUOTES=new Map();'),hub.indexOf('\n}\n',hub.indexOf('function estimate('))+2);
  const {estimate,QUOTES,quoteKey}=new Function('PRICES','auth','API','KEY','areaM2','saleFromCost',src+'return {estimate,QUOTES,quoteKey};')(PRICES,auth,API,KEY,areaM2,saleFromCost);
  const card={product_key:'cards',format_label:'명함 90×50 mm'};
  assert.equal(estimate(card,500,{sides:'단면'}),undefined,'pending until the server answers');
  QUOTES.set(quoteKey('cards','명함 90×50 mm',500,'단면'),{done:true,v:{sale:6010}});
  assert.equal(estimate(card,500,{sides:'단면'}),6010);
  QUOTES.set(quoteKey('cards','명함 90×50 mm',700,'단면'),{done:true,v:undefined});
  assert.equal(estimate(card,700,{sides:'단면'}),null,'quote outage → 담당자 견적');
  const bk={product_key:'booklets',format_label:'A4 3단 접지 리플릿 · 297×210 mm'};
  QUOTES.set(quoteKey(bk.product_key,bk.format_label,500,'양면'),{done:true,v:null});
  assert.ok(estimate(bk,500,{sides:'양면'})>0,'no cost row → public table');
});

test('진행 현황 shows thumbnail, state with due date, estimate and a 재주문 link that preselects the design and quantity',()=>{
  assert.match(hub,/select=id,owner_id,product_key,format_label,quantity,headline,notes,fulfillment_mode,design_snapshot,created_at/);
  assert.match(hub,/'\/print\/orders\/\?reorder='\+snap\.design_id\+'&qty='\+Number\(r\.quantity\)/);
  assert.match(hub,/r\.id===reorderId\|\|\(r\._ids\|\|\[\]\)\.includes\(reorderId\)/);
  assert.match(hub,/' \(희망 납기 '\+snap\.due/);
  assert.match(hub,/pdfCanvas\(b,360\)/);
});

test('approved card originals (6) are offered as prepared originals with verified fingerprints',async()=>{
  const {createHash}=await import('node:crypto');
  const m=JSON.parse(readFileSync(new URL('print-studio/originals/manifest.json',root),'utf8'));
  const cardsM=m.filter(p=>p.kind==='cards');
  assert.equal(cardsM.length,6);
  for(const p of cardsM){
    const b=readFileSync(new URL('print-studio'+p.source.replace('/print',''),root));
    assert.equal(b.length,p.bytes,p.title);assert.equal(createHash('sha256').update(b).digest('hex'),p.hash,p.title);
    assert.equal(b.subarray(0,5).toString(),'%PDF-');assert.match(p.title,/^.+ · [가-힣]{2,4}$/,'소속 · 이름');assert.doesNotMatch(p.title,/명함|회장|팀장|목사/);assert.equal(p.format,'명함 양면 90×50 mm');
  }
});

test('super-admin: approved originals register automatically (no button), once per original so deleted ones stay deleted',()=>{
  assert.match(hub,/await loadPrepared\(\);\n    if\(prepared\.length\)await autoImportPrepared\(\);/);
  assert.match(hub,/todo=prepared\.filter\(p=>!done\.has\(p\.hash\)\)/);
  assert.match(hub,/localStorage\.setItem\(AUTO_KEY/);
  assert.match(hub,/if\(admin!==true\)return;/,'only the server-verified platform admin');
  assert.match(hub,/if\(b\.size!==p\.bytes\|\|await sha\(b\)!==p\.hash\)throw Error\('integrity'\)/,'fingerprint check before saving');
});

test('card titles are 소속 · 이름 and PDF previews show every page (명함 앞·뒷면)',()=>{
  assert.match(hub,/const titleOf=r=>\(r&&LABELS\.get\(r\.sha256\)\)\|\|\(r&&r\.title\)/);
  assert.match(hub,/headline:clean\(titleOf\(row\),80\)/);
  assert.match(hub,/await pdfAllPages\(b\)/);
  assert.match(hub,/i===1\?' · 앞면':' · 뒷면'/);
  assert.match(cards,/function cardTitle\(\)\{const c=STORE\[active\];return \(String\(c\.title\)/);
  assert.doesNotMatch(cards,/\+' 명함';\}/);
});

test('design fee 0원 self / 30,000원 request and courier shipping 3,000원 only up to 30,000원 (VAT incl.)',()=>{
  assert.deepEqual([prices.fees.design_request_krw,prices.fees.shipping_krw,prices.fees.free_shipping_over_krw],[30000,3000,30000]);
  const PRICES=prices,won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
  const src=['const FEES=',hub.slice(hub.indexOf('const FEES='),hub.indexOf('const withVat='))].join('').replace(/^const FEES=const FEES=/,'const FEES=');
  const wv=hub.match(/const withVat=.*\n/)[0];
  const {shippingFor,quoteText}=new Function('PRICES','won',src+wv+'return {shippingFor,quoteText};')(PRICES,won);
  assert.equal(shippingFor(30000,'courier'),3000);assert.equal(shippingFor(30001,'courier'),0);
  assert.equal(shippingFor(3300,'pickup'),0);assert.equal(shippingFor(3300,'discuss'),0);
  assert.match(quoteText(3000,0,'courier'),/인쇄 3,000원 · 직접 제작 0원 = 3,000원 \(부가세 별도\) · 부가세 포함 3,300원 · 배송비 3,000원/);
  assert.match(quoteText(3000,0,'courier'),/결제 예정 6,300원/);
  assert.match(quoteText(14400,30000,'courier'),/제작 30,000원 = 44,400원.*배송비 무료.*결제 예정 48,840원/);
  assert.match(hub,/service_mode:d\.designRequest\?'design_and_print':'ready_to_print'/);
  assert.match(hub,/design_fee_krw:d\.designFee\|\|0,shipping_krw:d\.shipping\|\|0/);
  assert.match(hub,/if\(d\.shipping\)shipLeft=0;/,'combined order pays shipping once');
});

test('manager 발주 관리: margin and vendor come only from the server quote for managers (internal), ledger via RLS only',()=>{
  const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
  const src=hub.slice(hub.indexOf('function marginText('),hub.indexOf('function vendorSpec('));
  const {marginText}=new Function('won',src+'return {marginText};')(won);
  const card={product_key:'cards',format_label:'명함 90×50 mm',quantity:500,design_snapshot:{estimate_krw:6010,print_krw:6010}};
  assert.equal(marginText(card,{sale:6010,cost:2900,vendor:'V'}),'판매가 6,010원 · 외주 원가 약 2,900원 · 인쇄 마진 3,110원 (52%) · 모두 부가세 별도 · 내부 정보');
  assert.match(marginText(card,{sale:6010}),/외주 원가 확인필요/,'non-managers never receive cost');
  assert.match(hub,/fetchQuote\(r\.product_key,r\.format_label,Number\(r\.quantity\)\|\|0,snap\.sides\)\.then\(q=>\{margin\.textContent=marginText\(r,q\);/);
  assert.match(hub,/print_service_operators\?select=role,active&user_id=eq\./);
  assert.match(hub,/\/rest\/v1\/print_quotes',\{method:'POST'/);
  assert.match(hub,/\/rest\/v1\/print_fulfillment_events',\{method:'POST'/);
  assert.doesNotMatch(hub,/tosspayments|https:\/\/(?!renzehysxirjilvdxacv)[a-z0-9.-]+\.(co\.kr|me|it)/i,'no outside vendor links or payment SDK in the public bundle');
});


test('premium compact home: photoreal CSS mockups (no stock photos) for all six products',()=>{
  const html=readFileSync(new URL('../print-studio/index.html',import.meta.url),'utf8');
  for(const k of ['cards','banners','flyers','posters','stickers','booklets'])assert.match(html,new RegExp(`data-product="${k}"><span class="mock mock-${k}" aria-hidden="true"><i></i><i></i><i></i></span>`));
  assert.doesNotMatch(html,/class="symbol"/);
  assert.match(css,/\.mock\{position:relative;display:block;width:100%;height:92px;/);
  assert.match(css,/\.hero\[data-luxe\]\{/);
  assert.doesNotMatch(css,/url\(https?:/,'no external images');
});
