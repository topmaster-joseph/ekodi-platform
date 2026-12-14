/* INS-OBLIGATION-001: 의무보험·법정의무 관리 + 보험사 업무연결 실제 상태 (ekodi.kr/insurance/admin#t=duty.due) */
(() => {
  'use strict';
  const API = location.origin;
  const token = () => { try { return sessionStorage.getItem('ekodi-auth-token') || ''; } catch { return ''; } };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE = { disaster_liability: '재난배상책임보험', fire: '화재보험', business_liability: '영업배상책임보험', product_liability: '생산물배상책임보험', business_report: '영업신고증', hygiene_education: '위생교육', health_certificate: '건강진단결과서', fire_safety: '소방안전점검', gas_safety: '가스안전점검', other: '기타 법정의무' };
  const CLASS = { mandatory: '법정 의무', conditional: '조건부 의무', optional: '선택 가입', unverified: '적용여부 확인필요' };
  const STATUS = { needs_check: '확인필요', checking: '확인중', existing_found: '기존계약 확인', quote_ready: '보험료 산출됨', approval_required: '본인 승인 필요', enrolled: '가입완료(증빙대기)', evidence_verified: '증빙 확인완료', not_applicable: '해당없음' };
  const CHECK = { unverified: '확인필요', confirmed: '확인됨', not_available: '불가', blocked: '막힘' };
  const HEALTH = { available: '연결 가능', auth_required: '인증 필요', authenticated: '인증 완료', session_expired: '세션 만료', query_ready: '조회 가능', permission_denied: '권한 부족', failure: '연결 장애' };
  const state = { items: [], summary: {}, connectors: [] };
  async function request(path, options = {}) {
    const h = new Headers(options.headers || {}); if (token()) h.set('authorization', `Bearer ${token()}`); if (options.body) h.set('content-type', 'application/json');
    const r = await fetch(`${API}${path}`, { ...options, headers: h, cache: 'no-store' }); let d = {}; try { d = await r.json(); } catch {}
    if (!r.ok) throw new Error(d.error || `Obligations API ${r.status}`); return d;
  }
  const flash = (t, err = false) => { const el = document.querySelector('#insObligationFlash'); if (el) { el.textContent = t; el.dataset.error = err ? 'true' : 'false'; } };
  const opts = (map, cur) => Object.entries(map).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const dday = (x) => x.daysLeft === null ? '<b class="ob-d ob-none">기한 확인필요</b>' : x.daysLeft < 0 ? `<b class="ob-d ob-over">기한 경과 ${-x.daysLeft}일</b>` : `<b class="ob-d ${x.daysLeft <= 7 ? 'ob-hot' : ''}">D-${x.daysLeft}</b>`;
  function install() {
    const root = document.querySelector('#insuranceAdminSection'); if (!root || root.dataset.obligationsReady === 'true') return false;
    root.dataset.obligationsReady = 'true';
    const card = document.createElement('section'); card.className = 'insurance-admin-card insurance-obligations-card';
    card.innerHTML = `<div class="ob-head"><div><p>MANDATORY INSURANCE · LEGAL DUTIES</p><h3>의무보험·법정의무</h3><span>확인되지 않은 항목은 '확인필요'로 둡니다. 가입완료는 증빙 참조가 있어야 저장됩니다.</span></div><button type="button" id="insObligationReload">새로고침</button></div>
      <p id="insObligationFlash" class="insurance-admin-flash"></p>
      <section class="ob-due"><div id="insObligationSummary" class="ob-summary"></div><div id="insObligationList"></div>
        <aside class="ob-approval"><h4>본인 승인 필요 (자동 실행 안 함)</h4><ul><li>청약 제출·전자서명·보험계약 체결/변경/해지</li><li>보험료 결제</li><li>고객 개인정보의 보험사 외부 전송</li></ul><p>보험사 시스템 로그인·추가 본인인증은 최고관리자가 직접 합니다. 아이디·비밀번호는 이 화면·로그·AI 대화에 입력하지 마세요.</p></aside></section>
      <section class="ob-conn"><h4>보험사 업무연결 실제 상태</h4><p class="ob-hint">공식 링크가 있다는 것과 실제 조회가 된다는 것은 다릅니다. '조회 가능'은 실제 조회 성공 근거를 적어야 저장됩니다.</p><div id="insConnectorHealth"></div></section>`;
    root.prepend(card);
    card.querySelector('#insObligationReload').addEventListener('click', load);
    card.addEventListener('click', onClick);
    load(); return true;
  }
  async function load() {
    if (!token()) { flash('관리자 로그인 후 확인할 수 있습니다.', true); return; }
    flash('불러오는 중입니다.');
    try {
      const [o, c] = await Promise.all([request('/api/insurance/admin/obligations'), request('/api/insurance/admin/connector-health')]);
      state.items = o.obligations || []; state.summary = o.summary || {}; state.connectors = c.connectors || [];
      render(); flash(`의무 ${state.summary.total || 0}건 · 미완료 ${state.summary.open || 0} · 7일 이내 ${state.summary.urgent || 0}`);
    } catch (e) { flash(e.message === 'obligations_schema_not_ready' ? '의무관리 DB 준비 전입니다(배포 후 마이그레이션 적용 필요).' : e.message, true); }
  }
  function render() {
    const s = state.summary;
    document.querySelector('#insObligationSummary').innerHTML = `<article><small>전체</small><strong>${s.total || 0}</strong></article><article><small>미완료</small><strong>${s.open || 0}</strong></article><article><small>7일 이내</small><strong>${s.urgent || 0}</strong></article><article><small>기한 경과</small><strong>${s.overdue || 0}</strong></article>`;
    document.querySelector('#insObligationList').innerHTML = state.items.length ? state.items.map(row).join('') : '<p class="insurance-admin-empty">등록된 의무사항이 없습니다.</p>';
    document.querySelector('#insConnectorHealth').innerHTML = state.connectors.length ? state.connectors.map(conn).join('') : '<p class="insurance-admin-empty">등록된 보험사 업무연결이 없습니다.</p>';
  }
  function row(x) {
    const checks = (x.checklist || []).map((c, i) => `<li><span>${esc(c.q)}</span><select data-check="${i}">${opts(CHECK, c.s)}</select><input data-check-note="${i}" maxlength="300" placeholder="근거·메모" value="${esc(c.n || '')}"></li>`).join('');
    return `<article class="ob-item" data-ob="${esc(x.id)}"><header>${dday(x)}<div><strong>${esc(x.siteName)} · ${esc(TYPE[x.obligationType] || x.obligationType)}</strong><span>${esc(CLASS[x.legalClass] || x.legalClass)}${x.dueDate ? ` · 기한 ${esc(x.dueDate)}` : ''}${x.reminder ? ` · 알림 ${esc(x.reminder.toUpperCase())}` : ''}</span></div></header>
      <dl><dt>시설 고유번호</dt><dd>${esc(x.facilityRef || '확인필요')}</dd><dt>담당 기관</dt><dd>${esc(x.authorityName || '확인필요')}${x.authorityPhone ? ` · <a href="tel:${esc(x.authorityPhone)}">${esc(x.authorityPhone)}</a>` : ''}</dd><dt>주소</dt><dd>${esc(x.siteAddress || '확인필요')}</dd><dt>근거</dt><dd>${esc(x.legalBasis || '확인필요')}</dd></dl>
      ${checks ? `<ol class="ob-checks">${checks}</ol><p class="ob-progress">확인 ${x.verifiedCount}/${x.checklist.length}</p>` : ''}
      <div class="ob-edit"><label>상태<select data-field="status">${opts(STATUS, x.status)}</select></label><label>증빙 참조(증권번호 끝자리·문서함 링크 등)<input data-field="evidenceRef" maxlength="200" value="${esc(x.evidenceRef)}"></label><label class="wide">메모<textarea data-field="note" maxlength="800">${esc(x.note)}</textarea></label><button type="button" data-save="${esc(x.id)}">저장</button></div></article>`;
  }
  function conn(c) {
    return `<article class="ob-conn-row" data-cnx="${esc(c.id)}"><div><strong>${esc(c.carrierName)} · ${esc(c.label)}</strong><span class="ob-state ob-state-${esc(c.state)}">${esc(HEALTH[c.state] || c.state)}</span><small>${esc(c.detail)}${c.checkedAt ? ` (${esc(String(c.checkedAt).slice(0, 10))})` : ''}</small></div>
      <div class="ob-conn-edit"><select data-health>${opts(HEALTH, c.state)}</select><input data-health-note maxlength="400" placeholder="확인 근거" value="${esc(c.detail)}">${c.officialUrl ? `<a href="${esc(c.officialUrl)}" target="_blank" rel="noopener">공식 화면 열기 ↗</a>` : ''}<button type="button" data-health-save="${esc(c.id)}">상태 저장</button></div></article>`;
  }
  async function onClick(e) {
    const save = e.target.closest('[data-save]'), hs = e.target.closest('[data-health-save]');
    if (save) {
      const box = save.closest('[data-ob]'), item = state.items.find((x) => x.id === save.dataset.save); if (!item) return;
      const checklist = (item.checklist || []).map((c, i) => ({ ...c, s: box.querySelector(`[data-check="${i}"]`).value, n: box.querySelector(`[data-check-note="${i}"]`).value }));
      const payload = { status: box.querySelector('[data-field="status"]').value, evidenceRef: box.querySelector('[data-field="evidenceRef"]').value, note: box.querySelector('[data-field="note"]').value, checklist };
      try { await request(`/api/insurance/admin/obligations/${encodeURIComponent(item.id)}`, { method: 'PUT', body: JSON.stringify(payload) }); flash('저장했습니다.'); await load(); }
      catch (err) { flash(err.message === 'completion_requires_evidence' ? '가입완료·증빙확인은 증빙 참조를 입력해야 저장됩니다.' : err.message, true); }
    }
    if (hs) {
      const box = hs.closest('[data-cnx]');
      try { await request(`/api/insurance/admin/connector-health/${encodeURIComponent(hs.dataset.healthSave)}`, { method: 'PUT', body: JSON.stringify({ state: box.querySelector('[data-health]').value, detail: box.querySelector('[data-health-note]').value }) }); flash('연결 상태를 저장했습니다.'); await load(); }
      catch (err) { flash(err.message === 'query_ready_requires_proof_note' ? "'조회 가능'은 실제 조회 성공 근거(10자 이상)를 적어야 합니다." : err.message, true); }
    }
  }
  if (!install()) { const ob = new MutationObserver(() => { if (install()) ob.disconnect(); }); ob.observe(document.documentElement, { childList: true, subtree: true }); }
})();
