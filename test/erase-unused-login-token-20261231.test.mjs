import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const block = src => src.slice(src.indexOf('function eraseUnusedLoginHandoff'), src.indexOf('\nscheduleHandoffErase('));
const beacon = block(read('shell/native-visit-beacon.js'));

function page(hash, readyState = 'loading') {
  const timers = [], loads = [], replaced = [];
  const location = { hash, pathname: '/mnubiz', search: '?a=1' };
  const history = { state: null, replaceState: (_s, _t, url) => { replaced.push(url); location.hash = url.includes('#') ? url.slice(url.indexOf('#')) : ''; } };
  const window = { addEventListener: (_n, fn) => loads.push(fn) };
  let done = 0;
  vm.runInNewContext(`${beacon}\nscheduleHandoffErase(finish);scheduleHandoffErase(finish);`, {
    window, location, history, document: { readyState }, URLSearchParams, setTimeout: (fn, ms) => timers.push([fn, ms]), finish: () => { done++; },
  });
  return { location, replaced, loads, timers, done: () => done };
}

test('an unused login value is removed 15 s after load, once, keeping the page and other fields', () => {
  const p = page('#ekodi_token=abc&ekodi_type=email&ekodi_workspace=w1');
  assert.equal(p.timers.length, 0, 'nothing starts before load');
  assert.equal(p.loads.length, 1);
  p.loads[0]();
  assert.equal(p.timers[0][1], 15000);
  p.timers[0][0]();
  assert.deepEqual(p.replaced, ['/mnubiz?a=1#ekodi_workspace=w1']);
  assert.equal(p.done(), 1);
});

test('a page that already consumed the value, or an ordinary anchor, is left alone', () => {
  const used = page('#ekodi_token=abc&ekodi_type=email', 'complete');
  used.location.hash = '#members';
  used.timers[0][0]();
  assert.deepEqual(used.replaced, []);
  assert.equal(page('#news', 'complete').timers.length, 0);
});

test('Full Shell and the footer-only sites carry the same eraser', () => {
  assert.equal(block(read('shell/shell.js')), beacon);
});
