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
  const labels={applied:'접수',waitlist:'대기',confirmed:'확정',attended:'참석',cancelled:'취소',no_show:'불참'};
  const errors={CHRISTMAS_AUTH_REQUIRED:'에코디 통합 로그인을 확인해 주세요.',APPLICATION_CLOSED:'신청 또는 변경이 마감된 회차입니다.',CHRISTMAS_CAPACITY_EXCEEDED:'잔여 인원이 부족합니다. 기존 신청은 유지됩니다.',CONTACT_REQUIRED:'에코디 내 정보에 연락처를 등록해 주세요.'};
  let busy=false,ready=false,seq=0;
  function controls(){submit.disabled=busy||!ready;cancel.disabled=busy||!ready;login.hidden=Boolean(token());}
  function paint(rows){mine.replaceChildren();const h=document.createElement('h3');h.textContent='내 신청 현황';mine.append(h);
    for(const a of rows){const item=document.createElement('p');const field=Array.from(form.querySelectorAll('[name=activity]')).find(e=>e.value===a.activity_key);item.textContent=(a.activity_key.includes('-outreach-')?'12월 '+a.activity_key.slice(4,6)+'일 '+(a.activity_key.endsWith('-am')?'오전':'오후'):(field?.parentElement?.textContent.trim()||a.activity_key))+' · '+(labels[a.status]||'확인 필요')+' · '+a.party_size+'명';mine.append(item);}
    if(!rows.length){const item=document.createElement('p');item.textContent='신청 내역이 없습니다.';mine.append(item);}
  }
  async function read(){const n=++seq,bearer=token();ready=false;mine.replaceChildren();controls();if(!bearer){status.textContent=document.querySelector('[data-christmas-guest="event"]')?'신청내역 확인·변경·취소는 로그인 후 가능합니다.':'로그인 후 신청할 수 있습니다.';return;}
    try{const r=await fetch(endpoint,{headers:{authorization:'Bearer '+bearer},cache:'no-store'});const d=await r.json();if(n!==seq||token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications))throw Error(errors[d.error]||'내 신청 내역을 확인하지 못했습니다.');ready=true;paint(d.applications);status.textContent='신청 가능한 일정을 선택해 주세요.';}
    catch(e){if(n===seq)status.textContent=e.message;}finally{if(n===seq)controls();}
  }
  async function save(isCancel){const bearer=token();if(busy||!ready||!bearer)return;const keys=Array.from(form.querySelectorAll('[name=activity]:checked'),x=>x.value);
    if(!keys.length){status.textContent='참여 회차를 선택해 주세요.';return;}
    if(!isCancel&&!form.reportValidity())return;
    const payload={keys,partySize:Number(form.elements.partySize.value),role:form.elements.role.value,note:form.elements.note.value,consent:form.elements.consent.checked,cancel:isCancel};
    busy=true;controls();status.textContent='처리 중입니다.';
    try{const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+bearer},body:JSON.stringify(payload)});const d=await r.json();if(token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications))throw Error(errors[d.error]||'저장을 확인하지 못했습니다.');await read();status.textContent=isCancel?'선택 회차 취소 처리 결과를 확인해 주세요.':'저장 결과를 내 신청 현황에서 확인해 주세요. 대기는 참가 확정이 아닙니다.';}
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
    if(!bearer){status.textContent=document.querySelector('[data-christmas-guest="cooperation"]')?'협력 문의의 변경·취소는 로그인 후 가능합니다.':'신청·내 현황 탭의 에코디 통합 로그인 후 문의할 수 있습니다.';return;}
    try{const r=await fetch(endpoint,{headers:{authorization:'Bearer '+bearer},cache:'no-store'});const d=await r.json();
      if(n!==sequence||token()!==bearer)return;if(!r.ok||!d.ok||!Array.isArray(d.applications))throw Error('협력 문의 상태를 확인하지 못했습니다.');
      const existing=d.applications.find(a=>a.activity_key===key);
      ready=true;status.textContent=existing&&existing.status!=='cancelled'?'협력 문의가 등록되어 있습니다. 새 내용 입력 시 변경됩니다.':'협력 문의를 작성해 주세요.';
    }catch(e){if(n===sequence)status.textContent=e.message;}finally{if(n===sequence)controls();}
  }
  async function save(isCancel){const bearer=token();if(!ready||busy||!bearer)return;
    if(!isCancel&&!form.reportValidity())return;
    const org=form.elements.organization.value.trim().replace(/[\r\n]+/g,' ');
    const details=form.elements.details.value.trim();
    if(!isCancel&&(!org||!details)){status.textContent='기관·단체명과 협력 희망 내용을 입력해 주세요.';return;}
    busy=true;controls();status.textContent='처리 중입니다.';
    try{const r=await fetch(endpoint,{method:'POST',headers:{authorization:'Bearer '+bearer,'content-type':'application/json'},body:JSON.stringify({keys:[key],partySize:1,role:'support',note:isCancel?'':'기관·단체: '+org+'\n협력 내용: '+details,consent:form.elements.consent.checked,cancel:isCancel})});const d=await r.json();
      if(token()!==bearer)return;if(!r.ok||d.ok!==true||!Array.isArray(d.applications))throw Error('협력 문의를 저장하지 못했습니다.');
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
 const messages={CLAIM_INVALID:'접수번호와 로그인 계정의 확인된 이메일을 확인해 주세요.',CLAIM_REVIEW_REQUIRED:'이미 같은 일정의 신청내역이 있습니다. 운영자에게 연결을 문의해 주세요.',GUEST_RATE_LIMIT:'오늘의 비로그인 신청 횟수를 초과했습니다. 로그인 후 관리하거나 운영자에게 문의해 주세요.',APPLICATION_CLOSED:'신청이 마감된 일정이 있습니다.',INVALID_FIELDS:'입력 항목과 개인정보 동의를 확인해 주세요.'};
 function sync(){const signed=Boolean(token());guests.forEach(f=>f.hidden=signed);if(member)member.hidden=!signed;if(partner)partner.hidden=!signed;if(claim)claim.hidden=!signed;const login=root.querySelector('[data-christmas-login]');if(login)login.hidden=signed;}
 async function send(path,payload,bearer=''){const headers={'content-type':'application/json'};if(bearer)headers.authorization='Bearer '+bearer;const r=await fetch('/mission/api/christmas/2026/'+path,{method:'POST',headers,body:JSON.stringify(payload),cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true)throw Error(messages[d.error]||'처리 결과를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.');return d;}
 for(const f of guests)f.addEventListener('submit',async e=>{e.preventDefault();if(token()){sync();return}if(!f.reportValidity())return;
  const el=f.elements,cooperation=f.dataset.christmasGuest==='cooperation',out=f.querySelector('[data-guest-result]'),button=f.querySelector('[type=submit]');
  const keys=cooperation?['261225-christmas-cooperation']:[...f.querySelectorAll('[name=activity]:checked')].map(x=>x.value);
  if(!keys.length){out.textContent='참여할 일정을 선택해 주세요.';return}
  const payload={keys,name:el.guestName.value,email:el.email.value,phone:el.phone.value,partySize:cooperation?1:Number(el.partySize.value),role:cooperation?'support':el.role.value,note:cooperation?'기관·단체: '+el.organization.value.trim().replace(/[\r\n]+/g,' ')+'\n협력 내용: '+el.details.value.trim():el.note.value,consent:el.consent.checked,website:el.website.value};
  button.disabled=true;out.textContent='접수 중입니다.';
  try{const d=await send('guest',payload);out.replaceChildren();const title=document.createElement('strong');title.textContent=d.applications.some(a=>a.status==='waitlist')?'접수 완료 · 대기 일정 포함':'접수 완료';const note=document.createElement('p');note.textContent='아래 접수번호를 안전하게 보관해 주세요. 로그인 후 신청내역 연결에 사용합니다.';const code=document.createElement('code');code.textContent=d.receipt;const copy=document.createElement('button');copy.type='button';copy.className='button secondary';copy.textContent='접수번호 복사';copy.onclick=async()=>{try{await navigator.clipboard.writeText(d.receipt);copy.textContent='복사됨'}catch{copy.textContent='접수번호를 직접 복사해 주세요'}};out.append(title,note,code,copy);f.reset();button.hidden=true;
  }catch(err){out.textContent=err.message;}finally{button.disabled=false;}
 });
 if(claim)claim.addEventListener('submit',async e=>{e.preventDefault();const bearer=token();if(!bearer){sync();return}if(!claim.reportValidity())return;const status=claim.querySelector('[data-claim-status]'),button=claim.querySelector('button');button.disabled=true;status.textContent='연결 중입니다.';try{await send('claim',{receipt:claim.elements.receipt.value.trim()},bearer);if(token()!==bearer)return;claim.reset();status.textContent='내 신청내역 연결 완료';window.dispatchEvent(new Event('ekodi:mission-auth-changed'));}catch(err){status.textContent=err.message;}finally{button.disabled=false}});
 window.addEventListener('ekodi:mission-auth-changed',sync);window.addEventListener('ekodi:auth-logout',sync);sync();
})();
