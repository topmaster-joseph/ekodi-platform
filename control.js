(() => {
  'use strict';
  // Only apply the compact presentation when framed by the same-origin /admin page.
  // Authorization is still enforced by the existing Control APIs.
  if(window.parent!==window&&new URLSearchParams(location.search).get('embedded')==='admin'){
    try{
      const parentLocation=window.parent.location;
      if(parentLocation.origin===location.origin&&/^\/admin(?:\/|$)/.test(parentLocation.pathname)){
        document.documentElement.dataset.ekodiControlEmbedded='admin';
        document.querySelectorAll('a[href="/admin/"]').forEach(link=>link.target='_top');
      }
    }catch{ /* Third-party framing is never a supported embedded presentation. */ }
  }

  const API='https://ekodi.kr';
  const TOKEN_KEY='ekodi-auth-token';
  const HISTORY_KEY='ekodi-admin-command-history-v1';
  const CONTROL_STATE='ekodi-control-state-v1';
  const AGENTS=[
    ['ekodi','EKODI Core','orchestrator'],
    ['chatgpt','ChatGPT','AI'],
    ['genspark','Genspark','external agent'],
    ['gemini','Gemini','AI'],
    ['claude','Claude','AI'],
    ['qwen','Qwen','AI'],
  ];
  const WORKERS=[['cloud','Cloud Worker'],['browser','Browser Worker'],['local','Local Worker Pool']];
  const state={sessions:loadHistory(),activeId:null,view:'chat',busy:false,tasks:loadState().tasks||[],results:loadState().results||[]};
  const $=s=>document.querySelector(s);
  const $$=s=>[...document.querySelectorAll(s)];
  const now=()=>new Date().toISOString();
  function token(){try{return sessionStorage.getItem(TOKEN_KEY)||localStorage.getItem(TOKEN_KEY)||''}catch{return''}}
  function loadHistory(){try{const v=JSON.parse(sessionStorage.getItem(HISTORY_KEY)||'[]');return Array.isArray(v)?v.slice(0,24):[]}catch{return[]}}
  function saveHistory(){try{sessionStorage.setItem(HISTORY_KEY,JSON.stringify(state.sessions.slice(0,24)))}catch{}}
  function loadState(){try{return JSON.parse(sessionStorage.getItem(CONTROL_STATE)||'{}')||{}}catch{return{}}}
  function saveState(){try{sessionStorage.setItem(CONTROL_STATE,JSON.stringify({tasks:state.tasks.slice(0,40),results:state.results.slice(0,40)}))}catch{}}
  function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  function title(text){const v=String(text||'').replace(/\s+/g,' ').trim();return v.length>46?v.slice(0,46)+'…':v||'새 작업'}
  function statusLabel(v){return ({queued:'대기',running:'실행 중',verified:'완료',resolved:'완료',failed:'실패',blocked:'차단',core_only:'Core 처리',auto_blocked:'자동 실행 차단',executor_ready:'실행기 인계',degraded:'검증 필요',awaiting_human:'관리자 승인 대기',rejected:'승인 거절',receipt_unknown:'접수 확인 필요',human_gate:'확인 필요',assigned:'배정됨',executing:'실행 중',production_verifying:'운영 검증 중',assist_only:'검토',ready_for_executor:'실행 대기',approved_pending_executor:'승인됨'})[v]||v||'진행'}
  function headers(json=false){const h={accept:'application/json'};if(token())h.authorization='Bearer '+token();if(json)h['content-type']='application/json';return h}
  async function api(path,options={}){
    const response=await fetch(API+path,{cache:'no-store',...options,headers:{...headers(Boolean(options.body)),...(options.headers||{})}});
    const data=await response.json().catch(()=>({}));
    if(response.status===401||response.status===403)throw Object.assign(new Error('최고관리자 로그인이 필요합니다.'),{auth:true,status:response.status});
    if(!response.ok)throw new Error(data.error||data.message||data.reply||('요청 실패 ('+response.status+')'));
    return data;
  }
  function toast(message){const node=$('#toast');node.textContent=message;node.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.hidden=true,2400)}
  function ensureSession(firstText=''){
    let s=state.sessions.find(x=>x.id===state.activeId);
    if(s)return s;
    s={id:'control-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),title:title(firstText),createdAt:now(),updatedAt:now(),status:'active',messages:[]};
    state.sessions.unshift(s);state.activeId=s.id;saveHistory();return s;
  }
  function pushMessage(role,text,extra={}){
    const s=ensureSession(text);s.messages=s.messages||[];s.messages.push({role,text:String(text||'').slice(0,12000),at:now(),...extra});s.updatedAt=now();if(extra.status)s.status=extra.status;
    state.sessions=[s,...state.sessions.filter(x=>x.id!==s.id)].slice(0,24);saveHistory();renderRecent();renderMessages({scrollToEnd:true});
  }
  function setView(view){state.view=view;$$('[data-view]').forEach(n=>n.classList.toggle('active',n.dataset.view===view));$$('[data-view-panel]').forEach(n=>n.classList.toggle('active',n.dataset.viewPanel===view));if(view!=='chat')renderPanels();if(view==='github')void refreshGitHubOperations();if(view==='agents')void refreshSiteAiFleet();if(view==='agents')void refreshSiteAiDesk();closeRail()}
  function renderRecent(){const root=$('#recentTasks');const items=state.sessions.slice(0,14);root.innerHTML=items.length?items.map(s=>'<button type="button" class="recent-item" data-session="'+esc(s.id)+'">'+esc(s.title||'새 작업')+'</button>').join(''):'<div class="section-title">아직 작업이 없습니다.</div>';root.querySelectorAll('[data-session]').forEach(b=>b.onclick=()=>{state.activeId=b.dataset.session;setView('chat');renderMessages({scrollToEnd:true})})}
  function renderMessages({scrollToEnd=false}={}){const s=state.sessions.find(x=>x.id===state.activeId);const messages=s?.messages||[];$('#emptyState').hidden=messages.length>0;$('#messages').innerHTML=messages.map(m=>{
    const meta=[m.provider,m.target,m.status&&statusLabel(m.status)].filter(Boolean).join(' · ');
    // A Human Gate is approved in place; the server re-checks super-admin authority and the state version.
    const gate=m.taskId&&m.status==='blocked'&&m.humanGate!==false?'<button type="button" class="gate-approve" data-approve-task="'+esc(m.taskId)+'">승인 후 계속</button>':'';
    const task=m.taskId?'<div class="execution-card"><strong>EKODI Task '+esc(m.taskId)+'</strong><span>'+esc(statusLabel(m.status))+'</span>'+gate+'</div>':m.actionId?'<div class="execution-card"><strong>EKODI Action #'+esc(m.actionId)+'</strong><span>'+esc(statusLabel(m.status))+'</span></div>':'';
    return '<article class="turn '+esc(m.role)+'"><div class="meta">'+esc(m.role==='user'?'사용자':'EKODI')+(meta?' · '+esc(meta):'')+'</div><div class="bubble">'+esc(m.text)+'</div>'+task+'</article>';
  }).join('');
    $('#messages').querySelectorAll('[data-approve-task]').forEach(button=>button.onclick=()=>approveHumanGate(button.dataset.approveTask,button));
    // Do not animate the window on initial load or during a background update.
    // Message history has its own bounded scroll surface, separate from the fixed composer.
    if(scrollToEnd && messages.length && state.view==='chat'){
      requestAnimationFrame(()=>{const panel=$('#conversation');if(panel && state.view==='chat')panel.scrollTop=panel.scrollHeight});
    }
  }
  function setTaskStatus(taskId,status){
    for(const session of state.sessions)for(const message of session.messages||[])if(message.taskId===taskId)message.status=status;
    state.tasks.forEach(task=>{if(task.id===taskId)task.status=status});saveState();saveHistory();
  }
  async function approveHumanGate(taskId,button){
    if(!taskId||state.busy)return;
    state.busy=true;button.disabled=true;button.textContent='승인 처리 중';
    try{
      // Always read the live gate so a stale stateVersion is never replayed.
      const gates=await api('/api/control/ai/v8/orchestrator/human-gates?limit=50');
      const gate=(Array.isArray(gates?.tasks)?gates.tasks:[]).find(task=>task.taskId===taskId);
      const expectedStateVersion=gate?.humanGate?.expectedStateVersion;
      if(!expectedStateVersion){
        setTaskStatus(taskId,'human_gate');
        pushMessage('assistant','이 작업은 지금 승인 대기 목록에 없습니다. 이미 처리되었거나 다른 사유로 차단된 상태이니 작업 상세를 확인해 주세요.',{provider:'EKODI Orchestrator',status:'human_gate',taskId,humanGate:false});
        return;
      }
      const result=await api('/api/control/ai/v8/orchestrator/tasks/'+encodeURIComponent(taskId)+'/approve',{method:'POST',body:JSON.stringify({expectedStateVersion,note:'Approved from EKODI Control console'})});
      if(result?.task?.approved!==true)throw new Error(result?.task?.reason||'승인을 적용하지 못했습니다.');
      const next=String(result.task.state||'queued');
      setTaskStatus(taskId,next);
      pushMessage('assistant','최고관리자 승인을 기록했습니다. 같은 작업을 다시 진행하며, CI·스테이징·운영 검증이 끝나야 완료로 표시됩니다.',{provider:'EKODI Orchestrator',status:next,taskId,humanGate:false});
    }catch(error){
      toast(error.auth?'최고관리자 로그인이 필요합니다.':String(error.message||'승인 처리에 실패했습니다.'));
      renderMessages();
    }finally{state.busy=false;$('#sendButton').disabled=false}
  }
  // CONTROL-FACTCHAT-INSTITUTION-001: same super-admin playground path as the admin assist dock.
  // The server enforces super_admin, the owner approval, the enabled flag and the daily cap.
  const FACTCHAT_INSTITUTION_LABEL='FactChat · 목포대 기관계정';
  const EXTERNAL_SECRET_RE=/(sk-[a-z0-9_-]{12,}|gh[pousr]_[a-z0-9]{20,}|akia[0-9a-z]{16}|-----begin [a-z ]+private key-----|\beyj[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\b|(?:password|passwd|비밀번호)\s*[:=]\s*\S+)/i;
  const FACTCHAT_ERRORS=Object.freeze({institution_account_super_admin_required:'기관계정은 최고관리자만 사용할 수 있습니다.',institution_account_approval_required:'기관계정 사용 승인이 꺼져 있습니다. AI 운영센터 › 연결에서 승인 후 저장하세요.',institution_account_disabled:'기관계정이 꺼져 있습니다. AI 운영센터 › 연결에서 사용을 켜고 저장하세요.',secret_not_configured:'기관계정 API Key가 연결되지 않았습니다.',institution_daily_limit_reached:'기관계정 오늘 호출 한도에 도달했습니다.'});
  async function askFactChatInstitution(message,prior){
    if(EXTERNAL_SECRET_RE.test(message)){pushMessage('assistant','비밀번호·API 키·토큰처럼 보이는 값은 외부 AI로 보내지 않습니다. 민감정보를 제거한 뒤 다시 실행해 주세요.',{provider:FACTCHAT_INSTITUTION_LABEL,status:'failed'});return}
    const transcript=(prior||[]).slice(-6).map(turn=>(turn.role==='user'?'사용자':'AI')+': '+String(turn.text||'').slice(0,900)).join('\n');
    const input=(transcript?'[이전 대화]\n'+transcript+'\n\n[이번 질문]\n'+message:message).slice(-7800);
    try{
      const result=await api('/api/ai-modules/v1/providers/admin/factchat-institution/playground',{method:'POST',headers:{'x-ekodi-confirm-impact':'factchat-institution-playground'},body:JSON.stringify({input,system:'당신은 EKODI 최고관리자를 돕는 한국어 AI 비서입니다. 이전 대화 맥락을 이어서 간결하고 정확하게 답하고, 모르는 것은 확인필요라고 말하세요.'})});
      if(result?.ok!==true){pushMessage('assistant','기관계정 호출 실패: '+String(result?.code||'unknown'),{provider:FACTCHAT_INSTITUTION_LABEL,status:'failed'});return}
      const usage='— '+String(result.model||'')+' · 입력 '+String(result.usage?.inputUnits??0)+' / 출력 '+String(result.usage?.outputUnits??0)+' 토큰 · 기관 크레딧';
      pushMessage('assistant',String(result.text||'응답을 받지 못했습니다.')+'\n\n'+usage,{provider:FACTCHAT_INSTITUTION_LABEL,target:'factchat-institution',status:'assist_only'});
    }catch(error){
      const code=String(error?.message||'');
      pushMessage('assistant',FACTCHAT_ERRORS[code]||code||'기관계정 호출에 실패했습니다.',{provider:FACTCHAT_INSTITUTION_LABEL,status:'failed'});
    }
  }
  // Prefill by URL where the service supports it (ChatGPT ?q=); otherwise the command is
  // copied so it can be pasted. Nothing is ever sent automatically.
  const EXTERNAL_AI=Object.freeze({
    chatgpt:Object.freeze({label:'ChatGPT',prefill:true,url:q=>'https://chatgpt.com/?q='+encodeURIComponent(q)}),
    claude:Object.freeze({label:'Claude',prefill:'try',url:q=>'https://claude.ai/new?q='+encodeURIComponent(q)}),
    gemini:Object.freeze({label:'Gemini',prefill:false,url:()=>'https://gemini.google.com/app'}),
    genspark:Object.freeze({label:'Genspark',prefill:false,url:()=>'https://www.genspark.ai/'}),
    qwen:Object.freeze({label:'Qwen',prefill:false,url:()=>'https://chat.qwen.ai/'}),
  });
  function openExternalAi(provider,message){
    if(EXTERNAL_SECRET_RE.test(message)){pushMessage('assistant','비밀번호·API 키·토큰처럼 보이는 값은 외부 AI로 보내지 않습니다. 민감정보를 제거한 뒤 다시 실행해 주세요.',{provider:provider.label,status:'failed'});return false}
    const fits=message.length<=3500;
    const popup=window.open(provider.url(provider.prefill&&fits?message:''),'_blank');
    if(popup){try{popup.opener=null}catch{}}
    let copied=false;
    const copy=navigator.clipboard?.writeText?navigator.clipboard.writeText(message).then(()=>{copied=true},()=>{}):Promise.resolve();
    copy.then(()=>{
      if(!popup){pushMessage('assistant','브라우저가 새 창을 막았습니다. 주소창 오른쪽의 팝업 차단 표시에서 ekodi.kr 팝업을 허용한 뒤 다시 실행해 주세요.'+(copied?' 명령은 복사해 두었습니다.':''),{provider:provider.label,status:'failed'});return}
      const filled=provider.prefill===true&&fits;
      const text=filled
        ?provider.label+' 새 창에 명령을 자동 입력했습니다. 내용을 확인한 뒤 전송하세요.'
        :provider.prefill==='try'&&fits
          ?provider.label+' 새 창을 열고 명령 자동 입력을 요청했습니다. 입력창이 비어 있으면 붙여넣기(Ctrl+V) 후 전송하세요.'
          :provider.label+' 새 창을 열었습니다. 입력창에 붙여넣기(Ctrl+V) 후 전송하세요.';
      pushMessage('assistant',text+(copied?' 명령은 클립보드에도 복사해 두었습니다.':filled?'':' 자동 복사가 차단되어 위의 내 명령을 직접 복사해 주세요.')+' 자동 전송은 하지 않습니다.',{provider:provider.label,target:'external',status:'assist_only'});
    });
    return Boolean(popup);
  }
  function historyForAssist(){const s=state.sessions.find(x=>x.id===state.activeId);return (s?.messages||[]).filter(m=>m.role==='user'||m.role==='assistant').slice(-8).map(m=>({role:m.role,text:m.text}))}
  async function previewAiRoute(){
    const goal=String($('#commandInput')?.value||'').trim();
    if(!goal){toast('먼저 점검할 명령을 입력해 주세요.');return}
    if(state.busy)return;
    state.busy=true;$('#sendButton').disabled=true;
    try{
      const result=await api('/api/control/ai/v8/sovereignty/preview',{
        method:'POST',
        body:JSON.stringify({goal,risk:'normal',sensitive:false})
      });
      if(result?.previewOnly!==true || result?.executionAuthorized!==false){
        throw new Error('안전한 미리보기 결과를 확인하지 못했습니다.');
      }
      const route=result.decision?.path==='provider'
        ?'AI 후보: '+String(result.decision.providerId||'확인 필요')
        :result.decision?.path==='ekodi-capability'
          ?'EKODI 자체 기능 후보: '+String(result.decision.capabilityId||'확인 필요')
          :'현재 승인된 실행 경로가 없습니다.';
      const matches=(Array.isArray(result.reusableSuggestions)?result.reusableSuggestions:[])
        .slice(0,5).map(item=>String(item.name||item.id||'')).filter(Boolean);
      const checked=(Array.isArray(result.connections)?result.connections:[])
        .filter(item=>item.connected===true).map(item=>item.id);
      const vault=result.credentialVault?.configured===true?'개인별 암호화 금고 설정됨':'개인별 암호화 금고 설정 미확인';
      const reply='AI 실행 경로 사전 점검 (실행되지 않음)\n'+route+
        '\n관련 자체서비스: '+(matches.join(', ')||'검색 결과 없음')+
        '\n건강검사 확인된 AI: '+(checked.join(', ')||'없음')+
        '\n'+vault+
        '\n실제 실행은 EKODI 권한·검증·비용 정책에 따라 별도로 진행됩니다.';
      pushMessage('assistant',reply,{provider:'EKODI 사전 점검',status:'assist_only'});
    }catch(error){pushMessage('assistant',String(error.message||'미리보기 실패'),{status:'failed'});}
    finally{state.busy=false;$('#sendButton').disabled=false}
  }
  function isReadOnlySiteDirectoryRequest(input){
    const v=String(input||'').toLowerCase().replace(/[!?？！.,。]/g,' ').replace(/\s+/g,' ').trim();
    return v.length>0&&v.length<=100&&/(사이트|서비스)/.test(v)
      &&/(목록|리스트|현황|보여|알려|나열)/.test(v)
      &&/(에코디|ekodi|플랫폼|전체|모든)/.test(v)
      &&!/(삭제|수정|변경|배포|등록해|추가해|생성해|만들어)/.test(v);
  }
  async function submitCommand(value){
    if(state.busy)return;const message=String(value||'').trim();if(!message)return;
    state.busy=true;$('#sendButton').disabled=true;const target=$('#executionTarget').value;const executeNow=$('#executeNow').checked;const releaseMode=$('#orchestratorRelease')?.checked===true;
    const readOnlyDirectory=!releaseMode&&isReadOnlySiteDirectoryRequest(message);
    const prior=historyForAssist();pushMessage('user',message,{target});$('#commandInput').value='';resizeInput();
    // CONTROL-EXTERNAL-AI-001: an external AI opens in a new window synchronously, inside
    // the click/Enter gesture, so pop-up blockers and the clipboard both allow it.
    const external=!releaseMode&&EXTERNAL_AI[target];
    if(external){openExternalAi(external,message);state.busy=false;$('#sendButton').disabled=false;return;}
    let queued=null;
    try{
      // Selecting the institution account is the consent; a protected release request still wins.
      if(!releaseMode&&target==='factchat-institution'){await askFactChatInstitution(message,prior);return;}
      if(releaseMode){
        // Stable per conversation/message to prevent duplicate task creation on retries.
        const bytes=new TextEncoder().encode(String(state.activeId||'session')+'\\0'+message);
        const digest=await crypto.subtle.digest('SHA-256',bytes);
        const idempotencyKey='control-'+Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,'0')).join('');
        const submitted=await api('/api/control/ai/v8/orchestrator/submit',{method:'POST',body:JSON.stringify({
          intent:message,risk:'high',deploymentRequested:true,idempotencyKey,service:'control'
        })});
        if(submitted?.accepted!==true || submitted?.deploymentAuthorized===true){
          throw new Error('공식 오케스트레이터 접수 상태를 검증하지 못했습니다.');
        }
        const taskId=String(submitted.taskId||'');
        const taskStatus=String(submitted.state||'queued');
        // This opt-in applies to one submitted command only.
        if($('#orchestratorRelease'))$('#orchestratorRelease').checked=false;
        const humanGateNotice=taskStatus==='blocked' && submitted.humanGate?.required===true
          ?'\n현재 차단 사유: Human Gate 승인 대기. 아래 [승인 후 계속]을 누르면 최고관리자 권한으로 승인하고 같은 작업을 다시 진행합니다. 승인 없이 배포하지 않습니다.'
          :taskStatus==='blocked'?'\n현재 차단 사유는 작업 상세에서 확인해야 합니다. 임의 승인이나 자동 재시도는 하지 않습니다.':'';
        const reply='EKODI 공식 오케스트레이터 작업 접수: '+taskId+
          '\n작업 브랜치: '+String(submitted.branchRef||'없음')+
          '\n현재 상태: '+statusLabel(taskStatus)+
          '\n보호된 승인·CI·스테이징·운영 검증이 끝나기 전에는 배포 완료가 아닙니다.'+humanGateNotice;
        state.tasks.unshift({id:taskId,title:title(message),status:taskStatus,target:'EKODI Orchestrator',at:now()});
        state.tasks=state.tasks.slice(0,40);
        state.results.unshift({title:title(message),summary:reply,provider:'EKODI Orchestrator',taskId,status:taskStatus,at:now()});
        state.results=state.results.slice(0,40);saveState();
        pushMessage('assistant',reply,{provider:'EKODI Orchestrator',target:'ekodi',status:taskStatus,taskId,humanGate:submitted.humanGate?.required===true});
        renderPanels();
        return;
      }
      // The old Pulse path always sent preflightVerified:false, so every
      // ordinary command was auto_blocked. A generic health check cannot
      // grant execution authority for an unrelated command.
      let healthReceipt=null;
      if(executeNow&&!readOnlyDirectory){
        const actionPayload={
          agentId:'chief',actionType:'ui.change_request',area:'bounded_admin_change',
          target:'control',rationale:message.slice(0,900),
          payload:{source:'control-surface',pathname:location.pathname,request:message.slice(0,1200)},
          reversible:true,delegated:true,preflightVerified:false
        };
        const healthPayload={
          agentId:'chief',actionType:'service.health_check',area:'health_checks',
          target:'control',rationale:'Control 명령 접수 사전 건강점검',
          payload:{source:'control-surface',pathname:location.pathname},
          reversible:true,delegated:true,preflightVerified:true
        };
        const [actionResponse,healthResponse]=await Promise.allSettled([
          api('/api/control/ai/actions',{method:'POST',body:JSON.stringify(actionPayload)}),
          api('/api/control/ai/actions',{method:'POST',body:JSON.stringify(healthPayload)})
        ]);
        if(actionResponse.status!=='fulfilled')throw actionResponse.reason;
        queued=actionResponse.value;
        healthReceipt=healthResponse.status==='fulfilled'?healthResponse.value:null;
      }
      const actionId=queued?.id||'';
      const actionStatus=queued?.status||(executeNow&&!readOnlyDirectory?'receipt_unknown':'assist_only');
      if(actionId){
        state.tasks.unshift({id:'action-'+actionId,title:title(message),status:actionStatus,target:'EKODI Action',at:now()});
        state.tasks=state.tasks.slice(0,40);saveState();
      }
      const result=await api('/api/control/ai/assist',{method:'POST',body:JSON.stringify({
        message,history:prior,context:{source:'control-surface',pathname:location.pathname,executionTarget:target,actionId}
      })});
      const advice=String(result.reply||'AI 응답을 받지 못했습니다.');
      const receipt=executeNow&&!readOnlyDirectory
        ?'\n\nEKODI Action #'+(actionId||'미확인')+' · '+statusLabel(actionStatus)+
          '\n시스템 건강점검: '+(healthReceipt?.status==='verified'?'검증됨':'미확인 또는 실패')+
          '\n명령 접수와 AI 답변은 코드 변경·배포 완료 증거가 아닙니다. 실제 실행에는 별도 실행기 검증과 필요한 승인이 적용됩니다.'
        :readOnlyDirectory?'\n\n읽기 전용 등록부 조회입니다. 작업 실행·배포는 요청하지 않았습니다.':'';
      const reply=advice+receipt;
      const viewStatus=readOnlyDirectory&&result.mode==='core_read_only'?'verified':actionStatus;
      pushMessage('assistant',reply,{provider:result.provider||'EKODI',target,status:viewStatus,actionId});
      state.results.unshift({title:title(message),summary:reply.slice(0,400),provider:result.provider||'EKODI',actionId,status:viewStatus,at:now()});
      state.results=state.results.slice(0,40);saveState();renderPanels();
    }catch(error){
      const actionId=queued?.id||'';
      const recorded=Boolean(actionId);
      const outcome=recorded
        ?'EKODI Action #'+actionId+' 접수는 보존됐지만 AI 응답 확인에 실패했습니다. 중복 실행하지 말고 작업 상태를 확인하세요. '
        :'';
      pushMessage('assistant',outcome+String(error.message||'요청 실패'),{
        status:recorded?(queued.status||'receipt_unknown'):'failed',target,actionId
      });
      if(error.auth)toast('최고관리자 로그인 후 /admin/control로 돌아오세요.');
    }finally{state.busy=false;$('#sendButton').disabled=false;$('#commandInput').focus({preventScroll:true})}
  }
  function card(titleText,status,description){return '<article class="card"><div class="card-head"><strong>'+esc(titleText)+'</strong><span class="badge">'+esc(status)+'</span></div><p>'+esc(description||'')+'</p></article>'}
  // Agents 분류 탭: 전체·중앙 AI·외부 AI·사이트 AI·데스크·작업 일지. 선택은 세션에만 기억한다.
  const AGENT_TAB_KEY='ekodi.control.agentTab';
  function setAgentCount(group,count){const n=document.querySelector('[data-agent-count="'+group+'"]');if(n)n.textContent=Number.isFinite(count)?String(count):''}
  function setAgentTab(tab){
    const valid=['all','central','external','site','desk','journal'];
    const next=valid.includes(tab)?tab:'all';
    $$('[data-agent-tab]').forEach(n=>{const on=n.dataset.agentTab===next;n.classList.toggle('active',on);n.setAttribute('aria-selected',String(on))});
    $$('[data-agent-group]').forEach(n=>{n.hidden=next!=='all'&&n.dataset.agentGroup!==next});
    try{sessionStorage.setItem(AGENT_TAB_KEY,next)}catch{}
  }
  function initAgentTabs(){
    $$('[data-agent-tab]').forEach(n=>n.addEventListener('click',()=>setAgentTab(n.dataset.agentTab)));
    let saved='all';try{saved=sessionStorage.getItem(AGENT_TAB_KEY)||'all'}catch{}
    setAgentTab(saved);
  }
  // 에이전트별 한 줄 상태: /api/control/ai/provider-status 실측값(로그인 후)으로 만든다. 확인 전이면 그렇게 표시한다.
  const AGENT_PROVIDER={chatgpt:'openai',gemini:'gemini',claude:'anthropic',qwen:'openrouter-free'};
  const COST_KO={'free-preferred':'무료 우선','paid-opt-in':'유료(승인 시만)','account-managed':'계정 한도 내',unknown:'비용 확인필요'};
  function agentStatus(id){
    const live=state.providerStatus;
    if(id==='ekodi'){
      if(!live)return{badge:'최종 통제',line:'오케스트레이터 · 상태 확인 전(최고관리자 로그인 후 실측)'};
      const list=Array.isArray(live.providers)?live.providers:[];
      const on=list.filter(p=>p.available);
      const g=live.gateway||{};
      return{badge:g.providerDisabled?'AI 경로 정지':'가동 중',line:'오케스트레이터 ekodi-ai · 명령원장 ekodi-v8 · 모드 '+(g.mode||'확인필요')+' · API 경로 '+on.length+'/'+list.length+' 사용 가능'+(on.length?'('+on.map(p=>p.id).join(', ')+')':'')+' · 유료 자동전환 없음'};
    }
    if(id==='genspark')return{badge:'새 창 연결',line:'외부 에이전트 · API 연동 없음 — 실행 대상에서 고르면 새 창에서 직접 작업(브라우저 수동)'};
    const pid=AGENT_PROVIDER[id];
    if(!live)return{badge:'새 창 연결',line:'새 창 수동 실행 가능 · API 경로('+pid+') 상태 확인 전'};
    const p=(Array.isArray(live.providers)?live.providers:[]).find(x=>x.id===pid);
    if(!p)return{badge:'새 창 연결',line:'새 창 수동 실행 가능 · API 경로('+pid+') 미등록'};
    return{badge:p.available?'API 사용 가능':'새 창 연결',
      line:'새 창 수동 실행 가능 · API '+pid+(p.model?'('+p.model+')':'')+' '+(p.available?'연결됨':'키 미등록·비활성')+' · '+(COST_KO[p.costClass]||p.costClass||'비용 확인필요')+(p.freeQuotaRemaining!=null?' · 무료 잔여 '+p.freeQuotaRemaining:'')+(id==='qwen'?' · OpenRouter 무료 경유(확인필요)':'')};
  }
  function renderPanels(){
    $('#taskCards').innerHTML=state.tasks.length?state.tasks.map(t=>card(t.title,statusLabel(t.status),(t.id||'')+' · '+(t.target||'auto'))).join(''):card('아직 실행 작업이 없습니다','대기','대화에서 실행을 시작하면 Task가 표시됩니다.');
    const core=AGENTS.filter(([id])=>id==='ekodi'),external=AGENTS.filter(([id])=>id!=='ekodi');
    if($('#agentCoreCards'))$('#agentCoreCards').innerHTML=core.map(([id,name])=>{const v=agentStatus(id);return card(name,v.badge,v.line)}).join('');
    $('#agentCards').innerHTML=external.map(([id,name])=>{const v=agentStatus(id);return card(name,v.badge,v.line)}).join('');
    setAgentCount('central',core.length);setAgentCount('external',external.length);
    $('#workerCards').innerHTML=WORKERS.map(([id,name])=>card(name,'상태는 실행 시 확인',id+' 실행계층')).join('');
    $('#resultCards').innerHTML=state.results.length?state.results.map(r=>card(r.title,statusLabel(r.status),(r.provider||'EKODI')+(r.taskId?' · '+r.taskId:r.actionId?' · Action #'+r.actionId:'')+'\n'+r.summary)).join(''):card('아직 결과가 없습니다','대기','명령 처리 후 검증된 결과가 이곳에 누적됩니다.');
  }
  // EKODI Site AI fleet: 운영 DB 실검증(등록·데스크 가동·관리자·AI 실행 실증·최근 활동)을 한 줄로 표시.
  // This view is read-only; no user/tenant secrets or arbitrary HTML are rendered.
  async function refreshSiteAiFleet(){
    const summary=$('#siteAiFleetSummary'),root=$('#siteAiFleetCards');
    if(!summary||!root)return;
    summary.textContent='사이트별 작업 이력을 확인하는 중입니다.';
    root.replaceChildren();
    try{
      const data=await api('/api/control/ai/v8/site-ai/fleet');
      if(data?.ok!==true||data?.contract!=='ekodi.site-ai.fleet-readonly.v1'
        ||data?.integration!=='observation_only'||!Array.isArray(data.entries))
        throw new Error('사이트 AI 관측 계약 불일치');
      setAgentCount('site',Number(data.siteCount)||data.entries.length);
      const tally=data.verification?.tally||{};
      summary.textContent=data.verification
        ?('사이트 '+data.siteCount+'곳 실검증 · 가동 중 '+(tally.active||0)+' · 준비 완료 '+(tally.ready||0)+' · 관리자 미지정 '+(tally.no_admin||0)
          +' · 일시정지 '+((tally.paused||0)+(tally.disabled||0))+' · 미등록 '+(tally.not_registered||0)+' · 확인 실패 '+(tally.check_failed||0)
          +' · '+new Date(data.verification.checkedAt).toLocaleString('ko-KR'))
        :('사이트 '+data.siteCount+'곳 · 실검증 정보를 받지 못했습니다(확인필요)');
      for(const item of data.entries.slice(0,100)){
        const article=document.createElement('article'); article.className='card';
        const head=document.createElement('div');head.className='card-head';
        const title=document.createElement('strong');title.textContent=String(item.name||item.siteId||'사이트');
        const badge=document.createElement('span');badge.className='badge';badge.textContent=String(item.siteAiVerification?.statusKo||'확인필요');
        head.append(title,badge);article.append(head);
        const desc=document.createElement('p');
        const run=item.lastImprovement;
        desc.textContent=String(item.siteAiVerification?.line||'검증 정보 없음(확인필요)')
          +(run?' · 자동개선 '+String(run.runDay||'')+' '+String(run.state||'unknown'):'');
        article.append(desc);
        const path=String(item.detailPath||'');
        if(/^\/[a-z0-9-]+\/admin\/services$/i.test(path)){
          const link=document.createElement('a');link.href=path;link.textContent='자세히';
          link.setAttribute('aria-label',title.textContent+' 사이트 관리자 자세히');
          article.append(link);
        }
        root.append(article);
      }
    }catch(error){
      summary.textContent=error?.auth?'최고관리자 재로그인 필요':'사이트 AI 상태를 확인할 수 없습니다.';
      root.replaceChildren();
    }
  }

  // Site AI Desk: central oversight of independent site AIs. Data is rendered
  // with textContent only; the pause switch is a same-origin super-admin PUT.
  const SITE_AI_DESK_STATUS={proposed:'승인대기',applied:'적용',rejected:'취소',rolled_back:'되돌림',escalated:'최고관리자 결정',central_approved:'중앙 승인',central_rejected:'중앙 반려',expired:'만료',failed:'실패'};
  // 사이트 AI 작업 일지: 진행 중 요청(중앙 원장 상태 실시간)과 최근 활동(추가 전용 기록). textContent only.
  const SITE_AI_TIER={site_self:'문구·관리자 승인',central_review:'중앙 AI 검토',owner:'최고관리자 결정'};
  const SITE_AI_ROLE={site_ai:'사이트 AI',central_ai:'중앙 AI',site_admin:'사이트 관리자',super_admin:'최고관리자'};
  function renderSiteAiJournal(journal){
    const summary=$('#siteAiJournalSummary'),progress=$('#siteAiJournalInProgress'),activity=$('#siteAiJournalActivity');
    if(!summary||!progress||!activity)return;
    progress.replaceChildren();activity.replaceChildren();
    if(!journal){summary.textContent='작업 일지를 확인할 수 없습니다.';return}
    const inProgress=Array.isArray(journal.inProgress)?journal.inProgress:[];
    const list=Array.isArray(journal.activity)?journal.activity:[];
    setAgentCount('journal',inProgress.length);
    summary.textContent='진행 중 '+inProgress.length+'건 · 최근 기록 '+list.length+'건 (최근 30일 요청 '+((journal.changeRequests||[]).length)+'건)';
    for(const item of inProgress.slice(0,40)){
      const article=document.createElement('article');article.className='card';
      const head=document.createElement('div');head.className='card-head';
      const title=document.createElement('strong');title.textContent=String(item.siteKey||'')+' · '+(item.kinds||[]).map(k=>k.label).join('·');
      const badge=document.createElement('span');badge.className='badge';
      badge.textContent=item.taskStateKo||({approved:'중앙 승인',needs_owner:'최고관리자 결정 대기'}[item.verdict]||item.verdict||'진행 중');
      head.append(title,badge);article.append(head);
      const desc=document.createElement('p');
      desc.textContent=String(item.instruction||'')+' · '+(SITE_AI_TIER[item.tier]||item.tier||'')+' · '+(item.taskId||'원장 미기록')+' · '+new Date(item.createdAt).toLocaleString('ko-KR');
      article.append(desc);progress.append(article);
    }
    for(const item of list.slice(0,60)){
      const article=document.createElement('article');article.className='card';
      const head=document.createElement('div');head.className='card-head';
      const title=document.createElement('strong');title.textContent=String(item.siteKey||'')+' · '+String(item.eventKo||item.event||'');
      const badge=document.createElement('span');badge.className='badge';badge.textContent=SITE_AI_ROLE[item.actorRole]||item.actorRole||'';
      head.append(title,badge);article.append(head);
      const desc=document.createElement('p');
      desc.textContent=String(item.summary||'')+' · '+String(item.actor||'')+' · '+new Date(item.createdAt).toLocaleString('ko-KR');
      article.append(desc);activity.append(article);
    }
  }
  async function refreshSiteAiDesk(){
    const summary=$('#siteAiDeskSummary'),root=$('#siteAiDeskCards');
    if(!summary||!root)return;
    summary.textContent='사이트 AI 데스크를 확인하는 중입니다.';
    root.replaceChildren();
    try{
      const data=await api('/api/control/ai/v8/site-ai/desk');
      if(data?.ok!==true||!Array.isArray(data.sites))throw new Error('사이트 AI 데스크 계약 불일치');
      summary.textContent=data.available
        ?('최근 30일 활동 사이트 '+data.sites.length+'곳 · 중앙 협업 요청 '+(data.escalations||[]).length+'건 · 전체 '+(data.globalEnabled?'가동':'일시정지'))
        :'사이트 AI 원장을 확인할 수 없습니다.';
      for(const site of data.sites.slice(0,100)){
        const article=document.createElement('article');article.className='card';
        const head=document.createElement('div');head.className='card-head';
        const title=document.createElement('strong');title.textContent=String(site.siteKey||'사이트');
        const badge=document.createElement('span');badge.className='badge';badge.textContent=site.enabled?'사이트 AI 가동':'일시정지';
        head.append(title,badge);article.append(head);
        const desc=document.createElement('p');
        const counts=Object.entries(site.counts||{}).map(([k,v])=>(SITE_AI_DESK_STATUS[k]||k)+' '+v).join(' · ');
        desc.textContent=(counts||'최근 활동 없음')+(site.lastActivityAt?' · 최근 '+new Date(site.lastActivityAt).toLocaleString('ko-KR'):'')+(site.reason?' · '+site.reason:'');
        article.append(desc);
        const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary';
        toggle.textContent=site.enabled?'일시 정지':'다시 가동';
        toggle.addEventListener('click',async()=>{
          const reason=site.enabled?(prompt('일시 정지 사유(사이트 관리자에게 표시)','중앙 점검 중')||'중앙 점검 중'):'';
          toggle.disabled=true;
          try{await api('/api/control/ai/v8/site-ai/desk/policy',{method:'PUT',body:JSON.stringify({siteKey:site.siteKey,enabled:!site.enabled,reason})});toast('사이트 AI 정책을 저장했습니다.');await refreshSiteAiDesk()}
          catch(error){toast(error.message||'저장 실패');toggle.disabled=false}
        });
        article.append(toggle);root.append(article);
      }
      setAgentCount('desk',data.sites.length);
      renderSiteAiJournal(data.journal);
      for(const item of (data.escalations||[]).slice(0,20)){
        const article=document.createElement('article');article.className='card';
        const head=document.createElement('div');head.className='card-head';
        const title=document.createElement('strong');title.textContent=String(item.summary||'중앙 협업 요청');
        const badge=document.createElement('span');badge.className='badge';badge.textContent='중앙 협업';
        head.append(title,badge);article.append(head);
        const desc=document.createElement('p');desc.textContent=String(item.siteKey||'')+' · '+(item.taskId||'원장 미기록')+' · '+new Date(item.createdAt).toLocaleString('ko-KR');
        article.append(desc);root.append(article);
      }
    }catch(error){
      summary.textContent=error?.auth?'최고관리자 재로그인 필요':'사이트 AI 데스크를 확인할 수 없습니다.';
      root.replaceChildren();
    }
  }

  // GitHub observations are read-only and require the existing super-admin
  // authorization; no GitHub token is used by this browser UI.
  async function refreshGitHubOperations(){
    const summary=$('#githubOperationsSummary');
    const root=$('#githubOperationsCards');
    if(!summary||!root)return;
    summary.textContent='GitHub 작업 원장을 확인하는 중입니다.';
    root.replaceChildren();
    try{
      const data=await api('/api/control/ai/v8/github?limit=30');
      if(data?.ok!==true||data?.integration!=='observation_only')
        throw new Error('관측 데이터 계약을 확인할 수 없습니다.');
      const probe=data.probe||{};
      const canary=$('#githubProbeRun');
      if(canary)canary.disabled=probe.configured!==true||probe.enabled!==true;
      const jobs=Array.isArray(data.jobs)?data.jobs:[];
      const counts=Array.isArray(data.counts)?data.counts:[];
      const total=counts.reduce((sum,item)=>sum+Math.max(0,Number(item.count)||0),0);
      summary.textContent='관측 작업 '+total+'건 · GitHub API 잔여 한도: '+
        (Number.isFinite(data.githubApiRemaining)?data.githubApiRemaining:'실측 미연결')+
        ' · Webhook '+(data.activation?.ready?'활성 준비 확인':'미활성 또는 설정 미완료')+
        ' · 배포 권한 없음';
      // Signed event reception is distinct from provisioned secret/installation
      // settings. Never leak the configured secret, installation token or actor.
      const activation=data.activation||{};
      const diagnostics=document.createElement('article');
      diagnostics.className='card';
      const heading=document.createElement('strong');
      heading.textContent='GitHub App 연결 검증';
      diagnostics.append(heading);
      for(const [label,ok] of [
        ['Webhook 서버 활성화',activation.enabled===true],
        ['서명 비밀키 존재',activation.secretConfigured===true],
        ['GitHub App 설치 ID 존재',activation.installationConfigured===true],
        ['실제 서명된 이벤트 수신',activation.receivingVerifiedEvents===true]
      ]){
        const line=document.createElement('p');
        line.textContent=label+' · '+(ok?'확인':'미확인');
        diagnostics.append(line);
      }
      const last=document.createElement('p');
      last.textContent='마지막 서명 이벤트: '+String(activation.lastSignedEventAt||'수신 기록 없음')+
        ' · 누적 수신 '+Math.max(0,Number(activation.verifiedEventCount)||0)+'건';
      diagnostics.append(last);
      const probeLine=document.createElement('p');
      const latest=probe.latest||null;
      probeLine.textContent='읽기 전용 App 실측 · '+(
        probe.configured?'서버 준비 (실측 여부 별도 확인)':probe.enabled?'비밀키·설치 설정 미확인':'기본 비활성')+
        ' · 마지막 시도 '+String(latest?.claimedAt||'없음')+
        ' · 결과 '+String(latest?.state||'실행 기록 없음')+
        ' · 발행 권한 없음';
      diagnostics.append(probeLine);
      root.append(diagnostics);
      const rate=data.apiQuota||{};
      const quotaCard=document.createElement('article');
      quotaCard.className='card';
      const quotaHeading=document.createElement('strong');
      quotaHeading.textContent='GitHub REST API 공동 한도 관측';
      quotaCard.append(quotaHeading);
      const quotaHelp=document.createElement('p');
      quotaHelp.textContent='관측 원장: '+String(rate.state||'미연결')+
        ' · 전체 실행기 공동 차감·명령 실행: 미연결';
      quotaCard.append(quotaHelp);
      for(const bucket of Array.isArray(rate.buckets)?rate.buckets:[]){
        const line=document.createElement('p');
        line.textContent=String(bucket.resource||'unknown')+' · '+
          (bucket.measured?'최근 실측 '+bucket.remaining+'/'+bucket.limit:'실측값 만료 · 미확인')+
          ' · 측정 '+String(bucket.lastObservedAt||'없음');
        quotaCard.append(line);
      }
      root.append(quotaCard);
      if(!jobs.length){
        const empty=document.createElement('p');
        empty.textContent='관측 작업 기록이 없습니다. GitHub App Webhook 서명·설치 설정과 D1 상태를 확인하세요.';
        root.append(empty);
        return;
      }
      for(const job of jobs){
        const article=document.createElement('article');
        article.className='card';
        const title=document.createElement('strong');
        title.textContent=(job.state||'상태 미확인')+' · '+(job.kind||'관측');
        const detail=document.createElement('p');
        detail.textContent='작업 '+String(job.operation_key||'').slice(0,12)+' · '+String(job.updated_at||'날짜 미확인');
        article.append(title,detail);
        root.append(article);
      }
    }catch(error){
      summary.textContent=error?.auth?'최고관리자 로그인이 필요합니다.':
        'GitHub 관측 상태 조회 실패: '+String(error?.message||'unknown');
      root.textContent='실제 확인되지 않은 성공 상태나 API 수치는 표시하지 않습니다.';
    }
  }

  async function refreshOrchestratorTasks(){
    const recent=state.tasks.filter(item=>item.target==='EKODI Orchestrator' && /^orch_[a-z0-9_-]{16,}$/i.test(item.id||'')).slice(0,10);
    let updated=0,unavailable=0;
    for(const row of recent){
      try{
        const response=await api('/api/control/ai/v8/orchestrator/tasks/'+encodeURIComponent(row.id));
        const task=response?.task;
        if(!task||task.taskId!==row.id)continue;
        row.status=String(task.state||row.status);
        row.at=now();
        // A task state is NOT equivalent to independently verified production delivery.
        row.productionEvidencePresent=Boolean(task.productionEvidence);
        const result=state.results.find(item=>item.taskId===row.id);
        if(result){
          result.status=row.status;
          result.summary='오케스트레이터 상태: '+statusLabel(row.status)+
            ' · 운영 증빙: '+(row.productionEvidencePresent?'수신됨 (검증 별도)':'미확인');
        }
        updated++;
      }catch{unavailable++}
    }
    saveState();renderPanels();
    toast('오케스트레이터 상태 '+updated+'건 갱신'+(unavailable?' · '+unavailable+'건 조회 실패':''));
  }
  // The administrator sidebar already owns global navigation. Reuse Control's
  // existing buttons in a compact top strip rather than rendering a second rail.
  // Standalone /control keeps its complete original sidebar and history.
  function mountEmbeddedToolbar(){
    if(document.documentElement.dataset.ekodiControlEmbedded!=='admin')return;
    if($('#controlEmbeddedToolbar'))return;
    const rail=$('#controlRail');
    const top=$('.control-main .topbar');
    const nav=rail?.querySelector('.rail-nav');
    const create=$('#newTask');
    const recent=rail?.querySelector('.recent');
    if(!rail||!top||!nav||!create||!recent)return;
    const strip=document.createElement('div');
    strip.id='controlEmbeddedToolbar';
    strip.className='control-embedded-toolbar';
    strip.setAttribute('role','group');
    strip.setAttribute('aria-label','EKODI Control 작업 메뉴');
    const history=document.createElement('details');
    history.className='control-embedded-history';
    const summary=document.createElement('summary');
    summary.textContent='최근 작업';
    history.append(summary,recent);
    strip.append(create,nav,history);
    top.after(strip);
    rail.hidden=true;
    document.querySelectorAll('a[href="/admin/"]').forEach(link=>link.target='_top');
  }
  function resizeInput(){
    const input=$('#commandInput');
    input.style.height='auto';
    const nextHeight=Math.min(input.scrollHeight,160);
    input.style.height=nextHeight+'px';
    input.style.overflowY=input.scrollHeight>160?'auto':'hidden';
  }
  function newTask(){state.activeId=null;setView('chat');renderMessages();$('#conversation').scrollTop=0;$('#commandInput').focus({preventScroll:true})}
  function closeRail(){$('#controlRail').classList.remove('open')}
  function bind(){
    $$('.nav-item').forEach(b=>b.onclick=()=>setView(b.dataset.view));
    $('#newTask').onclick=newTask;$('#railOpen').onclick=()=>$('#controlRail').classList.add('open');$('#railClose').onclick=closeRail;
    $('#commandForm').addEventListener('submit',e=>{e.preventDefault();submitCommand($('#commandInput').value)});
    $('#aiRoutePreview').addEventListener('click',()=>previewAiRoute());
    $('#commandInput').addEventListener('input',resizeInput);
    $('#commandInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#commandForm').requestSubmit()}});
    $$('[data-prompt]').forEach(b=>b.onclick=()=>{$('#commandInput').value=b.dataset.prompt;resizeInput();$('#commandInput').focus({preventScroll:true})});
    $$('[data-refresh]').forEach(b=>b.onclick=()=>{refreshOrchestratorTasks().catch(()=>toast('오케스트레이터 상태 갱신 실패'))});
    $('#siteAiFleetRefresh').addEventListener('click',()=>void refreshSiteAiFleet());
    $('#siteAiDeskRefresh')?.addEventListener('click',()=>void refreshSiteAiDesk());
    initAgentTabs();
    $('#githubOperationsRefresh').addEventListener('click',()=>void refreshGitHubOperations());
    $('#githubProbeRun').addEventListener('click',async()=>{
      const button=$('#githubProbeRun');
      if(button.disabled)return;
      if(!confirm('에코디 GitHub App의 읽기 전용 설치 토큰을 1회 발급하여, GitHub 호출 한도를 실측합니다. 상태 변경·병합·배포는 하지 않습니다. 실행하시겠습니까?'))return;
      button.disabled=true;
      try{
        const result=await api('/api/control/ai/v8/github/readonly-probe',{
          method:'POST',body:JSON.stringify({confirm:'readonly_quota_probe'})
        });
        toast(result?.ok?'GitHub App 읽기 전용 실측을 확인했습니다.':'실측 결과를 확인하지 못했습니다.');
      }catch(error){
        toast('GitHub 실측 거부: '+String(error?.message||'확인 실패'));
      }finally{await refreshGitHubOperations();}
    });

  }
  async function acceptVerifiedAdminControlHandoff(){
    // Google Admin returns to the exact Control deep-link with an ephemeral
    // hash token. Remove the token from the visible URL before any network I/O.
    const hash=new URLSearchParams(location.hash.replace(/^#/,''));
    const candidate=hash.get('ekodi_admin_token');
    if(!candidate)return false;
    try{history.replaceState(history.state,document.title,location.pathname+location.search)}catch{}
    if(candidate.length>8192)return false;
    try{
      const response=await fetch(API+'/api/session',{
        headers:{authorization:'Bearer '+candidate},
        credentials:'same-origin',cache:'no-store'
      });
      if(!response.ok)return false;
      const session=await response.json();
      if(session?.authenticated!==true||session.role!=='super_admin')return false;
      sessionStorage.setItem(TOKEN_KEY,candidate);
      return token()===candidate;
    }catch{return false;}
  }
  function renderAdminControlLogin(logged){
    const status=$('#authState');
    if(!status)return;
    if(logged){status.textContent='최고관리자 세션';return;}
    status.replaceChildren(adminLoginLink());
  }
  // Header status doubles as the visible login action on phones, where the rail is closed.
  function renderRuntimeLogin(){
    const runtime=$('#runtimeStatus');
    if(!runtime)return;
    runtime.classList.remove('ok');
    runtime.replaceChildren(adminLoginLink());
  }
  function adminLoginLink(){
    // Identity is established by the existing Google Admin center. Never skip
    // its server-side allowlist or change the control API authorization.
    const auth=new URL('/auth/',API);
    auth.searchParams.set('site','admin');
    auth.searchParams.set('direct','1');
    auth.searchParams.set('return_to','https://ekodi.kr/admin/control');
    const link=document.createElement('a');
    link.href=auth.toString();
    // Google sign-in cannot run inside the embedded Admin frame.
    link.target='_top';
    link.textContent='로그인';
    link.setAttribute('aria-label','로그인 후 최고관리자 권한을 검증하고 EKODI Control로 복귀');
    return link;
  }
  async function boot(){
    await acceptVerifiedAdminControlHandoff();
    mountEmbeddedToolbar();
    bind();renderRecent();renderMessages();renderPanels();
    const logged=Boolean(token());renderAdminControlLogin(logged);
    const runtime=$('#runtimeStatus');
    if(logged){runtime.textContent='EKODI API 확인 중';runtime.classList.remove('ok');}
    else renderRuntimeLogin();
    if(logged){
      try{
        const session=await api('/api/session');
        if(session?.authenticated!==true||session.role!=='super_admin'){
          renderAdminControlLogin(false);
          throw Object.assign(new Error('session_not_verified'),{auth:true});
        }
        const live=await api('/api/control/ai/provider-status');
        if(live?.ok!==true)throw new Error('provider_status_unavailable');
        state.providerStatus={providers:live.providers||[],gateway:live.gateway||{}};renderPanels();
        runtime.textContent='EKODI API 연결됨 · 실행 검증 별도';
        runtime.classList.add('ok');
      }catch(error){
        runtime.classList.remove('ok');
        if(error?.auth){renderAdminControlLogin(false);renderRuntimeLogin();toast('로그인이 만료되었습니다. 다시 로그인해 주세요.');}
        else runtime.textContent='EKODI API 연결 확인 필요';
      }
    }
    if(!logged)toast('최고관리자 로그인 세션이 필요합니다.');
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();