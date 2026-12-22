import './support-cloudflare-workers-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

// EKODI-MAIL-HUB-ACCESS-001 · EKODI-MAIL-HUB-UI-001 (2026-12-23)
// 소유자 결정: 메일함·메일 관리·주소록은 최고관리자 전용. 로그인 전에는 '최고관리자 전용' 안내 후 로그인.
// 메일함·주소록·휴대폰 알림·메일 관리는 같은 머리글(EKODI 업무함)로 오간다.
const { mailHubDenied, isMailHubSuperAdmin, mailHubSuperAdminOnly } = await import('../mail-hub-access.js');
const { mailHubSiteFeaturePath, mailReadFailure } = await import('../mail-control.js');
const { MAIL_HUB_LINKS, mailHubBar, MAIL_HUB_CSS } = await import('../mail-hub-ui.js');
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const owner = { email: 'joseph@ekodi.kr', emailVerified: true };
const member = { email: 'someone@example.com', emailVerified: true };

test('only the two super-admin accounts pass; members are refused; logged-out keeps the 401 path', () => {
  assert.equal(isMailHubSuperAdmin(owner, {}), true);
  assert.equal(isMailHubSuperAdmin({ email: 'TopMaster.Joseph@gmail.com', emailVerified: true }, {}), true);
  assert.equal(isMailHubSuperAdmin({ email: 'joseph@ekodi.kr', emailVerified: false }, {}), false);
  assert.equal(mailHubDenied(member, {}), true);
  assert.equal(mailHubDenied(owner, {}), false);
  assert.equal(mailHubDenied(null, {}), false);
});

test('MAIL_HUB_ACCESS=members reopens the hub (rollback switch)', () => {
  assert.equal(mailHubSuperAdminOnly({}), true);
  assert.equal(mailHubSuperAdminOnly({ MAIL_HUB_ACCESS: 'members' }), false);
  assert.equal(mailHubDenied(member, { MAIL_HUB_ACCESS: 'members' }), false);
});

test('site features (newsletter send, e-documents, account list) stay on their own per-account checks', () => {
  assert.equal(mailHubSiteFeaturePath('GET', '/api/mail/control/accounts'), true);
  assert.equal(mailHubSiteFeaturePath('POST', '/api/mail/control/accounts/12/send'), true);
  assert.equal(mailHubSiteFeaturePath('POST', '/api/mail/control/documents/x'), true);
  assert.equal(mailHubSiteFeaturePath('GET', '/api/mail/control/oauth/google/callback'), true);
  // 메일함 읽기·계정 연결·관리는 잠긴다.
  assert.equal(mailHubSiteFeaturePath('GET', '/api/mail/control/accounts/12/messages'), false);
  assert.equal(mailHubSiteFeaturePath('GET', '/api/mail/control/accounts/12/messages/abc'), false);
  assert.equal(mailHubSiteFeaturePath('POST', '/api/mail/control/accounts'), false);
  assert.equal(mailHubSiteFeaturePath('POST', '/api/mail/control/accounts/12/oauth/start'), false);
  const control = read('mail-control.js');
  assert.match(control, /if\(!mailHubSiteFeaturePath\(request\.method,url\.pathname\)\)\{const actor=await mailActor\(request,env\);if\(mailHubDenied\(actor,env\)\)return json\(\{error:MAIL_HUB_DENIED_MESSAGE,code:MAIL_HUB_DENIED_CODE\},403,request\)\}/);
  assert.match(control, /\/hub-access`&&request\.method==='GET'/);
  assert.match(read('ekodi-contacts.js'), /if \(mailHubDenied\(actor, env\)\) return json\(\{ error: MAIL_HUB_DENIED_MESSAGE, code: MAIL_HUB_DENIED_CODE \}, 403\);/);
});

test('mail read failures explain the cause instead of a bare "could not load"', () => {
  assert.match(mailReadFailure({ status: 401 }).error, /권한 다시 연결/);
  assert.equal(mailReadFailure({ status: 403 }).code, 'GMAIL_403');
  assert.match(mailReadFailure({ status: 429 }).error, /잠시|1~2분/);
  assert.match(mailReadFailure({ status: 500 }).error, /\(GMAIL_500\)/);
});

test('one shared header on inbox, mail admin and contacts, in the mail-admin palette', async () => {
  assert.deepEqual(MAIL_HUB_LINKS.map((l) => l.href), ['/mail/', '/mail/contacts/', '/mail/admin#setup', '/mail/admin#accounts']);
  assert.match(mailHubBar('inbox'), /data-mhub="inbox" aria-current="page">메일함</);
  const { mailUserPage } = await import('../mail-user-page.js');
  const { mailAdminPage } = await import('../mail-admin-page.js');
  const inbox = await mailUserPage().text();
  const admin = await mailAdminPage().text();
  for (const html of [inbox, admin]) {
    assert.match(html, /<nav class="mhub"/);
    assert.match(html, /mhubGate\('login',mhubLoginUrl\('mail'\)\)/);
    assert.match(html, /mhubGate\('denied',mhubLoginUrl\('mail',true\)\)/);
    assert.doesNotMatch(html, /if\(!data\.session\)\{location\.replace\(/);
    assert.match(html, /최고관리자 전용 페이지입니다/);
  }
  assert.match(inbox, /background:#f3f6fb!important/);
  assert.doesNotMatch(inbox, /var\(--ekodi-ui-/);
  const contactsHtml = read('my/contacts/index.html');
  const contactsCss = read('my/contacts/styles.css');
  assert.match(contactsHtml, /<nav class="mhub"[^>]*data-mhub-active="contacts"/);
  assert.ok(contactsCss.includes(MAIL_HUB_CSS), 'contacts styles.css must carry the same MAIL_HUB_CSS');
  assert.match(read('my/contacts/app.js'), /최고관리자 전용 페이지입니다/);
  const router = read('platform-router-entry-worker.js');
  // 배포 경로 검증(x-ekodi-shell: v2, mail-hub)을 지키려고 메일함은 원래 셸을 유지하고 CSS로 밝은 화면을 고정한다.
  assert.match(router, /injectEkodiShell\(mailUserPage\(\),'mail'\)/);
  assert.match(inbox, /html\[data-ekodi-service="mail"\]\[lang\] body[^{]*\{background:#f3f6fb!important/);
  // 배포 후 경로 검증 문구(deploy/manifests/shared-site.worker.json)를 지킨다.
  assert.match(admin, /EKODI Mail Admin/);
  assert.match(inbox, /EKODI Mail/);
  assert.match(inbox, /권한 있는 메일 계정을 불러오는 중입니다\./);
});

test('inline scripts of both mail pages still parse', async () => {
  const { mailUserPage } = await import('../mail-user-page.js');
  const { mailAdminPage } = await import('../mail-admin-page.js');
  const dir = mkdtempSync(tmpdir() + '/mailhub-');
  for (const [i, res] of [mailUserPage(), mailAdminPage()].entries()) {
    const html = await res.text();
    for (const [j, m] of [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/src=/.test(m[1]) && m[2].trim()).entries()) {
      const file = `${dir}/p${i}s${j}.mjs`;
      writeFileSync(file, m[2]);
      const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    }
  }
});

// EKODI-MAIL-HUB-CONTACTS-PATH-001 · EKODI-MAIL-SUBDOMAIN-RETIRE-001 (2026-12-23)
test('contacts live under ekodi.kr/mail/contacts/; the old /my/contacts/ address moves there with its query', async () => {
  const { default: platformEntry } = await import('../platform-router-entry-worker.js');
  const moved = await platformEntry.fetch(new Request('https://ekodi.kr/my/contacts/?google=connected'), { ENVIRONMENT: 'test' }, {});
  assert.equal(moved.status, 308);
  assert.equal(moved.headers.get('location'), 'https://ekodi.kr/mail/contacts/?google=connected');
  let seen = '';
  const env = { ENVIRONMENT: 'test', MY: { fetch: async (req) => { seen = new URL(req.url).pathname; return new Response('<!doctype html>주소록', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }); } } };
  const page = await platformEntry.fetch(new Request('https://ekodi.kr/mail/contacts/'), env, {});
  assert.equal(page.status, 200);
  assert.equal(seen, '/my/contacts/');
  assert.equal(page.headers.get('x-ekodi-route'), 'mail-contacts');
  assert.match(await page.text(), /주소록/);
  assert.equal(MAIL_HUB_LINKS.find((l) => l.key === 'contacts').href, '/mail/contacts/');
  assert.match(read('my/contacts/index.html'), /href="\/mail\/contacts\/" target="_top" data-mhub="contacts" aria-current="page"/);
  for (const file of ['ekodi-contacts.js', 'ekodi-user-command.js', 'mail-control.js', 'admin-module-workbench.js']) assert.doesNotMatch(read(file), /ekodi\.kr\/my\/contacts|'\/my\/contacts\/[#']/, file);
});
