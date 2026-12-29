// 청계면상인회 마이페이지 「회원상태」(2026-12-23 회장 지시).
// 로그인한 본인의 정회원 승인 여부·신청 상태·회비 납부 기록을 한 번에 돌려준다(본인 것만, 읽기 전용).
//  - 정회원 판정: 회의록·자료실과 같은 기준 — 상인회 작업공간 소속(current_site_activity_contexts).
//  - 최고관리자(2026-12-23 22:00 회장 지시): 정회원 여부와 관계없이 정회원으로 등록한다(마이페이지·사이트관리 제한 없음).
//    다만 정회원 수에는 「내 가게」가 본인 계정에 연결되고 그 가게의 사업자번호(상가명부)가 있을 때만 넣는다.
//  - 신청 상태: 본인 정회원 신청(site_access_requests, 본인 행만 읽히는 RLS) — 접수(pending)면 「회비 납부 확인 중」.
//  - 회비 납부 기록: 정회원 명단(원본 구글시트)의 납부일자·금액. 사람을 섞지 않도록 임원이 승인한 본인 신청서의
//    상호와 성명이 둘 다 같은 줄만 쓴다(로그인 이름만으로는 맞추지 않는다 — 이름은 본인이 바꿀 수 있다).
import { ownStoreRows } from './cgma-my-store-api.js';

export const CGMA_MEMBER_STATUS_PATH = '/cgma-member-status';

const norm = value => String(value ?? '').replace(/[\s·.,()\-_/]/g, '').toLowerCase();
const noteField = (note, label) => String(note || '').split('\n').find(line => line.startsWith(`${label}:`))?.slice(label.length + 1).trim() || '';
const filled = value => value && value !== '미입력' ? value : '';

// 가입(회비) 연도 규칙 — 정회원 명단 화면(cgma-member-admin.js membershipYear)과 같다: 12월 납부는 다음 해 회비.
// 납부일자는 점 없이 적어도 알아본다(2026-12-29 회장 요청): 261218 · 20261218 · 26 12 18 · 26년 12월 18일 → 26.12.18. 날짜가 아니면 그대로 둔다.
export function normalizePaidDate(value){
  const raw=String(value??'').replace(/\s+/g,'').replace(/\.$/,'');
  const m=raw.match(/^(?:20)?(\d{2})(\d{2})(\d{2})$/)||raw.match(/^(?:20)?(\d{2})[년,](\d{1,2})[월,](\d{1,2})일?$/);
  if(!m||!(+m[2]>=1&&+m[2]<=12&&+m[3]>=1&&+m[3]<=31))return raw;
  return `${m[1]}.${m[2].padStart(2,'0')}.${m[3].padStart(2,'0')}`;
}
export function membershipYearOf(value) {
  const m = normalizePaidDate(value).match(/^(\d{2}|\d{4})[.\-/](\d{1,2})(?:[.\-/]\d{1,2})?$/);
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

// 최고관리자 정회원 수 판정: 본인 계정의 내 가게(마케팅 작업공간 store:<id>) 이름을 상가명부와 맞춰 사업자번호(10자리)를 확인.
// 둘 중 하나라도 없으면 정회원으로 등록은 하되 정회원 수에서는 뺀다.
const bizDigits = value => String(value ?? '').replace(/\D/g, '');
export function superAdminCount(storeRows, directory) {
  const linked = ownStoreRows(storeRows).map(row => String(row?.store_name || row?.workspace_name || '').trim()).filter(Boolean);
  const names = new Set(linked.map(norm));
  const withBizNo = (Array.isArray(directory) ? directory : []).filter(row => names.has(norm(row?.store)) && bizDigits(row?.bizNo).length === 10);
  const storeLinked = linked.length > 0, bizNo = withBizNo.length > 0;
  return { included:storeLinked && bizNo, storeLinked, bizNo, stores:linked.slice(0, 5), reason:!storeLinked ? 'no_store' : !bizNo ? 'no_biz_no' : '' };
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
    const membership = Boolean(context?.tenant_id);
    // 최고관리자는 정회원으로 등록(정회원 여부와 무관). 정회원 수 포함 여부는 따로(count).
    const member = membership || superAdmin;
    const officer = deps.adminRoles.has(workspaceRole) || superAdmin;
    const apps = Array.isArray(requests) ? requests : [];
    const latest = apps[0] || null;
    const status = member ? 'approved' : latest?.status === 'pending' ? 'pending' : latest?.status === 'rejected' ? 'rejected' : 'none';
    let count = { included:membership, reason:membership ? '' : 'not_member' };
    if (superAdmin) {
      count = { included:false, storeLinked:false, bizNo:false, stores:[], reason:'unchecked' };
      try {
        const [storeRows, directory] = await Promise.all([
          deps.supabaseJson('/rest/v1/rpc/current_site_workspaces', token, env, { method:'POST', body:JSON.stringify({ p_site_key:'marketing' }) }),
          deps.storeDirectory ? deps.storeDirectory(env) : [],
        ]);
        count = superAdminCount(storeRows, directory);
      } catch (error) { console.warn('CGMA member status super admin count check skipped', error?.message || error); }
    }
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
      status, member, memberVia:membership ? 'membership' : superAdmin ? 'super_admin' : '', officer, superAdmin, workspaceRole,
      // 마이페이지 다른 탭(회원공지·정관·예산안·회의록·소식지·자료실)을 여는 조건 — 정회원(최고관리자는 정회원으로 등록).
      unlocked:member,
      // 정회원 수 포함 여부(최고관리자는 사업자번호가 있는 내 가게가 연결된 때만).
      count,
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
