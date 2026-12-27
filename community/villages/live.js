// 마을 주민 화면: 게시된 서버 내용만 읽어 12개 탭에 채운다. 읽지 못하면 원래 화면을 그대로 둔다.
const SLUG_RE=/^\/(?:village|community\/villages)\/([a-z][a-z0-9-]{1,38}[a-z0-9])(?:\/|$)/;
const pageSlug=path=>SLUG_RE.exec(path)?.[1]||'';
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const day=v=>{const t=String(v||'');return (t.includes('T')?new Date(Date.parse(t)+9*3600e3).toISOString():t).slice(0,10).replaceAll('-','.')};
const STATES={received:'접수',reviewing:'검토 중',answered:'답변',done:'처리 완료',declined:'추진 어려움'};
function el(tag,attrs,...kids){const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{})){if(v===false||v==null)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k==='value')n.value=v;else n.setAttribute(k,v===true?'':v)}for(const kid of kids.flat(3))if(kid!=null&&kid!==false&&kid!=='')n.append(kid);return n}
const https=v=>{try{return new URL(v).protocol==='https:'?v:''}catch{return ''}};
const PASS_KEY=slug=>'ekodi-village-resident:'+slug;
const passOf=slug=>{try{const p=JSON.parse(localStorage.getItem(PASS_KEY(slug))||'null');return p&&/^[0-9a-f]{64}$/.test(p.token)&&Date.parse(p.expiresAt)>Date.now()?p:null}catch{return null}};
const setPass=(slug,p)=>{try{if(p)localStorage.setItem(PASS_KEY(slug),JSON.stringify(p));else localStorage.removeItem(PASS_KEY(slug))}catch{}};
// 마을조직은 「직책: 이름」 줄을 표로, 회의록은 날짜가 있는 기록을 일자별로 보여준다.
const roster=c=>{const rows=String(c.body||'').split('\n').map(x=>x.trim()).filter(Boolean).map(x=>/^([^:：]{1,20})[:：]\s*(.+)$/.exec(x));return c.category==='people'&&rows.length&&rows.every(Boolean)?el('dl',{class:'village-facts'},rows.map(r=>[el('dt',{},r[1]),el('dd',{},r[2])])):null};
function minutes(list){return list.filter(c=>c.eventOn).sort((a,b)=>b.eventOn.localeCompare(a.eventOn)).map((c,i)=>el('details',{class:'village-minutes',open:i===0},el('summary',{},day(c.eventOn)+' '+c.title),article(c)))}
function article(c){
 const when=[c.eventOn&&day(c.eventOn),c.time,c.place].filter(Boolean).join(' · ');
 return el('div',{class:'village-content-item village-live'},el('h4',{},c.title),when&&el('p',{class:'village-when'},when),
  c.media&&el('img',{src:c.media,alt:c.mediaAlt||c.title,loading:'lazy',class:'village-photo'}),roster(c)||el('p',{class:'my-pre'},c.body),
  /^[\w-]{11}$/.test(c.youtube||'')&&el('p',{},el('a',{class:'action',href:'https://www.youtube.com/watch?v='+c.youtube,rel:'noopener'},'영상 보기')),
  el('p',{class:'village-source'},'기준일 '+day(c.asOf),(c.source||c.sourceUrl)?' · 출처: ':'',https(c.sourceUrl)?el('a',{href:c.sourceUrl,rel:'noopener'},c.source||new URL(c.sourceUrl).hostname):c.source||''))}
function financeView(f){const rows=side=>f.items.filter(i=>i.side===side).map(i=>el('tr',{},el('th',{scope:'row'},i.item),el('td',{},won(i.amount))));
 const table=(title,side,total)=>el('table',{class:'village-table'},el('caption',{},title),el('tbody',{},rows(side)),el('tfoot',{},el('tr',{},el('th',{scope:'row'},'합계'),el('td',{},won(total)))));
 return el('section',{class:'village-content-item village-live'},el('h4',{},f.year+'년 결산'),el('dl',{class:'village-facts'},el('dt',{},'수입'),el('dd',{},won(f.income)),el('dt',{},'지출'),el('dd',{},won(f.expense)),el('dt',{},'잔액'),el('dd',{},won(f.balance))),table('수입','income',f.income),table('지출','expense',f.expense),f.note&&el('p',{class:'my-pre'},f.note),el('p',{class:'village-source'},'기준일 '+day(f.asOf)+(f.approvedAt?' · 승인 '+day(f.approvedAt):' · 공개 전')))}
// 공용 지원사업 자료에서 마을이 살펴볼 만한 공고만 고른다. 자격은 판정하지 않는다.
const TOPIC=/마을|공동체|주민|농촌|농어촌|돌봄|도시재생|귀농|귀촌|사회적경제|자원봉사/;
const OTHER=/서울|부산|대구|인천|대전|울산|세종|경기|강원|충북|충남|충청|전북|경북|경남|경상|제주/;
function matchNotices(items,village,today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10)){
 const local=[village?.county,village?.town].filter(Boolean).map(x=>x.replace(/(군|시|구|읍|면|동)$/,''));
 return (Array.isArray(items)?items:[]).filter(i=>{const t=[i?.title,i?.summary,i?.target,...(Array.isArray(i?.tags)?i.tags:[])].join(' '),where=[i?.title,i?.region,i?.agency].join(' ');
  if(!i?.title||!https(i.url)||!TOPIC.test(t))return false;const near=local.some(x=>x.length>1&&where.includes(x))||/전남|전라남도|광주/.test(where);if(OTHER.test(where)&&!near)return false;
  const end=/(\d{4}-\d{2}-\d{2})\s*$/.exec(i.applicationPeriod||'')?.[1];return !end||end>=today}).slice(0,10)}
async function loadNotices(village){const r=await fetch('/support/api/opportunities',{credentials:'omit'});if(!r.ok)throw Error('support');const d=await r.json();return {at:d.fetchedAt||'',total:(d.items||[]).length,items:matchNotices(d.items,village)}}
function noticeList(n,use){return n.items.length?el('ul',{class:'village-notices'},n.items.map(i=>el('li',{},el('a',{href:i.url,rel:'noopener'},i.title),el('small',{},[i.agency,i.applicationPeriod||'접수기간 원문 확인',i.sourceName].filter(Boolean).join(' · ')),use&&el('button',{type:'button',class:'action',onclick:()=>use(i)},'글로 가져오기')))):el('p',{class:'muted'},'지금 살펴본 공고 '+n.total+'건 가운데 마을 활동과 맞는 공고가 없습니다.')}
function applyTheme(v){if(['blue','amber','plum'].includes(v?.theme))document.querySelector('.village-main')?.setAttribute('data-theme',v.theme)}
// 머리글에는 「주민 로그인」 하나, 들어온 뒤에는 이름과 「로그아웃」만 둔다(소유자 요청 2026-12-27).
// 이메일 등 다른 방법으로 로그인했으면 공용 머리글이 이름과 로그아웃을 보이므로 여기서는 더하지 않는다.
async function account(slug){
 const entry=document.querySelector('.village-my-entry');if(!entry)return;
 document.querySelector('.village-pass-logout')?.remove();const pass=passOf(slug);
 if(!pass){entry.textContent='주민 로그인';return}
 if(await import('/checkin/common.js').then(m=>m.token()).catch(()=>null))return;
 entry.textContent=pass.name+'님';
 const out=el('button',{type:'button',class:'village-pass-logout',onclick:async()=>{out.disabled=true;await fetch('/api/village/'+slug+'/resident-logout',{method:'POST',headers:{'content-type':'application/json','x-ekodi-village-request':'1','x-ekodi-village-resident':pass.token},body:'{}'}).catch(()=>{});setPass(slug,null);location.reload()}},'로그아웃');
 entry.after(out);
}
async function resident(slug){
 account(slug);
 const r=await fetch('/api/village/'+slug+'/public',{credentials:'omit'});if(!r.ok)return;const d=await r.json(),v=d.village;applyTheme(v);
 if(v.tagline){const p=document.querySelector('[data-live-tagline]');if(p){p.textContent=v.tagline;p.hidden=false}}
 const put=(id,nodes,first=true)=>{const panel=document.getElementById(id);if(!panel||!nodes.length)return;panel.querySelectorAll('[data-live-empty]').forEach(x=>x.hidden=true);const box=el('div',{class:'village-live-box'},nodes);const h=panel.querySelector('h3');if(first&&h)h.after(box);else panel.append(box)};
 const today=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
 for(const id of new Set(d.contents.map(c=>c.category))){let list=d.contents.filter(c=>c.category===id);
  if(id==='schedule'){const next=list.filter(c=>c.eventOn>=today).sort((a,b)=>a.eventOn.localeCompare(b.eventOn)),past=list.filter(c=>c.eventOn<today).sort((a,b)=>b.eventOn.localeCompare(a.eventOn));put(id,[...next.map(article),past.length?el('details',{},el('summary',{},'지난 일정 '+past.length+'건'),past.map(article)):null].filter(Boolean));continue}
  if(id==='records'){put(id,[...minutes(list),...list.filter(c=>!c.eventOn).map(article)]);continue}
  put(id,list.map(article))}
 if(v.official&&d.finance.length)put('finance',d.finance.map(financeView));
 const p=d.proposals,total=Object.values(p.counts).reduce((a,b)=>a+b,0),intake=document.querySelector('[data-live-intake]');
 if(intake&&v.proposalsEnabled)intake.replaceChildren(el('strong',{},'온라인 제안을 받고 있습니다. '),el('span',{},'행정 민원은 면사무소나 국민신문고로 접수해 주세요. '),el('a',{class:'action primary',href:'/village/'+slug+'/my#home'},'제안하기'));
 if(total||p.items.length)put('proposals',[el('p',{},Object.entries(STATES).filter(([k])=>p.counts[k]).map(([k,l])=>l+' '+p.counts[k]+'건').join(' · ')),...p.items.map(i=>el('div',{class:'village-content-item village-live'},el('h4',{},i.title),el('p',{class:'muted'},[i.area,STATES[i.state],day(i.createdAt)].filter(Boolean).join(' · ')),i.reply&&el('p',{class:'my-pre'},'답변: '+i.reply)))],true);
 const support=document.querySelector('[data-live-support]');if(support){let done=false;const go=()=>{if(done||support.closest('[data-panel]')?.hidden)return;done=true;support.textContent='공고를 살펴보고 있습니다…';loadNotices(v).then(n=>support.replaceChildren(el('h4',{},'지금 살펴볼 공고'),noticeList(n),el('p',{class:'village-source'},'출처: 에코디 지원사업(기업마당 등) · '+(n.at?new Date(n.at).toLocaleString('ko-KR',{dateStyle:'medium',timeStyle:'short'})+' 확인':'확인 시각 미표시')+' · 신청 자격은 공고 원문에서 확인하세요.'))).catch(()=>{support.textContent='공고를 불러오지 못했습니다. 아래 공고에서 확인하세요.'})};go();new MutationObserver(go).observe(support.closest('[data-panel]')||support,{attributes:true,attributeFilter:['hidden']})}
}
async function directory(){const r=await fetch('/api/village',{credentials:'omit'});if(!r.ok)return;const d=await r.json();document.dispatchEvent(new CustomEvent('ekodi:villages',{detail:d.villages||[]}))}
if(typeof document!=='undefined'){const slug=pageSlug(location.pathname);if(document.querySelector('.village-resident')&&slug)resident(slug).catch(()=>{});else if(document.querySelector('.village-directory'))directory().catch(()=>{})}
export {account,el,day,won,article,minutes,roster,passOf,setPass,financeView,matchNotices,loadNotices,noticeList,applyTheme,pageSlug,STATES};
