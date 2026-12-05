import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('EKODI-CHARACTER-RETIRE-001: the floating 에코디언 never mounts on any page',()=>{
  const src=read('shell/user-character.js');
  assert.match(src,/const CHARACTER_RETIRED=true;/);
  assert.match(src,/function eligible\(\)\{return !CHARACTER_RETIRED&&/);
  assert.match(src,/const boot=CHARACTER_RETIRED\?\(\)=>\{purge\(\);setTimeout\(purge,600\)\}/);
  assert.match(src,/dataset\.ekodiUserCharacter='retired'/);
  assert.match(src,/window\.EKODIUserCharacter=Object\.freeze\(\{/,'admin preview API stays available');
});

test('shell header and live verifier report the character as retired',()=>{
  assert.match(read('ekodi-shell-worker.js'),/headers\.set\('x-ekodi-user-character',userCharacter\?'retired':'missing'\)/);
  assert.match(read('scripts/verify-ekodi-shell-live.mjs'),/'x-ekodi-user-character'\)!=='retired'/);
});
