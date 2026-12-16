import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('print-studio/index.html'),tabs=read('print-studio/admin-order-tabs.js'),lib=read('print-studio/design-library.js'),orders=read('print-studio/orders.js');

test('super-admin print order area has the eight requested tabs, hidden by default',()=>{
  assert.match(html,/<section class="admin-print-order" id="adminPrintOrder" hidden/);
  const order=[...html.matchAll(/data-admin-print-tab="([a-z]+)"[^>]*>([^<]+)</g)].map(m=>m[2]);
  assert.deepEqual(order,['명함','현수막','전단지·초대장','포스터','스티커','리플릿·책자','기타 인쇄물','주문 및 견적 현황']);
  assert.ok(html.indexOf('id="adminPrintOrder"')<html.indexOf('class="hero"'),'tabs sit at the top of the first screen');
  assert.match(html,/<script defer src="\/print\/admin-order-tabs.js"><\/script>/);
  for(const step of ['시안 등록','파일 검수','견적 요청','견적 수신','견적 승인','결제 확인','업체 발주','제작','배송','수령 완료'])assert.ok(html.includes('<li>'+step+'</li>'),step);
});

test('tabs mount only after the server confirms is_platform_admin and only on /print/',()=>{
  assert.match(tabs,/\/rest\/v1\/rpc\/is_platform_admin/);
  assert.ok(tabs.includes('(await r.json())===true'));
  assert.match(tabs,/path!=='\/print\/'\|\|document\.body\.dataset\.printView/);
  assert.ok(!/@ekodi\.kr|gmail\.com/.test(tabs),'no client-side email allowlist');
  assert.match(tabs,/location\.reload\(\)/,'logout or account switch drops the admin view');
  for(const id of ['printDesignLibrary','ownerPrintWorkspace','managerActivationPanel','operatorPanel','orderPanel'])assert.ok(tabs.includes("'"+id+"'"),id);
});

test('saved designs show a verified preview and past requests can be reordered',()=>{
  assert.match(html,/id="printDesignPreview" hidden/);
  assert.match(lib,/async function preview\(\)\{clearPreview\(\);/);
  assert.match(lib,/const blob=await download\(row,a\);if\(!same\(a,g\)/,'preview reuses hash-verified download');
  assert.match(lib,/URL\.revokeObjectURL\(previewUrl\)/);
  assert.match(orders,/같은 사양으로 재주문 요청/);
  assert.match(orders,/open\(\{kind:item\.product_key,format:item\.format_label,quantity:item\.quantity/);
});

test('christmas outreach exposes print shortcuts only to verified super admins',()=>{
  const page=read('mission-christmas-2026-page.js'),client=read('space/ekodimission-christmas-2026.js');
  assert.match(page,/data-christmas-print-admin hidden/);
  assert.match(page,/https:\/\/ekodi\.kr\/print\/#print-banners/);
  assert.match(client,/\[data-christmas-print-admin\]/);
  assert.match(client,/rpc\/is_platform_admin/);
  assert.match(client,/box\.hidden=!ok/);
});
