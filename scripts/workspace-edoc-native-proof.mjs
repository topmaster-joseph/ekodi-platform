// 사이트 공통 전자문서 실증(에코디교회, EKODI native browser proof).
// Real Chromium loads https://ekodi.kr/ekodichurch/admin/edocs and /edocs/sign/#token; every answer comes from
// the production modules (cgma-edoc-api.js, cgma-edoc-sign-route.js, prototypes/cgma-edoc-sign.*, cgma-edoc-admin.*)
// over SQLite built from the production migrations. Substituted: administrator sign-in (proof token mapped to
// ekodi-church authority only) and object storage (in-memory R2). Nothing is written to production.
// Usage: node scripts/workspace-edoc-native-proof.mjs <document.pdf> [outDir]
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
const REPO = new URL('../', import.meta.url).pathname;
const { handleWorkspaceEdocs } = await import(REPO + 'cgma-edoc-api.js');
const { routeCgmaEdocSign } = await import(REPO + 'cgma-edoc-sign-route.js');
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
const [pdfPath, outDir = 'artifacts/workspace-edoc-native-proof'] = process.argv.slice(2);
if (!pdfPath) { console.error('usage: node scripts/workspace-edoc-native-proof.mjs <document.pdf> [outDir]'); process.exit(2); }
await fs.mkdir(outDir, { recursive: true });
const read = rel => fs.readFile(REPO + rel);
const sqlite = new DatabaseSync(':memory:');
for (const m of ['202610250500_cgma_edocs.sql','202610280400_cgma_edocs_archive.sql','202610280600_cgma_edocs_source_url.sql','202701011700_cgma_edoc_shelf.sql']) sqlite.exec(await fs.readFile(REPO + 'migrations/' + m, 'utf8'));
const stmt = (sql, params = []) => ({ bind: (...v) => stmt(sql, v), first: async () => sqlite.prepare(sql).get(...params) || null,
  all: async () => ({ results: sqlite.prepare(sql).all(...params) }), run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...params).changes) } }) });
let chain = Promise.resolve();
const DB = { prepare: sql => stmt(sql), batch(list) { const run = chain.then(async () => { sqlite.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } }); chain = run.catch(() => {}); return run; } };
const objects = new Map();
const R2 = { async put(k, b, o) { objects.set(k, { bytes: new Uint8Array(b) }); }, async get(k) { const v = objects.get(k); return v ? { body: v.bytes } : null; }, async delete(k) { objects.delete(k); } };
// /edocs/sign/ assets exactly as scripts/build.mjs produces them.
const html = (await fs.readFile(REPO + 'prototypes/cgma-edoc-sign.html', 'utf8')).replaceAll('청계면상인회 · 전자문서','에코디 · 전자문서').replace('<title>청계면상인회 전자서명</title>','<title>에코디 전자서명</title>');
const env = { DB, CGMA_EDOC_FILES: R2, ASSETS: { async fetch(request) { const p = new URL(request.url).pathname;
  if (p === '/edocs/sign/') return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  if (p === '/edocs/sign/app.js') return new Response(await read('prototypes/cgma-edoc-sign.js'), { headers: { 'content-type': 'text/javascript' } });
  return new Response('nf', { status: 404 }); } } };
const resolveAuthority = async (request, _e, { tenantSlug }) => request.headers.get('authorization') === 'Bearer proof-admin' && tenantSlug === 'ekodi-church'
  ? { ok: true, scope: 'tenant', email: 'clerk@ekodi.kr', role: 'senior_pastor' } : { ok: false, status: 403 };
const ADMIN_CSP = "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
const ADMIN_HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>에코디교회 관리자 · 전자문서 (실증)</title><link rel="stylesheet" href="/proof-admin.css"></head><body><header class="proof-head">에코디교회 관리자 · 전자문서 · 서명</header><section id="summaryCards" class="cards"></section><main id="mainPanel"></main><p id="shellState" class="proof-state"></p><script type="module" src="/proof-admin.js"></script></body></html>`;
const ADMIN_JS = `import {mountCgmaEdocAdmin} from '/cgma/admin/assets/cgma-edoc-admin.js?v=proof';mountCgmaEdocAdmin({root:document.getElementById('mainPanel'),summaryRoot:document.getElementById('summaryCards'),getToken:async()=>'proof-admin',state:t=>{document.getElementById('shellState').textContent=t},workspace:'ekodichurch',orgLabel:'에코디교회'});`;
const ADMIN_CSS = 'body{margin:0;font:15px/1.6 system-ui,"Noto Sans KR",sans-serif;background:#f6f8f7;color:#14302f}.proof-head{background:#0f5f5c;color:#fff;padding:14px 20px;font-weight:700}main{background:#fff;margin:0 20px 20px;padding:18px;border:1px solid #d6e0de;border-radius:12px}.proof-state{padding:0 20px;color:#5b6b69}';
async function answer(route) {
  const req = route.request(); const url = new URL(req.url());
  const request = new Request(url.toString(), { method: req.method(), headers: new Headers(await req.allHeaders()), body: ['GET','HEAD'].includes(req.method()) ? undefined : req.postDataBuffer() });
  let r = null;
  if (url.pathname.startsWith('/api/workspace-edocs') || url.pathname.startsWith('/api/cgma/edocs')) r = await handleWorkspaceEdocs(request, env, { resolveAuthority });
  else if (url.pathname.startsWith('/edocs/sign')) r = await routeCgmaEdocSign(request, env);
  else if (url.pathname === '/cgma/admin/assets/cgma-edoc-admin.js') r = new Response(await read('cgma-edoc-admin.js'), { headers: { 'content-type': 'text/javascript' } });
  else if (url.pathname === '/cgma/admin/assets/cgma-edoc-admin.css') r = new Response(await read('cgma-edoc-admin.css'), { headers: { 'content-type': 'text/css' } });
  else if (url.pathname === '/ekodichurch/admin/edocs') r = new Response(ADMIN_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': ADMIN_CSP } });
  else if (url.pathname === '/proof-admin.js') r = new Response(ADMIN_JS, { headers: { 'content-type': 'text/javascript' } });
  else if (url.pathname === '/proof-admin.css') r = new Response(ADMIN_CSS, { headers: { 'content-type': 'text/css' } });
  if (!r) return route.fulfill({ status: 404, body: 'nf' });
  return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: Buffer.from(await r.arrayBuffer()) });
}
const results = []; const problems = [];
const check = (n, ok, d = {}) => { results.push({ n, ok: !!ok, ...d }); console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + JSON.stringify(d)); };
const browser = await chromium.launch({ headless: true });
const ctxOf = async mobile => { const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await c.route('https://ekodi.kr/**', answer); return c; };
const watch = (p, l) => { p.on('console', m => { if (/status of 403/.test(m.text()) && l === 'admin') return; if (m.type() === 'error' || /Refused|Content Security/i.test(m.text())) problems.push(l + ': ' + m.text()); }); p.on('pageerror', e => problems.push(l + ' pageerror: ' + e.message)); };
try {
  const admin = await (await ctxOf(false)).newPage(); watch(admin, 'admin');
  await admin.goto('https://ekodi.kr/ekodichurch/admin/edocs');
  await admin.locator('.cgma-edoc-required').waitFor();
  const req = await admin.locator('.cgma-edoc-required').innerText();
  check('꼭 필요한 문서 표시(교회)', /당회·제직회 회의록/.test(req) && /필요/.test(req), { req: req.replace(/\n/g, ' ') });
  await admin.screenshot({ path: path.join(outDir, '01-church-edocs-list.png'), fullPage: true });
  await admin.locator('.cgma-edoc-required .cgma-edoc-chip').first().click();
  const roles = await admin.locator('.cgma-edoc-signers-edit li input:first-child').evaluateAll(els => els.map(e => e.value));
  check('교회 기본 서명 순서 서기 → 재정부장 → 담임목사', JSON.stringify(roles) === JSON.stringify(['서기','재정부장','담임목사']), { roles });
  const cat = await admin.locator('select').first().inputValue();
  check('필수 문서 칩 → 분류 자동 선택', cat === '당회·제직회 회의록', { cat });
  await admin.locator('.cgma-edoc-form input[type="text"]').first().fill('2026년 12월 제직회 회의록 (실증)');
  await admin.locator('input[type="file"]').setInputFiles(pdfPath);
  const names = ['실증서기', '실증재정', '정찬균'];
  const ni = admin.locator('.cgma-edoc-signers-edit li input:nth-child(2)');
  for (let i = 0; i < 3; i++) await ni.nth(i).fill(names[i]);
  await admin.screenshot({ path: path.join(outDir, '02-church-new-document.png'), fullPage: true });
  await admin.getByRole('button', { name: '서명 요청 시작' }).click();
  await admin.locator('.cgma-edoc-chain').waitFor();
  const docNo = await admin.locator('.cgma-edoc-meta dd').first().textContent();
  check('문서번호 EKODICHURCH-2026-0001', /^EKODICHURCH-\d{4}-0001$/.test(docNo), { docNo });
  const detail = await admin.evaluate(async () => { const h = { authorization: 'Bearer proof-admin' }; const l = await (await fetch('/api/workspace-edocs/ekodichurch', { headers: h })).json(); return (await fetch('/api/workspace-edocs/ekodichurch/' + l.documents[0].id, { headers: h })).json(); });
  const links = detail.signers.map(s => s.link);
  check('서명 링크 = ekodi.kr/edocs/sign/#…', links.every(l => /^https:\/\/ekodi\.kr\/edocs\/sign\/#[A-Za-z0-9_-]{43}$/.test(l)));
  check('원본 R2 키가 교회 전용 경로', [...objects.keys()].every(k => k.startsWith('workspace/ekodi-church/edocs/')), { keys: [...objects.keys()] });
  const mobile = await ctxOf(true);
  for (let i = 0; i < 3; i++) {
    const p = await mobile.newPage(); watch(p, 'signer' + (i + 1));
    await p.goto(links[i]); await p.locator('canvas').waitFor();
    if (i === 0) { const org = await p.locator('#org').textContent(); check('서명 화면 머리글이 에코디교회', org === '에코디교회 · 전자문서', { org, title: await p.title() }); await p.screenshot({ path: path.join(outDir, '03-mobile-sign-church.png'), fullPage: true }); }
    await p.locator('#agree').check(); await p.locator('#signedName').fill(names[i]);
    await p.locator('canvas').scrollIntoViewIfNeeded(); const b = await p.locator('canvas').boundingBox();
    await p.mouse.move(b.x + 30, b.y + 60); await p.mouse.down(); for (let k = 0; k < 25; k++) await p.mouse.move(b.x + 30 + k * 10, b.y + 60 + 30 * Math.sin(k / 2 + i), { steps: 2 }); await p.mouse.up();
    await p.getByRole('button', { name: '서명하기', exact: true }).click();
    await p.locator('.notice[data-kind="ok"]').first().waitFor({ timeout: 15000 });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${i + 1}번째 서명 완료 · 가로넘침 없음`, ov <= 1, { overflow: ov });
    if (i === 2) await p.screenshot({ path: path.join(outDir, '04-mobile-sign-complete.png'), fullPage: true });
    await p.close();
  }
  await admin.reload(); await admin.locator('.cgma-edoc-required').waitFor();
  const req2 = await admin.locator('.cgma-edoc-required').innerText();
  check('완료 후 필수 문서 칩 = 완료 1건', /완료 1건/.test(req2), { req: req2.replace(/\n/g, ' ') });
  await admin.locator('.cgma-edoc-row').first().click(); await admin.locator('.cgma-edoc-cert').waitFor();
  const cert = await admin.locator('.cgma-edoc-cert').innerText();
  check('서명 확인서에 에코디교회 · 서명 3개', /에코디교회 EKODICHURCH-2026-0001/.test(cert) && await admin.locator('.cgma-edoc-cert svg.cgma-edoc-sig').count() === 3);
  const hist = await admin.locator('.cgma-edoc-history summary').textContent();
  check('이력 무결성 정상', /무결성 정상/.test(hist), { hist });
  await admin.screenshot({ path: path.join(outDir, '05-church-completed.png'), fullPage: true });
  // Cross-site: church token cannot read the mission register.
  const cross = await admin.evaluate(async () => (await fetch('/api/workspace-edocs/ekodimission', { headers: { authorization: 'Bearer proof-admin' } })).status);
  check('다른 사이트(선교회) 전자문서 접근 차단', cross === 403, { status: cross });
} catch (e) { check('proof run', false, { error: e.message }); }
finally { await browser.close(); }
check('콘솔·CSP 오류 없음', problems.length === 0, { problems });
await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify({ results, problems }, null, 2));
process.exit(results.every(r => r.ok) ? 0 : 1);
