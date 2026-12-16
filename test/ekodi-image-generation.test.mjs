import test from 'node:test';
import assert from 'node:assert/strict';
import { generateEkodiImage, imageProviderStatus, WORKERS_AI_IMAGE_MODEL } from '../ekodi-image-generation.js';

const JPEG_B64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
const PNG_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');

test('Workers AI open-weights FLUX is tried first and labelled AI-generated', async () => {
  const calls = [];
  const env = { AI: { run: async (model, input) => { calls.push({ model, input }); return { image: JPEG_B64 }; } } };
  const r = await generateEkodiImage(env, { prompt: '공방 작업대', steps: 99 }, { fetchImpl: () => assert.fail('no paid call') });
  assert.equal(r.ok, true); assert.equal(r.provider, 'cloudflare-workers-ai'); assert.equal(r.aiGenerated, true);
  assert.equal(r.contentType, 'image/jpeg'); assert.equal(calls[0].model, WORKERS_AI_IMAGE_MODEL); assert.equal(calls[0].input.steps, 8);
});

test('paid Vercel fallback is never used without explicit enable, key and delegated budget', async () => {
  const env = { AI: { run: async () => { throw new Error('neurons exhausted'); } }, EKODI_PROVIDER_VERCEL_AI_GATEWAY_ENABLED: 'true', AI_GATEWAY_API_KEY: 'k' };
  const r = await generateEkodiImage(env, { prompt: 'x' }, { fetchImpl: () => assert.fail('must not call paid provider') });
  assert.equal(r.ok, false); assert.equal(r.error, 'no_image_provider_available');
  assert.equal(imageProviderStatus(env)[1].available, false);
});

test('Vercel fallback works within delegated budget and never leaks the key', async () => {
  let seen;
  const env = { EKODI_PROVIDER_VERCEL_AI_GATEWAY_ENABLED: 'on', AI_GATEWAY_API_KEY: 'secret-key', EKODI_PROVIDER_VERCEL_AI_GATEWAY_MONTHLY_BUDGET_USD: '1' };
  const r = await generateEkodiImage(env, { prompt: 'x' }, { fetchImpl: async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ data: [{ b64_json: PNG_B64 }] }), { status: 200 }); } });
  assert.equal(r.ok, true); assert.equal(r.provider, 'vercel-ai-gateway'); assert.equal(r.contentType, 'image/png');
  assert.equal(seen.url, 'https://ai-gateway.vercel.sh/v1/images/generations');
  assert.equal(JSON.parse(seen.init.body).response_format, 'b64_json');
  assert.ok(!JSON.stringify(r).includes('secret-key'));
});

test('empty prompt and non-image payloads are rejected', async () => {
  assert.equal((await generateEkodiImage({}, { prompt: '  ' })).error, 'prompt_required');
  const env = { AI: { run: async () => ({ image: Buffer.from('<html>').toString('base64') }) } };
  const r = await generateEkodiImage(env, { prompt: 'x' });
  assert.equal(r.ok, false); assert.equal(r.attempts[0].error, 'empty_or_invalid_image');
});
