import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

const html=readFileSync(new URL('../management/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../management/styles.css',import.meta.url),'utf8');
const app=readFileSync(new URL('../management/app.js',import.meta.url),'utf8');
const store={id:'store-one',slug:'bbqcg',name:'권한 확인된 매장',kind:'store',role:'store_owner',status:'active'};
const tenant={id:'org-one',slug:'cgma',name:'권한 확인된 상인회',kind:'tenant',role:'tenant_admin',status:'active'};
const blocked={id:'org-blocked',slug:'blocked',name:'비활성 공간',kind:'tenant',role:'member',status:'disabled'};
const goodSummary={dataPolicy:'verified-read-only',
  workspace:{id:'store-one',slug:'bbqcg',kind:'store'},
  summary:{canonicalMenuCount:0,platformListingCount:0,connectedChannelCount:0,orderEnabled:false}};
function element(){
  return {children:[],dataset:{},attributes:{},handlers:{},textContent:'',value:'',hidden:false,disabled:false,
    isConnected:true,className:'',href:'',
    setAttribute(k,v){this.attributes[k]=v},
    addEventListener(k,f){this.handlers[k]=f},
    replaceChildren(...v){this.children=v;this.textContent=''},
    append(...v){this.children.push(...v)},
    focus(){},select(){}
  };
}
function fakeStorage(initial={}){
  const store=new Map(Object.entries(initial));
  return{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
}
function page({guest=false,spaces=[store,tenant,blocked],responses=[],summary=goodSummary,deferred=null,siteAiResponse=null,siteAiDeferred=null}={}){
  const els=new Map(),calls=[];let spaceIndex=0,summaryIndex=0;
  const get=id=>{if(!els.has(id))els.set(id,element());return els.get(id)};
  const user=guest?{}:{'ekodi-management-session':JSON.stringify({
    accessToken:'fixture-only-token',refreshToken:'fixture-only-refresh',
    expiresAt:Math.floor(Date.now()/1000)+3600,user:{id:'fixture-member',email:'member@example.invalid'}
  })};
  const sessionStorage=fakeStorage(user);
  const document={body:{dataset:{}},getElementById:get,createElement:element,
    querySelector:()=>null,querySelectorAll:()=>[]};
  const fetch=async(path,options={})=>{
    calls.push({path,options});
    if(path==='/api/catalog')return {ok:true,json:async()=>({modules:[]})};
    if(path==='/api/spaces'){
      const current=responses[spaceIndex++]??spaces;
      if(current==='error')return {ok:false,status:503,json:async()=>({error:'offline'})};
      return {ok:true,status:200,json:async()=>({spaces:current,scope:'authenticated-member-only'})};
    }
    if(path.startsWith('/api/site-ai/status?site=')){
      if(siteAiDeferred)return siteAiDeferred.promise;
      if(siteAiResponse==='login')return {ok:false,status:401,json:async()=>({ok:false})};
      if(siteAiResponse==='forbidden')return {ok:false,status:403,json:async()=>({ok:false})};
      if(siteAiResponse==='error')return {ok:false,status:503,json:async()=>({ok:false})};
      return {ok:true,status:200,json:async()=>(siteAiResponse??{
        ok:true,policyId:'EKODI-SITE-AI-DESK-001',
        siteKey:decodeURIComponent(path.slice(path.indexOf('=')+1)),
        enabled:true,proposals:[{status:'proposed'},{status:'applied'},{status:'central_approved'}],
        changeRequests:[{id:'r1',siteKey:'fixture-site'}]
      })};
    }
    if(path==='/api/store-summary?slug=bbqcg'){
      summaryIndex++;
      if(deferred)return deferred.promise;
      if(summary==='error')return {ok:false,status:503,json:async()=>({error:'offline'})};
      return {ok:true,status:200,json:async()=>summary};
    }
    throw Error('unexpected API access: '+path);
  };
  const location={href:'https://ekodi.kr/management/',pathname:'/management/',search:'',hash:'',assign(){}};
  const ctx=createContext({window:{EKODI_MANAGEMENT_CONFIG:{}},document,location,
    history:{replaceState(){}},sessionStorage,localStorage:fakeStorage(),
    fetch,URL,URLSearchParams,Date,console:{error(){}}});
  runInContext(app,ctx);
  return {get,ctx,calls,sessionStorage,flush:()=>new Promise(r=>setImmediate(r)),
    summaryCalls:()=>summaryIndex};
}
function selectSpace(p,index=0){
  const button=p.get('verifiedSpacesList').children[index].children.find(n=>n.className==='space-select');
  assert.ok(button,'a verified active workspace should be selectable');
  button.handlers.click();
}
function reportText(p){
  return p.get('siteDiagnosisEvidence').children.map(c=>c.children.map(x=>x.textContent).join('|')).join('\n');
}
function actionText(p){
  const box=p.get('siteDiagnosisActions').children;
  return JSON.stringify(box.map(x=>x.children));
}
test('diagnosis is a separate evidence-first workbench section, not a fabricated health score',()=>{
  assert.match(html,/id="siteDiagnosis"[^>]+aria-labelledby="siteDiagnosisTitle"/);
  assert.match(html,/id="siteDiagnosisWorkspace"/);
  assert.match(html,/id="siteDiagnosisEvidence"/);
  assert.match(html,/id="siteDiagnosisDraft"[^>]+readonly/);
  assert.match(css,/\.site-diagnosis-evidence\{display:grid/);
  assert.match(css,/@media\(max-width:520px\)/);
  assert.equal((html.match(/role="tab" aria-controls="(memberSpacePanel|memberAiPanel|growthManagement|chiefCard)"/g)||[]).length,4);
});
test('guest never learns tenant membership, performs private fetch, or gets diagnosis buttons',async()=>{
  const p=page({guest:true});await p.flush();
  assert.equal(p.get('memberApp').hidden,true);
  assert.equal(p.calls.filter(c=>c.path==='/api/spaces').length,0);
  assert.equal(p.get('siteDiagnosisRun').disabled,false,'mock defaults are not initial HTML attributes');
  assert.match(html,/id="siteDiagnosisRun" disabled/);
  assert.equal(p.calls.filter(c=>c.path.includes('store-summary')).length,0);
});
test('only server-verified active workspaces can be selected and all unknown areas stay unknown',async()=>{
  const p=page();await p.flush();
  const selector=p.get('siteDiagnosisWorkspace');
  assert.equal(selector.children.length,3,'placeholder and two active sites only');
  assert.equal(p.get('siteDiagnosisRun').disabled,true);
  selectSpace(p,1);
  assert.equal(p.get('siteDiagnosisRun').disabled,true,'organization has no store aggregate adapter');
  assert.equal(p.get('siteDiagnosisPlan').disabled,false);
  assert.equal(p.get('siteDiagnosisEvidence').children.length,5);
  assert.equal(p.get('siteDiagnosisEvidence').children.filter(c=>c.dataset.evidence==='verified').length,1);
  assert.match(p.get('siteDiagnosisStatus').textContent,/1\/5개 영역/);
  assert.match(reportText(p),/검색·홍보/);
  assert.match(reportText(p),/자료 미확인/);
  assert.equal(p.calls.filter(c=>c.path.includes('store-summary')).length,0);
});
test('source-confirmed zero readiness indicators generate P1 checks but never invented finance or SEO counts',async()=>{
  const p=page();await p.flush();selectSpace(p,0);
  const initial=reportText(p);
  assert.match(initial,/운영·성과 원본.*자료 미확인/s);
  const promise=p.get('siteDiagnosisRun').handlers.click();await promise;
  assert.equal(p.summaryCalls(),1);
  assert.equal(p.get('siteDiagnosisEvidence').children.filter(c=>c.dataset.evidence==='verified').length,2);
  assert.match(reportText(p),/메뉴 0개/);
  const tasks=actionText(p);
  assert.match(tasks,/P1 · 공식 매장 운영자료 점검/);
  assert.match(tasks,/메뉴 원본이 0개/);
  assert.doesNotMatch(tasks,/매출 0원|손실 확정|광고 전환율 [0-9]/);
  assert.equal(p.get('siteDiagnosisStatus').textContent.includes('2/5개 영역'),true);
  assert.equal(p.calls.filter(c=>c.options.method==='POST').length,0);
});
test('mismatched and unavailable source never becomes verified or hides lack of data',async()=>{
  for(const summary of [
    {...goodSummary,workspace:{id:'another',slug:'bbqcg',kind:'store'}},
    {...goodSummary,summary:{...goodSummary.summary,canonicalMenuCount:'0'}},
    'error'
  ]){
    const p=page({summary});await p.flush();selectSpace(p,0);
    await p.get('siteDiagnosisRun').handlers.click();
    assert.match(p.get('siteDiagnosisStatus').textContent,/미연결로 유지/);
    assert.equal(p.get('siteDiagnosisEvidence').children.filter(x=>x.dataset.evidence==='verified').length,1);
    assert.doesNotMatch(reportText(p),/메뉴 0개/);
  }
});
test('switching site or revoking role cannot show a late store response from prior identity',async()=>{
  let resolve;
  const deferred={promise:new Promise(r=>{resolve=r})};
  const p=page({deferred,responses:[[store,tenant],[{...store,role:'store_staff'},tenant]]});
  await p.flush();selectSpace(p,0);
  const loading=p.get('siteDiagnosisRun').handlers.click();
  assert.match(p.get('siteDiagnosisStatus').textContent,/확인 중/);
  await p.get('refreshSpaces').handlers.click();
  assert.equal(p.get('siteDiagnosisEvidence').children.length,0);
  resolve({ok:true,status:200,json:async()=>goodSummary});
  await loading;
  assert.equal(p.get('siteDiagnosisRun').disabled,true,'role-changed workspace must require fresh selection');
  assert.equal(p.get('siteDiagnosisEvidence').children.length,0);
  assert.equal(p.get('siteDiagnosisDraftWrap').hidden,true);
  assert.equal(p.get('siteDiagnosisDraft').value,'');
});
test('review draft includes site scope, source limits and approval gate; never posts or saves',async()=>{
  const p=page();await p.flush();selectSpace(p,0);
  p.get('siteDiagnosisPlan').handlers.click();
  const text=p.get('siteDiagnosisDraft').value;
  assert.equal(p.get('siteDiagnosisDraftWrap').hidden,false);
  assert.match(text,/권한 확인된 매장/);
  assert.match(text,/https:\/\/ekodi.kr\/bbqcg/);
  assert.match(text,/1\/5 \(성과·건강점수 아님\)/);
  assert.match(text,/원본 미연결/);
  assert.match(text,/수정 → 회귀 테스트 → 보호 병합 → 스테이징 → 운영 배포 → 재진단/);
  assert.match(text,/자동 저장·전송·게시·결제·배포되지 않음/);
  assert.equal(p.calls.filter(c=>c.options.method==='POST').length,0);
  runInContext('logout()',p.ctx);
  assert.equal(p.get('siteDiagnosisDraftWrap').hidden,true);
  assert.equal(p.get('siteDiagnosisDraft').value,'');
});

test('site AI collaboration is separately authorized, read-only, and does not assert live agent status',async()=>{
  const p=page();await p.flush();selectSpace(p,0);
  assert.equal(p.get('siteAiCollaborationCheck').disabled,false);
  assert.equal(p.calls.filter(c=>c.path.includes('/api/site-ai/status')).length,0,
    'never invoke personal AI or read Site AI without a user action');
  await p.get('siteAiCollaborationCheck').handlers.click();
  const calls=p.calls.filter(c=>c.path.startsWith('/api/site-ai/status'));
  assert.equal(calls.length,1);
  assert.equal(calls[0].path,'/api/site-ai/status?site=bbqcg');
  assert.equal(calls[0].options.method,'GET');
  assert.equal(calls[0].options.credentials,'same-origin');
  assert.equal(calls[0].options.headers.authorization,'Bearer fixture-only-token');
  assert.match(p.get('siteAiCollaborationStatus').textContent,/데스크 권한 확인됨/);
  assert.match(p.get('siteAiCollaborationStatus').textContent,/실제 AI 실행·가동 상태는 별도 검증 필요/);
  assert.equal(p.get('siteAiCollaborationSummary').children.length,4);
  assert.equal(p.get('siteAiCollaborationOpen').href,'https://ekodi.kr/bbqcg/admin/services');
  assert.equal(p.calls.filter(c=>c.options.method==='POST').length,0);
  p.get('siteDiagnosisPlan').handlers.click();
  assert.match(p.get('siteDiagnosisDraft').value,/사이트관리AI 협업 확인/);
  assert.match(p.get('siteDiagnosisDraft').value,/중앙 변경 요청 메타데이터: 1건/);
  assert.match(p.get('siteDiagnosisDraft').value,/실행\/가동: 별도 서명된 증거 없음/);
  assert.match(p.get('siteDiagnosisDraft').value,/자동 전송하지 않음/);
});
test('guest cannot probe Site AI or see cross-workspace native admin navigation',async()=>{
  const p=page({guest:true});await p.flush();
  // Lightweight VM doubles do not parse initial HTML disabled/hidden attributes.
  // Assert both literal markup and the actual guest UI state when rerendered.
  runInContext('renderSiteAiCollaboration()',p.ctx);
  assert.equal(p.get('siteAiCollaborationCheck').disabled,true);
  assert.equal(p.get('siteAiCollaborationOpen').hidden,true);
  await p.get('siteAiCollaborationCheck').handlers.click();
  assert.equal(p.calls.filter(c=>c.path.includes('/api/site-ai/')).length,0);
  assert.match(html,/id="siteAiCollaborationCheck"[^>]+disabled/);
});
test('site AI denial does not become management session revocation or forged agent evidence',async()=>{
  for(const [mock,phrase] of [['login',/사이트AI 인증/],['forbidden',/사이트AI의 관리자 권한/],['error',/확인하지 못했습니다/]]){
    const p=page({siteAiResponse:mock});await p.flush();selectSpace(p,0);
    await p.get('siteAiCollaborationCheck').handlers.click();
    assert.match(p.get('siteAiCollaborationStatus').textContent,phrase);
    assert.equal(p.get('memberApp').hidden,false);
    assert.equal(p.get('siteAiCollaborationSummary').children.length,0);
    assert.equal(p.get('siteAiCollaborationCheck').disabled,false);
  }
});
test('forged site AI scope and contract cannot count as verified collaboration',async()=>{
  for(const tamper of [
    {ok:true,policyId:'EKODI-SITE-AI-DESK-001',siteKey:'another-site',enabled:true,proposals:[],changeRequests:[]},
    {ok:true,policyId:'unsafe',siteKey:'bbqcg',enabled:true,proposals:[],changeRequests:[]},
    {ok:true,policyId:'EKODI-SITE-AI-DESK-001',siteKey:'bbqcg',enabled:'true',proposals:[],changeRequests:[]}
  ]){
    const p=page({siteAiResponse:tamper});await p.flush();selectSpace(p,0);
    await p.get('siteAiCollaborationCheck').handlers.click();
    assert.match(p.get('siteAiCollaborationStatus').textContent,/확인하지 못했습니다/);
    assert.equal(p.get('siteAiCollaborationSummary').children.length,0);
  }
});
test('site AI response is not rendered with arbitrary proposal content',async()=>{
  const p=page({siteAiResponse:{ok:true,policyId:'EKODI-SITE-AI-DESK-001',
    siteKey:'bbqcg',enabled:false,proposals:[{status:'proposed',summary:'<img src=x onerror=alert(1)>'}],
    changeRequests:[{id:'task-1',summary:'private customer email@example.invalid'}]}});
  await p.flush();selectSpace(p,0);
  await p.get('siteAiCollaborationCheck').handlers.click();
  const summary=p.get('siteAiCollaborationSummary').children.flatMap(row=>row.children.map(z=>z.textContent)).join(' ');
  assert.match(summary,/관리 데스크 일시정지/);
  assert.doesNotMatch(summary,/onerror|email@example.invalid|task-1/);
});
test('pending Site AI check loses scope on member role downgrade and never resurrects another tenant',async()=>{
  let resolve;
  const deferred={promise:new Promise(r=>{resolve=r})};
  const p=page({siteAiDeferred:deferred,responses:[[store,tenant],[{...store,role:'store_staff'},tenant]]});
  await p.flush();selectSpace(p,0);
  const pending=p.get('siteAiCollaborationCheck').handlers.click();
  assert.match(p.get('siteAiCollaborationStatus').textContent,/확인 중/);
  await p.get('refreshSpaces').handlers.click();
  assert.equal(p.get('siteAiCollaborationSummary').children.length,0);
  assert.equal(p.get('siteAiCollaborationCheck').disabled,true);
  assert.equal(p.get('siteAiCollaborationOpen').hidden,true);
  resolve({ok:true,status:200,json:async()=>({
    ok:true,policyId:'EKODI-SITE-AI-DESK-001',siteKey:'bbqcg',
    enabled:true,proposals:[{status:'applied'}],changeRequests:[]})});
  await pending;
  assert.equal(p.get('siteAiCollaborationSummary').children.length,0);
  assert.equal(p.get('siteAiCollaborationOpen').hidden,true);
});
test('site AI evidence is scoped to the chosen site and cleared on logout',async()=>{
  const p=page();await p.flush();selectSpace(p,0);
  await p.get('siteAiCollaborationCheck').handlers.click();
  assert.equal(p.get('siteAiCollaborationSummary').children.length,4);
  selectSpace(p,1);
  assert.equal(p.get('siteAiCollaborationSummary').children.length,0);
  assert.match(p.get('siteAiCollaborationStatus').textContent,/데스크 미조회/);
  assert.equal(p.get('siteAiCollaborationOpen').href,'https://ekodi.kr/cgma/admin/services');
  runInContext('logout()',p.ctx);
  assert.equal(p.get('siteAiCollaborationSummary').children.length,0);
  assert.equal(p.get('siteAiCollaborationOpen').hidden,true);
  assert.equal(p.get('siteDiagnosisDraft').value,'');
});
