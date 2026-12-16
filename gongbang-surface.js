// EKODI GONGBANG public surface, mounted on the shared Experience runtime at
// ekodi.kr/gongbang (preservePrefix). Read-only: no writes, no charges (payment is a staff-issued EKODIPAY link).
import { GONGBANG_META, GONGBANG_MODULES, getGongbangCatalog, estimateGongbang, quoteGongbang } from './gongbang-catalog.js';
import { generateEkodiImage } from './ekodi-image-generation.js';

export const GONGBANG_PREFIX = '/gongbang';
const PAGE_PATHS = new Set(['/', '/order', '/flow', '/my', '/join', ...GONGBANG_MODULES.map((m) => '/' + m.id)]);
const STATIC_FILES = new Set(['/styles.css', '/app.js', '/member.js']);
// Phase 2: the page talks to the RLS-scoped Supabase project with the member's own session.
export const GONGBANG_DATA_ORIGIN = 'https://renzehysxirjilvdxacv.supabase.co';
// Public (publishable) key, same one the page already ships in member.js.
const GONGBANG_PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const AI_IMAGE_PROMPT_MAX = 400;
// Owner-approved 2026-12-12 (#11160): AI 창작공방 design drafts for signed-in members.
// Workers AI (open-weights FLUX.1-schnell, EKODI account free neurons) only; the paid
// Vercel fallback stays off unless explicitly enabled with a delegated budget.
async function verifiedMember(request, fetchImpl){
  const auth = request.headers.get('authorization') || '';
  if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth)) return null;
  try{
    const r = await fetchImpl(`${GONGBANG_DATA_ORIGIN}/auth/v1/user`, { headers:{ apikey:GONGBANG_PUBLISHABLE_KEY, authorization:auth, accept:'application/json' }, cache:'no-store' });
    if(!r.ok) return null;
    const u = await r.json();
    if(!u?.id || !(u.email_confirmed_at || u.confirmed_at)) return null;
    return { id:String(u.id) };
  }catch{ return null; }
}
export async function handleAiImage(request, env, { json, fetchImpl = globalThis.fetch, waitUntil } = {}){
  if(request.method.toUpperCase() !== 'POST') return json({ ok:false, error:'method_not_allowed' }, 405);
  if(!env?.AI?.run) return json({ ok:false, error:'ai_image_not_enabled', message:'AI 시안 생성이 아직 연결되지 않았습니다.' }, 503);
  const member = await verifiedMember(request, fetchImpl);
  if(!member) return json({ ok:false, error:'login_required', message:'AI 시안은 로그인한 에코디 회원만 만들 수 있습니다.' }, 401);
  if(env.GONGBANG_AI_IMAGE_LIMITER?.limit){
    const { success } = await env.GONGBANG_AI_IMAGE_LIMITER.limit({ key:`gongbang-ai:${member.id}` });
    if(!success) return json({ ok:false, error:'rate_limited', message:'잠시 후 다시 시도해 주세요. (1분에 3장까지)' }, 429);
  }
  let body = {};
  try{ body = await request.json(); }catch{}
  const idea = String(body?.prompt || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, AI_IMAGE_PROMPT_MAX);
  if(idea.length < 2) return json({ ok:false, error:'prompt_required', message:'만들고 싶은 것을 적어 주세요.' }, 400);
  const prompt = `Product design concept photo for a handmade maker workshop: ${idea}. Clean studio lighting, realistic materials, no text, no logos, no watermark, no real people's faces.`;
  const result = await generateEkodiImage(env, { prompt, module:'gongbang-ai' }, { fetchImpl, waitUntil });
  if(!result.ok) return json({ ok:false, error:'generation_failed', message:'지금은 시안을 만들 수 없습니다. 잠시 후 다시 시도해 주세요.' }, 503);
  return new Response(result.bytes, { status:200, headers:{
    'content-type':result.contentType, 'cache-control':'no-store', 'x-content-type-options':'nosniff',
    'x-ekodi-ai-generated':'true', 'x-ekodi-ai-provider':result.provider, 'x-ekodi-ai-confirmed':'false' } });
}

function allowDataOrigin(response){
  const headers = new Headers(response.headers);
  const csp = headers.get('content-security-policy');
  if(csp && !csp.includes(GONGBANG_DATA_ORIGIN)){
    headers.set('content-security-policy', csp.replace(/connect-src ([^;]*)/, (m, v) => `connect-src ${v} ${GONGBANG_DATA_ORIGIN}`));
  }
  return new Response(response.body, { status:response.status, statusText:response.statusText, headers });
}

export function isGongbangPath(pathname){
  return pathname === GONGBANG_PREFIX || pathname.startsWith(GONGBANG_PREFIX + '/');
}

export function gongbangHealth(){
  return {
    ok:true, service:'ekodi-gongbang', publicName:GONGBANG_META.publicName,
    canonical:GONGBANG_META.canonicalOrigin, phase:GONGBANG_META.phase,
    boundary:'experience-shared-runtime', dataPolicy:GONGBANG_META.dataPolicy,
    sideEffects:'none', intake:GONGBANG_META.intake, payments:GONGBANG_META.payments,
    modules:GONGBANG_MODULES.length, shell:'v2', aiImage:'members-only-workers-ai',
  };
}

// helpers: { json, htmlAsset, staticAsset, withHeaders, PUBLIC_CACHE }
export async function handleGongbang(request, env, helpers){
  const { json, htmlAsset, staticAsset, withHeaders, PUBLIC_CACHE } = helpers;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  if(url.pathname === GONGBANG_PREFIX) return withHeaders(new Response(null, { status:308, headers:{ location:'/gongbang/' + url.search } }), 'no-store');
  const sub = url.pathname.slice(GONGBANG_PREFIX.length).replace(/\/+$/, '') || '/';

  // Honest intake: nothing is stored server-side and no receipt is invented.
  if(sub === '/api/requests'){
    return json({ ok:false, error:'intake_not_enabled', confirmed:false,
      message:'이 주소로는 접수하지 않습니다. 로그인한 회원은 제작 계획 화면(/gongbang/order/)에서 의뢰를 접수할 수 있습니다.',
      messageEn:'This address does not accept requests. Signed-in members submit from the plan screen (/gongbang/order/).' }, 503);
  }
  if(sub === '/api/ai-image') return handleAiImage(request, env, { json, waitUntil:helpers.waitUntil });
  if(method !== 'GET' && method !== 'HEAD') return json({ error:'read_only_public_surface' }, 405);
  if(sub === '/health') return json(gongbangHealth(), 200, PUBLIC_CACHE);
  if(sub === '/api/catalog') return json(getGongbangCatalog(), 200, PUBLIC_CACHE);
  if(sub === '/api/estimate'){
    const p = url.searchParams;
    const result = estimateGongbang({ module:p.get('module'), quantity:p.get('quantity'), level:p.get('level') || 'standard' });
    return json(result, result.ok ? 200 : 400, 'no-store');
  }
  if(sub === '/api/quote'){
    const p = url.searchParams;
    const result = quoteGongbang({ item:p.get('item'), quantity:p.get('quantity'), design:p.get('design') });
    return json(result, result.ok ? 200 : 400, 'no-store');
  }
  // Site admin entry (site-AI hub links /gongbang/admin/services): the Gongbang staff desk lives in /gongbang/my/.
  if(sub === '/admin' || sub.startsWith('/admin/') || sub === '/manage' || sub.startsWith('/manage/')){
    return withHeaders(new Response(null, { status:307, headers:{ location:'/gongbang/my/' } }), 'no-store');
  }
  if(STATIC_FILES.has(sub) || /^\/img\/[a-z]{2,12}\.webp$/.test(sub)) return staticAsset(env, request, '/gongbang' + sub);
  if(PAGE_PATHS.has(sub)) return allowDataOrigin(await htmlAsset(env, request, '/gongbang/', 'gongbang'));
  return json({ error:'not_found', service:'ekodi-gongbang' }, 404, PUBLIC_CACHE);
}
