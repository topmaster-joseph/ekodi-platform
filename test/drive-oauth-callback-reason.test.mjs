import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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

test('Drive API failures show a safe status, reason and stage instead of a bare generic code',async()=>{
  const {oauthCallbackFailureMessage:msg}=await import('../google-drive-storage-control.js');
  const blocked=msg({code:'GOOGLE_DRIVE_API_403',googleError:'accessNotConfigured',stage:'DRIVE_PROFILE'});
  assert.match(blocked,/Google Cloud 프로젝트에서 Drive 사용이 막혀/);
  assert.match(blocked,/GOOGLE_DRIVE_API_403 · accessNotConfigured/);
  const other=msg({code:'GOOGLE_DRIVE_API_500',googleError:'backendError',stage:'DRIVE_PROFILE'});
  assert.match(other,/GOOGLE_DRIVE_API_500 · backendError · DRIVE_PROFILE/);
  assert.match(msg({stage:'CONNECTION_SAVE'}),/GOOGLE_OAUTH_CALLBACK_FAILED · CONNECTION_SAVE/);
  assert.doesNotMatch(msg({code:'X',googleError:'ya29.token<script>'}),/<script>|ya29\./);
});

test('connection-save failures show a short sanitized storage reason',()=>{
  const m=msg({stage:'CONNECTION_SAVE',message:'D1_ERROR: NOT NULL constraint failed: storage_connections.created_by (joseph@ekodi.kr) abcdefghijklmnopqrstuvwxyz123456'});
  assert.match(m,/CONNECTION_SAVE · D1_ERROR: NOT NULL constraint failed: storage_connections.created_by/);
  assert.doesNotMatch(m,/joseph@|abcdefghijklmnopqrstuvwxyz/);
  assert.doesNotMatch(msg({stage:'DRIVE_PROFILE',message:'secret detail'}),/secret detail/);
});

test('primary activation failure is shown with a safe code, and OAuth returns to the apex Storage screen',async()=>{
  const mod=await import('../google-drive-storage-control.js');
  const m=mod.primaryActivationMessage({code:'PRIMARY_SHARED_DRIVE_MANAGER_REQUIRED',detail:'공유드라이브 관리자 권한 <b> joseph@ekodi.kr'});
  assert.match(m,/PRIMARY_SHARED_DRIVE_MANAGER_REQUIRED · 공유드라이브 관리자 권한/);
  assert.doesNotMatch(m,/<b>|joseph@/);
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('../google-drive-storage-control.js',import.meta.url),'utf8');
  assert.match(src,/const ADMIN_ORIGIN = 'https:\/\/ekodi\.kr';/);
  assert.match(src,/const ADMIN_RETURN_PATH = '\/admin\/settings\/storage';/);
  assert.match(src,/if \(!activation\.ok\) return html\(primaryActivationMessage\(activation\)\)/);
});

test('drive-list refusal during auto-activation carries a safe reason',()=>{
  const src=readFileSync(new URL('../google-drive-storage-control.js',import.meta.url),'utf8');
  assert.match(src,/code:'DRIVE_LIST_FAILED',reason:\[error\?\.code,error\?\.googleError,error\?\.recoveryState,error\?\.status\]/);
  assert.match(src,/code:picked\.body\?\.code\|\|'DRIVE_SELECT_REFUSED',detail:String\(picked\.body\?\.reason\|\|''\)/);
});

test('OAuth requests the full Drive scope and shows a readable result page',async()=>{
  const {readFileSync:rf}=await import('node:fs');
  const src=rf(new URL('../google-drive-storage-control.js',import.meta.url),'utf8');
  const scopes=src.slice(src.indexOf('const SCOPES = ['),src.indexOf('];',src.indexOf('const SCOPES = [')));
  assert.match(scopes,/'https:\/\/www\.googleapis\.com\/auth\/drive',/);
  const page=src.slice(src.indexOf('function html(message, ok = false)'),src.indexOf('export function oauthCallbackFailureMessage'));
  assert.match(page,/저장소 화면으로 돌아가기/);
  assert.match(page,/<details[^`]*기술 정보/);
  assert.match(page,/오류 코드: \(\[\^\)\]\*\)/);
});
