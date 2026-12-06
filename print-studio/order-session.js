/* EKODI Print: verified platform-owner order preparation (ordinary customer intake).
 * This is not a role grant, staff order, payment or vendor dispatch. Original files stay local
 * until the owner explicitly submits the existing authenticated quote form. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),panel=$('printAdminOrderSession');
 if(!panel)return;
 const CATALOG=Object.freeze({
  banners:{name:'현수막',formats:['3000×1000 mm','3000×900 mm','4000×900 mm','600×1800 mm'],designs:[
   {id:'christmas-banner-2026',title:'2026 성탄축하예배 및 식사 현수막',headline:'성탄축하예배 및 식사에 초대합니다!',subtitle:'Christmas Worship & Meal',details:'2026.12.25 · 예배 11:00 에코디교회 · 식사 15:00–17:00 비비큐 무안청계점(예정) · 무료 · 사전등록 https://ekodi.kr/mission/christmas/2026',format:'3000×1000 mm',quantity:1,finish:'사방 타공 및 끈',source:'ekodi_christmas_banner_qr_verified.png',note:'대형 인쇄 해상도와 QR 검수 필요 · 실외용 · 희망 수령일 12월 17일',campaign:true},
   {id:'banner-custom',title:'새 현수막 / 보유 시안',quantity:1}]},
  flyers:{name:'전단지·초대장',formats:['90×140 mm','A4 210×297 mm','A5 148×210 mm','3단 100×210 mm (1면)'],designs:[
   {id:'christmas-invitations-500',title:'2026 성탄 말씀 초대장 500종',headline:'성탄축하예배 및 식사 초대',subtitle:'Christmas Worship & Meal Invitation',details:'성구 500종 각 1장 · A4 4개 배치 원본 125페이지 · 재단 후 90×140 mm · 한영 병행 · 사전등록 QR',format:'90×140 mm',quantity:500,finish:'업체 협의',source:'ekodi_christmas_2026_500_verses_A4.pdf',note:'총 500장(500종 각각 1장), A4 원본 125면을 각 1매 인쇄하여 재단. 페이지마다 반복 500부가 아님. 원본은 인쇄소 재단·배치 검수 필요.',campaign:true,preview:'/mission/assets/christmas-2026-invitations/001.svg'},
   {id:'flyer-custom',title:'새 전단지 / 보유 시안',quantity:100}]},
  cards:{name:'명함',formats:['명함 양면 90×50 mm','명함 90×54 mm'],designs:[{id:'card-custom',title:'새 명함 / 보유 시안',quantity:200}]},
  posters:{name:'포스터',formats:['A3 297×420 mm','A2 420×594 mm'],designs:[{id:'poster-custom',title:'새 포스터 / 보유 시안',quantity:1}]},
  stickers:{name:'스티커',formats:['가로 60×40 mm','정사각 50×50 mm','원형 50×50 mm'],designs:[{id:'sticker-custom',title:'새 스티커 / 보유 시안',quantity:100}]},
  booklets:{name:'리플릿·책자',formats:['A5 148×210 mm','A4 210×297 mm'],designs:[{id:'booklet-custom',title:'새 리플릿·책자 / 보유 시안',quantity:50}]}
 });
 let authorized=false,owner='',objectUrl='';
 const kind=$('printSessionKind'),design=$('printSessionDesign'),format=$('printSessionFormat'),quantity=$('printSessionQuantity'),finish=$('printSessionFinish'),fileInput=$('printSessionFile'),notes=$('printSessionNotes'),form=$('printSessionForm'),status=$('printSessionStatus'),img=$('printSessionPreviewImage'),proof=$('printSessionPreviewText');
 const option=(v,t)=>{let o=document.createElement('option');o.value=v;o.textContent=t;return o;};
 const current=()=>CATALOG[kind.value]?.designs.find(x=>x.id===design.value);
 const message=(s,error=false)=>{status.textContent=s;status.dataset.error=String(error);};
 function revoke(){if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl='';}}
 function validFile(f){return !!f&&['application/pdf','image/jpeg','image/png'].includes(f.type)&&f.size>0&&f.size<=20*1024*1024;}
 function showPreview(){
  revoke();const d=current();if(!d)return;
  const file=fileInput.files?.[0];
  $('printSessionPreviewTitle').textContent=d.title;
  $('printSessionSource').textContent=d.source?'등록된 제작안 원본 파일명: '+d.source+' · 아직 파일을 첨부하지 않았다면 아래 원본을 직접 선택해 주세요.':'보유한 원본을 선택하거나 디자인과 인쇄 견적을 요청할 수 있습니다.';
  $('printSessionPreviewInfo').textContent=format.value+' · '+quantity.value+'개 · '+finish.value;
  $('printSessionCampaignLink').hidden=!d.campaign;
  proof.replaceChildren();
  img.hidden=true;img.removeAttribute('src');
  if(file&&validFile(file)&&file.type.startsWith('image/')){
    objectUrl=URL.createObjectURL(file);img.src=objectUrl;img.hidden=false;
  }else if(file&&validFile(file)){
    let p=document.createElement('p');p.textContent='선택한 PDF: '+file.name;proof.append(p);
  }else if(d.preview){img.src=d.preview;img.hidden=false;}
  else{
    const h=document.createElement('strong');h.textContent=d.headline||d.title;proof.append(h);
    if(d.subtitle){const p=document.createElement('p');p.textContent=d.subtitle;proof.append(p);}
    if(d.details){const p=document.createElement('p');p.textContent=d.details;proof.append(p);}
    const p=document.createElement('small');p.textContent='제작안 문구 미리보기 · 실제 원본 이미지는 파일 첨부 후 확인';proof.append(p);
  }
 }
 img.addEventListener('error',()=>{img.hidden=true;const p=document.createElement('p');p.textContent='미리보기를 불러오지 못했습니다. 원본 파일을 선택해 주세요.';proof.replaceChildren(p);});
 function setDesign(){
  const d=current();if(!d)return;
  format.value=d.format||CATALOG[kind.value].formats[0];quantity.value=d.quantity;finish.value=d.finish||'업체 협의';
  fileInput.value='';notes.value=d.note||'';message('');showPreview();
 }
 function setKind(){
  const c=CATALOG[kind.value];if(!c)return;
  design.replaceChildren(...c.designs.map(d=>option(d.id,d.title)));
  format.replaceChildren(...c.formats.map(f=>option(f,f)));setDesign();
 }
 kind.replaceChildren(...Object.entries(CATALOG).map(([k,c])=>option(k,c.name)));
 const initial=location.pathname.split('/')[2];kind.value=CATALOG[initial]?initial:'banners';setKind();
 kind.addEventListener('change',setKind);design.addEventListener('change',setDesign);
 [format,quantity,finish].forEach(e=>e.addEventListener('input',showPreview));
 fileInput.addEventListener('change',()=>{const f=fileInput.files?.[0];if(f&&!validFile(f)){fileInput.value='';message('PDF/JPG/PNG 20MB 이하 파일만 선택해 주세요.',true);}else message('');showPreview();});
 function setAuthorized(ok,userId){
  const next=ok===true&&typeof userId==='string'&&userId.length>0;
  if(!next&&authorized){fileInput.value='';notes.value='';revoke();}
  if(next&&owner&&owner!==userId)setKind();
  authorized=next;owner=next?userId:'';panel.hidden=!next;
  if(next)showPreview();
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!authorized)return;
  if(!form.reportValidity())return;
  const d=current(),c=CATALOG[kind.value],count=Number(quantity.value),f=fileInput.files?.[0]||null;
  if(!d||!c||!c.formats.includes(format.value)||!Number.isInteger(count)||count<1||count>100000){message('규격과 주문 수량을 확인해 주세요.',true);return;}
  if(f&&!validFile(f)){message('지원되는 인쇄 원본 파일을 선택해 주세요.',true);return;}
  if(d.source&&!f){message('이 제작안의 실제 원본 파일을 선택한 뒤 견적 요청서를 열어 주세요.',true);return;}
  if(!window.EKODIPrintOrders?.openVerifiedSession){message('주문 기능을 불러오지 못했습니다. 새로고침해 주세요.',true);return;}
  const button=$('printSessionContinue');button.disabled=true;
  try{
    const spec={kind:kind.value,format:format.value,quantity:count,design:{headline:d.headline||d.title,subtitle:d.subtitle||'',details:d.details||'',finish:finish.value},artwork:f,notes:notes.value,serviceMode:f?'ready_to_print':'design_and_print'};
    const ok=await window.EKODIPrintOrders.openVerifiedSession(spec,owner);
    if(!ok)message('최고관리자 로그인 상태를 다시 확인해 주세요.',true);
    else message('견적 요청서를 열었습니다. 사전 검수와 접수 동의를 확인한 뒤 최종 제출하세요.');
  }catch{message('견적 요청서를 열지 못했습니다. 로그인과 연결을 확인해 주세요.',true);}
  finally{button.disabled=false;}
 });
 window.EKODIPrintOrderSession={setAuthorized};
 window.addEventListener('pagehide',revoke);
})();
