(()=>{
  // Deployment sync: keep the published language-visibility contract aligned with ekodi-space assets.
  const sourceLocale='ko-KR';
  const christmasLocale=document.querySelector('[data-christmas-page]')?.dataset.christmasLocale||'';
  const christmasEnglish=christmasLocale==='en';
  const christmasChurch=document.querySelector('[data-christmas-page]')?.dataset.christmasSite==='church';
  const christmasT=(ko,en)=>christmasEnglish?en:ko;
  // Redirect legacy year anchors formerly embedded in the news page.
  if(location.pathname.replace(/\/+$/,'')==='/ekodimission/stories'&&/^#history-20\d{2}$/.test(location.hash)){
    location.replace('/ekodimission/history'+location.hash);
    return;
  }
  const localeStorageKey='ekodi_user_locale';
  const localeCookieKey='ekodi_locale';
  const languageRegistryUrl='/shell/language-registry.json';
  const languageStatusUrl='/api/i18n/v1/status?service=mission';
  const languageCatalogUrl=locale=>`/api/i18n/v1/catalog?service=mission&locale=${encodeURIComponent(locale)}`;
  const contract=Object.freeze({
    version:3,
    release:'language-visibility-v1',
    links:Object.freeze([
      Object.freeze({href:'/ekodimission/history',label:'연혁'}),
      Object.freeze({href:'/ekodimission#notices',label:'공지'}),
      Object.freeze({href:'/ekodimission/devotion',label:'묵상'}),
      Object.freeze({href:'/ekodimission#schedule',label:'일정'}),
      Object.freeze({href:'/ekodimission/live',label:'방송'}),
      Object.freeze({href:'/ekodimission/activities',label:'활동'}),
      Object.freeze({href:'/ekodimission/mission-trip',label:'선교여행'})
    ]),
    language:Object.freeze({
      sourceLocale,
      registry:languageRegistryUrl,
      status:languageStatusUrl,
      visibility:'published-only'
    })
  });
  window.EKODI_MISSION_NAVIGATION_CONTRACT=contract;
  const normalizedText=value=>String(value||'').replace(/\s+/g,' ').trim();
  const safeStorageGet=key=>{try{return localStorage.getItem(key)||''}catch{return''}};
  const readLocaleCookie=()=>{try{const prefix=`${localeCookieKey}=`;const item=document.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(prefix));return item?decodeURIComponent(item.slice(prefix.length)):''}catch{return''}};
  const persistLocale=locale=>{
    try{localStorage.setItem(localeStorageKey,locale)}catch{}
    try{document.cookie=`${localeCookieKey}=${encodeURIComponent(locale)}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`}catch{}
  };
  const languageNotice=message=>{
    let notice=document.querySelector('[data-mission-language-notice]');
    if(!notice){
      notice=document.createElement('div');
      notice.dataset.missionLanguageNotice='';
      notice.setAttribute('role','status');
      notice.setAttribute('aria-live','polite');
      document.body.append(notice);
    }
    notice.textContent=message;
    notice.hidden=false;
    clearTimeout(languageNotice.timer);
    languageNotice.timer=setTimeout(()=>{notice.hidden=true},3200);
  };
  const excludedTranslationNode=node=>{
    const parent=node?.parentElement;
    return !parent||Boolean(parent.closest('script,style,noscript,template,svg,code,pre,[data-mission-language-control],[data-auto-i18n-ignore]'));
  };
  const applyCatalogItems=items=>{
    if(!items||typeof items!=='object'||!document.body)return;
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())){
      if(excludedTranslationNode(node))continue;
      const original=String(node.nodeValue||''),key=normalizedText(original),translated=typeof items[key]==='string'?items[key].trim():'';
      if(!translated||translated===key)continue;
      const leading=original.match(/^\s*/)?.[0]||'',trailing=original.match(/\s*$/)?.[0]||'';
      node.nodeValue=`${leading}${translated}${trailing}`;
    }
    for(const element of document.querySelectorAll('[placeholder],[title],[aria-label],[alt]')){
      if(element.closest('[data-mission-language-control],[data-auto-i18n-ignore]'))continue;
      for(const name of ['placeholder','title','aria-label','alt']){
        const original=element.getAttribute(name);
        if(!original)continue;
        const translated=typeof items[normalizedText(original)]==='string'?items[normalizedText(original)].trim():'';
        if(translated&&translated!==original)element.setAttribute(name,translated);
      }
    }
  };
  function mountNavigation(){
    const nav=document.querySelector('[data-mission-nav]');
    if(!nav)return null;
    const primaryIndices=new Set([0,1,2,3,4,5]);
    const current=location.pathname.replace(/\/+$/,'')||'/';
    const link=item=>{
      const a=document.createElement('a');
      a.href=item.href;a.textContent=christmasEnglish?({연혁:'History',공지:'News',묵상:'Devotion',일정:'Schedule',방송:'Live',활동:'Activities','교회 홈':'Church home',예배:'Worship',함께하기:'Together'}[item.label]||item.label):item.label;
      const targetUrl=new URL(a.href,location.origin);
      const target=targetUrl.pathname.replace(/\/+$/,'')||'/';
      const isCurrent=targetUrl.hash?current===target&&targetUrl.hash===location.hash:current===target;
      if(isCurrent||
         (target==='/ekodimission/activities'&&current.startsWith('/ekodimission/activities/'))){
        a.setAttribute('aria-current','page');
      }
      return a;
    };
    const navItems=christmasChurch?[
      {href:'/church',label:'교회 홈'},{href:'/ekodichurch/devotion/',label:'묵상'},{href:'/ekodichurch/#worship',label:'예배'},{href:'/church/notices',label:'공지'},{href:'/church/schedule',label:'일정'},{href:'/ekodichurch/#together',label:'함께하기'}
    ]:contract.links;
    const links=navItems.map(link);
    const primary=links.filter((a,index)=>primaryIndices.has(index));
    const secondary=links.filter((a,index)=>!primaryIndices.has(index));
    const dropdown=(className,label,items)=>{
      const details=document.createElement('details');details.className=className;
      const summary=document.createElement('summary');summary.textContent=label;
      const contents=document.createElement('div');contents.className='mission-nav-menu';
      contents.append(...items.map(link));details.append(summary,contents);
      details.addEventListener('keydown',e=>{if(e.key==='Escape'){details.open=false;summary.focus()}});
      document.addEventListener('click',e=>{if(details.open&&!details.contains(e.target))details.open=false});
      return details;
    };
    const more=document.createElement('details');
    more.className='mission-nav-more';
    const summary=document.createElement('summary');
    summary.textContent=christmasT('더보기','More');
    summary.setAttribute('aria-label',christmasT('추가 메뉴 열기','Open more navigation'));
    const popup=document.createElement('div');
    popup.className='mission-nav-menu';
    popup.append(...secondary);
    more.append(summary,popup);
    more.addEventListener('keydown',event=>{if(event.key==='Escape'){more.open=false;summary.focus()}});
    document.addEventListener('click',event=>{if(more.open&&!more.contains(event.target))more.open=false});
    const mobile=dropdown('mission-nav-mobile','메뉴',contract.links);
    if(christmasChurch)mobile.querySelector('.mission-nav-menu').replaceChildren(...navItems.map(link));
    if(christmasEnglish)mobile.querySelector('summary').textContent='Menu';
    const language=document.createElement('label');
    language.className='mission-language';
    language.dataset.missionLanguageControl='';
    language.hidden=true;
    language.setAttribute('title','언어 선택');
    const select=document.createElement('select');
    select.setAttribute('aria-label','언어 선택');
    select.innerHTML='<option value="ko-KR">한국어</option>';
    language.append(select);
    nav.replaceChildren(...primary,...(secondary.length?[more]:[]),language);
    nav.insertBefore(mobile,language);
    return {nav,select};
  }
  // Keep the canonical Korean page and its accessible DOM free of English eyebrow text.
  // Create a label only for a published non-Korean locale before catalog translation.
  function syncDevotionEyebrow(locale){
    const heading=document.querySelector('main[data-mission-devotion] .dv-page-title');
    if(!heading)return;
    const old=heading.querySelector('[data-mission-devotion-eyebrow]');
    if(String(locale||'').toLowerCase().startsWith('ko')){old?.remove();return;}
    if(old)return;
    const eyebrow=document.createElement('small');
    eyebrow.dataset.missionDevotionEyebrow='';
    eyebrow.textContent='EKODI MISSION · DAILY DEVOTION';
    heading.insertBefore(eyebrow,heading.querySelector('h1'));
  }
  async function initLanguage(select){
    if(!select)return;
    // This single reviewed page has its own published locale scope. No global catalog override.
    if(christmasLocale){
      const control=select.closest('[data-mission-language-control]');if(control){control.hidden=false;control.title='한국어 / English';}
      select.setAttribute('aria-label','한국어 / English');
      select.replaceChildren(Object.assign(document.createElement('option'),{value:'ko-KR',textContent:'한국어'}),Object.assign(document.createElement('option'),{value:'en',textContent:'English'}));
      select.value=christmasEnglish?'en':'ko-KR';document.documentElement.lang=christmasEnglish?'en':'ko';
      select.addEventListener('change',()=>{const next=new URL(location.href);if(select.value==='en')next.searchParams.set('lang','en');else next.searchParams.delete('lang');location.assign(next.toString());});
      return;
    }
    try{
      const [registryResponse,statusResponse]=await Promise.all([
        fetch(languageRegistryUrl,{headers:{accept:'application/json'},cache:'no-store'}),
        fetch(languageStatusUrl,{headers:{accept:'application/json'},cache:'no-store'})
      ]);
      if(!registryResponse.ok||!statusResponse.ok)throw new Error('language_metadata_unavailable');
      const registry=await registryResponse.json();
      const status=await statusResponse.json();
      const languages=Array.isArray(registry.languages)?registry.languages:[];
      const published=new Set(Array.isArray(status.publishedLocales)?status.publishedLocales:[sourceLocale]);
      published.add(sourceLocale);
      const aliases=new Map();
      for(const item of languages){
        aliases.set(String(item.locale||'').toLowerCase(),item.locale);
        for(const alias of item.aliases||[])aliases.set(String(alias).toLowerCase(),item.locale);
      }
      const normalize=value=>aliases.get(String(value||'').trim().toLowerCase())||'';
      const available=languages.filter(item=>published.has(item.locale));
      if(!available.some(item=>item.locale===sourceLocale))available.unshift({locale:sourceLocale,short:'한국어',label:'한국어'});
      const languageControl=select.closest('[data-mission-language-control]');
      if(languageControl)languageControl.hidden=available.length<=1;
      select.replaceChildren(...available.map(item=>{
        const option=document.createElement('option');
        option.value=item.locale;
        option.textContent=item.short||item.label||item.locale;
        option.title=item.label||item.locale;
        return option;
      }));
      const params=new URL(location.href).searchParams;
      const requested=normalize(params.get('lang')||readLocaleCookie()||safeStorageGet(localeStorageKey)||navigator.language)||sourceLocale;
      const active=published.has(requested)?requested:sourceLocale;
      if(requested!==active){
        const cleanUrl=new URL(location.href);
        cleanUrl.searchParams.delete('lang');
        history.replaceState(history.state,'',cleanUrl);
        languageNotice('현재 제공되는 언어로 표시합니다.');
      }
      select.value=active;
      document.documentElement.lang=active;
      syncDevotionEyebrow(active);
      if(active!==sourceLocale){
        const catalogResponse=await fetch(languageCatalogUrl(active),{headers:{accept:'application/json'},cache:'no-store'});
        if(catalogResponse.ok){
          const catalog=await catalogResponse.json();
          applyCatalogItems(catalog.items||{});
        }
      }
      select.addEventListener('change',()=>{
        const next=select.value;
        if(!published.has(next)){select.value=active;return}
        persistLocale(next);
        const nextUrl=new URL(location.href);
        if(next===sourceLocale)nextUrl.searchParams.delete('lang');
        else nextUrl.searchParams.set('lang',next);
        location.assign(nextUrl.toString());
      });
    }catch{
      select.replaceChildren(Object.assign(document.createElement('option'),{value:sourceLocale,textContent:'한국어'}));
      select.value=sourceLocale;
      document.documentElement.lang=sourceLocale;
      syncDevotionEyebrow(sourceLocale);
    }
  }

  const MISSION_LOGIN='/auth/?site='+(christmasChurch?'church':'mission')+'&return_to='+encodeURIComponent(location.origin==='https://ekodi.kr'&&(location.pathname.startsWith('/ekodimission')||christmasLocale&&['/mission/christmas/2026','/church/christmas/2026'].includes(location.pathname))?location.href:'https://ekodi.kr/ekodimission');
  const CENTRAL_AUTH_KEY='sb-renzehysxirjilvdxacv-auth-token';
  const SUPABASE_ORIGIN='https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_PUBLIC_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  let verifiedToken='',authGeneration=0;
  const safeRead=(storage,key)=>{try{return storage.getItem(key)||''}catch{return''}};
  // Same finder as /shell/site-admin-hub.js: any (chunk-suffixed) central session key, nested shapes, unexpired.
  const centralSession=()=>(()=>{const re=/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;const out=[];for(const store of [localStorage,sessionStorage]){try{for(let i=0;i<store.length;i++){const k=store.key(i)||'';if(!re.test(k))continue;try{const raw=JSON.parse(store.getItem(k)||'null');const s=raw?.currentSession||raw?.session||raw;if(s?.access_token&&!(Number(s.expires_at)&&Number(s.expires_at)*1000<=Date.now()+15000))out.push(s)}catch{}}}catch{}}return out})()[0]||null;
  const candidateTokens=()=>[safeRead(sessionStorage,'ekodi-auth-token'),centralSession()?.access_token||'',window.EKODI_MY_AUTH?.getAccessToken?.()||''].filter((value,index,all)=>value&&all.indexOf(value)===index);
  function normalizeMissionFooter(){
    let footer=document.querySelector('.site-footer');
    if(!footer){
      // Dynamic photo/archive pages also inherit the same public footer.
      footer=document.createElement('footer');
      footer.className='site-footer';
      const content=document.createElement('div'),name=document.createElement('strong');
      const description=document.createElement('p'),meta=document.createElement('p');
      meta.className='footnote';
      content.append(name,description);
      footer.append(content,meta);
      document.body.append(footer);
    }
    const brand=footer.querySelector('strong');
    const description=footer.querySelector('div > p');
    const meta=footer.querySelector('.footnote');
    if(brand)brand.textContent=christmasChurch?christmasT('에코디교회','EKODI Church'):christmasT('에코디선교회','EKODI Mission');
    if(description)description.textContent=christmasChurch?christmasT('말씀으로 삶을 읽고 함께 살아내는 공동체.','A community living out the Word together.'):christmasT('말씀으로 만나고, 식탁으로 연결하며, 이웃과 함께하는 선교.','Meeting through the Word, connecting at the table, and serving alongside our neighbors.');
    if(meta)meta.textContent='EKODI MISSION · ekodi.kr/ekodimission';
    if(christmasChurch&&meta)meta.textContent='EKODI CHURCH · ekodi.kr/church';
  }
  function mountDevotionAuthNextToAdmin(authRow, devotion){
    const renderer=devotion.querySelector('[data-ekodi-devotion]');
    if(!renderer)return;
    const mount=()=>{
      const adminBar=renderer.querySelector('.dv-adminbar');
      if(!adminBar)return false;
      let tools=renderer.querySelector('[data-mission-devotion-tools]');
      if(!tools){
        tools=document.createElement('div');
        tools.className='mission-devotion-tools';
        tools.dataset.missionDevotionTools='';
        // The existing admin controls keep their event handlers and their detail
        // views remain immediately beneath this common row.
        adminBar.before(tools);
      }
      tools.append(adminBar,authRow);
      return true;
    };
    // The shared devotional renderer is a module and usually mounts after this
    // deferred shell. Observe only until its own lower admin row appears.
    if(mount())return;
    const observer=new MutationObserver(()=>{
      if(mount())observer.disconnect();
    });
    observer.observe(renderer,{childList:true});
  }
  function mountMissionAuth(){
    const devotion=document.querySelector('main[data-mission-devotion]');
    const target=devotion||document.querySelector('.mission-site-header');
    if(!target)return null;
    const row=document.createElement('div');
    row.className='mission-auth-actions';
    row.dataset.autoI18nIgnore='';
    row.setAttribute('aria-label',christmasT('로그인 상태','Sign-in status'));
    // Signed-in account label doubles as the way into the mission mypage.
    const state=document.createElement('a');state.href='/ekodimission/my/';
    state.className='mission-auth-state';state.dataset.missionAuthState='';
    state.setAttribute('role','status');state.setAttribute('aria-live','polite');
    state.textContent='';
    state.hidden=true;
    const login=document.createElement('a');login.href=MISSION_LOGIN;
    login.className='mission-auth-button';login.textContent=christmasT('로그인','Sign in');
    const logout=document.createElement('button');logout.type='button';
    logout.className='mission-auth-button mission-auth-logout';logout.hidden=true;logout.textContent=christmasT('로그아웃','Sign out');
    // MISSION-HEADER-ADMIN-001 (owner 2026-12-13): 권한이 서버에서 확인된 계정에게만 「사이트관리」·「플랫폼관리(2026-12-19 전체관리에서 이름 변경, 새 창)」를 보인다(화면 표시용).
    const siteAdmin=document.createElement('a');siteAdmin.className='mission-auth-button mission-admin-link';siteAdmin.hidden=true;
    siteAdmin.dataset.missionAdmin='site';siteAdmin.textContent=christmasT('사이트관리','Site admin');
    const platformAdmin=document.createElement('a');platformAdmin.className='mission-auth-button mission-admin-link';platformAdmin.hidden=true;
    platformAdmin.dataset.missionAdmin='platform';platformAdmin.textContent=christmasT('플랫폼관리','Platform admin');
    platformAdmin.href=MISSION_PLATFORM_ADMIN;platformAdmin.target='_blank';platformAdmin.rel='noopener';
    row.append(state,siteAdmin,platformAdmin,login,logout);
    target.append(row);
    if(devotion)mountDevotionAuthNextToAdmin(row,devotion);
    return {state,login,logout,siteAdmin,platformAdmin};
  }
  const MISSION_PLATFORM_ADMIN='/auth/?site=admin&direct=1&return_to='+encodeURIComponent('https://ekodi.kr/admin/');
  const missionAuthUi=mountMissionAuth();
  // 교회 성탄 페이지(/church/…)는 에코디교회 사이트관리로, 나머지는 에코디선교회 사이트관리로 연결한다.
  const missionAdminSubject=()=>/^\/(?:church|ekodichurch)(?:\/|$)/.test(location.pathname)?'ekodichurch':'ekodimission';
  let adminGeneration=0;
  function hideMissionAdmin(){if(!missionAuthUi)return;missionAuthUi.siteAdmin.hidden=true;missionAuthUi.platformAdmin.hidden=true;missionAuthUi.siteAdmin.parentElement?.classList.remove('has-admin');}
  async function refreshMissionAdmin(token){
    const epoch=++adminGeneration;hideMissionAdmin();if(!missionAuthUi)return;
    // 사이트 권한 판정은 EKODI 중앙(Supabase) 세션 토큰을 쓴다. 없으면 확인된 토큰으로 한 번 시도한다.
    const tokens=[centralSession()?.access_token||'',token].filter((v,i,a)=>v&&a.indexOf(v)===i);
    for(const t of tokens){
      try{
        const response=await fetch('/workspace-api/v1/site-chrome/access?subject_key='+missionAdminSubject(),{headers:{authorization:'Bearer '+t,accept:'application/json'},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)});
        if(!response.ok)continue;
        const data=await response.json().catch(()=>null);if(!data||epoch!==adminGeneration)return;
        // 공용 계정 메뉴(unified-user-auth)가 같은 헤더에 이미 그렸으면 중복으로 보이지 않는다.
        const shared=document.querySelector('[data-ekodi-unified-auth] [data-ekodi-auth-action="site-admin"],[data-ekodi-unified-auth] [data-ekodi-auth-action="platform-admin"]');
        const adminUrl=data.canManage===true&&typeof data.adminUrl==='string'&&data.adminUrl.startsWith('/')&&!data.adminUrl.startsWith('//')?data.adminUrl:'';
        if(adminUrl&&!shared&&!location.pathname.startsWith(adminUrl)){missionAuthUi.siteAdmin.href=adminUrl;missionAuthUi.siteAdmin.hidden=false;}
        if(data.platformAdmin===true&&!shared)missionAuthUi.platformAdmin.hidden=false;
        missionAuthUi.siteAdmin.parentElement?.classList.toggle('has-admin',!missionAuthUi.siteAdmin.hidden||!missionAuthUi.platformAdmin.hidden);
        return;
      }catch{}
    }
  }
  function missionAccountLabel(value){
    const raw=String(value||'').trim();
    const alias=/^identity\+([a-z0-9_-]+)\.[^@\s]+@ekodi\.kr$/i.exec(raw);
    if(alias){
      const labels={kakao:'카카오 계정',naver:'네이버 계정',google:'Google 계정',apple:'Apple 계정',daum:'다음 계정'};
      return labels[alias[1].toLowerCase()]||'연결 계정';
    }
    const local=raw.includes('@')?raw.split('@')[0]:raw;
    const name=local||'내 계정';
    return name.length>16?name.slice(0,15)+'…':name;
  }
  function paintMissionAuth(status,account=''){
    if(!missionAuthUi)return;
    const authenticated=status==='in';
    missionAuthUi.state.textContent=authenticated?missionAccountLabel(account):'';
    missionAuthUi.state.title=authenticated?'로그인 아이디: '+missionAccountLabel(account):'';
    if(christmasEnglish&&authenticated)missionAuthUi.state.title='Signed in as: '+missionAccountLabel(account);
    missionAuthUi.state.hidden=!authenticated;
    missionAuthUi.login.hidden=authenticated;
    missionAuthUi.logout.hidden=!authenticated;
    if(!authenticated){++adminGeneration;hideMissionAdmin();}
  }
  async function refreshMissionAuth(){
    const epoch=++authGeneration;
    paintMissionAuth('checking');
    let unavailable=false;
    for(const token of candidateTokens()){
      try{
        const response=await fetch('/ekodimission/board/api/me',{headers:{authorization:'Bearer '+token,accept:'application/json'},cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(6500)});
        if(!response.ok){if(response.status>=500)unavailable=true;continue}
        const data=await response.json();
        if(data.authenticated===true){
          if(epoch!==authGeneration)return '';
          verifiedToken=token;paintMissionAuth('in',data.account);void refreshMissionAdmin(token);
          window.dispatchEvent(new Event('ekodi:mission-auth-changed'));
          return verifiedToken;
        }
      }catch{unavailable=true}
    }
    if(epoch!==authGeneration)return '';
    verifiedToken='';paintMissionAuth(unavailable?'unavailable':'out');
    window.dispatchEvent(new Event('ekodi:mission-auth-changed'));
    return '';
  }
  async function missionLogout(){
    const platform=safeRead(sessionStorage,'ekodi-auth-token');
    const supabase=centralSession();
    // Revoke local capability and navigation immediately, before remote sign-out.
    verifiedToken='';++authGeneration;
    for(const store of [sessionStorage,localStorage]){
      try{for(const k of Object.keys(store))if(/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/.test(k))store.removeItem(k)}catch{}
      try{store.removeItem('ekodi-auth-token')}catch{}
    }
    paintMissionAuth('out');
    if(missionAuthUi)missionAuthUi.logout.disabled=true;
    window.dispatchEvent(new Event('ekodi:auth-logout'));
    window.dispatchEvent(new Event('ekodi:mission-auth-changed'));
    try{
      if(platform)await fetch('/api/logout',{method:'POST',
        headers:{authorization:'Bearer '+platform},credentials:'same-origin',
        signal:AbortSignal.timeout(5000)}).catch(()=>null);
      if(supabase?.access_token)await fetch(SUPABASE_ORIGIN+'/auth/v1/logout',{method:'POST',
        headers:{apikey:SUPABASE_PUBLIC_KEY,authorization:'Bearer '+supabase.access_token},
        signal:AbortSignal.timeout(5000)}).catch(()=>null);
    }finally{if(missionAuthUi)missionAuthUi.logout.disabled=false}
  }
  missionAuthUi?.logout.addEventListener('click',()=>{void missionLogout()});
  // Self-owned profile data is fetched only after a member explicitly starts a
  // per-event application. Return the minimum local form projection; never cache it.
  async function missionApplicationContact(){
    const accessToken=verifiedToken;
    if(!accessToken)throw new Error('로그인 후 회원정보로 신청할 수 있습니다.');
    const getSelf=async rpc=>{
      const response=await fetch(SUPABASE_ORIGIN+'/rest/v1/rpc/'+rpc,{
        method:'POST',headers:{authorization:'Bearer '+accessToken,apikey:SUPABASE_PUBLIC_KEY,
          'content-type':'application/json','cache-control':'no-store'},
        body:'{}',cache:'no-store',signal:AbortSignal.timeout(9000)
      });
      if(!response.ok)throw new Error('회원정보를 불러오지 못했습니다. 직접 입력해 주세요.');
      return response.json();
    };
    const [profile,contact]=await Promise.all([
      getSelf('get_my_public_profile'),getSelf('get_my_identity_share_config')
    ]);
    if(!verifiedToken||verifiedToken!==accessToken)throw new Error('로그인 상태가 변경되었습니다. 다시 확인해 주세요.');
    return Object.freeze({
      name:String(profile?.display_name||'').trim().slice(0,80),
      phone:String(contact?.phone||'').trim().slice(0,40),
      email:String(contact?.email||'').trim().slice(0,254)
    });
  }
  window.EKODIMissionAuth=Object.freeze({loginUrl:MISSION_LOGIN,getToken:()=>verifiedToken,refresh:refreshMissionAuth,logout:missionLogout,
    applicationContact:missionApplicationContact});
  normalizeMissionFooter();
  void refreshMissionAuth();
  window.addEventListener('ekodi:auth-success',()=>{void refreshMissionAuth()});
  window.addEventListener('focus',()=>{void refreshMissionAuth()});
  window.addEventListener('pageshow',()=>{void refreshMissionAuth()});
  window.addEventListener('storage',event=>{if(/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/.test(String(event.key||''))||event.key===null)void refreshMissionAuth()});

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

  // Share only publicly visible activity pages and public archive rows.
  function mountMissionShares(){
    const buttonFor=(where,url,title,date='',action='자세히 보기')=>{
      if(!where)return;
      let button=where.querySelector('[data-mission-share-button]');
      if(button){Object.assign(button.dataset,{shareUrl:url,shareTitle:title,shareDate:date,shareAction:action});return}
      button=document.createElement('button');
      button.type='button';button.className='mission-share-button';
      button.dataset.missionShareButton='';Object.assign(button.dataset,{shareUrl:url,shareTitle:title,shareDate:date,shareAction:action});
      button.textContent='공유하기';button.setAttribute('aria-label',title+' 공유하기');
      const notice=document.createElement('span');
      notice.className='mission-share-note';notice.setAttribute('role','status');
      button.addEventListener('click',async()=>{
        const message=formatActivityShare('에코디선교회',button.dataset.shareTitle,button.dataset.shareDate,button.dataset.shareUrl,button.dataset.shareAction);
        if(navigator.share){
          try{await navigator.share({text:message});return}
          catch(error){if(error.name==='AbortError')return}
        }
        try{await navigator.clipboard.writeText(message);notice.textContent='링크 복사됨'}
        catch{
          let field=where.querySelector('.mission-share-fallback');
          if(!field){
            field=document.createElement('textarea');field.rows=3;field.className='mission-share-fallback';
            field.setAttribute('aria-label','공유 링크');where.append(field);
          }
          field.value=message;field.focus();field.select();
          try{
            if(document.execCommand('copy')){notice.textContent='링크 복사됨';field.remove()}
            else notice.textContent='선택한 링크를 복사하세요.';
          }catch{notice.textContent='선택한 링크를 복사하세요.'}
        }
      });
      where.append(button,notice);
    };
    const hashTitle=value=>{
      let hash=2166136261;
      for(const character of value){hash=Math.imul(hash^character.codePointAt(0),16777619)}
      return (hash>>>0).toString(36);
    };
    const renderRows=()=>{
      document.querySelectorAll('.mission-activity-row').forEach(row=>{
        const title=row.querySelector('h3')?.textContent?.trim()||'에코디선교회 활동';
        const date=row.dataset.meetingDate||row.querySelector('time')?.getAttribute('datetime')||'';
        let url='';
        if(row.dataset.meetingDate){
          url=location.origin+'/ekodimission/activities?meeting='+encodeURIComponent(date)+'#saturday-'+date;
        }else{
          if(!row.id)row.id='mission-activity-'+(row.dataset.activityKey||date.replace(/[^0-9]/g,'')+'-'+hashTitle(title));
          url=location.origin+'/ekodimission/activities#'+row.id;
        }
        let actions=row.querySelector('.mission-activity-row-actions');
        if(!actions){actions=document.createElement('div');actions.className='mission-activity-row-actions';row.append(actions)}
        buttonFor(actions,url,title,date,'자세히 보기');
      });
    };
    renderRows();
    let targetId='';
    try{targetId=decodeURIComponent(location.hash.slice(1))}catch{}
    if(targetId&&targetId.startsWith('mission-activity-')){
      document.getElementById(targetId)?.scrollIntoView({block:'center'});
    }
    const historyList=document.querySelector('[data-saturday-history-list]');
    if(historyList)new MutationObserver(renderRows).observe(historyList,{childList:true});
    const meeting=document.querySelector('[data-mission-saturday]');
    if(meeting){
      const slot=meeting.querySelector('.mission-saturday-feedback-head')||meeting.querySelector('.activity-copy');
      const update=()=>{
        const date=meeting.dataset.meetingDate;
        if(date)buttonFor(slot,location.origin+'/ekodimission?meeting='+encodeURIComponent(date)+'#saturday','토요모임',date,'신청하기');
      };
      new MutationObserver(update).observe(meeting,{attributes:true,attributeFilter:['data-meeting-date']});
      update();
    }
    if(/^\/ekodimission\/(?:activities\/|apply\/)/.test(location.pathname)||document.body.hasAttribute('data-activity-archive')){
      // Event templates use different hero variants; every public activity needs a share action.
      const hero=document.querySelector('main .sub-hero,main .event-hero,main .open-table-hero,main .event-intro,main > section:first-of-type')||document.querySelector('main');
      if(hero&&!hero.querySelector('[data-share-event], [data-mission-share-button]')){
        const slot=document.createElement('div');slot.className='mission-share-detail';
        // Preserve the two-column event hero and reuse existing event share controls.
        const host=hero.querySelector('.open-table-copy')||hero;
        host.append(slot);
        buttonFor(slot,location.origin+location.pathname,hero.querySelector('h1')?.textContent?.trim()||document.title,hero.querySelector('time[datetime]')?.getAttribute('datetime')||'',document.querySelector('[data-event-application]')?'신청하기':'자세히 보기');
      }
    }
  }
  // The Mission public shell owns navigation; the shared EKODI footer only
  // adds site-scoped visit statistics to its existing native footer. Keep the
  // serialized public HTML unchanged for the Mission ownership contract.
  function mountNativeFooterTraffic(){
    if(!/^\/ekodimission(?:\/|$)/.test(location.pathname))return;
    document.documentElement.dataset.ekodiShellSurface='public';
    if(window.__EKODI_USER_UI_FOOTER_BOOTED||document.querySelector('script[data-mission-footer-traffic]'))return;
    const beacon=document.createElement('script');
    beacon.src='https://ekodi.kr/shell/native-visit-beacon.js';
    beacon.async=false;
    beacon.dataset.missionFooterBeacon='shared';
    document.head.append(beacon);
    const script=document.createElement('script');
    script.src='https://ekodi.kr/shell/user-ui-footer.js';
    script.async=false;
    script.dataset.missionFooterTraffic='shared';
    document.head.append(script);
  }
  mountNativeFooterTraffic();
  mountMissionShares();

  const mounted=mountNavigation();
  void initLanguage(mounted?.select);
  // Private staff link: the platform API determines authority, never local UI state.
  let presenceCheck=0;
  async function checkPresenceStaff(){
    const version=++presenceCheck;
    const nav=mounted?.nav;
    if(!nav)return;
    nav.querySelectorAll('[data-mission-presence-admin]').forEach(item=>item.remove());
    let token='';
    try{token=sessionStorage.getItem('ekodi-auth-token')||window.EKODI_MY_AUTH?.getAccessToken?.()||''}catch{}
    if(!token)return;
    try{
      const response=await fetch('https://renzehysxirjilvdxacv.supabase.co/functions/v1/presence-attendance-api?tenant=ekodimission',{
        headers:{authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(7000)
      });
      if(!response.ok||version!==presenceCheck)return;
      const link=document.createElement('a');
      link.href='/ekodimission/presence';
      link.textContent='현장 출결';
      link.dataset.missionPresenceAdmin='';
      (nav.querySelector('.mission-nav-more .mission-nav-menu')||nav).append(link);
      const mobileMenu=nav.querySelector('.mission-nav-mobile .mission-nav-menu');
      if(mobileMenu)mobileMenu.append(link.cloneNode(true));
    }catch{}
  }
  void checkPresenceStaff();
  window.addEventListener('ekodi:auth-success',()=>void checkPresenceStaff());
  window.addEventListener('ekodi:auth-logout',()=>void checkPresenceStaff());
  window.addEventListener('focus',()=>void checkPresenceStaff());
  // Activity public pages hydrate editorial updates without adding a second site shell.
  const activityPage=location.pathname.replace(/\/+$/,'');
  if(activityPage==='/ekodimission/activities'||activityPage.startsWith('/ekodimission/activities/')||activityPage.startsWith('/ekodimission/apply/')){
    const script=document.createElement('script');
    script.src='/ekodimission/assets/activity-editor.js';
    script.defer=true;
    document.head.append(script);
  }
})();