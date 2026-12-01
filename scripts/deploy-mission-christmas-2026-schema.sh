#!/usr/bin/env bash
# Only called by the receipt-gated workflow, after exact-merge verification.
set -euo pipefail
project="$1"
case "$project" in lxcxwbdwwojjkgybbqii|renzehysxirjilvdxacv) ;; *) exit 1;; esac
: "${SUPABASE_ACCESS_TOKEN:?protected credential required}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
query() {
  local file="$1" read_only="$2" result="$3" code
  echo "Schema query: project=$project file=$(basename "$file") read_only=$read_only"
  jq -Rs --argjson ro "$read_only" '{query:.,read_only:$ro}' "$file" > "$tmp/request.json"
  code="$(curl -sS --max-time 75 -o "$result" -w '%{http_code}' -X POST "https://api.supabase.com/v1/projects/$project/database/query" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' --data-binary @"$tmp/request.json")"
  if [ "$code" != 201 ]; then
    local safe_code
    safe_code="$(jq -r '(.code // .error_code // .sqlstate // "") | if type=="string" and test("^[A-Z0-9]{5}$") then . else "unavailable" end' "$result" 2>/dev/null || echo unavailable)"
    echo "Schema query failed HTTP $code; project=$project file=$(basename "$file") SQLSTATE=$safe_code; no success claim." >&2
    return 1
  fi
}
while read -r hash file; do
  test "$(git hash-object "$file")" = "$hash"
done < scripts/sql/mission-christmas-2026-migrations.sha
query scripts/sql/mission-christmas-2026-baseline-diagnostic.sql true "$tmp/baseline.json"
jq -e 'length==1 and .[0].mission_tenant==true and .[0].operator_guard==true and .[0].identity_helper==true and .[0].audit_helper==true' "$tmp/baseline.json" >/dev/null
# Report only boolean/aggregate structural evidence.
jq -c '.[0]' "$tmp/baseline.json"
if [ "$project" = lxcxwbdwwojjkgybbqii ] && jq -e '.[0] | .registration_guard==false and .close_helper==false and .close_trigger==false and .payment_columns==0 and .christmas_records==0' "$tmp/baseline.json" >/dev/null; then
  test "$(git hash-object supabase/migrations/20260930162000_activity_event_close_archive.sql)" = aa24bb67bcc372eda51c0bb785fde22c03fae22b
  test "$(git hash-object supabase/migrations/20261002131500_mission_participant_payments_messaging.sql)" = e70ce7e6c38a59e44c0514ee7ab4234b3a0cadc1
  echo 'Restore exact missing canonical prerequisites on DEV only.'
  query scripts/sql/mission-christmas-2026-dev-prerequisites.sql false "$tmp/dev-repair.json"
  query scripts/sql/mission-christmas-2026-baseline-diagnostic.sql true "$tmp/baseline.json"
fi
if ! jq -e '.[0] | .registration_guard==true and .close_helper==true and .close_trigger==true and .payment_columns==6' "$tmp/baseline.json" >/dev/null; then
  echo 'Baseline incomplete or partially installed: no Christmas schema writes.' >&2
  exit 1
fi
query scripts/sql/mission-christmas-2026-preflight.sql true "$tmp/pre.json"
jq -e 'length==1 and .[0].baseline==true' "$tmp/pre.json" >/dev/null || { echo 'Canonical preflight failed; no writes.' >&2; exit 1; }
if jq -e '.[0].fresh==true' "$tmp/pre.json" >/dev/null; then
  # Atomic transaction: no partial schema or new participant data.
  { echo 'begin;'; while read -r hash file; do cat "$file"; printf '\n'; done < scripts/sql/mission-christmas-2026-migrations.sha; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
  query "$tmp/transaction.sql" false "$tmp/write.json"
else
  echo 'Non-fresh database: no migration replay; verify full closed-series proof or fail closed.'
fi
query scripts/sql/mission-christmas-2026-postflight.sql true "$tmp/post.json"
jq -c '.[0]' "$tmp/post.json"
jq -e 'length==1 and (.[0] | all(.[]; .==true))' "$tmp/post.json" >/dev/null
echo "Christmas schema verified on $project: 17 private closed records, tenant-scoped guards, no public or participant data."
