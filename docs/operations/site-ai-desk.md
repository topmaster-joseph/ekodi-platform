# EKODI Site AI Desk — 중앙 AI와 사이트 AI의 독립·협업 운영 (EKODI-SITE-AI-DESK-001)

## 2026-12-06 확장 — 코드·메뉴·스타일까지 (EKODI-SITE-AI-CHANGE-GOV-001)

Owner instruction (2026-12-06 18:19 KST): 사이트 AI가 관측·초안·문구 수선뿐 아니라 코드·메뉴·스타일 수정도
스스로 할 수 있게 하고, 핵심 문제는 중앙 AI와 협의해 검토·승인을 받는다. 최고관리자는 어떤 사이트 AI가
무엇을 했고 하고 있는지 기록·운영 관리한다.

| 단계 | 대상 | 누가 승인 | 반영 방식 |
|---|---|---|---|
| ① 사이트 AI 자율 | 머리글·바닥글 문구 9개 | 같은 사이트 관리자(미리보기) | 즉시 저장, 한 번에 되돌리기 |
| ② 중앙 AI 검토 | **자기 사이트**의 코드·메뉴·스타일 | 중앙 에코디 AI(결정적 검토, 비용 0) | 중앙 명령 원장 개발 과제(사람 대기 없음) → PR·CI·스테이징·보호 배포·실서비스 확인·자동 되돌림 |
| ③ 최고관리자 결정 | 결제·권한·도메인·비밀값·법적 고지·사이트 공개/삭제·헌법·여러 사이트 공통, 금전 사이트 구조 변경, 언약 바닥이 깨진 사이트 | 최고관리자 1회 | 기존 human gate(승인센터) |

- 중앙 AI 검토 항목: 자기 사이트 경로만 다루는지, 민감정보 없음, 진행 중 개발 요청 5건 이하, 핵심 범주 없음, 언약 바닥(성적표가 있을 때).
- 사이트 AI는 **병합·배포 권한이 없다**(헌법 8D: 사이트 AI는 언제나 표준 절차). 중앙 승인은 표준 절차에 과제를 올리는 것까지다.
- 금전 사이트(몰·비즈·협동조합·지역상권·매장 주문 등)의 메뉴·스타일·코드 변경은 ③으로 간다.
- 구현: `site-ai-change-governance.js`, 연결: `site-ai-desk.js`, 시험: `test/site-ai-change-governance.test.mjs`.

### 기록은 어디에 — 하나의 원장, 하나의 화면

1. **실시간 원장(정본)**: D1 `site_ai_activity_log`(추가 전용 — 누가·어느 사이트·무엇을·어느 단계) +
   `site_ai_change_requests`(코드·메뉴·스타일·핵심 요청과 중앙 검토 결과·과제 번호).
2. **진행 상태**: 각 요청의 과제 번호로 중앙 명령 원장 `ai_command_tasks` 상태를 실시간으로 읽는다
   (개발 대기 → 개발 진행 중 → 완료(검증)/실패, 최고관리자 결정 대기).
3. **최고관리자 화면**: `ekodi.kr/admin/control` → Agents → **사이트 AI 작업 일지**(진행 중 / 최근 기록) —
   `GET /api/control/ai/v8/site-ai/desk`의 `journal`.
4. **사이트 관리자 화면**: 각 사이트의 「사이트 AI」 패널에 자기 사이트의 요청 진행이 보인다.
5. 코드 변경의 최종 증거는 GitHub PR·배포 기록이며, 과제 번호(`task_siteai_build_*`)로 연결된다.


Owner instruction (2026-12-01): 각 사이트 관리자가 **본인 AI 계정**(ChatGPT 로그인·OpenAI·Claude·Gemini)으로
자기 사이트를 수정할 수 있게 하되, 중앙 에코디 AI와 독립적이면서도 협업적으로 운영한다.

## 역할 분담

| 구분 | 사이트 AI | 중앙 에코디 AI |
|---|---|---|
| 누가 비용을 내나 | 사이트 관리자 본인 개인 AI 계정 | EKODI (결정적 정책 — AI 호출 비용 0) |
| 하는 일 | 관리자 지시를 받아 **수정안 제안** | 사전판정 · 사후검증 · 협업요청 접수 · 사이트별 일시정지 |
| 바꿀 수 있는 것 | 머리글·바닥글 문구 9개 항목 (`SITE_AI_EDITABLE_FIELDS`) | 코드·디자인·결제·권한·도메인·법적 고지 (명령 원장 human_gate) |
| 적용 | 같은 사이트 관리자가 미리보기 후 승인 | 사이트 AI를 멈추거나 다시 가동 |

## 흐름

1. 사이트 관리자 화면(`/<site>/admin/...`) 오른쪽 아래 **사이트 AI** 버튼 — 권한이 확인된 관리자에게만 보인다.
2. `POST /api/site-ai/proposals?site=<key>`
   - 중앙 사전판정: 결제·권한·코드·도메인·비밀값·법적 고지·사이트 공개/삭제 요청이면 AI를 부르지 않고
     중앙 명령 원장(`ingestEkodiPulse`, `requiresHumanDecision:true`)과 운영자 휴대폰 알림으로 넘긴다.
   - 민감정보(주민번호·카드번호·비밀번호)는 AI로 보내지 않는다.
   - 사이트 AI 실행: `invokePersonalAiForIdentity` — 관리자 본인 자격증명만 사용, EKODI 후원 API로 넘어가지 않는다.
   - 중앙 사후검증: 허용 항목, 길이, HTML/URL/스크립트 금지, 민감값 금지, 변경 없는 항목 제거.
3. `POST /api/site-ai/proposals/<id>/apply` — 24시간 내, 사이트 설정이 그 사이 바뀌지 않았을 때만 저장(낙관적 잠금).
   저장 직전 재검증, 저장 후 다시 읽어 항목별 일치 확인(`allVerified`).
4. `POST /api/site-ai/proposals/<id>/rollback` — 적용 뒤 다른 수정이 없을 때만 직전 상태로 복원.
5. 중앙: `GET /api/control/ai/v8/site-ai/desk`(최고관리자) — 사이트별 최근 30일 결과·협업 요청,
   `PUT /api/control/ai/v8/site-ai/desk/policy` — 사이트별 일시정지/재가동. 전체 정지는 `SITE_AI_DESK_ENABLED="false"`.

## 안전장치

- 사이트 키는 조회용이며 권한은 `canManageSiteSubject`(사이트 머리글·바닥글 API와 같은 판정)로 확인한다.
- 사이트당 24시간 40건, 관리자당 20건 한도(본인 AI 사용량 보호).
- 원장: D1 `site_ai_proposals`, `site_ai_site_policy` (런타임 `CREATE TABLE IF NOT EXISTS`, 추가 전용).

## 다음 단계(확인필요·별도 승인)

- 편집 대상 확장: 게시판 공지 초안, 사이트 소개 섹션 등 — 각 대상의 정규화·권한 계약을 먼저 확인한 뒤 추가.
- ChatGPT 계정 로그인은 OpenAI client ID(`OPENAI_SIWC_CLIENT_ID`) 등록 후 자동 활성. 그 전에는 OpenAI API 키 연결로 사용.

## 2026-12-31 확장 — 자율점검·자율개선 단계와 「AI 작업이력」 (SITE-AI-WORK-HISTORY-001)

Owner instruction: 자율점검과 자율개선은 사이트별 AI가 일차적으로 진행하고, 필요하면 중앙 AI와 협업하고, 필요하면 최고관리자에게 보고하고 허락을 받는다.

1. **사이트 AI**: 매일 자기 화면을 점검한다(교회 `ekodi-site-ai-self-inspection.yml`, 그 밖의 에코디 사이트 `ekodi-site-ai-fleet-inspection.yml`). 글·안내 사이트의 화면 모양·메뉴 문제는 스스로 개선 과제를 연다.
2. **중앙 AI**: 금전·모임 사이트의 수정과 공통 엔진 문제를 함께 맡는다.
3. **최고관리자**: 재정·권한 화면의 권한·데이터 오류는 결정 요청과 휴대폰 알림으로 올린다. 허락 전에는 진행하지 않는다.

- 점검 결과 접수 `POST /api/site-ai/inspections`: 두 점검 작업의 GitHub Actions OIDC 서명만 받는다. 화면 경로와 문제 종류만 저장한다.
- 이력 조회 `GET /api/site-ai/history?site=<key>`: 사이트관리 탭이 보이는 계정과 최고관리자만.
- 화면 `/site-ai-history?site=<key>&embed=my`: 각 사이트 「사이트관리 › AI 작업이력」과 최고관리자 「사이트별 기능 › AI 기능」이 같은 주소를 연다.
- 하루 넘게 멈춘 정기 개선은 실패로 닫고 다음 사이트로 넘긴다(EKODI-IMPROVEMENT-STALL-001).
