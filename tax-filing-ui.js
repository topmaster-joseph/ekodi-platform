// TAX-FILING-001: 「세금신고」 화면. mountTaxFiling 은 글자로 내보내므로(Function.prototype.toString) 바깥 이름을 쓰지 않는다.
export function mountTaxFiling({ root, site, accessToken, setState = () => {}, rpc = null, pay = null }) {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
  const day = (iso) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(iso.length === 10 ? iso + 'T00:00:00+09:00' : iso));
  const s = { data: null, period: '', open: '', days: 30, link: null };
  if (!document.querySelector('link[data-tax-filing]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/api/tax-filing/app.css?v=20261229'; l.dataset.taxFiling = '1'; document.head.append(l); }
  async function call(path, options = {}) {
    const token = await accessToken(); if (!token) throw new Error('로그인이 필요합니다. 다시 로그인해 주세요.');
    const r = await fetch('/api/tax-filing/' + site + path, { ...options, cache: 'no-store', headers: { authorization: 'Bearer ' + token, 'x-ekodi-doc-request': '1', ...(options.headers || {}) } });
    if (r.ok && options.raw) return r;
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    return d;
  }
  const post = (path, body) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const notice = (text, bad) => { const el = root.querySelector('[data-tax-notice]'); if (!el) return; el.textContent = text; el.dataset.bad = bad ? '1' : ''; el.hidden = !text; };
  async function load(text) {
    const d = await call(s.period ? '?period=' + s.period : ''); s.data = d; s.period = d.period; draw(); setState('세금신고', 'live'); if (text) notice(text);
  }
  async function act(button, work, done) {
    if (button) button.disabled = true;
    try { await work(); if (done !== false) await load(done); else if (button) button.disabled = false; }
    catch (e) { notice(e.message, true); if (button) button.disabled = false; }
  }
  const state = (x) => (x.kind === 'task' ? (x.mark === 'done' ? ['완료', 'ok'] : ['할 일', 'todo']) : x.files.length ? [x.files.length + '개', 'ok'] : x.mark === 'na' ? ['해당 없음', 'na'] : x.optional ? ['선택', 'na'] : ['필요', 'todo']);
  function row(x) {
    const [label, tone] = state(x), payroll = x.key === 'payroll' && s.data.set.payroll && rpc && pay;
    return '<details class="tax-row" data-slot="' + x.key + '"' + (s.open === x.key ? ' open' : '') + '><summary><b>' + esc(x.label) + '</b><span class="tax-chip" data-tone="' + tone + '">' + label + '</span></summary><p>' + esc(x.hint) + '</p>'
      + x.files.map((f) => '<div class="tax-file"><span>' + esc(f.name) + '<small>' + size(f.size) + (f.note ? ' · ' + esc(f.note) : '') + '</small></span><button type="button" class="tax-btn" data-get="' + f.id + '" data-name="' + esc(f.name) + '">받기</button>'
        + (f.box ? '' : '<button type="button" class="tax-btn" data-remove="' + f.id + '">빼기</button>') + '</div>').join('')
      + '<div class="tax-actions">' + (x.kind === 'task'
        ? '<button type="button" class="tax-btn main" data-mark="' + (x.mark === 'done' ? '' : 'done') + '">' + (x.mark === 'done' ? '완료 표시 풀기' : '동의 완료로 표시') + '</button>'
        : '<label class="tax-btn main">파일 올리기<input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv,.zip" data-file></label>'
          + (payroll ? '<button type="button" class="tax-btn" data-payroll>직원 · 급여에서 가져오기</button>' : '')
          + (x.files.length || x.optional ? '' : '<button type="button" class="tax-btn" data-mark="' + (x.mark === 'na' ? '' : 'na') + '">' + (x.mark === 'na' ? '다시 필요함' : '해당 없음') + '</button>'))
      + (x.link ? '<a class="tax-btn" href="' + esc(x.link) + '" target="_blank" rel="noopener noreferrer">' + esc(x.linkLabel) + '</a>' : '') + '</div></details>';
  }
  function shareBox() {
    const d = s.data, live = d.shares, opened = live.reduce((n, x) => n + x.opened, 0);
    if (s.link) return '<div class="tax-share"><b>전달 링크를 만들었습니다</b><p>' + day(s.link.expiresAt) + '까지 열립니다. 링크를 아는 사람은 로그인 없이 자료를 볼 수 있으니 세무사님께만 보내 주세요.</p><input readonly aria-label="전달 링크" value="' + esc(s.link.url) + '" data-link>'
      + '<div class="tax-actions"><button type="button" class="tax-btn main" data-send>카톡 · 문자로 보내기</button><button type="button" class="tax-btn" data-copy>안내문 복사</button><a class="tax-btn" href="mailto:?subject=' + encodeURIComponent(d.set.name + ' ' + d.label + ' 세금신고 자료') + '&body=' + encodeURIComponent(message()) + '">이메일</a></div></div>';
    return live.length ? '<div class="tax-share"><b>전달 중인 링크 ' + live.length + '개 · 열람 ' + opened + '회</b><p>' + day(live[0].expiresAt) + '까지 열립니다. 새로 올린 자료도 같은 링크에서 바로 보입니다. 보안을 위해 주소는 다시 보여 드리지 않습니다.</p><div class="tax-actions"><button type="button" class="tax-btn" data-revoke>링크 모두 끄기</button></div></div>' : '';
  }
  const message = () => '세무사님, ' + s.data.set.name + ' ' + s.data.label + ' 세금신고 자료를 보내드립니다.\n아래 링크에서 한꺼번에 또는 하나씩 받으실 수 있습니다.\n' + s.link.url + '\n(' + day(s.link.expiresAt) + '까지 열립니다)';
  function draw() {
    const d = s.data, left = (due) => Math.round((Date.parse(due) - Date.parse(d.today)) / 86400000);
    root.innerHTML = '<div class="tax"><div class="tax-head"><h2>' + esc(d.set.name) + ' 세금신고</h2><select data-period aria-label="신고 기간">' + d.periods.map((p) => '<option value="' + p.period + '"' + (p.period === d.period ? ' selected' : '') + '>' + p.label + '</option>').join('') + '</select></div><p>' + esc(d.range) + '분 · ' + esc(d.set.note) + '</p>'
      + '<div class="tax-due">' + d.deadlines.map((x) => { const n = left(x.due); return '<div><small>' + esc(x.label) + '</small><b>' + day(x.due) + '</b><span' + (n >= 0 && n <= 14 ? ' data-near="1"' : '') + '>' + (n < 0 ? '기한 지남' : n ? n + '일 남음' : '오늘') + '</span><small>' + esc(x.note) + '</small></div>'; }).join('') + '</div>'
      + '<p class="tax-fine">공휴일이나 국세청 연장으로 기한이 바뀔 수 있으니 최종 기한은 세무사님께 확인해 주세요.</p><p class="tax-notice" data-tax-notice role="status" hidden></p>'
      + '<div class="tax-bar"><b>준비 ' + d.ready + ' / ' + d.total + '</b><progress max="' + d.total + '" value="' + d.ready + '">' + d.ready + '</progress><div class="tax-actions"><button type="button" class="tax-btn" data-zip' + (d.fileCount ? '' : ' disabled') + '>전체 내려받기' + (d.fileCount ? ' (' + d.fileCount + '개)' : '') + '</button><select data-days aria-label="링크 유효기간">' + [7, 14, 30].map((n) => '<option value="' + n + '"' + (n === s.days ? ' selected' : '') + '>' + n + '일 동안</option>').join('') + '</select><button type="button" class="tax-btn main" data-share' + (d.fileCount ? '' : ' disabled') + '>세무사에게 전달</button></div></div>'
      + shareBox() + '<div class="tax-list">' + d.slots.map(row).join('') + '</div><p class="tax-fine">홈택스·배달앱 비밀번호와 신분증은 이곳에 올리지 마세요. 이 화면은 자료를 모아 전달하는 곳이며 세금을 대신 신고하지 않습니다.</p></div>';
  }
  async function save(path, name) {
    const r = await call(path, { raw: true }), url = URL.createObjectURL(await r.blob()), a = document.createElement('a');
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function put(slot, files) {
    for (const [i, file] of files.entries()) {
      notice('올리는 중 ' + (i + 1) + ' / ' + files.length);
      if (file.size > 20971520) throw new Error('「' + file.name + '」은 20MB보다 커서 올리지 못했습니다.');
      const form = new FormData(); form.set('period', s.period); form.set('slot', slot); form.set('file', file);
      try { await call('/files', { method: 'POST', body: form }); } catch (e) { if (i) await load(); throw new Error('「' + file.name + '」 ' + e.message); }
    }
  }
  const payrollName = () => (s.data.set.payroll === 'bbqcg' ? '비비큐' : '피자마루');
  async function payrollFile() {
    const snap = await rpc('store_staff_year_snapshot', { p_slug: s.data.set.payroll, p_year: s.data.year });
    const rows = [], missing = [];
    for (const x of (snap.staff || []).filter((p) => p.employer_key === s.data.set.payroll)) for (const m of s.data.months) {
      const v = pay.month(x, s.data.year, m); if (!v.totalHours && !v.gross) continue; if (v.noWage) missing.push(x.name + ' ' + m + '월');
      rows.push([x.name, s.data.year + '-' + String(m).padStart(2, '0'), v.totalHours, v.wage, v.basePay, v.holidayPay, v.adjustPay, v.gross, v.deduction, v.net, v.paidOn, v.paidOn ? v.paidAmount : '']);
    }
    if (!rows.length) throw new Error('이 기간에 ' + payrollName() + ' 소속으로 적힌 근무시간이 없습니다. 「직원 · 급여」에서 근무시간을 먼저 넣어 주세요.');
    if (missing.length) throw new Error('시급이 없는 근무가 있어 만들지 않았습니다: ' + missing.join(', '));
    const cell = (v) => { const t = String(v ?? ''); return '"' + (typeof v === 'string' && /^[=+\-@]/.test(t) ? "'" + t : t).replace(/"/g, '""') + '"'; };
    const head = ['이름', '귀속월', '근무시간', '시급', '기본급', '주휴수당(예상)', '조정', '지급총액(계산)', '공제(계산)', '실지급(계산)', '지급일', '지급완료 금액'];
    return new File(['\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], payrollName() + '_인건비_' + s.data.label.replace(' ', '_') + '_' + s.data.today + '.csv', { type: 'text/csv' });
  }
  root.onchange = (e) => {
    const t = e.target;
    if ('period' in t.dataset) { s.period = t.value; s.link = null; s.open = ''; return act(t, async () => {}); }
    if ('days' in t.dataset) { s.days = Number(t.value); return; }
    if ('file' in t.dataset && t.files.length) { const slot = t.closest('[data-slot]').dataset.slot; s.open = slot; const files = [...t.files]; act(t, () => put(slot, files), files.length + '개를 올렸습니다.'); }
  };
  root.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || !root.contains(b)) return; const d = b.dataset, slot = b.closest('[data-slot]')?.dataset.slot || ''; if (slot) s.open = slot;
    if (d.get) return act(b, () => save('/files/' + d.get, d.name), false);
    if (d.remove) { if (confirm('이 파일을 자료 목록에서 뺄까요? 이미 보낸 링크에서도 바로 사라집니다.')) act(b, () => call('/files/' + d.remove + '/remove', { method: 'POST' }), '목록에서 뺐습니다.'); return; }
    if ('mark' in d) return act(b, () => post('/marks', { period: s.period, slot, mark: d.mark }), '표시를 바꿨습니다.');
    if ('payroll' in d) return act(b, async () => { const old = s.data.slots.find((x) => x.key === 'payroll').files.filter((f) => f.name.startsWith(payrollName() + '_인건비_')); await put('payroll', [await payrollFile()]); for (const f of old) await call('/files/' + f.id + '/remove', { method: 'POST' }); }, '인건비 자료를 넣었습니다. 계산값이니 실제 지급액과 맞는지 확인해 주세요.');
    if ('zip' in d) return act(b, () => save('/zip?period=' + s.period, '세금신고자료_' + s.data.set.name.replace(/ · /g, '_') + '_' + s.data.label.replace(' ', '_') + '.zip'), false);
    if ('share' in d) return act(b, async () => { s.link = await post('/shares', { period: s.period, days: s.days }); }, '');
    if ('revoke' in d) { if (confirm('보낸 링크를 모두 끌까요? 세무사님도 더 이상 열 수 없습니다.')) act(b, () => post('/shares/revoke', { period: s.period }), '전달 링크를 모두 껐습니다.'); return; }
    if ('copy' in d || 'send' in d) {
      const copy = () => navigator.clipboard.writeText(message()).then(() => notice('안내문을 복사했습니다. 세무사님 대화창에 붙여넣어 주세요.')).catch(() => { const i = root.querySelector('[data-link]'); i.focus(); i.select(); notice('위 주소를 길게 눌러 복사해 주세요.', true); });
      if ('send' in d && navigator.share) navigator.share({ text: message() }).catch((err) => { if (err.name !== 'AbortError') copy(); }); else copy();
    }
  };
  setState('자료 확인 중');
  return load().catch((e) => { root.innerHTML = '<div class="tax"><p class="tax-notice" data-bad="1">' + esc(e.message) + '</p></div>'; setState('확인 필요', 'warn'); });
}

const CSS = `.tax{display:grid;gap:10px;color:#17233a;font-size:15px;line-height:1.45;word-break:keep-all}.tax [hidden]{display:none!important}.tax h2,.tax p{margin:0}.tax h2{font-size:19px}.tax p{color:#4d5a70}
.tax-head,.tax-actions,.tax-bar,.tax-file{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.tax-head{justify-content:space-between}.tax select{width:auto;min-height:44px;padding:4px 8px;border:1px solid #cfd8e6;border-radius:9px;background:#fff;color:inherit;font:inherit}
.tax-due{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px}.tax-due>div{display:grid;grid-template-columns:1fr auto;gap:0 8px;padding:10px 12px;border-radius:11px;background:#eef3fa}.tax-due small{grid-column:1/-1;color:#4d5a70;font-size:13px}.tax-due b{font-size:18px}.tax-due span{align-self:center;font-weight:700}.tax-due span[data-near]{color:#a13a12}
.tax .tax-fine{font-size:13px}.tax .tax-notice{padding:10px 12px;border-radius:9px;background:#eaf5ee;color:#17492b;font-weight:700}.tax .tax-notice[data-bad="1"]{background:#fbeeee;color:#96351f}
.tax-bar progress{flex:1 1 90px;height:9px;accent-color:#1f3c88}.tax-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:6px 14px;border:1px solid #cfd8e6;border-radius:9px;background:#fff;color:#1f3c88;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.tax-btn.main{border-color:#1f3c88;background:#1f3c88;color:#fff}.tax-btn:disabled{opacity:.45;cursor:default}.tax-btn:focus-visible,.tax-btn:focus-within{outline:3px solid #8fb1ef;outline-offset:2px}.tax-btn input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.tax-share{display:grid;gap:8px;padding:12px;border:1px solid #b9cbea;border-radius:11px;background:#f4f8ff}.tax-share input{width:100%;min-height:44px;padding:6px 10px;border:1px solid #cfd8e6;border-radius:9px;font:inherit}
.tax-list{border:1px solid #dfe5ee;border-radius:12px;background:#fff;overflow:hidden}.tax-row+.tax-row{border-top:1px solid #e8edf4}.tax-row summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:48px;padding:6px 12px;cursor:pointer;list-style:none}.tax-row summary::-webkit-details-marker{display:none}.tax-row[open]{padding-bottom:12px;background:#fbfcfe}.tax-row>p,.tax-row>div{margin:0 12px 8px}.tax-row>.tax-actions{margin-bottom:0}
.tax-chip{flex:none;padding:3px 10px;border-radius:99px;background:#eef1f5;color:#4d5a70;font-size:13px;font-weight:700}.tax-chip[data-tone=ok]{background:#e3f3e9;color:#17603a}.tax-chip[data-tone=todo]{background:#fff1dc;color:#7f4a05}.tax-file{padding-top:8px;border-top:1px solid #e8edf4;flex-wrap:nowrap}.tax-file span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.tax-file small{display:block;color:#66728a}.tax-file .tax-btn{flex:none;padding:6px 11px}
@media(max-width:560px){.tax-bar .tax-actions{width:100%}.tax-bar .tax-btn{flex:1 1 auto}}`;
const HEADERS = { 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff', 'x-ekodi-route': 'tax-filing' };
// 배포 묶음이 함수 이름을 지키려고 끼워 넣는 __name() 이 브라우저에는 없어 직접 둔다.
export const taxFilingScript = () => new Response(`const __name=(f)=>f;\nconst mount=${mountTaxFiling.toString()};\nexport{mount as mountTaxFiling};\n`, { headers: { ...HEADERS, 'content-type': 'text/javascript; charset=utf-8' } });
export const taxFilingCss = () => new Response(CSS, { headers: { ...HEADERS, 'content-type': 'text/css; charset=utf-8' } });
