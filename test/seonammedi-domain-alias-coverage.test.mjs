import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 독립 주소(seonammedi.kr)는 첫 화면의 /seonammedi/ 접두어를 뺀다. 첫 화면이 부르는 파일이 허용 목록에 없으면
// 배포 뒤에야 점검이 실패하므로 여기서 먼저 막는다(2026-12-24 data.json 누락).
test('every site file the SeonamMedi home links to is a named domain alias in the live verifier', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const verifier = read('scripts/verify-seonammedi-release-live.mjs');
  const list = verifier.slice(verifier.indexOf('const allowlisted='), verifier.indexOf('const expectedProjected'));
  const home = read('sites/seonammedi/public/index.html');
  const files = [...new Set([...home.matchAll(/(?:src|href)=["']\/seonammedi\/([^"'<>\s?#]+)/g)].map((m) => m[1]))];
  assert.ok(files.includes('data.json'));
  // app.js, app.css and voice-public-admin.js are content-hashed at build time and come from the release manifest.
  assert.deepEqual(files.filter((file) => !/^(?:app\.(?:js|css)|voice-public-admin\.js)$/.test(file) && !list.includes(`'${file}'`)), []);
});
