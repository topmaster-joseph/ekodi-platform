(() => {
  'use strict';
  const DATA = window.EKODI_INSURANCE_SUPPORT;
  const root = document.getElementById('supportRoot');
  if (!DATA || !root) return;
  const BASE = location.pathname.startsWith('/insurance') ? '/insurance' : '';
  const PHONE_RE = /^(?:0\d{1,2}-?\d{3,4}-?\d{4}|1\d{3}-?\d{4})$/;
  let agentPhone = '';

  const i18n = () => window.EKODIInsuranceI18n;
  const lang = () => { const forced = window.__EKODI_INSURANCE_FORCE_LANG; if (forced === 'en' || forced === 'ko') return forced; return i18n()?.lang?.() === 'en' ? 'en' : 'ko'; };
  const L = (pair) => (pair && typeof pair === 'object' ? (pair[lang()] || pair.ko || '') : String(pair || ''));
  const T = (ko, en) => (lang() === 'en' ? en : ko);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === false || value == null) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) if (child != null && child !== false) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    return node;
  };
  const ext = (href, label, cls = 'secondary') => el('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer' }, label, ' ↗');

  function shareUrl(taskId) {
    const url = new URL(`${location.origin}${BASE}/support`);
    if (lang() === 'en') url.searchParams.set('lang', 'en');
    if (taskId) url.hash = taskId;
    return url.toString();
  }
  function guideText(task) {
    const lines = [];
    if (task) {
      lines.push(`[${L(task.title)}]`, L(task.summary), '');
      lines.push(T('신청 방법', 'How to apply') + ':');
      task.steps.forEach((step, index) => lines.push(`${index + 1}. ${L(step)}`));
      lines.push('', T('주의', 'Note') + ': ' + L(task.cautions));
    } else {
      lines.push(T('롯데손해보험 고객지원 안내', 'LOTTE Insurance customer support guide'));
    }
    lines.push('', `${T('공식 홈페이지', 'Official website')}: ${DATA.OFFICIAL.web}`, `${T('모바일', 'Mobile')}: ${DATA.OFFICIAL.mobile}`, `${T('고객센터', 'Customer service')}: ${DATA.OFFICIAL.callCenter}`);
    lines.push(`${T('에코디 안내', 'EKODI guide')}: ${shareUrl(task?.id)}`);
    lines.push('', T('본인인증·비밀번호·외국인등록번호는 누구에게도 보내지 마세요.', 'Never send verification codes, passwords or registration numbers to anyone.'));
    return lines.join('\n');
  }
  async function copyText(text, statusNode) {
    try {
      await navigator.clipboard.writeText(text);
      if (statusNode) statusNode.textContent = T('복사했습니다.', 'Copied.');
    } catch {
      if (statusNode) statusNode.textContent = T('복사하지 못했습니다. 주소를 길게 눌러 복사해 주세요.', 'Could not copy. Long-press the address to copy it.');
    }
  }
  async function shareGuide(task, statusNode) {
    const data = { title: task ? L(task.title) : T('롯데손해보험 고객지원 안내', 'LOTTE Insurance customer support'), text: guideText(task), url: shareUrl(task?.id) };
    if (navigator.share) {
      try { await navigator.share(data); return; } catch (error) { if (error?.name === 'AbortError') return; }
    }
    await copyText(`${data.text}`, statusNode);
  }
  // INS-QR-001: QR code for a guide link, drawn locally (qrcode.js, MIT, Kazuhiko Arase, qrcode-generator 2.0.4).
  // Nothing is sent to a third-party QR service; the image is a data: URL.
  function qrImage(url) {
    if (typeof window.qrcode !== 'function') return null;
    try {
      const code = window.qrcode(0, 'M');
      code.addData(url);
      code.make();
      return el('img', { class: 'share-qr', src: code.createDataURL(5, 2), width: '180', height: '180', alt: T('안내 링크 QR 코드', 'QR code for this guide link') });
    } catch { return null; }
  }
  function qrToggle(getUrl, holder) {
    return el('button', { type: 'button', class: 'secondary', 'aria-expanded': 'false', onclick: (event) => {
      const button = event.currentTarget;
      if (holder.childElementCount) { holder.replaceChildren(); button.setAttribute('aria-expanded', 'false'); return; }
      const url = getUrl();
      const image = qrImage(url);
      if (!image) { holder.textContent = T('QR 코드를 만들 수 없습니다. 링크 복사를 이용해 주세요.', 'Could not create a QR code. Please use Copy Link.'); return; }
      holder.replaceChildren(image, el('p', { class: 'share-qr-url' }, url));
      button.setAttribute('aria-expanded', 'true');
    } }, T('QR 코드', 'QR Code'));
  }
  function shareBar(task) {
    const status = el('span', { class: 'share-status', role: 'status', 'aria-live': 'polite' });
    const qrHolder = el('div', { class: 'share-qr-holder' });
    return el('div', { class: 'share-bar' },
      el('button', { type: 'button', class: 'secondary', onclick: () => shareGuide(task, status) }, T('안내 공유', 'Share This Guide')),
      el('button', { type: 'button', class: 'secondary', onclick: () => copyText(shareUrl(task?.id), status) }, T('링크 복사', 'Copy Link')),
      qrToggle(() => shareUrl(task?.id), qrHolder),
      status, qrHolder);
  }
  function contactButtons() {
    const agent = agentPhone
      ? el('a', { class: 'secondary', href: `tel:${agentPhone.replace(/-/g, '')}` }, T('담당 설계사 전화', 'Call My Agent'))
      : el('a', { class: 'secondary', href: `${BASE}/advisor#consult`, title: T('공개 검증된 설계사 번호가 등록되면 바로 전화할 수 있습니다.', 'A direct call button appears once a verified agent number is published.') }, T('담당 설계사 연락', 'Contact My Agent'));
    return el('div', { class: 'hero-actions contact-actions' },
      ext(DATA.OFFICIAL.web, T('공식 홈페이지', 'Official Website'), 'primary'),
      ext(DATA.OFFICIAL.mobile, T('직접 신청하기', 'Apply Online')),
      el('a', { class: 'secondary', href: DATA.OFFICIAL.callCenterTel }, T('고객센터 전화', 'Call Customer Service'), ` ${DATA.OFFICIAL.callCenter}`),
      agent,
      el('a', { class: 'secondary', href: `${BASE}/advisor#consult` }, T('상담 요청', 'Request Assistance')));
  }
  function notice() {
    const paragraphs = lang() === 'en' ? DATA.NOTICE.en : DATA.NOTICE.ko;
    return el('article', { class: 'support-notice', id: 'important-notice', 'aria-labelledby': 'noticeTitle' },
      el('h2', { id: 'noticeTitle' }, lang() === 'en' ? DATA.NOTICE.titleEn : DATA.NOTICE.titleKo),
      paragraphs.map((text) => el('p', {}, text)));
  }
  function taskDetail(task) {
    const auth = DATA.AUTH[task.auth];
    const agent = DATA.AGENT[task.agent];
    const isEmergency = task.category === 'emergency';
    return el('article', { class: `task-card task-detail${isEmergency ? ' is-emergency' : ''}`, id: `task-${task.id}`, 'data-task': task.id, role: 'tabpanel', tabindex: '-1' },
      el('header', {}, el('h3', {}, L(task.title)), el('small', { lang: lang() === 'en' ? 'ko' : 'en' }, lang() === 'en' ? task.title.ko : task.title.en)),
      el('p', { class: 'task-summary' }, L(task.summary)),
      task.auth === 'required' ? el('p', { class: 'task-auth-note' }, T('본인인증·동의·전자서명은 설계사가 대신할 수 없습니다. ', 'Your agent cannot complete verification, consent or e-signatures for you. '), el('a', { href: '#support', 'data-tab-link': 'support' }, T('중요 안내 보기', 'Read the notice'))) : null,
      el('dl', { class: 'task-facts' },
        el('div', {}, el('dt', {}, T('신청 가능한 사람', 'Who can apply')), el('dd', {}, L(task.who))),
        el('div', {}, el('dt', {}, T('본인인증', 'Identity verification')), el('dd', {}, L(auth))),
        el('div', {}, el('dt', {}, T('설계사 지원 범위', 'What your agent can do')), el('dd', {}, L(agent))),
        el('div', {}, el('dt', {}, T('필요한 서류', 'Documents')), el('dd', {}, el('ul', {}, task.documents.map((doc) => el('li', {}, L(doc)))))),
        el('div', {}, el('dt', {}, T('신청 방법', 'How to apply')), el('dd', {}, el('ol', {}, task.steps.map((step) => el('li', {}, L(step)))))),
        el('div', {}, el('dt', {}, T('공식 신청', 'Official channel')), el('dd', { class: 'task-links' },
          isEmergency ? el('a', { class: 'primary', href: DATA.OFFICIAL.callCenterTel }, T('지금 전화', 'Call now'), ` ${DATA.OFFICIAL.callCenter}`) : ext(DATA.OFFICIAL.mobile, T('모바일 홈페이지', 'Mobile website')),
          ext(DATA.OFFICIAL.web, T('공식 홈페이지', 'Official website')))),
        el('div', {}, el('dt', {}, T('고객센터', 'Customer service')), el('dd', {}, el('a', { href: DATA.OFFICIAL.callCenterTel }, DATA.OFFICIAL.callCenter), ' · ', T('운영시간은 공식 안내 확인(확인필요)', 'Check official hours (to be confirmed)'))),
        el('div', { class: 'task-caution' }, el('dt', {}, T('주의사항·효력 시점', 'Cautions & effective time')), el('dd', {}, L(task.cautions)))),
      shareBar(task));
  }
  function composer() {
    const status = el('span', { class: 'share-status', role: 'status', 'aria-live': 'polite' });
    const select = el('select', { id: 'composerTask', 'aria-label': T('업무 선택', 'Choose a service') }, el('option', { value: '' }, T('전체 안내', 'General guide')), DATA.TASKS.map((task) => el('option', { value: task.id }, L(task.title))));
    const langSelect = el('select', { id: 'composerLang', 'aria-label': T('안내 언어', 'Guide language') }, el('option', { value: 'ko' }, '한국어'), el('option', { value: 'en' }, 'English'));
    langSelect.value = lang();
    const output = el('textarea', { id: 'composerOutput', rows: '9', readonly: true, 'aria-label': T('고객용 안내문', 'Customer message') });
    const current = () => DATA.TASKS.find((task) => task.id === select.value) || null;
    const refresh = () => {
      const wanted = langSelect.value;
      const restore = window.__EKODI_INSURANCE_FORCE_LANG;
      window.__EKODI_INSURANCE_FORCE_LANG = wanted;
      output.value = guideText(current());
      window.__EKODI_INSURANCE_FORCE_LANG = restore;
      sms.href = `sms:?&body=${encodeURIComponent(output.value)}`;
      mail.href = `mailto:?subject=${encodeURIComponent(current() ? L(current().title) : 'LOTTE Insurance')}&body=${encodeURIComponent(output.value)}`;
    };
    const composerQr = el('div', { class: 'share-qr-holder' });
    const sms = el('a', { class: 'secondary', href: 'sms:' }, T('문자로 보내기', 'Send by SMS'));
    const mail = el('a', { class: 'secondary', href: 'mailto:' }, T('이메일', 'Email'));
    select.addEventListener('change', () => { composerQr.replaceChildren(); refresh(); }); langSelect.addEventListener('change', () => { composerQr.replaceChildren(); refresh(); });
    const section = el('section', { class: 'section composer', id: 'agent-tool', 'aria-labelledby': 'composerTitle' },
      el('div', { class: 'section-head' }, el('p', { class: 'eyebrow' }, 'AGENT SHARE TOOL'), el('h2', { id: 'composerTitle' }, T('고객 안내문 만들기', 'Create a customer message'))),
      el('p', { class: 'muted' }, T('업무와 언어를 고르면 공식 주소와 에코디 안내 주소가 들어간 안내문이 만들어집니다. 개인정보는 넣지 않으며, 보내는 사람의 휴대폰·메일에서 직접 발송됩니다.', 'Pick a service and language to generate a message with the official and EKODI guide links. No personal data is included; it is sent from your own phone or email app.')),
      el('div', { class: 'composer-row' }, select, langSelect), output,
      el('div', { class: 'share-bar' },
        el('button', { type: 'button', class: 'primary', onclick: () => copyText(output.value, status) }, T('안내문 복사', 'Copy message')),
        el('button', { type: 'button', class: 'secondary', onclick: async () => { if (navigator.share) { try { await navigator.share({ text: output.value }); } catch {} } else copyText(output.value, status); } }, T('카카오톡 등으로 공유', 'Share via KakaoTalk, etc.')),
        sms, mail, qrToggle(() => { const wanted = langSelect.value; const restore = window.__EKODI_INSURANCE_FORCE_LANG; window.__EKODI_INSURANCE_FORCE_LANG = wanted; const url = shareUrl(current()?.id); window.__EKODI_INSURANCE_FORCE_LANG = restore; return url; }, composerQr), status), composerQr);
    queueMicrotask(refresh);
    return section;
  }
  const PRIMARY = ['support', 'self-service', 'emergency', 'agent-support', 'faq'];
  const PRIMARY_LABELS = { support: ['고객지원', 'Customer Support'], 'self-service': ['직접 신청', 'Self-Service'], emergency: ['사고접수·긴급출동', 'Emergency Assistance'], 'agent-support': ['설계사 상담', 'Agent Support'], faq: ['자주 묻는 질문', 'FAQ'] };
  const SELF_CATEGORIES = () => DATA.CATEGORIES.filter((cat) => cat.id !== 'emergency');
  const mobile = () => window.matchMedia('(max-width: 720px)').matches;
  const state = { tab: 'support', category: 'car', task: { car: null, contract: null, payment: null, claim: null, documents: null, emergency: null } };
  const ALIASES = { 'customer-support': 'support', 'agent-tool': 'agent-support', 'important-notice': 'support' };

  function readHash() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
    const id = raw.replace(/^task-/, '');
    const task = DATA.TASKS.find((item) => item.id === id);
    if (task) {
      state.tab = task.category === 'emergency' ? 'emergency' : 'self-service';
      if (task.category !== 'emergency') state.category = task.category;
      state.task[task.category] = task.id;
      return;
    }
    if (id.startsWith('notice-')) { state.tab = 'faq'; queueMicrotask(() => { const n = document.getElementById(id); if (n) { n.open = true; n.scrollIntoView({ block: 'start' }); } }); return; }
    if (DATA.CATEGORIES.some((cat) => cat.id === id && id !== 'emergency')) { state.tab = 'self-service'; state.category = id; return; }
    const tab = ALIASES[id] || id;
    if (PRIMARY.includes(tab)) state.tab = tab;
  }
  function go(hash, { replace = false } = {}) {
    try { history[replace ? 'replaceState' : 'pushState'](history.state, '', `${location.pathname}${location.search}#${hash}`); } catch {}
    readHash(); render(); document.getElementById('supportPanels')?.scrollIntoView({ block: 'start' });
  }
  function tabButton(id, label, active, onSelect, extra = {}) {
    return el('button', { type: 'button', role: 'tab', class: `sub-tab${active ? ' is-active' : ''}`, 'aria-selected': String(active), 'data-tab': id, onclick: onSelect, ...extra }, label);
  }
  function taskTabs(category) {
    const tasks = DATA.TASKS.filter((task) => task.category === category);
    if (!state.task[category] && !mobile()) state.task[category] = tasks[0]?.id || null;
    const selected = tasks.find((task) => task.id === state.task[category]) || null;
    return el('div', { class: 'task-tabs-wrap' },
      el('div', { class: 'sub-tabs task-tabs', role: 'tablist', 'aria-label': T('세부 업무', 'Services') },
        tasks.map((task) => tabButton(task.id, L(task.title), task.id === selected?.id, () => go(task.id)))),
      selected ? taskDetail(selected) : el('p', { class: 'tab-hint' }, T('위에서 업무를 누르면 안내가 표시됩니다.', 'Tap a service above to see the guide.')));
  }
  function panelSupport() {
    return el('div', { class: 'tab-panel', id: 'support', role: 'tabpanel' },
      el('p', { class: 'lead' }, T('필요한 업무를 고르면 누가, 어디서, 어떻게 신청하는지 바로 보입니다. 업무별 링크를 그대로 공유할 수 있습니다.', 'Pick a service to see who can apply, where, and how. Every service has its own link you can share.')),
      contactButtons(), notice(), noticeList(1),
      el('div', { class: 'quick-grid' }, [...SELF_CATEGORIES(), DATA.CATEGORIES.find((cat) => cat.id === 'emergency')].map((cat) =>
        el('button', { type: 'button', class: `quick-card${cat.id === 'emergency' ? ' is-emergency' : ''}`, onclick: () => go(cat.id === 'emergency' ? 'emergency' : cat.id) },
          el('strong', {}, L(cat)), el('small', {}, DATA.TASKS.filter((task) => task.category === cat.id).map((task) => L(task.title)).join(' · '))))),
      el('p', { class: 'boundary' }, T('에코디보험은 롯데손해보험 본사의 공식 홈페이지가 아닌 독립적인 고객지원 및 설계사 상담 서비스입니다. 계약별 처리 방법과 효력은 보험회사의 최신 공식 안내가 우선합니다.', 'EKODI Insurance is an independent customer-support and agent-consultation service, not LOTTE Insurance’s official website. The insurer’s current official instructions always prevail.')),
      shareBar(null));
  }
  function panelSelf() {
    return el('div', { class: 'tab-panel', id: 'self-service', role: 'tabpanel' },
      el('p', { class: 'muted' }, T('업무에 따라 홈페이지·모바일·고객센터, 적법한 대리 신청 또는 설계사 지원 가능 여부가 다릅니다.', 'Depending on the service, the website, mobile site, customer center, lawful representation or agent support may apply.')),
      el('div', { class: 'sub-tabs category-tabs', role: 'tablist', 'aria-label': T('업무 분류', 'Categories') },
        SELF_CATEGORIES().map((cat) => tabButton(cat.id, L(cat), cat.id === state.category, () => go(cat.id)))),
      taskTabs(state.category));
  }
  function panelEmergency() {
    return el('div', { class: 'tab-panel', id: 'emergency', role: 'tabpanel' },
      el('a', { class: 'emergency-strip is-inline', href: DATA.OFFICIAL.callCenterTel }, '🚨 ', T('사고·긴급출동은 지금 전화하세요', 'Accident or breakdown? Call now'), ' ', el('strong', {}, DATA.OFFICIAL.callCenter)),
      taskTabs('emergency'));
  }
  function panelAgent() {
    return el('div', { class: 'tab-panel', id: 'agent-support', role: 'tabpanel' },
      el('p', {}, T('언어 소통이 어렵거나, 외국인등록정보·본인인증 문제, 특별한 상황이 있으면 담당 설계사에게 전화하거나 상담을 요청하세요.', 'If you have language difficulties, foreign resident registration or identity verification problems, or special circumstances, call your agent or request assistance.')),
      el('p', { class: 'privacy-warning' }, T('비밀번호, 인증번호, 주민등록번호·외국인등록번호, 카드번호·금융인증정보, 상세 의료정보는 에코디나 설계사에게 보내지 마세요.', 'Never send passwords, verification codes, resident or foreign registration numbers, card or banking credentials, or detailed medical information to EKODI or your agent.')),
      contactButtons(), composer());
  }
  // INS-NOTICE-001: dated bilingual notices; each has its own share link (#notice-<id>).
  // INS-CONTENT-001: notices/FAQ published by the admin (insurance API) are shown
  // before the built-in ones; if the API is unreachable only the built-in copy shows.
  const remote = { notices: [], faq: [] };
  const IS_PROD = location.hostname === 'ekodi.kr';
  const CONTENT_URL = IS_PROD ? `${location.origin}/api/insurance/public/api/support/content` : '';
  const validItem = (i) => i && typeof i.id === 'string' && i.title?.ko && i.title?.en && i.body?.ko && i.body?.en && /^\d{4}-\d{2}-\d{2}$/.test(String(i.date || ''));
  async function loadRemoteContent() {
    if (!CONTENT_URL) return;
    try {
      const response = await fetch(CONTENT_URL, { cache: 'no-store', credentials: 'omit' });
      if (!response.ok) return;
      const data = await response.json();
      remote.notices = (Array.isArray(data.notices) ? data.notices : []).filter(validItem).slice(0, 30);
      remote.faq = (Array.isArray(data.faq) ? data.faq : []).filter(validItem).slice(0, 50);
      if (remote.notices.length || remote.faq.length) render();
    } catch {}
  }
  const allNotices = () => [...remote.notices, ...(DATA.NOTICES || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const allFaq = () => [...remote.faq.map((i) => ({ q: i.title, a: i.body })), ...(DATA.FAQ || [])];
  function noticeList(limit) {
    const items = allNotices().slice(0, limit || undefined);
    if (!items.length) return null;
    return el('section', { class: 'notice-list', 'aria-label': T('공지사항', 'Notices') },
      el('h3', {}, T('공지사항', 'Notices')),
      items.map((item) => el('details', { class: 'notice-item', id: `notice-${item.id}` },
        el('summary', {}, el('time', { datetime: item.date }, item.date), ' ', L(item.title)),
        el('p', {}, L(item.body)))));
  }
  function panelFaq() {
    return el('div', { class: 'tab-panel', id: 'faq', role: 'tabpanel' },
      noticeList(),
      el('h3', { class: 'faq-heading' }, T('자주 묻는 질문', 'Frequently asked questions')),
      allFaq().map((item) => el('details', { class: 'faq-item' }, el('summary', {}, L(item.q)), el('p', {}, L(item.a)))),
      el('p', { class: 'boundary' }, T(`공식 연락처 확인 기준: ${DATA.OFFICIAL.checkedAt} · 출처: ${DATA.OFFICIAL.source}. 업무별 세부 화면 주소는 링크 검증 후 추가됩니다.`, `Official contacts checked: ${DATA.OFFICIAL.checkedAt} · Source: KIRI insurer contact table (2024); direct confirmation on the insurer’s site pending. Service-specific deep links are added after link verification.`)));
  }
  function syncNav() {
    for (const link of document.querySelectorAll('#supportNav a[data-tab-link]')) {
      const active = link.dataset.tabLink === state.tab;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    document.querySelector('#supportNav a.is-active')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }
  function render() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'ko';
    document.title = T('롯데손해보험 고객지원 안내 | EKODI Insurance', 'LOTTE Insurance Customer Support | EKODI Insurance');
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = T('롯데손해보험 고객을 위한 한국어·영어 업무 안내: 직접 신청, 설계사 지원 범위, 사고접수·긴급출동, 자주 묻는 질문. 에코디의 독립 안내 서비스입니다.', 'Korean and English guide for LOTTE Insurance customers: self-service, what your agent can do, accident reporting and roadside assistance, FAQ. An independent EKODI service.');
    for (const node of document.querySelectorAll('[data-ko][data-en]')) node.textContent = lang() === 'en' ? node.dataset.en : node.dataset.ko;
    const panels = { support: panelSupport, 'self-service': panelSelf, emergency: panelEmergency, 'agent-support': panelAgent, faq: panelFaq };
    root.replaceChildren(
      el('section', { class: 'section support-hero' },
        el('p', { class: 'eyebrow' }, 'LOTTE INSURANCE · CUSTOMER SUPPORT'),
        el('h1', {}, T('롯데손해보험 고객지원 안내', 'LOTTE Insurance Customer Support')),
        el('h2', { class: 'panel-title' }, T(...PRIMARY_LABELS[state.tab]))),
      el('section', { class: 'section support-panels', id: 'supportPanels' }, panels[state.tab]()),
      el('a', { class: 'emergency-strip is-floating', href: DATA.OFFICIAL.callCenterTel }, '🚨 ', T('사고·긴급출동 전화', 'Emergency call'), ' ', el('strong', {}, DATA.OFFICIAL.callCenter)));
    syncNav();
  }
  root.addEventListener('click', (event) => { const link = event.target.closest?.('a[data-tab-link]'); if (link) { event.preventDefault(); go(link.dataset.tabLink); } });
  document.getElementById('supportNav')?.addEventListener('click', (event) => { const link = event.target.closest?.('a[data-tab-link]'); if (link) { event.preventDefault(); go(link.dataset.tabLink); } });
  window.addEventListener('popstate', () => { readHash(); render(); });
  window.addEventListener('hashchange', () => { readHash(); render(); });
  readHash();
  // The verified advisor profile is loaded once by advisor.js (shared API client); this page only reacts to it.
  window.addEventListener('ekodi-insurance:advisor-profile', (event) => {
    const phone = String(event.detail?.publicPhone || '').trim();
    if (event.detail?.publishable && PHONE_RE.test(phone) && phone !== agentPhone) { agentPhone = phone; render(); }
  });
  window.EKODIInsuranceSupport = Object.freeze({ render, state: () => ({ ...state }), guideText: (id) => guideText(DATA.TASKS.find((task) => task.id === id) || null) });
  window.addEventListener('ekodi-insurance:locale', render);
  render();
  loadRemoteContent();
})();
