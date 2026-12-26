// EKODIBIZ AI purchase-agency intake and payment contract.
// Customer prices are never accepted from browser input; live charging fails closed.
import { readiness, activeProfileId, merchantKeys, confirmPayment } from './ekodipay-core.js';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const MAX_BODY = 8192;
const MAX_FEE = 5000000;
const MAX_SUPPLIER = 10000000;
// Customer chooses an integer month term; bounded to protect persistence and API responses.
const MAX_MONTHS = 120;
const ALLOWED = new Set(['individual', 'institution']);

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}
function fault(code, status = 400) { return reply({ ok: false, error: code }, status); }
function text(v, limit = 200) { return String(v || '').trim().slice(0, limit); }
function integer(v, max) { return Number.isSafeInteger(v) && v >= 0 && v <= max ? v : null; }
function constantTimeEqual(a, b) {
  const x = String(a || ''), y = String(b || '');
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}
async function digest(value) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
}
// AGENCY-ACCOUNT-LOGIN-001 (2026-12-27 소유자 결정): 공용 비밀키를 없애고 EKODI 로그인 계정으로 판정한다.
// manager = 에코디비즈(ekodi-biz) 사이트관리자: 신청·견적·개시. superadmin = 최고관리자: 정산 기록까지.
// 권한은 요청마다 Supabase가 토큰의 본인 기준으로 답하며, 확인하지 못하면 거부한다.
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const AGENCY_TENANT = 'ekodi-biz';
const SUPERADMIN_PATHS = new Set(['/api/agency/admin/settlement','/api/agency/admin/record-cycle','/api/agency/admin/stop-renewal']);
export async function agencyAccount(request, fetcher = fetch) {
  const raw = String(request.headers.get('authorization') || '');
  const token = /^bearer /i.test(raw) ? raw.slice(7).trim() : '';
  if (!token || token.length > 8192) return null;
  const headers = { apikey:SUPABASE_KEY, authorization:'Bearer ' + token, 'content-type':'application/json' };
  const ask = async (path, init) => {
    const r = await fetcher(SUPABASE_URL + path, { ...init, headers, signal:AbortSignal.timeout(10000) }).catch(() => null);
    return r?.ok ? r.json().catch(() => null) : null;
  };
  const user = await ask('/auth/v1/user', { method:'GET' });
  if (!user?.id || !user.email || !user.email_confirmed_at) return null;
  const email = text(user.email, 240).toLowerCase();
  if (await ask('/rest/v1/rpc/is_platform_admin', { method:'POST', body:'{}' }) === true) return { email, role:'superadmin' };
  const contexts = await ask('/rest/v1/rpc/current_site_activity_contexts', { method:'POST', body:'{}' });
  return Array.isArray(contexts) && contexts.some(c => c?.tenant === AGENCY_TENANT && c?.authorization_role === 'tenant_admin')
    ? { email, role:'manager' } : null;
}
// These are references to records held in the approved private archive, never the contents of approval letters.
function approvalRefPresent(value) {
  return typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9._:/#-]{5,199}$/.test(value);
}
function approvalEvidence(env, totalSupplier) {
  return {
    legalReference:approvalRefPresent(env.AGENCY_LEGAL_APPROVAL_REF),
    pgReference:approvalRefPresent(env.AGENCY_PG_APPROVAL_REF),
    supplierReference:totalSupplier===0 || approvalRefPresent(env.AGENCY_SUPPLIER_APPROVAL_REF),
    archiveVerified:env.AGENCY_ARCHIVE_VERIFIED==='true',
    settlementVerified:env.AGENCY_SETTLEMENT_ACTIVE_VERIFIED==='true'
  };
}
function approvedSupplierList(env) {
  try {
    const list=JSON.parse(String(env.AGENCY_APPROVED_SUPPLIER_NAMES||'[]'));
    if(!Array.isArray(list)||list.length>40)return [];
    return list.filter(value=>typeof value==='string' && value.trim().length>0 && value.length<=80);
  } catch { return []; }
}
function supplierAllowlisted(env, name) {
  if(typeof name!=='string'||!name.trim())return false;
  return approvedSupplierList(env).some(value=>
    value.trim().toLocaleLowerCase('en')===name.trim().toLocaleLowerCase('en'));
}
function gates(env, totalSupplier, provider='') {
  const profile = activeProfileId(env);
  const pg = readiness(env, { profileId: profile });
  const mode = pg.mode;
  const scopeApproved = env.AGENCY_PG_SCOPE_VERIFIED === 'true';
  const supplierApproved = totalSupplier === 0 || (env.AGENCY_SUPPLIER_COLLECTION_VERIFIED === 'true' && supplierAllowlisted(env,provider));
  const evidence=approvalEvidence(env,totalSupplier);
  // A claim of approval is not an archived, scope-matched operational record.
  // Staging test keys remain usable; *live* never bypasses the evidence/settlement gate.
  const liveEvidenceReady=Object.values(evidence).every(Boolean);
  const liveEnabled=mode==='live' && env.AGENCY_LIVE_ENABLED==='true' && liveEvidenceReady;
  return { ok: pg.ready && pg.widget && scopeApproved && supplierApproved && (mode === 'test' || liveEnabled),
    mode, profile, pg, evidence, liveEnabled, clientKey: merchantKeys(env, profile).clientKey };
}
async function store(env, pathname, body) {
  if (!env.REVENUE_STORE) throw new Error('store_unavailable');
  const id = env.REVENUE_STORE.idFromName('ekodibiz-global');
  const stub = env.REVENUE_STORE.get(id);
  const response = await stub.fetch('https://revenue-store.internal' + pathname, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'store_failed'), { status: response.status });
  return data;
}
function publicRecord(record) {
  return { id:record.id, type:record.type, provider:record.provider, service:record.service,
    months:record.months, status:record.status, feeAmount:record.feeAmount,
    supplierAmount:record.supplierAmount, totalAmount:record.totalAmount,
    issuedAt:record.issuedAt, quoteAt:record.quoteAt || null,
    acceptedAt:record.acceptedAt || null, paidAt:record.paidAt || null, activatedAt:record.activatedAt || null,
    expiresAt:record.expiresAt || null, guidance:record.guidance || '',
    cycleCount:Array.isArray(record.monthlyRecords)?record.monthlyRecords.length:0,
    renewalStopRecorded:!!record.renewalStopReceipt };
}
/**
 * Read-only university contract statement. Access is allowed ONLY through the
 * already authenticated application receipt ID + hashed secret token.
 * No individual roster, email, card, password, OTP or gateway payment key.
 * Recorded supplier receipts are operator-entered; this is not bank proof.
 */
function campusSummary(record) {
  if (!ALLOWED.has(record?.type) || !Number.isSafeInteger(record.months) || record.months<1 || record.months>MAX_MONTHS) return null;
  const entries=Array.isArray(record.monthlyRecords)?record.monthlyRecords:[];
  const budget=Number.isSafeInteger(record.supplierAmount)&&record.supplierAmount>=0?record.supplierAmount:null;
  const spent=entries.reduce((sum,item)=>sum+(Number.isSafeInteger(item.amount)&&item.amount>0?item.amount:0),0);
  return {
    agreementId:record.id, organization:record.organization||null, months:record.months,
    agreementStatus:activeStatus(record),
    feeAmount:Number.isSafeInteger(record.feeAmount)?record.feeAmount:null,
    supplierBudget:budget,
    recordedSupplierSpending:spent,
    unallocatedSupplierBudget:budget===null?null:Math.max(0,budget-spent),
    periods:Array.from({length:record.months},(_,index)=>{
      const cycle=index+1;
      const receipt=entries.find(item=>item.cycle===cycle);
      return {cycle,status:receipt?'operator_recorded':'not_recorded',
        amount:receipt?.amount??null, paidOn:receipt?.paidOn??null,
        receiptRef:receipt?.receiptRef??null};
    }),
    renewalStopEvidenceRecorded:!!record.renewalStopReceipt,
    accountPreservationAttested:record.accountKeptAttested===true,
    expiryDate:record.expiresAt||null,
    limitation:'기재된 내역은 에코디비즈의 수동 증빙기록이며 공급사 결제·해지 및 환급액의 독립 검증 결과가 아닙니다.'
  };
}
// Payment evidence uses Korea's calendar day (UTC+09:00, no DST), not UTC midnight.
function validPaidOn(paidOn) {
  if (typeof paidOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return false;
  const parsed = new Date(paidOn + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0,10) === paidOn &&
    paidOn <= new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0,10);
}
function activeStatus(record) {
  if (record.status === 'paid_pending_fulfillment' || record.status === 'active') {
    if (record.expiresAt && Date.parse(record.expiresAt) <= Date.now()) return 'expired';
  }
  return record.status;
}
// Private operator notification only after durable application creation.
// Never include receipt token, customer identity, email, supplier or payment details.
export function agencyIntakeOperatorNotice(record) {
  return {
    source:'agency',
    subject:'AI 위탁계약 새 신청 접수',
    lines:['AI 서비스 구매·결제 위탁 신청 접수',
      '신청 유형: '+(record.type==='institution'?'기관':'개인'),
      '견적 검토 대기'],
    link:'https://ekodi.kr/ekodibiz/ai-agency/manage'
  };
}
export async function notifyAgencyIntake(env,record,ctx) {
  if (env.AGENCY_OPERATOR_NOTIFY_ENABLED!=='true') return {ok:false,code:'AGENCY_NOTICE_DISABLED'};
  if (!env.OPERATOR_NOTIFY?.notify) return {ok:false,code:'AGENCY_NOTICE_BINDING_UNAVAILABLE'};
  const task=Promise.resolve().then(()=>env.OPERATOR_NOTIFY.notify(agencyIntakeOperatorNotice(record)))
    .then(result=>{
      if(!result?.ok)console.warn('EKODIBIZ agency operator notice unavailable:',String(result?.code||'unknown').slice(0,48));
      return {ok:Boolean(result?.ok),code:result?.code||null};
    }).catch(()=>{
      console.warn('EKODIBIZ agency operator notice failed');
      return {ok:false,code:'AGENCY_NOTICE_RPC_FAILED'};
    });
  // In production, keep customer response independent of phone gateway latency.
  if(ctx?.waitUntil) {ctx.waitUntil(task);return {ok:true,queued:true};}
  return task;
}
export async function agencyApi(request, url, env, ctx, { fetcher = fetch } = {}) {
  const path = url.pathname.replace(/^\/ekodibiz(?=\/)/, '');
  if (!path.startsWith('/api/agency/')) return null;
  if (path === '/api/agency/health' && request.method === 'GET') {
    return reply({ ok: true, service:'ai-purchase-agency', realPaymentsEnabled: gates(env, 0).ok && gates(env, 0).mode === 'live',
      agencyScope:'approval-gated', plans:['individual-custom-months','institution-custom-months'], maxMonths:MAX_MONTHS });
  }
  if (request.method !== 'POST') return fault('method_not_allowed', 405);
  if (!(request.headers.get('content-type') || '').includes('application/json')) return fault('content_type_required', 415);
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return fault('body_too_large', 413);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin && origin !== 'https://ekodi.kr') return fault('origin_mismatch', 403);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return fault('body_too_large', 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid');
  } catch { return fault('invalid_json'); }
  try {
    if (path === '/api/agency/apply') {
      const type = text(body.type, 20), provider = text(body.provider, 80),
        service = text(body.service, 120), customer = text(body.customer, 80),
        email = text(body.email, 150), organization = text(body.organization, 100),
        description = text(body.description, 600);
      const months = integer(body.months, MAX_MONTHS);
      if (!ALLOWED.has(type) || months===null || months<1 || !provider || !service || !customer ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
          (type === 'institution' && !organization) || body.consent !== true || body.terms !== true)
        return fault('application_incomplete', 422);
      if (body.cardNumber || body.password || body.apiKey) return fault('credentials_forbidden', 422);
      const id = 'EBAI-' + crypto.randomUUID().replace(/-/g, '').slice(0, 24).toUpperCase();
      const token = crypto.randomUUID() + crypto.randomUUID();
      const record = { id, type, months, provider, service, customer,
        email, organization, description, tokenHash: await digest(token),
        status:'awaiting_quote', feeAmount:null, supplierAmount:null, totalAmount:null,
        termsVersion:'2026-11-06-v1', issuedAt:new Date().toISOString(),
        consentAt:new Date().toISOString(), audit:[{ at:new Date().toISOString(), action:'submitted' }] };
      await store(env, '/agency/create', { record });
      // Notification failure must never roll back an already-saved application.
      await notifyAgencyIntake(env,record,ctx);
      return reply({ ok:true, id, receiptToken:token, status:record.status, months:record.months }, 201);
    }
    if (path === '/api/agency/status' || path === '/api/agency/accept' || path === '/api/agency/checkout' || path === '/api/agency/confirm') {
      const id = text(body.id, 64), tokenHash = await digest(text(body.receiptToken, 180));
      if (!/^EBAI-[A-Z0-9]{24}$/.test(id)) return fault('invalid_receipt', 404);
      const { record } = await store(env, '/agency/load', { id, tokenHash });
      record.status = activeStatus(record);
      if (path === '/api/agency/status') return reply({ ok:true, record:publicRecord(record), campus:campusSummary(record) });
      if (path === '/api/agency/accept') {
        if (record.status !== 'quoted' || body.accepted !== true) return fault('quote_not_ready', 409);
        const result = await store(env, '/agency/accept', { id, tokenHash });
        return reply({ ok:true, record:publicRecord(result.record) });
      }
      if (path === '/api/agency/checkout') {
        if (record.status !== 'accepted') return fault('contract_not_accepted', 409);
        const gate = gates(env, record.supplierAmount, record.provider);
        if (!gate.ok) return fault('pg_or_supplier_scope_not_enabled', 503);
        const clientKey = gate.clientKey;
        if (!clientKey || !Number.isSafeInteger(record.totalAmount) || record.totalAmount < 100) return fault('price_not_ready', 409);
        return reply({ ok:true, orderId:record.id, orderName:'에코디비즈 AI 서비스 구매위탁',
          amount:record.totalAmount, clientKey, mode:gate.mode,
          customerKey:'ANONYMOUS' });
      }
      if (path === '/api/agency/confirm') {
        if (record.status === 'paid_pending_fulfillment' || record.status === 'active') return reply({ ok:true, record:publicRecord(record) });
        if (record.status !== 'accepted') return fault('contract_not_accepted', 409);
        const gate = gates(env, record.supplierAmount, record.provider);
        if (!gate.ok) return fault('pg_or_supplier_scope_not_enabled', 503);
        if (body.orderId !== record.id || Number(body.amount) !== record.totalAmount ||
            !/^[A-Za-z0-9_-]{6,200}$/.test(text(body.paymentKey, 210))) return fault('payment_mismatch', 409);
        const result = await confirmPayment(env, gate.profile,
          { paymentKey:body.paymentKey, orderId:record.id, amount:record.totalAmount },
          'ai-agency-' + record.id);
        if (result.orderId !== record.id || Number(result.totalAmount) !== record.totalAmount ||
            result.status !== 'DONE') return fault('pg_confirmation_mismatch', 502);
        const saved = await store(env, '/agency/settle', { id, paymentKey:result.paymentKey, totalAmount:record.totalAmount });
        return reply({ ok:true, record:publicRecord(saved.record) });
      }
    }
    if (['/api/agency/admin/me','/api/agency/admin/readiness','/api/agency/admin/list','/api/agency/admin/find','/api/agency/admin/quote','/api/agency/admin/activate',
      '/api/agency/admin/record-cycle','/api/agency/admin/stop-renewal','/api/agency/admin/settlement'].includes(path)) {
      const account = await agencyAccount(request, fetcher);
      if (!account) return fault('admin_access_denied', 403);
      if (SUPERADMIN_PATHS.has(path) && account.role !== 'superadmin') return fault('superadmin_required', 403);
      const actor = account.email;
      if (path === '/api/agency/admin/me') return reply({ ok:true, account });
      if (path === '/api/agency/admin/readiness') {
        const own=gates(env,0);
        const supplierListed=approvedSupplierList(env).length>0;
        return reply({ok:true,readiness:{
          mode:own.mode,
          paymentConfigured:own.pg.ready && own.pg.widget,
          pgScopeEnabled:env.AGENCY_PG_SCOPE_VERIFIED==='true',
          supplierCollectionScopeEnabled:env.AGENCY_SUPPLIER_COLLECTION_VERIFIED==='true',
          supplierAllowlistConfigured:supplierListed,
          liveSwitchEnabled:env.AGENCY_LIVE_ENABLED==='true',
          legalApprovalReferenceRecorded:own.evidence.legalReference,
          pgApprovalReferenceRecorded:own.evidence.pgReference,
          supplierApprovalReferenceRecorded:approvalEvidence(env,1).supplierReference,
          archiveVerified:own.evidence.archiveVerified,
          settlementVerified:own.evidence.settlementVerified,
          serviceFeeLiveReady:own.mode==='live' && own.ok,
          supplierCollectionLiveReady:own.mode==='live' && own.ok && env.AGENCY_SUPPLIER_COLLECTION_VERIFIED==='true' && supplierListed && approvalEvidence(env,1).supplierReference
        }});
      }
      if (path === '/api/agency/admin/list') return reply({ ok:true, ...(await store(env, '/agency/admin/list', {})) });
      if (path === '/api/agency/admin/find') {
        const id = text(body.id,64);
        if (!/^EBAI-[A-Z0-9]{24}$/.test(id)) return fault('invalid_receipt',404);
        return reply({ok:true,...(await store(env,'/agency/admin/find',{id}))});
      }
      if (['/api/agency/admin/record-cycle','/api/agency/admin/stop-renewal','/api/agency/admin/settlement'].includes(path)) {
        const id = text(body.id,64);
        if (!/^EBAI-[A-Z0-9]{24}$/.test(id)) return fault('invalid_receipt',404);
        // Accounting evidence only. These endpoints cannot charge or cancel any provider plan.
        if (body.password || body.otp || body.cardNumber || body.apiKey || body.chatContent)
          return fault('credentials_forbidden',422);
        if (path === '/api/agency/admin/settlement') {
          return reply({ok:true,...(await store(env,'/agency/admin/settlement',{id}))});
        }
        if (body.confirmed !== true) return fault('operator_confirmation_required',422);
        if (path === '/api/agency/admin/record-cycle') {
          const cycle = integer(body.cycle,MAX_MONTHS), amount = integer(body.amount,MAX_SUPPLIER);
          const receiptRef = text(body.receiptRef,80), paidOn = text(body.paidOn,10);
          if (cycle===null || cycle<1 || amount===null || amount<1 ||
              !/^[A-Za-z0-9][A-Za-z0-9._:\/-]{5,79}$/.test(receiptRef) ||
              !validPaidOn(paidOn))
            return fault('cycle_evidence_invalid',422);
          return reply({ok:true,...(await store(env,'/agency/admin/record-cycle',
            {id,cycle,amount,paidOn,receiptRef,actor}))});
        }
        const cancellationRef = text(body.cancellationRef,80);
        if (!/^[A-Za-z0-9][A-Za-z0-9._:\/-]{5,79}$/.test(cancellationRef) || body.personalAccountKept !== true)
          return fault('renewal_stop_evidence_invalid',422);
        return reply({ok:true,...(await store(env,'/agency/admin/stop-renewal',{id,cancellationRef,personalAccountKept:true,actor}))});
      }
      if (path === '/api/agency/admin/activate') {
        const id = text(body.id, 64);
        if (!/^EBAI-[A-Z0-9]{24}$/.test(id) || body.confirmed !== true) return fault('activation_confirmation_required', 422);
        const result = await store(env, '/agency/admin/activate', { id, actor });
        return reply({ ok:true, record:publicRecord(result.record) });
      }
      const id = text(body.id, 64), fee = integer(body.feeAmount, MAX_FEE), supplier = integer(body.supplierAmount, MAX_SUPPLIER);
      if (!/^EBAI-[A-Z0-9]{24}$/.test(id) || fee === null || supplier === null ||
          fee + supplier < 100 || (supplier > 0 && env.AGENCY_SUPPLIER_COLLECTION_VERIFIED !== 'true'))
        return fault('invalid_quote_or_supplier_scope', 422);
      const result = await store(env, '/agency/admin/quote', {
        id, feeAmount:fee, supplierAmount:supplier, guidance:text(body.guidance, 400), actor
      });
      return reply({ ok:true, record:publicRecord(result.record) });
    }
    return fault('not_found', 404);
  } catch (e) {
    const status = e?.status || (e.message==='store_unavailable' ? 503 : 500);
    return fault(status === 500 ? 'internal_error' : e.message, status);
  }
}
function addMonths(dateString, months) {
  const d = new Date(dateString);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}
export async function agencyStore(request, storage) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/agency/')) return null;
  if (request.method !== 'POST') return fault('method_not_allowed', 405);
  const data = await request.json();
  if (url.pathname === '/agency/create') {
    const r = data.record;
    if (await storage.get('agency:' + r.id)) return fault('already_exists', 409);
    const rateKey = 'rate:agency:' + new Date().toISOString().slice(0, 10) + ':' + await digest(r.email.toLowerCase());
    const count = Number(await storage.get(rateKey) || 0);
    if (count >= 3) return fault('rate_limited', 429);
    await storage.put('agency:' + r.id, r);
    await storage.put(rateKey, count + 1);
    return reply({ ok:true });
  }
  if (url.pathname === '/agency/expire') {
    const records = await storage.list({ prefix:'agency:' });
    let expired = 0;
    for (const [key, record] of records) {
      if (record.status !== 'active' || activeStatus(record) !== 'expired') continue;
      record.status = 'expired';
      record.audit.push({ at:new Date().toISOString(), action:'agency_management_expired' });
      await storage.put(key, record);
      expired++;
    }
    return reply({ ok:true, expired });
  }
  if (url.pathname === '/agency/admin/list') {
    const items = [...(await storage.list({ prefix:'agency:' })).values()]
      .sort((a,b)=>String(b.issuedAt).localeCompare(String(a.issuedAt))).slice(0, 100)
      .map(r=>({ ...publicRecord({ ...r, status:activeStatus(r) }), customer:r.customer, email:r.email, organization:r.organization }));
    return reply({ ok:true, items });
  }
  if (url.pathname === '/agency/admin/find') {
    const id=text(data.id,64);
    if (!/^EBAI-[A-Z0-9]{24}$/.test(id)) return fault('invalid_receipt',404);
    const record=await storage.get('agency:'+id);
    if (!record) return fault('not_found',404);
    // Identical to the authorized list projection: never return receipt secrets, payment keys or audit.
    return reply({ok:true,record:{...publicRecord({...record,status:activeStatus(record)}),
      customer:record.customer,email:record.email,organization:record.organization}});
  }
  const r = await storage.get('agency:' + text(data.id, 64));
  if (!r) return fault('not_found', 404);
  if (url.pathname === '/agency/load') {
    if (!constantTimeEqual(r.tokenHash, data.tokenHash)) return fault('not_found', 404);
    return reply({ ok:true, record:r });
  }
  // Read-only operator settlement of already received institutional funds.
  // A handwritten reference is not proof of external payment or cancellation.
  if (url.pathname === '/agency/admin/settlement') {
    if (!ALLOWED.has(r.type) || !Number.isSafeInteger(r.months) || r.months<1 || r.months>MAX_MONTHS) return fault('invalid_contract_term',409);
    const cycleRecords=Array.isArray(r.monthlyRecords)?r.monthlyRecords:[];
    const recordedTotal=cycleRecords.reduce((sum,item)=>sum+item.amount,0);
    const budget=Number.isSafeInteger(r.supplierAmount)?r.supplierAmount:0;
    return reply({ok:true,settlement:{
      id:r.id,organization:r.organization||null,months:r.months,contractStatus:activeStatus(r),
      serviceFee:r.feeAmount,providerBudget:budget,
      recordedSupplierSpending:recordedTotal,unallocatedProviderBudget:budget-recordedTotal,
      cycles:cycleRecords.map(item=>({...item})),
      renewalStopRecorded:!!r.renewalStopReceipt,
      renewalStopReceipt:r.renewalStopReceipt || null,
      accountKeptAttested:r.accountKeptAttested===true,
      limitation:'수동 기재 증빙이며 실제 은행 이체·공급사 청구·해지를 독립 검증한 결과는 아닙니다.'
    }});
  }
  if (url.pathname === '/agency/admin/record-cycle') {
    if (!ALLOWED.has(r.type) || !Number.isSafeInteger(r.months) || r.months<1 || r.months>MAX_MONTHS) return fault('invalid_contract_term',409);
    if (!['active','expired'].includes(activeStatus(r))) return fault('service_not_active',409);
    if (!Number.isSafeInteger(r.supplierAmount) || r.supplierAmount<=0) return fault('no_provider_budget',409);
    const {cycle,amount,paidOn,receiptRef}=data;
    if (!Number.isSafeInteger(cycle)||cycle<1||cycle>r.months||!Number.isSafeInteger(amount)||amount<=0||
        typeof receiptRef!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:\/-]{5,79}$/.test(receiptRef) ||
        !validPaidOn(paidOn)) return fault('cycle_evidence_invalid',422);
    const cycles=Array.isArray(r.monthlyRecords)?r.monthlyRecords:[];
    if (cycles.some(item=>item.cycle===cycle || item.receiptRef===receiptRef))
      return fault('cycle_already_recorded',409);
    const sum=cycles.reduce((amount,item)=>amount+item.amount,0)+amount;
    if (!Number.isSafeInteger(sum)||sum>r.supplierAmount) return fault('supplier_budget_exceeded',409);
    const at=new Date().toISOString();
    r.monthlyRecords=[...cycles,{cycle,amount,paidOn,receiptRef,recordedAt:at}].sort((a,b)=>a.cycle-b.cycle);
    r.audit.push({at,action:'manual_supplier_payment_evidence_recorded',cycle,by:text(data.actor,240)});
  } else if (url.pathname === '/agency/admin/stop-renewal') {
    if (!ALLOWED.has(r.type) || !Number.isSafeInteger(r.months) || r.months<1 || r.months>MAX_MONTHS) return fault('invalid_contract_term',409);
    if (!['active','expired'].includes(activeStatus(r))) return fault('service_not_active',409);
    const ref=data.cancellationRef;
    if (typeof ref!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:\/-]{5,79}$/.test(ref)||
      data.personalAccountKept!==true) return fault('renewal_stop_evidence_invalid',422);
    if (r.renewalStopReceipt) return fault('renewal_stop_already_recorded',409);
    const at=new Date().toISOString();
    r.renewalStopReceipt={receiptRef:ref,recordedAt:at};
    r.accountKeptAttested=true;
    r.audit.push({at,action:'manual_provider_renewal_stop_evidence_recorded',by:text(data.actor,240)});
  } else if (url.pathname === '/agency/admin/quote') {
    if (!['awaiting_quote', 'quoted'].includes(r.status)) return fault('invalid_state', 409);
    r.feeAmount=data.feeAmount;r.supplierAmount=data.supplierAmount;
    r.totalAmount=data.feeAmount + data.supplierAmount;
    r.guidance=data.guidance;r.quoteAt=new Date().toISOString();r.status='quoted';
    r.audit.push({ at:r.quoteAt, action:'quoted', by:text(data.actor,240) });
  } else if (url.pathname === '/agency/accept') {
    if (!constantTimeEqual(r.tokenHash, data.tokenHash)) return fault('not_found', 404);
    if (r.status!=='quoted') return fault('invalid_state', 409);
    r.acceptedAt=new Date().toISOString();r.status='accepted';
    r.audit.push({at:r.acceptedAt,action:'quote_accepted'});
  } else if (url.pathname === '/agency/settle') {
    // Only the outer worker calls this after an authenticated Toss confirmation.
    if (r.status === 'paid_pending_fulfillment' || r.status === 'active') return reply({ ok:true, record:r });
    if (r.status!=='accepted' || r.totalAmount!==data.totalAmount) return fault('invalid_state', 409);
    r.paymentKey=data.paymentKey;r.paidAt=new Date().toISOString();
    // Paid is not supplied: the customer-selected month term starts on verified activation.
    r.status='paid_pending_fulfillment';
    r.audit.push({at:r.paidAt,action:'pg_confirmed'});
  } else if (url.pathname === '/agency/admin/activate') {
    if (r.status !== 'paid_pending_fulfillment') return fault('invalid_state', 409);
    r.activatedAt = new Date().toISOString();
    r.expiresAt = addMonths(r.activatedAt, r.months);
    r.status = 'active';
    r.audit.push({at:r.activatedAt,action:'supplier_activation_verified',by:text(data.actor,240)});
  } else return fault('not_found', 404);
  await storage.put('agency:' + r.id, r);
  return reply({ok:true,record:r});
}
