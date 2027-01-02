(()=>{
'use strict';
// SITE-MY-DEDICATED-MENU-001 (2026-12-12): 사이트 마이페이지에 「내 전용메뉴」를 권한별로 보인다.
// 화면 표시용일 뿐 권한이 아니다 — 메뉴 목록은 서버(site-chrome/access)가 로그인 계정의 역할로 계산하고,
// 각 목적지 화면·API가 서버에서 권한을 다시 확인한다. 최고관리자 전용 메뉴는 섞지 않고 「전체관리」 한 줄로만 연결한다.
if(window.__EKODI_SITE_MEMBER_MENU_BOOTED)return;
window.__EKODI_SITE_MEMBER_MENU_BOOTED=true;
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const SITE_ACCESS='https://ekodi.kr/workspace-api/v1/site-chrome/access';
const PLATFORM_ADMIN_ENTRY='/auth/?site=admin&direct=1&return_to='+encodeURIComponent('https://ekodi.kr/admin/');
const PATH_SUBJECT={ekodichurch:'ekodi-church',church:'ekodi-church',ekodimission:'ekodimission',mission:'ekodimission',cgma:'cgma',ekodibiz:'ekodi-biz',biz:'ekodi-biz',mnubiz:'mnubiz',jubilee:'jubilee',open:'open'};
// EKODI-PARTICIPATION-001: 참여현황(모든 회원)·참여관리(사이트 관리자·최고관리자) — QR 출석 모듈과 같은 사이트 구분.
const CHECKIN_SITE={'ekodi-church':'church',ekodimission:'mission',cgma:'cgma','ekodi-biz':'biz',mnubiz:'mnubiz',jubilee:'jubilee',open:'open'};
const CHECKIN_TENANT={church:'ekodi-church',mission:'ekodimission',cgma:'cheonggye',biz:'ekodibiz',mnubiz:'mnubiz',jubilee:'jubilee',open:'open'};
const SUBJECTS=new Set(Object.values(PATH_SUBJECT));
const ANCHOR='site-member-menu';
// MYPAGE-MEMBER-ONLY-001 (2026-12-20 소유자 지시): 마이페이지에서는 관리자라도 회원 화면만 보인다.
// 전용(관리) 메뉴·참여관리·사이트관리/전체관리 바로가기는 마이페이지의 「사이트관리」 탭과 플랫폼관리에서만 연다.
function onMyPage(){
  const parts=location.pathname.split('/').filter(Boolean).map(part=>part.toLowerCase());
  return parts[0]==='my'||(parts.length===2&&(parts[1]==='my'||parts[1]==='mypage'));
}
function subject(){
  const parts=location.pathname.split('/').filter(Boolean).map(part=>part.toLowerCase());
  if(parts[0]==='my'){const site=String(new URLSearchParams(location.search).get('site')||'').toLowerCase();return SUBJECTS.has(site)?site:PATH_SUBJECT[site]||'';}
  if(parts.length===2&&(parts[1]==='my'||parts[1]==='mypage'))return PATH_SUBJECT[parts[0]]||'';
  const explicit=document.querySelector('[data-ekodi-site-member-menu]')?.getAttribute('data-ekodi-site-member-menu')||'';
  return SUBJECTS.has(explicit)?explicit:'';
}
function session(){
  if(location.origin!=='https://ekodi.kr')return null;
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null');const s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&s?.user?.id&&Number(s.expires_at)*1000>Date.now()+15_000)return s;
    }
  }catch{}
  return null;
}
function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
function link(text,href,kind){const a=el('a','ekodi-member-menu__link',text);a.href=href;if(kind)a.dataset.ekodiMemberMenu=kind;return a;}
function host(){
  let node=document.querySelector('[data-ekodi-site-member-menu]');
  if(node)return node;
  node=el('section','ekodi-member-menu');node.dataset.ekodiSiteMemberMenu=subject();
  const main=document.querySelector('main');if(!main)return null;
  const hero=main.querySelector(':scope > .hero, :scope > section');
  if(hero)hero.after(node);else main.prepend(node);
  return node;
}
function ensureStyle(){
  if(document.querySelector('link[data-ekodi-member-menu-style]'))return;
  const css=document.createElement('link');css.rel='stylesheet';css.href='/shell/site-member-menu.css?v=20261213-1';css.dataset.ekodiMemberMenuStyle='v1';
  (document.head||document.documentElement).append(css);
}
async function presence(tenant,query,token){
  try{const r=await fetch('/checkin/api?tenant='+encodeURIComponent(tenant)+query,{headers:{authorization:'Bearer '+token},cache:'no-store',credentials:'omit'});
    return {status:r.status,data:r.ok?await r.json():null};}catch{return {status:0,data:null};}
}
// 참여현황·참여관리 카드. 숫자는 서버가 로그인 계정 본인(현황)·관리 권한(관리)으로만 계산한다.
async function participation(site,s){
  const key=CHECKIN_SITE[site];if(!key)return null;const tenant=CHECKIN_TENANT[key];
  const [mine,manage]=await Promise.all([presence(tenant,'&mine=1',s.access_token),onMyPage()?Promise.resolve({status:0,data:null}):presence(tenant,'&overview=1',s.access_token)]);
  const wrap=el('section','ekodi-member-menu__participation');wrap.dataset.ekodiParticipation=key;
  wrap.append(el('h2','ekodi-member-menu__title','참여'));
  const grid=el('div','ekodi-member-menu__grid');
  const status=el('section','ekodi-member-menu__group');status.dataset.ekodiParticipationCard='status';
  status.append(el('h3','ekodi-member-menu__group-title','참여현황'));
  const year=new Date().getFullYear();
  if(mine.status===200&&mine.data){
    const a=(mine.data.attendances||[]).filter(x=>new Date(x.starts_at).getTime()<=Date.now()&&new Date(x.starts_at).getFullYear()===year).length;
    const p=(mine.data.requests||[]).filter(x=>x.state==='pending').length;
    status.append(el('p','ekodi-member-menu__note',year+'년 참여 '+a+'회 · 승인 대기 '+p+'건'));
  }else status.append(el('p','ekodi-member-menu__note','QR로 출석하면 관리자 승인 후 참여현황에 반영됩니다.'));
  const sl=el('div','ekodi-member-menu__items');sl.append(link('내 참여현황','/checkin/my?site='+key,'participation-status'),link('QR로 출석하기','/checkin?site='+key,'participation-checkin'));
  status.append(sl);grid.append(status);
  if(manage.status===200&&manage.data){
    const card=el('section','ekodi-member-menu__group');card.dataset.ekodiParticipationCard='manage';
    card.append(el('h3','ekodi-member-menu__group-title','참여관리'));
    const open=(manage.data.open||[]);
    card.append(el('p','ekodi-member-menu__note','열린 모임 '+open.length+'개 · 승인 대기 '+Number(manage.data.pending_total||0)+'건'));
    const ml=el('div','ekodi-member-menu__items');ml.append(link('참여관리 열기 (QR·승인)','/checkin/manage?site='+key,'participation-manage'));
    card.append(ml);grid.append(card);
  }
  wrap.append(grid);
  return {node:wrap,manage:manage.status===200};
}
function render(node,data,extra){
  const menu=data?.memberMenu||null;
  node.id=node.id||ANCHOR;node.classList.add('ekodi-member-menu');node.setAttribute('aria-label','내 전용메뉴');
  const memberOnly=onMyPage();
  const groups=!memberOnly&&Array.isArray(menu?.groups)?menu.groups:[];
  const parts=[];
  if(groups.length){
    const head=el('div','ekodi-member-menu__head');
    head.append(el('h2','ekodi-member-menu__title',(menu.label?menu.label+' ':'')+'전용메뉴'),el('p','ekodi-member-menu__note','로그인한 계정의 권한에 맞는 업무만 보입니다.'));
    parts.push(head);
    const grid=el('div','ekodi-member-menu__grid');
    for(const group of groups){
      const card=el('section','ekodi-member-menu__group');card.dataset.ekodiMemberMenuGroup=String(group.id||'');
      card.append(el('h3','ekodi-member-menu__group-title',String(group.label||'')));
      const list=el('div','ekodi-member-menu__items');
      for(const entry of group.items||[]){const href=String(entry.href||'');if(href.startsWith('/')&&!href.startsWith('//'))list.append(link(String(entry.label||''),href,String(entry.key||'')));}
      card.append(list);grid.append(card);
    }
    parts.push(grid);
  }
  const tools=el('div','ekodi-member-menu__tools');
  if(!memberOnly&&data?.canManage===true&&typeof data.adminUrl==='string'&&data.adminUrl.startsWith('/'))tools.append(link('사이트관리',data.adminUrl.includes('?')?data.adminUrl:data.adminUrl+'/services','site-admin'));
  // 최고관리자 전용 메뉴는 사이트 마이페이지에 섞지 않고 최고관리자 전용 페이지로만 연결한다.
  if(!memberOnly&&data?.platformAdmin===true)tools.append(link('최고관리자 전용 · 전체관리',PLATFORM_ADMIN_ENTRY,'platform-admin'));
  if(tools.childNodes.length)parts.push(tools);
  dedupeTools(tools);
  if(extra?.node)parts.unshift(extra.node);
  node.replaceChildren(...parts);
  node.hidden=!parts.length;
  // 사이트 마이페이지(예: 교회 「담당 업무」 탭)가 표시 여부를 정하도록 알린다.
  try{window.dispatchEvent(new CustomEvent('ekodi:site-member-menu',{detail:{subject:subject(),count:groups.length,tools:[...tools.querySelectorAll('a')].filter(a=>!a.hidden).length,participation:Boolean(extra?.node),participationManage:Boolean(extra?.manage)}}));}catch{}
  if(location.hash==='#'+ANCHOR&&parts.length)requestAnimationFrame(()=>node.scrollIntoView({block:'start'}));
}
// The shared header already carries 「사이트관리」·「전체관리」. Hide the same buttons here only while a visible
// header link with that label exists, so sites without them in their header keep this way in.
const TOOL_LABEL={'site-admin':/사이트관리/,'platform-admin':/전체관리/};
let toolHeaderObserver=null;
function headerHasLabel(re){
  for(const a of document.querySelectorAll('header a, header button')){
    if(a.closest('[data-ekodi-member-menu],.ekodi-member-menu'))continue;
    const r=a.getBoundingClientRect();
    if(r.width>0&&r.height>0&&re.test(a.textContent||''))return true;
  }
  return false;
}
let currentTools=null;
function applyToolDedupe(){
  const tools=currentTools;if(!tools||!tools.isConnected)return;
  let shown=0;
  for(const a of tools.querySelectorAll('a')){const re=TOOL_LABEL[a.dataset.ekodiMemberMenu||''];const dup=Boolean(re&&headerHasLabel(re));a.hidden=dup;a.style.display=dup?'none':'';if(!dup)shown++;}
  tools.hidden=shown===0;tools.style.display=shown===0?'none':'';
}
function dedupeTools(tools){
  currentTools=tools;applyToolDedupe();
  const header=document.querySelector('header');
  if(header&&!toolHeaderObserver){toolHeaderObserver=new MutationObserver(()=>requestAnimationFrame(applyToolDedupe));toolHeaderObserver.observe(header,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style']});}
}
let lastKey='';
async function run(){
  const site=subject();if(!site)return;
  const s=session();const key=(s?.user?.id||'-')+':'+site;
  if(key===lastKey)return;lastKey=key;
  if(!s){const existing=document.querySelector('[data-ekodi-site-member-menu]');if(existing){existing.replaceChildren();existing.hidden=true;}try{window.dispatchEvent(new CustomEvent('ekodi:site-member-menu',{detail:{subject:site,count:0,tools:0}}));}catch{}return;}
  try{
    const url=new URL(SITE_ACCESS);url.searchParams.set('subject_key',site);
    const [response,extra]=await Promise.all([
      fetch(url,{headers:{authorization:'Bearer '+s.access_token},cache:'no-store',credentials:'omit'}).catch(()=>null),
      participation(site,s).catch(()=>null)]);
    const data=response&&response.ok?await response.json():null;
    const node=host();if(!node)return;ensureStyle();render(node,data,extra);
  }catch{lastKey='';try{window.dispatchEvent(new CustomEvent('ekodi:site-member-menu',{detail:{subject:site,count:0,tools:0,error:true}}));}catch{}}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
window.addEventListener('storage',event=>{if(!event.key||TOKEN_KEY.test(event.key))run();});
window.addEventListener('ekodi:auth-state',()=>{lastKey='';run();});
})();
