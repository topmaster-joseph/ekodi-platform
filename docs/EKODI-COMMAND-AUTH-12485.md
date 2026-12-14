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

## 주소록 규칙 `country-name-note` (2차 고도화)

| 분류 | 이름 형식 |
|---|---|
| 청계면 소재 업체(사업장 주소 기준) | `상인.업체명.이름.직책` |
| 기타 업체 | `업체명.이름.직책` |
| 국내 기관·단체 | `소속명.이름.직책` |
| 외국인 | `국가명.이름.참고사항` |

- 지역 접두어는 `REGION_PREFIXES`로 확장 가능. `상인.` 중복 방지, 사업장 주소가 없으면 접두어를 붙이지 않고 경고
- 확인되지 않은 소속·직책·국적은 비워 둠(추정 없음)
- 전화: `owner:"self"`로 명시된 본인 번호만
- 메모: 1줄 이름, 2줄 주소·이메일·팩스·인물정보, 3줄부터 `YYMMDD 내용`(기존 줄은 그대로, 같은 줄 중복 추가 없음)
- 정식 필드(소속·직책·이메일·주소)도 함께 저장
- 같은 번호·같은 이름·동명이인 → 자동 병합 없이 `human_gate`
- 여러 명: `input.contacts:[…]`(최대 20명) 각각 독립 등록
- 주소록 화면 「에코디 명령」 탭: 규칙 켜기/끄기, 분류별 입력, 저장 전 미리보기, 확인 단계, 최근 명령, 외부 AI 권한 철회

## CLI

`tools/ekodi-cli/ekodi.mjs` — 토큰은 `EKODI_TOKEN` 또는 `~/.config/ekodi/token`(0600), 개인정보는 `--stdin`으로만.

```
echo '{"country":"…","name":"…","note":"…","profile":"…","phones":[{"value":"…","owner":"self"}],"logs":[{"date":"YYMMDD","kind":"received","text":"…"}]}' | node tools/ekodi-cli/ekodi.mjs contacts create --stdin
```

## 확인필요

- 외부 AI 최초 인증용 OAuth PKCE/기기 인증 화면: 기존 OAuth 동의 화면(`auth-site/oauth-consent.*`) 재사용 범위
- 명함·손글씨 사진 자동 추출(중앙 AI 비전 단계)은 다음 단계. 현재는 화면·CLI·자연어 명령의 구조화 입력 실행
