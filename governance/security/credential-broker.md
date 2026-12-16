# EKODI 자체 키 발급 장치 (Credential Broker)

EKODI-CREDENTIAL-BROKER-20261206 · 운영자 승인(채팅 2026-12-06, "2번으로 진행").

## 원칙
- 발급 대상은 `governance/security/credential-broker-profiles.json`에 **PR로 승인된 프로필만**이다. 목록 변경 = 승인 절차.
- 각 키는 **존 하나**로 범위를 좁히고, 최대 90일 뒤 **자동 만료**된다.
- 키 발급·계정 설정·결제·구성원·DNS 쓰기·Workers 쓰기 등 강한 권한은 목록에 넣을 수 없다(검증기가 거부).
- 발급 장치 자신의 키(`CLOUDFLARE_TOKEN_ISSUER`)와 공용 배포 키는 발급 대상이 될 수 없다.
- 값은 발급 즉시 마스킹되고 GitHub 비밀값으로만 저장된다. 새 키 저장에 실패하면 새 키를 폐기하고 이전 키를 유지한다.
- 실행은 오케스트레이터 병합 영수증(`ai/<agent>/orch_<task-id>`)이 있을 때만 가능하다.

## 흐름
프로필 PR → EKODI 복구 PR 병합 → `ekodi-credential-broker.yml` 자동 실행 → 키 발급 → 실동작 검증 → 비밀값 저장 → 이전 키 폐기 → 키를 쓰는 정책 작업 자동 실행.

## 최초 1회 운영자 설정 (이후 사람 개입 없음)
1. Cloudflare 사용자 토큰 `EKODI Token Issuer`: 권한 **사용자 / API 토큰 / 편집** 하나만. GitHub 비밀값 `CLOUDFLARE_TOKEN_ISSUER`.
2. GitHub 비밀값 쓰기 키: 기존 `EKODI_RELEASE_WORKFLOWS_TOKEN`에 Secrets 쓰기 권한이 있으면 그대로 쓰고, 없으면 세분화 토큰(이 저장소, Secrets: Read and write)을 `EKODI_SECRETS_ADMIN_TOKEN`으로 등록.

## 해지
`CLOUDFLARE_TOKEN_ISSUER`를 Cloudflare에서 삭제하면 발급 장치는 즉시 멈춘다. 이미 발급된 키는 이름 `ekodi-broker:<profile>:<날짜>`로 찾아 삭제할 수 있다.
