#!/usr/bin/env bash
# Only called by the receipt-gated workflow, after exact-merge verification.
# create or replace function only; no table or row is written.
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
    echo "Schema query failed HTTP $code; project=$project file=$(basename "$file"); no success claim." >&2
    return 1
  fi
}
{ echo 'begin;'; cat supabase/migrations/20261205140000_platform_admin_site_contexts.sql; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
query "$tmp/transaction.sql" false "$tmp/write.json"
query scripts/sql/platform-admin-site-contexts-postflight.sql true "$tmp/post.json"
jq -c '.[0].result' "$tmp/post.json"
jq -e 'length==1 and (.[0].result | all(.[]; .==true))' "$tmp/post.json" >/dev/null
echo 'Platform admin site contexts verified; no rows written.'
