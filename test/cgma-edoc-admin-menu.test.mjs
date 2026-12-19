import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isWorkspaceAdminPathShape } from '../workspace-route-policy.js';
import { workspaceAdminCanAccess, workspaceAdminScript } from '../workspace-admin-page.js';
import { tenantRoleCanManageAccess } from '../tenant-access-authority.js';
import { signRequestText, DEFAULT_ROLES } from '../cgma-edoc-admin.js';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('전자문서 menu lives in the CGMA admin shell at /cgma/admin/edocs', async () => {
  assert.equal(isWorkspaceAdminPathShape('/cgma/admin/edocs'), true);
  const script = await (await workspaceAdminScript()).text();
  assert.match(script, /\['edocs','전자문서 · 서명'\]/);
  assert.match(script, /dedicated\.add\('edocs'\)/);
  assert.match(script, /if\(section==='edocs'\)return cgmaEdocAdmin\(\)/, 'every site opens its own 전자문서 screen');
  assert.match(script, /edocs:POLICY\.capabilities\.access/);
  assert.match(script, /\/cgma\/admin\/assets\/cgma-edoc-admin\.js/);
  assert.match(script, /mountCgmaEdocAdmin\(\{root:\$\('mainPanel'\),summaryRoot:\$\('summaryCards'\),getToken:accessToken,state,workspace,orgLabel:workspaceLabel\(\)\}\)/);
});

test('menu visibility matches the server-side authority exactly', () => {
  for (const role of ['owner','tenant_admin','workspace_admin','admin','manager','member','viewer','marketing_manager']) {
    assert.equal(workspaceAdminCanAccess(role,'edocs'), tenantRoleCanManageAccess(role), role);
  }
  assert.equal(workspaceAdminCanAccess('member','edocs'), false);
});

test('module uses the shell token, same-origin API, safe DOM, no inline styles and published assets', async () => {
  const [module, css, site, build] = await Promise.all([read('cgma-edoc-admin.js'), read('cgma-edoc-admin.css'), read('site-worker.js'), read('scripts/build.mjs')]);
  assert.match(module, /const API='\/api\/cgma\/edocs'/);
  assert.match(module, /headers\.set\('authorization','Bearer '\+token\)/);
  assert.match(module, /headers\.set\('x-ekodi-edoc-request','1'\)/);
  assert.doesNotMatch(module, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  assert.doesNotMatch(module, /sessionStorage|localStorage/);
  assert.doesNotMatch(module, /style:|\.setAttribute\('style'|data:image/, 'admin CSP is style-src/img-src self');
  assert.match(css, /@media print/);
  assert.match(site, /\['\/cgma\/admin\/assets\/cgma-edoc-admin\.js','\/cgma-edoc-admin\.js'\]/);
  assert.match(site, /\['\/cgma\/admin\/assets\/cgma-edoc-admin\.css','\/cgma-edoc-admin\.css'\]/);
  assert.match(build, /'cgma-edoc-admin\.css','cgma-edoc-admin\.js'/);
});

test('default order is 총무 → 사무국장 → 상인회장 and the request text lists links left to right', () => {
  assert.deepEqual([...DEFAULT_ROLES], ['총무','사무국장','상인회장']);
  const text = signRequestText({doc_no:'CGMA-2026-0001',title:'홈페이지 제안서'},[
    {seq:1,role_title:'총무',signer_name:'김총무',status:'signed',signed_at:'2026-10-25T05:00:00Z'},
    {seq:2,role_title:'사무국장',signer_name:'이국장',status:'active',link:'https://ekodi.kr/cgma/sign/#a'},
    {seq:3,role_title:'상인회장',signer_name:'정찬균',status:'waiting',link:'https://ekodi.kr/cgma/sign/#b'}]);
  assert.match(text, /서명 순서: 총무 → 사무국장 → 상인회장/);
  assert.match(text, /1\. 총무 김총무: 서명 완료/);
  assert.ok(text.indexOf('#a') < text.indexOf('#b'));
});

test('admin module URL carries its content hash, so an immutable-cached old module is never served after a change', async () => {
  const { createHash } = await import('node:crypto');
  const [page, module] = await Promise.all([read('workspace-admin-page.js'), readFile(new URL('../cgma-edoc-admin.js', import.meta.url))]);
  const hash = createHash('sha256').update(module.toString('utf8').replace(/\r\n/g,'\n')).digest('hex').slice(0, 10);
  assert.match(page, new RegExp(`/cgma/admin/assets/cgma-edoc-admin\\.js\\?v=edocs-${hash}'`),
    `cgma-edoc-admin.js changed: set the loader version in workspace-admin-page.js to ?v=edocs-${hash}`);
});

test('admin stylesheet URL carries the stylesheet content hash', async () => {
  const { createHash } = await import('node:crypto');
  const [module, css] = await Promise.all([read('cgma-edoc-admin.js'), readFile(new URL('../cgma-edoc-admin.css', import.meta.url))]);
  const hash = createHash('sha256').update(css.toString('utf8').replace(/\r\n/g,'\n')).digest('hex').slice(0, 10);
  assert.match(module, new RegExp(`const STYLE='/cgma/admin/assets/cgma-edoc-admin\\.css\\?v=css-${hash}'`),
    `cgma-edoc-admin.css changed: set STYLE in cgma-edoc-admin.js to ?v=css-${hash}`);
});

test('CGMA left menu: service settings precedes common and site-specific menus consistently', async () => {
  const s = await (await workspaceAdminScript()).text();
  const cut = (from, to) => { const i = s.indexOf(from), j = s.indexOf(to, i); assert.ok(i >= 0 && j > i, `missing ${from}`); return s.slice(i, j); };
  const block = cut('const isBizWorkspace=', 'const adminHubScopes=') + cut('function groupsForRole(', 'function renderSecondaryNav(') + cut('function dedicatedSections(', 'function renderNav(');
  const navFor = (workspace, profile, menuVisible=()=>true) => new Function('workspace', 'service', 'workspaceRole', 'navigationProfile', 'canSection', 'mallLocalGroups', 'serviceMenuVisible', `${block}; return navBucketsForRole;`)(
    workspace, '', 'manager', () => profile, () => true, [], menuVisible)('manager').map(b => [b.label, b.items.map(([key]) => key)]);
  assert.match(s, /settings\.dataset\.adminSection='services'/);
  assert.match(s, /h\.append\(settings\)/);
  for (const profile of ['delegated-manager', 'local']) {
    const nav = navFor('cgma', profile);
    assert.equal(nav[0][0], '업무메뉴', profile);
    assert.equal(nav.length, 1, profile);
    for(const key of ['edocs','member','booths','festival','ip-archive','education-survey'])
      assert.ok(nav[0][1].includes(key),key);
    // 2026-12-19 회장 요청: 「상권 운영 현황」·「민원·동의 접수」 메뉴 버튼 삭제.
    for(const key of ['market-oversight','petitions']) assert.ok(!nav[0][1].includes(key),key);
    // 2026-12-06: '정회원 신청 승인' is a tab inside '상인회 명단관리', not a separate menu.
    assert.ok(!nav[0][1].includes('applications'),'applications merged into member');
  }
  assert.equal(navFor('ekodimission', 'delegated-manager')[0][0], '업무메뉴');
  const hidden=navFor('cgma','local',key=>key!=='edocs');
  assert.ok(!hidden.flatMap(bucket=>bucket[1]).includes('edocs'), 'per-tenant visibility must filter site-specific menus');
});

test('every site admin menu carries 전자문서 · 서명 next to 문서함, and the module talks only to that site\'s API', async () => {
  const s = await (await workspaceAdminScript()).text();
  const cut = (from, to) => { const i = s.indexOf(from), j = s.indexOf(to, i); assert.ok(i >= 0 && j > i, `missing ${from}`); return s.slice(i, j); };
  const block = cut('const isBizWorkspace=', 'const adminHubScopes=') + cut('function groupsForRole(', 'function renderSecondaryNav(') + cut('function dedicatedSections(', 'function renderNav(');
  const navFor = (workspace, profile) => new Function('workspace', 'service', 'workspaceRole', 'navigationProfile', 'canSection', 'mallLocalGroups', 'serviceMenuVisible', `${block}; return navBucketsForRole;`)(
    workspace, '', 'manager', () => profile, () => true, [], () => true)('manager').flatMap(b => b.items.map(([key]) => key));
  for (const workspace of ['ekodimission', 'ekodibiz', 'ekodilab', 'mnubiz', 'jubilee-distribution', 'some-new-site'])
    for (const profile of ['delegated-manager', 'local']) {
      const keys = navFor(workspace, profile);
      assert.ok(keys.includes('edocs'), `${workspace}/${profile}`);
      assert.equal(keys.indexOf('edocs') + 1, keys.indexOf('documents'), `${workspace}/${profile}: 전자문서 sits right before 문서함`);
    }
  const { CHURCH_ADMIN_MENU } = await import('../church-admin-navigation.js');
  const office = CHURCH_ADMIN_MENU.find(group => group.id === 'office');
  assert.ok(office.tabs.some(tab => tab.key === 'edocs' && tab.owner === 'workspace' && tab.capability === 'access'), '교회 관리자 메뉴');
  const { isChurchPastorAdminPath } = await import('../church-pastor-admin-page.js');
  assert.equal(isChurchPastorAdminPath('/ekodichurch/admin/edocs'), false, 'served by the workspace admin shell, not the pastor page');
  assert.equal(isWorkspaceAdminPathShape('/ekodimission/admin/edocs'), true);
  const { edocApiBase } = await import('../cgma-edoc-admin.js');
  assert.equal(edocApiBase('cgma'), '/api/cgma/edocs');
  assert.equal(edocApiBase('ekodichurch'), '/api/workspace-edocs/ekodichurch');
  assert.equal(edocApiBase('../x'), '/api/cgma/edocs', 'never builds an arbitrary path');
  const module = await read('cgma-edoc-admin.js');
  assert.match(module, /fetch\(\(options\.absolute\?'':apiBase\)\+path/, 'site API by default; only the platform overview/plan calls are absolute');
  assert.match(signRequestText({ doc_no: 'EKODICHURCH-2026-0001', title: '제직회 회의록' }, [], '에코디교회'), /^\[에코디교회 전자서명 요청\]/);
});

test('휴대폰: 전자문서 화면은 화면 폭을 넘지 않고, 사이트 이름이 주소 대신 표시된다', async () => {
  const css = await read('cgma-edoc-admin.css');
  assert.match(css, /\.cgma-edoc\{display:grid;gap:14px;grid-template-columns:minmax\(0,1fr\);min-width:0;max-width:100%\}/, 'a wide table never widens the page (grid min-content)');
  assert.match(css, /\.cgma-edoc>\*\{min-width:0\}/);
  assert.match(css, /\.cgma-edoc-status:empty\{display:none\}/);
  const s = await read('workspace-admin-page.js');
  assert.match(s, /'ekodichurch':'에코디교회'/);
  assert.match(s, /function revealActiveAdminTab\(\)/);
});

test('최고관리자는 전자문서 화면에서 모든 사이트 현황을 보고 등급을 바꾸며 각 사이트 화면으로 들어간다', async () => {
  const js = await read('cgma-edoc-admin.js');
  assert.match(js, /async function showOverview\(\)/);
  assert.match(js, /request\(WORKSPACE_API\+'overview',\{absolute:true\}\)/);
  assert.match(js, /if\(plan\.can_change\)\{\n      children\.push\(button\('전체 사이트 현황'/, '버튼은 최고관리자(등급 변경 권한)에게만');
  assert.match(js, /\$\{WORKSPACE_API\}\$\{encodeURIComponent\(site\.tenant\)\}\/plan/);
  assert.match(js, /attrs:\{href:site\.admin_path\}/);
});
