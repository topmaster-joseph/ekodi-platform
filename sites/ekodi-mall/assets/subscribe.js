/* MALL-SUBSCRIPTION-BILLING-001
 * 에코디몰 홈페이지 구독(정기결제) 신청 흐름: 장바구니 → 로그인·비회원 → 주문서 → 카드 등록.
 * - 가격은 빌드 때 정본(HOMEPAGE_PRICING)에서 넣은 #sbPlans 값만 쓴다.
 * - 카드 등록은 토스 자동결제(빌링) 인증창이며, 정기결제 상점 계약 전에는 테스트 키(test_ck_)일 때만 연다.
 *   테스트 모드에서는 어떤 금액도 청구되지 않는다. 라이브 키는 이 화면에서 받지 않는다(fail closed).
 * - 주문자 정보는 결제창 호출에만 쓰고 저장하지 않는다(브라우저 sessionStorage에 상품 선택만 보관).
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const mode = document.body.dataset.subscribeMode;
  const base = /^\/ekodimall(?:\/|$)/.test(location.pathname) ? '/ekodimall' : '';
  const KEY = 'ekodi-mall-subscribe-cart';
  let plans = {};
  try { plans = JSON.parse($('sbPlans')?.textContent || '{}'); } catch {}
  // 정적 자산 경로는 공용 게이트웨이(/ekodimall) 아래에 있다 — JS에서 넣는 주소는 직접 접두어를 붙인다.
  const asset = src => (String(src || '').startsWith('/') ? base + src : String(src || ''));
  const won = n => `${new Intl.NumberFormat('ko-KR').format(Number(n) || 0)}원`;
  const store = {
    get() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } },
    set(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch {} },
    clear() { try { sessionStorage.removeItem(KEY); } catch {} },
  };
  const amountOf = item => {
    const p = plans[item?.plan];
    if (!p) return 0;
    return item.contract === 'annual' ? p.annual : p.monthly;
  };
  for (const li of document.querySelectorAll('.sb-steps li')) {
    const order = ['cart', 'login', 'order', 'card'];
    const current = mode === 'cart' ? 'cart' : mode === 'order' ? 'order' : 'card';
    if (order.indexOf(li.dataset.step) <= order.indexOf(current)) li.classList.add('on');
  }

  if (mode === 'cart') {
    const q = new URLSearchParams(location.search);
    let item = store.get();
    const wanted = String(q.get('plan') || '').toUpperCase();
    if (plans[wanted]) { item = { plan: wanted, contract: item?.plan === wanted ? item.contract : 'monthly' }; store.set(item); }
    const render = () => {
      const has = item && plans[item.plan];
      $('sbEmpty').hidden = Boolean(has); $('sbCart').hidden = !has;
      if (!has) return;
      const p = plans[item.plan];
      $('sbImg').src = asset(p.image); $('sbImg').alt = `${p.name} 대표 이미지`;
      $('sbName').textContent = `에코디 홈페이지 구독 ${p.name}`;
      $('sbScope').textContent = p.scope;
      for (const r of document.querySelectorAll('input[name="sbContract"]')) r.checked = r.value === item.contract;
      $('sbMonthlyLabel').textContent = `월납 ${won(p.monthly)} / 월 (매월 자동결제)`;
      $('sbAnnualLabel').textContent = `연납 ${won(p.annual)} / 12개월 (2개월분 할인, 12개월마다 자동결제)`;
      const amount = amountOf(item);
      $('sbLine').textContent = won(amount); $('sbTotal').textContent = won(amount);
    };
    document.querySelectorAll('input[name="sbContract"]').forEach(r => r.addEventListener('change', () => { item.contract = r.value; store.set(item); render(); }));
    $('sbRemove')?.addEventListener('click', () => { store.clear(); item = null; render(); });
    $('sbToLogin')?.addEventListener('click', () => { $('sbLogin').hidden = false; $('sbLogin').scrollIntoView({ behavior: 'smooth', block: 'center' }); document.querySelector('.sb-steps [data-step="login"]')?.classList.add('on'); });
    const login = $('sbLoginLink');
    if (login) { const t = new URL('https://ekodi.kr/auth/'); t.searchParams.set('site', 'mall'); t.searchParams.set('return_to', `https://ekodi.kr${base}/subscribe/order/`); login.href = t.toString(); }
    $('sbGuest')?.addEventListener('click', () => { location.href = `${base}/subscribe/order/?guest=1`; });
    render();
    return;
  }

  if (mode === 'order') {
    const item = store.get();
    if (!item || !plans[item.plan]) { $('sbOrderEmpty').hidden = false; $('sbOrder').hidden = true; return; }
    const p = plans[item.plan];
    const amount = amountOf(item);
    $('sbOImg').src = asset(p.image); $('sbOImg').alt = `${p.name} 대표 이미지`;
    $('sbOName').textContent = `에코디 홈페이지 구독 ${p.name}`;
    $('sbOOption').textContent = item.contract === 'annual' ? '연납 · 12개월마다 자동결제' : '월납 · 매월 같은 날 자동결제';
    $('sbOPrice').textContent = won(amount);
    $('sbSumPrice').textContent = won(amount); $('sbSumPay').textContent = won(amount);
    const next = new Date(); if (item.contract === 'annual') next.setFullYear(next.getFullYear() + 1); else next.setMonth(next.getMonth() + 1);
    $('sbNext').textContent = `${next.getFullYear()}.${String(next.getMonth() + 1).padStart(2, '0')}.${String(next.getDate()).padStart(2, '0')}`;
    const cfg = window.__SB_BILLING__ || {};
    const testKey = /^test_ck_[A-Za-z0-9]+$/.test(String(cfg.clientKey || '')) ? cfg.clientKey : '';
    const pay = $('sbPay');
    const msg = t => { $('sbMsg').textContent = t || ''; };
    if (!testKey) { pay.disabled = true; pay.textContent = '카드 등록 준비 중'; $('sbMode').textContent = '정기결제 상점 계약 전입니다. 카드 등록창(테스트)이 준비되면 이 버튼이 열립니다. 지금은 결제·청구되지 않습니다.'; }
    else { $('sbMode').textContent = '테스트 결제창입니다. 정기결제 상점 계약 전이라 실제 결제·청구는 되지 않습니다.'; }
    pay.addEventListener('click', async () => {
      msg('');
      const name = $('sbBuyerName').value.trim(), email = $('sbBuyerEmail').value.trim(), phone = $('sbBuyerPhone').value.replace(/[^0-9]/g, '');
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || phone.length < 10) { msg('주문자 이름·이메일·휴대폰 번호를 확인해 주세요.'); return; }
      if (!$('sbAgreeBilling').checked || !$('sbAgreeRefund').checked) { msg('자동결제와 환불 규정에 동의해 주세요.'); return; }
      if (!testKey || typeof window.TossPayments !== 'function') { msg('카드 등록창을 불러오지 못했습니다.'); return; }
      pay.disabled = true;
      try {
        const customerKey = `ekodi-sub-${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)}`;
        const payment = window.TossPayments(testKey).payment({ customerKey });
        await payment.requestBillingAuth({
          method: 'CARD',
          successUrl: `https://ekodi.kr${base}/subscribe/billing/success/`,
          failUrl: `https://ekodi.kr${base}/subscribe/billing/fail/`,
          customerEmail: email, customerName: name,
        });
      } catch (e) { msg(e?.message || '카드 등록을 진행하지 못했습니다.'); pay.disabled = false; }
    });
    return;
  }

  if (mode === 'success') {
    history.replaceState(null, '', location.pathname);
    store.clear();
    return;
  }
})();
