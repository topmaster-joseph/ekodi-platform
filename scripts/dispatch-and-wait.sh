#!/usr/bin/env bash
# 워크플로를 실행하고 그 실행이 성공할 때까지 기다린다. 사용: dispatch-and-wait.sh <workflow.yml> <ref>
set -euo pipefail
workflow="$1"; ref="$2"; repo="${GITHUB_REPOSITORY:?}"
last="$(gh run list --repo "$repo" --workflow "$workflow" --event workflow_dispatch --branch "$ref" --limit 1 --json databaseId --jq '.[0].databaseId // 0')"
gh workflow run "$workflow" --repo "$repo" --ref "$ref"
id=''
for _ in $(seq 1 24); do
  sleep 5
  id="$(gh run list --repo "$repo" --workflow "$workflow" --event workflow_dispatch --branch "$ref" --limit 5 --json databaseId --jq "[.[].databaseId|select(. > $last)]|min // empty")"
  [ -n "$id" ] && break
done
[ -n "$id" ] || { echo "::error::$workflow 실행을 찾지 못했습니다."; exit 1; }
gh run watch "$id" --repo "$repo" --exit-status --interval 15 > /dev/null || { echo "::error::$workflow 실패: run $id"; exit 1; }
echo "$workflow 성공: run $id"
