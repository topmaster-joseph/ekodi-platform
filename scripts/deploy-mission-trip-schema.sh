#!/usr/bin/env bash
# MISSION-TRIP-MODULE-001 (#12047). Only called by the receipt-gated workflow, after exact-merge verification.
# Additive: new mission_trip_* tables/RPCs and the 2027 Fukuoka seed activity (insert-if-absent).
set -euo pipefail
project="$1"
case "$project" in lxcxwbdwwojjkgybbqii|renzehysxirjilvdxacv) ;; *) exit 1;; esac
: "${SUPABASE_ACCESS_TOKEN:?protected credential required}"
migration=supabase/migrations/20261213100000_mission_trip_module.sql
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
query() {
  local file="$1" read_only="$2" result="$3" code
  echo "Schema query: project=$project file=$(basename "$file") read_only=$read_only"
  jq -Rs --argjson ro "$read_only" '{query:.,read_only:$ro}' "$file" > "$tmp/request.json"
  code="$(curl -sS --max-time 90 -o "$result" -w '%{http_code}' -X POST "https://api.supabase.com/v1/projects/$project/database/query" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' --data-binary @"$tmp/request.json")"
  if [ "$code" != 201 ]; then
    echo "Schema query failed HTTP $code; project=$project file=$(basename "$file"); no success claim." >&2
    head -c 600 "$result" >&2 || true
    return 1
  fi
}
{ echo 'begin;'; cat "$migration"; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
query "$tmp/transaction.sql" false "$tmp/write.json"
query scripts/sql/mission-trip-postflight.sql true "$tmp/post.json"
jq -c '.[0].result' "$tmp/post.json"
if [ "$project" = renzehysxirjilvdxacv ]; then
  jq -e '.[0].result | all(.[]; .==true)' "$tmp/post.json" >/dev/null
  echo 'Mission trip module verified on production.'
else
  # Development may lack the ekodimission tenant: the seed is then skipped by design.
  jq -e '.[0].result | del(.seed_published) | all(.[]; .==true)' "$tmp/post.json" >/dev/null
  echo 'Mission trip module verified on development.'
fi
