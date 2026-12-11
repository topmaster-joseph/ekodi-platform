// Premium photo menu list shared by franchise store homepages (BBQ 무안청계점, 피자마루 목포대점).
// Rows come from the store's own verified menu ledger (hidden / sold-out rows are already dropped by
// groupStoreMenu). Images are the brand HQ's official product photos, matched by menu name; a row
// without a matching photo gets a neutral brand tile instead of an invented picture.
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const CIRCLED = { '①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5' };

export function menuKey(value) {
  return String(value ?? '')
    .replace(/[①②③④⑤]/g, (ch) => CIRCLED[ch])
    .replace(/™|\^TM|\(TM\)/gi, '')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]+/g, '');
}
const withoutParens = (value) => String(value ?? '').replace(/\([^)]*\)/g, ' ');
const safeHttps = (url) => { try { const u = new URL(String(url || '')); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };

// Build a name → image resolver from an HQ catalog ([{name,image_url}]).
// `prefixes` are size/edition words a store puts in front of an HQ product name (e.g. "R", "몬스터").
export function createMenuImageResolver(catalog, { prefixes = [] } = {}) {
  const map = new Map();
  for (const row of Array.isArray(catalog) ? catalog : []) {
    const url = safeHttps(row?.image_url);
    const key = menuKey(row?.name);
    if (url && key && !map.has(key)) map.set(key, url);
  }
  const prefixKeys = prefixes.map(menuKey).filter(Boolean).sort((a, b) => b.length - a.length);
  const candidates = (name) => {
    const keys = [menuKey(name), menuKey(withoutParens(name))];
    for (const key of [...keys]) {
      for (const prefix of prefixKeys) if (key.startsWith(prefix) && key.length > prefix.length + 1) keys.push(key.slice(prefix.length));
    }
    const twoTop = menuKey(name).match(/^투탑박스(\d)/);
    if (twoTop) keys.push(...[...map.keys()].filter((key) => key.startsWith('투탑박스' + twoTop[1])));
    return keys;
  };
  return (item) => {
    const own = safeHttps(item?.image_url);
    if (own) return own;
    for (const key of candidates(item?.name)) if (map.has(key)) return map.get(key);
    return '';
  };
}

const priceOf = (item) => {
  const value = Number(item?.base_price ?? item?.price);
  return Number.isFinite(value) && value > 0 ? value : null;
};

export function renderStorePhotoMenu(groups, { idPrefix = 'photo-menu', imageFor = () => '', brand = '', monogram = 'MENU' } = {}) {
  if (!Array.isArray(groups) || !groups.length) return '';
  const nav = groups.map((group, index) => `<a href="#${idPrefix}-${index}">${esc(group.label)}<small>${group.items.length}</small></a>`).join('');
  const sections = groups.map((group, index) => {
    const rows = group.items.map((item) => {
      const price = priceOf(item);
      const image = imageFor(item);
      const thumb = image
        ? `<span class="pm-thumb"><img src="${esc(image)}" alt="${esc(item.name)}" width="96" height="96" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>`
        : `<span class="pm-thumb pm-thumb-mono" aria-hidden="true"><b>${esc(monogram)}</b></span>`;
      return `<li class="pm-row${image ? '' : ' pm-row-plain'}">${thumb}<span class="pm-text"><b>${esc(item.name)}</b>${item.description ? `<small>${esc(item.description)}</small>` : ''}</span><strong class="pm-price">${price === null ? '매장 문의' : `${price.toLocaleString('ko-KR')}원`}</strong></li>`;
    }).join('');
    return `<section class="pm-group" id="${idPrefix}-${index}" aria-labelledby="${idPrefix}-${index}-h"><h4 id="${idPrefix}-${index}-h">${esc(group.label)} <small>${group.items.length}개</small></h4><ul class="pm-list">${rows}</ul></section>`;
  }).join('');
  return `<div class="pm-menu" data-photo-menu="${esc(brand)}"><nav class="pm-tabs" aria-label="메뉴 분류">${nav}</nav>${sections}<p class="pm-note">메뉴 사진은 ${esc(brand || '브랜드')} 본사 공식 제품 이미지이며 실제 제공 형태와 다를 수 있습니다. 가격은 매장 기준이며 배달앱 가격·쿠폰은 각 앱 화면이 기준입니다.</p></div>`;
}

export const storePhotoMenuCss = [
  '.pm-menu{--pm-ink:#17130f;--pm-muted:#7b7166;--pm-line:#ece4d8;--pm-gold:#b88a3e;--pm-card:#fff;margin-top:6px}',
  '.pm-tabs{position:sticky;top:var(--pm-sticky-top,0px);z-index:5;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 0 18px;padding:10px 2px;background:linear-gradient(180deg,var(--pm-bg,#fffaf4) 82%,transparent)}.pm-tabs::-webkit-scrollbar{display:none}',
  '.pm-tabs a{flex:none;display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border:1px solid var(--pm-line);border-radius:999px;background:#fff;color:var(--pm-ink);font-size:13px;font-weight:800;text-decoration:none;box-shadow:0 2px 8px rgba(23,19,15,.04)}.pm-tabs a small{font-size:11px;font-weight:700;color:var(--pm-gold)}.pm-tabs a:hover{border-color:var(--pm-gold)}',
  '.pm-group{margin:0 0 26px;scroll-margin-top:calc(var(--pm-sticky-top,0px) + 70px)}.pm-group h4{display:flex;align-items:baseline;gap:8px;margin:0 0 10px;padding-bottom:10px;border-bottom:2px solid var(--pm-ink);font-size:19px;letter-spacing:-.03em;color:var(--pm-ink)}.pm-group h4 small{font-size:12px;font-weight:700;color:var(--pm-muted)}',
  '.pm-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 18px}',
  '.pm-row{display:grid;grid-template-columns:88px minmax(0,1fr) auto;align-items:center;gap:16px;min-height:104px;padding:8px 16px 8px 8px;background:var(--pm-card);border:1px solid var(--pm-line);border-radius:18px;box-shadow:0 6px 20px rgba(23,19,15,.05);transition:transform .18s,box-shadow .18s}.pm-row:hover{transform:translateY(-2px);box-shadow:0 12px 26px rgba(23,19,15,.09)}',
  '.pm-thumb{display:block;width:88px;height:88px;overflow:hidden;border-radius:14px;background:radial-gradient(circle at 35% 30%,#fffdf8,#f1e8da)}.pm-thumb img{width:100%;height:100%;object-fit:cover;transition:transform .3s}.pm-row:hover .pm-thumb img{transform:scale(1.06)}',
  '.pm-thumb-mono{display:grid;place-items:center;background:linear-gradient(140deg,var(--pm-mono-a,#1d1a44),var(--pm-mono-b,#3a2f7a))}.pm-thumb-mono b{font-size:13px;letter-spacing:.12em;color:var(--pm-mono-ink,#f3d49b)}',
  '.pm-row-plain{min-height:76px}.pm-row-plain .pm-thumb{width:60px;height:60px;border-radius:12px;margin-left:14px}.pm-row-plain{grid-template-columns:88px minmax(0,1fr) auto}',
  '.pm-text{min-width:0}.pm-text b{display:block;font-size:16px;line-height:1.4;letter-spacing:-.02em;color:var(--pm-ink);overflow-wrap:anywhere}.pm-text small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:4px;font-size:12px;line-height:1.5;color:var(--pm-muted)}',
  '.pm-price{white-space:nowrap;font-size:17px;font-weight:900;letter-spacing:-.02em;color:var(--pm-ink)}',
  '.pm-note{margin:4px 0 0!important;font-size:12px!important;line-height:1.6;color:var(--pm-muted)!important}',
  '@media(max-width:860px){.pm-list{grid-template-columns:1fr}}',
  '@media(max-width:560px){.pm-tabs{top:var(--pm-sticky-top-mobile,var(--pm-sticky-top,0px))}.pm-row{grid-template-columns:72px minmax(0,1fr) auto;gap:12px;min-height:88px;padding:7px 12px 7px 7px;border-radius:15px}.pm-thumb{width:72px;height:72px;border-radius:12px}.pm-row-plain{grid-template-columns:72px minmax(0,1fr) auto}.pm-row-plain .pm-thumb{width:52px;height:52px;margin-left:10px}.pm-text b{font-size:15px}.pm-price{font-size:15px}}'
].join('');
