#!/usr/bin/env bash
# MISSION-TRIP-MODULE-001 (#12047). Only called by the receipt-gated workflow, after exact-merge verification.
# Additive: new mission_trip_* tables/RPCs and the 2027 Fukuoka seed activity (insert-if-absent),
# plus the guarded seed text repair (revision 1 + U+FFFD only).
set -euo pipefail
project="$1"
case "$project" in lxcxwbdwwojjkgybbqii|renzehysxirjilvdxacv) ;; *) exit 1;; esac
: "${SUPABASE_ACCESS_TOKEN:?protected credential required}"
migration=supabase/migrations/20261213100000_mission_trip_module.sql
repair=supabase/migrations/20261213120000_mission_trip_seed_text_repair.sql
travel=supabase/migrations/20261213150000_ekodi_travel_cohosts.sql
orgcodes=supabase/migrations/20261213170000_ekodi_travel_org_codes.sql
applicants=supabase/migrations/20261225120000_activity_public_applicants.sql
guest=supabase/migrations/20261227130000_mission_trip_guest_apply.sql
ferry=supabase/migrations/20261228030000_mission_trip_fukuoka_ferry_onsen.sql
dates=supabase/migrations/20261230070000_mission_trip_fukuoka_dates_budget.sql
hostonly=supabase/migrations/20261230080000_mission_trip_fukuoka_mission_only.sql
newyear=supabase/migrations/20261230090000_mission_trip_fukuoka_new_year_sea.sql
train=supabase/migrations/20261230100000_mission_trip_fukuoka_train_saver.sql
ferrysub=supabase/migrations/20261230110000_mission_trip_fukuoka_ferry_subsidy10.sql
dates0117=supabase/migrations/20261230120000_mission_trip_fukuoka_dates_0117.sql
saver=supabase/migrations/20270101030000_mission_trip_fukuoka_saver.sql
seven=supabase/migrations/20270101050000_mission_trip_fukuoka_seven.sql
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
query() {
  local file="$1" read_only="$2" result="$3" code
  echo "Schema query: project=$project file=$(basename "$file") read_only=$read_only"
  # ASCII-only body (\uXXXX escapes): multibyte UTF-8 can never be split in transit.
  # The first release sent raw UTF-8 and four Korean characters arrived as U+FFFD.
  node -e 'const fs=require("fs");const [f,ro,out]=process.argv.slice(1);const body=JSON.stringify({query:fs.readFileSync(f,"utf8"),read_only:ro==="true"}).replace(/[\u007f-\uffff]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));fs.writeFileSync(out,body)' "$file" "$read_only" "$tmp/request.json"
  LC_ALL=C grep -q '[^ -~]' "$tmp/request.json" && { echo 'non-ASCII request body refused' >&2; return 1; }
  code="$(curl -sS --max-time 90 -o "$result" -w '%{http_code}' -X POST "https://api.supabase.com/v1/projects/$project/database/query" -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' --data-binary @"$tmp/request.json")"
  if [ "$code" != 201 ]; then
    echo "Schema query failed HTTP $code; project=$project file=$(basename "$file"); no success claim." >&2
    head -c 600 "$result" >&2 || true
    return 1
  fi
}
{ echo 'begin;'; cat "$migration"; cat "$repair"; cat "$travel"; cat "$orgcodes"; cat "$applicants"; cat "$guest"; cat "$ferry"; cat "$dates"; cat "$hostonly"; cat "$newyear"; cat "$train"; cat "$ferrysub"; cat "$dates0117"; cat "$saver"; cat "$seven"; echo "notify pgrst, 'reload schema';"; echo 'commit;'; } > "$tmp/transaction.sql"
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
