import { EKODI_USER_FOOTER } from './config/user-footer.js';
// EKODI 동행: pastel community UI + fail-closed subscription and identity boundaries.
const PREFIX='/singles';
const PUBLIC_PAGES=new Set(['','/','/groups','/events','/discover','/messages','/my','/subscribe','/admin','/privacy']);
const PRIVATE_PATHS=new Set(['/discover','/messages','/my','/events','/groups','/subscribe','/admin']);
const SAFE_METHODS=new Set(['GET','HEAD']);
function headers(type='text/html; charset=utf-8',isPrivate=false,csp=null){
 const h=new Headers({'content-type':type,'cache-control':isPrivate?'private, no-store':'public, max-age=60',
 'referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY',
 'permissions-policy':'camera=(), microphone=(), geolocation=()',
 'content-security-policy':csp||"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'; upgrade-insecure-requests",
 'x-ekodi-singles-stage':'social-gated'});
 if(isPrivate)h.set('x-robots-tag','noindex, nofollow, noarchive');return h;
}
function json(data,status=200,isPrivate=true){return new Response(JSON.stringify(data),{status,headers:headers('application/json; charset=utf-8',isPrivate)})}
function html(body,{privateContent=false,status=200,head=false,csp=null}={}){return new Response(head?null:body,{status,headers:headers('text/html; charset=utf-8',privateContent,csp)})}
function pathAfterSingles(pathname){if(pathname===PREFIX)return '';if(!pathname.startsWith(PREFIX+'/'))return null;return pathname.slice(PREFIX.length).replace(/\/+$/,'')||'/'}
export function isSinglesRoute(pathname){return pathAfterSingles(String(pathname||''))!==null}
function enabled(env){return env?.SINGLES_M1_ENABLED==='true'&&Boolean(env?.SINGLES_API_URL)&&Boolean(env?.SUPABASE_URL)&&Boolean(env?.SUPABASE_PUBLISHABLE_KEY)}
function socialEnabled(env){return enabled(env)&&env?.SINGLES_SOCIAL_ENABLED==='true'}
function paymentEnabled(env){return socialEnabled(env)&&env?.SINGLES_PAID_ACTIONS_ENABLED==='true'}
function bankEnabled(env){return socialEnabled(env)&&env?.SINGLES_BANK_TRANSFER_ENABLED==='true'}
function bankVerifyEnabled(env){return bankEnabled(env)&&env?.SINGLES_BANK_VERIFICATION_ENABLED==='true'}
// 본인확인기관(포트원 V2) 공개 식별자. 비밀키는 Edge에만 있다.
function identityConfig(env){
 const store=String(env?.SINGLES_PORTONE_STORE_ID||''),channel=String(env?.SINGLES_PORTONE_IDENTITY_CHANNEL_KEY||'');
 return /^store-[A-Za-z0-9-]{8,64}$/.test(store)&&/^channel-key-[A-Za-z0-9-]{8,64}$/.test(channel)?{provider:'portone',store_id:store,channel_key:channel}:null;
}
// 본인인증 창(포트원·인증사)을 띄우는 페이지에만 넓힌 보안 정책.
const VERIFY_CSP="default-src 'none'; script-src 'self' https://cdn.portone.io; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://*.portone.io; frame-src https://*.portone.io https://*.inicis.com https://*.danal.co.kr; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://*.portone.io https://*.inicis.com https://*.danal.co.kr; object-src 'none'; upgrade-insecure-requests";
function verifyPage(){
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>본인인증 · EKODI 동행</title><link rel="stylesheet" href="/singles/styles.css"><script src="/singles/vendor/supabase-js-2.117.3.umd.js" integrity="sha384-BWcjm9OdFth9TbhCxZPdm+gAOUMAzQy9nmTs12ioXdCcbVnJaPMn+fMUoQCLt60R" crossorigin="anonymous" defer></script><script src="/singles/verify.js" defer></script></head><body class="romantic-inner"><header class="mast"><div class="mast-inner"><a class="logo" href="/singles"><strong>EKODI</strong><span>동행</span></a><nav aria-label="주요 메뉴"><a href="/singles/subscribe">동행 안내·가입</a></nav></div></header><main id="main" class="singles-privacy"><p class="eyebrow">EKODI · VERIFY</p><h1>성인 본인인증</h1><p>휴대폰 본인인증으로 만 19세 이상인지 확인합니다. 에코디는 이름·생년월일·전화번호를 저장하지 않고, 성인 확인 결과와 한 사람이 여러 계정을 만들지 못하게 하는 식별값(암호화)만 보관합니다.</p><p id="verifyStatus" class="notice" role="status">준비 중입니다…</p><p><button id="verifyStart" class="primary" type="button" hidden>휴대폰 본인인증 시작</button></p><p><a class="outline" href="/singles/subscribe">동행 안내·가입으로 돌아가기</a></p></main></body></html>';
}
function configuredOrigin(raw){try{const u=new URL(String(raw||''));return u.protocol==='https:'?u:null}catch{return null}}
function status(env){const active=enabled(env);
 // The Supabase publishable key is public; admin preparation still needs login and a separately provisioned operator capability.
 const prepReady=Boolean(configuredOrigin(env?.SINGLES_API_URL)&&configuredOrigin(env?.SUPABASE_URL)&&env?.SUPABASE_PUBLISHABLE_KEY);
 return{
 service:'ekodi-singles',name:'EKODI 동행',phase:active?'enrollment-preview':'preparing',
 onboarding_enabled:active,admin_preparation_enabled:prepReady,social_enabled:socialEnabled(env),paid_actions_enabled:paymentEnabled(env),
 matching_enabled:false,messaging_enabled:socialEnabled(env),messages_require_subscription:true,paid_brokerage_enabled:false,
 bank_transfer_enabled:bankEnabled(env),bank_verification_enabled:bankVerifyEnabled(env),consulting_optional:true,
 events:[],identity_provider:'ekodi',
 identity_verification:identityConfig(env),
 ...(active||prepReady?{auth:{supabase_url:env.SUPABASE_URL,publishable_key:env.SUPABASE_PUBLISHABLE_KEY}}:{})
}}
function allowApi(path,method){
 if(path==='/api/me'&&['GET','PUT'].includes(method))return ['/me',false];
 if(path==='/api/withdraw'&&method==='DELETE')return ['/withdraw',false];
 if(path==='/api/profile'&&['GET','PUT'].includes(method))return ['/profile',true];
 if(path==='/api/discover'&&method==='GET')return ['/discover',true];
 if(path==='/api/subscription'&&method==='GET')return ['/subscription',true];
 // 유료회원 모델(2026-10-28): 요금표·내 요금, 기간권 구매, 운영자 회원 목록·수동 성인 확인.
 if(path==='/api/pricing'&&method==='GET')return ['/pricing',true];
 if((path==='/api/identity/start'||path==='/api/identity/complete')&&method==='POST')return [path.slice(4),true];
 if(/^\/api\/passes\/pass_(?:1|10|20|30)d$/.test(path)&&method==='POST')return [path.slice(4),true];
 if(path==='/api/bank/admin/members'&&method==='GET')return ['/bank/admin/members',true];
 if(path==='/api/bank/adult-check'&&['GET','POST','DELETE'].includes(method))return ['/bank/adult-check',true];
 if(path==='/api/bank/admin/alert-test'&&method==='POST')return ['/bank/admin/orders',true];
 // 2026-10-31 후불 청구서·운영 제안(소유자 승인).
 if(/^\/api\/bank\/invoices\/[0-9a-f-]{36}\/order$/i.test(path)&&method==='POST')return [path.slice(4),true];
 if(path==='/api/bank/admin/proposals'&&method==='GET')return ['/bank/admin/proposals',true];
 if(path==='/api/bank/admin/ops/review'&&method==='POST')return ['/bank/admin/ops/review',true];
 if(/^\/api\/bank\/admin\/proposals\/[0-9a-f-]{36}\/decide$/i.test(path)&&method==='POST')return [path.slice(4),true];
 if(/^\/api\/bank\/admin\/members\/[0-9a-f-]{36}\/adult-verify$/i.test(path)&&method==='POST')return [path.slice(4),true];
 // H3 환불 송금 처리(운영자 can_verify).
 if(path==='/api/bank/admin/refunds'&&method==='GET')return ['/bank/admin/refunds',true];
 if(/^\/api\/bank\/admin\/refunds\/[0-9a-f-]{36}\/complete$/i.test(path)&&method==='POST')return [path.slice(4),true];
 if(/^\/api\/bank\/admin\/refunds\/order\/EDH-[A-F0-9]{32}\/complete$/.test(path)&&method==='POST')return [path.slice(4),true];
 for(const [endpoint,methods] of [
  ['/api/bank/plans',['GET']],['/api/bank/wallet',['GET']],['/api/bank/orders',['GET','POST']],
  ['/api/bank/admin/orders',['GET']],['/api/bank/admin/config',['GET','PUT']],['/api/bank/admin/catalog',['GET']],['/api/bank/admin/brokerage-readiness',['GET','PUT']],['/api/bank/consulting/requests',['GET','POST']]]){
   if(path===endpoint&&methods.includes(method))return [path.slice(4),true];
 }
 if(/^\/api\/bank\/admin\/catalog\/[a-z][a-z0-9_]{2,49}$/.test(path)&&method==='PUT')return [path.slice(4),true];
 const exactReceipt=path.match(/^\/api\/bank\/(?:admin\/)?orders\/(EDH-[A-F0-9]{32})$/);
 if(exactReceipt&&method==='GET')return [path.slice(4),true];
 const memberCheck=path.match(/^\/api\/bank\/orders\/(EDH-[A-F0-9]{32})\/(report|acknowledge|withdraw)$/);
 if(memberCheck&&method==='POST')return [path.slice(4),true];
 const adminCheck=path.match(/^\/api\/bank\/admin\/orders\/(EDH-[A-F0-9]{32})\/review$/);
 if(adminCheck&&method==='POST')return [path.slice(4),true];
 if(path==='/api/events'&&method==='GET')return ['/events',true];
 // 2026-11-01 행사·모임 운영(설정 권한)과 초대 명단(소유자).
 if(path==='/api/admin/program'&&['GET','POST'].includes(method))return ['/admin/program',true];
 if(/^\/api\/admin\/program\/[0-9a-f-]{36}$/i.test(path)&&method==='PUT')return [path.slice(4),true];
 if(/^\/api\/admin\/program\/[0-9a-f-]{36}\/rsvps$/i.test(path)&&method==='GET')return [path.slice(4),true];
 if(path==='/api/bank/admin/invites'&&['GET','POST'].includes(method))return ['/bank/admin/invites',true];
 if(/^\/api\/bank\/admin\/invites\/[0-9a-f-]{36}$/i.test(path)&&method==='DELETE')return [path.slice(4),true];
 if(path==='/api/admin/events'&&method==='GET')return ['/admin/events',true];
 if(/^\/api\/admin\/events\/[0-9a-f-]{36}\/fee$/i.test(path)&&method==='PUT')return [path.slice(4),true];
 if(/^\/api\/admin\/reports\/(?:open|under_review|resolved|dismissed)$/.test(path)&&method==='GET')return [path.slice(4),true];
 if(/^\/api\/admin\/reports\/[0-9a-f-]{36}\/review$/i.test(path)&&method==='POST')return [path.slice(4),true];
 if(path==='/api/requests'&&method==='GET')return ['/requests',true];
 const contactShare=path.match(/^\/api\/messages\/([0-9a-f-]{36})\/contact$/i);
 if(contactShare&&method==='POST')return ['/messages/'+contactShare[1]+'/contact',true];
 const patterns=[
  [/^\/api\/events\/([0-9a-f-]{36})$/i,['GET'],'/events/'],
  [/^\/api\/events\/([0-9a-f-]{36})\/rsvp$/i,['POST','DELETE'],'/events/', '/rsvp'],
  [/^\/api\/interests\/([0-9a-f-]{36})$/i,['POST'],'/interests/'],
  [/^\/api\/requests\/([0-9a-f-]{36})\/respond$/i,['POST'],'/requests/','/respond'],
  [/^\/api\/messages\/([0-9a-f-]{36})$/i,['GET','POST'],'/messages/'],
  [/^\/api\/blocks\/([0-9a-f-]{36})$/i,['POST'],'/blocks/'],
  [/^\/api\/reports\/([0-9a-f-]{36})$/i,['POST'],'/reports/']
 ];
 for(const [re,methods,prefix,suffix=''] of patterns){const m=path.match(re);if(m&&methods.includes(method))return[prefix+m[1]+suffix,true]}
 return null;
}
// 로그인 전 공개 목록(2027-01-01): 제목·날짜·지역·참가비·대상 나이만 고정 항목으로 내보낸다.
// 공개 키로 읽기 전용 함수(singles_public_events)만 부르며, 실패하면 빈 목록 대신 503을 돌려 준다.
async function publicEvents(env){
 if(!enabled(env)||!socialEnabled(env)||!configuredOrigin(env.SUPABASE_URL))return json({events:[]});
 try{
  const r=await fetch(new URL('/rest/v1/rpc/singles_public_events',env.SUPABASE_URL),{method:'POST',body:'{}',
   headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},signal:AbortSignal.timeout(8000)});
  const rows=r.ok?await r.json():null;
  if(!Array.isArray(rows))return json({error:'events_unavailable'},503);
  return json({events:rows.map(e=>({kind:e.kind,title:e.title,region:e.region,starts_at:e.starts_at,schedule_note:e.schedule_note,fee_krw:e.fee_krw,min_age:e.min_age}))});
 }catch{return json({error:'events_unavailable'},503)}
}
async function api(req,env,sub){
 if(sub==='/api/status'&&SAFE_METHODS.has(req.method))return json(status(env));
 if(sub==='/api/public'&&SAFE_METHODS.has(req.method))return json({description_only:true,events:[],groups:[]},200,false);
 if(sub==='/api/public/events'&&SAFE_METHODS.has(req.method))return publicEvents(env);
 if(!sub.startsWith('/api/'))return null;
 const route=allowApi(sub,req.method);if(!route)return json({error:'not_found'},404);
 // Permit ONLY operator-authorized licensing preparation before member enrollment launch.
 // Every request still requires a verified bearer and the Supabase operator capability.
 const adminPreparation=sub==='/api/bank/admin/brokerage-readiness'||
  (req.method==='GET'&&sub==='/api/bank/admin/catalog')||
  (req.method==='PUT'&&/^\/api\/bank\/admin\/catalog\/[a-z][a-z0-9_]{2,49}$/.test(sub));
 if(!enabled(env)&&!adminPreparation)return json({error:'singles_enrollment_not_launched'},503);
 const [targetPath,social]=route;
 if(social&&!socialEnabled(env)&&!adminPreparation)return json({error:'singles_social_not_launched'},503);
 // Writes for both event participation and *every* message (including replies)
 // require the central paid-actions release gate; reads and consent remain free.
 const paidWrite=req.method==='POST'&&Boolean(
  sub.match(/^\/api\/events\/[0-9a-f-]{36}\/rsvp$/i)||
  sub.match(/^\/api\/messages\/[0-9a-f-]{36}$/i)||
  sub.match(/^\/api\/messages\/[0-9a-f-]{36}\/contact$/i));
 if(paidWrite&&!paymentEnabled(env))return json({error:'paid_actions_not_launched'},503);
 if(sub==='/api/bank/orders'&&req.method==='POST'&&!bankEnabled(env))return json({error:'bank_collection_not_launched'},503);
 if(sub.match(/^\/api\/bank\/admin\/orders\/EDH-[A-F0-9]{32}\/review$/)&&!bankVerifyEnabled(env))return json({error:'bank_verification_not_launched'},503);
 if(!configuredOrigin(env.SINGLES_API_URL))return json({error:'singles_api_configuration_invalid'},503);
 const bearer=req.headers.get('authorization')||'';
 if(!/^Bearer [a-z0-9._-]{20,}$/i.test(bearer))return json({error:'unauthorized'},401);
 if(!SAFE_METHODS.has(req.method)){
  if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'invalid_origin'},403);
  if(req.method==='PUT'||req.method==='POST'){
   if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return json({error:'invalid_content_type'},415);
   if(Number(req.headers.get('content-length')||0)>(sub==='/api/profile'?12288:sub.startsWith('/api/admin/program')?20480:4096))return json({error:'payload_too_large'},413);
  }
 }
 const url=new URL(env.SINGLES_API_URL);url.pathname=url.pathname.replace(/\/+$/,'')+targetPath;url.search='';
 // 소유자 알림 테스트: 운영자 권한(Edge가 판정)을 확인한 뒤에만 테스트 메일을 보낸다.
 if(sub==='/api/bank/admin/alert-test'){
  const check=await fetch(new Request(url,{method:'GET',headers:{authorization:bearer,apikey:env.SUPABASE_PUBLISHABLE_KEY,'x-ekodi-service':'singles'},redirect:'manual'}));
  if(!check.ok)return json({error:check.status===403?'operator_capability_required':'unauthorized'},check.status===403?403:401);
  const r=await ownerAlert(env,'[에코디 동행] 알림 테스트','운영자 알림이 정상적으로 연결되었습니다.\n성인 확인 요청이 들어오면 이 주소로 알려 드립니다.\n\n운영 화면: https://ekodi.kr/singles/admin');
  return r.sent?json(r):json({...r,error:r.reason},503);
 }
 const result=await fetch(new Request(url,{method:req.method,headers:{authorization:bearer,apikey:env.SUPABASE_PUBLISHABLE_KEY,
  'content-type':'application/json','x-ekodi-service':'singles'},body:['POST','PUT'].includes(req.method)?req.body:undefined,redirect:'manual'}));
 const responseHeaders=headers('application/json; charset=utf-8',true);
 if(result.headers.get('retry-after'))responseHeaders.set('retry-after',result.headers.get('retry-after'));
 // 성인 확인 요청이 접수되면 소유자에게 메일로 알린다(연락처 등 개인정보는 메일에 넣지 않는다). 알림 실패는 회원 응답에 영향이 없다.
 if(sub==='/api/bank/adult-check'&&req.method==='POST'&&result.ok){
  const text=await result.text();let data=null;try{data=JSON.parse(text)}catch{}
  if(data?.status==='requested'){
   const at=new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
   await ownerAlert(env,'[에코디 동행] 성인 확인 요청 1건','새 성인 확인 요청이 접수되었습니다('+at+').\n\n운영 화면에서 요청 목록과 연락처를 확인하고, 신분증을 확인한 뒤 "확인 완료로 처리"를 눌러 주세요.\nhttps://ekodi.kr/singles/admin\n\n※ 개인정보 보호를 위해 이 메일에는 연락처를 넣지 않습니다.');
  }
  return new Response(text,{status:result.status,headers:responseHeaders});
 }
 // 행사·모임 신청이 새로 접수되면 소유자에게 메일로 알린다(신청자 이름·연락처는 넣지 않는다). 알림 실패는 회원 응답에 영향이 없다.
 const rsvpEvent=req.method==='POST'&&result.ok?sub.match(/^\/api\/events\/([0-9a-f-]{36})\/rsvp$/i):null;
 if(rsvpEvent){
  const text=await result.text();let data=null;try{data=JSON.parse(text)}catch{}
  if(data&&data.already!==true&&['requested','pending_payment'].includes(data.status)){
   let ev=null;
   try{const eu=new URL(env.SINGLES_API_URL);eu.pathname=eu.pathname.replace(/\/+$/,'')+'/events/'+rsvpEvent[1];eu.search='';
    const r=await fetch(new Request(eu,{method:'GET',headers:{authorization:bearer,apikey:env.SUPABASE_PUBLISHABLE_KEY,'x-ekodi-service':'singles'},redirect:'manual'}));
    if(r.ok){const j=await r.json();ev=j?.event||j}}catch{}
   await ownerAlert(env,...singlesRsvpAlert(ev,data,new Date()));
  }
  return new Response(text,{status:result.status,headers:responseHeaders});
 }
 return new Response(result.body,{status:result.status,headers:responseHeaders});
}
// 행사 신청 알림 문안. 회원 개인정보(이름·이메일·연락처)는 넣지 않는다.
export function singlesRsvpAlert(ev,data,now){
 const title=String(ev?.title||'동행 행사').replace(/[\r\n]+/g,' ').slice(0,120);
 const at=now.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 const when=ev?.starts_at?new Date(ev.starts_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'';
 const seats=Number.isInteger(data?.taken)?(data.taken+(Number.isInteger(data?.capacity)?'/'+data.capacity:'')+'명'):'';
 const lines=['동행 '+(ev?.kind==='group'?'모임':'행사')+'에 새 신청이 접수되었습니다('+at+').','','· '+title];
 if(when)lines.push('· 일시: '+when);
 if(seats)lines.push('· 현재 신청: '+seats);
 if(data?.status==='pending_payment')lines.push('· 상태: 참가비 입금 대기');
 lines.push('','신청자 확인: https://ekodi.kr/singles/admin → 행사·모임 관리 → "신청자 보기"');
 return ['[에코디 동행] 행사 신청 1건 · '+title.slice(0,40),lines.join('\n')];
}
// 소유자 알림 메일(문의 메일과 같은 EKODI Workspace 발송 경로). 설정이 없거나 실패하면 sent:false로 끝난다.
export const SINGLES_OWNER_ALERT_TO='joseph@ekodi.kr';
async function ownerAlert(env,subject,body){
 try{
  if(!env?.GOOGLE_SERVICE_ACCOUNT_EMAIL||!env?.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY)return {sent:false,reason:'mail_not_configured'};
  const {serviceAccountToken}=await import('./mail-user-page.js');
  const {sendGoogleMailMessage}=await import('./mail-google-adapter.js');
  const token=await serviceAccountToken(SINGLES_OWNER_ALERT_TO,env,'https://www.googleapis.com/auth/gmail.send');
  await sendGoogleMailMessage(token,{to:SINGLES_OWNER_ALERT_TO,subject,body});
  return {sent:true};
 }catch(e){return {sent:false,reason:'mail_send_failed'}}
}
// 동행 하단: 운영 사업자 정보(PG·본인확인기관 심사와 전자상거래법 제10조 표시 의무). 공통 푸터 설정을 단일 출처로 사용한다.
function singlesFooter(){
 const o=EKODI_USER_FOOTER.operator,c=EKODI_USER_FOOTER.contact;
 const biz='운영 '+o.name+' · 대표 '+o.representative+' · 사업자등록번호 '+o.businessRegistrationNumber+' · 통신판매업신고 '+o.commerceRegistrationNumber+' · '+c.address+' · 전화 <a href="'+c.phoneHref+'">'+c.phone+'</a> · 문의 <a href="mailto:ekodibiz@gmail.com">ekodibiz@gmail.com</a>';
 return '<footer><p><strong>EKODI 동행</strong><span>믿음으로 만나고 존중으로 이어집니다</span></p><a href="/singles/terms">동행 이용약관</a><a href="/singles/terms#refund">청약철회·환불</a><a href="/singles/privacy">동행 개인정보 안내</a><a href="/privacy">공통 개인정보 보호</a><a href="/terms">EKODI 이용약관</a><small class="singles-operator" data-singles-operator>'+biz+'</small></footer>';
}
function page(active='처음'){
 const nav=[['/singles','처음',false],['/singles/groups','우리 모임',false],['/singles/events','공개 행사',false],['/singles/discover','동행 찾기','paid'],['/singles/messages','메시지','paid'],['/singles/my','내 프로필','paid'],['/singles/subscribe','동행 안내·가입',true]];
 const paths={'처음':'','동행 찾기':'/discover','우리 모임':'/groups','공개 행사':'/events','메시지':'/messages','내 프로필':'/my','구독':'/subscribe','결제관리':'/admin'};
 const p=paths[active]||'',isHome=active==='처음',links=nav.map(([href,name,member])=>'<a href="'+href+'"'+(member==='paid'?' data-member-nav data-paid-nav hidden':member?' data-member-nav hidden':'')+(name===active?' aria-current="page"':'')+'>'+name+'</a>').join('');
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="만 19세 이상 성인이 서로를 존중하며 만남을 이어 가는 EKODI 동행 만남 공동체"><meta name="theme-color" content="#fff7f5"><title>'+active+' · EKODI 동행</title><link rel="stylesheet" href="/singles/styles.css"><script src="/singles/app.js" defer></script></head><body class="'+(isHome?'romantic-home':'romantic-inner')+'" data-page="'+p+'"><a class="skip" href="#main">본문 바로가기</a><header class="mast"><div class="mast-inner"><a class="logo" href="/singles"><strong>EKODI</strong><span>동행</span></a><nav aria-label="주요 메뉴">'+links+'</nav><a class="account" href="/singles/my" data-member-nav hidden>내 프로필</a><a class="account" href="/auth/?site=singles&amp;select_account=1&amp;return_to='+encodeURIComponent('https://ekodi.kr/singles'+p)+'" data-guest-nav>로그인</a></div></header><main id="main">'+(isHome?'<section class="romantic-hero" aria-label="에코디 동행 소개"><div class="romantic-copy"><span class="romantic-doodle" aria-hidden="true">♡</span><p class="romantic-kicker">EKODI · TOGETHER</p><h1>에코디 동행 <span aria-hidden="true">♡</span></h1><p class="romantic-tagline">함께라서 더 아름다운 우리</p><div class="romantic-cta"><a class="primary" href="/singles/my">지금 시작하기 <span aria-hidden="true">→</span></a><a class="outline" href="/singles/events">만남 둘러보기 <span aria-hidden="true">→</span></a></div></div><div class="romantic-photo"><img src="/singles/donghaeng-couple.webp" alt="노을빛 꽃밭을 배경으로 함께 웃는 두 사람" width="620" height="827" fetchpriority="high" decoding="async"></div></section><section class="romantic-links" aria-label="에코디 동행 서비스"><a href="/singles/discover"><span class="romantic-symbol" aria-hidden="true">♡</span><span><strong>좋은 인연</strong><small>서로를 존중하는 만남</small></span><span aria-hidden="true">→</span></a><a href="/singles/groups"><span class="romantic-symbol" aria-hidden="true">✿</span><span><strong>함께하는 일상</strong><small>천천히 알아가는 우리</small></span><span aria-hidden="true">→</span></a><a href="/singles/events"><span class="romantic-symbol" aria-hidden="true">❀</span><span><strong>더 빛나는 내일</strong><small>소중한 순간을 함께</small></span><span aria-hidden="true">→</span></a></section>':'<section class="intro"><p class="eyebrow">FAITH · COMMUNITY · RELATIONSHIP</p><h1>'+active+'</h1><p class="lead">공동체에서 신뢰할 수 있는 사람을 만나고, 서로 동의할 때 대화를 시작합니다. 그 이후의 만남과 관계는 각자의 자유로운 선택과 책임입니다.</p><div class="actions"><a class="primary" href="/singles/my">나의 동행 시작하기 ↗</a><a class="outline" href="/singles/events">우리의 만남 둘러보기</a></div></section><section class="pillars" aria-label="함께하는 세 가지 방법"><article><small>01 · TOGETHER</small><h2>다정한 공동체</h2><p>말씀과 일상을 나누는 즐거운 소그룹</p></article><article><small>02 · ENCOUNTER</small><h2>새로운 교제</h2><p>서로 존중하며 천천히 알아가는 인연</p></article><article><small>03 · RESPECT</small><h2>존중하는 동행</h2><p>서로의 선택과 책임을 존중하는 관계</p></article></section>')+''+(isHome||p==='/groups'?'<section class="content community-meetings" id="communityMeetings" data-community-meetings="'+(isHome?'compact':'full')+'" aria-label="에코디교회·에코디선교회 정기모임" hidden></section>':'')+'<section class="content" id="content" aria-live="polite"><div class="section-heading"><div><p class="eyebrow">OUR JOURNEY</p><h2 id="sectionTitle">'+active+'</h2></div><span class="stage" id="serviceStage">연결 확인 중</span></div><div id="publicPanel" class="panel"><p id="contentDescription">소개 화면은 누구나 볼 수 있습니다. 로그인 후에는 프로필·행사·동행 찾기를 이용할 수 있습니다.</p><div id="publicList" class="empty" hidden></div></div><div id="memberContent" hidden></div><div id="enrollmentPanel" class="panel" hidden><p class="muted">프로필 공개와 신앙정보 이용은 각각 별도로 동의합니다. 공개 설정은 기본적으로 꺼져 있습니다.</p><div id="accountStatus" role="status"></div><button id="loginButton" class="primary" type="button">로그인</button><form id="consentForm" hidden><fieldset><legend>회원 참여</legend><label><input name="adult" type="checkbox" required> 만 19세 이상입니다(자기확인으로 본인인증이 대체되지 않습니다).</label><label><input name="base" type="checkbox" required> 기본 이용 및 필수 개인정보 처리 안내에 동의합니다.</label></fieldset><p class="singles-consent-context">회원가입 전 <a href="/singles/privacy" target="_blank" rel="noopener noreferrer">동행 개인정보 안내</a>를 확인해 주세요. 개인정보 안내는 법률 검토를 반영한 문안입니다(2026년 11월). 제출 전 처리 목적·항목·철회 방법을 확인해 주세요.</p><fieldset><legend>선택 동의</legend><label><input name="sensitive" type="checkbox"> 신앙·신념에 관한 민감정보 처리에 별도로 동의합니다.</label></fieldset><button class="primary" type="submit">참여 의사 저장</button><button class="outline" id="withdrawButton" type="button">동의 철회</button></form><p id="enrollmentMessage" role="status"></p></div></section><section class="safety"><h2>서로의 마음과 선택을 지켜요</h2><p>'+(isHome?'내 정보는 내가 선택해 공개하고, 인연은 서로 동의할 때 이어집니다.':'동행은 사람을 점수로 평가하지 않습니다. 본인이 선택하기 전엔 프로필이 공개되지 않고, 서로 호감을 확인하기 전에는 메시지를 보낼 수 없습니다. 거절·차단·신고·동의 철회는 언제나 무료입니다.')+'</p></section></main>'+singlesFooter()+'</body></html>';
}

function singlesPrivacyReviewPage(){
 // Deliberately marked as draft. This notice is informational only, not legal approval for personal-data collection.
 const sections=[
  ['운영과 개인정보 검토','동행은 공개 운영 중이며, 회원 기능은 계정·본인확인·운영 승인과 구독 상태에 따라 이용이 제한될 수 있습니다. 아래 개인정보 안내는 법률 검토를 반영한 문안입니다(2026년 11월). 거래기록 보존 기간 등 법정 기준은 동행 이용약관 제8조를 따릅니다.'],
  ['어떤 정보를 다루나요?','EKODI 계정과 연결된 내부 식별자, 본인이 선택한 표시 이름·넓은 지역·한 줄 소개, 회원 참여와 동의 기록, 신고·차단 처리 기록을 서비스 목적에 필요한 범위에서 처리하도록 설계했습니다.'],
  ['신앙·신념 정보','신앙·종교 정보는 민감정보입니다. 일반 계정 로그인만으로 수집하거나 공개하지 않으며, 구체적인 이용 목적을 알린 뒤 별도 선택 동의를 받는 것을 원칙으로 합니다. 동의하지 않아도 공개 소개 화면을 볼 수 있습니다.'],
  ['성인확인과 공개 범위','만 19세 이상 자기확인은 법적 본인확인을 대신하지 않습니다. 신뢰할 수 있는 본인확인 결과가 확인되기 전에는 상대방 검색·호감·메시지 등 개인 간 연결을 열지 않습니다. 신분증 원본을 이 사이트에 업로드하지 마세요. 본인확인기관 연동 전에는 회원이 남긴 연락처로 운영자가 연락해 신분증을 영상통화·대면으로 확인하며, 사본은 받지 않고 확인이 끝나면 연락처를 바로 지웁니다. 휴대폰 본인인증은 ㈜코리아포트원(포트원, 연동 중계)과 엔에이치엔케이씨피㈜(NHN KCP, 본인확인기관 연계)에 처리를 위탁하며, 동행은 인증 결과 중 성인 여부와 중복 확인용 암호화 값만 받습니다. 프로필은 기본 비공개입니다.'],
  ['보관·철회·삭제','회원은 “내 정보”에서 언제든 동의를 철회할 수 있으며, 철회하면 프로필 공개는 바로 중단되고 진행 중인 행사 신청은 취소됩니다. 대금결제·계약 기록은 5년, 소비자 불만·분쟁 처리 기록은 3년 보존합니다(동행 이용약관 제8조). 그 밖의 개인정보 삭제를 원하시면 <a href="mailto:ekodibiz@gmail.com">ekodibiz@gmail.com</a>으로 요청해 주세요.'],
  ['서비스 성격과 결제','동행은 결혼 상대를 소개·알선·중개하지 않는 교제·만남 공동체이며, 만남·교제·결혼의 성사를 보장하지 않습니다. 결제 기록(구독권·청구서·환불)은 전자상거래법에 따라 보존하며, 요금·환불 기준은 <a href="/singles/terms">동행 이용약관</a>에서 확인할 수 있습니다. 유료 기능은 시범 계정·본인확인·운영 권한에 따라 제한될 수 있습니다.']
 ];
 const parts=sections.map(([heading,body])=>'<section class="singles-privacy-item"><h2>'+heading+'</h2><p>'+body+'</p></section>').join('');
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="description" content="에코디 동행 개인정보 안내. 법률 검토를 반영했습니다."><title>동행 개인정보 안내 · EKODI 동행</title><link rel="stylesheet" href="/singles/styles.css"></head><body class="romantic-inner"><a class="skip" href="#main">본문 바로가기</a><header class="mast"><div class="mast-inner"><a class="logo" href="/singles"><strong>EKODI</strong><span>동행</span></a><nav aria-label="주요 메뉴"><a href="/singles">처음으로</a><a href="/privacy">에코디 공통 개인정보처리방침</a></nav></div></header><main id="main" class="singles-privacy"><p class="eyebrow">EKODI · PRIVACY</p><h1>동행 개인정보 안내</h1><p class="singles-privacy-review" role="status">공개 운영 · 개인정보 안내 법률 검토 반영(2026-11)</p>'+parts+'<p class="singles-privacy-links"><a class="outline" href="/privacy">공통 개인정보처리방침</a><a class="primary" href="/singles">동행으로 돌아가기</a></p></main>'+singlesFooter()+'</body></html>';
}

function singlesTermsPage(){
 // 동행 이용약관(시범 운영 초안). docs/EKODI-SINGLES-TERMS-BILLING.md와 같은 내용을 회원이 읽는 말로 옮긴다.
 const t=rows=>'<table class="inquiry-table"><tbody>'+rows.map(r=>'<tr><th scope="row">'+r[0]+'</th><td>'+r[1]+'</td></tr>').join('')+'</tbody></table>';
 const ol=items=>'<ol>'+items.map(x=>'<li>'+x+'</li>').join('')+'</ol>';
 const sections=[
  ['제1조 (서비스의 성격)',ol([
   '에코디 동행(이하 “동행”)은 EKODIBIZ가 운영하는, 만 19세 이상 성인이 결혼을 전제로 하지 않고 신앙과 삶의 가치를 나누며 서로의 만남을 이어 가는 <strong>만남 공동체</strong>입니다.',
   '동행은 결혼을 상담하거나 결혼 상대를 소개·알선·중개하는 서비스가 아닙니다. 회사는 특정 회원을 골라 다른 회원에게 소개하거나 짝지어 주지 않으며, 만남·교제·결혼의 성사를 약속하거나 보장하지 않습니다.',
   '회원은 스스로 다른 회원을 찾아 요청하고, 요청을 받은 회원은 자유롭게 수락하거나 거절합니다. 만남 이후의 관계는 두 사람 각자의 선택과 책임입니다.'])],
  ['제2조 (무료회원과 유료회원)',ol([
   '무료회원은 서비스 안내를 보고, 참여 동의를 하면 참가비가 없는 행사·모임에 신청할 수 있습니다. 프로필 입력·공개와 요청·수락은 유료회원만 할 수 있습니다.',
   '유료회원은 기간제 구독권을 구매해 구독 기간 중인 회원입니다. 가입비와 선불 적립금은 받지 않습니다.',
   '구독권을 구매하기 전에 성인 본인확인(본인확인기관 인증 또는 운영자 신분증 확인)을 마쳐야 합니다.'])+
   t([['1일','15,000원'],['10일','75,000원'],['20일','120,000원'],['1달(30일)','150,000원']])],
  ['제3조 (요청 요금: 기본 요금 + 입력·공개 할인)',t([['메시지 교환 요청·수락','기본 15,000원 · 할인 없음'],['연락처 교환 요청·수락','기본 150,000원 · 입력·공개에 따라 최대 50% 할인(최저 75,000원)']])+ol([
   '요금은 본인 프로필의 입력·공개 정도에 따라 할인됩니다(1,000원 단위 내림). 입력·공개는 선택이며, 하지 않아도 기본 요금으로 이용할 수 있습니다.',
   '신앙 등 민감정보는 할인 계산에 쓰지 않습니다.',
   '구독 중이라도 모든 요청·수락은 건별로 청구됩니다. 요금이 바뀌면 시행 전에 알립니다.'])],
  ['제4조 (수락 후 청구서)',ol([
   '요청을 보낼 때는 결제하지 않습니다. 상대가 수락하면 두 회원 각자에게 자기 요금의 청구서가 발행됩니다.',
   '이 요금은 누군가를 소개하거나 알선한 대가가 아닙니다. 대화를 이어가겠다는 <strong>두 사람의 의사를 서로 확인하고 존중하는 절차</strong>에 대한 이용요금입니다.',
   '두 회원 모두 결제하면 메시지 교환이 연결되거나 연락처 교환이 성사됩니다.',
   '청구서 발행 후 7일 안에 두 사람의 결제가 모두 끝나지 않으면 연결은 취소되고, 먼저 결제한 회원에게는 결제 금액을 돌려드립니다.',
   '거절에는 요금이 없습니다. 14일 동안 답이 없는 요청은 자동으로 정리됩니다.',
   '연락처 교환이 성사되기 전에는 메시지 속 전화번호·이메일·메신저 아이디·링크가 자동으로 가려집니다.'])],
  ['제5조 (결제와 반영)',ol([
   '구독권과 청구서는 회사 지정 계좌로 계좌이체하며, 회사가 입금을 확인한 뒤 반영됩니다.',
   '입금 확인과 환불 송금은 권한을 가진 담당자가 하며, 담당자는 자신의 주문·청구서를 직접 처리할 수 없습니다.'])],
  ['제6조 (청약철회와 환불)',ol([
   '구독권 청약철회: 입금 확인일로부터 7일 이내이고, 그 구독 기간에 구독 기능(요청 보내기·수락·거절·메시지·참가비가 있는 행사 신청)을 한 번도 이용하지 않았다면 “내 구독·청구서” 화면에서 직접 청약철회를 신청해 전액 환불받을 수 있습니다(전자상거래법상 청약철회). 참가비가 없는 행사·모임 신청은 이용으로 보지 않습니다. 신청하면 그 구독 기간은 바로 회수되며, 이어서 산 구독권이 있으면 가장 최근 것부터 철회할 수 있습니다.',
   '구독권 중도 해지: 구독 기능을 이용하기 시작한 뒤 중도에 해지하는 경우 남은 기간은 환불하지 않습니다. 이 내용은 결제 화면에도 미리 안내합니다.',
   '청구서: 연결이 성사된 청구서는 환불하지 않습니다. 상대의 미결제로 연결이 취소된 경우 먼저 결제한 금액을 전액 환불합니다.',
   '회사가 서비스를 종료하거나 오래 중단하면 남은 구독 기간과 성사되지 않은 청구서 금액을 환불합니다.',
   '환불은 환불 대상이 확정된 날부터 3영업일 안에 입금하신 계좌로 보내 드리며, 처리 상태는 “내 구독·청구서”에서 확인할 수 있습니다.'])],
  ['제7조 (회원이 지켜 주실 일)',ol([
   '만 19세 미만은 가입할 수 없으며, 한 사람은 한 계정만 이용할 수 있습니다.',
   '동행을 결혼 상대 소개·중개 영업, 돈을 받고 다른 사람을 연결해 주는 활동, 광고·판매·투자 권유, 종교 강요에 이용할 수 없습니다.',
   '상대가 동의하지 않은 연락처 공유, 외부 만남 강요, 금전 요구는 금지되며 신고·차단 대상입니다. 거절·차단·신고·탈퇴는 언제나 무료입니다.'])],
  ['제8조 (기록 보존)',ol([
   '대금결제·계약 기록은 5년, 소비자 불만·분쟁 처리 기록은 3년 보존합니다(전자상거래법 시행령).',
   '본인확인 결과는 성인 여부와 중복 확인용 암호화 값만 보관하며, 이름·생년월일·전화번호는 보관하지 않습니다.'])],
  ['제9조 (행사·모임 참가비)',ol([
   '운영자는 행사·모임을 무료 또는 참가비가 있는 행사로 열 수 있습니다. 참가비는 신청 화면에 미리 표시합니다.',
   '참가비가 없는 행사·모임은 구독 없이 참여 동의만으로 신청할 수 있고, 참가비가 있는 행사·모임은 유료회원이 신청할 수 있습니다.',
   '행사·모임마다 대상 나이(전 연령 또는 만 19세 이상)를 표시합니다. 참가비가 있고 대상이 만 19세 이상인 행사·모임은 신청 전에 성인 본인인증을 마쳐야 합니다.',
   '유료 행사는 신청하면 자리가 확보되며, 신청 후 3일 안에(늦어도 행사 1시간 전까지) 계좌이체로 입금이 확인되어야 신청이 완료됩니다. 기한 안에 입금이 확인되지 않으면 자동으로 취소됩니다.',
   '행사 시작 24시간 전까지 취소하면 참가비를 전액 돌려드리며, 그 뒤 취소는 환불되지 않습니다. 회사가 행사를 취소하거나, 취소·만료 뒤 입금된 금액은 전액 돌려드립니다.'])],
  ['제10조 (법적 근거)',ol([
   '서비스 성격: 「결혼중개업의 관리에 관한 법률」 제2조의 결혼중개(결혼 상대 소개·알선)를 하지 않는 교제·만남 공동체로 운영합니다. 이 운영 방식은 법률 검토를 거쳤고, 관할 기관(무안군)에 서면으로 질의해 회신을 받았습니다(2026년 11월 확인).',
   '청약철회·환불: 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조(청약철회), 거래기록 보존: 같은 법 제6조와 시행령 제6조.',
   '개인정보: 「개인정보 보호법」 제23조(민감정보는 별도 동의), 제16조 제3항(선택 정보 미제공을 이유로 서비스를 거부하지 않음).',
   '본인확인: 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」 제23조의3에 따라 지정된 본인확인기관의 인증 결과를 사용합니다.'])],
  ['제11조 (약관의 변경과 문의)',ol([
   '이 약관은 법률 검토와 관할 기관(무안군) 질의 회신을 반영한 운영 약관입니다. 회원에게 불리한 변경은 시행 7일 전에 알립니다.',
   '운영자: EKODIBIZ(대표 정찬균) · 사업자등록번호 213-13-01959 · 통신판매업신고 2023-전남무안-0153 · 문의 <a href="mailto:ekodibiz@gmail.com">ekodibiz@gmail.com</a>'])]
 ];
 const parts=sections.map(([h,b])=>'<section class="singles-privacy-item"'+(h.startsWith('제6조')?' id="refund"':'')+'><h2>'+h+'</h2>'+b+'</section>').join('');
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="description" content="에코디 동행 이용약관. 동행은 결혼 상대를 소개·알선하지 않는 교제·만남 공동체입니다."><title>동행 이용약관 · EKODI 동행</title><link rel="stylesheet" href="/singles/styles.css"></head><body class="romantic-inner"><a class="skip" href="#main">본문 바로가기</a><header class="mast"><div class="mast-inner"><a class="logo" href="/singles"><strong>EKODI</strong><span>동행</span></a><nav aria-label="주요 메뉴"><a href="/singles">처음으로</a><a href="/singles/privacy">동행 개인정보 안내</a></nav></div></header><main id="main" class="singles-privacy singles-terms"><p class="eyebrow">EKODI · TERMS</p><h1>동행 이용약관</h1><p class="singles-privacy-review" role="status">공개 운영 · 기준일 2026-11-06(2026-12-10 서비스 성격, 2027-01-01 무료 행사 신청·청약철회 기준 개정) · 법률 검토·무안군 회신 반영</p>'+parts+'<p class="singles-privacy-links"><a class="outline" href="/singles/privacy">동행 개인정보 안내</a><a class="primary" href="/singles">동행으로 돌아가기</a></p></main>'+singlesFooter()+'</body></html>';
}

function singlesMuanInquiryPage(){
 // 관할 기관에 링크로 보내는 서면 질의서. 검색 노출 없음(noindex), 스크립트 없음.
 const row=(k,v)=>'<tr><th scope="row">'+k+'</th><td>'+v+'</td></tr>';
 const head=[
  row('수 신','무안군수 (결혼중개업 신고 담당 부서)'),
  row('질의인','EKODIBIZ (대표 정찬균)<br>사업자등록번호 213-13-01959 · 통신판매업신고 2023-전남무안-0153<br>사업장: 전남광주통합특별시 무안군 청계면 백련동1길 17-4 건물1층<br>연락처: 010-3501-8542 · <a href="mailto:joseph@ekodibiz.kr">joseph@ekodibiz.kr</a>'),
  row('제 목','온라인 교제·만남 커뮤니티 서비스(「에코디 동행」)의 「결혼중개업의 관리에 관한 법률」상 국내결혼중개업 신고 대상 여부 질의')
 ].join('');
 const svc=[
  row('목적','만 19세 이상 성인이 직접 상대를 선택하고 상호 동의하여 교제·소통하는 온라인 커뮤니티. 결혼 상대 추천·혼인 상담·결혼 성사 보장 기능은 제공하지 않으며, 실제 운영과 법령상 판단을 구분하여 질의함'),
  row('연결 방식','회원이 스스로 공개 프로필을 둘러보고 대화 요청을 보내며, 상대 회원이 수락한 경우에만 서로 대화가 가능함. 회사(운영자)가 특정 상대를 골라 소개하거나 만남을 주선하지 않음'),
  row('성인 확인','만 19세 이상 본인확인을 마친 회원만 요청·수락 가능'),
  row('요금','<ul><li>가입비·선불 적립금 없음. 기간제 이용권: 1일 15,000원, 10일 75,000원, 20일 120,000원, 30일 150,000원</li><li>회원이 직접 선택한 상대에게 보내는 메시지 교환 요청: 요청자·수락자 각 15,000원</li><li>연락처 교환 요청: 양쪽 각 기본 150,000원(선택적 프로필 입력·공개에 따른 최대 50% 할인, 최저 75,000원)</li><li>요청할 때는 결제하지 않고 상대가 수락한 때에 양측에 각각 청구서 발행. 양측 모두 계좌이체 입금 확인 시 연결되며, 어느 한쪽이 7일 내 미결제하면 취소 및 선입금 환불</li></ul>'),
  row('환불','적립금은 운영하지 않음. 구독권 법정 청약철회·서비스 미이용 여부에 따른 환불, 상대방 미결제로 연결이 취소되면 선입금 금액 환불. 세부 약관 및 법적 적정성 검토 중'),
  row('보호 조치','차단·신고·요청 횟수 제한, 신고 처리, 만 19세 이상 확인, 개인정보 최소 수집(신앙 정보 별도 동의). 연락처는 양측 결제 확인 후 회원이 별도 제공 동의하고 직접 입력할 때만 전달')
 ].join('');
 const q=[
  '위 운영 방식이 「결혼중개업의 관리에 관한 법률」 제2조의 “결혼중개” 및 “결혼중개업”에 해당하여 같은 법 제3조에 따른 국내결혼중개업 신고가 필요한지 여부',
  '특히 회원 직접 선택·상대 수락 후 양측 청구서 발행 및 계좌이체, 별도 명시적 동의에 따른 연락처 전달의 각 과정과 요금(구독권·메시지 교환·연락처 교환)이 “수수료·회비, 그 밖의 금품을 받고 결혼중개를 업으로 행하는 것”에 해당하는지 여부, 판단 요소(결혼 목적 표방·운영자 개입·요금 구조·연락처 전달 방식 등)',
  '신고 대상에 해당한다면, 신고에 필요한 요건(보증보험 금액, 사무소 요건, 서류 등)과 절차',
  '신고 대상이 아니라면, 서비스 소개·광고에서 피해야 할 표현이나 준수 권고 사항'
 ].map((t,i)=>'<li><span>'+'가나다라'[i]+'.</span>'+t+'</li>').join('');
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="description" content="EKODIBIZ가 무안군에 드리는 결혼중개업 신고 대상 여부 질의서"><title>질의서 · 결혼중개업 신고 대상 여부 · EKODIBIZ</title><link rel="stylesheet" href="/singles/styles.css"></head><body class="inquiry-body"><main id="main" class="inquiry-doc"><h1>질 의 서</h1><p class="inquiry-sub">(온라인 교제·만남 커뮤니티 서비스의 결혼중개업 신고 대상 여부)</p><table class="inquiry-table">'+head+'</table><h2>1. 질의 배경</h2><p>질의인은 결혼 전 성인(만 19세 이상)이 신앙 공동체 안에서 서로를 알아갈 수 있도록 돕는 온라인 서비스 「에코디 동행」(<a href="https://ekodi.kr/singles">ekodi.kr/singles</a>)의 개통을 준비하고 있습니다. 「결혼중개업의 관리에 관한 법률」을 준수하고자, 아래 운영 방식이 같은 법 제3조에 따른 국내결혼중개업 신고 대상에 해당하는지 질의드립니다.</p><h2>2. 서비스 운영 방식</h2><table class="inquiry-table">'+svc+'</table><h2>3. 질의 사항</h2><ol class="inquiry-q">'+q+'</ol><h2>4. 회신 요청</h2><p>개통 일정 수립을 위해 서면 또는 전자우편(<a href="mailto:joseph@ekodibiz.kr">joseph@ekodibiz.kr</a>)으로 회신해 주시면 감사하겠습니다. 필요하시면 서비스 화면과 약관 초안을 추가로 제출하겠습니다.</p><p class="inquiry-sign">2026년 11월 3일<br><strong>질의인 EKODIBIZ 대표 정 찬 균</strong></p></main></body></html>';
}

export async function routeSinglesSurface(request,env){
 const url=new URL(request.url),sub=pathAfterSingles(url.pathname);if(sub===null)return null;
 // Public launch: informational introduction is visible by default.
 // Explicit preview=false is an emergency unpublished lock, and personal/paid API gates remain separate.
 if(!enabled(env)&&env?.SINGLES_PUBLIC_PREVIEW_ENABLED==='false'&&
    (sub==='/api/public'||!sub.startsWith('/api/'))){
  return json({error:'singles_unpublished'},404);
 }
 if(sub==='/styles.css'||sub==='/app.js'||sub==='/verify.js'||sub==='/donghaeng-couple.webp'||sub==='/vendor/supabase-js-2.117.3.umd.js'){if(!SAFE_METHODS.has(request.method))return json({error:'method_not_allowed'},405);return env.ASSETS.fetch(request)}
 const fromApi=await api(request,env,sub);if(fromApi)return fromApi;
 if(sub==='/verify'&&SAFE_METHODS.has(request.method))return html(verifyPage(),{privateContent:true,head:request.method==='HEAD',csp:VERIFY_CSP});
 if(sub==='/privacy'&&SAFE_METHODS.has(request.method))return html(singlesPrivacyReviewPage(),{privateContent:true,head:request.method==='HEAD'});
 if(sub==='/terms'&&SAFE_METHODS.has(request.method))return html(singlesTermsPage(),{privateContent:true,head:request.method==='HEAD'});
 if(sub==='/inquiry/muan-2026'&&SAFE_METHODS.has(request.method))return html(singlesMuanInquiryPage(),{privateContent:true,head:request.method==='HEAD'});
 if(!SAFE_METHODS.has(request.method))return json({error:'method_not_allowed'},405);
 // The management shell is public markup only; every bank admin API requires an operator record.
 // It exposes no payment data without a valid signed-in EKODI Core identity and bank capability.
 if(!PUBLIC_PAGES.has(sub))return json({error:'not_found'},404);
 const names={'':'처음','/':'처음','/groups':'우리 모임','/events':'공개 행사','/discover':'동행 찾기','/messages':'메시지','/my':'내 프로필','/subscribe':'구독','/admin':'결제관리'};
 return html(page(names[sub]),{privateContent:PRIVATE_PATHS.has(sub),head:request.method==='HEAD'});
}
