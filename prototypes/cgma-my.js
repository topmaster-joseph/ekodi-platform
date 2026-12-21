// 청계면상인회 마이페이지(2026-12-13): 로그인 계정의 권한에 따라 메뉴를 나눠 탭으로 보이고,
// 고른 화면은 같은 출처 프레임으로 연다. 메뉴는 표시용일 뿐 — 상인회 업무 메뉴는 서버(site-chrome/access)가 역할로 계산하고,
// 각 화면·API가 서버에서 권한을 다시 확인한다.
//  - 로그인한 모든 사용자: 내 소식지 설정 · 소식지 보기
//  - 사이트 관리자(canManage): + 서비스 설정 · 소식지 관리
//  - 상인회 역할별 업무 메뉴: 서버가 준 그룹 그대로
// 프레임 안에서 이 페이지가 다시 열리면(메뉴 화면 안 링크로 다른 메뉴를 누른 경우) 바깥 창을 그 주소로 옮긴다.
if(window.top!==window.self){try{window.top.location.href=location.href}catch{}}
const SB='https://renzehysxirjilvdxacv.supabase.co';
const SB_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const TOKEN_STORAGE='sb-renzehysxirjilvdxacv-auth-token';
const TOKEN_KEY=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
const ACCESS='/workspace-api/v1/site-chrome/access?subject_key=cgma&view=my';
const ROLE={super_admin:'최고관리자',tenant_admin:'사이트 관리자',manager:'운영 담당',operator:'운영 담당',editor:'편집 담당',finance:'회계 담당',viewer:'조회'};
// 2026-12-19 회장 결정: 마이페이지 하나로 통일 — 맨 위 구분 [마이페이지] [사이트관리] [플랫폼관리 ↗(새 창)] 모두 왼쪽에 나란히.
//  - 마이페이지(첫 화면): 상인회 고유 마이페이지 — 수입·지출 총괄표 · 정회원 신청·승인 상태 · 정관 · 예산안 · 정기총회 회의 결과 · 내 소식지 설정 · 소식지 보기
//  - 사이트관리: 사이트 관리자에게 첫 줄 서비스 설정 · 소식지 관리, 이어서 상인회 업무 메뉴(서버가 역할로 계산)
//  - 플랫폼관리: 최고관리자만, 플랫폼 관리자 화면(ekodi.kr/admin)을 새 창으로 연다
// 2026-12-20 회장 지시: 마이페이지는 한눈에 — 구체적인 버튼을 바로(내 가게 연결은 보류). 버튼 안 화면에는 계정 줄·단계·안쪽 탭이 없다.
// 2026-12-21 회장 안내문(정관 · 수입·지출 · 2027년 예산안 · 회의 결과): 예산안은 그해 회계의 총괄표(연도 지정)로,
// 회의 결과는 정기총회 페이지(정회원은 전체 열람)로 바로 연다. 예산안 연도는 12월이면 다음 해, 그 밖에는 올해.
const MY_GROUP=Object.freeze({id:'mine',label:'마이페이지',items:Object.freeze([{key:'my-accounting',label:'수입·지출 총괄표',href:'/cgma/member/?embed=my&tab=accounting'},{key:'my-member',label:'정회원 신청·승인 상태',href:'/cgma/member/?embed=my'},{key:'my-bylaws',label:'상인회 정관',localBylaws:true},{key:'my-budget',label:budgetYear()+'년 예산안',href:'/cgma/member/?embed=my&tab=accounting&year='+budgetYear()},{key:'my-minutes',label:'정기총회 회의 결과',link:'/cgma/programs/assembly/2026/'},{key:'sosik-my',label:'내 소식지 설정',href:'/sosik/cgma/my'},{key:'sosik',label:'소식지 보기',href:'/sosik/cgma'}])});
// 한국 시각 기준: 12월이면 다음 해 예산안, 그 밖에는 올해 예산안.
function budgetYear(now=new Date()){const d=new Date(now.getTime()+9*3600e3);return d.getUTCFullYear()+(d.getUTCMonth()===11?1:0)}
const NEWSLETTER=Object.freeze({manage:{key:'sosik-admin',label:'소식지 관리',href:'/sosik/cgma/admin'}});
const SITE_SETTINGS=Object.freeze({key:'site-services',label:'서비스 설정',href:'/cgma/admin/services'});
// 2026-12-20 회장 지시: 관리자 화면(/cgma/admin)에만 있던 「관리자·권한」도 사이트관리 「사이트 운영」 줄로 모은다.
const SITE_MEMBERS=Object.freeze({key:'site-members',label:'관리자 · 권한',href:'/cgma/admin/members'});
const PLATFORM_ORIGIN='https://ekodi.kr';
// 별도 화면(자체 머리·바닥)인 링크 항목은 프레임이 아니라 그 주소로 이동한다. cgma.or.kr 에서는 /cgma 접두사 없이.
export function linkHref(href,host=location.hostname){return host==='cgma.or.kr'&&href.startsWith('/cgma/')?href.slice(5):href}
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
let items=[],current='',section='my',sections={my:[],site:[]};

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
// cgma.or.kr 에서는 상인회 회원 화면이 그 도메인 바로 아래(/member/)에 있으므로 프록시를 거치지 않고 직접 연다.
function embedSrc(href){const u=new URL(href,location.origin);if(u.pathname.startsWith('/cgma/admin/'))u.searchParams.set('embed','my');if(location.hostname==='cgma.or.kr'&&u.pathname.startsWith('/cgma/member/'))u.pathname=u.pathname.slice(5);return u.pathname+u.search+u.hash}
function sectionOf(key){return sections.site.some(g=>g.items.some(i=>i.key===key))?'site':'my'}
function drawSubTabs(){
  const nav=$('tabs');nav.replaceChildren();
  for(const g of sections[section]){
    const row=document.createElement('div');row.className='my-grp';
    if(section==='site'||sections[section].length>1){const label=document.createElement('span');label.textContent=g.label;row.appendChild(label)}
    for(const i of g.items){const b=document.createElement('button');b.type='button';b.className='my-tab';b.dataset.key=i.key;b.textContent=i.label;b.setAttribute('aria-selected',String(i.key===current));b.addEventListener('click',()=>select(i.key));row.appendChild(b)}
    nav.appendChild(row);
  }
}
function selectSection(next,{push=true}={}){
  if(!sections[next]?.length)next='my';
  section=next;
  for(const b of document.querySelectorAll('.my-top-tab[data-section]'))b.setAttribute('aria-selected',String(b.dataset.section===section));
  const first=sections[section].flatMap(g=>g.items)[0];
  select(first.key,{push});
}
let bylawsRequest;
async function displayBylaws(panel){
  const request=bylawsRequest=new AbortController();
  panel.textContent='현행 정관을 불러오는 중입니다.';
  const base=location.hostname==='cgma.or.kr'?'':'/cgma';
  try{
    const response=await fetch(base+'/api/resources?id=bylaws',{cache:'no-store',signal:request.signal});
    const {item}=await response.json();
    if(!response.ok||!item?.body?.trim())throw new Error();
    if(request.signal.aborted)return;
    panel.replaceChildren();
    for(const line of item.body.split(/\r?\n/)){
      const part=document.createElement(/^#|^제\d+장/.test(line)?'h3':'div');
      part.textContent=line.replace(/^#{1,4}\s+/,'');panel.append(part);
    }
  }catch{
    if(request.signal.aborted)return;
    const retry=document.createElement('button');retry.type='button';retry.className='my-tab';
    retry.textContent='다시 불러오기';retry.onclick=()=>displayBylaws(panel);
    panel.replaceChildren('정관을 불러오지 못했습니다. ',retry);
  }
}
function select(key,{push=true}={}){
  const item=items.find(i=>i.key===key)||items[0];if(!item)return;
  if(item.link){location.href=linkHref(item.link);return}
  current=item.key;
  const want=sectionOf(current);
  if(want!==section){section=want;for(const b of document.querySelectorAll('.my-top-tab[data-section]'))b.setAttribute('aria-selected',String(b.dataset.section===section))}
  drawSubTabs();
  bylawsRequest?.abort();
  const panel=$('bylawsPanel'),frame=$('view');
  panel.hidden=!item.localBylaws;
  if(item.localBylaws){
    $('frameBox').hidden=true;frame.removeAttribute('src');displayBylaws(panel);
  }else{
  const src=embedSrc(item.href);if(frame.getAttribute('src')!==src){frame.style.height='';frame.setAttribute('src',src)}
  $('frameBox').hidden=false;}
  document.title=item.label+' · 마이페이지 · 청계면상인회';
  if(push){const u=new URL(location.href);u.searchParams.set('tab',current);history.replaceState(null,'',u)}
}
// 같은 출처 프레임 높이를 내용에 맞춘다(문서 높이는 프레임 높이를 따라 커지므로 본문 자식들의 맨 아래 위치로 잰다).
function fitFrame(){
  const frame=$('view');let ro=null;
  frame.addEventListener('load',()=>{try{ro?.disconnect();const doc=frame.contentDocument,win=frame.contentWindow;if(!doc?.body)return;
    // 2026-12-19: 화면에 고정된 층(보호 워터마크 등, position:fixed)과 화면 높이(100vh)를 따라 늘어나는 바탕은 재지 않는다.
    // 재면 틀이 커질 때마다 그 층도 같이 커져 높이가 16px씩 끝없이 늘어나고, 아래 바닥(푸터)이 보이지 않았다.
    if(!doc.getElementById('ekodiMyFit')){const st=doc.createElement('style');st.id='ekodiMyFit';st.textContent='html,body{min-height:0!important;height:auto!important}body>main,body>#main,body>.layout{flex:0 0 auto!important;min-height:0!important}';(doc.head||doc.documentElement).appendChild(st)}
    const fit=()=>{let bottom=0;for(const el of doc.body.children){const pos=win.getComputedStyle(el).position;if(pos==='fixed')continue;const r=el.getBoundingClientRect();if(r.height)bottom=Math.max(bottom,r.bottom+win.scrollY)}const next=Math.max(Math.ceil(bottom)+16,Math.round(window.innerHeight*0.6));if(Math.abs((parseInt(frame.style.height)||0)-next)>4)frame.style.height=next+'px'};
    fit();ro=new ResizeObserver(fit);ro.observe(doc.body);for(const el of doc.body.children)ro.observe(el);setTimeout(fit,800)}catch{}});
}
export function menuGroups(data){
  const work=(data?.memberMenu?.groups||[]).filter(g=>g.items?.length).map(g=>({...g,items:[...g.items]}));
  const site=[...work];
  // 2026-12-19 회장 요청: 서비스설정은 「사이트관리」 버튼 바로 아래(첫 줄), 그다음 소식지 관리.
  if(data?.canManage)site.unshift({id:'site-manage',label:'사이트 운영',items:[SITE_SETTINGS,NEWSLETTER.manage,SITE_MEMBERS]});
  // The native tabs own their routes. Append only additional local tools from the access response.
  const seen=new Set(['overview','home',...site.flatMap(g=>g.items.map(i=>i.href.split('?')[0].split('/').pop()))]);
  for(const g of data?.adminHub?.groups||[]){
    const items=g.items.filter(i=>{
      if(seen.has(i.key)||!/^\/cgma\/admin\/[a-z-]+\?embed=my$/.test(i.href))return false;
      seen.add(i.key);return true;
    });
    if(items.length)site.push({...g,items});
  }
  return {my:[{...MY_GROUP,items:[...MY_GROUP.items]}],site};
}
export function initialTab(query,groups){
  const tab=query.get('tab');
  if(tab!=='site'&&tab!=='admin')return tab;
  const target=query.get('admin');
  if(!target)return 'site';
  const match=groups.site.flatMap(g=>g.items).find(i=>i.key===target||i.href==='/cgma/admin/'+target);
  return match?.key||'site';
}
export function platformAdminUrl(href){
  const path=typeof href==='string'&&href.startsWith('/')&&!href.startsWith('//')?href:'/admin/';
  return PLATFORM_ORIGIN+'/auth/?site=admin&direct=1&return_to='+encodeURIComponent(PLATFORM_ORIGIN+path);
}
// 2026-12-20 회장 지시: 맨 위 구분 [마이페이지 | 사이트관리 | 플랫폼관리]는 크게(권한에 맞는 칸 수로 같은 폭), 아래로 내려도 머리 바로 밑에 붙어 있게.
function pinTopTabs(){const head=document.querySelector('header.cgma-shared-header');if(!head||pinTopTabs.done)return;pinTopTabs.done=true;
  const set=()=>{const pos=getComputedStyle(head).position;document.documentElement.style.setProperty('--cgma-my-head',`${pos==='sticky'||pos==='fixed'?Math.ceil(head.getBoundingClientRect().height):0}px`)};
  set();try{new ResizeObserver(set).observe(head)}catch{}addEventListener('resize',set,{passive:true})}
function render(data,user){
  const menu=data.memberMenu||{};sections=menuGroups(data);items=[...sections.my,...sections.site].flatMap(g=>g.items);
  const role=data.platformAdmin?'최고관리자':(menu.role&&ROLE[menu.role]?ROLE[menu.role]:'회원');
  $('whoName').textContent=user?.email||'';$('whoRole').textContent='· '+role;
  const top=$('topTabs');top.replaceChildren();
  const tab=(id,label,badge)=>{const b=document.createElement('button');b.type='button';b.className='my-top-tab';b.dataset.section=id;b.setAttribute('role','tab');b.setAttribute('aria-selected','false');b.textContent=label;if(badge){const s=document.createElement('span');s.className='my-badge';s.textContent=badge;b.appendChild(s)}b.addEventListener('click',()=>selectSection(id));top.appendChild(b)};
  // 2026-12-19 회장 요청: 마이페이지 버튼에는 등급(최고관리자 등) 문구를 붙이지 않는다(등급은 위 계정 줄에 보인다).
  tab('my','마이페이지');
  if(sections.site.length)tab('site','사이트관리');
  if(data.platformAdmin){const a=document.createElement('a');a.className='my-top-tab my-top-link';a.textContent='플랫폼관리 ↗';a.href=platformAdminUrl(menu.platformAdminHref);a.target='_blank';a.rel='noopener';a.setAttribute('aria-label','플랫폼관리 (새 창)');top.appendChild(a)}
  top.style.setProperty('--my-top-n',String(top.children.length));pinTopTabs();
  show('home');
  const wanted=initialTab(params,sections);
  if(wanted&&items.some(i=>i.key===wanted))select(wanted,{push:true});
  else if(wanted==='site'||wanted==='admin'||params.get('section')==='site')selectSection('site',{push:true});
  else selectSection('my',{push:false});
}
function signedOut(){const href=loginUrl();$('loginBtn').href=href;$('authBtn').href=href;$('authBtn').textContent='Google 로그인';show('login')}
async function boot(){
  if(window.top!==window.self)return;
  try{await consumeHandoff()}catch(error){$('errorText').textContent=error.message;show('error');return}
  const s=session();
  if(!s){signedOut();return}
  // 2026-12-19 회장 요청: 「더보기」 속 마이페이지 대신 로그아웃 앞에 사용자 이름(→ 마이페이지).
  const meta=s.user?.user_metadata||{};const who=String(meta.full_name||meta.name||'').trim()||String(s.user?.email||'').split('@')[0]||'마이페이지';
  const me=$('myUserLink');if(me){me.textContent=who.slice(0,20);me.setAttribute('aria-label',who.slice(0,20)+' 마이페이지');me.hidden=false}
  const auth=$('authBtn');auth.textContent='로그아웃';auth.href='/cgma/';auth.addEventListener('click',e=>{e.preventDefault();try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i)||'';if(TOKEN_KEY.test(k))localStorage.removeItem(k)}}catch{}location.href='/cgma/'});
  try{
    const r=await fetch(ACCESS,{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
    if(r.status===401){signedOut();return}
    const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||('오류 '+r.status));
    render(data,s.user);
  }catch(error){$('errorText').textContent=error?.message||'네트워크 오류';show('error')}
}
// 머리 「더보기」: 사용자 화면(/cgma/)과 같은 추가 메뉴를 연다(사용자 화면의 구획 전환 스크립트 없이 링크로 이동).
function moreMenu(){
  const toggle=$('cgmaMoreToggle'),menu=$('cgmaMoreMenu');if(!toggle||!menu)return;
  const set=open=>{menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
    if(open){const header=toggle.closest('header');if(header){const r=header.getBoundingClientRect(),t=toggle.getBoundingClientRect(),w=menu.getBoundingClientRect().width;menu.style.left=Math.max(8,Math.min(t.right-r.left-w,r.width-w-8))+'px';menu.style.right='auto';menu.style.top=(t.bottom-r.top+4)+'px';}}};
  toggle.addEventListener('click',()=>set(menu.hidden));
  document.addEventListener('click',e=>{if(!e.target.closest('#cgmaMoreMenu,#cgmaMoreToggle'))set(false);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){set(false);toggle.focus();}});
}
moreMenu();fitFrame();boot();
