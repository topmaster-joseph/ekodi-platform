import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleRealtimeMeeting, meetingAccessGuard, meetingChatGuard, meetingPublishGuard, VIDEO_MEETING_POLICY_ID } from '../realtime-meeting.js';
import { realtimeTenant } from '../realtime-tenant-registry.js';
import { meetHubPage, meetPathSlug, meetSlugFor, tenantMeetPage } from '../tenant-meet-page.js';
import { realtimeTenantList } from '../realtime-tenant-registry.js';

// Real SQLite with the real migrations, behind the small D1 surface the worker uses.
function d1() {
  const db = new DatabaseSync(':memory:');
  for (const file of ['0083_realtime_communication_core.sql', '0084_realtime_media_fabric.sql', '0097_realtime_chat_participant_sources.sql', '202612140100_realtime_video_meetings.sql', '202612140300_realtime_meeting_waiting_room.sql']) db.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  return { raw: db, async batch(statements) { db.exec('BEGIN'); try { const results = []; for (const statement of statements) results.push(await statement.run()); db.exec('COMMIT'); return results; } catch (error) { db.exec('ROLLBACK'); throw error; } }, prepare(sql) { return { bind(...args) { const st = db.prepare(sql); return { first: async () => st.get(...args) ?? null, all: async () => ({ results: st.all(...args) }), run: async () => { const result = st.run(...args); return { success: true, meta: { changes: Number(result.changes) } }; } }; } }; } };
}
const USERS = { host: { email: 'pastor@ekodi.kr', role: 'owner' }, alice: { email: 'alice@example.test', role: '' }, bob: { email: 'bob@example.test', role: '' } };
let seq = 0;
function harness() {
  const env = { DB: d1() };
  const ctx = {
    json: (request, env, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } }),
    entitlementFor: async request => { const who = USERS[(request.headers.get('authorization') || '').replace('Bearer ', '')]; return who ? { identity: { email: who.email }, role: who.role, tier: 'church' } : { identity: null, role: '' }; },
    subjectOf: identity => `person:${identity.email}`,
    realtimeTenant, adminRoles: new Set(['owner', 'admin', 'tenant_admin', 'manager', 'operator']),
    evaluate: () => ({ allowed: true, limits: { maxInteractiveParticipants: 100 } }), newId: prefix => `${prefix}_${(++seq).toString(16).padStart(8, '0')}`,
  };
  const call = async (user, method, path, body) => {
    const request = new Request(`https://ekodi.kr/api/realtime/meetings${path}`, { method, headers: { authorization: `Bearer ${user}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const response = await handleRealtimeMeeting(request, env, new URL(request.url), body || null, ctx);
    return { status: response.status, data: await response.json() };
  };
  const session = (roomId, user, id) => { env.DB.raw.prepare(`INSERT INTO realtime_media_sessions (id,room_id,tenant_id,actor_key,role,provider,provider_session_id,access_hash,status,created_at,updated_at) VALUES (?,?,?,?,?,'cloudflare-realtime',?,?,'active',datetime('now'),datetime('now'))`).run(id, roomId, 'ekodichurch', `person:${USERS[user].email}`, 'presenter', `p-${id}`, 'h'); return { id, actor_key: `person:${USERS[user].email}`, role: 'presenter', provider_session_id: `p-${id}` }; };
  const track = (roomId, providerSession, name, kind, source) => env.DB.raw.prepare(`INSERT INTO realtime_media_tracks (id,room_id,tenant_id,publisher_session_id,track_name,media_kind,source_type,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,'active',datetime('now'),datetime('now'))`).run(`t-${name}`, roomId, 'ekodichurch', providerSession, name, kind, source);
  return { env, call, session, track };
}

test('only a tenant admin opens a meeting; the open meeting is discoverable and reused', async () => {
  const h = harness();
  assert.equal((await h.call('alice', 'POST', '', { tenant: 'church' })).status, 403);
  const created = await h.call('host', 'POST', '', { tenant: 'church', title: '수요 소그룹', screenShare: 'host' });
  assert.equal(created.status, 201);
  assert.match(created.data.meetingUrl, /^https:\/\/ekodi\.kr\/meet\/ekodichurch\/\?room=/);
  const again = await h.call('host', 'POST', '', { tenant: 'church' });
  assert.equal(again.data.reused, true);
  assert.equal(again.data.roomId, created.data.roomId);
  const open = await h.call('alice', 'GET', '/open?tenant=church');
  assert.equal(open.data.meeting.roomId, created.data.roomId);
  assert.equal(open.data.meeting.title, '수요 소그룹');
});

test('participants join with policy defaults, see each other, and the host controls them', async () => {
  const h = harness();
  const { data: { roomId } } = await h.call('host', 'POST', '', { tenant: 'church', screenShare: 'host' });
  const host = await h.call('host', 'POST', `/${roomId}/join`, { displayName: '목사님' });
  assert.equal(host.data.policy, VIDEO_MEETING_POLICY_ID);
  assert.equal(host.data.me.role, 'host');
  assert.equal(host.data.me.permissions.screen, true);
  const waiting = await h.call('alice', 'POST', `/${roomId}/join`, { displayName: '앨리스' });
  // 대기실: Alice waits — no roster, no chat, no media — until the host admits her.
  assert.equal(waiting.data.me.waiting, true);
  assert.deepEqual(waiting.data.participants, []);
  const roomRow = await h.env.DB.prepare('SELECT * FROM realtime_rooms WHERE id=?').bind(roomId).first();
  assert.equal((await meetingChatGuard(h.env, roomRow, 'person:alice@example.test')).error, 'meeting_waiting');
  assert.equal(await meetingAccessGuard(h.env, roomRow, 'person:alice@example.test'), 'meeting_waiting');
  assert.equal(await meetingPublishGuard(h.env, roomRow, { actor_key: 'person:alice@example.test' }, [{ kind: 'audio' }]), 'meeting_waiting');
  const hostView = await h.call('host', 'POST', `/${roomId}/heartbeat`, {});
  assert.deepEqual(hostView.data.waiting.map(w => w.displayName), ['앨리스']);
  assert.equal(hostView.data.participants.some(p => p.displayName === '앨리스'), false);
  assert.equal((await h.call('alice', 'PATCH', `/${roomId}/participants/${hostView.data.waiting[0].id}`, { admit: true })).status, 403, 'only moderators admit');
  await h.call('host', 'PATCH', `/${roomId}/participants/${hostView.data.waiting[0].id}`, { admit: true });
  const alice = await h.call('alice', 'POST', `/${roomId}/heartbeat`, {});
  assert.equal(alice.data.me.waiting, false);
  assert.equal(await meetingAccessGuard(h.env, roomRow, 'person:alice@example.test'), null);
  assert.equal(alice.data.me.role, 'participant');
  assert.deepEqual(alice.data.me.permissions, { mic: true, camera: true, screen: false, chat: true });
  assert.equal((await h.call('alice', 'POST', `/${roomId}/join`, { displayName: '앨리스' })).data.me.waiting, false, 'an admitted participant reconnects without waiting again');

  // Alice publishes and declares her session; the host's roster lists her tracks.
  const s = h.session(roomId, 'alice', 'ms_alice');
  h.track(roomId, s.provider_session_id, 'a-mic', 'audio', 'microphone');
  h.track(roomId, s.provider_session_id, 'a-cam', 'video', 'camera');
  await h.call('alice', 'POST', `/${roomId}/heartbeat`, { micOn: true, cameraOn: true, handRaised: true, speakerOn: false, mediaSessionId: 'ms_alice' });
  const roster = await h.call('host', 'POST', `/${roomId}/heartbeat`, {});
  const seen = roster.data.participants.find(p => p.displayName === '앨리스');
  assert.equal(seen.micOn, true);
  assert.equal(seen.handRaised, true);
  assert.equal(seen.speakerOn, false, '스피커 꺼짐 is shown separately from the mic');
  assert.equal(seen.micOn, true);
  assert.deepEqual(seen.tracks.map(t => t.trackName).sort(), ['a-cam', 'a-mic']);

  // A session that is not Alice's own is never accepted as hers.
  h.session(roomId, 'bob', 'ms_bob');
  await h.call('alice', 'POST', `/${roomId}/heartbeat`, { mediaSessionId: 'ms_bob' });
  assert.equal((await h.call('host', 'POST', `/${roomId}/heartbeat`, {})).data.participants.find(p => p.displayName === '앨리스').tracks.length, 0);
  await h.call('alice', 'POST', `/${roomId}/heartbeat`, { mediaSessionId: 'ms_alice' });

  // Participants cannot moderate.
  assert.equal((await h.call('alice', 'PATCH', `/${roomId}/participants/${seen.id}`, { mute: true })).status, 403);

  // Host mute + lower hand; self-unmute off keeps her muted.
  await h.call('host', 'PATCH', `/${roomId}/policy`, { allowSelfUnmute: false });
  const muted = await h.call('host', 'PATCH', `/${roomId}/participants/${seen.id}`, { mute: true, lowerHand: true });
  const afterMute = muted.data.participants.find(p => p.id === seen.id);
  assert.equal(afterMute.hostMuted, true);
  assert.equal(afterMute.micOn, false);
  assert.equal(afterMute.handRaised, false);
  const retry = await h.call('alice', 'POST', `/${roomId}/heartbeat`, { micOn: true });
  assert.equal(retry.data.me.micOn, false, 'self-unmute is off');
  await h.call('host', 'PATCH', `/${roomId}/policy`, { allowSelfUnmute: true });
  assert.equal((await h.call('alice', 'POST', `/${roomId}/heartbeat`, { micOn: true })).data.me.micOn, true);

  // Screen share follows the room switch; chat can be switched off.
  assert.equal((await h.call('alice', 'POST', `/${roomId}/heartbeat`, { screenOn: true })).data.me.screenOn, false);
  await h.call('host', 'PATCH', `/${roomId}/policy`, { screenShare: 'all', chatEnabled: false });
  const allowed = await h.call('alice', 'POST', `/${roomId}/heartbeat`, { screenOn: true });
  assert.equal(allowed.data.me.permissions.screen, true);
  assert.equal(allowed.data.me.screenOn, true);
  const room = await h.env.DB.prepare('SELECT * FROM realtime_rooms WHERE id=?').bind(roomId).first();
  assert.equal((await meetingChatGuard(h.env, room, 'person:alice@example.test')).error, 'meeting_chat_disabled');
  assert.equal((await meetingChatGuard(h.env, room, 'person:pastor@ekodi.kr')).error, null, 'host may still post');

  // Publishing is checked against her permissions.
  await h.call('host', 'PATCH', `/${roomId}/participants/${seen.id}`, { cameraAllowed: false });
  assert.equal(await meetingPublishGuard(h.env, room, s, [{ kind: 'video', sourceType: 'camera' }]), 'meeting_camera_not_allowed');
  assert.equal(await meetingPublishGuard(h.env, room, s, [{ kind: 'audio', sourceType: 'microphone' }]), null);
  assert.equal(await meetingPublishGuard(h.env, room, s, [{ kind: 'video', sourceType: 'program' }]), 'meeting_camera_not_allowed');

  // Removal: closes her media, drops her from every roster, blocks rejoin, publishing and chat.
  const removed = await h.call('host', 'PATCH', `/${roomId}/participants/${seen.id}`, { remove: true });
  assert.equal(removed.data.participants.some(p => p.id === seen.id), false);
  const tracks = await h.env.DB.prepare(`SELECT COUNT(*) n FROM realtime_media_tracks WHERE publisher_session_id=? AND status='active'`).bind('p-ms_alice').first();
  assert.equal(tracks.n, 0);
  assert.equal((await h.call('alice', 'POST', `/${roomId}/heartbeat`, {})).data.error, 'meeting_removed');
  assert.equal((await h.call('alice', 'POST', `/${roomId}/join`, {})).status, 403);
  assert.equal(await meetingPublishGuard(h.env, room, s, [{ kind: 'audio' }]), 'meeting_removed');
  assert.equal((await meetingChatGuard(h.env, room, 'person:alice@example.test')).error, 'meeting_removed');
});

test('lock, promotion to co-host and ending the meeting', async () => {
  const h = harness();
  const { data: { roomId } } = await h.call('host', 'POST', '', { tenant: 'church', waitingRoom: false });
  await h.call('host', 'POST', `/${roomId}/join`, {});
  const alice = await h.call('alice', 'POST', `/${roomId}/join`, {});
  await h.call('host', 'PATCH', `/${roomId}/policy`, { locked: true });
  assert.equal((await h.call('bob', 'POST', `/${roomId}/join`, {})).status, 423);
  assert.equal((await h.call('alice', 'POST', `/${roomId}/join`, {})).status, 200, 'an existing participant may reconnect');
  await h.call('host', 'PATCH', `/${roomId}/participants/${alice.data.me.id}`, { role: 'cohost' });
  const promoted = await h.call('alice', 'POST', `/${roomId}/heartbeat`, {});
  assert.equal(promoted.data.me.moderator, true);
  assert.equal(promoted.data.me.permissions.screen, true);
  assert.equal((await h.call('alice', 'PATCH', `/${roomId}/policy`, { muteAll: true })).status, 200);
  assert.equal((await h.call('alice', 'POST', `/${roomId}/end`, {})).data.ended, true);
  assert.equal((await h.call('host', 'POST', `/${roomId}/heartbeat`, {})).data.error, 'meeting_ended');
  assert.equal((await h.call('host', 'GET', '/open?tenant=church')).data.meeting, null);
});

test('non-meeting rooms are untouched by the meeting guards', async () => {
  const h = harness();
  const room = { id: 'room_live', tenant_id: 'ekodichurch' };
  assert.equal(await meetingPublishGuard(h.env, room, { actor_key: 'x' }, [{ kind: 'video', sourceType: 'program' }]), null);
  assert.equal(await meetingChatGuard(h.env, room, 'x'), null);
});

test('/meet/<site>/ page is separate from Live and grants camera, mic and screen capture', async () => {
  assert.equal(meetPathSlug('/meet/church/'), 'church');
  assert.equal(meetPathSlug('/meet/church'), 'church');
  assert.equal(meetPathSlug('/meet/../x'), '');
  const response = tenantMeetPage(realtimeTenant('church'), 'church');
  const html = await response.text();
  assert.equal(response.headers.get('x-ekodi-route'), 'video-meeting');
  assert.match(response.headers.get('permissions-policy'), /camera=\(self\).*microphone=\(self\).*display-capture=\(self\)/);
  for (const id of ['ctlMic', 'ctlCam', 'ctlScreen', 'ctlHand', 'ctlPeople', 'ctlChat', 'hostMuteAll', 'setLocked', 'hostEnd', 'meetCreateForm']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /\/tenant-meet\.js\?v=/);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /tenantMeetPage\(meetTenant,meetSlug\)/);
  const site = readFileSync(new URL('../site-worker.js', import.meta.url), 'utf8');
  assert.match(site, /'\/tenant-meet\.js'/);
});

test('meeting page reuses the site sign-in (Supabase session in localStorage) without rewriting it', () => {
  const js = readFileSync(new URL('../tenant-meet.js', import.meta.url), 'utf8');
  assert.match(js, /SITE_SESSION_KEY = \/\^sb-\[a-z0-9\]\+-auth-token/);
  assert.match(js, /return siteToken\(\) \|\| own/);
  assert.doesNotMatch(js, /localStorage\.setItem\([^)]*auth-token/, 'never rewrites the site session');
  assert.match(js, /if \(current !== tabToken\(\)\) return current;/, 'only the tab-owned token is refreshed here');
});

test('/meet/ hub lists every site entrance and open meetings for signed-in members only', async () => {
  const h = harness();
  assert.equal((await h.call('nobody', 'GET', '/open-all')).status, 401);
  const { data: { roomId } } = await h.call('host', 'POST', '', { tenant: 'church', title: '심야 나눔' });
  await h.call('host', 'POST', `/${roomId}/join`, {});
  const all = await h.call('alice', 'GET', '/open-all');
  assert.deepEqual(all.data.meetings.map(m => [m.tenant, m.title, m.participantCount]), [['ekodichurch', '심야 나눔', 1]]);
  assert.equal(meetSlugFor(realtimeTenant('church')), 'church');
  const response = meetHubPage(realtimeTenantList());
  const html = await response.text();
  assert.equal(response.headers.get('x-ekodi-route'), 'video-meeting-hub');
  assert.match(html, /data-meet-hub="1"/);
  assert.match(html, /href="\/meet\/church\/"/);
  assert.equal((html.match(/data-meet-tenant=/g) || []).length, realtimeTenantList().length);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /if\(url\.pathname==='\/meet\/'\)return meetHubPage\(realtimeTenantList\(\)\)/);
});

test('host denies a waiting participant, or turns the waiting room off to admit everyone', async () => {
  const h = harness();
  const { data: { roomId } } = await h.call('host', 'POST', '', { tenant: 'church' });
  await h.call('host', 'POST', `/${roomId}/join`, {});
  await h.call('alice', 'POST', `/${roomId}/join`, {});
  await h.call('bob', 'POST', `/${roomId}/join`, {});
  const view = await h.call('host', 'POST', `/${roomId}/heartbeat`, {});
  const alice = view.data.waiting.find(w => w.displayName === 'alice');
  await h.call('host', 'PATCH', `/${roomId}/participants/${alice.id}`, { admit: false });
  const denied = await h.call('alice', 'POST', `/${roomId}/heartbeat`, {});
  assert.equal(denied.status, 403);
  assert.equal(denied.data.error, 'meeting_denied');
  assert.equal((await h.call('alice', 'POST', `/${roomId}/join`, {})).data.error, 'meeting_denied');
  const opened = await h.call('host', 'PATCH', `/${roomId}/policy`, { waitingRoom: false });
  assert.equal(opened.data.meeting.waitingRoom, false);
  assert.ok(opened.data.participants.some(p => p.displayName === 'bob'), 'turning the waiting room off admits who was waiting');
});

test('meeting client: speaker off is separate from mic, and phones share photos or the rear camera', () => {
  const js = readFileSync(new URL('../tenant-meet.js', import.meta.url), 'utf8');
  assert.match(js, /tile\.video\.muted = !audible \|\| !state\.speakerOn;/);
  assert.match(js, /DESKTOP_SCREEN = Boolean\(navigator\.mediaDevices\?\.getDisplayMedia\) && !\/Android\|iPhone/);
  assert.match(js, /canvas\.captureStream\(5\)/);
  assert.match(js, /facingMode: \{ ideal: 'environment' \}/);
  assert.doesNotMatch(js, /\$\('ctlScreen'\)\.hidden =/);
  const html = tenantMeetPage(realtimeTenant('church'), 'church');
  return html.text().then(text => { for (const id of ['ctlSpeaker', 'shareSheet', 'shareImagesOpt', 'shareCameraOpt', 'waitingBox', 'hostAdmitAll', 'setWaitingRoom', 'meetCreateWaiting']) assert.ok(text.includes(`id="${id}"`), id); });
});

test('fixed site entrance lists distinct named open meetings for authenticated users, preserving legacy reuse', async () => {
  const h = harness();
  const first = await h.call('host', 'POST', '', { tenant: 'church', separateRoom: true, title: '말씀읽기' });
  const second = await h.call('host', 'POST', '', { tenant: 'church', separateRoom: true, title: '주일예배' });
  assert.equal(first.status, 201); assert.equal(second.status, 201);
  assert.notEqual(first.data.roomId, second.data.roomId);
  assert.equal((await h.call('host', 'POST', '', { tenant: 'church', separateRoom: true, title: '말씀읽기' })).data.roomId, first.data.roomId);
  assert.equal((await h.call('nobody', 'GET', '/open?tenant=church&list=1')).status, 401);
  const directory = await h.call('alice', 'GET', '/open?tenant=church&list=1');
  assert.deepEqual(directory.data.meetings.map(m => m.title).sort(), ['말씀읽기', '주일예배'].sort());
  assert.equal((await h.call('alice', 'GET', '/open?tenant=mission&list=1')).data.meetings.length, 0);
  assert.equal((await h.call('alice', 'POST', '', { tenant: 'church', separateRoom: true, title: '차단' })).status, 403);
  await h.call('host', 'POST', `/${first.data.roomId}/end`, {});
  assert.deepEqual((await h.call('alice', 'GET', '/open?tenant=church&list=1')).data.meetings.map(m => m.title), ['주일예배']);
});
test('named meetings cannot exceed aggregate seat limits or create orphan rooms', async () => {
  const h = harness();
  for (let i = 0; i < 4; i++) assert.equal((await h.call('host', 'POST', '', { tenant: 'church', separateRoom: true, title: '모임'+i, maxParticipants: 25 })).status, 201);
  assert.equal((await h.call('host', 'POST', '', { tenant: 'church', separateRoom: true, title: '추가 모임' })).data.error, 'meeting_capacity_reached');
  assert.equal(h.env.DB.raw.prepare('SELECT COUNT(*) AS n FROM realtime_rooms').get().n, 4);
});
test('view sizing only updates layout state, with the existing action bar outside the video region', async () => {
  const html = await tenantMeetPage(realtimeTenant('church'), 'church').text();
  const js = readFileSync(new URL('../tenant-meet.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../tenant-meet.css', import.meta.url), 'utf8');
  for (const mode of ['normal', 'medium', 'max']) assert.ok(html.includes(`data-meet-layout="${mode}"`));
  for (const id of ['ctlMic', 'ctlCam', 'ctlSpeaker', 'ctlScreen', 'ctlHand', 'ctlPeople', 'ctlChat', 'ctlInvite', 'ctlLeave']) assert.ok(html.includes(`id="${id}"`));
  assert.ok(html.indexOf('class="meet-bar"') > html.indexOf('</aside>'));
  assert.match(js, /history\.replaceState\(null, '', cfg\.meetPath\)/);
  assert.match(js, /function setMeetLayout\(mode\)/);
  assert.match(css, /meet-room\[data-layout="max"\]/);
  assert.match(css, /\.meet-room \.meet-bar\{grid-row:3/);
});
