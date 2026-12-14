#!/usr/bin/env node
// EKODI-CMD-AUTH-12485 · ekodi CLI (MCP 불필요)
// 개인정보·토큰은 인수로 받지 않는다. 입력은 표준입력(--stdin)으로만, 토큰은 0600 파일 또는 EKODI_TOKEN 환경변수.
import { readFileSync, writeFileSync, mkdirSync, statSync, chmodSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const BASE = (process.env.EKODI_BASE_URL || 'https://ekodi.kr').replace(/\/+$/, '');
const TOKEN_FILE = join(process.env.EKODI_CONFIG_DIR || join(homedir(), '.config', 'ekodi'), 'token');
const out = obj => process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
const fail = (code, extra = {}) => { out({ ok: false, code, ...extra }); process.exit(code === 'AUTH_REQUIRED' ? 3 : 1); };

function readStdin() {
  if (process.stdin.isTTY) fail('STDIN_REQUIRED', { hint: '민감 정보는 파이프나 리다이렉션으로 전달하세요: ekodi contacts create --stdin < contact.json' });
  return readFileSync(0, 'utf8');
}
function stdinJson() { try { return JSON.parse(readStdin()); } catch { fail('STDIN_JSON_INVALID'); } }

export function loadToken() {
  if (process.env.EKODI_TOKEN) return process.env.EKODI_TOKEN.trim();
  if (!existsSync(TOKEN_FILE)) return '';
  if (process.platform !== 'win32' && (statSync(TOKEN_FILE).mode & 0o077)) fail('TOKEN_FILE_PERMISSIONS', { fix: `chmod 600 ${TOKEN_FILE}` });
  return readFileSync(TOKEN_FILE, 'utf8').trim();
}

async function call(method, path, body, { idem } = {}) {
  const token = loadToken();
  if (!token) fail('AUTH_REQUIRED', { resolution: { url: 'https://ekodi.kr/my/', cli: 'ekodi auth login --stdin' } });
  const headers = { authorization: `Bearer ${token}`, accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (idem) headers['idempotency-key'] = idem;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      if (res.status >= 500 && attempt < 2) { await new Promise(r => setTimeout(r, 800 * (attempt + 1))); continue; }
      const data = await res.json().catch(() => ({ ok: false, code: 'NON_JSON_RESPONSE', status: res.status }));
      return { status: res.status, data };
    } catch (error) { lastError = error; await new Promise(r => setTimeout(r, 800 * (attempt + 1))); }
  }
  fail('NETWORK_ERROR', { message: String(lastError?.message || lastError) });
}

// 같은 명령 재전송 시 중복 실행되지 않도록 Idempotency-Key 를 쓴다(재시도도 같은 키).
async function submit(intent, text, input, channel = 'cli') {
  const idem = process.env.EKODI_IDEMPOTENCY_KEY || randomUUID();
  const { data } = await call('POST', '/api/ekodi/commands', { intent, text, input, channel }, { idem });
  out(data);
}

const HELP = `ekodi <명령>
  auth status | auth login --stdin | auth logout | auth permissions | auth grant --stdin | auth revoke <delegationId>
  run "<자연어 명령>" [--stdin]        (입력 JSON은 표준입력)
  contacts list | contacts create --stdin | contacts search --stdin | contacts append --stdin
  contacts rule [get|set <plain|country-name-note>]
  task status <TASK_ID> | task verify <TASK_ID> | task list
  browser status | browser open        (EKODI Native Browser 연결 상태 안내)`;

export async function main(argv = process.argv.slice(2)) {
  const [group, action, arg] = argv;
  const hasStdin = argv.includes('--stdin');
  if (!group || group === 'help' || group === '--help') return process.stdout.write(HELP + '\n');
  if (group === 'auth') {
    if (action === 'login') {
      if (!hasStdin) return out({ ok: false, code: 'AUTH_REQUIRED', next: ['1) https://ekodi.kr/my/ 에서 에코디 통합인증으로 로그인', '2) 발급된 세션 토큰을 표준입력으로 저장: ekodi auth login --stdin < token.txt'], note: '비밀번호·OTP·브라우저 쿠키는 받지 않습니다.' });
      const token = readStdin().trim();
      if (!token || token.length > 8192) fail('TOKEN_INVALID');
      mkdirSync(join(TOKEN_FILE, '..'), { recursive: true, mode: 0o700 });
      writeFileSync(TOKEN_FILE, token, { mode: 0o600 }); chmodSync(TOKEN_FILE, 0o600);
      const { data } = await call('GET', '/api/ekodi/auth/status');
      return out({ ...data, stored: TOKEN_FILE });
    }
    if (action === 'logout') { if (existsSync(TOKEN_FILE)) writeFileSync(TOKEN_FILE, '', { mode: 0o600 }); return out({ ok: true, loggedOut: true }); }
    if (action === 'status' || !action) return out((await call('GET', '/api/ekodi/auth/status')).data);
    if (action === 'permissions') return out((await call('GET', '/api/ekodi/delegations')).data);
    if (action === 'grant') return out((await call('POST', '/api/ekodi/delegations', stdinJson())).data);
    if (action === 'revoke') { if (!/^[0-9a-f-]{36}$/i.test(arg || '')) fail('DELEGATION_ID_REQUIRED'); return out((await call('DELETE', `/api/ekodi/delegations/${arg}`)).data); }
  }
  if (group === 'run') {
    const text = action || '';
    if (!text) fail('TEXT_REQUIRED');
    return submit(undefined, text, hasStdin ? stdinJson() : {}, 'natural-language');
  }
  if (group === 'contacts') {
    if (action === 'list') return submit('contacts.list', '', {});
    if (action === 'create') { if (!hasStdin) fail('STDIN_REQUIRED'); return submit('contacts.create', '', stdinJson()); }
    if (action === 'append') { if (!hasStdin) fail('STDIN_REQUIRED'); return submit('contacts.append', '', stdinJson()); }
    if (action === 'search') { if (!hasStdin) fail('STDIN_REQUIRED'); return submit('contacts.search', '', { query: readStdin().trim() }); }
    if (action === 'rule') {
      if (arg === 'set') return out((await call('POST', '/api/ekodi/contact-rules', { preset: argv[3] })).data);
      return out((await call('GET', '/api/ekodi/contact-rules')).data);
    }
  }
  if (group === 'task') {
    if (action === 'list') return out((await call('GET', '/api/ekodi/commands')).data);
    if (!/^cmd_[0-9a-f-]{36}$/i.test(arg || '')) fail('TASK_ID_REQUIRED');
    if (action === 'status') return out((await call('GET', `/api/ekodi/commands/${arg}`)).data);
    if (action === 'verify') return out((await call('POST', `/api/ekodi/commands/${arg}/verify`, {})).data);
  }
  if (group === 'browser') {
    return out({ ok: false, code: 'NOT_WIRED_IN_CLI', action, note: '쓰기 작업은 서비스 API로 수행합니다. EKODI Native Browser는 Device Agent 경로(tools/ekodi-device-agent)로 실행하며, 이 CLI에서 범용 브라우저 쓰기를 열지 않습니다.' });
  }
  fail('UNKNOWN_COMMAND', { help: HELP });
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(error => fail('CLI_ERROR', { message: String(error?.message || error) }));
