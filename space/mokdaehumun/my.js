// 조합 마이페이지: 조합원·상권관계자 화면과, 관리자에게만 열리는 「사이트관리」. 권한은 서버가 매번 확인한다.
import {token,loginUrl,consumeHandoff} from '/checkin/common.js';
const API='/api/mokdaehumun/channel',HOME='https://ekodi.kr/mokdaehumun';
const KIND={notice:'공지',project:'사업 안내',minutes:'회의록',event:'일정'};
const AUD={public:'누구나',approved:'조합원·상권관계자',member:'조합원만'};
const REL={member:'조합원',stakeholder:'상권관계자'};
const ANS={yes:'참석',maybe:'미정',no:'불참'};
const root=document.getElementById('ch-view'),tabs=document.getElementById('ch-tabs'),sayBox=document.getElementById('ch-say');
let me=null,admin=null,tab='news',section='posts',busy=false,dirty=false;
const el=(tag,props={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(v===undefined||v===false||v===null)continue;if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k==='class')n.className=v;else if(k==='value'||k==='checked')n[k]=v;else n.setAttribute(k,v===true?'':v)}n.append(...kids.flat(3).filter(x=>x||x===0));return n};
const btn=(t,fn,main)=>el('button',{type:'button',class:'ch-btn'+(main?' main':''),onclick:fn},t);
const field=(t,n)=>el('label',{},t,n);
const check=(n,t)=>el('label',{class:'check'},n,el('span',{},t));
const say=(t,bad)=>{sayBox.textContent=t||'';sayBox.classList.toggle('bad',Boolean(bad))};
const day=v=>{const d=new Date(/^\d{4}-\d\d-\d\d$/.test(v)?v+'T00:00:00+09:00':v);return isNaN(d)?'':d.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',weekday:'short'})};
const today=()=>new Date(Date.now()+9*36e5).toISOString().slice(0,10);
const leave=()=>!dirty||confirm('저장하지 않은 내용이 있습니다. 나갈까요?');
async function call(path,method='GET',body){
  const t=await token();if(!t)throw Object.assign(Error('로그인이 필요합니다.'),{status:401});
  const r=await fetch(API+path,{method,cache:'no-store',headers:{authorization:'Bearer '+t,'x-ekodi-channel-request':'1',...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}).catch(()=>null);
  if(!r)throw Error('연결하지 못했습니다. 인터넷을 확인하고 다시 해 주세요.');
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(d.error||'처리하지 못했습니다.'),{status:r.status,code:d.code});return d;
}
async function run(work){if(busy)return;busy=true;document.body.setAttribute('aria-busy','true');try{await work()}catch(e){say(e.message,true);if(e.status===401)gate()}finally{busy=false;document.body.removeAttribute('aria-busy')}}

/* 단톡방에 붙일 안내문: 조합원만 보는 글은 제목 대신 종류만 적는다(방에 조합원이 아닌 분이 있을 수 있다). */
function kakaoText(p){
  const open=p.kind==='minutes'||p.audience==='public',link=open?HOME+'#news-'+p.id:HOME+'/my#post-'+p.id;
  const lines=['[목대후문자율상권조합 '+KIND[p.kind]+']'];
  if(p.kind!=='minutes'&&p.audience==='member')lines.push('조합원 전용 글이 올라왔습니다. 로그인해서 확인해 주세요.');
  else{lines.push(p.title);if(p.on)lines.push('일시: '+day(p.on)+(p.time?' '+p.time:''));if(p.place)lines.push('장소: '+p.place);if(p.summary)lines.push('',p.summary.slice(0,300));if(p.decisions?.length)lines.push('','결정사항',...p.decisions.map((d,i)=>i+1+'. '+d));if(p.rsvp)lines.push('','아래 주소에서 참석 여부를 알려 주세요.')}
  lines.push('',p.rsvp?HOME+'/my#post-'+p.id:link);return lines.join('\n');
}
async function copy(t){try{await navigator.clipboard.writeText(t);say('안내문을 복사했습니다. 단톡방에 붙여 넣으세요.')}catch{prompt('아래 내용을 길게 눌러 복사하세요.',t)}}

function postCard(p,extra){
  return el('article',{class:'ch-card',id:'post-'+p.id},el('p',{class:'muted'},[KIND[p.kind],p.on?day(p.on)+(p.time?' '+p.time:''):day(p.publishedAt),p.place,p.amendedAt&&'고침 '+day(p.amendedAt)].filter(Boolean).join(' · ')),el('h3',{},p.title),
    p.summary&&el('p',{class:'pre'},p.summary),p.decisions?.length>0&&[el('h4',{},'결정사항'),el('ol',{},p.decisions.map(d=>el('li',{},d)))],
    (p.body||p.attendees)&&el('details',{open:location.hash==='#post-'+p.id},el('summary',{},p.kind==='minutes'?'회의록 전문 보기':'자세히 보기'),p.attendees&&el('p',{},'참석: '+p.attendees),p.body&&el('p',{class:'pre'},p.body)),
    p.membersOnly&&el('p',{class:'muted'},'회의록 전문은 조합원만 볼 수 있습니다.'),
    p.links?.map(l=>el('p',{},el('a',{href:l.url,target:'_blank',rel:'noopener noreferrer'},'자료: '+l.label))),extra);
}
const empty=t=>el('p',{class:'ch-card muted'},t);
function rsvpRow(p){
  if(!p.rsvp)return null;if(p.on<today())return el('p',{class:'muted'},'지난 일정입니다.'+(me.rsvp[p.id]?' 내 응답: '+ANS[me.rsvp[p.id]]:''));
  return el('div',{class:'ch-row',role:'group','aria-label':'참석 여부'},Object.entries(ANS).map(([k,t])=>{const b=btn(t,()=>run(async()=>{await call('/rsvp/'+p.id,'POST',{answer:k});me.rsvp[p.id]=k;render();say('「'+t+'」으로 접수되었습니다.')}),me.rsvp[p.id]===k);b.setAttribute('aria-pressed',String(me.rsvp[p.id]===k));return b}));
}
const list=(kinds,none)=>{const l=me.posts.filter(p=>kinds.includes(p.kind));return l.length?l.map(p=>postCard(p,rsvpRow(p))):empty(none)};

/* 화면 */
const VIEWS={
  news:['소식',()=>[el('h2',{class:'sr-only'},'공지·사업 안내'),list(['notice','project'],'아직 올라온 소식이 없습니다.')]],
  events:['일정·참석',()=>{const l=me.posts.filter(p=>p.kind==='event').sort((a,b)=>a.on.localeCompare(b.on)),next=l.filter(p=>p.on>=today()),past=l.filter(p=>p.on<today()).reverse();return [el('h2',{},'다가오는 일정'),next.length?next.map(p=>postCard(p,rsvpRow(p))):empty('예정된 일정이 없습니다.'),past.length>0&&el('details',{},el('summary',{},'지난 일정 '+past.length+'건'),past.map(p=>postCard(p,rsvpRow(p))))]}],
  minutes:['회의록',()=>[el('h2',{class:'sr-only'},'회의록'),list(['minutes'],'확정된 회의록이 아직 없습니다.')]],
  opinions:['의견·질문',opinions],
  mine:['내 정보·알림',mine],
};
const OST={received:'답변 대기',answered:'답변 완료',withdrawn:'철회'};
function opinions(){
  const subject=el('input',{required:true,maxlength:100}),body=el('textarea',{required:true,rows:5,maxlength:3000}),share=el('input',{type:'checkbox'});
  return [el('h2',{},'의견·질문 남기기'),el('form',{class:'ch-card',oninput:()=>{dirty=true},onsubmit:e=>{e.preventDefault();run(async()=>{const r=await call('/opinions','POST',{subject:subject.value,body:body.value,shareOk:share.checked});dirty=false;await load();say(r.message)})}},field('제목',subject),field('내용',body),check(share,'다른 조합원·상권관계자에게 이름 없이 공개해도 좋습니다. (선택)'),el('div',{class:'ch-row'},el('button',{class:'ch-btn main',type:'submit'},'보내기'))),
    el('h2',{},'내가 남긴 의견'),me.opinions.length?me.opinions.map(o=>el('article',{class:'ch-card'},el('p',{class:'muted'},[day(o.created_at),OST[o.state],o.shared?'공개 중':''].filter(Boolean).join(' · ')),el('h3',{},o.subject),el('p',{class:'pre'},o.body),o.reply&&el('p',{class:'ch-note pre'},'답변: '+o.reply),o.state!=='withdrawn'&&el('div',{class:'ch-row'},btn('철회하고 내용 지우기',()=>{if(confirm('이 의견을 철회할까요? 내용과 답변이 지워집니다.'))run(async()=>{await call('/opinions/'+o.id+'/withdraw','POST',{});await load();say('철회했습니다.')})})))):empty('남긴 의견이 없습니다.'),
    me.shared.length>0&&[el('h2',{},'함께 보는 의견'),me.shared.map(o=>el('article',{class:'ch-card'},el('p',{class:'muted'},day(o.created_at)),el('h3',{},o.subject),el('p',{class:'pre'},o.body),o.reply&&el('p',{class:'ch-note pre'},'답변: '+o.reply)))]];
}
const keyBytes=v=>Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(v.length/4)*4,'=')),c=>c.charCodeAt(0));
const canPush=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
async function pushOn(){
  if(!canPush())throw Error('이 화면에서는 알림을 켤 수 없습니다. 안드로이드는 Chrome에서 열고, 아이폰은 Safari에서 「홈 화면에 추가」한 뒤 그 아이콘으로 열어 주세요.');
  if(await Notification.requestPermission()!=='granted')throw Error('알림이 허용되지 않았습니다. 브라우저 설정에서 ekodi.kr 알림을 허용해 주세요.');
  const reg=await navigator.serviceWorker.register('/notifications/sw.js',{scope:'/notifications/'});
  if(!reg.active)await new Promise((ok,no)=>{const w=reg.installing||reg.waiting,t=setTimeout(()=>no(Error('알림 준비가 늦어지고 있습니다. 다시 눌러 주세요.')),15000);w?.addEventListener('statechange',()=>{if(w.state==='activated'){clearTimeout(t);ok()}})});
  const want=keyBytes(me.vapid);let sub=await reg.pushManager.getSubscription();
  // 다른 서명키로 만든 옛 구독은 알림이 오지 않으므로 새로 만든다.
  if(sub){const have=sub.options?.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);if(!have||have.length!==want.length||!have.every((v,i)=>v===want[i])){await sub.unsubscribe();sub=null}}
  sub||=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:want});
  await call('/push','POST',{subscription:sub.toJSON()});
}
async function pushOff(){const reg=await navigator.serviceWorker?.getRegistration('/notifications/'),sub=await reg?.pushManager.getSubscription();if(!sub)throw Error('이 기기에는 켜진 알림이 없습니다.');await call('/push/off','POST',{endpoint:sub.endpoint})}
function mine(){
  return [el('h2',{},'휴대폰 알림'),el('div',{class:'ch-card'},el('p',{},me.devices?'알림을 켠 기기: '+me.devices+'대':'아직 켜진 기기가 없습니다. 켜면 새 공지·회의록·일정이 올라올 때 알려 드립니다.'),me.vapid?el('div',{class:'ch-row'},btn('이 기기에서 알림 켜기',()=>run(async()=>{await pushOn();await load();say('이 기기의 알림을 켰습니다.')}),true),me.devices>0&&btn('이 기기 알림 끄기',()=>run(async()=>{await pushOff();await load();say('이 기기의 알림을 껐습니다.')}))):el('p',{class:'muted'},'지금은 알림을 켤 수 없습니다.')),
    el('h2',{},'내 정보'),el('div',{class:'ch-card'},me.person?[el('p',{},me.person.name+(me.person.shop?' · '+me.person.shop:'')+' · '+REL[me.person.relation]),el('p',{class:'muted'},me.email)]:el('p',{},me.email+' (관리자)'),me.person&&el('div',{class:'ch-row'},btn('채널 탈퇴하고 내 정보 지우기',()=>{if(confirm('탈퇴할까요? 이름·상호·참석 응답·알림 정보가 지워지고, 다시 이용하려면 새로 신청해야 합니다.'))run(async()=>{const r=await call('/leave','POST',{});await load();say(r.message)})})))];
}

/* 이용 신청 */
function joinView(){
  const p=me.person;
  if(p?.status==='pending')return [el('h2',{},'승인을 기다리고 있습니다'),el('div',{class:'ch-card'},el('p',{},p.name+' · '+REL[p.relation]+(p.shop?' · '+p.shop:'')),el('p',{},'관리자가 확인하면 회의록 전문과 의견·참석 기능을 이용할 수 있습니다.'),el('div',{class:'ch-row'},btn('신청 취소하고 정보 지우기',()=>{if(confirm('신청을 취소할까요?'))run(async()=>{await call('/leave','POST',{});await load();say('신청을 취소했습니다.')})})))];
  const name=el('input',{required:true,maxlength:40,autocomplete:'name',value:p?.name||''}),shop=el('input',{maxlength:80,value:p?.shop||'',placeholder:'예: ○○식당'}),rel=el('select',{},Object.entries(REL).map(([k,t])=>el('option',{value:k},t))),ok=el('input',{type:'checkbox',required:true});
  rel.value=p?.relation||'member';
  return [el('h2',{},'이용 신청'),p?.status==='rejected'&&el('p',{class:'ch-note'},'지난 신청은 승인되지 않았습니다. 내용을 고쳐 다시 신청할 수 있습니다.'),el('form',{class:'ch-card',onsubmit:e=>{e.preventDefault();run(async()=>{const r=await call('/join','POST',{name:name.value,shop:shop.value,relation:rel.value,agreed:ok.checked});await load();say(r.message)})}},
    field('이름',name),field('상호 또는 소속',shop),field('구분',rel),el('p',{class:'muted'},'조합원은 회의록 전문까지, 상권관계자는 공지·사업 안내·일정과 의견 남기기를 이용합니다.'),
    el('p',{class:'ch-note'},'수집 항목: 이름, 상호·소속, 로그인 이메일. 이용 목적: 조합원·관계자 확인과 채널 이용. 보관 기간: 탈퇴할 때까지(거절된 신청은 30일). 동의하지 않아도 공개된 소식은 볼 수 있습니다.'),check(ok,'위 개인정보 이용에 동의합니다.'),el('div',{class:'ch-row'},el('button',{class:'ch-btn main',type:'submit'},'신청하기')))];
}

/* 사이트관리 */
const SECTIONS={posts:['글·회의록',posts],people:['이용자 승인',people],opinions:['의견 답변',answers],rsvp:['참석 현황',rsvps]};
async function manage(){if(!admin)admin=await call('/manage')}
function apply(d,t){admin=d;dirty=false;say(t);return refreshMe()}
async function refreshMe(){me=await call('/me');render()}
function manageView(){
  // run()은 다른 작업 중이면 무시되므로(알림에서 #manage 로 바로 열 때) 첫 불러오기에는 쓰지 않는다.
  if(!admin){manage().then(()=>{if(tab==='manage')render()},e=>say(e.message,true));return [el('p',{class:'muted'},'불러오는 중입니다.')]}
  const wait=admin.people.filter(p=>p.status==='pending').length,ask=admin.opinions.filter(o=>o.state==='received').length,n={people:wait,opinions:ask};
  return [el('nav',{class:'ch-tabs','aria-label':'사이트관리 메뉴'},Object.entries(SECTIONS).map(([k,[t]])=>el('button',{type:'button','aria-current':k===section?'page':false,onclick:()=>{if(!leave())return;dirty=false;section=k;say('');render()}},t+(n[k]?' ('+n[k]+')':'')))),SECTIONS[section][1]()];
}
function posts(){
  return [el('div',{class:'ch-row'},Object.entries(KIND).map(([k,t])=>btn(t+' 쓰기',()=>editor({kind:k}),k==='notice'))),el('h2',{},'작성한 글'),admin.posts.length?admin.posts.map(p=>{
    const act=(a,body,t)=>run(async()=>{const go=x=>call('/posts/'+p.id+'/'+a,'POST',{version:p.version,...body,...x});let d;try{d=await go()}catch(e){if(e.code!=='PERSONAL_DATA_CONFIRM')throw e;if(!confirm(e.message+'\n그대로 공개할까요?')){say('올리지 않았습니다.');return}d=await go({personalOk:true})}await apply(d,t)});
    const state=p.state==='published'?'올라감':p.live?'고치는 중 (이전 내용이 보이는 중)':'작성 중';
    return el('article',{class:'ch-card'},el('p',{class:'muted'},[KIND[p.kind],p.on&&day(p.on),p.kind==='minutes'?'전문은 조합원만':AUD[p.audience],state].filter(Boolean).join(' · ')),el('h3',{},p.title),el('div',{class:'ch-row'},
      p.state==='published'&&btn('단톡방 안내문 복사',()=>copy(kakaoText(p)),true),
      p.state!=='published'&&[btn((p.kind==='minutes'?'확정하고 ':'')+'올리기 + 알림',()=>{if(confirm('올리고 휴대폰 알림을 보낼까요?\n알림을 켠 이용자: '+admin.pushPeople+'명'))act('publish',{notify:true},'올렸습니다. 볼 수 있는 이용자에게 알림을 보냅니다.')},true),btn('알림 없이 올리기',()=>{if(confirm('알림 없이 올릴까요?'))act('publish',{notify:false},'올렸습니다.')})],
      btn('고치기',()=>editor(p)),p.live&&btn('내리기',()=>{if(confirm('이 글을 내릴까요? 이용자 화면에서 사라집니다.'))act('unpublish',{},'내렸습니다.')}),btn('지우기',()=>{if(confirm('목록에서 지울까요? 올렸던 내용은 기록으로 남습니다.'))act('archive',{},'지웠습니다.')})))}):empty('작성한 글이 없습니다.')];
}
function editor(p){
  const k=p.kind,f={},input=(n,t,a={})=>field(t,f[n]=el('input',{value:p[n]||'',...a})),area=(n,t,rows,a={})=>field(t,f[n]=el('textarea',{rows,value:n==='decisions'?(p.decisions||[]).join('\n'):p[n]||'',...a}));
  const aud=el('select',{},Object.entries(AUD).map(([v,t])=>el('option',{value:v},t)));aud.value=p.audience||'public';
  const rsvp=el('input',{type:'checkbox',checked:p.id?p.rsvp===true:true}),link=p.links?.[0]||{},url=el('input',{type:'url',value:link.url||'',placeholder:'https://',maxlength:800}),label=el('input',{value:link.label||'',maxlength:80,placeholder:'예: 회의자료'});
  const dated=k==='minutes'||k==='event';
  root.replaceChildren(el('h2',{},KIND[k]+(p.id?' 고치기':' 쓰기')),el('form',{class:'ch-card',oninput:()=>{dirty=true},onsubmit:e=>{e.preventDefault();run(async()=>{const doc={kind:k,audience:aud.value,rsvp:rsvp.checked,version:p.version,links:url.value?[{label:label.value,url:url.value},...(p.links||[]).slice(1)]:(p.links||[]).slice(1),...Object.fromEntries(Object.entries(f).map(([n,x])=>[n,x.value]))};await apply(await call(p.id?'/posts/'+p.id:'/posts',p.id?'PUT':'POST',doc),'저장했습니다. 아직 올라가지 않았습니다. 목록에서 올려 주세요.')})}},
    input('title','제목',{required:true,maxlength:120}),dated&&el('div',{class:'ch-two'},input('on',k==='minutes'?'회의 날짜':'날짜',{type:'date',required:true}),input('time','시간',{maxlength:40,placeholder:'예: 오후 3시'})),dated&&input('place','장소',{maxlength:120}),
    k!=='minutes'&&field('볼 수 있는 사람',aud),k==='minutes'&&el('p',{class:'ch-note'},'「요약」과 「결정사항」은 누구나 봅니다. 「참석자」·「회의록 전문」·「자료」는 조합원만 봅니다. 확인되지 않은 결정은 적지 마세요.'),
    area('summary',k==='minutes'?'요약 (누구나)':'짧은 소개 (단톡방 안내문에 들어갑니다)',3,{maxlength:2000}),k==='minutes'&&area('decisions','결정사항 (누구나, 한 줄에 하나씩)',4,{maxlength:20000}),k==='minutes'&&area('attendees','참석자 (조합원만)',2,{maxlength:2000}),area('body',k==='minutes'?'회의록 전문 (조합원만)':'내용',10,{maxlength:30000}),
    el('div',{class:'ch-two'},field('자료 주소 (구글 드라이브 등)',url),field('자료 이름',label)),k==='event'&&check(rsvp,'참석 여부를 받습니다.'),
    el('div',{class:'ch-row'},el('button',{class:'ch-btn main',type:'submit'},'저장'),btn('취소',()=>{if(leave()){dirty=false;say('');render()}}))));
  root.scrollIntoView();
}
function people(){
  const card=p=>{const act=(a,t)=>run(async()=>apply(await call('/people/'+p.user_id+'/'+a,'POST',{}),t));return el('article',{class:'ch-card'},el('h3',{},p.name+(p.shop?' · '+p.shop:'')),el('p',{class:'muted'},REL[p.relation]+' · '+p.email+' · 신청 '+day(p.created_at)),el('div',{class:'ch-row'},p.status!=='approved'&&btn('승인',()=>act('approve',p.name+'님을 승인했습니다.'),true),p.status==='pending'&&btn('거절',()=>{if(confirm(p.name+'님의 신청을 거절할까요?'))act('reject','거절했습니다.')}),p.status==='approved'&&btn('이용 해지',()=>{if(confirm(p.name+'님의 이용을 해지하고 정보를 지울까요?'))act('remove','해지했습니다.')})))};
  const by=s=>admin.people.filter(p=>p.status===s),group=(t,s,none)=>[el('h2',{},t+' '+by(s).length+'명'),by(s).length?by(s).map(card):none&&empty(none)];
  return [group('승인 대기','pending','기다리는 신청이 없습니다.'),group('이용 중','approved','아직 승인한 사람이 없습니다.'),by('rejected').length>0&&group('거절','rejected'),el('div',{class:'ch-row'},btn('가입 안내문 복사',()=>copy('[목대후문자율상권조합 소통 채널 안내]\n공지, 사업 안내, 회의록을 한곳에서 보실 수 있습니다.\n아래 주소에서 로그인하고 이용 신청을 해 주세요.\n\n'+HOME+'/my'),true))];
}
function answers(){return [el('h2',{},'의견·질문'),admin.opinions.length?admin.opinions.map(o=>{const r=el('textarea',{rows:3,maxlength:3000,value:o.reply||''}),s=el('input',{type:'checkbox',checked:Boolean(o.shared)});return el('article',{class:'ch-card'},el('p',{class:'muted'},[o.author_name||'탈퇴한 이용자',day(o.created_at),OST[o.state]].join(' · ')),el('h3',{},o.subject),el('p',{class:'pre'},o.body),field('답변',r),o.share_ok?check(s,'이름 없이 함께 보는 의견에 공개'):el('p',{class:'muted'},'작성자가 공개에 동의하지 않아 본인에게만 답변이 보입니다.'),el('div',{class:'ch-row'},btn('답변 저장',()=>run(async()=>apply(await call('/opinions/'+o.id+'/answer','POST',{reply:r.value,shared:s.checked}),'답변을 저장했습니다.')),true)))}):empty('들어온 의견이 없습니다.')]}
function rsvps(){
  const l=admin.posts.filter(p=>p.kind==='event'&&p.rsvp),ok=admin.people.filter(p=>p.status==='approved');
  const send=(p,userId,answer,t)=>run(async()=>apply(await call('/posts/'+p.id+'/rsvp','POST',{userId,answer}),t));
  const pick=(value,label)=>el('select',{'aria-label':label},Object.entries(ANS).map(([k,t])=>el('option',{value:k,selected:k===value},t)));
  return [el('h2',{},'참석 현황'),l.length?l.map(p=>{
    const a=admin.rsvp.filter(r=>r.post_id===p.id),rest=ok.filter(x=>!a.some(r=>r.user_id===x.user_id));
    const who=el('select',{'aria-label':'이용자'},rest.map(x=>el('option',{value:x.user_id},x.name+(x.shop?'('+x.shop+')':'')))),how=pick('yes','참석 여부');
    return el('article',{class:'ch-card'},el('p',{class:'muted'},day(p.on)+' '+(p.time||'')),el('h3',{},p.title),
      Object.entries(ANS).map(([k,t])=>el('p',{},t+' '+a.filter(r=>r.answer===k).length+'명')),
      a.map(r=>{const s=pick(r.answer,r.name+' 참석 여부');s.onchange=()=>send(p,r.user_id,s.value,r.name+'님의 응답을 고쳤습니다.');return el('div',{class:'ch-row'},el('span',{},r.name+(r.shop?'('+r.shop+')':'')),s,btn('삭제',()=>{if(confirm(r.name+'님의 응답을 지울까요?'))send(p,r.user_id,'',r.name+'님의 응답을 지웠습니다.')}))}),
      rest.length>0&&p.live&&el('div',{class:'ch-row'},who,how,btn('등록',()=>send(p,who.value,how.value,'응답을 등록했습니다.'),true)))}):empty('참석 여부를 받는 일정이 없습니다.')]}

/* 틀 */
function gate(){tabs.hidden=true;root.replaceChildren(el('div',{class:'ch-card'},el('h3',{},'로그인이 필요합니다'),el('p',{},'조합원과 상권관계자가 사업 안내, 회의록, 일정을 함께 보고 의견을 나누는 곳입니다. 처음이면 로그인한 뒤 이용 신청을 해 주세요.'),el('div',{class:'ch-row'},el('a',{class:'ch-btn main',id:'ch-login',href:loginUrl()},'로그인'),el('a',{class:'ch-btn',href:'/mokdaehumun#news'},'공개 소식 보기'))))}
function render(){
  if(!me)return;
  const inside=me.role!=='none',views=inside?{...VIEWS,...(me.canManage?{manage:['사이트관리',manageView]}:{})}:{};
  tabs.hidden=!inside;if(inside&&!views[tab])tab='news';
  tabs.replaceChildren(...Object.entries(views).map(([k,[t]])=>el('button',{type:'button','data-section':k==='manage'?'site':'my','aria-current':k===tab?'page':false,onclick:()=>{if(!leave())return;dirty=false;tab=k;say('');history.replaceState(null,'',location.pathname+location.search+'#'+k);render();scrollTo(0,0)}},t)),...(me.canManage?[el('a',{href:'/admin/',target:'_blank',rel:'noopener'},'플랫폼관리')]:[]));
  root.replaceChildren(...(inside?views[tab][1]():joinView()).flat(3).filter(Boolean));
}
function fromHash(){
  const h=location.hash.slice(1);if(!me)return;
  if(h.startsWith('post-')){const p=me.posts?.find(x=>'post-'+x.id===h);if(p)tab=p.kind==='minutes'?'minutes':p.kind==='event'?'events':'news';render();if(p)document.getElementById(h)?.scrollIntoView();else if(me.role!=='none')say('글을 찾을 수 없습니다. 내려갔거나 볼 수 있는 대상이 아닙니다.',true)}
  else{if(VIEWS[h]||h==='manage')tab=h;render()}
}
async function load(){me=await call('/me');admin=null;render()}
addEventListener('hashchange',()=>{if(leave()){dirty=false;fromHash()}});
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
const wanted=location.hash;await consumeHandoff().catch(()=>{});
// 로그인하고 돌아오면 주소의 #글 위치가 사라지므로 잠깐 기억해 둔다.
try{if(/^#(post-[0-9a-f-]{36}|[a-z]+)$/.test(wanted))sessionStorage.setItem('mokdaehumun-hash',wanted);else{const s=sessionStorage.getItem('mokdaehumun-hash');if(s)history.replaceState(null,'',location.pathname+location.search+s)}}catch{}
if(!await token())gate();else await run(async()=>{me=await call('/me');try{sessionStorage.removeItem('mokdaehumun-hash')}catch{}fromHash()});
