// EKODI-owned browser proof for public /print only: no sign-in, POST, or vendor handoff.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {runTask} from './ekodi-background-browser-worker.mjs';
import {classifyMutationSecurityBlock} from './education-native-security-observations.mjs';

const root=path.resolve('artifacts/print-native-production');
const approvedProfiles=Object.freeze(['compact-mobile','mobile-portrait','tablet','desktop']);
export function examinePrintNativeReceipt(report,profile){
  assert.equal(report.ok,true,'Native task failed '+profile);
  assert.equal(report.mode,'ekodi-owned-background-browser');
  assert.equal(report.canonicalOrigin,'https://ekodi.kr');
  assert.equal(report.allowMutation,false);
  assert.equal(report.activeUserProfileReused,false);
  assert.equal(report.hostInputInjection,false);
  assert.ok(report.finalUrl.startsWith('https://ekodi.kr/print/cards/'),'Card product destination must stay canonical');
  assert.deepEqual(report.pageErrors,[],'Print JavaScript browser errors '+profile);
  // A strict first-party CSP intentionally blocks Cloudflare Insights' injected
  // third-party beacon and its inline bootstrap. Neither is a Print application
  // asset. Do not mistake those successful security denials for a broken editor.
  // Any blocked first-party Print script/style or unexpected third-party script
  // remains a hard FAIL, as do actual JS page errors and missing SVGs.
  const printCspErrors=report.consoleErrors.filter(message=>{
    const line=String(message||'');
    if(/\/print\/studio\.(?:css|js)/i.test(line))return true;
    if(/script-src 'none'|style-src 'unsafe-inline'/i.test(line))return true;
    if(/static\.cloudflareinsights\.com\/beacon\.min\.js/i.test(line)
      && /Refused to load (?:the )?script/i.test(line)
      && /script-src 'self'/i.test(line))return false;
    if(/^Refused to execute inline script because it violates/i.test(line)
      && /script-src 'self'/i.test(line))return false;
    return /Refused to load (?:the )?(?:stylesheet|script)/i.test(line);
  });
  assert.deepEqual(printCspErrors,[],'Browser blocked Print JS/CSS '+profile);
  const printRequestFailures=report.requestFailures.filter(row=>/^https:\/\/ekodi\.kr\/print\/studio\.(?:css|js)/.test(row.url));
  assert.deepEqual(printRequestFailures,[],'Missing Print JS/CSS '+profile);
  const otherMutations=report.blockedMutations.filter(row=>classifyMutationSecurityBlock(row.method,row.url)===null);
  assert.deepEqual(otherMutations,[],'Unexpected blocked mutation '+profile);
  const snaps=report.results.filter(r=>r.type==='snapshot');
  assert.equal(snaps.length,3,'Require root, flyer, card snapshots');
  for(const snap of snaps)assert.equal(snap.horizontalOverflow,false,'Horizontal overflow '+profile+' '+snap.url);
  assert.match(snaps[0].bodyText,/온라인 시안 작업/);
  assert.match(snaps[1].url,/\/print\/flyers\/$/);
  assert.match(snaps[2].url,/\/print\/cards\/$/);
  assert.ok(report.screenshots.length>=3,'Visual proof screens missing '+profile);
  return {profile,finalUrl:report.finalUrl,screenshots:report.screenshots.map(s=>s.file),javascriptReady:true,blockingErrors:0,overflow:false};
}
export async function verifyPrintNative({run=runTask,artifactRoot=root,profiles=approvedProfiles}={}){
  const receipts=[];
  for(const profile of profiles){
    const task={
      taskId:'print-native-'+profile,
      path:'/print/',
      deviceProfile:profile,
      allowMutation:false,
      timeoutMs:120000,
      actions:[
        {type:'waitFor',selector:'#previewSvg svg',timeoutMs:15000},
        {type:'fill',selector:'#headline',value:'EKODI 인쇄 시안 실증'},
        {type:'snapshot'},
        {type:'screenshot',name:'print-home-'+profile,fullPage:true},
        {type:'click',selector:'a[data-product="flyers"]'},
        {type:'waitFor',selector:'#previewSvg svg',timeoutMs:15000},
        {type:'snapshot'},
        {type:'screenshot',name:'print-flyers-'+profile,fullPage:true},
        {type:'click',selector:'a[data-product="cards"]'},
        {type:'waitFor',selector:'#cardHandoff:not([hidden])',timeoutMs:15000},
        {type:'snapshot'},
        {type:'screenshot',name:'print-cards-'+profile,fullPage:true}
      ]
    };
    let result;
    try{
      result=await run(task,{artifactRoot});
    }catch(error){
      // Always capture the browser's page/console/asset failure evidence before
      // returning a FAIL: waiting for a missing SVG used to erase all diagnostics.
      try{
        const diag=await run({
          taskId:'print-diagnostic-'+profile,
          path:'/print/',deviceProfile:profile,allowMutation:false,timeoutMs:45000,
          actions:[{type:'snapshot'},{type:'screenshot',name:'print-diagnostic-'+profile,fullPage:true}]
        },{artifactRoot});
        const summary={
          profile,
          error:String(error?.message||error).slice(0,250),
          pageErrors:diag.pageErrors?.slice(0,10),
          consoleErrors:diag.consoleErrors?.slice(0,20),
          requestFailures:diag.requestFailures?.slice(0,12),
          httpErrorResponses:diag.httpErrorResponses?.slice(0,12),
          document:diag.results?.find(row=>row.type==='snapshot')&&{
            url:diag.results.find(row=>row.type==='snapshot').url,
            title:diag.results.find(row=>row.type==='snapshot').title,
            bodyText:diag.results.find(row=>row.type==='snapshot').bodyText?.slice(0,250),
            horizontalOverflow:diag.results.find(row=>row.type==='snapshot').horizontalOverflow
          },
          screenshots:diag.screenshots?.map(s=>s.file)
        };
        console.error('EKODI_PRINT_NATIVE_DIAGNOSTIC='+JSON.stringify(summary).slice(0,8000));
      }catch(diagError){
        console.error('EKODI_PRINT_NATIVE_DIAGNOSTIC_FAILED='+String(diagError?.message||diagError).slice(0,300));
      }
      throw error;
    }
    const proof=examinePrintNativeReceipt(result,profile);
    console.log('EKODI_PRINT_NATIVE_PROFILE='+JSON.stringify(proof));
    receipts.push(proof);
  }
  await fs.mkdir(artifactRoot,{recursive:true});
  const evidence={ok:true,provider:'ekodi-owned-background-browser',site:'https://ekodi.kr/print/',profiles:receipts};
  await fs.writeFile(path.join(artifactRoot,'print-native-production.json'),JSON.stringify(evidence,null,2));
  return evidence;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
  verifyPrintNative().catch(e=>{console.error(e.message);process.exitCode=1;});
}
