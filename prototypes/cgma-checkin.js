// 청계면상인회 현장 출석(QR) — 공개 화면. 판정은 서버(/storage/.../cgma-checkin)가 정회원 명단과 대조해 한다.
const API='/storage/api/control/storage/google/cgma-checkin';
const $=id=>document.getElementById(id);
const slug=(new URLSearchParams(location.search).get('e')||'').trim().toLowerCase();
const fmt=iso=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'}):''};
const time=iso=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'numeric',minute:'2-digit'}):''};
const STATE={open:['출석 진행 중',false],before:['출석 시작 전',true],after:['출석 마감',true],closed:['출석 종료',true]};
let event=null;
function say(el,kind,text){const box=$(el);box.className='msg '+kind;box.textContent=text;box.hidden=!text}
async function call(path,options={}){const r=await fetch(API+path,{cache:'no-store',credentials:'same-origin',...options,headers:{'content-type':'application/json',...(options.headers||{})}});const data=await r.json().catch(()=>({}));return {status:r.status,ok:r.ok,data}}
function done(data){
  $('memberForm').hidden=true;$('guestForm').hidden=true;$('doneCard').hidden=false;
  $('doneTitle').textContent=data.result==='already'?'이미 출석하셨습니다':(data.kind==='guest'?'참석 등록 완료':'출석 완료');
  $('doneWho').textContent=[data.store,data.name&&data.name+(data.kind==='guest'?'님':' 정회원님')].filter(Boolean).join(' · ');
  $('doneAt').textContent=(data.result==='already'?'출석 시각 ':'')+time(data.at)+(data.method==='unverified'?' · 연락처는 현장에서 확인합니다':'');
  try{localStorage.setItem('ekodi-cgma-checkin:'+slug,JSON.stringify({store:data.store,name:data.name,at:data.at,kind:data.kind}))}catch{}
}
function renderEvent(){
  $('eventTitle').textContent=event.title;
  $('eventMeta').textContent=[fmt(event.startsAt),event.place].filter(Boolean).join(' · ');
  const [label,off]=STATE[event.state]||['',true];const st=$('eventState');st.textContent=label+(event.state==='before'?` (${time(event.opensAt)}부터)`:'');st.className='state'+(off?' off':'');st.hidden=!label;
  if(event.state!=='open')return;
  try{const prev=JSON.parse(localStorage.getItem('ekodi-cgma-checkin:'+slug)||'null');if(prev?.at){done({...prev,result:'already'});return}}catch{}
  $('memberForm').hidden=false;$('query').focus();
}
async function load(){
  if(!/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)){$('eventTitle').textContent='행사 QR을 다시 확인해 주세요.';return}
  try{const {ok,data}=await call('/events/'+encodeURIComponent(slug));if(!ok||!data.event)throw new Error(data.error||'행사를 찾을 수 없습니다.');event=data.event;document.title=event.title+' 출석 · 청계면상인회';renderEvent()}
  catch(error){$('eventTitle').textContent=error.message||'행사 정보를 불러오지 못했습니다.'}
}
$('last4').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,4)});
$('checkinForm').addEventListener('submit',async e=>{
  e.preventDefault();const btn=$('submitBtn');btn.disabled=true;$('notMember').hidden=true;say('formMsg','','');
  try{
    const {ok,status,data}=await call(`/events/${encodeURIComponent(slug)}/checkin`,{method:'POST',body:JSON.stringify({query:$('query').value,last4:$('last4').value})});
    if(ok)return done(data);
    say('formMsg','err',data.error||`확인하지 못했습니다(${status}).`);
    if(data.code==='CGMA_CHECKIN_NOT_MEMBER'){$('notMember').hidden=false;$('showGuest').hidden=!data.allowGuest}
    if(data.code==='CGMA_CHECKIN_NOT_OPEN'&&data.event){event=data.event;renderEvent();$('memberForm').hidden=true}
  }catch{say('formMsg','err','네트워크 오류입니다. 잠시 후 다시 시도해 주세요.')}
  finally{btn.disabled=false}
});
$('showGuest').addEventListener('click',()=>{$('guestForm').hidden=false;$('gName').focus();$('guestForm').scrollIntoView({behavior:'smooth'})});
$('guestFormEl').addEventListener('submit',async e=>{
  e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;
  try{const {ok,data}=await call(`/events/${encodeURIComponent(slug)}/guest`,{method:'POST',body:JSON.stringify({name:$('gName').value,store:$('gStore').value})});if(ok)return done(data);say('guestMsg','err',data.error||'등록하지 못했습니다.')}
  catch{say('guestMsg','err','네트워크 오류입니다.')}finally{btn.disabled=false}
});
load();
