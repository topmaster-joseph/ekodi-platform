// Simulated Cloudflare + public internet for scripts/retire-legacy-pages-address.mjs.
// Scenario from EKODI_MOCK_SCENARIO: managed (ekodi.or.kr zone in account) | unmanaged | blocked.
const scenario = process.env.EKODI_MOCK_SCENARIO || 'managed';
const calls = [];
const state = {
  project: { name: 'ekodicommunity', source: null },
  domains: [{ name: 'ekodi.or.kr', status: 'active' }],
  rules: [{ id: 'r0', ref: 'existing_rule', expression: '(http.host eq "other.ekodi.or.kr")', action: 'redirect', version: '2' }],
  dns: [
    { id: 'd1', name: 'ekodi.or.kr', type: 'CNAME', content: 'ekodicommunity.pages.dev', proxied: true },
    { id: 'd2', name: 'ekodi.or.kr', type: 'MX', content: 'mx.example', proxied: false }
  ]
};
if (scenario === 'blocked') state.dns[0] = { id: 'd1', name: 'ekodi.or.kr', type: 'A', content: '203.0.113.7', proxied: false };
const ok = (result, status = 200) => new Response(JSON.stringify({ success: true, result }), { status, headers: { 'content-type': 'application/json' } });
const notFound = () => new Response(JSON.stringify({ success: false, errors: [{ code: 8000007, message: 'not found' }] }), { status: 404 });
globalThis.setTimeout = ((orig) => (fn, ms, ...a) => orig(fn, Math.min(ms ?? 0, 5), ...a))(globalThis.setTimeout);
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const method = (init.method || 'GET').toUpperCase();
  calls.push(method + ' ' + url.host + url.pathname);
  if (url.host === 'ekodi.kr') return new Response('<title>에코디선교회 · EKODI MISSION</title>', { status: 200 });
  if (url.host === 'ekodicommunity.pages.dev') return state.project ? new Response('old', { status: 200 }) : new Response('gone', { status: 404 });
  if (url.host === 'ekodi.or.kr' || url.host === 'www.ekodi.or.kr') {
    const has = state.rules.some(r => r.expression === `(http.host eq "${url.host}")`);
    return has ? new Response('', { status: 301, headers: { location: 'https://ekodi.kr/mission' } }) : new Response('old', { status: 200 });
  }
  const p = url.pathname.replace('/client/v4', '');
  if (p === '/accounts/acc/pages/projects/ekodicommunity') {
    if (method === 'DELETE') { state.project = null; return ok(null); }
    return state.project ? ok(state.project) : notFound();
  }
  if (p === '/accounts/acc/pages/projects/ekodicommunity/domains') return ok(state.domains);
  if (p.startsWith('/accounts/acc/pages/projects/ekodicommunity/domains/') && method === 'DELETE') { state.domains = []; return ok(null); }
  if (p === '/zones') {
    const name = url.searchParams.get('name');
    return ok(scenario !== 'unmanaged' && name === 'ekodi.or.kr' ? [{ id: 'z1', name, status: 'active' }] : []);
  }
  if (p === '/zones/z1/dns_records' && method === 'GET') return ok(state.dns.filter(r => r.name === url.searchParams.get('name')));
  if (p === '/zones/z1/dns_records' && method === 'POST') { const b = JSON.parse(init.body); state.dns.push({ id: 'n' + state.dns.length, ...b }); return ok(b); }
  if (p.startsWith('/zones/z1/dns_records/') && method === 'DELETE') { state.dns = state.dns.filter(r => r.id !== p.split('/').pop()); return ok(null); }
  if (p === '/zones/z1/rulesets/phases/http_request_dynamic_redirect/entrypoint') {
    if (method === 'PUT') { state.rules = JSON.parse(init.body).rules; return ok({ rules: state.rules }); }
    return ok({ rules: state.rules });
  }
  return new Response(JSON.stringify({ success: false, errors: [{ code: 9999, message: 'unmocked ' + p }] }), { status: 500 });
};
process.on('exit', () => {
  process.stdout.write('\nMOCK_CALLS ' + JSON.stringify(calls) + '\nMOCK_STATE ' + JSON.stringify(state) + '\n');
});
