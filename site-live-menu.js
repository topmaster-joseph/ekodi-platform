// SITE-MYPAGE-LIVE-SETTINGS-001 (2026-12-24 소유자 지시): 사이트별 라이브방송 설정은 그 사이트 마이페이지
// 「사이트관리」 안 「방송설정」·「채널설정」에서 확인·수정한다. 방송 준비실은 하나(EKODI Live 모듈)이며
// 같은 출처 프레임(?embed=my)으로만 열린다. 메뉴는 표시용이고 진행자 권한은 스튜디오(/host-access)가 다시 확인한다.
import { realtimeTenant, realtimeTenantList } from './realtime-tenant-registry.js';

export const LIVE_MENU_KEYS = Object.freeze(['live-broadcast', 'live-channel']);
// 에코디교회는 자체 마이페이지에 「방송설정」·「채널설정」 탭이 이미 있다(ekodi-church my/index.html).
const CHANNEL_CENTER_KEYS = new Set(['publishing', 'channels']);
const OWN_TABS = new Set(['ekodichurch']);

export function siteLiveStudioPath(subjectKey) {
  const tenant = realtimeTenant(subjectKey);
  if (!tenant || OWN_TABS.has(tenant.apiTenant)) return '';
  return /^\/[a-z0-9/-]+\/$/.test(tenant.path) ? tenant.path : '';
}

export function withLiveMenu(adminHub, subjectKey) {
  const path = siteLiveStudioPath(subjectKey);
  if (!adminHub || !path || !Array.isArray(adminHub.groups)) return adminHub;
  if (adminHub.groups.some((g) => (g.items || []).some((i) => LIVE_MENU_KEYS.includes(i.key)))) return adminHub;
  const studio = `${path}?mode=studio&embed=my`;
  const broadcast = { key: 'live-broadcast', label: '방송설정', href: studio, top: false };
  // CHANNEL-CENTER-UNIFIED-001 (2026-12-24 소유자 지시): 채널 설정은 「채널관리」 한 곳(방송 송출 탭 포함)으로 모으고,
  // 「방송설정」은 바로 그 옆에 둔다. 채널관리가 없는 사이트만 따로 「채널설정」을 남긴다.
  const home = adminHub.groups.find((g) => (g.items || []).some((i) => CHANNEL_CENTER_KEYS.has(i.key)));
  if (home) return Object.freeze({ ...adminHub, groups: adminHub.groups.map((g) => g !== home ? g : { ...g, items: g.items.flatMap((i) => CHANNEL_CENTER_KEYS.has(i.key) ? [i, broadcast] : [i]) }) });
  return Object.freeze({ ...adminHub, groups: [...adminHub.groups, { id: 'live', label: '라이브방송', items: [
    broadcast,
    { key: 'live-channel', label: '채널설정', href: `${studio}&studioTab=delivery`, top: false },
  ] }] });
}

// 채널관리 「방송 송출」 탭이 여는 주소(사이트 채널 subject → 방송 준비실 송출 탭).
export function siteLiveDeliveryPaths() {
  return Object.fromEntries(realtimeTenantList().flatMap((t) => {
    const src = OWN_TABS.has(t.apiTenant) ? '/live/church/?mode=studio&embed=church-mypage&studioTab=delivery' : `${t.path}?mode=studio&embed=my&studioTab=delivery`;
    return [...new Set([t.id, t.apiTenant])].map((key) => [key, src]);
  }));
}
