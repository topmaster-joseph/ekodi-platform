// 2026-12-30 소유자 지시: 사전 구축 교회 홈페이지(비공개 미리보기)의 메인을 교회가 있는 지역 경관을 배경으로 한
// 교회 이미지로, 교회마다 다르게. ekodi.kr/churches/preview/<ch-slug>/hero?t=<token>
// - 미리보기 링크와 같은 토큰으로만 열린다(church_service_preview가 확인). 토큰이 없거나 만료되면 404.
// - 사진은 교회(slug)마다 한 번 만들고 캐시한다. 캐시 키에 토큰은 넣지 않는다.
// - 주소는 지역 풍경을 고르는 데만 쓰고, 프롬프트에 교회 이름·주소 원문은 넣지 않는다.
import { runWorkersAi } from './ekodi-workers-ai.js';
import { HOMEPAGE_PHOTO_MODEL, churchLandscapePrompt, homepagePhotosEnabled } from './homepage-photo.js';

export const CHURCH_PREVIEW_HERO_ROUTE = /^\/churches\/preview\/(ch-[abcdefghijkmnpqrstuvwxyz23456789]{10})\/hero$/;
export const CHURCH_PREVIEW_HERO_VERSION = 'v1';
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const TOKEN = /^[0-9a-f]{64}$/;
const PRIVATE = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow, noimageindex', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' };

const FALLBACK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f5d50"/><stop offset="1" stop-color="#1e2a26"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/></svg>';
const notFound = () => new Response('Not Found', { status: 404, headers: { ...PRIVATE, 'x-ekodi-route': 'churches-preview-hero' } });
function fallback(reason) {
  const code = String(reason || 'unknown').replace(/[^a-zA-Z0-9_.:-]+/g, '-').slice(0, 80);
  return new Response(FALLBACK_SVG, { status: 200, headers: { ...PRIVATE, 'content-type': 'image/svg+xml', 'x-ekodi-route': 'churches-preview-hero-fallback', 'x-ekodi-photo-reason': code } });
}
function bytesOf(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export async function serveChurchPreviewHero(request, env, slug, { fetchImpl = fetch, cache = globalThis.caches?.default, waitUntil } = {}) {
  if (!['GET', 'HEAD'].includes(request.method)) return notFound();
  const token = new URL(request.url).searchParams.get('t') || '';
  if (!TOKEN.test(token)) return notFound();
  let church = null;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/church_service_preview`, {
      method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ p_slug: slug, p_token: token }),
    });
    if (r.ok) church = await r.json().catch(() => null);
  } catch { church = null; }
  if (!church || typeof church !== 'object' || !church.name) return notFound();
  const cacheKey = new Request(`https://ekodi.kr/__church-preview-hero/${slug}?v=${CHURCH_PREVIEW_HERO_VERSION}`);
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => null);
    if (hit) { const out = new Response(request.method === 'HEAD' ? null : hit.body, hit); for (const [k, v] of Object.entries(PRIVATE)) out.headers.set(k, v); return out; }
  }
  if (!homepagePhotosEnabled(env)) return fallback(env?.AI?.run ? 'disabled' : 'no-ai-binding');
  let bytes;
  try {
    const prompt = churchLandscapePrompt({ key: slug, address: church.address, district: church.district });
    const out = await runWorkersAi(env, HOMEPAGE_PHOTO_MODEL, { prompt, steps: 8 }, { capability: 'marketing', module: 'church-preview-hero', waitUntil });
    bytes = bytesOf(out?.image);
    if (bytes.length < 1000) throw new Error('empty_image');
  } catch (error) {
    return fallback(`ai:${error?.message || error}`);
  }
  const headers = { 'content-type': 'image/jpeg', 'x-ekodi-route': 'churches-preview-hero', 'x-ekodi-ai-generated': 'true' };
  if (cache) {
    // 캐시에는 오래 두되, 바깥으로 나가는 응답은 private/no-store로 보낸다.
    const stored = cache.put(cacheKey, new Response(bytes, { headers: { ...headers, 'cache-control': 'public, max-age=31536000, immutable' } })).catch(() => {});
    if (waitUntil) waitUntil(stored); else await stored;
  }
  return new Response(request.method === 'HEAD' ? null : bytes, { status: 200, headers: { ...headers, ...PRIVATE } });
}
