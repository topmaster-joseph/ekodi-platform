import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CHURCH_ROUTE_CONTRACT } from '../scripts/ensure-church-route-ownership.mjs';

test('Church route contract avoids the ambiguous no-slash wildcard and verifies live public/admin boundaries',()=>{
  assert.deepEqual(CHURCH_ROUTE_CONTRACT.desiredGateway,['ekodi.kr/ekodichurch','ekodi.kr/ekodichurch/*']);
  assert.equal(CHURCH_ROUTE_CONTRACT.retiredGateway,'ekodi.kr/ekodichurch*');
  assert.equal(CHURCH_ROUTE_CONTRACT.gateway,'ekodi-church-path-gateway');
  assert.equal(CHURCH_ROUTE_CONTRACT.sharedSite,'shy-thunder-39a4');
  assert.deepEqual(CHURCH_ROUTE_CONTRACT.memberRedirectRoutes,['ekodi.kr/ekodichurch/my']);
  assert.deepEqual(CHURCH_ROUTE_CONTRACT.retiredMemberRoutes,['ekodi.kr/ekodichurch/my/*']);
  assert.equal(CHURCH_ROUTE_CONTRACT.publicUrl,'https://ekodi.kr/ekodichurch/');
  assert.equal(CHURCH_ROUTE_CONTRACT.memberUrl,'https://ekodi.kr/ekodichurch/my');
  assert.equal(CHURCH_ROUTE_CONTRACT.memberCanonicalUrl,'https://ekodi.kr/ekodichurch/my/');
  assert.deepEqual(CHURCH_ROUTE_CONTRACT.memberDeepPages.map(x=>x.marker),['MY GIVING','MY ATTENDANCE']);
  assert.equal(CHURCH_ROUTE_CONTRACT.adminUrl,'https://ekodi.kr/ekodichurch/admin');
  assert.equal(CHURCH_ROUTE_CONTRACT.publicRoute,'church-public-path');
  assert.equal(CHURCH_ROUTE_CONTRACT.memberRoute,'church-member-canonical-redirect');
  assert.equal(CHURCH_ROUTE_CONTRACT.adminRoute,'church-pastor-admin');
});

test('pre-candidate Shared Site route ownership is checked while four accounting UI receipts remain mandatory on 0% candidate',async()=>{
 const config=await readFile(new URL('../wrangler.site.toml',import.meta.url),'utf8');
 const expected=['ekodibiz','ekodichurch','ekodimission','seonammedi'].map(x=>'ekodi.kr/'+x+'/accounting');
 const rosters=[...['ekodichurch','ekodimission'].map(x=>'ekodi.kr/'+x+'/roster*'),...['ekodichurch','ekodimission'].map(x=>'ekodi.kr/'+x+'/ledger*')];
 assert.deepEqual(CHURCH_ROUTE_CONTRACT.accountingNoticeRoutes,[...expected,...rosters]);
 assert.ok(!CHURCH_ROUTE_CONTRACT.accountingNoticeRoutes.includes('ekodi.kr/cgma/accounting'),'CGMA independent gateway must not be registered by Shared Site');
 for(const route of [...expected,...rosters])assert.ok(config.includes('pattern = "'+route+'"'));
 const source=await readFile(new URL('../scripts/ensure-church-route-ownership.mjs',import.meta.url),'utf8');
 const register=source.indexOf('for(const pattern of CHURCH_ROUTE_CONTRACT.accountingNoticeRoutes){\n    const current=routes.find');
 const verifyOwnership=source.indexOf('Accounting notice Shared Site route missing:');
 assert.ok(register>0&&verifyOwnership>register,'missing exact registration or API re-query');
 assert.match(source,/operator review required/);
 assert.match(source,/accounting HTML receipt deferred to guarded 0% candidate/);
 assert.doesNotMatch(source,/await verifyAccountingNotice\(/,'no premature demand for not-yet-deployed UI');
 const manifest=JSON.parse(await readFile(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8'));
 for(const route of expected){
  const item=manifest.worker.requests.find(x=>x.url==='https://'+route);
  assert.deepEqual(item?.statuses,[200],route);
  for(const marker of ['회계공지','연도 선택','연간 총괄','월별 소계','public-accounting-notice.js'])assert.ok(item?.expect?.includes(marker),route);
  assert.ok(item?.headerExpect?.includes('x-ekodi-route: public-accounting-notice'),route);
 }
 const workflow=await readFile(new URL('../.github/workflows/deploy-site-core.yml',import.meta.url),'utf8');
 assert.ok(workflow.indexOf('Enforce canonical Church route ownership')<workflow.indexOf('Candidate at 0%, verify routes, promote and auto-rollback on failure'));
 assert.match(workflow,/guarded-worker-release\.mjs --manifest deploy\/manifests\/shared-site\.worker\.json/);
});

test('Shared Site production workflow repairs Church route ownership before guarded promotion',async()=>{
  const workflow=await readFile(new URL('../.github/workflows/deploy-site-core.yml',import.meta.url),'utf8');
  const repair=workflow.indexOf('Enforce canonical Church route ownership');
  const promote=workflow.indexOf('Candidate at 0%, verify routes, promote and auto-rollback on failure');
  assert.ok(repair>0&&promote>repair);
  assert.match(workflow,/node scripts\/ensure-church-route-ownership\.mjs/);
});


test('Church live ownership verification opens the quota circuit immediately on 429/1027 instead of retrying',async()=>{
  const source=await readFile(new URL('../scripts/ensure-church-route-ownership.mjs',import.meta.url),'utf8');
  assert.match(source,/isQuotaCircuitBreak/);
  assert.match(source,/quotaConfig\.circuitBreaker/);
  assert.match(source,/CF-QUOTA-001 circuit open/);
  assert.match(source,/no retry/);
});


test('Church Live canonical navigation never points at the retired /live/church path',async()=>{
  const [shell,workflow,tenants]=await Promise.all([
    readFile(new URL('../admin-shell.html',import.meta.url),'utf8'),
    readFile(new URL('../.github/workflows/deploy-site-core.yml',import.meta.url),'utf8'),
    readFile(new URL('../realtime-tenant-registry.js',import.meta.url),'utf8')
  ]);
  for(const source of [shell,workflow]) {
    assert.match(source,/https:\/\/ekodi\.kr\/ekodichurch\/live\//);
    assert.doesNotMatch(source,/https:\/\/ekodi\.kr\/live\/church/);
  }
  assert.match(tenants,/path:'\/ekodichurch\/live\/'/);
});

test('Shared Site release probes stay aligned with the canonical Church public URL',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8'));
  const canonical=manifest.worker.requests.find(item=>item.url===CHURCH_ROUTE_CONTRACT.publicUrl);
  assert.ok(canonical,'canonical Church public probe missing from guarded release');
  assert.deepEqual(canonical.statuses,[200]);
  assert.ok(canonical.headerExpect?.includes('x-ekodi-route: '+CHURCH_ROUTE_CONTRACT.publicRoute));
  assert.ok(canonical.expect?.includes('WELCOME TO EKODI CHURCH'));
  assert.ok(canonical.expect?.includes('에코디교회'));
  assert.ok(!canonical.expect?.includes('운영공간'));
  assert.ok(canonical.forbid?.includes('운영공간'));
  assert.ok(canonical.forbid?.includes('data-ekodi-operating-space-label'));
  assert.ok(canonical.headerExpect?.includes('x-ekodi-tenant-readability: v1'));
  assert.ok(canonical.headerExpect?.includes('x-ekodi-operating-space-label: v1'));
  const noSlash=manifest.worker.requests.find(item=>item.url===CHURCH_ROUTE_CONTRACT.publicUrl.replace(/\/$/,''));
  assert.ok(noSlash,'Church no-slash canonical redirect probe missing');
  assert.deepEqual(noSlash.statuses,[308]);
  assert.ok(noSlash.headerExpect?.includes('location: '+CHURCH_ROUTE_CONTRACT.publicUrl));
});



test('Church member root canonicalizes in Shared Site while descendants stay with Church Pages',async()=>{
  const wrangler=await readFile(new URL('../wrangler.site.toml',import.meta.url),'utf8');
  assert.match(wrangler,/pattern = "ekodi\.kr\/ekodichurch\/my"/);
  assert.doesNotMatch(wrangler,/pattern = "ekodi\.kr\/ekodichurch\/my\/\*"/);
  assert.doesNotMatch(wrangler,/pattern = "ekodi\.kr\/ekodichurch\/my\*"/);
  const source=await readFile(new URL('../scripts/ensure-church-route-ownership.mjs',import.meta.url),'utf8');
  assert.match(source,/memberRedirectRoutes/);
  assert.match(source,/retiredMemberRoutes/);
  assert.match(source,/Released Church member descendant route to Pages gateway/);
  assert.match(source,/MY GIVING/);
  assert.match(source,/MY ATTENDANCE/);
  assert.match(source,/YOGURT PURPLE/);
});

test('Shared Site manifest guards only the Church member canonical redirect',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8'));
  const member=manifest.worker.requests.find(item=>item.url===CHURCH_ROUTE_CONTRACT.memberUrl);
  assert.ok(member,'Church member canonical redirect probe missing');
  assert.deepEqual(member.statuses,[308]);
  assert.ok(member.headerExpect?.includes('location: '+CHURCH_ROUTE_CONTRACT.memberCanonicalUrl));
  assert.ok(member.headerExpect?.includes('x-ekodi-route: '+CHURCH_ROUTE_CONTRACT.memberRoute));
  assert.ok(member.headerExpect?.includes('x-ekodi-authority-scope: user'));
  assert.equal(member.expect,undefined);
});


test('pre-candidate Church route repair defers exact member response verification',async()=>{
  const source=await readFile(new URL('../scripts/ensure-church-route-ownership.mjs',import.meta.url),'utf8');
  const start=source.indexOf('export async function ensureChurchRouteOwnership');
  const end=source.indexOf('if(process.argv[1]',start);
  const ensureBody=source.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.doesNotMatch(ensureBody,/await verifyRedirect\(/);
  assert.match(ensureBody,/canonical redirect response verification deferred to guarded candidate deployment/);
  const manifest=JSON.parse(await readFile(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8'));
  const member=manifest.worker.requests.find(item=>item.url===CHURCH_ROUTE_CONTRACT.memberUrl);
  assert.deepEqual(member?.statuses,[308]);
  assert.ok(member?.headerExpect?.includes('location: '+CHURCH_ROUTE_CONTRACT.memberCanonicalUrl));
});


test('Church board carve-out stays on Shared Site and guarded candidate verifies board identity',async()=>{
  assert.deepEqual(CHURCH_ROUTE_CONTRACT.boardSharedRoutes,['ekodi.kr/ekodichurch/board*']);
  assert.equal(CHURCH_ROUTE_CONTRACT.boardUrl,'https://ekodi.kr/ekodichurch/board');
  assert.equal(CHURCH_ROUTE_CONTRACT.boardHealthUrl,'https://ekodi.kr/ekodichurch/board/api/health');
  assert.equal(CHURCH_ROUTE_CONTRACT.boardId,'site:ekodichurch:main');
  const wrangler=await readFile(new URL('../wrangler.site.toml',import.meta.url),'utf8');
  assert.match(wrangler,/pattern = "ekodi\.kr\/ekodichurch\/board\*"/);
  const source=await readFile(new URL('../scripts/ensure-church-route-ownership.mjs',import.meta.url),'utf8');
  assert.match(source,/boardSharedRoutes/);
  assert.match(source,/verifyBoardSurface/);
  assert.match(source,/Church board Shared Site route missing after repair/);
  const manifest=JSON.parse(await readFile(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8'));
  const board=manifest.worker.requests.find(item=>item.url===CHURCH_ROUTE_CONTRACT.boardHealthUrl);
  assert.ok(board,'Church board health probe missing');
  assert.deepEqual(board.statuses,[200]);
  assert.ok(board.headerExpect?.includes('x-ekodi-board-independent: true'));
  assert.ok(board.headerExpect?.includes('x-ekodi-board-id: '+CHURCH_ROUTE_CONTRACT.boardId));
  assert.ok(board.expect?.includes('"independent":true'));
  assert.ok(board.expect?.includes('"boardId":"'+CHURCH_ROUTE_CONTRACT.boardId+'"'));
});
