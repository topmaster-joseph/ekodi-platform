import authWorker from './auth-worker.js';
import { assessBackgroundBrowserReceipt } from './background-browser-proof.js';
import { projectTapoDeviceForCloud, assertSafeTapoCloudProjection } from './tapo-provider-adapter.js';
import {
  INTERACTIVE_AUTH_CAPABILITY,
  INTERACTIVE_AUTH_COMMANDS,
  assessInteractiveAuthReceipt,
  isInteractiveAuthCommand,
  sanitizeInteractiveAuthPayload,
  sanitizeInteractiveAuthSettings,
  summarizeInteractiveAuthResult,
} from './interactive-auth-session.js';
import {
  SIMULCAST_RELAY_CAPABILITY,
  SIMULCAST_RELAY_COMMANDS,
  isSimulcastRelayCommand,
  redactSimulcastRelayPayload,
  sanitizeSimulcastRelayPayload,
  summarizeSimulcastRelayResult,
} from './simulcast-relay-policy.js';

const ADMIN_PREFIX = '/api/control/devices';
const AGENT_PREFIX = '/api/device-agent';
const ENROLLMENT_TTL_MS = 10 * 60 * 1000;
const DEVICE_ONLINE_MS = 90 * 1000;
const DEVICE_STALE_MS = 10 * 60 * 1000;
const COMMAND_CLAIM_TIMEOUT_MS = 60 * 60 * 1000;
// EKA-121: a self-update finishes in seconds. If the Agent keeps heartbeating
// well after claiming one without a receipt, the updater was terminated
// (Agents <= 2.6.0 running as their own Scheduled Task instance). Requeueing
// would only repeat the self-termination, so the claim is closed as failed
// with the one local remedy instead.
export const SELF_UPDATE_STALE_CLAIM_MS = 3 * 60 * 1000;
export const SELF_UPDATE_STALE_CLAIM_RESULT = Object.freeze({
  code: 'EKA-121',
  message: '업데이트 명령이 응답 없이 멈췄습니다(EKA-121). 이 PC가 재부팅 후 이전 Agent로 실행 중이면 원격 업데이트가 되지 않습니다. 이 PC에서 관리자 › 실행 인프라 › "이 PC 연결"을 한 번 실행하세요.',
});

export async function closeStaleSelfUpdateClaims(env, deviceId, nowMs = Date.now()) {
  const staleBefore = new Date(nowMs - SELF_UPDATE_STALE_CLAIM_MS).toISOString();
  await env.DB.prepare(`UPDATE device_commands SET status = 'failed', completed_at = ?, result_json = ?
    WHERE device_id = ? AND command_type = 'agent.self_update' AND status = 'claimed' AND claimed_at < ?`)
    .bind(new Date(nowMs).toISOString(), JSON.stringify(SELF_UPDATE_STALE_CLAIM_RESULT), deviceId, staleBefore).run();
}
const JOB_ASSIGNMENT_TIMEOUT_MS = 65 * 60 * 1000;
const STREAM_SESSION_TTL_MS = 3 * 60 * 1000;

const DEVICE_TYPE_POLICIES = Object.freeze({
  pc: Object.freeze({
    label: 'PC', icon: '⊞', managementMode: 'managed', enrollment: 'windows-agent',
    remoteCommandLevel: 'managed', autoExecution: 'desktop-only',
    description: 'Windows Agent가 연결된 데스크톱은 승인된 진단·복구와 자동 작업배정에 사용할 수 있습니다.',
    allowedCommands: '*',
  }),
  pos: Object.freeze({
    label: 'POS', icon: '▤', managementMode: 'limited', enrollment: 'windows-agent',
    remoteCommandLevel: 'observe', autoExecution: 'never',
    description: '결제 업무를 방해하지 않도록 관찰·진단 중심으로 관리하며 파괴적 작업은 기본 차단합니다.',
    allowedCommands: Object.freeze(['diagnostics.collect', 'network.diagnose', 'printers.diagnose', 'updates.scan']),
  }),
  kiosk: Object.freeze({
    label: '키오스크', icon: '▣', managementMode: 'limited', enrollment: 'windows-agent',
    remoteCommandLevel: 'observe', autoExecution: 'never',
    description: '고객 접점 기기는 상태·네트워크·업데이트 확인까지만 기본 허용합니다.',
    allowedCommands: Object.freeze(['diagnostics.collect', 'network.diagnose', 'updates.scan']),
  }),
  tablet: Object.freeze({
    label: '태블릿', icon: '▯', managementMode: 'limited', enrollment: 'windows-agent',
    remoteCommandLevel: 'observe', autoExecution: 'never',
    description: '휴대형 기기는 자동 작업 노드에서 제외하고 관찰성 진단만 허용합니다.',
    allowedCommands: Object.freeze(['diagnostics.collect', 'network.diagnose', 'updates.scan']),
  }),
  gateway: Object.freeze({
    label: 'IoT 브리지', icon: '◫', managementMode: 'limited', enrollment: 'edge-bridge',
    remoteCommandLevel: 'observe', autoExecution: 'never',
    description: '카메라·센서 등 로컬 장치를 공급자 중립 Edge Bridge로 연결하고 관찰 권한만 부여합니다.',
    allowedCommands: Object.freeze(['camera.live.start']),
  }),
  sensor: Object.freeze({
    label: '센서', icon: '⌁', managementMode: 'observe', enrollment: 'inventory',
    remoteCommandLevel: 'none', autoExecution: 'never',
    description: '에너지·환경 센서는 기본적으로 등록·관찰만 하며 별도 검증 어댑터 전에는 원격 제어하지 않습니다.',
    allowedCommands: Object.freeze([]),
  }),
  robot: Object.freeze({
    label: '서비스로봇', icon: '◇', managementMode: 'observe', enrollment: 'inventory',
    remoteCommandLevel: 'none', autoExecution: 'never',
    description: '서비스로봇은 상태 관찰부터 시작하며 이동·구동·물리 행동은 전용 안전 어댑터와 별도 승인이 필요합니다.',
    allowedCommands: Object.freeze([]),
  }),
  other: Object.freeze({
    label: '기타 기기', icon: '○', managementMode: 'observe', enrollment: 'inventory',
    remoteCommandLevel: 'none', autoExecution: 'never',
    description: '유형을 확인하지 못한 기기는 관찰 전용으로 시작합니다.',
    allowedCommands: Object.freeze([]),
  }),
});

const COMMAND_POLICIES = Object.freeze({
  'power.always_on': { risk: 'maintain' },
  'power.presentation': { risk: 'maintain' },
  'power.normal': { risk: 'maintain' },
  'power.restore': { risk: 'maintain' },
  'lock.resume_off': { risk: 'maintain' },
  'lock.resume_on': { risk: 'maintain' },
  'autologon.open': { risk: 'privileged', confirm: true },
  'file_extensions.status': { risk: 'observe', superAdmin: true },
  'file_extensions.show': { risk: 'maintain', confirm: true, superAdmin: true },
  'file_extensions.restore': { risk: 'maintain', confirm: true, superAdmin: true },
  'diagnostics.collect': { risk: 'observe' },
  'computer.system.read': { risk: 'observe' },
  'computer.process.list': { risk: 'observe' },
  'computer.agent.status': { risk: 'observe' },
  'computer.desktop.probe': { risk: 'observe' },
  'computer.hyperv.preflight': { risk: 'observe' },
  'computer.hyperv.enable': { risk: 'privileged', confirm: true },
  'computer.desktop.canary': { risk: 'maintain', confirm: true },
  'computer.desktop.guest.canary': { risk: 'maintain', confirm: true },
  'computer.desktop.ui.canary': { risk: 'maintain', confirm: true },
  'computer.desktop.session.canary': { risk: 'maintain', confirm: true },
  'computer.desktop.session.execute': { risk: 'privileged', confirm: true, payload: 'isolated-desktop-task' },
  'network.diagnose': { risk: 'observe' },
  'printers.diagnose': { risk: 'observe' },
  'printing.image_preview.status': { risk: 'observe' },
  'printing.image_preview.repair': { risk: 'maintain', confirm: true },
  'printing.image_preview.restore': { risk: 'maintain', confirm: true },
  'startup.scan': { risk: 'observe' },
  'startup.disable': { risk: 'maintain', confirm: true, payload: 'startup-item' },
  'startup.restore': { risk: 'maintain', confirm: true, payload: 'startup-item' },
  'maintenance.temp_cleanup': { risk: 'maintain', confirm: true },
  'updates.scan': { risk: 'observe' },
  'updates.install': { risk: 'privileged', confirm: true },
  'profile.workstation.apply': { risk: 'maintain', confirm: true },
  'profile.workstation.restore': { risk: 'maintain', confirm: true },
  'agent.self_update': { risk: 'maintain', confirm: true },
  'software.localai.install': { risk: 'maintain', confirm: true },
  'software.localai.verify': { risk: 'observe' },
  'computer.browser.canary': { risk: 'maintain', confirm: true },
  'computer.browser.execute': { risk: 'maintain', confirm: true, payload: 'background-browser-task' },
  'computer.browser.pr.observe': { risk: 'maintain', confirm: true, payload: 'github-pr-readonly' },
  'remote_desktop.recovery.enable': { risk: 'maintain', confirm: true },
  'remote_desktop.recovery.disable': { risk: 'maintain', confirm: true },
  'remote_desktop.recovery.run': { risk: 'maintain', confirm: true },
  'camera.live.start': { risk: 'observe', payload: 'camera-stream' },
  // EKODI-INTERACTIVE-AUTH-001: person signs in on the provider's own page in an
  // EKODI-owned task-scoped window; super-admin only, local consent on the PC.
  [INTERACTIVE_AUTH_COMMANDS.start]: { risk: 'privileged', confirm: true, payload: 'interactive-auth', superAdmin: true },
  [INTERACTIVE_AUTH_COMMANDS.verify]: { risk: 'maintain', confirm: true, payload: 'interactive-auth', superAdmin: true },
  // Ending a session must never be harder than starting one.
  [INTERACTIVE_AUTH_COMMANDS.close]: { risk: 'maintain', payload: 'interactive-auth' },
  // EKODI-SIMULCAST-RELAY-001: issued only through /api/realtime/relay (tenant
  // host + bound PC); destination keys are redacted from D1 once claimed.
  [SIMULCAST_RELAY_COMMANDS.install]: { risk: 'maintain' },
  [SIMULCAST_RELAY_COMMANDS.configure]: { risk: 'privileged', payload: 'simulcast-relay' },
  [SIMULCAST_RELAY_COMMANDS.status]: { risk: 'observe' },
});

const DIAGNOSTIC_SECTIONS = Object.freeze({
  'network.diagnose': 'network',
  'printers.diagnose': 'printers',
  'startup.scan': 'startup',
  'updates.scan': 'updates',
});

const COMMAND_CAPABILITIES = Object.freeze({
  'diagnostics.collect': 'diagnostics',
  'computer.system.read': 'computerRead',
  'computer.process.list': 'processRead',
  'computer.agent.status': 'agentStatus',
  'software.localai.install': 'localAiInstall',
  'software.localai.verify': 'localAiVerify',
  'computer.desktop.probe': 'isolatedDesktopProbe',
  'computer.desktop.canary': 'isolatedDesktopProbe',
  'computer.desktop.guest.canary': 'isolatedDesktopCanary',
  'computer.desktop.ui.canary': 'isolatedDesktopGuestCanary',
  'computer.desktop.session.canary': 'isolatedDesktopUiCanary',
  'computer.desktop.session.execute': 'isolatedDesktop',
  'computer.browser.execute': 'backgroundBrowser',
  'computer.browser.pr.observe': 'backgroundBrowser',
  'network.diagnose': 'networkDiagnostics',
  'printers.diagnose': 'printerDiagnostics',
  'printing.image_preview.status': 'imagePrintPreview',
  'printing.image_preview.repair': 'imagePrintPreview',
  'printing.image_preview.restore': 'imagePrintPreview',
  'startup.scan': 'startupManagement',
  'maintenance.temp_cleanup': 'storageMaintenance',
  'updates.scan': 'windowsUpdate',
  'updates.install': 'windowsUpdate',
  'profile.workstation.apply': 'workstationProfile',
  'profile.workstation.restore': 'workstationProfile',
  'camera.live.start': 'cameraStreaming',
  [INTERACTIVE_AUTH_COMMANDS.start]: INTERACTIVE_AUTH_CAPABILITY,
  [INTERACTIVE_AUTH_COMMANDS.verify]: INTERACTIVE_AUTH_CAPABILITY,
  [INTERACTIVE_AUTH_COMMANDS.close]: INTERACTIVE_AUTH_CAPABILITY,
  [SIMULCAST_RELAY_COMMANDS.install]: SIMULCAST_RELAY_CAPABILITY,
  [SIMULCAST_RELAY_COMMANDS.configure]: SIMULCAST_RELAY_CAPABILITY,
  [SIMULCAST_RELAY_COMMANDS.status]: SIMULCAST_RELAY_CAPABILITY,
});

function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization,content-type,x-ekodi-device-id',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

function json(data, status = 200, request, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...corsHeaders(request, env),
    },
  });
}

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS device_enrollments (
      id TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      created_by INTEGER,
      used_at TEXT,
      device_id TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_registry (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      platform TEXT NOT NULL,
      hostname TEXT NOT NULL DEFAULT '',
      os_version TEXT NOT NULL DEFAULT '',
      agent_version TEXT NOT NULL DEFAULT '',
      token_hash TEXT NOT NULL UNIQUE,
      capabilities_json TEXT NOT NULL DEFAULT '{}',
      settings_json TEXT NOT NULL DEFAULT '{}',
      diagnostics_json TEXT NOT NULL DEFAULT '{}',
      diagnostics_at TEXT,
      profile_name TEXT NOT NULL DEFAULT '',
      last_seen_at TEXT,
      enrolled_at TEXT NOT NULL,
      enrolled_by INTEGER,
      revoked_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_commands (
      id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      command_type TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'queued',
      issued_at TEXT NOT NULL,
      issued_by INTEGER,
      claimed_at TEXT,
      completed_at TEXT,
      result_json TEXT NOT NULL DEFAULT '{}',
      FOREIGN KEY (device_id) REFERENCES device_registry(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_stream_sessions (
      id TEXT PRIMARY KEY,
      command_id TEXT NOT NULL UNIQUE,
      device_id TEXT NOT NULL,
      external_id TEXT NOT NULL,
      secret_hash TEXT NOT NULL,
      public_base TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      completed_at TEXT,
      FOREIGN KEY (device_id) REFERENCES device_registry(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_execution_profiles (
      device_id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      device_group TEXT NOT NULL DEFAULT 'general',
      max_concurrency INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      updated_by INTEGER,
      FOREIGN KEY (device_id) REFERENCES device_registry(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_jobs (
      id TEXT PRIMARY KEY,
      command_type TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      tenant_id TEXT NOT NULL DEFAULT '',
      target_group TEXT NOT NULL DEFAULT 'general',
      priority INTEGER NOT NULL DEFAULT 50,
      status TEXT NOT NULL DEFAULT 'queued',
      requested_at TEXT NOT NULL,
      requested_by INTEGER,
      assigned_device_id TEXT,
      assigned_command_id TEXT,
      assigned_at TEXT,
      completed_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT ''
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_enrollment_profiles (
      enrollment_id TEXT PRIMARY KEY,
      device_type TEXT NOT NULL DEFAULT 'pc',
      label TEXT NOT NULL DEFAULT '',
      location_label TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (enrollment_id) REFERENCES device_enrollments(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_management_profiles (
      device_id TEXT PRIMARY KEY,
      device_type TEXT NOT NULL DEFAULT 'pc',
      management_mode TEXT NOT NULL DEFAULT 'managed',
      location_label TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      updated_by INTEGER,
      FOREIGN KEY (device_id) REFERENCES device_registry(id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS device_inventory (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      device_type TEXT NOT NULL,
      management_mode TEXT NOT NULL DEFAULT 'observe',
      location_label TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      created_by INTEGER,
      updated_at TEXT NOT NULL,
      archived_at TEXT
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_device_enrollments_expiry ON device_enrollments(expires_at, used_at)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_device_registry_last_seen ON device_registry(last_seen_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_device_commands_queue ON device_commands(device_id, status, issued_at)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_device_stream_sessions_expiry ON device_stream_sessions(status, expires_at)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_device_jobs_queue ON device_jobs(status, priority DESC, requested_at)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_device_inventory_type ON device_inventory(device_type, archived_at)'),
  ]);
}

async function sha256(value) {
  const data = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes = 16) {
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return [...value].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

async function adminSession(request, env) {
  const url = new URL(request.url);
  url.pathname = '/api/session';
  url.search = '';
  const response = await authWorker.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers }), env);
  if (!response.ok) return { response };
  return { response, session: await response.clone().json() };
}

async function adminId(env, session) {
  const row = await env.DB.prepare('SELECT id FROM admins WHERE email = ?').bind(session.email).first();
  return row?.id || null;
}

async function audit(env, session, action, resource, detail = '') {
  const id = await adminId(env, session);
  await env.DB.prepare(`INSERT INTO audit_logs
    (admin_id, action, resource, detail, created_at)
    VALUES (?, ?, ?, ?, ?)`)
    .bind(id, action, resource, String(detail).slice(0, 500), new Date().toISOString()).run();
}

function safeText(value, max = 120) {
  return String(value || '').trim().slice(0, max);
}

function parseJson(value, fallback = {}) {
  try { return JSON.parse(value || '{}'); } catch { return fallback; }
}

function safeJsonObject(value, max = 8000, fallback = '{}') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
  const encoded = JSON.stringify(value);
  return encoded.length <= max ? encoded : fallback;
}

function normalizeDeviceType(value) {
  const type = safeText(value || 'pc', 24).toLowerCase();
  return DEVICE_TYPE_POLICIES[type] ? type : 'other';
}

function deviceTypePolicy(value) {
  return DEVICE_TYPE_POLICIES[normalizeDeviceType(value)];
}

function deviceCatalog() {
  return Object.entries(DEVICE_TYPE_POLICIES).map(([id, policy]) => ({
    id,
    label: policy.label,
    icon: policy.icon,
    managementMode: policy.managementMode,
    enrollment: policy.enrollment,
    remoteCommandLevel: policy.remoteCommandLevel,
    autoExecution: policy.autoExecution,
    description: policy.description,
  }));
}

function commandAllowedForDeviceType(deviceType, commandType) {
  const allowed = deviceTypePolicy(deviceType).allowedCommands;
  return allowed === '*' || allowed.includes(commandType);
}

function sanitizeCommandPayload(type, rawPayload) {
  const policy = COMMAND_POLICIES[type];
  if (!policy?.payload) return {};
  if (policy.payload === 'simulcast-relay') return sanitizeSimulcastRelayPayload(rawPayload || {});
  if (policy.payload === 'startup-item') {
    const itemId = safeText(rawPayload?.itemId, 80).toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(itemId)) throw new Error('STARTUP_ITEM_INVALID');
    return { itemId };
  }
  if (policy.payload === 'isolated-desktop-task') {
    const operation=safeText(rawPayload?.operation || '',80);
    const text=safeText(rawPayload?.text || '',80);
    if(operation!=='ui.text.roundtrip') throw new Error('ISOLATED_DESKTOP_OPERATION_INVALID');
    if(!/^EKODI_SESSION_[A-Z0-9_-]{8,64}$/.test(text)) throw new Error('ISOLATED_DESKTOP_TEXT_INVALID');
    return {operation,text};
  }
  if (policy.payload === 'background-browser-task') {
    const pathValue=safeText(rawPayload?.path || '/',600);
    const deviceProfile=safeText(rawPayload?.deviceProfile || 'desktop',40);
    if(!pathValue.startsWith('/')||pathValue.startsWith('//')||/[\u0000-\u001f]/.test(pathValue)) throw new Error('BROWSER_PATH_INVALID');
    if(!['compact-mobile','mobile-portrait','mobile-landscape','tablet','desktop'].includes(deviceProfile)) throw new Error('BROWSER_DEVICE_PROFILE_INVALID');
    let target;
    try { target=new URL(pathValue,'https://ekodi.kr/'); } catch { throw new Error('BROWSER_PATH_INVALID'); }
    if(target.protocol!=='https:'||target.hostname!=='ekodi.kr'||target.username||target.password||target.port) throw new Error('BROWSER_TARGET_INVALID');
    return {
      path:target.pathname+target.search+target.hash,
      deviceProfile,
      executionMode:'background-only',
      createUserBrowserTab:false,
      closeOwnedSurfaceOnComplete:true,
      closeOwnedSurfaceOnAuthRequired:true,
      preserveUserOwnedSurfaces:true,
    };
  }
  if (policy.payload === 'github-pr-readonly') {
    const rawPr=rawPayload?.pr;
    const n=Number(rawPr);
    if(!Number.isSafeInteger(n)||n<1||n>999999||String(rawPr)!==String(n)) throw new Error('BROWSER_GITHUB_PR_INVALID');
    return {
      pr:n,
      executionMode:'background-only',
      createUserBrowserTab:false,
      closeOwnedSurfaceOnComplete:true,
      closeOwnedSurfaceOnAuthRequired:true,
      preserveUserOwnedSurfaces:true,
      mutationMode:'read-only',
      loginMode:'never',
    };
  }
  if (policy.payload === 'interactive-auth') return sanitizeInteractiveAuthPayload(type, rawPayload || {});
  if (policy.payload === 'camera-stream') {
    const externalId=safeText(rawPayload?.externalId,100).toLowerCase();
    const sessionId=safeText(rawPayload?.sessionId,80).toLowerCase();
    const sessionSecret=safeText(rawPayload?.sessionSecret,64).toLowerCase();
    const expiresAt=safeText(rawPayload?.expiresAt,40);
    if(!/^[a-z0-9][a-z0-9._-]{0,99}$/.test(externalId)||!/^str_[a-f0-9-]{36}$/.test(sessionId)||!/^[a-f0-9]{48}$/.test(sessionSecret)) throw new Error('CAMERA_STREAM_INVALID');
    const expiry=new Date(expiresAt).getTime(); if(!Number.isFinite(expiry)||expiry<=Date.now()||expiry>Date.now()+STREAM_SESSION_TTL_MS+5000) throw new Error('CAMERA_STREAM_EXPIRY_INVALID');
    return {externalId,sessionId,sessionSecret,expiresAt};
  }
  return {};
}


function sanitizeProviderPublicBase(value, env) {
  const raw=safeText(value,300); if(!raw)return '';
  let url; try{url=new URL(raw);}catch{return '';}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return '';
  const suffixes=String(env.DEVICE_BRIDGE_ALLOWED_HOST_SUFFIXES||'.ekodi.kr').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  const host=url.hostname.toLowerCase(); if(!suffixes.some(x=>host===x.replace(/^\./,'')||host.endsWith(x)))return '';
  url.pathname=url.pathname.replace(/\/$/,''); return url.toString().replace(/\/$/,'');
}
function sanitizeTapoProviderDevices(rawDevices,bridgeId){
  if(!Array.isArray(rawDevices))return []; const devices=[];
  for(const raw of rawDevices.slice(0,32)){try{const p=projectTapoDeviceForCloud(raw,bridgeId);assertSafeTapoCloudProjection(p);devices.push(p);}catch{}}
  return devices;
}
function providerCamera(settings,externalId){
  const devices=Array.isArray(settings?.providerBridge?.devices)?settings.providerBridge.devices:[];
  return devices.find(x=>x.externalId===externalId&&x.type==='camera')||null;
}

function statusFor(lastSeenAt, revokedAt) {
  if (revokedAt) return 'revoked';
  if (!lastSeenAt) return 'enrolled';
  const age = Date.now() - new Date(lastSeenAt).getTime();
  if (age <= DEVICE_ONLINE_MS) return 'online';
  if (age <= DEVICE_STALE_MS) return 'stale';
  return 'offline';
}

function numberOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function deviceHealth(settings = {}, diagnostics = {}) {
  const light = settings.health || {};
  const system = diagnostics.system || light.system || {};
  const storage = diagnostics.storage || light.storage || {};
  const network = diagnostics.network || {};
  const printers = diagnostics.printers || {};
  const startup = diagnostics.startup || {};
  const updates = diagnostics.updates || {};
  let score = 100;
  const recommendations = [];

  const cpu = numberOrNull(system.cpuLoadPct);
  const memory = numberOrNull(system.memoryUsedPct);
  const volumes = Array.isArray(storage.volumes) ? storage.volumes : [];
  const freeValues = volumes.map(volume => numberOrNull(volume.freePct)).filter(value => value !== null);
  const minFree = freeValues.length ? Math.min(...freeValues) : null;
  const pending = numberOrNull(updates.pendingCount) || 0;
  const startupCount = numberOrNull(startup.count) || 0;
  const printerIssues = numberOrNull(printers.issueCount) || 0;

  if (cpu !== null && cpu >= 90) score -= 15;
  else if (cpu !== null && cpu >= 75) score -= 7;
  if (memory !== null && memory >= 90) score -= 20;
  else if (memory !== null && memory >= 80) score -= 10;
  if (minFree !== null && minFree <= 10) score -= 25;
  else if (minFree !== null && minFree <= 20) score -= 10;
  if (network.apiReachable === false || network.dnsOk === false) score -= 20;
  if (printerIssues > 0) score -= Math.min(10, printerIssues * 3);
  if (pending > 0) score -= Math.min(15, pending * 2);

  if (minFree !== null && minFree <= 20) recommendations.push({
    level: minFree <= 10 ? 'high' : 'medium',
    title: '저장공간 정리가 필요합니다.',
    detail: `가장 여유가 적은 드라이브의 남은 공간이 ${Math.round(minFree)}%입니다.`,
    action: 'maintenance.temp_cleanup',
  });
  if (memory !== null && memory >= 80) recommendations.push({
    level: memory >= 90 ? 'high' : 'medium',
    title: '메모리 사용량이 높습니다.',
    detail: `현재 메모리 사용률이 약 ${Math.round(memory)}%입니다. 전체 진단으로 원인을 더 확인하세요.`,
    action: 'diagnostics.collect',
  });
  if (pending > 0) recommendations.push({
    level: 'medium',
    title: 'Windows 업데이트가 대기 중입니다.',
    detail: `${pending}개의 소프트웨어 업데이트가 확인되었습니다. 자동 재부팅 없이 설치할 수 있습니다.`,
    action: 'updates.install',
  });
  if (startupCount >= 12) recommendations.push({
    level: 'low',
    title: '시작 프로그램이 많습니다.',
    detail: `${startupCount}개의 시작 항목이 감지되었습니다. 필요한 항목만 남길 수 있습니다.`,
    action: 'startup.scan',
  });
  if (network.apiReachable === false || network.dnsOk === false) recommendations.push({
    level: 'high',
    title: '네트워크 연결을 점검해야 합니다.',
    detail: 'DNS 또는 EKODI API 연결 확인에 실패했습니다.',
    action: 'network.diagnose',
  });
  if (printerIssues > 0) recommendations.push({
    level: 'medium',
    title: '프린터 상태 확인이 필요합니다.',
    detail: `${printerIssues}개의 프린터 또는 인쇄 대기열 문제가 감지되었습니다.`,
    action: 'printers.diagnose',
  });
  if (settings.protocolRegistered === false) recommendations.push({
    level: 'low',
    title: '원클릭 PC 연결 기능을 업데이트할 수 있습니다.',
    detail: 'EKODI 전용 연결 프로토콜이 아직 등록되지 않았습니다.',
    action: 'agent.self_update',
  });

  score = Math.max(0, Math.min(100, score));
  return {
    score,
    label: score >= 90 ? '좋음' : score >= 75 ? '관찰' : score >= 55 ? '주의' : '점검 필요',
    recommendations: recommendations.slice(0, 6),
  };
}

// Interactive auth receipts have their own strict allowlist projection.
function projectCommandResult(result = {}, commandType = '') {
  return {
    ...summarizeInteractiveAuthResult(commandType, result),
    ...(result?.message !== undefined ? { message: safeText(result.message, 300) } : {}),
  };
}

const SAFE_LOCALAI_DIAGNOSTIC_CODES = [
  'not_checked','api_ready','process_not_running','loopback_port_not_listening',
  'wrong_bind','port_bound_unresponsive','api_timeout',
  'version_response_invalid','api_unavailable_unclassified'
];
const safeLocalAiDiagnostic = value =>
  SAFE_LOCALAI_DIAGNOSTIC_CODES.includes(value) ? value : 'unclassified';

export function summarizeCommandResult(result = {}, commandType = '') {
  const summary = {};
  // Expose only a bounded version for approved native Agent self-update receipts.
  if (commandType === 'agent.self_update' && result?.version !== undefined)
    summary.version = safeText(result.version, 32);
  if (String(commandType).startsWith('simulcast.relay.')) summary.simulcastRelay = summarizeSimulcastRelayResult(result?.simulcastRelay || result || {});
  const finiteNumber = value => value === null || value === undefined || value === ''
    ? null
    : (Number.isFinite(Number(value)) ? Number(value) : null);
  for (const key of ['message', 'freedMB', 'pendingCount', 'installedCount', 'failedCount', 'rebootRequired', 'profile']) {
    if (result[key] !== undefined) summary[key] = result[key];
  }
  // The Agent returns only aggregate cleanup proof. Project the removed file
  // COUNT for this exact allowlisted command, without exposing file names or
  // paths, or treating a missing/malformed count as a measured zero.
  if (String(commandType).startsWith('file_extensions.') && result?.fileExtensions && typeof result.fileExtensions === 'object') {
    const state = result.fileExtensions;
    summary.fileExtensions = {
      visibility: ['shown', 'hidden', 'unconfigured'].includes(state.visibility) ? state.visibility : 'unknown',
      canRestore: state.canRestore === true,
      checkedAt: safeText(state.checkedAt, 40),
    };
  }
  if (commandType === 'maintenance.temp_cleanup') {
    const removedFiles = finiteNumber(result.removedFiles);
    if (removedFiles !== null && Number.isSafeInteger(removedFiles) && removedFiles >= 0)
      summary.removedFiles = removedFiles;
  }
  // Explicitly project only bounded proof fields. Never expose the full
  // Device Agent result, host environment, provider credentials, or model output.
  if (result.localAiProof && typeof result.localAiProof === 'object') {
    const proof = result.localAiProof;
    const oneOf = (value, values, fallback) => values.includes(value) ? value : fallback;
    summary.localAiProof = {
      checkedAt: safeText(proof.checkedAt, 45),
      ollamaApi: oneOf(proof.ollamaApi, ['ready', 'unavailable'], 'unknown'),
      ollamaVersion: safeText(proof.ollamaVersion, 70),
      // Only closed categorical diagnostics may cross the authenticated API.
      // Never return process IDs, executable paths, raw exceptions, or AI output.

      ollamaProcess: oneOf(proof.ollamaProcess, ['running','not_running','unknown'], 'unknown'),
      ollamaSocket: oneOf(proof.ollamaSocket, ['listening','not_listening','timeout','unknown'], 'unknown'),
      ollamaBind: oneOf(proof.ollamaBind, ['listener_present','other_address_only','not_listening','unknown'], 'unknown'),
      ollamaService: oneOf(proof.ollamaService, ['running','stopped','not_registered','unknown'], 'unknown'),
      selectedModel: oneOf(proof.selectedModel, ['qwen2.5-coder:1.5b', 'qwen3:0.6b', ''], ''),
      inference: oneOf(proof.inference, ['passed', 'not_checked', 'nonmatching_response', 'approved_model_missing', 'api_error_or_timeout', 'empty_or_incomplete_response'], 'unknown'),
      claudeCli: oneOf(proof.claudeCli, ['visible_in_agent_context', 'not_visible_to_agent'], 'unknown'),
      claudeAuth: 'requires_interactive_user_verification',
      credentialCollection: proof.credentialCollection === true,
      executionMode: 'fixed_loopback_api',
    };
    // Absence of a category on an older signed native receipt must not turn
    // otherwise genuine passed inference into an invented diagnostic failure.
    if (proof.diagnosticCode !== undefined)
      summary.localAiProof.diagnosticCode = safeLocalAiDiagnostic(proof.diagnosticCode);
  }
  if (result.desktopSessionCanary && typeof result.desktopSessionCanary === 'object') {
    summary.desktopSessionCanary = {
      ok: result.desktopSessionCanary.ok === true,
      mode: safeText(result.desktopSessionCanary.mode, 100),
      provider: safeText(result.desktopSessionCanary.provider, 100),
      routingPolicy: safeText(result.desktopSessionCanary.routingPolicy, 100),
      backendPolicy: safeText(result.desktopSessionCanary.backendPolicy, 120),
      agentVersion: safeText(result.desktopSessionCanary.agentVersion, 40),
      guestAgentVersion: safeText(result.desktopSessionCanary.guestAgentVersion, 40),
      executorVersion: safeText(result.desktopSessionCanary.executorVersion, 40),
      backend: safeText(result.desktopSessionCanary.backend, 80),
      sessionType: safeText(result.desktopSessionCanary.sessionType, 40),
      operation: safeText(result.desktopSessionCanary.operation, 80),
      receiptSha256: safeText(result.desktopSessionCanary.receiptSha256, 80),
      inputSha256: safeText(result.desktopSessionCanary.inputSha256, 80),
      outputSha256: safeText(result.desktopSessionCanary.outputSha256, 80),
      textLength: finiteNumber(result.desktopSessionCanary.textLength),
      executedAsSystem: result.desktopSessionCanary.executedAsSystem === true,
      noNetworkAdapter: result.desktopSessionCanary.noNetworkAdapter === true,
      noActiveNetwork: result.desktopSessionCanary.noActiveNetwork === true,
      hostInteractiveDesktopUsed: result.desktopSessionCanary.hostInteractiveDesktopUsed === true,
      sharedInteractiveDesktop: result.desktopSessionCanary.sharedInteractiveDesktop === true,
      semanticUiAutomation: result.desktopSessionCanary.semanticUiAutomation === true,
      lowLevelInputInjection: result.desktopSessionCanary.lowLevelInputInjection === true,
      clipboardShared: result.desktopSessionCanary.clipboardShared === true,
      credentialCollection: result.desktopSessionCanary.credentialCollection === true,
      hostProfileMounted: result.desktopSessionCanary.hostProfileMounted === true,
      valuePatternAvailable: result.desktopSessionCanary.valuePatternAvailable === true,
      invokePatternAvailable: result.desktopSessionCanary.invokePatternAvailable === true,
      valueSet: result.desktopSessionCanary.valueSet === true,
      controlInvoked: result.desktopSessionCanary.controlInvoked === true,
      roundTripMatched: result.desktopSessionCanary.roundTripMatched === true,
      resultCode: safeText(result.desktopSessionCanary.resultCode, 80),
      windowClosed: result.desktopSessionCanary.windowClosed === true,
      mutationScope: safeText(result.desktopSessionCanary.mutationScope, 80),
      vmReachedRunning: result.desktopSessionCanary.vmReachedRunning === true,
      heartbeatObserved: result.desktopSessionCanary.heartbeatObserved === true,
      networkAttached: result.desktopSessionCanary.networkAttached === true,
      ephemeralDifferencingDisk: result.desktopSessionCanary.ephemeralDifferencingDisk === true,
      baseDiskWriteForbidden: result.desktopSessionCanary.baseDiskWriteForbidden === true,
      sessionVmRemoved: result.desktopSessionCanary.sessionVmRemoved === true,
      sessionDiskRemoved: result.desktopSessionCanary.sessionDiskRemoved === true,
      checkedAt: safeText(result.desktopSessionCanary.checkedAt, 64),
    };
  }
  if (result.desktopSession && typeof result.desktopSession === 'object') {
    summary.desktopSession = {
      ok: result.desktopSession.ok === true,
      mode: safeText(result.desktopSession.mode, 100),
      provider: safeText(result.desktopSession.provider, 100),
      routingPolicy: safeText(result.desktopSession.routingPolicy, 100),
      backendPolicy: safeText(result.desktopSession.backendPolicy, 120),
      agentVersion: safeText(result.desktopSession.agentVersion, 40),
      guestAgentVersion: safeText(result.desktopSession.guestAgentVersion, 40),
      executorVersion: safeText(result.desktopSession.executorVersion, 40),
      backend: safeText(result.desktopSession.backend, 80),
      sessionType: safeText(result.desktopSession.sessionType, 40),
      operation: safeText(result.desktopSession.operation, 80),
      receiptSha256: safeText(result.desktopSession.receiptSha256, 80),
      inputSha256: safeText(result.desktopSession.inputSha256, 80),
      outputSha256: safeText(result.desktopSession.outputSha256, 80),
      textLength: finiteNumber(result.desktopSession.textLength),
      executedAsSystem: result.desktopSession.executedAsSystem === true,
      noNetworkAdapter: result.desktopSession.noNetworkAdapter === true,
      noActiveNetwork: result.desktopSession.noActiveNetwork === true,
      hostInteractiveDesktopUsed: result.desktopSession.hostInteractiveDesktopUsed === true,
      sharedInteractiveDesktop: result.desktopSession.sharedInteractiveDesktop === true,
      semanticUiAutomation: result.desktopSession.semanticUiAutomation === true,
      lowLevelInputInjection: result.desktopSession.lowLevelInputInjection === true,
      clipboardShared: result.desktopSession.clipboardShared === true,
      credentialCollection: result.desktopSession.credentialCollection === true,
      hostProfileMounted: result.desktopSession.hostProfileMounted === true,
      valuePatternAvailable: result.desktopSession.valuePatternAvailable === true,
      invokePatternAvailable: result.desktopSession.invokePatternAvailable === true,
      valueSet: result.desktopSession.valueSet === true,
      controlInvoked: result.desktopSession.controlInvoked === true,
      roundTripMatched: result.desktopSession.roundTripMatched === true,
      resultCode: safeText(result.desktopSession.resultCode, 80),
      windowClosed: result.desktopSession.windowClosed === true,
      mutationScope: safeText(result.desktopSession.mutationScope, 80),
      vmReachedRunning: result.desktopSession.vmReachedRunning === true,
      heartbeatObserved: result.desktopSession.heartbeatObserved === true,
      networkAttached: result.desktopSession.networkAttached === true,
      ephemeralDifferencingDisk: result.desktopSession.ephemeralDifferencingDisk === true,
      baseDiskWriteForbidden: result.desktopSession.baseDiskWriteForbidden === true,
      sessionVmRemoved: result.desktopSession.sessionVmRemoved === true,
      sessionDiskRemoved: result.desktopSession.sessionDiskRemoved === true,
      checkedAt: safeText(result.desktopSession.checkedAt, 64),
    };
  }
  if (result.desktopUiCanary && typeof result.desktopUiCanary === 'object') {
    summary.desktopUiCanary = {
      ok: result.desktopUiCanary.ok === true,
      mode: safeText(result.desktopUiCanary.mode, 100),
      provider: safeText(result.desktopUiCanary.provider, 100),
      routingPolicy: safeText(result.desktopUiCanary.routingPolicy, 100),
      backendPolicy: safeText(result.desktopUiCanary.backendPolicy, 120),
      agentVersion: safeText(result.desktopUiCanary.agentVersion, 40),
      guestAgentVersion: safeText(result.desktopUiCanary.guestAgentVersion, 40),
      backend: safeText(result.desktopUiCanary.backend, 80),
      sessionType: safeText(result.desktopUiCanary.sessionType, 40),
      sessionId: safeText(result.desktopUiCanary.sessionId, 80),
      taskId: safeText(result.desktopUiCanary.taskId, 80),
      taskType: safeText(result.desktopUiCanary.taskType, 80),
      receiptSha256: safeText(result.desktopUiCanary.receiptSha256, 80),
      executedAsSystem: result.desktopUiCanary.executedAsSystem === true,
      noNetworkAdapter: result.desktopUiCanary.noNetworkAdapter === true,
      noActiveNetwork: result.desktopUiCanary.noActiveNetwork === true,
      guestUiSurfaceUsed: result.desktopUiCanary.guestUiSurfaceUsed === true,
      hostInteractiveDesktopUsed: result.desktopUiCanary.hostInteractiveDesktopUsed === true,
      sharedInteractiveDesktop: result.desktopUiCanary.sharedInteractiveDesktop === true,
      semanticUiAutomation: result.desktopUiCanary.semanticUiAutomation === true,
      lowLevelInputInjection: result.desktopUiCanary.lowLevelInputInjection === true,
      clipboardShared: result.desktopUiCanary.clipboardShared === true,
      credentialCollection: result.desktopUiCanary.credentialCollection === true,
      hostProfileMounted: result.desktopUiCanary.hostProfileMounted === true,
      syntheticUiOnly: result.desktopUiCanary.syntheticUiOnly === true,
      windowHandleObserved: result.desktopUiCanary.windowHandleObserved === true,
      windowFound: result.desktopUiCanary.windowFound === true,
      buttonFound: result.desktopUiCanary.buttonFound === true,
      invokePatternAvailable: result.desktopUiCanary.invokePatternAvailable === true,
      controlInvoked: result.desktopUiCanary.controlInvoked === true,
      resultCode: safeText(result.desktopUiCanary.resultCode, 80),
      windowClosed: result.desktopUiCanary.windowClosed === true,
      mutationScope: safeText(result.desktopUiCanary.mutationScope, 80),
      vmReachedRunning: result.desktopUiCanary.vmReachedRunning === true,
      heartbeatObserved: result.desktopUiCanary.heartbeatObserved === true,
      networkAttached: result.desktopUiCanary.networkAttached === true,
      ephemeralDifferencingDisk: result.desktopUiCanary.ephemeralDifferencingDisk === true,
      baseDiskWriteForbidden: result.desktopUiCanary.baseDiskWriteForbidden === true,
      sessionVmRemoved: result.desktopUiCanary.sessionVmRemoved === true,
      sessionDiskRemoved: result.desktopUiCanary.sessionDiskRemoved === true,
      checkedAt: safeText(result.desktopUiCanary.checkedAt, 64),
    };
  }
  if (result.desktopGuestCanary && typeof result.desktopGuestCanary === 'object') {
    summary.desktopGuestCanary = {
      ok: result.desktopGuestCanary.ok === true,
      mode: safeText(result.desktopGuestCanary.mode, 100),
      provider: safeText(result.desktopGuestCanary.provider, 100),
      routingPolicy: safeText(result.desktopGuestCanary.routingPolicy, 100),
      backendPolicy: safeText(result.desktopGuestCanary.backendPolicy, 120),
      agentVersion: safeText(result.desktopGuestCanary.agentVersion, 40),
      guestAgentVersion: safeText(result.desktopGuestCanary.guestAgentVersion, 40),
      backend: safeText(result.desktopGuestCanary.backend, 80),
      sessionType: safeText(result.desktopGuestCanary.sessionType, 40),
      sessionId: safeText(result.desktopGuestCanary.sessionId, 80),
      taskId: safeText(result.desktopGuestCanary.taskId, 80),
      taskType: safeText(result.desktopGuestCanary.taskType, 80),
      receiptSha256: safeText(result.desktopGuestCanary.receiptSha256, 80),
      executedAsSystem: result.desktopGuestCanary.executedAsSystem === true,
      guestSessionId: finiteNumber(result.desktopGuestCanary.guestSessionId),
      noNetworkAdapter: result.desktopGuestCanary.noNetworkAdapter === true,
      noActiveNetwork: result.desktopGuestCanary.noActiveNetwork === true,
      interactiveDesktopUsed: result.desktopGuestCanary.interactiveDesktopUsed === true,
      sharedInteractiveDesktop: result.desktopGuestCanary.sharedInteractiveDesktop === true,
      clipboardShared: result.desktopGuestCanary.clipboardShared === true,
      userInputInjection: result.desktopGuestCanary.userInputInjection === true,
      credentialCollection: result.desktopGuestCanary.credentialCollection === true,
      hostProfileMounted: result.desktopGuestCanary.hostProfileMounted === true,
      mutationScope: safeText(result.desktopGuestCanary.mutationScope, 80),
      vmReachedRunning: result.desktopGuestCanary.vmReachedRunning === true,
      heartbeatObserved: result.desktopGuestCanary.heartbeatObserved === true,
      networkAttached: result.desktopGuestCanary.networkAttached === true,
      ephemeralDifferencingDisk: result.desktopGuestCanary.ephemeralDifferencingDisk === true,
      baseDiskWriteForbidden: result.desktopGuestCanary.baseDiskWriteForbidden === true,
      sessionVmRemoved: result.desktopGuestCanary.sessionVmRemoved === true,
      sessionDiskRemoved: result.desktopGuestCanary.sessionDiskRemoved === true,
      checkedAt: safeText(result.desktopGuestCanary.checkedAt, 64),
    };
  }
  if (result.desktopCanary && typeof result.desktopCanary === 'object') {
    summary.desktopCanary = {
      ok: result.desktopCanary.ok === true,
      mode: safeText(result.desktopCanary.mode, 80),
      provider: safeText(result.desktopCanary.provider, 100),
      routingPolicy: safeText(result.desktopCanary.routingPolicy, 100),
      backendPolicy: safeText(result.desktopCanary.backendPolicy, 120),
      agentVersion: safeText(result.desktopCanary.agentVersion, 40),
      backend: safeText(result.desktopCanary.backend, 80),
      sessionType: safeText(result.desktopCanary.sessionType, 40),
      sessionId: safeText(result.desktopCanary.sessionId, 80),
      baseVmName: safeText(result.desktopCanary.baseVmName, 80),
      baseVmGeneration: finiteNumber(result.desktopCanary.baseVmGeneration),
      baseDiskPathSha256: safeText(result.desktopCanary.baseDiskPathSha256, 80),
      headless: result.desktopCanary.headless === true,
      networkAttached: result.desktopCanary.networkAttached === true,
      sharedInteractiveDesktop: result.desktopCanary.sharedInteractiveDesktop === true,
      clipboardShared: result.desktopCanary.clipboardShared === true,
      userInputInjection: result.desktopCanary.userInputInjection === true,
      credentialCollection: result.desktopCanary.credentialCollection === true,
      ephemeralDifferencingDisk: result.desktopCanary.ephemeralDifferencingDisk === true,
      baseDiskWriteForbidden: result.desktopCanary.baseDiskWriteForbidden === true,
      secureBootRequested: result.desktopCanary.secureBootRequested === true,
      vmReachedRunning: result.desktopCanary.vmReachedRunning === true,
      boundedStartWaitSeconds: finiteNumber(result.desktopCanary.boundedStartWaitSeconds),
      sessionVmRemoved: result.desktopCanary.sessionVmRemoved === true,
      sessionDiskRemoved: result.desktopCanary.sessionDiskRemoved === true,
      checkedAt: safeText(result.desktopCanary.checkedAt, 64),
    };
  }
  if (result.hyperVPreparation && typeof result.hyperVPreparation === 'object') {
    const proof = result.hyperVPreparation;
    summary.hyperVPreparation = {
      schemaVersion: proof.schemaVersion === 1 ? 1 : 0,
      targetAlias: proof.targetAlias === 'user2' ? 'user2' : '',
      firmwareVirtualizationEnabled: proof.firmwareVirtualizationEnabled === true,
      hyperVState: ['Enabled','Disabled','EnablePending','DisablePending','Unavailable'].includes(proof.hyperVState)
        ? proof.hyperVState : 'unknown',
      hyperVModuleAvailable: proof.hyperVModuleAvailable === true,
      baseVmPresent: proof.baseVmPresent === true,
      administrator: proof.administrator === true,
      featureEnableRequested: proof.featureEnableRequested === true,
      featureChanged: proof.featureChanged === true,
      rebootPerformed: proof.rebootPerformed === true,
      rebootMayBeRequired: proof.rebootMayBeRequired === true,
      guestExecutionAuthorized: proof.guestExecutionAuthorized === true,
      checkedAt: safeText(proof.checkedAt, 64),
    };
  }
  if (result.desktopProbe && typeof result.desktopProbe === 'object') {
    summary.desktopProbe = {
      ok: result.desktopProbe.ok === true,
      mode: safeText(result.desktopProbe.mode, 80),
      provider: safeText(result.desktopProbe.provider, 100),
      routingPolicy: safeText(result.desktopProbe.routingPolicy, 100),
      backendPolicy: safeText(result.desktopProbe.backendPolicy, 120),
      agentVersion: safeText(result.desktopProbe.agentVersion, 40),
      virtualizationFirmwareEnabled: result.desktopProbe.virtualizationFirmwareEnabled === true,
      hyperVState: safeText(result.desktopProbe.hyperVState, 40),
      hyperVPowerShellAvailable: result.desktopProbe.hyperVPowerShellAvailable === true,
      baseVmName: safeText(result.desktopProbe.baseVmName, 80),
      baseVmPresent: result.desktopProbe.baseVmPresent === true,
      windowsSandboxState: safeText(result.desktopProbe.windowsSandboxState, 40),
      windowsSandboxPresent: result.desktopProbe.windowsSandboxPresent === true,
      windowsSandboxForegroundOnly: result.desktopProbe.windowsSandboxForegroundOnly === true,
      windowsSandboxAcceptedForActivation: result.desktopProbe.windowsSandboxAcceptedForActivation === true,
      recommendedBackend: safeText(result.desktopProbe.recommendedBackend, 100),
      headlessBackendReady: result.desktopProbe.headlessBackendReady === true,
      isolatedDesktopActivationReady: result.desktopProbe.isolatedDesktopActivationReady === true,
      sharedInteractiveDesktop: result.desktopProbe.sharedInteractiveDesktop === true,
      userInputInjection: result.desktopProbe.userInputInjection === true,
      clipboardShared: result.desktopProbe.clipboardShared === true,
      credentialCollection: result.desktopProbe.credentialCollection === true,
      gapReason: safeText(result.desktopProbe.gapReason, 100),
      checkedAt: safeText(result.desktopProbe.checkedAt, 64),
    };
  }
  if (result.browserWorker && typeof result.browserWorker === 'object') {
    summary.browserWorker = {
      ok: result.browserWorker.ok === true,
      mode: safeText(result.browserWorker.mode, 60),
      virtualizationProvider: safeText(result.browserWorker.virtualizationProvider, 100),
      routingPolicy: safeText(result.browserWorker.routingPolicy, 100),
      agentVersion: safeText(result.browserWorker.agentVersion, 40),
      taskId: safeText(result.browserWorker.taskId, 80),
      browser: safeText(result.browserWorker.browser, 80),
      url: safeText(result.browserWorker.url, 300),
      deviceProfile: safeText(result.browserWorker.deviceProfile, 40),
      viewportWidth: finiteNumber(result.browserWorker.viewportWidth),
      viewportHeight: finiteNumber(result.browserWorker.viewportHeight),
      exitCode: finiteNumber(result.browserWorker.exitCode),
      contentBytes: finiteNumber(result.browserWorker.contentBytes),
      contentSha256: safeText(result.browserWorker.contentSha256, 80),
      screenshotBytes: finiteNumber(result.browserWorker.screenshotBytes),
      screenshotSha256: safeText(result.browserWorker.screenshotSha256, 80),
      dedicatedAutomationProfile: result.browserWorker.dedicatedAutomationProfile === true,
      ephemeralProfile: result.browserWorker.ephemeralProfile === true,
      profileRemoved: result.browserWorker.profileRemoved === true,
      activeUserProfileReused: result.browserWorker.activeUserProfileReused === true,
      offscreenOrHeadless: result.browserWorker.offscreenOrHeadless === true,
      focusIsolated: result.browserWorker.focusIsolated === true,
      clipboardShared: result.browserWorker.clipboardShared === true,
      userInputInjection: result.browserWorker.userInputInjection === true,
      javascriptEnabled: result.browserWorker.javascriptEnabled === true,
      mutationMode: safeText(result.browserWorker.mutationMode, 80),
      executionMode: safeText(result.browserWorker.executionMode, 40),
      outcome: safeText(result.browserWorker.outcome, 60),
      code: safeText(result.browserWorker.code, 60),
      httpStatus: finiteNumber(result.browserWorker.httpStatus),
      authRequired: result.browserWorker.authRequired === true,
      interactiveLoginOpened: result.browserWorker.interactiveLoginOpened === true,
      createUserBrowserTab: result.browserWorker.createUserBrowserTab === true,
      ownedAutomationSurfaceAutoClosed: result.browserWorker.ownedAutomationSurfaceAutoClosed === true,
      userOwnedSurfacesPreserved: result.browserWorker.userOwnedSurfacesPreserved === true,
      temporaryProfileRemoved: result.browserWorker.temporaryProfileRemoved === true,
      screenshotArtifactRemoved: result.browserWorker.screenshotArtifactRemoved === true,
      checkedAt: safeText(result.browserWorker.checkedAt, 64),
    };
  }
  if (result.browserCanary && typeof result.browserCanary === 'object') {
    summary.browserCanary = {
      ok: result.browserCanary.ok === true,
      mode: safeText(result.browserCanary.mode, 60),
      agentVersion: safeText(result.browserCanary.agentVersion, 40),
      browser: safeText(result.browserCanary.browser, 80),
      url: safeText(result.browserCanary.url, 240),
      exitCode: finiteNumber(result.browserCanary.exitCode),
      contentBytes: finiteNumber(result.browserCanary.contentBytes),
      dedicatedAutomationProfile: result.browserCanary.dedicatedAutomationProfile === true,
      offscreenOrHeadless: result.browserCanary.offscreenOrHeadless === true,
      focusIsolated: result.browserCanary.focusIsolated === true,
      clipboardShared: result.browserCanary.clipboardShared === true,
      userInputInjection: result.browserCanary.userInputInjection === true,
      checkedAt: safeText(result.browserCanary.checkedAt, 64),
    };
  }
  if (result.agent && typeof result.agent === 'object') {
    summary.agent = {
      checkedAt: safeText(result.agent.checkedAt, 64),
      version: safeText(result.agent.version, 40),
      taskState: safeText(result.agent.taskState, 40),
      persistentShell: result.agent.persistentShell === true,
      directHostMutation: result.agent.directHostMutation === true,
      foregroundUserSessionProtected: result.agent.foregroundUserSessionProtected === true,
      backgroundBrowserCanaryVerified: result.agent.backgroundBrowserCanaryVerified === true,
      backgroundBrowserReady: result.agent.backgroundBrowserReady === true,
      isolatedDesktopProbeAvailable: result.agent.isolatedDesktopProbeAvailable === true,
      isolatedDesktopCanaryVerified: result.agent.isolatedDesktopCanaryVerified === true,
      isolatedDesktopGuestCanaryVerified: result.agent.isolatedDesktopGuestCanaryVerified === true,
      isolatedDesktopUiCanaryVerified: result.agent.isolatedDesktopUiCanaryVerified === true,
      isolatedDesktopSessionCanaryVerified: result.agent.isolatedDesktopSessionCanaryVerified === true,
      isolatedDesktopReady: result.agent.isolatedDesktopReady === true,
      minimizedWindowCountsAsIsolation: result.agent.minimizedWindowCountsAsIsolation === true,
    };
    // Strictly bounded projection of EKODI-only Windows task posture.
    // Never include raw Scheduled Task arguments, executable paths, usernames, or other tasks.
    const posture = result.agent.consoleTaskPosture;
    if (posture?.mode === 'read-only' && Array.isArray(posture.tasks)) {
      const allowedNames = new Set([
        'EKODI Device Agent', 'EKODI Remote Agent Watchdog',
        'EKODI Remote Agent Watchdog Monitor', 'EKODI POS Agent'
      ]);
      const allowedStates = new Set(['Ready','Running','Disabled','Queued','not_installed','unknown']);
      const allowedQuery = new Set(['ok','task_info_unavailable','task_unavailable_or_not_installed']);
      summary.agent.consoleTaskPosture = {
        schemaVersion: 1,
        mode: 'read-only',
        checkedAt: safeText(posture.checkedAt,64),
        tasks: posture.tasks.slice(0,4).filter(item => allowedNames.has(String(item?.name||''))).map(item => ({
          name: String(item.name),
          installed: item.installed === true,
          state: allowedStates.has(String(item.state||'')) ? String(item.state) : 'unknown',
          powerShellAction: item.powerShellAction === true,
          hiddenFlag: item.hiddenFlag === true,
          nonInteractiveFlag: item.nonInteractiveFlag === true,
          interactivePrincipal: item.interactivePrincipal === true,
          systemPrincipal: item.systemPrincipal === true,
          lastRunUtc: safeText(item.lastRunUtc,64),
          lastResult: Number.isInteger(item.lastResult) && Math.abs(item.lastResult) <= 2147483647 ? item.lastResult : null,
          actionCount: Number.isInteger(item.actionCount) ? Math.max(0,Math.min(8,item.actionCount)) : 0,
          queryStatus: allowedQuery.has(String(item.queryStatus||'')) ? String(item.queryStatus) : 'unknown',
        })),
      };
    }
    const audit = result.agent.browserTaskAudit;
    if (audit && typeof audit === 'object') {
      const allow = new Set(['computer.browser.canary','computer.browser.execute','computer.browser.pr.observe']);
      const states = new Set(['running','completed','auth_required','cleanup_unverified','interrupted_unverified','failed']);
      const entries = Array.isArray(audit.recent) ? audit.recent.slice(0,20) : [];
      summary.agent.browserTaskAudit = {
        checkedAt: safeText(audit.checkedAt,64),
        count: entries.length,
        recent: entries.filter(item => allow.has(String(item?.commandType || ''))).map(item => ({
          commandKey: /^[a-f0-9]{64}$/.test(String(item.commandKey || '')) ? item.commandKey.slice(0,12) : '',
          commandType: safeText(item.commandType,48),
          launcher: item.launcher === 'ekodi-device-agent' ? 'ekodi-device-agent' : 'unknown',
          state: states.has(String(item.state || '')) ? item.state : 'cleanup_unverified',
          startedAt: safeText(item.startedAt,64),
          finishedAt: safeText(item.finishedAt,64),
          browser: ['chrome.exe','msedge.exe'].includes(String(item.browser || '').toLowerCase()) ? String(item.browser).toLowerCase() : '',
          cleanupVerified: item.cleanupVerified === true,
          ownedBrowserProcessId: Math.max(0, Math.trunc(Number(item.ownedBrowserProcessId) || 0)),
          ownedTabId: /^[a-f0-9]{1,64}$/i.test(String(item.ownedTabId || '')) ? String(item.ownedTabId) : '',
          ownedTabsObserved: Math.min(20, Math.max(0, Math.trunc(Number(item.ownedTabsObserved) || 0))),
          ownedTabsClosed: Math.min(20, Math.max(0, Math.trunc(Number(item.ownedTabsClosed) || 0))),
        })),
      };
    }
  }
  if (result.system && typeof result.system === 'object') {
    summary.system = {
      cpuLoadPct: finiteNumber(result.system.cpuLoadPct),
      memoryUsedPct: finiteNumber(result.system.memoryUsedPct),
      memoryTotalGB: finiteNumber(result.system.memoryTotalGB),
      uptimeHours: finiteNumber(result.system.uptimeHours),
      batteryPct: finiteNumber(result.system.batteryPct),
      batteryStatus: safeText(result.system.batteryStatus, 40),
      deviceClass: safeText(result.system.deviceClass, 40),
      isPortable: result.system.isPortable === true,
      autoExecutionEligible: result.system.autoExecutionEligible === true,
      error: safeText(result.system.error, 80),
    };
  }
  if (result.processes && typeof result.processes === 'object') {
    const items = Array.isArray(result.processes.items) ? result.processes.items.slice(0, 20) : [];
    summary.processes = {
      checkedAt: safeText(result.processes.checkedAt, 64),
      count: Math.max(0, Number(result.processes.count) || 0),
      error: safeText(result.processes.error, 80),
      items: items.map(item => ({
        id: Math.max(0, Number(item?.id) || 0),
        name: safeText(item?.name, 120),
        cpuSeconds: finiteNumber(item?.cpuSeconds),
        memoryMB: finiteNumber(item?.memoryMB),
      })),
    };
  }
  return summary;
}

function managementView(deviceType = 'pc', managementMode = '', locationLabel = '', source = 'agent') {
  const type = normalizeDeviceType(deviceType);
  const policy = deviceTypePolicy(type);
  return {
    type,
    label: policy.label,
    icon: policy.icon,
    mode: managementMode || (source === 'inventory' ? 'observe' : policy.managementMode),
    locationLabel: locationLabel || '',
    source,
    remoteCommandLevel: source === 'inventory' ? 'none' : policy.remoteCommandLevel,
    autoExecution: source === 'inventory' ? 'never' : policy.autoExecution,
  };
}

function serializeDevice(row, managementRow) {
  const settings = parseJson(row.settings_json);
  const diagnostics = parseJson(row.diagnostics_json);
  const management = managementView(
    managementRow?.device_type || 'pc',
    managementRow?.management_mode || '',
    managementRow?.location_label || '',
    'agent',
  );
  const health = deviceHealth(settings, diagnostics);
  health.recommendations = health.recommendations.filter(item => !item.action || commandAllowedForDeviceType(management.type, item.action));
  return {
    id: row.id,
    label: row.label,
    platform: row.platform,
    hostname: row.hostname,
    osVersion: row.os_version,
    agentVersion: row.agent_version,
    capabilities: parseJson(row.capabilities_json),
    settings,
    diagnostics,
    diagnosticsAt: row.diagnostics_at,
    profileName: row.profile_name || '',
    management,
    health,
    lastSeenAt: row.last_seen_at,
    enrolledAt: row.enrolled_at,
    revokedAt: row.revoked_at,
    status: statusFor(row.last_seen_at, row.revoked_at),
  };
}

function serializeInventory(row) {
  const management = managementView(row.device_type, row.management_mode, row.location_label, 'inventory');
  return {
    id: row.id,
    label: row.label,
    platform: 'inventory',
    hostname: '',
    osVersion: '',
    agentVersion: '',
    capabilities: {},
    settings: {},
    diagnostics: {},
    diagnosticsAt: null,
    profileName: '',
    management,
    health: {
      score: null,
      label: '연결 준비',
      recommendations: [{ level: 'low', title: '관찰 연결 준비', detail: '전용 어댑터 또는 안전한 데이터 연결 전에는 원격 제어하지 않습니다.' }],
    },
    lastSeenAt: null,
    enrolledAt: row.created_at,
    revokedAt: row.archived_at,
    status: row.archived_at ? 'revoked' : 'inventory',
    notes: row.notes || '',
  };
}

async function authenticateDevice(request, env) {
  const deviceId = safeText(request.headers.get('x-ekodi-device-id'), 100);
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!deviceId || !token) return null;
  const tokenHash = await sha256(token);
  return await env.DB.prepare(`SELECT * FROM device_registry
    WHERE id = ? AND token_hash = ? AND revoked_at IS NULL`)
    .bind(deviceId, tokenHash).first() || null;
}

async function managementProfile(env, deviceId) {
  return await env.DB.prepare('SELECT * FROM device_management_profiles WHERE device_id = ?').bind(deviceId).first();
}

async function listDevices(env) {
  const [devices, commandRows, profiles, managementRows, inventory] = await Promise.all([
    env.DB.prepare('SELECT * FROM device_registry ORDER BY enrolled_at DESC').all(),
    env.DB.prepare(`SELECT id, device_id, command_type, status, issued_at, claimed_at, completed_at, result_json
      FROM device_commands ORDER BY issued_at DESC LIMIT 120`).all(),
    env.DB.prepare('SELECT * FROM device_execution_profiles').all(),
    env.DB.prepare('SELECT * FROM device_management_profiles').all(),
    env.DB.prepare('SELECT * FROM device_inventory WHERE archived_at IS NULL ORDER BY created_at DESC').all(),
  ]);
  const profileByDevice = new Map((profiles.results || []).map(row => [row.device_id, row]));
  const managementByDevice = new Map((managementRows.results || []).map(row => [row.device_id, row]));
  const commandsByDevice = new Map();
  for (const command of commandRows.results || []) {
    if (!commandsByDevice.has(command.device_id)) commandsByDevice.set(command.device_id, []);
    const entries = commandsByDevice.get(command.device_id);
    if (entries.length < 5) entries.push({
      id: command.id,
      type: command.command_type,
      status: command.status,
      issuedAt: command.issued_at,
      claimedAt: command.claimed_at,
      completedAt: command.completed_at,
      result: isInteractiveAuthCommand(command.command_type)
        ? projectCommandResult(parseJson(command.result_json), command.command_type)
        : summarizeCommandResult(parseJson(command.result_json), command.command_type),
    });
  }
  const agentDevices = (devices.results || []).map(row => {
    const execution = profileByDevice.get(row.id);
    const serialized = serializeDevice(row, managementByDevice.get(row.id));
    return {
      ...serialized,
      execution: {
        enabled: serialized.management.type === 'pc' && execution?.enabled === 1,
        group: execution?.device_group || 'general',
        maxConcurrency: execution?.max_concurrency || 1,
      },
      recentCommands: commandsByDevice.get(row.id) || [],
    };
  });
  const inventoryDevices = (inventory.results || []).map(row => ({
    ...serializeInventory(row),
    execution: { enabled: false, group: 'observe', maxConcurrency: 0 },
    recentCommands: [],
  }));
  return [...agentDevices, ...inventoryDevices].sort((a, b) => new Date(b.enrolledAt || 0) - new Date(a.enrolledAt || 0));
}

async function listJobs(env) {
  const rows = await env.DB.prepare(`SELECT id, command_type, tenant_id, target_group, priority, status,
    requested_at, assigned_device_id, assigned_at, completed_at, attempts, last_error
    FROM device_jobs ORDER BY requested_at DESC LIMIT 100`).all();
  return (rows.results || []).map(row => ({
    id: row.id, type: row.command_type, tenantId: row.tenant_id, targetGroup: row.target_group,
    priority: row.priority, status: row.status, requestedAt: row.requested_at,
    assignedDeviceId: row.assigned_device_id, assignedAt: row.assigned_at,
    completedAt: row.completed_at, attempts: row.attempts, lastError: row.last_error,
  }));
}

async function reconcileJobs(env) {
  const timeout = new Date(Date.now() - JOB_ASSIGNMENT_TIMEOUT_MS).toISOString();
  await env.DB.prepare(`UPDATE device_jobs SET status = 'queued', assigned_device_id = NULL,
    assigned_command_id = NULL, assigned_at = NULL, last_error = '기기 응답 시간 초과로 재배정'
    WHERE status = 'assigned' AND assigned_at < ? AND attempts < 3`).bind(timeout).run();
  await env.DB.prepare(`UPDATE device_jobs SET status = 'failed', completed_at = ?, last_error = '최대 재시도 횟수 초과'
    WHERE status = 'assigned' AND assigned_at < ? AND attempts >= 3`).bind(new Date().toISOString(), timeout).run();

  const jobs = await env.DB.prepare(`SELECT * FROM device_jobs WHERE status = 'queued'
    ORDER BY priority DESC, requested_at ASC LIMIT 20`).all();
  for (const job of jobs.results || []) {
    const requiredCapability = COMMAND_CAPABILITIES[job.command_type] || '';
    const candidates = await env.DB.prepare(`SELECT r.*, p.device_group, p.max_concurrency, m.device_type,
      (SELECT COUNT(*) FROM device_commands c WHERE c.device_id = r.id AND c.status IN ('queued','claimed')) AS active_count
      FROM device_registry r
      JOIN device_execution_profiles p ON p.device_id = r.id
      LEFT JOIN device_management_profiles m ON m.device_id = r.id
      WHERE r.revoked_at IS NULL AND p.enabled = 1 AND p.device_group = ? AND r.last_seen_at >= ?
      ORDER BY active_count ASC, r.last_seen_at DESC`)
      .bind(job.target_group, new Date(Date.now() - DEVICE_ONLINE_MS).toISOString()).all();
    const device = (candidates.results || []).find(row => {
      const capabilities = parseJson(row.capabilities_json);
      const system = parseJson(row.settings_json)?.health?.system || {};
      return normalizeDeviceType(row.device_type || 'pc') === 'pc'
        && Number(row.active_count || 0) < Number(row.max_concurrency || 1)
        && system.autoExecutionEligible === true
        && system.isPortable === false
        && (!requiredCapability || capabilities[requiredCapability] === true);
    });
    if (!device) continue;
    const now = new Date().toISOString();
    const commandId = `cmd_${crypto.randomUUID()}`;
    const claim = await env.DB.prepare(`UPDATE device_jobs SET status = 'assigned', assigned_device_id = ?,
      assigned_command_id = ?, assigned_at = ?, attempts = attempts + 1
      WHERE id = ? AND status = 'queued'`).bind(device.id, commandId, now, job.id).run();
    if (!claim.meta?.changes) continue;
    await env.DB.prepare(`INSERT INTO device_commands
      (id, device_id, command_type, payload_json, status, issued_at, issued_by)
      VALUES (?, ?, ?, ?, 'queued', ?, ?)`)
      .bind(commandId, device.id, job.command_type, job.payload_json, now, job.requested_by).run();
  }
}

// Read-only, redacted projection. A successful command is NOT proof until the
// matching native receipt, strict target, isolation and freshness are verified.
export function projectNativeDeviceProofs(rows = [], now = Date.now()) {
  const output = { browser: null, localAi: null };
  for (const row of Array.isArray(rows) ? rows : []) {
    const browser = row.command_type === 'computer.browser.canary';
    const localAi = row.command_type === 'software.localai.verify';
    const key = browser ? 'browser' : localAi ? 'localAi' : '';
    if (!key || output[key]) continue; // The most recent command is authoritative.
    const completedMs = Date.parse(String(row.completed_at || ''));
    const fresh = Number.isFinite(completedMs) && completedMs <= now + 5000 &&
      now - completedMs >= 0 && now - completedMs <= 24 * 3600 * 1000;
    const receipt = parseJson(row.result_json);
    const status = ['queued','claimed','succeeded','failed','cancelled'].includes(row.status) ? row.status : 'unknown';
    const completedAt = Number.isFinite(completedMs) ? new Date(completedMs).toISOString() : null;
    if (browser) {
      const proof = receipt?.browserCanary || {};
      const bytes = Number(proof.contentBytes);
      output[key] = {
        status, completedAt, fresh,
        mode: proof.mode === 'native-cdp' ? 'native-cdp' : 'unverified',
        contentBytes: Number.isSafeInteger(bytes) && bytes > 0 ? Math.min(bytes, 10_000_000) : 0,
        verified: status === 'succeeded' && fresh && proof.ok === true &&
          proof.mode === 'native-cdp' && proof.url === 'https://ekodi.kr/' &&
          Number.isSafeInteger(bytes) && bytes > 0 && proof.dedicatedAutomationProfile === true &&
          proof.focusIsolated === true && proof.clipboardShared === false &&
          proof.userInputInjection === false,
      };
    } else {
      const proof = receipt?.localAiProof || {};
      output[key] = {
        status, completedAt, fresh,
        ollamaApi: proof.ollamaApi === 'ready' ? 'ready' : 'unverified',
        inference: proof.inference === 'passed' ? 'passed' : 'unverified',
        diagnosticCode: safeLocalAiDiagnostic(proof.diagnosticCode),
        verified: status === 'succeeded' && fresh && proof.ollamaApi === 'ready' &&
          proof.inference === 'passed' && proof.credentialCollection === false &&
          proof.executionMode === 'fixed_loopback_api' &&
          // Legacy agents may omit the field. A contradictory explicit failure
          // diagnosis must never be converted into an inference success receipt.
          (proof.diagnosticCode === undefined || proof.diagnosticCode === 'api_ready'),
      };
    }
  }
  return output;
}

async function handleAdmin(request, env) {
  const auth = await adminSession(request, env);
  if (!auth.session) return auth.response;
  const path = new URL(request.url).pathname;

  // Observe an enrolled Windows agent without reconciling jobs, claiming work, or exposing device credentials.
  // Unlike GET /api/control/devices, this endpoint is strictly read-only.
  if (request.method === 'GET' && path === `${ADMIN_PREFIX}/readiness`) {
    const hostname = safeText(new URL(request.url).searchParams.get('hostname'), 48).toLowerCase();
    if (!/^[a-z0-9-]{2,48}$/.test(hostname)) {
      return json({ error:'Invalid device hostname', code:'DEVICE_HOSTNAME_INVALID' }, 400, request, env);
    }
    const rows = await env.DB.prepare(`SELECT r.hostname, r.platform, r.last_seen_at,
      r.capabilities_json, m.device_type
      FROM device_registry r
      LEFT JOIN device_management_profiles m ON m.device_id = r.id
      WHERE LOWER(r.hostname) = ? AND r.revoked_at IS NULL
      ORDER BY r.last_seen_at DESC LIMIT 10`).bind(hostname).all();
    // SELECT-only: bind exact hostname, inspect the newest active enrollment only,
    // never return device IDs, command IDs, raw results or provider credentials.
    const proofRows = await env.DB.prepare(`SELECT c.command_type, c.status, c.completed_at, c.result_json
      FROM device_commands c WHERE c.device_id = (
        SELECT id FROM device_registry WHERE LOWER(hostname) = ? AND revoked_at IS NULL
        ORDER BY last_seen_at DESC LIMIT 1
      ) AND c.command_type IN ('computer.browser.canary', 'software.localai.verify')
      ORDER BY c.issued_at DESC LIMIT 12`).bind(hostname).all();
    const devices = (rows.results || []).map(row => {
      const capabilities = parseJson(row.capabilities_json);
      return {
        hostname: row.hostname,
        platform: row.platform,
        lastSeenAt: row.last_seen_at,
        status: statusFor(row.last_seen_at, null),
        revokedAt: null,
        management: { source:'agent', type:normalizeDeviceType(row.device_type || 'pc') },
        capabilities: {
          backgroundBrowser: capabilities.backgroundBrowser === true,
          backgroundBrowserCanary: capabilities.backgroundBrowserCanary === true,
          isolatedDesktop: capabilities.isolatedDesktop === true,
          isolatedDesktopProbe: capabilities.isolatedDesktopProbe === true,
          agentStatus: capabilities.agentStatus === true,
          localAiInstall: capabilities.localAiInstall === true,
          localAiVerify: capabilities.localAiVerify === true
        }
      };
    });
    return json({ devices, proofs:projectNativeDeviceProofs(proofRows.results || []), generatedAt:new Date().toISOString(), mode:'observe-only' }, 200, request, env);
  }

  if (request.method === 'GET' && path === ADMIN_PREFIX) {
    await reconcileJobs(env);
    return json({ devices: await listDevices(env), jobs: await listJobs(env), catalog: deviceCatalog(), generatedAt: new Date().toISOString() }, 200, request, env);
  }

  if (request.method === 'GET' && path === `${ADMIN_PREFIX}/catalog`) {
    return json({ catalog: deviceCatalog() }, 200, request, env);
  }

  if (request.method === 'POST' && path === `${ADMIN_PREFIX}/inventory`) {
    const body = await readJson(request) || {};
    const deviceType = normalizeDeviceType(body.deviceType);
    const label = safeText(body.label || deviceTypePolicy(deviceType).label, 80);
    const locationLabel = safeText(body.locationLabel, 120);
    const notes = safeText(body.notes, 500);
    const actorId = await adminId(env, auth.session);
    const now = new Date().toISOString();
    const id = `inv_${crypto.randomUUID()}`;
    await env.DB.prepare(`INSERT INTO device_inventory
      (id, label, device_type, management_mode, location_label, notes, created_at, created_by, updated_at)
      VALUES (?, ?, ?, 'observe', ?, ?, ?, ?, ?)`)
      .bind(id, label, deviceType, locationLabel, notes, now, actorId, now).run();
    await audit(env, auth.session, 'device.inventory.create', id, `${deviceType}:${label}${locationLabel ? ` @ ${locationLabel}` : ''}`);
    return json({ device: serializeInventory({ id, label, device_type: deviceType, management_mode: 'observe', location_label: locationLabel, notes, created_at: now, archived_at: null }) }, 201, request, env);
  }

  if (request.method === 'POST' && path === `${ADMIN_PREFIX}/jobs`) {
    const body = await readJson(request) || {};
    const commandType = safeText(body.type, 80);
    const policy = COMMAND_POLICIES[commandType];
    if (!policy || commandType.startsWith('file_extensions.')) return json({ error: '파일 확장자 설정은 온라인 PC를 직접 지정해야 합니다.', code: 'DEVICE_JOB_NOT_ALLOWED' }, 400, request, env);
    if (policy.confirm && body.confirmed !== true) return json({ error: '이 작업은 관리자 확인이 필요합니다.', code: 'DEVICE_JOB_CONFIRM_REQUIRED' }, 409, request, env);
    // A person must be present at a specific PC; never auto-assign login windows.
    if (isInteractiveAuthCommand(commandType)) return json({ error: '외부 서비스 인증 세션은 자동 배정할 수 없습니다.', code: 'INTERACTIVE_AUTH_JOB_FORBIDDEN' }, 400, request, env);
    let payload = {};
    try { payload = sanitizeCommandPayload(commandType, body.payload || {}); }
    catch { return json({ error: '작업 인자가 유효하지 않습니다.', code: 'DEVICE_JOB_PAYLOAD_INVALID' }, 400, request, env); }
    const targetGroup = safeText(body.targetGroup || 'general', 60).toLowerCase();
    const tenantId = safeText(body.tenantId, 80).toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(targetGroup)) return json({ error: '기기 그룹이 유효하지 않습니다.' }, 400, request, env);
    const priority = Math.max(1, Math.min(100, Number(body.priority) || 50));
    const actorId = await adminId(env, auth.session);
    const jobId = `job_${crypto.randomUUID()}`;
    const requestedAt = new Date().toISOString();
    await env.DB.prepare(`INSERT INTO device_jobs
      (id, command_type, payload_json, tenant_id, target_group, priority, status, requested_at, requested_by)
      VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?)`)
      .bind(jobId, commandType, JSON.stringify(payload), tenantId, targetGroup, priority, requestedAt, actorId).run();
    await audit(env, auth.session, 'device.job.create', jobId, `${commandType} → ${targetGroup} [${policy.risk}]`);
    await reconcileJobs(env);
    return json({ job: { id: jobId, type: commandType, targetGroup, priority, status: 'queued', requestedAt } }, 202, request, env);
  }

  const managementMatch = path.match(/^\/api\/control\/devices\/([^/]+)\/management$/);
  if (request.method === 'POST' && managementMatch) {
    const deviceId = decodeURIComponent(managementMatch[1]);
    const body = await readJson(request) || {};
    if (body.confirmed !== true) return json({ error: '기기 유형 변경은 관리자 확인이 필요합니다.' }, 409, request, env);
    const deviceType = normalizeDeviceType(body.deviceType);
    const policy = deviceTypePolicy(deviceType);
    const locationLabel = safeText(body.locationLabel, 120);
    const now = new Date().toISOString();
    const actorId = await adminId(env, auth.session);

    if (deviceId.startsWith('inv_')) {
      const result = await env.DB.prepare(`UPDATE device_inventory
        SET device_type = ?, management_mode = 'observe', location_label = ?, updated_at = ?
        WHERE id = ? AND archived_at IS NULL`)
        .bind(deviceType, locationLabel, now, deviceId).run();
      if (!result.meta?.changes) return json({ error: '기기를 찾을 수 없습니다.' }, 404, request, env);
      await audit(env, auth.session, 'device.management.update', deviceId, `${deviceType}/observe/${locationLabel}`);
      return json({ ok: true, deviceId, management: managementView(deviceType, 'observe', locationLabel, 'inventory') }, 200, request, env);
    }

    const device = await env.DB.prepare('SELECT id, label FROM device_registry WHERE id = ? AND revoked_at IS NULL').bind(deviceId).first();
    if (!device) return json({ error: '기기를 찾을 수 없습니다.' }, 404, request, env);
    await env.DB.prepare(`INSERT INTO device_management_profiles
      (device_id, device_type, management_mode, location_label, updated_at, updated_by)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(device_id) DO UPDATE SET device_type=excluded.device_type, management_mode=excluded.management_mode,
      location_label=excluded.location_label, updated_at=excluded.updated_at, updated_by=excluded.updated_by`)
      .bind(deviceId, deviceType, policy.managementMode, locationLabel, now, actorId).run();
    if (deviceType !== 'pc') {
      await env.DB.prepare('UPDATE device_execution_profiles SET enabled = 0, updated_at = ?, updated_by = ? WHERE device_id = ?')
        .bind(now, actorId, deviceId).run();
    }
    await audit(env, auth.session, 'device.management.update', deviceId, `${device.label}: ${deviceType}/${policy.managementMode}/${locationLabel}`);
    return json({ ok: true, deviceId, management: managementView(deviceType, policy.managementMode, locationLabel, 'agent') }, 200, request, env);
  }

  const policyMatch = path.match(/^\/api\/control\/devices\/([^/]+)\/execution-policy$/);
  if (request.method === 'POST' && policyMatch) {
    const deviceId = decodeURIComponent(policyMatch[1]);
    const body = await readJson(request) || {};
    if (body.confirmed !== true) return json({ error: '실행 정책 변경은 관리자 확인이 필요합니다.' }, 409, request, env);
    const device = await env.DB.prepare('SELECT id, label FROM device_registry WHERE id = ? AND revoked_at IS NULL').bind(deviceId).first();
    if (!device) return json({ error: '기기를 찾을 수 없습니다.' }, 404, request, env);
    const management = await managementProfile(env, deviceId);
    const deviceType = normalizeDeviceType(management?.device_type || 'pc');
    const enabled = body.enabled === true ? 1 : 0;
    if (enabled && deviceType !== 'pc') {
      return json({ error: '자동 작업배정은 검증된 데스크톱 PC 유형에만 허용됩니다.', code: 'DEVICE_TYPE_NOT_AUTO_EXECUTABLE' }, 409, request, env);
    }
    if (enabled) {
      const eligibility = await env.DB.prepare('SELECT settings_json FROM device_registry WHERE id = ?').bind(deviceId).first();
      const system = parseJson(eligibility?.settings_json)?.health?.system || {};
      if (system.autoExecutionEligible !== true || system.isPortable !== false) {
        return json({ error: '노트북·휴대형 기기 또는 유형을 확인하지 못한 기기는 자동 작업 노드로 사용할 수 없습니다.', code: 'PORTABLE_DEVICE_NOT_ELIGIBLE' }, 409, request, env);
      }
    }
    const group = safeText(body.group || 'general', 60).toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(group)) return json({ error: '기기 그룹이 유효하지 않습니다.' }, 400, request, env);
    const maxConcurrency = Math.max(1, Math.min(4, Number(body.maxConcurrency) || 1));
    const now = new Date().toISOString();
    const actorId = await adminId(env, auth.session);
    await env.DB.prepare(`INSERT INTO device_execution_profiles
      (device_id, enabled, device_group, max_concurrency, updated_at, updated_by)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(device_id) DO UPDATE SET enabled=excluded.enabled, device_group=excluded.device_group,
      max_concurrency=excluded.max_concurrency, updated_at=excluded.updated_at, updated_by=excluded.updated_by`)
      .bind(deviceId, enabled, group, maxConcurrency, now, actorId).run();
    await audit(env, auth.session, 'device.execution.policy', deviceId, `${device.label}: ${enabled ? 'enabled' : 'disabled'} / ${group} / ${maxConcurrency}`);
    return json({ ok: true, deviceId, execution: { enabled: Boolean(enabled), group, maxConcurrency } }, 200, request, env);
  }

  if (request.method === 'POST' && path === `${ADMIN_PREFIX}/enrollment`) {
    const body = await readJson(request) || {};
    const deviceType = normalizeDeviceType(body.deviceType || 'pc');
    const typePolicy = deviceTypePolicy(deviceType);
    if (!['windows-agent','edge-bridge'].includes(typePolicy.enrollment)) {
      return json({ error: `${typePolicy.label} 유형은 현재 관찰 인벤토리로 먼저 등록해야 합니다.`, code: 'DEVICE_ADAPTER_REQUIRED' }, 409, request, env);
    }
    const label = safeText(body.label || `새 ${typePolicy.label}`, 80);
    const locationLabel = safeText(body.locationLabel, 120);
    const enrollmentCode = `EKD-${randomHex(10).toUpperCase()}`;
    const codeHash = await sha256(enrollmentCode);
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + ENROLLMENT_TTL_MS).toISOString();
    const actorId = await adminId(env, auth.session);
    const enrollmentId = `enr_${crypto.randomUUID()}`;
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO device_enrollments
        (id, code_hash, expires_at, created_at, created_by)
        VALUES (?, ?, ?, ?, ?)`)
        .bind(enrollmentId, codeHash, expiresAt, createdAt, actorId),
      env.DB.prepare(`INSERT INTO device_enrollment_profiles
        (enrollment_id, device_type, label, location_label, created_at)
        VALUES (?, ?, ?, ?, ?)`)
        .bind(enrollmentId, deviceType, label, locationLabel, createdAt),
    ]);
    await env.DB.prepare('DELETE FROM device_enrollment_profiles WHERE enrollment_id IN (SELECT id FROM device_enrollments WHERE used_at IS NOT NULL OR expires_at < ?)')
      .bind(new Date(Date.now() - 86400000).toISOString()).run();
    await env.DB.prepare('DELETE FROM device_enrollments WHERE used_at IS NOT NULL OR expires_at < ?')
      .bind(new Date(Date.now() - 86400000).toISOString()).run();
    await audit(env, auth.session, 'device.enrollment.create', 'device', `${deviceType}:${label}`);
    return json({ enrollmentCode, label, deviceType, locationLabel, expiresAt, enrollmentKind: typePolicy.enrollment, protocolUrl: typePolicy.enrollment === 'windows-agent' ? `ekodi-device://enroll?code=${encodeURIComponent(enrollmentCode)}` : '' }, 201, request, env);
  }

  const streamMatch=path.match(/^\/api\/control\/devices\/([^/]+)\/cameras\/([^/]+)\/stream$/);
  if(request.method==='POST'&&streamMatch){
    const deviceId=decodeURIComponent(streamMatch[1]),externalId=safeText(decodeURIComponent(streamMatch[2]),100).toLowerCase();
    const device=await env.DB.prepare('SELECT * FROM device_registry WHERE id = ? AND revoked_at IS NULL').bind(deviceId).first();
    if(!device)return json({error:'IoT 브리지를 찾을 수 없습니다.'},404,request,env);
    const management=await managementProfile(env,deviceId); if(normalizeDeviceType(management?.device_type||'pc')!=='gateway')return json({error:'IoT 브리지에서만 카메라 스트림을 시작할 수 있습니다.'},409,request,env);
    if(statusFor(device.last_seen_at,device.revoked_at)!=='online')return json({error:'IoT 브리지가 오프라인입니다.',code:'DEVICE_BRIDGE_OFFLINE'},409,request,env);
    const settings=parseJson(device.settings_json),camera=providerCamera(settings,externalId); if(!camera||!(camera.capabilities||[]).includes('camera.live'))return json({error:'실시간 보기가 가능한 카메라를 찾을 수 없습니다.'},404,request,env);
    const publicBase=sanitizeProviderPublicBase(settings?.providerBridge?.publicBase,env); if(!publicBase)return json({error:'브리지 공개 주소가 안전하게 설정되지 않았습니다.',code:'DEVICE_BRIDGE_PUBLIC_BASE_REQUIRED'},409,request,env);
    const actorId=await adminId(env,auth.session),sessionId=`str_${crypto.randomUUID()}`,sessionSecret=randomHex(24),issuedAt=new Date().toISOString(),expiresAt=new Date(Date.now()+STREAM_SESSION_TTL_MS).toISOString();
    const payload=sanitizeCommandPayload('camera.live.start',{externalId,sessionId,sessionSecret,expiresAt}),commandId=`cmd_${crypto.randomUUID()}`,secretHash=await sha256(sessionSecret);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO device_commands (id, device_id, command_type, payload_json, status, issued_at, issued_by) VALUES (?, ?, 'camera.live.start', ?, 'queued', ?, ?)`).bind(commandId,deviceId,JSON.stringify(payload),issuedAt,actorId),
      env.DB.prepare(`INSERT INTO device_stream_sessions (id, command_id, device_id, external_id, secret_hash, public_base, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?)`).bind(sessionId,commandId,deviceId,externalId,secretHash,publicBase,issuedAt,expiresAt),
    ]);
    await env.DB.prepare(`UPDATE device_stream_sessions SET status='expired', completed_at=? WHERE status IN ('queued','claimed','succeeded') AND expires_at < ?`).bind(issuedAt,issuedAt).run();
    await env.DB.prepare(`UPDATE device_commands SET payload_json='{}' WHERE id IN (SELECT command_id FROM device_stream_sessions WHERE status='expired')`).run();
    await audit(env,auth.session,'device.camera.stream.start',deviceId,`${device.label}:${externalId}`);
    return json({stream:{sessionId,commandId,deviceId,externalId,status:'queued',expiresAt,sessionToken:sessionSecret,statusUrl:`${ADMIN_PREFIX}/streams/${encodeURIComponent(sessionId)}`}},202,request,env);
  }

  const streamStatusMatch=path.match(/^\/api\/control\/devices\/streams\/(str_[a-f0-9-]{36})$/);
  if(request.method==='GET'&&streamStatusMatch){
    const now=new Date().toISOString();
    const session=await env.DB.prepare('SELECT id, command_id, device_id, external_id, public_base, status, created_at, expires_at, completed_at FROM device_stream_sessions WHERE id = ?').bind(streamStatusMatch[1]).first();
    if(!session)return json({error:'스트림 세션을 찾을 수 없습니다.'},404,request,env);
    if(new Date(session.expires_at).getTime()<=Date.now()&&session.status!=='expired')await env.DB.prepare("UPDATE device_stream_sessions SET status='expired', completed_at=? WHERE id=?").bind(now,session.id).run();
    const status=new Date(session.expires_at).getTime()<=Date.now()?'expired':session.status;
    return json({stream:{sessionId:session.id,commandId:session.command_id,deviceId:session.device_id,externalId:session.external_id,status,createdAt:session.created_at,expiresAt:session.expires_at,completedAt:session.completed_at||null,playbackBase:status==='succeeded'?session.public_base:null}},200,request,env);
  }

  const commandMatch = path.match(/^\/api\/control\/devices\/([^/]+)\/commands$/);
  if (request.method === 'POST' && commandMatch) {
    const deviceId = decodeURIComponent(commandMatch[1]);
    const body = await readJson(request) || {};
    const commandType = safeText(body.type, 80);
    const policy = COMMAND_POLICIES[commandType];
    if (!policy) return json({ error: '허용되지 않은 기기 명령입니다.', code: 'DEVICE_COMMAND_NOT_ALLOWED' }, 400, request, env);
    if (commandType === 'camera.live.start') return json({ error: '카메라 스트림은 전용 임시 세션 경로로만 시작할 수 있습니다.', code: 'DEVICE_STREAM_ROUTE_REQUIRED' }, 409, request, env);
    if (isSimulcastRelayCommand(commandType)) return json({ error: '동시송출은 라이브 방송실의 에코디 송출 경로로만 제어합니다.', code: 'DEVICE_RELAY_ROUTE_REQUIRED' }, 409, request, env);
    if (policy.confirm && body.confirmed !== true) {
      return json({ error: '이 작업은 관리자 확인이 필요합니다.', code: 'DEVICE_COMMAND_CONFIRM_REQUIRED' }, 409, request, env);
    }
    if (policy.superAdmin && auth.session?.role !== 'super_admin') {
      return json({ error: '이 기기 제어 작업은 최고관리자만 실행할 수 있습니다.', code: isInteractiveAuthCommand(commandType) ? 'INTERACTIVE_AUTH_SUPER_ADMIN_REQUIRED' : 'DEVICE_COMMAND_SUPER_ADMIN_REQUIRED' }, 403, request, env);
    }
    let payload = {};
    try { payload = sanitizeCommandPayload(commandType, body.payload || {}); }
    catch { return json({ error: '기기 명령 인자가 유효하지 않습니다.', code: 'DEVICE_COMMAND_PAYLOAD_INVALID' }, 400, request, env); }

    const device = await env.DB.prepare('SELECT id, label, platform, revoked_at, capabilities_json, last_seen_at FROM device_registry WHERE id = ?').bind(deviceId).first();
    if (!device || device.revoked_at) return json({ error: '사용 가능한 Agent 기기를 찾을 수 없습니다.' }, 404, request, env);
    if (commandType.startsWith('file_extensions.')) {
      const capabilities = parseJson(device.capabilities_json);
      if (capabilities.fileExtensions !== true) {
        return json({ error: '해당 PC의 Windows Agent 업데이트가 필요합니다.', code: 'FILE_EXTENSIONS_AGENT_UPGRADE_REQUIRED' }, 409, request, env);
      }
      if (statusFor(device.last_seen_at, device.revoked_at) !== 'online') {
        return json({ error: '온라인 PC에서만 파일 확장자 상태를 확인하거나 변경할 수 있습니다.', code: 'FILE_EXTENSIONS_DEVICE_OFFLINE' }, 409, request, env);
      }
    }
    if (isInteractiveAuthCommand(commandType) && commandType !== INTERACTIVE_AUTH_COMMANDS.close) {
      const authCapabilities = parseJson(device.capabilities_json) || {};
      if (authCapabilities[INTERACTIVE_AUTH_CAPABILITY] !== true) {
        return json({ error: '이 기기의 EKODI Agent가 외부 서비스 인증 세션을 아직 지원하지 않습니다. Agent 업데이트 후 다시 시도하세요.', code: 'INTERACTIVE_AUTH_AGENT_UPGRADE_REQUIRED' }, 409, request, env);
      }
      if (payload.service === 'domeggook-business' && authCapabilities.domeggookNativeAuth !== true) {
        return json({ error: '도매꾹 자체 브라우저 지원을 위한 EKODI Agent 업데이트가 필요합니다.', code: 'DOMEGGOOK_NATIVE_AUTH_AGENT_UPGRADE_REQUIRED' }, 409, request, env);
      }
      if (payload.service === 'korail-ticket' && authCapabilities.korailNativeAuth !== true) {
        return json({ error: '코레일 공식 로그인 지원을 위한 EKODI Agent 업데이트가 필요합니다.', code: 'KORAIL_NATIVE_AUTH_AGENT_UPGRADE_REQUIRED' }, 409, request, env);
      }
      if (statusFor(device.last_seen_at, null) !== 'online') {
        return json({ error: '기기가 온라인이 아닙니다. 사용자가 PC 앞에 있을 때만 로그인 창을 열 수 있습니다.', code: 'INTERACTIVE_AUTH_DEVICE_OFFLINE' }, 409, request, env);
      }
    }
    const management = await managementProfile(env, deviceId);
    const deviceType = normalizeDeviceType(management?.device_type || 'pc');
    if (commandType.startsWith('file_extensions.') &&
      (device.platform !== 'windows' || deviceType !== 'pc' ||
       (management?.management_mode && management.management_mode !== 'managed'))) {
      return json({ error: '파일 확장자 작업은 관리형 Windows PC에서만 실행할 수 있습니다.', code: 'FILE_EXTENSIONS_MANAGED_WINDOWS_REQUIRED' }, 403, request, env);
    }
    if (!commandAllowedForDeviceType(deviceType, commandType)) {
      return json({ error: `${deviceTypePolicy(deviceType).label} 유형에서는 이 원격 작업을 허용하지 않습니다.`, code: 'DEVICE_TYPE_COMMAND_BLOCKED' }, 403, request, env);
    }
    const actorId = await adminId(env, auth.session);
    const commandId = `cmd_${crypto.randomUUID()}`;
    const issuedAt = new Date().toISOString();
    await env.DB.prepare(`INSERT INTO device_commands
      (id, device_id, command_type, payload_json, status, issued_at, issued_by)
      VALUES (?, ?, ?, ?, 'queued', ?, ?)`)
      .bind(commandId, deviceId, commandType, JSON.stringify(payload), issuedAt, actorId).run();
    await audit(env, auth.session, 'device.command.issue', deviceId, `${device.label}: ${commandType} [${policy.risk}] type=${deviceType}${payload.sessionId ? ` session=${payload.sessionId}` : ''}${payload.service ? ` service=${payload.service}` : ''}`);
    return json({ command: { id: commandId, deviceId, type: commandType, risk: policy.risk, deviceType, status: 'queued', issuedAt,
      ...(isInteractiveAuthCommand(commandType) ? { sessionId: payload.sessionId, expiresAt: payload.expiresAt || null } : {}) } }, 202, request, env);
  }

  const revokeMatch = path.match(/^\/api\/control\/devices\/([^/]+)\/revoke$/);
  if (request.method === 'POST' && revokeMatch) {
    const deviceId = decodeURIComponent(revokeMatch[1]);
    const now = new Date().toISOString();
    if (deviceId.startsWith('inv_')) {
      const result = await env.DB.prepare('UPDATE device_inventory SET archived_at = ?, updated_at = ? WHERE id = ? AND archived_at IS NULL')
        .bind(now, now, deviceId).run();
      if (!result.meta?.changes) return json({ error: '기기를 찾을 수 없거나 이미 해제되었습니다.' }, 404, request, env);
      await audit(env, auth.session, 'device.inventory.archive', deviceId, 'inventory archived');
      return json({ ok: true, deviceId, revokedAt: now }, 200, request, env);
    }
    const result = await env.DB.prepare('UPDATE device_registry SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .bind(now, deviceId).run();
    if (!result.meta?.changes) return json({ error: '기기를 찾을 수 없거나 이미 해제되었습니다.' }, 404, request, env);
    await env.DB.prepare(`UPDATE device_commands SET status = 'cancelled', completed_at = ?
      WHERE device_id = ? AND status IN ('queued','claimed')`).bind(now, deviceId).run();
    await env.DB.prepare('UPDATE device_execution_profiles SET enabled = 0, updated_at = ? WHERE device_id = ?').bind(now, deviceId).run();
    await audit(env, auth.session, 'device.revoke', deviceId, 'device access revoked');
    return json({ ok: true, deviceId, revokedAt: now }, 200, request, env);
  }

  return json({ error: 'Device Control 관리자 API 경로를 찾을 수 없습니다.' }, 404, request, env);
}

async function enrollAgent(request, env) {
  const body = await readJson(request) || {};
  const code = safeText(body.enrollmentCode, 100);
  if (!code) return json({ error: '등록 코드가 필요합니다.' }, 400, request, env);
  const codeHash = await sha256(code);
  const enrollment = await env.DB.prepare(`SELECT * FROM device_enrollments
    WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?`)
    .bind(codeHash, new Date().toISOString()).first();
  if (!enrollment) return json({ error: '등록 코드가 유효하지 않거나 만료되었습니다.', code: 'ENROLLMENT_INVALID' }, 401, request, env);
  const enrollmentProfile = await env.DB.prepare('SELECT * FROM device_enrollment_profiles WHERE enrollment_id = ?').bind(enrollment.id).first();
  const deviceType = normalizeDeviceType(enrollmentProfile?.device_type || 'pc');
  const typePolicy = deviceTypePolicy(deviceType);

  const platform = safeText(body.platform || (typePolicy.enrollment === 'edge-bridge' ? 'edge-bridge' : 'windows'), 40).toLowerCase();
  if (typePolicy.enrollment === 'windows-agent' && platform !== 'windows') return json({ error: 'Windows Agent 등록 형식이 올바르지 않습니다.' }, 400, request, env);
  if (typePolicy.enrollment === 'edge-bridge' && platform !== 'edge-bridge') return json({ error: 'Edge Bridge 등록 형식이 올바르지 않습니다.' }, 400, request, env);
  const hostname = safeText(body.hostname, 120);
  const label = safeText(enrollmentProfile?.label || body.label || hostname || typePolicy.label, 80);
  const token = randomHex(32);
  const tokenHash = await sha256(token);
  const deviceId = `dev_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const capabilities = safeJsonObject(body.capabilities, 5000);
  const agentVersion = safeText(body.agentVersion || '2.0.0', 40);
  const osVersion = safeText(body.osVersion, 120);

  const claim = await env.DB.prepare(`UPDATE device_enrollments
    SET used_at = ?, device_id = ?
    WHERE id = ? AND used_at IS NULL AND expires_at > ?`)
    .bind(now, deviceId, enrollment.id, now).run();
  if (!claim.meta?.changes) return json({ error: '등록 코드가 이미 사용되었거나 만료되었습니다.', code: 'ENROLLMENT_ALREADY_CLAIMED' }, 409, request, env);

  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO device_registry
        (id, label, platform, hostname, os_version, agent_version, token_hash, capabilities_json, settings_json, diagnostics_json, profile_name, last_seen_at, enrolled_at, enrolled_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, '{}', '{}', '', ?, ?, ?)`)
        .bind(deviceId, label, platform, hostname, osVersion, agentVersion, tokenHash, capabilities, now, now, enrollment.created_by),
      env.DB.prepare(`INSERT INTO device_management_profiles
        (device_id, device_type, management_mode, location_label, updated_at, updated_by)
        VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(deviceId, deviceType, typePolicy.managementMode, safeText(enrollmentProfile?.location_label, 120), now, enrollment.created_by),
    ]);
  } catch (error) {
    console.error('Device enrollment registry insert failed', error);
    return json({ error: '기기 등록 저장에 실패했습니다. 새 등록 코드를 발급해 주세요.', code: 'DEVICE_ENROLLMENT_STORE_FAILED' }, 500, request, env);
  }
  return json({ deviceId, deviceToken: token, label, deviceType, apiBase: new URL(request.url).origin }, 201, request, env);
}

async function heartbeat(request, env, device) {
  const body = await readJson(request) || {};
  const now = new Date().toISOString();
  const management = await managementProfile(env, device.id);
  const deviceType = normalizeDeviceType(management?.device_type || 'pc');
  const capabilities = deviceType === 'gateway' ? JSON.stringify({ providerBridge:true, cameraStreaming:true })
    : body.capabilities && typeof body.capabilities === 'object' ? safeJsonObject(body.capabilities,5000,device.capabilities_json) : device.capabilities_json;
  let settings = device.settings_json;
  if (deviceType === 'gateway') {
    const bridge=body.settings?.providerBridge||{};
    settings=JSON.stringify({providerBridge:{providerId:'tp-link.tapo',publicBase:sanitizeProviderPublicBase(bridge.publicBase,env),devices:sanitizeTapoProviderDevices(bridge.devices,device.id),lastSyncAt:now,generatedAt:now}});
  } else if (body.settings && typeof body.settings === 'object') settings=safeJsonObject(sanitizeInteractiveAuthSettings(body.settings),10000,device.settings_json);
  const profileName = safeText(body.profileName || parseJson(settings).workstationProfile || device.profile_name, 80);
  await env.DB.prepare(`UPDATE device_registry
    SET hostname = ?, os_version = ?, agent_version = ?, capabilities_json = ?, settings_json = ?, profile_name = ?, last_seen_at = ?
    WHERE id = ? AND revoked_at IS NULL`)
    .bind(
      safeText(body.hostname || device.hostname, 120),
      safeText(body.osVersion || device.os_version, 120),
      safeText(body.agentVersion || device.agent_version, 40),
      capabilities,
      settings,
      profileName,
      now,
      device.id,
    ).run();
  if (deviceType !== 'gateway') await closeStaleSelfUpdateClaims(env, device.id);
  return json({ ok: true, serverTime: now }, 200, request, env);
}

async function nextCommand(request, env, device) {
  await reconcileJobs(env);
  await closeStaleSelfUpdateClaims(env, device.id);
  const staleClaim = new Date(Date.now() - COMMAND_CLAIM_TIMEOUT_MS).toISOString();
  await env.DB.prepare(`UPDATE device_commands SET status = 'queued', claimed_at = NULL
    WHERE device_id = ? AND status = 'claimed' AND claimed_at < ?`).bind(device.id, staleClaim).run();
  const command = await env.DB.prepare(`SELECT * FROM device_commands
    WHERE device_id = ? AND status = 'queued' ORDER BY issued_at ASC LIMIT 1`).bind(device.id).first();
  if (!command) return json({ command: null }, 200, request, env);
  const management = await managementProfile(env, device.id);
  const deviceType = normalizeDeviceType(management?.device_type || 'pc');
  if (!commandAllowedForDeviceType(deviceType, command.command_type)) {
    const completedAt = new Date().toISOString();
    await env.DB.prepare(`UPDATE device_commands SET status='cancelled', completed_at=?, result_json=? WHERE id=? AND status='queued'`)
      .bind(completedAt, JSON.stringify({ message: '기기 유형 정책에 의해 명령이 취소되었습니다.' }), command.id).run();
    return json({ command: null, policyCancelled: true }, 200, request, env);
  }
  const claimedAt = new Date().toISOString();
  const claim = await env.DB.prepare(`UPDATE device_commands SET status = 'claimed', claimed_at = ?
    WHERE id = ? AND status = 'queued'`).bind(claimedAt, command.id).run();
  if (!claim.meta?.changes) return json({ command: null }, 200, request, env);
  if (command.command_type === SIMULCAST_RELAY_COMMANDS.configure) {
    // The stream key is delivered to the PC exactly once; D1 keeps a masked hint.
    await env.DB.prepare(`UPDATE device_commands SET payload_json=? WHERE id=?`)
      .bind(JSON.stringify(redactSimulcastRelayPayload(parseJson(command.payload_json))), command.id).run();
  }
  return json({ command: {
    id: command.id,
    type: command.command_type,
    payload: parseJson(command.payload_json),
    issuedAt: command.issued_at,
    claimedAt,
  } }, 200, request, env);
}

function mergeDiagnosticResult(device, commandType, result) {
  if (commandType === 'diagnostics.collect' && result.diagnostics && typeof result.diagnostics === 'object') {
    const previous = parseJson(device.diagnostics_json);
    const latest = { ...result.diagnostics };
    // Full diagnostics refresh must not erase an independently verified
    // local AI receipt that was already projected through the safe allowlist.
    if (previous.localAiProof) latest.localAiProof = previous.localAiProof;
    return latest;
  }
  const current = parseJson(device.diagnostics_json);
  // Keep the latest successful native AI verification receipt visible even
  // after this device's recentCommands window has rotated out.
  if (commandType === 'software.localai.verify' && result.localAiProof && typeof result.localAiProof === 'object') {
    current.localAiProof = summarizeCommandResult(result).localAiProof;
  }
  const section = DIAGNOSTIC_SECTIONS[commandType];
  if (section && result[section] && typeof result[section] === 'object') current[section] = result[section];
  if (result.storage && typeof result.storage === 'object') current.storage = result.storage;
  if (result.system && typeof result.system === 'object') current.system = result.system;
  current.generatedAt = new Date().toISOString();
  return current;
}

async function commandResult(request, env, device, commandId) {
  const command = await env.DB.prepare(`SELECT command_type FROM device_commands
    WHERE id = ? AND device_id = ? AND status = 'claimed'`).bind(commandId, device.id).first();
  if (!command) return json({ error: '처리 중인 명령을 찾을 수 없습니다.' }, 404, request, env);

  const body = await readJson(request) || {};
  let success = body.success === true;
  const completedAt = new Date().toISOString();
  const result = body.result && typeof body.result === 'object'
    ? parseJson(safeJsonObject(body.result, 24000), {})
    : { message: safeText(body.message, 300) };
  const browserProof = command.command_type === 'computer.browser.execute' &&
    (success || result.browserWorker?.authRequired === true)
    ? assessBackgroundBrowserReceipt({ result, requestId:commandId, deviceId:device.id })
    : null;
  const interactiveAuthProof = isInteractiveAuthCommand(command.command_type)
    ? assessInteractiveAuthReceipt(command.command_type, result)
    : null;
  if (interactiveAuthProof?.outcome === 'invalid') {
    success = false;
    result.message = 'INTERACTIVE_AUTH_RECEIPT_INVALID';
  }
  const browserProofInvalid = browserProof?.outcome === 'invalid';
  const browserAuthRequired = browserProof?.outcome === 'auth_required';
  if (browserProofInvalid || browserAuthRequired) {
    success = false;
    result.message = browserAuthRequired ? 'AUTH_REQUIRED' : 'BACKGROUND_BROWSER_PROOF_INVALID';
  }
  const status = success ? 'succeeded' : 'failed';
  const update = await env.DB.prepare(`UPDATE device_commands
    SET status = ?, completed_at = ?, result_json = ?
    WHERE id = ? AND device_id = ? AND status = 'claimed'`)
    .bind(status, completedAt, safeJsonObject(result, 24000), commandId, device.id).run();
  if (!update.meta?.changes) return json({ error: '처리 중인 명령을 찾을 수 없습니다.' }, 404, request, env);

  if(command.command_type==='camera.live.start'){
    await env.DB.batch([
      env.DB.prepare(`UPDATE device_stream_sessions SET status=?, completed_at=? WHERE command_id=? AND device_id=?`).bind(status,completedAt,commandId,device.id),
      env.DB.prepare(`UPDATE device_commands SET payload_json='{}' WHERE id=? AND device_id=?`).bind(commandId,device.id),
    ]);
  }

  if (success && command.command_type !== 'camera.live.start') {
    const diagnostics = mergeDiagnosticResult(device, command.command_type, result);
    const diagnosticsJson = safeJsonObject(diagnostics, 30000, device.diagnostics_json || '{}');
    const settingsJson = result.settings && typeof result.settings === 'object'
      ? safeJsonObject(sanitizeInteractiveAuthSettings(result.settings), 10000, device.settings_json || '{}')
      : device.settings_json;
    const profileName = safeText(result.profile || result.settings?.workstationProfile || device.profile_name, 80);
    await env.DB.prepare(`UPDATE device_registry
      SET diagnostics_json = ?, diagnostics_at = ?, settings_json = ?, profile_name = ?
      WHERE id = ? AND revoked_at IS NULL`)
      .bind(diagnosticsJson, completedAt, settingsJson, profileName, device.id).run();
  }
  const job = await env.DB.prepare('SELECT id, attempts FROM device_jobs WHERE assigned_command_id = ?').bind(commandId).first();
  if (job) {
    if (success) {
      await env.DB.prepare(`UPDATE device_jobs SET status = 'succeeded', completed_at = ?, last_error = '' WHERE id = ?`)
        .bind(completedAt, job.id).run();
    } else if (!browserProofInvalid && !browserAuthRequired && interactiveAuthProof?.outcome !== 'invalid' && Number(job.attempts || 0) < 3) {
      await env.DB.prepare(`UPDATE device_jobs SET status = 'queued', assigned_device_id = NULL,
        assigned_command_id = NULL, assigned_at = NULL, last_error = ? WHERE id = ?`)
        .bind(safeText(result.message || '기기 작업 실패로 재배정', 300), job.id).run();
    } else {
      await env.DB.prepare(`UPDATE device_jobs SET status = 'failed', completed_at = ?, last_error = ? WHERE id = ?`)
        .bind(completedAt, safeText(result.message || '기기 작업 실패', 300), job.id).run();
    }
  }
  return json({ ok: true, commandId, status, completedAt,
    ...(browserAuthRequired ? {code:'AUTH_REQUIRED',retrying:false} : {}),
    ...(browserProofInvalid ? {code:'BACKGROUND_BROWSER_PROOF_INVALID',retrying:false} : {}),
  }, 200, request, env);
}

async function handleAgent(request, env) {
  const path = new URL(request.url).pathname;
  if (request.method === 'POST' && path === `${AGENT_PREFIX}/enroll`) return enrollAgent(request, env);
  const device = await authenticateDevice(request, env);
  if (!device) return json({ error: '기기 인증에 실패했습니다.', code: 'DEVICE_AUTH_REQUIRED' }, 401, request, env);
  if (request.method === 'POST' && path === `${AGENT_PREFIX}/heartbeat`) return heartbeat(request, env, device);
  if (request.method === 'GET' && path === `${AGENT_PREFIX}/commands/next`) return nextCommand(request, env, device);
  const resultMatch = path.match(/^\/api\/device-agent\/commands\/([^/]+)\/result$/);
  if (request.method === 'POST' && resultMatch) return commandResult(request, env, device, decodeURIComponent(resultMatch[1]));
  return json({ error: 'Device Agent API 경로를 찾을 수 없습니다.' }, 404, request, env);
}

export async function handleDeviceControl(request, env) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith(ADMIN_PREFIX) && !path.startsWith(AGENT_PREFIX)) return null;
  if (!env.DB) return json({ error: 'Device Control 데이터베이스가 연결되지 않았습니다.' }, 503, request, env);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request, env) });
  // The heartbeat observer must never trigger schema DDL or job reconciliation.
  if (request.method === 'GET' && path === `${ADMIN_PREFIX}/readiness`) return handleAdmin(request, env);
  await ensureSchema(env.DB);
  if (path.startsWith(ADMIN_PREFIX)) return handleAdmin(request, env);
  return handleAgent(request, env);
}

// Protected USER2 native Hyper-V receipt projection convergence.
