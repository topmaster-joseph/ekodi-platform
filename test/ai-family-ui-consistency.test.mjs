import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('EKODI-AI-ACCOUNT-001: /ai, /ai/stats and /ai/interpreter share one login indicator',()=>{
  for(const page of ['commons','stats','interpreter'])assert.match(read(`ai-control/${page}.html`),/\/ai\/api\/ui\/account\.css\?v=/,page);
  assert.match(read('ai-control/commons.js'),/renderAccount\(\$\('sessionBar'\)/);
  assert.match(read('ai-control/interpreter.js'),/renderAccount\(\$\('aiAccount'\)/);
  assert.match(read('ai-control/stats.js'),/bootAccount\(document\.getElementById\('aiAccount'\)\)/);
  for(const page of ['stats','interpreter'])assert.match(read(`ai-control/${page}.html`),/class="[^"]*ai-subtop[^"]*"[\s\S]*id="aiAccount"/,page);
  const account=read('ai-control/account.js');
  assert.match(account,/로그아웃/);assert.match(account,/href='\/my\/'/);assert.match(account,/signOut\(\)/);
  const worker=read('ai-control-worker.js');
  assert.match(worker,/'\/api\/ui\/account\.js'\)return statsAsset/);assert.match(worker,/'\/api\/ui\/account\.css'\)return statsAsset/);
});

test('/ai/stats uses the 모두의 AI green palette, not the old blue',()=>{
  const css=read('ai-control/stats.css');
  for(const blue of ['#2563eb','#1d4ed8','#3730a3','#e0e7ff'])assert.ok(!css.includes(blue),blue);
});

test('EKODI-FOOTER-CONTRAST-002: a transparent footer is measured against the page behind it',()=>{
  const src=read('shell/user-ui-footer.js');
  assert.match(src,/function effectiveBackground\(node\)/);
  assert.match(src,/const bg=effectiveBackground\(footer\);/);
});

test('EKODI-SUPPORT-CHROME-001: /support pages render on the light public surface',()=>{
  const worker=read('support-worker.js');
  assert.equal((worker.match(/injectEkodiShell\(withHeaders\(response,env\),'support','public'\)/g)||[]).length,2);
  assert.match(read('support/account.css'),/html\[data-ekodi-user-ui\] \.wrap>\.ekodi-account\{display:none!important\}/);
});

test('EKODI-SUPPORT-CHROME-002: the /support hero is not adopted as the shared header',()=>{
  assert.match(read('support/index.html'),/<header class="hero" data-ekodi-user-header="off">/);
  assert.match(read('shell/user-ui-header.js'),/node\.dataset\.ekodiUserHeader==='off'/);
});

test('login prompt stays hidden for signed-in users and the chip shows the registered name',()=>{
  assert.match(read('ai-control/interpreter.css'),/\.login-link\[hidden\]/);
  const account=read('ai-control/account.js');
  assert.match(account,/functions\/v1\/profile-api\/me/);assert.match(account,/display_name/);
});

test('EKODI-HEADER-OPTOUT-001: an opted-out <header> is never adopted server- or client-side',()=>{
  assert.match(read('ekodi-shell-injector.js'),/getAttribute\('data-ekodi-user-header'\)\|\|''\)\.toLowerCase\(\)==='off'\)return;/);
  assert.match(read('shell/unified-user-auth.js'),/header\.dataset\.ekodiUserHeader==='off'/);
});
