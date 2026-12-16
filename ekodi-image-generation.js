// EKODI image generation router (issue #11160 follow-up, 2026-12-06).
//
// Order (AI-COST-001 free-first, ai-provider-independence adapter style):
//   1. cloudflare-workers-ai  @cf/black-forest-labs/flux-1-schnell
//      Open-weights FLUX.1 [schnell] on EKODI's own Cloudflare account (Workers AI
//      binding env.AI, free daily neurons). Runs on EKODI infrastructure, so it does
//      not depend on any external AI session's network allowlist.
//   2. vercel-ai-gateway  (OpenAI-compatible POST /v1/images/generations)
//      Only when explicitly enabled AND a positive monthly USD budget is delegated
//      (EKODI_PROVIDER_VERCEL_AI_GATEWAY_MONTHLY_BUDGET_USD). Key comes from the
//      Worker secret AI_GATEWAY_API_KEY and is never returned or logged.
// Every result is labelled aiGenerated:true so pages can disclose it honestly.
import { runWorkersAi } from './ekodi-workers-ai.js';

export const WORKERS_AI_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
export const VERCEL_GATEWAY_IMAGE_URL = 'https://ai-gateway.vercel.sh/v1/images/generations';
export const VERCEL_DEFAULT_IMAGE_MODEL = 'recraft/recraft-v4.1-flash-v2';
const ENABLED = new Set(['1', 'true', 'yes', 'on', 'enabled']);
const MAX_PROMPT = 2048;

function on(value) { return ENABLED.has(String(value ?? '').trim().toLowerCase()); }
function budgetUsd(env) {
  const n = Number(env?.EKODI_PROVIDER_VERCEL_AI_GATEWAY_MONTHLY_BUDGET_USD);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function decodeBase64(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function sniff(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return '';
}

export function imageProviderStatus(env = {}) {
  return Object.freeze([
    { id: 'cloudflare-workers-ai', model: WORKERS_AI_IMAGE_MODEL, available: Boolean(env?.AI?.run), costClass: 'free-preferred', openWeights: true, priority: 5 },
    { id: 'vercel-ai-gateway', model: String(env?.EKODI_PROVIDER_VERCEL_AI_GATEWAY_IMAGE_MODEL || VERCEL_DEFAULT_IMAGE_MODEL),
      available: on(env?.EKODI_PROVIDER_VERCEL_AI_GATEWAY_ENABLED) && Boolean(env?.AI_GATEWAY_API_KEY) && budgetUsd(env) > 0,
      costClass: 'metered-paid', delegatedBudgetUsd: budgetUsd(env), priority: 40 },
  ]);
}

export async function generateEkodiImage(env = {}, request = {}, { fetchImpl = globalThis.fetch, waitUntil } = {}) {
  const prompt = String(request.prompt || '').trim().slice(0, MAX_PROMPT);
  if (!prompt) return { ok: false, error: 'prompt_required' };
  const attempts = [];

  if (env?.AI?.run) {
    try {
      const out = await runWorkersAi(env, WORKERS_AI_IMAGE_MODEL, { prompt, steps: Math.min(8, Math.max(1, Number(request.steps) || 6)) },
        { capability: 'image', module: String(request.module || 'image-generation'), waitUntil });
      const bytes = decodeBase64(out?.image);
      const contentType = sniff(bytes);
      if (bytes.length && contentType) return { ok: true, provider: 'cloudflare-workers-ai', model: WORKERS_AI_IMAGE_MODEL, contentType, bytes, aiGenerated: true, attempts };
      attempts.push({ provider: 'cloudflare-workers-ai', error: 'empty_or_invalid_image' });
    } catch (error) {
      attempts.push({ provider: 'cloudflare-workers-ai', error: String(error?.message || error).slice(0, 120) });
    }
  } else attempts.push({ provider: 'cloudflare-workers-ai', error: 'binding_unavailable' });

  const vercel = imageProviderStatus(env)[1];
  if (!vercel.available) {
    attempts.push({ provider: 'vercel-ai-gateway', error: 'not_enabled_or_no_delegated_budget' });
    return { ok: false, error: 'no_image_provider_available', attempts };
  }
  try {
    const res = await fetchImpl(VERCEL_GATEWAY_IMAGE_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.AI_GATEWAY_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: vercel.model, prompt, n: 1, response_format: 'b64_json' }),
    });
    if (!res.ok) throw new Error(`gateway_http_${res.status}`);
    const json = await res.json();
    const bytes = decodeBase64(json?.data?.[0]?.b64_json);
    const contentType = sniff(bytes);
    if (!bytes.length || !contentType) throw new Error('empty_or_invalid_image');
    return { ok: true, provider: 'vercel-ai-gateway', model: vercel.model, contentType, bytes, aiGenerated: true, attempts };
  } catch (error) {
    attempts.push({ provider: 'vercel-ai-gateway', error: String(error?.message || error).slice(0, 120) });
    return { ok: false, error: 'all_image_providers_failed', attempts };
  }
}
