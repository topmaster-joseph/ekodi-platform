// EKODI-CMD-AUTH-12485 · 주소록 「에코디 명령」 탭
// 본인 로그인 세션으로 /api/ekodi/* 만 호출한다. 개인정보는 화면과 요청 본문에만 있고, 주소·로그·저장소에는 남기지 않는다.
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const KIND={received:'정보접수',meeting:'만남',contact:'연락'};
const CODE={
  AUTH_REQUIRED:'로그인이 필요합니다. 다시 로그인해 주세요.',
  EMAIL_NOT_VERIFIED:'이메일 인증이 끝난 계정만 쓸 수 있습니다.',
  NAME_REQUIRED:'이름을 적어 주세요.',
  INVALID_LOG_DATE:'기록 날짜는 YYMMDD 6자리(예: 261214)로 적어 주세요.',
  EMPTY_LOG_TEXT:'기록 내용을 적어 주세요.',
  INVALID_INPUT:'입력 내용을 확인해 주세요.',
  INVALID_LOGS:'기록 날짜·내용을 확인해 주세요.',
  TARGET_NOT_FOUND:'대상 연락처를 찾지 못했습니다.',
  MEMO_TOO_LONG:'메모가 1,000자를 넘습니다.',
  EXECUTION_ERROR:'처리 중 오류가 났습니다. 잠시 뒤 다시 눌러 주세요(중복 저장되지 않습니다).',
  FIRST_PARTY_SESSION_REQUIRED:'에코디에 직접 로그인한 화면에서만 바꿀 수 있습니다.',
};
const WARN={BUSINESS_ADDRESS_UNKNOWN_NO_REGION_PREFIX:'사업장 주소가 없어 「상인.」 접두어는 붙이지 않았습니다.',NON_SELF_PHONE_EXCLUDED:'본인 번호가 아닌 번호는 넣지 않았습니다.',PHONE_INVALID_SKIPPED:'형식이 맞지 않는 번호는 넣지 않았습니다.',EXISTING_CONTACT_SAME_PHONE:'같은 번호의 연락처가 있어 새로 만들지 않고 그 연락처에 기록만 더했습니다.'};
const GATE={SAME_PHONE:'같은 전화번호의 연락처가 있습니다. 자동으로 합치지 않았습니다.',SAME_NAME:'같은 이름이 이미 있습니다.',SAME_NAME_DIFFERENT_PHONE:'같은 이름이 있지만 번호가 다릅니다.',POSSIBLE_HOMONYM:'이름이 같은 분이 있습니다(동명이인일 수 있음).',PHONE_MATCHES_MULTIPLE:'같은 번호가 여러 연락처에 있습니다.'};
const RULE='country-name-note';

export function todayYYMMDD(now=Date.now()){const d=new Date(now+9*3600e3);return String(d.getUTCFullYear()).slice(2)+String(d.getUTCMonth()+1).padStart(2,'0')+String(d.getUTCDate()).padStart(2,'0')}
const part=v=>String(v||'').trim().replace(/\n/g,' ').replace(/\./g,'·').replace(/\s+/g,' ').trim();
// 서버(ekodi-contact-rules.js)와 같은 규칙의 미리보기. 실제 저장 이름은 서버가 정한다.
const REGIONS=[{prefix:'상인',match:['무안','청계면']}];
const regionOf=a=>{const s=String(a||'').replace(/\s+/g,'');return s?REGIONS.find(r=>r.match.every(m=>s.includes(m)))||null:null};
export function previewName(f){
  const n=part(f.name);if(!n)return '';
  const c=f.category;let parts;
  if(c==='foreigner')parts=[part(f.country),n,part(f.note)];
  else if(c==='business'||c==='organization'){let org=part(f.org);for(const r of REGIONS)org=org.replace(new RegExp(`^(${r.prefix}[·.\\s]+)+`),'');const reg=c==='business'?regionOf(f.businessAddress):null;parts=[reg?reg.prefix:'',org,n,part(f.title)]}
  else parts=[n,part(f.note)];
  return parts.filter(Boolean).join('.').replace(/\.{2,}/g,'.').slice(0,80);
}
const clean1=v=>String(v||'').replace(/\n/g,' ').trim();
export function previewMemo(f){const name=previewName(f);if(!name)return '';const addr=clean1(f.businessAddress||f.address);const email=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean1(f.email))?clean1(f.email):'';const fax=clean1(f.fax)?`팩스 ${clean1(f.fax)}`:'';const lines=[name,[addr,email,fax,clean1(f.profile)].filter(Boolean).join(', ')];if(f.logText?.trim())lines.push(`${f.logDate} ${clean1(f.logText)}`);return lines.join('\n')}

// 붙여넣기: {"contacts":[...]} 또는 [...]. 알 수 없는 키는 버린다.
const PASTE_KEYS=['category','country','org','title','businessAddress','email','fax','name','note','profile','phones','logs'];
export function parsePaste(text){
  let data;try{data=JSON.parse(String(text||'').trim())}catch{return {error:'형식이 맞지 않습니다. Claude가 준 글 전체를 그대로 붙여넣어 주세요.'}}
  const list=Array.isArray(data)?data:data?.contacts;
  if(!Array.isArray(list)||!list.length)return {error:'등록할 사람이 없습니다.'};
  if(list.length>20)return {error:'한 번에 20명까지 등록할 수 있습니다.'};
  const contacts=list.map(c=>{const o={};for(const k of PASTE_KEYS)if(c&&c[k]!=null)o[k]=c[k];o.phones=(Array.isArray(o.phones)?o.phones:[]).map(p=>({value:String(p?.value??p),owner:p?.owner==='self'?'self':'other'}));o.logs=(Array.isArray(o.logs)?o.logs:[]).map(l=>({date:String(l?.date||''),kind:l?.kind||'received',text:String(l?.text||'')}));return o});
  const bad=contacts.findIndex(c=>!String(c.name||'').trim());
  if(bad>=0)return {error:`${bad+1}번째 사람의 이름이 없습니다.`};
  return {contacts};
}
export function mountCommand({sb,onSaved=()=>{}}){
  let preset='plain';let pendingKey='';let lastInput=null;
  const say=(text,kind='')=>{const el=$('cmdState');el.textContent=text;el.className='ct-status'+(kind?' '+kind:'')};
  async function call(path,init={}){
    const {data:{session}}=await sb.auth.getSession();
    const res=await fetch(path,{...init,headers:{'content-type':'application/json',authorization:`Bearer ${session?.access_token||''}`,...(init.headers||{})},cache:'no-store'});
    const data=await res.json().catch(()=>({}));
    if(!res.ok&&res.status!==422)throw Object.assign(new Error(CODE[data.code]||data.error||'요청을 처리하지 못했습니다.'),{code:data.code});
    return data;
  }
  const form=()=>{const f=$('cmdForm');const g=n=>f.elements[n]?.value||'';return {category:g('category'),country:g('country'),org:g('org'),title:g('title'),businessAddress:g('businessAddress'),email:g('email'),fax:g('fax'),name:g('name'),note:g('note'),profile:g('profile'),phone:g('phone'),logDate:g('logDate').trim(),logKind:g('logKind'),logText:g('logText')}};
  const logs=f=>f.logText.trim()?[{date:f.logDate,kind:f.logKind||'received',text:f.logText.trim()}]:[];
  function renderRule(){
    $('cmdRule').textContent=preset===RULE?'켜짐 · 소속.이름.직책 / 외국인 국가.이름.참고':'꺼짐 · 입력한 이름 그대로';
    $('cmdRuleOn').hidden=preset===RULE;$('cmdRuleOff').hidden=preset!==RULE;
    $('cmdFields').dataset.rule=preset;renderPreview();
  }
  function renderPreview(){
    const f=form();const memo=preset===RULE?previewMemo(f):'';
    const cat=$('cmdForm').elements.category.value;$('cmdFields').dataset.category=cat;
    const unknownAddr=preset===RULE&&cat==='business'&&!f.businessAddress.trim();$('cmdAddrHint').hidden=!unknownAddr;
    $('cmdPreview').textContent=preset===RULE?(memo||'이름을 적으면 저장될 모습이 여기 보입니다.'):`이름: ${f.name.trim()||'—'}`;
    const bad=f.logText.trim()&&!/^\d{6}$/.test(f.logDate);$('cmdDateHint').hidden=!bad;
  }
  async function submit(body,{fresh=false}={}){
    if(fresh||!pendingKey)pendingKey=crypto.randomUUID();
    $('cmdSubmit').disabled=true;say('저장하고 다시 조회해 확인하는 중…');
    try{
      const r=await call('/api/ekodi/commands',{method:'POST',headers:{'idempotency-key':pendingKey},body:JSON.stringify({...body,channel:'https'})});
      renderResult(r);if(r.state==='verified'){pendingKey='';onSaved()}
      loadHistory().catch(()=>{});
    }catch(e){say(e.message,'err')}
    finally{$('cmdSubmit').disabled=false}
  }
  function renderResult(r){
    const warn=(r.warnings||[]).map(w=>WARN[w]).filter(Boolean).join(' ');
    $('cmdGate').hidden=true;
    if(r.duplicate)return say('이미 처리한 요청입니다(중복 저장하지 않았습니다).','ok');
    if(r.state==='verified'){
      const a=r.result?.action;
      const msg=a==='memo_appended'?`기존 연락처에 기록 ${r.result.added}줄을 더하고 다시 조회해 확인했습니다.`:'새 연락처를 저장하고 다시 조회해 내용이 같음을 확인했습니다.';
      const g=r.result?.googleSync==='queued'?' 구글 주소록에는 다음 동기화 때 반영됩니다.':'';
      say(`${msg}${g} ${warn}`.trim(),'ok');$('cmdForm').reset();$('cmdForm').elements.logDate.value=todayYYMMDD();renderPreview();return;
    }
    if(r.state==='human_gate'){
      say(`${GATE[r.code]||'확인이 필요합니다.'} 같은 분인지 골라 주세요. ${warn}`.trim());
      $('cmdGateList').innerHTML=(r.result?.candidates||[]).map(c=>`<li><span>${esc(c.name)}${c.phoneMatch?' (같은 번호)':''}</span> <button type="button" class="ghost" data-same="${esc(c.id)}">같은 분 — 기록만 더하기</button></li>`).join('');
      $('cmdGate').hidden=false;return;
    }
    const errs=(r.errors||[]).map(e=>CODE[e]).filter(Boolean);
    say(errs.join(' ')||CODE[r.code]||'저장하지 못했습니다. 입력을 확인해 주세요.','err');
  }
  async function loadRule(){const r=await call('/api/ekodi/contact-rules');preset=r.preset||'plain';renderRule()}
  async function setRule(p){try{const r=await call('/api/ekodi/contact-rules',{method:'POST',body:JSON.stringify({preset:p})});preset=r.preset;renderRule();say(p===RULE?'등록 규칙을 켰습니다. 이제부터 새로 등록하는 연락처에만 적용됩니다(기존 연락처는 바꾸지 않음).':'등록 규칙을 껐습니다.','ok')}catch(e){say(e.message,'err')}}
  async function loadHistory(){
    const r=await call('/api/ekodi/commands');const L={'contacts.create':'등록','contacts.append':'기록 추가','contacts.search':'검색','contacts.list':'목록'};
    const S={verified:'확인 완료',human_gate:'확인 필요',failed:'실패',running:'처리 중'};
    $('cmdHistory').innerHTML=(r.commands||[]).slice(0,10).map(c=>`<li><b>${esc(L[c.intent]||c.intent)}</b> · ${esc(S[c.state]||c.state)} · <span class="ct-muted">${esc(String(c.createdAt||'').slice(0,16).replace('T',' '))} UTC${c.principal==='delegated'?' · 외부 AI':''}</span></li>`).join('')||'<li class="ct-muted">아직 기록이 없습니다.</li>';
  }
  async function loadDelegations(){
    const r=await call('/api/ekodi/delegations');const active=(r.delegations||[]).filter(d=>d.active);
    $('cmdDelegations').innerHTML=active.map(d=>`<li><b>${esc(d.clientId)}</b> · ${esc(d.capabilities.join(', '))} · ${esc(String(d.expiresAt).slice(0,10))}까지 <button type="button" class="ghost danger" data-revoke="${esc(d.id)}">철회</button></li>`).join('')||'<li class="ct-muted">외부 AI에 맡긴 권한이 없습니다.</li>';
  }
  $('cmdForm').elements.logDate.value=todayYYMMDD();
  const SUGGEST={received:'명함 정보 접수.',meeting:'만남.',contact:'연락.'};
  $('cmdForm').elements.logKind.addEventListener('change',ev=>{const t=$('cmdForm').elements.logText;if(!t.value.trim()||Object.values(SUGGEST).includes(t.value.trim()))t.value=SUGGEST[ev.target.value]||'';renderPreview()});
  $('cmdForm').addEventListener('input',()=>{pendingKey='';renderPreview()});
  $('cmdRuleOn').addEventListener('click',()=>setRule(RULE));
  $('cmdRuleOff').addEventListener('click',()=>setRule('plain'));
  $('cmdForm').addEventListener('submit',ev=>{
    ev.preventDefault();const f=form();
    if(!f.name.trim())return say(CODE.NAME_REQUIRED,'err');
    if(f.logText.trim()&&!/^\d{6}$/.test(f.logDate))return say(CODE.INVALID_LOG_DATE,'err');
    const input={category:f.category,country:f.country,org:f.org,title:f.title,businessAddress:f.businessAddress,email:f.email,fax:f.fax,name:f.name,note:f.note,profile:f.profile,phones:f.phone.trim()?[{value:f.phone,owner:'self'}]:[],logs:logs(f)};
    // 규칙이 꺼져 있으면 서버는 이름·번호·메모만 받으므로 인물 정보와 기록을 메모로 보낸다.
    if(preset!==RULE)input.memo=[[f.businessAddress,f.email,f.fax?`팩스 ${f.fax}`:'',f.profile].map(clean1).filter(Boolean).join(', '),...logs(f).map(l=>`${l.date} ${l.text}`)].filter(Boolean).join('\n');
    lastInput=input;submit({intent:'contacts.create',input});
  });
  $('cmdGateList').addEventListener('click',ev=>{const id=ev.target?.dataset?.same;if(id&&lastInput)submit({intent:'contacts.append',input:{targetId:id,logs:lastInput.logs}},{fresh:true})});
  $('cmdGateNew').addEventListener('click',()=>{if(lastInput)submit({intent:'contacts.create',input:{...lastInput,confirm:'create_new'}},{fresh:true})});
  $('cmdDelegations').addEventListener('click',async ev=>{const id=ev.target?.dataset?.revoke;if(!id||!confirm('이 외부 AI의 권한을 철회할까요?'))return;try{await call(`/api/ekodi/delegations/${id}`,{method:'DELETE'});await loadDelegations();say('권한을 철회했습니다.','ok')}catch(e){say(e.message,'err')}});
  let pasteKey='';let pasted=null;
  const pasteRender=()=>{const r=parsePaste($('cmdPasteText').value);pasted=r.contacts||null;pasteKey='';$('cmdPasteSubmit').disabled=!pasted;
    $('cmdPasteList').innerHTML=r.error?(String($('cmdPasteText').value).trim()?`<li class="ct-status err">${esc(r.error)}</li>`:''):pasted.map(c=>`<li><b>${esc(previewName(c))}</b> · ${esc((c.phones||[]).filter(p=>p.owner==='self').map(p=>p.value).join(', ')||'번호 없음')}</li>`).join('')};
  $('cmdPasteText').addEventListener('input',pasteRender);
  $('cmdPasteSubmit').addEventListener('click',async()=>{
    if(!pasted)return;if(preset!==RULE&&!confirm('등록 규칙이 꺼져 있습니다. 그래도 등록할까요?'))return;
    if(!pasteKey)pasteKey=crypto.randomUUID();$('cmdPasteSubmit').disabled=true;say('한 명씩 저장하고 다시 조회해 확인하는 중…');
    try{
      const r=await call('/api/ekodi/commands',{method:'POST',headers:{'idempotency-key':pasteKey},body:JSON.stringify({intent:'contacts.create',input:{contacts:pasted},channel:'https'})});
      const items=r.result?.items||[];
      const label=i=>i.state==='verified'?(i.action==='memo_appended'?'기록 추가·확인 완료':'저장·재조회 확인 완료'):i.state==='human_gate'?`확인 필요 — ${GATE[i.code]||''} 아래 입력칸에서 이분만 다시 등록해 주세요`:`실패 — ${(i.errors||[]).map(e=>CODE[e]).filter(Boolean).join(' ')||CODE[i.code]||'입력 확인'}`;
      $('cmdPasteList').innerHTML=items.map(i=>`<li><b>${esc(previewName(pasted[i.index]||{}))}</b> · ${esc(label(i))}${(i.warnings||[]).map(w=>WARN[w]).filter(Boolean).map(w=>' · '+esc(w)).join('')}</li>`).join('');
      if(r.duplicate)say('이미 처리한 요청입니다(중복 저장하지 않았습니다).','ok');
      else say(r.state==='verified'?`${items.length}명 모두 저장하고 다시 조회해 확인했습니다.`:'일부는 확인이 필요합니다. 목록을 봐 주세요.',r.state==='verified'?'ok':'');
      if(items.some(i=>i.state==='verified')){$('cmdPasteText').value='';onSaved()}
      loadHistory().catch(()=>{});
    }catch(e){say(e.message,'err');$('cmdPasteSubmit').disabled=false}
  });
  // 다른 탭(명함)에서 받은 값으로 입력칸을 채운다. 분류는 사용자가 고르도록 비워 둔다.
  function prefill(v={}){const f=$('cmdForm');f.reset();for(const [k,val] of Object.entries(v)){if(f.elements[k]&&val!=null)f.elements[k].value=val}
    if(!f.elements.logDate.value)f.elements.logDate.value=todayYYMMDD();f.elements.category.value='';pendingKey='';renderPreview();
    say('분류(업체·기관·외국인)를 고른 뒤 「주소록에 등록」을 눌러 주세요.');f.elements.category.focus()}
  return {prefill,async open(){try{await Promise.all([loadRule(),loadHistory(),loadDelegations()])}catch(e){say(e.message,'err')}}};
}
