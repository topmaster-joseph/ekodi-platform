# EKODI Site AI Desk — 중앙 AI와 사이트 AI의 독립·협업 운영 (EKODI-SITE-AI-DESK-001)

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
