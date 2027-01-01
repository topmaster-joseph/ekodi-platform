(() => {
  'use strict';

  const MODULE_ID = 'ekodi-control-tower';
  const HEALTH_ID = 'ekodiSystemHealth';
  const API = 'https://ekodi.kr';
  const TOKEN_KEY = 'ekodi-auth-token';
  const REPOSITORY = 'topmaster-joseph/ekodi-platform';
  const RUNS_URL = `https://api.github.com/repos/${REPOSITORY}/actions/runs?per_page=40`;
  const RELEASE_WORKFLOWS = new Set([
    'deploy-site-core.yml','deploy-control-api.yml','deploy-finance.yml','sync-marketing-ai.yml',
    'deploy-community.yml','deploy-books.yml','deploy-social.yml'
  ]);
  const TABS = Object.freeze([['summary','확인할 것'],['deploy','실행·배포'],['services','서비스']]);
  let mounted = false;
  let loadPromise = null;
  let snapshot = null;

  function token() { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
  function el(tag, text = '', className = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function stateLabel(state) {
    return ({online:'정상',ok:'정상',good:'정상',healthy:'정상',active:'정상',success:'정상',warning:'주의',warn:'주의',degraded:'주의',error:'장애',failed:'장애',offline:'장애',pending:'확인 중',unknown:'확인 필요'})[String(state || '').toLowerCase()] || '확인 필요';
  }
  function stateTone(state) {
    const value = String(state || '').toLowerCase();
    if (['ok','good','healthy','success','active','online'].includes(value)) return 'ok';
    if (['warning','warn','degraded','queued','pending','in_progress'].includes(value)) return 'warn';
    if (['error','failed','failure','offline','cancelled'].includes(value)) return 'bad';
    return 'muted';
  }
  function timestamp(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('ko-KR', { dateStyle:'short', timeStyle:'short' });
  }
  function serviceList(data) {
    if (Array.isArray(data?.services)) return data.services;
    if (Array.isArray(data?.items)) return data.items;
    if (Array.isArray(data?.overview?.services)) return data.overview.services;
    return [];
  }
  function serviceState(item) {
    if (!item) return 'unknown';
    if (item.latest?.ok === true || item.ok === true) return 'ok';
    if (item.latest?.ok === false || item.ok === false) return 'error';
    // 서버 점검값은 online/degraded/offline이다. 등록 상태(active)는 점검 결과가 아니므로 정상으로 세지 않는다.
    return item.latest?.status || item.health || item.status || 'unknown';
  }
  function classifyServices(items, words) {
    const terms = words.map(value => value.toLowerCase());
    return items.filter(item => {
      const hay = [item.id,item.name,item.domain,item.url,item.group].filter(Boolean).join(' ').toLowerCase();
      return terms.some(term => hay.includes(term));
    });
  }
  async function getOverview() {
    const response = await fetch(`${API}/api/control/overview`, {
      cache:'no-store',
      headers: token() ? { authorization:`Bearer ${token()}` } : {},
    });
    if (!response.ok) throw new Error(`Control API ${response.status}`);
    return response.json();
  }
  async function getRuns() {
    const response = await fetch(RUNS_URL, {
      cache:'no-store',
      headers:{ accept:'application/vnd.github+json', 'x-github-api-version':'2022-11-28' },
    });
    if (!response.ok) throw new Error(`GitHub Actions ${response.status}`);
    const data = await response.json();
    return (data.workflow_runs || []).filter(run => RELEASE_WORKFLOWS.has(String(run.path || '').split('/').pop())).slice(0, 30);
  }
  function summarize(overview, runs) {
    const services = serviceList(overview);
    const operational = services.filter(item => ['active','production','live',''].includes(String(item.operationalState || item.state || '').toLowerCase()) || item.latest);
    const states = operational.map(serviceState);
    const bad = states.filter(value => stateTone(value) === 'bad').length;
    const warn = states.filter(value => stateTone(value) === 'warn' || stateTone(value) === 'muted').length;
    const ok = Math.max(0, operational.length - bad - warn);
    const running = runs.filter(run => run.status === 'in_progress').length;
    const queued = runs.filter(run => run.status === 'queued' || run.status === 'requested' || run.status === 'waiting').length;
    const failed = runs.filter(run => run.status === 'completed' && run.conclusion && !['success','skipped','cancelled'].includes(run.conclusion)).length;
    const authData = classifyServices(services,['auth','api','d1','database','supabase','storage']);
    return { services, operational, ok, warn, bad, running, queued, failed, authData };
  }
  function navigate(section) {
    if (window.EKODIAdminPanels?.activate) {
      window.EKODIAdminPanels.activate(section);
      return;
    }
    document.querySelector(`.sidebar [data-section="${section}"]`)?.click();
  }
  function metric(label, value, note, tone = 'muted') {
    const card = el('article','',`ct-metric is-${tone}`);
    card.append(el('small',label), el('strong',String(value)), el('span',note));
    return card;
  }
  function renderDock(summary) {
    let dock = document.getElementById('ekodiControlTowerDock');
    if (!dock) {
      dock = el('aside','','ct-command-dock');
      dock.id = 'ekodiControlTowerDock';
      dock.setAttribute('aria-label','EKODI 운영 상태 요약');
      document.body.append(dock);
    }
    dock.replaceChildren();
    const title = el('button','','ct-dock-title');
    title.type = 'button';
    title.append(el('strong','운영관제'), el('span','Control Tower'));
    title.addEventListener('click', () => navigate('platform-overview'));
    dock.append(
      title,
      metric('정상',summary.ok,'서비스','ok'),
      metric('주의',summary.warn,'확인 필요',summary.warn ? 'warn' : 'ok'),
      metric('장애',summary.bad,'즉시 확인',summary.bad ? 'bad' : 'ok'),
      metric('실행',summary.running + summary.queued,'배포·작업',summary.running + summary.queued ? 'warn' : 'muted')
    );
  }
  function ensureTower(section) {
    let tower = section.querySelector('#'+MODULE_ID);
    if (tower) return tower;
    tower = el('div','','ct-shell');
    tower.id = MODULE_ID;
    tower.innerHTML = `
      <div class="ct-head">
        <div><p class="kicker">EKODI OPERATIONS CONTROL TOWER</p><h2 class="sr-only">운영 관제</h2></div>
        <div class="ct-head-actions"><span data-ct-updated>확인 전</span><button type="button" class="secondary" data-ct-refresh>↻ 새로고침</button></div>
      </div>
      <div class="ct-statusbar" data-ct-statusbar></div>
      <nav class="ct-tabs" role="tablist" aria-label="운영 관제 분류"></nav>
      <div class="ct-panels"></div>
      <aside class="ct-drawer" data-ct-drawer hidden aria-live="polite"></aside>
    `;
    section.prepend(tower);
    for (const child of [...section.children]) if (child !== tower) child.classList.add('ct-health-detail');
    const tabs = tower.querySelector('.ct-tabs');
    const panels = tower.querySelector('.ct-panels');
    for (const [id,label] of TABS) {
      const button = el('button',label,'ct-tab');
      button.type = 'button';
      button.dataset.ctTab = id;
      button.setAttribute('role','tab');
      button.setAttribute('aria-selected',id === 'summary' ? 'true' : 'false');
      tabs.append(button);
      const panel = el('section','','ct-panel');
      panel.dataset.ctPanel = id;
      panel.hidden = id !== 'summary';
      panels.append(panel);
    }
    tabs.addEventListener('click', event => {
      const button = event.target.closest('[data-ct-tab]');
      if (!button) return;
      const id = button.dataset.ctTab;
      tabs.querySelectorAll('[data-ct-tab]').forEach(node => node.setAttribute('aria-selected',String(node === button)));
      panels.querySelectorAll('[data-ct-panel]').forEach(panel => { panel.hidden = panel.dataset.ctPanel !== id; });
    });
    tower.querySelector('[data-ct-refresh]').addEventListener('click', () => load(true));
    return tower;
  }
  function renderStatusbar(tower, summary) {
    const host = tower.querySelector('[data-ct-statusbar]');
    host.replaceChildren(
      metric('서비스 정상',summary.ok,'현재 정상','ok'),
      metric('주의',summary.warn,'확인 필요',summary.warn ? 'warn' : 'ok'),
      metric('장애',summary.bad,'즉시 확인',summary.bad ? 'bad' : 'ok'),
      metric('실행 중',summary.running,'GitHub Actions',summary.running ? 'warn' : 'muted'),
      metric('대기',summary.queued,'배포 게이트',summary.queued ? 'warn' : 'muted'),
      metric('최근 실패',summary.failed,'Actions 30건',summary.failed ? 'bad' : 'ok')
    );
  }
  function serviceRow(item) {
    const tone = stateTone(serviceState(item));
    const row = el('div','','ct-row ct-row-static');
    const name = item.name || item.id || item.domain || '서비스';
    const ms = item.latest?.responseMs ?? item.latest?.responseTime ?? item.responseMs;
    const primary = el('span');
    primary.append(el('strong',name),el('small',item.latest?.error || item.domain || item.url || item.group || ''));
    const meta = el('span');
    meta.append(el('b',stateLabel(serviceState(item)),`ct-state is-${tone}`));
    if (Number.isFinite(Number(ms)) && ms !== null && ms !== undefined) meta.append(el('small',`${Number(ms)} ms`));
    row.append(primary,meta);
    return row;
  }
  // 숫자를 되풀이하지 않고, 확인할 대상의 이름을 바로 보여준다.
  function renderSummary(panel, summary, runs) {
    panel.replaceChildren();
    const rows = el('div','','ct-rows');
    for (const item of summary.operational.filter(item => stateTone(serviceState(item)) !== 'ok').slice(0,20)) rows.append(serviceRow(item));
    for (const run of failedRuns(runs).slice(0,5)) rows.append(runRow(run));
    if (!rows.children.length) rows.append(el('div',summary.operational.length ? '지금 확인할 문제가 없습니다.' : '서비스 상태를 아직 받지 못했습니다.','ct-empty'));
    panel.append(rows);
  }
  const failedRuns = runs => runs.filter(run => run.status === 'completed' && run.conclusion && !['success','skipped','cancelled'].includes(run.conclusion));
  const RUN_LABEL = Object.freeze({success:'성공',failure:'실패',cancelled:'취소',skipped:'건너뜀',timed_out:'시간 초과',action_required:'확인 필요',queued:'대기',requested:'대기',waiting:'대기',pending:'대기',in_progress:'진행 중'});
  function runRow(run) {
    const key = run.status === 'completed' ? (run.conclusion || 'success') : (run.status || 'queued');
    const tone = key === 'success' ? 'ok' : ['failure','timed_out'].includes(key) ? 'bad' : ['cancelled','skipped'].includes(key) ? 'muted' : 'warn';
    const row = el('button','','ct-row');
    row.type = 'button';
    const primary = el('span');
    const title = run.display_title || run.name || '배포 작업';
    primary.append(el('strong',title));
    if (run.name && run.name !== title) primary.append(el('small',run.name));
    const meta = el('span');
    meta.append(el('b',RUN_LABEL[key] || key,`ct-state is-${tone}`),el('small',timestamp(run.updated_at)));
    row.append(primary,meta);
    row.addEventListener('click', () => { if (run.html_url) window.open(run.html_url,'_blank','noopener'); });
    return row;
  }
  function renderDeploy(panel, runs) {
    panel.replaceChildren();
    const rows = el('div','','ct-rows');
    for (const run of runs.slice(0,12)) rows.append(runRow(run));
    if (!rows.children.length) rows.append(el('div','최근 배포 작업을 찾지 못했습니다.','ct-empty'));
    panel.append(rows);
  }
  function renderServices(panel, summary) {
    panel.replaceChildren();
    const rows = el('div','','ct-rows');
    for (const item of summary.operational.slice(0,40)) rows.append(serviceRow(item));
    if (!rows.children.length) rows.append(el('div','표시할 서비스 상태가 없습니다.','ct-empty'));
    panel.append(rows);
  }
  function render(tower, overview, runs) {
    const summary = summarize(overview,runs);
    snapshot = { overview,runs,summary };
    renderDock(summary);
    renderStatusbar(tower,summary);
    renderSummary(tower.querySelector('[data-ct-panel="summary"]'),summary,runs);
    renderDeploy(tower.querySelector('[data-ct-panel="deploy"]'),runs);
    renderServices(tower.querySelector('[data-ct-panel="services"]'),summary);
    tower.querySelector('[data-ct-updated]').textContent = `최근 확인 ${new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})}`;
  }
  function setMode(sectionId = window.EKODIAdminPanels?.current?.() || '') {
    const section = document.getElementById(HEALTH_ID);
    if (!section) return;
    section.classList.toggle('ct-overview-mode',sectionId === 'platform-overview');
  }
  async function load(force = false) {
    if (loadPromise && !force) return loadPromise;
    const section = document.getElementById(HEALTH_ID);
    const tower = section ? ensureTower(section) : null;
    const refresh = tower?.querySelector('[data-ct-refresh]');
    if (refresh) refresh.disabled = true;
    loadPromise = Promise.allSettled([getOverview(),getRuns()]).then(results => {
      const overview = results[0].status === 'fulfilled' ? results[0].value : {};
      const runs = results[1].status === 'fulfilled' ? results[1].value : [];
      const summary = summarize(overview,runs);
      snapshot = { overview,runs,summary };
      renderDock(summary);
      if (tower) render(tower,overview,runs);
      const errors = results.filter(item => item.status === 'rejected').map(item => item.reason?.message).filter(Boolean);
      if (tower && errors.length) tower.querySelector('[data-ct-updated]').textContent = `일부 원본 확인 필요 · ${errors.join(' · ')}`;
      return snapshot;
    }).finally(() => {
      if (refresh) refresh.disabled = false;
      loadPromise = null;
    });
    return loadPromise;
  }
  function enhance() {
    const section = document.getElementById(HEALTH_ID);
    if (!section) return false;
    ensureTower(section);
    setMode();
    load(false);
    mounted = true;
    return true;
  }
  function watch() {
    load(false);
    if (enhance()) return;
    const root = document.querySelector('.content') || document.body;
    const observer = new MutationObserver(() => {
      if (!enhance()) return;
      observer.disconnect();
    });
    observer.observe(root,{childList:true,subtree:true});
  }
  function openOverview() {
    navigate('platform-overview');
    window.setTimeout(() => load(false),50);
  }

  watch();
  window.addEventListener('ekodi-feature-installed',watch);
  window.addEventListener('ekodi-admin-ready',watch);
  window.addEventListener('ekodi-admin-section-changed',event => {
    setMode(event.detail?.section || '');
    if (event.detail?.section === 'platform-overview' || event.detail?.section === 'health') load(false);
  });
  window.EKODIControlTower = Object.freeze({ load, open:openOverview, snapshot:() => snapshot, mounted:() => mounted });
})();
