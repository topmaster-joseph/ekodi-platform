(() => {
  const ALL_SITES = [
    { type: 'Core', name: 'EKODI Home', domain: 'ekodi.kr', section: 'services', group: 'core' },
    { type: 'Control', name: 'EKODI Admin', domain: 'ekodi.kr/admin', section: 'admins', fallback: 'services', group: 'core' },
    { type: 'Auth', name: 'EKODI Auth', domain: 'ekodi.kr/auth', section: 'admins', fallback: 'services', group: 'core' },
    { type: '교회', name: '에코디교회', domain: 'ekodi.kr/ekodichurch', section: 'services', group: 'community' },
    { type: '비즈', name: '에코디비즈', domain: 'biz.ekodi.kr', section: 'organization', fallback: 'services', group: 'business' },
    { type: 'OS', name: '비즈니스 OS', domain: 'business.ekodi.kr', section: 'services', group: 'business' },
    { type: '출판', name: '에코디서점', domain: 'books.ekodi.kr', url: 'https://ekodi.kr/books', label: 'ekodi.kr/books', section: 'books', fallback: 'services', group: 'knowledge' },
    { type: '작가AI', name: '크리에이터 AI', domain: 'author.ekodi.kr', section: 'books', fallback: 'services', group: 'knowledge' },
    { type: '연구소', name: '에코디연구소', domain: 'lab.ekodi.kr', section: 'services', group: 'knowledge' },
    { type: '교육', name: '에코디교육', domain: 'edu.ekodi.kr', url: 'https://ekodi.kr/education', label: 'ekodi.kr/education', section: 'services', group: 'knowledge' },
    { type: '커뮤니티', name: '커뮤니티', domain: 'ekodi.kr/community', section: 'community', fallback: 'services', group: 'community' },
    { type: '소셜', name: '에코디 소셜', domain: 'social.ekodi.kr', section: 'social', fallback: 'services', group: 'community' },
    { type: '몰', name: '에코디몰', domain: 'ekodi.kr/ekodimall', section: 'services', group: 'business' },
    { type: '마케팅', name: '마케팅 AI', domain: 'marketing.ekodi.kr', section: 'services', group: 'business' },
    { type: '무역', name: '에코디 트레이딩', domain: 'trade.ekodi.kr', section: 'organization', fallback: 'services', group: 'business' },
    { type: '결제', name: '에코디 페이', domain: 'ekodi.kr/ekodipay', section: 'finance', fallback: 'services', group: 'business' },
    { type: 'My', name: '마이 에코디', domain: 'my.ekodi.kr', section: 'services', group: 'worklife' },
    { type: '구인구직', name: '에코디워크 · 구인구직', domain: 'ekodi.kr/work', url: 'https://ekodi.kr/work', label: 'ekodi.kr/work', section: 'work', fallback: 'services', group: 'worklife' },
    { type: '에너지', name: '에너지 AI', domain: 'energy.ekodi.kr', section: 'services', group: 'worklife' },
    { type: '보험', name: '에코디보험', domain: 'ekodi.kr/insurance', url: 'https://ekodi.kr/insurance', label: 'ekodi.kr/insurance', section: 'services', group: 'worklife', lifecycle: 'beta' },
    { type: '메일', name: '에코디 메일', domain: 'ekodi.kr/mail', section: 'communication', fallback: 'services', group: 'communication', lifecycle: 'planned' },
    { type: '라이브', name: '에코디 라이브', domain: 'ekodi.kr/live', section: 'communication', fallback: 'services', group: 'communication', lifecycle: 'planned' },
    { type: '클라우드', name: '에코디 클라우드', domain: 'cloud.ekodi.kr', section: 'workspace', fallback: 'services', group: 'communication', lifecycle: 'planned' },
    { type: '미디어', name: '에코디미디어', domain: 'media.ekodi.kr', section: 'communication', fallback: 'services', group: 'communication', lifecycle: 'planned' },
    { type: '고객', name: '청계면상인회', domain: 'cgma.ekodi.kr', url: 'https://ekodi.kr/cgma/', label: 'ekodi.kr/cgma · cgma.or.kr', section: 'clients', fallback: 'services', group: 'clients' },
    { type: '고객', name: 'BBQ 무안청계점', domain: 'ekodi.kr/bbqcg', url: 'https://ekodi.kr/bbqcg', label: 'ekodi.kr/bbqcg', section: 'clients', fallback: 'services', group: 'clients' },
    { type: '고객', name: '피자마루 목포대점', domain: 'pizzamaru.ekodi.kr', section: 'clients', fallback: 'services', group: 'clients' },
    { type: '고객', name: '요거트퍼플 목포대점', domain: 'yogurt.ekodi.kr', section: 'clients', fallback: 'services', group: 'clients' },
  ];

  const SITE_GROUPS = [
    { key: 'core', title: '핵심·접근', description: '홈 · 관리자 · 통합인증' },
    { key: 'business', title: '사업·상거래', description: '비즈 · OS · 몰 · 마케팅 · 무역 · 결제 · 투자 · 지원' },
    { key: 'community', title: '공동체', description: '교회 · 커뮤니티 · 소셜 · 카페' },
    { key: 'clients', title: '고객·협력', description: '외부 고객 · 상권 · 매장' },
    { key: 'knowledge', title: '지식·콘텐츠', description: '서점 · 출판 · 작가AI · 연구 · 교육' },
    { key: 'communication', title: '소통·클라우드', description: '메신저 · 메일 · 라이브 · 클라우드 · 미디어' },
    { key: 'worklife', title: '업무·생활', description: 'My · 업무 · 에너지 · 보험' },
    { key: 'other', title: '기타', description: '중앙 레지스트리에 새로 등록된 사이트' },
  ];

  const REGISTRY_GROUP_MAP = Object.freeze({
    'community-ministry': 'community',
    'business-growth': 'business',
    'knowledge-creation': 'knowledge',
    'work-life': 'worklife',
    'communication-cloud': 'communication',
  });

  const REGISTRY_SECTION_MAP = Object.freeze({
    biz: ['organization', 'services'],
    trade: ['organization', 'services'],
    pay: ['finance', 'services'],
    money: ['finance', 'services'],
    books: ['books', 'services'],
    publishing: ['books', 'services'],
    author: ['books', 'services'],
    community: ['community', 'services'],
    social: ['social', 'services'],
    work: ['work', 'services'],
    messenger: ['communication', 'services'],
    mail: ['communication', 'services'],
    live: ['communication', 'services'],
    cloud: ['workspace', 'services'],
    media: ['communication', 'services'],
  });

  const REGISTRY_TYPE_MAP = Object.freeze({
    'community-ministry': '커뮤니티',
    'business-growth': '비즈',
    'knowledge-creation': '콘텐츠',
    'work-life': '워크',
    'communication-cloud': '소통',
  });

  let homepageModulePromise = null;
  let activeSiteGroup = 'all';
  let activeSiteRelation = 'all';
  const SITE_SECTION_FILTER = Object.freeze({
    'sites-all': { group:'all', relation:'all' },
    'sites-core': { group:'core', relation:'all' },
    'sites-business': { group:'business', relation:'all' },
    'sites-community': { group:'community', relation:'all' },
    'sites-clients': { group:'clients', relation:'all' },
    'sites-knowledge': { group:'knowledge', relation:'all' },
    'sites-communication': { group:'communication', relation:'all' },
    'sites-worklife': { group:'worklife', relation:'all' },
    'sites-other': { group:'other', relation:'all' },
    'sites-preparing': { group:'all', relation:'preparing' },
    'sites-internal': { group:'all', relation:'internal' },
    'sites-user': { group:'all', relation:'user' },
    'sites-customer-partner': { group:'clients', relation:'customer-partner' },
    'sites-independent': { group:'other', relation:'independent' },
  });

  function nav() {
    return document.querySelector('.sidebar nav');
  }

  function normalizeDomain(value) {
    const raw=String(value||'').trim().toLowerCase();
    if(!raw)return '';
    try{
      const url=new URL(/^https?:\/\//.test(raw)?raw:`https://${raw}`);
      const path=url.pathname.replace(/\/+$/,'');
      return `${url.hostname}${path==='/'?'':path}`;
    }catch{return raw.replace(/^https?:\/\//,'').split(/[?#]/)[0].replace(/\/+$/,'');}
  }

  function siteRelation(site) {
    const lifecycle = String(site?.lifecycle || '').trim().toLowerCase();
    if (['planned','preparing','private','hidden'].includes(lifecycle)) return 'preparing';
    if (site?.group === 'clients') return 'customer-partner';
    if (String(site?.id || '').toLowerCase() === 'mall' || String(site?.name || '').trim() === '에코디몰') return 'user';
    if (site?.group === 'other') return 'independent';
    return 'internal';
  }

  function surfaceInfo(site) {
    const resolver = window.EKODIAdminSurfaceLabels;
    if (resolver?.info) return resolver.info(site?.domain, site?.label || '', site?.url || '');
    const raw = String(site?.domain || '').trim();
    return { label: site?.label || raw, url: site?.url || (raw ? `https://${raw}` : ''), kind: 'fallback' };
  }

  function sectionControl(section, fallback = '') {
    const root = nav();
    if (!root) return null;
    return root.querySelector(`[data-section="${section}"], [data-lazy-section="${section}"]`)
      || (fallback ? root.querySelector(`[data-section="${fallback}"], [data-lazy-section="${fallback}"]`) : null);
  }

  function focusService(domain) {
    if (!domain) return false;
    const card = [...document.querySelectorAll('.service-control-card')].find(item => {
      return item.querySelector('.service-control-head small')?.textContent?.trim() === domain;
    });
    if (!card) return false;
    card.classList.add('campus-focus');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => card.classList.remove('campus-focus'), 2200);
    return true;
  }

  function openSection(section, domain, fallback = '') {
    const control = sectionControl(section, fallback);
    control?.click();
    if (!domain) return;
    window.setTimeout(() => {
      if (!focusService(domain)) window.setTimeout(() => focusService(domain), 700);
    }, 250);
  }

  function makeButton(label, className, action, site) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${className} campus-row-action`;
    button.dataset.campusAction = action;
    button.dataset.campusDomain = site.domain;
    button.dataset.campusTarget = action === 'status' ? 'health' : site.section;
    button.dataset.campusFallback = site.fallback || '';
    if (action === 'manage' && site.group === 'core') button.dataset.section = 'campus';
    const text = { Manage:'관리', Status:'상태' }[label] || label;
    button.textContent = text;
    button.setAttribute('aria-label', `${site.name} ${text}`);
    return button;
  }

  function makeOpenControl(site) {
    if (site.lifecycle === 'planned') {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary campus-row-action campus-site-planned-action';
      button.disabled = true;
      button.textContent = '오픈 전';
      button.setAttribute('aria-label', `${site.name} 오픈 전`);
      return button;
    }
    const link = document.createElement('a');
    link.className = 'primary campus-row-action';
    link.href = surfaceInfo(site).url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = '열기 ↗';
    link.setAttribute('aria-label', `${site.name} 바로가기`);
    return link;
  }

  function stageLabel(lifecycle) {
    if (lifecycle === 'planned') return '오픈 전';
    if (lifecycle === 'preparing') return '준비중';
    if (lifecycle === 'beta') return '베타';
    return '';
  }

  function makeIdentity(site) {
    const identity = document.createElement('div');
    identity.className = 'campus-site-identity';
    const type = document.createElement('span');
    type.className = 'campus-site-type';
    type.textContent = site.type;
    const strong = document.createElement('strong');
    strong.textContent = site.name;
    identity.append(type, strong);
    const stageText = stageLabel(site.lifecycle);
    if (stageText) {
      const stage = document.createElement('span');
      stage.className = 'campus-site-stage';
      stage.textContent = stageText;
      identity.append(stage);
    }
    return identity;
  }

  function makeDomainControl(site) {
    const info = surfaceInfo(site);
    const domain = site.lifecycle === 'planned' || !info.url ? document.createElement('span') : document.createElement('a');
    domain.className = 'campus-site-domain';
    if (domain.tagName === 'A') { domain.href = info.url; domain.target = '_blank'; domain.rel = 'noopener'; }
    domain.textContent = info.label;
    if (info.kind === 'runtime') domain.title = '운영에는 사용되지만 사용자 대표 주소로 표시하지 않는 내부 실행 경계입니다.';
    return domain;
  }

  function makeOperationalActions(site) {
    const actions = document.createElement('div');
    actions.className = 'campus-row-actions';
    actions.append(
      makeButton('Manage', 'secondary', 'manage', site),
      makeButton('Status', 'secondary', 'status', site),
      makeOpenControl(site),
    );
    return actions;
  }

  function renderSiteItem(site) {
    const item = document.createElement('article');
    item.className = 'campus-site-item';
    item.dataset.siteDomain = site.domain;
    item.dataset.siteLifecycle = site.lifecycle || 'live';
    item.dataset.siteRelation = site.relation || siteRelation(site);
    if (site.id) item.dataset.siteId = site.id;
    if (site.lifecycle === 'planned') item.classList.add('is-planned');
    if (site.lifecycle === 'preparing') item.classList.add('is-preparing');
    if (site.lifecycle === 'beta') item.classList.add('is-beta');
    item.append(makeIdentity(site), makeDomainControl(site), makeOperationalActions(site));
    return item;
  }

  function renderGroup(group) {
    const sites = ALL_SITES.filter(site => site.group === group.key);
    const card = document.createElement('section');
    card.className = 'campus-group-card';
    card.dataset.campusGroup = group.key;

    const header = document.createElement('header');
    header.className = 'campus-group-head';
    const copy = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = group.title;
    const description = document.createElement('p');
    description.textContent = group.description;
    copy.append(title, description);

    const count = document.createElement('span');
    count.className = 'campus-group-count';
    count.textContent = String(sites.length);
    count.setAttribute('aria-label', `${sites.length}개 사이트`);
    header.append(copy, count);

    const list = document.createElement('div');
    list.className = 'campus-group-list';
    list.append(...sites.map(renderSiteItem));
    card.append(header, list);
    if (!sites.length) card.hidden = true;
    return card;
  }

  function renderGroupTabs() {
    const bar = document.createElement('div');
    bar.className = 'campus-group-tabs';
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('aria-label', '사이트 분류');
    for (const group of [{ key:'all', title:'전체' }, ...SITE_GROUPS]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'campus-group-tab'; button.dataset.campusGroupTab = group.key; button.setAttribute('role', 'tab');
      button.innerHTML = `<span>${group.title}</span><b data-campus-tab-count>0</b>`;
      button.addEventListener('click', () => applyGroupFilter(group.key));
      bar.append(button);
    }
    return bar;
  }

  function refreshGroupTabs() {
    const grid = document.querySelector('#campusSiteGroups'); if (!grid) return;
    const total = grid.querySelectorAll('.campus-site-item').length;
    for (const button of document.querySelectorAll('[data-campus-group-tab]')) {
      const key = button.dataset.campusGroupTab || 'all';
      const count = key === 'all' ? total : grid.querySelector(`[data-campus-group="${key}"]`)?.querySelectorAll('.campus-site-item').length || 0;
      button.querySelector('[data-campus-tab-count]')?.replaceChildren(document.createTextNode(String(count)));
      button.setAttribute('aria-selected', key === activeSiteGroup ? 'true' : 'false');
      button.classList.toggle('active', key === activeSiteGroup);
    }
  }

  function registrySite(service, existing = null) {
    const id = String(service?.id || '').trim().toLowerCase();
    const legacyDomain = normalizeDomain(service?.label || service?.domain || service?.url);
    const domain = id === 'auth' || legacyDomain === ['auth','ekodi','kr'].join('.') ? 'ekodi.kr/auth' : legacyDomain;
    const [section, fallback = 'services'] = REGISTRY_SECTION_MAP[id] || ['services', ''];
    const group = REGISTRY_GROUP_MAP[service?.group] || 'other';
    const type = existing?.querySelector('.campus-site-type')?.textContent?.trim()
      || REGISTRY_TYPE_MAP[service?.group] || '서비스';
    const lifecycle = String(existing?.dataset?.siteLifecycle || service?.status || 'live').trim().toLowerCase();
    return {
      id,
      type,
      name: String(service?.name || id || domain).trim(),
      domain,
      section,
      fallback,
      group,
      lifecycle,
      relation: siteRelation({ id, name:String(service?.name||''), group, lifecycle }),
    };
  }

  function updateSiteItem(item, site) {
    item.dataset.siteDomain = site.domain;
    item.dataset.siteLifecycle = site.lifecycle || 'live';
    item.dataset.siteRelation = site.relation || siteRelation(site);
    if (site.id) item.dataset.siteId = site.id;
    item.classList.toggle('is-planned', site.lifecycle === 'planned');
    item.classList.toggle('is-preparing', site.lifecycle === 'preparing');
    item.classList.toggle('is-beta', site.lifecycle === 'beta');

    const identity = item.querySelector('.campus-site-identity');
    if (identity) identity.replaceWith(makeIdentity(site));
    const domain = item.querySelector('.campus-site-domain');
    if (domain) domain.replaceWith(makeDomainControl(site));
    const actions = item.querySelector('.campus-row-actions');
    if (actions) actions.replaceWith(makeOperationalActions(site));
  }

  function matchesSiteRelation(item) {
    if (activeSiteRelation === 'all') return true;
    const relation = String(item.dataset.siteRelation || 'internal');
    const lifecycle = String(item.dataset.siteLifecycle || 'live');
    if (activeSiteRelation === 'preparing') return relation === 'preparing' || ['planned','preparing','private','hidden'].includes(lifecycle);
    return relation === activeSiteRelation;
  }

  function syncVisibleState() {
    const grid = document.querySelector('#campusSiteGroups');
    if (!grid) return 0;
    const visible = grid.querySelectorAll('.campus-site-item:not([hidden])').length;
    const heading = document.querySelector('#campusPanel .campus-toolbar h2');
    if (heading) heading.textContent = `사이트 관리 · ${visible}`;
    const empty = document.querySelector('#campusEmptyState');
    if (empty) empty.hidden = visible !== 0;
    return visible;
  }

  function applySiteVisibility() {
    const grid = document.querySelector('#campusSiteGroups');
    if (!grid) return;
    for (const card of grid.querySelectorAll('.campus-group-card')) {
      const groupMatches = activeSiteGroup === 'all' || card.dataset.campusGroup === activeSiteGroup;
      let visible = 0;
      for (const item of card.querySelectorAll('.campus-site-item')) {
        const show = groupMatches && matchesSiteRelation(item);
        item.hidden = !show;
        if (show) visible += 1;
      }
      card.hidden = visible === 0;
    }
    syncVisibleState();
  }

  function applySiteRelation(relation) {
    activeSiteRelation = ['all','internal','user','customer-partner','independent','preparing'].includes(relation) ? relation : 'all';
    applySiteVisibility();
  }

  function applyGroupFilter(group, { syncUrl = true } = {}) {
    const valid = group === 'all' || SITE_GROUPS.some(item => item.key === group);
    activeSiteGroup = valid ? group : 'all';
    applySiteVisibility();
    if (syncUrl) {
      const url = new URL(location.href);
      if (activeSiteGroup === 'all') url.searchParams.delete('site_group'); else url.searchParams.set('site_group', activeSiteGroup);
      history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }

  function applySiteSection(section) {
    const filter = SITE_SECTION_FILTER[String(section || '')] || SITE_SECTION_FILTER['sites-all'];
    activeSiteGroup = filter.group;
    activeSiteRelation = filter.relation;
    applySiteVisibility();
  }

  function refreshCampusCounts() {
    const grid = document.querySelector('#campusSiteGroups');
    if (!grid) return;
    let total = 0;
    for (const card of grid.querySelectorAll('.campus-group-card')) {
      const count = card.querySelectorAll('.campus-site-item').length;
      total += count;
      const badge = card.querySelector('.campus-group-count');
      if (badge) {
        badge.textContent = String(count);
        badge.setAttribute('aria-label', `${count}개 사이트`);
      }
    }
    applySiteVisibility();
  }

  function surfaceKey(site) {
    const info = surfaceInfo({ domain: site?.label || site?.domain || site?.url, url: site?.url || '' });
    return normalizeDomain(info?.url || '');
  }

  function reconcileRegistryServices(services = []) {
    const grid = document.querySelector('#campusSiteGroups');
    if (!grid || !Array.isArray(services)) return false;

    for (const service of services) {
      // The legacy homepage registry must not resurrect a retired storefront in
      // the current customer-site roster. Keep its historical tenant data intact.
      if (String(service?.id || '').toLowerCase() === 'jadam') continue;
      const domain = normalizeDomain(service?.label || service?.domain || service?.url);
      if (!domain) continue;
      // A registry entry may name the same site by a legacy subdomain or by its
      // canonical apex path (legacy host vs ekodi.kr/my); match on either, then on name.
      const key = surfaceKey(service);
      const name = String(service?.name || '').trim();
      const rows = [...grid.querySelectorAll('.campus-site-item')];
      let item = rows.find(row => normalizeDomain(row.dataset.siteDomain) === domain)
        || rows.find(row => key && surfaceKey({ domain: row.dataset.siteDomain }) === key)
        || (name ? rows.find(row => row.querySelector('.campus-site-identity strong')?.textContent?.trim() === name) : null);
      const site = registrySite(service, item);
      if (!site.domain) continue;

      const targetList = grid.querySelector(`[data-campus-group="${site.group}"] .campus-group-list`)
        || grid.querySelector('[data-campus-group="other"] .campus-group-list');
      if (!targetList) continue;

      if (!item) {
        item = renderSiteItem(site);
        targetList.append(item);
      } else {
        updateSiteItem(item, site);
        if (item.parentElement !== targetList) targetList.append(item);
      }
    }

    refreshCampusCounts();
    window.dispatchEvent(new CustomEvent('ekodi-campus-registry-reconciled', { detail: { count: services.length } }));
    return true;
  }

  function loadHomepageAdmin() {
    if (homepageModulePromise) return homepageModulePromise;
    homepageModulePromise = import('./homepage-admin.js')
      .then(module => {
        module.mountHomepageAdmin();
        return module;
      })
      .catch(error => {
        homepageModulePromise = null;
        console.warn('[EKODI Admin] 첫화면 관리 모듈을 불러오지 못했습니다.', error);
      });
    return homepageModulePromise;
  }

  function renderCampus() {
    const panel = document.querySelector('#campusPanel');
    const wrapper = panel?.querySelector('.campus-table-wrap');
    if (!panel || !wrapper) return false;
    panel.dataset.panel = [...new Set([
      ...String(panel.dataset.panel || 'campus').split(/\s+/).filter(Boolean),
      ...Object.keys(SITE_SECTION_FILTER),
    ])].join(' ');
    if (wrapper.dataset.allSitesReady === 'true') {
      loadHomepageAdmin();
      return true;
    }

    const copy = panel.querySelector('.campus-toolbar > div > p:not(.kicker)');
    if (copy) copy.textContent = '에코디 생태계의 전체 사이트와 EKODI.KR 첫화면 공개 설정을 한 목록에서 관리합니다.';

    const grid = document.createElement('div');
    grid.id = 'campusSiteGroups';
    grid.className = 'campus-groups-grid';
    grid.setAttribute('aria-label', 'EKODI 전체 사이트, 운영 상태 및 첫화면 공개 설정');
    grid.append(...SITE_GROUPS.map(renderGroup));

    const empty = document.createElement('div');
    empty.id = 'campusEmptyState';
    empty.className = 'campus-empty-state';
    empty.hidden = true;
    empty.textContent = '해당 분류의 사이트가 없습니다.';

    wrapper.classList.add('campus-groups-wrap');
    wrapper.replaceChildren(grid, empty);
    wrapper.dataset.allSitesReady = 'true';

    grid.addEventListener('click', event => {
      const button = event.target.closest('[data-campus-action]');
      if (!button) return;
      event.stopPropagation();
      const action = button.dataset.campusAction;
      const domain = button.dataset.campusDomain || '';
      const target = button.dataset.campusTarget || 'services';
      const fallback = button.dataset.campusFallback || 'services';
      openSection(target, domain, fallback);
      if (action === 'status' && location.hash !== '#health') history.replaceState(null, '', '#health');
    });

    const requestedGroup = new URLSearchParams(location.search).get('site_group');
    if (requestedGroup) applyGroupFilter(requestedGroup, { syncUrl:false });
    else applySiteSection(window.EKODIAdminPanels?.current?.() || 'sites-all');
    queueMicrotask(() => syncSiteManager());
    refreshCampusCounts();
    loadHomepageAdmin();
    return true;
  }

  function publicServiceUrl(domain) {
    const host = String(domain || '').trim().toLowerCase();
    if (host === 'ekodi.kr/admin') return 'https://ekodi.kr/admin';
    if (!host || !/^[a-z0-9.-]+$/.test(host) || !host.includes('.')) return '';
    return `https://${host}`;
  }

  function normalizeServiceOpenLinks() {
    const grid = document.querySelector('#serviceControlGrid');
    if (!grid) return;
    for (const card of grid.querySelectorAll('.service-control-card')) {
      const domain = card.querySelector('.service-control-head small')?.textContent?.trim() || '';
      const open = card.querySelector('.service-actions a');
      if (!open) continue;
      const currentPath = (() => { try { return new URL(open.href, location.origin).pathname; } catch { return ''; } })();
      if (domain === 'ekodi.kr' && currentPath.startsWith('/api')) continue;
      const publicUrl = publicServiceUrl(domain);
      if (publicUrl && open.href !== `${publicUrl}/` && open.href !== publicUrl) open.href = publicUrl;
    }
  }

  function init() {
    renderCampus();
    normalizeServiceOpenLinks();

    const serviceGrid = document.querySelector('#serviceControlGrid');
    if (serviceGrid) {
      const observer = new MutationObserver(() => normalizeServiceOpenLinks());
      observer.observe(serviceGrid, { childList: true, subtree: true });
    }

    const content = document.querySelector('.content');
    if (content && !document.querySelector('#campusPanel')) {
      const observer = new MutationObserver(() => {
        if (renderCampus()) observer.disconnect();
      });
      observer.observe(content, { childList: true, subtree: true });
    }
  }

  // ── 사이트관리 3단 구조 (ADMIN-LAYOUT-3L-001) ────────────────────────────
  // 왼쪽 2차 = 사이트 분류, 위쪽 버튼 = 그 분류의 사이트, 아래 = 선택한 사이트의
  // 관리자 메뉴. 관리자 메뉴는 복제하지 않고 config/admin-site-hierarchy.json에 등록된
  // 각 사이트의 고유 관리자 주소(/{사이트}/admin/{메뉴})로 연결만 한다
  // (상위 관리자 아래에 하위 관리자 별칭 주소를 만들지 않는다).
  const SITE_ADMIN_ROOTS = Object.freeze([
    // SITE-ADMIN-UNIFY-001 (2026-12-21 소유자 지시): 사이트관리는 최고관리자용 화면을 따로 두지 않고 그 사이트의
    // 「사이트관리」(사이트 마이페이지 › 사이트관리)로 연결한다. 그 화면에는 그 사이트 메뉴만 있고, 위쪽에 플랫폼관리 탭이 있다.
    { id: 'ekodichurch', publicPath: '/ekodichurch', adminPath: '/ekodichurch/admin', siteType: 'church', hubPath: '/ekodichurch/my/?tab=site' },
    { id: 'ekodimission', publicPath: '/ekodimission', adminPath: '/ekodimission/admin', siteType: 'church', hubPath: '/ekodimission/my/?tab=site' },
    { id: 'ekodibiz', publicPath: '/ekodibiz', adminPath: '/ekodibiz/admin', hubPath: '/ekodibiz/?view=my&tab=site', siteType: 'org' },
    { id: 'ekodibiz-trade', publicPath: '/ekodibiz/trade', adminPath: '/ekodibiz/trade/admin', hubPath: '/ekodibiz/trade/?view=my&tab=site', siteType: 'org' },
    { id: 'ekodimall', publicPath: '/ekodimall', adminPath: '/ekodimall/admin', hubPath: '/ekodimall/?view=my&tab=site', siteType: 'store' },
    { id: 'ekodibooks', publicPath: '/books', adminPath: '/books/admin', siteType: 'brand' },
    { id: 'funding', publicPath: '/funding', adminPath: '/funding/admin', hubPath: '/funding/?view=my&tab=site', siteType: 'org' },
    { id: 'cheonggye-local', publicPath: '/cgconnect', adminPath: '/cgconnect/admin', hubPath: '/cgconnect/?view=my&tab=site', siteType: 'org' },
    { id: 'cgma', publicPath: '/cgma', adminPath: '/cgma/admin', siteType: 'org', hubPath: '/cgma/my/?tab=site' },
    { id: 'cmpmyi', publicPath: '/cmpmyi', adminPath: '/cmpmyi/admin', hubPath: '/cmpmyi/?view=my&tab=site', siteType: 'store' },
    { id: 'jadam', publicPath: '/jadam', adminPath: '/jadam/admin', siteType: 'store' },
    { id: 'bbqcg', publicPath: '/bbqcg', adminPath: '/bbqcg/admin', hubPath: '/bbqcg/?view=my&tab=site', siteType: 'store' },
    { id: 'pizzamaru', publicPath: '/pizzamaru', adminPath: '/pizzamaru/admin', hubPath: '/pizzamaru/?view=my&tab=site', siteType: 'store' },
    { id: 'yogurt', publicPath: '/yogurt', adminPath: '/yogurt/admin', hubPath: '/yogurt/?view=my&tab=site', siteType: 'store' },
    { id: 'work', publicPath: '/work', adminPath: '/work/admin', hubPath: '/work/?view=my&tab=site', siteType: 'org' },
    { id: 'mail', publicPath: '/mail', adminPath: '/mail/admin', hubPath: '/mail/?view=my&tab=site', siteType: 'org' },
    { id: 'live', publicPath: '/live', adminPath: '/live/admin', hubPath: '/live/?view=my&tab=site', siteType: 'org' },
  ]);
  const LIFECYCLE_STATE = Object.freeze({ live: ['ok', '운영 중'], beta: ['warn', '베타'], preparing: ['warn', '준비 중'], planned: ['off', '오픈 전'], private: ['off', '비공개'], hidden: ['off', '숨김'] });
  let activeSiteKey = '';

  function siteAdminRoot(site) {
    const info = surfaceInfo(site);
    let path = '';
    try { path = new URL(info.url || `https://${site.domain}`).pathname.replace(/\/+$/, ''); } catch {}
    if (!path) return null;
    return SITE_ADMIN_ROOTS.find(root => root.publicPath === path) || null;
  }

  function siteRecordFromItem(item) {
    const domain = item.dataset.siteDomain || '';
    const card = item.closest('[data-campus-group]');
    const site = {
      id: item.dataset.siteId || '',
      name: item.querySelector('.campus-site-identity strong')?.textContent?.trim() || domain,
      type: item.querySelector('.campus-site-type')?.textContent?.trim() || '',
      domain,
      lifecycle: item.dataset.siteLifecycle || 'live',
      relation: item.dataset.siteRelation || 'internal',
      group: card?.dataset.campusGroup || 'other',
    };
    const root = siteAdminRoot(site);
    site.adminRoot = root;
    site.key = root?.id || normalizeDomain(domain);
    return site;
  }

  function sitesForSection(section) {
    const grid = document.querySelector('#campusSiteGroups');
    if (!grid) return [];
    const filter = SITE_SECTION_FILTER[String(section || '')] || SITE_SECTION_FILTER['sites-all'];
    const previous = [activeSiteGroup, activeSiteRelation];
    [activeSiteGroup, activeSiteRelation] = [filter.group, filter.relation];
    const sites = [];
    for (const card of grid.querySelectorAll('.campus-group-card')) {
      if (filter.group !== 'all' && card.dataset.campusGroup !== filter.group) continue;
      for (const item of card.querySelectorAll('.campus-site-item')) if (matchesSiteRelation(item)) sites.push(siteRecordFromItem(item));
    }
    [activeSiteGroup, activeSiteRelation] = previous;
    return sites;
  }

  function currentSiteSection() {
    const section = window.EKODIAdminPanels?.current?.() || window.EKODIAdminRoutes?.sectionFromLocation?.(location) || '';
    return SITE_SECTION_FILTER[section] ? section : '';
  }

  function siteAdminContainer() {
    const wrapper = document.querySelector('#campusPanel .campus-table-wrap');
    if (!wrapper) return null;
    let box = document.querySelector('#campusSiteAdmin');
    if (!box) {
      box = document.createElement('section');
      box.id = 'campusSiteAdmin';
      box.className = 'campus-site-admin';
      box.setAttribute('aria-live', 'polite');
      box.addEventListener('click', event => {
        const button = event.target.closest('[data-campus-action]');
        if (!button) return;
        event.stopPropagation();
        openSection(button.dataset.campusTarget || 'services', button.dataset.campusDomain || '', button.dataset.campusFallback || 'services');
      });
      wrapper.insertAdjacentElement('beforebegin', box);
    }
    return box;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function renderSiteAdmin(site) {
    const box = siteAdminContainer();
    const grid = document.querySelector('#campusSiteGroups');
    if (!box) return;
    if (!site) {
      box.dataset.state = 'empty';
      box.replaceChildren(element('p', 'campus-site-admin-hint', '위쪽 버튼에서 사이트를 선택하면 그 사이트의 관리자 화면이 여기에 열립니다.'));
      if (grid) { grid.hidden = false; grid.style.removeProperty('display'); }
      return;
    }
    box.dataset.state = 'selected';
    box.dataset.siteKey = site.key;
    if (grid) { grid.hidden = true; grid.style.setProperty('display', 'none', 'important'); }
    const head = element('header', 'campus-site-admin-head');
    const title = element('div');
    title.append(element('p', 'kicker', `${site.type || '사이트'} · ${LIFECYCLE_STATE[site.lifecycle]?.[1] || '운영 중'}`), element('h3', '', site.name), element('p', 'campus-site-admin-address', surfaceInfo(site).label));
    const actions = element('div', 'campus-site-admin-actions');
    const hubPath = site.adminRoot?.hubPath || '';
    if (hubPath) {
      const open = element('a', 'primary campus-row-action', '사이트관리 열기');
      open.href = hubPath; open.dataset.siteAdminHub = site.key;
      actions.append(open);
    } else if (site.adminRoot) {
      const open = element('a', 'primary campus-row-action', '관리자 홈 열기 ↗');
      open.href = site.adminRoot.adminPath; open.target = '_blank'; open.rel = 'noopener';
      actions.append(open);
    }
    actions.append(makeButton('Status', 'secondary', 'status', site), makeOpenControl(site));
    const back = element('button', 'secondary campus-row-action', '목록 보기');
    back.type = 'button';
    back.addEventListener('click', () => selectSite(''));
    actions.append(back);
    head.append(title, actions);
    const body = element('div', 'campus-site-admin-menus');
    const template = window.EKODISiteAdminMenuTemplate;
    if (hubPath) {
      // SITE-ADMIN-UNIFY-001: 같은 메뉴를 여기 다시 그리지 않는다 — 사이트관리 한 곳에서 관리한다.
      body.append(element('p', 'campus-site-admin-note', `${site.name}의 관리 메뉴는 그 사이트의 「사이트관리」에 모여 있습니다. 「사이트관리 열기」를 누르면 바로 이동하고, 그 화면 위쪽 「플랫폼관리」로 여기로 돌아옵니다.`));
      box.replaceChildren(head, body);
      return;
    }
    if (site.adminRoot) {
      // ADMIN-SITE-EMBED-001: the site's own admin page opens right here, same origin
      // only (?embedded=admin). If the page refuses framing, the menu links remain.
      box.replaceChildren(head, siteAdminFrame(site, target => renderSiteAdminLinks(site, target, template)));
      return;
    }
    renderSiteAdminLinks(site, body, template);
    box.replaceChildren(head, body);
  }

  function siteAdminFrame(site, fallback) {
    const wrap = element('div', 'campus-site-admin-frame');
    const frame = document.createElement('iframe');
    frame.title = `${site.name} 관리자`;
    frame.dataset.siteAdminFrame = site.key;
    frame.loading = 'eager';
    frame.referrerPolicy = 'same-origin';
    const src = new URL(site.adminRoot.adminPath, location.origin);
    src.searchParams.set('embedded', 'admin');
    frame.src = `${src.pathname}${src.search}`;
    let settled = false;
    const refuse = () => {
      if (settled) return;
      settled = true;
      wrap.dataset.state = 'refused';
      const note = element('p', 'campus-site-admin-note', '이 사이트 관리자 화면은 아직 여기에 함께 표시할 수 없어 메뉴 바로가기로 보여드립니다. 위의 "관리자 홈 열기"로 새 창에서 열 수 있습니다.');
      const links = element('div', 'campus-site-admin-menus');
      fallback(links);
      wrap.replaceChildren(note, ...links.childNodes);
    };
    frame.addEventListener('load', () => {
      if (settled) return;
      // A refused frame becomes an opaque error document we cannot read.
      let readable = false;
      try { readable = Boolean(frame.contentDocument && frame.contentWindow.location.href !== 'about:blank'); } catch { readable = false; }
      if (!readable) return refuse();
      settled = true;
      wrap.dataset.state = 'loaded';
    });
    setTimeout(() => { if (!settled && wrap.isConnected) refuse(); }, 15000);
    wrap.dataset.state = 'loading';
    wrap.append(frame);
    return wrap;
  }

  function renderSiteAdminLinks(site, body, template) {
    if (!site.adminRoot) {
      body.append(element('p', 'campus-site-admin-note', '이 사이트는 아직 독립 관리자 주소(/{사이트}/admin)가 등록되지 않았습니다. 등록 전까지는 위의 Status·Open으로 확인합니다. (확인필요)'));
    } else if (!template?.groups?.length) {
      body.append(element('p', 'campus-site-admin-note', '관리자 메뉴 정의를 불러오는 중입니다. 잠시 후 다시 선택해 주세요.'));
    } else {
      const type = site.adminRoot.siteType;
      for (const group of template.groups) {
        const menus = (group.menus || []).filter(menu => !menu.siteTypes || menu.siteTypes.includes(type));
        if (!menus.length) continue;
        const card = element('section', 'campus-site-admin-group');
        const h = element('h4', '', group.ko);
        if (group.readOnly) h.append(element('em', '', '열람 전용'));
        const list = element('div', 'campus-site-admin-links');
        for (const menu of menus) {
          const link = element('a', 'campus-site-admin-link', menu.ko);
          link.href = `${site.adminRoot.adminPath}/${encodeURIComponent(menu.id)}`;
          link.target = '_blank'; link.rel = 'noopener';
          link.dataset.siteAdminMenu = menu.id;
          list.append(link);
        }
        card.append(h, list);
        body.append(card);
      }
      body.append(element('p', 'campus-site-admin-note', '메뉴는 해당 사이트의 고유 관리자 화면에서 열립니다. 권한은 사이트별 역할에 따라 다시 확인됩니다.'));
    }
    return body;
  }

  function selectSite(key, { syncUrl = true } = {}) {
    activeSiteKey = String(key || '');
    const section = currentSiteSection() || 'sites-all';
    const sites = sitesForSection(section);
    const site = sites.find(item => item.key === activeSiteKey) || null;
    if (!site) activeSiteKey = '';
    renderSiteStrip(section, sites);
    renderSiteAdmin(site);
    if (syncUrl) {
      const url = new URL(location.href);
      if (activeSiteKey) url.searchParams.set('site', activeSiteKey); else url.searchParams.delete('site');
      history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }

  function renderSiteStrip(section, sites = sitesForSection(section)) {
    const strip = window.EKODIAdminWorkStrip;
    if (!strip?.render || !section) return false;
    strip.render(sites.map(site => {
      const [state, stateLabel] = LIFECYCLE_STATE[site.lifecycle] || LIFECYCLE_STATE.live;
      return { id: site.key, label: site.name, state, stateLabel: site.adminRoot ? stateLabel : `${stateLabel} · 관리자 주소 미등록`, className: site.adminRoot ? 'has-site-admin' : 'no-site-admin', dataset: { siteKey: site.key } };
    }), {
      owner: 'sites',
      key: section,
      active: activeSiteKey,
      label: `사이트 ${sites.length}`,
      ariaLabel: '분류에 속한 사이트',
      onSelect: key => selectSite(key === activeSiteKey ? '' : key),
    });
    return true;
  }

  function syncSiteManager(section = currentSiteSection()) {
    if (!section || !document.querySelector('#campusSiteGroups')) return;
    const rawRequested = new URLSearchParams(location.search).get('site') || '';
    // Historical selected Jadam tabs hand off to the current active BBQ workspace,
    // not to a synthetic tenant or a privileged admin alias.
    const requested = section === 'sites-clients' && rawRequested === 'jadam' ? 'bbqcg' : rawRequested;
    if (requested !== rawRequested) {
      const url = new URL(location.href);
      url.searchParams.set('site', requested);
      history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
    const sites = sitesForSection(section);
    activeSiteKey = sites.some(site => site.key === requested) ? requested : (sites.some(site => site.key === activeSiteKey) ? activeSiteKey : '');
    renderSiteStrip(section, sites);
    renderSiteAdmin(sites.find(site => site.key === activeSiteKey) || null);
  }

  window.addEventListener('ekodi-admin-site-class-selected', event => {
    const section = String(event.detail?.section || '');
    if (!SITE_SECTION_FILTER[section]) return;
    applySiteSection(section);
    syncSiteManager(section);
  });
  window.addEventListener('ekodi-campus-registry-reconciled', () => syncSiteManager());

  window.addEventListener('ekodi-admin-section-changed', event => {
    const section = String(event.detail?.section || '');
    if (SITE_SECTION_FILTER[section]) { applySiteSection(section); syncSiteManager(section); }
  });

  window.EKODICampus = Object.freeze({
    reconcileRegistryServices,
    refreshCounts: refreshCampusCounts,
    applySiteRelation,
    applySiteSection,
    loadHomepageAdmin,
    selectSite,
    sitesForSection,
    siteAdminRoots: SITE_ADMIN_ROOTS,
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();