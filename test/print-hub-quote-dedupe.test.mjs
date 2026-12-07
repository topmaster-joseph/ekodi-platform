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
  for(const [k,v] of Object.entries(prices.items))assert.equal(v.confirmed,false,k+' stays unconfirmed until the owner approves');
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
