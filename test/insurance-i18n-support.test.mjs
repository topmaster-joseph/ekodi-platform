import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { insuranceAssetPath, routeInsurancePublic } from '../insurance-public-route.js';
import { publishedLocalesForService } from '../config/language-registry.js';

const dir = new URL('../sites/ekodi-insurance/public/', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, dir), 'utf8');
const KO = /[가-힣]/;

function loadWindow(...files) {
  const ctx = { window: {} };
  for (const file of files) vm.runInNewContext(read(file), ctx);
  return ctx.window;
}

function translator() {
  const cat = loadWindow('i18n-catalog.js').EKODI_INSURANCE_I18N.catalogs.en;
  const patterns = cat.patterns.map(([source, replacement]) => [new RegExp(`^${source}$`), replacement]);
  const tr = (value) => {
    const key = value.replace(/\s+/g, ' ').trim();
    if (!KO.test(key)) return key;
    if (key in cat.text) return cat.text[key];
    for (const [regex, replacement] of patterns) if (regex.test(key)) {
      const out = key.replace(regex, (...groups) => replacement.replace(/\$(\d)/g, (_, i) => tr(groups[Number(i)]) ?? groups[Number(i)]));
      return KO.test(out.replace(/\$\d/g, '')) ? null : out;
    }
    return null;
  };
  const patternText = cat.patterns.map(([source]) => source.replace(/\\(.)/g, '$1'));
  return { cat, tr, patternText };
}

function sourceSegments() {
  const segments = new Set();
  for (const file of ['index.html', 'advisor.html', 'app.js', 'advisor.js', 'server-bridge.js']) {
    let source = read(file);
    if (file.endsWith('.html')) source = source.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    const chunks = file.endsWith('.js') ? [...source.matchAll(/`([\s\S]*?)`|'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"/g)].map((m) => m[1] ?? m[2] ?? m[3]) : [source];
    for (const chunk of chunks) {
      if (!chunk || !KO.test(chunk)) continue;
      const flat = chunk.replace(/\$\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '\u0000');
      for (const piece of flat.split(/<[^>]*>|\u0000/)) {
        const text = piece.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
        if (KO.test(text) && !/[{}=;]/.test(text)) segments.add(text);
      }
      for (const m of chunk.matchAll(/(?:placeholder|title|aria-label|alt|content)="([^"]+)"/g)) if (KO.test(m[1])) segments.add(m[1].trim());
    }
  }
  return [...segments];
}

test('English catalog covers every Korean UI string on both insurance sites (100%)', () => {
  const { tr, patternText } = translator();
  const segments = sourceSegments();
  const missing = segments.filter((s) => tr(s) == null && !patternText.some((src) => src.includes(s.replace(/^[·\s]+|[·\s]+$/g, ''))));
  assert.ok(segments.length > 350, `expected full-page extraction, got ${segments.length}`);
  assert.deepEqual(missing, [], `untranslated strings: ${missing.slice(0, 10).join(' | ')}`);
});

test('dynamic sentences translate through patterns without leaking Korean', () => {
  const { tr } = translator();
  assert.equal(tr('3건'), '3 item(s)');
  assert.equal(tr('점검 우선도 · 우선 점검'), 'Check priority · Check first');
  assert.match(tr('현재 등록 보험은 2건입니다. 아직 AI 보험점검 결과는 없습니다. 새 상품을 찾기 전에 각 계약의 주요 보장, 갱신조건, 월 보험료, 가족상황과 맞지 않는 부분부터 하나씩 확인해 보세요. 원하시면 어떤 항목부터 볼지 질문을 이어가겠습니다.'), /^You have 2 registered policies/);
});

test('LOTTE notice is published verbatim in Korean and English', () => {
  const data = loadWindow('support-tasks.js').EKODI_INSURANCE_SUPPORT;
  assert.match(data.NOTICE.ko.join(' '), /계약자 본인의 인증, 동의 또는 전자서명이 필요한 보험 업무는 고객을 대신하여 처리할 수 없습니다/);
  assert.match(data.NOTICE.ko.join(' '), /본사 협의가 계약 변경 승인이나 대리처리를 보장하는 것은 아닙니다/);
  assert.ok(data.NOTICE.en.includes('Consultation with headquarters does not guarantee approval or authorize me to act in your place.'));
  assert.equal(data.NOTICE.titleEn, 'Important Notice for LOTTE Insurance Customers');
});

test('support registry has all 17 services with every guide field in both languages', () => {
  const data = loadWindow('support-tasks.js').EKODI_INSURANCE_SUPPORT;
  const expected = ['add-driver', 'temporary-driver', 'driver-age', 'change-vehicle', 'policy-changes', 'premium-payment', 'payment-info', 'contact-info', 'submit-claim', 'track-claim', 'policy-documents', 'insurance-certificate', 'view-policies', 'cancellation-refund', 'policy-loan', 'car-accident', 'roadside-assistance'];
  assert.deepEqual([...data.TASKS.map((t) => t.id)], expected);
  const titles = { 'add-driver': 'Add or Change a Driver', 'temporary-driver': 'Temporary Additional Driver Coverage', 'track-claim': 'Track an Insurance Claim', 'roadside-assistance': 'Roadside Assistance' };
  for (const task of data.TASKS) {
    if (titles[task.id]) assert.equal(task.title.en, titles[task.id]);
    for (const field of ['title', 'summary', 'who', 'cautions']) { assert.ok(KO.test(task[field].ko), `${task.id}.${field}.ko`); assert.ok(task[field].en && !KO.test(task[field].en), `${task.id}.${field}.en`); }
    assert.ok(data.AUTH[task.auth] && data.AGENT[task.agent], `${task.id} auth/agent scope`);
    assert.ok(task.steps.length >= 2 && task.documents.length >= 1, `${task.id} steps/documents`);
    for (const item of [...task.steps, ...task.documents]) assert.ok(item.ko && item.en && !KO.test(item.en));
    assert.ok(data.CATEGORIES.some((c) => c.id === task.category));
  }
});

test('support pages only link to official LOTTE roots and never collect credentials', () => {
  const data = loadWindow('support-tasks.js').EKODI_INSURANCE_SUPPORT;
  assert.equal(new URL(data.OFFICIAL.web).hostname, 'www.lotteins.co.kr');
  assert.equal(new URL(data.OFFICIAL.mobile).hostname, 'm.lotteins.co.kr');
  assert.equal(data.OFFICIAL.callCenterTel, 'tel:15883344');
  const sources = read('support-tasks.js') + read('support.js') + read('support.html');
  for (const m of sources.matchAll(/https:\/\/[a-z0-9.-]+/gi)) assert.ok(['https://www.lotteins.co.kr', 'https://m.lotteins.co.kr', 'https://ekodi.kr'].includes(m[0]), m[0]);
  assert.doesNotMatch(sources, /16003434|1600-3434/);
  assert.doesNotMatch(read('support.html') + read('support.js'), /<form|type="password"|name="(?:rrn|password|card)/i);
  assert.match(read('support.js'), /event\.detail\?\.publishable && PHONE_RE\.test\(phone\)/, 'agent phone shown only from a verified published profile');
  assert.match(read('support.html'), /src="\/advisor\.js"/);
});

test('i18n engine follows the shared platform language preference', () => {
  const engine = read('i18n.js');
  assert.match(engine, /'\.advisor-topbar', '\.topbar'/, 'toggle installs into the page header first');
  assert.match(engine, /data-ekodi-ready-locales/, 'toggle re-syncs on shell readiness');
  assert.match(engine, /ensureNativeReady/, 'native locales survive a readiness API outage');
  assert.match(engine, /'unsupported-locale-fallback'/, 'fallbacks never overwrite the visitor preference');
  for (const marker of ["'ekodi_user_locale'", "'ekodi_locale'", 'EKODIUserLanguage', 'ekodi:locale-change', '한국어', 'English', 'data-ekodi-auto-i18n-ignore']) assert.ok(engine.includes(marker), marker);
  assert.deepEqual([...publishedLocalesForService('insurance')], ['ko-KR', 'en']);
  const reg = loadWindow('i18n-catalog.js').EKODI_INSURANCE_I18N;
  assert.deepEqual([...reg.nativeLocales], ['ko-KR', 'en']);
  for (const locale of ['vi', 'zh-CN', 'ne', 'id', 'th']) assert.ok(reg.plannedLocales.includes(locale));
  for (const page of ['index.html', 'advisor.html', 'support.html']) assert.match(read(page), /src="\/i18n\.js"/, page);
});

test('support center is organised as menu tabs → category tabs → service tabs', () => {
  const js = read('support.js');
  for (const marker of ["'support', 'self-service', 'emergency', 'agent-support', 'faq'", 'category-tabs', 'task-tabs', 'role: \'tab\'', "matchMedia('(max-width: 720px)')", 'popstate']) assert.ok(js.includes(marker), marker);
  const html = read('support.html');
  assert.match(html, /data-ekodi-header-actions/);
  assert.equal((html.match(/data-tab-link=/g) || []).length, 5);
  for (const page of ['index.html', 'advisor.html']) assert.match(read(page), /class="ins-header-actions" data-ekodi-header-actions/, page);
  assert.match(read('support.css'), /\.ins-header-actions \.ekodi-user-language\[data-ekodi-language-control\]\{display:none!important\}/);
});

test('production route serves the support center and new assets under /insurance', async () => {
  assert.equal(insuranceAssetPath('/insurance/support'), '/insurance/support');
  assert.equal(insuranceAssetPath('/insurance/support/'), '/insurance/support');
  for (const asset of ['i18n.js', 'i18n-catalog.js', 'support.js', 'support.css', 'support-tasks.js']) assert.equal(insuranceAssetPath(`/insurance/${asset}`), `/insurance/${asset}`);
  const seen = [];
  const css = await routeInsurancePublic(new Request('https://ekodi.kr/insurance/support.css'), { ASSETS: { fetch: async (request) => { seen.push(new URL(request.url).pathname); return new Response('.x{}', { headers: { 'content-type': 'text/css' } }); } } });
  assert.equal(css.status, 200);
  assert.deepEqual(seen, ['/insurance/support.css']);
  const route = fs.readFileSync(new URL('../insurance-public-route.js', import.meta.url), 'utf8');
  for (const marker of ['="/insurance/support.js"', '="/insurance/i18n.js"', '="/insurance/i18n-catalog.js"', '="/insurance/support.css"', '="/insurance/support-tasks.js"', 'href="/insurance/support']) assert.ok(route.includes(marker), marker);
  const stagingWorker = fs.readFileSync(new URL('../sites/ekodi-insurance/worker.js', import.meta.url), 'utf8');
  assert.match(stagingWorker, /fetchAsset\(request,env,'\/support'\)/);
  // Cloudflare assets redirect /x.html to /x (auto-trailing-slash): asking for the
  // .html path returns an empty 307 and loops in browsers (Green UI, 2026-12-09).
  assert.doesNotMatch(stagingWorker, /fetchAsset\(request,env,'\/[a-z-]+\.html'\)/);
});
