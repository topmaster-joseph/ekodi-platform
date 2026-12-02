import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = () => readFile(new URL('../scripts/verify-admin-production-ui-e2e.mjs', import.meta.url), 'utf8');

test('Admin production Chromium proves security workspace layout at desktop, tablet, mobile widths without mutating Secrets', async () => {
  const text = await source();
  assert.match(text, /SECURITY_WORKSPACE_LAYOUT_E2E/);
  assert.match(text, /\{width:1440,height:1000,name:'desktop'\}/);
  assert.match(text, /\{width:1024,height:900,name:'tablet'\}/);
  assert.match(text, /\{width:390,height:844,name:'mobile'\}/);
  assert.match(text, /menu-security-\$\{viewport\.name\}\.png/);
  assert.match(text, /horizontalOverflow>4/);
  assert.match(text, /new URL\(link\.href\)\.pathname\.endsWith\('\/admin-secret-generator\.css'\)/);
  assert.doesNotMatch(text, /\/api\/control\/secrets\/generate/);
});

test('synthetic production Admin UI verifier waits for lazy panel content to settle', async () => {
  const text = await source();
  assert.match(text, /text\.length > 0/);
  assert.match(text, /style\.display !== 'none'/);
  assert.match(text, /timeout: 12000/);
});

test('synthetic production Admin UI verifier reloads only after actual shell degradation', async () => {
  const text = await source();
  assert.match(text, /async function resetAdminShellIfPoisoned\(\)/);
  assert.match(text, /state\.ready && state\.panels && state\.sidebar && state\.token && state\.visible/);
  assert.match(text, /Cloudflare 429 throttling/);
  assert.match(text, /const recoveredShell = await resetAdminShellIfPoisoned\(\)/);
  assert.match(text, /if \(recoveredShell\) selectedWorkArea = null/);
});

test('synthetic production Admin UI verifier stubs the canonical apex session route with a fully authenticated super-admin contract', async () => {
  const text = await source();
  assert.match(text, /page\.route\('https:\/\/ekodi\.kr\/api\/session'/);
  assert.match(text, /authenticated:\s*true/);
  assert.match(text, /role:\s*'super_admin'/);
  assert.doesNotMatch(text, /page\.route\('https:\/\/api\.ekodi\.kr\/api\/session'/);
});



test('synthetic production Admin UI verifier accepts the role-projected platform-admin scroll contract', async () => {
  const text = await source();
  assert.match(text, /sidebarOverflowY !== 'hidden'/);
  assert.match(text, /!\['auto','scroll'\]\.includes\(workbenchState\.navOverflowY\)/);
  assert.match(text, /navIndependentScroll !== 'platform-admin'/);
  assert.match(text, /role-projected sidebar scroll contract failed/);
  assert.doesNotMatch(text, /navOverflowY !== 'hidden'/);
  assert.doesNotMatch(text, /navIndependentScroll !== 'false'/);
});

test('synthetic production Admin UI verifier targets the canonical apex Admin path', async () => {
  const text = await source();
  assert.match(text, /const ADMIN_URL = process\.env\.ADMIN_URL \|\| 'https:\/\/ekodi\.kr\/admin\/'/);
  assert.doesNotMatch(text, /https:\/\/admin\.ekodi\.kr\//);
});

test('synthetic production Admin UI verifier validates tax handoff without navigating the Admin page', async () => {
  const text = await source();
  assert.match(text, /const href = await source\.getAttribute\('href'\)/);
  assert.match(text, /context\.request\.get\(href, \{ maxRedirects: 5, timeout: 20000 \}\)/);
  assert.match(text, /if \(!page\.url\(\)\.startsWith\(ADMIN_URL\)\)/);
  assert.match(text, /ok handoff-link/);
  assert.doesNotMatch(text, /taxNavigationPattern|taxRequestPending|taxCommitPending/);
});

test('synthetic production Admin UI verifier verifies every protected admin handoff as an endpoint instead of waiting for a local panel', async () => {
  const text = await source();
  assert.match(text, /definition\?\.href && definition\.adminHandoff === true/);
  assert.match(text, /admin handoff endpoint returned/);
  assert.match(text, /kind:'handoff'/);
  assert.match(text, /ok handoff-link/);
  const handoffBranch = text.indexOf('definition?.href && definition.adminHandoff === true');
  const panelWait = text.indexOf('window.EKODIAdminPanels?.current?.() === section');
  assert.ok(handoffBranch >= 0 && panelWait > handoffBranch, 'protected handoffs must exit before local panel assertions');
});

test('synthetic production Admin UI verifier follows direct registry href menus through a popup contract', async () => {
  const text = await source();
  assert.match(text, /getAdminMenuItem/);
  assert.match(text, /definition\?\.href && definition\.adminHandoff !== true/);
  assert.match(text, /page\.waitForEvent\('popup', \{ timeout: 10000 \}\)/);
  assert.match(text, /ok direct-href/);
  const directHrefBranch = text.indexOf('definition?.href && definition.adminHandoff !== true');
  const panelWait = text.indexOf('window.EKODIAdminPanels?.current?.() === section');
  assert.ok(directHrefBranch >= 0 && panelWait > directHrefBranch, 'direct href menus must exit before local panel assertions');
});


test('synthetic production Admin UI verifier requires visible left navigation and never falls back to hidden context tabs', async () => {
  const text = await source();
  assert.match(text, /async function resolveMenuTrigger\(id, group\)/);
  assert.match(text, /:is\(\.admin-detail-item,\.admin-detail-tab\)\[data-admin-detail-section=/);
  assert.match(text, /data-admin-detail-menu=/);
  assert.match(text, /data-admin-detail-more=/);
  assert.match(text, /no visible left-navigation trigger/);
  assert.match(text, /const alreadyActive = await page\.evaluate\(section => window\.EKODIAdminPanels\?\.current\?\.\(\) === section, id\)/);
  assert.match(text, /if \(!alreadyActive\) \{[\s\S]*const trigger = await resolveMenuTrigger\(id, group\);[\s\S]*await dispatchClick\(trigger\);[\s\S]*activation retry after slow\/lazy module response[\s\S]*const retryTrigger = await resolveMenuTrigger\(id, group\);[\s\S]*await dispatchClick\(retryTrigger\);/);
  assert.match(text, /timeout: 20000/);
  assert.doesNotMatch(text, /contextTab\.waitFor/);
  assert.doesNotMatch(text, /const alreadyActive = await contextTab\.evaluate/);
});


test('synthetic production Admin UI verifier exercises the native Control command console without backend mutation', async () => {
  const text=await source();
  assert.match(text,/page\.route\('https:\/\/ekodi\.kr\/api\/control\/ai\/assist'/);
  assert.match(text,/관리자 명령창 연결 확인/);
  assert.match(text,/관리자 명령창 연결 정상/);
  assert.match(text,/#ekodiControlHomeFrame/);
  assert.match(text,/#commandInput/);
  assert.match(text,/#executeNow/);
  assert.match(text,/admin-control-home/);
  assert.match(text,/frameWidth<300/);
  assert.match(text,/command-roundtrip/);
  assert.match(text,/auditAdminProductionUiCoverage\(menuIds, results\)/);
  assert.match(text,/if \(!coverage\.ok\) throw new Error/);
});


test('Admin production UI workflow validates verifier contracts on PRs and reserves live canary for postdeploy runs', async () => {
  const workflow = await readFile(new URL('../.github/workflows/verify-admin-production-ui-e2e.yml', import.meta.url), 'utf8');
  assert.match(workflow, /Validate production verifier contract on pull requests/);
  assert.match(workflow, /github\.event_name == 'pull_request'/);
  assert.match(workflow, /github\.event_name != 'pull_request'/);
  assert.match(workflow, /validate-canonical-api-execution\.mjs/);
  assert.match(workflow, /apex-api-retirement\.test\.mjs/);
  assert.match(workflow, /verify-admin-production-ui-e2e\.mjs/);
});


test('synthetic production Admin UI verifier stubs canonical AI runtime read routes instead of retired common-services paths', async () => {
  const text = await source();
  for (const route of [
    'https://ekodi.kr/ai/api/status',
    'https://ekodi.kr/ai/api/tasks',
    'https://ekodi.kr/ai/api/nodes',
    'https://ekodi.kr/api/control/ai/v8/orchestrator/human-gates?limit=20',
  ]) assert.ok(text.includes(route), route);
  assert.doesNotMatch(text, /\/api\/control\/common-services\/ai\/(status|tasks|nodes)/);
});

test('Social Hub mobile screenshot requires a closed overlay and visible real heading', async () => {
  const text = await source();
  assert.match(text, /await page\.keyboard\.press\('Escape'\)/);
  assert.match(text, /!document\.body\.classList\.contains\('admin-mobile-drawer-open'\)/);
  assert.match(text, /sidebarRight>2/);
  assert.match(text, /!mobile\.headingVisible/);
  assert.match(text, /point===heading \|\| heading\.contains\(point\)/);
  assert.match(text, /menu-social-mobile\.png/);
});
