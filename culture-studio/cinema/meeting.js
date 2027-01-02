// CINEMA-GATHERING-001: 에코디영화 첫 모임 신청. 저장은 에코디선교회 토요모임 신청 원장(/api/saturday/event)이 맡는다.
// 확인코드는 토요모임 화면과 같은 이름으로 이 기기에만 두므로, 어느 화면에서 신청해도 한 건으로 이어진다.
'use strict';
(()=>{
  const DATE='2027-01-30',API='/mission/board/api/saturday/event?date='+DATE,KEY='ekodi-mission-event:'+DATE;
  const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const $=id=>document.getElementById('film-'+id);
  const form=$('form'),state=$('state'),own=$('own'),errorBox=$('error');
  if(!form)return;
  const MESSAGES={
    invalid_name:'이름을 완성된 글자로 입력해 주세요.',
    invalid_phone:'연락처를 확인해 주세요. 예: 010-1234-5678',
    privacy_consent_required:'개인정보 수집·이용에 동의해 주세요.',
    registration_closed:'신청이 마감되었습니다. 참석은 전화로 문의해 주세요.',
    duplicate_application:'같은 이름과 연락처로 이미 신청하셨습니다. 변경은 처음 신청한 기기에서 하거나 전화로 알려 주세요.',
    login_required_for_application:'에코디 계정에 연결된 신청입니다. 선교회 토요모임 화면에서 로그인해 고쳐 주세요.',
    submission_limit:'신청이 한꺼번에 몰리고 있습니다. 10분 뒤 다시 시도해 주세요.'
  };
  let code='',saved=null,busy=false;
  try{const v=localStorage.getItem(KEY)||'';if(/^[A-HJKMNP-Z2-9]{10}$/.test(v))code=v}catch{}
  const keep=v=>{try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch{}};
  function newCode(){let out='';while(out.length<10)for(const n of crypto.getRandomValues(new Uint8Array(16)))if(n<248&&out.length<10)out+=ALPHABET[n%31];return out}
  const say=(text,kind='')=>{state.textContent=text;state.dataset.state=kind};
  async function call(method='GET',body){
    const response=await fetch(API,{method,body:body&&JSON.stringify(body),cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000),
      headers:{accept:'application/json',...(code?{'x-ekodi-rsvp-code':code}:{}),...(body?{'content-type':'application/json'}:{})}});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw new Error(data?.error||'service_unavailable');
    return data;
  }
  // CINEMA-MEMBER-SCREEN-001: 신청한 사람에게만 상영 창(screen.js)을 연다. 이 기기에서 신청을 확인한 적이 있으면 모임이 끝나거나 통신이 끊겨도 계속 볼 수 있다.
  const SEEN='ekodi-film-member:'+DATE;
  const member=value=>{document.documentElement.dataset.filmMember=value?'yes':'no';document.dispatchEvent(new Event('film-member'))};
  let known=false;try{known=localStorage.getItem(SEEN)==='1'}catch{}
  const remember=value=>{known=value;try{value?localStorage.setItem(SEEN,'1'):localStorage.removeItem(SEEN)}catch{}};
  const place=()=>{$('companions').hidden=form.elements.place.value==='home'};
  form.elements.place.addEventListener('change',place);
  function paint(event,editing=false){
    const open=event.registrationOpen===true||event.screeningOpen===true;
    if(saved)remember(saved.attendance!=='cancel');
    member(known);
    own.hidden=!saved||event.registrationOpen!==true||editing;
    form.hidden=!open||Boolean(saved&&!editing);
    form.querySelector('[type=submit]').textContent=saved?'수정 저장':'참가 신청';
    if(saved){
      const f=form.elements;f.name.value=saved.name;f.phone.value=saved.phone;f.place.value=saved.online?'home':'church';f.companions.value=String(saved.companions);place();f.privacyConsent.checked=true;
      say(saved.online?saved.name+' 님, 온라인 관람 신청이 접수되었습니다. 위에서 바로 보실 수 있습니다.':saved.attendance==='maybe'?saved.name+' 님은 참석 미정으로 기록되어 있습니다.':saved.attendance==='join'?saved.name+' 님, 신청이 접수되었습니다. 모두 '+(1+saved.companions)+'명으로 준비하겠습니다.':saved.name+' 님은 참석하지 않는 것으로 기록되어 있습니다.','done');
    }else say(known?'이미 신청하셨습니다.':open?'':'온라인 신청이 마감되었습니다.');
  }
  let event=null;
  const explain=error=>MESSAGES[error.message]||'저장을 확인하지 못했습니다. 다시 눌러 주세요. 신청이 두 번 들어가지 않습니다.';
  const lock=value=>{busy=value;for(const b of document.querySelectorAll('#film-form button,#film-own button'))b.disabled=value};
  async function load(){
    try{const data=await call();event=data.event;saved=data.own;paint(event)}
    catch(error){member(known);say(error.message==='event_not_found'?'온라인 신청이 마감되었습니다.':'신청 정보를 불러오지 못했습니다. 잠시 뒤 새로고침하시거나 전화로 알려 주세요.','error')}
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(busy)return;
    const f=form.elements,name=f.name.value.normalize('NFC').trim(),phone=f.phone.value.trim();
    const wrong=!name?['name','이름을 입력해 주세요.']:!phone?['phone','연락처를 입력해 주세요.']:!f.privacyConsent.checked?['privacyConsent',MESSAGES.privacy_consent_required]:null;
    errorBox.textContent=wrong?wrong[1]:'';
    if(wrong){f[wrong[0]].focus();return}
    // 응답을 못 받아 다시 눌러도 한 건만 남도록 확인코드를 먼저 저장한다.
    if(!code){code=newCode();keep(code)}
    lock(true);
    try{
      const data=await call('POST',{name,phone,attendance:'join',screening:true,online:f.place.value==='home',companions:Number(f.companions.value),mealNote:'',privacyConsent:true,sameNameConfirmed:true,listNotice:true,website:f.website.value});
      event=data.event;saved=data.own;paint(event);state.focus({preventScroll:true});(known?document.getElementById('film-screen'):state).scrollIntoView({block:'center'});
    }catch(error){
      errorBox.textContent=explain(error);
      // 다른 기기에서 이미 신청한 사람이다. 이 기기에서도 영화를 볼 수 있게 한다.
      if(['duplicate_application','login_required_for_application'].includes(error.message)){remember(true);member(true);errorBox.textContent='이미 신청하셨습니다. 이 기기에서도 위에서 영화를 볼 수 있습니다.'}
    }
    finally{lock(false)}
  });
  $('edit').addEventListener('click',()=>{paint(event,true);form.elements.name.focus()});
  $('cancel').addEventListener('click',async()=>{
    if(busy||!confirm('참가 신청을 취소할까요? 입력한 이름과 연락처도 삭제됩니다.'))return;
    lock(true);
    try{const data=await call('DELETE');event=data.event;saved=null;code='';keep('');remember(false);form.reset();place();paint(event);say('신청을 취소하고 입력한 내용을 삭제했습니다.')}
    catch(error){say(explain(error),'error')}
    finally{lock(false)}
  });
  void load();
})();
