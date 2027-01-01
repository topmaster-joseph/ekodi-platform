(()=>{
'use strict';
const form=document.querySelector('[data-volunteer-form]');
const getJson=async response=>response.json().catch(()=>({}));
const fmt=v=>new Intl.NumberFormat('ko-KR').format(Number(v)||0);
const api='/volunteer/api/';
const isEnglish=()=>new URL(location.href).searchParams.get('lang')==='en';
function languageLinks(english){
 for(const link of document.querySelectorAll('a[href]')){
  const url=new URL(link.getAttribute('href'),location.href);
  if(url.origin!==new URL(location.href).origin)continue;
  if(url.pathname==='/volunteer'||url.pathname.startsWith('/volunteer/')){
   // In-page controls stay in-page; retain language on canonical cross-page links.
   if((link.getAttribute('href')||'').startsWith('#'))continue;
   if(english)url.searchParams.set('lang','en');else url.searchParams.delete('lang');
   link.setAttribute('href',url.pathname+url.search+url.hash);
  }else if(link.hasAttribute('data-admin-login')){
   const back=url.searchParams.get('return_to');if(!back)continue;
   const target=new URL(back);if(english)target.searchParams.set('lang','en');else target.searchParams.delete('lang');
   url.searchParams.set('return_to',target.toString());link.setAttribute('href',url.pathname+url.search);
  }
 }
}
if(!form){
 const english=isEnglish(),common={"skip":"Skip to main content","brand":"EKODI Volunteer","navActivities":"Activities","navAdmin":"Activity management","navEkodi":"EKODI","footer":"Turning goodwill into action for our neighbors.","privacyLink":"Privacy policy"};
 document.documentElement.lang=english?'en':'ko';
 if(english){
  document.title=document.querySelector('[data-volunteer-admin]')?'Briquette Delivery Management | EKODI Volunteer':'EKODI Volunteer';
  for(const n of document.querySelectorAll('[data-v-en]'))n.textContent=n.dataset.vEn;
  for(const n of document.querySelectorAll('[data-v-i18n]'))if(common[n.dataset.vI18n])n.textContent=common[n.dataset.vI18n];
  for(const n of document.querySelectorAll('[data-v-en-label]'))n.label=n.dataset.vEnLabel;
  for(const n of document.querySelectorAll('[data-v-en-aria]'))n.setAttribute('aria-label',n.dataset.vEnAria);
  for(const n of document.querySelectorAll('[data-v-english-summary]'))n.hidden=false;
 }
 languageLinks(english);
 let dirty=false;
 const adminForms=[...document.querySelectorAll('[data-finance-form],[data-finance-plan]')];
 for(const f of adminForms)f.addEventListener('input',()=>{dirty=true});
 for(const b of document.querySelectorAll('[data-v-lang]')){
  b.setAttribute('aria-pressed',String(b.dataset.vLang===(english?'en':'ko')));
  b.addEventListener('click',()=>{
   const target=b.dataset.vLang==='en';if(target===english)return;
   if(dirty&&!window.confirm(english?'Switch language and reload? Unsaved changes may be lost.':'언어를 변경하면 새로고침됩니다. 저장하지 않은 내용이 사라질 수 있습니다. 계속하시겠습니까?'))return;
   const url=new URL(location.href);if(target)url.searchParams.set('lang','en');else url.searchParams.delete('lang');location.assign(url.toString());
  });
 }
}
if(form){
 const english=Object.freeze({
  skip:'Skip to main content',brand:'EKODI Volunteer',navActivities:'Activities',navAdmin:'Activity management',navEkodi:'EKODI',footer:'Turning goodwill into action for our neighbors.',privacyLink:'Privacy policy',
  back:'← All volunteer activities',adminLink:'Admin',eventTitle:'12th Love Briquette Delivery',
  scene_meet:'Meet',scene_deliver:'Deliver',scene_share:'Share warmth',scene_support:'Donate',scene_prepare:'Prepare',compactDate:'Dec 5 (Sat), 10 AM',compactHours:'Volunteer hours recognized',compactVenue:'Bus stop behind Seosan Elementary School, Mokpo',compactCapacity:'50 people',compactSafety:'Warm clothing and gloves · Follow on-site safety instructions',compactDeadline:'Apply by Dec 3, 11:59 PM (KST)',detailsMore:'Event details',storyMore:'Our mission and original flyer',
  checking:'Checking registration status',activityTab:'Activity information',startApplication:'Volunteer application',formTitle:'Volunteer Application',
  guestNote:'No login required. Only essential information is collected.',
  volunteerFormTitle:'Volunteer Application',pledgeFormTitle:'Briquette Donation Pledge',
  submitVolunteer:'Submit volunteer application',submitPledge:'Submit donation pledge',
  deadlineChange:'Deadline extended to Dec 3, 2026, 11:59 PM (KST). The November 27 date on the original image is superseded.',
  name:'Name',namePlaceholder:'Enter your name',phone:'Phone number',affiliation:'Affiliation (optional)',
  affiliationPlaceholder:'Church, school, organization or individual',
  participationMode:'Participation type',volunteerOnly:'Volunteer',donationOnly:'Donate briquettes',both:'Volunteer and donate',
  partySize:'Number of volunteers (including you)',capacityNotice:'50 volunteer places. Extra applicants may be waitlisted.',
  bricks:'Briquettes to donate',perBriquette:'1 briquette = 1,300 KRW',
  donationPayment:'A pledge is not a completed payment. Please make a separate bank transfer to the account below.',
  privacyHeading:'I agree to the collection and use of personal information. *',
  privacyDetails:'The applicant is 14 or older, or a parent/guardian. For a child under 14, a guardian must apply. Collected: name, phone number, optional affiliation, and application details. Purpose: to manage registration, event notices, donation pledges, and contact. Information is used only as needed for event operations and verification. Contact the event organizer to request deletion. The status list publicly shows your name and phone number partly hidden.',
  photoConsent:'I agree to photos/videos of this activity being taken and published. For children under 14, a guardian must agree. (Optional; not required to apply.)',
  note:'Message (optional)',notePlaceholder:'Accessibility needs or notes for the organizer',
  submit:'Submit application',completed:'Application received',
  activityInfo:'Event information',dateLabel:'Date & time',eventDate:'Saturday, December 5, 2026 at 10:00 AM',
  venueLabel:'Meeting point',venue:'Bus stop behind Seosan Elementary School, Mokpo',
  deadlineLabel:'Application deadline',deadline:'Thursday, December 3, 2026 at 11:59 PM (KST)',
  capacityLabel:'Volunteer capacity',peopleUnit:' people',organizerLabel:'Organizer',organizer:'Rabbit and Tortoise (토끼와거북)',
  contactLabel:'Contact',donationInfo:'Briquette donation',priceEach:'1 briquette: 1,300 KRW',
  accountHolder:'Account holder: 토끼와거북 (Rabbit and Tortoise)',
  bankCaveat:'Bank transfers are separate. The organizer confirms payments manually.',
  mapLink:'View meeting point on map',safetyTitle:'Before you participate',
  safetyNote:'Follow the safety instructions on site and bring warm clothes and gloves. Meet at 10:00 AM. The end time will be announced by the organizer.',
  partnerLabel:'Hosting organizations:',
  partners:'Mokpo International Christian School, Hearts&Hands, EKODI Mission, Mideumhoe, Mokpo Christian Academy, Mokpo Pyeonggang Church, Mokpo Jangro Church, Mokpo Chunghyeon Church, and Mokpo Yechan Church',
  bannerToForm:'Go to the volunteer and donation form',
  storyEyebrow:'Love Briquette Delivery',
  storyHeading:'12th Love Briquette Delivery',
  sourceTiming:'Saturday, December 5, 2026 at 10:00 AM · Volunteer hours recognized',
  sourceRegistration:'Deadline extended to December 3 (11:59 PM KST). First 50 applicants; apply online, by telephone, text message or Google Form',
  sourceSupport:'Briquettes (KRW 1,300 each), boiler heating oil, KRW 500,000 (as stated in the original notice)',
  applyVolunteer:'Join as a volunteer',
  applyDonation:'Donation application',
  storyLead:'Together with local churches, Mokpo International Christian School, Christian civic groups, and mission organizations, we are holding the 12th Love Briquette Delivery.',
  storyCommitment:'I donate briquettes and gladly volunteer with a joyful heart and willing hands.',
  storyExpand:'Read our faith, mission and previous year’s story',
  storyFaithTitle:'Sharing in obedience to the Word',
  storyFaith:'God sent His only Son Jesus, who was without sin, to this earth. Through His death on the cross in our place and His resurrection, He gave life and salvation to those who believe. “It is more blessed to give than to receive” (Acts 20:35); whoever has pity on the poor lends to the Lord, who will repay that good deed (Proverbs 19:17); and those who generously share with the poor have righteousness that endures forever (Psalm 112:9). A life of obedience to this Word is a blessed life.',
  storyHistoryTitle:'Last year’s giving and this year’s hope',
  storyHistory:'Last year, 55 elementary, middle and high school students, university students, parents, pastors and international students joined. They raised KRW 3.1 million for briquettes and supported home heating fuel, multicultural students, Ukrainian children and a brother with a disability. This year, following recommendations from the Yudal-dong Community Service Center, we look forward to sharing love through briquette delivery and heating fuel.',
  storyChildrenTitle:'Learning to care by doing',
  storyChildren:'Children gather savings from piggy banks and pocket money to buy briquettes, then deliver them even in cold weather, sweating as they work. As the saying goes, “Only what we teach through our lives remains,” this will be a living lesson and a beautiful memory of living together. Children who grow up with healthy, happy memories will become wonderful people who serve their neighbors. Join us.',
  storyOriginal:'View the original flyer and application',
  organizerFooter:'Organized by: 토끼와거북 (Rabbit and Tortoise)'
 });
 const messages={
  ko:{
   loading:'실시간 접수 확인 중',closed:'신청 기한이 종료되었습니다.',
   unavailable:'접수 상태를 확인할 수 없습니다. 잠시 후 다시 방문해 주세요.',
   stopped:'현재 접수 상태를 확인할 수 없어 신청이 잠시 중단되었습니다.',
   open:'접수 중 · 봉사 참여 {applied}명 / 정원 {capacity}명',
   waitlist:' · 대기 {count}명',
   saving:'신청 내용을 안전하게 저장하고 있습니다.',
   volunteerSuccess:'봉사 참여 신청이 접수됐습니다.',
   waitlistSuccess:'봉사 참여는 대기자로 접수됐습니다.',
   pledgeSuccess:'연탄 후원 약정이 접수됐습니다.',
   deposit:' 입금은 별도로 진행하고 담당자 확인을 받으세요.',
   receipt:' 접수번호: ',
   invalid_application:'필수 항목과 개인정보 동의를 확인해 주세요.',
   application_closed:'신청 기한이 종료되었습니다.',
   contact_conflict:'연락처 등록 정보를 확인해 주세요. 담당자에게 문의해 주세요.',
   application_unavailable:'신청 저장을 확인할 수 없습니다. 담당자에게 문의해 주세요.',
   persistence_unverified:'신청 저장을 확인하지 못했습니다.',
   genericError:'신청 처리에 문제가 생겼습니다.'
  },
  en:{
   loading:'Checking registration status',
   closed:'The application deadline has passed.',
   unavailable:'Registration status is unavailable. Please try again later.',
   stopped:'Registration is temporarily disabled because its status cannot be verified.',
   open:'Open · {applied} volunteers / {capacity} places',
   waitlist:' · {count} waitlisted',
   saving:'Saving your application securely.',
   volunteerSuccess:'Your volunteer application has been received.',
   waitlistSuccess:'You have been added to the volunteer waitlist.',
   pledgeSuccess:'Your briquette donation pledge has been received.',
   deposit:' Transfer the donation separately; the organizer will confirm payment.',
   receipt:' Receipt ID: ',
   invalid_application:'Please check the required fields and privacy consent.',
   application_closed:'The application deadline has passed.',
   contact_conflict:'Please verify your phone registration or contact the organizer.',
   application_unavailable:'We could not verify your application save. Please contact the organizer.',
   persistence_unverified:'We could not confirm that your application was saved.',
   genericError:'There was a problem processing your application.'
  }
 };
 const slug=form.dataset.campaign;
 const mode=form.elements.namedItem('mode'),party=form.elements.namedItem('partySize'),bricks=form.elements.namedItem('bricks');
 const partyBox=form.querySelector('[data-volunteer-party]'),pledgeBox=form.querySelector('[data-volunteer-pledge]'),amount=form.querySelector('[data-pledge-total]');
 const btn=form.querySelector('[type=submit]'),message=form.querySelector('[data-status]'),availability=document.querySelector('[data-registration-state]');
 const applyPanel=document.querySelector('[data-apply-panel]'),donationInfo=document.querySelector('[data-volunteer-donation-info]');
 const activityPanel=document.querySelector('[data-activity-panel]');
 const formTitle=form.querySelector('[data-v-i18n="formTitle"]');
 const modeLinks=[...document.querySelectorAll('[data-v-apply-mode]')];
 const languageButtons=[...document.querySelectorAll('[data-v-lang]')];
 const translatable=[...document.querySelectorAll('[data-v-i18n]')];
 const placeholders=[...document.querySelectorAll('[data-v-placeholder]')];
 const arias=[...document.querySelectorAll('[data-v-aria]')];
 const originals=new Map(translatable.map(node=>[node,node.textContent]));
 const originalPlaceholders=new Map(placeholders.map(node=>[node,node.placeholder||'']));
 const originalArias=new Map(arias.map(node=>[node,node.getAttribute('aria-label')||'']));
 const originalTitle=document.title;
 const initialLanguage=new URL(location.href).searchParams.get('lang');
 let language=initialLanguage==='en'?'en':'ko';
 let open=false,saving=false,knownStatus=null,hadStatusError=false,lastError='';
 const outcomes=new Map();
 let selectedMode=null;
 const translate=key=>messages[language][key]||messages[language].genericError;
 const formatted=(s,values)=>s.replace(/\{(\w+)\}/g,(_,key)=>String(values[key]??''));
 function sync(){
  const value=mode.value,doesVolunteer=value==='volunteer',doesPledge=value==='pledge';
  party.disabled=!doesVolunteer;party.required=doesVolunteer;partyBox.hidden=!doesVolunteer;
  bricks.disabled=!doesPledge;bricks.required=doesPledge;pledgeBox.hidden=!doesPledge;
  if(doesVolunteer&&Number(party.value)<1)party.value='1';
  if(doesPledge&&Number(bricks.value)<1)bricks.value='10';
  // Do not erase the other mode's quantity when switching: only the visible
  // choice is submitted; inactive controls are disabled and the RPC receives 0.
  if(donationInfo)donationInfo.hidden=selectedMode!=='pledge';
  if(activityPanel)activityPanel.hidden=selectedMode!==null;
  if(applyPanel)applyPanel.hidden=selectedMode===null;
  if(formTitle)formTitle.textContent=language==='en'
    ?(doesPledge?english.pledgeFormTitle:english.volunteerFormTitle)
    :(doesPledge?'연탄 후원 신청서':'봉사 참여 신청서');
  amount.textContent=fmt(Number(bricks.value)*1300)+(language==='en'?' KRW':'원');
  for(const link of modeLinks){
   const active=(selectedMode||'info')===link.dataset.vApplyMode;
   if(active)link.setAttribute('aria-current','true');
   else link.removeAttribute?.('aria-current');
  }
  const finished=outcomes.has(value);
  btn.disabled=!open||saving||finished||(!!applyPanel&&!selectedMode);
  btn.textContent=finished?(language==='en'?english.completed:'접수 완료'):
    language==='en'?(doesPledge?english.submitPledge:english.submitVolunteer):
    (doesPledge?'연탄 후원 신청 접수':'봉사 참여 신청 접수');
 }
 function renderStatus(){
  if(!availability)return;
  if(hadStatusError){availability.textContent=translate('unavailable');return}
  if(!knownStatus){availability.textContent=translate('loading');return}
  if(!knownStatus.ok){availability.textContent=translate('stopped');return}
  if(!open){availability.textContent=translate('closed');return}
  const data=knownStatus;
  availability.textContent=formatted(translate('open'),{applied:fmt(data.applied_count),capacity:fmt(data.capacity)})+
   (Number(data.waitlist_count)>0?formatted(translate('waitlist'),{count:fmt(data.waitlist_count)}):'');
 }
 function renderMessage(){
  message.textContent='';message.dataset.state='';
  if(saving){message.textContent=translate('saving');return}
  if(lastError){message.dataset.state='error';message.textContent=translate(lastError);return}
  const lastOutcome=outcomes.get(mode.value);
  if(lastOutcome){
   message.dataset.state='success';
   const label=lastOutcome.mode==='pledge'?'pledgeSuccess':
    lastOutcome.participationStatus==='waitlist'?'waitlistSuccess':'volunteerSuccess';
   message.textContent=translate(label)+(lastOutcome.mode!=='volunteer'?translate('deposit'):'')+
    translate('receipt')+lastOutcome.receiptId.slice(0,8);
  }
 }
 function setLanguage(next,{updateUrl=true}={}){
  language=next==='en'?'en':'ko';
  document.documentElement.lang=language;
  translatable.forEach(node=>{
   const key=node.dataset.vI18n;
   node.textContent=language==='en'?(english[key]??originals.get(node)):originals.get(node);
  });
  placeholders.forEach(node=>{node.placeholder=language==='en'?(english[node.dataset.vPlaceholder]??originalPlaceholders.get(node)):originalPlaceholders.get(node)});
  arias.forEach(node=>{node.setAttribute('aria-label',language==='en'?(english[node.dataset.vAria]??originalArias.get(node)):originalArias.get(node))});
  for(const item of languageButtons){const active=item.dataset.vLang===language;item.setAttribute('aria-pressed',active?'true':'false');}
  document.title=language==='en'?'12th Love Briquette Delivery | EKODI Volunteer':originalTitle;
  if(updateUrl){
   try{const url=new URL(location.href);if(language==='en')url.searchParams.set('lang','en');else url.searchParams.delete('lang');history.replaceState(history.state,'',url.toString())}catch{}
  }
  languageLinks(language==='en');
  sync();renderStatus();renderMessage();
 }
 languageButtons.forEach(button=>button.addEventListener('click',()=>setLanguage(button.dataset.vLang)));
 // One privacy-protected form is shared; the two buttons reveal only their own fields.
 // No form is submitted when a mode button is clicked.
 function selectMode(target,{updateUrl=true,scroll=false}={}){
  if(saving||!['info','volunteer','pledge'].includes(target))return;
  if(target!==(selectedMode||'info'))lastError='';
  if(target!=='info')mode.value=target;
  selectedMode=target==='info'?null:target;
  if(updateUrl){
   try{
    const url=new URL(location.href);
    if(target==='info')url.searchParams.delete('apply');else url.searchParams.set('apply',target);
    if(url.hash==='#volunteer-form'||url.hash==='#activity-info')url.hash='';
    history.replaceState(history.state,'',url.toString());
   }catch{}
  }
  sync();renderMessage();
  if(scroll&&target!=='info')form.scrollIntoView?.({block:'start',behavior:'smooth'});
 }
 modeLinks.forEach(link=>link.addEventListener('click',event=>{event?.preventDefault();selectMode(link.dataset.vApplyMode);}));
 mode.addEventListener('change',()=>{
  // A hidden mode field is server submitted, and can only be modified through these two links.
  if(mode.value==='pledge'||mode.value==='volunteer')selectMode(mode.value,{updateUrl:false});
 });
 bricks.addEventListener('input',sync);
 const requestUrl=new URL(location.href);
 const initialMode=requestUrl.searchParams.get('apply');
 const directFormLink=requestUrl.hash==='#volunteer-form';
 setLanguage(language,{updateUrl:false});
 if(initialMode==='volunteer'||initialMode==='pledge'){
  selectMode(initialMode,{updateUrl:false,scroll:directFormLink});
 }else if(directFormLink){
  selectMode('volunteer',{updateUrl:false,scroll:true});
 }
 fetch(api+'campaigns/'+encodeURIComponent(slug)+'/status',{cache:'no-store',headers:{accept:'application/json'}})
  .then(getJson).then(data=>{knownStatus=data;open=data.ok===true&&data.registration_open===true;hadStatusError=false;renderStatus();sync();})
  .catch(()=>{open=false;hadStatusError=true;renderStatus();sync();});
 form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(!open||saving||outcomes.has(mode.value)||!selectedMode)return;
   lastError='';renderMessage();
   if(!form.reportValidity())return;
   const raw=new FormData(form),purpose=String(raw.get('mode')||'volunteer');
   const payload={name:String(raw.get('name')||'').trim(),phone:String(raw.get('phone')||'').trim(),affiliation:String(raw.get('affiliation')||'').trim(),
     mode:purpose,partySize:purpose==='pledge'?0:Number(raw.get('partySize')||0),bricks:purpose==='volunteer'?0:Number(raw.get('bricks')||0),
     note:String(raw.get('note')||'').trim(),privacyConsent:raw.get('privacyConsent')==='on',photoConsent:raw.get('photoConsent')==='on',website:String(raw.get('website')||'')};
   saving=true;sync();renderMessage();
   try{
     const response=await fetch(api+'campaigns/'+encodeURIComponent(slug)+'/apply',{method:'POST',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify(payload),credentials:'same-origin'});
     const data=await getJson(response);
     if(!response.ok||!data.ok||!data.receiptId){
       const allowed=['invalid_application','application_closed','contact_conflict','application_unavailable','persistence_unverified'];
       lastError=allowed.includes(data.error)?data.error:'genericError';
     }else{
       outcomes.set(purpose,{mode:purpose,receiptId:String(data.receiptId),participationStatus:String(data.participationStatus||'')});
       message.focus?.();
       try{const bus=new BroadcastChannel('ekodi-volunteer-application');bus.postMessage({campaign:slug,at:Date.now()});bus.close()}catch{}
     }
   }catch{lastError='genericError'}
   finally{saving=false;sync();renderMessage()}
 });
}

const admin=document.querySelector('[data-volunteer-admin]');
if(admin){
 const adminEnglish=isEnglish();
 const translations={"후원 원장 확인 전입니다.":"Donation ledger not yet verified.","후원 원장의 중복 또는 상태 오류로 집계를 보류합니다.":"Totals withheld because the pledge ledger contains duplicate or invalid records.","후원 원장의 금액 또는 입금 확인 정보가 유효하지 않아 집계를 보류합니다.":"Totals withheld because the pledge amount or payment confirmation is invalid.","후원 금액 범위 오류로 집계를 보류합니다.":"Totals withheld because the pledge amounts exceed the supported range.","현재 행사 후원 원장 기준 · 취소 약정 및 미입금 금액은 입금 확인 후원금에 포함하지 않습니다.":"Based on this event's pledge ledger. Cancelled and unpaid pledges are excluded from confirmed donations.","기타 수입":"Other income","이월·지원금":"Opening funds / support","연탄 구입":"Briquettes","난방유":"Heating oil","운송비":"Transport","물품비":"Supplies","기타 지출":"Other expenses","취소됨":"Cancelled","수정":"Edit","취소":"Cancel","거래를 취소하시겠습니까? 이력은 보존됩니다.":"Cancel this transaction? Its history will be preserved.","등록된 수입·지출 내역이 없습니다.":"No income or expense entries.","미확인":"Unverified","저장 및 서버 재집계 완료":"Saved and recalculated by the server.","회계 원장을 확인할 수 없습니다. 저장 결과 확인 후 다시 시도해 주세요.":"Could not verify the ledger. Check whether the save succeeded before retrying.","행사 전체 정산":"Event settlement","금액":"Amount (KRW)","예상 수입":"Planned income","예상 지출":"Planned expenses","입금 확인 후원금":"Confirmed donations","미입금 약정(수입 제외)":"Unpaid pledges (excluded from income)","총수입":"Total income","총지출":"Total expenses","잔액":"Balance","선택 기간 수기 거래":"Manual transactions in selected period","분류":"Category","내용":"Description","증빙":"Evidence","상태":"Status","유효":"Active","관리자 로그인이 필요합니다.":"Administrator sign-in required.","이 활동의 관리자 권한이 없습니다.":"You do not have permission to manage this activity.","관리자 정보를 확인할 수 없습니다.":"Could not verify administrator information.","신청 완료":"Applied","참여 확정":"Confirmed","참여 완료":"Attended","대기":"Waitlisted","불참":"No-show","입금 대기":"Awaiting payment","봉사 신청자와 후원 현황을 확인하고 있습니다.":"Checking volunteer applications and donation pledges.","등록된 봉사 신청자가 없습니다.":"No volunteer applications.","입금 확인":"Confirm payment","실제 입금 사실을 대조해 확인하셨습니까?":"Have you verified the actual bank deposit?","등록된 연탄 후원 약정이 없습니다.":"No briquette donation pledges.","봉사 신청자 ":"Volunteer applications: ","건 · 후원 약정 ":" records · Donation pledges: ","건":" records","명":" people","장":" briquettes","원":" KRW"};
 const translateAdmin=value=>adminEnglish?(translations[value]??value):value;
 const initialNotice=admin.querySelector('[data-finance-notice]');
 if(adminEnglish){
  if(initialNotice)initialNotice.textContent='The event ledger is not connected yet. Confirmed pledges are administrator-verified donations, not total income or bank balances. Registration and settlement are disabled until the ledger is verified.';
  const budgetStatus=admin.querySelector('[data-budget-status]');if(budgetStatus)budgetStatus.textContent=translateAdmin('후원 원장 확인 전입니다.');
  const status=admin.querySelector('[data-admin-status]');if(status)status.textContent='Checking administrator authentication.';
 }
 const status=admin.querySelector('[data-admin-status]');
 const login=admin.querySelector('[data-admin-login]');
 const wrap=admin.querySelector('[data-admin-table]');
 const applicantRows=admin.querySelector('[data-volunteer-rows]');
 const pledgeRows=admin.querySelector('[data-pledge-rows]');
 const campaign='2026-coal-delivery';
 const count=admin.querySelector('[data-volunteer-count]');
 const peopleCount=admin.querySelector('[data-people-count]');
 const pledgeCount=admin.querySelector('[data-pledge-count]');
 const applicantLabel=admin.querySelector('[data-volunteer-subcount]');
 const pledgeLabel=admin.querySelector('[data-pledge-subcount]');
 const tabs=[...(admin.querySelectorAll?.('[data-admin-tab]')||[])],panes=[...(admin.querySelectorAll?.('[data-admin-pane]')||[])];
 const budgetConfirmed=admin.querySelector('[data-budget-confirmed]'),budgetPending=admin.querySelector('[data-budget-pending]'),budgetStatus=admin.querySelector('[data-budget-status]');
 function selectAdminTab(key,focus=false){
  if(!tabs.some(tab=>tab.dataset.adminTab===key))return;
  for(const tab of tabs){const selected=tab.dataset.adminTab===key;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;if(selected&&focus)tab.focus?.();}
  for(const pane of panes)pane.hidden=pane.dataset.adminPane!==key;
 }
 for(const [i,tab] of tabs.entries()){
  tab.addEventListener('click',()=>selectAdminTab(tab.dataset.adminTab));
  tab.addEventListener('keydown',event=>{
   const index=event.key==='ArrowRight'?(i+1)%tabs.length:event.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:-1;
   if(index>=0){event.preventDefault();selectAdminTab(tabs[index].dataset.adminTab,true);}
  });
 }
 function clearBudget(){
  if(budgetConfirmed)budgetConfirmed.textContent='—';
  if(budgetPending)budgetPending.textContent='—';
  if(budgetStatus)budgetStatus.textContent=translateAdmin("후원 원장 확인 전입니다.");
 }
 function renderBudget(pledges){
  if(!budgetConfirmed||!budgetPending||!budgetStatus)return;
  clearBudget();
  const seen=new Set();let confirmed=0,pending=0;
  for(const p of pledges){
   if(!p||!['confirmed','pending','cancelled'].includes(p.status)||typeof p.id!=='string'||!p.id||seen.has(p.id)){budgetStatus.textContent=translateAdmin("후원 원장의 중복 또는 상태 오류로 집계를 보류합니다.");return;}
   seen.add(p.id);
   if(p.status==='cancelled')continue;
   const amount=Number(p.amount_krw);
   if(!Number.isSafeInteger(amount)||amount<1||(p.status==='confirmed'&&!Number.isFinite(Date.parse(p.confirmed_at||'')))){budgetStatus.textContent=translateAdmin("후원 원장의 금액 또는 입금 확인 정보가 유효하지 않아 집계를 보류합니다.");return;}
   if(p.status==='confirmed')confirmed+=amount;else pending+=amount;
   if(!Number.isSafeInteger(confirmed)||!Number.isSafeInteger(pending)){budgetStatus.textContent=translateAdmin("후원 금액 범위 오류로 집계를 보류합니다.");return;}
  }
  budgetConfirmed.textContent=fmt(confirmed)+translateAdmin("원");
  budgetPending.textContent=fmt(pending)+translateAdmin("원");
  budgetStatus.textContent=translateAdmin("현재 행사 후원 원장 기준 · 취소 약정 및 미입금 금액은 입금 확인 후원금에 포함하지 않습니다.");
 }
 const controls=admin.querySelector('[data-finance-controls]'),financeForm=admin.querySelector('[data-finance-form]'),planForm=admin.querySelector('[data-finance-plan]');
 const financeNotice=admin.querySelector('[data-finance-notice]'),financeMessage=admin.querySelector('[data-finance-message]');
 let ledger=null,editing=null,requestId=null,busy=false;
 const incomeCategories=new Set(['other_income','opening_funds']);
 const categoryNames={other_income:translateAdmin("기타 수입"),opening_funds:translateAdmin("이월·지원금"),briquettes:translateAdmin("연탄 구입"),heating_oil:translateAdmin("난방유"),transport:translateAdmin("운송비"),supplies:translateAdmin("물품비"),other_expense:translateAdmin("기타 지출")};
 function filteredEntries(){const from=admin.querySelector('[data-finance-from]')?.value||'',to=admin.querySelector('[data-finance-to]')?.value||'';return (ledger?.entries||[]).filter(e=>(!from||e.date>=from)&&(!to||e.date<=to));}
 function resetEntry(){editing=null;requestId=null;financeForm?.reset();if(financeForm)financeForm.elements.date.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());}
 function renderEntries(){
  const target=admin.querySelector('[data-finance-rows]');if(!target)return;target.replaceChildren();
  for(const e of filteredEntries()){
   const tr=document.createElement('tr');
   cell(tr,e.date);cell(tr,categoryNames[e.category]||e.category);cell(tr,e.description);cell(tr,fmt(e.amount)+translateAdmin("원"));cell(tr,e.evidence||'—');
   const td=document.createElement('td');
   if(e.cancelled)td.textContent=translateAdmin("취소됨");else{
    const edit=document.createElement('button');edit.type='button';edit.className='outline';edit.textContent=translateAdmin("수정");
    edit.addEventListener('click',()=>{editing=e;requestId=null;for(const k of ['date','category','amount','description','evidence'])financeForm.elements[k].value=e[k]??'';financeForm.scrollIntoView?.({block:'nearest'});});
    const cancel=document.createElement('button');cancel.type='button';cancel.className='outline';cancel.textContent=translateAdmin("취소");
    cancel.addEventListener('click',()=>{if(window.confirm(translateAdmin("거래를 취소하시겠습니까? 이력은 보존됩니다.")))financeCommand('cancel',{id:e.id,revision:e.revision});});
    td.append(edit,cancel);
   }tr.append(td);target.append(tr);
  }
  if(!target.children.length)empty(target,translateAdmin("등록된 수입·지출 내역이 없습니다."),6);
 }
 function clearFinance(){ledger=null;if(controls)controls.hidden=true;for(const k of ['income','expense','balance']){const n=admin.querySelector('[data-finance-'+k+']');if(n)n.textContent=translateAdmin("미확인");}if(financeNotice)financeNotice.hidden=false;}
 function renderFinance(d){if(!d.configured){clearFinance();return;}ledger=d;
  for(const k of ['income','expense','balance'])admin.querySelector('[data-finance-'+k+']').textContent=fmt(d[k])+translateAdmin("원");
  if(budgetConfirmed)budgetConfirmed.textContent=fmt(d.confirmed)+translateAdmin("원");if(budgetPending)budgetPending.textContent=fmt(d.pending)+translateAdmin("원");
  planForm.elements.income.value=d.plannedIncome;planForm.elements.expense.value=d.plannedExpense;
  financeNotice.hidden=true;controls.hidden=false;renderEntries();
 }
 async function financeCommand(action,payload={}){
  if(!controls||busy)return;busy=true;for(const b of controls.querySelectorAll('button'))b.disabled=true;
  try{const d=await call('finance',action,{payload});renderFinance(d);if(action!=='list'&&d.configured){financeMessage.textContent=translateAdmin("저장 및 서버 재집계 완료");if(action!=='plan')resetEntry();}}
  catch(e){clearFinance();if(financeNotice)financeNotice.textContent=translateAdmin("회계 원장을 확인할 수 없습니다. 저장 결과 확인 후 다시 시도해 주세요.");status.textContent=e.message;}
  finally{busy=false;for(const b of controls.querySelectorAll('button'))b.disabled=false;}
 }
 if(controls){
  resetEntry();
  financeForm.addEventListener('submit',event=>{event.preventDefault();const f=financeForm.elements;const category=f.category.value;
   const payload={date:f.date.value,category,type:incomeCategories.has(category)?'income':'expense',amount:Number(f.amount.value),description:f.description.value,evidence:f.evidence.value};
   if(editing){payload.id=editing.id;payload.revision=editing.revision;financeCommand('edit',payload);}
   else{requestId=requestId||crypto.randomUUID();payload.requestId=requestId;financeCommand('add',payload);}
  });
  planForm.addEventListener('submit',event=>{event.preventDefault();financeCommand('plan',{income:Number(planForm.elements.income.value),expense:Number(planForm.elements.expense.value)});});
  admin.querySelector('[data-finance-reset]').addEventListener('click',resetEntry);
  for(const k of ['from','to'])admin.querySelector('[data-finance-'+k+']').addEventListener('change',renderEntries);
  admin.querySelector('[data-finance-export]').addEventListener('click',()=>{
   if(!ledger)return;
   const safe=v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
   const rows=[[translateAdmin("행사 전체 정산"),translateAdmin("금액")],[translateAdmin("예상 수입"),ledger.plannedIncome],[translateAdmin("예상 지출"),ledger.plannedExpense],[translateAdmin("입금 확인 후원금"),ledger.confirmed],[translateAdmin("미입금 약정(수입 제외)"),ledger.pending],[translateAdmin("총수입"),ledger.income],[translateAdmin("총지출"),ledger.expense],[translateAdmin("잔액"),ledger.balance],[],[translateAdmin("선택 기간 수기 거래"),translateAdmin("분류"),translateAdmin("내용"),translateAdmin("금액"),translateAdmin("증빙"),translateAdmin("상태")],...filteredEntries().map(e=>[e.date,categoryNames[e.category],e.description,e.amount,e.evidence,e.cancelled?translateAdmin("취소"):translateAdmin("유효")])];
   const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='2026-coal-delivery-settlement.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
 }
 const accessToken=()=>{
  const fromMission=window.EKODIMissionAuth?.getToken?.()||window.EKODI_MY_AUTH?.getAccessToken?.()||'';
  if(fromMission)return fromMission;
  try{
   for(const store of [sessionStorage,localStorage]){
    const direct=store.getItem('ekodi-auth-token');if(direct)return direct;
    const current=store.getItem('sb-renzehysxirjilvdxacv-auth-token');
    if(current){const token=JSON.parse(current)?.access_token;if(token)return token}
   }
  }catch{}
  return '';
 };
 async function call(endpoint,action,extra={}){
  const token=accessToken();
  if(!token)throw Object.assign(new Error(translateAdmin("관리자 로그인이 필요합니다.")),{code:'login_required'});
  const response=await fetch(api+'admin/'+endpoint,{
   method:'POST',
   headers:{'content-type':'application/json','authorization':'Bearer '+token},
   body:JSON.stringify({action,campaign,...extra}),
   cache:'no-store',
   credentials:'same-origin'
  });
  const data=await getJson(response);
  if(!response.ok||!data.ok){
   const code=response.status===401?'login_required':response.status===403?'forbidden':'unavailable';
   const msg=code==='login_required'?translateAdmin("관리자 로그인이 필요합니다."):
    code==='forbidden'?translateAdmin("이 활동의 관리자 권한이 없습니다."):translateAdmin("관리자 정보를 확인할 수 없습니다.");
   throw Object.assign(new Error(msg),{code});
  }
  return data;
 }
 const cell=(tr,value)=>{
  const td=document.createElement('td');
  td.textContent=String(value??'—');
  tr.append(td);
 };
 const empty=(target,message,colspan)=>{
  const row=document.createElement('tr'),td=document.createElement('td');
  td.colSpan=colspan;td.textContent=message;row.append(td);target.append(row);
 };
 const shortDate=value=>{
  const d=Date.parse(value||'');
  if(!Number.isFinite(d))return '—';
  return new Intl.DateTimeFormat(adminEnglish?'en-GB':'ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
 };
 const statusLabel=value=>({
  applied:translateAdmin("신청 완료"),confirmed:translateAdmin("참여 확정"),attended:translateAdmin("참여 완료"),waitlist:translateAdmin("대기"),cancelled:translateAdmin("취소"),
  no_show:translateAdmin("불참"),pending:translateAdmin("입금 대기")
 })[String(value||'')]||String(value||'—');
 let refreshing=false;
 const refresh=async()=>{
  if(refreshing)return;
  refreshing=true;
  wrap.hidden=true;login.hidden=true;clearBudget();clearFinance();
  status.textContent=translateAdmin("봉사 신청자와 후원 현황을 확인하고 있습니다.");
  try{
   // Fetch the canonical Activity/Person registration ledger and the independent pledge ledger.
   // Both RPCs validate the same tenant-local operator role on the server.
   const [registration,donation]=await Promise.all([
    call('registrations','list'),
    call('pledges','list')
   ]);
   const applicants=Array.isArray(registration.participants)?registration.participants:[];
   const pledges=Array.isArray(donation.pledges)?donation.pledges:[];
   if(Array.isArray(donation.pledges))renderBudget(pledges);
   applicantRows.replaceChildren();pledgeRows.replaceChildren();
   for(const a of applicants){
    const tr=document.createElement('tr');
    cell(tr,a.name||'—');
    cell(tr,a.phone||'—');
    cell(tr,fmt(a.party_size||0)+translateAdmin("명"));
    cell(tr,statusLabel(a.status));
    cell(tr,shortDate(a.submitted_at));
    applicantRows.append(tr);
   }
   if(!applicants.length)empty(applicantRows,translateAdmin("등록된 봉사 신청자가 없습니다."),5);
   for(const p of pledges){
    const tr=document.createElement('tr');
    cell(tr,p.name||'—');
    cell(tr,fmt(p.bricks)+translateAdmin("장"));
    cell(tr,fmt(p.amount_krw)+translateAdmin("원"));
    cell(tr,p.status==='confirmed'?(adminEnglish?'Payment confirmed':'입금 확인'):statusLabel(p.status));
    const td=document.createElement('td');
    if(p.status==='pending'){
     const button=document.createElement('button');
     button.type='button';button.className='outline';button.textContent=translateAdmin("입금 확인");
     button.addEventListener('click',async()=>{
      if(!window.confirm(translateAdmin("실제 입금 사실을 대조해 확인하셨습니까?")))return;
      button.disabled=true;
      try{await call('pledges','confirm',{pledgeId:p.id});await refresh()}
      catch(error){status.textContent=error.message;button.disabled=false}
     });
     td.append(button);
    }else td.textContent='—';
    tr.append(td);pledgeRows.append(tr);
   }
   if(!pledges.length)empty(pledgeRows,translateAdmin("등록된 연탄 후원 약정이 없습니다."),5);
   const active=applicants.filter(a=>!['cancelled','no_show'].includes(a.status));
   count.textContent=fmt(active.length);
   peopleCount.textContent=fmt(active.reduce((n,a)=>n+(Number(a.party_size)||0),0));
   pledgeCount.textContent=fmt(pledges.length);
   applicantLabel.textContent=fmt(applicants.length)+translateAdmin("건");
   pledgeLabel.textContent=fmt(pledges.length)+translateAdmin("건");
   status.textContent=translateAdmin("봉사 신청자 ")+fmt(applicants.length)+translateAdmin("건 · 후원 약정 ")+fmt(pledges.length)+translateAdmin("건");
   login.hidden=true;wrap.hidden=false;
   if(controls)await financeCommand('list');
  }catch(error){
   wrap.hidden=true;
   login.hidden=!(error.code==='login_required');
   status.textContent=error.message||translateAdmin("관리자 정보를 확인할 수 없습니다.");
  }finally{refreshing=false}
 };
 admin.querySelector('[data-admin-refresh]').addEventListener('click',refresh);
 window.addEventListener('focus',()=>{if(wrap.hidden)refresh()},{passive:true});
 refresh();
}
})();