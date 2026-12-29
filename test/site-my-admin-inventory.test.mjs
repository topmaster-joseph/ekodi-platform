import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SERVICE_SITE_ADMIN_PATHS, siteManagementEntry } from '../site-chrome-runtime.js';
import { siteMyPageTabsForUrl } from '../site-member-menu-guarantee.js';
import { siteMyPageUrl, siteAdminHubMenuForSite } from '../site-member-menu.js';
import { CHURCH_ADMIN_MENU } from '../church-admin-navigation.js';
const root='https://ekodi.kr';
const items=(key,adminRoot,role='tenant_admin')=>siteAdminHubMenuForSite(key,{adminRoot,canManage:true,role})?.groups.flatMap(g=>g.items)||[];

test('every registered service handoff resolves to an eligible My page without changing member access',()=>{
  assert.equal(siteManagementEntry('/cgma/my/',null),null);
  for(const [key,path] of Object.entries(SERVICE_SITE_ADMIN_PATHS)){
    if(key==='jadam')continue;
    const href=siteManagementEntry(siteMyPageUrl(key,path.slice(0,-6)),path);
    assert.ok(siteMyPageTabsForUrl(root+href),key);
    assert.equal(new URL(href,root).searchParams.get('tab'),'site');
    assert.equal(siteAdminHubMenuForSite(key,{adminRoot:path,role:'member'}),null,key);
    const list=items(key,path);
    assert.ok(list.length,key);
    assert.equal(new Set(list.map(i=>i.key)).size,list.length,key);
    for(const i of list)assert.ok(i.href.startsWith('/')&&!/^\/(?:\/|admin\/)/.test(i.href),i.href);
  }
});
test('store controls match the store engine and never cross sites',()=>{
  const source=readFileSync(new URL('../store-admin-engine.js',import.meta.url),'utf8');
  const sections=source.match(/const STORE_SECTIONS='([^']+)'/)[1].split('|').sort();
  for(const key of ['bbqcg','pizzamaru','yogurt']){
    const base='/'+key+'/admin';
    const list=items(key,base,'store_owner').filter(i=>i.key!=='sosik');
    // STORE-STAFF-PAYROLL-001: 「직원 · 급여」는 비비큐·피자마루 공동 근무표다.
    // BBQCG-ADMIN-TABS-001: 비비큐는 원장이 없거나 겹치는 화면을 메뉴에서 뺀다.
    // TAX-FILING-001: 「세금신고」는 자담치킨·피자마루 공통 자료함이라 피자마루에만 있다.
    const dropped=key==='bbqcg'?['tax-filing','sales','customers','reviews','inventory','finance','connections','chrome']:key==='yogurt'?['staff','tax-filing']:[];
    assert.deepEqual(list.map(i=>i.key).sort(),sections.filter(k=>!dropped.includes(k)));
    for(const i of list)assert.equal(i.href,base+'/'+i.key+'?embed=my');
  }
});
test('church and mission expose local common tools once and keep role filters',()=>{
  const church=items('ekodi-church','/ekodichurch/admin');
  for(const t of CHURCH_ADMIN_MENU.filter(g=>g.scope==='common').flatMap(g=>g.tabs))
    assert.equal(church.filter(i=>i.key===t.key).length,1,t.key);
  assert.ok(!items('ekodi-church','/ekodichurch/admin','church_treasurer').some(i=>i.key==='access'));
  const mission=items('ekodimission','/ekodimission/admin');
  for(const key of ['services','saturday','work','edocs','publishing','members'])assert.equal(mission.filter(i=>i.key===key).length,1,key);
});

test('CGMA native groups preserve accounting and role-filtered deep links without duplicate controls',async()=>{
  const {runInNewContext}=await import('node:vm');
  const {siteMemberMenu}=await import('../site-member-menu.js');
  const src=readFileSync(new URL('../prototypes/cgma-my.js',import.meta.url),'utf8');
  const constants=src.slice(src.indexOf('const MY_GROUP='),src.indexOf('const PLATFORM_ORIGIN='));
  const native=runInNewContext(constants+src.slice(src.indexOf('export function menuGroups'),src.indexOf('export function platformAdminUrl')).replaceAll('export function ','function ')+'\n;({menuGroups,initialTab})',{URLSearchParams,location:{search:''}});
  const role='tenant_admin';
  const groups=native.menuGroups({canManage:true,memberMenu:siteMemberMenu('cgma',{role}),
    adminHub:siteAdminHubMenuForSite('cgma',{role,canManage:true,workspaceAdmin:true,adminRoot:'/cgma/admin'})});
  const list=groups.site.flatMap(g=>g.items);
  const paths=list.map(i=>i.href.split('?')[0]);
  assert.equal(new Set(paths).size,paths.length);
  for(const key of ['accounting','services','members','chrome'])assert.ok(paths.includes('/cgma/admin/'+key),key);
  // 2026-12-25: 여섯 분류, 분류 이름·id·메뉴가 겹치지 않는다. 채널관리와 같은 화면인 marketing 은 빠진다.
  assert.deepEqual(Array.from(groups.site,g=>g.label),['설정 및 운영','상가 · 회원 명단','행사 · 참여','회계','문서 · 회의록','홍보 · 소통']);
  assert.equal(new Set(groups.site.map(g=>g.id)).size,groups.site.length);
  assert.equal(new Set(list.map(i=>i.key)).size,list.length);
  assert.ok(list.some(i=>i.key==='publishing')&&!list.some(i=>i.key==='marketing'));
  assert.ok(list.some(i=>i.key==='documents')&&list.some(i=>i.key==='doc-review'));
  const pick=(query,g=groups)=>native.initialTab(new URLSearchParams(query),g);
  assert.equal(pick('tab=site&admin=accounting'),'accounting');
  assert.equal(pick('tab=site&admin=members'),'site-members');
  assert.equal(pick('tab=admin&admin=services'),'site-services');
  assert.equal(pick('tab=accounting'),'accounting');
  const member=native.menuGroups({canManage:false,memberMenu:siteMemberMenu('cgma',{role:'member'})});
  assert.equal(member.site.length,0);
  assert.equal(pick('tab=site&admin=accounting',member),'site');
});
