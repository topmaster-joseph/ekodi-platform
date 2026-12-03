const christmasT=(ko,en)=>document.querySelector('[data-christmas-page]')?.dataset.christmasLocale==='en'?en:ko;
// Progressive tabs: unenhanced HTML remains readable; all forms stay mounted.
(()=>{
 const root=document.querySelector('[data-christmas-page]');if(!root)return;
 const nav=root.querySelector('[data-christmas-tabs]');if(!nav)return;
 const tabs=Array.from(nav.querySelectorAll('[data-christmas-tab]'));
 const panels=Array.from(root.querySelectorAll('[data-christmas-panel]'));
 if(!tabs.length||tabs.some(t=>!panels.some(p=>p.id===t.dataset.christmasTab)))return;
 nav.setAttribute('role','tablist');
 tabs.forEach(t=>{t.id='christmas-tab-'+t.dataset.christmasTab;t.setAttribute('role','tab');t.setAttribute('aria-controls',t.dataset.christmasTab);});
 panels.forEach(p=>{p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby','christmas-tab-'+p.id);p.tabIndex=0;});
 function show(id,focus=false){
  const selected=tabs.find(t=>t.dataset.christmasTab===id)||tabs[0];
  tabs.forEach(t=>{const active=t===selected;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1;});
  panels.forEach(p=>{p.hidden=p.id!==selected.dataset.christmasTab;});
  if(focus)selected.focus();
 }
 function current(){return location.hash.slice(1);}
 function select(id,focus=false){show(id,focus);if(current()!==id)history.pushState(null,'','#'+id);}
 root.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const id=a.getAttribute('href').slice(1);if(!tabs.some(t=>t.dataset.christmasTab===id))return;e.preventDefault();select(id);if(!nav.contains(a))nav.scrollIntoView({block:'start',behavior:'auto'});});
 nav.addEventListener('keydown',e=>{const i=tabs.indexOf(e.target);if(i<0)return;let next;if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else if(e.key===' '||e.key==='Enter')next=i;else return;e.preventDefault();select(tabs[next].dataset.christmasTab,true);});
 window.addEventListener('hashchange',()=>show(current()));window.addEventListener('popstate',()=>show(current()));show(current());
})();

(()=>{
  const form=document.querySelector('[data-christmas-form]');if(!form)return;
  const status=document.querySelector('[data-christmas-status]'),mine=document.querySelector('[data-christmas-my]');
  const login=document.querySelector('[data-christmas-login]'),submit=form.querySelector('[type=submit]'),cancel=form.querySelector('[data-christmas-cancel]');
  const endpoint='/mission/api/christmas/2026/applications';
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  const labels={applied:christmasT("접수","Received"),waitlist:christmasT("대기","Waitlisted"),confirmed:christmasT("확정","Confirmed"),attended:christmasT("참석","Attended"),cancelled:christmasT("취소","Cancelled"),no_show:christmasT("불참","Absent")};
  const errors={CHRISTMAS_AUTH_REQUIRED:christmasT("에코디 통합 로그인을 확인해 주세요.","Please check your EKODI sign-in."),APPLICATION_CLOSED:christmasT("신청 또는 변경이 마감된 회차입니다.","Registration or changes are closed for this session."),CHRISTMAS_CAPACITY_EXCEEDED:christmasT("잔여 인원이 부족합니다. 기존 신청은 유지됩니다.","There are not enough places. Your existing registration has been kept."),CONTACT_REQUIRED:christmasT("에코디 내 정보에 연락처를 등록해 주세요.","Please add contact information to your EKODI account.")};
  let busy=false,ready=false,seq=0;
  function controls(){submit.disabled=busy||!ready;cancel.disabled=busy||!ready;login.hidden=Boolean(token());}
  function paint(rows){mine.replaceChildren();const h=document.createElement('h3');h.textContent=christmasT("내 신청 현황","My Registrations");mine.append(h);
    for(const a of rows){const item=document.createElement('p');const field=Array.from(form.querySelectorAll('[name=activity]')).find(e=>e.value===a.activity_key);item.textContent=(a.activity_key.includes('-outreach-')?christmasT('12월 ','Dec ')+a.activity_key.slice(4,6)+christmasT('일 ',' ')+(a.activity_key.endsWith('-am')?christmasT('오전','AM'):christmasT('오후','PM')):(field?.parentElement?.textContent.trim()||({ '261225-christmas-worship':christmasT('성탄기념예배','Christmas Worship'),'261225-christmas-open-table':christmasT('성탄 식탁나눔','Christmas Open Table'),'261225-christmas-cooperation':christmasT('기관·단체 협력','Partnership') }[a.activity_key]||a.activity_key)))+' · '+(labels[a.status]||christmasT("확인 필요","Needs review"))+' · '+a.party_size+christmasT('명',' people');mine.append(item);}
    if(!rows.length){const item=document.createElement('p');item.textContent=christmasT("신청 내역이 없습니다.","You have no registrations.");mine.append(item);}
  }
  async function read(){const n=++seq,bearer=token();ready=false;mine.replaceChildren();controls();if(!bearer){status.textContent=document.querySelector('[data-christmas-guest="event"]')?christmasT("신청내역 확인·변경·취소는 로그인 후 가능합니다.","Sign in to view, change, or cancel your registrations."):christmasT("로그인 후 신청할 수 있습니다.","Please sign in to register.");return;}
    try{const r=await fetch(endpoint,{headers:{authorization:'Bearer '+bearer},cache:'no-store'});const d=await r.json();if(n!==seq||token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications))throw Error(errors[d.error]||christmasT("내 신청 내역을 확인하지 못했습니다.","Could not load your registrations."));ready=true;paint(d.applications);status.textContent=christmasT("신청 가능한 일정을 선택해 주세요.","Select an available session.");}
    catch(e){if(n===seq)status.textContent=e.message;}finally{if(n===seq)controls();}
  }
  async function save(isCancel){const bearer=token();if(busy||!ready||!bearer)return;const keys=Array.from(form.querySelectorAll('[name=activity]:checked'),x=>x.value);
    if(!keys.length){status.textContent=christmasT("참여 회차를 선택해 주세요.","Select the sessions you wish to attend.");return;}
    if(!isCancel&&!form.reportValidity())return;
    const payload={keys,partySize:Number(form.elements.partySize.value),role:form.elements.role.value,note:form.elements.note.value,consent:form.elements.consent.checked,cancel:isCancel};
    busy=true;controls();status.textContent=christmasT("처리 중입니다.","Processing…");
    try{const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+bearer},body:JSON.stringify(payload)});const d=await r.json();if(token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications))throw Error(errors[d.error]||christmasT("저장을 확인하지 못했습니다.","Could not verify that your changes were saved."));await read();status.textContent=isCancel?christmasT("선택 회차 취소 처리 결과를 확인해 주세요.","Please check the cancellation result."):christmasT("저장 결과를 내 신청 현황에서 확인해 주세요. 대기는 참가 확정이 아닙니다.","Check My Registrations for the result. A waitlist entry is not a confirmed place.");}
    catch(e){status.textContent=e.message;}finally{busy=false;controls();}
  }
  form.addEventListener('submit',e=>{e.preventDefault();void save(false)});
  cancel.addEventListener('click',()=>{void save(true)});
  window.addEventListener('ekodi:mission-auth-changed',()=>{void read()});window.addEventListener('ekodi:auth-logout',()=>{void read()});void read();
})();

(()=>{
  const form=document.querySelector('[data-christmas-partner]');if(!form)return;
  const status=document.querySelector('[data-christmas-partner-status]');
  const submit=form.querySelector('[type=submit]'),cancel=form.querySelector('[data-christmas-partner-cancel]');
  const endpoint='/mission/api/christmas/2026/applications',key='261225-christmas-cooperation';
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  let ready=false,busy=false,sequence=0;
  const controls=()=>{submit.disabled=!ready||busy;cancel.disabled=!ready||busy;};
  async function read(){const n=++sequence,bearer=token();ready=false;controls();
    if(!bearer){status.textContent=document.querySelector('[data-christmas-guest="cooperation"]')?christmasT("협력 문의의 변경·취소는 로그인 후 가능합니다.","Sign in to update or cancel a partnership inquiry."):christmasT("신청·내 현황 탭의 에코디 통합 로그인 후 문의할 수 있습니다.","Sign in under Register & My Status to submit an inquiry.");return;}
    try{const r=await fetch(endpoint,{headers:{authorization:'Bearer '+bearer},cache:'no-store'});const d=await r.json();
      if(n!==sequence||token()!==bearer)return;if(!r.ok||!d.ok||!Array.isArray(d.applications))throw Error(christmasT("협력 문의 상태를 확인하지 못했습니다.","Could not load your partnership inquiry."));
      const existing=d.applications.find(a=>a.activity_key===key);
      ready=true;status.textContent=existing&&existing.status!=='cancelled'?christmasT("협력 문의가 등록되어 있습니다. 새 내용 입력 시 변경됩니다.","Your inquiry is registered. Submitting new details will update it."):christmasT("협력 문의를 작성해 주세요.","Please enter your partnership inquiry.");
    }catch(e){if(n===sequence)status.textContent=e.message;}finally{if(n===sequence)controls();}
  }
  async function save(isCancel){const bearer=token();if(!ready||busy||!bearer)return;
    if(!isCancel&&!form.reportValidity())return;
    const org=form.elements.organization.value.trim().replace(/[\r\n]+/g,' ');
    const details=form.elements.details.value.trim();
    if(!isCancel&&(!org||!details)){status.textContent=christmasT("기관·단체명과 협력 희망 내용을 입력해 주세요.","Enter the organization name and partnership details.");return;}
    busy=true;controls();status.textContent=christmasT("처리 중입니다.","Processing…");
    try{const r=await fetch(endpoint,{method:'POST',headers:{authorization:'Bearer '+bearer,'content-type':'application/json'},body:JSON.stringify({keys:[key],partySize:1,role:'support',note:isCancel?'':'기관·단체: '+org+'\n협력 내용: '+details,consent:form.elements.consent.checked,cancel:isCancel})});const d=await r.json();
      if(token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications))throw Error(christmasT("협력 문의를 저장하지 못했습니다.","Could not save the partnership inquiry."));
      await read();form.reset();
    }catch(e){status.textContent=e.message;}finally{busy=false;controls();}
  }
  form.addEventListener('submit',e=>{e.preventDefault();void save(false)});cancel.addEventListener('click',()=>{void save(true)});
  window.addEventListener('ekodi:mission-auth-changed',()=>{void read()});window.addEventListener('ekodi:auth-logout',()=>{void read()});void read();
})();

// Guest intake and authenticated receipt linking. Never persist receipt or PII in storage.
(()=>{
 const root=document.querySelector('[data-christmas-page]');if(!root)return;
 const guests=[...root.querySelectorAll('[data-christmas-guest]')],member=root.querySelector('[data-christmas-form]'),partner=root.querySelector('[data-christmas-partner]'),claim=root.querySelector('[data-christmas-claim]');
 if(!claim)return;
 const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
 const messages={CLAIM_INVALID:christmasT("접수번호와 로그인 계정의 확인된 이메일을 확인해 주세요.","Check your receipt code and the verified email of your signed-in account."),CLAIM_REVIEW_REQUIRED:christmasT("이미 같은 일정의 신청내역이 있습니다. 운영자에게 연결을 문의해 주세요.","You already have a registration for this session. Contact the event team to link it."),GUEST_RATE_LIMIT:christmasT("오늘의 비로그인 신청 횟수를 초과했습니다. 로그인 후 관리하거나 운영자에게 문의해 주세요.","The daily guest registration limit has been reached. Sign in to manage your registration or contact the event team."),APPLICATION_CLOSED:christmasT("신청이 마감된 일정이 있습니다.","One or more selected sessions are closed."),INVALID_FIELDS:christmasT("입력 항목과 개인정보 동의를 확인해 주세요.","Check your details and consent to the use of personal information.")};
 function sync(){const signed=Boolean(token());guests.forEach(f=>f.hidden=signed);if(member)member.hidden=!signed;if(partner)partner.hidden=!signed;if(claim)claim.hidden=!signed;const login=root.querySelector('[data-christmas-login]');if(login)login.hidden=signed;}
 async function send(path,payload,bearer=''){const headers={'content-type':'application/json'};if(bearer)headers.authorization='Bearer '+bearer;const r=await fetch('/mission/api/christmas/2026/'+path,{method:'POST',headers,body:JSON.stringify(payload),cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true)throw Error(messages[d.error]||christmasT("처리 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.","Could not verify the result. Please try checking again later."));return d;}
 for(const f of guests)f.addEventListener('submit',async e=>{e.preventDefault();if(token()){sync();return}if(!f.reportValidity())return;
  const el=f.elements,cooperation=f.dataset.christmasGuest==='cooperation',out=f.querySelector('[data-guest-result]'),button=f.querySelector('[type=submit]');
  const keys=cooperation?['261225-christmas-cooperation']:[...f.querySelectorAll('[name=activity]:checked')].map(x=>x.value);
  if(!keys.length){out.textContent=christmasT("참여할 일정을 선택해 주세요.","Select at least one session.");return}
  const payload={keys,name:el.guestName.value,email:el.email.value,phone:el.phone.value,partySize:cooperation?1:Number(el.partySize.value),role:cooperation?'support':el.role.value,note:cooperation?'기관·단체: '+el.organization.value.trim().replace(/[\r\n]+/g,' ')+'\n협력 내용: '+el.details.value.trim():el.note.value,consent:el.consent.checked,website:el.website.value};
  button.disabled=true;out.textContent=christmasT("접수 중입니다.","Submitting…");
  try{const d=await send('guest',payload);out.replaceChildren();const title=document.createElement('strong');title.textContent=d.applications.some(a=>a.status==='waitlist')?christmasT("접수 완료 · 대기 일정 포함","Registration received · includes waitlisted sessions"):christmasT("접수 완료","Registration received");const note=document.createElement('p');note.textContent=christmasT("아래 접수번호를 안전하게 보관해 주세요. 로그인 후 신청내역 연결에 사용합니다.","Keep the receipt code below in a safe place. Use it to link your registration after signing in.");const code=document.createElement('code');code.textContent=d.receipt;const copy=document.createElement('button');copy.type='button';copy.className='button secondary';copy.textContent=christmasT("접수번호 복사","Copy receipt code");copy.onclick=async()=>{try{await navigator.clipboard.writeText(d.receipt);copy.textContent=christmasT("복사됨","Copied")}catch{copy.textContent=christmasT("접수번호를 직접 복사해 주세요","Please copy the receipt code manually.")}};out.append(title,note,code,copy);f.reset();button.hidden=true;
  }catch(err){out.textContent=err.message;}finally{button.disabled=false;}
 });
 if(claim)claim.addEventListener('submit',async e=>{e.preventDefault();const bearer=token();if(!bearer){sync();return}if(!claim.reportValidity())return;const status=claim.querySelector('[data-claim-status]'),button=claim.querySelector('button');button.disabled=true;status.textContent=christmasT("연결 중입니다.","Linking…");try{await send('claim',{receipt:claim.elements.receipt.value.trim()},bearer);if(token()!==bearer)return;claim.reset();status.textContent=christmasT("내 신청내역 연결 완료","Your registration has been linked.");window.dispatchEvent(new Event('ekodi:mission-auth-changed'));}catch(err){status.textContent=err.message;}finally{button.disabled=false}});
 window.addEventListener('ekodi:mission-auth-changed',sync);window.addEventListener('ekodi:auth-logout',sync);sync();
})();

// Shared greetings: plain DOM text, explicit public consent, no stored PII or fake cards.
(()=>{
 const root=document.querySelector('[data-christmas-messages]');if(!root)return;
 const form=root.querySelector('[data-message-form]'),list=root.querySelector('[data-message-list]'),status=root.querySelector('[data-message-status]'),admin=root.querySelector('[data-message-admin]'),queue=root.querySelector('[data-message-queue]'),button=form.querySelector('[type=submit]');
 const url='/mission/board/api/christmas-2026/messages',t=christmasT,token=()=>window.EKODIMissionAuth?.getToken?.()||'';
 let generation=0;
 async function request(path='',payload=null,bearer=''){
  const headers={};if(payload)headers['content-type']='application/json';if(bearer)headers.authorization='Bearer '+bearer;
  const r=await fetch(url+path,{method:payload?'POST':'GET',headers,...(payload?{body:JSON.stringify(payload)}:{}),cache:'no-store'});const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.ok)throw Error(d.error==='submission_limit'?t('잠시 후 다시 작성해 주세요.','Please try again later.'):d.error==='invalid_message'?t('메시지, 공개 동의, 개인정보 포함 여부를 확인하세요.','Check your message, consent, and private information.'):t('게시판을 이용할 수 없습니다. 잠시 후 확인해 주세요.','The message board is unavailable. Please try again later.'));
  return d;
 }
 function card(item){
  const article=document.createElement('article'),name=document.createElement('strong'),message=document.createElement('p'),time=document.createElement('time');
  article.className='christmas-message-card';name.textContent=item.nickname||t('성탄의 이웃','Christmas neighbor');message.textContent=item.message;time.dateTime=item.createdAt;const date=new Date(item.createdAt);time.textContent=Number.isFinite(date.getTime())?new Intl.DateTimeFormat(document.documentElement.lang==='en'?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric'}).format(date):'';
  article.append(name,message,time);return article;
 }
 async function load(){
  try{const data=await request();list.replaceChildren();if(!data.items?.length){const p=document.createElement('p');p.className='christmas-message-empty';p.textContent=t('첫 번째 성탄 메시지를 남겨주세요.','Be the first to leave a Christmas greeting.');list.append(p)}else for(const item of data.items)list.append(card(item));button.disabled=false}
  catch(e){list.textContent=e.message;button.disabled=true}
 }
 form.addEventListener('submit',async e=>{e.preventDefault();if(!form.reportValidity())return;button.disabled=true;status.textContent=t('등록 중…','Sending…');try{await request('',{nickname:form.elements.nickname.value,message:form.elements.message.value,website:form.elements.website.value,publicConsent:form.elements.publicConsent.checked});form.reset();status.textContent=t('메시지가 접수되었습니다. 관리자 확인 후 함께 공개됩니다.','Your greeting was received and will be shared after moderation.');}catch(err){status.textContent=err.message}finally{button.disabled=false}});
 async function moderation(){
  const id=++generation,bearer=token();admin.hidden=true;queue.replaceChildren();if(!bearer)return;
  try{const d=await request('/moderate',null,bearer);if(id!==generation||token()!==bearer)return;
   for(const item of d.items||[]){const el=card(item);for(const action of item.status==='pending'?['publish','hide']:['hide']){const b=document.createElement('button');b.type='button';b.className='button secondary';b.textContent=action==='publish'?t('공개','Publish'):t('숨김','Hide');b.onclick=async()=>{if(token()!==bearer)return;b.disabled=true;try{await request('/moderate',{id:item.id,action},bearer);await load();await moderation()}catch(e){status.textContent=e.message;b.disabled=false}};el.append(b)}queue.append(el)}
   admin.hidden=false;
  }catch{/* No authorized moderation access: keep panel hidden. */}
 }
 window.addEventListener('ekodi:mission-auth-changed',moderation);window.addEventListener('ekodi:auth-logout',moderation);void load();void moderation();
})();
