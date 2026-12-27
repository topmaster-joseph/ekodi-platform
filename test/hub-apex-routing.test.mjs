import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const [hub, releaseManifestText] = await Promise.all([
  readFile(new URL('../hub.html', import.meta.url), 'utf8'),
  readFile(new URL('../deploy/manifests/shared-site.worker.json', import.meta.url), 'utf8'),
]);
const releaseManifest = JSON.parse(releaseManifestText);
const scriptMatch = hub.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, 'hub inline script is required');
const hubScript = scriptMatch[1];

function renderHub(pathname) {
  const elements = new Map();
  const element = selector => {
    if (!elements.has(selector)) {
      elements.set(selector, {
        textContent: '',
        innerHTML: '',
        classList: { add() {}, toggle() {} },
      });
    }
    return elements.get(selector);
  };
  const document = {
    title: '',
    querySelector: element,
  };
  const location = {
    hostname: 'ekodi.kr',
    pathname,
    href: `https://ekodi.kr${pathname}`,
  };
  vm.runInNewContext(hubScript, { document, location, URL }, { timeout: 1000 });
  return {
    documentTitle: document.title,
    heading: element('#title').textContent,
    eyebrow: element('#eyebrow').textContent,
    context: element('#context').textContent,
  };
}

test('hub inline script compiles and renders Pay, Cloud and Live from canonical apex paths', () => {
  const pay = renderHub('/pay');
  assert.equal(pay.documentTitle, 'EKODI Pay · EKODI');
  assert.equal(pay.heading, 'EKODI Pay');
  assert.equal(pay.eyebrow, 'PAYMENT GATE');
  assert.equal(pay.context, 'ekodi.kr/pay');

  const cloud = renderHub('/cloud');
  assert.equal(cloud.documentTitle, 'EKODI Cloud · EKODI');
  assert.equal(cloud.heading, 'EKODI Cloud');
  assert.equal(cloud.eyebrow, 'CLOUD LOBBY');
  assert.equal(cloud.context, 'ekodi.kr/cloud');

  const paySlash = renderHub('/pay/');
  assert.equal(paySlash.heading, 'EKODI Pay');

  const live = renderHub('/live');
  assert.equal(live.documentTitle, 'EKODI Live · EKODI');
  assert.equal(live.heading, 'EKODI Live');
  assert.equal(live.eyebrow, 'LIVE LOBBY');
  assert.equal(live.context, 'ekodi.kr/live');

  const liveSlash = renderHub('/live/');
  assert.equal(liveSlash.heading, 'EKODI Live');
});

test('hub source uses canonical path-only routing and apex Admin/Auth links', () => {
  assert.match(hub, /const rawPath = location\.pathname \|\| '\/'/);
  assert.match(hub, /if \(path === '\/pay'\)/);
  assert.match(hub, /else if \(path === '\/cloud'\)/);
  assert.match(hub, /path === '\/live'/);
  assert.doesNotMatch(hub, /https:\/\/admin\.ekodi\.kr/);
  assert.doesNotMatch(hub, /https:\/\/auth\.ekodi\.kr/);
  assert.match(hub, /https:\/\/ekodi\.kr\/admin\//);
  assert.match(hub, /https:\/\/ekodi\.kr\/auth\//);
});


test('Shared Site release verifies the canonical Live service owner contract', () => {
  const slashless = releaseManifest.worker.requests.find(item => item.url === 'https://ekodi.kr/live');
  const live = releaseManifest.worker.requests.find(item => item.url === 'https://ekodi.kr/live/');
  assert.ok(slashless);
  assert.deepEqual(slashless.statuses,[308]);
  assert.ok(slashless.headerExpect.includes('location: https://ekodi.kr/live/'));
  assert.equal(slashless.rollbackVerify, true);
  assert.ok(live);
  for (const marker of ['EKODI Live','라이브 서비스 사이트']) assert.ok(live.expect.includes(marker));
  assert.ok(live.headerExpect.includes('x-ekodi-route: live-service-hub'));
  assert.ok(live.headerExpect.includes('x-content-type-options: nosniff'));
  assert.equal(live.expect.includes('LIVE LOBBY'), false);
  assert.equal(live.rollbackVerify, true);
  assert.equal(live.expect.includes('EKODI Hub'), false);
  assert.equal(live.expect.includes('EKODI 서비스 허브'), false);
});

test('the /live/ release markers exist in the page that is actually served',async()=>{
  const {liveServicePage}=await import('../live-service-page.js');
  const {readFileSync}=await import('node:fs');
  const manifest=readFileSync(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8');
  const find=v=>v&&typeof v==='object'?(v.url==='https://ekodi.kr/live/'&&Array.isArray(v.expect)?v:Object.values(v).map(find).find(Boolean)):null;
  let page=await liveServicePage(new Request('https://ekodi.kr/live/'));
  if(page instanceof Response)page=await page.text();
  for(const marker of find(JSON.parse(manifest)).expect)assert.ok(page.includes(marker),marker);
});
