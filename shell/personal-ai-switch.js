(()=>{
'use strict';
// EKODI 공통 「내 AI」 선택기 — 에코디 모든 사이트(공통 셸 번들)에 함께 실립니다.
// 한 번만 연결(ChatGPT 계정 로그인 또는 API 키)하면 연결 정보는 서버에서 암호화 보관되고,
// 이후 어느 사이트에서든 개인 계정을 고르기만 하면 그 계정으로 AI가 자동 연결됩니다.
// 하단 AI 명령창(2026-10-21 폐지)은 되살리지 않습니다: 헤더의 작은 칩 + 사용 시점 선택창만 씁니다.
if(window.__EKODI_PERSONAL_AI_SWITCH__)return;
window.__EKODI_PERSONAL_AI_SWITCH__=true;
const VERSION='v1';
const API='https://ekodi.kr/api/user-ai';
const MY_AI='https://ekodi.kr/my/#personal-ai';
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const html=document.documentElement;
let statusCache=null;let statusAt=0;let inflight=null;

function off(){
  const d=html.dataset;
  return d.ekodiPersonalAi==='off'||d.ekodiShellSurface==='admin'||d.ekodiUserSurface==='admin'||/^\/(?:admin|control)(?:\/|$)/.test(location.pathname)||/\/admin(?:\/|$)/.test(location.pathname);
}
function session(){
  if(location.origin!=='https://ekodi.kr')return null;
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';
      if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null');
      const s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&Number(s.expires_at)*1000>Date.now()+15000)return s;
    }
  }catch{}
  return null;
}
function site(){
  const d=html.dataset;const first=location.pathname.split('/').filter(Boolean)[0]||'portal';
  const v=String(d.ekodiService||document.body?.dataset?.ekodiService||first).toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,50);
  return v||'portal';
}
async function api(path,options={}){
  const s=session();
  if(!s)throw Object.assign(new Error('에코디 로그인 후 사용할 수 있습니다.'),{code:'LOGIN_REQUIRED'});
  const r=await fetch(API+path,{cache:'no-store',credentials:'omit',...options,headers:{authorization:'Bearer '+s.access_token,...(options.body?{'content-type':'application/json'}:{}),...(options.headers||{})}});
  let data={};try{data=await r.json();}catch{}
  if(!r.ok)throw Object.assign(new Error(data.error||('요청 실패 ('+r.status+')')),{code:data.code||'',status:r.status});
  return data;
}
async function status(force=false){
  if(!force&&statusCache&&Date.now()-statusAt<60000)return statusCache;
  if(inflight)return inflight;
  inflight=api('/status?site='+encodeURIComponent(site())).then(d=>{statusCache=d;statusAt=Date.now();return d;}).finally(()=>{inflight=null;});
  return inflight;
}
function accounts(st){
  return (st?.providers||[]).filter(p=>(p.kind==='personal-api'||p.kind==='personal-oauth')&&p.connected);
}
function label(p){return p?.shortLabel||p?.label||p?.id||'AI';}
function currentLabel(st){
  const pref=st?.preference||{};
  if(pref.mode==='off')return 'AI 끔';
  const list=accounts(st);
  const chosen=list.find(p=>p.id===pref.preferredProvider)||list[0];
  return chosen?label(chosen):'에코디 기본';
}
function emit(st){try{window.dispatchEvent(new CustomEvent('ekodi:personal-ai-change',{detail:{preference:st?.preference||null,label:currentLabel(st)}}));}catch{}}

const STYLE=`.ekodi-pai-chip{display:inline-flex;align-items:center;gap:4px;margin-left:8px;padding:4px 10px;border:1px solid rgba(127,127,127,.35);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:13px;line-height:1.2;cursor:pointer;white-space:nowrap}
.ekodi-pai-chip:hover{background:rgba(127,127,127,.12)}
.ekodi-pai-backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px}
.ekodi-pai-panel{width:min(420px,100%);max-height:86vh;overflow:auto;background:#fff;color:#0f172a;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.25);padding:20px;font:15px/1.5 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
.ekodi-pai-panel h2{margin:0 0 4px;font-size:18px}.ekodi-pai-panel p{margin:0 0 12px;color:#475569;font-size:13px}
.ekodi-pai-option{display:flex;gap:10px;align-items:center;width:100%;text-align:left;padding:12px;margin:0 0 8px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:inherit;font:inherit;cursor:pointer}
.ekodi-pai-option[aria-pressed="true"]{border-color:#2563eb;background:#eff6ff}
.ekodi-pai-option small{display:block;color:#64748b;font-size:12px}
.ekodi-pai-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.ekodi-pai-actions a,.ekodi-pai-actions button{flex:1 1 auto;text-align:center;padding:10px 12px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font:inherit;font-size:14px;text-decoration:none;cursor:pointer}
.ekodi-pai-actions .primary{background:#0f172a;border-color:#0f172a;color:#fff}
.ekodi-pai-note{margin-top:10px;font-size:12px;color:#64748b}
.ekodi-pai-toast{position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:2147483001;background:#0f172a;color:#fff;padding:10px 16px;border-radius:999px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.2)}`;
function ensureStyle(){
  if(document.querySelector('style[data-ekodi-personal-ai-style]'))return;
  const st=document.createElement('style');st.dataset.ekodiPersonalAiStyle=VERSION;st.textContent=STYLE;document.head.append(st);
}
function toast(text){
  ensureStyle();const n=document.createElement('div');n.className='ekodi-pai-toast';n.setAttribute('role','status');n.textContent=text;document.body.append(n);setTimeout(()=>n.remove(),3500);
}
function el(tag,props={},children=[]){const n=document.createElement(tag);Object.assign(n,props);for(const c of [].concat(children))if(c!=null)n.append(c);return n;}

async function startChatGPT(){
  const r=await api('/oauth/chatgpt/start?return_to='+encodeURIComponent(location.href.split('#')[0]));
  if(r.authorizeUrl)location.assign(r.authorizeUrl);
}
async function select(providerId){
  const body=providerId==='off'?{mode:'off',preferredProvider:statusCache?.preference?.preferredProvider||'gemini-api'}
    :providerId==='auto'?{mode:'auto',preferredProvider:statusCache?.preference?.preferredProvider||'gemini-api'}
    :{mode:'personal-first',preferredProvider:providerId};
  await api('/preferences',{method:'PUT',body:JSON.stringify(body)});
  const st=await status(true);emit(st);paintChip();return st;
}

/** 개인 AI 계정 선택창. 선택 결과(공급자 id)를 돌려줍니다. 취소 시 null. */
async function choose(){
  ensureStyle();
  if(!session()){location.assign('https://ekodi.kr/auth/?return_to='+encodeURIComponent(location.href));return null;}
  let st;try{st=await status(true);}catch(error){toast(error.message);return null;}
  return new Promise(resolve=>{
    const close=value=>{backdrop.remove();document.removeEventListener('keydown',onKey);resolve(value);};
    const onKey=e=>{if(e.key==='Escape')close(null);};
    const pref=st.preference||{};const list=accounts(st);
    const current=pref.mode==='off'?'off':pref.mode==='personal-first'&&list.some(p=>p.id===pref.preferredProvider)?pref.preferredProvider:(list.length&&pref.mode!=='ekodi-first'?(list.find(p=>p.id===pref.preferredProvider)||list[0]).id:'auto');
    const option=(id,title,sub)=>{const b=el('button',{type:'button',className:'ekodi-pai-option'},[el('span',{textContent:id===current?'●':'○'}),el('span',{},[el('strong',{textContent:title}),el('small',{textContent:sub})])]);b.setAttribute('aria-pressed',String(id===current));b.addEventListener('click',async()=>{b.disabled=true;try{await select(id);toast(title+' 사용으로 설정했습니다.');close(id);}catch(error){toast(error.message);b.disabled=false;}});return b;};
    const panel=el('div',{className:'ekodi-pai-panel',role:'dialog'});panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','내 AI 선택');
    panel.append(el('h2',{textContent:'내 AI 선택'}),el('p',{textContent:'선택한 계정은 에코디 모든 사이트에 똑같이 적용됩니다. 언제든 바꿀 수 있습니다.'}));
    for(const p of list)panel.append(option(p.id,label(p)+' · 내 계정',p.kind==='personal-oauth'?'내 ChatGPT 플랜 사용량으로 응답 · 에코디 비용 0원':'내 API 키로 응답 · 사용료는 본인 계정'));
    panel.append(option('auto','에코디 자동 선택','상황에 맞게 에코디가 알아서 고릅니다'),option('off','AI 사용 안 함','AI 없이 에코디 기본 기능만 씁니다'));
    const actions=el('div',{className:'ekodi-pai-actions'});
    const chatgpt=(st.providers||[]).find(p=>p.id==='chatgpt-plan');
    if(chatgpt&&!chatgpt.connected){
      const b=el('button',{type:'button',className:chatgpt.signInAvailable?'primary':'',textContent:chatgpt.signInAvailable?'ChatGPT로 로그인해 연결':'ChatGPT 로그인 연결 (준비 중)'});
      b.disabled=!chatgpt.signInAvailable;
      b.addEventListener('click',async()=>{b.disabled=true;try{await startChatGPT();}catch(error){toast(error.message);b.disabled=false;}});
      actions.append(b);
    }
    actions.append(el('a',{href:MY_AI,textContent:list.length?'연결 관리':'API 키로 연결하기'}),el('button',{type:'button',textContent:'닫기',onclick:()=>close(null)}));
    panel.append(actions,el('div',{className:'ekodi-pai-note',textContent:'연결 정보는 브라우저가 아닌 에코디 서버에 암호화해 보관합니다. 민감정보가 담긴 질문은 개인 AI로 보내지 않습니다.'}));
    const backdrop=el('div',{className:'ekodi-pai-backdrop'},panel);
    backdrop.addEventListener('click',e=>{if(e.target===backdrop)close(null);});
    document.addEventListener('keydown',onKey);
    document.body.append(backdrop);
    panel.querySelector('button')?.focus();
  });
}

/** 어느 사이트에서든 쓰는 공통 AI 호출. 선택된 개인 계정으로 자동 연결됩니다. */
async function assist({message='',site:siteId='',dataClass='general',intent='interactive'}={}){
  return api('/assist',{method:'POST',body:JSON.stringify({message:String(message).slice(0,4000),site:siteId||site(),dataClass,intent,aiRequired:true})});
}

function paintChip(){
  if(off())return;
  const s=session();
  const auth=document.querySelector('[data-ekodi-unified-auth]');
  let chip=document.querySelector('[data-ekodi-personal-ai-chip]');
  if(!s||!auth||auth.hidden){chip?.remove();return;}
  ensureStyle();
  if(!chip){
    chip=el('button',{type:'button',className:'ekodi-pai-chip',title:'내 AI 선택'});
    chip.dataset.ekodiPersonalAiChip=VERSION;
    chip.addEventListener('click',()=>{choose();});
  }
  if(chip.previousElementSibling!==auth)auth.after(chip);
  chip.textContent='AI · '+(statusCache?currentLabel(statusCache):'내 AI');
  if(!statusCache)status().then(st=>{chip.textContent='AI · '+currentLabel(st);}).catch(()=>{});
}

function handleReturn(){
  const m=location.hash.match(/(?:^#|&)ekodi-ai=([a-z-]+)/);
  if(!m)return;
  const messages={'chatgpt-connected':'ChatGPT 계정이 연결되었습니다. 이제 에코디 모든 사이트에서 자동으로 사용됩니다.','chatgpt-cancelled':'ChatGPT 연결을 취소했습니다.','chatgpt-expired':'연결 시간이 지났습니다. 다시 시도해 주세요.','chatgpt-plan-not-granted':'ChatGPT 플랜 사용 권한이 허용되지 않아 연결하지 않았습니다.','chatgpt-error':'ChatGPT 연결 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.'};
  try{history.replaceState(history.state,'',location.pathname+location.search);}catch{}
  const show=()=>toast(messages[m[1]]||'내 AI 설정을 확인했습니다.');
  if(document.body)show();else document.addEventListener('DOMContentLoaded',show,{once:true});
  statusCache=null;
}

document.addEventListener('click',e=>{
  const t=e.target?.closest?.('[data-ekodi-my-ai],a[href="#ekodi-my-ai"]');
  if(!t)return;e.preventDefault();choose();
});
handleReturn();
let tries=0;
function schedule(){if(off())return;paintChip();if(tries++<6)setTimeout(schedule,1500);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
window.addEventListener('ekodi:surface-change',paintChip);
window.addEventListener('storage',e=>{if(TOKEN_KEY.test(e.key||'')){statusCache=null;paintChip();}});

window.EKODIPersonalAI=Object.freeze({version:VERSION,status,choose,select,assist,connectChatGPT:startChatGPT,refresh:()=>{statusCache=null;paintChip();}});
})();
