// EKODI GONGBANG public surface, mounted on the shared Experience runtime at
// ekodi.kr/gongbang (preservePrefix). Read-only: no writes, no charges (payment is a staff-issued EKODIPAY link).
import { GONGBANG_META, GONGBANG_MODULES, getGongbangCatalog, estimateGongbang, quoteGongbang } from './gongbang-catalog.js';

export const GONGBANG_PREFIX = '/gongbang';
const PAGE_PATHS = new Set(['/', '/order', '/flow', '/my', '/join', ...GONGBANG_MODULES.map((m) => '/' + m.id)]);
const STATIC_FILES = new Set(['/styles.css', '/app.js', '/member.js']);
// Phase 2: the page talks to the RLS-scoped Supabase project with the member's own session.
export const GONGBANG_DATA_ORIGIN = 'https://renzehysxirjilvdxacv.supabase.co';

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
    modules:GONGBANG_MODULES.length, shell:'v2',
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
