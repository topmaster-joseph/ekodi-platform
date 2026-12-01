import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveDevotion, registeredActivityMonths } from '../devotional-activities.js';
import { commonScriptureSnapshot } from '../common-scripture-registry.js';
import { formatDevotionShareMessage, formatDevotionSectionShareMessage, devotionSectionShareDetails } from '../bible/devotion-share-audio.js';

const dec = JSON.parse(fs.readFileSync(new URL('../config/devotional-activities/2026-12.json', import.meta.url), 'utf8'));

test('December 2026 has curated poem and song for every day (no fallback for anyone)', () => {
  assert.ok(registeredActivityMonths().includes('2026-12'));
  const registry = commonScriptureSnapshot('2026-12');
  assert.equal(dec.days.length, 31);
  for (const reading of registry.readings) {
    const day = dec.days[reading.day - 1];
    assert.equal(day.day, reading.day);
    assert.equal(day.passage, reading.passage, `day ${reading.day}`);
    assert.ok(day.poem.lines.length >= 6 && day.song.verse.length >= 4 && day.song.refrain.length >= 1);
    assert.equal(day.questions.length, 3);
    for (const k of ['theme', 'keyLine', 'family', 'action', 'prayer']) assert.ok(day[k]?.length >= 4, `${reading.day} ${k}`);
    const devotion = resolveDevotion(reading.date);
    assert.ok(devotion.activities.poem, `${reading.date} poem`);
    assert.ok(devotion.activities.song, `${reading.date} song`);
  }
  assert.equal(resolveDevotion('2026-12-25').activities.poem.title, '가장 긴 밤의 선물');
});

test('share headings: whole page = 에코디 묵상나눔, sections = 에코디 묵상나눔(시/노래/기도/…)', () => {
  const url = 'https://ekodi.kr/bible/devotion/2026-12-25';
  const data = resolveDevotion('2026-12-25');
  const whole = formatDevotionShareMessage({ date: data.date, title: '에코디언의 묵상나눔 · 요한일서 4:7-13', passage: data.passage, excerpt: data.activities.keyLine, url });
  assert.equal(whole.split('\n')[2], '에코디 묵상나눔');
  for (const [kind, label] of [['poem', '시'], ['song', '노래'], ['prayer', '기도'], ['questions', '질문·실천']]) {
    const s = devotionSectionShareDetails(data, kind);
    const msg = formatDevotionSectionShareMessage({ date: data.date, title: s.title, content: s.content, url, passage: data.passage });
    assert.equal(msg.split('\n')[2], `에코디 묵상나눔(${label})`, kind);
  }
  const family = formatDevotionShareMessage({ date: data.date, title: '가정·어린이 질문', passage: data.passage, excerpt: data.activities.family, url, label: '가정·어린이' });
  assert.equal(family.split('\n')[2], '에코디 묵상나눔(가정·어린이)');
  const js = fs.readFileSync(new URL('../bible/devotion.js', import.meta.url), 'utf8');
  assert.ok(!js.includes('에코디언의 묵상나눔 ${m}'));
});
