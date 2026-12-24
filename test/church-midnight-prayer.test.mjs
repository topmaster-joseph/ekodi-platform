import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {churchMidnightPrayerEvents,CHURCH_MIDNIGHT_PRAYER} from '../site-board-control.js';

test('EKODI midnight prayer: every Sun–Thu 23:30 at EKODI Church and online, next 7 days', () => {
  const events=churchMidnightPrayerEvents('2026-11-29'); // Sunday
  assert.deepEqual(events.map(e=>e.date),['2026-11-29','2026-11-30','2026-12-01','2026-12-02','2026-12-03']);
  for(const e of events){
    assert.equal(e.time,'23:30');assert.equal(e.title,'에코디 심야기도회');
    assert.match(e.venue,/에코디교회/);assert.match(e.venue,/온라인/);
    assert.equal(e.url,'/live/church/');assert.equal(e.source,'ekodichurch');
  }
  assert.deepEqual(churchMidnightPrayerEvents('2026-12-04').map(e=>e.date),['2026-12-06','2026-12-07','2026-12-08','2026-12-09','2026-12-10']);
  assert.deepEqual(CHURCH_MIDNIGHT_PRAYER.days,[0,1,2,3,4]);
  assert.deepEqual(churchMidnightPrayerEvents('bad'),[]);
});

test('live viewer shows the midnight prayer standby text only for church/mission in the prayer window', () => {
  const src=readFileSync(new URL('../tenant-live.js',import.meta.url),'utf8');
  const start=src.indexOf('const MIDNIGHT_PRAYER_TENANTS'),end=src.indexOf('async function joinViewer');
  const ctx={cfg:{tenant:'ekodichurch'}};vm.createContext(ctx);
  vm.runInContext(src.slice(start,end)+';this.w=midnightPrayerWindow;this.t=idleViewerText;this.M=MIDNIGHT_PRAYER_IDLE;',ctx);
  const at=s=>new Date(s);
  assert.equal(ctx.M,'지금은 에코디 심야기도회 방송 준비중입니다');
  assert.equal(ctx.w(at('2026-11-29T23:30:00+09:00')),true,'Sunday night');
  assert.equal(ctx.w(at('2026-12-03T22:45:00+09:00')),true,'Thursday night');
  assert.equal(ctx.w(at('2026-12-04T00:40:00+09:00')),true,'after midnight following Thursday');
  assert.equal(ctx.w(at('2026-12-04T23:30:00+09:00')),false,'no prayer on Friday night');
  assert.equal(ctx.w(at('2026-12-06T00:30:00+09:00')),false,'no prayer after Friday night');
  assert.equal(ctx.w(at('2026-11-29T11:00:00+09:00')),false,'Sunday worship time keeps normal text');
  assert.equal(ctx.w(at('2026-11-30T01:31:00+09:00')),false);
  assert.match(src,/idleViewerText\('현재 방송 없음 · 방송이 시작되면 자동으로 연결됩니다\.'\)/);
  ctx.cfg.tenant='ekodimission';assert.equal(typeof ctx.t('x'),'string');
  // 2026-12-24 owner: Christmas worship standby text on 25 Dec, without replacing the night prayer before it.
  const xmas='지금은 성탄축하예배 방송 준비중입니다';
  for(const tenant of ['ekodichurch','ekodimission']){ctx.cfg.tenant=tenant;
    assert.equal(ctx.t('x',at('2026-12-24T23:00:00+09:00')),ctx.M);
    assert.equal(ctx.t('x',at('2026-12-25T01:00:00+09:00')),ctx.M);
    assert.equal(ctx.t('x',at('2026-12-25T01:30:00+09:00')),xmas);
    assert.equal(ctx.t('x',at('2026-12-25T10:50:00+09:00')),xmas);
    assert.equal(ctx.t('x',at('2026-12-25T13:00:00+09:00')),'x');
    assert.equal(ctx.t('x',at('2026-12-26T10:50:00+09:00')),'x');}
  ctx.cfg.tenant='other';assert.equal(ctx.t('x',at('2026-12-25T10:50:00+09:00')),'x');
});
