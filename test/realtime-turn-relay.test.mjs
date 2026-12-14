import test from 'node:test';
import assert from 'node:assert/strict';
import { realtimeIceServers, realtimeTurnConfigured } from '../realtime-control.js';

test('without a TURN key, sessions fall back to STUN only', async () => {
  assert.equal(realtimeTurnConfigured({}), false);
  assert.deepEqual(await realtimeIceServers({}), [{ urls: 'stun:stun.cloudflare.com:3478' }]);
});

test('TURN credentials are minted server-side, port 53 dropped, TLS 443 kept, key never exposed', async () => {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.authorization });
    return new Response(JSON.stringify({ iceServers: [
      { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
    ] }), { status: 201 });
  };
  try {
    const env = { REALTIME_TURN_KEY_ID: 'a'.repeat(32), REALTIME_TURN_KEY_API_TOKEN: 'secret-token-xyz'.repeat(4) };
    assert.equal(realtimeTurnConfigured(env), true);
    const servers = await realtimeIceServers(env);
    assert.match(calls[0].url, /\/turn\/keys\/a{32}\/credentials\/generate-ice-servers$/);
    assert.equal(calls[0].auth, `Bearer ${env.REALTIME_TURN_KEY_API_TOKEN}`);
    const urls = servers.flatMap(s => s.urls);
    assert.ok(urls.includes('turns:turn.cloudflare.com:443?transport=tcp'));
    assert.ok(!urls.some(u => /:53(\?|$)/.test(u)));
    assert.ok(!JSON.stringify(servers).includes(env.REALTIME_TURN_KEY_API_TOKEN));
    await realtimeIceServers(env);
    assert.equal(calls.length, 1, 'credentials are cached, not minted per session');
  } finally { globalThis.fetch = original; }
});
