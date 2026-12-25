// CHANNEL-QUICK-CONNECT-001 (2026-12-26 소유자 지시): 채널 연결에 필요한 정보는 에코디가 미리 채우고, 사람은 승인만 한다.
//  - 사이트별 유튜브 채널(이름·핸들·채널 ID)은 공개 채널 화면과 기존 등록표(social-registry-api.js, deploy/manifests/social.worker.json),
//    운영 연결 원장에서 확인한 값이다(2026-12-26). 모르는 사이트는 넣지 않는다 — 추측하지 않는다.
//  - 공개 저장소이므로 로그인 이메일은 넣지 않는다. Google 화면에서 그 채널을 가진 계정을 고른다.
//  - Google·Meta 승인 자체는 계정 주인만 할 수 있다. 이 부품은 승인 화면까지 한 번에 데려간다.
const target = (id, handle, name) => Object.freeze({ id, handle, name });
export const EXPECTED_YOUTUBE_CHANNELS = Object.freeze({
  'ekodi-church': target('UCnp_LXmJBcJRX7CgJT9FF7w', '@ekodichurch', '에코디교회'),
  ekodimission: target('UCm1PFvzN0PRnyiF8Xx_mYTw', '@ekodicommunity', '에코디선교회'),
  cgma: target('UC001JT9opxVBt9z_h-tsx8A', '@cgma4989', '청계면상인회'),
  'ekodi-biz': target('UCMWeBtw88fsyMAScRK31m9g', '@ekodibizkr', '에코디비즈'),
});
export const QUICK_CONNECT_PATHS = Object.freeze({
  'ekodi-church': '/ekodichurch/my/?tab=site&admin=publishing', ekodimission: '/ekodimission/my/?tab=site&admin=publishing',
  cgma: '/cgma/my/?tab=site&admin=publishing', 'ekodi-biz': '/ekodibiz/?view=my&tab=site&admin=publishing',
});
// 아는 사이트에 다른 채널이 연결되면 true — 자동게시를 멈춰 두고 확인을 받는다.
export function unexpectedYoutubeChannel(subject = {}, channelId = '') {
  const key = String(subject?.key || '');
  if (subject?.type !== 'tenant' || !Object.hasOwn(EXPECTED_YOUTUBE_CHANNELS, key)) return false;
  return EXPECTED_YOUTUBE_CHANNELS[key].id !== String(channelId || '');
}

export const QUICK_CONNECT_CSS = `.cqc{display:grid;gap:10px;margin:0 0 14px;padding:14px;border:1px solid #bfd0f5;border-radius:12px;background:#f5f8ff}.cqc h2{margin:0;font-size:1.05rem}.cqc-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;padding:10px 12px;border:1px solid #d9e2f5;border-radius:10px;background:#fff}.cqc-row strong{display:block}.cqc-row small{color:#475467;overflow-wrap:anywhere}.cqc-row .cqc-warn{color:#b42318;font-weight:700}.cqc p{margin:0;color:#475467;font-size:.88rem;word-break:keep-all}@media(max-width:620px){.csb td[colspan]{display:block;width:100%;box-sizing:border-box;white-space:normal}.cqc-row .button{flex:1 1 100%;min-height:44px;justify-content:center;text-align:center}}`;

// 아래 함수는 관리자 스크립트에 toString()으로 주입되므로 바깥 변수에 기대지 않는다.
export function quickConnectHtml({ expected = null, connections = [], platform = {} } = {}) {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const active = (...providers) => connections.filter((c) => c.status === 'active' && providers.includes(c.provider));
  const row = (provider, name, detail, label, ready) => `<div class="cqc-row"><div><strong>${esc(name)}</strong><small>${detail}</small></div><button type="button" class="button primary" data-quick-connect="${provider}"${ready ? '' : ' disabled'}>${ready ? label : '설정 대기'}</button></div>`;
  const rows = [], youtube = active('youtube'), right = expected && youtube.some((c) => String(c.external_id) === expected.id);
  const wanted = expected ? `연결할 채널: <b>${esc(expected.name)}</b>${expected.handle ? ' ' + esc(expected.handle) : ''}` : 'Google 화면에서 이 사이트의 채널을 고르세요.';
  if (!youtube.length) rows.push(row('youtube', '유튜브', wanted, '유튜브 연결', platform.youtubeConfigured === true));
  else if (expected && !right) rows.push(row('youtube', '유튜브', `<span class="cqc-warn">다른 채널(${esc(youtube[0].display_name)})이 연결되어 있습니다.</span> ${wanted}`, '맞는 채널로 연결', platform.youtubeConfigured === true));
  if (!active('facebook', 'instagram').length) rows.push(row('facebook', '페이스북 · 인스타그램', '한 번 승인하면 페이지와 비즈니스 계정이 함께 연결됩니다.', '연결', platform.metaConfigured === true));
  if (!active('threads').length) rows.push(row('threads', '스레드', '사용하는 경우에만 연결하세요.', '연결', platform.threadsConfigured === true));
  if (!rows.length) return '';
  return `<section class="cqc" id="channel-quick-connect" aria-label="빠른 채널 연결"><h2>빠른 연결</h2>${rows.join('')}<p>Google·Meta 화면에서 채널 계정을 고르고 허용하면 연결과 자동게시 기본 설정이 함께 끝납니다.</p></section>`;
}
