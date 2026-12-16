// Shared greetings: plain DOM text, explicit public consent, no stored PII or fake cards.
(()=>{
 const root=document.querySelector('[data-christmas-messages]');if(!root)return;
 const form=root.querySelector('[data-message-form]'),list=root.querySelector('[data-message-list]'),status=root.querySelector('[data-message-status]'),admin=root.querySelector('[data-message-admin]'),queue=root.querySelector('[data-message-queue]'),button=form.querySelector('[type=submit]');
 const url='/mission/board/api/christmas-2026/messages',t=(ko,en)=>root.dataset.christmasLocale==='en'?en:ko,token=()=>window.EKODIMissionAuth?.getToken?.()||'';
 let generation=0;
 async function request(path='',payload=null,bearer=''){
  const headers={};if(payload)headers['content-type']='application/json';if(bearer)headers.authorization='Bearer '+bearer;
  const r=await fetch(url+path,{method:payload?'POST':'GET',headers,...(payload?{body:JSON.stringify(payload)}:{}),cache:'no-store'});const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.ok)throw Error(d.error==='submission_limit'?t('잠시 후 다시 작성해 주세요.','Please try again later.'):d.error==='invalid_message'?t('메시지, 공개 동의, 개인정보 포함 여부를 확인하세요.','Check your message, consent, and private information.'):t('게시판을 이용할 수 없습니다. 잠시 후 확인해 주세요.','The message board is unavailable. Please try again later.'));
  return d;
 }
 function card(item){
  const article=document.createElement('article'),name=document.createElement('strong'),message=document.createElement('p'),time=document.createElement('time');
  article.className='christmas-message-card';name.textContent=item.nickname||t('성탄의 이웃','Christmas neighbor');message.textContent=item.message;time.dateTime=item.createdAt;const date=new Date(item.createdAt);time.textContent=Number.isFinite(date.getTime())?new Intl.DateTimeFormat(root.dataset.christmasLocale==='en'?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric'}).format(date):'';
  article.append(name,message,time);return article;
 }
 async function load(){
  try{const data=await request();list.replaceChildren();if(!data.items?.length){const p=document.createElement('p');p.className='christmas-message-empty';p.textContent=t('첫 번째 성탄 메시지를 남겨주세요.','Be the first to leave a Christmas greeting.');list.append(p)}else for(const item of data.items)list.append(card(item));button.disabled=false}
  catch(e){list.textContent=e.message;button.disabled=true}
 }
 form.addEventListener('submit',async e=>{e.preventDefault();if(!form.reportValidity())return;button.disabled=true;status.textContent=t('등록 중…','Sending…');try{await request('',{nickname:form.elements.nickname.value,message:form.elements.message.value,website:form.elements.website.value,publicConsent:form.elements.publicConsent.checked});form.reset();status.textContent=t('메시지가 접수되었습니다. 관리자 확인 후 함께 공개됩니다.','Your greeting was received and will be shared after moderation.');}catch(err){status.textContent=err.message}finally{button.disabled=false}});
 async function moderation(){
  if(!admin||!queue)return;
  const id=++generation,bearer=token();admin.hidden=true;queue.replaceChildren();if(!bearer)return;
  try{const d=await request('/moderate',null,bearer);if(id!==generation||token()!==bearer)return;
   for(const item of d.items||[]){const el=card(item);for(const action of item.status==='pending'?['publish','hide']:['hide']){const b=document.createElement('button');b.type='button';b.className='button secondary';b.textContent=action==='publish'?t('공개','Publish'):t('숨김','Hide');b.onclick=async()=>{if(token()!==bearer)return;b.disabled=true;try{await request('/moderate',{id:item.id,action},bearer);await load();await moderation()}catch(e){status.textContent=e.message;b.disabled=false}};el.append(b)}queue.append(el)}
   admin.hidden=false;
  }catch{/* No authorized moderation access: keep panel hidden. */}
 }
 window.addEventListener('ekodi:mission-auth-changed',moderation);window.addEventListener('ekodi:auth-logout',moderation);void load();void moderation();
})();
