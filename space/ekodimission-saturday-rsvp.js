/* SATURDAY-GUEST-RSVP-001 (2026-12-27 소유자 지시): 토요모임 참석 신청은 로그인 없이도 되고 이름·연락처는 필수,
   로그인하면 회원 정보로 빈칸을 채운다. 저장은 특별모임과 같은 신청 원장(/api/saturday/event)이 맡는다. */
(()=>{
  'use strict';
  const card=document.querySelector('[data-mission-saturday]'),box=card?.querySelector('[data-mission-rsvp-box]');
  if(!box)return;
  const $=name=>box.querySelector('[data-mission-rsvp-'+name+']');
  const form=$('form'),state=$('state'),ownBox=$('own'),errorBox=$('error'),submit=form.querySelector('[type=submit]');
  const roster=card.querySelector('[data-mission-rsvp-roster]'),rosterList=card.querySelector('[data-mission-rsvp-roster-list]');
  const LABEL={join:'참석',cancel:'불참',maybe:'미정'},ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const MESSAGES={
    invalid_name:'이름을 완성된 글자로 입력해 주세요.',invalid_phone:'연락처를 확인해 주세요. 예: 010-1234-5678 (해외 번호는 +국가번호부터)',
    privacy_consent_required:'개인정보 수집·이용에 동의해 주세요.',registration_closed:'이번 모임 신청이 마감되었습니다.',
    duplicate_application:'같은 이름과 연락처로 이미 신청하셨습니다. 변경은 처음 신청한 기기나 로그인한 계정에서 할 수 있습니다.',
    login_required_for_application:'에코디 계정에 연결된 신청입니다. 로그인한 뒤 수정해 주세요.',
    submission_limit:'신청이 한꺼번에 몰리고 있습니다. 10분 뒤 다시 시도해 주세요.',event_not_found:'모임 날짜가 바뀌었습니다. 새로고침해 주세요.'
  };
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  let date='',code='',own=null,event=null,run=0,busy=false,lastToken=token();
  const key=()=>'ekodi-mission-event:'+date;
  const readStore=()=>{try{const v=localStorage.getItem(key())||'';return /^[A-HJKMNP-Z2-9]{10}$/.test(v)?v:''}catch{return''}};
  const writeStore=v=>{try{v?localStorage.setItem(key(),v):localStorage.removeItem(key())}catch{}};
  function newCode(){
    let out='';
    while(out.length<10)for(const n of crypto.getRandomValues(new Uint8Array(16)))if(n<248&&out.length<10)out+=ALPHABET[n%31];
    return out;
  }
  const say=(text,kind='')=>{state.textContent=text;state.dataset.state=kind};
  async function call(path='',options={}){
    const bearer=token(),headers={accept:'application/json',...(bearer?{authorization:'Bearer '+bearer}:{}),...(code?{'x-ekodi-rsvp-code':code}:{}),...(options.body?{'content-type':'application/json'}:{})};
    const response=await fetch('/ekodimission/board/api/saturday/event'+path+'?date='+date+(options.query||''),{method:options.method||'GET',body:options.body,headers,cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw new Error(data?.error||'service_unavailable');
    return data;
  }
  const explain=error=>MESSAGES[error.message]||'저장을 확인하지 못했습니다. 다시 눌러 주세요. 신청이 두 번 들어가지 않습니다.';
  function paint({editing=false}={}){
    const open=event?.registrationOpen===true;
    ownBox.hidden=!own||!open||editing;
    form.hidden=!open||Boolean(own&&!editing);
    submit.textContent=own?'수정 저장':'참석 신청하기';
    if(own){
      form.elements.name.value=own.name;form.elements.phone.value=own.phone;form.elements.attendance.value=own.attendance;form.elements.privacyConsent.checked=true;
      say(own.name+' 님 · '+LABEL[own.attendance]+'으로 신청되었습니다.','done');
    }else if(event)say(open?(token()?'회원 정보를 불러오고 있습니다.':'로그인하지 않아도 신청할 수 있습니다.'):event.status==='scheduled'?'이번 모임 신청이 마감되었습니다.':'이번 모임은 쉽니다.');
  }
  async function autofill(last){
    if(own||!token())return;
    const fill=contact=>{for(const name of ['name','phone'])if(contact?.[name]&&!form.elements[name].value)form.elements[name].value=contact[name]};
    const filled=()=>Boolean(form.elements.name.value&&form.elements.phone.value);
    const tell=()=>{if(form.hidden||state.dataset.state)return;say(filled()?'회원 정보로 채웠습니다. 확인하고 신청해 주세요.':'회원 정보에 없는 항목은 직접 입력해 주세요.')};
    fill(last);
    if(filled())return tell();
    const contact=await Promise.resolve().then(()=>window.EKODIMissionAuth?.applicationContact?.()).catch(()=>null);
    if(own||!token())return;
    fill(contact);tell();
  }
  async function load(){
    if(!date||card.classList.contains('is-event'))return;
    const mine=++run;
    try{
      const data=await call();
      if(mine!==run)return;
      event=data.event;own=data.own;paint();void autofill(data.me?.lastContact);
    }catch{
      if(mine===run&&!event)say('신청 정보를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.','error');
    }
  }
  function changed(){
    for(const name of ['ekodi:mission-rsvp-changed','ekodi:mission-participation-changed'])window.dispatchEvent(new Event(name));
    if(roster?.open)void loadRoster();
  }
  function setBusy(value){busy=value;for(const button of box.querySelectorAll('button'))button.disabled=value}
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(busy)return;
    const f=form.elements,phone=f.phone.value.trim(),name=f.name.value.normalize('NFC').trim();
    const wrong=!name?['name','이름을 입력해 주세요.']:!phone?['phone','연락처를 입력해 주세요.']:!f.privacyConsent.checked?['privacyConsent',MESSAGES.privacy_consent_required]:null;
    errorBox.textContent=wrong?wrong[1]:'';
    if(wrong){f[wrong[0]].focus();return}
    // 확인코드를 먼저 이 기기에 저장한다. 응답을 못 받아 다시 눌러도 한 건만 남는다.
    if(!code&&!token()){code=newCode();writeStore(code)}
    setBusy(true);
    try{
      const data=await call('',{method:'POST',body:JSON.stringify({name,phone,attendance:f.attendance.value,companions:0,mealNote:'',privacyConsent:true,sameNameConfirmed:true,website:f.website.value,listNotice:true})});
      run++;event=data.event;own=data.own;paint();state.focus({preventScroll:true});state.scrollIntoView({block:'center'});changed();
    }catch(error){
      errorBox.textContent=explain(error);
      if(error.message==='invalid_phone')f.phone.focus();
      if(error.message==='invalid_name')f.name.focus();
      if(error.message==='registration_closed')void load();
    }finally{setBusy(false)}
  });
  $('edit').addEventListener('click',()=>{paint({editing:true});form.elements.name.focus()});
  $('cancel').addEventListener('click',async()=>{
    if(busy||!window.confirm('이번 주 참석 신청을 취소할까요? 입력한 이름과 연락처도 삭제됩니다.'))return;
    setBusy(true);
    try{
      const data=await call('',{method:'DELETE'});
      run++;event=data.event;own=null;code='';writeStore('');form.reset();paint();void autofill();say('신청을 취소하고 입력한 내용을 삭제했습니다.','cancelled');changed();
    }catch(error){say(explain(error),'error')}
    finally{setBusy(false)}
  });
  async function loadRoster(){
    const line=text=>{const li=document.createElement('li');li.textContent=text;return li};
    rosterList.replaceChildren(line('명단을 불러오고 있습니다.'));
    try{
      const {applicants}=await call('/admin');
      rosterList.replaceChildren(...(applicants.length?applicants.map(item=>{
        const li=line(item.name+' · '+(item.phone||'연락처 없음')+' · '+LABEL[item.attendance]+(item.member?' · 회원':' '));
        const remove=document.createElement('button');remove.type='button';remove.textContent='삭제';remove.setAttribute('aria-label',item.name+' 신청 삭제');
        remove.addEventListener('click',async()=>{
          if(!window.confirm(item.name+' 님의 신청을 삭제할까요?'))return;
          remove.disabled=true;
          try{await call('/admin',{method:'DELETE',query:'&id='+item.id});changed()}catch{remove.disabled=false;remove.textContent='삭제 실패 · 다시'}
        });
        li.append(remove);return li;
      }):[line('신청서로 접수된 분이 아직 없습니다.')]));
    }catch{rosterList.replaceChildren(line('명단을 불러오지 못했습니다.'))}
  }
  roster?.addEventListener('toggle',()=>{if(roster.open)void loadRoster();else rosterList.replaceChildren()});
  // 모임 날짜의 원본은 토요모임 화면(data-meeting-date)이다. 날짜가 넘어가면 신청서도 새 날짜로 바뀐다.
  function syncDate(){
    const next=card.dataset.meetingDate||'';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(next)||next===date)return;
    date=next;code=readStore();own=null;event=null;form.reset();void load();
  }
  new MutationObserver(syncDate).observe(card,{attributes:true,attributeFilter:['data-meeting-date']});
  window.addEventListener('ekodi:mission-auth-changed',()=>{
    const now=token(),before=lastToken;lastToken=now;
    if(Boolean(now)===Boolean(before))return;
    // 로그아웃하면 화면에 남은 계정의 이름·연락처를 지운다.
    if(before&&!now){own=null;form.reset();if(roster){roster.open=false;rosterList.replaceChildren()}}
    if(!busy)void load();
  });
  syncDate();
})();
