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
// LIVE-PROGRAM-001 (2026-12-31 소유자 지시): 방송 종류별 왼쪽 화면 내용·제목·배치. 키가 아닌 방송 문구만 담는다.
export const PROGRAM_ACTIVITIES = Object.freeze(['sunday', 'saturday', 'prayer', 'fellowship', 'event', 'mission', 'live',
  // LIVE-PROGRAM-BIZ-001 (2026-12-31 소유자 지시): 에코디비즈 방송 종류.
  'showcase', 'homepage', 'ai-agency', 'seminar', 'consult']);
export const PROGRAM_LAYOUTS = Object.freeze(['text', 'half', 'video']);
export function cleanProgram(input = {}) {
  const activity = String(input.activity || '');
  if (!PROGRAM_ACTIVITIES.includes(activity)) return { ok: false, error: 'invalid_program_activity' };
  const tidy = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, max);
  return { ok: true, activity, program: { title: tidy(input.title, 80).replace(/\n/g, ' ').trim(), text: tidy(input.text, 6000).trim(), layout: PROGRAM_LAYOUTS.includes(input.layout) ? input.layout : '' } };
}
// 시험방송은 유튜브로만 나간다(페이스북 등은 켜져 있어도 제외).
export const ticketDestinations = (rows, scope) => rows.filter(d => d.enabled && (scope !== 'test' || d.platform === 'youtube'));
// YOUTUBE-LIVE-AUTO-001: 자동 설정된 유튜브 방송이 있으면 손으로 넣은 유튜브 키 대신 그 방송으로 보낸다.
export const LIVE_YOUTUBE_TTL_MS = 12 * 60 * 60 * 1000;
export function relayTargets(rows, scope, youtube, now = Date.now()) {
  const targets = ticketDestinations(rows, scope).map(({ id, platform, url, streamKey }) => ({ id, platform, url, streamKey }));
  const auto = youtube && youtubeAutoAllowed(rows) && now - Number(youtube.at || 0) < LIVE_YOUTUBE_TTL_MS && (youtube.privacy === 'unlisted') === (scope === 'test') ? youtube : null;
  if (!auto) return targets;
  const first = targets.find(d => d.platform === 'youtube');
  return [...targets.filter(d => d.platform !== 'youtube'), { id: first?.id || 'youtube_auto', platform: 'youtube', url: auto.url, streamKey: auto.streamKey }];
}
// 유튜브 체크를 꺼 두었으면 자동 방송도 만들지 않는다. 등록한 키가 없으면 자동 방송만으로 나간다.
export function youtubeAutoAllowed(rows) { const own = rows.filter(d => d.platform === 'youtube'); return !own.length || own.some(d => d.enabled); }
// 스트림 키는 절대 돌려주지 않는다.
// LIVE-DEST-EDIT-001 (2026-12-31 소유자 지시): 연결한 채널의 이름과 스트림 키를 고친다. 키를 비우면 그대로 둔다.
export function cleanDestinationEdit(input = {}) {
  const label = String(input.label ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40), streamKey = String(input.streamKey ?? '').trim();
  if (!label) return { ok: false, error: 'destination_label_required' };
  if (streamKey && !/^[A-Za-z0-9_\-.=?&~:%+]{4,256}$/.test(streamKey)) return { ok: false, error: 'invalid_stream_key' };
  return { ok: true, edit: { label, ...(streamKey ? { streamKey, keyHint: `••••${streamKey.slice(-4)}` } : {}) } };
}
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
