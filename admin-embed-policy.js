// ADMIN-MODULE-WORKBENCH-001: 최고관리자 「공통모듈 AI」 탭이 기존 화면을 그 자리에서 여는 데 쓰는 삽입 허용.
// 아래 화면만, ?embed=admin 이 붙었을 때만, ekodi.kr 자기 자신 안에서만(frame-ancestors 'self') 삽입할 수 있다.
// 로그인·권한 확인은 바꾸지 않는다. 다른 주소와 다른 사이트에서의 삽입은 지금처럼 막힌다.
const EMBED_PATHS = Object.freeze(['/mail/contacts', '/my/contacts', '/live/admin', '/ai/interpreter', '/guro/manage', '/mission/mission-trip', '/stats', '/trend', '/experience', '/church/board', '/mission/board', '/funding/admin', '/homepage/admin']);
export function adminEmbedAllowed(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return false;
  const url = new URL(request.url);
  if (url.hostname !== 'ekodi.kr' || url.searchParams.get('embed') !== 'admin') return false;
  const path = url.pathname.replace(/\/+$/, '');
  return EMBED_PATHS.includes(path) || /^\/admin\/[a-z]+\/[a-z0-9-]+$/.test(path);
}
export function allowSameOriginFrame(response) {
  // 권한 안내 화면(401·403)도 빈칸 대신 그대로 보이게 한다. 이동 응답(3xx)은 건드리지 않는다.
  if (!response || (response.status >= 300 && response.status < 400) || !/text\/html|application\/json/i.test(response.headers.get('content-type') || '')) return response;
  const next = new Response(response.body, response);
  const csp = next.headers.get('content-security-policy') || '';
  next.headers.set('content-security-policy', /frame-ancestors/i.test(csp) ? csp.replace(/frame-ancestors[^;,]*/gi, "frame-ancestors 'self'") : [csp, "frame-ancestors 'self'"].filter(Boolean).join('; '));
  next.headers.set('x-frame-options', 'SAMEORIGIN');
  next.headers.set('cache-control', 'no-store');
  return next;
}
export function withAdminEmbed(entry) {
  return { ...entry, async fetch(request, env, ctx) {
    const response = await entry.fetch(request, env, ctx);
    return adminEmbedAllowed(request) ? allowSameOriginFrame(response) : response;
  } };
}
