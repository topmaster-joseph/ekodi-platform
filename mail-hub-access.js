// EKODI-MAIL-HUB-ACCESS-001 (2026-12-23): 메일함·메일 관리·주소록은 최고관리자 전용.
// 소유자 결정(2026-12-23): 일반 회원에게는 열지 않고, 로그인 전에는 '최고관리자 전용' 안내 후 로그인하게 한다.
// 최고관리자 = 운영자 웹 푸시 명단(OPERATOR_PUSH_EMAILS, 기본 topmaster.joseph@gmail.com·joseph@ekodi.kr)과 같은 두 계정.
// 되돌리기: Worker 변수 MAIL_HUB_ACCESS=members 로 두면 예전처럼 로그인 회원 누구나(각자 권한 범위 안에서) 쓸 수 있다.
import { operatorPushEmails } from './operator-push.js';

export const MAIL_HUB_DENIED_CODE = 'SUPER_ADMIN_ONLY';
export const MAIL_HUB_DENIED_MESSAGE = '메일·주소록·알림은 최고관리자 전용입니다. 최고관리자 계정으로 로그인해 주세요.';

export function mailHubSuperAdminOnly(env = {}) {
  return String(env.MAIL_HUB_ACCESS || 'super_admin').trim().toLowerCase() !== 'members';
}

export function isMailHubSuperAdmin(actor, env = {}) {
  const email = String(actor?.email || '').trim().toLowerCase();
  return Boolean(email) && actor?.emailVerified !== false && operatorPushEmails(env).includes(email);
}

/** 로그인했지만 최고관리자가 아닌 경우에만 true. 로그인 전(actor 없음)은 각 경로의 기존 401 안내를 그대로 쓴다. */
export function mailHubDenied(actor, env = {}) {
  return mailHubSuperAdminOnly(env) && Boolean(actor) && !isMailHubSuperAdmin(actor, env);
}
