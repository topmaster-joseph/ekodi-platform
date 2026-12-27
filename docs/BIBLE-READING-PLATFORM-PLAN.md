# 에코디성경읽기(EKODI Bible Reading & Fellowship) — 현황조사·설계·단계 계획

- 기준일: 2026-12-14
- 과제 ID: `bible-mccheyne-20261214` (1단계 착수분)
- 슬로건: 다른 장소, 같은 말씀, 하나의 공동체 · Different Places, Same Word, One Community.
- 대표 주소: `https://ekodi.kr/bible/` (서브도메인 신설 없음, 옛 주소는 308로 정식 경로에 연결)

## 1. 현황조사 — 새로 만들지 않고 재사용할 것

| 구분 | 이미 있는 것 (저장소 근거) | 재사용 방식 |
|---|---|---|
| 서비스 워커·경로 | `bible-worker.js`, `wrangler.bible.toml`, `platform-route-registry.js`의 `/bible` (basePathAware) | 같은 워커에 경로 추가. 새 워커·서브도메인 만들지 않음 |
| 성경 본문 | `bible-core.js` + `bible/data/krv/*.json` — 개역한글(1961, 저작재산권 만료) 전문 내장, 개역개정은 `official-link-only` | 읽기표 본문 표시는 이 API만 사용. 보호 번역본 저장 금지 유지 |
| 공통 말씀 레지스트리 | `common-scripture-registry.js`, `config/common-scripture/2026-*.json` (에코디 매일묵상 공통본문) | 맥체인과 **별도 관리**. 매일묵상·토요모임·주일 본문은 기존 레지스트리가 정본 |
| 매일묵상 | `/bible/devotion`, `devotional-*.js` | 링크로 연결만 |
| 실시간 영상모임 | `realtime-meeting.js` (EKODI-VIDEO-MEETING-001, Cloudflare Realtime SFU, 25인, 진행자 음소거·발언권), `tenant-meet.js` (AEC·NS·AGC 켬) | 실시간 성경읽기 모임의 영상·음성 기반으로 재사용 (2단계) |
| 라이브 방송 | `tenant-live*.js` (EKODI Live, 일방향) | 발표 모드/교회 화면 송출 참고 |
| 통합인증 | `ekodi.kr/auth/?site=bible`, Supabase 세션 | 개인 진도 서버 동기화 시 사용 |
| 사이트 AI | `ekodi-site-ai-roster.js`, `config/ekodi-site-missions.json` | 성경읽기 전담 사이트 AI 등록 (2단계, 실제 등록 전 표시 금지) |
| 배포 | `.github/workflows/deploy-bible.yml`, `deploy/manifests/bible.worker.json` (운영 점검 요청 목록) | 새 경로를 점검 목록에 추가 |

## 2. 이번 1단계에서 실제 구현한 것

- `bible/data/plans/mccheyne.json` — 맥체인 365일×4본문. 출처 `willswire/mcheyne`(Apache-2.0, 커밋 `72fc595`), BibleGateway 맥체인 표 3/1·11/17과 교차 확인.
- `bible/reading-plan.js` — 공용 읽기표 엔진(브라우저·워커): 참여자 시간대 날짜, 윤년(2/29 = 따라잡기 날), 1년·2년 통독, 월간표, 진도·놓친 본문. 표준표는 읽기 전용.
- API: `GET /bible/api/bible/plans`, `/plans/mccheyne/today?tz=`, `/day?date=`, `/month?year=&month=` (모드 `two-year`, `startYear`).
- 화면: `GET /bible/plan` — 오늘의 4본문, 본문 바로 읽기(개역한글), 읽음 체크, 통독률, 놓친 본문, 월간표, 글자 크기·다크 모드, 모바일 우선.
- 검증: `test/bible-reading-plan.test.mjs` — 개역한글 절 목록 기준 **구약 전 절 1회, 신약·시편 전 절 2회** 전수 검증, 날짜 표본, 윤년, 시간대, API, CSP(인라인 금지).

### 정직한 한계 (1단계)
- 읽기 기록은 **이 기기 저장(localStorage)**. 에코디ID 서버 동기화는 2단계.
- 메인 홈(`/bible/`)은 기존 말씀대화 화면을 유지. 성경읽기 메인 재구성은 2단계.

## 2-1. 2단계 반영 (2026-12-28, 최고관리자 승인)

- 읽기 기록·설정의 에코디ID 저장: `public.bible_reading_progress`, `public.bible_reading_settings` (Supabase, 본인 행만 읽기·쓰기 RLS, 비로그인 차단). 전용 보호 레인 `deploy-bible-reading-schema.yml` (실제 PostgreSQL 권한 시나리오 → 개발DB → 운영DB, 사후 점검 SQL).
- `/bible/plan`: 로그인 시 서버 기록과 이 기기 기록을 합쳐 이어 보기, 설정(1·2년, 시간대) 복구. 서버 미준비·오류 시 이 기기 저장으로 안전하게 유지.
- `/bible/` 홈: 서비스명 **에코디성경읽기**, 슬로건, 「맥체인 읽기표」 탭. 기존 말씀대화는 하위 기능으로 유지.
- 통합사이트 서비스 목록(`config/ecosystem-services.json`)·사이트 사명 등록표 공식명 일치.
- 남음: 에코디교회·선교회 공개 홈의 연결 링크(교회 게이트웨이 경로에서 별도 반영 필요), 시범 운영시간 공개는 실시간 모임 구축 후.

## 3. 다음 단계 설계 요약

### 2단계 — 개인 진도 서버 저장·메인 홈·공동체 읽기표
- D1 `ekodi-auth`(이미 바인딩됨)에 가산 마이그레이션만: `bible_reading_progress(person_id, plan_id, date, column, completed_at)`, `bible_plan_enrollment(person_id, plan_id, mode, start_year, tz)`. 기존 표는 건드리지 않음.
- 공동체 지정 읽기표: 표준표 복제 없이 `community_id + plan_id + offset/override` 방식.

### 3단계 — 실시간 공동 성경읽기 (`/bible/rooms`, `/bible/room/{id}`)
- 영상·음성: `realtime-meeting.js` 재사용, 모임 정책에 성경읽기 확장 필드만 추가.
- 공동본문 상태: `{roomId, seq, reference, verse, reader, mode}` — 서버가 `seq`를 단조 증가로 발급, 클라이언트는 `seq`가 더 큰 상태만 적용(지연 이벤트 무시). 늦게 들어온 사람은 최신 스냅샷 수신.
- 낭독: 원격 동시 합독 대신 순차 낭독 기본(절/장 단위, 다음 낭독자 안내).

### 4단계 — 공간 단위 음향(하울링 방지)과 MR
- 장소 그룹별 **대표 음향 기기 1대**: 서버 임대권(lease, 만료 시각+세대 번호). 이전 시 기존 대표 먼저 무음 → 새 대표 활성. 불확실하면 무음.
- 현장 QR 입장 = 현장 개인 모드(마이크·스피커·MR 차단) 서버 강제(`meetingPublishGuard` 확장). GPS 미수집.
- MR: Web Audio 별도 경로(마이크 미경유), 확정 상태 머신(입장/읽기/낭독 덕킹/나눔 정지/재개 페이드인). 나눔 대기열이 빌 때만 재개. AI 응답 대기 없음. 사용권 확인 음원만 재생.

### 5단계 — 하브루타·묵상·공동체·관리자·구독
- AI 질문은 본문 근거 표시, 본문·참고자료·AI 해설 구분, 사전 동의 시에만 기록·요약.
- 묵상·기도제목 기본 비공개, 통독률은 평가지표로 쓰지 않음.
- 과금은 기존 EKODI PAY 모듈·최고관리자 승인 후에만.

## 4. 사람의 판단·행동이 필요한 항목
- 시범 운영시간(06:00·12:30·21:00) 확정 — 승인 전 알림·확정행사 공개 안 함.
- MR 음원: 자체 제작 또는 온라인 공동재생 허락 음원 확보.
- 현장 실증(동일 장소 5대 이상, 2곳 이상, 30~40분 공동읽기)은 실제 사람 참여가 필요.
