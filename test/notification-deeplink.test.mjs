import './support-cloudflare-workers-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 2026-12-21: 휴대폰 알림을 누르면 내용 대신 ekodi.kr 첫 화면이 열리던 문제의 회귀 방지.
const { noticeTargetPath } = await import('../operator-notify.js');
const { buildMailPush } = await import('../mail-push-watch.js');

test('operator notice keeps path, query and hash; never falls back to the homepage', () => {
  assert.equal(noticeTargetPath('https://ekodi.kr/cgma/admin?x=1#documents'), '/cgma/admin?x=1#documents');
  assert.equal(noticeTargetPath(''), '/admin/control');
  assert.equal(noticeTargetPath(null), '/admin/control');
});

test('mail push opens the mailbox, not the homepage', () => {
  const p = buildMailPush({ id: 3, email_address: 'a@b.kr' }, [{ id: 'm1', from: 'x@y.kr', subject: 's' }]);
  assert.equal(p.targetPath, '/mail/?account=3&message=m1');
  assert.ok(!p.targetPath.startsWith('/?'));
});

test('mail page opens the requested message and the service worker keeps the hash', () => {
  const page = readFileSync(new URL('../mail-user-page.js', import.meta.url), 'utf8');
  assert.match(page, /get\('message'\)/);
  assert.match(page, /await openMail\(requested,requestedMessage/);
  const sw = readFileSync(new URL('../notifications/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /url\.pathname\+url\.search\+url\.hash/);
});

test('mail page inline module script parses (literal newline once broke the whole mailbox)', async () => {
  const { mailUserPage } = await import('../mail-user-page.js');
  const res = mailUserPage();
  const html = typeof res === 'string' ? res : await res.text();
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/src=/.test(m[1]) && m[2].trim());
  assert.ok(scripts.length >= 1);
  const { spawnSync } = await import('node:child_process');
  const { writeFileSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(tmpdir() + '/mailpage-');
  scripts.forEach((m, i) => {
    const file = `${dir}/s${i}.${/module/.test(m[1]) ? 'mjs' : 'js'}`;
    writeFileSync(file, m[2]);
    const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  });
});

test('mail page fits a phone screen and follows the platform theme', async () => {
  const { mailUserPage } = await import('../mail-user-page.js');
  const res = mailUserPage();
  const html = typeof res === 'string' ? res : await res.text();
  // 2026-12-22: 휴대폰에서 1060px로 넓어져 축소되고, 다크 테마에서 탭·제목이 흰 바탕 흰 글씨로 사라지던 문제.
  assert.match(html, /grid-template-columns:minmax\(260px,360px\) minmax\(0,1fr\)/);
  assert.match(html, /grid-template-columns:minmax\(0,1fr\)/);
  assert.match(html, /main\.app>section\.panel[^{]*\{margin:0/);
  // 2026-12-23: 메일 관리 화면과 같은 밝은 남색 팔레트로 통일(공통 업무함 머리글).
  assert.match(html, /#tabs \.tab\{[^}]*color:#172033/);
  assert.match(html, /<nav class="mhub"[^>]*data-mhub-active="inbox"/);
  assert.doesNotMatch(html, /\.panel\{background:#fff/);
  // 2026-12-23: 휴대폰은 스크롤 대신 목록 ↔ 내용 화면 전환.
  assert.match(html, /main\.app\[data-view=detail\] \.list-panel\{display:none/);
});
