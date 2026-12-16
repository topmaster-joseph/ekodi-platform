/* MALL-DIGITAL-GOODS-001
 * 무형상품 결제 버튼 상태. 서버가 '무형 전용 상점 결제 가능'을 알려줄 때만 버튼을 연다.
 * 알 수 없거나 실패하면 '결제 준비 중'(비활성)을 유지한다(fail closed). 실물 전용 상점으로는 열지 않는다.
 */
(() => {
  'use strict';
  const base = /^\/ekodimall(?:\/|$)/.test(location.pathname) ? '/ekodimall' : '';
  const buttons = [...document.querySelectorAll('[data-digital-buy]')];
  if (!buttons.length) return;
  const open = () => {
    for (const b of buttons) {
      const target = b.dataset.checkoutPath;
      if (!target) continue; // 결제 화면이 준비된 상품만 연다(구독은 정기결제 계약 후).
      b.disabled = false; b.removeAttribute('aria-disabled'); b.textContent = '바로 구매';
      b.addEventListener('click', () => { location.href = base + target; });
      const note = b.closest('[data-digital-product]')?.querySelector('[data-digital-note]');
      if (note) note.textContent = '에코디몰에서 토스페이먼츠 카드 결제로 바로 구매합니다.';
    }
  };
  fetch(base + '/api/api/public/digital-readiness', { cache: 'no-store', credentials: 'omit', headers: { accept: 'application/json' } })
    .then(r => (r.ok ? r.json() : null))
    .then(d => { if (d && d.ready === true && d.profile === 'digital') open(); })
    .catch(() => {});
})();
