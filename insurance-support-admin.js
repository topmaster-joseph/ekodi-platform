// EKODI Insurance admin · 고객지원 안내 관리 (INS-ADMIN-SUPPORT-001)
// Read-only view over the single sources used by ekodi.kr/insurance/support:
//   /insurance/support-tasks.js  (17 services × 10 guide fields, official links)
//   /insurance/i18n-catalog.js   (reviewed language catalog, planned locales)
// Tabs: 업무별 공식 링크 · 안내문 공유 · 다국어 현황 · 지원센터 점검.
// Nothing here edits insurer procedures or legal copy: those changes go through
// a reviewed PR (super administrator + insurer review where required).
(() => {
  'use strict';
  const BASE = 'https://ekodi.kr/insurance';
  const SOURCES = ['/insurance/support-tasks.js', '/insurance/i18n-catalog.js', '/insurance/qrcode.js'];
  const TABS = [
    ['links', '업무별 공식 링크'],
    ['share', '안내문 공유'],
    ['notices', '공지사항'],
    ['i18n', '다국어 현황'],
    ['checks', '지원센터 점검']
  ];
  let active = 'links';
  const host = () => document.querySelector('#insuranceAdminSection');
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) if (child != null && child !== false) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    return node;
  };
  function loadScript(src) {
    return new Promise((resolve) => {
      if (document.querySelector(`script[data-ins-admin-src="${src}"]`)) return resolve(true);
      const script = el('script', { src, defer: true, charset: 'utf-8', 'data-ins-admin-src': src });
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.append(script);
    });
  }
  const data = () => window.EKODI_INSURANCE_SUPPORT || null;
  const catalog = () => window.EKODI_INSURANCE_I18N || null;
  const taskUrl = (id, lang) => `${BASE}/support${lang === 'en' ? '?lang=en' : ''}${id ? `#${id}` : ''}`;
  async function copy(text, status) {
    try { await navigator.clipboard.writeText(text); status.textContent = '복사했습니다.'; }
    catch { status.textContent = '복사하지 못했습니다. 직접 선택해 복사해 주세요.'; }
  }
  function linksPanel() {
    const d = data();
    if (!d) return el('p', { class: 'insurance-admin-empty' }, '고객지원 업무 자료를 불러오지 못했습니다.');
    const cat = Object.fromEntries((d.CATEGORIES || []).map((c) => [c.id, c.ko]));
    const authLabel = { required: '본인인증 필요', depends: '채널별 상이', report: '전화 접수' };
    const rows = (d.TASKS || []).map((task) => el('tr', {},
      el('td', {}, cat[task.category] || task.category),
      el('td', {}, el('strong', {}, task.title.ko), el('br'), el('small', {}, task.title.en)),
      el('td', {}, authLabel[task.auth] || task.auth),
      el('td', {}, el('a', { href: taskUrl(task.id, 'ko'), target: '_blank', rel: 'noopener' }, '한국어'), ' · ', el('a', { href: taskUrl(task.id, 'en'), target: '_blank', rel: 'noopener' }, 'English'))
    ));
    return el('div', {},
      el('p', { class: 'ins-support-admin-note' }, `공식 채널: `, el('a', { href: d.OFFICIAL.web, target: '_blank', rel: 'noopener noreferrer' }, d.OFFICIAL.web), ' · ', el('a', { href: d.OFFICIAL.mobile, target: '_blank', rel: 'noopener noreferrer' }, d.OFFICIAL.mobile), ` · 고객센터 ${d.OFFICIAL.callCenter} · 확인일 ${d.OFFICIAL.checkedAt}`),
      el('p', { class: 'ins-support-admin-note' }, '업무별 세부(딥) 링크는 공식 확인 전까지 노출하지 않고 공식 홈·모바일·고객센터로 연결합니다(확인필요). 링크 상태는 매주 「보험 고객지원 점검」에서 자동 확인합니다.'),
      el('div', { class: 'ins-support-admin-table' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, '분류'), el('th', {}, '업무'), el('th', {}, '본인인증'), el('th', {}, '에코디 안내 주소'))), el('tbody', {}, rows))));
  }
  function sharePanel() {
    const d = data();
    if (!d) return el('p', { class: 'insurance-admin-empty' }, '고객지원 업무 자료를 불러오지 못했습니다.');
    const status = el('span', { class: 'ins-support-admin-status', role: 'status', 'aria-live': 'polite' });
    const select = el('select', { 'aria-label': '업무 선택' }, el('option', { value: '' }, '고객지원센터 전체'), (d.TASKS || []).map((task) => el('option', { value: task.id }, task.title.ko)));
    const lang = el('select', { 'aria-label': '안내 언어' }, el('option', { value: 'ko' }, '한국어'), el('option', { value: 'en' }, 'English'));
    const url = el('input', { type: 'text', readonly: true, 'aria-label': '공유 주소' });
    const qr = el('div', { class: 'ins-support-admin-qr' });
    const refresh = () => {
      url.value = taskUrl(select.value, lang.value);
      qr.replaceChildren();
      if (typeof window.qrcode === 'function') {
        try { const code = window.qrcode(0, 'M'); code.addData(url.value); code.make(); qr.append(el('img', { src: code.createDataURL(4, 2), width: '148', height: '148', alt: '공유 주소 QR 코드' })); } catch {}
      }
    };
    select.addEventListener('change', refresh); lang.addEventListener('change', refresh); refresh();
    return el('div', {},
      el('p', { class: 'ins-support-admin-note' }, '고객에게 보낼 업무별 안내 주소입니다. 문구가 들어간 안내문은 고객지원센터의 「고객 안내문 만들기」에서 문자·이메일·카카오톡 등으로 보낼 수 있습니다.'),
      el('div', { class: 'ins-support-admin-row' }, select, lang),
      el('div', { class: 'ins-support-admin-row' }, url, el('button', { type: 'button', class: 'secondary', onclick: () => copy(url.value, status) }, '주소 복사'), el('a', { class: 'secondary', href: `${BASE}/support#agent-support`, target: '_blank', rel: 'noopener' }, '안내문 만들기 열기 ↗'), status),
      qr);
  }
  // INS-CONTENT-001: notices/FAQ editor backed by the insurance API (central admin session).
  const token = () => { try { return sessionStorage.getItem('ekodi-auth-token') || ''; } catch { return ''; } };
  async function api(path, options = {}) {
    const headers = new Headers(options.headers || {});
    if (token()) headers.set('authorization', `Bearer ${token()}`);
    if (options.body) headers.set('content-type', 'application/json');
    const response = await fetch(`${location.origin}/api/insurance/admin/support/content${path}`, { ...options, headers, cache: 'no-store' });
    let data = {}; try { data = await response.json(); } catch {}
    if (!response.ok) throw new Error(data.message || data.error || `보험 운영 API ${response.status}`);
    return data;
  }
  const STATUS_LABEL = { draft: '초안', review: '검토 대기', published: '공개', archived: '보관' };
  const ERRORS = { english_required_before_publish: '영어 제목·본문을 채워야 공개할 수 있습니다.', sensitive_content_requires_approval: '보험업무 절차·법적 문구는 「검토 확인」을 체크한 뒤 공개할 수 있습니다.', korean_title_and_body_required: '한국어 제목과 본문은 필수입니다.', personal_identifier_not_allowed: '주민·외국인등록번호나 카드번호 형식은 넣을 수 없습니다.', support_content_migration_pending: '보험 API 데이터베이스 업데이트(0007) 적용 전입니다.', admin_session_required: '관리자 로그인 후 사용할 수 있습니다.' };
  const friendly = (error) => ERRORS[error?.message] || error?.message || '처리하지 못했습니다.';
  function editor(status, refresh, item = null) {
    const form = el('form', { class: 'ins-content-form' },
      el('div', { class: 'ins-support-admin-row' },
        el('select', { name: 'kind', 'aria-label': '종류' }, el('option', { value: 'notice' }, '공지사항'), el('option', { value: 'faq' }, '자주 묻는 질문')),
        el('input', { name: 'date', type: 'date', 'aria-label': '게시일', value: item?.date || new Date().toISOString().slice(0, 10) }),
        el('label', {}, el('input', { type: 'checkbox', name: 'sensitive' }), ' 보험업무 절차·법적 문구 포함(공개 전 검토 확인 필요)')),
      el('input', { name: 'titleKo', maxlength: '160', placeholder: '한국어 제목 (FAQ는 질문)', required: true, value: item?.title?.ko || '' }),
      el('textarea', { name: 'bodyKo', rows: '3', maxlength: '2000', placeholder: '한국어 본문 (FAQ는 답변)', required: true }, item?.body?.ko || ''),
      el('input', { name: 'titleEn', maxlength: '200', placeholder: 'English title', value: item?.title?.en || '' }),
      el('textarea', { name: 'bodyEn', rows: '3', maxlength: '2400', placeholder: 'English body' }, item?.body?.en || ''),
      el('p', { class: 'ins-support-admin-note' }, '저장하면 초안(또는 검토 대기)이 되고, 목록에서 「공개」를 눌러야 고객지원센터에 나타납니다. 개인정보는 넣지 마세요.'),
      el('div', { class: 'ins-support-admin-row' }, el('button', { type: 'submit', class: 'primary' }, item ? '수정 저장' : '초안 저장')));
    if (item) { form.elements.kind.value = item.kind; form.elements.sensitive.checked = Boolean(item.sensitive); }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const f = form.elements;
      const id = item?.id || `sc_${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      try {
        await api(`/${id}`, { method: 'PUT', body: JSON.stringify({ kind: f.kind.value, date: f.date.value, sensitive: f.sensitive.checked, title: { ko: f.titleKo.value, en: f.titleEn.value }, body: { ko: f.bodyKo.value, en: f.bodyEn.value } }) });
        status.textContent = '저장했습니다. 공개하려면 목록에서 「공개」를 누르세요.'; refresh();
      } catch (error) { status.textContent = friendly(error); }
    });
    return form;
  }
  function noticesPanel() {
    const d = data();
    const status = el('p', { class: 'ins-support-admin-status', role: 'status', 'aria-live': 'polite' });
    const listHost = el('div', {}, el('p', { class: 'insurance-admin-empty' }, '관리자 공지·FAQ를 불러오는 중입니다.'));
    const formHost = el('div', {});
    const logHost = el('div', {});
    async function setStatus(item, next) {
      let approve = false;
      if (next === 'published' && item.sensitive) {
        approve = window.confirm('보험업무 절차·법적 문구가 포함된 항목입니다. 내용을 검토했고 공개를 승인합니까? (승인자로 기록됩니다)');
        if (!approve) return;
      }
      try { await api(`/${item.id}/status`, { method: 'PUT', body: JSON.stringify({ status: next, approve }) }); status.textContent = `${STATUS_LABEL[next]} 처리했습니다.`; refresh(); }
      catch (error) { status.textContent = friendly(error); }
    }
    async function refresh() {
      try {
        const result = await api('');
        const items = result.items || [];
        listHost.replaceChildren(items.length ? el('div', { class: 'ins-support-admin-table' }, el('table', {},
          el('thead', {}, el('tr', {}, el('th', {}, '종류'), el('th', {}, '게시일'), el('th', {}, '제목'), el('th', {}, '상태'), el('th', {}, '작업'))),
          el('tbody', {}, items.map((item) => el('tr', {},
            el('td', {}, item.kind === 'faq' ? 'FAQ' : '공지'), el('td', {}, item.date),
            el('td', {}, el('strong', {}, item.title.ko), el('br'), el('small', {}, item.title.en || '(영어 미입력)')),
            el('td', {}, STATUS_LABEL[item.status] || item.status, item.sensitive ? ' · 검토필요 문구' : '', item.approvedBy ? el('br') : null, item.approvedBy ? el('small', {}, `승인 ${item.approvedBy}`) : null),
            el('td', {},
              el('button', { type: 'button', class: 'secondary', onclick: () => formHost.replaceChildren(editor(status, refresh, item)) }, '수정'), ' ',
              item.status !== 'published' ? el('button', { type: 'button', class: 'secondary', onclick: () => setStatus(item, 'published') }, '공개') : el('button', { type: 'button', class: 'secondary', onclick: () => setStatus(item, 'archived') }, '내리기')))))))
          : el('p', { class: 'insurance-admin-empty' }, '관리자가 등록한 공지·FAQ가 아직 없습니다.'));
        logHost.replaceChildren(el('details', {}, el('summary', {}, `변경이력 (최근 ${Math.min((result.audit || []).length, 100)}건)`),
          el('ul', { class: 'ins-support-admin-checks' }, (result.audit || []).map((a) => el('li', {}, `${a.at.replace('T', ' ').slice(0, 16)} · ${a.actor} · ${a.action} · ${a.content_id}`)))));
      } catch (error) { listHost.replaceChildren(el('p', { class: 'insurance-admin-empty' }, friendly(error))); }
    }
    refresh();
    const builtIn = d?.NOTICES || [];
    return el('div', {},
      el('p', { class: 'ins-support-admin-note' }, '여기서 등록·공개한 공지와 FAQ는 고객지원센터 「자주 묻는 질문」 탭과 첫 화면에 한·영으로 바로 나타납니다. 모든 저장·공개·내리기는 변경이력에 남습니다.'),
      el('div', { class: 'ins-support-admin-row' }, el('button', { type: 'button', class: 'primary', onclick: () => formHost.replaceChildren(editor(status, refresh)) }, '새 공지·FAQ 쓰기')),
      formHost, status, listHost, logHost,
      el('details', {}, el('summary', {}, `기본 공지 ${builtIn.length}건 (코드에 포함, 수정은 PR)`),
        el('ul', { class: 'ins-support-admin-checks' }, builtIn.map((n) => el('li', {}, `${n.date} · ${n.title.ko}`, ' — ', el('a', { href: `${BASE}/support#notice-${n.id}`, target: '_blank', rel: 'noopener' }, '열기'))))));
  }
  function i18nPanel() {
    const c = catalog();
    if (!c) return el('p', { class: 'insurance-admin-empty' }, '다국어 카탈로그를 불러오지 못했습니다.');
    const items = Object.keys(c.catalogs?.en?.text || {}).length;
    const review = c.review || {};
    const locales = [...(c.nativeLocales || []).map((l) => [l, l === c.sourceLocale ? '원문' : '공개', review[l]?.status || '-']), ...(c.plannedLocales || []).map((l) => [l, '예정(카탈로그 없음)', '-'])];
    return el('div', {},
      el('p', { class: 'ins-support-admin-note' }, `카탈로그 버전 ${c.version || '-'} · 영어 번역 항목 ${items || '확인필요'}개 · 법률·계약 문구는 ${review.en?.legalCopy === 'requires-admin-approval' ? '최고관리자 승인 후 공개' : '검토 필요'}`),
      el('div', { class: 'ins-support-admin-table' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, '언어'), el('th', {}, '상태'), el('th', {}, '검토'))), el('tbody', {}, locales.map(([l, s, r]) => el('tr', {}, el('td', {}, l), el('td', {}, s), el('td', {}, r)))))),
      el('p', { class: 'ins-support-admin-note' }, '새 언어는 검토된 카탈로그를 추가하는 PR로만 공개합니다. 누락 번역은 매주 점검과 CI 커버리지 검사(100% 기준)에서 확인합니다.'));
  }
  function checksPanel() {
    const d = data();
    const checks = [
      ['독립 서비스 고지', '에코디보험은 롯데손해보험 공식 홈페이지가 아님을 모든 지원 화면에 표시'],
      ['대리처리 금지', '본인인증·동의·전자서명 업무를 설계사·AI가 대신하지 않음'],
      ['수집 금지 정보', '주민등록번호·외국인등록번호·인증번호·비밀번호·카드번호·상세 의료정보 입력란 없음'],
      ['미확인 정보 비노출', '공식 확인되지 않은 전화번호·운영시간·딥링크 미노출(확인필요 표시)'],
      ['AI 경계', 'AI는 계약 변경·보장/지급/승인 확정을 하지 않고 공식 업무 페이지로 안내'],
      ['설계사 전화', '검증·공개된 프로필의 공개 연락처만 「담당 설계사 전화」로 노출'],
      ['정기 점검', '매주 공식 링크·운영 주소·번역 커버리지 자동 점검(보험 고객지원 점검 워크플로)']
    ];
    return el('div', {},
      el('p', { class: 'ins-support-admin-note' }, `업무 자료 버전 ${d?.version || '확인필요'} · 업무 ${d?.TASKS?.length ?? '확인필요'}개`),
      el('ul', { class: 'ins-support-admin-checks' }, checks.map(([k, v]) => el('li', {}, el('strong', {}, k), ' — ', v))),
      el('p', { class: 'ins-support-admin-note' }, el('a', { href: 'https://github.com/topmaster-joseph/ekodi-platform/actions/workflows/insurance-support-watch.yml', target: '_blank', rel: 'noopener noreferrer' }, '최근 점검 결과 보기 ↗')));
  }
  function render(card) {
    const body = card.querySelector('[data-ins-support-body]');
    for (const button of card.querySelectorAll('[data-ins-support-tab]')) button.setAttribute('aria-selected', String(button.dataset.insSupportTab === active));
    const panel = { links: linksPanel, share: sharePanel, notices: noticesPanel, i18n: i18nPanel, checks: checksPanel }[active];
    body.replaceChildren(panel());
  }
  function install() {
    const root = host();
    if (!root || root.dataset.supportAdminReady === 'true') return false;
    root.dataset.supportAdminReady = 'true';
    const card = el('section', { class: 'insurance-admin-card ins-support-admin', id: 'insuranceSupportAdmin', 'aria-labelledby': 'insSupportAdminTitle' },
      el('div', { class: 'ins-support-admin-head' }, el('div', {}, el('p', {}, 'LOTTE CUSTOMER SUPPORT · KO/EN'), el('h3', { id: 'insSupportAdminTitle' }, '고객지원 안내 관리'), el('span', {}, '고객지원센터(ekodi.kr/insurance/support)의 업무 안내·공유 주소·다국어·준수 상태를 한 화면에서 확인합니다.')), el('a', { class: 'secondary', href: `${BASE}/support`, target: '_blank', rel: 'noopener' }, '고객지원센터 열기 ↗')),
      el('div', { class: 'ins-support-admin-tabs', role: 'tablist' }, TABS.map(([id, label]) => el('button', { type: 'button', role: 'tab', 'data-ins-support-tab': id, onclick: () => { active = id; render(card); } }, label))),
      el('div', { 'data-ins-support-body': '' }, el('p', { class: 'insurance-admin-empty' }, '불러오는 중입니다.')));
    root.append(card);
    Promise.all(SOURCES.map(loadScript)).then(() => render(card));
    return true;
  }
  if (!install()) {
    const observer = new MutationObserver(() => { if (install()) observer.disconnect(); });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
