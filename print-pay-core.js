// EKODI-PRINT-PAY-001 — 에코디인쇄 결제 금액 계산(서버 기준). 원가 품목은 Supabase print_price_quote()(브라우저와 같은 함수),
// 나머지는 공개 단가표. 고객 브라우저가 보낸 금액은 쓰지 않는다.
export const round10 = v => Math.round(v / 10) * 10;
export function areaM2(label) { const m = String(label || '').match(/(\d{2,5})\s*[×x*]\s*(\d{2,5})\s*mm/i); return m ? (Number(m[1]) * Number(m[2])) / 1e6 : 0; }
function sheets(label, qty) { const n = Number((String(label || '').match(/(\d+)\s*분할/) || [])[1]) || 1; return Math.ceil(qty / n); }
/** 원가 품목 판매가는 Supabase print_price_quote()(외주처·원가 비공개)가 계산한다. quote(k,label,qty,sides) → {sale}|null|undefined(오류).
 *  원가표가 없는 품목(null)만 공개 단가표 items 로 계산한다. */
export async function printSale(prices, row, quote) {
  const snap = row?.design_snapshot || {}, qty = Number(row?.quantity) || 0, label = String(row?.format_label || '');
  if (!(qty > 0)) return null;
  const q = await quote(row?.product_key, label, qty, snap.sides || '단면');
  if (q === undefined) return null;
  if (q && Number(q.sale) > 0) return Math.round(Number(q.sale));
  const p = prices?.items?.[row?.product_key], r = prices?.pricing || {};
  if (!p || p.confirmed !== true || !(Number(p.unit_krw) > 0)) return null;
  if (p.label_match && !new RegExp(p.label_match).test(label)) return null;
  const setup = Number(p.setup_krw) || 0; let t;
  if (p.basis === 'per_m2') { const a = areaM2(label); if (!a) return null; t = setup + a * p.unit_krw * qty; }
  else if (p.basis === 'per_100') t = setup + Math.ceil(qty / 100) * p.unit_krw;
  else t = setup + p.unit_krw * sheets(label, qty);
  if (snap.sides === '양면' && Number(p.duplex_factor) > 1) t *= Number(p.duplex_factor);
  if (snap.color === '흑백' && Number(p.mono_factor) > 0 && Number(p.mono_factor) < 1) t *= Number(p.mono_factor);
  const c = Math.max(t, Number(p.min_krw) || 0), vat = Number(r.vat_rate), m = Number(r.margin);
  return round10(r.cost_vat_included ? c / (1 + (vat >= 0 ? vat : 0.1)) * (1 + (m >= 0 ? m : 0.1)) : c);
}
/** 자동 견적·카드결제는 기본 사양(외주처 최저가 기준)만 허용한다. print-studio/hub.js BASIC 과 같은 값. */
export const BASIC = Object.freeze({ cards: { paper: '스노우 250g 무코팅', sides: ['단면', '양면'], finish: '재단만 (90×50)' }, flyers: { paper: '아트지 100g', sides: ['단면', '양면'], finish: '재단만' },
  banners: { paper: '현수막천', sides: ['단면'], finish: '열재단' }, posters: { paper: '스노우 200g', sides: ['단면'], finish: '재단만' },
  stickers: { paper: '아트지 스티커', sides: ['단면'], finish: '사각 재단' }, booklets: { paper: '스노우 150g', sides: ['양면'], finish: '접지' } });
export function isBasicSpec(row) {
  const b = BASIC[row?.product_key], s = row?.design_snapshot || {};
  return !!b && s.paper === b.paper && b.sides.includes(s.sides) && (s.color === undefined || s.color === '컬러') && String(row?.finish || b.finish) === b.finish;
}
export function fees(prices) { return { design_request_krw: 30000, shipping_krw: 3000, free_shipping_over_krw: 30000, ...(prices?.fees || {}) }; }
/** 결제 금액: Σ(인쇄 + 제작비) 부가세 포함 + 택배비(부가세 포함 상품금액 3만 원 이하, 묶음 1회). 하나라도 단가 계산 불가면 null. */
export async function checkoutAmount(prices, rows, quote) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 20) return null;
  const f = fees(prices), vat = Number(prices?.pricing?.vat_rate ?? 0.1);
  const items = [];
  for (const r of rows) {
    if (!isBasicSpec(r)) return null;
    const print = await printSale(prices, r, quote);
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
