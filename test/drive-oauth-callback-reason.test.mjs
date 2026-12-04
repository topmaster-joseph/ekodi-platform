import test from 'node:test';
import assert from 'node:assert/strict';
import { oauthCallbackFailureMessage as msg } from '../google-drive-storage-control.js';

test('Google 연결 실패 화면은 원인과 다시 시도 방법을 알려 준다', () => {
  assert.match(msg({ code:'GOOGLE_SCOPE_NOT_GRANTED' }), /모든 항목에 체크/);
  assert.match(msg({ message:'Request had insufficient authentication scopes.' }), /모든 항목에 체크/);
  assert.match(msg({ code:'GOOGLE_REAUTH_REQUIRED', googleError:'invalid_grant' }), /이미 사용되었거나 만료/);
  assert.match(msg({ code:'GOOGLE_TOKEN_EXCHANGE_FAILED', googleError:'redirect_uri_mismatch' }), /오류 코드: redirect_uri_mismatch/);
  assert.match(msg(new Error('boom')), /오류 코드: GOOGLE_OAUTH_CALLBACK_FAILED/);
  assert.match(msg({}), /\/admin\/settings\/storage/);
  assert.doesNotMatch(msg({ googleError:'<script>', code:'GOOGLE_TOKEN_EXCHANGE_FAILED' }), /<script>/);
});
