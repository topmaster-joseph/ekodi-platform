import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInContext,createContext} from 'node:vm';

const source=readFileSync(new URL('../management/app.js',import.meta.url),'utf8');

function memoryStorage(initial={}){
  const items=new Map(Object.entries(initial));
  return {items,getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,String(value)),removeItem:key=>items.delete(key)};
}
function element(){
  return {hidden:false,value:'person',checked:false,href:'',textContent:'',dataset:{},children:[],
    addEventListener(){},replaceChildren(...parts){this.children=parts},append(...parts){this.children.push(...parts)}};
}
function fakeClock(){
  const scheduled=new Map();let next=0;
  return {
    scheduled,
    setTimeout(callback,delay){const id=++next;scheduled.set(id,{callback,delay});return id},
    clearTimeout(id){scheduled.delete(id)},
    fireNext(){const first=scheduled.entries().next().value;if(!first)return false;
      const [id,{callback}]=first;scheduled.delete(id);callback();return true}
  };
}
function createPage({session,sharedStorage=memoryStorage(),url='https://ekodi.kr/management/',exchangeFails=false,checkedModules=[],clock=null}={}){
  let currentUrl=new URL(url);
  const sessionStorage=memoryStorage(session?{'ekodi-management-session':JSON.stringify(session)}:{});
  const nodes=new Map();
  const getElementById=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)};
  const documentEvents=new Map(),windowEvents=new Map();
  const document={body:{dataset:{}},getElementById,createElement:element,
    addEventListener(type,fn){documentEvents.set(type,fn)},
    querySelector:()=>element(),querySelectorAll:()=>checkedModules.map(value=>({value}))};
  const location={get href(){return currentUrl.href},get hash(){return currentUrl.hash},get pathname(){return currentUrl.pathname},get search(){return currentUrl.search},assign(value){currentUrl=new URL(value,currentUrl)}};
  const events=[];
  const history={replaceState(_state,_title,value){currentUrl=new URL(value,currentUrl);events.push('scrub')}};
  const fetch=async path=>{
    if(path==='/api/auth/exchange'){
      events.push('exchange');
      assert.equal(currentUrl.hash,'','handoff fragment must be scrubbed before network exchange');
      if(exchangeFails)throw Error('offline');
      return {ok:true,json:async()=>({accessToken:'new-token',refreshToken:'new-refresh',expiresAt:Math.floor(Date.now()/1000)+3600,user:{id:'new-user'}})};
    }
    assert.equal(path,'/api/catalog');
    return {ok:true,json:async()=>({modules:[{id:'chief',name:'경영비서AI',state:'foundation',phase:1},{id:'marketing',name:'마케팅AI',state:'existing',phase:1}]})};
  };
  const window={EKODI_MANAGEMENT_CONFIG:{},addEventListener(type,fn){windowEvents.set(type,fn)}};
  const context=createContext({window,document,location,history,sessionStorage,localStorage:sharedStorage,
    fetch,console:{error(){}},URL,URLSearchParams,Date,
    ...(clock?{setTimeout:clock.setTimeout.bind(clock),clearTimeout:clock.clearTimeout.bind(clock)}:{})});
  runInContext(source,context);
  return {context,location,sessionStorage,localStorage:sharedStorage,events,getElementById,clock,
    documentEvents,windowEvents,flush:()=>new Promise(resolve=>setImmediate(resolve))};
}

test('one-time authentication handoff is erased before a failed network request',async()=>{
  const page=createPage({url:'https://ekodi.kr/management/#ekodi_token=single-use-secret&ekodi_type=email',exchangeFails:true});
  await page.flush();
  assert.deepEqual(page.events,['scrub','exchange']);
  assert.equal(page.location.hash,'');
  assert.equal(page.getElementById('memberApp').hidden,true);
});

test('local module selection is scoped to the current account',async()=>{
  const sharedStorage=memoryStorage();
  const expiry=Math.floor(Date.now()/1000)+3600;
  const alice=createPage({session:{accessToken:'token-a',refreshToken:'refresh-a',expiresAt:expiry,user:{id:'alice'}},sharedStorage,checkedModules:['marketing']});
  await alice.flush();
  alice.getElementById('workspaceKind').value='business';
  runInContext('saveSelection()',alice.context);
  assert.ok(sharedStorage.getItem('ekodi-management-selection-v1:alice'));
  assert.equal(sharedStorage.getItem('ekodi-management-selection-v1'),null);
  const bob=createPage({session:{accessToken:'token-b',refreshToken:'refresh-b',expiresAt:expiry,user:{id:'bob'}},sharedStorage});
  await bob.flush();
  const selection=runInContext('storedSelection()',bob.context);
  assert.equal(selection.workspaceKind,'person');
  assert.equal(selection.modules.join(','),'chief,marketing');
  assert.equal(sharedStorage.getItem('ekodi-management-selection-v1:bob'),null);
});

test('expired browser session cannot unlock member controls',async()=>{
  const page=createPage({session:{accessToken:'expired',refreshToken:'refresh',expiresAt:Math.floor(Date.now()/1000)-60,user:{id:'alice'}}});
  await page.flush();
  assert.equal(page.getElementById('memberApp').hidden,true);
  assert.equal(page.sessionStorage.getItem('ekodi-management-session'),null);
});


test('an already-open member page removes sensitive scope when its session timer expires',async()=>{
  const clock=fakeClock(),expiry=Math.floor(Date.now()/1000)+180;
  const page=createPage({session:{accessToken:'old-token',refreshToken:'old-refresh',expiresAt:expiry,
    user:{id:'alice',email:'alice@example.invalid'}},clock});
  await page.flush();
  assert.equal(page.getElementById('memberApp').hidden,false);
  assert.equal(clock.scheduled.size,1,'a real browser must arm one expiry timer');
  const delay=[...clock.scheduled.values()][0].delay;
  assert.ok(delay>0&&delay<=180000,'timer must fire near the 30-second expiry buffer');

  // A previously opened, legitimately selected workspace can contain private
  // indicators. Simulate its presence without network or customer information.
  runInContext("state.spaces=[{id:'fixture-1',slug:'example',name:'격리공간',kind:'store',role:'store_owner',status:'active'}];state.selectedWorkspace={id:'fixture-1',slug:'example'}",page.context);
  page.getElementById('verifiedSpacesList').children.push({textContent:'private-fixture'});
  page.getElementById('growthWorkspaceDetails').children.push({textContent:'private-fixture'});
  runInContext("state.session.expiresAt=Math.floor(Date.now()/1000)-1",page.context);
  assert.equal(clock.fireNext(),true);
  assert.equal(page.getElementById('memberApp').hidden,true);
  assert.equal(page.getElementById('verifiedSpacesList').children.length,0);
  assert.equal(page.getElementById('growthWorkspaceDetails').children.length,0);
  assert.equal(page.sessionStorage.getItem('ekodi-management-session'),null);
  assert.equal(runInContext('state.selectedWorkspace',page.context),null);
  assert.equal(clock.scheduled.size,0,'expired session must not reschedule a timer');
});

test('tab visibility and window focus/pageshow recheck expiry after suspended browser timers',async()=>{
  for(const event of ['visibilitychange','focus','pageshow']){
    const clock=fakeClock();
    const page=createPage({clock,session:{accessToken:'token',refreshToken:'refresh',
      expiresAt:Math.floor(Date.now()/1000)+90,user:{id:'alice'}}});
    await page.flush();
    runInContext("state.session.expiresAt=Math.floor(Date.now()/1000)-45",page.context);
    const handler=event==='visibilitychange'?page.documentEvents.get(event):page.windowEvents.get(event);
    assert.equal(typeof handler,'function',event+' event should be wired');
    handler();
    assert.equal(page.getElementById('memberApp').hidden,true,event+' must hide member view');
    assert.equal(page.sessionStorage.getItem('ekodi-management-session'),null);
    assert.equal(clock.scheduled.size,0);
  }
});

test('replacing a session cancels its old timeout and a stale timeout cannot log out a new account',async()=>{
  const clock=fakeClock();
  const page=createPage({clock,session:{accessToken:'first',refreshToken:'refresh1',
    expiresAt:Math.floor(Date.now()/1000)+90,user:{id:'alice'}}});
  await page.flush();
  const oldTimer=[...clock.scheduled.values()][0].callback;
  runInContext("saveSession({accessToken:'second',refreshToken:'refresh2',expiresAt:Math.floor(Date.now()/1000)+3600,user:{id:'bob'}})",page.context);
  assert.equal(clock.scheduled.size,1,'session renewal should have exactly one timer');
  oldTimer();
  assert.equal(page.getElementById('memberApp').hidden,false);
  assert.equal(runInContext('state.session.user.id',page.context),'bob');
  assert.equal(clock.scheduled.size,1);
  runInContext('clearSession()',page.context);
  assert.equal(clock.scheduled.size,0,'logout cancels outstanding timeout');
});
