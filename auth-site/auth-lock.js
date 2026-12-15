// 2026-12-15 회장 보고 "로그인이 너무 오래 걸려": 로그인 창이 서버에 묻기도 전에 8초 넘게 멈추던 문제.
// supabase-js 는 같은 사이트의 여러 탭·여러 클라이언트가 로그인 정보를 함께 쓰지 못하게 브라우저 잠금(navigator.locks)을
// 기한 없이 기다린다. 탭이 많이 열려 있거나 다른 탭이 갱신 중이면 그대로 멈춘다.
// 여기서는 잠금을 최대 2.5초만 기다리고, 그 뒤에는 이 탭에서 바로 진행한다(Supabase 가 공식 지원하는 auth.lock 옵션).
// 갱신 토큰 재사용은 Supabase 의 재사용 허용 구간(기본 10초)이 흡수한다.
export const EKODI_AUTH_LOCK_WAIT_MS = 2500;
export async function ekodiAuthLock(name, acquireTimeout, fn) {
  const locks = globalThis.navigator?.locks;
  if (!locks?.request) return await fn();
  const wait = acquireTimeout === 0 ? 0 : Math.min(acquireTimeout > 0 ? acquireTimeout : EKODI_AUTH_LOCK_WAIT_MS, EKODI_AUTH_LOCK_WAIT_MS);
  const controller = new AbortController();
  let granted = false;
  const timer = setTimeout(() => { if (!granted) controller.abort(); }, wait);
  try {
    return await locks.request(name, { mode: 'exclusive', signal: controller.signal }, async () => { granted = true; clearTimeout(timer); return await fn(); });
  } catch (error) {
    if (!granted && error?.name === 'AbortError') return await fn();
    throw error;
  } finally { clearTimeout(timer); }
}
