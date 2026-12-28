// EKODI member consent gate (owner request 2026-12-03, modelled on the BBQ first-login screen).
//
// After any login method (Google, Kakao, Naver, email+password) resolves to ONE EKODI ID, and
// before the person is sent back to the page they came from, this gate shows — once per
// consent version — the terms agreement and an optional personal-information form:
//   - 전체동의, 이용약관(필수), 개인정보 수집·이용(필수), 만 14세 이상(필수)
//   - 마케팅 정보 알림 수신(선택): 휴대폰 알림 / 문자(SMS) / 이메일
//   - 선택 입력 정보: 이름, 휴대폰 번호, 생년월일, 거주 지역 — every field may be left empty.
// The record is kept per EKODI person by identity-api (/consent), so a person who logs in later
// with another linked method is not asked again. When the consent API is unreachable the gate
// opens (returns 'unavailable') so a backend outage never locks anyone out of login.
export const CONSENT_VERSION = 'ekodi-member-consent-2026-12-03';
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const CONSENT_API = `${SUPABASE_URL}/functions/v1/identity-api/consent`;
const CACHE_PREFIX = 'ekodi.member-consent.ok:';
const ALIAS_EMAIL = /^identity\+[a-z0-9_-]+\.[0-9a-f]{32}@ekodi\.kr$/i;

export const REQUIRED_ITEMS = Object.freeze([
  { key: 'terms', label: '이용약관 동의 (필수)', href: 'https://ekodi.kr/terms' },
  { key: 'privacy', label: '개인정보 수집 및 이용 동의 (필수)', href: 'https://ekodi.kr/privacy' },
  { key: 'age14', label: '만 14세 이상입니다 (필수)', href: '' },
]);
export const MARKETING_CHANNELS = Object.freeze([
  { key: 'push', label: '휴대폰 알림' },
  { key: 'sms', label: '문자(SMS)' },
  { key: 'email', label: '이메일' },
]);
export const PRIVACY_NOTICE = Object.freeze([
  '필수: 로그인 수단 식별값, 이메일(로그인 수단이 제공하는 경우), 표시 이름 — 회원 식별과 서비스 제공 — 회원탈퇴 시까지 보관',
  '선택: 이름, 휴대폰 번호, 생년월일, 거주 지역 — 맞춤 안내, 알림 발송, 연령 확인 — 회원탈퇴 또는 삭제 요청 시까지 보관',
  '마케팅 알림: 선택한 수단으로 행사·혜택 소식 발송 — 회원탈퇴 또는 동의 철회 시까지 보관',
  '선택 항목은 입력하지 않거나 동의하지 않아도 에코디의 모든 기본 서비스를 이용할 수 있습니다.',
  '필수 항목에 동의하지 않을 권리가 있으나, 이 경우 회원 서비스를 이용할 수 없습니다.',
]);

/** Pure validation shared by the UI and tests. Returns {ok, error?, payload?}. */
export function buildConsentPayload(form, now = new Date()) {
  const required = form?.required || {};
  for (const item of REQUIRED_ITEMS) if (required[item.key] !== true) return { ok: false, error: `required_${item.key}` };
  const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
  const profile = {};
  const name = clean(form?.profile?.name, 40);
  if (name) profile.name = name;
  const phoneRaw = clean(form?.profile?.phone, 20);
  if (phoneRaw) {
    const digits = phoneRaw.replace(/[^0-9]/g, '');
    if (!/^01[016789][0-9]{7,8}$/.test(digits)) return { ok: false, error: 'invalid_phone' };
    profile.phone = digits;
  }
  const birth = clean(form?.profile?.birth, 10);
  if (birth) {
    const match = birth.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const date = match ? new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])) : null;
    if (!date || date.getUTCMonth() !== +match[2] - 1 || date > now || +match[1] < 1900) return { ok: false, error: 'invalid_birth' };
    const fourteen = new Date(Date.UTC(+match[1] + 14, +match[2] - 1, +match[3]));
    if (fourteen > now) return { ok: false, error: 'age_under_14' };
    profile.birth = birth;
  }
  const region = clean(form?.profile?.region, 40);
  if (region) profile.region = region;
  const marketing = {};
  for (const channel of MARKETING_CHANNELS) marketing[channel.key] = form?.marketing?.[channel.key] === true;
  return { ok: true, payload: { version: CONSENT_VERSION, terms: true, privacy: true, age14: true, marketing, profile } };
}

export const ERROR_TEXT = Object.freeze({
  required_terms: '이용약관에 동의해 주세요.',
  required_privacy: '개인정보 수집 및 이용에 동의해 주세요.',
  required_age14: '만 14세 이상인 경우에만 가입할 수 있습니다.',
  invalid_phone: '휴대폰 번호 형식을 확인해 주세요. (예: 010-1234-5678) 입력하지 않아도 됩니다.',
  invalid_birth: '생년월일을 확인해 주세요. 입력하지 않아도 됩니다.',
  age_under_14: '만 14세 미만은 보호자 동의 절차가 필요해 지금은 가입할 수 없습니다.',
});

async function request(method, accessToken, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(CONSENT_API, {
      method, cache: 'no-store', signal: controller.signal,
      headers: { apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${accessToken}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    let data = {}; try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
    if (!response.ok) throw Object.assign(new Error(data.error || `http_${response.status}`), { status: response.status, data });
    return data;
  } finally { clearTimeout(timer); }
}

function cacheKey(userId) { return `${CACHE_PREFIX}${CONSENT_VERSION}:${userId}`; }
function cached(userId) { try { return sessionStorage.getItem(cacheKey(userId)) === '1'; } catch { return false; } }
function remember(userId) { try { sessionStorage.setItem(cacheKey(userId), '1'); } catch {} }

const STYLE = `
.ekc-backdrop{position:fixed;inset:0;z-index:10050;background:#f4f5f2;overflow:auto;-webkit-overflow-scrolling:touch;display:flex;justify-content:center;padding:28px 16px 40px}
.ekc-card{width:min(100%,520px);height:max-content;background:#fff;border:1px solid #d9ddd7;border-radius:20px;padding:26px 22px 22px;box-shadow:0 16px 48px rgba(30,45,35,.08);color:#172019;font-family:Pretendard,system-ui,-apple-system,"Segoe UI",sans-serif}
.ekc-card h2{font-size:22px;line-height:1.35;margin:0 0 20px;letter-spacing:-.02em}
.ekc-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px}
.ekc-row label{display:flex;align-items:center;gap:12px;font-size:16px;font-weight:600;cursor:pointer;flex:1}
.ekc-row a{font-size:14px;color:#4b554e;text-decoration:underline;white-space:nowrap}
.ekc-card input[type=checkbox]{width:24px;height:24px;accent-color:#174f38;flex:none;margin:0}
.ekc-all label{font-size:18px;font-weight:800}
.ekc-sep{border:0;border-top:1px solid #e1e4df;margin:12px 0}
.ekc-hint{margin:2px 0 6px 36px;font-size:14px;color:#2f7a3a;font-weight:600}
.ekc-channels{display:flex;flex-wrap:wrap;gap:8px 20px;margin:6px 0 4px 36px}
.ekc-channels label{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;cursor:pointer}
.ekc-note{background:#f2f3f0;border-radius:12px;padding:12px 14px;font-size:13px;color:#5b645d;margin:12px 0 4px}
.ekc-section-title{display:flex;justify-content:space-between;align-items:baseline;margin:6px 0 8px}
.ekc-section-title strong{font-size:16px}.ekc-section-title span{font-size:12px;color:#687169}
.ekc-fields{display:grid;gap:10px}
.ekc-fields label{display:grid;gap:5px;font-size:13px;font-weight:700;color:#3d463f}
.ekc-fields input{width:100%;box-sizing:border-box;border:1px solid #ccd2cd;border-radius:10px;padding:12px;font:inherit;font-size:16px;font-weight:400;color:#172019;background:#fff}
.ekc-fields .ekc-optional{font-weight:500;color:#8a918b}
.ekc-details summary{font-size:16px;font-weight:700;cursor:pointer;padding:10px 0;list-style:none;display:flex;justify-content:space-between}
.ekc-details summary::after{content:'자세히';font-size:14px;font-weight:500;text-decoration:underline;color:#4b554e}
.ekc-details[open] summary::after{content:'접기'}
.ekc-details ul{margin:0 0 8px;padding-left:18px;font-size:13px;line-height:1.6;color:#4b554e}
.ekc-error{min-height:20px;margin:10px 0 0;font-size:14px;color:#913a32;font-weight:600}
.ekc-next{width:100%;margin-top:10px;min-height:54px;border:0;border-radius:12px;background:#174f38;color:#fff;font:inherit;font-size:17px;font-weight:800;cursor:pointer}
.ekc-next:disabled{background:#a9c1b5;cursor:not-allowed}
.ekc-decline{width:100%;margin-top:8px;min-height:44px;border:1px solid #d9ddd7;border-radius:12px;background:transparent;color:#687169;font:inherit;font-size:14px;cursor:pointer}
.ekc-who{font-size:13px;color:#687169;margin:-12px 0 14px}
`;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}
function checkbox(id, checked = false) {
  const input = el('input', { type: 'checkbox', id });
  input.checked = checked;
  return input;
}

/**
 * Renders the consent screen. `save(payload)` is awaited when the person presses 다음; a thrown
 * error keeps the screen open with a message. Resolves to 'submitted' or 'decline'.
 */
export function renderConsentScreen({ email = '', existing = null, displayName = '', save = async () => {} } = {}) {
  return new Promise(resolve => {
    if (!document.getElementById('ekodi-member-consent-style')) {
      document.head.append(el('style', { id: 'ekodi-member-consent-style', text: STYLE }));
    }
    const card = el('section', { class: 'ekc-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ekcTitle' });
    const title = el('h2', { id: 'ekcTitle' });
    title.append('환영합니다!', el('br'), '아래 약관에 동의하시고 에코디와 함께 하세요!');
    card.append(title);
    if (email && !ALIAS_EMAIL.test(email)) card.append(el('p', { class: 'ekc-who', text: `로그인 계정: ${email}` }));

    const all = checkbox('ekcAll');
    card.append(el('div', { class: 'ekc-row ekc-all' }, el('label', { for: 'ekcAll' }, all, document.createTextNode('전체동의'))));
    card.append(el('hr', { class: 'ekc-sep' }));

    const required = {};
    for (const item of REQUIRED_ITEMS) {
      const box = checkbox(`ekc_${item.key}`, existing?.required === true);
      required[item.key] = box;
      card.append(el('div', { class: 'ekc-row' },
        el('label', { for: box.id }, box, document.createTextNode(item.label)),
        item.href ? el('a', { href: item.href, target: '_blank', rel: 'noopener', text: '자세히' }) : null));
    }
    card.append(el('hr', { class: 'ekc-sep' }));

    const prior = existing?.marketing || {};
    const marketingAll = checkbox('ekcMarketing', MARKETING_CHANNELS.some(c => prior[c.key] === true));
    card.append(el('div', { class: 'ekc-row' }, el('label', { for: 'ekcMarketing' }, marketingAll, document.createTextNode('마케팅 정보 알림 수신 동의 (선택)'))));
    card.append(el('p', { class: 'ekc-hint', text: '행사·모임 일정과 혜택 소식을 받아보실 수 있어요.' }));
    const channels = {};
    const channelRow = el('div', { class: 'ekc-channels' });
    for (const channel of MARKETING_CHANNELS) {
      const box = checkbox(`ekc_m_${channel.key}`, prior[channel.key] === true);
      channels[channel.key] = box;
      channelRow.append(el('label', { for: box.id }, box, document.createTextNode(channel.label)));
    }
    card.append(channelRow);
    card.append(el('div', { class: 'ekc-note', text: '※ 보유 및 이용기간 : 회원탈퇴 시 또는 마케팅 동의 철회 시까지' }));
    card.append(el('hr', { class: 'ekc-sep' }));

    const profile = existing?.profile || {};
    card.append(el('div', { class: 'ekc-section-title' }, el('strong', { text: '추가 정보 입력 (선택)' }), el('span', { text: '원하는 항목만 입력하세요' })));
    const fields = el('div', { class: 'ekc-fields' });
    const inputs = {};
    const field = (key, label, attrs) => {
      const input = el('input', { id: `ekc_p_${key}`, ...attrs });
      input.value = profile[key] || (key === 'name' ? displayName : '') || '';
      inputs[key] = input;
      const lab = el('label', { for: input.id });
      lab.append(el('span', {}, document.createTextNode(`${label} `), el('span', { class: 'ekc-optional', text: '(선택)' })), input);
      fields.append(lab);
    };
    field('name', '이름', { maxlength: 40, autocomplete: 'name', placeholder: '예: 홍길동' });
    field('phone', '휴대폰 번호', { maxlength: 20, autocomplete: 'tel', inputmode: 'tel', placeholder: '010-0000-0000' });
    field('birth', '생년월일', { type: 'date', autocomplete: 'bday', min: '1900-01-01' });
    field('region', '거주 지역', { maxlength: 40, autocomplete: 'address-level2', placeholder: '예: 전남광주통합특별시 무안군' });
    card.append(fields);
    card.append(el('hr', { class: 'ekc-sep' }));

    const list = el('ul');
    for (const line of PRIVACY_NOTICE) list.append(el('li', { text: line }));
    card.append(el('details', { class: 'ekc-details' }, el('summary', { text: '개인정보 수집 및 이용 안내' }), list));

    const error = el('p', { class: 'ekc-error', role: 'alert' });
    const next = el('button', { type: 'button', class: 'ekc-next', text: '다음' });
    const decline = el('button', { type: 'button', class: 'ekc-decline', text: '동의하지 않고 로그아웃' });
    card.append(error, next, decline);

    const backdrop = el('div', { class: 'ekc-backdrop', id: 'ekodiMemberConsent' }, card);
    const boxes = () => [...Object.values(required), marketingAll, ...Object.values(channels)];
    const sync = () => {
      next.disabled = !REQUIRED_ITEMS.every(item => required[item.key].checked);
      all.checked = boxes().every(box => box.checked);
      error.textContent = '';
    };
    all.addEventListener('change', () => { for (const box of boxes()) box.checked = all.checked; sync(); });
    marketingAll.addEventListener('change', () => { for (const box of Object.values(channels)) box.checked = marketingAll.checked; sync(); });
    for (const box of Object.values(channels)) box.addEventListener('change', () => { marketingAll.checked = Object.values(channels).some(b => b.checked); sync(); });
    for (const box of Object.values(required)) box.addEventListener('change', sync);

    const close = result => { backdrop.remove(); document.documentElement.style.overflow = ''; resolve(result); };
    next.addEventListener('click', async () => {
      const form = {
        required: Object.fromEntries(REQUIRED_ITEMS.map(item => [item.key, required[item.key].checked])),
        marketing: Object.fromEntries(MARKETING_CHANNELS.map(c => [c.key, channels[c.key].checked])),
        profile: Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value])),
      };
      const built = buildConsentPayload(form);
      if (!built.ok) { error.textContent = ERROR_TEXT[built.error] || '입력 내용을 확인해 주세요.'; return; }
      next.disabled = true; next.textContent = '저장 중…';
      try { await save(built.payload); close('submitted'); }
      catch (failure) {
        error.textContent = ERROR_TEXT[failure?.message] || '저장하지 못했습니다. 잠시 후 다시 [다음]을 눌러 주세요.';
        next.disabled = false; next.textContent = '다음';
      }
    });
    decline.addEventListener('click', () => {
      if (!confirm('필수 약관에 동의하지 않으면 회원 서비스를 이용할 수 없습니다. 로그아웃할까요?')) return;
      close('decline');
    });
    document.documentElement.style.overflow = 'hidden';
    document.body.append(backdrop);
    sync();
    next.focus?.();
  });
}

/**
 * Gate used by every login module right before it hands the person back to their page.
 * Resolves to 'ok' (already agreed or just agreed), 'declined' (caller must sign out), or
 * 'unavailable' (consent API unreachable — login continues; the gate asks again next time).
 */
export async function ensureMemberConsent(session, { force = false } = {}) {
  const userId = String(session?.user?.id || '');
  const token = session?.access_token;
  if (!userId || !token) return 'unavailable';
  if (!force && cached(userId)) return 'ok';
  let state;
  try { state = await request('GET', token); }
  catch (error) { console.warn('member consent check', error?.message || error); return 'unavailable'; }
  if (state?.current === true && !force) { remember(userId); return 'ok'; }
  const meta = session.user?.user_metadata || {};
  const result = await renderConsentScreen({
    email: String(session.user?.email || ''),
    displayName: String(meta.full_name || meta.name || '').slice(0, 40),
    existing: state?.consent ? { required: state.current === true, marketing: state.consent.marketing, profile: state.consent.profile } : null,
    save: async payload => { await request('POST', token, payload); remember(userId); },
  });
  return result === 'submitted' ? 'ok' : 'declined';
}
