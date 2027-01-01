#!/usr/bin/env node
// Embeds the reviewed 2027 Fukuoka seed (space/mission-trip-2027-fukuoka.data.js) into the module migration, its text repair and the live plan update.
// Run once when the seed changes; test/mission-trip-module.test.mjs proves the two stay identical.
import {readFileSync,writeFileSync} from 'node:fs';
import {MISSION_TRIP_2027_FUKUOKA} from '../space/mission-trip-2027-fukuoka.data.js';
const json=JSON.stringify(MISSION_TRIP_2027_FUKUOKA);
if(json.includes('$seed$'))throw new Error('seed contains dollar-quote delimiter');
for(const name of ['20261213100000_mission_trip_module.sql','20261213120000_mission_trip_seed_text_repair.sql','20261228030000_mission_trip_fukuoka_ferry_onsen.sql','20261230070000_mission_trip_fukuoka_dates_budget.sql','20261230090000_mission_trip_fukuoka_new_year_sea.sql','20261230100000_mission_trip_fukuoka_train_saver.sql','20261230110000_mission_trip_fukuoka_ferry_subsidy10.sql','20261230120000_mission_trip_fukuoka_dates_0117.sql','20270101030000_mission_trip_fukuoka_saver.sql','20270101050000_mission_trip_fukuoka_seven.sql']){
  const file=new URL('../supabase/migrations/'+name,import.meta.url);const sql=readFileSync(file,'utf8');
  const next=sql.replace(/\$seed\$[\s\S]*?\$seed\$/,()=>'$seed$'+json+'$seed$');
  if(next===sql&&!sql.includes(json))throw new Error('seed marker not found in '+name);
  writeFileSync(file,next);
}
console.log(JSON.stringify({ok:true,bytes:json.length}));
