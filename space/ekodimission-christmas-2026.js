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
 panels.forEach(p=>{p.setAttribute('role','tabpanel');if(tabs.some(t=>t.dataset.christmasTab===p.id))p.setAttribute('aria-labelledby','christmas-tab-'+p.id);else if(!p.getAttribute('aria-label'))p.setAttribute('aria-label',p.querySelector('h2')?.textContent||p.id);p.tabIndex=0;});
 function show(id,focus=false){
  // A panel without its own tab (e.g. #apply, opened from the hero buttons) shows with no tab selected.
  const loose=!tabs.some(t=>t.dataset.christmasTab===id)&&panels.some(p=>p.id===id);
  const selected=loose?null:(tabs.find(t=>t.dataset.christmasTab===id)||tabs[0]);
  const target=loose?id:selected.dataset.christmasTab;
  tabs.forEach(t=>{const active=t===selected;t.setAttribute('aria-selected',String(active));t.tabIndex=active||(!selected&&t===tabs[0])?0:-1;});
  panels.forEach(p=>{p.hidden=p.id!==target;});
  if(focus&&selected)selected.focus();
  if(!selected)return;
  if(nav.scrollWidth>nav.clientWidth){const l=selected.offsetLeft-nav.offsetLeft,r=l+selected.offsetWidth;if(l<nav.scrollLeft)nav.scrollLeft=l-8;else if(r>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=r-nav.clientWidth+8;}
 }
 // Sticky tab bar: sit just below a sticky/fixed site header, and keep the active tab visible.
 function stickyTop(){let h=0;document.querySelectorAll('header').forEach(x=>{const st=getComputedStyle(x);if((st.position==='sticky'||st.position==='fixed')&&x.getBoundingClientRect().top<=1&&!nav.contains(x))h=Math.max(h,x.getBoundingClientRect().bottom);});root.style.setProperty('--christmas-tabs-top',Math.max(0,Math.round(h))+'px');return h;}
 stickyTop();addEventListener('resize',stickyTop);addEventListener('scroll',()=>{if(!stickyTop.q){stickyTop.q=requestAnimationFrame(()=>{stickyTop.q=0;stickyTop();});}},{passive:true});
 function reveal(){const p=panels.find(x=>!x.hidden);if(!p)return;const top=stickyTop()+nav.getBoundingClientRect().height+8;const y=p.getBoundingClientRect().top;if(y<top||y>innerHeight*0.6)scrollTo({top:Math.max(0,scrollY+y-top),behavior:'auto'});}
 // A link to something inside a panel (e.g. #order-worship) opens that panel (2026-12-20: 순서지 바로가기).
 function current(){const h=location.hash.slice(1);if(h){if(panels.some(p=>p.id===h))return h;const el=/^[a-z0-9-]{2,40}$/.test(h)&&document.getElementById(h);const owner=el&&el.closest('[data-christmas-panel]');return owner&&owner.id?owner.id:h;}const o=new URLSearchParams(location.search).get('open');return o&&/^[a-z-]{2,30}$/.test(o)?o:'';}
 function select(id,focus=false){show(id,focus);if(current()!==id)history.pushState(null,'','#'+id);}
 root.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const id=a.getAttribute('href').slice(1);if(!panels.some(p=>p.id===id))return;e.preventDefault();select(id);reveal();});
 nav.addEventListener('keydown',e=>{const vis=tabs.filter(t=>!t.hidden),i=vis.indexOf(e.target);if(i<0)return;let next;if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(i+1)%vis.length;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(i+vis.length-1)%vis.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=vis.length-1;else if(e.key===' '||e.key==='Enter')next=i;else return;e.preventDefault();select(vis[next].dataset.christmasTab,true);});
 const toInner=()=>{const h=location.hash.slice(1);if(!h||panels.some(p=>p.id===h))return;const el=/^[a-z0-9-]{2,40}$/.test(h)&&document.getElementById(h);if(el&&el.closest('[data-christmas-panel]'))requestAnimationFrame(()=>el.scrollIntoView({block:'start'}));};
 window.addEventListener('hashchange',()=>{show(current());toInner();});window.addEventListener('popstate',()=>show(current()));
 // 2026-12-25 (KST): open the live broadcast tab first unless a link asks for another panel.
 const liveDay=(()=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date())==='2026-12-25'}catch{return false}})();
 show(current()||(liveDay&&panels.some(p=>p.id==='live')?'live':''));toInner();
})();

(()=>{
  const form=document.querySelector('[data-christmas-form]');if(!form)return;
  const status=document.querySelector('[data-christmas-status]'),mine=document.querySelector('[data-christmas-my]');
  const login=document.querySelector('[data-christmas-login]'),submit=form.querySelector('[type=submit]'),cancel=form.querySelector('[data-christmas-cancel]');
  const endpoint='/mission/api/christmas/2026/applications';
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  const labels={applied:christmasT("접수","Received"),waitlist:christmasT("대기","Waitlisted"),confirmed:christmasT("확정","Confirmed"),attended:christmasT("참석","Attended"),cancelled:christmasT("취소","Cancelled"),no_show:christmasT("불참","Absent")};
  const errors={CHRISTMAS_AUTH_REQUIRED:christmasT("로그인을 확인해 주세요.","Please check your EKODI sign-in."),APPLICATION_CLOSED:christmasT("신청 또는 변경이 마감된 회차입니다.","Registration or changes are closed for this session."),CHRISTMAS_CAPACITY_EXCEEDED:christmasT("잔여 인원이 부족합니다. 기존 신청은 유지됩니다.","There are not enough places. Your existing registration has been kept."),CONTACT_REQUIRED:christmasT("에코디 내 정보에 연락처를 등록해 주세요.","Please add contact information to your EKODI account.")};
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
    const contactBox=form.querySelector('[data-member-contact]'),contactValue=String(form.elements.contact?.value||'').trim();
    // CHRISTMAS-MEMBER-CONTACT-001: 계정에 연락처가 없을 때만 회원 양식 안에서 연락처 한 칸을 받는다.
    if(!isCancel&&contactBox&&!contactBox.hidden&&!/^(\+?[0-9][0-9 -]{7,18}[0-9]|[^@\s]+@[^@\s]+\.[^@\s]+)$/.test(contactValue)){status.textContent=christmasT("연락처(휴대폰 번호 또는 이메일)를 입력해 주세요.","Enter a phone number or email.");form.elements.contact?.focus();return;}
    const payload={keys,partySize:Number(form.elements.partySize.value),role:form.elements.role.value,note:form.elements.note.value,consent:form.elements.consent.checked,cancel:isCancel};if(contactValue)payload.contact=contactValue;
    busy=true;controls();status.textContent=christmasT("처리 중입니다.","Processing…");
    try{const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+bearer},body:JSON.stringify(payload)});const d=await r.json();if(token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications)){if(d.error==='CONTACT_REQUIRED'){const box=form.querySelector('[data-member-contact]');if(box){box.hidden=false;form.elements.contact.required=true;form.elements.contact.focus();throw Error(christmasT("에코디 계정에 연락처가 없습니다. 연락처 한 칸만 입력하고 다시 신청해 주세요.","Your EKODI account has no contact. Enter one and submit again."));}document.dispatchEvent(new CustomEvent('ekodi:christmas-contact-fallback',{detail:{kind:'event'}}));}throw Error(errors[d.error]||christmasT("저장을 확인하지 못했습니다.","Could not verify that your changes were saved."));}const box=form.querySelector('[data-member-contact]');if(box&&!isCancel){box.hidden=true;form.elements.contact.required=false;form.elements.contact.value='';}await read();status.textContent=isCancel?christmasT("선택 회차 취소 처리 결과를 확인해 주세요.","Please check the cancellation result."):christmasT("저장 결과를 내 신청 현황에서 확인해 주세요. 대기는 참가 확정이 아닙니다.","Check My Registrations for the result. A waitlist entry is not a confirmed place.");}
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
    if(!bearer){status.textContent=document.querySelector('[data-christmas-guest="cooperation"]')?christmasT("협력 문의의 변경·취소는 로그인 후 가능합니다.","Sign in to update or cancel a partnership inquiry."):christmasT("신청·내 현황 탭의 로그인 후 문의할 수 있습니다.","Sign in under Register & My Status to submit an inquiry.");return;}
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
    try{const r=await fetch(endpoint,{method:'POST',headers:{authorization:'Bearer '+bearer,'content-type':'application/json'},body:JSON.stringify({keys:[key],partySize:1,role:'support',note:isCancel?'':'기관·단체: '+org+'\n협력 내용: '+details,consent:form.elements.consent.checked,cancel:isCancel})});const d=await r.json().catch(()=>({}));
      if(token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications)){if(d.error==='CONTACT_REQUIRED'){document.dispatchEvent(new CustomEvent('ekodi:christmas-contact-fallback',{detail:{kind:'cooperation',organization:form.elements.organization.value,details:form.elements.details.value}}));throw Error(christmasT("에코디 계정에 연락처가 없어 아래 문의 양식에 연락처를 입력해 접수해 주세요.","Your EKODI account has no contact details. Please enter them in the inquiry form below."));}throw Error(({CHRISTMAS_AUTH_REQUIRED:christmasT("로그인을 다시 확인해 주세요.","Please sign in to EKODI again."),APPLICATION_CLOSED:christmasT("협력 문의 접수가 마감되었습니다.","Partnership inquiries are closed."),privacy_consent_required:christmasT("정보 이용 동의에 체크해 주세요.","Please check the consent box."),invalid_cooperation:christmasT("기관·단체명과 협력 희망 내용을 확인해 주세요.","Check the organization name and details."),origin_not_allowed:christmasT("앱 안 브라우저에서는 접수가 막힐 수 있습니다. 크롬 등 기본 브라우저로 열어 다시 시도해 주세요.","In-app browsers may block this. Please open the page in your default browser.")})[d.error]||christmasT("협력 문의를 저장하지 못했습니다. 잠시 후 다시 시도하거나 010-3501-8542로 연락해 주세요.","Could not save the partnership inquiry. Please try again or call 010-3501-8542."));}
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
 function sync(){const signed=Boolean(token());guests.forEach(f=>f.hidden=signed&&f.dataset.christmasFallback!=='1');const note=root.querySelector('[data-guest-signed]'),ev=guests.find(g=>g.dataset.christmasGuest==='event');if(note)note.hidden=!(signed&&ev&&ev.hidden);const cbox=root.querySelector('[data-christmas-claim-box]');if(cbox)cbox.hidden=!signed;if(member)member.hidden=!signed;if(partner)partner.hidden=!signed;if(claim)claim.hidden=!signed;const login=root.querySelector('[data-christmas-login]');if(login)login.hidden=signed;}
 async function send(path,payload,bearer=''){const headers={'content-type':'application/json'};if(bearer)headers.authorization='Bearer '+bearer;const r=await fetch('/mission/api/christmas/2026/'+path,{method:'POST',headers,body:JSON.stringify(payload),cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true)throw Error(messages[d.error]||christmasT("처리 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.","Could not verify the result. Please try checking again later."));return d;}
 document.addEventListener('ekodi:christmas-contact-fallback',e=>{const kind=e.detail?.kind==='cooperation'?'cooperation':'event';const f=guests.find(g=>g.dataset.christmasGuest===kind);if(!f)return;f.dataset.christmasFallback='1';f.hidden=false;if(kind==='event')window.EKODIChristmasApplyMode?.('guest');sync();const el=f.elements;if(kind==='cooperation'){if(el.organization&&!el.organization.value)el.organization.value=e.detail.organization||'';if(el.details&&!el.details.value)el.details.value=e.detail.details||'';}const out=f.querySelector('[data-guest-result]');if(out)out.textContent=christmasT("계정에 연락처가 없어 이 양식으로 접수합니다. 이름·이메일(또는 전화)을 입력해 주세요.","Your account has no contact details, so please submit with this form.");f.scrollIntoView({block:'start',behavior:'smooth'});(el.guestName||el.email)?.focus?.({preventScroll:true});});
 for(const f of guests)f.addEventListener('submit',async e=>{e.preventDefault();if(token()&&f.dataset.christmasFallback!=='1'){sync();return}if(!f.reportValidity())return;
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



// Christmas outreach: one current image, at most one image request at a time.
// A visible-tab/viewport guard and reduced-motion preference preserve reader agency.
(()=>{
 const gallery=document.querySelector('[data-christmas-invitation-gallery]');if(!gallery)return;
 const img=gallery.querySelector('[data-invitation-image]'),link=gallery.querySelector('[data-invitation-open]'),controls=gallery.querySelector('[data-invitation-controls]'),position=gallery.querySelector('[data-invitation-position]'),prev=gallery.querySelector('[data-invitation-prev]'),next=gallery.querySelector('[data-invitation-next]'),toggle=gallery.querySelector('[data-invitation-toggle]');
 const count=Number(gallery.dataset.count),panel=gallery.closest('[data-christmas-panel]');
 if(!img||!link||!controls||!position||!prev||!next||!toggle||count!==500)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let index=1,paused=reduced.matches,inView=false,hover=false,focus=false,busy=false,timer=null;
 const refs=JSON.parse(gallery.dataset.refs||'[]');
 const url=i=>'/mission/assets/christmas-2026-invitations/'+String(i).padStart(3,'0')+'.svg';
 function clear(){if(timer!==null)clearTimeout(timer);timer=null;}
 function allowed(){return !paused&&!document.hidden&&inView&&!hover&&!focus&&!panel?.hidden&&!busy;}
 function schedule(){clear();if(allowed())timer=setTimeout(()=>step(1,false),10000);}
 function label(){toggle.textContent=paused?christmasT('재생','Play'):christmasT('일시정지','Pause');toggle.setAttribute('aria-label',paused?christmasT('자동 전환 재생','Play slideshow'):christmasT('자동 전환 일시정지','Pause slideshow'));toggle.setAttribute('aria-pressed',String(paused));}
 function step(delta,manual){
  clear();if(busy||(!manual&&!allowed())){schedule();return;}
  const target=((index-1+delta+count)%count)+1;busy=true;
  const image=new Image();let finished=false;const timeout=setTimeout(()=>finish(false),12000);
  function finish(ok){
   if(finished)return;finished=true;clearTimeout(timeout);busy=false;
   if(ok){index=target;img.src=image.src;link.href=url(index);position.textContent=index+' / '+count;
    img.alt=christmasT('성탄 초대장 ','Christmas invitation ')+index+' / '+count+(refs[index-1]?' · '+refs[index-1]:'');
    if(!reduced.matches&&typeof img.animate==='function')img.animate([{opacity:.35},{opacity:1}],{duration:500,easing:'ease-out'});
   }
   schedule();
  }
  image.onload=()=>finish(true);image.onerror=()=>finish(false);image.src=url(target);
 }
 controls.hidden=false;label();
 prev.addEventListener('click',()=>step(-1,true));next.addEventListener('click',()=>step(1,true));
 toggle.addEventListener('click',()=>{paused=!paused;label();schedule();});
 gallery.addEventListener('mouseenter',()=>{hover=true;clear();});gallery.addEventListener('mouseleave',()=>{hover=false;schedule();});
 gallery.addEventListener('focusin',()=>{focus=true;clear();});gallery.addEventListener('focusout',e=>{if(!gallery.contains(e.relatedTarget)){focus=false;schedule();}});
 document.addEventListener('visibilitychange',schedule);
 if(typeof reduced.addEventListener==='function')reduced.addEventListener('change',()=>{if(reduced.matches)paused=true;label();schedule();});
 if(typeof IntersectionObserver==='function')new IntersectionObserver(entries=>{inView=entries.some(e=>e.isIntersecting);schedule();},{threshold:.1}).observe(gallery);else{inView=true;schedule();}
 if(panel)new MutationObserver(schedule).observe(panel,{attributes:true,attributeFilter:['hidden']});
})();
// Super-admin print shortcut: shown only after the central server confirms is_platform_admin().
// The print workspace re-verifies the same server permission and RLS on every action.
(()=>{
 const box=document.querySelector('[data-christmas-print-admin]');if(!box)return;
 const API='https://renzehysxirjilvdxacv.supabase.co',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
 let seq=0;
 async function check(){
  const n=++seq,token=window.EKODIMissionAuth?.getToken?.()||'';box.hidden=true;if(!token)return;
  try{const r=await fetch(API+'/rest/v1/rpc/is_platform_admin',{method:'POST',headers:{apikey:KEY,authorization:'Bearer '+token,'content-type':'application/json'},body:'{}',cache:'no-store',credentials:'omit'});
   const ok=r.ok&&(await r.json())===true;if(n!==seq||(window.EKODIMissionAuth?.getToken?.()||'')!==token)return;box.hidden=!ok;document.querySelectorAll('[data-christmas-order-admin]').forEach(x=>x.hidden=!ok);}catch{box.hidden=true;}
 }
 window.addEventListener('storage',e=>{if(!e.key||e.key==='sb-renzehysxirjilvdxacv-auth-token')check();});
 window.addEventListener('ekodi:auth-changed',check);
 setTimeout(check,400);check();
})();

// Order-of-service sheets: print only the chosen sheet, and open the shared EKODI live viewer on demand.
(()=>{const root=document.querySelector('.christmas-order-sheets');if(!root)return;
 root.addEventListener('click',e=>{const p=e.target.closest('[data-christmas-print]');if(p){const id=p.dataset.christmasPrint;document.documentElement.dataset.christmasPrint=id;
  // Phones re-render the preview whenever paper or copies change, so keep the choice (print-only CSS) until the page is touched again.
  const done=()=>{delete document.documentElement.dataset.christmasPrint;for(const t of ['pointerdown','keydown'])removeEventListener(t,done,true);};
  window.print();setTimeout(()=>{for(const t of ['pointerdown','keydown'])addEventListener(t,done,true);},300);return;}
  const l=e.target.closest('[data-christmas-live-open]');if(!l)return;
  // One full-screen window holds the whole viewer; closing it removes the frame so sound stops too.
  let box=root.querySelector('.christmas-live-dialog');
  if(!box){box=document.createElement('dialog');box.className='christmas-live-dialog';box.setAttribute('aria-label','에코디 라이브 방송');
   const bar=document.createElement('div'),name=document.createElement('strong'),x=document.createElement('button');bar.className='christmas-live-dialog-bar';name.textContent='에코디 라이브 방송';x.type='button';x.textContent='닫기';x.addEventListener('click',()=>box.close());bar.append(name,x);
   box.append(bar);box.addEventListener('close',()=>{box.querySelector('iframe')?.remove();document.documentElement.classList.remove('christmas-live-open');});root.append(box);}
  if(!box.querySelector('iframe')){const f=document.createElement('iframe');f.src=l.dataset.christmasLiveOpen;f.title='에코디 라이브 방송';f.allow='autoplay; fullscreen; picture-in-picture; camera; microphone';f.allowFullscreen=true;box.append(f);}
  document.documentElement.classList.add('christmas-live-open');box.showModal();});
})();

// Photo step tabs: each step shows only its own photos. Without JS every step stays visible.
(()=>{const box=document.querySelector('[data-christmas-photo-steps]');if(!box)return;
 const tabs=[...box.querySelectorAll('[data-photo-step]')],panels=[...box.querySelectorAll('[data-photo-panel]')];
 const show=(key,focus)=>{tabs.forEach(b=>{const on=b.dataset.photoStep===key;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;if(on&&focus)b.focus();});panels.forEach(p=>{p.hidden=p.dataset.photoPanel!==key;if(p.hidden)p.querySelectorAll('video').forEach(v=>{try{v.pause();}catch{}});});};
 box.classList.add('is-tabbed');show(tabs[0]?.dataset.photoStep);
 tabs.forEach((b,i)=>{b.addEventListener('click',()=>show(b.dataset.photoStep));b.addEventListener('keydown',e=>{const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(!d)return;e.preventDefault();show(tabs[(i+d+tabs.length)%tabs.length].dataset.photoStep,true);});});
})();

// Live broadcast tab: share the public viewer link (native share sheet or clipboard). EKODI never sends it for the user.
(()=>{const btn=document.querySelector('[data-christmas-live-share]');if(!btn)return;const status=document.querySelector('[data-christmas-live-share-status]');
 btn.addEventListener('click',async()=>{const url=location.origin+'/live/church/?mode=viewer',title=christmasT('2026 성탄축하예배 및 행사 라이브 방송','2026 Christmas worship & events — live');
  try{if(navigator.share){await navigator.share({title,url});return;}await navigator.clipboard.writeText(url);if(status)status.textContent=christmasT('방송 링크를 복사했습니다: ','Link copied: ')+url;}
  catch(e){if(e&&e.name==='AbortError')return;if(status)status.textContent=url;}});
})();

// CHRISTMAS-APPLY-TABS-001 (2026-12-20 소유자 지시): 「회원으로 신청하기」·「비회원으로 신청하기」 두 버튼을 나란히 두고 누른 쪽만 연다.
(()=>{
 const bar=document.querySelector('[data-apply-switch]');if(!bar)return;
 const buttons=[...bar.querySelectorAll('[data-apply-mode]')],panes=[...document.querySelectorAll('[data-apply-pane]')],hint=document.querySelector('[data-apply-hint]');
 function open(mode,focus=false){if(!buttons.some(b=>b.dataset.applyMode===mode))return;buttons.forEach(b=>{const on=b.dataset.applyMode===mode;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;if(on&&focus)b.focus();});panes.forEach(p=>{p.hidden=p.dataset.applyPane!==mode;});if(hint)hint.hidden=true;}
 window.EKODIChristmasApplyMode=open;
 // CHRISTMAS-APPLY-DEFAULT-001 (2026-12-20 소유자 지시): 에코디 로그인 상태면 「회원으로 신청하기」, 아니면 「비회원으로 신청하기」를 바로 연다.
 // 사용자가 직접 탭을 고르면 그 선택을 유지한다.
 let chosen=false;const signed=()=>Boolean(window.EKODIMissionAuth?.getToken?.());
 const auto=()=>{if(!chosen)open(signed()?'member':'guest');};
 auto();window.addEventListener('ekodi:auth-changed',auto);window.addEventListener('ekodi:auth-state',auto);document.addEventListener('ekodi:auth-state',auto);document.addEventListener('ekodi:auth-changed',auto);window.addEventListener('pageshow',auto);
 for(const ms of [300,1200,3000])setTimeout(auto,ms);
 bar.addEventListener('click',e=>{const b=e.target.closest('[data-apply-mode]');if(b){chosen=true;open(b.dataset.applyMode);}});
 bar.addEventListener('keydown',e=>{const i=buttons.indexOf(e.target);if(i<0)return;let n;if(e.key==='ArrowRight')n=(i+1)%buttons.length;else if(e.key==='ArrowLeft')n=(i+buttons.length-1)%buttons.length;else return;e.preventDefault();chosen=true;open(buttons[n].dataset.applyMode,true);});
 buttons.forEach(b=>{b.tabIndex=b===buttons[0]?0:-1;});
})();

// 성탄메시지 tab: shown only after the server confirms the super admin and returns the private original.
(()=>{
 const tab=document.querySelector('[data-christmas-message-tab]'),panel=document.getElementById('christmas-message');if(!tab||!panel)return;
 const body=panel.querySelector('[data-christmas-message-body]'),status=panel.querySelector('[data-christmas-message-status]'),actions=panel.querySelector('[data-christmas-message-actions]'),doc=panel.querySelector('[data-christmas-message-doc]'),sizer=panel.querySelector('[data-christmas-message-size]');
 const KNOWN='ekodi-christmas-message-admin',SIZE='ekodi-christmas-message-size';
 const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k)||'';if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch{}return '';};
 const locked=status.textContent,token=()=>window.EKODIMissionAuth?.getToken?.()||'';let seq=0,last=0,shown='',asked=false,flight='';
 function resize(px){const v=Math.min(48,Math.max(14,Number(px)||18));body.style.setProperty('--message-size',v+'px');sizer.querySelector('output').textContent=String(v);sizer.querySelector('[data-size="-2"]').disabled=v<=14;sizer.querySelector('[data-size="2"]').disabled=v>=48;return v;}
 let size=resize(store(SIZE));
 sizer.addEventListener('click',e=>{const b=e.target.closest('[data-size]');if(!b)return;const step=Number(b.dataset.size);size=resize(step?size+step:18);store(SIZE,String(size));});
 const busy=on=>{panel.toggleAttribute('data-loading',on);panel.setAttribute('aria-busy',String(on));};
 function lock(text){busy(false);sizer.hidden=true;tab.hidden=true;body.hidden=true;actions.hidden=true;body.replaceChildren();doc.removeAttribute('href');shown='';status.textContent=text||locked;}
 function paint(blocks){body.replaceChildren();let list=null;for(const b of blocks){if(b.k==='li'){if(!list){list=document.createElement('ul');body.append(list);}const li=document.createElement('li');li.textContent=b.t;list.append(li);continue;}list=null;const e=document.createElement(b.k==='title'?'h3':b.k==='h'?'h4':'p');if(b.k==='point')e.className='point';e.textContent=b.t;body.append(e);}}
 async function load(){
  const bearer=token();if(bearer&&flight===bearer)return;const n=++seq;flight=bearer;last=Date.now();if(!bearer){lock();return;}asked=true;if(shown&&shown!==bearer)lock();
  // 불러오는 동안 준비중 안내. 이 기기에서 최고관리자로 확인된 적이 있으면 탭도 바로 보인다(내용은 서버 확인 뒤에만).
  if(!shown&&store(KNOWN))tab.hidden=false;busy(true);status.textContent=shown?christmasT('원본의 최신 내용을 확인하고 있습니다…','Checking the original for changes…'):christmasT('성탄메시지를 준비중입니다. 잠시만 기다려 주세요…','Preparing the Christmas message. One moment…');
  try{const r=await fetch('/mission/api/christmas/2026/message',{headers:{authorization:'Bearer '+bearer},cache:'no-store'});const d=await r.json().catch(()=>null);
   if(n!==seq)return;if(token()!==bearer){lock();return;}
   if(r.status===401||r.status===403){store(KNOWN,null);lock();return;}
   busy(false);if(!r.ok||d?.ok!==true||!Array.isArray(d.blocks)){if(d?.error==='original_unavailable')tab.hidden=false;status.textContent=christmasT('원본 문서를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.','Could not load the original. Please try again shortly.')+(d?.code?' ('+d.code+')':'');return;}
   paint(d.blocks);if(d.docUrl)doc.href=d.docUrl;shown=bearer;tab.hidden=false;body.hidden=false;actions.hidden=false;sizer.hidden=false;store(KNOWN,'1');
   const when=new Date(d.modifiedTime);status.textContent=christmasT('최고관리자 전용 · 구글 원본과 연동','Super admin only · linked to the Google original')+(Number.isFinite(when.getTime())?christmasT(' · 원본 수정 ',' · edited ')+new Intl.DateTimeFormat(christmasT('ko-KR','en-GB'),{timeZone:'Asia/Seoul',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(when):'');
  }catch{if(n!==seq)return;busy(false);if(shown)status.textContent=christmasT('최신 내용을 확인하지 못해 앞서 불러온 내용을 보여 드립니다.','Could not refresh; showing the text loaded earlier.');else lock(christmasT('연결을 확인하지 못했습니다. 잠시 후 다시 열어 주세요.','Could not connect. Please try again shortly.'));}
  finally{if(n===seq)flight='';}
 }
 panel.querySelector('[data-christmas-message-reload]').addEventListener('click',()=>{void load()});
 panel.querySelector('[data-christmas-message-print]').addEventListener('click',()=>{const root=document.documentElement;root.dataset.christmasPrint='christmas-message';const done=()=>{delete root.dataset.christmasPrint;removeEventListener('afterprint',done);};addEventListener('afterprint',done);window.print();setTimeout(()=>{if(root.dataset.christmasPrint==='christmas-message'&&!matchMedia('print').matches)done();},1500);});
 // Coming back from editing the original refreshes the text.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&shown&&Date.now()-last>3000)void load();});
 window.addEventListener('storage',e=>{if(!e.key||e.key==='sb-renzehysxirjilvdxacv-auth-token')void load();});
 for(const e of ['ekodi:auth-changed','ekodi:mission-auth-changed'])window.addEventListener(e,()=>{void load()});
 window.addEventListener('ekodi:auth-logout',()=>{seq++;flight='';store(KNOWN,null);lock();});
 setTimeout(()=>{if(!asked)void load();},500);void load();
})();

// CHRISTMAS-SLIDESHOW-001: endless photo slideshow for the event screen. Runs only while its tab is open;
// a failed photo is skipped, the screen is kept awake, and photos added on the server join at the next round.
(()=>{
 const show=document.querySelector('[data-christmas-show]');if(!show)return;
 const $=k=>show.querySelector('[data-show-'+k+']'),panel=show.closest('[data-christmas-panel]');
 const layers=[...show.querySelectorAll('[data-show-photo]')],back=$('back'),stepText=$('step'),line=$('line'),position=$('position'),toggle=$('toggle'),speed=$('speed'),full=$('full');
 let photos=[];try{photos=JSON.parse(show.dataset.photos||'[]');}catch{}
 if(!photos.length||layers.length!==2)return;
 let index=0,front=0,paused=false,timer=0,idle=0,seq=0,started=false,lock=null,locking=false;
 const open=()=>!panel.hidden&&!document.hidden,playing=()=>open()&&!paused;
 function plan(){clearTimeout(timer);if(playing())timer=setTimeout(()=>go(1),Number(speed.value)*1000);}
 async function awake(){
  if(!playing()){const old=lock;lock=null;old?.release?.().catch(()=>{});return;}
  if(lock||locking||!navigator.wakeLock)return;locking=true;
  try{const got=await navigator.wakeLock.request('screen');lock=got;got.addEventListener('release',()=>{if(lock===got)lock=null;});}catch{}
  locking=false;if(lock&&!playing())void awake();
 }
 async function refresh(){
  try{const r=await fetch(location.pathname+location.search,{cache:'no-store',credentials:'omit'});if(!r.ok)return;
   const next=JSON.parse(new DOMParser().parseFromString(await r.text(),'text/html').querySelector('[data-christmas-show]')?.dataset.photos||'[]');
   if(Array.isArray(next)&&next.length&&next.every(p=>typeof p?.src==='string'&&p.src.startsWith('/mission/assets/'))){const now=photos[index]?.src;photos=next;index=Math.max(0,photos.findIndex(p=>p.src===now));position.textContent=(index+1)+' / '+photos.length;}
  }catch{}
 }
 function paint(i){
  const p=photos[i],old=layers[front],now=layers[1-front];
  now.src=p.src;now.alt=p.alt;now.removeAttribute('aria-hidden');now.classList.add('is-on');
  old.classList.remove('is-on');old.alt='';old.setAttribute('aria-hidden','true');
  front=1-front;index=i;back.src=p.src;stepText.textContent=p.step;line.textContent=p.line;position.textContent=(i+1)+' / '+photos.length;
 }
 function go(delta,tries=0){
  clearTimeout(timer);const n=++seq,target=(index+delta*(tries+1)%photos.length+photos.length)%photos.length,img=new Image();
  const done=ok=>{if(n!==seq)return;clearTimeout(wait);img.onload=img.onerror=null;
   if(ok){const wrapped=delta>0&&target<=index;paint(target);if(wrapped)void refresh();plan();}
   else if(tries+1<photos.length)go(delta,tries+1);else plan();};
  const wait=setTimeout(()=>done(false),12000);
  img.onload=()=>done(true);img.onerror=()=>done(false);img.src=photos[target].src;
 }
 function label(){toggle.textContent=paused?christmasT('재생','Play'):christmasT('일시정지','Pause');}
 function setPaused(v){paused=v;label();plan();void awake();}
 function sync(){if(open()&&!started){started=true;back.src=photos[index].src;}plan();void awake();}
 // Full screen; iPhone browsers without the API get the same view as a fixed layer.
 const isFull=()=>document.fullscreenElement===show||show.classList.contains('is-full');
 function wake(){show.classList.remove('is-idle');clearTimeout(idle);if(isFull())idle=setTimeout(()=>show.classList.add('is-idle'),3000);}
 function paintFull(){const on=isFull();show.classList.toggle('is-full',on);document.documentElement.classList.toggle('xmas-show-open',on);full.textContent=on?christmasT('전체화면 닫기','Exit full screen'):christmasT('전체화면','Full screen');wake();}
 async function toggleFull(){
  if(isFull()){show.classList.remove('is-full');if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});}
  else{try{if(!show.requestFullscreen)throw 0;await show.requestFullscreen();}catch{show.classList.add('is-full');}}
  paintFull();
 }
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)show.classList.remove('is-full');paintFull();});
 for(const e of ['pointermove','pointerdown','focusin'])show.addEventListener(e,wake);
 $('prev').addEventListener('click',()=>go(-1));$('next').addEventListener('click',()=>go(1));
 toggle.addEventListener('click',()=>setPaused(!paused));speed.addEventListener('change',plan);full.addEventListener('click',()=>{void toggleFull();});
 document.addEventListener('keydown',e=>{
  if(panel.hidden||e.altKey||e.ctrlKey||e.metaKey||!(isFull()||show.contains(e.target))||e.target.closest?.('select'))return;
  if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1);else if(e.key===' '&&!e.target.closest?.('button'))setPaused(!paused);
  else if(e.key==='Escape'&&show.classList.contains('is-full')&&!document.fullscreenElement){void toggleFull();}else return;
  e.preventDefault();wake();
 });
 document.addEventListener('visibilitychange',sync);new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['hidden']});
 $('controls').hidden=false;label();sync();
})();

// CHRISTMAS-VIDEOS-001: share a YouTube link from the videos tab (native share sheet, else copy).
(()=>{const panel=document.getElementById('videos');if(!panel)return;const status=panel.querySelector('[data-christmas-video-status]');
 panel.addEventListener('click',async e=>{const b=e.target.closest('[data-christmas-video-share]');if(!b)return;const url=b.dataset.christmasVideoShare;
  if(navigator.share){try{await navigator.share({title:b.dataset.shareTitle,url});return;}catch(err){if(err?.name==='AbortError')return;}}
  try{await navigator.clipboard.writeText(url);status.textContent=christmasT('링크를 복사했습니다: ','Link copied: ')+url;}catch{status.textContent=christmasT('이 링크를 복사해 주세요: ','Please copy this link: ')+url;}
 });
})();
