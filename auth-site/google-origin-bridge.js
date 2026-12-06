(()=>{
  'use strict';
  const CLIENT_IDS=Object.freeze({
    production:'483044030492-ej1ie2boa4e01lglm75e9q1r6m25pkp2.apps.googleusercontent.com',
    staging:'483044030492-j9dml7tsb7vq4a4ud041ttctavlgdskg.apps.googleusercontent.com',
    development:'483044030492-qvk96u0rvptsshat0pi8g522puq9ju16.apps.googleusercontent.com',
  });
  const runtime=(()=>{
    const host=location.hostname.toLowerCase();
    if(host==='ekodi.kr')return{environment:'production',targetOrigin:'https://ekodi.kr'};
    if(host==='ekodi-shared-site-staging.ekodi-development.workers.dev')return{environment:'staging',targetOrigin:location.origin};
    if(host==='ekodi-platform-development.ekodi-development.workers.dev'||host==='localhost'||host==='127.0.0.1')return{environment:'development',targetOrigin:location.origin};
    return{environment:'unsupported',targetOrigin:''};
  })();
  const EXPECTED_CLIENT=CLIENT_IDS[runtime.environment]||'';
  const TARGET_ORIGIN=runtime.targetOrigin;
  const params=new URLSearchParams(location.search);
  const waitMode=params.get('wait')==='1';
  const status=document.getElementById('status');
  const host=document.getElementById('googleButton');
  let readyTimer=0;
  let waitTimeout=0;
  let started=false;
  const fail=message=>{status.textContent=message;status.dataset.state='error'};
  const validRequest=(clientId,nonce,state)=>/^[a-f0-9]{48}$/i.test(nonce)&&/^[a-zA-Z0-9._-]{12,160}$/.test(state)&&clientId===EXPECTED_CLIENT;
  if(!window.opener){fail('인증을 시작한 EKODI 창을 찾을 수 없습니다.');return}

  const finishReady=()=>{
    if(readyTimer){clearInterval(readyTimer);readyTimer=0}
    if(waitTimeout){clearTimeout(waitTimeout);waitTimeout=0}
    window.removeEventListener('message',onStartMessage);
  };
  // Owner report 2026-12-06: when the main window signs in without needing this
  // pre-opened popup (existing Google session), the popup used to sit on
  // "waiting" forever. Close it once the opener has left the /auth page.
  const waitStartedAt=Date.now();
  let sawAuthPage=false;
  const closeIfOpenerMovedOn=()=>{
    if(started)return false;
    let path='';
    try{path=String(window.opener?.location?.pathname||'')}catch{return false}
    if(!path)return false;
    const onAuth=/^\/auth\/?$/.test(path);
    if(onAuth){sawAuthPage=true;return false}
    if(sawAuthPage||Date.now()-waitStartedAt>6000){finishReady();status.textContent='EKODI 창에서 로그인이 끝났습니다. 이 창은 닫힙니다.';setTimeout(()=>window.close(),300);return true}
    return false;
  };
  const notifyReady=()=>{if(closeIfOpenerMovedOn())return;try{window.opener.postMessage({type:'ekodi-google-origin-bridge-ready'},TARGET_ORIGIN)}catch{}};
  const startGoogle=(clientId,nonce,state)=>{
    if(started)return;
    if(!validRequest(clientId,nonce,state)){finishReady();fail('유효하지 않은 인증 요청입니다. 창을 닫고 다시 시도해 주세요.');return}
    started=true;finishReady();
    const boot=()=>{
      if(!window.google?.accounts?.id){setTimeout(boot,80);return}
      try{
        google.accounts.id.initialize({client_id:clientId,nonce,auto_select:false,use_fedcm_for_button:false,button_auto_select:false,ux_mode:'popup',context:'signin',callback:response=>{
          if(!response?.credential){fail('Google 인증이 완료되지 않았습니다.');return}
          window.opener.postMessage({type:'ekodi-google-origin-bridge',state,nonce,credential:response.credential},TARGET_ORIGIN);
          status.textContent='인증이 완료되었습니다. EKODI로 돌아갑니다.';
          setTimeout(()=>window.close(),120);
        }});
        host.replaceChildren();
        google.accounts.id.renderButton(host,{type:'standard',theme:'outline',size:'large',text:'continue_with',shape:'rectangular',logo_alignment:'left',width:320});
        status.textContent='Google 계정 선택창을 여는 중입니다. 열리지 않으면 아래 버튼을 눌러 주세요.';
        try{
          google.accounts.id.prompt(notification=>{
            const notDisplayed=Boolean(notification?.isNotDisplayed?.());
            const skipped=Boolean(notification?.isSkippedMoment?.());
            if(notDisplayed||skipped)status.textContent='Google 계정 선택창이 자동으로 열리지 않았습니다. 아래 버튼을 눌러 주세요.';
          });
        }catch(error){console.warn('google prompt fallback',error);status.textContent='아래 Google 버튼을 눌러 계정을 선택해 주세요.'}
      }catch(error){console.error('google origin bridge',error);fail('Google 인증을 준비하지 못했습니다. 다시 시도해 주세요.')}
    };
    boot();
  };
  function onStartMessage(event){
    if(event.origin!==TARGET_ORIGIN||event.source!==window.opener)return;
    const data=event.data||{};
    if(data.type==='ekodi-google-origin-bridge-dismiss'){if(!started){finishReady();status.textContent='EKODI 창에서 로그인이 끝났습니다. 이 창은 닫힙니다.';setTimeout(()=>window.close(),200)}return}
    if(data.type!=='ekodi-google-origin-bridge-start')return;
    startGoogle(String(data.clientId||'').trim(),String(data.nonce||'').trim(),String(data.state||'').trim());
  }

  if(waitMode){
    status.textContent='EKODI 관리자 인증 요청을 기다리고 있습니다.';
    window.addEventListener('message',onStartMessage);
    notifyReady();
    readyTimer=setInterval(notifyReady,250);
    // Owner report 2026-12-07: the EKODI window can finish signing in by itself
    // (existing Google/EKODI session) after it stayed on /auth for more than 15s.
    // Stopping the watcher at 15s left this popup stuck on a timeout error. Keep
    // watching the opener and close as soon as it leaves /auth; only report an
    // error when the opener is really gone or the long watch expires.
    waitTimeout=setTimeout(()=>{
      if(started||closeIfOpenerMovedOn())return;
      if(readyTimer){clearInterval(readyTimer);readyTimer=0}
      status.textContent='EKODI 창에서 로그인을 진행하고 있습니다. 로그인이 끝나면 이 창은 자동으로 닫힙니다.';
      const watchStartedAt=Date.now();
      const watcher=setInterval(()=>{
        if(started){clearInterval(watcher);return}
        let openerGone=false;try{openerGone=!window.opener||window.opener.closed}catch{}
        if(openerGone){clearInterval(watcher);finishReady();fail('인증을 시작한 EKODI 창이 닫혔습니다. 이 창을 닫아 주세요.');return}
        sawAuthPage=true;
        if(closeIfOpenerMovedOn()){clearInterval(watcher);return}
        notifyReady();
        if(Date.now()-watchStartedAt>600000){clearInterval(watcher);finishReady();fail('관리자 인증 연결 시간이 초과되었습니다. 창을 닫고 다시 시도해 주세요.')}
      },500);
    },15000);
    return;
  }

  startGoogle(String(params.get('client_id')||'').trim(),String(params.get('nonce')||'').trim(),String(params.get('state')||'').trim());
})();
