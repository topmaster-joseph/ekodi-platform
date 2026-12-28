// 피자마루 목포대점 store menu rows → HQ official product photos (size/edition words such as R/몬스터 stripped).
import { createMenuImageResolver } from './store-photo-menu.js';
import { PIZZAMARU_CATALOG_SNAPSHOT } from './pizzamaru-catalog-snapshot.js';

export const pizzamaruMenuImage = createMenuImageResolver(PIZZAMARU_CATALOG_SNAPSHOT, { prefixes: ['R', '점보', '몬스터', '골드', '바이트', '원형 1인', '원형', '1인'] });

// Flagship L-size classics shown first as the store's representative menu.
const SIGNATURE = ['콤비네이션 피자', '페퍼로니 피자', '불고기 피자', '포테이토 피자', '꿀고구마 피자', '투움바 피자'];
export function pizzamaruRepresentative(rows, count = 6) {
  const list = (Array.isArray(rows) ? rows : []).filter((row) => row?.name && row.availability !== 'hidden' && row.availability !== 'sold_out');
  const picked = [];
  for (const name of SIGNATURE) {
    const hit = list.find((row) => row.name === name && !picked.includes(row));
    if (hit) picked.push(hit);
  }
  for (const row of list) { if (picked.length >= count) break; if (!picked.includes(row) && pizzamaruMenuImage(row)) picked.push(row); }
  return picked.slice(0, count).map((row) => ({ ...row, image_url: row.image_url || pizzamaruMenuImage(row) || null }));
}

// 「인기추천」 first tab (owner direction 2026-12-28). A curated pick, not a sales ranking: the platform holds no
// per-item sales figures yet. Only rows currently on sale are shown, with their own ledger price; order is kept.
export const PIZZAMARU_RECOMMENDED = Object.freeze([...SIGNATURE, '치즈폭탄 피자', '투탑박스① 콤비네이션 R + 이탈리안치즈 R']);
export function pizzamaruRecommended(groups) {
  const items = (Array.isArray(groups) ? groups : []).flatMap((group) => group.items);
  return PIZZAMARU_RECOMMENDED.map((name) => items.find((row) => String(row.name).trim() === name)).filter(Boolean);
}
