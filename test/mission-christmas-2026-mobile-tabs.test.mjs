import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Christmas overview precedes four unique progressive tabs and preserves application form',()=>{
 const activities=[{activity_key:'261225-christmas-open-table',title:'식탁',summary:'<script>',starts_at:'2099-12-25T06:00:00Z',capacity:50,remaining:50,registration_open:true},{activity_key:'261218-christmas-outreach-am',title:'홍보',starts_at:'2099-12-18T01:00:00Z',capacity:5,remaining:5,registration_open:true},{activity_key:'261225-christmas-cooperation',title:'협력',starts_at:'2099-12-25T06:00:00Z',registration_open:true}];
 const html=renderMissionChristmas2026({activities});
 assert.ok(html.indexOf('christmas-overview')<html.indexOf('data-christmas-tabs'));
 for(const id of ['event-guide','outreach','cooperation']){assert.equal(html.split('data-christmas-tab="'+id+'"').length,2);assert.equal(html.split('id="'+id+'" data-christmas-panel').length,2);}
 // 2026-12-12 owner: 신청·내 현황 has no tab (the hero buttons open it); its panel stays mounted.
 assert.equal(html.split('data-christmas-tab="apply"').length,1);assert.equal(html.split('id="apply" data-christmas-panel').length,2);
 assert.match(html,/data-christmas-form/);assert.match(html,/data-christmas-partner/);assert.match(html,/data-christmas-my/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/data-christmas-panel hidden/);
});
test('tab enhancement maintains mounted panels, keyboard navigation and history',()=>{const js=read('space/ekodimission-christmas-2026.js');assert.match(js,/p.hidden=p.id!==target/);assert.match(js,/const loose=!tabs\.some/);assert.match(js,/aria-selected/);assert.match(js,/ArrowRight/);assert.match(js,/popstate/);assert.match(js,/history.pushState/);assert.match(js,/const endpoint='\/mission\/api\/christmas\/2026\/applications'/);});
test('mobile styles remain Christmas/mission scoped; the long admin navigation becomes one row of tab buttons',()=>{const css=read('space/ekodimission.css');const admin=read('workspace-admin-page.js');assert.match(css,/\.christmas-page \[data-christmas-panel\]\[hidden\]/);assert.match(css,/\.christmas-tabs\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  // 2026-12-10 ADMIN-MOBILE-TABS-001 (소유자 지시): 모든 사이트 관리자 메뉴를 휴대폰에서 허용된 메뉴만 가로 탭 버튼으로.
  assert.match(admin,/document\.documentElement\.dataset\.ekodiAdminMobileTabs='true'/);
  assert.match(admin,/html\[data-ekodi-admin-mobile-tabs="true"\] \.sidebar #adminNav\{display:flex!important;flex-wrap:wrap!important/,'2026-12-12: 탭 버튼이 모두 화면 안에 줄바꿈되어 보임');
  assert.match(admin,/\.sidebar \.sidebar-footer\{position:fixed!important;top:calc\(env\(safe-area-inset-top,0px\) \+ 9px\)!important;right:10px!important/,'사용자 화면·로그아웃은 헤더 오른쪽');
  assert.match(admin,/:is\(\.admin-nav-accordion-toggle,\.church-admin-nav-heading,\.church-admin-nav-unavailable,\.admin-nav-subitems-label\)\{display:none!important\}/);
  assert.doesNotMatch(admin,/compactMission|MISSION_MOBILE_NAV_CSS/);});
