import { principalFromSupabaseRequest } from './ekodi-principal.js';
import { isFilmTalkPath, handleFilmTalk } from './cinema-talk.js';
import { notifyCultureIdea } from './culture-idea-notice.js';
import { isChristmasMessagePath, handleChristmasMessages } from './christmas-2026-message-board.js';
import { syncApprovedChurchWeeklyNotices } from './church-monthly-official-news.js';
import { mergeBulletinSchedule, readBulletinWeeks } from './church-bulletin-schedule.js';
import { dropRepeatedBulletinEvents, mergePublishedMeetings, nameRegularMeetings, readPublishedMeetings, schedulePastStart } from './church-shared-meetings.js';
import { syncMissionOfficialNotices } from './mission-official-notices.js';
import { isShareableSite,setPostShare,sharedPost,sharedPostPage,withShareInfo } from './board-post-share.js';
import { MISSION_YEAREND_SATURDAY, handleMissionSaturdayEvent, isMissionSaturdayEventPath, missionSaturdayGuestJoin, missionSaturdayRoster, purgeMissionEventRsvps } from './mission-saturday-event.js';

const CENTRAL_SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const CENTRAL_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const clean=(value,max=4000)=>String(value??'').trim().slice(0,max);
const lower=value=>clean(value,320).toLowerCase();
const json=(data,status=200,extraHeaders={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...extraHeaders}});
const now=()=>new Date().toISOString();
const BOARD_MANAGE_ROLES=new Set(['owner','admin','moderator']);
// Church announcement, event and congregational-meeting (공동의회 예결산·사역계획) categories
// are official publications edited only by board managers, never member posts.
const CHURCH_OFFICIAL_CATEGORIES=Object.freeze(['notice','schedule','assembly']);
export function churchOfficialCategoryRequiresManager(siteId,categoryId){
  return siteId==='ekodichurch'&&CHURCH_OFFICIAL_CATEGORIES.includes(safeCategoryId(categoryId));
}
// EKODI Church access tiers (server-enforced; the church site only reflects them):
//   visitor  — not signed in: titles, dates and the public congregational-meeting record only
//   user     — EKODI 통합인증 signed in (홈페이지 회원): full notice/schedule/board detail
//   member   — active church board membership (교회 등록회원): may write posts and comments
//   minister — board owner/admin/moderator (사역자): official categories and member approval
export function churchAccessTier(who){
  if(who?.manage)return 'minister';
  if(who?.boardMember)return 'member';
  if(who?.authenticated)return 'user';
  return 'visitor';
}
// Public-by-design categories: the congregational-meeting record was published for everyone.
const CHURCH_VISITOR_FULL_CATEGORIES=Object.freeze(['assembly']);
// A visitor keeps the list shape (title, dates, schedule date/time/venue) but never a body.
export function churchVisitorPost(post){
  if(CHURCH_VISITOR_FULL_CATEGORIES.includes(post?.categoryId))return post;
  if(post?.categoryId==='schedule'){
    try{
      const data=JSON.parse(post.body);
      return {...post,body:JSON.stringify({date:clean(data?.date,10),time:clean(data?.time,5),venue:clean(data?.venue,120),description:''}),locked:true};
    }catch{return {...post,body:'',locked:true};}
  }
  return {...post,body:'',locked:true};
}
// Member-only categories (교회 등록회원·사역자 only): invisible to everyone else, titles included.
const CHURCH_MEMBER_CATEGORIES=Object.freeze(['prayer']);
export function churchMemberOnlyCategory(siteId,categoryId){
  return siteId==='ekodichurch'&&CHURCH_MEMBER_CATEGORIES.includes(safeCategoryId(categoryId));
}
// True when this reader may see this post at all (lists, search, detail, comments, attachments).
export function churchCanSeePost(who,post){
  return !CHURCH_MEMBER_CATEGORIES.includes(post?.categoryId)||who?.boardMember===true;
}
// GET routes a visitor may open on the Church board; everything else needs a sign-in.
const CHURCH_VISITOR_GET_ROUTES=Object.freeze(['/','/api/posts','/api/health','/api/config','/api/categories']);
// The only mutation a signed-in non-member may make is asking to become a member.
const CHURCH_OPEN_MUTATIONS=Object.freeze(['/api/membership-requests']);
const MISSION_OFFICIAL_CATEGORIES=Object.freeze(['mission-notice','mission-schedule']);
// Per-site access tiers. Only sites listed here change behaviour; every other board keeps its own rules.
//   guest   : not logged in  -> site pages only, no board/schedule details
//   account : any EKODI login ("홈페이지 회원") -> may read details
//   member  : active board membership ("선교회 등록회원") -> may also write
//   manager : owner/admin/moderator -> official notices/schedules, member approvals
export const SITE_ACCESS_TIERS=Object.freeze({
  // Owner decision 2026-12-01: any logged-in account may write board posts, comments and
  // Saturday replies; recurring Saturday attendance stays with registered members.
  ekodimission:Object.freeze({readRequiresLogin:true,writeRequiresMember:true,memberApplications:true,
    accountWrites:Object.freeze(['post','comment','saturday-reply'])}),
});
export const siteAccessPolicy=siteId=>SITE_ACCESS_TIERS[siteId]||null;
export function accessTier(who){
  if(!who?.authenticated)return 'guest';
  if(who.manage)return 'manager';
  if(who.boardMember)return 'member';
  return 'account';
}
const MEMBER_GATE_PUBLIC_PATHS=new Set(['/api/health','/api/config','/api/me','/api/saturday/history']);
const isMutation=method=>['POST','PUT','PATCH','DELETE'].includes(method);
const ALL_OFFICIAL_CATEGORY_IDS=new Set(['mission-notice','mission-schedule','notice','schedule','assembly']);
const isMissionOfficialCategory=(instance,categoryId)=>instance.site_id==='ekodimission'&&MISSION_OFFICIAL_CATEGORIES.includes(categoryId);
const isChurchOfficialCategory=(instance,categoryId)=>churchOfficialCategoryRequiresManager(instance.site_id,categoryId);
const isPublicOfficialCategory=(instance,categoryId)=>isMissionOfficialCategory(instance,categoryId)||isChurchOfficialCategory(instance,categoryId);
const PATH_TENANT_ALIASES=Object.freeze({
  ekodimission:'ekodimission',
  ekodichurch:'ekodichurch',
  cheonggye:'cheonggye-local',
  cgma:'cheonggye',
  community:'community',
  seonammedi:'seonammedi',
});
const INTERNAL_BOARD_SERVICE_HOST='board.internal.ekodi';
const CUSTOM_HOST_SITE=Object.freeze({
  'seonammedi.kr':'seonammedi',
  'www.seonammedi.kr':'seonammedi',
  'xn--3e0b8b58jw4co4mnpll3k.kr':'seonammedi',
  'www.xn--3e0b8b58jw4co4mnpll3k.kr':'seonammedi',
  'cgma.or.kr':'cgma',
  'www.cgma.or.kr':'cgma',
});

function safeSiteId(value){
  const id=lower(value).replace(/[^a-z0-9-]/g,'-').replace(/^-+|-+$/g,'');
  return id.slice(0,80);
}
function boardId(siteId){return `site:${safeSiteId(siteId)}:main`;}
function tenantSlugFor(siteId){return PATH_TENANT_ALIASES[safeSiteId(siteId)]||safeSiteId(siteId);}

export function resolveSiteBoardRoute(input){
  const url=input instanceof URL?input:new URL(String(input));
  const host=lower(url.hostname);
  const custom=CUSTOM_HOST_SITE[host];
  if(custom&&(url.pathname==='/board'||url.pathname.startsWith('/board/'))){
    return Object.freeze({siteId:custom,tenantSlug:tenantSlugFor(custom),basePath:'/board',subPath:url.pathname.slice('/board'.length)||'/'});
  }
  if(host==='ekodi.kr'||host===INTERNAL_BOARD_SERVICE_HOST){
    const match=url.pathname.match(/^\/([a-z0-9-]+)\/board(?:\/(.*))?\/?$/i);
    if(match){
      const publicSlug=safeSiteId(match[1]);
      // The short Mission URL must resolve the existing board, not create a new tenant.
      const siteId=publicSlug==='mission'?'ekodimission':publicSlug==='church'&&isChristmasMessagePath('/'+(match[2]||''))?'ekodichurch':publicSlug;
      const rest=match[2]?'/'+match[2]:'/';
      return Object.freeze({siteId,tenantSlug:tenantSlugFor(siteId),basePath:`/${publicSlug}/board`,subPath:rest});
    }
  }
  return null;
}

async function dynamicDomainRoute(request,env){
  const url=new URL(request.url);
  if(url.pathname!=='/board'&&!url.pathname.startsWith('/board/'))return null;
  if(!env?.DB?.prepare)return null;
  const host=lower(url.hostname).replace(/^www\./,'');
  const row=await env.DB.prepare(`SELECT slug,domain,status FROM customer_tenants
    WHERE status='active' AND (lower(domain)=? OR lower(domain)=? OR lower(domain)=?) LIMIT 1`)
    .bind(host,`www.${host}`,`https://${host}`).first().catch(()=>null);
  if(!row?.slug)return null;
  const siteId=safeSiteId(row.slug);
  return Object.freeze({siteId,tenantSlug:siteId,basePath:'/board',subPath:url.pathname.slice('/board'.length)||'/'});
}

// Schema DDL and the weekly Saturday rows are idempotent, so one successful run per
// D1 binding per isolate is enough. Re-running them on every read made the logged-in
// Saturday GET exceed the 9 s client timeout ("signal timed out", 2026-12-11).
const SCHEMA_READY=new WeakSet();
async function ensureSchema(env){
  if(!env?.DB?.prepare)throw new Error('board_db_unavailable');
  if(SCHEMA_READY.has(env.DB))return;
  await ensureSchemaBatch(env);
  SCHEMA_READY.add(env.DB);
}
async function ensureSchemaBatch(env){
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_instances (
      board_id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL UNIQUE,
      tenant_slug TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      visibility TEXT NOT NULL DEFAULT 'public',
      allow_anonymous_write INTEGER NOT NULL DEFAULT 0,
      comments_enabled INTEGER NOT NULL DEFAULT 1,
      config_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id TEXT NOT NULL,
      author_person_id TEXT NOT NULL DEFAULT '',
      author_email TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ekodi_board_posts_board_created ON ekodi_board_posts(board_id,status,created_at DESC,id DESC)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id TEXT NOT NULL,
      post_id INTEGER NOT NULL,
      author_person_id TEXT NOT NULL DEFAULT '',
      author_email TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ekodi_board_comments_post ON ekodi_board_comments(board_id,post_id,status,created_at,id)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id TEXT NOT NULL,
      actor_person_id TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      detail_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_memberships (
      board_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(board_id,person_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_display_names (
      board_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(board_id,person_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_prayer_answers (
      board_id TEXT NOT NULL,
      post_id INTEGER NOT NULL,
      answered_by TEXT NOT NULL DEFAULT '',
      answered_at TEXT NOT NULL,
      PRIMARY KEY(board_id,post_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_member_requests (
      board_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      display_name TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      decided_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(board_id,person_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_categories (
      board_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(board_id,category_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_post_categories (
      board_id TEXT NOT NULL,
      post_id INTEGER NOT NULL,
      category_id TEXT NOT NULL,
      PRIMARY KEY(board_id,post_id,category_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id TEXT NOT NULL,
      post_id INTEGER NOT NULL,
      uploader_person_id TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_ekodi_board_attachments_post ON ekodi_board_attachments(board_id,post_id,status,id)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_mission_saturday_events (
      board_id TEXT NOT NULL,
      meeting_date TEXT NOT NULL,
      starts_at TEXT NOT NULL DEFAULT '11:00',
      venue TEXT NOT NULL DEFAULT '에코디교회',
      title TEXT NOT NULL DEFAULT '토요 성경토론과 함께하는 식사',
      status TEXT NOT NULL DEFAULT 'scheduled',
      created_at TEXT NOT NULL,
      PRIMARY KEY(board_id,meeting_date)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_mission_saturday_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      board_id TEXT NOT NULL,
      meeting_date TEXT NOT NULL,
      author_person_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      body TEXT NOT NULL,
      attendance TEXT NOT NULL DEFAULT 'join',
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(board_id,meeting_date,author_person_id)
    )`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_mission_saturday_replies_date ON ekodi_mission_saturday_replies(board_id,meeting_date,status,id)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_mission_recurring_participation (
      board_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(board_id,person_id)
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_mission_saturday_private_rsvp (
      board_id TEXT NOT NULL,
      meeting_date TEXT NOT NULL,
      person_id TEXT NOT NULL,
      attendance TEXT NOT NULL CHECK(attendance IN ('join','cancel','maybe')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(board_id,meeting_date,person_id)
    )`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_mission_private_rsvp_date ON ekodi_mission_saturday_private_rsvp(board_id,meeting_date,attendance)'),
  ]);
}

async function ensureInstance(env,route){
  await ensureSchema(env);
  const id=boardId(route.siteId),stamp=now();
  await env.DB.prepare(`INSERT OR IGNORE INTO ekodi_board_instances
    (board_id,site_id,tenant_slug,status,visibility,allow_anonymous_write,comments_enabled,config_json,created_at,updated_at)
    VALUES (?,?,?,'active','public',0,1,'{}',?,?)`)
    .bind(id,route.siteId,route.tenantSlug,stamp,stamp).run();
  return env.DB.prepare('SELECT * FROM ekodi_board_instances WHERE board_id=? LIMIT 1').bind(id).first();
}

// The independent board accepts an EKODI administrator only after the internal
// CONTROL_API validates the real bearer session. A claimed email or header never
// grants permissions. Exception (owner decision 2026-11-29): the platform
// super administrators hold every permission on every site board. Their status
// is proven server-side only — a verified CONTROL_API super_admin session, or a
// verified (email-confirmed) EKODI login whose email is an active super_admin
// in both admins and admin_google_accounts (same rule as seonammedi admin).
async function verifiedAdminPrincipal(request,env){
  if(!env?.CONTROL_API?.fetch)return null;
  const authorization=String(request.headers.get('authorization')||'');
  if(!/^Bearer [^\s]+$/.test(authorization)||authorization.length>8192)return null;
  const url=new URL(request.url);
  url.pathname='/api/session';
  url.search='';
  url.hash='';
  const response=await env.CONTROL_API.fetch(new Request(url.toString(),{
    method:'GET',headers:{authorization},redirect:'manual',
  })).catch(()=>null);
  if(!response?.ok)return null;
  const session=await response.json().catch(()=>null);
  if(session?.authenticated!==true||!['super_admin','admin'].includes(lower(session.role)))return null;
  const email=lower(session.email);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return null;
  const personId='admin:'+email;
  return Object.freeze({id:personId,email,subject:{key:personId},platformRole:lower(session.role)});
}

const PLATFORM_SUPER_ADMIN_SQL="SELECT a.role FROM admins a JOIN admin_google_accounts g ON lower(trim(g.email))=lower(trim(a.email)) WHERE lower(trim(a.email))=? AND a.role='super_admin' AND g.role='super_admin' AND g.status='active' LIMIT 1";
async function isPlatformSuperAdmin(env,principal){
  if(principal?.platformRole==='super_admin')return true;
  const email=lower(principal?.email);
  if(!email||!env?.DB?.prepare)return false;
  const row=await env.DB.prepare(PLATFORM_SUPER_ADMIN_SQL).bind(email).first().catch(()=>null);
  return lower(row?.role)==='super_admin';
}

async function actor(request,env,instance){
  const principal=await verifiedAdminPrincipal(request,env)
    || await principalFromSupabaseRequest(request).catch(()=>null);
  if(!principal?.id)return Object.freeze({authenticated:false,personId:'',email:'',role:'anonymous',boardMember:false,manage:false});
  const personId=clean(principal.subject?.key||principal.id,160);
  const email=lower(principal.email);
  const membership=await env.DB.prepare(`SELECT role,status FROM ekodi_board_memberships
    WHERE board_id=? AND person_id=? LIMIT 1`).bind(instance.board_id,personId).first().catch(()=>null);
  const boardMember=membership?.status==='active';
  if(await isPlatformSuperAdmin(env,principal)){
    return Object.freeze({authenticated:true,personId,email,role:'owner',boardMember:true,manage:true,platformSuperAdmin:true});
  }
  const role=boardMember?(lower(membership.role)||'member'):'member';
  const manage=boardMember&&BOARD_MANAGE_ROLES.has(role);
  return Object.freeze({authenticated:true,personId,email,role,boardMember,manage});
}

async function verifySuperAdminReauth(request,env,instance,scope){
  if(!env?.CONTROL_API?.fetch)return {ok:false,status:503,error:'reauth_service_unavailable'};
  const proof=String(request.headers.get('x-ekodi-reauth-proof')||'').trim();
  if(!proof)return {ok:false,status:401,error:'super_admin_reauthentication_required'};
  const url=new URL(request.url);url.pathname='/api/reauth/verify';url.search='';url.hash='';
  const response=await env.CONTROL_API.fetch(new Request(url.toString(),{
    method:'POST',
    headers:{'content-type':'application/json','x-ekodi-reauth-proof':proof},
    body:JSON.stringify({scope,resource:instance.board_id}),
  }));
  const data=await response.json().catch(()=>null);
  return response.ok&&data?.verified===true?{ok:true,data}:{ok:false,status:response.status||403,error:data?.error||'reauth_failed'};
}

async function snapshotBoard(env,instance,who,reason){
  const [posts,comments,memberships,categories,postCategories,attachments]=await Promise.all([
    env.DB.prepare('SELECT * FROM ekodi_board_posts WHERE board_id=? ORDER BY id').bind(instance.board_id).all(),
    env.DB.prepare('SELECT * FROM ekodi_board_comments WHERE board_id=? ORDER BY id').bind(instance.board_id).all(),
    env.DB.prepare('SELECT * FROM ekodi_board_memberships WHERE board_id=? ORDER BY person_id').bind(instance.board_id).all(),
    env.DB.prepare('SELECT * FROM ekodi_board_categories WHERE board_id=? ORDER BY sort_order,name').bind(instance.board_id).all(),
    env.DB.prepare('SELECT * FROM ekodi_board_post_categories WHERE board_id=? ORDER BY post_id,category_id').bind(instance.board_id).all(),
    env.DB.prepare('SELECT * FROM ekodi_board_attachments WHERE board_id=? ORDER BY id').bind(instance.board_id).all(),
  ]);
  const snapshot={schemaVersion:2,board:{...instance},posts:posts.results||[],comments:comments.results||[],memberships:memberships.results||[],categories:categories.results||[],postCategories:postCategories.results||[],attachments:attachments.results||[]};
  const result=await env.DB.prepare(`INSERT INTO ekodi_board_snapshots
    (board_id,reason,snapshot_json,created_by,created_at) VALUES (?,?,?,?,?)`)
    .bind(instance.board_id,reason,JSON.stringify(snapshot),who?.personId||'',now()).run();
  return Number(result?.meta?.last_row_id||0);
}

async function audit(env,instance,who,action,targetType='',targetId='',detail={}){
  await env.DB.prepare(`INSERT INTO ekodi_board_audit
    (board_id,actor_person_id,action,target_type,target_id,detail_json,created_at) VALUES (?,?,?,?,?,?,?)`)
    .bind(instance.board_id,who?.personId||'',action,targetType,String(targetId||''),JSON.stringify(detail||{}),now()).run().catch(()=>null);
}

// Adds answered/answeredAt to prayer posts. Called only for registered church members.
async function withPrayerAnswers(env,instance,items){
  const ids=items.filter(item=>item.categoryId==='prayer').map(item=>Number(item.id)).filter(Boolean);
  if(!ids.length)return items;
  const rows=await env.DB.prepare(`SELECT post_id,answered_at FROM ekodi_board_prayer_answers WHERE board_id=? AND post_id IN (${ids.map(()=>'?').join(',')})`).bind(instance.board_id,...ids).all();
  const answered=new Map((rows.results||[]).map(r=>[Number(r.post_id),r.answered_at]));
  return items.map(item=>item.categoryId==='prayer'?{...item,answered:answered.has(Number(item.id)),answeredAt:answered.get(Number(item.id))||null}:item);
}
function publicPost(row){return {id:Number(row.id),title:row.title,body:row.body,categoryId:row.category_id||null,createdAt:row.created_at,updatedAt:row.updated_at};}
function publicComment(row){return {id:Number(row.id),postId:Number(row.post_id),body:row.body,createdAt:row.created_at,updatedAt:row.updated_at};}
function publicAttachment(row){return {id:Number(row.id),postId:Number(row.post_id),name:row.name,url:row.url,mimeType:row.mime_type||'',sizeBytes:Number(row.size_bytes||0),createdAt:row.created_at,updatedAt:row.updated_at};}
function safeCategoryId(value){return lower(value).replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);}
function safeAttachmentUrl(value){try{const url=new URL(clean(value,2000));return url.protocol==='https:'?url.toString():''}catch{return''}}
const boardJson=(instance,data,status=200)=>json(data,status,{'x-ekodi-board-id':instance.board_id,'x-ekodi-board-independent':'true'});
async function parseBody(request){try{return await request.json()}catch{return null}}

async function listPosts(env,instance,categoryId=''){
  // An official category from another tenant must never fall back to that
  // board's unrelated public posts, even after this board acquires news.
  if(ALL_OFFICIAL_CATEGORY_IDS.has(categoryId)&&!isPublicOfficialCategory(instance,categoryId))return [];
  // Callers gate member-only categories (prayer) before asking for them.
  const selected=isPublicOfficialCategory(instance,categoryId)||churchMemberOnlyCategory(instance.site_id,categoryId)?categoryId:'';
  const rows=selected
    ?await env.DB.prepare(`SELECT p.id,p.title,p.body,p.created_at,p.updated_at,pc.category_id
      FROM ekodi_board_posts p JOIN ekodi_board_post_categories pc
        ON pc.board_id=p.board_id AND pc.post_id=p.id
      WHERE p.board_id=? AND p.status='published' AND pc.category_id=?
      ORDER BY p.created_at DESC,p.id DESC LIMIT 100`).bind(instance.board_id,selected).all()
    :await env.DB.prepare(`SELECT p.id,p.title,p.body,p.created_at,p.updated_at,
      (SELECT pc.category_id FROM ekodi_board_post_categories pc WHERE pc.board_id=p.board_id AND pc.post_id=p.id ORDER BY pc.category_id LIMIT 1) AS category_id
      FROM ekodi_board_posts p WHERE p.board_id=? AND p.status='published' ORDER BY p.created_at DESC,p.id DESC LIMIT 100`).bind(instance.board_id).all();
  return (rows.results||[]).map(publicPost);
}
async function readPost(env,instance,id){
  const post=await env.DB.prepare(`SELECT p.*,
      (SELECT pc.category_id FROM ekodi_board_post_categories pc WHERE pc.board_id=p.board_id AND pc.post_id=p.id ORDER BY pc.category_id LIMIT 1) AS category_id
    FROM ekodi_board_posts p WHERE p.board_id=? AND p.id=? AND p.status='published' LIMIT 1`).bind(instance.board_id,id).first();
  if(!post)return null;
  const comments=await env.DB.prepare(`SELECT id,post_id,body,created_at,updated_at FROM ekodi_board_comments
    WHERE board_id=? AND post_id=? AND status='published' ORDER BY created_at,id`).bind(instance.board_id,id).all();
  return {...publicPost(post),comments:(comments.results||[]).map(publicComment)};
}

function htmlEscape(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}

/**
 * Church/Mission independent board routes keep their own CRUD and tenant
 * isolation, while sharing the public site's identity, navigation and footer.
 * No redirects or data migrations are needed.
 */
export function boardIdentityShell(route,html){
  if(!['ekodichurch','ekodimission'].includes(route?.siteId))return html;
  const church=route.siteId==='ekodichurch';
  const root=church?'/ekodichurch/':'/ekodimission';
  const head=church
    ? '<link rel="stylesheet" href="/ekodichurch/styles.css"><link rel="stylesheet" href="/ekodichurch/church-refresh.css"><link rel="stylesheet" href="/ekodichurch/responsive.css"><link rel="stylesheet" href="/ekodichurch/church-footer.css"><link rel="stylesheet" href="/ekodichurch/church-public-updates.css"><link rel="stylesheet" href="/ekodichurch/church-compact-navigation.css"><link rel="stylesheet" href="/ekodichurch/church-account-header.css"><link rel="stylesheet" href="/ekodichurch/church-site-shell.css">'
    : '<link rel="stylesheet" href="/ekodimission/assets/site.css"><link rel="stylesheet" href="/ekodimission/assets/shell.css">';
  const header=church
    ? '<header class="site-header" id="top"><a class="brand" href="/ekodichurch/" aria-label="에코디교회 홈"><span class="brand-mark" aria-hidden="true">E</span><span><strong>에코디교회</strong><small>EKODI CHURCH</small></span></a><button class="menu-button" type="button" aria-expanded="false" aria-controls="main-nav" aria-label="메뉴 열기"><span></span><span></span></button><nav id="main-nav" aria-label="주요 메뉴"><a href="/ekodichurch/history">연혁</a><a href="/ekodichurch/notices/">공지</a><a href="/ekodichurch/devotion/">묵상</a><a href="/ekodichurch/#worship">예배</a><a href="/ekodichurch/schedule/">일정</a><a href="/ekodichurch/#together">동행</a></nav></header>'
    : '<header class="mission-site-header" id="top"><a class="mission-brand" href="/ekodimission"><span class="mission-brand-mark" aria-hidden="true">E</span><span><strong>에코디선교회</strong><small>EKODI MISSION</small></span></a><nav data-mission-nav aria-label="주요 메뉴"><a href="/ekodimission">홈</a><a href="/ekodimission#notices">공지</a><a href="/ekodimission#schedule">일정</a><a href="/ekodimission/activities">활동</a></nav></header>';
  const footer=church
    ? '<footer class="site-footer church-footer" data-ekodi-service-footer><div class="church-footer-inner"><strong class="church-footer-brand">EKODI CHURCH</strong><div class="church-footer-info" aria-label="에코디교회 운영 정보"><span class="church-footer-identity">에코디교회 정찬균</span><span>전남광주통합특별시 무안군 청계면 백련동1길 17-4, 1층</span><span>고유번호 307-82-82097</span><a href="mailto:ekodichurch@gmail.com">ekodichurch@gmail.com</a></div><nav class="church-footer-legal" aria-label="법적 고지"><a href="/privacy">개인정보처리방침</a><a href="/terms">이용약관</a><a href="mailto:ekodibiz@gmail.com">문의</a></nav><div class="church-footer-bottom"><span>© 2026 EKODI CHURCH</span><a href="#top">맨 위로 ↑</a></div></div></footer>'
    : '<footer class="site-footer" data-ekodi-service-footer><div><strong>에코디선교회</strong><p>말씀대로 살아내고, 곁을 내어주며, 사람과 공동체를 살려내는 선교.</p></div><p class="footnote">EKODI MISSION · ekodi.kr/ekodimission</p></footer>';
  const scripts=church
    ? '<script src="/ekodichurch/devotion/devotion-page.js" defer></script><script src="/ekodichurch/church-shell.js?v=20261122" defer></script><script src="/ekodichurch/church-account-header.js" defer></script>'
    : '<script src="/ekodimission/assets/shell.js" defer></script>';
  const styles='<style>body.ekodi-board-shell{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#f8f7f1;color:#173b2c}main.ekodi-board-content{box-sizing:border-box;flex:1 0 auto;width:min(920px,calc(100% - 32px));margin:0 auto;padding:clamp(24px,4vw,48px) 0 80px}main.ekodi-board-content .ekodi-board-heading{padding-bottom:16px;border-bottom:1px solid #d9e1d7;margin-bottom:14px}main.ekodi-board-content h1{font-size:clamp(24px,4vw,34px);line-height:1.25;color:#183f30;margin:0 0 9px}main.ekodi-board-content article{padding:18px 4px;border-bottom:1px solid #e0e8df}main.ekodi-board-content article h2{font-size:clamp(16px,2.5vw,19px);margin:0 0 7px;overflow-wrap:anywhere}main.ekodi-board-content a{color:#1e5840}main.ekodi-board-content p{overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.7}main.ekodi-board-content time{display:block;font-size:12px;color:#64776c}main.ekodi-board-content .empty{padding:24px 0;color:#68756b}body.ekodi-board-shell .site-footer{flex-shrink:0}body.ekodi-board-shell .site-header{z-index:60}body.ekodi-board-shell .mission-site-header{position:sticky;top:0;z-index:60}body.ekodi-board-shell main .ekodi-board-heading>a{font-size:13px}main.ekodi-board-content article>p:empty{display:none}@media(max-width:480px){main.ekodi-board-content{width:calc(100% - 24px);padding:22px 0 48px}}</style>';
  // 교회 게시판은 다른 교회 페이지와 같은 머리글 스타일을 쓰고, 머리글·본문·바닥글 폭도 같다(2026-12-30 소유자 지시).
  const churchWidth=church?'<style>body.ekodi-board-shell{--board-gutter:18px}main.ekodi-board-content{width:min(1120px,calc(100% - 2*var(--board-gutter)))}body.ekodi-board-shell footer.site-footer.church-footer{padding-inline:var(--board-gutter)!important}@media(max-width:1023px){body.ekodi-board-shell{--board-gutter:14px}main.ekodi-board-content{width:calc(100% - 2*var(--board-gutter))}}</style>':'';
  // Keep the existing board data/read APIs; only augment the rendered HTML.
  const content=String(html).replace('<main><header>','<main class="ekodi-board-content"><div class="ekodi-board-heading">')
    .replace('</header>','</div>').replace('<main>','<main class="ekodi-board-content">');
  return content.replace('</head>',head+styles+churchWidth+'</head>')
    .replace('<body>','<body class="ekodi-board-shell" data-ekodi-footer-mode="service">'+header)
    .replace('</body>',footer+scripts+'</body>');
}

// 교회 일정 글은 본문을 {"date","time","venue","description"} JSON 으로 저장한다. 게시판 화면에는 사람이 읽는 문장으로 보인다.
export function boardReadableBody(post){
  const raw=String(post?.body||'');
  if(!raw.trimStart().startsWith('{'))return raw;
  let data;try{data=JSON.parse(raw);}catch{return raw;}
  if(!data||typeof data!=='object'||!/^\d{4}-\d{2}-\d{2}$/.test(data.date||''))return raw;
  const at=new Date(data.date+'T00:00:00Z');
  if(Number.isNaN(at.getTime()))return raw;
  const [y,m,d]=data.date.split('-').map(Number),text=value=>typeof value==='string'?value.trim():'';
  const lines=[`일시 ${y}년 ${m}월 ${d}일(${'일월화수목금토'[at.getUTCDay()]})${text(data.time)?' '+text(data.time):''}`];
  if(text(data.venue))lines.push('장소 '+text(data.venue));
  if(text(data.description))lines.push(text(data.description));
  return lines.join('\n');
}
export function page(route,posts,categoryId=''){
  const official=['notice','schedule','mission-notice','mission-schedule'].includes(categoryId);
  const items=posts.length?posts.map(post=>`<article><a href="${route.basePath}/post/${post.id}"><h2>${htmlEscape(post.title)}</h2></a>${official||post.categoryId==='assembly'?'':!post.body?'':`<p>${htmlEscape(boardReadableBody(post).slice(0,220))}</p>`}<time>${htmlEscape(String(post.createdAt||'').slice(0,10))}</time></article>`).join(''):'<p class="empty">등록된 글이 없습니다.</p>';
  return new Response(boardIdentityShell(route,`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${({notice:'공지',schedule:'일정','mission-notice':'공지사항','mission-schedule':'주요일정'})[categoryId]||'게시판'}</title><style>body{margin:0;background:#fff;color:#111;font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif}main{width:min(920px,calc(100% - 28px));margin:0 auto;padding:18px 0}header{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:12px 0}h1{font-size:22px;margin:0}article{padding:15px 0;border-bottom:1px solid #e6e6e6}h2{font-size:18px;margin:0 0 7px}a{color:#111;text-decoration:none}p{white-space:pre-wrap;line-height:1.5;margin:0 0 7px}time{font-size:12px;color:#666}.empty{padding:30px 0}</style></head><body><main><header><h1>${({notice:'공지',schedule:'일정','mission-notice':'공지사항','mission-schedule':'주요일정'})[categoryId]||'게시판'}</h1>${categoryId?`<p><a href="${route.siteId==='ekodichurch'?'/ekodichurch':'/ekodimission'}">${route.siteId==='ekodichurch'?'에코디교회':'에코디선교회'} 홈으로</a></p>`:''}</header>${items}</main></body></html>`),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-ekodi-board-id':boardId(route.siteId),'x-ekodi-board-independent':'true'}});
}
export function loginRequiredPage(route){
  const login='https://ekodi.kr/auth/?site=church&return_to='+encodeURIComponent('https://ekodi.kr'+route.basePath);
  return new Response(boardIdentityShell(route,`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>로그인이 필요합니다</title></head><body><main><p><a href="${route.basePath}">← 게시판</a></p><h1>로그인이 필요합니다</h1><p>에코디교회 소식의 자세한 내용은 로그인한 뒤 볼 수 있습니다.</p><p><a href="${htmlEscape(login)}">로그인하기</a></p></main></body></html>`),{status:401,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
}
export function postPage(route,post){
  if(!post)return new Response('Not Found',{status:404});
  const comments=post.comments.map(c=>`<li>${htmlEscape(c.body)} <small>${htmlEscape(c.createdAt)}</small></li>`).join('');
  return new Response(boardIdentityShell(route,`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${htmlEscape(post.title)}</title></head><body><main><p><a href="${route.basePath}">← 게시판</a></p><h1>${htmlEscape(post.title)}</h1><p style="white-space:pre-wrap">${htmlEscape(boardReadableBody(post))}</p><hr><ul>${comments}</ul></main></body></html>`),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-ekodi-board-id':boardId(route.siteId),'x-ekodi-board-independent':'true'}});
}


export const MISSION_SATURDAY_STARTED='2024-02-03';
export function missionKstToday(at=new Date()){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at);
  const get=part=>parts.find(item=>item.type===part)?.value||'';
  return [get('year'),get('month'),get('day')].join('-');
}
export function missionSaturdayFor(today){
  const start=new Date(today+'T00:00:00Z');
  const days=(6-start.getUTCDay()+7)%7;
  start.setUTCDate(start.getUTCDate()+days);
  return start.toISOString().slice(0,10);
}
function missionSaturdayFollowing(date,weeks){
  const start=new Date(date+'T00:00:00Z');
  start.setUTCDate(start.getUTCDate()+7*weeks);
  return start.toISOString().slice(0,10);
}

export function missionSaturdayLastPast(nextSaturday){
  return missionSaturdayFollowing(nextSaturday,-1);
}
export const MISSION_COAL_SATURDAY=Object.freeze({date:'2026-12-05',time:'09:20',venue:'에코디교회 집결 → 목포 서산초등학교 후문',title:'토요모임 · 제12회 사랑의 연탄 배달'});
async function missionEnsureWeeklyDates(env,boardId,today,nextSaturday){
  // One read decides whether any write is needed; most reads then skip all five writes.
  const until=missionSaturdayFollowing(nextSaturday,7);
  const DEF="venue='에코디교회' AND title='토요 성경토론과 함께하는 식사' AND status='scheduled'";
  const need=await env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM ekodi_mission_saturday_events WHERE board_id=? AND meeting_date=?) AS has_until,
    (SELECT COUNT(*) FROM ekodi_mission_saturday_events WHERE board_id=? AND meeting_date<? AND status='scheduled') AS stale,
    (SELECT COUNT(*) FROM ekodi_mission_saturday_events WHERE board_id=? AND (
       (meeting_date IN ('2026-11-07','2026-12-26') AND starts_at='11:00' AND ${DEF}) OR
       (meeting_date='2026-12-05' AND starts_at='11:00' AND ${DEF}) OR
       (meeting_date='2026-12-26' AND ${DEF}) OR
       (meeting_date>'2026-11-07' AND meeting_date<>'2026-12-26' AND meeting_date>=? AND starts_at='17:00' AND ${DEF}))) AS fix`)
    .bind(boardId,until,boardId,today,boardId,today).first().catch(()=>null);
  if(need&&Number(need.has_until)>0&&Number(need.stale)===0&&Number(need.fix)===0)return;
  await missionEnsureWeeklyDatesOnce(env,boardId,today,nextSaturday);
}
async function missionEnsureWeeklyDatesOnce(env,boardId,today,nextSaturday){
  // A single, idempotent D1 statement registers every Saturday since 2024-02-03.
  // INSERT OR IGNORE preserves operator changes (cancelled/rescheduled) and prior replies.
  // Read-time synthesis needs no fixed cron; the window rolls indefinitely.
  const until=missionSaturdayFollowing(nextSaturday,7);
  await env.DB.prepare(`WITH RECURSIVE weekly(meeting_date) AS (
    SELECT ?
    UNION ALL
    SELECT date(meeting_date,'+7 days') FROM weekly WHERE meeting_date < ?
  )
  INSERT OR IGNORE INTO ekodi_mission_saturday_events
   (board_id,meeting_date,starts_at,venue,title,status,created_at)
  SELECT ?,meeting_date,CASE WHEN meeting_date IN ('2026-11-07','2026-12-26') THEN '17:00' ELSE '11:00' END,'에코디교회','토요 성경토론과 함께하는 식사',
    CASE WHEN meeting_date < ? THEN 'completed' ELSE 'scheduled' END,?
  FROM weekly WHERE meeting_date <= ?`)
    .bind(MISSION_SATURDAY_STARTED,until,boardId,today,now(),until).run();
  // 2026-11-07 and 2026-12-26 (owner instruction 2026-12-23) are one-day 17:00
  // exceptions. Every other Saturday defaults
  // to 11:00 KST. Preserve an older exception row without rewriting history.
  await env.DB.prepare(`UPDATE ekodi_mission_saturday_events SET starts_at='17:00'
    WHERE board_id=? AND meeting_date IN ('2026-11-07','2026-12-26') AND starts_at='11:00'
      AND venue='에코디교회' AND title='토요 성경토론과 함께하는 식사'
      AND status='scheduled'`)
    .bind(boardId).run();
  // 2026-12-05 is a one-day joint Saturday: the 12th coal-delivery volunteer
  // service: gather 09:20 at EKODI Church, move to Mokpo for the 10:00 delivery,
  // then shared meal and devotion meeting. Only an
  // untouched default row is converted, so operator edits are never overwritten.
  await env.DB.prepare(`UPDATE ekodi_mission_saturday_events SET starts_at='09:20',venue=?,title=?
    WHERE board_id=? AND meeting_date='2026-12-05' AND starts_at='11:00'
      AND venue='에코디교회' AND title='토요 성경토론과 함께하는 식사'
      AND status='scheduled'`)
    .bind(MISSION_COAL_SATURDAY.venue,MISSION_COAL_SATURDAY.title,boardId).run();
  // 2026-12-26 is the Christmas/year-end Saturday (#13091). Only an untouched default
  // row is converted; edits made on the event admin screen are never overwritten.
  await env.DB.prepare(`UPDATE ekodi_mission_saturday_events SET starts_at='17:00',venue=?,title=?
    WHERE board_id=? AND meeting_date='2026-12-26' AND venue='에코디교회'
      AND title='토요 성경토론과 함께하는 식사' AND status='scheduled'`)
    .bind(MISSION_YEAREND_SATURDAY.venue,MISSION_YEAREND_SATURDAY.title,boardId).run();
  // Roll back the earlier mistaken weekly-17:00 auto-conversion, bounded to
  // upcoming scheduled rows with the unchanged default event metadata.
  // Explicitly customized venue, title, time and cancelled/history stay intact.
  await env.DB.prepare(`UPDATE ekodi_mission_saturday_events SET starts_at='11:00'
    WHERE board_id=? AND meeting_date>'2026-11-07' AND meeting_date<>'2026-12-26' AND meeting_date>=?
      AND starts_at='17:00' AND status='scheduled' AND venue='에코디교회'
      AND title='토요 성경토론과 함께하는 식사'`)
    .bind(boardId,today).run();
  // A completed calendar day is archived after 00:00 Asia/Seoul.
  // Preserve cancelled/modified statuses; only scheduled dates roll to completed.
  await env.DB.prepare(`UPDATE ekodi_mission_saturday_events
    SET status='completed' WHERE board_id=? AND meeting_date<? AND status='scheduled'`)
    .bind(boardId,today).run();
}
async function missionSaturdayHistory(request,env,instance,method){
  if(method!=='GET')return boardJson(instance,{error:'method_not_allowed'},405);
  const today=missionKstToday(),next=missionSaturdayFor(today);
  await missionEnsureWeeklyDates(env,instance.board_id,today,next);
  const url=new URL(request.url),params=url.searchParams;
  const year=params.get('year')||'all',month=params.get('month')||'all',cursor=params.get('cursor')||'';
  const currentYear=Number(today.slice(0,4));
  if(year!=='all'&&(!/^\d{4}$/.test(year)||Number(year)<2024||Number(year)>currentYear))return boardJson(instance,{error:'invalid_year'},400);
  if(month!=='all'&&!/^(0[1-9]|1[012])$/.test(month))return boardJson(instance,{error:'invalid_month'},400);
  if(cursor&&(!/^\d{4}-\d{2}-\d{2}$/.test(cursor)||cursor<MISSION_SATURDAY_STARTED||cursor>next))return boardJson(instance,{error:'invalid_cursor'},400);
  // special=1: 정기 모임이 아닌 특별 모임만(선교회 연혁이 읽는다).
  const special=params.get('special')==='1';
  const requested=Number(params.get('limit')||12);
  const limit=Number.isFinite(requested)?Math.max(1,Math.min(24,Math.trunc(requested))):12;
  const rows=await env.DB.prepare(`SELECT meeting_date,starts_at,venue,title,status
    FROM ekodi_mission_saturday_events
    WHERE board_id=? AND meeting_date>=? AND meeting_date<?
      AND (?='all' OR substr(meeting_date,1,4)=?)
      AND (?='all' OR substr(meeting_date,6,2)=?)
      AND meeting_date<?
      AND (?=0 OR title<>'토요 성경토론과 함께하는 식사')
    ORDER BY meeting_date DESC LIMIT ?`)
    .bind(instance.board_id,MISSION_SATURDAY_STARTED,next,year,year,month,month,cursor||next,special?1:0,limit+1).all();
  const results=rows.results||[],hasMore=results.length>limit,visible=results.slice(0,limit);
  const years=Array.from({length:currentYear-2024+1},(_,i)=>String(currentYear-i));
  return boardJson(instance,{
    ok:true,startedOn:MISSION_SATURDAY_STARTED,nextMeetingDate:next,
    lastPastDate:missionSaturdayLastPast(next),years,year,month,...(special?{special:true}:{}),
    items:visible.map(row=>({date:row.meeting_date,time:row.starts_at,venue:row.venue,title:row.title,status:row.status})),
    nextCursor:hasMore?visible.at(-1)?.meeting_date:null,
  });
}

// Private, revocable intention only. It never creates attendance proof or points.
export function missionEffectiveRsvp(recurring,override,meetingStatus='scheduled'){
  if(meetingStatus!=='scheduled')return 'unavailable';
  if(['join','cancel','maybe'].includes(override))return override;
  return recurring?'join':'maybe';
}
async function missionSaturdayParticipation(request,env,instance,who,method){
  if(instance.status!=='active')return boardJson(instance,{error:'board_unavailable'},410);
  if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
  if(instance.visibility==='members'&&!who.boardMember)return boardJson(instance,{error:'board_membership_required'},403);
  if(!['GET','POST'].includes(method))return boardJson(instance,{error:'method_not_allowed'},405);
  const today=missionKstToday(),date=missionSaturdayFor(today);
  await missionEnsureWeeklyDates(env,instance.board_id,today,date);
  const meeting=await env.DB.prepare(`SELECT meeting_date,starts_at,venue,title,status
    FROM ekodi_mission_saturday_events WHERE board_id=? AND meeting_date=? LIMIT 1`)
    .bind(instance.board_id,date).first();
  if(!meeting)return boardJson(instance,{error:'meeting_unavailable'},503);
  if(method==='POST'){
    const origin=request.headers.get('origin');
    if(origin&&origin!==new URL(request.url).origin)return boardJson(instance,{error:'origin_not_allowed'},403);
    const size=Number(request.headers.get('content-length')||0);
    if(size>2048)return boardJson(instance,{error:'payload_too_large'},413);
    const body=await parseBody(request);
    if(!body||typeof body!=='object'||Array.isArray(body))return boardJson(instance,{error:'invalid_request'},400);
    const stamp=now();
    if(body.kind==='recurring'){
      if(typeof body.enabled!=='boolean')return boardJson(instance,{error:'explicit_choice_required'},400);
      await env.DB.prepare(`INSERT INTO ekodi_mission_recurring_participation
        (board_id,person_id,enabled,created_at,updated_at)
        VALUES (?,?,?,?,?) ON CONFLICT(board_id,person_id)
        DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at`)
        .bind(instance.board_id,who.personId,body.enabled?1:0,stamp,stamp).run();
      await audit(env,instance,who,body.enabled?'saturday.recurring.opt_in':'saturday.recurring.opt_out','recurring','saturday',{enabled:body.enabled});
    }else if(body.kind==='meeting'){
      if(body.meetingDate!==date)return boardJson(instance,{error:'meeting_date_changed',meetingDate:date},409);
      if(meeting.status!=='scheduled')return boardJson(instance,{error:'meeting_not_open'},409);
      if(!['join','cancel','maybe','default'].includes(body.attendance))return boardJson(instance,{error:'invalid_attendance'},400);
      if(body.attendance==='default'){
        await env.DB.prepare(`DELETE FROM ekodi_mission_saturday_private_rsvp
          WHERE board_id=? AND meeting_date=? AND person_id=?`)
          .bind(instance.board_id,date,who.personId).run();
      }else{
        await env.DB.prepare(`INSERT INTO ekodi_mission_saturday_private_rsvp
          (board_id,meeting_date,person_id,attendance,created_at,updated_at)
          VALUES (?,?,?,?,?,?) ON CONFLICT(board_id,meeting_date,person_id)
          DO UPDATE SET attendance=excluded.attendance,updated_at=excluded.updated_at`)
          .bind(instance.board_id,date,who.personId,body.attendance,stamp,stamp).run();
      }
      await audit(env,instance,who,'saturday.private_rsvp.update','saturday',date,{attendance:body.attendance});
    }else return boardJson(instance,{error:'invalid_action'},400);
  }
  const recurring=await env.DB.prepare(`SELECT enabled FROM ekodi_mission_recurring_participation
    WHERE board_id=? AND person_id=? LIMIT 1`).bind(instance.board_id,who.personId).first();
  const override=await env.DB.prepare(`SELECT attendance FROM ekodi_mission_saturday_private_rsvp
    WHERE board_id=? AND meeting_date=? AND person_id=? LIMIT 1`)
    .bind(instance.board_id,date,who.personId).first();
  const enabled=Number(recurring?.enabled||0)===1;
  // 명단에 쓸 이름이 없으면 본인에게 신청서를 한 번 적어 달라고 안내한다.
  const named=!enabled||Boolean(await displayNameOf(env,instance,who.personId)||(await env.DB.prepare(`SELECT 1 AS ok WHERE
    EXISTS(SELECT 1 FROM ekodi_mission_saturday_event_rsvps WHERE board_id=? AND person_id=?)
    OR EXISTS(SELECT 1 FROM ekodi_mission_saturday_replies WHERE board_id=? AND author_person_id=? AND status='published')`)
    .bind(instance.board_id,who.personId,instance.board_id,who.personId).first().catch(()=>null)));
  const response={
    ok:true,meeting:{date:meeting.meeting_date,time:meeting.starts_at,status:meeting.status},
    recurring:enabled,named,override:override?.attendance||null,
    planned:missionEffectiveRsvp(enabled,override?.attendance,meeting.status),
    actualAttendance:'not_verified',
    note:'참여 예정 정보이며 실제 출석이나 포인트 지급을 의미하지 않습니다.'
  };
  if(who.manage){
    const count=await env.DB.prepare(`SELECT COUNT(*) AS n FROM (
      SELECT person_id FROM ekodi_mission_recurring_participation
        WHERE board_id=? AND enabled=1
      UNION
      SELECT person_id FROM ekodi_mission_saturday_private_rsvp
        WHERE board_id=? AND meeting_date=? AND attendance='join'
    ) people LEFT JOIN ekodi_mission_saturday_private_rsvp override
      ON override.board_id=? AND override.meeting_date=? AND override.person_id=people.person_id
    WHERE COALESCE(override.attendance,'join')='join'`)
      .bind(instance.board_id,instance.board_id,date,instance.board_id,date).first();
    response.managerSummary={privatePlannedJoin:Number(count?.n||0)+await missionSaturdayGuestJoin(env,instance.board_id,date),verifiedAttendanceNotIncluded:true};
  }
  return boardJson(instance,response);
}

// Public read-only federation: each board owns its own posts and permissions.
// Only approved published schedule fields leave the board boundary.
export function parseEkodiPublicSchedule(row,today=missionKstToday()){
  if(!row||!['site:ekodichurch:main','site:ekodimission:main'].includes(row.board_id))return null;
  const source=row.board_id==='site:ekodichurch:main'?'ekodichurch':'ekodimission';
  const expected=source==='ekodichurch'?'schedule':'mission-schedule';
  if(row.category_id!==expected)return null;
  // Both boards retain their own write contract: Church's official editor stores
  // JSON, while Mission's official editor stores the two-line human-readable form.
  // Never return a whole body/description: only approved public schedule metadata.
  const raw=String(row.body||'');
  let date='',time='',venue='';
  if(raw.trimStart().startsWith('{')){
    try{
      const value=JSON.parse(raw);
      if(value&&typeof value==='object'&&!Array.isArray(value)){
        date=typeof value.date==='string'?value.date:'';
        time=typeof value.time==='string'?value.time:'';
        venue=typeof value.venue==='string'?value.venue.trim():'';
      }
    }catch{return null;}
  }else{
    const lines=raw.replace(/\r/g,'').split('\n');
    const when=lines[0]?.match(/^일정:\s*(\d{4}-\d{2}-\d{2})\s+([01]\d|2[0-3]):([0-5]\d)$/);
    const place=lines[1]?.match(/^장소:\s*(.{1,160})$/);
    if(!when||!place)return null;
    date=when[1];time=when[2]+':'+when[3];venue=place[1].trim();
  }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||
    !venue||venue.length>160||date<today)return null;
  const parsed=new Date(date+'T00:00:00Z');
  if(Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return null;
  const id=Number(row.id),title=clean(row.title,160);
  if(!Number.isSafeInteger(id)||id<=0||!title)return null;
  return {id,source,sourceLabel:source==='ekodichurch'?'에코디교회':'에코디선교회',
    date,time,venue,title,url:'/'+source+'/board/post/'+id,kind:'official-post'};
}
// 에코디교회 주일예배: 매주 일요일 11:00 에코디교회. 특정 주일의 장소 변경은 아래 날짜표에 둔다.
// 같은 날짜에 '주일'이 들어간 교회 공식 일정 게시글이 있으면 그 게시글이 우선한다.
export const CHURCH_SUNDAY_WORSHIP=Object.freeze({title:'주일예배',time:'11:00',venue:'에코디교회',weeks:4,
  venueOverrides:Object.freeze({'2026-11-08':'목포 평화광장'})});
// 교회 공식 단건 일정(관리자 일정 테이블이 준비되기 전까지 공개 주요일정에 직접 등록).
export const CHURCH_KEY_EVENTS=Object.freeze([
  Object.freeze({date:'2026-11-15',time:'12:30',title:'공동의회 (주일예배 후)',venue:'에코디교회'}),
]);
export function churchKeyEvents(today=missionKstToday(),events=CHURCH_KEY_EVENTS){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(today)))return [];
  return events.filter(e=>e.date>=today).map(e=>({id:0,source:'ekodichurch',sourceLabel:'에코디교회',date:e.date,time:e.time,
    venue:e.venue,title:e.title,url:'/ekodichurch/schedule/',kind:'church-key-event'}));
}
export function churchSundayWorshipEvents(today=missionKstToday(),config=CHURCH_SUNDAY_WORSHIP){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(today)))return [];
  const first=new Date(today+'T00:00:00Z');
  first.setUTCDate(first.getUTCDate()+(7-first.getUTCDay())%7);
  return Array.from({length:config.weeks},(_,week)=>{
    const day=new Date(first);day.setUTCDate(first.getUTCDate()+week*7);
    const date=day.toISOString().slice(0,10);
    return {id:0,source:'ekodichurch',sourceLabel:'에코디교회',date,time:config.time,
      venue:config.venueOverrides[date]||config.venue,title:config.title,
      url:'/ekodichurch/#worship',kind:'recurring-worship'};
  });
}
// 에코디 심야기도회: 매주 일~목 23:30, 에코디교회 및 온라인(교회·선교회 홈페이지 라이브). 다가오는 7일분을 공개 주요일정에 표시.
export const CHURCH_MIDNIGHT_PRAYER=Object.freeze({title:'에코디 심야기도회',time:'23:30',
  venue:'에코디교회 · 온라인(교회·선교회 홈페이지 라이브)',days:Object.freeze([0,1,2,3,4]),horizonDays:7});
export function churchMidnightPrayerEvents(today=missionKstToday(),config=CHURCH_MIDNIGHT_PRAYER){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(today)))return [];
  const out=[];
  for(let i=0;i<config.horizonDays;i++){
    const day=new Date(today+'T00:00:00Z');day.setUTCDate(day.getUTCDate()+i);
    if(!config.days.includes(day.getUTCDay()))continue;
    out.push({id:0,source:'ekodichurch',sourceLabel:'에코디교회',date:day.toISOString().slice(0,10),time:config.time,
      venue:config.venue,title:config.title,url:'/live/church/',kind:'recurring-prayer'});
  }
  return out;
}
// 관리자 '일정'(church.events)에 등록된 공개 가능 일정. 실패해도 주요일정 화면은 계속 보여준다.
export function churchAdminEventItems(rows){
  if(!Array.isArray(rows))return [];
  return rows.map(r=>{
    const date=String(r?.event_date||''),time=String(r?.event_time||'').slice(0,5)||'00:00',title=clean(r?.title,160);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!title)return null;
    return {id:0,source:'ekodichurch',sourceLabel:'에코디교회',date,time,venue:clean(r?.location,160)||'에코디교회',
      title,url:'/ekodichurch/schedule/',kind:'church-admin-event'};
  }).filter(Boolean);
}
async function readChurchAdminEvents(){
  try{
    const r=await fetch(`${CENTRAL_SUPABASE_URL}/rest/v1/rpc/church_public_events`,{method:'POST',
      headers:{apikey:CENTRAL_PUBLISHABLE_KEY,authorization:`Bearer ${CENTRAL_PUBLISHABLE_KEY}`,'content-type':'application/json'},
      body:JSON.stringify({p_church_slug:'ekodi-church',p_limit:30}),cache:'no-store',signal:AbortSignal.timeout(4000)});
    return r.ok?churchAdminEventItems(await r.json().catch(()=>[])):[];
  }catch{return [];}
}
async function readSharedPublicSchedules(env,instance,{includeMission=true}={}){
  const today=missionKstToday(),from=schedulePastStart(today),missionId=boardId('ekodimission'),churchId=boardId('ekodichurch');
  const sql=[
    'SELECT p.id,p.board_id,p.title,p.body,pc.category_id FROM ekodi_board_posts p',
    'JOIN ekodi_board_post_categories pc ON pc.board_id=p.board_id AND pc.post_id=p.id',
    'JOIN ekodi_board_instances b ON b.board_id=p.board_id',
    "WHERE p.status='published' AND b.status='active' AND b.visibility='public'",
    "AND ((p.board_id=? AND pc.category_id='mission-schedule') OR (p.board_id=? AND pc.category_id='schedule'))",
    'ORDER BY p.updated_at DESC,p.id DESC LIMIT 200'
  ].join(' ');
  const rows=await env.DB.prepare(sql).bind(missionId,churchId).all();
  let items=(rows.results||[]).map(row=>parseEkodiPublicSchedule(row,from)).filter(Boolean);
  await missionEnsureWeeklyDates(env,missionId,today,missionSaturdayFor(today));
  // 다가올 4회 + 달력에서 되돌아볼 지난 모임.
  const weekly=await env.DB.prepare(
    "SELECT meeting_date,starts_at,venue,title,status FROM ekodi_mission_saturday_events WHERE board_id=? AND meeting_date>=? AND status='scheduled' ORDER BY meeting_date LIMIT 4"
  ).bind(missionId,today).all();
  const held=await env.DB.prepare(
    "SELECT meeting_date,starts_at,venue,title,status FROM ekodi_mission_saturday_events WHERE board_id=? AND meeting_date>=? AND meeting_date<? AND status IN ('scheduled','completed') ORDER BY meeting_date LIMIT 20"
  ).bind(missionId,from,today).all();
  for(const event of [...(held.results||[]),...(weekly.results||[])]){
    const date=String(event.meeting_date||'');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||items.some(item=>item.source==='ekodimission'&&item.date===date&&item.title===event.title))continue;
    items.push({id:0,source:'ekodimission',sourceLabel:'에코디선교회',date,
      time:String(event.starts_at||'11:00'),venue:String(event.venue||'에코디교회'),
      title:String(event.title||'토요 성경토론과 식사'),
      url:date===MISSION_YEAREND_SATURDAY.date?'/ekodimission/saturday/'+date:'/ekodimission?meeting='+encodeURIComponent(date)+'#saturday',kind:'recurring-meeting'});
  }
  const [churchAdminEvents,christmasEvents,bulletinWeeks,meetings]=await Promise.all([readChurchAdminEvents(),readChristmasPublicSchedules(from),
    readBulletinWeeks(env,{url:CENTRAL_SUPABASE_URL,apikey:CENTRAL_PUBLISHABLE_KEY,today}),
    readPublishedMeetings({url:CENTRAL_SUPABASE_URL,apikey:CENTRAL_PUBLISHABLE_KEY,from})]);
  for(const event of [...churchAdminEvents,...churchKeyEvents(from)]){
    if(!items.some(item=>item.source==='ekodichurch'&&item.date===event.date&&item.title===event.title))items.push(event);
  }
  for(const event of churchSundayWorshipEvents(today)){
    if(items.some(item=>item.source==='ekodichurch'&&item.date===event.date&&item.kind==='official-post'&&/주일/.test(item.title)))continue;
    items.push(event);
  }
  for(const event of churchMidnightPrayerEvents(today)){
    if(!items.some(item=>item.source==='ekodichurch'&&item.date===event.date&&/심야기도/.test(item.title)))items.push(event);
  }
  // 주보 교회소식의 행사·일정 자동 등록.
  items=mergeBulletinSchedule(items,bulletinWeeks,from);
  // 정기모임의 표시 이름을 하나로 맞추고, 공개된 모임 자료의 말씀 제목을 붙인다.
  items=mergePublishedMeetings(nameRegularMeetings(items),meetings,from);
  // 주보 소식에서 읽은 행사가 정식 등록 일정과 다른 이름으로 겹치면 정식 일정만 남긴다.
  items=dropRepeatedBulletinEvents(items,christmasEvents);
  const bySchedule=(a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.source.localeCompare(b.source);
  items.sort(bySchedule);
  // Preserve the established ordinary schedule window, and do not truncate any
  // of the 16 published Christmas sessions simply because that window is full.
  const regular=items.filter(item=>!christmasEvents.some(event=>event.source===item.source&&event.date===item.date&&event.time===item.time&&event.title===item.title));
  const upcomingOnly=list=>list.filter(item=>item.date>=today),pastOnly=list=>list.filter(item=>item.date<today);
  const ordinary=upcomingOnly(regular).slice(0,30);
  // Logged-out callers lose only the Mission board's posted schedules (members' detail);
  // the public Saturday meeting basics and published public events stay visible.
  const allowed=item=>includeMission||!(item.source==='ekodimission'&&item.kind==='official-post');
  const visible=[...ordinary,...upcomingOnly(christmasEvents)].filter(allowed).sort(bySchedule);
  // items 는 예전처럼 다가올 일정만. 지난 일정은 past 로 따로 주어 다른 화면(동행 등)에 섞이지 않게 한다.
  const past=pastOnly([...regular,...christmasEvents]).filter(allowed).sort(bySchedule);
  return boardJson(instance,{ok:true,mode:'published-read-only',items:visible,past});
}
// Christmas uses the same tenant-owned published activity catalog as its detail page.
// The existing Church calendar accepts the historical Mission path prefix only.
// That compatibility path is served directly by the Mission worker, not redirected.
export function christmasPublicScheduleItems(catalog,today){
  if(catalog?.ok!==true||!Array.isArray(catalog.activities))return [];
  const seen=new Set(),items=[];
  for(const row of catalog.activities){
    const key=String(row?.activity_key||'');
    if(!/^(?:261225-christmas-(?:worship|open-table)|2612(?:18|19|20|21|22|23|24)-christmas-outreach-(?:am|pm))$/.test(key)||seen.has(key))continue;
    const dt=new Date(row.starts_at);
    if(!Number.isFinite(dt.getTime()))continue;
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(dt).map(p=>[p.type,p.value]));
    const date=parts.year+'-'+parts.month+'-'+parts.day,time=parts.hour+':'+parts.minute;
    const title=clean(row.title,200),venue=clean(row.venue,200);
    if(date<today||!title||!venue)continue;
    seen.add(key);
    // 2026-12-11 owner decision: 성탄예배 is a Church schedule; outreach and the celebration
    // gathering with meal are Mission schedules.
    const worship=key==='261225-christmas-worship',meal=key==='261225-christmas-open-table';
    items.push({id:key,source:worship?'ekodichurch':'ekodimission',sourceLabel:worship?'에코디교회':'에코디선교회',date,time,venue,
      title:worship?'2026 성탄축하예배 (언약교회 연합)':meal?'성탄 축하모임 · 기념식사':title,
      url:worship?'/ekodimission/christmas/2026#event-guide':'/ekodimission/christmas/2026',kind:'christmas-activity'});
  }
  return items.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id));
}
async function readChristmasPublicSchedules(today){
  try{
    const r=await fetch(CENTRAL_SUPABASE_URL+'/rest/v1/rpc/mission_christmas_2026_public_catalog',{
      method:'POST',headers:{apikey:CENTRAL_PUBLISHABLE_KEY,authorization:'Bearer '+CENTRAL_PUBLISHABLE_KEY,'content-type':'application/json'},
      body:'{}',cache:'no-store',signal:AbortSignal.timeout(4000)
    });
    return r.ok?christmasPublicScheduleItems(await r.json().catch(()=>null),today):[];
  }catch{return [];}
}
// Return only anonymous aggregates; never expose private RSVP rows, names or member identities.
// A date-specific override has priority over an ongoing recurring setting and public reply.
export async function missionSaturdayPublicSummary(env,boardId,date){
  const planned=await env.DB.prepare(`WITH candidates(person_id) AS (
    SELECT person_id FROM ekodi_mission_recurring_participation WHERE board_id=? AND enabled=1
    UNION
    SELECT person_id FROM ekodi_mission_saturday_private_rsvp WHERE board_id=? AND meeting_date=? AND attendance='join'
    UNION
    SELECT author_person_id FROM ekodi_mission_saturday_replies WHERE board_id=? AND meeting_date=? AND status='published' AND attendance='join'
  )
  SELECT COUNT(*) AS n FROM candidates c
    LEFT JOIN ekodi_mission_saturday_private_rsvp o ON o.board_id=? AND o.meeting_date=? AND o.person_id=c.person_id
    LEFT JOIN ekodi_mission_recurring_participation r ON r.board_id=? AND r.person_id=c.person_id
    LEFT JOIN ekodi_mission_saturday_replies p ON p.board_id=? AND p.meeting_date=? AND p.author_person_id=c.person_id AND p.status='published'
  WHERE CASE
    WHEN o.attendance IN ('cancel','maybe') THEN 0
    WHEN o.attendance='join' THEN 1
    WHEN p.attendance='cancel' THEN 0
    WHEN r.enabled=1 THEN 1
    WHEN p.attendance='join' THEN 1
    ELSE 0 END=1`)
    .bind(boardId,boardId,date,boardId,date,boardId,date,boardId,boardId,date).first();
  const comments=await env.DB.prepare(`SELECT COUNT(*) AS n FROM ekodi_mission_saturday_replies
    WHERE board_id=? AND meeting_date=? AND status='published' AND length(trim(COALESCE(body,'')))>0`)
    .bind(boardId,date).first();
  return {plannedJoin:Number(planned?.n||0)+await missionSaturdayGuestJoin(env,boardId,date),comments:Number(comments?.n||0)};
}
async function missionSaturdayBoard(request,env,instance,who,method){
  const today=missionKstToday(),date=missionSaturdayFor(today);
  const stamp=now();
  await missionEnsureWeeklyDates(env,instance.board_id,today,date);
  const meeting=await env.DB.prepare(`SELECT meeting_date,starts_at,venue,title,status
    FROM ekodi_mission_saturday_events WHERE board_id=? AND meeting_date=? LIMIT 1`)
    .bind(instance.board_id,date).first();
  if(method==='POST'){
    const origin=request.headers.get('origin');
    if(origin&&origin!==new URL(request.url).origin)return boardJson(instance,{error:'origin_not_allowed'},403);
    if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
    if(meeting?.status!=='scheduled')return boardJson(instance,{error:'meeting_not_open'},409);
    const length=Number(request.headers.get('content-length')||0);
    if(length>4096)return boardJson(instance,{error:'payload_too_large'},413);
    const body=await parseBody(request);
    if(body?.meetingDate!==date)return boardJson(instance,{error:'meeting_date_changed',meetingDate:date},409);
    if(body?.publicConsent!==true)return boardJson(instance,{error:'public_consent_required'},400);
    const displayName=clean(body?.displayName,30),reply=clean(body?.body,500);
    const attendance=lower(body?.attendance);
    if(displayName.length<2||!['join','question','cancel'].includes(attendance))return boardJson(instance,{error:'invalid_reply'},400);
    if(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(reply)||/(?:01[016789])[\s-]?\d{3,4}[\s-]?\d{4}/.test(reply))return boardJson(instance,{error:'private_information_in_public_reply'},400);
    await env.DB.prepare(`INSERT INTO ekodi_mission_saturday_replies
      (board_id,meeting_date,author_person_id,display_name,body,attendance,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(board_id,meeting_date,author_person_id) DO UPDATE
      SET display_name=excluded.display_name,body=excluded.body,attendance=excluded.attendance,
      status='published',updated_at=excluded.updated_at`)
      .bind(instance.board_id,date,who.personId,displayName,reply,attendance,stamp,stamp).run();
    await audit(env,instance,who,'saturday.reply.upsert','saturday',date,{attendance});
  }else if(method!=='GET')return boardJson(instance,{error:'method_not_allowed'},405);
  const result=await env.DB.prepare(`SELECT id,author_person_id,display_name,body,attendance,created_at,updated_at
    FROM ekodi_mission_saturday_replies WHERE board_id=? AND meeting_date=? AND status='published'
    ORDER BY created_at,id LIMIT 200`).bind(instance.board_id,date).all();
  const replies=(result.results||[]).map(row=>({
    id:Number(row.id),displayName:row.display_name,body:row.body,attendance:row.attendance,
    createdAt:row.created_at,updatedAt:row.updated_at,own:who.authenticated&&row.author_person_id===who.personId
  }));
  const summary=await missionSaturdayPublicSummary(env,instance.board_id,date);
  // Logged-out callers never receive this: the route strips everything but the meeting for them.
  const roster=await missionSaturdayRoster(env,instance.board_id,date,{plannedJoin:summary.plannedJoin});
  // 「참여 신청(n)」과 「참여 명단」은 같은 숫자를 보인다.
  summary.plannedJoin=roster.join.total;
  return boardJson(instance,{
    ok:true,meeting:{date:meeting.meeting_date,time:meeting.starts_at,venue:meeting.venue,title:meeting.title,status:meeting.status},
    summary,roster,replies,me:{authenticated:who.authenticated,displayName:replies.find(item=>item.own)?.displayName||'',role:who.role}
  });
}

function tierDenied(instance,who,kind,{html=false,route=null}={}){
  const loginRequired=!who.authenticated;
  const error=loginRequired?'authentication_required':'member_registration_required';
  const status=loginRequired?401:403;
  if(html&&route){
    const message=loginRequired
      ?'게시판과 주요일정은 로그인한 뒤 확인할 수 있습니다.'
      :'글쓰기는 선교회 등록회원만 할 수 있습니다. 선교회 홈에서 회원 등록을 신청해 주세요.';
    const login='/auth/?site=mission&return_to='+encodeURIComponent('https://ekodi.kr/mission');
    return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>로그인이 필요합니다</title></head><body><main><h1>${loginRequired?'로그인이 필요합니다':'선교회 등록회원 전용'}</h1><p>${message}</p><p><a href="${loginRequired?login:'/mission'}">${loginRequired?'로그인':'선교회 홈으로'}</a></p></main></body></html>`,
      {status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});
  }
  const response=boardJson(instance,{error,tier:accessTier(who),required:kind==='read'?'account':'member'},status);
  response.headers.set('cache-control','no-store');
  return response;
}
// Which write a request performs, so a site can open some writes to every logged-in account.
export function writeAction(method,sub){
  if(!isMutation(method))return '';
  if(sub==='/api/posts'&&method==='POST')return 'post';
  if(/^\/api\/posts\/\d+$/.test(sub)&&['PATCH','DELETE'].includes(method))return 'post';
  if(/^\/api\/posts\/\d+\/comments$/.test(sub)&&method==='POST')return 'comment';
  if(sub==='/api/saturday'&&method==='POST')return 'saturday-reply';
  if(sub==='/api/saturday/participation')return 'participation';
  return 'other';
}
const accountMayWrite=(policy,action)=>Boolean(action&&policy?.accountWrites?.includes(action));
// Returns a denial Response when the site's tier policy forbids this request, otherwise null.
export function tierGate(instance,who,method,options={}){
  const policy=siteAccessPolicy(instance?.site_id);
  if(!policy)return null;
  if(policy.readRequiresLogin&&!who.authenticated)return tierDenied(instance,who,'read',options);
  if(policy.writeRequiresMember&&isMutation(method)&&!(who.boardMember||who.manage)){
    if(!(who.authenticated&&accountMayWrite(policy,writeAction(method,options.sub||''))))return tierDenied(instance,who,'write',options);
  }
  return null;
}
// Board display names (게시판 표시 이름) for tier-policy sites. Authors are shown by the name they
// chose for this board, else the name from their membership request, else '회원'. Never an email.
const AUTHOR_FALLBACK='회원';
export function validDisplayName(value){
  const name=clean(value,20);
  if(name.length<2)return '';
  if(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(name)||/\d{3,4}[\s-]?\d{4}/.test(name))return '';
  return name;
}
async function displayNameOf(env,instance,personId){
  if(!personId)return '';
  const row=await env.DB.prepare(`SELECT COALESCE(
      (SELECT display_name FROM ekodi_board_display_names WHERE board_id=? AND person_id=?),
      (SELECT display_name FROM ekodi_board_member_requests WHERE board_id=? AND person_id=?),'') AS name`)
    .bind(instance.board_id,personId,instance.board_id,personId).first().catch(()=>null);
  return clean(row?.name,30);
}
async function authorNamesFor(env,instance,table,ids){
  const list=[...new Set(ids.filter(id=>Number.isSafeInteger(id)&&id>0))].slice(0,200);
  if(!list.length)return new Map();
  const rows=await env.DB.prepare(`SELECT t.id,COALESCE(d.display_name,r.display_name,'') AS name FROM ${table} t
    LEFT JOIN ekodi_board_display_names d ON d.board_id=t.board_id AND d.person_id=t.author_person_id
    LEFT JOIN ekodi_board_member_requests r ON r.board_id=t.board_id AND r.person_id=t.author_person_id
    WHERE t.board_id=? AND t.id IN (${list.map(()=>'?').join(',')})`).bind(instance.board_id,...list).all().catch(()=>({results:[]}));
  return new Map((rows.results||[]).map(row=>[Number(row.id),clean(row.name,30)||AUTHOR_FALLBACK]));
}
async function boardProfile(request,env,instance,who,method){
  if(!who.authenticated)return boardJson(instance,{error:'authentication_required',tier:accessTier(who)},401);
  const noStore=response=>{response.headers.set('cache-control','private, no-store');return response;};
  if(method==='GET')return noStore(boardJson(instance,{displayName:await displayNameOf(env,instance,who.personId)}));
  if(method!=='PUT')return boardJson(instance,{error:'method_not_allowed'},405);
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return boardJson(instance,{error:'origin_not_allowed'},403);
  const body=await parseBody(request)||{};
  const name=validDisplayName(body.displayName);
  if(!name)return boardJson(instance,{error:'invalid_display_name'},400);
  const stamp=now();
  await env.DB.prepare(`INSERT INTO ekodi_board_display_names(board_id,person_id,display_name,updated_at) VALUES (?,?,?,?)
    ON CONFLICT(board_id,person_id) DO UPDATE SET display_name=excluded.display_name,updated_at=excluded.updated_at`)
    .bind(instance.board_id,who.personId,name,stamp).run();
  await audit(env,instance,who,'profile.display_name','person',who.personId,{});
  return noStore(boardJson(instance,{ok:true,displayName:name}));
}

// Membership requests for tier-policy sites. Same table, paths and response shapes as the
// Church board's /api/membership-requests, so every EKODI board shares one approval model.
async function membershipRequests(request,env,instance,who,method,sub){
  if(!who.authenticated)return boardJson(instance,{error:'authentication_required',tier:accessTier(who)},401);
  if(isMutation(method)){
    const origin=request.headers.get('origin');
    if(origin&&origin!==new URL(request.url).origin)return boardJson(instance,{error:'origin_not_allowed'},403);
  }
  const noStore=response=>{response.headers.set('cache-control','private, no-store');return response;};
  if(sub==='/api/membership-requests'&&method==='POST'){
    if(who.boardMember||who.manage)return boardJson(instance,{error:'already_member',tier:accessTier(who)},409);
    const body=await parseBody(request)||{};
    const displayName=clean(body.displayName,30),note=clean(body.note,300);
    if(displayName.length<2)return boardJson(instance,{error:'display_name_required'},400);
    const stamp=now();
    await env.DB.prepare(`INSERT INTO ekodi_board_member_requests
      (board_id,person_id,email,display_name,note,status,decided_by,created_at,updated_at)
      VALUES (?,?,?,?,?,'pending','',?,?)
      ON CONFLICT(board_id,person_id) DO UPDATE SET email=excluded.email,display_name=excluded.display_name,
      note=excluded.note,status='pending',decided_by='',updated_at=excluded.updated_at`)
      .bind(instance.board_id,who.personId,clean(who.email,320),displayName,note,stamp,stamp).run();
    await audit(env,instance,who,'membership.request','person',who.personId,{});
    return noStore(boardJson(instance,{ok:true,status:'pending'},201));
  }
  if(sub==='/api/membership-requests'&&method==='GET'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const pending=await env.DB.prepare(`SELECT person_id,email,display_name,note,status,created_at,updated_at FROM ekodi_board_member_requests
      WHERE board_id=? AND status='pending' ORDER BY created_at LIMIT 200`).bind(instance.board_id).all();
    const members=await env.DB.prepare(`SELECT m.person_id,m.role,m.created_at,r.email,r.display_name FROM ekodi_board_memberships m
      LEFT JOIN ekodi_board_member_requests r ON r.board_id=m.board_id AND r.person_id=m.person_id
      WHERE m.board_id=? AND m.status='active' ORDER BY m.role,r.display_name LIMIT 500`).bind(instance.board_id).all();
    return noStore(boardJson(instance,{
      pending:(pending.results||[]).map(r=>({personId:r.person_id,email:r.email,displayName:r.display_name,note:r.note,requestedAt:r.created_at,updatedAt:r.updated_at})),
      members:(members.results||[]).map(r=>({personId:r.person_id,role:r.role,email:r.email||'',displayName:r.display_name||'',since:r.created_at}))
    }));
  }
  if(sub==='/api/membership-requests/decision'&&method==='POST'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const body=await parseBody(request)||{};
    const personId=clean(body.personId,160),decision=lower(body.decision);
    if(!personId||!['approve','reject'].includes(decision))return boardJson(instance,{error:'invalid_decision'},400);
    const pending=await env.DB.prepare("SELECT person_id FROM ekodi_board_member_requests WHERE board_id=? AND person_id=? AND status='pending' LIMIT 1")
      .bind(instance.board_id,personId).first();
    if(!pending)return boardJson(instance,{error:'not_found'},404);
    const stamp=now();
    if(decision==='approve'){
      // Never downgrade an existing manager to member.
      await env.DB.prepare(`INSERT INTO ekodi_board_memberships(board_id,person_id,role,status,created_at,updated_at)
        VALUES (?,?,'member','active',?,?)
        ON CONFLICT(board_id,person_id) DO UPDATE SET status='active',
        role=CASE WHEN role IN ('owner','admin','moderator') THEN role ELSE 'member' END,updated_at=excluded.updated_at`)
        .bind(instance.board_id,personId,stamp,stamp).run();
    }
    await env.DB.prepare('UPDATE ekodi_board_member_requests SET status=?,decided_by=?,updated_at=? WHERE board_id=? AND person_id=?')
      .bind(decision==='approve'?'approved':'rejected',who.email||who.personId,stamp,instance.board_id,personId).run();
    await audit(env,instance,who,'membership.request.'+decision,'person',personId,{});
    return noStore(boardJson(instance,{ok:true,personId,status:decision==='approve'?'approved':'rejected'}));
  }
  return boardJson(instance,{error:'method_not_allowed'},405);
}

export async function handleSiteBoardRequest(request,env){
  let route=resolveSiteBoardRoute(request.url);
  if(!route)route=await dynamicDomainRoute(request,env);
  if(!route)return null;
  const instance=await ensureInstance(env,route);
  if(!instance)return new Response('Board unavailable',{status:503,headers:{'cache-control':'no-store'}});
  const method=request.method.toUpperCase(),sub=route.subPath.replace(/\/+$/,'')||'/';
  // 에코디영화 나눔(CINEMA-TALK-001): 여럿이 몇 초마다 읽으므로 로그인 확인은 필요할 때만 한다.
  if(route.siteId==='ekodimission'&&isFilmTalkPath(sub)){
    let who;const actorOnce=async()=>who??=await actor(request,env,instance);
    return handleFilmTalk(request,env,{actor:actorOnce,notify:(field,message)=>notifyCultureIdea(env,field,message),audit:async(action,target,detail)=>audit(env,instance,await actorOnce(),action,'film-talk',target,detail)});
  }
  // Reviewed Mission notices are stored before the login gate; reading them still needs a login.
  // A failed sync must never take the board down.
  if(isShareableSite(route.siteId)&&method==='GET'&&(sub==='/'||sub==='/api/posts'||sub.startsWith('/share/'))){
    await syncMissionOfficialNotices(env,instance).catch(error=>console.error('mission_notice_sync_failed',error?.message));
  }
  const who=await actor(request,env,instance);
  if(['ekodichurch','ekodimission'].includes(route.siteId)&&isChristmasMessagePath(sub))return handleChristmasMessages(request,env,{siteId:route.siteId,sub,who,instance});
  if(['ekodichurch','ekodimission'].includes(route.siteId)&&sub==='/api/shared-schedules'){
    if(method!=='GET')return boardJson(instance,{error:'method_not_allowed'},405);
    const otherSite=route.siteId==='ekodichurch'?'ekodimission':'ekodichurch';
    await ensureInstance(env,{siteId:otherSite,tenantSlug:otherSite});
    // Mission schedule details are for logged-in accounts: anonymous callers of the Mission
    // endpoint get 401, and the Church cross-feed leaves Mission items out for them.
    const missionPolicy=siteAccessPolicy('ekodimission');
    if(missionPolicy?.readRequiresLogin&&!who.authenticated&&route.siteId==='ekodimission')
      return tierDenied(instance,who,'read');
    return readSharedPublicSchedules(env,instance,{includeMission:!(missionPolicy?.readRequiresLogin&&!who.authenticated)});
  }
  if(route.siteId==='ekodimission'&&sub==='/api/saturday/history'){
    return missionSaturdayHistory(request,env,instance,method);
  }
  if(route.siteId==='ekodimission'&&isMissionSaturdayEventPath(sub)){
    // Public application form: the module itself decides what a guest, an account and a manager may do.
    const today=missionKstToday();
    await missionEnsureWeeklyDates(env,instance.board_id,today,missionSaturdayFor(today));
    return handleMissionSaturdayEvent(request,env,{sub,who,instance,regularDate:missionSaturdayFor(today),
      audit:(action,target,detail)=>audit(env,instance,who,action,'saturday',target,detail),
      displayName:()=>displayNameOf(env,instance,who.personId)});
  }
  if(route.siteId==='ekodimission'&&sub==='/api/saturday'){
    await purgeMissionEventRsvps(env,missionKstToday());
    // The meeting itself (date, time, place) stays public: Friday notifications and the
    // Church home read it anonymously. Names, replies and counts are for logged-in accounts.
    if(isMutation(method)){const gate=tierGate(instance,who,method,{sub});if(gate)return gate;}
    const response=await missionSaturdayBoard(request,env,instance,who,method);
    if(siteAccessPolicy(instance.site_id)?.readRequiresLogin&&!who.authenticated&&response.status===200){
      const data=await response.clone().json().catch(()=>null);
      if(data?.ok)return boardJson(instance,{ok:true,meeting:data.meeting,restricted:true,replies:[],
        me:{authenticated:false,displayName:'',role:'anonymous',tier:'guest'}});
    }
    return response;
  }
  if(route.siteId==='ekodimission'&&sub==='/api/saturday/participation'){
    const gate=tierGate(instance,who,method,{sub});
    if(gate)return gate;
    return missionSaturdayParticipation(request,env,instance,who,method);
  }
  if(method==='GET'&&sub==='/api/me'){
    if(route.siteId==='ekodichurch'){
      const church=route.siteId==='ekodichurch';
      const request_=church&&who.authenticated&&!who.boardMember
        ?await env.DB.prepare('SELECT status,updated_at FROM ekodi_board_member_requests WHERE board_id=? AND person_id=? LIMIT 1').bind(instance.board_id,who.personId).first().catch(()=>null)
        :null;
      const response=boardJson(instance,{
        authenticated:who.authenticated,role:who.role,manage:who.manage,
        account:who.authenticated?who.email:'',
        ...(church?{tier:churchAccessTier(who),boardMember:who.boardMember===true,membershipRequest:request_?{status:request_.status,updatedAt:request_.updated_at}:null}:{})
      });
      response.headers.set('cache-control','private, no-store');
      return response;
    }
    const policy=siteAccessPolicy(instance.site_id);
    const payload={authenticated:who.authenticated,role:who.role,manage:who.manage,account:who.authenticated?who.email:''};
    if(who.authenticated&&instance.site_id==='ekodimission'){const name=await displayNameOf(env,instance,who.personId);if(name)payload.displayName=name;}
    if(policy){
      payload.tier=accessTier(who);
      payload.boardMember=Boolean(who.boardMember||who.manage);
      const member=Boolean(who.boardMember||who.manage);
      const can=action=>!policy.writeRequiresMember||member||(who.authenticated&&accountMayWrite(policy,action));
      payload.permissions={read:!policy.readRequiresLogin||who.authenticated,write:can('post'),comment:can('comment'),
        saturdayReply:can('saturday-reply'),participation:can('participation'),manage:who.manage};
      if(policy.memberApplications&&who.authenticated){
        const row=who.boardMember||who.manage?null:await env.DB.prepare('SELECT status,display_name,updated_at FROM ekodi_board_member_requests WHERE board_id=? AND person_id=? LIMIT 1')
          .bind(instance.board_id,who.personId).first().catch(()=>null);
        payload.membershipRequest=row?{status:row.status,displayName:row.display_name,updatedAt:row.updated_at}:null;
      }
    }
    
    const response=boardJson(instance,payload);
    response.headers.set('cache-control','private, no-store');
    return response;
  }

  if(method==='POST'&&sub==='/api/memberships/bootstrap'){
    const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM ekodi_board_memberships WHERE board_id=?').bind(instance.board_id).first();
    if(Number(count?.n||0)>0)return boardJson(instance,{error:'board_membership_already_initialized'},409);
    if(!who.authenticated)return boardJson(instance,{error:'ekodi_authentication_required'},401);
    const gate=await verifySuperAdminReauth(request,env,instance,'board.membership.bootstrap');
    if(!gate.ok)return boardJson(instance,{error:gate.error},gate.status);
    const stamp=now();
    await env.DB.prepare(`INSERT INTO ekodi_board_memberships(board_id,person_id,role,status,created_at,updated_at)
      VALUES (?,?,?,'active',?,?)`).bind(instance.board_id,who.personId,'owner',stamp,stamp).run();
    await audit(env,instance,who,'membership.bootstrap','board',instance.board_id,{role:'owner'});
    return boardJson(instance,{ok:true,role:'owner'},201);
  }

  if(method==='POST'&&sub==='/api/lifecycle/cancel'){
    const gate=await verifySuperAdminReauth(request,env,instance,'board.lifecycle.cancel');
    if(!gate.ok)return boardJson(instance,{error:gate.error},gate.status);
    const lifecycleActor={...who,personId:gate.data?.actor||who.personId||'super_admin_reauth'};
    const snapshotId=await snapshotBoard(env,instance,lifecycleActor,'lifecycle.cancel');
    await env.DB.prepare(`UPDATE ekodi_board_instances SET status='cancelled',updated_at=? WHERE board_id=?`).bind(now(),instance.board_id).run();
    await audit(env,instance,lifecycleActor,'board.cancel','board',instance.board_id,{snapshotId,reauthenticated:true});
    return boardJson(instance,{ok:true,status:'cancelled',snapshotId});
  }

  if(method==='DELETE'&&sub==='/api/lifecycle'){
    const gate=await verifySuperAdminReauth(request,env,instance,'board.lifecycle.delete');
    if(!gate.ok)return boardJson(instance,{error:gate.error},gate.status);
    const lifecycleActor={...who,personId:gate.data?.actor||who.personId||'super_admin_reauth'};
    const snapshotId=await snapshotBoard(env,instance,lifecycleActor,'lifecycle.delete');
    await env.DB.prepare(`UPDATE ekodi_board_instances SET status='deleted',updated_at=? WHERE board_id=?`).bind(now(),instance.board_id).run();
    await audit(env,instance,lifecycleActor,'board.delete','board',instance.board_id,{snapshotId,physicalPurge:false,reauthenticated:true});
    return boardJson(instance,{ok:true,status:'deleted',snapshotId,physicalPurge:false});
  }

  if(method==='POST'&&sub==='/api/lifecycle/restore'){
    const gate=await verifySuperAdminReauth(request,env,instance,'board.lifecycle.restore');
    if(!gate.ok)return boardJson(instance,{error:gate.error},gate.status);
    const latest=await env.DB.prepare('SELECT id FROM ekodi_board_snapshots WHERE board_id=? ORDER BY id DESC LIMIT 1').bind(instance.board_id).first();
    if(!latest)return boardJson(instance,{error:'restore_snapshot_required'},409);
    const lifecycleActor={...who,personId:gate.data?.actor||who.personId||'super_admin_reauth'};
    await env.DB.prepare(`UPDATE ekodi_board_instances SET status='active',updated_at=? WHERE board_id=?`).bind(now(),instance.board_id).run();
    await audit(env,instance,lifecycleActor,'board.restore','board',instance.board_id,{snapshotId:Number(latest.id),reauthenticated:true});
    return boardJson(instance,{ok:true,status:'active',snapshotId:Number(latest.id)});
  }

  if(instance.status!=='active')return boardJson(instance,{error:'board_unavailable',status:instance.status},410);

  // A members-only board must never expose posts, comments, attachments, search,
  // or mutable operations to a logged-in person without an active board membership.
  // Keep the health identity and non-sensitive visibility config publicly readable.
  if(instance.visibility==='members'&&!who.boardMember&&sub!=='/api/health'&&sub!=='/api/config'){
    return boardJson(instance,{error:who.authenticated?'board_membership_required':'authentication_required'},who.authenticated?403:401);
  }

  if(siteAccessPolicy(instance.site_id)&&sub==='/api/profile'){
    return boardProfile(request,env,instance,who,method);
  }
  if(siteAccessPolicy(instance.site_id)?.memberApplications&&sub.startsWith('/api/membership-requests')){
    return membershipRequests(request,env,instance,who,method,sub);
  }
  // BOARD-POST-SHARE-001: an explicitly shared post opens without a login; sharing needs its author or a manager.
  if(isShareableSite(instance.site_id)){
    const shared=sub.match(/^\/share\/([a-z0-9-]{8,64})$/);
    if(shared&&(method==='GET'||method==='HEAD'))return sharedPostPage(html=>boardIdentityShell(route,html),await sharedPost(env,instance,shared[1]),instance.site_id);
    const share=sub.match(/^\/api\/posts\/(\d+)\/share$/);
    if(share){
      if(!who.authenticated)return tierDenied(instance,who,'read');
      if(method!=='POST'&&method!=='DELETE')return boardJson(instance,{error:'method_not_allowed'},405);
      const result=await setPostShare(env,instance,who,Number(share[1]),method==='POST');
      if(result.status===200)await audit(env,instance,who,method==='POST'?'post.share':'post.unshare','post',Number(share[1]));
      return boardJson(instance,result.data,result.status);
    }
  }
  if(!MEMBER_GATE_PUBLIC_PATHS.has(sub)&&!sub.startsWith('/api/memberships')&&!sub.startsWith('/api/lifecycle')){
    // NOTICE-EDIT-001 (2027-01-01): a plain link carries no login token, so a Mission post link opens the board page that can send it.
    const linked=route.siteId==='ekodimission'&&!who.authenticated&&['GET','HEAD'].includes(method)&&sub.match(/^\/post\/(\d{1,12})$/);
    if(linked)return new Response(null,{status:302,headers:{location:'/mission/community?post='+linked[1],'cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});
    const gate=tierGate(instance,who,method,{sub,html:method==='GET'&&(sub==='/'||/^\/post\/\d+$/.test(sub)),route});
    if(gate)return gate;
  }

  if(route.siteId==='ekodichurch'){
    // Detail reads need an EKODI sign-in; the public meeting record stays open.
    if(method==='GET'&&!who.authenticated&&!CHURCH_VISITOR_GET_ROUTES.includes(sub)){
      const id=Number(sub.match(/^\/(?:api\/posts|post)\/(\d+)$/)?.[1]||0);
      const tagged=id?await env.DB.prepare('SELECT category_id FROM ekodi_board_post_categories WHERE board_id=? AND post_id=? LIMIT 1').bind(instance.board_id,id).first():null;
      if(!CHURCH_VISITOR_FULL_CATEGORIES.includes(tagged?.category_id)){
        if(sub.startsWith('/post/'))return loginRequiredPage(route);
        return boardJson(instance,{error:'login_required',tier:'visitor'},401);
      }
    }
    // A member-only post does not exist for anyone else: 404, never a hint that it is there.
    if(method==='GET'&&!who.boardMember){
      const id=Number(sub.match(/^\/(?:api\/posts|post)\/(\d+)(?:\/(?:comments|attachments))?$/)?.[1]||0);
      if(id){
        const tagged=await env.DB.prepare('SELECT category_id FROM ekodi_board_post_categories WHERE board_id=? AND post_id=? LIMIT 1').bind(instance.board_id,id).first();
        if(CHURCH_MEMBER_CATEGORIES.includes(tagged?.category_id)){
          if(sub.startsWith('/post/'))return new Response('Not Found',{status:404,headers:{'cache-control':'no-store'}});
          return boardJson(instance,{error:'not_found'},404);
        }
      }
    }
    // Writing is for registered church members (managers included); others may only ask to join.
    if(!['GET','HEAD','OPTIONS'].includes(method)&&!CHURCH_OPEN_MUTATIONS.includes(sub)&&!who.boardMember){
      return boardJson(instance,{error:who.authenticated?'church_member_required':'authentication_required',tier:churchAccessTier(who)},who.authenticated?403:401);
    }
    if(sub==='/api/membership-requests'){
      if(method==='POST'){
        if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
        if(who.boardMember)return boardJson(instance,{error:'already_member',tier:churchAccessTier(who)},409);
        const body=await parseBody(request),stamp=now();
        const displayName=clean(body?.displayName,40),note=clean(body?.note,300);
        if(!displayName)return boardJson(instance,{error:'display_name_required'},400);
        await env.DB.prepare(`INSERT INTO ekodi_board_member_requests(board_id,person_id,email,display_name,note,status,decided_by,created_at,updated_at)
          VALUES (?,?,?,?,?,'pending','',?,?)
          ON CONFLICT(board_id,person_id) DO UPDATE SET email=excluded.email,display_name=excluded.display_name,note=excluded.note,status='pending',decided_by='',updated_at=excluded.updated_at`)
          .bind(instance.board_id,who.personId,clean(who.email,320),displayName,note,stamp,stamp).run();
        await audit(env,instance,who,'membership.request','person',who.personId,{});
        return boardJson(instance,{ok:true,status:'pending'},201);
      }
      if(method==='GET'){
        if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
        const pending=await env.DB.prepare(`SELECT person_id,email,display_name,note,status,created_at,updated_at FROM ekodi_board_member_requests
          WHERE board_id=? AND status='pending' ORDER BY created_at LIMIT 200`).bind(instance.board_id).all();
        const members=await env.DB.prepare(`SELECT m.person_id,m.role,m.created_at,r.email,r.display_name FROM ekodi_board_memberships m
          LEFT JOIN ekodi_board_member_requests r ON r.board_id=m.board_id AND r.person_id=m.person_id
          WHERE m.board_id=? AND m.status='active' ORDER BY m.role,r.display_name LIMIT 500`).bind(instance.board_id).all();
        const response=boardJson(instance,{
          pending:(pending.results||[]).map(r=>({personId:r.person_id,email:r.email,displayName:r.display_name,note:r.note,requestedAt:r.created_at,updatedAt:r.updated_at})),
          members:(members.results||[]).map(r=>({personId:r.person_id,role:r.role,email:r.email||'',displayName:r.display_name||'',since:r.created_at}))
        });
        response.headers.set('cache-control','private, no-store');
        return response;
      }
      return boardJson(instance,{error:'method_not_allowed'},405);
    }
    // 기도제목 '응답됨': only the prayer's author or a minister may set or clear it.
    const answeredMatch=sub.match(/^\/api\/posts\/(\d+)\/answered$/);
    if(answeredMatch){
      if(method!=='POST')return boardJson(instance,{error:'method_not_allowed'},405);
      const id=Number(answeredMatch[1]);
      const post=await env.DB.prepare(`SELECT p.id,p.author_person_id,
          (SELECT pc.category_id FROM ekodi_board_post_categories pc WHERE pc.board_id=p.board_id AND pc.post_id=p.id ORDER BY pc.category_id LIMIT 1) AS category_id
        FROM ekodi_board_posts p WHERE p.board_id=? AND p.id=? AND p.status='published' LIMIT 1`).bind(instance.board_id,id).first();
      if(!post)return boardJson(instance,{error:'not_found'},404);
      if(post.category_id!=='prayer')return boardJson(instance,{error:'prayer_only'},409);
      const author=clean(post.author_person_id,160)===who.personId;
      if(!author&&!who.manage)return boardJson(instance,{error:'author_or_minister_required'},403);
      const body=await parseBody(request);
      if(typeof body?.answered!=='boolean')return boardJson(instance,{error:'answered_boolean_required'},400);
      const stamp=now();
      if(body.answered){
        await env.DB.prepare(`INSERT INTO ekodi_board_prayer_answers(board_id,post_id,answered_by,answered_at) VALUES (?,?,?,?)
          ON CONFLICT(board_id,post_id) DO UPDATE SET answered_by=excluded.answered_by,answered_at=excluded.answered_at`).bind(instance.board_id,id,who.personId,stamp).run();
      }else{
        await env.DB.prepare('DELETE FROM ekodi_board_prayer_answers WHERE board_id=? AND post_id=?').bind(instance.board_id,id).run();
      }
      await audit(env,instance,who,body.answered?'prayer.answered':'prayer.unanswered','post',id,{by:author?'author':'minister'});
      return boardJson(instance,{ok:true,id,answered:body.answered,answeredAt:body.answered?stamp:null});
    }
    if(method==='POST'&&sub==='/api/membership-requests/decision'){
      if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
      const body=await parseBody(request),personId=clean(body?.personId,160),decision=lower(body?.decision);
      if(!personId||!['approve','reject'].includes(decision))return boardJson(instance,{error:'invalid_decision'},400);
      const pending=await env.DB.prepare("SELECT person_id FROM ekodi_board_member_requests WHERE board_id=? AND person_id=? AND status='pending' LIMIT 1").bind(instance.board_id,personId).first();
      if(!pending)return boardJson(instance,{error:'not_found'},404);
      const stamp=now();
      if(decision==='approve'){
        // Approval never downgrades an existing manager; it only grants the member role.
        await env.DB.prepare(`INSERT INTO ekodi_board_memberships(board_id,person_id,role,status,created_at,updated_at)
          VALUES (?,?,'member','active',?,?)
          ON CONFLICT(board_id,person_id) DO UPDATE SET status='active',updated_at=excluded.updated_at`)
          .bind(instance.board_id,personId,stamp,stamp).run();
      }
      await env.DB.prepare('UPDATE ekodi_board_member_requests SET status=?,decided_by=?,updated_at=? WHERE board_id=? AND person_id=?')
        .bind(decision==='approve'?'approved':'rejected',who.personId,stamp,instance.board_id,personId).run();
      await audit(env,instance,who,'membership.request.'+decision,'person',personId,{});
      return boardJson(instance,{ok:true,personId,status:decision==='approve'?'approved':'rejected'});
    }
  }

  if(method==='GET'&&sub==='/api/memberships'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const rows=await env.DB.prepare(`SELECT m.person_id,m.role,m.status,m.created_at,m.updated_at,
      COALESCE(a.email,'') AS email,COALESCE(a.display_name,'') AS display_name
      FROM ekodi_board_memberships m LEFT JOIN ekodi_board_member_requests a
      ON a.board_id=m.board_id AND a.person_id=m.person_id
      WHERE m.board_id=? ORDER BY m.role,m.person_id`).bind(instance.board_id).all();
    return boardJson(instance,{items:rows.results||[]});
  }
  if(method==='PUT'&&sub==='/api/memberships'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const body=await parseBody(request)||{};
    const personId=clean(body.personId,160),role=lower(body.role);
    if(!personId||!['owner','admin','moderator','member'].includes(role))return boardJson(instance,{error:'invalid_membership'},400);
    if(who.role!=='owner'&&role==='owner')return boardJson(instance,{error:'owner_role_requires_owner'},403);
    const stamp=now();
    await env.DB.prepare(`INSERT INTO ekodi_board_memberships(board_id,person_id,role,status,created_at,updated_at)
      VALUES (?,?,?,'active',?,?)
      ON CONFLICT(board_id,person_id) DO UPDATE SET role=excluded.role,status='active',updated_at=excluded.updated_at`)
      .bind(instance.board_id,personId,role,stamp,stamp).run();
    await audit(env,instance,who,'membership.upsert','person',personId,{role});
    return boardJson(instance,{ok:true,personId,role});
  }
  if(method==='DELETE'&&sub==='/api/memberships'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const body=await parseBody(request)||{};
    const personId=clean(body.personId,160);
    if(!personId)return boardJson(instance,{error:'person_id_required'},400);
    const target=await env.DB.prepare('SELECT role FROM ekodi_board_memberships WHERE board_id=? AND person_id=? AND status=? LIMIT 1').bind(instance.board_id,personId,'active').first();
    if(!target)return boardJson(instance,{error:'not_found'},404);
    if(lower(target.role)==='owner'){
      const owners=await env.DB.prepare("SELECT COUNT(*) AS n FROM ekodi_board_memberships WHERE board_id=? AND status='active' AND role='owner'").bind(instance.board_id).first();
      if(Number(owners?.n||0)<=1)return boardJson(instance,{error:'last_owner_cannot_be_removed'},409);
      if(who.role!=='owner')return boardJson(instance,{error:'owner_role_requires_owner'},403);
    }
    await env.DB.prepare("UPDATE ekodi_board_memberships SET status='revoked',updated_at=? WHERE board_id=? AND person_id=?").bind(now(),instance.board_id,personId).run();
    await audit(env,instance,who,'membership.revoke','person',personId,{role:target.role});
    return boardJson(instance,{ok:true});
  }

  // The Church's reviewed, dated Sunday public-news source is an internal publisher:
  // first-party GET refreshes only the Church notice category, idempotently, with
  // an audit-friendly system identity. HTTP write authorization is unchanged.
  const requestedOfficialCategory=method==='GET'&&(sub==='/'||sub==='/api/posts')
    ?safeCategoryId(new URL(request.url).searchParams.get('category')):'';
  // Explicit foreign official categories must never expose another tenant's notices:
  // /ekodichurch/board/api/posts?category=mission-notice is an empty scoped result.
  if(requestedOfficialCategory&&ALL_OFFICIAL_CATEGORY_IDS.has(requestedOfficialCategory)&&
     !isPublicOfficialCategory(instance,requestedOfficialCategory)){
    return sub==='/api/posts'
      ?boardJson(instance,{boardId:instance.board_id,categoryId:null,items:[]})
      :page(route,[],'');
  }
  if(method==='GET'&&route.siteId==='ekodichurch'&&(sub==='/'||sub==='/api/posts')&&
     (!requestedOfficialCategory||requestedOfficialCategory==='notice')){
    await syncApprovedChurchWeeklyNotices(env,instance);
  }
  if(method==='GET'&&sub==='/'){
    const categoryId=safeCategoryId(new URL(request.url).searchParams.get('category'));
    const selected=isPublicOfficialCategory(instance,categoryId)||(churchMemberOnlyCategory(route.siteId,categoryId)&&who.boardMember)?categoryId:'';
    const posts=(await listPosts(env,instance,selected)).filter(post=>route.siteId!=='ekodichurch'||churchCanSeePost(who,post));
    return page(route,route.siteId==='ekodichurch'&&!who.authenticated?posts.map(churchVisitorPost):posts,selected);
  }
  const postPageMatch=sub.match(/^\/post\/(\d+)$/);
  if(method==='GET'&&postPageMatch)return postPage(route,await readPost(env,instance,Number(postPageMatch[1])));
  if(method==='GET'&&sub==='/api/health')return boardJson(instance,{ok:true,boardId:instance.board_id,siteId:instance.site_id,aiIndependent:true,independent:true});
  if(method==='GET'&&sub==='/api/posts'){
    const categoryId=safeCategoryId(new URL(request.url).searchParams.get('category'));
    // A member-only category filter is honoured only for members; others get an empty, scoped list.
    if(churchMemberOnlyCategory(route.siteId,categoryId)&&!who.boardMember){
      const response=boardJson(instance,{boardId:instance.board_id,categoryId,items:[],access:churchAccessTier(who)});
      response.headers.set('cache-control','private, no-store');
      return response;
    }
    const selected=isPublicOfficialCategory(instance,categoryId)||churchMemberOnlyCategory(route.siteId,categoryId)?categoryId:'';
    let items=(await listPosts(env,instance,selected)).filter(post=>route.siteId!=='ekodichurch'||churchCanSeePost(who,post));
    const visitor=route.siteId==='ekodichurch'&&!who.authenticated;
    const tiered=Boolean(siteAccessPolicy(instance.site_id));
    if((route.siteId==='ekodichurch'||tiered)&&who.authenticated){
      // Lets a member see edit/delete on their own posts without exposing any author identity.
      const mine=await env.DB.prepare("SELECT id FROM ekodi_board_posts WHERE board_id=? AND author_person_id=? AND status='published'").bind(instance.board_id,who.personId).all();
      const own=new Set((mine.results||[]).map(r=>Number(r.id)));
      items=items.map(item=>own.has(item.id)?{...item,own:true}:item);
    }
    if(tiered&&who.authenticated){
      const names=await authorNamesFor(env,instance,'ekodi_board_posts',items.map(item=>item.id));
      items=items.map(item=>({...item,authorName:names.get(item.id)||AUTHOR_FALLBACK}));
    }
    if(who.authenticated)items=await withShareInfo(env,instance,who,items);
    if(route.siteId==='ekodichurch'&&who.boardMember)items=await withPrayerAnswers(env,instance,items);
    const response=boardJson(instance,{boardId:instance.board_id,categoryId:selected||null,items:visitor?items.map(churchVisitorPost):items,...(route.siteId==='ekodichurch'?{access:churchAccessTier(who)}:{})});
    // Signed-in readers receive bodies, so their copy must never be shared by a cache.
    if(route.siteId==='ekodichurch')response.headers.set('cache-control',visitor?'no-store':'private, no-store');
    if(tiered)response.headers.set('cache-control','private, no-store');
    return response;
  }
  const apiPost=sub.match(/^\/api\/posts\/(\d+)$/);
  if(method==='GET'&&apiPost){
    const post=await readPost(env,instance,Number(apiPost[1]));
    if(!post)return boardJson(instance,{error:'not_found'},404);
    const church=route.siteId==='ekodichurch';
    if(!siteAccessPolicy(instance.site_id)&&!church)return boardJson(instance,post);
    const author=await env.DB.prepare("SELECT author_person_id FROM ekodi_board_posts WHERE board_id=? AND id=? LIMIT 1").bind(instance.board_id,post.id).first();
    let detail={...post,own:who.authenticated&&clean(author?.author_person_id,160)===who.personId};
    if(siteAccessPolicy(instance.site_id)){
      const [postNames,commentNames]=await Promise.all([
        authorNamesFor(env,instance,'ekodi_board_posts',[post.id]),
        authorNamesFor(env,instance,'ekodi_board_comments',(post.comments||[]).map(comment=>comment.id))]);
      detail={...detail,authorName:postNames.get(post.id)||AUTHOR_FALLBACK,
        comments:(post.comments||[]).map(comment=>({...comment,authorName:commentNames.get(comment.id)||AUTHOR_FALLBACK}))};
    }
    // Same rule as PATCH/DELETE below: official posts need a board manager, other posts their author or a manager.
    detail.canEdit=who.manage===true||(detail.own&&!['notice','schedule','assembly','mission-notice','mission-schedule'].includes(post.categoryId));
    [detail]=await withShareInfo(env,instance,who,[detail]);
    if(church&&who.boardMember)[detail]=await withPrayerAnswers(env,instance,[detail]);
    const response=boardJson(instance,detail);
    response.headers.set('cache-control','private, no-store');
    return response;
  }

  if(method==='POST'&&sub==='/api/posts'){
    if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
    const body=await parseBody(request),title=clean(body?.title,200),textBody=clean(body?.body,20000);
    if(churchOfficialCategoryRequiresManager(route.siteId,body?.categoryId)&&!who.manage)return boardJson(instance,{error:'official_category_requires_board_manager'},403);
    if(!title||!textBody)return boardJson(instance,{error:'title_and_body_required'},400);
    const categoryId=safeCategoryId(body?.categoryId);
    if(isMissionOfficialCategory(instance,categoryId)&&!who.manage)return boardJson(instance,{error:'official_post_manager_required'},403);
    const stamp=now();
    const result=await env.DB.prepare(`INSERT INTO ekodi_board_posts
      (board_id,author_person_id,author_email,title,body,status,created_at,updated_at) VALUES (?,?,?,?,?,'published',?,?)`)
      .bind(instance.board_id,who.personId,who.email,title,textBody,stamp,stamp).run();
    const id=Number(result?.meta?.last_row_id||0);
    if(categoryId){
      const official=isPublicOfficialCategory(instance,categoryId)||churchMemberOnlyCategory(route.siteId,categoryId);
      const category=official||await env.DB.prepare("SELECT category_id FROM ekodi_board_categories WHERE board_id=? AND category_id=? AND status='active' LIMIT 1").bind(instance.board_id,categoryId).first();
      if(category)await env.DB.prepare('INSERT OR IGNORE INTO ekodi_board_post_categories(board_id,post_id,category_id) VALUES (?,?,?)').bind(instance.board_id,id,categoryId).run();
    }
    await audit(env,instance,who,'post.create','post',id,{categoryId:categoryId||null});
    return boardJson(instance,{ok:true,id,categoryId:categoryId||null},201);
  }
  if(apiPost&&['PATCH','DELETE'].includes(method)){
    if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
    const id=Number(apiPost[1]);
    const existing=await env.DB.prepare('SELECT * FROM ekodi_board_posts WHERE board_id=? AND id=? LIMIT 1').bind(instance.board_id,id).first();
    if(!existing)return boardJson(instance,{error:'not_found'},404);
    // Even a previous author cannot alter or delete an official Church item without the editor role.
    if(route.siteId==='ekodichurch'&&!who.manage){
      const tagged=await env.DB.prepare("SELECT category_id FROM ekodi_board_post_categories WHERE board_id=? AND post_id=? AND category_id IN ('notice','schedule','assembly') LIMIT 1").bind(instance.board_id,id).first();
      if(churchOfficialCategoryRequiresManager(route.siteId,tagged?.category_id))return boardJson(instance,{error:'official_category_requires_board_manager'},403);
    }
    const owns=clean(existing.author_person_id,160)===who.personId;
    if(!owns&&!who.manage)return boardJson(instance,{error:'forbidden'},403);
    if(instance.site_id==='ekodimission'&&!who.manage){
      const protectedCategory=await env.DB.prepare("SELECT category_id FROM ekodi_board_post_categories WHERE board_id=? AND post_id=? AND category_id IN ('mission-notice','mission-schedule') LIMIT 1").bind(instance.board_id,id).first();
      if(protectedCategory)return boardJson(instance,{error:'official_post_manager_required'},403);
    }
    if(method==='DELETE'){
      await env.DB.prepare(`UPDATE ekodi_board_posts SET status='deleted',updated_at=? WHERE board_id=? AND id=?`).bind(now(),instance.board_id,id).run();
      await audit(env,instance,who,'post.delete','post',id);
      return boardJson(instance,{ok:true});
    }
    const body=await parseBody(request),title=clean(body?.title??existing.title,200),textBody=clean(body?.body??existing.body,20000);
    if(churchOfficialCategoryRequiresManager(route.siteId,body?.categoryId)&&!who.manage)return boardJson(instance,{error:'official_category_requires_board_manager'},403);
    if(!title||!textBody)return boardJson(instance,{error:'title_and_body_required'},400);
    if(isMissionOfficialCategory(instance,safeCategoryId(body?.categoryId))&&!who.manage)return boardJson(instance,{error:'official_post_manager_required'},403);
    await env.DB.prepare('UPDATE ekodi_board_posts SET title=?,body=?,updated_at=? WHERE board_id=? AND id=?').bind(title,textBody,now(),instance.board_id,id).run();
    if(body?.categoryId!==undefined){
      await env.DB.prepare('DELETE FROM ekodi_board_post_categories WHERE board_id=? AND post_id=?').bind(instance.board_id,id).run();
      const categoryId=safeCategoryId(body.categoryId);
      if(categoryId){
        const category=isPublicOfficialCategory(instance,categoryId)||churchMemberOnlyCategory(route.siteId,categoryId)||await env.DB.prepare("SELECT category_id FROM ekodi_board_categories WHERE board_id=? AND category_id=? AND status='active' LIMIT 1").bind(instance.board_id,categoryId).first();
        if(category)await env.DB.prepare('INSERT OR IGNORE INTO ekodi_board_post_categories(board_id,post_id,category_id) VALUES (?,?,?)').bind(instance.board_id,id,categoryId).run();
      }
    }
    await audit(env,instance,who,'post.edit','post',id,{categoryId:body?.categoryId??undefined});
    return boardJson(instance,{ok:true});
  }
  const commentsMatch=sub.match(/^\/api\/posts\/(\d+)\/comments$/);
  if(method==='GET'&&commentsMatch){
    const id=Number(commentsMatch[1]),post=await readPost(env,instance,id);
    return post?boardJson(instance,{items:post.comments}):boardJson(instance,{error:'not_found'},404);
  }
  if(method==='POST'&&commentsMatch){
    if(Number(instance.comments_enabled)!==1)return boardJson(instance,{error:'comments_disabled'},409);
    if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
    const id=Number(commentsMatch[1]);
    const exists=await env.DB.prepare(`SELECT id FROM ekodi_board_posts WHERE board_id=? AND id=? AND status='published' LIMIT 1`).bind(instance.board_id,id).first();
    if(!exists)return boardJson(instance,{error:'not_found'},404);
    const body=await parseBody(request),comment=clean(body?.body,5000);
    if(!comment)return boardJson(instance,{error:'body_required'},400);
    const stamp=now();
    const result=await env.DB.prepare(`INSERT INTO ekodi_board_comments
      (board_id,post_id,author_person_id,author_email,body,status,created_at,updated_at) VALUES (?,?,?,?,?,'published',?,?)`)
      .bind(instance.board_id,id,who.personId,who.email,comment,stamp,stamp).run();
    const commentId=Number(result?.meta?.last_row_id||0);
    await audit(env,instance,who,'comment.create','comment',commentId,{postId:id});
    return boardJson(instance,{ok:true,id:commentId},201);
  }
  if(method==='GET'&&sub==='/api/search'){
    const url=new URL(request.url),q=clean(url.searchParams.get('q'),120);
    if(!q)return boardJson(instance,{query:'',items:[]});
    const like=`%${q}%`;
    const rows=await env.DB.prepare(`SELECT p.id,p.title,p.body,p.created_at,p.updated_at,
        (SELECT pc.category_id FROM ekodi_board_post_categories pc WHERE pc.board_id=p.board_id AND pc.post_id=p.id ORDER BY pc.category_id LIMIT 1) AS category_id
      FROM ekodi_board_posts p WHERE p.board_id=? AND p.status='published' AND (p.title LIKE ? OR p.body LIKE ?)
      ORDER BY p.created_at DESC,p.id DESC LIMIT 50`).bind(instance.board_id,like,like).all();
    return boardJson(instance,{query:q,items:(rows.results||[]).map(publicPost).filter(post=>route.siteId!=='ekodichurch'||churchCanSeePost(who,post))});
  }
  if(method==='GET'&&sub==='/api/categories'){
    const rows=await env.DB.prepare("SELECT category_id,name,sort_order,created_at,updated_at FROM ekodi_board_categories WHERE board_id=? AND status='active' ORDER BY sort_order,name").bind(instance.board_id).all();
    return boardJson(instance,{items:rows.results||[]});
  }
  if(method==='PUT'&&sub==='/api/categories'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const body=await parseBody(request)||{},categoryId=safeCategoryId(body.categoryId||body.name),name=clean(body.name,120),sortOrder=Math.max(0,Math.min(9999,Number(body.sortOrder)||0)),stamp=now();
    if(!categoryId||!name)return boardJson(instance,{error:'category_id_and_name_required'},400);
    await env.DB.prepare(`INSERT INTO ekodi_board_categories(board_id,category_id,name,sort_order,status,created_at,updated_at)
      VALUES (?,?,?,?,'active',?,?) ON CONFLICT(board_id,category_id) DO UPDATE SET name=excluded.name,sort_order=excluded.sort_order,status='active',updated_at=excluded.updated_at`)
      .bind(instance.board_id,categoryId,name,sortOrder,stamp,stamp).run();
    await audit(env,instance,who,'category.upsert','category',categoryId,{name,sortOrder});
    return boardJson(instance,{ok:true,categoryId,name,sortOrder});
  }
  const categoryMatch=sub.match(/^\/api\/categories\/([a-z0-9._-]+)$/);
  if(method==='DELETE'&&categoryMatch){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const categoryId=safeCategoryId(categoryMatch[1]);
    await env.DB.prepare("UPDATE ekodi_board_categories SET status='archived',updated_at=? WHERE board_id=? AND category_id=?").bind(now(),instance.board_id,categoryId).run();
    await env.DB.prepare('DELETE FROM ekodi_board_post_categories WHERE board_id=? AND category_id=?').bind(instance.board_id,categoryId).run();
    await audit(env,instance,who,'category.archive','category',categoryId);
    return boardJson(instance,{ok:true});
  }
  const attachmentPostMatch=sub.match(/^\/api\/posts\/(\d+)\/attachments$/);
  if(method==='GET'&&attachmentPostMatch){
    const postId=Number(attachmentPostMatch[1]);
    const rows=await env.DB.prepare("SELECT * FROM ekodi_board_attachments WHERE board_id=? AND post_id=? AND status='active' ORDER BY id").bind(instance.board_id,postId).all();
    return boardJson(instance,{items:(rows.results||[]).map(publicAttachment)});
  }
  if(method==='POST'&&attachmentPostMatch){
    if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
    const postId=Number(attachmentPostMatch[1]);
    const post=await env.DB.prepare("SELECT author_person_id FROM ekodi_board_posts WHERE board_id=? AND id=? AND status='published' LIMIT 1").bind(instance.board_id,postId).first();
    if(!post)return boardJson(instance,{error:'not_found'},404);
    const owns=clean(post.author_person_id,160)===who.personId;
    if(!owns&&!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const body=await parseBody(request)||{},name=clean(body.name,240),url=safeAttachmentUrl(body.url),mimeType=clean(body.mimeType,120),sizeBytes=Math.max(0,Math.min(100000000,Number(body.sizeBytes)||0));
    if(!name||!url)return boardJson(instance,{error:'attachment_name_and_https_url_required'},400);
    const stamp=now();
    const result=await env.DB.prepare(`INSERT INTO ekodi_board_attachments(board_id,post_id,uploader_person_id,name,url,mime_type,size_bytes,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,'active',?,?)`).bind(instance.board_id,postId,who.personId,name,url,mimeType,sizeBytes,stamp,stamp).run();
    const id=Number(result?.meta?.last_row_id||0);
    await audit(env,instance,who,'attachment.create','attachment',id,{postId,name});
    return boardJson(instance,{ok:true,id,postId,name,url},201);
  }
  const attachmentMatch=sub.match(/^\/api\/attachments\/(\d+)$/);
  if(method==='DELETE'&&attachmentMatch){
    if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
    const id=Number(attachmentMatch[1]);
    const attachment=await env.DB.prepare("SELECT uploader_person_id FROM ekodi_board_attachments WHERE board_id=? AND id=? AND status='active' LIMIT 1").bind(instance.board_id,id).first();
    if(!attachment)return boardJson(instance,{error:'not_found'},404);
    const owns=clean(attachment.uploader_person_id,160)===who.personId;
    if(!owns&&!who.manage)return boardJson(instance,{error:'forbidden'},403);
    await env.DB.prepare("UPDATE ekodi_board_attachments SET status='deleted',updated_at=? WHERE board_id=? AND id=?").bind(now(),instance.board_id,id).run();
    await audit(env,instance,who,'attachment.delete','attachment',id);
    return boardJson(instance,{ok:true});
  }
  const commentItemMatch=sub.match(/^\/api\/comments\/(\d+)$/);
  if(commentItemMatch&&['PATCH','DELETE'].includes(method)){
    if(!who.authenticated)return boardJson(instance,{error:'authentication_required'},401);
    const id=Number(commentItemMatch[1]);
    const existing=await env.DB.prepare("SELECT * FROM ekodi_board_comments WHERE board_id=? AND id=? AND status='published' LIMIT 1").bind(instance.board_id,id).first();
    if(!existing)return boardJson(instance,{error:'not_found'},404);
    const owns=clean(existing.author_person_id,160)===who.personId;
    if(!owns&&!who.manage)return boardJson(instance,{error:'forbidden'},403);
    if(method==='DELETE'){
      await env.DB.prepare("UPDATE ekodi_board_comments SET status='deleted',updated_at=? WHERE board_id=? AND id=?").bind(now(),instance.board_id,id).run();
      await audit(env,instance,who,'comment.delete','comment',id);
      return boardJson(instance,{ok:true});
    }
    const body=await parseBody(request)||{},comment=clean(body.body??existing.body,5000);
    if(!comment)return boardJson(instance,{error:'body_required'},400);
    await env.DB.prepare('UPDATE ekodi_board_comments SET body=?,updated_at=? WHERE board_id=? AND id=?').bind(comment,now(),instance.board_id,id).run();
    await audit(env,instance,who,'comment.edit','comment',id);
    return boardJson(instance,{ok:true});
  }
  if(method==='GET'&&sub==='/api/snapshots'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const rows=await env.DB.prepare('SELECT id,reason,created_by,created_at FROM ekodi_board_snapshots WHERE board_id=? ORDER BY id DESC LIMIT 50').bind(instance.board_id).all();
    return boardJson(instance,{items:rows.results||[]});
  }
  if(method==='POST'&&sub==='/api/snapshots'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const body=await parseBody(request)||{},reason=clean(body.reason||'manual.backup',120);
    const snapshotId=await snapshotBoard(env,instance,who,reason);
    await audit(env,instance,who,'snapshot.create','snapshot',snapshotId,{reason});
    return boardJson(instance,{ok:true,snapshotId},201);
  }
  if(method==='GET'&&sub==='/api/config')return boardJson(instance,{siteId:instance.site_id,visibility:instance.visibility,allowAnonymousWrite:false,commentsEnabled:Number(instance.comments_enabled)===1});
  if(method==='PATCH'&&sub==='/api/config'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const body=await parseBody(request)||{};
    const visibility=['public','members'].includes(lower(body.visibility))?lower(body.visibility):instance.visibility;
    if(body.allowAnonymousWrite!==undefined&&body.allowAnonymousWrite!==false)return boardJson(instance,{error:'anonymous_writes_disabled'},400);
    const anonymous=0; // Legacy DB flag is write-disabled and normalized by authorized config updates.
    const comments=body.commentsEnabled===undefined?Number(instance.comments_enabled):(body.commentsEnabled?1:0);
    await env.DB.prepare('UPDATE ekodi_board_instances SET visibility=?,allow_anonymous_write=?,comments_enabled=?,updated_at=? WHERE board_id=?')
      .bind(visibility,anonymous,comments,now(),instance.board_id).run();
    await audit(env,instance,who,'config.update','board',instance.board_id,{visibility,anonymous,comments});
    return boardJson(instance,{ok:true});
  }
  if(method==='GET'&&sub==='/api/export'){
    if(!who.manage)return boardJson(instance,{error:'forbidden'},403);
    const [posts,comments,memberships,categories,postCategories,attachments]=await Promise.all([
      env.DB.prepare('SELECT * FROM ekodi_board_posts WHERE board_id=? ORDER BY id').bind(instance.board_id).all(),
      env.DB.prepare('SELECT * FROM ekodi_board_comments WHERE board_id=? ORDER BY id').bind(instance.board_id).all(),
      env.DB.prepare('SELECT person_id,role,status,created_at,updated_at FROM ekodi_board_memberships WHERE board_id=? ORDER BY person_id').bind(instance.board_id).all(),
      env.DB.prepare('SELECT * FROM ekodi_board_categories WHERE board_id=? ORDER BY sort_order,name').bind(instance.board_id).all(),
      env.DB.prepare('SELECT * FROM ekodi_board_post_categories WHERE board_id=? ORDER BY post_id,category_id').bind(instance.board_id).all(),
      env.DB.prepare('SELECT * FROM ekodi_board_attachments WHERE board_id=? ORDER BY id').bind(instance.board_id).all(),
    ]);
    return boardJson(instance,{schemaVersion:3,board:{boardId:instance.board_id,siteId:instance.site_id,tenantSlug:instance.tenant_slug,status:instance.status,config:instance.config_json},posts:posts.results||[],comments:comments.results||[],memberships:memberships.results||[],categories:categories.results||[],postCategories:postCategories.results||[],attachments:attachments.results||[]});
  }
  return boardJson(instance,{error:'not_found'},404);
}

export const EKODI_SITE_BOARD=Object.freeze({
  version:'1.2.0',
  canonicalSuffix:'/board',
  aiIndependent:true,
  siteScoped:true,
  exportable:true,
  sharedPlatformDependency:'authentication_identity_only',
  boardLocalAuthorization:true,
  lifecycleDestructiveReauth:true,
  coreOperations:Object.freeze(['list','read','create','edit','delete','comments','comment-edit','comment-delete','categories','attachments','search','config','snapshot','export','membership-bootstrap','membership-list','membership-upsert','membership-revoke','lifecycle-cancel','lifecycle-delete','lifecycle-restore']),
});
