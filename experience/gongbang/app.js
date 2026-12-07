(() => {
  'use strict';
  const BASE = '/gongbang/';
  const PLANS_KEY = 'ekodi_gongbang_plans_v1';
  const LANG_KEY = 'ekodi_gongbang_lang';
  const T = {
    ko: {
      skip:'본문으로 바로가기', brand:'에코디공방', 'nav.fields':'분야', 'nav.plan':'제작 계획', 'nav.flow':'이용 흐름',
      eyebrow:'CRAFT · MAKE · LEARN · SHARE', slogan:'상상을 현실로,<br>창작을 일상으로.',
      lead:'손끝의 상상이 작품이 되기까지. 분야와 수량을 고르면 재료와 공정의 흐름, AI 참고 범위를 바로 보여 드립니다.',
      'p1.t':'정직한 견적', 'p1.d':'AI 참고 범위와 확정 견적을 분명히 구분합니다.', 'p2.t':'내 기기에만 저장', 'p2.d':'계획은 이 기기에만 남고, 개인정보를 받지 않습니다.',
      'p3.t':'지역 장인과 함께', 'p3.d':'청계에서 시작해 지역 공방과 작가를 잇습니다.', 'band.t':'작은 공방, 큰 시작',
      'band.d':'공방 창업을 꿈꾼다면 준비 순서와 판매 채널, 지원사업까지 한 흐름으로 안내합니다.', 'band.cta':'창업 안내 보기', more:'자세히 보기',
      'cta.plan':'제작 계획하기', 'cta.class':'체험·교육 보기', 'cta.print':'인쇄물 시안',
      honest:'지금은 1단계 공개 서비스입니다. 계획과 참고 범위는 바로 쓸 수 있고, 제작 의뢰 접수와 결제는 아직 열지 않았습니다.',
      'fields.title':'무엇을 만들까요?', foot:'에코디공방은 에코디비즈가 운영하는 에코디 플랫폼 서비스입니다. 모든 금액은 참고용이며 확정 견적이 아닙니다. 사진은 AI로 생성한 연출 이미지입니다.',
      live:'바로 사용', linked:'에코디 서비스 연결', preparing:'2단계 준비 중',
      planTitle:'제작 계획하기', planSub:'분야·수량·완성도를 고르면 AI 참고 범위를 계산합니다. 입력한 내용은 이 기기에만 저장됩니다.',
      field:'분야', item:'품목', qty:'수량', level:'완성도', basic:'기본', standard:'표준', premium:'고급', idea:'만들고 싶은 것 (선택)',
      ideaPh:'예: 교회 성탄행사용 머그컵, 로고 한쪽 인쇄', estimate:'참고 범위 보기', save:'이 기기에 계획 저장', request:'제작 의뢰하기',
      range:'AI 참고 범위', saved:'저장한 계획', none:'아직 저장한 계획이 없습니다.', savedOk:'이 기기에 저장했습니다.',
      noEst:'이 분야는 금액 대신 안내와 연결을 제공합니다.', go:'바로 가기', back:'← 공방 홈', planThis:'이 분야로 계획하기',
      flowTitle:'이용 흐름', flowSub:'상상에서 나눔까지, 에코디공방은 여섯 걸음으로 함께합니다.', loadErr:'목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
      qtyErr:'수량은 1에서 10,000 사이의 숫자로 적어 주세요.', won:'원',
    },
    en: {
      skip:'Skip to content', brand:'EKODI Gongbang', 'nav.fields':'Fields', 'nav.plan':'Plan', 'nav.flow':'How it works',
      eyebrow:'CRAFT · MAKE · LEARN · SHARE', slogan:'Imagination made real.<br>Making, every day.',
      lead:'From an idea in your hands to a finished piece. Pick a field and quantity to see materials, process and an AI reference range.',
      'p1.t':'Honest estimates', 'p1.d':'AI reference ranges are always kept apart from confirmed quotes.', 'p2.t':'Stays on your device', 'p2.d':'Plans stay on this device; no personal data is collected.',
      'p3.t':'With local makers', 'p3.d':'Starting in Cheonggye, connecting local studios and artists.', 'band.t':'A small studio, a big start',
      'band.d':'Dreaming of your own studio? Follow one path from preparation to sales channels and support programs.', 'band.cta':'Startup guide', more:'Explore',
      'cta.plan':'Plan a project', 'cta.class':'Classes', 'cta.print':'Print drafts',
      honest:'This is the phase 1 public service. Planning and reference ranges work now; request intake and payments are not open yet.',
      'fields.title':'What shall we make?', foot:'EKODI Gongbang is an EKODI platform service operated by EKODIBIZ. All amounts are references, not confirmed quotes. Photos are AI-generated staged images.',
      live:'Available', linked:'Linked EKODI service', preparing:'Coming in phase 2',
      planTitle:'Plan a project', planSub:'Choose field, quantity and finish to get an AI reference range. Your plan stays on this device.',
      field:'Field', item:'Item', qty:'Quantity', level:'Finish', basic:'Basic', standard:'Standard', premium:'Premium', idea:'What you want to make (optional)',
      ideaPh:'e.g. Christmas mugs with a logo on one side', estimate:'See range', save:'Save plan on this device', request:'Request production',
      range:'AI reference range', saved:'Saved plans', none:'No saved plans yet.', savedOk:'Saved on this device.',
      noEst:'This field offers guidance and links instead of prices.', go:'Open', back:'← Gongbang home', planThis:'Plan in this field',
      flowTitle:'How it works', flowSub:'From imagination to sharing, in six steps.', loadErr:'Could not load the catalog. Please try again shortly.',
      qtyErr:'Enter a quantity between 1 and 10,000.', won:'KRW',
    },
  };
  const store = {
    get(k){ try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v){ try { localStorage.setItem(k, v); return true; } catch { return false; } },
  };
  let lang = store.get(LANG_KEY) === 'en' ? 'en' : 'ko';
  let catalog = null;
  const t = (k) => (T[lang] && T[lang][k]) || T.ko[k] || k;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const $ = (s) => document.querySelector(s);
  const L = (m, k) => (lang === 'en' ? m[k + 'En'] : m[k]) || m[k];
  const IMG_V = '2';
  const img = (id) => `${BASE}img/${encodeURIComponent(id)}.webp?v=${IMG_V}`;
  const fmt = (n) => Number(n).toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR');

  function route(){
    const rest = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length).replace(/\/+$/, '') : '';
    return rest.split('/')[0] || '';
  }
  function applyStatic(){
    document.documentElement.lang = lang === 'en' ? 'en' : 'ko-KR';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if(k === 'slogan') el.innerHTML = t(k); else el.textContent = t(k);
    });
    const b = $('#gb-lang'); if(b) b.textContent = lang === 'en' ? '한국어' : 'EN';
    const r = route();
    document.querySelectorAll('.gb-nav a').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const on = (r === 'order' && href.endsWith('/order/')) || (r === 'flow' && href.endsWith('/flow/'));
      if(on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  function renderGrid(){
    const host = $('#gb-grid'); if(!host || !catalog) return;
    host.innerHTML = catalog.modules.map((m) => `<a class="gb-card" href="${BASE}${esc(m.id)}/"><figure><img src="${img(m.id)}" alt="" loading="lazy" width="900" height="675"></figure><div class="body"><h3>${esc(L(m, 'name'))}</h3><p>${esc(L(m, 'summary'))}</p><div class="meta"><span class="gb-badge ${esc(m.status)}">${esc(t(m.status))}</span><span>${esc(t('more'))} →</span></div></div></a>`).join('');
  }
  function loadPlans(){ try { const v = JSON.parse(store.get(PLANS_KEY) || '[]'); return Array.isArray(v) ? v.slice(0, 10) : []; } catch { return []; } }
  function savedHtml(){
    const plans = loadPlans();
    const items = plans.map((p) => `<li>${esc(p.date)} · ${esc(p.moduleName)} · ${esc(p.item)} × ${esc(fmt(p.quantity))}${p.range ? ' · ' + esc(p.range) : ''}${p.idea ? ' — ' + esc(p.idea) : ''}</li>`).join('');
    return `<div class="gb-saved"><h3>${esc(t('saved'))}</h3>${items ? `<ul>${items}</ul>` : `<p class="gb-msg">${esc(t('none'))}</p>`}</div>`;
  }
  function plannerHtml(selected){
    const mods = catalog.modules.filter((m) => m.status !== 'preparing');
    const cur = mods.find((m) => m.id === selected) || mods[0];
    const opts = mods.map((m) => `<option value="${esc(m.id)}"${m.id === cur.id ? ' selected' : ''}>${esc(L(m, 'name'))}</option>`).join('');
    const items = (lang === 'en' ? cur.itemsEn : cur.items).map((x) => `<option>${esc(x)}</option>`).join('');
    return `<div class="gb-panel" id="gb-planner"><h2>${esc(t('planTitle'))}</h2><p class="sub">${esc(t('planSub'))}</p>
      <form class="gb-form" id="gb-form" novalidate>
        <label>${esc(t('field'))}<select name="module" id="gb-module">${opts}</select></label>
        <label>${esc(t('item'))}<select name="item" id="gb-item">${items}</select></label>
        <label>${esc(t('qty'))}<input name="quantity" id="gb-qty" inputmode="numeric" pattern="[0-9]*" value="10" maxlength="5" required></label>
        <label>${esc(t('level'))}<select name="level"><option value="basic">${esc(t('basic'))}</option><option value="standard" selected>${esc(t('standard'))}</option><option value="premium">${esc(t('premium'))}</option></select></label>
        <label class="wide">${esc(t('idea'))}<textarea name="idea" maxlength="500" placeholder="${esc(t('ideaPh'))}"></textarea></label>
        <div class="row"><button class="gb-btn gb-primary" type="submit">${esc(t('estimate'))}</button><button class="gb-btn" type="button" id="gb-save">${esc(t('save'))}</button><button class="gb-btn" type="button" id="gb-request">${esc(t('request'))}</button></div>
      </form>
      <div id="gb-out"></div><div id="gb-msg" class="gb-msg" role="status"></div>
      <div id="gb-saved">${savedHtml()}</div></div>`;
  }
  let lastRange = '';
  function bindPlanner(){
    const form = $('#gb-form'); if(!form) return;
    const msg = (text, err) => { const el = $('#gb-msg'); el.textContent = text || ''; el.className = 'gb-msg' + (err ? ' err' : ''); };
    $('#gb-module').addEventListener('change', (e) => { const keep = form.quantity.value; renderView(e.target.value, true); const q = $('#gb-qty'); if(q) q.value = keep; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg('');
      const q = String(form.quantity.value || '').trim();
      if(!/^\d{1,5}$/.test(q) || Number(q) < 1 || Number(q) > 10000){ msg(t('qtyErr'), true); return; }
      const params = new URLSearchParams({ module:form.module.value, quantity:q, level:form.level.value });
      try {
        const r = await fetch(`${BASE}api/estimate?${params}`, { headers:{ accept:'application/json' } });
        const d = await r.json();
        if(!d.ok){ $('#gb-out').innerHTML = `<div class="gb-result"><p>${esc(d.error === 'not_estimable' ? t('noEst') : t('qtyErr'))}</p></div>`; lastRange = ''; return; }
        lastRange = `${fmt(d.min)}~${fmt(d.max)}${t('won')}`;
        $('#gb-out').innerHTML = `<div class="gb-result"><span>${esc(t('range'))}</span><br><strong>${esc(lastRange)}</strong><small>${esc(lang === 'en' ? d.noticeEn : d.notice)}</small></div>`;
      } catch { msg(t('loadErr'), true); }
    });
    $('#gb-save').addEventListener('click', () => {
      const m = catalog.modules.find((x) => x.id === form.module.value);
      const plans = loadPlans();
      plans.unshift({ date:new Date().toISOString().slice(0, 10), module:m.id, moduleName:L(m, 'name'), item:form.item.value, quantity:Number(form.quantity.value) || 0, range:lastRange, idea:String(form.idea.value || '').slice(0, 500) });
      store.set(PLANS_KEY, JSON.stringify(plans.slice(0, 10)));
      $('#gb-saved').innerHTML = savedHtml(); msg(t('savedOk'));
    });
    $('#gb-request').addEventListener('click', async () => {
      try { const r = await fetch(`${BASE}api/requests`, { method:'POST', headers:{ 'content-type':'application/json' }, body:'{}' }); const d = await r.json(); msg(lang === 'en' ? d.messageEn : d.message); }
      catch { msg(t('loadErr'), true); }
    });
  }
  function renderView(selected, keepScroll){
    const view = $('#gb-view'); if(!view || !catalog) return;
    const r = selected || route();
    const mod = catalog.modules.find((m) => m.id === r);
    if(r === 'order' || (selected && mod)){ view.innerHTML = plannerHtml(mod ? mod.id : ''); bindPlanner(); }
    else if(r === 'flow'){
      view.innerHTML = `<div class="gb-panel"><h2>${esc(t('flowTitle'))}</h2><p class="sub">${esc(t('flowSub'))}</p><ol class="gb-flow">${catalog.flow.map((s) => `<li><b>${esc(s.step)}. ${esc(L(s, 'name'))}</b>${esc(L(s, 'text'))}</li>`).join('')}</ol></div>`;
    } else if(mod){
      const chips = (lang === 'en' ? mod.itemsEn : mod.items).map((x) => `<span>${esc(x)}</span>`).join('');
      const action = mod.status === 'linked' && mod.link ? `<a class="gb-btn gb-primary" href="${esc(mod.link)}">${esc(t('go'))} →</a>`
        : mod.status === 'live' && mod.unit[1] > 0 ? `<a class="gb-btn gb-primary" href="${BASE}order/" data-plan="${esc(mod.id)}">${esc(t('planThis'))}</a>` : '';
      view.innerHTML = `<div class="gb-panel gb-detail"><figure><img src="${img(mod.id)}" alt="${esc(L(mod, 'name'))}" width="900" height="675"></figure><div class="txt"><a class="gb-back" href="${BASE}">${esc(t('back'))}</a><p class="gb-kicker" style="margin-top:14px">${esc(mod.nameEn.toUpperCase())}</p><h2>${esc(L(mod, 'name'))}</h2><p class="sub">${esc(L(mod, 'summary'))}</p><div class="gb-chips">${chips}</div><span class="gb-badge ${esc(mod.status)}">${esc(t(mod.status))}</span><div class="gb-actions" style="margin-top:18px">${action}</div></div></div>`;
      const plan = view.querySelector('[data-plan]');
      if(plan) plan.addEventListener('click', (e) => { e.preventDefault(); renderView(mod.id); });
    } else view.innerHTML = '';
    if(!keepScroll && view.innerHTML && r) view.scrollIntoView({ block:'start' });
  }
  function renderAll(){ applyStatic(); renderGrid(); renderView(); }
  async function init(){
    applyStatic();
    const b = $('#gb-lang');
    if(b) b.addEventListener('click', () => { lang = lang === 'en' ? 'ko' : 'en'; store.set(LANG_KEY, lang); renderAll(); });
    try {
      const r = await fetch(`${BASE}api/catalog`, { headers:{ accept:'application/json' } });
      if(!r.ok) throw new Error('HTTP ' + r.status);
      catalog = await r.json();
      renderAll();
    } catch { const g = $('#gb-grid'); if(g) g.innerHTML = `<p class="gb-msg err">${esc(t('loadErr'))}</p>`; }
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
