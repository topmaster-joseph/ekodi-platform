# EKODI 토스증권 조회 전용 중계기 (INVEST-TOSS-RELAY-001)

토스증권 Open API는 **허용 IP에서만** 호출됩니다. Cloudflare Workers에는 고정 출구 IP가 없으므로,
고정 IP를 가진 작은 서버 1대가 토스와 통신하고 에코디 Worker는 그 서버에 서명된 조회만 요청합니다.

```
ekodi.kr Worker (ekodi-auth-api) --HMAC 서명 GET--> 중계기(고정 IP) --GET--> openapi.tossinvest.com
```

## 안전 설계

- 중계기가 여는 경로는 3개뿐: `/v1/accounts`, `/v1/holdings`, `/v1/prices`. 모두 토스 **GET** 조회.
- 토스로 보내는 POST는 OAuth 토큰 발급 1개뿐입니다. 주문·정정·취소 코드가 **아예 없습니다**(테스트로 강제).
- 요청마다 HMAC-SHA256 서명 + 60초 시각 검증 + 1회용 nonce(재전송 차단) + 분당 30회 제한.
- 토스 키(client_id/secret)는 중계기 `/etc/ekodi-toss-relay.env`(권한 640)에만 있습니다. Worker·브라우저·AI·GitHub에 두지 않습니다.
- 토스는 새 토큰을 받으면 이전 토큰이 무효가 되므로, 토큰은 중계기 한 곳에서만 발급·보관합니다.
- 계좌번호 원문은 Worker로 넘기지 않고 `accountSeq`만 사용합니다.
- 토스에는 모의투자 환경이 없으므로, 처음부터 **조회만** 연결합니다. 실주문 423 잠금은 그대로입니다.

## 고정 IP 방식 비교 (2026-12-08 기준)

| 방식 | 월 비용 | 장점 | 단점 |
|---|---|---|---|
| AWS Lightsail 서울 (권장) | 약 5달러(IPv4 포함 최소 번들, 3개월 무료 혜택 있음) | 서울 지연 최소, 고정 IP 무료(연결 시), 안정적 | 소액 유료, AWS 가입·카드 필요 |
| Oracle Cloud Always Free | 0원 | 무료, 예약 공인 IP | 서울·춘천 무료 자원 부족이 잦음, 유휴 회수 위험 |
| 집·교회 PC + 통신사 | 0원~(고정 IP 부가서비스 별도) | 추가 서버 없음 | 유동 IP·정전·PC 꺼짐 시 중단 |
| Cloudflare 전용 출구 IP | 엔터프라이즈 계약 | 구조 단순 | 엔터프라이즈 전용, 비용 과다 |

## 집·교회 Windows PC 방식 (선택, 2026-12-08, 비용 0원)

공유기 포트 개방·터널·도메인 없이 동작하는 **올려 보내기(push) 방식**입니다.

```
집·교회 PC(토스 허용 IP) --GET--> 토스  →  PC --서명된 POST--> ekodi.kr/api/control/invest/toss-snapshot
```

- PC가 평일 08~20시(한국시간) 30분마다 계좌·보유종목을 **조회만** 하고, HMAC 서명(본문 해시 포함)·시각·1회용 nonce로 에코디에 보냅니다.
- 에코디는 서명 검증 → 공식 보유종목 정규화기 검사 → D1 `investment_toss_snapshots` 저장(계좌번호 원문 없음, 최근 800건).
- 설치: 관리자 PowerShell에서 `irm https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/toss-readonly-relay/windows/install-toss-relay.ps1 | iex`
  - 토스 client_id/secret은 화면에 안 보이게 입력, `C:\ProgramData\EKODI\toss-relay\relay.env`(관리자·SYSTEM만 읽기)에 저장.
  - 창 없는 예약 작업 `EKODI Toss Readonly Relay`(SYSTEM, 부팅 시 시작, 실패 시 자동 재시작).
  - 공유 비밀은 클립보드로 복사 → Cloudflare `ekodi-auth-api`에 `TOSS_RELAY_SHARED_SECRET`, `INVEST_TOSS_READONLY_ENABLED=true` 등록.
- 한계: 가정용 인터넷은 공인 IP가 바뀔 수 있습니다. 바뀌면 상태가 `TOSS_IP_NOT_ALLOWED`로 표시되며, 토스 PC웹에서 새 IP를 다시 등록하면 됩니다. PC가 꺼져 있으면 그동안은 갱신되지 않습니다.
- 상태: `https://ekodi.kr/api/control/invest/toss-relay/health` 의 `lastSnapshot`(시각·상태·계좌 수·종목 수만, 금액·종목명 없음).

### PC 여러 대 이중화 (INVEST-TOSS-RELAY-003)

- 토스 FAQ: 클라이언트당 유효 토큰은 1개, 새로 발급하면 직전 토큰은 즉시 무효. 그래서 PC마다 따로 돌리면 서로 끊깁니다.
- 해결: `POST /api/control/invest/toss-lease`(서명) 로 **당번 1대**만 토스와 통신. 당번 임기 45분, 당번이 꺼지면 대기 PC(5분마다 확인)가 이어받음.
- 당번 PC가 `TOSS_IP_NOT_ALLOWED`를 받으면 즉시 당번을 내려놓고, 에코디가 **새 공인 IP를 담은 휴대폰 알림**을 1회 보냅니다(IP가 바뀔 때마다 1회). 그 PC는 IP가 바뀌거나 1시간이 지날 때까지 당번을 다시 맡지 않습니다.
- 토스에는 허용 IP를 바꾸는 API가 공개되어 있지 않아 **자동 재등록은 불가**(확인 2026-12-08, 토스 FAQ는 고정 IP 등록을 안내). 대신 알림 → 토스 PC웹에서 IP 추가만 하면 됩니다.
- 설치: 첫 PC에서 설치 후 바탕화면 `EKODI-toss-relay-install.txt`(비밀번호 AES-256 암호화) 생성 → 다른 PC에서 같은 명령 실행 후 파일을 끌어다 놓기. PC 이름(`TOSS_RELAY_ID`)으로 구분.
- 공개 상태의 `relays`: 등록 PC 수·최근 15분 접속 PC 수·당번 유무만(PC 이름·IP 없음).

## 설치 (Ubuntu 서버에서 1회)

```bash
git clone --depth 1 https://github.com/topmaster-joseph/ekodi-platform
sudo bash ekodi-platform/tools/toss-readonly-relay/install.sh
```

설치가 끝나면 등록할 IP와 주소가 출력됩니다. HTTPS 인증서는 Caddy가 `<IP>.sslip.io` 주소로 자동 발급합니다
(ekodi.kr 하위 도메인을 쓰지 않음).

1. 토스증권 PC 웹(WTS) → 설정 → Open API: client_id/secret 발급, **허용 IP**에 출력된 IP 등록.
2. 서버 `/etc/ekodi-toss-relay.env`에 `TOSS_CLIENT_ID`, `TOSS_CLIENT_SECRET` 입력 → `systemctl restart ekodi-toss-relay`.
3. Cloudflare **EKODI Production → ekodi-auth-api → 설정 → 변수 및 비밀**에 비밀 3개 등록:
   `TOSS_RELAY_URL`, `TOSS_RELAY_SHARED_SECRET`, `INVEST_TOSS_READONLY_ENABLED=true`.
4. 확인: `https://ekodi.kr/api/control/invest/toss-relay/health` → `relayReachable:true`, `tossConfigured:true`.

## 끄는 방법

`INVEST_TOSS_READONLY_ENABLED`를 지우거나 `false`로 바꾸면 Worker가 즉시 호출을 멈춥니다.
토스 WTS에서 키를 폐기하면 중계기도 완전히 차단됩니다.

## 에코디정책 법령 정보 조회 (POLICY-LAW-RELAY-001, 2026-12-15)

법제처 국가법령정보 Open API는 **등록된 고정 IP**에서 온 호출만 인정합니다(GitHub 실행기·도메인 등록만으로는 "사용자 정보 검증 실패"). 그래서 이 중계기 PC가 함께 조회합니다.

```
PC --GET--> ekodi.kr/policy/api/contents (조회할 법령명)
PC --GET--> law.go.kr/DRF/lawSearch.do (목록 조회만, OC는 이 PC relay.env에만)
PC --서명된 POST--> ekodi.kr/api/control/policy/law-facts (공개 법령 정보: 법령명·종류·소관부처·공포일·시행일)
```

- 6시간마다(토스 당번과 무관, 켜진 PC 모두) 실행. `LAW_GO_KR_OC`가 없으면 아무것도 하지 않습니다.
- 서명·시각·1회용 nonce 검증은 토스 스냅샷과 같습니다(`TOSS_RELAY_SHARED_SECRET`). 저장은 D1 `policy_law_facts`(최근 60건), 실패 기록은 남기되 마지막 정상 결과를 덮지 않습니다.
- 설치·갱신: 위 설치 명령을 다시 실행하면 토스 키는 그대로 두고 OC만 묻습니다. 끝에 나오는 이 PC 공인 IP를 법제처 Open API 신청 정보의 「서버장비의 IP주소」에 추가하세요.
- 확인: `https://ekodi.kr/api/control/policy/law-facts` (`latest`·`lastAttempt`). 정책 내용 정기 수집(05:47·17:47 KST)이 이 결과를 읽어 화면에 시행일을 붙입니다.
