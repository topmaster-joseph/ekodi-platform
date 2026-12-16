import test from 'node:test';
import assert from 'node:assert/strict';
import { geocodeUrl, cadastreUrl, parseGeocode, parseCadastre, pnuMatchesLot, judgeParcel, patchFor, upsertSql, redactKey, geometryAreaSqm } from '../local-region-forest-cadastre.js';
import { parcelFromRow } from '../local-region-forest-parcels.js';

const square=[[126.43,34.91],[126.431,34.91],[126.431,34.911],[126.43,34.911],[126.43,34.91]];
const parcel={id:'dorim-san63-1',lot:'산63-1',areaSqm:10100};

test('VWorld URLs carry the parcel query and domain, and the key never leaks into logs',()=>{
  const g=new URL(geocodeUrl('SECRET','전남광주통합특별시 무안군 청계면 도림리 산63-1'));
  assert.equal(g.searchParams.get('type'),'parcel');assert.equal(g.searchParams.get('crs'),'epsg:4326');
  const c=new URL(cadastreUrl('SECRET',[126.43,34.91]));
  assert.equal(c.searchParams.get('data'),'LP_PA_CBND_BUBUN');assert.equal(c.searchParams.get('geomFilter'),'POINT(126.43 34.91)');
  assert.equal(c.searchParams.get('domain'),'https://ekodi.kr');
  assert.doesNotMatch(redactKey(c.toString(),'SECRET'),/SECRET/);
  assert.doesNotMatch(redactKey('Error at https://api.vworld.kr/req?key=OTHER&x=1',''),/OTHER/);
});

test('PNU must match 산 flag, main and sub number exactly',()=>{
  assert.equal(pnuMatchesLot('1284033023200630001','산63-1'),true);
  assert.equal(pnuMatchesLot('1284033023100630001','산63-1'),false);
  assert.equal(pnuMatchesLot('1284033023200630010','산63-1'),false);
  assert.equal(pnuMatchesLot('1284033023200600000','산60'),true);
  assert.equal(pnuMatchesLot('128403302320060000','산60'),false);
});

test('parsers tolerate VWorld error and not-found shapes',()=>{
  assert.equal(parseGeocode({response:{status:'NOT_FOUND'}}).ok,false);
  const g=parseGeocode({response:{status:'OK',result:{point:{x:'126.43',y:'34.91'}},refined:{text:'x',structure:{level4LC:'1284033023'}}}});
  assert.deepEqual([g.ok,g.point,g.legalDongCode],[true,[126.43,34.91],'1284033023']);
  assert.deepEqual(parseCadastre({response:{status:'NOT_FOUND'}}),{ok:true,features:[]});
  assert.equal(parseCadastre({response:{status:'ERROR',error:{text:'INVALID_KEY'}}}).ok,false);
  const c=parseCadastre({response:{status:'OK',result:{featureCollection:{features:[{properties:{pnu:'1284033023200630001',jibun:'산63-1 임'},geometry:{type:'MultiPolygon',coordinates:[[square]]}}]}}}});
  assert.equal(c.features[0].pnu,'1284033023200630001');
});

test('only an exact PNU match is applied; mismatches and ranges never are',()=>{
  const ok=judgeParcel(parcel,{ok:true,point:[126.4305,34.9105]},{ok:true,features:[{pnu:'1284033023200630007',geometry:{type:'Polygon',coordinates:[square]}},{pnu:'1284033023200630001',geometry:{type:'Polygon',coordinates:[square]}}]});
  assert.equal(ok.status,'matched');assert.equal(ok.pnu,'1284033023200630001');assert.equal(ok.legalDongCode,'1284033023');
  assert.ok(ok.areaSqm>9000&&ok.areaSqm<11000,String(ok.areaSqm));
  assert.equal(judgeParcel(parcel,{ok:true,point:[1,1]},{ok:true,features:[{pnu:'1284033023200630007',geometry:{type:'Polygon',coordinates:[square]}}]}).status,'mismatch');
  assert.equal(judgeParcel({id:'x',lot:'13-3 일대'},null,null).status,'skipped');
  assert.equal(judgeParcel(parcel,{ok:false,status:'NOT_FOUND'},null).status,'not_found');
  const warn=judgeParcel({...parcel,areaSqm:50983},{ok:true,point:[1,1]},{ok:true,features:[{pnu:'1284033023200630001',geometry:{type:'Polygon',coordinates:[square]}}]});
  assert.match(warn.areaWarning,/20%/);
});

test('upsert SQL merges with json_patch and the stored row renders as an official boundary',()=>{
  const verdict=judgeParcel(parcel,{ok:true,point:[1,1]},{ok:true,features:[{pnu:'1284033023200630001',geometry:{type:'Polygon',coordinates:[square]}}]});
  const patch=patchFor(verdict,'2026-12-08');
  const sql=upsertSql('local:cheonggye','forest',parcel,patch,'bot','2026-12-08T00:00:00Z');
  assert.match(sql,/json_patch\(local_region_forest_parcels\.data_json,excluded\.data_json\)/);
  assert.match(sql,/'public'/);
  const merged=parcelFromRow({parcel_id:'dorim-san63-1',lot:'산63-1',visibility:'public',data_json:JSON.stringify(patch)});
  assert.equal(merged.pnu,'1284033023200630001');assert.ok(merged.geometry);assert.equal(merged.boundarySource,'브이월드 연속지적도(LP_PA_CBND_BUBUN)');
  assert.equal(merged.areaSqm,50983,'notice area is kept; boundary area is separate');
  assert.equal(geometryAreaSqm({type:'Polygon',coordinates:[[[0,0],[1,1]]]}),null);
});

test('cadastre frame is an isolated, non-held route with a strict CSP and the key stays operator-only',async()=>{
  const { localRegionForestCadastreFrame, localRegionForestCadastreFrameScript, CADASTRE_FRAME_PATH, CADASTRE_FRAME_SCRIPT_PATH } = await import('../local-region-forest-cadastre-frame.js');
  const { isCheonggyeUnreleasedPublicPath } = await import('../region-publication-hold.js');
  const frame=localRegionForestCadastreFrame();
  const csp=frame.headers.get('content-security-policy');
  assert.match(csp,/default-src 'none'/);assert.match(csp,/script-src https:\/\/ekodi\.kr https:\/\/api\.vworld\.kr/);assert.match(csp,/frame-ancestors https:\/\/ekodi\.kr/);
  assert.doesNotMatch(csp,/unsafe-inline/);
  assert.doesNotMatch(await frame.text(),/<script>(?!<)/,'no inline script');
  const js=await localRegionForestCadastreFrameScript().text();
  assert.match(js,/event\.source!==window\.parent\|\|event\.origin!==PARENT_ORIGIN/);
  assert.match(js,/LP_PA_CBND_BUBUN/);
  for(const path of [CADASTRE_FRAME_PATH,CADASTRE_FRAME_SCRIPT_PATH])assert.equal(isCheonggyeUnreleasedPublicPath(path),false,path);
  const { localRegionForestPublicPage, localRegionForestAdminPage } = await import('../local-region-forest-page.js');
  const pub=await localRegionForestPublicPage({id:'local:cheonggye',siteSubject:'cheonggye'},['map']).text();
  assert.doesNotMatch(pub,/vworldKey/);
  const admin=await localRegionForestAdminPage({id:'local:cheonggye',siteSubject:'cheonggye'}).text();
  assert.match(admin,/data-forest-cadastre-sync/);
});

test('sanitizer accepts a new legal-dong code but refuses the abolished one',async()=>{
  const { sanitizeParcelInput } = await import('../local-region-forest-parcels.js');
  assert.equal(sanitizeParcelInput({legalDongCode:'1284033023'}).legalDongCode,'1284033023');
  assert.equal(sanitizeParcelInput({legalDongCode:'4684033023'}).legalDongCode,undefined);
  assert.equal(sanitizeParcelInput({legalDongCode:'12'}).legalDongCode,undefined);
});
