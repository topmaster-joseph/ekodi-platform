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
// 명함·문자·메일 서명 글에서 한 사람의 항목을 찾는다. 이 브라우저 안에서만 읽고 어디로도 보내지 않는다.
// 분류(업체·기관·외국인)는 추정하지 않는다. 찾은 값은 입력칸에만 채우고, 등록은 사용자가 확인한 뒤 누른다.
const TITLES='대표이사|공동대표|부대표|대표|이사장|상임이사|전무이사|상무이사|전무|상무|본부장|부사장|사장|부회장|회장|사무국장|사무총장|사무장|국장|센터장|지점장|지사장|점장|원장|소장|실장|팀장|부장|차장|과장|계장|대리|주임|사원|총무|이사|감사|매니저|주무관|사무관|부목사|목사|전도사|장로|안수집사|권사|집사|선교사|간사|교수|박사|강사|교사|작가|세무사|회계사|변호사|법무사|노무사|설계사|컨설턴트|면장|군수|시장|이장|통장';
const T_ONLY=new RegExp(`^(?:${TITLES})$`),T_END=new RegExp(`^([가-힣]{2,4})\\s*(${TITLES})님?$`),T_START=new RegExp(`^(${TITLES})\\s+([가-힣](?:\\s?[가-힣]){1,3})$`);
const ORG=/(주식회사|\(주\)|㈜|유한회사|재단|법인|협회|조합|교회|선교회|대학교?|학교|학원|연구소|연구원|센터|은행|보험|병원|의원|약국|상회|상사|회계|법률|사무소|군청|시청|도청|면사무소|공사|공단|방송|신문|건설|산업|전자|식당|카페|마트|부동산|그룹|컴퍼니|Inc\.?|Corp\.?|Co\.|Ltd)/i;
const ADDR=/(?:특별시|광역시|특별자치[시도]|[가-힣]{1,4}(?:도|시|군|구))\s?.*?(?:[가-힣0-9]+(?:읍|면|동|리|로|길))/;
const LABEL=/^(이름|성명|name|회사|상호|업체명?|소속|기관|직책|직함|직위|주소|address|add|a|휴대폰|휴대전화|핸드폰|mobile|m|h\.?p|c\.?p|전화|연락처|tel|t|office|팩스|fax|f|이메일|메일|e-?mail|e)\s*[.:：)\]]\s*/i;
const PHONE=/\+?\d[\d\s().-]{6,17}\d/g;
export function parseQuick(text){
  const out={};const left=[];const mobiles=[],lands=[];
  const lines=String(text||'').replace(/\r/g,'').split(/\n|\s[|/│]\s/).map(l=>l.trim()).filter(Boolean).slice(0,40);
  for(let line of lines){
    const label=(LABEL.exec(line)?.[1]||'').toLowerCase().replace(/\./g,'');if(label)line=line.replace(LABEL,'').trim();
    const mail=/[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[A-Za-z]{2,}/.exec(line);if(mail){out.email||=mail[0];line=line.replace(mail[0],' ').replace(/(e-?mail|이메일|메일)\s*[.:：]?/i,' ').trim()}
    line=line.replace(/(?:https?:\/\/|www\.)\S+/gi,' ').trim();
    if(/^(주소|address|add|a)$/.test(label)||ADDR.test(line)){if(line)out.businessAddress||=line.replace(/^\[?\(?\d{5}\)?\]?\s*/,'').slice(0,200);continue}
    const faxLine=/^(팩스|fax|f)$/.test(label);
    line=line.replace(PHONE,(raw,at,all)=>{const n=raw.replace(/\D/g,'');if(n.length<8||n.length>15||/^(19|20)\d{6}$/.test(n))return raw;const before=all.slice(Math.max(0,at-6),at);
      if(faxLine||/(팩스|fax|f)\s*[.:：]?\s*$/i.test(before))out.fax||=raw.trim();else if(/^(82)?0?1[016789]\d{7,8}$/.test(n))mobiles.push(raw.trim());else lands.push(raw.trim());return ' '});
    line=line.replace(/(?:^|\s)(휴대폰|휴대전화|핸드폰|mobile|전화|연락처|tel|팩스|fax|h\.?p|[mtfe])\s*[.:：]?(?=\s|$)/gi,' ').replace(/\s+/g,' ').replace(/^[\s,·|/-]+|[\s,·|/-]+$/g,'');
    if(!line)continue;
    if(/^(이름|성명|name)$/.test(label)){const m=T_END.exec(line);out.name||=m?m[1]:line;if(m)out.title||=m[2];continue}
    if(/^(회사|상호|업체명?|소속|기관)$/.test(label)){out.org||=line;continue}
    if(/^(직책|직함|직위)$/.test(label)){out.title||=line;continue}
    left.push(line);
  }
  // 「가나상회 대표 홍길동」·「홍길동 대표」·「대표 홍길동」
  const rest=[];
  for(const line of left){
    if(!out.name){
      const words=line.split(' ');let hit=false;
      for(let cut=0;cut<words.length&&!hit;cut++){const tail=words.slice(cut).join(' '),head=words.slice(0,cut).join(' ');
        const a=T_END.exec(tail),b=T_START.exec(tail);
        if(a&&!ORG.test(a[1])){out.name=a[1];out.title||=a[2];hit=true}else if(b){out.name=b[2].replace(/\s/g,'');out.title||=b[1];hit=true}
        if(hit&&head)out.org||=head}
      if(hit)continue;
    }
    if(T_ONLY.test(line)){out.title||=line;continue}
    rest.push(line);
  }
  const extra=[];
  for(const line of rest){
    const plain=line.replace(/\s/g,'');
    if(ORG.test(line)&&!out.org)out.org=line;
    else if(!out.name&&/^[가-힣]{2,4}$/.test(plain)&&!ORG.test(line))out.name=plain;
    else extra.push(line);
  }
  out.phone=mobiles[0]||lands[0]||'';if(!out.phone)delete out.phone;
  return {fields:out,extra,morePhones:[...mobiles,...lands].filter(p=>p!==out.phone)};
}
export function kstWhen(iso){const t=Date.parse(iso||'');if(!Number.isFinite(t))return '';const d=new Date(t+9*3600e3);return `${d.getUTCFullYear()}.${d.getUTCMonth()+1}.${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')}`}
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
    $('cmdRule').textContent=preset===RULE?'켜짐 · 업체·기관은 「소속.이름.직책」, 외국인은 「국가.이름.참고」로 저장합니다.':'꺼짐 · 입력한 이름 그대로 저장합니다.';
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
    const S={verified:'확인 완료',human_gate:'확인 필요',failed:'실패',partial:'일부 완료',running:'처리 중'};
    const rows=(r.commands||[]).slice(0,10);
    $('cmdHistoryLast').textContent=rows.length?`마지막 ${kstWhen(rows[0].createdAt)}`:'아직 없음';
    $('cmdHistory').innerHTML=rows.map(c=>`<li><span><b>${esc(L[c.intent]||c.intent)}</b> · ${esc(S[c.state]||c.state)}${c.principal==='delegated'?' · 외부 AI':''}</span><span class="ct-muted">${esc(kstWhen(c.createdAt))}</span></li>`).join('')||'<li class="ct-muted">아직 기록이 없습니다.</li>';
  }
  async function loadDelegations(){
    const r=await call('/api/ekodi/delegations');const active=(r.delegations||[]).filter(d=>d.active);
    const CAP={'contacts:read':'보기','contacts:create':'등록','contacts:update':'기록 추가'};$('cmdDelegationCount').textContent=active.length?`${active.length}건`:'없음';
    $('cmdDelegations').innerHTML=active.map(d=>`<li><span><b>${esc(d.clientId)}</b> · ${esc(d.capabilities.map(c=>CAP[c]||c).join('·'))} · ${esc(kstWhen(d.expiresAt).split(' ')[0])}까지</span> <button type="button" class="ghost danger" data-revoke="${esc(d.id)}">철회</button></li>`).join('')||'<li class="ct-muted">외부 AI에 맡긴 권한이 없습니다.</li>';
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
  // 붙여넣어 자동 입력: 찾은 항목만 채우고, 이미 적어 둔 다른 칸은 그대로 둔다.
  const FIELD={name:'이름',org:'소속',title:'직책',phone:'전화',email:'이메일',businessAddress:'주소',fax:'팩스'};
  $('cmdQuick').addEventListener('input',()=>{$('cmdQuickGo').disabled=!$('cmdQuick').value.trim();$('cmdQuickState').textContent=''});
  $('cmdQuickGo').addEventListener('click',()=>{
    const text=$('cmdQuick').value.trim();
    if(/^[\[{]/.test(text)&&parsePaste(text).contacts){$('cmdPaste').open=true;$('cmdPasteText').value=text;$('cmdQuick').value='';$('cmdQuickGo').disabled=true;pasteRender();$('cmdQuickState').textContent='여러 명 정리본이라 아래 「여러 명 한 번에 등록」에 넣었습니다.';$('cmdPaste').scrollIntoView({block:'nearest'});return}
    const {fields,extra,morePhones}=parseQuick(text),f=$('cmdForm');const keys=Object.keys(FIELD).filter(k=>fields[k]);
    if(!keys.length){$('cmdQuickState').textContent='찾은 항목이 없습니다. 아래 칸에 직접 적어 주세요.';return}
    for(const k of keys)f.elements[k].value=fields[k].slice(0,f.elements[k].maxLength>0?f.elements[k].maxLength:300);
    if(!f.elements.logText.value.trim())f.elements.logText.value=SUGGEST[f.elements.logKind.value]||'';
    pendingKey='';renderPreview();
    $('cmdQuickState').textContent=`채운 칸: ${keys.map(k=>FIELD[k]).join('·')}. 맞는지 확인해 주세요.${morePhones.length?` 넣지 않은 번호: ${morePhones.join(', ')}.`:''}${extra.length?` 넣지 않은 내용: ${extra.slice(0,3).join(' / ')}`:''}`;
    if(!fields.name)f.elements.name.focus();
  });
  $('cmdClear').addEventListener('click',()=>{$('cmdForm').reset();$('cmdForm').elements.logDate.value=todayYYMMDD();$('cmdQuick').value='';$('cmdQuickGo').disabled=true;$('cmdQuickState').textContent='';$('cmdGate').hidden=true;pendingKey='';say('');renderPreview()});
  // 다른 탭(명함)에서 받은 값으로 입력칸을 채운다. 분류는 사용자가 고르도록 비워 둔다.
  function prefill(v={}){const f=$('cmdForm');f.reset();for(const [k,val] of Object.entries(v)){if(f.elements[k]&&val!=null)f.elements[k].value=val}
    if(!f.elements.logDate.value)f.elements.logDate.value=todayYYMMDD();f.elements.category.value='';pendingKey='';renderPreview();
    say('분류(업체·기관·외국인)를 고른 뒤 「주소록에 등록」을 눌러 주세요.');f.elements.category.focus();f.scrollIntoView({block:'nearest'})}
  return {prefill,async open(){try{await Promise.all([loadRule(),loadHistory(),loadDelegations()])}catch(e){say(e.message,'err')}}};
}
