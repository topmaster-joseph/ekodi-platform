/* EKODI Print — 품목 카드에 판매가 "○○원~" 표시 (오프린트미식 상품 목록). 단가표(unit-prices.json)만 읽는다. */
'use strict';
(function () {
  const links = document.querySelectorAll('nav.products a[data-product]');
  if (!links.length || typeof fetch !== 'function') return;
  fetch('/print/unit-prices.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((t) => {
    if (!t || !t.items) return;
    const q = t.pricing || {};
    const sale = (c) => (q.cost_vat_included ? (c / (1 + (Number(q.vat_rate) || 0))) * (1 + (Number(q.margin) || 0)) : c);
    links.forEach((a) => {
      const p = t.items[a.dataset.product];
      const v = t.vendor && t.vendor.items && t.vendor.items[a.dataset.product];
      if (a.querySelector('.from-price')) return;
      let from = 0;
      if (v && Number(v.unit_krw) > 0 && Number(v.min_krw) > 0) {   // 와우프레스 원가 품목: max(원가×1.2, 원가+3,000원)
        const c = Number(v.min_krw);
        from = Math.max(c * (Number(q.vendor_markup) || 1.2), c + (Number(q.min_margin_krw) || 3000));
      } else if (p && p.confirmed === true && Number(p.min_krw) > 0) from = sale(Number(p.min_krw));
      if (!from) return;
      const em = document.createElement('em');
      em.className = 'from-price';
      em.textContent = (Math.round(from / 10) * 10).toLocaleString('ko-KR') + '원~';
      em.title = '부가세 별도 시작가';
      a.appendChild(em);
    });
  }).catch(() => {});
})();
