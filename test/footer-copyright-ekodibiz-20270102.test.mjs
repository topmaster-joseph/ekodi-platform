// 2027-01-02 회장 결정: 저작권은 EKODIBIZ만. Workers 전역 시점 시계는 0(1970)이라 공통 푸터 연도는 고정값이어야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EKODI_USER_FOOTER } from '../config/user-footer.js';

test('shared footer copyright names only EKODIBIZ with a fixed year (never computed at module load)', () => {
  assert.match(EKODI_USER_FOOTER.copyright, /^© 20\d\d EKODIBIZ\. All rights reserved\.$/);
  assert.doesNotMatch(EKODI_USER_FOOTER.copyright, /1970/);
  const src = readFileSync(new URL('../config/user-footer.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /copyright:`[^`]*new Date/);
});
