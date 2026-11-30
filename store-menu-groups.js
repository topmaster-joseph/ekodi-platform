// Shared, customer-safe rendering of a store's full verified menu, grouped by category.
// Input rows come from store_user_site_public_snapshot (already filtered to verified items).
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const priceOf = (item) => {
  const raw = item?.base_price ?? item?.price;
  if (raw === null || raw === undefined || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
};

export const MAX_STORE_MENU_ITEMS = 400;

// Group visible menu rows by category. `order` lists preferred category names (or prefixes);
// `aliases` maps legacy category labels onto a display label.
export function groupStoreMenu(rows, { order = [], aliases = {} } = {}) {
  const items = (Array.isArray(rows) ? rows : [])
    .filter((item) => item && item.name && item.availability !== 'hidden' && item.availability !== 'sold_out')
    .slice(0, MAX_STORE_MENU_ITEMS);
  const groups = new Map();
  for (const item of items) {
    const raw = String(item.category || '기타').trim() || '기타';
    const label = aliases[raw] || raw;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(item);
  }
  const rank = (label) => {
    const index = order.findIndex((key) => label === key || label.startsWith(key));
    return index === -1 ? order.length : index;
  };
  return [...groups.entries()]
    .map(([label, list]) => ({
      label,
      items: list.slice().sort((a, b) => (priceOf(a) ?? Infinity) - (priceOf(b) ?? Infinity) || String(a.name).localeCompare(String(b.name), 'ko'))
    }))
    .sort((a, b) => rank(a.label) - rank(b.label) || a.label.localeCompare(b.label, 'ko'));
}

export function renderStoreMenuGroups(groups, { idPrefix = 'store-menu' } = {}) {
  if (!Array.isArray(groups) || !groups.length) return '';
  const nav = groups.map((group, index) => `<a href="#${idPrefix}-${index}">${esc(group.label)} <small>${group.items.length}</small></a>`).join('');
  const sections = groups.map((group, index) => `<section class="sm-group" id="${idPrefix}-${index}" aria-labelledby="${idPrefix}-${index}-h"><h3 id="${idPrefix}-${index}-h">${esc(group.label)} <small>${group.items.length}개</small></h3><ul class="sm-list">${group.items.map((item) => {
    const price = priceOf(item);
    return `<li class="sm-item"><span class="sm-name"><b>${esc(item.name)}</b>${item.description ? `<small>${esc(item.description)}</small>` : ''}</span>${price === null ? '' : `<em>${price.toLocaleString('ko-KR')}원</em>`}</li>`;
  }).join('')}</ul></section>`).join('');
  return `<nav class="sm-nav" aria-label="메뉴 분류">${nav}</nav>${sections}`;
}

export const storeMenuGroupsCss = '.sm-nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}.sm-nav a{display:inline-flex;align-items:center;gap:4px;padding:7px 11px;border:1px solid #e3ddd4;border-radius:999px;background:#fff;font-size:12px;font-weight:750;color:inherit;text-decoration:none}.sm-nav small{color:#8a8a94;font-weight:600}.sm-group{margin:0 0 16px;padding:14px 16px;border:1px solid #ece7df;border-radius:14px;background:#fff;scroll-margin-top:96px}.sm-group h3{margin:0 0 8px;font-size:16px}.sm-group h3 small{font-size:11px;color:#8a8a94;font-weight:600}.sm-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 22px}.sm-item{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:9px 0;border-bottom:1px dashed #ece7df}.sm-name{min-width:0}.sm-name b{display:block;font-size:14px;line-height:1.4}.sm-name small{display:block;margin-top:2px;font-size:11px;line-height:1.5;color:#7a7f8e}.sm-item em{flex:none;font-style:normal;font-weight:850;font-size:14px;white-space:nowrap}@media(max-width:720px){.sm-list{grid-template-columns:1fr}}';
