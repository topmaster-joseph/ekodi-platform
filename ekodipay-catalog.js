// EKODIPAY-CATALOG-001 — 전 사이트 상품 분류 현황 (2026-12-13, 이슈 #12046 11단계, 지시서 6·9장 '상품관리').
// 사이트별 판매 상품이 어떤 유형(유형·무형·구독)인지, 어느 결제 상점으로 가는지, 지금 판매 가능한지를 한 화면에 보여 준다.
// • 서버(이 모듈): 결제링크·구독 요금제 실제 건수(같은 DB) + 유형별 상점 판정(categoryReadiness) + 사이트 등록표.
// • 관리 화면: 공개 목록(에코디몰 공개 상품 API, 서점 books.json)을 같은 출처에서 직접 읽어 건수를 합친다.
// • 실제 데이터를 못 읽은 곳은 0이 아니라 '연동 전'으로 표시한다(가상 건수 금지).
// • 이 화면은 읽기 전용이다. 분류 변경·판매 개시는 각 사이트 관리와 상점 승인(Human Gate)으로만 바뀐다.
import { categoryReadiness, CONTRACT_STATES, GOODS_CATEGORIES } from './ekodipay-core.js';
import { linkOperator, linkKit } from './ekodipay-link.js';
import { PRICEBOOK_PLANS, PRICEBOOK_ONE_TIME } from './ekodipay-pricebook.js';

const { json } = linkKit;
export const CATEGORY_NAMES = Object.freeze({ physical: '유형', digital: '무형', billing: '구독' });

/** 지시서 6장 초기 분류 + 실제 운영 확인. source: 건수를 읽는 곳. */
export const SITE_REGISTRY = Object.freeze([
  { id: 'mall', name: '에코디몰 실물상품', path: '/ekodimall/', categories: ['physical'], source: 'mall-public' },
  { id: 'print', name: '에코디인쇄', path: '/print/', categories: ['physical'], source: 'none', note: '확정 가격 승인 전 결제·발주 금지' },
  { id: 'books-paper', name: '에코디서점 종이책', path: '/books/', categories: ['physical'], source: 'none', note: '외부 판매처 링크로 판매' },
  { id: 'books', name: '에코디서점 전자책', path: '/books/', categories: ['digital'], source: 'books-json' },
  { id: 'publishing', name: '에코디출판 디지털 콘텐츠', path: '/publishing/', categories: ['digital'], source: 'none' },
  { id: 'edu', name: '에코디교육', path: '/edu/', categories: ['digital', 'billing'], source: 'plans' },
  { id: 'biz', name: '에코디비즈', path: '/ekodibiz/', categories: ['digital', 'billing'], source: 'plans' },
  { id: 'ai', name: '에코디AI', path: '/ai/', categories: ['billing'], source: 'plans' },
  { id: 'office', name: '에코디오피스', path: '/office/', categories: ['billing'], source: 'plans' },
  { id: 'marketing', name: '에코디마케팅AI', path: '/ekodibiz/', categories: ['billing'], source: 'plans' },
  { id: 'homepage', name: '에코디 홈페이지 제작', path: '/homepage/', categories: ['digital', 'billing'], source: 'plans' },
  { id: 'church', name: '교회 홈페이지 서비스', path: '/homepage/', categories: ['billing'], source: 'plans' },
  { id: 'studio', name: '맞춤형 디자인·기능 스튜디오', path: '/gongbang/', categories: ['digital', 'billing'], source: 'plans' },
  { id: 'paylink', name: '에코디페이 결제링크(전 사이트 공용)', path: '/ekodipay/link/admin', categories: ['physical', 'digital'], source: 'links' },
]);

const state = r => r.live ? 'live' : r.sandbox ? 'sandbox' : 'closed';
const STATE_LABEL = Object.freeze({ live: '판매 가능', sandbox: '테스트만', closed: '판매 불가(심사·등록 전)' });

export async function catalogOverview(env, request, deps = {}) {
  const who = await linkOperator(request, env, deps.fetcher);
  if (!who.data) return json({ error: who.error }, who.status);
  const merchants = Object.fromEntries(GOODS_CATEGORIES.map(c => {
    const r = categoryReadiness(env, c);
    return [c, { category: c, name: CATEGORY_NAMES[c], profile: r.profile, state: state(r), stateLabel: STATE_LABEL[state(r)], contract: r.contract, contractLabel: CONTRACT_STATES[r.contract] || '', approved: r.approved }];
  }));
  let plans = [], links = [], dataErrors = [];
  try {
    const rows = (await env.DB.prepare('SELECT id, site, active FROM ekodipay_plans').all()).results || [];
    // 기본 가격표(EKODIPAY-PRICEBOOK-001)와 합친다: 같은 코드면 구독관리 저장값이 우선.
    const ids = new Set(rows.map(r => r.id));
    plans = [...rows.map(r => ({ site: r.site, active: r.active, n: 1 })), ...PRICEBOOK_PLANS.filter(p => !ids.has(p.id)).map(p => ({ site: p.site, active: p.active ? 1 : 0, n: 1 }))];
  } catch { dataErrors.push('plans'); }
  try { links = (await env.DB.prepare("SELECT goods, status, count(*) AS n FROM ekodipay_links GROUP BY goods, status").all()).results || []; } catch { dataErrors.push('links'); }
  const planCount = site => plans.filter(p => p.site === site && p.active === 1).reduce((n, p) => n + Number(p.n), 0);
  const linkCount = (goods) => links.filter(l => l.goods === goods && l.status === 'active').reduce((n, l) => n + Number(l.n), 0);
  const sites = SITE_REGISTRY.map(s => {
    const rows = s.categories.map(c => {
      let count = null; // null = 서버에서 읽지 않음(화면이 공개 목록으로 채우거나 '연동 전')
      if (s.source === 'plans' && c === 'billing') count = dataErrors.includes('plans') ? null : planCount(s.id === 'marketing' ? 'marketing' : s.id);
      if (s.source === 'links') count = dataErrors.includes('links') ? null : linkCount(c);
      if (count == null && c !== 'billing') { const items = PRICEBOOK_ONE_TIME.filter(p => p.site === s.id && p.category === c && p.active && p.price != null); if (items.length) count = items.length; }
      return { category: c, categoryName: CATEGORY_NAMES[c], profile: merchants[c].profile, saleState: merchants[c].state, saleStateLabel: merchants[c].stateLabel, count };
    });
    return { id: s.id, name: s.name, url: `https://ekodi.kr${s.path}`, source: s.source, note: s.note || '', rows,
      pendingReview: s.categories.some(c => merchants[c].state !== 'live') };
  });
  const unclassified = (links.find(l => !['physical', 'digital'].includes(l.goods)) ? links.filter(l => !['physical', 'digital'].includes(l.goods)).reduce((n, l) => n + Number(l.n), 0) : 0);
  return json({ ok: true, merchants, sites, unclassified, dataErrors,
    note: '읽기 전용 현황입니다. 몰·서점 건수는 화면이 공개 목록에서 직접 읽고, 읽지 못하면 "연동 전"으로 표시합니다.' });
}
