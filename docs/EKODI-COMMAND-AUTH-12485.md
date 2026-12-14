# EKODI 명령 기반 통합인증·자율실행 (이슈 #12485)

작업 ID: `EKODI-CMD-AUTH-12485` · 브랜치 `ai/claude/ekodi-12485-command-auth`

## 실행 흐름(MCP 불필요)

자연어/CLI/HTTPS → `/api/ekodi/commands` → 에코디 통합인증(`mailActor`, Supabase 세션) → 주체 판정(1차 세션 / 외부 AI 위임) → 권한(capability) → 의도 → 실행(주소록 API 함수 재사용) → 저장 → 재조회 검증 → 결과·원장.

## 재사용한 기존 모듈

- `mail-control.js` `mailActor`·`personKeysOf`: 통합인증, 같은 사람의 여러 로그인 연결
- `ekodi-contacts.js`: `normalizeEntry`·`writeEntry`·`loadEntries`(Google 동기화 dirty 플래그 그대로)
- `ekodi-authorization.js`: 위임 토큰 판정 함수 추가
- OAuth 최소권한(`supabase/migrations/20260906011000_ekodi_oauth_least_privilege.sql`)의 `client_id`/`ekodi_ai_client` 클레임

관리자 명령 API(`ai-command-control.js`)는 개방하지 않았다.

## 엔드포인트

| 경로 | 설명 |
|---|---|
| `GET /api/ekodi/auth/status` | 인증·주체·권한·규칙 (mcpRequired:false) |
| `GET/POST /api/ekodi/delegations`, `DELETE /api/ekodi/delegations/:id` | 외부 AI 위임 조회·부여(최대 90일)·철회. 1차 세션만 |
| `GET/POST /api/ekodi/contact-rules` | 개인별 등록 규칙(`plain`, `country-name-note`) |
| `POST /api/ekodi/commands` | 명령 접수(Idempotency-Key 필수) |
| `GET /api/ekodi/commands[/:id]`, `POST /api/ekodi/commands/:id/verify` | 상태·재조회 검증 |

위임 가능한 권한: `contacts:read`, `contacts:create`, `contacts:update`. 삭제·외부전송·결제는 위임 불가.
외부 AI 토큰으로 `/api/contacts`를 직접 호출하면 403(`DELEGATED_TOKEN_USE_COMMAND_GATEWAY`).

## 주소록 규칙 `country-name-note`

- 이름 `국가명.이름.참고사항` (국가명은 기존 분류 칸과 자동 연동)
- 전화: `owner:"self"`로 명시된 본인 번호만, 그 외는 제외 경고
- 메모: 1줄 이름, 2줄 인물정보, 3줄부터 `YYMMDD [만남|연락|정보접수] 내용`
- 같은 번호 → 기존 연락처에 기록만 추가 / 동명이인·같은 이름 → `human_gate`(확인 요청)
- 기존 주소록 일괄 변경 없음(신규 등록·명시적 추가만)

## CLI

`tools/ekodi-cli/ekodi.mjs` — 토큰은 `EKODI_TOKEN` 또는 `~/.config/ekodi/token`(0600), 개인정보는 `--stdin`으로만.

```
echo '{"country":"…","name":"…","note":"…","profile":"…","phones":[{"value":"…","owner":"self"}],"logs":[{"date":"YYMMDD","kind":"received","text":"…"}]}' | node tools/ekodi-cli/ekodi.mjs contacts create --stdin
```

## 확인필요

- 외부 AI 최초 인증용 OAuth PKCE/기기 인증 화면: 기존 OAuth 동의 화면(`auth-site/oauth-consent.*`) 재사용 범위
- 위임 관리·명령 기록의 마이페이지 화면(이번 변경은 API까지)
- 사진·손글씨 구조화는 중앙 AI 입력 단계로 연결 예정, 이번 변경은 구조화된 입력 실행
