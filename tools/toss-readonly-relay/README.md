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
