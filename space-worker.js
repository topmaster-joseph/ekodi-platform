import {applyManagedMissionHistory,linkMissionHistory,mergeMissionHistory} from './mission-history-events.js';
import { MISSION_ASSEMBLY_2026 } from './space/ekodimission-assembly-2026.data.js';
import { routeMissionTripApi, routeMissionTripPage } from './mission-trip-route.js';
import { realtimeTenant } from './realtime-tenant-registry.js';
import { isMissionCanonicalPath, missionRuntimePath, missionPublicReferences } from './mission-public-path.js';
import { handleMissionActivityEditor, MISSION_ACTIVITY_EDITOR_PATH } from './mission-activity-editor-api.js';
import { renderMissionChristmas2026 } from './mission-christmas-2026-page.js';
import { cooperationRoute, renderCooperationPage } from './christmas-2026-cooperation-hub.js';
import { christmasVideoCsp } from './christmas-2026-videos.js';
import { loadOrderSheets } from './christmas-2026-order-sheets.js';
import { routeChristmasMessage, CHRISTMAS_MESSAGE_API } from './christmas-2026-message.js';
import { invitationImageResponse } from './christmas-2026-invitation-gallery.js';
import { tenantLivePage } from './tenant-live-page.js';
import { isPublicWorkspacePath, workspaceRouteFromPublicPath, workspaceSlugFromPublicPath } from './workspace-route-policy.js';
import { renderStorefrontPage, storefrontCss } from './storefront-page.js';
import { isHomepageSubscriptionSlug, renderHomepageSubscriptionSite, fetchHomepageSite } from './homepage-subscription-site.js';
import { serveHomepagePhoto } from './homepage-photo.js';
import { HOMEPAGE_AI_ROUTE, serveHomepageAiRefresh } from './homepage-ai-update.js';
import { CHURCH_PREVIEW_HERO_ROUTE, serveChurchPreviewHero } from './church-preview-hero.js';
const HOMEPAGE_PHOTO_ROUTE=/^\/(hp-[a-z0-9]{8})\/photo\/(hero|g1|g2)$/;
import { renderBbqCheonggyePage, bbqCheonggyeCss, bbqCheonggyeQrScript } from './bbq-cheonggye-site.js';
import { renderBbqcgOrderPortal, bbqcgOrderPortalCss, bbqcgOrderClientScript } from './bbqcg-order-portal.js';
import { renderBbqcgServiceStandards, bbqcgServiceStandardsCss, bbqcgPublicResourceDownload, bbqcgHomeWithResources } from './bbqcg-service-standards.js';
import { renderJadamStorefrontPage, jadamStorefrontCss } from './jadam-storefront.js';
import { renderRestaurantStorefrontPage, restaurantStorefrontCss } from './restaurant-storefront.js';
import { renderStoreQrOrderPage, storeQrOrderCss, storeQrOrderScript, storeQrOrderQrScript, isStoreQrOrderSlug } from './store-qr-order.js';
import { isOrganizationWorkspaceSlug, renderOrganizationPublicPage, organizationPublicCss } from './organization-public-page.js';
import { renderBnslovePublicPage, bnslovePublicCss } from './bnslove-public-page.js';
import { renderMokdaeHumunPublicPage, renderMokdaehumunMyPage, isMokdaehumunMyPath, mokdaehumunAssetPath } from './mokdaehumun-public-page.js';
import { isMnuBizWorkspaceSlug, renderMnuBizPublicPage, mnubizPublicCss } from './mnubiz-public-page.js';
import { isMnuBizSuncheonPath, renderMnuBizSuncheonPage } from './mnubiz-suncheon-page.js';
import { isMnuBizYeosuPath, renderMnuBizYeosuPage, YEOSU_BASE } from './mnubiz-yeosu-page.js';
import { isMnuBizMembersPath, isMnuBizMembersAsset, renderMnuBizMembersPage, isMnuBizNetworkAlias, mnubizNetworkRedirect } from './mnubiz-members-page.js';
import { injectEkodiShell } from './ekodi-shell-injector.js';
import { routeVolunteer } from './volunteer-module.js';
import { routeTravel } from './travel-hub.js';
import { routeGuroPetitionStaging } from './guro-petition-staging.js';
import { routeGuroPetitionProduction } from './guro-petition-production-runtime.js';
import { runGuroPetitionRetention } from './guro-petition-retention.js';

const BBQCG_MENU_PHOTO=/^\/bbqcg\/assets\/menu\/\d{2,8}\.webp$/;
const GURO_CARTOON=/^\/guro\/cartoon\/(0\d|1[0-3])\.webp$/;
const EKODIMISSION_PREFIX='/ekodimission';
const EKODIMISSION_PUBLIC_ROUTE='ekodimission-public';
const MISSION_EVENT_RECORD_KEY='260926-chuseok-open-table';
const MISSION_EVENT_SLUG='260926-chuseok-open-table';
const MISSION_EVENT_PATH='/ekodimission/apply/260926-open-table';
const MISSION_EVENT_LEGACY_PATHS=new Set(['/ekodimission/activities/260926-chuseok-open-table','/ekodimission/activities/260925-chuseok-open-table','/ekodimission/activities/2026-chuseok-open-table']);
const MISSION_EVENT_APPLICATION_API=`/ekodimission/api/activities/${MISSION_EVENT_RECORD_KEY}/applications`;
const MISSION_TRIP_RECORD_KEY='261003-autumn-community-trip';
const MISSION_TRIP_PATH='/ekodimission/apply/261003-autumn-trip';
const MISSION_NAJU_PATH='/ekodimission/activities/261010-naju-yeongsan';
const MISSION_TRIP_APPLICATION_API=`/ekodimission/api/activities/${MISSION_TRIP_RECORD_KEY}/applications`;
const MISSION_TRIP_CONTENT_API=`/ekodimission/api/activities/${MISSION_TRIP_RECORD_KEY}/content`;
const MISSION_TRIP_COLLAB_PATH='/ekodimission/edit/261003-autumn-trip';
const MISSION_COLLAB_API='/ekodimission/api/collab';
const MISSION_ADMIN_ACTIVITY_RPC_API='/ekodimission/api/admin/activity-rpc';
const MISSION_ADMIN_ME_API='/ekodimission/api/admin/me';
const MISSION_ADMIN_ACTIVITY_RPCS=new Set(['mission_christmas_2026_admin_settings','mission_christmas_2026_publish','mission_christmas_2026_admin_snapshot','activity_admin_snapshot','activity_admin_update_participation','activity_admin_add_participant','activity_admin_share_status','activity_admin_create_share','activity_admin_revoke_share','activity_admin_upsert_media_link','activity_admin_hide_media_link','activity_admin_payment_snapshot','activity_admin_update_payment','activity_admin_message_recipients','activity_admin_record_message','activity_admin_message_history','superadmin_participation_me','activity_superadmin_delete_participation','ekodi_points_operator_award_attendance','community_coop_admin_partners','community_coop_admin_save_partner']);
const MISSION_SHARE_PATH_RE=/^\/ekodimission\/share\/([A-Za-z0-9_-]{32,200})$/;
const MISSION_ACTIVITY_ARCHIVE_RE=/^\/ekodimission\/activities\/([a-z0-9-]+)\/archive$/;
const MISSION_ACTIVITY_MEDIA_RE=/^\/ekodimission\/api\/activities\/([a-z0-9-]+)\/media$/;
const MISSION_ACTIVITY_MEDIA_UPLOAD_RE=/^\/ekodimission\/api\/activities\/([a-z0-9-]+)\/media-upload$/;
const MISSION_ACTIVITY_MEDIA_FILE_RE=/^\/ekodimission\/media\/([0-9a-f-]{36})$/;
const MISSION_MEDIA_MAX_FILE_BYTES=8*1024*1024;
const MISSION_ACTIVITY_APPLICANTS_RE=/^\/ekodimission\/api\/activities\/([a-z0-9-]+)\/applicants$/;
const MISSION_ACTIVITY_REGISTRATION_RE=/^\/ekodimission\/api\/activities\/([a-z0-9-]+)\/registration$/;
const MISSION_ACTIVITY_APPLICATION_RE=/^\/ekodimission\/api\/activities\/([0-9]{6}-[a-z0-9][a-z0-9-]{2,79})\/applications$/;
// Member-facing pages stay out of search indexes even though the route is public.
const MISSION_NOINDEX_PATHS=new Set(['/ekodimission/my','/ekodimission/presence','/ekodimission/assembly/2026','/ekodimission/community']);
const MISSION_PUBLIC_ADMIN_PATHS=new Set(['/ekodimission/activities',MISSION_EVENT_PATH,MISSION_TRIP_PATH,MISSION_NAJU_PATH]);
const EKODIMISSION_PAGES=new Map([['/ekodimission/my','/ekodimission-my.page'],['/ekodimission/presence','/ekodimission-presence.page'],['/ekodimission','/ekodimission.page'],['/ekodimission/vision','/ekodimission-vision.page'],['/ekodimission/history','/ekodimission-history.page'],['/ekodimission/activities','/ekodimission-activities.page'],['/ekodimission/activities/261010-naju-yeongsan','/ekodimission-naju-festival.page'],[MISSION_EVENT_PATH,'/ekodimission-open-table-apply.page'],['/ekodimission/apply/261003-autumn-trip','/ekodimission-autumn-trip-apply.page'],['/ekodimission/prayer','/ekodimission-prayer.page'],['/ekodimission/participate','/ekodimission-participate.page'],['/ekodimission/partners','/ekodimission-partners.page'],['/ekodimission/stories','/ekodimission-stories.page'],['/ekodimission/give','/ekodimission-give.page'],['/ekodimission/transparency','/ekodimission-transparency.page'],['/ekodimission/contact','/ekodimission-contact.page'],['/ekodimission/devotion','/ekodimission-devotion.page'],['/ekodimission/assembly/2026','/ekodimission-assembly-2026.page'],['/ekodimission/community','/ekodimission-community.page']]);
const EKODIMISSION_ASSETS=new Map([['/ekodimission/assets/my.js','/ekodimission-my.js'],['/ekodimission/assets/my.css','/ekodimission-my.css'],['/ekodimission/assets/christmas-2026-prep-01.jpg','/christmas-2026-prep-01.jpg'],['/ekodimission/assets/christmas-2026-prep-02.jpg','/christmas-2026-prep-02.jpg'],['/ekodimission/assets/christmas-2026-prep-03.jpg','/christmas-2026-prep-03.jpg'],['/ekodimission/assets/christmas-2026-prep-04.jpg','/christmas-2026-prep-04.jpg'],['/ekodimission/assets/christmas-2026-prep-05.jpg','/christmas-2026-prep-05.jpg'],['/ekodimission/assets/christmas-2026-prep-06.jpg','/christmas-2026-prep-06.jpg'],['/ekodimission/assets/christmas-2026-prep-07.jpg','/christmas-2026-prep-07.jpg'],['/ekodimission/assets/christmas-2026-prep-08.jpg','/christmas-2026-prep-08.jpg'],['/ekodimission/assets/christmas-2026-prep-09.jpg','/christmas-2026-prep-09.jpg'],['/ekodimission/assets/christmas-2026-prep-10.jpg','/christmas-2026-prep-10.jpg'],['/ekodimission/assets/christmas-2026-prep-11.jpg','/christmas-2026-prep-11.jpg'],['/ekodimission/assets/christmas-2026-prep-12.jpg','/christmas-2026-prep-12.jpg'],['/ekodimission/assets/christmas-2026-prep-13.jpg','/christmas-2026-prep-13.jpg'],['/ekodimission/assets/christmas-2026-prep-14.jpg','/christmas-2026-prep-14.jpg'],['/ekodimission/assets/christmas-2026-prep-15.jpg','/christmas-2026-prep-15.jpg'],['/ekodimission/assets/christmas-2026-prep-16.jpg','/christmas-2026-prep-16.jpg'],['/ekodimission/assets/christmas-2026-prep-17.jpg','/christmas-2026-prep-17.jpg'],['/ekodimission/assets/christmas-2026-prep-18.jpg','/christmas-2026-prep-18.jpg'],['/ekodimission/assets/christmas-2026-prep-19.jpg','/christmas-2026-prep-19.jpg'],['/ekodimission/assets/christmas-2026-prep-20.jpg','/christmas-2026-prep-20.jpg'],['/ekodimission/assets/christmas-2026-prep-21.jpg','/christmas-2026-prep-21.jpg'],['/ekodimission/assets/christmas-2026-prep-22.jpg','/christmas-2026-prep-22.jpg'],['/ekodimission/assets/christmas-2026-prep-23.jpg','/christmas-2026-prep-23.jpg'],['/ekodimission/assets/christmas-2026-prep-24.jpg','/christmas-2026-prep-24.jpg'],['/ekodimission/assets/christmas-2026-prep-25.jpg','/christmas-2026-prep-25.jpg'],['/ekodimission/assets/christmas-2026-prep-26.jpg','/christmas-2026-prep-26.jpg'],['/ekodimission/assets/christmas-2026-prep-27.jpg','/christmas-2026-prep-27.jpg'],['/ekodimission/assets/christmas-2026-prep-28.jpg','/christmas-2026-prep-28.jpg'],['/ekodimission/assets/christmas-2026-prep-29.jpg','/christmas-2026-prep-29.jpg'],['/ekodimission/assets/christmas-2026-prep-30.jpg','/christmas-2026-prep-30.jpg'],['/ekodimission/assets/christmas-2026-prep-31.jpg','/christmas-2026-prep-31.jpg'],['/ekodimission/assets/christmas-2026-prep-32.jpg','/christmas-2026-prep-32.jpg'],['/ekodimission/assets/christmas-2026-prep-33.jpg','/christmas-2026-prep-33.jpg'],['/ekodimission/assets/christmas-2026-prep-34.jpg','/christmas-2026-prep-34.jpg'],['/ekodimission/assets/christmas-2026-prep-35.jpg','/christmas-2026-prep-35.jpg'],['/ekodimission/assets/christmas-2026-prep-meeting.mp4','/christmas-2026-prep-meeting.mp4'],['/ekodimission/assets/christmas-2026-prep-meeting-poster.jpg','/christmas-2026-prep-meeting-poster.jpg'],['/ekodimission/assets/christmas-2026-hero.jpg','/christmas-2026-hero.jpg'],['/ekodimission/assets/christmas-2026-campaign.css','/christmas-2026-campaign.css'],['/ekodimission/assets/christmas-2026-messages.js','/christmas-2026-messages.js'],['/ekodimission/assets/christmas-2026-character-worship.jpg','/christmas-2026-character-worship.jpg'],['/ekodimission/assets/christmas-2026-character-table.jpg','/christmas-2026-character-table.jpg'],['/ekodimission/assets/christmas-2026-character-mascot.jpg','/christmas-2026-character-mascot.jpg'],['/ekodimission/assets/christmas-2026-character-card.jpg','/christmas-2026-character-card.jpg'],['/ekodimission/assets/christmas-2026-character-interpretation.jpg','/christmas-2026-character-interpretation.jpg'],['/ekodimission/assets/christmas-2026-character-safety.jpg','/christmas-2026-character-safety.jpg'],['/ekodimission/assets/christmas-2026-character-partnership.jpg','/christmas-2026-character-partnership.jpg'],['/ekodimission/assets/christmas-2026.js','/ekodimission-christmas-2026.js'],['/ekodimission/assets/presence.js','/ekodimission-presence.js'],['/ekodimission/assets/presence.css','/ekodimission-presence.css'],['/ekodimission/assets/presence-operator.js','/ekodimission-presence-operator.js'],['/ekodimission/assets/site.css','/ekodimission.css'],['/ekodimission/assets/site.js','/ekodimission.js'],['/ekodimission/assets/saturday.js','/ekodimission-saturday.js'],['/ekodimission/assets/participation.js','/ekodimission-participation.js'],['/ekodimission/assets/participation.css','/ekodimission-participation.css'],['/ekodimission/assets/home-photo.js','/ekodimission-home-photo.js'],['/ekodimission/assets/saturday-history.js','/ekodimission-saturday-history.js'],['/ekodimission/assets/activity-editor.js','/ekodimission-activity-editor.js'],['/ekodimission/assets/shell.css','/ekodimission-shell.css'],['/ekodimission/assets/shell.js','/ekodimission-shell.js'],['/ekodimission/assets/mission-table-hero.svg','/mission-table-hero.svg'],['/ekodimission/assets/open-table-hero-260926.svg','/open-table-hero-260926.svg'],['/ekodimission/assets/open-table-meal-260925.jpg','/open-table-meal-260925.jpg'],['/ekodimission/assets/share.css','/ekodimission-share.css'],['/ekodimission/assets/collab.css','/ekodimission-collab.css'],['/ekodimission/assets/collab.js','/ekodimission-collab.js'],['/ekodimission/assets/archive.js','/ekodimission-archive.js'],['/ekodimission/assets/assembly.css','/ekodimission-assembly.css'],['/ekodimission/assets/assembly.js','/ekodimission-assembly.js'],['/ekodimission/assets/tiers.js','/ekodimission-tiers.js'],['/ekodimission/assets/tiers.css','/ekodimission-tiers.css'],['/ekodimission/assets/community.js','/ekodimission-community.js'],['/ekodimission/assets/post-share.js','/ekodimission-post-share.js'],['/ekodimission/assets/community.css','/ekodimission-community.css'],['/ekodimission/assets/mission-trip.js','/ekodimission-mission-trip.js'],['/ekodimission/assets/mission-trip.css','/ekodimission-mission-trip.css']]);
function normalizedMissionPath(pathname){const clean=String(pathname||'').replace(/\/+$/,'');return clean||'/'}
function publishMissionHtml(html){
  // Mission owns its public UI. Keep the shared admin-capability shell, but suppress
  // the platform AI-entry overlay, whose inline style is blocked by strict CSP.
  return String(html||'')
    .replace(/<html\b(?![^>]*\bdata-ekodi-user-ai-entry\b)/i,'<html data-ekodi-user-ai-entry="off"')
    // The mission header is already one shared two-row layout; the platform header grammar would split it on injected pages only.
    .replace(/<html\b(?![^>]*\bdata-ekodi-header-standard\b)/i,'<html data-ekodi-header-standard="off"')
    .replace(/<meta name="robots" content="noindex,nofollow,noarchive">/gi,'<meta name="robots" content="index,follow">')
    .replace(/<div class="review-banner">[\s\S]*?<\/div>/i,'');
}
function brandSiteResponse(response){response.headers.set('x-ekodi-independent-site','true');response.headers.set('x-ekodi-site-class','brand-site');response.headers.set('x-ekodi-workspace','ekodimission');response.headers.set('x-ekodi-publication-status','published');return response;}
const MISSION_SHARE_STATUS_LABEL=Object.freeze({applied:'신청',waitlist:'대기',confirmed:'확정',attended:'참석',no_show:'불참',cancelled:'취소'});
function missionShareDate(value){
  if(!value)return '';
  const date=new Date(value);if(Number.isNaN(date.getTime()))return '';
  return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(date);
}
function missionShareResponse(env,html,status=200){
  const response=withHeaders(env,new Response(missionPublicReferences(html),{status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}}),'ekodimission-share');
  response.headers.set('x-ekodi-independent-site','true');
  response.headers.set('x-ekodi-site-class','brand-site');
  response.headers.set('x-ekodi-workspace','ekodimission');
  response.headers.set('x-ekodi-publication-status','private-share');
  response.headers.set('x-robots-tag','noindex, nofollow, noarchive');
  return response;
}
function missionShareUnavailable(env,status=404){
  return missionShareResponse(env,'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>공유 링크 확인 | EKODI</title><link rel="stylesheet" href="/ekodimission/assets/share.css"></head><body><main class="mission-share-page"><p class="mission-share-kicker">EKODI MISSION · READ ONLY</p><h1>사용할 수 없는 공유 링크입니다.</h1><p class="mission-share-meta">링크가 만료되었거나 공유가 중지되었을 수 있습니다. 행사 관리자에게 새 링크를 요청해 주세요.</p></main></body></html>',status);
}
function renderMissionShareHtml(data){
  const activity=data?.activity||{},share=data?.share||{},policy=share?.field_policy||{},participants=Array.isArray(data?.participants)?data.participants:[];
  const showName=policy.name!==false,showStatus=policy.status!==false,showParty=policy.party_size!==false;
  const headers=['<th scope="col">연번</th>',showName?'<th scope="col">이름</th>':'',showStatus?'<th scope="col">상태</th>':'',showParty?'<th scope="col">인원</th>':''].join('');
  const rows=participants.map(item=>'<tr><td>'+htmlText(item?.seq||'')+'</td>'+(showName?'<td>'+htmlText(item?.name||'-')+'</td>':'')+(showStatus?'<td>'+htmlText(MISSION_SHARE_STATUS_LABEL[item?.status]||item?.status||'-')+'</td>':'')+(showParty?'<td>'+htmlText(item?.party_size||1)+'</td>':'')+'</tr>').join('');
  const start=missionShareDate(activity.starts_at),end=missionShareDate(activity.ends_at),venue=String(activity.venue||'').trim();
  const meta=[start,end&&end!==start?'종료 '+end:'',venue].filter(Boolean).map(htmlText).join(' · ');
  const expiry=missionShareDate(share.expires_at);
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>'+htmlText(activity.title||'신청자 명단')+' · 읽기전용</title><link rel="stylesheet" href="/ekodimission/assets/share.css"></head><body><main class="mission-share-page"><p class="mission-share-kicker">EKODI MISSION · READ ONLY SHARE</p><h1>'+htmlText(activity.title||'신청자 명단')+'</h1><p class="mission-share-meta">'+(meta||'행사 신청자 명단')+'</p><div class="mission-share-notice">이 페이지는 읽기전용 공유본입니다. 전화번호·이메일·역할·후속관리·내부 메모는 포함하지 않습니다.</div><div class="mission-share-table-wrap"><table class="mission-share-table"><thead><tr>'+headers+'</tr></thead><tbody>'+(rows||'<tr><td class="mission-share-empty" colspan="'+(1+Number(showName)+Number(showStatus)+Number(showParty))+'">표시할 신청자가 없습니다.</td></tr>')+'</tbody></table></div><p class="mission-share-footer">공유 만료: '+htmlText(expiry||'관리자 설정 시각')+' · 이 링크는 만료되거나 관리자가 중지하면 더 이상 열리지 않습니다.</p></main></body></html>';
}
async function routeMissionShare(request,env,token){
  if(!['GET','HEAD'].includes(request.method))return missionShareUnavailable(env,405);
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return missionShareUnavailable(env,503);
  try{
    const upstream=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/activity_public_share_snapshot`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify({p_token:token})});
    if(!upstream.ok)return missionShareUnavailable(env,upstream.status>=500?503:404);
    const data=await upstream.json().catch(()=>null);
    if(!data?.ok)return missionShareUnavailable(env,404);
    const html=renderMissionShareHtml(data);
    return missionShareResponse(env,request.method==='HEAD'?null:html,200);
  }catch{return missionShareUnavailable(env,503)}
}
async function missionSupabaseRpc(env,rpc,args){
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return {ok:false,status:503,data:{error:'activity_data_unavailable',message:'활동 데이터 연결을 확인해 주세요.'}};
  try{
    const upstream=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${encodeURIComponent(rpc)}`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(args||{})});
    const raw=await upstream.text();let data={};try{data=raw?JSON.parse(raw):{}}catch{data={}}
    return {ok:upstream.ok,status:upstream.status,data};
  }catch{return {ok:false,status:503,data:{error:'activity_data_unavailable',message:'활동 데이터 연결을 확인해 주세요.'}}}
}
async function routeMissionTripContent(request,env){
  if(!['GET','HEAD'].includes(request.method))return json(env,{error:'method_not_allowed'},405);
  const result=await missionSupabaseRpc(env,'activity_collab_public_snapshot',{p_workspace_slug:'ekodimission',p_activity_key:MISSION_TRIP_RECORD_KEY});
  if(!result.ok)return json(env,{error:'activity_content_unavailable',message:'게시된 여행계획을 불러오지 못했습니다.'},result.status>=500?503:404);
  return json(env,result.data,200);
}
async function routeMissionCollabApi(request,env){
  if(request.method!=='POST')return json(env,{error:'method_not_allowed',message:'POST 요청만 허용됩니다.'},405);
  const url=new URL(request.url);const origin=String(request.headers.get('origin')||'');
  if(url.hostname==='ekodi.kr'&&origin&&origin!=='https://ekodi.kr')return json(env,{error:'origin_not_allowed'},403);
  const length=Number(request.headers.get('content-length')||0);if(length>70000)return json(env,{error:'payload_too_large'},413);
  const body=await request.json().catch(()=>null);const action=String(body?.action||'');const token=String(body?.token||'');
  if(!/^[A-Za-z0-9_-]{32,200}$/.test(token))return json(env,{error:'invalid_link',message:'올바른 공동편집 링크로 접속해 주세요.'},403);
  let rpc='',args={p_token:token};
  if(action==='snapshot')rpc='activity_collab_share_snapshot';
  else if(action==='update'){rpc='activity_collab_update';args={p_token:token,p_editor_name:String(body?.editorName||'').slice(0,80),p_content:body?.content&&typeof body.content==='object'?body.content:{},p_expected_revision:Number(body?.expectedRevision||0)}}
  else if(action==='publish'){rpc='activity_collab_publish';args={p_token:token,p_editor_name:String(body?.editorName||'').slice(0,80),p_expected_revision:Number(body?.expectedRevision||0)}}
  else return json(env,{error:'invalid_action',message:'지원하지 않는 공동편집 요청입니다.'},400);
  const result=await missionSupabaseRpc(env,rpc,args);
  if(!result.ok){
    const detail=String(result.data?.message||result.data?.details||'');
    const forbidden=/COLLAB_(LINK_INVALID|EDIT_FORBIDDEN|PUBLISH_FORBIDDEN)/.test(detail);
    return json(env,{error:forbidden?'collab_forbidden':'collab_unavailable',message:forbidden?'공동편집 링크가 만료되었거나 권한이 없습니다.':'공동편집 요청을 처리하지 못했습니다.'},forbidden?403:(result.status>=500?503:400));
  }
  return json(env,result.data,200);
}
async function routeMissionCollabPage(request,env){
  if(!['GET','HEAD'].includes(request.method))return withHeaders(env,new Response('Method Not Allowed',{status:405}),'ekodimission-collab');
  const target=new URL(request.url);target.pathname='/ekodimission-trip-collab.page';target.search='';target.hash='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),request));const headers=new Headers(asset.headers);
  headers.set('content-type','text/html; charset=utf-8');headers.set('cache-control','no-store');headers.delete('content-length');
  const html=missionPublicReferences(await asset.text());const response=withHeaders(env,new Response(request.method==='HEAD'?null:html,{status:asset.status,headers}),'ekodimission-collab');
  response.headers.set('x-ekodi-independent-site','true');response.headers.set('x-ekodi-workspace','ekodimission');response.headers.set('x-ekodi-publication-status','private-edit');response.headers.set('x-robots-tag','noindex, nofollow, noarchive');return response;
}

// ACTIVITY-APPLICANTS-001: masking happens inside the database function; this route only relays its result.
async function routeMissionActivityApplicants(request,env,activityKey){
  if(!['GET','HEAD'].includes(request.method))return json(env,{ok:false,error:'method_not_allowed'},405);
  const result=await missionSupabaseRpc(env,'activity_public_applicants',{p_workspace_slug:'ekodimission',p_activity_key:activityKey});
  const response=result.ok&&result.data?.ok?json(env,result.data,200):json(env,{ok:false,error:result.ok?'activity_not_found':'applicants_unavailable'},result.ok?404:503);
  response.headers.set('x-robots-tag','noindex, nofollow, noarchive');return response;
}
async function routeMissionActivityRegistration(request,env,activityKey){
  if(!['GET','HEAD'].includes(request.method))return json(env,{error:'method_not_allowed'},405);
  const result=await missionSupabaseRpc(env,'activity_public_registration_status',{p_workspace_slug:'ekodimission',p_activity_key:activityKey});
  if(!result.ok||!result.data?.ok)return json(env,{ok:false,error:'activity_not_found'},404);
  return json(env,result.data,200);
}
function missionHex(bytes){return [...bytes].map(v=>v.toString(16).padStart(2,'0')).join('')}
function missionBytesToBase64(bytes){
  let binary='';const chunk=0x8000;
  for(let offset=0;offset<bytes.length;offset+=chunk)binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+chunk,bytes.length)));
  return btoa(binary);
}
function missionDetectedImageMime(bytes){
  if(bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return'image/jpeg';
  if(bytes.length>=8&&bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47&&bytes[4]===0x0d&&bytes[5]===0x0a&&bytes[6]===0x1a&&bytes[7]===0x0a)return'image/png';
  if(bytes.length>=12&&String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&String.fromCharCode(...bytes.subarray(8,12))==='WEBP')return'image/webp';
  if(bytes.length>=6){const sig=String.fromCharCode(...bytes.subarray(0,6));if(sig==='GIF87a'||sig==='GIF89a')return'image/gif'}
  if(bytes.length>=12&&String.fromCharCode(...bytes.subarray(4,8))==='ftyp'){
    const brand=String.fromCharCode(...bytes.subarray(8,12)).toLowerCase();
    if(['heic','heix','hevc','hevx'].includes(brand))return'image/heic';
    if(['mif1','msf1','heif'].includes(brand))return'image/heif';
  }
  return'';
}
function missionSafeFilename(value){
  const name=String(value||'photo').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim();
  return(name||'photo').slice(0,180);
}
async function routeMissionActivityMediaUpload(request,env,activityKey){
  if(request.method!=='POST')return json(env,{ok:false,error:'method_not_allowed'},405);
  const url=new URL(request.url),origin=String(request.headers.get('origin')||'');
  if(url.hostname==='ekodi.kr'&&origin&&origin!=='https://ekodi.kr')return json(env,{ok:false,error:'origin_not_allowed'},403);
  if(!env.STORAGE?.fetch)return json(env,{ok:false,error:'storage_unavailable',message:'사진 직접 업로드를 사용할 수 없습니다. 아래 링크 등록을 이용해 주세요.'},503);
  const length=Number(request.headers.get('content-length')||0);
  if(length&&length>MISSION_MEDIA_MAX_FILE_BYTES+524288)return json(env,{ok:false,error:'payload_too_large',message:'사진 한 장은 8MB 이하만 올릴 수 있습니다.'},413);
  const form=await request.formData().catch(()=>null);
  const file=form?.get('file'),submittedBy=String(form?.get('name')||'').trim().slice(0,80),title=String(form?.get('title')||'').trim().slice(0,160),rawPhash=String(form?.get('phash')||'').trim().toLowerCase();
  // Public archives are immediately viewable: explicit uploader publication consent is required server-side.
  if(form?.get('publicConsent')!=='true')return json(env,{ok:false,error:'media_public_consent_required',message:'공개 게시 권리와 사진 속 인물의 공개 동의를 먼저 확인해 주세요.'},400);
  if(!(file instanceof File))return json(env,{ok:false,error:'file_required',message:'사진 파일을 선택해 주세요.'},400);
  if(file.size<=0||file.size>MISSION_MEDIA_MAX_FILE_BYTES)return json(env,{ok:false,error:'invalid_file_size',message:'사진 한 장은 8MB 이하만 올릴 수 있습니다.'},413);
  const bytes=new Uint8Array(await file.arrayBuffer());
  const detected=missionDetectedImageMime(bytes);
  if(!detected)return json(env,{ok:false,error:'unsupported_media_type',message:'JPG, PNG, WebP, GIF, HEIC 사진만 올릴 수 있습니다.'},415);
  const declared=String(file.type||'').toLowerCase();
  if(declared&&declared.startsWith('image/')&&declared!==detected&&!(declared==='image/heif'&&detected==='image/heic')&&!(declared==='image/heic'&&detected==='image/heif')){
    return json(env,{ok:false,error:'media_signature_mismatch',message:'파일 형식과 실제 사진 데이터가 일치하지 않습니다.'},415);
  }
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const sha256=missionHex(digest),filename=missionSafeFilename(file.name||'photo'),perceptualHash=/^[0-9a-f]{16}$/.test(rawPhash)?rawPhash:'';
  const reserve=await missionSupabaseRpc(env,'activity_public_reserve_media_upload',{
    p_workspace_slug:'ekodimission',p_activity_key:activityKey,p_sha256:sha256,
    p_title:title||filename,p_original_filename:filename,p_mime_type:detected,p_file_size:file.size,
    p_submitted_by_name:submittedBy,p_perceptual_hash:perceptualHash
  });
  if(!reserve.ok||!reserve.data?.ok)return json(env,{ok:false,error:reserve.data?.error||'upload_reservation_failed',message:'사진 등록 준비에 실패했습니다.'},reserve.status>=500?503:400);
  if(!reserve.data.reserved){
    return json(env,{ok:true,duplicate:true,pending:Boolean(reserve.data.pending),id:reserve.data.id,url:reserve.data.url||'',message:reserve.data.pending?'같은 사진이 이미 업로드 중입니다.':'같은 사진이 이미 등록되어 있어 한 장으로 정리했습니다.'},reserve.data.pending?202:200);
  }
  const mediaId=String(reserve.data.id||''),uploadToken=String(reserve.data.upload_token||'');
  let storageFileId='';
  try{
    const storageResponse=await env.STORAGE.fetch(new Request('https://storage.internal/api/storage/v1/records',{
      method:'POST',headers:{'content-type':'application/json','x-request-id':mediaId},
      body:JSON.stringify({
        spaceId:'ekodimission',serviceId:'media',storageRoute:'media',recordType:'mission_activity_photo',
        createdBy:'public-activity-participant',retentionClass:'permanent',title:filename,mimeType:detected,
        contentBase64:missionBytesToBase64(bytes),sourceModuleId:'ekodimission.activity-archive',
        subfolderPath:'EKODI Mission/Activities/'+activityKey
      })
    }));
    const stored=await storageResponse.json().catch(()=>({}));
    storageFileId=String(stored?.file?.id||'');
    if(!storageResponse.ok||!stored?.ok||!storageFileId)throw new Error(stored?.code||'storage_write_failed');
    const finalize=await missionSupabaseRpc(env,'activity_public_finalize_media_upload',{
      p_workspace_slug:'ekodimission',p_activity_key:activityKey,p_media_id:mediaId,p_upload_token:uploadToken,p_storage_file_id:storageFileId
    });
    if(!finalize.ok||!finalize.data?.ok)throw new Error(finalize.data?.error||'upload_finalize_failed');
    return json(env,{ok:true,duplicate:false,id:mediaId,url:finalize.data.url||'',archive_url:finalize.data.archive_url||'',filename,size:file.size,mime_type:detected},201);
  }catch(error){
    if(storageFileId){
      await env.STORAGE.fetch(new Request('https://storage.internal/api/storage/v1/delete-file',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fileId:storageFileId})})).catch(()=>{});
    }
    await missionSupabaseRpc(env,'activity_public_fail_media_upload',{p_workspace_slug:'ekodimission',p_activity_key:activityKey,p_media_id:mediaId,p_upload_token:uploadToken}).catch(()=>{});
    return json(env,{ok:false,error:'photo_upload_failed',message:'사진 저장에 실패했습니다. 링크 등록은 계속 사용할 수 있습니다.'},503);
  }
}
async function routeMissionActivityMediaFile(request,env,mediaId){
  if(!['GET','HEAD'].includes(request.method))return json(env,{ok:false,error:'method_not_allowed'},405);
  if(!env.STORAGE?.fetch)return json(env,{ok:false,error:'storage_unavailable'},503);
  const ref=await missionSupabaseRpc(env,'activity_public_media_file_ref',{p_media_id:mediaId});
  if(!ref.ok||!ref.data?.ok)return new Response('Not Found',{status:404});
  const fileId=String(ref.data.storage_file_id||'');
  const upstream=await env.STORAGE.fetch(new Request('https://storage.internal/api/storage/v1/files/'+encodeURIComponent(fileId),{method:'GET'}));
  if(!upstream.ok)return new Response('Not Found',{status:upstream.status===404?404:503});
  const headers=new Headers(upstream.headers);
  headers.set('content-type',String(ref.data.mime_type||headers.get('content-type')||'application/octet-stream'));
  headers.set('cache-control','public, max-age=3600, stale-while-revalidate=86400');
  headers.set('x-content-type-options','nosniff');
  headers.set('content-disposition','inline');
  headers.delete('set-cookie');
  return new Response(request.method==='HEAD'?null:upstream.body,{status:200,headers});
}
async function routeMissionActivityMedia(request,env,activityKey){
  if(request.method!=='POST')return json(env,{ok:false,error:'method_not_allowed'},405);
  const url=new URL(request.url);const origin=String(request.headers.get('origin')||'');
  if(url.hostname==='ekodi.kr'&&origin&&origin!=='https://ekodi.kr')return json(env,{ok:false,error:'origin_not_allowed'},403);
  const length=Number(request.headers.get('content-length')||0);if(length>16384)return json(env,{ok:false,error:'payload_too_large'},413);
  const body=await request.json().catch(()=>null);
  if(body?.publicConsent!==true)return json(env,{ok:false,error:'media_public_consent_required',message:'공개 가능한 링크인지, 포함된 인물·저작물의 공개 권한이 있는지 확인해 주세요.'},400);
  const rawUrl=String(body?.url||'').trim();if(!rawUrl)return json(env,{ok:false,error:'url_required',message:'사진·영상 또는 채널 링크를 입력해 주세요.'},400);
  let target;try{target=new URL(rawUrl)}catch{return json(env,{ok:false,error:'invalid_url',message:'올바른 https 링크를 입력해 주세요.'},400)}
  if(target.protocol!=='https:'||target.username||target.password)return json(env,{ok:false,error:'invalid_url',message:'https 링크만 등록할 수 있습니다.'},400);
  target.hash='';
  for(const key of [...target.searchParams.keys()])if(/^utm_/i.test(key)||['fbclid','gclid','si','feature'].includes(key.toLowerCase()))target.searchParams.delete(key);
  target.hostname=target.hostname.toLowerCase();if(target.pathname.length>1)target.pathname=target.pathname.replace(/\/+$/,'');
  const canonical=target.toString();
  const host=target.hostname.replace(/^www\./,'');
  let source='other',type=String(body?.type||'other').trim().toLowerCase();
  if(/youtube\.com$|youtu\.be$/.test(host)){source='youtube';type='video'}
  else if(/facebook\.com$|fb\.watch$/.test(host)){source='facebook'}
  else if(/instagram\.com$/.test(host)){source='instagram'}
  else if(/drive\.google\.com$/.test(host)){source='google_drive'}
  else if(/photos\.app\.goo\.gl$|photos\.google\.com$/.test(host)){source='google_photos';type=type==='other'?'album':type}
  else if(/blog\.|naver\.com$|tistory\.com$/.test(host)){source='blog'}
  const allowed=new Set(['photo','video','album','document','other']);if(!allowed.has(type))type='other';
  const result=await missionSupabaseRpc(env,'activity_public_submit_media_link',{
    p_workspace_slug:'ekodimission',p_activity_key:activityKey,p_media_type:type,
    p_title:String(body?.title||'').trim().slice(0,160),p_url:rawUrl,p_canonical_url:canonical,
    p_source_channel:source,p_submitted_by_name:String(body?.name||'').trim().slice(0,80)
  });
  if(!result.ok)return json(env,{ok:false,error:'media_submit_failed',message:'링크를 저장하지 못했습니다.'},result.status>=500?503:400);
  return json(env,result.data,200);
}
async function routeMissionActivityArchive(request,env,activityKey){
  if(!['GET','HEAD'].includes(request.method))return withHeaders(env,new Response('Method Not Allowed',{status:405}),'ekodimission-archive');
  const result=await missionSupabaseRpc(env,'activity_public_archive_snapshot',{p_workspace_slug:'ekodimission',p_activity_key:activityKey});
  const data=result?.data;
  if(!result.ok||!data?.ok)return withHeaders(env,new Response('Not Found',{status:404}),'ekodimission-archive');
  const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const media=Array.isArray(data.media)?data.media:[];
  const cards=media.length?media.map(item=>{const direct=item.source_channel==='ekodi_storage'&&item.type==='photo',similar=Math.max(0,Number(item.similar_count||0));return '<article class="service-card activity-result-card" data-media-card data-media-id="'+esc(item.id||'')+'"><a href="'+esc(item.url)+'" target="_blank" rel="noopener noreferrer">'+(direct?'<img class="activity-result-photo" src="'+esc(item.url)+'" alt="" loading="lazy" decoding="async">':'')+'<p class="eyebrow">'+esc(String(item.source_channel||item.type||'media').toUpperCase())+'</p><h2>'+esc(item.title||'사진·영상 보기')+'</h2>'+(direct&&similar?'<p class="activity-similar-note">유사 사진 '+esc(similar)+'장 정리됨</p>':'')+'<p>'+(direct?'사진 크게 보기 →':'원문·원본 보기 →')+'</p></a></article>'}).join(''):'<article class="service-card"><h2>아직 등록된 결과가 없습니다.</h2><p>참여자 누구나 아래에서 사진을 직접 올리거나 영상·채널 링크를 함께 모을 수 있습니다.</p></article>';
  const html='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow"><title>'+esc(data.activity?.title||'행사 결과')+' · 사진·영상</title><link rel="stylesheet" href="/ekodimission/assets/site.css"><link rel="stylesheet" href="/ekodimission/assets/shell.css"><script src="/ekodimission/assets/shell.js" defer></script><script src="/ekodimission/assets/archive.js" defer></script></head><body data-activity-archive data-activity-key="'+esc(activityKey)+'"><header class="mission-site-header"><a class="mission-brand" href="/ekodimission"><span class="mission-brand-mark">E</span><span><strong>에코디선교회</strong><small>EKODI MISSION</small></span></a><nav aria-label="주요 메뉴" data-mission-nav></nav></header><main class="subpage"><a class="back" href="/ekodimission/activities">← 활동</a><section class="sub-hero"><p class="eyebrow">ACTIVITY ARCHIVE</p><h1>'+esc(data.activity?.title||'행사 결과')+'</h1><p>'+esc(data.activity?.venue||'')+'</p></section><section aria-labelledby="activity-photo-upload-title"><div class="section-heading"><p class="eyebrow">TOGETHER · UPLOAD</p><h2 id="activity-photo-upload-title">사진 함께 올리기</h2><p>공개 동의가 확인된 사진만 올려 주세요. 업로드한 사진은 공개 목록에 즉시 나타날 수 있습니다. 사진 속 인물의 동의(아동은 보호자 포함)가 없다면 올리지 마세요. 사진 한 장당 8MB 이하입니다.</p></div><form class="apply-form mission-photo-upload" data-photo-upload><div class="field-grid"><label><span>사진 선택 *</span><input name="photos" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" multiple required></label><label><span>이름 또는 닉네임</span><input name="name" maxlength="80" placeholder="선택"></label></div><label class="check-row mission-media-consent"><input type="checkbox" name="publicConsent" value="true" required><span>필수 · 이 사진을 공개 게시할 권리가 있으며, 알아볼 수 있는 인물(미성년자는 보호자 포함)의 홈페이지 공개 동의를 확인했습니다. 업로드 즉시 공개될 수 있습니다.</span></label><button class="apply-submit" type="submit">선택한 사진 올리기</button><p class="share-status" data-photo-status aria-live="polite"></p></form></section><section aria-labelledby="activity-media-add-title"><div class="section-heading"><p class="eyebrow">CHANNEL LINKS</p><h2 id="activity-media-add-title">동영상·채널 링크 추가</h2><p>공개가 허용된 YouTube·Facebook·Instagram·Google Photos·Drive 등의 자료 링크만 등록해 주세요. 접근 제한이 있거나 무단 공유된 자료는 등록하지 마세요.</p></div><form class="apply-form" data-media-submit><div class="field-grid"><label><span>원본 링크 *</span><input name="url" type="url" inputmode="url" required placeholder="https://..."></label><label><span>제목</span><input name="title" maxlength="160" placeholder="예: 공동체 여행 영상"></label><label><span>이름 또는 닉네임</span><input name="name" maxlength="80" placeholder="선택"></label><label><span>종류</span><select name="type"><option value="other">자동/기타</option><option value="photo">사진</option><option value="album">사진 모음</option><option value="video">동영상</option><option value="document">문서</option></select></label></div><label class="check-row mission-media-consent"><input type="checkbox" name="publicConsent" value="true" required><span>필수 · 공개가 허용된 링크이며, 포함된 인물·저작물의 공개 권한을 확인했습니다. 공개 페이지에 즉시 노출될 수 있습니다.</span></label><button class="apply-submit" type="submit">링크 등록</button><p class="share-status" data-media-status aria-live="polite"></p></form></section><section><div class="section-heading"><p class="eyebrow">CURATED RESULTS</p><h2>정리된 활동 결과</h2></div><div class="service-grid" data-media-list>'+cards+'</div></section></main></body></html>';
  const response=withHeaders(env,new Response(request.method==='HEAD'?null:html,{status:200,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'index, follow'}}),'ekodimission-archive');
  return brandSiteResponse(response);
}

async function routeMissionAdminMe(request,env){
  if(request.method!=='GET')return json(env,{ok:false,error:'method_not_allowed',message:'GET 요청만 허용됩니다.'},405);
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return json(env,{ok:false,error:'activity_gateway_unavailable',message:'행사 관리 데이터 연결을 확인해 주세요.'},503);
  const authorization=String(request.headers.get('authorization')||'');
  if(!authorization.toLowerCase().startsWith('bearer '))return json(env,{ok:false,authenticated:false,error:'authentication_required'},401);
  try{
    const upstream=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/current_site_activity_contexts`,{
      method:'POST',
      headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization,'content-type':'application/json','cache-control':'no-store'},
      body:'{}'
    });
    const raw=await upstream.json().catch(()=>[]);
    if(!upstream.ok){
      const response=json(env,{ok:false,authenticated:false,error:'authentication_required'},upstream.status===401?401:403);
      response.headers.set('x-ekodi-activity-admin-auth','mission-public-admin-v1');
      return response;
    }
    const contexts=Array.isArray(raw)?raw:[];
    const context=contexts.find(item=>String(item?.tenant||'').trim().toLowerCase()==='ekodimission')||null;
    const role=String(context?.authorization_role||'').trim().toLowerCase();
    if(!context||!['tenant_admin','store_owner','platform_admin'].includes(role)){
      const response=json(env,{ok:false,authenticated:true,error:'ACTIVITY_ADMIN_FORBIDDEN'},403);
      response.headers.set('x-ekodi-activity-admin-auth','mission-public-admin-v1');
      return response;
    }
    const response=json(env,{
      ok:true,
      authenticated:true,
      workspace:'ekodimission',
      authorizationRole:role,
      activityRole:String(context?.activity_role||'').trim().toLowerCase(),
      permissions:{activities:true,payments:true,messages:true,media:true}
    });
    response.headers.set('x-ekodi-activity-admin-auth','mission-public-admin-v1');
    return response;
  }catch{
    const response=json(env,{ok:false,error:'activity_gateway_upstream_unavailable'},503);
    response.headers.set('x-ekodi-activity-admin-auth','mission-public-admin-v1');
    return response;
  }
}

async function routeMissionAdminActivityRpc(request,env){
  if(request.method!=='POST')return json(env,{error:'method_not_allowed',message:'POST 요청만 허용됩니다.'},405);
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return json(env,{error:'activity_gateway_unavailable',message:'행사 관리 데이터 연결을 확인해 주세요.'},503);
  const authorization=String(request.headers.get('authorization')||'');
  if(!authorization.toLowerCase().startsWith('bearer '))return json(env,{error:'authentication_required',message:'관리자 로그인이 필요합니다.'},401);
  const payload=await request.json().catch(()=>null),rpc=String(payload?.rpc||'').trim(),args=payload?.args&&typeof payload.args==='object'&&!Array.isArray(payload.args)?payload.args:{};
  if(!MISSION_ADMIN_ACTIVITY_RPCS.has(rpc))return json(env,{error:'activity_rpc_not_allowed',message:'허용되지 않은 행사 관리 요청입니다.'},400);
  try{
    const upstream=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${encodeURIComponent(rpc)}`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization,'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(args)});
    const raw=await upstream.text();let data={};try{data=raw?JSON.parse(raw):{}}catch{data={}}
    if(!upstream.ok){
      const detail=String(data?.message||data?.error||'');const code=String(data?.code||data?.error||'');
      const schemaMissing=code==='PGRST202'||/Could not find the function/i.test(detail);
      const response=json(env,{error:schemaMissing?'activity_schema_not_ready':(code||'activity_rpc_failed'),message:schemaMissing?'행사 공유 기능의 데이터 준비가 완료되지 않았습니다. 잠시 후 다시 시도해 주세요.':(detail||'행사 관리 요청을 처리하지 못했습니다.')},schemaMissing?503:upstream.status);
      response.headers.set('x-ekodi-activity-gateway','mission-admin-v1');response.headers.set('x-ekodi-activity-schema',schemaMissing?'missing':'ready');return response;
    }
    const response=json(env,data,200);response.headers.set('x-ekodi-activity-gateway','mission-admin-v1');response.headers.set('x-ekodi-activity-schema','ready');return response;
  }catch{
    const response=json(env,{error:'activity_gateway_upstream_unavailable',message:'행사 관리 데이터 연결을 확인해 주세요.'},503);response.headers.set('x-ekodi-activity-gateway','mission-admin-v1');return response;
  }
}
// Owner decision 2026-12-11: worship and celebration-meal pre-registration closes 2026-12-23 (KST).
// Cancellations stay possible; outreach sessions keep their own per-session availability.
export const CHRISTMAS_MAIN_REGISTRATION_DEADLINE='2026-12-23T23:59:59+09:00';
export function christmasMainRegistrationClosed(keys,cancel,now=Date.now()){
  return cancel!==true&&now>Date.parse(CHRISTMAS_MAIN_REGISTRATION_DEADLINE)&&Array.isArray(keys)&&keys.some(k=>/^261225-christmas-(?:worship|open-table)$/.test(String(k)));
}
async function routeChristmasGuestApplication(request,env,claim=false){
  const respond=(body,status=200)=>{const r=json(env,body,status);r.headers.set('cache-control','private, no-store');return r;};
  if(request.method!=='POST')return respond({ok:false,error:'method_not_allowed'},405);
  if(request.headers.get('origin')!=='https://ekodi.kr')return respond({ok:false,error:'origin_not_allowed'},403);
  if(!String(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return respond({ok:false,error:'invalid_content_type'},415);
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return respond({ok:false,error:'application_unavailable'},503);
  let b;try{const raw=await request.text();if(raw.length>8192)return respond({ok:false,error:'payload_too_large'},413);b=JSON.parse(raw)}catch{return respond({ok:false,error:'invalid_json'},400)}
  if(!b||typeof b!=='object'||Array.isArray(b))return respond({ok:false,error:'invalid_fields'},400);
  const authorization=String(request.headers.get('authorization')||'');
  let args,rpc;
  if(claim){
    if(!/^Bearer [^\s]+$/i.test(authorization))return respond({ok:false,error:'authentication_required'},401);
    if(typeof b.receipt!=='string'||!/^[a-f0-9]{48}$/.test(b.receipt))return respond({ok:false,error:'CLAIM_INVALID'},400);
    rpc='mission_christmas_2026_claim';args={p_receipt:b.receipt};
  }else{
    if(authorization)return respond({ok:false,error:'use_member_application'},400);
    if(!Array.isArray(b.keys)||b.keys.length<1||b.keys.length>17||!b.keys.every(k=>typeof k==='string'&&/^(?:261225-christmas-(?:worship|open-table|cooperation)|2612(?:18|19|20|21|22|23|24)-christmas-outreach-(?:am|pm))$/.test(k)))return respond({ok:false,error:'invalid_activity'},400);
    if(typeof b.name!=='string'||!b.name.trim()||b.name.length>80||typeof b.email!=='string'||b.email.length>254||!b.email.trim()||typeof(b.phone??'')!=='string'||String(b.phone??'').length>40||!Number.isInteger(b.partySize)||b.partySize<1||b.partySize>20||!['participant','mascot','card','interpretation','safety','support'].includes(b.role)||typeof(b.note??'')!=='string'||String(b.note??'').length>500||b.consent!==true||b.cancel===true||b.website)return respond({ok:false,error:'invalid_fields'},400);
    if(b.keys.includes('261225-christmas-cooperation')&&(b.keys.length!==1||!/^기관·단체: [^\n]+\n협력 내용: .+/.test(b.note||'')))return respond({ok:false,error:'invalid_cooperation'},400);
    if(christmasMainRegistrationClosed(b.keys,b.cancel))return respond({ok:false,error:'APPLICATION_CLOSED',reason:'registration_deadline'},409);
    rpc='mission_christmas_2026_guest_apply';args={p_keys:[...new Set(b.keys)],p_name:b.name.trim(),p_email:b.email.trim(),p_phone:String(b.phone||'').trim(),p_party_size:b.partySize,p_role:b.role,p_note:String(b.note||''),p_consent:true,p_website:''};
  }
  try{
    const headers={apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json','cache-control':'no-store'};if(claim)headers.authorization=authorization;
    const upstream=await fetch(env.SUPABASE_URL+'/rest/v1/rpc/'+rpc,{method:'POST',headers,body:JSON.stringify(args)});
    const d=await upstream.json().catch(()=>null);
    if(!upstream.ok){const known=['CLAIM_INVALID','CLAIM_REVIEW_REQUIRED','CHRISTMAS_AUTH_REQUIRED','APPLICATION_CLOSED','GUEST_RATE_LIMIT','INVALID_FIELDS','INVALID_ACTIVITY','INVALID_COOPERATION','PRIVACY_CONSENT_REQUIRED','CHRISTMAS_CAPACITY_EXCEEDED'];const code=known.find(x=>String(d?.message||'').includes(x));return respond({ok:false,error:code||'application_unavailable'},upstream.status===401?401:code==='GUEST_RATE_LIMIT'?429:code?409:503);}
    if(d?.ok!==true||!Array.isArray(d.applications)||(!claim&&!/^[a-f0-9]{48}$/.test(d.receipt||'')))return respond({ok:false,error:'application_unavailable'},503);
    return respond({ok:true,...(!claim?{receipt:d.receipt}:{}),applications:d.applications.map(a=>({activity_key:a.activity_key,status:a.status,party_size:a.party_size}))});
  }catch{return respond({ok:false,error:'application_unavailable'},503)}
}

async function routeChristmasMemberApplication(request,env){
  if(!['GET','POST'].includes(request.method))return json(env,{ok:false,error:'method_not_allowed'},405);
  if(request.method==='POST'&&request.headers.get('origin')!=='https://ekodi.kr')return json(env,{ok:false,error:'origin_not_allowed'},403);
  const authorization=String(request.headers.get('authorization')||'');
  if(!/^Bearer [^\s]+$/i.test(authorization))return json(env,{ok:false,error:'authentication_required'},401);
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return json(env,{ok:false,error:'application_unavailable'},503);
  let args={},rpc='mission_christmas_2026_my_applications',memberContact='';
  if(request.method==='POST'){
    if(!String(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return json(env,{ok:false,error:'invalid_content_type'},415);
    let raw;try{raw=await request.text()}catch{return json(env,{ok:false,error:'invalid_json'},400)}
    if(raw.length>8192)return json(env,{ok:false,error:'payload_too_large'},413);
    let b;try{b=JSON.parse(raw)}catch{return json(env,{ok:false,error:'invalid_json'},400)}
    if(!Array.isArray(b?.keys)||b.keys.length<1||b.keys.length>17||!b.keys.every(k=>typeof k==='string'&&/^(?:261225-christmas-(?:worship|open-table|cooperation)|2612(?:18|19|20|21|22|23|24)-christmas-outreach-(?:am|pm))$/.test(k)))return json(env,{ok:false,error:'invalid_activity'},400);
    if(!Number.isInteger(b.partySize)||b.partySize<1||b.partySize>20||!['participant','mascot','card','interpretation','safety','support'].includes(b.role))return json(env,{ok:false,error:'invalid_fields'},400);
    if(b.cancel!==true&&b.consent!==true)return json(env,{ok:false,error:'privacy_consent_required'},400);
    if(christmasMainRegistrationClosed(b.keys,b.cancel))return json(env,{ok:false,error:'APPLICATION_CLOSED',reason:'registration_deadline'},409);
    if(b.keys.includes('261225-christmas-cooperation')&&(b.keys.length!==1||(b.cancel!==true&&(typeof b.note!=='string'||b.note.length>500||!/^기관·단체: [^\n]+\n협력 내용: .+/.test(b.note)))))return json(env,{ok:false,error:'invalid_cooperation'},400);
    memberContact=typeof b.contact==='string'?b.contact.trim().slice(0,254):'';
    rpc='mission_christmas_2026_apply';args={p_keys:[...new Set(b.keys)],p_party_size:b.partySize,p_role:b.role,p_note:String(b.note||'').slice(0,500),p_consent:b.consent===true,p_cancel:b.cancel===true};
  }
  try{
    const call=(name,body)=>fetch(env.SUPABASE_URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization,'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(body)});
    let upstream=await call(rpc,args);
    let data=await upstream.json().catch(()=>null);
    // XMAS-LOGIN-CONTACT-001 (2026-12-20): 로그인한 회원인데 연락처가 비어 있으면, 확인된 로그인 이메일을 본인 연락처로 등록하고 한 번만 다시 신청한다.
    if(!upstream.ok&&rpc==='mission_christmas_2026_apply'&&String(data?.message||'').includes('CONTACT_REQUIRED')){
      let ensured=await call('person_ensure_login_email_contact',{}).then(r=>r.ok?r.json():false).catch(()=>false);
      // CHRISTMAS-MEMBER-CONTACT-001: 로그인 이메일을 쓸 수 없으면 회원 양식에서 입력한 연락처 한 칸을 본인 연락처로 저장한다.
            if(ensured!==true&&memberContact)ensured=await call('person_set_own_contact',{p_contact:memberContact}).then(r=>r.ok?r.json():false).catch(()=>false);
      if(ensured===true){upstream=await call(rpc,args);data=await upstream.json().catch(()=>null);}
    }
    if(!upstream.ok){const message=String(data?.message||'');const known=['CHRISTMAS_AUTH_REQUIRED','APPLICATION_CLOSED','CHRISTMAS_CAPACITY_EXCEEDED','CONTACT_REQUIRED','PRIVACY_CONSENT_REQUIRED'];const code=known.find(k=>message.includes(k));return json(env,{ok:false,error:code||'application_unavailable'},code==='CHRISTMAS_AUTH_REQUIRED'||upstream.status===401?401:code?409:503);}
    if(data?.ok!==true||!Array.isArray(data.applications))return json(env,{ok:false,error:'application_unavailable'},503);
    return json(env,{ok:true,applications:data.applications.map(a=>({activity_key:a.activity_key,status:a.status,party_size:a.party_size}))});
  }catch{return json(env,{ok:false,error:'application_unavailable'},503)}
}
const MISSION_ASSEMBLY_API='/ekodimission/api/assembly/2026';
// Member-only assembly materials: the page shell is public (noindex), the data is not.
// A valid EKODI login (central Supabase session) is required; data never ships as a static asset.
export async function routeMissionAssemblyData(request,env,{fetchImpl=fetch}={}){
  const respond=(body,status)=>{const response=json(env,body,status);response.headers.set('cache-control','private, no-store');response.headers.set('x-robots-tag','noindex, nofollow, noarchive');response.headers.set('x-ekodi-route','ekodimission-assembly-data');return response;};
  if(request.method!=='GET')return respond({ok:false,error:'method_not_allowed'},405);
  const authorization=String(request.headers.get('authorization')||'');
  if(!/^bearer\s+\S{20,}$/i.test(authorization))return respond({ok:false,authenticated:false,error:'authentication_required'},401);
  if(!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return respond({ok:false,error:'auth_unavailable'},503);
  let upstream;
  try{upstream=await fetchImpl(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization},cache:'no-store'});}
  catch{return respond({ok:false,error:'auth_unavailable'},503);}
  if(upstream.status===401||upstream.status===403)return respond({ok:false,authenticated:false,error:'authentication_required'},401);
  if(!upstream.ok)return respond({ok:false,error:'auth_unavailable'},503);
  const user=await upstream.json().catch(()=>null);
  if(!user?.id)return respond({ok:false,authenticated:false,error:'authentication_required'},401);
  return respond({ok:true,authenticated:true,assembly:MISSION_ASSEMBLY_2026},200);
}
// Christmas 2026 cooperation hub assets, kept off the shared asset-map line so parallel Mission PRs merge cleanly.
for(const [k,v] of [['/ekodimission/assets/christmas-2026-cooperation.js','/christmas-2026-cooperation.js'],['/ekodimission/assets/christmas-2026-cooperation.css','/christmas-2026-cooperation.css']])EKODIMISSION_ASSETS.set(k,v);
// Special Saturday event (#13091): one public page and its manager screen, both reading the Saturday board API.
const MISSION_SATURDAY_EVENT_PATH='/ekodimission/saturday/2026-12-26',MISSION_SATURDAY_EVENT_MANAGE_PATH=MISSION_SATURDAY_EVENT_PATH+'/manage';
EKODIMISSION_PAGES.set(MISSION_SATURDAY_EVENT_PATH,'/ekodimission-saturday-event.page').set(MISSION_SATURDAY_EVENT_MANAGE_PATH,'/ekodimission-saturday-event-admin.page');
EKODIMISSION_ASSETS.set('/ekodimission/assets/activity-applicants.js','/activity-applicants.js');
for(const name of ['saturday-rsvp.js','saturday-event.js','saturday-event-admin.js','saturday-event.css'])EKODIMISSION_ASSETS.set('/ekodimission/assets/'+name,'/ekodimission-'+name);
MISSION_NOINDEX_PATHS.add(MISSION_SATURDAY_EVENT_MANAGE_PATH);
// Sharing guide of the same Saturday: scripture, meditation, questions, activity and prayer.
EKODIMISSION_PAGES.set(MISSION_SATURDAY_EVENT_PATH+'/share','/ekodimission-saturday-event-share.page');
EKODIMISSION_ASSETS.set('/ekodimission/assets/saturday-event-share.js','/ekodimission-saturday-event-share.js');
// MISSION-MEMBER-REQUESTS-001 (2026-12-27): 회원 등록 신청 승인은 첫 화면이 아니라 마이페이지 「사이트관리」 프레임에서 연다.
const MISSION_MEMBER_REQUESTS_PATH='/ekodimission/members/requests';
EKODIMISSION_PAGES.set(MISSION_MEMBER_REQUESTS_PATH,'/ekodimission-member-requests.page');
MISSION_NOINDEX_PATHS.add(MISSION_MEMBER_REQUESTS_PATH);
// MISSION-HOME-PHOTO-002: 첫 화면 전용 스타일과 실제 활동사진(얼굴이 드러나지 않게 자른 판).
EKODIMISSION_ASSETS.set('/ekodimission/assets/home.css','/ekodimission-home.css');
for(const name of ['hands','neighbor','table'])EKODIMISSION_ASSETS.set('/ekodimission/assets/home-'+name+'.webp','/mission-home-'+name+'.webp');
EKODIMISSION_ASSETS.set('/ekodimission/assets/history.js','/ekodimission-history.js');
// MISSION-HISTORY-EVENTS-001: 활동 페이지에 등록된 행사를 연혁에 합친다. 읽지 못하면 적어 둔 연혁만 보인다.
async function managedMissionHistory(env){
  if(!env.CHURCH_HISTORY?.fetch)return null;
  try{
    const response=await env.CHURCH_HISTORY.fetch(new Request('https://ekodi.kr/api/mission/history',{headers:{accept:'application/json'},signal:AbortSignal.timeout(3000)}));
    const data=response.ok?await response.json():null;
    return data?.ok===true?data:null;
  }catch{return null;}
}
async function withRegisteredMissionEvents(source,request,env){
  const managed=await managedMissionHistory(env),historyHtml=applyManagedMissionHistory(source,managed?.items);
  try{
    const target=new URL(request.url);target.pathname='/ekodimission-activities.page';target.search='';
    const response=await env.ASSETS.fetch(new Request(target.toString()));
    if(!response.ok)return historyHtml;
    const activities=await response.text();
    return linkMissionHistory(mergeMissionHistory(historyHtml,activities,undefined,managed?.hidden||[]),activities);
  }catch{return historyHtml;}
}
async function routeEkodiMission(request,env){
  const url=new URL(request.url);
  const invitation=invitationImageResponse(request);if(invitation)return invitation;
  const coop=cooperationRoute(url.pathname);
  if(coop){
    if(!['GET','HEAD'].includes(request.method))return json(env,{error:'method_not_allowed'},405);
    // The hub stays readable when the catalog is briefly unavailable; only the calendar degrades.
    const catalog=await missionSupabaseRpc(env,'mission_christmas_2026_public_catalog',{});
    // Confirmed + consented partners only (server-filtered); missing schema simply hides the list.
    const partners=coop.page===''?await missionSupabaseRpc(env,'community_coop_public_partners',{p_program_key:'christmas-2026'}).catch(()=>null):null;
    const html=renderCooperationPage(catalog.ok&&catalog.data?.ok===true?catalog.data:{activities:[]},{site:coop.site,page:coop.page,lang:url.searchParams.get('lang')||'ko',partners:partners?.ok&&partners.data?.ok===true&&Array.isArray(partners.data.partners)?partners.data.partners:null});
    const res=brandSiteResponse(withHeaders(env,new Response(request.method==='HEAD'?null:publishMissionHtml(html),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}}),EKODIMISSION_PUBLIC_ROUTE));
    res.headers.set('x-ekodi-christmas-surface',coop.site);res.headers.set('x-ekodi-christmas-cooperation',coop.page||'hub');return res;
  }
  const churchChristmas=url.pathname==='/church/christmas/2026';
  if(churchChristmas||missionRuntimePath(url.pathname)==='/ekodimission/christmas/2026'){
    if(!['GET','HEAD'].includes(request.method))return json(env,{error:'method_not_allowed'},405);
    const [result,orderSheets]=await Promise.all([missionSupabaseRpc(env,'mission_christmas_2026_public_catalog',{}),loadOrderSheets()]);
    if(!result.ok||result.data?.ok!==true)return withHeaders(env,new Response(request.method==='HEAD'?null:'행사 정보를 확인할 수 없습니다.',{status:503,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive'}}),'ekodimission-not-found');
    const html=renderMissionChristmas2026(result.data,{lang:url.searchParams.get('lang')||'ko',site:churchChristmas?'church':'mission',orderSheets});
    if(!html)return withHeaders(env,new Response(request.method==='HEAD'?null:'행사 준비 중입니다.',{status:404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive'}}),'ekodimission-not-found');
    const shared=brandSiteResponse(withHeaders(env,new Response(request.method==='HEAD'?null:publishMissionHtml(html),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}}),EKODIMISSION_PUBLIC_ROUTE));
    shared.headers.set('content-security-policy',christmasVideoCsp(shared.headers.get('content-security-policy')));
    shared.headers.set('x-ekodi-christmas-surface',churchChristmas?'church':'mission');return shared;
  }
  const originalPath=missionRuntimePath(url.pathname);const pathname=MISSION_EVENT_LEGACY_PATHS.has(originalPath)&&isMissionCanonicalPath(url.pathname)?MISSION_EVENT_PATH:originalPath;if(pathname===MISSION_ACTIVITY_EDITOR_PATH)return handleMissionActivityEditor(request,env,{respond:(data,status)=>json(env,data,status),publicRpc:(rpc,args)=>missionSupabaseRpc(env,rpc,args)});if(pathname===MISSION_ASSEMBLY_API)return routeMissionAssemblyData(request,env);if(pathname===MISSION_ADMIN_ME_API)return routeMissionAdminMe(request,env);if(pathname===MISSION_ADMIN_ACTIVITY_RPC_API)return routeMissionAdminActivityRpc(request,env);if(pathname===MISSION_TRIP_CONTENT_API)return routeMissionTripContent(request,env);if(pathname===MISSION_COLLAB_API)return routeMissionCollabApi(request,env);if(pathname===MISSION_TRIP_COLLAB_PATH)return routeMissionCollabPage(request,env);const applicantsMatch=pathname.match(MISSION_ACTIVITY_APPLICANTS_RE);if(applicantsMatch)return routeMissionActivityApplicants(request,env,applicantsMatch[1]);const registrationMatch=pathname.match(MISSION_ACTIVITY_REGISTRATION_RE);if(registrationMatch)return routeMissionActivityRegistration(request,env,registrationMatch[1]);const uploadMatch=pathname.match(MISSION_ACTIVITY_MEDIA_UPLOAD_RE);if(uploadMatch)return routeMissionActivityMediaUpload(request,env,uploadMatch[1]);const mediaFileMatch=pathname.match(MISSION_ACTIVITY_MEDIA_FILE_RE);if(mediaFileMatch)return routeMissionActivityMediaFile(request,env,mediaFileMatch[1]);const mediaMatch=pathname.match(MISSION_ACTIVITY_MEDIA_RE);if(mediaMatch)return routeMissionActivityMedia(request,env,mediaMatch[1]);const archiveMatch=pathname.match(MISSION_ACTIVITY_ARCHIVE_RE);if(archiveMatch)return routeMissionActivityArchive(request,env,archiveMatch[1]);const shareMatch=pathname.match(MISSION_SHARE_PATH_RE);
  if(shareMatch)return routeMissionShare(request,env,shareMatch[1]);
if(MISSION_EVENT_LEGACY_PATHS.has(pathname)){const target=new URL(MISSION_EVENT_PATH+url.search,'https://ekodi.kr');return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-route':'ekodimission-event-canonical','x-ekodi-publication-status':'published'}});}
  if(pathname==='/ekodimission/live'){
    const tenant=realtimeTenant('ekodimission');if(!tenant)return withHeaders(env,new Response('Not Found',{status:404}),'ekodimission-not-found');
    return brandSiteResponse(liveStudioHeaders(withHeaders(env,tenantLivePage(tenant),EKODIMISSION_PUBLIC_ROUTE)));
  }
  // EKODI Mission Trips common module (#12047): /mission/mission-trip[/<slug>] and its API.
  const missionTripApi=await routeMissionTripApi(request,env,pathname,{json:(data,status)=>json(env,data,status)});if(missionTripApi)return missionTripApi;
  const missionTripPage=await routeMissionTripPage(request,env,pathname,{finalize:html=>missionPublicReferences(publishMissionHtml(html)),respond:response=>brandSiteResponse(withHeaders(env,response,EKODIMISSION_PUBLIC_ROUTE))});if(missionTripPage)return missionTripPage;
  const assetPath=EKODIMISSION_PAGES.get(pathname)||EKODIMISSION_ASSETS.get(pathname);
  if(!assetPath)return brandSiteResponse(withHeaders(env,new Response('Not Found',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}}),'ekodimission-not-found'));
  const target=new URL(request.url);target.pathname=assetPath;target.search='';const asset=await env.ASSETS.fetch(new Request(target.toString(),request));
  const isPage=EKODIMISSION_PAGES.has(pathname);let served=asset;
  if(isPage){const headers=new Headers(asset.headers);headers.set('content-type','text/html; charset=utf-8');headers.delete('content-length');const source=await asset.text();const page=pathname==='/ekodimission/history'?await withRegisteredMissionEvents(source,request,env):source;const opening=pathname==='/ekodimission/my'&&['site','admin'].includes(new URL(request.url).searchParams.get('tab')||'');const html=missionPublicReferences(publishMissionHtml(opening?page.replace('<html ','<html data-my-opening="site" '):page));const rendered=pathname==='/ekodimission/presence'?html.replace('content="index,follow"','content="noindex,nofollow,noarchive"'):html;served=new Response(request.method==='HEAD'?null:rendered,{status:asset.status,statusText:asset.statusText,headers});}
  else if(/\.(?:js|css|svg)$/.test(pathname)){const headers=new Headers(asset.headers);headers.delete('content-length');headers.delete('content-encoding');served=new Response(request.method==='HEAD'?null:missionPublicReferences(await asset.text()),{status:asset.status,statusText:asset.statusText,headers});}
  const branded=brandSiteResponse(withHeaders(env,served,EKODIMISSION_ASSETS.has(pathname)?'ekodimission-asset':EKODIMISSION_PUBLIC_ROUTE));
  if(pathname===MISSION_SATURDAY_EVENT_MANAGE_PATH||pathname===MISSION_MEMBER_REQUESTS_PATH){
    // 「사이트관리」 opens this screen in a same-origin frame.
    branded.headers.set('x-frame-options','SAMEORIGIN');
    branded.headers.set('content-security-policy',String(branded.headers.get('content-security-policy')||'').replace("frame-ancestors 'none'","frame-ancestors 'self'"));
  }
  if(MISSION_NOINDEX_PATHS.has(pathname))branded.headers.set('x-robots-tag','noindex, nofollow, noarchive');
  if(isPage&&MISSION_PUBLIC_ADMIN_PATHS.has(pathname)&&typeof HTMLRewriter==='function'){
    return injectEkodiShell(branded,'mission','public',{existingHeader:true,memberGate:'service-owned'});
  }
  return branded;
}

const DEFAULT_PAGE_PROFILE=Object.freeze({
  documentTitle:'운영공간 · EKODI',name:'내 운영공간',kicker:'OPERATING SPACE',
  lead:'로그인 후 내가 운영하거나 참여하는 점포와 조직만 표시합니다.',theme:'default',
  description:'EKODI 점포 운영공간',robots:'noindex,nofollow,noarchive'
});
const STORE_PAGE_PROFILES=Object.freeze({
  jadam:{documentTitle:'자담치킨 목포대점 · EKODI',name:'자담치킨 목포대점',kicker:'CHICKEN STORE USER PAGE',lead:'치킨 메뉴·가격·배달채널을 자담치킨 데이터로만 분리해 운영합니다.',theme:'jadam',description:'자담치킨 목포대점 사용자 운영페이지',robots:'index,follow'},
  pizzamaru:{documentTitle:'피자마루 목포대점 · EKODI',name:'피자마루 목포대점',kicker:'PIZZA STORE USER PAGE',lead:'피자 메뉴·옵션·판매가·배달채널을 피자마루 데이터로만 분리해 운영합니다.',theme:'pizzamaru',description:'피자마루 목포대점 사용자 운영페이지',robots:'index,follow'},
  yogurt:{documentTitle:'요거트퍼플 목포대점 · 메뉴 · 배달주문',name:'요거트퍼플 목포대점',kicker:'YOGURT PURPLE · MOKPO UNIVERSITY',lead:'국립목포대학교 후문, 요거트퍼플 목포대점에서 상큼한 디저트를 만나보세요.',theme:'yogurt',description:'요거트퍼플 목포대점 메뉴·매장안내·배달주문',robots:'index,follow'},
});
function staticPageProfile(pathname){const slug=workspaceSlugFromPublicPath(pathname);return STORE_PAGE_PROFILES[slug]||DEFAULT_PAGE_PROFILE}
async function pageProfile(pathname,env){
  const slug=workspaceSlugFromPublicPath(pathname);
  const fallback=staticPageProfile(pathname);
  if(!slug||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return {profile:fallback,canonicalSlug:slug,status:'active',source:'static',storefront:Boolean(STORE_PAGE_PROFILES[slug])};
  try{
    const response=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/store_user_site_public_profile`,{
      method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({p_slug:slug})
    });
    if(!response.ok)return {profile:fallback,canonicalSlug:slug,status:'active',source:'fallback',storefront:Boolean(STORE_PAGE_PROFILES[slug])};
    const data=await response.json().catch(()=>null);
    if(!data||typeof data!=='object')return {profile:fallback,canonicalSlug:slug,status:'active',source:'fallback',storefront:Boolean(STORE_PAGE_PROFILES[slug])};
    return {profile:{documentTitle:data.document_title||`${data.name||fallback.name} · EKODI`,name:data.name||fallback.name,kicker:data.kicker||fallback.kicker,lead:data.lead||fallback.lead,theme:data.theme||fallback.theme,description:data.description||fallback.description,robots:fallback.robots||'index,follow'},canonicalSlug:data.canonical_slug||slug,status:data.status||'active',source:'store-user-sites',storefront:true};
  }catch{return {profile:fallback,canonicalSlug:slug,status:'active',source:'fallback',storefront:Boolean(STORE_PAGE_PROFILES[slug])}}
}
function htmlText(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}

function securityHeaders(env={}){
  const connect=["'self'",'https://cdn.jsdelivr.net'];
  if(env.SUPABASE_URL){try{connect.push(new URL(env.SUPABASE_URL).origin)}catch{}}
  return {
    'content-security-policy':`default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self'; img-src 'self' data: https:; connect-src ${connect.join(' ')}; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://ekodi.kr; object-src 'none'; upgrade-insecure-requests`,
    'referrer-policy':'no-referrer',
    'x-content-type-options':'nosniff',
    'x-frame-options':'DENY',
    'permissions-policy':'camera=(), microphone=(), geolocation=(), usb=()',
    'x-ekodi-service':'space',
  };
}
// The live page is a broadcast studio: it needs this origin's camera,
// microphone and screen share, speech recognition for interpretation captions,
// and the Cloudflare Stream player for RTMPS-ingested programs. Every other
// mission page keeps the locked-down policy from securityHeaders().
function liveStudioHeaders(response){
  const csp=String(response.headers.get('content-security-policy')||'');
  if(csp&&!/frame-src/.test(csp))response.headers.set('content-security-policy',csp.replace("object-src 'none';","object-src 'none'; frame-src 'self' https://*.cloudflarestream.com; media-src 'self' blob: https:;"));
  response.headers.set('permissions-policy','camera=(self), microphone=(self), display-capture=(self), geolocation=(), usb=()');
  return response;
}
export function withHeaders(env,response,route='asset'){
  const headers=new Headers(response.headers);
  for(const [key,value] of Object.entries(securityHeaders(env)))headers.set(key,value);
  headers.set('x-ekodi-route',route);
  const contentType=headers.get('content-type')||'';
  if(contentType.includes('text/html')){
    headers.set('cache-control','no-store');
    const publicProjection=['space-storefront','space-organization',EKODIMISSION_PUBLIC_ROUTE].includes(route);
    // A renderer may impose a stricter unpublished / unverified content boundary.
    // Never relax an explicit noindex directive to index because of a shared public route.
    const sourceRobots=String(response.headers.get('x-robots-tag')||'');
    const sourceRestrictive=/(^|[,\s])(noindex|nofollow|noarchive)(?=$|[,\s])/i.test(sourceRobots);
    headers.set('x-robots-tag',publicProjection&&!sourceRestrictive?'index, follow':'noindex, nofollow, noarchive');
  }else if(!headers.has('cache-control'))headers.set('cache-control','public, max-age=300');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
function json(env,data,status=200){return withHeaders(env,new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}}),'api')}
function missionApplicationError(message=''){
  const text=String(message||'');
  if(text.includes('APPLICATION_CLOSED'))return ['application_closed','신청이 마감되었습니다.',409];
  if(text.includes('PRIVACY_CONSENT_REQUIRED'))return ['privacy_consent_required','개인정보 수집·이용 동의가 필요합니다.',400];
  if(text.includes('INVALID_NAME'))return ['invalid_name','이름을 확인해 주세요.',400];
  if(text.includes('INVALID_PHONE'))return ['invalid_phone','연락처를 확인해 주세요.',400];
  if(text.includes('INVALID_EMAIL'))return ['invalid_email','이메일 주소를 확인해 주세요.',400];
  if(text.includes('INVALID_PARTY_SIZE'))return ['invalid_party_size','참여 인원을 확인해 주세요.',400];
  return ['application_unavailable','신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.',503];
}
async function submitMissionEventApplication(request,env,eventKey=MISSION_EVENT_RECORD_KEY,eventSlug=MISSION_EVENT_SLUG){
  if(request.method==='OPTIONS')return withHeaders(env,new Response(null,{status:204,headers:{allow:'POST, OPTIONS','cache-control':'no-store'}}),'ekodimission-application-api');
  if(request.method!=='POST')return json(env,{ok:false,error:'method_not_allowed'},405);
  const url=new URL(request.url);const origin=String(request.headers.get('origin')||'');
  if(url.hostname==='ekodi.kr'&&origin&&origin!=='https://ekodi.kr')return json(env,{ok:false,error:'origin_not_allowed'},403);
  const length=Number(request.headers.get('content-length')||0);if(length>16384)return json(env,{ok:false,error:'payload_too_large'},413);
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return json(env,{ok:false,error:'application_storage_unavailable'},503);
  let body;try{body=await request.json();}catch{return json(env,{ok:false,error:'invalid_json'},400)}
  const name=String(body?.name||'').trim();const phone=String(body?.phone||'').trim();const email=String(body?.email||'').trim();const partySize=Number(body?.partySize||1);
  if(!name||name.length>80)return json(env,{ok:false,error:'invalid_name',message:'이름을 확인해 주세요.'},400);
  if(phone.replace(/[^0-9+]/g,'').length<8||phone.length>40)return json(env,{ok:false,error:'invalid_phone',message:'연락처를 확인해 주세요.'},400);
  if(!Number.isInteger(partySize)||partySize<1||partySize>20)return json(env,{ok:false,error:'invalid_party_size',message:'참여 인원을 확인해 주세요.'},400);
  if(body?.privacyConsent!==true)return json(env,{ok:false,error:'privacy_consent_required',message:'개인정보 수집·이용 동의가 필요합니다.'},400);
  const rpcBody={p_event_key:eventKey,p_name:name,p_phone:phone,p_email:email,p_party_size:partySize,p_language:String(body?.language||'ko').slice(0,24),p_dietary:String(body?.dietary||'').slice(0,500),p_note:String(body?.note||'').slice(0,2000),p_photo_consent:body?.photoConsent===true,p_privacy_consent:true,p_website:String(body?.website||'').slice(0,200)};
  try{
    const upstream=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/mission_submit_event_application`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(rpcBody)});
    const data=await upstream.json().catch(()=>null);
    if(!upstream.ok){const [error,message,status]=missionApplicationError(data?.message||data?.details||'');return json(env,{ok:false,error,message},status);}
    if(!data?.ok||!data?.application_id)return json(env,{ok:false,error:'application_persistence_unverified',message:'신청 저장을 확인하지 못했습니다. 다시 신청해 주세요.'},503);
    return json(env,{ok:true,eventKey:eventSlug,applicationId:data.application_id,message:'신청이 접수되었습니다.'},200);
  }catch{return json(env,{ok:false,error:'application_unavailable',message:'신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'},503)}
}
async function publicSiteChrome(slug){
  try{const r=await fetch(`https://ekodi.kr/workspace-api/v1/site-chrome/public?subject_key=${encodeURIComponent(slug)}`,{headers:{accept:'application/json'},signal:AbortSignal.timeout(5000)});if(!r.ok)return null;const data=await r.json().catch(()=>null);return data&&typeof data==='object'?data:null}catch{return null}
}
async function publicStorefront(slug,env){
  if(env.DATA_ENABLED!=='true'||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return null;
  try{
    const response=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/store_public_storefront`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({p_slug:slug})});
    if(!response.ok)return null;
    const data=await response.json().catch(()=>null);
    return data&&typeof data==='object'?data:null;
  }catch{return null}
}
function runtimeConfig(env){
  const dataEnabled=env.DATA_ENABLED==='true'&&Boolean(env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY);
  return {dataEnabled,dataMode:env.DATA_MODE||'isolated-staging',supabaseUrl:dataEnabled?env.SUPABASE_URL:'',supabasePublishableKey:dataEnabled?env.SUPABASE_PUBLISHABLE_KEY:'',workspaceApi:dataEnabled?`${env.SUPABASE_URL}/functions/v1/workspace-api`:'',authUrl:'https://ekodi.kr/auth/?site=space',canonicalOrigin:'https://ekodi.kr',routeModel:['/{slug}','/{slug}/{service}'],memberNamespaceRequired:false,identityModel:'path -> slug(locator) -> workspace_id -> relationship/policy -> role -> capability'};
}
function authRedirect(request,env){
  const current=new URL(request.url);
  const target=new URL('https://ekodi.kr/auth/?site=space');
  const requested=current.searchParams.get('return_to');
  let trusted='https://ekodi.kr/space/';
  try{
    const candidate=new URL(requested||'');
    if(candidate.protocol==='https:'&&candidate.hostname==='ekodi.kr'&&!candidate.username&&!candidate.password&&!/^\/(?:admin|auth|api|mcp|webhooks)(?:\/|$)/i.test(candidate.pathname)){
      candidate.hash='';trusted=candidate.href;
    }
  }catch{}
  target.searchParams.set('return_to',trusted);
  return withHeaders(env,Response.redirect(target.href,302),'auth-start');
}
async function appShell(request,env,route='space-home',profile=DEFAULT_PAGE_PROFILE){
  const target=new URL(request.url);target.pathname='/';target.search='';target.hash='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),request));
  const contentType=asset.headers.get('content-type')||'';
  if(!contentType.includes('text/html'))return withHeaders(env,asset,route);
  let html=await asset.text();
  const tokens={
    '__SPACE_PAGE_DOCUMENT_TITLE__':profile.documentTitle,
    '__SPACE_PAGE_NAME__':profile.name,
    '__SPACE_PAGE_KICKER__':profile.kicker,
    '__SPACE_PAGE_LEAD__':profile.lead,
    '__SPACE_PAGE_THEME__':profile.theme,
    '__SPACE_PAGE_DESCRIPTION__':profile.description,
    '__SPACE_PAGE_ROBOTS__':profile.robots||'noindex,nofollow,noarchive',
    '__SPACE_PUBLIC_CLASS__':profile.theme==='yogurt'?'':'hidden',
    '__SPACE_INTERNAL_CLASS__':profile.theme==='yogurt'?'hidden':'',
  };
  for(const [token,value] of Object.entries(tokens))html=html.replaceAll(token,htmlText(value));
  const headers=new Headers(asset.headers);headers.delete('content-length');headers.delete('content-encoding');headers.delete('etag');
  return withHeaders(env,new Response(html,{status:asset.status,statusText:asset.statusText,headers}),route);
}

export default{
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    // 홈페이지 구독 사이트의 맞춤 실사 연출 사진(공개 사이트·3자리만, 엣지 캐시 1년).
    const hpPhoto=url.pathname.match(HOMEPAGE_PHOTO_ROUTE);
    if(hpPhoto)return serveHomepagePhoto(request,env,hpPhoto[1],hpPhoto[2],{fetchSite:fetchHomepageSite});
    // 홈페이지구독AI: 자료등록 저장 후 고객 본인 토큰으로 글 자동 업데이트(2026-12-29).
    const hpAi=url.pathname.match(HOMEPAGE_AI_ROUTE);
    if(hpAi)return serveHomepageAiRefresh(request,env,hpAi[1],{waitUntil:ctx?.waitUntil?.bind(ctx)});
    // 사전 구축 교회 미리보기의 지역 경관 대표 사진(미리보기 토큰으로만, 2026-12-30).
    const chHero=url.pathname.match(CHURCH_PREVIEW_HERO_ROUTE);
    if(chHero)return serveChurchPreviewHero(request,env,chHero[1],{waitUntil:ctx?.waitUntil?.bind(ctx)});
    // BBQ 무안청계점 menu thumbnails: HQ official photos stored same-origin (owner-approved 2026-12-12).
    if(BBQCG_MENU_PHOTO.test(url.pathname)&&['GET','HEAD'].includes(request.method)){
      const file=url.pathname.replace('/bbqcg/assets/menu/','/store-menu/bbqcg/');
      const asset=await env.ASSETS.fetch(new Request(new URL(file,url.origin),{method:request.method}));
      if(asset.ok)return new Response(request.method==='HEAD'?null:asset.body,{status:200,headers:{'content-type':'image/webp','cache-control':'public, max-age=2592000','x-content-type-options':'nosniff','x-ekodi-route':'bbqcg-menu-photo'}});
      return new Response('Not found',{status:404,headers:{'content-type':'text/plain; charset=utf-8','x-ekodi-route':'bbqcg-menu-photo'}});
    }
    // Public cartoon cuts for the Guro petition overview (owner-approved material, no personal data).
    if(GURO_CARTOON.test(url.pathname)&&['GET','HEAD'].includes(request.method)){
      const asset=await env.ASSETS.fetch(new Request(new URL(url.pathname,url.origin),{method:request.method}));
      if(asset.ok)return new Response(request.method==='HEAD'?null:asset.body,{status:200,headers:{'content-type':'image/webp','cache-control':'public, max-age=86400','x-content-type-options':'nosniff','x-ekodi-route':'guro-petition-runtime'}});
    }
    const guroStaging=await routeGuroPetitionStaging(request,env);
    if(guroStaging)return guroStaging;
    const guroProduction=await routeGuroPetitionProduction(request,env);
    if(guroProduction)return guroProduction;
    // Bundled data modules (e.g. member-only assembly data) are never served as files, even if an asset upload slipped.
    if(/\.data\.js$/i.test(url.pathname))return withHeaders(env,new Response('Not Found',{status:404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}}),'space-private-data');
    // EKODI Travel hub (#12047 step 1): canonical /travel, read-only hub; trips stay on their host sites.
    if(/^\/travel(?:\/|$)/.test(url.pathname)){
      const response=await routeTravel(request,env,{json,withHeaders});
      if(request.method==='GET'&&response.status===200&&String(response.headers.get('content-type')||'').includes('text/html')&&typeof HTMLRewriter==='function'){
        return injectEkodiShell(response,'ekodi','public',{existingHeader:true,memberGate:'service-owned'});
      }
      return response;
    }
    // Reusable, tenant-scoped Volunteer service; canonical /volunteer is direct, never a redirect.
    if(/^\/volunteer(?:\/|$)/.test(url.pathname)){
      const response=await routeVolunteer(request,env,{json,withHeaders});
      if(request.method==='GET'&&response.status===200&&String(response.headers.get('content-type')||'').includes('text/html')&&typeof HTMLRewriter==='function'){
        return injectEkodiShell(response,'ekodi','public',{existingHeader:true,memberGate:'service-owned'});
      }
      return response;
    }
    const legacyAlias=url.hostname.toLowerCase()==='space.ekodi.kr';
    const canonicalRedirect=()=>{
      const target=new URL(url.pathname+url.search,'https://ekodi.kr');
      return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-legacy-alias':'space.ekodi.kr'}});
    };
    // An irreversible URL hard cutover: neither redirect nor alias the retired BBQ path.
    if(/^\/bbqcheonggye(?:\/|$)/i.test(url.pathname)){
      return withHeaders(env,new Response(request.method==='HEAD'?null:'이 주소는 사용하지 않습니다.',{
        status:410,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive'}
      }),'space-gone');
    }
    if(url.pathname==='/church/christmas/2026'||cooperationRoute(url.pathname)?.site==='church')return routeEkodiMission(request,env);
    const christmasPath=missionRuntimePath(url.pathname);
    if(christmasPath===CHRISTMAS_MESSAGE_API)return routeChristmasMessage(request,env);
    if(christmasPath==='/ekodimission/api/christmas/2026/guest')return routeChristmasGuestApplication(request,env);
    if(christmasPath==='/ekodimission/api/christmas/2026/claim')return routeChristmasGuestApplication(request,env,true);
    if(christmasPath==='/ekodimission/api/christmas/2026/applications')return routeChristmasMemberApplication(request,env);
    const missionApplicationMatch=missionRuntimePath(url.pathname).match(MISSION_ACTIVITY_APPLICATION_RE);
    if(missionApplicationMatch)return submitMissionEventApplication(request,env,missionApplicationMatch[1],missionApplicationMatch[1]);
    if(missionRuntimePath(url.pathname)===MISSION_TRIP_CONTENT_API)return routeMissionTripContent(request,env);
    if(missionRuntimePath(url.pathname)===MISSION_COLLAB_API)return routeMissionCollabApi(request,env);
    if(missionRuntimePath(url.pathname)===MISSION_ADMIN_ACTIVITY_RPC_API||missionRuntimePath(url.pathname)===MISSION_ACTIVITY_EDITOR_PATH)return routeEkodiMission(request,env);
    // Public post-event photo/link submissions must reach the Mission media handlers.
    // All body, consent, origin and file signature checks remain inside routeEkodiMission.
    const missionWritePath=missionRuntimePath(url.pathname);
    if(request.method==='POST'&&(MISSION_ACTIVITY_MEDIA_UPLOAD_RE.test(missionWritePath)||MISSION_ACTIVITY_MEDIA_RE.test(missionWritePath)))return routeEkodiMission(request,env);
    // Mission trip member/operator actions: auth, origin and payload checks live in mission-trip-route.js; permissions in Supabase.
    if(request.method==='POST'&&/^\/ekodimission\/api\/mission-trip\/[a-z0-9-]{3,48}$/.test(missionWritePath))return routeEkodiMission(request,env);
    if(['GET','HEAD'].includes(request.method)&&(missionWritePath===EKODIMISSION_PREFIX||missionWritePath.startsWith(EKODIMISSION_PREFIX+'/')))return routeEkodiMission(request,env);
    if(url.pathname==='/health')return json(env,{ok:true,service:'ekodi-space',product:'operating-space',identity:'ekodi-id',workspaceIdentity:'workspace-id',routeModel:['root-slug','workspace-service'],memberNamespaceRequired:false,dataEnabled:runtimeConfig(env).dataEnabled,dataMode:runtimeConfig(env).dataMode});
    if(url.pathname==='/config.js')return withHeaders(env,new Response(`window.EKODI_SPACE_CONFIG=${JSON.stringify(runtimeConfig(env))};`,{headers:{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store'}}),'config');
    if(url.pathname==='/storefront.json'){
      const slug=String(url.searchParams.get('slug')||'').toLowerCase();
      if(!['jadam','pizzamaru','yogurt'].includes(slug))return json(env,{error:'storefront_not_found'},404);
      const data=await publicStorefront(slug,env);
      return data?json(env,data):json(env,{error:'storefront_unavailable'},503);
    }
    if(url.pathname==='/bbqcg/assets/site.css')return withHeaders(env,bbqCheonggyeCss(),'bbqcg-asset');
    if(url.pathname==='/bbqcg/assets/order.css'&&['GET','HEAD'].includes(request.method))return withHeaders(env,bbqcgOrderPortalCss(),'bbqcg-asset');
    if(url.pathname==='/bbqcg/assets/order-client.js'&&['GET','HEAD'].includes(request.method))return withHeaders(env,bbqcgOrderClientScript(),'bbqcg-asset');
    if(url.pathname==='/bbqcg/assets/service-standards.css'&&['GET','HEAD'].includes(request.method))return withHeaders(env,bbqcgServiceStandardsCss(),'bbqcg-asset');
    if(/^\/bbqcg\/resources\/(?:store-promise\.html|qcs-gms-checklist\.csv)$/.test(url.pathname)){
      if(!['GET','HEAD'].includes(request.method))return withHeaders(env,new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}}),'bbqcg-materials');
      if(legacyAlias)return canonicalRedirect();
      const resolved=await pageProfile('/bbqcg',env);
      if(resolved.source!=='store-user-sites'||resolved.status==='paused')return withHeaders(env,new Response('Site unavailable',{status:404,headers:{'cache-control':'no-store'}}),'bbqcg-materials');
      return withHeaders(env,bbqcgPublicResourceDownload(request,url.pathname),'bbqcg-materials');
    }
    if(url.pathname==='/bbqcg/order'){
      if(!['GET','HEAD'].includes(request.method))return withHeaders(env,new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}}),'bbqcg-qr-order');
      if(legacyAlias)return canonicalRedirect();
      const resolved=await pageProfile('/bbqcg',env);
      if(resolved.source!=='store-user-sites'||resolved.status==='paused')return withHeaders(env,new Response('Site unavailable',{status:404,headers:{'cache-control':'no-store'}}),'bbqcg-qr-order');
      return withHeaders(env,await renderBbqcgOrderPortal(request,env),'bbqcg-qr-order');
    }
    if(url.pathname==='/bbqcg/service-guide'){
      if(!['GET','HEAD'].includes(request.method))return withHeaders(env,new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}}),'bbqcg-service-guide');
      if(legacyAlias)return canonicalRedirect();
      const resolved=await pageProfile('/bbqcg',env);
      if(resolved.source!=='store-user-sites'||resolved.status==='paused')return withHeaders(env,new Response('Site unavailable',{status:404,headers:{'cache-control':'no-store'}}),'bbqcg-service-guide');
      return withHeaders(env,renderBbqcgServiceStandards(request),'bbqcg-service-guide');
    }

    if((url.pathname==='/store-order.css'||url.pathname==='/_ekodi/space/store-order.css')&&['GET','HEAD'].includes(request.method))return withHeaders(env,storeQrOrderCss(),'storefront-asset');
    if((url.pathname==='/store-order.js'||url.pathname==='/_ekodi/space/store-order.js')&&['GET','HEAD'].includes(request.method))return withHeaders(env,storeQrOrderScript(),'storefront-asset');
    if((url.pathname==='/store-order-qr.js'||url.pathname==='/_ekodi/space/store-order-qr.js')&&['GET','HEAD'].includes(request.method))return withHeaders(env,storeQrOrderQrScript(),'storefront-asset');
    {
      const qrOrderMatch=url.pathname.match(/^\/([a-z0-9-]+)\/order\/?$/);
      if(qrOrderMatch&&qrOrderMatch[1]!=='bbqcg'&&isStoreQrOrderSlug(qrOrderMatch[1])){
        const qrSlug=qrOrderMatch[1];
        if(!['GET','HEAD'].includes(request.method))return withHeaders(env,new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}}),'store-qr-order');
        const resolved=await pageProfile('/'+qrSlug,env);
        if(resolved.status==='paused')return withHeaders(env,new Response('Site unavailable',{status:404,headers:{'cache-control':'no-store'}}),'store-qr-order');
        return withHeaders(env,await renderStoreQrOrderPage(request,env,qrSlug),'store-qr-order');
      }
    }
    if(url.pathname==='/bbqcg/assets/order-qr.js')return withHeaders(env,bbqCheonggyeQrScript(),'bbqcg-asset');
    if(url.pathname==='/storefront.css'||url.pathname==='/_ekodi/space/storefront.css')return withHeaders(env,restaurantStorefrontCss(),'storefront-asset');
    if(url.pathname==='/jadam-storefront.css'||url.pathname==='/_ekodi/space/jadam-storefront.css')return withHeaders(env,jadamStorefrontCss(),'storefront-asset');
    if(url.pathname==='/restaurant-storefront.css'||url.pathname==='/_ekodi/space/restaurant-storefront.css')return withHeaders(env,restaurantStorefrontCss(),'storefront-asset');
    if(url.pathname==='/mnubiz/assets/site.css')return withHeaders(env,mnubizPublicCss(),'mnubiz-asset');
    if(url.pathname==='/organization.css'||url.pathname==='/_ekodi/space/organization.css')return withHeaders(env,organizationPublicCss(),'organization-asset');

    if(['GET','HEAD'].includes(request.method)&&isMnuBizYeosuPath(url.pathname)){
      return injectEkodiShell(withHeaders(env,renderMnuBizYeosuPage(url.pathname),'mnubiz-yeosu-page'),'community','public',{existingHeader:true});
    }
    if(['GET','HEAD'].includes(request.method)&&[YEOSU_BASE+'/style.css',YEOSU_BASE+'/client.js'].includes(url.pathname)){
      if(!env?.ASSETS?.fetch)return new Response('Asset service unavailable',{status:503,headers:{'cache-control':'no-store'}});
      const out=withHeaders(env,await env.ASSETS.fetch(request),'mnubiz-yeosu-asset');
      out.headers.set('x-content-type-options','nosniff');out.headers.set('cache-control','no-store');
      return out;
    }
    if(['GET','HEAD'].includes(request.method)&&isMnuBizSuncheonPath(url.pathname)){
      return injectEkodiShell(withHeaders(env,renderMnuBizSuncheonPage(url.pathname),'mnubiz-suncheon-page'),'community','public',{existingHeader:true});
    }
    if(['GET','HEAD'].includes(request.method)&&isMnuBizNetworkAlias(url.pathname))return withHeaders(env,mnubizNetworkRedirect(),'mnubiz-network-alias');
    if(['GET','HEAD'].includes(request.method)&&isMnuBizMembersPath(url.pathname)){
      // SITE-MYPAGE-MEMBERS-001: 경영동문회 마이페이지 탭 프레임(?embed=my) — 같은 출처 프레임만 허용, 공통 머리글·바닥글 없이 본문만.
      if(url.searchParams.get('embed')==='my'){
        const out=withHeaders(env,renderMnuBizMembersPage({embed:true}),'mnubiz-members-embed');
        out.headers.set('x-frame-options','SAMEORIGIN');
        out.headers.set('content-security-policy',String(out.headers.get('content-security-policy')||'').replace("frame-ancestors 'none'","frame-ancestors 'self'"));
        return out;
      }
      return injectEkodiShell(withHeaders(env,renderMnuBizMembersPage(),'mnubiz-members-page'),'community','public',{existingHeader:true});
    }
    if(['GET','HEAD'].includes(request.method)&&isMnuBizMembersAsset(url.pathname)){
      if(!env?.ASSETS?.fetch)return new Response('Asset service unavailable',{status:503,headers:{'cache-control':'no-store'}});
      const out=withHeaders(env,await env.ASSETS.fetch(request),'mnubiz-members-asset');
      out.headers.set('x-content-type-options','nosniff');out.headers.set('cache-control','no-store');
      return out;
    }
    if(['GET','HEAD'].includes(request.method)&&['/mnubiz/seminars/suncheon-2026/style.css','/mnubiz/seminars/suncheon-2026/client.js'].includes(url.pathname)){
      if(!env?.ASSETS?.fetch)return new Response('Asset service unavailable',{status:503,headers:{'cache-control':'no-store'}});
      const asset=await env.ASSETS.fetch(request);
      const out=withHeaders(env,asset,'mnubiz-suncheon-asset');
      out.headers.set('x-content-type-options','nosniff');
      if(url.pathname.endsWith('/client.js'))out.headers.set('cache-control','no-store');
      return out;
    }

    if(['GET','HEAD'].includes(request.method)&&isMokdaehumunMyPath(url.pathname))return withHeaders(env,renderMokdaehumunMyPage(),'space-organization');
    if(['GET','HEAD'].includes(request.method)&&mokdaehumunAssetPath(url.pathname)){
      if(!env?.ASSETS?.fetch)return new Response('Asset service unavailable',{status:503,headers:{'cache-control':'no-store'}});
      const target=new URL(request.url);target.pathname=mokdaehumunAssetPath(url.pathname);
      const out=withHeaders(env,await env.ASSETS.fetch(new Request(target,request)),'mokdaehumun-asset');
      out.headers.set('x-content-type-options','nosniff');out.headers.set('cache-control','no-cache, must-revalidate');
      return out;
    }

    if(url.pathname==='/bnslove/site.css'&&['GET','HEAD'].includes(request.method))return withHeaders(env,bnslovePublicCss(),'bnslove-asset');
    if(url.pathname==='/admin'||url.pathname==='/admin/')return Response.redirect('https://ekodi.kr/admin/?route=workspace&source=space',307);
    if(url.pathname==='/auth/start'){
      if(!['GET','HEAD'].includes(request.method))return json(env,{error:'method_not_allowed'},405);
      return authRedirect(request,env);
    }
    if(['GET','HEAD'].includes(request.method)&&(url.pathname==='/pizzamaru/mokpodae'||url.pathname==='/pizzamaru/mokpodae/')){
      const target=new URL('/pizzamaru'+url.search,'https://ekodi.kr');
      return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-workspace-alias':'pizzamaru/mokpodae->pizzamaru'}});
    }
    if(url.pathname==='/yogurtpurple'||url.pathname==='/yogurtpurple/'){
      return withHeaders(env,new Response('<!doctype html><html lang="ko"><meta charset="utf-8"><title>삭제된 주소</title><body><main><h1>삭제된 주소입니다.</h1></main></body></html>',{status:410,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}}),'space-gone');
    }
    if(legacyAlias&&(url.pathname==='/'||url.pathname===''||url.pathname==='/index.html'))return new Response(null,{status:308,headers:{location:'https://ekodi.kr/my/','cache-control':'no-store','x-ekodi-legacy-alias':'space.ekodi.kr'}});
    if(url.pathname==='/'||url.pathname===''||url.pathname==='/index.html')return appShell(request,env,'space-home');
    if(isPublicWorkspacePath(url.pathname)){
      const workspaceRoute=workspaceRouteFromPublicPath(url.pathname);
      if(legacyAlias&&url.pathname!=='/deployment-probe')return canonicalRedirect();
      const resolved=await pageProfile(url.pathname,env);
      const requested=workspaceRoute?.slug||workspaceSlugFromPublicPath(url.pathname);
      if(resolved.canonicalSlug&&requested&&resolved.canonicalSlug!==requested){
        const target=new URL(`/${resolved.canonicalSlug}${url.search}`,'https://ekodi.kr');
        return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-workspace-alias':`${requested}->${resolved.canonicalSlug}`}});
      }
      if(resolved.status==='paused')return withHeaders(env,new Response('<!doctype html><html lang="ko"><meta charset="utf-8"><title>사용자 사이트 일시중지 · EKODI</title><body><main><h1>사용자 사이트가 일시중지되었습니다.</h1><p>운영공간 관리자 설정에서 다시 활성화할 수 있습니다.</p></main></body></html>',{status:404,headers:{'content-type':'text/html; charset=utf-8'}}),'space-paused');
      if(requested==='mokdaehumun'&&!workspaceRoute?.service){
        return withHeaders(env,renderMokdaeHumunPublicPage(request),'space-organization');
      }
      if(requested==='bnslove'&&!workspaceRoute?.service){
        return withHeaders(env,renderBnslovePublicPage(),'space-organization');
      }
      if(isMnuBizWorkspaceSlug(requested)&&workspaceRoute?.service==='community'){
        const target=new URL('/community/', 'https://ekodi.kr');target.searchParams.set('workspace','mnubiz');
        return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-workspace-service':'mnubiz/community'}});
      }
      if(isMnuBizWorkspaceSlug(requested)&&!workspaceRoute?.service){
        const page=withHeaders(env,renderMnuBizPublicPage(),'space-organization');
        return injectEkodiShell(page,'community','public',{existingHeader:true});
      }
      if(isHomepageSubscriptionSlug(requested)&&!workspaceRoute?.service){
        return await renderHomepageSubscriptionSite(request,env,requested);
      }
      if(isOrganizationWorkspaceSlug(requested)&&!workspaceRoute?.service){
        return withHeaders(env,await renderOrganizationPublicPage(request,env,resolved,requested),'space-organization');
      }
      if(requested==='bbqcg'&&!workspaceRoute?.service&&resolved.source==='store-user-sites'){
        return withHeaders(env,await bbqcgHomeWithResources(await renderBbqCheonggyePage(request,env,resolved.profile)),'space-storefront');
      }
      if(resolved.storefront&&!workspaceRoute?.service){
        resolved.chrome=await publicSiteChrome(requested);
        const storefront=requested==='jadam'
          ?await renderJadamStorefrontPage(request,env,resolved,requested)
          :['pizzamaru','yogurt'].includes(requested)
            ?await renderRestaurantStorefrontPage(request,env,resolved,requested)
            :await renderStorefrontPage(request,env,resolved,requested);
        return withHeaders(env,storefront,'space-storefront');
      }
      return appShell(request,env,workspaceRoute?.service?'space-workspace-service':'space-workspace',resolved.profile);
    }
    return withHeaders(env,await env.ASSETS.fetch(request),'space-asset');
  },
  async scheduled(controller,env){
    if(controller.cron==='10 18 * * *')await runGuroPetitionRetention(env);
  }
};
