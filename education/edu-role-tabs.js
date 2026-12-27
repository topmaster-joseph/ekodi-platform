/* Role-aware EKODI Education home: view-only navigation, never authorization. */
(() => {
  'use strict';
  const main=document.querySelector('main.visual-home');
  if(!main)return;
  const tabs=[
    ['mine','나의 배움'],['explore','배움찾기'],['courses','교육과정'],
    ['link','교육·학습 연계'],['community','커뮤니티'],['support','교육지원']
  ];
  const nav=document.createElement('nav');
  nav.className='edu-tabs';
  nav.setAttribute('aria-label','교육서비스 탭');
  const buttons=new Map();
  for(const [id,label] of tabs){
    const button=document.createElement('button');
    button.type='button';button.textContent=label;
    button.dataset.eduTarget=id;button.setAttribute('aria-pressed','false');
    nav.append(button);buttons.set(id,button);
  }
  main.prepend(nav);
  const service=document.querySelector('.visual-services');
  if(service){service.classList.add('edu-service-panel');main.insertBefore(service,document.querySelector('#learningCommunity'));}
  const groups={
    mine:['.my-learning-section','#today'],
    explore:['.hero','.discover-section','.paths-section'],
    courses:['.edu-service-panel','.visual-banners','section[aria-labelledby="areasTitle"]'],
    link:['#education-learning-bridge'],
    community:['#learningCommunity'],
    support:['#resources']
  };
  const managed=[];
  for(const [tab,selectors] of Object.entries(groups)){
    for(const selector of selectors){
      const el=document.querySelector(selector);
      if(el){el.dataset.eduPanel=tab;managed.push(el);}
    }
  }
  const heroHeading=document.querySelector('#heroTitle');
  const guestSummary=document.createElement('p');
  guestSummary.className='edu-guest-summary';
  guestSummary.textContent='입시·진학, AI 실습교육, 학습·유학, 연구지원과 지역 평생교육을 한곳에서 안내합니다. 위의 교육과정 탭에서 이용할 서비스를 확인하세요.';
  document.querySelector('.hero-copy')?.append(guestSummary);
  let active='explore';
  let authenticated=false;
  let resolved=false;
  const tabFromHash=()=>{
    const hash=location.hash.slice(1);
    const target=hash?document.getElementById(hash):null;
    return target?.closest('[data-edu-panel]')?.dataset.eduPanel||null;
  };
  function paint(){
    const visibleTabs=authenticated?tabs.map(t=>t[0]):['explore','courses','link','community','support'];
    if(!visibleTabs.includes(active))active=authenticated?'mine':'explore';
    for(const [id,button] of buttons){
      button.hidden=!visibleTabs.includes(id);
      const selected=id===active;
      button.setAttribute('aria-pressed',String(selected));
      button.classList.toggle('is-active',selected);
    }
    for(const el of managed){
      const show=resolved && el.dataset.eduPanel===active &&
        (authenticated || !['mine'].includes(el.dataset.eduPanel));
      el.hidden=!show;
    }
    document.body.dataset.eduView=authenticated?'member':resolved?'guest':'pending';
    nav.hidden=!resolved;
    document.querySelector('.visual-sidebar')?.setAttribute('hidden','');
    if(heroHeading)heroHeading.textContent=authenticated?'오늘의 배움이 내일의 삶을 바꿉니다.':'누구나 배울 수 있는 EKODI Education';
    guestSummary.hidden=authenticated;
  }
  // 탭 줄은 상단 헤더 바로 아래에 고정(sticky). 헤더 높이는 기기·로그인 상태마다 달라 실제 높이를 잰다.
  // 숨은 대체 헤더(높이 0)도 sticky라서, 실제로 보이는 고정 헤더 중 가장 아래 경계를 쓴다.
  function headerOffset(){
    let bottom=0;
    for(const h of document.querySelectorAll('header')){
      if(h.closest('main'))continue;
      const pos=getComputedStyle(h).position;const r=h.getBoundingClientRect();
      if((pos==='sticky'||pos==='fixed')&&r.height>0&&r.top<=1)bottom=Math.max(bottom,r.bottom);
    }
    return Math.max(0,Math.round(bottom));
  }
  function syncStickyTop(){document.documentElement.style.setProperty('--edu-tabs-top',headerOffset()+'px');}
  addEventListener('resize',syncStickyTop,{passive:true});
  addEventListener('scroll',()=>{if(!syncStickyTop.raf)syncStickyTop.raf=requestAnimationFrame(()=>{syncStickyTop.raf=0;syncStickyTop();});},{passive:true});
  function activate(id,scroll=true){
    if(!buttons.has(id))return;
    active=id;paint();syncStickyTop();
    const btn=buttons.get(id);if(btn&&nav.scrollWidth>nav.clientWidth)nav.scrollTo({left:Math.max(0,btn.offsetLeft-nav.offsetLeft-12),behavior:'smooth'});
    if(!scroll)return;
    // 선택한 탭의 첫 내용이 고정된 탭 줄 바로 아래에서 시작하도록 스크롤한다.
    const first=managed.find(el=>!el.hidden&&el.dataset.eduPanel===id);
    if(!first)return;
    const top=first.getBoundingClientRect().top+scrollY-headerOffset()-nav.offsetHeight-8;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({top:Math.max(0,top),behavior:reduce?'auto':'smooth'});
  }
  nav.addEventListener('click',event=>{
    const button=event.target.closest('button[data-edu-target]');
    if(button)activate(button.dataset.eduTarget);
  });
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[href^="#"]');
    if(!link)return;
    const section=document.querySelector(link.getAttribute('href'));
    const tab=section?.closest('[data-edu-panel]')?.dataset.eduPanel;
    if(tab)activate(tab,false);
  });
  window.addEventListener('hashchange',()=>{
    const tab=tabFromHash();if(tab)activate(tab,false);
  });
  document.addEventListener('ekodi-edu-session',event=>{
    authenticated=Boolean(event.detail?.authenticated);
    resolved=true;
    active=tabFromHash()||(authenticated?'mine':'explore');
    paint();
  });
  // Auth may resolve before this deferred script executes.
  if(window.EKODI_EDU_SESSION){authenticated=Boolean(window.EKODI_EDU_SESSION.authenticated);resolved=true;active=tabFromHash()||(authenticated?'mine':'explore');}
  paint();syncStickyTop();
  // If the optional remote auth module fails to initialize, keep public guidance usable.
  window.addEventListener('load',()=>{
    if(!resolved){resolved=true;authenticated=false;active='explore';paint();}
  },{once:true});
})();