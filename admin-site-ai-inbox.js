/* EKODI-SITE-AI-DIRECTIVE-001 — 최고관리자 2명의 사이트AI 수신함.
 *
 * 왼쪽 타이틀 옆에 조용한 표시를 두고, 누르면 한 화면에서
 *   · 각 사이트AI 가 올린 보고를 읽고(읽음 표시)
 *   · 특정 사이트AI 에게 지시를 내리고
 *   · 아직 끝나지 않은 지시를 보고 거둔다.
 *
 * 두 가지를 화면 쪽에서 지킨다.
 *   ① 행위 이름을 꾸며내지 않는다. 보낼 수 있는 행위는 서버가 준 어휘에서만
 *      고른다 — 없는 이름을 보내면 전부 '사람 승인' 으로 떨어져서,
 *      "AI 가 아무것도 자율로 못 한다" 는 증상이 된다.
 *   ② 적힌 것이 곧 실행이 아니라고 분명히 말한다. 승인 등급을 그대로 보여준다.
 */
(() => {
  'use strict';
  if (window.__ekodiSiteAiInbox) return;
  window.__ekodiSiteAiInbox = true;

  const API = '/api/control/site-ai-inbox';
  const TOKEN_KEY = 'ekodi-auth-token';
  const LEVEL_KO = { autonomous: '사이트AI 혼자', orchestrator: '총괄AI 승인', owner: '최고관리자 승인', refused: '불가' };

  const token = () => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = v => { try { return new Date(v).toLocaleString('ko-KR'); } catch { return String(v ?? ''); } };

  let pill = null;
  let panel = null;
  let data = null;
  let notice = '';

  async function api(method = 'GET', body = null) {
    const t = token();
    if (!t) return null;
    const response = await fetch(API, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { authorization: 'Bearer ' + t, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    // 실패 응답도 본문을 읽는다 — 거부 이유가 거기 있다.
    const payload = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, payload };
  }

  const FLOAT_CSS = 'position:fixed;top:12px;right:16px;z-index:8990;min-height:36px;padding:6px 14px;margin:0;border:1px solid #1f4f7a;border-radius:999px;background:#fff;color:#1f4f7a;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.08);cursor:pointer';
  const INLINE_CSS = 'position:static;vertical-align:middle;margin:0 0 0 8px;min-height:28px;padding:3px 11px;border:1px solid #1f4f7a;border-radius:999px;background:#fff;color:#1f4f7a;font:600 12px/1.2 system-ui,sans-serif;box-shadow:none;cursor:pointer';

  function titleAnchor() {
    const pick = doc => { try { return doc?.querySelector('.topbar strong') || null; } catch { return null; } };
    const frame = document.getElementById('ekodiControlHomeFrame');
    const region = document.getElementById('ekodiControlHome');
    if (frame && region && !region.hidden) {
      let inner = null;
      try { inner = frame.contentDocument; } catch { inner = null; }
      const found = pick(inner);
      if (found) return found;
    }
    return pick(document);
  }

  function place() {
    if (!pill) return;
    const anchor = titleAnchor();
    if (anchor) {
      if (pill.parentNode !== anchor) { closePanel(); anchor.appendChild(pill); }
      if (pill.style.position !== 'static') pill.style.cssText = INLINE_CSS;
    } else {
      if (pill.parentNode !== document.body) { closePanel(); document.body.appendChild(pill); }
      if (pill.style.position !== 'fixed') pill.style.cssText = FLOAT_CSS;
    }
  }

  function closePanel() {
    if (panel) { panel.remove(); panel = null; }
  }

  /** 개선 고리 상태 한 줄. 멈춤이 가장 먼저 보여야 한다 — 보고·지시가 흘러도
   *  그 아래 고리가 멈춰 있으면 아무 일도 일어나지 않는다. */
  function loopHtml() {
    const h = data?.improvementLoop;
    if (!h) return '';
    const color = h.severity === 'ok' ? '#1f7a4f' : (h.severity === 'blocked' ? '#7a1f1f' : '#7a5a1f');
    const bg = h.severity === 'ok' ? '#eef7f2' : (h.severity === 'blocked' ? '#fdf0f0' : '#fdf8ec');
    const detail = [];
    if (h.blockingRun) {
      detail.push(esc(h.blockingRun.runDay) + ' · ' + esc(h.blockingRun.siteName || h.blockingRun.siteId)
        + ' · ' + esc(h.blockingRun.state)
        + (h.blockingRun.stuckHours === null ? '' : ' · ' + h.blockingRun.stuckHours + '시간째')
        + ' · 시도 ' + Number(h.blockingRun.attempts || 0) + '회');
    }
    if (h.lastError) detail.push('마지막 오류: ' + esc(h.lastError.error));
    if (h.lastCompletedAt) detail.push('마지막 완료: ' + esc(when(h.lastCompletedAt)));
    return '<div style="margin:8px 0 0;padding:8px 10px;background:' + bg + ';border-left:3px solid ' + color + ';border-radius:6px">'
      + '<strong style="color:' + color + ';font-size:13px">개선 고리</strong>'
      + '<div style="font-size:13px">' + esc(h.line || '') + '</div>'
      + (detail.length ? '<div style="font-size:12px;color:#5d5850;margin-top:2px">' + detail.join('<br>') + '</div>' : '')
      + '</div>';
  }

  function counts() {
    const reports = data?.reports?.available === true ? (data.reports.reports || []) : [];
    const directives = data?.directives?.available === true ? (data.directives.directives || []) : [];
    const unread = reports.filter(r => !r.acknowledgedAt).length;
    const decisions = reports.reduce((sum, r) => sum + ((r.decisionNeeded || []).length ? 1 : 0), 0);
    const open = directives.filter(d => !d.completedAt && !d.cancelledAt).length;
    // 읽을 수 없는 것은 '없음' 이 아니다. 표시에 물음표를 띄워 조용한 고장을 드러낸다.
    const broken = data?.reports?.available === false || data?.directives?.available === false;
    return { unread, decisions, open, broken, reports, directives };
  }

  function ensurePill() {
    if (pill) return pill;
    pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'ekodi-site-ai-inbox-pill';
    pill.setAttribute('aria-haspopup', 'dialog');
    pill.style.cssText = FLOAT_CSS;
    pill.addEventListener('click', toggle);
    place();
    return pill;
  }

  function render() {
    const c = counts();
    if (!data) { if (pill) pill.hidden = true; return; }
    ensurePill();
    pill.hidden = false;
    const parts = [];
    if (c.unread) parts.push('보고 ' + c.unread);
    if (c.decisions) parts.push('결정 ' + c.decisions);
    if (c.open) parts.push('지시 ' + c.open);
    if (c.broken) parts.push('읽기 실패');
    const loop = data?.improvementLoop;
    if (loop && loop.severity && loop.severity !== 'ok') parts.push('고리 ' + (loop.severity === 'blocked' ? '멈춤' : '조용함'));
    pill.textContent = '사이트AI' + (parts.length ? ' ' + parts.join(' · ') : '');
    pill.setAttribute('aria-label', '사이트AI 수신함 열기' + (parts.length ? ' — ' + parts.join(', ') : ''));
  }

  function reportHtml(reports) {
    if (data?.reports?.available === false) {
      return '<p style="margin:8px 0;color:#7a1f1f">보고를 <strong>읽을 수 없습니다</strong>(' + esc(data.reports.reason || '원인 미상') + '). 보고가 없는 것과 다릅니다 — 확인이 필요합니다.</p>';
    }
    if (!reports.length) return '<p style="margin:8px 0;color:#5d5850">아직 올라온 보고가 없습니다.</p>';
    return '<ul style="list-style:none;margin:8px 0 0;padding:0">' + reports.map(r => {
      const rows = [
        ['살펴본 것', r.observed],
        ['한 일', r.acted],
        ['제안', r.proposed],
        ['결정이 필요한 것', r.decisionNeeded],
      ].filter(([, list]) => (list || []).length)
        .map(([label, list]) => '<div style="margin-top:4px"><strong style="font-size:12px;color:#1f4f7a">' + label + '</strong>'
          + '<ul style="margin:2px 0 0 16px;padding:0">' + list.map(v => '<li>' + esc(v) + '</li>').join('') + '</ul></div>').join('');
      const withheld = r.proposalsWithheld
        ? '<p style="margin:4px 0 0;font-size:12px;color:#7a1f1f">언약 바닥이 깨져 확장 제안을 보류했습니다(' + esc(r.covenantReason || '') + ').</p>' : '';
      return '<li style="padding:10px 0;border-bottom:1px solid #eee;' + (r.acknowledgedAt ? 'opacity:.55' : '') + '">'
        + '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">'
        + '<strong>' + esc(r.name || r.siteId) + '</strong>'
        + '<span style="font-size:12px;color:#5d5850">' + esc(r.runDay || '') + ' · ' + esc(when(r.createdAt)) + '</span></div>'
        + rows + withheld
        + (r.acknowledgedAt
          ? '<p style="margin:6px 0 0;font-size:12px;color:#5d5850">' + esc(r.acknowledgedBy || '') + ' 확인 ' + esc(when(r.acknowledgedAt)) + '</p>'
          : '<button type="button" data-ack="' + esc(r.id) + '" style="margin-top:6px;min-height:36px;padding:4px 12px;border:1px solid #121212;background:#fff;border-radius:8px;cursor:pointer">읽음 표시</button>')
        + '</li>';
    }).join('') + '</ul>';
  }

  function directiveHtml(directives) {
    if (data?.directives?.available === false) {
      return '<p style="margin:8px 0;color:#7a1f1f">지시를 <strong>읽을 수 없습니다</strong>(' + esc(data.directives.reason || '원인 미상') + ').</p>';
    }
    const open = directives.filter(d => !d.completedAt && !d.cancelledAt);
    if (!open.length) return '<p style="margin:8px 0;color:#5d5850">진행 중인 지시가 없습니다.</p>';
    return '<ul style="list-style:none;margin:8px 0 0;padding:0">' + open.map(d => '<li style="padding:8px 0;border-bottom:1px solid #eee">'
      + '<div><strong>' + esc(d.siteId) + '</strong> · ' + esc(d.action || '행위 미지정')
      + ' <span style="font-size:12px;color:#1f4f7a">[' + esc(LEVEL_KO[d.requiredApproval] || d.requiredApproval) + ']</span></div>'
      + '<div>' + esc(d.instruction) + '</div>'
      + '<div style="font-size:12px;color:#5d5850">' + esc(d.issuerName || '') + ' · ' + esc(when(d.createdAt))
      + (d.claimedAt ? ' · 사이트AI 가 맡음' : ' · 아직 맡지 않음') + '</div>'
      + '<button type="button" data-cancel="' + esc(d.id) + '" style="margin-top:4px;min-height:36px;padding:4px 12px;border:1px solid #7a1f1f;color:#7a1f1f;background:#fff;border-radius:8px;cursor:pointer">거두기</button>'
      + '</li>').join('') + '</ul>';
  }

  function formHtml() {
    const roster = data?.roster || [];
    if (!roster.length) return '<p style="margin:8px 0;color:#7a1f1f">사이트AI 명부를 불러오지 못했습니다 — 확인이 필요합니다.</p>';
    const options = roster.map(ai => '<option value="' + esc(ai.aiId) + '">' + esc(ai.name || ai.siteId)
      + (ai.profileNeedsOwnerDecision ? ' (재량 묶음 미확정)' : '') + '</option>').join('');
    return '<div style="margin-top:6px">'
      + '<label style="display:block;font-size:12px;color:#5d5850">어느 사이트AI 에게'
      + '<select data-ai style="width:100%;min-height:40px;margin-top:2px;padding:6px;border:1px solid #d9d4c7;border-radius:8px;font:14px system-ui,sans-serif">' + options + '</select></label>'
      + '<label style="display:block;margin-top:6px;font-size:12px;color:#5d5850">무엇을'
      + '<select data-action style="width:100%;min-height:40px;margin-top:2px;padding:6px;border:1px solid #d9d4c7;border-radius:8px;font:14px system-ui,sans-serif"></select></label>'
      + '<p data-level style="margin:4px 0 0;font-size:12px;color:#1f4f7a"></p>'
      + '<label style="display:block;margin-top:6px;font-size:12px;color:#5d5850">지시 내용'
      + '<textarea data-instruction rows="3" placeholder="예: 교회 소개 문장을 더 쉽게 다듬는 초안을 만들어 주세요"'
      + ' style="width:100%;margin-top:2px;padding:8px;border:1px solid #d9d4c7;border-radius:8px;font:14px/1.5 system-ui,sans-serif;box-sizing:border-box"></textarea></label>'
      + '<button type="button" data-issue style="margin-top:6px;min-height:40px;padding:6px 14px;border:1px solid #1f4f7a;background:#1f4f7a;color:#fff;border-radius:8px;cursor:pointer;font:600 14px system-ui,sans-serif">지시 보내기</button>'
      + '<p style="margin:6px 0 0;font-size:12px;color:#5d5850">지시는 순번을 앞서지만 <strong>권한을 넓히지 않습니다</strong>. 보내면 위 승인 등급이 그대로 적용됩니다.</p>'
      + '</div>';
  }

  /** 행위 목록은 서버가 준 어휘에서만 채운다. 꾸며낸 이름은 전부 '사람 승인' 으로 떨어진다. */
  function fillActions(root) {
    const aiSelect = root.querySelector('[data-ai]');
    const actionSelect = root.querySelector('[data-action]');
    const levelLine = root.querySelector('[data-level]');
    if (!aiSelect || !actionSelect) return;
    const vocab = (data?.actions || {})[aiSelect.value] || null;
    if (!vocab) {
      actionSelect.innerHTML = '<option value="">확인필요 — 재량 묶음을 모릅니다</option>';
      if (levelLine) levelLine.textContent = '이 사이트AI 의 재량 묶음을 확인할 수 없습니다.';
      return;
    }
    const groups = [['autonomous', '사이트AI 혼자'], ['orchestrator', '총괄AI 승인'], ['owner', '최고관리자 승인']];
    actionSelect.innerHTML = groups.map(([key, label]) => {
      const items = vocab[key] || [];
      if (!items.length) return '';
      return '<optgroup label="' + esc(label) + '">'
        + items.map(a => '<option value="' + esc(a) + '" data-level="' + esc(key) + '">' + esc(a) + '</option>').join('')
        + '</optgroup>';
    }).join('');
    showLevel(root);
  }

  function showLevel(root) {
    const actionSelect = root.querySelector('[data-action]');
    const levelLine = root.querySelector('[data-level]');
    if (!actionSelect || !levelLine) return;
    const picked = actionSelect.options[actionSelect.selectedIndex];
    const level = picked?.dataset?.level || '';
    levelLine.textContent = level ? '승인 등급: ' + (LEVEL_KO[level] || level) : '';
  }

  function toggle() {
    if (panel) { closePanel(); return; }
    const doc = pill.ownerDocument || document;
    const c = counts();
    panel = doc.createElement('div');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '사이트AI 수신함');
    panel.style.cssText = 'position:fixed;top:56px;right:16px;z-index:8991;width:min(520px,calc(100vw - 32px));max-height:78vh;overflow:auto;padding:16px;background:#fff;border:1px solid #d9d4c7;border-radius:12px;box-shadow:0 18px 40px rgba(0,0,0,.14);font:14px/1.6 system-ui,sans-serif;color:#121212;box-sizing:border-box';

    const needsDecision = (data?.roster || []).filter(ai => ai.profileNeedsOwnerDecision);
    panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'
      + '<strong>사이트AI 수신함</strong>'
      + '<span style="font-size:12px;color:#5d5850">' + esc(data?.actor?.name || '') + '</span></div>'
      + (notice ? '<p style="margin:6px 0 0;padding:6px 8px;background:#f3f6f9;border-radius:8px;font-size:13px">' + esc(notice) + '</p>' : '')
      + loopHtml()
      + '<h4 style="margin:12px 0 0;font-size:13px;color:#1f4f7a">보고</h4>' + reportHtml(c.reports)
      + '<h4 style="margin:14px 0 0;font-size:13px;color:#1f4f7a">진행 중인 지시</h4>' + directiveHtml(c.directives)
      + '<h4 style="margin:14px 0 0;font-size:13px;color:#1f4f7a">지시 내리기</h4>' + formHtml()
      + (needsDecision.length
        ? '<p style="margin:12px 0 0;font-size:12px;color:#7a1f1f">재량 묶음이 아직 확정되지 않은 사이트 '
          + needsDecision.length + '곳: ' + esc(needsDecision.map(a => a.siteId).join(', '))
          + '. 가장 좁은 쪽으로 닫아 두었습니다 — 최고관리자 결정이 필요합니다.</p>'
        : '');

    panel.addEventListener('click', async event => {
      const ack = event.target.closest?.('[data-ack]');
      const cancel = event.target.closest?.('[data-cancel]');
      const issue = event.target.closest?.('[data-issue]');
      if (ack) { await send({ action: 'acknowledge_report', id: ack.dataset.ack }, '읽음 표시'); return; }
      if (cancel) { await send({ action: 'cancel_directive', id: cancel.dataset.cancel }, '지시 거두기'); return; }
      if (issue) {
        const aiId = panel.querySelector('[data-ai]')?.value || '';
        const directiveAction = panel.querySelector('[data-action]')?.value || '';
        const instruction = panel.querySelector('[data-instruction]')?.value || '';
        if (!instruction.trim()) { notice = '지시 내용을 적어 주세요.'; reopen(); return; }
        await send({ action: 'issue_directive', aiId, directiveAction, instruction }, '지시');
      }
    });
    panel.addEventListener('change', event => {
      if (event.target.matches?.('[data-ai]')) fillActions(panel);
      if (event.target.matches?.('[data-action]')) showLevel(panel);
    });

    doc.body.appendChild(panel);
    fillActions(panel);

    if (pill.style.position === 'static') {
      const rect = pill.getBoundingClientRect();
      const vw = doc.documentElement.clientWidth || 800;
      panel.style.top = Math.round(rect.bottom + 8) + 'px';
      panel.style.right = 'auto';
      panel.style.left = Math.max(16, Math.min(Math.round(rect.left), vw - 536)) + 'px';
    }
  }

  function reopen() {
    closePanel();
    toggle();
  }

  async function send(body, label) {
    let result = null;
    try { result = await api('POST', body); } catch { result = null; }
    if (!result) {
      notice = label + '을(를) 보내지 못했습니다. 다시 로그인했는지 확인해 주세요.';
    } else if (result.ok && result.payload?.ok) {
      const level = result.payload.requiredApproval;
      notice = label + ' 완료' + (level ? ' — 승인 등급: ' + (LEVEL_KO[level] || level) : '') + '.';
    } else {
      // 거부 이유를 그대로 보여준다. '실패했습니다' 만으로는 원인을 찾을 수 없다.
      const reason = result.payload?.reason || result.payload?.result?.reason || result.payload?.code || ('HTTP ' + result.status);
      notice = label + ' 거부: ' + reason;
    }
    await refresh();
    reopen();
  }

  async function refresh() {
    try {
      const result = await api('GET');
      data = result?.ok ? result.payload : null;
    } catch { data = null; }
    render();
  }

  refresh();
  setInterval(place, 1500);
  setInterval(() => { if (!panel) refresh(); }, 10 * 60000);
})();
