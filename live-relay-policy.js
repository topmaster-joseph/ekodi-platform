// EKODI-LIVE-RELAY-CLOUD-001 공통 규칙(워커·Control API·테스트 공용, 플랫폼 전용 모듈에 의존하지 않음).
export const LIVE_RELAY_POLICY_ID = 'EKODI-LIVE-RELAY-CLOUD-001';
export const LIVE_RELAY_INGEST_PATH = '/api/realtime/cloud-relay/ingest';
export const LIVE_RELAY_HEALTH_PATH = '/api/realtime/cloud-relay/health';
export const LIVE_RELAY_MAX_DESTINATIONS = 5;
export const TICKET_TTL_MS = 60 * 1000;
export const IDLE_STOP_MS = 3 * 60 * 1000;
export const MAX_RUN_MS = 6 * 60 * 60 * 1000;

export function tenantKey(value) {
  const key = String(value || '').trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(key)) throw new Error('invalid_tenant');
  return key;
}
// 스트림 키는 절대 돌려주지 않는다.
export function destinationView(d) {
  return { id: d.id, platform: d.platform, label: d.label, ingestHost: d.host, keyHint: d.keyHint, enabled: d.enabled !== false, createdAt: d.createdAt || null };
}
export function relayStatusView(destinations, running, engine) {
  const outputs = new Map((engine?.session?.outputs || []).map(o => [o.id, o]));
  return {
    running: Boolean(running), live: Boolean(engine?.live), receiving: Boolean(engine?.session?.receiving),
    destinations: destinations.map(d => { const o = outputs.get(d.id); return { ...d, state: o ? o.state : 'idle', error: o?.error || null }; }),
  };
}
