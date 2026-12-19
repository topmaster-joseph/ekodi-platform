import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const shell=await readFile(new URL('../space/ekodimission-shell.js',import.meta.url),'utf8');
test('mission header shows 사이트관리·플랫폼관리 only after the server confirms the account',()=>{
  assert.match(shell,/dataset\.missionAdmin='site'/);assert.match(shell,/dataset\.missionAdmin='platform'/);
  assert.match(shell,/christmasT\('사이트관리','Site admin'\)/);assert.match(shell,/christmasT\('플랫폼관리','Platform admin'\)/);assert.match(shell,/platformAdmin\.href=MISSION_PLATFORM_ADMIN;platformAdmin\.target='_blank';platformAdmin\.rel='noopener';/,'플랫폼관리는 새 창 (2026-12-19)');
  assert.match(shell,/siteAdmin\.hidden=true/);assert.match(shell,/platformAdmin\.hidden=true/);
  assert.match(shell,/\/workspace-api\/v1\/site-chrome\/access\?subject_key=/);
  assert.match(shell,/data\.canManage===true&&typeof data\.adminUrl==='string'&&data\.adminUrl\.startsWith\('\/'\)&&!data\.adminUrl\.startsWith\('\/\/'\)/);
  assert.match(shell,/data\.platformAdmin===true/);
  assert.match(shell,/paintMissionAuth\('in',data\.account\);void refreshMissionAdmin\(token\)/);
  assert.match(shell,/if\(!authenticated\)\{\+\+adminGeneration;hideMissionAdmin\(\);\}/);
  assert.match(shell,/church\|ekodichurch/);
});
