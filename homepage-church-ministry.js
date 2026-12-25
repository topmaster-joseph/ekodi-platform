// 교회 홈페이지 구독 — 목양·교적·방송 사역 맞춤 고급 서비스(HOMEPAGE-CHURCH-MINISTRY-001, 2026-12-25 소유자 지시)
// 「교회홈페이지 구독서비스는 목양·교적·방송 등 교회사역 맞춤형 고급서비스를 제공해. 구독상품에 따라 성능이나 용량의 차이를 두고」
//
// 원칙
// - 별도 플랫폼을 만들지 않는다. 에코디교회에서 운영 중인 엔진(교인명부·돌봄이력 church-roster-care.js,
//   목양 관리 church-pastor-admin-page.js, 라이브 tenant-live-page.js, 교회별 권한 tenant-admin-policy.js)을
//   구독 교회마다 연결하고, 요금제(S1~S4)는 쓸 수 있는 기능과 용량·성능의 상한만 다르게 한다.
// - 교적·헌금·상담·심방은 민감정보다. 열람 권한은 교회별 역할(tenant-admin-policy)이 정하고, 상담 전문은 기록하지 않는다.
// - 상한은 이 파일 한 곳에서 정한다. 화면(안내 표)과 서버(한도 판단)가 같은 값을 쓴다.
// - 제공 상태는 정직하게: setup = 개설 후 담당자가 에코디 엔진에 연결, planned = 준비 중(청구하지 않음).

import { proRow, defineProSuite, proEntitlements, proAllows, proMatrixHtml, PRO_MATRIX_CSS } from './homepage-pro-engine.js';

export const CHURCH_MINISTRY_AREAS = Object.freeze([
  Object.freeze({ id: 'shepherd', name: '목양', summary: '새가족부터 심방·돌봄까지 한 사람씩 놓치지 않게' }),
  Object.freeze({ id: 'roster', name: '교적', summary: '교인명부·출석·교세통계 항목을 한곳에' }),
  Object.freeze({ id: 'broadcast', name: '방송', summary: '예배 실황과 다시보기, 순서지·PPT까지' }),
  Object.freeze({ id: 'ops', name: '운영 성능', summary: '저장공간·사역자 계정·알림' }),
]);

const row = proRow;

export const CHURCH_MINISTRY_MATRIX = Object.freeze([
  // 목양
  row('shepherd', 'newcomer', '새가족 등록·환영 안내', 'setup', { S1: null, S2: '등록 접수', S3: '접수 + 담당자 알림', S4: '접수 + 정착 4주 후속' }),
  row('shepherd', 'visitRequest', '심방·상담 신청 접수', 'setup', { S1: null, S2: null, S3: '접수·알림', S4: '접수·알림·일정 배정' }),
  row('shepherd', 'careLog', '돌봄·심방 기록(교인별 이력)', 'setup', { S1: null, S2: null, S3: '사역자 열람', S4: '구역·목장별 권한 열람' }),
  row('shepherd', 'careAudit', '민감정보 열람 기록(감사)', 'setup', { S1: null, S2: null, S3: '기본', S4: '전체 + 월간 보고' }),
  row('shepherd', 'aiAssist', 'AI 목양 도우미(소식·광고 초안, 설교 요약)', 'setup', { S1: null, S2: null, S3: '월 4건', S4: '월 20건' }, { S3: 4, S4: 20 }, '건/월'),
  // 교적
  row('roster', 'members', '교인명부 등록 인원', 'setup', { S1: null, S2: '50명', S3: '300명', S4: '1,000명' }, { S2: 50, S3: 300, S4: 1000 }, '명'),
  row('roster', 'statFields', '교세통계 항목(신급·직분·세대·교회학교)', 'setup', { S1: null, S2: null, S3: '입력·집계', S4: '입력·집계·연말 보고서' }),
  row('roster', 'attendance', '출석 체크', 'setup', { S1: null, S2: '명단 출석', S3: 'QR 출석', S4: 'QR 출석 + 출석 추이' }),
  row('roster', 'groups', '구역·목장·부서 편성', 'setup', { S1: null, S2: null, S3: '10개', S4: '무제한' }, { S3: 10, S4: Infinity }, '개'),
  row('roster', 'export', '교적 백업 내려받기', 'setup', { S1: null, S2: '월 1회', S3: '수시', S4: '수시 + 자동 백업' }),
  // 방송
  row('broadcast', 'youtube', '유튜브 예배 영상·라이브 연결', 'setup', { S1: null, S2: '연결', S3: '연결', S4: '연결' }),
  row('broadcast', 'liveHours', '에코디 라이브 방송 시간', 'setup', { S1: null, S2: null, S3: '월 8시간', S4: '월 30시간' }, { S3: 8, S4: 30 }, '시간/월'),
  row('broadcast', 'quality', '방송 화질', 'setup', { S1: null, S2: null, S3: '720p', S4: '1080p' }, { S3: 720, S4: 1080 }, 'p'),
  row('broadcast', 'replay', '다시보기 보관', 'setup', { S1: null, S2: null, S3: '30일', S4: '1년' }, { S3: 30, S4: 365 }, '일'),
  row('broadcast', 'guide', '순서지·PPT 겹치기, 진행 위치 따라보기', 'setup', { S1: null, S2: null, S3: null, S4: '제공' }),
  row('broadcast', 'interpret', '실시간 통역 자막', 'planned', { S1: null, S2: null, S3: null, S4: '1개 언어' }, { S4: 1 }, '개 언어'),
  // 운영 성능
  row('ops', 'storage', '저장공간(주보·사진·자료)', 'auto', { S1: '1GB', S2: '5GB', S3: '20GB', S4: '100GB' }, { S1: 1, S2: 5, S3: 20, S4: 100 }, 'GB'),
  row('ops', 'staffSeats', '사역자 관리 계정', 'setup', { S1: '1명', S2: '2명', S3: '5명', S4: '15명' }, { S1: 1, S2: 2, S3: 5, S4: 15 }, '명'),
  row('ops', 'notify', '휴대폰·이메일 알림', 'setup', { S1: null, S2: '이메일', S3: '휴대폰·이메일', S4: '휴대폰·이메일 + 예약 발송' }),
  row('ops', 'support', '응답 속도', 'auto', { S1: '2영업일', S2: '1영업일', S3: '1영업일', S4: '당일(평일)' }),
]);

// 용량이 모자라면 요금제를 올리지 않고 늘릴 수 있는 추가 옵션(월 요금, 비영리 할인 별도).
export const CHURCH_MINISTRY_ADDONS = Object.freeze([
  Object.freeze({ id: 'members', label: '교인명부 +300명', monthly: 5000, step: 300 }),
  Object.freeze({ id: 'liveHours', label: '라이브 방송 +10시간', monthly: 10000, step: 10 }),
  Object.freeze({ id: 'storage', label: '저장공간 +50GB', monthly: 5000, step: 50 }),
  Object.freeze({ id: 'staffSeats', label: '사역자 계정 +5명', monthly: 5000, step: 5 }),
]);

export const CHURCH_MINISTRY_SUMMARY = Object.freeze({
  S1: '예배 시간·오시는 길',
  S2: '주보·영상 + 교적 50명',
  S3: '목양 기록·교적 300명·라이브',
  S4: '구역 목양·교적 1,000명·1080p 방송',
});

export const CHURCH_SUITE = defineProSuite({ id: 'church', name: '교회', tagline: '목양 · 교적 · 방송', areas: CHURCH_MINISTRY_AREAS, matrix: CHURCH_MINISTRY_MATRIX, addons: CHURCH_MINISTRY_ADDONS, summary: CHURCH_MINISTRY_SUMMARY });

export const churchMinistryEntitlements = (plan, addons = {}) => proEntitlements(CHURCH_SUITE, plan, addons);
export const churchMinistryAllows = (plan, featureId, opts = {}) => proAllows(CHURCH_SUITE, plan, featureId, opts);
export const churchMinistryMatrixHtml = (opts = {}) => proMatrixHtml(CHURCH_SUITE, { dataAttr: 'data-homepage-church-ministry', ...opts });
export const CHURCH_MINISTRY_CSS = PRO_MATRIX_CSS;
