// INS-GAP-001: gaps found after comparing the live implementation with the
// owner's instruction — QR sharing (§7), AI routing to official task guides and
// bilingual hand-off summary (§8), support admin view (§9), weekly watch (§10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const loadSupport = () => { const window = {}; vm.runInNewContext(read('sites/ekodi-insurance/public/support-tasks.js'), { window }); return window.EKODI_INSURANCE_SUPPORT; };

test('QR codes are drawn locally for every share bar and the agent message tool', () => {
  const support = read('sites/ekodi-insurance/public/support.js');
  const html = read('sites/ekodi-insurance/public/support.html');
  assert.ok(existsSync(new URL('../sites/ekodi-insurance/public/qrcode.js', import.meta.url)));
  assert.match(read('sites/ekodi-insurance/public/qrcode.js'), /Licensed under the MIT license/);
  assert.ok(html.indexOf('/qrcode.js') > -1 && html.indexOf('/qrcode.js') < html.indexOf('/support.js'), 'QR library loads before support.js');
  assert.match(support, /createDataURL/);
  assert.match(support, /qrToggle\(\(\) => shareUrl\(task\?\.id\), qrHolder\)/);
  assert.match(support, /composerQr/);
  assert.doesNotMatch(support, /api\.qrserver|chart\.googleapis|quickchart/i, 'no third-party QR service');
  const route = read('insurance-public-route.js');
  assert.match(route, /'qrcode\.js'/);
  assert.match(route, /="\/qrcode\.js"','="\/insurance\/qrcode\.js"/);
});

test('AI routes questions to the matching official task guide in Korean and English', () => {
  const app = read('sites/ekodi-insurance/public/app.js');
  const block = app.match(/const TASK_INTENTS=\[[\s\S]*?\n\];/)[0];
  const identity = app.match(/const IDENTITY_RE=(\/.*\/i);/)[1];
  const ctx = {};
  vm.runInNewContext(`${block}; IDENTITY=${identity}; result=TASK_INTENTS;`, ctx);
  const route = (q) => ctx.result.find(([, re]) => re.test(q))?.[0] || null;
  const support = loadSupport();
  const ids = new Set(support.TASKS.map((t) => t.id));
  for (const [id] of ctx.result) assert.ok(ids.has(id), `intent ${id} exists in support-tasks.js`);
  assert.equal(ids.size, ctx.result.length, 'every support task is reachable from the AI');
  const cases = {
    'How do I add a driver to my car insurance?': 'add-driver', '운전자 추가하려면 어떻게 해요?': 'add-driver',
    'I need roadside assistance, flat tire': 'roadside-assistance', '긴급출동 불러야 해요': 'roadside-assistance',
    'I had a car accident': 'car-accident', '교통사고 났어요': 'car-accident',
    'temporary driver for one day': 'temporary-driver', 'I bought a new car': 'change-vehicle',
    'how do I get an insurance certificate': 'insurance-certificate', '보험금 청구 방법 알려줘': 'submit-claim',
    'claim status please': 'track-claim', '해지하면 환급금은?': 'cancellation-refund'
  };
  for (const [q, id] of Object.entries(cases)) assert.equal(route(q), id, q);
  assert.ok(ctx.IDENTITY.test('My identity verification fails with my alien registration card'));
  assert.ok(ctx.IDENTITY.test('외국인등록번호로 본인인증이 안돼요'));
  const ai = support.AI;
  assert.match(ai.task.en, /I can’t change your policy or confirm approval, coverage or payment/);
  assert.match(ai.task.ko, /AI는 계약을 대신 변경하거나 승인·보장·지급을 확정하지 않습니다/);
  assert.match(ai.identity.en, /Never send verification codes, passwords or your registration number/);
  assert.match(ai.identity.ko, /인증번호·비밀번호·외국인등록번호는 에코디나 설계사에게 보내지 마세요/);
  assert.equal(ai.summaryEnglish, '[상담언어: 영어 / English]');
  assert.match(ai.summaryService, /\{list\}/);
  assert.match(app, /function chatText\(m\)/, 'bilingual replies follow the UI language');
  const index = read('sites/ekodi-insurance/public/index.html');
  assert.ok(index.indexOf('/support-tasks.js') > -1 && index.indexOf('/support-tasks.js') < index.indexOf('/app.js'));
});

test('support admin view is read-only and wired into the insurance admin', () => {
  const admin = read('insurance-support-admin.js');
  for (const label of ['업무별 공식 링크', '안내문 공유', '다국어 현황', '지원센터 점검']) assert.ok(admin.includes(label), label);
  for (const src of ['/insurance/support-tasks.js', '/insurance/i18n-catalog.js', '/insurance/qrcode.js']) assert.ok(admin.includes(src), src);
  assert.doesNotMatch(admin, /innerHTML|method: '(POST|DELETE)'/, 'no innerHTML; writes only via PUT through the central admin proxy');
  assert.match(admin, /\/api\/insurance\/admin\/support\/content/);
  assert.match(read('insurance-admin.js'), /import\('\.\/insurance-support-admin\.js'\)/);
  assert.match(read('scripts/build.mjs'), /'insurance-support-admin\.js','insurance-support-admin\.css'/);
  assert.match(read('.github/workflows/deploy-site-core.yml'), /- 'insurance-support-admin\.js'/);
});

test('weekly insurance support watch is registered with the central schedule registry', () => {
  const wf = read('.github/workflows/insurance-support-watch.yml');
  assert.match(wf, /cron: '41 1 \* \* 1'/);
  assert.match(wf, /issues: write/);
  assert.match(wf, /node scripts\/insurance-support-watch\.mjs/);
  assert.match(wf, /node --test test\/insurance-i18n-support\.test\.mjs/);
  assert.doesNotMatch(wf, /secrets\./, 'watch needs no secrets');
  const registry = JSON.parse(read('config/scheduled-jobs-registry.json'));
  const job = registry.jobs.find((j) => j.source === '.github/workflows/insurance-support-watch.yml');
  assert.ok(job && job.purpose && job.reason && job.decided);
  const script = read('scripts/insurance-support-watch.mjs');
  assert.doesNotMatch(script, /method:\s*'(POST|PUT|PATCH|DELETE)'/);
  assert.match(script, /OFFICIAL_HOSTS/);
});

test('bilingual dated notices are shown on the support center and listed for admins (INS-NOTICE-001)', () => {
  const support = loadSupport();
  assert.ok(support.NOTICES.length >= 1);
  const ids = new Set();
  for (const n of support.NOTICES) {
    assert.match(n.date, /^\d{4}-\d{2}-\d{2}$/);
    for (const k of ['title', 'body']) { assert.ok(n[k].ko && n[k].en, `${n.id}.${k}`); }
    assert.match(n.id, /^[a-z0-9-]+$/); assert.ok(!ids.has(n.id)); ids.add(n.id);
    assert.doesNotMatch(n.body.en + n.body.ko, /보장됩니다|지급됩니다|guaranteed/i);
  }
  const dates = [...support.NOTICES].map((n) => String(n.date));
  assert.deepEqual(dates, [...dates].sort().reverse(), 'newest first');
  const js = read('sites/ekodi-insurance/public/support.js');
  assert.match(js, /function noticeList\(limit\)/);
  assert.match(js, /notice-\$\{item\.id\}/);
  assert.match(js, /id\.startsWith\('notice-'\)/);
  assert.match(read('insurance-support-admin.js'), /\['notices', '공지사항'\]/);
});
