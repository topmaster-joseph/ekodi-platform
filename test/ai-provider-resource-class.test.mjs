import test from 'node:test';
import assert from 'node:assert/strict';
import { createEkodiAiProviderRegistry } from '../ekodi-ai-provider-registry.js';
import { buildAiOrchestrationPlan } from '../ai-orchestrator-runtime.js';
import { scoreAiResourceCandidate } from '../ai-resource-policy.js';

const env = {
  ENVIRONMENT: 'production', AI: { run: async () => ({ response: 'ok' }) },
  EKODI_PROVIDER_WORKERS_AI_ENABLED: 'true', EKODI_PROVIDER_OPENROUTER_FREE_ENABLED: 'true',
  EKODI_PROVIDER_GROQ_FREE_ENABLED: 'true', EKODI_PROVIDER_HF_FREE_ENABLED: 'true',
  GEMINI_API_KEY: 'x', GOOGLE_AI_API_KEY: 'x', OPENROUTER_API_KEY: 'x', GROQ_API_KEY: 'x',
  HF_TOKEN: 'x', HUGGINGFACE_TOKEN: 'x', HUGGINGFACE_API_KEY: 'x', OPENAI_API_KEY: 'x', ANTHROPIC_API_KEY: 'x',
};

test('every built-in provider declares a resource class the policy knows', () => {
  for (const provider of createEkodiAiProviderRegistry(env)) {
    const result = scoreAiResourceCandidate(provider, { lane: 'autonomous' });
    assert.notEqual(result.blockedBy, 'unknown_resource_class', `${provider.id} has unknown resource class ${provider.resourceClass}`);
  }
});

test('central orchestrator keeps provider diversity: free providers eligible, paid still blocked', () => {
  const plan = buildAiOrchestrationPlan({ taskName: 'probe', lane: 'autonomous', risk: 'high' }, createEkodiAiProviderRegistry(env));
  const blocked = Object.fromEntries(plan.blockedProviders.map(item => [item.id, item.blockedBy]));
  for (const id of ['openrouter-free', 'groq-free', 'huggingface-free-credit', 'cloudflare-workers-ai']) assert.equal(blocked[id], undefined, `${id} blocked by ${blocked[id]}`);
  assert.equal(blocked.openai, 'paid_or_unclassified_cost_requires_explicit_budget');
  assert.equal(blocked.anthropic, 'paid_or_unclassified_cost_requires_explicit_budget');
  assert.ok(plan.primaryProvider && plan.reviewerProvider && plan.primaryProvider !== plan.reviewerProvider, 'high-risk work must get an independent reviewer');
});

test('legacy shared-free-api declarations are still recognised', () => {
  const result = scoreAiResourceCandidate({ id: 'legacy', resourceClass: 'shared-free-api', costClass: 'free-preferred', available: true, officialPath: true }, { lane: 'autonomous' });
  assert.notEqual(result.blockedBy, 'unknown_resource_class');
});
