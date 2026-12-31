// EKODI-LIVE-RELAY-CLOUD-001 — 브라우저 방송을 유튜브·페이스북 등으로 함께 내보내는 에코디 클라우드 중계장치.
//
//   방송 준비실(브라우저) ─ WSS ─▶ 이 워커 ─▶ 사이트별 중계방(Durable Object + Container) ─ RTMPS ─▶ 외부 채널
//
// - 중계장치는 방송할 때만 켜지고, 방송이 끊기면 몇 분 안에 스스로 꺼진다.
// - 송출처 등록·입장권 발급은 LiveRelayControl(서비스 바인딩 RPC)로만 된다. 진행자 권한은 Control API가 먼저 확인한다.
// - 공개 주소는 한 번만 쓰는 입장권이 있어야 하는 방송 입력(ingest)과 상태 확인(health) 둘뿐이다.
// - 스트림 키는 사이트별 중계방 저장소에만 있고, 다시 읽어 주는 기능은 없다(가린 끝자리만).
import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import { withEdgeTrafficShield } from './edge-traffic-shield.js';
import { LIVE_RELAY_POLICY_ID, LIVE_RELAY_INGEST_PATH, LIVE_RELAY_HEALTH_PATH, LIVE_RELAY_MAX_DESTINATIONS, TICKET_TTL_MS, IDLE_STOP_MS, MAX_RUN_MS, destinationView, tenantKey, relayStatusView, cleanProgram, relayTargets, youtubeAutoAllowed } from './live-relay-policy.js';

const PORT = 8080;
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const PROBE_ROOM = '__probe__';

export class LiveRelay extends DurableObject {
  async list() { return (await this.ctx.storage.get('destinations')) || []; }
  async destinations() { return (await this.list()).map(destinationView); }
  async addDestination(d) {
    const rows = await this.list();
    // 같은 채널(예: 유튜브)을 다시 저장하면 새 키로 바꾼다.
    const kept = rows.filter(r => !(r.platform === d.platform && r.label === d.label));
    if (kept.length >= LIVE_RELAY_MAX_DESTINATIONS) return { ok: false, error: 'simulcast_destination_limit' };
    const row = { id: `cloud_${crypto.randomUUID().replaceAll('-', '').slice(0, 24)}`, platform: d.platform, label: d.label, url: d.url, host: d.host, streamKey: d.streamKey, keyHint: d.keyHint, enabled: true, createdAt: new Date().toISOString() };
    await this.ctx.storage.put('destinations', [...kept, row]);
    return { ok: true, destination: destinationView(row) };
  }
  async toggleDestination(id, enabled) {
    const rows = await this.list(), row = rows.find(r => r.id === id);
    if (!row) return { ok: false, error: 'simulcast_destination_not_found' };
    row.enabled = Boolean(enabled); await this.ctx.storage.put('destinations', rows);
    return { ok: true, destination: destinationView(row) };
  }
  async updateDestination(id, edit) {
    const rows = await this.list(), row = rows.find(r => r.id === id);
    if (!row) return { ok: false, error: 'simulcast_destination_not_found' };
    if (rows.some(r => r.id !== id && r.platform === row.platform && r.label === edit.label)) return { ok: false, error: 'destination_label_duplicate' };
    Object.assign(row, { label: edit.label, ...(edit.streamKey ? { streamKey: edit.streamKey, keyHint: edit.keyHint } : {}) });
    await this.ctx.storage.put('destinations', rows);
    return { ok: true, destination: destinationView(row) };
  }
  async removeDestination(id) {
    const rows = await this.list(), next = rows.filter(r => r.id !== id);
    if (next.length === rows.length) return { ok: false, error: 'simulcast_destination_not_found' };
    await this.ctx.storage.put('destinations', next); return { ok: true };
  }
  async programs() { return (await this.ctx.storage.get('programs')) || {}; }
  async saveProgram(input) {
    const next = cleanProgram(input); if (!next.ok) return next;
    const program = { ...next.program, updatedAt: new Date().toISOString() }, programs = { ...(await this.programs()), [next.activity]: program };
    await this.ctx.storage.put('programs', programs);
    return { ok: true, activity: next.activity, program };
  }
  // 이번 방송에만 쓰는 유튜브 자동 방송 정보. 키는 여기(중계방 저장소)에만 있고 화면으로 돌려주지 않는다.
  async youtubeAllowed() { return youtubeAutoAllowed(await this.list()); }
  async setYoutubeLive(live) { if (live) await this.ctx.storage.put('youtubeLive', { ...live, at: Date.now() }); else await this.ctx.storage.delete('youtubeLive'); return { ok: true }; }
  async youtubeLive() { const live = await this.ctx.storage.get('youtubeLive'); return live ? { broadcastId: live.broadcastId, watchUrl: live.watchUrl, privacy: live.privacy } : null; }
  async issueTicket(options = {}) {
    const scope = options?.test === true ? 'test' : 'live';
    if (!relayTargets(await this.list(), scope, await this.ctx.storage.get('youtubeLive')).length) return { ok: false, error: 'relay_no_enabled_destination' };
    const ticket = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
    await this.ctx.storage.put('ticket', { ticket, scope, expires: Date.now() + TICKET_TTL_MS });
    return { ok: true, ticket, scope };
  }
  async status() {
    const destinations = await this.destinations();
    let engine = null;
    if (this.ctx.container?.running) engine = await this.call('/status').then(r => r.json()).catch(() => null);
    return relayStatusView(destinations, Boolean(this.ctx.container?.running), engine);
  }
  call(path, init) { return this.ctx.container.getTcpPort(PORT).fetch(`http://relay${path}`, init); }
  async boot() {
    const c = this.ctx.container; if (!c) throw new Error('relay_engine_unavailable');
    if (!c.running) {
      c.start({ enableInternet: true });
      c.monitor().catch(() => {});
      await this.ctx.storage.put('startedAt', Date.now());
    }
    await this.ctx.storage.put('activeAt', Date.now());
    await this.ctx.storage.setAlarm(Date.now() + 60000);
    for (let i = 0; i < 60; i++) {
      try { if ((await this.call('/health')).ok) return; } catch {}
      await new Promise(r => setTimeout(r, 500));
    }
    throw new Error('relay_engine_start_timeout');
  }
  async stop() { if (this.ctx.container?.running) await this.call('/stop', { method: 'POST' }).catch(() => {}); return { ok: true }; }
  async alarm() {
    const c = this.ctx.container; if (!c?.running) return;
    const now = Date.now(), status = await this.call('/status').then(r => r.json()).catch(() => null);
    if (status?.live) await this.ctx.storage.put('activeAt', now);
    const activeAt = status?.live ? now : (await this.ctx.storage.get('activeAt')) || 0;
    const startedAt = (await this.ctx.storage.get('startedAt')) || now;
    if (now - activeAt > IDLE_STOP_MS || now - startedAt > MAX_RUN_MS) { await c.destroy(); return; }
    await this.ctx.storage.setAlarm(now + 60000);
  }
  // 새 버전마다 한 번만: 클라우드 안에서 유튜브·페이스북 송출 주소까지 실제로 연결되는지 확인하고 결과를 남긴다.
  async probe(version) {
    const saved = await this.ctx.storage.get('probe');
    if (saved?.version === version && (saved.ok || Date.now() - saved.at < 10 * 60000)) return saved;
    let result;
    try { await this.boot(); const r = await (await this.call('/probe')).json(); result = { version, at: Date.now(), ok: r.targets.every(t => t.ok), targets: r.targets }; }
    catch (error) { result = { version, at: Date.now(), ok: false, error: String(error?.message || 'probe_failed').slice(0, 160) }; }
    await this.ctx.storage.put('probe', result);
    if (this.ctx.container?.running) await this.ctx.container.destroy().catch(() => {});
    return result;
  }
  async fetch(request) {
    const given = new URL(request.url).searchParams.get('ticket') || '';
    const saved = await this.ctx.storage.get('ticket');
    if (!saved || given.length !== 64 || saved.ticket !== given || saved.expires < Date.now()) return reply({ ok: false, error: 'relay_ticket_invalid' }, 403);
    await this.ctx.storage.delete('ticket');
    try {
      await this.boot();
      const destinations = relayTargets(await this.list(), saved.scope, await this.ctx.storage.get('youtubeLive')).map(({ id, url, streamKey }) => ({ id, url, streamKey }));
      await this.call('/prepare', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ destinations }) });
      return await this.call('/ingest', { headers: { upgrade: 'websocket' } });
    } catch (error) { console.error('live relay start failed', String(error?.message || error).slice(0, 160)); return reply({ ok: false, error: 'relay_engine_unavailable' }, 503); }
  }
}

const roomOf = (env, tenant) => env.LIVE_RELAY.get(env.LIVE_RELAY.idFromName(tenantKey(tenant)), { locationHint: 'apac' });

export class LiveRelayControl extends WorkerEntrypoint {
  destinations(tenant) { return roomOf(this.env, tenant).destinations(); }
  addDestination(tenant, d) { return roomOf(this.env, tenant).addDestination(d); }
  toggleDestination(tenant, id, enabled) { return roomOf(this.env, tenant).toggleDestination(id, enabled); }
  updateDestination(tenant, id, edit) { return roomOf(this.env, tenant).updateDestination(id, edit); }
  removeDestination(tenant, id) { return roomOf(this.env, tenant).removeDestination(id); }
  status(tenant) { return roomOf(this.env, tenant).status(); }
  stop(tenant) { return roomOf(this.env, tenant).stop(); }
  issueTicket(tenant, options) { return roomOf(this.env, tenant).issueTicket(options); }
  youtubeAllowed(tenant) { return roomOf(this.env, tenant).youtubeAllowed(); }
  setYoutubeLive(tenant, live) { return roomOf(this.env, tenant).setYoutubeLive(live); }
  youtubeLive(tenant) { return roomOf(this.env, tenant).youtubeLive(); }
  programs(tenant) { return roomOf(this.env, tenant).programs(); }
  saveProgram(tenant, input) { return roomOf(this.env, tenant).saveProgram(input); }
}

const entry = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === LIVE_RELAY_HEALTH_PATH && request.method === 'GET') {
      const version = env.CF_VERSION_METADATA?.id || 'unknown';
      const probe = await env.LIVE_RELAY.get(env.LIVE_RELAY.idFromName(PROBE_ROOM), { locationHint: 'apac' }).probe(version);
      return reply({ ok: probe.ok, service: 'ekodi-live-relay', policy: LIVE_RELAY_POLICY_ID, version, targets: probe.targets || [], error: probe.error || null, checkedAt: new Date(probe.at).toISOString() });
    }
    if (url.pathname === LIVE_RELAY_INGEST_PATH) {
      if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return reply({ ok: false, error: 'websocket_required' }, 426);
      if (request.headers.get('origin') !== 'https://ekodi.kr') return reply({ ok: false, error: 'origin_not_allowed' }, 403);
      let key; try { key = tenantKey(url.searchParams.get('tenant')); } catch { return reply({ ok: false, error: 'invalid_tenant' }, 400); }
      return roomOf(env, key).fetch(request);
    }
    return reply({ ok: false, error: 'not_found' }, 404);
  },
};

export default withEdgeTrafficShield(entry, { service: 'live-relay' });
