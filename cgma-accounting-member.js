// 정회원 화면 부트스트랩: 에코디 통합 로그인 세션을 읽어 공통 회계 모듈을 회원(열람) 모드로 띄운다.
import { mountCgmaAccounting } from '/cgma/admin/assets/cgma-accounting-ui.js?v=accounting-20261221-grouphead';
const SESSION_KEY = 'sb-renzehysxirjilvdxacv-auth-token';
const root = document.getElementById('cgmaAccountingRoot');
const loginUrl = () => `/auth/?site=cgma&return_to=${encodeURIComponent(location.href)}`;
function token() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return '';
    const value = JSON.parse(raw), session = value?.currentSession || value?.session || value;
    const access = String(session?.access_token || ''), expires = Number(session?.expires_at || 0);
    return access && (!expires || expires > Math.floor(Date.now() / 1000) + 30) ? access : '';
  } catch { return ''; }
}
function showLogin(text) {
  root.innerHTML = `<div class="cgma-member-login"><p></p><a href="${loginUrl()}">정회원 로그인</a></div>`;
  root.querySelector('p').textContent = text;
}
if (root) {
  if (!token()) showLogin('수입·지출 내역은 청계면상인회 정회원만 볼 수 있습니다.');
  else {
    root.addEventListener('cgma-accounting-error', event => {
      const { status, code } = event.detail || {};
      if (status === 401) showLogin('로그인이 만료되었습니다. 다시 로그인해 주세요.');
      else if (code === 'CGMA_ACCOUNTING_MEMBER_REQUIRED') showLogin('정회원 권한이 확인되지 않았습니다. 정회원 계정으로 로그인하거나 정회원 신청을 해 주세요.');
    });
    // 회원 화면: 관리자라도 보기 전용(관리는 사이트관리에서)
    mountCgmaAccounting({ root, getToken: async () => token(), viewAs: 'member' }).catch(error => showLogin(error.message));
  }
}
