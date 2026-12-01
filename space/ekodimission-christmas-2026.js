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
    for(const a of rows){const item=document.createElement('p');const field=Array.from(form.querySelectorAll('[name=activity]')).find(e=>e.value===a.activity_key);item.textContent=(field?.parentElement?.textContent.trim()||a.activity_key)+' · '+(labels[a.status]||'확인 필요')+' · '+a.party_size+'명';mine.append(item);}
    if(!rows.length){const item=document.createElement('p');item.textContent='신청 내역이 없습니다.';mine.append(item);}
  }
  async function read(){const n=++seq,bearer=token();ready=false;mine.replaceChildren();controls();if(!bearer){status.textContent='로그인 후 신청할 수 있습니다.';return;}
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
    if(!bearer){status.textContent='신청·내 현황 탭의 에코디 통합 로그인 후 문의할 수 있습니다.';return;}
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
