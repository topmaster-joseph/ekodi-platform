(()=>{
'use strict';
// 온라인 동의 관리(MEMBER-CONSENT-001): 안건 만들기, 개인별 링크 보내기, 제출 현황, 마감 뒤 결과와 서명부 인쇄, 연락처 수정 링크.
const root=document.querySelector('[data-member-consent-admin]');if(!root)return;
const org=root.dataset.memberConsentAdmin,API='/storage/api/control/storage/google/member-consent/admin/'+org,SESSION='sb-renzehysxirjilvdxacv-auth-token',SVG='http://www.w3.org/2000/svg';
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':String(v))}n.append(...kids.flat().filter(x=>x!=null&&x!==false));return n};
const token=()=>{try{const v=JSON.parse(localStorage.getItem(SESSION)||'null'),s=v?.currentSession||v?.session||v;return s?.access_token&&(!s.expires_at||s.expires_at>Date.now()/1000+30)?s.access_token:''}catch{return''}};
const kst=v=>new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
const lastDay=v=>new Date(Date.parse(v)-60000).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'});
const today=()=>new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
const status=el('p',{class:'ma-note',role:'status','aria-live':'polite'}),body=el('div',{class:'ma-body'});
const say=(t,k='')=>{status.textContent=t;status.dataset.kind=k;status.hidden=!t};
async function call(path='',data){
  const t=token();if(!t)throw Object.assign(new Error('사이트 관리자 로그인이 필요합니다.'),{status:401});
  let r;try{r=await fetch(API+path,{method:data?'POST':'GET',cache:'no-store',headers:{authorization:'Bearer '+t,'content-type':'application/json'},body:data?JSON.stringify(data):undefined})}catch{throw new Error('인터넷 연결이 끊겼습니다. 새로 고쳐 처리됐는지 먼저 확인해 주세요.')}
  const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw Object.assign(new Error(d.error||`처리하지 못했습니다(${r.status}).`),{status:r.status});return d;
}
function signature(strokes){
  const svg=document.createElementNS(SVG,'svg');svg.setAttribute('viewBox','0 0 1000 400');svg.setAttribute('role','img');svg.setAttribute('aria-label','서명');
  for(const s of strokes){const p=document.createElementNS(SVG,'path');p.setAttribute('d','M'+s.map(q=>q.join(' ')).join(' L')+(s.length===1?' l0.1 0':''));p.setAttribute('fill','none');p.setAttribute('stroke','#111');p.setAttribute('stroke-width','9');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p)}
  return svg;
}
async function copy(text,done){try{await navigator.clipboard.writeText(text);say(done,'ok')}catch{prompt('아래 내용을 길게 눌러 복사해 주세요.',text)}}
const message=(o,name,title,link)=>`[${o.label}] ${name} 님, ${title?`「${title}」 안건의 동의 여부를 확인해 주세요.`:`${o.member}명부의 연락처를 확인하고 본인 번호로 고쳐 주세요.`}\n본인 전용 링크이니 다른 분께 전달하지 마세요.\n${link}`;
function share(o,name,title,link){
  const text=message(o,name,title,link);
  return el('span',{class:'ma-actions'},el('button',{type:'button',onclick:()=>copy(text,`${name} 님께 보낼 내용을 복사했습니다.`)},'복사'),
    navigator.share?el('button',{type:'button',onclick:()=>navigator.share({text}).catch(()=>{})},'보내기'):null);
}
let data=null;
const act=(path,payload,done)=>async()=>{say('처리하는 중입니다.');try{data=await call(path,payload);render();say(done,'ok')}catch(x){say(x.message,'error')}};
function createForm(o,voters){
  const area=(name,label,hint,rows=3)=>el('label',{},label,el('textarea',{name,rows,required:true,placeholder:hint}));
  const f=el('form',{class:'ma-form'},el('label',{},'안건 이름',el('input',{name:'title',maxlength:'120',required:true})),area('content','안건 내용','무엇을 어떻게 추진하는지',5),area('reason','추진 이유',''),
    area('budget','예산과 재원','예: 50만원, 일반재정 / 예산 없음',2),area('interest','이해관계',`안건과 이해관계가 있는 ${o.body} 구성원. 없으면 「없음」`,2),
    el('div',{class:'ma-two'},el('label',{},`${o.body} 결의한 날`,el('input',{type:'date',name:'resolved_on',value:today(),max:today(),required:true})),el('label',{},'동의 기간(일)',el('input',{type:'number',name:'days',min:'7',max:'60',value:'7',required:true}))),
    el('div',{class:'ma-box'},el('strong',{},`${o.meeting}에서 정해야 하는 안건`),el('ul',{},...o.exclusions.map(x=>el('li',{},x))),el('label',{class:'ma-check'},el('input',{type:'checkbox',name:'allowed',required:true}),`이 안건은 위에 해당하지 않고, 개정 ${o.rule}가 시행된 뒤 ${o.body}가 결의했습니다.`)),
    el('button',{type:'submit',class:'ma-primary'},`${voters.length}명에게 보낼 링크 만들기`));
  f.addEventListener('submit',async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f));
    if(!confirm(`재적 ${voters.length}명으로 동의 절차를 시작합니다.\n시작한 뒤에는 안건 내용을 고칠 수 없습니다.`))return;
    const b=f.querySelector('.ma-primary');b.disabled=true;say('개인별 링크를 만드는 중입니다.');
    try{data=await call('',{...v,days:Number(v.days),allowed:v.allowed==='on'});render();say('링크를 만들었습니다. 아래에서 한 분씩 보내 주세요.','ok')}catch(x){say(x.message,'error');b.disabled=false}});
  return el('details',{class:'ma-card'},el('summary',{},'+ 새 안건'),f);
}
function people(o,c){
  const open=c.phase==='open',done=c.phase==='closed';
  return el('div',{class:'ma-wrap'},el('table',{class:'ma-table'},el('thead',{},el('tr',{},...['이름','제출',...(open?['개인 링크']:done?['답','전화번호','서명']:[])].map(h=>el('th',{scope:'col'},h)))),
    el('tbody',{},...c.people.map(p=>el('tr',{},el('td',{},p.name),el('td',{},p.done?kst(p.answered_at):'기다림'),
      open?el('td',{},p.link?el('span',{class:'ma-actions'},share(o,p.name,c.title,p.link),el('button',{type:'button',onclick:()=>{if(confirm(`${p.name} 님의 새 링크를 만듭니다. 이전 링크는 쓸 수 없게 됩니다.`))act(`/${c.id}/reissue`,{person:p.id},'새 링크를 만들었습니다.')()}},'새 링크')):'완료'):null,
      done?el('td',{},p.answer?(p.answer==='yes'?'동의':'반대')+(p.wants_meeting?` · ${o.meeting} 요구`:''):'-'):null,done?el('td',{},p.phone_masked?p.phone_masked+(p.phone_shared?' (다른 분과 같은 번호)':''):'-'):null,
      done?el('td',{class:'ma-sign'},p.signature?.length?signature(p.signature):'-'):null)))));
}
const PHASE={open:'진행 중',closed:'마감',cancelled:'취소'};
function consentCard(o,c){
  const r=c.result,head=`${c.title} · ${PHASE[c.phase]} · ${c.total}명 중 ${c.answered}명 제출`;
  const card=el('details',{class:'ma-card',open:c.phase==='open'},el('summary',{},head),
    r?el('p',{class:'ma-result','data-ok':r.passed||null},`${r.passed?'확정':r.toMeeting?`${o.meeting}에서 다뤄야 함`:'확정되지 않음'} · 동의 ${r.yes} · 반대 ${r.no} · 답하지 않음 ${r.silent} (필요한 동의 ${r.needed}명 이상, 반대보다 많아야 함)`):null,
    c.cancel_reason?el('p',{},`취소 이유: ${c.cancel_reason}`):null,
    el('p',{class:'ma-text'},c.content),el('p',{},`이유: ${c.reason}`),el('p',{},`예산과 재원: ${c.budget}`),el('p',{},`이해관계: ${c.interest}`),el('p',{},`${o.body} 결의 ${c.resolved_on} · ${lastDay(c.closes_at)}까지`),
    c.phase==='open'?el('p',{class:'ma-small'},'마감 전에는 누가 어떻게 답했는지 보이지 않습니다.'):null,people(o,c),
    el('div',{class:'ma-actions'},c.phase==='open'?el('button',{type:'button',onclick:()=>{const reason=prompt('취소하는 이유를 적어 주세요. 받은 분들에게도 보입니다.');if(reason)act(`/${c.id}/cancel`,{reason},'안건을 취소했습니다.')()}},'안건 취소'):null,
      c.phase==='closed'?el('button',{type:'button',onclick:()=>{document.querySelectorAll('.ma-print').forEach(n=>n.classList.remove('ma-print'));card.classList.add('ma-print');card.open=true;print()}},'결과와 서명부 인쇄'):null));
  return card;
}
function contactLinks(o,members){
  const pick=el('select',{'aria-label':`${o.member} 선택`},...members.map(m=>el('option',{value:m.key},m.name))),out=el('div');
  const b=el('button',{type:'button',onclick:async()=>{b.disabled=true;try{const d=await call('/contact-link',{key:pick.value});out.replaceChildren(el('p',{},`${d.name} 님 전용 링크입니다. ${d.days}일 동안 쓸 수 있고, 이전 링크는 쓸 수 없습니다.`),share(o,d.name,'',d.link));say('연락처 수정 링크를 만들었습니다.','ok')}catch(x){say(x.message,'error')}b.disabled=false}},'링크 만들기');
  return el('details',{class:'ma-card'},el('summary',{},'연락처 수정 링크'),el('p',{},`본인이 링크를 열어 ${o.member}명부의 전화번호를 바로 고칩니다.`),el('div',{class:'ma-actions'},pick,b),out);
}
function render(){
  const {org:o,voters,excluded,consents,members,phone_changes:changes}=data,missing=voters.filter(v=>!v.has_phone),shared=voters.filter(v=>v.shared);
  body.replaceChildren(...[
    el('section',{class:'ma-card'},el('h2',{},`동의할 ${o.member} ${voters.length}명`),el('p',{},voters.map(v=>v.name).join(', ')||'없음'),
      data.duplicates.length?el('p',{class:'ma-warn'},`이름이 같아 구분할 수 없음: ${data.duplicates.join(', ')}`):null,
      voters.length<o.minMembers?el('p',{class:'ma-warn'},`${o.minMembers}명 이상이 되어야 시작할 수 있습니다.`):null,
      missing.length?el('p',{class:'ma-warn'},`전화번호 없음: ${missing.map(v=>v.name).join(', ')}. 링크에서 본인이 먼저 등록해야 서명할 수 있습니다.`):null,
      shared.length?el('p',{class:'ma-warn'},`같은 번호를 함께 쓰는 분: ${shared.map(v=>v.name).join(', ')}`):null,
      excluded.length?el('p',{class:'ma-small'},`제외: ${excluded.map(x=>`${x.name}(${x.reason})`).join(', ')}`):null),
    createForm(o,voters),contactLinks(o,members),...consents.map(c=>consentCard(o,c)),
    changes.length?el('details',{class:'ma-card'},el('summary',{},'연락처 변경 기록'),el('ul',{},...changes.map(x=>el('li',{},`${kst(x.created_at)} ${x.name} ${x.detail}`)))):null].filter(Boolean));
}
document.head.append(el('style',{},`.ma-body{display:grid;gap:10px;margin-top:8px}[data-member-consent-admin]{font-size:15px;line-height:1.5;color:#1f2933}[data-member-consent-admin] *{box-sizing:border-box}[data-member-consent-admin] p{margin:0;word-break:keep-all;overflow-wrap:anywhere}.ma-card{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px;border:1px solid #cfd8e0;border-radius:8px;background:#fff;min-width:0}details.ma-card{display:block}details.ma-card[open]>*+*{margin-top:8px}.ma-card h2{margin:0;font-size:1.05rem}.ma-card summary{cursor:pointer;font-weight:700;min-height:32px;word-break:keep-all}.ma-text{white-space:pre-wrap}.ma-form,.ma-form label{display:grid;gap:6px}.ma-form label{font-weight:600}.ma-form input,.ma-form textarea,.ma-card select{width:100%;min-height:44px;padding:8px 10px;border:1px solid #9aa8b5;border-radius:8px;font:inherit;font-weight:400;background:#fff;color:inherit}.ma-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.ma-box{padding:10px 12px;border-radius:8px;background:#f2f5f8}.ma-box ul,.ma-card ul{margin:4px 0;padding-left:20px}.ma-form .ma-check{display:flex;gap:8px;align-items:flex-start;font-weight:400}.ma-form .ma-check input{width:20px;min-height:20px;height:20px;flex:none}.ma-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.ma-actions select{flex:1 1 140px;width:auto}[data-member-consent-admin] button{min-height:40px;padding:0 12px;border:1px solid #1f5d4c;border-radius:8px;background:#fff;color:#1f5d4c;font:inherit;font-weight:600;cursor:pointer}[data-member-consent-admin] button.ma-primary{min-height:44px;background:#1f5d4c;color:#fff}[data-member-consent-admin] button:disabled{opacity:.55}.ma-wrap{overflow-x:auto}.ma-table{width:100%;border-collapse:collapse}.ma-table th,.ma-table td{padding:6px 8px;border-bottom:1px solid #dbe2e8;text-align:left;vertical-align:middle}.ma-table td:first-child{white-space:nowrap}@media(max-width:640px){.ma-table th,.ma-table td{padding:6px 4px}.ma-table img{width:72px}}.ma-sign svg{display:block;width:110px;height:44px}.ma-note,.ma-result,.ma-warn{padding:8px 12px;border-radius:8px;background:#eef3f7}.ma-note[data-kind=ok],.ma-result[data-ok]{background:#e6f4ea}.ma-note[data-kind=error]{background:#fde8e8;color:#8f1d1d}.ma-warn{background:#fff4d6}.ma-small{font-size:.92em;color:#52606d}@media print{body *{visibility:hidden}.ma-print,.ma-print *{visibility:visible}.ma-print{position:absolute;inset:0 0 auto 0;border:0}.ma-print button{display:none}}`));
root.replaceChildren(status,body);
async function load(){say('불러오는 중입니다.');try{data=await call();render();say('')}catch(x){say(x.message,'error');if(x.status===401)body.replaceChildren(el('a',{href:'/auth/?return_to='+encodeURIComponent(location.href)},'로그인'))}}
load();
})();
