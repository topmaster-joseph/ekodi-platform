import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
test('내 가게AI의 마케팅AI 단추는 볼 탭을 남기고, 탭 이름은 마케팅AI 회원 탭과 같다', () => {
  const tabs = [...js.matchAll(/marketingLink\(st,'(\w+)'/g)].map(m => m[1]);
  assert.ok(tabs.length >= 5);
  for (const t of tabs) assert.ok(['make', 'publish', 'channel', 'plan', 'domain'].includes(t), t);
  assert.match(js, /MARKETING_TAB_KEY='ekodi-marketing-open-tab'/);
  assert.doesNotMatch(js, /가게 AI 열기/);
});
