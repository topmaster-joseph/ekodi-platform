// 최고관리자 화면이 사이트관리 메뉴를 읽을 때 쓰는 통합 로그인 확인(ADMIN-SITE-FUNCTION-HUB-001 · ADMIN-MODULE-WORKBENCH-001).
// 로그인은 한 번만: 만료된 로그인은 조용히 갱신하고, 풀려 있으면 자동으로 통합 로그인을 다녀온다(링크를 누르지 않아도 된다).
// 로그인 자체를 건너뛰지 않으며, 권한은 서버가 매번 확인한다.
const CATALOG_URL = '/workspace-api/v1/site-chrome/admin-catalog';
const RESTORE_KEY = 'ekodi-admin-member-restore';
const RESTORE_WAIT_MS = 10 * 60 * 1000;
export async function memberToken() {
  try {
    const session = await import('/checkin/common.js');
    await session.consumeHandoff().catch(() => {});
    return await session.token();
  } catch { return ''; }
}
// screen: 복구를 요청한 화면. 그 사이 다른 메뉴로 옮겼으면(화면이 숨겨졌으면) 입력 중인 내용을 잃지 않게 이동하지 않는다.
export function restoreMemberSession(screen) {
  if (window.top !== window.self) return false;
  if (!screen?.isConnected || !screen.getClientRects().length) return false;
  try {
    const at = Number(sessionStorage.getItem(RESTORE_KEY) || 0);
    if (Date.now() - at < RESTORE_WAIT_MS) return false;
    sessionStorage.setItem(RESTORE_KEY, String(Date.now()));
  } catch { return false; }
  location.assign(`/auth/?site=portal&direct=1&return_to=${encodeURIComponent(location.href.split('#')[0])}`);
  return true;
}
export async function fetchSiteCatalog() {
  const token = await memberToken();
  if (!token) return { sites: [], error: 'NO_MEMBER_SESSION' };
  try {
    const response = await fetch(CATALOG_URL, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, cache: 'no-store', credentials: 'omit' });
    const data = response.ok ? await response.json() : null;
    return data && Array.isArray(data.sites) ? data : { sites: [], error: `HTTP_${response.status}` };
  } catch { return { sites: [], error: 'NETWORK' }; }
}
