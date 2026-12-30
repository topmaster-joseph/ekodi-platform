import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { joinableRecordingParts } from '../realtime-control.js';
const src = readFileSync(new URL('../tenant-live.js', import.meta.url), 'utf8');
const from = src.indexOf('async function sendRecordingPart('), to = src.indexOf('async function startRecording()');
const make = upload => new Function('uploadRecordingBlob', 'RECORD_PART_TARGET', 'note', 'setTimeout', `${src.slice(from, to)};return {flushRecordingPart,sendRecordingPart}`)(upload, 1000, () => {}, done => done());
const rec = () => ({ mime:'video/webm', part:1, pending:[], pendingBytes:0, queue:Promise.resolve(), missing:[], sent:0 });
const push = (f, r, size, fill) => { const b = new Blob([new Uint8Array(size).fill(fill)]); r.pending.push(b); r.pendingBytes += b.size; f.flushRecordingPart(r); };

test('uneven recorder output is stored as equal parts with nothing lost', async () => {
  const sent = [], f = make(async (_, blob, part) => { sent[part - 1] = Buffer.from(await blob.arrayBuffer()); }), r = rec();
  const sizes = [700, 650, 90, 2600, 333, 1000, 412]; sizes.forEach((n, i) => push(f, r, n, i + 1));
  f.flushRecordingPart(r, true); await r.queue;
  assert.ok(sent.slice(0, -1).every(b => b.length === 1000)); assert.ok(sent.at(-1).length <= 1000);
  assert.deepEqual(Buffer.concat(sent), Buffer.concat(sizes.map((n, i) => Buffer.alloc(n, i + 1))));
});

test('a dropped connection is retried instead of discarding the whole recording', async () => {
  let calls = 0; const f = make(async () => { if (++calls < 4) throw new Error('offline'); }), r = rec();
  push(f, r, 1000, 1); await r.queue; assert.equal(r.sent, 1); assert.equal(r.missing.length, 0);
  const g = make(async () => { throw new Error('offline'); }), q = rec(); push(g, q, 1000, 1); await q.queue; assert.equal(q.missing.length, 1);
  assert.match(src, /if\(!rec\.sent\)\{await api\([^;]+\/abort/); assert.doesNotMatch(src, /rec\.failed/);
});

test('only an unbroken run of equal parts is joined', () => {
  const rows = (...s) => s.map(([part_number, size_bytes]) => ({ part_number, size_bytes, etag:`e${part_number}` }));
  const n = (...s) => joinableRecordingParts(rows(...s)).length;
  assert.equal(n([1, 9], [2, 9], [3, 4]), 3); assert.equal(n([1, 9], [3, 9]), 1); assert.equal(n([1, 9], [2, 4], [3, 9]), 2);
  assert.equal(n([1, 9], [2, 12]), 1); assert.equal(n([2, 9]), 0); assert.equal(n([1, 0], [2, 0]), 2);
});
