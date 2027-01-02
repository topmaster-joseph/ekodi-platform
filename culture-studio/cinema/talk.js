// CINEMA-TALK-001·CULTURE-COMMUNITY-001 (문화예술 모든 분야 공용, 나눔 이름은 화면의 data-talk, 한 화면에 여러 판을 둘 수 있다): 나눔 질문마다 답을 적으면 모두의 화면에 몇 초 안에 함께 보인다.
'use strict';
(()=>{
  const CODE='ekodi-film-talk-code',NAME='ekodi-film-talk-name';
  for(const panel of document.querySelectorAll('[data-talk]')){const nameBox=panel.querySelector('.talk-name input');if(nameBox)mount(panel,nameBox)}
  function mount(panel,nameBox){
  const API='/mission/board/api/film-talk?film='+encodeURIComponent(panel.dataset.talk);
  const cards=[...panel.querySelectorAll('[data-question]')];
  const MESSAGES={invalid_nickname:'이름을 확인해 주세요.',invalid_message:'500자 안에서 적어 주세요. 꺾쇠(< >)는 쓸 수 없습니다.',
    private_text:'전화번호, 메일, 링크는 빼고 적어 주세요.',submission_limit:'글이 한꺼번에 올라오고 있습니다. 잠시 뒤 다시 눌러 주세요.'};
  const read=key=>{try{return localStorage.getItem(key)||''}catch{return ''}};
  const write=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
  let code=read(CODE),canHide=false,asked=false,painted='',minute=0,quiet=0,timer=0,serial=0;
  if(!/^[a-f0-9]{32}$/.test(code)){code=[...crypto.getRandomValues(new Uint8Array(16))].map(v=>v.toString(16).padStart(2,'0')).join('');write(CODE,code)}
  nameBox.value=read(NAME);
  nameBox.addEventListener('change',()=>write(NAME,nameBox.value.trim()));
  function token(){
    try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)||'';if(!/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/.test(key))continue;
      const raw=JSON.parse(localStorage.getItem(key)||'null'),s=raw?.currentSession||raw?.session||raw;
      if(s?.access_token&&Number(s.expires_at)*1000>Date.now()+15000)return s.access_token}}catch{}
    return '';
  }
  async function call(method='GET',{query='',body,signed=false}={}){
    const bearer=signed?token():'',mark=++serial;
    const response=await fetch(API+query,{method,cache:'no-store',credentials:'same-origin',body:body&&JSON.stringify(body),signal:AbortSignal.timeout(12000),
      headers:{accept:'application/json','x-ekodi-talk-code':code,...(body?{'content-type':'application/json'}:{}),...(bearer?{authorization:'Bearer '+bearer}:{})}});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw new Error(data?.error||'unavailable');
    if(data.canHide)canHide=true;
    // 늦게 온 옛 목록이 방금 쓴 글을 지우지 않게 한다.
    if(mark===serial)paint(data.items);
    return data;
  }
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
  function when(iso){
    const at=new Date(iso),minutes=Math.floor((Date.now()-at)/60000);
    if(minutes<1)return '방금';
    if(minutes<60)return minutes+'분 전';
    return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'}).format(at);
  }
  function paint(items){
    const key=JSON.stringify([items,canHide]);
    const now=Math.floor(Date.now()/60000);
    quiet=key===painted?quiet+1:0;
    if(key===painted&&now===minute)return;
    painted=key;minute=now;
    for(const card of cards){
      const list=card.querySelector('.talk-list'),focus=list.contains(document.activeElement)?document.activeElement.dataset.key:'';
      const own=items.filter(item=>item.question===card.dataset.question);
      // 추천과 아이디어는 공감이 많은 글부터 보인다.
      if(card.dataset.sort==='hearts')own.sort((a,b)=>b.hearts-a.hearts);
      list.replaceChildren(...own.map(item=>{
        const li=el('li',null,item.mine?'mine':''),head=el('div',null,'talk-head'),time=el('time',when(item.createdAt)),actions=el('div',null,'talk-actions');
        time.dateTime=item.createdAt;head.append(el('strong',item.nickname),time);
        const heart=el('button','공감'+(item.hearts?' '+item.hearts:''));
        heart.type='button';heart.dataset.key='h'+item.id;heart.setAttribute('aria-pressed',String(item.hearted));
        heart.addEventListener('click',()=>act(card,heart,()=>call('POST',{body:{heart:item.id,on:!item.hearted}})));
        const answer=el('button','답하기');answer.type='button';answer.dataset.key='r'+item.id;
        answer.addEventListener('click',()=>{const box=card.querySelector('textarea');if(!box.value.trim())box.value=item.nickname+' 님께, ';box.focus();box.setSelectionRange(box.value.length,box.value.length)});
        actions.append(heart,answer);
        // 이웃이 추천한 작품은 누를 때만 유튜브에서 찾아 준다(글의 첫 줄, 40자까지).
        if(card.dataset.question==='pick'){
          const find=el('a','유튜브에서 찾기');find.href='https://www.youtube.com/results?search_query='+encodeURIComponent([...item.message.split('\n')[0]].slice(0,40).join(''));
          find.target='_blank';find.rel='noopener noreferrer';find.dataset.key='f'+item.id;actions.append(find);
        }
        if(item.mine||canHide){
          const del=el('button',item.mine?'삭제':'가리기');del.type='button';del.dataset.key='d'+item.id;
          del.addEventListener('click',()=>{if(confirm(item.mine?'이 글을 삭제할까요?':'이 글을 모두에게서 가릴까요?'))act(card,del,()=>call('DELETE',{query:'&id='+encodeURIComponent(item.id),signed:!item.mine}))});
          actions.append(del);
        }
        li.append(head,el('p',item.message),actions);return li;
      }));
      if(focus)list.querySelector('[data-key="'+focus+'"]')?.focus({preventScroll:true});
    }
  }
  async function act(card,button,run){
    const error=card.querySelector('.talk-error');
    if(button.disabled)return false;
    button.disabled=true;error.textContent='';
    try{await run();quiet=0;return true}
    catch(e){error.textContent=MESSAGES[e.message]||'저장을 확인하지 못했습니다. 다시 눌러 주세요.';return false}
    finally{button.disabled=false}
  }
  for(const card of cards){
    const form=card.querySelector('form'),box=form.elements.message,button=form.querySelector('button');
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const error=card.querySelector('.talk-error'),nickname=nameBox.value.trim(),message=box.value.trim();
      if(!nickname){error.textContent='위 칸에 이름이나 별명을 먼저 적어 주세요.';nameBox.setAttribute('aria-invalid','true');nameBox.focus();return}
      nameBox.removeAttribute('aria-invalid');
      if(!message){box.focus();return}
      write(NAME,nickname);
      if(await act(card,button,()=>call('POST',{body:{question:card.dataset.question,nickname,message}}))){box.value='';card.querySelector('.talk-list').scrollTop=0}
    });
  }
  // 나눔 탭이 보일 때만 4초마다 새 글을 읽고, 한동안 조용하면 12초로 늦춘다.
  const inView=()=>{const r=panel.getBoundingClientRect();return r.height>0&&r.bottom>0&&r.top<innerHeight};
  async function tick(){
    clearTimeout(timer);
    if(!nameBox.value)nameBox.value=read(NAME);
    if(inView()&&!document.hidden){
      const first=!asked;asked=true;
      try{await call('GET',first&&token()?{query:'&manage=1',signed:true}:{})}
      catch{quiet++;if(!painted)cards[0].querySelector('.talk-error').textContent='글을 불러오지 못했습니다. 잠시 뒤 다시 불러옵니다.'}
      if(painted&&cards[0].querySelector('.talk-error').textContent.startsWith('글을 불러오지'))cards[0].querySelector('.talk-error').textContent='';
    }
    clearTimeout(timer);timer=setTimeout(tick,asked?quiet>30?12000:4000:1000);
  }
  new MutationObserver(()=>{if(!panel.hidden){quiet=0;void tick()}}).observe(panel,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){quiet=0;void tick()}});
  void tick();
  }
})();
