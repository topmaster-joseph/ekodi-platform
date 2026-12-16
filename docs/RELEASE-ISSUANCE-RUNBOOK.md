# EKODI 릴리스 발급 런북 (Release Issuance Runbook)

기준일: 2026-11-30 · 근거: 이 문서가 가리키는 저장소 코드(Source of Truth). 코드와 이 문서가 다르면 코드가 맞습니다.
`test/release-issuance-runbook-contract.test.mjs`가 아래 핵심 조건이 코드와 일치하는지 매번 검사합니다.

## 왜 이 문서가 필요했나

`CLAUDE.md`는 "task id가 어떻게 발급되는지는 문서화되어 있지 않다"고만 적고 있었습니다.
실제 발급 절차는 워크플로와 스크립트 안에서 사고 대응(docs/*-release-*.md 체크포인트)을 거치며 자라났고,
2026-10-19 소유자 결정으로 PR별 사람 승인 라벨이 없어진 뒤에도 그 변화를 한곳에 정리한 문서가 없었습니다.
그 결과 AI 작업자는 (1) `ai/` 이외 브랜치로 PR을 열거나 (2) Draft PR로 열어 자동 발급이 아예 시작되지 않는 함정에 빠졌습니다.

## 한눈에 보는 흐름

```
task 브랜치 PR (ai/<agent>/<slug>, Draft 아님)
  └─ recover-release-provenance.yml  (workflow_run: EKODI AI Orchestration Gate 완료 시, 또는 workflow_dispatch pr_number)
       ├─ D1 ekodi_orchestrator_tasks 에 task 생성: orch_recovery_<sha 앞 32자>
       ├─ https://ekodi.kr/api/orchestrator/release-receipt 에서 receipt 확인 (authorized=true)
       ├─ 정확히 같은 SHA로 브랜치 생성: ai/<agent>/orch_recovery_<sha32>
       ├─ "[EKODI recovery] <원래 제목>" PR 생성
       └─ 필수 체크(test, EKODI AI Orchestration Gate)가 초록이고 main 최신이면 squash 머지,
          아니면 converge-orchestrated-pr-merge.yml 로 넘겨 대기(parked)
  └─ ekodi-ai-orchestration-gate.yml 이 task PR에서 초록이 되면 같은 orch 브랜치로 convergence 재시작
  └─ converge-orchestrated-pr-merge.yml / recover 스크립트가 바뀐 경로에 맞는 배포 레인을
     workflow_dispatch(release_branch_ref, release_task_id)로 실행
       예: space/**, space-worker.js → deploy-space.yml
  └─ 각 배포 레인: receipt 재검증 → staging → production → deploy/manifests/*.json 운영 검증
```

## 두 가지 발급 경로

| 경로 | 언제 | 발급되는 것 | 근거 코드 |
|---|---|---|---|
| A. 자동 출처 복구 (지금까지 운영 배포의 실제 경로) | `ai/` task 브랜치 PR이 Draft가 아닐 때 | `orch_recovery_<sha32>` task + `ai/<agent>/orch_recovery_<sha32>` 브랜치 | `scripts/recover-release-provenance.mjs` |
| B. 1차 발급 (first-party) | 작업 시작 전에 Orchestrator에 작업을 제출할 때 | `orch_<uuid>` task + 유일하게 허가된 `ai/<agent>/orch_<uuid>` 브랜치 | `ekodi-orchestrator-task-adapter.js` `submitOrchestratorTask` |

경로 B 입구:
- EKODI MCP `https://ekodi.kr/mcp`의 `submit_task` 도구 (OAuth, capability `ai.command.delegate`). 배포가 필요한 작업은 `deploymentRequested=true`로 제출하면 응답에 `branchRef`가 옵니다.
- 플랫폼 관리자 API `POST /api/control/ai/v8/orchestrator/submit` (canonical 플랫폼 관리자 세션 필요).
- Human Gate가 걸린 task는 `approve_task`(최고관리자) 또는 `/api/control/ai/v8` 승인 경로로 풀어야 합니다.
- 경로 B는 EKODI 로그인(OAuth)이 있어야 하므로, 로그인 수단이 없는 클라우드 AI 세션은 경로 A를 씁니다.

## AI 작업자가 할 일 (체크리스트)

1. 브랜치 이름은 `ai/<agent>/<task-slug>` 형식입니다. 정규식: `config/ai-change-orchestration-policy.json`의 `sourceControl.branchNaming.requiredPattern`.
   이 형식이 아니면 `EKODI AI Orchestration Gate`(AI-BRANCH-001)와 `staging`(AI-ORCHESTRATE-001)이 실패합니다.
2. PR은 같은 저장소 브랜치에서 `main`으로 엽니다. 포크 PR은 자동 발급이 금지됩니다.
3. **Draft로 두면 발급이 시작되지 않습니다.** `recover-release-provenance.yml`은 PR이 `draft==false`일 때만 발급합니다.
   2026-12-02부터 GitHub가 공개 저장소의 `pull_request_target`을 기본 차단하므로, 발급은 Orchestration Gate의 `workflow_run` 완료 이벤트(기본 브랜치 런타임)로 시작합니다.
   검증 중에는 Draft로 열어도 되지만, 배포할 때는 Ready for review로 바꾼 뒤 새 커밋을 올리거나 `recover-release-provenance.yml`을 `pr_number`로 실행합니다.
4. task PR은 직접 머지하지 않습니다. 내용이 먼저 main에 들어가면 recovery PR이 빈 PR이 되어 출처 체인을 복구할 수 없습니다.
5. 배포 확인: recovery PR이 머지되고 해당 배포 레인(예: Deploy EKODI Operating Space)이 `workflow_dispatch`로 성공했는지,
   그리고 운영 URL이 매니페스트 기대값대로 응답하는지 확인한 뒤에만 "배포 완료"라고 보고합니다.

## 사람 승인

- 2026-10-19 소유자 결정(`owner-removed-per-pr-human-gate-20261019`)으로 PR별 승인 라벨/댓글은 필수가 아닙니다.
- 대신 정확한 SHA의 필수 CI, 가드된 배포 레인, 운영 검증이 게이트 역할을 합니다.
- 예전 방식의 `orchestrator-human-gate-approved` 라벨과 `EKODI-HUMAN-GATE-APPROVE:<sha>` 댓글이 있으면 증거로 기록만 합니다.

## 거부되었을 때

- 거부 사유는 워크플로 로그와 D1 `ekodi_orchestrator_tasks.dead_letter_reason`에 남습니다. 재시도 전에 그 사유부터 확인합니다.
- `.github/workflows/**`를 바꾸는 변경은 `EKODI_RELEASE_WORKFLOWS_TOKEN`(소유자 발급, Contents+Workflows 쓰기)이 있어야 orch 브랜치를 만들 수 있습니다.
- 필수 체크가 아직 초록이 아니면 recovery PR은 "parked" 댓글을 남기고 대기하며, 체크가 초록이 되면 게이트가 convergence를 다시 시작합니다.
- main이 앞서 나가 task 브랜치가 뒤처지면 `latest_main_not_in_source_ancestry`로 대기합니다. task 브랜치에 main을 머지해 다시 push합니다.
- 즉시 머지된 릴리스는 converger가 post-merge reconcile 모드로 배포 레인을 이어받습니다. recovery 쪽 레인 판단이 더 좁기 때문에, converger는 머지 커밋에 대한 실행이 GitHub에 실제로 있을 때만 그 레인을 건너뜁니다(`RECONCILE-VERIFIED-SKIP-001`). 배포 뒤에는 각 레인이 이 커밋(`head_sha`)으로 실행됐는지 확인합니다.

## 관련 파일

| 구분 | 파일 |
|---|---|
| 브랜치 규칙 | `config/ai-change-orchestration-policy.json` |
| 자동 발급 | `.github/workflows/recover-release-provenance.yml`, `scripts/recover-release-provenance.mjs` |
| 게이트·convergence 시작 | `.github/workflows/ekodi-ai-orchestration-gate.yml` |
| 머지·배포 레인 dispatch | `.github/workflows/converge-orchestrated-pr-merge.yml`, `scripts/converge-orchestrated-pr-merge.mjs` |
| 머지 후 점검(배포 안 함) | `.github/workflows/merged-release-recovery-preflight.yml` |
| 배포 레인 예시 | `.github/workflows/deploy-space.yml` |

## 헌법·보호 정책 변경 (CONSTITUTION-RELEASE-GATE-001, 2026-12-04)

`governance/constitution/constitution.json`의 `changeControl.protectedPaths`에 해당하는 파일(예: `CONSTITUTION.md`, `governance/**`)을 바꾸는 PR은 일반 필수 검사에 더해 다음을 통과해야 병합·배포됩니다.

1. 최고관리자가 작업 PR에 `constitution-approved` 라벨을 붙입니다. 라벨을 붙이면 `constitution` 검사가 자동으로 다시 실행됩니다.
2. 복구(`recover-release-provenance.mjs`)는 같은 SHA의 최신 `constitution` 검사 결과가 성공일 때만 즉시 병합하고, 승인 라벨을 복구 PR로 옮깁니다. 아니면 작업 PR에 안내 댓글을 남기고 대기합니다.
3. 대기 후에는 `recover-release-provenance.yml`을 `pr_number=<작업 PR 번호>`로 다시 실행합니다.
4. 수렴(`converge-orchestrated-pr-merge.mjs`)도 승인 라벨이 없는 보호 정책 변경은 병합하지 않습니다.

보호 경로를 건드리지 않는 일반 변경에는 아무 영향이 없습니다.
