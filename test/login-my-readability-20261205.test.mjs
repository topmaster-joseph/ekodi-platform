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
  const glance = html.indexOf('/my/glance.css?v=20261205-glance-1');
  assert.ok(shell > 0 && glance > shell);
});

test('glance layer hides kicker labels and lead copy, never status lines or forms', () => {
  const css = read('my/glance.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /p\.eyebrow/);
  assert.match(css, /:is\(h1,h2,h3\):not\(\.recommendation-card h3\) \+ p:not\(\[class\]\)/);
  assert.doesNotMatch(css, /(profile-status|label|input|button|form)[^{]*\{display:none/);
  for (const id of ['intent', 'myHub', 'memberHome', 'money', 'workspaces', 'activity', 'platforms', 'account']) {
    assert.match(css, new RegExp(`#${id} h2::before\\{content:`));
  }
  assert.match(css, /#memberConsentManage::before\{content:/);
});

test('the seamless login card itself shows the 3 steps and folds the email form behind one button', () => {
  const html = read('auth-site/index.html');
  const signedOut = html.slice(html.indexOf('<div id="signedOut">'));
  assert.ok(signedOut.indexOf('class="card-flow"') < signedOut.indexOf('id="googleButtonHost"'));
  assert.match(html, /html:not\(\[data-seamless-sso="1"\]\) \.card-flow\{display:none\}/);
  assert.match(html, /\.ekodi-email-password\[hidden\],\.ekodi-email-toggle\[hidden\]\{display:none!important\}/);
  const email = read('auth-site/email-password.js');
  assert.match(email, /'✉ 이메일로 로그인 · 가입','ekodi-email-toggle'/);
  // Reset, verification and explicit email-mode links open the form straight away.
  assert.match(email, /openByDefault=resetOnly\|\|searchNow\.has\('ekodi_email_mode'\)\|\|searchNow\.has\('ekodi_email_action'\)/);
});

test('the greeting hero tops 홈, 내 서비스 and 내 활동 and marks the current tab', () => {
  const html = read('my/index.html');
  assert.match(html, /id="memberHero"[^>]*data-my-tab-section="home" data-my-tab-also="services activity"/);
  assert.match(html, /href="#platforms" data-hero-tab="services"/);
  assert.match(html, /href="#activity" data-hero-tab="activity"/);
  const app = read('my/app.js');
  assert.match(app, /section\.dataset\.myTabSection!==tab&&!tabAlso\(section\)\.includes\(tab\)/);
  assert.match(app, /\[data-member-only\][^\n]*tab!=='home'&&!tabAlso\(section\)\.includes\(tab\)/);
  assert.match(app, /\[data-hero-tab\][^\n]*aria-current','page'/);
  // Switching to those tabs keeps the hero in view instead of scrolling it away.
  assert.match(app, /tabAlso\(hero\)\.includes\(tab\)\)\{window\.scrollTo\(\{top:0/);
  // 내 정보 keeps its own top screen.
  assert.doesNotMatch(html, /data-my-tab-also="[^"]*account/);
});
