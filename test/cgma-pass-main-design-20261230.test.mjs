import test from 'node:test';
import assert from 'node:assert/strict';
import { routePass } from '../cgma-pass.js';
import { cgpassPublicResponse } from '../cgpass-public-page.js';
import { PHOTOS } from '../cheonggye-chrome.js';
const get = async p => { const r = await routePass(new Request('https://ekodi.kr' + p), {}); return { r, text: await r.text() }; };
const menu = html => [...html.match(/<nav class="cg-head__nav"[\s\S]*?<\/nav>/)[0].matchAll(/<a href="([^"]+)"[^>]*>([^<]+)/g)].map(m => [m[2], new URL(m[1], 'https://ekodi.kr').href]);
test('청계패스 회원 화면은 메인과 같은 메뉴를 쓴다', async () => {
  const main = await cgpassPublicResponse(new Request('https://ekodi.kr/cgpass')).text();
  for (const p of ['/cgma/my/pass', '/cgma/pass', '/cgma/my/sales']) assert.deepEqual(menu((await get(p)).text), menu(main));
});
test('사진과 다른 서비스 링크는 상인회 주소에서도 열리도록 전체 주소이고, 보안 정책이 사진을 허용한다', async () => {
  const { r, text } = await get('/cgma/my/pass');
  const src = [...text.matchAll(/<img src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(src.length >= 7);
  for (const s of src) assert.ok(Object.values(PHOTOS).some(p => s === 'https://ekodi.kr' + p.src), s);
  assert.match(r.headers.get('content-security-policy'), /img-src 'self' data: https:\/\/ekodi\.kr;/);
  assert.doesNotMatch(text, /href="\/cg(?:pass|connect)/);
  assert.match(text, /연출 이미지/);
  assert.match(text, /data-ekodi-user-footer/);
});
test('화면마다 사진 첫 화면이 있고 스크립트가 같은 이름으로 찾는다', async () => {
  const { text } = await get('/cgma/my/pass'), js = (await get('/cgma/my/pass/app.js')).text;
  for (const t of ['쿠폰', '내역', '매장', '관리', '예산 참여', '도움말', '여행']) assert.ok(text.includes(`data-hero="${t}"`), t);
  assert.doesNotThrow(() => new Function(js));
  assert.match(js, /data-act="logout"/);
  assert.doesNotMatch(js, /href="\/cgpass/);
});
