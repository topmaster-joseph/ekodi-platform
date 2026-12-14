// EKODI-VIDEO-MEETING-001 — 실시간 영상채팅(영상모임).
//
// A many-to-many video meeting, kept apart from one-to-many Live broadcasts.
// It reuses the same Cloudflare Realtime SFU rooms, media sessions and tracks
// (and the same EKODI sign-in), and adds:
//   - a meeting policy (default mic/camera, who may share screen, chat, self-unmute, lock);
//   - a participant roster with presence heartbeats;
//   - host/co-host controls: mute, stop video, permissions, lower hand, promote, remove.
//
// Enforcement is two-sided. The server refuses publishing a source the participant
// is not allowed to send (meetingPublishGuard) and refuses chat when chat is off
// (meetingChatGuard). Every receiver renders only the tracks this roster lists, and
// drops a participant's audio while host-muted, so a modified sender cannot keep
// talking to the room after a host mute or removal.

import { realtimeTenantList } from './realtime-tenant-registry.js';

export const VIDEO_MEETING_POLICY_ID = 'EKODI-VIDEO-MEETING-001';
const PREFIX = '/api/realtime/meetings';
const ACTIVE_WINDOW_MS = 45000;
const MAX_PARTICIPANTS_LIMIT = 25;
const MAX_OPEN_MEETINGS = 8;
const MODERATOR_ROLES = new Set(['host', 'cohost']);

function clean(value, max = 240) { return String(value ?? '').trim().slice(0, max); }
function bit(value) { return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0; }
function has(input, key) { return input && Object.prototype.hasOwnProperty.call(input, key); }
function activeSince() { return new Date(Date.now() - ACTIVE_WINDOW_MS).toISOString(); }

async function meetingRow(env, roomId) {
  return env.DB.prepare('SELECT * FROM realtime_meetings WHERE room_id=?').bind(roomId).first().catch(() => null);
}
async function participantByActor(env, roomId, actorKey) {
  if (!actorKey) return null;
  return env.DB.prepare('SELECT * FROM realtime_meeting_participants WHERE room_id=? AND actor_key=?').bind(roomId, actorKey).first();
}

export function safeMeetingPolicy(row) {
  if (!row) return null;
  return {
    roomId: row.room_id, tenantId: row.tenant_id, title: row.title || '영상모임',
    micDefault: Boolean(row.mic_default), cameraDefault: Boolean(row.camera_default),
    screenShare: row.screen_share === 'all' ? 'all' : 'host', chatEnabled: Boolean(row.chat_enabled),
    allowSelfUnmute: Boolean(row.allow_self_unmute), locked: Boolean(row.locked), waitingRoom: row.waiting_room === undefined ? true : Boolean(row.waiting_room),
    maxParticipants: Number(row.max_participants) || 12, createdAt: row.created_at, endedAt: row.ended_at || null,
  };
}

function safeParticipant(row, tracks = []) {
  return {
    id: row.id, displayName: row.display_name || '참여자', role: row.role,
    micOn: Boolean(row.mic_on), cameraOn: Boolean(row.camera_on), screenOn: Boolean(row.screen_on),
    handRaised: Boolean(row.hand_raised), hostMuted: Boolean(row.host_muted), videoStopped: Boolean(row.video_stopped),
    speakerOn: row.speaker_on === undefined ? true : Boolean(row.speaker_on), admitted: row.admitted === undefined ? true : Boolean(row.admitted),
    permissions: { mic: Boolean(row.mic_allowed), camera: Boolean(row.camera_allowed), screen: Boolean(row.screen_allowed), chat: Boolean(row.chat_allowed) },
    joinedAt: row.joined_at, tracks,
  };
}

// Tracks a receiver may pull for one participant: only from that participant's own
// declared, still-active media sessions.
async function participantTracks(env, row) {
  const out = [];
  for (const [sessionId, kind] of [[row.media_session_id, 'main'], [row.screen_session_id, 'screen']]) {
    if (!sessionId) continue;
    const session = await env.DB.prepare(`SELECT provider_session_id FROM realtime_media_sessions WHERE id=? AND room_id=? AND actor_key=? AND status='active'`).bind(sessionId, row.room_id, row.actor_key).first();
    if (!session?.provider_session_id) continue;
    const tracks = await env.DB.prepare(`SELECT track_name,media_kind,source_type FROM realtime_media_tracks WHERE room_id=? AND publisher_session_id=? AND status='active' ORDER BY created_at`).bind(row.room_id, session.provider_session_id).all();
    for (const track of tracks.results || []) {
      // Mic/camera on-off and host mute are applied by every receiver from the roster
      // flags, so a toggle never forces the room to re-subscribe. A stopped screen share
      // and a removed participant leave the list entirely.
      if (track.source_type === 'screen' && !row.screen_on) continue;
      out.push({ trackName: track.track_name, kind: track.media_kind, sourceType: track.source_type, sessionKind: kind });
    }
  }
  return out;
}

async function meetingState(env, room, meeting, me) {
  const fresh = me ? await env.DB.prepare('SELECT * FROM realtime_meeting_participants WHERE id=?').bind(me.id).first() : null;
  const base = { ok: true, policy: VIDEO_MEETING_POLICY_ID, room: { id: room.id, status: room.status, title: meeting.title || room.title }, meeting: safeMeetingPolicy(meeting) };
  // Waiting room: until a host admits them, a participant sees only their own waiting status.
  if (fresh && !fresh.admitted && !fresh.removed_at) return { ...base, me: { ...safeParticipant(fresh), waiting: true, removed: false, moderator: false }, participants: [], waiting: [] };
  const rows = await env.DB.prepare(`SELECT * FROM realtime_meeting_participants WHERE room_id=? AND admitted=1 AND removed_at IS NULL AND left_at IS NULL AND last_seen_at>? ORDER BY CASE role WHEN 'host' THEN 0 WHEN 'cohost' THEN 1 ELSE 2 END, joined_at LIMIT ?`).bind(room.id, activeSince(), MAX_PARTICIPANTS_LIMIT + 5).all();
  const participants = [];
  for (const row of rows.results || []) participants.push(safeParticipant(row, await participantTracks(env, row)));
  const moderator = Boolean(fresh && MODERATOR_ROLES.has(fresh.role));
  let waiting = [];
  if (moderator) {
    const w = await env.DB.prepare(`SELECT id,display_name,joined_at FROM realtime_meeting_participants WHERE room_id=? AND admitted=0 AND removed_at IS NULL AND left_at IS NULL AND last_seen_at>? ORDER BY joined_at LIMIT 50`).bind(room.id, activeSince()).all();
    waiting = (w.results || []).map(r => ({ id: r.id, displayName: r.display_name || '참여자', joinedAt: r.joined_at }));
  }
  return {
    ...base,
    me: fresh ? { ...safeParticipant(fresh), waiting: false, removed: Boolean(fresh.removed_at), moderator } : null,
    participants, waiting,
  };
}

// Any meeting access beyond the waiting room (chat read, media sessions) needs an admitted,
// not-removed participant. Returns an error code, or null (also for non-meeting rooms).
export async function meetingAccessGuard(env, room, actorKey) {
  const meeting = await meetingRow(env, room.id);
  if (!meeting) return null;
  const participant = await participantByActor(env, room.id, actorKey);
  if (!participant || participant.left_at) return 'meeting_join_required';
  if (participant.removed_at) return 'meeting_removed';
  if (!participant.admitted && !MODERATOR_ROLES.has(participant.role)) return 'meeting_waiting';
  return null;
}

async function closeActorMedia(env, room, actorKey, stamp) {
  const sessions = await env.DB.prepare(`SELECT id,provider_session_id FROM realtime_media_sessions WHERE room_id=? AND actor_key=? AND status='active'`).bind(room.id, actorKey).all();
  for (const session of sessions.results || []) {
    await env.DB.prepare(`UPDATE realtime_media_sessions SET status='closed',updated_at=? WHERE id=?`).bind(stamp, session.id).run();
    if (session.provider_session_id) await env.DB.prepare(`UPDATE realtime_media_tracks SET status='closed',updated_at=? WHERE room_id=? AND publisher_session_id=? AND status='active'`).bind(stamp, room.id, session.provider_session_id).run();
  }
}

async function admitWaiting(env, room, participantId, stamp) {
  const rows = await env.DB.prepare(`SELECT id,actor_key,role FROM realtime_meeting_participants WHERE room_id=? AND admitted=0 AND removed_at IS NULL${participantId ? ' AND id=?' : ''}`).bind(...(participantId ? [room.id, participantId] : [room.id])).all();
  for (const row of rows.results || []) {
    await env.DB.prepare('UPDATE realtime_meeting_participants SET admitted=1,last_seen_at=? WHERE id=?').bind(stamp, row.id).run();
    await env.DB.prepare(`INSERT OR REPLACE INTO realtime_room_members (room_id,tenant_id,user_id,role,joined_at,left_at) VALUES (?,?,?,?,?,NULL)`).bind(room.id, room.tenant_id, row.actor_key, MODERATOR_ROLES.has(row.role) ? 'cohost' : 'presenter', stamp).run();
  }
}

async function validSessionId(env, room, actorKey, value) {
  const id = clean(value, 80);
  if (!id) return null;
  const row = await env.DB.prepare(`SELECT id FROM realtime_media_sessions WHERE id=? AND room_id=? AND actor_key=? AND status='active'`).bind(id, room.id, actorKey).first();
  return row?.id || null;
}

// Publishing guard for realtime-control's publishTracks. Returns an error code or null.
export async function meetingPublishGuard(env, room, session, offered = []) {
  const meeting = await meetingRow(env, room.id);
  if (!meeting) return null;
  if (meeting.ended_at) return 'meeting_ended';
  const participant = await participantByActor(env, room.id, session.actor_key);
  if (!participant) return 'meeting_join_required';
  if (participant.removed_at) return 'meeting_removed';
  if (MODERATOR_ROLES.has(participant.role)) return null;
  if (!participant.admitted) return 'meeting_waiting';
  for (const track of offered) {
    const kind = clean(track?.kind, 10) === 'audio' ? 'audio' : 'video';
    const source = clean(track?.sourceType, 30) || (kind === 'audio' ? 'microphone' : 'camera');
    if (kind === 'audio' && !participant.mic_allowed) return 'meeting_mic_not_allowed';
    if (kind === 'video' && source === 'screen' && !participant.screen_allowed) return 'meeting_screen_not_allowed';
    if (kind === 'video' && source !== 'screen' && (source !== 'camera' || !participant.camera_allowed)) return 'meeting_camera_not_allowed';
  }
  return null;
}

// Chat guard for realtime-control's room chat. Returns null for non-meeting rooms.
export async function meetingChatGuard(env, room, actorKey) {
  const meeting = await meetingRow(env, room.id);
  if (!meeting) return null;
  const participant = await participantByActor(env, room.id, actorKey);
  if (!participant || participant.left_at) return { error: 'meeting_join_required' };
  if (participant.removed_at) return { error: 'meeting_removed' };
  if (!participant.admitted && !MODERATOR_ROLES.has(participant.role)) return { error: 'meeting_waiting' };
  const moderator = MODERATOR_ROLES.has(participant.role);
  if (!moderator && (!meeting.chat_enabled || !participant.chat_allowed)) return { error: 'meeting_chat_disabled' };
  return { error: null, displayName: participant.display_name || '참여자', role: participant.role };
}

export async function handleRealtimeMeeting(request, env, url, input, ctx) {
  if (!url.pathname.startsWith(PREFIX)) return null;
  const { json, entitlementFor, subjectOf, realtimeTenant, adminRoles, evaluate, newId } = ctx;
  const reply = (data, status = 200) => json(request, env, data, status);
  const identityFor = async tenant => {
    const access = await entitlementFor(request, env, tenant);
    return { access, actorKey: access.identity ? subjectOf(access.identity) : '', admin: Boolean(access.identity && adminRoles.has(access.role)) };
  };

  if (url.pathname === `${PREFIX}/open` && request.method === 'GET') {
    const config = realtimeTenant(url.searchParams.get('tenant') || '');
    if (!config) return reply({ ok: false, error: 'invalid_tenant' }, 400);
    if (url.searchParams.get('list') === '1') {
      const who = await identityFor(config.apiTenant);
      if (!who.access.identity) return reply({ ok: false, error: 'authentication_required' }, 401);
      const rows = await env.DB.prepare(`SELECT m.room_id,m.title,m.created_at,m.locked,(SELECT COUNT(*) FROM realtime_meeting_participants p WHERE p.room_id=m.room_id AND p.removed_at IS NULL AND p.left_at IS NULL AND p.admitted=1 AND p.last_seen_at>?) n FROM realtime_meetings m JOIN realtime_rooms r ON r.id=m.room_id WHERE m.tenant_id=? AND m.ended_at IS NULL AND r.status='live' ORDER BY m.created_at DESC,m.room_id DESC`).bind(activeSince(), config.apiTenant).all();
      const meetings = (rows.results || []).map(row => ({ roomId: row.room_id, title: row.title || '영상모임', createdAt: row.created_at, locked: Boolean(row.locked), participantCount: Number(row.n || 0) }));
      return reply({ ok: true, meeting: meetings[0] || null, meetings });
    }
    const row = await env.DB.prepare(`SELECT m.* FROM realtime_meetings m JOIN realtime_rooms r ON r.id=m.room_id WHERE m.tenant_id=? AND m.ended_at IS NULL AND r.status='live' ORDER BY m.created_at DESC LIMIT 1`).bind(config.apiTenant).first().catch(() => null);
    if (!row) return reply({ ok: true, meeting: null });
    const count = await env.DB.prepare(`SELECT COUNT(*) n FROM realtime_meeting_participants WHERE room_id=? AND removed_at IS NULL AND left_at IS NULL AND last_seen_at>?`).bind(row.room_id, activeSince()).first();
    return reply({ ok: true, meeting: { roomId: row.room_id, title: row.title || '영상모임', createdAt: row.created_at, locked: Boolean(row.locked), participantCount: Number(count?.n || 0) } });
  }

  // /meet/ hub: which EKODI sites have a meeting open right now. Signed-in members only,
  // because meeting titles are not public content.
  if (url.pathname === `${PREFIX}/open-all` && request.method === 'GET') {
    const access = await entitlementFor(request, env, 'ekodichurch');
    if (!access.identity) return reply({ ok: false, error: 'authentication_required' }, 401);
    const rows = await env.DB.prepare(`SELECT m.room_id,m.tenant_id,m.title,m.locked,m.created_at,(SELECT COUNT(*) FROM realtime_meeting_participants p WHERE p.room_id=m.room_id AND p.removed_at IS NULL AND p.left_at IS NULL AND p.last_seen_at>?) n FROM realtime_meetings m JOIN realtime_rooms r ON r.id=m.room_id WHERE m.ended_at IS NULL AND r.status='live' ORDER BY m.created_at DESC LIMIT 50`).bind(activeSince()).all().catch(() => ({ results: [] }));
    const known = new Map(realtimeTenantList().map(t => [t.apiTenant, t]));
    const meetings = (rows.results || []).filter(r => known.has(r.tenant_id)).map(r => ({ tenant: r.tenant_id, roomId: r.room_id, title: r.title || '영상모임', locked: Boolean(r.locked), participantCount: Number(r.n || 0), createdAt: r.created_at }));
    return reply({ ok: true, meetings });
  }

  if (url.pathname === PREFIX && request.method === 'POST') {
    const config = realtimeTenant(input?.tenant || '');
    if (!config) return reply({ ok: false, error: 'invalid_tenant' }, 400);
    const who = await identityFor(config.apiTenant);
    if (!who.access.identity) return reply({ ok: false, error: 'authentication_required' }, 401);
    if (!who.admin) return reply({ ok: false, error: 'meeting_host_permission_required' }, 403);
    const maxParticipants = Math.max(2, Math.min(MAX_PARTICIPANTS_LIMIT, Math.floor(Number(input?.maxParticipants) || 12)));
    const decision = evaluate({ tier: who.access.tier, interactiveParticipants: maxParticipants, languages: 0, durationMinutes: 180, recording: false, multistream: false });
    if (!decision.allowed) return reply({ ok: false, error: 'realtime_entitlement_exceeded', decision, subscriptionUrl: 'https://ekodi.kr/my/?service=media' }, decision.requiresSubscription ? 402 : 403);
    const separate = input?.separateRoom === true, title = clean(input?.title, 120) || `${config.name} 영상모임`;
    const findOpen = () => env.DB.prepare(`SELECT m.room_id FROM realtime_meetings m JOIN realtime_rooms r ON r.id=m.room_id WHERE m.tenant_id=? AND m.ended_at IS NULL AND r.status='live' AND (?=0 OR m.title=?) ORDER BY m.created_at DESC LIMIT 1`).bind(config.apiTenant, separate ? 1 : 0, title).first();
    const open = await findOpen();
    if (open?.room_id) return reply({ ok: true, reused: true, roomId: open.room_id });
    const id = newId('room'), stamp = new Date().toISOString();
    const screenShare = input?.screenShare === 'all' ? 'all' : 'host';
    const seatLimit = Number(decision.limits?.maxInteractiveParticipants) || MAX_PARTICIPANTS_LIMIT;
    // Conditional room allocation + dependent rows in a single D1 transaction. Old callers
    // reuse the latest room; explicitly named rooms are distinct, within existing tier limits.
    const result = await env.DB.batch([
      env.DB.prepare(`INSERT INTO realtime_rooms (id,tenant_id,owner_user_id,mode,security_profile,title,status,ai_enabled,recording_enabled,recording_notice_enabled,anonymous_viewers_enabled,created_at,updated_at) SELECT ?,?,?,'meeting','standard',?,'live',0,0,0,0,?,? WHERE NOT EXISTS (SELECT 1 FROM realtime_meetings m JOIN realtime_rooms r ON r.id=m.room_id WHERE m.tenant_id=? AND m.ended_at IS NULL AND r.status='live' AND (?=0 OR m.title=?)) AND (SELECT COUNT(*) FROM realtime_meetings m JOIN realtime_rooms r ON r.id=m.room_id WHERE m.tenant_id=? AND m.ended_at IS NULL AND r.status='live') < ? AND (SELECT COALESCE(SUM(m.max_participants),0) FROM realtime_meetings m JOIN realtime_rooms r ON r.id=m.room_id WHERE m.tenant_id=? AND m.ended_at IS NULL AND r.status='live') + ? <= ?`).bind(id, config.apiTenant, who.actorKey, title, stamp, stamp, config.apiTenant, separate ? 1 : 0, title, config.apiTenant, MAX_OPEN_MEETINGS, config.apiTenant, maxParticipants, seatLimit),
      env.DB.prepare(`INSERT INTO realtime_meetings (room_id,tenant_id,host_user_id,title,mic_default,camera_default,screen_share,chat_enabled,allow_self_unmute,locked,max_participants,created_at,updated_at,ended_at,waiting_room) SELECT ?,?,?,?,?,?,?,?,?,0,?,?,?,NULL,? WHERE EXISTS (SELECT 1 FROM realtime_rooms WHERE id=?)`).bind(id, config.apiTenant, who.actorKey, title, has(input, 'micDefault') ? bit(input.micDefault) : 1, has(input, 'cameraDefault') ? bit(input.cameraDefault) : 1, screenShare, has(input, 'chatEnabled') ? bit(input.chatEnabled) : 1, has(input, 'allowSelfUnmute') ? bit(input.allowSelfUnmute) : 1, maxParticipants, stamp, stamp, has(input, 'waitingRoom') ? bit(input.waitingRoom) : 1, id),
      env.DB.prepare(`INSERT OR REPLACE INTO realtime_room_members (room_id,tenant_id,user_id,role,joined_at,left_at) SELECT ?,?,?,'owner',?,NULL WHERE EXISTS (SELECT 1 FROM realtime_meetings WHERE room_id=?)`).bind(id, config.apiTenant, who.actorKey, stamp, id),
    ]);
    if (!result[0]?.meta?.changes) {
      const existing = await findOpen();
      if (existing?.room_id) return reply({ ok: true, reused: true, roomId: existing.room_id });
      return reply({ ok: false, error: 'meeting_capacity_reached' }, 409);
    }
    return reply({ ok: true, roomId: id, meetingUrl: `https://ekodi.kr/meet/${encodeURIComponent(config.aliases[0] || config.id)}/?room=${encodeURIComponent(id)}` }, 201);
  }

  const match = url.pathname.match(/^\/api\/realtime\/meetings\/([^/]+)\/(join|heartbeat|leave|end|policy|participants)(?:\/([^/]+))?$/);
  if (!match) return reply({ ok: false, error: 'not_found' }, 404);
  const roomId = decodeURIComponent(match[1]), action = match[2];
  const room = await env.DB.prepare('SELECT * FROM realtime_rooms WHERE id=?').bind(roomId).first();
  const meeting = room ? await meetingRow(env, room.id) : null;
  if (!room || !meeting) return reply({ ok: false, error: 'meeting_not_found' }, 404);
  const who = await identityFor(room.tenant_id);
  if (!who.access.identity) return reply({ ok: false, error: 'authentication_required' }, 401);
  const me = await participantByActor(env, room.id, who.actorKey);
  const isModerator = Boolean(who.admin || (me && !me.removed_at && MODERATOR_ROLES.has(me.role)));
  const open = !meeting.ended_at && room.status === 'live';
  const stamp = new Date().toISOString();

  if (action === 'join' && request.method === 'POST') {
    if (!open) return reply({ ok: false, error: 'meeting_ended' }, 409);
    if (me?.removed_at) return reply({ ok: false, error: me.admitted ? 'meeting_removed' : 'meeting_denied' }, 403);
    if (meeting.locked && !me && !who.admin) return reply({ ok: false, error: 'meeting_locked' }, 423);
    if (!me && !who.admin) {
      const count = await env.DB.prepare(`SELECT COUNT(*) n FROM realtime_meeting_participants WHERE room_id=? AND removed_at IS NULL AND left_at IS NULL AND last_seen_at>?`).bind(room.id, activeSince()).first();
      if (Number(count?.n || 0) >= Number(meeting.max_participants || 12)) return reply({ ok: false, error: 'meeting_full' }, 409);
    }
    const role = who.actorKey === meeting.host_user_id ? 'host' : who.admin ? 'cohost' : 'participant';
    const moderator = MODERATOR_ROLES.has(role);
    const email = clean(who.access.identity?.email, 120);
    const displayName = clean(input?.displayName, 40) || email.split('@')[0] || '참여자';
    // Waiting room: a new participant waits for a host; someone already admitted reconnects directly.
    const admitted = moderator || !meeting.waiting_room || Boolean(me?.admitted) ? 1 : 0;
    await env.DB.prepare(`INSERT INTO realtime_meeting_participants (id,room_id,tenant_id,actor_key,display_name,role,mic_allowed,camera_allowed,screen_allowed,chat_allowed,joined_at,last_seen_at,admitted)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(room_id,actor_key) DO UPDATE SET display_name=excluded.display_name,last_seen_at=excluded.last_seen_at,left_at=NULL,
        admitted=CASE WHEN realtime_meeting_participants.admitted=1 THEN 1 ELSE excluded.admitted END,
        role=CASE WHEN realtime_meeting_participants.role IN ('host','cohost') THEN realtime_meeting_participants.role ELSE excluded.role END`)
      .bind(newId('mp'), room.id, room.tenant_id, who.actorKey, displayName, role,
        moderator ? 1 : meeting.mic_default, moderator ? 1 : meeting.camera_default, moderator || meeting.screen_share === 'all' ? 1 : 0, moderator ? 1 : meeting.chat_enabled, stamp, stamp, admitted).run();
    const joined = await participantByActor(env, room.id, who.actorKey);
    if (joined.admitted) await env.DB.prepare(`INSERT OR REPLACE INTO realtime_room_members (room_id,tenant_id,user_id,role,joined_at,left_at) VALUES (?,?,?,?,?,NULL)`).bind(room.id, room.tenant_id, who.actorKey, role === 'host' ? 'owner' : MODERATOR_ROLES.has(joined.role) ? 'cohost' : 'presenter', stamp).run();
    return reply(await meetingState(env, room, meeting, joined));
  }

  if (!me) return reply({ ok: false, error: 'meeting_join_required' }, 403);

  if (action === 'heartbeat' && request.method === 'POST') {
    if (me.removed_at) return reply({ ...(await meetingState(env, room, meeting, me)), ok: false, error: me.admitted ? 'meeting_removed' : 'meeting_denied' }, 403);
    if (!open) return reply({ ...(await meetingState(env, room, meeting, me)), ok: false, error: 'meeting_ended' }, 409);
    if (!me.admitted && !MODERATOR_ROLES.has(me.role)) {
      await env.DB.prepare('UPDATE realtime_meeting_participants SET last_seen_at=?,left_at=NULL WHERE id=?').bind(stamp, me.id).run();
      return reply(await meetingState(env, room, meeting, me));
    }
    const moderator = MODERATOR_ROLES.has(me.role);
    let micOn = me.mic_on, hostMuted = me.host_muted, cameraOn = me.camera_on, videoStopped = me.video_stopped, screenOn = me.screen_on;
    if (has(input, 'micOn')) {
      if (!bit(input.micOn)) micOn = 0;
      else if (me.mic_allowed && (!hostMuted || meeting.allow_self_unmute || moderator)) { micOn = 1; hostMuted = 0; }
    }
    if (has(input, 'cameraOn')) {
      if (!bit(input.cameraOn)) cameraOn = 0;
      else if (me.camera_allowed) { cameraOn = 1; videoStopped = 0; }
    }
    if (has(input, 'screenOn')) screenOn = bit(input.screenOn) && me.screen_allowed ? 1 : 0;
    const handRaised = has(input, 'handRaised') ? bit(input.handRaised) : me.hand_raised;
    const speakerOn = has(input, 'speakerOn') ? bit(input.speakerOn) : (me.speaker_on === undefined ? 1 : me.speaker_on);
    const mediaSessionId = has(input, 'mediaSessionId') ? await validSessionId(env, room, who.actorKey, input.mediaSessionId) : me.media_session_id;
    const screenSessionId = has(input, 'screenSessionId') ? await validSessionId(env, room, who.actorKey, input.screenSessionId) : me.screen_session_id;
    await env.DB.prepare(`UPDATE realtime_meeting_participants SET mic_on=?,host_muted=?,camera_on=?,video_stopped=?,screen_on=?,hand_raised=?,speaker_on=?,media_session_id=?,screen_session_id=?,last_seen_at=?,left_at=NULL WHERE id=?`)
      .bind(micOn, hostMuted, cameraOn, videoStopped, screenOn, handRaised, speakerOn, mediaSessionId, screenSessionId, stamp, me.id).run();
    return reply(await meetingState(env, room, meeting, me));
  }

  if (action === 'leave' && request.method === 'POST') {
    await env.DB.prepare(`UPDATE realtime_meeting_participants SET left_at=?,mic_on=0,camera_on=0,screen_on=0,hand_raised=0,media_session_id=NULL,screen_session_id=NULL WHERE id=?`).bind(stamp, me.id).run();
    await closeActorMedia(env, room, who.actorKey, stamp);
    return reply({ ok: true, left: true });
  }

  if (!isModerator) return reply({ ok: false, error: 'meeting_moderator_required' }, 403);

  if (action === 'end' && request.method === 'POST') {
    await env.DB.prepare('UPDATE realtime_meetings SET ended_at=?,updated_at=? WHERE room_id=?').bind(stamp, stamp, room.id).run();
    await env.DB.prepare(`UPDATE realtime_rooms SET status='ended',ended_at=?,updated_at=? WHERE id=?`).bind(stamp, stamp, room.id).run();
    await env.DB.prepare(`UPDATE realtime_media_sessions SET status='closed',updated_at=? WHERE room_id=? AND status='active'`).bind(stamp, room.id).run();
    await env.DB.prepare(`UPDATE realtime_media_tracks SET status='closed',updated_at=? WHERE room_id=? AND status='active'`).bind(stamp, room.id).run();
    return reply({ ok: true, ended: true });
  }

  if (action === 'policy' && request.method === 'PATCH') {
    const next = {
      mic_default: has(input, 'micDefault') ? bit(input.micDefault) : meeting.mic_default,
      camera_default: has(input, 'cameraDefault') ? bit(input.cameraDefault) : meeting.camera_default,
      screen_share: has(input, 'screenShare') ? (input.screenShare === 'all' ? 'all' : 'host') : meeting.screen_share,
      chat_enabled: has(input, 'chatEnabled') ? bit(input.chatEnabled) : meeting.chat_enabled,
      allow_self_unmute: has(input, 'allowSelfUnmute') ? bit(input.allowSelfUnmute) : meeting.allow_self_unmute,
      locked: has(input, 'locked') ? bit(input.locked) : meeting.locked,
      waiting_room: has(input, 'waitingRoom') ? bit(input.waitingRoom) : (meeting.waiting_room === undefined ? 1 : meeting.waiting_room),
    };
    await env.DB.prepare(`UPDATE realtime_meetings SET mic_default=?,camera_default=?,screen_share=?,chat_enabled=?,allow_self_unmute=?,locked=?,waiting_room=?,updated_at=? WHERE room_id=?`)
      .bind(next.mic_default, next.camera_default, next.screen_share, next.chat_enabled, next.allow_self_unmute, next.locked, next.waiting_room, stamp, room.id).run();
    if (bit(input?.admitAll) || (has(input, 'waitingRoom') && !next.waiting_room)) await admitWaiting(env, room, null, stamp);
    // Room-wide switches apply to everyone who is not a moderator.
    if (has(input, 'screenShare')) await env.DB.prepare(`UPDATE realtime_meeting_participants SET screen_allowed=?,screen_on=CASE WHEN ?=1 THEN screen_on ELSE 0 END WHERE room_id=? AND role='participant'`).bind(next.screen_share === 'all' ? 1 : 0, next.screen_share === 'all' ? 1 : 0, room.id).run();
    if (has(input, 'chatEnabled')) await env.DB.prepare(`UPDATE realtime_meeting_participants SET chat_allowed=? WHERE room_id=? AND role='participant'`).bind(next.chat_enabled, room.id).run();
    if (bit(input?.muteAll)) await env.DB.prepare(`UPDATE realtime_meeting_participants SET host_muted=1,mic_on=0 WHERE room_id=? AND role='participant'`).bind(room.id).run();
    if (bit(input?.lowerAllHands)) await env.DB.prepare(`UPDATE realtime_meeting_participants SET hand_raised=0 WHERE room_id=?`).bind(room.id).run();
    return reply(await meetingState(env, room, await meetingRow(env, room.id), me));
  }

  if (action === 'participants' && request.method === 'PATCH' && match[3]) {
    const target = await env.DB.prepare('SELECT * FROM realtime_meeting_participants WHERE room_id=? AND id=?').bind(room.id, decodeURIComponent(match[3])).first();
    if (!target) return reply({ ok: false, error: 'meeting_participant_not_found' }, 404);
    if (target.role === 'host' && who.actorKey !== meeting.host_user_id && !who.admin) return reply({ ok: false, error: 'meeting_host_protected' }, 403);
    if (has(input, 'admit')) {
      if (bit(input.admit)) await admitWaiting(env, room, target.id, stamp);
      else { await env.DB.prepare(`UPDATE realtime_meeting_participants SET removed_at=?,removed_by=? WHERE id=? AND admitted=0`).bind(stamp, who.actorKey, target.id).run(); }
      return reply(await meetingState(env, room, meeting, me));
    }
    if (bit(input?.remove)) {
      if (target.actor_key === who.actorKey) return reply({ ok: false, error: 'meeting_cannot_remove_self' }, 400);
      await env.DB.prepare(`UPDATE realtime_meeting_participants SET removed_at=?,removed_by=?,mic_on=0,camera_on=0,screen_on=0,hand_raised=0,media_session_id=NULL,screen_session_id=NULL WHERE id=?`).bind(stamp, who.actorKey, target.id).run();
      await env.DB.prepare('DELETE FROM realtime_room_members WHERE room_id=? AND user_id=?').bind(room.id, target.actor_key).run();
      await closeActorMedia(env, room, target.actor_key, stamp);
      return reply(await meetingState(env, room, meeting, me));
    }
    const value = (key, column) => has(input, key) ? bit(input[key]) : target[column];
    const micAllowed = value('micAllowed', 'mic_allowed'), cameraAllowed = value('cameraAllowed', 'camera_allowed');
    const screenAllowed = value('screenAllowed', 'screen_allowed'), chatAllowed = value('chatAllowed', 'chat_allowed');
    let role = target.role;
    if (has(input, 'role') && target.role !== 'host' && ['cohost', 'participant'].includes(input.role)) role = input.role;
    const promoted = MODERATOR_ROLES.has(role);
    const hostMuted = bit(input?.mute) || (!micAllowed && !promoted) ? 1 : (has(input, 'mute') ? 0 : target.host_muted);
    const videoStopped = bit(input?.stopVideo) || (!cameraAllowed && !promoted) ? 1 : (has(input, 'stopVideo') ? 0 : target.video_stopped);
    await env.DB.prepare(`UPDATE realtime_meeting_participants SET role=?,mic_allowed=?,camera_allowed=?,screen_allowed=?,chat_allowed=?,host_muted=?,mic_on=CASE WHEN ?=1 THEN 0 ELSE mic_on END,video_stopped=?,camera_on=CASE WHEN ?=1 THEN 0 ELSE camera_on END,screen_on=CASE WHEN ?=1 THEN screen_on ELSE 0 END,hand_raised=CASE WHEN ?=1 THEN 0 ELSE hand_raised END WHERE id=?`)
      .bind(role, promoted ? 1 : micAllowed, promoted ? 1 : cameraAllowed, promoted ? 1 : screenAllowed, promoted ? 1 : chatAllowed, hostMuted, hostMuted, videoStopped, videoStopped, promoted || screenAllowed ? 1 : 0, bit(input?.lowerHand) ? 1 : 0, target.id).run();
    if (role !== target.role) await env.DB.prepare(`UPDATE realtime_room_members SET role=? WHERE room_id=? AND user_id=? AND role<>'owner'`).bind(promoted ? 'cohost' : 'presenter', room.id, target.actor_key).run();
    return reply(await meetingState(env, room, meeting, me));
  }

  return reply({ ok: false, error: 'method_not_allowed' }, 405);
}
