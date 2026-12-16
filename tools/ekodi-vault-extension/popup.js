// The popup asks the vault only for items of the current site, and reveals a secret only when
// the user clicks. The secret goes straight into the page's login form and is not kept anywhere.
const API='https://ekodi.kr/my/api/vault';
const CONNECT='https://ekodi.kr/my/security/vault/connect/';
const $=s=>document.querySelector(s);
const say=t=>{$('#status').textContent=t};

async function session(){
  const {ekodiVaultSession:s}=await chrome.storage.session.get('ekodiVaultSession');
  return s&&s.expiresAt*1000>Date.now()+15000?s:null;
}
async function call(path,init={}){
  const s=await session();
  if(!s)return {ok:false,error:'auth_required'};
  const res=await fetch(API+path,{...init,headers:{'content-type':'application/json',authorization:`Bearer ${s.token}`},cache:'no-store',credentials:'omit'});
  return res.json().catch(()=>({ok:false,error:'vault_operation_failed'}));
}
function openConnect(fresh){chrome.tabs.create({url:CONNECT+(fresh?'?fresh=1':'')})}

// Runs inside the target page: fill the visible login fields and submit.
function fillLogin(login,secret,submit){
  const visible=el=>el&&!el.disabled&&el.offsetParent!==null&&getComputedStyle(el).visibility!=='hidden';
  const set=(el,value)=>{
    const proto=Object.getPrototypeOf(el);
    const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;
    setter?setter.call(el,value):(el.value=value);
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const pass=[...document.querySelectorAll('input[type="password"]')].find(visible);
  if(!pass)return {ok:false,error:'no_password_field'};
  const scope=pass.form||document;
  const candidates=[...scope.querySelectorAll('input[type="email"],input[type="text"],input[type="tel"],input:not([type])')].filter(visible);
  const before=candidates.filter(el=>el.compareDocumentPosition(pass)&Node.DOCUMENT_POSITION_FOLLOWING);
  const user=before.at(-1)||candidates[0];
  if(user&&login)set(user,login);
  set(pass,secret);
  if(submit){
    const form=pass.form;
    const button=(form||document).querySelector('button[type="submit"],input[type="submit"],button:not([type])');
    if(form?.requestSubmit)form.requestSubmit(button&&form.contains(button)?button:undefined);
    else button?.click();
  }
  return {ok:true};
}

async function useItem(item,tab){
  say('비밀번호를 확인하는 중…');
  const out=await call(`/items/${item.id}/reveal`,{method:'POST',body:'{}'});
  if(!out.ok){
    if(out.error==='reauth_required'){say('보안을 위해 에코디에 다시 로그인한 뒤 한 번 더 눌러 주세요.');openConnect(true);return}
    say('불러오지 못했습니다: '+out.error);return;
  }
  const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:fillLogin,args:[item.login_hint||'',out.secret,true]});
  say(result?.result?.ok?'로그인을 시도했습니다.':'이 화면에서 비밀번호 칸을 찾지 못했습니다.');
}

async function main(){
  $('#connect').addEventListener('click',()=>openConnect(false));
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  let host='';
  try{const u=new URL(tab?.url||'');if(u.protocol==='https:'||u.protocol==='http:')host=u.hostname}catch{}
  $('#host').textContent=host;
  if(!host){say('웹사이트 탭에서 열어 주세요.');return}
  if(!await session()){say('에코디 로그인 연결이 필요합니다.');return}
  const out=await call('/items?host='+encodeURIComponent(host));
  if(!out.ok){say(out.error==='auth_required'?'에코디 로그인 연결이 필요합니다.':'금고를 불러오지 못했습니다: '+out.error);return}
  if(!out.items.length){say('이 사이트에 저장된 계정이 없습니다.');return}
  say('로그인할 계정을 고르세요.');
  for(const item of out.items){
    const li=document.createElement('li');
    const line=document.createElement('span');line.className='line';
    line.textContent=[item.display_name,item.account_label,item.login_hint].filter(Boolean).join(' · ');
    const btn=document.createElement('button');btn.type='button';btn.textContent='로그인';
    btn.addEventListener('click',()=>useItem(item,tab));
    li.append(line,btn);$('#items').append(li);
  }
}
main();
