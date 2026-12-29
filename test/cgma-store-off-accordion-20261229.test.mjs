import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { STORE_AI_SERVICES } from '../cgma-my-store-api.js';
const source = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const from = source.indexOf('export const STORE_FEATURE_NOTES'), to = source.indexOf('function storeDraft(');
class Node { constructor(tag, p, kids) { this.tag = tag; this.p = p; this.kids = kids; this.hidden = p.hidden === ''; this.a = { ...p }; } setAttribute(k, v) { this.a[k] = v; } }
const el = (tag, p = {}, ...kids) => new Node(tag, p, kids);
const { STORE_FEATURE_NOTES, storeOffList } = new Function('el', 'storeAiUrl', source.slice(from, to).replace('export const', 'const') + ';return {STORE_FEATURE_NOTES,storeOffList}')(el, (id, plan) => `/${id}/${plan}`);
const all = (n, f, out = []) => { if (n instanceof Node) { if (f(n)) out.push(n); n.kids.forEach(k => all(k, f, out)); } return out; };

test('상위 상품 기능마다 짧은 설명이 있다', () => {
  for (const s of STORE_AI_SERVICES.filter(s => s.min !== 'free')) assert.ok(STORE_FEATURE_NOTES[s.key]?.length >= 2, s.key);
});
test('하나를 펼치면 앞의 것은 접히고, 다시 누르면 접힌다', () => {
  const view = storeOffList({ id: 's1' }, [{ key: 'schedule', label: 'A', requiredPlan: 'PLUS' }, { key: 'domain', label: 'B', requiredPlan: 'PRO' }]);
  const heads = all(view, n => n.a.class === 'my-off-head'), lists = all(view, n => n.a.class === 'my-off-notes');
  assert.deepEqual(lists.map(l => l.hidden), [true, true]);
  heads[0].p.onclick(); assert.deepEqual(lists.map(l => l.hidden), [false, true]);
  heads[1].p.onclick(); assert.deepEqual(lists.map(l => l.hidden), [true, false]);
  assert.deepEqual(heads.map(h => h.a['aria-expanded']), ['false', 'true']);
  heads[1].p.onclick(); assert.deepEqual(lists.map(l => l.hidden), [true, true]);
  assert.deepEqual(all(view, n => n.tag === 'a').map(a => a.p.text), ['PLUS 보기 ↗', 'PRO 보기 ↗']);
});
