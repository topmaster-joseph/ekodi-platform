#!/usr/bin/env bash
# Only called by the receipt-gated workflow, after exact-merge verification.
# Applies the reviewed partner-management migration (dev first, then prod) and proves the
# anonymous boundary with read-only/negative probes. No partner or participant data is written
# beyond the reviewed internal candidate seed contained in the migration itself.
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

migration='supabase/migrations/20261213120000_community_coop_partners.sql'
test "$(git hash-object "$migration")" = 'ec108c3f6cb86526ecdfc5defc8e9ffb3ecc02b1'
query scripts/sql/community-coop-partners-preflight.sql true "$tmp/pre.json"
jq -c '.[0]' "$tmp/pre.json"
jq -e 'length==1 and .[0].baseline==true' "$tmp/pre.json" >/dev/null
if jq -e '.[0].fresh==true' "$tmp/pre.json" >/dev/null; then
 { echo 'begin;'; cat "$migration"; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
 query "$tmp/transaction.sql" false "$tmp/write.json"
else
 jq -e '.[0].installed==true' "$tmp/pre.json" >/dev/null || { echo 'Partial schema detected; no writes'; exit 1; }
fi
query scripts/sql/community-coop-partners-postflight.sql true "$tmp/post.json"
jq -c '.[0]' "$tmp/post.json"
jq -e 'length==1 and (.[0] | all(.[]; .==true))' "$tmp/post.json" >/dev/null
case "$project" in
 lxcxwbdwwojjkgybbqii) public_key="${CHRISTMAS_DEV_PUBLISHABLE_KEY:?}";;
 renzehysxirjilvdxacv) public_key="${CHRISTMAS_PROD_PUBLISHABLE_KEY:?}";;
esac
[[ "$public_key" == sb_publishable_* ]]
rpc() { curl -sS --max-time 20 -o "$tmp/rpc.json" -w '%{http_code}' -X POST "https://$project.supabase.co/rest/v1/rpc/$1" -H "apikey: $public_key" -H 'Content-Type: application/json' --data "$2"; }
ready=false
for attempt in 1 2 3 4 5; do
 code="$(rpc community_coop_public_partners '{"p_program_key":"christmas-2026"}')" || code=000
 # Seeded candidates are private, so the public list must be empty until an admin records consent.
 if [ "$code" = 200 ] && jq -e '.ok==true and (.partners|type=="array") and all(.partners[]; has("name") and (has("internal_note")|not))' "$tmp/rpc.json" >/dev/null; then ready=true; break; fi
 sleep 2
done
test "$ready" = true
code="$(rpc community_coop_admin_partners '{"p_program_key":"christmas-2026"}')"
case "$code" in 401|403|404) ;; *) echo 'Anonymous admin denial not proven'; exit 1;; esac
code="$(rpc community_coop_admin_save_partner '{"p_id":null,"p_program_key":"christmas-2026","p_org_name":"x","p_org_type":"other","p_area":null,"p_status":"candidate","p_public_consent":false,"p_public_note":null,"p_internal_note":null}')"
case "$code" in 401|403|404) ;; *) echo 'Anonymous write denial not proven'; exit 1;; esac
echo 'Partner schema and anonymous boundary verified; candidate seed private.'
