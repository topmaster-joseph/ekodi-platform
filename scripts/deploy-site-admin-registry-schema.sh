#!/usr/bin/env bash
# SITE-ADMIN-REGISTRY-002. Only called by the receipt-gated workflow, after exact-merge verification.
# Writes: tenants.settings.operating_model for guro/mnubiz (blank only), a volunteer roster tenant,
# and tenant_admin mirrors of existing volunteer service admins. Owner approved 2026-12-13.
set -euo pipefail
project="$1"
case "$project" in lxcxwbdwwojjkgybbqii|renzehysxirjilvdxacv) ;; *) exit 1;; esac
: "${SUPABASE_ACCESS_TOKEN:?protected credential required}"
# SITE-ADMIN-REGISTRY-003 (owner rule 2026-12-25): default super admins on every site, applied after -002.
migrations=(supabase/migrations/20261212233000_site_admin_registry_service_sites.sql supabase/migrations/20261225030000_default_super_admins_every_site.sql supabase/migrations/20261231080000_site_ai_auditor_role.sql supabase/migrations/20261231140000_common_site_admin_tenants.sql)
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
{ echo 'begin;'; for m in "${migrations[@]}"; do cat "$m"; echo; done; echo 'commit;'; } > "$tmp/transaction.sql"
if [ "$project" = renzehysxirjilvdxacv ]; then
  query "$tmp/transaction.sql" false "$tmp/write.json"
  query scripts/sql/site-admin-registry-postflight.sql true "$tmp/post.json"
  jq -c '.[0].result' "$tmp/post.json"
  jq -e 'length==1 and (.[0].result | all(.[]; .==true))' "$tmp/post.json" >/dev/null
  echo 'Site admin registry verified on production.'
else
  # Development has no guro/mnubiz/volunteer data: prove the transaction is valid, then roll it back.
  { echo 'begin;'; for m in "${migrations[@]}"; do cat "$m"; echo; done; echo 'rollback;'; } > "$tmp/dryrun.sql"
  query "$tmp/dryrun.sql" false "$tmp/dry.json"
  echo 'Development dry run (rolled back) succeeded.'
fi
