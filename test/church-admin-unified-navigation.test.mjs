import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {CHURCH_ADMIN_MENU,mountChurchAdminNavigation,CHURCH_ADMIN_NAV_CSS} from '../church-admin-navigation.js';
import {churchPastorAdminPage,churchPastorAdminScript} from '../church-pastor-admin-page.js';
import {workspaceAdminCss,workspaceAdminScript} from '../workspace-admin-page.js';

function node(){
  return {
    children:[],dataset:{},attributes:{},hidden:false,textContent:'',className:'',
    classList:{items:new Set(),add(name){this.items.add(name)},contains(name){return this.items.has(name)}},
    setAttribute(key,value){this.attributes[key]=value},
    append(...children){this.children.push(...children)},
    replaceChildren(...children){this.children=children}
  };
}
test('single church navigation registry owns all common and dedicated routes exactly once',()=>{
  const seen=new Set();
  assert.deepEqual([...new Set(CHURCH_ADMIN_MENU.map(group=>group.scope))],['common','dedicated']);
  for(const group of CHURCH_ADMIN_MENU){
    assert.ok(group.tabs.length>0,group.id);
    for(const tab of group.tabs){
      assert.ok(!seen.has(tab.key),'duplicate route: '+tab.key);
      seen.add(tab.key);
      assert.ok(['church','workspace'].includes(tab.owner));
      assert.match(tab.capability,/^[a-zA-Z]+$/);
    }
  }
  for(const key of ['services','publishing','confirmations','worship','care','calendar','offerings','banking','accounting','receipts','reports','access','chrome','attendance']){
    assert.ok(seen.has(key),'missing observed admin route: '+key);
  }
  const service=CHURCH_ADMIN_MENU.find(group=>group.id==='services');
  assert.equal(service.scope,'common');
  assert.deepEqual(service.tabs.map(item=>item.key),['services']);
});
const groupLinks=root=>root.children.filter(item=>item.dataset.adminNavGroup);
const headingsOf=root=>root.children.filter(item=>item.className==='church-admin-nav-heading').map(item=>item.textContent);
const COMMON=CHURCH_ADMIN_MENU.filter(group=>group.scope==='common');
const DEDICATED=CHURCH_ADMIN_MENU.filter(group=>group.scope==='dedicated');
test('SITE-MY-DEDICATED-MENU-001: dedicated pages show the My page dedicated menu, not the common admin menu',()=>{
  const root=node(),tabsRoot=node();
  const original=globalThis.document;
  globalThis.document={createElement:()=>node(),documentElement:{dataset:{}}};
  try{
    mountChurchAdminNavigation({root,tabsRoot,groups:CHURCH_ADMIN_MENU,
      activeKey:'care',activeOwner:'church',canView:()=>true});
    assert.equal(globalThis.document.documentElement.dataset.ekodiAdminMenuContext,'my');
    assert.deepEqual(headingsOf(root),['마이페이지 · 전용메뉴','공통메뉴']);
    const headings=root.children.filter(item=>item.className==='church-admin-nav-heading');
    assert.equal(headings[0].attributes['role'],'heading');
    assert.equal(headings[0].attributes['aria-level'],'2');
    const groups=groupLinks(root).map(item=>item.dataset.adminNavGroup);
    assert.deepEqual(groups,['my-home',...DEDICATED.map(group=>group.id),'admin-common']);
    assert.equal(groupLinks(root).find(item=>item.dataset.adminNavGroup==='my-home').href,'/ekodichurch/my/');
    assert.equal(groupLinks(root).find(item=>item.dataset.adminNavGroup==='admin-common').href,'/ekodichurch/admin/services');
    assert.equal(groupLinks(root).find(item=>item.dataset.adminNavGroup==='people').href,'/ekodichurch/my/?tab=site&admin=roster');
    assert.equal(tabsRoot.hidden,false);
    assert.deepEqual(tabsRoot.children.map(item=>item.dataset.adminDetail),['attendance','care']);
    assert.equal(tabsRoot.children.find(item=>item.dataset.adminDetail==='care').attributes['aria-current'],'page');
    assert.equal(tabsRoot.children.find(item=>item.dataset.adminDetail==='attendance').href,'/ekodichurch/admin/attendance');
  }finally{globalThis.document=original}
});
test('SITE-MY-DEDICATED-MENU-001: common admin pages show only the common menu plus one My page handoff',()=>{
  const root=node(),tabsRoot=node();
  const original=globalThis.document;
  globalThis.document={createElement:()=>node(),documentElement:{dataset:{}}};
  try{
    mountChurchAdminNavigation({root,tabsRoot,groups:CHURCH_ADMIN_MENU,
      activeKey:'services',activeOwner:'workspace',canView:()=>true});
    assert.equal(globalThis.document.documentElement.dataset.ekodiAdminMenuContext,'admin');
    assert.deepEqual(headingsOf(root),['공통메뉴','전용메뉴']);
    const groups=groupLinks(root).map(item=>item.dataset.adminNavGroup);
    assert.equal(groups[0],'services','service settings must be first inside common menu');
    assert.deepEqual(groups,[...COMMON.filter(g=>g.id==='services'),...COMMON.filter(g=>g.id!=='services')].map(g=>g.id).concat('my-dedicated'));
    for(const group of DEDICATED)assert.ok(!groups.includes(group.id),'dedicated menu must move to My page: '+group.id);
    assert.equal(groupLinks(root).find(item=>item.dataset.adminNavGroup==='my-dedicated').href,'/ekodichurch/my/#site-member-menu');
    assert.equal(tabsRoot.hidden,true,'single-action group should not waste space on tabs');
    assert.equal(root.children.find(item=>item.dataset.adminNavGroup==='services').href,'/ekodichurch/admin/services');
  }finally{globalThis.document=original}
});
test('role filtering never includes forbidden destinations or constructs a misleading tab',()=>{
  const root=node(),tabsRoot=node(),original=globalThis.document;
  globalThis.document={createElement:()=>node()};
  try{
    mountChurchAdminNavigation({root,tabsRoot,groups:CHURCH_ADMIN_MENU,
      activeKey:'worship',activeOwner:'church',canView:tab=>tab.key==='worship'});
    assert.deepEqual(root.children.filter(item=>item.href).map(item=>item.href),['/ekodichurch/my/','/ekodichurch/my/?tab=prep']);
    assert.deepEqual(headingsOf(root),['마이페이지 · 전용메뉴'],'restricted roles must not see an empty Common Menu');
    assert.equal(tabsRoot.children.length,0);
    assert.equal(tabsRoot.hidden,true);
    // A role without any dedicated menu gets no My page handoff on common pages.
    mountChurchAdminNavigation({root,tabsRoot,groups:CHURCH_ADMIN_MENU,
      activeKey:'chrome',activeOwner:'church',canView:tab=>tab.key==='chrome'});
    assert.deepEqual(headingsOf(root),['공통메뉴']);
    assert.ok(!root.children.some(item=>item.dataset.adminNavGroup==='my-dedicated'));
  }finally{globalThis.document=original}
});
test('both existing admin runtimes project the same registry without changing ownership',async()=>{
  const [churchHtml,churchJs,workspaceJs,workspaceCss]=await Promise.all([
    churchPastorAdminPage().text(),churchPastorAdminScript().text(),workspaceAdminScript().text(),workspaceAdminCss().text()
  ]);
  assert.match(churchHtml,/id="sectionNav" class="church-admin-detail-tabs"/);
  assert.match(churchJs,/mountChurchAdminNavigation/);
  assert.match(workspaceJs,/mountChurchAdminNavigation/);
  assert.match(workspaceJs,/workspace==='ekodichurch'&&!service/);
  assert.match(workspaceJs,/!serviceMenuVisible\(tab\.key\)/);
  assert.match(workspaceJs,/settings\.dataset\.adminSection='services'/);
  assert.doesNotMatch(workspaceJs,/id:'service-config'/);
  assert.match(workspaceJs,/viewTabs\.after\(tabs\)/);
  // Church admin removed the work/metrics view tabs: no repositioning, no reload-per-click navigation.
  assert.doesNotMatch(churchJs,/viewTabs\.after\(details\)/);
  assert.match(churchJs,/history\.pushState\(\{churchAdminSection:next\}/);
  assert.match(workspaceJs,/showUnavailable:Boolean\(role\)/);
  assert.match(churchJs,/showUnavailable:Boolean\(role\)/);
  assert.match(workspaceCss,/church-admin-detail-tabs/);
  assert.ok(CHURCH_ADMIN_NAV_CSS.includes('word-break:keep-all'));
  assert.ok(CHURCH_ADMIN_NAV_CSS.includes('@media(max-width:620px)'));
  assert.doesNotThrow(()=>new vm.Script(churchJs));
  assert.doesNotThrow(()=>new vm.Script(workspaceJs));
});

test('each Church admin page shows one stable outline for its context (common vs My page dedicated)',()=>{
  const original=globalThis.document;globalThis.document={createElement:()=>node()};
  const commonOutline=[...COMMON.filter(g=>g.id==='services'),...COMMON.filter(g=>g.id!=='services')].map(g=>g.label).concat('마이페이지에서 열기');
  const myOutline=['마이페이지',...DEDICATED.map(g=>g.label),'사이트관리'];
  try{
    const routes=[
      ['overview','church','my'],['attendance','church','my'],['worship','church','my'],
      ['offerings','church','my'],['access','church','admin'],['chrome','church','admin'],
      ['services','workspace','admin'],['members','workspace','admin']
    ];
    for(const [activeKey,activeOwner,context] of routes){
      const root=node(),tabsRoot=node();
      mountChurchAdminNavigation({root,tabsRoot,groups:CHURCH_ADMIN_MENU,activeKey,activeOwner,canView:()=>true,showUnavailable:true});
      const labels=groupLinks(root).map(item=>item.textContent);
      assert.deepEqual(labels,context==='my'?myOutline:commonOutline,'unexpected Church admin sidebar on '+activeKey);
      const selected=root.children.filter(item=>item.classList.contains('active'));
      assert.equal(selected.length,1,activeKey+' must have one active left menu');
      assert.equal(selected[0].attributes['aria-current'],'location');
      if(['attendance','worship','offerings','chrome'].includes(activeKey))
        assert.equal(tabsRoot.hidden,false,'multi-action group must show contextual tabs');
    }
  }finally{globalThis.document=original;}
});

test('capability-limited church administrators see stable inert labels but no forbidden URLs or clickable links',()=>{
  const original=globalThis.document;globalThis.document={createElement:()=>node()};
  try{
    const root=node(),tabsRoot=node();
    mountChurchAdminNavigation({
      root,tabsRoot,groups:CHURCH_ADMIN_MENU,activeKey:'worship',activeOwner:'church',
      canView:tab=>tab.key==='worship',showUnavailable:true
    });
    const dedicated=groupLinks(root).filter(item=>DEDICATED.some(group=>group.id===item.dataset.adminNavGroup));
    assert.deepEqual(dedicated.map(item=>item.textContent),DEDICATED.map(group=>group.label));
    assert.deepEqual(dedicated.filter(item=>item.href).map(item=>item.href),['/ekodichurch/my/?tab=prep']);
    for(const item of dedicated.filter(item=>!item.href)){
      assert.equal(item.attributes['aria-disabled'],'true');
      assert.equal(item.classList.contains('church-admin-nav-unavailable'),true);
    }
    assert.ok(!groupLinks(root).some(item=>item.dataset.adminNavGroup==='admin-common'),'no common handoff without a common permission');
    assert.deepEqual(headingsOf(root),['마이페이지 · 전용메뉴']);
    assert.equal(tabsRoot.hidden,true,'limited worship role must not get hidden side routes');
  }finally{globalThis.document=original;}
});

test('Church layout is compact, semantic and scoped to the Church tenant only',async()=>{
  const [churchHtml,workspaceHtml,css,pastorJs,workspaceJs]=await Promise.all([
    churchPastorAdminPage().text(),
    (await import('../workspace-admin-page.js')).workspaceAdminPage('/ekodichurch/admin/services').text(),
    Promise.resolve(CHURCH_ADMIN_NAV_CSS),
    churchPastorAdminScript().text(),
    workspaceAdminScript().text()
  ]);
  assert.match(churchHtml,/id="pageTitle"/,'H1 remains available to assistive technology');
  assert.match(workspaceHtml,/id="pageTitle"/);
  assert.match(css,/html\[data-ekodi-church-unified-admin="true"\] \.layout main > \.heading/);
  assert.match(css,/clip-path:inset\(50%\)!important/);
  assert.match(css,/justify-content:flex-start!important/);
  assert.match(css,/padding:10px clamp\(12px,2\.2vw,28px\) 22px/);
  assert.match(css,/\.church-admin-nav-unavailable\[aria-disabled="true"\]/);
  assert.doesNotMatch(pastorJs,/viewTabs\.after\(details\)/);
  assert.match(workspaceJs,/viewTabs\.after\(tabs\)/);
  assert.match(css,/@media\(max-width:620px\)/,'small screen touch sizing preserved');
});

test('old 예배 · 말씀 admin address forwards to the single 예배준비실 editor',async()=>{
  const {churchWorshipEditorRedirect,CHURCH_WORSHIP_EDITOR_PATH}=await import('../church-pastor-admin-page.js');
  for(const path of ['/ekodichurch/admin/worship','/ekodichurch/admin/worship/']){
    const r=churchWorshipEditorRedirect(path);
    assert.equal(r.status,302);
    assert.equal(r.headers.get('location'),'/ekodichurch/my/?tab=prep');
  }
  assert.equal(CHURCH_WORSHIP_EDITOR_PATH,'/ekodichurch/my/?tab=prep');
  for(const path of ['/ekodichurch/admin','/ekodichurch/admin/people','/ekodichurch/admin/worship/extra','/ekodimission/admin/saturday'])assert.equal(churchWorshipEditorRedirect(path),null,path);
  const fs=await import('node:fs');
  for(const file of ['platform-router-entry-worker.js','site-worker.js'])assert.match(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),/churchWorshipEditorRedirect\(url\.pathname\)/,file);
});
