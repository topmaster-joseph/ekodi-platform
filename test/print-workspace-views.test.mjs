import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {composePrintView,PRINT_VIEWS} from '../scripts/compose-print-views.mjs';

const root=new URL('../',import.meta.url);
const shell=readFileSync(new URL('print-studio/index.html',root),'utf8');
const css=readFileSync(new URL('print-studio/studio.css',root),'utf8');
const build=readFileSync(new URL('scripts/build.mjs',root),'utf8');
const studio=readFileSync(new URL('print-studio/studio.js',root),'utf8');

test('common print menu: 홈(디자인 제작) | 내 시안 | 인쇄 주문 | 진행 현황 with exact-return login',()=>{
  const nav=shell.match(/<nav class="print-tabs"[\s\S]*?<\/nav>/)[0];
  const labels=[...nav.matchAll(/data-print-tab="[^"]+">([^<]+)</g)].map(m=>m[1]);
  assert.deepEqual(labels,['홈','내 시안','인쇄 주문','진행 현황']);
  assert.match(nav,/href="\/print\/status\/" data-print-tab="status"/);
  assert.match(nav,/id="headerPrintLogin"/);
  assert.ok(!nav.includes('/ekodibiz/cards/'),'no separate card service in the menu');
  assert.match(shell,/class="workspace-links"[\s\S]*href="\/print\/designs\/"[\s\S]*href="\/print\/orders\/"/);
});

test('designs and orders pages reuse every server-backed panel with unique DOM ids',()=>{
  for(const view of Object.keys(PRINT_VIEWS)){
    const page=composePrintView(shell,view);
    assert.match(page,new RegExp('<body data-print-view="'+view+'">'));
    assert.match(page,new RegExp('<link rel="canonical" href="https://ekodi.kr/print/'+view+'/">'));
    assert.match(page,/<meta name="robots" content="noindex,nofollow">/);
    for(const id of ['printViewIntro','printDesignLibrary','ownerPrintWorkspace','printOrderForm','dashboardTitle','operatorPanel','headerPrintLogin'])
      assert.ok(page.includes('id="'+id+'"'),view+' '+id);
    assert.ok(page.includes('return_to=https%3A%2F%2Fekodi.kr%2Fprint%2F'+view+'%2F'),view+' login returns to the same workspace');
    const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(ids).size,ids.length,view+' duplicate ids');
  }
  assert.throws(()=>composePrintView('<html></html>','designs'),/contract changed/);
  assert.throws(()=>composePrintView(shell,'admin'),/Unknown print view/);
  assert.match(build,/composePrintView\(shell,view\)/);
});

test('workspace pages hide the proof editor but never the order intake panel',()=>{
  assert.match(css,/body\[data-print-view\] \.hero/);
  assert.match(css,/body\[data-print-view\] #editor/);
  assert.ok(!/body\[data-print-view[^\]]*\] #orderPanel/.test(css),'order intake must remain openable');
  assert.ok(!/body\[data-print-view[^\]]*\] #printDesignLibrary/.test(css),'library visible in both workspaces');
});

function run(path,view){
  const nodes={};const node=id=>nodes[id]||(nodes[id]={id,hidden:false,value:'',dataset:{},textContent:'',innerHTML:'',addEventListener(){},setAttribute(){},querySelectorAll:()=>[]});
  const tabs=['home','studio','designs','orders','status'].map(printTab=>({dataset:{printTab},attributes:{},setAttribute(n,v){this.attributes[n]=v;}}));
  const document={getElementById:node,querySelectorAll:sel=>sel==='[data-print-tab]'?tabs:[],createElement:()=>({}),body:{dataset:view?{printView:view}:{},appendChild(){}}};
  vm.runInNewContext(studio,{document,location:{pathname:path},window:{location:{href:''}},URL:{},Blob,FileReader:class{},setTimeout(){},console});
  return {tabs,nodes};
}
test('studio marks the active tab and does not start the proof editor on workspace pages',()=>{
  for(const view of ['designs','orders','status']){
    const {tabs,nodes}=run('/print/'+view+'/',view);
    assert.deepEqual(tabs.filter(t=>t.attributes['aria-current']).map(t=>t.dataset.printTab),[view]);
    assert.equal(nodes.previewSvg,undefined,view+' editor not initialised');
  }
  assert.match(studio,/const tab = view \|\| 'home'/);
});

test('workspace intro login button hides after sign-in so it cannot loop back to login',()=>{
  const orders=readFileSync(new URL('print-studio/orders.js',root),'utf8');
  for(const view of Object.keys(PRINT_VIEWS))assert.match(composePrintView(shell,view),/<p class="view-login" id="printViewLogin">/);
  const fn=orders.slice(orders.indexOf('function refreshHeader('),orders.indexOf('function refreshHeader(')+500);
  assert.match(fn,/getElementById\('printViewLogin'\)/);
  assert.match(fn,/viewLogin\.hidden=!!auth/);
  assert.match(css,/\.view-login\[hidden\]\{display:none!important\}/);
});
