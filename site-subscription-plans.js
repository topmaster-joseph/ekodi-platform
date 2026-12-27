// 에코디 사이트 구독 등급 (모든 사이트 공통 '고급 구독' 판별 장치, 1단계: 결제 꺼짐).
//
// 등급: free(무료) · premium(고급). 기능마다 필요한 등급을 FEATURE_PLANS에 적고, 서버가 그 등급으로만 엽니다.
// 등급 결정 순서: ① D1 site_subscription_plans 행(최고관리자 지정 또는 결제 기록) → ② 기본값.
// 기본값: 에코디 직영 사이트는 premium(지금처럼 그대로 사용), 그 밖의 사이트(외부 매장·위탁 사이트·새 가입 사이트)는 free.
// 결제: 무형 상품용 토스 상점아이디가 생기기 전까지 BILLING_ENABLED=false — 등급 변경은 최고관리자만 기록합니다.
import { canonicalEdocTenant } from './workspace-edoc-profiles.js';

export const BILLING_ENABLED=false;
export const SITE_PLANS=Object.freeze({
  free:Object.freeze({id:'free',label:'무료'}),
  premium:Object.freeze({id:'premium',label:'고급 구독'}),
});
// 기능 → 필요한 등급. 전자문서: 보관은 무료, 순차 전자서명(요청·링크·서명자 변경)은 고급.
export const FEATURE_PLANS=Object.freeze({
  'edocs.archive':'free',
  'edocs.sign':'premium',
});
// 에코디가 직접 운영하는 사이트(2026-12-10 결정: 모두 고급으로 지정, 요금 없음).
export const EKODI_OPERATED_SITES=Object.freeze(new Set([
  'cgma','cgmurrc','ekodi-church','ekodimission','ekodi-biz','ekodi-lab','ekoditrade','ekodimall',
  'jubilee-distribution','open-distribution','mnubiz','guro',
  // 2026-12-28 소유자 지시: 비비큐 무안청계점 직원 전자근로계약서.
  'bbqcg',
]));
const RANK={free:0,premium:1};
export const defaultSitePlan=tenant=>EKODI_OPERATED_SITES.has(canonicalEdocTenant(tenant))?'premium':'free';
export const planAllows=(plan,feature)=>RANK[plan||'free']>=RANK[FEATURE_PLANS[feature]||'premium'];

// Never throws: a missing table (migration not yet applied) or a read error falls back to the default.
export async function resolveSitePlan(env,tenant){
  const slug=canonicalEdocTenant(tenant);
  const fallback=defaultSitePlan(slug);
  try{
    const row=await env?.DB?.prepare('SELECT plan,source,note,updated_at FROM site_subscription_plans WHERE workspace_id=? LIMIT 1').bind(slug).first();
    if(row&&SITE_PLANS[row.plan])return {tenant:slug,plan:row.plan,source:row.source||'manual',note:row.note||'',updated_at:Number(row.updated_at||0),default_plan:fallback};
  }catch{}
  return {tenant:slug,plan:fallback,source:EKODI_OPERATED_SITES.has(slug)?'ekodi-operated':'default',note:'',updated_at:0,default_plan:fallback};
}

export async function setSitePlan(env,{tenant,plan,note='',actor='',now=Date.now()}){
  const slug=canonicalEdocTenant(tenant);
  if(!SITE_PLANS[plan])return {ok:false,code:'PLAN_INVALID'};
  const before=await resolveSitePlan(env,slug);
  const cleanNote=String(note||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,200);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO site_subscription_plans (workspace_id,plan,source,note,updated_by,updated_at) VALUES (?,?,'manual',?,?,?)
      ON CONFLICT(workspace_id) DO UPDATE SET plan=excluded.plan,source='manual',note=excluded.note,updated_by=excluded.updated_by,updated_at=excluded.updated_at`).bind(slug,plan,cleanNote,String(actor||''),now),
    env.DB.prepare('INSERT INTO site_subscription_plan_events (id,workspace_id,from_plan,to_plan,note,actor,created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(),slug,before.plan,plan,cleanNote,String(actor||''),now),
  ]);
  return {ok:true,tenant:slug,plan,previous:before.plan};
}
