import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [wrangler, workflow, amendment, manifestText] = await Promise.all([
  readFile(new URL('../wrangler.site.toml', import.meta.url), 'utf8'),
  readFile(new URL('../.github/workflows/deploy-site-core.yml', import.meta.url), 'utf8'),
  readFile(new URL('../governance/amendments/2026-09-03-cgma-public-domain-v1.5.2.json', import.meta.url), 'utf8'),
  readFile(new URL('../deploy/manifests/shared-site.worker.json', import.meta.url), 'utf8'),
]);

test('CGMA external DNS stays outside Shared Site ownership until approved cutover', () => {
  assert.doesNotMatch(wrangler, /pattern = "(?:www\.)?cgma\.or\.kr"/);
  assert.match(amendment, /move cgma\.or\.kr DNS from the legacy provider to the EKODI edge only after DNS authority is available/);
  assert.match(workflow, /'https:\/\/cgma\.or\.kr\/'/);
  assert.match(workflow, /'https:\/\/www\.cgma\.or\.kr\/'/);
});

test('Shared Site domain repair enforces only the canonical apex custom domain', () => {
  assert.doesNotMatch(workflow, /for host in[^\n]*cgma\.or\.kr/);
  assert.match(workflow, /root_host='ekodi\.kr'/);
  assert.match(workflow, /custom_domain_count=.*grep -c 'custom_domain = true'/);
  assert.match(workflow, /Unexpected Shared Site custom domain attachment detected/);
  assert.match(workflow, /Unexpected Shared Site custom domain remains attached after synchronization/);
});

test('Shared Site candidate smoke excludes the independently routed CGMA public gateway', () => {
  const manifest = JSON.parse(manifestText);
  const urls = manifest.worker.requests.map(request => request.url);
  for (const url of [
    'https://ekodi.kr/cgma',
    'https://ekodi.kr/cgma/',
    'https://ekodi.kr/cgma/marketing',
    'https://ekodi.kr/cgma/accounting',
  ]) assert.ok(!urls.includes(url), `independently routed CGMA URL leaked into Shared Site candidate smoke: ${url}`);
});

test('CGMA edge workflow pins board delegation source and verifies independent board', async () => {
  const cgmaWorkflow=await readFile(new URL('../.github/workflows/deploy-cgma-apex-edge.yml',import.meta.url),'utf8');
  // Pin bumped 2026-10-20: motor festival delegation (cheonggye-market #181), on top of cgma.or.kr (#180).
  assert.match(cgmaWorkflow, /CGMA_SOURCE_REF: 'f9e6184cd676cd8487242521cf77cc5041eb34c3'/);
  assert.match(cgmaWorkflow, /grep -Fq 'isMotorFestivalPath' cgma-root-gateway\.js/);
  assert.match(cgmaWorkflow, /grep -Fq 'delegatedMotorFestivalResponse' cgma-root-gateway\.js/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/motor-festival-2026\/' 'id="apply"' 'cgma-motor-festival-2026'/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/checkin\/' 'id="checkinForm"' 'cgma-checkin'/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/my\/' 'id="tabs"' 'cgma-my'/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/sign\/' '청계면상인회 전자서명' 'cgma-edoc-sign'/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/pass' '청계패스 · 청계면상인회' 'cgma-my'/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/admin\/member' 'id="tabs"' 'cgma-my'/, 'work menu address lands on the CGMA My page');
  assert.match(cgmaWorkflow, /check_protected_asset '\/cgma\/admin\/assets\/cgma-motor-festival-admin\.js' 'mountCgmaMotorFestivalAdmin' 'admin-workspace-asset'/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma' '<link rel="canonical" href="https:\/\/cgma\.or\.kr\/">' 'cgma-root-gateway'/);
  assert.match(cgmaWorkflow, /grep -Fq 'isBoardPath' cgma-root-gateway\.js/);
  assert.match(cgmaWorkflow, /grep -Fq 'delegatedBoardResponse' cgma-root-gateway\.js/);
  assert.match(cgmaWorkflow, /grep -Fq 'isAiEducationPath' cgma-root-gateway\.js/);
  assert.match(cgmaWorkflow, /grep -Fq 'delegatedAiEducationResponse' cgma-root-gateway\.js/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/ai-education\/' '우리 가게에 필요한 AI 교육을 찾아보세요' 'cgma-ai-education-survey'/);
  assert.match(cgmaWorkflow, /check_cgma '\/cgma\/ai-education\/app\.js' 'const questions = \[' 'cgma-ai-education-survey'/);
  assert.match(cgmaWorkflow, /grep -Fq 'x-ekodi-cgma-board-diagnostic' cgma-root-gateway\.js/);
  assert.match(cgmaWorkflow,/binding = "EKODI_BOARD"/);
  assert.match(cgmaWorkflow,/service = "ekodi-cgma-board-internal"/);
  assert.ok(cgmaWorkflow.indexOf('Deploy route-less CGMA board service before edge delegation') < cgmaWorkflow.indexOf('Deploy CGMA apex edge with central Production authority'));
  assert.match(cgmaWorkflow,/deploy --config \.ekodi-control\/wrangler\.cgma-board-internal\.toml/);
  // Verify that diagnostics stay on the authenticated Service Binding release path.
  assert.match(cgmaWorkflow, /node verify-root-gateway\.mjs/);
  assert.match(cgmaWorkflow, /persist-credentials: false/);
  assert.match(cgmaWorkflow, /grep -Fq 'service = "shy-thunder-39a4"'/);
  assert.match(cgmaWorkflow, /grep -Fq 'board\.internal\.ekodi' cgma-root-gateway\.js/);
  assert.ok(cgmaWorkflow.includes("check_upstream 'https://cheonggye-market.pages.dev/ai-education/' '우리 가게에 필요한 AI 교육을 찾아보세요'"));
  assert.ok(cgmaWorkflow.includes("check_upstream 'https://cheonggye-market.pages.dev/ai-education/app.js' 'const questions = ['"));
  assert.ok(cgmaWorkflow.includes("check_upstream 'https://cheonggye-market.pages.dev/ai-education/questions.mjs' 'export const SURVEY_QUESTIONS'"));
  assert.ok(cgmaWorkflow.includes("check_upstream 'https://cheonggye-market.pages.dev/ai-education/report/' 'AI 교육 수요조사 통계'"));
  assert.ok(cgmaWorkflow.includes("check_cgma '/cgma/ai-education/questions.mjs' 'export const SURVEY_QUESTIONS' 'cgma-ai-education-survey'"));
  assert.ok(cgmaWorkflow.includes("check_cgma '/cgma/ai-education/report/' 'AI 교육 수요조사 통계' 'cgma-ai-education-survey'"));
  assert.match(cgmaWorkflow,/survey_stats_code/);
  assert.match(cgmaWorkflow,/survey_share_code/);
  assert.match(cgmaWorkflow,/share_expired_or_revoked/);
  assert.match(cgmaWorkflow,/login_required/);
  assert.match(cgmaWorkflow, /check_board '\/cgma\/board'/);
  assert.match(cgmaWorkflow, /x-ekodi-board-independent: true/);
  assert.match(cgmaWorkflow, /x-ekodi-board-id: site:cgma:main/);
});


test('CGMA production verifier accepts authenticated protection for admin assets without weakening the route', async () => {
  const cgmaWorkflow=await readFile(new URL('../.github/workflows/deploy-cgma-apex-edge.yml',import.meta.url),'utf8');
  assert.match(cgmaWorkflow, /check_protected_asset\(\)/);
  assert.match(cgmaWorkflow, /--max-redirs 0/);
  assert.match(cgmaWorkflow, /\^30\[12378\]\$/);
  assert.match(cgmaWorkflow, /location.*\/auth\//s);
  assert.match(cgmaWorkflow, /check_protected_asset '\/cgma\/admin\/assets\/cgma-member-admin\.js'/);
  assert.match(cgmaWorkflow, /check_protected_asset '\/cgma\/admin\/assets\/cgma-member-admin\.css'/);
});


test('CGMA board verification is release-critical while unrelated protected assets are advisory', async () => {
  const cgmaWorkflow=await readFile(new URL('../.github/workflows/deploy-cgma-apex-edge.yml',import.meta.url),'utf8');
  const board=cgmaWorkflow.indexOf("check_board '/cgma/board'");
  const jsAsset=cgmaWorkflow.indexOf("if ! check_protected_asset '/cgma/admin/assets/cgma-member-admin.js'");
  const cssAsset=cgmaWorkflow.indexOf("if ! check_protected_asset '/cgma/admin/assets/cgma-member-admin.css'");
  assert.ok(board>0&&jsAsset>board&&cssAsset>jsAsset);
  assert.match(cgmaWorkflow,/::warning::CGMA member admin JS asset verification is degraded/);
  assert.match(cgmaWorkflow,/::warning::CGMA member admin CSS asset verification is degraded/);
});


test('CGMA board gate waits for Shared Site readiness before blocking production', async () => {
  const cgmaWorkflow=await readFile(new URL('../.github/workflows/deploy-cgma-apex-edge.yml',import.meta.url),'utf8');
  const ensure=cgmaWorkflow.indexOf('Ensure current Shared Site board runtime before verification');
  const verify=cgmaWorkflow.indexOf('Verify CGMA edge production');
  assert.ok(ensure>0&&verify>ensure);
  assert.match(cgmaWorkflow,/\/cgma\/board\/api\/health\?edge_release=/);
  assert.match(cgmaWorkflow,/actions\/workflows\/deploy-site-core\.yml\/dispatches/);
  assert.match(cgmaWorkflow,/for attempt in \$\(seq 1 72\)/);
  assert.match(cgmaWorkflow,/sleep 5/);
  assert.match(cgmaWorkflow,/bounded Shared Site wait/);
  assert.doesNotMatch(cgmaWorkflow,/name: Dispatch current EKODI Shared Site guarded release/);
});

test('edge release proves the admin home is the EKODI site admin and the old console stays at /operations-admin (2026-12-09)', async () => {
  const wf = await readFile(new URL('../.github/workflows/deploy-cgma-apex-edge.yml', import.meta.url), 'utf8');
  assert.match(wf, /check_cgma '\/cgma\/admin' 'data-ekodi-workspace-admin-runtime' 'workspace-admin'/);
  assert.match(wf, /check_cgma '\/cgma\/operations-admin\/' 'id="adminApp"' 'cgma-root-gateway'/);
  assert.doesNotMatch(wf, /check_cgma '\/cgma\/admin' 'id="adminApp"'/);
});
