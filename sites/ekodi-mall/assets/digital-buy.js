/* MALL-DIGITAL-TEST-CHECKOUT-001
 * 에코디몰 전자책(무형상품) 구매 흐름: 장바구니 → 로그인·비회원 → 주문서 → 토스 결제창.
 * - 무형상품 전용 상점 심사 중에는 테스트 클라이언트 키(test_ck_)로만 결제창을 연다. 실제 청구 없음.
 * - 가격은 빌드 때 정본(books.json)에서 넣은 #sbPlans 값만 쓴다. 테스트 결제는 서버 승인을 하지 않는다.
 * - 주문자 정보는 결제창 호출에만 쓰고 저장하지 않는다.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const mode = document.body.dataset.subscribeMode;
  const base = /^\/ekodimall(?:\/|$)/.test(location.pathname) ? '/ekodimall' : '';
  const KEY = 'ekodi-mall-digital-cart';
  let books = {};
  try { books = JSON.parse($('sbPlans')?.textContent || '{}'); } catch {}
  const won = n => `${new Intl.NumberFormat('ko-KR').format(Number(n) || 0)}원`;
  const asset = src => (String(src || '').startsWith('/') ? base + src : String(src || ''));
  const store = {
    get() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } },
    set(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch {} },
    clear() { try { sessionStorage.removeItem(KEY); } catch {} },
  };
  const order = ['cart', 'login', 'order', 'card'];
  const current = mode === 'ebook-cart' ? 'cart' : mode === 'ebook-order' ? 'order' : 'card';
  for (const li of document.querySelectorAll('.sb-steps li')) if (order.indexOf(li.dataset.step) <= order.indexOf(current)) li.classList.add('on');

  if (mode === 'ebook-cart') {
    const wanted = String(new URLSearchParams(location.search).get('book') || '').toUpperCase();
    let item = store.get();
    if (books[wanted]) { item = { book: wanted }; store.set(item); }
    const render = () => {
      const b = item && books[item.book];
      $('sbEmpty').hidden = Boolean(b); $('sbCart').hidden = !b;
      if (!b) return;
      $('sbImg').src = asset(b.image); $('sbImg').alt = `${b.name} 표지`;
      $('sbName').textContent = b.name; $('sbScope').textContent = b.provides;
      $('sbLine').textContent = won(b.price); $('sbTotal').textContent = won(b.price);
    };
    $('sbRemove')?.addEventListener('click', () => { store.clear(); item = null; render(); });
    $('sbToLogin')?.addEventListener('click', () => { $('sbLogin').hidden = false; $('sbLogin').scrollIntoView({ behavior: 'smooth', block: 'center' }); document.querySelector('.sb-steps [data-step="login"]')?.classList.add('on'); });
    const login = $('sbLoginLink');
    if (login) { const t = new URL('https://ekodi.kr/auth/'); t.searchParams.set('site', 'mall'); t.searchParams.set('return_to', `https://ekodi.kr${base}/digital/order/`); login.href = t.toString(); }
    $('sbGuest')?.addEventListener('click', () => { location.href = `${base}/digital/order/?guest=1`; });
    render();
    return;
  }

  if (mode === 'ebook-order') {
    const item = store.get();
    const b = item && books[item.book];
    if (!b) { $('sbOrderEmpty').hidden = false; $('sbOrder').hidden = true; return; }
    $('sbOImg').src = asset(b.image); $('sbOImg').alt = `${b.name} 표지`;
    $('sbOName').textContent = b.name; $('sbOOption').textContent = '전자책(EPUB) · 결제 즉시 내 서재 열람';
    $('sbOPrice').textContent = won(b.price); $('sbSumPrice').textContent = won(b.price); $('sbSumPay').textContent = won(b.price);
    const cfg = window.__SB_BILLING__ || {};
    const testKey = /^test_ck_[A-Za-z0-9]+$/.test(String(cfg.clientKey || '')) ? cfg.clientKey : '';
    const pay = $('sbPay');
    const msg = t => { $('sbMsg').textContent = t || ''; };
    $('sbMode').textContent = testKey ? '무형상품 결제 상점 심사 중이라 테스트 결제창으로 열립니다. 실제 구매·청구는 되지 않습니다.' : '결제창 준비 중입니다. 지금은 결제·청구되지 않습니다.';
    if (!testKey) { pay.disabled = true; pay.textContent = '결제 준비 중'; }
    pay.addEventListener('click', async () => {
      msg('');
      const name = $('sbBuyerName').value.trim(), email = $('sbBuyerEmail').value.trim(), phone = $('sbBuyerPhone').value.replace(/[^0-9]/g, '');
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || phone.length < 10) { msg('주문자 이름·이메일·휴대폰 번호를 확인해 주세요.'); return; }
      if (!$('sbAgreeRefund').checked) { msg('전자책 청약철회·환불 안내에 동의해 주세요.'); return; }
      if (!testKey || typeof window.TossPayments !== 'function') { msg('결제창을 불러오지 못했습니다.'); return; }
      pay.disabled = true;
      try {
        const payment = window.TossPayments(testKey).payment({ customerKey: window.TossPayments.ANONYMOUS });
        await payment.requestPayment({
          method: 'CARD', amount: { currency: 'KRW', value: b.price },
          orderId: `ebook-test-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
          orderName: `전자책 ${b.name}`.slice(0, 100),
          successUrl: `https://ekodi.kr${base}/digital/pay/success/`,
          failUrl: `https://ekodi.kr${base}/digital/pay/fail/`,
          customerEmail: email, customerName: name,
        });
      } catch (e) { msg(e?.message || '결제를 진행하지 못했습니다.'); pay.disabled = false; }
    });
    return;
  }

  if (mode === 'ebook-success') { history.replaceState(null, '', location.pathname); store.clear(); }
})();
