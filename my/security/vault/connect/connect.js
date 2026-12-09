import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// Hands the current My EKODI session to the pinned EKODI vault extension only.
export const EKODI_VAULT_EXTENSION_ID='paklchpkapfiaanegpmnnaglfnkmbjlm';
const cfg=window.EKODI_MY_CONFIG||{};
const status=t=>{document.querySelector('#connectStatus').textContent=t};
const sb=cfg.supabaseUrl&&cfg.supabasePublishableKey?createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{persistSession:true,detectSessionInUrl:true}}):null;
const fresh=new URLSearchParams(location.search).get('fresh')==='1';

function authTarget(){
  const target=new URL(cfg.authUrl||'https://ekodi.kr/auth/?site=my');
  target.searchParams.set('site','my');
  const back=new URL(location.href);back.hash='';back.searchParams.delete('fresh');back.searchParams.set('after','1');
  target.searchParams.set('return_to',back.toString());
  return target.toString();
}
async function handoff(){
  const params=new URLSearchParams(location.hash.slice(1));
  const token=params.get('ekodi_token');
  if(!token)return false;
  const {error}=await sb.auth.verifyOtp({token_hash:token,type:params.get('ekodi_type')||'email'});
  history.replaceState({},document.title,location.pathname+location.search);
  return !error;
}
async function main(){
  if(!sb){status('운영 데이터가 연결되지 않았습니다.');return}
  if(!globalThis.chrome?.runtime?.sendMessage){status('EKODI 계정금고 확장 프로그램이 설치된 크롬·엣지에서 열어 주세요.');return}
  await handoff().catch(()=>false);
  let {data}=await sb.auth.getSession();
  if(fresh&&data.session){await sb.auth.signOut();data={session:null}}
  if(!data.session){status('에코디 로그인으로 이동합니다…');location.assign(authTarget());return}
  chrome.runtime.sendMessage(EKODI_VAULT_EXTENSION_ID,{type:'ekodi-vault-session',accessToken:data.session.access_token,expiresAt:data.session.expires_at},(reply)=>{
    if(chrome.runtime.lastError||!reply?.ok){status('확장 프로그램에 연결하지 못했습니다. 설치 여부를 확인해 주세요.');return}
    status('연결되었습니다. 이 창을 닫고 로그인할 사이트에서 확장 프로그램을 눌러 주세요.');
    setTimeout(()=>window.close(),2500);
  });
}
main();
