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

migration='supabase/migrations/20261201214000_mission_christmas_2026_guest_registration.sql'
test "$(git hash-object "$migration")" = 'da7bd4de1a85c2ff04c2826eb0146db96747a402'
query scripts/sql/mission-christmas-2026-guest-preflight.sql true "$tmp/pre.json"
jq -c '.[0]' "$tmp/pre.json"
jq -e 'length==1 and .[0].baseline==true' "$tmp/pre.json" >/dev/null
if jq -e '.[0].fresh==true' "$tmp/pre.json" >/dev/null; then
 { echo 'begin;'; cat "$migration"; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
 query "$tmp/transaction.sql" false "$tmp/write.json"
else
 jq -e '.[0].installed==true' "$tmp/pre.json" >/dev/null || { echo 'Partial schema detected; no writes'; exit 1; }
fi
query scripts/sql/mission-christmas-2026-guest-postflight.sql true "$tmp/post.json"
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
 code="$(rpc mission_christmas_2026_public_catalog '{}')" || code=000
 if [ "$code" = 200 ] && jq -e '.ok==true and .guest_registration_ready==true and (.activities|type=="array")' "$tmp/rpc.json" >/dev/null; then ready=true; break; fi
 sleep 2
done
test "$ready" = true
# Negative probes only: no real or synthetic production booking.
code="$(rpc mission_christmas_2026_guest_apply '{"p_keys":["261225-christmas-open-table"],"p_name":"","p_email":"","p_phone":"","p_party_size":1,"p_role":"participant","p_note":"","p_consent":false}')"
test "$code" = 400
jq -e '.message=="PRIVACY_CONSENT_REQUIRED"' "$tmp/rpc.json" >/dev/null
code="$(rpc mission_christmas_2026_claim '{"p_receipt":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}')"
case "$code" in 401|403) ;; *) echo 'Anonymous claim denial not proven'; exit 1;; esac
echo 'Guest schema and anonymous boundary verified; no real registration submitted.'
