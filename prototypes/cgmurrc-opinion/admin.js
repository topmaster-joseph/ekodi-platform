// 주민 의견 관리 — 권한은 서버가 확인한다. 화면은 서버가 허용한 내용만 보여 준다.
const API='/api/cgmurrc/opinions/admin';
const $=id=>document.getElementById(id);
const STANCE={agree:'찬성·기대',improve:'보완 제안',concern:'우려·반대',question:'질문'};
const RELATION={'':'구분 안 함',resident:'주민',merchant:'상인',student:'학생·교직원',other:'기타'};
const STATUS={received:'확인 전',published:'공개 중',held:'비공개'};
const HANDLING={pending:'검토 중',forwarded:'무안군에 전달',reflected:'반영',not_adopted:'반영 어려움'};
let view=null,busy=false;
const drafts=new Map(); // 저장 전 답변: 다른 의견을 처리해도 지워지지 않게 둔다

// Central EKODI sign-in (ekodi.kr/auth, site=space) returns here with a one-use token in the
// fragment. Exchange it for a session exactly like the workspace admin pages do, in this tab only.
const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_'; // publishable key, already shipped in EKODI pages
const SESSION_KEY='ekodi-workspace-admin-session';
const TIMEOUT_MS=15000;
function storedSession(){try{const v=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');return v?.accessToken?v:null}catch{return null}}
function saveSession(v){try{sessionStorage.setItem(SESSION_KEY,JSON.stringify(v))}catch{}}
function clearSession(){try{sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem('ekodi-auth-token')}catch{}}
async function supabaseAuth(path,body){
  const r=await fetch(SUPABASE_URL+path,{method:'POST',headers:{apikey:SUPABASE_KEY,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(TIMEOUT_MS)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(d.msg||d.error_description||d.error||`auth_${r.status}`);
  return d;
}
function normalizeSession(d,current={}){return{accessToken:d.access_token||'',refreshToken:d.refresh_token||current.refreshToken||'',
  expiresAt:Number(d.expires_at||0)||Math.floor(Date.now()/1000)+Number(d.expires_in||3600),user:{email:d.user?.email||current.user?.email||''}}}
async function exchangeReturnToken(){
  const p=new URLSearchParams(location.hash.slice(1));
  const tokenHash=p.get('ekodi_token');
  if(!tokenHash)return;
  history.replaceState(null,'',location.pathname+location.search); // never leave the one-use token in the address bar
  const session=normalizeSession(await supabaseAuth('/auth/v1/verify',{token_hash:tokenHash,type:p.get('ekodi_type')||'email'}));
  if(!session.accessToken)throw new Error('login_exchange_failed');
  saveSession(session);
}
async function token(){
  const s=storedSession();
  if(s){
    const now=Math.floor(Date.now()/1000);
    if(!s.expiresAt||Number(s.expiresAt)>now+60)return s.accessToken;
    if(s.refreshToken){
      try{const next=normalizeSession(await supabaseAuth('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refreshToken}),s);if(next.accessToken){saveSession(next);return next.accessToken}}catch{}
    }
    clearSession();return '';
  }
  try{return sessionStorage.getItem('ekodi-auth-token')||''}catch{return ''}
}
function say(text,kind=''){const s=$('status');s.textContent=text;s.className='msg'+(kind?' '+kind:'');s.hidden=!text}
function el(tag,props={},...children){const e=document.createElement(tag);Object.assign(e,props);e.append(...children);return e}
function btn(label,onclick,cls=''){const b=el('button',{type:'button',className:cls,disabled:busy},label);b.addEventListener('click',onclick);return b}
async function call(method,body){
  const bearer=await token();
  const res=await fetch(API,{method,cache:'no-store',credentials:bearer?'omit':'same-origin',signal:AbortSignal.timeout(TIMEOUT_MS),headers:{
    ...(bearer?{authorization:'Bearer '+bearer}:{}),
    ...(body?{'content-type':'application/json','x-ekodi-intake-request':'1'}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:await res.json().catch(()=>null)};
}
async function load(){
  say('불러오는 중입니다.');
  try{await exchangeReturnToken()}catch{say('로그인 연결에 실패했습니다. 「관리자 로그인」을 다시 눌러 주세요.','err');return}
  try{
    const {res,data}=await call('GET');
    if(!res.ok||!data?.ok){if(res.status===401)clearSession();$('app').hidden=true;say(data?.error||'불러오지 못했습니다. 「다시 불러오기」를 눌러 주세요.','err');return}
    view=data;$('app').hidden=false;$('loginBtn').hidden=true;$('who').textContent=data.viewer?.email?`로그인: ${data.viewer.email}`:'';say('');render();
  }catch{say('서버에 연결하지 못했습니다. 「다시 불러오기」를 눌러 주세요.','err')}
}
async function act(body,done){
  if(busy)return;busy=true;render();
  try{
    const {res,data}=await call('POST',body);
    if(res.ok&&data?.ok){view=data;if(body.action==='answer'||body.action==='delete')drafts.delete(body.id);say(done,'ok')}
    else say(data?.error||'처리하지 못했습니다.','err');
  }catch{say('인터넷 연결을 확인해 주세요.','err')}
  finally{busy=false;render()}
}
const day=v=>new Date(Date.parse(v)+9*3600000).toISOString().slice(0,16).replace('T',' ');
const shown=()=>view.opinions.filter(o=>(!$('fStatus').value||o.status===$('fStatus').value)&&(!$('fTopic').value||o.topic===$('fTopic').value));
function render(){
  if(!view)return;
  if($('fTopic').options.length===1)for(const [k,v] of Object.entries(view.topics))$('fTopic').append(el('option',{value:k},v));
  const n=s=>view.opinions.filter(o=>o.status===s).length;
  $('sum').textContent=`전체 ${view.opinions.length}건 · 확인 전 ${n('received')} · 공개 중 ${n('published')} · 비공개 ${n('held')}`;
  const list=shown();
  $('list').replaceChildren(...(list.length?list.map(o=>{
    const d=drafts.get(o.id)||{reply:o.reply,handling:o.handling};
    const keep=()=>drafts.set(o.id,{reply:reply.value,handling:handling.value});
    const reply=el('textarea',{value:d.reply,maxLength:1000,rows:3,placeholder:'답변 (공개된 의견에만 함께 보입니다)'});reply.setAttribute('aria-label','답변');reply.addEventListener('input',keep);
    const handling=el('select',{},...Object.entries(HANDLING).map(([k,v])=>el('option',{value:k,selected:k===d.handling},v)));handling.setAttribute('aria-label','처리 상태');handling.addEventListener('change',keep);
    return el('article',{className:'op '+o.status},
      el('div',{className:'opmeta'},el('b',{},view.topics[o.topic]||o.topic),el('span',{},[STATUS[o.status],STANCE[o.stance],RELATION[o.relation],day(o.created_at)].join(' · '))),
      el('p',{},o.body),reply,
      el('div',{className:'row'},handling,btn('답변·상태 저장',()=>act({action:'answer',id:o.id,reply:reply.value,handling:handling.value},'저장했습니다.')),
        o.status==='published'?btn('비공개로',()=>act({action:'hold',id:o.id},'비공개로 바꿨습니다.')):btn('공개',()=>act({action:'publish',id:o.id},'공개했습니다.'),'primary'),
        ...(o.status==='received'?[btn('비공개로 분류',()=>act({action:'hold',id:o.id},'비공개로 분류했습니다.'))]:[]),
        btn('삭제',()=>{if(confirm('이 의견을 완전히 지울까요? 되돌릴 수 없습니다.'))act({action:'delete',id:o.id},'삭제했습니다.')},'danger')));
  }):[el('p',{className:'muted'},'해당하는 의견이 없습니다.')]));
}
for(const id of ['fStatus','fTopic'])$(id).addEventListener('change',render);
$('retry').addEventListener('click',load);
$('copy').addEventListener('click',async()=>{
  if(!view)return;
  const list=shown();
  const text=`청계면 도시재생 주민 의견 (${list.length}건)\n\n`+list.map((o,i)=>`${i+1}. [${view.topics[o.topic]||o.topic}] ${STANCE[o.stance]} · ${RELATION[o.relation]} · ${day(o.created_at)}\n${o.body}${o.reply?`\n→ 답변: ${o.reply}`:''}`).join('\n\n');
  try{await navigator.clipboard.writeText(text);say(`보이는 의견 ${list.length}건을 복사했습니다. 문서나 메일에 붙여 넣으세요.`,'ok')}catch{say('복사하지 못했습니다. 브라우저의 복사 권한을 확인해 주세요.','err')}
});
load();
