// MOKDAEHUMUN-CHANNEL-001 — 청계목대후문자율상권조합 소통 채널 API (Control API, D1 ekodi-auth).
//   GET  /api/mokdaehumun/channel/public                  누구나: 전체공개 글, 회의록 요약·결정사항
//   GET  /api/mokdaehumun/channel/me                      로그인: 내 상태(승인된 사람에게는 글·의견·참석까지)
//   POST /api/mokdaehumun/channel/join | leave            이용 신청 | 탈퇴(내 정보 삭제)
//   POST /api/mokdaehumun/channel/opinions                의견·질문,  POST …/{id}/withdraw 철회(내용 삭제)
//   POST /api/mokdaehumun/channel/rsvp/{글}               일정 참석 여부
//   POST /api/mokdaehumun/channel/push | push/off         이 기기 알림 켜기 | 끄기
//   GET  /api/mokdaehumun/channel/manage                  관리자: 전체
//   POST /api/mokdaehumun/channel/posts, PUT …/{글}, POST …/{글}/{publish|unpublish|archive}
//   POST /api/mokdaehumun/channel/people/{사람}/{approve|reject|remove},  POST …/opinions/{id}/answer
//
// 지키는 것
// - 2026-12-23 회장 결정: 작성·확정은 최고관리자만. 회의록 전문은 승인된 조합원만, 요약·결정사항은 전체공개.
// - 권한은 매 요청 서버에서 확인한다. 조합원 자격은 권한 원장(customer_access_grants)이 살아 있어야 인정한다.
// - 공개 응답에는 회의록 전문·참석자·조합원 전용 글이 있다는 사실(전용 글의 제목)도 내보내지 않는다.
// - 고치는 동안에는 직전 확정본이 보인다. 확정본은 매번 따로 남긴다. 동시 수정은 version 으로 막는다.
// - 알림에는 의견 내용·신청자 이름·전용 글 제목을 넣지 않는다. 알림이 실패해도 저장은 유효하다.
import { accessGrantIsActive } from './access-governance.js';
import { principalFromSupabaseRequest } from './ekodi-principal.js';
import { resolveTenantAccessAuthority } from './tenant-access-authority.js';
import { sendOperatorPush, validOperatorSubscription } from './operator-push.js';
import { sendWebPush, vapidPublicKey } from './notification-webpush.js';

export const CHANNEL_API_PREFIX = '/api/mokdaehumun/channel';
export const CHANNEL_TENANT = 'mokdaehumun';
export const MY_PATH = '/mokdaehumun/my';
export const OPINION_DAILY_LIMIT = 10;
export const PUSH_LIMIT = 300;
const EDITOR_SCOPES = Object.freeze(['platform']);
const KINDS = Object.freeze({ notice: '공지', project: '사업 안내', minutes: '회의록', event: '일정' });
const AUDIENCES = Object.freeze(['public', 'approved', 'member']);
const MAX_BODY = 96 * 1024, DAY = 86400000, REJECTED_KEEP_DAYS = 30;
const ID_RE = /^[0-9a-f-]{36}$/;

class InputError extends Error { constructor(message, code = 'INVALID_INPUT', status = 400) { super(message); this.code = code; this.status = status; } }
const json = (data, status = 200, cache = 'private, no-store') => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-ekodi-route': 'mokdaehumun-channel' } });
const fail = (code, error, status = 400) => json({ ok: false, code, error }, status);
const iso = (ms) => new Date(ms).toISOString();
const parse = (v) => { try { return JSON.parse(v || 'null'); } catch { return null; } };
const rows = (r) => r?.results || [];
const changed = (r) => Number(r?.meta?.changes || 0) === 1;
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const day = (v) => { const s = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && iso(Date.parse(s)).slice(0, 10) === s ? s : ''; };

function sameOriginWrite(request) {
  const origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site');
  return (!origin || origin === 'https://ekodi.kr') && (!site || ['same-origin', 'none'].includes(site)) && request.headers.get('x-ekodi-channel-request') === '1';
}
async function readJson(request) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY) throw new InputError('내용이 너무 깁니다.', 'BODY_TOO_LARGE', 413);
  const data = raw ? parse(raw) : {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InputError('요청 형식을 확인해 주세요.');
  return data;
}

// ---------- 글 ----------
export function cleanPost(input = {}) {
  const kind = Object.hasOwn(KINDS, input.kind) ? input.kind : '';
  if (!kind) throw new InputError('글 종류를 골라 주세요.');
  const title = line(input.title, 120);
  if (!title) throw new InputError('제목을 적어 주세요.');
  const doc = { kind, title, audience: kind === 'minutes' ? 'member' : AUDIENCES.includes(input.audience) ? input.audience : 'approved', summary: text(input.summary, 2000), body: text(input.body, 30000), links: [] };
  for (const item of (Array.isArray(input.links) ? input.links : []).slice(0, 5)) {
    const url = String(item?.url || '').trim();
    if (!url) continue;
    let u; try { u = new URL(url); } catch { throw new InputError('자료 주소는 https:// 로 시작하는 주소만 넣을 수 있습니다.'); }
    if (u.protocol !== 'https:' || u.username || u.password || url.length > 800) throw new InputError('자료 주소는 https:// 로 시작하는 주소만 넣을 수 있습니다.');
    doc.links.push({ label: line(item.label, 80) || u.hostname, url: u.href });
  }
  if (kind === 'minutes' || kind === 'event') {
    doc.on = day(input.on);
    if (!doc.on) throw new InputError(kind === 'minutes' ? '회의 날짜를 골라 주세요.' : '일정 날짜를 골라 주세요.');
    doc.time = line(input.time, 40); doc.place = line(input.place, 120);
  }
  if (kind === 'event') doc.rsvp = input.rsvp === true;
  if (kind === 'minutes') {
    doc.attendees = text(input.attendees, 2000);
    doc.decisions = (Array.isArray(input.decisions) ? input.decisions : String(input.decisions || '').split('\n')).map((d) => line(d, 500)).filter(Boolean).slice(0, 50);
  }
  return doc;
}
// 전체공개로 나가는 부분만. 조합원 전용 글이면 null(있다는 사실도 알리지 않는다).
export function publicPart(doc) {
  if (!doc) return null;
  if (doc.kind === 'minutes') return { kind: doc.kind, title: doc.title, on: doc.on, summary: doc.summary, decisions: doc.decisions || [], membersOnly: Boolean(doc.body || doc.attendees || doc.links?.length) };
  if (doc.audience !== 'public') return null;
  const { audience, ...rest } = doc;
  return rest;
}
export function visiblePart(doc, role) {
  if (!doc) return null;
  if (role === 'admin' || role === 'member') return doc;
  if (role !== 'stakeholder') return publicPart(doc);
  if (doc.kind === 'minutes') return publicPart(doc);
  return doc.audience === 'member' ? null : doc;
}
export function personalDataIn(doc) {
  const open = publicPart(doc);
  if (!open) return '';
  const s = JSON.stringify([open.title, open.summary, open.body, open.decisions]);
  if (/\d{6}\s?-\s?[1-8]\d{6}/.test(s)) return 'blocked';
  return /(?:^|\D)0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/.test(s) || /[^\s@"]+@[^\s@"]+\.[a-z]{2,}/i.test(s) || /\d{2,6}-\d{2,6}-\d{4,7}/.test(s) ? 'confirm' : '';
}
const meta = (r) => ({ id: r.id, publishedAt: r.first_published_at, amendedAt: Number(r.published_count) > 1 ? r.published_at : '' });
async function publishedPosts(env, role) {
  const list = rows(await env.DB.prepare("SELECT id,published_json,published_count,published_at,first_published_at FROM mokdaehumun_posts WHERE published_json<>'' AND state<>'archived' ORDER BY first_published_at DESC LIMIT 300").all());
  return list.map((r) => { const part = visiblePart(parse(r.published_json), role); return part && { ...meta(r), ...part }; }).filter(Boolean);
}

// ---------- 사람 ----------
export async function resolveActor(request, env, options = {}) {
  const [authority, principal] = await Promise.all([
    (options.resolveAuthority || resolveTenantAccessAuthority)(request, env, { tenantSlug: CHANNEL_TENANT }),
    (options.principal || principalFromSupabaseRequest)(request)]);
  if (authority?.status === 503) throw new InputError('권한을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'UNAVAILABLE', 503);
  const admin = authority?.ok === true && EDITOR_SCOPES.includes(authority.scope);
  const id = String(principal?.id || '').replace(/^person:/, ''), email = String(principal?.email || (admin ? authority.email : '') || '').trim().toLowerCase();
  if (!email) return null;
  const person = id ? await env.DB.prepare('SELECT * FROM mokdaehumun_people WHERE user_id=?').bind(id).first() : null;
  let role = admin ? 'admin' : 'none';
  if (!admin && person?.status === 'approved' && person.email === email) {
    if (person.relation === 'stakeholder') role = 'stakeholder';
    else if (accessGrantIsActive(await grantOf(env, email))) role = 'member';
  }
  return { id, email, admin, role, person };
}
const grantOf = (env, email) => env.DB.prepare("SELECT g.role,g.enabled,g.expires_at FROM customer_access_grants g JOIN customer_tenants t ON t.id=g.tenant_id WHERE t.slug=? AND t.status='active' AND lower(trim(g.email))=?").bind(CHANNEL_TENANT, email).first();
const inside = (a) => a.role !== 'none';
const audit = (env, now, target, action, actor) => env.DB.prepare('INSERT INTO mokdaehumun_audit (id,target,action,actor,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), target, action, actor, iso(now));

function later(options, work) {
  const p = Promise.resolve().then(work).catch(() => console.error('[mokdaehumun-channel] push failed'));
  if (options.ctx?.waitUntil) { options.ctx.waitUntil(p); return null; }
  return p;
}
const tellAdmin = (env, options, title) => later(options, () => (options.sendOperator || sendOperatorPush)(env, { title, body: '목대후문자율상권조합 소통 채널', targetPath: MY_PATH + '#manage' }));

async function meView(env, actor) {
  const p = actor.person;
  const base = { ok: true, role: actor.role, canManage: actor.admin, email: actor.email, person: p ? { name: p.name, shop: p.shop, relation: p.relation, status: p.status } : null, vapid: vapidPublicKey(env) };
  if (!inside(actor)) return json(base);
  const mine = actor.id || '-';
  const [posts, opinions, shared, rsvp, devices] = await Promise.all([
    publishedPosts(env, actor.role),
    env.DB.prepare('SELECT id,subject,body,share_ok,shared,state,reply,created_at FROM mokdaehumun_opinions WHERE user_id=? ORDER BY created_at DESC LIMIT 100').bind(mine).all(),
    env.DB.prepare("SELECT id,subject,body,reply,created_at FROM mokdaehumun_opinions WHERE shared=1 AND share_ok=1 AND state<>'withdrawn' AND user_id<>? ORDER BY created_at DESC LIMIT 100").bind(mine).all(),
    env.DB.prepare('SELECT post_id,answer FROM mokdaehumun_rsvp WHERE user_id=?').bind(mine).all(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM mokdaehumun_push_devices WHERE user_id=?').bind(mine).first()]);
  return json({ ...base, posts, opinions: rows(opinions), shared: rows(shared), rsvp: Object.fromEntries(rows(rsvp).map((r) => [r.post_id, r.answer])), devices: Number(devices?.n || 0) });
}
async function join(env, actor, input, now, options) {
  if (!actor.id) throw new InputError('에코디 계정으로 다시 로그인해 주세요.', 'LOGIN_REQUIRED', 401);
  if (actor.person?.status === 'approved' && inside(actor)) throw new InputError('이미 승인된 계정입니다.', 'ALREADY_APPROVED', 409);
  const name = line(input.name, 40), shop = line(input.shop, 80);
  if (!name) throw new InputError('이름을 적어 주세요.');
  if (!['member', 'stakeholder'].includes(input.relation)) throw new InputError('조합원인지 상권관계자인지 골라 주세요.');
  if (input.agreed !== true) throw new InputError('개인정보 이용에 동의해야 신청할 수 있습니다.', 'CONSENT_REQUIRED');
  const at = iso(now), again = actor.person?.status === 'pending';
  await env.DB.batch([
    // 같은 이메일로 계정이 새로 만들어진 경우 옛 신청 행을 정리한다.
    env.DB.prepare('DELETE FROM mokdaehumun_people WHERE email=? AND user_id<>?').bind(actor.email, actor.id),
    env.DB.prepare(`INSERT INTO mokdaehumun_people (user_id,email,name,shop,relation,status,consent_at,created_at,updated_at) VALUES (?,?,?,?,?,'pending',?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,name=excluded.name,shop=excluded.shop,relation=excluded.relation,status='pending',consent_at=excluded.consent_at,decided_by='',decided_at='',updated_at=excluded.updated_at`)
      .bind(actor.id, actor.email, name, shop, input.relation, at, at, at),
    audit(env, now, actor.id, 'join-requested', actor.id)]);
  if (!again) await tellAdmin(env, options, '조합 채널 이용 신청이 들어왔습니다');
  return json({ ok: true, message: '신청이 정상 접수되었습니다. 관리자가 확인하면 이용할 수 있습니다.' }, 201);
}
function eraseStatements(env, userId, email, at) {
  return [
    env.DB.prepare('DELETE FROM mokdaehumun_people WHERE user_id=?').bind(userId),
    env.DB.prepare('DELETE FROM mokdaehumun_rsvp WHERE user_id=?').bind(userId),
    env.DB.prepare('DELETE FROM mokdaehumun_push_devices WHERE user_id=?').bind(userId),
    env.DB.prepare("UPDATE mokdaehumun_opinions SET user_id='',author_name='',shared=0,updated_at=? WHERE user_id=?").bind(at, userId),
    // 이 채널이 준 조합원 권한만 끈다. 다른 역할(관리자 등)은 건드리지 않는다.
    env.DB.prepare("UPDATE customer_access_grants SET enabled=0,updated_at=? WHERE role='member' AND lower(trim(email))=? AND tenant_id=(SELECT id FROM customer_tenants WHERE slug=?)").bind(at, email, CHANNEL_TENANT)];
}
async function addOpinion(env, actor, input, now, options) {
  if (!inside(actor) || !actor.id) throw new InputError('승인된 조합원과 상권관계자만 남길 수 있습니다.', 'FORBIDDEN', 403);
  const subject = line(input.subject, 100), body = text(input.body, 3000);
  if (!subject || body.length < 2) throw new InputError('제목과 내용을 적어 주세요.');
  const at = iso(now), name = actor.person?.name || '관리자';
  const r = await env.DB.prepare('INSERT INTO mokdaehumun_opinions (id,user_id,author_name,subject,body,share_ok,created_at,updated_at) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM mokdaehumun_opinions WHERE user_id=? AND created_at>?)<?')
    .bind(crypto.randomUUID(), actor.id, name, subject, body, input.shareOk === true ? 1 : 0, at, at, actor.id, iso(now - DAY), OPINION_DAILY_LIMIT).run();
  if (!changed(r)) throw new InputError(`하루에 ${OPINION_DAILY_LIMIT}건까지 남길 수 있습니다.`, 'DAILY_LIMIT', 429);
  if (!actor.admin) await tellAdmin(env, options, '조합 채널에 새 의견이 들어왔습니다');
  return json({ ok: true, message: '의견이 정상 접수되었습니다. 답변이 달리면 이 화면에 보입니다.' }, 201);
}
async function withdrawOpinion(env, actor, id, now) {
  const r = await env.DB.prepare("UPDATE mokdaehumun_opinions SET state='withdrawn',subject='(철회한 의견)',body='',reply='',share_ok=0,shared=0,updated_at=? WHERE id=? AND user_id=? AND state<>'withdrawn'").bind(iso(now), id, actor.id || '-').run();
  if (!changed(r)) throw new InputError('의견을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  return json({ ok: true });
}
async function answerRsvp(env, actor, id, input, now) {
  if (!inside(actor) || !actor.id) throw new InputError('승인된 조합원과 상권관계자만 응답할 수 있습니다.', 'FORBIDDEN', 403);
  if (!['yes', 'no', 'maybe'].includes(input.answer)) throw new InputError('참석 여부를 골라 주세요.');
  const post = await env.DB.prepare("SELECT published_json FROM mokdaehumun_posts WHERE id=? AND published_json<>'' AND state<>'archived'").bind(id).first();
  const doc = visiblePart(parse(post?.published_json), actor.role);
  if (!doc || doc.kind !== 'event' || !doc.rsvp) throw new InputError('참석 확인을 받는 일정이 아닙니다.', 'NOT_FOUND', 404);
  if (doc.on < iso(now + 9 * 3600000).slice(0, 10)) throw new InputError('이미 지난 일정입니다.', 'EVENT_CLOSED', 409);
  await env.DB.prepare('INSERT INTO mokdaehumun_rsvp (post_id,user_id,answer,updated_at) VALUES (?,?,?,?) ON CONFLICT(post_id,user_id) DO UPDATE SET answer=excluded.answer,updated_at=excluded.updated_at').bind(id, actor.id, input.answer, iso(now)).run();
  return json({ ok: true, answer: input.answer });
}
// 관리자(최고관리자)가 이용자 대신 참석 응답을 넣고 고치고 지운다. 지난 일정도 된다.
async function setRsvpFor(env, actor, id, input, now) {
  const answer = String(input.answer || ''), user = String(input.userId || '');
  if (!['yes', 'no', 'maybe', ''].includes(answer)) throw new InputError('참석 여부를 골라 주세요.');
  const post = await env.DB.prepare("SELECT kind,published_json FROM mokdaehumun_posts WHERE id=? AND state<>'archived'").bind(id).first();
  if (!post || parse(post.published_json).kind !== 'event') throw new InputError('일정을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  if (answer) {
    const person = await env.DB.prepare("SELECT user_id FROM mokdaehumun_people WHERE user_id=? AND status='approved'").bind(user).first();
    if (!person) throw new InputError('승인된 이용자를 골라 주세요.', 'NOT_FOUND', 404);
    await env.DB.prepare('INSERT INTO mokdaehumun_rsvp (post_id,user_id,answer,updated_at) VALUES (?,?,?,?) ON CONFLICT(post_id,user_id) DO UPDATE SET answer=excluded.answer,updated_at=excluded.updated_at').bind(id, user, answer, iso(now)).run();
  } else await env.DB.prepare('DELETE FROM mokdaehumun_rsvp WHERE post_id=? AND user_id=?').bind(id, user).run();
  await audit(env, now, id, answer ? 'rsvp-set' : 'rsvp-deleted', actor.email).run();
  return manageView(env, now);
}
async function setPush(env, actor, input, off, now) {
  if (!inside(actor) || !actor.id) throw new InputError('승인된 뒤에 알림을 켤 수 있습니다.', 'FORBIDDEN', 403);
  if (off) {
    await env.DB.prepare('DELETE FROM mokdaehumun_push_devices WHERE user_id=? AND endpoint=?').bind(actor.id, String(input.endpoint || '')).run();
    return json({ ok: true, on: false });
  }
  const sub = input.subscription;
  if (!validOperatorSubscription(sub)) throw new InputError('이 브라우저의 알림 정보를 확인하지 못했습니다.');
  const at = iso(now);
  await env.DB.prepare(`INSERT INTO mokdaehumun_push_devices (id,user_id,endpoint,p256dh,auth_secret,created_at,updated_at) VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,updated_at=excluded.updated_at`)
    .bind(crypto.randomUUID(), actor.id, sub.endpoint, sub.keys.p256dh, sub.keys.auth, at, at).run();
  await env.DB.prepare('DELETE FROM mokdaehumun_push_devices WHERE user_id=? AND id NOT IN (SELECT id FROM mokdaehumun_push_devices WHERE user_id=? ORDER BY updated_at DESC LIMIT 5)').bind(actor.id, actor.id).run();
  return json({ ok: true, on: true });
}

// 받을 사람은 보내는 순간의 승인 상태로 정한다(탈퇴·해지한 사람에게는 가지 않는다).
export async function notifyPeople(env, id, doc, now, send = sendWebPush) {
  const list = rows(await env.DB.prepare(`SELECT d.*,p.relation,g.enabled AS g_enabled,g.role AS g_role,g.expires_at AS g_expires FROM mokdaehumun_push_devices d JOIN mokdaehumun_people p ON p.user_id=d.user_id AND p.status='approved'
    LEFT JOIN customer_access_grants g ON lower(trim(g.email))=p.email AND g.tenant_id=(SELECT id FROM customer_tenants WHERE slug=?) ORDER BY d.updated_at DESC LIMIT ?`).bind(CHANNEL_TENANT, PUSH_LIMIT).all());
  const targets = list.filter((d) => {
    const role = d.relation === 'stakeholder' ? 'stakeholder' : accessGrantIsActive({ role: d.g_role, enabled: d.g_enabled, expires_at: d.g_expires }) ? 'member' : 'none';
    return role !== 'none' && visiblePart(doc, role);
  });
  const open = Boolean(publicPart(doc));
  const payload = { title: `목대후문자율상권조합 ${KINDS[doc.kind]}`, body: open ? doc.title : '새 글이 올라왔습니다. 눌러서 확인하세요.', targetPath: `${MY_PATH}#post-${id}`, service: 'operator' };
  let sent = 0;
  for (let i = 0; i < targets.length; i += 20) await Promise.all(targets.slice(i, i + 20).map(async (d) => {
    try { const r = await send(d, payload, env); if (r.ok) sent += 1; else if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM mokdaehumun_push_devices WHERE id=?').bind(d.id).run(); } catch { /* 한 기기 실패가 다른 기기를 막지 않는다 */ }
  }));
  await audit(env, now, id, `push-${sent}/${targets.length}`, 'system').run();
  return { sent, targets: targets.length };
}

// ---------- 관리자 ----------
async function manageView(env, now, extra = {}) {
  await env.DB.prepare("DELETE FROM mokdaehumun_people WHERE status='rejected' AND updated_at<?").bind(iso(now - REJECTED_KEEP_DAYS * DAY)).run();
  const [posts, people, opinions, rsvp, devices, log] = await Promise.all([
    env.DB.prepare("SELECT * FROM mokdaehumun_posts WHERE state<>'archived' ORDER BY updated_at DESC LIMIT 300").all(),
    env.DB.prepare('SELECT user_id,email,name,shop,relation,status,created_at,decided_at FROM mokdaehumun_people ORDER BY created_at DESC LIMIT 1000').all(),
    env.DB.prepare("SELECT id,author_name,subject,body,share_ok,shared,state,reply,created_at FROM mokdaehumun_opinions WHERE state<>'withdrawn' ORDER BY created_at DESC LIMIT 500").all(),
    env.DB.prepare("SELECT r.post_id,r.user_id,r.answer,COALESCE(p.name,'관리자') AS name,COALESCE(p.shop,'') AS shop FROM mokdaehumun_rsvp r LEFT JOIN mokdaehumun_people p ON p.user_id=r.user_id ORDER BY r.updated_at LIMIT 5000").all(),
    env.DB.prepare('SELECT COUNT(DISTINCT user_id) AS n FROM mokdaehumun_push_devices').first(),
    env.DB.prepare('SELECT target,action,actor,created_at FROM mokdaehumun_audit ORDER BY created_at DESC LIMIT 50').all()]);
  return json({ ok: true, kinds: KINDS, posts: rows(posts).map((r) => ({ id: r.id, state: r.state, version: Number(r.version), live: Boolean(r.published_json), ...meta(r), updatedAt: r.updated_at, ...parse(r.draft_json) })),
    people: rows(people), opinions: rows(opinions), rsvp: rows(rsvp), pushPeople: Number(devices?.n || 0), log: rows(log), ...extra });
}
const stale = () => new InputError('다른 화면에서 먼저 저장했습니다. 새로 불러온 뒤 다시 해 주세요.', 'STALE_VERSION', 409);
async function savePost(env, actor, input, now, id = '') {
  const doc = cleanPost(input), at = iso(now), body = JSON.stringify(doc);
  if (!id) {
    const fresh = crypto.randomUUID();
    await env.DB.batch([env.DB.prepare('INSERT INTO mokdaehumun_posts (id,kind,draft_json,created_by,created_at,updated_by,updated_at) VALUES (?,?,?,?,?,?,?)').bind(fresh, doc.kind, body, actor.email, at, actor.email, at), audit(env, now, fresh, 'post-created', actor.email)]);
    return manageView(env, now, { id: fresh });
  }
  const r = await env.DB.prepare("UPDATE mokdaehumun_posts SET draft_json=?,state='draft',version=version+1,updated_by=?,updated_at=? WHERE id=? AND kind=? AND version=? AND state<>'archived'").bind(body, actor.email, at, id, doc.kind, Number(input.version)).run();
  if (!changed(r)) throw stale();
  await audit(env, now, id, 'post-edited', actor.email).run();
  return manageView(env, now, { id });
}
async function actPost(env, actor, id, action, input, now, options) {
  const row = await env.DB.prepare("SELECT * FROM mokdaehumun_posts WHERE id=? AND state<>'archived'").bind(id).first();
  if (!row) throw new InputError('글을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  if (Number(input.version) !== Number(row.version)) throw stale();
  const at = iso(now), guard = ' WHERE id=? AND version=?';
  if (action === 'publish') {
    const doc = parse(row.draft_json);
    if (!doc.body && !doc.summary && !(doc.decisions || []).length && doc.kind !== 'event') throw new InputError('내용이 비어 있어 올릴 수 없습니다.');
    const personal = personalDataIn(doc);
    if (personal === 'blocked') throw new InputError('누구나 보는 부분에 주민등록번호로 보이는 숫자가 있습니다. 지운 뒤 올려 주세요.', 'PERSONAL_DATA');
    if (personal && input.personalOk !== true) throw new InputError('누구나 보는 부분에 전화번호·이메일·계좌번호로 보이는 내용이 있습니다.', 'PERSONAL_DATA_CONFIRM', 409);
    const number = Number(row.published_count) + 1;
    const r = await env.DB.prepare("UPDATE mokdaehumun_posts SET state='published',published_json=draft_json,published_count=?,published_at=?,first_published_at=CASE WHEN first_published_at='' THEN ? ELSE first_published_at END,version=version+1,updated_by=?,updated_at=?" + guard).bind(number, at, at, actor.email, at, id, Number(row.version)).run();
    if (!changed(r)) throw stale();
    await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO mokdaehumun_post_versions (post_id,number,published_json,published_by,published_at) VALUES (?,?,?,?,?)').bind(id, number, row.draft_json, actor.email, at), audit(env, now, id, 'post-published', actor.email)]);
    if (input.notify === true) await later(options, () => notifyPeople(env, id, doc, now, options.sendPush));
  } else {
    // 내리거나 지워도 확정했던 본문은 mokdaehumun_post_versions 에 남는다.
    const r = await env.DB.prepare(`UPDATE mokdaehumun_posts SET state='${action === 'archive' ? 'archived' : 'draft'}',published_json='',version=version+1,updated_by=?,updated_at=?` + guard).bind(actor.email, at, id, Number(row.version)).run();
    if (!changed(r)) throw stale();
    await audit(env, now, id, action === 'archive' ? 'post-archived' : 'post-unpublished', actor.email).run();
  }
  return manageView(env, now, { id });
}
async function decidePerson(env, actor, id, action, now) {
  const p = await env.DB.prepare('SELECT * FROM mokdaehumun_people WHERE user_id=?').bind(id).first();
  if (!p) throw new InputError('신청을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  const at = iso(now), mark = (status) => env.DB.prepare('UPDATE mokdaehumun_people SET status=?,decided_by=?,decided_at=?,updated_at=? WHERE user_id=?').bind(status, actor.email, at, at, id);
  if (action === 'approve') {
    const batch = [mark('approved'), audit(env, now, id, 'person-approved', actor.email)];
    if (p.relation === 'member') {
      const tenant = await env.DB.prepare("SELECT id FROM customer_tenants WHERE slug=? AND status='active'").bind(CHANNEL_TENANT).first();
      if (!tenant) throw new InputError('조합 운영공간이 등록되어 있지 않습니다.', 'TENANT_UNAVAILABLE', 503);
      batch.push(env.DB.prepare(`INSERT INTO customer_access_grants (tenant_id,email,role,enabled,created_at,principal_type,note,updated_at) VALUES (?,?,'member',1,?,'member','조합 소통 채널 승인',?)
        ON CONFLICT(tenant_id,email) DO UPDATE SET enabled=1,updated_at=excluded.updated_at WHERE customer_access_grants.role='member'`).bind(tenant.id, p.email, at, at));
    }
    await env.DB.batch(batch);
  } else if (action === 'reject') {
    if (p.status !== 'pending') throw new InputError('대기 중인 신청만 거절할 수 있습니다.', 'STATE_CONFLICT', 409);
    await env.DB.batch([mark('rejected'), audit(env, now, id, 'person-rejected', actor.email)]);
  } else await env.DB.batch([...eraseStatements(env, id, p.email, at), audit(env, now, id, 'person-removed', actor.email)]);
  return manageView(env, now);
}
async function answerOpinion(env, actor, id, input, now) {
  const reply = text(input.reply, 3000), at = iso(now);
  const r = await env.DB.prepare("UPDATE mokdaehumun_opinions SET reply=?,state=?,replied_at=?,shared=CASE WHEN share_ok=1 THEN ? ELSE 0 END,updated_at=? WHERE id=? AND state<>'withdrawn'").bind(reply, reply ? 'answered' : 'received', reply ? at : '', input.shared === true ? 1 : 0, at, id).run();
  if (!changed(r)) throw new InputError('의견을 찾을 수 없습니다.', 'NOT_FOUND', 404);
  await audit(env, now, id, 'opinion-answered', actor.email).run();
  return manageView(env, now);
}

export const isMokdaehumunChannelPath = (path) => path === CHANNEL_API_PREFIX || path.startsWith(CHANNEL_API_PREFIX + '/');
export async function handleMokdaehumunChannel(request, env, options = {}) {
  const path = new URL(request.url).pathname, method = request.method;
  if (!isMokdaehumunChannelPath(path)) return null;
  if (!env?.DB) return fail('STORAGE_UNAVAILABLE', '저장소를 사용할 수 없습니다.', 503);
  if (!['GET', 'POST', 'PUT'].includes(method)) return fail('METHOD_NOT_ALLOWED', '허용되지 않은 요청입니다.', 405);
  const [area = '', id = '', action = '', extra] = path.slice(CHANNEL_API_PREFIX.length).split('/').filter(Boolean);
  const missing = () => fail('NOT_FOUND', '요청한 기능이 없습니다.', 404), now = options.now ? options.now() : Date.now();
  try {
    if (extra) return missing();
    if (method === 'GET' && area === 'public' && !id) return json({ ok: true, kinds: KINDS, posts: await publishedPosts(env, 'none') }, 200, 'public, max-age=60');
    if (method !== 'GET' && !sameOriginWrite(request)) return fail('ORIGIN_FORBIDDEN', '허용되지 않은 요청입니다.', 403);
    const actor = await resolveActor(request, env, options);
    if (!actor) return fail('LOGIN_REQUIRED', '로그인이 필요합니다.', 401);
    if (method === 'GET' && area === 'me' && !id) return await meView(env, actor);
    const key = ID_RE.test(id);
    if (method === 'POST') {
      if (area === 'join' && !id) return await join(env, actor, await readJson(request), now, options);
      if (area === 'leave' && !id) {
        if (!actor.person) return missing();
        await env.DB.batch([...eraseStatements(env, actor.id, actor.person.email, iso(now)), audit(env, now, '', 'person-left', 'self')]);
        return json({ ok: true, message: '탈퇴했습니다. 이름·상호·참석 응답·알림 정보를 지웠습니다.' });
      }
      if (area === 'opinions' && !id) return await addOpinion(env, actor, await readJson(request), now, options);
      if (area === 'opinions' && key && action === 'withdraw') return await withdrawOpinion(env, actor, id, now);
      if (area === 'rsvp' && key && !action) return await answerRsvp(env, actor, id, await readJson(request), now);
      if (area === 'push' && (!id || (id === 'off' && !action))) return await setPush(env, actor, await readJson(request), id === 'off', now);
    }
    if (!['manage', 'posts', 'people', 'opinions'].includes(area)) return missing();
    if (!actor.admin) return fail('ADMIN_FORBIDDEN', '관리자만 사용할 수 있습니다.', 403);
    if (method === 'GET') return area === 'manage' && !id ? await manageView(env, now) : missing();
    const input = await readJson(request);
    if (area === 'posts' && !id && method === 'POST') return await savePost(env, actor, input, now);
    if (area === 'posts' && key && !action && method === 'PUT') return await savePost(env, actor, input, now, id);
    if (area === 'posts' && key && method === 'POST' && ['publish', 'unpublish', 'archive'].includes(action)) return await actPost(env, actor, id, action, input, now, options);
    if (area === 'posts' && key && method === 'POST' && action === 'rsvp') return await setRsvpFor(env, actor, id, input, now);
    if (area === 'people' && key && method === 'POST' && ['approve', 'reject', 'remove'].includes(action)) return await decidePerson(env, actor, id, action, now);
    if (area === 'opinions' && key && method === 'POST' && action === 'answer') return await answerOpinion(env, actor, id, input, now);
    return missing();
  } catch (error) {
    if (error instanceof InputError) return fail(error.code, error.message, error.status);
    console.error('[mokdaehumun-channel] operation failed', error?.name || 'Error');
    return fail('UNAVAILABLE', '일시적인 오류로 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.', 503);
  }
}
