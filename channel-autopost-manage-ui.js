// SITE-AUTOPOST-MANAGE-001: 「채널관리 › 자동게시」의 게시 예정 콘텐츠 검토·수정·보류·삭제 목록.
// DEVOTION-SHORTS-WEEK-001 (2026-12-30 소유자 지시): 게시된 것은 「게시 기록」 탭으로, 예정은 날짜순 한 줄 목록(누르면 펼침)으로, 일주일치를 미리.
// 아래 함수들은 관리자 스크립트에 toString()으로 주입되므로 바깥 변수에 기대지 않는다.
export const AUTOPOST_MANAGE_CSS = `.apm{display:grid;gap:8px;min-width:0}.apm h2{margin:0;font-size:1.05rem}.apm-note{margin:0;color:#475467;font-size:.88rem;word-break:keep-all}.apm-note:empty{display:none}.apm-list{display:grid;border-top:1px solid #e4e9e1}.apm-item{min-width:0;border-bottom:1px solid #e4e9e1;background:#fff}.apm-item>summary,.apm-item>.apm-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:4px 10px;min-height:44px;padding:8px 4px;box-sizing:border-box;list-style:none}.apm-item>summary{cursor:pointer}.apm-item>summary::-webkit-details-marker{display:none}.apm-item>summary:focus-visible{outline:2px solid #24412f;outline-offset:-2px}.apm-item[open]>summary{background:#f4f7f2}.apm-day{color:#24412f;font-size:.86rem;font-weight:700;white-space:nowrap}.apm-title{min-width:0;font-size:.92rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.apm-item[open] .apm-title{white-space:normal;overflow-wrap:anywhere}.apm-none .apm-title{color:#7a4b00}.apm-tag{padding:2px 8px;border-radius:999px;background:#eef3ea;color:#24412f;font-size:.76rem;font-weight:700;white-space:nowrap}.apm-tag.hold{background:#fff4d6;color:#7a4b00}.apm-tag.bad{background:#fee4e2;color:#b42318}.apm-body{display:grid;gap:10px;padding:4px 4px 14px}.apm-caption{margin:0;color:#344054;font-size:.88rem;white-space:pre-line;overflow-wrap:anywhere}.apm-actions{display:flex;flex-wrap:wrap;gap:6px}.apm-item form{display:grid;gap:8px}.apm-item form .button{justify-self:start}.apm-item label{display:grid;gap:4px;font-size:.85rem;font-weight:700}.apm-item input,.apm-item textarea{width:100%;box-sizing:border-box;padding:9px;border:1px solid #cfd8cb;border-radius:8px;font:inherit;font-weight:400}.apm-item textarea{min-height:160px;resize:vertical}
@media(max-width:700px){.layout main:has(.apm),.panel.channel-shell-panel:has(.apm){padding-left:4px!important;padding-right:4px!important}.channel-detail-section.apm{padding:10px 8px!important}.apm-item>summary,.apm-item>.apm-row{grid-template-columns:minmax(0,1fr) auto}.apm-title{grid-column:1/-1;grid-row:2;white-space:normal;overflow-wrap:anywhere}}`;

export function autopostManageHtml({ contents = [], plan = [], loaded = true, policy = {}, channelReady = false, view = 'upcoming' } = {}) {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const format = (v, options) => { const d = new Date(v || ''); return Number.isFinite(d.getTime()) ? d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', ...options }) : ''; };
  const time = (v) => format(v, { hour: '2-digit', minute: '2-digit' });
  const day = (v) => format(/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v + 'T00:00:00+09:00' : v, { month: 'numeric', day: 'numeric', weekday: 'short' });
  const https = (v) => /^https:\/\//.test(String(v || '')) ? String(v) : '';
  const done = (c) => c.job?.status === 'published', history = view === 'history';
  // 「검토 후 게시」 사이트는 사람이 승인한 콘텐츠만 올라간다.
  const needsReview = (c) => c.held || (c.automatic && policy.mode !== 'autonomous' && !c.approved);
  const state = (c) => {
    if (done(c)) return ['게시됨 ' + time(c.job.publishedAt), ''];
    if (c.job?.status === 'publishing') return ['게시 중', ''];
    if (c.held) return ['보류', 'hold'];
    if (['failed', 'credentials_required'].includes(c.job?.status)) return ['게시 실패', 'bad'];
    if (['scheduled', 'queued', 'retrying'].includes(c.job?.status)) return ['게시 예정 ' + time(c.job.scheduledAt), ''];
    if (c.job?.status === 'cancelled') return ['게시 취소됨', 'hold'];
    if (!c.automatic) return ['직접 게시용', ''];
    if (needsReview(c)) return ['검토 필요', 'hold'];
    if (!channelReady) return ['채널 연결 대기', 'hold'];
    if (c.planned) return [c.written === false ? '원고 작성 전' : c.edited ? '게시 예정 · 수정함' : '게시 예정', c.written === false ? 'hold' : ''];
    return ['게시 대기', ''];
  };
  const row = (c) => {
    const [label, tone] = state(c), locked = ['published', 'publishing'].includes(c.job?.status), asset = https(c.assetUrl), post = https(c.job?.url);
    const link = post ? `<a class="button" href="${esc(post)}" target="_blank" rel="noopener noreferrer">게시물 보기</a>` : asset ? `<a class="button" href="${esc(asset)}" target="_blank" rel="noopener noreferrer">${c.contentType === 'short_video' ? '영상 확인' : '이미지 확인'}</a>` : '';
    const manuscript = c.planned && https(c.linkUrl) ? `<a class="button" href="${esc(c.linkUrl)}" target="_blank" rel="noopener noreferrer">묵상 원고 열기</a>` : '';
    const buttons = locked ? '' : `<button class="button" type="button" data-apm="edit">수정</button><button class="button" type="button" data-apm="${needsReview(c) ? 'approve' : 'hold'}">${needsReview(c) ? '승인' : '보류'}</button><button class="button" type="button" data-apm="delete">삭제</button>`;
    return `<details class="apm-item" data-apm-item="${esc(c.id)}"><summary><span class="apm-day">${esc(day(done(c) ? c.job.publishedAt : c.plannedDate || c.job?.scheduledAt || c.createdAt))}</span><span class="apm-title">${esc(c.title)}</span><span class="apm-tag ${tone}">${esc(label)}</span></summary><div class="apm-body"><p class="apm-caption">${esc(c.caption)}</p><div class="apm-actions">${link}${manuscript}${buttons}</div></div></details>`;
  };
  const none = (p) => `<div class="apm-item apm-none"><div class="apm-row"><span class="apm-day">${esc(day(p.date))}</span><span class="apm-title">공통본문 없음</span><span class="apm-tag hold">제작 안 됨</span></div></div>`;
  let items;
  if (history) items = contents.filter(done).sort((a, b) => String(b.job.publishedAt).localeCompare(String(a.job.publishedAt))).map(row);
  else {
    const key = (x) => x.date || x.plannedDate || '';
    items = [...contents.filter((c) => !done(c)), ...plan].sort((a, b) => key(a).localeCompare(key(b)))
      .map((x) => x.date ? (x.scripture ? row({ id: 'plan-' + x.date, planned: true, automatic: true, contentType: 'short_video', plannedDate: x.date, title: x.title, caption: x.caption, linkUrl: x.linkUrl, written: x.written, job: null }) : none(x)) : row(x));
  }
  const body = !loaded ? '<p class="empty">목록을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</p>' : items.length ? `<div class="apm-list">${items.join('')}</div>` : `<p class="empty">${history ? '아직 게시한 콘텐츠가 없습니다.' : '게시할 콘텐츠가 아직 없습니다.'}</p>`;
  return history ? `<section id="channel-published" class="channel-detail-section apm" aria-label="게시된 콘텐츠"><h2>게시된 콘텐츠</h2>${body}</section>`
    : `<section id="channel-autopost" class="channel-detail-section apm" aria-label="자동게시 콘텐츠"><h2>게시 예정</h2><p class="apm-note" data-apm-status role="status"></p>${body}</section>`;
}

export function bindAutopostManage(root, { api, contents = [], plan = [], onChanged } = {}) {
  if (!root) return;
  const note = root.querySelector('[data-apm-status]');
  const say = (text) => { if (note) note.textContent = text; };
  const ERRORS = { CONTENT_ALREADY_PUBLISHED: '이미 게시된 콘텐츠입니다. 게시물은 해당 채널에서 수정·삭제해 주세요.', CONTENT_PUBLISHING: '지금 게시 중입니다. 잠시 후 다시 확인해 주세요.', CONTENT_NOT_FOUND: '이미 삭제된 콘텐츠입니다.', LINK_HTTPS_REQUIRED: '링크는 https:// 로 시작해야 합니다.', TITLE_REQUIRED: '제목을 입력해 주세요.' };
  const send = async (id, options, done) => {
    say('저장 중…');
    const planned = /^plan-(\d{4}-\d{2}-\d{2})$/.exec(id);
    try { await api('/v1/contents/' + (planned ? 'plan/' + planned[1] : id), options); say(done); await onChanged?.(); } catch (error) { say(ERRORS[error?.code] || ERRORS[error?.message] || '저장하지 못했습니다. 다시 시도해 주세요.'); }
  };
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-apm]'), card = event.target.closest('[data-apm-item]');
    if (!button || !card) return;
    const id = String(card.dataset.apmItem), action = button.dataset.apm;
    const item = contents.find((c) => String(c.id) === id) || plan.find((p) => 'plan-' + p.date === id);
    if (!item) return;
    if (action === 'hold') { void send(id, { method: 'PUT', body: JSON.stringify({ held: true }) }, '보류했습니다.'); return; }
    if (action === 'approve') { void send(id, { method: 'PUT', body: JSON.stringify({ held: false }) }, '승인했습니다.'); return; }
    if (action === 'delete') { if (window.confirm('「' + item.title + '」을 삭제할까요? 게시되지 않으며 다시 만들어지지 않습니다.')) void send(id, { method: 'DELETE' }, '삭제했습니다.'); return; }
    const open = card.querySelector('form'); if (open) { open.remove(); return; }
    const form = document.createElement('form');
    const field = (label, node, name, value, max) => { const l = document.createElement('label'); l.textContent = label; node.name = name; node.value = value || ''; node.maxLength = max; l.append(node); form.append(l); return node; };
    field('제목', document.createElement('input'), 'title', item.title, 100).required = true;
    field('설명', document.createElement('textarea'), 'caption', item.caption, 4000);
    field('링크', document.createElement('input'), 'linkUrl', item.linkUrl, 2048).type = 'url';
    const save = document.createElement('button'); save.type = 'submit'; save.className = 'button primary'; save.textContent = '저장'; form.append(save);
    form.addEventListener('submit', (e) => { e.preventDefault(); const fd = new FormData(form); void send(id, { method: 'PUT', body: JSON.stringify({ title: fd.get('title'), caption: fd.get('caption'), linkUrl: fd.get('linkUrl') }) }, '저장했습니다.'); });
    (card.querySelector('.apm-body') || card).append(form); form.elements.title.focus();
  });
}
