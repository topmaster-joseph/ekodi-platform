(()=>{
'use strict';
// 온라인 동의 · 내 명부 연락처(MEMBER-CONSENT-001). 개인 링크(#토큰)로 열면 안건 동의와 연락처 수정, 로그인으로 열면 내 연락처 수정.
// 링크 값은 주소의 # 뒤에만 있어 서버 접속 기록에 남지 않으며, 같은 출처 API에 머리글로만 보낸다.
const root=document.querySelector('[data-member-consent]');if(!root)return;
const org=root.dataset.memberConsent;
const API='/storage/api/control/storage/google/member-consent',SESSION='sb-renzehysxirjilvdxacv-auth-token',KEEP='ekodi-member-consent';
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':String(v))}n.append(...kids.flat().filter(x=>x!=null&&x!==false));return n};
const kst=v=>new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
// 마감은 자정(다음 날 0시)이므로 사람이 읽는 마지막 날은 1분 전 날짜다.
const lastDay=v=>new Date(Date.parse(v)-60000).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'});
const session=()=>{try{const v=JSON.parse(localStorage.getItem(SESSION)||'null'),s=v?.currentSession||v?.session||v;return s?.access_token&&(!s.expires_at||s.expires_at>Date.now()/1000+30)?s:null}catch{return null}};
let token='';
{const h=location.hash.slice(1);if(TOKEN.test(h))token=h;else{try{const k=sessionStorage.getItem(KEEP)||'';if(TOKEN.test(k)){token=k;history.replaceState(null,'',location.pathname+location.search+'#'+k)}}catch{}}try{sessionStorage.removeItem(KEEP)}catch{}}
function login(){try{if(token)sessionStorage.setItem(KEEP,token)}catch{}location.assign('/auth/?return_to='+encodeURIComponent(location.origin+location.pathname))}
async function call(path,body){
  const s=session(),headers={'content-type':'application/json'};
  if(token)headers['x-ekodi-consent-token']=token;if(s)headers.authorization='Bearer '+s.access_token;
  let r;try{r=await fetch(API+path,{method:body?'POST':'GET',cache:'no-store',headers,body:body?JSON.stringify(body):undefined})}
  catch{throw new Error('인터넷 연결이 끊겼습니다. 연결을 확인한 뒤 화면을 새로 고쳐 제출됐는지 먼저 확인해 주세요.')}
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.ok)throw Object.assign(new Error(d.error||`처리하지 못했습니다(${r.status}).`),{status:r.status,code:d.code});
  return d;
}
const note=(text,kind='')=>el('p',{class:'mc-note','data-kind':kind||null,role:kind==='error'?'alert':'status'},text);
const phoneInput=(id,attrs={})=>el('input',{id,type:'tel',inputmode:'tel',autocomplete:'tel',maxlength:'20',placeholder:'010-1234-5678',...attrs});

// 명부 연락처: 저장하면 명부에 바로 반영된다.
function contact(me,orgInfo,path,done,open=false){
  const said=el('div'),input=phoneInput('mcNewPhone',{required:true}),save=el('button',{type:'submit'},'저장');
  const form=el('form',{class:'mc-form'},el('label',{for:'mcNewPhone'},'본인 휴대폰 번호'),el('div',{class:'mc-row'},input,save),said);
  form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;said.replaceChildren(note('저장하는 중입니다.'));
    try{const d=await call(path,{phone:input.value});await done(d.changed?`${orgInfo.member}명부의 연락처를 ${d.phone_masked}로 바꿨습니다.`:'명부에 이미 같은 번호로 등록되어 있습니다.')}
    catch(x){said.replaceChildren(note(x.message,'error'));save.disabled=false}});
  const warn=me.phone_shared?note('다른 분과 같은 번호로 등록되어 있습니다. 본인 번호가 있으면 바꿔 주세요.','warn'):null;
  return el('section',{class:'mc-card'},el('h2',{},`${orgInfo.member}명부 연락처`),el('p',{class:'mc-phone'},me.phone_masked||'등록된 번호가 없습니다.'),warn,
    el('details',{open:open||!me.phone_masked},el('summary',{},me.phone_masked?'연락처 수정':'연락처 등록'),form));
}
function pad(){
  const canvas=el('canvas',{width:'1000',height:'400',class:'mc-pad','aria-label':'자필서명 입력란'}),ctx=canvas.getContext('2d');
  let strokes=[],now=null;
  const style=()=>{ctx.lineWidth=9;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#111'};style();
  const at=e=>{const r=canvas.getBoundingClientRect();return[Math.round(Math.min(1000,Math.max(0,(e.clientX-r.left)*1000/r.width))),Math.round(Math.min(400,Math.max(0,(e.clientY-r.top)*400/r.height)))]};
  const count=()=>strokes.reduce((n,s)=>n+s.length,0);
  canvas.addEventListener('pointerdown',e=>{e.preventDefault();if(strokes.length>=80||count()>=5800)return;try{canvas.setPointerCapture(e.pointerId)}catch{}now=[at(e)];strokes.push(now)});
  canvas.addEventListener('pointermove',e=>{if(!now||count()>=5800)return;e.preventDefault();const p=at(e),q=now.at(-1);if(Math.hypot(p[0]-q[0],p[1]-q[1])<4)return;ctx.beginPath();ctx.moveTo(...q);ctx.lineTo(...p);ctx.stroke();now.push(p)});
  for(const t of ['pointerup','pointercancel'])canvas.addEventListener(t,()=>{now=null});
  return{canvas,strokes:()=>strokes,clear(){strokes=[];now=null;ctx.clearRect(0,0,1000,400)},ok(){const x=strokes.flat().map(p=>p[0]);return x.length>=8&&Math.max(...x)-Math.min(...x)>=40}};
}
function agenda(c){
  const rows=[['추진 이유',c.reason],['예산과 재원',c.budget],['이해관계',c.interest],['결의한 날',c.resolved_on],['동의 기간',`${lastDay(c.closes_at)}까지`],['제출 현황',`${c.total}명 중 ${c.answered}명`]];
  return el('section',{class:'mc-card'},el('h2',{},c.title),el('p',{class:'mc-text'},c.content),el('dl',{},...rows.flatMap(([k,v])=>[el('dt',{},k),el('dd',{},v)])));
}
function answerForm(d){
  const {consent:c,me}=d,said=el('div'),sign=pad(),phone=phoneInput('mcPhone',{required:true}),go=el('button',{type:'submit',class:'mc-primary'},'서명하고 제출');
  const radio=(v,t)=>el('label',{class:'mc-choice'},el('input',{type:'radio',name:'answer',value:v,required:true}),t);
  const form=el('form',{class:'mc-card mc-form'},el('h2',{},'동의 여부와 서명'),
    el('fieldset',{},el('legend',{},'이 안건을 추진하는 데'),radio('yes','동의합니다'),radio('no','반대합니다')),
    el('label',{class:'mc-check'},el('input',{type:'checkbox',name:'meeting'}),`이 안건을 ${d.org.meeting}에서 다룰 것을 요구합니다.`),
    el('label',{for:'mcPhone'},`1. 명부에 등록된 전화번호 (${me.phone_masked||'먼저 등록해 주세요'})`),phone,
    el('p',{class:'mc-label'},`2. 자필서명 · ${me.name}`),sign.canvas,el('div',{},el('button',{type:'button',onclick:()=>sign.clear()},'서명 다시 쓰기')),
    el('label',{class:'mc-check'},el('input',{type:'checkbox',name:'confirmed',required:true}),`본인 ${me.name}이며, 안건을 읽고 직접 서명합니다.`),said,go);
  form.addEventListener('submit',async e=>{e.preventDefault();
    if(!sign.ok()){said.replaceChildren(note('서명란에 이름을 자필로 써 주세요.','error'));return}
    const f=new FormData(form);go.disabled=true;said.replaceChildren(note('제출하는 중입니다.'));
    try{draw(await call('/sign',{answer:f.get('answer'),wants_meeting:f.get('meeting')==='on',phone:phone.value,signature:sign.strokes(),confirmed:f.get('confirmed')==='on',content_sha256:c.content_sha256}));scrollTo(0,0)}
    catch(x){said.replaceChildren(note(x.message,'error'));go.disabled=false}});
  return form;
}
function result(d){const r=d.consent.result;return el('section',{class:'mc-card'},el('h2',{},'결과'),note(r.passed?'확정되었습니다.':r.toMeeting?`${d.org.meeting}에서 다루게 됩니다.`:'확정되지 않았습니다.',r.passed?'ok':'warn'),el('p',{},`재적 ${r.total}명 · 동의 ${r.yes}명 · 반대 ${r.no}명 · 답하지 않음 ${r.silent}명`))}
function account(d){
  const s=session(),said=el('div'),b=el('button',{type:'button'},s?'지금 로그인한 계정 연결':'로그인하고 연결');
  b.addEventListener('click',async()=>{if(!session())return login();b.disabled=true;try{await call('/sign/account',{});said.replaceChildren(note('연결했습니다. 이제 마이페이지에서도 연락처를 수정할 수 있습니다.','ok'))}catch(x){said.replaceChildren(note(x.message,'error'));b.disabled=false}});
  return el('details',{class:'mc-card'},el('summary',{},'내 로그인 계정 연결(선택)'),el('p',{},`연결하면 이 링크가 없어도 ${d.org.label} 마이페이지에서 내 연락처를 수정할 수 있습니다.`),s?.user?.email?el('p',{},`로그인한 계정: ${s.user.email}`):null,b,said);
}
async function refresh(text){const d=await call('/sign');draw(d,text)}
function draw(d,text=''){
  const c=d.consent,out=[];
  if(text)out.push(note(text,'ok'));
  out.push(el('p',{class:'mc-hello'},`${d.me.name} 님`));
  if(c){
    if(c.phase==='cancelled')out.push(note(`취소된 안건입니다.${c.cancel_reason?` 이유: ${c.cancel_reason}`:''}`,'warn'));
    else if(d.me.answer)out.push(note(`${kst(d.me.answered_at)}에 「${d.me.answer==='yes'?'동의':'반대'}」로 제출하셨습니다.`,'ok'));
    else if(c.phase==='closed')out.push(note('동의 기간이 끝났습니다.','warn'));
    out.push(agenda(c));if(c.result)out.push(result(d));
  }
  const live=!c||c.phase==='open';
  if(live)out.push(contact(d.me,d.org,'/sign/phone',refresh,!c));
  if(c&&live&&!d.me.answer)out.push(d.me.phone_masked?answerForm(d):note('본인 번호를 먼저 등록하면 서명란이 열립니다.'));
  if(live)out.push(account(d));
  root.replaceChildren(...out);
}
async function mine(text=''){
  if(!session()){root.replaceChildren(el('section',{class:'mc-card'},el('p',{},'받으신 개인 링크로 열거나, 명부에 연결된 계정으로 로그인해 주세요.'),el('button',{type:'button',class:'mc-primary',onclick:login},'로그인')));return}
  const d=await call('/me/'+org);
  if(!d.linked){root.replaceChildren(el('section',{class:'mc-card'},el('p',{},`로그인한 계정이 아직 ${d.org.member}명부와 연결되지 않았습니다. ${d.org.label} 관리자에게 「연락처 수정 링크」를 요청해 한 번만 연결해 주세요.`)));return}
  root.replaceChildren(...[text?note(text,'ok'):null,el('p',{class:'mc-hello'},`${d.me.name} 님`),contact(d.me,d.org,`/me/${org}/phone`,mine,true),
    d.open.length?el('section',{class:'mc-card'},el('h2',{},'답을 기다리는 안건'),...d.open.map(o=>el('p',{},el('a',{href:o.link,onclick:()=>setTimeout(()=>location.reload(),0)},o.title),` · ${lastDay(o.closes_at)}까지`))):null].filter(Boolean));
}
document.head.append(el('style',{},`[data-member-consent]{display:grid;gap:12px;max-width:680px;font-size:16px;line-height:1.55;color:#1f2933}[data-member-consent] *{box-sizing:border-box}[data-member-consent] p{margin:0;word-break:keep-all;overflow-wrap:anywhere}.mc-hello{font-weight:700;font-size:1.1rem}.mc-card{display:grid;gap:10px;margin:0;padding:14px;border:1px solid #cfd8e0;border-radius:8px;background:#fff;min-width:0}details.mc-card{display:block}details.mc-card[open]>*+*{margin-top:10px}.mc-card h2{margin:0;font-size:1.1rem}.mc-card summary{cursor:pointer;font-weight:600;min-height:32px}.mc-text{white-space:pre-wrap}.mc-card dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0}.mc-card dt{font-weight:600}.mc-card dd{margin:0;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere}.mc-form{display:grid;gap:10px}.mc-form fieldset{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;border:0}.mc-form legend{margin-bottom:6px;font-weight:600}.mc-form>label,.mc-label{font-weight:600}.mc-choice,.mc-check{display:flex;align-items:center;gap:8px;min-height:44px}.mc-choice{flex:1 1 140px;padding:0 12px;border:1px solid #9aa8b5;border-radius:8px}.mc-form .mc-check{font-weight:400}.mc-form input[type=radio],.mc-form input[type=checkbox]{width:20px;height:20px;flex:none;margin:0}.mc-form input[type=tel]{width:100%;min-width:0;min-height:44px;padding:8px 10px;border:1px solid #9aa8b5;border-radius:8px;font:inherit;background:#fff;color:inherit}.mc-row{display:flex;gap:8px}.mc-row button{flex:none}[data-member-consent] button{min-height:44px;padding:0 14px;border:1px solid #1f5d4c;border-radius:8px;background:#fff;color:#1f5d4c;font:inherit;font-weight:600;cursor:pointer}[data-member-consent] button.mc-primary{background:#1f5d4c;color:#fff}[data-member-consent] button:disabled{opacity:.55;cursor:default}.mc-pad{display:block;width:100%;aspect-ratio:5/2;border:2px dashed #7b8a97;border-radius:8px;background:#fff;touch-action:none}.mc-phone{font-size:1.15rem;font-weight:700}[data-member-consent] .mc-note{padding:10px 12px;border-radius:8px;background:#eef3f7}[data-member-consent] .mc-note[data-kind=ok]{background:#e6f4ea}[data-member-consent] .mc-note[data-kind=warn]{background:#fff4d6}[data-member-consent] .mc-note[data-kind=error]{background:#fde8e8;color:#8f1d1d}`));
root.replaceChildren(note('불러오는 중입니다.'));
(token?refresh():mine()).catch(x=>root.replaceChildren(note(x.message,'error'),...(x.status===401&&!token?[el('button',{type:'button',onclick:login},'다시 로그인')]:[])));
})();
