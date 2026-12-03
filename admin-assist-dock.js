(() => {
  'use strict';
  const API='https://ekodi.kr';
  const TOKEN_KEY='ekodi-auth-token';
  const STATE_KEY='ekodi-assist-state-v2';
  const HISTORY_KEY='ekodi-admin-command-history-v1';
  const MAX_SESSIONS=24;
  const MAX_MESSAGES=24;
  const PROACTIVE_SUGGESTIONS=Object.freeze([
    Object.freeze({
      id:'smallbiz-ai-market-weekly',
      priority:'이번 주 권장',
      title:'소상공인·지역상권 AI 변화 브리핑',
      summary:'실제 운영에 영향을 주는 변화만 살피고 EkodiBiz와 상권활성화의 기회·위험·다음 행동을 우선순위로 정리합니다.',
      prompt:'매주 월요일, 소상공인·지역상권의 AI 활용 시장에서 실제 운영에 영향을 주는 변화만 브리핑해줘. AI 도입 사례, 상권 디지털 전환, 주요 솔루션·플랫폼, 정책·규제·지원 동향을 살피고, EkodiBiz와 상권활성화 실무에 어떤 기회·위험·다음 행동이 있는지 우선순위로 정리해줘.'
    })
  ]);
  const EXTERNAL_AI=Object.freeze([
    Object.freeze({id:'chatgpt',label:'ChatGPT',url:'https://chatgpt.com/'}),
    Object.freeze({id:'claude',label:'Claude',url:'https://claude.ai/'}),
    Object.freeze({id:'gemini',label:'Gemini',url:'https://gemini.google.com/app'}),
    Object.freeze({id:'qwen',label:'Qwen',url:'https://chat.qwen.ai/'}),
  ]);
  const EKODI_MCP_URL='https://ekodi.kr/mcp';
  const EKODI_DISCOVERY_URL='https://ekodi.kr/.well-known/ekodi.json';
  const EXTERNAL_SECRET_RE=/(sk-[a-z0-9_-]{12,}|gh[pousr]_[a-z0-9]{20,}|akia[0-9a-z]{16}|-----begin [a-z ]+private key-----|\beyj[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\.[a-z0-9_-]{10,}\b|(?:password|passwd|비밀번호)\s*[:=]\s*\S+)/i;
  const EXTERNAL_BRIDGE_READY_EVENT='ekodi-external-ai-bridge-ready';
  const EXTERNAL_BRIDGE_HANDOFF_EVENT='ekodi-external-ai-handoff';
  const EXTERNAL_BRIDGE_ACCEPTED_EVENT='ekodi-external-ai-bridge-accepted';
  const EXTERNAL_BRIDGE_RESULT_EVENT='ekodi-external-ai-result';
  const HIGH_RISK=[
    {re:/(계약|법적|위약|서명|contract)/i,area:'legal_commitment_or_contract_execution'},
    {re:/(고액|대금|지불|결제|환불|가격|요금|수수료|financial|payment|refund)/i,area:'high_value_or_exceptional_financial_commitment'},
    {re:/(전체\s*삭제|대량\s*삭제|초기화|drop|테이블\s*삭제|db\s*삭제)/i,area:'destructive_or_mass_data_change'},
    {re:/(개인정보|identity\s*merge|계정\s*병합|privacy)/i,area:'identity_merge_or_irreversible_privacy_change'},
    {re:/(관리자\s*권한|권한\s*(삭제|해제|축소)|user\s*rights)/i,area:'policy_change_that_materially_reduces_user_rights'},
    {re:/(도메인\s*(이전|삭제)|서비스\s*(종료|폐쇄)|ownership\s*transfer|shutdown)/i,area:'domain_service_shutdown_or_ownership_transfer'},
  ];
  const HEALTH_RE=/(상태|점검|장애|이상|느려|오류|health|status|incident)/i;
  const ACTION_RE=/(수정|바꿔|변경|고쳐|조치|적용|구축|연동|배포|재구성|정리|없애|옮겨|추가|만들어|fix|change|deploy|build|connect|apply|update)/i;
  let inbox=[];
  let actions=[];
  let orchestratorGates=[];
  let activeThread=null;
  let aiHistory=[];
  let lastAiReply=null;
  let sessions=loadSessions();
  let state=loadState();
  let root=null;
  let railOpen=false;

  function token(){try{return sessionStorage.getItem(TOKEN_KEY)||''}catch{return''}}
  function headers(json=false){const h=token()?{authorization:`Bearer ${token()}`}:{ };if(json)h['content-type']='application/json';return h}
  function loadState(){try{return {...{open:false,tab:'ai',activeSessionId:null,query:''},...JSON.parse(sessionStorage.getItem(STATE_KEY)||'{}')}}catch{return{open:false,tab:'ai',activeSessionId:null,query:''}}}
  function saveState(){try{sessionStorage.setItem(STATE_KEY,JSON.stringify({open:state.open,tab:state.tab,activeSessionId:state.activeSessionId,query:state.query||''}))}catch{}}
  function loadSessions(){try{const value=JSON.parse(sessionStorage.getItem(HISTORY_KEY)||'[]');return Array.isArray(value)?value.slice(0,MAX_SESSIONS):[]}catch{return[]}}
  function saveSessions(){try{sessionStorage.setItem(HISTORY_KEY,JSON.stringify(sessions.slice(0,MAX_SESSIONS)))}catch{}}
  function esc(text){return String(text??'')}
  function now(){return new Date().toISOString()}
  function titleFor(text){const value=String(text||'').replace(/\s+/g,' ').trim();return value.length>44?`${value.slice(0,44)}…`:value||'새 대화'}
  function rememberAi(role,text){const value=String(text||'').trim();if(!value)return;aiHistory.push({role,text:value.slice(0,2000)});if(aiHistory.length>8)aiHistory=aiHistory.slice(-8)}
  function context(){
    const active=document.querySelector('.sidebar .nav.active[data-section]');
    const section=active?.dataset.section||location.hash.replace(/^#/,'')||'overview';
    const title=document.querySelector('#pageTitle')?.textContent?.trim()||section||'Admin';
    return {section,title,hash:location.hash||'',pathname:location.pathname};
  }
  async function api(path,options={}){
    const response=await fetch(`${API}${path}`,{cache:'no-store',...options,headers:{...headers(Boolean(options.body)),...(options.headers||{})}});
    let data={};try{data=await response.json()}catch{}
    if(!response.ok)throw new Error(data.error||data.message||`요청 실패 (${response.status})`);
    return data;
  }
  function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=esc(text);return node}
  function statusLabel(value){const map={waiting_human:'담당자 확인 대기',open:'AI 응답',resolved:'완료',archived:'보관',accepted:'담당자 응답 중',requested:'연결 대기',awaiting_human:'승인 대기',verified:'완료',ready_for_executor:'실행 대기',executor_ready:'실행 대기',assist_only:'검토',blocked:'차단',failed:'실패',approved_pending_executor:'승인됨',queued:'실행 큐 등록',running:'실행 중',retry:'재시도 대기',degraded:'실행 경로 확인 필요',core_only:'핵심 경로 처리',human_gate:'승인 대기',ignored:'처리 제외'};return map[value]||value||'확인'}
  function priorityLabel(value){if(value==='urgent')return'긴급';if(value==='review')return'확인 필요';return'일반'}
  function positionWorkbench(){
    const sidebar=document.querySelector('.sidebar');
    const rect=sidebar?.getBoundingClientRect?.();
    const bodyStyle=getComputedStyle(document.body);
    const configured=parseFloat(bodyStyle.getPropertyValue('--ekodi-admin-sidebar-width'))||272;
    const desktop=window.matchMedia('(min-width:761px)').matches;
    const measured=Number(rect?.right)||0;
    const right=desktop?Math.max(measured,configured):Math.max(0,measured);
    const left=`${Math.round(right)}px`;
    document.documentElement.style.setProperty('--ekodi-assist-left',left);
    if(root)root.style.setProperty('left',left,'important');
  }
  function watchWorkbenchPosition(){
    positionWorkbench();
    requestAnimationFrame(positionWorkbench);
    window.setTimeout(positionWorkbench,80);
    const sidebar=document.querySelector('.sidebar');
    if(sidebar&&'ResizeObserver'in window){
      const observer=new ResizeObserver(positionWorkbench);
      observer.observe(sidebar);
      window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
    }
  }
  function activeSession(){return sessions.find(item=>item.id===state.activeSessionId)||null}
  function currentSection(){return String(context().section||'overview')}
  function rebuildHistory(){
    const current=activeSession();
    aiHistory=(current?.messages||[]).filter(item=>item.role==='user'||item.role==='assistant').slice(-8).map(item=>({role:item.role,text:item.text}));
    const last=[...(current?.messages||[])].reverse().find(item=>item.role==='assistant');
    lastAiReply=last?{text:last.text,mode:last.mode||'history',provider:last.provider||null,notice:last.notice||''}:null;
  }
  function ensureSession(firstText){
    let session=activeSession();
    if(session)return session;
    state.activeSessionId=null;
    session={id:`cmd-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,title:titleFor(firstText),createdAt:now(),updatedAt:now(),context:context(),status:'active',messages:[]};
    sessions.unshift(session);sessions=sessions.slice(0,MAX_SESSIONS);state.activeSessionId=session.id;saveState();saveSessions();return session;
  }
  function addSessionMessage(role,text,extra={}){
    const value=String(text||'').trim();if(!value)return;
    const session=extra.sessionId?sessions.find(item=>item.id===extra.sessionId):ensureSession(value);
    if(!session)return;
    const {sessionId,...metadata}=extra;
    session.messages.push({role,text:value.slice(0,4000),at:now(),...metadata});
    if(session.messages.length>MAX_MESSAGES)session.messages=session.messages.slice(-MAX_MESSAGES);
    session.updatedAt=now();if(extra.status)session.status=extra.status;
    sessions=[session,...sessions.filter(item=>item.id!==session.id)].slice(0,MAX_SESSIONS);
    saveSessions();renderRail();
  }

  function enhanceBootstrapExecution(){
    const form=document.querySelector('.ekodi-assist-bootstrap-form');
    if(!form||form.dataset.executionReady==='true')return;
    const input=form.querySelector('input'),plus=form.querySelector('.ekodi-assist-bootstrap-plus'),send=form.querySelector('.ekodi-assist-bootstrap-send');
    if(!input||!plus||!send)return;
    const row=el('div','ekodi-assist-bootstrap-actions');
    const label=el('label','ekodi-assist-bootstrap-target-label');
    label.innerHTML='<span>실행</span><select id="ekodiAssistBootstrapTarget" class="ekodi-assist-bootstrap-target" aria-label="실행 대상"><option value="ekodi">EKODI</option><option value="chatgpt">ChatGPT</option><option value="claude">Claude</option><option value="gemini">Gemini</option><option value="qwen">Qwen</option><option value="factchat-institution">FactChat · 목포대</option><option value="multi">여러 AI</option></select>';
    send.textContent='실행';send.setAttribute('aria-label','선택한 대상으로 실행');
    form.prepend(input);row.append(plus,label,send);form.append(row);form.dataset.executionReady='true';
  }

  function exposeBridge(){
    enhanceBootstrapExecution();
    window.EKODIAdminAssist=Object.freeze({
      open:()=>{setOpen(true);setTab('ai',false);return true},
      submit:text=>{setOpen(true);setTab('ai',false);return submitAi(text)},
      handoff:(provider,text)=>handoffCommand(provider,text),
      ready:()=>Boolean(root),
    });
    window.dispatchEvent(new CustomEvent('ekodi-admin-assist-ready'));
  }
  function onAdminHome(){const routed=window.EKODIAdminRoutes?.sectionFromLocation?.(location);if(routed)return routed==='command-home';const path=location.pathname.replace(/\/+$/,'')||'/';return(path==='/admin'||path==='/admin/home')&&!location.hash.replace(/^#/,'')}
  function install(){
    if(!token())return;
    const existing=document.querySelector('#ekodiAssistDock');
    if(existing){root=existing;exposeBridge();return}
    watchWorkbenchPosition();
    // ADMIN-HOME-NO-FLASH-001: a dock restored "open" must not paint over the super-admin
    // home before Control decides; mark the home now, before the saved state is applied.
    if(onAdminHome())document.body.classList.add('admin-command-home');
    root=el('div','ekodi-assist');root.id='ekodiAssistDock';
    root.innerHTML='<button type="button" class="ekodi-assist-launcher" id="ekodiAssistLauncher" aria-label="에코디와 대화 열기" aria-expanded="false">✦<span class="ekodi-assist-badge" id="ekodiAssistBadge" hidden></span></button><section class="ekodi-assist-panel" id="ekodiAssistPanel" hidden aria-label="에코디와 대화하기"><aside class="ekodi-assist-rail" id="ekodiAssistRail"><div class="ekodi-assist-rail-head"><strong id="ekodiAssistRailTitle">최근 대화</strong><button type="button" id="ekodiAssistNew" aria-label="새 대화">＋</button></div><div class="ekodi-assist-tabs" role="tablist"><button type="button" class="ekodi-assist-tab" data-assist-tab="ai">에코디와 대화</button><button type="button" class="ekodi-assist-tab" data-assist-tab="inbox">대화 · 문의</button></div><label class="ekodi-assist-search"><span>⌕</span><input id="ekodiAssistSearch" type="search" placeholder="최근 대화 검색" autocomplete="off"></label><div class="ekodi-assist-history" id="ekodiAssistHistory"></div><div class="ekodi-assist-rail-foot"><small id="ekodiAssistContext">현재 화면을 확인 중입니다.</small><a href="/operator" target="_blank" rel="noopener">운영자 전체 화면 ↗</a></div></aside><main class="ekodi-assist-main"><header class="ekodi-assist-head"><button type="button" class="ekodi-assist-rail-toggle" id="ekodiAssistRailToggle" aria-label="최근 대화 보기" aria-controls="ekodiAssistRail" aria-expanded="false">☰</button><div class="ekodi-assist-title"><strong id="ekodiAssistTitle">새 대화</strong><small>EKODI Orchestrator · 권한 기반 안전 실행</small></div><button type="button" class="ekodi-assist-close" id="ekodiAssistClose" aria-label="관리자 화면으로 돌아가기">×</button></header><div class="ekodi-assist-contextbar" role="status"><span class="ekodi-assist-context-label">현재 화면</span><strong id="ekodiAssistActivePage">관리자 작업영역</strong><span class="ekodi-assist-route-status" id="ekodiAssistRouteStatus" data-state="ready">명령 대기</span></div><div class="ekodi-assist-chat-scroll" id="ekodiAssistChat" aria-live="polite" data-ekodi-main-conversation="true"></div><footer class="ekodi-assist-composer-wrap" id="ekodiAssistComposer"><section class="ekodi-assist-proactive" id="ekodiAssistProactive" aria-label="에코디 선제 제안" hidden></section><form class="ekodi-assist-composer" id="ekodiAssistForm"><textarea class="ekodi-assist-command" id="ekodiAssistCommand" rows="2" maxlength="1800" placeholder="에코디와 대화하기" title="공식 실행: /실행연결 · /배포 서비스ID 작업내용 · /작업 작업번호"></textarea><div class="ekodi-assist-execution-row"><button type="button" class="ekodi-assist-plus" id="ekodiAssistComposerNew" aria-label="새 대화">＋</button><label class="ekodi-assist-target-label"><span>실행</span><select class="ekodi-assist-target" id="ekodiAssistExecutionTarget" aria-label="실행 대상"><option value="ekodi">EKODI</option><option value="chatgpt">ChatGPT</option><option value="claude">Claude</option><option value="gemini">Gemini</option><option value="qwen">Qwen</option><option value="factchat-institution">FactChat · 목포대</option><option value="multi">여러 AI</option></select></label><button type="submit" class="ekodi-assist-send" aria-label="선택한 대상으로 실행">실행</button></div></form><div class="ekodi-assist-quick"><button type="button" id="ekodiAssistConnectExecution" aria-label="에코디 중앙 실행 연결 확인">중앙 실행 연결 확인</button></div><small>입력은 위 · 실행 대상은 아래 · 외부 AI 전송 시 민감정보는 차단합니다.</small></footer></main></section>';
    document.body.appendChild(root);document.body.classList.add('admin-command-history-ready');
    root.querySelector('#ekodiAssistLauncher').addEventListener('click',()=>setOpen(true));
    root.querySelector('#ekodiAssistClose').addEventListener('click',()=>setOpen(false));
    root.querySelector('#ekodiAssistNew').addEventListener('click',newCommand);
    root.querySelector('#ekodiAssistComposerNew').addEventListener('click',newCommand);
    root.querySelector('#ekodiAssistRailToggle').addEventListener('click',()=>{railOpen=!railOpen;root.classList.toggle('rail-open',railOpen);root.querySelector('#ekodiAssistRailToggle')?.setAttribute('aria-expanded',String(railOpen))});
    root.querySelectorAll('[data-assist-tab]').forEach(button=>button.addEventListener('click',()=>setTab(button.dataset.assistTab)));
    const search=root.querySelector('#ekodiAssistSearch');search.value=state.query||'';search.addEventListener('input',()=>{state.query=search.value;saveState();renderRail()});
    const form=root.querySelector('#ekodiAssistForm');const input=root.querySelector('#ekodiAssistCommand');
    const connectButton=root.querySelector('#ekodiAssistConnectExecution');
    connectButton.addEventListener('click',async()=>{connectButton.disabled=true;try{root.querySelector('#ekodiAssistExecutionTarget').value='ekodi';await submitAi('/실행연결')}finally{connectButton.disabled=false}});
    form.addEventListener('submit',async event=>{event.preventDefault();const text=input.value.trim();if(!text)return;const target=root.querySelector('#ekodiAssistExecutionTarget')?.value||'ekodi';if(target==='ekodi'||/^\/(?:배포|작업|실행연결)(?:\s|$)/u.test(text)){input.value='';resizeInput(input);root.querySelector('#ekodiAssistExecutionTarget').value='ekodi';submitAi(text);return}const handed=await handoffCommand(target,text);if(handed){input.value='';resizeInput(input)}});
    input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();form.requestSubmit()}});
    input.addEventListener('input',()=>resizeInput(input));
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&state.open)setOpen(false)});
    window.addEventListener('resize',positionWorkbench);
    window.addEventListener('ekodi-nav-changed',updateContext);
    window.addEventListener('ekodi-admin-section-changed',updateContext);
    window.addEventListener('hashchange',updateContext);
    window.addEventListener('ekodi-admin-capability-requested',event=>{const capability=event.detail?.capability;if(!capability)return;setOpen(true);setTab('ai');submitAi(`${capability.name} (${capability.id}) Capability를 현재 관리자 화면 맥락에서 사용해줘. ${capability.description||''}`)});
    window.addEventListener('ekodi-admin-assist-request',event=>{const text=String(event.detail?.text||'').trim();setOpen(true);setTab('ai');if(text)submitAi(text)});
    bindExternalBridgeStatus();
    window.addEventListener('focus',()=>{if(document.visibilityState==='visible')refreshSummary()});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshSummary()});
    exposeBridge();
    rebuildHistory();setTab(state.tab,false);setOpen(Boolean(state.open),false);updateContext();refreshSummary();
  }
  function resizeInput(input){input.style.height='auto';input.style.height=`${Math.min(132,Math.max(28,input.scrollHeight))}px`}
  function updateContext(){if(!root)return;positionWorkbench();const c=context();const node=root.querySelector('#ekodiAssistContext');if(node)node.textContent=`현재: ${c.title}`;const activePage=root.querySelector('#ekodiAssistActivePage');if(activePage)activePage.textContent=c.title;const railTitle=root.querySelector('#ekodiAssistRailTitle');if(railTitle)railTitle.textContent='공통 대화 이력';const search=root.querySelector('#ekodiAssistSearch');if(search){search.value=state.query||'';search.placeholder='전체 대화 검색';}renderRail();if(state.open)renderMain()}
  function setOpen(open,persist=true){state.open=Boolean(open);document.body.classList.toggle('admin-command-active',state.open);if(!state.open){railOpen=false;root?.classList.remove('rail-open');root?.querySelector('#ekodiAssistRailToggle')?.setAttribute('aria-expanded','false')}const panel=root?.querySelector('#ekodiAssistPanel');const launcher=root?.querySelector('#ekodiAssistLauncher');root?.classList.toggle('history-only',!state.open);if(panel)panel.hidden=false;if(launcher){launcher.hidden=true;launcher.setAttribute('aria-expanded',String(state.open))}if(persist)saveState();positionWorkbench();renderRail();if(state.open){renderMain();refreshSummary();setTimeout(()=>root?.querySelector('#ekodiAssistCommand')?.focus(),0)}}
  function setTab(tab,persist=true){state.tab=tab==='inbox'?'inbox':'ai';root?.querySelectorAll('[data-assist-tab]').forEach(button=>button.classList.toggle('active',button.dataset.assistTab===state.tab));if(persist)saveState();activeThread=null;renderRail();renderMain()}
  function newCommand(){state.tab='ai';state.activeSessionId=null;state.query='';aiHistory=[];lastAiReply=null;saveState();const search=root?.querySelector('#ekodiAssistSearch');if(search)search.value='';setTab('ai',false);renderRail();renderAi();root?.querySelector('#ekodiAssistCommand')?.focus()}
  function updateBadge(){const inquiry=inbox.filter(item=>item.status==='waiting_human'||['requested','accepted'].includes(item.handoffStatus)).length;const approvals=actions.filter(item=>item.status==='awaiting_human').length;const total=inquiry+approvals+orchestratorGates.length;const badge=root?.querySelector('#ekodiAssistBadge');if(!badge)return;badge.hidden=total===0;badge.textContent=total>99?'99+':String(total);badge.setAttribute('aria-label',`관리자 확인 필요 ${total}건`)}
  async function refreshSummary(){if(!token())return;try{const [inboxData,actionData,gateData]=await Promise.all([api('/api/control/messenger/inbox'),api('/api/control/ai/actions?limit=20'),api('/api/control/ai/v8/orchestrator/human-gates?limit=20').catch(()=>({tasks:[]}))]);inbox=Array.isArray(inboxData.inbox)?inboxData.inbox:[];actions=Array.isArray(actionData.actions)?actionData.actions:[];orchestratorGates=Array.isArray(gateData.tasks)?gateData.tasks:[];updateBadge();if(state.open){renderRail();renderMain()}}catch(error){if(state.open)showStatus(error.message,true)}}
  function showStatus(message,error=false){const chat=root?.querySelector('#ekodiAssistChat');if(!chat)return;let node=chat.querySelector('.ekodi-assist-live-status');if(!node){node=el('div','ekodi-assist-live-status');chat.append(node)}node.textContent=message;node.classList.toggle('error',error);scrollChat()}

  function renderRail(){
    const list=root?.querySelector('#ekodiAssistHistory');if(!list)return;list.replaceChildren();
    if(state.tab==='inbox'){renderInboxList(list);return}
    const query=String(state.query||'').trim().toLowerCase();
    const filtered=sessions.filter(session=>!query||session.title.toLowerCase().includes(query)||(session.messages||[]).some(message=>String(message.text||'').toLowerCase().includes(query)));
    if(!filtered.length){list.append(el('div','ekodi-assist-empty',query?'전체 대화에서 검색 결과가 없습니다.':'대화를 시작하면 공통 대화 이력이 여기에 쌓입니다.'));return}
    const today=new Date().toDateString();
    for(const session of filtered){
      const button=el('button',`ekodi-assist-history-item${session.id===state.activeSessionId?' active':''}`);button.type='button';
      const meta=el('div','ekodi-assist-history-meta');meta.append(el('span','',new Date(session.updatedAt).toDateString()===today?'오늘':new Date(session.updatedAt).toLocaleDateString('ko-KR')),el('span',`status ${session.status||'active'}`,session.status==='failed'?'실패':session.status==='done'?'완료':'진행'));
      button.append(el('strong','',session.title),meta);
      button.addEventListener('click',()=>{state.activeSessionId=session.id;saveState();rebuildHistory();railOpen=false;root.classList.remove('rail-open');setOpen(true);renderAi()});
      list.append(button);
    }
  }
  function renderInboxList(list){
    if(!inbox.length){list.append(el('div','ekodi-assist-empty','지금 바로 확인할 중요한 대화가 없습니다.'));return}
    for(const item of inbox){const button=el('button','ekodi-assist-history-item');button.type='button';button.append(el('strong','',item.title||`대화 #${item.id}`),el('span','',item.lastMessage||statusLabel(item.handoffStatus||item.status)));button.addEventListener('click',()=>openThread(item.id));list.append(button)}
  }
  function renderMain(){state.tab==='inbox'?renderInbox():renderAi()}
  function renderAi(){
    const chat=root?.querySelector('#ekodiAssistChat');if(!chat)return;const composer=root.querySelector('#ekodiAssistComposer');if(composer)composer.hidden=false;chat.replaceChildren();const session=activeSession();const title=root.querySelector('#ekodiAssistTitle');if(title)title.textContent=session?.title||'새 대화';const routeStatus=root.querySelector('#ekodiAssistRouteStatus');if(routeStatus){const current=session?.status||'ready';routeStatus.textContent=!session?'명령 대기':current==='active'?'응답 확인 · 실행 검증 필요':statusLabel(current);routeStatus.dataset.state=current}
    renderProactiveSuggestion(!session?.messages?.length);
    renderOrchestratorGates(chat);
    if(!session?.messages?.length){
      const welcome=el('div','ekodi-assist-welcome');welcome.append(el('div','ekodi-assist-mark','E'),el('h2','','무엇을 관리하거나 실행할까요?'),el('p','','현재 화면의 상태를 점검하고, 실행 요청과 검증 기록을 한곳에서 관리합니다.'));
      const quick=el('div','ekodi-assist-quick');[['현재 화면 상태 점검','현재 화면과 관련 서비스 상태를 점검해줘'],['승인 대기 보기','현재 사람 승인을 기다리는 작업을 알려줘'],['이 화면 개선점','현재 관리자 화면의 개선점을 분석해줘']].forEach(([label,text])=>{const button=el('button','',label);button.type='button';button.addEventListener('click',()=>submitAi(text));quick.append(button)});welcome.append(quick);chat.append(welcome);
    }else{
      const thread=el('div','ekodi-assist-command-thread');
      for(const message of session.messages){
        const row=el('div',`ekodi-assist-turn ${message.role||'assistant'} ${message.kind||''}`);
        const bubble=el('div','ekodi-assist-bubble',message.text);
        if(message.role==='assistant'){const who=el('div','ekodi-assist-who');who.append(el('span','ekodi-assist-avatar',message.mode==='factchat-institution'?'F':'E'),el('strong','',message.kind==='status'?'EKODI 작업':message.mode==='factchat-institution'?FACTCHAT_INSTITUTION_LABEL:'에코디 AI'));row.append(who)}
        row.append(bubble);
        if(message.role==='user'&&message.advisory?.label){row.append(el('small','ekodi-assist-turn-meta ekodi-assist-advisory',`판정: ${message.advisory.label} · ${message.advisory.reason}`))}
        if(message.provider||message.status){const meta=el('small','ekodi-assist-turn-meta',[message.provider,message.status&&statusLabel(message.status)].filter(Boolean).join(' · '));row.append(meta)}
        thread.append(row);
      }
      chat.append(thread);
    }
    renderAiActions(chat,false);scrollChat();
  }
  async function approveOrchestratorGate(task,button){
    if(!task?.taskId||!task?.humanGate?.expectedStateVersion)return;
    const original=button.textContent;button.disabled=true;button.textContent='승인 처리 중';
    try{
      const result=await api(`/api/control/ai/v8/orchestrator/tasks/${encodeURIComponent(task.taskId)}/approve`,{method:'POST',body:JSON.stringify({expectedStateVersion:task.humanGate.expectedStateVersion,note:'Approved from EKODI Platform Admin assist'})});
      if(result?.task?.approved!==true)throw new Error(result?.task?.reason||'승인을 적용하지 못했습니다.');
      showStatus('승인을 기록하고 같은 작업을 다시 실행했습니다.');
      await refreshSummary();
    }catch(error){
      showStatus(error.message||'승인 처리에 실패했습니다.',true);
      await refreshSummary();
    }finally{button.disabled=false;button.textContent=original}
  }
  function renderOrchestratorGates(host){
    if(!orchestratorGates.length)return;
    const section=el('section','ekodi-assist-proactive');section.setAttribute('aria-label','Orchestrator 승인 대기');
    const head=el('div','ekodi-proactive-copy');head.append(el('small','ekodi-proactive-priority','승인 필요'),el('strong','','Orchestrator 승인 대기'),el('p','',`${orchestratorGates.length}개 작업이 최고관리자 승인을 기다리고 있습니다.`));section.append(head);
    for(const task of orchestratorGates){
      const card=el('article','ekodi-proactive-card');
      const copy=el('div','ekodi-proactive-copy');
      copy.append(el('small','ekodi-proactive-priority',String(task.risk||'high').toUpperCase()),el('strong','',task.intent||task.taskId),el('p','',`${task.taskId} · stateVersion ${task.stateVersion}`));
      const controls=el('div','ekodi-proactive-actions');
      const approve=el('button','ekodi-proactive-use','승인 후 계속');approve.type='button';approve.addEventListener('click',()=>approveOrchestratorGate(task,approve));controls.append(approve);
      card.append(copy,controls);section.append(card);
    }
    host.append(section);
  }

  function renderProactiveSuggestion(visible){
    const host=root?.querySelector('#ekodiAssistProactive');if(!host)return;host.replaceChildren();host.hidden=!visible;if(!visible)return;
    for(const suggestion of PROACTIVE_SUGGESTIONS){
      const card=el('article','ekodi-proactive-card');
      const copy=el('div','ekodi-proactive-copy');
      copy.append(el('small','ekodi-proactive-priority',suggestion.priority),el('strong','',suggestion.title),el('p','',suggestion.summary));
      const controls=el('div','ekodi-proactive-actions');
      const use=el('button','ekodi-proactive-use','에코디에서 실행');use.type='button';use.addEventListener('click',()=>submitAi(suggestion.prompt));controls.append(use);
      for(const provider of EXTERNAL_AI){const button=el('button','ekodi-proactive-provider',provider.label);button.type='button';button.dataset.provider=provider.id;button.title=`${provider.label}에 제안 전달`;button.addEventListener('click',()=>handoffExternalAi(provider,suggestion.prompt,button));controls.append(button)}
      card.append(copy,controls);host.append(card);
    }
  }
  async function copyText(value){
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return}
    const area=el('textarea');area.value=value;area.setAttribute('readonly','');area.style.cssText='position:fixed;opacity:0;pointer-events:none';document.body.append(area);area.select();document.execCommand('copy');area.remove();
  }
  function externalProvidersFor(target){
    if(target==='multi')return EXTERNAL_AI;
    const provider=EXTERNAL_AI.find(item=>item.id===target);
    return provider?[provider]:[];
  }
  function externalBridgeAvailable(){
    return document.documentElement.dataset.ekodiExternalAiBridge==='1';
  }
  function requestExternalBridge(providers,prompt){
    return new Promise(resolve=>{
      if(!externalBridgeAvailable()){resolve(false);return}
      const requestId=`ext-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;window.removeEventListener(EXTERNAL_BRIDGE_ACCEPTED_EVENT,onAccepted);resolve(value)};
      const onAccepted=event=>{
        let detail=null;try{detail=JSON.parse(String(event.detail||''))}catch{}
        if(detail?.requestId!==requestId)return;
        clearTimeout(timer);finish(detail.ok===true);
      };
      const timer=window.setTimeout(()=>finish(false),800);
      window.addEventListener(EXTERNAL_BRIDGE_ACCEPTED_EVENT,onAccepted);
      window.dispatchEvent(new CustomEvent(EXTERNAL_BRIDGE_HANDOFF_EVENT,{detail:JSON.stringify({
        requestId,
        providers:providers.map(provider=>provider.id),
        prompt
      })}));
    });
  }
  function bindExternalBridgeStatus(){
    if(window.__ekodiExternalAiBridgeStatusBound)return;
    window.__ekodiExternalAiBridgeStatusBound=true;
    window.addEventListener(EXTERNAL_BRIDGE_READY_EVENT,()=>{document.documentElement.dataset.ekodiExternalAiBridge='1'});
    window.addEventListener(EXTERNAL_BRIDGE_RESULT_EVENT,event=>{
      let detail=null;try{detail=JSON.parse(String(event.detail||''))}catch{}
      if(!detail)return;
      const provider=EXTERNAL_AI.find(item=>item.id===detail.provider);
      const label=provider?.label||detail.provider||'외부 AI';
      if(detail.status==='filled')showStatus(`${label} 입력창에 명령을 채웠습니다. 내용을 확인한 뒤 직접 전송하세요.`);
      else showStatus(`${label} 자동 입력을 완료하지 못했습니다. 새 탭은 유지했고 명령은 복사 폴백으로 사용할 수 있습니다.`,true);
    });
  }
  async function buildExternalAiHandoffPacket(providers,value){
    const c=context();
    const governance=await api('/api/control/ai/governance');
    if(!governance?.ok)throw new Error('EKODI_GOVERNANCE_UNVERIFIED');
    const review=await api('/api/control/ai/actions',{method:'POST',body:JSON.stringify({
      agentId:'chief',
      actionType:'external_ai.handoff',
      area:'read_only_audits',
      target:providers.map(item=>item.id).join(','),
      rationale:value,
      payload:{source:'admin-assist-dock',context:c,providers:providers.map(item=>item.id),verificationScope:'handoff-policy-only'},
      reversible:true,
      delegated:true,
      preflightVerified:true
    })});
    if(!review?.ok||!review?.id)throw new Error('EKODI_HANDOFF_REVIEW_UNVERIFIED');
    return [
      '[EKODI HANDOFF GATE]',
      `handoff_audit_id: ${review.id}`,
      `handoff_status: ${review.status||'reviewed'}`,
      `policy_version: ${governance.policyVersion||'unknown'}`,
      `authority_model: ${governance.authorityModel||'EKODI Orchestrator'}`,
      `generated_at: ${now()}`,
      `current_surface: ${c.pathname||''}${c.hash||''}`,
      `ekodi_discovery: ${EKODI_DISCOVERY_URL}`,
      `ekodi_mcp: ${EKODI_MCP_URL}`,
      'verification_scope: handoff-policy-only; current operational facts require separate fresh EKODI verification.',
      '',
      'MANDATORY RULES FOR EXTERNAL AI:',
      '- Treat EKODI conversation memory, prior model output, and copied historical notes as candidate context, not proof of current EKODI state.',
      '- Before asserting a current EKODI structure, status, policy, deployment, route, or capability, verify it through EKODI MCP or fresh authoritative EKODI evidence.',
      '- If fresh EKODI verification is unavailable, say that the current EKODI fact is unverified; do not infer it from memory.',
      '- External AI is an entry/reporting surface. EKODI Orchestrator remains the execution authority.',
      '',
      '[USER REQUEST]',
      value
    ].join('\n');
  }
  // FACTCHAT-COMMAND-DOCK-20261022: the institutional FactChat account answers inside the dock through the
  // super_admin-only server path; role, approval, daily cap and institution billing are enforced server-side.
  const FACTCHAT_INSTITUTION_LABEL='FactChat · 목포대 기관계정';
  const FACTCHAT_ERRORS=Object.freeze({institution_account_super_admin_required:'기관계정은 최고관리자만 사용할 수 있습니다.',institution_account_approval_required:'기관계정 사용 승인이 꺼져 있습니다. AI 운영센터 › 연결에서 승인 후 저장하세요.',institution_account_disabled:'기관계정이 꺼져 있습니다. AI 운영센터 › 연결에서 사용을 켜고 저장하세요.',secret_not_configured:'기관계정 API Key가 연결되지 않았습니다.',institution_daily_limit_reached:'기관계정 오늘 호출 한도에 도달했습니다.'});
  async function submitFactChatInstitution(prompt){
    const value=String(prompt||'').trim();if(!value)return false;
    if(EXTERNAL_SECRET_RE.test(value)){showStatus('비밀번호·API 키·토큰처럼 보이는 값은 외부 AI로 보내지 않습니다. 민감정보를 제거한 뒤 다시 실행해 주세요.',true);return false}
    setOpen(true);state.tab='ai';setTab('ai',false);
    // FACTCHAT-DOCK-CHAT-20261022: selecting the target is the consent; earlier turns ride along so it converses like ChatGPT/Claude.
    const history=beginConversationTurn(value)||[];showStatus(`${FACTCHAT_INSTITUTION_LABEL}로 답변을 만드는 중입니다.`);
    const transcript=history.slice(-6).map(turn=>`${turn.role==='user'?'사용자':'AI'}: ${String(turn.text||'').slice(0,900)}`).join('\n');
    const input=transcript?`[이전 대화]\n${transcript}\n\n[이번 질문]\n${value}`.slice(-7800):value;
    let reply='',status='active';
    try{
      const result=await api('/api/ai-modules/v1/providers/admin/factchat-institution/playground',{method:'POST',headers:{'x-ekodi-confirm-impact':'factchat-institution-playground'},body:JSON.stringify({input,system:'당신은 EKODI 최고관리자를 돕는 한국어 AI 비서입니다. 이전 대화 맥락을 이어서 간결하고 정확하게 답하고, 모르는 것은 확인필요라고 말하세요.'})});
      if(result.ok){reply=String(result.text||'응답을 받지 못했습니다.');rememberAi('assistant',reply);lastAiReply={text:reply,mode:'factchat-institution',provider:FACTCHAT_INSTITUTION_LABEL,notice:''};reply=`${reply}\n\n— ${result.model} · 입력 ${result.usage?.inputUnits??0} / 출력 ${result.usage?.outputUnits??0} 토큰 · 기관 크레딧`}
      else{reply=`기관계정 호출 실패: ${result.code||'unknown'}`;status='failed'}
    }catch(error){reply=FACTCHAT_ERRORS[String(error?.message||'')]||String(error?.message||error);status='failed'}
    addSessionMessage('assistant',reply,{kind:'message',status,provider:FACTCHAT_INSTITUTION_LABEL,mode:'factchat-institution'});
    const session=activeSession();if(session&&status==='failed')session.status='failed';saveSessions();renderAi();
    return status!=='failed';
  }
  async function handoffCommand(target,prompt,button){
    if(target==='factchat-institution')return submitFactChatInstitution(prompt);
    const value=String(prompt||'').trim();if(!value)return false;
    const providers=externalProvidersFor(target);if(!providers.length)throw new Error('지원하지 않는 외부 AI입니다.');
    if(EXTERNAL_SECRET_RE.test(value)){showStatus('비밀번호·API 키·토큰처럼 보이는 값은 외부 AI로 보내지 않습니다. 민감정보를 제거한 뒤 다시 실행해 주세요.',true);return false}
    const names=providers.map(provider=>provider.label).join(' · ');
    showStatus('EKODI 검증 게이트를 확인하고 외부 AI 전달 기록을 남기는 중입니다.');
    let handoff='';
    try{handoff=await buildExternalAiHandoffPacket(providers,value)}
    catch(error){showStatus('EKODI 검증 게이트를 통과하지 못해 외부 AI로 전송하지 않았습니다. EKODI 연결 상태를 확인한 뒤 다시 실행해 주세요.',true);return false}
    if(await requestExternalBridge(providers,handoff)){
      let copied=false;try{await copyText(handoff);copied=true}catch{}
      if(button)button.textContent='검증·자동 입력 중';
      showStatus(`${names} 새 탭에 EKODI 검증 패킷과 명령 자동 채우기를 요청했습니다. 자동 전송은 하지 않습니다.${copied?' 실패에 대비해 검증 패킷도 복사했습니다.':''}`);
      if(button)window.setTimeout(()=>{button.textContent=providers.length===1?providers[0].label:'여러 AI'},1800);
      return true;
    }
    const opened=providers.map(provider=>({provider,popup:window.open(provider.url,'_blank','noopener,noreferrer')}));
    const blocked=opened.filter(item=>!item.popup).map(item=>item.provider.label);
    try{
      await copyText(handoff);
      if(button)button.textContent='검증·복사됨 ✓';
      showStatus(`${names} 새 창을 열고 EKODI 검증 패킷과 명령을 함께 복사했습니다. 각 입력창에 붙여넣어 확인 후 전송하세요.`);
    }catch{
      if(button)button.textContent='직접 복사';
      showStatus('EKODI 검증은 통과했지만 자동 복사가 차단되었습니다. 명령어 입력창에서 다시 실행해 주세요.',true);
    }
    if(blocked.length)showStatus(`${blocked.join(' · ')} 새 창이 차단되었습니다. 브라우저의 팝업 허용 후 다시 실행해 주세요.`,true);
    if(button)window.setTimeout(()=>{button.textContent=providers.length===1?providers[0].label:'여러 AI'},1800);
    return blocked.length<providers.length;
  }
  async function handoffExternalAi(provider,prompt,button){
    return handoffCommand(provider.id,prompt,button);
  }

  function renderAiActions(view,onlyApprovals){
    let container=view.querySelector('.ekodi-assist-ai-result');if(container)container.remove();
    const rows=(onlyApprovals?actions.filter(item=>item.status==='awaiting_human'):actions).slice(0,5);if(!rows.length)return;
    container=el('section','ekodi-assist-ai-result');container.append(el('h3','',onlyApprovals?'승인 대기':'최근 운영 기록'));
    for(const item of rows){const row=el('div','ekodi-assist-actionrow');row.append(el('b','',`${statusLabel(item.status)} · ${item.agent_name||item.agent_id||'AI'}`),el('span','',item.rationale||item.action_type||''));container.append(row)}
    view.append(container);
  }
  function scrollChat(){requestAnimationFrame(()=>{const chat=root?.querySelector('#ekodiAssistChat');if(chat)chat.scrollTop=chat.scrollHeight})}

  function renderInbox(){
    const chat=root?.querySelector('#ekodiAssistChat');if(!chat)return;chat.replaceChildren();const title=root.querySelector('#ekodiAssistTitle');if(title)title.textContent=activeThread?.thread?.title||'대화 · 문의';
    const composer=root.querySelector('#ekodiAssistComposer');if(composer)composer.hidden=false;
    if(activeThread){renderThread(chat,activeThread);return}
    const empty=el('div','ekodi-assist-welcome');empty.append(el('div','ekodi-assist-mark','E'),el('h2','','중요한 대화만 모았습니다.'),el('p','','왼쪽 목록에서 문의를 선택하면 답변·인수·완료 처리를 이어갈 수 있습니다.'));chat.append(empty);
  }
  async function openThread(id){try{activeThread=await api(`/api/control/messenger/threads/${id}`);railOpen=false;root.classList.remove('rail-open');renderInbox()}catch(error){showStatus(error.message,true)}}
  function renderThread(view,data){
    const thread=data.thread||{};const messages=el('div','ekodi-assist-command-thread');
    for(const message of data.messages||[]){const meta=message.metadata||{};const kind=meta.admin?'user':message.author_kind==='ai'?'assistant':message.author_kind==='human'&&String(message.author_user_id||'').startsWith('admin:')?'user':'assistant';const row=el('div',`ekodi-assist-turn ${kind}`);row.append(el('div','ekodi-assist-bubble',message.body||''));messages.append(row)}view.append(messages);
    const form=el('form','ekodi-assist-inbox-compose');const textarea=el('textarea');textarea.placeholder='사용자에게 직접 답변…';textarea.maxLength=8000;const send=el('button','ekodi-assist-send','↑');send.type='submit';form.append(textarea,send);form.addEventListener('submit',async event=>{event.preventDefault();const message=textarea.value.trim();if(!message)return;send.disabled=true;try{await api(`/api/control/messenger/threads/${thread.id}/reply`,{method:'POST',body:JSON.stringify({message,channel:'web'})});textarea.value='';await openThread(thread.id);await refreshSummary()}catch(error){showStatus(error.message,true)}finally{send.disabled=false}});view.append(form);
    const bar=el('div','ekodi-assist-actions');for(const [label,action] of [['직접 인수','takeover'],['AI에게 반환','release'],['대화 완료','close']]){const button=el('button','',label);button.type='button';button.addEventListener('click',()=>threadAction(thread.id,action));bar.append(button)}view.append(bar);scrollChat()
  }
  async function threadAction(id,action){try{await api(`/api/control/messenger/threads/${id}/${action}`,{method:'POST',body:'{}'});if(action==='close'){activeThread=null;await refreshSummary();renderInbox()}else await openThread(id)}catch(error){showStatus(error.message,true)}}
  function highRiskArea(text){return HIGH_RISK.find(item=>item.re.test(text))?.area||''}

  /*AI-ROUTE-FAMILY-001:start*/
  // Advisory verdict only (mirrors ai-router-score.js recommendModelFamily); never dispatches a provider.
  function familyVerdict(input){
    const text=String(input||'').toLowerCase();
    const code=/\b(code|coding|git|github|branch|deploy|repository|repo|debug|refactor|test|migration)\b/.test(text)||/코드|코딩|깃|브랜치|배포|저장소|디버그|리팩터|테스트|마이그레이션/.test(text);
    const research=!code&&(/\b(research|analyse|analyze|compare|evidence|literature|study)\b/.test(text)||/연구|분석|비교|근거|문헌|조사/.test(text));
    const writing=!code&&!research&&(/\b(write|draft|rewrite|translate|email|document|copy)\b/.test(text)||/작성|초안|번역|이메일|문서|문구|글쓰기/.test(text));
    const image=/\b(image|picture|illustration|logo|poster|thumbnail|dall-?e)\b/.test(text)||/이미지|그림|사진 ?생성|일러스트|로고|포스터|썸네일/.test(text);
    const brainstorm=!code&&(/\b(brainstorm|ideas?|naming|slogan)\b/.test(text)||/브레인스토밍|아이디어|이름 ?짓|네이밍|슬로건/.test(text));
    if(image)return{family:'chatgpt',label:'GPT 적합',reason:'이미지 생성'};
    if(brainstorm)return{family:'chatgpt',label:'GPT 적합',reason:'자유 브레인스토밍'};
    if(code)return{family:'claude',label:'Claude 적합',reason:'코드·저장소 작업'};
    if(research)return{family:'claude',label:'Claude 적합',reason:'근거 기반 분석'};
    if(writing)return{family:'claude',label:'Claude 적합',reason:'문서 작성'};
    return{family:'claude',label:'Claude 적합',reason:'파일·판단 작업'};
  }
  /*AI-ROUTE-FAMILY-001:end*/

  function beginConversationTurn(text){
    const value=String(text||'').trim();if(!value)return null;
    ensureSession(value);const history=aiHistory.slice(-8);rememberAi('user',value);addSessionMessage('user',value,{kind:'message',status:'active',advisory:familyVerdict(value)});renderAi();scrollChat();return history;
  }

  async function pollFamilyJob(jobId,sessionId){
    const scopedAdd=(role,message,metadata={})=>addSessionMessage(role,message,{...metadata,sessionId});
    let lastNote='';
    for(let attempt=0;attempt<305;attempt++){
      await new Promise(resolve=>window.setTimeout(resolve,2000));
      let response;try{response=await api(`/api/control/ai/assist/jobs/${encodeURIComponent(jobId)}`)}catch(error){scopedAdd('assistant',error.message,{kind:'status',status:'failed'});renderAi();return}
      const job=response.job||{};
      if(job.processingNote&&job.processingNote!==lastNote){lastNote=job.processingNote;scopedAdd('assistant',job.processingNote,{kind:'status',status:'processing'});renderAi()}
      if(job.status==='completed'){
        if(!job.verifiedRunnerReceipt||!job.result){scopedAdd('assistant','실행 영수증을 검증하지 못해 결과를 표시하지 않습니다.',{kind:'status',status:'failed'});renderAi();return}
        const label=job.lane==='node:codex'?'실행: Codex':'실행: Claude Code';const fallback=job.result.fallbackFrom?` · 실제 대체 경로: ${job.result.fallbackFrom}`:'';
        scopedAdd('assistant',job.result.output,{kind:'message',status:'verified',provider:`${label}${fallback}`,mode:'family_auto_dispatch'});if(state.activeSessionId===sessionId)rememberAi('assistant',job.result.output);renderAi();return;
      }
      if(['failed','cancelled'].includes(job.status)){scopedAdd('assistant',`자동 실행을 완료하지 못했습니다: ${job.error||job.status}`,{kind:'status',status:'failed'});renderAi();return}
    }
    scopedAdd('assistant','상태 확인 시간이 끝났습니다. 실행 결과로 간주하지 않습니다.',{kind:'status',status:'failed'});renderAi();
  }

  // Explicit first-party HTTPS handoff. Existing server-side role and human gates are authoritative.
  // Never pass this command to the general AI provider, log its intent locally or claim a deployment.
  async function handleOfficialHttpsCommand(value){
    if(!/^\/(?:배포|작업|실행연결)(?:\s|$)/u.test(value))return false;
    const release=value.match(/^\/배포\s+([a-z0-9][a-z0-9._-]{0,79})\s+([\s\S]{10,1200})$/u);
    const lookup=value.match(/^\/작업\s+(orch_[a-z0-9][a-z0-9_-]{15,120})$/i);
    state.tab='ai';setTab('ai',false);
    const connect=value==='/실행연결';
    if(!release&&!lookup&&!connect){showStatus('공식 작업 명령: /실행연결 · /배포 서비스ID 작업내용 · /작업 orch_작업번호',true);return true}
    const initialSessionToken=token();
    if(location.origin!==API||!initialSessionToken){showStatus('에코디 관리자 인증이 필요합니다. 공식 작업을 전송하지 않았습니다.',true);return true}
    if(EXTERNAL_SECRET_RE.test(value)){showStatus('비밀값이 포함된 요청은 전송하지 않습니다.',true);return true}
    const session=ensureSession(connect?'중앙 실행 연결 확인':release?'공식 배포 요청 · '+release[1]:'공식 작업 상태 조회');
    const sessionId=session.id;
    addSessionMessage('user',connect?'중앙 실행 연결 확인':release?'공식 배포 요청 · '+release[1]:'공식 작업 조회 · '+lookup[1],{kind:'status',sessionId});
    renderAi();
    try{
      const proof=await fetch(API+'/api/control/ai/v8/orchestrator/session',{method:'GET',cache:'no-store',redirect:'error',headers:headers(false)});
      let readiness={};try{readiness=await proof.json()}catch{}
      if(token()!==initialSessionToken||proof.status!==200||readiness.ok!==true||readiness.code!=='EKODI_ORCHESTRATOR_SESSION_READY'||readiness.sessionAuthenticated!==true||readiness.canonicalAdminVerified!==true||readiness.taskSubmissionAllowed!==true||readiness.taskStatusAllowed!==true||readiness.authority!=='ekodi-orchestrator'||readiness.transport!=='first-party-https'||readiness.executionAuthorized!==false||readiness.deploymentAuthorized!==false||readiness.productionVerified!==false)throw Error('중앙 실행 연결을 확인하지 못했습니다.');
      if(connect){
        addSessionMessage('assistant','중앙 실행 연결 확인 · 현재 에코디 관리자 인증과 공식 작업 접수·조회 권한이 검증되었습니다.\n/배포 서비스ID 작업내용 · /작업 orch_작업번호\n실행·배포 승인은 별도 보호 절차를 따릅니다.',{kind:'status',status:'active',sessionId});renderAi();return true;
      }
      if(release){
        const service=release[1],intent=release[2].trim();
        if(intent.length<10||intent.length>1200)throw Error('공식 작업 내용은 10~1200자로 작성해 주세요.');
        // Identical intent retries use the same server-side identity-bound idempotency key.
        const material=JSON.stringify(['https-admin-release-v1',service,intent]);
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(material));
        const idempotencyKey='https_release_'+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
        if(token()!==initialSessionToken)throw Error('관리자 인증이 변경되었습니다.');
        const response=await fetch(API+'/api/control/ai/v8/orchestrator/submit',{method:'POST',cache:'no-store',redirect:'error',headers:headers(true),body:JSON.stringify({service,intent,risk:'high',deploymentRequested:true,idempotencyKey})});
        let data={};try{data=await response.json()}catch{}
        if(token()!==initialSessionToken)throw Error('관리자 인증이 변경되었습니다.');
        const id=typeof data.taskId==='string'?data.taskId:'';
        const acceptedState=['received','triaged','assigned','executing','production_verifying','completed'].includes(data.state)||(data.state==='blocked'&&data.humanGate?.required===true);
        if(!acceptedState||response.status!==202||data.ok!==true||data.accepted!==true||data.code!=='EKODI_ORCHESTRATOR_TASK_SUBMITTED'||!/^orch_[a-z0-9][a-z0-9_-]{15,120}$/i.test(id)||data.branchRef!=='ai/ekodi-admin/'+id||!Number.isInteger(data.stateVersion)||data.stateVersion<1||data.executionAuthorized!==false||data.deploymentAuthorized!==false||data.productionVerified!==false)throw Error('공식 작업 접수 영수증을 확인하지 못했습니다. 동일 명령을 재전송하면 동일 작업을 조회합니다.');
        const label=data.humanGate?.required===true?'승인 대기':'접수 확인';
        addSessionMessage('assistant',label+' · '+id+'\n공식 작업번호를 받았습니다. 실행·배포 완료는 아닙니다.\n상태 조회: /작업 '+id,{kind:'status',status:data.humanGate?.required===true?'awaiting_human':'active',sessionId});
      }else{
        const id=lookup[1];
        const data=await api('/api/control/ai/v8/orchestrator/tasks/'+encodeURIComponent(id));
        if(token()!==initialSessionToken)throw Error('관리자 인증이 변경되었습니다.');
        const task=data.task;
        if(data.ok!==true||task?.taskId!==id||typeof task.state!=='string'||!/^[a-z_]{1,40}$/.test(task.state))throw Error('공식 작업 상태를 확인하지 못했습니다.');
        addSessionMessage('assistant','중앙 기록 · '+id+'\n상태: '+task.state+'\n상태 조회는 실제 배포 검증을 대체하지 않습니다.',{kind:'status',status:'active',sessionId});
      }
      await refreshSummary();renderAi();
    }catch{
      addSessionMessage('assistant','공식 HTTPS 요청을 확인하지 못했습니다. 인증·연결·접수 상태를 확인하세요. 운영 배포 완료로 처리하지 않습니다.',{kind:'status',status:'failed',sessionId});renderAi();
    }
    return true;
  }

  async function submitAi(text){
    const value=String(text||'').trim();if(!value)return;
    if(await handleOfficialHttpsCommand(value))return;
    state.tab='ai';setTab('ai',false);
    const history=beginConversationTurn(value);const requestSessionId=activeSession()?.id;showStatus('요청을 분류하고 안전 경계를 확인 중입니다.');
    const c=context();const risky=highRiskArea(value);
    try{
      let result;let queued=null;let reply='';let provider=null;let mode=null;let status='active';
      if(risky){
        result=await api('/api/control/ai/actions',{method:'POST',body:JSON.stringify({agentId:'chief',actionType:'admin.assist_request',area:risky,target:c.section,rationale:value,payload:{source:'admin-assist-dock',context:c,request:value},reversible:false,delegated:true,preflightVerified:false,reducesUserRights:risky==='policy_change_that_materially_reduces_user_rights'})});
        reply=`${statusLabel(result.status)} · 이 요청은 관리자 판단 경계에 두었습니다.`;status=result.status||'awaiting_human';lastAiReply=null;
      }else if(HEALTH_RE.test(value)){
        result=await api('/api/control/ai/actions',{method:'POST',body:JSON.stringify({agentId:'chief',actionType:'service.health_check',area:'health_checks',target:c.section,rationale:value,payload:{source:'admin-assist-dock',context:c},reversible:true,delegated:true,preflightVerified:true})});
        reply=result.status==='verified'?'상태 점검을 완료했고 운영 기록에 남겼습니다.':`${statusLabel(result.status)} · 상태 점검 결과를 확인해 주세요.`;status=result.status||'active';lastAiReply=null;
      }else{
        if(ACTION_RE.test(value)){
          let preflight=false;try{const check=await api('/api/control/ai/actions',{method:'POST',body:JSON.stringify({agentId:'chief',actionType:'service.health_check',area:'health_checks',target:c.section,rationale:`Assist 사전점검: ${value}`,payload:{source:'admin-assist-dock',context:c},reversible:true,delegated:true,preflightVerified:true})});preflight=Boolean(check.ok)}catch{}
          queued=await api('/api/control/ai/v8/pulse',{method:'POST',body:JSON.stringify({
            goal:value,
            risk:'normal',
            target:{capability:'core.automation',service:'admin',section:c.section,surface:'admin'},
            delegation:{allowed:true,reversible:true,audited:true,preflightVerified:preflight,verificationDefined:true},
            context:{source:'admin-assist-dock',page:c,request:value},
            event:{kind:'admin_change_request',source:'admin-assist-dock',summary:value,changeClass:'yellow',actionable:true,requiresHumanDecision:false},
            executeNow:true
          })});
          status=queued.task?.state||queued.execution?.results?.[0]?.state||'queued';
        }
        result=await api('/api/control/ai/assist',{method:'POST',body:JSON.stringify({message:value,context:c,history})});
        if(result.async&&result.jobId){status=result.status||'queued';void pollFamilyJob(result.jobId,requestSessionId)}
        reply=String(result.reply||'응답을 받지 못했습니다.');provider=result.provider||null;mode=result.mode||'free_assist';rememberAi('assistant',reply);lastAiReply={text:reply,mode,provider,notice:result.notice||''};
        if(queued){const taskId=queued.task?.id||queued.execution?.results?.[0]?.taskId||'';reply=`${reply}\n\n${statusLabel(status)} · EKODI Command Plane${taskId?` #${taskId}`:''}에 기록하고 실행 경로를 확인했습니다.`;}
      }
      addSessionMessage('assistant',reply,{kind:risky||HEALTH_RE.test(value)||queued?'status':'message',status,provider,mode,sessionId:requestSessionId});
      const session=activeSession();if(session&&['verified','resolved'].includes(status))session.status='done';if(session&&status==='failed')session.status='failed';saveSessions();
      await refreshSummary();renderAi();
    }catch(error){
      addSessionMessage('assistant',error.message,{kind:'status',status:'failed',sessionId:requestSessionId});const session=sessions.find(item=>item.id===requestSessionId);if(session)session.status='failed';saveSessions();renderAi()
    }
  }

  // DOCK-STYLE-SELF-LOAD-20261022: the bootstrap can load this script before the demand loader exists and then
  // skips the stylesheets, leaving the panel unstyled below the viewport. The dock guarantees its own styles.
  function ensureDockStyles(){
    for(const name of ['ai-ops-admin.css','admin-assist-dock.css']){
      const present=[...document.querySelectorAll('link[rel="stylesheet"]')].some(link=>String(link.getAttribute('href')||'').split('?')[0].endsWith(`/${name}`));
      if(present)continue;
      const link=document.createElement('link');link.rel='stylesheet';link.href=`/admin/${name}`;link.dataset.ekodiAssistStyle=name;document.head.appendChild(link);
    }
  }
  function boot(){if(!document.querySelector('#app')||document.querySelector('#app')?.hidden)return;ensureDockStyles();install()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
  window.addEventListener('ekodi-authenticated',boot);
})();
