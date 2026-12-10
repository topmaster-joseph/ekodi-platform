// MALL-DIGITAL-GOODS-001
import test from 'node:test';
import assert from 'node:assert/strict';
import { digitalGatewayInput, digitalReadiness, digitalMerchant } from './digital-gateway.js';

const keys = { PAYMENTS_ENABLED: 'true', TOSS_CLIENT_KEY__DIGITAL: 'test_gck_abc', TOSS_SECRET_KEY__DIGITAL: 'test_gsk_abc' };

test('no digital merchant registered -> closed, never falls back to the mall MID', () => {
  const env = { ...keys, TOSS_CLIENT_KEY__MALL: 'live_gck_x', TOSS_SECRET_KEY__MALL: 'live_gsk_x' };
  assert.equal(digitalMerchant(env).code, 'DIGITAL_MERCHANT_NOT_REGISTERED');
  assert.throws(() => digitalGatewayInput(env, { callerId: 'books' }), e => e.code === 'DIGITAL_MERCHANT_NOT_REGISTERED');
  assert.deepEqual(digitalReadiness(env), { ready: false, profile: 'digital', mode: 'none', missing: ['DIGITAL_MERCHANT_NOT_REGISTERED'] });
});

test('digital profile pointing at the physical-only MID is refused', () => {
  const env = { ...keys, EKODIPAY_MERCHANTS: JSON.stringify({ digital: { mid: 'q_ekodib62hb', label: 'x' } }) };
  assert.throws(() => digitalGatewayInput(env, {}), e => e.code === 'PHYSICAL_MID_NOT_ALLOWED');
  assert.equal(digitalReadiness(env).ready, false);
});

test('registered digital MID + keys -> pinned to the digital profile, no key values exposed', () => {
  const env = { ...keys, EKODIPAY_MERCHANTS: JSON.stringify({ digital: { mid: 'q_digital01', label: '에코디 디지털', owner: 'EKODIBIZ' } }) };
  assert.deepEqual(digitalGatewayInput(env, { callerId: 'books', profileId: 'mall' }), { callerId: 'books', profileId: 'digital' });
  const r = digitalReadiness(env);
  assert.equal(r.ready, true); assert.equal(r.mode, 'test');
  assert.doesNotMatch(JSON.stringify(r), /gck|gsk|q_digital01/);
});
