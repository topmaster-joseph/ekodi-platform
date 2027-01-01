'use strict';
// CULTURE-STUDIO-002 (대표 지시 2027-01-02): 초안은 탭을 닫아도 이 기기에 남고, 다시 고치고, 사진을 함께 두고, 남에게 보낼 수 있다.
// 서버로는 아무것도 보내지 않는다. 「보내기」는 이용자가 누를 때 휴대폰의 공유 창만 연다.
const id=document.documentElement.dataset.ekodiCulturePreview;
const defs={
  art:{kinds:['회화','일러스트','디지털 예술','전시 기획'],title:'작품 탐색',label:'작품 이야기',hint:'무엇을, 왜 그리고 싶은지 적어 보세요',photo:true},
  photo:{kinds:['인물','풍경','지역 기록','앨범','복원 기획'],title:'사진 탐색',label:'사진 이야기',hint:'언제, 어디서, 누구와의 순간인가요?',photo:true},
  stage:{kinds:['음악회','연극','전시','축제','공연 기획'],title:'공연 탐색',label:'행사 계획',hint:'날짜, 장소, 출연, 준비할 것을 적어 보세요',photo:false}
};
const view=document.querySelector('#view'),def=defs[id],tabs=[...document.querySelectorAll('[data-tab]')],fixed=[...document.querySelectorAll('[data-static-panel]')];
const KEY='ekodi-culture-drafts-v2:'+id,OPEN='ekodi-culture-writing-v2:'+id,OLD='ekodi-culture-local-v1:'+id,MAX=100;
const e=(t,text,attrs={})=>{const n=document.createElement(t);if(text!=null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
const label=(name,node)=>{const l=e('label',name);l.append(node);return l};
const parse=(store,key)=>{try{return JSON.parse(store.getItem(key)||'null')}catch{return null}};
const valid=d=>d&&typeof d.id==='string'&&typeof d.title==='string'&&typeof d.kind==='string'&&typeof d.description==='string';
const clean=d=>({id:d.id,title:d.title,kind:d.kind,description:d.description,photo:/^data:image\/jpeg;base64,/.test(d.photo||'')?d.photo:'',savedAt:typeof d.savedAt==='string'?d.savedAt:''});
// 다른 탭에서 고친 것과 섞이지 않게 쓸 때마다 저장된 것을 다시 읽는다.
const drafts=()=>{const list=parse(localStorage,KEY);return Array.isArray(list)?list.filter(valid).map(clean).slice(0,MAX):[]};
function store(key,value){try{value==null?localStorage.removeItem(key):localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
// 예전 방식(탭을 닫으면 사라짐)으로 쓴 초안을 한 번 옮긴다.
function moveOld(){try{const old=parse(sessionStorage,OLD);if(Array.isArray(old)){const have=new Set(drafts().map(d=>d.id));if(store(KEY,[...old.filter(d=>valid(d)&&!have.has(d.id)).map(clean),...drafts()].slice(0,MAX)))sessionStorage.removeItem(OLD)}}catch{}}
function count(){const tab=tabs.find(t=>t.dataset.tab==='drafts'),n=drafts().length;if(tab)tab.textContent='나의 초안'+(n?' '+n:'')}
// 사진은 긴 변 900px로 줄여 둔다. 다시 그리므로 촬영 위치 같은 정보는 남지 않는다.
async function shrink(file){
  if(!/^image\/(?:jpeg|png|webp)$/.test(file.type)||file.size>25*1024*1024)throw new Error('type');
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=url;await image.decode();
    const rate=Math.min(1,900/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*rate));canvas.height=Math.max(1,Math.round(image.naturalHeight*rate));
    const pen=canvas.getContext('2d');pen.fillStyle='#fff';pen.fillRect(0,0,canvas.width,canvas.height);pen.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',.78);
  }finally{URL.revokeObjectURL(url)}
}
let flash='';
function render(tab){
  const own=fixed.find(p=>p.dataset.staticPanel===tab);
  for(const p of fixed)p.hidden=p!==own;
  for(const b of tabs){const on=b.dataset.tab===tab;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1}
  if(!view)return;
  view.hidden=Boolean(own);if(own)return;
  view.setAttribute('aria-labelledby','tab-'+tab);view.replaceChildren();
  if(tab==='studio')studio();else if(tab==='drafts')list();else browse();
}
const go=tab=>{render(tab);tabs.find(t=>t.dataset.tab===tab)?.focus({preventScroll:true})};
function browse(){
  const kinds=e('div',null,{class:'browse-tags','aria-label':'분야'}),start=e('button','새로 쓰기',{type:'button',class:'primary'});
  for(const kind of def.kinds)kinds.append(e('span',kind));
  start.addEventListener('click',()=>go('studio'));
  view.append(e('h2',def.title),kinds,e('p','공개 작품은 준비 중입니다.'),start);
}
function studio(){
  const writing=parse(localStorage,OPEN),now=writing&&typeof writing==='object'?writing:{};
  const editing=typeof now.id==='string'&&drafts().some(d=>d.id===now.id)?now.id:'';
  let photo=/^data:image\/jpeg;base64,/.test(now.photo||'')?now.photo:'';
  const form=e('form',null,{novalidate:''}),fields=e('div',null,{class:'fields'}),status=e('p',null,{role:'status',class:'draft-status'});
  const title=e('input',null,{name:'title',maxlength:'120',required:''}),kind=e('select',null,{name:'kind'}),description=e('textarea',null,{name:'description',maxlength:'2500',placeholder:def.hint});
  for(const k of def.kinds)kind.append(e('option',k));
  title.value=String(now.title||'');description.value=String(now.description||'');if(def.kinds.includes(now.kind))kind.value=now.kind;
  const value=()=>({id:editing,title:title.value,kind:kind.value,description:description.value,photo});
  const keep=()=>{if(!store(OPEN,value()))status.textContent='이 기기의 저장 공간이 부족합니다.'};
  let timer=0;const later=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(form.isConnected)keep()},400)};
  for(const n of [title,kind,description])n.addEventListener('input',later);
  fields.append(label('제목 (필수)',title),label('분류',kind),label(def.label,description));form.append(fields);
  if(def.photo){
    const box=e('div',null,{class:'draft-photo'}),pick=e('input',null,{type:'file',accept:'image/jpeg,image/png,image/webp'});
    const show=()=>{box.replaceChildren();if(!photo)return;const off=e('button','사진 빼기',{type:'button'});off.addEventListener('click',()=>{photo='';pick.value='';show();keep()});box.append(e('img',null,{src:photo,alt:'초안에 넣은 사진',class:'media'}),off)};
    pick.addEventListener('change',async()=>{const file=pick.files[0];if(!file)return;status.textContent='사진을 넣고 있습니다.';try{photo=await shrink(file);status.textContent='';show();keep()}catch{pick.value='';status.textContent='JPG, PNG, WEBP 사진(25MB까지)을 골라 주세요.'}});
    form.append(label('사진',pick),box);show();
  }
  const row=e('div',null,{class:'draft-actions'}),save=e('button',editing?'고친 내용 저장':'저장',{type:'submit',class:'primary'});row.append(save);
  const reset=e('button',editing?'고치기 취소':'비우기',{type:'button'});
  reset.addEventListener('click',()=>{const v=value();if((v.title||v.description||v.photo)&&!confirm(editing?'고치던 내용을 버릴까요?':'쓰던 내용을 지울까요?'))return;clearTimeout(timer);store(OPEN,null);editing?go('drafts'):go('studio')});
  row.append(reset);form.append(row,status);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!title.value.trim()){status.textContent='제목을 적어 주세요.';title.focus();return}
    const all=drafts(),item=clean({...value(),id:editing||crypto.randomUUID(),title:title.value.trim(),description:description.value.trim(),savedAt:new Date().toISOString()});
    if(!editing&&all.length>=MAX){status.textContent='초안은 100개까지 둘 수 있습니다. 지난 초안을 정리해 주세요.';return}
    clearTimeout(timer);
    // 쓰던 글 자리를 먼저 비워 사진이 두 번 자리를 차지하지 않게 한다. 저장에 실패하면 되돌린다.
    store(OPEN,null);
    if(!store(KEY,[item,...all.filter(d=>d.id!==item.id)])){store(OPEN,value());status.textContent='이 기기의 저장 공간이 부족합니다. 사진을 빼거나 지난 초안을 지워 주세요.';return}
    count();flash='저장했습니다.';go('drafts');
  });
  view.append(e('h2',editing?'초안 고치기':'새로 쓰기'),form);
}
async function send(draft,status){
  const text=[draft.title,draft.kind,draft.description].filter(Boolean).join('\n');
  try{
    if(navigator.share){
      const data={title:draft.title,text};
      if(draft.photo){const raw=atob(draft.photo.split(',')[1]),file=new File([Uint8Array.from(raw,c=>c.charCodeAt(0))],'ekodi-draft.jpg',{type:'image/jpeg'});if(navigator.canShare?.({files:[file]}))data.files=[file]}
      await navigator.share(data);return;
    }
    await navigator.clipboard.writeText(text);status.textContent='글을 복사했습니다. 대화방에 붙여 넣으세요.';
  }catch(error){if(error.name!=='AbortError')status.textContent='보내지 못했습니다. 글을 길게 눌러 복사해 주세요.'}
}
function list(){
  const all=drafts(),status=e('p',flash,{role:'status',class:'draft-status'}),box=e('div'),search=e('input',null,{type:'search',placeholder:'초안 찾기','aria-label':'초안 찾기'});flash='';
  const draw=()=>{
    const q=search.value.trim().toLowerCase(),found=drafts().filter(d=>[d.title,d.kind,d.description].join(' ').toLowerCase().includes(q));
    box.replaceChildren();
    if(!found.length)box.append(e('p',q?'찾는 초안이 없습니다.':'아직 초안이 없습니다.'));
    for(const d of found){
      const card=e('article',null,{class:'draft'}),row=e('div',null,{class:'draft-actions'}),at=d.savedAt?new Date(d.savedAt):null;
      const edit=e('button','고치기',{type:'button'}),share=e('button','보내기',{type:'button'}),del=e('button','삭제',{type:'button'});
      edit.addEventListener('click',()=>{const w=parse(localStorage,OPEN);if(w&&w.id!==d.id&&(w.title||w.description||w.photo)&&!confirm('쓰던 글이 있습니다. 버리고 이 초안을 고칠까요?'))return;if(store(OPEN,d))go('studio');else status.textContent='이 기기의 저장 공간이 부족합니다.'});
      share.addEventListener('click',()=>void send(d,status));
      del.addEventListener('click',()=>{if(!confirm('「'+d.title+'」 초안을 삭제할까요?'))return;if(store(KEY,drafts().filter(x=>x.id!==d.id))){if(parse(localStorage,OPEN)?.id===d.id)store(OPEN,null);count();draw();status.textContent='삭제했습니다.'}else status.textContent='삭제하지 못했습니다.'});
      row.append(edit,share,del);
      if(d.photo)card.append(e('img',null,{src:d.photo,alt:d.title+' 사진',class:'media'}));
      card.append(e('h3',d.title),e('p',d.kind+(at&&!isNaN(at)?' · '+at.toLocaleDateString('ko-KR',{month:'long',day:'numeric'}):''),{class:'draft-meta'}));
      if(d.description)card.append(e('p',d.description,{class:'draft-text'}));
      card.append(row);box.append(card);
    }
  };
  const start=e('button','새로 쓰기',{type:'button',class:'primary'});start.addEventListener('click',()=>{if(parse(localStorage,OPEN)?.id)store(OPEN,null);go('studio')});
  view.append(e('h2','나의 초안'));if(all.length>4){search.addEventListener('input',draw);view.append(search)}
  view.append(status,box,start);draw();
}
function keyboardTabs(buttons,activate){for(const b of buttons)b.addEventListener('keydown',event=>{const i=buttons.indexOf(b);let next;if(event.key==='ArrowRight')next=(i+1)%buttons.length;else if(event.key==='ArrowLeft')next=(i+buttons.length-1)%buttons.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=buttons.length-1;else return;event.preventDefault();activate(buttons[next]);buttons[next].focus()})}
if(tabs.length&&(def&&view||fixed.length)){
  if(def){moveOld();count()}
  for(const b of tabs)b.addEventListener('click',()=>render(b.dataset.tab));keyboardTabs(tabs,b=>render(b.dataset.tab));
  const asked=location.hash.slice(1);render(tabs.some(t=>t.dataset.tab===asked)?asked:fixed[0]?.dataset.staticPanel||'browse');
}
if(id==='culture'&&view){const buttons=[...document.querySelectorAll('[data-hub-tab]')],tiles=[...view.querySelectorAll('[data-group]')];function selectHub(b){for(const t of buttons){t.setAttribute('aria-selected',String(t===b));t.tabIndex=t===b?0:-1}view.setAttribute('aria-labelledby',b.id);for(const tile of tiles)tile.hidden=b.dataset.hubTab!=='all'&&tile.dataset.group!==b.dataset.hubTab}for(const b of buttons)b.addEventListener('click',()=>selectHub(b));keyboardTabs(buttons,selectHub)}
