import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {isAllowedAuthenticatedPost,AUTH_READ_RPCS,normalizeTask,sanitizeNativeBrowserReceipt,redactNativeBrowserUrl} from '../scripts/ekodi-background-browser-worker.mjs';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const S='https://renzehysxirjilvdxacv.supabase.co';

test('authenticated mode may POST only Supabase auth calls and allowlisted read RPCs',()=>{
  for(const p of ['/auth/v1/verify','/auth/v1/token','/auth/v1/logout'])assert.equal(isAllowedAuthenticatedPost(S+p),true,p);
  assert.equal(isAllowedAuthenticatedPost(S+'/rest/v1/rpc/mnubiz_alumni_me'),true);
  assert.equal(isAllowedAuthenticatedPost(S+'/rest/v1/rpc/mnubiz_alumni_directory'),true);
  for(const bad of [S+'/rest/v1/rpc/mnubiz_alumni_update_me',S+'/rest/v1/rpc/mnubiz_alumni_admin_set_grade',S+'/rest/v1/mnubiz_alumni_members',
    'https://ekodi.kr/api/session','https://evil.example/auth/v1/verify',S+'/auth/v1/admin/users','not a url'])
    assert.equal(isAllowedAuthenticatedPost(bad),false,bad);
  assert.ok(AUTH_READ_RPCS.every(fn=>!/update|admin|set_|upsert|delete/.test(fn)),'read-only RPCs only');
});

test('authenticated flag is opt-in and the login token never comes from the task file',async()=>{
  assert.equal(normalizeTask({path:'/mnubiz/members'}).authenticated,false);
  assert.equal(normalizeTask({path:'/mnubiz/members',authenticated:true}).authenticated,true);
  const src=await read('scripts/ekodi-background-browser-worker.mjs');
  assert.match(src,/process\.env\.EKODI_BROWSER_AUTH_HANDOFF_HASH/);
  assert.doesNotMatch(src,/raw\.(authToken|token|handoff)/);
  assert.match(src,/if\(task\.authenticated\) snap\.bodyText='\[authenticated-redacted\]'/);
  assert.match(src,/BROWSER_AUTH_SCREENSHOT_FORBIDDEN/);
  assert.match(src,/auth\/v1\/logout\?scope=global/);
});

test('receipts drop the one-time token carried in the URL fragment',()=>{
  const token='a'.repeat(56);
  const url='https://ekodi.kr/mnubiz/members#ekodi_token='+token+'&ekodi_type=magiclink';
  assert.equal(redactNativeBrowserUrl(url),'https://ekodi.kr/mnubiz/members');
  const safe=JSON.stringify(sanitizeNativeBrowserReceipt({results:[{type:'initial-goto',url,path:'/mnubiz/members#ekodi_token='+token}],
    blockedMutations:[{method:'POST',url:S+'/rest/v1/x?token='+token}],pageErrors:['failed at '+url+' for 010-1234-5678 a@b.kr']}));
  assert.ok(!safe.includes(token));
  assert.ok(!safe.includes('010-1234-5678'));
  assert.ok(!safe.includes('a@b.kr'));
});

test('authenticated workflow: main only, masked one-time login, least-privilege verifier, no artifacts',async()=>{
  const wf=await read('.github/workflows/ekodi-authenticated-browser-check.yml');
  assert.match(wf,/workflow_run:\n    workflows: \["Deploy EKODI Operating Space", "Deploy EKODI MNU Alumni Members Schema"\]/);
  assert.match(wf,/github\.event\.workflow_run\.conclusion == 'success' && github\.event\.workflow_run\.head_branch == 'main'/);
  assert.match(wf,/'\["desktop","mobile-portrait"\]'/);
  assert.match(wf,/^  workflow_dispatch:/m);
  assert.doesNotMatch(wf,/^\s*pull_request(_target)?:/m,'never runs on PR code');
  assert.doesNotMatch(wf,/upload-artifact/);
  assert.match(wf,/github\.ref == 'refs\/heads\/main' &&/);
  assert.match(wf,/environment: production/);
  assert.match(wf,/::add-mask::\$hash/);
  assert.match(wf,/::add-mask::\$service/);
  assert.match(wf,/browser-verifier@ekodi\.kr/);
  assert.match(wf,/is_system,grade\) select '에코디 점검계정','\$VERIFIER_EMAIL',true,'associate'/);
  assert.match(wf,/options: \['\/mnubiz\/members', '\/my', '\/cgma\/admin\/member', '\/cgma\/admin\/accounting', '\/cgma\/admin\/accounting\?year=2000', '\/gongbang\/order\/', '\/gongbang\/my\/', '\/ekodimission\/admin\/documents', '\/ekodichurch\/admin\/documents'(, '\/[a-z0-9\/?=-]+')*\]/);
  // EKODI-AUTH-BROWSER-ADMIN-001 (owner approval 2026-12-07, 'A방식'): admin role exists only for the job.
  assert.match(wf,/name: Grant job-scoped site-admin role \(admin surfaces only\)\n        if: startsWith\(inputs\.surface_path, '\/cgma\/admin'\) \|\| /);
  assert.match(wf,/source='ekodi-auth-browser-ephemeral'/);
  assert.match(wf,/name: Revoke job-scoped site-admin role\n        if: always\(\)/);
  assert.ok(wf.indexOf('Revoke job-scoped site-admin role')>wf.indexOf('Run EKODI authenticated browser'),'revoke runs after the browser');
  assert.doesNotMatch(wf,/allowMutation:true/);
  // 통합 로그인 실증(/my): 같은 에코디 ID가 다시 로그인하지 않고 다른 사이트에서도 인식된다. 쓰기는 하지 않는다.
  assert.match(wf,/"path":"\/mnubiz\/members"\},\{"type":"waitFor","selector":"#mb-profile"/);
  // Only owner-approved write canaries may click or fill: the 2000년 sandbox ledger
  // (CGMA-ACCOUNTING-WRITE-CANARY-001) and the marked Gongbang request (GONGBANG-REQUEST-CANARY-001).
  let withoutCanary=wf;
  for(const marker of ['/cgma/admin/accounting\\?year=2000)','            /gongbang/order/)','            /gongbang/my/)']){
    const at=withoutCanary.indexOf(marker);
    assert.ok(at>0,'canary case present: '+marker);
    withoutCanary=withoutCanary.slice(0,at)+withoutCanary.slice(withoutCanary.indexOf(';;',at));
  }
  assert.doesNotMatch(withoutCanary,/"type":"(click|fill|press)"/);
  assert.match(wf,/assertHidden","selector":"#mb-directory"/);
  assert.match(wf,/bodyText != "\[authenticated-redacted\]"/);
  assert.match(wf,/rm -rf artifacts/);
});

test('system verifier is hidden from member lists and can never be an officer or 정회원',async()=>{
  const sql=await read('supabase/migrations/20261203153000_mnubiz_alumni_system_member.sql');
  assert.match(sql,/add column if not exists is_system boolean not null default false/);
  assert.match(sql,/check \(not is_system or \(officer_role is null and grade='associate'\)\)/);
  assert.equal((sql.match(/where not m\.is_system/g)||[]).length,2);
});

test('converger runs post-merge lanes when GitHub answers 5xx after the merge landed',async()=>{
  const c=await read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(c,/MERGE-5XX-RECONCILE-20261203/);
  assert.match(c,/if\(after\?\.merged===true&&String\(after\?\.head\?\.sha\|\|''\)===headSha\)\{[\s\S]{0,200}await dispatchPostMergeDeploys\(\);/);
});

test('production lanes dispatch the logged-in check themselves after success',async()=>{
  for(const f of ['.github/workflows/deploy-space.yml','.github/workflows/deploy-mnubiz-alumni-members-schema.yml']){
    const wf=await read(f);
    assert.match(wf,/authenticated-check:\n    needs: production\n    if: github\.ref == 'refs\/heads\/main' && github\.event_name != 'pull_request' && needs\.production\.result == 'success'/,f);
    assert.match(wf,/actions\/workflows\/ekodi-authenticated-browser-check\.yml\/dispatches/,f);
  }
});

test('site-admin role lookup RPC is allowlisted as a read; other RPCs stay blocked (2026-12-07)',()=>{
  assert.ok(isAllowedAuthenticatedPost('https://renzehysxirjilvdxacv.supabase.co/rest/v1/rpc/current_site_activity_contexts'));
  assert.ok(!isAllowedAuthenticatedPost('https://renzehysxirjilvdxacv.supabase.co/rest/v1/rpc/set_site_access'));
  assert.ok(!isAllowedAuthenticatedPost('https://renzehysxirjilvdxacv.supabase.co/rest/v1/site_access_registry'));
});

test('job-scoped grant targets the cgma tenant by site_key and fails closed on zero rows (2026-12-07)',()=>{
  const wf=readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml',import.meta.url),'utf8');
  const grant=wf.slice(wf.indexOf('Grant job-scoped site-admin role'),wf.indexOf('Build authenticated task'));
  assert.match(grant,/\/cgma\/admin\*\) site_key=cgma;;/);
  assert.match(grant,/settings->>'site_key'='\$site_key'/);
  assert.doesNotMatch(grant,/t\.slug='cgma'/);
  assert.match(grant,/returning 1 as granted/);
  assert.match(grant,/jq 'length'\)" = 1/);
});

test('admin shell catalog snapshots are allowlisted reads (2026-12-07)',()=>{
  for(const rpc of ['tenant_site_service_catalog_snapshot','tenant_ai_tool_catalog_snapshot'])
    assert.ok(isAllowedAuthenticatedPost(`https://renzehysxirjilvdxacv.supabase.co/rest/v1/rpc/${rpc}`),rpc);
  assert.ok(!isAllowedAuthenticatedPost('https://renzehysxirjilvdxacv.supabase.co/rest/v1/rpc/tenant_site_service_catalog_update'));
});

test('cgma admin proof asserts 상인회 정관 on the bylaws page so mobile (collapsed menu) proves it too (2026-12-07)',()=>{
  const wf=readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml',import.meta.url),'utf8');
  const line=wf.split('\n').find(l=>l.includes('"selector":".cgma-member-table"'));
  assert.ok(line.indexOf('"상인회 정관"')>line.indexOf('"path":"/cgma/admin/bylaws"'));
});

test('authenticated checks are serialized: one verifier, one login and one role grant at a time (2026-12-07)',()=>{
  const wf=readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml',import.meta.url),'utf8');
  assert.match(wf,/concurrency:\n  group: ekodi-authenticated-browser-check-verifier\n  cancel-in-progress: false/);
  assert.match(wf,/max-parallel: 1/);
});

test('cgma admin proof covers the 가입연도 selector and the 납부일자 column (2026-12-07)',()=>{
  const wf=readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml',import.meta.url),'utf8');
  const line=wf.split('\n').find(l=>l.includes('"selector":".cgma-member-table"'));
  assert.match(line,/"selector":"#cgmaMemberYearFilter"/);
  assert.match(line,/"text":"납부일자"/);
});

test('cgma admin proof checks newest-first order and the year column without recording member data (2026-12-07)',()=>{
  const wf=readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml',import.meta.url),'utf8');
  const line=wf.split('\n').find(l=>l.includes('"selector":".cgma-member-table"'));
  const actions=JSON.parse(line.trim().replace(/^actions='/,'').replace(/';*\s*$/,''));
  const tables=actions.filter(a=>a.type==='assertTable');
  assert.deepEqual(tables.map(t=>[t.column,t.order||null,t.parse||null,t.cellPattern||null]),[[1,'desc','date',null],[2,null,null,'^\\d{4}년$']]);
});

test('cgma 수입·지출 manager view is an allowlisted logged-in proof that never saves (2026-12-07)',()=>{
  const wf=readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml',import.meta.url),'utf8');
  assert.match(wf,/options: \['\/mnubiz\/members', '\/my', '\/cgma\/admin\/member', '\/cgma\/admin\/accounting', '\/cgma\/admin\/accounting\?year=2000', '\/gongbang\/order\/', '\/gongbang\/my\/', '\/ekodimission\/admin\/documents', '\/ekodichurch\/admin\/documents'(, '\/[a-z0-9\/?=-]+')*\]/);
  const line=wf.split('\n').find(l=>l.includes('"selector":"#cgmaAccPanel"')&&l.includes('"selector":".cgma-acc-table"'));
  assert.ok(line,'accounting actions present');
  assert.match(line,/"text":"총무 관리"/);           // server answered role=manager for a site admin
  assert.match(line,/"selector":".cgma-acc-table"/);
  assert.doesNotMatch(line,/"type":"(click|fill|press)"/); // no save attempt in this lane
  // the job-scoped site-admin grant covers every /cgma/admin surface, including accounting
  assert.match(wf,/if: startsWith\(inputs\.surface_path, '\/cgma\/admin'\)/);
});

test('SITE-VERIFY-MATRIX-001: 선교회·교회 관리자도 같은 작업 한정 권한으로 로그인→권한을 증명한다 (2026-12-09)',()=>{
  const wf=readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml',import.meta.url),'utf8');
  assert.match(wf,/'\/ekodimission\/admin\/documents', '\/ekodichurch\/admin\/documents'(, '\/[a-z0-9\/?=-]+')*\]/);
  assert.match(wf,/if: startsWith\(inputs\.surface_path, '\/cgma\/admin'\) \|\| startsWith\(inputs\.surface_path, '\/ekodimission\/admin'\) \|\| startsWith\(inputs\.surface_path, '\/ekodichurch\/admin'\)( \|\| startsWith\(inputs\.surface_path, '\/[a-z]+\/admin'\))*\n\s+env:\n\s+SURFACE: \$\{\{ inputs\.surface_path \}\}/);
  // fixed map only; an unmapped surface stops the job
  assert.match(wf,/\/cgma\/admin\*\) site_key=cgma;;\n\s+\/ekodimission\/admin\*\) site_key=mission;;\n\s+\/ekodichurch\/admin\*\) site_key=church;;\n(\s+\/[a-z]+\/admin\*\) site_key=[a-z]+;;\n)*\s+\*\) echo 'surface has no site-admin mapping'; exit 1;;/);
  assert.match(wf,/where t\.settings->>'site_key'='\$site_key' and/);
  // read-only lanes: no click/fill in the new cases
  for(const c of ['/ekodimission/admin/documents)','/ekodichurch/admin/documents)']){
    const at=wf.indexOf(c); const block=wf.slice(at,wf.indexOf(';;',at));
    assert.ok(at>0,c); assert.doesNotMatch(block,/"type":"(click|fill|press)"/);
  }
  // the revoke step still removes every ephemeral row regardless of site
  assert.match(wf,/delete from public\.site_access_registry where lower\(email\)='\$VERIFIER_EMAIL' and source='ekodi-auth-browser-ephemeral';/);
});

test('ACTIVITY-ROSTER-AUTH-BROWSER-001: authenticated runs read the mission activity roster through the gateway, never write', async () => {
  const w = await import('../scripts/ekodi-background-browser-worker.mjs');
  const url = 'https://ekodi.kr/mission/api/admin/activity-rpc';
  for (const rpc of ['activity_admin_snapshot', 'activity_admin_payment_snapshot', 'activity_admin_message_history', 'mission_christmas_2026_admin_snapshot']) assert.equal(w.isAllowedAuthenticatedGatewayPost(url, JSON.stringify({ rpc, args: {} })), true, rpc);
  for (const rpc of ['activity_admin_update_participation', 'activity_admin_add_participant', 'activity_admin_share_status', 'activity_admin_create_share', 'activity_admin_record_message', 'ekodi_points_operator_award_attendance', 'mission_christmas_2026_admin_settings', 'mission_christmas_2026_publish']) assert.equal(w.isAllowedAuthenticatedGatewayPost(url, JSON.stringify({ rpc, args: {} })), false, rpc);
  assert.equal(w.isAllowedAuthenticatedGatewayPost('https://evil.example/mission/api/admin/activity-rpc', '{"rpc":"activity_admin_snapshot"}'), false);
  assert.equal(w.isAllowedAuthenticatedGatewayPost(url + '?x=1', '{"rpc":"activity_admin_snapshot"}'), false);
  assert.equal(w.isAllowedAuthenticatedGatewayPost(url, 'not json'), false);
  const wf = readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml', import.meta.url), 'utf8');
  assert.match(wf, /'\/ekodimission\/admin\/activities\?activity=261225-christmas-open-table'/);
  assert.match(wf, /\/ekodimission\/admin\/activities\\\?activity=261225-christmas-open-table\)/);
});

test('ACTIVITY-ROSTER-COMPACT-001: one participant fits two rows on a phone, free events hide the payment picker', () => {
  const src = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');
  assert.match(src, /ACTIVITY-ROSTER-COMPACT-001/);
  assert.match(src, /grid-template-columns:26px minmax\(0,1fr\) auto auto/);
  assert.match(src, /tr\[data-free\] td \[data-payment-status\]\{display:none\}/);
  assert.match(src, /<label class="activity-party"><input data-field="partySize"/);
  assert.match(src, /data-activity-points>포인트<\/button>/);
});

test('BBQCG-ADMIN-AUTH-BROWSER-001: 비비큐 점검은 비비큐 조회만 허용하고 권한을 반드시 회수한다 (2026-12-28)',async()=>{
  const {isAllowedCanaryMutation,BBQCG_ADMIN_READ_RPCS}=await import('../scripts/ekodi-background-browser-worker.mjs');
  const P='bbqcg-admin-read',rpc=n=>S+'/rest/v1/rpc/'+n,ok=JSON.stringify({p_slug:'bbqcg'});
  for(const n of BBQCG_ADMIN_READ_RPCS)assert.equal(isAllowedCanaryMutation(P,'POST',rpc(n),ok),true,n);
  for(const n of ['store_staff_save','store_staff_month_save','store_staff_shifts_save','store_employer_save','store_clock_link_set','store_clock_fix','update_storefront_public_settings_v3','store_menu_set_homepage_visibility'])assert.equal(isAllowedCanaryMutation(P,'POST',rpc(n),ok),false,n);
  assert.equal(isAllowedCanaryMutation(P,'POST',rpc('store_staff_year_snapshot'),JSON.stringify({p_slug:'jadam'})),false);
  assert.equal(isAllowedCanaryMutation(P,'POST','https://ekodi.kr/workspace-api/v1/store-promo/week/ensure',ok),false);
  assert.equal(isAllowedCanaryMutation('','POST',rpc('store_staff_year_snapshot'),ok),false);
  assert.equal(isAllowedAuthenticatedPost(rpc('store_staff_year_snapshot')),false);
  const wf=await read('.github/workflows/ekodi-authenticated-browser-check.yml');
  assert.match(wf,/name: Grant job-scoped BBQ store-admin role[^\n]*\n        if: inputs\.surface_path == '\/bbqcg\/\?view=my'/);
  assert.match(wf,/mutation_policy=bbqcg-admin-read\n\s+start_path=\/my\n/);
  assert.match(wf,/name: Revoke BBQ store-admin role\n        if: always\(\)/);
  const line=wf.split('\n').find(l=>l.includes('/bbqcg/admin/staff?embed=my'));assert.ok(line);assert.doesNotMatch(line,/"type":"(click|fill|press|select)"/);
});
