import test from 'node:test';
import assert from 'node:assert/strict';
import { CHURCH_MINISTRY_MATRIX, CHURCH_MINISTRY_AREAS, CHURCH_MINISTRY_ADDONS, churchMinistryEntitlements, churchMinistryAllows, churchMinistryMatrixHtml } from '../homepage-church-ministry.js';
import { ekodiBizHomepageServiceHtml, HOMEPAGE_CHURCH_PLAN_FEATURES, HOMEPAGE_PLAN_FOR_AUDIENCE } from '../ekodibiz-homepage-service-page.js';

const PLANS = ['S1', 'S2', 'S3', 'S4'];

test('목양·교적·방송 영역이 모두 있고 상태는 auto/setup/planned 중 하나', () => {
  assert.deepEqual(CHURCH_MINISTRY_AREAS.map((a) => a.id), ['shepherd', 'roster', 'broadcast', 'ops']);
  for (const area of ['shepherd', 'roster', 'broadcast']) assert.ok(CHURCH_MINISTRY_MATRIX.filter((r) => r.area === area).length >= 4, area);
  for (const r of CHURCH_MINISTRY_MATRIX) assert.ok(['auto', 'setup', 'planned'].includes(r.status), r.id);
});

test('요금제가 오를수록 용량·성능은 줄지 않는다(단조 증가)', () => {
  for (const r of CHURCH_MINISTRY_MATRIX.filter((x) => x.limits)) {
    let prev = 0;
    for (const p of PLANS) { const v = r.limits[p] ?? 0; assert.ok(v >= prev, `${r.id} ${p}`); prev = v; }
  }
  for (const r of CHURCH_MINISTRY_MATRIX) {
    let seen = false;
    for (const p of PLANS) { if (r.values[p] != null) seen = true; else assert.ok(!seen, `${r.id}: ${p}에서 기능이 사라지면 안 됨`); }
  }
  const e = PLANS.map((p) => churchMinistryEntitlements(p).limits);
  assert.deepEqual(e.map((x) => x.members), [0, 50, 300, 1000]);
  assert.deepEqual(e.map((x) => x.liveHours), [0, 0, 8, 30]);
  assert.deepEqual(e.map((x) => x.storage), [1, 5, 20, 100]);
});

test('서버 한도 판단: 인원 초과·요금제 밖·준비 중 기능을 구분하고 추가 옵션을 더한다', () => {
  assert.deepEqual(churchMinistryAllows('S3', 'members', { used: 299 }), { ok: true, limit: 300, remaining: 0 });
  const over = churchMinistryAllows('S3', 'members', { used: 300 });
  assert.equal(over.ok, false); assert.equal(over.reason, 'limit'); assert.equal(over.upgrade, 'S4');
  assert.equal(churchMinistryAllows('S3', 'members', { used: 300, addons: { members: 1 } }).ok, true);
  const s2live = churchMinistryAllows('S2', 'liveHours', { used: 0 });
  assert.equal(s2live.reason, 'not-in-plan'); assert.equal(s2live.upgrade, 'S3');
  assert.equal(churchMinistryAllows('S4', 'interpret').reason, 'planned');
  assert.equal(churchMinistryEntitlements('S4').features.interpret, false, '준비 중 기능은 권리에 넣지 않음');
  assert.equal(churchMinistryAllows('S1', 'storage', { used: 0.5, amount: 0.4 }).ok, true);
  assert.equal(churchMinistryEntitlements('zz').plan, 'S1');
  assert.equal(churchMinistryAllows('S4', 'groups', { used: 500 }).ok, true);
  assert.equal(churchMinistryEntitlements('S2', { liveHours: 3 }).limits.liveHours, 0, '요금제에 없는 기능엔 추가 옵션을 붙이지 않음');
});

test('안내 화면: 교회 사역 표·추가 옵션·민감정보 안내, 휴대폰 라벨, 요약 연동', () => {
  const html = ekodiBizHomepageServiceHtml();
  assert.match(html, /<summary>교회 <small>목양 · 교적 · 방송<\/small><\/summary>/);
  assert.match(html, /data-homepage-church-ministry/);
  for (const r of CHURCH_MINISTRY_MATRIX) assert.match(html, new RegExp(`data-cm-row="${r.id}"`));
  assert.match(html, /data-label="S3 운영형"/);
  assert.match(html, /<th scope="col">S3 운영형 · 월 29,900원<\/th>/);
  assert.match(html, /\.cm-matrix td:has\(\.cm-no\)\{display:none\}/);
  assert.match(html, /data-homepage-church-addons/);
  for (const a of CHURCH_MINISTRY_ADDONS) assert.ok(html.includes(a.label));
  assert.match(html, /상담 내용 전문은 저장하지 않습니다/);
  assert.match(html, /\.cm-matrix td::before\{content:attr\(data-label\)/);
  assert.equal(HOMEPAGE_PLAN_FOR_AUDIENCE.church.S4, '구역 목양·교적 1,000명·1080p 방송');
  assert.ok(HOMEPAGE_CHURCH_PLAN_FEATURES.S4.some(([f, st]) => /통역/.test(f) && st === 'planned'));
  const table = churchMinistryMatrixHtml();
  assert.doesNotMatch(table, /<script/);
  for (const s of html.match(/<script>([\s\S]*?)<\/script>/g) || []) assert.doesNotThrow(() => new Function(s.replace(/<\/?script>/g, '')));
});
