// EKODI-MINUTES-MODULE-001 — 사이트 관리자용 회의록 화면. 모든 사이트가 이 화면 하나를 쓴다(/{사이트}/admin/minutes).
// 중앙 짧은 주소 /minutes/ 는 사용자 화면이 아니라 최고관리자 공통모듈 화면으로 보낸다. 데이터·권한은 Control API가 매번 확인한다.
import { MINUTES_DECISION_STATES, MINUTES_STATES, minutesSiteFromPath } from './workspace-minutes-core.js';

export const MINUTES_ASSET_VERSION = '20261223-1';
const PREFIX = '/minutes';
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; object-src 'none'";
const headers = (type, extra = {}) => ({ 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow, noarchive', 'cache-control': 'no-store', 'x-ekodi-route': 'workspace-minutes-page', ...extra });

export function isMinutesPagePath(pathname = '') { return pathname === PREFIX || pathname.startsWith(PREFIX + '/') || Boolean(minutesSiteFromPath(pathname)); }

export function minutesPageHtml(site) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow,noarchive"><title>회의록 · 사이트관리</title><link rel="stylesheet" href="${PREFIX}/app.css?v=${MINUTES_ASSET_VERSION}"></head>
<body data-site="${site}"><main id="minutesApp" class="mn">
<header class="mn-head"><h1>회의록</h1><nav id="mnTabs" class="mn-tabs" aria-label="회의록 메뉴" hidden><button type="button" data-view="list" aria-pressed="true">목록</button><button type="button" data-view="new">새 회의록</button><button type="button" data-view="settings">설정</button></nav></header>
<p id="mnNotice" class="mn-notice" role="status" aria-live="polite">확인하고 있습니다…</p>
<a id="mnLogin" class="mn-primary" href="#" hidden>관리자 로그인</a>
<section id="mnView"></section></main><script type="module" src="${PREFIX}/app.js?v=${MINUTES_ASSET_VERSION}"></script></body></html>`;
}

export const MINUTES_APP_JS = `import {token,loginUrl,consumeHandoff} from '/checkin/common.js';
const SITE=document.body.dataset.site,API='/api/workspace-minutes/'+encodeURIComponent(SITE);
const STATES=${JSON.stringify(MINUTES_STATES)},DECISIONS=${JSON.stringify(MINUTES_DECISION_STATES)};
const EVENTS={created:'작성',edited:'수정',"review-requested":'검수 요청',"changes-requested":'수정 요청',approved:'확정',comment:'의견',amended:'정정본 만듦',"amend-created":'정정본으로 작성',archived:'목록에서 뺌'};
const $=id=>document.getElementById(id),view=$('mnView'),notice=$('mnNotice'),tabs=$('mnTabs');
let settings={meetingTypes:[]},scope='',busy=false,dirty=false;
function el(tag,attrs,...kids){const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{})){if(v===false||v==null)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k==='value')n.value=v;else n.setAttribute(k,v===true?'':v)}for(const kid of kids.flat())if(kid!=null&&kid!==false)n.append(kid);return n}
function say(text,bad){notice.textContent=text||'';notice.hidden=!text;notice.classList.toggle('bad',Boolean(bad))}
async function call(path,method,body){const t=await token();if(!t){login();throw new Error('관리자 로그인이 필요합니다.')}
 const r=await fetch(API+path,{method:method||'GET',headers:{authorization:'Bearer '+t,accept:'application/json',...(body?{'content-type':'application/json'}:{}),'x-ekodi-minutes-request':'1'},body:body?JSON.stringify(body):undefined,cache:'no-store'}).catch(()=>null);
 if(!r)throw new Error('연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');const d=await r.json().catch(()=>({}));
 if(r.status===401)login();if(!r.ok)throw Object.assign(new Error(d.error||'처리하지 못했습니다.'),{code:d.code});return d}
function login(){const a=$('mnLogin');a.href=loginUrl();a.target='_top';a.hidden=false;tabs.hidden=true;view.replaceChildren()}
async function run(work){if(busy)return;busy=true;document.body.classList.add('busy');try{await work()}catch(e){say(e.message,true)}finally{busy=false;document.body.classList.remove('busy')}}
const at=v=>{try{return new Date(v).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}catch{return ''}};
const badge=s=>el('span',{class:'mn-badge '+s},STATES[s]||s);
function tab(name){for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.view===name))}
const leave=()=>!dirty||confirm('저장하지 않은 내용이 있습니다. 나갈까요?');
async function showList(q){dirty=false;tab('list');const d=await call(q?'?q='+encodeURIComponent(q):'');settings=d.settings;scope=d.scope;$('mnLogin').hidden=true;tabs.hidden=false;
 say(settings.enabled?'':'이 사이트의 관리자에게는 아직 꺼져 있습니다. 최고관리자만 보고 있습니다.');
 const input=el('input',{type:'search',value:q||'',placeholder:'제목·내용 검색','aria-label':'회의록 검색',maxlength:60});
 const form=el('form',{class:'mn-row',onsubmit:e=>{e.preventDefault();run(()=>showList(input.value.trim()))}},input,el('button',{type:'submit'},'검색'));
 const rows=d.minutes.map(m=>el('li',{},el('button',{type:'button',class:'mn-item',onclick:()=>run(()=>showOne(m.id))},el('span',{class:'mn-item-title'},m.title),el('span',{class:'mn-item-meta'},[m.meetingOn,m.meetingType].filter(Boolean).join(' · ')),badge(m.state))));
 view.replaceChildren(form,rows.length?el('ul',{class:'mn-list'},rows):el('p',{class:'mn-empty'},q?'찾는 회의록이 없습니다.':'아직 회의록이 없습니다. 「새 회의록」을 눌러 시작하세요.'))}
function field(label,node){return el('label',{class:'mn-field'},el('span',{},label),node)}
function rowsEditor(kind,items){const box=el('div',{class:'mn-rows'});
 const add=v=>{const row=el('div',{class:'mn-edit-row','data-kind':kind});row.append(el('input',{'data-f':'text',value:v?.text||'',placeholder:kind==='decision'?'결정 사항':'할 일',maxlength:1000,'aria-label':kind==='decision'?'결정 사항':'할 일'}));
  if(kind==='decision'){const s=el('select',{'data-f':'status','aria-label':'결정 상태'},Object.entries(DECISIONS).map(([k,t])=>el('option',{value:k},t)));s.value=v?.status||'check';row.append(s)}
  else row.append(el('input',{'data-f':'owner',value:v?.owner||'',placeholder:'담당자',maxlength:60,'aria-label':'담당자'}),el('input',{'data-f':'due',type:'date',value:v?.due||'','aria-label':'기한'}));
  row.append(el('button',{type:'button',onclick:()=>{row.remove();dirty=true}},'빼기'));box.append(row)};
 (items||[]).forEach(add);const wrap=el('div',{},box,el('button',{type:'button',onclick:()=>{add();dirty=true}},kind==='decision'?'+ 결정 추가':'+ 할 일 추가'));return wrap}
function collect(form){const v=n=>form.elements[n].value;const rows=k=>[...form.querySelectorAll('[data-kind="'+k+'"]')].map(r=>Object.fromEntries([...r.querySelectorAll('[data-f]')].map(x=>[x.dataset.f,x.value])));
 return {title:v('title'),meetingType:v('meetingType'),meetingOn:v('meetingOn'),time:v('time'),place:v('place'),attendees:v('attendees'),agenda:v('agenda'),discussion:v('discussion'),decisions:rows('decision'),tasks:rows('task')}}
function editor(m,id){const types=[...new Set([...settings.meetingTypes,...(m.meetingType?[m.meetingType]:[])])];const type=el('select',{name:'meetingType'},types.map(t=>el('option',{value:t},t)));type.value=m.meetingType||types[0]||'';
 const area=(n,r,max)=>el('textarea',{name:n,rows:r,maxlength:max,value:m[n]||''});
 const form=el('form',{class:'mn-form',oninput:()=>{dirty=true},onsubmit:e=>{e.preventDefault();run(async()=>{const doc=collect(form);const d=id?await call('/'+id,'PUT',{...doc,version:m.version}):await call('','POST',doc);dirty=false;await showOne(d.id);say('저장했습니다.')})}},
  field('제목',el('input',{name:'title',value:m.title||'',maxlength:200,required:true})),
  el('div',{class:'mn-grid'},field('회의 종류',type),field('날짜',el('input',{name:'meetingOn',type:'date',value:m.meetingOn||'',required:true})),field('시간',el('input',{name:'time',value:m.time||'',maxlength:60,placeholder:'예: 19:00~20:30'})),field('장소',el('input',{name:'place',value:m.place||'',maxlength:120}))),
  field('참석자',area('attendees',2,3000)),field('안건',area('agenda',3,5000)),field('논의 내용',area('discussion',10,30000)),
  el('fieldset',{},el('legend',{},'결정 사항'),rowsEditor('decision',m.decisions)),el('fieldset',{},el('legend',{},'후속 조치'),rowsEditor('task',m.tasks)),
  el('div',{class:'mn-row mn-save'},el('button',{type:'submit',class:'mn-primary'},'저장'),el('button',{type:'button',onclick:()=>{if(leave())run(()=>id?showOne(id):showList())}},'취소')));return form}
function showNew(draft){tab('new');const blank={meetingOn:new Date(Date.now()+9*3600e3).toISOString().slice(0,10)};
 const notes=el('textarea',{rows:6,maxlength:12000,placeholder:'회의 중 적은 메모나 녹취 글을 붙여 넣으세요.','aria-label':'회의 메모'});
 const ai=el('details',{class:'mn-ai',open:!draft},el('summary',{},'메모로 AI 초안 만들기'),notes,el('div',{class:'mn-row'},el('button',{type:'button',onclick:()=>run(async()=>{if(dirty&&!confirm('아래에 적은 내용을 AI 초안으로 바꿀까요?'))return;say('AI가 정리하고 있습니다. 1분 정도 걸릴 수 있습니다.');const d=await call('/ai-draft','POST',{notes:notes.value});showNew(d.draft);dirty=true;say('AI 초안입니다. 아직 저장되지 않았습니다. 이름·숫자·결정을 확인한 뒤 저장해 주세요.')})},'AI로 정리')),el('p',{class:'mn-help'},'메모는 에코디 AI(Cloudflare)로 보내 정리합니다. 민감한 내용은 빼고 넣어 주세요. AI는 저장하거나 확정하지 않습니다.'));
 view.replaceChildren(ai,editor({...blank,...draft,meetingOn:draft?.meetingOn||blank.meetingOn}))}
const block=(t,v)=>v?el('section',{class:'mn-block'},el('h3',{},t),el('p',{},v)):null;
async function showOne(id){const d=await call('/'+id),m=d.minutes;dirty=false;tab('');say('');
 const act=(name,extra)=>run(async()=>{const r=await call('/'+id+'/'+name,'POST',{version:m.version,...extra});await(name==='archive'?showList():showOne(r.id));say({submit:'검수를 요청했습니다.',approve:'확정했습니다. 이제 고칠 수 없고, 필요하면 정정본을 만듭니다.',changes:'수정을 요청했습니다.',comment:'의견을 남겼습니다.',amend:'정정본을 만들었습니다. 고친 뒤 다시 확정해 주세요.',archive:'목록에서 뺐습니다.'}[name])});
 const comment=el('textarea',{rows:2,maxlength:1000,placeholder:'의견 또는 고칠 내용','aria-label':'의견'});const buttons=[];const add=(t,fn,cls)=>buttons.push(el('button',{type:'button',class:cls||false,onclick:fn},t));
 if(m.state!=='approved')add('고치기',()=>{view.replaceChildren(editor(m,id))});
 if(m.state==='draft'||m.state==='changes_requested')add('검수 요청',()=>act('submit'),'mn-primary');
 if(m.state==='review')add('확정',()=>{if(confirm('이 내용으로 확정할까요? 확정하면 고칠 수 없습니다.'))act('approve')},'mn-primary');
 if(m.state==='approved')add('정정본 만들기',()=>act('amend'));
 add('인쇄·PDF',()=>print());if(m.state!=='approved')add('목록에서 빼기',()=>{if(confirm('이 회의록을 목록에서 뺄까요? 기록은 지워지지 않습니다.'))act('archive')});
 view.replaceChildren(el('article',{class:'mn-doc'},el('header',{},badge(m.state),el('h2',{},m.title),el('p',{class:'mn-item-meta'},[m.meetingType,m.meetingOn,m.time,m.place].filter(Boolean).join(' · ')),m.state==='approved'?el('p',{class:'mn-item-meta'},'확정: '+m.approvedBy+' · '+at(m.approvedAt)):null),
  block('참석자',m.attendees),block('안건',m.agenda),block('논의 내용',m.discussion),
  m.decisions?.length?el('section',{class:'mn-block'},el('h3',{},'결정 사항'),el('ul',{},m.decisions.map(x=>el('li',{},el('b',{},'['+(DECISIONS[x.status]||'')+'] '),x.text)))):null,
  m.tasks?.length?el('section',{class:'mn-block'},el('h3',{},'후속 조치'),el('ul',{},m.tasks.map(x=>el('li',{},x.text,el('small',{},' '+[x.owner&&'담당 '+x.owner,x.due&&'기한 '+x.due].filter(Boolean).join(' · ')))))):null),
  el('div',{class:'mn-row mn-actions'},buttons),
  el('section',{class:'mn-talk'},el('h3',{},'의견'),comment,el('div',{class:'mn-row'},el('button',{type:'button',onclick:()=>act('comment',{comment:comment.value})},'의견 남기기'),m.state==='review'?el('button',{type:'button',onclick:()=>act('changes',{comment:comment.value})},'수정 요청'):null),
   el('ul',{class:'mn-events'},d.events.map(e=>el('li',{},el('b',{},EVENTS[e.action]||e.action),' '+e.actor+' · '+at(e.at),e.detail?el('p',{},e.detail):null)))))}
function showSettings(){tab('settings');const types=el('textarea',{rows:6,value:settings.meetingTypes.join('\\n')}),check=el('input',{type:'checkbox'});check.checked=settings.independentApproval===true;
 view.replaceChildren(el('form',{class:'mn-form',oninput:()=>{dirty=true},onsubmit:e=>{e.preventDefault();run(async()=>{const d=await call('/settings','PUT',{meetingTypes:types.value.split('\\n'),independentApproval:check.checked});settings=d.settings;dirty=false;showSettings();say('이 사이트 설정을 저장했습니다.')})}},field('회의 종류 (한 줄에 하나)',types),el('label',{class:'mn-check'},check,' 작성자가 아닌 다른 관리자만 확정할 수 있게 하기'),el('div',{class:'mn-row'},el('button',{type:'submit',class:'mn-primary'},'저장')),el('p',{class:'mn-help'},'이 설정은 이 사이트에만 적용됩니다.')))}
tabs.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(!b||!leave())return;dirty=false;say('');if(b.dataset.view==='list')run(()=>showList());else if(b.dataset.view==='new')showNew();else showSettings()});
addEventListener('beforeunload',e=>{if(dirty)e.preventDefault()});
if(new URLSearchParams(location.search).get('embed'))document.documentElement.dataset.embed='1';
await consumeHandoff().catch(()=>{});if(await token())run(()=>showList());else{say('관리자 로그인이 필요합니다.');login()}
`;

export const MINUTES_CSS = `*{box-sizing:border-box}[hidden]{display:none!important}html{color-scheme:light}body{margin:0;background:#f6f8fa;color:#16283a;font:16px/1.5 system-ui,-apple-system,'Noto Sans KR',sans-serif;word-break:keep-all;overflow-wrap:anywhere}
.mn{max-width:960px;margin:0;padding:12px 14px 40px}html:not([data-embed]) .mn{margin:0 auto}.busy button{opacity:.6}
.mn-head{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-bottom:8px}h1{margin:0;font-size:1.35rem}h2{margin:.3em 0 .1em;font-size:1.3rem}h3{margin:0 0 4px;font-size:1rem}
button,input,select,textarea{font:inherit;color:inherit;border:1px solid #c7d2dd;border-radius:9px;background:#fff;padding:8px 11px;max-width:100%}button{cursor:pointer;min-height:40px}textarea{width:100%;resize:vertical}:focus-visible{outline:3px solid #0f766e55;outline-offset:1px}
.mn-primary{display:inline-block;background:#0f766e;border:1px solid #0f766e;border-radius:9px;color:#fff;font-weight:700;padding:8px 14px;text-decoration:none}
.mn-tabs{display:flex;flex-wrap:wrap;gap:6px}.mn-tabs [aria-pressed=true]{background:#16283a;color:#fff;border-color:#16283a}
.mn-notice{margin:0 0 10px;padding:9px 12px;border-radius:9px;background:#e8f5f3;color:#0b5b55}.mn-notice.bad{background:#fdecec;color:#991b1b}
.mn-row{display:flex;flex-wrap:wrap;gap:7px;margin:8px 0}.mn-row input[type=search]{flex:1 1 180px}
.mn-list,.mn-events{list-style:none;margin:0;padding:0;display:grid;gap:6px}.mn-item{width:100%;display:grid;grid-template-columns:1fr auto;gap:1px 10px;text-align:left;padding:10px 12px}.mn-item-title{font-weight:700}.mn-item-meta{grid-row:2;color:#52677b;font-size:.92rem;margin:0}.mn-item .mn-badge{grid-row:1/3;grid-column:2;align-self:center}
.mn-badge{display:inline-block;padding:2px 9px;border-radius:7px;font-size:.85rem;font-weight:700;background:#e5eaf0;color:#33485c;white-space:nowrap}.mn-badge.review{background:#fef3c7;color:#854d0e}.mn-badge.changes_requested{background:#fde4e4;color:#991b1b}.mn-badge.approved{background:#d3f0ea;color:#0b5b55}
.mn-empty,.mn-help{color:#52677b}.mn-help{font-size:.9rem;margin:6px 0}.mn-form{display:grid;gap:11px}.mn-field{display:grid;gap:3px;font-weight:600}.mn-field>*:not(span){font-weight:400;width:100%}.mn-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:9px}
fieldset{border:1px solid #d6dfe8;border-radius:10px;margin:0;padding:8px 11px 11px;min-width:0}legend{font-weight:700;padding:0 4px}.mn-rows{display:grid;gap:6px;margin-bottom:7px}.mn-edit-row{display:flex;flex-wrap:wrap;gap:6px}.mn-edit-row [data-f=text]{flex:1 1 260px}.mn-edit-row [data-f=owner]{flex:0 1 120px}
.mn-ai{border:1px solid #d6dfe8;border-radius:10px;background:#fff;padding:9px 12px;margin-bottom:12px}.mn-ai summary{cursor:pointer;font-weight:700}.mn-ai textarea{margin-top:8px}.mn-check{display:block}
.mn-doc{background:#fff;border:1px solid #d6dfe8;border-radius:10px;padding:14px 16px}.mn-block{margin-top:12px}.mn-block p{margin:0;white-space:pre-wrap}.mn-block ul{margin:0;padding-left:1.2em}.mn-talk{margin-top:14px}.mn-events li{border-top:1px solid #dfe6ed;padding-top:6px;font-size:.92rem}.mn-events p{margin:2px 0 0;white-space:pre-wrap}
@media(max-width:760px){.mn{padding:8px 8px 30px}.mn-doc{padding:11px}.mn-edit-row [data-f=text]{flex-basis:100%}}
@media print{body{background:#fff}.mn{max-width:none;padding:0}.mn-head,.mn-notice,.mn-actions,.mn-talk,.mn-doc .mn-badge{display:none!important}.mn-doc{border:0;padding:0}}
`;

export function routeMinutesPage(request) {
  const url = new URL(request.url);
  if (!isMinutesPagePath(url.pathname)) return null;
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: headers('text/plain; charset=utf-8', { allow: 'GET, HEAD' }) });
  const head = request.method === 'HEAD', send = (body, type, extra) => new Response(head ? null : body, { headers: headers(type, extra) });
  if (url.pathname === `${PREFIX}/app.js`) return send(MINUTES_APP_JS, 'text/javascript; charset=utf-8', { 'cache-control': 'public, max-age=300' });
  if (url.pathname === `${PREFIX}/app.css`) return send(MINUTES_CSS, 'text/css; charset=utf-8', { 'cache-control': 'public, max-age=300' });
  const site = minutesSiteFromPath(url.pathname);
  // 소식지 링크 자동 삽입 제외: 회의록 버튼 줄에 관계없는 링크가 끼지 않게 한다.
  if (site) return send(minutesPageHtml(site), 'text/html; charset=utf-8', { 'content-security-policy': CSP, 'x-frame-options': 'SAMEORIGIN', 'x-ekodi-newsletter-embed': 'v1' });
  return new Response(null, { status: 302, headers: { location: 'https://ekodi.kr/admin/services/engine-common?service=minutes', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow, noarchive' } });
}
