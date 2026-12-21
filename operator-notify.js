// EKODI-OPERATOR-NOTIFY-001 (2026-11-11 운영자 지시)
// 내부 자동 운영(주문·발주·결제 오류 등)의 진행상황을 운영자에게 메시지(Gmail)로 알린다.
// - 공개 인터넷 경로가 없다. Mall 등 내부 Worker 가 서비스 바인딩의 named entrypoint(RPC)로만 호출한다.
// - 발신 계정은 EKODI Mail 에 Gmail 발송 권한으로 연결된 계정만 쓴다. 연결 전에는 보내지 않고 이유를 돌려준다.
// - 구매자 개인정보는 받지도 보내지도 않는다(호출 측이 넣으면 차단한다).
import { WorkerEntrypoint } from 'cloudflare:workers';
import { googleAccessForAccount } from './mail-control.js';
import { hasGoogleSendScope, sendGoogleMailMessage } from './mail-google-adapter.js';
import { sendOperatorPush } from './operator-push.js';

export const OPERATOR_NOTIFY_SOURCES = Object.freeze(['mall','agency','funding','qtin','homepage','invest','ekodipay']);
const DEFAULT_SENDER = 'ekodibiz@gmail.com';
const DEFAULT_RECIPIENTS = 'topmaster.joseph@gmail.com';
const PII_PATTERN = /(01[016789][-\s.]?\d{3,4}[-\s.]?\d{4})|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/;

const clean = (value, max = 300) => String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const list = (value) => String(value || '').split(',').map((v) => v.trim().toLowerCase()).filter((v) => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(v));

export function operatorNotifyConfig(env = {}) {
  return {
    sender: (list(env.OPERATOR_NOTIFY_SENDER)[0]) || DEFAULT_SENDER,
    recipients: list(env.OPERATOR_NOTIFY_RECIPIENTS).length ? list(env.OPERATOR_NOTIFY_RECIPIENTS) : list(DEFAULT_RECIPIENTS),
    enabled: String(env.OPERATOR_NOTIFY_ENABLED ?? 'true').toLowerCase() !== 'false'
  };
}

/** 입력 검증·정리. 개인정보(전화번호·이메일)가 섞이면 거부한다. */
export function normalizeNotice(input = {}) {
  const source = clean(input.source, 20).toLowerCase();
  if (!OPERATOR_NOTIFY_SOURCES.includes(source)) return { error: 'SOURCE_NOT_ALLOWED' };
  const subject = clean(input.subject, 120);
  const lines = (Array.isArray(input.lines) ? input.lines : []).slice(0, 30).map((line) => clean(line, 300)).filter(Boolean);
  const link = /^https:\/\/ekodi\.kr\//.test(String(input.link || '')) ? clean(input.link, 300) : '';
  if (!subject || !lines.length) return { error: 'EMPTY_NOTICE' };
  if ([subject, ...lines].some((v) => PII_PATTERN.test(v))) return { error: 'PII_REJECTED' };
  return { source, subject, lines, link };
}

/** RFC 2047 encoded-word: 한글 제목이 메일 앱에서 깨지지 않게 한다. */
export function encodeHeaderWord(text) {
  const bytes = new TextEncoder().encode(String(text));
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return `=?UTF-8?B?${btoa(bin)}?=`;
}

export function renderNotice(notice) {
  const body = [...notice.lines.map((line) => `• ${line}`)];
  if (notice.link) body.push('', `바로가기: ${notice.link}`);
  body.push('', '— 에코디 자동 운영 알림 (구매자 개인정보는 위 링크에서 로그인 후 확인)');
  return { subject: encodeHeaderWord(`[에코디] ${notice.subject}`), body: body.join('\n') };
}

/** Gmail 발송 채널. deps 로 DB 조회·토큰·발송을 바꿔 끼울 수 있다(테스트). */
export async function sendOperatorMail(env, notice, deps = {}) {
  const config = operatorNotifyConfig(env);
  if (!env?.DB) return { ok: false, code: 'DB_UNAVAILABLE' };
  const account = await env.DB.prepare(`SELECT * FROM mail_accounts WHERE provider='gmail' AND lower(email_address)=? AND connection_status='connected' AND enabled=1 ORDER BY updated_at DESC LIMIT 1`)
    .bind(config.sender).first().catch(() => null);
  if (!account) return { ok: false, code: 'SENDER_NOT_CONNECTED', sender: config.sender };
  const access = await (deps.googleAccess || googleAccessForAccount)(env, env.DB, account).catch((error) => ({ error }));
  if (access.error) return { ok: false, code: clean(access.error.code || 'SENDER_AUTH_FAILED', 60) };
  if (!(deps.hasSendScope || hasGoogleSendScope)(access.scopes)) return { ok: false, code: 'SENDER_SEND_SCOPE_REQUIRED', sender: config.sender };
  const { subject, body } = renderNotice(notice);
  const sent = await (deps.send || sendGoogleMailMessage)(access.accessToken, { to: config.recipients.join(','), cc: '', bcc: '', subject, body }).catch((error) => ({ error }));
  if (sent?.error) return { ok: false, code: clean(sent.error.code || 'SEND_FAILED', 60) };
  return { ok: true, id: sent?.id || null };
}

const WAITING = new Set(['MAIL_DISABLED', 'SENDER_NOT_CONNECTED', 'SENDER_SEND_SCOPE_REQUIRED', 'MAIL_GOOGLE_NOT_CONFIGURED', 'OPERATOR_PUSH_NO_DEVICE', 'OPERATOR_PUSH_NOT_CONFIGURED']);

/** 알림 클릭 시 열 주소: 링크의 경로·검색어·#위치를 모두 유지하고, 링크가 없으면 첫 화면 대신 운영 현황판으로. */
export function noticeTargetPath(link) {
  try { if (link) { const u = new URL(link, 'https://ekodi.kr'); return u.pathname + u.search + u.hash; } } catch {}
  return '/admin/control';
}

/** 실제 발송: 운영자 웹 푸시(휴대폰) + Gmail. 하나라도 성공하면 ok. */
export async function sendOperatorNotice(env, input, deps = {}) {
  const config = operatorNotifyConfig(env);
  if (!config.enabled) return { ok: false, code: 'NOTIFY_DISABLED' };
  const notice = normalizeNotice(input);
  if (notice.error) return { ok: false, code: notice.error };
  const targetPath = noticeTargetPath(notice.link);
  const push = await (deps.push || sendOperatorPush)(env, { title: `[에코디] ${notice.subject}`, body: notice.lines.slice(0, 3).join(' · '), targetPath }, deps).catch(() => ({ ok: false, code: 'OPERATOR_PUSH_FAILED' }));
  // 2026-11-13 운영자 결정: 최고관리자에게는 휴대폰 알림(링크 포함)만. 메일은 OPERATOR_NOTIFY_MAIL_ENABLED="true"일 때만.
  const mailEnabled = String(env.OPERATOR_NOTIFY_MAIL_ENABLED ?? 'false').toLowerCase() === 'true';
  const mail = mailEnabled ? await sendOperatorMail(env, notice, deps).catch(() => ({ ok: false, code: 'SEND_FAILED' })) : { ok: false, code: 'MAIL_DISABLED' };
  if (push.ok || mail.ok) return { ok: true, push: Boolean(push.ok), mail: Boolean(mail.ok), id: mail.id || null };
  if (WAITING.has(push.code) && WAITING.has(mail.code)) return { ok: false, code: 'NO_OPERATOR_CHANNEL', push: push.code, mail: mail.code };
  return { ok: false, code: WAITING.has(mail.code) ? push.code : mail.code, push: push.code, mail: mail.code };
}

// ---------- 고객 안내(EKODIPAY-CUSTOMER-NOTICE-001, 2026-12-13, #12046 7단계) ----------
// 구독 고객에게 법정·약관상 필요한 안내(갱신 사전 안내, 체험 종료 안내, 결제 완료·실패, 해지)를 보낸다.
// 스팸 중계가 되지 않도록 자유 문장은 받지 않는다: 안내 종류·요금제 이름·금액·날짜·에코디 링크만 받아 서버가 문장을 만든다.
// 수신자는 한 명, 호출은 서비스 바인딩(RPC)으로만. 발신 계정은 운영자 알림과 같은 연결 Gmail(기본 ekodibiz@gmail.com).
export const CUSTOMER_NOTICE_KINDS = Object.freeze({
  renewal: '정기결제 예정 안내', 'trial-end': '무료 체험 종료·자동결제 시작 안내', paid: '정기결제 완료 안내',
  'payment-failed': '정기결제 실패 안내', canceled: '구독 해지 안내',
});
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
const day = (iso) => { const t = Date.parse(String(iso || '')); return Number.isFinite(t) ? new Date(t + 9 * 3600_000).toISOString().slice(0, 10) : ''; };
export function normalizeCustomerNotice(input = {}) {
  if (clean(input.source, 20).toLowerCase() !== 'ekodipay') return { error: 'SOURCE_NOT_ALLOWED' };
  const kind = String(input.kind || '');
  if (!Object.hasOwn(CUSTOMER_NOTICE_KINDS, kind)) return { error: 'KIND_NOT_ALLOWED' };
  const to = String(input.to || '').trim().toLowerCase();
  if (!EMAIL.test(to)) return { error: 'RECIPIENT_INVALID' };
  const planName = clean(input.planName, 80);
  if (!planName || PII_PATTERN.test(planName)) return { error: 'PLAN_NAME_INVALID' };
  const amount = Number(input.amount);
  if (!Number.isInteger(amount) || amount < 0 || amount > 10_000_000) return { error: 'AMOUNT_INVALID' };
  const date = day(input.date);
  if (!date) return { error: 'DATE_INVALID' };
  const link = /^https:\/\/ekodi\.kr\/ekodipay\//.test(String(input.link || '')) ? clean(input.link, 200) : 'https://ekodi.kr/ekodipay/link/subscribe';
  return { kind, to, planName, amount, date, link };
}
export function renderCustomerNotice(n) {
  const lines = {
    renewal: [`${n.date}에 「${n.planName}」 구독료 ${won(n.amount)}이 등록하신 카드로 자동결제될 예정입니다.`, '계속 이용하지 않으시려면 결제일 전에 나의 구독에서 해지해 주세요. 해지하면 다음 결제부터 청구되지 않습니다.'],
    'trial-end': [`「${n.planName}」 무료 체험이 ${n.date}에 끝나고, 그날부터 ${won(n.amount)}이 등록하신 카드로 자동결제됩니다.`, '원하지 않으시면 체험 종료 전에 나의 구독에서 해지해 주세요. 해지하면 청구되지 않습니다.'],
    paid: [`「${n.planName}」 구독료 ${won(n.amount)}이 ${n.date}에 결제되었습니다.`, '결제내역과 다음 결제일은 나의 구독에서 확인하실 수 있습니다.'],
    'payment-failed': [`「${n.planName}」 구독료 ${won(n.amount)} 결제가 ${n.date}에 실패했습니다.`, '카드 상태를 확인해 주세요. 1일·3일·5일 뒤 다시 시도하며, 모두 실패하면 구독이 만료됩니다.'],
    canceled: [`「${n.planName}」 구독 해지가 접수되었습니다. 해지 효력일은 ${n.date}입니다.`, '효력일 이후에는 결제되지 않습니다.'],
  }[n.kind];
  const body = [...lines, '', `나의 구독: ${n.link}`, '', '판매자 에코디비즈(EKODIBIZ) · 사업자등록번호 213-13-01959 · 문의 ekodibiz@gmail.com', '이 메일은 구독 약관에 따라 발송되는 안내입니다.'].join('\n');
  return { subject: encodeHeaderWord(`[에코디페이] ${CUSTOMER_NOTICE_KINDS[n.kind]}`), body };
}
export async function sendCustomerNotice(env, input, deps = {}) {
  const config = operatorNotifyConfig(env);
  if (!config.enabled) return { ok: false, code: 'NOTIFY_DISABLED' };
  if (String(env.CUSTOMER_NOTICE_ENABLED ?? 'true').toLowerCase() === 'false') return { ok: false, code: 'CUSTOMER_NOTICE_DISABLED' };
  const n = normalizeCustomerNotice(input);
  if (n.error) return { ok: false, code: n.error };
  if (!env?.DB) return { ok: false, code: 'DB_UNAVAILABLE' };
  const account = await env.DB.prepare(`SELECT * FROM mail_accounts WHERE provider='gmail' AND lower(email_address)=? AND connection_status='connected' AND enabled=1 ORDER BY updated_at DESC LIMIT 1`)
    .bind(config.sender).first().catch(() => null);
  if (!account) return { ok: false, code: 'SENDER_NOT_CONNECTED' };
  const access = await (deps.googleAccess || googleAccessForAccount)(env, env.DB, account).catch((error) => ({ error }));
  if (access.error) return { ok: false, code: clean(access.error.code || 'SENDER_AUTH_FAILED', 60) };
  if (!(deps.hasSendScope || hasGoogleSendScope)(access.scopes)) return { ok: false, code: 'SENDER_SEND_SCOPE_REQUIRED' };
  const { subject, body } = renderCustomerNotice(n);
  const sent = await (deps.send || sendGoogleMailMessage)(access.accessToken, { to: n.to, cc: '', bcc: '', subject, body }).catch((error) => ({ error }));
  if (sent?.error) return { ok: false, code: clean(sent.error.code || 'SEND_FAILED', 60) };
  return { ok: true, id: sent?.id || null, kind: n.kind };
}

/** 서비스 바인딩 전용 RPC. 공개 fetch 경로는 없다. */
export class OperatorNotifier extends WorkerEntrypoint {
  async fetch() { return new Response('Not found', { status: 404 }); }
  async notify(input = {}) { return sendOperatorNotice(this.env, input); }
  async customerNotice(input = {}) { return sendCustomerNotice(this.env, input); }
  async status() {
    const config = operatorNotifyConfig(this.env);
    const row = this.env?.DB ? await this.env.DB.prepare(`SELECT connection_status FROM mail_accounts WHERE provider='gmail' AND lower(email_address)=? ORDER BY updated_at DESC LIMIT 1`).bind(config.sender).first().catch(() => null) : null;
    return { enabled: config.enabled, sender: config.sender, senderStatus: row?.connection_status || 'not_registered', recipientCount: config.recipients.length };
  }
}
