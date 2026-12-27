import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const home=read('../education/index.html');
const tabs=read('../education/edu-role-tabs.js');
const style=read('../education/edu-role-tabs.css');
const app=read('../education/app.js');

test('education homepage ships default-hidden role surface and tab assets',()=>{
  assert.match(home,/data-edu-view="pending"/);
  assert.match(home,/edu-role-tabs\.css/);
  assert.match(home,/edu-role-tabs\.js/);
  assert.match(style,/data-edu-view="pending"/);
  assert.match(style,/\[data-edu-panel\]\[hidden\]/);
});
test('member dashboard is hidden for guests and available for authenticated session',()=>{
  assert.match(tabs,/authenticated\?'mine':'explore'/);
  assert.match(tabs,/!\['mine'\]\.includes/);
  assert.match(tabs,/authenticated=Boolean\(event\.detail\?\.authenticated\)/);
  assert.match(app,/EKODI_EDU_SESSION=\{authenticated:Boolean\(enabled&&session\)/);
});
test('education tabs preserve existing routes and avoid role-based API privilege changes',()=>{
  for(const tab of ['mine','explore','courses','community','support'])assert.ok(tabs.includes("'"+tab+"'"));
  assert.match(tabs,/setAttribute\('aria-pressed'/);
  assert.match(tabs,/hashchange/);
  assert.match(home,/href="\/edu\/admission\/"/);
  assert.match(home,/href="\/edu\/study\/"/);
});

test('auth-dependent dashboard is not rendered before verified session',()=>{
  assert.match(app,/if\(area==='home'&&!session\)/);
  assert.match(app,/try\{await refreshSession\(\)\}/);
  assert.match(app,/else\{renderIdentity\(\);renderAll\(\)\}/);
  assert.match(tabs,/guestSummary.hidden=authenticated/);
  assert.match(tabs,/addEventListener\('load'/);
});

test('every home section belongs to a tab, the tab row sticks under the visible header, and clicks land on the content',()=>{
  assert.match(tabs,/\['link','교육·학습 연계'\]/);
  assert.match(tabs,/link:\['#education-learning-bridge'\]/,'bridge no longer shows on every tab');
  assert.match(style,/\.edu-tabs\{[^}]*position:sticky;top:var\(--edu-tabs-top,0px\)/);
  assert.match(tabs,/--edu-tabs-top/);
  assert.match(tabs,/r\.height>0/,'hidden zero-height fallback header is ignored');
  assert.match(tabs,/headerOffset\(\)-nav\.offsetHeight/,'scroll target sits right below the sticky tabs');
  assert.match(tabs,/prefers-reduced-motion/);
  assert.match(home,/edu-role-tabs\.js\?v=20261228-1/);
});
