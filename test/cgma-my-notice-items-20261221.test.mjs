// 2026-12-21 회장 안내문: 정회원 마이페이지에서 정관 · 수입·지출 · 예산안 · 회의 결과를 모두 바로 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const src = readFileSync(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const slice = src.slice(src.indexOf('const MY_GROUP='), src.indexOf('const NEWSLETTER='));
const run = now => runInNewContext(slice.replace('function budgetYear(now=new Date())', 'function budgetYear(now=NOW)') + '\n;({MY_GROUP,budgetYear})', { NOW: now });

test('안내문의 네 가지(정관·수입지출·예산안·회의 결과)가 마이페이지 버튼에 모두 있다 — 2026-12-23 회장 지시 순서', () => {
  const { MY_GROUP } = run(new Date('2026-12-21T12:00:00Z'));
  // 2026-12-23(02:03) 회장 지시: 회원상태 · 회원공지 · 정관 · 예산안(총괄표와 예산안 통합) · 회의록 · 소식지(설정+목록) · 자료실.
  assert.deepEqual([...MY_GROUP.items].map(i => i.label), ['회원상태', '회원공지', '정관', '예산안', '회의록', '소식지', '자료실']);
  assert.deepEqual([...MY_GROUP.items].map(i => i.key), ['my-member', 'my-guide', 'my-bylaws', 'my-budget', 'my-minutes', 'my-newsletter', 'my-library']);
  const budget = MY_GROUP.items.find(i => i.key === 'my-budget');
  assert.equal(budget.href, '/cgma/member/?embed=my&tab=accounting&year=2027', '예산안은 12월이면 다음 해부터(연도 탭으로 올해도)');
  assert.equal(MY_GROUP.items.find(i => i.key === 'my-minutes').localPanel, 'minutes');
  assert.equal(MY_GROUP.items.find(i => i.key === 'my-guide').localPanel, 'guide');
  assert.equal(MY_GROUP.items.find(i => i.key === 'my-newsletter').localPanel, 'newsletter');
  assert.equal(MY_GROUP.items[0].key, 'my-member', '회원상태가 맨 앞(기본 선택)');
  assert.equal(MY_GROUP.items[0].always, true, '회원상태는 정회원 승인 전에도 열린다');
  assert.equal(MY_GROUP.items.filter(i => i.always).length, 1, '나머지 탭은 정회원 승인 뒤에 열린다');
});

test('예산안 연도: 한국 시각 12월은 다음 해, 그 밖에는 올해', () => {
  assert.equal(run(new Date('2026-11-30T16:00:00Z')).budgetYear(), 2027); // KST 12/1
  assert.equal(run(new Date('2026-11-30T14:00:00Z')).budgetYear(), 2026); // KST 11/30
  assert.equal(run(new Date('2027-03-01T00:00:00Z')).budgetYear(), 2027);
});

test('링크 항목은 프레임이 아니라 그 주소로 이동하고, cgma.or.kr 에서는 /cgma 접두사를 뗀다', () => {
  assert.match(src, /if\(item\.link\)\{location\.href=linkHref\(item\.link\);return\}/);
  const fn = runInNewContext(src.slice(src.indexOf('export function linkHref'), src.indexOf('const $=')).replace('export ', '') + ';linkHref');
  assert.equal(fn('/cgma/programs/assembly/2026/', 'cgma.or.kr'), '/programs/assembly/2026/');
  assert.equal(fn('/cgma/programs/assembly/2026/', 'ekodi.kr'), '/cgma/programs/assembly/2026/');
});

test('2026-12-23: 임원에게만 사이트관리 「회의록 작성 · 승인」 줄이 생기고, 회의록 화면은 회원 공개 API만 쓴다', () => {
  const groupsSrc = src.slice(src.indexOf('export function menuGroups'), src.indexOf('export function initialTab'));
  const consts = "const MY_GROUP={id:'mine',items:[]};const PASS_GROUP={id:'pass',items:[]};const STORE_GROUP={id:'store',items:[]};const SITE_SETTINGS={key:'a',href:'/cgma/admin/services'};const NEWSLETTER={manage:{key:'b',href:'/sosik/cgma/admin'}};const SITE_MEMBERS={key:'c',href:'/cgma/admin/members'};const MINUTES_ADMIN={key:'minutes-admin',label:'회의록 작성 · 승인',localPanel:'minutes-admin'};const MARKETING_ADMIN={key:'marketing-admin',label:'마케팅 AI 설정',localPanel:'marketing-admin'};const DOC_REVIEW={key:\'doc-review\',localPanel:\'doc-review\',href:\'/cgma/my/#doc-review\'};";
  const menuGroups = runInNewContext(consts + groupsSrc.replace('export function', 'function') + ';menuGroups');
  const keys = data => menuGroups(data).site.flatMap(g => g.items.map(i => i.key));
  assert.equal(keys({ memberMenu:{ groups:[] } }).length, 0, '일반 정회원: 사이트관리 없음');
  assert.ok(keys({ memberMenu:{ groups:[{ id:'w', label:'업무', items:[{ key:'accounting', href:'/cgma/admin/accounting' }] }] } }).includes('minutes-admin'), '임원');
  assert.match(src, /minutesFetch\('\/published'\)/);
  assert.doesNotMatch(src.slice(src.indexOf('async function memberMinutes'), src.indexOf('function memberGuide')), /innerHTML/, '회의록 내용은 textContent 로만');
});

test('2026-12-23: 사이트 운영·사이트 설정은 「설정 및 운영」 하나로(맨 앞), 「내 가게」 구분이 생긴다', () => {
  const constants = src.slice(src.indexOf('const MY_GROUP='), src.indexOf('const PLATFORM_ORIGIN='));
  const groupsSrc = src.slice(src.indexOf('export function menuGroups'), src.indexOf('export function initialTab')).replace('export function', 'function');
  const menuGroups = runInNewContext(constants + groupsSrc + ';menuGroups');
  const g = menuGroups({ canManage:true, memberMenu:{ groups:[{ id:'w', label:'회계 · 문서', items:[{ key:'accounting', href:'/cgma/admin/accounting' }] }] },
    adminHub:{ groups:[{ id:'cfg', label:'사이트 설정', items:[{ key:'chrome', href:'/cgma/admin/chrome?embed=my' }] }] } });
  assert.equal(g.site[0].label, '설정 및 운영');
  assert.equal(g.site.filter(x => ['사이트 운영','사이트 설정'].includes(x.label)).length, 0);
  assert.ok(g.site[0].items.some(i => i.key === 'chrome') && g.site[0].items.some(i => i.key === 'site-services'));
  assert.equal(g.store[0].items[0].localPanel, 'store');
  assert.match(src, /function syncTopTabs\(\)/);
  assert.match(src, /if\(g!==open\)select\(g\.items\[0\]\.key\)/, '2026-12-25: 분류를 누르면 첫 세부 메뉴가 바로 열린다');
  assert.doesNotMatch(src, /siteCat/, '켜진 분류를 따로 기억하지 않는다(두 분류가 같이 켜지던 원인)');
});
