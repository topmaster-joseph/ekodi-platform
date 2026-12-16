#!/usr/bin/env bash
# EKODI-PR-REST-001 — PR 은 REST 로 연다.
#
# 왜 이 스크립트가 있는가
#
#   `gh pr create` 는 GitHub GraphQL 을 쓴다. EKODI 의 작업 토큰은 GraphQL 에
#   접근할 수 없어 다음과 같이 실패한다.
#
#     pull request create failed: GraphQL: Resource not accessible by
#     personal access token (createPullRequest)
#
#   이 실패는 조용하지 않지만 눈에 띄지도 않는다 — 브랜치는 정상적으로 밀려
#   올라가고 마지막 한 걸음에서만 죽는다. 2026-12-05 부터 2026-12-11 까지
#   예약주기 조절기(EKODI Schedule Governor)가 7회 연속 이렇게 실패했고,
#   그동안 조절 결과가 하나도 반영되지 못했다.
#
#   REST(`POST /repos/{owner}/{repo}/pulls`)는 GITHUB_TOKEN(github.token)에
#   pull-requests: write 가 있으면 동작한다.
#
# 2026-12-11 추가로 측정한 것 — 위 설명만으로는 부족했다
#
#   REST 로 바꾼 뒤에도 예약주기 조절기는 실패했다. 운영에서 직접 돌려 확인했다.
#
#     POST /repos/.../pulls → 403
#     "Resource not accessible by personal access token"
#
#   조절기는 GH_TOKEN 으로 PAT(EKODI_RELEASE_WORKFLOWS_TOKEN)을 쓴다. 그 PAT 은
#   contents 는 쓸 수 있어서 브랜치는 올라가지만, Pull requests 권한이 없어
#   PR 을 만들 수 없다. 즉 막는 것이 둘이고, API 를 바꾸는 것만으로는 한쪽만
#   해결된다.
#
#     · GraphQL 접근 불가       → REST 로 해결됨 (이 스크립트)
#     · PAT 의 PR 권한 없음     → 토큰 설정에서만 해결됨 (소유자 조치)
#
#   그래서 403 을 만나면 아래에서 그 진단을 로그에 적는다. 같은 원인을 다시
#   찾느라 시간을 쓰지 않도록.
#
# 쓰는 법
#   bash scripts/open-pr-rest.sh <base> <head> <title> [body]
#
# 본문은 줄바꿈·따옴표·역따옴표를 담을 수 있으므로 셸 보간이 아니라 jq 로
# JSON 을 만들어 --input 으로 넘긴다. -f body=... 는 긴 본문에서 깨진다.
set -euo pipefail

base="${1:?base 브랜치가 필요합니다}"
head_ref="${2:?head 브랜치가 필요합니다}"
title="${3:?제목이 필요합니다}"
body="${4-}"
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY 가 필요합니다}"

payload="$(mktemp)"
trap 'rm -f "$payload"' EXIT

jq -n \
  --arg base "$base" \
  --arg head "$head_ref" \
  --arg title "$title" \
  --arg body "$body" \
  '{base:$base, head:$head, title:$title, body:$body, draft:false}' > "$payload"

# 릴리스 출처 복구는 비초안(non-draft) PR 에만 돌기 때문에 draft:false 로 연다.
response="$(mktemp)"
trap 'rm -f "$payload" "$response"' EXIT

if gh api "repos/$repo/pulls" --input "$payload" >"$response" 2>&1; then
  jq -r '"PR #\(.number) \(.html_url)"' <"$response"
  exit 0
fi

# 실패했다. 원인을 추측하지 않고, 응답에 적힌 것을 그대로 보여준 뒤 아는 진단을 덧붙인다.
cat "$response" >&2
if grep -q 'Resource not accessible by personal access token' "$response"; then
  cat >&2 <<'DIAG'

진단(EKODI-PR-REST-001): 이 작업의 GH_TOKEN 이 PAT 이고, 그 PAT 에
Pull requests 권한이 없습니다. contents 권한은 있어서 브랜치는 올라가고
마지막 한 걸음에서만 막히므로, 겉보기에는 '할 일이 없었다' 와 구별되지 않습니다.

고치는 방법은 하나뿐이며 저장소 소유자만 할 수 있습니다.
  https://github.com/settings/personal-access-tokens
  → 해당 토큰 → Repository permissions → Pull requests → Read and write

API 를 GraphQL 에서 REST 로 바꾸는 것으로는 해결되지 않습니다(이미 REST 입니다).
GITHUB_TOKEN(github.token)으로 바꾸는 것도 답이 아닙니다 — 그렇게 만든 PR 은
워크플로를 깨우지 않아 릴리스 게이트가 돌지 않고, 결국 병합되지 못합니다.
DIAG
fi
exit 1
