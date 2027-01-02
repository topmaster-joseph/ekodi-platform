import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadHomepageServices, loadHomepageStatusCounts, renderServiceCards } from './ecosystem-registry.mjs';
import { finalizeSeonamMediRelease } from './finalize-seonammedi-release.mjs';
import { composeCardStudio } from './compose-print-card-studio.mjs';
import { composePrintView, PRINT_VIEWS } from './compose-print-views.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = fileURLToPath(new URL('../dist/', import.meta.url));
const assets = [
  'index.html','promotion.html','promotion.css','promotion.js','promotion-core.js','control.html','control.css','control.js','privacy.html','terms.html','history.html','cgmurrc.html','mall.html','mall.css','mall.js','tenant-live.css','tenant-live.js','tenant-meet.css','tenant-meet.js','live-interpretation.css','live-interpretation.js','homepage-ambient.css','homepage-ambient.js','homepage-auth-state.js','admin-shell.html','admin-shell.css','admin-finance.css','admin-direct-google.js','admin-canonical-routes.js','admin-surface-labels.js','admin-central-handoff.js','admin-authenticated-shell.js','admin-control-home.js','admin-control-home.css','admin-journal-inbox.js','admin-site-ai-inbox.js','admin-release-convergence.js','external-account-admin.js','social-account-admin.js','social-account-admin.css','admin-public-site-controls.js','admin-site-chrome.js','admin-demand-loader.js','admin-menu-layout.js','admin-menu-registry.js','admin-context-shell-recovery.js','admin-service-handoffs.js','admin-service-catalog.js','admin-sidebar.js','admin-menu-runtime.js','ekodibiz-admin-registry.js','admin-design-engine.js','admin-design-engine.css','platform-maturity-admin.js','domain-control-admin.js','participation-admin.js','admin-access-matrix.js','admin-module-workbench.js','admin-site-session.js','admin-site-function-hub.js','admin-site-functions.js','admin-menu-search.js','admin-menu-templates.js','admin-governance-policy.js','admin-brand-governance.js','admin-brand-governance.css','ai-operations-center-admin.js','device-control-admin.css','device-control-admin.js','tapo-device-admin.css','tapo-device-admin.js','storage-admin.css','storage-admin.js','homepage-admin.js','admin-secret-generator.css','admin-secret-generator.js','finance-monitor.js','tenant-finance-admin.js','client-access.css','client-access.js','site-admin-roster.js','community-admin.css','community-admin.js','marketing-funnel-admin.css','marketing-funnel-admin.js','supply-network-admin.css','supply-network-admin.js','cgma-member-admin.css','cgma-member-admin.js','cgma-accounting-ui.js','cgma-accounting.css','cgma-accounting-member.js','cgma-motor-festival-admin.css','cgma-motor-festival-admin.js','cgma-edoc-admin.css','cgma-edoc-admin.js','insurance-admin.css','insurance-admin.js','insurance-network-admin.css','insurance-network-admin.js','insurance-advisor-admin.css','insurance-advisor-admin.js','insurance-practice-admin.css','insurance-practice-admin.js','insurance-support-admin.js','insurance-support-admin.css','insurance-obligations-admin.js','insurance-obligations-admin.css','marketing-ai-admin.css','marketing-ai-admin.js','growth-os-admin.css','growth-os-admin.js','google-admin-auth.css','google-admin-auth.js','ekodi-message-ui.js','domains-hub.css','domains-hub.js','social-admin.css','social-admin.js','release-control-admin.css','release-control-admin.js','church-reports-admin.css','church-reports-admin.js','church-sign.woff2','church-sign-font-LICENSE.txt','church-pdf.min.mjs','church-pdf.worker.min.mjs','church-pdf-LICENSE.txt','books-admin.css','books-admin.js','books-finance-admin.css','books-finance-admin.js','admin-compact.css','admin-readable-command.css','admin-readable-command.js','campus-actions.css','campus-actions.js','ai-ops-admin.css','ai-ops-admin.js','ai-management-admin.css','ai-management-admin.js','common-services-admin.css','common-services-admin.js','journal-editorial-admin.js','journal-editorial-packet.js','journal-editorial-media-admin.js','confirmation-admin.css','confirmation-admin.js','ai-commons-admin.js','capability-center-admin.css','capability-center-admin.js','capability-sample-runtime.js','openai-workspace-admin.css','openai-workspace-admin.js','devotional-admin.css','devotional-admin.js','common-scripture-admin.css','common-scripture-admin.js','ai-module-spec-admin.css','ai-module-spec-admin.js','life-ai-admin.css','life-ai-admin.js','personal-finance-admin.css','personal-finance-admin.js','invest-admin.css','invest-admin.js','mission-control-admin.css','mission-control-admin.js','work-admin.css','work-admin.js','communication-admin.css','communication-admin.js','admin-lazy-features.js','github-operations-admin.js','author-billing-admin.css','author-billing-admin.js','system-health-admin.css','system-health-admin.js','site-health-admin.css','site-health-admin.js','pos-agent-admin.css','pos-agent-admin.js','control-tower-admin.css','control-tower-admin.js','api-cost-admin.css','api-cost-admin.js','infra-cost-admin.css','infra-cost-admin.js','search-visibility-admin.js','site-channel-boards-admin.js','channel-expected-accounts.js','channel-status-board-ui.js','channel-center-tabs-ui.js','promotion-status-admin.js','points-active-client.js','points-presence.js','points-presence-boot.js','points-admin.js','points-governance-admin.js','device-browser-diagnostics.css','device-browser-diagnostics.js','ekodi-device-bootstrap.cmd','hub.html','trade.html','styles.css','script.js','monitor-status.json','_headers','admin-language-status.js',
  'o2o-hub-client.js','o2o-link-core.js','o2o-hub.css',
  'public-accounting-notice.css','public-accounting-notice.js','giving-ledger-view.css','giving-ledger-view.js','sheet-ledger-admin-ui.js','ledger-evidence-ui.js','member-consent-ui.js','member-consent-admin-ui.js','site-member-central.js','church-statistics-ui.js','church-statistics-form.js',
];

async function appendOutputSources(targetAsset, sourceSpecs, { targetMarker = '' } = {}) {
  const targetPath=`${output}${targetAsset}`;
  const base=await readFile(targetPath,'utf8');
  if(targetMarker&&!base.includes(targetMarker)) throw new Error(`${targetAsset} marker missing: ${targetMarker}`);
  const chunks=[];
  for(const spec of sourceSpecs){
    const normalized=typeof spec==='string'?{path:spec}:spec;
    const text=await readFile(`${root}${normalized.path}`,'utf8');
    if(normalized.marker&&!text.includes(normalized.marker)) throw new Error(`${normalized.path} marker missing: ${normalized.marker}`);
    chunks.push(text);
  }
  await writeFile(targetPath,[base,...chunks].join('\n'));
  return chunks;
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await Promise.all(assets.map(asset => cp(`${root}${asset}`, `${output}${asset}`)));
await cp(root + 'my/vendor/qrcode.min.js', output + 'o2o-qr-vendor.js');
await cp(root + 'my/vendor/qrcodejs.LICENSE.txt', output + 'o2o-qr-vendor.LICENSE.txt');
// CGMA AI education survey is served only by cheonggye-market via cgma-root-gateway (D1-backed);
// the Shared Site ships no survey assets (cgma-ai-education-route.js is a fail-closed guard).
// CGMA e-document signing page (/cgma/sign/#token): static page only; data only via the Control API.
await mkdir(`${output}cgma/sign/`,{recursive:true});
await Promise.all([
  cp(`${root}prototypes/cgma-edoc-sign.html`,`${output}cgma/sign/index.html`),
  cp(`${root}prototypes/cgma-edoc-sign.js`,`${output}cgma/sign/app.js`),
]);
// The same signing page serves every other EKODI site at /edocs/sign/#token (site name comes from the API).
await mkdir(`${output}edocs/sign/`,{recursive:true});
await Promise.all([
  readFile(`${root}prototypes/cgma-edoc-sign.html`,'utf8').then(html=>writeFile(`${output}edocs/sign/index.html`,
    html.replaceAll('청계면상인회 · 전자문서','에코디 · 전자문서').replace('<title>청계면상인회 전자서명</title>','<title>에코디 전자서명</title>'))),
  cp(`${root}prototypes/cgma-edoc-sign.js`,`${output}edocs/sign/app.js`),
]);
// CGMA My page (상인회 마이페이지): 업무 메뉴 탭 + 같은 출처 프레임; 메뉴는 site-chrome/access 가 계산.
await mkdir(`${output}cgma/my/`,{recursive:true});
await Promise.all([
  cp(`${root}prototypes/cgma-my.html`,`${output}cgma/my/index.html`),
  cp(`${root}prototypes/cgma-my.js`,`${output}cgma/my/app.js`),
  cp(`${root}ledger-evidence-ui.js`,`${output}cgma/my/evidence.js`),
]);
// CGMA event check-in (QR): public member check-in + admin page (events, QR, live attendance); data only via Storage Control API.
await mkdir(`${output}cgma/checkin/admin/`,{recursive:true});
await Promise.all([
  cp(`${root}prototypes/cgma-checkin.html`,`${output}cgma/checkin/index.html`),
  cp(`${root}prototypes/cgma-checkin.js`,`${output}cgma/checkin/app.js`),
  cp(`${root}prototypes/cgma-checkin-admin.html`,`${output}cgma/checkin/admin/index.html`),
  cp(`${root}prototypes/cgma-checkin-admin.js`,`${output}cgma/checkin/admin/app.js`),
  cp(`${root}my/vendor/qrcode.min.js`,`${output}cgma/checkin/admin/qr.js`),
]);
// CGMA motor festival 2026: public application + admin pages; data only via the Control API.
await mkdir(`${output}cgma/motor-festival-2026/admin/`,{recursive:true});
await Promise.all([
  cp(`${root}prototypes/cgma-motor-festival-2026.html`,`${output}cgma/motor-festival-2026/index.html`),
  cp(`${root}prototypes/cgma-motor-festival-2026.js`,`${output}cgma/motor-festival-2026/app.js`),
  cp(`${root}prototypes/cgma-motor-festival-2026-admin.html`,`${output}cgma/motor-festival-2026/admin/index.html`),
  cp(`${root}prototypes/cgma-motor-festival-2026-admin.js`,`${output}cgma/motor-festival-2026/admin/app.js`),
]);
// 라온시우터: the page is not a root asset, so Static Assets never answers /raonsiuteo before the
// Worker. raonsiuteo-route.js serves it only for the registered tenant, with its route marker.
await mkdir(`${output}_sites/`,{recursive:true});
await Promise.all([
  cp(`${root}raonsiuteo.html`,`${output}_sites/raonsiuteo.html`),
  cp(`${root}raonsiuteo.css`,`${output}_sites/raonsiuteo.css`),
]);
// cgmurrc booth shifts: member personal-link page + administrator page; data only via the Control API.
await mkdir(`${output}cgmurrc/booth/admin/`,{recursive:true});
await mkdir(`${output}cgmurrc/booth/board/`,{recursive:true});
await mkdir(`${output}cgmurrc/opinion/admin/`,{recursive:true});
await Promise.all([
  cp(`${root}prototypes/cgmurrc-booth.html`,`${output}cgmurrc/booth/index.html`),
  cp(`${root}prototypes/cgmurrc-booth.js`,`${output}cgmurrc/booth/app.js`),
  cp(`${root}prototypes/cgmurrc-booth-admin.html`,`${output}cgmurrc/booth/admin/index.html`),
  cp(`${root}prototypes/cgmurrc-booth-admin.js`,`${output}cgmurrc/booth/admin/app.js`),
  cp(`${root}prototypes/cgmurrc-booth-board.html`,`${output}cgmurrc/booth/board/index.html`),
  cp(`${root}prototypes/cgmurrc-booth-board.js`,`${output}cgmurrc/booth/board/app.js`),
  cp(`${root}prototypes/cgmurrc-og.png`,`${output}cgmurrc/og.png`),
  cp(`${root}prototypes/cgmurrc-minutes`,`${output}cgmurrc/minutes`,{recursive:true}),
  cp(`${root}prototypes/cgmurrc-img`,`${output}cgmurrc/img`,{recursive:true}),
  ...['index.html','app.js','style.css','plan-map.jpg','street380-a.jpg','street380-b.jpg'].map(f=>cp(`${root}prototypes/cgmurrc-opinion/${f}`,`${output}cgmurrc/opinion/${f}`)),
  cp(`${root}prototypes/cgmurrc-opinion/admin.html`,`${output}cgmurrc/opinion/admin/index.html`),
  cp(`${root}prototypes/cgmurrc-opinion/admin.js`,`${output}cgmurrc/opinion/admin/app.js`),
]);
await Promise.all([
  cp(`${root}pizzamaru-mokpodae.html`, `${output}pizzamaru-mokpodae.html`),
  cp(`${root}pizzamaru-mokpodae.css`, `${output}pizzamaru-mokpodae.css`),
  cp(`${root}pizzamaru-mokpodae.js`, `${output}pizzamaru-mokpodae.js`),
]);
await cp(`${root}sites/ekodi-insurance/public`, `${output}insurance`, { recursive: true });
await cp(`${root}sites/ekodi-singles/public`, `${output}singles`, { recursive: true });
// Shared, provider-gated adult verification page; use the existing Singles Supabase UMD bundle.
await cp(`${root}verify/adult`, `${output}verify/adult`, { recursive: true });
await cp(`${root}age-verification-client.js`, `${output}verify/adult/client.js`);
// Device-scoped opt-in notifications; permission UI and Service Worker share /notifications/ scope.
await cp(`${root}notifications`, `${output}notifications`, { recursive: true });
// EKODI Office Hub: single source of truth in office-prototype/; ship only static launcher.
// A fixed same-origin base keeps CSS/JS loading on both /office and /office/ without redirects.
await mkdir(`${output}office/`, {recursive:true});
const officeHubIndex=await readFile(`${root}office-prototype/index.html`,'utf8');
if(!officeHubIndex.includes('<head>')||!officeHubIndex.includes('href="./office.css"')||!officeHubIndex.includes('src="./office.js"'))throw Error('Office prototype asset contract changed');
await writeFile(`${output}office/index.html`,officeHubIndex.replace('<head>','<head><base href="/office/">'));
await Promise.all([
  cp(`${root}office-prototype/office.css`,`${output}office/office.css`),
  cp(`${root}office-prototype/office.js`,`${output}office/office.js`),
]);
// EKODI Business Card Studio: existing canonical /ekodibiz/cards stays intact.
await cp(`${root}business-card-studio`, `${output}ekodibiz/cards`, { recursive: true });
// EKODI Print: one shared editor with directly accessible, non-redirecting product paths.
await cp(`${root}print-studio`, `${output}print`, { recursive: true });
for (const product of ['cards','banners','flyers','posters','stickers','booklets']) {
  await mkdir(`${output}print/${product}/`, { recursive: true });
  if (product === 'cards') {
    const shell=await readFile(`${root}print-studio/index.html`,'utf8');
    const legacy=await readFile(`${root}business-card-studio/index.html`,'utf8');
    await writeFile(`${output}print/${product}/index.html`,composeCardStudio(shell,legacy));
    await cp(`${root}business-card-studio/cards.css`,`${output}print/cards/cards.css`);
    await cp(`${root}business-card-studio/cards.js`,`${output}print/cards/cards.js`);
  } else {
    await cp(`${root}print-studio/index.html`, `${output}print/${product}/index.html`);
  }
}
// EKODI Print · Brand Leaflet Studio (web port of the MyMuseum desktop app): browser-local, CSP-safe.
await cp(`${root}brand-leaflet-studio`, `${output}print/leaflets`, { recursive: true });
// EKODI Print workspaces: one design library and one order center for every product.
for (const view of Object.keys(PRINT_VIEWS)) {
  await mkdir(`${output}print/${view}/`, { recursive: true });
  const shell=await readFile(`${root}print-studio/index.html`,'utf8');
  await writeFile(`${output}print/${view}/index.html`,composePrintView(shell,view));
}
// EKODI Proposal Studio: local-only static draft editor, no server persistence.
await cp(`${root}proposal`, `${output}proposal`, { recursive: true });
// Browser-local Music beta: private files are never uploaded. Public locator is collision checked at runtime.
await cp(`${root}music-studio`, `${output}_sites/music`, { recursive: true });
await cp(`${root}culture-studio`, `${output}_sites/culture`, { recursive: true });
await cp(`${root}sites/business-cooperative/public`, `${output}business-coop`, { recursive: true });
await cp(`${root}sites/seonammedi/public`, `${output}seonammedi`, { recursive: true });
await finalizeSeonamMediRelease(output);
await cp(`${root}sites/pyeonggongmok/public`, `${output}pyeonggongmok`, { recursive: true });
// Mokpo Presbytery internal workspace menu (no member data shipped).
await mkdir(`${output}mokpo-presbytery/`, { recursive: true });
await cp(`${root}sites/mokpo-presbytery/index.html`, `${output}mokpo-presbytery/index.html`);
// Public, source-verified document index. Original files are added only after source permission.
await cp(`${root}sites/mokpo-presbytery/library`, `${output}mokpo-presbytery/library`, { recursive: true });
// Mokpo Presbytery mission pilot: isolated public static site.
await mkdir(`${output}mokpo-presbytery/mission/`, { recursive: true });
await cp(`${root}sites/mokpo-presbytery/mission/index.html`, `${output}mokpo-presbytery/mission/index.html`);
await mkdir(`${output}mokpo-presbytery/mission/policy-council-2026/`, { recursive: true });
await cp(`${root}sites/mokpo-presbytery/mission/policy-council-2026/index.html`, `${output}mokpo-presbytery/mission/policy-council-2026/index.html`);
await cp(`${root}sites/mokpo-presbytery/mission/policy-council-2026/app.js`, `${output}mokpo-presbytery/mission/policy-council-2026/app.js`);
await cp(`${root}sites/mokpo-presbytery/mission/site.js`, `${output}mokpo-presbytery/mission/site.js`);
await mkdir(`${output}mokpo-presbytery/mission/viewer/`, { recursive: true });
await cp(`${root}sites/mokpo-presbytery/mission/viewer/index.html`, `${output}mokpo-presbytery/mission/viewer/index.html`);
await cp(`${root}sites/mokpo-presbytery/mission/viewer/viewer.js`, `${output}mokpo-presbytery/mission/viewer/viewer.js`);
await mkdir(`${output}mokpo-presbytery/roster/`, { recursive: true });
await cp(`${root}sites/mokpo-presbytery/roster/index.html`, `${output}mokpo-presbytery/roster/index.html`);
await cp(`${root}sites/mokpo-presbytery/roster/roster.js`, `${output}mokpo-presbytery/roster/roster.js`);
await cp(`${root}config/capability-registry.json`, `${output}capability-registry.json`);
await cp(`${root}config/capability-foundry.json`, `${output}capability-foundry.json`);

await appendOutputSources('admin-design-engine.css', [
  { path:'admin-conversation-workbench.css', marker:'EKODI Admin conversation-first workbench v1' },
]);

await appendOutputSources('device-browser-diagnostics.js', [
  { path:'device-wake-admin.js', marker:'원격 전원 · 작업 자동복귀' },
], { targetMarker:'서버로 업로드하지 않습니다' });

const [aiOpsBaseJs, userAiTierPanelJs] = await Promise.all([
  readFile(`${output}ai-ops-admin.js`, 'utf8'),
  readFile(`${root}user-ai-tier-panel.js`, 'utf8'),
]);
if (!userAiTierPanelJs.includes('Core 통제 · 개인구독 → 개인 API → 지원 AI')) throw new Error('Personal-first User AI membership policy marker missing');
if (userAiTierPanelJs.includes('개인 API → EKODI → 개인 Web → Core')) throw new Error('Legacy User AI fallback chain returned');
await writeFile(`${output}ai-ops-admin.js`, `${aiOpsBaseJs}\n${userAiTierPanelJs}\n`);

const [adminAiControlPlaneJs, adminAiGovernorJs, adminProviderControlJs] = await Promise.all([
  readFile(`${root}admin-ai-control-plane.js`, 'utf8'),
  readFile(`${root}admin-ai-governor.js`, 'utf8'),
  readFile(`${root}admin-provider-control.js`, 'utf8'),
]);
const [aiOpsWithTierJs, secretGeneratorBaseJs] = await Promise.all([
  readFile(`${output}ai-ops-admin.js`, 'utf8'),
  readFile(`${output}admin-secret-generator.js`, 'utf8'),
]);
if (!adminAiControlPlaneJs.includes('EKODIAdminAIControlPlane')) throw new Error('Admin AI control plane marker missing');
if (!adminAiGovernorJs.includes('EKODIAdminAIGovernor')) throw new Error('Admin AI governor marker missing');
if (!adminProviderControlJs.includes('EKODIProviderControl')) throw new Error('Unified provider control marker missing');
await Promise.all([
  writeFile(`${output}ai-ops-admin.js`, `${aiOpsWithTierJs}\n${adminAiGovernorJs}\n${adminProviderControlJs}\n${adminAiControlPlaneJs}\n`),
  writeFile(`${output}admin-secret-generator.js`, `${secretGeneratorBaseJs}\n${adminAiGovernorJs}\n${adminProviderControlJs}\n${adminAiControlPlaneJs}\n`),
]);

await Promise.all([
  appendOutputSources('admin-finance.css', ['tax-invoice-admin.css']),
  appendOutputSources('finance-monitor.js', ['tax-invoice-admin.js']),
]);

const [marketingAdminCss, marketingAdminJs, marketingLiveCss, marketingLiveJs, marketingPostingStatusJs, marketingChannelManagerJs] = await Promise.all([
  readFile(`${output}marketing-ai-admin.css`, 'utf8'), readFile(`${output}marketing-ai-admin.js`, 'utf8'),
  readFile(`${root}marketing-ai-admin-live-ops.css`, 'utf8'), readFile(`${root}marketing-ai-admin-live-ops.js`, 'utf8'),
  readFile(`${root}marketing-ai-admin-posting-status.js`, 'utf8'),
  readFile(`${root}marketing-ai-channel-manager.js`, 'utf8'),
]);
if (!marketingPostingStatusJs.includes("TAB_KEY = 'publications'")) throw new Error('Marketing posting status marker missing');
if (!marketingChannelManagerJs.includes("TAB_KEY = 'channels'")) throw new Error('Marketing channel manager marker missing');
if (!marketingAdminJs.includes("['channels','Channels']")) throw new Error('Marketing channels tab source marker missing');
const marketingAdminLocalizedJs = marketingAdminJs.replace("['channels','Channels']", "['channels','게시 · 홍보']");
if (!marketingAdminLocalizedJs.includes("['channels','게시 · 홍보']")) throw new Error('Marketing 게시 · 홍보 tab label build marker missing');
await writeFile(`${output}marketing-ai-admin.css`, `${marketingAdminCss}\n${marketingLiveCss}\n`);
await writeFile(`${output}marketing-ai-admin.js`, `${marketingAdminLocalizedJs}\n${marketingLiveJs}\n${marketingPostingStatusJs}\n${marketingChannelManagerJs}\n`);

const lazyJs = await readFile(`${output}admin-lazy-features.js`, 'utf8');
const lazyOnDemandJs = lazyJs
  .replace(/  const styles = \[[\s\S]*?\n  \];\n  const scripts = \[[\s\S]*?\n  \];/, '  const styles = [];\n  const scripts = [];')
  .replace(/  const observer = new MutationObserver\(\(\) => \{\n    if \(document\.querySelector\('#aiOpsPanel'\)\) installChiefChat\(\);\n  \}\);\n  observer\.observe\(document\.documentElement, \{ childList:true, subtree:true \}\);\n\n/, '');
await writeFile(`${output}admin-lazy-features.js`, lazyOnDemandJs);

await Promise.all([
  appendOutputSources('books-finance-admin.css', ['books-distribution-admin.css','books-pipeline-admin.css','books-royalty-admin.css']),
  appendOutputSources('books-finance-admin.js', ['books-distribution-admin.js','books-pipeline-admin.js','books-pipeline-bridge.js','books-royalty-admin.js']),
]);

await cp(`${root}auth-site/index.html`, `${output}auth-center.html`);
await cp(`${root}auth-site/oauth-consent.html`, `${output}oauth-consent.html`);
await cp(`${root}auth-site/google-origin-bridge.html`, `${output}google-origin-bridge.html`);
for (const asset of ['auth.css', 'auth.js', 'auth-bootstrap.js', 'inapp-browser.js', 'auth-entry.js', 'auth-router.js', 'auth-supabase.js', 'oauth-consent.js', 'marketing-auth-hotfix.js', 'auth-workspace-target.js', 'admin-auth.js', 'client-auth.js', 'author-auth.js', 'business-auth.js', 'marketing-onboarding.js', 'membership-ui.js', 'federated-login.js', 'login-lock.js', 'auth-lock.js', 'email-password.js', 'google-origin-bridge.js', 'member-consent.js']) await cp(`${root}auth-site/${asset}`, `${output}${asset}`);

const [homepageServices, homepageStatusCounts] = await Promise.all([loadHomepageServices(), loadHomepageStatusCounts()]);
await appendOutputSources('ai-ops-admin.js', ['ai-eval-admin.js']);
await appendOutputSources('ai-ops-admin.css', ['ai-eval-admin-additions.css']);
await appendOutputSources('ai-ops-admin.js', ['expert-council-admin.js']);
await appendOutputSources('ai-ops-admin.css', ['expert-council-admin.css']);

const homepageCards = renderServiceCards(homepageServices);
const responsiveCss = await readFile(`${root}responsive.css`, 'utf8');
const htmlAssets = [...assets.filter(asset => asset.endsWith('.html')), 'auth-center.html'];
for (const asset of htmlAssets) {
  const path = `${output}${asset}`;
  let html = await readFile(path, 'utf8');
  if (asset === 'index.html') {
    const serviceGrid = /<div class="service-grid">[\s\S]*?(\r?\n\s*<\/div>\r?\n\s*<\/div>\r?\n\s*<\/section>)/;
    if (!serviceGrid.test(html)) throw new Error('EKODI homepage service grid marker not found');
    html = html.replace(serviceGrid, `<div class="service-grid" data-ekodi-service-registry="v1">\n${homepageCards}$1`);
    html = html.replace(/(<em data-status-count="live">)\d+(<\/em>)/, `$1${homepageStatusCounts.live}$2`).replace(/(<em data-status-count="beta">)\d+(<\/em>)/, `$1${homepageStatusCounts.beta}$2`);
    html = html.replaceAll('EKODI선교회', '커뮤니티').replaceAll('에코디선교회', '커뮤니티').replaceAll('https://youtube.com/@ekodicommunity', 'https://ekodi.kr/community').replaceAll('https://www.youtube.com/@ekodicommunity', 'https://ekodi.kr/community');
    if (html.includes('EKODI선교회') || html.includes('에코디선교회')) throw new Error('Legacy EKODI mission brand remains on homepage');
    if (!html.includes('homepage-ambient.css')) html = html.replace('</head>', '<link rel="stylesheet" href="/homepage-ambient.css">\n</head>');
    if (!html.includes('homepage-ambient.js')) html = html.replace('</body>', '<script src="/homepage-ambient.js" defer></script>\n</body>');
    if (!html.includes('homepage-auth-state.js')) html = html.replace('</body>', '<script src="/homepage-auth-state.js" defer></script>\n</body>');
  }
  if (asset !== 'control.html' && !html.includes('data-ekodi-responsive')) html = html.replace('</head>', `<style data-ekodi-responsive>\n${responsiveCss}\n</style>\n</head>`);
  if (asset === 'admin-shell.html') {
    html = html.replace(/\s*<script src="finance-monitor\.js"><\/script>\s*/g, '\n');
    html = html.replace(/\s*<link rel="stylesheet" href="(?:admin-compact|campus-actions)\.css">\s*/g, '\n');
    html = html.replace(/\s*<script src="(?:admin-compact|control-center-features|campus-actions|admin-lazy-features)\.js"[^>]*><\/script>\s*/g, '\n');
    if (!html.includes('admin-authenticated-shell.js')) html = html.replace('</body>', '<script src="admin-authenticated-shell.js?v=20260819-true-lazy-1" defer data-ekodi-postauth="admin-menu-layout.js admin-demand-loader.js"></script>\n</body>');
  }
  await writeFile(path, html);
}

const [releaseCss, releaseJs, timelineCss, timelineJs] = await Promise.all([
  readFile(`${output}release-control-admin.css`, 'utf8'), readFile(`${output}release-control-admin.js`, 'utf8'),
  readFile(`${root}system-timeline-admin.css`, 'utf8'), readFile(`${root}system-timeline-admin.js`, 'utf8'),
]);
await writeFile(`${output}release-control-admin.css`, `${releaseCss}\n${timelineCss}\n`);
await writeFile(`${output}release-control-admin.js`, `${releaseJs}\n${timelineJs}\n`);

const adminStaticMirrorDir = `${output}admin/`;
await mkdir(adminStaticMirrorDir, { recursive: true });
await mkdir(`${adminStaticMirrorDir}desktop/bootstrap`, { recursive: true });
await cp(`${root}admin/desktop/bootstrap/index.html`, `${adminStaticMirrorDir}desktop/bootstrap/index.html`);
const adminStaticMirrorAssets = assets.filter(asset =>
  !['control.css','control.js'].includes(asset) && !asset.endsWith('.html') && /\.(?:css|js|cmd|json|map|svg|png|webp|ico)$/i.test(asset)
);
await cp(`${output}admin-shell.html`, `${adminStaticMirrorDir}index.html`);
await Promise.all(adminStaticMirrorAssets.map(asset => cp(`${output}${asset}`, `${adminStaticMirrorDir}${asset}`)));

console.log(`Built EKODI root with ${homepageServices.length} registry-driven homepage services, minimal pre-auth Admin Shell, true on-demand AI Ops/External AI Spec/Deployments/Work/MarketingAI/Creator billing/System Health/Security, Admin AI Governor, unified Provider Control, authenticated Campus/Device Control, GitHub-backed System Timeline, MarketingAI live ops, posting status and channel connection console, device bootstrap, auth hub, service hubs and trade assets: ${assets.join(', ')}`);