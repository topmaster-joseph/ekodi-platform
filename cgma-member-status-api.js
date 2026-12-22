// 청계면상인회 마이페이지 「회원상태」(2026-12-23 회장 지시).
// 로그인한 본인의 정회원 승인 여부·신청 상태·회비 납부 기록을 한 번에 돌려준다(본인 것만, 읽기 전용).
//  - 정회원 판정: 회의록·자료실과 같은 기준 — 상인회 작업공간 소속(current_site_activity_contexts). 최고관리자는 관리 목적상 열람 허용.
//  - 신청 상태: 본인 정회원 신청(site_access_requests, 본인 행만 읽히는 RLS) — 접수(pending)면 「회비 납부 확인 중」.
//  - 회비 납부 기록: 정회원 명단(원본 구글시트)의 납부일자·금액. 사람을 섞지 않도록 임원이 승인한 본인 신청서의
//    상호와 성명이 둘 다 같은 줄만 쓴다(로그인 이름만으로는 맞추지 않는다 — 이름은 본인이 바꿀 수 있다).
export const CGMA_MEMBER_STATUS_PATH = '/cgma-member-status';

const norm = value => String(value ?? '').replace(/[\s·.,()\-_/]/g, '').toLowerCase();
const noteField = (note, label) => String(note || '').split('\n').find(line => line.startsWith(`${label}:`))?.slice(label.length + 1).trim() || '';
const filled = value => value && value !== '미입력' ? value : '';

// 가입(회비) 연도 규칙 — 정회원 명단 화면(cgma-member-admin.js membershipYear)과 같다: 12월 납부는 다음 해 회비.
export function membershipYearOf(value) {
  const m = String(value || '').trim().match(/^(\d{2}|\d{4})[.\-/](\d{1,2})(?:[.\-/]\d{1,2})?$/);
  if (!m) return '';
  let year = Number(m[1]); if (year < 100) year += 2000;
  const month = Number(m[2]); if (!(month >= 1 && month <= 12)) return '';
  return String(month === 12 ? year + 1 : year);
}

// 승인된 본인 신청서에서 상호·성명(신청서 양식이 바뀌어 온 이름표를 모두 본다).
export function applicationIdentity(row) {
  const store = filled(String(row?.business_name || '').trim()) || filled(noteField(row?.applicant_note, '운영 상가명')) || filled(noteField(row?.applicant_note, '상호'));
  const name = ['신청자 성명', '대표자명', '성명'].map(label => filled(noteField(row?.applicant_note, label))).find(Boolean) || '';
  return store && name ? { store, name } : null;
}

// 명단 줄 가운데 상호·성명이 모두 같은 줄 → 연도별 납부 기록(같은 연도는 마지막 납부일 하나).
export function matchDues(identities, rows) {
  const keys = new Set((identities || []).filter(Boolean).map(id => `${norm(id.store)}|${norm(id.name)}`));
  const byYear = new Map();
  for (const row of rows || []) {
    if (!row || !keys.has(`${norm(row.store)}|${norm(row.name)}`)) continue;
    const year = String(row.year || '') || membershipYearOf(row.joinedAt) || String(row.archiveYear || '');
    if (!year) continue;
    const item = { year, paidOn:String(row.joinedAt || ''), amount:row.amount === '' || row.amount == null ? null : Number(row.amount) || null, store:String(row.store || '') };
    const prev = byYear.get(year);
    if (!prev || String(item.paidOn) > String(prev.paidOn)) byYear.set(year, item);
  }
  return [...byYear.values()].sort((a, b) => b.year.localeCompare(a.year));
}

export function kstToday(now = new Date()) {
  const d = new Date(now.getTime() + 9 * 3600e3);
  return { date:d.toISOString().slice(0, 10), year:d.getUTCFullYear(), month:d.getUTCMonth() + 1 };
}

export async function handleCgmaMemberStatus(request, env, deps) {
  const url = new URL(request.url);
  if (url.pathname !== `${deps.base}${CGMA_MEMBER_STATUS_PATH}`) return null;
  const reply = (data, status = 200) => { const response = deps.json(data, status); response.headers.set('cache-control', 'no-store'); return response; };
  if (request.method !== 'GET') return reply({ error:'GET only', code:'CGMA_MEMBER_STATUS_METHOD' }, 405);
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.split('.').length !== 3) return reply({ authenticated:false, error:'로그인이 필요합니다.', code:'CGMA_MEMBER_STATUS_LOGIN_REQUIRED' }, 401);
  try {
    const [user, contexts, requests] = await Promise.all([
      deps.supabaseJson('/auth/v1/user', token, env),
      deps.supabaseJson('/rest/v1/rpc/current_site_activity_contexts', token, env, { method:'POST', body:'{}' }),
      deps.supabaseJson('/rest/v1/site_access_requests?select=business_name,applicant_note,status,requested_at,reviewed_at&site_key=eq.cgma&order=requested_at.desc&limit=10', token, env).catch(() => []),
    ]);
    if (!user?.id || !user?.email) return reply({ authenticated:false, error:'로그인이 만료되었습니다.', code:'CGMA_MEMBER_STATUS_AUTH_EXPIRED' }, 401);
    const context = (Array.isArray(contexts) ? contexts : []).find(item => deps.workspaceSlugs.has(String(item?.tenant || '').trim().toLowerCase()));
    const workspaceRole = String(context?.authorization_role || '').trim().toLowerCase();
    const admin = deps.adminSession ? await deps.adminSession(request, env).catch(() => ({})) : {};
    const superAdmin = Boolean(admin?.session);
    const member = Boolean(context?.tenant_id);
    const officer = deps.adminRoles.has(workspaceRole) || superAdmin;
    const apps = Array.isArray(requests) ? requests : [];
    const latest = apps[0] || null;
    const status = member ? 'approved' : latest?.status === 'pending' ? 'pending' : latest?.status === 'rejected' ? 'rejected' : 'none';
    let dues = [];
    if (member && deps.rosterRows) {
      const identities = apps.filter(row => row?.status === 'approved').map(applicationIdentity).filter(Boolean);
      if (identities.length) {
        try { dues = matchDues(identities, await deps.rosterRows(env)); }
        catch (error) { console.warn('CGMA member status roster lookup skipped', error?.message || error); }
      }
    }
    return reply({
      ok:true, email:String(user.email).toLowerCase(), name:String(user.user_metadata?.full_name || user.user_metadata?.name || '').trim(),
      status, member, officer, superAdmin, workspaceRole,
      // 마이페이지 다른 탭(회원공지·정관·예산안·회의록·소식지·자료실)을 여는 조건 — 정회원(또는 관리 목적의 최고관리자).
      unlocked:member || superAdmin,
      application:latest ? { status:String(latest.status || ''), requestedAt:String(latest.requested_at || ''), reviewedAt:String(latest.reviewed_at || '') } : null,
      dues, today:kstToday(),
    });
  } catch (error) {
    const code = Number(error?.status || 0);
    if (code === 401 || code === 403) return reply({ authenticated:false, error:'로그인이 만료되었습니다.', code:'CGMA_MEMBER_STATUS_AUTH_EXPIRED' }, 401);
    console.error('CGMA member status failed', error);
    return reply({ error:'회원 상태를 확인할 수 없습니다.', code:'CGMA_MEMBER_STATUS_UNAVAILABLE' }, 503);
  }
}
