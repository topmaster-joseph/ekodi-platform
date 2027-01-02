#!/usr/bin/env bash
# Only called by the receipt-gated workflow, after exact-merge verification.
# The migration is idempotent (create if not exists / create or replace); no member data is written here.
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
migrations=(supabase/migrations/20261206090000_church_member_registry.sql supabase/migrations/20261207010000_church_site_ai_auditor_role.sql supabase/migrations/20261208150000_church_ministry_area_roles.sql supabase/migrations/20261220010000_church_member_self_link.sql supabase/migrations/20270103030000_church_staff_manage.sql)
{ echo 'begin;'; cat "${migrations[@]}"; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
query "$tmp/transaction.sql" false "$tmp/write.json"
query scripts/sql/church-member-registry-postflight.sql true "$tmp/post.json"
jq -c '.[0].result' "$tmp/post.json"
jq -e 'length==1 and (.[0].result | all(.[]; .==true))' "$tmp/post.json" >/dev/null
echo 'Church member registry schema verified; no member rows written.'
