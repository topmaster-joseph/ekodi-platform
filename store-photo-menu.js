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

// Category buttons are all visible at once (wrapped, not a hidden scroller); pressing one shows that
// category's rows. Pure CSS radio tabs: the page CSP allows no inline script, and the menu still works
// with scripts blocked. Rows are one line each: small photo · name · price.
export function renderStorePhotoMenu(groups, { idPrefix = 'photo-menu', imageFor = () => '', brand = '', monogram = 'MENU' } = {}) {
  if (!Array.isArray(groups) || !groups.length) return '';
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const radios = groups.map((group, index) => `<input class="pm-r" type="radio" name="${idPrefix}-tab" id="${idPrefix}-r${index}"${index === 0 ? ' checked' : ''}>`).join('') + `<input class="pm-r pm-r-all" type="radio" name="${idPrefix}-tab" id="${idPrefix}-rall">`;
  const tabs = groups.map((group, index) => `<label for="${idPrefix}-r${index}">${esc(group.label)}<small>${group.items.length}</small></label>`).join('') + `<label for="${idPrefix}-rall" class="pm-tab-all">전체 보기<small>${total}</small></label>`;
  let photos = 0;
  const sections = groups.map((group, index) => {
    const rows = group.items.map((item) => {
      const price = priceOf(item);
      const image = imageFor(item);
      if (image) photos += 1;
      const thumb = image
        ? `<span class="pm-thumb"><img src="${esc(image)}" alt="" width="56" height="56" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>`
        : `<span class="pm-thumb pm-thumb-mono" aria-hidden="true"><b>${esc(monogram)}</b></span>`;
      return `<li class="pm-row" title="${esc(item.name)}">${thumb}<b class="pm-name">${esc(item.name)}</b><strong class="pm-price">${price === null ? '매장 문의' : `${price.toLocaleString('ko-KR')}원`}</strong></li>`;
    }).join('');
    return `<section class="pm-group" id="${idPrefix}-${index}" aria-label="${esc(group.label)}"><h4>${esc(group.label)} <small>${group.items.length}개</small></h4><ul class="pm-list">${rows}</ul></section>`;
  }).join('');
  return `<div class="pm-menu" data-photo-menu="${esc(brand)}">${radios}<div class="pm-tabs" role="group" aria-label="메뉴 분류">${tabs}</div><div class="pm-panels">${sections}</div><p class="pm-note">${photos ? `메뉴 사진은 ${esc(brand || '브랜드')} 본사 공식 제품 이미지이며 실제 제공 형태와 다를 수 있습니다. ` : ''}가격은 매장 기준이며 배달앱 가격·쿠폰은 각 앱 화면이 기준입니다.</p></div>`;
}

const MAX_TABS = 40;
const tabRules = Array.from({ length: MAX_TABS }, (_, i) => {
  const n = i + 1;
  return `.pm-r:nth-of-type(${n}):checked~.pm-panels>.pm-group:nth-of-type(${n}){display:block}`
    + `.pm-r:nth-of-type(${n}):checked~.pm-tabs>label:nth-of-type(${n}){background:var(--pm-ink);border-color:var(--pm-ink);color:#fff}`
    + `.pm-r:nth-of-type(${n}):checked~.pm-tabs>label:nth-of-type(${n}) small{color:var(--pm-mono-ink,#f3d49b)}`
    + `.pm-r:nth-of-type(${n}):focus-visible~.pm-tabs>label:nth-of-type(${n}){outline:3px solid var(--pm-gold);outline-offset:2px}`;
}).join('');

export const storePhotoMenuCss = [
  '.pm-menu{--pm-ink:#17130f;--pm-muted:#7b7166;--pm-line:#ece4d8;--pm-gold:#b88a3e;--pm-card:#fff;position:relative;margin-top:6px}',
  '.pm-r{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}',
  '.pm-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}',
  '.pm-tabs label{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:8px 14px;border:1px solid var(--pm-line);border-radius:12px;background:#fff;color:var(--pm-ink);font-size:14px;font-weight:800;line-height:1.25;cursor:pointer;user-select:none;transition:background .15s,border-color .15s}.pm-tabs label small{font-size:11px;font-weight:800;color:var(--pm-gold)}.pm-tabs label:hover{border-color:var(--pm-gold)}',
  '.pm-tabs .pm-tab-all{border-style:dashed}',
  '.pm-group{display:none;margin:0 0 18px}.pm-r-all:checked~.pm-panels>.pm-group{display:block}',
  tabRules,
  '.pm-group h4{display:flex;align-items:baseline;gap:8px;margin:0 0 8px;padding-bottom:8px;border-bottom:2px solid var(--pm-ink);font-size:17px;letter-spacing:-.03em;color:var(--pm-ink)}.pm-group h4 small{font-size:12px;font-weight:700;color:var(--pm-muted)}',
  '.pm-list{list-style:none;margin:0;padding:0;background:var(--pm-card);border:1px solid var(--pm-line);border-radius:16px;overflow:hidden}',
  '.pm-row{display:grid;grid-template-columns:56px minmax(0,1fr) auto;align-items:center;gap:14px;padding:8px 16px 8px 10px;border-top:1px solid var(--pm-line)}.pm-row:first-child{border-top:0}.pm-row:hover{background:#fffaf2}',
  '.pm-thumb{display:block;width:56px;height:56px;overflow:hidden;border-radius:12px;background:radial-gradient(circle at 35% 30%,#fffdf8,#f1e8da)}.pm-thumb img{display:block;width:100%;height:100%;object-fit:cover}',
  '.pm-thumb-mono{display:grid;place-items:center;background:linear-gradient(140deg,var(--pm-mono-a,#1d1a44),var(--pm-mono-b,#3a2f7a))}.pm-thumb-mono b{font-size:11px;letter-spacing:.08em;color:var(--pm-mono-ink,#f3d49b)}',
  '.pm-name{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:16px;font-weight:800;letter-spacing:-.02em;color:var(--pm-ink)}',
  '.pm-price{white-space:nowrap;font-size:16px;font-weight:900;letter-spacing:-.02em;color:var(--pm-ink)}',
  '.pm-note{margin:4px 0 0!important;font-size:12px!important;line-height:1.6;color:var(--pm-muted)!important}',
  // Compact density (owner request 2026-12-12): tighter rows everywhere; on phones the menu bleeds to
  // ~4px from the screen edge regardless of the page's nested card padding (parents are centered).
  '.pm-row{gap:10px;padding:5px 12px 5px 6px}.pm-thumb{width:48px;height:48px;border-radius:10px}.pm-group h4{margin-bottom:6px;padding-bottom:6px}.pm-tabs{gap:6px;margin-bottom:10px}.pm-tabs label{min-height:36px;padding:6px 12px}',
  '@media(max-width:560px){.pm-menu{width:calc(100vw - 8px);margin-left:calc(50% - 50vw + 4px);margin-right:0}.pm-tabs{gap:4px;margin-bottom:8px}.pm-tabs label{min-height:32px;padding:4px 9px;border-radius:9px;font-size:13px;gap:4px}.pm-group{margin-bottom:10px}.pm-group h4{font-size:15px;margin-bottom:4px;padding-bottom:4px}.pm-list{border-radius:10px}.pm-row{grid-template-columns:38px minmax(0,1fr) auto;gap:8px;padding:3px 8px 3px 4px;line-height:1.2}.pm-thumb{width:38px;height:38px;border-radius:8px}.pm-thumb-mono b{font-size:9px}.pm-name{font-size:14.5px}.pm-price{font-size:14.5px}.pm-note{padding:0 4px}}'
].join('');
