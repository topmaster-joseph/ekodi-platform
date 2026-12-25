// 청계면상인회 행사 출석관리 — 행사 만들기·QR·실시간 출석 현황·수동 출석·취소.
// 권한은 서버가 청계면상인회 관리자 세션으로 확인한다(이 화면은 같은 창의 에코디 로그인 토큰을 쓴다).
const API='/storage/api/control/storage/google/cgma-checkin';
// 상인회 마이페이지 탭(같은 출처 프레임) 안에서는 자체 머리를 숨긴다.
if(window.top!==window.self||new URLSearchParams(location.search).get('embed')==='my')document.documentElement.dataset.embed='my';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=iso=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'}):''};
const time=iso=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}):''};
const local=iso=>{const t=Date.parse(iso);if(!Number.isFinite(t))return'';const d=new Date(t+9*3600e3);return d.toISOString().slice(0,16)};
const METHOD={phone:['연락처 확인',''],unverified:['연락처 미확인','warn'],manual:['관리자 처리',''],self:['일반 참석','guest']};
const STATE={open:'출석 진행 중',before:'출석 시작 전',after:'출석 마감',closed:'종료'};
let events=[],current='',detail=null,absentQuery='',timer=null,qrFor='',superadmin=false,editing='';

function token(){
  try{const w=JSON.parse(sessionStorage.getItem('ekodi-workspace-admin-session')||'null');const now=Math.floor(Date.now()/1000);if(w?.accessToken&&(!w.expiresAt||Number(w.expiresAt)>now+30))return w.accessToken}catch{}
  // 에코디 통합 로그인 세션(마이페이지에서 들어온 경우). 서버가 청계면상인회 관리 권한을 다시 확인한다.
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)||'';if(!/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/.test(k))continue;const raw=JSON.parse(localStorage.getItem(k)||'null');const x=raw?.currentSession||raw?.session||raw;if(x?.access_token&&Number(x.expires_at)*1000>Date.now()+15000)return x.access_token}}catch{}
  try{return sessionStorage.getItem('ekodi-auth-token')||localStorage.getItem('ekodi-auth-token')||''}catch{return''}
}
function say(kind,text){const m=$('msg');m.className='msg '+kind;m.textContent=text;m.hidden=!text;if(kind==='ok')setTimeout(()=>{if(m.textContent===text)m.hidden=true},2500)}
async function call(path,options={}){
  const bearer=token();if(!bearer){const e=new Error('login');e.status=401;throw e}
  const r=await fetch(API+path,{cache:'no-store',credentials:'same-origin',...options,headers:{authorization:'Bearer '+bearer,...(options.body?{'content-type':'application/json'}:{})}});
  const data=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(data.error||`오류 ${r.status}`);e.status=r.status;throw e}return data;
}
function fail(error){if(error.status===401||error.status===403){$('login').hidden=false;$('eventsCard').hidden=true;$('detail').hidden=true;say('err',error.status===403?'청계면상인회 관리자 권한이 필요합니다.':'');return}say('err',error.message)}
function renderTabs(){$('eventTabs').innerHTML=events.map(e=>`<button type="button" data-ev="${esc(e.slug)}" class="${e.slug===current?'on':''}">${esc(e.title)} <small>${esc(fmt(e.startsAt).split(' ').slice(0,2).join(' '))} · ${e.attendance}명</small></button>`).join('')||'<span style="color:var(--muted)">등록된 행사가 없습니다. 「새 행사 출석 만들기」를 눌러 주세요.</span>'}
async function loadEvents(){
  const data=await call('/events');events=data.events||[];superadmin=data.superadmin===true;$('addPerson').hidden=!superadmin;$('delEvent').hidden=!superadmin;$('login').hidden=true;$('eventsCard').hidden=false;
  const wanted=new URLSearchParams(location.search).get('e');
  if(!current)current=(events.find(e=>e.slug===wanted)||events.find(e=>e.state==='open')||events.find(e=>e.state==='before')||events[0]||{}).slug||'';
  renderTabs();if(current)await loadDetail();
}
function drawQr(url){
  if(qrFor===url)return;qrFor=url;const box=$('qr');box.replaceChildren();
  if(typeof window.QRCode!=='function'){box.textContent='QR을 만들 수 없는 환경입니다. 주소를 사용해 주세요.';return}
  new window.QRCode(box,{text:url,width:512,height:512,colorDark:'#0f241c',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});
}
function renderDetail(){
  const {event,records,members}=detail;$('detail').hidden=false;
  $('evTitle').textContent=event.title;$('evMeta').textContent=[fmt(event.startsAt),event.place,`${STATE[event.state]||''} (${time(event.opensAt)}~${time(event.closesAt)})`].filter(Boolean).join(' · ');
  $('qrUrl').textContent=event.url;drawQr(event.url);
  const memberRecs=records.filter(r=>r.kind==='member'),guests=records.filter(r=>r.kind==='guest');
  $('sMember').textContent=memberRecs.length;$('sGuest').textContent=guests.length;$('sTotal').textContent=records.length;
  $('sRate').textContent=members.length?Math.round(memberRecs.length/members.length*100)+'%':'-';$('sRateLabel').textContent=`출석률 (정회원 ${members.length}명)`;
  $('recCount').textContent=`${records.length}명`;
  $('records').innerHTML=records.map(r=>{if(superadmin&&editing===r.id)return`<tr data-edit-row="${esc(r.id)}"><td class="n">${r.seq}</td><td><input name="store" maxlength="60" value="${esc(r.store)}" aria-label="상호"></td><td><input name="name" maxlength="30" value="${esc(r.name)}" aria-label="성명"></td><td colspan="3"><button class="act" type="button" data-edit-save>저장</button> <button class="act ghost" type="button" data-edit-cancel>닫기</button></td></tr>`;const [label,cls]=r.kind==='guest'?METHOD.self:(METHOD[r.method]||[r.method,'']);return`<tr><td class="n">${r.seq}</td><td>${esc(r.store)}</td><td><b>${esc(r.name)}</b></td><td><span class="badge ${cls}">${esc(r.kind==='guest'?'일반':'정회원')}${r.kind==='member'&&r.method!=='phone'?' · '+esc(label):''}</span></td><td>${esc(time(r.at))}</td><td class="noprint">${superadmin?`<button class="act ghost" type="button" data-edit="${esc(r.id)}" style="min-height:32px;padding:0 10px">수정</button> `:''}<button class="act danger" type="button" data-del="${esc(r.id)}" style="min-height:32px;padding:0 10px">취소</button></td></tr>`}).join('')||'<tr><td colspan="6" style="color:var(--muted)">아직 출석자가 없습니다.</td></tr>';
  const q=absentQuery.replace(/\s+/g,'').toLowerCase();const absent=members.filter(m=>!m.checked&&(!q||(m.store+m.name).replace(/\s+/g,'').toLowerCase().includes(q)));
  $('absentCount').textContent=`${members.filter(m=>!m.checked).length}명`;
  $('absent').innerHTML=absent.map(m=>`<tr><td class="n">${esc(m.no)}</td><td>${esc(m.store)}</td><td>${esc(m.name)}${m.hasPhone?'':' <span class="badge warn" title="명단에 연락처가 없어 상호·성명으로만 확인됩니다">연락처 없음</span>'}</td><td class="noprint"><button class="act ghost" type="button" data-manual="${esc(m.no)}" style="min-height:32px;padding:0 10px">출석 처리</button></td></tr>`).join('')||`<tr><td colspan="4" style="color:var(--muted)">${detail.rosterError?esc(detail.rosterError):'모든 정회원이 출석했습니다.'}</td></tr>`;
  $('updated').textContent='갱신 '+new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
}
async function loadDetail(fresh=false){
  if(!current)return;try{detail=await call(`/events/${encodeURIComponent(current)}/records${fresh?'?fresh=1':''}`);renderDetail();const ev=events.find(e=>e.slug===current);if(ev&&ev.attendance!==detail.records.length){ev.attendance=detail.records.length;renderTabs()}}catch(error){fail(error)}
}
function openForm(event){
  const f=$('eventForm');f.hidden=false;f.dataset.mode=event?'edit':'new';
  f.elements.title.value=event?.title||'';f.elements.slug.value=event?.slug||'';f.elements.slug.readOnly=Boolean(event);f.elements.place.value=event?.place||'청계면 도시재생센터';
  f.elements.startsAt.value=local(event?.startsAt);f.elements.opensAt.value=local(event?.opensAt);f.elements.closesAt.value=local(event?.closesAt);
  f.elements.allowGuest.value=event&&!event.allowGuest?'0':'1';f.elements.status.value=event?.status||'open';f.elements.title.focus();
}
$('newBtn').addEventListener('click',()=>openForm(null));
$('editBtn').addEventListener('click',()=>{if(detail)openForm(detail.event);$('eventsCard').scrollIntoView({behavior:'smooth'})});
$('cancelForm').addEventListener('click',()=>{$('eventForm').hidden=true});
$('eventForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target;const body={title:f.elements.title.value,slug:f.elements.slug.value.trim().toLowerCase(),place:f.elements.place.value,startsAt:f.elements.startsAt.value,opensAt:f.elements.opensAt.value,closesAt:f.elements.closesAt.value,allowGuest:f.elements.allowGuest.value==='1',status:f.elements.status.value};
  try{const data=await call('/events',{method:'POST',body:JSON.stringify(body)});current=data.event.slug;f.hidden=true;qrFor='';say('ok','저장했습니다. QR을 인쇄하거나 화면에 띄워 사용하세요.');await loadEvents()}catch(error){fail(error)}
});
$('eventTabs').addEventListener('click',e=>{const b=e.target.closest('[data-ev]');if(!b)return;current=b.dataset.ev;renderTabs();const u=new URL(location.href);u.searchParams.set('e',current);history.replaceState(null,'',u);loadDetail()});
$('refreshBtn').addEventListener('click',()=>loadDetail(true));
$('absentSearch').addEventListener('input',e=>{absentQuery=e.target.value||'';if(detail)renderDetail()});
$('addPerson').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target.elements;try{const r=await call(`/events/${encodeURIComponent(current)}/people`,{method:'POST',body:JSON.stringify({store:f.store.value,name:f.name.value})});e.target.reset();say('ok',r.result==='already'?'이미 등록되어 있습니다.':`${r.name} 출석을 등록했습니다.`);await loadDetail()}catch(error){fail(error)}
});
$('delEvent').addEventListener('click',async()=>{
  if(!detail||!confirm(`「${detail.event.title}」 행사와 출석 기록 ${detail.records.length}건을 모두 삭제할까요? 되돌릴 수 없습니다.`))return;
  try{await call(`/events/${encodeURIComponent(current)}`,{method:'DELETE'});current='';detail=null;qrFor='';$('detail').hidden=true;const u=new URL(location.href);u.searchParams.delete('e');history.replaceState(null,'',u);await loadEvents();say('ok','행사를 삭제했습니다.')}catch(error){fail(error)}
});
document.addEventListener('click',async e=>{
  const ed=e.target.closest('[data-edit]');if(ed){editing=ed.dataset.edit;renderDetail();return}
  if(e.target.closest('[data-edit-cancel]')){editing='';renderDetail();return}
  const sv=e.target.closest('[data-edit-save]');if(sv){const row=sv.closest('[data-edit-row]'),v=n=>row.querySelector(`[name=${n}]`).value;sv.disabled=true;try{await call(`/events/${encodeURIComponent(current)}/records/${encodeURIComponent(row.dataset.editRow)}`,{method:'POST',body:JSON.stringify({store:v('store'),name:v('name')})});editing='';say('ok','수정했습니다.');await loadDetail()}catch(error){fail(error);sv.disabled=false}return}
  const m=e.target.closest('[data-manual]');if(m){m.disabled=true;try{const r=await call(`/events/${encodeURIComponent(current)}/manual`,{method:'POST',body:JSON.stringify({memberNo:m.dataset.manual})});say('ok',`${r.store} ${r.name} 출석 처리했습니다.`);await loadDetail()}catch(error){fail(error);m.disabled=false}return}
  const d=e.target.closest('[data-del]');if(d){if(d.dataset.armed!=='1'){d.dataset.armed='1';d.textContent='한 번 더';setTimeout(()=>{if(d.isConnected){d.dataset.armed='';d.textContent='취소'}},4000);return}d.disabled=true;try{await call(`/events/${encodeURIComponent(current)}/records/${encodeURIComponent(d.dataset.del)}`,{method:'DELETE'});say('ok','출석을 취소했습니다.');await loadDetail()}catch(error){fail(error)}}
});
$('copyUrl').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(detail.event.url);say('ok','출석 주소를 복사했습니다.')}catch{say('err','복사하지 못했습니다.')}});
$('printBtn').addEventListener('click',()=>print());
$('dlQr').addEventListener('click',()=>{const c=$('qr').querySelector('canvas');const img=$('qr').querySelector('img');const href=c?c.toDataURL('image/png'):img?.src;if(!href)return;const a=document.createElement('a');a.href=href;a.download=`출석QR-${current}.png`;a.click()});
loadEvents().catch(fail);
timer=setInterval(()=>{if(document.visibilityState==='visible'&&current&&!editing&&!$('detail').hidden)loadDetail()},15000);
