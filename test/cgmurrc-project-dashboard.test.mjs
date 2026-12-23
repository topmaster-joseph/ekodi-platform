import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const html=readFileSync(new URL('../cgmurrc.html',import.meta.url),'utf8');
test('public project dashboard has all nine sections, nested years and working fragment links',()=>{
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const name of ['overview','years','progress','hw','sw','budget','plan','records','ideas','pre','y2024','y2025','y2026','y2027','after','hw-hub','hw-street','hw-garden','hw-campus','hw-living','sw-training','sw-proposal','sw-festival','sw-commerce','sw-campus','sw-council']){
    assert.ok(ids.includes('project-'+name),name);
    assert.ok(html.includes('href="#project-'+name+'"'),name);
  }
  for(const [,id] of html.matchAll(/href="#(project-[^"]+)"/g)) assert.ok(ids.includes(id),id);
  assert.match(html,/data-content-collection="cgmurrc-project-status-v1"/);
  assert.match(html,/@supports selector\(:has\(\*\)\)/);
  assert.match(html,/\.project-panel:has\(\.project-sub:target\)/);
  assert.match(html,/\.project-nav a:focus-visible/);
});
test('project data separates estimates, verified records, unknowns and proposals',()=>{
  assert.match(html,/종합 공정률: 자료 확인 중/);
  assert.match(html,/공약의 사업 선정 이행률 100%는 전체 사업 공정률이 아닙니다/);
  for(const value of ['250억원','10억원','52억원','312억원','260억원','계획 추정효과','신규 제안','무안군 고시 제2026-69호','무안군 공고 제2026-722호'])assert.ok(html.includes(value),value);
  assert.match(html,/실제 준공 여부 공식 확인 필요/);
  assert.doesNotMatch(html,/drive\.google\.com|docs\.google\.com|01[016789]-\d{3,4}-\d{4}/);
  assert.match(html,/data-record-id="ramen-booth-2026-10-28"/);
  assert.match(html,/href="\/cgmurrc\/admin"/);
  assert.match(html,/\.project-nav\{position:sticky;top:69px/,'tabs stay visible while reading a panel');
  assert.match(html,/html body\{overflow:visible!important\}/,'shared overflow must not disable the sticky header and tabs');
  assert.match(html,/html:root\{scroll-padding-top:84px!important\}/,'shared scroll padding must not hide panel titles behind the tabs');
});
