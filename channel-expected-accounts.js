// CHANNEL-EXPECTED-001 (2026-12-26 소유자 지시): 사이트별로 연결해야 할 유튜브 채널을 에코디가 미리 안다.
//  - 이름·핸들·채널 ID는 공개 유튜브 화면에서 확인한 값이다(2026-12-26). 모르는 사이트는 넣지 않는다 — 추측하지 않는다.
//  - 공개 저장소이므로 로그인 이메일은 넣지 않는다. 승인은 계정 주인이 Google 화면에서 직접 한다.
const target = (id, handle, name, path) => Object.freeze({ id, handle, name, path });
export const EXPECTED_YOUTUBE_CHANNELS = Object.freeze({
  'ekodi-church': target('UCnp_LXmJBcJRX7CgJT9FF7w', '@ekodichurch', '에코디교회', '/ekodichurch/my/?tab=site&admin=publishing'),
  ekodimission: target('UCm1PFvzN0PRnyiF8Xx_mYTw', '@ekodicommunity', '에코디선교회', '/ekodimission/my/?tab=site&admin=publishing'),
  cgma: target('UC001JT9opxVBt9z_h-tsx8A', '@cgma4989', '청계면상인회', '/cgma/my/?tab=site&admin=publishing'),
  'ekodi-biz': target('UCMWeBtw88fsyMAScRK31m9g', '@ekodibizkr', '에코디비즈', '/ekodibiz/?view=my&tab=site&admin=publishing'),
});
// 아는 사이트에 다른 채널이 새로 연결되면 true — 자동게시를 끈 채로 저장한다.
export function unexpectedYoutubeChannel(subject = {}, channelId = '') {
  const key = String(subject?.key || '');
  if (subject?.type !== 'tenant' || !Object.hasOwn(EXPECTED_YOUTUBE_CHANNELS, key)) return false;
  return EXPECTED_YOUTUBE_CHANNELS[key].id !== String(channelId || '');
}
// 최고관리자 화면: 채널을 아는데 아직 연결되지 않은(또는 다시 연결해야 하는) 사이트.
export function pendingYoutubeSites(boards = []) {
  return Object.entries(EXPECTED_YOUTUBE_CHANNELS)
    .filter(([key]) => !(boards.find((b) => b.key === key)?.rows || []).some((r) => r.provider === 'youtube' && r.state !== 'reconnect'))
    .map(([key, c]) => ({ key, name: c.name, handle: c.handle, href: c.path }));
}
