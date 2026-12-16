# 운영 결정 기록 — 최고관리자 신속 반영 경로 (2026-12-04)

| 항목 | 내용 |
|---|---|
| 결정 | 최고관리자가 진행하는 개발 배포는 사람 승인 대기 없이 바로 반영. 사이트 AI·사이트 관리자는 기존 절차대로 |
| 헌법 | v1.27.11 §8D Super Administrator Fast Release Lane (C2) |
| 근거 | 최고관리자 지시 2026-12-04 08:20 KST, 설계안 승인 08:23 KST("네") |
| 개정 기록 | `governance/amendments/2026-12-04-super-admin-fast-lane-v1.27.11.json` |
| 구현 | `owner-fast-lane-policy.js`, `ekodi-orchestrator-task-adapter.js`(`submitOrchestratorTask`) |
| 자동 점검 | `test/owner-fast-lane.test.mjs` |

## 무엇이 바뀌었나

- 서버가 `admins` 표에서 `super_admin`으로 확인한 계정이 작업을 제출하면, 위험도가 높음·치명(`high`/`critical`)이어도 **사람 승인 대기(human gate)에 멈추지 않습니다.** 제출 자체가 승인으로 기록됩니다(`owner_fast_lane`).
- 모든 작업에 `release_lane_<경로>` 감사 기록이 남습니다: `owner_fast_lane`(신속), `owner_confirm_once`(한 번 확인), `standard`(기존 절차).

## 그대로 남는 것 (속도에 거의 영향 없음, 사람 개입 없음)

- 정확한 커밋의 필수 CI, 배포 레인의 자동 staging→production, 반영 전 백업, Cloudflare 사용량 보호, 운영 검증, 실패 시 자동 되돌림.

## 신속 경로에서도 한 번 확인하는 것

- 결제·금전, 권한·로그인·인증, 데이터 삭제, 비밀키, 헌법 변경. 기존 승인 화면(`approve_task`)에서 한 번 승인하면 이어서 진행됩니다.

## 왜 이렇게 설계했나

- 요청 본문·대화·PR 글에 "최고관리자 지시"라고 써도 경로가 열리지 않게 했습니다. 사이트 AI가 최고관리자를 사칭해 절차를 건너뛰는 보안 구멍을 막기 위해서입니다.
- 사이트 AI는 같은 계정 아래에서 실행되더라도(에이전트 이름 `site-ai*`) 항상 기존 절차입니다.
- 자동 검사·되돌림은 사람을 기다리게 하지 않으므로 유지했습니다. 지연의 원인은 승인 대기였습니다.
- Shared Site Core의 09:17~14:17 예약 실행은 재시도용입니다. 병합된 릴리스는 오케스트레이터가 즉시 `workflow_dispatch`로 배포 레인을 실행하므로 신속 경로도 시간대 제한을 받지 않습니다. 단, Cloudflare 일일 한도가 소진되면 보호 장치가 운영 반영을 보류합니다(물리적 한도이므로 신속 경로도 예외 없음).

## 되돌리는 방법

`ekodi-orchestrator-task-adapter.js`에서 `classifyOwnerFastLane`/`ownerFastLaneApproval` 연결을 제거하면 모든 작업이 기존 human gate로 돌아갑니다. 헌법은 v1.27.10으로 복원합니다.
