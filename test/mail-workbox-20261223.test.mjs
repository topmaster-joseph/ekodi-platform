// MAIL-INBOX-LAYOUT-001 · EKODI-MAIL-HUB-UI-002 (2026-12-23 소유자 지시)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mailUserPage } from '../mail-user-page.js';
import { mailAdminPage } from '../mail-admin-page.js';
import { mailHubBar, mailHubFooter } from '../mail-hub-ui.js';
import { mailReadFailure, mailReadStatus } from '../mail-control.js';
import { listGoogleMailMessages } from '../mail-google-adapter.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('메일함: 상단 메일 쓰기, 제목만 있는 목록, 한 화면 높이 안에서 스크롤, 휴대폰은 화면 전환', async () => {
  const html = await mailUserPage().text();
  assert.ok(html.indexOf('id="writeBtn"') < html.indexOf('<main'), '메일 쓰기는 목록 위');
  assert.match(html, /b\.textContent=m\.subject\|\|/);
  assert.doesNotMatch(html, /className='snippet'/);
  assert.match(html, /height:max\(420px,calc\(100dvh - var\(--mail-top/);
  assert.match(html, /#list\{[^}]*overflow-y:auto/);
  assert.match(html, /@media\(max-width:860px\)\{#tabs\{display:none!important\}#accountPick\{display:block/);
});

test('공통 머리글: 계정 표시는 한 곳, 메뉴 줄도 하나, 공통 머리글이 링크를 지우지 않는다', async () => {
  const bar = mailHubBar('inbox');
  assert.equal((bar.match(/id="mhubMe"/g) || []).length, 1);
  assert.match(bar, /data-ekodi-page-account/);
  assert.match(bar, /data-ekodi-keep-links/);
  const admin = await mailAdminPage().text();
  assert.match(admin, /<nav class="tabs" role="tablist"[^>]* hidden>/);
  const contacts = read('my/contacts/index.html');
  for (const html of [await mailUserPage().text(), admin, contacts]) {
    assert.match(html, /<header class="mhub-head"><nav class="mhub"/);
    assert.match(html, /<main class="[^"]*mhub-page/);
    assert.equal((html.match(/<nav class="mhub"/g) || []).length, 1);
  }
  const labels = (h) => [...h.matchAll(/data-mhub="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels(contacts), labels(bar), '주소록 머리글 사본 = 공통 머리글');
});

test('Google 이 준 401/403 은 에코디 로그인 만료로 오해되지 않게 409 로 바꾼다', () => {
  assert.equal(mailReadStatus({ status: 401 }), 409);
  assert.equal(mailReadStatus({ status: 403 }), 409);
  assert.equal(mailReadStatus({ status: 429 }), 429);
  assert.equal(mailReadStatus({}), 502);
});

test('Gmail: 한 통이 실패해도 목록을 버리지 않고, 요청 한도(403 rateLimitExceeded)는 다시 시도한다', async () => {
  const original = globalThis.fetch;
  const reply = (status, data) => new Response(JSON.stringify(data), { status });
  let listCalls = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/messages?')) return (listCalls += 1) === 1 ? reply(403, { error: { message: 'x', errors: [{ reason: 'rateLimitExceeded' }] } }) : reply(200, { messages: [{ id: 'a' }, { id: 'gone' }] });
    if (u.includes('/gone')) return reply(404, { error: { message: 'Not Found' } });
    return reply(200, { id: 'a', payload: { headers: [{ name: 'Subject', value: 'ok' }] } });
  };
  try {
    const out = await listGoogleMailMessages('t');
    assert.deepEqual(out.messages.map((m) => m.subject), ['ok']);
    assert.equal(listCalls, 2);
    globalThis.fetch = async () => reply(403, { error: { message: 'x', errors: [{ reason: 'rateLimitExceeded' }] } });
    await assert.rejects(listGoogleMailMessages('t'), (e) => e.status === 429 && mailReadFailure(e).code === 'GMAIL_429');
    globalThis.fetch = async () => reply(403, { error: { message: 'x', errors: [{ reason: 'insufficientPermissions' }] } });
    await assert.rejects(listGoogleMailMessages('t'), (e) => e.status === 403);
  } finally { globalThis.fetch = original; }
});

test('주소록만 연결된 계정은 관리 화면에서 「메일 읽기 권한 필요」로 보인다', async () => {
  assert.match(await mailAdminPage().text(), /a\.connectionStatus==='connected'&&a\.readScope===false/);
  assert.match(read('mail-control.js'), /readScope:hasGoogleReadScope\(byId\.get\(a\.id\)\)/);
});

test('메일 관리(PC)는 안쪽 스크롤 대신 페이지 스크롤 — 아래가 잘리거나 스크롤 막대로 폭이 줄지 않는다', async () => {
  assert.match(await mailAdminPage().text(), /<div class="ma" data-ekodi-page-scroll>/);
  assert.match(read('shell/ui-surface-governor.js'), /!sidebar&&document\.querySelector\('\[data-ekodi-page-scroll\]'\)/);
});

test('EKODI-MAIL-HUB-FRAME-001: 세 화면의 머리글·바닥글이 같고 한 화면 틀을 쓴다', async () => {
  const foot = mailHubFooter();
  for (const word of ['개인정보처리방침', '이용약관', '환불정책', '문의', 'EKODI (에코디)']) assert.ok(foot.includes(word));
  const contacts = read('my/contacts/index.html');
  const plain = (h) => h.replace(/© \d{4}/g, '©');
  for (const html of [await mailUserPage().text(), await mailAdminPage().text(), contacts]) {
    assert.match(html, /<html lang="ko" data-mhub-frame/);
    assert.ok(plain(html).includes(plain(foot)));
    assert.equal((html.match(/<footer/g) || []).length, 1);
    assert.match(html, /mhub-scroll/);
  }
  const css = read('my/contacts/styles.css');
  const { MAIL_HUB_CSS } = await import('../mail-hub-ui.js');
  assert.ok(css.includes(MAIL_HUB_CSS), '주소록 스타일 사본 = 공통 머리글·바닥글 스타일');
  assert.match(MAIL_HUB_CSS, /height:100dvh!important[^}]*overflow:hidden!important/);
});

test('메일 관리 세부 항목은 탭으로 나뉜다(아래로 길게 이어지지 않는다)', async () => {
  const html = await mailAdminPage().text();
  for (const label of ['계정', '계정 등록', '연결 설정', 'AI 사용 승인']) assert.ok(html.includes(`label:'${label}'`));
});
