// EKODI 모두의 AI — one login indicator for /ai, /ai/stats and /ai/interpreter (EKODI-AI-ACCOUNT-001).
// Signed in: [● 이름 → My EKODI] [로그아웃]. Signed out: [로그인]. Same look on every AI page.
const ROLE='data-ai-account-role';
export function accountName(session){
  const meta=session?.user?.user_metadata||{};
  const name=String(meta.display_name||meta.full_name||meta.name||'').replace(/\s+/g,' ').trim();
  if(name)return name;
  const email=String(session?.user?.email||'');
  return email?email.split('@')[0]:'EKODI 회원';
}
export function loginHref(base='/auth/?site=ai'){
  const url=new URL(base,location.origin);url.searchParams.set('site','ai');url.searchParams.set('return_to',location.href.split('#')[0]);return url.toString();
}
// Registered EKODI name (same source as the shared header), cached per account for this tab.
const nameCache=new Map();
async function profileName(session,profileApi,apikey){
  const id=String(session?.user?.id||'');if(!id||!profileApi||!session?.access_token)return '';
  if(nameCache.has(id))return nameCache.get(id);
  const pending=fetch(profileApi,{headers:{apikey,authorization:'Bearer '+session.access_token},cache:'no-store',credentials:'omit'})
    .then(r=>r.ok?r.json():null).then(d=>String(d?.profile?.display_name||'').replace(/\s+/g,' ').trim()).catch(()=>'');
  nameCache.set(id,pending);const name=await pending;nameCache.set(id,name);return name;
}
function el(tag,cls,text){const node=document.createElement(tag);node.className=cls;if(text)node.textContent=text;return node}
export function renderAccount(host,{session=null,client=null,login=loginHref(),profileApi='',apikey=''}={}){
  if(!host)return;
  host.classList.add('ai-account');host.dataset.aiAccount=session?'signed-in':'signed-out';
  host.querySelectorAll(`[${ROLE}]`).forEach(node=>node.remove());
  const pageLogin=host.querySelector('#loginLink');
  if(session){
    if(pageLogin)pageLogin.hidden=true;
    const email=String(session.user?.email||'');
    const name=el('a','ai-account__name');name.href='/my/';name.setAttribute(ROLE,'name');name.title=email?`${email} · 마이페이지`:'마이페이지';
    name.setAttribute('aria-label',`로그인 계정 ${accountName(session)} · 마이페이지`);
    name.append(el('span','ai-account__dot'),el('span','ai-account__label',accountName(session)));
    const out=el('button','ai-account__logout','로그아웃');out.type='button';out.setAttribute(ROLE,'logout');
    out.addEventListener('click',async()=>{out.disabled=true;out.textContent='로그아웃 중…';try{await client?.auth?.signOut()}catch{}location.reload();});
    host.append(name,out);
    void Promise.resolve(profileName(session,profileApi,apikey)).then(n=>{if(n&&name.isConnected){name.querySelector('.ai-account__label').textContent=n;name.setAttribute('aria-label',`로그인 계정 ${n} · 마이페이지`);}});
  }else if(pageLogin){
    pageLogin.hidden=false;pageLogin.classList.add('ai-account__login');pageLogin.textContent='로그인';if(!pageLogin.getAttribute('href')||pageLogin.getAttribute('href').startsWith('..'))pageLogin.href=login;
  }else{
    const link=el('a','ai-account__login','로그인');link.href=login;link.setAttribute(ROLE,'login');host.append(link);
  }
}
// For pages without their own auth client (/ai/stats): reads only the sign-in state.
export async function bootAccount(host){
  if(!host)return;renderAccount(host);
  try{
    const response=await fetch('/ai/api/commons/config',{cache:'no-store'});const config=await response.json();
    if(!response.ok||!config.supabaseUrl||!config.supabasePublishableKey)return;
    const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    const client=createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const login=loginHref(config.authUrl||'/auth/?site=ai');const profile=profileOptions(config);
    const {data}=await client.auth.getSession();renderAccount(host,{session:data.session,client,login,...profile});
    client.auth.onAuthStateChange((_event,session)=>renderAccount(host,{session,client,login,...profile}));
  }catch{}
}
export function profileOptions(config){
  const base=String(config?.supabaseUrl||'').replace(/\/$/,'');
  return base?{profileApi:base+'/functions/v1/profile-api/me',apikey:String(config.supabasePublishableKey||'')}:{};
}
