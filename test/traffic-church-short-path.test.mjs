import test from 'node:test';import assert from 'node:assert/strict';
import {trafficSiteIdForVisit} from '../traffic-intelligence.js';
test('church short address counts as the church site (footer visit stats on /church pages)',()=>{
 for(const p of ['church','church/christmas','church/my','ekodichurch','ekodi-church'])assert.equal(trafficSiteIdForVisit('ekodi.kr',p,''),'church',p);
 assert.notEqual(trafficSiteIdForVisit('ekodi.kr','churchx',''),'church');
});
