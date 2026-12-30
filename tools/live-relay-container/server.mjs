// EKODI-LIVE-RELAY-CLOUD-001 — 중계장치 안쪽 서버. 에코디 중계 워커만 접근한다(외부에 열린 주소 없음).
import http from 'node:http';
import tls from 'node:tls';
import { WebSocketServer } from 'ws';
import { RelaySession } from './relay.mjs';

const PORT = Number(process.env.PORT || 8080);
let session = null, prepared = null, socket = null, closing = null, lastStatus = null;
const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
async function readJson(req) { let t = ''; for await (const c of req) { t += c; if (t.length > 65536) throw new Error('too_large'); } return JSON.parse(t || '{}'); }

// 유튜브·페이스북 송출 주소까지 길이 열려 있는지: 보안 연결을 맺고 RTMP 첫 인사(C0+C1)의 응답까지 확인한다.
export function probe(host, port = 443) {
  return new Promise(done => {
    const s = tls.connect({ host, port, servername: host, timeout: 8000 });
    let got = 0; const end = (ok, error) => { s.destroy(); done({ host, port, ok, ...(error ? { error } : {}) }); };
    s.on('secureConnect', () => { const c = Buffer.alloc(1537); c[0] = 3; s.write(c); });
    s.on('data', d => { if (!got && d[0] !== 3) return end(false, 'not_rtmp'); got += d.length; if (got >= 1537) end(true); });
    s.on('timeout', () => end(false, 'timeout')); s.on('error', e => end(false, String(e.code || 'error')));
  });
}
function finish() { clearTimeout(closing); closing = null; if (session) { lastStatus = session.status(); session.close(); session = null; } }

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/health') return send(res, 200, { ok: true });
    if (req.url === '/probe') return send(res, 200, { ok: true, targets: await Promise.all([probe('a.rtmps.youtube.com'), probe('live-api-s.facebook.com')]) });
    if (req.url === '/status') return send(res, 200, { ok: true, live: Boolean(session), session: session ? session.status() : null, last: lastStatus });
    if (req.url === '/prepare' && req.method === 'POST') { prepared = (await readJson(req)).destinations || []; return send(res, 200, { ok: true }); }
    if (req.url === '/stop' && req.method === 'POST') { socket?.close(1000, 'stopped'); finish(); return send(res, 200, { ok: true }); }
    send(res, 404, { ok: false });
  } catch { send(res, 400, { ok: false }); }
});
const wss = new WebSocketServer({ server, path: '/ingest', maxPayload: 16 * 1024 * 1024 });
wss.on('connection', ws => {
  if (!prepared?.length) return ws.close(1008, 'no_destinations');
  // 새 연결은 새 녹화 머리 정보로 시작하므로 이전 송출을 정리하고 다시 붙는다.
  socket?.close(1000, 'replaced'); finish(); socket = ws;
  const mine = session = new RelaySession(prepared);
  ws.on('message', (data, binary) => { if (!binary) return; try { mine.push(data); } catch { ws.close(1003, 'unsupported_stream'); } });
  const report = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'status', ...mine.status() })); }, 3000);
  ws.on('close', () => { clearInterval(report); if (socket === ws) { socket = null; closing = setTimeout(() => { if (session === mine) finish(); }, 1000); } });
  ws.on('error', () => {});
});
server.listen(PORT, () => console.log('ekodi live relay ready'));
process.on('SIGTERM', () => { finish(); setTimeout(() => process.exit(0), 3000); });
