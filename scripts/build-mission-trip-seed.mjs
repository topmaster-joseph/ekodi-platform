#!/usr/bin/env node
// Embeds the reviewed 2027 Fukuoka seed (space/mission-trip-2027-fukuoka.data.js) into the migration.
// Run once when the seed changes; test/mission-trip-module.test.mjs proves the two stay identical.
import {readFileSync,writeFileSync} from 'node:fs';
import {MISSION_TRIP_2027_FUKUOKA} from '../space/mission-trip-2027-fukuoka.data.js';
const file=new URL('../supabase/migrations/20261213100000_mission_trip_module.sql',import.meta.url);
const sql=readFileSync(file,'utf8');
const json=JSON.stringify(MISSION_TRIP_2027_FUKUOKA);
if(json.includes('$seed$'))throw new Error('seed contains dollar-quote delimiter');
const next=sql.replace(/\$seed\$[\s\S]*?\$seed\$/,()=>'$seed$'+json+'$seed$');
if(next===sql&&!sql.includes(json))throw new Error('seed marker not found');
writeFileSync(file,next);
console.log(JSON.stringify({ok:true,bytes:json.length}));
