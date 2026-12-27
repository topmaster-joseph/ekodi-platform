// MISSION-COMPACT-PHOTO-001 · 2026-12-27 소유자 지시: 불필요한 중복 링크 삭제, 줄간격 최소화, 실제 사진.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../space-worker.js';

const read = (path) => readFile(new URL('../' + path, import.meta.url));
const env = { ASSETS: { fetch: async (request) => new Response(await read('space' + new URL(request.url).pathname)) } };
const page = async (path) => { const r = await worker.fetch(new Request('https://ekodi.kr' + path), env, {}); assert.equal(r.status, 200, path); return r.text(); };

test('함께하기·협력·소식은 짧은 본문과 실제 사진으로 바로 보인다', async () => {
  for (const path of ['participate', 'partners', 'stories']) {
    const html = await page('/ekodimission/' + path), main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    assert.match(main, /<figure class="mission-photo"><img src="\/volunteer\/assets\/coal-2026\/\d+\.jpg" alt="[^"]+"/, path);
    assert.doesNotMatch(main, /class="(?:back|eyebrow|sub-hero|callout)/, path);
    const links = [...main.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(links).size, links.length, path + ': 같은 링크를 두 번 두지 않는다');
  }
});

test('문의는 안내 화면을 거치지 않고 그 자리에서 접수한다', async () => {
  const html = await page('/ekodimission/contact'), script = String(await read('space/ekodimission.js'));
  assert.match(html, /<form[^>]*data-mission-contact/);
  assert.doesNotMatch(html, /\/mail\/contact|공통 문의|COMMON CONTACT/);
  assert.match(script, /fetch\('\/api\/mail\/contact'/);
  assert.match(script, /문의가 정상 접수되었습니다/);
});

test('공통 셸이 덧씌워지는 화면도 선교회 머리글 배치와 색을 유지한다', async () => {
  assert.match(await page('/ekodimission/activities'), /<html[^>]*data-ekodi-header-standard="off"/);
  assert.match(String(await read('space/ekodimission-shell.css')), /:root\[data-ekodi-service="mission"\]\{--accent:#315c46!important\}/);
});
