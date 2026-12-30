// 홈페이지 구독 사이트의 맞춤 실사 연출 사진 (2026-12-09 최고관리자 지시: 실사 이미지 수준의 가성비 맞춤형 홈페이지).
// - 고객이 사진을 올리기 전까지 분야·사이트별로 다른 실사풍 사진을 Workers AI(flux-1-schnell, 무료 뉴런 한도)로 만든다.
// - flux-1-schnell은 seed 입력을 받지 않는다(2026-12-25 운영 실측 5006 오류). 사이트마다 장면 조합을 다르게 고르고,
//   만든 사진은 엣지 캐시에 1년 보관해 다시 만들지 않는다.
// - 공개된 사이트만, 정해진 3자리(hero·g1·g2)만 만든다. 실패하면 깨진 이미지 대신 차분한 그라데이션을 돌려준다.
// - 화면에는 "AI로 만든 연출 사진 · 실제 사진으로 바꿀 수 있음"을 밝힌다. 고객 이름·문구는 프롬프트에 넣지 않는다.
import { runWorkersAi } from './ekodi-workers-ai.js';
import { designSeed, resolveHomepageDesign } from './homepage-design-catalog.js';

export const HOMEPAGE_PHOTO_MODEL = '@cf/black-forest-labs/flux-1-schnell';
export const HOMEPAGE_PHOTO_ROLES = Object.freeze(['hero', 'g1', 'g2']);
export const HOMEPAGE_PHOTO_VERSION = 'v1';
export const HOMEPAGE_PHOTO_NOTE = '사진은 AI로 만든 연출 이미지입니다. 실제 사진으로 바꿀 수 있습니다.';

const STYLE = 'photorealistic editorial photograph, natural light, true-to-life colors, shot on a 35mm full-frame camera, shallow depth of field, high detail, no text, no letters, no logos, no watermark, no visible faces';

// 분야별 실제 장면 6가지. 사이트마다 seed로 3장을 고른다(같은 분야라도 사이트마다 다른 조합).
export const HOMEPAGE_PHOTO_SCENES = Object.freeze({
  personal: ['a calm home studio desk with notebooks, a laptop and morning window light', 'hands sketching ideas in a notebook beside a cup of tea', 'a small bookshelf corner with plants and warm lamp light', 'a workshop table with neatly arranged tools and materials', 'a quiet seminar room ready for a talk, chairs facing a screen', 'a portfolio laid out on a wooden table with printed photos'],
  franchise: ['a bright modern neighborhood shop counter in Korea, clean and welcoming', 'a storefront at dusk on a Korean street with warm interior light', 'a tidy dining area with wooden tables ready for guests', 'takeout bags and a pickup counter in a clean store', 'a street corner shop entrance with parking space in a small Korean town', 'staff hands preparing an order at a stainless steel counter'],
  brand: ['a curated product display on oak shelves in a small boutique', 'materials and samples arranged on a linen-covered workbench', 'a minimalist shop interior with soft daylight and plants', 'packaging being wrapped by hands on a wooden counter', 'a close-up of handcrafted goods with natural textures', 'a showroom corner with a sofa and product samples'],
  food: ['a cozy Korean neighborhood restaurant interior at golden hour, wooden tables', 'a table of Korean side dishes and a steaming stew in earthenware', 'fresh vegetables and ingredients on a kitchen prep counter', 'a chef plating a dish in a clean open kitchen, hands only', 'crispy fried chicken served on a tray with pickled radish', 'a warm cafe counter with coffee cups and pastries'],
  build: ['a finished modern living room interior with wood floors and large windows', 'an architect desk with floor plans, scale ruler and material samples', 'a construction site with timber framing in soft morning light', 'a renovated kitchen with stone countertop and pendant lights', 'tile and wood flooring samples arranged on a table', 'a Korean house exterior with clean lines and a small garden'],
  service: ['a bright classroom with desks and a whiteboard ready for a lesson', 'a consultation room with two chairs and a small table, calm tones', 'hands working on a laptop during an online lesson', 'a training workshop space with chairs in a circle', 'learning materials and notebooks stacked neatly on a desk', 'a reception desk in a clean small office'],
  farm: ['green rice paddies in rural Korea at sunrise', 'freshly harvested vegetables in wooden crates', 'a greenhouse with rows of strawberries', 'hands holding fresh produce over soil', 'a farm stand with seasonal fruit and baskets', 'a countryside field with mountains in the distance in Jeollanam-do'],
  nonprofit: ['a warm small church sanctuary with wooden pews and soft window light', 'a community gathering table set with simple food and cups, people seen from behind', 'volunteers hands packing donation boxes', 'a quiet prayer room with a cross and candle light', 'a community hall prepared for a meeting with chairs in rows', 'an open Bible and notebook on a wooden table in morning light'],
  institution: ['a modern public building lobby with natural light', 'a school library with long tables and bookshelves', 'a lecture hall with empty seats facing the stage', 'a meeting room with a long table and chairs', 'a campus walkway lined with trees in autumn', 'a clean information desk in a public office'],
  organization: ['a conference room table with documents and coffee', 'a local association office with a notice board and chairs', 'a small Korean town main street with shops in daylight', 'a booth setup for a community fair, without people', 'a workshop session room with name cards on tables', 'a waterfront promenade in a Korean coastal town'],
  event: ['an outdoor festival venue with string lights at dusk', 'a stage with soft lighting and empty chairs before an event', 'a reception table with name tags and flowers', 'a concert hall interior with warm stage lights', 'a community market with tents and lanterns', 'a banquet hall set with round tables and white cloths'],
});


// 2026-12-30 소유자 지시: "기본 구독홈페이지의 메인은 모두 각각의 교회가 있는 지역의 경관을 배경으로 한 교회이미지로 모두 다르게".
// 교회 홈페이지의 대표 사진은 주소(없으면 시찰)에서 지역 풍경을 고르고, 교회 모양·시간·계절·구도를 사이트마다 다르게 조합한다.
// 실존 건물·명소 이름은 프롬프트에 넣지 않는다(실제 교회 사진처럼 보이게 오해시키지 않기 위해). 사진에는 'AI 연출' 표시가 붙는다.
const CHURCH_REGIONS = Object.freeze([
  { id: 'sinan', match: /신안/, scenes: ['a small island village by the sea in southwestern Korea with salt pans and low green hills', 'wide tidal mudflats with a long sea bridge to an island in the distance', 'green island hills above a calm bay with small fishing boats', 'a quiet coastal road winding between islands of the Yellow Sea'] },
  { id: 'mokpo', match: /목포/, scenes: ['a Korean harbor city with a rocky granite hill rising behind low-rise houses', 'a hillside neighborhood overlooking a harbor with ferries and islands', 'a wide estuary with a long bridge and a riverside park in a Korean port city', 'a seaside promenade in a Korean port city with islands offshore'] },
  { id: 'muan', match: /무안/, scenes: ['red-soil onion fields and gentle hills in rural southwestern Korea', 'a large lotus pond in summer bloom beside a farming village', 'tidal flats on a rural coast with low hills and a small village', 'golden rice paddies and a farming village under wide skies'] },
  { id: 'hampyeong', match: /함평/, scenes: ['terraced rice paddies with low forested mountains in Jeollanam-do', 'a rural Korean village with persimmon trees and stone walls', 'rolling green fields along a clear stream in the countryside', 'a quiet farm road lined with trees leading to a village'] },
  { id: 'jeonnam', match: /./, scenes: ['a peaceful countryside village in Jeollanam-do with low mountains', 'farmland and a small village under a wide sky in southwestern Korea', 'a coastal village in southwestern Korea with a calm sea', 'a valley with rice fields and forested hills in rural Korea'] },
]);
const CHURCH_STYLES = Object.freeze(['a small white Korean Protestant church with a slender steeple and a simple cross', 'a modest red-brick Korean country church with a bell tower and a cross', 'a simple modern Korean church building with a tall cross tower', 'a small Korean village church with a pitched roof and a white cross on top']);
const CHURCH_TIMES = Object.freeze(['in soft morning light', 'under a clear blue midday sky', 'at golden hour before sunset', 'in gentle overcast light after rain', 'at blue hour with warm lights in the windows']);
const CHURCH_SEASONS = Object.freeze(['in spring with fresh green leaves', 'in early summer', 'in autumn colors', 'on a crisp late-autumn day', 'in early spring with blossoms']);
const CHURCH_VIEWS = Object.freeze(['wide establishing shot from a low hill', 'eye-level view from a country lane', 'elevated view showing the landscape around the church']);

export function isChurchSite(site = {}) {
  return site?.audience === 'church' || /(교회|church)\s*$/i.test(String(site?.display_name || site?.name || '').trim());
}

export function churchRegion(address = '', district = '') {
  const text = `${address || ''} ${district || ''}`;
  return CHURCH_REGIONS.find((r) => r.id !== 'jeonnam' && r.match.test(text)) || CHURCH_REGIONS[CHURCH_REGIONS.length - 1];
}

export function churchLandscapePrompt({ key = '', address = '', district = '' } = {}) {
  const region = churchRegion(address, district);
  const seed = designSeed(`${String(key).toLowerCase()}|church-landscape|v1`);
  const pick = (list, salt) => list[(seed + salt) % list.length];
  return `${pick(CHURCH_STYLES, 0)} standing in ${pick(region.scenes, 3)}, ${pick(CHURCH_SEASONS, 7)}, ${pick(CHURCH_TIMES, 11)}, ${pick(CHURCH_VIEWS, 17)}, the church is small in the frame and the regional landscape fills the scene, ${STYLE}`;
}

export const CHURCH_HERO_KEY = 'landscape1';

export function homepagePhotoPath(slug, role) {
  return `/${String(slug).toLowerCase()}/photo/${role}`;
}

export function homepagePhotoPlan(site = {}, slug = '', fieldId = 'brand') {
  const scenes = HOMEPAGE_PHOTO_SCENES[fieldId] || HOMEPAGE_PHOTO_SCENES.brand;
  const seed = designSeed(`${String(slug).toLowerCase()}|photo|${fieldId}|${HOMEPAGE_PHOTO_VERSION}`);
  const picks = [];
  for (let i = 0; picks.length < HOMEPAGE_PHOTO_ROLES.length && i < scenes.length * 2; i += 1) {
    const idx = (seed + i * 7) % scenes.length;
    if (!picks.includes(idx)) picks.push(idx);
  }
  const church = isChurchSite(site);
  return Object.freeze(Object.fromEntries(HOMEPAGE_PHOTO_ROLES.map((role, i) => [role, Object.freeze({
    role,
    prompt: church && role === 'hero' ? churchLandscapePrompt({ key: slug, address: site.address }) : `${scenes[picks[i]]}, ${STYLE}`,
    seed: (seed + i * 104729) % 2147483647,
  })])));
}

const FALLBACK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9efe9"/><stop offset="1" stop-color="#c9d8cf"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/></svg>';

function fallback(reason = 'unknown') {
  // 원인 코드만 헤더로 남긴다(비밀·고객 정보 없음). 운영 점검·자가 진단용.
  const code = String(reason).replace(/[^a-zA-Z0-9_.:-]+/g, '-').slice(0, 80);
  return new Response(FALLBACK_SVG, { status: 200, headers: { 'content-type': 'image/svg+xml', 'cache-control': 'no-store', 'x-ekodi-route': 'space-homepage-photo-fallback', 'x-ekodi-photo-reason': code, 'x-content-type-options': 'nosniff' } });
}

function base64Bytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function homepagePhotosEnabled(env) {
  return String(env?.HOMEPAGE_AI_PHOTOS || '').toLowerCase() === 'on' && Boolean(env?.AI?.run);
}

// GET /hp-xxxxxxxx/photo/{hero|g1|g2}
export async function serveHomepagePhoto(request, env, slug, role, { fetchSite, cache = globalThis.caches?.default, waitUntil } = {}) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method Not Allowed', { status: 405 });
  if (!HOMEPAGE_PHOTO_ROLES.includes(role)) return new Response('Not Found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const k = new URL(request.url).searchParams.get('k') === CHURCH_HERO_KEY && role === 'hero' ? `&k=${CHURCH_HERO_KEY}` : '';
  const cacheKey = new Request(`https://ekodi.kr${homepagePhotoPath(slug, role)}?v=${HOMEPAGE_PHOTO_VERSION}${k}`);
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => null);
    if (hit) return hit;
  }
  if (!homepagePhotosEnabled(env)) return fallback(env?.AI?.run ? 'disabled' : 'no-ai-binding');
  const site = fetchSite ? await fetchSite(slug, env) : null;
  if (!site?.published) return new Response('Not Found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const plan = homepagePhotoPlan(site, slug, resolveHomepageDesign(site, slug).field.id)[role];
  let bytes;
  try {
    const out = await runWorkersAi(env, HOMEPAGE_PHOTO_MODEL, { prompt: plan.prompt, steps: 8 }, { capability: 'marketing', module: 'homepage-photo', waitUntil });
    bytes = base64Bytes(out?.image);
    if (bytes.length < 1000) throw new Error(`empty_image_${typeof out}_${Object.keys(out || {}).join('.')}`);
  } catch (error) {
    return fallback(`ai:${error?.message || error}`);
  }
  const response = new Response(request.method === 'HEAD' ? null : bytes, {
    status: 200,
    headers: {
      'content-type': 'image/jpeg',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-ekodi-route': 'space-homepage-photo',
      'x-ekodi-ai-generated': 'true',
      'x-content-type-options': 'nosniff',
    },
  });
  if (cache && request.method === 'GET') {
    const stored = cache.put(cacheKey, response.clone()).catch(() => {});
    if (waitUntil) waitUntil(stored); else await stored;
  }
  return response;
}
