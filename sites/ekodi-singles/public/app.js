(() => {
'use strict';
const $=id=>document.getElementById(id);
const page=document.body.dataset.page||'';
const labels={'':'처음','/my':'내 프로필','/events':'공개 행사','/groups':'우리 모임','/discover':'동행 찾기','/messages':'메시지','/subscribe':'동행 안내·가입','/admin':'결제관리'};
const state={client:null,session:null,status:null,member:null,subscription:{active:false},pricing:null,paidModel:false,paid:false};
const loginUrl=()=>{const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site','singles');u.searchParams.set('select_account','1');u.searchParams.set('return_to','https://ekodi.kr/singles'+page+location.search);return u.toString()};
const text=(tag,body,css='')=>{const n=document.createElement(tag);n.textContent=String(body??'');if(css)n.className=css;return n};
const button=(label,handler,css='outline')=>{const n=document.createElement('button');n.type='button';n.textContent=label;n.className=css;n.addEventListener('click',handler);return n};
const holder=()=>{const h=$('memberContent');h.replaceChildren();h.hidden=false;$('publicPanel').hidden=true;return h};
const paragraph=(h,value)=>h.append(text('p',value,'muted'));
const notice=(h,value)=>h.append(text('p',value,'notice'));
function showGuest(){
 $('sectionTitle').textContent=labels[page]||'처음';
 $('serviceStage').textContent='공개 운영 · 로그인 후 이용';
 document.querySelectorAll('[data-guest-nav]').forEach(link=>{link.href=loginUrl();link.hidden=false});
 $('contentDescription').textContent=page===''?'서로를 존중하며 천천히 알아가는 동행입니다.':['/events','/groups'].includes(page)?'일정은 누구나 볼 수 있습니다. 자세한 안내와 참가 신청은 로그인 후 이용해 주세요.':'로그인하면 이용할 수 있는 화면입니다.';
 if(page!==''){
   const h=$('publicPanel');if(!h.querySelector('[data-donghaeng-login]')){const c=button('로그인',()=>location.assign(loginUrl()),'primary');c.dataset.donghaengLogin='1';h.append(c);}
 }
 if(page==='/events'||page==='/groups')showPublicEvents(page==='/groups'?'group':'event').catch(()=>{});
}
// 로그인 전 공개 목록: 제목·날짜·지역·참가비·대상 나이만 보여 준다.
async function showPublicEvents(kind){
 const list=$('publicList');if(!list||list.dataset.loaded)return;list.dataset.loaded='1';
 let items;
 try{const r=await fetch('/singles/api/public/events',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000)});if(!r.ok)throw Error('events_unavailable');items=((await r.json()).events||[]).filter(e=>e.kind===kind)}
 catch{delete list.dataset.loaded;list.textContent='일정을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.';list.hidden=false;return}
 list.replaceChildren();list.hidden=false;
 if(!items.length){list.textContent=kind==='group'?'곧 첫 모임을 엽니다.':'곧 새 행사를 엽니다.';return}
 list.className='program';
 const grid=text('div','','program-grid');
 for(const e of items){
  const card=text('article','','program-card public-event-card');card.append(dateBadge(e.starts_at));
  const body=text('div','','program-body'),meta=text('p','','program-meta');
  meta.append(text('span',e.region||'지역 미정','pill'),text('span',Number(e.min_age??19)>=19?'만 19세 이상':'전 연령','pill'));
  body.append(meta,text('h4',e.title),text('p',whenText(e),'program-when'),text('p',e.fee_krw>0?'참가비 '+money(e.fee_krw):'참가비 없음','program-seats'));
  card.append(body);grid.append(card);
 }
 list.append(grid);
}
async function sessionToken(){
 if(!state.client)throw Error('service_not_configured');
 const {data}=await state.client.auth.getSession();
 if(!data?.session?.access_token)throw Error('login_required');
 return data.session.access_token;
}
// Self-hosted, version-pinned EKODI identity client (npm @supabase/supabase-js@2.117.3,
// dist/umd/supabase.js). The integrity hash must change together with the file.
const SUPABASE_JS=Object.freeze({src:'/singles/vendor/supabase-js-2.117.3.umd.js',integrity:'sha384-BWcjm9OdFth9TbhCxZPdm+gAOUMAzQy9nmTs12ioXdCcbVnJaPMn+fMUoQCLt60R'});
async function api(path,options={}){
 const access=await sessionToken();
 const method=options.method||'GET';
 const response=await fetch('/singles/api'+path,{
  method,headers:{authorization:'Bearer '+access,...(method==='GET'?{}:{'content-type':'application/json'})},
  ...(options.body?{body:JSON.stringify(options.body)}:{}),cache:'no-store',credentials:'omit'
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const e=new Error(data.error||'server_unavailable');e.status=response.status;if(data.fee_krw)e.fee_krw=data.fee_krw;throw e}
 return data;
}
function paywall(h,action){
 const box=text('section','','paywall');box.append(text('h3','동행 기본 구독'));
 paragraph(box,action+'에는 유효한 기본 구독이 필요합니다. 호감 수락·거절, 메시지 열람, 차단·신고는 무료입니다.');
 box.append(button('계좌이체 구독 안내',()=>location.assign('/singles/subscribe'),'primary'));h.append(box);
}
function errorText(error){
 if(error?.message==='contact_required')return '연락처(휴대폰 번호 또는 이메일)를 4자 이상 입력해 주세요.';
 if(error?.message==='membership_required')return '먼저 "내 정보"에서 참여 동의를 저장해 주세요.';
 if(error?.message==='invalid_event_fee')return '참가비는 0원(무료) 또는 1,000원~1,000,000원으로 입력해 주세요.';
 if(error?.message==='fee_locked_after_registration')return '신청자가 있어 참가비를 바꿀 수 없습니다.';
 if(error?.message==='event_full')return '정원이 찼습니다.';
 if(error?.message==='adult_verification_required')return '참가비가 있는 만 19세 이상 행사·모임은 성인 본인인증을 마친 뒤 신청할 수 있습니다. 본인인증 화면(/singles/verify)에서 인증해 주세요.';
 if(error?.message==='membership_consent_required')return '먼저 "내 정보"에서 참여 동의(만 19세 이상 확인 포함)를 저장해 주세요.';
 if(error?.message==='invalid_min_age')return '대상 나이는 "전 연령" 또는 "만 19세 이상" 중에서 골라 주세요.';
 if(error?.message==='event_not_available')return '지금은 신청할 수 없는 행사입니다.';
 if(error?.message==='rsvp_not_found')return '취소할 신청이 없습니다.';
 if(error?.message==='owner_capability_required')return '소유자(설정 권한) 계정만 할 수 있습니다.';
 if(error?.message==='refund_trace_required')return '은행 앱에서 송금한 뒤 송금 거래번호(4~100자)를 입력해 주세요.';
 if(error?.message==='refund_trace_duplicate')return '이미 다른 환불에 쓰인 송금 거래번호입니다.';
 if(error?.message==='invoice_not_refundable')return '환불 대상이 아닌 청구서입니다.';
 if(error?.message==='invoice_already_refunded')return '이미 다른 거래번호로 환불 완료된 청구서입니다.';
 if(error?.message==='operator_self_refund_forbidden')return '자신의 청구서는 직접 환불 처리할 수 없습니다. 다른 운영자가 처리해야 합니다.';
 if(error?.message==='paid_membership_required')return '유료회원(구독 중)만 이용할 수 있습니다. 동행 안내·가입에서 기간제 구독권을 구매해 주세요.';
 if(error?.message==='invoice_not_payable')return '이미 결제됐거나 기한이 지난 청구서입니다.';
 if(error?.message==='invoice_not_found')return '청구서를 찾을 수 없습니다.';
 if(error?.message==='bank_payment_not_configured')return '입금 계좌 설정이 아직 완료되지 않았습니다.';
 if(error?.message==='passes_discontinued')return '기간권은 구독권으로 바뀌었습니다.';
 if(error?.message==='already_connected')return '이미 메시지를 주고받을 수 있게 연결된 회원입니다.';
 if(error?.message==='contact_already_shared')return '이미 연락처 교환이 수락된 회원입니다.';
 if(error?.message==='contact_exchange_not_completed')return '두 회원의 결제가 모두 확인되기 전에는 연락처를 공유할 수 없습니다.';
 if(error?.message==='contact_share_consent_required')return '연락처를 공유하려면 별도의 명시적 동의가 필요합니다.';
 if(error?.message==='invalid_contact')return '휴대전화번호 또는 이메일 주소만 입력해 주세요.';
 if(error?.message==='request_exists')return '같은 종류의 요청이 이미 대기 중입니다.';
 if(error?.message==='pilot_only')return '지금은 시범 운영 중이라 지정된 계정만 이용할 수 있습니다. 공개 개통 후 이용해 주세요.';
 if(error?.message==='join_order_already_open')return '이미 발급된 가입비 주문이 있습니다. 아래 입금·확인 내역을 확인해 주세요.';
 if(error?.message==='already_paid_member')return '이미 유료회원입니다.';
 if(error?.message==='verified_member_required')return '가입비 결제 전에 성인 본인확인이 필요합니다. 운영자 확인을 요청해 주세요.';
 if(error?.message==='faith_consent_required')return '신앙 항목은 신앙·신념 민감정보 처리에 별도로 동의한 뒤 입력할 수 있습니다.';
 if(error?.message==='invalid_region')return '지역은 목록에서 골라 주세요.';
 if(error?.message==='invalid_profile'||error?.message==='invalid_profile_details')return '별명(2~32자)과 각 항목의 글자 수를 확인해 주세요.';
 if(error?.status===402)return '행사 참가·메시지 발송·답장 또는 별도 컨설팅 이용에 필요한 구독을 확인해 주세요.';
 if(error?.status===403)return '권한이나 성인확인·상호동의 조건을 확인해 주세요.';
 if(error?.message==='singles_enrollment_not_launched'||error?.message==='singles_social_not_launched')return '동행 회원 서비스는 아직 개통 전이라 저장되지 않습니다. 성인 본인확인 연동과 개인정보 안내 확정 후 열립니다.';
 if(error?.status===503)return '현재 안전한 서비스 개통을 준비 중입니다.';
 return '요청을 완료하지 못했습니다. 다시 확인해 주세요.';
}
async function readSubscription(){
 try{const d=await api('/subscription');state.subscription={active:d.active===true,community_active:d.community_active===true,consulting_active:d.consulting_active===true,expires_at:d.expires_at||null};}
 catch{state.subscription={active:false}}
}
// 프로필 항목(서버 social.ts PROFILE_FIELDS·REGIONS와 같은 키). sensitive=신앙 항목: 민감정보 동의 회원만, 요금 점수 제외.
const REGIONS=['서울','부산','대구','인천','대전','울산','세종','경기','강원','충북','충남','전북','전남광주','경북','경남','제주','해외'];
const PROFILE_FIELDS=[
 {key:'real_name',label:'공식 이름(실명)',max:32,detail:true},
 {key:'broad_region',label:'지역(시·도)',options:REGIONS},
 {key:'gender',label:'성별',options:['남성','여성'],detail:true},
 {key:'age_band',label:'나이대',options:['20대 초반','20대 중반','20대 후반','30대 초반','30대 중반','30대 후반','40대 초반','40대 중반','40대 후반','50대 이상'],detail:true},
 {key:'occupation',label:'직업 분야',max:40,detail:true},
 {key:'education',label:'최종 학력',options:['고등학교','전문대학','대학교','대학원 이상'],detail:true},
 {key:'hobbies',label:'취미·관심사',max:120,detail:true},
 {key:'intro',label:'나를 소개하는 한마디',max:400,multi:true},
 {key:'looking_for',label:'바라는 동행',max:200,multi:true,detail:true},
 {key:'church',label:'출석 교회·교단',max:60,detail:true,sensitive:true},
 {key:'faith_life',label:'신앙생활 소개',max:200,multi:true,detail:true,sensitive:true},
 {key:'public_link',label:'공유할 프로필 HTTPS 링크',max:300,optional:true}
];
const LEGACY_PUBLIC=['broad_region','intro','public_link'];
function profileForm(h){
 const box=text('section','','member-card');box.append(text('h3','나의 동행 프로필'));
 paragraph(box,'항목마다 입력하고, 공개할지 직접 고르세요. 별명은 항상 공개되고, 나머지는 “공개”를 고른 항목만 다른 회원에게 보입니다. 프로필은 성인 본인확인과 별도 공개 동의 후에만 동행 찾기에 나옵니다.');
 const price=text('div','','notice price-notice');
 price.append(text('strong','요금 안내 · 기본 요금 + 입력·공개 할인'),text('p','요청·수락 요금은 종류별 기본 요금에서 프로필 입력·공개 정도에 따라 할인됩니다. 많이 입력하고 공개할수록 할인이 커지며, 입력·공개는 언제나 선택입니다. 신앙 정보 같은 민감정보는 할인 계산에 쓰지 않습니다. 현재 요금표는 동행 안내·가입에서 확인할 수 있습니다.'));
 box.append(price);
 const meter=text('p','','profile-meter');box.append(meter);
 const form=document.createElement('form');form.className='profile-fields';
 const nickLabel=text('label','별명 (항상 공개 · 필수)','field'),nickname=document.createElement('input');
 nickname.type='text';nickname.name='display_name';nickname.maxLength=32;nickname.required=true;nickname.autocomplete='off';nickname.placeholder='다른 회원에게 보일 이름';
 nickLabel.append(nickname);form.append(nickLabel);
 const controls={},shows={};let faithAllowed=false;const faithRows=[];
 const faithNote=text('p','신앙 항목은 회원 참여에서 신앙·신념 민감정보 처리에 별도로 동의한 뒤 입력할 수 있습니다.','muted');
 for(const f of PROFILE_FIELDS){
  const row=document.createElement('div');row.className='profile-row';
  const label=text('label',f.label+(f.optional?' (선택)':''),'field');let el;
  if(f.options){el=document.createElement('select');el.append(new Option('선택 안 함',''));for(const o of f.options)el.append(new Option(o,o))}
  else{el=document.createElement(f.multi?'textarea':'input');if(!f.multi)el.type='text';el.maxLength=f.max;el.placeholder=f.label}
  el.name=f.key;el.autocomplete='off';label.append(el);
  const showLabel=text('label','공개','show-toggle'),show=document.createElement('input');show.type='checkbox';show.name='show_'+f.key;showLabel.prepend(show);
  row.append(label,showLabel);form.append(row);controls[f.key]=el;shows[f.key]=show;
  if(f.sensitive)faithRows.push(row);
  el.addEventListener('input',updateMeter);el.addEventListener('change',updateMeter);show.addEventListener('change',updateMeter);
 }
 form.append(faithNote);
 const setFaith=on=>{faithAllowed=on;for(const r of faithRows)r.hidden=!on;faithNote.hidden=on};setFaith(false);
 function updateMeter(){
  const scored=PROFILE_FIELDS.filter(f=>!f.sensitive&&!f.optional);
  const filled=scored.filter(f=>controls[f.key].value.trim());
  const pub=filled.filter(f=>shows[f.key].checked);
  meter.textContent='입력 '+filled.length+'/'+scored.length+' · 공개 '+pub.length+'/'+scored.length+' — 입력·공개가 많을수록 할인이 커집니다.';
 }
 form.append(text('p','로그인은 계정 확인 수단입니다. 만 19세 이상 본인확인은 승인된 본인확인기관 연동이 완료된 뒤 별도로 진행합니다.','muted'));
 const discoverLabel=text('label','성인 본인확인 및 민감정보 동의 후 동행 찾기에 공개하고 싶습니다.','field'),discover=document.createElement('input');
 discover.type='checkbox';discover.name='discoverable';discoverLabel.prepend(discover);form.append(discoverLabel);
 form.append(text('p','공개를 체크하더라도 본인확인과 운영 검증 전에는 검색에 표시되지 않습니다.','muted'));
 const message=text('p','','status-text');form.append(button('프로필 저장',async()=>{
  const details={},visibility={};
  for(const f of PROFILE_FIELDS){
   if(f.sensitive&&!faithAllowed)continue;
   if(f.detail)details[f.key]=controls[f.key].value.trim();
   visibility[f.key]=shows[f.key].checked;
  }
  try{const result=await api('/profile',{method:'PUT',body:{display_name:nickname.value.trim(),broad_region:controls.broad_region.value,intro:controls.intro.value.trim(),
    public_link:controls.public_link.value.trim(),details,visibility,discoverable:discover.checked}});
   message.textContent=result.discoverable?'프로필이 저장되고 공개 설정이 적용됐습니다.':'프로필을 저장했습니다. 동행 찾기 공개는 본인확인 후 가능합니다.';
  }catch(e){message.textContent=errorText(e)}
 },'primary'));
 form.append(message);box.append(form);h.append(box);updateMeter();
 const suggested=state.session?.user?.user_metadata?.full_name||state.session?.user?.user_metadata?.name;
 if(typeof suggested==='string'&&suggested.trim())controls.real_name.value=suggested.trim().slice(0,32);
 api('/profile').then(d=>{
  setFaith(d.faith_fields_allowed===true);
  const p=d.profile;if(!p){updateMeter();return}
  nickname.value=p.display_name||'';
  for(const f of PROFILE_FIELDS){
   const v=f.detail?p.details?.[f.key]:p[f.key];if(typeof v==='string'&&(!f.options||f.options.includes(v)))controls[f.key].value=v;
   shows[f.key].checked=p.visibility?(p.visibility[f.key]===true):LEGACY_PUBLIC.includes(f.key);
  }
  discover.checked=p.discoverable===true;updateMeter();
 }).catch(()=>{});
}
function startConsent(h){
 const p=$('enrollmentPanel');p.hidden=false;p.querySelector('#loginButton').hidden=true;
 const form=$('consentForm');form.hidden=false;
 const panel=p.parentElement;panel.append(p);
 const status=$('accountStatus');status.textContent='EKODI로 로그인했습니다. 최초 가입 시 동의를 선택해 주세요.';
 const msg=$('enrollmentMessage');
 api('/me').then(d=>{
  const m=d.member||{};
  for(const [key,field] of [['adult','age_19_confirmed'],['base','base_consent'],['sensitive','religion_consent']])form.elements[key].checked=m[field]===true;
 }).catch(()=>{});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const payload={age_19_confirmed:form.elements.adult.checked,base_consent:form.elements.base.checked,
   religion_consent:form.elements.sensitive.checked,marriage_opt_in:false}; // 교제·만남 플랫폼 운영: 결혼 목적 연결 미제공
  try{const r=await api('/me',{method:'PUT',body:payload});state.member=r.member;msg.textContent='참여 의사가 저장되었습니다. 성인 인증 전에는 상대에게 노출되지 않습니다.';}
  catch(e){msg.textContent=errorText(e)}
 });
 $('withdrawButton').addEventListener('click',async()=>{
  if(!confirm('참여를 중단하고 동의를 철회하시겠습니까?'))return;
  try{await api('/withdraw',{method:'DELETE'});form.reset();msg.textContent='동의 철회가 처리되었습니다. 프로필은 검색되지 않습니다.'}
  catch(e){msg.textContent=errorText(e)}
 });
 // 유료회원 모델: 무료회원은 프로필을 입력·공개하지 않는다(서비스 안내만).
 if(state.paidModel&&!state.paid){showGuide(h);return}
 profileForm(h);
}
function appendList(h,items,onItem){
 if(!items.length){h.append(text('p','아직 해당 목록에 등록된 내용이 없습니다.','empty'));return}
 const grid=text('div','','card-grid');for(const item of items){const card=text('article','','mini-card');onItem(card,item);grid.append(card)}h.append(grid);
}
// 행사(한 번의 만남)·모임(정기 소그룹). 보기는 로그인한 누구나, 무료 행사는 참여 동의, 참가비 행사는 유료회원이 신청한다.
const localTime=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'}):''};
const RSVP_STATUS={requested:'신청 완료',approved:'참가 확정',pending_payment:'입금 대기'};
const REFUND_REASON={withdrawal:'구독권 청약철회',event_cancel:'행사 참가 취소',event_cancelled:'행사 취소',event_unavailable:'기한 뒤 입금'};
const EVENT_REFUND_RULE='참가비 환불: 행사 시작 24시간 전까지 취소하면 전액, 그 뒤 취소는 환불되지 않습니다. 운영자가 행사를 취소하면 전액 돌려드립니다.';
// 행사는 한국에서 열리므로 보는 기기의 시간대와 관계없이 한국 시간으로 보여 준다.
function dateBadge(iso){const d=new Date(Date.parse(iso)+9*3600000);const b=text('div','','date-badge');b.setAttribute('aria-hidden','true');
 b.append(text('span',(d.getUTCMonth()+1)+'월'),text('strong',String(d.getUTCDate())),text('small',['일','월','화','수','목','금','토'][d.getUTCDay()]+'요일'));return b}
function whenText(e){const d=new Date(e.starts_at);const t=d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'});return e.kind==='group'?(e.schedule_note||'정기 모임')+(Date.parse(e.starts_at)>Date.now()?' · 첫 모임 '+t:''):t}
async function showEvents(h,kind='event'){
 const box=text('section','','member-card program');box.append(text('h3',kind==='group'?'우리 모임':'공개 행사'));
 paragraph(box,kind==='group'?'말씀과 일상을 나누는 정기 소그룹입니다. 서로 천천히 알아가는 자리로, 특정 상대를 소개하거나 짝지어 주지 않습니다.':'함께 걷고 배우고 나누는 열린 만남입니다. 참가는 각자의 선택이며, 특정 상대를 소개하거나 짝지어 주지 않습니다.');
 box.append(text('p','참가비가 없는 행사·모임은 구독 없이 참여 동의만으로 신청할 수 있습니다. 참가비가 있는 행사·모임은 유료회원이 신청할 수 있고, 참가비가 있는 만 19세 이상 행사·모임은 성인 본인인증도 마쳐야 합니다.','muted'));
 h.append(box);
 let d;try{d=await api('/events')}catch(e){notice(box,errorText(e));return}
 const items=(d.events||[]).filter(e=>(e.kind||'event')===kind);
 if(!items.length){const empty=text('div','','program-empty');empty.append(text('strong',kind==='group'?'곧 첫 모임을 엽니다':'곧 새 행사를 엽니다'),text('p','열리면 이 화면에 가장 먼저 보입니다. 내 정보에서 참여 동의를 해 두시면 바로 신청할 수 있습니다.'));box.append(empty);return}
 const grid=text('div','','program-grid');
 for(const e of items){
  const card=text('article','','program-card');card.append(dateBadge(e.starts_at));
  const body=text('div','','program-body');
  const meta=text('p','','program-meta');meta.append(text('span',e.region||'지역 미정','pill'),text('span',Number(e.min_age??19)>=19?'만 19세 이상':'전 연령','pill'));if(e.fee_krw>0&&Number(e.min_age??19)>=19)meta.append(text('span','본인인증 필요','pill pill-verify'));if(e.my_status)meta.append(text('span',RSVP_STATUS[e.my_status]||e.my_status,'pill pill-on'));
  body.append(meta,text('h4',e.title),text('p',whenText(e),'program-when'));
  if(e.summary)body.append(text('p',e.summary,'program-summary'));
  if(e.fee_krw>0)body.append(text('p',EVENT_REFUND_RULE,'program-rule'));
  if(e.fee_krw>0&&Number(e.min_age??19)>=19)body.append(text('p','참가비가 있는 만 19세 이상 행사·모임이라 신청 전 성인 본인인증이 필요합니다.','program-rule'));
  const seats=e.capacity?e.taken+' / '+e.capacity+'명':'신청 '+e.taken+'명';
  body.append(text('p',(e.fee_krw>0?'참가비 '+money(e.fee_krw)+' · 계좌이체':'참가비 없음')+' · '+seats,'program-seats'));
  if(e.my_payment&&!e.my_payment.paid)body.append(text('p','입금 기한 '+localTime(e.my_payment.pay_due_at)+' · 결제고유번호 '+e.my_payment.order_reference+' · "구독·청구서" 화면의 입금 내역에서 입금 완료를 눌러 주세요.','program-pay'));
  if(e.capacity){const bar=text('div','','seat-bar');const fill=text('span','');fill.style.width=Math.min(100,Math.round(e.taken/e.capacity*100))+'%';bar.append(fill);bar.setAttribute('aria-hidden','true');body.append(bar)}
  const row=text('div','','action-row');const msg=text('p','','status-text');
  row.append(button('자세히',async()=>{
   try{const dd=await api('/events/'+encodeURIComponent(e.id));const more=text('div','','program-detail');more.append(text('p',dd.event?.description||'자세한 안내는 곧 올라옵니다.'));row.after(more)}catch(err){msg.textContent=errorText(err)}
  }));
  if(e.my_status){
   row.append(button('신청 취소',async()=>{
    const paid=e.my_payment?.paid,early=Date.parse(e.starts_at)-Date.now()>86400000;
    const ask=!e.my_payment?'참가 신청을 취소할까요?':!paid?'아직 입금 전입니다. 신청과 입금 주문을 취소할까요?':early?'취소하면 참가비 '+money(e.my_payment.fee_krw)+'을 입금하신 계좌로 전액 돌려드립니다. 취소할까요?':'행사 시작 24시간 이내라 참가비는 환불되지 않습니다. 그래도 취소할까요?';
    if(!confirm(ask))return;
    try{const r=await api('/events/'+e.id+'/rsvp',{method:'DELETE'});msg.textContent=r.refund_krw>0?'취소했습니다. '+money(r.refund_krw)+'을 3영업일 안에 돌려드립니다.':'신청을 취소했습니다.'}catch(err){msg.textContent=errorText(err)}}));
  }else if(!(e.capacity&&e.taken>=e.capacity)){
   row.append(button(kind==='group'?'모임 참여 신청':'참가 신청',async()=>{
    if(e.fee_krw!==0&&state.paidModel&&!state.paid){msg.textContent='참가비가 있는 행사·모임은 유료회원(구독 중)만 신청할 수 있습니다. "동행 안내·가입"에서 구독권을 확인해 주세요.';return}
    if(e.fee_krw!==0&&!state.paidModel&&!state.subscription.active){paywall(card,'행사 참가 신청');return}
    if(!confirm('"'+e.title+'"에 참가 신청할까요?'+(e.fee_krw>0?'\n\n참가비 '+money(e.fee_krw)+'은 신청 후 3일 안에(늦어도 행사 1시간 전까지) 계좌이체해 주세요. 기한 안에 입금이 확인되지 않으면 자동으로 취소됩니다.\n'+EVENT_REFUND_RULE:'')))return;
    try{const r=await api('/events/'+e.id+'/rsvp',{method:'POST',body:{}});
     if(r.status==='pending_payment'&&r.order){msg.textContent='자리를 잡아 두었습니다. '+[r.order.bank_name,r.order.account_number,r.order.account_holder].filter(Boolean).join(' ')+'로 '+money(r.order.amount_krw)+'을 '+localTime(r.pay_due_at)+'까지 입금한 뒤, "구독·청구서" 화면의 입금 내역에서 입금 완료를 눌러 주세요. (결제고유번호 '+r.order.reference+')'}
     else msg.textContent='참가 신청을 접수했습니다. 자세한 안내는 운영자가 따로 드립니다.'}catch(err){msg.textContent=errorText(err);if(err?.message==='membership_consent_required'){const a=text('a','참여 동의하러 가기','outline');a.href='/singles/my';msg.append(' ',a)}}
   },'primary'));
  }else if(e.capacity&&e.taken>=e.capacity)row.append(text('span','정원이 찼습니다','pill'));
  body.append(row,msg);card.append(body);grid.append(card);
 }
 box.append(grid);
}
async function showDiscover(h){
 notice(h,state.paidModel?'서로 공개를 선택하고 본인확인을 마친 유료회원(구독 중)만 표시합니다. 요청할 때는 결제하지 않고, 상대가 수락하면 두 분에게 청구서가 발행됩니다.':'서로 공개를 선택하고 본인확인을 완료한 회원만 표시합니다. 호감 수락·거절은 언제나 무료입니다.');
 try{const d=await api('/discover');appendList(h,d.profiles||[],(card,p)=>{
  card.append(text('span',p.broad_region||'지역 비공개','pill'));card.append(text('h3',p.display_name||'동행 회원'));paragraph(card,p.intro||'');
  const shown=PROFILE_FIELDS.filter(f=>f.detail&&typeof p.details?.[f.key]==='string'&&p.details[f.key]);
  if(shown.length){const dl=document.createElement('dl');dl.className='profile-facts';for(const f of shown)dl.append(text('dt',f.label),text('dd',p.details[f.key]));card.append(dl)}
  if(!state.paidModel&&typeof p.public_link==='string'&&p.public_link.startsWith('https://')){
   const link=text('a','회원이 공유한 명함·프로필 링크 (공식 인증 아님)','outline');
   link.href=p.public_link;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';card.append(link);
  }
  if(state.paidModel){
   const q=state.pricing?.quotes||{};
   for(const [kind,label] of [['message','메시지 교환 요청'],['contact','연락처 교환 요청']]){
    const fee=q[kind];
    card.append(button(label+(typeof fee==='number'?' · '+money(fee):''),async()=>{
     if(!confirm(label+'을 보낼까요? 지금은 결제하지 않고, 상대가 수락하면 '+money(fee||0)+' 청구서가 발행됩니다. 두 분 모두 결제하면 연결됩니다.'))return;
     try{const r=await api('/interests/'+p.id,{method:'POST',body:{kind}});notice(card,label+'을 보냈습니다. 상대가 수락하면 '+money(r.billing?.fee_krw||0)+' 청구서가 발행됩니다.')}
     catch(e){notice(card,errorText(e))}
    },kind==='contact'?'outline':'primary'));
   }
  }else card.append(button('호감 보내기',async()=>{
   try{await api('/interests/'+p.id,{method:'POST',body:{}});notice(card,'호감을 전했습니다. 상대가 동의하면 대화를 열 수 있습니다.')}
   catch(e){notice(card,errorText(e))}
  },'outline'));
  card.append(button('차단',async()=>{
   if(!confirm('이 회원을 차단하시겠습니까?'))return;
   try{await api('/blocks/'+p.id,{method:'POST',body:{}});notice(card,'차단했습니다. 다시 추천에 표시되지 않습니다.')}
   catch(e){notice(card,errorText(e))}
  }));
  card.append(button('신고',async()=>{
   const details=prompt('신고 사유를 적어 주세요(최대 500자)');if(!details?.trim())return;
   try{await api('/reports/'+p.id,{method:'POST',body:{category:'safety',details:details.slice(0,500)}});notice(card,'신고가 접수되었습니다.')}
   catch(e){notice(card,errorText(e))}
  }));
 })}catch(e){notice(h,errorText(e))}
}
const KIND_LABEL={message:'메시지 교환',contact:'연락처 교환'};
const REQ_STATUS={pending:'답변 대기',accepted:'수락',awaiting_payment:'수락 · 결제 대기',connected:'연결됨',lapsed:'결제 기한 경과로 취소',declined:'거절',expired:'14일 무응답 만료',withdrawn:'탈퇴로 종료'};
function messageThread(card,id){
 return async()=>{try{const d=await api('/messages/'+id);const list=text('div','','member-card');
  list.append(text('h3','서로 나눈 메시지'));
  for(const m of (d.messages||[]))list.append(text('p',m.body,'muted'));
  if(!(d.messages||[]).length)paragraph(list,'아직 주고받은 메시지가 없습니다.');
  card.append(list);
 }catch(e){notice(card,errorText(e))}};
}
async function showPaidMessages(h){
 notice(h,'요청을 수락하면 두 분 각자에게 자기 요금(기본 요금 + 입력·공개 할인)의 청구서가 발행됩니다. 두 분 모두 결제하면 연결되며, 7일 안에 결제가 끝나지 않으면 연결이 취소됩니다. 거절은 무료입니다. 연락처 교환이 성사되기 전에는 메시지 속 연락처가 자동으로 가려집니다.');
 let d;try{d=await api('/requests')}catch(e){notice(h,errorText(e));return}
 h.append(text('h3','받은·보낸 요청'));
 appendList(h,d.requests||[],(card,r)=>{
  card.append(text('span',KIND_LABEL[r.kind]||r.kind,'pill'));card.append(text('h3',r.display_name));
  paragraph(card,(r.incoming?'받은 요청':'보낸 요청')+' · '+(REQ_STATUS[r.status]||r.status)+(typeof r.my_fee_krw==='number'?' · 내 요금 '+money(r.my_fee_krw):''));
  if(r.status==='pending'&&r.incoming){
   card.append(button('수락 (청구서 '+money(r.my_fee_krw||0)+')',async()=>{
    if(!confirm(KIND_LABEL[r.kind]+' 요청을 수락할까요? 수락하면 '+money(r.my_fee_krw||0)+' 청구서가 발행되고, 두 분 모두 결제하면 연결됩니다.'))return;
    try{await api('/requests/'+r.id+'/respond',{method:'POST',body:{decision:'accepted'}});notice(card,'수락했습니다. "내 구독·청구서"에서 결제해 주세요.');}
    catch(e){notice(card,errorText(e))}
   },'primary'));
   card.append(button('정중히 거절',async()=>{
    try{await api('/requests/'+r.id+'/respond',{method:'POST',body:{decision:'declined'}});notice(card,'거절했습니다. 요금은 없습니다.')}
    catch(e){notice(card,errorText(e))}
   }));
  }
  if(r.status==='pending'&&!r.incoming)paragraph(card,'상대의 답을 기다리는 중입니다. 14일 동안 답이 없으면 자동으로 정리됩니다.');
  if(r.status==='awaiting_payment'&&r.invoice){
   paragraph(card,'내 청구서: '+money(r.invoice.amount_krw)+' · '+(INVOICE_STATUS[r.invoice.status]||r.invoice.status)+(r.invoice.status==='unpaid'?' · '+r.invoice.due_at.slice(0,10)+'까지':' · 상대 결제를 기다리는 중'));
   if(r.invoice.status==='unpaid')card.append(button('결제하기(계좌이체)',()=>payInvoice(card,r.invoice,null),'primary'));
  }
  if(r.status==='lapsed')paragraph(card,'7일 안에 두 사람의 결제가 끝나지 않아 연결이 취소됐습니다.'+(r.invoice?' 내 청구서: '+(INVOICE_STATUS[r.invoice.status]||r.invoice.status)+invoiceTail(r.invoice):''));
 });
 h.append(text('h3','연결된 회원'));
 appendList(h,d.connections||[],(card,c)=>{
  card.append(text('h3',c.display_name));
  paragraph(card,c.contact_shared?'양쪽 결제가 확인되었습니다. 각자의 연락처는 본인이 명시적으로 공유할 때에만 상대에게 전달됩니다.':'연락처 교환 전 · 메시지 속 연락처는 자동으로 가려집니다.');
  if(c.contact_shared)card.append(button('내 연락처 공유하기',async()=>{
   const contact=prompt('상대에게 공유할 본인의 휴대전화번호 또는 이메일을 입력해 주세요. (입력 전까지 공개되지 않습니다.)');
   if(!contact?.trim())return;
   if(!confirm('연락처 제3자 제공 동의\n받는 사람: '+c.display_name+' (선택한 동행 회원)\n제공 목적: 상호 동의한 회원 간 자율적인 연락\n제공 항목: 입력하신 휴대전화번호 또는 이메일\n상대방 보유·이용 기간: 상대방이 삭제할 때까지 (이미 전달한 연락처는 회수할 수 없습니다)\n동의 거부권: 동의하지 않아도 다른 서비스는 이용할 수 있으며 연락처 전달만 제한됩니다.\n\n'+contact.trim()+'를 공유하시겠습니까?'))return;
   try{await api('/messages/'+c.id+'/contact',{method:'POST',body:{contact:contact.trim(),share_consent:true}});notice(card,'연락처가 상대방에게 전달되었습니다. 대화 내용에서 확인할 수 있습니다.');}
   catch(e){notice(card,errorText(e))}
  },'outline'));
  card.append(button('대화 내용 보기',messageThread(card,c.id)));
  card.append(button('메시지 보내기',async()=>{
   const body=prompt('상대에게 보낼 메시지 (최대 1000자)');if(!body?.trim())return;
   try{const x=await api('/messages/'+c.id,{method:'POST',body:{text:body.slice(0,1000)}});notice(card,x.masked?'메시지를 보냈습니다. 연락처로 보이는 부분은 가려졌습니다.':'메시지를 보냈습니다.')}
   catch(e){notice(card,errorText(e))}
  },'primary'));
 });
}
async function showMessages(h){
 if(state.paidModel){await showPaidMessages(h);return}
 notice(h,'관심 수락·거절과 상호 동의 후 메시지 열람은 무료입니다. 새 메시지와 답장을 보내려면 보내는 사람에게 유효한 기본 구독이 필요합니다. 차단·신고는 언제나 무료입니다.');
 try{const d=await api('/requests');appendList(h,d.requests||[],(card,r)=>{
  card.append(text('h3',r.display_name||'새로운 관심'));paragraph(card,r.status==='pending'?'상대의 관심이 도착했습니다.':'연결 상태: '+r.status);
  if(r.status==='pending'&&r.incoming===true){
   card.append(button('호감 수락',async()=>{
    try{await api('/requests/'+r.id+'/respond',{method:'POST',body:{decision:'accepted'}});notice(card,'연결에 동의했습니다. 메시지 전송은 구독 후 가능합니다.')}
    catch(e){notice(card,errorText(e))}
   }));card.append(button('정중히 거절',async()=>{
    try{await api('/requests/'+r.id+'/respond',{method:'POST',body:{decision:'declined'}});notice(card,'거절했습니다.')}
    catch(e){notice(card,errorText(e))}
   }))
  }
  if(r.status==='pending'&&r.incoming!==true){paragraph(card,'상대방의 답변을 기다리고 있습니다. 수락·거절은 요청을 받은 사람만 할 수 있습니다.');}
  if(r.status==='accepted'){
   card.append(button('대화 내용 보기',async()=>{
    try{const d=await api('/messages/'+r.id);const list=text('div','','member-card');
     list.append(text('h3','서로 나눈 메시지'));
     for(const m of (d.messages||[])){
      const p=text('p',m.body,'muted');list.append(p);
     }
     if(!(d.messages||[]).length)paragraph(list,'아직 주고받은 메시지가 없습니다.');
     card.append(list);
    }catch(e){notice(card,errorText(e))}
   }));
   card.append(button('메시지',async()=>{
    if(!state.subscription.active){paywall(card,'메시지 발송·답장');return}
    const body=prompt('상대에게 보낼 메시지 (최대 1000자)');
    if(!body?.trim())return;
    try{await api('/messages/'+r.id,{method:'POST',body:{text:body.slice(0,1000)}});notice(card,'메시지가 전송되었습니다.')}
    catch(e){notice(card,errorText(e))}
   },'primary'))
  }
 })}catch(e){notice(h,errorText(e))}
}
const money=value=>Number(value||0).toLocaleString('ko-KR')+'원';
const stateLabel={awaiting_transfer:'이체 대기',reported_paid:'회원 입금 신고',verified:'관리자 입금 확인',rejected:'확인 불가',cancelled:'취소'};
async function reloadBankOrders(h){
 let panel=$('bankOrders');
 if(!panel){panel=text('section','','member-card');panel.id='bankOrders';h.append(panel)}
 panel.replaceChildren();panel.append(text('h3','나의 입금·확인 내역'));
 try{
  const rows=(await api('/bank/orders')).orders||[];
  if(!rows.length){paragraph(panel,'아직 결제 내역이 없습니다.');return}
  for(const row of rows){
   const card=text('article','','mini-card');
   card.append(text('h4',({sub_1d:'구독권 1일',sub_10d:'구독권 10일',sub_20d:'구독권 20일',sub_30d:'구독권 1달',request_fee:'요청·수락 청구서',event_fee:'행사·모임 참가비',consulting:'선택형 컨설팅'}[row.plan_code]||'행사 참가 구독')+' · '+money(row.amount_krw)));
   paragraph(card,'결제고유번호: '+row.reference);
   card.append(button('고유번호 복사',async()=>{
    try{await navigator.clipboard.writeText(row.reference);notice(card,'고유번호를 복사했습니다.');}
    catch{notice(card,'복사할 수 없습니다. 표시된 고유번호를 직접 사용해 주세요.')}
   }));
   paragraph(card,'상태: '+(stateLabel[row.status]||row.status));
   if(row.status==='awaiting_transfer'){
    paragraph(card,'계좌이체: '+[row.bank_name,row.account_number,row.account_holder].filter(Boolean).join(' · '));
    paragraph(card,'입금 시 결제고유번호를 받는 분 통장 표시란에 기재하세요. 불가능하면 운영자에게 고유번호를 알려주세요.');
    card.append(button('계좌이체 완료 신고',async()=>{
     if(!confirm('실제로 계좌이체를 완료했습니까? 입금 신고만으로 구독은 시작되지 않습니다.'))return;
     try{await api('/bank/orders/'+row.reference+'/report',{method:'POST',body:{}});await reloadBankOrders(h);}
     catch(e){notice(card,errorText(e))}
    },'primary'));
   }
   if(row.status==='reported_paid')paragraph(card,'관리자가 실제 은행 입금 내역과 대조하는 중입니다.');
   if(row.status==='verified'){
    paragraph(card,'관리자 확인: '+(row.verified_at?.slice(0,16).replace('T',' ')||'완료'));
    if(!row.member_acknowledged_at)card.append(button('관리자 확인 결과를 확인했습니다',async()=>{
     try{await api('/bank/orders/'+row.reference+'/acknowledge',{method:'POST',body:{}});await reloadBankOrders(h)}
     catch(e){notice(card,errorText(e))}
    },'outline'));
    else paragraph(card,'회원도 확인했습니다.');
   }
   if(row.status==='rejected')paragraph(card,'운영자 확인: '+(row.rejection_reason||'입금 내역 재확인 필요'));
   panel.append(card);
  }
 }catch(e){notice(panel,errorText(e))}
}
async function showWallet(h){
 try{
  const w=await api('/bank/wallet');
  if(!w.request_billing_enabled)return;
  const box=text('section','','member-card');box.append(text('h3','내 적립금'));
  paragraph(box,'사용 가능 '+(w.available_krw||0).toLocaleString('ko-KR')+'원 · 수락 대기로 보류 중 '+(w.reserved_krw||0).toLocaleString('ko-KR')+'원');
  paragraph(box,'요청 종류와 개인별 할인에 따라 표시된 요금이 보류됩니다. 상대가 수락하면 양측에 각각 표시된 본인 요금이 확정됩니다. 거절·탈퇴 시 보류액이 반환되며, 14일 무응답은 만료 정리 후 반환됩니다.');
  h.append(box);
 }catch(e){}
}
async function showSubscription(h){
 const box=text('section','','paywall');
 box.append(text('h3','EKODI 동행 · 계좌이체 구독'));
 paragraph(box,'무료: 소개, 프로필 등록, 동행 찾기, 호감 표현·수락, 상호 동의 후 받은 메시지 열람, 차단·신고.');
 paragraph(box,'기본 구독(community)은 행사 참가 신청 및 상호 동의한 사람에게 메시지·답장 보내기에 적용됩니다. 소통·공동체 참여 일반 컨설팅은 별도 선택 구독입니다. 특정 상대의 결혼 알선은 제공하지 않습니다.');
 paragraph(box,'결제수단: 온라인 계좌이체만 허용합니다. 카드·자동결제·가상 구독 활성화는 제공하지 않습니다.');
 box.append(text('p',state.subscription.community_active?'기본 구독(행사·메시지 발송): 활성':'기본 구독(행사·메시지 발송): 미활성','status-text'));
 box.append(text('p',state.subscription.consulting_active?'선택형 컨설팅: 활성':'선택형 컨설팅: 미활성','status-text'));
 h.append(box);
 try{
  const d=await api('/bank/plans');
  if(!d.available){notice(box,'입금 계좌·금액 및 운영 검증이 완료되면 신청할 수 있습니다. 현재는 결제를 받지 않습니다.')}
  else for(const plan of d.plans||[]){
   const part=text('article','','member-card');
   part.append(text('h4',plan.display_name+' · '+money(plan.amount_krw)+' / '+plan.duration_days+'일'));
   part.append(button('계좌이체 주문번호 발급',async()=>{
    try{const r=await api('/bank/orders',{method:'POST',body:{plan_code:plan.code}});
     notice(part,'결제고유번호 '+r.order.reference+'가 발급되었습니다.');
     await reloadBankOrders(h);
    }catch(e){notice(part,errorText(e))}
   },'primary'));
   box.append(part);
  }
 }catch(e){notice(box,errorText(e))}
 await reloadBankOrders(h);
 if(state.subscription.consulting_active){
  const box2=text('section','','member-card');box2.append(text('h3','선택형 컨설팅 신청'));
  paragraph(box2,'특정 상대 연결·결혼 알선이 아닌 일반 대화, 공동체 적응, 개인 성장 안내만 제공합니다.');
  const topics=[['communication','대화·소통'],['community_participation','공동체 참여'],['personal_growth','개인 성장']];
  const select=document.createElement('select');
  for(const [key,label] of topics){const option=document.createElement('option');option.value=key;option.textContent=label;select.append(option)}
  box2.append(select,button('컨설팅 상담 신청',async()=>{
   try{await api('/bank/consulting/requests',{method:'POST',body:{topic:select.value}});notice(box2,'상담 신청이 접수되었습니다.')}
   catch(e){notice(box2,errorText(e))}
  },'primary'));
  h.append(box2);
 }
}
// ── 유료회원 모델(2026-10-28) ──────────────────────────────
async function loadPricing(){
 try{state.pricing=await api('/pricing');state.paidModel=state.pricing.paid_model===true;state.paid=state.pricing.paid_member===true}
 catch(e){state.pricing=null;state.paidModel=false;state.paid=false;if(e?.message==='pilot_only')state.pilotOnly=true}
}
function priceTable(box){
 const rules=state.pricing?.rules||[];if(!rules.length)return;
 const table=document.createElement('table');table.className='price-table';
 const head=document.createElement('tr');for(const t of ['요청 종류','기본 요금','입력·공개 할인','최저 요금'])head.append(text('th',t));table.append(head);
 for(const r of rules.sort((a,b)=>a.standard_krw-b.standard_krw)){
  const row=document.createElement('tr');
  const effectiveFloor=Math.max(Number(r.floor_krw)||0,Math.floor(Number(r.standard_krw)*(1-Number(r.max_discount_pct)/100)/1000)*1000);
  row.append(text('td',r.display_name),text('td',money(r.standard_krw)),text('td',r.max_discount_pct>0?'최대 '+r.max_discount_pct+'%':'없음'),text('td',money(effectiveFloor)));
  table.append(row);
 }
 box.append(table);
}
function termsLink(box){const p=text('p','','muted');const a=text('a','동행 이용약관');a.href='/singles/terms';a.target='_blank';a.rel='noopener noreferrer';p.append('요금·환불과 서비스 성격(결혼 상대 소개·알선 없음)은 ',a,'에서 확인할 수 있습니다.');box.append(p)}
function showGuide(h){
 const box=text('section','','member-card guide');
 box.append(text('h3','에코디 동행 이용 안내'));
 paragraph(box,'에코디 동행은 만 19세 이상 성인이 결혼을 전제로 하지 않고 서로를 존중하며 만남을 이어 가는 만남 공동체입니다. 운영자가 상대를 골라 소개하지 않고, 회원이 스스로 찾아 요청하며 상대가 수락할 때만 연결됩니다.');
 const ul=document.createElement('ul');
 for(const line of [
  '무료회원: 서비스 안내를 보고, 참여 동의 후 참가비 없는 행사·모임에 신청할 수 있습니다. 프로필 입력·공개, 요청·수락은 할 수 없습니다.',
  '유료회원: 가입비 없이 기간제 구독권(1일·10일·20일·1달)을 구매하면 구독 기간 동안 유료회원입니다.',
  '요청 요금은 "기본 요금 + 입력·공개 할인"입니다. 프로필을 많이 입력·공개할수록 할인이 커집니다. 민감정보(신앙)는 할인 계산에 쓰지 않습니다.',
  '요청을 보낼 때는 아무것도 결제하지 않습니다. 상대가 수락하면 두 사람 각자에게 자기 요금의 청구서가 발행됩니다.',
  '두 사람 모두 청구서를 결제(계좌이체)하면 메시지 교환이 연결되거나 연락처가 공개됩니다. 7일 안에 결제가 끝나지 않으면 연결이 취소되고, 먼저 결제한 분은 환불해 드립니다.',
  '거절은 무료입니다. 연락처 교환이 성사되기 전에는 메시지 속 연락처가 자동으로 가려집니다.'
 ])ul.append(text('li',line));
 box.append(ul);
 priceTable(box);
 const plans=state.pricing?.subscription_plans||[];
 if(plans.length)paragraph(box,'기간제 구독권: '+plans.map(x=>x.display_name.replace('동행 구독권 ','')+' '+money(x.amount_krw)).join(' · '));
 const steps=document.createElement('ol');steps.className='join-steps';
 for(const t of ['로그인 후 참여 동의','성인 본인인증(휴대폰 본인인증 또는 운영자 확인)','구독권 선택·계좌이체','운영자 입금 확인 → 구독 시작(유료회원)'])steps.append(text('li',t));
 box.append(text('h4','유료회원 시작 순서'),steps);
 termsLink(box);
 h.append(box);
}
function subscriptionButtons(box,h){
 for(const plan of state.pricing?.subscription_plans||[]){
  box.append(button(plan.display_name.replace('동행 구독권 ','')+' · '+money(plan.amount_krw),async()=>{
   try{const r=await api('/bank/orders',{method:'POST',body:{plan_code:plan.code}});notice(box,'주문번호 '+r.order.reference+'가 발급되었습니다. 아래 계좌로 입금 후 "계좌이체 완료 신고"를 눌러 주세요.');await reloadBankOrders(h)}
   catch(e){notice(box,errorText(e))}
  },'primary'));
 }
}
// 자체 성인 확인 요청: 신분증 사본을 받지 않고, 운영자가 연락해 영상통화·대면으로 확인한다.
const ADULT_METHOD={id_document_video:'영상통화로 신분증 확인',id_document_in_person:'만나서 신분증 확인'};
async function adultCheckRequest(box){
 const wrap=text('div','','adult-check');box.append(wrap);
 wrap.append(text('h4','성인 확인 요청'));
 paragraph(wrap,'구독 전에 만 19세 이상인지 확인합니다. 운영자가 남겨 주신 연락처로 연락드려 신분증을 화면(영상통화) 또는 직접 보고 확인합니다. 신분증 사본은 받지 않고 저장하지 않으며, 확인이 끝나면 연락처도 바로 지웁니다.');
 let cur=null;try{cur=(await api('/bank/adult-check')).request}catch{}
 const msg=text('p','','status-text');
 if(cur?.status==='requested'){
  wrap.append(text('p','요청 접수됨 · '+(ADULT_METHOD[cur.method]||'')+(cur.preferred_time?' · 희망 시간 '+cur.preferred_time:'')+' · '+localTime(cur.created_at),'program-pay'));
  paragraph(wrap,'운영자가 곧 연락드립니다. 연락처를 바꾸려면 아래에서 다시 요청하시면 됩니다.');
  wrap.append(button('요청 취소',async()=>{try{await api('/bank/adult-check',{method:'DELETE'});msg.textContent='요청을 취소했고 연락처를 지웠습니다.'}catch(e){msg.textContent=errorText(e)}}),msg);
 }
 const form=text('div','','invite-form');
 const method=document.createElement('select');for(const [v,l] of Object.entries(ADULT_METHOD)){const o=document.createElement('option');o.value=v;o.textContent=l;method.append(o)}
 const f0=text('label','확인 방법','field');f0.append(method);
 const contact=document.createElement('input');contact.type='text';contact.maxLength=100;contact.placeholder='휴대폰 번호 또는 이메일';
 const f1=text('label','연락처','field');f1.append(contact);
 const when=document.createElement('input');when.type='text';when.maxLength=60;when.placeholder='예: 평일 저녁 7시 이후';
 const f2=text('label','연락 가능한 시간(선택)','field');f2.append(when);
 form.append(f0,f1,f2,button(cur?.status==='requested'?'다시 요청하기':'성인 확인 요청하기',async()=>{
  if(contact.value.trim().length<4){msg.textContent='연락처를 입력해 주세요.';return}
  try{const r=await api('/bank/adult-check',{method:'POST',body:{method:method.value,contact:contact.value.trim(),preferred_time:when.value.trim()}});
   msg.textContent=r.status==='verified'?'이미 성인 확인이 끝났습니다. 화면을 새로고침해 주세요.':'요청을 접수했습니다. 운영자가 연락드립니다.';contact.value=''}
  catch(e){msg.textContent=errorText(e)}
 },'primary'),msg);
 wrap.append(form);
}
async function showJoin(h){
 const box=text('section','','paywall');box.append(text('h3','유료회원 시작 · 기간제 구독권 (가입비 없음)'));
 paragraph(box,'결제수단은 계좌이체입니다. 구독권을 고르면 주문번호가 발급됩니다. 입금하고 "계좌이체 완료 신고"를 누르면 운영자가 은행 내역과 대조해 확인하고, 확인되는 즉시 구독이 시작됩니다.');
 paragraph(box,'구독을 이용하기 시작한 뒤 중도에 해지해도 남은 기간은 환불되지 않습니다. 결제 후 7일 이내 이용하지 않았다면 청약철회로 전액 환불됩니다.');
 termsLink(box);
 let member=null;try{member=(await api('/me')).member}catch{}
 if(!member){paragraph(box,'먼저 "내 정보"에서 참여 동의를 저장해 주세요.');box.append(button('참여 동의하러 가기',()=>location.assign('/singles/my'),'primary'));h.append(box);return}
 if(!member.adult_verified){
  if(state.status?.identity_verification){notice(box,'구독 전에 성인 본인인증이 필요합니다. 휴대폰 본인인증으로 1분 안에 끝납니다.');box.append(button('휴대폰 본인인증 하기',()=>location.assign('/singles/verify'),'primary'));
   // 휴대폰 인증이 어렵거나 인증 연결이 잠시 안 될 때를 위한 예비 경로(운영자 신분증 확인).
   const alt=document.createElement('details');alt.className='program-new';alt.append(text('summary','휴대폰 인증이 어려우신가요? 운영자 확인으로 요청하기'));box.append(alt);await adultCheckRequest(alt);}
  else await adultCheckRequest(box);
  h.append(box);await reloadBankOrders(h);return;
 }
 subscriptionButtons(box,h);
 h.append(box);
 await reloadBankOrders(h);
}
const INVOICE_STATUS={unpaid:'결제 대기',paid:'결제 완료',void:'취소(기한 경과)',refund_due:'환불 예정',refunded:'환불 완료'};
// 환불 지급 기한: 환불 대상 확정일로부터 3영업일(주말 제외, 공휴일 미반영).
function refundDeadline(iso){const d=new Date(iso||Date.now());let n=0;while(n<3){d.setDate(d.getDate()+1);const w=d.getDay();if(w!==0&&w!==6)n++}return d.toISOString().slice(0,10)}
function invoiceTail(inv){if(inv.status==='unpaid')return ' · '+inv.due_at.slice(0,10)+'까지';if(inv.status==='refund_due')return ' · '+refundDeadline(inv.refund_due_at)+'까지 입금하신 계좌로 돌려드립니다';if(inv.status==='refunded'&&inv.refunded_at)return ' · '+inv.refunded_at.slice(0,10)+' 송금';return ''}
async function payInvoice(card,inv,h){
 try{const r=await api('/bank/invoices/'+inv.id+'/order',{method:'POST',body:{}});
  notice(card,'결제 주문 '+r.order.reference+' · '+[r.order.bank_name,r.order.account_number,r.order.account_holder].filter(Boolean).join(' ')+'로 '+money(r.order.amount_krw)+'을 입금한 뒤 "나의 입금·확인 내역"에서 완료 신고를 눌러 주세요.');
  if(h)await reloadBankOrders(h);
 }catch(e){notice(card,errorText(e))}
}
// 회원증 형태의 구독 상태 카드(장식은 CSS, 내용은 텍스트로 읽힘).
function membershipCard(expires){
 const c=text('div','','membership-card');c.setAttribute('role','group');c.setAttribute('aria-label','동행 구독 상태');
 const brand=text('p','','membership-brand');brand.append(text('strong','EKODI'),text('span','동행'));
 const active=Boolean(expires&&Date.parse(expires)>Date.now());
 const left=active?Math.max(0,Math.ceil((Date.parse(expires)-Date.now())/86400000)):0;
 c.append(brand,text('p','MEMBERSHIP','membership-kicker'),
  text('p',active?'구독 중':'구독 기간이 끝났습니다','membership-state'),
  text('p',active?expires.slice(0,16).replace('T',' ')+'까지 · 남은 '+left+'일':'아래에서 구독권을 구매하면 바로 이어서 이용할 수 있습니다.','membership-until'));
 return c;
}
function statTiles(items){const g=text('div','','stat-tiles');for(const [k,v] of items){const t=text('div','','stat-tile');t.append(text('span',k),text('strong',v));g.append(t)}return g}
async function showPaidWallet(h){
 const box=text('section','','member-card');box.append(text('h3','내 구독·청구서'));
 try{
  const w=await api('/bank/wallet');
  box.append(membershipCard(w.subscription_expires_at));
  const q=state.pricing?.quotes||{};
  paragraph(box,'지금 내 요금(기본 요금 + 입력·공개 할인): 메시지 교환 '+money(q.message)+' · 연락처 교환 '+money(q.contact)+' — 상대가 수락하면 청구됩니다.');
  priceTable(box);
  const open=(w.invoices||[]).filter(i=>i.status==='unpaid');
  box.append(text('h4','청구서'+(open.length?' · 결제 대기 '+open.length+'건':'')));
  if(!(w.invoices||[]).length)paragraph(box,'아직 청구서가 없습니다.');
  for(const inv of w.invoices||[]){
   const card=text('article','','mini-card');
   card.append(text('p',(inv.role==='requester'?'보낸 요청':'수락한 요청')+' · '+money(inv.amount_krw)+' · '+(INVOICE_STATUS[inv.status]||inv.status)+invoiceTail(inv)));
   if(inv.status==='unpaid')card.append(button('결제하기(계좌이체)',()=>payInvoice(card,inv,h),'primary'));
   box.append(card);
  }
 }catch(e){notice(box,errorText(e))}
 h.append(box);
 const sub=text('section','','member-card');sub.append(text('h3','구독 연장'));
 paragraph(sub,'남은 기간 뒤에 이어서 연장됩니다.');subscriptionButtons(sub,h);h.append(sub);
 await reloadBankOrders(h);
}
async function showOwnerProposals(h){
 const box=text('section','','member-card');box.append(text('h3','운영 개선 제안 · 소유자 결정'));
 paragraph(box,'시스템이 매일 새벽 운영 지표를 점검해 개선안을 제안합니다. 승인해야만 적용됩니다(가격 제안은 승인 즉시 반영).');
 try{
  const d=await api('/bank/admin/proposals');
  box.append(button('지금 점검 실행',async()=>{try{await api('/bank/admin/ops/review',{method:'POST',body:{}});location.reload()}catch(e){notice(box,errorText(e))}}));
  const LBL={proposed:'결정 대기',approved:'승인',rejected:'보류',applied:'승인·적용'};
  if(!(d.proposals||[]).length)paragraph(box,'아직 제안이 없습니다. 이용 기록이 쌓이면 제안이 생깁니다.');
  for(const pr of d.proposals||[]){
   const card=text('article','','mini-card');
   card.append(text('h4',pr.title));paragraph(card,pr.rationale);
   paragraph(card,'상태: '+(LBL[pr.status]||pr.status)+' · '+pr.created_at.slice(0,10));
   if(pr.status==='proposed'){
    for(const [dec,label,css] of [['approved','승인','primary'],['rejected','보류','outline']])
     card.append(button(label,async()=>{
      if(!confirm('"'+pr.title+'" 제안을 '+label+'할까요?'))return;
      try{const r=await api('/bank/admin/proposals/'+pr.id+'/decide',{method:'POST',body:{decision:dec}});notice(card,r.status==='applied'?'승인하고 적용했습니다.':label+' 처리했습니다.')}
      catch(e){notice(card,errorText(e))}
     },css));
   }
   box.append(card);
  }
 }catch(e){notice(box,e.status===403?'소유자(설정 권한 운영자)만 볼 수 있습니다.':errorText(e))}
 h.append(box);
}
const WITHDRAW_REASON={already_used:'이 구독 기간에 요청·수락·거절·메시지·참가비가 있는 행사 신청을 이용해 청약철회 대상이 아닙니다.',
 withdrawal_period_over:'입금 확인일로부터 7일이 지나 청약철회 기간이 끝났습니다.',newer_subscription_exists:'이어서 구매한 구독권이 있어, 가장 최근 구독권부터 철회할 수 있습니다.',
 subscription_period_ended:'구독 기간이 이미 끝났습니다.',already_requested:'이미 청약철회를 신청했습니다.',not_paid:'입금 확인 전 주문입니다.'};
async function showWithdrawals(h){
 let w;try{w=await api('/bank/wallet')}catch{return}
 const list=w.withdrawals||[],done=w.order_refunds||[];
 if(!list.length&&!done.length)return;
 const box=text('section','','member-card');box.dataset.withdrawal='1';box.append(text('h3','청약철회·환불'));
 paragraph(box,'입금 확인일로부터 7일 안에, 그 구독 기간에 요청·수락·거절·메시지·참가비가 있는 행사 신청을 한 번도 하지 않았다면 전액 환불받을 수 있습니다(전자상거래법상 청약철회). 무료 행사·모임 신청은 이용으로 보지 않습니다. 신청하면 그 구독 기간은 바로 회수됩니다.');
 for(const o of list){
  if(done.some(d=>d.reference===o.reference))continue;
  const card=text('article','','mini-card');
  card.append(text('p',o.plan_code.replace('sub_','').replace('d','일')+' 구독권 · '+money(o.amount_krw)+' · 입금 확인 '+String(o.verified_at||'').slice(0,10)));
  if(o.eligible){
   paragraph(card,String(o.deadline||'').slice(0,10)+'까지 청약철회할 수 있습니다.');
   const msg=text('p','','status-text');
   card.append(button('청약철회 신청(전액 환불)',async()=>{
    if(!confirm(money(o.amount_krw)+' 구독권을 청약철회합니까? 구독 기간이 바로 회수되고, 3영업일 안에 입금하신 계좌로 돌려드립니다.'))return;
    try{const r=await api('/bank/orders/'+o.reference+'/withdraw',{method:'POST',body:{confirm:true}});
     msg.textContent='청약철회를 접수했습니다. '+money(r.amount_krw)+'을 '+refundDeadline(new Date().toISOString())+'까지 입금하신 계좌로 돌려드립니다.';
    }catch(e){msg.textContent=e.message==='withdrawal_not_allowed'?'지금은 청약철회할 수 없습니다. 화면을 새로고침해 사유를 확인해 주세요.':errorText(e)}
   },'primary'),msg);
  }else paragraph(card,WITHDRAW_REASON[o.reason]||'청약철회 대상이 아닙니다.');
  box.append(card);
 }
 for(const d of done){
  const card=text('article','','mini-card');
  card.append(text('p',(REFUND_REASON[d.reason]||'환불')+' · '+money(d.amount_krw)+' · '+(d.status==='refunded'?'환불 완료 · '+String(d.refunded_at||'').slice(0,10)+' 송금':'환불 예정 · '+refundDeadline(d.refund_due_at)+'까지 입금하신 계좌로 돌려드립니다')));
  box.append(card);
 }
 h.append(box);
}
function showPilotOnly(h){
 $('serviceStage').textContent='초대 회원 시범 운영';
 const box=text('section','','member-card pilot-card');box.append(text('h3','지금은 초대받은 분과 함께 천천히 시작하고 있어요'));
 paragraph(box,'에코디 동행은 공개 개통 전, 초대받은 분들과 먼저 시범 운영을 하고 있습니다. 이 계정으로 이용을 원하신다는 기록이 남았고, 초대가 열리면 이 계정으로 다시 로그인하는 것만으로 바로 이어서 이용할 수 있습니다.');
 const ul=document.createElement('ul');ul.className='pilot-points';
 for(const t of ['결혼 상대를 소개하거나 짝지어 주지 않는, 서로 존중하며 알아가는 교제·만남 공동체입니다.','가입비 없이 기간제 구독권으로 이용하며, 요청은 상대가 수락했을 때만 두 분에게 청구됩니다.','운영자 계정이시라면 운영자로 등록된 계정으로 다시 로그인해 주세요.'])ul.append(text('li',t));
 box.append(ul);termsLink(box);h.append(box);
}
async function operatorGate(h){
 try{await api('/bank/admin/orders');return true}
 catch(e){
  const box=text('section','','member-card pilot-card');box.append(text('h3','운영자 전용 화면입니다'));
  paragraph(box,e?.status===403||e?.message==='pilot_only'?'이 계정에는 운영 권한이 없습니다. 운영자로 등록된 계정으로 로그인하면 결제·환불·초대·행사 관리를 한 화면에서 할 수 있습니다.':errorText(e));
  const a=text('a','다른 계정으로 로그인','outline');a.href=loginUrl();box.append(a);h.append(box);return false;
 }
}
async function showInvitesAdmin(h){
 let d;try{d=await api('/bank/admin/invites')}catch(e){if(e?.status===403)return;notice(h,errorText(e));return}
 const box=text('section','','member-card');box.append(text('h3','초대 명단 · 시범 운영 '+(d.stage||2)+'단계'));
 paragraph(box,'공개 개통 전에는 이 명단에 있는 분만 동행을 이용합니다. 초대할 분은 박사님(소유자)이 정하며, 그분이 ekodi.kr에 한 번 로그인한 뒤에 초대할 수 있습니다.');
 box.append(statTiles([['초대',d.invited+'명'],['상한',d.invite_cap+'명'],['남은 자리',Math.max(0,d.invite_cap-d.invited)+'명']]));
 const form=text('div','','invite-form');const f1=text('label','초대할 계정 이메일','field'),email=document.createElement('input');email.type='text';email.maxLength=320;email.placeholder='예: name@gmail.com';f1.append(email);
 const f2=text('label','메모(선택, 60자)','field'),note=document.createElement('input');note.type='text';note.maxLength=60;note.placeholder='예: 교회 청년부';f2.append(note);
 const msg=text('p','','status-text');
 const add=async(value)=>{try{const r=await api('/bank/admin/invites',{method:'POST',body:{email:value,note:note.value.trim()}});msg.textContent=r.status==='already_invited'?'이미 명단에 있습니다.':'초대했습니다. 그분이 다시 로그인하면 바로 이용할 수 있습니다.';email.value='';note.value=''}catch(e){msg.textContent=INVITE_ERR[e.message]||errorText(e)}};
 form.append(f1,f2,button('초대하기',()=>{if(email.value.trim())add(email.value.trim())},'primary'),msg);box.append(form);
 const list=text('div','','invite-list');
 for(const m of d.members||[]){const row=text('div','','invite-row');row.append(text('span',accountTag(m.email)),text('small',(m.kind==='pilot'?'시범 계정':'초대')+(m.note?' · '+m.note:'')));
  if(m.kind==='invite')row.append(button('명단에서 빼기',async()=>{if(!confirm(accountTag(m.email)+'을 초대 명단에서 뺄까요? 다음 요청부터 이용이 멈춥니다.'))return;try{await api('/bank/admin/invites/'+m.user_id,{method:'DELETE'});row.remove()}catch(e){msg.textContent=errorText(e)}}));
  list.append(row)}
 box.append(text('h4','지금 명단'),list);
 if((d.waiting||[]).length){const w=text('div','','invite-list');for(const t of d.waiting){const row=text('div','','invite-row');row.append(text('span',accountTag(t.email)),text('small','이용 시도 '+String(t.last_tried_at).slice(0,10)),button('초대',()=>add(t.email),'primary'));w.append(row)}
  box.append(text('h4','이용을 시도한 계정'),w)}
 h.append(box);
}
const INVITE_ERR={account_not_found:'아직 ekodi.kr에 로그인한 적 없는 계정입니다. 그분이 한 번 로그인한 뒤 다시 초대해 주세요.',invite_cap_reached:'이번 단계의 초대 상한에 도달했습니다. 다음 단계로 넘어가려면 상한을 늘리는 결정이 필요합니다.',invalid_email:'이메일 형식을 확인해 주세요.',note_too_long:'메모는 60자까지입니다.'};
async function showProgramAdmin(h){
 let d;try{d=await api('/admin/program')}catch(e){if(e?.status===403)return;notice(h,errorText(e));return}
 const box=text('section','','member-card');box.append(text('h3','행사·모임 관리'));
 paragraph(box,'만든 뒤 "공개"를 눌러야 회원에게 보입니다. 참가비는 선택입니다. 유료로 열면 신청자가 계좌이체하고, 입금 확인(아래 입금 확인 화면) 뒤 신청이 완료됩니다. '+EVENT_REFUND_RULE);
 const form=text('div','','program-form');
 const field=(label,el)=>{const w=text('label',label,'field');w.append(el);form.append(w);return el};
 const kind=document.createElement('select');for(const [v,l] of [['event','행사(한 번의 만남)'],['group','모임(정기 소그룹)']]){const o=document.createElement('option');o.value=v;o.textContent=l;kind.append(o)}field('종류',kind);
 const title=document.createElement('input');title.type='text';title.maxLength=120;field('제목',title);
 const when=document.createElement('input');when.type='datetime-local';field('날짜와 시간(모임은 첫 모임)',when);
 const note=document.createElement('input');note.type='text';note.maxLength=80;note.placeholder='예: 매주 토요일 오후 3시';field('정기 일정(모임만)',note);
 const region=document.createElement('select');for(const r of ['',...(d.regions||[])]){const o=document.createElement('option');o.value=r;o.textContent=r||'지역 선택';region.append(o)}field('지역',region);
 const cap=document.createElement('input');cap.type='number';cap.min='1';cap.max='500';cap.placeholder='비우면 제한 없음';field('정원',cap);
 const fee=document.createElement('input');fee.type='number';fee.min='0';fee.max='1000000';fee.step='1000';fee.placeholder='0이면 무료';field('참가비(원, 선택)',fee);
 const minAge=document.createElement('select');for(const [v,l] of [['19','만 19세 이상'],['0','전 연령']]){const o=document.createElement('option');o.value=v;o.textContent=l;minAge.append(o)}field('대상 나이 (참가비가 있고 만 19세 이상이면 신청 전 본인인증)',minAge);
 const summary=document.createElement('input');summary.type='text';summary.maxLength=350;field('한 줄 소개',summary);
 const desc=document.createElement('textarea');desc.maxLength=5000;desc.rows=4;field('자세한 안내',desc);
 const msg=text('p','','status-text');
 form.append(button('초안으로 저장',async()=>{
  if(title.value.trim().length<3||!when.value){msg.textContent='제목(3자 이상)과 날짜를 입력해 주세요.';return}
  const body={kind:kind.value,title:title.value.trim(),starts_at:new Date(when.value).toISOString(),schedule_note:note.value.trim(),region:region.value,summary:summary.value.trim(),description:desc.value.trim(),capacity:cap.value?Number(cap.value):null,fee_krw:fee.value?Number(fee.value):0,min_age:Number(minAge.value)};
  try{await api('/admin/program',{method:'POST',body});msg.textContent='초안으로 저장했습니다. 아래 목록에서 "공개"를 누르면 회원에게 보입니다.'}catch(e){msg.textContent=errorText(e)}
 },'primary'),msg);
 const det=document.createElement('details');det.className='program-new';det.append(text('summary','새 행사·모임 만들기'),form);box.append(det);
 const STATE={draft:'초안',published:'공개 중',cancelled:'취소됨'};
 for(const e of d.events||[]){
  const card=text('article','','mini-card');
  card.append(text('p',(e.kind==='group'?'[모임] ':'[행사] ')+e.title+' · '+STATE[e.state]+' · '+(e.fee_krw>0?money(e.fee_krw):'무료')+' · '+(Number(e.min_age??19)>=19?'만 19세 이상':'전 연령')+(e.fee_krw>0&&Number(e.min_age??19)>=19?'(본인인증)':'')+' · 신청 '+e.taken+(e.capacity?'/'+e.capacity:'')+'명'));
  paragraph(card,whenText(e)+(e.region?' · '+e.region:''));
  const row=text('div','','action-row');const m2=text('p','','status-text');
  const setState=(st,label,ask)=>button(label,async()=>{if(ask&&!confirm(ask))return;try{await api('/admin/program/'+e.id,{method:'PUT',body:{state:st}});m2.textContent=label+' 완료'}catch(err){m2.textContent=errorText(err)}},st==='published'?'primary':'outline');
  if(e.state!=='published')row.append(setState('published','공개'));
  if(e.state==='published')row.append(setState('draft','비공개로 돌리기'));
  if(e.state!=='cancelled')row.append(setState('cancelled','취소',(e.taken?'신청한 '+e.taken+'명에게는 따로 알려 주셔야 합니다. ':'')+(e.fee_krw>0?'입금을 마친 분은 전액 환불 대상으로 "환불 송금 처리"에 올라갑니다. ':'')+'취소할까요?'));
  {const adult=Number(e.min_age??19)>=19;row.append(button(adult?'대상: 전 연령으로':'대상: 만 19세 이상으로',async()=>{try{await api('/admin/program/'+e.id,{method:'PUT',body:{min_age:adult?0:19}});e.min_age=adult?0:19;m2.textContent='대상 나이를 '+(adult?'전 연령':'만 19세 이상')+'으로 바꿨습니다. 새로고침하면 목록에 반영됩니다.'}catch(err){m2.textContent=errorText(err)}},'outline'))}
  row.append(button('신청자 보기',async()=>{try{const r=await api('/admin/program/'+e.id+'/rsvps');m2.textContent=(r.rsvps||[]).filter(x=>x.status!=='cancelled').map(x=>x.display_name+(x.paid===false?'(입금 대기)':x.paid?'(입금 완료)':'')).join(', ')||'아직 신청자가 없습니다.'}catch(err){m2.textContent=errorText(err)}}));
  card.append(row,m2);box.append(card);
 }
 h.append(box);
}
async function showRefundsAdmin(h){
 const box=text('section','','member-card');box.dataset.refundAdmin='1';box.append(text('h3','환불 송금 처리 · 운영자 전용'));
 paragraph(box,'① 상대가 7일 안에 결제하지 않아 연결이 취소된 청구서, ② 회원이 7일 안에 신청한 구독권 청약철회에 대해 돌려드릴 금액입니다. 돈은 자동으로 나가지 않습니다. 은행 앱에서 원래 입금한 계좌로 직접 송금한 뒤, 송금 거래번호를 입력해 "환불 완료"로 기록하세요.');
 try{
  const d=await api('/bank/admin/refunds');
  const done=(d.refunds||[]).filter(r=>r.status==='refunded').length;
  box.append(statTiles([['환불할 건',d.pending+'건'],['환불 합계',money(d.pending_krw||0)],['처리 완료',done+'건']]));
  if(!d.pending)paragraph(box,'지금은 환불할 건이 없습니다.');
  for(const r of d.refunds||[]){
   const card=text('article','','mini-card');
   card.append(text('p',(r.reason?'['+(REFUND_REASON[r.reason]||'환불')+'] ':'[청구서] ')+(r.email||'회원')+' · '+money(r.amount_krw)+' · '+(INVOICE_STATUS[r.status]||r.status)));
   paragraph(card,'원 결제 주문 '+(r.order_reference||'-')+' · 입금 거래번호 '+(r.paid_trace||'-')+(r.paid_at?' · 입금 '+r.paid_at.slice(0,10):''));
   if(r.status==='refunded'){paragraph(card,'송금 거래번호 '+r.refund_trace+' · '+(r.refunded_at||'').slice(0,16).replace('T',' ')+' 완료');box.append(card);continue}
   paragraph(card,'지급 기한: '+refundDeadline(r.refund_due_at)+'까지(3영업일)');
   if(r.self){paragraph(card,'본인 청구서는 다른 운영자가 처리해야 합니다.');box.append(card);continue}
   const field=text('label','송금 거래번호','field'),input=document.createElement('input');
   input.type='text';input.maxLength=100;input.placeholder='은행 앱의 이체 거래번호 또는 메모(계좌번호 입력 금지)';field.append(input);card.append(field);
   const msg=text('p','','status-text');
   card.append(button('송금 완료로 기록',async()=>{
    const trace=input.value.trim();
    if(trace.length<4){msg.textContent=errorText({message:'refund_trace_required'});return}
    if(!confirm(money(r.amount_krw)+'을 '+(r.email||'회원')+'님 입금 계좌로 송금하셨습니까? 기록 후에는 되돌릴 수 없습니다.'))return;
    try{await api('/bank/admin/refunds/'+(r.reason?'order/':'')+r.id+'/complete',{method:'POST',body:{refund_trace:trace}});msg.textContent='환불 완료로 기록했습니다.';input.disabled=true}
    catch(e){msg.textContent=errorText(e)}
   },'primary'),msg);
   box.append(card);
  }
 }catch(e){if(e?.status===403)notice(box,'입금 확인 권한이 있는 운영자만 볼 수 있습니다.');else notice(box,errorText(e))}
 h.append(box);
}
async function showMembersAdmin(h){
 const box=text('section','','member-card');box.append(text('h3','회원·가입 기록 · 운영자 전용'));
 paragraph(box,'가입 시도(시간·Google 계정)와 회원 상태입니다. 성인 확인은 신분증을 직접(대면·영상) 확인한 경우에만 처리하세요. 본인 계정은 처리할 수 없습니다.');
 try{
  const d=await api('/bank/admin/members');
  const reqs=d.adult_checks||[];
  const tmsg=text('p','','status-text');
  box.append(button('알림 테스트 메일 보내기',async()=>{try{await api('/bank/admin/alert-test',{method:'POST',body:{}});tmsg.textContent='joseph@ekodi.kr로 테스트 메일을 보냈습니다. 메일함을 확인해 주세요.'}catch(e){tmsg.textContent=e.message==='mail_not_configured'?'메일 발송 설정이 아직 없습니다. 이 화면의 요청 목록으로 확인해 주세요.':'테스트 메일을 보내지 못했습니다('+(e.message||'오류')+').'}}),tmsg);
  box.append(statTiles([['성인 확인 요청',reqs.length+'건'],['참여 회원',(d.members||[]).length+'명'],['성인 확인 완료',(d.members||[]).filter(m=>m.adult_verified_at).length+'명']]));
  if(reqs.length){box.append(text('h4','성인 확인 요청 · 연락해서 신분증을 확인한 뒤 처리하세요'));
   for(const q of reqs){const card=text('article','','mini-card');
    card.append(text('p',accountTag(q.email||q.user_id)+' · '+(ADULT_METHOD[q.method]||q.method)+' · 연락처 '+q.contact+(q.preferred_time?' · '+q.preferred_time:'')+' · '+localTime(q.created_at)));
    card.append(button('확인 완료로 처리',async()=>{
     const note=prompt('확인 메모(선택: 신분증 종류 등, 번호는 적지 마세요)')||'';
     try{await api('/bank/admin/members/'+q.user_id+'/adult-verify',{method:'POST',body:{method:q.method,note:note.slice(0,200)}});notice(card,'성인 확인을 기록했고 연락처를 지웠습니다.')}
     catch(e){notice(card,e.message==='operator_self_verification_forbidden'?'본인 계정은 처리할 수 없습니다.':errorText(e))}
    },'primary'));box.append(card)}
   box.append(text('h4','회원 목록'));
  }
  for(const m of d.members||[]){
   const card=text('article','','mini-card');
   card.append(text('h4',(m.email||m.user_id)+' · '+(m.status==='active'?'참여 중':m.status)));
   paragraph(card,'성인 확인: '+(m.adult_verified_at?m.adult_verified_at.slice(0,16).replace('T',' '):'미확인')+' · 유료회원: '+(m.paid_member_since?m.paid_member_since.slice(0,10):'아님'));
   if(!m.adult_verified_at&&m.status==='active'){
    const sel=document.createElement('select');
    for(const [v,l] of [['id_document_in_person','신분증 대면 확인'],['id_document_video','신분증 영상 확인'],['certified_provider','인증기관 결과 확인']])sel.append(new Option(l,v));
    card.append(sel,button('성인 확인 처리',async()=>{
     const note=prompt('확인 메모(선택, 200자)')||'';
     try{await api('/bank/admin/members/'+m.user_id+'/adult-verify',{method:'POST',body:{method:sel.value,note:note.slice(0,200)}});notice(card,'성인 확인을 기록했습니다.')}
     catch(e){notice(card,e.message==='operator_self_verification_forbidden'?'본인 계정은 처리할 수 없습니다.':errorText(e))}
    },'primary'));
   }
   box.append(card);
  }
  if(!(d.members||[]).length)paragraph(box,'아직 참여한 회원이 없습니다.');
  const log=document.createElement('details');log.append(Object.assign(document.createElement('summary'),{textContent:'최근 가입 시도 기록 '+(d.attempts||[]).length+'건'}));
  const LBL={enroll:'참여 동의 저장',enroll_failed:'참여 동의 실패',join_order:'가입비 주문',withdraw:'탈퇴'};
  for(const a of d.attempts||[])log.append(text('p',a.created_at.slice(0,19).replace('T',' ')+' · '+(a.email||'-')+' · '+(LBL[a.action]||a.action)+(a.detail?' · '+a.detail:''),'muted'));
  box.append(log);
 }catch(e){notice(box,e.status===403?'운영자 권한이 필요합니다.':errorText(e))}
 h.append(box);
}
async function showBankAdmin(h){
 const p=text('section','','member-card');p.append(text('h3','입금 확인 · 운영자 전용'));
 paragraph(p,'EKODI가 부여한 결제 운영 권한이 있어야 실제 내역을 볼 수 있습니다. 회원 입금 신고와 은행 명세를 직접 대조하세요.');
 h.append(p);
 try{
  const config=await api('/bank/admin/config');
  const detail=document.createElement('details');detail.className='member-card';
  const summary=document.createElement('summary');summary.textContent='입금 계좌·상품 금액 설정';
  detail.append(summary);
  paragraph(detail,'은행 계좌와 금액을 저장하면 결제 접수는 다시 비활성으로 돌아갑니다. 별도 운영 승인이 있어야 공개됩니다.');
  const bank=config.bank||{};
  const prices=new Map((config.plans||[]).map(x=>[x.code,x.amount_krw]));
  if(config.can_configure){
   const form=document.createElement('form');
   const field=(label,value='',type='text')=>{
    const wrapper=text('label',label,'field'),input=document.createElement('input');
    input.type=type;input.value=value===null||value===undefined?'':String(value);
    input.required=true;wrapper.append(input);form.append(wrapper);return input;
   };
   const bankName=field('은행명',bank.bank_name),number=field('계좌번호',bank.account_number),
    holder=field('예금주',bank.account_holder),
    community=field('행사 참여 구독 금액(원)',prices.get('community'),'number'),
    consulting=field('선택형 컨설팅 구독 금액(원)',prices.get('consulting'),'number');
   const tier90=field('동행 90일 구독 금액(원)',prices.get('community_90'),'number');
   const tier365=field('동행 연간 구독 금액(원)',prices.get('community_365'),'number');
   const msg=text('p','','status-text');
   form.append(button('설정 저장(결제접수 비활성)',async()=>{
    const amount=input=>input.value.trim()===''?null:Number(input.value);
    const request={
      bank_name:bankName.value.trim(),account_number:number.value.trim(),account_holder:holder.value.trim(),
      community_amount_krw:amount(community),consulting_amount_krw:amount(consulting),
      tier_prices:{community_90:amount(tier90),community_365:amount(tier365)}
    };
    if(!confirm('은행 계좌·요금 설정을 저장합니까? 결제 접수는 별도 승인이 있을 때까지 비활성 상태로 유지됩니다.'))return;
    try{await api('/bank/admin/config',{method:'PUT',body:request});
     msg.textContent='저장됐습니다. 실제 결제 접수는 별도 승인 전까지 비활성입니다.';
    }catch(e){msg.textContent=errorText(e)}
   },'primary'),msg);detail.append(form);
  }else{
   paragraph(detail,'은행 계좌와 요금의 수정 권한은 최고관리자가 별도로 부여합니다.');
   paragraph(detail,[bank.bank_name,bank.account_number,bank.account_holder].filter(Boolean).join(' · ')||'은행 계좌 미설정');
  }
  p.append(detail);
  if(config.can_verify!==true)paragraph(p,'조회 권한은 있으나 입금 승인 권한은 없습니다.');
  const findBox=text('section','','member-card');
  findBox.append(text('h4','결제고유번호로 입금 내역 조회'));
  const lookup=document.createElement('input');lookup.type='text';
  lookup.maxLength=36;lookup.placeholder='EDH-...';lookup.setAttribute('aria-label','결제고유번호');
  const lookupResult=text('div','','');
  findBox.append(lookup,button('고유번호 조회',async()=>{
   lookupResult.replaceChildren();
   const reference=lookup.value.trim().toUpperCase();
   if(!/^EDH-[A-F0-9]{32}$/.test(reference)){notice(lookupResult,'정확한 결제고유번호를 입력하세요.');return}
   try{
    const r=await api('/bank/admin/orders/'+reference);
    const row=r.order;
    lookupResult.append(text('h4',row.reference),text('p',
      '상품: '+(row.plan_code==='consulting'?'컨설팅':'행사 참여')+
      ' · '+money(row.amount_krw)+' · '+(stateLabel[row.status]||row.status)));
    paragraph(lookupResult,'회원 신고: '+(row.reported_paid_at||'없음')+
      ' / 관리자 확인: '+(row.verified_at||'미확인')+
      ' / 회원 확인: '+(row.member_acknowledged_at||'미확인'));
    if(row.status==='reported_paid'&&config.can_verify===true){
     const trace=document.createElement('input');trace.maxLength=100;trace.placeholder='은행 명세 거래번호';
     trace.setAttribute('aria-label','은행 명세 거래번호');
     lookupResult.append(trace,button('조회한 고유번호의 입금 승인',async()=>{
      if(trace.value.trim().length<4){notice(lookupResult,'은행 명세 거래번호를 입력하세요.');return}
      if(!confirm('이 고유번호의 입금과 금액을 은행 거래내역으로 확인했습니까?'))return;
      try{await api('/bank/admin/orders/'+reference+'/review',{
        method:'POST',body:{decision:'verified',bank_trace:trace.value.trim()}});
       location.reload();
      }catch(e){notice(lookupResult,errorText(e))}
     },'primary'));
    }
   }catch(e){notice(lookupResult,errorText(e))}
  }),lookupResult);
  p.append(findBox);
  const data=await api('/bank/admin/orders');
  if(!(data.orders||[]).length){paragraph(p,'확인할 주문이 없습니다.');return}
  for(const row of data.orders){
   const card=text('article','','mini-card');
   card.append(text('h4','결제고유번호 '+row.reference));
   paragraph(card,'상품: '+({sub_1d:'구독권 1일',sub_10d:'구독권 10일',sub_20d:'구독권 20일',sub_30d:'구독권 1달',request_fee:'요청·수락 청구서',event_fee:'행사·모임 참가비',consulting:'선택형 컨설팅'}[row.plan_code]||'행사 참여')+' / '+money(row.amount_krw)+(row.email?' · '+row.email:''));
   paragraph(card,'상태: '+(stateLabel[row.status]||row.status));
   paragraph(card,'회원 입금 신고: '+(row.reported_paid_at||'없음'));
   paragraph(card,'관리자 확인: '+(row.verified_at||'미확인')+' / 회원 재확인: '+(row.member_acknowledged_at||'미확인'));
   if(row.status==='reported_paid'){
    const trace=document.createElement('input');trace.type='text';trace.maxLength=100;trace.placeholder='실제 은행 명세 거래번호';trace.setAttribute('aria-label','은행 명세 거래번호');
    const reason=document.createElement('input');reason.type='text';reason.maxLength=200;reason.placeholder='반려 사유';reason.setAttribute('aria-label','반려 사유');
    card.append(trace,button('실제 입금 확인·구독 승인',async()=>{
     if(trace.value.trim().length<4){notice(card,'은행 명세 거래번호를 입력하세요.');return}
     if(!confirm('실제 은행 거래내역과 금액을 확인했습니까? 승인 후 구독 권한이 부여됩니다.'))return;
     try{await api('/bank/admin/orders/'+row.reference+'/review',{method:'POST',body:{decision:'verified',bank_trace:trace.value.trim()}});
      location.reload()}
     catch(e){notice(card,errorText(e))}
    },'primary'),reason,button('입금 내역 반려',async()=>{
     if(!confirm('입금 신고를 반려하시겠습니까?'))return;
     try{await api('/bank/admin/orders/'+row.reference+'/review',{method:'POST',body:{decision:'rejected',reason:reason.value.trim()}});
      location.reload()}
     catch(e){notice(card,errorText(e))}
    }));
   }
   p.append(card);
  }
 }catch(e){notice(p,e?.status===403?'운영 권한이 없습니다.':errorText(e))}
}
const REPORT_STATUS={open:'접수',under_review:'검토 중',resolved:'조치 완료',dismissed:'기각'};
const REPORT_CATEGORY={harassment:'괴롭힘',fake_profile:'허위 프로필',spam:'스팸',safety:'안전 위협',other:'기타'};
async function showReportModeration(h){
 const panel=text('section','','member-card');panel.append(text('h3','신고 처리'));
 paragraph(panel,'본인이 신고했거나 신고 대상인 건은 처리할 수 없습니다. 조치 완료·기각에는 처리 사유가 필요하며 모든 처리는 감사 기록에 남습니다.');
 const tabs=text('div','','actions'),list=text('div','');
 panel.append(tabs,list);
 let loaded=false;
 async function load(status){
  list.replaceChildren(text('p','불러오는 중…','status-text'));
  try{
   const data=await api('/admin/reports/'+status);loaded=true;
   list.replaceChildren();
   if(!(data.reports||[]).length){paragraph(list,REPORT_STATUS[status]+' 상태의 신고가 없습니다.');return}
   for(const r of data.reports){
    const card=text('article','','mini-card');
    card.append(text('h4',(REPORT_CATEGORY[r.category]||r.category)+' · '+REPORT_STATUS[r.status]));
    card.append(text('p','신고자: '+r.reporter.name+' ('+r.reporter.ref+') → 대상: '+r.target.name+' ('+r.target.ref+')','muted'));
    card.append(text('p','접수: '+new Date(r.created_at).toLocaleString('ko-KR'),'muted'));
    if(r.details)card.append(text('p',r.details));
    if(r.resolution_note)card.append(text('p','처리 사유: '+r.resolution_note,'muted'));
    const feedback=text('p','','status-text');
    if(r.reporter.self||r.target.self){card.append(text('p','본인 관련 신고라 처리할 수 없습니다.','status-text'));list.append(card);continue}
    if(r.status==='open'||r.status==='under_review'){
     const label=text('label','처리 사유(조치 완료·기각 시 필수, 500자 이내)','field'),note=document.createElement('textarea');
     note.maxLength=500;note.rows=2;label.append(note);card.append(label);
     const act=async(next)=>{
      if(next!=='under_review'&&note.value.trim().length<2){feedback.textContent='처리 사유를 입력하세요.';return}
      if(!confirm('이 신고를 「'+REPORT_STATUS[next]+'」로 처리합니까?'))return;
      try{await api('/admin/reports/'+r.id+'/review',{method:'POST',body:{status:next,...(note.value.trim()?{note:note.value.trim()}:{})}});
       feedback.textContent='처리했습니다.';await load(status)}
      catch(e){feedback.textContent=e?.status===409?'이미 다른 운영자가 처리한 신고입니다.':errorText(e)}
     };
     const row=text('div','','actions');
     if(r.status==='open')row.append(button('검토 시작',()=>act('under_review'),'outline'));
     row.append(button('조치 완료',()=>act('resolved'),'primary'),button('기각',()=>act('dismissed'),'outline'));
     card.append(row);
    }
    card.append(feedback);list.append(card);
   }
  }catch(e){
   if((e?.status===403||e?.status===503)&&!loaded){panel.remove();return}
   list.replaceChildren(text('p',errorText(e),'status-text'));
  }
 }
 for(const status of Object.keys(REPORT_STATUS))tabs.append(button(REPORT_STATUS[status],()=>load(status),'outline'));
 h.append(panel);await load('open');
}
async function showEventPricing(h){
 try{
  const result=await api('/admin/events');
  const panel=text('section','','member-card');panel.append(text('h3','행사별 참가비 정책'));
  paragraph(panel,'행사 참가비는 무료 또는 개별 금액으로 설정할 수 있습니다. 유료 참가비 입금 검증 기능을 개통하기 전까지 유료 신청은 차단됩니다.');
  if(!(result.events||[]).length)paragraph(panel,'가격을 설정할 등록 행사가 없습니다.');
  for(const event of result.events||[]){
   const row=text('article','','mini-card');row.append(text('h4',event.title));
   const label=text('label','참가비(원)','field'),input=document.createElement('input');
   input.type='number';input.min='0';input.max='1000000';input.step='100';input.value=String(event.fee_krw||0);label.append(input);
   const noticeText=text('p','','status-text');
   row.append(label,button('참가비 저장',async()=>{
    const price=Number(input.value);
    if(!Number.isInteger(price)||price<0||price>1000000){noticeText.textContent='0원부터 100만원까지 입력하세요.';return}
    if(!confirm('해당 행사의 참가비를 변경합니까? 기존 참가 신청자가 있으면 변경되지 않습니다.'))return;
    try{await api('/admin/events/'+event.id+'/fee',{method:'PUT',body:{fee_krw:price}});noticeText.textContent='행사 참가비를 저장했습니다.'}
    catch(e){noticeText.textContent=errorText(e)}
   },'outline'),noticeText);panel.append(row);
  }
  h.append(panel);
 }catch(e){if(e?.status!==403)notice(h,'행사 참가비 관리 연결을 확인해 주세요.')}
}
async function showAllPricing(h){
 try{
  const data=await api('/bank/admin/catalog');const box=text('section','','member-card');
  box.append(text('h3','가격정책 · 메시지권·기간권·컨설팅'));
  paragraph(box,'가격 변경 즉시 판매는 중단되며 법률 검토와 정식 개통 전에는 결제할 수 없습니다.');
  for(const plan of data.products||[]){
   const field=text('label',plan.title,'field'),value=document.createElement('input');
   value.type='number';value.min='4900';value.max='200000';value.step='100';value.value=String(plan.amount_krw);
   const msg=text('p','','status-text');field.append(value);
   field.append(button('가격 저장',async()=>{
    try{await api('/bank/admin/catalog/'+plan.code,{method:'PUT',body:{amount_krw:Number(value.value)}});msg.textContent='저장 완료 · 판매 중지'}catch(e){msg.textContent=errorText(e)}
   }),msg);box.append(field);
  }
  h.append(box);
 }catch(e){if(e?.status===403)notice(h,'가격관리 역할이 발급되지 않았습니다.');else notice(h,'가격관리 설정을 불러오지 못했습니다.')}
}
// AUTH-RETURN-CONTINUITY-001 v1.27.4: after login the page must visibly confirm who is signed in,
// and a prelaunch gate must never read like a login failure.
// 카카오·네이버 등으로 로그인한 계정의 내부 주소(identity+kakao.…@ekodi.kr)는 읽기 좋은 이름으로 보여 준다.
function friendlyEmail(email){const m=String(email||'').match(/^identity\+([a-z]+)\./i);if(!m)return email||'';const n={kakao:'카카오',naver:'네이버',daum:'다음',apple:'Apple',google:'Google'}[m[1].toLowerCase()]||m[1];return n+' 로그인 계정'}
// 운영 화면용: 카카오 등 내부 주소는 구분할 수 있게 짧은 식별 꼬리를 붙인다.
function accountTag(email){const m=String(email||'').match(/^identity\+[a-z]+\.([0-9a-f]{6})/i);return friendlyEmail(email)+(m?' · '+m[1]:'')}
function accountLabel(){const u=state.session?.user||{};const name=u.user_metadata?.full_name||u.user_metadata?.name;return String((typeof name==='string'&&name.trim())?name.trim():(friendlyEmail(u.email)||'EKODI 회원')).slice(0,60)}
function showSignedInAccount(){
 document.querySelectorAll('[data-guest-nav]').forEach(link=>{link.hidden=false;link.textContent=accountLabel()+' 님';link.href='/singles/my';link.dataset.signedIn='1';link.setAttribute('aria-label','로그인됨 · '+accountLabel())});
}
function accountCard(h){
 const box=text('section','','member-card');box.dataset.signedInAccount='1';
 box.append(text('h3','로그인 완료'));
 const email=state.session?.user?.email;
 const shown=friendlyEmail(email);paragraph(box,accountLabel()+(shown&&shown!==accountLabel()?' ('+shown+')':'')+' 계정으로 로그인되어 있습니다.');
 box.append(button('로그아웃',async()=>{try{await state.client?.auth?.signOut({scope:'local'})}catch{}location.replace(location.pathname+location.search)},'outline'));
 h.append(box);
}
async function signedIn(status){
 showSignedInAccount();
 if(!status?.onboarding_enabled){
  $('serviceStage').textContent='로그인 완료 · 회원서비스 개통 준비 중';
  const h=holder();accountCard(h);
  notice(h,'로그인은 정상적으로 완료되었습니다. 동행 회원서비스(회원가입·프로필·행사·메시지·결제)는 운영 개통 전이라 아직 열리지 않았습니다. 개통되면 이 화면에서 바로 이어서 이용할 수 있습니다.');
  return;
 }
 document.querySelectorAll('[data-guest-nav]').forEach(link=>{link.hidden=true});
 $('serviceStage').textContent='로그인 완료';
 await readSubscription();
 if(status.social_enabled)await loadPricing();
 // 유료회원 모델: 유료회원 전용 메뉴(동행 찾기·메시지·내 프로필)는 유료회원에게만 보인다.
 const paidOnlyHidden=state.paidModel&&!state.paid;
 document.querySelectorAll('[data-member-nav]').forEach(link=>{link.hidden=link.hasAttribute('data-paid-nav')&&paidOnlyHidden});
 const subLink=document.querySelector('a[href="/singles/subscribe"]');
 if(subLink&&state.paidModel)subLink.textContent=state.paid?'구독·청구서':'동행 안내·가입';
 if(state.paidModel){
  $('serviceStage').textContent=state.paid?'유료회원':'무료회원 · 서비스 안내';
  if(page==='/subscribe')$('sectionTitle').textContent=state.paid?'구독·청구서':'동행 안내·가입';
  const acct=document.querySelector('a.account[data-member-nav]');if(acct&&!state.paid)acct.textContent='내 정보';
 }
 const h=holder();accountCard(h);
 if(state.pilotOnly){showPilotOnly(h);return}
 if(!status.social_enabled&&page!=='/my')notice(h,'기능 구현을 검증하는 중입니다. 별도 권한 및 안전 검사가 완료되면 열립니다.');
 if(page==='/my')startConsent(h);
 else if(page==='/events')await showEvents(h,'event');
 else if(page==='/groups')await showEvents(h,'group');
 else if(paidOnlyHidden&&['/discover','/messages'].includes(page)){notice(h,'유료회원 전용 메뉴입니다.');showGuide(h);await showJoin(h);}
 else if(page==='/discover')await showDiscover(h);
 else if(page==='/messages')await showMessages(h);
 else if(page==='/subscribe'&&state.paidModel){if(state.paid)await showPaidWallet(h);else{showGuide(h);await showJoin(h);}await showWithdrawals(h);}
 else if(page==='/subscribe'){await showWallet(h);await showSubscription(h);}
 else if(page==='/admin'){if(!await operatorGate(h))return;await showInvitesAdmin(h);await showProgramAdmin(h);await showOwnerProposals(h);await showRefundsAdmin(h);await showMembersAdmin(h);await showBankAdmin(h);await showEventPricing(h);await showReportModeration(h);await showAllPricing(h);}
 else {paragraph(h,'반갑습니다. 나의 프로필, 공개 행사, 동행 찾기를 살펴보세요.');const row=text('div','','actions');for(const [name,href] of [['프로필 등록','/singles/my'],['공개 행사','/singles/events'],['동행 찾기','/singles/discover']]){const a=text('a',name,'outline');a.href=href;row.append(a)}h.append(row)}
}
// AUTH-RETURN-CONTINUITY-001 v1.27.5: a signed-in person is never shown a login entry or sent to login again.
// A stored EKODI session is detected synchronously so no login button flashes before the session check.
function storedSession(){
 try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)||'';if(!/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(key))continue;let v=null;try{v=JSON.parse(localStorage.getItem(key)||'null')}catch{continue}const s=v?.currentSession||v?.session||v;if(s?.user?.id&&(s?.refresh_token||Number(s?.expires_at||0)*1000>Date.now()))return true}}catch{}
 return false;
}
function hideLoginEntries(){document.querySelectorAll('[data-guest-nav]').forEach(link=>{if(!link.dataset.signedIn)link.hidden=true});document.querySelectorAll('[data-donghaeng-login]').forEach(b=>b.remove())}
// SINGLES-COMMUNITY-MEETINGS-001 (2026-12-10): 에코디교회·에코디선교회의 공개 정기모임을 읽기 전용으로 가져와
// 동행 디자인으로 보여 준다. 원 사이트로 이동시키는 링크는 만들지 않고, 공개 일정 정보(날짜·시간·장소·제목)만 쓴다.
const COMMUNITY_MEETINGS_SOURCE='/ekodichurch/board/api/shared-schedules';
const COMMUNITY_MEETING_ORDER={'recurring-meeting':0,'recurring-worship':1,'recurring-prayer':2};
const COMMUNITY_MEETING_NOTE={'recurring-meeting':'말씀을 함께 읽고 이야기 나눈 뒤 식사로 교제합니다.','recurring-worship':'함께 예배하며 한 주를 시작합니다.','recurring-prayer':'현장과 온라인 라이브로 함께 기도합니다.'};
//<community-meetings-picker>
function pickCommunityMeetings(data,today){
 if(!data||data.ok!==true||data.mode!=='published-read-only'||!Array.isArray(data.items))return [];
 const seen=new Set(),out=[];
 const rows=data.items.filter(i=>i&&['ekodichurch','ekodimission'].includes(i.source)&&
  /^\d{4}-\d{2}-\d{2}$/.test(i.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time)&&i.date>=today&&
  Object.prototype.hasOwnProperty.call(COMMUNITY_MEETING_ORDER,i.kind)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 for(const i of rows){
  const key=i.source+'|'+i.kind;if(seen.has(key))continue;seen.add(key);
  out.push({source:i.source,sourceLabel:i.source==='ekodimission'?'에코디선교회':'에코디교회',kind:i.kind,
   title:String((i.kind==='recurring-meeting'?'토요모임 · ':'')+(i.title||'정기모임')).slice(0,80),
   date:i.date,time:i.time,venue:String(i.venue||'에코디교회').slice(0,80)});
 }
 return out.sort((a,b)=>COMMUNITY_MEETING_ORDER[a.kind]-COMMUNITY_MEETING_ORDER[b.kind]);
}
//</community-meetings-picker>
function seoulToday(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());return p}
function meetingWhen(m){const d=new Date(m.date+'T'+m.time+':00+09:00');return d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'numeric',minute:'2-digit'})}
function meetingBadge(m){const d=new Date(m.date+'T12:00:00+09:00');const b=text('div','','date-badge');b.setAttribute('aria-hidden','true');
 b.append(text('span',(d.getUTCMonth()+1)+'월'),text('strong',String(Number(m.date.slice(8,10)))),text('small',['일','월','화','수','목','금','토'][d.getUTCDay()]+'요일'));return b}
async function loadCommunityMeetings(){
 const root=document.querySelector('[data-community-meetings]');if(!root)return;
 const compact=root.dataset.communityMeetings==='compact';
 let items=[];
 try{const r=await fetch(COMMUNITY_MEETINGS_SOURCE,{headers:{accept:'application/json'},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000)});
  if(r.ok)items=pickCommunityMeetings(await r.json(),seoulToday())}catch{}
 if(!items.length)return;
 const box=text('div','','member-card program community-program');
 box.append(text('p','REGULAR GATHERINGS','eyebrow'),text('h3',compact?'이번 주 정기모임':'함께하는 정기모임'));
 paragraph(box,'에코디교회·에코디선교회의 정기모임에 동행 회원도 누구나 자유롭게 함께할 수 있습니다. 일정은 두 공동체의 공개 일정을 그대로 가져와 보여 드립니다.');
 const grid=text('div','','program-grid');
 for(const m of (compact?items.slice(0,3):items)){
  const card=text('article','','program-card community-card');card.dataset.meetingKind=m.kind;card.append(meetingBadge(m));
  const body=text('div','','program-body');const meta=text('p','','program-meta');meta.append(text('span',m.sourceLabel,'pill'),text('span','정기','pill pill-on'));
  body.append(meta,text('h4',m.title),text('p',meetingWhen(m),'program-when'),text('p','장소 · '+m.venue,'program-seats'));
  if(!compact&&COMMUNITY_MEETING_NOTE[m.kind])body.append(text('p',COMMUNITY_MEETING_NOTE[m.kind],'program-summary'));
  card.append(body);grid.append(card);
 }
 box.append(grid);
 if(!compact)box.append(text('p','처음 오시는 분도 환영합니다. 참석은 각자의 자유이며, 동행 운영자가 특정 상대를 소개하거나 짝지어 드리지 않습니다.','muted'));
 else{const a=text('a','정기모임 모두 보기','outline');a.href='/singles/groups';box.append(a)}
 root.replaceChildren(box);root.hidden=false;
}
async function main(){
 // Clear one-time credentials before any async work or feature flag checks.
 // The token remains only in memory for the current authentication attempt.
 const fragment=new URLSearchParams(location.hash.slice(1));
 const tokenHash=fragment.get('ekodi_token');
 const tokenType=fragment.get('ekodi_type')||'email';
 if(tokenHash)history.replaceState(null,'',location.pathname+location.search);
 const resuming=Boolean(tokenHash)||storedSession();
 loadCommunityMeetings().catch(()=>{});
 if(resuming){hideLoginEntries();$('serviceStage').textContent='로그인 확인 중';}
 else showGuest();
 let status;
 try{status=await fetch('/singles/api/status',{cache:'no-store'}).then(r=>r.json())}
 catch{if(resuming)$('serviceStage').textContent='연결 점검 중';return}
 state.status=status;
 const prelaunchAdmin=page==='/admin'&&status?.admin_preparation_enabled===true&&status?.onboarding_enabled===false;
 // Public first-party EKODI identity settings are the same as the canonical auth hub.
 // Only the publishable browser key is used; membership and payment remain server-gated.
 const identityUrl=status?.auth?.supabase_url||'https://renzehysxirjilvdxacv.supabase.co';
 const identityKey=status?.auth?.publishable_key||'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
 if(!identityUrl||!identityKey)return;
 if(typeof window.supabase?.createClient!=='function'){
  const ready=await new Promise(resolve=>{
   const script=document.createElement('script');script.src=SUPABASE_JS.src;script.integrity=SUPABASE_JS.integrity;script.crossOrigin='anonymous';
   script.async=true;script.addEventListener('load',()=>resolve(typeof window.supabase?.createClient==='function'),{once:true});
   script.addEventListener('error',()=>resolve(false),{once:true});document.head.append(script);
  });
  if(!ready){$('serviceStage').textContent='로그인 모듈 점검 중';return}
 }
 state.client=window.supabase.createClient(identityUrl,identityKey,
 {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 // Existing EKODI community bridge uses a short-lived OTP hash in the fragment.
 if(tokenHash){
  try{await state.client.auth.verifyOtp({token_hash:tokenHash,type:tokenType});}catch{}
 }
 const {data}=await state.client.auth.getSession();
 state.session=data?.session;
 if(!state.session){if(resuming)showGuest();return}
 if(prelaunchAdmin){
  showSignedInAccount();
  $('serviceStage').textContent='로그인 완료 · 운영 준비';
  const h=holder();accountCard(h);
  notice(h,'회원가입·메시지·결제는 아직 중단돼 있습니다. 별도 권한이 확인된 관리자만 가격을 수정할 수 있습니다.');
  await showAllPricing(h);
  return;
 }
 await signedIn(status);
}
main().catch(()=>{$('serviceStage').textContent='연결 점검 중'});
})();
