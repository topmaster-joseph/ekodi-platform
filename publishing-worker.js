import { handlePublishingWorkflow, prepareScheduledPublishing } from './publishing-workflow-api.js';
import { aiFactoryTick } from './publishing-ai-factory.js';
import { injectEkodiShell } from './ekodi-shell-injector.js';
import { handlePrivateReleaseAdmin } from './publishing/human/private-release-api.js';
import { runConfiguredPublishingReleaseTick } from './publishing/human/private-release-scheduler.js';

const SECURITY_HEADERS={
  'x-content-type-options':'nosniff',
  'referrer-policy':'strict-origin-when-cross-origin',
  'permissions-policy':'camera=(), microphone=(), geolocation=()',
};
// 공용 머리말 장치의 기본값에 영상 창 하나만 더한다.
export const HOME_CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: https:; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'";
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...SECURITY_HEADERS}})}
function withHeaders(response){const headers=new Headers(response.headers);for(const [key,value] of Object.entries(SECURITY_HEADERS))headers.set(key,value);return new Response(response.body,{status:response.status,statusText:response.statusText,headers})}

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if (url.pathname.startsWith('/publishing/api/workflow/') || url.pathname.startsWith('/api/workflow/')) return handlePublishingWorkflow(request,env);
    if(url.pathname==='/api/private-releases'||url.pathname.startsWith('/api/private-releases/')){
      const reply=await handlePrivateReleaseAdmin(request,env);
      if(reply)return reply;
    }
    if(url.pathname==='/health')return json({
      ok:true,
      service:'ekodi-publishing',
      publicName:'에코디출판',
      professionalService:true,
      independentPlatform:true,
      modules:['consultation','production','distribution','studio','upaper'],
      identityModel:'person-space-role',
      shell:'v2',
      membership:'universal-free-lazy',
      aiDependency:'optional',
      providerFailureMode:'core',
      adminSeparated:true,
      bookstoreRelationship:'explicit-public-handoff-only',
      privateCrossServiceDataAccess:false,
      externalSubmissionExecution:false
    });
    // PUBLISHING-ADMIN-001 (§12): 출판 고유 관리자 화면. 인증은 공통 EKODI 계정, 권한은 출판 원장 역할(서버)로 판단한다.
    if(url.pathname==='/admin'||url.pathname==='/admin.html')return Response.redirect('https://ekodi.kr/publishing/admin/',308);
    if(url.pathname.startsWith('/admin/')){
      const asset=/\.[a-z0-9]+$/i.test(url.pathname);
      const target=new URL(request.url);if(!asset)target.pathname='/admin/';
      const res=withHeaders(await env.ASSETS.fetch(new Request(target,request)));
      const out=new Response(res.body,res);
      out.headers.set('x-robots-tag','noindex, nofollow, noarchive');out.headers.set('cache-control','no-store');
      return asset?out:injectEkodiShell(out,'publishing','admin');
    }
    if(url.pathname==='/books.json'){
      // Use a private Service Binding: public apex-to-apex fetch can recurse or fail on Workers.
      if(!env?.BOOKS?.fetch)return json({ok:false,error:'PUBLIC_BOOK_CATALOG_UNAVAILABLE'},503);
      const catalogUrl=new URL(request.url);
      catalogUrl.pathname='/books.json';
      catalogUrl.search='';
      const upstream=await env.BOOKS.fetch(new Request(catalogUrl,{method:'GET',headers:{accept:'application/json'}}));
      return new Response(upstream.body,{status:upstream.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...SECURITY_HEADERS}});
    }
    if(url.pathname==='/publishing/'||url.pathname==='/publishing')return Response.redirect('https://ekodi.kr/publishing/',308);
    if(url.pathname.startsWith('/publishing/studio'))return Response.redirect('https://ekodi.kr/publishing/studio/',308);
    if(url.pathname.startsWith('/publishing/upaper'))return Response.redirect('https://ekodi.kr/publishing/upaper/',308);
    const page=withHeaders(await env.ASSETS.fetch(request));
    // CULTURE-PLAY-001: 첫 화면의 추천 도서만 유튜브 공식 영상을 화면 안에서 재생한다. 나머지는 공용 기본값 그대로다.
    if(url.pathname==='/'&&!page.headers.has('content-security-policy'))page.headers.set('content-security-policy',HOME_CSP);
    return injectEkodiShell(page,'publishing');
  },
  // Intentionally inert until an owner-reviewed separate Worker binding and
  // cron configuration explicitly enable the private publishing release lane.
  // One scheduled entry point (no cron is configured here; the EKODI Orchestrator's
  // approved scheduler owns timing). Each lane stays independently guarded.
  async scheduled(controller,env,ctx){
    // Due approved work moves into a protected outbox, never directly to public sale.
    if(env?.PUBLISH_DB)await prepareScheduledPublishing(env);
    // PUBLISHING-AI-WEEKLY-001: 같은 일일 예약 작업에서 무료 한도 안의 AI 협업 초안을 이어 쓴다(별도 스케줄러 없음).
    if(env?.PUBLISH_DB){const ai=aiFactoryTick(env).catch(()=>null);if(ctx?.waitUntil)ctx.waitUntil(ai);else await ai;}
    if(env?.PUBLISHING_PRIVATE_RELEASE_ENABLED!=='true')return;
    const scheduledTime=controller?.scheduledTime;
    const nowIso=new Date(Number.isFinite(scheduledTime)?scheduledTime:Date.now()).toISOString();
    const task=runConfiguredPublishingReleaseTick(env,nowIso);
    if(ctx?.waitUntil)ctx.waitUntil(task);
    else await task;
  }
};
