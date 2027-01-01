import { createOpenAiProvider } from './openai-provider-adapter.js';
import { d1SchemaReady } from './d1-schema-readiness.js';
import { approvedHomepagePost } from './expert-council-catalog.js';
import { ensureWeeklyPromotionBoard, getWeeklyPromotionBoardStatus } from './mall-official-promotion-board.js';

const SUBJECT_TYPE = 'tenant';
const SUBJECT_KEY = 'ekodimall';
const ACCOUNT_ID = 'coupang-ekodibiz';
const STOREFRONT = 'ekodi-mall';
const AFFILIATE_DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
const PROVIDERS = Object.freeze(['facebook','instagram','threads']);
export function mallPromotionAutomationEnabled(env) { return ['1','true','yes','on'].includes(String(env?.MALL_PROMOTION_AUTOMATION_ENABLED || '').trim().toLowerCase()); }
const RUN_AFTER_KST_HOUR = 8;
const MAX_DAILY_CHANNELS = 3;
const STRATEGY = 'official_board_profit_learning_loop';

const clean = (value,max=240) => String(value ?? '').trim().slice(0,max);
const nowIso = () => new Date().toISOString();
const clamp = (value,min=0,max=100) => Math.min(max,Math.max(min,Number(value)||0));
function safeJson(value,fallback={}) { try { return JSON.stringify(value ?? fallback); } catch { return JSON.stringify(fallback); } }
function safeParse(value,fallback={}) { try { return JSON.parse(value || ''); } catch { return fallback; } }
function safeUrl(value) { const raw=clean(value,2048); if(!raw) return ''; try { const url=new URL(raw); return url.protocol==='https:'?url.href:''; } catch { return ''; } }
function slug(value) { return clean(value,160).toLowerCase().replace(/[^a-z0-9가-힣_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,120); }
// Apex-only public URLs (EKODI zero-subdomain policy). The retired
// marketing-connect-api.ekodi.kr / api.ekodi.kr hosts no longer resolve to an
// origin, so SNS posts must link and embed through https://ekodi.kr paths.
export const PROMOTION_PUBLIC_ORIGIN='https://ekodi.kr';
export const MALL_PUBLIC_URL=`${PROMOTION_PUBLIC_ORIGIN}/ekodimall`;
export function promotionLinkUrl(key) { return `${PROMOTION_PUBLIC_ORIGIN}/marketing-connect-api/r/mall/${encodeURIComponent(String(key||''))}`; }
export function promotionImageUrl(productRowId) { return `${PROMOTION_PUBLIC_ORIGIN}/api/affiliate/public/image/${Number(productRowId)}?storefront=${STOREFRONT}`; }
export function kstParts(date=new Date()) { const shifted=new Date(date.getTime()+9*60*60*1000); return {date:shifted.toISOString().slice(0,10),hour:shifted.getUTCHours(),minute:shifted.getUTCHours()*60+shifted.getUTCMinutes()}; }
// 비규칙 게시: 날짜·채널마다 다른 시각(KST 09:00~21:30)을 결정적으로 고른다. 재시작해도 같은 날엔 같은 시각, 날마다·채널마다 달라진다.
function mixHash(text) {
  let h = 2166136261; for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16; return h >>> 0;
}
const IRREGULAR_WINDOW_START = 9*60, IRREGULAR_WINDOW_END = 21*60+30;
export function irregularSlotMinute(runDate, provider) {
  return IRREGULAR_WINDOW_START + (mixHash(`${runDate}|${provider}|ekodimall`) % (IRREGULAR_WINDOW_END - IRREGULAR_WINDOW_START));
}
// 홍보 레인: 날짜·채널마다 제휴(쿠팡 파트너스) 또는 직접판매 상품을 비규칙적으로 고른다(약 1:1).
export function promotionLane(runDate, provider) {
  return (mixHash(`${runDate}|${provider}|lane`) >>> 7) % 2 === 0 ? 'affiliate' : 'direct';
}
const DIRECT_REPEAT_DAYS = 14;
export async function fetchDirectCandidates(env) {
  try {
    // 내부 실행은 비공개 서비스 바인딩(MALL_API), 예비 경로는 apex 경로형 주소만 사용한다(Zero-Subdomain 정책).
    const response = env?.MALL_API?.fetch
      ? await env.MALL_API.fetch(new Request('https://mall-api.internal/api/public/promotable?limit=48'))
      : await fetch('https://ekodi.kr/ekodimall/api/public/promotable?limit=48');
    if (!response.ok) return [];
    const data = await response.json().catch(() => ({}));
    return (Array.isArray(data?.products) ? data.products : []).filter(p => p?.shareCode && p?.imageUrl && p?.publicUrl && !/coupang/i.test(`${p.publicUrl}${p.imageUrl}`));
  } catch { return []; }
}
// BOOKS-SOCIAL-PROMOTION-001: 에코디서점 직접판매 도서도 같은 비규칙 direct 레인으로 자동 홍보한다.
// 서점 원장(books.json)에서 directSale + 래스터 표지(socialImage)가 있는 도서만 후보가 된다.
export async function fetchBookCandidates(env) {
  try {
    const response = env?.BOOKS?.fetch
      ? await env.BOOKS.fetch(new Request('https://books.internal/books.json'))
      : await fetch('https://ekodi.kr/books/books.json');
    if (!response.ok) return [];
    return bookCandidatesFromCatalog(await response.json().catch(() => ({})));
  } catch { return []; }
}
export function bookCandidatesFromCatalog(catalog) {
  const base = 'https://ekodi.kr/books';
  const abs = path => /^https:\/\//.test(String(path || '')) ? String(path) : String(path || '').startsWith('/') ? base + path : '';
  return (Array.isArray(catalog?.books) ? catalog.books : [])
    .filter(b => b?.id && b?.title && b?.directSale?.enabled === true && abs(b.socialImage))
    .map(b => ({
      kind: 'book', shareCode: `book-${String(b.id).toLowerCase()}`, name: b.subtitle ? `${b.title} — ${b.subtitle}` : b.title,
      oneLine: clean(b.abstract || b.subtitle, 160), price: Number(b.listPrice?.amount) || 0, author: clean(b.author, 40),
      imageUrl: abs(b.socialImage), publicUrl: `${base}/buy/?book=${encodeURIComponent(b.id)}&from=social`,
    }));
}
export function directContent(product, provider, runDate) {
  if (product?.kind === 'homepage') return homepageContent(product, provider, runDate);
  if (product?.kind === 'book') return bookContent(product, provider, runDate);
  const name = clean(product?.name, 90);
  const line = clean(product?.oneLine, 160);
  const price = Number(product?.price || 0) > 0 ? `${Number(product.price).toLocaleString('ko-KR')}원` : '';
  const hooks = { facebook: `에코디몰 직접판매 · ${name}`, instagram: `오늘의 에코디몰 상품 · ${name}`, threads: `에코디몰에서 직접 보내드려요 · ${name}` };
  const body = [line || `${name}을(를) 에코디몰에서 바로 만나보세요.`, price ? `판매가 ${price}` : '', '에코디몰이 직접 판매·배송합니다. 결제와 문의도 에코디몰에서 안전하게.'].filter(Boolean).join('\n');
  const link = new URL(product.publicUrl);
  link.searchParams.set('utm_source', provider); link.searchParams.set('utm_medium', 'social'); link.searchParams.set('utm_campaign', `direct-${String(runDate).replaceAll('-', '')}`);
  return { title: hooks[provider] || hooks.facebook, caption: `${body}\n\n#에코디몰 #EKODI`, imageUrl: product.imageUrl, linkUrl: link.href, mode: 'rules' };
}
// EKODI-EXPERT-COUNCIL-001: 최고관리자가 승인한 홈페이지 구독 문구를 그대로 쓴다(AI 재작성 없음).
export function homepageContent(product, provider, runDate) {
  const link = new URL(product.publicUrl);
  link.searchParams.set('utm_source', provider); link.searchParams.set('utm_medium', 'social'); link.searchParams.set('utm_campaign', `${product.shareCode}-${String(runDate).replaceAll('-', '')}`);
  return { title: product.title, caption: `${product.title}\n\n${product.caption}\n\n#에코디 #홈페이지제작`, imageUrl: product.imageUrl, linkUrl: link.href, mode: 'rules' };
}
/** 승인된 안을 이 채널에 아직 올리지 않았을 때만 준다. 승인 한 번에 채널마다 한 번. */
async function pickApprovedHomepage(env, provider) {
  const post = await approvedHomepagePost(env);
  if (!post) return null;
  const since = new Date(Date.now() - DIRECT_REPEAT_DAYS * 864e5).toISOString().slice(0, 10);
  const done = await env.DB.prepare('SELECT 1 AS hit FROM mall_direct_promotion_runs WHERE share_code=? AND provider=? AND run_date>=? LIMIT 1').bind(post.shareCode, provider, since).first().catch(() => ({ hit: 1 }));
  return done ? null : post;
}
export function bookContent(product, provider, runDate) {
  const name = clean(product?.name, 90);
  const price = Number(product?.price || 0) > 0 ? `${Number(product.price).toLocaleString('ko-KR')}원` : '';
  const hooks = { facebook: `에코디서점 · ${name}`, instagram: `이번 주 에코디서점의 책 · ${name}`, threads: `읽고 나누고 싶은 한 권 · ${name}` };
  const body = [product.oneLine || `${name}을(를) 에코디서점에서 만나보세요.`, product.author ? `지은이 ${product.author}` : '', price ? `전자책 ${price} · 회원등급 할인` : '', '에코디서점에서 바로 구매하면 내 서재로 즉시 전달됩니다.'].filter(Boolean).join('\n');
  const link = new URL(product.publicUrl);
  link.searchParams.set('utm_source', provider); link.searchParams.set('utm_medium', 'social'); link.searchParams.set('utm_campaign', `book-${String(runDate).replaceAll('-', '')}`);
  return { title: hooks[provider] || hooks.facebook, caption: `${body}\n\n#에코디서점 #출판 #EKODI #전자책`, imageUrl: product.imageUrl, linkUrl: link.href, mode: 'rules' };
}
export function instagramImageOk(url) {
  let path = '';
  try { path = new URL(String(url || '')).pathname; } catch { return false; }
  return !/\.(webp|png|gif|svg|avif|heic)$/i.test(path);
}
async function pickDirectProduct(env, candidates, runDate, provider) {
  if (!candidates.length) return null;
  const since = new Date(Date.parse(`${runDate}T00:00:00Z`) - DIRECT_REPEAT_DAYS * 864e5).toISOString().slice(0, 10);
  const recent = await env.DB.prepare('SELECT DISTINCT share_code FROM mall_direct_promotion_runs WHERE run_date>=? AND status IN (\'published\',\'publishing\')').bind(since).all().catch(() => ({ results: [] }));
  const used = new Set((recent.results || []).map(r => String(r.share_code)));
  // PROMO-IG-JPEG-20261127: Instagram 게시 API는 JPEG만 받는다(11/23 "Only photo or video can be accepted as media type."로 실패).
  // 인스타그램에는 JPEG가 아닌 확장자(webp·png·gif·svg·avif) 이미지와 이미 인스타그램에서 실패한 상품을 고르지 않는다.
  let base = candidates;
  if (provider === 'instagram') {
    const failed = await env.DB.prepare("SELECT DISTINCT share_code FROM mall_direct_promotion_runs WHERE provider='instagram' AND status='failed'").all().catch(() => ({ results: [] }));
    const bad = new Set((failed.results || []).map(r => String(r.share_code)));
    base = candidates.filter(c => instagramImageOk(c.imageUrl) && !bad.has(String(c.shareCode)));
    if (!base.length) return null;   // 직접판매 후보가 없으면 제휴 레인(JPEG 프록시 이미지)으로 넘어간다
  }
  const pool = base.filter(c => !used.has(String(c.shareCode)));
  const list = pool.length ? pool : base;
  return list[irregularSlotMinute(runDate, `${provider}|pick`) % list.length];
}
async function recordDirectRun(env, v) {
  const now = nowIso();
  await env.DB.prepare(`INSERT INTO mall_direct_promotion_runs(run_date,share_code,product_name,provider,connection_id,campaign_key,status,content_json,external_post_id,external_post_url,last_error,published_at,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(run_date,provider,connection_id) DO UPDATE SET status=excluded.status,external_post_id=excluded.external_post_id,external_post_url=excluded.external_post_url,last_error=excluded.last_error,published_at=excluded.published_at,updated_at=excluded.updated_at`)
    .bind(v.runDate, clean(v.shareCode,80), clean(v.productName,160), v.provider, Number(v.connectionId), clean(v.campaignKey,160), v.status, safeJson(v.content||{}), clean(v.externalPostId,240), clean(v.externalPostUrl,500), clean(v.lastError,1000), v.publishedAt||null, now, now).run();
}
export function campaignKey(runDate,provider,productRowId) { return `mall-${String(runDate).replaceAll('-','')}-${slug(provider)}-${Number(productRowId)}`; }
function parseJsonObject(text) { const source=clean(text,12000); const start=source.indexOf('{'); const end=source.lastIndexOf('}'); if(start<0||end<=start) return null; try { return JSON.parse(source.slice(start,end+1)); } catch { return null; } }

async function schemaReady(env) { return d1SchemaReady(env?.DB,['affiliate_storefront_products','affiliate_storefront_clicks','affiliate_promotion_runs','affiliate_promotion_visits','affiliate_promotion_outbound_clicks','affiliate_growth_opportunities','affiliate_growth_policy_snapshots','affiliate_product_performance_daily','affiliate_official_market_signals','affiliate_promotion_weekly_boards','affiliate_promotion_weekly_products','marketing_oauth_connections','marketing_publish_channels','marketing_content_items','marketing_publication_jobs','marketing_publish_policies','service_subscriptions']); }

async function autonomyGate(env) {
  const [policy,subscription] = await Promise.all([
    env.DB.prepare('SELECT mode,max_daily_posts FROM marketing_publish_policies WHERE subject_type=? AND subject_key=?').bind(SUBJECT_TYPE,SUBJECT_KEY).first(),
    env.DB.prepare("SELECT plan_id,status FROM service_subscriptions WHERE subject_type=? AND subject_key=? AND site='marketing'").bind(SUBJECT_TYPE,SUBJECT_KEY).first(),
  ]);
  const policyReady = policy?.mode === 'autonomous';
  const entitlementReady = subscription?.status === 'active' && ['auto','enterprise'].includes(subscription?.plan_id);
  return {allowed:policyReady&&entitlementReady,policy:policy?.mode||'missing',plan:subscription?.plan_id||'missing',maxDailyPosts:Math.max(0,Math.min(MAX_DAILY_CHANNELS,Number(policy?.max_daily_posts||0))),reason:!policyReady?'AUTONOMOUS_POLICY_REQUIRED':!entitlementReady?'MARKETING_AUTO_ENTITLEMENT_REQUIRED':''};
}

async function activeConnections(env) {
  const result = await env.DB.prepare(`SELECT id,provider,resource_type,external_id,display_name,token_ciphertext,status,metadata_json
    FROM marketing_oauth_connections
    WHERE subject_type=? AND subject_key=? AND status='active' AND provider IN ('facebook','instagram','threads')
    ORDER BY CASE provider WHEN 'instagram' THEN 1 WHEN 'facebook' THEN 2 ELSE 3 END,id`)
    .bind(SUBJECT_TYPE,SUBJECT_KEY).all();
  return (result.results||[]).slice(0,MAX_DAILY_CHANNELS).map(row=>({...row,metadata:safeParse(row.metadata_json,{})}));
}

async function channelReadiness(env) {
  const result = await env.DB.prepare(`SELECT provider,status,COUNT(*) AS n FROM marketing_oauth_connections WHERE subject_type=? AND subject_key=? AND provider IN ('facebook','instagram','threads','youtube') GROUP BY provider,status ORDER BY provider,status`).bind(SUBJECT_TYPE,SUBJECT_KEY).all().catch(()=>({results:[]}));
  const rows = result.results || [];
  const active = rows.filter(row=>row.status==='active').map(row=>({provider:row.provider,count:Number(row.n||0)}));
  const activeProviders = active.map(row=>row.provider);
  return {active,activeProviders,socialPublishReady:activeProviders.some(provider=>PROVIDERS.includes(provider)),youtubeConnected:activeProviders.includes('youtube'),youtubeMallShortsReady:false,youtubeBlocker:activeProviders.includes('youtube')?'product_short_video_asset_pipeline_required':'youtube_oauth_connection_required'};
}

async function productLearningMetrics(env,productRowId) {
  return env.DB.prepare(`SELECT p.id,p.product_id,p.product_name,p.price_krw,p.category,p.selection_score,p.is_rocket,p.is_free_shipping,
      COALESCE(c.clicks_7d,0) AS clicks_7d,COALESCE(c.clicks_30d,0) AS clicks_30d,
      COALESCE(m.orders_30d,0) AS orders_30d,COALESCE(m.cancels_30d,0) AS cancels_30d,COALESCE(m.commission_30d,0) AS commission_30d
    FROM affiliate_storefront_products p
    LEFT JOIN (SELECT product_row_id,SUM(CASE WHEN click_date>=date('now','-6 day') THEN clicks ELSE 0 END) AS clicks_7d,SUM(clicks) AS clicks_30d FROM affiliate_storefront_clicks WHERE click_date>=date('now','-29 day') GROUP BY product_row_id) c ON c.product_row_id=p.id
    LEFT JOIN (SELECT product_row_id,SUM(orders) AS orders_30d,SUM(cancels) AS cancels_30d,SUM(commission_krw) AS commission_30d FROM affiliate_product_performance_daily WHERE metric_date>=date('now','-29 day') GROUP BY product_row_id) m ON m.product_row_id=p.id
    WHERE p.id=? AND p.account_id=? AND p.storefront_slug=? AND p.status='active' LIMIT 1`).bind(Number(productRowId),ACCOUNT_ID,STOREFRONT).first();
}

export const DORMANCY_TEST_DAYS=3;
// PROMO-DAILY-FLOOR-20261127: 세 채널이 모두 전날 게시하면 다음 날 전부 hold가 되어 하루 게시 0건이 생겼다(11/26).
// 오늘 아직 아무 채널도 게시하지 않았다면 가장 오래 쉰 채널 하나를 시험 게시로 연다(고취소·기회 0 상품은 제외, 유료 없음).
export function dailyFloorPick(pending,postedToday,opportunityScore){
  if(Number(postedToday)>0||!(Number(opportunityScore)>0)) return null;
  const rest=(row)=>row.daysSinceLastPost==null?Infinity:Number(row.daysSinceLastPost);
  const pick=(pending||[]).filter((row)=>row?.learning?.reason!=='high_cancel_rate').sort((a,b)=>rest(b)-rest(a)||String(a.connection?.provider).localeCompare(String(b.connection?.provider)))[0];
  return pick?{...pick,learning:{...pick.learning,action:'test',reason:'daily_floor'}}:null;
}
export function scorePromotionLearning(input={}) {
  const opportunityScore=clamp(input.opportunityScore,0,100);
  const selectionScore=clamp(input.selectionScore,0,100);
  const visits30d=Math.max(0,Number(input.visits30d||0));
  const outboundClicks30d=Math.max(0,Number(input.outboundClicks30d||0));
  const productClicks30d=Math.max(0,Number(input.productClicks30d||0));
  const orders30d=Math.max(0,Number(input.orders30d||0));
  const cancels30d=Math.max(0,Number(input.cancels30d||0));
  const commission30d=Math.max(0,Number(input.commission30d||0));
  const posts30d=Math.max(0,Number(input.posts30d||0));
  const recentPosts7d=Math.max(0,Number(input.recentPosts7d||0));
  // PROMO-RECOVERY-20261109: 외부 수요 신호(네이버쇼핑·KOSIS)가 없으면 모든 상품이 hold/observe로 굳어
  // '게시 없음 → 데이터 없음 → 게시 없음' 교착이 생긴다(11/03 이후 6일 무게시). 채널이 오래 쉬면 하루 1건 시험 게시를 연다.
  const daysSinceLastPost=input.daysSinceLastPost==null?null:Math.max(0,Number(input.daysSinceLastPost));
  const funnelRate=visits30d>0?clamp(outboundClicks30d/visits30d,0,2):0;
  const earningsPerClick=productClicks30d>0?commission30d/productClicks30d:0;
  const expectedCommissionPerVisit=funnelRate*earningsPerClick;
  const netOrders=Math.max(0,orders30d-cancels30d);
  const cancelRate=orders30d>0?clamp(cancels30d/orders30d,0,1):0;
  const evidence=visits30d+outboundClicks30d*2;
  const confidenceScore=clamp(Math.log2(1+evidence)/Math.log2(41)*100,0,100);
  const coldStart=posts30d===0&&visits30d===0&&productClicks30d===0&&selectionScore>=70;
  const funnelScore=visits30d>=3?clamp(funnelRate*40,0,20):6;
  const valueScore=earningsPerClick>0?clamp(8+Math.log10(1+earningsPerClick)*6,0,20):4;

  const conversionScore=productClicks30d>0?clamp((netOrders/productClicks30d)*100,0,10):2;
  const explorationBonus=coldStart?12:evidence<10?6:evidence<30?3:1;
  const fatiguePenalty=clamp(recentPosts7d*5,0,15);
  const cancellationPenalty=clamp(cancelRate*20,0,20);
  let policyScore=clamp(opportunityScore*0.58+funnelScore+valueScore+conversionScore+explorationBonus-fatiguePenalty-cancellationPenalty,0,100);
  if(coldStart) policyScore=Math.max(policyScore,56);
  let action='hold';
  if(cancelRate>=0.5&&orders30d>=2) action='hold';
  else if(String(input.recommendedAction||'hold')==='hold'&&!coldStart) action='hold';
  else if(policyScore>=78&&outboundClicks30d>=3&&earningsPerClick>0) action='scale';
  else if(policyScore>=55) action='test';
  else if(policyScore>=42) action='observe';
  const dormant=(daysSinceLastPost===null||daysSinceLastPost>=DORMANCY_TEST_DAYS)&&!(cancelRate>=0.5&&orders30d>=2)&&opportunityScore>0;
  if(dormant&&(action==='hold'||action==='observe')) action='test';
  const reason=dormant&&action==='test'&&!coldStart?'dormancy_exploration':coldStart?'cold_start_exploration':cancelRate>=0.5&&orders30d>=2?'high_cancel_rate':fatiguePenalty>=10?'channel_fatigue':expectedCommissionPerVisit>0?'funnel_value_observed':'opportunity_only';
  return {policyScore:Math.round(policyScore*10)/10,action,reason,coldStart,visits30d,outboundClicks30d,funnelRate:Math.round(funnelRate*1000)/1000,productClicks30d,orders30d,cancels30d,commission30d,earningsPerClick:Math.round(earningsPerClick*10)/10,expectedCommissionPerVisit:Math.round(expectedCommissionPerVisit*10)/10,confidenceScore:Math.round(confidenceScore*10)/10,explorationBonus,fatiguePenalty,cancellationPenalty};
}

async function promotionLearningStats(env,provider) {
  const result=await env.DB.prepare(`SELECT r.product_row_id,
    COUNT(DISTINCT CASE WHEN r.status='published' THEN r.id END) AS posts_30d,
    SUM(CASE WHEN r.status='published' AND r.run_date>=date('now','-6 day') THEN 1 ELSE 0 END) AS recent_posts_7d,
    COALESCE(SUM(v.visits),0) AS visits_30d,COALESCE(SUM(o.clicks),0) AS outbound_clicks_30d
    FROM affiliate_promotion_runs r
    LEFT JOIN (SELECT campaign_key,SUM(visits) AS visits FROM affiliate_promotion_visits WHERE visit_date>=date('now','-29 day') GROUP BY campaign_key) v ON v.campaign_key=r.campaign_key
    LEFT JOIN (SELECT campaign_key,SUM(clicks) AS clicks FROM affiliate_promotion_outbound_clicks WHERE click_date>=date('now','-29 day') GROUP BY campaign_key) o ON o.campaign_key=r.campaign_key
    WHERE r.provider=? AND r.run_date>=date('now','-29 day')
    GROUP BY r.product_row_id`).bind(provider).all().catch(()=>({results:[]}));
  return new Map((result.results||[]).map(row=>[Number(row.product_row_id),{posts30d:Number(row.posts_30d||0),recentPosts7d:Number(row.recent_posts_7d||0),visits30d:Number(row.visits_30d||0),outboundClicks30d:Number(row.outbound_clicks_30d||0)}]));
}

async function writePolicySnapshot(env,runDate,product,provider,learning) {
  const now=nowIso();
  await env.DB.prepare(`INSERT INTO affiliate_growth_policy_snapshots(run_date,product_row_id,provider,policy_score,recommended_action,visits_30d,outbound_clicks_30d,funnel_rate,product_clicks_30d,orders_30d,cancels_30d,commission_30d_krw,earnings_per_click_krw,expected_commission_per_visit_krw,confidence_score,exploration_bonus,fatigue_penalty,reason_json,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(run_date,product_row_id,provider) DO UPDATE SET policy_score=excluded.policy_score,recommended_action=excluded.recommended_action,visits_30d=excluded.visits_30d,outbound_clicks_30d=excluded.outbound_clicks_30d,funnel_rate=excluded.funnel_rate,product_clicks_30d=excluded.product_clicks_30d,orders_30d=excluded.orders_30d,cancels_30d=excluded.cancels_30d,commission_30d_krw=excluded.commission_30d_krw,earnings_per_click_krw=excluded.earnings_per_click_krw,expected_commission_per_visit_krw=excluded.expected_commission_per_visit_krw,confidence_score=excluded.confidence_score,exploration_bonus=excluded.exploration_bonus,fatigue_penalty=excluded.fatigue_penalty,reason_json=excluded.reason_json,updated_at=excluded.updated_at`)
    .bind(runDate,Number(product.id),provider,learning.policyScore,learning.action,learning.visits30d,learning.outboundClicks30d,learning.funnelRate,learning.productClicks30d,learning.orders30d,learning.cancels30d,learning.commission30d,learning.earningsPerClick,learning.expectedCommissionPerVisit,learning.confidenceScore,learning.explorationBonus,learning.fatiguePenalty,safeJson({reason:learning.reason,coldStart:learning.coldStart,source:'direct_funnel_plus_estimated_product_revenue'}),now,now).run();
}

async function providerDaysSinceLastPost(env,provider) {
  // 제휴(affiliate)·직접판매(direct) 게시 중 가장 최근 성공 게시일. 기록이 없으면 null(=휴면으로 본다).
  const dates=[];
  for(const table of ['affiliate_promotion_runs','mall_direct_promotion_runs']){
    try{
      const row=await env.DB.prepare(`SELECT MAX(run_date) AS last FROM ${table} WHERE provider=? AND status='published'`).bind(String(provider)).first();
      if(row?.last)dates.push(String(row.last));
    }catch{/* 표가 없으면 건너뜀 */}
  }
  if(!dates.length)return null;
  const last=dates.sort().at(-1);
  const today=kstParts().date;
  return Math.max(0,Math.round((Date.parse(`${today}T00:00:00Z`)-Date.parse(`${last}T00:00:00Z`))/86400000));
}

async function channelPoliciesForProduct(env,runDate,product,connections) {
  const rows=[];
  for(const connection of connections){
    const stats=await promotionLearningStats(env,connection.provider);
    const daysSinceLastPost=await providerDaysSinceLastPost(env,connection.provider);
    const learning=scorePromotionLearning({opportunityScore:product.opportunity_score,recommendedAction:product.recommended_action,selectionScore:product.selection_score,productClicks30d:product.clicks_30d,orders30d:product.orders_30d,cancels30d:product.cancels_30d,commission30d:product.commission_30d,...(stats.get(Number(product.id))||{}),daysSinceLastPost});
    await writePolicySnapshot(env,runDate,product,connection.provider,learning);
    rows.push({connection,learning,daysSinceLastPost});
  }
  return rows.sort((a,b)=>b.learning.policyScore-a.learning.policyScore||String(a.connection.provider).localeCompare(String(b.connection.provider)));
}

export function fallbackContent(product,provider) {
  const name=clean(product?.product_name,90);
  const category=clean(product?.category||'추천',30);
  const angle=clean(product?.campaign_angle||`${category} 실용 비교형 추천`,100);
  const hooks={facebook:`${category}, 지금 살펴볼 이유: ${name}`,instagram:`${category} 구매 전 오늘 확인할 한 가지`,threads:`지금 눈여겨볼 ${category}: ${name}`};
  const bodies={
    facebook:`${angle}\n${name}\n필요한 기능·배송조건·현재 가격을 한 번에 비교해 보세요.`,
    instagram:`${angle}\n${name}\n광고 문구보다 내 상황에 맞는지 비교하는 데 초점을 맞췄습니다.`,
    threads:`${angle}\n${name}\n지금 필요한 사람에게 맞는 선택인지 최신 조건을 확인해 보세요.`,
  };
  return {title:hooks[provider]||hooks.facebook,caption:`${AFFILIATE_DISCLOSURE}\n\n${bodies[provider]||bodies.facebook}\n\n에코디몰에서 자세히 보기`,mode:'rules'};
}

async function aiContent(env,product,provider) {
  const fallback=fallbackContent(product,provider);
  const ai=createOpenAiProvider(env);
  if(!ai.available) return fallback;
  const message=[
    '에코디몰의 능동형 유기적 SNS 영업 콘텐츠를 작성하세요.',
    `채널: ${provider}`,
    `상품명: ${clean(product.product_name,180)}`,
    `카테고리: ${clean(product.category,60)}`,
    `공식 쇼핑몰 순위 신호: ${Number(product.provider_rank||0)>0?Number(product.provider_rank):'미제공'}`,
    `공식 시장 신호: ${clean(product.signal_direction||'unknown',30)}`,
    `주간 선정 등급: ${clean(product.tier||'A',10)}`,
    `주간 슬롯: ${Number(product.slot||0)}`,
    `AI 영업기회 점수: ${Number(product.opportunity_score||0)}/100`,
    `권장행동: ${clean(product.recommended_action,30)}`,
    `캠페인 각도: ${clean(product.campaign_angle,140)}`,
    `최근 7일 에코디몰 클릭: ${Number(product.clicks_7d||0)}`,
    '과장, 최저가·효능·품질 보장, 허위 후기, 긴급 구매 압박을 금지합니다.',
    '상품 나열보다 고객의 문제·선택기준·구매판단에 도움이 되는 정보형 문구를 우선합니다.',
    'URL, 해시태그, 제휴고지문은 넣지 마세요.',
    'JSON만 반환하세요: {"title":"80자 이내","caption":"700자 이내"}',
  ].join('\n');
  try {
    const result=await ai.invoke({taskName:'ekodi-mall-active-sales-promotion',context:{message,page:{section:'marketing',title:'EKODI Mall active sales promotion',pathname:'/ekodibiz/ekodimall'}}});
    const parsed=parseJsonObject(result.text);
    const title=clean(parsed?.title,120); const caption=clean(parsed?.caption,900);
    if(!title||!caption) return fallback;
    return {title,caption:`${AFFILIATE_DISCLOSURE}\n\n${caption}\n\n에코디몰에서 자세히 보기`,mode:'ai',model:clean(result.model,120)};
  } catch(error) { console.error('EKODI Mall active sales content fallback',String(error?.message||error)); return fallback; }
}

function base64ToBytes(value){ const raw=atob(value); return Uint8Array.from(raw,char=>char.charCodeAt(0)); }
async function encryptionKey(secret){ const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(secret||''))); return crypto.subtle.importKey('raw',digest,{name:'AES-GCM'},false,['decrypt']); }
function providerSecret(env,provider){ return provider==='threads'?String(env.THREADS_APP_SECRET||env.META_APP_SECRET||''):String(env.META_APP_SECRET||''); }
async function decryptToken(env,provider,ciphertext){ const secret=providerSecret(env,provider); if(!secret) throw new Error('PLATFORM_SECRET_MISSING'); const [version,iv64,data64]=String(ciphertext||'').split('.'); if(version!=='v1'||!iv64||!data64) throw new Error('CREDENTIAL_FORMAT_INVALID'); const key=await encryptionKey(secret); const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:base64ToBytes(iv64)},key,base64ToBytes(data64)); return new TextDecoder().decode(plain); }
async function fetchJson(url,init={}){ const response=await fetch(url,init); const data=await response.json().catch(()=>({})); if(!response.ok||data?.error) throw new Error(clean(data?.error?.message||data?.message||`HTTP_${response.status}`,500)); return data; }
function graphBase(env){ return `https://graph.facebook.com/${clean(env.META_GRAPH_VERSION||'v25.0',16)}`; }

async function publishFacebook(env,connection,content){ const token=await decryptToken(env,connection.provider,connection.token_ciphertext); const form=new URLSearchParams({url:content.imageUrl,caption:`${content.caption}\n\n${content.linkUrl}`,published:'true',access_token:token}); const data=await fetchJson(`${graphBase(env)}/${encodeURIComponent(connection.external_id)}/photos`,{method:'POST',body:form}); return {id:String(data.post_id||data.id||''),url:data.post_id?`https://www.facebook.com/${data.post_id}`:'',data}; }
async function publishInstagram(env,connection,content){ const token=await decryptToken(env,connection.provider,connection.token_ciphertext); const create=new URLSearchParams({image_url:content.imageUrl,caption:`${content.caption}\n\n${content.linkUrl}`,access_token:token}); const container=await fetchJson(`${graphBase(env)}/${encodeURIComponent(connection.external_id)}/media`,{method:'POST',body:create}); if(!container.id) throw new Error('INSTAGRAM_CONTAINER_FAILED'); const publish=new URLSearchParams({creation_id:String(container.id),access_token:token}); const data=await fetchJson(`${graphBase(env)}/${encodeURIComponent(connection.external_id)}/media_publish`,{method:'POST',body:publish}); let permalink=''; if(data.id){ const detail=new URL(`${graphBase(env)}/${data.id}`); detail.searchParams.set('fields','permalink'); detail.searchParams.set('access_token',token); const info=await fetchJson(detail.href).catch(()=>({})); permalink=safeUrl(info.permalink); } return {id:String(data.id||''),url:permalink,data}; }
async function publishThreads(env,connection,content){ const token=await decryptToken(env,connection.provider,connection.token_ciphertext); const form=new URLSearchParams({media_type:'IMAGE',image_url:content.imageUrl,text:`${clean(content.caption,420)}\n\n${content.linkUrl}`,access_token:token}); const container=await fetchJson(`https://graph.threads.net/v1.0/${encodeURIComponent(connection.external_id)}/threads`,{method:'POST',body:form}); if(!container.id) throw new Error('THREADS_CONTAINER_FAILED'); const publish=new URLSearchParams({creation_id:String(container.id),access_token:token}); const data=await fetchJson(`https://graph.threads.net/v1.0/${encodeURIComponent(connection.external_id)}/threads_publish`,{method:'POST',body:publish}); let permalink=''; if(data.id){ const detail=new URL(`https://graph.threads.net/v1.0/${data.id}`); detail.searchParams.set('fields','permalink'); detail.searchParams.set('access_token',token); const info=await fetchJson(detail.href).catch(()=>({})); permalink=safeUrl(info.permalink); } return {id:String(data.id||''),url:permalink,data}; }
async function executeProvider(env,connection,content){ if(connection.provider==='facebook') return publishFacebook(env,connection,content); if(connection.provider==='instagram') return publishInstagram(env,connection,content); if(connection.provider==='threads') return publishThreads(env,connection,content); throw new Error('PROVIDER_NOT_SUPPORTED'); }

async function ensurePublishChannel(env,connection){ const channelType=connection.provider==='facebook'?'page':connection.provider==='instagram'?'business':'profile'; const now=nowIso(); await env.DB.prepare(`INSERT INTO marketing_publish_channels(subject_type,subject_key,provider,channel_type,display_name,external_account_id,credential_ref,status,config_json,last_check_at,last_error,created_at,updated_at)
  VALUES(?,?,?,?,?,?,'','active',?,?,'',?,?)
  ON CONFLICT(subject_type,subject_key,provider,channel_type,external_account_id) DO UPDATE SET display_name=excluded.display_name,status='active',config_json=excluded.config_json,last_check_at=excluded.last_check_at,last_error='',updated_at=excluded.updated_at`)
  .bind(SUBJECT_TYPE,SUBJECT_KEY,connection.provider,channelType,clean(connection.display_name,120),clean(connection.external_id,160),safeJson({credentialMode:'oauth-vault',oauthConnectionId:Number(connection.id)}),now,now,now).run(); const row=await env.DB.prepare('SELECT id FROM marketing_publish_channels WHERE subject_type=? AND subject_key=? AND provider=? AND channel_type=? AND external_account_id=?').bind(SUBJECT_TYPE,SUBJECT_KEY,connection.provider,channelType,connection.external_id).first(); return Number(row?.id||0); }

async function insertMarketingLedger(env,connection,content,publishResult){ const channelId=await ensurePublishChannel(env,connection); if(!channelId) return; const now=nowIso(); const item=await env.DB.prepare(`INSERT INTO marketing_content_items(subject_type,subject_key,title,content_type,caption,asset_url,link_url,content_json,source,approval_state,created_by,created_at,updated_at)
  VALUES(?,?,?,?,?,?,?,?, 'ai','auto_approved','promotion-ai',?,?)`).bind(SUBJECT_TYPE,SUBJECT_KEY,clean(content.title,240),'social_post',clean(content.caption,12000),content.imageUrl,content.linkUrl,safeJson({campaignKey:content.campaignKey,storefront:STOREFRONT,strategy:STRATEGY,productRowId:content.productRowId,weeklyTier:content.weeklyTier,weeklySlot:content.weeklySlot,signalDirection:content.signalDirection,opportunityScore:content.opportunityScore,recommendedAction:content.recommendedAction,campaignAngle:content.campaignAngle,policyScore:content.policyScore,learningReason:content.learningReason,confidenceScore:content.confidenceScore}),now,now).run(); const contentId=Number(item.meta?.last_row_id||0); if(!contentId) return; await env.DB.prepare(`INSERT INTO marketing_publication_jobs(subject_type,subject_key,content_id,channel_id,schedule_kind,scheduled_at,recurrence_rule,status,requested_by,attempt_count,max_attempts,external_post_id,external_post_url,provider_response_json,last_error,published_at,created_at,updated_at)
  VALUES(?,?,?,?,'immediate',?,'','published','ai',1,1,?,?,?,'',?,?,?)`).bind(SUBJECT_TYPE,SUBJECT_KEY,contentId,channelId,now,clean(publishResult.id,240),safeUrl(publishResult.url),safeJson({ok:true,provider:connection.provider}),now,now,now).run(); }

async function upsertRun(env,values){ const now=nowIso(); await env.DB.prepare(`INSERT INTO affiliate_promotion_runs(run_date,product_row_id,product_id,provider,connection_id,campaign_key,status,ai_mode,ai_model,content_json,external_post_id,external_post_url,last_error,published_at,created_at,updated_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(run_date,product_row_id,provider,connection_id) DO UPDATE SET campaign_key=excluded.campaign_key,status=excluded.status,ai_mode=excluded.ai_mode,ai_model=excluded.ai_model,content_json=excluded.content_json,external_post_id=excluded.external_post_id,external_post_url=excluded.external_post_url,last_error=excluded.last_error,published_at=excluded.published_at,updated_at=excluded.updated_at`)
  .bind(values.runDate,Number(values.productRowId),clean(values.productId,100),clean(values.provider,30),Number(values.connectionId),clean(values.campaignKey,160),clean(values.status,40),clean(values.aiMode,30),clean(values.aiModel,120),safeJson(values.content||{}),clean(values.externalPostId,240),safeUrl(values.externalPostUrl),clean(values.lastError,1000),values.publishedAt||null,now,now).run(); }

export async function getMallPromotionStatus(env){
  if(!(await schemaReady(env))) return {enabled:true,schemaReady:false,status:'schema_required'};
  const [gate,connections,readiness,latest,today,weeklyBoard]=await Promise.all([
    autonomyGate(env),activeConnections(env),channelReadiness(env),
    env.DB.prepare('SELECT run_date,status,provider,published_at,last_error,updated_at,content_json FROM affiliate_promotion_runs ORDER BY id DESC LIMIT 1').first().catch(()=>null),
    env.DB.prepare("SELECT COUNT(*) AS planned,SUM(CASE WHEN status='published' THEN 1 ELSE 0 END) AS published,SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed FROM affiliate_promotion_runs WHERE run_date=?").bind(kstParts().date).first().catch(()=>null),
    getWeeklyPromotionBoardStatus(env),
  ]);
  const latestContent=safeParse(latest?.content_json,{});
  return {enabled:true,schemaReady:true,scheduler:true,organicOnly:true,paidActivation:false,strategy:STRATEGY,subject:`${SUBJECT_TYPE}:${SUBJECT_KEY}`,channels:connections.map(row=>row.provider),channelReadiness:readiness,gate,weeklyBoard,today:{planned:Number(today?.planned||0),published:Number(today?.published||0),failed:Number(today?.failed||0)},lastRun:latest?{date:latest.run_date,status:latest.status,provider:latest.provider,publishedAt:latest.published_at||null,error:latest.last_error||'',productRowId:Number(latestContent.productRowId||0),weeklyTier:latestContent.weeklyTier||'',signalDirection:latestContent.signalDirection||'',opportunityScore:Number(latestContent.opportunityScore||0),recommendedAction:latestContent.recommendedAction||'',policyScore:Number(latestContent.policyScore||0),learningReason:latestContent.learningReason||'',confidenceScore:Number(latestContent.confidenceScore||0),updatedAt:latest.updated_at}:null};
}

export async function runMallPromotionAutomation(env,{reason='cron',force=false}={}){
  if(!(await schemaReady(env))) return {ok:false,status:'schema_required'};
  const kst=kstParts();
  if(!force&&kst.hour<RUN_AFTER_KST_HOUR) return {ok:true,status:'not_due',runDate:kst.date};
  const board=await ensureWeeklyPromotionBoard(env,{reason,force:false});
  if(!board?.ok&&board?.status==='schema_required') return {ok:false,status:'schema_required'};
  const product=board?.todayProduct||null;
  if(!product) return {ok:true,status:'no_products',runDate:kst.date,strategy:STRATEGY,board};
  const metrics=await productLearningMetrics(env,product.id);
  if(!metrics) return {ok:true,status:'no_products',runDate:kst.date,strategy:STRATEGY,board};
  Object.assign(product,metrics);
  const gate=await autonomyGate(env);
  const connections=await activeConnections(env);
  if(!connections.length) return {ok:true,status:'connection_required',runDate:kst.date,strategy:STRATEGY,gate,board,todayProduct:{productRowId:Number(product.id),productId:product.product_id,productName:product.product_name}};
  const policies=await channelPoliciesForProduct(env,kst.date,product,connections);
  if(!gate.allowed){
    for(const {connection,learning} of policies){
      await upsertRun(env,{runDate:kst.date,productRowId:product.id,productId:product.product_id,provider:connection.provider,connectionId:connection.id,campaignKey:campaignKey(kst.date,connection.provider,product.id),status:'approval_required',aiMode:'rules',content:{reason,productRowId:Number(product.id),weeklyTier:product.tier,weeklySlot:Number(product.slot||0),signalDirection:product.signal_direction,providerRank:Number(product.provider_rank||0),boardEvidence:product.boardEvidence||{},opportunityScore:Number(product.opportunity_score||0),recommendedAction:learning.action,baseRecommendedAction:clean(product.recommended_action,30),campaignAngle:clean(product.campaign_angle,160),policyScore:learning.policyScore,learningReason:learning.reason,expectedCommissionPerVisitKrw:learning.expectedCommissionPerVisit,confidenceScore:learning.confidenceScore},lastError:gate.reason});
    }
    return {ok:true,status:'approval_required',runDate:kst.date,strategy:STRATEGY,gate,board};
  }
  if(gate.maxDailyPosts<=0) return {ok:true,status:'no_action',runDate:kst.date,strategy:STRATEGY,reason:'daily_post_limit_zero',board};
  const existing=await env.DB.prepare('SELECT provider,connection_id,status FROM affiliate_promotion_runs WHERE run_date=? AND product_row_id=?').bind(kst.date,Number(product.id)).all();
  const completed=new Set((existing.results||[]).filter(row=>['published','publishing','planned'].includes(row.status)).map(row=>String(row.provider)+':'+String(row.connection_id)));
  const directReady=await d1SchemaReady(env.DB,['mall_direct_promotion_runs']).catch(()=>false);
  if(directReady){ const directToday=await env.DB.prepare("SELECT provider,connection_id FROM mall_direct_promotion_runs WHERE run_date=? AND status IN ('published','publishing')").bind(kst.date).all().catch(()=>({results:[]})); for(const row of directToday.results||[]) completed.add(String(row.provider)+':'+String(row.connection_id)); }
  let directCandidates=null;
  const pending=policies.filter(({connection})=>!completed.has(String(connection.provider)+':'+String(connection.id)));
  const scale=pending.filter(row=>row.learning.action==='scale');
  const tests=pending.filter(row=>row.learning.action==='test');
  let selected=scale.length?scale.slice(0,gate.maxDailyPosts):tests.slice(0,Math.min(1,gate.maxDailyPosts));
  if(!selected.length){ const floor=dailyFloorPick(pending,completed.size,Number(product.opportunity_score||0)); if(floor) selected=[floor]; }
  const selectedKeys=new Set(selected.map(({connection})=>String(connection.provider)+':'+String(connection.id)));
  const results=pending.filter(({connection})=>!selectedKeys.has(String(connection.provider)+':'+String(connection.id))).map(({connection,learning})=>({provider:connection.provider,status:'no_action',recommendedAction:learning.action,policyScore:learning.policyScore,reason:learning.reason,confidenceScore:learning.confidenceScore}));
  if(!selected.length){
    const status=pending.length?'no_action':'already_done';
    return {ok:true,status,runDate:kst.date,reason,strategy:STRATEGY,board:{weekKey:board.weekKey,daySlot:board.daySlot,boardStatus:board.boardStatus},todayProduct:{productRowId:Number(product.id),productId:product.product_id,productName:product.product_name,tier:product.tier,slot:Number(product.slot||0)},results};
  }
  const deferred=[];
  for(const {connection,learning} of selected){
    const slotMinute=irregularSlotMinute(kst.date,connection.provider);
    if(!force&&kst.minute<slotMinute){ deferred.push({provider:connection.provider,slotKst:`${String(Math.floor(slotMinute/60)).padStart(2,'0')}:${String(slotMinute%60).padStart(2,'0')}`}); continue; }
    const homepagePost=directReady?await pickApprovedHomepage(env,connection.provider):null;
    if(homepagePost||(directReady&&promotionLane(kst.date,connection.provider)==='direct')){
      if(!homepagePost&&directCandidates===null) directCandidates=[...await fetchDirectCandidates(env), ...await fetchBookCandidates(env)];
      const direct=homepagePost||await pickDirectProduct(env,directCandidates,kst.date,connection.provider);
      if(direct){
        const dKey=`mall-direct-${String(kst.date).replaceAll('-','')}-${slug(connection.provider)}-${slug(direct.shareCode)}`;
        const dContent={...directContent(direct,connection.provider,kst.date),campaignKey:dKey};
        await recordDirectRun(env,{runDate:kst.date,shareCode:direct.shareCode,productName:direct.name,provider:connection.provider,connectionId:connection.id,campaignKey:dKey,status:'publishing',content:dContent});
        try {
          const published=await executeProvider(env,connection,dContent);
          await recordDirectRun(env,{runDate:kst.date,shareCode:direct.shareCode,productName:direct.name,provider:connection.provider,connectionId:connection.id,campaignKey:dKey,status:'published',content:dContent,externalPostId:published.id,externalPostUrl:published.url,publishedAt:nowIso()});
          results.push({provider:connection.provider,status:'published',lane:'direct',campaignKey:dKey,shareCode:direct.shareCode});
        } catch(error){
          const message=clean(error?.message||error,1000);
          await recordDirectRun(env,{runDate:kst.date,shareCode:direct.shareCode,productName:direct.name,provider:connection.provider,connectionId:connection.id,campaignKey:dKey,status:'failed',content:dContent,lastError:message});
          results.push({provider:connection.provider,status:'failed',lane:'direct',campaignKey:dKey,error:message});
        }
        continue;
      }
    }
    const keyValue=campaignKey(kst.date,connection.provider,product.id);
    const linkUrl=promotionLinkUrl(keyValue);
    const imageUrl=promotionImageUrl(product.id);
    const generated=await aiContent(env,product,connection.provider);
    const content={title:generated.title,caption:generated.caption,imageUrl,linkUrl,campaignKey:keyValue,productRowId:Number(product.id),productId:clean(product.product_id,100),weeklyTier:clean(product.tier||'A',10),weeklySlot:Number(product.slot||0),signalDirection:clean(product.signal_direction||'unknown',30),providerRank:Number(product.provider_rank||0),boardEvidence:product.boardEvidence||{},opportunityScore:Number(product.opportunity_score||0),recommendedAction:learning.action,baseRecommendedAction:clean(product.recommended_action,30),campaignAngle:clean(product.campaign_angle,160),policyScore:learning.policyScore,learningReason:learning.reason,expectedCommissionPerVisitKrw:learning.expectedCommissionPerVisit,confidenceScore:learning.confidenceScore};
    await upsertRun(env,{runDate:kst.date,productRowId:product.id,productId:product.product_id,provider:connection.provider,connectionId:connection.id,campaignKey:keyValue,status:'publishing',aiMode:generated.mode,aiModel:generated.model||'',content});
    try {
      const published=await executeProvider(env,connection,content);
      const publishedAt=nowIso();
      await upsertRun(env,{runDate:kst.date,productRowId:product.id,productId:product.product_id,provider:connection.provider,connectionId:connection.id,campaignKey:keyValue,status:'published',aiMode:generated.mode,aiModel:generated.model||'',content,externalPostId:published.id,externalPostUrl:published.url,publishedAt});
      await insertMarketingLedger(env,connection,content,published).catch(error=>console.error('EKODI Mall marketing ledger write failed after publication',String(error?.message||error)));
      results.push({provider:connection.provider,status:'published',campaignKey:keyValue,productRowId:Number(product.id),weeklyTier:product.tier,weeklySlot:Number(product.slot||0),signalDirection:product.signal_direction,recommendedAction:learning.action,policyScore:learning.policyScore,expectedCommissionPerVisitKrw:learning.expectedCommissionPerVisit,confidenceScore:learning.confidenceScore,externalPostUrl:safeUrl(published.url)});
    } catch(error){
      const message=clean(error?.message||error,1000);
      await upsertRun(env,{runDate:kst.date,productRowId:product.id,productId:product.product_id,provider:connection.provider,connectionId:connection.id,campaignKey:keyValue,status:'failed',aiMode:generated.mode,aiModel:generated.model||'',content,lastError:message});
      results.push({provider:connection.provider,status:'failed',campaignKey:keyValue,recommendedAction:learning.action,policyScore:learning.policyScore,error:message});
    }
  }
  const published=results.some(row=>row.status==='published');
  const failed=results.some(row=>row.status==='failed');
  return {ok:!failed||published,status:published?'ran':failed?'failed':deferred.length?'scheduled':'no_action',runDate:kst.date,reason,strategy:STRATEGY,deferred,board:{weekKey:board.weekKey,daySlot:board.daySlot,boardStatus:board.boardStatus},todayProduct:{productRowId:Number(product.id),productId:product.product_id,productName:product.product_name,tier:product.tier,slot:Number(product.slot||0)},results};
}

export async function handleMallPromotionRequest(request,env){
  const url=new URL(request.url);
  const outbound=url.pathname.match(/^\/r\/mall\/outbound\/([a-z0-9_-]{8,160})\/(\d+)$/i);
  if(outbound&&request.method==='POST'){
    if(!(await schemaReady(env))) return new Response(null,{status:503,headers:{'cache-control':'no-store'}});
    const key=clean(decodeURIComponent(outbound[1]),160);
    const productRowId=Number(outbound[2]);
    const row=await env.DB.prepare(`SELECT campaign_key,status,product_row_id FROM affiliate_promotion_runs WHERE campaign_key=? AND product_row_id=? ORDER BY id DESC LIMIT 1`).bind(key,productRowId).first().catch(()=>null);
    if(!row||!['published','publishing','planned'].includes(row.status)) return new Response(null,{status:404,headers:{'cache-control':'no-store'}});
    const today=kstParts().date;
    await env.DB.prepare(`INSERT INTO affiliate_promotion_outbound_clicks(campaign_key,click_date,clicks,updated_at) VALUES(?,?,1,?) ON CONFLICT(campaign_key,click_date) DO UPDATE SET clicks=affiliate_promotion_outbound_clicks.clicks+1,updated_at=excluded.updated_at`).bind(key,today,nowIso()).run().catch(()=>{});
    return new Response(null,{status:204,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
  }
  const match=url.pathname.match(/^\/r\/mall\/([a-z0-9_-]{8,160})$/i);
  if(!match||request.method!=='GET') return null;
  if(!(await schemaReady(env))) return new Response('Not ready',{status:503});
  const key=clean(decodeURIComponent(match[1]),160);
  const row=await env.DB.prepare('SELECT campaign_key,provider,product_id,status FROM affiliate_promotion_runs WHERE campaign_key=? ORDER BY id DESC LIMIT 1').bind(key).first();
  if(!row||!['published','publishing','planned'].includes(row.status)) return new Response('Not found',{status:404});
  const today=kstParts().date;
  await env.DB.prepare(`INSERT INTO affiliate_promotion_visits(campaign_key,visit_date,visits,updated_at) VALUES(?,?,1,?) ON CONFLICT(campaign_key,visit_date) DO UPDATE SET visits=affiliate_promotion_visits.visits+1,updated_at=excluded.updated_at`).bind(key,today,nowIso()).run().catch(()=>{});
  const target=new URL(MALL_PUBLIC_URL);
  target.searchParams.set('utm_source',clean(row.provider,30));
  target.searchParams.set('utm_medium','organic_social');
  target.searchParams.set('utm_campaign',key);
  if(row.product_id) target.searchParams.set('product',clean(row.product_id,100));
  return new Response(null,{status:302,headers:{location:target.href,'cache-control':'no-store','x-content-type-options':'nosniff'}});
}

export const MALL_PROMOTION_DEFAULTS=Object.freeze({subjectType:SUBJECT_TYPE,subjectKey:SUBJECT_KEY,storefront:STOREFRONT,accountId:ACCOUNT_ID,providers:PROVIDERS,runAfterKstHour:RUN_AFTER_KST_HOUR,maxDailyChannels:MAX_DAILY_CHANNELS,disclosure:AFFILIATE_DISCLOSURE,strategy:STRATEGY});
