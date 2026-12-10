import test from 'node:test';
import assert from 'node:assert/strict';
import { handleStorageGateway } from '../storage-gateway.js';

const localEnv = { DB: { prepare() { throw new Error('should not reach DB'); } }, STORAGE_CREDENTIAL_KEY: 'k', GOOGLE_DRIVE_CLIENT_SECRET: 's', EKODI_STORAGE_GATEWAY_KEY: 'gate-key' };
const req = (host, path, headers = {}) => new Request(`https://${host}/api/storage/v1/docs/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ fileId: 'abcdefgh123' }) });

test('Google Doc endpoints refuse public callers without the gateway key', async () => {
  for (const path of ['upsert', 'export']) {
    const res = await handleStorageGateway(req('public.example.org', path), localEnv);
    assert.equal(res.status, 401, path);
  }
});

test('Google Doc endpoints are reachable for the private service binding and fail closed on bad input', async () => {
  const res = await handleStorageGateway(req('storage.internal', 'upsert'), localEnv);
  const data = await res.json();
  assert.equal(res.status, 400, JSON.stringify(data));
  assert.equal(data.code, 'CANONICAL_STORAGE_ROUTE_REQUIRED');
});
