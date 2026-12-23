/* 토요모임 나눔 순서지 (#13091): 말씀·묵상·질문·활동·기도. 내용은 서버에서 읽고 글자로만 그린다. */
(()=>{
  'use strict';
  const root=document.querySelector('[data-saturday-event-share]');
  if(!root)return;
  const $=s=>root.querySelector(s),state=$('[data-ss-state]'),list=$('[data-ss-list]'),date=root.dataset.saturdayEventShare;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  let run=0;
  function body(text){
    const out=[];let ul=null,p=null;
    for(const line of text.split('\n')){
      const item=/^-\s+(.+)$/.exec(line),verse=/^(\d{1,3})\s+(.+)$/.exec(line);
      if(item){p=null;if(!ul){ul=el('ul');out.push(ul)}ul.append(el('li',item[1]));continue}
      ul=null;
      if(!line.trim()){p=null;continue}
      if(verse){p=null;const v=el('p',undefined,'se-verse');v.append(el('sup',verse[1]),' '+verse[2]);out.push(v);continue}
      if(p){p.append(document.createElement('br'),line)}else{p=el('p',line);out.push(p)}
    }
    return out;
  }
  async function load(){
    const mine=++run,bearer=token();
    try{
      const r=await fetch('/ekodimission/board/api/saturday/event/share?date='+date,{headers:{accept:'application/json',...(bearer?{authorization:'Bearer '+bearer}:{})},cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)});
      const d=await r.json().catch(()=>null);if(mine!==run)return;
      if(d?.error==='share_not_open'){list.replaceChildren();$('[data-ss-print]').hidden=true;$('[data-ss-draft]').hidden=true;state.textContent='나눔 순서지를 준비하고 있습니다. 공개되면 이곳에서 볼 수 있습니다.';return}
      if(!d?.ok)throw new Error('unavailable');
      const day=new Date(date+'T00:00:00Z');
      $('[data-ss=theme]').textContent=d.event.theme;$('[data-ss=title]').textContent=d.event.title+' 나눔 순서지';
      $('[data-ss=when]').textContent=(day.getUTCMonth()+1)+'월 '+day.getUTCDate()+'일('+'일월화수목금토'[day.getUTCDay()]+') · '+d.event.venue+' · 시각은 형편에 따라 달라질 수 있습니다';
      $('[data-ss-draft]').hidden=d.share.open;$('[data-ss-print]').hidden=false;state.textContent='';
      list.replaceChildren(...d.share.sections.map(s=>{const li=el('li'),h=el('h2');if(s.time)h.append(el('time',s.time));h.append(s.title);li.append(h,...body(s.body));return li}));
    }catch{if(mine===run)state.textContent='나눔 순서지를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.'}
  }
  $('[data-ss-print]').addEventListener('click',()=>window.print());
  let seen=token();
  window.addEventListener('ekodi:mission-auth-changed',()=>{const now=token();if(now===seen)return;seen=now;void load()});
  void load();
})();
