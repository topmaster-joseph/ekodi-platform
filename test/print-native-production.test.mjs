import test from 'node:test';
import assert from 'node:assert/strict';
import {examinePrintNativeReceipt} from '../scripts/verify-print-native-production.mjs';
const sample=()=>{
  const pages=['https://ekodi.kr/print/','https://ekodi.kr/print/flyers/','https://ekodi.kr/print/cards/'];
  return {
    ok:true,mode:'ekodi-owned-background-browser',canonicalOrigin:'https://ekodi.kr',
    allowMutation:false,activeUserProfileReused:false,hostInputInjection:false,
    finalUrl:pages[2],
    pageErrors:[],consoleErrors:[],requestFailures:[],blockedMutations:[],
    results:pages.map((url,index)=>({type:'snapshot',url,bodyText:index===0?'온라인 시안 작업':'명함 전단지',horizontalOverflow:false})),
    screenshots:[{file:'home.png'},{file:'flyers.png'},{file:'cards.png'}]
  };
};
test('EKODI Print native receipt validates three visible pages and safely captured screenshots',()=>{
  const r=examinePrintNativeReceipt(sample(),'mobile-portrait');
  assert.equal(r.javascriptReady,true);assert.equal(r.screenshots.length,3);
});
test('CSP and responsive regressions cannot pass first-party browser proof',()=>{
  const errorCases=[
    r=>{r.consoleErrors=['Refused to load the stylesheet https://ekodi.kr/print/studio.css due to CSP'];},
    r=>{r.consoleErrors=["Refused to load the script 'https://ekodi.kr/print/studio.js'"];},
    r=>{r.requestFailures=[{url:'https://ekodi.kr/print/studio.js',failure:'net::ERR_BLOCKED_BY_CSP'}];},
    r=>{r.results[0].horizontalOverflow=true;},
    r=>{r.results.pop();},
    r=>{r.pageErrors=[{message:'editor startup failed'}];},
    r=>{r.finalUrl='https://ekodi.kr/';},
    r=>{r.allowMutation=true;},
  ];
  for(const change of errorCases){
    const report=sample();change(report);
    assert.throws(()=>examinePrintNativeReceipt(report,'desktop'));
  }
});


test('Strict CSP may block injected Cloudflare Insights while first-party Print editor remains healthy',()=>{
  const report=sample();
  report.consoleErrors=[
    "Refused to load the script 'https://static.cloudflareinsights.com/beacon.min.js/example' because it violates the following Content Security Policy directive: \"script-src 'self'\".",
    "Refused to execute inline script because it violates the following Content Security Policy directive: \"script-src 'self'\"."
  ];
  report.requestFailures=[{url:'https://static.cloudflareinsights.com/beacon.min.js/example',failure:'csp'}];
  assert.equal(examinePrintNativeReceipt(report,'desktop').javascriptReady,true);
  for(const message of [
    "Refused to load the script 'https://ekodi.kr/print/studio.js' because it violates Content Security Policy",
    "Refused to load the stylesheet 'https://ekodi.kr/print/studio.css' because it violates Content Security Policy",
    "Refused to load the script 'https://unexpected.example/test.js' because it violates Content Security Policy",
    "Refused to load the script 'https://ekodi.kr/print/studio.js' because script-src 'none'"
  ]){
    const unsafe=sample();unsafe.consoleErrors=[message];
    assert.throws(()=>examinePrintNativeReceipt(unsafe,'desktop'));
  }
});
