/* SeonamMedi sidebar schedule: public reading; server-authorized admin editing. */
(() => {
  'use strict';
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

  const API='/api/seonammedi';
  const WEEK=['일','월','화','수','목','금','토'];
  const localToday=()=>{
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get=type=>parts.find(p=>p.type===type)?.value||'';
    return get('year')+'-'+get('month')+'-'+get('day');
  };
  const dateOf=value=>String(value||'').slice(0,10);
  const validDate=value=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||'')))return false;
    const parsed=new Date(value+'T00:00:00Z');
    return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
  };
  // Share URLs are public read-only pointers. No auth state, user data, or
  // administrative flags may be added to these links.
  const parseSharedSchedule=search=>{
    const params=new URLSearchParams(search||'');
    const id=params.get('schedule')||'',date=params.get('date')||'';
    return /^[1-9]\d{0,12}$/.test(id)&&validDate(date)?{id:Number(id),date}:null;
  };
  const shareUrl=(item,currentUrl=location.href)=>{
    const id=String(item?.id||''),date=dateOf(item?.eventStart);
    if(!/^[1-9]\d{0,12}$/.test(id)||!validDate(date))return '';
    const url=new URL(currentUrl);
    url.pathname=url.pathname.startsWith('/seonammedi/')?'/seonammedi/board/notices':'/board/notices';
    url.search='';url.hash='';
    url.searchParams.set('schedule',id);
    url.searchParams.set('date',date);
    return url.href;
  };
  // Provide a visible event title when users paste links into messengers.
  // Only published public calendar rows are passed into these helpers.
  const shareTitle=item=>String(item?.title||'일정').replace(/[\r\n\t\u2028\u2029]+/g,' ').replace(/\s+/g,' ').trim().slice(0,180)||'일정';
  const shareSummary=item=>{const url=shareUrl(item);return url?formatActivityShare('서남권국립의대',shareTitle(item),dateOf(item?.eventStart),url,'일정 보기'):'';};
  const shareMessage=item=>shareSummary(item);
  // CALENDAR-EVENT-OPENS-LEFT-001 (owner request 2026-10-20): an event title opens the 행사·일정 detail in the left
  // content area. On the home app it opens in place (window.seonamOpenEvent); elsewhere it navigates there.
  const siteMount=()=>location.pathname.startsWith('/seonammedi')?'/seonammedi':'';
  const eventTitle=item=>{
    const strong=document.createElement('strong');
    const a=document.createElement('a');a.className='seonam-calendar-event-link';
    a.href=siteMount()+'/notices/'+encodeURIComponent(item.id);a.textContent=item.title||'일정';
    a.addEventListener('click',event=>{
      if(typeof window.seonamOpenEvent==='function'&&window.seonamOpenEvent(item.id)){event.preventDefault()}
    });
    strong.append(a);return strong;
  };
  const make=(tag,cls,content)=>{
    const element=document.createElement(tag);
    if(cls)element.className=cls;
    if(content!==undefined)element.textContent=String(content);
    return element;
  };
  const appendButton=(host,label,handler,cls='')=>{
    const button=make('button',cls,label);
    button.type='button';
    button.addEventListener('click',handler);
    host.append(button);
    return button;
  };
  function authToken(){
    try{
      const raw=JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token')||'null');
      const session=raw?.currentSession||raw?.session||raw;
      // Never let cached site credentials hide the current central EKODI identity.
      if(session?.access_token){
        if(session.expires_at&&session.expires_at<=Math.floor(Date.now()/1000)+30)return '';
        return session.access_token;
      }
    }catch{}
    try{
      const platform=sessionStorage.getItem('ekodi-auth-token');
      if(platform)return platform;
      const admin=JSON.parse(sessionStorage.getItem('ekodi-seonam-admin-session')||'null');
      if(admin?.accessToken&&(!admin.expiresAt||admin.expiresAt>Math.floor(Date.now()/1000)+30))return admin.accessToken;
    }catch{}
    return '';
  }
  function mount({newsBox,quick}){
    if(!newsBox||!quick||newsBox.dataset.calendarMounted==='true')return;
    newsBox.dataset.calendarMounted='true';
    newsBox.replaceChildren();
    quick.replaceChildren();
    newsBox.classList.add('seonam-calendar-card');
    quick.classList.add('seonam-calendar-details');

    const shareTarget=parseSharedSchedule(location.search);
    let now=localToday();
    let selected=shareTarget?.date||now,month=selected.slice(0,7),events=[],admin=false,revision=0;
    let shareResolved=false,shareFocused=false;
    let todayItems=[],todayRequestVersion=0,autoManagePending=new URLSearchParams(location.search).get('manage')==='schedule';
    const diagnosticMode=new URLSearchParams(location.search).get('calendar_test')==='1';
    const heading=make('div','seonam-calendar-heading');
    heading.append(make('h2','','주요일정'));
    const manage=appendButton(heading,'관리',async()=>{
      if(!authToken()){
        const target=new URL(location.href);
        target.searchParams.set('manage','schedule');
        const login=new URL('https://ekodi.kr/auth/');
        login.searchParams.set('site','seonammedi');
        login.searchParams.set('direct','1');
        login.searchParams.set('return_to',target.href);
        login.searchParams.set('purpose','seonammedi-board-admin');
        location.assign(login.href);
        return;
      }
      await checkAdmin();
      if(admin)editEvent(null);
      else status.textContent='일정 관리 권한이 없습니다. 관리자 계정으로 로그인해 주세요.';
    },'seonam-calendar-manage');
    manage.setAttribute('aria-label','주요일정 관리자 로그인 및 관리');
    // Hidden by default; exposed only to an already authorized administrator
    // who intentionally enters ?calendar_test=1. Never starts write tests automatically.
    const diagnostic=diagnosticMode
      ?appendButton(heading,'일정 저장 진단',()=>runWriteDiagnostic(),'seonam-calendar-diagnostic')
      :null;
    if(diagnostic)diagnostic.hidden=true;
    const navigation=make('div','seonam-calendar-nav');
    const previous=appendButton(navigation,'‹',()=>navigate(-1),'seonam-calendar-arrow');
    previous.setAttribute('aria-label','이전 달');
    const current=make('strong','seonam-calendar-month');
    current.setAttribute('aria-live','polite');
    const next=appendButton(navigation,'›',()=>navigate(1),'seonam-calendar-arrow');
    next.setAttribute('aria-label','다음 달');
    const today=appendButton(navigation,'오늘',()=>{selected=localToday();month=selected.slice(0,7);load();},'seonam-calendar-today');
    // Calendar toolbar order: year/month, previous arrow, TODAY, next arrow.
    // Keeping today centered between the arrows also makes month selection clear.
    navigation.replaceChildren(current,previous,today,next);
    const week=make('div','seonam-calendar-week');
    WEEK.forEach(day=>week.append(make('span','',day)));
    const calendar=make('div','seonam-calendar-grid');
    calendar.setAttribute('role','group');
    calendar.setAttribute('aria-label','날짜 선택');
    const status=make('p','seonam-calendar-status');
    status.setAttribute('role','status');
    const todayAgenda=make('section','seonam-calendar-today-agenda');
    todayAgenda.hidden=true;
    todayAgenda.setAttribute('aria-label','오늘의 일정');
    const todayHeading=make('h3','seonam-calendar-today-heading','오늘의 일정');
    const todayList=make('div','seonam-calendar-today-events');
    todayList.setAttribute('aria-live','polite');
    todayAgenda.append(todayHeading,todayList);
    newsBox.append(heading,navigation,week,calendar,status);

    // One compact calendar card: do not repeat the month/date heading in a second card.
    // The original quick node and its handlers are preserved, only reparented.
    quick.classList.remove('seonam-visual-info-card');
    quick.classList.add('seonam-calendar-inline-details');
    quick.setAttribute('role','region');
    quick.setAttribute('aria-label','선택 날짜 일정');
    const dayLabel=make('strong','seonam-calendar-selected');
    const eventList=make('div','seonam-calendar-events');
    eventList.setAttribute('aria-live','polite');
    quick.append(dayLabel,eventList);
    newsBox.append(quick,todayAgenda);
    const form=make('form','seonam-calendar-form');
    form.hidden=true;
    const formTitle=make('h3','','일정 등록');
    const titleLabel=make('label','','일정명');
    const titleInput=make('input');
    titleInput.name='title';titleInput.required=true;titleInput.maxLength=180;titleLabel.append(titleInput);
    const startLabel=make('label','','시작 일시');
    const startInput=make('input');startInput.type='datetime-local';startInput.name='eventStart';startInput.required=true;startLabel.append(startInput);
    const endLabel=make('label','','종료 일시 (선택)');
    const endInput=make('input');endInput.type='datetime-local';endInput.name='eventEnd';endLabel.append(endInput);
    const bodyLabel=make('label','','일정 내용');
    const bodyInput=make('textarea');bodyInput.name='body';bodyInput.rows=4;bodyInput.maxLength=10000;bodyLabel.append(bodyInput);
    const controls=make('div','seonam-calendar-form-actions');
    const save=make('button','','저장');save.type='submit';
    appendButton(controls,'취소',()=>{form.hidden=true;feedback.textContent='';},'seonam-calendar-cancel');
    controls.prepend(save);
    const feedback=make('p','seonam-calendar-feedback');
    feedback.setAttribute('role','status');
    form.append(formTitle,titleLabel,startLabel,endLabel,bodyLabel,controls,feedback);
    quick.append(form);
    let editingId=null;

    const spansDay=(item,day)=>dateOf(item.eventStart)<=day&&dateOf(item.eventEnd||item.eventStart)>=day;
    const matches=day=>events.filter(item=>item.kind==='event'&&item.eventStart&&spansDay(item,day));
    const displayTime=value=>{
      const raw=String(value||'');
      return raw.length>=16?raw.slice(11,16):'';
    };
    async function copyShareLink(item,feedback){
      const url=shareUrl(item);
      if(!url){feedback.textContent='공유할 수 없는 일정입니다.';return;}
      try{
        if(!navigator.clipboard?.writeText)throw new Error('clipboard_unavailable');
        await navigator.clipboard.writeText(shareMessage(item));
        feedback.textContent='일정 제목과 링크를 복사했습니다.';
      }catch{
        // Browser clipboard access can be unavailable outside secure contexts.
        // Keep a usable link even when clipboard permission is denied.
        if(typeof window.prompt==='function')window.prompt('일정 제목과 링크를 복사해 주세요.',shareMessage(item));
        feedback.textContent='공유 링크를 확인해 주세요.';
      }
    }
    function attachSharing(article,item){
      if(!item?.id||!shareUrl(item))return;
      const actions=make('div','seonam-calendar-share-actions');
      const feedback=make('span','seonam-calendar-share-feedback');
      feedback.setAttribute('role','status');
      appendButton(actions,'공유',async()=>{
        const url=shareUrl(item);
        if(typeof navigator.share!=='function'){await copyShareLink(item,feedback);return;}
        try{
          await navigator.share({text:shareMessage(item)});
          feedback.textContent='공유를 완료했습니다.';
        }catch(error){
          if(error?.name!=='AbortError')await copyShareLink(item,feedback);
        }
      },'seonam-calendar-share');
      appendButton(actions,'링크 복사',()=>copyShareLink(item,feedback),'seonam-calendar-copy');
      article.append(actions,feedback);
    }
    function renderToday(){
      const date=localToday();
      const hits=todayItems.filter(item=>item.kind==='event'&&item.eventStart&&spansDay(item,date));
      todayList.replaceChildren();
      // Never show the same date in both the selected-date list and today's list.
      todayAgenda.hidden=hits.length===0||selected===date;
      if(!hits.length)return;
      todayHeading.textContent='오늘의 일정 ('+Number(date.slice(5,7))+'월 '+Number(date.slice(8,10))+'일 · '+hits.length+'건)';
      for(const item of hits){
        const article=make('article','seonam-calendar-today-event');
        article.append(eventTitle(item));
        const startTime=displayTime(item.eventStart);
        if(startTime){
          // EVENT-WHEN-001: an end equal to the start is not a range (avoid '09:00 ~ 09:00').
          const endTime=item.eventEnd&&item.eventEnd!==item.eventStart?displayTime(item.eventEnd):'';
          article.append(make('small','',startTime+(endTime?' ~ '+endTime:'')));
        }
        if(item.body)article.append(make('p','',item.body));
        attachSharing(article,item);
        todayList.append(article);
      }
    }
    async function refreshToday(){
      const date=localToday();
      const currentMonth=date.slice(0,7);
      const version=++todayRequestVersion;
      if(month===currentMonth){
        todayItems=events;
        renderToday();
        return;
      }
      try{
        const response=await fetch(API+'/calendar?month='+encodeURIComponent(currentMonth),{cache:'no-store'});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||!data.ok)throw new Error('today_calendar_unavailable');
        if(version!==todayRequestVersion)return;
        todayItems=Array.isArray(data.items)?data.items.filter(item=>item&&item.kind==='event'&&item.eventStart):[];
      }catch{
        if(version!==todayRequestVersion)return;
        todayItems=[];
      }
      renderToday();
    }
    function renderDays(){
      now=localToday();
      current.textContent=month.replace('-','년 ')+'월';
      calendar.replaceChildren();
      const [year,n]=month.split('-').map(Number);
      const offset=new Date(Date.UTC(year,n-1,1)).getUTCDay();
      const count=new Date(Date.UTC(year,n,0)).getUTCDate();
      for(let i=0;i<offset;i++){const blank=make('span','seonam-calendar-blank');blank.setAttribute('aria-hidden','true');calendar.append(blank);}
      for(let d=1;d<=count;d++){
        const day=month+'-'+String(d).padStart(2,'0');
        const hits=matches(day);
        const button=appendButton(calendar,String(d),()=>select(day),'seonam-calendar-day');
        button.setAttribute('aria-label',day+' 일정 '+hits.length+'건');
        button.setAttribute('aria-pressed',String(day===selected));
        if(day===now)button.classList.add('is-today');
        if(day===selected)button.classList.add('is-selected');
        if(hits.length){
          button.classList.add('has-events');
          const dot=make('span','seonam-calendar-dot',hits.length>9?'9+':String(hits.length));
          dot.setAttribute('aria-hidden','true');
          button.append(dot);
        }
      }
    }
    function renderSelected(){
      const [year,n,d]=selected.split('-').map(Number);
      const weekday=WEEK[new Date(Date.UTC(year,n-1,d)).getUTCDay()];
      const hits=matches(selected);
      dayLabel.textContent=d+'일 ('+weekday+')'+(hits.length?' · '+hits.length+'건':'');
      dayLabel.setAttribute('aria-label',year+'년 '+n+'월 '+d+'일 ('+weekday+') · 일정 '+hits.length+'건');
      eventList.replaceChildren();
      if(!hits.length){
        eventList.append(make('p','seonam-calendar-empty','등록된 일정이 없습니다.'));
        return;
      }
      for(const item of hits){
        const article=make('article','seonam-calendar-event');
        const title=eventTitle(item);
        const details=make('p','',item.body||'');
        const schedule=make('small','',dateOf(item.eventStart).replaceAll('-','.')+' '+displayTime(item.eventStart)+(item.eventEnd&&item.eventEnd!==item.eventStart?' ~ '+dateOf(item.eventEnd).replaceAll('-','.')+' '+displayTime(item.eventEnd):''));
        article.append(title,schedule);
        if(item.body)article.append(details);
        attachSharing(article,item);
        if(shareTarget&&Number(item.id)===shareTarget.id&&selected===shareTarget.date){
          document.title=shareTitle(item)+' · 서남권국립의대';
          article.classList.add('is-shared');
          if(!shareFocused){
            shareFocused=true;
            article.tabIndex=-1;
            requestAnimationFrame(()=>{
              if(!article.isConnected)return;
              article.scrollIntoView({block:'center',behavior:'auto'});
              article.focus({preventScroll:true});
            });
          }
        }
        if(admin){
          const tools=make('div','seonam-calendar-actions');
          appendButton(tools,'수정',()=>editEvent(item));
          appendButton(tools,'삭제',()=>removeEvent(item),'seonam-calendar-danger');
          article.append(tools);
        }
        eventList.append(article);
      }
    }
    function select(day){
      selected=day;
      form.hidden=true;
      renderDays();
      renderSelected();
      renderToday();
    }
    function navigate(shift){
      const [year,n]=month.split('-').map(Number);
      const date=new Date(Date.UTC(year,n-1+shift,1));
      month=date.toISOString().slice(0,7);
      selected=month+'-01';
      form.hidden=true;
      load();
    }
    async function load(){
      const version=++revision;
      status.textContent='일정을 불러오는 중입니다.';
      try{
        const response=await fetch(API+'/calendar?month='+encodeURIComponent(month),{cache:'no-store'});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||!data.ok)throw new Error('schedule_unavailable');
        if(version!==revision)return;
        events=Array.isArray(data.items)?data.items.filter(row=>row&&row.kind==='event'&&row.eventStart):[];
        status.textContent='';
        if(shareTarget&&!shareResolved){
          shareResolved=true;
          if(!events.some(item=>Number(item.id)===shareTarget.id&&spansDay(item,shareTarget.date))){
            status.textContent='공유된 일정이 없거나 공개되지 않았습니다.';
          }
        }
      }catch{
        if(version!==revision)return;
        events=[];
        status.textContent='일정을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
      }
      renderDays();renderSelected();
      await refreshToday();
    }
    function editEvent(item){
      if(!admin)return;
      editingId=item?.id||null;
      formTitle.textContent=item?'일정 수정':'일정 등록';
      titleInput.value=item?.title||'';
      bodyInput.value=item?.body||'';
      startInput.value=String(item?.eventStart||selected+'T09:00').slice(0,16);
      endInput.value=String(item?.eventEnd||'').slice(0,16);
      feedback.textContent='';
      form.hidden=false;
      titleInput.focus();
    }
    async function authorizedRequest(path,options={}){
      const token=authToken();
      if(!token)throw new Error('관리자 인증이 필요합니다. 다시 로그인해 주세요.');
      const headers=new Headers(options.headers||{});
      headers.set('authorization','Bearer '+token);
      if(options.body)headers.set('content-type','application/json');
      const response=await fetch(path,{...options,headers,cache:'no-store'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!data.ok){
        if(response.status===401||response.status===403)throw new Error('관리자 인증 또는 일정 관리 권한 확인 실패 (HTTP '+response.status+').');
        const code=String(data.error||'').replace(/[^a-z0-9_.-]/gi,'').slice(0,64);
        throw new Error('일정 저장 요청 실패 (HTTP '+response.status+(code?', '+code:'')+').');
      }
      return data;
    }
    async function checkAdmin(){
      const token=authToken();
      if(!token){admin=false;renderSelected();return false;}
      try{
        const response=await fetch(API+'/admin/me',{headers:{authorization:'Bearer '+token},cache:'no-store'});
        const data=await response.json().catch(()=>({}));
        admin=Boolean(response.ok&&data.ok&&data.permissions?.notices===true);
      }catch{admin=false;}
      if(!admin)form.hidden=true;
      if(diagnostic)diagnostic.hidden=!admin;
      renderSelected();
      if(autoManagePending){
        autoManagePending=false;
        const target=new URL(location.href);
        target.searchParams.delete('manage');
        history.replaceState(history.state,'',target.href);
        if(admin)editEvent(null);
        else status.textContent='일정 관리 권한이 없습니다. 관리자 계정으로 로그인해 주세요.';
      }
      return admin;
    }

    // One-click production CRUD proof using the user's EXISTING genuine admin
    // browser session. No synthetic account, token export, bypass or background mutation.
    // Every temporary published event is removed in finally, even if a probe fails.
    async function readBack(month,id,predicate,phase){
      for(let attempt=0;attempt<5;attempt++){
        const response=await fetch(API+'/calendar?month='+encodeURIComponent(month),{cache:'no-store'});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||data.ok!==true||!Array.isArray(data.items))
          throw new Error('달력 재조회 실패 ('+phase+', HTTP '+response.status+').');
        const row=data.items.find(item=>Number(item.id)===id);
        if(predicate(row))return;
        if(attempt<4)await new Promise(resolve=>setTimeout(resolve,350));
      }
      throw new Error('달력 반영 확인 실패 ('+phase+').');
    }
    async function runWriteDiagnostic(){
      if(!diagnostic||!admin||diagnostic.disabled)return;
      // Public test row exists briefly: run only on explicit authorized click.
      diagnostic.disabled=true;
      const day=localToday(),probeMonth=day.slice(0,7);
      const title='EKODI 임시 일정 검증 '+Date.now();
      const payload={title,body:'일정 등록·수정·삭제 검증 후 자동 제거',status:'published',kind:'event',
        pinned:false,featured:false,eventStart:day+'T12:10',eventEnd:day+'T12:20'};
      let id=0,stage='등록',failure='',cleanupFailure='',cleaned=false;
      try{
        status.textContent='진단: 일정 등록 중…';
        const created=await authorizedRequest(API+'/admin/notices',{method:'POST',body:JSON.stringify(payload)});
        id=Number(created.id||0);
        if(!Number.isSafeInteger(id)||id<=0)throw new Error('등록은 응답했으나 일정 번호가 없습니다.');
        stage='등록 재조회';status.textContent='진단: 등록 후 달력 조회 중…';
        await readBack(probeMonth,id,row=>Boolean(row&&row.title===title&&row.kind==='event'),stage);
        stage='수정';status.textContent='진단: 일정 수정 중…';
        const modified={...payload,title:title+' 수정됨',body:'일정 수정 결과 확인'};
        await authorizedRequest(API+'/admin/notices/'+id,{method:'PUT',body:JSON.stringify(modified)});
        stage='수정 재조회';status.textContent='진단: 수정 후 달력 조회 중…';
        await readBack(probeMonth,id,row=>Boolean(row&&row.title===modified.title&&row.body===modified.body),stage);
      }catch(error){failure=stage+': '+String(error?.message||'검증 실패').slice(0,180);}
      finally{
        if(id){
          try{
            status.textContent='진단: 임시 일정 삭제 및 반영 확인 중…';
            await authorizedRequest(API+'/admin/notices/'+id,{method:'DELETE'});
            await readBack(probeMonth,id,row=>!row,'삭제 재조회');
            cleaned=true;
          }catch(error){cleanupFailure=String(error?.message||'삭제 확인 실패').slice(0,180);}
        }
        diagnostic.disabled=false;
        await load();
        if(cleanupFailure)status.textContent='일정 진단 중단: '+(failure||'정리 단계 실패')+
          ' / 임시 일정 #'+id+' 삭제 확인 불가: '+cleanupFailure+' (관리자 확인 필요)';
        else if(failure)status.textContent='일정 진단 실패: '+failure+(cleaned?' / 임시 일정 정리 확인':'');
        else if(cleaned)status.textContent='일정 진단 통과: 등록 → 조회 → 수정 → 재조회 → 삭제 → 삭제 확인';
        else status.textContent='일정 진단 중단: 등록 번호를 받지 못했습니다. 공개 달력을 점검해 주세요.';
      }
    }
    async function removeEvent(item){
      if(!admin||!item?.id||!confirm('이 일정을 삭제하시겠습니까?'))return;
      try{
        await authorizedRequest(API+'/admin/notices/'+encodeURIComponent(item.id),{method:'DELETE'});
        await load();
      }catch(error){status.textContent=error.message;}
    }
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!admin)return;
      if(endInput.value&&endInput.value<startInput.value){feedback.textContent='종료 일시는 시작 일시보다 빠를 수 없습니다.';return;}
      const original=events.find(item=>item.id===editingId);
      const payload={title:titleInput.value.trim(),body:bodyInput.value.trim(),status:'published',kind:'event',pinned:Boolean(original?.pinned),featured:Boolean(original?.featured),eventStart:startInput.value,eventEnd:endInput.value};
      if(!payload.title||!payload.eventStart){feedback.textContent='일정명과 시작 일시를 입력해 주세요.';return;}
      feedback.textContent='저장 중입니다…';save.disabled=true;
      try{
        const result=await authorizedRequest(API+'/admin/notices'+(editingId?'/'+encodeURIComponent(editingId):''),{method:editingId?'PUT':'POST',body:JSON.stringify(payload)});
        selected=dateOf(payload.eventStart);month=selected.slice(0,7);
        form.hidden=true;await load();
        const persisted=events.some(item=>Number(item.id)===Number(result.id)&&item.title===payload.title);
        status.textContent=persisted?'일정 저장 및 달력 반영을 확인했습니다.':
          '저장 API는 응답했으나 달력 재조회에 표시되지 않았습니다. 중복 등록하지 말고 새로고침 후 확인해 주세요.';
      }catch(error){feedback.textContent=error.message;}
      finally{save.disabled=false;}
    });
    window.addEventListener('focus',()=>{checkAdmin();if(month===localToday().slice(0,7))load();else refreshToday();});
    window.addEventListener('storage',checkAdmin);
    document.addEventListener('seonammedi:auth-ready',checkAdmin);
    load();checkAdmin();
    // The home-page auth handoff completes asynchronously after deferred scripts load.
    setTimeout(checkAdmin,1800);
    // Check the Korean date every minute without causing a D1 read for
    // every active visitor each minute. Refresh public data at most every
    // fifteen minutes while a tab stays open; writes and focus refresh now.
    let lastBackgroundRefresh=Date.now();
    setInterval(()=>{
      const currentDate=localToday();
      if(currentDate!==now){
        now=currentDate;
        lastBackgroundRefresh=Date.now();
        if(month===now.slice(0,7))load();
        else {renderDays();refreshToday();}
        return;
      }
      if(Date.now()-lastBackgroundRefresh<15*60*1000)return;
      lastBackgroundRefresh=Date.now();
      if(month===now.slice(0,7))load();
      else refreshToday();
    },60000);
  }
  window.SeonamMediCalendar={mount,shareUrl,parseSharedSchedule,shareSummary,shareMessage};
})();
