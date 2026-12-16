import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {composePrintView,PRINT_VIEWS} from '../scripts/compose-print-views.mjs';
const root=new URL('../',import.meta.url);
const hub=readFileSync(new URL('print-studio/hub.js',root),'utf8');
const shell=readFileSync(new URL('print-studio/index.html',root),'utf8');
const css=readFileSync(new URL('print-studio/studio.css',root),'utf8');

test('three hub views exist: 내 시안 · 인쇄 주문 · 진행 현황',()=>{
  assert.deepEqual(Object.keys(PRINT_VIEWS).sort(),['designs','orders','status']);
  for(const v of ['designs','orders','status']){const page=composePrintView(shell,v);assert.match(page,new RegExp('<body data-print-view="'+v+'">[\\s\\S]*id="printHub"'));assert.match(page,/<script defer src="\/print\/hub\.js"><\/script>/);}
  assert.match(hub,/\['designs','orders','status'\]\.includes\(view\)/);
});
test('workspace pages show only the hub (operator panels only on 진행 현황); home hides duplicate panels',()=>{
  assert.match(css,/body\[data-print-view\] main>section:not\(#printHub\)/);
  assert.match(css,/body\[data-print-view\]:not\(\[data-print-view="status"\]\) #operatorPanel/);
  for(const id of ['#adminPrintOrder','.workspace-links','#ownerPrintWorkspace','#printDesignLibrary','section[aria-labelledby="dashboardTitle"]'])
    assert.ok(css.includes('body:not([data-print-view]) '+id),id);
});
test('order intake writes the existing RLS ledger only: own row, fixed terms, no payment or vendor call',()=>{
  assert.match(hub,/'\/rest\/v1\/print_requests',\{method:'POST'/);
  assert.match(hub,/owner_id:auth\.id,product_key:row\.product_key,service_mode:d\.designRequest\?'design_and_print':'ready_to_print'/);
  assert.match(hub,/terms_version:'print-request-2026-12'/);
  assert.match(hub,/design_snapshot:\{source:'print_design_library',design_id:row\.id/);
  assert.match(hub,/ekodi-print-artwork\/'\+auth\.id\+'\/'\+id\+'\/'\+crypto\.randomUUID\(\)/);
  assert.doesNotMatch(hub,/payments|toss/);
  const customer=hub.slice(0,hub.indexOf('function managerPanel('))+hub.slice(hub.indexOf('async function renderStatus('));
  assert.doesNotMatch(customer,/print_fulfillment_events',\{method|print_quotes',\{method/,'only the RLS-gated manager panel records quotes/fulfillment');
  assert.match(hub,/daily_limit/);
});
test('designs list → preview → details → 인쇄 주문하기, and batch order from the full list',()=>{
  assert.match(hub,/text:'인쇄 주문하기'/);
  for(const f of ['용지·재질','면','색상','후가공','요청사항'])assert.ok(hub.includes("'"+f+"'"),f);
  assert.match(hub,/items\.length\+'건 주문 신청'/);
  assert.match(hub,/const STEPS=\['접수','견적','승인','제작','배송','완료'\]/);
  assert.match(hub,/r\.owner_id===auth\.id\)\{/,'quote approval only on own request');
  assert.match(hub,/terms_version:'print-quote-accept-2026-12'/);
});
test('hub renders text via textContent/DOM only (no innerHTML of user data)',()=>{
  assert.doesNotMatch(hub,/innerHTML/);
});

test('home editor saves the design straight into 내 시안 and opens it there for ordering',()=>{
  const studio=readFileSync(new URL('print-studio/studio.js',root),'utf8');
  assert.match(shell,/<button type="button" class="primary" id="saveToDesigns">내 시안에 저장<\/button>/);
  assert.match(shell,/id="requestQuote" disabled hidden/,'legacy quote request is replaced by 내 시안 ordering');
  assert.match(studio,/window\.EKODIPrintSaveDesign\(\{blob,kind:category,title:d\.headline,format:d\.label/);
  assert.match(studio,/location\.href='\/print\/designs\/#d='\+id/);
  assert.match(studio,/Math\.min\(300\/25\.4,6000\/Math\.max\(d\.width,d\.height\)\)/,'print PNG capped at 300 PPI / 6000 px');
  assert.match(hub,/window\.EKODIPrintSaveDesign=async function/);
  assert.match(hub,/'\/storage\/v1\/object\/ekodi-print-designs\/'\+a\.id\+'\/'\+row\.id\+'\/original\.'\+ext/);
  assert.match(hub,/location\.hash\.match\(\/\^#d=/);
});

test('super admin can register prepared originals (new 판 of the same title) from 내 시안, hash-checked',()=>{
  assert.match(hub,/rpc\/is_platform_admin/);
  assert.match(hub,/if\(admin!==true\)return;/);
  assert.match(hub,/fetch\('\/print\/originals\/manifest\.json'/);
  assert.match(hub,/b\.size!==p\.bytes\|\|await sha\(b\)!==p\.hash/);
  assert.match(hub,/!ownHashes\.has\(p\.hash\)/);
  const manifest=JSON.parse(readFileSync(new URL('print-studio/originals/manifest.json',root),'utf8'));
  for(const p of manifest){
    const b=readFileSync(new URL('print-studio'+p.source.replace(/^\/print/,''),root));
    assert.equal(b.length,p.bytes,p.name);
  }
});

test('내 시안 detail is tabbed: design tabs, 3 input tabs, sticky order bar, quantity stepper with units',()=>{
  assert.match(hub,/class:'hub-list hub-designtabs',role:'tablist'/);
  assert.match(hub,/el\('div',\{class:'hub-grid hub-pane'\},qtyLabel,paper,sides,color,finish,design\)/);
  assert.doesNotMatch(hub,/'납기·수령'/,'납기·수령 입력은 삭제(소유자 지시 2026-12-09)');
  assert.match(hub,/const UNIT=\{cards:'매',banners:'개',flyers:'장'/);
  assert.match(hub,/text:q\.toLocaleString\('ko-KR'\)\+unit/,'quick quantity chips show the unit');
  assert.match(hub,/'aria-label':'수량 줄이기'/);
  assert.match(css,/\.hub-orderbar\{position:sticky;bottom:0/);
  assert.match(css,/@media \(max-width:760px\)\{\.hub-orderbar\{bottom:calc\(64px/);
});

test('인쇄 주문 uses the same tab layout: 품목 탭 with picked count, 공통 입력 탭, sticky order bar',()=>{
  assert.match(hub,/const kinds=\[\['all','전체',designs\.length\]/);
  assert.match(hub,/'시안 '\+counts\[k\]\+\(c\?' · 선택 '\+c:''\)/);
  assert.match(hub,/body\.replaceChildren\(ktabs,list,el\('div',\{class:'hub-orderbar'\},total,note,confirm,submit\)\)/,'요청사항은 하단 주문 바(장바구니)');
});

test('estimates render as lines (결제 예정 first) with word-unit wrapping; full sentence kept as aria-label',()=>{
  assert.match(hub,/function quoteLines\(node,main,sub,note,full\)/);
  assert.match(hub,/'결제 예정 '\+won\(inc\+ship\)/);
  assert.match(hub,/node\.setAttribute\('aria-label',full\)/);
  assert.match(css,/\.print-hub\{word-break:keep-all/);
  assert.match(hub,/'금액 확인 후 주문'/);
});

test('empty estimate lines are skipped (never rendered as "null")',()=>{
  assert.match(hub,/note\?el\('small',\{class:'q-note',text:note\}\):null\]\.filter\(Boolean\)\)/);
});

test('품목 카드는 홈과 같은 실사형 mock 카드, 단가는 버전 코드 대신 1개·1장당 금액, 미리보기 왼쪽 정렬',()=>{
  assert.match(hub,/el\('span',\{class:'mock mock-'\+k,'aria-hidden':'true'\},el\('i'\),el\('i'\),el\('i'\)\)/);
  assert.match(hub,/el\('nav',\{class:'products hub-products',role:'tablist'/);
  assert.match(hub,/function unitPrice\(total,qty,unit\)/);
  assert.doesNotMatch(hub,/'단가 '\+PRICES\.version/);
  assert.match(css,/\.hub-preview\{text-align:left\}/);
});
