/* EKODI Print — 품목 카드에 판매가 "○○원~" 표시 (오프린트미식 상품 목록).
   외주 원가 품목은 Supabase print_price_from()가 계산한 판매가만 받는다(외주처·원가는 내부 정보, 2026-12-09).
   원가표가 없는 품목만 공개 단가표(unit-prices.json)로 계산한다. */
'use strict';
(function () {
  const links = document.querySelectorAll('nav.products a[data-product]');
  if (!links.length || typeof fetch !== 'function') return;
  const API = 'https://renzehysxirjilvdxacv.supabase.co', KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const fromServer = fetch(API + '/rest/v1/rpc/print_price_from', { method: 'POST', cache: 'no-store', headers: { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: '{}' })
    .then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const table = fetch('/print/unit-prices.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([fromServer, table]).then(([srv, t]) => {
    const q = (t && t.pricing) || {};
    const sale = (c) => (q.cost_vat_included ? (c / (1 + (Number(q.vat_rate) || 0))) * (1 + (Number(q.margin) || 0)) : c);
    links.forEach((a) => {
      if (a.querySelector('.from-price')) return;
      const key = a.dataset.product, p = t && t.items && t.items[key];
      let from = Number(srv && srv[key]) || 0;
      if (!from && p && p.confirmed === true && Number(p.min_krw) > 0) from = sale(Number(p.min_krw));
      if (!from) return;
      const em = document.createElement('em');
      em.className = 'from-price';
      em.textContent = (Math.round(from / 10) * 10).toLocaleString('ko-KR') + '원~';
      em.title = '부가세 별도 시작가';
      a.appendChild(em);
    });
  });
})();
