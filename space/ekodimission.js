(()=>{
  // 2026-12-27 소유자 지시: 날짜가 지난 행사는 신청 안내가 아니라 「지난 행사」로 보인다(한국 날짜 기준).
  function markPastEvents(today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date())){
    document.querySelectorAll('[data-event-item]').forEach(item=>{
      const time=item.querySelector('[data-event-date]'),last=time?.dataset.eventEnd||time?.dataset.eventDate||'';
      if(!last||last>=today)return;
      item.classList.remove('featured');
      const status=item.querySelector('.mission-status');
      if(status){status.className='mission-status completed';status.textContent='지난 행사';}
      item.querySelectorAll('.mission-activity-detail-button').forEach(link=>{
        if(!/신청/.test(link.textContent))return;
        const arrow=document.createElement('span');arrow.setAttribute('aria-hidden','true');arrow.textContent='→';
        link.replaceChildren('자세히 보기 ',arrow);link.href=link.getAttribute('href').split('#')[0];
      });
    });
    document.querySelectorAll('[data-past-after]').forEach(link=>{
      const title=link.querySelector('strong');
      if(title&&link.dataset.pastAfter<today)title.textContent=link.dataset.pastLabel;
    });
  }
  markPastEvents();

  // 2026-12-27 소유자 지시: 탭을 누르면 「보기」를 한 번 더 누르지 않고 내용이 바로 보인다.
  // 내용의 원본은 해당 페이지 하나이며, 못 읽으면 그 페이지로 가는 링크가 그대로 남는다.
  async function loadTabSource(panel){
    const source=panel?.dataset.missionTabSource;
    if(!source||panel.dataset.missionTabLoaded)return;
    panel.dataset.missionTabLoaded='loading';
    try{
      const response=await fetch(source,{headers:{accept:'text/html'},signal:AbortSignal.timeout(10000)});
      const main=response.ok?new DOMParser().parseFromString(await response.text(),'text/html').querySelector('main.mission-compact'):null;
      if(!main)throw new Error('tab_source_unavailable');
      main.querySelector('h1')?.remove();
      panel.replaceChildren(...[...main.children].map(node=>document.importNode(node,true)));
      panel.dataset.missionTabLoaded='done';
    }catch{delete panel.dataset.missionTabLoaded;}
  }

  // 문의는 중간 안내 화면 없이 이 자리에서 바로 접수한다(공통 문의 API 재사용).
  function mountContactForm(){
    const form=document.querySelector('[data-mission-contact]');
    if(!form)return;
    const status=form.querySelector('[data-mission-contact-status]'),button=form.querySelector('button[type="submit"]'),fields=form.elements;
    const topic=new URLSearchParams(location.search).get('topic');
    if([...fields.topic.options].some(option=>option.value===topic))fields.topic.value=topic;
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(button.disabled)return;
      if(!fields.email.value.trim()||!fields.email.checkValidity()){status.textContent='답변받을 이메일 주소를 확인해 주세요.';fields.email.focus();return;}
      if(!fields.message.value.trim()){status.textContent='문의 내용을 입력해 주세요.';fields.message.focus();return;}
      button.disabled=true;status.textContent='보내는 중입니다.';
      try{
        const response=await fetch('/api/mail/contact',{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(20000),body:JSON.stringify({
          name:fields.name.value,email:fields.email.value,subject:'에코디선교회 · '+fields.topic.selectedOptions[0].textContent,message:fields.message.value,
          website:fields.website.value,site:'ekodimission',source:'ekodimission-contact',sourceUrl:'https://ekodi.kr/mission/contact'
        })});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||data.ok!==true)throw new Error(data.error||'');
        const done=document.createElement('p');done.className='mission-contact-done';done.setAttribute('role','status');done.tabIndex=-1;
        done.textContent='문의가 정상 접수되었습니다. 적어 주신 이메일로 답변드리겠습니다.';
        form.replaceWith(done);done.focus();
      }catch(error){
        status.textContent=/[가-힣]/.test(error?.message||'')?error.message:'문의를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.';
        button.disabled=false;
      }
    });
  }
  mountContactForm();

  function keepTabTop(group){
    const offset=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mission-sticky-top'))||0;
    const top=group.getBoundingClientRect().top-offset;
    if(top<0)window.scrollTo({top:window.scrollY+top,behavior:'instant'});
  }
  // 토요모임 카드 안의 참석 신청 · 모임 안내 · 참여 명단.
  function mountSubtabs(){
    for(const strip of document.querySelectorAll('[data-mission-subtabs]')){
      const root=strip.closest('[data-mission-saturday]')||strip.parentElement;
      const tabs=[...strip.querySelectorAll('[data-mission-subtab]')];
      const show=tab=>{
        for(const item of tabs){const on=item===tab;item.setAttribute('aria-selected',String(on));item.tabIndex=on?0:-1;}
        for(const panel of root.querySelectorAll('[data-mission-subtab-panel]'))panel.hidden=panel.dataset.missionSubtabPanel!==tab.dataset.missionSubtab;
      };
      tabs.forEach((tab,index)=>{
        tab.addEventListener('click',()=>show(tab));
        tab.addEventListener('keydown',event=>{
          const step={ArrowRight:1,ArrowLeft:-1}[event.key];
          if(!step)return;
          event.preventDefault();
          const next=tabs[(index+step+tabs.length)%tabs.length];next.focus();show(next);
        });
      });
    }
  }
  mountSubtabs();

  // Public, keyboard-operable content tabs. URLs retain the selected view on reload.
  function mountMissionContentTabs(){
    document.querySelectorAll('[data-mission-tabs]').forEach(group=>{
      const buttons=[...group.querySelectorAll('[data-mission-tab]')];
      const panels=[...group.querySelectorAll('[data-mission-tab-panel]')];
      if(!buttons.length||buttons.length!==panels.length)return;
      const groupName=group.dataset.missionTabs;
      const values=new Set(buttons.map(item=>item.dataset.missionTab));
      const defaultTab=values.has(group.dataset.missionTabDefault)?group.dataset.missionTabDefault:'saturday';
      const activeFromUrl=()=>{
        const hash=decodeURIComponent(location.hash.slice(1));
        if(groupName==='home'&&hash==='mission-updates')return 'notices';
        // 공유한 지난 모임 주소(#saturday-YYYY-MM-DD)는 토요모임 탭을 연다.
        if(/^saturday-\d{4}-\d{2}-\d{2}$/.test(hash)&&values.has('saturday'))return 'saturday';
        return values.has(hash)?hash:defaultTab;
      };
      const show=(value)=>{
        const selected=values.has(value)?value:defaultTab;
        for(const button of buttons){
          const isActive=button.dataset.missionTab===selected;
          button.setAttribute('aria-selected',String(isActive));
          button.tabIndex=isActive?0:-1;
        }
        for(const panel of panels)panel.hidden=panel.dataset.missionTabPanel!==selected;
        void loadTabSource(panels.find(panel=>!panel.hidden));
      };
      buttons.forEach((button,index)=>{
        button.addEventListener('click',()=>{
          const selected=button.dataset.missionTab;
          show(selected);
          if(location.hash!=='#'+selected)location.hash=selected;
          // 고정된 탭을 누르면 새 내용의 처음부터 보인다.
          requestAnimationFrame(()=>keepTabTop(group));
        });
        button.addEventListener('keydown',event=>{
          const keys=['ArrowRight','ArrowLeft','Home','End'];
          if(!keys.includes(event.key))return;
          event.preventDefault();
          const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
            (index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
          buttons[next].focus();
          buttons[next].click();
        });
      });
      const sync=()=>{
        const link=[...group.querySelectorAll('[data-mission-tab-link]')].find(item=>item.dataset.missionTabLink===location.hash.slice(1));
        if(link){location.replace(link.href);return;}
        show(activeFromUrl());
      };
      window.addEventListener('hashchange',sync);
      window.addEventListener('popstate',sync);
      sync();
    });
  }
  mountMissionContentTabs();
// SITE-EVENT-SHARE-001: canonical invitation copy; never duplicate the URL.
function formatActivityShare(organization,activity,date,url,action='신청하기'){
  const clean=value=>String(value??'').replace(/[\r\n\t\u2028\u2029]+/g,' ').replace(/\s+/g,' ').trim();
  const org=clean(organization),cta=clean(action);
  let name=clean(activity);
  while(org&&(name===org||name.startsWith(org+' '))){
    name=name===org?'':name.slice(org.length).trim();
  }
  const match=clean(date).match(/^(\d{4})[-.](\d{1,2})[-.](\d{1,2})(?:\D|$)/);
  let dayLabel='';
  if(match){
    const yyyy=Number(match[1]),mm=Number(match[2]),dd=Number(match[3]);
    const day=new Date(Date.UTC(yyyy,mm-1,dd));
    if(day.getUTCFullYear()===yyyy&&day.getUTCMonth()===mm-1&&day.getUTCDate()===dd){
      const iso=String(yyyy).padStart(4,'0')+'-'+String(mm).padStart(2,'0')+'-'+String(dd).padStart(2,'0');
      dayLabel=iso+' ('+['일','월','화','수','목','금','토'][day.getUTCDay()]+')';
    }
  }
  // Event dates and CTA labels belong in their own positions, not repeated in the title.
  if(dayLabel){
    const iso=dayLabel.slice(0,10);
    name=name.replaceAll('('+iso+')','').replaceAll(iso,'')
      .replaceAll(iso.replaceAll('-','.'),'')
      .replace(/\([일월화수목금토]\)/g,' ').replace(/\s+/g,' ').trim();
  }
  while(cta&&(name===cta||name.endsWith(' '+cta))){
    name=name===cta?'':name.slice(0,-cta.length).trim();
  }
  const heading=[org,name,cta].filter(Boolean).join(' ');
  return [heading,dayLabel,clean(url)].filter(Boolean).join('\n');
}

  const defaultEvent=Object.freeze({
    eventSlug:'260926-chuseok-open-table',
    applicationRecordKey:'260926-chuseok-open-table',
    url:'https://ekodi.kr/ekodimission/apply/260926-open-table',
    title:'2026 에코디 추석 열린식탁',
    text:'빈자리를 식탁으로, 낯선 이를 이웃으로.',
    invite:'이번 추석, 함께 밥 먹을 사람이 필요하다면 에코디 열린식탁으로 오세요. 국적과 나이, 신앙과 관계없이 누구나 환영합니다. 2026년 9월 26일 토요일 오후 4시, 자담치킨에서 기다리겠습니다.'
  });
  const form=document.querySelector('[data-event-application]');
  const meta=document.querySelector('[data-event-meta]');
  const applicationRecordKey=String(form?.querySelector('[name="eventKey"]')?.value||defaultEvent.applicationRecordKey);
  const missionHome=Boolean(document.querySelector('.hero-split'))&&!form;
  const url=missionHome?'https://ekodi.kr/ekodimission':String(meta?.dataset.eventUrl||defaultEvent.url);
  const title=missionHome?'에코디선교회 · EKODI MISSION':String(meta?.dataset.eventTitle||defaultEvent.title);
  const shareText=missionHome?'생명을 살리는 공동체, 말씀대로 살아내고 살려내는 공동체. 대학가의 청년·유학생·이웃과 말씀과 식탁으로 만납니다.':String(meta?.dataset.eventText||defaultEvent.text);
  const invite=(missionHome?'에코디선교회의 말씀·식탁·장학·지역 봉사 사역을 함께 살펴보세요.':String(meta?.dataset.eventInvite||defaultEvent.invite))+' '+url;
  const api=`/ekodimission/api/activities/${encodeURIComponent(applicationRecordKey)}/applications`;
  const registrationApi=`/ekodimission/api/activities/${encodeURIComponent(applicationRecordKey)}/registration`;
  // Public homepage is not an activity archive: expire the event at midnight KST.
  // This is a UI fallback; archived events remain on their permanent routes.
  const homeCards=[...document.querySelectorAll('[data-mission-home-event]')];
  if(homeCards.length){
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const day=kind=>parts.find(part=>part.type===kind)?.value||'';
    const todayKst=[day('year'),day('month'),day('day')].join('-');
    let visible=0;
    for(const card of homeCards){
      const endDay=String(card.dataset.eventLastDay||'');
      const show=/^\d{4}-\d{2}-\d{2}$/.test(endDay)&&endDay>=todayKst;
      card.hidden=!show;
      if(show)visible++;
    }
    const empty=document.querySelector('[data-mission-home-empty]');
    if(empty)empty.hidden=visible>0;
  }
  const shareStatus=m=>document.querySelectorAll('[data-share-status]').forEach(el=>el.textContent=m);
  const shareDate=String(meta?.dataset.eventDate||document.querySelector('time[datetime]')?.getAttribute('datetime')||'');
  const shareMessage=formatActivityShare('에코디선교회',title,shareDate,url,form?'신청하기':'자세히 보기');
  async function copy(v,m){try{await navigator.clipboard.writeText(v)}catch{const t=document.createElement('textarea');t.value=v;document.body.append(t);t.select();document.execCommand('copy');t.remove()}shareStatus(m)}
  const paymentSheet=document.querySelector('[data-mission-pay-sheet]');
  const paymentStatus=()=>paymentSheet?.querySelector('[data-mission-pay-status]');
  const paymentAmount=()=>String(document.querySelector('[data-trip-fee]')?.textContent||'50,000원').trim();
  const paymentAccount=()=>String(document.querySelector('[data-mission-pay-account]')?.textContent||'100-033-234271').trim();
  const showPayment=()=>{
    if(!paymentSheet)return;
    paymentSheet.hidden=false;
    document.body.classList.add('mission-pay-open');
    paymentSheet.querySelector('[data-mission-pay-amount]').textContent=paymentAmount();
    paymentSheet.querySelector('[data-mission-pay-account]').textContent=paymentAccount();
    setTimeout(()=>paymentSheet.querySelector('[data-mission-copy-account]')?.focus(),0);
  };
  const hidePayment=()=>{if(!paymentSheet)return;paymentSheet.hidden=true;document.body.classList.remove('mission-pay-open')};
  const copyPayment=async(value,message)=>{await copy(value,message);const el=paymentStatus();if(el)el.textContent=message};
  document.addEventListener('click',async e=>{
    if(e.target.closest('[data-share-event]')){if(navigator.share){try{await navigator.share({text:shareMessage});shareStatus('공유 창을 열었습니다.')}catch(err){if(err?.name!=='AbortError')await copy(shareMessage,'행사 안내를 복사했습니다.')}}else await copy(shareMessage,'행사 안내를 복사했습니다.');return}
    if(e.target.closest('[data-copy-invite]')){await copy(invite,'초대문을 복사했습니다.');return}
    if(e.target.closest('[data-mission-pay-open]')){showPayment();return}
    if(e.target.closest('[data-mission-pay-close]')){hidePayment();return}
    if(e.target.closest('[data-mission-copy-account]')){await copyPayment(paymentAccount().replace(/-/g,''),'계좌번호를 복사했습니다.');return}
    if(e.target.closest('[data-mission-copy-payment]')){await copyPayment('참가비 '+paymentAmount()+' · 신한은행 '+paymentAccount(),'납부 금액과 계좌를 복사했습니다.');return}
  });
  const tripNodes=document.querySelectorAll('[data-trip-content]');
  if(tripNodes.length){
    fetch('/ekodimission/api/activities/261003-autumn-community-trip/content',{headers:{accept:'application/json'},credentials:'same-origin'})
      .then(r=>r.ok?r.json():null).then(data=>{const c=data?.content;if(!c)return;
        const set=(sel,val)=>document.querySelectorAll(sel).forEach(el=>{if(val!==undefined&&val!==null)el.textContent=String(val)});
        set('[data-trip-title]',c.title);set('[data-trip-theme]',c.theme);set('[data-trip-summary]',c.summary);
        set('[data-trip-capacity]',c.capacity);set('[data-trip-fee]',Number(c.fee_krw||0).toLocaleString('ko-KR')+'원');set('[data-trip-fee-note]',c.fee_note);
        set('[data-trip-departure]',c.departure);set('[data-trip-return]',c.return);set('[data-trip-notice]',c.notice);
        const schedule=Array.isArray(c.schedule)?c.schedule:[];set('[data-trip-schedule-1]',schedule[0]?.text);set('[data-trip-schedule-2]',schedule[1]?.text);
        const lodging=Array.isArray(c.lodging)?c.lodging:[];for(let i=0;i<2;i++){const l=lodging[i]||{};set(`[data-trip-lodging-${i+1}-name]`,l.name);set(`[data-trip-lodging-${i+1}-detail]`,[l.room,l.capacity,l.note].filter(Boolean).join(' · '))}
      }).catch(()=>{});
  }
  const activityItems=[...document.querySelectorAll('[data-activity-item]')];
  const activityYear=document.querySelector('[data-activity-year]');
  const activityMonth=document.querySelector('[data-activity-month]');
  if(activityItems.length&&activityYear&&activityMonth){
    const years=[...new Set(activityItems.map(item=>item.dataset.year).filter(Boolean))].sort((a,b)=>Number(b)-Number(a));
    const months=[...new Set(activityItems.map(item=>item.dataset.month).filter(Boolean))].sort((a,b)=>Number(b)-Number(a));
    for(const year of years){const option=document.createElement('option');option.value=year;option.textContent=year+'년';activityYear.append(option)}
    for(const month of months){const option=document.createElement('option');option.value=month;option.textContent=Number(month)+'월';activityMonth.append(option)}
    const applyActivityFilters=()=>{
      const year=activityYear.value,month=activityMonth.value;
      let visible=0;
      for(const item of activityItems){
        const show=(year==='all'||item.dataset.year===year)&&(month==='all'||item.dataset.month===month);
        item.hidden=!show;if(show)visible++;
      }
      const empty=document.querySelector('[data-activity-empty]');
      if(empty)empty.hidden=visible>0;
    };
    activityYear.addEventListener('change',applyActivityFilters);
    activityMonth.addEventListener('change',applyActivityFilters);
  }
  function missionAdminToken(){
    try{return sessionStorage.getItem('ekodi-auth-token')||''}catch{return''}
  }
  let missionAdminController=null;
  let missionAdminPending=null;
  let missionAdminPendingToken='';
  let missionAdminAuthorizedToken='';
  const missionAdminButtons=new Set();
  function clearMissionPublicAdmin(){
    for(const button of missionAdminButtons)button.remove();
    missionAdminButtons.clear();
    missionAdminController?.reset();
    missionAdminAuthorizedToken='';
  }
  async function initMissionPublicAdmin(){
    const token=missionAdminToken();
    if(!token){clearMissionPublicAdmin();return false}
    const shared=window.EKODIPublicSurfaceAdmin;
    if(!shared?.create||Number(shared.version||0)<2)return false;
    if(missionAdminPending){
      const pendingToken=missionAdminPendingToken;
      const result=await missionAdminPending;
      return pendingToken===token?result:initMissionPublicAdmin();
    }
    if(missionAdminAuthorizedToken&&missionAdminAuthorizedToken!==token)clearMissionPublicAdmin();
    const admin=missionAdminController||(missionAdminController=shared.create({
      serviceId:'mission',
      adminPath:'/ekodimission/admin/activities',
      authEndpoint:'/ekodimission/api/admin/me',
      tokenProvider:missionAdminToken
    }));
    missionAdminPendingToken=token;
    missionAdminPending=(async()=>{
      try{
        const me=await admin.authorize();
        if(token!==missionAdminToken()||!me?.ok||!admin.has('activities')){
          clearMissionPublicAdmin();return false;
        }
        const listHead=document.querySelector('.mission-activity-index-head');
        const add=(target,options)=>{
          const button=admin.attach(target,{panel:'activities',permission:'activities',presentation:'window',...options});
          if(button)missionAdminButtons.add(button);
        };
        add(listHead,{label:'활동 · 참가자 관리'});
        for(const item of activityItems){
          const activityKey=String(item.dataset.activityKey||'').trim();
          if(!activityKey)continue;
          add(item.querySelector('.mission-activity-row-actions')||item,{label:'참가자 관리',params:{activity:activityKey}});
        }
        if(form)add(document.querySelector('.open-table-actions'),{label:'신청자 관리',params:{activity:applicationRecordKey}});
        missionAdminAuthorizedToken=token;
        return true;
      }catch{clearMissionPublicAdmin();return false}
    })();
    try{return await missionAdminPending}
    finally{
      missionAdminPending=null;
      missionAdminPendingToken='';
      // An account can change while the previous authorization request is in flight.
      if(missionAdminToken()&&missionAdminToken()!==token)queueMicrotask(()=>{initMissionPublicAdmin().catch(()=>{})});
    }
  }
  const refreshMissionAdmin=()=>{initMissionPublicAdmin().catch(()=>{})};
  window.addEventListener('ekodi:public-admin-runtime-ready',refreshMissionAdmin);
  window.addEventListener('pageshow',refreshMissionAdmin);
  window.addEventListener('focus',refreshMissionAdmin);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshMissionAdmin()});
  refreshMissionAdmin();
  if(!form)return;
  const reloadApplicants=window.EKODIActivityApplicants?.attachTabs(form,`/ekodimission/api/activities/${encodeURIComponent(applicationRecordKey)}/applicants`);
  const status=form.querySelector('[data-application-status]');const submit=form.querySelector('button[type="submit"]');
  // Per-event consent precedes every private profile read or application write.
  // The existing manual/anonymous form and server-side registration gate remain authoritative.
  const quick=document.createElement('button');quick.type='button';
  quick.className='apply-submit mission-quick-apply';quick.dataset.missionQuickApply='';
  quick.textContent='회원정보로 간편신청';quick.title='행사별 동의 후 저장된 회원정보로 신청합니다.';
  quick.hidden=true;submit.before(quick);
  let quickRegistrationOpen=false,quickBusy=false,applicationCompleted=false;
  const syncQuick=()=>{
    quick.hidden=!window.EKODIMissionAuth?.getToken?.()||!quickRegistrationOpen||applicationCompleted;
    quick.disabled=quickBusy||Boolean(submit?.disabled);
  };
  window.addEventListener('ekodi:mission-auth-changed',syncQuick);
  window.addEventListener('ekodi:auth-logout',syncQuick);
  const closeApplication=(data={})=>{
    for(const el of form.querySelectorAll('input,textarea,select,button[type="submit"]'))el.disabled=true;
    if(submit){submit.textContent='신청 마감';submit.setAttribute('aria-disabled','true')}
    status.dataset.state='closed';status.textContent='일정이 종료되어 신청이 마감되었습니다.';
    if(data.archive_url){
      let link=form.querySelector('[data-event-archive-link]');
      if(!link){link=document.createElement('a');link.dataset.eventArchiveLink='';link.className='button secondary';link.style.marginTop='10px';status.insertAdjacentElement('afterend',link)}
      link.href=data.archive_url;link.textContent='사진·영상 결과 보기';
    }
    document.querySelectorAll('a[href="#apply"]').forEach(link=>{link.href=data.archive_url||'#apply';link.textContent=data.archive_url?'사진·영상 결과':'신청 마감';});
  };
  fetch(registrationApi,{headers:{accept:'application/json'},credentials:'same-origin',cache:'no-store'})
    .then(r=>r.ok?r.json():null)
    .then(data=>{
      quickRegistrationOpen=Boolean(data?.ok&&data.registration_open===true);
      if(data?.ok&&!data.registration_open)closeApplication(data);
      syncQuick();
    })
    .catch(()=>{quickRegistrationOpen=false;syncQuick()});
  syncQuick();
  quick.addEventListener('click',async()=>{
    const auth=window.EKODIMissionAuth,accessToken=auth?.getToken?.();
    if(!accessToken||!quickRegistrationOpen||applicationCompleted||submit.disabled||quickBusy)return;
    const consent=form.querySelector('[name="privacyConsent"]');
    if(!consent?.checked){
      status.dataset.state='error';status.textContent='이번 행사에 대한 개인정보 수집·이용 동의를 먼저 선택해 주세요.';
      consent?.focus();return;
    }
    quickBusy=true;syncQuick();
    status.dataset.state='';status.textContent='회원정보와 이번 행사 신청 가능 여부를 확인하고 있습니다.';
    try{
      const ready=await fetch(registrationApi,{headers:{accept:'application/json'},credentials:'same-origin',
        cache:'no-store',signal:AbortSignal.timeout(8000)});
      const gate=await ready.json().catch(()=>null);
      if(!ready.ok||gate?.registration_open!==true){
        quickRegistrationOpen=false;syncQuick();
        throw new Error('이 행사는 신청이 마감되었거나 신청 상태를 확인할 수 없습니다.');
      }
      const profile=await auth.applicationContact();
      if(auth.getToken()!==accessToken||!accessToken)throw new Error('로그인 상태가 변경되었습니다. 다시 확인해 주세요.');
      if(submit.disabled||applicationCompleted||status.dataset.state==='closed')throw new Error('이 행사는 신청이 마감되었습니다.');
      for(const [key,value] of Object.entries({name:profile.name,phone:profile.phone,email:profile.email})){
        const input=form.querySelector('[name="'+key+'"]');
        if(input&&!input.value.trim()&&value)input.value=value;
      }
      const missing=['name','phone'].map(key=>form.querySelector('[name="'+key+'"]'))
        .find(input=>!input?.value?.trim());
      if(missing){
        status.dataset.state='error';status.textContent='저장된 이름·연락처가 부족합니다. 빈 항목만 직접 입력한 뒤 신청해 주세요.';
        missing.focus();return;
      }
      if(!form.reportValidity())return;
      form.requestSubmit(submit);
    }catch(error){
      status.dataset.state='error';
      status.textContent=error?.message||'회원정보로 신청하지 못했습니다. 직접 입력해 주세요.';
    }finally{quickBusy=false;syncQuick()}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!paymentSheet?.hidden)hidePayment()});
  form.addEventListener('submit',async e=>{
    e.preventDefault();status.textContent='';status.dataset.state='';
    if(!form.reportValidity())return;
    const data=new FormData(form);
    const payload={name:String(data.get('name')||'').trim(),phone:String(data.get('phone')||'').trim(),email:String(data.get('email')||'').trim(),partySize:Number(data.get('partySize')||1),language:String(data.get('language')||'ko'),dietary:String(data.get('dietary')||'').trim(),note:String(data.get('note')||'').trim(),photoConsent:data.get('photoConsent')==='on',privacyConsent:data.get('privacyConsent')==='on',website:''};
    submit.disabled=true;submit.textContent='신청 중…';status.textContent='신청을 저장하고 있습니다.';
    try{
      const response=await fetch(api,{method:'POST',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify(payload),credentials:'same-origin'});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.ok||!result.applicationId)throw new Error(result.message||'신청 저장을 확인하지 못했습니다. 다시 신청해 주세요.');
      status.dataset.state='success';status.textContent='신청이 완료되었습니다. 아직 참가비를 납부하지 않았다면 바로 납부해 주세요.';
      try{const bus=new BroadcastChannel('ekodi-mission-applications-v1');bus.postMessage({activityKey:applicationRecordKey,applicationId:result.applicationId,at:Date.now()});bus.close()}catch{}
      applicationCompleted=true;void reloadApplicants?.();submit.textContent='신청 완료';syncQuick();
      const after=document.createElement('button');after.type='button';after.className='apply-submit mission-pay-after';after.dataset.missionPayOpen='';after.textContent='참가비 바로 납부하기';status.insertAdjacentElement('afterend',after);
      setTimeout(()=>after.focus(),0);
    }catch(error){status.dataset.state='error';status.textContent=error?.message||'신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.';submit.disabled=false;submit.textContent='다시 신청하기';}
  });
})();
