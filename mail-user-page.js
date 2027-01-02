import { MAIL_BOX_CSS, mailBoxTabs, MAIL_HUB_CSS, MAIL_HUB_CLIENT_JS, mailHubFooter, mailHubBar } from './mail-hub-ui.js';

const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const DEFAULT_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const GMAIL_READ_SCOPE='https://www.googleapis.com/auth/gmail.readonly';
export const MAIL_HOST='mail.ekodi.kr';
// MAIL-ADDRESS-SPLIT-001 (2027-01-03 소유자 지시): joseph@ekodi.kr 로 온 메일은 topmaster.joseph@gmail.com 편지함에 함께 들어온다.
// 한 편지함 안에서 받는 주소로 나눠 두 탭으로 보인다(메일을 옮기거나 이름표를 붙이지 않는다).
export const MAIL_ADDRESS_SPLITS=Object.freeze({'topmaster.joseph@gmail.com':'joseph@ekodi.kr'});

const tokenCache=new Map();
const encoder=new TextEncoder();

function secureHeaders(contentType='application/json; charset=utf-8'){
  return {
    'content-type':contentType,
    'cache-control':'no-store',
    'x-content-type-options':'nosniff',
    'x-frame-options':'DENY',
    'referrer-policy':'no-referrer',
    'permissions-policy':'camera=(), microphone=(), geolocation=()',
  };
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:secureHeaders()})}
function base64Url(bytes){
  const bin=typeof bytes==='string'?bytes:String.fromCharCode(...new Uint8Array(bytes));
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decodeBase64Url(value=''){
  const normalized=String(value).replace(/-/g,'+').replace(/_/g,'/');
  const padded=normalized+'='.repeat((4-normalized.length%4)%4);
  try{return decodeURIComponent(Array.from(atob(padded),c=>`%${c.charCodeAt(0).toString(16).padStart(2,'0')}`).join(''))}
  catch{return ''}
}
function pemBytes(value){
  const body=String(value||'').replace(/\\n/g,'\n').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g,'');
  if(!body)throw new Error('MAIL_SERVICE_ACCOUNT_NOT_CONFIGURED');
  return Uint8Array.from(atob(body),c=>c.charCodeAt(0));
}
function allowedDomains(env){
  return new Set(String(env.MAIL_ALLOWED_DOMAINS||'ekodibiz.kr,ekodi.kr').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean));
}
function accountMap(env){
  try{const parsed=JSON.parse(String(env.MAIL_ACCOUNT_MAP||'{}'));return parsed&&typeof parsed==='object'?parsed:{}}
  catch{return {}}
}
async function verifiedIdentity(request,env){
  const auth=String(request.headers.get('authorization')||'');
  if(!auth.startsWith('Bearer '))return null;
  const key=String(env.SUPABASE_PUBLISHABLE_KEY||DEFAULT_PUBLISHABLE_KEY);
  const response=await fetch(`${SUPABASE_URL}/auth/v1/user`,{headers:{apikey:key,authorization:auth},cache:'no-store'});
  if(!response.ok)return null;
  const user=await response.json();
  return user?.email?{id:user.id,email:String(user.email).toLowerCase()}:null;
}
function mailboxFor(identity,env){
  const map=accountMap(env);
  const mapped=String(map[identity.email]||identity.email).trim().toLowerCase();
  const at=mapped.lastIndexOf('@');
  const domain=at>=0?mapped.slice(at+1):'';
  if(!allowedDomains(env).has(domain))return null;
  return mapped;
}
export async function serviceAccountToken(mailbox,env,scope=GMAIL_READ_SCOPE){
  const cacheKey=`${mailbox}:${scope}`;
  const cached=tokenCache.get(cacheKey);
  if(cached&&cached.expiresAt>Date.now()+60000)return cached.token;
  const serviceEmail=String(env.GOOGLE_SERVICE_ACCOUNT_EMAIL||'').trim();
  if(!serviceEmail||!env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY)throw new Error('MAIL_SERVICE_ACCOUNT_NOT_CONFIGURED');
  const now=Math.floor(Date.now()/1000);
  const header=base64Url(JSON.stringify({alg:'RS256',typ:'JWT'}));
  const claims=base64Url(JSON.stringify({iss:serviceEmail,sub:mailbox,scope,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}));
  const input=`${header}.${claims}`;
  const key=await crypto.subtle.importKey('pkcs8',pemBytes(env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,encoder.encode(input));
  const assertion=`${input}.${base64Url(signature)}`;
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
  const data=await response.json();
  if(!response.ok||!data.access_token){
    const error=new Error(data.error_description||data.error||'GOOGLE_TOKEN_EXCHANGE_FAILED');
    error.code='GOOGLE_TOKEN_EXCHANGE_FAILED';throw error;
  }
  tokenCache.set(cacheKey,{token:data.access_token,expiresAt:Date.now()+Math.max(60,Number(data.expires_in||3600)-120)*1000});
  return data.access_token;
}
async function gmailFetch(mailbox,env,path){
  const token=await serviceAccountToken(mailbox,env);
  const response=await fetch(`https://gmail.googleapis.com/gmail/v1/users/me${path}`,{headers:{authorization:`Bearer ${token}`},cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(data?.error?.message||`GMAIL_${response.status}`);error.status=response.status;throw error}
  return data;
}
function headerValue(message,name){
  const headers=message?.payload?.headers||[];
  return String(headers.find(h=>String(h.name).toLowerCase()===name.toLowerCase())?.value||'');
}
function summarize(message){return {id:message.id,threadId:message.threadId,from:headerValue(message,'From'),subject:headerValue(message,'Subject')||'(제목 없음)',date:headerValue(message,'Date'),snippet:String(message.snippet||''),unread:Array.isArray(message.labelIds)&&message.labelIds.includes('UNREAD')}}
function flattenParts(part,out=[]){if(!part)return out;out.push(part);for(const child of part.parts||[])flattenParts(child,out);return out}
function messageBody(message){
  const parts=flattenParts(message?.payload);
  const plain=parts.find(p=>p.mimeType==='text/plain'&&p.body?.data);
  if(plain)return decodeBase64Url(plain.body.data).slice(0,200000);
  const html=parts.find(p=>p.mimeType==='text/html'&&p.body?.data);
  if(html)return decodeBase64Url(html.body.data).replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/\s{3,}/g,'\n\n').trim().slice(0,200000);
  return decodeBase64Url(message?.payload?.body?.data||'').slice(0,200000);
}
function attachments(message){return flattenParts(message?.payload).filter(p=>p.filename&&p.body?.attachmentId).map(p=>({filename:p.filename,mimeType:p.mimeType||'application/octet-stream',size:Number(p.body?.size||0)}))}
function apiError(error){
  console.error('EKODI Mail API',error);
  const code=String(error?.code||error?.message||'MAIL_API_ERROR');
  if(code==='MAIL_SERVICE_ACCOUNT_NOT_CONFIGURED')return json({error:'EKODI Mail의 Google Workspace 연결 설정이 아직 완료되지 않았습니다.',code},503);
  if(code==='GOOGLE_TOKEN_EXCHANGE_FAILED')return json({error:'Google Workspace 위임 권한을 확인해 주세요.',code},503);
  return json({error:'메일을 불러오지 못했습니다.',code:'MAIL_API_ERROR'},Number(error?.status)>=400&&Number(error?.status)<600?Number(error.status):502);
}
export async function handleMailApi(request,env){
  const url=new URL(request.url);
  if(!url.pathname.startsWith('/api/mail/'))return null;
  if(request.method!=='GET')return json({error:'읽기 전용 서비스입니다.',code:'READ_ONLY'},405);
  const identity=await verifiedIdentity(request,env);
  if(!identity)return json({error:'로그인이 필요합니다.',code:'AUTH_REQUIRED'},401);
  const mailbox=mailboxFor(identity,env);
  if(!mailbox)return json({error:'이 계정에 연결된 EKODI Workspace 메일이 없습니다.',code:'MAILBOX_NOT_MAPPED'},403);
  try{
    if(url.pathname==='/api/mail/status'){
      const configured=Boolean(env.GOOGLE_SERVICE_ACCOUNT_EMAIL&&env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
      return json({ok:true,configured,mailbox,mode:'read-only'});
    }
    if(url.pathname==='/api/mail/messages'){
      const q=String(url.searchParams.get('q')||'').trim().slice(0,200);
      const pageToken=String(url.searchParams.get('pageToken')||'').trim().slice(0,512);
      const params=new URLSearchParams({maxResults:'30',labelIds:'INBOX'});if(q)params.set('q',q);if(pageToken)params.set('pageToken',pageToken);
      const list=await gmailFetch(mailbox,env,`/messages?${params}`);
      const details=await Promise.all((list.messages||[]).map(item=>gmailFetch(mailbox,env,`/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`).then(summarize)));
      return json({mailbox,messages:details,nextPageToken:list.nextPageToken||null,resultSizeEstimate:Number(list.resultSizeEstimate||0)});
    }
    const match=url.pathname.match(/^\/api\/mail\/messages\/([A-Za-z0-9_-]+)$/);
    if(match){
      const message=await gmailFetch(mailbox,env,`/messages/${encodeURIComponent(match[1])}?format=full`);
      return json({mailbox,message:{...summarize(message),to:headerValue(message,'To'),cc:headerValue(message,'Cc'),body:messageBody(message),attachments:attachments(message)}});
    }
    return json({error:'찾을 수 없습니다.',code:'NOT_FOUND'},404);
  }catch(error){return apiError(error)}
}

export function mailUserPage(){
  const html=`<!doctype html><html lang="ko" data-mhub-frame><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>EKODI Mail</title><style>
  :root{color-scheme:light;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#172033;background:#f3f6fb}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#f3f6fb!important;color:#172033!important}${MAIL_HUB_CSS}${MAIL_BOX_CSS}.mbox-tabs.mhub-page{flex:none;margin-bottom:8px!important}#list .mail[data-box]::before{content:attr(data-box);display:inline-block;margin-right:6px;padding:1px 7px;border-radius:999px;background:#e7edf8;color:#14306e;font-size:11.5px;font-weight:700;vertical-align:1px}html[data-ekodi-service="mail"][lang] body,html[data-ekodi-service][lang] body{background:#f3f6fb!important;color:#172033!important;color-scheme:light}#searchForm input{background:#fff!important;color:#172033!important;border-color:#d8dee8!important}#searchForm button,#next{background:#fff!important;color:#172033!important;border-color:#d8dee8!important}.mhub-page.head{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding:12px 2px 8px;background:transparent;color:#172033}.head h1{font-size:20px!important;line-height:1.3!important;margin:0!important;color:#14306e}.head #accountLabel{margin:0;font-size:13px;color:#5b6577;flex:1 1 160px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #writeBtn{border:1px solid #1f3c88;background:#1f3c88;color:#fff;border-radius:10px;padding:10px 16px;font:inherit;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}
  #tabs{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 10px}#tabs[hidden]{display:none!important}#tabs .tab{white-space:nowrap;border:1px solid #d8dee8;background:#fff;color:#172033;border-radius:999px;padding:7px 12px;font:inherit;font-size:13px;cursor:pointer}#tabs .tab.active{background:#1f3c88;color:#fff;border-color:#1f3c88}#accountPick{display:none}
  main.app{display:grid;grid-template-columns:minmax(260px,360px) minmax(0,1fr);gap:12px;padding:0 0 12px;height:max(420px,calc(100dvh - var(--mail-top,190px)))}
  main.app>section.panel,html[data-ekodi-user-ui] main.app>section.panel{margin:0!important;padding:0!important;width:auto!important;max-width:none!important;height:100%;min-height:0;min-width:0;display:flex;flex-direction:column;background:#fff;color:#172033;border:1px solid #e3e8f0;border-radius:14px;overflow:hidden}
  .toolbar{flex:none;padding:10px;border-bottom:1px solid #eef1f5;display:flex;gap:6px}.toolbar input{width:100%;min-width:0;border:1px solid #d8dee8;border-radius:10px;padding:9px 11px;font:inherit;font-size:14px}.toolbar button,.action{white-space:nowrap;flex:0 0 auto;border:1px solid #d8dee8;background:#fff;color:#172033;text-decoration:none;border-radius:10px;padding:9px 12px;font:inherit;font-size:14px;cursor:pointer}.action.primary{background:#1f3c88!important;border-color:#1f3c88!important;color:#fff!important;font-weight:700}
  .status{flex:none;padding:7px 12px;font-size:12px;color:#5b6577;border-bottom:1px solid #eef1f5}#failBtn{flex:none;border:0;border-bottom:1px solid #f0d9a8;background:#fff7e6;color:#8a4b06;text-align:left;font:inherit;font-size:13px;font-weight:700;padding:9px 12px;cursor:pointer}
  #list{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}#list .mail{display:block;width:100%;min-width:0;text-align:left;border:0;border-bottom:1px solid #eef1f5;border-left:3px solid transparent;border-radius:0;background:#fff;color:#3b4760;padding:10px 12px;font:inherit;font-size:14px;line-height:1.35;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;cursor:pointer}#list .mail:hover{background:#f4f7ff}#list .mail.unread{font-weight:700;color:#0f1b33}#list .mail[aria-current=true]{background:#e7edf8;border-left-color:#1f3c88}
  .pager{flex:none;display:flex;justify-content:flex-end;padding:8px;border-top:1px solid #eef1f5}.pager:has(.hide){display:none}
  .detail-panel>*{min-width:0}.backbar{display:none;flex:none;padding:8px;border-bottom:1px solid #eef1f5}#detail,#compose,#empty{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain}#detail{padding:20px 22px}.detail h2{font-size:19px!important;line-height:1.4!important;margin:0 0 10px!important;overflow-wrap:anywhere}.meta{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;color:#5b6577;line-height:1.6;border-bottom:1px solid #eef1f5;padding-bottom:12px}.body{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7;font-size:15px;padding-top:16px}
  .empty{padding:32px 18px;text-align:center;color:#5b6577;font-size:14px;line-height:1.7}.hide{display:none!important}
  .fails{display:grid;gap:8px;text-align:left;max-width:620px;margin:0 auto}.fails h2{font-size:16px!important;margin:0!important;color:#0f1b33}.fails p{margin:0!important}.fail{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;border:1px solid #f0d9a8;background:#fffaf0;border-radius:12px;padding:12px}.fail div{flex:1 1 220px;min-width:0;overflow-wrap:anywhere;color:#36425a;font-size:13px;line-height:1.5}.fail b{display:block;color:#0f1b33;font-size:14px}
  #compose{padding:16px 18px;display:flex;flex-direction:column;gap:9px}#compose h2{font-size:18px!important;margin:0!important;color:#14306e}#compose label{display:grid;gap:4px;font-size:13px;font-weight:700;color:#36425a}#compose input,#compose textarea,#compose select,#accountPick select{width:100%;min-width:0;box-sizing:border-box;border:1px solid #d8dee8;background:#fff!important;color:#172033!important;border-radius:10px;padding:10px 11px;font:inherit;font-size:15px;font-weight:400}#compose label.grow{flex:1 1 150px;min-height:150px;display:flex;flex-direction:column}#compose textarea{flex:1 1 auto;min-height:0;resize:none}#compose>*{flex-shrink:0}.compose-actions{position:sticky;bottom:-16px;z-index:1;background:#fff;padding:8px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.origin{font-size:12px;color:#5b6577;flex:1 1 160px}
  @media(max-width:860px){#tabs{display:none!important}#accountPick{display:block;padding-bottom:8px}.head #accountLabel{display:none}.head h1{flex:1 1 auto}main.app{grid-template-columns:minmax(0,1fr)}main.app .detail-panel{display:none!important}main.app[data-view=detail] .detail-panel{display:flex!important}main.app[data-view=detail] .list-panel{display:none!important}body:has(main.app[data-view=detail]) #accountPick{display:none}.backbar{display:block}#list .mail{padding:13px 12px;font-size:15px}#detail{padding:16px}}
  </style></head><body><header class="mhub-head">${mailHubBar('inbox')}</header><div class="mhub-page head" data-mhub-content data-ekodi-mypage-content><h1>메일함</h1><p id="accountLabel">권한 있는 메일 계정을 불러오는 중입니다.</p><button type="button" id="writeBtn">✏️ 메일 쓰기</button></div>${mailBoxTabs('inbox')}<div class="mhub-page" id="accountPick" data-mhub-content data-ekodi-mypage-content><select id="accountSelect" aria-label="메일 계정"></select></div><nav class="mhub-page" id="tabs" aria-label="메일 계정" data-mhub-content data-ekodi-mypage-content></nav><main class="app mhub-page" data-mhub-content data-view="list"><section class="panel list-panel" aria-label="메일 목록"><form class="toolbar" id="searchForm"><input id="search" type="search" placeholder="메일 검색" aria-label="메일 검색" autocomplete="off"><button type="submit">검색</button></form><div class="status" id="status" role="status">인증 확인 중…</div><button type="button" id="failBtn" class="hide"></button><div id="list"></div><div class="pager"><button class="action hide" id="next">다음</button></div></section><section class="panel detail-panel" aria-label="메일 내용"><div class="backbar"><button type="button" class="action" id="backBtn">← 목록</button></div><div class="empty" id="empty">왼쪽에서 메일 제목을 누르면 내용이 여기에 보입니다.</div><article class="detail hide" id="detail"><h2 id="subject"></h2><div class="meta" id="meta"></div><div class="body" id="body"></div><div id="files"></div><p><a class="action" id="providerLink" target="_blank" rel="noopener">원본 메일 열기</a></p></article><form class="hide" id="compose"><h2>메일 쓰기</h2><label>보내는 계정<select id="fromAccount"></select></label><label>받는 사람<input id="to" type="text" inputmode="email" autocomplete="off" placeholder="name@example.com" required></label><label>제목<input id="composeSubject" type="text"></label><label class="grow">내용<textarea id="composeBody"></textarea></label><div class="compose-actions"><button class="action primary" type="submit" id="sendBtn">보내기</button><button class="action" type="button" id="composeClose">닫기</button><span class="origin" id="composeOrigin" role="status"></span></div></form></section></main>${mailHubFooter()}<script type="module">  import{createClient}from'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
  ${MAIL_HUB_CLIENT_JS}
  const SB='${SUPABASE_URL}',KEY='${DEFAULT_PUBLISHABLE_KEY}',CONTROL='https://ekodi.kr/api/mail/control',sb=createClient(SB,KEY,{auth:{persistSession:true,detectSessionInUrl:false}}),$=id=>document.getElementById(id);
  const SPLITS=${JSON.stringify(MAIL_ADDRESS_SPLITS)};let token='',model=null,readable=[],current='all',nextToken=null;
  async function api(path,init={}){const r=await fetch(CONTROL+path,{...init,headers:{authorization:'Bearer '+token,'content-type':'application/json',...(init.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(r.status===401){mhubGate('login',mhubLoginUrl('mail'));throw new Error('login_required')}if(r.status===403&&d.code==='SUPER_ADMIN_ONLY'){mhubGate('denied',mhubLoginUrl('mail',true));throw new Error(d.error)}if(!r.ok)throw Object.assign(new Error(d.error||'메일 요청 실패'),{code:d.code,status:r.status});return d}
  // 소유 구분(개인·기관)이 한 가지뿐이면 이름만 보인다.
  function tabLabel(a){const name=a.displayName||a.emailAddress;return new Set(readable.map(x=>x.ownerLabel||'개인')).size>1?(a.ownerLabel||'개인')+' · '+name:name}
  // 편지함(box) = 계정, 또는 계정 안의 받는 주소. 그 주소가 따로 연결된 계정이면 나누지 않는다.
  function boxes(){const out=[];for(const a of readable){const alias=SPLITS[a.emailAddress];if(!alias||readable.some(x=>x.emailAddress===alias)){out.push({key:String(a.id),a,label:tabLabel(a),address:a.emailAddress,filter:''});continue}const at=['to:','cc:','deliveredto:'].map(k=>k+alias);out.unshift({key:String(a.id),a,label:a.emailAddress,address:a.emailAddress,filter:at.map(x=>'-'+x).join(' '),split:a.emailAddress.split('@')[0]},{key:a.id+'~'+alias,a,label:alias,address:alias,filter:'{'+at.join(' ')+'}',split:alias})}return out}
  const boxQuery=(box,q)=>[box.filter,q].filter(Boolean).join(' ');
  function renderTabs(){const items=[['all','전체'],...boxes().map(b=>[b.key,b.label])];$('tabs').replaceChildren(...items.map(([id,label])=>{const b=document.createElement('button');b.type='button';b.className='tab'+(current===id?' active':'');b.setAttribute('aria-pressed',String(current===id));b.textContent=label;b.onclick=()=>select(id);return b}));$('accountSelect').replaceChildren(...items.map(([id,label])=>{const o=document.createElement('option');o.value=id;o.textContent=id==='all'?'전체 메일':label;return o}));$('accountSelect').value=current;fit()}
  function syncAddress(){try{const u=new URL(location.href);if(current==='all')u.searchParams.delete('account');else u.searchParams.set('account',current);u.searchParams.delete('message');history.replaceState(null,'',u.pathname+u.search)}catch{}}
  // MAIL-INBOX-LAYOUT-001 (2026-12-23 소유자 지시): 목록은 제목만·한 화면 높이 안에서 스크롤, 누르면 오른쪽(휴대폰은 화면 전환)에 내용.
  function fit(){const app=document.querySelector('main.app');if(!app||!app.getBoundingClientRect)return;app.style.setProperty('--mail-top',Math.round(app.getBoundingClientRect().top+(window.scrollY||0)+12)+'px')}
  let paneOpen=false;
  function show(pane){for(const id of ['empty','detail','compose'])$(id).classList.toggle('hide',id!==pane)}
  function openPane(pane){show(pane);const app=document.querySelector('main.app');if(app)app.dataset.view='detail';if(!paneOpen&&matchMedia('(max-width:860px)').matches){paneOpen=true;history.pushState({mailPane:1},'',location.href)}}
  function closePane(){const app=document.querySelector('main.app');if(app)app.dataset.view='list';if(paneOpen){paneOpen=false;history.back()}}
  function showIdle(){show('empty');renderIdle()}
  async function select(id){current=id;nextToken=null;openSeq++;closePaneQuiet();renderTabs();syncAddress();fails=[];showIdle();renderFailButton();await load($('search').value.trim())}
  function closePaneQuiet(){const app=document.querySelector('main.app');if(app)app.dataset.view='list';paneOpen=false}
  function row(m){const b=document.createElement('button');b.className='mail'+(m.unread?' unread':'');b.type='button';if(m.boxTag&&current==='all')b.dataset.box=m.boxTag;b.textContent=m.subject||'(제목 없음)';b.title=[m.subject,m.from,m.date,m.accountLabel].filter(Boolean).join(String.fromCharCode(10));b.setAttribute('aria-label',(m.unread?'읽지 않음, ':'')+(m.subject||'제목 없음')+', '+(m.from||''));b.onclick=()=>{document.querySelectorAll('#list [aria-current]').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','true');b.classList.remove('unread');openMail(m.accountId,m.id,m.threadId)};return b}
  // MAIL-INBOX-SWITCH-001 (2026-12-22): 계정을 바꾸면 앞 계정의 목록을 바로 비우고, 늦게 도착한 앞 요청의 응답은 버린다.
  let loadSeq=0,openSeq=0,fails=[];
  function notice(text){return Object.assign(document.createElement('div'),{className:'empty',textContent:text})}
  function showRows(list){$('list').replaceChildren(...(list.length?list.map(row):[notice('표시할 메일이 없습니다.')]))}
  // MAIL-INBOX-FAILURES-001: 못 불러온 계정은 이름·원인·해결 버튼을 보인다. 잠깐의 오류는 자동으로 한 번 더 시도한다.
  function needsGoogle(code){return /REAUTH|SCOPE|NOT_CONNECTED|REFRESH_TOKEN|GMAIL_40[13]/.test(String(code||''))}
  async function fetchList(a,q,page,max){const u=new URL(CONTROL+'/accounts/'+a.id+'/messages');if(max)u.searchParams.set('maxResults',max);if(q)u.searchParams.set('q',q);if(page)u.searchParams.set('pageToken',page);const path=u.pathname.replace('/api/mail/control','')+u.search;try{return await api(path)}catch(e){if(needsGoogle(e.code)||(e.status>=400&&e.status<500&&e.status!==429))throw e;await new Promise(r=>setTimeout(r,1200));return api(path)}}
  function addFail(a,e){fails=fails.filter(f=>f.a.id!==a.id);fails.push({a,message:/CREDENTIAL_REAUTH/.test(e.code||'')?'연결 정보를 열 수 없어 한 번 다시 연결해야 합니다.':/REAUTH|GMAIL_401/.test(e.code||'')?'Google 연결이 만료되었습니다.':/SCOPE|GMAIL_403/.test(e.code||'')?'메일 읽기 권한이 아직 없습니다.':e.message||'메일을 불러오지 못했습니다.',code:e.code||''});renderFailButton();renderIdle()}
  function renderFailButton(){const b=$('failBtn');b.classList.toggle('hide',!fails.length);b.textContent='⚠ '+fails.length+'개 계정 확인 필요 — 원인·해결 보기'}
  async function reconnect(a,b){b.disabled=true;b.textContent='Google로 이동 중…';try{const d=await api('/accounts/'+a.id+'/connect/google',{method:'POST',body:JSON.stringify({capability:'read_send'})});location.assign(d.authorizeUrl)}catch(e){b.disabled=false;b.textContent='Google 권한 연결';alert(e.message)}}
  function renderIdle(){const box=$('empty');if(!fails.length){box.textContent='왼쪽에서 메일 제목을 누르면 내용이 여기에 보입니다.';return}const wrap=document.createElement('div');wrap.className='fails';const h=document.createElement('h2');h.textContent='메일을 불러오지 못한 계정 '+fails.length+'개';wrap.append(h);if(fails.some(f=>needsGoogle(f.code))){const p=document.createElement('p');p.textContent='「Google 권한 연결」을 누른 뒤 표시된 계정을 고르고, 메일 읽기·보내기 항목을 모두 체크해 주세요. 「확인하지 않은 앱」이 나오면 「고급 → ekodi.kr로 이동」을 누릅니다.';wrap.append(p)}for(const f of fails){const d=document.createElement('div');d.className='fail';const t=document.createElement('div'),n=document.createElement('b');n.textContent=tabLabel(f.a);t.append(n,f.a.emailAddress,document.createElement('br'),f.message);const b=document.createElement('button');b.type='button';b.className='action primary';if(needsGoogle(f.code)){b.textContent='Google 권한 연결';b.onclick=()=>reconnect(f.a,b)}else{b.textContent='다시 시도';b.onclick=()=>{load($('search').value.trim())}}d.append(t,b);wrap.append(d)}box.replaceChildren(wrap)}
  function withAccount(a,list){return(list||[]).map(m=>({...m,accountId:a.id,accountEmail:a.emailAddress,accountLabel:tabLabel(a)}))}
  async function loadAll(q,seq){const merged=[];let done=0,bad=0;const list=boxes(),total=list.length;$('accountLabel').textContent='전체 받은편지함 · '+total+'개 계정';await Promise.all(list.map(async box=>{const a=box.a;let found=[],error=null;try{found=withAccount(a,(await fetchList(a,boxQuery(box,q),'','15')).messages).map(m=>({...m,boxTag:box.split||''}))}catch(e){error=e}if(seq!==loadSeq)return;done++;if(error){bad++;addFail(a,error)}merged.push(...found);merged.sort((x,y)=>(Date.parse(y.date)||0)-(Date.parse(x.date)||0));if(done<total){if(merged.length)showRows(merged);$('status').textContent='메일을 불러오는 중… ('+done+'/'+total+' 계정)';return}if(bad===total)$('list').replaceChildren(notice('메일을 불러오지 못했습니다. 위의 「원인·해결 보기」를 눌러 주세요.'));else showRows(merged);$('status').textContent='최근 메일 '+merged.length+'개'}))}
  async function loadOne(box,q,page,seq){const a=box.a;$('accountLabel').textContent=box.split?box.address+' 로 받은 메일':box.address;let d;try{d=await fetchList(a,boxQuery(box,q),page)}catch(e){if(seq!==loadSeq)return;addFail(a,e);$('status').textContent='불러오지 못했습니다';$('list').replaceChildren(notice(e.message));return}if(seq!==loadSeq)return;const messages=withAccount(a,d.messages);showRows(messages);$('list').scrollTop=0;$('status').textContent='메일 '+messages.length+'개';nextToken=d.nextPageToken;$('next').classList.toggle('hide',!nextToken);if(box.split)return;let info=null;try{info=await api('/accounts/'+a.id+'/status')}catch{}if(seq!==loadSeq)return;const aliases=(info?.account?.aliases||[]).map(x=>x.address);if(aliases.length)$('accountLabel').textContent=a.emailAddress+' · 연결 주소 '+aliases.join(', ')}
  async function load(q,page=''){const seq=++loadSeq;fails=[];renderFailButton();renderIdle();try{$('status').textContent='메일을 불러오는 중…';$('next').classList.add('hide');if(!readable.length){$('accountLabel').textContent='연결된 읽기 가능 메일 계정이 없습니다.';$('status').textContent='「메일 계정」 탭에서 계정을 연결하세요.';$('list').replaceChildren(notice('「계정 등록」 탭에서 계정을 등록하고 읽기 권한을 연결하면 여기에 보입니다.'));return}$('list').replaceChildren(notice('메일을 불러오는 중입니다…'));const box=current==='all'?null:boxes().find(x=>x.key===current);if(!box){if(current!=='all'){current='all';renderTabs()}return await loadAll(q,seq)}return await loadOne(box,q,page,seq)}catch(e){if(seq!==loadSeq)return;$('status').textContent=e.message;$('list').replaceChildren(notice(e.message))}}
  async function openMail(accountId,id,threadId){const seq=++openSeq;$('empty').textContent='메일을 여는 중…';openPane('empty');try{const d=await api('/accounts/'+accountId+'/messages/'+encodeURIComponent(id));if(seq!==openSeq)return;const m=d.message,a=readable.find(x=>Number(x.id)===Number(accountId));$('subject').textContent=m.subject;$('meta').textContent=[m.from?'보낸 사람: '+m.from:'',m.to?'받는 사람: '+m.to:'',m.cc?'참조: '+m.cc:'',m.date?'날짜: '+m.date:'',a?'계정: '+tabLabel(a):''].filter(Boolean).join(String.fromCharCode(10));$('body').textContent=m.body||'(본문 없음)';$('files').textContent=m.attachments?.length?'첨부: '+m.attachments.map(x=>x.filename).join(', '):'';const link=$('providerLink');if(a?.provider==='gmail'){link.href='https://mail.google.com/mail/?authuser='+encodeURIComponent(a.emailAddress)+'#inbox/'+encodeURIComponent(m.threadId||threadId);link.classList.remove('hide')}else link.classList.add('hide');show('detail');$('detail').scrollTop=0}catch(e){if(seq!==openSeq)return;$('empty').textContent=e.message;show('empty')}}
  function senders(){return readable.filter(a=>a.permissions?.send&&a.sendScope!==false)}
  function openCompose(){const list=senders();if(!list.length){alert('보내기 권한이 연결된 메일 계정이 없습니다. 「메일 계정」 탭에서 Gmail 발송 권한을 연결해 주세요.');return}openSeq++;const sel=$('fromAccount'),keep=sel.value;sel.replaceChildren(...list.map(a=>{const o=document.createElement('option');o.value=String(a.id);o.textContent=tabLabel(a)+' <'+a.emailAddress+'>';return o}));const box=boxes().find(b=>b.key===current),want=box?String(box.a.id):keep;if(list.some(a=>String(a.id)===want))sel.value=want;$('composeOrigin').textContent=box&&box.address!==box.a.emailAddress?'보내는 주소는 '+box.a.emailAddress+' 입니다.':'';openPane('compose');$('to').focus()}
  async function boot(){const h=new URLSearchParams(location.hash.slice(1)),handoff=h.get('ekodi_token');if(handoff){try{await sb.auth.verifyOtp({token_hash:handoff,type:h.get('ekodi_type')||'email'})}catch{}history.replaceState({},document.title,location.pathname+location.search)}const {data}=await sb.auth.getSession();if(!data.session){mhubGate('login',mhubLoginUrl('mail'));return}token=data.session.access_token;if(!(await mhubCheck(token))){mhubGate('denied',mhubLoginUrl('mail',true));return}try{model=await api('/contexts');const usable=(model.accounts||[]).filter(a=>a.enabled&&a.permissions?.read),live=usable.filter(a=>a.connectionStatus==='connected');readable=[...live,...usable.filter(a=>['reauth_required','error'].includes(a.connectionStatus)&&!live.some(x=>x.emailAddress===a.emailAddress))];const requested=new URLSearchParams(location.search).get('account');if(requested&&boxes().some(b=>b.key===requested))current=requested;renderTabs();await load('');const requestedMessage=new URLSearchParams(location.search).get('message');if(requested&&requestedMessage&&current===requested)await openMail(requested,requestedMessage,'')}catch(e){$('status').textContent=e.message;$('list').replaceChildren(notice(e.message))}}
  $('searchForm').addEventListener('submit',e=>{e.preventDefault();nextToken=null;load($('search').value.trim())});$('next').onclick=()=>{if(current!=='all'&&nextToken)load($('search').value.trim(),nextToken)};
  $('compose').addEventListener('submit',async e=>{e.preventDefault();const a=readable.find(x=>String(x.id)===$('fromAccount').value);if(!a)return;$('sendBtn').disabled=true;$('composeOrigin').textContent='보내는 중…';try{await api('/accounts/'+a.id+'/send',{method:'POST',body:JSON.stringify({to:$('to').value.trim(),subject:$('composeSubject').value,body:$('composeBody').value})});$('to').value='';$('composeSubject').value='';$('composeBody').value='';$('composeOrigin').textContent='메일을 보냈습니다.'}catch(err){$('composeOrigin').textContent=err.code==='MAIL_SEND_SCOPE_REQUIRED'?'이 계정은 발송 권한이 없습니다. 「메일 계정」 탭에서 Gmail 발송 권한을 연결해 주세요.':err.message}finally{$('sendBtn').disabled=false}});
  $('writeBtn').onclick=openCompose;$('composeClose').onclick=()=>{showIdle();closePane()};$('backBtn').onclick=closePane;$('failBtn').onclick=()=>{openSeq++;renderIdle();openPane('empty')};$('accountSelect').onchange=()=>select($('accountSelect').value);
  addEventListener('popstate',()=>{if(paneOpen)closePaneQuiet()});addEventListener('resize',fit);mhubBindLogout(()=>token);fit();if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(fit);for(const el of document.querySelectorAll('.mhub-head,.head,#tabs,#accountPick'))ro.observe(el)}
  boot();
  </script></body></html>`;
  const headers=secureHeaders('text/html; charset=utf-8');headers['content-security-policy']="default-src 'self'; style-src 'self' 'unsafe-inline' https://ekodi.kr; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://ekodi.kr; connect-src 'self' https://ekodi.kr https://renzehysxirjilvdxacv.supabase.co https://cdn.jsdelivr.net https://ekodi.kr; img-src 'self' data: https://lh3.googleusercontent.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";headers['x-ekodi-route']='mail-hub';return new Response(html,{headers});
}
