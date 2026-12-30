import { d1SchemaReady } from './d1-schema-readiness.js';

const REQUIRED_TABLES = Object.freeze([
  'service_subscriptions',
  'marketing_publish_policies',
  'marketing_publish_channels',
  'marketing_content_items',
  'marketing_publication_jobs',
  'marketing_publication_audit',
]);

export const OWNED_TENANT_AUTOPOST_ROLLOUT = Object.freeze([
  Object.freeze({order:1,subjectType:'tenant',subjectKey:'ekodi-biz',name:'에코디비즈',templateId:'shorts_general'}),
  Object.freeze({order:2,subjectType:'tenant',subjectKey:'jadam',name:'자담치킨 목포대점',templateId:'store_promo'}),
  Object.freeze({order:3,subjectType:'tenant',subjectKey:'pizzamaru',name:'피자마루 목포대점',templateId:'store_promo'}),
  Object.freeze({order:4,subjectType:'tenant',subjectKey:'yogurt',name:'요거트퍼플 목포대점',templateId:'store_promo'}),
  // OWNED-SHORTS-AUTOPILOT-009 · 최고관리자 지시(2026-12-11): 꺼져 있던 직영 사이트도 특성별 쇼츠 자동 제작·업로드.
  Object.freeze({order:5,subjectType:'tenant',subjectKey:'ekodi-church',name:'에코디교회',templateId:'devotional_daily',ownedDefault:true}),
  Object.freeze({order:6,subjectType:'tenant',subjectKey:'ekodimission',name:'에코디선교회',templateId:'event_promo',ownedDefault:true}),
  // EVENT-SHORTS-001 · 회장 지시(2026-12-30): 상인회는 매일 홍보 쇼츠를 올리지 않고 행사 안내·라이브방송 쇼츠만 올린다.
  Object.freeze({order:7,subjectType:'tenant',subjectKey:'cgma',name:'청계면상인회',templateId:'event_promo',ownedDefault:true,dailyCards:false}),
]);

// 쇼츠 공장(GitHub Actions)이 만든 영상 목록. 공개 저장소의 media/shorts 브랜치에만 두고 14일 뒤 지운다.
export const SHORTS_MANIFEST_URL = 'https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/manifest.json';
export function shortsAssetAllowed(value) {
  try { const u = new URL(String(value||'')); return u.protocol==='https:' && u.hostname==='raw.githubusercontent.com' && /^\/topmaster-joseph\/ekodi-platform\/media\/shorts\/[a-z0-9-]+\/[0-9-]+\.mp4$/.test(u.pathname); }
  catch { return false; }
}

const OWNED_TENANT_AUTOPOST_KEYS = new Set(OWNED_TENANT_AUTOPOST_ROLLOUT.map(item=>item.subjectKey));
export function ownedTenantAutopostSubject(subject = {}) {
  return String(subject?.type || '') === 'tenant' && OWNED_TENANT_AUTOPOST_KEYS.has(String(subject?.key || ''));
}

const clean = (value, max = 240) => String(value ?? '').trim().slice(0, max);
const nowIso = () => new Date().toISOString();
function safeParse(value, fallback = {}) { try { return JSON.parse(value || ''); } catch { return fallback; } }
function safeJson(value, fallback = {}) { try { return JSON.stringify(value ?? fallback); } catch { return JSON.stringify(fallback); } }
function httpsUrl(value) {
  const raw = clean(value, 2048);
  if (!raw) return '';
  try { const url = new URL(raw); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; }
}
function channelConfig(row = {}) {
  const config = safeParse(row.config_json,{});
  return {
    autoPublishEnabled: config.autoPublishEnabled !== false,
    maxAttempts: Math.max(1, Math.min(20, Number(config.maxAttempts || 5))),
  };
}

// 날짜가 적힌 쇼츠는 만든 지 3일이 지나면 자동으로 올리지 않는다(채널을 늦게 연결해도 지난 영상이 밀려 올라가지 않게).
const SHORTS_FRESH_MS = 3 * 86400000;
// DEVOTION-SHORTS-001: 자동승인 쇼츠는 그날(한국시간) 것만 올린다. 하루 한 편 한도에 지난 영상이 끼어 오늘 묵상이 밀리지 않게 한다.
// 관리자가 직접 승인한 영상은 위의 3일 기준을 그대로 쓴다.
const KST_MS = 9 * 3600000;
const kstDay = now => new Date(now + KST_MS).toISOString().slice(0,10);
const shortsDay = key => (/(\d{4}-\d{2}-\d{2})$/.exec(String(key || '')) || [])[1] || '';
// LIVE-SHORTS-001: 모임·행사 라이브에서 뽑은 10초 쇼츠. 매일 카드 쇼츠보다 먼저 올린다.
export const isLiveHighlight = (row = {}) => safeParse(row.content_json,{}).liveHighlight === true;
export function autopostContentEligible(row = {}, now = Date.now()) {
  if (!['approved','auto_approved'].includes(String(row.approval_state || ''))) return false;
  const data = safeParse(row.content_json,{});
  if (data.planned === true) return false;   // 아직 영상이 만들어지지 않은 예정(DEVOTION-SHORTS-WEEK-001)
  if (data.shortsKey && row.created_at && now - Date.parse(row.created_at) > SHORTS_FRESH_MS) return false;
  if (data.eventUntil && String(data.eventUntil) < kstDay(now)) return false;   // 끝난 행사의 안내는 올리지 않는다.
  const day = shortsDay(data.shortsKey);
  if (day && !isLiveHighlight(row) && row.approval_state === 'auto_approved' && day !== kstDay(now)) return false;
  return data.autopostEligible === true && data.autopostDisabled !== true;
}

export function autopostChannelCompatible(content = {}, channel = {}) {
  const provider = clean(channel.provider,40).toLowerCase();
  const type = clean(channel.channel_type,80).toLowerCase();
  const asset = httpsUrl(content.asset_url);
  const allowedProviders = safeParse(content.content_json,{}).providers;
  if (Array.isArray(allowedProviders) && allowedProviders.length && !allowedProviders.includes(provider)) return false;
  if (provider === 'youtube') return content.content_type === 'short_video' && Boolean(asset);
  if (provider === 'instagram') return Boolean(asset);
  if (provider === 'facebook' || provider === 'meta' || provider === 'threads' || provider === 'webhook') return true;
  return type === 'facebook_page' && provider === 'meta';
}

// 매일 문구 쇼츠를 끈 사이트에서 공장이 만든 자동승인 카드. 관리자가 직접 승인한 것은 올린다.
const dailyCardOff = (subject, row) => subject.dailyCards === false && row.approval_state === 'auto_approved' && Boolean(safeParse(row.content_json,{}).shortsKey) && !isLiveHighlight(row);

async function recentEligibleContent(env, subject, limit = 80) {
  const result = await env.DB.prepare(`SELECT id,title,content_type,caption,asset_url,link_url,content_json,approval_state,created_at,updated_at
    FROM marketing_content_items
    WHERE subject_type=? AND subject_key=? AND approval_state IN ('approved','auto_approved')
    ORDER BY updated_at DESC,id DESC LIMIT ?`)
    .bind(subject.subjectType,subject.subjectKey,Math.max(1,Math.min(200,Number(limit)||80))).all();
  return (result.results || []).filter(row=>autopostContentEligible(row) && !dailyCardOff(subject,row));
}

const humanApproved = row => String(row?.approval_state || '') === 'approved';
async function activeChannels(env, subject) {
  const result = await env.DB.prepare(`SELECT id,workspace_id,provider,channel_type,display_name,external_account_id,status,config_json
    FROM marketing_publish_channels
    WHERE subject_type=? AND subject_key=? AND status='active'
    ORDER BY id ASC`).bind(subject.subjectType,subject.subjectKey).all();
  return (result.results || []).filter(row => channelConfig(row).autoPublishEnabled);
}

async function pendingCount(env, subject) {
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM marketing_publication_jobs
    WHERE subject_type=? AND subject_key=? AND status IN ('scheduled','queued','publishing','retrying','credentials_required')`)
    .bind(subject.subjectType,subject.subjectKey).first();
  return Number(row?.n || 0);
}

async function subjectStatus(env, subject) {
  const [subscription, policy, channels, content, pending] = await Promise.all([
    env.DB.prepare(`SELECT plan_id,status,provider FROM service_subscriptions
      WHERE subject_type=? AND subject_key=? AND site='marketing' LIMIT 1`)
      .bind(subject.subjectType,subject.subjectKey).first(),
    env.DB.prepare(`SELECT mode,max_daily_posts,allowed_providers_json,quiet_hours_json FROM marketing_publish_policies
      WHERE subject_type=? AND subject_key=? LIMIT 1`)
      .bind(subject.subjectType,subject.subjectKey).first(),
    activeChannels(env,subject),
    recentEligibleContent(env,subject),
    pendingCount(env,subject),
  ]);
  // 직영 기본(ownedDefault) 사이트는 구독 없이 켜고, 정책을 일부러 바꾸지 않았으면 자율 게시로 본다.
  const planReady = subject.ownedDefault === true || (subscription?.status === 'active' && ['auto','enterprise'].includes(String(subscription?.plan_id || '').toLowerCase()));
  const autonomous = policy?.mode === 'autonomous' || (subject.ownedDefault === true && !policy?.mode);
  // 「검토 후 게시」: 관리자가 사이트관리에서 승인한 콘텐츠만 올린다(SITE-AUTOPOST-MANAGE-001).
  const publishable = autonomous ? content : content.filter(humanApproved);
  const allowedProviders = safeParse(policy?.allowed_providers_json,[]);
  const allowedSet = new Set(Array.isArray(allowedProviders) ? allowedProviders.map(item=>clean(item,40).toLowerCase()) : []);
  const usableChannels = channels.filter(row => !allowedSet.size || allowedSet.has(clean(row.provider,40).toLowerCase()));
  let state = 'ready';
  if (!planReady) state = 'plan_required';
  else if (!autonomous && !publishable.length) state = 'policy_review';
  else if (!usableChannels.length) state = 'channel_required';
  else if (!publishable.length) state = 'content_required';
  else if (pending > 0) state = 'pending';
  return {
    order:subject.order,
    subjectType:subject.subjectType,
    subjectKey:subject.subjectKey,
    name:subject.name,
    templateId:subject.templateId,
    state,
    ready:state === 'ready',
    plan:clean(subscription?.plan_id || 'none',30),
    subscriptionStatus:clean(subscription?.status || 'missing',30),
    subscriptionProvider:clean(subscription?.provider || '',40),
    policyMode:clean(policy?.mode || 'missing',30),
    maxDailyPosts:Number(policy?.max_daily_posts || 0),
    activeChannels:channels.length,
    usableChannels:usableChannels.length,
    eligibleContent:content.length,
    approvedOnly:!autonomous,
    pendingJobs:pending,
    explicitContentGate:'content_json.autopostEligible=true',
  };
}

export async function getOwnedTenantAutopostStatus(env) {
  if (!(await d1SchemaReady(env?.DB, REQUIRED_TABLES))) {
    return {ok:false,schemaReady:false,state:'schema_required',rollout:OWNED_TENANT_AUTOPOST_ROLLOUT};
  }
  const subjects = [];
  for (const subject of OWNED_TENANT_AUTOPOST_ROLLOUT) subjects.push(await subjectStatus(env,subject));
  const ready = subjects.filter(item=>item.ready).length;
  const pending = subjects.filter(item=>item.state==='pending').length;
  const blocked = subjects.filter(item=>!['ready','pending','content_required'].includes(item.state)).length;
  return {
    ok:true,
    schemaReady:true,
    generatedAt:nowIso(),
    mode:'approved-content-autopost',
    rolloutOrder:OWNED_TENANT_AUTOPOST_ROLLOUT.map(item=>item.subjectKey),
    safety:{unapprovedContent:false,requiresAutopostEligible:true,paidAds:false,maxQueuedPerTenantPerCycle:1},
    state:blocked ? 'gated' : ready ? 'ready' : pending ? 'pending' : 'waiting_content',
    subjects,
  };
}

async function alreadyScheduled(env, subject, contentId, channelId) {
  const row = await env.DB.prepare(`SELECT id,status FROM marketing_publication_jobs
    WHERE subject_type=? AND subject_key=? AND content_id=? AND channel_id=? AND NOT (status='cancelled' AND last_error='CONTENT_HOLD')
    ORDER BY id DESC LIMIT 1`).bind(subject.subjectType,subject.subjectKey,contentId,channelId).first();
  return row || null;
}

// 날짜가 지난 자동승인 쇼츠의 대기 작업을 취소한다. 남겨 두면 대기(pending)로 잡혀 오늘 영상이 등록되지 않는다.
export async function cancelExpiredShorts(env, subject, now = Date.now()) {
  // 매일 쇼츠를 끈 사이트는 오늘 만든 카드까지 모두 취소한다.
  const dayStart = subject.dailyCards === false ? new Date(now + 60000).toISOString() : new Date(Date.parse(`${kstDay(now)}T00:00:00Z`) - KST_MS).toISOString();
  await env.DB.prepare(`UPDATE marketing_publication_jobs SET status='cancelled',last_error='SHORTS_EXPIRED',updated_at=?
    WHERE subject_type=? AND subject_key=? AND requested_by='ai' AND status IN ('scheduled','queued','retrying') AND content_id IN (
      SELECT id FROM marketing_content_items WHERE subject_type=? AND subject_key=? AND created_by='ekodi-shorts-factory' AND approval_state='auto_approved' AND content_json NOT LIKE '%"liveHighlight":true%' AND created_at<?)`)
    .bind(new Date(now).toISOString(),subject.subjectType,subject.subjectKey,subject.subjectType,subject.subjectKey,dayStart).run();
}

// 작업 등록이 거절되면 하루 한 번 기록을 남긴다. 2026-12-11~29에는 이 오류가 어디에도 남지 않아 업로드 중단을 알 수 없었다.
async function auditQueueFailure(env, subject, error) {
  const at = nowIso();
  await env.DB.prepare(`INSERT INTO marketing_publication_audit(subject_type,subject_key,workspace_id,job_id,action,detail,actor,created_at)
    SELECT ?,?,'',NULL,'owned_tenant_autopost_failed',?,'ekodi-owned-tenant-autopost',?
    WHERE NOT EXISTS (SELECT 1 FROM marketing_publication_audit WHERE subject_type=? AND subject_key=? AND action='owned_tenant_autopost_failed' AND created_at>?)`)
    .bind(subject.subjectType,subject.subjectKey,clean(error?.message || error,500),at,subject.subjectType,subject.subjectKey,new Date(Date.now() - 86400000).toISOString()).run();
}

async function queueOne(env, subject, reason) {
  await cancelExpiredShorts(env,subject).catch(()=>null);
  const status = await subjectStatus(env,subject);
  // 매일 쇼츠가 대기 중이어도 라이브 쇼츠는 밀리지 않게 따로 등록한다.
  if (!status.ready && status.state !== 'pending') return {...status,action:'skipped'};

  const policy = await env.DB.prepare(`SELECT allowed_providers_json FROM marketing_publish_policies
    WHERE subject_type=? AND subject_key=? LIMIT 1`).bind(subject.subjectType,subject.subjectKey).first();
  const allowed = safeParse(policy?.allowed_providers_json,[]);
  const allowedSet = new Set(Array.isArray(allowed) ? allowed.map(item=>clean(item,40).toLowerCase()) : []);
  const channels = (await activeChannels(env,subject))
    .filter(row=>!allowedSet.size || allowedSet.has(clean(row.provider,40).toLowerCase()));
  const eligible = (await recentEligibleContent(env,subject)).filter(row=>!status.approvedOnly || humanApproved(row));
  const live = eligible.filter(isLiveHighlight);
  const content = status.state === 'pending' ? live : [...live,...eligible.filter(row=>!isLiveHighlight(row))];
  let selected = null;

  outer:
  for (const item of content) {
    for (const channel of channels) {
      if (!autopostChannelCompatible(item,channel)) continue;
      if (await alreadyScheduled(env,subject,item.id,channel.id)) continue;
      selected = {item,channel};
      break outer;
    }
  }
  if (!selected && status.state === 'pending') return {...status,action:'skipped'};
  if (!selected) return {...status,state:'exhausted',ready:false,action:'skipped'};

  const scheduledAt = new Date(Date.now() + 90_000).toISOString();
  const createdAt = nowIso();
  const control = channelConfig(selected.channel);
  try {
    const insert = await env.DB.prepare(`INSERT INTO marketing_publication_jobs(
      subject_type,subject_key,workspace_id,content_id,channel_id,schedule_kind,scheduled_at,recurrence_rule,status,
      requested_by,attempt_count,max_attempts,created_at,updated_at
    ) VALUES(?,?,?,?,?,'scheduled',?,'','scheduled','ai',0,?,?,?)`)
      .bind(subject.subjectType,subject.subjectKey,clean(selected.channel.workspace_id,120),selected.item.id,selected.channel.id,
        scheduledAt,control.maxAttempts,createdAt,createdAt).run();
    const jobId = Number(insert.meta?.last_row_id || 0);
    await env.DB.prepare(`INSERT INTO marketing_publication_audit(
      subject_type,subject_key,workspace_id,job_id,action,detail,actor,created_at
    ) VALUES(?,?,?,?,?,?,?,?)`).bind(
      subject.subjectType,subject.subjectKey,clean(selected.channel.workspace_id,120),jobId,
      'owned_tenant_autopost_queued',
      clean(safeJson({reason,contentId:selected.item.id,channelId:selected.channel.id,provider:selected.channel.provider,templateId:subject.templateId}),1000),
      'ekodi-owned-tenant-autopost',
      createdAt
    ).run();
    return {
      ...status,
      state:'queued',
      ready:false,
      action:'queued',
      jobId,
      contentId:Number(selected.item.id),
      channelId:Number(selected.channel.id),
      provider:clean(selected.channel.provider,40),
      scheduledAt,
    };
  } catch (error) {
    await auditQueueFailure(env,subject,error).catch(()=>null);
    return {...status,state:'queue_failed',ready:false,action:'failed',error:clean(error?.message || error,500)};
  }
}

// 직영 기본 사이트의 YouTube 채널은 연결되면 자동게시를 켠다. 관리자가 현황판에서 끈 채널(autoPublishSource=manual)은 건드리지 않는다.
export async function enableOwnedDefaultChannels(env, rollout = OWNED_TENANT_AUTOPOST_ROLLOUT) {
  const enabled = [];
  for (const subject of rollout.filter(item=>item.ownedDefault)) {
    const rows = await env.DB.prepare(`SELECT id,config_json FROM marketing_publish_channels WHERE subject_type=? AND subject_key=? AND provider='youtube' AND status='paused'`)
      .bind(subject.subjectType,subject.subjectKey).all();
    for (const row of rows.results || []) {
      const config = safeParse(row.config_json,{});
      if (config.autoPublishSource === 'manual') continue;
      const next = {...config,autoPublishEnabled:true,autoPublishSource:'owned-default',maxPostsPerDay:Number(config.maxPostsPerDay)||1,minHoursBetweenPosts:Number(config.minHoursBetweenPosts)||6};
      await env.DB.prepare(`UPDATE marketing_publish_channels SET status='active',config_json=?,updated_at=? WHERE id=?`).bind(safeJson(next),nowIso(),row.id).run();
      enabled.push(row.id);
    }
  }
  return enabled;
}

// 쇼츠 공장 목록을 읽어 자동승인 콘텐츠로 등록한다(같은 key는 한 번만). 직영 기본 사이트는 채널을 연결하기 전에도
// 사이트관리에서 미리 검토·수정·삭제할 수 있게 등록하고, 게시는 채널이 연결된 뒤에만 된다(SITE-AUTOPOST-MANAGE-001).
export async function ingestShortsManifest(env, {rollout = OWNED_TENANT_AUTOPOST_ROLLOUT, fetcher = fetch, now = Date.now()} = {}) {
  const response = await fetcher(`${SHORTS_MANIFEST_URL}?t=${Math.floor(now/600000)}`,{headers:{accept:'application/json'}});
  if (!response?.ok) return {ok:false,status:'manifest_unavailable',inserted:0};
  const manifest = await response.json().catch(()=>({}));
  const keys = new Map(rollout.map(item=>[item.subjectKey,item]));
  let inserted = 0;
  for (const entry of Array.isArray(manifest.items) ? manifest.items.slice(0,60) : []) {
    const subject = keys.get(clean(entry.site,60));
    if (!subject || !shortsAssetAllowed(entry.assetUrl)) continue;
    if (subject.dailyCards === false && entry.live !== true) continue;
    if (now - Date.parse(entry.createdAt || 0) > 3*86400000) continue;
    const key = clean(entry.key,120);
    if (subject.ownedDefault !== true) {
      const channel = await env.DB.prepare(`SELECT id FROM marketing_publish_channels WHERE subject_type=? AND subject_key=? AND provider='youtube' AND status='active' LIMIT 1`).bind(subject.subjectType,subject.subjectKey).first();
      if (!channel) continue;
    }
    const exists = await env.DB.prepare(`SELECT id,title,caption,link_url,content_json,approval_state,updated_at FROM marketing_content_items WHERE subject_type=? AND subject_key=? AND content_json LIKE ? LIMIT 1`).bind(subject.subjectType,subject.subjectKey,`%"shortsKey":"${key}"%`).first();
    if (exists) {
      // 관리자가 미리 고치거나 보류한 예정이면 그 줄에 오늘 영상을 붙인다. 고친 글은 그대로 두고, 삭제한 날은 만들지 않는다.
      const {planned,...data} = safeParse(exists.content_json,{});
      // 아직 올리지 않은 라이브·예배 쇼츠를 다시 만들었으면 제목과 설명(음성 안내 등)도 새 것으로 맞춘다. 관리자가 고치거나 보류한 것은 그대로 둔다.
      if (planned !== true && entry.live === true && data.edited !== true && exists.approval_state === 'auto_approved' && Date.parse(entry.createdAt) > Date.parse(exists.updated_at)) {
        const used = await env.DB.prepare(`SELECT id FROM marketing_publication_jobs WHERE content_id=? AND status IN ('publishing','published') LIMIT 1`).bind(exists.id).first();
        if (!used) await env.DB.prepare(`UPDATE marketing_content_items SET title=?,caption=?,link_url=?,asset_url=?,updated_at=? WHERE id=?`)
          .bind(clean(entry.title,100),clean(entry.caption,2000),clean(entry.linkUrl,2048),clean(entry.assetUrl,2048),nowIso(),exists.id).run();
        continue;
      }
      if (planned !== true || exists.approval_state === 'rejected') continue;
      const keep = data.edited === true, at = nowIso();
      await env.DB.prepare(`UPDATE marketing_content_items SET title=?,caption=?,link_url=?,asset_url=?,content_json=?,created_at=?,updated_at=? WHERE id=?`)
        .bind(keep ? exists.title : clean(entry.title,100),keep ? exists.caption : clean(entry.caption,2000),keep ? exists.link_url : clean(entry.linkUrl,2048),clean(entry.assetUrl,2048),safeJson({...data,templateId:subject.templateId}),at,at,exists.id).run();
      inserted += 1;
      continue;
    }
    const at = nowIso();
    await env.DB.prepare(`INSERT INTO marketing_content_items(subject_type,subject_key,title,content_type,caption,asset_url,link_url,content_json,source,approval_state,created_by,created_at,updated_at)
      VALUES(?,?,?,'short_video',?,?,?,?,'ai','auto_approved','ekodi-shorts-factory',?,?)`)
      .bind(subject.subjectType,subject.subjectKey,clean(entry.title,100),clean(entry.caption,2000),clean(entry.assetUrl,2048),clean(entry.linkUrl,2048),
        safeJson({autopostEligible:true,shortsKey:key,templateId:subject.templateId,providers:['youtube'],privacyStatus:'public',generator:'ekodi-shorts-factory',...(entry.live === true ? {liveHighlight:true} : {}),...(/^\d{4}-\d{2}-\d{2}$/.test(String(entry.eventUntil || '')) ? {eventUntil:entry.eventUntil} : {})}),at,at).run();
    inserted += 1;
  }
  return {ok:true,status:'ingested',inserted};
}

export async function runOwnedTenantAutopostCycle(env,{reason='shared-publishing-cron'}={}) {
  if (!(await d1SchemaReady(env?.DB, REQUIRED_TABLES))) {
    return {ok:false,status:'schema_required',reason:clean(reason,80),results:[]};
  }
  const results = [];
  await enableOwnedDefaultChannels(env).catch(()=>null);
  await ingestShortsManifest(env).catch(()=>null);
  for (const subject of OWNED_TENANT_AUTOPOST_ROLLOUT) results.push(await queueOne(env,subject,clean(reason,80)));
  return {
    ok:results.every(item=>item.action!=='failed'),
    status:results.some(item=>item.action==='queued') ? 'queued' : 'idle',
    reason:clean(reason,80),
    rolloutOrder:OWNED_TENANT_AUTOPOST_ROLLOUT.map(item=>item.subjectKey),
    results,
  };
}
