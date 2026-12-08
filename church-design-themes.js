// EKODI-CHURCHES-004 (2026-12-08, issue #11544 phase 3): the 12 EKODI CHURCH themes.
// Each theme is a preset for the existing homepage design engine (homepage-design-catalog.js), not a
// second renderer: same modules, same save RPC (homepage_design_save), same validation. Design is stored
// apart from church content, so switching theme never touches content.
// Equal quality for every church (희년 principle): every church site uses the full design right
// (CHURCH_DESIGN_PLAN) whatever its subscription; higher plans differ only in features, AI, storage, support.
import { DESIGN_ROLES, DESIGN_LAYOUTS, DESIGN_ENTITLEMENTS, resolveHomepageDesign } from './homepage-design-catalog.js';

export const CHURCH_DESIGN_PLAN = 'S4';
export const CHURCH_DESIGN_FIELD = 'nonprofit';
const two = (n) => String(n).padStart(2, '0');
const mods = (hero, about, news, events, gallery, contact) => ({
  hero: `common-hero-${two(hero)}`, about: `common-about-${two(about)}`, news: `common-news-${two(news)}`,
  events: `common-events-${two(events)}`, gallery: `common-gallery-${two(gallery)}`, contact: `common-contact-${two(contact)}`,
});

// [id, ko, en, summary, index(1-500), palette(0-9), font, density, radius, modules, order]
const T = [
  ['modern', '프리미엄 모던형', 'Premium Modern', '넓은 화보와 절제된 타이포, 예배·소식을 한눈에', 401, 0, 'sans', 'airy', 'soft', mods(2, 1, 10, 29, 13, 9), ['about', 'events', 'news', 'gallery', 'contact']],
  ['classic', '클래식 전통형', 'Classic Heritage', '세리프 서체와 아치형 프레임, 전통 예배당의 품격', 151, 5, 'serif', 'balanced', 'soft', mods(3, 15, 11, 18, 3, 9), ['about', 'news', 'events', 'gallery', 'contact']],
  ['rural', '농어촌 공동체형', 'Rural Community', '따뜻한 흙빛과 큰 글씨, 마을과 함께하는 교회', 213, 7, 'rounded', 'airy', 'round', mods(17, 1, 9, 33, 26, 9), ['events', 'about', 'gallery', 'news', 'contact']],
  ['plant', '개척교회형', 'Church Plant', '작은 공동체의 이야기와 모임 안내를 가장 앞에', 64, 2, 'sans', 'balanced', 'round', mods(9, 23, 9, 16, 21, 9), ['about', 'events', 'contact', 'news', 'gallery']],
  ['nextgen', '다음세대형', 'Next Generation', '선명한 색과 대담한 타이포, 영상과 활동 중심', 268, 1, 'rounded', 'compact', 'round', mods(5, 8, 22, 34, 7, 9), ['gallery', 'events', 'news', 'about', 'contact']],
  ['global', '글로벌 선교형', 'Global Mission', '파노라마 사진과 선교 소식, 다국어 안내', 322, 4, 'sans', 'balanced', 'soft', mods(18, 2, 10, 33, 39, 9), ['news', 'about', 'gallery', 'events', 'contact']],
  ['word', '말씀·영성형', 'Word & Spirit', '여백과 세리프 본문, 말씀과 묵상이 머무는 화면', 12, 9, 'serif', 'airy', 'square', mods(15, 11, 11, 16, 13, 9), ['about', 'news', 'events', 'contact', 'gallery']],
  ['multicultural', '다문화형', 'Multicultural', '여러 언어와 얼굴이 함께 보이는 모자이크 구성', 372, 6, 'rounded', 'balanced', 'round', mods(7, 21, 9, 29, 22, 9), ['about', 'gallery', 'events', 'news', 'contact']],
  ['large', '대형교회형', 'Large Church', '많은 사역과 일정을 정돈하는 정보 중심 구성', 450, 9, 'sans', 'compact', 'square', mods(22, 10, 10, 18, 7, 9), ['news', 'events', 'about', 'gallery', 'contact']],
  ['campus', '다중 캠퍼스형', 'Multi-campus', '캠퍼스별 예배·위치 안내를 앞세운 구성', 488, 4, 'sans', 'compact', 'soft', mods(1, 16, 10, 33, 29, 9), ['contact', 'events', 'about', 'news', 'gallery']],
  ['worship', '예배 중심형', 'Worship-centered', '예배 시간과 실시간 방송을 첫 화면에', 113, 8, 'serif', 'balanced', 'soft', mods(14, 1, 16, 29, 18, 9), ['events', 'news', 'about', 'gallery', 'contact']],
  ['minimal', '미니멀형', 'Minimal', '꼭 필요한 정보만, 가볍고 빠른 화면', 26, 9, 'sans', 'balanced', 'square', mods(11, 11, 11, 16, 9, 9), ['about', 'events', 'contact', 'news', 'gallery']],
];

export const CHURCH_THEMES = Object.freeze(T.map(([id, ko, en, summary, index, theme, font, density, radius, modules, order]) => Object.freeze({
  id, ko, en, summary,
  design: Object.freeze({ field: CHURCH_DESIGN_FIELD, index, theme, font, density, radius, aspect: 'auto', alignment: 'auto', modules: Object.freeze(modules), order: Object.freeze(order) }),
})));

// Mirrors public.homepage_design_save validation for the church design plan, so a preset that passes
// here is accepted by the database. Returns an error code or null.
export function churchDesignError(design) {
  if (!design || typeof design !== 'object') return 'invalid_design';
  if (design.field !== CHURCH_DESIGN_FIELD) return 'invalid_field';
  if (!Number.isInteger(design.index) || design.index < 1 || design.index > DESIGN_ENTITLEMENTS[CHURCH_DESIGN_PLAN].designs) return 'invalid_index';
  for (const [role, id] of Object.entries(design.modules || {})) {
    const m = new RegExp(`^common-${role}-([0-9]{2})$`).exec(String(id));
    if (!DESIGN_ROLES.includes(role) || !m) return 'invalid_module';
    const n = Number(m[1]); if (n < 1 || n > DESIGN_LAYOUTS.length) return 'invalid_module';
  }
  const order = Array.isArray(design.order) ? design.order : [];
  if (order.length > 9 || new Set(order).size !== order.length || order.some((r) => !DESIGN_ROLES.includes(r) || r === 'hero')) return 'invalid_order';
  if (!(Number.isInteger(design.theme) && design.theme >= 0 && design.theme <= 9)) return 'invalid_theme';
  if (!['sans', 'serif', 'rounded'].includes(design.font)) return 'invalid_font';
  if (!['compact', 'balanced', 'airy'].includes(design.density)) return 'invalid_density';
  if (!['auto', '1/1', '4/5', '16/9'].includes(design.aspect)) return 'invalid_aspect';
  if (!['auto', 'start', 'center', 'end'].includes(design.alignment)) return 'invalid_alignment';
  if (!['auto', 'square', 'soft', 'round'].includes(design.radius)) return 'invalid_radius';
  return null;
}

export function churchThemeDesign(themeId) {
  const theme = CHURCH_THEMES.find((t) => t.id === themeId);
  if (!theme) return null;
  return JSON.parse(JSON.stringify(theme.design));
}

// Resolves a church theme through the shared engine exactly as a published church site would render it.
export function resolveChurchTheme(themeId, slug = 'church-preview') {
  const design = churchThemeDesign(themeId);
  if (!design) return null;
  return resolveHomepageDesign({ plan: CHURCH_DESIGN_PLAN, audience: 'community' }, slug, design);
}
