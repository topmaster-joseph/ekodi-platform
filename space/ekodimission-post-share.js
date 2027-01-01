// BOARD-POST-SHARE-001: one share control for the mission my-page, the community board and the shared page.
(()=>{
  'use strict';
  async function send(title,url,say){
    // One text, no separate title/url (SITE-EVENT-SHARE-001): phones joined the two as "제목 - 주소" on one line.
    const message=[String(title||'').trim(),url].filter(Boolean).join('\n');
    if(navigator.share){try{await navigator.share({text:message});say('');return}catch(e){if(e?.name==='AbortError')return}}
    try{await navigator.clipboard.writeText(message);say('제목과 공유 링크를 복사했습니다. 카카오톡 등에 붙여 넣어 주세요.')}
    catch{say('아래 링크를 길게 눌러 복사해 주세요: '+url)}
  }
  // post: {id,title,shareUrl,canShare}. Returns null when this reader has nothing to share.
  // base: the board this post belongs to; token: a function returning the login token (may be async).
  function control(post,token,base='/ekodimission/board'){
    if(!post?.shareUrl&&!post?.canShare)return null;
    const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n};
    const row=make('div','post-share'),open=make('button','post-share-button','공유하기'),stop=make('button','post-share-stop','공유 중지'),status=make('p','post-share-status');
    open.type=stop.type='button';status.setAttribute('role','status');
    let url=post.shareUrl||'';
    const say=t=>{status.textContent=t};
    const draw=()=>{stop.hidden=!(url&&post.canShare)};
    async function change(method){
      const r=await fetch(base+'/api/posts/'+post.id+'/share',{method,headers:{authorization:'Bearer '+await token(),accept:'application/json'},cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(9000)});
      const d=await r.json().catch(()=>null);if(!r.ok||!d?.ok)throw new Error(String(r.status));
      url=d.shareUrl||'';draw();
    }
    open.addEventListener('click',async()=>{
      if(!url){
        if(!window.confirm('링크를 받은 분은 로그인 없이 이 글을 볼 수 있게 됩니다. 공유할까요?'))return;
        open.disabled=true;say('공유 링크를 만들고 있습니다.');
        try{await change('POST')}catch{say('공유 링크를 만들지 못했습니다. 잠시 후 다시 눌러 주세요.');return}finally{open.disabled=false}
        say('');
      }
      await send(post.title,url,say);
    });
    stop.addEventListener('click',async()=>{
      if(!window.confirm('이미 보낸 링크로는 더 이상 볼 수 없게 됩니다. 공유를 중지할까요?'))return;
      stop.disabled=true;
      try{await change('DELETE');say('공유를 중지했습니다.')}catch{say('공유를 중지하지 못했습니다. 잠시 후 다시 눌러 주세요.')}finally{stop.disabled=false}
    });
    draw();row.append(open,stop,status);return row;
  }
  function photos(list){
    if(!Array.isArray(list)||!list.length)return null;
    const box=document.createElement('div');box.className='post-photos';
    for(const p of list){
      if(!/^https:\/\//.test(p?.url||''))continue;
      const f=document.createElement('figure'),i=document.createElement('img'),c=document.createElement('figcaption');
      i.src=p.url;i.alt=p.name||'';i.loading='lazy';c.textContent=p.name||'';f.append(i,c);box.append(f);
    }
    return box;
  }
  window.EKODIPostShare=Object.freeze({control,photos});
  const page=document.querySelector('[data-shared-share]');
  page?.addEventListener('click',()=>{void send(document.querySelector('[data-shared-post] h1')?.textContent||document.title,document.querySelector('link[rel="canonical"]')?.href||location.href,t=>{document.querySelector('[data-shared-status]').textContent=t})});
})();
