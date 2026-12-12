// operator-push-vapid-403-20261212: the served/sent VAPID public key must match the signing key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { vapidPublicKey, b64 } from '../notification-webpush.js';

test('VAPID public key is derived from the private JWK even if the stored public key differs', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const env = { NOTIFICATION_VAPID_PRIVATE_JWK: JSON.stringify(jwk), NOTIFICATION_VAPID_PUBLIC_KEY: 'stale-mismatched-key' };
  assert.equal(vapidPublicKey(env), b64(raw));
  assert.equal(vapidPublicKey({ NOTIFICATION_VAPID_PUBLIC_KEY: 'only' }), 'only');
});

test('register flow replaces a subscription made with another key or refused by the gateway', async () => {
  const page = await readFile(new URL('../mail-admin-page.js', import.meta.url), 'utf8');
  assert.match(page, /if\(!same\|\|opPushRefused\)\{await sub\.unsubscribe\(\)/);
  const control = await readFile(new URL('../mail-control.js', import.meta.url), 'utf8');
  assert.match(control, /publicKey:ready\?vapidPublicKey\(env\):null/);
});
