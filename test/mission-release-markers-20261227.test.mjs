// 배포 점검표(space.worker.json)의 문구가 실제 화면과 어긋나면 배포 뒤 자동 되돌림이 일어난다.
// 2026-12-27 활동 페이지에서 그런 일이 있어, 병합 전에 같은 대조를 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../space-worker.js';

const read = (path) => readFile(new URL('../' + path, import.meta.url));
const pages = ['', '/activities', '/history', '/stories', '/partners', '/participate', '/contact'].map((path) => 'https://ekodi.kr/ekodimission' + path);

test('선교회 공개 화면은 배포 점검표가 요구하는 문구를 모두 담는다', async () => {
  const manifest = JSON.parse(await read('deploy/manifests/space.worker.json'));
  const env = { ASSETS: { fetch: async (request) => new Response(await read('space' + new URL(request.url).pathname), { headers: { 'content-type': 'text/html; charset=utf-8' } }) } };
  for (const url of pages) {
    const check = manifest.worker.requests.find((item) => item.url === url);
    assert.ok(check, url);
    const response = await worker.fetch(new Request(url), env, {});
    assert.ok(check.statuses.includes(response.status), url);
    const html = await response.text();
    for (const marker of check.expect || []) assert.ok(html.includes(marker), url + ' → ' + marker);
  }
});
