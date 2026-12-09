/* EKODI Print · 최고관리자 인쇄주문 탭 영역.
   Reuses the existing RLS-scoped sections (owner workspace, private design library,
   order history/operator panels). It only rearranges them into tabs after the
   server confirms is_platform_admin(); all reads and writes stay server-authorised. */
'use strict';
(()=>{
const $=id=>document.getElementById(id);
const root=$('adminPrintOrder');
if(!root)return;
const path=location.pathname.replace(/index\.html$/,'');
if(path!=='/print/'||document.body.dataset.printView)return;
const API='https://renzehysxirjilvdxacv.supabase.co',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',SESSION='sb-renzehysxirjilvdxacv-auth-token';
const KINDS=Object.freeze({cards:'명함',banners:'현수막',flyers:'전단지·초대장',posters:'포스터',stickers:'스티커',booklets:'리플릿·책자',others:'기타 인쇄물',status:'주문 및 견적 현황'});
const uuid=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'');
function session(){try{const raw=JSON.parse(localStorage.getItem(SESSION)||'null'),s=raw?.currentSession||raw?.session||raw;if(!uuid(s?.user?.id)||!s?.access_token||Number(s.expires_at||0)*1000<Date.now()+30000)return null;return {id:s.user.id,token:s.access_token};}catch{return null}}
let mounted=false,activeUser='';
function set(id,value){const e=$(id);if(!e||value===undefined)return;if([...(e.options||[])].some(o=>o.value===value)||e.tagName==='INPUT'){e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));}}
function select(kind){
 if(!KINDS[kind])kind='banners';
 for(const b of root.querySelectorAll('[data-admin-print-tab]')){const on=b.dataset.adminPrintTab===kind;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;}
 const status=kind==='status',others=kind==='others';
 root.dataset.mode=status?'status':'design';
 $('adminPrintOthers').hidden=!others;
 const create=$('adminPrintCreate');create.hidden=status||others;
 if(!status&&!others){create.href='/print/'+kind+'/';create.textContent='＋ 신규 '+KINDS[kind]+' 시안 제작';}
 if(!status){
  const k=others?'':kind;
  set('printDesignFilter',k);
  if(!others){set('printDesignKind',kind);set('ownerPrintKind',kind);}
 }
 try{history.replaceState(null,'','#print-'+kind);}catch{}
}
function mount(){
 if(mounted)return;mounted=true;
 const design=$('adminPrintDesignPane'),status=$('adminPrintStatusPane'),shared=$('adminPrintShared');
 for(const id of ['printDesignLibrary','ownerPrintWorkspace'])if($(id))design.append($(id));
 const dash=document.querySelector('section[aria-labelledby="dashboardTitle"]');
 for(const node of [dash,$('managerActivationPanel'),$('operatorPanel')])if(node)status.append(node);
 if($('orderPanel'))shared.append($('orderPanel'));
 root.hidden=false;document.body.dataset.printAdmin='1';
 const fromHash=(location.hash.match(/^#print-([a-z]+)$/)||[])[1];
 select(fromHash&&KINDS[fromHash]?fromHash:'banners');
}
root.addEventListener('click',e=>{const b=e.target.closest('[data-admin-print-tab]');if(b)select(b.dataset.adminPrintTab);});
root.addEventListener('keydown',e=>{const b=e.target.closest('[data-admin-print-tab]');if(!b||!['ArrowRight','ArrowLeft'].includes(e.key))return;const all=[...root.querySelectorAll('[data-admin-print-tab]')],i=all.indexOf(b),n=all[(i+(e.key==='ArrowRight'?1:all.length-1))%all.length];n.focus();select(n.dataset.adminPrintTab);});
async function check(){
 const a=session();
 if(!a){if(mounted)location.reload();return;}
 if(mounted&&activeUser&&activeUser!==a.id){location.reload();return;}
 try{
  const r=await fetch(API+'/rest/v1/rpc/is_platform_admin',{method:'POST',headers:{apikey:KEY,authorization:'Bearer '+a.token,'content-type':'application/json'},body:'{}',cache:'no-store'});
  const ok=r.ok&&(await r.json())===true;
  if(session()?.id!==a.id)return;
  if(ok){activeUser=a.id;mount();}else if(mounted)location.reload();
 }catch{}
}
window.addEventListener('storage',e=>{if(e.key===SESSION||e.key===null)check();});
check();
})();
