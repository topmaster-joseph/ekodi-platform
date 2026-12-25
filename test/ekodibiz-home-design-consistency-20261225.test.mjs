import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=p=>fs.readFileSync(new URL('../ekodibiz/'+p,import.meta.url),'utf8');
const html=read('index.html'),css=read('style.css'),site=read('site.js');
const TEXT=vm.runInNewContext(site.slice(site.indexOf('const TEXT='),site.indexOf('const SUPPORTED'))+'\nTEXT;');

test('every service entry uses the shared card; numbered areas come first and run 01-08',()=>{
  const cards=html.split('id="businessCards">')[1].split('</div>')[0];
  assert.deepEqual([...cards.matchAll(/<b>(\d\d)<\/b>/g)].map(m=>m[1]),['01','02','03','04','05','06','07','08']);
  assert.deepEqual([...cards.matchAll(/data-service="([^"]+)"/g)].map(m=>m[1]),['homepage','print']);
  assert.ok(cards.indexOf('data-business="marketing"')<cards.indexOf('data-service="homepage"'));
  assert.doesNotMatch(html,/card-studio-entry/);
});

test('all visible copy is translated: every key exists in Korean and English, menus in all six locales',()=>{
  const keys=[...html.matchAll(/data-i18n(?:-html|-aria)?="([^"]+)"/g)].map(m=>m[1]);
  for(const key of keys)for(const locale of ['ko-KR','en'])assert.ok(TEXT[locale][key],locale+':'+key);
  for(const locale of Object.keys(TEXT))for(const key of ['navAgency','navUniversity','heroAgency','serviceTag','businessPrint','businessPrintSummary'])assert.ok(TEXT[locale][key],locale+':'+key);
  assert.match(site,/\{\.\.\.TEXT\.en,/);
});

test('static merchant disclosure and its Korean dictionary say the same thing',()=>{
  for(const [key,value] of Object.entries(TEXT['ko-KR']))if(key.startsWith('merchant'))assert.ok(html.includes(value),key);
});

test('site-owned text never drops below 12px',()=>{
  for(const [,size] of css.matchAll(/font-size:(?:clamp\()?([\d.]+)px/g))assert.ok(Number(size)>=12,size+'px');
});
