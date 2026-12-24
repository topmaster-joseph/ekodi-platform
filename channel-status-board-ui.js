// CHANNEL-STATUS-BOARD-010 · 채널별 자동화 현황판(사이트 관리자·최고관리자 공용).
// 입력은 이미 불러온 게시채널(publishChannels)·게시작업(jobs)뿐이며 토큰·계정 비밀값을 다루지 않는다.
export const CHANNEL_STATUS_BOARD_CSS = `.csb{margin:0 0 18px;padding:16px;border:1px solid #dfe5db;border-radius:14px;background:#fff}
.csb h2{margin:0 0 4px;font-size:1.1rem}.csb>p{margin:0 0 12px;color:#475467;font-size:.9rem}
.csb table{width:100%;border-collapse:collapse;font-size:.9rem}.csb th,.csb td{padding:8px 6px;border-bottom:1px solid #eef1ec;text-align:left;vertical-align:middle}
.csb th{color:#475467;font-weight:600;white-space:nowrap}.csb .csb-state{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.8rem;font-weight:700}
.csb .on{background:#dcfae6;color:#067647}.csb .off{background:#f2f4f7;color:#475467}.csb .warn{background:#fef0c7;color:#93370d}.csb .bad{background:#fee4e2;color:#b42318}
.csb button{padding:6px 12px;border-radius:9px;border:1px solid #c9d1c5;background:#f6f8f4;font-weight:700;cursor:pointer;min-height:36px}.csb .csb-actions{display:flex;flex-wrap:wrap;gap:6px}.csb .csb-delete{color:#b42318;border-color:#f0c4bf;background:#fff}
.csb .csb-edit-row>td{padding:10px;background:#f6f8f4;border-radius:10px}.csb .csb-edit-row>td::before{content:none}.csb .csb-form{display:grid;gap:8px;max-width:520px}.csb .csb-form label{display:grid;gap:3px;font-size:.85rem;font-weight:700}.csb .csb-form input{min-height:40px;padding:6px 10px;border:1px solid #c9d1c5;border-radius:9px;font:inherit;width:100%;box-sizing:border-box}.csb .csb-form [role=status]{margin:0;color:#b42318;font-size:.85rem}
.csb td{overflow-wrap:anywhere}.csb button[data-csb-on="true"]{background:#2f6f3e;color:#fff;border-color:#2f6f3e}
@media(max-width:720px){.csb,.csb table,.csb tbody{display:block;box-sizing:border-box}.csb thead{display:none}.csb tr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 10px;padding:12px 0;border-bottom:1px solid #eef1ec}.csb td{display:flex;align-items:center;gap:6px;border:0;padding:0}.csb td::before{content:attr(data-label);color:#475467;font-size:.82rem}.csb td:nth-child(1),.csb td:nth-child(2),.csb td:nth-child(6),.csb td:nth-child(7){grid-column:1/-1}.csb td:nth-child(1)::before,.csb td:nth-child(2)::before,.csb td:nth-child(7)::before{content:none}.csb td:nth-child(1) br{display:none}.csb .csb-actions{width:100%;padding-top:4px}.csb .csb-edit-row>td{display:block;grid-column:1/-1;padding:10px}.csb button{min-height:42px}}`;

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
      autoOn, source:String(config.autoPublishSource || ''), maxPostsPerDay:Number(config.maxPostsPerDay || 0), published, failed, pending, lastPublished, state, publicUrl:String(config.publicUrl || '') };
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
    <td data-label="관리">${!editable ? '-' : `<span class="csb-actions">${r.state === 'reconnect' ? '<small>채널 다시 연결</small>' : `<button type="button" data-csb-toggle="${r.id}" data-csb-site="${esc(siteKey)}" data-csb-on="${r.autoOn}">자동게시 ${r.autoOn ? '끄기' : '켜기'}</button>`}<button type="button" data-csb-edit="${r.id}" data-csb-site="${esc(siteKey)}" data-csb-name="${esc(r.name)}" data-csb-url="${esc(r.publicUrl)}">수정</button><button type="button" class="csb-delete" data-csb-delete="${r.id}" data-csb-site="${esc(siteKey)}" data-csb-name="${esc((PROVIDER_LABELS[r.provider] || r.provider) + ' ' + r.name)}">삭제</button></span>`}</td></tr>`).join('')
    : `<tr><td colspan="7">연결된 채널이 없습니다. 아래에서 채널 계정을 추가해 주세요.</td></tr>`;
  const on = rows.filter(r => r.autoOn).length;
  return `<section class="csb" data-csb-site="${esc(siteKey)}" aria-label="${esc(siteLabel)} 채널별 자동화 현황판">
    <h2>${esc(siteLabel ? `${siteLabel} · ` : '')}채널별 자동화 현황판</h2>
    <p>채널 ${rows.length}개 중 자동게시 켜짐 ${on}개 · 최근 7일 게시 ${rows.reduce((n, r) => n + r.published, 0)}건, 실패 ${rows.reduce((n, r) => n + r.failed, 0)}건</p>
    <table><thead><tr><th>채널</th><th>상태</th><th>7일 게시</th><th>7일 실패</th><th>대기</th><th>마지막 게시</th><th>관리</th></tr></thead><tbody>${body}</tbody></table></section>`;
}

// 버튼 → PUT /v1/channels/:id/settings (켜기/끄기). 관리자가 바꾼 값은 autoPublishSource=manual로 남아 자동 켜기에서 존중된다.
// 수정 → PUT /v1/channels/:id (표시 이름·공개 주소), 삭제 → DELETE /v1/channels/:id. 삭제는 한 번 더 확인한다.
export function bindChannelStatusBoard(root, { api, onChanged, onDeleted } = {}) {
  if (!root || typeof api !== 'function') return;
  const explain = error => ({ CHANNEL_NAME_REQUIRED:'이름을 입력해 주세요.', CHANNEL_PUBLIC_URL_INVALID:'공개 주소는 https:// 로 시작해야 합니다.', CHANNEL_NOT_FOUND:'이미 삭제된 채널입니다. 새로고침해 주세요.', SUBJECT_READ_ONLY:'이 사이트의 채널을 바꿀 권한이 없습니다.', SUBJECT_FORBIDDEN:'이 사이트의 채널을 관리할 권한이 없습니다.' })[String(error?.message || error)] || '저장하지 못했습니다. 다시 시도해 주세요.';
  root.querySelectorAll('[data-csb-edit]').forEach(button => {
    button.onclick = () => {
      const row = button.closest('tr'), open = row.nextElementSibling;
      if (open?.classList.contains('csb-edit-row')) { open.remove(); return; }
      const line = document.createElement('tr'); line.className = 'csb-edit-row';
      line.innerHTML = '<td colspan="7"><form class="csb-form"><label>표시 이름<input name="displayName" required maxlength="120"></label><label>채널 공개 주소 (선택)<input name="publicUrl" type="url" inputmode="url" maxlength="2048" placeholder="https://"></label><p role="status"></p><span class="csb-actions"><button type="submit">저장</button><button type="button" data-csb-cancel>취소</button></span></form></td>';
      const form = line.querySelector('form'), note = line.querySelector('[role=status]');
      form.elements.displayName.value = button.dataset.csbName || ''; form.elements.publicUrl.value = button.dataset.csbUrl || '';
      line.querySelector('[data-csb-cancel]').onclick = () => line.remove();
      form.onsubmit = async event => {
        event.preventDefault(); const save = form.querySelector('[type=submit]'); save.disabled = true; note.textContent = '';
        try { await api(button.dataset.csbSite || '', `/v1/channels/${encodeURIComponent(button.dataset.csbEdit)}`, {method:'PUT',body:JSON.stringify({displayName:form.elements.displayName.value.trim(),publicUrl:form.elements.publicUrl.value.trim()})}); if (onChanged) await onChanged(); }
        catch (error) { save.disabled = false; note.textContent = explain(error); }
      };
      row.after(line); form.elements.displayName.focus();
    };
  });
  root.querySelectorAll('[data-csb-delete]').forEach(button => {
    button.onclick = async () => {
      if (!window.confirm(`「${button.dataset.csbName}」을(를) 이 사이트에서 삭제할까요?\n\n· 예약된 게시가 취소되고 저장된 로그인 연결이 지워집니다.\n· 이미 올린 게시물과 외부 채널은 그대로 남습니다.\n· 다시 쓰려면 채널을 새로 연결해야 합니다.`)) return;
      button.disabled = true; button.textContent = '삭제 중…';
      try { await api(button.dataset.csbSite || '', `/v1/channels/${encodeURIComponent(button.dataset.csbDelete)}`, {method:'DELETE'}); if (onDeleted) await onDeleted(button.dataset.csbDelete); if (onChanged) await onChanged(); }
      catch (error) { button.disabled = false; button.textContent = '삭제'; window.alert(explain(error)); }
    };
  });
  root.querySelectorAll('[data-csb-toggle]').forEach(button => {
    button.onclick = async () => {
      const turnOn = button.dataset.csbOn !== 'true';
      button.disabled = true; button.textContent = '저장 중…';
      try { await api(button.dataset.csbSite || '', `/v1/channels/${encodeURIComponent(button.dataset.csbToggle)}/settings`, {method:'PUT',body:JSON.stringify({autoPublishEnabled:turnOn})}); if (onChanged) await onChanged(); }
      catch (error) { button.disabled = false; button.textContent = '다시 시도'; button.title = String(error?.message || error); }
    };
  });
}
