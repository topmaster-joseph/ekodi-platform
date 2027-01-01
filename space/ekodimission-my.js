// 에코디선교회 마이페이지 (2026-12-12): 에코디교회 마이페이지와 같은 구성.
// 머리글 메뉴와 가운데 공통 메뉴 모두 이 페이지 안에서 탭만 바꿔, 머리글·메뉴가 그대로 유지됩니다.
// 개인정보는 읽지 않고, 권한(manage)은 서버 /board/api/me 응답만 따릅니다.
(()=>{
  'use strict';
  const root=document.querySelector('[data-mission-my]');
  if(!root)return;
  const tabs=[...document.querySelectorAll('[data-my-tab]')];
  const kinds=new Set(tabs.map(t=>t.dataset.myTab));
  const header=document.querySelector('.mission-site-header');
  const tabBar=document.querySelector('.my-tabs');
  const AUTH_KEY='sb-renzehysxirjilvdxacv-auth-token';

  const subs=[...document.querySelectorAll('[data-my-sub]')];
  function selectSub(name){
    const b=subs.find(x=>x.dataset.mySub===name&&!x.hidden)||subs[0];
    for(const x of subs){
      const on=x===b;x.setAttribute('aria-selected',String(on));
      const panel=document.getElementById('subpanel-'+x.dataset.mySub);if(panel)panel.hidden=!on;
    }
  }
  subs.forEach(b=>b.addEventListener('click',()=>{
    selectSub(b.dataset.mySub);
    const next=new URL(location.href);
    next.searchParams.set('tab',b.dataset.mySub);
    history.replaceState(history.state,'',next.pathname+next.search+next.hash);
  }));
  // Old and header links that name a 토요모임·방송 sub-menu.
  const SUB_ALIASES={live:'live',prep:'word',word:'word'};
  function visible(name){const b=tabs.find(t=>t.dataset.myTab===name);return !!b&&!b.hidden}
  function select(name,{scroll=false,updateUrl=false}={}){
    if(SUB_ALIASES[name]){selectSub(SUB_ALIASES[name]);name='saturday';}
    if(!kinds.has(name)||!visible(name))name='notices'; // 첫 화면은 공지사항(2026-12-23 소유자 지시)
    for(const b of tabs){
      const on=b.dataset.myTab===name;
      b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;
      const panel=document.getElementById('panel-'+b.dataset.myTab);
      if(panel)panel.hidden=!on;
    }
    markHeader(name);
    if(updateUrl){
      const next=new URL(location.href);
      const sub=subs.find(x=>x.getAttribute('aria-selected')==='true')?.dataset.mySub||'word';
      if(name==='notices')next.searchParams.delete('tab');else next.searchParams.set('tab',name==='saturday'?sub:name);
      history.replaceState(history.state,'',next.pathname+next.search+next.hash);
    }
    if(scroll&&tabBar){
      const offset=header?.getBoundingClientRect().height||0;
      window.scrollTo({top:Math.max(0,tabBar.getBoundingClientRect().top+window.scrollY-offset),behavior:'instant'});
    }
  }
  tabs.forEach(b=>{
    b.addEventListener('click',()=>select(b.dataset.myTab,{scroll:true,updateUrl:true}));
    b.addEventListener('keydown',e=>{
      const list=tabs.filter(t=>!t.hidden&&!t.hasAttribute('data-my-in-header')),i=list.indexOf(b);
      const n=e.key==='ArrowRight'||e.key==='ArrowDown'?(i+1)%list.length:e.key==='ArrowLeft'||e.key==='ArrowUp'?(i+list.length-1)%list.length:e.key==='Home'?0:e.key==='End'?list.length-1:-1;
      if(n<0)return;e.preventDefault();list[n].focus();select(list[n].dataset.myTab,{scroll:true,updateUrl:true});
    });
  });

  // 머리글 메뉴: 마이페이지에서는 다른 페이지로 나가지 않고 해당 탭으로 바꿉니다.
  const HEADER_TABS=[[/\/ekodimission\/devotion/,'devotion'],[/\/ekodimission\/live/,'live'],[/#notices/,'notices'],[/#schedule|\/history|\/activities|\/community|\/participate/,'community'],[/\/ekodimission\/?$|#saturday/,'saturday']];
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');
    if(!a||!header||!header.contains(a)||a.closest('.mission-brand')||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    let url;try{url=new URL(a.href,location.href)}catch{return}
    if(url.origin!==location.origin)return;
    const hit=HEADER_TABS.find(([re])=>re.test(url.pathname+url.hash));
    if(!hit)return;
    e.preventDefault();
    a.closest('details')?.removeAttribute('open');
    pressed=a;if(section!=='my')window.EKODISiteMypage?.select('my');select(hit[1],{scroll:true,updateUrl:true});
  },true);

  // 지금 보는 내용을 머리글 메뉴에 표시한다(가운데 탭에는 머리글과 겹치는 메뉴가 없다). 머리글은 늦게 그려지므로 그려진 뒤에도 맞춘다.
  let pressed=null,section='my';
  window.addEventListener('ekodi:site-mypage-tab',e=>{section=e.detail?.tab||'my';markHeader()});
  function markHeader(name=tabs.find(t=>t.getAttribute('aria-selected')==='true')?.dataset.myTab){
    if(!header)return;
    const links=[...header.querySelectorAll('nav a[href]')],hit=a=>{try{const u=new URL(a.href,location.href);return u.origin===location.origin?HEADER_TABS.find(([re])=>re.test(u.pathname+u.hash))?.[1]:''}catch{return ''}};
    const same=a=>name!=='saturday'&&hit(a)===name;
    const now=pressed&&links.includes(pressed)&&same(pressed)?pressed:links.find(same);
    for(const a of links)a.toggleAttribute('data-my-current',section==='my'&&a===now);
  }
  if(header&&window.MutationObserver)new MutationObserver(()=>markHeader()).observe(header,{childList:true,subtree:true});

  // 로그인 상태와 운영권한
  const state=root.querySelector('[data-my-state]'),login=root.querySelector('[data-my-login]');
  function read(store,key){try{return store.getItem(key)||''}catch{return''}}
  // Same finder as /shell/site-admin-hub.js so the page never says 'signed out' while the admin hub is open.
  function tokens(){
    const list=[read(sessionStorage,'ekodi-auth-token')];
    for(const s of (()=>{const re=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;const out=[];for(const store of [localStorage,sessionStorage]){try{for(let i=0;i<store.length;i++){const k=store.key(i)||'';if(!re.test(k))continue;try{const raw=JSON.parse(store.getItem(k)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.access_token&&!(Number(s.expires_at)&&Number(s.expires_at)*1000<=Date.now()+15000))out.push(s)}catch{}}}catch{}}return out})())list.push(s.access_token);
    return list.filter((v,i,a)=>v&&a.indexOf(v)===i);
  }
  // 공지사항: 선교회 게시판의 공식 공지를 읽기 전용으로 보인다. 등록·수정은 「사이트관리」와 선교회 홈에서만 한다.
  let authRun=0;
  const noticeRoot=root.querySelector('[data-my-notices]'),noticeAll=root.querySelector('.my-notice-all');
  const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
  function noticeMessage(text,action){const p=node('p','my-notice-empty',text);if(action)p.append(' ',action);noticeRoot.replaceChildren(p)}
  function noticeRetry(){
    const b=node('button','my-notice-retry','다시 불러오기');b.type='button';
    b.addEventListener('click',()=>{noticeMessage('공지사항을 불러오는 중입니다.');void refreshAuth()});
    noticeMessage('공지사항을 불러오지 못했습니다.',b);
  }
  async function loadNotices(bearer,slow){
    const mine=authRun;
    if(!bearer){
      if(slow)return noticeRetry();
      // 로그인 전 안내는 이 한 줄뿐이다(대표 지시 2026-12-24). 로그인하면 보던 탭으로 돌아온다.
      const back=new URL(login.getAttribute('href'),location.href),tab=new URL(location.href);tab.hash='';
      back.searchParams.set('return_to','https://ekodi.kr/ekodimission/my/'+tab.search);
      const a=node('a','my-notice-login','로그인해 주세요');a.href=back.pathname+back.search;
      noticeAll.hidden=true;noticeRoot.replaceChildren(a);return;
    }
    noticeAll.hidden=false;
    try{
      const r=await fetch('/ekodimission/board/api/posts?category=mission-notice',{headers:{authorization:'Bearer '+bearer,accept:'application/json'},cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(9000)});
      if(!r.ok)throw new Error(String(r.status));
      const d=await r.json();if(mine!==authRun)return;
      if(!Array.isArray(d.items))throw new Error('invalid_feed');
      const posts=d.items.filter(p=>p?.categoryId==='mission-notice').sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,5);
      if(!posts.length)return noticeMessage('등록된 공지사항이 없습니다.');
      noticeRoot.replaceChildren(...posts.map((p,i)=>{
        const box=node('details','my-notice'),head=node('summary'),at=new Date(p.createdAt||'');box.open=i===0;
        const day=Number.isNaN(at.getTime())?'':new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(at);
        head.append(node('strong','',p.title),node('time','',day.replaceAll('-','.')));
        box.append(head,node('p','my-notice-text',String(p.body||'').trim()||'내용이 없습니다.'));
        // 마이페이지에서는 고치지 않는다(MYPAGE-MEMBER-ONLY-001). 관리자에게만 수정·삭제 버튼이 있는 글 화면으로 가는 링크를 보인다.
        const edit=p.canShare?node('a','my-notice-edit','수정 · 삭제'):null;if(edit)edit.href='/ekodimission/community?post='+encodeURIComponent(p.id);
        const extra=[window.EKODIPostShare?.photos(p.photos),window.EKODIPostShare?.control(p,()=>bearer),edit].filter(Boolean);
        if(extra.length){const more=node('div','my-notice-extra');more.append(...extra);box.append(more)}
        return box;
      }));
    }catch{if(mine===authRun)noticeRetry()}
  }
  async function refreshAuth(){
    const mine=++authRun;let me=null,slow=false,bearer='';
    for(const token of tokens()){
      try{
        const r=await fetch('/ekodimission/board/api/me',{headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(8000)});
        if(!r.ok){if(r.status>=500)slow=true;continue}
        const d=await r.json();if(d.authenticated===true){me=d;bearer=token;break}
      }catch{slow=true}
    }
    if(mine!==authRun)return;
    void loadNotices(bearer,slow);
    void loadMyEvent(bearer);
    const prepSub=subs.find(t=>t.dataset.mySub==='prep');
    // MYPAGE-MEMBER-ONLY-001 (2026-12-20): 모임준비실(편집·검토)은 마이페이지가 아니라 「사이트관리 › 토요모임 · 모임준비실」에서만 연다.
    if(prepSub)prepSub.hidden=true;
    if(prepSub?.getAttribute('aria-selected')==='true')selectSub('word');
    if(me){
      state.textContent='';state.hidden=true; // 계정 이름은 머리글에 이미 있다.
      state.dataset.state='in';login.hidden=true;
    }else{
      // 로그인 안내는 공지사항 칸의 한 줄에 있으므로 여기서는 오류만 알린다.
      state.hidden=!slow;state.textContent=slow?'로그인 상태를 확인하지 못했습니다. 잠시 후 새로고침해 주세요.':'';
      state.dataset.state=slow?'error':'out';login.hidden=true;
    }
    select(new URL(location.href).searchParams.get('tab')||currentTab());
  }
  function currentTab(){return tabs.find(t=>t.getAttribute('aria-selected')==='true')?.dataset.myTab||'notices'}

  // 이번 주 토요모임 요약과 라이브 버튼(모임 10분 전~2시간 30분 후에만 활성)
  const liveLinks=[...root.querySelectorAll('[data-my-live]')];
  let liveWindow=null;
  function paintLive(){
    const now=Date.now();
    const night=nightPrayerOn(now);
    const on=!!(liveWindow&&now>=liveWindow.from&&now<=liveWindow.to)||night;
    for(const live of liveLinks){
      live.className='my-live '+(on?'is-live':'is-waiting');
      if(on){live.href='/ekodimission/live';live.removeAttribute('aria-disabled');live.removeAttribute('tabindex');live.textContent='● 라이브 시청'}
      else{live.removeAttribute('href');live.setAttribute('aria-disabled','true');live.setAttribute('tabindex','-1');live.textContent='라이브 · 준비중'}
    }
  }
  function nightPrayerOn(now){
    // 일~목 23:30 시작, 다음날 00:40까지(서울 시간)
    const k=new Date(now+9*3600e3),d=k.getUTCDay(),m=k.getUTCHours()*60+k.getUTCMinutes();
    return (d<=4&&m>=23*60+20)||((d>=1&&d<=5)&&m<=40);
  }
  async function loadMeeting(retry=true){
    try{
      const r=await fetch('/ekodimission/board/api/saturday',{headers:{accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(9000)});
      if(!r.ok)throw new Error(String(r.status));
      const data=await r.json();const m=data.meeting||{};
      const date=String(m.date||''),time=/^\d{2}:\d{2}$/.test(String(m.time||''))?m.time:'11:00';
      const [h,mi]=time.split(':').map(Number);
      const t=(h>=12?'오후 ':'오전 ')+(h%12||12)+':'+String(mi).padStart(2,'0');
      const day=new Date(date+'T00:00:00Z');
      const q=s=>root.querySelector(s);
      if(!Number.isNaN(day.getTime()))q('[data-my-meeting-date]').textContent=day.toLocaleDateString('ko-KR',{timeZone:'UTC',month:'long',day:'numeric',weekday:'short'});
      q('[data-my-meeting-time]').textContent=t;
      if(m.title)q('[data-my-meeting-title]').textContent=m.title;
      q('[data-my-meeting-meta]').textContent=String(m.venue||'에코디교회')+' · '+(m.status==='cancelled'?'이번 주 모임 쉼':date==='2026-12-26'?'식사 · 말씀 묵상 · 나눔':'성경토론 · 식사 · 교제');
      const detail=window.EKODI_MISSION_SATURDAY_DETAILS?.[date];
      const dn=q('[data-my-meeting-detail]');if(detail){dn.textContent='세부활동 · '+detail;dn.hidden=false}
      const start=Date.parse(date+'T'+time+':00+09:00');
      liveWindow=m.status==='cancelled'||Number.isNaN(start)?null:{from:start-10*60e3,to:start+150*60e3};
      paintLive();
      void loadScripture(date);
    }catch{
      if(retry){setTimeout(()=>void loadMeeting(false),1500);return;}
      root.querySelector('[data-my-meeting-meta]').textContent='모임 정보를 잠시 불러오지 못했습니다. 아래 「이번 주 토요모임」에서 확인해 주세요.';
    }
  }
  async function loadScripture(date){
    try{
      const r=await fetch('/api/public/scripture/common?date='+encodeURIComponent(date),{headers:{accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(8000)});
      const d=r.ok?await r.json().catch(()=>null):null;
      if(!(d?.found===true&&d.status==='approved'&&typeof d.passage==='string'&&d.passage.trim()))return;
      const n=root.querySelector('[data-my-meeting-scripture]');
      n.textContent='묵상 본문: '+d.passage.trim()+(d.title?' 「'+String(d.title)+'」':'');n.hidden=false;
    }catch{}
  }
  // 토요모임 특별행사(#13091) 나의 신청: 로그인 계정에 연결된 신청 한 건만 읽는다. 수정은 신청 화면에서 한다.
  const EVENT_PATH='/ekodimission/saturday/2026-12-26',eventBoxes=[...root.querySelectorAll('[data-my-event]')];
  async function loadMyEvent(bearer){
    const mine=authRun;
    try{
      const r=await fetch('/ekodimission/board/api/saturday/event?date=2026-12-26',{headers:{accept:'application/json',...(bearer?{authorization:'Bearer '+bearer}:{})},cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(9000)});
      const d=r.ok?await r.json():null;if(mine!==authRun)return;
      const show=d?.ok&&(d.event.upcoming||d.own);
      for(const box of eventBoxes){
        box.hidden=!show;if(!show)continue;
        const own=d.own,label={join:'참석',cancel:'불참',maybe:'미정'};
        box.href=EVENT_PATH;
        box.querySelector('strong').textContent=d.event.title+(own?' · '+label[own.attendance]:'');
        box.querySelector('span').textContent=own?own.name+(own.companions?' · 동반 '+own.companions+'명':'')+' · 신청 내역 확인·수정':d.event.registrationOpen?'아직 신청하지 않았습니다 · 참석 신청하기':'온라인 신청이 마감되었습니다';
      }
    }catch{for(const box of eventBoxes)box.hidden=true}
  }
  // SITE-ADMIN-HUB-001 (2026-12-13): 헤더 「사이트관리」 → 이 마이페이지 「사이트관리」 탭. 선교회 머리글·바닥글은 그대로,
  // 메뉴는 에코디 공통 모듈(/shell/site-admin-hub.js)이 서버 권한으로 그린다. 이곳은 탭 표시 여부만 정한다.
  const adminTab=tabs.find(t=>t.dataset.myTab==='admin');
  window.addEventListener('ekodi:site-admin-hub',e=>{
    const d=e.detail||{};if(!adminTab||(d.subject&&d.subject!=='ekodimission'))return;
    const on=Number(d.count||0)>0||d.platformAdmin===true;
    adminTab.hidden=!on;
    if(!on){if(adminTab.getAttribute('aria-selected')==='true')select('notices');return;}
    if(new URL(location.href).searchParams.get('tab')==='admin')select('admin');
  });
  // SITE-ADMIN-HUB-ONCE-001 (2026-12-26): 「사이트관리」로 바로 열면 관리 메뉴가 준비될 때까지 한 가지 안내만 보인다.
  const opening=document.documentElement;
  if(opening.hasAttribute('data-my-opening')){
    const reveal=()=>opening.removeAttribute('data-my-opening');
    window.addEventListener('ekodi:site-mypage',reveal,{once:true});
    setTimeout(reveal,tokens().length?9000:1500);
  }
  setInterval(paintLive,30e3);
  window.addEventListener('ekodi:mission-auth-changed',()=>void refreshAuth());
  select(new URL(location.href).searchParams.get('tab')||'notices');
  paintLive();
  void refreshAuth();
  void loadMeeting();
})();
