// First-party EKODI login handoff for invite acceptance and guest-to-account record linking.
// Only the API response grants authority. No role is inferred from the browser or URL.
const SCRIPT=String.raw`
'use strict';
const $=id=>document.getElementById(id),invite=location.pathname==='/guro/invite';
const key=invite?'guro.pending.invite.v1':'guro.pending.claim.v1';
const origin=location.origin,base='https://renzehysxirjilvdxacv.supabase.co',anon='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const tokenPattern=/^[A-Za-z0-9_-]{43}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let access='',pending=null,busy=false;
const show=t=>$('status').textContent=t;
function save(value){pending=value;try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key)}catch{}}
function recover(){try{return JSON.parse(sessionStorage.getItem(key)||'null')}catch{return null}}
function valid(v){return invite?tokenPattern.test(v?.token||''):uuid.test(v?.receiptId||'')&&uuid.test(v?.claimCode||'')}
function login(){const u=new URL('/auth/',origin);u.searchParams.set('site','portal');u.searchParams.set('return_to',origin+location.pathname);u.searchParams.set('select_account','1');location.assign(u)}
async function api(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+access,...(body?{'content-type':'application/json'}:{})},credentials:'same-origin',cache:'no-store',body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json().catch(()=>null)}}
function render(rows){const list=$('records');list.replaceChildren();if(!rows.length){const p=document.createElement('p');p.textContent='연결된 작성 내역이 없습니다. 비회원으로 제출했다면 접수번호와 확인코드를 입력해 주세요.';list.append(p);return}
 for(const row of rows){const article=document.createElement('article'),h=document.createElement('h2');h.textContent=row.name;article.append(h);const dl=document.createElement('dl');for(const [label,value] of [['접수번호',row.receiptId],['주소',row.address],['생년월일',row.birthDate],['상태',({received_pending_review:'접수',approved:'승인',rejected:'반려'})[row.status]||'확인 중']]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value||'';dl.append(dt,dd)}article.append(dl);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 1000 500');svg.setAttribute('aria-label','직접 서명');for(const s of row.signature||[]){if(!Array.isArray(s)||s.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isInteger)))continue;const line=document.createElementNS(svg.namespaceURI,'polyline');line.setAttribute('points',s.map(p=>p.join(',')).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke','#173f36');line.setAttribute('stroke-width','7');svg.append(line)}article.append(svg);list.append(article)}
}
async function mine(){const r=await api('/guro/api/my');if(r.status===401){access='';show('에코디 로그인 후 본인 내역을 확인할 수 있습니다.');return}if(r.status!==200||r.data?.ok!==true){show('작성 내역을 확인하지 못했습니다.');return}render(r.data.records||[]);show('본인 작성 내역입니다.')}
async function act(){if(busy)return;if(!access){login();return}if(!valid(pending)){show(invite?'유효한 관리자 초대 링크가 필요합니다.':'접수번호와 확인코드를 입력해 주세요.');return}busy=true;$('action').disabled=true;try{const r=await api(invite?'/guro/api/admin-invite/accept':'/guro/api/my/claim',pending);if(r.status===401){access='';login();return}if(r.status!==200||r.data?.ok!==true){show('등록하지 못했습니다. 이미 사용되었거나 유효하지 않은 링크 또는 확인코드일 수 있습니다.');return}save(null);if(invite){show('구로마을 관리자 등록이 완료되었습니다.');$('manage').hidden=false}else{ $('receipt').value='';$('claim').value='';await mine()}}catch{show('연결 오류입니다. 다시 시도해 주세요.')}finally{busy=false;$('action').disabled=false}}
async function init(){const fragment=new URLSearchParams(location.hash.slice(1)),handoff=fragment.get('ekodi_token');if(!handoff){const candidate=invite?{token:location.hash.slice(1)}:{receiptId:fragment.get('receipt'),claimCode:fragment.get('code')};if(valid(candidate))save(candidate);else pending=recover()}else pending=recover();
 history.replaceState(null,'',location.pathname);
 if(handoff){const response=await fetch(base+'/auth/v1/verify',{method:'POST',headers:{apikey:anon,'content-type':'application/json'},body:JSON.stringify({token_hash:handoff,type:fragment.get('ekodi_type')||'email'}),cache:'no-store'});const result=await response.json().catch(()=>null);if(response.ok&&result?.access_token){access=result.access_token;try{sessionStorage.setItem('guro.ekodi.session.v1',JSON.stringify({access_token:access,expires_at:Math.floor(Date.now()/1000)+Number(result.expires_in||3600)}))}catch{}}}
 if(!access){for(const [storage,k] of [[localStorage,'sb-renzehysxirjilvdxacv-auth-token'],[sessionStorage,'guro.ekodi.session.v1']]){try{const s=JSON.parse(storage.getItem(k)||'null');if(s?.access_token&&Number(s.expires_at||0)*1000>Date.now()+30000){access=s.access_token;break}}catch{}}}
 if(!invite&&valid(pending)){$('receipt').value=pending.receiptId;$('claim').value=pending.claimCode}
 if(!access){show('에코디 로그인 후 이용해 주세요.');return}
 if(valid(pending)){if(handoff||!invite)await act();else show('현재 에코디 계정으로 관리자 등록하려면 아래 버튼을 누르세요.')}else if(!invite)await mine();else show('관리자 초대 링크가 필요합니다.');}
$('login').addEventListener('click',login);
$('action').addEventListener('click',()=>{if(!invite)save({receiptId:$('receipt').value.trim(),claimCode:$('claim').value.trim()});act()});
init().catch(()=>show('인증 확인에 실패했습니다. 에코디 로그인으로 다시 시도해 주세요.'));
`;
const STYLE='*{box-sizing:border-box}body{color-scheme:light;background:#f1f5f2;color:#173f36;font:16px/1.6 system-ui,sans-serif;word-break:keep-all;overflow-wrap:break-word;margin:0}main{max-width:760px;margin:auto;padding:24px 16px}section,article{background:#fff;padding:20px;border:1px solid #cadbd1;border-radius:12px;margin:12px 0}label{display:block;margin:12px 0}input{display:block;width:100%;min-width:0;background:#fff;color:#173f36;border:1px solid #9ebbad;border-radius:8px;padding:12px;font:inherit}button,a{display:inline-block;padding:10px 14px;border:1px solid #17634f;border-radius:8px;background:#17634f;color:#fff;font:inherit;text-decoration:none;margin:4px 4px 4px 0;cursor:pointer}button:disabled{opacity:.5}dd{margin:0 0 10px;overflow-wrap:anywhere}dt{font-weight:650}svg{max-width:100%;width:260px;height:130px;border:1px solid #cadbd1}[hidden]{display:none!important}';
async function hash(s){return "'sha256-"+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))))+"'"}
export async function renderGuroIdentityPage(request){
 const invite=new URL(request.url).pathname==='/guro/invite';
 const title=invite?'구로마을 관리자 등록':'내 연명 작성 내역';
 const headers={'cache-control':'private, no-store','content-type':'text/html; charset=utf-8','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer','x-frame-options':'DENY','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; script-src "+await hash(SCRIPT)+"; style-src "+await hash(STYLE)+"; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'"};
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});
 const html='<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>'+STYLE+'</style><main><a href="/guro">구로마을 홈</a><h1>'+title+'</h1><section><p id="status" role="status">에코디 인증 확인 중</p><button id="login" type="button">에코디 로그인 / 계정 선택</button>'+ (invite?'<p>초대 링크는 한 계정에만 등록되며 다른 사람은 재사용할 수 없습니다.</p><button id="action" type="button">관리자 등록</button><a id="manage" href="/guro/manage" hidden>관리자 화면</a>':'<label>접수번호<input id="receipt" maxlength="36" autocomplete="off"></label><label>개인 확인코드<input id="claim" maxlength="36" autocomplete="off"></label><button id="action" type="button">내 작성 내역 연결</button>')+'</section><div id="records"></div></main><script>'+SCRIPT+'</script></html>';
 return new Response(request.method==='HEAD'?null:html,{headers});
}
