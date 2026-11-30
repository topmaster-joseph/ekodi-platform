
/**
 * Fresh citizen page: intentionally independent of legacy boardPage and
 * queue/publish polling. Existing EKODI shell/header is reused, not the old UI.
 */
const content = '<style>body.board-voices .board-head{display:flex;flex-direction:column;align-items:flex-start;gap:6px}body.board-voices .board-head .note{margin:0;font-size:13px}body.board-voices .board-head .board-actions{display:flex;width:100%;justify-content:flex-start;align-items:center;margin:4px 0 0;gap:8px}body.board-voices details.notice-record>summary.row-head{display:flex;flex-wrap:nowrap;align-items:center;gap:10px}body.board-voices details.notice-record>summary.row-head>.row-no{flex:0 0 3ch;text-align:center;font-size:12px;color:#64748b;font-variant-numeric:tabular-nums}body.board-voices details.notice-record>summary.row-head>strong{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}body.board-voices details.notice-record[open]>summary.row-head>strong{white-space:normal}body.board-voices details.notice-record>summary.row-head>.row-date{flex:0 0 auto;white-space:nowrap;font-size:12px;color:#64748b}@media(max-width:600px){body.board-voices details.notice-record>summary.row-head{gap:6px}body.board-voices details.notice-record>summary.row-head>.row-no{flex-basis:2ch}body.board-voices details.notice-record>summary.row-head>.row-date{font-size:11px}}body.board-voices .notice-search{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0}body.board-voices .notice-search label{font-weight:600;font-size:13px}body.board-voices .notice-search input{flex:1 1 220px;max-width:420px;min-height:36px;border:1px solid #cbd5e1;border-radius:6px;padding:7px 10px;box-sizing:border-box}body.board-voices #freshStatus{font-size:13px;margin:8px 0}body.board-voices #freshStatus:empty{display:none}body.board-voices #freshForm{margin:12px 0;padding:14px;border:1px solid #d7dfe8;border-radius:8px}body.board-voices #freshForm[hidden]{display:none}body.board-voices #freshMessage{display:block;box-sizing:border-box;width:100%;min-height:140px;margin:8px 0;padding:10px;border:1px solid #cbd5e1;border-radius:6px}body.board-voices #freshTitle{display:block;box-sizing:border-box;width:100%;min-height:40px;margin:6px 0 10px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font-weight:600}body.board-voices .voice-share{margin-top:8px}body.board-voices details.is-shared>summary{outline:2px solid #2b6cb0;outline-offset:2px;border-radius:6px}body.board-voices .voice-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px}body.board-voices .voice-actions button{margin:0}body.board-voices .row-body a,body.board-voices .fresh-reply a{color:#1d4ed8;text-decoration:underline;overflow-wrap:anywhere;word-break:break-all}</style>'+
  '<style>body.board-voices .fresh-replies{border-top:1px solid #d9e2ec;margin-top:12px;padding-top:10px}body.board-voices .fresh-replies h3{margin:0 0 8px;font-size:14px}body.board-voices .fresh-reply{border-top:1px solid #e5edf5;padding:9px 0}body.board-voices .fresh-reply small{display:block;color:#64748b;font-size:12px}body.board-voices .fresh-reply p{margin:5px 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}body.board-voices .fresh-reply-actions,body.board-voices .fresh-reply-tools{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}body.board-voices .fresh-reply-form{margin-top:10px;display:grid;gap:7px}body.board-voices .fresh-reply-form[hidden]{display:none}body.board-voices .fresh-reply-form textarea,body.board-voices .fresh-reply-form input{box-sizing:border-box;width:100%;border:1px solid #bac8d7;border-radius:6px;padding:8px;font:inherit}body.board-voices .fresh-reply-form textarea{min-height:82px}body.board-voices .fresh-replies button{min-height:38px;padding:6px 10px}body.board-voices .fresh-reply-status{font-size:12px;color:#375473}</style>'+
  '<div class="notice-search"><label for="freshSearch">의견 검색</label><input id="freshSearch" type="search" placeholder="제목·내용 검색"></div>'+
  '<p id="freshStatus" role="status" aria-live="polite"></p>'+
  '<form id="freshForm" hidden><label for="freshTitle">제목</label><input id="freshTitle" type="text" maxlength="160" required placeholder="제목을 입력해 주세요."><label for="freshMessage">시민의견</label><textarea id="freshMessage" maxlength="12000" rows="6" required placeholder="의견을 작성해 주세요."></textarea><div class="admin-actions"><button type="submit">등록</button><button id="freshCancel" type="button" class="secondary">취소</button></div></form>'+
  '<section id="freshList" aria-label="등록된 시민의견" aria-busy="true"><p class="board-loading" role="status" aria-live="polite"><span class="board-spinner" aria-hidden="true"></span>시민의견 목록을 불러오는 중입니다…</p></section>';
export const freshVoiceClient = String.raw`
(async()=>{
  const el=id=>document.getElementById(id),form=el('freshForm'),status=el('freshStatus'),list=el('freshList'),search=el('freshSearch');
  const root=location.pathname.startsWith('/seonammedi/board/')?'/seonammedi/board':'/board';
  const api=root+'/api/voices-fresh',KEY='sb-renzehysxirjilvdxacv-auth-token';
  const storageList=()=>{const items=[];try{items.push(localStorage)}catch{}try{items.push(sessionStorage)}catch{}return items};
  let posts=[],adminAllowed=false,loggedIn=false,listReady=false;
  const listSettled=()=>{try{list.setAttribute('aria-busy','false')}catch{}};
  const readSessions=()=>{const list=[];for(const st of storageList())try{const d=JSON.parse(st.getItem(KEY)||'null'),s=d?.currentSession||d?.session||d;if(s?.access_token)list.push({s,st})}catch{}return list.sort((a,b)=>Number(b.s.expires_at||0)-Number(a.s.expires_at||0))};
  async function accessToken(){
    const sessions=readSessions(),now=Math.floor(Date.now()/1000);
    const fresh=sessions.find(x=>Number(x.s.expires_at||0)>now+30);
    if(fresh)return fresh.s.access_token;
    const item=sessions.find(x=>x.s.refresh_token);if(!item)return '';
    try{
      const response=await fetch('https://renzehysxirjilvdxacv.supabase.co/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_','content-type':'application/json'},body:JSON.stringify({refresh_token:item.s.refresh_token}),cache:'no-store'});
      const data=await response.json().catch(()=>null);if(!response.ok||!data?.access_token)return '';
      const next={access_token:data.access_token,refresh_token:data.refresh_token||item.s.refresh_token,expires_at:Number(data.expires_at||0)||now+Number(data.expires_in||3600)};
      item.st.setItem(KEY,JSON.stringify(next));return next.access_token;
    }catch{return ''}
  }
  async function request(route,opts={}){
    const r=await fetch(api+route,{cache:'no-store',...opts}),d=await r.json().catch(()=>({}));
    if(!r.ok||d.ok===false)throw Error(d.error||'request_failed');
    return d;
  }
  const attemptKey='ekodi:seonammedi:voices:login-once:'+location.pathname;
  async function finishHandoff(){
    const params=new URLSearchParams(location.hash.replace(/^#/,''));
    const tokenHash=params.get('ekodi_token');if(!tokenHash)return;
    const type=params.get('ekodi_type')||'email';
    // Erase the one-time credential before the first network request.
    history.replaceState(null,'',location.pathname+location.search);
    if(type!=='email')throw Error('지원되지 않는 로그인 확인 방식입니다.');
    const response=await fetch('https://renzehysxirjilvdxacv.supabase.co/auth/v1/verify',{
      method:'POST',headers:{apikey:'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_','content-type':'application/json'},
      body:JSON.stringify({token_hash:tokenHash,type}),cache:'no-store',referrerPolicy:'no-referrer'
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data?.access_token)throw Error('Google 인증값을 세션으로 연결하지 못했습니다. 글쓰기로 다시 시도해 주세요.');
    const savedSession=JSON.stringify({
      access_token:data.access_token,refresh_token:data.refresh_token||'',
      expires_at:Number(data.expires_at||0)||Math.floor(Date.now()/1000)+Number(data.expires_in||3600),user:data.user||null
    });
    let saved=false;
    // Keep both browser storage scopes in sync. A stale token in the other
    // scope must not win over a fresh, Google-verified handoff after reload.
    for(const st of storageList())try{st.setItem(KEY,savedSession);saved=true}catch{}
    if(!saved)throw Error('브라우저에서 로그인 정보를 저장할 수 없습니다. 사이트 저장소 설정을 확인해 주세요.');
    try{sessionStorage.removeItem(attemptKey)}catch{}
  }
  function autoLoginOnce(){
    // Same-origin, per-tab guard: a cancelled/failed handoff must not loop.
    try{
      if(sessionStorage.getItem(attemptKey)==='1')return false;
      sessionStorage.setItem(attemptKey,'1');
    }catch{return false}
    beginLogin();return true;
  }
  async function session(){
    const token=await accessToken();
    // Old EKODI/Supabase logins can coexist in local and session storage.
    // Verify each candidate on the server instead of treating the first
    // unexpired token as authoritative. Never infer privileges from storage.
    const candidates=[token,...readSessions().map(item=>item.s.access_token)].filter(Boolean);
    for(const candidate of new Set(candidates)){
      try{
        const r=await fetch(root+'/api/auth/session',{headers:{authorization:'Bearer '+candidate},cache:'no-store'});
        const d=await r.json().catch(()=>({}));
        if(r.ok&&d?.authenticated===true&&(d?.provider==='ekodi'||d?.provider==='google'))return candidate;
      }catch{}
    }
    return null;
  }
  function beginLogin(intent='compose',voiceId=0){
    const dest=new URL(location.href);
    dest.hash='';dest.searchParams.delete('auth_attempt');dest.searchParams.delete('choose_account');
    if(intent==='reply'&&voiceId>0){dest.searchParams.delete('compose');dest.searchParams.set('reply_to',String(voiceId));dest.searchParams.set('id',String(voiceId))}
    else{dest.searchParams.delete('reply_to');dest.searchParams.set('compose','1')}
    const url=new URL('https://ekodi.kr/auth/');
    url.searchParams.set('site','seonammedi');url.searchParams.set('direct','1');
    url.searchParams.set('purpose','seonammedi-board-write');url.searchParams.set('select_account','1');
    url.searchParams.set('return_to',dest.href);
    location.assign(url.href);
  }
  function message(value){status.textContent=value}
  function showEditor(){form.hidden=false;el('freshTitle').focus()}
  function closeEditor(){form.hidden=true;form.reset()}
  const btn=document.getElementById('freshWrite');
  btn.addEventListener('click',async()=>{
    btn.disabled=true;
    try{if(await session()){showEditor();return}message('글쓰기를 위해 Google 계정을 선택해 주세요.');beginLogin()}
    finally{btn.disabled=false}
  });
  el('freshCancel').addEventListener('click',closeEditor);
  function renderReplyArea(details,item){
    const wrapper=document.createElement('section');wrapper.className='fresh-replies';wrapper.setAttribute('aria-label','시민의견 답글');
    const heading=document.createElement('h3');heading.textContent='답글 '+(item.replies||[]).length+'건';wrapper.append(heading);
    for(const response of item.replies||[]){
      const row=document.createElement('article');row.className='fresh-reply';
      const by=document.createElement('small');
      by.textContent=(response.role==='admin'?'관리자 · ':'')+(response.displayName||'회원')+' · '+String(response.createdAt||'').slice(0,16).replace('T',' ');
      const body=document.createElement('p');body.style.whiteSpace='pre-wrap';appendLinkedText(body,String(response.message||''));row.append(by,body);
      if(adminAllowed||response.mine){
        const tools=document.createElement('div');tools.className='fresh-reply-tools';
        const edit=document.createElement('button');edit.type='button';edit.textContent='답글 수정';edit.className='secondary';
        edit.onclick=async()=>{
          const value=prompt('답글 수정',response.message||'');if(value===null)return;
          if(!value.trim()){message('답글 내용을 입력해 주세요.');return}
          try{const token=await session();if(!token){message('로그인 후 수정할 수 있습니다.');return}
            await request('/'+item.id+'/replies/'+response.id,{method:'PUT',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({message:value.trim()})});
            await reload();message('답글을 수정했습니다.');
          }catch(error){message(error.message||'답글 수정 실패')}
        };
        const remove=document.createElement('button');remove.type='button';remove.textContent='답글 삭제';remove.className='secondary';
        remove.onclick=async()=>{
          if(!confirm('이 답글을 삭제할까요?'))return;
          try{const token=await session();if(!token){message('로그인 후 삭제할 수 있습니다.');return}
            await request('/'+item.id+'/replies/'+response.id,{method:'DELETE',headers:{authorization:'Bearer '+token}});
            await reload();message('답글을 삭제했습니다.');
          }catch(error){message(error.message||'답글 삭제 실패')}
        };
        tools.append(edit,remove);row.append(tools);
      }
      wrapper.append(row);
    }
    const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary';
    toggle.dataset.replyToggle=String(item.id);toggle.textContent='답글달기';
    const editor=document.createElement('form');editor.className='fresh-reply-form';editor.hidden=true;
    const nickname=document.createElement('input');nickname.type='text';nickname.maxLength=40;nickname.placeholder='표시 이름 (선택)';nickname.setAttribute('aria-label','답글 표시 이름');
    const body=document.createElement('textarea');body.required=true;body.maxLength=1500;body.placeholder='답글을 입력해 주세요.';body.setAttribute('aria-label','답글 내용');
    const submit=document.createElement('button');submit.type='submit';submit.textContent='답글 등록';
    const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='취소';
    cancel.onclick=()=>{editor.hidden=true;body.value=''};
    const actions=document.createElement('div');actions.className='fresh-reply-actions';actions.append(submit,cancel);
    const feedback=document.createElement('span');feedback.className='fresh-reply-status';feedback.setAttribute('role','status');
    editor.append(nickname,body,actions,feedback);
    toggle.onclick=async()=>{
      const token=await session();
      if(!token){message('답글 작성을 위해 Google 로그인 후 다시 이동합니다.');beginLogin('reply',item.id);return}
      editor.hidden=!editor.hidden;if(!editor.hidden)body.focus();
    };
    editor.addEventListener('submit',async event=>{
      event.preventDefault();submit.disabled=true;feedback.textContent='답글 저장 중…';
      try{
        const token=await session();if(!token){beginLogin('reply',item.id);return}
        const saved=await request('/'+item.id+'/replies',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({message:body.value.trim(),displayName:nickname.value.trim()||'회원'})});
        await waitUntilReplyPublished(saved);
        await reload();const target=document.getElementById('voice-'+item.id);if(target)target.open=true;
        message('답글을 등록했습니다.');
      }catch(error){feedback.textContent=error.message||'답글 저장 오류'}
      finally{submit.disabled=false}
    });
    wrapper.append(toggle,editor);details.append(wrapper);
  }

  function render(){
    if(!listReady)return;
    listSettled();
    list.replaceChildren();
    const q=search.value.trim().toLowerCase(),shown=posts.filter(p=>!q||p.message.toLowerCase().includes(q)||String(p.title||'').toLowerCase().includes(q));
    if(!shown.length){const p=document.createElement('p');p.textContent='등록된 시민의견이 없습니다.';list.append(p);return}
    for(const [index,item] of shown.entries()){
      const details=document.createElement('details');details.className='board-row notice-record';details.id='voice-'+item.id;
      const summary=document.createElement('summary');summary.className='row-head';
      const heading=voiceTitle(item);
      const number=document.createElement('span');number.className='row-no';number.textContent=String(shown.length-index);number.setAttribute('aria-label','연번 '+number.textContent);
      const title=document.createElement('strong');title.textContent=heading;
      const date=document.createElement('small');date.className='row-date';date.textContent='작성일 '+(String(item.createdAt||'').slice(0,16).replace('T',' ')||'-');
      summary.append(number,title,date);details.append(summary);
      const body=document.createElement('p');body.className='row-body';body.style.whiteSpace='pre-wrap';appendLinkedText(body,String(item.message||''));details.append(body);
      const share=document.createElement('button');share.type='button';share.className='secondary voice-share';share.textContent='공유';
      share.onclick=()=>shareVoice(item);
      // 공유 · 수정 · 삭제 share one row (owner request 2026-10-27).
      const actions=document.createElement('div');actions.className='voice-actions';actions.append(share);details.append(actions);
      if(adminAllowed||item.mine){
        const edit=document.createElement('button');edit.type='button';edit.textContent='수정';
        edit.onclick=async()=>{const nextTitle=prompt('수정할 제목',item.title||'');if(nextTitle===null)return;const next=prompt('수정할 의견',item.message);if(next===null||!next.trim())return;try{await adminEdit(item.id,next,nextTitle);message('수정되었습니다.')}catch(e){message(e.message)}};
        const remove=document.createElement('button');remove.type='button';remove.className='secondary';remove.textContent='삭제';
        remove.onclick=async()=>{if(!confirm('이 의견을 삭제하시겠습니까?'))return;try{await adminDelete(item.id);message('삭제되었습니다.')}catch(e){message(e.message)}};
        actions.append(edit,remove);
      }
      renderReplyArea(details,item);
      list.append(details);
    }
    openSharedVoice();
  }
  // Citizen text stays text: only http(s) URLs become anchors, built via DOM (no innerHTML).
  function appendLinkedText(node,text){
    const re=/https?:\/\/[^\s<>"']+/g;let last=0,m;
    while((m=re.exec(text))){
      let url=m[0];while(/[.,;:!?)\]}]$/.test(url))url=url.slice(0,-1);
      if(m.index>last)node.append(text.slice(last,m.index));
      let safe=null;try{const u=new URL(url);if(u.protocol==='http:'||u.protocol==='https:')safe=u.href}catch{}
      if(safe){const a=document.createElement('a');a.href=safe;a.target='_blank';a.rel='noopener noreferrer nofollow ugc';a.textContent=url;node.append(a)}else node.append(url);
      last=m.index+url.length;re.lastIndex=last;
    }
    if(last<text.length)node.append(text.slice(last));
  }
  function voiceTitle(item){const t=String(item.title||'').trim();if(t)return t;const first=String(item.message||'').split('\n')[0].trim();return first.slice(0,75)+(first.length>75?'…':'')}
  function voiceUrl(id){const u=new URL(location.href);u.hash='';u.search='';u.searchParams.set('id',String(id));return u.href}
  async function shareVoice(item){
    const url=voiceUrl(item.id),title=voiceTitle(item);
    try{if(navigator.share){await navigator.share({title:title+' · 시민의견',text:title,url});return}}catch(e){if(e&&e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(url);message('공유 링크를 복사했습니다.')}catch{prompt('아래 링크를 복사해 공유해 주세요.',url)}
  }
  let sharedOpened=false;
  function openSharedVoice(){
    if(sharedOpened)return;const id=new URLSearchParams(location.search).get('id');if(!/^\d{1,12}$/.test(id||''))return;
    const target=document.getElementById('voice-'+id);if(!target)return;
    sharedOpened=true;target.open=true;target.classList.add('is-shared');target.scrollIntoView({block:'center'});
  }
  async function reload(){
    const token=await session();
    loggedIn=Boolean(token);
    const d=await request(''+(search.value?'?q='+encodeURIComponent(search.value):''),token?{headers:{authorization:'Bearer '+token}}:{});
    posts=d.items||[];listReady=true;render();
  }
  async function adminCheck(){
    const token=await session();if(!token){adminAllowed=false;render();return}
    try{
      const r=await request('/admin',{headers:{authorization:'Bearer '+token}});
      adminAllowed=Array.isArray(r.items);render();
    }catch{adminAllowed=false}
  }
  async function adminEdit(id,value,titleValue){
    const t=await session();if(!t)throw Error('login_required');
    await request('/'+id,{method:'PUT',headers:{authorization:'Bearer '+t,'content-type':'application/json'},body:JSON.stringify({title:String(titleValue||'').trim(),message:value.trim()})});
    await reload();
  }
  async function adminDelete(id){
    const t=await session();if(!t)throw Error('login_required');
    await request('/'+id,{method:'DELETE',headers:{authorization:'Bearer '+t}});
    await reload();
  }
  async function waitUntilReplyPublished(created){
    if(!created?.queued||!created.submissionId)throw Error('답글 접수 확인 실패');
    for(let attempt=0;attempt<20;attempt++){
      await new Promise(resolve=>setTimeout(resolve,750));
      const record=await request('/replies/submissions/'+encodeURIComponent(created.submissionId));
      if(record.status==='published'&&Number(record.id)>0)return Number(record.id);
    }
    throw Error('답글은 접수됐지만 저장 결과를 아직 확인하지 못했습니다. 중복 등록하지 말고 새로고침해 주세요.');
  }
  async function waitUntilPublished(created){
    if(!created?.queued||!/^[a-f0-9-]{36}$/i.test(created.submissionId||''))throw Error('저장 접수 확인 실패');
    for(let attempt=0;attempt<20;attempt++){
      await new Promise(resolve=>setTimeout(resolve,750));
      const latest=await request('/submissions/'+created.submissionId);
      if(latest.status==='published'&&Number.isSafeInteger(Number(latest.id))&&Number(latest.id)>0)return Number(latest.id);
    }
    throw Error('등록 요청은 접수됐지만 저장 완료를 아직 확인하지 못했습니다. 다시 등록하지 말고 잠시 후 목록을 확인해 주세요.');
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();const submit=form.querySelector('button[type=submit]');submit.disabled=true;
    try{
      const t=await session();if(!t){message('Google 로그인 확인이 필요합니다.');return}
      const titleValue=el('freshTitle').value.replace(/\s+/g,' ').trim();if(!titleValue)throw Error('제목을 입력해 주세요.');
      const body=el('freshMessage').value.trim();if(!body)throw Error('의견을 입력해 주세요.');
      message('저장 중입니다.');
      const saved=await request('',{method:'POST',headers:{authorization:'Bearer '+t,'content-type':'application/json'},body:JSON.stringify({title:titleValue,message:body})});
      const savedId=await waitUntilPublished(saved);
      await reload();
      if(!posts.some(p=>p.id===savedId))throw Error('저장됐지만 목록에서 확인되지 않았습니다. 다시 등록하지 말고 목록을 새로고침해 주세요.');
      closeEditor();message('의견이 저장됐습니다.');
    }catch(e){message(e.message||'저장 오류')}finally{submit.disabled=false}
  });
  search.addEventListener('input',()=>{render()});
  let handoffError='';
  try{await finishHandoff()}catch(e){handoffError=e.message||'인증 복귀 오류'}
  try{
    await reload();await adminCheck();
    const replyTo=Number(new URLSearchParams(location.search).get('reply_to')||0);
    if(replyTo>0&&Number.isSafeInteger(replyTo)){
      if(await session()){
        const target=document.getElementById('voice-'+replyTo);
        if(target){
          target.open=true;
          const toggle=target.querySelector('[data-reply-toggle]');
          if(toggle){await toggle.click();message('Google 로그인 확인 완료. 답글을 작성해 주세요.')}
        }
        const next=new URL(location.href);next.searchParams.delete('reply_to');
        history.replaceState(null,'',next.pathname+next.search);
      }else message(handoffError||'로그인 복귀에 실패했습니다. 답글 작성을 다시 선택해 주세요.');
    }else if(new URLSearchParams(location.search).get('compose')==='1'){
      if(await session()){
        try{sessionStorage.removeItem(attemptKey)}catch{}
        showEditor();message('Google 로그인 확인 완료. 의견을 작성해 주세요.');
      }else if(handoffError){
        message('Google 로그인 복귀에 실패했습니다: '+handoffError);
      }else{
        message('Google 로그인이 필요합니다. 계정 선택창을 여는 중입니다.');
        if(!autoLoginOnce())message('Google 로그인 상태가 확인되지 않았습니다. 글쓰기 버튼으로 계정을 선택해 주세요.');
      }
    }else if(handoffError)message('Google 로그인 복귀에 실패했습니다: '+handoffError);
  }catch(e){
    if(!listReady){
      listSettled();
      const p=document.createElement('p');p.className='empty board-load-error';p.textContent='목록을 불러오지 못했습니다. ';
      const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='다시 시도';
      retry.onclick=()=>location.reload();p.append(retry);list.replaceChildren(p);
    }
    message('목록을 불러오지 못했습니다: '+e.message);
  }
})();
`;
export function renderFreshVoicePage(req,shell){
  return shell(req,'voices','시민의견','CITIZEN VOICES','누구나 열람, 로그인 후 작성·답글 가능',
    '<button id="freshWrite" type="button">글쓰기</button>',content,
    freshVoiceClient);
}
