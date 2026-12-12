// 우리 동네, 함께 만드는 성탄 — client for the cooperation hub (forms, filters, share, QR).
// Submissions go to the existing audited Christmas guest endpoint; the note format mirrors
// buildCooperationNote() in christmas-2026-cooperation-hub.js.
(()=>{
'use strict';
const root=document.querySelector('[data-coop-page]');if(!root)return;
const en=root.dataset.coopLocale==='en',T=(ko,e)=>en?e:ko;
const TYPES={message:'성탄축하 메시지',promotion:'공동 홍보',street:'거리 성탄축하',volunteer:'자원봉사',music:'음악·공연',media:'사진·영상 제작',interpret:'외국어 통역',space:'공간 제공',food:'음식 제공',goods:'물품 나눔',care:'이웃 돌봄',own:'자체 성탄 프로그램',table:'공동체 식탁',giving:'자발적 재정 후원',new:'새로운 활동 제안'};
const PTYPES={church:'교회',person:'개인',family:'가족',group:'단체',shop:'상가',company:'기업',other:'기타'};
const clean=(v,n)=>String(v??'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
function note(kind,f){
 const ptype=PTYPES[f.ptype]||'개인',org=clean(f.organization,80)||(kind==='join'?ptype:'개인');
 const parts=['['+({join:'협력 신청',proposal:'활동 제안',sharing:f.direction==='need'?'나눔 요청':'나눔 제공'}[kind]||'협력 신청')+'] 유형: '+ptype];
 if(f.title)parts.push('제목: '+clean(f.title,50));
 const types=(f.types||[]).filter(k=>TYPES[k]);if(types.length)parts.push('협력: '+types.map(k=>TYPES[k]).join(','));
 for(const [label,key,n] of [['소속','affiliation',40],['지역','area',40],['일정','when',60],['제공','offer',80],['필요','need',60],['예산','budget',20],['제안','details',120]])if(clean(f[key],n))parts.push(label+': '+clean(f[key],n));
 parts.push('공개: '+(f.visibility==='name'?'기관명 공개 동의':'비공개'));
 return ('기관·단체: '+org+'\n협력 내용: '+parts.join(' / ')).slice(0,500);
}
// Preselect a programme type from ?type=
const pre=new URLSearchParams(location.search).get('type');
if(pre)document.querySelectorAll('input[name=coopType][value="'+CSS.escape(pre)+'"]').forEach(i=>{if(i.type==='checkbox')i.checked=true;});
const ERR={GUEST_RATE_LIMIT:T('같은 이메일로 하루 3건까지 접수할 수 있습니다. 내일 다시 시도하거나 010-3501-8542로 연락해 주세요.','Up to 3 submissions per email per day. Please try tomorrow or call 010-3501-8542.'),APPLICATION_CLOSED:T('협력 접수가 마감되었습니다.','Submissions are closed.'),invalid_fields:T('이름과 이메일(전화번호는 숫자 8자리 이상) 형식을 확인해 주세요.','Please check your name, email and phone.'),INVALID_FIELDS:T('이름과 이메일 형식을 확인해 주세요.','Please check your name and email.'),origin_not_allowed:T('앱 안 브라우저에서는 접수가 막힐 수 있습니다. 크롬 등 기본 브라우저로 열어 주세요.','In-app browsers may block this. Please open in your default browser.'),invalid_cooperation:T('입력 내용을 확인해 주세요.','Please check the form.'),INVALID_COOPERATION:T('입력 내용을 확인해 주세요.','Please check the form.')};
document.querySelectorAll('[data-coop-form]').forEach(form=>{
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  const kind=form.dataset.coopForm,el=form.elements,out=form.querySelector('[data-coop-result]'),btn=form.querySelector('[type=submit]');
  const val=n=>el[n]?(el[n].value||''):'';
  if(!val('guestName').trim()||!val('email').trim()){out.textContent=T('담당자명과 이메일을 입력해 주세요.','Please enter your name and email.');return;}
  if(!el.consent.checked){out.textContent=T('개인정보 수집·이용에 동의해 주세요.','Please tick the consent box.');return;}
  if(kind==='proposal'&&!val('title').trim()){out.textContent=T('활동 제목을 입력해 주세요.','Please enter a title.');return;}
  if(kind==='sharing'&&!val('offer').trim()){out.textContent=T('물품과 수량을 입력해 주세요.','Please describe the items.');return;}
  const types=[...form.querySelectorAll('input[name=coopType]')].filter(i=>i.type==='hidden'||i.checked).map(i=>i.value);
  if(kind==='join'&&!types.length){out.textContent=T('협력 유형을 하나 이상 골라 주세요.','Choose at least one way to help.');return;}
  const f={ptype:kind==='join'?(form.querySelector('input[name=ptype]:checked')||{}).value:(val('organization').trim()?'group':'person'),organization:val('organization'),affiliation:val('affiliation'),area:val('area'),when:val('when'),offer:val('offer'),need:val('need'),budget:val('budget'),details:val('details'),title:val('title'),types,visibility:(form.querySelector('input[name=visibility]:checked')||{}).value,direction:(form.querySelector('input[name=direction]:checked')||{}).value};
  const people=Math.min(20,Math.max(1,parseInt(val('people'),10)||1));
  const payload={keys:['261225-christmas-cooperation'],name:val('guestName').trim(),email:val('email').trim(),phone:val('phone').trim(),partySize:people,role:'support',note:note(kind,f),consent:true,website:val('website')};
  btn.disabled=true;out.textContent=T('접수 중입니다…','Submitting…');
  try{
   const r=await fetch('/mission/api/christmas/2026/guest',{method:'POST',headers:{'content-type':'application/json'},credentials:'omit',body:JSON.stringify(payload)});
   const d=await r.json().catch(()=>({}));
   if(!r.ok||d.ok!==true)throw Error(ERR[d.error]||T('접수하지 못했습니다. 잠시 후 다시 시도하거나 010-3501-8542로 연락해 주세요.','Could not submit. Please try again or call 010-3501-8542.'));
   out.innerHTML='';const p=document.createElement('p');p.className='coop-ok';p.textContent=T('정상 접수되었습니다. 담당자가 확인 후 연락드립니다.','Received. Our team will contact you.');out.append(p);
   if(d.receipt){const r2=document.createElement('p');r2.textContent=T('접수번호: ','Receipt: ')+d.receipt;const h=document.createElement('p');h.className='coop-note';h.textContent=T('접수번호를 보관해 주세요. 수정·취소는 같은 이메일의 에코디 계정으로 로그인해 성탄 페이지 「내 신청현황」에서 연결할 수 있습니다. 문의: 010-3501-8542','Keep this number. To edit or cancel, sign in with the same email and link it under “My registrations”. Contact: 010-3501-8542');out.append(r2,h);}
   form.querySelectorAll('input:not([type=hidden]):not([type=radio]):not([type=checkbox]),textarea').forEach(i=>{i.value=i.name==='people'?'1':''});form.querySelectorAll('input[type=checkbox]').forEach(i=>i.checked=false);
  }catch(err){out.textContent=err.message;}finally{btn.disabled=false;}
 });
});
// Calendar filter
const filters=[...document.querySelectorAll('[data-coop-filter]')];
filters.forEach(b=>b.addEventListener('click',()=>{const k=b.dataset.coopFilter;filters.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));document.querySelectorAll('[data-coop-kind]').forEach(li=>{li.hidden=k!=='all'&&li.dataset.coopKind!==k});document.querySelectorAll('.coop-day').forEach(d=>{d.hidden=![...d.querySelectorAll('[data-coop-kind]')].some(li=>!li.hidden)});}));
// Share + QR
const share=document.querySelector('[data-coop-share]');
if(share){
 const url=share.dataset.shareUrl+(en?'?lang=en':''),status=share.querySelector('[data-share-status]'),say=t=>{if(status)status.textContent=t};
 share.querySelector('[data-share="native"]')?.addEventListener('click',async()=>{if(navigator.share){try{await navigator.share({title:T('우리 동네, 함께 만드는 성탄','Christmas Together in Our Community'),url});}catch{}}else{try{await navigator.clipboard.writeText(url);say(T('공유 기능이 없는 브라우저라 링크를 복사했습니다. 카카오톡에 붙여 넣어 주세요.','Link copied — paste it into KakaoTalk.'));}catch{say(url)}}});
 share.querySelector('[data-share="copy"]')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(url);say(T('링크를 복사했습니다.','Link copied.'))}catch{say(url)}});
 share.querySelector('[data-share="print"]')?.addEventListener('click',()=>window.print());
 const qr=share.querySelector('[data-coop-qr]');
 const draw=()=>{if(!qr||typeof QRCode!=='function')return false;try{qr.replaceChildren();new QRCode(qr,{text:url,width:320,height:320,colorDark:'#1f2a24',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});qr.dataset.ready='1';}catch{}return true;};
 if(!draw()){let n=0;const iv=setInterval(()=>{if(draw()||++n>40)clearInterval(iv)},150);}
}
})();
