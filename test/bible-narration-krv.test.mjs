import test from 'node:test';
import assert from 'node:assert/strict';
import { SPEEDS, createBiblePlayer } from '../bible/plan-audio.js';
import { bibleNarration } from '../bible-worker.js';

const STARTS = { 0: 0, 1: 2, 2: 6, 3: 9 };
const at = (verse, chapter = 35) => ({ text: `${chapter}:${verse}`, at: { book: '2CH', chapter, verse } });
const settle = () => new Promise(done => setImmediate(done));

function fakeWindow({ recorded = ['/female/2CH/35', '/male/2CH/35'], blocked = false } = {}) {
  const spoken = []; const timers = []; const audios = [];
  return {
    spoken, audios,
    flush() { while (timers.length) timers.shift()?.(); },
    setTimeout: fn => timers.push(fn), clearTimeout(id) { if (id) timers[id - 1] = undefined; },
    fetch: async url => (recorded.some(r => url.endsWith(`${r}.json`)) ? Response.json({ starts: STARTS }) : new Response('', { status: 404 })),
    Audio: class {
      constructor() { this.dataset = {}; this.paused = true; this.readyState = 0; this.currentTime = 0; audios.push(this); }
      async play() { if (blocked) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); this.paused = false; this.readyState = 4; this.onloadedmetadata?.(); }
      pause() { this.paused = true; }
      tick(seconds) { this.currentTime = seconds; this.ontimeupdate?.(); }
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: { speaking: false, pending: false, getVoices: () => [], speak(u) { spoken.push(u); }, cancel() {} },
  };
}

test('follows the recorded voice verse by verse, and changes speed without restarting', async () => {
  const win = fakeWindow(); const seen = [];
  const player = createBiblePlayer(win, { recorded: true, onChange: s => seen.push(s) });
  player.load([at(0), at(1), at(2), at(3)]);
  player.play(); await settle();
  const [audio] = win.audios;
  assert.equal(audio.src, '/bible/narration/krv/female/2CH/35.mp3');
  audio.tick(6.2);
  assert.deepEqual([seen.at(-1).index, seen.at(-1).source], [2, 'narration']);
  player.setSpeed(1.5);
  assert.deepEqual([audio.playbackRate, audio.paused, audio.currentTime], [1.5, false, 6.2]);
  player.step(-1); await settle();
  assert.equal(audio.currentTime, 2);
  player.setNarrator('male'); await settle();
  assert.equal(audio.src, '/bible/narration/krv/male/2CH/35.mp3');
  audio.onended();
  assert.equal(player.status, 'done');
  assert.equal(win.spoken.length, 0);
});

test('a partial reading stops at its last verse and goes on to the next chapter, by device voice if unrecorded', async () => {
  const win = fakeWindow(); const seen = [];
  const player = createBiblePlayer(win, { recorded: true, onChange: s => seen.push(s) });
  player.load([at(1), at(2), at(0, 36)]);
  player.play(); await settle();
  win.audios[0].tick(9.1); await settle();
  assert.equal(win.audios[0].paused, true);
  assert.deepEqual(win.spoken.map(u => u.text), ['36:0']);
  assert.equal(seen.at(-1).source, 'device');
});

test('reset returns to the first verse at normal speed', async () => {
  const win = fakeWindow();
  const player = createBiblePlayer(win, { recorded: true, speed: 2 });
  player.load([at(1), at(2)]);
  player.playFrom(1); await settle();
  player.reset();
  assert.deepEqual([player.status, player.speed, win.audios[0].paused], ['idle', 1, true]);
  player.play(); await settle();
  assert.equal(win.audios[0].currentTime, 2);
  assert.deepEqual([...SPEEDS], [0.5, 1, 1.5, 2]);
});

test('a blocked start waits for another tap instead of switching voices', async () => {
  const win = fakeWindow({ blocked: true });
  const player = createBiblePlayer(win, { recorded: true });
  player.load([at(1)]); player.play(); await settle();
  assert.equal(player.status, 'paused');
  assert.equal(win.spoken.length, 0);
});

test('recordings answer range requests, and stay closed until released', async () => {
  const bytes = new Uint8Array(100).map((_, i) => i);
  const env = { NARRATION: {
    head: async key => (key.endsWith('/male/GEN/1.mp3') ? { size: 100, httpEtag: '"a"' } : null),
    get: async (key, o) => (key.endsWith('/male/GEN/1.mp3') ? { size: 100, httpEtag: '"a"', body: o ? bytes.slice(o.range.offset, o.range.offset + o.range.length) : bytes } : null),
  } };
  const ask = (path, range, release = { ready: true }) => bibleNarration(new Request(`https://ekodi.kr/bible${path}`, range ? { headers: { range } } : {}), env, path, release);
  const part = await ask('/narration/krv/male/GEN/1.mp3', 'bytes=10-19');
  assert.deepEqual([part.status, part.headers.get('content-range'), [...new Uint8Array(await part.arrayBuffer())][0]], [206, 'bytes 10-19/100', 10]);
  assert.equal((await ask('/narration/krv/male/GEN/1.mp3', 'bytes=-5')).headers.get('content-range'), 'bytes 95-99/100');
  assert.equal((await ask('/narration/krv/male/GEN/1.mp3', 'bytes=200-')).status, 416);
  assert.equal((await ask('/narration/krv/male/GEN/1.mp3')).status, 200);
  assert.equal((await ask('/narration/krv/male/GEN/2.mp3')).status, 404);
  assert.equal((await ask('/narration/krv/../secret.mp3')).status, 404);
  assert.equal((await ask('/narration/krv/male/GEN/1.mp3', '', { ready: false })).status, 404);
});
