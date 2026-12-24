const MODULES=Object.freeze([
  '/my/public-profile.js?v=20261103-read-guard-v1',
  '/my/digital-card-admin.js?v=20261103-read-guard-v1',
  '/my/character-identity.js?v=20260906-ekodian-personal-v1',
  '/my/approval-brief.js?v=20260904-approval-hub-1',
  '/my/personal-finance.js?v=20260905-personal-finance-1-login1',
  '/my/life-communication.js?v=20260824-life-ai-1',
]);
const CLASSIC=Object.freeze([
  '/my/church-marketing-ai.js?v=20261101-church-channel-center',
  '/my/channel-automation.js?v=20260903-channel-automation-1',
]);
let startPromise=null;

function loadClassic(src){
  if(document.querySelector(`script[data-my-secondary-src="${src}"]`))return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=src;
    script.async=true;
    script.dataset.mySecondarySrc=src;
    script.onload=()=>resolve();
    script.onerror=()=>reject(new Error(`secondary_script_failed:${src}`));
    document.head.append(script);
  });
}
export function loadMySecondaryFeatures(){
  if(startPromise)return startPromise;
  startPromise=Promise.allSettled([
    ...MODULES.map(src=>import(src)),
    ...CLASSIC.map(src=>loadClassic(src)),
  ]);
  return startPromise;
}
function hasVerifiedMySession(){
  // My app.js exposes the already verified Supabase session; a guest
  // should not download eight member-only feature modules before auth redirect.
  return window.EKODI_MY_AUTH?.isSignedIn?.()===true;
}
function scheduleIdleLoad(){
  const run=()=>{if(hasVerifiedMySession())void loadMySecondaryFeatures();};
  if('requestIdleCallback' in window){
    window.requestIdleCallback(run,{timeout:1500});
  }else{
    window.setTimeout(run,800);
  }
}
function scheduleAfterLoad(){
  if(!hasVerifiedMySession())return;
  if(document.readyState==='complete')scheduleIdleLoad();
  else window.addEventListener('load',scheduleIdleLoad,{once:true});
}
// Personal-finance styling belongs to the optional finance tab, not the public/guest
// first paint. Keep it browser-managed (versioned immutable asset), never cache data.
const FINANCE_STYLE='/my/personal-finance.css?v=20260905-personal-finance-1';
function ensureFinanceStyle(){
  if(document.querySelector('link[data-my-finance-style]'))return;
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=FINANCE_STYLE;
  link.dataset.myFinanceStyle='on-demand';
  document.head.append(link);
}
function ensureVisibleFinanceStyle(){
  if(hasVerifiedMySession()&&location.hash==='#money')ensureFinanceStyle();
}
function shouldLoadNow(){
  return ['#account','#money','#personal-brand','#recommendations'].includes(location.hash);
}
window.addEventListener('hashchange',()=>{ensureVisibleFinanceStyle();if(hasVerifiedMySession()&&shouldLoadNow())void loadMySecondaryFeatures()});
document.addEventListener('click',event=>{
  const target=event.target instanceof Element?event.target:null;
  if(hasVerifiedMySession()&&target?.closest('[data-finance-open],a[href="#money"]'))ensureFinanceStyle();
  if(hasVerifiedMySession()&&target?.closest('[data-finance-open],a[href="#account"],a[href="#money"],a[href="#personal-brand"],a[href="#recommendations"]')){
    void loadMySecondaryFeatures();
  }
},{capture:true,passive:true});
window.addEventListener('ekodi:my-session',event=>{
  if(event?.detail?.signedIn!==true||!hasVerifiedMySession())return;
  ensureVisibleFinanceStyle();
  if(shouldLoadNow())void loadMySecondaryFeatures();
  else scheduleAfterLoad();
});
ensureVisibleFinanceStyle();
if(hasVerifiedMySession()&&shouldLoadNow())void loadMySecondaryFeatures();
scheduleAfterLoad();
