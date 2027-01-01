# EKODI AI Private Wealth — 자율투자 운영실 (P0–P3)

Task: `invest-autonomous-wealth-p0p3` · Branch: `ai/claude/invest-autonomous-wealth-p0p3` · 정식 주소: `https://ekodi.kr/my/invest`

## 범위와 원칙

- 최고관리자 본인 명의·자기자금만 대상. 타인 자금, 투자일임, 유료 자문, 외부 회원 자동투자는 제공하지 않습니다.
- 기본 상태는 `RESEARCH_ONLY`. 이 변경으로 **실제 주문은 어떤 경로로도 제출되지 않습니다**.
  `invest-market-core.js`의 `INVEST_MARKET_POLICY.autonomousLiveTrading=false`가 최종 잠금이며, 이를 해제하는 것은 별도의 거버넌스 릴리스입니다.
- 수익 엔진(전략 신호)과 위험 엔진(Risk Engine)은 분리되어 있습니다. 전략 코드는 Risk Engine을 우회할 수 없습니다.
- 금액·손실 한도의 초기값은 모두 미설정(`null`)입니다. 60/25/15 자산배분은 화면에 보여주는 예시일 뿐 자동 적용되지 않습니다.

## 구성

| 파일 | 역할 |
|---|---|
| `invest-autopilot-core.js` | 순수 결정론 모듈. 정책 검증, 운영 상태 머신, 실거래 게이트, 독립 Risk Engine, Sentinel, 모의 브로커, 장부 대조, 백테스트·워크포워드·스트레스, 전략 합격 기준, 보고서 |
| `invest-autopilot-runtime.js` | `/v1/invest/autopilot/*` API (workspace-platform 워커, D1 `ekodi-auth`). 본인(`INVEST_OWNER_EMAIL`) 전용 |
| `migrations/202610251300_invest_autopilot.sql` | `investment_autopilot_accounts` / `_orders` / `_events` (추가 전용, 인증정보 컬럼 없음) |
| `invest-my-workspace.js` | `/my/invest` 화면: 운용 상태 6지표, 긴급정지, 정책 설정, 실거래 남은 조건, 모의 주문, 판단 기록, 주간·월간 보고서 |

재사용: `invest-market-core.js`(브로커 레지스트리, `evaluateInvestmentOrder`를 Risk Engine 마지막 층으로 사용), `ekodi-principal.js`(Supabase 본인 확인·감사), 기존 `investment_policies` 킬스위치(긴급정지 시 `halt`로 동기화).

## API

| Method | Path | 설명 |
|---|---|---|
| GET | `/v1/invest/autopilot/status` | 상태·정책·미설정 항목·모의 장부·Sentinel·실거래 차단 사유·최근 주문/이벤트 |
| PUT | `/v1/invest/autopilot/policy` | 정책 저장. 레버리지 등 금지 항목, 한도 간 모순, 비용 미승인 문자 알림은 400 |
| POST | `/v1/invest/autopilot/state` | 상태 전환. 긴급정지 해제는 `confirm:"RESUME_AFTER_REVIEW"` 필요 |
| POST | `/v1/invest/autopilot/emergency-stop` | 신규 주문 중지, 미체결 모의 주문 취소. 보유자산 청산 없음 |
| POST | `/v1/invest/autopilot/disclosure` | 거래비용·위험 고지 확인 기록 |
| POST | `/v1/invest/autopilot/paper/orders` | Risk Engine 통과 시에만 모의 체결. 차단 건도 사유와 함께 기록 |
| GET | `/v1/invest/autopilot/report?kind=weekly\|monthly` | 주간·월간 보고서. 모르는 값은 "확인 필요"로 표시 |

## 운영 상태

`RESEARCH_ONLY → PAPER_TRADING → LIVE_PENDING_APPROVAL → LIVE_ACTIVE`, 언제든 `PAUSED` / `EMERGENCY_STOPPED`.

- `PAPER_TRADING`: 정책 전 항목 설정 + 위험 엔진 정상.
- `LIVE_PENDING_APPROVAL`: 모의투자 검증 통과(최소 60일, Sentinel 위반 0건, 전략 합격 기록). 현재는 전략 합격 기록이 연결되지 않아 **도달 불가**.
- `LIVE_ACTIVE`: 10개 게이트 전부 필요(계좌 본인 인증, 증권사 자동매매 조건 확인, 주문 API 실검증, 정책, 모의 검증, 비용·위험 고지, 별도 명시적 승인, 정책 지문이 일치하는 서버 승인 기록, 위험 엔진 정상, 플랫폼 잠금 해제).
- 운용금 증액, 시장·자산 확대, 손실·집중 한도 상향, 투자 성향 변경은 기존 승인을 무효화합니다.

## Risk Engine 검사 항목

운용 상태, 정책 완결성, 지정가만 허용, 신용·미수·레버리지·파생 차단, 주문 식별자·중복, 허용 시장·자산, 증권사 장애, 장부 불일치, 미확인 주문 존재, 시세 지연(15초), 지정가 괴리(3%), 일중 급변(30%), 거래정지, 허용 시간대·주말, 일일 거래 횟수, 1회 주문한도(수수료·슬리피지 포함), 일일 매수한도, 총 운용한도(보유+미체결+예약), 최소 현금비중, 가용 현금, 종목 비중, 보유종목 수, 일일·누적 손실 한도, 보유수량 초과 매도.

## 토스증권 Open API 확인 결과 (공식 문서, 2026-10-25)

출처: `developers.tossinvest.com/llms.txt`, `openapi.tossinvest.com/openapi-docs/{overview.md,faq.md,latest/openapi.json v1.2.24,latest/asyncapi.json}`, `home.tossinvest.com/ko/open-api`.

- 개인 계좌로 발급 가능(WTS → 설정 > Open API에서 `client_id`·`client_secret` 발급, 허용 IP 등록). 별도 심사 절차는 문서에 없음.
- 국내·미국 주식 지원. ETF 주문 가능 여부를 명시한 문장은 없음(확인 필요).
- REST: `POST /oauth2/token`(client credentials, 24시간, refresh token 없음, client당 유효 토큰 1개), `GET /api/v1/accounts`, `/api/v1/holdings`(`averagePurchasePrice`), `/api/v1/buying-power`, `POST /api/v1/orders`, `/orders/{orderId}/modify`, `/orders/{orderId}/cancel`, `GET /api/v1/orders`, `/api/v1/commissions`. 계좌·주문 API는 `X-Tossinvest-Account` 헤더 필요.
- WebSocket `wss://openapi-ws.tossinvest.com/ws/v1`: 계정당 2연결, 연결당 100구독. 시세 채널은 유실 가능(LOSSY), 주문 채널은 무손실.
- 호출 한도 예: ORDER 10/s, ACCOUNT 1/s, MARKET_DATA 15/s.
- **공식 모의투자 환경 없음** → EKODI 자체 Paper Engine 사용(구현 완료).
- 이용 조건: "본인의 매매 목적으로만" 이용, 단시간 대량 주문 시 매매 제한 가능. 약관 원문은 로그인이 필요해 확인하지 못함.
- 실시간 시세 이용료·API 비용: 문서에 언급 없음(확인 필요).
- **아키텍처 제약**: 허용 IP 등록이 필수인데 Cloudflare Workers에는 고정 출구 IP가 없습니다. 조회 어댑터를 연결하려면 고정 IP 중계(비용 발생 가능)가 필요하며, 이는 사용자 승인 사항입니다.
- 홈페이지 예시의 `BASE=".../v1"` 경로는 공식 명세(`/api/v1/...`)와 다릅니다. 명세를 기준으로 합니다.
- 한국투자증권 KIS: 공식 모의투자 도메인 `openapivts.koreainvestment.com:29443`(공식 GitHub 설정 기준). 검증용 대체 어댑터 후보입니다.

## 검증 상태

| 항목 | 상태 |
|---|---|
| 단위 테스트 (core 12, runtime 7, UI 3) | 통과 |
| 기존 invest·my 테스트 | 통과 (`invest-admin-lazy-render` 1건은 main에서도 실패, 기존 결함) |
| 전체 `npm test` | main과 실패 목록 동일(72건, 모두 기존 결함), 신규 회귀 없음 |
| 저장소 검증기 (boundaries, deployments, security, orchestration, ui-surfaces, user-surfaces, claim-integrity, mission, constitution, additive migrations) | 통과 |
| 로컬 화면 (실제 페이지·API, 메모리 D1) 데스크톱 1440px | 확인 |
| 모바일 390px 실기기 | **확인 필요** (headless Chrome 최소 폭 제약으로 미검증) |
| 스테이징·운영 배포, 운영 D1 마이그레이션 | **미실행** (오케스트레이터 릴리스 대상) |
| 실제 과거 시세 기반 백테스트·표본 외 검증 | **미실행** (검증된 데이터 소스 미연결, 합성 국면 스트레스만 수행) |
| 토스 실제 API 응답 검증 | **미실행** (사용자 발급 키·고정 IP 필요) |

## 사용자 승인·인증이 필요한 항목

1. 토스증권 Open API 키 발급(본인 WTS)과 서버 비밀 저장소 등록. 키는 브라우저나 AI 제공자에게 전달하지 않습니다.
2. 고정 출구 IP 중계 도입 여부와 비용.
3. 시세 데이터(과거·실시간) 소스 선택과 비용.
4. 문자(SMS) 위험 알림의 비용 승인.
5. 실거래 활성화: 모의투자 60일 이상 + 전략 합격 + 위 1~4 완료 후 별도 화면에서 명시적 승인. 이 문서나 기존 구축 승인은 실거래 승인이 아닙니다.

## P4 자동 운영 (정기 감시·보고)

- 실행 위치: 기존 Control API 10분 크론(`mission-control-entry-worker.js` `scheduled`)에 `runInvestAutopilotSchedule`을 추가했습니다. workspace-platform 워커는 크론 슬롯을 새로 쓰지 않는다는 기존 계약을 유지합니다. 같은 D1(`ekodi-auth`)을 사용합니다.
- 매 실행: 모의투자 중인 계정마다 Sentinel 검사(손실 한도 도달 시 자동 `PAUSED`, 보유자산 유지) → 한국시간 일별 평가자산 기록(`investment_autopilot_equity_daily`).
- 긴급 알림: critical 경보는 `investment_autopilot_notices`에 코드·날짜별 1건만 생성됩니다(10분마다 반복 발송 없음).
- 정기 보고서: 주간(월요일 08:00 KST, 직전 월~일), 월간(1일 08:00 KST, 직전 달). `(kind, period_key)` 고유키로 중복 실행에도 1회만 생성됩니다. 기간 수익률·최대낙폭은 일별 평가자산으로 계산하고, 측정할 수 없는 값은 "확인 필요"로 둡니다.
- 전달: 항상 `/my/invest` 상단 "이번 주 핵심 요약"·"중요 위험 알림"에 표시합니다. 정책에서 이메일을 선택했고 기존 메신저 이메일 채널(`CHANNEL_EMAIL` 바인딩 또는 `CHANNEL_EMAIL_URL`)과 `INVEST_OWNER_MESSENGER_THREAD_ID`가 설정된 경우에만 이메일로도 보냅니다. 현재 운영 설정 여부는 확인하지 못했습니다(확인 필요). 새 유료 채널은 추가하지 않았습니다.
- 사용하지 않은 경로: 플랫폼 운영 보고서(`ekodi_owner_reports`)는 투자정보 분리 원칙 때문에, GitHub 이슈 알림은 저장소가 공개 저장소라서 사용하지 않습니다.
- 한계: 시세가 직접 입력값이라 Sentinel은 마지막 입력 시세 기준으로만 판단합니다. 실시간 시세 연결 전에는 장중 급락을 감지하지 못합니다.


## 최고관리자 전용 AI 실거래 준비 화면 (2026-10-29)

- 정식 주소 `https://ekodi.kr/my/invest`에 **AI 실거래 매매 · 최고관리자 전용** 패널을 추가합니다. 공개 투자 안내·공통분석에는 보이지 않습니다.
- 서버에서 검증한 최고관리자 `topmaster.joseph@gmail.com`과 추가 본인인증이 모두 충족되어야 `GET /v1/invest/autopilot/live/readiness?broker=toss|ibkr`를 조회할 수 있습니다. `INVEST_OWNER_EMAIL`을 타인으로 잘못 구성해도 Live 전용 라우트는 고정된 본인 이메일 이외에는 403을 반환합니다.
- 기존 `evaluateBrokerReadiness`, `evaluateLiveActivation`, 사용자 지정 투자 한도를 합쳐 거래 가능한 상태가 아닌 경우에도 증권사별 미충족 조건을 구체적으로 표시합니다. 현재 공식 증권사 연동 및 데이터 증빙은 없으므로 `brokerLivePolicyEnabled`와 `globalLivePolicyEnabled` 등 게이트는 **false**로 유지합니다.
- **계좌 키를 웹에 입력하거나 저장하지 않습니다.** 실거래 주문 버튼은 제공하지 않으며, 직접 `POST /v1/invest/autopilot/live/orders`를 시도해도 HTTP 423 `LIVE_EXECUTION_LOCKED`가 반환되고 실제 브로커 요청은 전혀 하지 않습니다.
- 이 단계는 **실거래 제어 화면 활성화**이지 **실제 주문 기능 가동**이 아닙니다. 소유자의 개발 승인과 실제 매수·매도 승인도 별개입니다.
- 실제 주문을 허용하려면 증권사 공식 API·본인 명의·고정 출구 IP 또는 허용 인프라·실시간 시세 라이선스·계좌/주문 조회·중복주문 차단·리스크 감시·긴급정지·최소 60일 모의 검증·별도 명시적 승인·정식 보안심사와 가드레일 배포를 각각 증명해야 합니다.
- 테스트: 타인과 미인증자 403/401, 최고관리자 추가 인증 후 준비도 조회, 미등록 증권사 400, 실주문 423, 주문/체결 DB 비변경, 비밀키·계좌번호 응답 금지, owner 섹션 초기 숨김.

## 최고관리자 TOTP 강한 인증 준비 (2026-10-30)

- 최고관리자 개인공간 `/my/invest`의 기존 이메일+휴대폰/주소 일부 확인은 **OTP MFA를 대신하지 않습니다**.
- 본인 추가인증 뒤 **OTP 인증기 등록** 버튼을 누른 경우에만 Supabase Auth `mfa.enroll({factorType:'totp'})`을 시작합니다. QR과 비밀키는 등록 중에만 브라우저 개인 화면에 나타나고 성공 후 지웁니다. EKODI D1, 프런트 localStorage, 서버 로그에는 넣지 않습니다.
- **OTP 확인**은 Supabase Auth 공식 `mfa.challenge` → `mfa.verify`를 호출하고, 신규 AAL2 세션 토큰을 받아 기존 본인 권한을 그대로 재확인합니다.
- 서버는 **먼저 같은 Bearer JWT를 Supabase `/auth/v1/user`로 검증**하고, 검증된 subject id와 JWT `iss/sub/aal/session_id/iat/exp`가 모두 일치할 때만 `strongMfa.verified=true`로 표시합니다. JWT 디코딩 함수는 독립적인 암호학적 서명 검증기가 아니므로 반드시 이 선행 검증 뒤에서만 사용합니다.
- 준비도 응답의 `strongMfa.requiredForLive=true`. AAL2 검증은 **필수 조건 중 하나일 뿐**, 별도 증권사 인증·공식 권한·정확한 시세·위험 통제·투자한도·명시적 주문 승인 없이는 실거래 주문이 HTTP 423으로 차단됩니다.
- 기존 연결된 계정의 MFA 설정 여부를 임의로 변경하지 않습니다. 등록은 사용자 클릭 시에만 실행합니다.
- 이 단계는 Supabase TOTP 본인인증 등록 UI와 서버 준비도 판정까지이며, 브로커 계좌 및 자금이 이동하는 실거래 활성화는 아직 아닙니다.

## 증권사 API 공식 준비도 (2026-10-30)

- `/my/invest` 본인 전용 영역의 증권사 선택에 **토스증권, 한국투자증권(KIS Developers), Interactive Brokers**를 제공한다. 모든 항목은 `liveTradingEnabled:false`이며 보안정보 저장·계좌조회·주문 호출을 하지 않는 **카탈로그/준비도** 단계다.
- 공식 증권사 안내만 표시한다: 토스증권 `https://developers.tossinvest.com/docs`, 한국투자증권 `https://apiportal.koreainvestment.com/about-howto`, Interactive Brokers `https://www.interactivebrokers.com/docs/web-api/`. 링크는 애플리케이션 허용 목록과 서버 응답이 일치할 때에만 표시한다.
- KIS는 개인이 본인 계좌로 Open API를 신청할 수 있고 별도 모의 API 환경을 제공하지만, 본인 명의 계좌/앱키/약관의 실제 등록 여부는 **미검증** 상태다. 제3자 자산 관리 또는 타인에게 실시간 시세 제공은 해당 증권사 허용 조건을 별도로 검토한다.
- 서버 준비도는 `broker.connectionStatus:'disconnected'`, `broker.readOnlyConnectionVerified:false`, `liveExecutionEnabled:false`, `liveOrdersAccepted:false`를 반환한다. `strongMfa.verified!==true`이면 `activation.blockers`에 반드시 `strongMfaAal2`를 추가한다. **MFA 통과만으로 주문을 허용하지 않는다.**
- 실계좌나 API Secret을 채팅/공개화면에 입력하지 않는다. 본인 계좌 공식 키 발급, 서버 Vault 등록, read-only 조회, 시세 라이선스, 장부 대조, 위험 엔진, 실제 주문 재승인은 모두 분리해 검증해야 한다. 실주문은 여전히 423 잠금이다.

## 다음 단계

- P1: 토스 조회 전용 어댑터(`/api/v1/holdings`, `/accounts`), 서버 측 토큰 캐시(24h, 단일 토큰), `X-RateLimit-*` 준수. 고정 IP 중계 승인 후(보류 중).
- P2: 검증된 과거 시세로 워크포워드·스트레스 실행, 결과를 전략 합격 기록으로 저장(`paperValidation`의 마지막 차단 사유 해제).
- 거버넌스: 모의 자율운용 기능 추가가 `invest` 공통서비스 헌장 개정(C2/C3) 대상인지 오케스트레이터 판정 필요.

## 공식 종가 자동 평가 (INVEST-OFFICIAL-DATA-001, 2026-12-08)

- 목적: 모의운용 평가를 "직접 입력한 시세" 대신 **공식·무료 일별 종가**로 자동화. 실거래·주문 생성 없음.
- 출처: 금융위원회_주식시세정보(공공데이터포털, `GetStockSecuritiesInfoService_V2/getStockPriceInfo_V2`, 2026-12-08 운영 점검으로 확인). **상장 주식만 포함**되며 ETF·ETN은 별도 서비스(금융위원회_증권상품시세정보)라 현재 평가되지 않습니다. 기준일 다음 영업일 13시 이후 공개되는 **일 1회 데이터**이며 실시간 시세가 아닙니다. 주문 판단용 시세로 쓰지 않습니다(`usableForOrders:false`).
- 실행: 기존 Control API 10분 크론의 `runInvestAutopilotSchedule` 안에서, 한국시간 14:00 이후 하루 1회(`investment_official_sync_runs` 고유키로 중복 방지). 모의 보유 종목(최대 30개, 6자리 국내 코드)만 조회 → `investment_official_daily_quotes` 저장 → 장부 평가가격 갱신(비교후교체, 동시 주문이 있으면 다음 날 재평가) → Sentinel 손실 한도 검사 → 주간·월간 보고서.
- 키: 서버 비밀값 `DATA_GO_KR_SERVICE_KEY`(또는 `PUBLIC_DATA_SERVICE_KEY`). 없으면 `not_configured`로 기록만 하고 장부를 바꾸지 않습니다. 키는 응답·로그·이벤트에 남기지 않습니다.
- 7일보다 오래된 종가, 정수가 아닌 값, 다른 종목 코드는 거절합니다. 응답 필드명(`clpr`·`vs` 등)은 V2 실응답으로 최종 확인이 필요합니다(확인 필요).
- 상태 API `officialData`: 설정 여부·마지막 실행일·결과. 모든 보유 종목이 공식 종가로 평가되면 `dataBasis:'paper_official_daily_close'`.

## 다음 단계: 토스증권 조회 연동 (계획)

1. 본인 WTS에서 Open API 키 발급 → 서버 비밀 저장소에만 등록(브라우저·AI 입력 금지).
2. 토스는 허용 IP 등록이 필수이고 Cloudflare Workers에는 고정 출구 IP가 없으므로, 고정 IP 중계 방식을 결정해야 합니다(비용 발생 가능 → 본인 승인).
3. 조회 전용(GET: 계좌·보유·주문가능금액)만 먼저 연결하고 기존 `invest-broker-readonly-snapshot.js` 검증 계층으로 대조.
4. 실주문 423 잠금, 60일 모의 검증, 별도 실거래 승인 원칙은 그대로 유지합니다.

## 실투자 1단계 · 건별 승인형 소액 실주문 (INVEST-LIVE-STAGE1-001, 소유자 승인 2027-01-01)

- 한도(코드 고정, `invest-live-stage1.js` `LIVE_STAGE1`): 총 1,000,000원 · 1회 100,000원 · 하루 매수 300,000원. 국내 6자리 종목(주식·ETF), 지정가, 평일 09:00~15:20 승인. DB에도 1회 금액 CHECK(≤100,000).
- 흐름: 마이투자 「실거래 준비」에서 OTP(AAL2) 상태로 주문 입력·금액 확인 = 승인 → D1 `investment_live_orders`(approved, 10분 유효) → 당번 PC 중계기가 `POST /api/control/invest/toss-orders/claim`(서명)으로 수령 → PC가 자체 한도 재검사 후 토스 `POST /api/v1/orders`(LIMIT, `clientOrderId=ekodi-<id>`) → 결과 `…/report` → 체결은 `GET /api/v1/orders/{id}` 대조, 체결·거부·실패 시 휴대폰 알림.
- 잠금 4중: ① 워커 `INVEST_LIVE_STAGE1_ENABLED` ② 소유자 OTP 건별 승인 ③ 당번(lease) PC만 수령 ④ PC `TOSS_ORDER_ENABLED=true`·`TOSS_ORDER_MAX_KRW`(최대 100,000). 긴급정지는 승인 대기 주문 취소 + 전송된 주문 취소 요청.
- 중복 방지: 토스 `clientOrderId` 10분 멱등성을 이용해 불확실한 전송은 같은 ID로 재전송, 9.5분 내 토스 주문번호를 못 받으면 `SUBMIT_UNCERTAIN_CHECK_TOSS_APP`로 중단(토스 앱 확인 안내).
- 기존 `POST /v1/invest/autopilot/live/orders`(HTTP 423)와 AI 자동 실거래 게이트는 그대로 잠금. 2단계(한도 안 자동 실행)는 1단계 4주 무사고 + 전략 검증 기록 후 별도 승인.
- 확인 필요: 토스 Open API 약관상 개인 자동매매 허용 범위(공식 FAQ는 대량 반복 주문을 남용으로 볼 수 있다고만 안내), 계좌의 투자자지시 거래소 통합(SOR) 설정.
