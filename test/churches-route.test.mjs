import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CHURCH_STUDIOS, CHURCH_THEMES, CHURCH_PLAN_PROPOSALS, CHURCH_REFERENCES, CHURCH_STATUS,
  isChurchesPath, routeChurches, churchesHomeHtml, churchesReferencesHtml, churchesSubscribeHtml,
} from '../churches-route.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';
import { isPublicWorkspacePath } from '../workspace-route-policy.js';

const req = (path, method = 'GET') => new Request(`https://ekodi.kr${path}`, { method });

test('/churches is a reserved platform service and never resolves as a tenant workspace', () => {
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('churches'));
  assert.equal(isPublicWorkspacePath('/churches'), false);
  assert.equal(isPublicWorkspacePath('/churches/references'), false);
  // The existing 에코디교회 site keeps its own path and is not captured by this route.
  assert.equal(isChurchesPath('/church'), false);
  assert.equal(isChurchesPath('/churchesx'), false);
  assert.equal(isChurchesPath('/churches'), true);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /isChurchesPath\(url\.pathname\)\)\{const churches=await routeChurches\(request\);return injectEkodiShell\(churches,'ekodi','public'\)/);
});

test('catalogue sizes match the brief and nothing is claimed as built yet', () => {
  assert.equal(CHURCH_STUDIOS.length, 12);
  assert.equal(CHURCH_THEMES.length, 12);
  assert.equal(CHURCH_REFERENCES.length, 12);
  for (const s of [...CHURCH_STUDIOS, ...CHURCH_THEMES]) assert.notEqual(s.status, 'available', s.id);
  for (const p of CHURCH_PLAN_PROPOSALS) assert.equal(p.status, 'proposal');
  for (const r of CHURCH_REFERENCES) {
    assert.match(r.url, /^https:\/\//);
    if (r.review === 'reviewed') {
      assert.match(r.lastReviewedAt, /^\d{4}-\d{2}-\d{2}$/, `${r.id} has a review date`);
      assert.ok(r.findings?.ko && r.findings?.en && r.findings.sources?.length, `${r.id} cites sources`);
    } else {
      assert.equal(r.review, 'unverified');
      assert.equal(r.findings, null, 'no unverified findings recorded');
    }
  }
  assert.equal(new Set(CHURCH_REFERENCES.map((r) => r.url)).size, 12, 'no duplicate references');
  for (const s of CHURCH_STUDIOS) assert.ok(s.reuse, `${s.id} names the existing service it reuses`);
  assert.ok(CHURCH_STATUS.available && CHURCH_STATUS.proposal);
});

test('pages render honest status, KO/EN and no payment entry', () => {
  const home = churchesHomeHtml('ko');
  assert.match(home, /<html lang="ko">/);
  assert.ok(home.includes('통합 스튜디오 12'));
  assert.ok(home.includes('href="/church"'), 'links to the preserved 에코디교회 site');
  assert.ok(!home.includes('이용 가능</span>'), 'nothing shown as available in phase 1');
  assert.match(churchesHomeHtml('en'), /<html lang="en">/);
  assert.ok(churchesHomeHtml('en').includes('Twelve studios'));
  const refs = churchesReferencesHtml('ko');
  for (const r of CHURCH_REFERENCES) assert.ok(refs.includes(r.name), r.name);
  assert.ok(refs.includes('rel="noopener nofollow external"'));
  assert.ok(refs.includes('검토 완료 1건'));
  assert.ok(refs.includes('data-ref-findings="webchurch"'));
  const sub = churchesSubscribeHtml('ko');
  assert.ok(sub.includes('검토안'));
  assert.ok(sub.includes('결제와 유료 개통을 받지 않습니다'));
  assert.ok(!/<form/i.test(sub) && !/checkout|ekodipay/i.test(sub), 'no payment entry before product approval');
  for (const html of [home, refs, sub]) {
    assert.ok(!/<script/i.test(html), 'no inline script');
    assert.ok(!/style="/i.test(html), 'no inline style (strict CSP)');
    assert.match(html, /rel="canonical" href="https:\/\/ekodi\.kr\/churches/);
  }
});

test('routing: church service merged into homepage subscription (2026-12-10)', async () => {
  for (const p of ['/churches', '/churches/', '/churches/subscribe', '/churches/subscribe?lang=en']) {
    const res = await routeChurches(req(p));
    assert.equal(res.status, 308, p);
    assert.equal(res.headers.get('location'), '/homepage?audience=church#church');
  }
  const refs = await routeChurches(req('/churches/references'));
  assert.equal(refs.status, 200);
  assert.match(refs.headers.get('content-type'), /text\/html/);
  assert.match(refs.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(refs.headers.get('x-ekodi-route'), 'churches');
  assert.equal((await routeChurches(req('/churches/references?lang=en'))).headers.get('content-language'), 'en');
  const css = await routeChurches(req('/churches/app.css'));
  assert.match(css.headers.get('content-type'), /text\/css/);
  assert.ok((await css.text()).includes('.ch-hero'));
  assert.equal(await (await routeChurches(req('/churches/references', 'HEAD'))).text(), '');
  for (const later of ['/churches/studio', '/churches/admin', '/churches/x/y']) {
    const res = await routeChurches(req(later));
    assert.equal(res.status, 302, later);
    assert.equal(res.headers.get('location'), '/homepage?audience=church');
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await routeChurches(req('/churches/studio?lang=en'))).headers.get('location'), '/homepage?audience=church');
  assert.equal((await routeChurches(req('/churches', 'POST'))).status, 405);
});
