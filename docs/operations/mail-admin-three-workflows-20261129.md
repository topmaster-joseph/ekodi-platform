# EKODI Mail Admin — 3개 업무 중심 화면 (2026-11-29)

## 목적

사용자 화면에서 메일 설정·알림 설정·문서 발행이 과도하게 섞인 문제를 해소한다. 기존 통합인증, 개인/기관 권한 분리, Gmail OAuth, 원본 메일 조회 및 증빙 승인, 운영자 푸시 API는 변경하지 않는다.

## IA

1. **메일 관리 (`#accounts`)**: 권한 범위 선택 → 계정별 연결 상태·메일 보기 → 필요한 경우 `메일 계정 등록` 펼침 → 운영자 전용 `Gmail 초기 연결 고급 설정` 펼침. 기존 `#add`는 메일 관리의 계정 등록 패널을 연다.
2. **문서 관리 (`#docs`)**: 발행 요청/문서 대장 → 직접 요청 추가·문서 새로고침 → 자동점검 규칙 목록. 규칙 작성 폼은 필요한 경우에만 펼친다. 자동 발행 금지, 문서별 증빙확인 및 관리자 승인 유지. 한국전력 태양광 안내 메일 검색(20~25일) 규칙은 기존 데이터 유지.
3. **휴대폰 알림 (`#setup`)**: 운영자 푸시 가입 기기 수, 현재 기기 등록 버튼, 게이트웨이 시험 전송과 수신 확인 안내만 보여준다. `#help`는 알림 화면 안 도움말을 펼친다. 기기 개수는 실기기 수신 확증이 아니다.

## 구현 메모

- 사전 코드 5탭 → 기본 3탭. JS에서 종전 `panel-add`와 `panel-help` 내용을 DOM `details` 요소로 이동하여 기존 양식과 이벤트 바인딩을 재사용한다.
- 고급 Gmail OAuth 보안 비밀번호 설정은 성공적으로 operator 권한을 확인한 경우에만 표시; 초깃값 접힌 상태. 기존 연동 상태는 건드리지 않는다.
- 접근성: `role=tablist`, 좌·우 화살표/Home/End 탐색, `aria-controls`, `details`/`summary`, 클릭 시 등록 위치 스크롤. 모바일 3개 탭 한 화면 배치, 헤더·본문 공통 최대 1040px.
- 로그인이 없는 경우 기존 통합인증으로 원래 페이지 복귀한다. `#add`, `#help` 외부 링크와 `#setup`의 기존 동작은 호환 유지한다.
- 완료 조건: node --test mail-admin-tab-layout, mail-admin-header-width, mail-control; 기존 전체 CI; 오케스트레이터 recovery PR의 보호 릴리스; 익명 API 권한 검증; 로그인 권한별 GUI 실증. 실제 휴대전화 푸시 수신/문서 법적 발행은 별도 확인.

## 2026-11-29 정식 복구 PR CI 재실행 절차

- 기존 작성 작업: #10545, 최초 작업 PR #10546. 정확한 기능 변경 SHA: `7f044cc1c87ba187df1f4299e30dff2619d6a481`.
- EKODI 공식 오케스트레이터 복구 PR: #10547; 릴리스 작업 `orch_recovery_7f044cc1c87ba187df1f4299e30dff26`, 브랜치 `ai/chatgpt/orch_recovery_7f044cc1c87ba187df1f4299e30dff26`.
- GitHub Actions 봇이 만든 복구 PR의 최초 check run은 `action_required`이며 실행된 작업 0개였음. 이는 통과한 시험이 아니다.
- 승인된 GitHub 연결을 이용해 **이 마크다운 문서만** 후속 갱신함으로써 인증된 PR CI를 요청한다. 애플리케이션 JS/테스트/배포 설정 및 권한을 추가 변경하지 않는다.
- 보호된 CI 전체 성공, 정식 provenance 확인, main 충돌 해소, 배포 단계를 실제로 통과하기 전에는 `완료`로 기록하지 않는다. 실제 운영화면 및 사용자의 휴대전화 수신은 각각 별도 검증한다.

## 2026-11-30 보호 Site Core 릴리스 경로 검증

- UI 기능은 공식 복구 PR #10547에서 먼저 운영 Site Core에 반영됨. 후속 PR #10614는 **미래 UI 변경이 token-mediated merge 중 배포에서 누락되지 않도록** 검증하는 별도 정본 배포 안전장치이다.
- 정식 오케스트레이터 원본은 작업 PR #10551 commit `b39dda063a71d7e406ef1fff1cf5ba7d9f0ebbc1`. 복구 브랜치 `ai/chatgpt/orch_recovery_b39dda063a71d7e406ef1fff1cf5ba7d`, 공식 영수증 `authorized:true` 검증.
- 자동화는 공식 브랜치를 발급한 후 연결 오류로 PR을 생성하지 못했으며, 연결된 GitHub 사용자 권한으로 같은 공식 브랜치에서 복구 PR #10614 생성. 최신 main과 정식 merge ancestry 동기화 이후 기본 소스 회귀 테스트는 성공했다.
- GitHub 봇이 동기화한 최신 PR HEAD는 PR 이벤트상 `action_required`로 표시돼 검사가 **실제로 실행되지 않았다**. 이 문서에만 후속 메모를 남기는 owner-connected 커밋으로 진짜 CI를 재실행한다. `action_required`를 합격으로 계산하지 않는다.
- 출시까지 요구: 현재 HEAD CI `test`/EKODI AI Orchestration Gate의 실제 success, 최신 main 병합 가능, 보호된 정식 병합, Shared Site Core staging/deploy, 공개 화면 GET와 권한별 실제 사용 확인. 사용자 휴대전화 실푸시 수신은 별도.
