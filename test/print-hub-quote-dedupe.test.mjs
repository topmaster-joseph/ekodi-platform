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
const helpers=new Function('clean',[hub.match(/const norm=.*\n/)[0],pick(hub,'function latestOnly('),'const DUE_DAYS=4;',pick(hub,'function minDue('),'return {latestOnly,minDue};'].join('\n'))(clean);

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
  assert.match(hub,/estimate_krw:d\.estimate\|\|null,price_version:/);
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

test('confirmed unit prices give market-competitive quotes (VAT 별도, 2026-12-08)',()=>{
  const PRICES=prices;
  const est=new Function('PRICES',[hub.match(/function areaM2\(.*\n/)[0],hub.slice(hub.indexOf('function estimate('),hub.indexOf('\n}\n',hub.indexOf('function estimate('))+2),'return estimate;'].join('\n'))(PRICES);
  const q=(product_key,format_label,qty,o)=>est({product_key,format_label},qty,o);
  assert.equal(q('banners','3000×1000 mm',1),39000);
  assert.equal(q('banners','3000×900 mm',2),70200);
  assert.equal(q('cards','명함 양면 90×50 mm',200,{sides:'양면'}),9000);
  assert.equal(q('cards','명함 양면 90×50 mm',500,{sides:'양면'}),15000);
  assert.equal(q('cards','명함 90×50 mm',200,{sides:'단면'}),7200);
  assert.equal(q('flyers','A4 210×297 mm',4000,{sides:'단면'}),58000);
  assert.equal(q('flyers','A4 210×297 mm',4000,{sides:'양면'}),77100);
  assert.equal(q('flyers','A4 세로 4분할 재단 · 원지 210×297 mm',4000,{sides:'단면'}),31000,'4분할 = 원지 1,000장');
  assert.equal(q('posters','A2 420×594 mm',100,{sides:'단면'}),129800);
  assert.equal(q('stickers','업체 협의',1000),18000);
  assert.equal(q('booklets','A4 3단 접지 리플릿 · 297×210 mm',1000,{sides:'양면'}),220000);
  assert.equal(q('booklets','A5 148×210 mm',100),null,'다쪽 책자는 담당자 견적');
  assert.equal(q('posters','업체 협의',10),null,'크기를 모르면 담당자 견적');
  assert.match(hub,/estimate\(row,Number\(qty\.value\),\{sides:fields\.sides\.value,color:fields\.color\.value\}\)/);
});
