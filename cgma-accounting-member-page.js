// 청계면상인회 정회원 전용 수입·지출 열람 화면: https://ekodi.kr/cgma/member/accounting
// 데이터는 로그인한 정회원 토큰으로 storage API에서 받으며, 수정 권한은 서버가 총무·임원에게만 허용한다.
const PATH = '/cgma/member/accounting';
export function isCgmaAccountingMemberPath(pathname) {
  return String(pathname || '').replace(/\/+$/, '') === PATH;
}
// 2026-12-19 회장 요청: 수입·지출은 별도 화면(자체 헤더·푸터)이 아니라 상인회 정회원 마이페이지 안에서 본다.
// 이 주소는 마이페이지의 수입·지출 탭으로 보낸다. 회계 모듈(cgma-accounting-ui.js)과 API는 그대로 쓴다.
export const CGMA_ACCOUNTING_MYPAGE = '/cgma/member/?tab=accounting';
export function cgmaAccountingMemberPage() {
  return new Response(null, { status:302, headers:{ location:CGMA_ACCOUNTING_MYPAGE, 'cache-control':'no-store', 'x-robots-tag':'noindex, nofollow', 'x-ekodi-route':'cgma-accounting-member' } });
}
