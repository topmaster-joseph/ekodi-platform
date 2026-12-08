// EKODI-PRINT-PAY-001 — 에코디인쇄 결제 금액 계산(서버 기준). print-studio/hub.js estimate()와 같은 식이며
// test/print-pay.test.mjs 가 두 계산이 같은지 확인한다. 고객 브라우저가 보낸 금액은 쓰지 않는다.
export const round10 = v => Math.round(v / 10) * 10;
export function areaM2(label) { const m = String(label || '').match(/(\d{2,5})\s*[×x*]\s*(\d{2,5})\s*mm/i); return m ? (Number(m[1]) * Number(m[2])) / 1e6 : 0; }
function sheets(label, qty) { const n = Number((String(label || '').match(/(\d+)\s*분할/) || [])[1]) || 1; return Math.ceil(qty / n); }
export function vendorCostOf(prices, key, label, qty, sides) {
  const v = prices?.vendor?.items?.[key];
  if (!v || !(Number(v.unit_krw) > 0) || !(qty > 0)) return null;
  let t;
  if (v.basis === 'per_m2') { const a = areaM2(label); if (!a) return null; t = a * v.unit_krw * qty; }
  else if (v.basis === 'per_100') t = Math.ceil(qty / 100) * v.unit_krw;
  else t = v.unit_krw * sheets(label, qty);
  if (sides === '양면' && Number(v.duplex_factor) > 1) t *= Number(v.duplex_factor);
  return round10(Math.max(t, Number(v.min_krw) || 0));
}
export function printSale(prices, row) {
  const snap = row?.design_snapshot || {}, qty = Number(row?.quantity) || 0, label = String(row?.format_label || '');
  const q = prices?.pricing || {};
  const vc = vendorCostOf(prices, row?.product_key, label, qty, snap.sides);
  if (vc !== null) return round10(Math.max(vc * (Number(q.vendor_markup) || 1.2), vc + (Number(q.min_margin_krw) || 3000)));
  if (Number(prices?.vendor?.items?.[row?.product_key]?.unit_krw) > 0) return null;
  const p = prices?.items?.[row?.product_key];
  if (!p || p.confirmed !== true || !(Number(p.unit_krw) > 0) || !(qty > 0)) return null;
  if (p.label_match && !new RegExp(p.label_match).test(label)) return null;
  const setup = Number(p.setup_krw) || 0; let t;
  if (p.basis === 'per_m2') { const a = areaM2(label); if (!a) return null; t = setup + a * p.unit_krw * qty; }
  else if (p.basis === 'per_100') t = setup + Math.ceil(qty / 100) * p.unit_krw;
  else t = setup + p.unit_krw * sheets(label, qty);
  if (snap.sides === '양면' && Number(p.duplex_factor) > 1) t *= Number(p.duplex_factor);
  if (snap.color === '흑백' && Number(p.mono_factor) > 0 && Number(p.mono_factor) < 1) t *= Number(p.mono_factor);
  const c = Math.max(t, Number(p.min_krw) || 0), vat = Number(q.vat_rate), m = Number(q.margin);
  return round10(q.cost_vat_included ? c / (1 + (vat >= 0 ? vat : 0.1)) * (1 + (m >= 0 ? m : 0.1)) : c);
}
export function fees(prices) { return { design_request_krw: 30000, shipping_krw: 3000, free_shipping_over_krw: 30000, ...(prices?.fees || {}) }; }
/** 결제 금액: Σ(인쇄 + 제작비) 부가세 포함 + 택배비(부가세 포함 상품금액 3만 원 이하, 묶음 1회). 하나라도 단가 계산 불가면 null. */
export function checkoutAmount(prices, rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 20) return null;
  const f = fees(prices), vat = Number(prices?.pricing?.vat_rate ?? 0.1);
  const items = [];
  for (const r of rows) {
    const print = printSale(prices, r);
    if (!print) return null;
    const design = r.service_mode === 'design_and_print' ? Number(f.design_request_krw) || 0 : 0;
    items.push({ id: r.id, print, design, subtotal: print + design });
  }
  const subtotal = items.reduce((a, b) => a + b.subtotal, 0);
  const goods = round10(subtotal * (1 + vat));
  const courier = rows.some(r => r.fulfillment_mode === 'courier');
  const shipping = courier && goods > 0 && goods <= Number(f.free_shipping_over_krw) ? Number(f.shipping_krw) || 0 : 0;
  return { items, subtotal, vat: goods - subtotal, goods, shipping, amount: goods + shipping, version: String(prices?.version || '') };
}
