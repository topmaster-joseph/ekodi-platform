// 청계면상인회 마이페이지(2026-12-13): 로그인 계정의 권한에 따라 메뉴를 나눠 탭으로 보이고,
// 고른 화면은 같은 출처 프레임으로 연다. 메뉴는 표시용일 뿐 — 상인회 업무 메뉴는 서버(site-chrome/access)가 역할로 계산하고,
// 각 화면·API가 서버에서 권한을 다시 확인한다.
//  - 로그인한 모든 사용자: 내 소식지 설정 · 소식지 보기
//  - 사이트 관리자(canManage): + 소식지 발행·관리
//  - 상인회 역할별 업무 메뉴: 서버가 준 그룹 그대로
// 프레임 안에서 이 페이지가 다시 열리면(메뉴 화면 안 링크로 다른 메뉴를 누른 경우) 바깥 창을 그 주소로 옮긴다.
import { deliberationMenu,renderDeliberation } from '/cgma/my/deliberation.js';
if(window.top!==window.self){try{window.top.location.href=location.href}catch{}}
const SB='https://renzehysxirjilvdxacv.supabase.co';
const SB_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const TOKEN_STORAGE='sb-renzehysxirjilvdxacv-auth-token';
const TOKEN_KEY=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
const ACCESS='/workspace-api/v1/site-chrome/access?subject_key=cgma';
const ROLE={super_admin:'최고관리자',tenant_admin:'사이트 관리자',manager:'운영 담당',operator:'운영 담당',editor:'편집 담당',finance:'회계 담당',viewer:'조회'};
const NEWSLETTER=Object.freeze({
  member:{id:'mine',label:'내 메뉴',items:[{key:'sosik-my',label:'내 소식지 설정',href:'/sosik/cgma/my'},{key:'sosik',label:'소식지 보기',href:'/sosik/cgma'}]},
  manage:{key:'sosik-admin',label:'소식지 발행·관리',href:'/sosik/cgma/admin'},
});
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
let items=[],current='',delibToken='',delibController=null;
function clearDeliberation(){delibController?.abort();delibController=null;const p=$('delibPanel');if(p){p.replaceChildren();p.hidden=true}}
window.addEventListener('pagehide',clearDeliberation);
window.addEventListener('storage',e=>{if(!e.key||TOKEN_KEY.test(e.key)){clearDeliberation();if(current.startsWith('delib-'))location.reload()}});

// 상인회 머리의 메뉴 버튼(휴대폰): 사용자 화면과 같은 열고 닫기.
(function menuToggle(){const btn=document.querySelector('.menu-btn'),nav=$('nav');if(!btn||!nav)return;btn.addEventListener('click',()=>{const open=btn.getAttribute('aria-expanded')!=='true';btn.setAttribute('aria-expanded',String(open));nav.classList.toggle('open',open);document.body.classList.toggle('menu-open',open)})})();

function loginUrl(){const u=new URL('/auth/',location.origin);u.searchParams.set('site','cgma');u.searchParams.set('direct','1');u.searchParams.set('return_to',location.href.split('#')[0]);return u.pathname+u.search}
function session(){
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;const raw=JSON.parse(localStorage.getItem(key)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.access_token&&Number(s.expires_at)*1000>Date.now()+15000)return s}}catch{}
  return null;
}
// 에코디 통합 로그인에서 돌아올 때(#ekodi_token) 세션으로 바꿔 사이트 공통 저장소에 둔다(상인회 사용자 화면과 같은 방식).
async function consumeHandoff(){
  const h=new URLSearchParams(location.hash.slice(1));const token=h.get('ekodi_token');if(!token)return;
  history.replaceState(null,'',location.pathname+location.search);
  const r=await fetch(SB+'/auth/v1/verify',{method:'POST',headers:{apikey:SB_KEY,'content-type':'application/json'},body:JSON.stringify({token_hash:token,type:h.get('ekodi_type')||'email'})});
  const d=await r.json().catch(()=>({}));if(!r.ok||!d.access_token)throw new Error('로그인 연결이 만료되었습니다. 다시 로그인해 주세요.');
  const s={access_token:d.access_token,refresh_token:d.refresh_token,token_type:d.token_type||'bearer',expires_in:d.expires_in,expires_at:d.expires_at||Math.floor(Date.now()/1000)+Number(d.expires_in||3600),user:d.user||{}};
  try{localStorage.setItem(TOKEN_STORAGE,JSON.stringify(s))}catch{}
}
function show(id){for(const x of ['loading','login','home','error'])$(x).hidden=x!==id}
function embedSrc(href){const u=new URL(href,location.origin);if(u.pathname.startsWith('/cgma/admin/'))u.searchParams.set('embed','my');return u.pathname+u.search+u.hash}
function myLink(label,href){const a=document.createElement('a');a.textContent=label;a.href=href;$('myLinks').appendChild(a)}
function select(key,{push=true}={}){
  if(key.startsWith('delib-')&&!items.some(i=>i.key===key)){clearDeliberation();$('frameBox').hidden=true;const p=$('delibPanel');p.hidden=false;p.textContent='이 메뉴는 현재 계정의 정회원 또는 직책 권한 확인이 필요합니다.';return}
  const item=items.find(i=>i.key===key)||items[0];if(!item)return;current=item.key;
  for(const b of document.querySelectorAll('.my-tab'))b.setAttribute('aria-selected',String(b.dataset.key===current));
  clearDeliberation();const frame=$('view');
  if(item.local){$('frameBox').hidden=true;frame.removeAttribute('src');const panel=$('delibPanel');panel.hidden=false;delibController=new AbortController();renderDeliberation(panel,item.key,delibToken,delibController.signal)}else{const src=embedSrc(item.href);if(frame.getAttribute('src')!==src){frame.style.height='';frame.setAttribute('src',src)}$('frameBox').hidden=false}
  document.title=item.label+' · 마이페이지 · 청계면상인회';
  if(push){const u=new URL(location.href);u.searchParams.set('tab',current);history.replaceState(null,'',u)}
}
// 같은 출처 프레임 높이를 내용에 맞춘다(문서 높이는 프레임 높이를 따라 커지므로 본문 자식들의 맨 아래 위치로 잰다).
function fitFrame(){
  const frame=$('view');let ro=null;
  frame.addEventListener('load',()=>{try{ro?.disconnect();const doc=frame.contentDocument,win=frame.contentWindow;if(!doc?.body)return;
    const fit=()=>{let bottom=0;for(const el of doc.body.children){const r=el.getBoundingClientRect();if(r.height)bottom=Math.max(bottom,r.bottom+win.scrollY)}const next=Math.max(Math.ceil(bottom)+16,Math.round(window.innerHeight*0.6));if(Math.abs((parseInt(frame.style.height)||0)-next)>4)frame.style.height=next+'px'};
    fit();ro=new ResizeObserver(fit);ro.observe(doc.body);for(const el of doc.body.children)ro.observe(el);setTimeout(fit,800)}catch{}});
}
export function menuGroups(data){
  const work=(data?.memberMenu?.groups||[]).filter(g=>g.items?.length);
  const mine={...NEWSLETTER.member,items:[...NEWSLETTER.member.items]};
  if(data?.canManage)mine.items.push(NEWSLETTER.manage);
  return [mine,...(data?.deliberationGroup?[data.deliberationGroup]:[]),...work];
}
function render(data,user){
  const menu=data.memberMenu||{};const groups=menuGroups(data);items=groups.flatMap(g=>g.items);
  $('whoName').textContent=user?.email||'';
  $('whoRole').textContent=data.platformAdmin?'· 최고관리자':(menu.role&&ROLE[menu.role]?'· '+ROLE[menu.role]:'· 회원');
  myLink('내 가게','/cgma/member/');
  if(data.canManage)myLink('사이트관리','/cgma/admin/services');
  if(data.platformAdmin&&menu.platformAdminHref)myLink('전체관리',menu.platformAdminHref);
  const nav=$('tabs');nav.replaceChildren();
  for(const g of groups){
    const row=document.createElement('div');row.className='my-grp';const label=document.createElement('span');label.textContent=g.label;row.appendChild(label);
    for(const i of g.items){const b=document.createElement('button');b.type='button';b.className='my-tab';b.dataset.key=i.key;b.textContent=i.label;b.setAttribute('aria-selected','false');b.addEventListener('click',()=>select(i.key));row.appendChild(b)}
    nav.appendChild(row);
  }
  show('home');
  select(params.get('tab')||items[0].key,{push:Boolean(params.get('tab'))});
}
function signedOut(){const href=loginUrl();$('loginBtn').href=href;$('authBtn').href=href;$('authBtn').textContent='Google 로그인';show('login')}
async function boot(){
  if(window.top!==window.self)return;
  try{await consumeHandoff()}catch(error){$('errorText').textContent=error.message;show('error');return}
  const s=session();
  if(!s){signedOut();return}
  const auth=$('authBtn');auth.textContent='로그아웃';auth.href='/cgma/';auth.addEventListener('click',e=>{e.preventDefault();try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i)||'';if(TOKEN_KEY.test(k))localStorage.removeItem(k)}}catch{}location.href='/cgma/'});
  try{
    const r=await fetch(ACCESS,{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
    if(r.status===401){signedOut();return}
    const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||('오류 '+r.status));
    delibToken=s.access_token;data.deliberationGroup=await deliberationMenu(delibToken);
    render(data,s.user);
  }catch(error){$('errorText').textContent=error?.message||'네트워크 오류';show('error')}
}
fitFrame();boot();
