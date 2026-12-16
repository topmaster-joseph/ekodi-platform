import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('My EKODI shared profile page is private, person-scoped and RPC-only (constitution 3A-3)',async()=>{
  const html=await read('my/profile/index.html');
  assert.match(html,/noindex,nofollow,noarchive/);
  assert.match(html,/에코디 통합 로그인은 에코디 ID만 사용합니다/);
  assert.match(html,/저장만으로는 어느 사이트에도 제공되지 않습니다/);
  for(const k of ['name','phone','birth_date','address','region','occupation','company'])assert.ok(html.includes('name="'+k+'"'),k);
  const js=await read('my/profile/app.js');
  for(const fn of ['ekodi_profile_me','ekodi_profile_save','ekodi_profile_consent'])assert.ok(js.includes("'"+fn+"'"),fn);
  assert.doesNotMatch(js,/\.from\(/,'never reads tables directly');
  assert.match(js,/p_fields:\[\],p_notice_version:null/,'withdrawal clears every field for the site');
  assert.match(js,/https:\/\/ekodi\.kr\/auth\/\?site=my/);
});

test('My EKODI account section and the mnubiz member space link to the shared profile manager',async()=>{
  assert.match(await read('my/index.html'),/href="\/my\/profile\/"/);
  assert.match(await read('mnubiz-members-page.js'),/href="\/my\/profile\/"/);
  assert.match(await read('.github/workflows/deploy-my.yml'),/node --check my\/profile\/app\.js/);
});
