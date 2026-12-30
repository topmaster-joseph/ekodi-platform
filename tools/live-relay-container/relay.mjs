// EKODI-LIVE-RELAY-CLOUD-001 — 브라우저 방송(WebM/MP4 조각)을 받아 유튜브·페이스북 등으로 내보낸다.
// - 송출처마다 ffmpeg를 따로 띄워, 한 곳이 끊겨도 다른 곳은 계속 나간다.
// - 영상은 다시 인코딩하지 않고(copy), 음성만 AAC로 바꾼다.
// - 송출 주소와 키는 메모리에만 두고, 로그와 상태에는 절대 적지 않는다.
import { spawn } from 'node:child_process';

export const MAX_DESTINATIONS = 5;
const CLUSTER = Buffer.from([0x1f, 0x43, 0xb6, 0x75]);
const MAX_QUEUE = 24 * 1024 * 1024;
const RETRY_MS = [1000, 2000, 5000, 10000, 15000];

export function outputUrl(d) { return `${String(d.url).replace(/\/+$/, '')}/${d.streamKey}`; }

export function sanitizeLog(text, secrets = []) {
  let out = String(text || '');
  for (const s of secrets) if (s) out = out.split(s).join('****');
  return out.replace(/rtmps?:\/\/\S+/g, 'rtmp(s)://****').replace(/\s+/g, ' ').trim().slice(-240);
}

export function ffmpegArgs(target) {
  return ['-hide_banner', '-loglevel', 'error', '-nostdin', '-progress', 'pipe:1', '-fflags', '+genpts+discardcorrupt',
    '-analyzeduration', '3000000', '-probesize', '4000000', '-i', 'pipe:0',
    '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'copy',
    '-af', 'aresample=async=1000', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-max_muxing_queue_size', '2048', '-flvflags', 'no_duration_filesize', '-f', 'flv', target];
}

class Output {
  constructor(dest, session) {
    this.dest = dest; this.session = session; this.state = 'connecting'; this.error = null;
    this.bytes = 0; this.restarts = 0; this.closed = false; this.timer = null; this.start();
  }
  start() {
    if (this.closed) return;
    this.state = 'connecting';
    this.sentHeader = false;
    const args = ffmpegArgs(outputUrl(this.dest));
    const p = this.proc = this.session.spawn('ffmpeg', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let last = '', startedAt = Date.now();
    p.stdout.on('data', b => {
      const m = [...String(b).matchAll(/total_size=(\d+)/g)].pop();
      if (m && Number(m[1]) > 0) { this.bytes = Number(m[1]); this.lastProgress = Date.now(); this.state = 'live'; this.error = null; }
    });
    p.stderr.on('data', b => { last = sanitizeLog(last + b, [this.dest.streamKey]); });
    p.stdin.on('error', () => {});
    p.on('error', e => { last = sanitizeLog(e.message, [this.dest.streamKey]); });
    p.on('close', () => {
      if (this.proc !== p) return;
      this.proc = null;
      if (this.closed) { this.state = 'ended'; return; }
      this.state = 'retrying'; this.error = last || 'connection_closed';
      if (Date.now() - startedAt > 60000) this.restarts = 0;
      const wait = RETRY_MS[Math.min(this.restarts, RETRY_MS.length - 1)]; this.restarts++;
      this.timer = setTimeout(() => this.start(), wait);
    });
  }
  write(chunk) {
    const input = this.proc?.stdin;
    if (!input?.writable || !this.session.header) return;
    if (input.writableLength > MAX_QUEUE) { this.proc.kill('SIGKILL'); return; }
    if (!this.sentHeader) {
      this.sentHeader = true;
      // 방송 도중 다시 붙을 때는 저장해 둔 머리 정보부터 보낸다.
      if (chunk !== this.session.firstChunk) input.write(this.session.header);
    }
    input.write(chunk);
  }
  stop() {
    this.closed = true; clearTimeout(this.timer);
    const p = this.proc; if (!p) { this.state = 'ended'; return; }
    try { p.stdin.end(); } catch {}
    setTimeout(() => { try { p.kill('SIGKILL'); } catch {} }, 5000).unref?.();
  }
  view() {
    const stalled = this.state === 'live' && Date.now() - this.lastProgress > 15000;
    return { id: this.dest.id, state: stalled ? 'stalled' : this.state, bytes: this.bytes, restarts: this.restarts, error: this.error };
  }
}

export class RelaySession {
  constructor(destinations, { spawnImpl = spawn } = {}) {
    this.spawn = spawnImpl; this.header = null; this.pending = Buffer.alloc(0); this.firstChunk = null;
    this.received = 0; this.startedAt = new Date().toISOString(); this.lastChunkAt = 0; this.closed = false;
    this.outputs = destinations.slice(0, MAX_DESTINATIONS).map(d => new Output(d, this));
  }
  push(data) {
    if (this.closed) return;
    let chunk = Buffer.isBuffer(data) ? data : Buffer.from(data);
    this.received += chunk.length; this.lastChunkAt = Date.now();
    if (!this.header) {
      this.pending = Buffer.concat([this.pending, chunk]);
      const at = headerEnd(this.pending);
      if (at < 0) { if (this.pending.length > 4 * 1024 * 1024) throw new Error('unsupported_stream'); return; }
      this.header = this.pending.subarray(0, at);
      chunk = this.firstChunk = this.pending; this.pending = null;
    }
    for (const o of this.outputs) o.write(chunk);
  }
  close() { if (this.closed) return; this.closed = true; for (const o of this.outputs) o.stop(); }
  status() {
    return { startedAt: this.startedAt, receivedBytes: this.received, receiving: Date.now() - this.lastChunkAt < 8000, outputs: this.outputs.map(o => o.view()) };
  }
}

// WebM은 첫 Cluster 앞, 조각 MP4는 첫 moof 앞까지가 머리 정보다.
export function headerEnd(buf) {
  if (buf.length >= 12 && buf.subarray(4, 8).toString('latin1') === 'ftyp') {
    let at = 0;
    while (at + 8 <= buf.length) {
      const size = buf.readUInt32BE(at), type = buf.subarray(at + 4, at + 8).toString('latin1');
      if (type === 'moof') return at;
      if (size < 8) return -1;
      at += size;
    }
    return -1;
  }
  return buf.indexOf(CLUSTER);
}
