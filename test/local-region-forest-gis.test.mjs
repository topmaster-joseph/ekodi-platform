import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEED_PARCELS, OWNERSHIP_CLASSES, ownershipClass, evaluateParcel, normalizeWeights, buildPnu, pyeong,
  compareParcels, toCSV, LEGAL_DONG_CODE, toGeoJSON, sanitizeParcelInput, publicParcel, summarizeParcels, radiusStatus, validBoundary,
} from '../local-region-forest-parcels.js';
import { localRegionForestPublicPage, localRegionForestAdminPage } from '../local-region-forest-page.js';
import { isCheonggyeUnreleasedPublicApi, isCheonggyeUnreleasedPublicPath, CHEONGGYE_PUBLICATION_HOLD } from '../region-publication-hold.js';
import { loadForestParcels } from '../local-region-operations-control.js';
import { localRegionForestLeafletAsset, localRegionForestPublicScript } from '../local-region-forest-public.js';

const region={id:'local:cheonggye',siteSubject:'cheonggye',brand:'청계잇다'};
const square={type:'Polygon',coordinates:[[[126.43,34.91],[126.431,34.91],[126.431,34.911],[126.43,34.911],[126.43,34.91]]]};

test('ownership classes follow the requested colour scheme and cover all 11 classes',()=>{
  assert.equal(OWNERSHIP_CLASSES.length,11);
  assert.equal(ownershipClass('forest_service').color,'#d7263d');
  assert.equal(ownershipClass('moe_national').color,'#1f5fbf');
  assert.equal(ownershipClass('clan').color,'#2e8b3e');
  assert.equal(ownershipClass('individual').color,'#f07c18');
  assert.equal(ownershipClass('co_owned').color,'#7b3fb5');
  assert.equal(ownershipClass('nonsense').id,'unknown');
});

test('seed parcels carry notice values only and never fabricated boundaries or PNU',()=>{
  assert.equal(SEED_PARCELS.length,24);
  assert.equal(SEED_PARCELS.filter(p=>p.areaStatus==='notice').length,22);
  for(const p of SEED_PARCELS){assert.equal(p.geometry,null);assert.equal(p.pnu,null);assert.notEqual(p.ownershipStatus,'confirmed')}
  const s63=SEED_PARCELS.find(p=>p.lot==='산63-1');
  assert.equal(s63.areaSqm,50983);assert.equal(s63.schoolIncludedSqm,20411);assert.equal(s63.ownership,'moe_national');
  assert.equal(SEED_PARCELS.find(p=>p.lot==='산61-1').ownership,'co_owned');
  assert.equal(SEED_PARCELS.find(p=>p.lot==='산10-25').ownership,'unknown');
  const summary=summarizeParcels(SEED_PARCELS);
  assert.equal(summary.withBoundary,0);assert.equal(summary.priority,14);
  assert.equal(summary.byOwnership.find(o=>o.id==='clan').areaSqm,231214+115537+35504+99);
});

test('evaluation stays pending without evidence and rejects AI-confirmed scores',()=>{
  const weights=normalizeWeights({}).weights;
  assert.equal(evaluateParcel(SEED_PARCELS[0],weights).status,'pending');
  const full=Object.fromEntries(Object.keys(weights).map(k=>[k,{ratio:1,scoredBy:'site-admin@ekodi.kr',evidence:[{label:'현장조사 보고'}]}]));
  assert.deepEqual([evaluateParcel({scores:full},weights).status,evaluateParcel({scores:full},weights).total],['scored',100]);
  const ai={...full,land:{ratio:1,scoredBy:'ai:site-manager',evidence:[{label:'x'}]}};
  assert.equal(evaluateParcel({scores:ai},weights).status,'pending');
  const noEvidence={...full,safety:{ratio:1,scoredBy:'admin',evidence:[]}};
  assert.deepEqual(evaluateParcel({scores:noEvidence},weights).missing,['safety']);
  assert.equal(evaluateParcel({scores:full},{...weights,land:30}).status,'invalid_weights');
});

test('PNU, pyeong, radius and comparison helpers are conservative',()=>{
  assert.equal(buildPnu('4684000000','산63-1'),'4684000000200630001');
  assert.equal(buildPnu('4684000000','13-3'),'4684000000100130003');
  assert.equal(buildPnu(null,'산63-1'),null);
  assert.equal(buildPnu('4684033023','산63-1'),null,'abolished pre-2026-07-01 code must not build a PNU');
  assert.equal(pyeong(3305.785),1000);
  assert.equal(radiusStatus(SEED_PARCELS[0],[126.43,34.91],500),'unknown');
  assert.equal(radiusStatus({geometry:square},null,500),'unknown');
  assert.equal(radiusStatus({geometry:square},[126.4305,34.9105],500),'inside');
  const cmp=compareParcels(SEED_PARCELS,['dorim-san60','dorim-san63-1']);
  assert.equal(cmp.totalSqm,37801+50983);assert.equal(cmp.developableSqm,null);assert.equal(cmp.pilotFit,'unknown');
  assert.match(cmp.caution,/실제 조성 가능 면적이 아닙니다/);
});

test('exports mark unverified boundaries and keep private fields out',()=>{
  const csv=toCSV(SEED_PARCELS);
  assert.ok(csv.startsWith('﻿'));assert.match(csv,/경계 미확인/);assert.match(csv,/사용가능면적 아님/);
  const gj=toGeoJSON(SEED_PARCELS);
  assert.equal(gj.features.length,24);assert.ok(gj.features.every(f=>f.geometry===null));
  const pub=publicParcel({...SEED_PARCELS[0],ownerName:'홍길동',ownerContact:'010',estimatedCost:1});
  assert.equal(pub.ownerName,undefined);assert.equal(pub.ownerContact,undefined);assert.equal(pub.estimatedCost,undefined);
});

test('parcel input sanitizer rejects personal data, unsourced or malformed boundaries and bad PNU',()=>{
  const out=sanitizeParcelInput({ownerName:'홍길동',ownerContact:'010-0000-0000',pnu:'123',ownership:'bogus',areaSqm:'-5',geometry:square});
  assert.deepEqual(out,{});
  const ok=sanitizeParcelInput({pnu:'4684000000200630001',ownership:'moe_national',ownershipStatus:'confirmed',areaSqm:'50983',geometry:square,boundarySource:'브이월드 연속지적도'});
  assert.equal(ok.pnu,'4684000000200630001');assert.equal(ok.areaSqm,50983);assert.ok(validBoundary(ok.geometry));
  assert.equal(sanitizeParcelInput({geometry:{type:'Polygon',coordinates:[[[0,0],[1,1]]]},boundarySource:'x'}).geometry,undefined);
});

test('2026-12-28 owner decision: the forest project stays private while the rest of Cheonggye is public (2026-12-29)',()=>{
  assert.equal(CHEONGGYE_PUBLICATION_HOLD,false);
  for(const path of ['/cheonggye/forest','/cheonggye/forest/map','/cheonggye/forest/parcels','/cheonggye/local-region-forest-public.js'])assert.equal(isCheonggyeUnreleasedPublicPath(path),true,path);
  for(const path of ['/cheonggye/admin/forest','/cheonggye/local-region-forest-admin.js'])assert.equal(isCheonggyeUnreleasedPublicPath(path),false,path);
  for(const path of ['/cheonggye','/cheonggye/','/cheonggye/forestry','/cheonggye/market','/cgpass','/cheonggyepass/x'])assert.equal(isCheonggyeUnreleasedPublicPath(path),false,path);
  assert.equal(isCheonggyeUnreleasedPublicApi('/api/local-operations/cheonggye/projects/forest','GET'),true);
  assert.equal(isCheonggyeUnreleasedPublicApi('/api/local-operations/cheonggye/projects/forest/parcels','GET'),true);
  assert.equal(isCheonggyeUnreleasedPublicApi('/api/local-operations/cheonggye/projects/other','GET'),false);
  assert.equal(isCheonggyeUnreleasedPublicApi('/api/local-operations/cheonggye/projects/other/parcels','GET'),false);
  assert.equal(isCheonggyeUnreleasedPublicApi('/api/local-operations/cheonggye/modules/market','GET'),false);
});

test('forest page links to the current participation page, not a removed anchor',async()=>{
  const html=await localRegionForestPublicPage(region,['opinions']).text();
  assert.doesNotMatch(html,/href="\/cheonggye#proposal"/);
  assert.match(html,/href="\/cheonggye\/proposals"/);
});

test('parcel store falls back to code seed before migration and merges verified rows after',async()=>{
  const missing={DB:{prepare(){return{bind(){return{all:async()=>{throw new Error('D1_ERROR: no such table: local_region_forest_parcels')}}}}}}};
  const before=await loadForestParcels(missing,'local:cheonggye','forest');
  assert.equal(before.storage,'seed');assert.equal(before.parcels.length,24);
  const row={parcel_id:'dorim-san63-1',lot:'산63-1',visibility:'private',data_json:JSON.stringify({ownershipStatus:'confirmed',ownerName:'x'}),updated_by:'a',updated_at:'t'};
  const withRow={DB:{prepare(){return{bind(){return{all:async()=>({results:[row]})}}}}}};
  const pub=await loadForestParcels(withRow,'local:cheonggye','forest');
  assert.equal(pub.storage,'database');assert.equal(pub.parcels.length,23);
  assert.ok(pub.parcels.every(p=>p.ownerName===undefined));
  const admin=await loadForestParcels(withRow,'local:cheonggye','forest',{admin:true});
  assert.equal(admin.parcels.find(p=>p.id==='dorim-san63-1').ownershipStatus,'confirmed');
});

test('public page shows 14 tabs, only the selected panel, and a provisional project label',async()=>{
  const html=await localRegionForestPublicPage(region,['map']).text();
  assert.equal((html.match(/role="tab" /g)||[]).length,14);
  assert.match(html,/data-forest-tab-panel="map">/);
  assert.match(html,/data-forest-tab-panel="history" hidden>/);
  assert.match(html,/국민의숲\(가칭\)/);
  assert.match(html,/공식 경계 확보 0 \/ 24필지/);
  assert.match(html,/법적 경계측량을 대체하지 않습니다/);
  assert.match(html,/<link rel="canonical" href="https:\/\/ekodi\.kr\/cheonggye\/forest\/map">/);
  const data=JSON.parse(html.match(/id="forest-parcels-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.parcels.length,24);assert.ok(data.parcels.every(p=>p.geometry===null&&p.evaluation.status==='pending'));
  const home=await localRegionForestPublicPage(region,[]).text();
  assert.match(home,/data-forest-tab-panel="overview">/);
  assert.match(home,/data-forest-tab-panel="parcels" hidden>/);
});

test('admin page exposes 16 management tabs and parcel/weight forms without public review leakage',async()=>{
  const html=await localRegionForestAdminPage(region).text();
  assert.equal((html.match(/data-forest-admin-tab="/g)||[]).length,16);
  assert.match(html,/data-forest-parcel-form/);
  assert.match(html,/data-forest-weights-form/);
  assert.match(html,/data-forest-record-form/);
  assert.doesNotMatch(html,/data-forest-candidate-review/);
  assert.doesNotMatch(html,/name="ownerName"/);
});

test('map library is served same-origin so the platform CSP (script-src self) allows it',async()=>{
  const js=localRegionForestLeafletAsset('js');
  assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
  assert.match(await js.text(),/Leaflet 1\.9\.4/);
  const css=localRegionForestLeafletAsset('css');
  assert.match(css.headers.get('content-type'),/text\/css/);assert.match(await css.text(),/\.leaflet-container/);
  const client=await localRegionForestPublicScript().text();
  assert.match(client,/\/cheonggye\/local-region-forest-leaflet\.js/);
  assert.doesNotMatch(client,/cdnjs|unpkg|jsdelivr/);
  for(const path of ['/cheonggye/local-region-forest-leaflet.js','/cheonggye/local-region-forest-leaflet.css'])assert.equal(isCheonggyeUnreleasedPublicPath(path),true,path);
});

test('addresses follow the 2026-07-01 Jeonnam-Gwangju merger while keeping the notice-era form',()=>{
  const p=SEED_PARCELS.find(x=>x.lot==='산60');
  assert.equal(p.address,'전남광주통합특별시 무안군 청계면 도림리 산60');
  assert.equal(p.noticeAddress,'전라남도 무안군 청계면 도림리 산60');
  assert.equal(LEGAL_DONG_CODE.current,null);
  assert.equal(LEGAL_DONG_CODE.previous.status,'reference_only');
});

test('linked programs tab separates sourced facts from AI suggestions and links every claim',async()=>{
  const { LINKED_PROGRAMS, PROGRAMS_AS_OF } = await import('../local-region-forest-programs.js');
  assert.ok(LINKED_PROGRAMS.length>=8);
  assert.match(PROGRAMS_AS_OF,/^\d{4}-\d{2}-\d{2}$/);
  for(const p of LINKED_PROGRAMS){
    assert.ok(p.facts.length&&p.application&&p.nextStep,p.id);
    assert.ok(p.sources.length&&p.sources.every(s=>/^https:\/\//.test(s.url)&&['official','press','secondary'].includes(s.type)),p.id);
    assert.ok(['confirmed','unverified'].includes(p.status),p.id);
  }
  assert.ok(LINKED_PROGRAMS.some(p=>p.id==='forest-education-experts'&&/숲해설가/.test(p.name)));
  const html=await localRegionForestPublicPage(region,['programs']).text();
  assert.match(html,/data-forest-tab-panel="programs">/);
  assert.match(html,/에코디 AI 제안/);
  assert.match(html,/조사 기준일 \d{4}-\d{2}-\d{2}/);
  assert.match(html,/<link rel="canonical" href="https:\/\/ekodi\.kr\/cheonggye\/forest\/programs">/);
});
