(()=>{
  'use strict';
  // Mission board for logged-in accounts: list, write, read with comments, edit/delete own posts.
  // Official notices and schedules live on the home page and are left out of this list.
  const root=document.querySelector('[data-mission-community]');
  if(!root)return;
  const api='/ekodimission/board/api';
  const OFFICIAL=new Set(['mission-notice','mission-schedule']);
  const $=selector=>root.querySelector(selector);
  const status=$('[data-community-status]'),login=$('[data-community-login]'),write=$('[data-community-write]');
  const listWrap=root.querySelector('.community-list-wrap');
  const profile=$('[data-community-profile]'),profileForm=$('[data-community-profile-form]'),profileStatus=$('[data-community-profile-status]');
  const form=$('[data-community-form]'),cancel=$('[data-community-cancel]'),list=$('[data-community-list]'),detail=$('[data-community-detail]');
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  const make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
  const day=value=>String(value||'').slice(0,10).replace(/-/g,'.');
  let editingId=0,openId=0,generation=0;

  async function call(path,options={}){
    const bearer=token();
    const headers={accept:'application/json',...(bearer?{authorization:'Bearer '+bearer}:{}),...(options.body?{'content-type':'application/json'}:{})};
    const response=await fetch(api+path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000),...options,headers});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data){const error=new Error(data?.error||'service_unavailable');error.status=response.status;throw error;}
    return data;
  }
  function failure(error,fallback){
    if(error?.status===401)return '로그인이 필요합니다. 다시 로그인해 주세요.';
    if(error?.message==='official_post_manager_required')return '공지·주요일정은 운영진만 쓸 수 있습니다.';
    if(error?.message==='forbidden')return '내가 쓴 글만 고치거나 지울 수 있습니다.';
    if(error?.message==='title_and_body_required')return '제목과 내용을 모두 입력해 주세요.';
    return fallback;
  }
  function showLogin(){
    const link=root.querySelector('[data-community-login-link]');
    if(link)link.href=window.EKODIMissionAuth?.loginUrl||('/auth/?site=mission&return_to='+encodeURIComponent(location.href));
    login.hidden=false;write.hidden=true;detail.hidden=true;listWrap.hidden=true;profile.hidden=true;list.replaceChildren();
    status.textContent='';
  }
  function renderList(items){
    list.replaceChildren();
    if(!items.length){list.append(make('li','community-empty','아직 글이 없습니다. 첫 글을 남겨 주세요.'));return;}
    for(const post of items){
      const row=make('li','community-item');
      const open=make('button','community-open');open.type='button';
      const meta=make('small','community-meta');meta.append(make('b','',post.authorName||'회원'),make('time','',day(post.createdAt)));
      open.append(make('strong','',post.title),make('span','',(String(post.body||'').replace(/\s+/g,' ').slice(0,90))),meta);
      open.addEventListener('click',()=>{void openPost(post.id)});
      row.append(open);
      if(post.own)row.append(make('span','community-mine','내 글'));
      list.append(row);
    }
  }
  async function load(){
    const current=++generation;
    status.textContent='게시판을 불러오고 있습니다.';
    try{
      const data=await call('/posts');
      if(current!==generation)return;
      login.hidden=true;write.hidden=false;listWrap.hidden=false;profile.hidden=false;void loadProfile();
      const items=(Array.isArray(data.items)?data.items:[]).filter(post=>!OFFICIAL.has(post.categoryId)&&Number.isSafeInteger(post.id));
      renderList(items);
      status.textContent=items.length?'글 '+items.length+'개':'';
      const wanted=Number(new URLSearchParams(location.search).get('post')||0);
      if(wanted&&!openId)void openPost(wanted);
    }catch(error){
      if(current!==generation)return;
      if(error.status===401){showLogin();return;}
      status.textContent='게시판을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
    }
  }
  async function openPost(id){
    openId=id;
    detail.hidden=false;detail.replaceChildren(make('p','community-hint','글을 불러오고 있습니다.'));
    try{
      const post=await call('/posts/'+id);
      detail.replaceChildren();
      const head=make('div','community-detail-head');
      const meta=make('p','community-meta');meta.append(make('b','',OFFICIAL.has(post.categoryId)?'에코디선교회':post.authorName||'회원'),make('time','',day(post.createdAt)));
      head.append(make('h2','',post.title),meta);
      const close=make('button','button secondary','목록으로');close.type='button';
      close.addEventListener('click',()=>{if(OFFICIAL.has(post.categoryId)){location.assign('/ekodimission'+(post.categoryId==='mission-notice'?'#notices':'#schedule'));return;}detail.hidden=true;openId=0;history.replaceState(null,'','/ekodimission/community');});
      detail.append(head,make('div','community-body',post.body));
      for(const extra of [window.EKODIPostShare?.photos(post.photos),window.EKODIPostShare?.control(post,()=>window.EKODIMissionAuth?.getToken?.()||'')])if(extra)detail.append(extra);
      // NOTICE-EDIT-001: a board manager edits and deletes notices here too. A schedule keeps its dated form on the home page.
      if(post.canEdit&&post.categoryId!=='mission-schedule'){
        const actions=make('div','community-actions');
        const edit=make('button','button secondary','수정');edit.type='button';
        edit.addEventListener('click',()=>{editingId=post.id;form.elements.title.value=post.title;form.elements.body.value=post.body;cancel.hidden=false;write.scrollIntoView({behavior:'smooth'});form.elements.title.focus();});
        const remove=make('button','button secondary','삭제');remove.type='button';
        const confirmRow=make('div','community-confirm');confirmRow.hidden=true;
        const yes=make('button','button','삭제하기');yes.type='button';
        const no=make('button','button secondary','취소');no.type='button';
        confirmRow.append(make('span','','이 글을 지울까요?'),yes,no);
        remove.addEventListener('click',()=>{confirmRow.hidden=false;});
        no.addEventListener('click',()=>{confirmRow.hidden=true;});
        yes.addEventListener('click',async()=>{
          try{await call('/posts/'+post.id,{method:'DELETE'});detail.hidden=true;openId=0;history.replaceState(null,'','/ekodimission/community');await load();status.textContent='글을 지웠습니다.';status.scrollIntoView({block:'center'});}
          catch(error){status.textContent=failure(error,'지우지 못했습니다.');}
        });
        actions.append(edit,remove);detail.append(actions,confirmRow);
      }
      const comments=make('section','community-comments');
      comments.append(make('h3','','댓글 '+(post.comments?.length||0)));
      const ul=make('ul','');
      for(const comment of post.comments||[]){
        const li=make('li','');const meta=make('small','community-meta');meta.append(make('b','',comment.authorName||'회원'),make('time','',day(comment.createdAt)));
        li.append(meta,make('p','',comment.body));ul.append(li);
      }
      if(!(post.comments||[]).length)ul.append(make('li','community-empty','첫 댓글을 남겨 주세요.'));
      const commentForm=make('form','community-comment-form');
      const label=make('label','','댓글 쓰기');label.htmlFor='community-comment';
      const box=make('textarea','');box.id='community-comment';box.name='body';box.rows=2;box.maxLength=5000;box.required=true;
      const send=make('button','button','댓글 등록');send.type='submit';
      const note=make('p','community-hint');note.setAttribute('role','status');
      commentForm.append(label,box,send,note);
      commentForm.addEventListener('submit',async event=>{
        event.preventDefault();
        if(!commentForm.reportValidity())return;
        send.disabled=true;note.textContent='등록하고 있습니다.';
        try{await call('/posts/'+post.id+'/comments',{method:'POST',body:JSON.stringify({body:box.value.trim()})});await openPost(post.id);}
        catch(error){note.textContent=failure(error,'댓글을 등록하지 못했습니다.');send.disabled=false;}
      });
      comments.append(ul,commentForm);detail.append(close,comments);
      history.replaceState(null,'','/ekodimission/community?post='+post.id);
      detail.scrollIntoView({behavior:'smooth',block:'start'});
    }catch(error){
      if(error.status===401){showLogin();return;}
      detail.replaceChildren(make('p','community-hint',error.status===404?'지워졌거나 없는 글입니다.':'글을 불러오지 못했습니다.'));
    }
  }
  async function loadProfile(){
    try{
      const data=await call('/profile');
      profileForm.elements.displayName.value=data.displayName||'';
      if(!data.displayName)profileStatus.textContent='표시 이름을 정하지 않으면 「회원」으로 보입니다.';
    }catch{profileStatus.textContent='';}
  }
  profileForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!profileForm.reportValidity())return;
    const button=profileForm.querySelector('[type=submit]');button.disabled=true;
    try{
      const data=await call('/profile',{method:'PUT',body:JSON.stringify({displayName:profileForm.elements.displayName.value.trim()})});
      profileForm.elements.displayName.value=data.displayName;
      profileStatus.textContent='표시 이름을 저장했습니다. 지금까지 쓴 글과 댓글에도 이 이름이 보입니다.';
      await load();if(openId)await openPost(openId);
    }catch(error){
      profileStatus.textContent=error.message==='invalid_display_name'?'2~20자로 적어 주세요. 이메일·전화번호는 쓸 수 없습니다.':failure(error,'저장하지 못했습니다.');
    }finally{button.disabled=false;}
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const submit=form.querySelector('[type=submit]');submit.disabled=true;
    const payload={title:form.elements.title.value.trim(),body:form.elements.body.value.trim()};
    try{
      const saved=await call(editingId?'/posts/'+editingId:'/posts',{method:editingId?'PATCH':'POST',body:JSON.stringify(payload)});
      const id=editingId||saved.id;
      editingId=0;cancel.hidden=true;form.reset();
      await load();
      status.textContent='글을 저장했습니다.';
      if(id)await openPost(id);
    }catch(error){status.textContent=failure(error,'저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');}
    finally{submit.disabled=false;}
  });
  cancel.addEventListener('click',()=>{editingId=0;cancel.hidden=true;form.reset();});
  window.addEventListener('ekodi:mission-auth-changed',()=>{void load()});
  window.addEventListener('ekodi:auth-logout',()=>{showLogin()});
  void load();
})();
