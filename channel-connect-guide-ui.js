// CHANNEL-CONNECT-GUIDE-001 (2026-12-26 소유자 지시): 채널 연결에 필요한 정보는 화면이 모으고, 모자란 것만 요청한 뒤 자동으로 연결·설정한다.
// - 자동 연결(YouTube · Facebook/Instagram · Threads): 계정 이름·채널 ID를 적지 않는다. 공식 로그인에서 고른 채널을 서버가 읽어 등록한다.
// - 주소만 받는 채널(네이버 블로그 · 카카오톡 채널): 공개 주소 하나로 계정을 등록한다(공식 API상 게시는 직접).
// 비밀번호·토큰은 받지도 보여 주지도 않는다. 아래 함수들은 관리자 스크립트에 toString()으로 주입되므로 바깥 변수에 기대지 않는다.
export const CHANNEL_CONNECT_GUIDE_CSS = `.ccg{display:grid;gap:10px;padding:14px;border:1px solid #cfd8cb;border-radius:14px;background:#fff}.ccg h2{margin:0;font-size:1.05rem}.ccg p{margin:0;color:#475467;font-size:.88rem;word-break:keep-all}.ccg-list{display:grid;gap:8px;margin:0;padding:0;list-style:none}.ccg-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;align-items:center;padding:10px 12px;border:1px solid #e4e9e1;border-radius:12px}.ccg-row.next{border-color:#24412f;background:#f6faf4}.ccg-head{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center}.ccg-tag{padding:2px 9px;border-radius:999px;font-size:.76rem;font-weight:700;background:#fff3d6;color:#7a4b00}.ccg-tag.ok{background:#dcfae6;color:#067647}.ccg-tag.bad{background:#fee4e2;color:#b42318}.ccg-tag.na{background:#f2f4f7;color:#667085}.ccg-row p.bad{color:#b42318}.ccg-act{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}.ccg-form{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}.ccg-form input{flex:1 1 220px;min-width:0}.ccg-status:empty{display:none}.ccg .button{justify-content:center;text-align:center}.ccg-form input{min-height:36px;padding:6px 10px;border:1px solid #cfd8cb;border-radius:9px;font:inherit}.ccg+.csb{margin-top:14px}@media(max-width:560px){.ccg{padding:10px}.ccg-row{grid-template-columns:minmax(0,1fr)}.ccg-act{justify-content:stretch}.ccg-act .button{flex:1}}`;

// 연결 실패 사유를 다음에 할 일로 바꾼다. 모르는 사유는 지어내지 않고 원문을 보여 준다.
export function channelConnectReason(reason) {
  const text = String(reason || '').trim();
  if (!text) return '';
  const known = [
    [/access_denied|user.?denied|permissions error/i, '승인 화면에서 취소되었습니다. 다시 눌러 끝까지 승인해 주세요.'],
    [/YOUTUBE_CHANNEL_NOT_FOUND/, '고른 Google 계정에 YouTube 채널이 없습니다. 채널이 있는 계정(브랜드 채널 포함)을 골라 주세요.'],
    [/YOUTUBE_TARGET_ACCOUNT_MISMATCH/, '등록해 둔 이메일과 다른 계정이 선택되었습니다. 「연결」을 다시 눌러 원하는 채널을 골라 주세요.'],
    [/REFRESH_TOKEN_MISSING/, '계속 게시할 권한을 받지 못했습니다. 「연결」을 다시 눌러 모든 권한에 동의해 주세요.'],
    [/YOUTUBE_DATA_API_DISABLED/, '에코디 Google 앱의 YouTube API가 꺼져 있습니다. 최고관리자 확인이 필요합니다.'],
    [/META_PUBLISH_RESOURCE_NOT_FOUND|페이지를 찾지 못했습니다/, '게시할 Facebook 페이지가 선택되지 않았습니다. 승인 화면의 「기존 설정 편집」에서 관리하는 페이지와 Instagram 계정을 모두 골라 주세요. 이 사이트에 연결할 페이지는 다음 화면에서 고릅니다.'],
    [/client secret|INVALID_CLIENT|APP_NOT_CONFIGURED/i, '에코디 서버의 앱 설정 문제입니다. 최고관리자 확인이 필요합니다.'],
    [/connection_revoked/, '연결이 해제된 상태입니다. 「다시 연결」을 눌러 주세요.'],
    [/expired|invalid_grant|RECONNECT/i, '승인이 만료되었습니다. 「다시 연결」을 눌러 주세요.'],
  ];
  const hit = known.find(([pattern]) => pattern.test(text));
  return hit ? hit[1] : '최근 오류: ' + text.slice(0, 160);
}

// 공개 주소에서 계정 식별자만 뽑는다. 알아볼 수 없으면 빈 값(추측하지 않는다).
export function channelIdFromAddress(id, value) {
  const raw = String(value || '').trim();
  let url; try { url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return ''; }
  const host = url.hostname.toLowerCase(), first = url.pathname.split('/').filter(Boolean)[0] || '';
  if (id === 'naver_blog') {
    if (!['blog.naver.com', 'm.blog.naver.com'].includes(host)) return '';
    const blogId = /^PostList|^PostView/i.test(first) ? url.searchParams.get('blogId') || '' : first;
    return /^[a-z0-9_-]{3,40}$/i.test(blogId) ? blogId : '';
  }
  if (id === 'kakao_channel') return ['pf.kakao.com'].includes(host) && /^_[a-z0-9]{3,20}$/i.test(first) ? first : '';
  return '';
}

export function channelConnectGuideModel({ platform = {}, connections = [], accounts = [], publishChannels = [], oauthNotice = null, expected = null } = {}) {
  const reasonOf = channelConnectReason;
  const auto = [
    { id: 'youtube', start: 'youtube', label: 'YouTube', providers: ['youtube'], key: 'youtubeConfigured', need: 'Google 로그인 후 게시할 채널 선택' },
    { id: 'meta', start: 'facebook', label: 'Facebook · Instagram', providers: ['facebook', 'instagram'], key: 'metaConfigured', need: 'Facebook에서 관리하는 페이지를 모두 승인한 뒤, 다음 화면에서 이 사이트의 페이지만 선택' },
    { id: 'threads', start: 'threads', label: 'Threads', providers: ['threads'], key: 'threadsConfigured', need: 'Threads 로그인 후 승인' },
  ];
  const names = { youtube: 'YouTube', facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads' };
  const autoItems = auto.map((item) => {
    const mine = connections.filter((c) => item.providers.includes(String(c.provider)));
    const live = mine.filter((c) => c.status === 'active');
    const missing = item.providers.filter((p) => !live.some((c) => String(c.provider) === p));
    const found = live.map((c) => {
      const channel = publishChannels.find((p) => String(p.provider) === String(c.provider) && String(p.external_account_id) === String(c.external_id));
      const on = Boolean(channel && channel.status === 'active' && channel.config?.autoPublishEnabled !== false);
      return `${names[c.provider] || c.provider} ${c.display_name || c.external_id || ''} · 자동게시 ${on ? '켜짐' : '꺼짐'}`.trim();
    });
    const notice = oauthNotice?.status === 'error' && oauthNotice.provider === item.id ? oauthNotice.reason || 'access_denied' : '';
    const stale = mine.find((c) => c.status !== 'active');
    const registered = accounts.find((a) => item.providers.includes(String(a.channel)) && a.lastError);
    const error = live.length ? notice : notice || stale?.last_error || registered?.lastError || '';
    // 이 사이트의 채널을 이미 알면 무엇을 고를지 알려 주고, 다른 채널만 연결돼 있으면 맞는 채널을 요청한다.
    const wanted = item.id === 'youtube' && expected ? `${expected.name} ${expected.handle}`.trim() : '';
    const base = { id: item.id, start: item.start, label: item.label, kind: 'auto', found, need: '', problem: reasonOf(error) };
    if (wanted && live.length && !live.some((c) => String(c.external_id) === expected.id)) return { ...base, state: 'partial', need: `맞는 채널: ${wanted}`, problem: base.problem || '이 사이트의 채널이 아닌 다른 채널이 연결되어 있습니다.' };
    if (live.length && !missing.length) return { ...base, state: 'done', problem: notice ? base.problem : '' };
    if (platform[item.key] !== true) return { ...base, state: 'platform', need: '에코디 앱 설정(최고관리자)' };
    if (live.length) return { ...base, state: 'partial', need: `${missing.map((p) => names[p]).join(', ')} 계정을 같은 승인 화면에서 함께 선택` };
    return { ...base, state: stale ? 'again' : 'ready', need: wanted ? `Google 로그인 후 ${wanted} 채널 선택` : item.need };
  });
  const manual = [
    { id: 'naver_blog', label: '네이버 블로그', example: 'https://blog.naver.com/아이디' },
    { id: 'kakao_channel', label: '카카오톡 채널', example: 'https://pf.kakao.com/_채널' },
  ].map((item) => {
    const account = accounts.find((a) => a.channel === item.id && a.status !== 'revoked');
    return { id: item.id, label: item.label, kind: 'address', example: item.example, state: account ? 'done' : 'address',
      found: account ? [`${account.displayName || account.providerAccountId || ''} · 게시는 직접`] : [], need: account ? '' : '공개 주소', problem: '' };
  });
  const next = autoItems.find((i) => ['ready', 'again', 'partial'].includes(i.state));
  return { items: [...autoItems, ...manual], next: next?.id || '' };
}

export function channelConnectGuideHtml(model, { message = '' } = {}) {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const TAG = { done: ['완료', 'ok'], partial: ['일부 연결', ''], ready: ['연결 필요', ''], again: ['다시 연결 필요', 'bad'], platform: ['설정 필요', 'na'], address: ['주소 필요', ''] };
  const rows = model.items.map((i) => {
    const [label, tone] = TAG[i.state];
    const button = i.kind === 'auto' && i.state !== 'platform' ? `<button type="button" class="button ${i.id === model.next ? 'primary' : ''}" data-ccg-connect="${esc(i.start)}">${i.state === 'done' ? '채널 추가' : i.state === 'again' ? '다시 연결' : i.state === 'partial' ? (i.id === 'youtube' ? '맞는 채널 연결' : '빠진 계정 연결') : '연결'}</button>` : '';
    const form = i.state === 'address' ? `<form class="ccg-form" data-ccg-address="${esc(i.id)}"><input name="address" type="text" inputmode="url" required maxlength="240" aria-label="${esc(i.label)} 공개 주소" placeholder="${esc(i.example)}"><button class="button" type="submit">등록</button></form>` : '';
    return `<li class="ccg-row ${i.id === model.next ? 'next' : ''}" data-ccg="${esc(i.id)}" data-state="${i.state}"><div><div class="ccg-head"><strong>${esc(i.label)}</strong><span class="ccg-tag ${tone}">${label}</span></div>${i.found.map((f) => `<p>${esc(f)}</p>`).join('')}${i.need ? `<p>필요: ${esc(i.need)}</p>` : ''}${i.problem ? `<p class="bad">${esc(i.problem)}</p>` : ''}</div><div class="ccg-act">${button}</div>${form}</li>`;
  }).join('');
  const waiting = model.items.filter((i) => i.state !== 'done' && i.state !== 'platform');
  return `<section id="channel-connect-guide" class="ccg" aria-label="채널 연결"><h2>채널 연결</h2><p class="ccg-status" data-ccg-status role="status" aria-live="polite">${esc(message)}</p><ul class="ccg-list">${rows}</ul>${waiting.length ? '<div class="ccg-act"><button type="button" class="button" data-ccg-request>담당자에게 보낼 요청문 복사</button></div>' : ''}</section>`;
}

export function channelConnectRequestText(model, { siteLabel = '', href = '' } = {}) {
  const open = model.items.filter((i) => i.state !== 'done' && i.state !== 'platform');
  return [`[${siteLabel}] 채널 연결 요청`, '아래 채널의 관리자께서 연결해 주세요. 비밀번호는 보내지 마시고, 공식 로그인 화면에서만 입력해 주세요.', '',
    ...open.map((i) => `- ${i.label}: ${i.kind === 'address' ? `공개 주소(${i.example})` : i.need}`), '', `연결 화면(사이트 관리자 로그인 필요): ${href}`].join('\n');
}

// connect(provider): 공식 로그인 시작, register(id, accountId, address): 주소 채널 등록, refresh(): 다시 읽기.
export function bindChannelConnectGuide(root, { model, connect, register, refresh, siteLabel = '', href = '' } = {}) {
  if (!root) return;
  const status = root.querySelector('[data-ccg-status]');
  const say = (text) => { if (status) status.textContent = text; };
  root.addEventListener('click', async (event) => {
    const start = event.target.closest('[data-ccg-connect]');
    if (start) {
      start.disabled = true; say('공식 로그인 창을 엽니다. 승인이 끝나면 이 화면이 자동으로 바뀝니다.');
      try { await connect(start.dataset.ccgConnect); } catch (error) { say(channelConnectReason(error?.message) || '연결을 시작하지 못했습니다.'); } finally { start.disabled = false; }
      return;
    }
    if (event.target.closest('[data-ccg-request]')) {
      const text = channelConnectRequestText(model, { siteLabel, href });
      try { await navigator.clipboard.writeText(text); say('요청문을 복사했습니다. 담당자에게 붙여 넣어 보내 주세요.'); } catch { window.prompt('아래 요청문을 복사해 주세요.', text); }
    }
  });
  root.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-ccg-address]'); if (!form) return;
    event.preventDefault();
    const id = form.dataset.ccgAddress, address = String(new FormData(form).get('address') || ''), accountId = channelIdFromAddress(id, address);
    if (!accountId) { say('주소를 알아볼 수 없습니다. 예: ' + (model.items.find((i) => i.id === id)?.example || '')); return; }
    const button = form.querySelector('button'); button.disabled = true; say('등록하는 중…');
    try { await register(id, accountId); await refresh(); } catch (error) { button.disabled = false; say('등록하지 못했습니다. ' + String(error?.message || '')); }
  });
}
