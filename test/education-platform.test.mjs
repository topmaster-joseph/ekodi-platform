import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EKODI_SERVICE_MANIFEST } from '../ekodi-service-manifest.js';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('Education is one active platform with Admission and Study areas',async()=>{
  const service=EKODI_SERVICE_MANIFEST.services.find(row=>row.id==='edu');
  assert.ok(service);
  assert.notEqual(service.state,'planned');
  assert.equal(service.url,'https://ekodi.kr/edu/');
  assert.equal(service.shellIntegration,'worker-injected');
  assert.equal(service.authMode,'client');
  assert.equal(service.openSso,true);
  assert.ok(service.capabilities.includes('admission'));
  assert.ok(service.capabilities.includes('study'));
  const [home,admission,study]=await Promise.all([read('education/index.html'),read('education/admission/index.html'),read('education/study/index.html')]);
  assert.match(home,/TWO AREAS · ONE EDUCATION CONTEXT/);
  assert.match(admission,/ADMISSION · SOURCE FIRST/);
  assert.match(study,/STUDY · CONTINUITY/);
});

test('Education first release protects high-impact actions and sensitive documents',async()=>{
  const [home,admission,worker]=await Promise.all([read('education/index.html'),read('education/admission/index.html'),read('education-worker.js')]);
  assert.match(home,/민감한 여권·성적표·재정증빙 파일을 저장하지 않습니다/);
  assert.match(admission,/원서 자동제출 없음/);
  assert.match(admission,/근거 없는 합격확률 없음/);
  assert.match(worker,/submissionExecution:false/);
  assert.match(worker,/sensitiveDocumentStorage:false/);
  assert.match(worker,/officialSourceRequired:true/);
});

test('Education is an isolated Worker with Shell and admin handoff',async()=>{
  const [worker,boundaries,production,staging]=await Promise.all([read('education-worker.js'),read('platform-boundaries.json'),read('wrangler.education.toml'),read('wrangler.education.staging.toml')]);
  assert.match(worker,/injectEkodiShell/);
  // SITE-ADMIN-SERVICE-PAGES-001 (2026-12-25): /edu/admin is the education site's own admin page.
  assert.match(worker,/serviceSiteAdminResponse\('edu',request\)/);
  assert.match(boundaries,/"education"/);
  assert.match(boundaries,/education_\*/);
  assert.match(production,/pattern = "edu\.ekodi\.kr"/);
  assert.match(production,/DATA_MODE = "production"/);
  assert.match(staging,/DATA_ENABLED = "false"/);
  assert.match(staging,/DATA_MODE = "isolated-staging"/);
});

test('Admin Campus observes Education as live, not planned',async()=>{
  const campus=await read('campus-actions.js');
  assert.match(campus,/name: '에코디교육', domain: 'edu\.ekodi\.kr'/);
  assert.doesNotMatch(campus,/domain: 'edu\.ekodi\.kr'[^\n]*lifecycle: 'planned'/);
});

test('Education browser code stores planning metadata only and parses',async()=>{
  const app=await read('education/app.js');
  assert.match(app,/ekodi_education_planner_v1/);
  assert.doesNotMatch(app,/passport|성적표|재정증빙|resident|주민등록/i);
  assert.match(app,/isHttps/);
  execFileSync(process.execPath,['--check',fileURLToPath(new URL('../education/app.js',import.meta.url))],{stdio:'pipe'});
  execFileSync(process.execPath,['--check',fileURLToPath(new URL('../education-worker.js',import.meta.url))],{stdio:'pipe'});
});

test('Education PR staging accepts only a real Cloudflare Access isolation challenge before content verification',async()=>{
  const workflow=await read('.github/workflows/deploy-education.yml');
  assert.ok(workflow.includes('access_code=$(curl -sS -D /tmp/edu-stage-access-headers'));
  assert.ok(workflow.includes('access_location=$(awk'));
  assert.ok(workflow.includes('^30[12378]$'));
  assert.ok(workflow.includes('cloudflareaccess\\.com/cdn-cgi/access/login/'));
  assert.match(workflow,/Education staging is isolated behind Cloudflare Access/);
  assert.match(workflow,/for attempt in \$\(seq 1 18\); do[\s\S]*EKODI Education isolated staging verified/);
  const production=workflow.split('  production:')[1]||'';
  assert.match(production,/EKODI Education production verified/);
  assert.match(production,/x-ekodi-shell: v2/);
});

test('Post-promotion Education code does not retain unused rollout hooks',async()=>{
  const [app,worker,production]=await Promise.all([read('education/app.js'),read('education-worker.js'),read('wrangler.education.toml')]);
  assert.doesNotMatch(app,/data-auth-link|bindJourneyLinks/);
  assert.doesNotMatch(worker,/journeyUrl/);
  assert.doesNotMatch(production,/release workflow reconciles this custom-domain trigger/i);
});


test('MNU staff AI bootcamp is a nested Study course with 4 lessons and 6 groups',async()=>{
  const {COURSE}=await import('../education/study/ai-bootcamp/catalog.js');
  const [study,classroom,script]=await Promise.all([
    read('education/study/index.html'),
    read('education/study/ai-bootcamp/index.html'),
    read('education/study/ai-bootcamp/classroom.js')
  ]);
  assert.match(study,/href="\/edu\/study\/ai-bootcamp\/"/);
  assert.match(classroom,/교직원 AI 부트캠프 강의실/);
  assert.match(classroom,/id="presentDialog"/);
  assert.match(script,/showModal\(\)/);
  assert.match(script,/navigator\.clipboard/);
  assert.match(script,/data-export/);
  assert.equal(COURSE.lessons.length,4);
  assert.equal(COURSE.batches.length,6);
  assert.equal(COURSE.lessons.every(row=>row.prompt&&row.verify.length===4&&row.steps.length>=4),true);
  assert.equal(COURSE.schedule.reduce((total,entry)=>total+entry.minutes,0),120);
  assert.equal(COURSE.lessons.length*COURSE.batches.length,24);
  assert.equal(COURSE.lessons.length*COURSE.batches.length*120,2880);
  execFileSync(process.execPath,['--check',fileURLToPath(new URL('../education/study/ai-bootcamp/catalog.js',import.meta.url))],{stdio:'pipe'});
  execFileSync(process.execPath,['--check',fileURLToPath(new URL('../education/study/ai-bootcamp/classroom.js',import.meta.url))],{stdio:'pipe'});
});

test('AI bootcamp keeps public classroom synthetic and CSP-compatible',async()=>{
  const [html,app,catalog,css,data]=await Promise.all([
    read('education/study/ai-bootcamp/index.html'),
    read('education/study/ai-bootcamp/classroom.js'),
    read('education/study/ai-bootcamp/catalog.js'),
    read('education/study/ai-bootcamp/classroom.css'),
    read('education/study/ai-bootcamp/data/sample.csv')
  ]);
  assert.doesNotMatch(html,/<script(?![^>]*src=)[^>]*>/);
  assert.doesNotMatch(html,/\sonclick=/);
  assert.doesNotMatch(html,/<style[\s>]/);
  assert.match(html,/\.\/classroom\.css/);
  assert.match(html,/type="module" src="\.\/classroom\.js"/);
  assert.match(html,/개인정보/);
  assert.match(app,/URL\.createObjectURL/);
  assert.match(app,/실제 운영 실적이 아닙니다/);
  assert.match(catalog,/syntheticOnly": true/);
  assert.match(css,/@media\(max-width:650px\)/);
  assert.match(data,/만족도평균_가상/);
  assert.doesNotMatch(html+app+catalog,/\b010-\d{4}-\d{4}\b|cgma4989@gmail\.com|SUPABASE_SERVICE_ROLE_KEY|sk-[A-Za-z0-9]{16}/);
});

test('Education guarded Study release and rollback canaries match real stable page markers',async()=>{
  const [manifestText,studyHtml]=await Promise.all([
    read('deploy/manifests/education.worker.json'),
    read('education/study/index.html'),
  ]);
  const manifest=JSON.parse(manifestText);
  const probe=manifest.worker.requests.find(row=>row.url.endsWith('/study'));
  assert.ok(probe,'Study canary required');
  assert.deepEqual(probe.statuses,[200]);
  for(const marker of probe.expect){
    assert.ok(studyHtml.includes(marker),`Study canary must match actual HTML: ${marker}`);
  }
  assert.ok(probe.expect.includes('EKODI Education'));
  assert.ok(!probe.expect.includes('EKODI Work'));
});


test('Lifelong-learning home offers truthful local discovery without changing Admission or Study',async()=>{
  const [home,styles,filter]=await Promise.all([
    read('education/index.html'),
    read('education/lifelong-home.css'),
    read('education/lifelong-home.js')
  ]);
  assert.match(home,/배움을 가르침으로/);
  assert.match(home,/전문교육 · 교육자 지원/);
  assert.match(home,/id="education-learning-bridge"/);
  assert.match(home,/평생학습/);
  assert.match(home,/id="learningSearch"/);
  assert.match(home,/id="learningQuery"/);
  assert.match(home,/id="learningResults"/);
  assert.match(home,/id="learningResult"/);
  assert.match(home,/id="learningEmpty"/);
  assert.match(home,/id="learningClear"/);
  assert.equal((home.match(/class="interest-card"/g)||[]).length,6);
  assert.equal((home.match(/class="path-card"/g)||[]).length,12);
  for(const path of ['/edu/admission/','/edu/study/','/edu/study/academy/','/edu/study/ai-bootcamp/','https://ekodi.kr/learn/','https://ekodi.kr/research/']){
    assert.ok(home.includes('href="' + path + '"'),'preserve route ' + path);
  }
  for(const portal of ['https://www.kmooc.kr/','https://www.all.go.kr/','https://www.jntle.kr/']){
    assert.ok(home.includes(portal),'official portal ' + portal);
  }
  assert.match(home,/실시간 모집 검색은 아닙니다/);
  assert.match(home,/모집 중인 강좌/);
  assert.match(home,/민감한 여권·성적표·재정증빙 파일을 저장하지 않습니다/);
  assert.match(home,/id="authButton"/);
  assert.match(home,/id="identityName"/);
  assert.match(home,/id="taskCount"/);
  assert.match(home,/id="shortlistCount"/);
  assert.match(home,/id="studyCount"/);
  assert.match(home,/id="todayList"/);
  assert.match(styles,/body\[data-area="home"\]/);
  assert.match(styles,/@media\(max-width:540px\)/);
  assert.match(styles,/focus-visible/);
  assert.match(filter,/addEventListener\('submit'/);
  assert.match(filter,/aria-current/);
  assert.match(filter,/entry\.hidden = !match/);
  assert.doesNotMatch(filter,/\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|innerHTML/);
  assert.doesNotMatch(home,/\sonclick=|<script(?![^>]*\bsrc=)/i);
  execFileSync(process.execPath,['--check',fileURLToPath(new URL('../education/lifelong-home.js',import.meta.url))],{stdio:'pipe'});
});


test('Photo-led lifelong homepage stays accessible, factual and local-search only',async()=>{
  const [home,css,search]=await Promise.all([
    read('education/index.html'),
    read('education/lifelong-visual.css'),
    read('education/lifelong-home.js')
  ]);
  assert.match(home,/class="visual-layout"/);
  assert.match(home,/class="visual-sidebar"/);
  assert.match(home,/lifelong-visual\.css\?v=/);
  assert.match(home,/id="educationCourses"/);
  assert.match(home,/id="learningSearch"/);
  assert.match(home,/id="learningResults"/);
  assert.match(home,/id="audienceTitle"/);
  assert.match(home,/id="aiGuideTitle"/);
  assert.match(home,/id="identityName"/);
  assert.equal((home.match(/class="audience-card"/g)||[]).length,6);
  assert.equal((home.match(/class="interest-card"/g)||[]).length,6);
  assert.equal((home.match(/class="path-card"/g)||[]).length,12);
  for(const link of ['/edu/admission/','/edu/study/','/edu/study/academy/','/edu/study/ai-bootcamp/','https://ekodi.kr/learn/','https://ekodi.kr/my/journey/']){
    assert.ok(home.includes('href="'+link+'"'), 'existing education route: '+link);
  }
  assert.match(home,/실시간 모집 검색은 아닙니다/);
  assert.match(home,/AI와의 실시간 상담은 제공하지 않습니다/);
  assert.match(home,/실제 개설·모집·가격은/);
  // The mockup contains illustrative notices/prices; production must not assert them as live facts.
  assert.doesNotMatch(home,/50,000원|2026년 평생교육이용권 신청 안내|정원 마감 임박/);
  assert.match(css,/background-color|background:#|background:linear-gradient/);

  assert.match(home,/민감한 여권·성적표·재정증빙 파일을 저장하지 않습니다/);
  assert.doesNotMatch(home,/<script(?![^>]*src=)|\sonclick=/i);
  assert.match(css,/body\[data-area="home"\]/);
  assert.match(css,/@media\(max-width:940px\)/);
  assert.match(css,/@media\(max-width:660px\)/);
  assert.match(css,/focus-visible/);
  assert.match(css,/images\.pexels\.com/);
  assert.match(search,/data-quick-search/);
  assert.match(search,/data-audience/);
  assert.doesNotMatch(search,/\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|innerHTML/);
  execFileSync(process.execPath,['--check',fileURLToPath(new URL('../education/lifelong-home.js',import.meta.url))],{stdio:'pipe'});
});

test('Cold-stress safety training is registered as one owner-private 24-slide Education item',async()=>{
  const [catalogText,home,study,classroom,style,worker]=await Promise.all([
    read('education/courses/catalog.json'),
    read('education/index.html'),
    read('education/study/index.html'),
    read('education/study/cold-safety-2026/index.html'),
    read('education/study/cold-safety-2026/style.css'),
    read('education-worker.js')
  ]);
  const catalog=JSON.parse(catalogText);
  const course=catalog.courses.find(row=>row.id==='foreign-worker-cold-safety-2026');
  assert.ok(course);
  assert.equal(course.slides,24);
  assert.equal(course.publisher,'산업안전상생재단');
  assert.equal(course.publishedToPublic,false);
  assert.ok(course.sourceUrl.startsWith('https://drive.google.com/'));
  assert.ok(course.editUrl.startsWith('https://docs.google.com/presentation/d/'));
  assert.equal(course.reviewFlags.length,4);
  assert.match(home,/href="\/edu\/study\/cold-safety-2026\/"/);
  assert.match(study,/href="\/edu\/study\/cold-safety-2026\/"/);
  assert.match(classroom,/온라인 교안 편집/);
  assert.match(classroom,/원본 PPTX/);
  assert.match(classroom,/24장/);
  assert.match(classroom,/name="robots" content="noindex,follow"/);
  assert.doesNotMatch(classroom,/docs\.google\.com\/presentation\/d\/18sPXSmL/);
  assert.doesNotMatch(classroom,/drive\.google\.com\/(?:file|drive)/);
  assert.match(classroom,/href="\/edu\/teach\/foreign-worker-cold-safety-2026\/"/);
  assert.match(classroom,/href="\/edu\/learn\/foreign-worker-cold-safety-2026\/"/);
  assert.doesNotMatch(classroom,/<iframe/);
  assert.doesNotMatch(classroom,/<script(?![^>]*src=)[^>]*>|\sonclick=|<style[\s>]/);
  assert.match(style,/@media\(max-width:480px\)/);
  assert.match(worker,/frame-src https:\/\/docs\.google\.com/);
});
