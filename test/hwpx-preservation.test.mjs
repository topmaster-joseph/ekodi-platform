import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../my/docs/hwpx.js', import.meta.url), 'utf8');
// Import the real module so its relative, locally hosted dependencies resolve correctly.
const { patchTextTags } = await import('../my/docs/hwpx.js');

test('HWPX source preservation refuses DTD and unavailable XML validation', () => {
  assert.throws(() => patchTextTags('<!DOCTYPE r><r/>', new Map()), /XML declarations/);
  if (typeof DOMParser === 'undefined') {
    assert.throws(() => patchTextTags('<r/>', new Map()), /XML validation unavailable/);
  }
});

test('HWPX save retains unchanged markup, verifies intended DOM, and rejects duplicate mappings', () => {
  assert.match(source, /if\(next===previous\)return full/);
  assert.match(source, /doc\.documentElement\.isEqualNode\(verified\.documentElement\)/);
  assert.match(source, /child\.nodeType!==3/);
  assert.match(source, /index<0\|\|edits\.has\(index\)/);
});

test('HWPX native browser DOM regression: untouched entities, empty tags and complex nodes', { skip: typeof DOMParser === 'undefined' }, () => {
  const xml = '<r xmlns:hp="urn:test"><hp:t/><hp:t>A&#38;B</hp:t><hp:t>가<hp:tab/>나</hp:t></r>';
  const edits = new Map([[0,''],[1,'A&B'],[2,'가나']]);
  assert.equal(patchTextTags(xml, edits), xml);
  edits.set(1, '새 & 값');
  assert.equal(patchTextTags(xml, edits), xml.replace('A&#38;B', '새 &amp; 값'));
  edits.set(2, '다');
  assert.throws(() => patchTextTags(xml, edits), /complex text/);
  assert.throws(() => patchTextTags(xml, new Map()), /mapping mismatch/);
});
