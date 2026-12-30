// SITE-MYPAGE-LIVE-SETTINGS-001 (2026-12-24 소유자 지시): 사이트별 라이브방송 설정은 그 사이트 마이페이지
// 「사이트관리」 안 「방송설정」·「채널설정」에서 확인·수정한다. 방송 준비실은 하나(EKODI Live 모듈)이며
// 같은 출처 프레임(?embed=my)으로만 열린다. 메뉴는 표시용이고 진행자 권한은 스튜디오(/host-access)가 다시 확인한다.
import { realtimeTenant, realtimeTenantList } from './realtime-tenant-registry.js';

export const LIVE_MENU_KEYS = Object.freeze(['live-broadcast', 'live-channel']);
// 에코디교회는 자체 마이페이지에 「방송설정」·「채널설정」 탭이 이미 있다(ekodi-church my/index.html).
const CHANNEL_CENTER_KEYS = new Set(['publishing', 'channels']);
const OWN_TABS = new Set(['ekodichurch']);
// LIVE-STUDIO-FRAME-001 (2026-12-30): 준비실은 화면 높이(100dvh)를 기준으로 배치되므로, PC 2단 배치에서는 틀도 화면 높이에 맞춘다.
// 이 표시가 없으면 틀이 360px에 갇혀 설정 칸이 잘린다. 한 줄로 쌓이는 휴대폰·태블릿은 내용 높이를 따른다.
const STUDIO_VIEW = Object.freeze({ studio: 'wide' });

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
  const broadcast = { key: 'live-broadcast', label: '방송설정', href: studio, top: false, view: STUDIO_VIEW };
  // CHANNEL-CENTER-UNIFIED-001 (2026-12-24 소유자 지시): 채널 설정은 「채널관리」 한 곳으로 모으고,
  // 「방송설정」은 바로 그 옆에 둔다. 채널관리가 없는 사이트만 따로 「채널설정」을 남긴다.
  const home = adminHub.groups.find((g) => (g.items || []).some((i) => CHANNEL_CENTER_KEYS.has(i.key)));
  if (home) return Object.freeze({ ...adminHub, groups: adminHub.groups.map((g) => g !== home ? g : { ...g, items: g.items.flatMap((i) => CHANNEL_CENTER_KEYS.has(i.key) ? [i, broadcast] : [i]) }) });
  return Object.freeze({ ...adminHub, groups: [...adminHub.groups, { id: 'live', label: '라이브방송', items: [
    broadcast,
    { key: 'live-channel', label: '채널설정', href: `${studio}&studioTab=delivery`, top: false, view: STUDIO_VIEW },
  ] }] });
}

// 채널관리 「방송 송출」 탭이 여는 주소(사이트 채널 subject → 방송 준비실 송출 탭).
export function siteLiveDeliveryPaths() {
  return Object.fromEntries(realtimeTenantList().flatMap((t) => {
    const src = OWN_TABS.has(t.apiTenant) ? '/live/church/?mode=studio&embed=church-mypage&studioTab=delivery' : `${t.path}?mode=studio&embed=my&studioTab=delivery`;
    return [...new Set([t.id, t.apiTenant])].map((key) => [key, src]);
  }));
}

// CHANNEL-TABS-SPLIT-001 (2026-12-27 소유자 지시): 「검색·홍보」는 채널관리 안쪽 탭이 아니라 채널관리와 나란한 독립 메뉴다.
// 같은 화면의 한 칸을 여는 표시용 메뉴이며, 채널관리가 없는 계정에는 생기지 않는다. 자체 배치표(선교회)로 이미 나눈 사이트는 그대로 둔다.
const GROWTH_KEY = 'publishing-growth';
export function withGrowthMenu(adminHub, subjectKey) {
  if (!adminHub || !Array.isArray(adminHub.groups) || /^ekodi-?mall$/.test(String(subjectKey || ''))) return adminHub;
  const items = adminHub.groups.flatMap((g) => g.items || []);
  if (items.some((i) => i.key === GROWTH_KEY)) return adminHub;
  const center = items.find((i) => CHANNEL_CENTER_KEYS.has(i.key) && !i.top);
  if (!center) return adminHub;
  const main = { ...center, view: { ...center.view, hide: [...(center.view?.hide || []), '[data-cct-tab="growth"]'], off: '.cct-tabs:has([data-cct-tab="growth"][aria-selected="true"]) [data-cct-tab="overview"]' } };
  const growth = { ...center, key: GROWTH_KEY, label: center.readOnly ? '검색·홍보 (읽기)' : '검색·홍보', view: { click: '[data-cct-tab="growth"]', hide: ['.cct-tabs', '.channel-workbench>.empty'] } };
  return Object.freeze({ ...adminHub, groups: adminHub.groups.map((g) => {
    if (!(g.items || []).includes(center)) return g;
    const out = g.items.map((i) => i === center ? main : i), at = out.indexOf(main);
    out.splice(out[at + 1]?.key === 'live-broadcast' ? at + 2 : at + 1, 0, growth);
    return { ...g, items: out };
  }) });
}
