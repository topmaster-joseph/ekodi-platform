import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { findDuplicates, mergeEntries, normPhone, normEmail, DUP_CRITERIA } from '/my/contacts/dupes.js?v=20261213-contacts-mobile-18';
import { mountCommand } from '/my/contacts/command.js?v=20270103-contacts-roster-2';
import { mountCard } from '/my/contacts/card.js?v=20270103-contacts-roster-2';
import { mountRoster } from '/my/contacts/roster.js?v=20270103-contacts-roster-2';
import { blessingDraft, smsHref, addressee, SIGNATURE_SUGGESTIONS, FOOTER_SUGGESTIONS } from '/my/contacts/blessing.js?v=20261213-contacts-mobile-18';

// EKODI-CONTACTS-BOOK-001 · 에코디 주소록 화면. 읽기·쓰기는 본인 로그인 세션으로 /api/contacts 만 호출한다.
const config=window.EKODI_MY_CONFIG||{};
const $=id=>document.getElementById(id);
const enabled=Boolean(config.dataEnabled&&config.supabaseUrl&&config.supabasePublishableKey);
const sb=enabled?createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
const KIND={birthday:'생일',anniversary:'결혼기념일',memorial:'기일',other:'기념일'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
let state={entries:[],upcoming:[],google:{accounts:[]},reminders:{}};
let editing=null;
const LIST_LIMIT=200;
let selectMode=false;const selected=new Set();let filteredIds=[];
const CH={sms:'문자',copy:'복사',kakao:'카카오톡',manual:'직접 표시'};
const shortDay=iso=>{const [y,m,d]=String(iso||'').split('-').map(Number);if(!m)return iso;const now=new Date(Date.now()+9*3600e3);return (y===now.getUTCFullYear()?'':`${String(y).slice(2)}.`)+`${m}.${d}`};
let careState={targets:[],threshold:90};
const ERR={MAIL_GOOGLE_NOT_CONFIGURED:'Google 연결 열쇠 미등록(위 노란 상자)',CONTACTS_SCOPE_REQUIRED:'주소록 권한 연결 필요',MAIL_ACCOUNT_NOT_CONNECTED:'구글 권한 연결 필요',CONTACTS_GOOGLE_NOT_LINKED:'Google 계정 선택 필요'};

const returnTo=new URL(location.href);returnTo.hash='';
const authUrl=new URL('https://ekodi.kr/auth/?site=my');authUrl.searchParams.set('return_to',returnTo.href);
$('loginLink').href=authUrl.toString();
function status(id,text,kind=''){const el=$(id);el.textContent=text;el.className='ct-status'+(kind?' '+kind:'')}

// /my 공통 1회용 로그인 인계(#ekodi_token)
async function handoff(){
  if(!sb||!location.hash.startsWith('#'))return;
  const params=new URLSearchParams(location.hash.slice(1));const token=params.get('ekodi_token');if(!token)return;
  try{const {error}=await sb.auth.verifyOtp({token_hash:token,type:params.get('ekodi_type')||'email'});if(error){const {data:{session}}=await sb.auth.getSession();if(!session?.access_token)throw error}}
  finally{history.replaceState({},document.title,location.pathname+location.search)}
}
async function api(path,init={}){
  const {data:{session}}=await sb.auth.getSession();
  const res=await fetch(path,{...init,headers:{'content-type':'application/json',authorization:`Bearer ${session?.access_token||''}`,...(init.headers||{})},cache:'no-store'});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Object.assign(new Error(data.error||'요청을 처리하지 못했습니다.'),{code:data.code,status:res.status});
  return data;
}

function openGoogle(open){$('google').hidden=!open;$('googleToggle').setAttribute('aria-expanded',String(open))}
// 「구글 연동」은 「구글주소록」 탭 안의 설정 상자다. 예전 주소(#google)로 오면 그 탭에서 상자를 펼친다.
function selectTab(name){
  if(name==='google'){name='list';openGoogle(true)}
  document.querySelectorAll('#tabs [data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===name)));
  document.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==name});
  if(location.hash!=='#'+name)history.replaceState(null,'','#'+name);
  if(name==='command')commandTab().open();
  if(name==='card')cardTab().open();
  if(name==='church'||name==='mission')rosterTab(name).open();
}
// EKODI-CMD-AUTH-12485: 「에코디 명령」 탭 — 등록 규칙과 명령 등록(/api/ekodi/*)
const rosterTabs={};function rosterTab(id){return rosterTabs[id]||(rosterTabs[id]=mountRoster({sb,id,panel:$(id),onSaved:()=>loadRosterUpcoming(true)}))}
let cardTabObj=null;function cardTab(){return cardTabObj||(cardTabObj=mountCard({sb,me:()=>state.me||'',entries:()=>state.entries||[],toCommand:v=>{selectTab('command');commandTab().prefill(v)}}))}
let cmdTab=null;function commandTab(){return cmdTab||(cmdTab=mountCommand({sb,onSaved:()=>load().catch(()=>{})}))}
const dday=n=>n===0?'오늘':n<0?`D+${-n}`:`D-${n}`;
const fmtDate=iso=>{const [y,m,d]=iso.split('-').map(Number);return `${m}월 ${d}일`+(new Date(Date.UTC(y,m-1,d)).getUTCDay()===0?'(일)':'')};
function eventText(e){const base=e.label||KIND[e.kind]||'기념일';return `${base} ${e.calendar==='lunar'?'음력 ':''}${e.leap?'윤':''}${e.month}/${e.day}${e.year?` (${e.year})`:''}`}

let upWhen='today';
// CONTACTS-ROSTER-BIRTHDAY-002: 교인·회원 생일은 명부 원장에서 따로 불러와 함께 보인다(주소록에 저장하지 않음).
let rosterUp={days:'',at:0,items:[],failed:[]};
async function loadRosterUpcoming(force=false){
  const days=$('upcomingDays').value;if(!force&&rosterUp.days===days&&Date.now()-rosterUp.at<300000)return;
  try{const r=await api(`/api/contacts/roster-birthdays?days=${encodeURIComponent(days)}`);if(days!==$('upcomingDays').value)return;rosterUp={days,at:Date.now(),items:r.upcoming||[],failed:r.failed||[]}}
  catch{rosterUp={...rosterUp,at:0,failed:['church','mission']}}
  renderUpcoming();
}
const flatName=v=>String(v||'').replace(/\s+/g,'');
// 주소록에 같은 날 생일로 이미 있는 분은 명부 쪽을 뺀다(서버 알림과 같은 기준).
function allUpcoming(){const own=state.upcoming||[];return [...own,...rosterUp.items.filter(r=>!own.some(u=>u.kind==='birthday'&&u.date===r.date&&flatName(u.name).includes(flatName(r.name))))].sort((a,b)=>a.daysLeft-b.daysLeft)}
const nearestHint=all=>{const n=all.filter(i=>i.daysLeft>0).sort((a,b)=>a.daysLeft-b.daysLeft)[0];return n?`가장 가까운 기념일: ${esc(n.name)} · ${esc(n.title)} (${dday(n.daysLeft)}, ${fmtDate(n.date)}) — 「이후」 탭에서 보세요.`:'위의 「이전」·「이후」 탭에서 가까운 기념일을 볼 수 있습니다.'};
const WHEN_EMPTY={past:'지난 6일 동안의 기념일이 없습니다',today:'오늘은 기념일이 없습니다',next:'다가오는 기념일이 없습니다'};
function renderUpcoming(){
  const all=allUpcoming();
  const pick={past:i=>i.daysLeft<0,today:i=>i.daysLeft===0,next:i=>i.daysLeft>0};
  $('cntPast').textContent=all.filter(pick.past).length||'';$('cntToday').textContent=all.filter(pick.today).length||'';$('cntNext').textContent=all.filter(pick.next).length||'';
  document.querySelectorAll('.ct-subtabs [data-when]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.when===upWhen)));
  $('nextRange').hidden=upWhen!=='next';
  $('nextLabel').textContent=$('upcomingDays').selectedOptions[0]?.textContent||'6일';
  const list=all.filter(pick[upWhen]);
  if(upWhen==='past')list.sort((a,b)=>b.daysLeft-a.daysLeft);
  const sentText=x=>x?`<span class="ct-sent">보냄 ${esc(shortDay(x.at.slice(0,10)))}(${esc(CH[x.channel]||x.channel)})${x.count>1?` ×${x.count}`:''}</span>`:'<span class="ct-unsent">아직 안 보냄</span>';
  $('upcomingList').innerHTML=list.length?list.map(i=>`<li class="${i.daysLeft===0?'today':''}${i.daysLeft<0?' past':''}"><span class="ct-dday">${dday(i.daysLeft)}</span><strong>${esc(i.name)}${i.roster?`<span class="ct-chip">${esc(i.roster)}</span>`:''} · ${esc(i.title)}${i.years?` ${i.years}${i.kind==='birthday'?'세(만)':'주년'}`:''}</strong><small>${fmtDate(i.date)}${i.calendar==='lunar'?' · 음력 환산':''}</small><span class="ct-bless-side"><button type="button" class="ghost" data-bless="${esc(i.eventId)}">${i.kind==='memorial'?'위로 문자':'축복 문자'}</button>${sentText(i.sent)}</span></li>`).join(''):`<li class="ct-empty"><span class="ct-dday">–</span><strong>${WHEN_EMPTY[upWhen]}</strong><small>${upWhen==='today'?nearestHint(all):'주소록에서 기념일을 추가해 보세요.'}</small></li>`;
  $('reminderInfo').textContent=state.reminders.push?`휴대폰 알림: ${state.reminders.time} (당일·설정한 며칠 전, 교인·회원 생일 포함)`:'휴대폰 알림은 최고관리자 계정에만 켜져 있습니다.';
  if(rosterUp.failed.length)$('reminderInfo').textContent+=` · ${rosterUp.failed.map(s=>s==='church'?'교인':'회원').join('·')} 생일은 지금 불러오지 못했습니다.`;
}
function renderList(){
  const q=$('search').value.trim().toLowerCase(),g=$('groupFilter').value;
  const groups=[...new Set(state.entries.map(e=>e.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
  const cur=$('groupFilter').value;
  $('groupOptions').innerHTML=groups.map(x=>`<option value="${esc(x)}">`).join('');
  const counts=new Map();for(const e of state.entries)if(e.group)counts.set(e.group,(counts.get(e.group)||0)+1);
  // 분류는 선택 상자로(많은 순, 인원 표시). 버튼은 「전체」 하나만 남긴다.
  // 이름 첫 마디가 분류다. 한 명뿐인 앞말(예: 회사 대표번호)은 분류로 보지 않고 검색으로 찾는다 — 2명 이상만 목록에.
  const byCount=[...counts].filter(([x,n])=>n>=2||x===cur).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko'));
  $('groupFilter').innerHTML='<option value="">분류 선택</option>'+byCount.map(([x,n])=>`<option value="${esc(x)}"${x===cur?' selected':''}>${esc(x)} (${n})</option>`).join('');
  $('groupChips').innerHTML=`<button type="button" data-group="" aria-pressed="${!g}">전체 ${state.entries.length}</button>`+(g?`<button type="button" data-group="" aria-pressed="true" aria-label="${esc(g)} 분류 해제">${esc(g)} ${counts.get(g)||0} ✕</button>`:'');
  const rf=$('renameFrom').value;
  $('renameFrom').innerHTML=[...counts].sort((a,b)=>a[0].localeCompare(b[0],'ko')).map(([x,n])=>`<option value="${esc(x)}"${x===(rf||g)?' selected':''}>${esc(x)} (${n})</option>`).join('');
  const all=state.entries.filter(e=>(!g||e.group===g)&&(!q||[e.name,e.group,e.organization,...e.phones.map(p=>p.value)].join(' ').toLowerCase().includes(q)));
  filteredIds=all.map(e=>e.id);
  const rows=all.slice(0,LIST_LIMIT);
  $('listMore').hidden=all.length<=LIST_LIMIT;$('listMore').textContent=`${all.length}명 중 ${LIST_LIMIT}명만 보여 드립니다. 검색이나 분류로 좁혀 보세요.`;
  $('countBadge').textContent=`(${state.entries.length})`;
  $('entryList').innerHTML=rows.length?rows.map(e=>`<li data-entry="${esc(e.id)}">${selectMode?`<input type="checkbox" class="ct-pick" data-pick="${esc(e.id)}"${selected.has(e.id)?' checked':''} aria-label="선택">`:''}<div><strong>${esc(e.name)}${careSet().has(e.id)?'<span class="ct-chip">돌봄</span>':''}${e.lastContact?`<span class="ct-last">최근 ${esc(shortDay(e.lastContact.on))}(${esc(e.lastContact.label)})</span>`:''}${e.google.pending?'<span class="ct-chip">동기화 대기</span>':''}</strong><small>${esc([[e.organization,e.title].filter(Boolean).join(' · '),e.events.map(eventText).join(', ')].filter(Boolean).join(' · '))}</small></div><span class="ct-row">${e.phones[0]?`<a class="tel" href="tel:${esc(e.phones[0].value.replace(/[^0-9+]/g,''))}">${esc(e.phones[0].value)}</a>`:''}<button type="button" class="ghost" data-edit="${esc(e.id)}">편집</button></span></li>`).join(''):'<li><div><strong>연락처가 없습니다</strong><small>「+ 새 연락처」 또는 「구글 연동 설정」에서 가져오세요.</small></div></li>';
}
function renderGoogle(){
  const g=state.google,sel=$('googleAccount');
  const links=g.links||[];
  const current=Number(sel.value)||0;
  const preferred=(current&&g.accounts.some(a=>a.id===current)?current:0)||g.linkedAccountId||g.accounts.find(a=>a.email===state.me)?.id;
  sel.innerHTML=g.accounts.length?g.accounts.map(a=>`<option value="${a.id}"${a.id===preferred?' selected':''}>${esc(a.email)}${a.contactsScope?' · 권한 있음':' · 권한 필요'}${links.some(l=>l.accountId===a.id)?' · 동기화 중':''}</option>`).join(''):'<option value="">등록된 Google 계정이 없습니다 — 아래에서 추가</option>';
  $('autoSync').checked=g.autoSync!==false;
  const acc=g.accounts.find(a=>a.id===Number(sel.value));
  const linked=links.some(l=>l.accountId===acc?.id);
  $('connectGoogle').textContent=acc?.contactsScope?'권한 다시 연결':'주소록 권한 연결';
  $('linkGoogle').hidden=!acc?.contactsScope||linked;
  $('syncGoogle').disabled=!links.length;
  $('unlinkGoogle').hidden=!links.length;
  const when=t=>t?new Intl.DateTimeFormat('ko-KR',{dateStyle:'short',timeStyle:'short'}).format(new Date(t)):'아직 없음';
  $('linkList').innerHTML=links.length?links.map(l=>`<li><span><b>${esc(l.email)}</b>${l.isDefault?' <span class="ct-chip">기본</span>':''} · 연락처 ${l.contacts}명 · 마지막 ${when(l.lastSyncAt)}${l.pulling?' · 가져오는 중':''}${l.error?` · <span class="danger">${esc(ERR[l.error]||l.error)}</span>`:''}</span><span class="ct-row">${l.isDefault?'':`<button type="button" class="ghost" data-default="${l.accountId}">기본으로</button>`}<button type="button" class="ghost danger" data-unlink="${l.accountId}">해제</button></span></li>`).join(''):'<li><span class="ct-muted">아직 동기화 중인 계정이 없습니다. 아래에서 계정을 고르고 권한을 연결하세요.</span></li>';
  const lastAt=Math.max(0,...links.map(l=>Date.parse(l.lastSyncAt||0)||0));
  $('googleSummary').textContent=links.length?`${links.length}개 계정 · 마지막 동기화 ${when(lastAt||null)}`:'연결된 계정이 없습니다';
  if(!$('googleStatus').dataset.sticky)status('googleStatus',g.lastError?`확인 필요: ${ERR[g.lastError]||g.lastError}`:'',g.lastError?'err':'');
}
async function loadSetup(){
  try{
    const d=await api('/api/mail/control/google-oauth-setup');
    if(d.clientId)$('gClientLink').href='https://console.cloud.google.com/auth/clients/'+encodeURIComponent(d.clientId)+'?project=ekodi-platform';
    $('gSetup').querySelectorAll('ol,.ct-row').forEach(el=>{el.hidden=false});
    $('gSetup').hidden=Boolean(d.configured&&d.credentialKeyReady);
    if(!d.credentialKeyReady)status('gSetupState','메일 암호화 키가 아직 준비되지 않았습니다(시스템 조치 필요).','err');
    else if(d.source==='stored-unreadable')status('gSetupState','예전에 등록한 열쇠를 지금은 열 수 없습니다(암호화 키 변경). 새 열쇠를 다시 등록해 주세요.','err');
    return Boolean(d.configured&&d.credentialKeyReady);
  }catch(error){
    // 최고관리자가 아닌 계정으로 로그인한 경우: 열쇠 등록은 최고관리자만 가능하므로 계정 전환을 안내한다.
    $('gSetup').hidden=false;
    $('gSetup').querySelectorAll('ol,.ct-row').forEach(el=>{el.hidden=error.code==='OPERATOR_ONLY'});
    status('gSetupState',error.code==='OPERATOR_ONLY'?`지금 ${state.me||'다른 계정'}으로 로그인되어 있어 열쇠를 등록할 수 없습니다. 아래 「계정 바꾸기」로 최고관리자 계정(topmaster.joseph@gmail.com 또는 joseph@ekodi.kr)으로 다시 로그인해 주세요.`:error.message,'err');
    $('gSetupState').insertAdjacentHTML('beforeend',error.code==='OPERATOR_ONLY'?` <a href="${esc(switchUrl())}">계정 바꾸기</a>`:'');
    return null;
  }
}
function switchUrl(){const u=new URL('https://ekodi.kr/auth/?site=my&select_account=1');u.searchParams.set('return_to','https://ekodi.kr/mail/contacts/#google');return u.toString()}
$('gSave').addEventListener('click',async()=>{
  const v=$('gSecret').value.trim();
  if(!/^GOCSPX-[A-Za-z0-9_-]{20,64}$/.test(v)){status('gSetupState','GOCSPX-로 시작하는 값을 그대로 붙여넣어 주세요.','err');return}
  $('gSave').disabled=true;
  try{await api('/api/mail/control/google-oauth-setup',{method:'POST',body:JSON.stringify({secret:v})});$('gSecret').value='';await loadSetup();status('googleStatus','연결 열쇠를 등록했습니다. 이제 「주소록 권한 연결」을 눌러 주세요.','ok')}
  catch(error){status('gSetupState',error.message,'err')}finally{$('gSave').disabled=false}
});
let pendingTimer=0,pendingTries=0,openSynced=false;
// EKODI-CMD-AUTH-12485: 주소록을 열면 휴대폰·구글에서 바뀐 내용을 바로 가져온다(마지막 동기화 2분 이상 지난 경우, 화면당 1회).
async function syncOnOpen(){
  if(openSynced)return;openSynced=true;
  const links=state.google?.links||[];if(!links.length||state.google?.autoSync===false)return;
  const last=Math.max(0,...links.map(l=>Date.parse(l.lastSyncAt||0)||0));
  if(Date.now()-last<120000)return;
  try{const r=await api('/api/contacts/google/sync',{method:'POST',body:'{}'});if(r&&(r.pulled||r.removed||r.created||r.updated||r.deleted))await load()}catch{}
}
async function load(){
  const days=$('upcomingDays').value;
  state=await api(`/api/contacts?days=${encodeURIComponent(days)}`);
  // EKODI-MAIL-HUB-UI-002: 로그인 계정은 공통 머리글 한 곳에만 보인다.
  if(state.me){$('mhubMe').textContent=state.me;$('mhubMe').title=state.me+' · 마이페이지';$('mhubMe').setAttribute('aria-label',$('mhubMe').title)}
  renderUpcoming();renderList();renderGoogle();loadRosterUpcoming();
  // EKODI-CMD-AUTH-12485: 저장 직후 서버가 바로 Google 로 보내므로, 「동기화 대기」가 있으면 잠시 뒤 한 번씩(최대 3회) 다시 불러온다.
  clearTimeout(pendingTimer);
  if((state.entries||[]).some(e=>e.google?.pending)&&pendingTries<3){pendingTries++;pendingTimer=setTimeout(()=>load().catch(()=>{}),pendingTries*6000)}else if(!(state.entries||[]).some(e=>e.google?.pending))pendingTries=0;
  syncOnOpen();
  }

// ---------- 편집 ----------
function eventRow(e={kind:'birthday',calendar:'solar',remindDays:3}){
  const li=document.createElement('li');
  li.innerHTML=`<select name="kind" aria-label="종류">${Object.entries(KIND).map(([k,v])=>`<option value="${k}"${k===e.kind?' selected':''}>${v}</option>`).join('')}</select>
  <select name="calendar" aria-label="양력/음력"><option value="solar"${e.calendar!=='lunar'?' selected':''}>양력</option><option value="lunar"${e.calendar==='lunar'?' selected':''}>음력</option></select>
  <input name="month" type="number" min="1" max="12" placeholder="월" value="${esc(e.month||'')}" aria-label="월" required>
  <input name="day" type="number" min="1" max="31" placeholder="일" value="${esc(e.day||'')}" aria-label="일" required>
  <input name="year" type="number" min="1900" max="2100" placeholder="연도(선택)" value="${esc(e.year||'')}" aria-label="연도">
  <button type="button" class="ghost danger" data-remove aria-label="기념일 삭제">✕</button>
  <input class="ct-label" name="label" maxlength="40" placeholder="이름표(예: 아버지 기일)" value="${esc(e.label||'')}" aria-label="이름표">
  <select class="ct-remind" name="remindDays" aria-label="미리 알림">${[0,1,3,7,14].map(n=>`<option value="${n}"${Number(e.remindDays??3)===n?' selected':''}>${n?`${n}일 전 + 당일 알림`:'당일만 알림'}</option>`).join('')}</select>
  <label class="ct-check" ${e.calendar==='lunar'?'':'hidden'} data-leap><input name="leap" type="checkbox"${e.leap?' checked':''}> 윤달</label>`;
  li.querySelector('[name=calendar]').addEventListener('change',ev=>{li.querySelector('[data-leap]').hidden=ev.target.value!=='lunar'});
  li.querySelector('[data-remove]').addEventListener('click',()=>li.remove());
  return li;
}
function openEditor(entry=null){
  editing=entry;const f=$('editorForm');f.reset();
  $('editorTitle').textContent=entry?'연락처 편집':'새 연락처';
  f.name.value=entry?.name||'';f.phone.value=entry?.phones?.[0]?.value||'';f.email.value=entry?.emails?.[0]?.value||'';
  f.organization.value=entry?.organization||'';f.title.value=entry?.title||'';f.group.value=entry?.group||'';f.address.value=entry?.address||'';f.memo.value=entry?.memo||'';
  $('eventRows').replaceChildren(...(entry?.events?.length?entry.events.map(eventRow):[]));
  $('deleteEntry').hidden=!entry;status('editorStatus','');
  loadCareNotes(entry);
  $('editor').showModal();
}
function collect(){
  const f=$('editorForm');
  const keep=(list,value,label)=>{const rest=(list||[]).slice(1);return value?[{value,label:(list?.[0]?.label)||label},...rest]:rest};
  return {name:f.name.value,phones:keep(editing?.phones,f.phone.value.trim(),'mobile'),emails:keep(editing?.emails,f.email.value.trim(),'home'),organization:f.organization.value,title:f.title.value,group:f.group.value,address:f.address.value,memo:f.memo.value,
    events:[...$('eventRows').children].map(li=>{const v=n=>li.querySelector(`[name=${n}]`);return{kind:v('kind').value,calendar:v('calendar').value,month:Number(v('month').value),day:Number(v('day').value),year:v('year').value?Number(v('year').value):null,label:v('label').value,remindDays:Number(v('remindDays').value),leap:v('leap').checked}})};
}
$('addEvent').addEventListener('click',()=>$('eventRows').append(eventRow()));
// 이름 맨 앞 단어(점 앞)가 분류 — 두 칸이 서로 맞춰진다.
const nameGroup=n=>{const s=String(n||'').trim(),i=s.indexOf('.');return i>0&&i<s.length-1?s.slice(0,i).trim():''};
const withGroup=(n,g)=>{const s=String(n||'').trim(),cur=nameGroup(s),rest=cur?s.slice(s.indexOf('.')+1).trim():s;g=String(g||'').replace(/\./g,'').trim();return g?`${g}.${rest}`:rest};
$('editorForm').name.addEventListener('input',ev=>{$('editorForm').group.value=nameGroup(ev.target.value)});
$('editorForm').group.addEventListener('input',ev=>{$('editorForm').name.value=withGroup($('editorForm').name.value,ev.target.value)});
$('cancelEditor').addEventListener('click',()=>$('editor').close());
$('editorForm').addEventListener('submit',async ev=>{
  ev.preventDefault();
  const body=collect();
  if(body.events.some(e=>!e.month||!e.day)){status('editorStatus','기념일의 월·일을 입력해 주세요.','err');return}
  try{status('editorStatus','저장하고 있습니다.');
    await api(editing?`/api/contacts/${editing.id}`:'/api/contacts',{method:editing?'PUT':'POST',body:JSON.stringify(body)});
    $('editor').close();await load();
  }catch(error){status('editorStatus',error.message,'err')}
});
$('deleteEntry').addEventListener('click',async()=>{
  if(!editing||!confirm(`${editing.name} 연락처를 삭제할까요?${editing.google.linked?' Google 주소록에서도 삭제됩니다.':''}`))return;
  try{await api(`/api/contacts/${editing.id}`,{method:'DELETE'});$('editor').close();await load()}catch(error){status('editorStatus',error.message,'err')}
});
$('addButton').addEventListener('click',()=>openEditor());
// 명단 줄 어디를 눌러도 편집창이 열린다(전화번호 링크는 그대로 전화).
// 명단의 전화번호를 누르면 통화로 기록한다(실제 통화 여부는 휴대폰만 알 수 있어, 누른 날짜를 남긴다).
function recordTouch(entryId,kind){if(!entryId)return;api(`/api/contacts/${entryId}/care`,{method:'POST',body:JSON.stringify({kind,on:today(),note:''})}).then(()=>{const e=state.entries.find(x=>x.id===entryId);if(e){e.lastContact={on:today(),kind,label:kind==='call'?'통화':'문자'};renderList()}}).catch(()=>{})}
function renderSelect(){$('selectBar').hidden=!selectMode;$('selectMode').textContent=selectMode?'선택 끝내기':'여러 명 선택';$('selectCount').textContent=`${selected.size}명 선택`;$('bulkDelete').disabled=!selected.size}
$('selectMode').addEventListener('click',()=>{selectMode=!selectMode;if(!selectMode)selected.clear();renderSelect();renderList()});
$('selectAll').addEventListener('click',()=>{filteredIds.forEach(id=>selected.add(id));renderSelect();renderList()});
$('selectNone').addEventListener('click',()=>{selected.clear();renderSelect();renderList()});
$('bulkDelete').addEventListener('click',async()=>{
  const ids=[...selected];if(!ids.length)return;
  const linkedN=ids.filter(id=>state.entries.find(e=>e.id===id)?.google?.linked).length;
  if(!confirm(`${ids.length}명을 에코디 주소록에서 삭제합니다.${linkedN?`\n그중 ${linkedN}명은 구글 주소록에서도 삭제됩니다.`:''}\n되돌릴 수 없습니다. 계속할까요?`))return;
  try{const r=await api('/api/contacts/bulk-delete',{method:'POST',body:JSON.stringify({ids})});selected.clear();status('bulkState',`${r.deleted}명을 삭제했습니다.${r.googlePending?` 구글 주소록에서 ${r.googlePending}명을 지우는 중…`:''}`,'ok');await load();renderSelect();if(r.googlePending)syncAll()}
  catch(e){status('bulkState',e.message,'err')}
});
$('entryList').addEventListener('change',ev=>{const id=ev.target?.dataset?.pick;if(!id)return;if(ev.target.checked)selected.add(id);else selected.delete(id);renderSelect()});
$('entryList').addEventListener('click',ev=>{if(ev.target.closest('input.ct-pick'))return;if(selectMode&&!ev.target.closest('a,button')){const li=ev.target.closest('li[data-entry]');if(li){const id=li.dataset.entry;if(selected.has(id))selected.delete(id);else selected.add(id);renderSelect();renderList()}return}
  const tel=ev.target.closest('a.tel');if(tel){recordTouch(ev.target.closest('li[data-entry]')?.dataset.entry,'call');return}
  if(ev.target.closest('a'))return;const li=ev.target.closest('li[data-entry]');const id=ev.target?.dataset?.edit||li?.dataset.entry;if(id)openEditor(state.entries.find(e=>e.id===id))});
// ---------- 이름 일괄 바꾸기 ----------
let repl=null;
async function replCall(body){return api('/api/contacts/names/replace',{method:'POST',body:JSON.stringify({find:$('replFind').value,to:$('replTo').value,...body})})}
function renderRepl(){
  $('replBox').hidden=!repl;if(!repl)return;
  $('replCount').textContent=`대상 ${repl.matches.length}명`;
  $('replList').innerHTML=repl.matches.map(m=>`<li><label><input type="checkbox" data-repl="${esc(m.id)}" checked><span><del>${esc(m.before)}</del> → <b>${esc(m.after)}</b></span></label><button type="button" class="ghost" data-repl-one="${esc(m.id)}">이것만 바꾸기</button></li>`).join('')||'<li><span class="ct-muted">바꿀 대상이 없습니다.</span></li>';
  $('replAll').checked=true;$('replApply').disabled=!repl.matches.length;
}
$('replSearch').addEventListener('click',async()=>{
  if(!$('replFind').value.trim()){status('replState','찾을 글자를 입력해 주세요.','err');return}
  try{repl=await replCall({apply:false});renderRepl();status('replState',repl.count?'바꿀 이름을 확인하고, 필요 없는 줄은 체크를 끄세요.':'해당 글자가 들어간 이름이 없습니다.',repl.count?'':'err')}
  catch(e){status('replState',e.message,'err')}
});
['replFind','replTo'].forEach(id=>$(id).addEventListener('input',()=>{repl=null;renderRepl()}));
$('replAll').addEventListener('change',ev=>{$('replList').querySelectorAll('[data-repl]').forEach(c=>{c.checked=ev.target.checked})});
async function replApply(ids){
  if(!ids.length){status('replState','선택한 이름이 없습니다.','err');return}
  if(ids.length>1&&!confirm(`${ids.length}명의 이름에서 「${$('replFind').value}」을(를) 「${$('replTo').value}」(으)로 바꿉니다. 구글 주소록 이름도 함께 바뀝니다.`))return;
  try{const r=await replCall({apply:true,ids});status('replState',`${r.count}명의 이름을 바꿨습니다.${state.google.linkedAccountId?' 구글 주소록에 반영합니다…':''}`,'ok');
    repl.matches=repl.matches.filter(m=>!ids.includes(m.id));renderRepl();await load();if(state.google.linkedAccountId)syncAll()}
  catch(e){status('replState',e.message,'err')}
}
$('replApply').addEventListener('click',()=>replApply([...$('replList').querySelectorAll('[data-repl]:checked')].map(c=>c.dataset.repl)));
$('replList').addEventListener('click',ev=>{const id=ev.target?.dataset?.replOne;if(id)replApply([id])});
$('search').addEventListener('input',renderList);$('groupFilter').addEventListener('change',renderList);
$('groupChips').addEventListener('click',ev=>{const b=ev.target.closest('[data-group]');if(!b)return;$('groupFilter').value=b.dataset.group;$('renameFrom').value=b.dataset.group||$('renameFrom').value;renderList()});
const careSet=()=>new Set(state.careIds||[]);
// ---------- 분류 관리 ----------
let renamePlan=null;
async function renameCall(apply){return api('/api/contacts/groups/rename',{method:'POST',body:JSON.stringify({from:$('renameFrom').value,to:$('renameTo').value.trim(),apply})})}
$('renamePreview').addEventListener('click',async()=>{
  try{const r=await renameCall(false);renamePlan=r;$('renameApply').disabled=!r.count;
    status('renameState',r.count?`${r.count}명의 이름이 바뀝니다. 예) ${r.samples.map(x=>`${x.before} → ${x.after}`).join(' / ')}`:'바뀔 이름이 없습니다.',r.count?'':'err')}
  catch(e){status('renameState',e.message,'err')}
});
$('renameTo').addEventListener('input',()=>{$('renameApply').disabled=true;renamePlan=null});
$('renameFrom').addEventListener('change',()=>{$('renameApply').disabled=true;renamePlan=null});
$('renameApply').addEventListener('click',async()=>{
  if(!renamePlan||!confirm(`「${renamePlan.from}」 분류 ${renamePlan.count}명의 이름 앞부분을 「${renamePlan.to||'(분류 없음)'}」(으)로 바꿉니다. 구글 주소록 이름도 함께 바뀝니다.`))return;
  try{const r=await renameCall(true);status('renameState',`${r.count}명을 바꿨습니다. 구글 주소록에 반영합니다…`,'ok');$('renameApply').disabled=true;$('groupFilter').value=r.to||'';await load();if(state.google.linkedAccountId)syncAll()}
  catch(e){status('renameState',e.message,'err')}
});
$('careGroup')?.addEventListener('click',async()=>{
  const g=$('renameFrom').value;if(!g)return;
  try{const r=await api('/api/contacts/care/targets',{method:'POST',body:JSON.stringify({group:g,on:true})});status('renameState',`「${g}」 ${r.changed}명을 돌봄 대상에 넣었습니다.`,'ok');await load()}
  catch(e){status('renameState',e.message,'err')}
});
// ---------- 돌봄 ----------
const today=()=>{const d=new Date(Date.now()+9*3600e3);return d.toISOString().slice(0,10)};
async function loadCare(){
  // 「돌봄」 탭은 삭제됨(12-28). 목록 화면이 없으면 아무것도 하지 않는다.
  if(!$('careList'))return;
  careState=await api(`/api/contacts/care?days=${$('careDays').value}`);
  const badge=$('careBadge');if(badge)badge.textContent=careState.due?`(${careState.due})`:'';
  const list=$('careAll').checked?careState.targets:careState.targets.filter(t=>t.daysSince===null||t.daysSince>=careState.threshold);
  $('careList').innerHTML=list.length?list.map(t=>`<li class="ct-empty"><span class="ct-dday">${t.daysSince===null?'처음':`${t.daysSince}일`}</span><strong>${esc(t.name)}</strong><small>${t.lastOn?`마지막 ${esc(t.lastKind||'')} ${esc(t.lastOn)}`:'아직 기록 없음'}${t.prayer?` · 기도: ${esc(t.prayer)}`:''}</small>
    <span class="ct-care-actions">${t.phone?`<a class="tel" href="tel:${esc(t.phone.replace(/[^0-9+]/g,''))}">전화</a><a class="tel" href="sms:${esc(t.phone.replace(/[^0-9+]/g,''))}">문자</a>`:''}<button type="button" class="ghost" data-care-done="${esc(t.entryId)}">오늘 연락함</button><button type="button" class="ghost" data-edit="${esc(t.entryId)}">기록</button></span></li>`).join('')
    :`<li class="ct-empty"><span class="ct-dday">✓</span><strong>${careState.targets.length?'연락이 밀린 분이 없습니다':'아직 돌봄 대상이 없습니다'}</strong><small>${careState.targets.length?'잘 돌보고 계십니다.':'주소록 → 분류 관리에서 「이 분류를 돌봄 대상으로」를 누르거나, 연락처 편집에서 「돌봄 대상」을 체크하세요.'}</small></li>`;
}
// ---------- 축복 문자 ----------
let blessing=null;
let prefTimer=null;
const prefs=()=>state.prefs||(state.prefs={signature:'',footer:''});
function savePrefs(){clearTimeout(prefTimer);prefTimer=setTimeout(()=>{api('/api/contacts/prefs',{method:'POST',body:JSON.stringify({signature:$('blessingSign').value.trim(),footer:$('blessingFooter').value.trim()})}).then(r=>{state.prefs=r.prefs}).catch(()=>{})},500)}
function renderBlessing(){
  $('blessingText').value=blessingDraft(blessing.item,{variant:blessing.variant,signature:$('blessingSign').value.trim(),footer:$('blessingFooter').value.trim()});
  updateSend();
}
function updateSend(){
  const href=smsHref(blessing.phone,$('blessingText').value);
  $('blessingSend').href=href||'#';$('blessingSend').toggleAttribute('aria-disabled',!href);
  const sent=blessing.item.sent;
  status('blessingState',sent?`이미 보냄: ${shortDay(sent.at.slice(0,10))}(${CH[sent.channel]||sent.channel})${sent.count>1?` 총 ${sent.count}번`:''}`:(href?'':'전화번호가 없어 「복사」해서 보내 주세요.'),sent?'ok':(href?'':'err'));
}
const chips=(list,cur)=>list.map(t=>`<button type="button" data-chip="${esc(t)}" aria-pressed="${t===cur}">${esc(t)}</button>`).join('');
function renderChips(){$('signChips').innerHTML=chips(SIGNATURE_SUGGESTIONS,$('blessingSign').value.trim());$('footerChips').innerHTML=chips(FOOTER_SUGGESTIONS,$('blessingFooter').value.trim())}
$('upcomingList').addEventListener('click',ev=>{
  const id=ev.target?.dataset?.bless;if(!id)return;
  const item=allUpcoming().find(i=>i.eventId===id);if(item)openBlessing(item);
});
function blessingQueue(){const pick={past:i=>i.daysLeft<0,today:i=>i.daysLeft===0,next:i=>i.daysLeft>0}[upWhen];return allUpcoming().filter(pick)}
function openBlessing(item){
  const entry=state.entries.find(e=>e.id===item.entryId);
  blessing={item,entryId:item.entryId,phone:entry?.phones?.[0]?.value||item.phone||'',variant:new Date().getDate()};
  $('blessingTitle').textContent=item.kind==='memorial'?'위로 문자':'축복 문자';
  $('blessingWho').textContent=`${addressee(item.name)} · ${item.title} · ${fmtDate(item.date)}${blessing.phone?` · ${blessing.phone}`:''}`;
  $('blessingSign').value=prefs().signature;$('blessingFooter').value=prefs().footer;renderChips();renderBlessing();
  const rest=blessingQueue().filter(i=>i.eventId!==item.eventId&&!i.sent).length;
  $('blessingNextPerson').hidden=!rest;$('blessingNextPerson').textContent=`다음 사람 → (${rest}명 남음)`;
  if(!$('blessing').open)$('blessing').showModal();
}
// 보내지 않은 다음 대상자로 바로 넘어간다(같은 하위 탭 안에서, 목록 순서대로).
$('blessingNextPerson').addEventListener('click',()=>{const q=blessingQueue(),i=q.findIndex(x=>x.eventId===blessing.item.eventId);const next=[...q.slice(i+1),...q.slice(0,Math.max(0,i))].find(x=>!x.sent);if(next)openBlessing(next)});
$('signChips').addEventListener('click',ev=>{const t=ev.target?.dataset?.chip;if(t===undefined)return;$('blessingSign').value=t;renderChips();renderBlessing();savePrefs()});
$('footerChips').addEventListener('click',ev=>{const t=ev.target?.dataset?.chip;if(t===undefined)return;$('blessingFooter').value=$('blessingFooter').value.trim()===t?'':t;renderChips();renderBlessing();savePrefs()});
['blessingSign','blessingFooter'].forEach(id=>$(id).addEventListener('input',()=>{renderChips();renderBlessing();savePrefs()}));
$('blessingNext').addEventListener('click',()=>{blessing.variant+=1;renderBlessing()});
$('blessingText').addEventListener('input',updateSend);
$('blessingClose').addEventListener('click',()=>$('blessing').close());
$('blessingCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('blessingText').value);status('blessingState','복사했습니다. 카카오톡 등에 붙여넣어 보내세요.','ok');recordSent('copy')}catch{status('blessingState','복사하지 못했습니다. 글을 길게 눌러 복사해 주세요.','err')}});
$('blessingMark').addEventListener('click',()=>recordSent('manual'));
$('blessingSend').addEventListener('click',ev=>{if(!blessing.phone){ev.preventDefault();return}recordSent('sms')});
// 보냄 이력(기념일·날짜별) + 돌봄 기록(문자)을 서버에 남긴다 — 실제 발송은 휴대폰 문자 앱·카카오톡에서 이뤄진다.
async function recordSent(channel){
  const b=blessing;
  try{
    const r=await api('/api/contacts/greetings',{method:'POST',body:JSON.stringify({entryId:b.entryId,kind:b.item.kind,occurrence:b.item.date,channel,message:$('blessingText').value})});
    b.item.sent={at:r.sent.at,channel,count:(b.item.sent?.count||0)+1};
    const e=state.entries.find(x=>x.id===b.entryId);if(e)e.lastContact={on:today(),kind:'text',label:'문자'};
    renderUpcoming();if(channel==='manual')updateSend();
    if(!$('historyBox').hidden)loadHistory();
  }catch(e){status('blessingState',e.message,'err')}
}
async function loadHistory(){
  const r=await api('/api/contacts/greetings');
  $('historyList').innerHTML=r.history.length?r.history.map(h=>`<li><span><b>${esc(shortDay(h.sentAt.slice(0,10)))} ${esc(h.channelLabel)}</b> ${esc(h.name)} · ${esc(h.kindLabel)}(${esc(shortDay(h.occurrence))})</span><button type="button" class="ghost danger" data-greet="${esc(h.id)}" aria-label="이력 삭제">✕</button></li>`).join(''):'<li><span class="ct-muted">아직 보낸 이력이 없습니다.</span></li>';
}
$('historyOpen').addEventListener('click',()=>{const box=$('historyBox');box.hidden=!box.hidden;if(!box.hidden)loadHistory().catch(e=>status('notice',e.message,'err'))});
$('historyList').addEventListener('click',async ev=>{const id=ev.target?.dataset?.greet;if(!id||!confirm('이 보냄 이력을 지울까요?'))return;try{await api(`/api/contacts/greetings/${id}`,{method:'DELETE'});await loadHistory();await load()}catch(e){status('notice',e.message,'err')}});
$('careDays')?.addEventListener('change',()=>loadCare().catch(e=>status('notice',e.message,'err')));
$('careAll')?.addEventListener('change',()=>loadCare().catch(e=>status('notice',e.message,'err')));
$('careList')?.addEventListener('click',async ev=>{
  const a=ev.target.closest('a.tel');if(a){const li=a.closest('li');const id=li?.querySelector('[data-care-done]')?.dataset.careDone;recordTouch(id,a.getAttribute('href').startsWith('sms:')?'text':'call');setTimeout(()=>loadCare().catch(()=>{}),800);return}
  const done=ev.target?.dataset?.careDone,edit=ev.target?.dataset?.edit;
  if(edit){openEditor(state.entries.find(e=>e.id===edit));return}
  if(!done)return;ev.target.disabled=true;
  try{await api(`/api/contacts/${done}/care`,{method:'POST',body:JSON.stringify({kind:'call',on:today(),note:''})});await loadCare()}catch(e){status('notice',e.message,'err')}
});
async function loadCareNotes(entry){
  $('careOn').value=today();$('careNote').value='';$('careNotes').innerHTML='';$('careTarget').checked=false;
  $('careBox').hidden=!entry;if(!entry)return;
  try{const r=await api(`/api/contacts/${entry.id}/care`);$('careTarget').checked=Boolean(r.target);
    $('careNotes').innerHTML=(r.notes||[]).map(n=>`<li><span><b>${esc(n.on)} ${esc(n.kindLabel)}</b> ${esc(n.note)}</span><button type="button" class="ghost danger" data-note="${esc(n.id)}" aria-label="기록 삭제">✕</button></li>`).join('')||'<li><span class="ct-muted">아직 기록이 없습니다.</span></li>'}
  catch(e){status('editorStatus',e.message,'err')}
}
$('careAdd').addEventListener('click',async()=>{
  if(!editing)return;
  try{await api(`/api/contacts/${editing.id}/care`,{method:'POST',body:JSON.stringify({kind:$('careKind').value,on:$('careOn').value,note:$('careNote').value})});await loadCareNotes(editing);state.careIds=[...careSet().add(editing.id)];loadCare().catch(()=>{})}
  catch(e){status('editorStatus',e.message,'err')}
});
$('careNotes').addEventListener('click',async ev=>{const id=ev.target?.dataset?.note;if(!id)return;try{await api(`/api/contacts/care/notes/${id}`,{method:'DELETE'});await loadCareNotes(editing);loadCare().catch(()=>{})}catch(e){status('editorStatus',e.message,'err')}});
$('careTarget').addEventListener('change',async()=>{if(!editing)return;try{await api('/api/contacts/care/targets',{method:'POST',body:JSON.stringify({entryIds:[editing.id],on:$('careTarget').checked})});await load()}catch(e){status('editorStatus',e.message,'err')}});
document.querySelector('.ct-subtabs').addEventListener('click',ev=>{const b=ev.target.closest('[data-when]');if(!b)return;upWhen=b.dataset.when;renderUpcoming()});
$('upcomingDays').addEventListener('change',()=>load().catch(e=>status('notice',e.message,'err')));
document.querySelector('#tabs').addEventListener('click',ev=>{const b=ev.target.closest('[data-tab]');if(b)selectTab(b.dataset.tab)});

// ---------- 구글 연동 ----------
async function link(accountId){return api('/api/contacts/google/link',{method:'POST',body:JSON.stringify({accountId,autoSync:$('autoSync').checked})})}
// 선택한 계정을 바로 연동 계정으로 저장한다(다시 그릴 때 이전 계정으로 되돌아가지 않도록).
// 계정을 고르기만 해서는 아무것도 바뀌지 않는다(예전에는 고르자마자 연동 계정이 바뀌어 주소록이 섞였다).
$('googleAccount').addEventListener('change',renderGoogle);
$('linkGoogle').addEventListener('click',async()=>{const id=Number($('googleAccount').value);if(!id)return;try{await api('/api/contacts/google/link',{method:'POST',body:JSON.stringify({accountId:id,makeDefault:!(state.google.links||[]).length,autoSync:$('autoSync').checked})});await load();syncAll()}catch(e){status('googleStatus',e.message,'err')}});
$('linkList').addEventListener('click',async ev=>{
  const def=ev.target?.dataset?.default,un=ev.target?.dataset?.unlink;
  try{
    if(def){await api('/api/contacts/google/link',{method:'POST',body:JSON.stringify({accountId:Number(def),makeDefault:true,autoSync:$('autoSync').checked})});await load();status('googleStatus','새로 만드는 연락처는 이제 이 계정에 저장됩니다.','ok')}
    if(un){if(!confirm('이 계정의 동기화를 해제할까요? 에코디 주소록의 연락처는 그대로 남고, 구글에서 지우지도 않습니다.'))return;await api('/api/contacts/google/link',{method:'POST',body:JSON.stringify({accountId:Number(un),remove:true})});await load()}
  }catch(e){status('googleStatus',e.message,'err')}
});
$('addGmail').addEventListener('click',async()=>{
  const email=$('newGmail').value.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){status('googleStatus','Google 계정 메일 주소를 입력해 주세요(Gmail 또는 joseph@ekodi.kr 같은 회사 메일).','err');return}
  try{await api('/api/mail/control/accounts',{method:'POST',body:JSON.stringify({emailAddress:email,scope:'person',provider:'gmail',displayName:email})});$('newGmail').value='';await load();status('googleStatus','계정을 추가했습니다. 「주소록 권한 연결」을 눌러 주세요.','ok')}
  catch(error){status('googleStatus',error.message,'err')}
});
$('connectGoogle').addEventListener('click',async()=>{
  const id=Number($('googleAccount').value);if(!id){status('googleStatus','먼저 Gmail 계정을 추가해 주세요.','err');return}
  try{await api('/api/contacts/google/link',{method:'POST',body:JSON.stringify({accountId:id,makeDefault:!(state.google.links||[]).length,autoSync:$('autoSync').checked})});const r=await api(`/api/mail/control/accounts/${id}/connect/google`,{method:'POST',body:JSON.stringify({capability:'contacts'})});location.assign(r.authorizeUrl)}
  catch(error){
    if(error.code==='MAIL_GOOGLE_NOT_CONFIGURED'){const ready=await loadSetup();status('googleStatus',ready===null?'Google 연결 열쇠가 아직 등록되지 않았습니다. 최고관리자 계정으로 등록해 주세요.':'위 「처음 한 번만」 단계를 먼저 마쳐 주세요.','err');$('gSetup').scrollIntoView({behavior:'smooth',block:'start'})}
    else status('googleStatus',error.message,'err')}
});
async function syncAll(){
  $('syncGoogle').disabled=true;$('googleStatus').dataset.sticky='1';
  try{
    const total={pulled:0,created:0,updated:0,deleted:0,removed:0};let waits=0;
    for(let round=1;round<=120;round+=1){
      status('googleStatus',`동기화 중… (${round}회차, 가져옴 ${total.pulled}건)`);
      const r=await api('/api/contacts/google/sync',{method:'POST',body:'{}'});
      if(r.busy){status('googleStatus','다른 동기화가 진행 중이라 잠시 기다립니다…');await new Promise(res=>setTimeout(res,4000));round-=1;if(++waits>30)throw new Error('동기화가 오래 걸리고 있습니다. 잠시 뒤 다시 눌러 주세요.');continue}
      for(const k of Object.keys(total))total[k]+=Number(r[k]||0);
      if(r.rateLimited){status('googleStatus',`구글 쓰기 한도에 닿아 30초 쉬었다 이어갑니다… (남은 ${r.pendingPush}건)`);await new Promise(res=>setTimeout(res,30000));continue}
      if(r.complete&&!r.pendingPush)break;
      if(r.complete)status('googleStatus',`구글로 보내는 중… 남은 ${r.pendingPush}건`);
    }
    status('googleStatus',`동기화 완료 · 가져옴 ${total.pulled} · 보냄(새로 ${total.created}, 수정 ${total.updated}, 삭제 ${total.deleted}) · Google에서 삭제 ${total.removed}`,'ok');
  }catch(error){status('googleStatus',error.code==='PEOPLE_API_DISABLED'?'Google Cloud에서 People API 사용 설정이 필요합니다(관리자 조치).':error.message,'err')}
  finally{delete $('googleStatus').dataset.sticky;$('syncGoogle').disabled=false;await load().catch(()=>{});}
}
$('mhubLogout').addEventListener('click',async e=>{e.preventDefault();if(!confirm('에코디에서 로그아웃할까요?'))return;try{await sb.auth.signOut({scope:'local'})}catch{}location.reload()});
$('syncGoogle').addEventListener('click',syncAll);
$('googleToggle').addEventListener('click',()=>openGoogle($('google').hidden));
$('autoSync').addEventListener('change',()=>{const id=state.google.linkedAccountId;if(id)api('/api/contacts/google/link',{method:'POST',body:JSON.stringify({accountId:id,makeDefault:true,autoSync:$('autoSync').checked})}).catch(e=>status('googleStatus',e.message,'err'))});
$('unlinkGoogle').addEventListener('click',async()=>{if(!confirm('구글 연동을 끊을까요? 에코디 주소록 내용은 그대로 남습니다.'))return;await api('/api/contacts/google/link',{method:'POST',body:JSON.stringify({accountId:null})});await load()});

async function start(){
  if(!sb){status('notice','지금은 운영 데이터가 연결되지 않은 환경입니다.','err');return}
  try{await handoff()}catch{}
  let {data:{session}}=await sb.auth.getSession();
  // 저장된 세션이 만료 직전·직후면 한 번 갱신을 시도한다(갱신 토큰이 살아 있으면 다시 로그인하지 않아도 됨).
  if(!session?.access_token){try{const r=await sb.auth.refreshSession();session=r?.data?.session||null}catch{}}
  const signedIn=Boolean(session?.access_token);
  $('loginLink').hidden=signedIn;$('tabs').hidden=!signedIn;
  // 로그인 안 된 상태에서 머리글에 「로그아웃·계정 바꾸기」가 떠 있어 로그인된 것처럼 보이던 문제.
  for(const id of ['mhubLogout','switchAccount']){const el=$(id);if(el)el.hidden=!signedIn}
  if(!signedIn){
    const u=new URL('https://ekodi.kr/auth/?site=my');u.searchParams.set('return_to','https://ekodi.kr/mail/contacts/'+(location.hash||''));
    $('loginLink').href=u.toString();$('loginLink').textContent='다시 로그인';
    status('notice','로그인이 필요합니다. 로그인이 만료되었을 수 있어요. 다시 로그인하면 이 화면으로 돌아옵니다.');
    document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=true);return}
  const q=new URLSearchParams(location.search);
  try{await load();status('notice','');loadSetup()}catch(error){status('notice',error.message,'err');if(error.code==='SUPER_ADMIN_ONLY'){status('notice','에코디 주소록은 최고관리자 전용 페이지입니다. 최고관리자 계정으로 바꿔 주세요.','err');$('tabs').hidden=true;$('loginLink').href=switchUrl();$('loginLink').textContent='최고관리자 계정으로 바꾸기';$('loginLink').hidden=false;document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=true)}return}
  const initial=['upcoming','list','church','mission','google','card','command'].includes(location.hash.slice(1))?location.hash.slice(1):'upcoming';
  if(q.get('google')==='connected'){selectTab('google');status('notice','구글 주소록 권한이 연결되었습니다. 첫 동기화를 시작합니다.','ok');history.replaceState(null,'',location.pathname+'#google');await syncAll()}
  else if(q.get('contacts_error')){selectTab('google');status('notice',q.get('contacts_error'),'err');history.replaceState(null,'',location.pathname+'#google')}
  else selectTab(initial);
}
if(sb)sb.auth.onAuthStateChange(event=>{
  // 머리글(로그인/로그아웃)도 곧바로 다시 그리게 알린다(토큰 갱신 포함).
  try{window.dispatchEvent(new CustomEvent('ekodi:auth-state',{detail:{signedIn:event!=='SIGNED_OUT'}}))}catch{}
  if(event==='SIGNED_IN'||event==='SIGNED_OUT')start()});
start();

// EKODI-CONTACTS-BOOK-017: 중복 연락처 정리
const dupBy=()=>[...document.querySelectorAll('[data-dupby]:checked')].map(i=>i.dataset.dupby);
const refreshDupes=()=>{dupGroups=dupBy().length?findDuplicates(state.entries,{by:dupBy()}):[];dupPicked.clear();renderDupes()};
let dupGroups=[];const dupPicked=new Set();
function renderDupes(){
  const acct=id=>state.google.accounts?.find(a=>a.id===id)?.email?.replace(/@gmail\.com$/,'');
  const evLabel=v=>`${v.label||({birthday:'생일',anniversary:'기념일',memorial:'추모'}[v.kind]||'기념일')} ${v.calendar==='lunar'?'음력 ':''}${v.month}/${v.day}`;
  const desc=(e,shared)=>{
    const phones=(e.phones||[]).map(p=>shared.phone.includes(normPhone(p.value))?`<mark>${esc(p.value)}</mark>`:esc(p.value));
    const mails=(e.emails||[]).map(m=>shared.email.includes(normEmail(m.value))?`<mark>${esc(m.value)}</mark>`:esc(m.value));
    return [`연락처 ${phones.join(', ')||'<span class="ct-muted">없음</span>'}`,`이메일 ${mails.join(', ')||'<span class="ct-muted">없음</span>'}`,(e.events||[]).map(evLabel).map(esc).join(', '),e.memo?`메모 「${esc(String(e.memo).slice(0,30))}」`:'',e.google?.linked?`구글${acct(e.google.accountId)?`(${esc(acct(e.google.accountId))})`:''}`:'에코디만'].filter(Boolean).join(' · ');
  };
  const cnt=k=>dupGroups.filter(g=>g.reasons.includes(k)).length;
  const nameOnly=dupGroups.filter(g=>g.reasons.length===1&&g.reasons[0]==='name').length;
  $('dupState').textContent=!dupBy().length?'중복 체크 기준을 하나 이상 켜 주세요.':dupGroups.length?`중복 의심 ${dupGroups.length}묶음`:'켜 둔 기준으로는 중복 연락처가 없습니다.';
  $('dupStats').innerHTML=dupBy().length?['name','phone','email'].map(k=>dupBy().includes(k)?`<span class="ct-chip">${DUP_CRITERIA[k]} 같음 <b>${cnt(k)}</b></span>`:`<span class="ct-chip ct-off">${DUP_CRITERIA[k]} 꺼짐</span>`).join(' ')+(nameOnly?` <span class="ct-chip">이름만 같음 <b>${nameOnly}</b> — 동명이인 확인</span>`:''):'';
  document.querySelectorAll('[data-dupsel]').forEach(b=>{b.hidden=!dupBy().includes(b.dataset.dupsel)});
  $('dupBulk').hidden=!dupGroups.length;$('dupCount').textContent=`${dupPicked.size}묶음 선택`;$('dupBulkGo').disabled=!dupPicked.size;
  $('dupList').innerHTML=dupGroups.slice(0,300).map((g,gi)=>`<li data-dup="${gi}"><label class="ct-check ct-dup-pick"><input type="checkbox" data-dpick="${gi}"${dupPicked.has(g)?' checked':''}> 이 묶음 선택</label><b class="ct-dup-why">${g.reasons.map(k=>`<span class="ct-chip ct-why-${k}">${DUP_CRITERIA[k]} 같음${k==='phone'?` <mark>${esc(g.matched.phone.map(n=>g.entries.flatMap(e=>e.phones||[]).find(p=>normPhone(p.value)===n)?.value||n).join(', '))}</mark>`:k==='email'?` <mark>${esc(g.matched.email.join(', '))}</mark>`:''}</span>`).join(' ')}${g.reasons.length===1&&g.reasons[0]==='name'?' <span class="ct-muted">— 동명이인인지 확인하세요</span>':''}</b>${g.entries.map(e=>`<label class="ct-check"><input type="radio" name="keep${gi}" value="${esc(e.id)}"${e.id===g.keepId?' checked':''}> <span><strong>${esc(e.name)}</strong>${e.id===g.keepId?' <span class="ct-chip">추천</span>':''}<br><small>${desc(e,g.matched)}</small></span></label>`).join('')}<span class="ct-row"><button type="button" class="primary" data-merge="${gi}">합쳐서 정리</button><button type="button" class="ghost" data-skip="${gi}">건너뛰기</button></span></li>`).join('')+(dupGroups.length>300?`<li class="ct-muted">나머지 ${dupGroups.length-300}묶음은 위를 정리한 뒤 다시 보입니다.</li>`:'');
}
$('dupOpen').addEventListener('click',()=>{const box=$('dupBox');box.hidden=!box.hidden;if(!box.hidden)refreshDupes()});
$('dupAll').addEventListener('click',()=>{dupGroups.forEach(g=>dupPicked.add(g));renderDupes()});
document.querySelectorAll('[data-dupby]').forEach(i=>i.addEventListener('change',refreshDupes));
document.querySelectorAll('[data-dupsel]').forEach(b=>b.addEventListener('click',()=>{const k=b.dataset.dupsel;dupPicked.clear();dupGroups.filter(g=>k==='name'?g.reasons.length===1&&g.reasons[0]==='name':g.reasons.includes(k)).forEach(g=>dupPicked.add(g));renderDupes()}));
$('dupNone').addEventListener('click',()=>{dupPicked.clear();renderDupes()});
$('dupList').addEventListener('change',ev=>{const gi=ev.target?.dataset?.dpick;if(gi===undefined)return;const g=dupGroups[Number(gi)];if(ev.target.checked)dupPicked.add(g);else dupPicked.delete(g);$('dupCount').textContent=`${dupPicked.size}묶음 선택`;$('dupBulkGo').disabled=!dupPicked.size});
// 선택한 묶음마다: 고른(또는 추천) 연락처에 정보를 모은 뒤, 나머지를 한 번에 지운다.
$('dupBulkGo').addEventListener('click',async()=>{
  const plan=dupGroups.map((g,gi)=>({g,gi})).filter(x=>dupPicked.has(x.g)).map(({g,gi})=>{const keepId=$('dupList').querySelector(`input[name=keep${gi}]:checked`)?.value||g.keepId;return{keep:g.entries.find(e=>e.id===keepId),others:g.entries.filter(e=>e.id!==keepId),reasons:g.reasons}});
  if(!plan.length)return;
  const del=plan.flatMap(p=>p.others),linked=del.filter(e=>e.google?.linked).length,nameOnly=plan.filter(p=>p.reasons.length===1&&p.reasons[0]==='name').length;
  if(!confirm(`${plan.length}묶음을 정리합니다. 묶음마다 1명만 남기고 ${del.length}명을 지웁니다(지우기 전에 번호·메일·기념일·메모를 남길 연락처로 모읍니다).${linked?`\n그중 ${linked}명은 구글 주소록에서도 지워집니다.`:''}${nameOnly?`\n이름만 같은 묶음 ${nameOnly}개가 포함돼 있습니다 — 동명이인이 아닌지 확인하셨나요?`:''}\n되돌릴 수 없습니다. 계속할까요?`))return;
  $('dupBulkGo').disabled=true;let done=0;
  try{
    for(const p of plan){await api(`/api/contacts/${encodeURIComponent(p.keep.id)}`,{method:'PUT',body:JSON.stringify(mergeEntries(p.keep,p.others))});done++;status('dupState',`합치는 중… ${done}/${plan.length}`,'')}
    const r=await api('/api/contacts/bulk-delete',{method:'POST',body:JSON.stringify({ids:del.map(e=>e.id)})});
    status('dupState',`${plan.length}묶음을 정리했습니다(${r.deleted}명 삭제).${r.googlePending?` 구글 주소록에서 ${r.googlePending}명을 지우는 중…`:''}`,'ok');
    dupPicked.clear();await load();dupGroups=findDuplicates(state.entries,{by:dupBy()});renderDupes();if(r.googlePending)syncAll();
  }catch(e){status('dupState',`${done}묶음까지 합친 뒤 멈췄습니다: ${e.message}`,'err');$('dupBulkGo').disabled=false}
});
$('dupList').addEventListener('click',async ev=>{
  const skip=ev.target?.dataset?.skip,mg=ev.target?.dataset?.merge;
  if(skip!==undefined){dupGroups.splice(Number(skip),1);renderDupes();return}
  if(mg===undefined)return;
  const g=dupGroups[Number(mg)];const keepId=$('dupList').querySelector(`input[name=keep${mg}]:checked`)?.value||g.keepId;
  const keep=g.entries.find(e=>e.id===keepId),others=g.entries.filter(e=>e.id!==keepId);
  const linked=others.filter(e=>e.google?.linked).length;
  if(!confirm(`「${keep.name}」 하나로 합치고 ${others.length}명을 지웁니다.${linked?`\n그중 ${linked}명은 구글 주소록에서도 지워집니다.`:''}\n계속할까요?`))return;
  ev.target.disabled=true;
  try{
    await api(`/api/contacts/${encodeURIComponent(keepId)}`,{method:'PUT',body:JSON.stringify(mergeEntries(keep,others))});
    const r=await api('/api/contacts/bulk-delete',{method:'POST',body:JSON.stringify({ids:others.map(e=>e.id)})});
    status('dupState',`「${keep.name}」로 합쳤습니다(${r.deleted}명 정리).`,'ok');
    await load();dupGroups=findDuplicates(state.entries,{by:dupBy()});renderDupes();if(r.googlePending)syncAll();
  }catch(e){status('dupState',e.message,'err');ev.target.disabled=false}
});
