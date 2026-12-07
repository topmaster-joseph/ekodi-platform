#!/usr/bin/env node
// 청계 국민의숲 후보지 — 브이월드 연속지적도 동기화
//   node scripts/forest-cadastre-sync.mjs                 # dry-run: 조회·판정만, 보고서 작성
//   node scripts/forest-cadastre-sync.mjs --sql out.sql   # 'matched' 필지만 D1 반영용 SQL 작성
//   node scripts/forest-cadastre-sync.mjs --self-test     # 네트워크 없이 판정 로직 점검
// 환경변수: VWORLD_API_KEY(필수, 출력하지 않음)
import { writeFileSync, mkdirSync } from 'node:fs';
import { SEED_PARCELS } from '../local-region-forest-parcels.js';
import { geocodeUrl, cadastreUrl, parseGeocode, parseCadastre, judgeParcel, patchFor, upsertSql, redactKey } from '../local-region-forest-cadastre.js';

const args=process.argv.slice(2);
const sqlPath=args.includes('--sql')?args[args.indexOf('--sql')+1]:null;
const reportPath='artifacts/forest-cadastre-report.json';
const REGION='local:cheonggye',PROJECT='forest',ACTOR='ekodi-cadastre-sync@ekodi.kr';

if(args.includes('--self-test')){
  const parcel={id:'dorim-san63-1',lot:'산63-1',areaSqm:100};
  const sq=[[126.43,34.91],[126.4301,34.91],[126.4301,34.9101],[126.43,34.9101],[126.43,34.91]];
  const ok=judgeParcel(parcel,{ok:true,point:[126.43005,34.91005]},{ok:true,features:[{pnu:'1284033023200630001',geometry:{type:'Polygon',coordinates:[sq]}}]});
  const wrong=judgeParcel(parcel,{ok:true,point:[1,1]},{ok:true,features:[{pnu:'1284033023200630002',geometry:{type:'Polygon',coordinates:[sq]}}]});
  if(ok.status!=='matched'||wrong.status!=='mismatch')throw new Error('self-test failed');
  if(redactKey('https://x?key=ABC&a=1','ABC').includes('ABC'))throw new Error('redaction failed');
  console.log('self-test ok');process.exit(0);
}

const key=String(process.env.VWORLD_API_KEY||'').trim();
if(!key){console.error('VWORLD_API_KEY is not set');process.exit(2)}

async function getJson(url){
  for(let attempt=1;attempt<=3;attempt++){
    try{
      const res=await fetch(url,{headers:{accept:'application/json','user-agent':'EKODI-Forest-Cadastre-Sync'}});
      const text=await res.text();
      if(!res.ok)throw new Error('HTTP '+res.status+' '+text.slice(0,160));
      return JSON.parse(text);
    }catch(error){
      if(attempt===3)throw new Error(redactKey(error?.message||String(error),key));
      await new Promise(r=>setTimeout(r,800*attempt));
    }
  }
}

const today=new Date().toISOString().slice(0,10);
const now=new Date().toISOString();
const results=[];const statements=[];
for(const parcel of SEED_PARCELS){
  const row={parcelId:parcel.id,lot:parcel.lot,noticeAreaSqm:parcel.areaSqm};
  try{
    let geocode=null;
    for(const address of [parcel.address,parcel.noticeAddress].filter(Boolean)){
      geocode=parseGeocode(await getJson(geocodeUrl(key,address)));
      if(geocode.ok){row.geocodedBy=address.startsWith('전남광주')?'new-address':'notice-address';break}
    }
    const cadastre=geocode?.ok?parseCadastre(await getJson(cadastreUrl(key,geocode.point))):null;
    const verdict=judgeParcel(parcel,geocode,cadastre);
    const {geometry,...summary}=verdict;
    Object.assign(row,summary,{geocoderLegalDongCode:geocode?.legalDongCode||null});
    if(verdict.status==='matched'){
      statements.push(upsertSql(REGION,PROJECT,parcel,patchFor(verdict,today),ACTOR,now));
    }
  }catch(error){
    row.status='error';row.reason=redactKey(error?.message||String(error),key).slice(0,240);
  }
  results.push(row);
  await new Promise(r=>setTimeout(r,250));
}

const counts=results.reduce((acc,r)=>{acc[r.status]=(acc[r.status]||0)+1;return acc},{});
const codes=[...new Set(results.map(r=>r.legalDongCode).filter(Boolean))];
const report={generatedAt:now,source:'브이월드 연속지적도(LP_PA_CBND_BUBUN)',total:results.length,counts,legalDongCodes:codes,results};
mkdirSync('artifacts',{recursive:true});
writeFileSync(reportPath,JSON.stringify(report,null,2));
if(sqlPath){
  if(statements.length){
    statements.push(`INSERT INTO local_region_project_events(event_key,region_id,project_id,record_id,event_type,actor_email,payload_json,event_at) VALUES('project:${REGION}:${PROJECT}:cadastre_synced:${Date.now()}','${REGION}','${PROJECT}',NULL,'cadastre_synced','${ACTOR}','${JSON.stringify({matched:statements.length,source:'LP_PA_CBND_BUBUN',on:today}).replace(/'/g,"''")}','${now}');`);
  }
  writeFileSync(sqlPath,statements.join('\n')+'\n');
}
console.log('[forest-cadastre] '+JSON.stringify({total:results.length,counts,legalDongCodes:codes}));
for(const r of results)console.log(`[forest-cadastre] ${r.lot}\t${r.status}\t${r.pnu||''}\t${r.areaSqm??''}/${r.noticeAreaSqm??''}\t${r.areaWarning||r.reason||''}`);
