(() => {
  'use strict';
  const DATA = window.EKODI_INSURANCE_SUPPORT;
  const root = document.getElementById('supportRoot');
  if (!DATA || !root) return;
  const PROD_API = 'https://insurance-api.ekodi.kr';
  const DEV_API = 'https://ekodi-insurance-api-staging.ekodi-development.workers.dev';
  const API = location.hostname === 'ekodi.kr' ? PROD_API : DEV_API;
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
  function shareBar(task) {
    const status = el('span', { class: 'share-status', role: 'status', 'aria-live': 'polite' });
    return el('div', { class: 'share-bar' },
      el('button', { type: 'button', class: 'secondary', onclick: () => shareGuide(task, status) }, T('안내 공유', 'Share This Guide')),
      el('button', { type: 'button', class: 'secondary', onclick: () => copyText(shareUrl(task?.id), status) }, T('링크 복사', 'Copy Link')),
      status);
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
  function taskCard(task) {
    const auth = DATA.AUTH[task.auth];
    const agent = DATA.AGENT[task.agent];
    const isEmergency = task.category === 'emergency';
    return el('article', { class: `task-card${isEmergency ? ' is-emergency' : ''}`, id: task.id, 'data-task': task.id },
      el('header', {}, el('h3', {}, L(task.title)), el('small', { lang: lang() === 'en' ? 'ko' : 'en' }, lang() === 'en' ? task.title.ko : task.title.en)),
      el('p', { class: 'task-summary' }, L(task.summary)),
      el('details', { open: location.hash === `#${task.id}` },
        el('summary', {}, T('자세히 보기', 'View details')),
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
        shareBar(task)));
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
    const sms = el('a', { class: 'secondary', href: 'sms:' }, T('문자로 보내기', 'Send by SMS'));
    const mail = el('a', { class: 'secondary', href: 'mailto:' }, T('이메일', 'Email'));
    select.addEventListener('change', refresh); langSelect.addEventListener('change', refresh);
    const section = el('section', { class: 'section composer', id: 'agent-tool', 'aria-labelledby': 'composerTitle' },
      el('div', { class: 'section-head' }, el('p', { class: 'eyebrow' }, 'AGENT SHARE TOOL'), el('h2', { id: 'composerTitle' }, T('고객 안내문 만들기', 'Create a customer message'))),
      el('p', { class: 'muted' }, T('업무와 언어를 고르면 공식 주소와 에코디 안내 주소가 들어간 안내문이 만들어집니다. 개인정보는 넣지 않으며, 보내는 사람의 휴대폰·메일에서 직접 발송됩니다.', 'Pick a service and language to generate a message with the official and EKODI guide links. No personal data is included; it is sent from your own phone or email app.')),
      el('div', { class: 'composer-row' }, select, langSelect), output,
      el('div', { class: 'share-bar' },
        el('button', { type: 'button', class: 'primary', onclick: () => copyText(output.value, status) }, T('안내문 복사', 'Copy message')),
        el('button', { type: 'button', class: 'secondary', onclick: async () => { if (navigator.share) { try { await navigator.share({ text: output.value }); } catch {} } else copyText(output.value, status); } }, T('카카오톡 등으로 공유', 'Share via KakaoTalk, etc.')),
        sms, mail, status));
    queueMicrotask(refresh);
    return section;
  }
  function render() {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'ko';
    document.title = T('롯데손해보험 고객지원 안내 | EKODI Insurance', 'LOTTE Insurance Customer Support | EKODI Insurance');
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = T('롯데손해보험 고객을 위한 한국어·영어 업무 안내: 직접 신청, 설계사 지원 범위, 사고접수·긴급출동, 자주 묻는 질문. 에코디의 독립 안내 서비스입니다.', 'Korean and English guide for LOTTE Insurance customers: self-service, what your agent can do, accident reporting and roadside assistance, FAQ. An independent EKODI service.');
    for (const node of document.querySelectorAll('[data-ko][data-en]')) node.textContent = lang() === 'en' ? node.dataset.en : node.dataset.ko;
    const groups = DATA.CATEGORIES.filter((cat) => cat.id !== 'emergency').map((cat) => el('div', { class: 'task-group' },
      el('h3', { class: 'group-title' }, L(cat)),
      el('div', { class: 'task-grid' }, DATA.TASKS.filter((task) => task.category === cat.id).map(taskCard))));
    const emergencyTasks = DATA.TASKS.filter((task) => task.category === 'emergency');
    root.replaceChildren(
      el('section', { class: 'section support-hero', id: 'customer-support' },
        el('p', { class: 'eyebrow' }, 'LOTTE INSURANCE · CUSTOMER SUPPORT'),
        el('h1', {}, T('롯데손해보험 고객지원 안내', 'LOTTE Insurance Customer Support')),
        el('p', { class: 'lead' }, T('필요한 업무를 고르면 누가, 어디서, 어떻게 신청하는지 바로 보입니다. 업무별 링크를 그대로 공유할 수 있습니다.', 'Pick a service to see who can apply, where, and how. Every service has its own link you can share.')),
        el('p', { class: 'boundary' }, T('에코디보험은 롯데손해보험 본사의 공식 홈페이지가 아닌 독립적인 고객지원 및 설계사 상담 서비스입니다. 계약별 처리 방법과 효력은 보험회사의 최신 공식 안내가 우선합니다.', 'EKODI Insurance is an independent customer-support and agent-consultation service, not LOTTE Insurance’s official website. The insurer’s current official instructions always prevail.')),
        el('a', { class: 'emergency-strip', href: DATA.OFFICIAL.callCenterTel }, '🚨 ', T('사고·긴급출동은 지금 전화하세요', 'Accident or breakdown? Call now'), ' ', el('strong', {}, DATA.OFFICIAL.callCenter)),
        contactButtons(), shareBar(null)),
      el('section', { class: 'section' }, notice()),
      el('section', { class: 'section soft', id: 'self-service', 'aria-labelledby': 'selfTitle' },
        el('div', { class: 'section-head' }, el('p', { class: 'eyebrow' }, 'SELF-SERVICE'), el('h2', { id: 'selfTitle' }, T('직접 신청', 'Self-Service'))),
        el('p', { class: 'muted' }, T('모든 업무를 반드시 홈페이지에서 해야 하는 것은 아닙니다. 업무에 따라 홈페이지·모바일·고객센터, 적법한 대리 신청 또는 설계사 지원이 가능한지 다릅니다.', 'Not every service must be done online. Depending on the service, the website, mobile site, customer center, lawful representation or agent support may apply.')),
        groups),
      el('section', { class: 'section', id: 'emergency', 'aria-labelledby': 'emTitle' },
        el('div', { class: 'section-head' }, el('p', { class: 'eyebrow' }, 'EMERGENCY ASSISTANCE'), el('h2', { id: 'emTitle' }, T('사고접수 및 긴급출동', 'Emergency Assistance'))),
        el('div', { class: 'task-grid' }, emergencyTasks.map(taskCard))),
      el('section', { class: 'section soft', id: 'agent-support', 'aria-labelledby': 'agentTitle' },
        el('div', { class: 'section-head' }, el('p', { class: 'eyebrow' }, 'AGENT SUPPORT'), el('h2', { id: 'agentTitle' }, T('설계사 상담', 'Agent Support'))),
        el('p', {}, T('언어 소통이 어렵거나, 외국인등록정보·본인인증 문제, 특별한 상황이 있으면 담당 설계사에게 전화하거나 상담을 요청하세요.', 'If you have language difficulties, foreign resident registration or identity verification problems, or special circumstances, call your agent or request assistance.')),
        el('p', { class: 'privacy-warning' }, T('비밀번호, 인증번호, 주민등록번호·외국인등록번호, 카드번호·금융인증정보, 상세 의료정보는 에코디나 설계사에게 보내지 마세요.', 'Never send passwords, verification codes, resident or foreign registration numbers, card or banking credentials, or detailed medical information to EKODI or your agent.')),
        contactButtons()),
      el('section', { class: 'section', id: 'faq', 'aria-labelledby': 'faqTitle' },
        el('div', { class: 'section-head' }, el('p', { class: 'eyebrow' }, 'FAQ'), el('h2', { id: 'faqTitle' }, T('자주 묻는 질문', 'FAQ'))),
        DATA.FAQ.map((item) => el('details', { class: 'faq-item' }, el('summary', {}, L(item.q)), el('p', {}, L(item.a))))),
      composer(),
      el('section', { class: 'section' }, el('p', { class: 'boundary' }, T(`공식 연락처 확인 기준: ${DATA.OFFICIAL.checkedAt} · 출처: ${DATA.OFFICIAL.source}. 업무별 세부 화면 주소는 링크 검증 후 추가됩니다.`, `Official contacts checked: ${DATA.OFFICIAL.checkedAt} · Source: KIRI insurer contact table (2024); direct confirmation on the insurer’s site pending. Service-specific deep links are added after link verification.`))));
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
  }
  async function loadAgent() {
    try {
      const response = await fetch(`${API}/api/advisor/profile`, { cache: 'no-store', credentials: 'omit' });
      if (!response.ok) return;
      const data = await response.json();
      const phone = String(data?.profile?.publicPhone || '').trim();
      if (data?.profile?.publishable && PHONE_RE.test(phone)) { agentPhone = phone; render(); }
    } catch {}
  }
  window.EKODIInsuranceSupport = Object.freeze({ render, guideText: (id) => guideText(DATA.TASKS.find((task) => task.id === id) || null) });
  window.addEventListener('ekodi-insurance:locale', render);
  render();
  loadAgent();
})();
