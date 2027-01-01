import customerEntryWorker from './customer-entry-worker.js';
import { handleAdminSessionFastPath } from './admin-session-fastpath.js';
import { handleJournalEditorialDrafts } from './journal-editorial-control.js';
import { handleJournalPrivateMedia } from './journal-editorial-media-control.js';
import { handleAgentMissionControl } from './ai-agent-control.js';
import { handleEkodiV8CommandControl } from './ai-command-control.js';
import { acceptGitHubWebhook, drainGitHubObservations } from './github-operations-webhook.js';
import { runEkodiPulseSchedule } from './ekodi-pulse-runtime.js';
import { handleUserAiControl } from './user-ai-control.js';
import { handleSiteAiDesk } from './site-ai-desk.js';
import { applyUserAiPlanOverrides, handleUserAiAdminControl } from './user-ai-admin-control.js';
import { AI_ACCESS_POLICY } from './ai-access-orchestration.js';
import { PERSONAL_AI_PROVIDER_REGISTRY } from './personal-ai-provider-registry.js';
import { handleMessengerOperatorControl } from './messenger-operator-control.js';
import { handleMessengerOperatorPage } from './messenger-operator-page.js';
import { drainMessengerOutbox } from './messenger-outbox.js';
import { runInvestAutopilotSchedule, handleOfficialDataHealth } from './invest-autopilot-runtime.js';
import { handleTossRelayHealth } from './invest-toss-readonly-client.js';
import { handleTossSnapshotPush, handleTossLease, handleTossOrders } from './invest-toss-snapshot.js';
import { handlePolicyLawFacts, LAW_FACTS_PATH } from './policy-law-facts.js';
import { handleDeviceControl } from './device-control.js';
import { handleDeviceWakeControl, runWakeOrchestration } from './device-wake-control.js';
import { disableIneligibleWakeProfiles, enforceDesktopWakeRequest } from './device-wake-policy.js';
import { claimHybridFallback, handleHybridAgentHeartbeat, handleHybridAgentResult, handleHybridExecution } from './hybrid-execution.js';
import { handleHybridExecutionMonitor, runHybridExecutionMonitor } from './hybrid-execution-monitor.js';
import { handleMarketingAdminControl } from './marketing-admin-control.js';
import { runScheduledMetricsCollection } from './marketing-metrics-collector.js';
import { runScheduledIndexNow } from './marketing-indexnow-scheduler.js';
import { handleMarketingLedgerControl } from './marketing-ledger-control.js';
import { handleMarketingOrderConnectors } from './marketing-order-connectors.js';
import { handleAuthorBillingControl, runAuthorBillingSchedule } from './author-billing-control.js';
import { handleGovernancePolicy } from './governance-policy-control.js';
import { handleSystemHealthControl } from './system-health-control.js';
import { handleSearchVisibilityControl } from './search-visibility-control.js';
import { handleJournalInboxControl, JOURNAL_INBOX_PATH } from './journal-editor-inbox-control.js';
import { handleSiteAiInboxControl, SITE_AI_INBOX_PATH } from './site-ai-inbox-control.js';
import { handleTrafficIntelligence } from './traffic-intelligence-control.js';
import { handleApiCostControl } from './api-cost-control.js';
import { handleAiEvalSummary } from './ai-eval-control.js';
import { handleInfraCostControl } from './infra-cost-control.js';
import { handleCloudflareSecretControl } from './cloudflare-secret-control.js';
import { handleBooksNetworkRequest } from './books-network-control.js';
import { handleUniversalMembership } from './universal-membership.js';
import { handleHomepagePresentation } from './homepage-presentation-control.js';
import { handleStorageGateway } from './storage-gateway.js';
import { handleExternalAiModuleGateway } from './external-ai-module-gateway.js';
import { runAiProviderHealthSchedule } from './ai-provider-control.js';
import { handleEkodiMcpGateway, handleEkodiMcpMetadata } from './ekodi-mcp-gateway.js';
import { handleOrchestratorReleaseReceipt, handleOrchestratorCompletionReconciliation } from './ekodi-orchestrator-task-adapter.js';
import { handleDevotionalControl } from './devotional-control.js';
import { handleNotificationApi, runNotificationSchedule } from './notification-control.js';
import {runNotificationHealthAudit} from './notification-health-audit.js';
import { runMissionSaturdayNotice } from './notification-saturday-publisher.js';
import { handleNotificationAdminSummary } from './notification-admin-summary.js';
import { handleCommonScriptureControl } from './common-scripture-control.js';
import { handlePublicChurchWorship } from './church-public-worship-control.js';
import { handlePublicCommonScripture } from './common-scripture-registry.js';
import { handleLearningControl } from './learning-control.js';
import { handleLocalCommerceControl } from './local-commerce-control.js';
import { handleExternalAccountControl, runExternalAccountHealthAudit } from './external-account-control.js';
import { handleRealtimeControl, runRealtimeRecordingRetention } from './realtime-control.js';
import { applyApiSecurityHeaders, enforceEdgeSecurity } from './security-edge.js';
import { runSeonamMediHourlyCheck, wakeSeonamMediRunner } from './seonammedi-monitor.js';
import { watchSeonamMediCrawl } from './seonammedi-crawl-health.js';

function errorResponse(message, code) {
  return applyApiSecurityHeaders(new Response(JSON.stringify({ error:message, code }), {
    status:500,
    headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'},
  }));
}

function userAiResponse(response) {
  if (!response) return response;
  response.headers.set('x-ekodi-ai-access-policy', AI_ACCESS_POLICY.version);
  response.headers.set('x-ekodi-personal-ai-registry', PERSONAL_AI_PROVIDER_REGISTRY.version);
  return applyApiSecurityHeaders(response);
}

function allowedControlOrigin(request, env = {}) {
  const origin = String(request.headers.get('origin') || '').trim();
  if (!origin) return '';
  const allowed = new Set(String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean));
  return allowed.has(origin) ? origin : '';
}

function handleCloudflareSecretPreflight(request, env = {}) {
  if (request.method !== 'OPTIONS') return null;
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/control/secrets')) return null;
  const origin = allowedControlOrigin(request, env);
  if (!origin) {
    return applyApiSecurityHeaders(new Response(JSON.stringify({ error:'허용되지 않은 Origin입니다.', code:'ORIGIN_FORBIDDEN' }), {
      status:403,
      headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','vary':'Origin'},
    }));
  }
  const headers = new Headers({
    'access-control-allow-origin':origin,
    'access-control-allow-methods':'GET, POST, OPTIONS',
    'access-control-allow-headers':'authorization, content-type, x-ekodi-confirm-impact',
    'access-control-max-age':'86400',
    'cache-control':'no-store',
    'vary':'Origin',
  });
  return applyApiSecurityHeaders(new Response(null, { status:204, headers }));
}

function handleExternalAccountPreflight(request, env = {}) {
  if (request.method !== 'OPTIONS') return null;
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/control/external-accounts')) return null;
  const origin = allowedControlOrigin(request, env);
  if (!origin) return applyApiSecurityHeaders(new Response(JSON.stringify({ error:'허용되지 않은 Origin입니다.', code:'ORIGIN_FORBIDDEN' }), { status:403, headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','vary':'Origin'} }));
  return applyApiSecurityHeaders(new Response(null, { status:204, headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, PATCH, OPTIONS','access-control-allow-headers':'authorization, content-type','access-control-max-age':'86400','cache-control':'no-store','vary':'Origin'} }));
}

function externalAccountCorsResponse(response, request, env = {}) {
  const origin = allowedControlOrigin(request, env);
  if (!origin) return applyApiSecurityHeaders(response);
  const headers = new Headers(response.headers);
  headers.set('access-control-allow-origin', origin);
  headers.set('vary', 'Origin');
  return applyApiSecurityHeaders(new Response(response.body, { status:response.status, statusText:response.statusText, headers }));
}

const PERSONAL_FINANCE_CONTROL_PATH = '/api/control/personal-finance';

async function proxyPersonalFinanceAdminControl(request, env) {
  if (new URL(request.url).pathname !== PERSONAL_FINANCE_CONTROL_PATH) return null;
  if (!env.PERSONAL_FINANCE?.fetch) {
    return applyApiSecurityHeaders(new Response(JSON.stringify({
      error:'Personal Finance service binding unavailable',
      code:'PERSONAL_FINANCE_BINDING_UNAVAILABLE',
    }), {
      status:503,
      headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'},
    }));
  }
  const target = new URL(request.url);
  target.pathname = '/api/admin/personal-finance/control';
  target.search = '';
  const headers = new Headers(request.headers);
  headers.set('x-ekodi-admin-proxy', 'personal-finance-binding-v1');
  const body = ['GET','HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const upstream = await env.PERSONAL_FINANCE.fetch(new Request(target.toString(), {
    method:request.method,
    headers,
    body,
    redirect:'manual',
  }));
  const response = upstream.status === 401
    ? new Response(JSON.stringify({error:'EKODI 관리자 인증이 필요합니다.',code:'PF_ADMIN_AUTH_REQUIRED'}), {
        status:401,
        headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
      })
    : new Response(upstream.body, upstream);
  response.headers.set('X-EKODI-Personal-Finance-Proxy', 'service-binding-v1');
  return applyApiSecurityHeaders(response);
}

// EKODI-OPERATOR-NOTIFY-001: 내부 Worker 전용 운영자 알림 RPC(named entrypoint, 공개 경로 없음).
export { OperatorNotifier } from './operator-notify.js';
import { sendOperatorNotice } from './operator-notify.js';
import { runHomepageFollowupAlerts } from './homepage-followup-alert.js';
import { runHomepageWeeklyReport } from './homepage-insights.js';
import { handleCouncilHeartbeat, runExpertCouncil } from './expert-council-loop.js';
import { runMailPushWatch } from './mail-push-watch.js';
import { runOnlineApplicationPushWatch } from './online-application-push-watch.js';

export default {
  async fetch(request, env, ctx) {
    const incoming = new URL(request.url);
    if (incoming.pathname === '/admin' || incoming.pathname === '/admin/') return Response.redirect('https://ekodi.kr/admin/?source=api', 307);
    const guard = await enforceEdgeSecurity(request, env);
    if (guard) return guard;

    const secretPreflight = handleCloudflareSecretPreflight(request, env);
    if (secretPreflight) return secretPreflight;

    const externalAccountPreflight = handleExternalAccountPreflight(request, env);
    if (externalAccountPreflight) return externalAccountPreflight;

    const path = incoming.pathname;
    if (path.startsWith('/api/notifications')) {
      try {
        const adminSummary=await handleNotificationAdminSummary(request,env);
        if(adminSummary)return applyApiSecurityHeaders(adminSummary);
        return applyApiSecurityHeaders(await handleNotificationApi(request,env));
      }
      catch (error) { console.error('Notifications API error',error); return errorResponse('알림 서비스를 처리할 수 없습니다.','NOTIFICATIONS_API_ERROR'); }
    }
    const scriptureResponse=handlePublicCommonScripture(request);
    if(scriptureResponse)return applyApiSecurityHeaders(scriptureResponse);
    const publicWorship=await handlePublicChurchWorship(request,env);
    if(publicWorship)return applyApiSecurityHeaders(publicWorship);

    if ((path === '/api' || path === '/api/') && request.method === 'GET') {
      return applyApiSecurityHeaders(new Response(JSON.stringify({
        ok: true,
        service: 'ekodi-api',
        generation: 10,
        canonicalBase: 'https://ekodi.kr/api',
        health: 'https://ekodi.kr/api/health',
        providerIndependent: true,
        executionBoundary: 'CONTROL_API service binding',
      }), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }));
    }

    if (path === '/.well-known/oauth-protected-resource') {
      try { return applyApiSecurityHeaders(handleEkodiMcpMetadata(request)); }
      catch (error) { console.error('EKODI MCP metadata error', error); return errorResponse('EKODI MCP 인증 메타데이터 처리 중 오류가 발생했습니다.', 'MCP_METADATA_ERROR'); }
    }

    if (path === '/mcp') {
      try { return applyApiSecurityHeaders(await handleEkodiMcpGateway(request, env)); }
      catch (error) { console.error('EKODI MCP gateway error', error); return errorResponse('EKODI MCP 처리 중 오류가 발생했습니다.', 'MCP_GATEWAY_ERROR'); }
    }

    if (path === '/api/orchestrator/github/webhook') {
      return applyApiSecurityHeaders(await acceptGitHubWebhook(request, env));
    }

    if (path === '/api/orchestrator/release-receipt') {
      try { return applyApiSecurityHeaders(await handleOrchestratorReleaseReceipt(request, env)); }
      catch (error) { console.error('EKODI Orchestrator release receipt error', error); return errorResponse('EKODI Orchestrator 릴리스 영수증 확인 중 오류가 발생했습니다.', 'ORCHESTRATOR_RELEASE_RECEIPT_ERROR'); }
    }

    if (path === '/api/orchestrator/completion-reconciliation') {
      try { return applyApiSecurityHeaders(await handleOrchestratorCompletionReconciliation(request, env)); }
      catch (error) { console.error('EKODI Orchestrator completion reconciliation error', error); return errorResponse('EKODI Orchestrator 완료 증거 조정 중 오류가 발생했습니다.', 'ORCHESTRATOR_COMPLETION_RECONCILIATION_ERROR'); }
    }

    if (path === '/api/telemetry/visit' || path === '/api/telemetry/public-summary') {
      try { const response = await handleTrafficIntelligence(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Traffic telemetry error', error); return applyApiSecurityHeaders(new Response(null, { status:204 })); }
    }

    if (path.startsWith('/api/storage/v1')) {
      try { const response = await handleStorageGateway(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Storage Gateway error', error); return errorResponse('EKODI Storage Gateway 처리 중 오류가 발생했습니다.', 'STORAGE_GATEWAY_ERROR'); }
    }

    if (path.startsWith('/api/ai-modules/v1')) {
      try { const response = await handleExternalAiModuleGateway(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('External AI Module Gateway error', error); return errorResponse('EKODI AI Module Gateway 처리 중 오류가 발생했습니다.', 'AI_MODULE_GATEWAY_ERROR'); }
    }

    if ((path === '/operator' || path === '/operator/' || path === '/operator.js' || path === '/api/operator' || path === '/api/operator/' || path === '/api/operator.js') && request.method === 'GET') {
      const response = handleMessengerOperatorPage(request);
      if (response) return response;
    }

    if (path === '/api/journal/editorial/media' || path.startsWith('/api/journal/editorial/media/')) {
      try { const response = await handleJournalPrivateMedia(request,env); return applyApiSecurityHeaders(response); }
      catch (error) { console.error('[EKODI Journal] private photo route failed',error?.name); return errorResponse('저널 사진 검토 API 사용 불가','JOURNAL_PRIVATE_MEDIA_ERROR'); }
    }

    if (path === '/api/journal/editorial/drafts' || path.startsWith('/api/journal/editorial/drafts/')) {
      try { const response = await handleJournalEditorialDrafts(request,env); return applyApiSecurityHeaders(response); }
      catch (error) { console.error('[EKODI Journal] private draft control failed',error?.name); return errorResponse('저널 비공개 원고 API 사용 불가','JOURNAL_DRAFT_CONTROL_ERROR'); }
    }

    if (path === '/api/session' && request.method === 'GET') {
      try { const response = await handleAdminSessionFastPath(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Admin session fast path error', error); return errorResponse('관리자 세션 확인 중 오류가 발생했습니다.', 'ADMIN_SESSION_FASTPATH_ERROR'); }
    }

    if (path === PERSONAL_FINANCE_CONTROL_PATH) {
      try { return await proxyPersonalFinanceAdminControl(request, env); }
      catch (error) { console.error('Personal Finance control proxy error', error); return errorResponse('개인재무 운영 API 연결 중 오류가 발생했습니다.', 'PERSONAL_FINANCE_CONTROL_PROXY_ERROR'); }
    }

    if (path === '/api/homepage/presentation' || path === '/api/control/homepage') {
      try { const response = await handleHomepagePresentation(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Homepage presentation control error', error); return errorResponse('EKODI 첫화면 표시 설정 처리 중 오류가 발생했습니다.', 'HOMEPAGE_PRESENTATION_ERROR'); }
    }

    if (path.startsWith('/api/user-ai/')) {
      try {
        const runtimeEnv = await applyUserAiPlanOverrides(env);
        const response = await handleUserAiControl(request, runtimeEnv);
        if (response) return userAiResponse(response);
      }
      catch (error) { console.error('User AI control error', error); return errorResponse('개인 AI 연결 처리 중 오류가 발생했습니다.', 'USER_AI_CONTROL_ERROR'); }
    }

    if (path === '/api/site-ai' || path.startsWith('/api/site-ai/')) {
      try {
        const runtimeEnv = await applyUserAiPlanOverrides(env);
        const response = await handleSiteAiDesk(request, runtimeEnv);
        if (response) return applyApiSecurityHeaders(response);
      }
      catch (error) { console.error('Site AI desk error', error); return errorResponse('사이트 AI 처리 중 오류가 발생했습니다.', 'SITE_AI_DESK_ERROR'); }
    }

    if (path.startsWith('/api/learning/')) {
      try { const response = await handleLearningControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Learning Fabric control error', error); return errorResponse('학습 운영 API 처리 중 오류가 발생했습니다.', 'LEARNING_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/local-commerce')) {
      try { const response = await handleLocalCommerceControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Local Commerce control error', error); return errorResponse('지역상권 상품권 처리 중 오류가 발생했습니다.', 'LOCAL_COMMERCE_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/external-accounts')) {
      try { const response = await handleExternalAccountControl(request, env); if (response) return externalAccountCorsResponse(response, request, env); }
      catch (error) { console.error('External Account Control error', error); return errorResponse('외부계정 통합운영 처리 중 오류가 발생했습니다.', 'EXTERNAL_ACCOUNT_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/realtime')) {
      try { const response = await handleRealtimeControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Realtime control error', error); return errorResponse('실시간 방송 처리 중 오류가 발생했습니다.', 'REALTIME_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/membership/')) {
      try { const response = await handleUniversalMembership(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Universal membership error', error); return errorResponse('통합 회원등급·구독 처리 중 오류가 발생했습니다.', 'UNIVERSAL_MEMBERSHIP_ERROR'); }
    }

    if (path.startsWith('/api/books/public/stores') || path.startsWith('/api/books/me') || path.startsWith('/api/books/admin/network')) {
      try { const response = await handleBooksNetworkRequest(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Books Network control error', error); return errorResponse('출판·서점 네트워크 처리 중 오류가 발생했습니다.', 'BOOKS_NETWORK_ERROR'); }
    }

    if (path.startsWith('/api/author/billing/')) {
      try { const response = await handleAuthorBillingControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Author billing control error', error); return errorResponse('Creator AI 결제 처리 중 오류가 발생했습니다.', 'AUTHOR_BILLING_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/marketing/admin/')) {
      try { const response = await handleMarketingAdminControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Marketing AI admin control error', error); return errorResponse('Marketing AI 운영 API 처리 중 오류가 발생했습니다.', 'MARKETING_ADMIN_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/marketing/connectors/')) {
      try { const response = await handleMarketingOrderConnectors(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Marketing order connector error', error); return errorResponse('Marketing 주문·POS 연결 처리 중 오류가 발생했습니다.', 'MARKETING_ORDER_CONNECTOR_ERROR'); }
    }

    if (path.startsWith('/api/marketing/ledger/')) {
      try { const response = await handleMarketingLedgerControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Marketing ledger control error', error); return errorResponse('Marketing CRM 원장 처리 중 오류가 발생했습니다.', 'MARKETING_LEDGER_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/secrets')) {
      try { const response = await handleCloudflareSecretControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Cloudflare secret control error', error); return errorResponse('Cloudflare Secret 처리 중 오류가 발생했습니다.', 'CLOUDFLARE_SECRET_CONTROL_ERROR'); }
    }

    if (path === '/api/control/traffic-intelligence') {
      try { const response = await handleTrafficIntelligence(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Traffic Intelligence control error', error); return errorResponse('Traffic Intelligence 처리 중 오류가 발생했습니다.', 'TRAFFIC_INTELLIGENCE_CONTROL_ERROR'); }
    }

    if (path === JOURNAL_INBOX_PATH) {
      try { const response = await handleJournalInboxControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Journal inbox control error', error); return errorResponse('저널 새 소식 처리 중 오류가 발생했습니다.', 'JOURNAL_INBOX_CONTROL_ERROR'); }
    }
    // 사이트AI 수신함 — 최고관리자 2명이 보고를 읽고 지시를 내리는 한 곳.
    if (path === SITE_AI_INBOX_PATH) {
      try { const response = await handleSiteAiInboxControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Site AI inbox control error', error); return errorResponse('사이트AI 수신함 처리 중 오류가 발생했습니다.', 'SITE_AI_INBOX_CONTROL_ERROR'); }
    }
    // 에코디정책(#12258): 집·교회 PC가 고정 IP로 조회한 법제처 법령 정보 수신(서명 POST)·공개 조회(GET).
    if (path === LAW_FACTS_PATH) {
      try { const response = await handlePolicyLawFacts(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Policy law facts error', error); return errorResponse('법령 정보를 처리할 수 없습니다.', 'POLICY_LAW_FACTS_ERROR'); }
    }
    if (path === '/api/control/invest/toss-orders/claim' || path === '/api/control/invest/toss-orders/report') {
      try { const response = await handleTossOrders(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Invest toss orders error', error); return errorResponse('토스 실주문 중계를 처리할 수 없습니다.', 'INVEST_TOSS_ORDERS_ERROR'); }
    }
    if (path === '/api/control/invest/toss-lease') {
      try { const response = await handleTossLease(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Invest toss lease error', error); return errorResponse('토스 중계 당번을 확인할 수 없습니다.', 'INVEST_TOSS_LEASE_ERROR'); }
    }
    if (path === '/api/control/invest/toss-snapshot') {
      try { const response = await handleTossSnapshotPush(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Invest toss snapshot push error', error); return errorResponse('토스 조회 스냅샷을 저장할 수 없습니다.', 'INVEST_TOSS_SNAPSHOT_ERROR'); }
    }
    if (path === '/api/control/invest/toss-relay/health') {
      try { const response = await handleTossRelayHealth(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Invest toss relay health error', error); return errorResponse('토스 조회 중계 상태를 확인할 수 없습니다.', 'INVEST_TOSS_RELAY_HEALTH_ERROR'); }
    }
    if (path === '/api/control/invest/official-data/health') {
      try { const response = await handleOfficialDataHealth(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Invest official data health error', error); return errorResponse('공식 시세 상태를 확인할 수 없습니다.', 'INVEST_OFFICIAL_DATA_HEALTH_ERROR'); }
    }
    if (path === '/api/control/search-visibility') {
      try { const response = await handleSearchVisibilityControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Search Visibility control error', error); return errorResponse('검색노출 통합관리 처리 중 오류가 발생했습니다.', 'SEARCH_VISIBILITY_CONTROL_ERROR'); }
    }

    if (path === '/api/control/governance-policy') {
      try { const response = await handleGovernancePolicy(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Governance policy control error', error); return errorResponse('운영정책 조회 오류', 'GOVERNANCE_POLICY_UNAVAILABLE'); }
    }
    if (path.startsWith('/api/control/system-health')) {
      try { const response = await handleSystemHealthControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('System Health control error', error); return errorResponse('System Health 처리 중 오류가 발생했습니다.', 'SYSTEM_HEALTH_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/infra-costs')) {
      try { const response = await handleInfraCostControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Infra cost control error', error); return errorResponse('비용·인프라 원장 처리 중 오류가 발생했습니다.', 'INFRA_COST_CONTROL_ERROR'); }
    }

    if (path === '/api/control/api-cost') {
      try { const response = await handleApiCostControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('API cost control error', error); return errorResponse('API 비용 관리 처리 중 오류가 발생했습니다.', 'API_COST_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/common-scripture')) {
      try { const response = await handleCommonScriptureControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Common scripture control error', error); return errorResponse('공통본문 관리 처리 중 오류가 발생했습니다.', 'COMMON_SCRIPTURE_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/devotional')) {
      try { const response = await handleDevotionalControl(request, env, ctx); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Devotional automation control error', error); return errorResponse('매일묵상 자동화 처리 중 오류가 발생했습니다.', 'DEVOTIONAL_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/user-ai')) {
      try { const response = await handleUserAiAdminControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('User AI admin control error', error); return errorResponse('User AI 운영 처리 중 오류가 발생했습니다.', 'USER_AI_ADMIN_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/messenger')) {
      try { const response = await handleMessengerOperatorControl(request, env, ctx); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Messenger Operator Control error', error); return errorResponse('EKODI Messenger 관리자 처리 중 오류가 발생했습니다.', 'MESSENGER_OPERATOR_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/wake') || path.startsWith('/api/wake-agent')) {
      try {
        const desktopPolicy = await enforceDesktopWakeRequest(request, env);
        if (desktopPolicy) return applyApiSecurityHeaders(desktopPolicy);
        const response = await handleDeviceWakeControl(request, env);
        if (response) return applyApiSecurityHeaders(response);
      } catch (error) {
        console.error('Device Wake Control error', error);
        return errorResponse('원격 전원 복구 처리 중 오류가 발생했습니다.', 'DEVICE_WAKE_CONTROL_ERROR');
      }
    }

    if (path === '/api/control/hybrid-execution/monitor') {
      try { const response = await handleHybridExecutionMonitor(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Hybrid Execution monitor error', error); return errorResponse('하이브리드 실행망 감시 처리 중 오류가 발생했습니다.', 'HYBRID_EXECUTION_MONITOR_ERROR'); }
    }

    if (path.startsWith('/api/control/hybrid-execution')) {
      try { const response = await handleHybridExecution(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('Hybrid Execution error', error); return errorResponse('하이브리드 실행망 처리 중 오류가 발생했습니다.', 'HYBRID_EXECUTION_ERROR'); }
    }

    const hybridResultMatch = path.match(/^\/api\/device-agent\/commands\/(hyb_[^/]+)\/result$/);
    if (request.method === 'POST' && hybridResultMatch) {
      try {
        const response = await handleHybridAgentResult(request, env, decodeURIComponent(hybridResultMatch[1]));
        if (response) return applyApiSecurityHeaders(response);
      } catch (error) {
        console.error('Hybrid Execution result error', error);
        return errorResponse('하이브리드 실행 결과 처리 중 오류가 발생했습니다.', 'HYBRID_EXECUTION_RESULT_ERROR');
      }
    }

    const hybridHeartbeatMatch=path.match(/^\/api\/device-agent\/commands\/(hyb_[^/]+)\/heartbeat$/);
    if(request.method==='POST'&&hybridHeartbeatMatch){
      try{return applyApiSecurityHeaders(await handleHybridAgentHeartbeat(request,env,decodeURIComponent(hybridHeartbeatMatch[1])))}
      catch(error){console.error('Hybrid Execution heartbeat error',error);return errorResponse('실행 임대 갱신에 실패했습니다.','HYBRID_EXECUTION_HEARTBEAT_ERROR')}
    }

    if (path.startsWith('/api/control/devices') || path.startsWith('/api/device-agent')) {
      try {
        const response = await handleDeviceControl(request, env);
        if (response && request.method === 'GET' && path === '/api/device-agent/commands/next' && response.ok) {
          const body = await response.clone().json().catch(() => null);
          if (!body?.command) {
            const hybrid = await claimHybridFallback(request, env);
            if (hybrid) return applyApiSecurityHeaders(hybrid);
          }
        }
        if (response) return applyApiSecurityHeaders(response);
      }
      catch (error) { console.error('Device Control error', error); return errorResponse('Device Control 처리 중 오류가 발생했습니다.', 'DEVICE_CONTROL_ERROR'); }
    }

    // EKODI-EXPERT-COUNCIL-001: 로그인 없는 가동 확인(날짜·결과·호출 수만).
    if (path === '/api/expert-council/heartbeat') return applyApiSecurityHeaders(await handleCouncilHeartbeat(request, env));

    if (path === '/api/control/ai/eval/summary') {
      try { const response = await handleAiEvalSummary(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('EKODI Eval Lab route error', error?.name); return errorResponse('AI 성적표 데이터를 조회하지 못했습니다.', 'EVAL_LAB_ROUTE_ERROR'); }
    }

    if (path.startsWith('/api/control/ai/v8')) {
      try { const response = await handleEkodiV8CommandControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('EKODI v8 Command Control error', error); return errorResponse('EKODI v8 Command Control 처리 중 오류가 발생했습니다.', 'V8_COMMAND_CONTROL_ERROR'); }
    }

    if (path.startsWith('/api/control/ai/')) {
      try { const response = await handleAgentMissionControl(request, env); if (response) return applyApiSecurityHeaders(response); }
      catch (error) { console.error('AI Mission Control error', error); return errorResponse('AI Mission Control 처리 중 오류가 발생했습니다.', 'AI_MISSION_CONTROL_ERROR'); }
    }

    const response = await customerEntryWorker.fetch(request, env, ctx);
    return applyApiSecurityHeaders(response);
  },

  async scheduled(controller, env, ctx) {
    // Never dispatch GitHub commands from the webhook observation queue.
    try { await drainGitHubObservations(env, { limit: 10 }); }
    catch (error) { console.error('EKODI GitHub observations unavailable', error?.message); }
    // EKODI-MAIL-PUSH-ALL-001: 연결된 모든 Gmail 새 메일 → 최고관리자 휴대폰 알림(본문 제외).
    const mailPush = runMailPushWatch(env).then(r => { if (r?.notified || r?.errors) console.log('mail push watch', JSON.stringify(r)); }).catch(error => console.error('mail push watch failed', error?.message));
    if (ctx?.waitUntil) ctx.waitUntil(mailPush); else await mailPush;
    // EKODI-ONLINE-APPLICATION-PUSH-001: 새 온라인 신청(총회·회원·교육·축제 등) → 최고관리자 휴대폰 알림(건수만, 개인정보 제외).
    const applicationPush = runOnlineApplicationPushWatch(env, { now: Number(controller?.scheduledTime || Date.now()) }).then(r => { if (r?.notified || r?.ok === false) console.log('application push watch', JSON.stringify(r)); }).catch(error => console.error('application push watch failed', error?.message));
    if (ctx?.waitUntil) ctx.waitUntil(applicationPush); else await applicationPush;

    // EKODI-NOTIFICATION-HEALTH-AUDIT-001: privacy-safe state snapshots on
    // the existing 10-minute cron. Run before customer reporting may return
    // early, so notification health is not silently skipped on reporting days.
    const notificationHealthAudit=runNotificationHealthAudit(env,{
      now:new Date(Number(controller?.scheduledTime||Date.now()))
    }).catch(error=>{
      console.error('Notification health audit unavailable',error?.name||'audit_failed');
      return {ok:false,code:'AUDIT_UNAVAILABLE'};
    });
    if(ctx?.waitUntil)ctx.waitUntil(notificationHealthAudit);
    else await notificationHealthAudit;

    // SEARCH-EXPOSURE-FIX-20261128 item 4: 홈페이지 신청 후속 기한 경과 → 최고관리자 휴대폰 알림(시간당 1회 점검, 단계별 1회 알림).
    const followupTick = new Date(Number(controller?.scheduledTime || Date.now()));
    if (followupTick.getUTCMinutes() < 10) {
      const followup = runHomepageFollowupAlerts(env, { now: followupTick.getTime(), notify: sendOperatorNotice })
        .then(r => { if (r?.alerted || r?.ok === false) console.log('homepage followup alerts', JSON.stringify(r)); })
        .catch(error => console.error('homepage followup alerts failed', error?.message));
      if (ctx?.waitUntil) ctx.waitUntil(followup); else await followup;
    }
    // HOMEPAGE-INSIGHTS-20261211: 월요일 09시(KST) 홈페이지 구독 주간 보고·개선 제안(주 1회, D1로 중복 방지·추세 학습).
    if (followupTick.getUTCMinutes() < 10) {
      const weekly = runHomepageWeeklyReport(env, { now: followupTick.getTime(), notify: sendOperatorNotice })
        .then(r => { if (r?.week || r?.ok === false) console.log('homepage weekly report', JSON.stringify(r)); })
        .catch(error => console.error('homepage weekly report failed', error?.message));
      if (ctx?.waitUntil) ctx.waitUntil(weekly); else await weekly;
    }

    // EKODI-EXPERT-COUNCIL-001: 매일 08시(KST) 전문가 회의 1회. 무료 AI만, 하루 1회는 D1로 보장한다.
    const council = runExpertCouncil(env, { now: followupTick.getTime(), notify: sendOperatorNotice })
      .then(r => { if (!r?.skipped) console.log('expert council', JSON.stringify(r)); })
      .catch(error => console.error('expert council failed', error?.message));
    if (ctx?.waitUntil) ctx.waitUntil(council); else await council;

    const customerSchedule = typeof customerEntryWorker.scheduled === 'function'
      ? await customerEntryWorker.scheduled(controller, env, ctx)
      : null;
    // A real Coupang report pass owns the whole Mission Control invocation budget.
    if (customerSchedule?.reporting?.ran) return customerSchedule;
    const scheduledAt = new Date(Number(controller?.scheduledTime || Date.now()));
    const seonamMediHourly = scheduledAt.getUTCMinutes() === 0
      ? runSeonamMediHourlyCheck(env,{scheduledAt:scheduledAt.toISOString()}).catch(error => { console.error('Seonam Medi hourly monitor error', error); return { ok:false, error:'seonammedi_hourly_monitor_failed' }; })
      : null;
    // Google/Bing reject Workers egress; wake the GitHub runner crawl every hour.
    const seonamMediRunnerWake = scheduledAt.getUTCMinutes() === 0
      ? wakeSeonamMediRunner(env).catch(error => { console.error('Seonam Medi runner wake error', error); return { ok:false, error:'seonammedi_runner_wake_failed' }; })
      : null;
    // EKODI self-watch: detect stale collection / failing wakes and notify the Owner.
    const seonamMediCrawlWatch = scheduledAt.getUTCMinutes() === 0
      ? watchSeonamMediCrawl(env,{ now:scheduledAt.getTime() }).catch(error => { console.error('Seonam Medi crawl watch error', error); return { ok:false, error:'seonammedi_crawl_watch_failed' }; })
      : null;
    const externalAccountHealthDaily = scheduledAt.getUTCHours() === 23
      ? runExternalAccountHealthAudit(env,{scheduledAt:scheduledAt.toISOString()}).catch(error => { console.error('External account daily health error', error); return { ok:false, error:'external_account_daily_health_failed' }; })
      : null;
    const authorBilling = runAuthorBillingSchedule(env).catch(error => { console.error('Author billing schedule error', error); return { processed:0, error:'author_billing_schedule_failed' }; });
    const messengerOutbox = drainMessengerOutbox(env, { limit:20 }).catch(error => { console.error('Messenger outbox schedule error', error); return { processed:0, failed:1, error:'messenger_outbox_schedule_failed' }; });
    const notificationOutbox = runNotificationSchedule(env, { now:scheduledAt.toISOString(),limit:12 }).catch(error => { console.error('Notification outbox schedule error', error); return { processed:0, failed:1, error:'notification_schedule_failed' }; });
    // Friday 09:00 KST only: read the canonical public meeting calendar.
    // Independent first-party flag and mission-only credentials default OFF.
    const missionSaturdayNotice = runMissionSaturdayNotice(env,{now:scheduledAt}).catch(error => {
      console.error('Mission Saturday notice schedule error',error?.name||'schedule_failed');
      return {status:'unavailable'};
    });
    // My Invest autopilot: Sentinel on every pass; weekly/monthly reports are idempotent per period.
    const investAutopilot = runInvestAutopilotSchedule(env, { now:scheduledAt.getTime() }).catch(error => { console.error('Invest autopilot schedule error', error); return { ran:false, error:'invest_autopilot_schedule_failed' }; });
    const commandPulse = runEkodiPulseSchedule(env, { limit:1 }).catch(error => { console.error('EKODI v8 Pulse schedule error', error); return { ok:false, error:'ekodi_v8_pulse_failed' }; });
    const aiProviderHealth = runAiProviderHealthSchedule(env, { scheduledTime:controller?.scheduledTime }).catch(error => { console.error('AI provider health schedule error', error); return { ok:false, checked:0, error:'ai_provider_health_failed' }; });
    const hybridWatchdog = runHybridExecutionMonitor(env).catch(error => { console.error('Hybrid execution watchdog schedule error', error); return { status:'unavailable', error:'hybrid_execution_watchdog_failed' }; });
    const recordingRetention = runRealtimeRecordingRetention(env,{limit:10}).catch(error => { console.error('Realtime recording retention error', error); return { expired:0, stale:0, error:'realtime_recording_retention_failed' }; });
    // Phase 8 (AI Social Growth): 게시물 성과 수집(상태 기반 6시간)과 IndexNow 일일 제출(KST 04시 이후 하루 1회).
    // 둘 다 내부에서 모든 오류를 삼키고, 아직 due가 아니면 DB 조회 1회만 하고 끝난다.
    const marketingMetrics = runScheduledMetricsCollection(env, { now:scheduledAt.getTime() }).catch(error => { console.error('Marketing metrics collection error', error); return { ran:false, error:'marketing_metrics_failed' }; });
    const marketingIndexNow = runScheduledIndexNow(env, { now:scheduledAt.getTime() }).catch(error => { console.error('Marketing IndexNow schedule error', error); return { ran:false, error:'marketing_indexnow_failed' }; });
    const wakeOrchestration = (async () => {
      await disableIneligibleWakeProfiles(env);
      return runWakeOrchestration(env);
    })().catch(error => { console.error('Device wake orchestration schedule error', error); return { status:'unavailable', error:'device_wake_orchestration_failed' }; });
    if (ctx?.waitUntil) {
      ctx.waitUntil(authorBilling);
      ctx.waitUntil(messengerOutbox);
      ctx.waitUntil(notificationOutbox);
      ctx.waitUntil(missionSaturdayNotice);
      ctx.waitUntil(investAutopilot);
      ctx.waitUntil(commandPulse);
      ctx.waitUntil(aiProviderHealth);
      ctx.waitUntil(hybridWatchdog);
      ctx.waitUntil(recordingRetention);
      ctx.waitUntil(wakeOrchestration);
      ctx.waitUntil(marketingMetrics);
      ctx.waitUntil(marketingIndexNow);
      if (seonamMediHourly) ctx.waitUntil(seonamMediHourly);
      if (seonamMediRunnerWake) ctx.waitUntil(seonamMediRunnerWake);
      if (seonamMediCrawlWatch) ctx.waitUntil(seonamMediCrawlWatch);
      if (externalAccountHealthDaily) ctx.waitUntil(externalAccountHealthDaily);
    }
    const background = [authorBilling, messengerOutbox, notificationOutbox, missionSaturdayNotice, investAutopilot, commandPulse, aiProviderHealth, hybridWatchdog, recordingRetention, wakeOrchestration, marketingMetrics, marketingIndexNow];
    if (seonamMediHourly) background.push(seonamMediHourly);
    if (seonamMediRunnerWake) background.push(seonamMediRunnerWake);
    if (seonamMediCrawlWatch) background.push(seonamMediCrawlWatch);
    if (externalAccountHealthDaily) background.push(externalAccountHealthDaily);
    return customerSchedule || Promise.all(background);
  },
};

