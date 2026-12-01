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
  jq -Rs --argjson ro "$read_only" '{query:.,read_only:$ro}' "$file" > "$tmp/request.json"
  code="$(curl -sS --max-time 75 -o "$result" -w '%{http_code}' -X POST "https://api.supabase.com/v1/projects/$project/database/query" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' --data-binary @"$tmp/request.json")"
  if [ "$code" != 201 ]; then echo "Schema query failed HTTP $code; no success claim; inspect read-only state before retry." >&2; return 1; fi
}
while read -r hash file; do
  test "$(git hash-object "$file")" = "$hash"
done < scripts/sql/mission-christmas-2026-migrations.sha
query scripts/sql/mission-christmas-2026-preflight.sql true "$tmp/pre.json"
jq -e 'length==1 and .[0].baseline==true' "$tmp/pre.json" >/dev/null
if jq -e '.[0].fresh==true' "$tmp/pre.json" >/dev/null; then
  # Atomic transaction: no partial schema or new participant data.
  { echo 'begin;'; while read -r hash file; do cat "$file"; printf '\n'; done < scripts/sql/mission-christmas-2026-migrations.sha; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
  query "$tmp/transaction.sql" false "$tmp/write.json"
else
  echo 'Non-fresh database: no migration replay; verify full closed-series proof or fail closed.'
fi
query scripts/sql/mission-christmas-2026-postflight.sql true "$tmp/post.json"
jq -e 'length==1 and (.[0] | all(.[]; .==true))' "$tmp/post.json" >/dev/null
echo "Christmas schema verified on $project: 17 private closed records, tenant-scoped guards, no public or participant data."
