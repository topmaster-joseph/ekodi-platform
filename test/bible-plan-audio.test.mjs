import test from 'node:test';
import assert from 'node:assert/strict';
import { SPEEDS, createBiblePlayer, listeningMinutes, safeSpeed } from '../bible/plan-audio.js';

// Minimal speech engine: utterances finish only when the test says so, and cancel() reports an
// error on the cancelled utterance the way browsers do.
function fakeWindow() {
  const spoken = []; const timers = []; let active = null;
  return {
    spoken,
    finish() { const u = active; active = null; u.onend?.(); },
    flush() { while (timers.length) timers.shift()?.(); },
    setTimeout(fn) { return timers.push(fn); },
    clearTimeout(id) { if (id) timers[id - 1] = undefined; },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: {
      get speaking() { return Boolean(active); },
      pending: false,
      getVoices: () => [{ lang: 'en-US', name: 'English' }, { lang: 'ko-KR', name: 'Google 한국의', voiceURI: 'ko' }],
      speak(u) { active = u; spoken.push(u); },
      cancel() { const u = active; active = null; u?.onerror?.({ error: 'canceled' }); },
    },
  };
}

test('reads verse by verse and finishes', () => {
  const win = fakeWindow();
  const player = createBiblePlayer(win);
  player.load(['가', '나']);
  player.play();
  assert.equal(win.spoken[0].voice.lang, 'ko-KR');
  win.finish(); win.finish();
  assert.deepEqual(win.spoken.map(u => u.text), ['가', '나']);
  assert.equal(player.status, 'done');
});

test('changing the speed continues from the current verse at the new speed', () => {
  const win = fakeWindow();
  const player = createBiblePlayer(win, { speed: 1 });
  player.load(['가', '나', '다']);
  player.play(); win.finish();
  player.setSpeed(1.5); win.flush();
  assert.equal(player.status, 'playing');
  assert.deepEqual(win.spoken.map(u => [u.text, u.rate]), [['가', 1], ['나', 1], ['나', 1.5]]);
});

test('pause remembers the verse, even though the engine cancels it', () => {
  const win = fakeWindow();
  const player = createBiblePlayer(win);
  player.load(['가', '나']);
  player.play(); win.finish();
  player.pause(); win.flush();
  assert.equal(player.status, 'paused');
  assert.equal(win.spoken.length, 2);
  player.play(); win.flush();
  assert.equal(win.spoken.at(-1).text, '나');
});

test('stays quiet where speech is unavailable, and speeds are bounded', () => {
  const player = createBiblePlayer({ clearTimeout() {} });
  player.load(['가']); player.play(); player.unlock();
  assert.equal(player.supported, false);
  assert.equal(player.status, 'idle');
  assert.equal(safeSpeed('2'), 2);
  assert.equal(safeSpeed(9), 1);
  assert.ok(SPEEDS[0] <= 0.5 && SPEEDS.at(-1) >= 2);
  assert.equal(listeningMinutes(6600, 2), 10);
});
