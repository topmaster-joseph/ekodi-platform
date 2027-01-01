// MALL-DIGITAL-GOODS-001 — 에코디몰 무형(디지털)상품 진열.
// 무형 전용 토스 상점아이디 심사를 위해, 에코디몰에서 판매할 무형상품을 한곳에 진열한다.
// - 가격·내용은 새로 만들지 않고 각 서비스의 정본에서만 가져온다.
//   · 전자책: books/books.json(정가) + books/commerce.json(제공·환불 정책), 출판 공정이 끝난 판매 가능 도서만
//   · 홈페이지 구독: ekodibiz-homepage-service-page.js 의 HOMEPAGE_PRICING(부가세 포함 월 이용료)
// - 결제는 무형 전용 상점(EKODIPAY 'digital' 프로필)이 승인·등록될 때만 연다.
//   실물 전용 상점아이디(q_ekodib62hb)로는 무형상품을 결제하지 않는다(2026-11-09·2026-12-08 결정).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { saleReadiness } from '../../../books-sale-readiness.js';
import { existingEditionAllowed } from '../../../publishing/human/storefront-release-guard.js';
import { HOMEPAGE_PRICING, HOMEPAGE_MAINTENANCE } from '../../../ekodibiz-homepage-service-page.js';

export const DIGITAL_CATEGORY = 'digital';
export const REFUND_POLICY_URL = 'https://ekodi.kr/ekodibiz/refund';
export const DIGITAL_POLICY_PATH = '/pages/digital-goods/';
export const SELLER = '에코디비즈(EKODIBIZ) · 대표 정찬균 · 사업자등록번호 213-13-01959 · 통신판매업 2023-전남무안-0153 · 전남광주통합특별시 무안군 청계면 백련동1길 17-4, 건물 1층 · 010-3501-8542 · ekodibiz@gmail.com';

const BOOKS_BASE = 'https://ekodi.kr/books';
// 2026-12-23 운영자 결정: 정기결제 환불은 월납·연납 모두 남은 기간을 날짜로 계산한다(토스 정기결제 심사 기준).
export const SUBSCRIPTION_REFUND = '이용 시작(홈페이지 공개) 전 취소는 전액 환불합니다. 이용 시작 후 해지하면 남은 기간을 날짜로 계산해 환불합니다: 환불액 = 결제금액 × 남은 일수 ÷ 이용기간 전체 일수(월납은 그달 일수, 연납은 365일) − 이미 진행된 추가 작업 비용. 해지 신청일까지는 이용할 수 있고, 요금 변경은 30일 전에 안내합니다.';
const absolute = value => {
  const v = String(value || '').trim();
  return /^https:\/\//i.test(v) ? v : v.startsWith('/') ? `${BOOKS_BASE}${v}` : '';
};

function ebookItems(catalog, commerce) {
  const books = Array.isArray(catalog?.books) ? catalog.books : [];
  const policy = commerce?.policy || {};
  return books
    .filter(book => book?.id && book?.title && existingEditionAllowed(book) && book.directSale?.enabled && saleReadiness(book).ready)
    .map(book => {
      const price = Number(book.listPrice?.amount);
      return {
        id: `digital-${book.id.toLowerCase()}`,
        kind: 'ebook',
        group: '전자책',
        name: book.subtitle ? `${book.title} — ${book.subtitle}` : book.title,
        price: Number.isInteger(price) && price > 0 ? price : null,
        priceUnit: '1권',
        image: absolute(book.coverImage),
        summary: String(book.abstract || `${book.author || ''} 지음 · 에코디서점 발행`).replace(/\s+/g, ' ').slice(0, 220),
        provides: `EPUB 전자책(${book.directSale?.format || 'EPUB 3'}) · ${book.author || '정찬균'} 지음 · 출처 에코디서점`,
        delivery: '결제 승인 즉시 같은 EKODI 계정의 내 서재(ekodi.kr/books/library)에서 온라인 리더로 열람합니다. 별도 배송은 없습니다.',
        period: '구매 후 기간 제한 없이 열람(이용기간 영구). 서비스 종료 시 30일 전에 안내하고 EPUB 파일 받기를 제공합니다.',
        refund: policy.refund || '콘텐츠 제공 개시 전 법정 청약철회 기간에 전액 환불, 제공 개시 후 법령에 따라 제한될 수 있으며 하자·제공 불가 시 전액 환불합니다.',
        detailUrl: `https://ekodi.kr/ekodimall/checkout/book/?book=${encodeURIComponent(book.id)}`,
        checkoutPath: `/checkout/book/?book=${encodeURIComponent(book.id)}`,
        sourceId: book.id,
      };
    })
    .filter(item => item.price);
}

function homepageItems() {
  const edits = HOMEPAGE_MAINTENANCE?.monthlyEdits || {};
  return Object.values(HOMEPAGE_PRICING.plans).map(plan => ({
    id: `digital-homepage-${plan.id.toLowerCase()}`,
    kind: 'subscription',
    group: '홈페이지 구독',
    name: `에코디 홈페이지 구독 ${plan.name}`,
    price: plan.monthly,
    priceUnit: '월',
    image: `/assets/digital/homepage-${plan.id.toLowerCase()}.svg`,
    summary: plan.scope,
    provides: `${plan.scope}${edits[plan.id] ? ` (월 ${edits[plan.id]}회 수정 포함)` : ''}`,
    delivery: '결제 확인 후 홈페이지 주소(ekodi.kr/…)를 자동 개설·공개하고, 신청 계정으로 관리 화면을 제공합니다. 별도 배송은 없습니다.',
    period: '1개월 단위 정기 이용(공개일부터 1개월). 연납 선택 시 12개월. 해지 신청 전까지 매월 같은 날 자동 갱신되며, 해지하면 남은 기간까지 이용합니다.',
    refund: SUBSCRIPTION_REFUND,
    detailUrl: `https://ekodi.kr/homepage?plan=${plan.id}`,
    checkoutPath: `/subscribe/cart/?plan=${plan.id}`,
    sourceId: plan.id,
    annual: plan.monthly * 10,
  }));
}

export async function loadDigitalProducts(mallRoot, { subscriptionsListed = false } = {}) {
  const root = path.resolve(mallRoot, '..', '..');
  const [catalog, commerce] = await Promise.all([
    readFile(path.join(root, 'books', 'books.json'), 'utf8').then(JSON.parse),
    readFile(path.join(root, 'books', 'commerce.json'), 'utf8').then(JSON.parse),
  ]);
  // 2026-12-10: 구독(정기결제)은 별도 심사 — site.json digitalGoods.subscriptionsListed=true 일 때만 진열한다.
  return [...ebookItems(catalog, commerce), ...(subscriptionsListed ? homepageItems() : [])];
}

// MALL-SUBSCRIPTION-LISTING-001: 홈페이지 구독을 매장 본 목록의 「디지털·구독」 카테고리에 입점시킨다.
// 서점 도서(bookstore-products.mjs)와 같은 방식 — 가격·범위는 HOMEPAGE_PRICING 정본에서만 가져온다.
export const HOMEPAGE_STORE_ID = 'store-ekodi-homepage';
export function subscriptionMallProducts({ listed = false } = {}) {
  if (!listed) return [];
  return homepageItems().map(item => ({
    id: item.id,
    slug: `homepage-subscription-${item.sourceId.toLowerCase()}`,
    storeId: HOMEPAGE_STORE_ID,
    name: item.name,
    category: DIGITAL_CATEGORY,
    badge: '월 구독',
    description: item.summary,
    status: '판매 중',
    displayStatus: '구독 신청 가능',
    saleType: 'subscription',
    published: true,
    featured: true,
    price: item.price,
    priceUnit: item.priceUnit,
    annual: item.annual,
    image: item.image,
    source: { system: 'ekodi-homepage', planId: item.sourceId },
    cartPath: item.checkoutPath,
    terms: { delivery: item.delivery, period: item.period, refund: item.refund },
    // 실제 접수는 홈페이지 구독 신청 화면에서 받는다. 몰 장바구니의 카드 정기결제는 토스 심사 중(테스트 모드)이다.
    action: { type: 'external', label: '구독 신청하기', url: item.detailUrl },
  }));
}

export { ebookItems, homepageItems };
