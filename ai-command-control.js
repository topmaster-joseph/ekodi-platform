import authWorker from './auth-worker.js';
import { chooseEkodiExecution, sanitizeAiConnectionStatus } from './ekodi-ai-sovereignty-gate.js';
import { providerStatus } from './ai-control-provider-router.js';
import { findReusableComposition } from './ekodi-capability-ecosystem.js';
import { isSameOriginAdminMutation, prepareAdminOrchestratorSubmission, evaluateAdminOrchestratorSubmission } from './ekodi-ai-orchestrator-admin-handoff.js';
import { getCoreAiGatewayStatus } from './core-ai-gateway.js';
import { previewSiteAiMicroIntent } from './ekodi-site-ai-intent-preview.js';
import { readSiteAiFleet } from './ekodi-site-ai-fleet-readonly.js';
import { readSiteAiDeskOverview, setSiteAiSitePolicy } from './site-ai-desk.js';
import siteAiCapabilityRegistry from './config/capability-registry.json' with { type: 'json' };
import siteAiLifecycleRegistry from './config/site-lifecycle-registry.json' with { type: 'json' };
import { adminAuthorityForRole, hasEkodiCapability } from './ekodi-authorization.js';
import {
  getAiCollaborationAdminSnapshot,
  listAiCollaborationAudit,
  resetAiCollaborationPolicy,
  saveAiCollaborationPolicy,
} from './ai-collaboration-settings.js';
import {
  getEkodiCommandLedgerStatus,
  getEkodiCommandTask,
  ingestEkodiPulse,
  listEkodiCommandTasks,
} from './ekodi-command-ledger.js';
import { getEkodiConsultationHistory } from './ekodi-consultation-ledger.js';
import { getEkodiProviderOperationalReadiness, runEkodiCommandQueue } from './ekodi-pulse-runtime.js';
import { getLatestAutonomousHealthSnapshot } from './ekodi-autonomous-health-telemetry.js';
import {
  approveOrchestratorTaskForPlatformAdmin,
  getOrchestratorTaskStatusForPlatformAdmin,
  listOrchestratorHumanGatesForPlatformAdmin,
  submitOrchestratorTask,
  resolveOrchestratorPlatformAdminIdentity,
} from './ekodi-orchestrator-task-adapter.js';
import { collectPlatformRuntimeObservations } from './ekodi-platform-observer.js';
import { runRuntimeAutonomicControlPlane } from './ekodi-autonomic-control-plane.js';
import { buildFleetStatus, projectLiveFleetRegistry, renderFleetStatusHtml } from './ekodi-fleet-status.js';
import ecosystemServices from './config/ecosystem-services.json' with { type: 'json' };
import { githubOperationsSnapshot } from './github-operations-webhook.js';
import {githubProbeReadModel,runGithubAppReadonlyCanary} from './github-app-probe-control.js';

const PREFIX = '/api/control/ai/v8';
const COLLABORATION_PATH = `${PREFIX}/collaboration-settings`;

function text(value, max = 1200) {
  return String(value ?? '').trim().slice(0, max);
}

function json(request, env, data, status = 200) {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  const origin = String(request.headers.get('origin') || '').trim();
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (origin && allowed.includes(origin)) {
    headers.set('access-control-allow-origin', origin);
    headers.set('vary', 'Origin');
  }
  return new Response(JSON.stringify(data), { status, headers });
}

async function sessionCheck(request, env) {
  const url = new URL(request.url);
  url.pathname = '/api/session';
  url.search = '';
  const response = await authWorker.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers }), env);
  if (!response.ok) return { response };
  const session = await response.clone().json().catch(() => null);
  return { response, session };
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

function sessionCapabilityGranted(session = {}, required = '') {
  const role = text(session.role || session.authority?.role || 'viewer', 80).toLowerCase();
  const authority = session.authority && typeof session.authority === 'object' ? session.authority : adminAuthorityForRole(role);
  return hasEkodiCapability(authority.capabilities || [], required, authority.deniedCapabilities || []);
}

function pulseInput(body = {}, session = {}) {
  const source = body.event && typeof body.event === 'object' ? body.event : body;
  const summary = text(source.summary || source.message || body.goal, 1000);
  return {
    taskId: text(body.taskId, 120) || undefined,
    goal: text(body.goal || summary, 1200),
    risk: text(body.risk || 'normal', 20).toLowerCase(),
    target: body.target && typeof body.target === 'object' ? body.target : {},
    delegation: body.delegation && typeof body.delegation === 'object' ? body.delegation : {},
    context: {
      ...(body.context && typeof body.context === 'object' ? body.context : {}),
      requestedBy: text(session.email || 'admin', 200),
      source: 'admin-ai-command-center',
    },
    maxAttempts: body.maxAttempts,
    event: {
      id: text(source.id || source.eventId, 120) || undefined,
      kind: text(source.kind || source.type || 'manual_goal', 60).toLowerCase(),
      source: text(source.source || 'admin-ai-command-center', 120),
      summary,
      changeClass: text(source.changeClass || 'green', 80).toLowerCase(),
      actionable: source.actionable !== false,
      requiresHumanDecision: source.requiresHumanDecision === true,
    },
  };
}

async function collaborationResponse(request, env, session, url) {
  const writeAction = request.method === 'PUT' || (request.method === 'POST' && url.pathname === `${COLLABORATION_PATH}/reset`);
  const requiredCapability = writeAction ? 'ai:operate' : 'ai:read';
  const role = text(session.role || session.authority?.role || 'viewer', 80).toLowerCase();
  if (writeAction && role !== 'super_admin') return json(request, env, { error: 'global_policy_super_admin_required', capability: requiredCapability }, 403);
  if (!sessionCapabilityGranted(session, requiredCapability)) return json(request, env, { error: 'capability_required', capability: requiredCapability }, 403);
  if (request.method === 'GET' && url.pathname === COLLABORATION_PATH) {
    return json(request, env, { ok: true, ...(await getAiCollaborationAdminSnapshot(env)) });
  }
  if (request.method === 'GET' && url.pathname === `${COLLABORATION_PATH}/audit`) {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 50);
    return json(request, env, { ok: true, audit: await listAiCollaborationAudit(env, limit) });
  }
  if (request.method === 'PUT' && url.pathname === COLLABORATION_PATH) {
    const body = await readJson(request);
    if (!body || typeof body !== 'object') return json(request, env, { error: '유효한 협업 설정 JSON이 필요합니다.', code: 'INVALID_COLLABORATION_POLICY' }, 400);
    const saved = await saveAiCollaborationPolicy(env, body.policy || body, session.email || 'admin', 'update');
    return json(request, env, { ok: true, ...saved, snapshot: await getAiCollaborationAdminSnapshot(env) });
  }
  if (request.method === 'POST' && url.pathname === `${COLLABORATION_PATH}/reset`) {
    const saved = await resetAiCollaborationPolicy(env, session.email || 'admin');
    return json(request, env, { ok: true, ...saved, snapshot: await getAiCollaborationAdminSnapshot(env) });
  }
  return null;
}

function consultationSummary(task, request) {
  const receipt = task?.result?.consultationReceipt || null;
  const execution = receipt?.execution || task?.result?.consultation || task?.evidence?.consultation || null;
  const path = receipt?.links?.detail || task?.plan?.consultationDetailPath || `${PREFIX}/tasks/${encodeURIComponent(task.id)}/consultation`;
  return Object.freeze({
    status: execution?.status || (task?.plan?.consultationDecision ? 'pending' : 'not_recorded'),
    displayLabel: execution?.displayLabel || task?.plan?.consultationDecision?.displayLabel || '협의 기록 없음',
    actualCallCount: Number(execution?.actualCallCount || 0),
    actualProviderCount: Number(execution?.actualProviderCount || 0),
    detailPath: path,
    detailUrl: new URL(path, request.url).toString(),
    receiptHash: receipt?.hash || null,
  });
}

export async function handleEkodiV8CommandControl(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(PREFIX)) return null;

  if (request.method === 'OPTIONS') {
    return json(request, env, { ok: true }, 204);
  }

  const auth = await sessionCheck(request, env);
  if (!auth.session?.authenticated) return auth.response;
  if (!env.DB?.prepare) return json(request, env, { error: 'Command Ledger DB가 연결되지 않았습니다.', code: 'COMMAND_LEDGER_DB_UNAVAILABLE' }, 503);

  const collaboration = await collaborationResponse(request, env, auth.session, url);
  if (collaboration) return collaboration;

  const platformRole = text(auth.session.role || auth.session.authority?.role, 80).toLowerCase();
  const requirePlatformSuperAdmin = requiredCapability => {
    if (platformRole !== 'super_admin') return json(request, env, { error:'platform_super_admin_required', code:'ORCHESTRATOR_SUPER_ADMIN_REQUIRED' }, 403);
    if (!sessionCapabilityGranted(auth.session, requiredCapability)) return json(request, env, { error:'capability_required', capability:requiredCapability }, 403);
    return null;
  };

  // Super-admin-only read of site improvement history; no claim of live Site AI agents.
  if (url.pathname === `${PREFIX}/site-ai/fleet`) {
    const denied = requirePlatformSuperAdmin('ai:read'); if (denied) return denied;
    if (request.method !== 'GET')
      return json(request, env, { ok:false,code:'SITE_AI_FLEET_READ_ONLY' }, 405);
    const snapshot = await readSiteAiFleet(env, siteAiLifecycleRegistry);
    return json(request, env, { ok:true, ...snapshot });
  }

  // Central EKODI view of the Site AI Desk: per-site outcomes, escalations and
  // the per-site pause switch. Site AIs keep running independently unless paused.
  if (url.pathname === `${PREFIX}/site-ai/desk`) {
    const denied = requirePlatformSuperAdmin('ai:read'); if (denied) return denied;
    if (request.method !== 'GET') return json(request, env, { ok:false, code:'SITE_AI_DESK_READ_ONLY' }, 405);
    return json(request, env, await readSiteAiDeskOverview(env));
  }
  if (url.pathname === `${PREFIX}/site-ai/desk/policy`) {
    const denied = requirePlatformSuperAdmin('ai:operate'); if (denied) return denied;
    if (request.method !== 'PUT') return json(request, env, { ok:false, code:'SITE_AI_POLICY_PUT_ONLY' }, 405);
    if (!isSameOriginAdminMutation(request)) return json(request, env, { ok:false, code:'SITE_AI_POLICY_SAME_ORIGIN_REQUIRED' }, 403);
    const input = await readJson(request);
    const saved = await setSiteAiSitePolicy(env, input || {}, auth.session.email || 'super_admin');
    return json(request, env, saved, saved.ok ? 200 : 400);
  }

  // EKODI site-AI advisory-only intent preview. This never allocates authority or tasks.
  // Caller-supplied site ID is a registry locator, not a verified workspace identity.
  if (request.method === 'POST' && url.pathname === `${PREFIX}/site-ai/intent-preview`) {
    const denied = requirePlatformSuperAdmin('ai:read'); if (denied) return denied;
    if (!isSameOriginAdminMutation(request)) {
      return json(request, env, { ok:false, code:'SITE_AI_PREVIEW_SAME_ORIGIN_REQUIRED' }, 403);
    }
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return json(request, env, { ok:false, code:'JSON_CONTENT_TYPE_REQUIRED' }, 415);
    }
    const input = await readJson(request);
    try {
      const plan = previewSiteAiMicroIntent(input, {
        capabilities:siteAiCapabilityRegistry,
        sites:siteAiLifecycleRegistry,
      });
      return json(request, env, { ok:true, previewOnly:true, executionAuthorized:false, plan });
    } catch (error) {
      return json(request, env, {
        ok:false, code:text(error?.message || 'INVALID_SITE_AI_INTENT', 80),
        executionAuthorized:false,
      }, 400);
    }
  }

  // Super-admin only: the explicit probe is a bounded READ-ONLY GitHub API
  // measurement, not a GitHub write, dispatch or release. Browser cannot
  // select repository, installation, scope, secret, operation or arbitrary URL.
  if (url.pathname === PREFIX + '/github/readonly-probe') {
    const denied = requirePlatformSuperAdmin('ai:operate'); if (denied) return denied;
    if (request.method !== 'POST')
      return json(request, env, {ok:false,code:'GITHUB_PROBE_POST_ONLY'},405);
    if (!isSameOriginAdminMutation(request))
      return json(request, env, {ok:false,code:'GITHUB_PROBE_SAME_ORIGIN_REQUIRED'},403);
    if (!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))
      return json(request, env, {ok:false,code:'GITHUB_PROBE_JSON_REQUIRED'},415);
    const input=await readJson(request);
    if (!input || Object.keys(input).length!==1 || input.confirm!=='readonly_quota_probe')
      return json(request, env, {ok:false,code:'GITHUB_PROBE_CONFIRMATION_REQUIRED'},400);
    const result=await runGithubAppReadonlyCanary(env);
    return json(request,env,result,result.ok?200:503);
  }

  // Read-only GitHub operational evidence under existing platform super-admin authorization.
  if (url.pathname === PREFIX + '/github') {
    const denied = requirePlatformSuperAdmin('ai:read'); if (denied) return denied;
    if (request.method !== 'GET') return json(request, env, {ok:false,code:'GITHUB_CONTROL_READ_ONLY'},405);
    try {
      const [snapshot,probe]=await Promise.all([
        githubOperationsSnapshot(env,url.searchParams.get('limit')||30),
        githubProbeReadModel(env),
      ]);
      return json(request, env, {ok:true,...snapshot,probe});
    } catch {
      return json(request, env, {ok:false,code:'GITHUB_OPERATIONS_STORAGE_UNAVAILABLE'},503);
    }
  }

  // Read-only decision preview; never runs AI, issues tokens, or grants execution rights.
  if (request.method === 'POST' && url.pathname === `${PREFIX}/sovereignty/preview`) {
    const denied = requirePlatformSuperAdmin('ai:read'); if (denied) return denied;
    const body = await readJson(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json(request, env, { ok:false, code:'INVALID_SOVEREIGNTY_PREVIEW' }, 400);
    }
    const statuses = providerStatus(env).filter(item => item?.id && item?.kind === 'official-api');
    const readiness = await getEkodiProviderOperationalReadiness(env);
    const idAliases = { 'openai-api':'openai', 'anthropic-api':'anthropic', 'gemini-free':'gemini' };
    const healthById = new Map((readiness.providers || []).map(item => [item.id, item]));
    const healthy = id => readiness.readinessBasis === 'verified-provider-health'
      && healthById.get(idAliases[id] || id)?.operational === true;
    const providers = statuses.map(item => ({
      id:item.id, available:item.available === true && healthy(item.id), automationAllowed:true,
      trustClass:'external', costClass:item.costClass, priority:100,
    }));
    const suggestions = findReusableComposition(text(body.goal || body.capabilityId, 500), 5)
      .map(item => ({ id:item.capability.id, name:item.capability.name, score:item.score }));
    const decision = chooseEkodiExecution({
      capabilityId:text(body.capabilityId,120),
      // Never trust client-supplied "verified" capability claims.
      capabilities:[],
      risk:text(body.risk || 'normal',20),
      sensitive:body.sensitive === true,
      paidApproved:false,
      providers,
    });
    const connections = statuses.map(item => sanitizeAiConnectionStatus({
      id:item.id, available:item.available === true, configured:item.configured === true,
      healthVerified:healthy(item.id),
      authMethod:item.configured ? 'api-key' : 'unconfigured',
    }));
    const credentialVault = Object.freeze({
      configured: Boolean(String(env.USER_AI_CREDENTIAL_ENCRYPTION_KEY || '').trim()),
      scope:'per-user',
      sharingWithPlatformOrchestrator:false,
      supportedProviderIds:['gemini-api','openai-api','claude-api'],
      credentialValuesReturned:false,
    });
    return json(request, env, { ok:true, previewOnly:true, executionAuthorized:false,
      decision, connections, reusableSuggestions:suggestions, credentialVault,
      notice:'Provider configured status is not proof of healthy connection. Reuse suggestions are not execution authority. Local provider verification is not yet wired.' });
  }

  // Read-only proof that the existing logged-in administrator can submit official tasks.
  // Does not issue credentials, elevate privileges, approve a human gate or authorize release.
  if (url.pathname === `${PREFIX}/orchestrator/session`) {
    if (request.method !== 'GET') return json(request, env, { ok:false, code:'ORCHESTRATOR_SESSION_READ_ONLY' }, 405);
    if (url.origin !== 'https://ekodi.kr' || ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')||'') ||
        (request.headers.get('origin') && request.headers.get('origin') !== url.origin)) {
      return json(request, env, { ok:false, code:'ORCHESTRATOR_SAME_ORIGIN_REQUIRED' }, 403);
    }
    const readDenied = requirePlatformSuperAdmin('ai:read'); if (readDenied) return readDenied;
    const operateDenied = requirePlatformSuperAdmin('ai:operate'); if (operateDenied) return operateDenied;
    try {
      const identity = await resolveOrchestratorPlatformAdminIdentity(env, auth.session);
      if (!identity) return json(request, env, { ok:false, code:'ORCHESTRATOR_CANONICAL_ADMIN_REQUIRED' }, 403);
      return json(request, env, {
        ok:true, code:'EKODI_ORCHESTRATOR_SESSION_READY',
        sessionAuthenticated:true, canonicalAdminVerified:true,
        taskSubmissionAllowed:true, taskStatusAllowed:true,
        authority:'ekodi-orchestrator', transport:'first-party-https',
        executionAuthorized:false, deploymentAuthorized:false, productionVerified:false,
      });
    } catch {
      return json(request, env, { ok:false, code:'ORCHESTRATOR_SESSION_UNAVAILABLE' }, 503);
    }
  }

  // Official first-party task submission; creates a genuine Orchestrator task/branch
  // but never authorizes a merge, deployment, payment, or human-gate bypass.
  if (request.method === 'POST' && url.pathname === `${PREFIX}/orchestrator/submit`) {
    const denied = requirePlatformSuperAdmin('ai:operate'); if (denied) return denied;
    if (!isSameOriginAdminMutation(request)) {
      return json(request, env, { ok:false, code:'ORCHESTRATOR_SAME_ORIGIN_REQUIRED' }, 403);
    }
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return json(request, env, { ok:false, code:'JSON_CONTENT_TYPE_REQUIRED' }, 415);
    }
    const body = await readJson(request);
    let input;
    try {
      input = prepareAdminOrchestratorSubmission(body);
    } catch (error) {
      return json(request, env, { ok:false, code:text(error?.message || 'INVALID_ORCHESTRATOR_SUBMISSION',100) }, 400);
    }
    try {
      const identity = await resolveOrchestratorPlatformAdminIdentity(env, auth.session);
      if (!identity) {
        return json(request, env, { ok:false, code:'ORCHESTRATOR_CANONICAL_ADMIN_REQUIRED' }, 403);
      }
      const task = await submitOrchestratorTask(env, identity, input);
      const receipt = evaluateAdminOrchestratorSubmission(task);
      if (!receipt.accepted) {
        return json(request, env, {
          ok:false, code:'ORCHESTRATOR_TASK_NOT_ACCEPTED',
          taskId:receipt.taskId, state:receipt.state,
          deploymentAuthorized:false, executionAuthorized:false,
        }, 409);
      }
      return json(request, env, {
        ok:true, code:'EKODI_ORCHESTRATOR_TASK_SUBMITTED',
        ...receipt,
        notice:'Task accepted, but official release receipt, human gates, CI and production verification remain required.',
      }, 202);
    } catch (error) {
      console.error('EKODI admin Orchestrator submission failed', error?.message || 'error');
      return json(request, env, { ok:false, code:'ORCHESTRATOR_SUBMISSION_UNAVAILABLE' }, 503);
    }
  }

  if (request.method === 'GET' && url.pathname === `${PREFIX}/orchestrator/human-gates`) {
    const denied = requirePlatformSuperAdmin('ai:read'); if (denied) return denied;
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 50);
    const tasks = await listOrchestratorHumanGatesForPlatformAdmin(env, auth.session, { limit });
    return json(request, env, { ok:true, code:'ORCHESTRATOR_HUMAN_GATES', tasks });
  }

  const orchestratorTaskMatch = url.pathname.match(/^\/api\/control\/ai\/v8\/orchestrator\/tasks\/([^/]+)$/);
  if (request.method === 'GET' && orchestratorTaskMatch) {
    const denied = requirePlatformSuperAdmin('ai:read'); if (denied) return denied;
    const task = await getOrchestratorTaskStatusForPlatformAdmin(env, auth.session, decodeURIComponent(orchestratorTaskMatch[1]));
    if (!task) return json(request, env, { error:'Orchestrator task를 찾을 수 없습니다.', code:'ORCHESTRATOR_TASK_NOT_FOUND' }, 404);
    return json(request, env, { ok:true, task });
  }

  const orchestratorApproveMatch = url.pathname.match(/^\/api\/control\/ai\/v8\/orchestrator\/tasks\/([^/]+)\/approve$/);
  if (request.method === 'POST' && orchestratorApproveMatch) {
    const denied = requirePlatformSuperAdmin('ai:operate'); if (denied) return denied;
    const body = await readJson(request);
    if (!body || !Number.isInteger(Number(body.expectedStateVersion)) || Number(body.expectedStateVersion) < 1) {
      return json(request, env, { error:'현재 stateVersion이 필요합니다.', code:'ORCHESTRATOR_STATE_VERSION_REQUIRED' }, 400);
    }
    const task = await approveOrchestratorTaskForPlatformAdmin(
      env,
      auth.session,
      decodeURIComponent(orchestratorApproveMatch[1]),
      { expectedStateVersion:Number(body.expectedStateVersion), note:text(body.note,1000) },
    );
    if (!task) return json(request, env, { error:'Orchestrator task를 찾을 수 없습니다.', code:'ORCHESTRATOR_TASK_NOT_FOUND' }, 404);
    return json(request, env, { ok:task.approved===true, task }, task.approved===true ? 200 : 409);
  }

  const commandMutation = request.method === 'POST' && (url.pathname === `${PREFIX}/pulse` || url.pathname === `${PREFIX}/drain`);
  const commandRead = request.method === 'GET';
  const requiredCommandCapability = commandMutation ? 'ai:operate' : commandRead ? 'ai:read' : '';
  if (requiredCommandCapability && !sessionCapabilityGranted(auth.session, requiredCommandCapability)) {
    return json(request, env, { error: 'capability_required', capability: requiredCommandCapability }, 403);
  }

  if (request.method === 'GET' && url.pathname === `${PREFIX}/status`) {
    const [ledger, gateway, readiness, collaborationSettings, latestAutonomousHealth] = await Promise.all([
      getEkodiCommandLedgerStatus(env),
      Promise.resolve(getCoreAiGatewayStatus(env, [])),
      getEkodiProviderOperationalReadiness(env),
      getAiCollaborationAdminSnapshot(env),
      getLatestAutonomousHealthSnapshot(env).catch(() => null),
    ]);
    const observations = await collectPlatformRuntimeObservations(
      env,
      { autonomousHealth: latestAutonomousHealth || {}, readiness, ledger },
      {},
      { now: latestAutonomousHealth?.observedAt || new Date().toISOString() },
    );
    const autonomicControl = runRuntimeAutonomicControlPlane({
      observed: observations.current,
      previousObserved: observations.summary.historicalServices ? observations.previous : null,
      now: latestAutonomousHealth?.observedAt || new Date().toISOString(),
    });
    const autonomic = Object.freeze({
      controlPlaneId: autonomicControl.controlPlaneId,
      reconciliation: autonomicControl.reconciliation.summary,
      twin: Object.freeze({ health: autonomicControl.twin.health, summary: autonomicControl.twin.summary }),
      serviceObservation: observations.summary,
      humanGates: autonomicControl.humanGates,
      authority: autonomicControl.authority,
    });
    return json(request, env, {
      ok: true,
      schemaVersion: 2,
      runtime: 'ekodi-v8-command-plane',
      proactive: true,
      orchestrationByDefault: true,
      consultationByNeed: true,
      consultationPolicy: 'AI-CONSULT-001',
      collaborationByDefault: false,
      configuredCollaborationPreference: collaborationSettings.policy.collaborationByDefault,
      executionRule: collaborationSettings.executionRule,
      durableTaskLedger: true,
      scheduledDrain: true,
      readiness,
      gateway,
      collaboration: collaborationSettings,
      ledger,
      autonomic,
    });
  }

  // Read-only unified fleet status. Joins the existing D1 health read-model
  // into one operator view (JSON) and a human-readable board (HTML). It never
  // probes, mutates, or deploys; automatic rollback stays with guarded-release.
  if (request.method === 'GET' && (url.pathname === `${PREFIX}/fleet` || url.pathname === `${PREFIX}/fleet/view`)) {
    // A failed D1 read is unknown evidence, never an empty successful check.
    // Isolate each read so one missing table does not conceal valid failures
    // reported by the other source.
    const readRows = async (sql) => {
      try {
        const result = await env.DB.prepare(sql).all();
        if (!Array.isArray(result?.results)) throw new Error('invalid_read_model');
        return { rows: result.results, failed: false };
      } catch {
        return { rows: [], failed: true };
      }
    };
    const [latestRes, envRes] = await Promise.all([
      readRows('SELECT service_id, status, http_status, response_ms, detail, checked_at FROM service_check_latest'),
      readRows('SELECT environment, service_id, service_name, host, status, http_status, response_ms, detail, checked_at FROM cloudflare_environment_checks'),
    ]);
    const model = buildFleetStatus({
      now: new Date().toISOString(),
      latestChecks: latestRes.rows,
      environmentChecks: envRes.rows,
      registryServices: projectLiveFleetRegistry(ecosystemServices.services),
      observationFailures: [
        latestRes.failed && 'service_check_latest',
        envRes.failed && 'cloudflare_environment_checks',
      ].filter(Boolean),
    });
    if (url.pathname === `${PREFIX}/fleet/view`) {
      return new Response(renderFleetStatusHtml(model), {
        status: 200,
        headers: new Headers({
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        }),
      });
    }
    return json(request, env, { ok: true, fleet: model });
  }

  if (request.method === 'GET' && url.pathname === `${PREFIX}/tasks`) {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 30, 1), 100);
    const state = text(url.searchParams.get('state'), 40).toLowerCase();
    const tasks = await listEkodiCommandTasks(env, { limit, state });
    return json(request, env, { ok: true, tasks: tasks.map(task => ({ ...task, consultation: consultationSummary(task, request) })) });
  }

  const consultationMatch = url.pathname.match(/^\/api\/control\/ai\/v8\/tasks\/([^/]+)\/consultation$/);
  if (request.method === 'GET' && consultationMatch) {
    const taskId = decodeURIComponent(consultationMatch[1]);
    const task = await getEkodiCommandTask(env, taskId, { includeEvent: true });
    if (!task) return json(request, env, { error: 'Command task를 찾을 수 없습니다.', code: 'COMMAND_TASK_NOT_FOUND' }, 404);
    const receipt = task.result?.consultationReceipt || null;
    const history = await getEkodiConsultationHistory(env, taskId, { limit: 20 });
    return json(request, env, {
      ok: true,
      taskId,
      summary: consultationSummary(task, request),
      receipt,
      history,
      privacy: { privateReasoningExcluded: true, structuredEvidenceOnly: true },
    }, receipt ? 200 : 202);
  }

  const taskMatch = url.pathname.match(/^\/api\/control\/ai\/v8\/tasks\/([^/]+)$/);
  if (request.method === 'GET' && taskMatch) {
    const task = await getEkodiCommandTask(env, decodeURIComponent(taskMatch[1]), { includeEvent: true });
    if (!task) return json(request, env, { error: 'Command task를 찾을 수 없습니다.', code: 'COMMAND_TASK_NOT_FOUND' }, 404);
    return json(request, env, { ok: true, task: { ...task, consultation: consultationSummary(task, request) } });
  }

  if (request.method === 'POST' && url.pathname === `${PREFIX}/pulse`) {
    const body = await readJson(request);
    if (!body) return json(request, env, { error: '유효한 JSON 요청이 필요합니다.', code: 'INVALID_JSON' }, 400);
    const input = pulseInput(body, auth.session);
    if (!input.goal && !input.event.summary) return json(request, env, { error: 'goal 또는 summary가 필요합니다.', code: 'PULSE_GOAL_REQUIRED' }, 400);
    const task = await ingestEkodiPulse(env, input);
    const execution = body.executeNow === true && task?.id
      ? await runEkodiCommandQueue(env, { limit: 1, taskId: task.id })
      : null;
    const latestTask = task?.id ? await getEkodiCommandTask(env, task.id, { includeEvent: true }) : task;
    return json(request, env, {
      ok: true,
      queued: Boolean(task),
      task: latestTask ? { ...latestTask, consultation: consultationSummary(latestTask, request) } : null,
      execution,
    }, execution ? 200 : 202);
  }

  if (request.method === 'POST' && url.pathname === `${PREFIX}/drain`) {
    const body = await readJson(request) || {};
    const limit = Math.min(Math.max(Number(body.limit) || 1, 1), 3);
    return json(request, env, await runEkodiCommandQueue(env, { limit }));
  }

  return json(request, env, { error: 'EKODI v8 Command 경로를 찾을 수 없습니다.', code: 'COMMAND_CONTROL_NOT_FOUND' }, 404);
}

export const EKODI_V8_COMMAND_CONTROL = Object.freeze({
  version: '1.3.0',
  prefix: PREFIX,
  surfaces: Object.freeze(['status', 'tasks', 'tasks/:taskId/consultation', 'orchestrator/human-gates', 'orchestrator/tasks/:taskId', 'orchestrator/tasks/:taskId/approve', 'pulse', 'drain', 'collaboration-settings', 'collaboration-settings/audit', 'sovereignty/preview', 'orchestrator/submit', 'orchestrator/session', 'site-ai/intent-preview', 'site-ai/fleet']),
});
