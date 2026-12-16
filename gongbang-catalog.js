// EKODI GONGBANG (에코디공방) — public catalog and AI estimate rules.
// Public catalog. AI estimates stay labelled as unconfirmed; only the goods
// list prices below are published (basic spec, VAT excluded). Payment is a
// staff-issued EKODIPAY payment link (EKODIBIZ, Toss MID q_ekodib62hb) sent
// after staff check the design file — no card form or charge on this surface.

export const GONGBANG_META = Object.freeze({
  serviceId: 'gongbang',
  publicName: '에코디공방',
  publicNameEn: 'EKODI GONGBANG',
  slogan: '상상을 현실로, 창작을 일상으로.',
  sloganEn: 'Imagination made real. Making, every day.',
  canonicalOrigin: 'https://ekodi.kr/gongbang/',
  intakeIssue: 'topmaster-joseph/ekodi-platform#11160',
  phase: 'phase-1-public',
  dataPolicy: 'no-personal-data',
  sideEffects: 'none',
  commercialSubject: 'EKODIBIZ',
  intake: 'signed-in-members',
  payments: 'staff-issued-link',
  paymentMerchant: 'EKODIBIZ',
});

// status: live = 안내·계획·예상 범위를 이 화면에서 바로 사용 / linked = 운영 중인 에코디 서비스로 연결
const M = (o) => Object.freeze({ ...o, items: Object.freeze(o.items), itemsEn: Object.freeze(o.itemsEn), unit: Object.freeze(o.unit) });
export const GONGBANG_MODULES = Object.freeze([
  M({ id:'craft', icon:'🪵', status:'live', name:'생활공방', nameEn:'Craft Studio', summary:'목공예·도자기·가죽·향초·비누 같은 생활 소품을 직접 만들거나 맞춤 제작합니다.', summaryEn:'Make or commission wood, ceramics, leather, candles, soap and home goods.', items:['목공예','도자기','가죽 소품','향초','천연비누','생활소품'], itemsEn:['Woodwork','Ceramics','Leather goods','Candles','Natural soap','Home goods'], unit:[8000, 60000] }),
  M({ id:'digital', icon:'🖨️', status:'live', name:'디지털공방', nameEn:'Digital Fab', summary:'3D 프린팅·레이저 각인·CNC로 아이디어를 시제품으로 만듭니다.', summaryEn:'Turn ideas into prototypes with 3D printing, laser engraving and CNC.', items:['3D 프린팅','레이저 각인','CNC 가공','시제품 제작'], itemsEn:['3D printing','Laser engraving','CNC machining','Prototyping'], unit:[5000, 120000] }),
  M({ id:'goods', icon:'🎁', status:'live', name:'굿즈공방', nameEn:'Goods Studio', summary:'단체·행사·교회·상점용 기념품과 맞춤 굿즈를 기획합니다.', summaryEn:'Plan souvenirs and custom goods for groups, events, churches and shops.', items:['머그컵','에코백','티셔츠','키링','스티커','단체 기념품'], itemsEn:['Mugs','Tote bags','T-shirts','Key rings','Stickers','Group souvenirs'], unit:[1500, 25000] }),
  M({ id:'print', icon:'📰', status:'linked', link:'/print/', name:'인쇄·출판', nameEn:'Print & Publish', summary:'명함·현수막·전단·리플릿·책자는 에코디인쇄에서 시안을 만들고 보관합니다.', summaryEn:'Design and keep drafts of cards, banners, flyers and booklets in EKODI Print.', items:['명함','현수막','전단지','리플릿','책자','초대장'], itemsEn:['Business cards','Banners','Flyers','Leaflets','Booklets','Invitations'], unit:[100, 40000] }),
  M({ id:'food', icon:'🍯', status:'live', name:'로컬푸드공방', nameEn:'Local Food Lab', summary:'지역 농산물로 만든 수제청·잼·간식의 소량 생산과 포장을 기획합니다.', summaryEn:'Plan small-batch syrups, jams and snacks from local produce, with packaging.', items:['수제청','잼','수제 간식','선물 포장'], itemsEn:['Fruit syrups','Jam','Handmade snacks','Gift packaging'], unit:[4000, 30000] }),
  M({ id:'class', icon:'🧑‍🏫', status:'live', name:'체험·교육', nameEn:'Classes', summary:'원데이 클래스, 단체 체험, 방과후·기관 교육 과정을 설계합니다.', summaryEn:'Design one-day classes, group experiences and school or institution courses.', items:['원데이 클래스','단체 체험','방과후 수업','기관 교육'], itemsEn:['One-day class','Group experience','After-school class','Institution course'], unit:[15000, 80000] }),
  M({ id:'market', icon:'🛍️', status:'linked', link:'/mall/', name:'작품마켓', nameEn:'Maker Market', summary:'완성한 작품의 판매는 에코디몰 판매 채널과 연결합니다.', summaryEn:'Sell finished work through the EKODI Mall channel.', items:['작품 등록 준비','상세페이지 문구','사진 촬영 가이드'], itemsEn:['Listing prep','Product copy','Photo guide'], unit:[0, 0] }),
  M({ id:'ai', icon:'✨', status:'live', name:'AI 디자인 도우미', nameEn:'AI Design Helper', summary:'만들고 싶은 것을 말로 적으면 재료·공정·예상 범위를 정리해 드립니다.', summaryEn:'Describe what you want; get materials, process and an estimate range.', items:['아이디어 정리','재료 추천','공정 순서','예상 범위'], itemsEn:['Idea brief','Materials','Process steps','Estimate range'], unit:[0, 0] }),
  M({ id:'startup', icon:'🚀', status:'live', name:'공방창업', nameEn:'Studio Startup', summary:'작은 공방 창업을 위한 준비 순서와 체크리스트를 안내합니다.', summaryEn:'Step-by-step checklist for opening a small studio.', items:['사업 구상','장비·공간','판매 채널','지원사업 찾기'], itemsEn:['Concept','Tools & space','Sales channels','Support programs'], unit:[0, 0] }),
  M({ id:'partner', icon:'🤝', status:'live', link:'/gongbang/join/', name:'제작 파트너', nameEn:'Maker Partners', summary:'지역 공방·작가·제작소·강사로 함께하실 분은 파트너를 신청해 주세요. 담당자가 검토한 뒤 승인합니다.', summaryEn:'Local studios, artists, fabricators and instructors can apply; staff review every application.', items:['공방 등록','작가 등록','장비 공유'], itemsEn:['Studio sign-up','Artist sign-up','Tool sharing'], unit:[0, 0] }),
]);

export const GONGBANG_FLOW = Object.freeze([
  { step:1, name:'상상하기', nameEn:'Imagine', text:'만들고 싶은 것을 적습니다.', textEn:'Write down what you want to make.' },
  { step:2, name:'계획하기', nameEn:'Plan', text:'분야·수량·완성도를 고르고 예상 범위를 봅니다.', textEn:'Pick field, quantity and finish; see the range.' },
  { step:3, name:'시안 만들기', nameEn:'Draft', text:'인쇄물은 에코디인쇄, 굿즈는 계획서로 시안을 남깁니다.', textEn:'Draft in EKODI Print or save your plan.' },
  { step:4, name:'의뢰·답변', nameEn:'Request & reply', text:'로그인 후 의뢰하면 담당자가 확인해 답변합니다. 금액은 답변으로만 확정됩니다.', textEn:'Signed-in members submit; staff reply. Only a staff reply confirms a price.' },
  { step:5, name:'제작·체험', nameEn:'Make', text:'직접 만들거나 제작 파트너가 만듭니다.', textEn:'Make it yourself or with a maker partner.' },
  { step:6, name:'나누고 팔기', nameEn:'Share & sell', text:'작품을 나누거나 에코디몰에서 판매합니다.', textEn:'Share your work or sell it on EKODI Mall.' },
]);

const LEVELS = Object.freeze({ basic:0.8, standard:1, premium:1.6 });
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// GONGBANG-PRICE-001 (2026-12-09, owner delegated pricing): goods list prices.
// Same rule family as EKODI Print — supplier cost (internal, never published)
// with card fee, ×1.2 markup or +3,000원 minimum margin, competitive with the
// market. Unit prices are per piece, VAT excluded; basic spec only.
export const GONGBANG_PRICING = Object.freeze({
  version: '2026-12-09', currency: 'KRW', vatRate: 0.1, vatIncluded: false,
  designFeeKrw: 30000, shippingKrw: 3000, freeShippingOverKrw: 30000,
  merchant: 'EKODIBIZ', payment: 'ekodipay-link',
});
const P = (o) => Object.freeze({ ...o, tiers: Object.freeze(o.tiers.map((t) => Object.freeze(t))) });
export const GONGBANG_PRICE_LIST = Object.freeze([
  P({ id:'mug', module:'goods', item:'머그컵', itemEn:'Mugs', spec:'화이트 머그 11oz · 한 면 컬러 인쇄', specEn:'White 11oz mug · one-side colour print', minQty:10, maxQty:1000, tiers:[[10,4900],[50,3900],[100,3200]] }),
  P({ id:'ecobag', module:'goods', item:'에코백', itemEn:'Tote bags', spec:'캔버스 에코백 M · 한 면 1도 인쇄', specEn:'Canvas tote M · one-side 1-colour print', minQty:10, maxQty:1000, tiers:[[10,5900],[50,4500],[100,3600]] }),
  P({ id:'tshirt', module:'goods', item:'티셔츠', itemEn:'T-shirts', spec:'면 반팔 티셔츠 · 앞면 1도 인쇄', specEn:'Cotton tee · front 1-colour print', minQty:10, maxQty:1000, tiers:[[10,9900],[50,8500],[100,7500]] }),
  P({ id:'keyring', module:'goods', item:'키링', itemEn:'Key rings', spec:'투명 아크릴 키링 50mm · 양면 인쇄', specEn:'Clear acrylic 50mm · two-side print', minQty:30, maxQty:2000, tiers:[[30,2500],[100,1900],[300,1500]] }),
]);
const won10 = (n) => Math.round(n / 10) * 10;

/** Goods list-price quote. Server-side numbers; payment is a staff-issued link for this total. */
export function quoteGongbang(input = {}){
  const id = String(input.item ?? '').trim();
  const p = GONGBANG_PRICE_LIST.find((x) => x.id === id || x.item === id || x.itemEn === id);
  if(!p) return { ok:false, error:'no_list_price', confirmed:false };
  const raw = String(input.quantity ?? '').trim();
  if(!/^\d{1,5}$/.test(raw)) return { ok:false, error:'invalid_quantity', confirmed:false };
  const quantity = Number(raw);
  if(quantity < p.minQty) return { ok:false, error:'below_minimum', minQty:p.minQty, item:p.id, confirmed:false };
  if(quantity > p.maxQty) return { ok:false, error:'consult', maxQty:p.maxQty, item:p.id, confirmed:false };
  const design = input.design === true || input.design === '1' || input.design === 'true';
  let unit = p.tiers[0][1];
  for(const [q, u] of p.tiers) if(quantity >= q) unit = u;
  const goods = unit * quantity, designFee = design ? GONGBANG_PRICING.designFeeKrw : 0;
  const supply = goods + designFee, vat = won10(supply * GONGBANG_PRICING.vatRate);
  const withVat = supply + vat;
  const shipping = withVat <= GONGBANG_PRICING.freeShippingOverKrw ? GONGBANG_PRICING.shippingKrw : 0;
  return {
    ok:true, kind:'list-price', item:p.id, itemName:p.item, itemNameEn:p.itemEn, spec:p.spec, specEn:p.specEn,
    quantity, unit, goods, design:designFee, supply, vat, shipping, total: withVat + shipping, currency:'KRW',
    version:GONGBANG_PRICING.version, confirmed:false, payment:'ekodipay-link',
    notice:'기본 사양 정가(부가세 별도 단가)입니다. 의뢰 후 담당자가 파일·시안을 확인하고 이 금액의 결제링크(토스·에코디비즈)를 보내 드립니다. 사양이 바뀌면 다시 안내합니다.',
    noticeEn:'Basic-spec list price (unit prices exclude VAT). After you request, staff check your file and send a payment link (Toss, EKODIBIZ) for this total. Spec changes are re-quoted.',
  };
}

export function getGongbangCatalog(){
  return { meta: GONGBANG_META, modules: GONGBANG_MODULES, flow: GONGBANG_FLOW, levels: Object.keys(LEVELS), pricing: GONGBANG_PRICING, prices: GONGBANG_PRICE_LIST };
}

// Rough, unconfirmed range. Quantity discount: 10+ → 0.9, 50+ → 0.8, 200+ → 0.7.
export function estimateGongbang(input = {}){
  const moduleId = String(input.module ?? '').trim();
  const mod = GONGBANG_MODULES.find((m) => m.id === moduleId);
  if(!mod) return { ok:false, error:'unknown_module', confirmed:false };
  if(mod.unit[1] <= 0) return { ok:false, error:'not_estimable', module:mod.id, confirmed:false };
  const level = String(input.level ?? 'standard');
  if(!hasOwn(LEVELS, level)) return { ok:false, error:'unknown_level', confirmed:false };
  const raw = String(input.quantity ?? '').trim();
  if(!/^\d{1,5}$/.test(raw)) return { ok:false, error:'invalid_quantity', confirmed:false };
  const quantity = Number(raw);
  if(quantity < 1 || quantity > 10000) return { ok:false, error:'invalid_quantity', confirmed:false };
  const discount = quantity >= 200 ? 0.7 : quantity >= 50 ? 0.8 : quantity >= 10 ? 0.9 : 1;
  const round = (n) => Math.round(n / 1000) * 1000;
  const min = Math.max(1000, round(mod.unit[0] * quantity * LEVELS[level] * discount));
  const max = Math.max(min, round(mod.unit[1] * quantity * LEVELS[level] * discount));
  return {
    ok:true, module:mod.id, quantity, level, currency:'KRW', min, max,
    confirmed:false, kind:'ai-reference-range',
    notice:'AI 참고 범위이며 확정 견적이 아닙니다. 재료·디자인·일정에 따라 달라집니다.',
    noticeEn:'Reference range only, not a confirmed quote. Varies with materials, design and schedule.',
  };
}
