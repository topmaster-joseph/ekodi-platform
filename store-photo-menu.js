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
const safeHttps = (url) => { if (/^\/[a-z0-9]/i.test(String(url || '')) && !String(url).startsWith('//')) return String(url); try { const u = new URL(String(url || '')); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };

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


// Gold line icons for rows without an HQ photo (drawn here, no third-party artwork).
const ICON_PATHS = {
  chicken: '<path d="M14.5 3.5a5.5 5.5 0 0 1 4.2 9.1l-3.4 3.4-4.9-4.9 3.4-3.4"/><path d="M10.4 11.1 6.5 15a2 2 0 1 1-2.8 2.8 2 2 0 1 1-1.4-3.4 2 2 0 0 1 3.3-.8L9.5 9.7"/>',
  side: '<path d="M6 9h12l-1.4 11H7.4z"/><path d="M8 9 7 3M11 9V2.5M14 9l.8-6M17 9l1.6-5"/>',
  drink: '<path d="M7 7h10l-1.2 13H8.2z"/><path d="M6 7h12M12 7l2-4.5h3"/>',
  beer: '<path d="M6 6h9v14H6z"/><path d="M15 9h2.5a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H15M9 9v8M12 9v8"/>',
  sauce: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M9 7c0-2 3-2 3-4M14 7c0-2 3-2 3-4"/>',
  pizza: '<path d="M3 6a14 14 0 0 1 18 0L12 21z"/><circle cx="10" cy="10" r="1.3"/><circle cx="14" cy="13" r="1.1"/>',
  option: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  menu: '<path d="M5 4h14v16H5z"/><path d="M8 9h8M8 13h8M8 17h5"/>'
};
export function menuIconKind(item, groupLabel = '') {
  // The category label decides first (e.g. "치킨 · 양념/반반/시즈닝" is chicken, not sauce); the name only breaks ties.
  const rules = [
    ['option', /변경|옵션|추가|토핑|선택/], ['beer', /주류|맥주|소주|하이볼|막걸리|와인/], ['drink', /음료|콜라|사이다|레몬보이|생수|에이드/],
    ['sauce', /소스|치킨무|마요/], ['side', /사이드|감자|치즈볼|떡볶이|소떡|멘보샤|김말이|오징어|새우|모둠볼|스틱|닭껍데기|콘립|오뎅|탕/],
    ['pizza', /피자|도우/], ['chicken', /치킨|닭|윙|봉|순살|구이|황올|양념/]
  ];
  for (const source of [groupLabel || item?.category || '', item?.name || '']) {
    for (const [kind, re] of rules) if (re.test(source)) return kind;
  }
  return 'menu';
}
const iconSvg = (kind) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[kind] || ICON_PATHS.menu}</svg>`;

const priceOf = (item) => {
  const value = Number(item?.base_price ?? item?.price);
  return Number.isFinite(value) && value > 0 ? value : null;
};

// Category buttons are all visible at once (wrapped, not a hidden scroller); pressing one shows that
// category's rows. Pure CSS radio tabs: the page CSP allows no inline script, and the menu still works
// with scripts blocked. Rows are one line each: small photo · name · price.
// A group flagged `featured` (추천 · 인기) repeats rows of the other groups, so it is left out of the
// total and out of 전체 보기.
export function renderStorePhotoMenu(groups, { idPrefix = 'photo-menu', imageFor = () => '', brand = '', monogram = 'MENU' } = {}) {
  if (!Array.isArray(groups) || !groups.length) return '';
  const total = groups.reduce((sum, group) => sum + (group.featured ? 0 : group.items.length), 0);
  const radios = groups.map((group, index) => `<input class="pm-r" type="radio" name="${idPrefix}-tab" id="${idPrefix}-r${index}"${index === 0 ? ' checked' : ''}>`).join('') + `<input class="pm-r pm-r-all" type="radio" name="${idPrefix}-tab" id="${idPrefix}-rall">`;
  const tabs = groups.map((group, index) => `<label for="${idPrefix}-r${index}"${group.featured ? ' class="pm-tab-pick"' : ''}>${esc(group.label)}<small>${group.items.length}</small></label>`).join('') + `<label for="${idPrefix}-rall" class="pm-tab-all">전체 보기<small>${total}</small></label>`;
  let photos = 0;
  const sections = groups.map((group, index) => {
    const rows = group.items.map((item) => {
      const price = priceOf(item);
      const image = imageFor(item);
      if (image) photos += 1;
      const thumb = image
        ? `<span class="pm-thumb"><img src="${esc(image)}" alt="" width="56" height="56" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>`
        : `<span class="pm-thumb pm-thumb-mono pm-ico-${menuIconKind(item, group.label)}" aria-hidden="true">${iconSvg(menuIconKind(item, group.label))}</span>`;
      return `<li class="pm-row" title="${esc(item.name)}">${thumb}<b class="pm-name">${esc(item.name)}</b><strong class="pm-price">${price === null ? '매장 문의' : `${price.toLocaleString('ko-KR')}원`}</strong></li>`;
    }).join('');
    return `<section class="pm-group${group.featured ? ' pm-group-pick' : ''}" id="${idPrefix}-${index}" aria-label="${esc(group.label)}"><h4>${esc(group.label)} <small>${group.items.length}개</small></h4><ul class="pm-list">${rows}</ul></section>`;
  }).join('');
  return `<div class="pm-menu" data-photo-menu="${esc(brand)}">${radios}<div class="pm-tabs" role="group" aria-label="메뉴 분류">${tabs}</div><div class="pm-panels">${sections}</div><p class="pm-note">${photos ? `메뉴 사진은 ${esc(brand || '브랜드')} 본사 공식 제품 이미지이며 실제 제공 형태와 다를 수 있습니다. ` : ''}가격은 매장 기준이며 배달앱 가격·쿠폰은 각 앱 화면이 기준입니다.</p></div>`;
}

// Builds the 추천 · 인기 group from the store's own visible rows, in the given name order.
// A name the store hides or no longer sells is skipped; no row is ever invented.
export function featuredMenuGroup(groups, names, label = '추천 · 인기') {
  const byKey = new Map((Array.isArray(groups) ? groups : []).flatMap((group) => group.items).map((item) => [menuKey(item.name), item]));
  const items = names.map((name) => byKey.get(menuKey(name))).filter(Boolean);
  return items.length ? { label, items, featured: true } : null;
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
  '.pm-group{display:none;margin:0 0 18px}.pm-r-all:checked~.pm-panels>.pm-group:not(.pm-group-pick){display:block}',
  '.pm-tabs .pm-tab-pick{border-color:var(--pm-gold)}',
  tabRules,
  '.pm-group h4{display:flex;align-items:baseline;gap:8px;margin:0 0 8px;padding-bottom:8px;border-bottom:2px solid var(--pm-ink);font-size:17px;letter-spacing:-.03em;color:var(--pm-ink)}.pm-group h4 small{font-size:12px;font-weight:700;color:var(--pm-muted)}',
  '.pm-list{list-style:none;margin:0;padding:0;background:var(--pm-card);border:1px solid var(--pm-line);border-radius:16px;overflow:hidden}',
  '.pm-row{display:grid;grid-template-columns:56px minmax(0,1fr) auto;align-items:center;gap:14px;padding:8px 16px 8px 10px;border-top:1px solid var(--pm-line)}.pm-row:first-child{border-top:0}.pm-row:hover{background:#fffaf2}',
  '.pm-thumb{display:block;width:56px;height:56px;overflow:hidden;border-radius:12px;background:radial-gradient(circle at 35% 30%,#fffdf8,#f1e8da)}.pm-thumb img{display:block;width:100%;height:100%;object-fit:cover}',
  '.pm-thumb{position:relative;box-shadow:0 1px 0 rgba(255,255,255,.6) inset,0 2px 8px rgba(23,19,15,.12)}.pm-thumb:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(184,138,62,.28);pointer-events:none}',
  '.pm-thumb-mono{display:grid;place-items:center;color:var(--pm-mono-ink,#f3d49b);background:radial-gradient(circle at 30% 25%,rgba(243,212,155,.22),transparent 55%),linear-gradient(145deg,var(--pm-mono-a,#1d1a44),var(--pm-mono-b,#3a2f7a))}.pm-thumb-mono svg{width:56%;height:56%;filter:drop-shadow(0 1px 1px rgba(0,0,0,.35))}',
  '.pm-name{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:16px;font-weight:800;letter-spacing:-.02em;color:var(--pm-ink)}',
  '.pm-price{white-space:nowrap;font-size:16px;font-weight:900;letter-spacing:-.02em;color:var(--pm-ink)}',
  '.pm-note{margin:4px 0 0!important;font-size:12px!important;line-height:1.6;color:var(--pm-muted)!important}',
  // Compact density (owner request 2026-12-12): tighter rows everywhere; on phones the menu bleeds to
  // ~4px from the screen edge regardless of the page's nested card padding (parents are centered).
  '.pm-row{gap:10px;padding:5px 12px 5px 6px}.pm-thumb{width:48px;height:48px;border-radius:10px}.pm-group h4{margin-bottom:6px;padding-bottom:6px}.pm-tabs{gap:6px;margin-bottom:10px}.pm-tabs label{min-height:36px;padding:6px 12px}',
  '@media(max-width:560px){.pm-menu{width:calc(100vw - 8px);margin-left:calc(50% - 50vw + 4px);margin-right:0}.pm-tabs{gap:4px;margin-bottom:8px}.pm-tabs label{min-height:32px;padding:4px 9px;border-radius:9px;font-size:13px;gap:4px}.pm-group{margin-bottom:10px}.pm-group h4{font-size:15px;margin-bottom:4px;padding-bottom:4px}.pm-list{border-radius:10px}.pm-row{grid-template-columns:38px minmax(0,1fr) auto;gap:8px;padding:3px 8px 3px 4px;line-height:1.2}.pm-thumb{width:38px;height:38px;border-radius:8px}.pm-name{font-size:14.5px}.pm-price{font-size:14.5px}.pm-note{padding:0 4px}}'
].join('');
