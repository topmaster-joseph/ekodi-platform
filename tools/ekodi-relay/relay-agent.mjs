#!/usr/bin/env node
// EKODI 중계서버AI (EKODI-RELAY-001): 중계서버의 관리·자가점검 담당.
// - 에코디 Control API만 부를 수 있다(관리 토큰, 서버 안 127.0.0.1:8890 → Caddy HTTPS /agent/*).
// - 송출처(유튜브·페이스북·인스타그램·기타 RTMP)를 받아 이 서버에만 저장한다(권한 600). 돌려줄 때는 키를 가린다.
// - 상태: 방송 입력 여부, 송출 프로세스 동작, 송출처별 최근 오류를 한눈에 보고한다.
// - 자가점검: 30초마다 입력·송출을 확인하고, 입력은 있는데 송출이 멈춰 있으면 MediaMTX에 다시 띄우게 한다.
// 외부 패키지 없음(Node 20+).
import http from 'node:http';
import { readFile, writeFile, mkdir, rename, chmod } from 'node:fs/promises';
import { timingSafeEqual, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';

const PORT = 8890;
let TOKEN = '';
const DEST_DIR = '/etc/ekodi-relay/destinations';
const LOG_DIR = '/var/log/ekodi-relay';
const PATH_RE = /^[a-z][a-z0-9-]{1,30}$/;
const KEY_RE = /^[A-Za-z0-9_\-.=?&~:%+]{4,256}$/;
const MAX = 10;
const started = new Date().toISOString();
const health = { lastCheck: null, healed: 0, notes: [] };

const hash = s => createHash('sha256').update(String(s)).digest();
const authorized = req => {
  const got = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  return got.length > 0 && timingSafeEqual(hash(got), hash(TOKEN));
};
const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};
const mask = key => key.length <= 6 ? '****' : key.slice(0, 2) + '****' + key.slice(-3);

export function validateDestinations(list) {
  if (!Array.isArray(list) || list.length > MAX) return { ok: false, error: 'destinations_must_be_array_max_10' };
  const out = [];
  for (const d of list) {
    let u;
    try { u = new URL(String(d?.url || '')); } catch { return { ok: false, error: 'invalid_url' }; }
    if (!['rtmp:', 'rtmps:'].includes(u.protocol)) return { ok: false, error: 'url_must_be_rtmp' };
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(u.hostname) || u.hostname === 'localhost') return { ok: false, error: 'host_must_be_public_name' };
    const streamKey = String(d?.streamKey || '').trim();
    if (!KEY_RE.test(streamKey)) return { ok: false, error: 'invalid_stream_key' };
    const label = String(d?.label || u.hostname).slice(0, 40);
    out.push({ label, url: u.toString().replace(/\/$/, ''), streamKey, enabled: d?.enabled !== false });
  }
  return { ok: true, destinations: out };
}

async function readDest(path) {
  try { return JSON.parse(await readFile(`${DEST_DIR}/${path}.json`, 'utf8')); } catch { return []; }
}
async function writeDest(path, list) {
  await mkdir(DEST_DIR, { recursive: true, mode: 0o700 });
  const tmp = `${DEST_DIR}/.${path}.json.tmp`;
  await writeFile(tmp, JSON.stringify(list), { mode: 0o600 });
  await chmod(tmp, 0o600);
  await rename(tmp, `${DEST_DIR}/${path}.json`);
}

async function mtxPaths() {
  try {
    const r = await fetch('http://127.0.0.1:9997/v3/paths/list');
    const j = await r.json();
    return Object.fromEntries((j.items || []).map(p => [p.name, { ready: Boolean(p.ready), readers: (p.readers || []).length, bytesReceived: p.bytesReceived || 0 }]));
  } catch { return null; }
}
const fanoutRunning = path => new Promise(done =>
  execFile('pgrep', ['-f', `rtsp://127.0.0.1:8554/${path} `], err => done(!err)));
// 송출 프로세스를 끝내면 MediaMTX(runOnReadyRestart)가 새 송출처 목록으로 곧바로 다시 띄운다.
const restartFanout = path => new Promise(done =>
  execFile('pkill', ['-f', `rtsp://127.0.0.1:8554/${path} `], () => done()));

async function recentLog(path) {
  const text = await readFile(`${LOG_DIR}/${path}.log`, 'utf8').catch(() => '');
  return text.trim().split('\n').slice(-12).map(l => l.replace(/(rtmps?:\/\/[^ ]*\/)[^ /]+/g, '$1****'));
}

async function status(path) {
  const paths = await mtxPaths();
  const dest = await readDest(path);
  const input = paths ? paths[path] || { ready: false } : null;
  const running = await fanoutRunning(path);
  const log = await recentLog(path);
  const failing = dest.filter(d => log.some(l => l.includes(new URL(d.url).hostname) && /(error|refused|failed|I\/O)/i.test(l))).map(d => d.label);
  let state = 'idle';
  if (input === null) state = 'relay_engine_down';
  else if (input.ready && running) state = failing.length ? 'live_partial' : 'live';
  else if (input.ready) state = 'input_without_fanout';
  return {
    ok: true, path, state, started,
    input, fanout: running,
    destinations: dest.map(d => ({ label: d.label, host: new URL(d.url).hostname, key: mask(d.streamKey), enabled: d.enabled, failing: failing.includes(d.label) })),
    log, health
  };
}

// 자가점검: MediaMTX는 송출 프로세스가 끝나면 스스로 다시 띄운다. 여기서는 그 상태를 기록하고,
// 입력이 있는데 송출이 1분 넘게 멈춰 있으면(멈춘 채 남은 ffmpeg 등) 강제로 다시 띄운다.
async function selfCheck() {
  const paths = await mtxPaths();
  health.lastCheck = new Date().toISOString();
  if (!paths) { note('relay engine (mediamtx) not answering — systemd will restart it'); return; }
  for (const [name, p] of Object.entries(paths)) {
    if (!PATH_RE.test(name) || !p.ready) continue;
    const stalled = (await recentLog(name)).slice(-3).every(l => /(Broken pipe|Connection reset|Conversion failed)/i.test(l));
    if (stalled && (await readDest(name)).some(d => d.enabled)) {
      await restartFanout(name);
      health.healed++; note(`${name}: stalled fanout restarted`);
    }
  }
}
function note(text) { health.notes = [...health.notes, `${new Date().toISOString()} ${text}`].slice(-20); }

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname === '/agent/health') return send(res, 200, { ok: true, service: 'ekodi-relay', started });
  if (!authorized(req)) return send(res, 401, { ok: false, error: 'unauthorized' });
  const m = url.pathname.match(/^\/agent\/paths\/([a-z][a-z0-9-]{1,30})\/(status|destinations)$/);
  if (!m) return send(res, 404, { ok: false, error: 'not_found' });
  const [, path, what] = m;
  if (what === 'status' && req.method === 'GET') return send(res, 200, await status(path));
  if (what === 'destinations' && req.method === 'PUT') {
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 64 * 1024) return send(res, 413, { ok: false, error: 'too_large' }); }
    let input; try { input = JSON.parse(body); } catch { return send(res, 400, { ok: false, error: 'invalid_json' }); }
    const v = validateDestinations(input.destinations);
    if (!v.ok) return send(res, 400, v);
    await writeDest(path, v.destinations);
    await restartFanout(path);
    return send(res, 200, await status(path));
  }
  return send(res, 405, { ok: false, error: 'method_not_allowed' });
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  TOKEN = (await readFile('/etc/ekodi-relay/admin.token', 'utf8').catch(() => '')).trim();
  if (TOKEN.length < 32) { console.error('admin.token missing or too short'); process.exit(1); }
  server.listen(PORT, '127.0.0.1', () => console.log(`ekodi relay agent on 127.0.0.1:${PORT}`));
  setInterval(() => { selfCheck().catch(e => note(`self-check error: ${e.message}`)); }, 30000);
}
