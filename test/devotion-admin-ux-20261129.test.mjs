import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { commonScriptureOutline, commonScriptureSnapshot, handlePublicCommonScripture } from '../common-scripture-registry.js';

const js = fs.readFileSync(new URL('../bible/devotion.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../bible/devotion.css', import.meta.url), 'utf8');
const admin = fs.readFileSync(new URL('../common-scripture-admin.js', import.meta.url), 'utf8');

test('2027 outline: 12월 디도서 표기, months exposed per month, unregistered month 404 carries outline', async () => {
  assert.equal(commonScriptureOutline('2027-12').text, '히브리서 10-13장, 아가, 성탄절 특별본문, 시편 87편, 디도서');
  assert.equal(commonScriptureOutline('2027-01').text, '열왕기상 1-8장');
  assert.equal(commonScriptureOutline('2026-12'), null);
  assert.ok(!JSON.stringify(commonScriptureSnapshot('2026-12')).includes('"outline"'));
  const raw = fs.readFileSync(new URL('../config/common-scripture/2027-outline.json', import.meta.url), 'utf8');
  assert.doesNotMatch(raw, /딘/);
  const res = await handlePublicCommonScripture(new Request('https://ekodi.kr/api/public/scripture/common?month=2027-04'));
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.found, false);
  assert.equal(body.outline.text, '고린도후서');
});

test('monthly views show the outline at the top (devotion page and admin console)', () => {
  assert.match(js, /data\?\.outline\?\.text/);
  assert.match(js, /큐티인 개요/);
  assert.match(js, /response\.ok \|\| response\.status === 404 \? response\.json\(\)/);
  assert.match(admin, /\$\{outlineHtml\(view\)\}<div class="cs-summary">/);
  assert.match(admin, /view\.kind==='planned'\?plannedHtml\(view\):monthHtml\(view\)/);
});

test('admin bar lists 토요모임 before 주일모임', () => {
  assert.ok(js.indexOf("items.push(['mission', '선교회 · 토요모임'])") < js.indexOf("items.push(['church', '교회 · 주일모임'])"));
});

test('이 날짜 묵상 편집 is tabbed with accessible tabs and one shared save', () => {
  for (const label of ['주제·핵심', '묵상 시', '묵상 노래', '질문·실천', '가정·어린이', '묵상기도']) assert.ok(js.includes(`'${label}'`), label);
  assert.match(js, /setAttribute\('role','tablist'\)/);
  assert.match(js, /setAttribute\('role','tab'\)/);
  assert.match(js, /setAttribute\('role','tabpanel'\)/);
  assert.match(js, /editorPanes\.get\(tab\)\.append\(label\)/);
  assert.match(js, /selectEditorTab\('basic'\)/);
  assert.match(css, /\.dv-editor-pane\[hidden\]\{display:none!important\}/);
});

test('meeting buttons are renamed and manage in place (no navigation to admin pages)', () => {
  assert.ok(js.includes("'주일모임 관리하기'"));
  assert.ok(js.includes("'토요모임에서 관리하기'"));
  assert.ok(!js.includes('예배·말씀에서 주일모임 등록'));
  assert.ok(!js.includes('토요모임 관리에서 등록'));
  const view = js.slice(js.indexOf('async function renderMeetingView'), js.indexOf('async function reloadAsAdmin'));
  assert.doesNotMatch(view, /adminLink\(cta/);
  assert.doesNotMatch(view, /location\.(href|assign)/);
  assert.match(view, /memberRest\(`church_worship_materials\?service_type=eq\.\$\{kind\.type\}&service_date=eq\./);
  assert.match(view, /memberRest\('church_worship_materials\?on_conflict=service_type,service_date'/);
  assert.match(view, /resolution=merge-duplicates/);
  assert.match(view, /common\.passage !== inputs\.scripture\.value/);
  assert.match(view, /inputs\.scripture\.readOnly = true/);
  assert.match(view, /HTTP \(401\|403\)/);
});
