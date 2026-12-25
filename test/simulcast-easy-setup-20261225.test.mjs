import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('../live-interpretation.js', import.meta.url), 'utf8');
test('2026-12-25: 채널 연결은 플랫폼 버튼 → 3단계 안내 → 붙여넣기·저장, 상태는 한 줄', () => {
  assert.match(js, /\+ 채널 연결하기 — 연결할 곳을 누르세요/);
  assert.match(js, /라이브 관리 열기 ↗/);
  assert.match(js, /navigator\.clipboard\.readText\(\)/);
  assert.match(js, /label:`에코디 \$\{p\.label\}`/);
  assert.match(js, /모든 채널 한 번에 켜기/);
  assert.match(js, /지금 \$\{on\.join\('·'\)\|\|'채널'\}\(으\)로 함께 나가고 있습니다/);
  assert.match(js, /const add=channelForm\(data\.platforms\|\|\[\]/);
  assert.match(js, /auth=\(await window\.EKODI_LIVE_AUTH\?\.\(\)\)\|\|''/);
  assert.doesNotMatch(js, /console\.log\([^)]*streamKey/);
});
