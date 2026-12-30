// CHANNEL-CENTER-TABS-001 (2026-12-13 소유자 지시) · 사이트별 「채널관리」를 탭 메뉴와 링크 확인으로 한눈에.
// 사이트 관리자 화면과 최고관리자 「사이트별 채널관리」가 같은 부품을 쓴다.
// 입력은 이미 불러온 연결(connections)·게시채널(publishChannels)·게시작업(jobs)뿐이며 토큰·비밀값을 다루지 않는다.
// 아래 함수들은 관리자 스크립트에 toString()으로 주입되므로 바깥 변수에 기대지 않는다.

export const CHANNEL_CENTER_TABS_CSS = `.channel-workbench{grid-template-columns:minmax(0,1fr)!important}.channel-workbench .channel-table-wrap{overflow-x:auto}.cct-panel>*{box-sizing:border-box;max-width:100%}.cct-panel>*+*{margin-top:14px}.cct-panel .design-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))}.cct-panel .design-field{min-width:0;box-sizing:border-box}.cct-panel .design-field select{max-width:100%}.cct-panel .design-field input:not([type=checkbox]){width:100%;min-height:40px;padding:6px 10px;border:1px solid #cfd8cb;border-radius:9px;font:inherit;box-sizing:border-box}
.cct-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px;padding:0 0 10px;border-bottom:1px solid #e4e9e1}
.cct-tabs button{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:6px 12px;border:1px solid #cfd8cb;border-radius:9px;background:#fff;color:#24412f;font-weight:750;font-size:13px;cursor:pointer;word-break:keep-all}
.cct-tabs button[hidden]{display:none}
.cct-tabs button[aria-selected="true"]{background:#24412f;border-color:#24412f;color:#fff}
.cct-tabs .cct-count{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#eef3ea;color:#24412f;font-size:11px}
.cct-tabs button[aria-selected="true"] .cct-count{background:rgba(255,255,255,.22);color:#fff}
.cct-tabs .cct-count.bad{background:#fee4e2;color:#b42318}
.cct-panel[hidden]{display:none!important}.cct-live{display:block;width:100%;height:min(82vh,900px);min-height:560px;border:1px solid #dfe5db;border-radius:14px;background:#fff}
.cct-panel>details{margin:0 0 12px}.cct-panel>details>summary{display:none}
.cct-links{margin:0 0 16px;padding:14px;border:1px solid #dfe5db;border-radius:14px;background:#fff}
.cct-links h2{margin:0 0 4px;font-size:1.05rem}.cct-links>p{margin:0 0 10px;color:#475467;font-size:.88rem}
.cct-links table{width:100%;border-collapse:collapse;font-size:.88rem}.cct-links th,.cct-links td{padding:7px 6px;border-bottom:1px solid #eef1ec;text-align:left;vertical-align:middle}
.cct-links th{color:#475467;font-weight:600;white-space:nowrap}
.cct-check{display:inline-flex;align-items:center;gap:3px;margin:0 6px 2px 0;padding:2px 7px;border-radius:999px;font-size:.76rem;font-weight:700;white-space:nowrap}
.cct-check.ok{background:#dcfae6;color:#067647}.cct-check.no{background:#fee4e2;color:#b42318}.cct-check.na{background:#f2f4f7;color:#667085}
.cct-links a.cct-open{font-weight:700;color:#0b5cab;word-break:break-all}
@media(max-width:720px){.cct-tabs{gap:5px}.cct-tabs button{min-height:40px;padding:6px 9px;flex:1 1 auto;justify-content:center}.cct-links thead{display:none}.cct-links tr{display:block;padding:8px 0;border-bottom:1px solid #eef1ec}.cct-links td{display:block;border:0;padding:3px 0}}`;

// 채널의 공개 주소(사람이 눌러 확인하는 곳). 모르면 빈 값 — 추측해서 만들지 않는다.
export function channelPublicLink(provider, externalId, meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  const direct = [m.channelUrl, m.channel_url, m.publicUrl, m.public_url, m.url, m.profileUrl, m.profile_url].find(v => typeof v === 'string' && /^https:\/\//.test(v));
  if (direct) return direct;
  const id = String(externalId || '').trim();
  const handle = String(m.username || m.handle || '').replace(/^@/, '').trim();
  const safe = value => encodeURIComponent(value);
  switch (String(provider || '').toLowerCase()) {
    case 'youtube': return /^UC[\w-]{20,}$/.test(id) ? `https://www.youtube.com/channel/${safe(id)}` : handle ? `https://www.youtube.com/@${safe(handle)}` : '';
    case 'facebook': case 'meta': return /^\d{5,}$/.test(id) ? `https://www.facebook.com/${safe(id)}` : handle ? `https://www.facebook.com/${safe(handle)}` : '';
    case 'instagram': return handle ? `https://www.instagram.com/${safe(handle)}/` : '';
    case 'threads': return handle ? `https://www.threads.net/@${safe(handle)}` : '';
    case 'naver_blog': case 'naver': return /^[a-z0-9_-]{3,}$/i.test(handle || id) ? `https://blog.naver.com/${safe(handle || id)}` : '';
    case 'tiktok': return handle ? `https://www.tiktok.com/@${safe(handle)}` : '';
    default: return '';
  }
}

// 채널마다 확인 항목: 계정 연결(OAuth) · 게시 원장 · 자동게시 · 최근 7일 실패 없음 · 공개 링크.
// connections가 없으면(최고관리자 모아보기 등) 계정 연결은 '확인 안 함'으로 둔다.
export function channelLinkCheckRows({ connections = null, publishChannels = [], jobs = [], now = Date.now() } = {}) {
  const parse = value => { try { return typeof value === 'string' ? JSON.parse(value || '{}') : (value || {}); } catch { return {}; } };
  const link = channelPublicLink;
  const since = now - 7 * 86400000;
  const LABELS = { youtube:'유튜브', instagram:'인스타그램', facebook:'페이스북', meta:'페이스북', threads:'스레드', naver_blog:'네이버 블로그', naver:'네이버', kakao_channel:'카카오 채널', tiktok:'틱톡', webhook:'웹훅' };
  const knownConnections = Array.isArray(connections);
  const conns = knownConnections ? connections : [];
  const seen = new Set();
  const rows = [];
  const pushRow = (provider, externalId, name, connection, channel) => {
    const key = `${provider}:${externalId}`;
    if (seen.has(key)) return; seen.add(key);
    const config = parse(channel?.config_json ?? channel?.config);
    const meta = { ...parse(connection?.metadata), ...parse(channel?.metadata), ...config };
    const mine = channel ? jobs.filter(job => String(job.channel_id ?? job.channelId) === String(channel.id)) : [];
    const failed7 = mine.filter(job => ['failed','credentials_required'].includes(job.status) && Date.parse(job.updated_at || job.scheduled_at || job.created_at || 0) >= since).length;
    const url = link(provider, externalId, meta);
    const checks = [
      { key:'oauth', label:'계정 연결', state: !knownConnections ? 'na' : connection?.status === 'active' ? 'ok' : 'no' },
      { key:'ledger', label:'게시 원장', state: channel ? (channel.status === 'active' ? 'ok' : 'no') : 'no' },
      { key:'auto', label:'자동게시', state: channel && channel.status === 'active' && config.autoPublishEnabled !== false ? 'ok' : 'no' },
      { key:'failures', label:'7일 실패 없음', state: channel ? (failed7 === 0 ? 'ok' : 'no') : 'na' },
      { key:'link', label:'공개 링크', state: url ? 'ok' : 'no' },
    ];
    rows.push({ provider:String(provider || ''), providerLabel: LABELS[provider] || String(provider || ''), name:String(name || provider || ''), url, failed7, checks, ok: checks.every(c => c.state !== 'no') });
  };
  for (const c of conns) pushRow(String(c.provider || ''), String(c.external_id || ''), c.display_name, c, publishChannels.find(p => String(p.provider) === String(c.provider) && String(p.external_account_id) === String(c.external_id)));
  for (const p of publishChannels) pushRow(String(p.provider || ''), String(p.external_account_id || ''), p.display_name, conns.find(c => String(c.provider) === String(p.provider) && String(c.external_id) === String(p.external_account_id)), p);
  return rows.sort((a, b) => Number(a.ok) - Number(b.ok));
}

export function channelLinkCheckHtml({ rows = [], siteLabel = '', adminHref = '' } = {}) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
  const mark = { ok:['ok','✓'], no:['no','!'], na:['na','–'] };
  const problems = rows.filter(r => !r.ok).length;
  const body = rows.length ? rows.map(r => `<tr data-cct-ok="${r.ok}">
    <td data-label="채널"><strong>${esc(r.providerLabel)}</strong><br><small>${esc(r.name)}</small></td>
    <td data-label="확인">${r.checks.map(c => `<span class="cct-check ${mark[c.state][0]}" title="${esc(c.label)}">${mark[c.state][1]} ${esc(c.label)}</span>`).join('')}</td>
    <td data-label="공개 링크">${r.url ? `<a class="cct-open" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">열기 ↗</a>` : '<small>주소 미확인</small>'}</td></tr>`).join('')
    : '<tr><td colspan="3">연결된 채널이 없습니다.</td></tr>';
  return `<section class="cct-links" aria-label="${esc(siteLabel)} 채널 링크 확인">
    <h2>${esc(siteLabel ? siteLabel + ' · ' : '')}채널 링크 확인</h2>
    <p>채널 ${rows.length}개 · 확인 필요 ${problems}개${adminHref ? ` · <a href="${esc(adminHref)}">이 사이트 채널관리 열기</a>` : ''}. ✓ 정상 · ! 확인 필요 · – 이 화면에서 확인하지 않음</p>
    <table><thead><tr><th>채널</th><th>확인 항목</th><th>공개 링크</th></tr></thead><tbody>${body}</tbody></table></section>`;
}

// 채널센터 화면의 기존 블록을 탭으로 나눈다(블록 자체·저장 동작은 그대로). 탭은 주소 #ch= 와 함께 기억된다.
// CHANNEL-CENTER-UNIFIED-001 (2026-12-24 소유자 지시): 방송 송출까지 한 화면에. 「방송 송출」은 그 사이트 방송 준비실의 송출 탭을 누를 때 연다.
export function mountChannelCenterTabs(workbench, { linkHtml = '', problems = 0, liveSrc = '' } = {}) {
  if (!workbench || workbench.querySelector('.cct-tabs')) return;
  const TABS = [
    ['overview', '채널 계정', ['#channel-connect-guide', '.csb', '#channel-account-section', '#channel-overview']],
    ['live', '방송 송출', []],
    ['settings', '자동게시', ['#channel-autopost', '#channel-policy', '#channel-ai', '#channel-connections']],
    ['jobs', '게시 기록', ['#channel-published', '#channel-jobs']],
    ['links', '링크 확인', []],
    ['growth', '검색·홍보', ['#tenantAutoOverview']],
  ];
  const nav = document.createElement('div');
  nav.className = 'cct-tabs'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', '채널관리 메뉴');
  const panels = new Map();
  const claimed = new Set();
  for (const [id, label, selectors] of TABS) {
    const panel = document.createElement('div');
    panel.className = 'cct-panel'; panel.dataset.cctPanel = id; panel.setAttribute('role', 'tabpanel'); panel.hidden = true;
    for (const selector of selectors) {
      for (const node of workbench.querySelectorAll(selector)) {
        if (claimed.has(node) || [...claimed].some(c => c.contains(node))) continue;
        claimed.add(node);
        if (node.tagName === 'DETAILS') node.open = true;
        panel.append(node);
      }
    }
    if (id === 'links' && linkHtml) panel.insertAdjacentHTML('beforeend', linkHtml);
    if (id === 'live' && liveSrc) panel.insertAdjacentHTML('beforeend', '<iframe class="cct-live" title="방송 송출 채널 설정" allow="camera; microphone; display-capture; fullscreen"></iframe>');
    if (!panel.childElementCount) continue;
    panels.set(id, panel);
    const button = document.createElement('button');
    button.type = 'button'; button.setAttribute('role', 'tab'); button.dataset.cctTab = id;
    button.textContent = label;
    // CHANNEL-TABS-SPLIT-001 (2026-12-27 소유자 지시): 송출은 「방송설정」의 송출 탭 하나로. 버튼은 숨기고 다른 메뉴가 이 칸을 열 수 있게만 남긴다.
    if (id === 'live') button.hidden = true;
    if (id === 'links') { const count = document.createElement('span'); count.className = 'cct-count' + (problems ? ' bad' : ''); count.textContent = String(problems); button.append(count); }
    nav.append(button);
  }
  // 나머지(안내 문구·빈 컨테이너)는 첫 탭 위에 그대로 둔다.
  workbench.prepend(nav);
  let anchor = nav;
  for (const panel of panels.values()) { anchor.after(panel); anchor = panel; }
  for (const leftover of workbench.querySelectorAll('.channel-main-grid')) if (!leftover.querySelector('*:not(.channel-main-column)') && !leftover.textContent.trim()) leftover.remove();
  // 별도 메뉴로 나간 칸은 「마지막에 본 탭」으로 기억하지 않는다(채널관리를 열면 채널관리가 보이게).
  const SEPARATE = new Set(['live', 'growth']);
  const select = (id, remember) => {
    if (!panels.has(id)) id = panels.keys().next().value; // 예전 주소 #ch=connect 는 첫 탭(채널 계정)으로.
    const live = id === 'live' ? panels.get('live')?.querySelector('iframe') : null;
    if (live && !live.getAttribute('src')) live.src = liveSrc;
    for (const [key, panel] of panels) panel.hidden = key !== id;
    for (const button of nav.querySelectorAll('[data-cct-tab]')) {
      const on = button.dataset.cctTab === id;
      button.setAttribute('aria-selected', String(on)); button.tabIndex = on ? 0 : -1;
    }
    if (!remember || SEPARATE.has(id)) return;
    try { sessionStorage.setItem('ekodi-channel-center-tab', id); } catch {}
    try { if (history.replaceState) history.replaceState(history.state, '', `${location.pathname}${location.search}#ch=${id}`); } catch {}
  };
  nav.addEventListener('click', event => { const button = event.target.closest('[data-cct-tab]'); if (button) select(button.dataset.cctTab, true); });
  nav.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    const buttons = [...nav.querySelectorAll('[data-cct-tab]:not([hidden])')], index = buttons.indexOf(document.activeElement);
    if (index < 0) return;
    const next = buttons[(index + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length];
    next.focus(); select(next.dataset.cctTab, true);
  });
  let initial = (location.hash.match(/^#ch=([a-z]+)/) || [])[1];
  if (!initial) { try { initial = sessionStorage.getItem('ekodi-channel-center-tab') || ''; } catch { initial = ''; } if (SEPARATE.has(initial)) initial = ''; }
  select(initial || 'overview', false);
}
