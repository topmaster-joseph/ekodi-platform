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
  for(const [k,v] of Object.entries(prices.items)){assert.equal(v.confirmed,true,k);assert.ok(v.unit_krw>0&&v.min_krw>0&&v.source,k);}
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

test('sale price: 와우프레스 원가 × 1.2, 최소 마진 3,000원 (2026-12-09); 원가 미확인 품목은 시장 단가',()=>{
  const PRICES=prices;
  assert.deepEqual([prices.pricing.cost_vat_included,prices.pricing.vat_rate,prices.pricing.margin],[true,0.1,0.1]);
  const fn=hub.slice(hub.indexOf('function vendorCostOf('),hub.indexOf('\n}\n',hub.indexOf('function estimate('))+2);
  const sale=hub.slice(hub.indexOf('function saleFromCost('),hub.indexOf('}\n',hub.indexOf('function saleFromCost('))+2);
  const est=new Function('PRICES',[hub.match(/function areaM2\(.*\n/)[0],fn,sale,'return estimate;'].join('\n'))(PRICES);
  const q=(product_key,format_label,qty,o)=>est({product_key,format_label},qty,o);
  assert.equal(q('cards','명함 양면 90×50 mm',500,{sides:'양면'}),6480,'원가 3,480원 + 최소 마진 3,000원');
  assert.equal(q('cards','명함 양면 90×50 mm',1000,{sides:'양면'}),9960);
  assert.equal(q('cards','명함 90×50 mm',100,{sides:'단면'}),5900,'와우프레스 최소 2,900원 + 3,000원');
  assert.equal(q('flyers','A4 210×297 mm',2000,{sides:'단면'}),13000);
  assert.equal(q('flyers','A4 210×297 mm',4000,{sides:'단면'}),24000);
  assert.equal(q('flyers','A4 세로 4분할 재단 · 원지 210×297 mm',4000,{sides:'단면'}),13000,'4분할 = 원지 1,000장 → 최소 원가 10,000원');
  assert.equal(q('booklets','A4 3단 접지 리플릿 · 297×210 mm',500,{sides:'양면'}),105000);
  assert.equal(q('posters','A2 420×594 mm',100,{sides:'단면'}),62990);
  assert.equal(q('stickers','업체 협의',1000),10500);
  assert.equal(q('banners','5000×900 mm',1),16090);
  assert.equal(q('booklets','A5 148×210 mm',100),null,'다쪽 책자는 담당자 견적');
  assert.equal(q('posters','업체 협의',10),null,'크기를 모르면 담당자 견적');
  for(const [k,v] of Object.entries(prices.items))assert.ok(v.source.length>10,k+' cost basis cited');
  assert.match(hub,/부가세 포함 '\+won\(withVat\(v\)\)/);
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

test('manager 발주 관리: VAT-excluded sale / vendor cost / margin, existing RLS ledger only, no auto payment or vendor call',()=>{
  const v=prices.vendor;
  assert.deepEqual(['cards','flyers','banners','stickers','posters'].map(k=>v.items[k].vendor),['와우프레스','와우프레스','오프린트미','블루페이퍼','인쇄소 최저가(7곳 비교)']);
  for(const k of ['cards','flyers','banners','posters','stickers','booklets'])assert.match(v.items[k].url,/^https:\/\//);
  const PRICES=prices,won=n=>Number(n||0).toLocaleString('ko-KR')+'원',KIND={cards:'명함',banners:'현수막',flyers:'전단지'};
  const areaM2=label=>{const m=String(label||'').match(/(\d{2,5})\s*[×x*]\s*(\d{2,5})\s*mm/i);return m?(Number(m[1])*Number(m[2]))/1e6:0;};
  const src=hub.slice(hub.indexOf('function vendorCostOf('),hub.indexOf('function saleFromVendor('))+hub.slice(hub.indexOf('function vendorCost('),hub.indexOf('function vendorSpec('));
  const {vendorCost,marginText}=new Function('PRICES','won','areaM2','KIND',src+'return {vendorCost,marginText};')(PRICES,won,areaM2,KIND);
  const card={product_key:'cards',format_label:'명함 90×50 mm',quantity:500,design_snapshot:{estimate_krw:7200,print_krw:7200}};
  assert.equal(vendorCost(card),2900);
  assert.equal(marginText(card),'판매가 7,200원 · 외주 원가 약 2,900원 · 마진 4,300원 (60%) · 모두 부가세 별도');
  assert.equal(vendorCost({product_key:'banners',format_label:'5000×900 mm',quantity:1,design_snapshot:{}}),13090);
  assert.match(marginText({product_key:'booklets',format_label:'A5 148×210 mm',quantity:100,design_snapshot:{estimate_krw:11240}}),/외주 원가 확인필요/);
  assert.match(hub,/print_service_operators\?select=role,active&user_id=eq\./);
  assert.match(hub,/\/rest\/v1\/print_quotes',\{method:'POST'/);
  assert.match(hub,/\/rest\/v1\/print_fulfillment_events',\{method:'POST'/);
  assert.doesNotMatch(hub,/tosspayments|wowpress\.co\.kr\/api|fetch\([^)]*wowpress/i,'no automatic payment or vendor API call from the browser');
});
