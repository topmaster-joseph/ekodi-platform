import test from 'node:test';
import assert from 'node:assert/strict';
import { HOMEPAGE_PRO_SUITES, homepageProEntitlements, homepageProAllows, homepageProSuitesHtml, PRO_PLANS } from '../homepage-pro-suites.js';
import { HOMEPAGE_AUDIENCES, HOMEPAGE_PLAN_FOR_AUDIENCE, ekodiBizHomepageServiceHtml } from '../ekodibiz-homepage-service-page.js';

test('모든 구독 유형에 전문 기능 묶음이 있고, 각 묶음은 3개 전문 영역 + 운영 성능', () => {
  assert.deepEqual(Object.keys(HOMEPAGE_PRO_SUITES).sort(), HOMEPAGE_AUDIENCES.map((a) => a.id).sort());
  for (const s of Object.values(HOMEPAGE_PRO_SUITES)) {
    assert.equal(s.areas.at(-1).id, 'ops', s.id);
    assert.ok(s.areas.length >= 4, s.id);
    for (const a of s.areas) assert.ok(s.matrix.some((r) => r.area === a.id), `${s.id}/${a.id} 영역에 기능이 있어야 함`);
    for (const r of s.matrix) assert.ok(s.areas.some((a) => a.id === r.area), `${s.id}/${r.id} 영역 누락`);
    const ids = s.matrix.map((r) => r.id); assert.equal(new Set(ids).size, ids.length, `${s.id} 기능 id 중복`);
    for (const a of s.addons) assert.ok(s.matrix.some((r) => r.id === a.id && r.limits), `${s.id} 추가옵션 ${a.id}는 용량 행이어야 함`);
  }
});

test('모든 유형: 요금제가 오르면 기능이 사라지지 않고 용량은 줄지 않는다', () => {
  for (const s of Object.values(HOMEPAGE_PRO_SUITES)) for (const r of s.matrix) {
    let seen = false, prev = 0;
    for (const p of PRO_PLANS) {
      if (r.values[p] != null) seen = true; else assert.ok(!seen, `${s.id}/${r.id} ${p}`);
      if (r.limits) { const v = r.limits[p] ?? 0; assert.ok(v >= prev, `${s.id}/${r.id} ${p} 용량`); prev = v; }
    }
    assert.ok(['auto', 'setup', 'planned'].includes(r.status));
  }
});

test('유형별 한도 판단(매장 예약·행사 신청·단체 명부)과 추가 옵션', () => {
  assert.equal(homepageProAllows('business', 'S3', 'booking', { used: 199 }).ok, true);
  const b = homepageProAllows('business', 'S3', 'booking', { used: 200 }); assert.equal(b.reason, 'limit'); assert.equal(b.upgrade, 'S4');
  assert.equal(homepageProAllows('business', 'S3', 'booking', { used: 200, addons: { booking: 1 } }).ok, true);
  assert.equal(homepageProAllows('event', 'S2', 'qr').reason, 'not-in-plan');
  assert.equal(homepageProAllows('event', 'S4', 'registrants', { used: 2999 }).ok, true);
  assert.equal(homepageProAllows('community', 'S4', 'receipt').reason, 'planned');
  assert.equal(homepageProEntitlements('organization', 'S3').limits.membersOrg, 200);
  assert.equal(homepageProEntitlements('unknown', 'S2').suite, 'business');
});

test('안내 화면: 7개 유형 펼침 상자, 선택한 유형 자동 열림, 요금제 카드 요약 연동', () => {
  const html = ekodiBizHomepageServiceHtml();
  assert.match(html, /<h3 id="pro">유형별 전문 기능<\/h3>/);
  for (const id of Object.keys(HOMEPAGE_PRO_SUITES)) assert.match(html, new RegExp(`<details class="pro-suite" id="pro-${id}" data-homepage-pro="${id}">`));
  assert.match(html, /var pro=document\.querySelector\('\[data-homepage-pro="'\+audience\(\)\.id\+'"\]'\);if\(pro\)pro\.open=true;/);
  assert.match(html, /<span id="church"><\/span>/, '예전 #church 링크 유지');
  for (const [k, s] of Object.entries(HOMEPAGE_PRO_SUITES)) assert.deepEqual(HOMEPAGE_PLAN_FOR_AUDIENCE[k], s.summary);
  assert.match(homepageProSuitesHtml({ open: 'event' }), /id="pro-event" data-homepage-pro="event" open>/);
  for (const sc of html.match(/<script>([\s\S]*?)<\/script>/g) || []) assert.doesNotThrow(() => new Function(sc.replace(/<\/?script>/g, '')));
});
