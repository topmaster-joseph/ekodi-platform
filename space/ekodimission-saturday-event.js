/* 토요모임 특별행사 안내·참석 신청 (#13091). 행사 정보는 모두 서버 원장에서 읽는다. */
(()=>{
  'use strict';
  const root=document.querySelector('[data-saturday-event]');
  if(!root)return;
  const date=root.dataset.saturdayEvent,endpoint='/ekodimission/board/api/saturday/event?date='+date,storeKey='ekodi-mission-event:'+date;
  const $=s=>root.querySelector(s),form=$('[data-se-form]'),state=$('[data-se-state]'),errorBox=$('[data-se-error]'),submit=form.querySelector('[type=submit]');
  const LABEL={join:'참석',cancel:'불참',maybe:'미정'};
  const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code='',own=null,event=null,busy=false,loadRun=0,composing=false,lastToken=null;
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  const normal=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const pretty=value=>value?value.slice(0,5)+'-'+value.slice(5):'';
  const readStore=()=>{try{return normal(localStorage.getItem(storeKey))}catch{return''}};
  const writeStore=value=>{try{value?localStorage.setItem(storeKey,value):localStorage.removeItem(storeKey)}catch{}};
  function newCode(){
    let out='';
    while(out.length<10)for(const n of crypto.getRandomValues(new Uint8Array(16)))if(n<248&&out.length<10)out+=ALPHABET[n%31];
    return out;
  }
  const say=(text,kind='')=>{state.textContent=text;state.dataset.state=kind};
  const clock=value=>{const [h,m]=String(value).split(':').map(Number);return (h>=12?'오후 ':'오전 ')+(h%12||12)+'시'+(m?' '+m+'분':'')};
  const day=value=>{const d=new Date(value+'T00:00:00Z');return d.getUTCFullYear()+'년 '+(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일('+'일월화수목금토'[d.getUTCDay()]+')'};
  function headers(extra={}){
    const out={accept:'application/json',...extra},bearer=token();
    if(bearer)out.authorization='Bearer '+bearer;
    if(code)out['x-ekodi-rsvp-code']=code;
    return out;
  }
  async function call(options={}){
    const response=await fetch(endpoint,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000),...options,headers:headers(options.headers)});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok){const error=new Error(data?.error||'service_unavailable');error.status=response.status;throw error}
    return data;
  }
  function paintEvent(){
    const put=(key,value)=>{const n=$('[data-se="'+key+'"]');if(n)n.textContent=value||''};
    put('theme',event.theme);put('title',event.title);put('when',day(event.date)+' '+clock(event.time)+(event.endsAt?'~'+clock(event.endsAt):''));put('venue',event.venue);
    put('intro',event.intro);put('place',event.venue+(event.address?' · '+event.address:''));put('venueNote',event.venueNote);
    for(const key of ['departure','afterPlace','program','scripture','contact']){put(key,event[key]);$('[data-se-row="'+key+'"]').hidden=!event[key]}
    if('shareOpen' in event)$('[data-se-share]').hidden=!event.shareOpen;
    $('[data-se-info]').hidden=false;
    document.title=event.title+' 참석 신청 · 에코디선교회';
    const map=$('[data-se-map]');map.hidden=!event.mapUrl;if(event.mapUrl)map.href=event.mapUrl;
    const photo=$('[data-se-photo]');photo.hidden=!event.photoUrl;
    if(event.photoUrl){const img=photo.querySelector('img');img.onerror=()=>{photo.hidden=true};img.src=event.photoUrl;img.alt=event.venue+' 사진';photo.querySelector('figcaption').textContent=event.venue}
  }
  const attendance=()=>form.elements.attendance.value;
  function syncFields(){
    const away=attendance()==='cancel';
    $('[data-se-companions]').hidden=away;$('[data-se-meal]').hidden=away;
    $('[data-se-meal-consent]').hidden=away||!form.elements.mealNote.value.trim();
  }
  function paintForm({fill=false}={}){
    const open=event.registrationOpen;
    form.hidden=!open;
    const apply=$('[data-se-apply]');apply.hidden=!(open||own);apply.textContent=own?'내 신청 확인':'참석 신청';
    $('#se-form-title').textContent=own?'내 신청':'참석 신청';
    submit.textContent=own?'수정 저장':'신청하기';
    $('[data-se-cancel]').hidden=!own;
    $('[data-se-find]').hidden=Boolean(own)||!event.upcoming;
    if(fill&&own){
      form.elements.name.value=own.name;form.elements.phone.value=own.phone||'';form.elements.attendance.value=own.attendance;form.elements.companions.value=String(own.companions);
      form.elements.mealNote.value=own.mealNote;form.elements.mealConsent.checked=Boolean(own.mealNote);form.elements.privacyConsent.checked=true;
    }
    syncFields();
  }
  const ownText=()=>own.name+' 님 · '+LABEL[own.attendance]+(own.companions?' · 동반 '+own.companions+'명':'');
  async function load(){
    const run=++loadRun;
    try{
      const data=await call();
      if(run!==loadRun)return;
      event=data.event;own=data.own;
      $('[data-se-retention]').textContent=String(data.retentionDays||30);
      paintEvent();paintForm({fill:true});
      if(!own&&data.me?.displayName&&!form.elements.name.value)form.elements.name.value=data.me.displayName;
      // 로그인하면 회원 정보의 이름·연락처를 빈칸에만 채운다.
      if(!own&&token())void Promise.resolve().then(()=>window.EKODIMissionAuth?.applicationContact?.()).then(c=>{if(own||!token())return;for(const k of ['name','phone'])if(c?.[k]&&!form.elements[k].value)form.elements[k].value=c[k];}).catch(()=>{});
      if(own)say(ownText()+(event.registrationOpen?own.phone?'':' · 연락처를 추가로 입력하고 저장해 주세요.':' (신청이 마감되어 수정은 할 수 없습니다.)'));
      else if(!event.upcoming)say(event.status==='cancelled'?'이번 모임은 취소되었습니다.':'지난 모임입니다.');
      else if(!event.registrationOpen)say('온라인 신청을 마감했습니다. 문의처로 연락해 주세요.');
      else if(data.codeFound===false&&location.hash.startsWith('#code='))say('이 확인코드의 신청을 찾지 못했습니다. 코드를 확인하거나 새로 신청해 주세요.','error');
      else say('로그인하지 않아도 신청할 수 있습니다.');
      return true;
    }catch{
      if(run!==loadRun)return;
      if(!event){$('[data-se="when"]').textContent='행사 정보를 불러오지 못했습니다.'}
      say('연결이 원활하지 않습니다. 잠시 뒤 새로고침해 주세요.','error');
      return false;
    }
  }
  const MESSAGES={
    invalid_name:'이름을 완성된 글자로 입력해 주세요. 전화번호나 이메일은 적지 않습니다.',invalid_phone:'연락처를 확인해 주세요. 예: 010-1234-5678 (해외 번호는 +국가번호부터)',invalid_attendance:'참석 여부를 골라 주세요.',
    invalid_companions:'동반 인원은 0명부터 10명까지 입력할 수 있습니다.',invalid_meal_note:'식사 요청사항은 200자까지 적을 수 있습니다.',
    privacy_consent_required:'개인정보 수집·이용에 동의해 주세요.',meal_consent_required:'식사 요청사항 이용에 동의하거나 요청사항을 비워 주세요.',
    duplicate_application:'같은 이름과 연락처로 이미 신청하셨습니다. 아래에서 확인코드로 내 신청을 열어 고칠 수 있습니다. 코드를 모르시면 문의처로 연락해 주세요.',
    duplicate_name:'같은 이름의 신청이 이미 있습니다. 이미 신청하셨다면 아래에서 확인코드로 내 신청을 열어 주세요. 이름이 같은 다른 분이면 아래 칸에 표시하고 다시 눌러 주세요.',
    registration_closed:'온라인 신청이 마감되었습니다.',submission_limit:'신청이 한꺼번에 몰리고 있습니다. 10분 뒤 다시 시도해 주세요.',
    login_required_for_application:'에코디 계정에 연결된 신청입니다. 로그인한 뒤 수정해 주세요.',application_not_found:'신청을 찾지 못했습니다. 새로고침해 확인해 주세요.'
  };
  const explain=error=>MESSAGES[error.message]||(/Timeout|Abort/.test(error.name)||error.message==='Failed to fetch'?'연결이 지연되었습니다. 다시 눌러도 신청이 두 번 들어가지 않습니다.':'저장을 확인하지 못했습니다. 다시 눌러 주세요. 신청이 두 번 들어가지 않습니다.');
  function setBusy(value){busy=value;for(const b of root.querySelectorAll('button'))b.disabled=value}
  // 한글 조합 중 Enter 는 글자 완성에만 쓰고 제출하지 않는다. 입력값은 조합 중에 절대 다시 쓰지 않는다.
  form.addEventListener('compositionstart',()=>{composing=true});
  form.addEventListener('compositionend',()=>{composing=false;syncFields()});
  form.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.isComposing||composing||e.keyCode===229))e.preventDefault()});
  form.addEventListener('input',e=>{if(!e.isComposing)syncFields()});
  form.addEventListener('change',syncFields);
  for(const button of root.querySelectorAll('[data-se-step]'))button.addEventListener('click',()=>{
    const input=form.elements.companions;input.value=String(Math.max(0,Math.min(10,(Number(input.value)||0)+Number(button.dataset.seStep))));
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(busy)return;
    errorBox.textContent='';
    const f=form.elements,away=attendance()==='cancel';
    const local=!f.name.value.trim()?['name','이름을 입력해 주세요.']:!f.phone.value.trim()?['phone','연락처를 입력해 주세요.']:!attendance()?['attendance','참석 여부를 골라 주세요.']:
      !f.privacyConsent.checked?['privacyConsent',MESSAGES.privacy_consent_required]:!away&&f.mealNote.value.trim()&&!f.mealConsent.checked?['mealConsent',MESSAGES.meal_consent_required]:null;
    if(local){errorBox.textContent=local[1];(local[0]==='attendance'?form.querySelector('[name=attendance]'):f[local[0]]).focus();return}
    // 확인코드를 먼저 이 기기에 저장한다. 응답을 못 받아도 같은 코드로 다시 보내 한 건만 남는다.
    if(!code&&!token()){code=newCode();writeStore(code)}
    const body={name:f.name.value.normalize('NFC').trim(),phone:f.phone.value.trim(),attendance:attendance(),companions:away?0:Number(f.companions.value||0),mealNote:away?'':f.mealNote.value.normalize('NFC').trim(),
      mealConsent:!away&&f.mealConsent.checked,privacyConsent:f.privacyConsent.checked,sameNameConfirmed:!$('[data-se-same]').hidden&&f.sameNameConfirmed.checked,website:f.website.value,listNotice:true};
    setBusy(true);
    try{
      const data=await call({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      loadRun++;event=data.event;own=data.own;
      $('[data-se-same]').hidden=true;f.sameNameConfirmed.checked=false;
      paintForm({fill:true});say('');void reloadApplicants?.();
      const done=$('[data-se-done]');done.hidden=false;
      done.querySelector('h3').textContent=data.created?'신청이 접수되었습니다':'수정한 내용이 저장되었습니다';
      $('[data-se-done-text]').textContent=ownText()+'. 문의: '+(event.contact||'에코디선교회');
      $('[data-se-code-box]').hidden=own.linked||!code;$('[data-se-code]').textContent=pretty(code);
      done.scrollIntoView({block:'center'});done.focus({preventScroll:true});
    }catch(error){
      errorBox.textContent=explain(error);
      if(error.message==='duplicate_application')$('[data-se-find]').open=true;
      if(error.message==='invalid_phone')f.phone.focus();
      if(error.message==='duplicate_name'){$('[data-se-same]').hidden=false;$('[data-se-find]').open=true}
      if(error.message==='registration_closed')void load();
    }finally{setBusy(false)}
  });
  const confirmBox=$('[data-se-confirm]');
  $('[data-se-cancel]').addEventListener('click',()=>{confirmBox.hidden=false;confirmBox.querySelector('button').focus()});
  $('[data-se-cancel-no]').addEventListener('click',()=>{confirmBox.hidden=true});
  $('[data-se-cancel-yes]').addEventListener('click',async()=>{
    if(busy)return;setBusy(true);
    try{
      const data=await call({method:'DELETE'});
      loadRun++;event=data.event;own=null;code='';writeStore('');form.reset();confirmBox.hidden=true;$('[data-se-done]').hidden=true;
      if(location.hash.startsWith('#code='))history.replaceState(null,'',location.pathname);
      void reloadApplicants?.();paintForm();say('신청을 취소하고 입력한 내용을 삭제했습니다.');state.scrollIntoView({block:'center'});
    }catch(error){confirmBox.hidden=true;errorBox.textContent=error.message==='registration_closed'?'모임이 시작되어 취소할 수 없습니다.':explain(error)}
    finally{setBusy(false)}
  });
  $('[data-se-find-form]').addEventListener('submit',async e=>{
    e.preventDefault();
    const value=normal(e.target.elements.code.value);
    if(value.length!==10){say('확인코드 10자리를 입력해 주세요.','error');return}
    const before=code;code=value;
    if(await load()&&own){writeStore(code);errorBox.textContent=''}
    else{code=before;say('이 확인코드의 신청을 찾지 못했습니다. 코드를 다시 확인해 주세요.','error')}
  });
  $('[data-se-copy-link]').addEventListener('click',async e=>{
    const link='https://ekodi.kr/mission/saturday/'+date+'#code='+pretty(code);
    try{await navigator.clipboard.writeText(link);e.target.textContent='복사했습니다'}
    catch{window.prompt('아래 링크를 길게 눌러 복사해 주세요.',link)}
  });
  // 「신청현황」은 로그인·신청 마감과 관계없이 항상 보인다.
  const tabs=[...root.querySelectorAll('[data-se-tab]')];
  const reloadApplicants=window.EKODIActivityApplicants?.mount($('[data-se-applicants]'),endpoint.replace('/event?','/event/applicants?'),{headers,onCount:n=>{$('[data-se-count]').textContent=n+'건'}});
  function selectTab(name){
    for(const tab of tabs){const on=tab.dataset.seTab===name;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;$('[data-se-panel="'+tab.dataset.seTab+'"]').hidden=!on}
  }
  tabs.forEach((tab,i)=>{
    tab.addEventListener('click',()=>selectTab(tab.dataset.seTab));
    tab.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const next=tabs[(i+1)%tabs.length];selectTab(next.dataset.seTab);next.focus()});
  });
  const openHash=()=>{
    if(location.hash!=='#status'&&location.hash!=='#apply')return;
    selectTab(location.hash==='#status'?'status':'apply');$('#apply').scrollIntoView({block:'start'});
  };
  window.addEventListener('hashchange',openHash);
  $('[data-se-apply]').addEventListener('click',()=>selectTab('apply'));
  const linked=normal(new URLSearchParams(location.hash.slice(1)).get('code'));
  code=linked.length===10?linked:readStore();
  if(code.length!==10)code='';
  void load().then(()=>{
    if(linked&&own)writeStore(code);
    // 홈의 「신청하기」로 들어오면 내용이 채워진 뒤 신청서 위치를 다시 맞춘다.
    openHash();
  });
  // 로그인 확인이 늦게 끝나면 한 번 더 읽는다. 이미 입력 중인 내용은 건드리지 않는다.
  window.addEventListener('ekodi:mission-auth-changed',()=>{
    void reloadApplicants?.();
    const now=token(),before=lastToken;if(now===before)return;lastToken=now;
    // 로그아웃하면 화면에 남은 계정의 신청 내용을 지운다.
    if(before&&!now){own=null;form.reset();$('[data-se-done]').hidden=true;void load();return}
    if(now&&!busy&&!form.contains(document.activeElement))void load();
  });
})();
