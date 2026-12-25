(()=>{
'use strict';
// SITE-ADMIN-SERVICE-PAGES-001: 사이트 안 관리 화면(서점·교육·투자·페이)의 권한 확인과 운영 상태 표시.
// 화면 표시용이다. 권한 판정은 공통 접근 API(서버, fail-closed)가 하고, 각 작업 화면·API가 다시 확인한다.
const root=document.querySelector('main.ssa[data-ssa-site]');if(!root)return;
const PROJECT='renzehysxirjilvdxacv';
const TOKEN_KEY=new RegExp('^sb-'+PROJECT+'-auth-token(?:\\.\\d+)?$');
const ACCESS='https://ekodi.kr/workspace-api/v1/site-chrome/access';
const $=id=>document.getElementById(id);
const say=(id,value)=>{const node=$(id);if(node)node.textContent=String(value??'')};
function session(){
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)||'';if(!TOKEN_KEY.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null');const s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&s?.user?.id&&Number(s.expires_at)*1000>Date.now()+15000)return s;
    }
  }catch{}
  return null;
}
function gate(message,{login=false}={}){
  const node=$('ssaGate');if(!node)return;node.hidden=false;node.textContent=message;
  if(login){
    const a=document.createElement('a');a.className='ssa-login';
    a.href='https://ekodi.kr/auth/?site='+encodeURIComponent(root.dataset.ssaSite)+'&return_to='+encodeURIComponent(location.href);
    a.textContent='로그인';node.append(' ',a);
  }
}
async function getJson(url,token){
  const headers=token?{authorization:'Bearer '+token}:{};
  const response=await fetch(url,{headers,cache:'no-store',credentials:'omit'});
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(new Error((data&&data.error)||('HTTP '+response.status)),{status:response.status});
  return data||{};
}
async function status(token){
  const kind=root.dataset.ssaStatusKind,url=root.dataset.ssaStatusUrl;if(!url){say('ssaStatus','확인필요');return}
  try{
    if(kind==='health'){const d=await getJson(url);say('ssaStatus',d.ok===true?'정상 응답':'확인필요');say('ssaStatusDetail','서비스 상태 점검 응답 기준 · '+new Date().toLocaleString('ko-KR'));return}
    if(kind==='invest-automation'){
      const d=await getJson(url,token);const p=d.policy||{};
      say('ssaStatus',String(p.mode||'shadow').toUpperCase()+' · '+(p.state||'ready'));
      say('ssaStatusDetail','실거래 기본 잠금 '+(p.liveTradingEnabled?'해제':'유지')+' · 전략 '+Number(d.strategyCount||0)+'개 · 최근 순환 '+(d.lastCycle?.status||'없음'));return;
    }
    if(kind==='pay-health'){
      const d=await getJson(url);let count='';
      try{const list=await getJson(root.dataset.ssaServicesUrl);count=' · 연결 서비스 '+(Array.isArray(list.services)?list.services.length:0)+'곳'}catch{}
      const off=String(d.realMoneyProcessing||'').startsWith('disabled');
      say('ssaStatus',off?'실결제 비활성':'실결제 상태 확인필요');say('ssaStatusDetail',(off?'사람 승인 전까지 실제 결제는 일어나지 않습니다':'서버 응답을 확인해야 합니다')+count);return;
    }
    say('ssaStatus','확인필요');
  }catch(error){say('ssaStatus','확인필요');say('ssaStatusDetail',String(error.message||error))}
}
function bindTabs(){
  const bar=root.querySelector('.ssa-tabs');if(!bar)return;
  bar.addEventListener('click',event=>{
    const btn=event.target.closest('.ssa-tab');if(!btn||btn.hidden)return;
    bar.querySelectorAll('.ssa-tab').forEach(t=>t.setAttribute('aria-selected',String(t===btn)));
    root.querySelectorAll('.ssa-panel').forEach(p=>{p.hidden=p.dataset.ssaPanel!==btn.dataset.ssaTab});
  });
}
// 링크 연결 상태: 같은 출처(ekodi.kr) 주소를 직접 열어 응답 코드를 본다. 리디렉션은 이동으로 표시한다.
async function checkLinks(){
  const chips=[...root.querySelectorAll('[data-ssa-link]')];
  await Promise.all(chips.map(async chip=>{
    try{
      const url=new URL(chip.dataset.ssaLink,location.href);
      if(url.origin!==location.origin){chip.textContent='외부 링크';return}
      const r=await fetch(url.href,{method:'GET',redirect:'manual',cache:'no-store',credentials:'same-origin'});
      const moved=r.type==='opaqueredirect'||(r.status>=300&&r.status<400);
      const ok=moved||(r.status>=200&&r.status<300);
      chip.classList.add(ok?'ssa-chip-ok':(r.status===401||r.status===403)?'ssa-chip-warn':'ssa-chip-bad');
      chip.textContent=moved?'연결 정상 · 이동':ok?'연결 정상':(r.status===401||r.status===403)?'권한 필요':'연결 실패 · HTTP '+r.status;
    }catch{chip.classList.add('ssa-chip-bad');chip.textContent='연결 확인 실패'}
  }));
}
async function boot(){
  const s=session();
  if(!s){gate('관리 화면은 로그인한 관리자만 볼 수 있습니다.',{login:true});return}
  let access;
  try{const url=new URL(ACCESS);url.searchParams.set('subject_key',root.dataset.ssaSite);access=await getJson(url.href,s.access_token)}
  catch{gate('권한을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');return}
  if(access.canManage!==true){gate('이 사이트를 관리할 권한이 없습니다. 권한이 필요하면 최고관리자에게 요청해 주세요.');return}
  const platform=access.platformAdmin===true;
  $('ssaGate').hidden=true;$('ssaBody').hidden=false;
  say('ssaRole',platform?'최고관리자':'사이트관리자');
  // Platform-only work (central admin tools) is offered to super admins only.
  root.querySelectorAll('.ssa-tab[data-ssa-scope="platform"]').forEach(node=>{node.hidden=!platform});
  if(!platform)root.querySelectorAll('.ssa-panel[data-ssa-scope="platform"]').forEach(node=>node.remove());
  bindTabs();checkLinks();
  status(s.access_token);
}
boot();
})();
