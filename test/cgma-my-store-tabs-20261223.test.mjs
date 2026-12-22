// 상인회 마이페이지 「내 가게」: 가게 이름이 탭, 누르면 아래에 구독 상품에 따른 기능(2026-12-23 회장 지시).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const src = readFileSync(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const route = readFileSync(new URL('../cgma-my-route.js', import.meta.url), 'utf8');
const pick = (from, to) => src.slice(src.indexOf(from), src.indexOf(to)).replace('export ', '');

test('가게 이름이 그대로 탭 이름이 되고 가게마다 주소(tab=store-<id>)가 다르다', () => {
  const storeTabs = runInNewContext(pick('export function storeTabs', '// 가게 AI 화면을') + ';storeTabs');
  const tabs = storeTabs([{ id:'a1', name:'요거트퍼플 목포대점' }, { id:'b2', name:'자담치킨 목포대점' }]);
  assert.equal(tabs.map(t => t.label).join(), '요거트퍼플 목포대점,자담치킨 목포대점');
  assert.equal(tabs.map(t => t.key).join(), 'store-a1,store-b2');
  assert.match(src, /wanted\?\.startsWith\('store-'\)/);
});

test('가게 AI 링크는 그 가게로, 상위 상품 링크는 그 가게와 상품을 함께 넘긴다', () => {
  const storeAiUrl = runInNewContext("const MARKETING_AI='https://ekodi.kr/ekodibiz/marketing-ai';" + pick('export function storeAiUrl', 'async function storePanel') + ';storeAiUrl', { URL });
  assert.equal(new URL(storeAiUrl('a1')).searchParams.get('workspace'), 'store:a1');
  const up = new URL(storeAiUrl('a1', 'PLUS')).searchParams;
  assert.equal(up.get('store') + ':' + up.get('plan'), 'a1:plus');
});

test('상품에 따라 기능이 열린다: 초안(FREE) · 게시(FLEX) · 예약(PLUS) · 반복(PRO), 게시는 확인 뒤에만', () => {
  assert.match(src, /has\('metered'\)\?storePublish\(st,\{schedule:has\('schedule'\),repeat:has\('multichannel'\)\}\):null/);
  const publish = pick('function storePublish', 'async function memberMinutes');
  assert.ok(publish.indexOf('if(!confirm(') > 0 && publish.indexOf('if(!confirm(') < publish.indexOf("'/v1/publish'"));
  assert.match(publish, /'idempotency-key':lastKey/);
  assert.doesNotMatch(pick('const STORE_API', 'async function memberMinutes'), /innerHTML/);
});

test('발행 API 는 같은 주소 경로로만 부르고 CSP 는 넓히지 않는다', () => {
  assert.match(src, /const PUBLISH_API='\/marketing-publish-api'/);
  assert.match(route, /connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co;/);
});
