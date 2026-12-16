// MISSION-HOME-MOBILE-PHOTO-001
//
// 측정 2026-12-11. 운영 검증 ekodi-native-mission-home 이 모바일에서만 실패했다.
// EKODI 브라우저가 돌려준 수치(390x844):
//
//   main   {width:390}      기준 350 이상  통과
//   hero   {width:358}      기준 0 초과    통과
//   photo  {height:160}     기준 220 이상  실패  <-- 이 한 줄
//   photo  {width:358}      히어로 폭 이하 통과
//   bodyOverflow:false                     통과
//   fallbackVisible:true, imgVisible:false, src:""
//
// 즉 승인된 사진이 아직 없어 대체 상자가 보이는 상태였고, 그 상자가 휴대폰에서
// 160px 로 눌려 있었다. 그 안에는 머리말·제목(Georgia 1.42rem)·설명·링크가 함께
// 들어간다.
//
// 왜 160px 이 되었나 — 같은 선택자의 높이 선언이 다섯 번 겹쳐 있었다.
//
//   245행  @media(max-width:760px)  height:210px; min-height:0
//   261행  @media(max-width:520px)  height:185px
//   346행  (조건 없음)               height:clamp(185px,21vw,260px); min-height:0!important
//   432행  @media(max-width:900px)  height:clamp(165px,27vw,215px)
//   440행  @media(max-width:520px)  height:160px      <-- 390px 에서 최종 승자
//
// 데스크톱은 346행의 clamp 가 260px 을 주어 통과했고, 모바일만 기준 아래로
// 내려갔다. 다섯 번 덧칠된 규칙이라 다음에도 같은 일이 생긴다. 그래서 이 시험이
// 바닥을 지킨다.
//
// 기준값은 검증 스크립트에서 읽는다. 여기에 220 을 다시 적으면 두 쪽이 어긋나도
// 시험은 통과해 버린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = () => readFileSync(new URL('../space/ekodimission.css', import.meta.url), 'utf8');
const verifier = () => readFileSync(new URL('../scripts/verify-mission-home-native-browser.mjs', import.meta.url), 'utf8');

/** 운영 검증이 요구하는 사진 높이 바닥. 스크립트가 유일한 출처다. */
export function photoHeightFloorPx(source = verifier()) {
  const match = source.match(/layout\.photo\.height\s*>=\s*(\d+)/);
  assert.ok(match, '검증 스크립트에서 사진 높이 기준을 찾지 못했다');
  const floor = Number(match[1]);
  assert.ok(floor >= 100 && floor <= 600, `기준값 ${floor} 이 비현실적이다 — 읽기가 깨졌을 수 있다`);
  return floor;
}

/** height 선언이 줄 수 있는 '가장 낮은' 높이. clamp 는 첫 값이 최소다. */
export function minimumHeightPx(declaration) {
  const value = String(declaration ?? '').trim();
  const clamp = value.match(/clamp\(\s*([\d.]+)px/);
  if (clamp) return Number(clamp[1]);
  const fixed = value.match(/^([\d.]+)px$/);
  return fixed ? Number(fixed[1]) : null;
}

/**
 * 어느 화면폭에서 어떤 높이 선언이 이기는지. 특이도가 같으므로 소스 순서상
 * 마지막이 이긴다 — 브라우저 캐스케이드와 같은 규칙이다.
 */
export function winningPhotoHeight(viewportWidth, source = css()) {
  const lines = source.split('\n');
  let mediaMax = null, depth = 0, winner = null;
  for (const line of lines) {
    const media = line.match(/@media\s*\(\s*max-width\s*:\s*(\d+)px\s*\)/);
    if (media) { mediaMax = Number(media[1]); depth = 0; }
    if (mediaMax !== null) {
      depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      if (depth <= 0 && !media) mediaMax = null;
    }
    const rule = line.match(/\.mission-home\s+\.mission-home-photo\s*\{([^}]*)\}/);
    if (!rule) continue;
    const height = rule[1].match(/(?:^|;)\s*height\s*:\s*([^;]+)/);
    if (!height) continue;
    const applies = mediaMax === null || viewportWidth <= mediaMax;
    if (applies) winner = { declaration: height[1].trim(), mediaMax };
  }
  return winner;
}

/** 주어진 CSS 가 바닥을 어기는 화면폭들. 비교 논리를 시험할 수 있게 분리한다. */
export function floorViolations({ source, floor, widths }) {
  const out = [];
  for (const width of widths) {
    const winner = winningPhotoHeight(width, source);
    const min = winner ? minimumHeightPx(winner.declaration) : null;
    if (min === null || min < floor) out.push({ width, min, declaration: winner?.declaration ?? null });
  }
  return out;
}

const MOBILE_WIDTHS = [320, 360, 390, 414, 430, 520, 620, 760, 900];
const DESKTOP_WIDTHS = [1024, 1280, 1440, 1920];
// 2026-12-11 기준. 운영 검증이 요구하는 값이 바뀌면 여기서 먼저 걸린다.
const RECORDED_FLOOR_PX = 220;

// ── 비교 논리 자체가 작동하는가 ─────────────────────────────────────

test('일부러 망가뜨린 CSS 를 가드가 거부한다', () => {
  // 바닥 대조를 느슨하게 하거나 휴대폰 폭을 빼먹으면 이 시험이 깨진다.
  const bad = '@media(max-width:520px){\n  .mission-home .mission-home-photo{height:160px}\n}';
  const found = floorViolations({ source: bad, floor: 220, widths: MOBILE_WIDTHS });
  assert.ok(found.length > 0, '160px 짜리 CSS 를 가드가 통과시켰다');
  assert.ok(found.some(v => v.width === 390 && v.min === 160), JSON.stringify(found));

  const badClamp = '.mission-home .mission-home-photo{height:clamp(165px,27vw,215px)}';
  assert.ok(floorViolations({ source: badClamp, floor: 220, widths: MOBILE_WIDTHS }).length > 0, 'clamp 최소값을 못 잡았다');

  const noRule = 'body{margin:0}';
  assert.ok(floorViolations({ source: noRule, floor: 220, widths: [390] }).length > 0, '규칙이 없는데 통과시켰다');

  const good = '.mission-home .mission-home-photo{height:clamp(224px,21vw,260px)}';
  assert.deepEqual(floorViolations({ source: good, floor: 220, widths: [...MOBILE_WIDTHS, ...DESKTOP_WIDTHS] }), []);
});

test('운영 검증의 기준값이 기록과 일치한다', () => {
  // 스크립트 쪽 기준이 조용히 낮아지면, CSS 는 그대로인데 보호가 사라진다.
  assert.equal(photoHeightFloorPx(), RECORDED_FLOOR_PX,
    `운영 검증의 사진 높이 기준이 ${photoHeightFloorPx()}px 로 바뀌었다(기록 ${RECORDED_FLOOR_PX}px). ` +
    '의도한 변경이면 이 숫자를 고치고 이유를 남길 것.');
});

// ── 읽기가 깨지면 조용히 통과하지 않는다 ───────────────────────────

test('기준값과 규칙을 실제로 읽어낸다', () => {
  assert.equal(typeof photoHeightFloorPx(), 'number');
  for (const broken of ['', 'no floor here', 'layout.photo.height >= 9']) {
    assert.throws(() => photoHeightFloorPx(broken), /기준|비현실적/, JSON.stringify(broken));
  }
  assert.ok(winningPhotoHeight(390), '390px 에서 이기는 규칙을 찾지 못했다');
});

test('clamp 와 고정값의 최소 높이를 바르게 읽는다', () => {
  assert.equal(minimumHeightPx('clamp(224px,27vw,260px)'), 224);
  assert.equal(minimumHeightPx('160px'), 160);
  assert.equal(minimumHeightPx('clamp( 185px , 21vw , 260px )'), 185);
  for (const value of ['auto', '100%', '', null, undefined, '27vw', 'inherit', {}, 'calc(100% - 10px)']) {
    assert.equal(minimumHeightPx(value), null, JSON.stringify(value));
  }
});

// ── 바닥을 지킨다 ──────────────────────────────────────────────────

test('휴대폰 폭에서 사진 높이가 운영 검증 기준 아래로 내려가지 않는다', () => {
  const floor = photoHeightFloorPx();
  const violations = floorViolations({ source: css(), floor, widths: MOBILE_WIDTHS });
  assert.deepEqual(violations, [],
    `휴대폰 폭에서 사진 높이가 기준 ${floor}px 아래다: ` +
    violations.map(v => `${v.width}px→${v.min}px("${v.declaration}")`).join(', ') +
    '. 운영 검증 mobile-content-readable 이 실패한다.');
});

test('데스크톱 폭도 기준을 지킨다', () => {
  const floor = photoHeightFloorPx();
  assert.deepEqual(floorViolations({ source: css(), floor, widths: DESKTOP_WIDTHS }), []);
});

test('이번에 고친 두 규칙이 제자리에 있다', () => {
  // 회귀 못. 160px·clamp(165px…) 로 되돌아가면 여기서 걸린다.
  const source = css();
  assert.match(source, /\.mission-home \.mission-home-photo\{height:clamp\(224px,27vw,260px\)\}/);
  assert.match(source, /\.mission-home \.mission-home-photo\{height:224px\}/);
  assert.doesNotMatch(source, /\.mission-home \.mission-home-photo\{height:160px\}/);
  assert.doesNotMatch(source, /\.mission-home \.mission-home-photo\{height:clamp\(165px,27vw,215px\)\}/);
});

test('대체 상자는 사진 자리를 그대로 채운다', () => {
  // 사진이 아직 없어 대체 상자가 보이는 상태이므로, 상자가 높이를 따라가지
  // 않으면 사진 높이를 올려도 실제로 보이는 것은 낮게 남는다.
  assert.match(css(), /\.mission-home \.mission-home-photo-fallback\{height:100%/);
});
