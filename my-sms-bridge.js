// MY-SMS-BRIDGE-001 · My EKODI 문자 트리거 1단계 (수신 브리지)
// 휴대폰의 문자 전달 앱(IFTTT, Message487, SMS 웹훅 앱 등)이 받은 문자를 본인 My EKODI로 보낸다.
// 원칙: 본인 opt-in 토큰으로만 수신 · 인증번호는 저장 전에 가림 · 발신번호는 일부만 저장 ·
//       30일 보관(DB 함수가 강제) · 자동 발송 없음 · 본문은 로그에 남기지 않음.

export const SMS_BRIDGE_TOKEN_RE=/^eksms_[a-f0-9]{48}$/;
export const SMS_BRIDGE_CATEGORIES=Object.freeze(['otp','smishing_suspect','payment','delivery','schedule','ad','other']);
export const SMS_BRIDGE_MAX_REQUEST_BYTES=16*1024;
export const SMS_BRIDGE_MAX_BODY=2000;
export const SMS_BRIDGE_INGEST_PATH='/api/sms-bridge/ingest';
// 한 주소 방식: 전달 앱에는 이 주소 하나만 넣는다. 키는 '내 문자함에 쓰기'만 가능하고 언제든 해제할 수 있다.
export const SMS_BRIDGE_KEY_PATH_PREFIX='/api/sms-bridge/in/';
export function isSmsBridgePath(pathname=''){return pathname===SMS_BRIDGE_INGEST_PATH||String(pathname).startsWith(SMS_BRIDGE_KEY_PATH_PREFIX)}

const OTP_RE=/(인증\s*번호|인증\s*코드|인증|본인\s*확인|승인\s*번호|보안\s*코드|비밀\s*번호|OTP|verification|passcode|\bcode\b)/i;
const URL_RE=/(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:kr|com|net|me|ly|io|xyz|top|shop|site|link|click|cc|co)\b(?:\/|$))/i;
const SMISHING_LURE_RE=/(택배|배송|주소\s*(?:확인|불명|변경)|미납|과태료|범칙금|청첩장|부고|모바일\s*초대장|결제\s*(?:확인|취소|문의)|해외\s*결제|본인\s*확인|계정\s*(?:정지|잠금)|환급|지원금|건강\s*검진|정부\s*(?:지원|발표))/;
const PAYMENT_RE=/(승인|결제|출금|입금|이체|카드|잔액|누적|원\s*(?:결제|승인|출금|입금)|\d[\d,]*\s*원)/;
const DELIVERY_RE=/(택배|배송|배달|도착|송장|출고|집하|운송장)/;
const SCHEDULE_RE=/(예약|일정|방문|진료|회의|모임|약속|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*시(?:\s*\d{1,2}\s*분)?)/;
const AD_RE=/(^\s*[\[(]?\s*광고\s*[\])]|무료\s*수신\s*거부|수신\s*거부|080[-\s]?\d{3,4}[-\s]?\d{4}|이벤트|할인|쿠폰|특가)/;

const clean=(value,max=4000)=>String(value??'').replace(/\u0000/g,'').trim().slice(0,max);
const digitsOnly=value=>String(value||'').replace(/\D/g,'');

// 저장 전에 인증·OTP 문자 안의 4~8자리 숫자를 가린다. 금액(원)과 9자리 이상 번호는 그대로 둔다.
export function maskOtp(text=''){
  const body=String(text||'');
  if(!OTP_RE.test(body))return {text:body,masked:false};
  let masked=false;
  const out=body.replace(/(?<!\d)\d{4,8}(?!\d|\s*원)/g,()=>{masked=true;return '****'});
  return {text:out,masked};
}

// 휴대전화 번호는 가운데를 가리고, 대표번호·단축번호(1588, 15xx, 114 등)는 업무용이므로 그대로 둔다.
export function maskSender(value=''){
  const raw=clean(value,80);
  if(!raw)return '알수없음';
  const d=digitsOnly(raw);
  if(/^(?:\+?82)?0?1[016789]\d{7,8}$/.test(d)||/^8210\d{8}$/.test(d)){
    const local=d.startsWith('82')?'0'+d.slice(2):d;
    return `${local.slice(0,3)}-****-${local.slice(-4)}`;
  }
  if(d.length>=9&&/^0\d+$/.test(d))return `${d.slice(0,d.startsWith('02')?2:3)}-****-${d.slice(-4)}`;
  return raw.slice(0,40);
}

export function classifySms(text='',{sender=''}={}){
  const body=String(text||'');
  const senderDigits=digitsOnly(sender);
  const personalSender=/^0?1[016789]\d{7,8}$/.test(senderDigits)||/국제\s*발신|국외\s*발신|web\s*발신/i.test(body);
  // 에코디 문자앱은 인증번호를 휴대폰에서 먼저 ****로 가려 보낸다: 가린 자리도 인증번호로 본다.
  if(OTP_RE.test(body)&&/\d{4,8}|\*{4}/.test(body)&&!URL_RE.test(body))return 'otp';
  if(URL_RE.test(body)&&(SMISHING_LURE_RE.test(body)||personalSender))return 'smishing_suspect';
  if(AD_RE.test(body))return 'ad';
  if(PAYMENT_RE.test(body)&&/\d/.test(body))return 'payment';
  if(DELIVERY_RE.test(body))return 'delivery';
  if(SCHEDULE_RE.test(body))return 'schedule';
  return 'other';
}

function pick(source,keys){
  if(!source||typeof source!=='object')return '';
  if(source.payload&&typeof source.payload==='object'){const nested=pick(source.payload,keys);if(nested!=='')return nested}
  for(const key of keys){const value=source[key];if(value!=null&&value!==''&&typeof value!=='object')return value}
  return '';
}

export function normalizeReceivedAt(value,now=Date.now()){
  let ms=NaN;
  if(typeof value==='number'||/^\d{10,13}$/.test(String(value||''))){const n=Number(value);ms=n<1e12?n*1000:n}
  else if(value)ms=Date.parse(String(value));
  if(!Number.isFinite(ms)||ms<now-7*24*3600*1000||ms>now+5*60*1000)ms=now;
  return new Date(ms).toISOString();
}

// 여러 전달 앱의 서로 다른 JSON 형식을 하나로 맞춘다.
export function normalizeSmsPayload(input={},{now=Date.now()}={}){
  const sender=pick(input,['from','sender','phoneNumber','phone_number','address','originatingAddress','FromNumber','fromNumber','number','title']);
  const text=pick(input,['text','message','body','msg','content','Text','smsText','sms']);
  const receivedRaw=pick(input,['received_at','receivedAt','receivedStamp','timestamp','date','sentStamp','OccurredAt','occurredAt','time']);
  return {sender:clean(sender,80),text:clean(text,SMS_BRIDGE_MAX_BODY+500),receivedAt:normalizeReceivedAt(receivedRaw,now)};
}

async function sha256Hex(value){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

// 원문(가리기 전) 발신·본문·수신 분 단위로 중복을 판정한다. 해시만 저장한다.
export async function smsDedupeKey({sender='',text='',receivedAt=''}={}){
  return sha256Hex(`${digitsOnly(sender)||sender}\n${text}\n${String(receivedAt).slice(0,16)}`);
}

export async function prepareSmsForStorage(input={},opts={}){
  const normalized=normalizeSmsPayload(input,opts);
  if(!normalized.text)return {ok:false,error:'empty_message'};
  const category=classifySms(normalized.text,{sender:normalized.sender});
  const otp=maskOtp(normalized.text);
  return {
    ok:true,
    sender:maskSender(normalized.sender),
    body:otp.text.slice(0,SMS_BRIDGE_MAX_BODY),
    otpMasked:otp.masked||(normalized.text.includes('****')&&OTP_RE.test(normalized.text)),
    category,
    receivedAt:normalized.receivedAt,
    dedupeKey:await smsDedupeKey(normalized),
  };
}

export function extractBridgeToken(request,parsed={}){
  const auth=clean(request.headers.get('authorization'),300);
  const header=auth.toLowerCase().startsWith('bearer ')?auth.slice(7).trim():'';
  const fromBody=parsed&&typeof parsed==='object'?clean(parsed.token||parsed.ekodi_token,120):'';
  let fromPath='';
  try{const path=new URL(request.url).pathname,at=path.indexOf(SMS_BRIDGE_KEY_PATH_PREFIX);if(at>=0)fromPath=decodeURIComponent(path.slice(at+SMS_BRIDGE_KEY_PATH_PREFIX.length)).replace(/\/+$/,'')}catch{}
  const token=header||fromPath||fromBody;
  return SMS_BRIDGE_TOKEN_RE.test(token)?token:'';
}

// 자동화 앱(MacroDroid 등)은 본문을 서식 없이 보내거나, JSON 틀에 문자 내용을 그대로 끼워 넣어
// 줄바꿈·따옴표 때문에 JSON이 깨질 수 있다. 그런 본문도 발신자·내용으로 최대한 읽어 낸다.
// 발신자는 주소 뒤 ?from= 으로도 받는다(본문에 발신자가 없을 때만).
export function parseBridgeBody(raw='',type='',url=''){
  const text=String(raw||'');
  const kind=String(type||'').toLowerCase();
  let data;
  if(kind.includes('application/x-www-form-urlencoded'))data=Object.fromEntries(new URLSearchParams(text));
  if(!data){try{const parsed=JSON.parse(text||'{}');data=parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{text:String(parsed)}}catch{}}
  if(!data&&/^\s*\{/.test(text)){try{const parsed=JSON.parse(text.replace(/\r\n|\r|\n/g,'\\n').replace(/\t/g,'\\t'));if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))data=parsed}catch{}}
  if(!data&&/^\s*\{/.test(text)){
    const m=text.match(/^\s*\{\s*"(?:from|sender)"\s*:\s*"([\s\S]*?)"\s*,\s*"(?:text|message|body)"\s*:\s*"([\s\S]*)"\s*\}\s*$/);
    if(m)data={from:m[1],text:m[2]};
  }
  if(!data)data={text:text.trim()};
  if(!['from','sender','phoneNumber','phone_number','address','originatingAddress','FromNumber','fromNumber','number','title'].some(k=>data[k])){
    try{const from=new URL(url).searchParams.get('from');if(from)data={...data,from}}catch{}
  }
  return data;
}

async function readBody(request){
  const length=Number(request.headers.get('content-length')||0);
  if(length>SMS_BRIDGE_MAX_REQUEST_BYTES)return {tooLarge:true};
  const raw=await request.text();
  if(raw.length>SMS_BRIDGE_MAX_REQUEST_BYTES)return {tooLarge:true};
  return {data:parseBridgeBody(raw,request.headers.get('content-type'),request.url)};
}

function reply(data,status=200){
  return new Response(JSON.stringify(data),{status,headers:{
    'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-ekodi-service':'my-ekodi-sms-bridge',
  }});
}

export async function handleSmsBridgeIngest(request,env={},{fetchImpl=fetch,now=Date.now()}={}){
  if(request.method==='GET')return reply({ok:true,service:'my-sms-bridge',accepts:'POST',auth:'bearer-or-body-token'});
  if(request.method!=='POST')return reply({ok:false,error:'method_not_allowed'},405);
  const supabaseUrl=clean(env.SUPABASE_URL,300),key=clean(env.SUPABASE_PUBLISHABLE_KEY,300);
  if(env.DATA_ENABLED!=='true'||!supabaseUrl||!key)return reply({ok:false,error:'sms_bridge_unavailable'},503);
  const body=await readBody(request);
  if(body.tooLarge)return reply({ok:false,error:'payload_too_large'},413);
  const token=extractBridgeToken(request,body.data);
  if(!token)return reply({ok:false,error:'invalid_token'},401);
  const prepared=await prepareSmsForStorage(body.data,{now});
  if(!prepared.ok)return reply({ok:false,error:prepared.error},400);
  let response;
  try{
    response=await fetchImpl(`${supabaseUrl}/rest/v1/rpc/my_sms_bridge_ingest`,{
      method:'POST',
      headers:{apikey:key,authorization:`Bearer ${key}`,'content-type':'application/json'},
      body:JSON.stringify({p_token:token,p_sender:prepared.sender,p_body:prepared.body,p_category:prepared.category,
        p_otp_masked:prepared.otpMasked,p_received_at:prepared.receivedAt,p_dedupe_key:prepared.dedupeKey}),
      signal:AbortSignal.timeout(8000),
    });
  }catch{return reply({ok:false,error:'storage_unreachable',retryable:true},503)}
  if(response.status===404)return reply({ok:false,error:'sms_bridge_unavailable',retryable:true},503);
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result)return reply({ok:false,error:'storage_failed',retryable:response.status>=500},response.status>=500?503:502);
  if(result.ok!==true){
    const code=String(result.error||'rejected');
    const status=code==='invalid_token'?401:code==='rate_limited'?429:400;
    return reply({ok:false,error:code},status);
  }
  return reply({ok:true,category:prepared.category,otpMasked:prepared.otpMasked,duplicate:result.duplicate===true});
}

// MY-SMS-ANDROID-001 · 에코디 문자앱(안드로이드) 배포.
// APK와 release.json은 Deploy My 운영 단계가 소스에서 빌드·서명해 my/sms/download/에 넣는다(저장소에는 없음).
export const SMS_APP_APK_PATH='/sms/download/ekodi-sms.apk';
export const SMS_APP_RELEASE_PATH='/sms/download/release.json';
export const SMS_APP_PACKAGE='kr.ekodi.sms';
export function isSmsAppDownloadPath(pathname=''){return pathname===SMS_APP_APK_PATH||pathname===SMS_APP_RELEASE_PATH}
const DOWNLOAD_HEADERS={'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-ekodi-service':'my-ekodi'};
export async function serveSmsAppDownload(request,env){
  const url=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store',...DOWNLOAD_HEADERS}});
  let asset=null;
  try{asset=await env.ASSETS.fetch(new Request(url.toString(),{method:request.method,headers:request.headers}))}catch{asset=null}
  const found=Boolean(asset&&(asset.ok||asset.status===304));
  if(url.pathname===SMS_APP_RELEASE_PATH){
    // 아직 앱이 배포되지 않았으면 404 대신 "준비 중"을 알려 페이지가 안내 문구를 보여 준다.
    if(!found)return new Response(JSON.stringify({ok:true,available:false,package:SMS_APP_PACKAGE}),{status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...DOWNLOAD_HEADERS}});
    const headers=new Headers(asset.headers);
    headers.set('content-type','application/json; charset=utf-8');headers.set('cache-control','no-store');
    for(const [k,v] of Object.entries(DOWNLOAD_HEADERS))headers.set(k,v);
    return new Response(asset.body,{status:asset.status,headers});
  }
  if(!found)return new Response(JSON.stringify({ok:false,error:'app_not_published'}),{status:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...DOWNLOAD_HEADERS}});
  const headers=new Headers(asset.headers);
  headers.set('content-type','application/vnd.android.package-archive');
  headers.set('content-disposition','attachment; filename="ekodi-sms.apk"');
  headers.set('cache-control','no-cache');
  for(const [k,v] of Object.entries(DOWNLOAD_HEADERS))headers.set(k,v);
  return new Response(asset.body,{status:asset.status,headers});
}
