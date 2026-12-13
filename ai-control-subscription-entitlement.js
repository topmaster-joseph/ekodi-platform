// EKODIPAY-ENTITLEMENT-002 — 사이트별 구독 이용 권한 공통 판정 (2026-12-13, 이슈 #12046 11단계).
// 에코디페이 구독 테이블(ekodi-auth D1, migrations/202612131500_ekodipay_subscriptions.sql)을 같은 DB를 쓰는 Worker가 직접 읽는다.
// 권한 = 카드 등록이 끝난 구독 중 실제 결제(또는 무료 체험)로 늘어난 entitlement_until 이 아직 지나지 않은 것.
// 결제 확인 전·만료·즉시 해지된 구독은 권한이 없다. 테이블이 아직 없거나 DB 오류면 권한 없음(fail closed).
// 에코디AI(ai-control-worker.js)와 에코디페이 구독(ekodipay-subscriptions.js)이 같은 함수를 쓴다.
export const ENTITLEMENT_SITES = Object.freeze(['homepage', 'church', 'ai', 'office', 'marketing', 'edu', 'biz', 'studio', 'other']);

export async function activeEntitlements(db, ownerRef, site, now = Date.now()) {
  const owner = String(ownerRef || '').trim();
  if (!db?.prepare || !owner || !ENTITLEMENT_SITES.includes(site)) return [];
  try {
    const at = new Date(typeof now === 'number' ? now : Date.parse(now)).toISOString();
    const r = await db.prepare("SELECT id, plan, order_name, status, entitlement_until FROM ekodipay_subscriptions WHERE owner_ref=? AND site=? AND status<>'incomplete' AND entitlement_until IS NOT NULL AND entitlement_until>? ORDER BY entitlement_until DESC LIMIT 20")
      .bind(owner, site, at).all();
    return (r?.results || []).map(s => ({ id: s.id, plan: s.plan, name: s.order_name, status: s.status, until: s.entitlement_until, trial: s.status === 'trialing' }));
  } catch { return []; }
}

export async function hasSiteEntitlement(db, ownerRef, site, now = Date.now()) {
  return (await activeEntitlements(db, ownerRef, site, now)).length > 0;
}
