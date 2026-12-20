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
      'p1.t':'정직한 견적', 'p1.d':'AI 참고 범위와 확정 견적을 분명히 구분합니다.', 'p2.t':'필요한 것만 받습니다', 'p2.d':'계획은 이 기기에 남고, 의뢰는 로그인한 계정으로만 연결합니다. 전화번호·주소는 받지 않습니다.',
      'p3.t':'지역 장인과 함께', 'p3.d':'청계에서 시작해 지역 공방과 작가를 잇습니다.', 'band.t':'작은 공방, 큰 시작',
      'band.d':'공방 창업을 꿈꾼다면 준비 순서와 판매 채널, 지원사업까지 한 흐름으로 안내합니다.', 'band.cta':'창업 안내 보기', more:'자세히 보기',
      'cta.plan':'제작 계획하기', 'cta.class':'체험·교육 보기', 'cta.print':'인쇄물 시안',
      honest:'계획과 참고 범위는 누구나 바로 쓸 수 있고, 제작 의뢰와 파트너 신청은 에코디 로그인 후 접수합니다. 결제는 아직 받지 않습니다.',
      'fields.title':'무엇을 만들까요?', foot:'에코디공방은 에코디비즈가 운영하는 에코디 플랫폼 서비스입니다. 모든 금액은 참고용이며 확정 견적이 아닙니다. 사진은 AI로 생성한 연출 이미지입니다.',
      live:'바로 사용', linked:'에코디 서비스 연결', preparing:'2단계 준비 중',
      planTitle:'제작 계획하기', planSub:'분야·수량·완성도를 고르면 AI 참고 범위를 계산합니다. 「계획 저장」은 이 기기에만, 「제작 의뢰」는 로그인 후 담당자에게 전달됩니다.',
      field:'분야', item:'품목', qty:'수량', level:'완성도', basic:'기본', standard:'표준', premium:'고급', idea:'만들고 싶은 것 (선택)',
      ideaPh:'예: 교회 성탄행사용 머그컵, 로고 한쪽 인쇄', estimate:'참고 범위 보기', save:'이 기기에 계획 저장', request:'제작 의뢰하기',
      range:'AI 참고 범위', saved:'저장한 계획', none:'아직 저장한 계획이 없습니다.', savedOk:'이 기기에 저장했습니다.',
      noEst:'이 분야는 금액 대신 안내와 연결을 제공합니다.', go:'바로 가기', back:'← 공방 홈', planThis:'이 분야로 계획하기', aiTitle:'AI 시안 만들기', aiSub:'만들고 싶은 것을 적으면 AI가 참고용 시안 이미지를 그립니다. 로그인한 회원만, 1분에 3장까지 이용할 수 있습니다.', aiPh:'예: 우리 교회 이름을 새긴 원목 머그 받침', aiGo:'시안 만들기', aiWait:'시안을 그리는 중입니다… (10~20초)', aiNote:'AI 생성 참고 시안입니다. 실제 제작물·견적과 다를 수 있습니다.', aiLogin:'AI 시안은 로그인 후 이용할 수 있습니다.', aiFail:'지금은 시안을 만들 수 없습니다. 잠시 후 다시 시도해 주세요.', aiRate:'잠시 후 다시 시도해 주세요. (1분에 3장까지)', aiShort:'만들고 싶은 것을 조금 더 적어 주세요.', aiLoginGo:'로그인하기',
      flowTitle:'이용 흐름', flowSub:'상상에서 나눔까지, 에코디공방은 여섯 걸음으로 함께합니다.', loadErr:'목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
      qtyErr:'수량은 1에서 10,000 사이의 숫자로 적어 주세요.', won:'원',
      priceTitle:'굿즈 기본 사양 정가', priceSub:'개당 단가 · 부가세 별도 · 수량이 많을수록 내려갑니다. 디자인 의뢰 3만 원, 합계 3만 원 이하 택배비 3,000원.', priceQty:'수량', priceSpec:'기본 사양', priceFrom:'개 이상', listPrice:'정가 견적 (부가세 포함)', unitP:'단가', goodsP:'상품', designP:'디자인 의뢰', vatP:'부가세', shipP:'택배비', totalP:'결제 예정 금액', designAsk:'디자인을 맡길게요 (+30,000원, 부가세 별도)', belowMin:'이 품목은 최소 {n}개부터 주문할 수 있습니다.', consult:'{n}개를 넘는 수량은 담당자가 따로 견적을 드립니다. 의뢰해 주세요.', payInfo:'결제: 의뢰 → 담당자 파일 확인 → 결제링크(토스·에코디비즈) 발송. 회원가입·앱 설치 없이 카드·간편결제·계좌이체로 결제합니다.', payLink:'결제링크 만들기',
      'nav.my':'내 공방', consent:'확정 견적이 아니며, 담당자가 에코디 계정으로 연락하는 데 동의합니다.', needConsent:'동의 항목을 확인해 주세요.',
      needLogin:'제작 의뢰는 에코디 로그인 후 접수할 수 있습니다.', login:'로그인하고 의뢰하기', sending:'접수하는 중입니다…',
      done:'의뢰가 정상 접수되었습니다.', doneNo:'접수번호', doneNext:'진행 상황은 「내 공방」에서 확인하세요.', limit:'오늘은 더 접수할 수 없습니다(하루 20건). 내일 다시 시도해 주세요.',
      failed:'접수하지 못했습니다. 잠시 후 다시 시도해 주세요.', contact:'기타 문의: 에코디비즈 담당 정찬균 · 010-3501-8542 · joseph@ekodibiz.kr',
      myTitle:'내 공방', mySub:'내가 보낸 제작 의뢰와 파트너 신청을 확인합니다. 본인만 볼 수 있습니다.', myReq:'제작 의뢰', myPartner:'파트너 신청',
      noReq:'아직 보낸 의뢰가 없습니다.', cancel:'의뢰 취소', cancelled:'취소했습니다.', reply:'담당자 답변', noPartner:'파트너 신청 내역이 없습니다.', applyNow:'파트너 신청하기',
      withdraw:'신청 철회', 'st.received':'접수됨', 'st.reviewing':'검토 중', 'st.answered':'답변 완료', 'st.closed':'종료', 'st.cancelled':'취소됨',
      'st.pending':'검토 대기', 'st.approved':'승인', 'st.rejected':'반려', 'st.withdrawn':'철회',
      joinTitle:'제작 파트너 신청', joinSub:'지역 공방·작가·제작소·강사로 함께해 주세요. 담당자가 검토한 뒤 승인 여부를 알려 드립니다.',
      pType:'유형', 'pt.studio':'공방', 'pt.artist':'작가', 'pt.fabricator':'제작소', 'pt.instructor':'강사', pName:'공방·활동 이름', pRegion:'지역', pCrafts:'분야(예: 목공예, 도자기)',
      pIntro:'소개 (선택)', pUrl:'포트폴리오 주소 (선택, https://)', pConsent:'입력한 내용을 에코디공방 파트너 검토에 사용하는 데 동의합니다.', apply:'신청하기',
      applied:'파트너 신청이 정상 접수되었습니다. 검토 결과는 「내 공방」에서 확인할 수 있습니다.', dupApply:'이미 신청한 내역이 있습니다. 「내 공방」에서 확인해 주세요.', urlErr:'포트폴리오 주소는 https:// 로 시작해야 합니다.',
      invalid:'필수 항목을 2자 이상 적어 주세요.', staff:'담당자 관리', staffSub:'공방 담당자와 최고관리자에게만 보입니다. 상태와 답변을 저장하면 회원의 「내 공방」에 바로 보입니다.', save2:'저장', saved2:'저장했습니다.',
      crew:'공방 담당자 지정', crewSub:'최고관리자만 보입니다. 에코디 계정 이메일로 지정하면 그 사람은 공방 의뢰·신청을 보고 답변할 수 있습니다(다른 권한 없음).', crewEmail:'담당자 에코디 계정 이메일', crewAdd:'지정', crewDel:'해제', crewNone:'지정된 담당자가 없습니다.', crewNotFound:'확인된 에코디 계정을 찾지 못했습니다.', crewEmailErr:'이메일 형식을 확인해 주세요.', crewTest:'점검용',
    },
    en: {
      skip:'Skip to content', brand:'EKODI Gongbang', 'nav.fields':'Fields', 'nav.plan':'Plan', 'nav.flow':'How it works',
      eyebrow:'CRAFT · MAKE · LEARN · SHARE', slogan:'Imagination made real.<br>Making, every day.',
      lead:'From an idea in your hands to a finished piece. Pick a field and quantity to see materials, process and an AI reference range.',
      'p1.t':'Honest estimates', 'p1.d':'AI reference ranges are always kept apart from confirmed quotes.', 'p2.t':'Only what is needed', 'p2.d':'Plans stay on this device; requests link only to your signed-in account. No phone or address collected.',
      'p3.t':'With local makers', 'p3.d':'Starting in Cheonggye, connecting local studios and artists.', 'band.t':'A small studio, a big start',
      'band.d':'Dreaming of your own studio? Follow one path from preparation to sales channels and support programs.', 'band.cta':'Startup guide', more:'Explore',
      'cta.plan':'Plan a project', 'cta.class':'Classes', 'cta.print':'Print drafts',
      honest:'Anyone can plan and see reference ranges; production requests and partner applications open after EKODI sign-in. No payments are taken yet.',
      'fields.title':'What shall we make?', foot:'EKODI Gongbang is an EKODI platform service operated by EKODIBIZ. All amounts are references, not confirmed quotes. Photos are AI-generated staged images.',
      live:'Available', linked:'Linked EKODI service', preparing:'Coming in phase 2',
      planTitle:'Plan a project', planSub:'Choose field, quantity and finish for an AI reference range. “Save plan” stays on this device; “Request production” reaches staff after sign-in.',
      field:'Field', item:'Item', qty:'Quantity', level:'Finish', basic:'Basic', standard:'Standard', premium:'Premium', idea:'What you want to make (optional)',
      ideaPh:'e.g. Christmas mugs with a logo on one side', estimate:'See range', save:'Save plan on this device', request:'Request production',
      range:'AI reference range', saved:'Saved plans', none:'No saved plans yet.', savedOk:'Saved on this device.',
      noEst:'This field offers guidance and links instead of prices.', go:'Open', back:'← Gongbang home', planThis:'Plan in this field', aiTitle:'Make an AI draft', aiSub:'Describe what you want to make and AI will draw a reference draft image. Signed-in members only, up to 3 per minute.', aiPh:'e.g. A wooden coaster engraved with our church name', aiGo:'Make a draft', aiWait:'Drawing your draft… (10–20 seconds)', aiNote:'AI-generated reference draft. The real product and quote may differ.', aiLogin:'Sign in to make AI drafts.', aiFail:'Drafts are unavailable right now. Please try again shortly.', aiRate:'Please try again shortly (up to 3 per minute).', aiShort:'Please describe it in a little more detail.', aiLoginGo:'Sign in',
      flowTitle:'How it works', flowSub:'From imagination to sharing, in six steps.', loadErr:'Could not load the catalog. Please try again shortly.',
      qtyErr:'Enter a quantity between 1 and 10,000.', won:'KRW',
      priceTitle:'Goods list prices (basic spec)', priceSub:'Per piece · VAT excluded · lower with quantity. Design service 30,000 KRW; shipping 3,000 KRW for totals up to 30,000 KRW.', priceQty:'Qty', priceSpec:'Basic spec', priceFrom:'+ pcs', listPrice:'List-price quote (VAT incl.)', unitP:'Unit', goodsP:'Goods', designP:'Design', vatP:'VAT', shipP:'Shipping', totalP:'Amount to pay', designAsk:'Please design it for me (+30,000 KRW excl. VAT)', belowMin:'This item starts at {n} pieces.', consult:'Over {n} pieces, staff will quote separately. Please send a request.', payInfo:'Payment: request → staff check your file → payment link (Toss, EKODIBIZ). Card, easy pay or transfer, no sign-up or app.', payLink:'Create payment link',
      'nav.my':'My studio', consent:'I understand this is not a confirmed quote and agree to be contacted through my EKODI account.', needConsent:'Please tick the agreement.',
      needLogin:'Sign in to EKODI to submit a production request.', login:'Sign in to request', sending:'Submitting…',
      done:'Your request has been received.', doneNo:'Request no.', doneNext:'Track it under “My studio”.', limit:'Daily limit reached (20 per day). Please try tomorrow.',
      failed:'Could not submit. Please try again shortly.', contact:'Other enquiries: EKODIBIZ · Jeong Changyun · +82 10-3501-8542 · joseph@ekodibiz.kr',
      myTitle:'My studio', mySub:'Your production requests and partner application. Only you can see them.', myReq:'Production requests', myPartner:'Partner application',
      noReq:'No requests yet.', cancel:'Cancel request', cancelled:'Cancelled.', reply:'Staff reply', noPartner:'No partner application yet.', applyNow:'Apply as a partner',
      withdraw:'Withdraw', 'st.received':'Received', 'st.reviewing':'Reviewing', 'st.answered':'Answered', 'st.closed':'Closed', 'st.cancelled':'Cancelled',
      'st.pending':'Pending', 'st.approved':'Approved', 'st.rejected':'Declined', 'st.withdrawn':'Withdrawn',
      joinTitle:'Become a maker partner', joinSub:'Studios, artists, fabricators and instructors are welcome. Staff review every application.',
      pType:'Type', 'pt.studio':'Studio', 'pt.artist':'Artist', 'pt.fabricator':'Fabricator', 'pt.instructor':'Instructor', pName:'Studio or maker name', pRegion:'Region', pCrafts:'Crafts (e.g. woodwork, ceramics)',
      pIntro:'Introduction (optional)', pUrl:'Portfolio URL (optional, https://)', pConsent:'I agree that this information is used to review my partner application.', apply:'Apply',
      applied:'Your partner application has been received. See the result under “My studio”.', dupApply:'You have already applied. See “My studio”.', urlErr:'Portfolio URL must start with https://.',
      invalid:'Please fill required fields (2+ characters).', staff:'Staff desk', staffSub:'Visible to Gongbang staff and platform admins. Saved status and replies appear in the member’s “My studio”.', save2:'Save', saved2:'Saved.',
      crew:'Gongbang staff', crewSub:'Platform admins only. Appoint by EKODI account e-mail; staff can view and answer Gongbang requests and applications (no other rights).', crewEmail:'Staff EKODI account e-mail', crewAdd:'Appoint', crewDel:'Remove', crewNone:'No staff appointed.', crewNotFound:'No verified EKODI account found.', crewEmailErr:'Check the e-mail format.', crewTest:'test',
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
  const MB = () => window.EKODIGongbangMember;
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
      const on = (r === 'order' && href.endsWith('/order/')) || (r === 'flow' && href.endsWith('/flow/')) || (r === 'my' && href.endsWith('/my/'));
      if(on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  // 분야 탭: 탭을 누르면 해당 분야 하나만 사진·설명·바로가기와 함께 보여 준다(모바일 긴 목록 대신).
  let activeField = '';
  function fieldPanel(m){
    const chips = (lang === 'en' ? m.itemsEn : m.items).map((x) => `<span>${esc(x)}</span>`).join('');
    const go = m.link && m.status !== 'preparing' ? `<a class="gb-btn gb-primary" href="${esc(m.link)}">${esc(t('go'))} →</a>`
      : m.status === 'live' && m.unit[1] > 0 ? `<a class="gb-btn gb-primary" href="${BASE}order/" data-plan="${esc(m.id)}">${esc(t('planThis'))}</a>` : '';
    return `<figure><img src="${img(m.id)}" alt="${esc(L(m, 'name'))}" width="900" height="675"></figure>
      <div class="body"><p class="gb-kicker">${esc(m.nameEn.toUpperCase())}</p><h3>${esc(L(m, 'name'))}</h3><p>${esc(L(m, 'summary'))}</p>
      <div class="gb-chips">${chips}</div>
      <div class="meta"><span class="gb-badge ${esc(m.status)}">${esc(t(m.status))}</span><a class="gb-more" href="${BASE}${esc(m.id)}/">${esc(t('more'))} →</a></div>
      ${go ? `<div class="gb-actions" style="margin-top:14px">${go}</div>` : ''}${m.id === 'ai' ? aiDraftBox() : ''}</div>`;
  }
  // AI 창작공방: signed-in members get a reference draft image (Workers AI, labelled AI-generated).
  function aiDraftBox(){
    return `<form class="gb-ai" data-ai-draft novalidate><h4 class="gb-h3">${esc(t('aiTitle'))}</h4><p class="sub">${esc(t('aiSub'))}</p>
      <textarea name="prompt" rows="2" maxlength="400" placeholder="${esc(t('aiPh'))}" aria-label="${esc(t('aiTitle'))}"></textarea>
      <div class="gb-actions"><button class="gb-btn gb-primary" type="submit">${esc(t('aiGo'))}</button></div>
      <p class="gb-msg" role="status" aria-live="polite" data-ai-msg></p><figure data-ai-out hidden><img alt="${esc(t('aiNote'))}"><figcaption>${esc(t('aiNote'))}</figcaption></figure></form>`;
  }
  function bindAiDraft(panel){
    const form = panel.querySelector('[data-ai-draft]'); if(!form) return;
    const msgEl = form.querySelector('[data-ai-msg]'), out = form.querySelector('[data-ai-out]'), btn = form.querySelector('button');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const m = window.EKODIGongbangMember; const s = m && m.session();
      if(!s){ msgEl.innerHTML = `${esc(t('aiLogin'))} <a href="${esc(m ? m.loginUrl(location.pathname) : '/auth/')}">${esc(t('aiLoginGo'))}</a>`; return; }
      const prompt = form.prompt.value.trim(); if(prompt.length < 2){ msgEl.textContent = t('aiShort'); return; }
      btn.disabled = true; msgEl.textContent = t('aiWait');
      try{
        const r = await fetch(BASE + 'api/ai-image', { method:'POST', headers:{ 'content-type':'application/json', authorization:'Bearer ' + s.token }, body:JSON.stringify({ prompt }) });
        if(!r.ok){ msgEl.textContent = r.status === 429 ? t('aiRate') : r.status === 401 ? t('aiLogin') : t('aiFail'); return; }
        const blob = await r.blob();
        const dataUrl = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
        out.querySelector('img').src = dataUrl; out.hidden = false; msgEl.textContent = '';
      }catch{ msgEl.textContent = t('aiFail'); }
      finally{ btn.disabled = false; }
    });
  }
  function selectField(id, focus){
    const mods = catalog.modules;
    const m = mods.find((x) => x.id === id) || mods[0];
    activeField = m.id;
    document.querySelectorAll('#gb-grid [role=tab]').forEach((tab) => {
      const on = tab.dataset.field === m.id;
      tab.setAttribute('aria-selected', on ? 'true' : 'false'); tab.tabIndex = on ? 0 : -1;
      if(on){ if(focus) tab.focus(); tab.scrollIntoView({ block:'nearest', inline:'center' }); }
    });
    const panel = $('#gb-field-panel'); if(!panel) return;
    panel.setAttribute('aria-labelledby', 'gb-tab-' + m.id);
    panel.innerHTML = fieldPanel(m);
    const plan = panel.querySelector('[data-plan]');
    if(plan) plan.addEventListener('click', (e) => { e.preventDefault(); renderView(m.id); });
    bindAiDraft(panel);
  }
  function renderGrid(){
    const host = $('#gb-grid'); if(!host || !catalog) return;
    const tabs = catalog.modules.map((m) => `<button type="button" role="tab" id="gb-tab-${esc(m.id)}" data-field="${esc(m.id)}" aria-controls="gb-field-panel" aria-selected="false" tabindex="-1"><span aria-hidden="true">${esc(m.icon)}</span> ${esc(L(m, 'name'))}</button>`).join('');
    host.innerHTML = `<div class="gb-tabs" role="tablist" aria-label="${esc(t('fields.title'))}">${tabs}</div><div class="gb-card gb-field" id="gb-field-panel" role="tabpanel" tabindex="0"></div>`;
    const list = host.querySelector('[role=tablist]');
    list.addEventListener('click', (e) => { const b = e.target.closest('[role=tab]'); if(b) selectField(b.dataset.field); });
    list.addEventListener('keydown', (e) => {
      const ids = catalog.modules.map((m) => m.id); let i = ids.indexOf(activeField);
      if(e.key === 'ArrowRight' || e.key === 'ArrowDown') i = (i + 1) % ids.length;
      else if(e.key === 'ArrowLeft' || e.key === 'ArrowUp') i = (i - 1 + ids.length) % ids.length;
      else if(e.key === 'Home') i = 0; else if(e.key === 'End') i = ids.length - 1; else return;
      e.preventDefault(); selectField(ids[i], true);
    });
    selectField(activeField || catalog.modules[0].id);
  }
  function loadPlans(){ try { const v = JSON.parse(store.get(PLANS_KEY) || '[]'); return Array.isArray(v) ? v.slice(0, 10) : []; } catch { return []; } }
  function savedHtml(){
    const plans = loadPlans();
    const items = plans.map((p) => `<li>${esc(p.date)} · ${esc(p.moduleName)} · ${esc(p.item)} × ${esc(fmt(p.quantity))}${p.range ? ' · ' + esc(p.range) : ''}${p.idea ? ' — ' + esc(p.idea) : ''}</li>`).join('');
    return `<div class="gb-saved"><h3>${esc(t('saved'))}</h3>${items ? `<ul>${items}</ul>` : `<p class="gb-msg">${esc(t('none'))}</p>`}</div>`;
  }
  const priceOf = (modId, item) => ((catalog && catalog.prices) || []).find((p) => p.module === modId && (p.item === item || p.itemEn === item));
  function priceTableHtml(){
    const ps = (catalog && catalog.prices) || []; if(!ps.length) return '';
    const rows = ps.map((p) => `<tr data-price-item="${esc(p.id)}"><th scope="row">${esc(L(p, 'item'))}<small>${esc(lang === 'en' ? p.specEn : p.spec)}</small></th>${p.tiers.map(([q, u]) => `<td><b>${esc(fmt(u))}${esc(t('won'))}</b><small>${esc(fmt(q))}${esc(t('priceFrom'))}</small></td>`).join('')}</tr>`).join('');
    return `<div class="gb-prices" id="gb-prices"><h3 class="gb-h3">${esc(t('priceTitle'))}</h3><p class="sub">${esc(t('priceSub'))}</p><div class="gb-tablewrap"><table class="gb-table"><tbody>${rows}</tbody></table></div><p class="gb-msg">${esc(t('payInfo'))}</p></div>`;
  }
  function plannerHtml(selected){
    // Requestable fields only (print/market/partner have their own screens).
    const mods = catalog.modules.filter((m) => m.status === 'live' && !m.link);
    const cur = mods.find((m) => m.id === selected) || mods[0];
    const opts = mods.map((m) => `<option value="${esc(m.id)}"${m.id === cur.id ? ' selected' : ''}>${esc(L(m, 'name'))}</option>`).join('');
    const items = (lang === 'en' ? cur.itemsEn : cur.items).map((x) => `<option>${esc(x)}</option>`).join('');
    return `<div class="gb-panel" id="gb-planner"><h2>${esc(t('planTitle'))}</h2><p class="sub">${esc(t('planSub'))}</p>
      <form class="gb-form" id="gb-form" novalidate>
        <label>${esc(t('field'))}<select name="module" id="gb-module">${opts}</select></label>
        <label>${esc(t('item'))}<select name="item" id="gb-item">${items}</select></label>
        <label>${esc(t('qty'))}<input name="quantity" id="gb-qty" inputmode="numeric" pattern="[0-9]*" value="10" maxlength="5" required></label>
        <label>${esc(t('level'))}<select name="level"><option value="basic">${esc(t('basic'))}</option><option value="standard" selected>${esc(t('standard'))}</option><option value="premium">${esc(t('premium'))}</option></select></label>
        ${cur.id === 'goods' ? `<label class="wide gb-check"><input type="checkbox" name="design" id="gb-design"> <span>${esc(t('designAsk'))}</span></label>` : ''}
        <label class="wide">${esc(t('idea'))}<textarea name="idea" maxlength="500" placeholder="${esc(t('ideaPh'))}"></textarea></label>
        <label class="wide gb-check"><input type="checkbox" id="gb-consent"> <span>${esc(t('consent'))}</span></label>
        <div class="row"><button class="gb-btn gb-primary" type="submit">${esc(t('estimate'))}</button><button class="gb-btn" type="button" id="gb-save">${esc(t('save'))}</button><button class="gb-btn" type="button" id="gb-request">${esc(t('request'))}</button></div>
      </form>
      <div id="gb-out"></div><div id="gb-msg" class="gb-msg" role="status"></div><p class="gb-msg">${esc(t('contact'))}</p>
      ${cur.id === 'goods' ? priceTableHtml() : ''}<div id="gb-saved">${savedHtml()}</div></div>`;
  }
  let lastRange = '';
  let lastEst = null;
  function bindPlanner(){
    const form = $('#gb-form'); if(!form) return;
    const msg = (text, err) => { const el = $('#gb-msg'); el.textContent = text || ''; el.className = 'gb-msg' + (err ? ' err' : ''); };
    $('#gb-module').addEventListener('change', (e) => { const keep = form.quantity.value; renderView(e.target.value, true); const q = $('#gb-qty'); if(q) q.value = keep; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); msg('');
      const q = String(form.quantity.value || '').trim();
      if(!/^\d{1,5}$/.test(q) || Number(q) < 1 || Number(q) > 10000){ msg(t('qtyErr'), true); return; }
      const lp = priceOf(form.module.value, form.item.value);
      if(lp){
        try {
          const qp = new URLSearchParams({ item:lp.id, quantity:q, design: form.design && form.design.checked ? '1' : '0' });
          const r = await fetch(`${BASE}api/quote?${qp}`, { headers:{ accept:'application/json' } });
          const d = await r.json();
          if(!d.ok){ lastRange = ''; lastEst = null; $('#gb-out').innerHTML = `<div class="gb-result"><p>${esc(d.error === 'below_minimum' ? t('belowMin').replace('{n}', fmt(d.minQty)) : d.error === 'consult' ? t('consult').replace('{n}', fmt(d.maxQty)) : t('qtyErr'))}</p></div>`; return; }
          const W = (n) => `${fmt(n)}${t('won')}`;
          lastRange = W(d.total); lastEst = { module:form.module.value, quantity:d.quantity, level:form.level.value, min:d.total, max:d.total, design:!!d.design };
          const line = (k, v) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`;
          $('#gb-out').innerHTML = `<div class="gb-result gb-quote" data-quote-total="${esc(d.total)}"><span>${esc(t('listPrice'))} · ${esc(L(d, 'itemName'))}</span><br><strong>${esc(W(d.total))}</strong>
            <table class="gb-table gb-qt"><tbody>${line(t('unitP'), W(d.unit) + ' × ' + fmt(d.quantity))}${line(t('goodsP'), W(d.goods))}${d.design ? line(t('designP'), W(d.design)) : ''}${line(t('vatP'), W(d.vat))}${line(t('shipP'), W(d.shipping))}${line(t('totalP'), W(d.total))}</tbody></table>
            <small>${esc(lang === 'en' ? d.noticeEn : d.notice)}</small></div>`;
        } catch { msg(t('loadErr'), true); }
        return;
      }
      const params = new URLSearchParams({ module:form.module.value, quantity:q, level:form.level.value });
      try {
        const r = await fetch(`${BASE}api/estimate?${params}`, { headers:{ accept:'application/json' } });
        const d = await r.json();
        if(!d.ok){ $('#gb-out').innerHTML = `<div class="gb-result"><p>${esc(d.error === 'not_estimable' ? t('noEst') : t('qtyErr'))}</p></div>`; lastRange = ''; lastEst = null; return; }
        lastRange = `${fmt(d.min)}~${fmt(d.max)}${t('won')}`; lastEst = { module:d.module, quantity:d.quantity, level:d.level, min:d.min, max:d.max };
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
      const m = MB();
      if(!m || !m.session()){
        $('#gb-msg').innerHTML = `${esc(t('needLogin'))} <a class="gb-btn gb-primary" style="margin-left:8px" href="${esc(m ? m.loginUrl(location.pathname) : '/auth/')}">${esc(t('login'))}</a>`;
        return;
      }
      if(!$('#gb-consent').checked){ msg(t('needConsent'), true); return; }
      const q = String(form.quantity.value || '').trim();
      if(!/^\d{1,5}$/.test(q) || Number(q) < 1 || Number(q) > 10000){ msg(t('qtyErr'), true); return; }
      const same = lastEst && lastEst.module === form.module.value && String(lastEst.quantity) === q && lastEst.level === form.level.value && (lastEst.design === undefined || lastEst.design === !!(form.design && form.design.checked));
      const btn = $('#gb-request'); btn.disabled = true; msg(t('sending'));
      try {
        const saved = await m.submitRequest({ module:form.module.value, item:form.item.value, quantity:Number(q), level:form.level.value, idea:(form.design && form.design.checked ? '[디자인 의뢰] ' : '') + form.idea.value, min:same ? lastEst.min : null, max:same ? lastEst.max : null });
        const no = 'GB-' + String(saved.id).slice(0, 8).toUpperCase();
        $('#gb-msg').innerHTML = `<strong>${esc(t('done'))}</strong> ${esc(t('doneNo'))} ${esc(no)}. ${esc(t('doneNext'))} <a href="${BASE}my/">${esc(t('nav.my'))} →</a>`;
      } catch(e) {
        const code = String(e && e.message);
        if(code === 'login'){ $('#gb-msg').innerHTML = `${esc(t('needLogin'))} <a href="${esc(m.loginUrl(location.pathname))}">${esc(t('login'))}</a>`; }
        else msg(code === 'limit' ? t('limit') : t('failed'), true);
      } finally { btn.disabled = false; }
    });
  }

  const stLabel = (st) => t('st.' + st);
  const modName = (id) => { const m = catalog.modules.find((x) => x.id === id); return m ? L(m, 'name') : id; };
  const range = (a, b) => (Number.isInteger(a) && Number.isInteger(b)) ? `${fmt(a)}~${fmt(b)}${t('won')}` : '';
  const loginBlock = (m) => `<p class="sub">${esc(t('needLogin'))}</p><a class="gb-btn gb-primary" href="${esc(m ? m.loginUrl(location.pathname) : '/auth/')}">${esc(t('login'))}</a>`;

  async function renderMy(view){
    const m = MB();
    view.innerHTML = `<div class="gb-panel"><h2>${esc(t('myTitle'))}</h2><p class="sub">${esc(t('mySub'))}</p><div id="gb-my"></div></div>`;
    const host = $('#gb-my');
    if(!m || !m.session()){ host.innerHTML = loginBlock(m); return; }
    const [reqs, partner] = await Promise.all([m.myRequests().catch(() => []), m.myPartner().catch(() => null)]);
    const rows = (reqs || []).map((r) => `<li class="gb-item" data-request-status="${esc(r.status)}"><div><b>${esc(modName(r.module_key))} · ${esc(r.item)} × ${esc(fmt(r.quantity))}</b><span class="gb-badge">${esc(stLabel(r.status))}</span></div>
      <small>${esc(String(r.created_at).slice(0, 10))} · GB-${esc(String(r.id).slice(0, 8).toUpperCase())}${range(r.reference_min_krw, r.reference_max_krw) ? ' · ' + esc(range(r.reference_min_krw, r.reference_max_krw)) : ''}</small>
      ${r.staff_note ? `<p class="gb-reply"><b>${esc(t('reply'))}</b> ${esc(r.staff_note)}</p>` : ''}
      ${r.status === 'received' ? `<button class="gb-btn gb-small" type="button" data-cancel="${esc(r.id)}">${esc(t('cancel'))}</button>` : ''}</li>`).join('');
    const p = partner ? `<li class="gb-item"><div><b>${esc(partner.display_name)} · ${esc(t('pt.' + partner.partner_type))} · ${esc(partner.region)}</b><span class="gb-badge">${esc(stLabel(partner.status))}</span></div>
      <small>${esc(partner.crafts)}</small>${partner.staff_note ? `<p class="gb-reply"><b>${esc(t('reply'))}</b> ${esc(partner.staff_note)}</p>` : ''}
      ${partner.status === 'pending' ? `<button class="gb-btn gb-small" type="button" data-withdraw="${esc(partner.id)}">${esc(t('withdraw'))}</button>` : ''}</li>`
      : `<p class="gb-msg">${esc(t('noPartner'))} <a href="${BASE}join/">${esc(t('applyNow'))} →</a></p>`;
    host.innerHTML = `<h3 class="gb-h3">${esc(t('myReq'))}</h3>${rows ? `<ul class="gb-list">${rows}</ul>` : `<p class="gb-msg">${esc(t('noReq'))} <a href="${BASE}order/">${esc(t('nav.plan'))} →</a></p>`}
      <h3 class="gb-h3">${esc(t('myPartner'))}</h3>${partner ? `<ul class="gb-list">${p}</ul>` : p}<p class="gb-msg" id="gb-my-msg" role="status"></p><p class="gb-msg">${esc(t('contact'))}</p>`;
    host.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', async () => { b.disabled = true; try { await m.cancelRequest(b.dataset.cancel); } catch {} renderMy(view); }));
    host.querySelectorAll('[data-withdraw]').forEach((b) => b.addEventListener('click', async () => { b.disabled = true; try { await m.withdrawPartner(b.dataset.withdraw); } catch {} renderMy(view); }));
    renderStaff(m);
  }

  function payBtn(kind, r){
    const amt = Number(r.reference_min_krw);
    if(kind !== 'requests' || !(amt >= 100) || amt !== Number(r.reference_max_krw)) return '';
    const no = 'GB-' + String(r.id).slice(0, 8).toUpperCase();
    const q = new URLSearchParams({ site:'gongbang', amount:String(amt), title:`에코디공방 ${String(r.item || '').slice(0, 30)} ${r.quantity}개 (${no})` });
    return ` <a class="gb-btn gb-small" data-pay-link="${esc(r.id)}" href="/ekodipay/link/admin?${esc(q.toString())}">${esc(t('payLink'))} · ${esc(fmt(amt))}${esc(t('won'))}</a>`;
  }
  // MYPAGE-MEMBER-ONLY-001 (2026-12-20 소유자 지시): 「내 공방」(마이페이지)에는 내 의뢰·내 파트너 신청만 둔다.
  // 담당자 관리·공방 담당자 지정은 공통 마이페이지 탭의 「사이트관리」 안에서만 보인다(권한은 서버가 다시 확인).
  async function staffHost(){
    for(let i = 0; i < 40; i++){
      const panel = document.querySelector('[data-ekodi-mypage-panel="site"]');
      if(panel){ let box = panel.querySelector('#gb-staff'); if(!box){ box = document.createElement('div'); box.id = 'gb-staff'; panel.prepend(box); } return box; }
      await new Promise((ok) => setTimeout(ok, 250));
    }
    return null;
  }
  async function renderStaff(m){
    const [reqs, partners] = await Promise.all([m.adminList('requests'), m.adminList('partners')]);
    if(!Array.isArray(reqs) && !Array.isArray(partners)) return; // not Gongbang staff / platform admin
    const box = await staffHost(); if(!box) return;
    // 공방 담당자(사이트 관리자가 아닌 업무 담당)도 「사이트관리」 탭에서 담당 업무를 보도록 탭을 연다.
    const siteTab = document.getElementById('ekodi-mypage-tab-site');
    if(siteTab && siteTab.hidden){ siteTab.hidden = false; siteTab.style.removeProperty('display'); }
    const opt = (kind, cur) => m.STAFF_STATUS[kind].map((v) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(stLabel(v))}</option>`).join('');
    const row = (kind, r, title, sub) => `<li class="gb-item" data-staff-kind="${kind}" data-staff-id="${esc(r.id)}"${String(r.idea || '').startsWith('[EKODI 점검]') ? ' data-staff-test="1"' : ''}><div><b>${title}</b><span class="gb-badge">${esc(stLabel(r.status))}</span></div><small>${sub}</small>
      <div class="gb-staff-edit"><select data-k="${kind}" data-id="${esc(r.id)}">${opt(kind, r.status)}</select><textarea maxlength="1000" rows="2" data-note="${esc(r.id)}">${esc(r.staff_note || '')}</textarea>
      <button class="gb-btn gb-small gb-primary" type="button" data-save="${esc(r.id)}" data-kind="${kind}">${esc(t('save2'))}</button>${payBtn(kind, r)}</div></li>`;
    const rq = (reqs || []).map((r) => row('requests', r, `${esc(modName(r.module_key))} · ${esc(r.item)} × ${esc(fmt(r.quantity))} · ${esc(t(r.finish_level))}`,
      `${esc(String(r.created_at).slice(0, 16).replace('T', ' '))} · ${esc(r.member_email || '')}${range(r.reference_min_krw, r.reference_max_krw) ? ' · ' + esc(range(r.reference_min_krw, r.reference_max_krw)) : ''}${r.idea ? ' · ' + esc(r.idea) : ''}`)).join('');
    const pq = (partners || []).map((r) => row('partners', r, `${esc(r.display_name)} · ${esc(t('pt.' + r.partner_type))} · ${esc(r.region)}`,
      `${esc(String(r.created_at).slice(0, 10))} · ${esc(r.member_email || '')} · ${esc(r.crafts)}${r.portfolio_url ? ' · ' + esc(r.portfolio_url) : ''}${r.intro ? ' · ' + esc(r.intro) : ''}`)).join('');
    box.innerHTML = `<div class="gb-staff"><p class="gb-kicker">STAFF</p><h3 class="gb-h3">${esc(t('staff'))}</h3><p class="sub">${esc(t('staffSub'))}</p>
      <h3 class="gb-h3">${esc(t('myReq'))} (${(reqs || []).length})</h3><ul class="gb-list">${rq || `<li class="gb-msg">${esc(t('noReq'))}</li>`}</ul>
      <h3 class="gb-h3">${esc(t('myPartner'))} (${(partners || []).length})</h3><ul class="gb-list">${pq || `<li class="gb-msg">${esc(t('noPartner'))}</li>`}</ul><p class="gb-msg" id="gb-staff-msg" role="status"></p></div>`;
    renderCrew(m, box);
    box.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.save, kind = b.dataset.kind;
      const st = box.querySelector(`select[data-id="${id}"]`).value, note = box.querySelector(`textarea[data-note="${id}"]`).value;
      b.disabled = true;
      try { await m.adminUpdate(kind, id, st, note); $('#gb-staff-msg').textContent = t('saved2'); } catch { $('#gb-staff-msg').textContent = t('failed'); }
      b.disabled = false;
    }));
  }

  async function renderCrew(m, box){
    const list = await m.staffList();
    if(!Array.isArray(list)) return; // not a platform admin
    const wrap = document.createElement('div'); wrap.className = 'gb-staff'; box.appendChild(wrap);
    const items = list.map((x) => `<li class="gb-item"><div><b>${esc(x.member_email)}</b>${x.source !== 'owner' ? `<span class="gb-badge">${esc(t('crewTest'))}</span>` : ''}</div>
      <button class="gb-btn gb-small" type="button" data-crew-del="${esc(x.member_email)}">${esc(t('crewDel'))}</button></li>`).join('');
    wrap.innerHTML = `<h3 class="gb-h3">${esc(t('crew'))}</h3><p class="sub">${esc(t('crewSub'))}</p>
      <ul class="gb-list">${items || `<li class="gb-msg">${esc(t('crewNone'))}</li>`}</ul>
      <form class="gb-form" id="gb-crew-form" novalidate><label>${esc(t('crewEmail'))}<input name="email" type="email" maxlength="254" autocomplete="off"></label>
      <div class="row"><button class="gb-btn gb-primary" type="submit">${esc(t('crewAdd'))}</button></div></form><p class="gb-msg" id="gb-crew-msg" role="status"></p>`;
    const out = wrap.querySelector('#gb-crew-msg');
    const act = async (email, on) => {
      try { await m.staffSet(email, on); out.textContent = t('saved2'); setTimeout(() => { wrap.remove(); renderCrew(m, box); }, 400); }
      catch(e) { out.textContent = e.message === 'notfound' ? t('crewNotFound') : e.message === 'email' ? t('crewEmailErr') : t('failed'); }
    };
    wrap.querySelector('#gb-crew-form').addEventListener('submit', (e) => { e.preventDefault(); act(e.target.email.value, true); });
    wrap.querySelectorAll('[data-crew-del]').forEach((b) => b.addEventListener('click', () => act(b.dataset.crewDel, false)));
  }

  function renderJoin(view){
    const m = MB();
    const types = ['studio','artist','fabricator','instructor'].map((v) => `<option value="${v}">${esc(t('pt.' + v))}</option>`).join('');
    view.innerHTML = `<div class="gb-panel gb-detail"><figure><img src="${img('partner')}" alt="" width="900" height="675"></figure><div class="txt">
      <a class="gb-back" href="${BASE}">${esc(t('back'))}</a><h2 style="margin-top:12px">${esc(t('joinTitle'))}</h2><p class="sub">${esc(t('joinSub'))}</p><div id="gb-join"></div></div></div>`;
    const host = $('#gb-join');
    if(!m || !m.session()){ host.innerHTML = loginBlock(m); return; }
    host.innerHTML = `<form class="gb-form" id="gb-join-form" novalidate>
      <label>${esc(t('pType'))}<select name="type">${types}</select></label>
      <label>${esc(t('pName'))}<input name="name" maxlength="60" required></label>
      <label>${esc(t('pRegion'))}<input name="region" maxlength="60" required placeholder="무안 청계"></label>
      <label class="wide">${esc(t('pCrafts'))}<input name="crafts" maxlength="200" required></label>
      <label class="wide">${esc(t('pIntro'))}<textarea name="intro" maxlength="1000"></textarea></label>
      <label class="wide">${esc(t('pUrl'))}<input name="portfolio" inputmode="url" maxlength="300" placeholder="https://"></label>
      <label class="wide gb-check"><input type="checkbox" name="agree"> <span>${esc(t('pConsent'))}</span></label>
      <div class="row"><button class="gb-btn gb-primary" type="submit">${esc(t('apply'))}</button></div></form>
      <p class="gb-msg" id="gb-join-msg" role="status"></p><p class="gb-msg">${esc(t('contact'))}</p>`;
    const f = $('#gb-join-form'), out = $('#gb-join-msg');
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); out.className = 'gb-msg';
      if(!f.agree.checked){ out.textContent = t('needConsent'); out.className = 'gb-msg err'; return; }
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true; out.textContent = t('sending');
      try {
        await m.applyPartner({ type:f.type.value, name:f.name.value, region:f.region.value, crafts:f.crafts.value, intro:f.intro.value, portfolio:f.portfolio.value });
        out.innerHTML = `<strong>${esc(t('applied'))}</strong> <a href="${BASE}my/">${esc(t('nav.my'))} →</a>`; f.reset();
      } catch(err) {
        const c = String(err && err.message); out.className = 'gb-msg err';
        out.textContent = c === 'duplicate' ? t('dupApply') : c === 'url' ? t('urlErr') : c === 'invalid' ? t('invalid') : t('failed');
      } finally { btn.disabled = false; }
    });
  }

  function renderView(selected, keepScroll){
    const view = $('#gb-view'); if(!view || !catalog) return;
    const r = selected || route();
    const mod = catalog.modules.find((m) => m.id === r);
    if(r === 'order' || (selected && mod)){ view.innerHTML = plannerHtml(mod ? mod.id : ''); bindPlanner(); }
    else if(r === 'my'){ renderMy(view); }
    else if(r === 'join'){ renderJoin(view); }
    else if(r === 'flow'){
      view.innerHTML = `<div class="gb-panel"><h2>${esc(t('flowTitle'))}</h2><p class="sub">${esc(t('flowSub'))}</p><ol class="gb-flow">${catalog.flow.map((s) => `<li><b>${esc(s.step)}. ${esc(L(s, 'name'))}</b>${esc(L(s, 'text'))}</li>`).join('')}</ol></div>`;
    } else if(mod){
      const chips = (lang === 'en' ? mod.itemsEn : mod.items).map((x) => `<span>${esc(x)}</span>`).join('');
      const action = mod.link && mod.status !== 'preparing' ? `<a class="gb-btn gb-primary" href="${esc(mod.link)}">${esc(t('go'))} →</a>`
        : mod.status === 'live' && mod.unit[1] > 0 ? `<a class="gb-btn gb-primary" href="${BASE}order/" data-plan="${esc(mod.id)}">${esc(t('planThis'))}</a>` : '';
      view.innerHTML = `<div class="gb-panel gb-detail"><figure><img src="${img(mod.id)}" alt="${esc(L(mod, 'name'))}" width="900" height="675"></figure><div class="txt"><a class="gb-back" href="${BASE}">${esc(t('back'))}</a><p class="gb-kicker" style="margin-top:14px">${esc(mod.nameEn.toUpperCase())}</p><h2>${esc(L(mod, 'name'))}</h2><p class="sub">${esc(L(mod, 'summary'))}</p><div class="gb-chips">${chips}</div><span class="gb-badge ${esc(mod.status)}">${esc(t(mod.status))}</span><div class="gb-actions" style="margin-top:18px">${action}</div></div></div>`;
      if(mod.id === 'goods'){ const tx = view.querySelector('.txt'); if(tx) tx.insertAdjacentHTML('beforeend', priceTableHtml()); }
      if(mod.id === 'ai'){ const tx = view.querySelector('.txt'); if(tx){ tx.insertAdjacentHTML('beforeend', aiDraftBox()); bindAiDraft(tx); } }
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
    try { if(MB() && MB().ready) await MB().ready; } catch {}
    try {
      const r = await fetch(`${BASE}api/catalog`, { headers:{ accept:'application/json' } });
      if(!r.ok) throw new Error('HTTP ' + r.status);
      catalog = await r.json();
      renderAll();
    } catch { const g = $('#gb-grid'); if(g) g.innerHTML = `<p class="gb-msg err">${esc(t('loadErr'))}</p>`; }
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
