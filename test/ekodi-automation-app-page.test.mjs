import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const decode=s=>s.replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');

test('EKODI-AUTOMATION-APP-001: the manifest asks only for read permissions and no webhook',()=>{
  const html=read('ai-control/automation-app.html');
  const m=JSON.parse(decode(html.match(/name="manifest" value="([^"]+)"/)[1]));
  assert.ok(Object.values(m.default_permissions).every(v=>v==='read'));
  assert.equal(m.public,false);assert.equal(m.hook_attributes.active,false);
  assert.equal(m.redirect_url,'https://ekodi.kr/ai/automation-app/');
  assert.match(html,/action="https:\/\/github\.com\/settings\/apps\/new\?state=ekodi-automation-reader"/);
});

test('only the setup page may post a form to github.com',()=>{
  const w=read('ai-control-worker.js');
  assert.match(w,/url\.pathname==='\/automation-app\/'\)\{const r=await statsAsset\(request,env,'automation-app'[\s\S]{0,200}"form-action 'self' https:\/\/github\.com"/);
  assert.equal((w.match(/https:\/\/github\.com"/g)||[]).length,1);
});

test('the returned one-time code is shown only for our state and removed from the address bar',()=>{
  const js=read('ai-control/automation-app.js');
  assert.match(js,/params\.get\('state'\)==='ekodi-automation-reader'/);
  assert.match(js,/textContent=code/);assert.match(js,/history\.replaceState/);
});
