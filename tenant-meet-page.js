// EKODI-VIDEO-MEETING-001 — 실시간 영상채팅 page (/meet/<site>/). Separate from Live (/live/...).
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const MEET_ASSET_VERSION = '20261214-meet-5';

export function meetPathSlug(pathname = '') {
  const match = String(pathname || '').match(/^\/meet\/([a-z0-9][a-z0-9-]{0,40})\/?$/);
  return match ? match[1] : '';
}

export function tenantMeetPage(tenant, slug) {
  const name = esc(tenant.name), home = esc(tenant.home), path = `/meet/${esc(slug)}/`, v = MEET_ASSET_VERSION;
  const body = `<!doctype html><html lang="ko-KR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>${name} 영상모임</title><meta name="description" content="${name} 실시간 영상채팅 · 서로 보고 듣는 영상모임"><meta property="og:title" content="${name} 영상모임"><meta property="og:description" content="링크를 누르고 로그인하면 바로 참여합니다."><link rel="stylesheet" href="/tenant-meet.css?v=${v}"></head>
<body data-tenant="${esc(tenant.apiTenant)}" data-auth-site="${esc(tenant.authSite)}" data-name="${name}" data-meet-path="${path}">
<header class="meet-header"><a class="meet-brand" href="${home}"><span class="meet-mark">E</span><span><strong>${name}</strong><small>영상모임 · VIDEO CHAT</small></span></a><div class="meet-header-actions"><span id="meetClock" class="meet-pill">대기</span><a class="meet-live-link" href="${esc(tenant.path)}">라이브방송</a></div></header>
<main class="meet-shell">
  <section id="meetGate" class="meet-card meet-gate">
    <p class="meet-eyebrow">EKODI VIDEO CHAT</p>
    <h1>${name}<br><em>실시간 영상모임</em></h1>
    <p id="meetGateText">모임 정보를 확인하고 있습니다.</p>
    <div id="meetGateActions" class="meet-actions"></div>
    <div id="meetDirectory" class="meet-directory" aria-label="참여할 모임" hidden></div>
    <form id="meetCreateForm" class="meet-create" hidden>
      <strong>새 영상모임 열기 (진행자)</strong>
      <label>모임 이름<input id="meetCreateTitle" required maxlength="120" placeholder="${name} 영상모임"></label>
      <label class="meet-check"><input type="checkbox" id="meetCreateMic" checked> 참여자 마이크 허용</label>
      <label class="meet-check"><input type="checkbox" id="meetCreateCamera" checked> 참여자 카메라 허용</label>
      <label class="meet-check"><input type="checkbox" id="meetCreateScreen"> 참여자 화면공유 허용</label>
      <label class="meet-check"><input type="checkbox" id="meetCreateChat" checked> 채팅 허용</label>
      <label class="meet-check"><input type="checkbox" id="meetCreateWaiting" checked> 대기실 사용 (진행자가 수락해야 입장)</label>
      <button type="submit" class="meet-primary">영상모임 시작</button>
    </form>
  </section>

  <section id="meetLobby" class="meet-card meet-lobby" hidden>
    <div class="meet-preview"><video id="meetPreview" autoplay playsinline muted></video><span id="meetPreviewEmpty">카메라 미리보기</span></div>
    <div class="meet-lobby-form">
      <h2 id="meetLobbyTitle">영상모임</h2>
      <a class="meet-back" href="${path}">← 모임 목록</a>
      <p id="meetLobbyCount" class="meet-muted"></p>
      <label>표시 이름<input id="meetName" maxlength="40" autocomplete="nickname" placeholder="이름"></label>
      <div class="meet-toggle-row"><button type="button" id="lobbyMic" aria-pressed="true">마이크 켜짐</button><button type="button" id="lobbyCam" aria-pressed="true">카메라 켜짐</button></div>
      <button type="button" id="meetJoin" class="meet-primary">참여하기</button>
      <p id="meetLobbyStatus" class="meet-muted" role="status"></p>
    </div>
  </section>

  <section id="meetRoom" class="meet-room" hidden>
    <div class="meet-main">
      <div class="meet-view-controls"><span id="meetRoomTitle" class="meet-room-title"></span><div class="meet-view-buttons" role="group" aria-label="영상 화면 크기"><button type="button" data-meet-layout="normal" aria-pressed="true">기본</button><button type="button" data-meet-layout="medium" aria-pressed="false">중간</button><button type="button" data-meet-layout="max" aria-pressed="false">최대</button><button type="button" id="meetFullscreen" aria-pressed="false">전체화면</button></div></div>
      <div id="meetStage" class="meet-stage" aria-label="화면공유"></div>
      <div id="meetGrid" class="meet-grid" aria-label="참여자 영상"></div>
      <div id="meetToast" class="meet-toast" role="status" aria-live="polite" hidden></div>
      <div id="shareControls" class="meet-share-controls" hidden><button type="button" id="sharePrev">◀ 이전</button><span id="shareIndex"></span><button type="button" id="shareNext">다음 ▶</button><button type="button" id="shareStop" class="meet-danger">공유 중지</button></div>

    </div>
    <aside id="meetSide" class="meet-side" hidden>
      <section id="peoplePanel" class="meet-panel" hidden>
        <div class="meet-panel-head"><strong>참여자</strong><button type="button" data-close-panel>닫기</button></div>
        <div id="hostTools" class="meet-host-tools" hidden>
          <div class="meet-host-actions"><button type="button" id="hostMuteAll">전체 음소거</button><button type="button" id="hostLowerHands">손 모두 내리기</button></div>
          <details><summary>모임 설정</summary>
            <label class="meet-check"><input type="checkbox" id="setSelfUnmute"> 참여자가 스스로 음소거 해제</label>
            <label class="meet-check"><input type="checkbox" id="setScreenAll"> 모든 참여자 화면공유 허용</label>
            <label class="meet-check"><input type="checkbox" id="setChat"> 채팅 허용</label>
            <label class="meet-check"><input type="checkbox" id="setMicDefault"> 새 참여자 마이크 허용</label>
            <label class="meet-check"><input type="checkbox" id="setCamDefault"> 새 참여자 카메라 허용</label>
            <label class="meet-check"><input type="checkbox" id="setWaitingRoom"> 대기실 사용 (진행자 수락 후 입장)</label>
            <label class="meet-check"><input type="checkbox" id="setLocked"> 모임 잠금 (새 참여 막기)</label>
            <button type="button" id="hostEnd" class="meet-danger">모임 종료 (모두 나가기)</button>
          </details>
        </div>
        <section id="waitingBox" class="meet-waiting" hidden><div class="meet-panel-head"><strong>대기 중 <b id="waitingCount">0</b></strong><button type="button" id="hostAdmitAll">모두 수락</button></div><ul id="waitingList" class="meet-people"></ul></section>
        <ul id="peopleList" class="meet-people"></ul>
      </section>
      <section id="chatPanel" class="meet-panel" hidden>
        <div class="meet-panel-head"><strong>채팅</strong><button type="button" data-close-panel>닫기</button></div>
        <div id="chatList" class="meet-chat" aria-live="polite"></div>
        <form id="chatForm" class="meet-chat-form"><input id="chatInput" maxlength="500" autocomplete="off" placeholder="메시지 입력"><button type="submit">전송</button></form>
      </section>
    </aside>
      <nav class="meet-bar" aria-label="모임 조작">
        <button type="button" id="ctlMic" aria-pressed="false">마이크</button>
        <button type="button" id="ctlCam" aria-pressed="false">카메라</button>
        <button type="button" id="ctlSpeaker" aria-pressed="true">스피커 켜짐</button>
        <button type="button" id="ctlScreen" aria-pressed="false">공유</button>
        <button type="button" id="ctlHand" aria-pressed="false">손들기</button>
        <button type="button" id="ctlPeople" aria-pressed="false">참여자 <b id="peopleCount">0</b><span id="waitingBadge" class="meet-waiting-badge" hidden></span></button>
        <button type="button" id="ctlChat" aria-pressed="false">채팅</button>
        <button type="button" id="ctlInvite">초대 링크</button>
        <button type="button" id="ctlLeave" class="meet-danger">나가기</button>
      </nav>
  </section>
  <dialog id="shareSheet" class="meet-sheet"><form method="dialog"><strong>무엇을 공유할까요?</strong>
    <button type="button" id="shareScreenOpt" class="meet-primary">내 화면 공유</button>
    <button type="button" id="shareImagesOpt">사진·스크린샷 공유</button>
    <button type="button" id="shareCameraOpt">후면 카메라로 보여주기</button>
    <p class="meet-muted" id="shareSheetNote">휴대폰 브라우저는 화면 전체 공유를 지원하지 않습니다. 보여줄 화면을 스크린샷으로 찍어 「사진·스크린샷 공유」로 넘기며 보여 주세요.</p>
    <input type="file" id="shareFiles" accept="image/*" multiple hidden>
    <button value="cancel">닫기</button></form></dialog>
</main>
<script src="/tenant-meet.js?v=${v}" defer></script></body></html>`;
  return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow', 'x-ekodi-route': 'video-meeting', 'permissions-policy': 'camera=(self), microphone=(self), display-capture=(self)' } });
}

// Short, memorable slug for a site's meeting room (/meet/church/ rather than /meet/ekodi-church/).
export function meetSlugFor(tenant) {
  return [tenant.id, tenant.apiTenant, ...(tenant.aliases || [])].filter(v => /^[a-z0-9][a-z0-9-]{0,40}$/.test(v)).sort((a, b) => a.length - b.length)[0] || tenant.id;
}

// /meet/ — 영상모임 안내: every EKODI site's meeting entrance, with live status for signed-in members.
export function meetHubPage(tenants = []) {
  const v = MEET_ASSET_VERSION;
  const cards = tenants.map(t => {
    const slug = meetSlugFor(t);
    return `<a class="meet-site" href="/meet/${esc(slug)}/" data-meet-tenant="${esc(t.apiTenant)}"><span class="meet-mark">${esc(String(t.name || 'E').slice(0, 1))}</span><span class="meet-site-copy"><strong>${esc(t.name)}</strong><small data-meet-status>영상모임 입장</small></span><span class="meet-site-go" aria-hidden="true">→</span></a>`;
  }).join('');
  const body = `<!doctype html><html lang="ko-KR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>EKODI 영상모임</title><meta name="description" content="에코디 사이트별 실시간 영상모임 입구"><meta property="og:title" content="EKODI 영상모임"><meta property="og:description" content="교회·선교회·상인회 등 에코디 영상모임에 참여합니다."><link rel="stylesheet" href="/tenant-meet.css?v=${v}"></head>
<body data-meet-hub="1" data-auth-site="portal" data-meet-path="/meet/">
<header class="meet-header"><a class="meet-brand" href="/"><span class="meet-mark">E</span><span><strong>EKODI</strong><small>영상모임 · VIDEO CHAT</small></span></a><div class="meet-header-actions"><span id="meetHubAccount" class="meet-pill">확인 중</span></div></header>
<main class="meet-shell">
  <section class="meet-card meet-hub">
    <p class="meet-eyebrow">EKODI VIDEO CHAT</p>
    <h1>에코디 <em>영상모임</em></h1>
    <p>서로 얼굴을 보고 이야기하는 실시간 모임입니다. 참여할 곳을 고르세요. 일방향 방송은 각 사이트의 <strong>라이브방송</strong>에서 볼 수 있습니다.</p>
    <div id="meetHubLive" class="meet-hub-live" hidden><strong>지금 진행 중</strong><div id="meetHubLiveList"></div></div>
    <p id="meetHubNote" class="meet-muted"></p>
    <div class="meet-sites">${cards}</div>
  </section>
</main>
<script src="/tenant-meet.js?v=${v}" defer></script></body></html>`;
  return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow', 'x-ekodi-route': 'video-meeting-hub' } });
}
