// TAX-FILING-001: 사이트관리 「세금신고」 자료함 API (Control API, D1 + 비공개 R2).
//
//   GET  /api/tax-filing/app.js · app.css            화면 모듈(자료 없음)
//   GET  /api/tax-filing/{site}?period=2026-2        자료 목록·기한·전달 링크 상태
//   POST /api/tax-filing/{site}/files                올리기(multipart: period, slot, note, file)
//   GET  /api/tax-filing/{site}/files/{id}           한 파일 받기
//   POST /api/tax-filing/{site}/files/{id}/remove    목록에서 빼기(원본은 보관)
//   POST /api/tax-filing/{site}/marks                {period, slot, mark: ''|'na'|'done'}
//   GET  /api/tax-filing/{site}/zip?period=          한꺼번에 받기(ZIP)
//   POST /api/tax-filing/{site}/shares               세무사 전달 링크 만들기 {period, days: 7|14|30}
//   POST /api/tax-filing/{site}/shares/revoke        {period} 이 기간의 전달 링크 모두 끄기
//   GET  /api/tax-filing/shared/{token}[/zip|/files/{id}]   전달받은 사람(로그인 없음, 만료·회수 확인, 열람 기록)
//
// - 권한은 자료함이 속한 사이트의 문서함 권한으로 서버에서 확인한다. 자담치킨·피자마루는 피자마루 목포대점 권한을 쓴다.
// - 자료함(set_key)끼리 섞이지 않는다. 다른 자료함의 파일은 id를 알아도 열 수 없다.
// - 비밀번호·신분증·주민등록번호는 받지 않는다. 신고·제출은 하지 않는다(자료 모으기와 전달만).
import { resolveTenantAccessAuthority } from './tenant-access-authority.js';
import { principalFromSupabaseRequest } from './ekodi-principal.js';
import { accessActionForMethod, accessMatrixDecision } from './access-matrix-core.js';
import { TAX_FILE_MAX_BYTES, crc32, currentPeriod, deadlines, fileKind, hasResidentNumber, isPeriod, periodInfo, recentPeriods, seoulDate, taxFilingSet, TAX_FILING_SETS, zipLength, zipPaths, zipStream } from './tax-filing-core.js';
import { taxFilingCss, taxFilingScript } from './tax-filing-ui.js';

export const TAX_FILING_PREFIX = '/api/tax-filing';
export const SHARE_DAYS = Object.freeze([7, 14, 30]);
const ORIGIN = 'https://ekodi.kr';
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co', SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const FILE_ID = /^(?:txf|wdoc)-[0-9a-f-]{36}$/, TOKEN = /^[A-Za-z0-9_-]{32}$/;
const SAFE = { 'cache-control': 'private, no-store, max-age=0', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow, noarchive', 'x-ekodi-route': 'tax-filing' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...SAFE, 'content-type': 'application/json; charset=utf-8' } });
const fail = (code, error, status = 400) => json({ ok: false, code, error }, status);
const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');
const storage = (env) => env?.WORKSPACE_DOCUMENT_FILES || env?.LIVE_RECORDINGS_BUCKET || null;
const keyPrefix = (set) => `workspace/${set.tenant}/tax-filing/`;
const nowIso = () => new Date().toISOString();
const sizeText = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');

export const isTaxFilingPath = (pathname) => pathname === TAX_FILING_PREFIX || pathname.startsWith(TAX_FILING_PREFIX + '/');

async function log(env, set, period, action, actor, detail = '') {
  await env.DB.prepare('INSERT INTO tax_filing_events (id,set_key,period,action,actor,detail,created_at) VALUES (?,?,?,?,?,?,?)')
    .bind('txe-' + crypto.randomUUID(), set.key, period, action, actor, clean(detail, 200), nowIso()).run();
}
// 문서함의 최신 사업자등록증 파일(사이트마다 1건)은 다시 올리지 않아도 자료에 들어간다.
async function boxFiles(env, set) {
  const out = [];
  for (const tenant of set.boxTenants) {
    const row = await env.DB.prepare("SELECT id, tenant_slug, file_name, content_type, size_bytes, file_key, created_at FROM workspace_documents WHERE tenant_slug=? AND doc_type='사업자등록증' AND status='active' AND file_key<>'' ORDER BY issued_on DESC, created_at DESC LIMIT 1").bind(tenant).first();
    if (row && String(row.file_key).startsWith(`workspace/${tenant}/documents/`)) out.push({ ...row, slot: 'registration', note: '문서함', box: true });
  }
  return out;
}
async function listFiles(env, set, period) {
  const rows = (await env.DB.prepare("SELECT * FROM tax_filing_files WHERE set_key=? AND period=? AND status='active' ORDER BY created_at").bind(set.key, period).all())?.results || [];
  const order = new Map(set.slots.map((s, i) => [s.key, i]));
  return [...await boxFiles(env, set), ...rows.filter((r) => order.has(r.slot))].sort((a, b) => order.get(a.slot) - order.get(b.slot));
}
const publicFile = (f) => ({ id: f.id, name: f.file_name, size: Number(f.size_bytes || 0), note: f.note || '', at: f.created_at, box: Boolean(f.box) });

async function snapshot(env, set, period) {
  const files = await listFiles(env, set, period);
  const marks = new Map(((await env.DB.prepare('SELECT slot, mark FROM tax_filing_marks WHERE set_key=? AND period=?').bind(set.key, period).all())?.results || []).map((m) => [m.slot, m.mark]));
  const shares = (await env.DB.prepare('SELECT expires_at, created_at, access_count, last_access_at FROM tax_filing_shares WHERE set_key=? AND period=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC').bind(set.key, period, nowIso()).all())?.results || [];
  const slots = set.slots.map((s) => ({ ...s, mark: marks.get(s.key) || '', files: files.filter((f) => f.slot === s.key).map(publicFile) }));
  const ready = (s) => (s.kind === 'task' ? s.mark === 'done' : Boolean(s.files.length) || s.mark === 'na'), needed = slots.filter((s) => !s.optional);
  return json({ ok: true, set: { key: set.key, name: set.name, note: set.note, payroll: set.payroll }, ...periodInfo(period), today: seoulDate(),
    periods: [...new Set([...recentPeriods(), period])].map((p) => ({ period: p, label: periodInfo(p).label })), deadlines: deadlines(period), slots,
    ready: needed.filter(ready).length, total: needed.length, fileCount: files.length, fileBytes: files.reduce((n, f) => n + Number(f.size_bytes || 0), 0),
    shares: shares.map((x) => ({ expiresAt: x.expires_at, createdAt: x.created_at, opened: Number(x.access_count || 0), lastOpenedAt: x.last_access_at || '' })) });
}

async function upload(request, env, set, actor) {
  if (Number(request.headers.get('content-length') || 0) > TAX_FILE_MAX_BYTES + 65536) return fail('FILE_TOO_LARGE', '파일은 20MB 이하만 올릴 수 있습니다.', 413);
  let form; try { form = await request.formData(); } catch { return fail('BAD_FORM', '올리기 형식을 확인해 주세요.'); }
  const period = String(form.get('period') || ''), slot = set.slots.find((s) => s.key === form.get('slot') && s.kind === 'file'), file = form.get('file'), note = clean(form.get('note'), 200);
  if (!isPeriod(period) || !slot) return fail('BAD_TARGET', '신고 기간과 자료 칸을 확인해 주세요.');
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) return fail('FILE_REQUIRED', '파일을 선택해 주세요.');
  if (file.size > TAX_FILE_MAX_BYTES) return fail('FILE_TOO_LARGE', '파일은 20MB 이하만 올릴 수 있습니다.', 413);
  const name = clean(file.name, 160).replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '') || '자료';
  const bytes = await file.arrayBuffer(), kind = fileKind(name, bytes);
  if (!kind) return fail('UNSUPPORTED_TYPE', 'PDF, 사진(JPG·PNG), 엑셀(XLSX·XLS), CSV, ZIP 파일만 올릴 수 있습니다. 파일 내용과 확장자가 맞는지도 확인해 주세요.', 415);
  if (hasResidentNumber(name) || hasResidentNumber(note) || (kind.ext === 'csv' && hasResidentNumber(new TextDecoder().decode(bytes))))
    return fail('RESIDENT_NUMBER', '주민등록번호가 들어 있어 올리지 않았습니다. 지우고 다시 올리거나 세무사님께 직접 전달해 주세요.', 422);
  const bucket = storage(env); if (!bucket) return fail('STORAGE_UNAVAILABLE', '자료 보관소가 연결되지 않았습니다.', 503);
  const count = await env.DB.prepare("SELECT count(*) AS n FROM tax_filing_files WHERE set_key=? AND period=? AND status='active'").bind(set.key, period).first();
  if (Number(count?.n || 0) >= 200) return fail('TOO_MANY_FILES', '한 신고 기간에 200개까지 올릴 수 있습니다.', 409);
  const id = 'txf-' + crypto.randomUUID(), key = `${keyPrefix(set)}${period}/${id}.${kind.ext}`, at = nowIso(), digest = await hex(bytes);
  await bucket.put(key, bytes, { httpMetadata: { contentType: kind.mime }, customMetadata: { kind: 'tax-filing', set: set.key, sha256: digest } });
  try {
    await env.DB.prepare("INSERT INTO tax_filing_files (id,set_key,period,slot,file_name,content_type,size_bytes,crc32,sha256,file_key,note,status,uploaded_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?)")
      .bind(id, set.key, period, slot.key, name, kind.mime, bytes.byteLength, crc32(bytes), digest, key, note, actor, at, at).run();
  } catch (error) { await bucket.delete(key).catch(() => {}); throw error; }
  await env.DB.prepare("UPDATE tax_filing_marks SET mark='', updated_by=?, updated_at=? WHERE set_key=? AND period=? AND slot=?").bind(actor, at, set.key, period, slot.key).run();
  await log(env, set, period, 'upload', actor, slot.label);
  return json({ ok: true, id }, 201);
}

async function findFile(env, set, id, period = '') {
  if (!FILE_ID.test(id)) return null;
  if (id.startsWith('wdoc-')) return (await boxFiles(env, set)).find((f) => f.id === id) || null;
  const row = await env.DB.prepare("SELECT * FROM tax_filing_files WHERE id=? AND set_key=? AND status='active'").bind(id, set.key).first();
  return row && (!period || row.period === period) && String(row.file_key).startsWith(keyPrefix(set)) ? row : null;
}
async function sendFile(env, row) {
  const object = row && await storage(env)?.get(row.file_key);
  if (!object) return fail('NOT_FOUND', '파일을 찾을 수 없습니다.', 404);
  return new Response(object.body, { headers: { ...SAFE, 'content-type': row.content_type, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(row.file_name)}`, 'content-security-policy': "default-src 'none'; sandbox" } });
}
async function sendZip(env, set, period) {
  const files = await listFiles(env, set, period), bucket = storage(env);
  if (!files.length || !bucket) return fail('NO_FILES', '이 기간에 올린 자료가 없습니다.', 404);
  const paths = zipPaths(set, files), entries = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i], entry = { path: paths[i], key: f.file_key, size: Number(f.size_bytes), crc: Number(f.crc32) };
    if (f.box) { const object = await bucket.get(f.file_key); if (!object) continue; const bytes = await object.arrayBuffer(); entry.size = bytes.byteLength; entry.crc = crc32(bytes); }
    else if (!await bucket.head(f.file_key)) return fail('FILE_MISSING', `「${f.file_name}」 원본을 찾지 못해 묶음을 만들지 못했습니다. 그 파일을 빼고 다시 올려 주세요.`, 409);
    entries.push(entry);
  }
  const body = zipStream(entries, async (e) => { const object = await bucket.get(e.key); if (!object) throw new Error('ZIP_SOURCE_MISSING'); return object.body; });
  const name = `세금신고자료_${set.name.replace(/\s*·\s*/g, '_')}_${periodInfo(period).label.replace(/\s/g, '_')}.zip`;
  return new Response(body, { headers: { ...SAFE, 'content-type': 'application/zip', 'content-length': String(zipLength(entries)), 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } });
}

async function createShare(env, set, body, actor) {
  const period = String(body.period || ''), days = SHARE_DAYS.includes(Number(body.days)) ? Number(body.days) : 14;
  if (!isPeriod(period)) return fail('BAD_TARGET', '신고 기간을 확인해 주세요.');
  if (!(await listFiles(env, set, period)).length) return fail('NO_FILES', '전달할 자료를 먼저 올려 주세요.', 409);
  const token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_');
  const at = new Date(), expiresAt = new Date(at.getTime() + days * 86400000).toISOString();
  await env.DB.prepare('INSERT INTO tax_filing_shares (id,set_key,period,token_hash,expires_at,created_by,created_at) VALUES (?,?,?,?,?,?,?)')
    .bind('txs-' + crypto.randomUUID(), set.key, period, await hex(new TextEncoder().encode(token)), expiresAt, actor, at.toISOString()).run();
  await log(env, set, period, 'share', actor, `${days}일`);
  return json({ ok: true, url: `${ORIGIN}${TAX_FILING_PREFIX}/shared/${token}`, expiresAt, days }, 201);
}

const page = (title, body, status = 200) => new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f6f8;color:#17233a;font:16px/1.5 Pretendard,"Noto Sans KR",system-ui,sans-serif;word-break:keep-all}main{max-width:720px;margin:0 auto;padding:20px 12px 40px}h1{margin:0;font-size:22px}p{margin:4px 0 12px;color:#4d5a70}.all{display:block;padding:14px;border-radius:12px;background:#1f3c88;color:#fff;text-align:center;font-weight:800;text-decoration:none}section{margin-top:12px;padding:12px 14px;border:1px solid #dfe5ee;border-radius:12px;background:#fff}h2{margin:0 0 4px;font-size:16px}a.file{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid #eef1f6;color:#1f3c88;overflow-wrap:anywhere}a.file span{flex:none;color:#66728a}small{color:#66728a}</style></head><body><main>${body}</main></body></html>`,
  { status, headers: { ...SAFE, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });

async function shared(request, env, parts) {
  const closed = () => page('자료 링크를 열 수 없습니다', '<h1>자료 링크를 열 수 없습니다</h1><p>기간이 끝났거나 보낸 분이 링크를 껐습니다. 보낸 분께 새 링크를 요청해 주세요.</p>', 404);
  if (request.method !== 'GET') return fail('METHOD_NOT_ALLOWED', '허용되지 않은 요청입니다.', 405);
  const [token, action, id] = parts;
  if (!TOKEN.test(token || '')) return closed();
  const share = await env.DB.prepare('SELECT * FROM tax_filing_shares WHERE token_hash=?').bind(await hex(new TextEncoder().encode(token))).first();
  const set = share && Object.hasOwn(TAX_FILING_SETS, share.set_key) ? TAX_FILING_SETS[share.set_key] : null;
  if (!set || share.revoked_at || String(share.expires_at) <= nowIso()) return closed();
  const { period } = share, info = periodInfo(period);
  if (action === 'files' && parts.length === 3) { const row = await findFile(env, set, id, period); if (row) await log(env, set, period, 'shared-download', 'share-link', row.file_name); return sendFile(env, row); }
  if (action === 'zip' && parts.length === 2) { await log(env, set, period, 'shared-zip', 'share-link'); return sendZip(env, set, period); }
  if (parts.length !== 1) return closed();
  await env.DB.prepare('UPDATE tax_filing_shares SET access_count=access_count+1, last_access_at=? WHERE id=?').bind(nowIso(), share.id).run();
  const files = await listFiles(env, set, period), base = `${TAX_FILING_PREFIX}/shared/${token}`;
  const until = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long' }).format(new Date(share.expires_at));
  const groups = set.slots.map((s) => [s, files.filter((f) => f.slot === s.key)]).filter(([, list]) => list.length);
  return page(`${set.name} ${info.label} 세금신고 자료`, `<h1>${esc(set.name)} 세금신고 자료</h1><p>${esc(info.label)} · ${esc(info.range)} · ${until}까지 열립니다.</p>${files.length ? `<a class="all" href="${base}/zip">전체 받기 (ZIP · ${files.length}개)</a>` : '<p>아직 올라온 자료가 없습니다.</p>'}${groups.map(([s, list]) =>
    `<section><h2>${esc(s.label)}</h2>${list.map((f) => `<a class="file" href="${base}/files/${f.id}">${esc(f.file_name)}<span>${sizeText(Number(f.size_bytes))}</span></a>${f.note && !f.box ? `<small>${esc(f.note)}</small>` : ''}`).join('')}</section>`).join('')}`);
}

// 매장 점주는 매장 원장(Supabase store_members)에만 등록될 수 있다. 사이트관리와 같은 DB 판정(can_manage_store_user_site)을 본인 로그인으로 확인한다.
const STORE_SETS = new Set(['pizzamaru', 'bbqcg']);
async function storeOwnerAuthority(request, env, set, action, options) {
  if (!STORE_SETS.has(set.tenant)) return null;
  const who = await (options.principal || principalFromSupabaseRequest)(request);
  if (!who?.email) return null;
  // 이 사이트에서 명시적으로 꺼 둔 계정은 매장 원장으로도 열지 않는다(조회 실패도 거부).
  const blocked = await env.DB.prepare('SELECT 1 AS n FROM customer_access_grants g JOIN customer_tenants t ON t.id=g.tenant_id WHERE t.slug=? AND lower(trim(g.email))=? AND (g.enabled=0 OR (g.expires_at IS NOT NULL AND g.expires_at<=?))').bind(set.tenant, who.email, nowIso()).first();
  if (blocked) return null;
  const response = await (options.fetch || fetch)(`${SUPABASE_URL}/rest/v1/rpc/store_user_site_admin_snapshot_v3`, { method: 'POST', headers: { apikey: SUPABASE_KEY, authorization: request.headers.get('authorization') || '', 'content-type': 'application/json' }, body: JSON.stringify({ p_slug: set.tenant }), signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!response?.ok) return null;
  const decision = await accessMatrixDecision(env, { site: set.tenant, item: 'documents', action: action || accessActionForMethod(request.method), email: who.email });
  return decision.allowed ? { ok: true, scope: 'tenant', email: who.email } : null;
}

function sameOrigin(request) {
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site');
  return (!origin || origin === ORIGIN) && (!site || ['same-origin', 'none'].includes(site)) && request.headers.get('x-ekodi-doc-request') === '1';
}

export async function handleTaxFiling(request, env, options = {}) {
  const url = new URL(request.url), method = request.method, parts = url.pathname.slice(TAX_FILING_PREFIX.length).split('/').filter(Boolean);
  if (['GET', 'HEAD'].includes(method) && parts.length === 1 && parts[0] === 'app.js') return taxFilingScript();
  if (['GET', 'HEAD'].includes(method) && parts.length === 1 && parts[0] === 'app.css') return taxFilingCss();
  if (!env?.DB) return fail('STORAGE_UNAVAILABLE', '자료함을 사용할 수 없습니다.', 503);
  try {
    if (parts[0] === 'shared') return await shared(request, env, parts.slice(1));
    const set = taxFilingSet(parts[0]);
    if (!set) return fail('SITE_NOT_FOUND', '세금신고 자료함이 없는 사이트입니다.', 404);
    if (method !== 'GET' && !sameOrigin(request)) return fail('ORIGIN_FORBIDDEN', '허용되지 않은 요청 출처입니다.', 403);
    let authority = await (options.resolveAuthority || resolveTenantAccessAuthority)(request, env, { tenantSlug: set.tenant, accessItem: 'documents', accessAction: parts[3] === 'remove' ? 'delete' : undefined });
    if (!authority?.ok && authority?.status !== 401) authority = await storeOwnerAuthority(request, env, set, parts[3] === 'remove' ? 'delete' : undefined, options) || authority;
    if (!authority?.ok || !['platform', 'tenant', 'tenant-delegated'].includes(authority.scope)) {
      const login = authority?.status === 401;
      return fail(login ? 'ADMIN_LOGIN_REQUIRED' : 'ADMIN_FORBIDDEN', login ? '관리자 로그인이 필요합니다.' : '이 세금신고 자료함을 볼 권한이 없습니다.', login ? 401 : 403);
    }
    const actor = String(authority.email || '').toLowerCase(), period = url.searchParams.get('period') || currentPeriod();
    if (!isPeriod(period)) return fail('BAD_TARGET', '신고 기간을 확인해 주세요.');
    if (method === 'GET') {
      if (parts.length === 1) return await snapshot(env, set, period);
      if (parts[1] === 'zip' && parts.length === 2) { await log(env, set, period, 'zip', actor); return await sendZip(env, set, period); }
      if (parts[1] === 'files' && parts.length === 3) { const row = await findFile(env, set, parts[2]); if (row) await log(env, set, row.period || period, 'download', actor, row.file_name); return await sendFile(env, row); }
      return fail('NOT_FOUND', '요청한 기능이 없습니다.', 404);
    }
    if (method !== 'POST') return fail('METHOD_NOT_ALLOWED', '허용되지 않은 요청입니다.', 405);
    if (parts[1] === 'files' && parts.length === 2) return await upload(request, env, set, actor);
    if (parts[1] === 'files' && parts[3] === 'remove' && parts.length === 4) {
      const row = await findFile(env, set, parts[2]); if (!row || row.box) return fail('NOT_FOUND', '뺄 수 있는 파일이 아닙니다.', 404);
      await env.DB.prepare("UPDATE tax_filing_files SET status='archived', updated_at=? WHERE id=? AND set_key=?").bind(nowIso(), row.id, set.key).run();
      await log(env, set, row.period, 'remove', actor, row.file_name); return json({ ok: true });
    }
    const body = (await request.json().catch(() => null)) || {};
    if (parts[1] === 'marks' && parts.length === 2) {
      const slot = set.slots.find((s) => s.key === body.slot), mark = String(body.mark || '');
      if (!isPeriod(body.period) || !slot || !(mark === '' || mark === (slot.kind === 'task' ? 'done' : 'na'))) return fail('BAD_TARGET', '표시할 자료를 확인해 주세요.');
      await env.DB.prepare('INSERT INTO tax_filing_marks (set_key,period,slot,mark,updated_by,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(set_key,period,slot) DO UPDATE SET mark=excluded.mark, updated_by=excluded.updated_by, updated_at=excluded.updated_at').bind(set.key, body.period, slot.key, mark, actor, nowIso()).run();
      return json({ ok: true });
    }
    if (parts[1] === 'shares' && parts.length === 2) return await createShare(env, set, body, actor);
    if (parts[1] === 'shares' && parts[2] === 'revoke' && parts.length === 3) {
      if (!isPeriod(body.period)) return fail('BAD_TARGET', '신고 기간을 확인해 주세요.');
      await env.DB.prepare('UPDATE tax_filing_shares SET revoked_at=? WHERE set_key=? AND period=? AND revoked_at IS NULL').bind(nowIso(), set.key, body.period).run();
      await log(env, set, body.period, 'revoke', actor); return json({ ok: true });
    }
    return fail('NOT_FOUND', '요청한 기능이 없습니다.', 404);
  } catch (error) {
    console.error('[tax-filing] operation failed', error?.name || 'Error');
    return fail('UNAVAILABLE', '일시적인 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.', 503);
  }
}
