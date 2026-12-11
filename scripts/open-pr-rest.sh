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
#   REST(`POST /repos/{owner}/{repo}/pulls`)는 같은 토큰으로 동작한다.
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
gh api "repos/$repo/pulls" --input "$payload" --jq '"PR #\(.number) \(.html_url)"'
