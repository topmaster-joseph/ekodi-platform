// EKODI-MAIL-REAUTH-DETECT-001: Google 갱신 실패 종류 구분과 '다시 연결 필요' 표시.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { refreshGoogleMailToken } from '../mail-google-adapter.js';

test('token refresh failure keeps the Google error kind (not the secret)', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }), { status: 400 });
  try {
    await assert.rejects(refreshGoogleMailToken({ GOOGLE_MAIL_CLIENT_ID: 'id', GOOGLE_MAIL_CLIENT_SECRET: 's' }, 'rt'), (e) => e.code === 'GOOGLE_TOKEN_EXCHANGE_FAILED' && e.googleError === 'invalid_grant' && e.status === 400);
  } finally { globalThis.fetch = real; }
});

test('mail control marks reauth_required on invalid_grant and separates client misconfiguration', () => {
  const src = readFileSync(new URL('../mail-control.js', import.meta.url), 'utf8');
  assert.match(src, /googleError==='invalid_grant'[\s\S]{0,200}connection_status='reauth_required'/);
  assert.match(src, /code:'MAIL_REAUTH_REQUIRED',status:409/);
  assert.match(src, /code:'MAIL_GOOGLE_CLIENT_INVALID',status:503/);
  const admin = readFileSync(new URL('../mail-admin-page.js', import.meta.url), 'utf8');
  assert.match(admin, /reauth_required:\['다시 연결 필요'/, 'admin page already renders the reconnect badge');
});
