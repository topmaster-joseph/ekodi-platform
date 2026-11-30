import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// 2026-11-30: 공지 저장 후 "Failed to execute 'insertBefore' on 'Node'" 오류.
// board-central-category.js(지연 실행)가 <main>의 자식들을 2단 레이아웃 카드로 옮기므로,
// 페이지 로드시 캡처한 form.parentNode/nextSibling은 더 이상 부모-자식 관계가 아니다.
// 폼 복귀는 반드시 현재 DOM의 공지 검색 블록 위치를 기준으로 해야 한다.
const worker = await readFile(new URL('../services/independent-board/worker.js', import.meta.url), 'utf8');

test('notice form returns relative to the live notice-search anchor, not a stale parent', () => {
  assert.doesNotMatch(worker, /formHome/);
  assert.doesNotMatch(worker, /formNext/);
  assert.match(worker, /function formAnchor\(\)\{const a=byId\("noticeSearch"\);return a&&a\.closest\("\.notice-search"\)\}/);
  assert.match(worker, /const a=formAnchor\(\);if\(a&&a\.parentNode\)\{if\(form\.nextElementSibling!==a\)a\.parentNode\.insertBefore\(form,a\)\}/);
});

test('write toggle detects inline editing by state, not by stale parent comparison', () => {
  assert.match(worker, /const inline=formIsInline\(\);formBack\(\);/);
});
