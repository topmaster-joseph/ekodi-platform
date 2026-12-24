// READABILITY-20261205 (owner request): login and My EKODI keep text to a minimum and show
// steps, icons and tabs so a person sees the whole flow at a glance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('login page explains itself with a 3-step icon flow instead of paragraphs', () => {
  const html = read('auth-site/index.html');
  const intro = html.slice(html.indexOf('<section class="intro">'), html.indexOf('</section>', html.indexOf('<section class="intro">')));
  assert.equal((intro.match(/<li>/g) || []).length, 3);
  for (const label of ['로그인 수단 선택', '하나의 에코디 ID', '보던 화면으로']) assert.ok(intro.includes(label));
  assert.doesNotMatch(intro, /<p>/, 'no explanatory paragraph in the intro');
  assert.match(html, /\.principles,#signedOutCopy\{display:none!important\}/);
  // The seamless single-sign-on mode still hides the intro entirely.
  assert.ok(html.includes('html[data-seamless-sso="1"] .intro,'));
});

test('My EKODI loads the glance layer after the shell styles', () => {
  const html = read('my/index.html');
  const shell = html.indexOf('/my/hub-shell.css?v=');
  const glance = html.indexOf('/my/glance.css?v=20261206-dedupe-1');
  assert.ok(shell > 0 && glance > shell);
});

test('glance layer hides kicker labels and lead copy, never status lines or forms', () => {
  const css = read('my/glance.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /p\.eyebrow/);
  assert.match(css, /:is\(h1,h2,h3\):not\(\.recommendation-card h3\) \+ p:not\(\[class\]\)/);
  assert.doesNotMatch(css, /(profile-status|(?<![\w-])(label|input|button|form)(?![\w-]))[^{]*\{display:none/);
  for (const id of ['intent', 'myHub', 'memberHome', 'money', 'workspaces', 'activity', 'platforms', 'account']) {
    assert.match(css, new RegExp(`#${id} h2::before\\{content:`));
  }
  assert.match(css, /#memberConsentManage::before\{content:/);
});

test('the seamless login card opens on the login methods and folds the email form behind one button', () => {
  const html = read('auth-site/index.html');
  const signedOut = html.slice(html.indexOf('<div id="signedOut">'));
  // Owner request 2026-12-24: the 3-step strip is gone; the first thing in the card is the method list.
  assert.doesNotMatch(html, /card-flow|에코디 ID 하나/);
  assert.match(signedOut, /^<div id="signedOut">\s*<div id="googleButtonHost"/);
  assert.match(html, /\.ekodi-email-password\[hidden\],\.ekodi-email-toggle\[hidden\]\{display:none!important\}/);
  const email = read('auth-site/email-password.js');
  assert.match(email, /'✉ 이메일로 로그인 · 가입','ekodi-email-toggle'/);
  // Reset, verification and explicit email-mode links open the form straight away.
  assert.match(email, /openByDefault=resetOnly\|\|searchNow\.has\('ekodi_email_mode'\)\|\|searchNow\.has\('ekodi_email_action'\)/);
});

test('the greeting hero tops 홈, 내 서비스 and 내 활동 and marks the current tab', () => {
  const html = read('my/index.html');
  assert.match(html, /id="memberHero"[^>]*data-my-tab-section="home" data-my-tab-also="services activity"/);
  // 내 서비스·내 활동 live in the header tab bar only (MY-DEDUPE-20261206).
  const hero = html.slice(html.indexOf('id="memberHero"'), html.indexOf('</section>', html.indexOf('id="memberHero"')));
  assert.doesNotMatch(hero, /href="#platforms"|href="#activity"/);
  const app = read('my/app.js');
  assert.match(app, /section\.dataset\.myTabSection!==tab&&!tabAlso\(section\)\.includes\(tab\)/);
  assert.match(app, /\[data-member-only\][^\n]*tab!=='home'&&!tabAlso\(section\)\.includes\(tab\)/);
  // Switching to those tabs keeps the hero in view instead of scrolling it away.
  assert.match(app, /tabAlso\(hero\)\.includes\(tab\)\)\{window\.scrollTo\(\{top:0/);
  // 내 정보 keeps its own top screen.
  assert.doesNotMatch(html, /data-my-tab-also="[^"]*account/);
});

test('My EKODI shows no duplicated menus, developer ids or broken Korean (MY-DEDUPE-20261206)', () => {
  const css = read('my/glance.css');
  assert.match(css, /\.my-footer-inner > nav,\s*body\[data-ekodi-ui="USER"\] \.my-footer-note\{display:none!important\}/);
  assert.match(css, /#workspaceList \.platform-admin-workspace ~ \.empty p\{display:none\}/);
  const app = read('my/app.js');
  assert.match(app, /action=active\?'사용 중':'이 공간 열기'/);
  assert.doesNotMatch(app, /'\?\?[ ?]*\?\?'/, 'no mojibake placeholders left in UI strings');
  assert.match(app, /참여 중인 공간이 아직 없습니다/);
  const intent = read('my/intent-navigator.js');
  assert.doesNotMatch(intent, />INTENT PLAN|<small>CAPABILITIES</);
  assert.match(intent, /<small>추천 결과<\/small>/);
  const html = read('my/index.html');
  assert.match(html, /\/my\/intent-navigator\.js\?v=20261206-dedupe-v1/);
});

test('a signed-in member is never labelled Guest and the card speaks plain Korean (MY-MEMBERSHIP-20261206)', () => {
  const src = read('my/membership-summary.js');
  const start = src.indexOf('if (response.status === 401) {');
  const on401 = src.slice(start, src.indexOf('if (!response.ok)', start));
  assert.doesNotMatch(on401, /renderGuest\(\)/);
  assert.match(on401, /renderPortfolio\(null, \{ degraded: true \}\)/);
  assert.doesNotMatch(src, /UNIVERSAL MEMBERSHIP|Google 인증 하나로/);
  assert.match(read('my/index.html'), /\/my\/membership-summary\.js\?v=20261206-entitlement-ko-1/);
});

test('AI entitlement card shows Korean labels without repeating 개인 (MY-ENTITLEMENT-KO-20261206)', () => {
  const src = read('my/membership-summary.js');
  assert.doesNotMatch(src, /EKODI AI ENTITLEMENT/);
  assert.match(src, /subject\.type === 'person' \? '개인' : `\$\{subject\.name\} · 기관·단체`/);
  assert.match(src, /owner:'소유자'/);
  assert.doesNotMatch(src, /esc\(selected\.role \|\| 'member'\)/);
});
