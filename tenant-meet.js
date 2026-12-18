/* EKODI-VIDEO-MEETING-001 — 실시간 영상채팅 client.
 * Everyone publishes their own mic/camera to the EKODI SFU and subscribes to everyone
 * else's (one pull session per participant). The roster heartbeat is the source of truth:
 * a receiver plays a participant's audio only while that participant's mic is on and not
 * host-muted, and drops a participant the roster no longer lists (left or removed). */
(() => {
'use strict';
const API = '/api/realtime', SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co', PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const cfg = document.body.dataset, $ = id => document.getElementById(id), params = new URLSearchParams(location.search);
const HEARTBEAT_MS = 4000, CHAT_MS = 3000;
const state = {
  roomId: params.get('room') || '', meeting: null, me: null, participants: [],
  wantMic: true, wantCam: true, micOn: false, camOn: false, screenOn: false, hand: false, speakerOn: true, waitingSeen: 0, share: null,
  audioTrack: null, videoTrack: null, preview: null,
  pub: null, screen: null, pulls: new Map(), tiles: new Map(),
  heartbeat: null, chatTimer: null, chatAfter: '', chatSeen: new Set(), panel: '', left: false, isAdmin: false,
};
const ERR = {
  authentication_required: '로그인이 필요합니다.', meeting_removed: '진행자가 이 모임에서 내보냈습니다.', meeting_locked: '모임이 잠겨 있어 새로 참여할 수 없습니다.',
  meeting_full: '모임 정원이 가득 찼습니다.', meeting_ended: '모임이 종료되었습니다.', meeting_moderator_required: '진행자만 할 수 있습니다.',
  meeting_chat_disabled: '지금은 채팅이 꺼져 있습니다.', meeting_mic_not_allowed: '마이크 사용이 허용되지 않았습니다.', meeting_camera_not_allowed: '카메라 사용이 허용되지 않았습니다.',
  meeting_screen_not_allowed: '공유가 허용되지 않았습니다. 진행자에게 요청하세요.', meeting_waiting: '진행자의 수락을 기다리는 중입니다.', meeting_denied: '진행자가 참여를 수락하지 않았습니다.', meeting_host_permission_required: '이 사이트의 진행자 권한이 필요합니다.', meeting_capacity_reached: '동시에 열린 모임의 정원 한도에 도달했습니다. 사용하지 않는 모임을 종료해 주세요.', chat_rate_limited: '잠시 뒤 다시 보내 주세요.',
};
const say = error => ERR[error?.message] || ERR[error] || `오류: ${error?.message || error}`;

/* ---------- auth (same EKODI sign-in as Live) ---------- */
const REFRESH_KEY = 'ekodi-auth-refresh-token';
// The church/site pages keep the EKODI (Supabase) session in localStorage. Reuse it read-only so a
// member already signed in on the site is not asked to log in again. Never refresh or rewrite that
// stored session here: the site's own client owns its refresh-token rotation.
const SITE_SESSION_KEY = /^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i;
function siteToken() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) || ''; if (!SITE_SESSION_KEY.test(key)) continue;
      let parsed = null; try { parsed = JSON.parse(localStorage.getItem(key) || 'null'); } catch { continue; }
      const session = parsed?.currentSession || parsed?.session || parsed;
      const expires = Number(session?.expires_at || 0);
      if (session?.access_token && (!expires || expires * 1000 > Date.now() + 30000)) return session.access_token;
    }
  } catch {}
  return '';
}
function tabToken() { try { return sessionStorage.getItem('ekodi-auth-token') || ''; } catch { return ''; } }
function token() { const own = tabToken(), exp = jwtExp(own); if (own && (!exp || exp * 1000 > Date.now() + 30000)) return own; return siteToken() || own; }
function storeSession(data) { const access = data?.access_token || data?.session?.access_token || '', refresh = data?.refresh_token || data?.session?.refresh_token || ''; try { if (access) sessionStorage.setItem('ekodi-auth-token', access); if (refresh) sessionStorage.setItem(REFRESH_KEY, refresh); } catch {} return access; }
function jwtExp(value) { try { return Number(JSON.parse(atob(String(value).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp) || 0; } catch { return 0; } }
let refreshing = null;
async function freshToken() {
  const current = token(); if (!current) return '';
  if (current !== tabToken()) return current;
  const exp = jwtExp(current); if (!exp || exp - 600 > Date.now() / 1000) return current;
  let refresh = ''; try { refresh = sessionStorage.getItem(REFRESH_KEY) || ''; } catch {}
  if (!refresh) return current;
  refreshing ??= fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: refresh }) })
    .then(async r => { const d = await r.json().catch(() => ({})); if (r.ok) storeSession(d); }).catch(() => {}).finally(() => { refreshing = null; });
  await refreshing; return token();
}
async function handoff() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, '')); const th = hash.get('ekodi_token'); if (!th) return;
  history.replaceState(null, '', location.pathname + location.search);
  const r = await fetch(`${SUPABASE_URL}/auth/v1/verify`, { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ token_hash: th, type: hash.get('ekodi_type') || 'email' }) });
  const d = await r.json().catch(() => ({})); if (r.ok) storeSession(d);
}
function login() { location.href = `/auth/?site=${encodeURIComponent(cfg.authSite || cfg.tenant)}&return_to=${encodeURIComponent(location.href)}`; }
async function api(path, { method = 'GET', body, sessionKey, keepalive } = {}) {
  await freshToken();
  const h = new Headers(); if (token()) h.set('authorization', `Bearer ${token()}`); if (body !== undefined) h.set('content-type', 'application/json'); if (sessionKey) h.set('x-ekodi-session-key', sessionKey);
  const r = await fetch(`${API}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', keepalive: Boolean(keepalive) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || `HTTP ${r.status}`); e.status = r.status; e.data = d; throw e; }
  return d;
}

/* ---------- helpers ---------- */
function el(tag, attrs = {}, kids = []) { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v === true ? '' : v); } for (const kid of [].concat(kids)) if (kid) n.append(kid); return n; }
function toast(message, ms = 3500) { const t = $('meetToast'); if (!t) return; t.textContent = message; t.hidden = false; clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, ms); }
function show(id) { for (const key of ['meetGate', 'meetLobby', 'meetRoom']) { const n = $(key); if (n) n.hidden = key !== id; } }
function gate(text, actions = []) { show('meetGate'); $('meetGateText').textContent = text; $('meetGateActions').replaceChildren(...actions); $('meetDirectory').hidden = true; $('meetCreateForm').hidden = true; }
function setPressed(id, on, label) { const b = $(id); if (!b) return; b.setAttribute('aria-pressed', String(Boolean(on))); if (label) b.textContent = label; }
async function waitIce(pc) { if (pc.iceGatheringState === 'complete') return; await new Promise(res => { const t = setTimeout(res, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); }); }
function providerDescription(d) { return d?.provider?.sessionDescription || d?.provider?.data?.sessionDescription || d?.sessionDescription || null; }
function trackName(kind, source) { return `meet-${source}-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
const initials = name => String(name || '?').trim().slice(0, 2) || '?';

/* ---------- media ---------- */
async function acquire({ audio, video }) {
  const out = { audio: null, video: null };
  if (!audio && !video) return out;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: audio ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false, video: video ? { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } } : false });
    out.audio = s.getAudioTracks()[0] || null; out.video = s.getVideoTracks()[0] || null;
  } catch {
    if (audio && video) { const a = await acquire({ audio: true, video: false }); out.audio = a.audio; toast('카메라를 사용할 수 없어 음성으로 참여합니다.'); }
    else if (audio) toast('마이크를 사용할 수 없습니다. 브라우저 권한을 확인해 주세요.');
    else toast('카메라를 사용할 수 없습니다. 브라우저 권한을 확인해 주세요.');
  }
  return out;
}
async function startPreview() {
  const t = await acquire({ audio: state.wantMic, video: state.wantCam });
  state.audioTrack = t.audio; state.videoTrack = t.video;
  const stream = new MediaStream([t.video].filter(Boolean)); const v = $('meetPreview'); if (v) v.srcObject = stream;
  $('meetPreviewEmpty').hidden = Boolean(t.video);
}
function senderFor(kind) { return state.pub?.pc.getSenders().find(s => s.__kind === kind) || null; }

async function publishMain() {
  await closePublish();
  const perms = state.me?.permissions || {};
  if (perms.mic && !state.audioTrack) state.audioTrack = (await acquire({ audio: true, video: false })).audio;
  if (perms.camera && !state.videoTrack) state.videoTrack = (await acquire({ audio: false, video: true })).video;
  const tracks = [perms.mic && state.audioTrack, perms.camera && state.videoTrack].filter(Boolean);
  if (!tracks.length) { state.micOn = false; state.camOn = false; return; }
  const created = await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions`, { method: 'POST', body: { role: 'presenter' } });
  const pc = new RTCPeerConnection({ iceServers: created.iceServers || [] });
  const stream = new MediaStream(tracks);
  for (const track of tracks) { const sender = pc.addTrack(track, stream); sender.__kind = track.kind; }
  const offer = await pc.createOffer(); await pc.setLocalDescription(offer); await waitIce(pc);
  const payload = pc.getTransceivers().filter(t => t.sender?.track).map(t => ({ mid: t.mid, trackName: trackName(t.sender.track.kind, t.sender.track.kind === 'audio' ? 'microphone' : 'camera'), kind: t.sender.track.kind, sourceType: t.sender.track.kind === 'audio' ? 'microphone' : 'camera' }));
  const published = await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions/${encodeURIComponent(created.session.id)}/publish`, { method: 'POST', sessionKey: created.session.accessKey, body: { sessionDescription: pc.localDescription, tracks: payload } });
  const answer = providerDescription(published); if (!answer?.sdp) throw new Error('media_server_answer_missing');
  await pc.setRemoteDescription(answer);
  state.pub = { pc, session: created.session, kinds: new Set(tracks.map(t => t.kind)) };
  // Apply the lobby choices without renegotiating: an "off" device is released and its sender carries nothing.
  await setMic(state.wantMic && Boolean(perms.mic), { silent: true });
  await setCam(state.wantCam && Boolean(perms.camera), { silent: true });
}
async function closePublish() {
  const pub = state.pub; state.pub = null; if (!pub) return;
  try { await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions/${encodeURIComponent(pub.session.id)}/leave`, { method: 'POST', sessionKey: pub.session.accessKey, body: {} }); } catch {}
  pub.pc.close();
}
async function setMic(on, { silent = false } = {}) {
  const perms = state.me?.permissions || {};
  if (on && !perms.mic) { if (!silent) toast(ERR.meeting_mic_not_allowed); on = false; }
  if (on && state.me?.hostMuted && !state.meeting?.allowSelfUnmute && !state.me?.moderator) { if (!silent) toast('진행자가 음소거했습니다. 손들기로 발언을 요청하세요.'); on = false; }
  const sender = senderFor('audio');
  if (on) {
    if (!state.audioTrack || state.audioTrack.readyState !== 'live') state.audioTrack = (await acquire({ audio: true, video: false })).audio;
    if (!state.audioTrack) on = false;
    else if (sender) await sender.replaceTrack(state.audioTrack);
    else if (!state.pub || !state.pub.kinds.has('audio')) { state.wantMic = true; await publishMain(); return; }
  } else {
    if (sender) await sender.replaceTrack(null);
    state.audioTrack?.stop(); state.audioTrack = null;
  }
  state.micOn = Boolean(on); state.wantMic = state.micOn;
  setPressed('ctlMic', state.micOn, state.micOn ? '마이크 켜짐' : '마이크 꺼짐');
  renderSelf(); void beat();
}
async function setCam(on, { silent = false } = {}) {
  const perms = state.me?.permissions || {};
  if (on && !perms.camera) { if (!silent) toast(ERR.meeting_camera_not_allowed); on = false; }
  const sender = senderFor('video');
  if (on) {
    if (!state.videoTrack || state.videoTrack.readyState !== 'live') state.videoTrack = (await acquire({ audio: false, video: true })).video;
    if (!state.videoTrack) on = false;
    else if (sender) await sender.replaceTrack(state.videoTrack);
    else if (!state.pub || !state.pub.kinds.has('video')) { state.wantCam = true; await publishMain(); return; }
  } else {
    if (sender) await sender.replaceTrack(null);
    state.videoTrack?.stop(); state.videoTrack = null;
  }
  state.camOn = Boolean(on); state.wantCam = state.camOn;
  setPressed('ctlCam', state.camOn, state.camOn ? '카메라 켜짐' : '카메라 꺼짐');
  renderSelf(); void beat();
}
// Real screen capture exists only in desktop browsers; phones (Android Chrome, iOS Safari) expose
// getDisplayMedia but always refuse, so phones share photos/screenshots or the rear camera instead.
const DESKTOP_SCREEN = Boolean(navigator.mediaDevices?.getDisplayMedia) && !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
function openShareSheet() {
  if (state.screen) return void stopScreen();
  if (!state.me?.permissions?.screen) { toast(ERR.meeting_screen_not_allowed); return; }
  $('shareScreenOpt').hidden = !DESKTOP_SCREEN; $('shareSheetNote').hidden = DESKTOP_SCREEN;
  const sheet = $('shareSheet'); if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
}
function closeShareSheet() { const sheet = $('shareSheet'); if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); }
async function startScreen() {
  closeShareSheet();
  let stream; try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false }); } catch { return; }
  await publishShare(stream, { kind: 'screen' });
}
async function startImageShare(files) {
  closeShareSheet();
  const images = [];
  for (const file of [...files].slice(0, 30)) {
    const url = URL.createObjectURL(file); const img = new Image(); img.src = url;
    try { await img.decode(); images.push(img); } catch { URL.revokeObjectURL(url); }
  }
  if (!images.length) { toast('사진을 불러오지 못했습니다.'); return; }
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
  const ctx = canvas.getContext('2d');
  const share = { kind: 'images', images, index: 0, canvas, timer: null };
  share.draw = () => { const img = share.images[share.index]; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1280, 720); const k = Math.min(1280 / img.naturalWidth, 720 / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; ctx.drawImage(img, (1280 - w) / 2, (720 - h) / 2, w, h); };
  share.draw();
  // Redraw steadily: some mobile encoders send no new frames from an unchanged canvas.
  share.timer = setInterval(share.draw, 400);
  const stream = canvas.captureStream ? canvas.captureStream(5) : null;
  if (!stream) { clearInterval(share.timer); toast('이 브라우저에서는 사진 공유를 지원하지 않습니다.'); return; }
  await publishShare(stream, share);
}
async function startCameraShare() {
  closeShareSheet();
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); } catch { toast('후면 카메라를 사용할 수 없습니다.'); return; }
  await publishShare(stream, { kind: 'camera' });
}
function renderShareControls() {
  const box = $('shareControls'), share = state.share; if (!box) return;
  box.hidden = !state.screen;
  const paging = share?.kind === 'images' && share.images.length > 1;
  $('sharePrev').hidden = !paging; $('shareNext').hidden = !paging;
  $('shareIndex').textContent = share?.kind === 'images' ? `${share.index + 1} / ${share.images.length}` : share?.kind === 'camera' ? '후면 카메라 공유 중' : '화면 공유 중';
}
function pageShare(step) { const share = state.share; if (share?.kind !== 'images') return; share.index = (share.index + step + share.images.length) % share.images.length; share.draw(); renderShareControls(); }
async function publishShare(stream, share) {
  const track = stream.getVideoTracks()[0]; if (!track) return;
  try {

    const created = await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions`, { method: 'POST', body: { role: 'presenter' } });
    const pc = new RTCPeerConnection({ iceServers: created.iceServers || [] }); pc.addTrack(track, stream);
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer); await waitIce(pc);
    const t = pc.getTransceivers().find(x => x.sender?.track === track);
    const published = await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions/${encodeURIComponent(created.session.id)}/publish`, { method: 'POST', sessionKey: created.session.accessKey, body: { sessionDescription: pc.localDescription, tracks: [{ mid: t.mid, trackName: trackName('video', 'screen'), kind: 'video', sourceType: 'screen' }] } });
    await pc.setRemoteDescription(providerDescription(published));
    state.screen = { pc, session: created.session, stream }; state.share = share; state.screenOn = true;
    track.addEventListener('ended', () => { void stopScreen(); });
    setPressed('ctlScreen', true, '공유 중지'); renderSelf(); renderShareControls(); void beat();
  } catch (error) { stream.getTracks().forEach(x => x.stop()); if (share?.timer) clearInterval(share.timer); toast(say(error)); }
}
async function stopScreen() {
  const s = state.screen, share = state.share; state.screen = null; state.share = null; state.screenOn = false;
  if (share?.timer) clearInterval(share.timer);
  for (const img of share?.images || []) URL.revokeObjectURL(img.src);
  setPressed('ctlScreen', false, '공유'); renderShareControls();
  if (s) { s.stream.getTracks().forEach(x => x.stop()); try { await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions/${encodeURIComponent(s.session.id)}/leave`, { method: 'POST', sessionKey: s.session.accessKey, body: {} }); } catch {} s.pc.close(); }
  renderSelf(); void beat();
}

/* ---------- subscriptions ---------- */
async function ensurePull(p, kind) {
  const key = `${p.id}:${kind}`, tracks = p.tracks.filter(t => t.sessionKind === kind), sig = tracks.map(t => t.trackName).sort().join('|');
  const existing = state.pulls.get(key);
  if (existing && existing.sig === sig) return existing;
  if (existing) closePull(key);
  if (!tracks.length) return null;
  const item = { key, sig, stream: new MediaStream(), pc: null, session: null, participantId: p.id, kind };
  state.pulls.set(key, item);
  tileFor(key, { screen: kind === 'screen' });
  try {
    const created = await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions`, { method: 'POST', body: { role: 'viewer' } });
    if (state.pulls.get(key) !== item) return null;
    item.session = created.session;
    const pc = item.pc = new RTCPeerConnection({ iceServers: created.iceServers || [] });
    pc.ontrack = ev => { for (const tr of ev.streams?.[0]?.getTracks?.() || [ev.track]) if (!item.stream.getTracks().some(x => x.id === tr.id)) item.stream.addTrack(tr); attachTile(item); };
    const pulled = await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions/${encodeURIComponent(created.session.id)}/pull`, { method: 'POST', sessionKey: created.session.accessKey, body: { tracks: tracks.map(t => ({ trackName: t.trackName })) } });
    if (pulled.empty) return item;
    const offer = providerDescription(pulled);
    if (offer?.sdp) {
      await pc.setRemoteDescription(offer); const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); await waitIce(pc);
      await api(`/rooms/${encodeURIComponent(state.roomId)}/sessions/${encodeURIComponent(created.session.id)}/renegotiate`, { method: 'PUT', sessionKey: created.session.accessKey, body: { sessionDescription: pc.localDescription } });
    }
  } catch { if (state.pulls.get(key) === item) { closePull(key); } }
  return item;
}
function closePull(key) {
  const item = state.pulls.get(key); if (!item) return; state.pulls.delete(key);
  if (item.session) api(`/rooms/${encodeURIComponent(state.roomId)}/sessions/${encodeURIComponent(item.session.id)}/leave`, { method: 'POST', sessionKey: item.session.accessKey, body: {} }).catch(() => {});
  item.pc?.close(); item.stream.getTracks().forEach(t => t.stop());
  const tile = state.tiles.get(key); if (tile) { tile.root.remove(); state.tiles.delete(key); }
}
function tileFor(key, { self = false, screen = false } = {}) {
  let tile = state.tiles.get(key); if (tile) return tile;
  const video = el('video', { autoplay: true, playsinline: true, 'webkit-playsinline': true });
  if (self) video.muted = true;
  const avatar = el('span', { class: 'meet-avatar' }), label = el('span', { class: 'meet-label' }), badges = el('span', { class: 'meet-badges' });
  const root = el('figure', { class: `meet-tile${screen ? ' is-screen' : ''}${self ? ' is-self' : ''}` }, [video, avatar, el('figcaption', {}, [label, badges])]);
  (screen ? $('meetStage') : $('meetGrid')).append(root);
  tile = { root, video, avatar, label, badges }; state.tiles.set(key, tile); return tile;
}
function attachTile(item) {
  const tile = tileFor(item.key, { screen: item.kind === 'screen' });
  if (tile.video.srcObject !== item.stream) tile.video.srcObject = item.stream;
  tile.video.play?.().catch(() => { tile.video.muted = true; toast('소리를 들으려면 화면을 한 번 눌러 주세요.'); document.addEventListener('pointerdown', () => { applyRoster(); tile.video.play?.().catch(() => {}); }, { once: true }); });
  applyRoster();
}
// Roster flags decide what every receiver plays: audio only while mic on and not host-muted.
function applyRoster() {
  const byId = new Map(state.participants.map(p => [p.id, p]));
  for (const [key, tile] of state.tiles) {
    if (key === 'self' || key === 'self:screen') continue;
    const [id, kind] = key.split(':'); const p = byId.get(id); if (!p) continue;
    const audible = kind === 'main' && p.micOn && !p.hostMuted;
    // 스피커 꺼짐: this device plays no one, independent of anyone's microphone.
    tile.video.muted = !audible || !state.speakerOn;
    const showVideo = kind === 'screen' ? p.screenOn : (p.cameraOn && !p.videoStopped);
    tile.root.classList.toggle('video-off', !showVideo);
    tile.avatar.textContent = initials(p.displayName);
    tile.label.textContent = kind === 'screen' ? `${p.displayName} · 화면공유` : `${p.displayName}${p.role === 'host' ? ' · 진행자' : p.role === 'cohost' ? ' · 공동진행' : ''}`;
    tile.badges.textContent = kind === 'screen' ? '' : `${p.handRaised ? '✋ ' : ''}${audible ? '' : '🔇'}`;
  }
  layoutStage();
}
function renderSelf() {
  if (!state.me) return;
  const tile = tileFor('self', { self: true });
  const stream = new MediaStream([state.videoTrack].filter(t => t && t.readyState === 'live'));
  tile.video.srcObject = stream;
  tile.root.classList.toggle('video-off', !state.camOn);
  tile.avatar.textContent = initials(state.me.displayName);
  tile.label.textContent = `${state.me.displayName} (나)`;
  tile.badges.textContent = `${state.hand ? '✋ ' : ''}${state.micOn ? '' : '🔇'}${state.speakerOn ? '' : ' 🔕'}`;
  if (state.screen) { const st = tileFor('self:screen', { self: true, screen: true }); if (st.video.srcObject !== state.screen.stream) st.video.srcObject = state.screen.stream; st.label.textContent = state.share?.kind === 'images' ? '내가 공유 중인 사진' : state.share?.kind === 'camera' ? '내 후면 카메라 공유' : '내 화면공유'; st.avatar.textContent = ''; }
  else { const st = state.tiles.get('self:screen'); if (st) { st.root.remove(); state.tiles.delete('self:screen'); } }
  layoutStage();
}
function layoutStage() {
  const stage = $('meetStage'), grid = $('meetGrid'); if (!stage || !grid) return;
  const hasScreen = stage.children.length > 0;
  stage.hidden = !hasScreen; grid.classList.toggle('is-strip', hasScreen);
  grid.dataset.count = String(Math.min(grid.children.length, 9));
}

/* ---------- roster & controls ---------- */
async function beat() {
  if (!state.roomId || !state.me || state.left) return;
  try {
    const data = await api(`/meetings/${encodeURIComponent(state.roomId)}/heartbeat`, { method: 'POST', body: { micOn: state.micOn, cameraOn: state.camOn, screenOn: state.screenOn, handRaised: state.hand, speakerOn: state.speakerOn, mediaSessionId: state.pub?.session.id || '', screenSessionId: state.screen?.session.id || '' } });
    await applyState(data);
  } catch (error) {
    if (['meeting_removed', 'meeting_ended', 'meeting_denied'].includes(error.data?.error)) return void finish(say(error.data.error));
    if (error.status === 401) return void finish('로그인이 만료되었습니다. 다시 로그인해 주세요.', true);
  }
}
async function applyState(data) {
  const before = state.me;
  state.meeting = data.meeting; state.me = data.me; state.participants = (data.participants || []).filter(p => p.id !== data.me?.id);
  if (!state.me) return;
  if (state.me.removed) return void finish(ERR.meeting_removed);
  if (state.me.waiting) return;
  renderWaiting(data.waiting || []);
  // Host decisions arrive here and are applied to this device.
  if (state.me.hostMuted && state.micOn && !(before?.hostMuted)) { await setMic(false, { silent: true }); toast('진행자가 내 마이크를 음소거했습니다.'); }
  if (state.me.videoStopped && state.camOn && !(before?.videoStopped)) { await setCam(false, { silent: true }); toast('진행자가 내 카메라를 껐습니다.'); }
  if (!state.me.permissions.mic && state.micOn) await setMic(false, { silent: true });
  if (!state.me.permissions.camera && state.camOn) await setCam(false, { silent: true });
  if (!state.me.permissions.screen && state.screen) { await stopScreen(); toast('화면공유 권한이 해제되었습니다.'); }
  if (before && before.role !== state.me.role && state.me.moderator) toast('공동진행자로 지정되었습니다.');
  if (before && !before.permissions.screen && state.me.permissions.screen) toast('화면공유가 허용되었습니다.');
  if (before?.handRaised && !state.me.handRaised && state.hand) { state.hand = false; setPressed('ctlHand', false, '손들기'); toast('진행자가 손을 내렸습니다.'); }
  setPressed('ctlScreen', state.screenOn, state.screenOn ? '공유 중지' : '공유');
  $('ctlScreen').disabled = !state.me.permissions.screen && !state.screenOn;
  $('ctlMic').disabled = !state.me.permissions.mic;
  $('ctlCam').disabled = !state.me.permissions.camera;
  const listed = new Set();
  for (const p of state.participants) for (const kind of ['main', 'screen']) { const key = `${p.id}:${kind}`; if (p.tracks.some(t => t.sessionKind === kind)) { listed.add(key); void ensurePull(p, kind); } }
  for (const key of [...state.pulls.keys()]) if (!listed.has(key)) closePull(key);
  for (const p of state.participants) if (!p.tracks.some(t => t.sessionKind === 'main')) { const tile = tileFor(`${p.id}:main`); tile.video.srcObject = null; listed.add(`${p.id}:main`); }
  for (const key of [...state.tiles.keys()]) if (!key.startsWith('self') && !listed.has(key) && !state.pulls.has(key)) { state.tiles.get(key).root.remove(); state.tiles.delete(key); }
  $('peopleCount').textContent = String(state.participants.length + 1);
  $('ctlChat').disabled = !state.meeting.chatEnabled && !state.me.moderator;
  renderSelf(); applyRoster(); renderPeople(); renderHostTools();
}
function renderPeople() {
  const list = $('peopleList'); if (!list) return;
  const mod = Boolean(state.me?.moderator), all = [state.me, ...state.participants].filter(Boolean);
  list.replaceChildren(...all.map(p => {
    const self = p.id === state.me.id;
    const status = `${p.handRaised ? '✋ ' : ''}${p.micOn && !p.hostMuted ? '🎙️' : '🔇'} ${p.cameraOn && !p.videoStopped ? '📷' : '🚫'}${p.speakerOn === false ? ' 🔕' : ''}${p.screenOn ? ' 🖥️' : ''}`;
    const row = el('li', { class: 'meet-person' }, [el('span', { class: 'meet-avatar small', text: initials(p.displayName) }), el('span', { class: 'meet-person-name' }, [el('strong', { text: `${p.displayName}${self ? ' (나)' : ''}` }), el('small', { text: `${p.role === 'host' ? '진행자' : p.role === 'cohost' ? '공동진행자' : '참여자'} · ${status}` })])]);
    if (mod && !self && p.role !== 'host') {
      const act = (text, patch, cls = '') => el('button', { type: 'button', class: cls, text, onclick: () => moderate(p, patch) });
      const perm = (label, key, value) => el('label', { class: 'meet-check' }, [el('input', { type: 'checkbox', checked: value ? true : false, onchange: e => moderate(p, { [key]: e.target.checked }) }), ` ${label}`]);
      row.append(el('div', { class: 'meet-person-actions' }, [
        p.micOn && !p.hostMuted ? act('음소거', { mute: true }) : act('음소거 해제 허용', { mute: false }),
        p.cameraOn && !p.videoStopped ? act('비디오 끄기', { stopVideo: true }) : null,
        p.handRaised ? act('손 내리기', { lowerHand: true }) : null,
        act(p.role === 'cohost' ? '진행 권한 해제' : '공동진행자 지정', { role: p.role === 'cohost' ? 'participant' : 'cohost' }),
        act('내보내기', { remove: true }, 'meet-danger'),
      ]), el('details', { class: 'meet-perms' }, [el('summary', { text: '권한' }), perm('마이크', 'micAllowed', p.permissions.mic), perm('카메라', 'cameraAllowed', p.permissions.camera), perm('화면공유', 'screenAllowed', p.permissions.screen), perm('채팅', 'chatAllowed', p.permissions.chat)]));
    }
    return row;
  }));
}
function renderWaiting(list) {
  const mod = Boolean(state.me?.moderator), box = $('waitingBox'), badge = $('waitingBadge');
  box.hidden = !mod || !list.length; badge.hidden = !mod || !list.length; badge.textContent = ` · 대기 ${list.length}`;
  $('waitingCount').textContent = String(list.length);
  if (mod && list.length > state.waitingSeen) toast(`${list[list.length - 1].displayName} 님이 입장을 기다리고 있습니다. 참여자 목록에서 수락하세요.`, 6000);
  state.waitingSeen = list.length;
  $('waitingList').replaceChildren(...list.map(w => el('li', { class: 'meet-person' }, [
    el('span', { class: 'meet-avatar small', text: initials(w.displayName) }),
    el('span', { class: 'meet-person-name' }, [el('strong', { text: w.displayName }), el('small', { text: '대기 중' })]),
    el('div', { class: 'meet-person-actions' }, [
      el('button', { type: 'button', class: 'meet-primary', text: '수락', onclick: () => moderate({ id: w.id, displayName: w.displayName }, { admit: true }) }),
      el('button', { type: 'button', class: 'meet-danger', text: '거절', onclick: () => moderate({ id: w.id, displayName: w.displayName }, { admit: false }) }),
    ]),
  ])));
}
function renderHostTools() {
  const box = $('hostTools'); if (!box) return; box.hidden = !state.me?.moderator; if (box.hidden) return;
  const m = state.meeting; const set = (id, v) => { const n = $(id); if (n && document.activeElement !== n) n.checked = Boolean(v); };
  set('setSelfUnmute', m.allowSelfUnmute); set('setScreenAll', m.screenShare === 'all'); set('setChat', m.chatEnabled); set('setMicDefault', m.micDefault); set('setCamDefault', m.cameraDefault); set('setLocked', m.locked); set('setWaitingRoom', m.waitingRoom);
}
async function moderate(p, patch) {
  if (patch.remove && !confirm(`${p.displayName} 님을 모임에서 내보낼까요? 다시 참여할 수 없습니다.`)) return;
  try { await applyState(await api(`/meetings/${encodeURIComponent(state.roomId)}/participants/${encodeURIComponent(p.id)}`, { method: 'PATCH', body: patch })); } catch (error) { toast(say(error)); }
}
async function policy(patch) { try { await applyState(await api(`/meetings/${encodeURIComponent(state.roomId)}/policy`, { method: 'PATCH', body: patch })); } catch (error) { toast(say(error)); } }

/* ---------- chat ---------- */
async function pollChat() {
  if (!state.roomId || state.left) return;
  try {
    const d = await api(`/rooms/${encodeURIComponent(state.roomId)}/chat${state.chatAfter ? `?after=${encodeURIComponent(state.chatAfter)}` : ''}`);
    const list = $('chatList'); let added = 0;
    for (const m of d.messages || []) {
      if (state.chatSeen.has(m.id)) continue; state.chatSeen.add(m.id); added++;
      state.chatAfter = m.createdAt || state.chatAfter;
      list.append(el('p', { class: 'meet-chat-line' }, [el('strong', { text: m.displayName || '참여자' }), el('span', { text: m.message })]));
    }
    if (added) { list.scrollTop = list.scrollHeight; if (state.panel !== 'chat') $('ctlChat').classList.add('has-new'); }
  } catch {}
  state.chatTimer = setTimeout(pollChat, CHAT_MS);
}
async function sendChat(e) {
  e.preventDefault(); const input = $('chatInput'), message = input.value.trim(); if (!message) return;
  input.disabled = true;
  try { await api(`/rooms/${encodeURIComponent(state.roomId)}/chat`, { method: 'POST', body: { message } }); input.value = ''; clearTimeout(state.chatTimer); await pollChat(); }
  catch (error) { toast(say(error)); } finally { input.disabled = false; input.focus(); }
}
function openPanel(name) {
  state.panel = state.panel === name ? '' : name;
  $('meetSide').hidden = !state.panel; $('peoplePanel').hidden = state.panel !== 'people'; $('chatPanel').hidden = state.panel !== 'chat';
  setPressed('ctlPeople', state.panel === 'people'); setPressed('ctlChat', state.panel === 'chat');
  if (state.panel === 'chat') $('ctlChat').classList.remove('has-new');
}

/* ---------- lifecycle ---------- */
async function join() {
  const name = $('meetName').value.trim();
  try { localStorage.setItem('ekodi-meet-name', name); } catch {}
  $('meetJoin').disabled = true; $('meetLobbyStatus').textContent = '참여하는 중…';
  try {
    let data = await api(`/meetings/${encodeURIComponent(state.roomId)}/join`, { method: 'POST', body: { displayName: name } });
    state.meeting = data.meeting; state.me = data.me;
    // 대기실: wait here (no roster, chat or media) until a host admits this participant.
    while (data.me?.waiting) {
      $('meetLobbyStatus').textContent = '진행자의 수락을 기다리고 있습니다. 이 화면을 닫지 말고 잠시만 기다려 주세요…';
      $('meetJoin').textContent = '대기 중'; document.body.classList.add('is-waiting');
      await new Promise(r => setTimeout(r, 3000));
      try { data = await api(`/meetings/${encodeURIComponent(state.roomId)}/heartbeat`, { method: 'POST', body: {} }); }
      catch (error) { if (['meeting_denied', 'meeting_removed', 'meeting_ended'].includes(error.data?.error)) return void finish(say(error.data.error)); if (error.status === 401) return void finish('로그인이 만료되었습니다. 다시 로그인해 주세요.', true); }
      state.me = data.me;
    }
    document.body.classList.remove('is-waiting');
    state.meeting = data.meeting; state.me = data.me;
    $('meetPreview').srcObject = null;

    show('meetRoom');
    $('meetRoomTitle').textContent = data.meeting?.title || '영상모임';
    setMeetLayout(readMeetLayout());
    await publishMain().catch(error => toast(say(error)));
    await applyState(data);
    state.heartbeat = setInterval(beat, HEARTBEAT_MS); void beat(); void pollChat();
    // The fixed site entrance remains visible; legacy deep links are accepted on initial load.
    history.replaceState(null, '', cfg.meetPath);
  } catch (error) {
    $('meetJoin').disabled = false; $('meetLobbyStatus').textContent = say(error);
    if (error.status === 401) login();
  }
}
async function leave({ silent = false } = {}) {
  if (state.left) return; state.left = true;
  clearInterval(state.heartbeat); clearTimeout(state.chatTimer);
  for (const key of [...state.pulls.keys()]) closePull(key);
  await stopScreen().catch(() => {}); await closePublish().catch(() => {});
  state.audioTrack?.stop(); state.videoTrack?.stop();
  if (state.roomId && state.me) await api(`/meetings/${encodeURIComponent(state.roomId)}/leave`, { method: 'POST', body: {}, keepalive: true }).catch(() => {});
  if (!silent) { if (document.fullscreenElement === $('meetRoom')) await document.exitFullscreen?.().catch(() => {}); gate('모임에서 나왔습니다.', [el('a', { class: 'meet-primary', href: cfg.meetPath, text: '모임 목록으로' })]); }
}
async function finish(message, relogin = false) { await leave({ silent: true }); gate(message, [relogin ? el('button', { type: 'button', class: 'meet-primary', text: '다시 로그인', onclick: login }) : el('a', { class: 'meet-primary', href: cfg.meetPath, text: '처음으로' })]); }

async function openLobby(meeting) {
  state.roomId = meeting.roomId;
  show('meetLobby');
  $('meetLobbyTitle').textContent = meeting.title || '영상모임 참여 준비';
  $('meetLobbyCount').textContent = typeof meeting.participantCount === 'number' ? `현재 ${meeting.participantCount}명 참여 중${meeting.locked ? ' · 잠김' : ''}` : '참여하기를 누르면 입장합니다.';
  await startPreview();
}
async function boot() {
  await handoff().catch(() => {});
  try { $('meetName').value = localStorage.getItem('ekodi-meet-name') || ''; } catch {}
  if (!token()) return gate('영상모임은 EKODI 계정으로 로그인한 뒤 참여합니다.', [el('button', { type: 'button', class: 'meet-primary', text: '로그인하고 참여', onclick: login })]);
  try { const h = await api(`/host-access?tenant=${encodeURIComponent(cfg.tenant)}`); state.isAdmin = h.authorized === true; } catch { state.isAdmin = false; }
  let open;
  try { open = await api(`/meetings/open?tenant=${encodeURIComponent(cfg.tenant)}&list=1`); }
  catch (error) { return gate(say(error), [el('button', { type: 'button', text: error.status === 401 ? '다시 로그인' : '다시 확인', onclick: error.status === 401 ? login : () => location.reload() })]); }
  const meetings = Array.isArray(open.meetings) ? open.meetings : (open.meeting ? [open.meeting] : []);
  if (state.roomId) {
    const selected = meetings.find(m => m.roomId === state.roomId);
    if (selected) return openLobby(selected);
    return gate('이 사이트에서 해당 모임을 찾을 수 없습니다. 모임이 종료되었거나 주소가 변경되었을 수 있습니다.', [el('a', { class: 'meet-primary', href: cfg.meetPath, text: '모임 목록' })]);
  }
  gate(meetings.length ? '참여할 모임 또는 행사명을 선택하세요.' : '지금 열린 영상모임이 없습니다. 진행자가 모임을 열면 이 주소에서 참여할 수 있습니다.', [el('button', { type: 'button', text: '새로고침', onclick: () => location.reload() })]);
  $('meetCreateForm').hidden = !state.isAdmin;
  const directory = $('meetDirectory');
  directory.replaceChildren(...meetings.map(m => el('button', { type: 'button', class: 'meet-directory-item', onclick: () => openLobby(m) }, [
    el('strong', { text: m.title }), el('span', { text: `진행 중 · ${m.participantCount}명${m.locked ? ' · 잠김' : ''}` }), el('span', { class: 'meet-directory-go', text: '참여 →' })
  ])));
  directory.hidden = meetings.length === 0;
}
const MEET_LAYOUT_KEY = 'ekodi-meet-layout';
function readMeetLayout() { try { return localStorage.getItem(MEET_LAYOUT_KEY) || 'normal'; } catch { return 'normal'; } }
function setMeetLayout(mode) {
  if (!['normal', 'medium', 'max'].includes(mode)) mode = 'normal';
  $('meetRoom').dataset.layout = mode;
  document.querySelectorAll('[data-meet-layout]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.meetLayout === mode)));
  try { localStorage.setItem(MEET_LAYOUT_KEY, mode); } catch {}
}
document.querySelectorAll('[data-meet-layout]').forEach(button => button.addEventListener('click', () => setMeetLayout(button.dataset.meetLayout)));
$('meetFullscreen')?.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement === $('meetRoom')) await document.exitFullscreen();
    else if ($('meetRoom').requestFullscreen && document.fullscreenEnabled) await $('meetRoom').requestFullscreen();
    else { setMeetLayout('max'); toast('이 브라우저에서는 최대 화면으로 표시합니다.'); }
  } catch { setMeetLayout('max'); toast('전체화면 대신 최대 화면으로 표시합니다.'); }
});
document.addEventListener('fullscreenchange', () => setPressed('meetFullscreen', document.fullscreenElement === $('meetRoom'), document.fullscreenElement === $('meetRoom') ? '전체화면 종료' : '전체화면'));
async function createMeeting(e) {
  e.preventDefault();
  const submit = $('meetCreateForm').querySelector('button[type="submit"]');
  if (submit.disabled) return; submit.disabled = true;
  try {
    const d = await api('/meetings', { method: 'POST', body: { tenant: cfg.tenant, separateRoom: true, title: $('meetCreateTitle').value.trim(), micDefault: $('meetCreateMic').checked, cameraDefault: $('meetCreateCamera').checked, screenShare: $('meetCreateScreen').checked ? 'all' : 'host', chatEnabled: $('meetCreateChat').checked, waitingRoom: $('meetCreateWaiting').checked } });
    state.roomId = d.roomId; $('meetCreateForm').hidden = true;
    await openLobby({ roomId: d.roomId, title: $('meetCreateTitle').value.trim() });
  } catch (error) { toast(say(error)); $('meetGateText').textContent = say(error); } finally { submit.disabled = false; }
}

/* ---------- wiring ---------- */
$('meetCreateForm')?.addEventListener('submit', createMeeting);
$('meetJoin')?.addEventListener('click', join);
$('lobbyMic')?.addEventListener('click', async () => { state.wantMic = !state.wantMic; setPressed('lobbyMic', state.wantMic, state.wantMic ? '마이크 켜짐' : '마이크 꺼짐'); if (!state.wantMic) { state.audioTrack?.stop(); state.audioTrack = null; } else if (!state.audioTrack) state.audioTrack = (await acquire({ audio: true, video: false })).audio; });
$('lobbyCam')?.addEventListener('click', async () => { state.wantCam = !state.wantCam; setPressed('lobbyCam', state.wantCam, state.wantCam ? '카메라 켜짐' : '카메라 꺼짐'); if (!state.wantCam) { state.videoTrack?.stop(); state.videoTrack = null; } else if (!state.videoTrack) state.videoTrack = (await acquire({ audio: false, video: true })).video; $('meetPreview').srcObject = new MediaStream([state.videoTrack].filter(Boolean)); $('meetPreviewEmpty').hidden = Boolean(state.videoTrack); });
$('ctlMic')?.addEventListener('click', () => setMic(!state.micOn));
$('ctlCam')?.addEventListener('click', () => setCam(!state.camOn));
$('ctlScreen')?.addEventListener('click', openShareSheet);
$('shareScreenOpt')?.addEventListener('click', startScreen);
$('shareImagesOpt')?.addEventListener('click', () => $('shareFiles').click());
$('shareFiles')?.addEventListener('change', e => { const files = e.target.files; if (files?.length) void startImageShare(files); e.target.value = ''; });
$('shareCameraOpt')?.addEventListener('click', startCameraShare);
$('sharePrev')?.addEventListener('click', () => pageShare(-1));
$('shareNext')?.addEventListener('click', () => pageShare(1));
$('shareStop')?.addEventListener('click', () => stopScreen());
$('ctlSpeaker')?.addEventListener('click', () => { state.speakerOn = !state.speakerOn; setPressed('ctlSpeaker', state.speakerOn, state.speakerOn ? '스피커 켜짐' : '스피커 꺼짐'); toast(state.speakerOn ? '다른 참여자의 소리를 다시 듣습니다.' : '스피커를 껐습니다. 내 마이크와는 별개입니다.'); applyRoster(); renderSelf(); void beat(); });
$('hostAdmitAll')?.addEventListener('click', () => policy({ admitAll: true }));

$('ctlHand')?.addEventListener('click', () => { state.hand = !state.hand; setPressed('ctlHand', state.hand, state.hand ? '손 내리기' : '손들기'); renderSelf(); void beat(); });
$('ctlPeople')?.addEventListener('click', () => openPanel('people'));
$('ctlChat')?.addEventListener('click', () => openPanel('chat'));
$('ctlInvite')?.addEventListener('click', async () => { const url = `${location.origin}${cfg.meetPath}`; try { if (navigator.share) await navigator.share({ title: `${cfg.name} · ${state.meeting?.title || '영상모임'}`, url }); else { await navigator.clipboard.writeText(url); toast('사이트 고정 접속주소를 복사했습니다. 모임명을 함께 알려 주세요.'); } } catch { window.prompt('초대 링크', url); } });
$('ctlLeave')?.addEventListener('click', () => leave());
$('chatForm')?.addEventListener('submit', sendChat);
document.querySelectorAll('[data-close-panel]').forEach(b => b.addEventListener('click', () => openPanel('')));
$('hostMuteAll')?.addEventListener('click', () => policy({ muteAll: true }));
$('hostLowerHands')?.addEventListener('click', () => policy({ lowerAllHands: true }));
for (const [id, key, map] of [['setSelfUnmute', 'allowSelfUnmute'], ['setScreenAll', 'screenShare', v => (v ? 'all' : 'host')], ['setChat', 'chatEnabled'], ['setMicDefault', 'micDefault'], ['setCamDefault', 'cameraDefault'], ['setLocked', 'locked'], ['setWaitingRoom', 'waitingRoom']]) $(id)?.addEventListener('change', e => policy({ [key]: map ? map(e.target.checked) : e.target.checked }));
$('hostEnd')?.addEventListener('click', async () => { if (!confirm('모임을 종료할까요? 모든 참여자가 나가게 됩니다.')) return; try { await api(`/meetings/${encodeURIComponent(state.roomId)}/end`, { method: 'POST', body: {} }); await finish('모임을 종료했습니다.'); } catch (error) { toast(say(error)); } });
window.addEventListener('pagehide', () => { if (state.me && !state.left) void leave({ silent: true }); });
setInterval(() => { if (token()) void freshToken(); }, 4 * 60 * 1000);
setInterval(() => { const c = $('meetClock'); if (c) c.textContent = state.me ? `참여 중 · ${state.participants.length + 1}명` : '대기'; }, 1000);
async function hub() {
  await handoff().catch(() => {});
  const account = $('meetHubAccount'), note = $('meetHubNote');
  if (!token()) {
    account.textContent = '로그인 전';
    note.replaceChildren('로그인하면 지금 진행 중인 모임과 참여 인원이 보입니다. ', el('button', { type: 'button', class: 'meet-primary', text: '에코디 로그인', onclick: login }));
    return;
  }
  account.textContent = '로그인됨';
  try {
    const d = await api('/meetings/open-all');
    const byTenant = new Map();
    for (const m of d.meetings || []) { const list = byTenant.get(m.tenant) || []; list.push(m); byTenant.set(m.tenant, list); }
    const live = [];
    for (const card of document.querySelectorAll('[data-meet-tenant]')) {
      const list = byTenant.get(card.dataset.meetTenant); if (!list?.length) continue;
      card.classList.add('is-live');
      card.querySelector('[data-meet-status]').textContent = `진행 중 · ${list.length}개 모임`;
      live.push(el('a', { class: 'meet-hub-live-item', href: card.href, text: `${card.querySelector('strong').textContent} · ${list.length}개 모임 선택` }));
    }
    if (live.length) { $('meetHubLiveList').replaceChildren(...live); $('meetHubLive').hidden = false; }
    else note.textContent = '지금 진행 중인 영상모임은 없습니다. 진행자는 해당 사이트를 눌러 모임을 열 수 있습니다.';
  } catch (error) { if (error.status === 401) { account.textContent = '로그인 필요'; note.replaceChildren(el('button', { type: 'button', class: 'meet-primary', text: '다시 로그인', onclick: login })); } }
}
if (cfg.meetHub === '1') void hub(); else void boot();
})();
