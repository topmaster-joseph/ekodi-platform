# 에코디 중계서버 (EKODI-RELAY-001)

브라우저만으로 유튜브·페이스북·인스타그램 등에 **동시 라이브**를 하기 위한 에코디 자체 중계서버입니다.

```
방송 준비실(브라우저: 카메라 + PPT + 설교원고 합성)
   └─ WHIP(WebRTC, HTTPS) ─▶ 에코디 중계서버 (MediaMTX)
                              └─ fanout.sh (ffmpeg tee, 영상 재인코딩 없음)
                                   ├─▶ YouTube  (RTMPS)
                                   ├─▶ Facebook (RTMPS)
                                   └─▶ Instagram Live (RTMPS) …최대 10곳
```

## 구성

| 파일 | 역할 |
|---|---|
| `mediamtx.yml` | 방송 입력(WHIP) 설정. 방송 비밀번호가 있어야 보낼 수 있고, 내부 재생·API는 서버 안에서만 |
| `fanout.sh` | 방송이 들어오면 켜진 송출처 모두로 동시 송출. 한 곳이 실패해도 나머지는 계속(onfail=ignore). 로그의 키는 가림 |
| `relay-agent.mjs` | **중계서버AI**: 송출처 등록(키는 서버에만, 권한 600), 상태 보고(입력·송출·채널별 오류), 30초 자가점검·자동 복구 |
| `install.sh` | Ubuntu 새 서버에 한 번에 설치(체크섬 확인, HTTPS 자동 인증서, 서비스 자동 재시작, 방화벽) |

## 설치

1. Ubuntu 22.04/24.04 서버(무료: Oracle Cloud Always Free 등)를 만듭니다.
2. 서버에서: `curl -fsSL https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/ekodi-relay/install.sh | sudo bash`
3. 마지막에 나오는 **연결 정보**(주소·관리 토큰·방송 비밀번호)를 에코디에 등록합니다. 저장소·채팅에 붙여 넣지 마세요.
4. 클라우드 방화벽에서 80·443/tcp, 8189/udp·tcp를 엽니다.

## 관리 API (에코디 Control API 전용, `Authorization: Bearer <관리 토큰>`)

- `GET  /agent/health` — 살아 있는지 (토큰 불필요)
- `GET  /agent/paths/{church}/status` — 입력·송출·채널별 상태
- `PUT  /agent/paths/{church}/destinations` — `{"destinations":[{"label":"YouTube","url":"rtmps://a.rtmps.youtube.com/live2","streamKey":"…","enabled":true}]}`

## 보안 원칙

- 송출 키는 이 서버의 `/etc/ekodi-relay/destinations/*.json`(권한 600)에만 있습니다. 돌려줄 때·로그에는 가려집니다.
- 방송 비밀번호는 에코디가 진행자 권한을 확인한 방송 준비실에만 건넵니다.
- 서브도메인을 쓰지 않는 에코디 원칙에 따라 주소는 `<IP>.sslip.io`(또는 따로 지정한 이름)를 씁니다.
