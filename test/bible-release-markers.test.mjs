import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 2026-12-30: 화면 문구를 바꾸고 배포 검사표를 그대로 두어 배포가 되돌려졌다. 둘이 어긋나면 배포 전에 멈춘다.
const read = path => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const HOME = read('bible/index.html');
const manifest = JSON.parse(read('deploy/manifests/bible.worker.json'));

test('every text the release gate looks for on the home screens is really there', () => {
  const pages = manifest.worker.requests.filter(r => /^https:\/\/ekodi\.kr\/bible\/(|today|reader|conversation|journey|together)$/.test(r.url));
  assert.ok(pages.length >= 4);
  for (const page of pages) for (const marker of page.expect || []) assert.ok(HOME.includes(marker), `${page.url}: ${marker}`);
});

test('the post-release smoke check looks for text that exists', () => {
  const checks = [...read('.github/workflows/deploy-bible.yml').matchAll(/grep -Fq '([^']+)' \/tmp\/bible(?:-(?:today|reader|conversation|journey|together))?\.html/g)].map(m => m[1]);
  assert.ok(checks.length >= 1);
  for (const marker of checks) assert.ok(HOME.includes(marker) , marker);
});
