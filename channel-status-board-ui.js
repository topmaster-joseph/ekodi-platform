// CHANNEL-STATUS-BOARD-010 · 채널별 자동화 현황판(사이트 관리자·최고관리자 공용).
// 입력은 이미 불러온 게시채널(publishChannels)·게시작업(jobs)뿐이며 토큰·계정 비밀값을 다루지 않는다.
export const CHANNEL_STATUS_BOARD_CSS = `.csb{margin:0 0 18px;padding:16px;border:1px solid #dfe5db;border-radius:14px;background:#fff}
.csb h2{margin:0 0 4px;font-size:1.1rem}.csb>p{margin:0 0 12px;color:#475467;font-size:.9rem}
.csb table{width:100%;border-collapse:collapse;font-size:.9rem}.csb th,.csb td{padding:8px 6px;border-bottom:1px solid #eef1ec;text-align:left;vertical-align:middle}
.csb th{color:#475467;font-weight:600;white-space:nowrap}.csb .csb-state{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.8rem;font-weight:700}
.csb .on{background:#dcfae6;color:#067647}.csb .off{background:#f2f4f7;color:#475467}.csb .warn{background:#fef0c7;color:#93370d}.csb .bad{background:#fee4e2;color:#b42318}
.csb button{padding:6px 12px;border-radius:9px;border:1px solid #c9d1c5;background:#f6f8f4;font-weight:700;cursor:pointer}.csb button[data-csb-on="true"]{background:#2f6f3e;color:#fff;border-color:#2f6f3e}
@media(max-width:720px){.csb thead{display:none}.csb tr{display:block;padding:8px 0;border-bottom:1px solid #eef1ec}.csb td{display:flex;justify-content:space-between;border:0;padding:4px 0}.csb td::before{content:attr(data-label);color:#475467}}`;

// 아래 함수들은 관리자 스크립트에 toString()으로 주입되므로 바깥 변수에 기대지 않는다.
export function channelStatusRows({ publishChannels = [], jobs = [], now = Date.now() } = {}) {
  const parse = value => { try { return typeof value === 'string' ? JSON.parse(value || '{}') : (value || {}); } catch { return {}; } };
  const since = now - 7 * 86400000;
  return publishChannels.map(channel => {
    const config = parse(channel.config_json ?? channel.config);
    const mine = jobs.filter(job => String(job.channel_id ?? job.channelId) === String(channel.id));
    const recent = mine.filter(job => Date.parse(job.published_at || job.updated_at || job.scheduled_at || job.created_at || 0) >= since);
    const published = recent.filter(job => job.status === 'published').length;
    const failed = recent.filter(job => ['failed','credentials_required'].includes(job.status)).length;
    const pending = mine.filter(job => ['scheduled','queued','publishing','retrying'].includes(job.status)).length;
    const lastPublished = mine.filter(job => job.published_at).map(job => job.published_at).sort().pop() || null;
    const autoOn = channel.status === 'active' && config.autoPublishEnabled !== false;
    let state = autoOn ? 'on' : 'off';
    if (channel.status === 'credentials_required' || channel.status === 'revoked') state = 'reconnect';
    else if (failed > 0 && published === 0) state = 'failing';
    return { id:Number(channel.id), provider:String(channel.provider || ''), name:String(channel.display_name || channel.provider || ''), status:String(channel.status || ''),
      autoOn, source:String(config.autoPublishSource || ''), maxPostsPerDay:Number(config.maxPostsPerDay || 0), published, failed, pending, lastPublished, state };
  }).sort((a, b) => ({failing:0,reconnect:1,off:2,on:3})[a.state] - ({failing:0,reconnect:1,off:2,on:3})[b.state]);
}

export function channelStatusBoardHtml({ rows = [], siteLabel = '', editable = true, siteKey = '' } = {}) {
  const PROVIDER_LABELS = {youtube:'유튜브',instagram:'인스타그램',facebook:'페이스북',threads:'스레드',meta:'페이스북',naver:'네이버',kakao:'카카오',webhook:'웹훅'};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
  const fmt = value => { if (!value) return '-'; const d = new Date(value); return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}); };
  const label = { on:['on','자동게시 켜짐'], off:['off','꺼짐'], reconnect:['warn','다시 연결 필요'], failing:['bad','최근 실패'] };
  const body = rows.length ? rows.map(r => `<tr>
    <td data-label="채널"><strong>${esc(PROVIDER_LABELS[r.provider] || r.provider)}</strong><br><small>${esc(r.name)}</small></td>
    <td data-label="상태"><span class="csb-state ${label[r.state][0]}">${label[r.state][1]}</span></td>
    <td data-label="7일 게시">${r.published}</td><td data-label="7일 실패">${r.failed}</td><td data-label="대기">${r.pending}</td>
    <td data-label="마지막 게시">${esc(fmt(r.lastPublished))}</td>
    <td data-label="관리">${editable && r.state !== 'reconnect' ? `<button type="button" data-csb-toggle="${r.id}" data-csb-site="${esc(siteKey)}" data-csb-on="${r.autoOn}">${r.autoOn ? '끄기' : '켜기'}</button>` : r.state === 'reconnect' ? '<small>채널 다시 연결</small>' : '-'}</td></tr>`).join('')
    : `<tr><td colspan="7">연결된 게시 채널이 없습니다. 채널을 연결하면 자동게시가 바로 시작됩니다.</td></tr>`;
  const on = rows.filter(r => r.autoOn).length;
  return `<section class="csb" data-csb-site="${esc(siteKey)}" aria-label="${esc(siteLabel)} 채널별 자동화 현황판">
    <h2>${esc(siteLabel ? `${siteLabel} · ` : '')}채널별 자동화 현황판</h2>
    <p>채널 ${rows.length}개 중 자동게시 켜짐 ${on}개 · 최근 7일 게시 ${rows.reduce((n, r) => n + r.published, 0)}건, 실패 ${rows.reduce((n, r) => n + r.failed, 0)}건</p>
    <table><thead><tr><th>채널</th><th>상태</th><th>7일 게시</th><th>7일 실패</th><th>대기</th><th>마지막 게시</th><th>관리</th></tr></thead><tbody>${body}</tbody></table></section>`;
}

// 버튼 → PUT /v1/channels/:id/settings (켜기/끄기). 관리자가 바꾼 값은 autoPublishSource=manual로 남아 자동 켜기에서 존중된다.
export function bindChannelStatusBoard(root, { api, onChanged } = {}) {
  if (!root || typeof api !== 'function') return;
  root.querySelectorAll('[data-csb-toggle]').forEach(button => {
    button.onclick = async () => {
      const turnOn = button.dataset.csbOn !== 'true';
      button.disabled = true; button.textContent = '저장 중…';
      try { await api(button.dataset.csbSite || '', `/v1/channels/${encodeURIComponent(button.dataset.csbToggle)}/settings`, {method:'PUT',body:JSON.stringify({autoPublishEnabled:turnOn})}); if (onChanged) await onChanged(); }
      catch (error) { button.disabled = false; button.textContent = '다시 시도'; button.title = String(error?.message || error); }
    };
  });
}
