// 청계면상인회 마이페이지 「내 가게」(2026-12-23 회장 지시): 로그인한 사람의 가게와
// 가게 AI(EKODIBIZ 마케팅 AI) 구독 상품에 맞춘 서비스 안내를 한 번에 돌려준다. 읽기 전용.
//   GET {BASE}/cgma-my-store
// 가게 목록: Supabase current_site_workspaces(p_site_key='marketing') — 본인 계정에 연결된 점포만.
// 구독: D1 service_subscriptions(subject_type='store', site='marketing') — 결제·구독 정본, 여기서는 바꾸지 않는다.
// 전용 공간: D1 marketing_store_workspaces — 있으면 주소만 보여준다.
export const CGMA_MY_STORE_PATH = '/cgma-my-store';
export const MARKETING_AI_URL = 'https://ekodi.kr/ekodibiz/marketing-ai';
// 요금제 이름·요약은 membership-billing.js MARKETING_PLANS 와 같은 문구를 쓴다.
export const STORE_AI_PLANS = Object.freeze([
  Object.freeze({ id:'free', label:'FREE', summary:'직접 만들어 보고 판단', rank:0 }),
  Object.freeze({ id:'basic', label:'BASIC', summary:'기본 이용', rank:0 }),
  Object.freeze({ id:'flex', label:'FLEX', summary:'월 기본료 없이 필요한 기능만 종량제', rank:1 }),
  Object.freeze({ id:'plus', label:'PLUS', summary:'매주 꾸준히 예약 운영', rank:2 }),
  Object.freeze({ id:'pro', label:'PRO', summary:'다채널 반복 운영과 분석', rank:3 }),
  Object.freeze({ id:'auto', label:'AUTO', summary:'승인 규칙 안에서 상시 자동화', rank:4 }),
  Object.freeze({ id:'enterprise', label:'ENTERPRISE', summary:'맞춤 운영', rank:5 }),
]);
// 서비스 → 필요한 최소 요금제(marketing-store-workspace.js: 전용 공간 PLUS 이상, 연결 도메인 PRO 이상).
export const STORE_AI_SERVICES = Object.freeze([
  Object.freeze({ key:'draft', label:'가게 소식·홍보글 AI 초안 만들기', min:'free' }),
  Object.freeze({ key:'metered', label:'필요한 기능만 골라 쓰기(종량제)', min:'flex' }),
  Object.freeze({ key:'schedule', label:'매주 예약 게시 운영', min:'plus' }),
  Object.freeze({ key:'workspace', label:'가게 전용 AI 홈페이지 공간', min:'plus' }),
  Object.freeze({ key:'multichannel', label:'여러 채널 반복 운영과 성과 분석', min:'pro' }),
  Object.freeze({ key:'domain', label:'가게 자체 도메인 연결', min:'pro' }),
  Object.freeze({ key:'automation', label:'승인 규칙 안에서 상시 자동 운영', min:'auto' }),
]);
// 무료 버전은 상인회 정회원 누구나 대상이지만 지금은 아래 시범 가게만 연다(2026-12-29 회장 지시). 나머지는 화면에 「준비 중」.
// 유료 상품을 이용 중인 가게는 목록과 관계없이 계속 연다.
export const STORE_AI_PILOT = new Set([
  'c7836cd8-52f8-46f8-8ffd-bb8d6283b5f0', // 에코디비즈
  'ba050000-c8a3-4c79-8e91-e74ac5da44cb', // BBQ 무안청계점
  '6b1b6ae0-8641-4ee1-8e6a-7cb6019fab27', // 피자마루 목포대점(매장 운영)
  'cdbb1481-aaec-427b-bac2-14e624091744', // 피자마루 목포대점(상가명부)
]);
const PLAN = new Map(STORE_AI_PLANS.map(p => [p.id, p]));
const rankOf = id => PLAN.get(id)?.rank ?? 0;

// 구독이 '이용 중'(active)일 때만 그 요금제 혜택을 연다. 해지·연체 등은 기본(무료) 기준으로 보여준다.
// 본인 계정에 연결된 점포 행만(workspace_key='store:<id>'). 같은 점포가 여러 줄이면 하나로.
// 회원상태(cgma-member-status)의 최고관리자 정회원 수 판정도 같은 기준으로 「내 가게 연결」을 본다.
export function ownStoreRows(rows) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : []).filter(row => {
    const id = String(row?.store_id || '').toLowerCase();
    if (!/^[0-9a-f-]{8,64}$/.test(id) || String(row?.workspace_key || '') !== `store:${id}` || seen.has(id)) return false;
    seen.add(id); return true;
  }).slice(0, 10);
}
export function storeAiView(store, subscription, workspace) {
  const base = String(store.plan || '').toLowerCase() === 'basic' ? 'basic' : 'free';
  const subPlan = String(subscription?.plan_id || '').toLowerCase();
  const status = String(subscription?.status || '').toLowerCase();
  const active = status === 'active' && PLAN.has(subPlan);
  const planId = active ? subPlan : base;
  const plan = PLAN.get(planId) || PLAN.get('free');
  const services = STORE_AI_SERVICES.map(s => ({ key:s.key, label:s.label, included:rankOf(planId) >= rankOf(s.min), requiredPlan:PLAN.get(s.min).label }));
  const next = STORE_AI_PLANS.find(p => p.rank === rankOf(planId) + 1 && p.id !== 'basic') || null;
  return {
    id:String(store.store_id || ''), name:String(store.store_name || store.workspace_name || '내 가게'), role:String(store.role || ''),
    plan:{ id:plan.id, label:plan.label, summary:plan.summary, status:active ? 'active' : (status || 'none'), periodEnd:active ? String(subscription?.current_period_end || '') : '', cancelAtPeriodEnd:active && Boolean(Number(subscription?.cancel_at_period_end || 0)) },
    open:active || STORE_AI_PILOT.has(String(store.store_id || '').toLowerCase()),
    services, next:next ? { id:next.id, label:next.label, summary:next.summary } : null,
    workspaceUrl:workspace?.status === 'active' && workspace?.canonical_domain ? `https://${workspace.canonical_domain}${workspace.landing_path && workspace.landing_path !== '/' ? workspace.landing_path : ''}` : '',
    serviceUrl:MARKETING_AI_URL,
  };
}

export async function handleCgmaMyStore(request, env, deps) {
  const url = new URL(request.url);
  if (url.pathname !== `${deps.base}${CGMA_MY_STORE_PATH}`) return null;
  const reply = (data, status = 200) => { const response = deps.json(data, status); response.headers.set('cache-control', 'no-store'); return response; };
  if (request.method !== 'GET') return reply({ error:'지원하지 않는 요청입니다.', code:'CGMA_MY_STORE_METHOD' }, 405);
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.split('.').length !== 3) return reply({ error:'로그인이 필요합니다.', code:'CGMA_MY_STORE_LOGIN_REQUIRED' }, 401);
  let user, rows;
  try {
    [user, rows] = await Promise.all([
      deps.supabaseJson('/auth/v1/user', token, env),
      deps.supabaseJson('/rest/v1/rpc/current_site_workspaces', token, env, { method:'POST', body:JSON.stringify({ p_site_key:'marketing' }) }),
    ]);
  } catch (error) {
    if ([401, 403].includes(Number(error?.status))) return reply({ error:'로그인이 만료되었습니다.', code:'CGMA_MY_STORE_AUTH_EXPIRED' }, 401);
    console.error('CGMA my store lookup failed', error?.message || error);
    return reply({ error:'가게 정보를 확인할 수 없습니다.', code:'CGMA_MY_STORE_UNAVAILABLE' }, 503);
  }
  if (!user?.id) return reply({ error:'로그인이 필요합니다.', code:'CGMA_MY_STORE_LOGIN_REQUIRED' }, 401);
  const stores = ownStoreRows(rows);
  const items = [];
  for (const store of stores) {
    const id = String(store.store_id).toLowerCase();
    const [subscription, workspace] = env.DB ? await Promise.all([
      env.DB.prepare(`SELECT plan_id,status,current_period_end,cancel_at_period_end FROM service_subscriptions WHERE subject_type='store' AND subject_key=? AND site='marketing'`).bind(id).first().catch(() => null),
      env.DB.prepare(`SELECT canonical_domain,landing_path,status FROM marketing_store_workspaces WHERE store_id=?`).bind(id).first().catch(() => null),
    ]) : [null, null];
    items.push(storeAiView({ ...store, store_id:id }, subscription, workspace));
  }
  return reply({ ok:true, stores:items, plans:STORE_AI_PLANS.filter(p => p.id !== 'basic').map(({ id, label, summary }) => ({ id, label, summary })), serviceUrl:MARKETING_AI_URL });
}
