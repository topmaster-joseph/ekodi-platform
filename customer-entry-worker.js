import apiWorker from './api-worker.js';
import { handleCoreApi } from './core-api.js';
import { handleCustomerAuth } from './customer-auth.js';
import { handleFederatedCustomerAuth } from './customer-federated-auth.js';
import { handleGoogleCustomerPreregistration } from './customer-google-prereg.js';
import { handleRegionalAccessControl } from './regional-access-control.js';
import { handleLocalRegionOperations } from './local-region-operations-control.js';
import { handleCheonggyePassVendorIntake } from './cheonggyepass-vendor-intake.js';
import { MOTOR_FESTIVAL_API_PATH, handleMotorFestivalApplications, purgeExpiredMotorFestivalApplications } from './motor-festival-registration-api.js';
import { isMokpoPolicyApiPath, handleMokpoMissionPolicyRegistrations, purgeExpiredMokpoMissionRegistrations } from './mokpo-mission-policy-council-api.js';
import { isRosterApiPath, handleRosterApi } from './mokpo-presbytery-roster-api.js';
import { isBoothApiPath, handleCgmurrcBooth } from './cgmurrc-booth-api.js';
import { isOpinionApiPath, handleCgmurrcOpinions } from './cgmurrc-opinion-api.js';
import { isPassAlertPath, handlePassAlerts } from './cgma-pass-alerts.js';
import { isStoreOrdersApiPath, handleStoreOrders } from './store-orders-api.js';
import { isMokdaehumunChannelPath, handleMokdaehumunChannel } from './mokdaehumun-channel-api.js';
import { isEdocApiPath, handleCgmaEdocs } from './cgma-edoc-api.js';
import { isWorkspaceDocumentsPath, handleWorkspaceDocuments } from './workspace-documents-api.js';
import { isTaxFilingPath, handleTaxFiling } from './tax-filing-api.js';
import { isWorkspaceMinutesPath, handleWorkspaceMinutes } from './workspace-minutes-api.js';
import { isVillageApiPath, handleVillageApi, purgeExpiredVillageProposals } from './village-space-api.js';
import { handleCustomerMemberDirectory } from './customer-member-directory.js';
import { handleMembershipBilling, runMembershipBillingSchedule } from './membership-billing.js';
import { handleAdminGoogleAuth } from './admin-google-auth.js';
import { handleBooksRequest } from './books-control.js';
import { handleBooksFinanceRequest } from './books-finance-control.js';
import { handleBooksDistributionRequest } from './books-distribution-control.js';
import { handleBooksPipelineRequest } from './books-pipeline-control.js';
import { handleBooksRoyaltyRequest } from './books-royalty-control.js';
import { handleChurchReportsRequest, runChurchReportSchedule } from './church-reports-control.js';
import { handleAffiliateRequest } from './affiliate-control.js';
import { handleOfferRegistryRequest } from './offer-registry-control.js';
import { handleMallAdminRequest } from './mall-admin-control.js';
import { syncScheduledAffiliateAutomation, syncScheduledCoupangPartnerReports } from './coupang-partners-automation.js';
import { handleSocialRegistry } from './social-registry-api.js';
import { handleInsuranceAdminProxy, handleInsurancePublicProxy, INSURANCE_PUBLIC_PREFIX } from './insurance-control-proxy.js';

const LEGACY_ADMIN_PASSWORD_PATHS = new Set([
  '/api/setup',
  '/api/login',
  '/api/password/reset',
  '/api/password/change',
]);
const LEGACY_CUSTOMER_PASSWORD_PATHS = new Set(['/api/customer/login']);

function googleAdminEnabled(env = {}) {
  return String(env.GOOGLE_CLIENT_ID || '').trim().endsWith('.apps.googleusercontent.com');
}

function insuranceAdminEnabled(env = {}) {
  return String(env.INSURANCE_ADMIN_ENABLED || '').trim().toLowerCase() === 'true';
}

function disabledInsuranceAdminResponse() {
  return new Response(JSON.stringify({ error: '보험 운영경로가 아직 활성화되지 않았습니다.', code: 'INSURANCE_ADMIN_NOT_ENABLED' }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

function disabledPasswordResponse(kind = 'admin') {
  const admin = kind === 'admin';
  return new Response(JSON.stringify({
    error: admin
      ? '관리자 비밀번호 로그인은 비활성화되었습니다. 사전 등록된 계정으로 로그인해 주세요.'
      : '고객 비밀번호 로그인은 비활성화되었습니다. 등록된 계정으로 로그인해 주세요.',
    code: admin ? 'GOOGLE_ADMIN_LOGIN_REQUIRED' : 'CENTRAL_CUSTOMER_LOGIN_REQUIRED',
  }), {
    status: 410,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;

    if (path === INSURANCE_PUBLIC_PREFIX || path.startsWith(`${INSURANCE_PUBLIC_PREFIX}/`)) {
      try { return await handleInsurancePublicProxy(request, env); }
      catch (error) { console.error('Insurance public proxy error', error?.message || 'unknown'); return new Response(JSON.stringify({ error: 'insurance_public_proxy_error' }), { status: 502, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }); }
    }

    if (path.startsWith('/api/insurance/admin')) {
      if (!insuranceAdminEnabled(env)) return disabledInsuranceAdminResponse();
      try { return await handleInsuranceAdminProxy(request, env, ctx, apiWorker); }
      catch (error) { console.error('Insurance central admin proxy error', error); return new Response(JSON.stringify({ error:'보험 운영 API 처리 중 오류가 발생했습니다.', code:'INSURANCE_ADMIN_PROXY_ERROR' }), { status:500, headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'} }); }
    }

    if (path.startsWith('/api/core/v1')) {
      try {
        const response = await handleCoreApi(request, env);
        if (response) return response;
      } catch (error) {
        console.error('EKODI Core API error', error);
        return new Response(JSON.stringify({
          error: 'EKODI Core API 처리 중 오류가 발생했습니다.',
          code: 'CORE_API_ERROR',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          },
        });
      }
    }

    if (path.startsWith('/api/membership/')) {
      try {
        const response = await handleMembershipBilling(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Membership and billing API error', error);
        return new Response(JSON.stringify({
          error: '회원등급·구독 API 처리 중 오류가 발생했습니다.',
          code: 'MEMBERSHIP_BILLING_API_ERROR',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            ...(request.headers.get('origin') && String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).includes(request.headers.get('origin')) ? { 'access-control-allow-origin': request.headers.get('origin'), vary: 'Origin' } : {}),
          },
        });
      }
    }

    if (path === '/api/social/registry' || path.startsWith('/api/control/social/')
      || (request.method === 'OPTIONS' && (path.startsWith('/api/social/') || path.startsWith('/api/control/social/')))) {
      try {
        const response = await handleSocialRegistry(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Social registry API error', error);
        return new Response(JSON.stringify({
          error: '소셜채널 Registry API 처리 중 오류가 발생했습니다.',
          code: 'SOCIAL_REGISTRY_API_ERROR',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          },
        });
      }
    }

    if (googleAdminEnabled(env) && request.method === 'POST' && LEGACY_ADMIN_PASSWORD_PATHS.has(path)) {
      return disabledPasswordResponse('admin');
    }
    if (request.method === 'POST' && LEGACY_CUSTOMER_PASSWORD_PATHS.has(path)) {
      return disabledPasswordResponse('customer');
    }

    if (path.startsWith('/api/church/admin/reports')) {
      try {
        const response = await handleChurchReportsRequest(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Church ministry reports API error', error);
        return new Response(JSON.stringify({ error: '에코디교회 사역보고 API 처리 중 오류가 발생했습니다.', code: 'CHURCH_REPORTS_API_ERROR' }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            ...(request.headers.get('origin') && String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).includes(request.headers.get('origin')) ? { 'access-control-allow-origin': request.headers.get('origin'), vary: 'Origin' } : {}),
          },
        });
      }
    }

    if (path.startsWith('/api/community/admin/reports')) {
      return new Response(JSON.stringify({
        error: '사역보고 관리는 에코디교회 목회자 관리자로 이동했습니다.',
        code: 'CHURCH_REPORTS_MOVED',
        canonical: '/api/church/admin/reports',
        admin: 'https://ekodi.kr/ekodichurch/admin/reports',
      }), {
        status: 410,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
      });
    }

    if (path.startsWith('/api/mall/admin')) {
      try {
        const response = await handleMallAdminRequest(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Mall Admin API error', error);
        return new Response(JSON.stringify({ error: '에코디몰 운영 API 처리 중 오류가 발생했습니다.', code: 'MALL_ADMIN_API_ERROR' }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
        });
      }
    }

    if (path.startsWith('/api/offers')) {
      try {
        const response = await handleOfferRegistryRequest(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Offer Registry API error', error);
        return new Response(JSON.stringify({ error: 'EKODI Offer Registry 처리 중 오류가 발생했습니다.', code: 'OFFER_REGISTRY_API_ERROR' }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
        });
      }
    }

    if (path.startsWith('/api/affiliate')) {
      try {
        const response = await handleAffiliateRequest(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Affiliate control API error', error);
        return new Response(JSON.stringify({
          error: '제휴마케팅 운영 API 처리 중 오류가 발생했습니다.',
          code: 'AFFILIATE_API_ERROR',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            ...(request.headers.get('origin') && String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).includes(request.headers.get('origin')) ? { 'access-control-allow-origin': request.headers.get('origin'), vary: 'Origin' } : {}),
          },
        });
      }
    }

    if (path.startsWith('/api/books') && request.method !== 'OPTIONS') {
      try {
        if (path.startsWith('/api/books/admin/royalties')) {
          const royaltyResponse = await handleBooksRoyaltyRequest(request, env);
          if (royaltyResponse) return royaltyResponse;
        }
        if (path.startsWith('/api/books/admin/pipeline')) {
          const pipelineResponse = await handleBooksPipelineRequest(request, env);
          if (pipelineResponse) return pipelineResponse;
        }
        if (path.startsWith('/api/books/admin/distribution')) {
          const distributionResponse = await handleBooksDistributionRequest(request, env);
          if (distributionResponse) return distributionResponse;
        }
        if (path.startsWith('/api/books/admin/finance')) {
          const financeResponse = await handleBooksFinanceRequest(request, env);
          if (financeResponse) return financeResponse;
        }
        const response = await handleBooksRequest(request, env);
        if (response) return response;
      } catch (error) {
        console.error('Books publishing API error', error);
        return new Response(JSON.stringify({
          error: '출판 운영 API 처리 중 오류가 발생했습니다.',
          code: 'BOOKS_API_ERROR',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
            ...(request.headers.get('origin') && String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).includes(request.headers.get('origin')) ? { 'access-control-allow-origin': request.headers.get('origin'), vary: 'Origin' } : {}),
          },
        });
      }
    }

    if (path.startsWith('/api/google/') || path.startsWith('/api/ekodi/admin/') || path.startsWith('/api/admin-access/')) {
      try {
        return await handleAdminGoogleAuth(request, env);
      } catch (error) {
        console.error('Google administrator authentication API error', error);
        return new Response(JSON.stringify({
          error: 'Google 관리자 인증 API 처리 중 오류가 발생했습니다.',
          code: 'ADMIN_GOOGLE_AUTH_API_ERROR',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          ...(request.headers.get('origin') && String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).includes(request.headers.get('origin')) ? { 'access-control-allow-origin': request.headers.get('origin'), vary: 'Origin' } : {}),
          },
        });
      }
    }
    if (path === MOTOR_FESTIVAL_API_PATH || path === MOTOR_FESTIVAL_API_PATH + '/') {
      return handleMotorFestivalApplications(request, env);
    }
    if (isMokpoPolicyApiPath(path)) {
      return handleMokpoMissionPolicyRegistrations(request, env);
    }
    if (isRosterApiPath(path)) {
      return handleRosterApi(request, env);
    }
    if (isMokdaehumunChannelPath(path)) {
      return handleMokdaehumunChannel(request, env, { ctx });
    }
    if (isPassAlertPath(path)) {
      return handlePassAlerts(request, env);
    }
    if (isStoreOrdersApiPath(path)) {
      return handleStoreOrders(request, env, { ctx });
    }
    if (isOpinionApiPath(path)) {
      return handleCgmurrcOpinions(request, env, { ctx });
    }
    if (isBoothApiPath(path)) {
      return handleCgmurrcBooth(request, env);
    }
    if (isEdocApiPath(path)) {
      return handleCgmaEdocs(request, env);
    }
    if (isWorkspaceDocumentsPath(path)) {
      return handleWorkspaceDocuments(request, env);
    }
    if (isTaxFilingPath(path)) {
      return handleTaxFiling(request, env);
    }
    if (isWorkspaceMinutesPath(path)) {
      return handleWorkspaceMinutes(request, env);
    }
    if (isVillageApiPath(path)) {
      return handleVillageApi(request, env);
    }
    if (path.startsWith('/api/cheonggyepass/vendor-intake')) {
      return handleCheonggyePassVendorIntake(request, env);
    }
    if (path.startsWith('/api/local-access/')) {
      try {
        const regionalAccess = await handleRegionalAccessControl(request, env);
        if (regionalAccess) return regionalAccess;
      } catch (error) {
        console.error('Regional access API error', error);
        return new Response(JSON.stringify({ error:'지역플랫폼 권한 확인 중 오류가 발생했습니다.', code:'REGIONAL_ACCESS_API_ERROR' }), {
          status:500,
          headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'},
        });
      }
    }

    if (path.startsWith('/api/local-operations/')) {
      try {
        const operations = await handleLocalRegionOperations(request, env);
        if (operations) return operations;
      } catch (error) {
        console.error('Local region operations API error', error);
        return new Response(JSON.stringify({ error:'지역 운영권 현황을 불러오는 중 오류가 발생했습니다.', code:'LOCAL_REGION_OPERATIONS_API_ERROR' }), {
          status:500,
          headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'},
        });
      }
    }

    if (path.startsWith('/api/customer/') || path.startsWith('/api/customers/')) {
      try {
        const directory = await handleCustomerMemberDirectory(request, env);
        if (directory) return directory;
        const googlePreregistration = await handleGoogleCustomerPreregistration(request, env);
        if (googlePreregistration) return googlePreregistration;
        const federated = await handleFederatedCustomerAuth(request, env);
        if (federated) return federated;
        return await handleCustomerAuth(request, env);
      } catch (error) {
        console.error('Customer authentication API error', error);
        return new Response(JSON.stringify({
          error: '고객 인증 API 처리 중 오류가 발생했습니다.',
          code: 'CUSTOMER_AUTH_API_ERROR',
        }), {
          status: 500,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          ...(request.headers.get('origin') && String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).includes(request.headers.get('origin')) ? { 'access-control-allow-origin': request.headers.get('origin'), vary: 'Origin' } : {}),
          },
        });
      }
    }
    return apiWorker.fetch(request, env, ctx);
  },

  async scheduled(controller, env, ctx) {
    // Motor festival personal data retention: runs every cycle, before any early return.
    ctx.waitUntil(purgeExpiredMotorFestivalApplications(env).catch(error => console.error('Motor festival retention purge failed', error?.name || 'Error')));
    ctx.waitUntil(purgeExpiredMokpoMissionRegistrations(env).catch(error => console.error('Mokpo mission policy council retention purge failed', error?.name || 'Error')));
    ctx.waitUntil(purgeExpiredVillageProposals(env).catch(error => console.error('Village proposal retention purge failed', error?.name || 'Error')));
    const reporting = await syncScheduledCoupangPartnerReports(env, { reason: 'schedule' })
      .catch(error => {
        console.error('EKODI Mall Coupang report schedule failed', error);
        return { ok:false, status:'failed', ran:true };
      });
    // A real Coupang report pass owns this invocation's subrequest budget.
    // The other recurring jobs defer only this single ten-minute cycle.
    if (reporting?.ran) return { reporting };
    ctx.waitUntil(runChurchReportSchedule(env).catch(error => console.error('Church report schedule failed', error)));
    ctx.waitUntil(runMembershipBillingSchedule(env).catch(error => console.error('Membership billing schedule failed', error)));
    ctx.waitUntil(syncScheduledAffiliateAutomation(env, { reason: 'schedule' }).catch(error => console.error('EKODI Mall automatic curation schedule failed', error)));
    return apiWorker.scheduled(controller, env, ctx);
  },
};