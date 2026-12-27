(()=>{
  'use strict';
  // Mission access tiers on the home page:
  //   guest   -> login prompt (board, schedule and names need an EKODI login)
  //   account -> reads everything; may apply to become a registered member
  //   member  -> may write (Saturday replies, participation, posts, comments)
  //   manager -> reviews member applications, only on the management screen
  // 2026-12-27 소유자 지시: 회원 등록 신청 관리는 첫 화면이 아니라 마이페이지 「사이트관리 › 회원 · 권한 › 등록 신청」에서만 연다.
  // The server enforces every rule; this panel only explains and offers the next step.
  const panel=document.querySelector('[data-mission-member-tier]');
  if(!panel)return;
  const manageScreen=panel.dataset.missionMemberTier==='manage';
  if(manageScreen&&new URLSearchParams(location.search).get('embed')==='my')document.documentElement.classList.add('mission-tier-embed');
  const api='/ekodimission/board/api';
  const html=document.documentElement;
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  const loginUrl=()=>window.EKODIMissionAuth?.loginUrl||('/auth/?site=mission&return_to='+encodeURIComponent(location.href));
  const make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
  let generation=0;

  async function call(path,options={}){
    const bearer=token();
    const headers={accept:'application/json',...(bearer?{authorization:'Bearer '+bearer}:{}),...(options.body?{'content-type':'application/json'}:{})};
    const response=await fetch(api+path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(9000),...options,headers});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data){const error=new Error(data?.error||'service_unavailable');error.status=response.status;throw error;}
    return data;
  }
  function setTier(tier){
    html.dataset.missionTier=tier;
    window.dispatchEvent(new CustomEvent('ekodi:mission-tier-changed',{detail:{tier}}));
  }
  function heading(title,text){
    const box=make('div','mission-tier-copy');
    box.append(make('p','eyebrow','MEMBERSHIP'),make('h2','',title),make('p','',text));
    return box;
  }
  function badge(tier){
    const labels={guest:'방문자',account:'홈페이지 회원',member:'선교회 등록회원',manager:'선교회 운영진'};
    const node=make('span','mission-tier-badge',labels[tier]||'');
    node.dataset.tier=tier;
    return node;
  }
  function boardLink(){
    const links=make('div','mission-tier-links');
    const board=make('a','button','선교회 게시판 가기');board.href='/ekodimission/community';
    links.append(board);return links;
  }
  function renderGuest(){
    panel.replaceChildren();
    const login=make('a','button mission-tier-login','로그인');
    login.href=loginUrl();
    panel.append(badge('guest'),heading('로그인하면 게시판과 주요일정을 볼 수 있습니다.',
      '에코디선교회 홈페이지는 누구나 둘러볼 수 있습니다. 공지사항·주요일정·토요모임 참여 명단은 로그인한 뒤 확인할 수 있습니다.'),login);
  }
  function renderAccount(me){
    panel.replaceChildren();
    const status=me.membershipRequest?.status||'';
    panel.append(badge('account'));
    if(status==='pending'){
      panel.append(heading('선교회 회원 등록을 신청했습니다.','운영진이 승인하면 토요모임 정기참여 설정을 할 수 있습니다. 게시판 글쓰기·댓글과 토요모임 답글은 지금도 할 수 있습니다.'),boardLink());
      return;
    }
    panel.append(heading(status==='rejected'?'회원 등록이 승인되지 않았습니다.':'게시판에 글과 댓글을 남길 수 있습니다.',
      status==='rejected'?'궁금한 점은 토요모임 운영진에게 문의해 주세요. 다시 신청할 수도 있습니다.':'로그인한 홈페이지 회원은 게시판 글쓰기·댓글과 토요모임 답글을 쓸 수 있습니다. 매주 참석하는 정기참여 설정은 선교회 등록회원이 되면 할 수 있습니다.'));
    const form=make('form','mission-tier-form');
    form.noValidate=false;
    const nameLabel=make('label','');nameLabel.append(make('span','','이름 또는 모임에서 부르는 이름 *'));
    const name=make('input','');name.name='displayName';name.id='mission-tier-name';name.required=true;name.minLength=2;name.maxLength=30;name.autocomplete='name';
    if(me.membershipRequest?.displayName)name.value=me.membershipRequest.displayName;
    nameLabel.append(name);
    const noteLabel=make('label','');noteLabel.append(make('span','','운영진에게 남길 말 (선택)'));
    const note=make('textarea','');note.name='note';note.id='mission-tier-note';note.maxLength=300;note.rows=2;
    noteLabel.append(note);
    const submit=make('button','button','선교회 회원 등록 신청');submit.type='submit';
    const message=make('p','mission-tier-status');message.setAttribute('role','status');
    form.append(nameLabel,noteLabel,submit,message);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!form.reportValidity())return;
      submit.disabled=true;message.textContent='신청을 보내고 있습니다.';
      try{
        await call('/membership-requests',{method:'POST',body:JSON.stringify({displayName:name.value.trim(),note:note.value.trim()})});
        await refresh();
      }catch(error){
        message.textContent=error.message==='already_member'?'이미 선교회 등록회원입니다. 새로고침해 주세요.':error.status===401?'로그인이 만료되었습니다. 다시 로그인해 주세요.':'신청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.';
        submit.disabled=false;
      }
    });
    panel.append(boardLink(),form);
  }
  function renderMember(){
    panel.replaceChildren();
    panel.append(badge('member'),heading('선교회 등록회원입니다.','토요모임 답글과 정기참여, 게시판 글쓰기와 댓글을 사용할 수 있습니다.'),boardLink());
  }
  async function renderManager(current){
    panel.replaceChildren();
    const list=make('ul','mission-tier-applications');
    const status=make('p','mission-tier-status','신청 목록을 불러오고 있습니다.');status.setAttribute('role','status');
    panel.append(status,list);
    try{
      const data=await call('/membership-requests');
      if(current!==generation)return;
      const items=Array.isArray(data.pending)?data.pending:[];
      status.textContent=items.length?'대기 중인 신청 '+items.length+'건':'대기 중인 신청이 없습니다.';
      for(const item of items){
        const row=make('li','mission-tier-application');
        const who=make('div','');
        who.append(make('strong','',item.displayName||'(이름 없음)'),make('small','',item.email||''));
        if(item.note)who.append(make('p','',item.note));
        const actions=make('div','mission-tier-actions');
        for(const [decision,label] of [['approve','승인'],['reject','보류']]){
          const button=make('button',decision==='approve'?'button':'button secondary',label);button.type='button';
          button.setAttribute('aria-label',(item.displayName||'신청자')+' '+label);
          button.addEventListener('click',async()=>{
            for(const b of actions.querySelectorAll('button'))b.disabled=true;
            try{
              await call('/membership-requests/decision',{method:'POST',body:JSON.stringify({personId:item.personId,decision})});
              row.remove();
              const left=list.querySelectorAll('li').length;
              status.textContent=(decision==='approve'?'승인했습니다. ':'보류했습니다. ')+(left?'남은 신청 '+left+'건':'대기 중인 신청이 없습니다.');
            }catch{status.textContent='처리하지 못했습니다. 권한과 연결을 확인해 주세요.';for(const b of actions.querySelectorAll('button'))b.disabled=false;}
          });
          actions.append(button);
        }
        row.append(who,actions);list.append(row);
      }
    }catch{if(current===generation)status.textContent='신청 목록을 불러오지 못했습니다.';}
  }
  function renderUnavailable(){
    const retry=make('button','button secondary','다시 불러오기');retry.type='button';retry.addEventListener('click',()=>{void refresh()});
    panel.replaceChildren(make('p','mission-tier-status','권한을 확인하지 못했습니다.'),retry);
  }
  function renderManageDenied(tier){
    panel.replaceChildren(make('p','mission-tier-status',tier==='guest'?'로그인한 운영진만 볼 수 있습니다.':'이 화면을 볼 권한이 없습니다.'));
    if(tier==='guest'){const login=make('a','button mission-tier-login','로그인');login.href=loginUrl();panel.append(login);}
  }
  async function refresh(){
    const current=++generation;
    let me=null;
    try{me=await call('/me');}catch{me=null;}
    if(current!==generation)return;
    const tier=['guest','account','member','manager'].includes(me?.tier)?me.tier:(token()?'account':'guest');
    setTier(tier);
    if(manageScreen){if(tier==='manager')await renderManager(current);else if(me)renderManageDenied(tier);else renderUnavailable();return;}
    if(tier==='guest')renderGuest();
    else if(tier==='account')renderAccount(me||{});
    else if(tier==='member')renderMember();
    else panel.replaceChildren();
  }
  window.addEventListener('ekodi:mission-auth-changed',()=>{void refresh()});
  window.addEventListener('ekodi:auth-logout',()=>{void refresh()});
  setTier(token()?'account':'guest');
  void refresh();
})();
