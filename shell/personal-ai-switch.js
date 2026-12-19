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
// 페이지 언어를 따른다 (2026-12-12 소유자 요청): <html lang="en…"> 이면 영어로 표시한다.
function isEn(){return /^en(?:-|$)/i.test(document.documentElement.getAttribute('lang')||'')}
function T(ko,en){return isEn()?en:ko}
function label(p){return p?.shortLabel||p?.label||p?.id||'AI';}
function currentLabel(st){
  const pref=st?.preference||{};
  if(pref.mode==='off')return 'AI 끔';
  const list=accounts(st);
  if(pref.mode!=='personal-first'||!list.some(p=>p.id===pref.preferredProvider))return list.length&&pref.mode!=='auto'&&pref.mode!=='ekodi-first'?label(list[0]):'에코디 자동';
  const chosen=list.find(p=>p.id===pref.preferredProvider)||list[0];
  return chosen?label(chosen):'에코디 기본';
}
function emit(st){try{window.dispatchEvent(new CustomEvent('ekodi:personal-ai-change',{detail:{preference:st?.preference||null,label:currentLabel(st)}}));}catch{}}

const STYLE=`.ekodi-pai-chip{display:inline-flex;align-items:center;gap:6px;margin-left:8px;padding:6px 12px;min-height:36px;border:1px solid rgba(127,127,127,.35);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap;max-width:46vw;overflow:hidden;text-overflow:ellipsis}
.ekodi-pai-chip::before{content:"";width:8px;height:8px;border-radius:50%;background:#16a34a;flex:none}
.ekodi-pai-chip:hover{background:rgba(127,127,127,.12)}
.ekodi-pai-chip:focus-visible,.ekodi-pai-option:focus-visible,.ekodi-pai-actions a:focus-visible,.ekodi-pai-actions button:focus-visible,.ekodi-pai-x:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
.ekodi-pai-backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;padding:16px;animation:ekodi-pai-fade .16s ease-out}
.ekodi-pai-panel{position:relative;width:min(440px,100%);max-height:86vh;overflow:auto;overscroll-behavior:contain;background:#fff;color:#0f172a;border-radius:20px;box-shadow:0 24px 64px rgba(0,0,0,.28);padding:22px 20px 18px;font:15px/1.5 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;text-align:left;animation:ekodi-pai-pop .18s ease-out}
.ekodi-pai-panel h2{margin:0 40px 4px 0;font-size:20px;font-weight:800;letter-spacing:-.02em;color:#0f172a}
.ekodi-pai-panel p{margin:0 0 14px;color:#475569;font-size:14px}
.ekodi-pai-x{position:absolute;top:12px;right:12px;width:40px;height:40px;border:0;border-radius:50%;background:#f1f5f9;color:#334155;font:600 20px/1 system-ui,sans-serif;cursor:pointer}
.ekodi-pai-group{margin:14px 0 8px;font-size:12px;font-weight:700;letter-spacing:.06em;color:#64748b}
.ekodi-pai-option{display:flex;gap:12px;align-items:center;width:100%;min-height:60px;text-align:left;padding:12px 14px;margin:0 0 8px;border:1.5px solid #e2e8f0;border-radius:14px;background:#fff;color:inherit;font:inherit;cursor:pointer;transition:border-color .12s,background .12s}
.ekodi-pai-option:hover{border-color:#94a3b8}
.ekodi-pai-option[aria-pressed="true"]{border-color:#2563eb;background:#eff6ff}
.ekodi-pai-option[disabled]{opacity:.6;cursor:progress}
.ekodi-pai-dot{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid #94a3b8;background:#fff;box-sizing:border-box}
.ekodi-pai-option[aria-pressed="true"] .ekodi-pai-dot{border:6px solid #2563eb}
.ekodi-pai-text{flex:1;min-width:0}
.ekodi-pai-option strong{display:block;font-size:15px;font-weight:700;color:#0f172a}
.ekodi-pai-option small{display:block;margin-top:2px;color:#64748b;font-size:13px;line-height:1.4}
a.ekodi-pai-option{text-decoration:none;box-sizing:border-box}
.ekodi-pai-badge--connect{background:#0f766e}
.ekodi-pai-badge{flex:none;padding:3px 8px;border-radius:999px;background:#2563eb;color:#fff;font-size:12px;font-weight:700}
.ekodi-pai-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.ekodi-pai-actions a,.ekodi-pai-actions button{flex:1 1 140px;display:inline-flex;align-items:center;justify-content:center;min-height:46px;text-align:center;padding:10px 14px;border-radius:12px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font:inherit;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;box-sizing:border-box}
.ekodi-pai-actions button[disabled]{flex-basis:100%;color:#94a3b8;background:#f8fafc;cursor:not-allowed}
.ekodi-pai-actions .primary{flex-basis:100%;background:#0f172a;border-color:#0f172a;color:#fff}
.ekodi-pai-note{margin-top:12px;padding:10px 12px;border-radius:12px;background:#f8fafc;font-size:12px;line-height:1.5;color:#64748b}
.ekodi-pai-toast{position:fixed;left:50%;top:calc(16px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147483001;max-width:calc(100vw - 32px);background:#0f172a;color:#fff;padding:10px 16px;border-radius:999px;font:14px/1.4 system-ui,-apple-system,"Noto Sans KR",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.2);text-align:center}
@keyframes ekodi-pai-fade{from{opacity:0}to{opacity:1}}
@keyframes ekodi-pai-pop{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media (max-width:600px){
.ekodi-pai-backdrop{align-items:flex-end;padding:0}
.ekodi-pai-panel{width:100%;max-height:90vh;border-radius:22px 22px 0 0;padding:28px 16px calc(16px + env(safe-area-inset-bottom,0px))}
.ekodi-pai-panel::before{content:"";position:absolute;top:10px;left:50%;width:40px;height:4px;margin-left:-20px;border-radius:2px;background:#cbd5e1}
.ekodi-pai-x{top:16px}
.ekodi-pai-actions a,.ekodi-pai-actions button{flex-basis:calc(50% - 4px)}
.ekodi-pai-chip{margin-left:4px;padding:6px 10px}
}
@media (prefers-reduced-motion:reduce){.ekodi-pai-backdrop,.ekodi-pai-panel{animation:none}}html .ekodi-pai-chip,html[data-ekodi-user-ui] .ekodi-pai-chip{flex:0 0 auto!important;white-space:nowrap!important;overflow-wrap:normal!important;word-break:keep-all!important}`;
// 사이트 CSP(style-src 'self')는 페이지에 끼워 넣은 <style>을 막는다. CSSOM으로 만든 시트(adoptedStyleSheets)는
// CSP 대상이 아니므로 먼저 그것을 쓰고, 지원하지 않는 브라우저에서만 <style>로 대신한다.
let styleSheet=null;
function ensureStyle(){
  if(styleSheet||document.querySelector('style[data-ekodi-personal-ai-style]'))return;
  try{
    if('adoptedStyleSheets' in Document.prototype&&'replaceSync' in CSSStyleSheet.prototype){
      styleSheet=new CSSStyleSheet();styleSheet.replaceSync(STYLE);
      document.adoptedStyleSheets=[...document.adoptedStyleSheets,styleSheet];return;
    }
  }catch{styleSheet=null;}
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
    const close=value=>{backdrop.remove();document.documentElement.style.overflow='';document.removeEventListener('keydown',onKey);resolve(value);};
    const onKey=e=>{if(e.key==='Escape')close(null);};
    const pref=st.preference||{};const list=accounts(st);
    // 사용자가 고른 방식을 그대로 표시한다: '에코디 자동 선택'을 고르면 개인 계정이 있어도 자동이 선택된다.
    const current=pref.mode==='off'?'off':pref.mode==='personal-first'&&list.some(p=>p.id===pref.preferredProvider)?pref.preferredProvider:(list.length&&pref.mode!=='auto'&&pref.mode!=='ekodi-first'?list[0].id:'auto');
    const option=(id,title,sub)=>{const on=id===current;const b=el('button',{type:'button',className:'ekodi-pai-option'},[el('span',{className:'ekodi-pai-dot'}),el('span',{className:'ekodi-pai-text'},[el('strong',{textContent:title}),el('small',{textContent:sub})]),on?el('span',{className:'ekodi-pai-badge',textContent:T('사용 중','In use')}):null]);b.setAttribute('aria-pressed',String(id===current));b.addEventListener('click',async()=>{b.disabled=true;try{await select(id);toast(T(title+' 사용으로 설정했습니다.','Now using '+title+'.'));close(id);}catch(error){toast(error.message);b.disabled=false;}});return b;};
    const panel=el('div',{className:'ekodi-pai-panel',role:'dialog'});panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',T('내 AI 선택','Choose my AI'));
    panel.append(el('button',{type:'button',className:'ekodi-pai-x',textContent:'×',onclick:()=>close(null)}),el('h2',{textContent:T('내 AI 선택','Choose my AI')}),el('p',{textContent:T('선택한 계정은 에코디 모든 사이트에 똑같이 적용됩니다. 언제든 바꿀 수 있습니다.','Your choice applies across every EKODI site. You can change it any time.')}));
    panel.lastElementChild.previousElementSibling.previousElementSibling.setAttribute('aria-label',T('닫기','Close'));
    if(list.length)panel.append(el('div',{className:'ekodi-pai-group',textContent:T('내 계정','My accounts')}));
    for(const p of list)panel.append(option(p.id,label(p)+T(' · 내 계정',' · my account'),p.kind==='personal-oauth'?T('내 ChatGPT 플랜 사용량으로 응답 · 에코디 비용 0원','Uses your ChatGPT plan · no EKODI cost'):T('내 API 키로 응답 · 사용료는 본인 계정','Uses your API key · billed to your account')));
    // 아직 연결하지 않은 AI(Claude·Gemini·OpenAI 등)도 목록에 보여 주고, 누르면 연결 화면으로 안내한다.
    const more=(st.providers||[]).filter(p=>p.kind==='personal-api'&&!p.connected);
    if(more.length){
      panel.append(el('div',{className:'ekodi-pai-group',textContent:T('연결해서 쓸 수 있는 AI','AI you can connect')}));
      for(const p of more){const a=el('a',{className:'ekodi-pai-option',href:MY_AI},[el('span',{className:'ekodi-pai-dot'}),el('span',{className:'ekodi-pai-text'},[el('strong',{textContent:label(p)}),el('small',{textContent:T('내 API 키를 한 번 연결하면 선택할 수 있습니다','Connect your API key once to choose it')})]),el('span',{className:'ekodi-pai-badge ekodi-pai-badge--connect',textContent:T('연결하기','Connect')})]);a.dataset.ekodiPaiConnect=p.id;panel.append(a);}
    }
    panel.append(el('div',{className:'ekodi-pai-group',textContent:T('기본 설정','Defaults')}),option('auto',T('에코디 자동 선택','EKODI automatic'),T('상황에 맞게 에코디가 알아서 고릅니다','EKODI picks the right AI for each task')),option('off',T('AI 사용 안 함','No AI'),T('AI 없이 에코디 기본 기능만 씁니다','Use EKODI features without AI')));
    const actions=el('div',{className:'ekodi-pai-actions'});
    const chatgpt=(st.providers||[]).find(p=>p.id==='chatgpt-plan');
    // OpenAI 승인 전에는 누를 수 없는 버튼을 보여 주지 않는다.
    if(chatgpt&&!chatgpt.connected&&chatgpt.signInAvailable){
      const b=el('button',{type:'button',className:chatgpt.signInAvailable?'primary':'',textContent:chatgpt.signInAvailable?T('ChatGPT로 로그인해 연결','Connect with ChatGPT sign-in'):T('ChatGPT 로그인 (OpenAI 승인 후 열림)','ChatGPT sign-in (after OpenAI approval)')});
      b.disabled=!chatgpt.signInAvailable;
      b.addEventListener('click',async()=>{b.disabled=true;try{await startChatGPT();}catch(error){toast(error.message);b.disabled=false;}});
      actions.append(b);
    }
    actions.append(el('a',{href:MY_AI,textContent:T('연결 관리','Manage connections')}),el('button',{type:'button',textContent:T('닫기','Close'),onclick:()=>close(null)}));
    panel.append(actions,el('div',{className:'ekodi-pai-note',textContent:T('연결 정보는 브라우저가 아닌 에코디 서버에 암호화해 보관합니다. 민감정보가 담긴 질문은 개인 AI로 보내지 않습니다.','Connection details are encrypted on EKODI servers, not in your browser. Questions with sensitive data are never sent to a personal AI.')}));
    const backdrop=el('div',{className:'ekodi-pai-backdrop'},panel);
    backdrop.addEventListener('click',e=>{if(e.target===backdrop)close(null);});
    document.addEventListener('keydown',onKey);
    document.body.append(backdrop);
    (panel.querySelector('.ekodi-pai-option[aria-pressed="true"]')||panel.querySelector('.ekodi-pai-option'))?.focus();
    document.documentElement.style.overflow='hidden';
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
  // MYPAGE-HEADER-SIMPLE-001: 사이트 머리글(공통 메뉴 + 로그인/마이페이지·로그아웃)에는 AI 칩을 달지 않는다. 개인 AI 선택은 My EKODI(/my/#personal-ai)와 에코디 첫화면에서.
  if(!s||!auth||auth.hidden||auth.dataset.ekodiSiteHeader==='1'){chip?.remove();return;}
  ensureStyle();
  if(!chip){
    chip=el('button',{type:'button',className:'ekodi-pai-chip',title:T('내 AI 선택','Choose my AI')});
    chip.dataset.ekodiPersonalAiChip=VERSION;
    chip.addEventListener('click',()=>{choose();});
  }
  if(chip.previousElementSibling!==auth)auth.after(chip);
  // Owner request 2026-12-07: show "AI 자동" instead of "AI · 에코디 자동".
  const KO_EN={'에코디 자동':'AI auto','AI 끔':'AI off','에코디 기본':'EKODI default','내 AI':'My AI'};
  chip.title=T('내 AI 선택','Choose my AI');
  const chipText=l=>l==='에코디 자동'?T('AI 자동','AI auto'):isEn()&&l==='내 AI'?'My AI':'AI · '+(isEn()&&KO_EN[l]?KO_EN[l].replace(/^AI /,''):l);
  chip.textContent=chipText(statusCache?currentLabel(statusCache):'내 AI');
  if(!statusCache)status().then(st=>{chip.textContent=chipText(currentLabel(st));}).catch(()=>{});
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
// 페이지 언어 전환 시 칩 문구를 그 언어로 다시 그린다.
new MutationObserver(paintChip).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('storage',e=>{if(TOKEN_KEY.test(e.key||'')){statusCache=null;paintChip();}});

window.EKODIPersonalAI=Object.freeze({version:VERSION,status,choose,select,assist,connectChatGPT:startChatGPT,refresh:()=>{statusCache=null;paintChip();}});
})();
