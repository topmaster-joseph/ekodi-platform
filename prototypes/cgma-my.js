// 청계면상인회 마이페이지(2026-12-13): 로그인 계정의 권한에 맞는 상인회 업무 메뉴를 탭으로 보이고,
// 고른 메뉴 화면을 같은 출처 프레임(?embed=my)으로 연다. 메뉴는 표시용일 뿐 — 서버(site-chrome/access)가 역할로 계산하고,
// 각 화면·API가 서버에서 권한을 다시 확인한다.
// 프레임 안에서 이 페이지가 다시 열리면(메뉴 화면 안 링크로 다른 메뉴를 누른 경우) 바깥 창을 그 주소로 옮긴다.
if(window.top!==window.self){try{window.top.location.href=location.href}catch{}}
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const ACCESS='/workspace-api/v1/site-chrome/access?subject_key=cgma';
const ROLE={super_admin:'최고관리자',tenant_admin:'사이트 관리자',manager:'운영 담당',operator:'운영 담당',editor:'편집 담당',finance:'회계 담당',viewer:'조회'};
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
let items=[],current='';
function session(){
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;const raw=JSON.parse(localStorage.getItem(key)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.access_token&&Number(s.expires_at)*1000>Date.now()+15000)return s}}catch{}
  return null;
}
function show(id){for(const x of ['loading','login','home','error'])$(x).hidden=x!==id}
function embedSrc(href){const u=new URL(href,location.origin);u.searchParams.set('embed','my');return u.pathname+u.search+u.hash}
function act(label,href){const a=document.createElement('a');a.textContent=label;a.href=href;$('acts').appendChild(a)}
function select(key,{push=true}={}){
  const item=items.find(i=>i.key===key)||items[0];if(!item)return;current=item.key;
  for(const b of document.querySelectorAll('.tab'))b.setAttribute('aria-selected',String(b.dataset.key===current));
  const frame=$('view');const src=embedSrc(item.href);if(frame.getAttribute('src')!==src)frame.setAttribute('src',src);
  $('frameBox').hidden=false;document.title=item.label+' · 마이페이지 · 청계면상인회';
  if(push){const u=new URL(location.href);u.searchParams.set('tab',current);history.replaceState(null,'',u)}
}
// 같은 출처 프레임 높이를 내용에 맞춘다(안 되면 최소 높이 70vh 유지).
function fitFrame(){
  const frame=$('view');let ro=null;
  // 내용 높이 = 본문 자식들의 맨 아래 위치(문서 높이는 프레임 높이를 따라 커지므로 쓰지 않는다 — 무한 증가 방지).
  frame.addEventListener('load',()=>{try{ro?.disconnect();const doc=frame.contentDocument,win=frame.contentWindow;if(!doc?.body)return;
    const fit=()=>{let bottom=0;for(const el of doc.body.children){const r=el.getBoundingClientRect();if(r.height)bottom=Math.max(bottom,r.bottom+win.scrollY)}const h=Math.ceil(bottom)+16;const next=Math.max(h,Math.round(window.innerHeight*0.6));if(Math.abs((parseInt(frame.style.height)||0)-next)>4)frame.style.height=next+'px'};
    fit();ro=new ResizeObserver(fit);ro.observe(doc.body);for(const el of doc.body.children)ro.observe(el);setTimeout(fit,800)}catch{}});
}
function render(menu,data,user){
  const groups=(menu?.groups||[]).filter(g=>g.items?.length);items=groups.flatMap(g=>g.items);
  $('whoName').textContent=user?.email||'';
  $('whoRole').textContent=data.platformAdmin?'· 최고관리자':(menu?.role&&ROLE[menu.role]?'· '+ROLE[menu.role]:'');
  $('whoNote').textContent=items.length?'메뉴를 누르면 이 화면 안에서 열립니다':'';
  act('내 가게','/cgma/member/');
  if(data.canManage&&data.adminUrl)act('사이트관리','/cgma/admin/services');
  if(data.platformAdmin&&menu?.platformAdminHref)act('전체관리',menu.platformAdminHref);
  const nav=$('tabs');nav.replaceChildren();
  for(const g of groups){
    const row=document.createElement('div');row.className='grp';const label=document.createElement('span');label.textContent=g.label;row.appendChild(label);
    for(const i of g.items){const b=document.createElement('button');b.type='button';b.className='tab';b.dataset.key=i.key;b.textContent=i.label;b.setAttribute('aria-selected','false');b.addEventListener('click',()=>select(i.key));row.appendChild(b)}
    nav.appendChild(row);
  }
  nav.hidden=!items.length;$('empty').hidden=Boolean(items.length);
  show('home');
  if(items.length)select(params.get('tab')||items[0].key,{push:Boolean(params.get('tab'))});
}
async function boot(){
  if(window.top!==window.self)return;
  const s=session();
  if(!s){$('loginBtn').href='/auth/?site=my&return_to='+encodeURIComponent(location.href);show('login');return}
  try{
    const r=await fetch(ACCESS,{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
    if(r.status===401){$('loginBtn').href='/auth/?site=my&return_to='+encodeURIComponent(location.href);show('login');return}
    const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||('오류 '+r.status));
    render(data.memberMenu,data,s.user);
  }catch(error){$('errorText').textContent=error?.message||'네트워크 오류';show('error')}
}
fitFrame();boot();
