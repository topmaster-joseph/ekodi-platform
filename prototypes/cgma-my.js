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
// 예산안 연도는 12월이면 다음 해, 그 밖에는 올해.
// 2026-12-23 회장 지시: 홈페이지는 일반인용, 개인 맞춤 내용은 마이페이지 탭으로 — 「회의록」(임원이 함께 쓰고 회장이 승인한 결정 사항, 일자별)과
// 「회원 안내」(회비·소통방·생활 안내, 홈페이지에서 옮김). 회의록 작성·승인은 사이트관리 「회의록」 줄(임원)에서 한다.
// 2026-12-23 회장 지시: 「회원 공지」를 맨 앞에, 이어서 회의록 · 회계 · 예산안 · 정관 · 자료실 · 가입 상태 · 소식지.
// 2026-12-23 회장 지시(02:03): 「회원상태」를 맨 앞·기본 선택으로 — 회비 납부 확인 중/완료를 알려 주고, 정회원 승인 뒤에 나머지 탭이 열린다.
// 순서: 회원상태 · 회원공지 · 정관 · 예산안(수입·지출 총괄표와 예산안을 하나로, 마이페이지는 읽기만) · 회의록 · 소식지(받기 설정 + 목록 한 화면) · 자료실
const MY_GROUP=Object.freeze({id:'mine',label:'마이페이지',items:Object.freeze([{key:'my-member',label:'회원상태',localPanel:'member-status',always:true},{key:'my-guide',label:'회원공지',localPanel:'guide'},{key:'my-bylaws',label:'정관',localBylaws:true},{key:'my-budget',label:'예산안',href:'/cgma/member/?embed=my&tab=accounting&year='+budgetYear()},{key:'my-minutes',label:'회의록',localPanel:'minutes'},{key:'my-newsletter',label:'소식지',localPanel:'newsletter'},{key:'my-library',label:'자료실',localPanel:'library'}])});
// 예전 주소(?tab=my-accounting · sosik-my · sosik)는 합친 탭으로.
const MY_ALIASES=Object.freeze({'my-accounting':'my-budget','sosik-my':'my-newsletter','sosik':'my-newsletter','marketing':'publishing'});
// 「내 가게」: 마이페이지와 사이트관리 사이. 가게 목록을 받기 전의 임시 탭 — 받으면 가게 이름 탭들로 바뀐다(storePanel).
const STORE_GROUP=Object.freeze({id:'store',label:'내 가게AI',items:Object.freeze([{key:'my-store',label:'내 가게AI',localPanel:'store'}])});
// 한국 시각 기준: 12월이면 다음 해 예산안, 그 밖에는 올해 예산안.
function budgetYear(now=new Date()){const d=new Date(now.getTime()+9*3600e3);return d.getUTCFullYear()+(d.getUTCMonth()===11?1:0)}
const NEWSLETTER=Object.freeze({manage:{key:'sosik-admin',label:'소식지 관리',href:'/sosik/cgma/admin'}});
const SITE_SETTINGS=Object.freeze({key:'site-services',label:'서비스 설정',href:'/cgma/admin/services'});
// 2026-12-20 회장 지시: 관리자 화면(/cgma/admin)에만 있던 「관리자·권한」도 사이트관리 「사이트 운영」 줄로 모은다.
const SITE_MEMBERS=Object.freeze({key:'site-members',label:'관리자 · 권한',href:'/cgma/admin/members'});
// 2026-12-29 회장 지시: 계정 줄의 흐린 「청계패스」 링크를 마이페이지 옆 진한 탭으로. 쿠폰은 누구나 쓰므로 정회원이 아니어도 잠그지 않는다.
const PASS_GROUP=Object.freeze({id:'pass',label:'청계패스',items:Object.freeze([{key:'my-pass',label:'청계패스',localPanel:'pass',always:true}])});
const MINUTES_ADMIN=Object.freeze({key:'minutes-admin',label:'회의록 작성 · 승인',localPanel:'minutes-admin',href:'/cgma/my/?tab=minutes-admin'});
// 2026-12-23 회장 지시: 임원은 사이트관리 「문서 검토」에서 공유된 문서 자체를 열어 보고 확인·검토 의견을 남긴다(서버 cgma-library 가 임원 여부를 다시 확인).
const DOC_REVIEW=Object.freeze({key:'doc-review',label:'공유 문서 확인·검토',localPanel:'doc-review',href:'/cgma/my/#doc-review'});
// 2026-12-24 회장 승인: 상인회 마케팅 AI 의 등급별 기능·월 횟수를 사이트관리에서 켜고 끈다(서버 cgma-marketing 이 요청마다 다시 확인).
const MARKETING_ADMIN=Object.freeze({key:'marketing-admin',label:'마케팅 AI 설정',localPanel:'marketing-admin',href:'/cgma/my/#marketing-admin'});
// 2026-12-29 회장 지시: 기관별 제안서 초안은 최고관리자(회장)에게만 메뉴가 보이고, 내용도 서버가 회장에게만 보낸다.
const CHAIR_PROPOSALS=Object.freeze({key:'chair-proposals',label:'제안서 (회장검토용)',localPanel:'chair-proposals',href:'/cgma/my/?tab=chair-proposals'});
const PLATFORM_ORIGIN='https://ekodi.kr';
// 별도 화면(자체 머리·바닥)인 링크 항목은 프레임이 아니라 그 주소로 이동한다. cgma.or.kr 에서는 /cgma 접두사 없이.
export function linkHref(href,host=location.hostname){return host==='cgma.or.kr'&&href.startsWith('/cgma/')?href.slice(5):href}
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
let items=[],current='',section='my',sections={my:[],pass:[],store:[],site:[]};
// 회원상태(서버 cgma-member-status): 정회원이 아니면 마이페이지의 다른 탭은 잠근다(서버도 각 화면에서 다시 확인한다).
// 상태를 확인하지 못한 때(네트워크 등)는 잠그지 않는다 — 각 화면의 서버 권한 확인이 그대로 지킨다.
let memberState=null,lockedFrom='';
// 2026-12-23 회장 지시(02:47): 관리자도 마이페이지는 무조건 회원권한으로 — 최고관리자라도 정회원(명단 승인)이 아니면 회원 화면과 똑같이 잠근다. 관리는 사이트관리·플랫폼관리에서.
export function tabLocked(item,state){return Boolean(item&&!item.always&&MY_GROUP.items.some(i=>i.key===item.key)&&state&&!state.error&&!state.member)}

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
function sectionOf(key){for(const name of ['site','store','pass'])if(sections[name].some(g=>g.items.some(i=>i.key===key)))return name;return 'my'}
function syncTopTabs(){for(const b of document.querySelectorAll('.my-top-tab[data-section]')){const on=b.dataset.section===section;b.setAttribute('aria-selected',String(on));if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}}
// 2026-12-23 회장 지시: 사이트관리는 분류 이름을 먼저 보이고, 분류를 누르면 그 세부 탭이, 세부 탭을 누르면 내용이 아래에 열린다.
function drawSubTabs(){
  const nav=$('tabs');nav.replaceChildren();
  const tab=(i,cls='my-tab')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.dataset.key=i.key;b.textContent=i.label;b.setAttribute('aria-selected',String(i.key===current));
    if(tabLocked(i,memberState)){b.classList.add('is-locked');b.setAttribute('aria-disabled','true');b.title='정회원 승인 후 이용할 수 있습니다';const lock=document.createElement('span');lock.className='my-lock';lock.setAttribute('aria-hidden','true');lock.textContent='🔒';b.appendChild(lock)}
    b.addEventListener('click',()=>select(i.key));return b};
  if(section!=='site'){if(sections[section].reduce((n,g)=>n+g.items.length,0)<2)return;const row=document.createElement('div');row.className='my-grp';for(const g of sections[section])for(const i of g.items)row.appendChild(tab(i));nav.appendChild(row);return}
  // 2026-12-25 회장 지시: 분류를 누르면 첫 세부 메뉴가 바로 열린다. 켜지는 분류는 지금 열린 메뉴가 속한 하나뿐이다.
  const groups=sections.site,open=groups.find(g=>g.items.some(i=>i.key===current))||groups[0];
  const cats=document.createElement('div');cats.className='my-grp my-cats';cats.setAttribute('role','tablist');cats.setAttribute('aria-label','사이트관리 분류');
  for(const g of groups){const b=document.createElement('button');b.type='button';b.className='my-cat';b.dataset.cat=g.id;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(g===open));b.textContent=g.label;
    b.addEventListener('click',()=>{if(g!==open)select(g.items[0].key)});cats.appendChild(b)}
  nav.appendChild(cats);
  if(open?.items.length>1){const row=document.createElement('div');row.className='my-grp my-subs';row.setAttribute('aria-label',open.label+' 세부 메뉴');for(const i of open.items)row.appendChild(tab(i));nav.appendChild(row)}
}
function selectSection(next,{push=true}={}){
  if(!sections[next]?.length)next='my';
  section=next;
  syncTopTabs();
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
  key=MY_ALIASES[key]||key;
  let item=items.find(i=>i.key===key)||items[0];if(!item)return;
  // 잠긴 탭을 누르면 회원상태로 옮겨 왜 잠겼는지와 승인 방법을 보인다.
  if(tabLocked(item,memberState)){lockedFrom=item.label;item=items.find(i=>i.key==='my-member')||item}else lockedFrom='';
  if(item.link){location.href=linkHref(item.link);return}
  current=item.key;
  const want=sectionOf(current);
  section=want;
  // 2026-12-23: 어느 구분(마이페이지·내 가게·사이트관리)이 열려 있는지 늘 맨 위 버튼에 표시한다(주소로 바로 들어온 때 포함).
  syncTopTabs();
  drawSubTabs();
  bylawsRequest?.abort();
  const panel=$('bylawsPanel'),frame=$('view');
  panel.hidden=!item.localBylaws;
  const local=$('localPanel');local.hidden=!item.localPanel;
  if(item.localPanel){
    $('frameBox').hidden=true;frame.removeAttribute('src');showLocalPanel(item.localPanel,local);
  }else if(item.localBylaws){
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
    if(!doc.getElementById('ekodiMyFit')){const st=doc.createElement('style');st.id='ekodiMyFit';st.textContent='html,body{min-height:0!important;height:auto!important}body>main,body>#main,body>.layout{flex:0 0 auto!important;min-height:0!important}@media screen{html.ekodi-my-fitted,html.ekodi-my-fitted body{overflow-y:hidden!important}}';(doc.head||doc.documentElement).appendChild(st)}
    // 2026-12-23 회장 요청: 화면 가운데 안쪽 스크롤 없이 — 본문 아래 바깥여백까지 재고, 내용이 틀에 다 들어간 때만 안쪽 스크롤을 끈다(넘치면 그대로 두어 잘리지 않게).
    const fit=()=>{let bottom=0;for(const el of doc.body.children){const cs=win.getComputedStyle(el);if(cs.position==='fixed')continue;const r=el.getBoundingClientRect();if(r.height)bottom=Math.max(bottom,r.bottom+win.scrollY+Math.max(0,parseFloat(cs.marginBottom)||0))}const next=Math.max(Math.ceil(bottom)+16,Math.round(window.innerHeight*0.6));if(Math.abs((parseInt(frame.style.height)||0)-next)>4)frame.style.height=next+'px';const root=doc.documentElement;root.classList.toggle('ekodi-my-fitted',Math.max(root.scrollHeight,doc.body.scrollHeight)<=frame.clientHeight+4)};
    fit();ro=new ResizeObserver(fit);ro.observe(doc.body);for(const el of doc.body.children)ro.observe(el);setTimeout(fit,800)}catch{}});
}
// ── 마이페이지 안 로컬 화면(프레임 없이): 회의록(정회원) · 회원 안내 · 회의록 작성·승인(임원) ──
const MINUTES_API='/storage/api/control/storage/google/cgma-minutes';
const STATUS_LABEL=Object.freeze({agreed:'결정',proposed:'논의',deferred:'보류',disputed:'이견'});
const STATE_LABEL=Object.freeze({draft:'작성중',review:'검토요청',approved:'승인·공개'});
const WEEK='일월화수목금토';
let localRun=0;
function el(tag,props={},...kids){const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(v!==false&&v!=null)n.setAttribute(k,v===true?'':String(v))}for(const kid of kids)if(kid!=null)n.append(kid);return n}
function dateLabel(value){const d=new Date(value+'T00:00:00Z');return Number.isFinite(d.getTime())?`${value.slice(0,4)}. ${Number(value.slice(5,7))}. ${Number(value.slice(8,10))}. (${WEEK[d.getUTCDay()]})`:value}
async function minutesFetch(path,options={}){
  const s=session();if(!s)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});
  const r=await fetch(MINUTES_API+path,{...options,cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+s.access_token,accept:'application/json',...(options.body?{'content-type':'application/json'}:{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||('오류 '+r.status)),{status:r.status,data:d});return d;
}
// 회의록 첨부(2026-12-28 회장 지시): 영수증·회의 사진. 화면 부품은 원장 증빙과 같은 공통 모듈을 쓴다.
const MINUTES_FILE_KINDS=Object.freeze([['receipt','증빙 영수증 (임원만 봅니다)','영수증'],['photo','회의 사진','사진']]);
async function minutesRaw(path,options={}){
  const s=session();if(!s)throw Object.assign(new Error('로그인이 필요합니다. 새로고침한 뒤 다시 로그인해 주세요.'),{status:401});
  const r=await fetch(MINUTES_API+path,{...options,cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+s.access_token,...(options.body?{'content-type':options.body.type||'image/jpeg'}:{})}});
  if(!r.ok){const d=await r.json().catch(()=>({}));throw Object.assign(new Error(d.error||('오류 '+r.status)),{status:r.status})}
  return r;
}
const blobToDataUrl=blob=>new Promise((done,fail)=>{const f=new FileReader();f.onload=()=>done(f.result);f.onerror=()=>fail(f.error);f.readAsDataURL(blob)});
function minutesFilesBox(item,{canDelete}){
  const box=el('div',{class:'my-min-files'},el('p',{class:'my-min-note',text:'첨부를 불러오는 중입니다…'}));
  const base='/'+item.id+'/files';
  Promise.all([import('./evidence.js?v=20261228-small-photo'),minutesFetch(base)]).then(([ui,data])=>{
    box.replaceChildren(...MINUTES_FILE_KINDS.map(([kind,title,noun])=>ui.evidencePanel({title,noun,items:data.files[kind]||[],canManage:true,canDelete,
      load:id=>minutesRaw(`${base}/${kind}/${id}`).then(r=>r.blob()),
      upload:blob=>minutesRaw(`${base}/${kind}`,{method:'POST',body:blob}).then(r=>r.json()).then(d=>d.items),
      remove:id=>minutesRaw(`${base}/${kind}/${id}`,{method:'DELETE'}).then(r=>r.json()).then(d=>d.items)})));
  }).catch(error=>box.replaceChildren(el('p',{class:'my-min-empty',text:'첨부를 불러오지 못했습니다. '+error.message})));
  return box;
}
// 임원에게 이 회의록을 바로 여는 주소를 보낸다(열려면 임원 로그인이 필요하다).
export function minutesLink(id,loc=location){const u=new URL(loc.pathname,loc.origin);u.searchParams.set('tab','minutes-admin');u.searchParams.set('minutes',id);return u.href}
const minutesShareTitle=item=>`[청계면상인회] ${dateLabel(item.meetingDate)} ${item.title} 회의록`;
// 정회원에게(2026-12-28 회장 지시): 마이페이지 「회의록」에 공개되는 내용(공개 요약 · 「결정」 사항)만 글로 담고, 그 회의록이 바로 열리는 주소를 붙인다.
// 회의 내용·참석자·논의/보류 안건·영수증은 담지 않는다. 승인·공개된 회의록에서만 쓴다(그때 화면의 내용이 곧 공개본이다).
export function memberMinutesLink(id,loc=location){const u=new URL(loc.pathname,loc.origin);u.searchParams.set('tab','my-minutes');u.searchParams.set('minutes',id);return u.href}
export function memberShareText(item){
  const agreed=(item.decisions||[]).filter(d=>d.status==='agreed'&&String(d.text||'').trim()).map((d,i)=>`${i+1}. ${d.text.trim()}`),summary=String(item.summary||'').trim();
  return [minutesShareTitle(item),summary,agreed.length?'■ 결정 사항\n'+agreed.join('\n'):'','▶ 마이페이지에서 보기 (정회원 로그인)'].filter(Boolean).join('\n\n');
}
const shareMinutes=(item,msg)=>shareText(minutesShareTitle(item),minutesShareTitle(item),minutesLink(item.id),msg);
const shareMemberMinutes=(item,msg)=>shareText(minutesShareTitle(item),memberShareText(item),memberMinutesLink(item.id),msg);
async function shareText(title,text,url,msg){
  try{if(navigator.share)await navigator.share({title,text,url});else{await navigator.clipboard.writeText(text+'\n'+url);msg.textContent='공유 문구와 주소를 복사했습니다. 단톡방에 붙여 넣으세요.'}}
  catch(error){if(error?.name!=='AbortError')msg.textContent='공유하지 못했습니다. 주소: '+url}
}
function showLocalPanel(kind,box){
  const run=++localRun;box.replaceChildren(el('p',{class:'my-loading',text:'불러오는 중입니다…'}));
  const done=node=>{if(run===localRun)box.replaceChildren(node)};
  if(kind==='guide')return done(memberGuide());
  if(kind==='member-status')return memberStatusPanel(box,run);
  if(kind==='newsletter')return memberNewsletter().then(done,error=>done(el('p',{class:'my-min-empty',text:error.status===401?'로그인이 만료되었습니다. 다시 로그인해 주세요.':'소식지 정보를 불러오지 못했습니다. '+error.message})));
  if(kind==='minutes')return memberMinutes(params.get('minutes')||'').then(node=>{done(node);node.querySelector?.('.my-min-item[open]')?.scrollIntoView?.({block:'nearest'})},error=>done(el('p',{class:'my-min-empty',text:error.status===403?'회의록은 청계면상인회 정회원만 볼 수 있습니다.':'회의록을 불러오지 못했습니다. '+error.message})));
  if(kind==='minutes-admin')return officerMinutes(box,run,params.get('minutes')||'');
  if(kind==='chair-proposals')return chairProposals(box,run);
  if(kind==='pass')return done(passPanel());
  if(kind==='store')return storePanel(box,run);
  if(kind==='library')return memberLibrary().then(done,error=>done(el('p',{class:'my-min-empty',text:'자료실을 불러오지 못했습니다. '+error.message})));
  if(kind==='doc-review')return officerDocReview(box,run);
  if(kind==='marketing-admin')return marketingAdmin(box,run);
}
// ── 맞춤형 자료실(2026-12-23): 공개 홈페이지에서 옮긴 상인회 자료 목록 + 정회원 공유 문서 + 우리 가게 관련 링크 ──
const LIBRARY_API='/storage/api/control/storage/google/cgma-library';
const RESOURCE_KIND=Object.freeze({member:'회원·운영',support:'지원사업',urban:'도시재생',media:'축제·공청회',communication:'소통채널'});
// 상인회 사이트 경로: cgma.or.kr 에서는 그대로, ekodi.kr 에서는 /cgma 를 붙인다.
export function sitePath(path,host=location.hostname){return (host==='cgma.or.kr'||host==='www.cgma.or.kr'?'':'/cgma')+path}
function resourceKind(item){if(item.id==='hearing-2025'||item.section==='festival'||item.kind==='video')return 'media';if(item.section==='urban')return 'urban';if(item.section==='communication')return 'communication';if(item.section==='support'||item.section==='revitalization')return 'support';return 'member'}
let libraryRequest=null;
// 내 공유 문서·대상 여부는 한 번만 묻는다(첫 화면 안내와 자료실 탭이 함께 쓴다). 정회원이 아니면 null.
function libraryMine(){
  if(!libraryRequest)libraryRequest=libraryFetch('/mine').catch(error=>{if(error.status===401||error.status===403)return null;libraryRequest=null;throw error});
  return libraryRequest;
}
async function libraryFetch(path,options={}){
  const s=session();if(!s)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});
  const r=await fetch(LIBRARY_API+path,{...options,cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+s.access_token,accept:'application/json',...(options.body?{'content-type':'application/json'}:{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||('오류 '+r.status)),{status:r.status,data:d});return d;
}
function libLink(text,href,opts={}){return el('a',{class:'my-lib-link',href,target:opts.blank?'_blank':false,rel:opts.blank?'noopener':false,text})}
export function libraryRows(resources){
  const order=['member','support','urban','media','communication'];
  return [...resources].filter(item=>item&&item.id!=='bylaws').sort((a,b)=>order.indexOf(resourceKind(a))-order.indexOf(resourceKind(b))||Number(a.sort_order||0)-Number(b.sort_order||0))
    .map(item=>({id:item.id,kind:RESOURCE_KIND[resourceKind(item)],title:item.title,note:item.note||'',href:item.id==='member-registration'?'/member':'/resource?id='+encodeURIComponent(item.id),video:item.kind==='video'}));
}
async function memberLibrary(){
  const [mine,resources]=await Promise.all([libraryMine().catch(()=>null),fetch(sitePath('/api/resources'),{cache:'no-store'}).then(r=>r.ok?r.json():{items:[]}).then(d=>Array.isArray(d.items)?d.items:[]).catch(()=>[])]);
  const wrap=el('div',{class:'my-min my-lib'},el('h2',{text:'자료실'}),el('p',{class:'my-min-note',text:'상인회 자료와 공유 문서를 내 권한에 맞게 모았습니다.'}));
  const docs=mine?.documents||[];
  const ours=docs.flatMap(doc=>doc.mine.map(m=>({doc,m})));
  if(ours.length){
    const box=el('section',{class:'my-min-card my-lib-mine','aria-label':'우리 가게 관련 자료'},el('h3',{text:'우리 가게 관련'}));
    for(const {doc,m} of ours)box.append(el('div',{class:'my-lib-row'},el('span',{class:'my-badge',text:'대상 점포'}),el('b',{text:m.store+' — '+doc.title.replace(/ 최종보고서$/,'')}),libLink('우리 가게 시공 전·후 보기 →',sitePath(m.pageUrl))));
    wrap.append(box);
  }
  const shared=el('section',{class:'my-min-card','aria-label':'공유 문서'},el('h3',{text:'공유 문서'}));
  if(docs.length){
    for(const doc of docs)shared.append(el('div',{class:'my-lib-row'},el('span',{class:'my-badge',text:doc.category}),el('div',{},el('b',{text:doc.title}),el('small',{text:`${doc.issuer} · ${doc.issuedOn.replaceAll('-','. ')}. · 대상 ${doc.beneficiaryCount}개 점포`})),el('span',{class:'my-lib-actions'},libLink('결과 보기',sitePath(doc.pageUrl)),libLink('보고서 전체',sitePath(doc.fileUrl),{blank:true}))));
  }else{
    shared.append(el('p',{class:'my-min-empty',text:'공유 문서는 청계면상인회 정회원에게 보입니다.'}),el('div',{class:'my-lib-row'},el('span',{class:'my-badge',text:'지원사업'}),el('b',{text:'목대 후문 상점간판·입면개선 사업 결과'}),libLink('결과 보기',sitePath('/projects/dorim-storefront-2026/'))));
  }
  wrap.append(shared);
  const rows=libraryRows(resources);
  const list=el('section',{class:'my-min-card','aria-label':'상인회 자료'},el('h3',{text:'상인회 자료'}));
  if(rows.length){const ul=el('ul',{class:'my-lib-list'});for(const r of rows)ul.append(el('li',{},el('span',{class:'my-badge',text:r.kind}),el('a',{href:sitePath(r.href),text:r.title}),r.note?el('small',{text:r.note}):null));list.append(ul)}
  else list.append(el('p',{class:'my-min-empty',text:'자료 목록을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'}));
  list.append(el('p',{class:'my-min-note'},el('a',{href:sitePath('/mascot/'),text:'청깨비 · 청계거리 공식 마스코트 소개'})));
  wrap.append(list);
  return wrap;
}
// 대상 점포 회원에게는 마이페이지 첫 화면 맨 위에 「우리 가게」 링크를 한 줄로 보인다.
async function beneficiaryBanner(){
  try{
    const mine=await libraryMine();const hit=(mine?.documents||[]).flatMap(doc=>doc.mine.map(m=>({doc,m})))[0];
    if(!hit||$('myBenefit'))return;
    const bar=el('div',{class:'my-lib-banner',id:'myBenefit',role:'note'},el('span',{text:'🎉 '+hit.m.store+' — 목대 후문 상점간판·입면개선 사업 대상 점포입니다.'}),el('a',{href:sitePath(hit.m.pageUrl),text:'우리 가게 시공 전·후 보기'}),el('button',{type:'button',class:'my-tab',text:'자료실',onclick:()=>select('my-library')}));
    $('topTabs').before(bar);
  }catch{}
}
const DECISION_LABEL=Object.freeze({confirmed:'확인 완료',needs_change:'보완 필요'});
async function officerDocReview(box,run){
  let data;try{data=await libraryFetch('/reviews')}catch(error){if(run===localRun)box.replaceChildren(el('p',{class:'my-min-empty',text:error.status===403?'공유 문서 검토는 상인회 임원만 할 수 있습니다.':'검토 현황을 불러오지 못했습니다. '+error.message}));return}
  if(run!==localRun)return;
  const wrap=el('div',{class:'my-min'},el('h2',{text:'공유 문서 확인 · 검토'}),el('p',{class:'my-min-note',text:'문서를 직접 열어 본 뒤 「확인 완료」 또는 「보완 필요」를 남겨 주세요. 임원마다 마지막 판단이 보이고, 고친 기록은 따로 보관됩니다.'}));
  for(const doc of data.documents||[]){
    const card=el('article',{class:'my-min-card'},el('header',{},el('span',{class:'my-badge',text:doc.category}),el('span',{text:`${doc.issuer} · ${doc.issuedOn.replaceAll('-','. ')}.`})),el('h3',{text:doc.title}),el('p',{class:'my-min-summary',text:doc.summary}),
      el('div',{class:'my-lib-actions'},libLink('📄 '+doc.fileLabel,sitePath(doc.fileUrl),{blank:true}),libLink('공개 결과 페이지',sitePath(doc.pageUrl),{blank:true})),
      el('p',{class:'my-min-note',text:'대상 점포: '+doc.stores.join(', ')}));
    const reviews=doc.reviews||[];
    const ok=reviews.filter(r=>r.decision==='confirmed').length;
    card.append(el('strong',{class:'my-min-label',text:`임원 검토 현황 — 확인 ${ok}명 · 보완 ${reviews.length-ok}명`}));
    if(reviews.length){const ul=el('ul',{class:'my-lib-list'});for(const r of reviews)ul.append(el('li',{},el('span',{class:'my-badge',text:DECISION_LABEL[r.decision]||r.decision}),el('b',{text:r.reviewer.split('@')[0]+(r.mine?' (나)':'')}),el('small',{text:r.updatedAt.slice(0,16).replace('T',' ')}),r.comment?el('div',{class:'my-lib-comment',text:r.comment}):null));card.append(ul)}
    else card.append(el('p',{class:'my-min-empty',text:'아직 검토한 임원이 없습니다.'}));
    const my=reviews.find(r=>r.mine);
    const choice=name=>el('label',{class:'my-lib-choice'},el('input',{type:'radio',name:'dec-'+doc.id,value:name,checked:(my?.decision||'confirmed')===name}),el('span',{text:DECISION_LABEL[name]}));
    const comment=el('textarea',{rows:3,maxlength:2000,placeholder:'의견(보완 필요일 때는 꼭 적어 주세요)'});comment.value=my?.comment||'';
    const msg=el('p',{class:'my-min-msg',role:'status'});
    const save=el('button',{type:'button',class:'my-tab my-min-primary',text:my?'내 검토 고치기':'검토 저장',onclick:async()=>{
      const decision=card.querySelector(`input[name="dec-${doc.id}"]:checked`)?.value;msg.textContent='저장 중…';
      try{await libraryFetch('/reviews/'+doc.id,{method:'POST',body:JSON.stringify({decision,comment:comment.value})});msg.textContent='저장했습니다.';officerDocReview(box,run)}catch(error){msg.textContent=error.message}}});
    card.append(el('form',{class:'my-min-editor',onsubmit:e=>e.preventDefault()},el('strong',{class:'my-min-label',text:'내 검토'}),el('div',{class:'my-min-actions'},choice('confirmed'),choice('needs_change')),comment,el('div',{class:'my-min-actions'},save),msg));
    wrap.append(card);
  }
  if(run===localRun)box.replaceChildren(wrap);
}

// 「내 가게」(2026-12-23 회장 지시): 이용 중인 가게 이름이 곧 탭이고, 누르면 아래에 그 가게의 구독 상품으로 쓸 수 있는 기능이 열린다.
// 권한·요금제는 서버가 정한다 — 가게 목록·상품은 cgma-my-store, 게시·예약은 마케팅 발행 API가 요청마다 다시 확인한다.
const STORE_API='/storage/api/control/storage/google/cgma-my-store';
const PUBLISH_API='/marketing-publish-api'; // 같은 주소 경로(ekodi.kr·cgma.or.kr 공통)
const MARKETING_AI='https://ekodi.kr/ekodibiz/marketing-ai';
let storesRequest=null,wantedStore='';
function loadStores(){
  if(!storesRequest)storesRequest=(async()=>{
    const s=session();if(!s)throw new Error('로그인이 필요합니다.');
    const r=await fetch(STORE_API,{cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+s.access_token,accept:'application/json'}});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||('오류 '+r.status));return d;
  })().catch(error=>{storesRequest=null;throw error});
  return storesRequest;
}
export function storeTabs(stores){return (stores||[]).map(st=>({key:'store-'+st.id,label:st.name,localPanel:'store',store:st}))}
// 가게 AI 화면을 그 가게로 바로 연다(통합 로그인 경유). plan 을 주면 그 상품 안내로.
export function storeAiUrl(id,plan=''){
  const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site','marketing');u.searchParams.set('return_to',MARKETING_AI);
  if(plan){u.searchParams.set('store',id);u.searchParams.set('plan',plan.toLowerCase())}else u.searchParams.set('workspace','store:'+id);
  return u.href;
}
async function storePanel(box,run){
  let d;
  const mk=marketingMe();
  try{d=await loadStores()}catch(error){
    if(run===localRun)box.replaceChildren(el('p',{class:'my-min-empty',text:'가게 정보를 불러오지 못했습니다. '+error.message}),el('button',{type:'button',class:'my-tab',text:'다시 불러오기',onclick:()=>select(current)}));
    return;
  }
  if(run!==localRun)return;
  const me=await mk;if(run!==localRun)return;
  if(!d.stores?.length){
    box.replaceChildren(storeSoon());
    return;
  }
  // 가게 목록이 오면 임시 탭 하나를 가게 이름 탭들로 바꾼다.
  const group=sections.store[0];
  if(group.items[0]?.key==='my-store'){
    group.items=storeTabs(d.stores);
    items=[...sections.my,...sections.pass,...sections.store,...sections.site].flatMap(g=>g.items);
  }
  const item=group.items.find(i=>i.key===current);
  if(!item){const pick=group.items.find(i=>i.key===wantedStore)||group.items[0];wantedStore='';select(pick.key);return}
  box.replaceChildren(item.store.open===false?storeSoon(item.store.name):storeView(item.store,me));
}
// 상인회가 사이트관리에서 끈 구독 기능은 이 화면에서 숨긴다(산 구독은 「채널·요금제 관리」에서 그대로 쓴다).
const SERVICE_SWITCH=Object.freeze({metered:'publish',schedule:'schedule',multichannel:'analytics',workspace:'homepage',domain:'homepage',automation:'schedule'});
export function visibleServices(services,me){
  if(!me?.enabled||me.tier!=='premium')return services;
  const on=new Set(me.features.map(f=>f.key));
  return services.filter(x=>!SERVICE_SWITCH[x.key]||on.has(SERVICE_SWITCH[x.key]));
}
// 마케팅AI를 열 때 볼 탭을 같은 브라우저에 잠깐 남긴다(마케팅AI가 10분 안에 한 번 읽고 지운다).
export const MARKETING_TAB_KEY='ekodi-marketing-open-tab';
function marketingLink(st,tab,text){return el('a',{class:'my-lib-link',href:storeAiUrl(st.id),target:'_blank',rel:'noopener',text,onclick:()=>{try{localStorage.setItem(MARKETING_TAB_KEY,JSON.stringify({tab,at:Date.now()}))}catch{}}})}
export const PASS_MENU=Object.freeze([['쿠폰 고르기','/cgma/my/pass','청계 상권에서 쓸 쿠폰을 고릅니다'],['내 쿠폰','/cgma/my/pass/my','잡아 둔 쿠폰과 쓴 내역을 봅니다'],['내 매장 · 판매 확인','/cgma/my/sales','매장 연결, 쿠폰 발행, 결제 확인']]);
function passPanel(){return el('div',{class:'my-min'},el('h2',{text:'청계패스'}),el('nav',{class:'my-pass-menu','aria-label':'청계패스 메뉴'},...PASS_MENU.map(([label,href,note])=>el('a',{href},el('span',{},el('b',{text:label}),el('small',{text:note})),el('i',{'aria-hidden':'true',text:'›'})))))}
// 무료 버전은 정회원 누구나 쓰게 하되 지금은 시범 가게만 연다(2026-12-29 회장 지시). 어느 가게가 열렸는지는 서버(cgma-my-store-api)가 정한다.
function storeSoon(name=''){return el('div',{class:'my-min my-store'},el('section',{class:'my-min-card'},
  el('div',{class:'my-min-head'},el('h2',{text:name||'내 가게AI'}),el('span',{class:'my-badge',text:'준비 중'})),
  el('p',{class:'my-min-summary',text:'무료 버전은 상인회 정회원이면 누구나 쓰실 수 있도록 준비하고 있습니다. 열리면 여기서 바로 쓰실 수 있습니다.'}),
  el('ul',{},el('li',{text:`매달 무료: ${Object.values(DRAFT_KINDS).map(k=>`${k.label} ${k.free}회`).join(', ')}`}),el('li',{text:'말투와 알릴 내용을 고르거나 직접 적어 홍보글 초안을 만듭니다'}))))}
function storeView(st,me){
  const services=visibleServices(st.services,me);
  const has=key=>Boolean(services.find(x=>x.key===key)?.included),off=services.filter(x=>!x.included);
  const wrap=el('div',{class:'my-min my-store'},
    el('div',{class:'my-min-head'},el('h2',{},st.name+' ',el('span',{class:'my-badge',text:st.plan.label+(st.plan.status==='active'?' 이용 중':'')})),
      marketingLink(st,'channel','채널·요금제 관리 ↗')),
    el('p',{class:'my-min-note',text:st.plan.summary+(st.plan.periodEnd?` · 다음 갱신 ${String(st.plan.periodEnd).slice(0,10)}`:'')+(st.plan.cancelAtPeriodEnd?' · 기간 끝에 해지 예정':'')}),
    el('p',{class:'my-min-note',text:'여기서는 글을 만들고 올립니다. 채널 연결, 요금제, 도메인은 마케팅AI에서 관리합니다.'}));
  let useDraft=null;
  const publish=has('metered')?storePublish(st,{schedule:has('schedule'),repeat:has('multichannel')}):null;
  if(publish)useDraft=publish.setText;
  if(me?.enabled)wrap.append(marketingMaker(me,st.name,useDraft));
  else if(has('draft'))wrap.append(storeDraft(st,useDraft));
  if(publish)wrap.append(publish.node);
  const more=[];
  if(has('workspace'))more.push(['가게 전용 홈페이지',st.workspaceUrl?el('a',{class:'my-lib-link',href:st.workspaceUrl,target:'_blank',rel:'noopener',text:'홈페이지 열기 ↗'}):marketingLink(st,'domain','개통하기 ↗')]);
  if(has('multichannel'))more.push(['채널 연결·성과 분석',marketingLink(st,'channel','열기 ↗')]);
  if(has('domain'))more.push(['가게 자체 도메인 연결',marketingLink(st,'domain','연결하기 ↗')]);
  if(has('automation'))more.push(['상시 자동 운영',marketingLink(st,'publish','설정하기 ↗')]);
  if(more.length)wrap.append(el('section',{class:'my-min-card'},el('h3',{text:'마케팅AI에서 관리하는 기능'}),...more.map(([label,link])=>el('div',{class:'my-store-row'},el('b',{text:label}),link))));
  if(off.length)wrap.append(storeOffList(st,off));
  return wrap;
}
// ── 상인회 마케팅 AI(2026-12-24): 등급별 홍보글 만들기 + 임원 설정 ──
const MARKETING_API='/storage/api/control/storage/google/cgma-marketing';
async function marketingFetch(path,options={}){
  const s=session();if(!s)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});
  const r=await fetch(MARKETING_API+path,{...options,cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+s.access_token,accept:'application/json',...(options.body?{'content-type':'application/json'}:{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||('오류 '+r.status)),{status:r.status,data:d});return d;
}
// 확인하지 못하면 지금까지의 화면을 그대로 보인다.
async function marketingMe(){try{return await marketingFetch('/me')}catch{return null}}
function marketingMaker(me,storeName,useDraft){
  const makers=me.features.filter(f=>f.counted),box=el('section',{class:'my-min-card'},el('header',{},el('h3',{text:'홍보글 만들기'}),el('span',{class:'my-badge',text:me.tierLabel})));
  if(!makers.length){box.append(el('p',{class:'my-min-empty',text:'지금 이 등급에 열린 만들기 기능이 없습니다.'}));return box}
  let state=me;
  const mode=el('select',{},...makers.map(f=>el('option',{value:f.key,text:f.label}))),kind=el('select',{}),tone=el('select',{},...Object.entries(me.tones).map(([value,text])=>el('option',{value,text})));
  const name=el('input',{type:'text',maxlength:40,required:true,value:storeName,placeholder:'가게 이름'}),focus=el('input',{type:'text',maxlength:200,required:true,placeholder:'예: 겨울방학 세트메뉴 할인'});
  const out=el('textarea',{rows:9,'aria-label':'만든 글(고쳐 쓸 수 있습니다)'}),msg=el('p',{class:'my-min-msg',role:'status'}),note=el('p',{class:'my-min-note'}),make=el('button',{type:'submit',class:'my-tab my-min-primary',text:'만들기'});
  const result=el('div',{hidden:true},out,el('div',{class:'my-min-actions'},el('button',{type:'button',class:'my-tab',text:'복사',onclick:async()=>{try{await navigator.clipboard.writeText(out.value);msg.textContent='복사했습니다.'}catch{out.select();msg.textContent='글을 선택했습니다. 복사해 주세요.'}}}),useDraft?el('button',{type:'button',class:'my-tab',text:'아래 게시 칸에 넣기',onclick:()=>useDraft(out.value)}):null));
  const left=()=>state.features.find(f=>f.key===mode.value);
  const sync=()=>{const f=left();make.disabled=f?.left===0;note.textContent=(f?.limit?`이번 달 ${f.left}회 남음(월 ${f.limit}회)`:'횟수 제한 없음')+(mode.value==='ai'?' · AI가 쓴 글입니다. 가격·기간은 직접 확인하고, 손님 이름이나 연락처는 적지 마세요.':'')};
  const kinds=()=>{kind.replaceChildren(...Object.entries(left()?.kinds||{}).map(([value,text])=>el('option',{value,text})));sync()};
  mode.addEventListener('change',kinds);kinds();
  box.append(el('form',{onsubmit:async e=>{e.preventDefault();make.disabled=true;msg.textContent=mode.value==='ai'?'AI가 쓰는 중입니다…':'만드는 중…';
    try{state=await marketingFetch('/draft',{method:'POST',body:JSON.stringify({mode:mode.value,kind:kind.value,tone:tone.value,name:name.value,focus:focus.value})});out.value=state.text;result.hidden=false;msg.textContent='만들었습니다. 고쳐서 쓰세요.'}catch(error){msg.textContent=error.message}
    sync()}},el('div',{class:'my-min-grid'},storeField('기능',mode),storeField('만들 글',kind),storeField('말투',tone),storeField('가게 이름',name),storeField('알리고 싶은 내용',focus)),make),note,msg,result);
  return box;
}
const MK_CSS='.mk-master{display:flex;align-items:center;gap:8px;font-size:1.05rem;cursor:pointer}.my-mk input[type=checkbox]{width:20px;height:20px;accent-color:#143f35;flex:none}.mk-table{width:100%;border-collapse:collapse;margin:4px 0}.mk-table th,.mk-table td{padding:6px 4px;border-top:1px solid #e6ece9;text-align:center;font-size:14px}.mk-table thead th{border-top:0;color:#5b6b65;font-size:13px}.mk-table th:first-child{text-align:left}.mk-table small{display:block;font-weight:400;font-size:12px;color:#5b6b65}.mk-cell{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center}.mk-limit{width:64px;min-height:32px;padding:0 6px;border:1px solid #cfdcd6;border-radius:8px;font:inherit}@media(max-width:560px){.mk-limit{width:52px}}';
async function marketingAdmin(box,run,flash=''){
  let d;try{d=await marketingFetch('/settings')}catch(error){if(run===localRun)box.replaceChildren(el('p',{class:'my-min-empty',text:error.status===403?'마케팅 AI 설정은 상인회 임원만 볼 수 있습니다.':'설정을 불러오지 못했습니다. '+error.message}));return}
  if(run!==localRun)return;
  const edit=d.canEdit,inputs=[],msg=el('p',{class:'my-min-msg',role:'status',text:flash});
  const master=el('input',{type:'checkbox',role:'switch',id:'mkMaster',disabled:!edit});master.checked=d.enabled;
  const body=el('tbody',{},...d.catalog.map(f=>{
    const used=d.usage.filter(u=>u.feature===f.key),row=el('tr',{},el('th',{scope:'row'},f.label,f.counted?el('small',{text:'이번 달 '+used.reduce((n,u)=>n+u.used,0)+'회'}):null));
    for(const tier of d.tiers){
      const v=d.features[f.key][tier.id];if(!v){row.append(el('td',{text:'–'}));continue}
      const on=el('input',{type:'checkbox',disabled:!edit,'aria-label':`${f.label} ${tier.label} 사용`});on.checked=v.on;
      const limit=f.counted?el('input',{type:'number',min:0,max:d.maxLimit,step:1,value:v.limit,disabled:!edit,class:'mk-limit','aria-label':`${f.label} ${tier.label} 월 횟수`}):null;
      inputs.push({f:f.key,t:tier.id,on,limit,label:`${f.label} ${tier.label}`});row.append(el('td',{},el('span',{class:'mk-cell'},on,limit)));
    }
    return row}));
  const table=el('table',{class:'mk-table'},el('thead',{},el('tr',{},el('th',{scope:'col',text:'기능'}),...d.tiers.map(t=>el('th',{scope:'col',text:t.label})))),body);
  const save=el('button',{type:'button',class:'my-tab my-min-primary',text:'저장',onclick:async()=>{
    const features={};for(const i of inputs){const n=i.limit?Number(i.limit.value):0;if(i.limit&&(i.limit.value===''||!Number.isInteger(n)||n<0||n>d.maxLimit)){msg.textContent=`${i.label}: 0부터 ${d.maxLimit}까지의 숫자를 넣어 주세요.`;i.limit.focus();return}(features[i.f]??={})[i.t]={on:i.on.checked,limit:n}}
    if(master.checked!==d.enabled&&!confirm(master.checked?'상인회 마케팅 AI를 엽니다. 아래에서 켠 기능을 비회원·정회원이 바로 쓸 수 있습니다. 계속할까요?':'상인회 마케팅 AI를 닫습니다. 계속할까요?'))return;
    save.disabled=true;msg.textContent='저장 중…';
    try{await marketingFetch('/settings',{method:'PUT',body:JSON.stringify({version:d.version,enabled:master.checked,features})});if(run===localRun)await marketingAdmin(box,run,'저장했습니다.')}catch(error){save.disabled=false;msg.textContent=error.message}}});
  box.replaceChildren(el('div',{class:'my-min my-mk'},el('style',{text:MK_CSS}),
    el('div',{class:'my-min-head'},el('label',{class:'mk-master',for:'mkMaster'},master,el('b',{text:'서비스 열기'}),el('span',{class:'my-badge',text:d.enabled?'열림':'닫힘'})),el('div',{class:'my-min-actions'},el('a',{class:'my-lib-link',href:'https://ekodi.kr/cgma/marketing',target:'_blank',rel:'noopener',text:'공개 화면 ↗'}),edit?save:null)),
    el('p',{class:'my-min-note',text:'닫혀 있으면 아무도 쓸 수 없습니다. 숫자는 한 달 횟수, 0은 제한 없음입니다.'+(edit?'':' 설정은 회장(사이트 관리자)만 바꿀 수 있습니다.')}),msg,table,
    el('p',{class:'my-min-note',text:`AI 홍보글은 상인회 전체 하루 ${d.aiToday.limit}회까지(오늘 ${d.aiToday.used}회). 게시·예약·성과·홈페이지는 가게 AI 구독 기능이라 여기서 끄면 상인회 화면에서만 숨깁니다.`}),
    el('details',{},el('summary',{text:'변경 이력'}),d.events.length?el('ul',{},...d.events.map(x=>el('li',{text:`${new Date(x.at).toLocaleString('ko-KR',{dateStyle:'short',timeStyle:'short'})} · ${x.actor} · ${x.detail}`}))):el('p',{class:'my-min-empty',text:'아직 변경한 적이 없습니다.'}))));
}
// 홍보글 초안: 정해진 문안 틀만 쓴다(월 단위 무료 한도, 이 브라우저 기준). 외부 AI 호출·비용 없음.
// 무료 한도 5·3·1회, 말투·소식 주제 선택(2026-12-29 회장 지시).
export const DRAFT_KINDS=Object.freeze({caption:{label:'짧은 문구',free:5},post:{label:'게시글',free:3},shorts:{label:'쇼츠 기획',free:1}});
// say: 본문 첫 문장(주제에 어울리는 마무리는 DRAFT_TOPICS 의 line), hook: 쇼츠 첫 3초.
export const DRAFT_TONES=Object.freeze({
  warm:{label:'친근하게',say:(n,f)=>`${n}에서 ${f} 소식을 전합니다. 편하게 들러 주세요. 😊`,hook:(n,f)=>`우리 동네 ${n}, ${f} 소식 들으셨어요?`},
  clean:{label:'깔끔하게',say:(n,f)=>`${n} · ${f}. 핵심만 간단히 전합니다.`,hook:(n,f)=>`${n} · ${f}`},
  energetic:{label:'활기차게',say:(n,f)=>`지금 확인하세요! ${n}의 ${f} 소식입니다. 함께 만나보세요!`,hook:(n,f)=>`3초만 집중! ${n}의 ${f}`},
  polite:{label:'정중하게',say:(n,f)=>`안녕하십니까, ${n}입니다. ${f} 소식을 정중히 말씀드립니다.`,hook:(n,f)=>`${n}에서 ${f} 소식을 말씀드립니다`},
  emotional:{label:'감성적으로',say:(n,f)=>`오늘 하루도 수고 많으셨어요. ${n}에서 준비한 ${f} 소식이 작은 쉼이 되면 좋겠습니다.`,hook:(n,f)=>`수고한 오늘, ${n}에서 쉬어 가세요`},
  witty:{label:'재치 있게',say:(n,f)=>`소문내려다 참았는데 못 참겠어요. ${n}의 ${f} 소식, 먼저 알려 드립니다! 😆`,hook:(n,f)=>`이 소식, 나만 알기엔 아까운데… ${n} ${f}`},
  student:{label:'대학생 눈높이로',say:(n,f)=>`수업 끝나고 뭐 하지? 고민될 땐 ${n}! ${f} 소식 챙겨 가세요 🙌`,hook:(n,f)=>`수업 끝! 오늘은 ${n} 어때요?`},
  regular:{label:'단골에게 인사하듯',say:(n,f)=>`늘 찾아 주시는 손님 덕분에 힘이 납니다. ${n}의 ${f} 소식을 가장 먼저 전해 드려요.`,hook:(n,f)=>`단골손님께 먼저 알려 드려요, ${n} ${f}`},
  trust:{label:'믿음직하게',say:(n,f)=>`${n}입니다. ${f} 소식을 꼼꼼히 준비했습니다. 궁금한 점은 편하게 물어봐 주세요.`,hook:(n,f)=>`${n}, ${f} 이렇게 준비했습니다`},
  story:{label:'이야기하듯',say:(n,f)=>`며칠 전부터 준비하던 일이 있었어요. 바로 ${n}의 ${f} 소식입니다. 이제 이야기해 드릴게요.`,hook:(n,f)=>`${n}에서 준비해 온 이야기, ${f}`},
});
// line: 주제에 맞는 마무리 문장, scene: 쇼츠 핵심 장면, hint: 자세한 내용 예시. 가격·기간은 지어내지 않고 가게가 직접 적는다.
export const DRAFT_TOPICS=Object.freeze([
  {group:'메뉴·상품',items:[
    {key:'new-menu',label:'신메뉴 출시',hint:'매콤 양념치킨',line:'새로 준비한 메뉴를 만나보세요.',scene:'새 메뉴가 완성되어 나오는 순간'},
    {key:'today',label:'오늘의 추천',hint:'따끈한 국밥',line:'오늘 뭐 먹을지 고민된다면 골라 보세요.',scene:'추천 메뉴를 가까이에서 보여주기'},
    {key:'set-menu',label:'세트메뉴 안내',hint:'2인 세트',line:'함께 즐기기 좋게 구성했습니다.',scene:'세트 구성을 한 상에 펼쳐 보여주기'},
    {key:'season',label:'계절 메뉴·상품',word:'계절 메뉴',hint:'겨울 한정 음료',line:'이 계절에 어울리는 메뉴로 준비했습니다.',scene:'계절이 느껴지는 메뉴와 가게 풍경'},
    {key:'restock',label:'재입고·재료 소식',word:'재입고',hint:'딸기',line:'기다리신 분들께 반가운 소식이길 바랍니다.',scene:'새로 들어온 재료나 상품을 보여주기'}]},
  {group:'할인·행사',items:[
    {key:'discount',label:'할인 이벤트',hint:'겨울방학',line:'자세한 조건은 아래 내용을 확인해 주세요.',scene:'할인 대상 메뉴와 안내문 보여주기'},
    {key:'coupon',label:'쿠폰·적립 안내',word:'쿠폰 안내',hint:'방문 도장 10개',line:'방문하실 때 잊지 말고 챙기세요.',scene:'쿠폰이나 적립 화면을 쓰는 모습'},
    {key:'review',label:'후기 이벤트',hint:'사진 후기',line:'여러분의 솔직한 이야기를 기다립니다.',scene:'손님이 남긴 사진 자리와 참여 방법'},
    {key:'festival',label:'축제·지역행사 참여',word:'행사 참여',hint:'청계 골목축제',line:'행사장에서도 반갑게 인사드리겠습니다.',scene:'행사 준비 모습과 참여 안내'}]},
  {group:'학교·시즌',items:[
    {key:'semester',label:'개강·종강 맞이',word:'학교 앞 응원',hint:'새 학기',line:'학교 앞에서 여러분을 응원합니다.',scene:'학교 앞 길에서 가게로 들어오는 장면'},
    {key:'exam',label:'시험기간 응원',hint:'든든한 야식',line:'끝까지 힘내세요, 응원합니다.',scene:'공부하다 들러 쉬어 가는 모습'},
    {key:'holiday',label:'명절·기념일 인사',word:'인사',hint:'새해',line:'소중한 분들과 따뜻한 시간 보내세요.',scene:'가게 식구들이 함께 인사하는 모습'}]},
  {group:'이용 안내',items:[
    {key:'hours',label:'영업시간 변경 안내',hint:'1월부터',line:'방문 전에 시간을 확인해 주세요.',scene:'바뀐 영업시간 안내문 보여주기'},
    {key:'closed',label:'휴무 안내',hint:'1월 1일',line:'이용에 불편 없으시도록 미리 알려 드립니다.',scene:'휴무일 안내문과 인사'},
    {key:'group',label:'단체·예약 안내',word:'예약 안내',hint:'동아리 모임',line:'인원과 시간을 미리 알려 주시면 준비하겠습니다.',scene:'단체석과 준비된 상차림'},
    {key:'delivery',label:'포장·배달 안내',hint:'점심시간',line:'집에서도 편하게 즐겨 보세요.',scene:'정성껏 포장하는 모습'}]},
  {group:'가게 이야기',items:[
    {key:'open',label:'새 단장·개업 인사',word:'새 단장',hint:'새로워진 매장',line:'새로운 모습으로 정성껏 맞이하겠습니다.',scene:'가게 입구부터 안쪽까지 한 번에 보여주기'},
    {key:'thanks',label:'감사 인사',hint:'올 한 해',line:'늘 찾아 주셔서 진심으로 감사드립니다.',scene:'사장님이 직접 건네는 한마디'},
    {key:'behind',label:'가게 뒷이야기',hint:'아침 준비',line:'보이지 않는 곳에서도 정성을 다하고 있습니다.',scene:'문 열기 전 준비하는 손길'},
    {key:'hiring',label:'함께 일할 분 모집',hint:'주말 근무',line:'관심 있는 분은 편하게 연락 주세요.',scene:'즐겁게 일하는 가게 분위기'}]},
]);
const DRAFT_TOPIC=new Map(DRAFT_TOPICS.flatMap(g=>g.items).map(t=>[t.key,t]));
export function draftFocus(topicKey,detail=''){
  const text=String(detail).trim().replace(/\s+/g,' '),topic=DRAFT_TOPIC.get(topicKey);
  const word=topic?.word||topic?.label;
  return topic?(text&&!text.includes(word)?`${text} ${word}`:text||word):text;
}
// 「감사 인사 소식을」처럼 겹치는 말을 다듬는다.
const smooth=text=>text.replace(/소식 소식/g,'소식').replace(/(인사|안내|이야기) 소식(을|이|은)?/g,(_,w,p)=>w+({을:'를',이:'가',은:'는'}[p]||''));
// 말투 직접 입력: AI가 없으므로 적은 말을 첫인사(쇼츠는 첫 3초)로 그대로 쓴다.
export function customTone(text){const t=String(text||'').trim().replace(/\s+/g,' ');return t?{say:(n,f)=>`${t}\n${n}에서 ${f} 소식을 전합니다.`,hook:(n,f)=>`${t} (${n} · ${f})`}:null}
export function buildDraft(kind,name,focus,tone,topicKey='',toneText=''){
  const tag=v=>'#'+String(v).replace(/[^0-9A-Za-z가-힣]+/g,'');
  const voice=(tone==='custom'&&customTone(toneText))||DRAFT_TONES[tone]||DRAFT_TONES.warm,topic=DRAFT_TOPIC.get(topicKey);
  const base=smooth(voice.say(name,focus))+(topic?'\n'+topic.line:'');
  const tags=[tag(name),tag(focus),...(kind==='shorts'?['#쇼츠','#Shorts']:['#오늘의소식','#동네가게'])].filter((x,i,a)=>x.length>1&&a.indexOf(x)===i).join(' ');
  if(kind==='shorts')return `1) 첫 3초: ${smooth(voice.hook(name,focus))}\n2) 핵심 장면: ${topic?topic.scene:`${name}에서 가장 보여주고 싶은 한 가지`}\n3) 마무리: ${topic?topic.line:'지금 확인하거나 방문해 주세요.'}\n\n${tags}`;
  if(kind==='post')return `${base}\n\n· 언제: \n· 어디서: ${name}\n· 문의: \n\n${tags}`;
  return `${base}\n\n${tags}`;
}
// 상위 상품 기능: 누르면 할 수 있는 일을 짧게 펼치고, 다른 기능을 누르면 앞의 것은 접는다. 자세한 것은 옆의 상품 단추로 본다.
export const STORE_FEATURE_NOTES=Object.freeze({
  metered:['월 기본료 없이 쓴 만큼만 냅니다','글 만들기와 1회 게시를 필요할 때 고릅니다','채널 1개를 연결합니다'],
  schedule:['올릴 날짜와 시간을 정해 둡니다','채널 2개까지 연결합니다','매주 꾸준히 소식을 올릴 때 알맞습니다'],
  workspace:['우리 가게 이름으로 된 전용 공간을 엽니다','가게 소식과 홍보글을 한곳에서 관리합니다'],
  multichannel:['채널 5개까지 함께 운영합니다','정해 둔 주기로 반복해 올립니다','반응을 살펴 다음 홍보에 반영합니다'],
  domain:['가게가 가진 인터넷 주소를 연결합니다','도메인 구입은 따로 하셔야 합니다'],
  automation:['기획부터 글 만들기, 예약, 분석까지 이어집니다','채널 10개까지 연결합니다','미리 승인한 규칙 안에서만 움직입니다'],
});
function storeOffList(st,off){
  const rows=off.map(x=>{
    const notes=STORE_FEATURE_NOTES[x.key]||[],id='store-off-'+x.key;
    const list=el('ul',{class:'my-off-notes',id,hidden:''},...notes.map(text=>el('li',{text})));
    const head=el('button',{type:'button',class:'my-off-head','aria-expanded':'false','aria-controls':id,onclick:()=>{const open=list.hidden;for(const r of rows){r.list.hidden=true;r.head.setAttribute('aria-expanded','false')}if(open){list.hidden=false;head.setAttribute('aria-expanded','true')}}},el('span',{text:x.label}));
    const plan=el('a',{class:'my-lib-link',href:storeAiUrl(st.id,x.requiredPlan),target:'_blank',rel:'noopener','aria-label':`${x.label} — ${x.requiredPlan} 상품 자세히 보기`,text:x.requiredPlan+' 보기 ↗'});
    return {list,head,node:el('div',{class:'my-off-item'},el('div',{class:'my-off-row'},notes.length?head:el('span',{text:x.label}),plan),list)};
  });
  return el('section',{class:'my-min-card my-store-off'},el('h3',{text:'상위 상품에서 열리는 기능'}),...rows.map(r=>r.node));
}
function storeDraft(st,useDraft){
  const free=['free','basic'].includes(st.plan.id),store='ekodi-marketing-free-usage:'+new Date().toISOString().slice(0,7);
  const usage=()=>{try{return JSON.parse(localStorage.getItem(store)||'{}')||{}}catch{return {}}};
  const left=kind=>Math.max(0,DRAFT_KINDS[kind].free-Number(usage()[kind]||0));
  const kind=el('select',{},...Object.entries(DRAFT_KINDS).map(([value,x])=>el('option',{value,text:x.label})));
  const tone=el('select',{},el('option',{value:'custom',text:'✏️ 직접 입력'}),...Object.entries(DRAFT_TONES).map(([value,x])=>el('option',{value,text:x.label})));
  const topic=el('select',{},el('option',{value:'custom',text:'✏️ 직접 입력'}),...DRAFT_TOPICS.map(g=>el('optgroup',{label:g.group},...g.items.map(t=>el('option',{value:t.key,text:t.label})))));
  tone.value='warm';topic.value='new-menu';
  const toneText=el('input',{type:'text',maxlength:60,placeholder:'예: 오메, 반갑소잉! 어서 오시오'}),toneField=storeField('첫인사로 쓸 내 말투',toneText);
  const syncTone=()=>{const own=tone.value==='custom';toneField.hidden=!own;toneText.required=own};
  tone.addEventListener('change',()=>{syncTone();if(tone.value==='custom')toneText.focus()});syncTone();
  const focus=el('input',{type:'text',maxlength:70});
  const syncTopic=()=>{const t=DRAFT_TOPIC.get(topic.value);focus.required=!t;focus.placeholder=t?`예: ${t.hint} (비워 둬도 됩니다)`:'예: 겨울방학 세트메뉴 할인'};
  topic.addEventListener('change',()=>{syncTopic();if(topic.value==='custom')focus.focus()});syncTopic();
  const out=el('textarea',{rows:7,'aria-label':'만든 초안(고쳐 쓸 수 있습니다)'}),msg=el('p',{class:'my-min-msg',role:'status'});
  const make=el('button',{type:'submit',class:'my-tab my-min-primary',text:'초안 만들기'});
  const actions=el('div',{class:'my-min-actions'},el('button',{type:'button',class:'my-tab',text:'복사',onclick:async()=>{try{await navigator.clipboard.writeText(out.value);msg.textContent='복사했습니다. 원하는 곳에 붙여 넣으세요.'}catch{out.select();msg.textContent='글을 선택했습니다. 복사해 주세요.'}}}),
    useDraft?el('button',{type:'button',class:'my-tab',text:'아래 게시 칸에 넣기',onclick:()=>useDraft(out.value)}):null);
  const result=el('div',{hidden:true},out,actions);
  const sync=()=>{const n=left(kind.value);if(free)for(const o of kind.options)o.textContent=`${DRAFT_KINDS[o.value].label} · ${left(o.value)}회`;make.disabled=free&&n<=0;msg.textContent=free?(n?`${st.plan.label} · 이번 달 ${DRAFT_KINDS[kind.value].label} ${n}회 남음`:`이번 달 ${DRAFT_KINDS[kind.value].label} 무료 사용량을 모두 썼습니다.`):''};
  kind.addEventListener('change',sync);
  const form=el('form',{onsubmit:e=>{e.preventDefault();const text=draftFocus(topic.value,focus.value);if(!text||(free&&left(kind.value)<=0))return;
    if(free){const u=usage();u[kind.value]=Number(u[kind.value]||0)+1;try{localStorage.setItem(store,JSON.stringify(u))}catch{}}
    out.value=buildDraft(kind.value,st.name,text,tone.value,topic.value,toneText.value);result.hidden=false;sync()}},
    el('div',{class:'my-min-grid'},storeField('만들 글',kind),storeField('말투',tone),toneField,storeField('알리고 싶은 내용',topic),storeField('자세한 내용',focus)),make);
  sync();
  return el('section',{class:'my-min-card'},el('h3',{text:'가게 소식·홍보글 초안 만들기'}),form,msg,result);
}
function storeField(label,input){return el('label',{class:'my-min-field'},el('span',{text:label}),input)}
const PUBLISH_ERROR=Object.freeze({SUBJECT_FORBIDDEN:'이 가게의 전용 공간이 아직 열리지 않았거나 게시 권한이 없습니다. 「채널·요금제 관리」에서 확인해 주세요.',SUBJECT_READ_ONLY:'이 계정은 이 가게를 조회만 할 수 있습니다.',AUTH_REQUIRED:'로그인이 만료되었습니다. 다시 로그인해 주세요.',CHANNEL_PLAN_SCHEDULE_NOT_ALLOWED:'지금 구독 상품에서는 쓸 수 없는 게시 방식입니다.',CHANNEL_PLAN_LIMIT_REACHED:'구독 상품의 채널 수를 넘었습니다. 채널을 줄여 주세요.',NO_OWNED_CHANNELS:'게시할 수 있는 채널이 없습니다. 채널 연결을 확인해 주세요.',INVALID_SCHEDULE:'예약 시간을 확인해 주세요.',JOB_NOT_CANCELLABLE:'이미 게시되었거나 취소된 글입니다.'});
const JOB_STATE=Object.freeze({queued:'게시 대기',scheduled:'예약됨',publishing:'게시 중',retrying:'다시 시도 중',published:'게시 완료',failed:'실패',cancelled:'취소됨',credentials_required:'채널 재연결 필요'});
async function publishFetch(id,path,options={}){
  const s=session();if(!s)throw new Error(PUBLISH_ERROR.AUTH_REQUIRED);
  const r=await fetch(PUBLISH_API+path+'?'+new URLSearchParams({subject_type:'store',subject_key:id}),{...options,cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+s.access_token,accept:'application/json',...(options.body?{'content-type':'application/json'}:{}),...options.headers}});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(PUBLISH_ERROR[d.error]||('요청을 처리하지 못했습니다. ('+(d.error||r.status)+')'));return d;
}
function storePublish(st,can){
  const text=el('textarea',{rows:5,maxlength:2000,placeholder:'게시할 글'}),when=el('input',{type:'datetime-local'}),repeat=el('select',{},...[['','반복 안 함'],['daily','매일'],['weekly','매주'],['monthly','매월']].map(([value,label])=>el('option',{value,text:label})));
  const channels=el('div',{class:'my-lib-actions'},el('span',{class:'my-min-note',text:'연결된 채널을 확인하고 있습니다…'})),jobs=el('div',{}),msg=el('p',{class:'my-min-msg',role:'status'});
  const picked=()=>[...channels.querySelectorAll('input:checked')].map(i=>Number(i.value));
  const loadJobs=async()=>{try{const d=await publishFetch(st.id,'/v1/jobs');jobs.replaceChildren(...(d.jobs?.length?d.jobs.slice(0,10).map(j=>el('div',{class:'my-store-row'},
    el('span',{},el('b',{text:j.title||String(j.caption||'').slice(0,30)||'게시글'}),el('small',{text:` ${j.display_name||j.provider} · ${new Date(j.scheduled_at).toLocaleString('ko-KR',{dateStyle:'short',timeStyle:'short'})} · ${JOB_STATE[j.status]||j.status}`})),
    ['queued','scheduled','retrying'].includes(j.status)?el('button',{type:'button',class:'my-tab',text:'취소',onclick:async e=>{e.target.disabled=true;try{await publishFetch(st.id,`/v1/jobs/${Number(j.id)}/cancel`,{method:'POST'});await loadJobs()}catch(error){msg.textContent=error.message;e.target.disabled=false}}}):null)):[el('p',{class:'my-min-note',text:'아직 게시·예약한 글이 없습니다.'})]))}catch(error){jobs.replaceChildren(el('p',{class:'my-min-note',text:error.message}))}};
  publishFetch(st.id,'/v1/channels').then(d=>{const list=(d.channels||[]).filter(c=>c.status==='active');
    channels.replaceChildren(...(list.length?list.map(c=>el('label',{class:'my-lib-choice'},el('input',{type:'checkbox',value:c.id}),el('span',{text:c.display_name||c.provider}))):[el('span',{class:'my-min-note',text:'연결된 채널이 없습니다.'}),marketingLink(st,'publish','채널 연결하기 ↗')]))},
    error=>channels.replaceChildren(el('span',{class:'my-min-note',text:error.message})));
  loadJobs();
  // 응답을 못 받고 다시 누를 때 두 번 게시되지 않도록, 같은 내용이면 같은 요청 번호를 쓴다.
  let lastBody='',lastKey='';
  const send=async(button,later)=>{
    const ids=picked(),caption=text.value.trim();
    if(!caption)return void(msg.textContent='게시할 글을 적어 주세요.');
    if(!ids.length)return void(msg.textContent='게시할 채널을 골라 주세요.');
    let at='';if(later){const t=Date.parse(when.value);if(!(t>Date.now()))return void(msg.textContent='지금보다 뒤의 예약 시간을 골라 주세요.');at=new Date(t).toISOString()}
    const rule=later&&can.repeat?repeat.value:'';
    if(!confirm(`${st.name} — 채널 ${ids.length}곳에 ${later?new Date(at).toLocaleString('ko-KR')+' 게시로 예약':'지금 바로 게시'}할까요?`))return;
    const sig=JSON.stringify([caption,ids,at,rule]);if(sig!==lastBody){lastBody=sig;lastKey=crypto.randomUUID()}
    button.disabled=true;msg.textContent='등록하고 있습니다…';
    try{await publishFetch(st.id,'/v1/publish',{method:'POST',headers:{'idempotency-key':lastKey},body:JSON.stringify({content:{title:st.name+' 소식',contentType:'social_post',caption,source:'human',data:{from:'cgma-my-store'}},channelIds:ids,scheduledAt:at||new Date().toISOString(),recurrenceRule:rule,requestedBy:'human'})});
      lastBody='';msg.textContent=later?'예약했습니다.':'게시 대기열에 등록했습니다. 결과는 아래 목록에서 확인하세요.';await loadJobs()}
    catch(error){msg.textContent=error.message}finally{button.disabled=false}
  };
  const node=el('section',{class:'my-min-card'},el('h3',{text:can.schedule?'게시 · 예약 게시':'지금 게시'}),storeField('게시할 글',text),el('strong',{class:'my-min-label',text:'게시할 채널'}),channels,
    can.schedule?el('div',{class:'my-min-grid'},storeField('예약 시간',when),can.repeat?storeField('반복',repeat):null):null,
    el('div',{class:'my-min-actions'},el('button',{type:'button',class:'my-tab my-min-primary',text:'지금 게시',onclick:e=>send(e.currentTarget,false)}),can.schedule?el('button',{type:'button',class:'my-tab',text:'예약하기',onclick:e=>send(e.currentTarget,true)}):null),
    msg,el('strong',{class:'my-min-label',text:'최근 게시·예약'}),jobs);
  return {node,setText:value=>{text.value=value.slice(0,2000);text.focus();text.scrollIntoView({block:'center'})}};
}
// 회의록 한 건 = 한 줄. 누르면 그 자리에서 펼쳐지고 다시 누르면 접힌다(2026-12-28 회장 지시). 내용은 처음 펼칠 때 만든다.
// ── 회의별 요약 PDF(2026-12-28 회장 지시) ── 화면에서 A4 한두 장으로 그려 바로 내려받는다(내용은 서버·외부로 보내지 않는다).
// 임원은 작성한 회의록 전체 안건을, 정회원은 서버가 준 공개본(요약·결정 사항)만 담는다.
export function minutesBrief(m,max=420){
  const own=String(m.summary||'').trim();if(own)return own;
  const lines=String(m.body||'').split('\n').map(x=>x.trim().replace(/^#+\s*/,'')).filter(Boolean);
  let out='';for(const line of lines){if((out+line).length>max)return out?out.trimEnd()+'\n…':line.slice(0,max)+'…';out+=line+'\n'}
  return out.trimEnd();
}
export function minutesPdfBlocks(m,{officer=false}={}){
  const brief=minutesBrief(m),out=[{type:'title',text:m.title||'회의록'},{type:'meta',text:'일자  '+dateLabel(m.meetingDate)+'  ·  '+(m.kind||'회의')}];
  if(officer&&m.attendees)out.push({type:'meta',text:'참석  '+m.attendees});
  if(officer&&m.state!=='approved')out.push({type:'meta',text:'상태  '+(STATE_LABEL[m.state]||m.state)+' (확정 전)'});
  if(brief)out.push({type:'h',text:'회의 요약'},...brief.split('\n').map(x=>x.trim()).filter(Boolean).map(text=>/^[-•]\s*/.test(text)?{type:'li',mark:'·',text:text.replace(/^[-•]\s*/,'')}:{type:'p',text}));
  const all=(m.decisions||[]).map(d=>typeof d==='string'?{text:d,status:'agreed'}:d).filter(d=>d?.text);
  for(const [status,label] of [['agreed','결정 사항'],['proposed','논의 안건'],['deferred','보류'],['disputed','이견']]){
    const rows=all.filter(d=>d.status===status);if(rows.length)out.push({type:'h',text:label},...rows.map((d,i)=>({type:'li',mark:(i+1)+'.',text:d.text})));
  }
  if(out.every(b=>b.type==='title'||b.type==='meta'))out.push({type:'p',text:'적힌 요약이나 결정 사항이 없습니다.'});
  return out;
}
// 띄어쓰기에서 줄을 바꾸고, 한 낱말이 너무 길면 글자에서 자른다.
export function wrapText(text,width,measure){
  const lines=[];let line='';
  for(const word of String(text).split(/\s+/).filter(Boolean)){
    const next=line?line+' '+word:word;if(measure(next)<=width){line=next;continue}
    if(line){lines.push(line);line=''}
    if(measure(word)<=width){line=word;continue}
    for(const ch of word){if(line&&measure(line+ch)>width){lines.push(line);line=''}line+=ch}
  }
  if(line)lines.push(line);return lines;
}
// 쪽마다 JPEG 한 장을 담는 A4 PDF.
export function imagePdf(pages){
  const enc=new TextEncoder(),chunks=[],offsets=[];let length=0;
  const push=v=>{const b=typeof v==='string'?enc.encode(v):v;chunks.push(b);length+=b.length};
  const obj=(id,...parts)=>{offsets[id]=length;push(id+' 0 obj\n');parts.forEach(push);push('\nendobj\n')};
  push('%PDF-1.4\n');push(new Uint8Array([37,226,227,207,211,10]));
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,`<< /Type /Pages /Kids [${pages.map((_,i)=>3+i*3+' 0 R').join(' ')}] /Count ${pages.length} >>`);
  pages.forEach((p,i)=>{const id=3+i*3,draw='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
    obj(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
    obj(id+1,`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,p.jpeg,'\nendstream');
    obj(id+2,`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`)});
  const start=length,count=offsets.length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);for(let i=1;i<count;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
  const out=new Uint8Array(length);let at=0;for(const c of chunks){out.set(c,at);at+=c.length}return out;
}
const PDF_STYLE=Object.freeze({title:{size:50,weight:800,color:'#143f35',lead:1.3,before:0,after:22},meta:{size:27,weight:500,color:'#4b5a55',lead:1.5,before:0,after:2},h:{size:32,weight:800,color:'#143f35',lead:1.4,before:40,after:10},p:{size:29,weight:400,color:'#1d2925',lead:1.6,before:0,after:8},li:{size:29,weight:400,color:'#1d2925',lead:1.6,before:0,after:8}});
async function minutesPdf(m,options){
  await document.fonts?.ready;
  const W=1488,H=2105,X=130,TOP=190,BOTTOM=H-150,pages=[];let c,y;
  const font=s=>`${s.weight} ${s.size}px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif`;
  const label={size:24,weight:700};
  const open=()=>{const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,W,H);c.textBaseline='top';
    c.font=font(label);c.fillStyle='#143f35';c.fillText('청계면상인회 · 회의 요약',X,96);c.fillRect(X,140,W-X*2,3);pages.push(canvas);y=TOP};
  open();
  for(const b of minutesPdfBlocks(m,options)){
    const s=PDF_STYLE[b.type],indent=b.type==='li'?52:0,step=Math.round(s.size*s.lead);c.font=font(s);
    const lines=wrapText(b.text,W-X*2-indent,t=>c.measureText(t).width);
    y+=s.before;if(y+step*(b.type==='h'?3:1)>BOTTOM)open();
    lines.forEach((line,i)=>{if(y+step>BOTTOM)open();c.font=font(s);c.fillStyle=s.color;if(indent&&i===0)c.fillText(b.mark,X,y);c.fillText(line,X+indent,y);y+=step});
    y+=s.after;
  }
  const made=new Date(Date.now()+9*3600e3).toISOString().slice(0,10).replaceAll('-','.');
  const images=pages.map((canvas,i)=>{const p=canvas.getContext('2d');p.font=font({size:21,weight:500});p.fillStyle='#6b7a75';p.fillText((options?.officer?'임원용':'정회원 공개본')+' · '+made+' 내려받음',X,H-96);const n=(i+1)+' / '+pages.length;p.fillText(n,W-X-p.measureText(n).width,H-96);
    return {width:W,height:H,jpeg:Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.9).split(',')[1]),ch=>ch.charCodeAt(0))}});
  return new Blob([imagePdf(images)],{type:'application/pdf'});
}
export const minutesPdfName=m=>`${String(m.meetingDate||'').slice(2).replaceAll('-','')} ${String(m.title||'회의록').replace(/[^\p{L}\p{N} ._-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,60)} 요약.pdf`;
function pdfButton(m,options){
  const b=el('button',{type:'button',class:'my-tab my-min-pdf',text:'PDF','aria-label':`${m.title} 요약 PDF 내려받기`,title:'요약 PDF 내려받기'});
  b.addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();if(b.disabled)return;b.disabled=true;b.textContent='만드는 중';
    try{const blob=await minutesPdf(m,options),name=minutesPdfName(m);
      // 카카오톡 안에서 연 화면은 파일 저장이 막혀 있어, 되는 휴대폰에서는 공유 창(파일에 저장)으로 넘긴다.
      const file=typeof File==='function'?new File([blob],name,{type:'application/pdf'}):null;
      if(/KAKAOTALK/i.test(navigator.userAgent)&&file&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:name});
      else{const url=URL.createObjectURL(blob),a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
      b.textContent='PDF'}
    catch(error){b.textContent=error?.name==='AbortError'?'PDF':'다시'}finally{b.disabled=false}});
  return b;
}
function minutesRow(m,badge,fill,pdf=null){
  const row=el('details',{class:'my-min-item'},el('summary',{},el('time',{datetime:m.meetingDate,title:dateLabel(m.meetingDate),text:String(m.meetingDate).slice(2).replaceAll('-','.')}),el('b',{text:m.title}),el('span',{class:'my-badge',text:badge}),pdf?pdfButton(m,pdf):null));
  row.addEventListener('toggle',()=>{if(row.open&&!row.dataset.filled){row.dataset.filled='1';fill(row)}});
  return row;
}
async function memberMinutes(openId=''){
  const {items=[]}=await minutesFetch('/published');
  const wrap=el('div',{class:'my-min'},el('h2',{text:'회의록'}),el('p',{class:'my-min-note',text:'임원회의·총회에서 결정된 사항을 최근 회의부터 공개합니다. 「PDF」를 누르면 회의별 요약을 내려받습니다.'}));
  if(!items.length){wrap.append(el('p',{class:'my-min-empty',text:'아직 공개된 회의록이 없습니다.'}));return wrap}
  const list=el('div',{class:'my-min-list'});wrap.append(list);
  for(const m of items){list.append(minutesRow(m,m.kind,row=>{
    const card=el('div',{class:'my-min-item-body'});row.append(card);
    if(m.summary)card.append(el('p',{class:'my-min-summary',text:m.summary}));
    if(m.decisions.length){const ol=el('ol',{class:'my-min-decisions','aria-label':'결정 사항'});for(const t of m.decisions)ol.append(el('li',{text:t}));card.append(el('strong',{class:'my-min-label',text:'결정 사항'}),ol)}
    if(m.photos?.length){
      const row=el('div',{class:'my-min-photos'});
      m.photos.forEach((photo,i)=>{const name=`${m.title} 사진 ${i+1}`,img=el('img',{alt:name}),a=el('a',{download:name+'.jpg',title:'눌러서 저장'},img);row.append(a);
        minutesRaw(`/${m.id}/photos/${photo.id}`).then(r=>r.blob()).then(blobToDataUrl).then(src=>{img.src=src;a.href=src}).catch(()=>a.remove())});
      card.append(row);
    }
    if(!card.children.length)card.append(el('p',{class:'my-min-empty',text:'공개된 결정 사항이 없습니다.'}));
  },{officer:false}));
    if(m.id===openId)list.lastElementChild.open=true;
  }
  return wrap;
}
function memberGuide(){
  const sec=(title,...lines)=>el('section',{class:'my-min-card'},el('h3',{text:title}),el('ul',{},...lines.map(t=>el('li',{text:t}))));
  return el('div',{class:'my-min'},el('h2',{text:'회원 공지'}),
    sec('가입 및 회비','신규회원: 가입비 5만원, 연회비 6만원','기존회원: 연회비 6만원(월 단위 구분 없음)','회비 납부계좌: 신한은행 100-037-318876','12월에 내는 회비는 다음 해 회비로 처리합니다.','주변 상인에게 정회원 가입을 추천해 주세요.'),
    sec('회원 소통방 이용','프로필을 상가명/성명으로 변경해 주세요.','개별 홍보글은 임원을 통해 게시해 주세요.','유용한 정보 공유는 1일 1회 자유롭게 해 주세요.','단체대화방의 단순 답장은 이모티콘 체크를 이용해 주세요.'),
    sec('상권 생활 안내','상가별 쓰레기 배출: 오전 8시 이전 또는 오후 6시 이후','상시 신고: 안전신문고·국민신문고 앱','주간 주차단속 문의: 무안군청 061-450-5680','야간 문의: 청계파출소 061-452-5112'));
}
// ── 회원상태(2026-12-23 회장 지시): 회비 납부 확인 중 / 완료 — 정회원 승인이 나머지 탭을 연다 ──
const STATUS_API='/storage/api/control/storage/google/cgma-member-status';
const FEE_LINES=Object.freeze(['신규회원: 가입비 5만원 + 연회비 6만원','기존회원: 연회비 6만원','납부계좌: 신한은행 100-037-318876 (청계면상인회)','12월에 내는 회비는 다음 해 회비로 처리합니다.']);
async function fetchMemberState(){
  const s=session();if(!s)return null;
  try{const r=await fetch(STATUS_API,{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
    const d=await r.json().catch(()=>({}));if(!r.ok)return {error:true,status:r.status,message:d.error||('오류 '+r.status)};return d}
  catch(error){return {error:true,message:error?.message||'네트워크 오류'}}
}
const won=n=>Number(n).toLocaleString('ko-KR')+'원';
const ymd=v=>String(v||'').slice(0,10).replaceAll('-','. ');
// 화면 문구(테스트로 고정): 상태 → [배지, 제목, 설명]
export function memberStatusCopy(state){
  if(!state||state.error)return {tone:'warn',badge:'확인 필요',title:'회원 상태를 확인하지 못했습니다',lead:'잠시 후 다시 열어 주세요. 계속되면 임원에게 알려 주세요.'};
  // 2026-12-23(22:00) 회장 지시: 최고관리자는 정회원 여부와 관계없이 정회원으로 등록(마이페이지·사이트관리 제한 없음).
  // 정회원 수에는 사업자번호가 있는 「내 가게」가 연결된 때만 넣는다 — 그 여부를 함께 알린다.
  if(state.member&&state.memberVia==='super_admin'){const c=state.count||{};
    const note=c.included?'정회원 수에 포함됩니다(내 가게 '+(c.stores||[]).join(', ')+' · 사업자번호 확인).':c.reason==='no_biz_no'?'내 가게는 연결되어 있지만 상가명부에 사업자번호가 없어 정회원 수에서는 제외됩니다.':c.reason==='unchecked'?'정회원 수 포함 여부를 지금 확인하지 못했습니다(포함되지 않은 것으로 봅니다).':'사업자번호가 있는 내 가게가 연결되지 않아 정회원 수에서는 제외됩니다.';
    return {tone:'ok',badge:'정회원',title:'정회원 · 최고관리자 등록',lead:'회원공지 · 정관 · 예산안 · 회의록 · 소식지 · 자료실을 모두 볼 수 있습니다. '+note}}
  if(state.member)return {tone:'ok',badge:'정회원',title:'정회원 승인 완료 · 회비 납부 확인 완료',lead:'회원공지 · 정관 · 예산안 · 회의록 · 소식지 · 자료실을 모두 볼 수 있습니다.'};
  if(state.status==='pending')return {tone:'wait',badge:'납부 확인 중',title:'회비 납부 확인 중',lead:'정회원 신청이 접수되었습니다'+(state.application?.requestedAt?'('+ymd(state.application.requestedAt)+'.)':'')+'. 회비 입금을 확인하는 중입니다. 임원이 납부를 확인하고 승인하면 나머지 메뉴가 열립니다.'};
  if(state.status==='rejected')return {tone:'warn',badge:'반려',title:'정회원 신청이 반려되었습니다',lead:'자세한 사유는 임원에게 문의해 주세요. 내용을 고쳐 아래에서 다시 신청할 수 있습니다.'};
  return {tone:'info',badge:'무료회원',title:'아직 정회원이 아닙니다',lead:'아래 정회원 신청서를 내고 회비를 납부하면, 임원이 납부를 확인한 뒤 승인합니다. 승인되면 회원공지 · 정관 · 예산안 · 회의록 · 소식지 · 자료실이 열립니다.'};
}
// 연도별 회비 줄: 올해(1~11월), 12월에는 올해와 다음 해. 명단에서 본인 줄을 찾은 때만 납부일·금액을 보인다.
export function duesLines(state){
  if(!state?.member)return [];
  // 최고관리자 등록으로 정회원인 계정은 회비 승인 절차를 거치지 않았으니, 명단 기록이 없으면 회비 줄을 만들지 않는다.
  if(state.memberVia==='super_admin'&&!(Array.isArray(state.dues)&&state.dues.length))return [];
  const today=state.today||{},year=Number(today.year)||new Date().getFullYear(),dec=Number(today.month)===12;
  const dues=Array.isArray(state.dues)?state.dues:[];const by=new Map(dues.map(d=>[String(d.year),d]));
  const years=dec?[year,year+1]:[year];
  return years.map(y=>{const d=by.get(String(y));
    if(d)return {year:y,paid:true,text:`${y}년 회비 — 납부 완료 (${d.paidOn}${d.amount?' · '+won(d.amount):''})`};
    if(y>year)return {year:y,paid:false,text:`${y}년 회비 — 아직 납부 전입니다. 12월에 내는 회비는 ${y}년 회비로 처리됩니다.`};
    if(dues.length)return {year:y,paid:false,text:`${y}년 회비 — 납부 기록 확인 중입니다. 총무가 명단에 올리면 여기에 표시됩니다.`};
    return {year:y,paid:true,text:`${y}년 회비 — 정회원 승인 때 총무가 납부를 확인했습니다.`};
  });
}
async function memberStatusPanel(box,run){
  if(!memberState||memberState.error)memberState=await fetchMemberState();
  if(run!==localRun)return;
  const st=memberState,copy=memberStatusCopy(st);
  const wrap=el('div',{class:'my-min my-status'},el('h2',{text:'회원상태'}));
  if(lockedFrom)wrap.append(el('p',{class:'my-lock-note',role:'note',text:`「${lockedFrom}」은(는) 정회원 승인 후 볼 수 있습니다.`}));
  const card=el('section',{class:'my-min-card my-status-card','data-tone':copy.tone,'aria-label':'회원 상태'},
    el('header',{},el('span',{class:'my-badge',text:copy.badge}),st?.email?el('span',{text:st.email}):null),
    el('h3',{text:copy.title}),el('p',{class:'my-min-note',text:copy.lead}));
  const lines=duesLines(st);
  if(lines.length){const ul=el('ul',{class:'my-dues','aria-label':'연도별 회비'});for(const l of lines)ul.append(el('li',{'data-paid':String(l.paid),text:l.text}));card.append(ul)}
  if(st?.error)card.append(el('button',{type:'button',class:'my-tab',text:'다시 확인',onclick:()=>{memberState=null;select('my-member')}}));
  wrap.append(card);
  if(!st?.member)wrap.append(el('section',{class:'my-min-card','aria-label':'회비 안내'},el('h3',{text:'회비 안내'}),el('ul',{},...FEE_LINES.map(t=>el('li',{text:t})))));
  else if(lines.some(l=>!l.paid))wrap.append(el('p',{class:'my-min-note',text:'납부계좌: 신한은행 100-037-318876 (청계면상인회)'}));
  box.replaceChildren(wrap);
  // 신청 전·반려면 같은 화면 아래에 정회원 신청서를 연다(상인회 회원 화면, 마이페이지 틀 안).
  if(st&&!st.error&&!st.member&&st.status!=='pending'){const frame=$('view'),src=embedSrc('/cgma/member/?embed=my');if(frame.getAttribute('src')!==src){frame.style.height='';frame.setAttribute('src',src)}$('frameBox').hidden=false}
  if(st&&!st.error){drawSubTabs()}
}
// ── 소식지(2026-12-23): 받기 설정과 소식지 목록을 한 화면에(/api/sosik/my — 로그인한 본인 메일만) ──
function issueHref(url){try{const u=new URL(url);if(u.origin==='https://ekodi.kr'&&u.pathname.startsWith('/sosik/'))return u.pathname}catch{}return '/sosik/cgma'}
async function newsletterCall(method,body){
  const s=session();if(!s)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});
  const r=await fetch('/api/sosik/my?site=cgma',{method,cache:'no-store',credentials:'omit',headers:{authorization:'Bearer '+s.access_token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||('오류 '+r.status)),{status:r.status});return d;
}
async function memberNewsletter(){
  const wrap=el('div',{class:'my-min my-nl'});
  const paint=(d,msgText='')=>{
    const on=Boolean(d.subscribed),items=Array.isArray(d.newsletters)?d.newsletters:[];
    const msg=el('p',{class:'my-min-msg',role:'status',text:msgText});
    const toggle=el('button',{type:'button',class:on?'my-tab':'my-tab my-tab-primary',text:on?'그만 받기':'소식지 받기'});
    toggle.addEventListener('click',async()=>{toggle.disabled=true;toggle.textContent='저장 중…';msg.textContent='저장하는 중…';
      try{const next=await newsletterCall('PUT',{subscribed:!on});paint(next,next.subscribed?'신청되었습니다. 새 소식지를 메일로 보내 드립니다.':'더 이상 메일로 보내지 않습니다.')}
      catch(error){toggle.disabled=false;toggle.textContent=on?'그만 받기':'소식지 받기';msg.textContent='저장하지 못했습니다. '+error.message}});
    const setting=el('section',{class:'my-min-card','aria-label':'내 소식지 받기 설정'},
      el('header',{},el('b',{text:'내 소식지 받기'}),el('span',{class:'my-badge',text:on?'받는 중':'받지 않음'})),
      el('p',{class:'my-min-note',text:(on?'새 소식지를 이 메일로 받습니다: ':'새 소식지를 메일로 받으려면 「소식지 받기」를 누르세요. 받는 메일: ')+(d.email||'')}),toggle,msg);
    const list=el('section',{class:'my-min-card','aria-label':'소식지 목록'},el('h3',{text:'최근 소식지'}));
    if(items.length){const ul=el('ul',{class:'my-nl-list'});for(const n of items)ul.append(el('li',{},el('a',{href:issueHref(n.url),text:n.title||'소식지'}),el('small',{text:[n.periodLabel,String(n.publishedAt||'').slice(0,10)].filter(Boolean).join(' · ')}),n.received?el('span',{class:'my-badge',text:'받음'}):null));list.append(ul)}
    else list.append(el('p',{class:'my-min-empty',text:'아직 공개된 소식지가 없습니다.'}));
    list.append(el('p',{class:'my-min-note'},el('a',{href:'/sosik/cgma',text:'소식지 전체 보기 →'})));
    wrap.replaceChildren(el('h2',{text:'소식지'}),el('p',{class:'my-min-note',text:'청계면상인회 소식지를 메일로 받을지 정하고, 지난 소식지를 여기서 봅니다.'}),setting,list);
  };
  paint(await newsletterCall('GET'));
  return wrap;
}
// 안건 초안(2026-12-28 회장 지시): 회의록 화면 안의 회장 전용 탭. 서버가 회장(최고관리자)에게만 내용을 보낸다.
let minutesView=params.get('view')==='agenda'?'agenda':'minutes';
function minutesTabs(box,run){
  const tab=(id,label)=>el('button',{type:'button',class:'my-tab',role:'tab','aria-selected':String(minutesView===id),text:label,onclick:()=>{if(minutesView===id)return;minutesView=id;officerMinutes(box,run)}});
  return el('div',{class:'my-grp my-min-views',role:'tablist','aria-label':'회의록 구분'},tab('minutes','회의록'),tab('agenda','안건 초안 (회장용)'));
}
// 「## 」은 소제목, 「- 」은 목록, 모두 글자로만 넣는다.
export function agendaBlocks(text){
  const out=[];
  for(const raw of String(text||'').split('\n')){const line=raw.trim();if(!line)continue;
    if(line.startsWith('## '))out.push({type:'h',text:line.slice(3)});
    else if(line.startsWith('- ')){const last=out.at(-1);if(last?.type==='ul')last.items.push(line.slice(2));else out.push({type:'ul',items:[line.slice(2)]})}
    else out.push({type:'p',text:line})}
  return out;
}
// 링크 뒤(#agenda=)에 담아 보낸 초안을 새 초안 칸에 채운다. 주소의 # 뒤는 서버로 가지 않으며, 저장은 회장이 직접 누를 때만 한다.
export function agendaFromHash(hash){
  const packed=/[#&]agenda=([\w-]+)/.exec(hash||'')?.[1];if(!packed)return null;
  try{const bin=atob(packed.replaceAll('-','+').replaceAll('_','/'));const d=JSON.parse(new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0))));
    return typeof d?.b==='string'&&typeof d?.t==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.d||'')?{meetingDate:d.d,title:d.t.slice(0,120),body:d.b.slice(0,20000)}:null}catch{return null}
}
let incomingAgenda=agendaFromHash(globalThis.location?.hash);
function agendaForm(item,{reload,cancel}){
  const field=(label,input)=>el('label',{class:'my-min-field'},el('span',{text:label}),input);
  const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
  const date=el('input',{type:'date',value:item?.meetingDate||today,required:true}),title=el('input',{type:'text',maxlength:120,value:item?.title||'',placeholder:'예: 1월 임원회의 안건'});
  const body=el('textarea',{rows:12,maxlength:20000,placeholder:'## 소제목\n- 항목\n일반 문장'});body.value=item?.body||'';
  const msg=el('p',{class:'my-min-msg',role:'status'});
  const save=el('button',{type:'button',class:'my-tab my-min-primary',text:'저장',onclick:async()=>{
    save.disabled=true;msg.textContent='저장 중…';const payload={meetingDate:date.value,title:title.value,body:body.value};
    try{const d=item?.id?await minutesFetch('/agendas/'+item.id,{method:'PUT',body:JSON.stringify({...payload,version:item.version})}):await minutesFetch('/agendas',{method:'POST',body:JSON.stringify(payload)});
      if(!item?.id&&incomingAgenda){incomingAgenda=null;history.replaceState(history.state,'',location.pathname+location.search)}
      reload(d.item.id)}catch(error){save.disabled=false;msg.textContent=error.message}}});
  return el('form',{class:'my-min-editor',onsubmit:e=>e.preventDefault()},el('div',{class:'my-min-grid'},field('회의 일자',date),field('제목',title)),field('안건 내용',body),el('div',{class:'my-min-actions'},save,el('button',{type:'button',class:'my-tab',text:'취소',onclick:cancel})),msg);
}
async function chairAgendas(box,run,openId=''){
  let items;try{({items=[]}=await minutesFetch('/agendas'))}catch(error){if(run===localRun)box.replaceChildren(el('div',{class:'my-min'},minutesTabs(box,run),el('p',{class:'my-min-empty',text:'안건 초안을 불러오지 못했습니다. '+error.message})));return}
  if(run!==localRun)return;
  const reload=id=>chairAgendas(box,run,id),newBox=el('div',{}),list=el('div',{class:'my-min-list'}),openNew=draft=>newBox.replaceChildren(agendaForm(draft,{reload,cancel:()=>newBox.replaceChildren()}));
  const fill=m=>row=>{
    const body=el('div',{class:'my-min-item-body'}),msg=el('p',{class:'my-min-msg',role:'status'});row.append(body);
    const view=()=>body.replaceChildren(el('div',{class:'my-agenda'},...agendaBlocks(m.body).map(b=>b.type==='h'?el('h3',{text:b.text}):b.type==='ul'?el('ul',{},...b.items.map(t=>el('li',{text:t}))):el('p',{text:b.text}))),
      el('div',{class:'my-min-actions'},el('button',{type:'button',class:'my-tab my-min-primary',text:'고치기',onclick:()=>body.replaceChildren(agendaForm(m,{reload,cancel:view}))}),
        el('button',{type:'button',class:'my-tab',text:'복사',onclick:async()=>{try{await navigator.clipboard.writeText(m.title+'\n\n'+m.body);msg.textContent='복사했습니다.'}catch{msg.textContent='복사하지 못했습니다. 「고치기」에서 글을 길게 눌러 복사해 주세요.'}}}),
        el('button',{type:'button',class:'my-tab',text:'삭제',onclick:async()=>{if(!confirm('이 안건 초안을 삭제할까요?'))return;try{await minutesFetch('/agendas/'+m.id+'?version='+m.version,{method:'DELETE'});reload('')}catch(error){msg.textContent=error.message}}}),
        el('button',{type:'button',class:'my-tab',text:'접기',onclick:()=>{row.open=false}})),msg);
    view();
  };
  let target=null;for(const m of items){const row=minutesRow(m,'초안',fill(m));if(m.id===openId)target=row;list.append(row)}
  box.replaceChildren(el('div',{class:'my-min'},minutesTabs(box,run),el('div',{class:'my-min-head'},el('h2',{text:'안건 초안'}),el('button',{type:'button',class:'my-tab',text:'+ 새 초안',onclick:()=>openNew(null)})),el('p',{class:'my-min-note',text:'회장만 볼 수 있습니다.'}),newBox,items.length?list:el('p',{class:'my-min-empty',text:'저장된 안건 초안이 없습니다.'})));
  if(target)target.open=true;
  if(incomingAgenda)openNew(incomingAgenda);
}
// 기관별 제안서(2026-12-29 회장 지시): 기관마다 세부 탭 하나. 기관 이름과 본문은 저장된 자료에서만 온다(코드에 적지 않는다).
// 링크 뒤(#proposals=)에 담아 온 초안 묶음은 회장이 「모두 저장」을 눌러야 저장된다. 주소의 # 뒤는 서버로 가지 않는다.
export function proposalsFromHash(hash){
  const packed=/[#&]proposals=([\w-]+)/.exec(hash||'')?.[1];if(!packed)return [];
  try{const bin=atob(packed.replaceAll('-','+').replaceAll('_','/'));const list=JSON.parse(new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0))));
    return (Array.isArray(list)?list:[]).slice(0,20).filter(d=>['a','t','b'].every(k=>typeof d?.[k]==='string'&&d[k].trim())&&/^\d{4}-\d{2}-\d{2}$/.test(d.d||'')).map(d=>({agency:d.a.trim().slice(0,40),meetingDate:d.d,title:d.t.slice(0,120),body:d.b.slice(0,20000)}))}catch{return []}
}
export function proposalAgencies(items){return [...new Set((items||[]).map(i=>i.agency))]}
// 글 안의 구글 문서 주소만 링크로 바꾼다.
export function docLinkParts(text){return String(text||'').split(/(https:\/\/(?:docs|drive)\.google\.com\/[\w\-./?=&%#]+)/).filter(Boolean).map(t=>/^https:\/\/(?:docs|drive)\.google\.com\//.test(t)?{href:t}:{text:t})}
const docText=text=>docLinkParts(text).map(p=>p.href?el('a',{href:p.href,target:'_blank',rel:'noopener noreferrer',text:p.href.includes('docs.google.com')?'구글문서 열기 ↗':'파일 열기 ↗'}):p.text);
let incomingProposals=proposalsFromHash(globalThis.location?.hash),proposalAgency='';
const proposalSave=(item,payload)=>item?.id?minutesFetch('/proposals/'+item.id,{method:'PUT',body:JSON.stringify({...payload,version:item.version})}):minutesFetch('/proposals',{method:'POST',body:JSON.stringify(payload)});
function proposalForm(item,{agency='',reload,cancel}){
  const field=(label,input)=>el('label',{class:'my-min-field'},el('span',{text:label}),input);
  const org=el('input',{type:'text',maxlength:40,value:item?.agency||agency}),date=el('input',{type:'date',value:item?.meetingDate||new Date(Date.now()+9*3600e3).toISOString().slice(0,10)}),title=el('input',{type:'text',maxlength:120,value:item?.title||''});
  const body=el('textarea',{rows:16,maxlength:20000,placeholder:'## 소제목\n- 항목\n일반 문장'});body.value=item?.body||'';
  const msg=el('p',{class:'my-min-msg',role:'status'});
  const save=el('button',{type:'button',class:'my-tab my-min-primary',text:'저장',onclick:async()=>{
    save.disabled=true;msg.textContent='저장 중…';
    try{const d=await proposalSave(item,{agency:org.value,meetingDate:date.value,title:title.value,body:body.value});proposalAgency=d.item.agency;reload(d.item.id)}catch(error){save.disabled=false;msg.textContent=error.message}}});
  return el('form',{class:'my-min-editor',onsubmit:e=>e.preventDefault()},el('div',{class:'my-min-grid'},field('기관',org),field('작성일',date),field('제목',title)),field('제안 내용',body),el('div',{class:'my-min-actions'},save,el('button',{type:'button',class:'my-tab',text:'취소',onclick:cancel})),msg);
}
function incomingBox(items,reload){
  const has=d=>items.some(i=>i.agency===d.agency&&i.title===d.title),msg=el('p',{class:'my-min-msg',role:'status'});
  const save=el('button',{type:'button',class:'my-tab my-min-primary',text:'모두 저장',onclick:async()=>{
    save.disabled=true;msg.textContent='저장 중…';
    try{for(const d of incomingProposals)if(!has(d)){const {item}=await proposalSave(null,d);items.push(item)}
      incomingProposals=[];history.replaceState(history.state,'',location.pathname+location.search);reload('')}catch(error){save.disabled=false;msg.textContent=error.message}}});
  return el('div',{class:'my-min-card'},el('h3',{text:`받은 제안서 ${incomingProposals.length}건`}),el('ul',{},...incomingProposals.map(d=>el('li',{text:`${d.agency}: ${d.title}${has(d)?' (이미 저장됨)':''}`}))),el('div',{class:'my-min-actions'},save),msg);
}
async function chairProposals(box,run,openId=''){
  let items;try{({items=[]}=await minutesFetch('/proposals'))}catch(error){if(run===localRun)box.replaceChildren(el('p',{class:'my-min-empty',text:error.status===403?'제안서는 회장만 볼 수 있습니다.':'제안서를 불러오지 못했습니다. '+error.message}));return}
  if(run!==localRun)return;
  const reload=id=>chairProposals(box,run,id),agencies=proposalAgencies(items);
  if(!agencies.includes(proposalAgency))proposalAgency=agencies[0]||'';
  const newBox=el('div',{}),shown=items.filter(i=>i.agency===proposalAgency),list=el('div',{class:'my-min-list'});
  const fill=m=>row=>{
    const body=el('div',{class:'my-min-item-body'}),msg=el('p',{class:'my-min-msg',role:'status'});row.append(body);
    const view=()=>body.replaceChildren(el('div',{class:'my-agenda'},...agendaBlocks(m.body).map(b=>b.type==='h'?el('h3',{text:b.text}):b.type==='ul'?el('ul',{},...b.items.map(t=>el('li',{},...docText(t)))):el('p',{},...docText(b.text)))),
      el('div',{class:'my-min-actions'},el('button',{type:'button',class:'my-tab my-min-primary',text:'고치기',onclick:()=>body.replaceChildren(proposalForm(m,{reload,cancel:view}))}),
        el('button',{type:'button',class:'my-tab',text:'복사',onclick:async()=>{try{await navigator.clipboard.writeText(m.title+'\n\n'+m.body);msg.textContent='복사했습니다.'}catch{msg.textContent='복사하지 못했습니다. 「고치기」에서 글을 길게 눌러 복사해 주세요.'}}}),
        el('button',{type:'button',class:'my-tab',text:'삭제',onclick:async()=>{if(!confirm('이 제안서를 삭제할까요?'))return;try{await minutesFetch('/proposals/'+m.id+'?version='+m.version,{method:'DELETE'});reload('')}catch(error){msg.textContent=error.message}}})),msg);
    view();
  };
  for(const m of shown){const row=minutesRow(m,'검토용',fill(m));list.append(row);if(shown.length===1||m.id===openId)row.open=true}
  const tabs=el('div',{class:'my-grp my-min-views',role:'tablist','aria-label':'기관별 제안서'},...agencies.map(a=>el('button',{type:'button',class:'my-tab',role:'tab','aria-selected':String(a===proposalAgency),text:a,onclick:()=>{if(a!==proposalAgency){proposalAgency=a;reload('')}}})));
  box.replaceChildren(el('div',{class:'my-min'},el('div',{class:'my-min-head'},el('h2',{text:'제안서 (회장검토용)'}),el('button',{type:'button',class:'my-tab',text:'+ 새 제안서',onclick:()=>newBox.replaceChildren(proposalForm(null,{agency:proposalAgency,reload,cancel:()=>newBox.replaceChildren()}))})),
    el('p',{class:'my-min-note',text:'회장만 볼 수 있습니다.'}),incomingProposals.length?incomingBox(items,reload):null,agencies.length?tabs:null,newBox,shown.length?list:el('p',{class:'my-min-empty',text:'저장된 제안서가 없습니다.'})));
}
async function officerMinutes(box,run,openId=''){
  let data;try{data=await minutesFetch('')}catch(error){if(run===localRun)box.replaceChildren(el('p',{class:'my-min-empty',text:error.status===403?'회의록 작성은 상인회 임원만 할 수 있습니다.':'회의록을 불러오지 못했습니다. '+error.message}));return}
  if(run!==localRun)return;
  const {items=[],approver=false,kinds=[],statuses=[]}=data;
  const list=el('div',{class:'my-min-list'});
  const editorBox=el('div',{class:'my-min-editor-box'});
  const reload=id=>officerMinutes(box,run,id);
  const opts={approver,kinds,statuses,reload},itemRows=new Map();
  const openNew=()=>{editorBox.replaceChildren(editor(null,{...opts,close:()=>editorBox.replaceChildren()}));editorBox.scrollIntoView?.({block:'nearest'})};
  // 2026-12-23: 최근 기록이 위로(회의 일자 → 마지막 수정 순).
  items.sort((a,b)=>String(b.meetingDate).localeCompare(String(a.meetingDate))||String(b.updatedAt).localeCompare(String(a.updatedAt)));
  for(const m of items){
    const state=m.state==='draft'&&m.published?'정정중(공개본 유지)':STATE_LABEL[m.state]||m.state;
    const row=minutesRow(m,state,node=>node.append(el('div',{class:'my-min-item-body'},editor(m,{...opts,close:()=>{row.open=false}}))),{officer:true});
    itemRows.set(m.id,row);list.append(row);
  }
  const head=el('div',{class:'my-min-head'},el('h2',{text:'회의록 작성 · 승인'}),el('button',{type:'button',class:'my-tab',text:'+ 새 회의록',onclick:openNew}));
  const note=el('details',{class:'my-min-help'},el('summary',{text:'작성·공개 안내'}),el('p',{class:'my-min-note',text:(approver?'회장(최고관리자)이 쓴 회의록은 「저장하고 바로 승인 · 공개」로 곧바로 공개되고, 임원이 쓴 회의록은 검토요청이 오면 승인할 때 공개됩니다.':'임원 누구나 함께 작성·수정합니다. 「검토요청」 후 회장이 승인하면 공개됩니다.')+' 정회원 마이페이지 「회의록」 탭에는 「결정」으로 표시한 사항과 공개 요약만 최근 일자부터 보입니다. 회의 내용·참석자는 임원만 봅니다.'}));
  if(data.chair&&minutesView==='agenda')return chairAgendas(box,run);
  box.replaceChildren(el('div',{class:'my-min'},data.chair?minutesTabs(box,run):null,head,note,editorBox,items.length?list:el('p',{class:'my-min-empty',text:'아직 작성된 회의록이 없습니다.'})));
  const target=openId&&itemRows.get(openId);if(target){target.open=true;target.scrollIntoView?.({block:'nearest'})}
}
function editor(item,{approver,kinds,statuses,reload,close}){
  const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
  const v=item||{meetingDate:today,kind:'임원회의',title:'',attendees:'',summary:'',body:'',decisions:[]};
  const frozen=item?.state==='approved';
  const field=(label,input)=>el('label',{class:'my-min-field'},el('span',{text:label}),input);
  const date=el('input',{type:'date',value:v.meetingDate,required:true,disabled:frozen});
  const kind=el('select',{disabled:frozen},...kinds.map(k=>el('option',{value:k,text:k,selected:k===v.kind})));
  const title=el('input',{type:'text',maxlength:120,value:v.title||'',placeholder:'예: 12월 임원회의',required:true,disabled:frozen});
  const attendees=el('input',{type:'text',maxlength:500,value:v.attendees||'',placeholder:'예: 회장, 사무국장, 총무',disabled:frozen});
  const summary=el('textarea',{rows:2,maxlength:2000,disabled:frozen,placeholder:'정회원에게 함께 보이는 한두 줄 요약'});summary.value=v.summary||'';
  const body=el('textarea',{rows:Math.min(8,Math.max(3,String(v.body||'').split('\n').length+1)),maxlength:20000,disabled:frozen,placeholder:'회의 내용(임원만 봅니다)'});body.value=v.body||'';
  const rows=el('div',{class:'my-min-decision-rows'});
  const addRow=(d={text:'',status:'agreed'})=>{const t=el('input',{type:'text',maxlength:500,value:d.text,placeholder:'안건·결정 내용',disabled:frozen});const st=el('select',{disabled:frozen},...statuses.map(x=>el('option',{value:x,text:STATUS_LABEL[x]||x,selected:x===d.status})));const row=el('div',{class:'my-min-decision'},t,st,frozen?null:el('button',{type:'button',class:'my-tab','aria-label':'이 안건 삭제',text:'삭제',onclick:()=>row.remove()}));rows.append(row)};
  (v.decisions||[]).forEach(addRow);if(!frozen&&!(v.decisions||[]).length)addRow();
  const msg=el('p',{class:'my-min-msg',role:'status'});
  const sharePhotos=el('input',{type:'checkbox',disabled:frozen});sharePhotos.checked=v.sharePhotos===true;
  const payload=()=>({sharePhotos:sharePhotos.checked,meetingDate:date.value,kind:kind.value,title:title.value,attendees:attendees.value,summary:summary.value,body:body.value,decisions:[...rows.children].map(r=>({text:r.querySelector('input').value,status:r.querySelector('select').value})).filter(d=>d.text.trim())});
  const act=async(fn,ok)=>{msg.textContent='처리 중…';try{const d=await fn();msg.textContent=ok;reload(d.item?.id||'')}catch(error){msg.textContent=error.message;if(error.status===409&&error.data?.item)setTimeout(()=>reload(error.data.item.id),1200)}};
  const btn=(text,fn,cls='my-tab')=>el('button',{type:'button',class:cls,text,onclick:fn});
  const buttons=el('div',{class:'my-min-actions'});
  if(!frozen)buttons.append(btn(item?'저장':'만들기',()=>act(()=>item?minutesFetch('/'+item.id,{method:'PUT',body:JSON.stringify({...payload(),version:item.version})}):minutesFetch('',{method:'POST',body:JSON.stringify(payload())}),'저장했습니다.'),'my-tab my-min-primary'));
  if(item?.state==='draft'&&!approver)buttons.append(btn('검토요청',()=>act(()=>minutesFetch('/'+item.id+'/review',{method:'POST',body:JSON.stringify({version:item.version})}),'검토요청했습니다.')));
  // 2026-12-23 회장 지시: 회장(승인권자)이 쓰면 검토요청 없이 저장과 함께 바로 승인·공개. 임원이 쓴 것은 검토요청 뒤 회장이 승인하면 공개.
  const approveNow=async()=>{if(!confirm('저장하고 「결정」 사항과 공개 요약을 정회원 마이페이지에 바로 공개할까요?'))return;
    await act(async()=>{const saved=item?await minutesFetch('/'+item.id,{method:'PUT',body:JSON.stringify({...payload(),version:item.version})}):await minutesFetch('',{method:'POST',body:JSON.stringify(payload())});
      const it=saved.item;return minutesFetch('/'+it.id+'/approve',{method:'POST',body:JSON.stringify({version:it.version,revision:it.revision})})},'승인·공개했습니다.')};
  if(approver&&(!item||item.state==='draft'||item.state==='review'))buttons.append(btn(item?.state==='review'?'승인 · 정회원 공개':'저장하고 바로 승인 · 공개',approveNow,'my-tab my-min-primary'));
  if(item?.state==='approved'&&approver)buttons.append(btn('정정',()=>act(()=>minutesFetch('/'+item.id+'/amend',{method:'POST',body:JSON.stringify({version:item.version})}),'정정할 수 있게 열었습니다. 다시 승인할 때까지 정회원에게는 지금 공개본이 보입니다.')));
  if(item&&!item.published&&item.state!=='approved')buttons.append(btn('삭제',()=>{if(confirm('이 작성중 회의록을 삭제할까요?'))act(()=>minutesFetch('/'+item.id+'?version='+item.version,{method:'DELETE'}),'삭제했습니다.')}));
  if(item)buttons.append(btn('임원에게 공유',()=>shareMinutes(item,msg)));
  if(item?.state==='approved')buttons.append(btn('정회원에게 공유',()=>shareMemberMinutes(item,msg)));
  buttons.append(btn('닫기',close));
  const meta=item?el('p',{class:'my-min-note',text:`${STATE_LABEL[item.state]||item.state} · ${item.revision}번째 고침 · 마지막 수정 ${item.updatedBy}`+(item.published?` · 공개본 ${item.approvedRevision}번째 고침 (${item.approvedAt.slice(0,10)})`:'')}):null;
  return el('form',{class:'my-min-editor',onsubmit:e=>e.preventDefault()},item?null:el('h3',{text:'새 회의록'}),meta,
    el('div',{class:'my-min-grid'},field('회의 일자',date),field('구분',kind),field('제목',title),field('참석자',attendees)),
    field('공개 요약',summary),field('회의 내용',body),el('strong',{class:'my-min-label',text:'안건 · 결정 사항 (「결정」만 정회원에게 공개)'}),rows,
    frozen?null:btn('+ 안건 추가',()=>addRow()),
    el('strong',{class:'my-min-label',text:'영수증 · 사진'}),
    item?minutesFilesBox(item,{canDelete:approver||!item.published}):el('p',{class:'my-min-note',text:'「만들기」를 누르면 바로 영수증과 사진을 올릴 수 있습니다.'}),
    el('label',{class:'my-min-check'},sharePhotos,el('span',{text:'승인하면 회의 사진을 정회원에게도 공개 (영수증은 공개되지 않음)'})),buttons,msg);
}
// 2026-12-25 회장 지시: 겹치는 분류를 없애고 여섯 분류로 합친다. 메뉴는 키로 한 분류에만 들어가고, 같은 화면은 한 번만 보인다.
// 2026-12-28 회장 지시: 「상가 · 회원 명단」 안에 전체 상가상인명단·정회원명단을 각각의 탭으로.
export function menuGroups(data){
  const SITE_CATEGORIES=Object.freeze([
    {id:'site-manage',label:'설정 및 운영',keys:['site-services','site-members','chrome','design','work','status','records']},
    {id:'cgma-members',label:'상가 · 회원 명단',keys:['stores','member']},
    {id:'cgma-events',label:'행사 · 참여',keys:['checkin','booths','festival','education-survey']},
    {id:'cgma-money',label:'회계',keys:['accounting','finance','confirmations']},
    {id:'cgma-papers',label:'문서 · 회의록',keys:['minutes-admin','chair-proposals','doc-review','documents','edocs','bylaws','ip-archive']},
    {id:'cgma-promo',label:'홍보 · 소통',keys:['sosik-admin','publishing','marketing-admin','mail','languages']},
  ]);
  const work=(data?.memberMenu?.groups||[]).flatMap(g=>g.items||[]);
  const found=[...work];
  if(data?.canManage)found.push(SITE_SETTINGS,NEWSLETTER.manage,SITE_MEMBERS);
  // 임원(상인회 업무 메뉴가 있는 계정)의 회의록·문서 검토·마케팅 AI. 권한은 각 서버 API가 다시 확인한다.
  if(work.length||data?.canManage||data?.platformAdmin)found.push(MINUTES_ADMIN,DOC_REVIEW,MARKETING_ADMIN);
  if(data?.platformAdmin)found.push(CHAIR_PROPOSALS);
  // 공통 관리 화면. marketing 은 publishing(채널관리)과 같은 화면이라 넣지 않는다(예전 주소는 MY_ALIASES 로 연결).
  const skip=new Set(['overview','home','marketing']);
  for(const i of (data?.adminHub?.groups||[]).flatMap(g=>g.items||[]))if(!skip.has(i.key)&&/^\/cgma\/admin\/[a-z-]+\?embed=my$/.test(i.href))found.push(i);
  const route=i=>i.localPanel?'panel:'+i.key:String(i.href||i.key).split('?')[0],seen=new Set();
  const list=found.filter(i=>{const r=route(i);if(seen.has(r))return false;seen.add(r);return true});
  const known=new Set(SITE_CATEGORIES.flatMap(c=>c.keys));
  const site=SITE_CATEGORIES.map(c=>({id:c.id,label:c.label,items:[...c.keys.map(k=>list.find(i=>i.key===k)).filter(Boolean),...(c.id==='site-manage'?list.filter(i=>!known.has(i.key)):[])]})).filter(g=>g.items.length);
  return {my:[{...MY_GROUP,items:[...MY_GROUP.items]}],pass:[{...PASS_GROUP,items:[...PASS_GROUP.items]}],store:[{...STORE_GROUP,items:[...STORE_GROUP.items]}],site};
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
  const menu=data.memberMenu||{};sections=menuGroups(data);items=[...sections.my,...sections.pass,...sections.store,...sections.site].flatMap(g=>g.items);
  const role=data.platformAdmin?'최고관리자':(menu.role&&ROLE[menu.role]?ROLE[menu.role]:'회원');
  $('whoName').textContent=user?.email||'';$('whoRole').textContent='· '+role;
  const top=$('topTabs');top.replaceChildren();
  const tab=(id,label,badge)=>{const b=document.createElement('button');b.type='button';b.className='my-top-tab';b.dataset.section=id;b.setAttribute('role','tab');b.setAttribute('aria-selected','false');b.textContent=label;if(badge){const s=document.createElement('span');s.className='my-badge';s.textContent=badge;b.appendChild(s)}b.addEventListener('click',()=>selectSection(id));top.appendChild(b)};
  // 2026-12-19 회장 요청: 마이페이지 버튼에는 등급(최고관리자 등) 문구를 붙이지 않는다(등급은 위 계정 줄에 보인다).
  // 2026-12-23 회장 지시: 탭 이름 「내 가게AI」, 같은 말을 되풀이하는 세부 탭·제목은 두지 않는다.
  tab('my','마이페이지');
  tab('pass','청계패스');
  tab('store','내 가게AI');
  if(sections.site.length)tab('site','사이트관리');
  if(data.platformAdmin){const a=document.createElement('a');a.className='my-top-tab my-top-link';a.textContent='플랫폼관리 ↗';a.href=platformAdminUrl(menu.platformAdminHref);a.target='_blank';a.rel='noopener';a.setAttribute('aria-label','플랫폼관리 (새 창)');top.appendChild(a)}
  top.style.setProperty('--my-top-n',String(top.children.length));pinTopTabs();
  show('home');beneficiaryBanner();
  const asked=initialTab(params,sections),wanted=MY_ALIASES[asked]||asked;
  if(wanted&&items.some(i=>i.key===wanted))select(wanted,{push:true});
  else if(wanted==='site'||wanted==='admin'||params.get('section')==='site')selectSection('site',{push:true});
  else if(wanted==='pass'||params.get('section')==='pass')selectSection('pass',{push:true});
  else if(wanted==='store'||wanted?.startsWith('store-')||params.get('section')==='store'){wantedStore=wanted||'';selectSection('store',{push:true})}
  else selectSection('my',{push:false});
}
// 머리(「로그인」 또는 「사용자명」·「로그아웃」)는 상인회 공통 /cgma/cgma-mypage-nav.js만 그린다(CGMA-HEADER-UNIFY-001) — 상태가 바뀌면 알린다.
function syncHeader(){window.dispatchEvent(new Event('cgma:auth'))}
function clearSession(){try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i)||'';if(TOKEN_KEY.test(k))localStorage.removeItem(k)}}catch{}}
// 접속 토큰(1시간)이 지났어도 갱신 토큰이 있으면 이어서 쓴다 — 머리에는 이름이 보이는데 본문은 로그인하라는 어긋남을 막는다.
// 서버가 갱신을 거절하면(4xx) 끝난 로그인이므로 지우고, 네트워크 오류면 그대로 둔다.
async function refreshSession(){
  let saved=null;
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)||'';if(!TOKEN_KEY.test(k))continue;const raw=JSON.parse(localStorage.getItem(k)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.refresh_token){saved=s;break}}}catch{}
  if(!saved)return null;
  let r;try{r=await fetch(SB+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:SB_KEY,'content-type':'application/json'},body:JSON.stringify({refresh_token:saved.refresh_token}),signal:AbortSignal.timeout(10000)})}catch{return null}
  // 같은 브라우저의 다른 탭이 먼저 갱신했으면 그 세션을 쓴다.
  const other=session();if(other)return other;
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.access_token){if(r.status===400||r.status===401||r.status===403)clearSession();return null}
  const s={access_token:d.access_token,refresh_token:d.refresh_token||saved.refresh_token,token_type:d.token_type||'bearer',expires_in:d.expires_in,expires_at:d.expires_at||Math.floor(Date.now()/1000)+Number(d.expires_in||3600),user:d.user||saved.user||{}};
  try{localStorage.setItem(TOKEN_STORAGE,JSON.stringify(s))}catch{}
  return s;
}
function signedOut(){$('loginBtn').href=loginUrl();syncHeader();show('login')}
async function boot(){
  if(window.top!==window.self)return;
  try{await consumeHandoff()}catch(error){$('errorText').textContent=error.message;show('error');return}
  const s=session()||await refreshSession();
  if(!s){signedOut();return}
  syncHeader();
  // Only public pass destinations. Never take a target URL from the query.
  const passQuery=new URLSearchParams(location.search);
  const passView=passQuery.get('passView');
  if(['sales','history','offers','sponsor'].includes(passView)){
    const next=new URL(passView==='sales'?'/cgma/my/sales':passView==='history'?'/cgma/my/pass/my':passView==='sponsor'?'/cgma/my/pass/sponsor':'/cgma/my/pass',location.origin);
    const store=passQuery.get('store');
    if(/^[a-f0-9-]{36}$/i.test(store||''))next.searchParams.set('store',store);
    location.replace(next.href);
    return;
  }
  try{
    const [r,state]=await Promise.all([fetch(ACCESS,{headers:{authorization:'Bearer '+s.access_token,accept:'application/json'},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)}),fetchMemberState()]);
    if(r.status===401){clearSession();signedOut();return}
    const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||('오류 '+r.status));
    memberState=state;
    render(data,s.user);
  }catch(error){$('errorText').textContent=error?.message||'네트워크 오류';show('error')}
}
fitFrame();boot();
