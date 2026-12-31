// YOUTUBE-LIVE-AUTO-001 (2026-12-31 소유자 승인): 「방송 시작」 한 번으로 유튜브 라이브의 제목·공개 상태·시작·종료를 맞춘다.
// 토큰을 가진 marketing-growth 안에서만 돈다. 스트림 키는 서비스 바인딩으로 중계장치에만 넘기고 화면에는 보내지 않는다.
export const YOUTUBE_LIVE_SCOPE = 'https://www.googleapis.com/auth/youtube';
const LIVE_SCOPES = new Set([YOUTUBE_LIVE_SCOPE, 'https://www.googleapis.com/auth/youtube.force-ssl', 'youtube', 'youtube.force-ssl']);
const API = 'https://www.googleapis.com/youtube/v3';
const STREAM_TITLE = 'EKODI 자동 방송';
export const hasLiveScope = scopes => (Array.isArray(scopes) ? scopes : []).some(scope => LIVE_SCOPES.has(String(scope)));
// 구글이 실제로 허용한 범위만 기록한다(사용자가 동의 화면에서 일부를 끌 수 있다).
export function grantedYoutubeScopes(raw) {
  const granted = String(raw || '').split(/\s+/).filter(Boolean).map(scope => scope.replace('https://www.googleapis.com/auth/', '')).filter(scope => /^youtube(\.|$)/.test(scope));
  return granted.length ? [...new Set(granted)] : ['youtube.upload', 'youtube.readonly'];
}
const plain = (value, max) => String(value || '').replace(/[<>]/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
export const livePrivacy = test => test === true ? 'unlisted' : 'public';
export function liveErrorCode(reason, status) {
  if (reason === 'liveStreamingNotEnabled') return 'youtube_live_not_enabled';
  if (['insufficientPermissions', 'insufficientLivePermissions', 'livePermissionBlocked', 'authError'].includes(reason) || status === 401) return 'youtube_live_permission';
  if (['quotaExceeded', 'dailyLimitExceeded', 'rateLimitExceeded', 'userRequestsExceedRateLimit', 'userBroadcastsExceedLimit'].includes(reason)) return 'youtube_live_quota';
  return 'youtube_live_failed';
}
async function call(fetcher, token, method, path, body) {
  const response = await fetcher(`${API}/${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const reason = String(data?.error?.errors?.[0]?.reason || ''); throw Object.assign(new Error(reason || `HTTP_${response.status}`), { code: liveErrorCode(reason, response.status), reason }); }
  return data;
}
async function ekodiStream(fetcher, token) {
  const list = await call(fetcher, token, 'GET', 'liveStreams?part=id,snippet,cdn,contentDetails&mine=true&maxResults=50');
  const found = (list.items || []).find(item => item.snippet?.title === STREAM_TITLE && item.contentDetails?.isReusable !== false && item.cdn?.ingestionInfo?.streamName);
  return found || call(fetcher, token, 'POST', 'liveStreams?part=id,snippet,cdn,contentDetails', { snippet: { title: STREAM_TITLE }, cdn: { ingestionType: 'rtmp', resolution: 'variable', frameRate: 'variable' }, contentDetails: { isReusable: true } });
}
export async function startYoutubeLive({ token, title, description, test, now = Date.now(), fetcher = fetch }) {
  const stream = await ekodiStream(fetcher, token), info = stream.cdn?.ingestionInfo || {}, privacy = livePrivacy(test);
  const url = String(info.rtmpsIngestionAddress || 'rtmps://a.rtmps.youtube.com/live2');
  if (!stream.id || !info.streamName || !/^rtmps:\/\/[a-z0-9.-]+\.youtube\.com[:/]/i.test(url)) throw Object.assign(new Error('stream_missing'), { code: 'youtube_live_failed' });
  const broadcast = await call(fetcher, token, 'POST', 'liveBroadcasts?part=id,snippet,status,contentDetails', {
    snippet: { title: plain(`${test ? '[시험] ' : ''}${title || '실시간 방송'}`, 100), description: plain(description, 4000), scheduledStartTime: new Date(now + 5000).toISOString() },
    status: { privacyStatus: privacy, selfDeclaredMadeForKids: false },
    contentDetails: { enableAutoStart: true, enableAutoStop: true, monitorStream: { enableMonitorStream: false } },
  });
  if (!broadcast.id) throw Object.assign(new Error('broadcast_missing'), { code: 'youtube_live_failed' });
  try {
    // 유튜브가 요청과 다른 공개 상태로 만들었다면 내보내지 않는다(시험방송이 공개되는 일을 막는다).
    if (broadcast.status?.privacyStatus !== privacy) throw Object.assign(new Error('privacy_mismatch'), { code: 'youtube_live_privacy' });
    await call(fetcher, token, 'POST', `liveBroadcasts/bind?part=id&id=${encodeURIComponent(broadcast.id)}&streamId=${encodeURIComponent(stream.id)}`);
  } catch (error) { await call(fetcher, token, 'DELETE', `liveBroadcasts?id=${encodeURIComponent(broadcast.id)}`).catch(() => {}); throw error; }
  return { broadcastId: String(broadcast.id), watchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(broadcast.id)}`, privacy, url, streamKey: String(info.streamName) };
}
// 끝낼 때: 방송 중이면 마무리하고, 시작도 못 한 빈 예약은 지운다. 이미 끝났으면 그대로 둔다.
export async function stopYoutubeLive({ token, broadcastId, fetcher = fetch }) {
  const id = encodeURIComponent(String(broadcastId || '')), data = await call(fetcher, token, 'GET', `liveBroadcasts?part=id,status&id=${id}`);
  const life = String(data.items?.[0]?.status?.lifeCycleStatus || '');
  if (['live', 'liveStarting', 'testing', 'testStarting'].includes(life)) { await call(fetcher, token, 'POST', `liveBroadcasts/transition?broadcastStatus=complete&part=id&id=${id}`); return { ok: true, state: 'completed' }; }
  if (['created', 'ready'].includes(life)) { await call(fetcher, token, 'DELETE', `liveBroadcasts?id=${id}`); return { ok: true, state: 'removed' }; }
  return { ok: true, state: life || 'gone' };
}
