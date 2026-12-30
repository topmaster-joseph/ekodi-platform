import { createHash } from 'node:crypto';
import { brotliCompressSync, constants as zlibConstants } from 'node:zlib';
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// EKODI-ADMIN-FIRST-PATH-HEADROOM-001: 예산의 단일 출처. 배포 레인도 같은 파일을 읽는다.
const adminBudgetPolicy = JSON.parse(await readFile(new URL('../config/admin-first-path-budget.json', import.meta.url), 'utf8'));
const adminBudgets = adminBudgetPolicy.budgets;

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const path = `${dist}admin-shell.html`;
let html = await readFile(path, 'utf8');

// Diagnostics never belong to the normal startup graph. They are published as a standalone
// asset and fetched only when an administrator explicitly adds ?perf=1.
await copyFile(`${root}admin-perf-diagnostics.js`, `${dist}admin-perf-diagnostics.js`);

// The left navigation is a shared ES-module surface. Publish its registry, renderer and
// locale/access runtime together so every admin page can import the same menu contract.
const sharedAdminMenuModules = ['admin-menu-registry.js', 'admin-service-handoffs.js', 'admin-service-catalog.js', 'admin-sidebar.js', 'admin-menu-runtime.js', 'ekodibiz-admin-registry.js', 'platform-maturity-admin.js', 'admin-menu-templates.js', 'admin-governance-policy.js'];
await Promise.all(sharedAdminMenuModules.map(asset => copyFile(`${root}${asset}`, `${dist}${asset}`)));

// Keep the first-path demand router below its hard byte budget. Source remains readable;
// only the generated runtime receives safe internal identifier compaction.
const demandLoaderPath = `${dist}admin-demand-loader.js`;
let demandLoaderSource = await readFile(demandLoaderPath, 'utf8');
for (const [from,to] of [
  ['secondaryScheduled','sec'],
  ['insertPlaceholder','insert'],
  ['activateFeature','activate'],
  ['bindBaseEnhancements','bindBase'],
  ['requestedFeature','reqFeature'],
  ['demandGenerated','dg'],
  ['__ekodiDemandHandler','_dh'],
  ['scheduleSecondary','schedule'],
  ['authenticated','authed'],
  ['assetUrl','urlFor'],
  ['loadScript','loadJs'],
  ['loadStyle','loadCss'],
  ['inputPending','inputBusy'],
  ['onBackground','background'],
  ['FEATURES','F'],
  ['loadedScripts','jsCache'],
  ['loadedStyles','cssCache'],
  ['stylesLoaded','cssReady'],
  ['TOKEN_KEY','TK'],
  ['secondaryStyles','ss'],
  ['waitFor','wait'],
  ['pending','pnd'],
  ['hashes','h'],
  ['paths','p'],
]) demandLoaderSource = demandLoaderSource.replaceAll(from, to);
for (const [from,to] of [['ASSET_VERSION','AV'],['separator','sep'],['existing','ex'],['promise','pr'],['finish','fin'],['observer','obs'],['content','ct'],['timer','tm'],['callback','cb'],['handler','hd'],['placeholder','ph'],['requestedKey','rk'],['selector','sl'],['settled','st'],['deadline','dl'],['index','ix'],['changed','ch']]) {
  demandLoaderSource = demandLoaderSource.replace(new RegExp(`\\b${from}\\b`, 'g'), to);
}
const selfInitializingIdentifier = demandLoaderSource.match(/\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*\1\s*\(/);
if (selfInitializingIdentifier) throw new Error(`Demand loader compaction created a TDZ self-call: ${selfInitializingIdentifier[0]}`);
// JS statements already end with semicolons; collapsing only these line breaks
// preserves execution semantics and keeps the first-path payload below the strict cap.
await writeFile(demandLoaderPath, demandLoaderSource.replace(/\r\n/g, '\n').split('\n').map(line => line.trimStart()).filter(Boolean).join('\n').replace(/;\n/g,';') + '\n');

// Login/return parses only the base visual CSS and the small central-auth handoff.
html = html
  .replace(/\s*<link rel="stylesheet" href="control-center-ops\.css">/g, '')
  .replace(/\s*<link rel="stylesheet" href="admin-finance\.css">/g, '')
  .replace(/\s*<script src="control-center\.js"><\/script>/g, '')
  .replace('<script src="admin-central-handoff.js"></script>', '<script src="admin-central-handoff.js" defer></script>');

// The retired overview/services bootstrap DOM no longer exists. Keep surviving workspaces hidden until selected.
for (const section of ['finance', 'communication', 'workspace', 'organization']) {
  html = html.replace(`<section class="section" data-panel="${section}"`, `<section class="section hidden-panel" data-panel="${section}"`);
}

// Finance polling exists only while Finance is visible and the tab is active.
const financePath = `${dist}finance-monitor.js`;
let finance = await readFile(financePath, 'utf8');
const financeTail = /financeRefresh\.addEventListener\('click',[\s\S]*?setInterval\(\(\) => \{[\s\S]*?\}, 120000\);/;
if (financeTail.test(finance)) {
finance = finance.replace(financeTail, `let financeRefreshTimer = 0;
function cancelFinanceRefresh() {
  if (financeRefreshTimer) clearTimeout(financeRefreshTimer);
  financeRefreshTimer = 0;
}
function scheduleFinanceRefresh() {
  cancelFinanceRefresh();
  const visible = financeSectionButton?.classList.contains('active') && document.visibilityState !== 'hidden' && financeToken();
  if (!visible) return;
  financeRefreshTimer = window.setTimeout(async () => {
    await loadFinance(false);
    scheduleFinanceRefresh();
  }, 120000);
}
financeRefresh.addEventListener('click', () => loadFinance(true));
financeSectionButton.addEventListener('click', () => {
  document.querySelector('#pageTitle').textContent = '결제 · 회계';
  loadFinance(false).finally(scheduleFinanceRefresh);
});
document.addEventListener('visibilitychange', scheduleFinanceRefresh);
window.addEventListener('hashchange', scheduleFinanceRefresh);
if ((location.hash === '#finance' || financeSectionButton.classList.contains('active')) && financeToken()) {
  queueMicrotask(() => loadFinance(false).finally(scheduleFinanceRefresh));
}`);
await writeFile(financePath, finance);
}
if (finance.includes('setInterval(')) throw new Error('Finance monitor still contains perpetual polling');

// Mobile browsers pay heavily for backdrop blur and off-screen panel painting.
const cssPath = `${dist}admin-shell.css`;
let css = await readFile(cssPath, 'utf8');
const perfCss = `\n/* admin performance guards */\n.section,.architecture{content-visibility:auto;contain-intrinsic-size:280px}\n@media(max-width:760px){.topbar{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;background:#091321f2}.section,.architecture{contain-intrinsic-size:360px}}\n@media(prefers-reduced-motion:reduce){[data-panel],.sidebar{transition:none!important;scroll-behavior:auto!important}}\n`;
if (!css.includes('content-visibility:auto;contain-intrinsic-size:280px')) css += perfCss;
css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*([{};,])\s*/g, '$1').replace(/;}/g, '}');
await writeFile(cssPath, css);

// Mobile Admin owns its header inside the workspace scroll container. Keep it sticky
// without a viewport spacer so shared user-header logic can never create a blank band.
const compactCssPath = `${dist}admin-compact.css`;
let compactCss = await readFile(compactCssPath, 'utf8');
const mobileCss = `\n/* admin mobile flow */\n@media(max-width:760px){body.admin-compact .app>main{padding-top:0!important}body.admin-compact .topbar{position:sticky!important;top:0!important;left:auto!important;right:auto!important;width:auto!important;height:auto!important;min-height:56px!important;padding:8px 12px!important;box-sizing:border-box!important;z-index:1200!important;background:#fff!important;color:#172033!important;border-bottom:1px solid #d9e3ec!important;box-shadow:none!important}body.admin-compact .topbar .menu{color:#172033!important;background:#fff!important;border:1px solid #d9e3ec!important;border-radius:12px!important;width:42px!important;height:42px!important}body.admin-compact .topbar .kicker{display:none!important}body.admin-compact .topbar h1{display:block!important;color:#172033!important;font-size:16px!important;line-height:1.3!important;margin:0!important}body.admin-compact .content{padding:12px 12px 32px!important}}\n`;
if (!compactCss.includes('body.admin-compact .app>main{padding-top:0!important}')) compactCss += mobileCss;
compactCss = compactCss.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r\n/g, '\n').replace(/}\r?\n[ \t]*/g, '}').replace(/,\r?\n[ \t]*/g, ',');
await writeFile(compactCssPath, compactCss);

// Compact the generated compact runtime without changing JavaScript semantics.
const compactJsPath = `${dist}admin-compact.js`;
const compactJsSource = (await readFile(compactJsPath, 'utf8')).replace(/^[ \t]+/gm, '');
await writeFile(compactJsPath, compactJsSource);

// Keep the readable menu source in Git and ship a deterministic compact derivative.
// The source hash makes stale generated runtime fail closed whenever the readable source changes.
const menuRuntimePath = `${dist}admin-menu-layout.js`;
const menuReadableSource = await readFile(`${root}admin-menu-layout.js`, 'utf8');
const menuReadableHash = createHash('sha256').update(menuReadableSource.replace(/\r\n/g, '\n')).digest('hex');
const menuCompactSource = await readFile(`${root}admin-menu-layout.compact.js`, 'utf8');
const menuCompactHeader = menuCompactSource.match(/^\/\/ source-sha256:([a-f0-9]{64})\r?\n/);
if (!menuCompactHeader || menuCompactHeader[1] !== menuReadableHash) throw new Error('Admin menu compact runtime is stale; regenerate it from admin-menu-layout.js');
const menuRuntimeSource = menuCompactSource.slice(menuCompactHeader[0].length);
const menuSelfInitializingIdentifier = menuRuntimeSource.match(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*\1\b/);
if (menuSelfInitializingIdentifier) throw new Error(`Admin menu compact runtime contains TDZ self-initialization: ${menuSelfInitializingIdentifier[0]}`);
await writeFile(menuRuntimePath, menuRuntimeSource);

// Fingerprint the complete admin runtime. HTML is no-store, while every referenced versioned
// asset can then be cached immutably without ever mixing two releases in one browser session.
// Demand-loaded assets are discovered from the generated loader itself so adding a new
// lazy feature cannot silently reuse an older immutable URL.
const staticVersionInputs = [
  'admin-central-handoff.js','admin-authenticated-shell.js','admin-control-home.js','admin-control-home.css','admin-release-convergence.js','admin-demand-loader.js','admin-menu-layout.js','admin-ai-control-plane.js','common-services-admin.js',
  ...sharedAdminMenuModules,
  'admin-design-engine.js','admin-design-engine.css',
  'admin-compact.js','admin-compact.css','admin-shell.css','finance-monitor.js',
  'campus-actions.js','campus-actions.css','device-control-admin.js','device-control-admin.css','remote-power-admin.js','remote-power-admin.css',
  'ai-ops-admin.js','ai-ops-admin.css','ai-management-admin.js','ai-management-admin.css','ai-module-spec-admin.js','ai-module-spec-admin.css','life-ai-admin.js','life-ai-admin.css','mission-control-admin.js','mission-control-admin.css',
  'release-control-admin.js','release-control-admin.css','admin-lazy-features.js',
  'system-health-admin.js','system-health-admin.css','site-health-admin.js','site-health-admin.css','pos-agent-admin.js','pos-agent-admin.css','api-cost-admin.js','api-cost-admin.css','work-admin.js','work-admin.css','communication-admin.js','communication-admin.css',
  'marketing-ai-admin.js','marketing-ai-admin.css','growth-os-admin.js','growth-os-admin.css','author-billing-admin.js','author-billing-admin.css',
  'admin-perf-diagnostics.js',
  'search-visibility-admin.js',
  'promotion-status-admin.js',
  'site-channel-boards-admin.js',
  'channel-status-board-ui.js',
  'channel-center-tabs-ui.js',
  'channel-expected-accounts.js',
];
function normalizeVersionedAdminAsset(value) {
  const asset = String(value || '').split(/[?#]/)[0].replace(/^\.\//, '').replace(/^\//, '').replace(/^admin\//, '');
  if (!asset || asset.includes('..') || !/^[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:js|css)$/.test(asset)) return '';
  return asset;
}
const demandRuntimeForVersion = await readFile(`${dist}admin-demand-loader.js`, 'utf8');
const demandReferencedAssets = [...new Set(
  [...demandRuntimeForVersion.matchAll(/['"`]([^'"`]+\.(?:js|css)(?:[?#][^'"`]*)?)['"`]/g)]
    .map(match => normalizeVersionedAdminAsset(match[1]))
    .filter(Boolean)
)].sort();
if (!demandReferencedAssets.includes('social-admin.js') || !demandReferencedAssets.includes('social-admin.css')) {
  throw new Error('Admin Social lazy assets are missing from the fingerprint graph');
}
const versionInputs = [...new Set([...staticVersionInputs, ...demandReferencedAssets])].sort();

// Cloudflare's immutable asset path must remain transport-safe for scripts that carry dense
// Korean operational copy. Serialize non-ASCII code units as JavaScript Unicode escapes late
// in the build, after every composition layer and before fingerprinting/mirroring.
const unicodeSafeAdminScripts = ['system-health-admin.js', 'admin-lazy-features.js'];
const escapeNonAsciiForTransport = source => source.replace(/[^\x00-\x7f]/g, char =>
  `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`
);
for (const asset of unicodeSafeAdminScripts) {
  const assetPath = `${dist}${asset}`;
  const source = await readFile(assetPath, 'utf8');
  const escaped = escapeNonAsciiForTransport(source);
  if (/[^\x00-\x7f]/.test(escaped)) throw new Error(`Admin Unicode-safe serialization failed: ${asset}`);
  new Function(escaped);
  await writeFile(assetPath, escaped);
}

const hash = createHash('sha256');
for (const asset of versionInputs) hash.update(await readFile(`${dist}${asset}`));
const assetVersion = hash.digest('hex').slice(0, 16);
for (const asset of ['admin-central-handoff.js','admin-authenticated-shell.js','admin-demand-loader.js']) {
  const assetPath = `${dist}${asset}`;
  const source = await readFile(assetPath, 'utf8');
  if (!source.includes('__EKODI_ADMIN_ASSET_VERSION__')) throw new Error(`${asset} asset-version placeholder missing`);
  await writeFile(assetPath, source.replaceAll('__EKODI_ADMIN_ASSET_VERSION__', assetVersion));
}

// Compact generated first-path JS without changing source contracts.
const handoffPath = `${dist}admin-central-handoff.js`;
let compactHandoff = await readFile(handoffPath, 'utf8');
compactHandoff = compactHandoff.replace(/^\/\/ Minimal admin entry runtime:[^\r\n]*(?:\r?\n)/, '');
for (const [from,to] of [
  ['CENTRAL_ADMIN_AUTH_URL','AUTH_URL'],
  ['ensureCentralLoginFallback','ensureLogin'],
  ['normalizeEntryRoute','normalizeEntry'],
  ['syncLoginLink','syncLogin'],
  ['routeFromLocation','routeNow'],
  ['cleanRouteUrl','cleanUrl'],
  ['centralAdminAuthUrl','authUrl'],
  ['updateSessionState','updateState'],
  ['loadPerfDiagnostics','loadPerf'],
  ['validateSession','validate'],
  ['safeSession','ss'],
]) compactHandoff = compactHandoff.replaceAll(from, to);
await writeFile(handoffPath, compactHandoff);

const shellPath = `${dist}admin-authenticated-shell.js`;
let compactShell = await readFile(shellPath, 'utf8');
for (const [from,to] of [
  ['postAuthStyles','styles'],
  ['criticalPostAuthScripts','scripts'],
  ['canonicalizeLegacyEntry','legacyEntry'],
  ['applyOfficialAdminSurface','applySurface'],
  ['keepLoginInteractive','keepLogin'],
  ['installSharedAdminLayout','installLayout'],
  ['deactivateMallFreeOps','closeMall'],
  ['installMallFreeOpsIsolation','installMall'],
  ['startAuthenticatedShell','startShell'],
  ['onStateChange','onState'],
]) compactShell = compactShell.replaceAll(from, to);
await writeFile(shellPath, compactShell);

// ES-module imports are versioned too. This prevents a browser from combining a new layout
// with a five-minute-old menu registry after a deployment.
const moduleImportVersions = new Map([
  ['admin-menu-layout.js', ['admin-menu-registry.js', 'admin-sidebar.js', 'admin-menu-runtime.js', 'admin-site-chrome.js']],
  ['admin-menu-registry.js', ['admin-service-handoffs.js', 'admin-design-engine.js', 'admin-site-function-hub.js', 'admin-access-matrix.js', 'admin-menu-search.js', 'platform-maturity-admin.js', 'admin-menu-templates.js', 'admin-governance-policy.js']],
  ['admin-service-handoffs.js', ['admin-service-catalog.js']],
  ['admin-site-function-hub.js', ['admin-site-functions.js', 'admin-site-session.js']],
  ['common-services-admin.js', ['admin-module-workbench.js']],
  ['admin-module-workbench.js', ['admin-site-functions.js', 'admin-site-session.js']],
  ['admin-sidebar.js', ['admin-menu-registry.js']],
  ['admin-menu-runtime.js', ['admin-menu-registry.js', 'ekodibiz-admin-registry.js']],
]);
for (const [asset, imports] of moduleImportVersions) {
  const assetPath = `${dist}${asset}`;
  let source = await readFile(assetPath, 'utf8');
  for (const imported of imports) source = source.replaceAll(`./${imported}`, `./${imported}?v=${assetVersion}`);
  await writeFile(assetPath, source);
}

html = html
  .replace(/href="(?:\/admin\/)?admin-shell\.css(?:\?v=[^"]+)?"/, `href="/admin/admin-shell.css?v=${assetVersion}"`)
  .replace(/src="(?:\/admin\/)?admin-central-handoff\.js(?:\?v=[^"]+)?"/, `src="/admin/admin-central-handoff.js?v=${assetVersion}"`)
  .replace(/src="(?:\/admin\/)?admin-authenticated-shell\.js(?:\?v=[^"]+)?"/, `src="/admin/admin-authenticated-shell.js?v=${assetVersion}"`)
  .replaceAll('20260819-thin-shell-2', assetVersion)
  .replaceAll('20260819-e2e-perf-1', assetVersion);
await writeFile(path, html);

// Final budgets run after every postbuild layer so later CSS/JS cannot sneak past the guard.
const files = {
  handoff: await readFile(`${dist}admin-central-handoff.js`, 'utf8'),
  shell: await readFile(`${dist}admin-authenticated-shell.js`, 'utf8'),
  compact: await readFile(`${dist}admin-compact.js`, 'utf8'),
  menu: await readFile(`${dist}admin-menu-layout.js`, 'utf8'),
  demand: await readFile(`${dist}admin-demand-loader.js`, 'utf8'),
};
const bytes = Object.fromEntries(Object.entries(files).map(([key, value]) => [key, Buffer.byteLength(value)]));
const baseCssBytes = Buffer.byteLength(await readFile(`${dist}admin-shell.css`, 'utf8'));
const compactCssBytes = Buffer.byteLength(await readFile(`${dist}admin-compact.css`, 'utf8'));
const postAuthBytes = bytes.shell + bytes.compact + bytes.menu + bytes.demand;
const firstPathBytes = bytes.handoff + postAuthBytes;
// EKODI-ADMIN-TRANSFER-BUDGET-001: 원본 바이트는 파싱 비용의 대리값이지 내려받는 양이 아니다.
// 내려받는 양은 압축 후 크기다. 근거와 측정 격차는 config/admin-first-path-budget.json 에 있다.
const firstPathTransferBytes = ['handoff', 'shell', 'compact', 'menu', 'demand']
  .reduce((sum, key) => sum + brotliCompressSync(Buffer.from(files[key]), {
    params: { [zlibConstants.BROTLI_PARAM_QUALITY]: adminBudgetPolicy.transferMeasurement.brotliQuality },
  }).length, 0);
const firstCssBytes = baseCssBytes + compactCssBytes;

if (html.includes('control-center.js"></script>')) throw new Error('Legacy control-center.js leaked into admin first path');
if (html.includes('control-center-ops.css') || html.includes('admin-finance.css')) throw new Error('Operational CSS leaked into admin first path');
if (!html.includes(`/admin/admin-shell.css?v=${assetVersion}`) || !html.includes(`/admin/admin-central-handoff.js?v=${assetVersion}`)) throw new Error('Versioned first-path assets missing');
if (bytes.handoff > adminBudgets.handoff) throw new Error(`Admin handoff budget exceeded: ${bytes.handoff} bytes`);
if (bytes.compact > adminBudgets.compact) throw new Error(`Compact shell budget exceeded: ${bytes.compact} bytes`);
if (bytes.menu > adminBudgets.menu) throw new Error(`Menu layout budget exceeded: ${bytes.menu} bytes`);
if (bytes.demand > adminBudgets.demand) throw new Error(`Demand loader budget exceeded: ${bytes.demand} bytes`);
// EKODI-ADMIN-FIRST-PATH-HEADROOM-001: 예산 숫자는 config/admin-first-path-budget.json 한 곳에만
// 있다. 전에는 같은 숫자가 이 파일과 deploy-admin-true-lazy.yml 두 군데에 있어, 한쪽만 고치면
// 빌드는 통과하고 배포 레인이 막혔다. 근거와 이력도 그 파일이 들고 있다(여기 주석은 예산에 들어간다).
const FIRST_PATH_JS_BUDGET = adminBudgets.firstPathJs;
const FIRST_PATH_JS_WARN_AT = adminBudgetPolicy.warnHeadroomBytes;
if (firstPathBytes > FIRST_PATH_JS_BUDGET) throw new Error(`Admin first-path JavaScript budget exceeded: ${firstPathBytes} bytes`);
const firstPathHeadroom = FIRST_PATH_JS_BUDGET - firstPathBytes;
if (firstPathHeadroom < FIRST_PATH_JS_WARN_AT) console.warn(`[EKODI Admin] first-path JS headroom is ${firstPathHeadroom}B of ${FIRST_PATH_JS_BUDGET}B. Shrink the first path before adding to it; do not raise the budget to fit a change.`);
// 내려받는 양에 대한 상한. 원본 상한(파싱 비용)과 둘 다 지켜야 한다.
if (firstPathTransferBytes > adminBudgets.firstPathTransfer) throw new Error(`Admin first-path transfer budget exceeded: ${firstPathTransferBytes} compressed bytes`);
const firstPathTransferHeadroom = adminBudgets.firstPathTransfer - firstPathTransferBytes;
if (firstPathTransferHeadroom < FIRST_PATH_JS_WARN_AT) console.warn(`[EKODI Admin] first-path transfer headroom is ${firstPathTransferHeadroom}B of ${adminBudgets.firstPathTransfer}B.`);
if (baseCssBytes > adminBudgets.baseCss) throw new Error(`Admin base CSS budget exceeded: ${baseCssBytes} bytes`);
if (compactCssBytes > adminBudgets.compactCss) throw new Error(`Admin compact CSS budget exceeded: ${compactCssBytes} bytes`);
if (firstCssBytes > adminBudgets.firstPathCss) throw new Error(`Admin first-path CSS budget exceeded: ${firstCssBytes} bytes`);

for (const [name, source] of Object.entries(files)) {
  if (source.includes('setInterval(')) throw new Error(`${name} contains startup polling`);
  if (/observer\.observe\(document\.(?:documentElement|body)/.test(source)) throw new Error(`${name} contains document-wide MutationObserver`);
}
const finalFinance = await readFile(financePath, 'utf8');
if (finalFinance.includes('setInterval(')) throw new Error('Finance monitor still contains perpetual polling');
if ((await readFile(`${dist}admin-compact.css`, 'utf8')).includes('admin-readable-command.css')) throw new Error('AI command CSS leaked into startup compact CSS');
const finalAiOpsVisualCss = await readFile(`${dist}ai-ops-admin.css`, 'utf8');
if (!finalAiOpsVisualCss.includes('admin-readable-command.css')) throw new Error('AI command CSS missing from on-demand AI Ops');
if (!finalAiOpsVisualCss.includes('admin-conversation-workbench.css: final visual authority')) {
  throw new Error('Admin conversation workbench lost final visual precedence');
}
for (const requiredVisualContract of [
  'body.admin-compact{',
  '--ekodi-assist-left:228px',
  'body.admin-compact.admin-command-home.admin-command-active .ekodi-assist{',
  'body.admin-compact.admin-command-home.admin-command-active .ekodi-assist-rail{',
  'body.admin-compact.admin-command-home.admin-command-active .ekodi-assist-composer{',
]) {
  if (!finalAiOpsVisualCss.includes(requiredVisualContract)) {
    throw new Error(`Admin conversation visual contract missing: ${requiredVisualContract}`);
  }
}

// /admin/* is asset-first in Production to avoid unnecessary Worker invocations. The initial
// mirror is created before postbuild transforms, so refresh it only after every Admin runtime
// mutation and fingerprint has finished. This keeps the canonical /admin/ surface byte-identical
// to the finalized root assets and also publishes postbuild-generated assets such as
// admin-compact.js and remote-power-admin.{js,css}.
const adminMirrorDir = `${dist}admin/`;
const existingAdminMirrorEntries = await readdir(adminMirrorDir, { withFileTypes:true });
const existingAdminMirrorAssets = existingAdminMirrorEntries
  .filter(entry => entry.isFile() && entry.name !== 'index.html')
  .map(entry => entry.name);
const finalAdminMirrorAssets = [...new Set([...existingAdminMirrorAssets, ...versionInputs])].sort();
await Promise.all(finalAdminMirrorAssets.map(asset => copyFile(`${dist}${asset}`, `${adminMirrorDir}${asset}`)));
await copyFile(path, `${adminMirrorDir}index.html`);
for (const required of ['admin-compact.js','remote-power-admin.js','remote-power-admin.css','admin-design-engine.css','admin-lazy-features.js','ai-ops-admin.css']) {
  const [rootAsset, mirroredAsset] = await Promise.all([
    readFile(`${dist}${required}`),
    readFile(`${adminMirrorDir}${required}`),
  ]);
  if (!rootAsset.equals(mirroredAsset)) throw new Error(`Final Admin mirror is stale: ${required}`);
}

console.log(`Admin performance postbuild: version=${assetVersion} handoff=${bytes.handoff}B post-auth=${postAuthBytes}B first-path=${firstPathBytes}B(여유 ${firstPathHeadroom}B) transfer=${firstPathTransferBytes}B(여유 ${firstPathTransferHeadroom}B) CSS=${firstCssBytes}B; immutable versioning ready, shared menu modules published, retired runtime removed and polling guarded.`);
