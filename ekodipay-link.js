// EKODIPAY-LINK-001 — 에코디페이 결제링크 (2026-12-09 소유자 승인). 취소·환불: EKODIPAY-LINK-003, 상품유형별 상점 분리: -005 (2026-12-12).
//
// 관리자가 금액·상품명만 입력하면 결제 링크(·QR·버튼)가 만들어지고, 고객은 설치·회원가입 없이
// ekodi.kr/ekodipay/link/<토큰> 에서 토스 결제창(카드·간편결제·계좌이체)으로 바로 결제한다.
//
// 안전 규칙
//  • 금액은 링크에 저장된 서버 값만 쓴다. 브라우저가 보낸 금액은 승인 비교에만 쓰고 믿지 않는다.
//  • 판매자는 상점 프로필 소유자가 EKODIBIZ 인 경우만 허용한다(다른 단체 대금 수납 = 정산대행 금지).
//  • 1회용 링크는 토스 승인 전에 사용 횟수를 먼저 확보해 이중 결제를 막는다. 승인 실패 시 되돌린다.
//  • 승인 후 토스 결제 조회 결과(주문번호·금액·DONE)가 원장과 같을 때만 '결제 완료'로 기록한다.
//  • 시크릿 키는 이 Worker(ekodi-qtin-order) 비밀값에만 있다. 화면에는 공개 클라이언트 키만 내려간다.
//  • 운영자 알림에는 상품명·금액만 담는다(구매자 개인정보 없음).
import { billingReadiness } from './ekodipay-billing.js';
import * as ekodipay from './ekodipay-core.js';

export const LINK_BASE = '/ekodipay/link';
const API = `${LINK_BASE}/api`;
const ORIGIN = 'https://ekodi.kr';
const SB_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const SB_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const LINK_ID = /^[A-Za-z0-9]{16,32}$/;
const ORDER_ID = /^PL-[A-Za-z0-9_-]{8,60}$/;
const PAYMENT_KEY = /^[A-Za-z0-9_-]{6,220}$/;
const PENDING_MS = 30 * 60e3;
const MIN_AMOUNT = 100, MAX_AMOUNT = 10_000_000;
export const LINK_SITES = Object.freeze({
  ekodibiz: '에코디비즈', mall: '에코디몰', print: '에코디인쇄', books: '에코디서점', gongbang: '에코디공방',
  other: '기타', homepage: '홈페이지', edu: '에코디교육',
});
// EKODIPAY-LINK-005 (2026-12-12): 상품 유형별 상점 분리. 실물 전용 상점아이디(q_ekodib62hb)로는 무형 상품을 받지 않는다
// (2026-11-09 토스 재심사 결정, 2026-12-08 홈페이지 결제 결정). 무형 사이트는 무형 전용 상점(EKODIPAY_MERCHANTS.digital)이
// 등록·승인돼야 열린다(product 'general', 구독 빌링 상점과 별개). 등록 방법은 ekodipay-core.js 머리말(EKODIPAY-CATEGORY-001).
export const SITE_GOODS = Object.freeze({ ekodibiz: 'physical', mall: 'physical', print: 'physical', books: 'physical', gongbang: 'physical', other: 'physical', homepage: 'digital', edu: 'digital' });
// EKODIPAY-LINK-008 (2026-12-12 소유자 요청): 사이트마다 고를 수 있는 상품 유형. 첫 번째가 기본값(SITE_GOODS).
export const GOODS_TYPES = Object.freeze({ physical: '실물 상품', digital: '무형 서비스(1회 결제)', subscription: '정기 구독(자동결제)' });
export const SITE_TYPES = Object.freeze({
  ekodibiz: ['physical', 'digital'], mall: ['physical'], print: ['physical'], books: ['physical', 'digital'], gongbang: ['physical', 'digital'],
  other: ['physical', 'digital'], homepage: ['digital', 'subscription'], edu: ['digital', 'subscription'],
});
export const PHYSICAL_ONLY_MIDS = ekodipay.PHYSICAL_ONLY_MIDS;
/** 정기 구독은 결제링크가 아니라 카드 등록 자동결제(홈페이지 구독)로 진행한다. */
export const SUBSCRIPTION_URL = 'https://ekodi.kr/homepage';
const linkGoods = link => (SITE_TYPES[link?.site] || ['physical']).includes(link?.goods) ? link.goods : (link?.goods ? '' : SITE_GOODS[link?.site] || 'physical');
export const DIGITAL_PROFILE = 'digital';
export const SELLER = Object.freeze({
  name: '에코디비즈(EKODIBIZ)', bizNo: '213-13-01959', mailOrderNo: '2023-전남무안-0153',
  address: '전남광주통합특별시 무안군 청계면 백련동1길 17-4 1층', phone: '010-3501-8542',
});

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
const nonce = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/[^A-Za-z0-9]/g, '');
const randomId = (len = 22) => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return [...crypto.getRandomValues(new Uint8Array(len))].map(b => abc[b % abc.length]).join('');
};
const staging = env => String(env?.DATA_MODE || '') === 'isolated-staging' || String(env?.ENVIRONMENT || '') === 'staging';
/** 금액 입력을 원 단위로: "330000", "330,000원", "33만", "33만 5천", "1억 2천만" (EKODIPAY-LINK-010). 해석 불가 = NaN */
export function parseWon(input) {
  const t = String(input ?? '').replace(/[\s,원]/g, '');
  if (!t) return NaN;
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(?:(\d+)억)?(?:(\d+)천만)?(?:(\d+)만)?(?:(\d+)천)?(\d+)?$/.exec(t);
  if (!m || !m.slice(1).some(Boolean)) return NaN;
  const [, eok, cheonman, man, cheon, rest] = m.map(v => Number(v || 0));
  return eok * 1e8 + cheonman * 1e7 + man * 1e4 + cheon * 1e3 + rest;
}

export const linkUrl = id => `${ORIGIN}${LINK_BASE}/${id}`;

function headers(extra = {}) {
  return { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', ...extra };
}
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: headers({ 'content-type': 'application/json; charset=utf-8' }) }); }
function html(body, n, status = 200) {
  const csp = ["default-src 'self'", "img-src 'self' data: blob: https://*.tosspayments.com https://*.toss.im", "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${n}' https://js.tosspayments.com`, `connect-src 'self' ${SB_URL} https://*.tosspayments.com https://*.toss.im`,
    'frame-src https://*.tosspayments.com https://*.toss.im', "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self' https://*.tosspayments.com https://*.toss.im"].join('; ');
  return new Response(body, { status, headers: headers({ 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp }) });
}

/** 결제링크 판매 상점(소유자 EKODIBIZ만). EKODIPAY-CATEGORY-001: 공통 코어의 유형별 판정을 그대로 쓴다.
 *  physical: 사이트 활성 프로필(q_ekodib62hb, 일반결제) / digital: 무형 일반결제 전용 프로필(product general, 별도 MID).
 *  구독(빌링) 상점은 결제링크에 절대 쓰지 않는다(1회 결제와 자동결제 계약 분리). */
const STRUCTURAL = new Set(['unknown-goods-category', 'physical-merchant-not-registered', 'digital-merchant-not-registered', 'merchant-owner-not-ekodibiz', 'merchant-category-mismatch',
  'general-payment-contract-missing', 'billing-contract-missing', 'physical-goods-mid-not-allowed', 'duplicate-mid-across-categories', 'merchant-key-reused-across-categories']);
const LINK_CATEGORIES = Object.freeze({ physical: 'physical', digital: 'digital' });
export function sellerProfile(env, goods = 'physical') {
  const category = LINK_CATEGORIES[goods];
  if (!category) return null;
  const r = ekodipay.categoryReadiness(env, category);
  if (!r.profile || r.missing.some(m => STRUCTURAL.has(m))) return null;
  return ekodipay.merchantProfile(r.profile, ekodipay.merchantProfiles(env));
}
/** 링크에 저장된 프로필(link.profile)로 판정할 때는 profileId 를 넘긴다.
 *  operation 'new'(결제창·승인)는 승인 증빙까지, 'existing'(대조·취소·환불)은 원래 프로필의 상점·키만 확인한다. */
export function linkReadiness(env, { goods = 'physical', profileId = '', operation = 'new' } = {}) {
  let category = LINK_CATEGORIES[goods] || '';
  if (profileId) {
    const pid = ekodipay.normalizeProfileId(profileId);
    category = Object.keys(LINK_CATEGORIES).find(g => ekodipay.categoryProfileId(env, g) === pid) || '';
    if (!category && operation === 'existing') {
      // 과거 링크가 쓰던 프로필(설정 변경 후 활성 프로필이 아닌 경우)도 조회·환불은 원래 상점으로 처리한다.
      const p = ekodipay.merchantProfile(pid, ekodipay.merchantProfiles(env));
      category = p?.category === 'digital' ? 'digital' : p ? 'physical' : '';
    }
  }
  if (!category || staging(env)) return { ready: false, mode: 'none', profile: '' };
  if (operation !== 'existing' && !sellerProfile(env, category)) return { ready: false, mode: 'none', profile: '' };
  const r = ekodipay.categoryReadiness(env, category, { operation, profileId });
  // 결제링크는 공개 결제라 live(승인 확인된 상점)에서만 연다. test 키 샌드박스는 공개하지 않는다.
  return { ready: r.ready && r.mode === 'live', mode: r.mode, profile: r.profile, mid: r.mid, category, missing: r.missing };
}

async function audit(env, ref, actor, action, detail = '') {
  try {
    await env.DB.prepare('INSERT INTO ekodipay_link_audit(ref_id,actor,action,detail,created_at) VALUES(?,?,?,?,?)')
      .bind(clean(ref, 80), clean(actor, 120), action, clean(typeof detail === 'string' ? detail : JSON.stringify(detail), 500), new Date().toISOString()).run();
  } catch { /* 감사기록 실패가 결제를 막지 않는다 */ }
}

// ---------- 관리자 인증 ----------
function bearer(request) { const m = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(request.headers.get('authorization') || ''); return m ? m[1] : ''; }
export function linkOperators(env) {
  return new Set(`${env?.OPERATOR_EMAILS || ''},${env?.EKODIPAY_LINK_OPERATORS || ''}`.split(',').map(v => v.trim().toLowerCase()).filter(Boolean));
}
export async function linkOperator(request, env, fetcher = fetch) {
  const token = bearer(request);
  if (!token) return { status: 401, error: '로그인이 필요합니다.' };
  let u = null;
  try {
    const r = await fetcher(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, authorization: `Bearer ${token}` }, cache: 'no-store' });
    u = r.ok ? await r.json() : null;
  } catch { u = null; }
  if (!u?.id || !u?.email || !u?.email_confirmed_at) return { status: 401, error: '로그인을 확인할 수 없습니다.' };
  const email = String(u.email).toLowerCase();
  if (!linkOperators(env).has(email)) return { status: 403, error: '결제링크 관리 권한이 없습니다.' };
  return { data: { id: String(u.id), email } };
}
function sameOrigin(request) {
  return request.headers.get('origin') === ORIGIN && request.headers.get('sec-fetch-site') !== 'cross-site';
}
async function body(request) { try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { return {}; } }

// ---------- 관리자: 생성 · 목록 · 마감 ----------
export async function createLink(env, request, { fetcher = fetch, now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const b = await body(request);
  const title = clean(b.title, 80), description = clean(b.description, 300);
  const amount = typeof b.amount === 'number' ? b.amount : parseWon(b.amount);
  const site = Object.hasOwn(LINK_SITES, String(b.site)) ? String(b.site) : '';
  const maxUses = Number(b.maxUses ?? 1);
  const days = Number(b.days ?? 30);
  if (!title) return json({ error: '상품명을 입력하세요.' }, 400);
  if (!site) return json({ error: '판매 사이트를 선택하세요.' }, 400);
  const goods = String(b.goods || SITE_GOODS[site] || 'physical');
  if (!(SITE_TYPES[site] || []).includes(goods)) return json({ error: `${LINK_SITES[site]}에서는 ${GOODS_TYPES[goods] || '그 유형'}을 판매하지 않습니다.` }, 400);
  if (goods === 'subscription') return json({ error: '정기 구독은 결제링크가 아니라 카드 등록 자동결제로 받습니다. 홈페이지 구독(ekodi.kr/homepage)에서 진행하세요(구독 전용 빌링 상점 등록·승인 필요).', subscriptionUrl: SUBSCRIPTION_URL }, 409);
  const profile = sellerProfile(env, goods);
  if (!profile) return json({ error: goods === 'digital'
    ? '무형 서비스는 무형 전용 토스 상점아이디가 등록된 뒤 받을 수 있습니다. 실물 전용 상점으로는 받지 않습니다.'
    : '에코디비즈 상점 설정을 찾지 못했습니다.' }, goods === 'digital' ? 409 : 503);
  if (!Number.isInteger(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) return json({ error: `금액은 ${won(MIN_AMOUNT)} 이상 ${won(MAX_AMOUNT)} 이하로 입력하세요.` }, 400);
  if (![0, 1].includes(maxUses)) return json({ error: '사용 횟수를 확인하세요.' }, 400);
  if (!Number.isInteger(days) || days < 1 || days > 365) return json({ error: '유효기간은 1~365일입니다.' }, 400);
  const askPayer = b.askPayer === true || b.askPayer === 1 || b.askPayer === '1';
  const id = randomId(22), ts = now.toISOString();
  const expires = new Date(now.getTime() + days * 86400e3).toISOString();
  await env.DB.prepare('INSERT INTO ekodipay_links(id,site,goods,profile,title,description,amount,max_uses,paid_count,status,expires_at,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,0,?,?,?,?,?)')
    .bind(id, site, goods, profile.id, title, description, amount, maxUses, 'active', expires, who.data.email, ts, ts).run();
  if (askPayer) await env.DB.prepare('INSERT INTO ekodipay_link_options(link_id,ask_payer,created_at) VALUES(?,1,?)').bind(id, ts).run();
  await audit(env, id, `operator:${who.data.email}`, 'link.created', { site, goods, amount, maxUses, days, askPayer });
  return json({ link: { id, url: linkUrl(id), site, goods, title, description, amount, maxUses, askPayer, paidCount: 0, status: 'active', expiresAt: expires, createdAt: ts } }, 201);
}

export async function listLinks(env, request, { fetcher = fetch, now = new Date() } = {}) {
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const rows = (await env.DB.prepare('SELECT * FROM ekodipay_links ORDER BY created_at DESC LIMIT 200').all()).results || [];
  const pays = (await env.DB.prepare(`SELECT p.link_id, p.id, p.amount, p.status, p.payment_method, p.approved_at, p.receipt_url, p.updated_at, l.site AS link_site, y.name AS payer_name, y.phone AS payer_phone, y.memo AS payer_memo FROM ekodipay_link_payments p JOIN ekodipay_links l ON l.id=p.link_id LEFT JOIN ekodipay_link_payers y ON y.order_id=p.id WHERE p.status IN ('paid','canceled') ORDER BY p.approved_at DESC LIMIT 2000`).all()).results || [];
  const byLink = {};
  for (const p of pays) (byLink[p.link_id] ||= []).push({ orderId: p.id, amount: p.amount, status: p.status, method: p.payment_method || '', paidAt: p.approved_at || '',
    canceledAt: p.status === 'canceled' ? p.updated_at : '', receipt: p.receipt_url || '', refundable: p.status === 'paid' && !/가상계좌/.test(p.payment_method || ''),
    payer: p.payer_name ? { name: p.payer_name, phone: p.payer_phone || '', memo: p.payer_memo || '' } : null });
  const asks = new Set(((await env.DB.prepare('SELECT link_id FROM ekodipay_link_options WHERE ask_payer=1').all()).results || []).map(r => r.link_id));
  // EKODIPAY-LINK-011: 결제창을 열었지만 끝내지 못한 시도(대기·실패·시간초과) — 판매자가 고객에게 다시 연락할 수 있게
  const tries = (await env.DB.prepare(`SELECT link_id, COUNT(*) AS n, MAX(created_at) AS last FROM ekodipay_link_payments
    WHERE status IN ('payment_pending','payment_failed','expired') GROUP BY link_id`).all()).results || [];
  const unfinished = Object.fromEntries(tries.map(t => [t.link_id, { count: Number(t.n) || 0, last: t.last || '' }]));
  const ready = linkReadiness(env);
  const digitalReady = linkReadiness(env, { goods: 'digital' }).ready;
  return json({
    settlement: await readSetting(env, 'settlement_account'),
    operator: who.data.email, payReady: ready.ready, digitalReady, goods: SITE_GOODS, sites: LINK_SITES, types: SITE_TYPES, goodsTypes: GOODS_TYPES,
    typeReady: { physical: ready.ready, digital: digitalReady, subscription: false }, subscriptionUrl: SUBSCRIPTION_URL, months: monthlySummary(pays),
    links: rows.map(r => ({ id: r.id, url: linkUrl(r.id), site: r.site, siteName: LINK_SITES[r.site] || r.site, goods: linkGoods(r), goodsName: GOODS_TYPES[linkGoods(r)] || '확인 필요', title: r.title, description: r.description, amount: r.amount,
      maxUses: r.max_uses, askPayer: asks.has(r.id), paidCount: r.paid_count, status: linkState(r, now), expiresAt: r.expires_at, createdAt: r.created_at, payments: byLink[r.id] || [], unfinished: unfinished[r.id] || { count: 0, last: '' } })),
  });
}

/** 한국시간 기준 월(YYYY-MM). 토스 승인시각(+09:00)·UTC ISO 모두 처리. */
export function monthKst(iso) {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? new Date(t + 9 * 3600e3).toISOString().slice(0, 7) : '';
}
/** EKODIPAY-LINK-004 월별 정리: 승인월 기준 사이트별 결제·취소·순매출(결제 – 취소). */
export function monthlySummary(pays) {
  const months = new Map();
  for (const p of pays) {
    const month = monthKst(p.approved_at || p.updated_at);
    if (!month) continue;
    const m = months.get(month) || { month, paidCount: 0, gross: 0, canceledCount: 0, canceled: 0, net: 0, sites: {} };
    const site = m.sites[p.link_site || 'other'] ||= { site: p.link_site || 'other', siteName: LINK_SITES[p.link_site] || '기타', paidCount: 0, gross: 0, canceledCount: 0, canceled: 0, net: 0 };
    for (const t of [m, site]) {
      t.paidCount += 1; t.gross += Number(p.amount) || 0;
      if (p.status === 'canceled') { t.canceledCount += 1; t.canceled += Number(p.amount) || 0; }
      t.net = t.gross - t.canceled;
    }
    months.set(month, m);
  }
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month)).slice(0, 24).map(m => ({ ...m, sites: Object.values(m.sites).sort((a, b) => b.net - a.net) }));
}

export async function closeLink(env, request, { fetcher = fetch, now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const id = String((await body(request)).id || '');
  if (!LINK_ID.test(id)) return json({ error: '링크를 찾지 못했습니다.' }, 400);
  const r = await env.DB.prepare(`UPDATE ekodipay_links SET status='closed', updated_at=? WHERE id=? AND status='active'`).bind(now.toISOString(), id).run();
  if (r.meta?.changes !== 1) return json({ error: '이미 마감된 링크입니다.' }, 409);
  await audit(env, id, `operator:${who.data.email}`, 'link.closed');
  return json({ ok: true });
}

/** active | used(1회 사용 완료) | expired | closed */
export function linkState(row, now = new Date()) {
  if (!row) return 'missing';
  if (row.status === 'closed') return Number(row.max_uses) > 0 && Number(row.paid_count) >= Number(row.max_uses) ? 'used' : 'closed';
  if (Number(row.max_uses) > 0 && Number(row.paid_count) >= Number(row.max_uses)) return 'used';
  if (new Date(row.expires_at) < now) return 'expired';
  return 'active';
}

/** 링크의 판매 사이트 유형과 상점 프로필이 맞는지(무형 사이트가 실물 상점으로 새지 않게). */
function goodsMatch(link, profileId, env) {
  const goods = linkGoods(link);
  if (!goods || goods === 'subscription') return false;
  const expected = sellerProfile(env, goods);
  return Boolean(expected && expected.id === profileId);
}

// ---------- 고객: 결제 준비 ----------
// ---------- 결제자 정보 받기 (EKODIPAY-LINK-012, 2026-12-29) ----------
export async function asksPayer(env, linkId) {
  return !!(await env.DB.prepare('SELECT ask_payer FROM ekodipay_link_options WHERE link_id=? AND ask_payer=1').bind(linkId).first());
}
/** 이름 1~30자, 휴대폰·일반전화(0으로 시작 9~11자리), 메모 100자. 정리된 값 또는 오류 문구. */
export function cleanPayer(b = {}) {
  const name = clean(b.name, 30), phone = String(b.phone || '').replace(/[^0-9]/g, ''), memo = clean(b.memo, 100);
  if (!name) return { error: '결제자 이름을 입력해 주세요.' };
  if (!/^0\d{8,10}$/.test(phone)) return { error: '연락처를 숫자로 정확히 입력해 주세요. (예: 010-1234-5678)' };
  return { name, phone: phone.replace(/^(01\d)(\d{3,4})(\d{4})$/, '$1-$2-$3'), memo };
}
/** 알림용 가린 이름: 홍길동 → 홍*동, 김철 → 김*. */
export const maskPayerName = n => { const c = [...String(n || '')]; return c.length <= 1 ? c.join('') : c.length === 2 ? `${c[0]}*` : `${c[0]}${'*'.repeat(c.length - 2)}${c[c.length - 1]}`; };
export async function savePayer(env, request, { now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  try {
    if (env.PLATFORM_PUBLIC_WRITE_RATE_LIMITER?.limit) {
      const { success } = await env.PLATFORM_PUBLIC_WRITE_RATE_LIMITER.limit({ key: `ekodipay-payer:${ip}` });
      if (!success) return json({ error: '요청이 많습니다. 잠시 후 다시 시도해 주세요.' }, 429);
    }
  } catch { /* 제한기 장애 시 막지 않는다 */ }
  const b = await body(request);
  const orderId = String(b.orderId || '');
  if (!ORDER_ID.test(orderId)) return json({ error: '결제 주문이 올바르지 않습니다.' }, 400);
  const pay = await env.DB.prepare('SELECT * FROM ekodipay_link_payments WHERE id=?').bind(orderId).first();
  if (!pay || pay.status !== 'payment_pending' || new Date(pay.expires_at) < now) return json({ error: '결제 시간이 지났습니다. 새로고침 후 다시 시도해 주세요.' }, 409);
  if (!(await asksPayer(env, pay.link_id))) return json({ error: '이 링크는 결제자 정보를 받지 않습니다.' }, 400);
  const v = cleanPayer(b);
  if (v.error) return json({ error: v.error }, 400);
  const ts = now.toISOString();
  await env.DB.prepare(`INSERT INTO ekodipay_link_payers(order_id,name,phone,memo,created_at,updated_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(order_id) DO UPDATE SET name=excluded.name, phone=excluded.phone, memo=excluded.memo, updated_at=excluded.updated_at`).bind(orderId, v.name, v.phone, v.memo, ts, ts).run();
  await audit(env, orderId, 'customer', 'payer.saved', { link: pay.link_id });
  return json({ ok: true });
}

export async function startCheckout(env, request, { now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  try {
    if (env.PLATFORM_PUBLIC_WRITE_RATE_LIMITER?.limit) {
      const { success } = await env.PLATFORM_PUBLIC_WRITE_RATE_LIMITER.limit({ key: `ekodipay-link:${ip}` });
      if (!success) return json({ error: '요청이 많습니다. 잠시 후 다시 시도해 주세요.' }, 429);
    }
  } catch { /* 제한기 장애 시 결제를 막지 않는다(금액은 서버 값) */ }
  const id = String((await body(request)).link || '');
  if (!LINK_ID.test(id)) return json({ error: '결제 링크가 올바르지 않습니다.' }, 400);
  const link = await env.DB.prepare('SELECT * FROM ekodipay_links WHERE id=?').bind(id).first();
  const state = linkState(link, now);
  if (state !== 'active') return json({ error: stateMessage(state), state }, state === 'missing' ? 404 : 410);
  const ready = linkReadiness(env, { profileId: link.profile });
  if (!ready.ready || !goodsMatch(link, ready.profile, env)) return json({ error: '결제 준비 중입니다. 판매자에게 문의해 주세요.' }, 503);
  const ts = now.toISOString();
  await env.DB.prepare(`UPDATE ekodipay_link_payments SET status='expired', updated_at=? WHERE link_id=? AND status='payment_pending' AND expires_at < ?`).bind(ts, id, ts).run();
  const orderId = `PL-${ts.slice(0, 10).replace(/-/g, '')}-${randomId(20)}`;
  const orderName = clean(link.title, 100);
  await env.DB.prepare('INSERT INTO ekodipay_link_payments(id,link_id,amount,order_name,status,expires_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(orderId, id, link.amount, orderName, 'payment_pending', new Date(now.getTime() + PENDING_MS).toISOString(), ts, ts).run();
  await audit(env, orderId, 'customer', 'checkout.created', { link: id, amount: link.amount });
  return json({
    orderId, orderName, amount: link.amount, mode: ready.mode,
    clientKey: ekodipay.merchantKeys(env, ready.profile).clientKey, customerKey: 'ANONYMOUS',
    widgetVariant: String(env.TOSS_WIDGET_VARIANT || 'qtin'),
    successUrl: `${ORIGIN}${LINK_BASE}/success`, failUrl: `${ORIGIN}${LINK_BASE}/fail`,
  }, 201);
}

function stateMessage(state) {
  return { missing: '결제 링크를 찾지 못했습니다.', used: '이미 결제가 완료된 링크입니다.', expired: '결제 링크의 유효기간이 지났습니다. 판매자에게 새 링크를 요청해 주세요.',
    closed: '판매자가 마감한 결제 링크입니다.' }[state] || '결제할 수 없는 링크입니다.';
}

// ---------- 결제 승인 ----------
export async function confirmLinkPayment(env, { paymentKey, orderId, amount }, { toss = ekodipay.tossRequest, now = new Date() } = {}) {
  if (!ORDER_ID.test(String(orderId || '')) || !PAYMENT_KEY.test(String(paymentKey || ''))) return { ok: false, message: '결제 정보가 올바르지 않습니다.' };
  const find = () => env.DB.prepare('SELECT * FROM ekodipay_link_payments WHERE id=?').bind(orderId).first();
  let pay = await find();
  if (!pay) return { ok: false, message: '결제 주문을 찾지 못했습니다.' };
  const owner = await env.DB.prepare('SELECT profile FROM ekodipay_links WHERE id=?').bind(pay.link_id).first();
  const ready = linkReadiness(env, { profileId: owner?.profile || '' });
  if (!ready.ready) return { ok: false, message: '결제 준비 중입니다.' };
  if (pay.status === 'paid') return pay.payment_key === paymentKey ? { ok: true, payment: pay } : { ok: false, message: '이미 다른 결제로 완료된 주문입니다.' };
  if (Math.trunc(Number(amount)) !== Number(pay.amount)) { await audit(env, orderId, 'toss', 'confirm.amount_mismatch', { amount }); return { ok: false, message: '결제 금액이 주문 금액과 달라 승인하지 않았습니다.' }; }
  if (pay.status !== 'payment_pending' || new Date(pay.expires_at) < now) return { ok: false, message: pay.status === 'confirming' ? '결제를 확인하는 중입니다. 잠시 후 새로고침해 주세요.' : '결제 시간이 지났습니다. 링크에서 다시 결제해 주세요.' };
  // EKODIPAY-LINK-012: 결제자 정보를 받는 링크는 정보가 저장된 주문만 승인한다(승인 전이라 고객에게 청구되지 않음).
  if (await asksPayer(env, pay.link_id) && !(await env.DB.prepare('SELECT 1 AS y FROM ekodipay_link_payers WHERE order_id=?').bind(orderId).first())) {
    await audit(env, orderId, 'system', 'confirm.payer_missing');
    return { ok: false, message: '결제자 이름·연락처가 확인되지 않아 결제를 승인하지 않았습니다. 비용은 청구되지 않습니다. 링크에서 다시 결제해 주세요.' };
  }
  const ts = now.toISOString();
  // 1) 이 결제 시도를 독점한다(동시 접속·새로고침 이중 승인 방지).
  const claim = await env.DB.prepare(`UPDATE ekodipay_link_payments SET status='confirming', updated_at=? WHERE id=? AND status='payment_pending'`).bind(ts, orderId).run();
  if (claim.meta?.changes !== 1) {
    pay = await find();
    return pay?.status === 'paid' && pay.payment_key === paymentKey ? { ok: true, payment: pay } : { ok: false, message: '결제를 확인하는 중입니다. 잠시 후 새로고침해 주세요.' };
  }
  // 2) 토스 승인 전에 링크 사용 횟수를 확보한다(1회용 링크 이중 결제 방지).
  const slot = await env.DB.prepare(`UPDATE ekodipay_links SET paid_count=paid_count+1, updated_at=? WHERE id=? AND status='active' AND (max_uses=0 OR paid_count<max_uses)`).bind(ts, pay.link_id).run();
  if (slot.meta?.changes !== 1) {
    await env.DB.prepare(`UPDATE ekodipay_link_payments SET status='payment_failed', updated_at=? WHERE id=?`).bind(ts, orderId).run();
    await audit(env, orderId, 'system', 'confirm.slot_unavailable', { link: pay.link_id });
    return { ok: false, message: '이미 결제가 완료되었거나 마감된 링크입니다. 결제는 승인되지 않았습니다.' };
  }
  const release = async (why) => {
    await env.DB.batch([
      env.DB.prepare('UPDATE ekodipay_links SET paid_count=paid_count-1, updated_at=? WHERE id=? AND paid_count>0').bind(ts, pay.link_id),
      env.DB.prepare(`UPDATE ekodipay_link_payments SET status='payment_failed', updated_at=? WHERE id=?`).bind(ts, orderId),
    ]);
    await audit(env, orderId, 'toss', why);
  };
  let payment;
  try { payment = await toss(env, ready.profile, '/v1/payments/confirm', { method: 'POST', body: { paymentKey, orderId, amount: pay.amount }, idempotencyKey: `paylink-confirm-${orderId}` }); }
  catch (error) {
    if (error?.code === 'ALREADY_PROCESSED_PAYMENT') payment = await toss(env, ready.profile, `/v1/payments/${encodeURIComponent(paymentKey)}`, {}).catch(() => null);
    if (!payment) { await release(`confirm.failed:${clean(error?.code, 60)}`); return { ok: false, message: clean(error?.message, 200) || '결제 승인에 실패했습니다.' }; }
  }
  if (payment.orderId !== orderId || Math.trunc(Number(payment.totalAmount)) !== Number(pay.amount) || payment.status !== 'DONE') {
    // 토스 쪽 상태가 불명확하면 사용 횟수를 잡아 둔 채 관리자 확인으로 넘긴다(재결제로 이중 청구 방지).
    await audit(env, orderId, 'toss', 'confirm.mismatch', { orderId: payment.orderId, total: payment.totalAmount, status: payment.status });
    return { ok: false, message: '결제 정보가 주문과 일치하지 않아 판매자 확인이 필요합니다.' };
  }
  await env.DB.batch([
    env.DB.prepare(`UPDATE ekodipay_link_payments SET status='paid', payment_key=?, payment_method=?, approved_at=?, receipt_url=?, updated_at=? WHERE id=?`)
      .bind(clean(paymentKey, 220), clean(payment.method, 60), clean(payment.approvedAt, 60) || ts, clean(payment.receipt?.url, 500), ts, orderId),
    env.DB.prepare(`UPDATE ekodipay_links SET status='closed', updated_at=? WHERE id=? AND max_uses>0 AND paid_count>=max_uses`).bind(ts, pay.link_id),
  ]);
  await audit(env, orderId, 'toss', 'payment.paid', { method: payment.method });
  pay = await find();
  const link = await env.DB.prepare('SELECT * FROM ekodipay_links WHERE id=?').bind(pay.link_id).first();
  await notifyPaid(env, link, pay);
  return { ok: true, payment: pay, link };
}

// ---------- 관리자: 정산계좌 (EKODIPAY-LINK-006, 2026-12-12) ----------
// 공개 저장소에 계좌번호를 두지 않는다 — 운영 D1 에만 저장, 결제링크 관리자 응답에만 포함, 고객 화면에는 내보내지 않는다.
export async function readSetting(env, key) {
  try { return String((await env.DB.prepare('SELECT value FROM ekodipay_link_settings WHERE key=?').bind(key).first())?.value || ''); }
  catch { return ''; }
}
export async function saveSettlement(env, request, { fetcher = fetch, now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const value = clean((await body(request)).value, 80);
  if (value && !/\d{2,}[-\s]?\d{2,}/.test(value)) return json({ error: '은행 이름과 계좌번호를 함께 입력해 주세요.' }, 400);
  const before = await readSetting(env, 'settlement_account');
  await env.DB.prepare('INSERT INTO ekodipay_link_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at')
    .bind('settlement_account', value, who.data.email, now.toISOString()).run();
  await audit(env, 'settings', `operator:${who.data.email}`, 'settlement.updated', before ? '변경' : '최초 등록');
  return json({ ok: true, settlement: value });
}

// ---------- 관리자: PG·상점관리 (EKODIPAY-ADMIN-MERCHANTS-001, 2026-12-13, #12046 2단계) ----------
// 유형·무형·구독 3개 상점의 상태를 한 화면에 보여 준다. 두 가지를 반드시 구분한다.
//  • 계약 진행(사용자 제공): 최고관리자가 토스와의 진행 상황을 기록하는 메모. 결제 가능 여부에 아무 영향이 없다.
//  • 실제 승인·운영 상태(설정 확인): Worker 설정(EKODIPAY_MERCHANTS approved·키)으로 서버가 판정한 값. 이것만 결제를 연다.
// 키 값은 절대 내려보내지 않는다. 승인 표시·키 등록은 Human Gate(최고관리자가 토스 승인 확인 후 설정)로만 바뀐다.
export const CATEGORY_LABELS = Object.freeze({ physical: '유형상품 · 일반결제', digital: '무형상품 · 일반결제', billing: '구독상품 · 자동결제(빌링)' });
export const MISSING_LABELS = Object.freeze({
  'payments-disabled': '결제 사용 설정 꺼짐', 'toss-client-key': '클라이언트 키 미등록', 'toss-secret-key': '시크릿 키 미등록',
  'key-mode-mismatch': '테스트·운영 키 혼용', 'key-type-mismatch': '결제위젯·API 키 짝 불일치', 'isolated-staging': '스테이징 환경',
  'physical-merchant-not-registered': '유형 상점 미등록', 'digital-merchant-not-registered': '무형 상점아이디 미등록', 'billing-merchant-not-registered': '구독(빌링) 상점아이디 미등록',
  'merchant-owner-not-ekodibiz': '상점 소유자가 에코디비즈가 아님', 'merchant-category-mismatch': '상점 유형 불일치', 'general-payment-contract-missing': '일반결제 계약이 아님',
  'billing-contract-missing': '빌링 계약이 아님', 'physical-goods-mid-not-allowed': '실물 전용 상점아이디 사용 불가', 'duplicate-mid-across-categories': '다른 유형과 상점아이디 중복',
  'merchant-key-reused-across-categories': '다른 유형과 키 재사용', 'pg-approval-not-verified': '토스 승인 확인 전(approved 미기록)', 'unknown-merchant-profile': '상점 프로필 없음',
});
const DECLARED_KEY = c => `contract_declared_${c}`;
// 2026-12-12 사용자 제공 기준(지시서 3장). 저장된 기록이 없을 때의 초기값이며 결제 판정에는 쓰지 않는다.
const DECLARED_DEFAULT = Object.freeze({ physical: 'active', digital: 'reviewing', billing: 'preparing' });
export const MERCHANT_CHECKLIST = Object.freeze({
  physical: ['상점아이디 q_ekodib62hb 계약 사용 중', '정산계좌 토스 상점관리자 등록 확인'],
  digital: ['토스 무형상품 심사 승인', '무형 전용 상점아이디·API 키 발급', 'EKODIPAY_MERCHANTS.digital 등록(product general)', '키 등록 TOSS_CLIENT_KEY__DIGITAL / TOSS_SECRET_KEY__DIGITAL', '승인 확인 후 approved: true 기록'],
  billing: ['토스 자동결제(빌링) 신청·심사', '구독 전용 상점아이디·API 키 발급', 'EKODIPAY_MERCHANTS.billing 등록(product billing)', '키 등록 TOSS_CLIENT_KEY__BILLING / TOSS_SECRET_KEY__BILLING', '승인 확인 후 approved: true 기록'],
});
export const TOSS_LINKS = Object.freeze({
  onboarding: 'https://onboarding.tosspayments.com/registration/business-registration-number?from=inbound',
  billingGuide: 'https://docs.tosspayments.com/guides/v2/billing/integration',
});
async function readDeclared(env) {
  const out = {};
  for (const c of ekodipay.GOODS_CATEGORIES) {
    let v = null;
    try { v = JSON.parse(await readSetting(env, DECLARED_KEY(c)) || 'null'); } catch { v = null; }
    const status = Object.hasOwn(ekodipay.CONTRACT_STATES, v?.status) ? v.status : DECLARED_DEFAULT[c];
    out[c] = { status, label: ekodipay.CONTRACT_STATES[status], note: clean(v?.note, 200), updatedBy: clean(v?.by, 120), updatedAt: clean(v?.at, 40), source: v ? 'operator' : 'owner-brief-2026-12-12' };
  }
  return out;
}
export async function listMerchants(env, request, { fetcher = fetch } = {}) {
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const declared = await readDeclared(env);
  const rows = ekodipay.categoryOverview(env).map(o => ({
    category: o.category, name: CATEGORY_LABELS[o.category], profile: o.profile, mid: o.mid, label: o.label,
    declared: declared[o.category],
    verified: { approved: o.approved, contract: o.contract, contractLabel: o.contractLabel },
    state: o.live ? 'live' : o.sandbox ? 'sandbox' : 'closed', mode: o.mode,
    missing: o.missing.map(code => ({ code, label: MISSING_LABELS[code] || code })),
    checklist: MERCHANT_CHECKLIST[o.category],
    mismatch: declared[o.category].status === 'active' && !o.approved,
  }));
  return json({ ok: true, merchants: rows, contractStates: ekodipay.CONTRACT_STATES, links: TOSS_LINKS,
    note: '계약 진행은 기록용입니다. 실결제는 토스 승인 확인 후 최고관리자가 설정(approved)을 기록해야 열립니다.' });
}
export async function saveDeclaredContract(env, request, { fetcher = fetch, now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const b = await body(request);
  const category = String(b.category || ''), status = String(b.status || '');
  if (!ekodipay.GOODS_CATEGORIES.includes(category)) return json({ error: '상품 유형을 확인해 주세요.' }, 400);
  if (!Object.hasOwn(ekodipay.CONTRACT_STATES, status)) return json({ error: '계약 진행 상태를 확인해 주세요.' }, 400);
  const note = clean(b.note, 200);
  const value = JSON.stringify({ status, note, by: who.data.email, at: now.toISOString() });
  await env.DB.prepare('INSERT INTO ekodipay_link_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at')
    .bind(DECLARED_KEY(category), value, who.data.email, now.toISOString()).run();
  await audit(env, 'merchants', `operator:${who.data.email}`, 'contract.declared', { category, status });
  return json({ ok: true, category, status, label: ekodipay.CONTRACT_STATES[status], affectsPayment: false });
}

// ---------- 관리자: 토스와 대조 (EKODIPAY-LINK-007, 2026-12-12) ----------
// 토스 상점관리자에서 직접 취소한 건 등으로 장부와 토스 상태가 달라지는 것을 바로잡는다.
// 토스에는 조회(GET)만 한다 — 돈은 움직이지 않는다. 최근 90일 결제 완료 건 최대 100건.
export async function reconcileLinkPayments(env, request, { fetcher = fetch, toss = ekodipay.tossRequest, now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const since = new Date(now.getTime() - 90 * 86400e3).toISOString();
  const rows = (await env.DB.prepare(`SELECT p.id, p.payment_key, p.amount, p.link_id, l.profile FROM ekodipay_link_payments p JOIN ekodipay_links l ON l.id=p.link_id
    WHERE p.status='paid' AND p.payment_key IS NOT NULL AND p.updated_at >= ? ORDER BY p.updated_at DESC LIMIT 100`).bind(since).all()).results || [];
  const out = { checked: 0, matched: 0, canceled: [], attention: [], errors: 0 };
  for (const row of rows) {
    const ready = linkReadiness(env, { profileId: row.profile, operation: 'existing' });
    if (!ready.ready) { out.errors += 1; continue; }
    let t = null;
    try { t = await toss(env, ready.profile, `/v1/payments/${encodeURIComponent(row.payment_key)}`, {}); } catch { out.errors += 1; continue; }
    out.checked += 1;
    if (t?.orderId && t.orderId !== row.id) { out.attention.push({ orderId: row.id, reason: '주문번호 불일치' }); continue; }
    if (t?.status === 'DONE' && Math.trunc(Number(t.totalAmount)) === Number(row.amount)) { out.matched += 1; continue; }
    if (t?.status === 'CANCELED') {
      const r = await env.DB.prepare(`UPDATE ekodipay_link_payments SET status='canceled', updated_at=? WHERE id=? AND status='paid'`).bind(now.toISOString(), row.id).run();
      if (r.meta?.changes === 1) { out.canceled.push(row.id); await audit(env, row.id, `operator:${who.data.email}`, 'payment.canceled_external', '토스에서 취소 확인(대조)'); }
      continue;
    }
    out.attention.push({ orderId: row.id, reason: t?.status === 'PARTIAL_CANCELED' ? '부분 취소됨 — 토스 상점관리자 확인' : `토스 상태 ${clean(t?.status, 30) || '알 수 없음'}` });
    await audit(env, row.id, `operator:${who.data.email}`, 'payment.reconcile_attention', clean(t?.status, 30));
  }
  await audit(env, 'reconcile', `operator:${who.data.email}`, 'payments.reconciled', { checked: out.checked, canceled: out.canceled.length, attention: out.attention.length, errors: out.errors });
  return json({ ok: true, ...out });
}

// ---------- 관리자: 결제 취소·환불 (EKODIPAY-LINK-003, 2026-12-12 소유자 승인) ----------
// 전액 취소만 지원. 토스 멱등키로 이중 취소를 막고, 토스 응답이 CANCELED 일 때만 장부를 '취소'로 바꾼다.
// 1회용 링크는 취소 후에도 다시 열지 않는다(같은 링크 재결제 혼선 방지) — 필요하면 새 링크를 만든다.
export async function cancelLinkPayment(env, request, { fetcher = fetch, toss = ekodipay.tossRequest, now = new Date() } = {}) {
  if (!sameOrigin(request)) return json({ error: '허용되지 않은 요청입니다.' }, 403);
  const who = await linkOperator(request, env, fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const b = await body(request);
  const orderId = String(b.orderId || '');
  const reason = clean(b.reason, 200);
  if (!ORDER_ID.test(orderId)) return json({ error: '결제 건을 찾지 못했습니다.' }, 400);
  if (reason.length < 2) return json({ error: '취소 사유를 입력해 주세요.' }, 400);
  const pay = await env.DB.prepare('SELECT * FROM ekodipay_link_payments WHERE id=?').bind(orderId).first();
  if (!pay) return json({ error: '결제 건을 찾지 못했습니다.' }, 404);
  if (pay.status === 'canceled') return json({ error: '이미 취소된 결제입니다.' }, 409);
  if (pay.status !== 'paid' || !pay.payment_key) return json({ error: '결제 완료된 건만 취소할 수 있습니다.' }, 409);
  if (/가상계좌/.test(pay.payment_method || '')) return json({ error: '가상계좌 결제는 환불받을 계좌가 필요해 토스 상점관리자에서 취소해 주세요.' }, 409);
  const owner = await env.DB.prepare('SELECT profile FROM ekodipay_links WHERE id=?').bind(pay.link_id).first();
  const ready = linkReadiness(env, { profileId: owner?.profile || '', operation: 'existing' });
  if (!ready.ready) return json({ error: '결제 연결이 준비되지 않아 취소할 수 없습니다.' }, 503);
  const actor = `operator:${who.data.email}`;
  let result = null;
  try {
    result = await toss(env, ready.profile, `/v1/payments/${encodeURIComponent(pay.payment_key)}/cancel`, { method: 'POST', body: { cancelReason: reason }, idempotencyKey: `paylink-cancel-${orderId}` });
  } catch (error) {
    if (error?.code === 'ALREADY_CANCELED_PAYMENT') result = await toss(env, ready.profile, `/v1/payments/${encodeURIComponent(pay.payment_key)}`, {}).catch(() => null);
    if (!result) { await audit(env, orderId, actor, 'payment.cancel_failed', { code: error?.code }); return json({ error: `토스 결제 취소 실패: ${clean(error?.message, 200) || '다시 시도해 주세요.'}` }, 502); }
  }
  if (result.status !== 'CANCELED' || (result.orderId && result.orderId !== orderId)) {
    await audit(env, orderId, actor, 'payment.cancel_unconfirmed', { status: result.status });
    return json({ error: '토스에서 전액 취소가 확인되지 않았습니다. 토스 상점관리자에서 상태를 확인해 주세요.' }, 502);
  }
  await env.DB.prepare(`UPDATE ekodipay_link_payments SET status='canceled', updated_at=? WHERE id=? AND status='paid'`).bind(now.toISOString(), orderId).run();
  await audit(env, orderId, actor, 'payment.canceled', reason);
  try {
    const link = await env.DB.prepare('SELECT title FROM ekodipay_links WHERE id=?').bind(pay.link_id).first();
    await env.OPERATOR_NOTIFY?.notify?.({ source: 'ekodipay', subject: `결제링크 결제 취소 · ${won(pay.amount)}`,
      lines: [`${clean(link?.title, 60)} · ${won(pay.amount)} 환불 처리`], link: `${ORIGIN}${LINK_BASE}/admin` });
  } catch { /* 알림 실패가 취소를 되돌리지 않는다 */ }
  return json({ ok: true, orderId, status: 'canceled' });
}

export async function notifyPaid(env, link, pay) {
  try {
    if (!env.OPERATOR_NOTIFY?.notify || !link) return;
    const payer = pay?.id ? await env.DB.prepare('SELECT name FROM ekodipay_link_payers WHERE order_id=?').bind(pay.id).first().catch(() => null) : null;
    await env.OPERATOR_NOTIFY.notify({
      source: 'ekodipay', subject: `결제링크 결제 완료 · ${won(pay.amount)}`,
      lines: [`${clean(link.title, 60)} · ${won(pay.amount)} · ${clean(pay.payment_method, 20) || '결제'}`, `판매 사이트: ${LINK_SITES[link.site] || link.site}`, ...(payer?.name ? [`결제자: ${maskPayerName(payer.name)} (이름·연락처는 관리 화면에서 확인)`] : [])],
      link: `${ORIGIN}${LINK_BASE}/admin`,
    });
  } catch { /* 알림 실패가 결제 완료를 되돌리지 않는다 */ }
}

// ---------- 화면 ----------
const STYLE = `.tablewrap{overflow-x:auto}.tablewrap table{width:100%;border-collapse:collapse;font-size:14px}.tablewrap th,.tablewrap td{border-bottom:1px solid #e2e8e4;padding:7px 6px;text-align:left;vertical-align:top}.tabs{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.tabs button{border:1px solid #c9d6cf;background:#fff;border-radius:999px;padding:7px 14px;font-weight:700;cursor:pointer}.tabs button[aria-pressed=true]{background:#174c3c;color:#fff;border-color:#174c3c}.tab-off{display:none!important}.check{display:block;margin:8px 2px;font-size:.95rem}.check input{margin-right:6px}body{margin:0;font-family:system-ui,-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:#f3f6f4;color:#14201b;line-height:1.4}p{margin:4px 0}h2{font-size:1.05rem;margin:14px 2px 6px}
main{max-width:560px;margin:0 auto;padding:12px 8px 32px}h1{font-size:1.2rem;margin:4px 0 2px}.eyebrow{font-size:12px;font-weight:800;color:#0b7a58;letter-spacing:.04em}
.card{background:#fff;border-radius:12px;padding:12px;margin:8px 0;box-shadow:0 1px 3px #0001}.row{display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-bottom:1px solid #eef2ef}
.total{font-size:1.25rem}.button{display:inline-block;width:100%;box-sizing:border-box;text-align:center;padding:12px;border-radius:10px;border:0;background:#174a3c;color:#fff;font-size:1rem;font-weight:700;text-decoration:none;cursor:pointer}
.button[disabled]{opacity:.5}.msg{color:#b42318;min-height:1.2em}small,.muted{color:#5b6b64}p.muted{font-size:13px;line-height:1.4}.inapp{font-size:13px;margin:8px 0;padding:8px 10px;border-radius:8px;background:#fff8e6;color:#5b4a10}.inapp a{font-weight:700;color:#174a3c}
.seller{font-size:12px;color:#5b6b64;line-height:1.55;margin-top:12px}
label{display:block;font-size:14px;font-weight:700;margin:6px 0 2px}input,select,textarea{width:100%;box-sizing:border-box;padding:8px;border:1px solid #cdd9d2;border-radius:8px;font:inherit}
.f{display:grid;grid-template-columns:6.2em 1fr;align-items:center;gap:6px;margin:5px 0}.f label{margin:0;font-size:13.5px}.f small{grid-column:1/-1;font-size:12px;line-height:1.35}
.settle{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.settle b{flex:1;min-width:10em}.settle button{padding:6px 10px;border-radius:8px;border:1px solid #cad6cc;background:#fff;font:inherit;font-size:13px;cursor:pointer}
.links{display:grid;gap:8px}.link-card{background:#fff;border-radius:12px;padding:10px 12px;box-shadow:0 1px 3px #0001}.tag{display:inline-block;font-size:12px;padding:2px 8px;border-radius:8px;background:#e6f6f0;color:#0b7a58;font-weight:700}
.tag.off{background:#f1f1f1;color:#666}.link-card h3{margin:4px 0;font-size:1rem}.actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.actions .primary{background:#174a3c!important;color:#fff!important;border-color:#174a3c!important}.actions button,.actions a{padding:6px 10px;border-radius:9px;border:1px solid #cad6cc;background:#fff;font:inherit;font-size:14px;cursor:pointer;color:#14201b;text-decoration:none}
.more summary{cursor:pointer;font-weight:700;font-size:14px;padding:6px 0;color:#174a3c}.more[open] summary{margin-bottom:4px}
.made{border:2px solid #0b7a58}.actions.big button{flex:1 1 30%;padding:12px 8px;font-size:15px;font-weight:700}#madeShare{background:#174a3c!important;color:#fff!important;border-color:#174a3c!important}
.mini{margin-left:6px;padding:4px 10px;border-radius:8px;border:1px solid #cad6cc;background:#fff;font:inherit;font-size:13px;font-weight:600;cursor:pointer;vertical-align:middle}.month-table{margin:10px 0}#months select{margin-bottom:6px}#months button{margin-top:8px;padding:10px 14px;border-radius:10px;border:1px solid #cad6cc;background:#fff;font:inherit;cursor:pointer}
.pay-line{margin-top:6px}.pay-line .cancel{margin-left:6px;padding:4px 10px;border-radius:8px;border:1px solid #e3b4ae;background:#fff5f4;color:#b42318;font:inherit;font-size:13px;cursor:pointer}
.unfinished{margin-top:4px;font-size:13px;color:#8a5a00;background:#fff8e6;border-radius:8px;padding:4px 8px}.filters{display:grid;grid-template-columns:1fr auto;gap:6px;margin:0 0 8px}
.qr-full{position:fixed;inset:0;z-index:50;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;text-align:center}.qr-full b{font-size:1.2rem}.qr-full-amount{font-size:1.6rem;font-weight:800;color:#174a3c}.qr-full-code img,.qr-full-code canvas{max-width:80vmin;height:auto}
.qr{width:160px;margin-top:10px}.qr img,.qr canvas{width:100%;height:auto}code{word-break:break-all;font-size:12px;background:#f6f8f5;padding:6px;border-radius:6px;display:block}`;

function sellerBlock() {
  return `<p class="seller">판매자 ${esc(SELLER.name)} · 사업자등록번호 ${esc(SELLER.bizNo)} · 통신판매업 ${esc(SELLER.mailOrderNo)}<br>${esc(SELLER.address)} · 문의·취소 ${esc(SELLER.phone)}<br>결제는 토스페이먼츠로 안전하게 처리되며, 에코디는 카드 정보를 저장하지 않습니다.</p>`;
}
function page(title, inner, n, script = '', extraHead = '') {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · 에코디페이</title><style>${STYLE}</style>${extraHead}</head>
<body><main><div class="eyebrow">EKODI PAY · 결제링크</div>${inner}</main>${script ? `<script nonce="${n}">(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n${script}})();</script>` : ''}</body></html>`;
}

/* 고객 결제 화면 스크립트: 로그인 없이 서버에 결제 주문을 만들고 토스 결제창을 연다. */
function payClient() {
  const $ = id => document.getElementById(id);
  const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
  const link = document.body.dataset.link || $('pay').dataset.link;
  const msg = t => { $('msg').textContent = t; };
  let data = null, widgets = null;
  async function start() {
    const r = await fetch('/ekodipay/link/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ link }) });
    data = await r.json().catch(() => ({}));
    if (!r.ok) { msg(data.error || '결제를 준비하지 못했습니다.'); return; }
    if (typeof window.TossPayments !== 'function') { msg('결제 모듈을 불러오지 못했습니다. 새로고침해 주세요.'); return; }
    if (/^(test|live)_gck_/.test(String(data.clientKey || ''))) {
      widgets = window.TossPayments(data.clientKey).widgets({ customerKey: data.customerKey || 'ANONYMOUS' });
      await widgets.setAmount({ currency: 'KRW', value: data.amount });
      await Promise.all([widgets.renderPaymentMethods({ selector: '#methods', variantKey: data.widgetVariant || 'qtin' }), widgets.renderAgreement({ selector: '#agreement', variantKey: 'AGREEMENT' })]);
    }
    $('pay').textContent = won(data.amount) + ' 결제하기'; $('pay').disabled = false;
  }
  $('pay').addEventListener('click', async () => {
    if (!data) return;
    $('pay').disabled = true; msg('');
    if ($('payerName')) {
      const name = $('payerName').value.trim(), phone = $('payerPhone').value.replace(/[^0-9]/g, '');
      if (!name) { msg('결제자 이름을 입력해 주세요.'); $('pay').disabled = false; $('payerName').focus(); return; }
      if (!/^0\d{8,10}$/.test(phone)) { msg('연락처를 숫자로 정확히 입력해 주세요.'); $('pay').disabled = false; $('payerPhone').focus(); return; }
      const s = await fetch('/ekodipay/link/api/payer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId: data.orderId, name, phone, memo: $('payerMemo').value }) }).catch(() => null);
      if (!s || !s.ok) { const e = s ? await s.json().catch(() => ({})) : {}; msg(e.error || '결제자 정보를 저장하지 못했습니다. 다시 눌러 주세요.'); $('pay').disabled = false; return; }
    }
    const req = { orderId: data.orderId, orderName: data.orderName, successUrl: data.successUrl, failUrl: data.failUrl };
    try {
      if (widgets) await widgets.requestPayment(req);
      else await window.TossPayments(data.clientKey).payment({ customerKey: 'ANONYMOUS' }).requestPayment({ ...req, method: 'CARD', amount: { currency: 'KRW', value: data.amount } });
    } catch (e) { msg(e?.message || '결제를 진행하지 못했습니다.'); $('pay').disabled = false; }
  });
  // 카카오톡·인스타그램 등 앱 안 브라우저에서 카드사 앱 이동이 막힐 때를 위한 탈출구 (EKODIPAY-LINK-010)
  const ua = navigator.userAgent || '';
  const box = $('inapp');
  if (box && /KAKAOTALK/i.test(ua)) {
    box.hidden = false;
    const a = document.createElement('a');
    a.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href);
    a.textContent = '휴대폰 기본 브라우저로 열기';
    box.append('결제가 넘어가지 않으면 → ', a);
  } else if (box && /Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(ua)) {
    box.hidden = false;
    box.textContent = '결제가 넘어가지 않으면 화면 오른쪽 위 메뉴(⋮ 또는 …)에서 「다른 브라우저로 열기」를 눌러 주세요.';
  }
  start().catch(() => msg('결제를 준비하지 못했습니다. 새로고침해 주세요.'));
}

export async function renderPayPage(env, id, { now = new Date() } = {}) {
  const n = nonce();
  const link = LINK_ID.test(id) ? await env.DB.prepare('SELECT * FROM ekodipay_links WHERE id=?').bind(id).first() : null;
  const state = linkState(link, now);
  if (state !== 'active') {
    return html(page('결제 링크', `<h1>결제할 수 없는 링크입니다</h1><div class="card"><p>${esc(stateMessage(state))}</p></div>${sellerBlock()}`, n), n, state === 'missing' ? 404 : 410);
  }
  const r0 = linkReadiness(env, { profileId: link.profile });
  const ready = { ...r0, ready: r0.ready && goodsMatch(link, r0.profile, env) };
  const inner = `<h1>${esc(link.title)}</h1>${link.description ? `<p class="muted">${esc(link.description)}</p>` : ''}
<div class="card"><div class="row total"><span>결제 금액</span><b>${won(link.amount)}</b></div><small>${esc(LINK_SITES[link.site] || '')} · ${esc(GOODS_TYPES[linkGoods(link)] || '')} · 회원가입 없이 바로 결제할 수 있습니다.</small></div>
${ready.ready && await asksPayer(env, link.id) ? `<div class="card" id="payer"><b>결제자 정보</b><div class="f"><label for="payerName">이름</label><input id="payerName" maxlength="30" autocomplete="name" required placeholder="예: 홍길동"></div><div class="f"><label for="payerPhone">연락처</label><input id="payerPhone" inputmode="tel" autocomplete="tel" maxlength="16" required placeholder="010-1234-5678"></div><div class="f"><label for="payerMemo">메모</label><input id="payerMemo" maxlength="100" placeholder="선택 · 예: 소속, 참가자 이름"></div><small>이름·연락처는 판매자가 결제 확인과 연락에만 사용합니다.</small></div>` : ''}
${ready.ready ? `<div id="methods"></div><div id="agreement"></div><p class="msg" id="msg"></p><button type="button" class="button" id="pay" data-link="${esc(link.id)}" disabled>결제 준비 중</button>
<p class="inapp" id="inapp" hidden></p>
<script src="https://js.tosspayments.com/v2/standard"></script>` : `<div class="card"><p class="msg">결제 준비 중입니다. 판매자에게 문의해 주세요.</p></div>`}
${sellerBlock()}`;
  return html(page(link.title, inner, n, ready.ready ? `(${payClient.toString()})();` : ''), n);
}

export function renderResult(r) {
  const n = nonce();
  const inner = r.ok
    ? `<h1>결제가 완료되었습니다</h1><div class="card"><p><b>${esc(r.payment.order_name)}</b></p><div class="row"><span>결제 금액</span><b>${won(r.payment.amount)}</b></div><div class="row"><span>결제 수단</span><b>${esc(r.payment.payment_method || '')}</b></div><div class="row"><span>주문번호</span><b>${esc(r.payment.id)}</b></div>${r.payment.receipt_url ? `<p><a href="${esc(r.payment.receipt_url)}" rel="noopener" target="_blank">결제 영수증 보기</a></p>` : ''}<p>판매자에게 결제 완료가 바로 전달되었습니다. 감사합니다.</p></div><div class="card"><p><b>청계면 동네 매장 할인·적립</b></p><p class="muted">청계면상인회 매장에서 쓰는 할인 쿠폰과 적립금을 청계패스에서 볼 수 있습니다.</p><p><a href="https://ekodi.kr/cgma/my/pass">청계패스 쿠폰 보기 →</a></p></div>${sellerBlock()}`
    : `<h1>결제를 완료하지 못했습니다</h1><div class="card"><p class="msg">${esc(r.message)}</p><p>카드 승인이 되지 않았다면 비용은 청구되지 않습니다. 받은 결제 링크에서 다시 시도해 주세요.</p></div>${sellerBlock()}`;
  return html(page(r.ok ? '결제 완료' : '결제 확인 필요', inner, n), n, r.ok ? 200 : 409);
}

/* 관리자 화면 스크립트: EKODI 로그인 세션으로 결제링크를 만들고 링크·QR·버튼 코드를 복사한다. */
function adminClient() {
  const $ = id => document.getElementById(id);
  const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';
  const STATE = { active: '결제 가능', used: '결제 완료(1회)', expired: '기간 만료', closed: '마감' };
  const SB = 'https://renzehysxirjilvdxacv.supabase.co', SB_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_', HANDOFF = 'ekodipay.link.session.v1';
  // 로그인 센터(site=pay)는 돌아올 때 #ekodi_token 1회용 인증표를 붙인다. 이를 확인해 이 화면 세션으로 쓴다.
  function token() {
    for (const [store, key] of [[localStorage, 'sb-renzehysxirjilvdxacv-auth-token'], [sessionStorage, HANDOFF]]) {
      try { const raw = JSON.parse(store.getItem(key) || 'null'); const s = raw?.currentSession || raw?.session || raw;
        if (s?.access_token && Number(s.expires_at || 0) * 1000 > Date.now() + 30000) return s.access_token; } catch { /* 다음 저장소 */ }
    }
    return '';
  }
  async function consumeHandoff() {
    const params = new URLSearchParams(location.hash.slice(1));
    const handoff = params.get('ekodi_token');
    if (!location.hash) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (!handoff) return;
    try {
      const r = await fetch(SB + '/auth/v1/verify', { method: 'POST', headers: { apikey: SB_KEY, 'content-type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ token_hash: handoff, type: params.get('ekodi_type') || 'email' }) });
      const out = await r.json().catch(() => null);
      if (r.ok && out?.access_token) sessionStorage.setItem(HANDOFF, JSON.stringify({ access_token: out.access_token, expires_at: Math.floor(Date.now() / 1000) + Number(out.expires_in || 3600) }));
    } catch { /* 저장된 로그인 세션으로 계속 */ }
  }
  const msg = t => { $('msg').textContent = t; };
  const api = (path, opt = {}) => fetch('/ekodipay/link/api' + path, { ...opt, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token() } });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  async function copy(text, done) { try { await navigator.clipboard.writeText(text); msg(done); } catch { window.prompt('복사해서 사용하세요', text); } }
  // 휴대폰 공유창(카카오톡·문자 등)을 바로 연다. 공유창이 없는 PC에서는 링크를 복사한다.
  async function share(l) {
    const text = `${l.title} ${won(l.amount)} 결제 링크입니다. 앱 설치나 회원가입 없이 바로 결제할 수 있습니다.`;
    if (navigator.share) { try { await navigator.share({ title: l.title, text, url: l.url }); msg('공유했습니다.'); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    copy(`${text}\n${l.url}`, '공유창이 없어 안내문과 링크를 복사했습니다. 카카오톡·문자에 붙여 넣으세요.');
  }
  // 매장·현장 결제용: QR을 화면 가득 크게 (EKODIPAY-LINK-010). 화면을 누르면 닫힌다.
  function bigQr(l) {
    if (!window.QRCode) { msg('QR 모듈을 불러오지 못했습니다.'); return; }
    const o = el('div', 'qr-full'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'QR 크게 보기');
    const box = el('div', 'qr-full-code');
    o.append(el('b', '', l.title), el('div', 'qr-full-amount', won(l.amount)), box, el('small', '', '휴대폰 카메라로 찍으면 바로 결제 화면이 열립니다 · 화면을 누르면 닫힙니다'));
    const side = Math.min(window.innerWidth, window.innerHeight) * 0.72;
    new window.QRCode(box, { text: l.url, width: side, height: side });
    o.onclick = () => o.remove();
    document.body.append(o);
  }
  function showQr(box, url) { box.replaceChildren(); if (window.QRCode) new window.QRCode(box, { text: url, width: 320, height: 320 }); else msg('QR 모듈을 불러오지 못했습니다.'); }
  function showMade(l) {
    $('made').hidden = false; $('madeQrBox').replaceChildren();
    $('madeInfo').textContent = `${l.title} · ${won(l.amount)} · ${l.maxUses ? '1회용' : '여러 번 결제'}`;
    $('madeShare').onclick = () => share(l); $('madeCopy').onclick = () => copy(l.url, '링크를 복사했습니다.'); $('madeQr').onclick = () => bigQr(l);
    $('made').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  // 금액 미리보기(EKODIPAY-LINK-010): "33만"처럼 써도 원 단위로 바로 보여 준다.
  const parseWon = __PARSE_WON__;
  const amountInput = $('amount');
  if (amountInput) amountInput.addEventListener('input', () => {
    const v = parseWon(amountInput.value);
    $('amountPreview').textContent = amountInput.value.trim() ? (Number.isFinite(v) && v >= 100 ? `= ${won(v)}` : '금액을 숫자나 "33만"처럼 입력해 주세요') : '';
  });
  // 홈 화면에 추가(설치형 앱 없이 바로가기): 지원 브라우저는 버튼, 그 외에는 안내
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('installBtn').hidden = false; });
  $('installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => null); installEvt = null; $('installBtn').hidden = true; };
  // 같은 상품·금액으로 새 링크(EKODIPAY-LINK-011): 입력칸을 채워 주고, 만들기는 직접 누른다(자동 생성 없음).
  function reuse(l) {
    const f = $('create'); if (!f) return;
    $('title').value = l.title; $('amount').value = String(l.amount); $('amount').dispatchEvent(new Event('input'));
    if ($('description')) $('description').value = l.description || '';
    $('site').value = l.site; $('site').onchange?.();
    const g = $('goods'); if (g && [...g.options].some(o => o.value === l.goods && !o.disabled)) g.value = l.goods;
    if ($('maxUses')) $('maxUses').value = String(l.maxUses);
    if ($('askPayer')) $('askPayer').checked = !!l.askPayer;
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
    msg('이전 링크 내용을 채웠습니다. 확인 후 「결제링크 만들기」를 누르세요.');
  }
  // 목록 찾기·거르기(EKODIPAY-LINK-011)
  let allLinks = [];
  function filterLinks() {
    const q = ($('linkSearch')?.value || '').trim().toLowerCase(), k = $('linkFilter')?.value || 'all';
    const hit = l => (!q || `${l.title} ${l.siteName} ${l.amount}`.toLowerCase().includes(q))
      && (k === 'all' || (k === 'active' && l.status === 'active') || (k === 'paid' && l.payments.some(p => p.status === 'paid'))
        || (k === 'unfinished' && l.status === 'active' && l.unfinished?.count > 0) || (k === 'ended' && l.status !== 'active'));
    const shown = allLinks.filter(hit), list = $('list');
    list.replaceChildren(...shown.map(card));
    if (!allLinks.length) list.append(el('p', 'muted', '아직 만든 결제링크가 없습니다.'));
    else if (!shown.length) list.append(el('p', 'muted', '조건에 맞는 링크가 없습니다.'));
    const cnt = $('linkCount'); if (cnt) cnt.textContent = `${shown.length} / ${allLinks.length}개`;
  }
  function card(l) {
    const c = el('div', 'link-card');
    const head = el('div'); head.append(el('span', 'tag' + (l.status === 'active' ? '' : ' off'), STATE[l.status] || l.status), document.createTextNode(` ${l.siteName} · ${l.goodsName || ''}`));
    c.append(head, el('h3', '', l.title), el('div', 'row total', ''));
    c.lastChild.append(el('span', '', '금액'), el('b', '', won(l.amount)));
    c.append(el('small', '', `${l.maxUses ? '1회용' : '여러 번 결제'}${l.askPayer ? ' · 결제자 정보 받음' : ''} · 결제 ${l.paidCount}건 · 만료 ${String(l.expiresAt).slice(0, 10)}`));
    if (l.unfinished?.count && l.status === 'active') {
      const t = Date.parse(l.unfinished.last); const when = Number.isFinite(t) ? new Date(t + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ') : '';
      c.append(el('div', 'unfinished', `⚠ 결제창을 열었지만 끝내지 못한 시도 ${l.unfinished.count}회${when ? ` (마지막 ${when})` : ''} — 고객에게 다시 안내해 보세요`));
    }
    for (const p of l.payments.slice(0, 10)) {
      const line = el('div', 'pay-line muted', `${p.status === 'canceled' ? '↩ 취소됨' : '✔'} ${String(p.paidAt).replace('T', ' ').slice(0, 16)} · ${won(p.amount)} · ${p.method}`);
      if (p.payer) line.append(` · ${p.payer.name} ${p.payer.phone}${p.payer.memo ? ` (${p.payer.memo})` : ''}`);
      if (p.receipt) { const r = el('a', '', '영수증'); r.href = p.receipt; r.target = '_blank'; r.rel = 'noopener'; line.append(' · ', r); }
      if (p.refundable) {
        const x = el('button', 'cancel', '취소·환불'); x.type = 'button';
        x.onclick = async () => {
          const reason = window.prompt(`${won(p.amount)} 결제를 전액 취소하고 고객에게 환불합니다.\n취소 사유를 입력해 주세요.`);
          if (!reason || reason.trim().length < 2) { if (reason !== null) msg('취소 사유를 2자 이상 입력해 주세요.'); return; }
          if (!confirm(`정말 ${won(p.amount)}을 환불할까요? 되돌릴 수 없습니다.`)) return;
          x.disabled = true; msg('토스에 취소를 요청하는 중입니다…');
          const r = await api('/payments/cancel', { method: 'POST', body: JSON.stringify({ orderId: p.orderId, reason: reason.trim() }) });
          const d = await r.json().catch(() => ({}));
          msg(r.ok ? `${won(p.amount)} 취소·환불을 완료했습니다. 카드는 카드사 사정에 따라 영업일 기준 며칠 뒤 반영될 수 있습니다.` : d.error || '취소하지 못했습니다.');
          load();
        };
        line.append(' ', x);
      }
      c.append(line);
    }
    const acts = el('div', 'actions');
    const again = el('button', '', '다시 만들기'); again.type = 'button'; again.onclick = () => reuse(l);
    const b0 = el('button', 'primary', '공유하기'); b0.type = 'button'; b0.onclick = () => share(l);
    const b1 = el('button', '', '링크 복사'); b1.type = 'button'; b1.onclick = () => copy(l.url, '링크를 복사했습니다. 문자·카카오톡으로 보내세요.');
    const b2 = el('button', '', '버튼 코드 복사'); b2.type = 'button';
    b2.onclick = () => copy(`<a href="${l.url}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#174a3c;color:#fff;font-weight:700;text-decoration:none">${won(l.amount)} 결제하기</a>`, '홈페이지에 붙여 넣을 결제 버튼 코드를 복사했습니다.');
    const b3 = el('button', '', 'QR 크게'); b3.type = 'button';
    const qr = el('div', 'qr');
    b3.onclick = () => bigQr(l);
    const open = el('a', '', '결제화면 열기'); open.href = l.url; open.target = '_blank'; open.rel = 'noopener';
    acts.append(b0, b1, b3, open, b2);
    acts.append(again);
    if (l.status === 'active') {
      const b4 = el('button', '', '마감'); b4.type = 'button';
      b4.onclick = async () => { if (!confirm('이 결제링크를 마감할까요? 마감 후에는 결제할 수 없습니다.')) return; const r = await api('/links/close', { method: 'POST', body: JSON.stringify({ id: l.id }) }); const d = await r.json().catch(() => ({})); msg(r.ok ? '마감했습니다.' : d.error || '마감하지 못했습니다.'); load(); };
      acts.append(b4);
    }
    c.append(acts, qr);
    return c;
  }
  // 에코디공방 담당자 화면 등에서 ?site=&amount=&title= 로 열면 입력칸을 미리 채운다(로그인 왕복 동안 이 탭에만 보관). 금액은 관리자가 확인 후 만든다.
  const PREFILL = 'ekodipay.link.prefill.v1';
  try { const q = new URLSearchParams(location.search); if (q.has('amount') || q.has('title')) { sessionStorage.setItem(PREFILL, JSON.stringify({ site: q.get('site') || '', amount: q.get('amount') || '', title: q.get('title') || '' })); history.replaceState(null, '', location.pathname); } } catch { /* 저장소 없음 */ }
  function prefill() {
    try { const p = JSON.parse(sessionStorage.getItem(PREFILL) || 'null'); if (!p) return; sessionStorage.removeItem(PREFILL);
      if (/^\d{3,8}$/.test(p.amount)) $('amount').value = p.amount;
      if (p.title) $('title').value = String(p.title).slice(0, 80);
      if (p.site && [...$('site').options].some(o => o.value === p.site)) $('site').value = p.site; } catch { /* 무시 */ }
  }
  // 월별 정리 (EKODIPAY-LINK-004): 승인월 기준 사이트별 결제·취소·순매출, 재무 CSV 내려받기.
  function renderMonths(d) {
    const box = $('months'); box.replaceChildren();
    if (!d.months?.length) { box.append(el('p', 'muted', '아직 결제 내역이 없습니다.')); return; }
    const sel = el('select'); sel.id = 'monthPick'; sel.setAttribute('aria-label', '정리할 달');
    for (const m of d.months) { const o = el('option', '', m.month.replace('-', '년 ') + '월'); o.value = m.month; sel.append(o); }
    const table = el('div', 'month-table');
    const draw = () => {
      const m = d.months.find(x => x.month === sel.value) || d.months[0];
      table.replaceChildren();
      const head = el('div', 'row total'); head.append(el('span', '', '순매출(결제 − 취소)'), el('b', '', won(m.net))); table.append(head);
      table.append(el('small', '', `결제 ${m.paidCount}건 ${won(m.gross)} · 취소 ${m.canceledCount}건 ${won(m.canceled)}`));
      for (const site of m.sites) { const r = el('div', 'row'); r.append(el('span', '', site.siteName), el('span', '', `${won(site.net)} (결제 ${site.paidCount} · 취소 ${site.canceledCount})`)); table.append(r); }
    };
    sel.onchange = draw; draw();
    const btn = el('button', '', '이 달 매출 CSV 내려받기'); btn.type = 'button';
    btn.onclick = () => {
      const month = sel.value, rows = [['거래일시', '구분', '금액', '적요', '거래처', '분류', '거래번호', '결제수단']];
      const kst = iso => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? new Date(t + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : ''; };
      for (const l of d.links) for (const p of l.payments) {
        if (kst(p.paidAt).slice(0, 7) !== month) continue;
        rows.push([kst(p.paidAt), '입금', p.amount, `결제링크 · ${l.title}${p.payer ? ` · ${p.payer.name}` : ''}`, '토스페이먼츠(고객 결제)', l.siteName, p.orderId, p.method]);
        if (p.status === 'canceled') rows.push([kst(p.canceledAt), '출금', p.amount, `결제링크 취소 · ${l.title}`, '토스페이먼츠(고객 환불)', l.siteName, p.orderId + ':cancel', p.method]);
      }
      const cell = v => { const t = String(v ?? ''); return /^[=+\-@]/.test(t) ? `"'${t.replace(/"/g, '""')}"` : /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
      const blob = new Blob(['\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = el('a'); a.href = URL.createObjectURL(blob); a.download = `에코디페이-결제링크-${month}.csv`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      msg(`${month} 매출 ${rows.length - 1}행을 내려받았습니다. 재무 화면의 CSV 가져오기에 그대로 쓸 수 있습니다.`);
    };
    box.append(sel, table, btn);
  }
  async function load() {
    if (!token()) { $('gate').hidden = false; $('app').hidden = true; return; }
    const r = await api('/links'); const d = await r.json().catch(() => ({}));
    if (!r.ok) { $('gate').hidden = false; $('app').hidden = true; $('gateMsg').textContent = d.error || '권한을 확인하지 못했습니다.'; return; }
    $('gate').hidden = true; $('app').hidden = false; prefill();
    $('ready').textContent = d.payReady ? '실결제 준비 완료 · 상점 에코디비즈(실물 상품)' : '결제 준비 중(실결제 키 확인 필요)';
    // 상품 유형(EKODIPAY-LINK-008): 판매 사이트에 맞는 유형만, 상점이 준비 안 된 유형은 선택 불가로 표시
    const fillGoods = () => {
      const site = $('site').value, sel = $('goods'), prev = sel.value;
      sel.replaceChildren();
      for (const g of d.types?.[site] || ['physical']) {
        const ok = d.typeReady?.[g];
        const o = el('option', '', (d.goodsTypes?.[g] || g) + (ok ? '' : g === 'subscription' ? ' — 홈페이지 구독에서 진행' : ' — 전용 상점 준비 중'));
        o.value = g; o.disabled = !ok; sel.append(o);
      }
      const first = [...sel.options].find(o => !o.disabled && o.value === prev) || [...sel.options].find(o => !o.disabled);
      if (first) sel.value = first.value;
      const g = sel.value;
      $('goodsHint').textContent = !first ? '이 사이트의 상품 유형은 아직 결제를 받을 수 없습니다. 무형은 무형 전용 상점, 정기 구독은 홈페이지 구독 자동결제가 필요합니다.'
        : g === 'physical' ? '실물 상품 · 에코디비즈 실물 전용 상점으로 결제됩니다.' : g === 'digital' ? '무형 서비스 · 무형 전용 상점으로 결제됩니다.' : '';
      $('createBtn').disabled = !first;
    };
    $('site').onchange = fillGoods; fillGoods();
    renderMonths(d);
    $('reconcile').onclick = async () => {
      $('reconcile').disabled = true; msg('토스 결제 상태와 장부를 대조하는 중입니다…');
      const r = await api('/payments/reconcile', { method: 'POST', body: '{}' });
      const o = await r.json().catch(() => ({}));
      $('reconcile').disabled = false;
      if (!r.ok) { msg(o.error || '대조하지 못했습니다.'); return; }
      msg(`대조 완료: ${o.checked}건 확인 · 일치 ${o.matched}건` + (o.canceled.length ? ` · 토스에서 취소된 ${o.canceled.length}건을 장부에 반영` : '') + (o.attention.length ? ` · 확인 필요 ${o.attention.length}건(${o.attention.map(a => a.reason).join(', ')})` : '') + (o.errors ? ` · 조회 실패 ${o.errors}건` : ''));
      if (o.canceled.length) load();
    };
    $('settleText').textContent = d.settlement || '미등록 — 등록·수정을 눌러 정산받을 계좌를 입력하세요';
    $('settleEdit').onclick = async () => {
      const v = window.prompt('정산계좌(은행 계좌번호 예금주)를 입력하세요.\n예: 농협 000-0000-0000-00 에코디비즈 정찬균', d.settlement || '');
      if (v === null) return;
      const r = await api('/settings/settlement', { method: 'POST', body: JSON.stringify({ value: v }) });
      const out = await r.json().catch(() => ({}));
      msg(r.ok ? '정산계좌를 저장했습니다.' : out.error || '저장하지 못했습니다.'); if (r.ok) load();
    };
    allLinks = d.links; filterLinks();
    if ($('linkSearch')) $('linkSearch').oninput = filterLinks;
    if ($('linkFilter')) $('linkFilter').onchange = filterLinks;
    loadMerchants(); loadSubs(); loadReview(); loadCatalog();
  }
  // 관리자 탭 (EKODIPAY-ADMIN-TABS-001): 화면 위 탭으로 바로 이동. 주소 끝 #catalog 처럼 탭을 지정할 수 있다.
  const TAB_HELP = { link: '결제링크를 만들어 카카오톡·문자로 보내고, 만든 링크와 월별 매출을 봅니다.',
    catalog: '사이트마다 어떤 상품(유형·무형·구독)을 어느 상점으로 팔 수 있는지, 지금 판매 가능한지 한눈에 봅니다. 지금은 실물만 판매 가능하고 무형·구독은 토스 승인 대기입니다.',
    subs: '구독 요금제와 구독자, 월 반복매출을 보고 요금제 가격을 바꿉니다. 회계용 월별 CSV도 여기서 받습니다.',
    pg: '유형·무형·구독 3개 상점의 계약 진행과 실제 승인 상태를 봅니다.',
    review: '토스페이먼츠 구독상품 심사에 낼 항목을 하나씩 준비 상태로 기록합니다.' };
  function showTab(name) {
    if (!TAB_HELP[name]) name = 'link';
    for (const node of document.querySelectorAll('[data-tab]')) {
      const on = node.dataset.tab === name;
      node.classList.toggle('tab-off', !on);
      if (on && node.tagName === 'DETAILS') node.open = true;
    }
    for (const b of document.querySelectorAll('#adminTabs [data-go]')) b.setAttribute('aria-pressed', String(b.dataset.go === name));
    $('tabHelp').textContent = TAB_HELP[name];
    if (location.hash.slice(1) !== name) history.replaceState(null, '', name === 'link' ? location.pathname : '#' + name);
  }
  for (const b of document.querySelectorAll('#adminTabs [data-go]')) b.addEventListener('click', () => showTab(b.dataset.go));
  showTab(location.hash.slice(1));
  // 상품 분류 (EKODIPAY-CATALOG-001): 서버 현황 + 공개 목록(몰·서점) 건수. 못 읽으면 '연동 전'.
  async function publicCount(source) {
    try {
      if (source === 'mall-public') { const r = await fetch('/ekodimall/api/api/public/products'); if (!r.ok) return null; const d = await r.json(); return Array.isArray(d.products) ? d.products.length : null; }
      if (source === 'books-json') { const r = await fetch('/books/books.json'); if (!r.ok) return null; const d = await r.json(); return Array.isArray(d.books) ? d.books.filter(b => /digital|epub/i.test(JSON.stringify(b.format || ''))).length : null; }
    } catch { return null; }
    return null;
  }
  async function loadCatalog() {
    const box = $('catalogSites'); if (!box) return;
    const r = await sapi('/admin/catalog'); const d = await r.json().catch(() => ({}));
    if (!r.ok) { box.textContent = d.error || '상품 분류를 불러오지 못했습니다.'; return; }
    $('catalogMerchants').textContent = Object.values(d.merchants).map(m => `${m.name}: ${m.stateLabel}${m.contractLabel ? ' (' + m.contractLabel + ')' : ''}`).join(' · ') + (d.unclassified ? ` · 미분류 결제링크 ${d.unclassified}건` : '');
    const counts = {};
    for (const src of ['mall-public', 'books-json']) counts[src] = await publicCount(src);
    box.replaceChildren(...d.sites.map(s => {
      const c = el('div', 'link');
      const a = el('a', '', s.name); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; c.append(a);
      for (const row of s.rows) {
        const n = row.count != null ? row.count : (counts[s.source] != null ? counts[s.source] : null);
        c.append(el('div', 'muted', `${row.categoryName} · 상점 ${row.profile || '미등록'} · ${row.saleStateLabel} · 상품 ${n == null ? '연동 전' : n + '개'}`));
      }
      if (s.note) c.append(el('small', 'muted', s.note));
      return c;
    }));
  }
  // 구독 심사 준비센터 (EKODIPAY-REVIEW-CENTER-001)
  async function loadReview() {
    const box = $('reviewItems'); if (!box) return;
    const r = await sapi('/review'); const d = await r.json().catch(() => ({}));
    if (!r.ok) { box.textContent = d.error || '심사 준비 현황을 불러오지 못했습니다.'; return; }
    $('reviewProgress').textContent = `준비 ${d.progress.done}/${d.progress.total} · 판매자 ${d.seller.name} (${d.seller.bizNo})`;
    let group = '';
    box.replaceChildren(...d.items.flatMap(i => {
      const out = [];
      if (i.group !== group) { group = i.group; out.push(el('h3', '', group)); }
      const c = el('div', 'link');
      const title = el('b', '', i.label + (i.gate ? ' · 본인 진행' : ''));
      c.append(title);
      if (i.url) { const a = el('a', '', '확인하기'); a.href = i.url; a.target = '_blank'; a.rel = 'noopener'; c.append(' ', a); }
      const sel = document.createElement('select'); sel.setAttribute('aria-label', i.label + ' 상태');
      for (const [k, v] of Object.entries(d.states)) { const o = el('option', '', v); o.value = k; if (k === i.state) o.selected = true; sel.append(o); }
      sel.onchange = async () => {
        const note = window.prompt('메모(선택)', i.note || '') ?? i.note;
        const rr = await sapi('/review', { method: 'POST', body: JSON.stringify({ id: i.id, state: sel.value, note }) });
        const o = await rr.json().catch(() => ({})); msg(rr.ok ? '기록했습니다.' : o.error || '저장하지 못했습니다.'); loadReview();
      };
      c.append(el('div', 'settle'), sel);
      if (i.note) c.append(el('small', 'muted', '메모: ' + i.note));
      out.push(c); return out;
    }));
    $('reviewHist').replaceChildren(...(d.history.length ? d.history.map(h => el('div', 'muted', `${String(h.created_at).slice(0, 16).replace('T', ' ')} · ${h.actor} · ${h.detail}`)) : [el('p', 'muted', '아직 기록이 없습니다.')]));
  }
  // 구독관리 (EKODIPAY-SUBSCRIPTIONS-001): 실제 데이터만. 금액 계산은 서버가 한다.
  const sapi = (path, opt = {}) => fetch('/ekodipay/link/api/sub' + path, { ...opt, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token() } });
  async function loadSubs() {
    const box = $('subMetrics'); if (!box) return;
    const r = await sapi('/admin'); const d = await r.json().catch(() => ({}));
    if (!r.ok) { box.textContent = d.error || '구독 현황을 불러오지 못했습니다.'; return; }
    const m = d.metrics;
    box.textContent = `구독 상점: ${d.readiness.ready ? (d.readiness.sandbox ? '테스트 환경' : '실결제') : '닫힘(심사 전)'} · 이용 중 ${m.active} · 체험 ${m.trialing} · 결제실패 ${m.pastDue} · 해지 ${m.canceled} · 만료 ${m.expired} · 월 반복매출 ${won(m.mrr)} · 연 환산 ${won(m.arr)} · 토스 대조 일치 ${d.reconcile?.matched || 0} / 불일치 ${d.reconcile?.mismatch || 0}`;
    if (!$('ledgerBtn')) {
      const month = el('input'); month.type = 'month'; month.id = 'ledgerMonth'; month.value = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7); month.setAttribute('aria-label', '장부 월');
      const b = el('button', 'mini', '구독 매출 CSV(회계용)'); b.type = 'button'; b.id = 'ledgerBtn';
      b.onclick = async () => {
        const r = await sapi('/admin/ledger.csv?month=' + encodeURIComponent(month.value));
        if (!r.ok) { const o = await r.json().catch(() => ({})); msg(o.error || '내려받지 못했습니다.'); return; }
        const a = el('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `에코디페이-구독-${month.value}.csv`; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000); msg('구독 매출 CSV를 내려받았습니다. 재무 화면의 CSV 가져오기에 그대로 쓸 수 있습니다.');
      };
      box.after(month, b);
    }
    $('planList').replaceChildren(...(d.plans.length ? d.plans.map(p => el('div', 'link', `${p.siteName} · ${p.name} (${p.id}) · ${won(p.amount)}/${p.interval === 'year' ? '년' : '월'}${p.trialDays ? ' · 체험 ' + p.trialDays + '일' : ''}${p.active ? '' : ' · 판매중지'}`)) : [el('p', 'muted', '등록된 요금제가 없습니다.')]));
    $('subList').replaceChildren(...d.subscriptions.slice(0, 50).map(x => el('div', 'link', `${x.name} · ${x.ownerEmail || ''} · ${x.statusLabel} · 다음 결제 ${x.nextBillingAt ? String(x.nextBillingAt).slice(0, 10) : '-'}`)));
  }
  if ($('planForm')) $('planForm').addEventListener('submit', async e => {
    e.preventDefault();
    const amount = Number(String($('planAmount').value).replace(/[^0-9]/g, '')), trialDays = Number($('planTrial').value || 0);
    const r = await sapi('/admin/plans', { method: 'POST', body: JSON.stringify({ id: $('planId').value.trim(), site: $('planSite').value, name: $('planName').value.trim(), amount, interval: $('planInterval').value, trialDays }) });
    const o = await r.json().catch(() => ({})); msg(r.ok ? '요금제를 저장했습니다.' : o.error || '저장하지 못했습니다.'); if (r.ok) loadSubs();
  });
  // PG·상점관리 (EKODIPAY-ADMIN-MERCHANTS-001): 계약 진행(기록) ≠ 실제 승인(설정). 키 값은 받지 않는다.
  const STATE_TXT = { live: '실결제 가능', sandbox: '테스트만 가능', closed: '결제 닫힘' };
  async function loadMerchants() {
    const box = $('merchants'); if (!box) return;
    const r = await api('/merchants'); const d = await r.json().catch(() => ({}));
    if (!r.ok) { box.replaceChildren(el('p', 'muted', d.error || '상점 현황을 불러오지 못했습니다.')); return; }
    box.replaceChildren(...d.merchants.map(m => {
      const c = el('div', 'link merchant'); c.dataset.category = m.category;
      c.append(el('b', '', m.name), el('div', 'muted', '상점아이디 ' + (m.mid || '미등록') + (m.profile ? ' · 프로필 ' + m.profile : '')));
      const row = el('div', 'settle');
      row.append(el('span', '', '계약 진행(기록)'));
      const sel = document.createElement('select'); sel.setAttribute('aria-label', m.name + ' 계약 진행 상태');
      for (const [k, v] of Object.entries(d.contractStates)) { const o = el('option', '', v); o.value = k; if (k === m.declared.status) o.selected = true; sel.append(o); }
      sel.onchange = async () => {
        const note = window.prompt('메모(선택, 예: 12/12 심사 서류 제출)', m.declared.note || '') ?? m.declared.note;
        const rr = await api('/merchants/declared', { method: 'POST', body: JSON.stringify({ category: m.category, status: sel.value, note }) });
        const o = await rr.json().catch(() => ({})); msg(rr.ok ? '계약 진행 상태를 기록했습니다(결제 가능 여부는 바뀌지 않습니다).' : o.error || '저장하지 못했습니다.'); loadMerchants();
      };
      row.append(sel); c.append(row);
      c.append(el('div', '', '실제 승인(설정 확인): ' + (m.verified.approved ? '승인 확인됨' : '미확인') + ' · 운영 상태: ' + (STATE_TXT[m.state] || m.state)));
      if (m.mismatch) c.append(el('div', 'msg', '계약은 사용 중으로 기록됐지만 설정에 승인이 확인되지 않았습니다.'));
      if (m.missing.length) c.append(el('small', 'muted', '확인 필요: ' + m.missing.map(x => x.label).join(' · ')));
      if (m.declared.note) c.append(el('small', 'muted', '메모: ' + m.declared.note + (m.declared.updatedAt ? ' (' + m.declared.updatedAt.slice(0, 10) + ')' : '')));
      const ul = el('ul', 'muted'); for (const t of m.checklist) ul.append(el('li', '', t)); c.append(ul);
      return c;
    }));
  }
  $('create').addEventListener('submit', async e => {
    e.preventDefault(); msg('');
    const f = new FormData(e.target);
    const r = await api('/links', { method: 'POST', body: JSON.stringify({ title: f.get('title'), description: f.get('description'), amount: String(f.get('amount') || ''), site: f.get('site'), goods: f.get('goods'), maxUses: Number(f.get('maxUses')), days: Number(f.get('days')), askPayer: f.get('askPayer') === '1' }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { msg(d.error || '만들지 못했습니다.'); return; }
    e.target.reset(); $('site').onchange?.(); await load(); showMade(d.link); msg('');
  });
  consumeHandoff().then(load).catch(() => msg('불러오지 못했습니다. 새로고침해 주세요.'));
}

// 로그인 센터 복귀 주소: site=pay 의 허용 경로(/ekodipay/...)와 절대 주소여야 로그인 후 이 화면으로 돌아온다.
export const ADMIN_LOGIN_URL = '/auth/?site=pay&return_to=https%3A%2F%2Fekodi.kr%2Fekodipay%2Flink%2Fadmin';
export function renderAdmin() {
  const n = nonce();
  const options = Object.entries(LINK_SITES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  const inner = `<h1>결제링크 만들기</h1><p class="muted">상품명·금액만 넣고 만들기 → <b>공유하기</b>로 카카오톡·문자에 바로 보냅니다. 고객은 앱 설치·회원가입 없이 결제합니다. 상품은 실물·무형·구독으로 구분합니다.</p>
<section id="gate" class="card" hidden><p id="gateMsg">관리자 로그인이 필요합니다.</p><a class="button" id="loginLink" href="/auth/?site=pay&amp;return_to=https%3A%2F%2Fekodi.kr%2Fekodipay%2Flink%2Fadmin">로그인</a></section>
<section id="app" hidden><p><span class="tag" id="ready">확인 중…</span> <button type="button" id="installBtn" class="mini" hidden>홈 화면에 추가</button></p>
<nav class="tabs" id="adminTabs" aria-label="에코디페이 관리 메뉴"><button type="button" data-go="link" aria-pressed="true">결제링크</button><button type="button" data-go="catalog">상품 분류</button><button type="button" data-go="subs">구독관리</button><button type="button" data-go="pg">PG·상점</button><button type="button" data-go="review">심사 준비</button></nav>
<p id="tabHelp" class="muted"></p>
<form id="create" class="card" data-tab="link">
<div class="f"><label for="title">상품명</label><input id="title" name="title" maxlength="80" required placeholder="예: 성탄 현수막 인쇄비"></div>
<div class="f"><label for="amount">금액(원)</label><input id="amount" name="amount" inputmode="text" autocomplete="off" required placeholder="예: 33만 또는 330000 (부가세 포함)"><small id="amountPreview" aria-live="polite"></small></div>
<div class="f"><label for="site">판매 사이트</label><select id="site" name="site">${options}</select></div>
<div class="f"><label for="goods">상품 유형</label><select id="goods" name="goods"><option value="physical">실물 상품</option></select><small id="goodsHint">실물 상품은 지금 바로 결제받을 수 있습니다.</small></div>
<details class="more"><summary>더 보기 (설명 · 사용 방식 · 유효기간)</summary>
<div class="f"><label for="description">설명</label><input id="description" name="description" maxlength="300" placeholder="선택"></div>
<div class="f"><label for="maxUses">사용 방식</label><select id="maxUses" name="maxUses"><option value="1">1회용 (한 고객 한 번)</option><option value="0">여러 번 결제</option></select></div>
<div class="f"><label for="days">유효기간(일)</label><input id="days" name="days" inputmode="numeric" value="30"></div>
<label class="check"><input type="checkbox" id="askPayer" name="askPayer" value="1">결제자 이름·연락처 받기 <small>(회비·참가비처럼 여러 사람이 낼 때 누가 냈는지 확인)</small></label>
</details>
<p class="msg" id="msg" role="status"></p><button class="button" id="createBtn" type="submit">결제링크 만들기</button></form>
<section id="made" class="card made" data-tab="link" hidden><b>결제링크가 만들어졌습니다</b><div id="madeInfo" class="muted"></div><div class="actions big"><button type="button" id="madeShare">공유하기</button><button type="button" id="madeCopy">링크 복사</button><button type="button" id="madeQr">QR 보기</button></div><div id="madeQrBox" class="qr"></div></section>
<h2 data-tab="link">만든 결제링크 <small id="linkCount" class="muted"></small></h2>
<div class="filters" data-tab="link"><input id="linkSearch" type="search" placeholder="상품명·사이트·금액 찾기" aria-label="결제링크 찾기"><select id="linkFilter" aria-label="상태로 거르기"><option value="all">전체</option><option value="active">결제 가능</option><option value="paid">결제 들어온 링크</option><option value="unfinished">결제 미완료 시도 있음</option><option value="ended">마감·만료·완료</option></select></div>
<div id="list" class="links" data-tab="link"></div>
<details class="more card" data-tab="link"><summary>월별 정리 · 정산계좌 · 토스와 대조</summary>
<div class="settle"><span>정산계좌</span><b id="settleText">확인 중…</b><button type="button" id="settleEdit">등록·수정</button></div><small class="muted">토스페이먼츠가 결제대금을 수수료를 빼고 이 계좌로 정산합니다(토스 상점관리자에 등록된 계좌와 같아야 합니다).</small>
<h2>월별 정리 <button type="button" id="reconcile" class="mini">토스와 대조</button></h2><section id="months"></section>
<p class="muted">CSV는 결제·취소 기록(매출 장부)입니다. 실제 통장 입금은 토스 정산(수수료 차감)으로 따로 들어오므로, 재무에 통장 내역과 함께 올릴 때는 이중 집계되지 않게 분류를 구분하세요.</p>
</details>
<details class="more card" id="pgPanel" data-tab="pg"><summary>PG·상점관리 (유형·무형·구독 상점)</summary>
<p class="muted">계약 진행은 기록용 메모입니다. 실결제는 토스 승인을 확인한 뒤 최고관리자가 설정에 승인(approved)을 기록해야 열립니다.</p>
<div id="merchants" class="links"></div>
<p class="muted"><a id="tossOnboarding" href="https://onboarding.tosspayments.com/registration/business-registration-number?from=inbound" target="_blank" rel="noopener">토스페이먼츠 상점 신청</a> · <a href="https://docs.tosspayments.com/guides/v2/billing/integration" target="_blank" rel="noopener">자동결제(빌링) 연동 가이드</a></p>
</details>
<details class="more card" id="subPanel" data-tab="subs"><summary>구독관리 (요금제·구독자·반복매출)</summary>
<p class="muted">실제 구독 데이터만 집계합니다. 요금제 가격은 직접 정한 금액만 판매됩니다. 회원용 화면: <a href="/ekodipay/link/subscribe" target="_blank" rel="noopener">나의 구독</a></p>
<div id="subMetrics" class="muted">불러오는 중…</div>
<form id="planForm" class="settle"><input id="planId" placeholder="코드(예: homepage-basic)" aria-label="요금제 코드" required>
<select id="planSite" aria-label="서비스"><option value="homepage">에코디 홈페이지 제작</option><option value="church">교회 홈페이지 서비스</option><option value="ai">에코디AI</option><option value="office">에코디오피스</option><option value="marketing">에코디마케팅AI</option><option value="edu">에코디교육</option><option value="biz">에코디비즈</option><option value="studio">맞춤형 디자인·기능 스튜디오</option><option value="other">기타</option></select>
<input id="planName" placeholder="요금제 이름" aria-label="요금제 이름" required><input id="planAmount" inputmode="numeric" placeholder="금액(원)" aria-label="금액" required>
<select id="planInterval" aria-label="결제주기"><option value="month">월간</option><option value="year">연간</option></select>
<input id="planTrial" inputmode="numeric" placeholder="무료체험 일수(0 또는 8~60)" aria-label="무료체험 일수">
<button type="submit" class="mini">요금제 저장</button></form>
<div id="planList" class="links"></div><div id="subList" class="links"></div>
</details>
<details class="more card" id="catalogPanel" data-tab="catalog"><summary>상품 분류 (전 사이트 · 유형·무형·구독)</summary>
<p class="muted">사이트별 판매 상품의 유형, 결제 상점, 지금 판매 가능한지 보여 줍니다(읽기 전용). 읽지 못한 곳은 "연동 전"으로 표시합니다.</p>
<div id="catalogMerchants" class="muted"></div><div id="catalogSites" class="links"></div>
</details>
<details class="more card" id="reviewPanel" data-tab="review"><summary>구독 심사 준비센터 (토스페이먼츠)</summary>
<p class="muted">항목별 준비 상태를 기록합니다. <b>본인 진행</b> 표시는 계약·서류 제출 등 최고관리자 본인만 할 수 있는 일입니다. 기록은 결제 가능 여부를 바꾸지 않습니다.</p>
<p id="reviewProgress" class="muted"></p><div id="reviewItems" class="links"></div><h2>진행 이력</h2><div id="reviewHist" class="links"></div>
</details></section>
${sellerBlock()}<script src="/my/vendor/qrcode.min.js" defer></script>`;
  const head = `<link rel="manifest" href="${LINK_BASE}/manifest.webmanifest"><meta name="theme-color" content="#174a3c"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="결제링크"><link rel="icon" href="${LINK_BASE}/icon.svg" type="image/svg+xml">`;
  return html(page('결제링크 관리', inner, n, `(${adminClient.toString().replace('__PARSE_WON__', parseWon.toString())})();`, head), n);
}

const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#174a3c"/><path d="M150 196h212a34 34 0 0 1 34 34v124a34 34 0 0 1-34 34H150a34 34 0 0 1-34-34V230a34 34 0 0 1 34-34z" fill="none" stroke="#fff" stroke-width="30"/><path d="M116 250h280" stroke="#fff" stroke-width="30"/><circle cx="356" cy="152" r="46" fill="#4ade80"/><path d="M336 152l14 14 26-28" fill="none" stroke="#174a3c" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function manifest() {
  return JSON.stringify({ name: '에코디페이 결제링크', short_name: '결제링크', lang: 'ko', start_url: `${LINK_BASE}/admin`, scope: `${LINK_BASE}/`, display: 'standalone',
    background_color: '#f3f6f4', theme_color: '#174a3c', icons: [{ src: `${LINK_BASE}/icon.svg`, sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }] });
}

// ---------- 라우터 ----------
export async function handleEkodiPayLink(request, env, deps = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;
  if (path === `${API}/health` && method === 'GET') { const r = linkReadiness(env); return json({ service: 'ekodipay-link', ready: r.ready, mode: r.mode, seller: 'EKODIBIZ' }); }
  // 구독 자동결제(빌링) 상점 준비 상태(EKODIPAY-BILLING-ENGINE-001): 키·MID 값 없이 판정 결과만.
  if (path === `${API}/billing/health` && method === 'GET') { const b = billingReadiness(env); return json({ service: 'ekodipay-billing', ready: b.ready, live: b.live, sandbox: b.sandbox, mode: b.mode, contract: b.contract, approved: b.approved, missing: b.missing }); }
  if (path === `${API}/checkout` && method === 'POST') return startCheckout(env, request, deps);
  if (path === `${API}/payer` && method === 'POST') return savePayer(env, request, deps);
  if (path === `${API}/links` && method === 'GET') return listLinks(env, request, deps);
  if (path === `${API}/links` && method === 'POST') return createLink(env, request, deps);
  if (path === `${API}/links/close` && method === 'POST') return closeLink(env, request, deps);
  if (path === `${API}/payments/cancel` && method === 'POST') return cancelLinkPayment(env, request, deps);
  if (path === `${API}/settings/settlement` && method === 'POST') return saveSettlement(env, request, deps);
  if (path === `${API}/payments/reconcile` && method === 'POST') return reconcileLinkPayments(env, request, deps);
  if (path === `${API}/merchants` && method === 'GET') return listMerchants(env, request, deps);
  if (path === `${API}/merchants/declared` && method === 'POST') return saveDeclaredContract(env, request, deps);
  if (path.startsWith(API)) return json({ error: 'not found' }, 404);
  if (method !== 'GET' && method !== 'HEAD') return json({ error: '허용되지 않은 요청입니다.' }, 405);
  if (path === `${LINK_BASE}/manifest.webmanifest`) return new Response(manifest(), { headers: headers({ 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'public, max-age=3600' }) });
  if (path === `${LINK_BASE}/icon.svg`) return new Response(ICON_SVG, { headers: headers({ 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }) });
  if (path === LINK_BASE || path === `${LINK_BASE}/admin`) return renderAdmin();
  if (path === `${LINK_BASE}/success`) {
    return renderResult(await confirmLinkPayment(env, { paymentKey: url.searchParams.get('paymentKey'), orderId: url.searchParams.get('orderId'), amount: url.searchParams.get('amount') }, deps));
  }
  if (path === `${LINK_BASE}/fail`) {
    const orderId = String(url.searchParams.get('orderId') || '');
    if (ORDER_ID.test(orderId)) await env.DB.prepare(`UPDATE ekodipay_link_payments SET status='payment_failed', updated_at=? WHERE id=? AND status='payment_pending'`).bind(new Date().toISOString(), orderId).run().catch(() => {});
    return renderResult({ ok: false, message: clean(url.searchParams.get('message'), 200) || '결제가 취소되었거나 완료되지 않았습니다.' });
  }
  const m = new RegExp(`^${LINK_BASE}/([A-Za-z0-9]{16,32})$`).exec(path);
  if (m) return renderPayPage(env, m[1], deps);
  return json({ error: 'not found' }, 404);
}

// ---------- 구독(EKODIPAY-SUBSCRIPTIONS-001)에서 함께 쓰는 공통 도구 ----------
/** 로그인한 에코디 회원(이메일 확인 완료)이면 { id, email }. 운영자 권한은 보지 않는다. */
export async function ekodiMember(request, fetcher = fetch) {
  const token = bearer(request);
  if (!token) return { status: 401, error: '로그인이 필요합니다.' };
  let u = null;
  try { const r = await fetcher(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, authorization: `Bearer ${token}` }, cache: 'no-store' }); u = r.ok ? await r.json() : null; } catch { u = null; }
  if (!u?.id || !u?.email || !u?.email_confirmed_at) return { status: 401, error: '로그인을 확인할 수 없습니다.' };
  return { data: { id: String(u.id), email: String(u.email).toLowerCase() } };
}
export const linkKit = Object.freeze({ ORIGIN, clean, esc, nonce, json, html, page, sameOrigin, body, audit, staging, headers });
