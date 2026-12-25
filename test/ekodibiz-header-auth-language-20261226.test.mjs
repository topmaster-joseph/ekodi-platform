import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ekodiBizHeaderHtml} from '../ekodibiz-refund-policy-page.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('every EKODIBIZ header uses the one shared EKODI login module, with a working link before scripts run',async()=>{
  const home=await read('ekodibiz/index.html');
  for(const html of [home,ekodiBizHeaderHtml()]){
    assert.match(html,/<header class="topbar"[^>]*data-ekodi-auth-header="native"/);
    assert.match(html,/data-ekodi-unified-auth="v1"><a class="ekodi-unified-auth__link" href="[^"]*\/auth\/\?site=/);
    assert.match(html,/shell\/unified-user-auth\.js" defer/);
  }
  const auth=await read('shell/unified-user-auth.js');
  assert.match(auth,/header\[data-ekodi-auth-header="native"\]/);
  assert.match(auth,/homepage:'space'/);
});

test('home offers exactly KO and EN, reflects the current language and keeps logout reachable',async()=>{
  const [home,js,worker]=await Promise.all(['ekodibiz/index.html','ekodibiz/site.js','ekodibiz-worker.js'].map(read));
  assert.deepEqual([...home.matchAll(/data-biz-locale="([^"]+)"/g)].map(m=>m[1]),['ko-KR','en']);
  assert.match(js,/setAttribute\('aria-pressed',String\(el\.dataset\.bizLocale===locale\)\)/);
  assert.match(js,/applyLocale\(\{persist:true,announce:true\}\)/);
  // Logout must reach the identity provider so the session is revoked, not only hidden.
  // The payment adapter is the deployed entry point and sets the final header, so both must agree.
  const adapter=await read('ekodibiz-payment-architecture.js');
  for(const source of [worker,adapter])assert.match(source,/connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co;/);
});
