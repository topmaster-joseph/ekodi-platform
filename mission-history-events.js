// MISSION-HISTORY-EVENTS-001 (2026-12-27 소유자 지시): 홈페이지에 등록된 행사는 항상 모두 선교회 연혁에 넣는다.
// 원본은 활동 페이지(봉사·행사, 활동 목록) 한 곳이다. 행사를 그곳에 등록하면 시작일부터 연혁에 저절로 나온다.
// - 연혁에 다듬어 적은 줄은 data-activity-keys로 짝을 밝혀 중복을 막는다.
// - 다른 행사들을 묶어 소개하는 줄은 활동 페이지에서 data-history="skip"으로 표시한다.
const attr=(tag,name)=>tag.match(new RegExp('\\s'+name+'="([^"]*)"'))?.[1]||'';
const text=html=>html.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
export const missionHistoryToday=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(now);

export function registeredMissionEvents(activitiesHtml){
  const events=new Map();
  for(const [,tag,body] of String(activitiesHtml).matchAll(/<article\b([^>]*\sdata-(?:event|activity)-item\b[^>]*)>([\s\S]*?)<\/article>/g)){
    const time=body.match(/<time\b([^>]*)>/)?.[1]||'',key=attr(tag,'data-activity-key');
    const start=attr(time,'data-event-date')||attr(time,'datetime'),title=text(body.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1]||'');
    if(!key||!/^\d{4}(?:-\d{2}){0,2}$/.test(start)||!title||attr(tag,'data-history')==='skip'||events.has(key))continue;
    events.set(key,{key,start,end:attr(time,'data-event-end'),title:title.replace(new RegExp('^'+start.slice(0,4)+'\\s+'),'')});
  }
  return [...events.values()];
}
export function missionHistoryDay(start,end=''){
  const [,month,day]=start.split('-');
  if(!month)return '';
  if(!day)return Number(month)+'월';
  if(!end||end===start)return month+'.'+day;
  return month+'.'+day+'–'+(end.slice(0,7)===start.slice(0,7)?end.slice(8):end.slice(5).replace('-','.'));
}
const escape=value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const row=({keys='',recurring=false,date='',day='',title,link=''})=>'<li'+(keys?' data-activity-keys="'+escape(keys)+'"':'')+(recurring?' class="history-recurring"':'')+'>'
  +(day?'<time class="history-day" datetime="'+date+'">'+day+'</time>':'<span class="history-day" aria-hidden="true"></span>')
  +'<span>'+(link?'<a href="'+escape(link)+'">'+title+'</a>':title)+'</span></li>';
const itemHtml=event=>row({keys:event.key,date:event.start,day:missionHistoryDay(event.start,event.end),title:event.title});
const recurring=item=>/^<li\b[^>]*history-recurring/.test(item),date=item=>item.match(/<time\b[^>]*\sdatetime="([^"]*)"/)?.[1]||'';
const order=(a,b)=>Number(recurring(b))-Number(recurring(a))||date(b).localeCompare(date(a));
// 연도별 묶음(years: 연도 → <li> 목록)으로 연혁 목록 전체를 다시 쓴다.
function writeTimeline(html,years){
  const open=html.indexOf('<ol class="mission-history-timeline'),from=html.indexOf('>',open)+1,to=html.indexOf('</ol>',from);
  if(open<0||to<0)return html;
  const body=[...years].sort((a,b)=>b[0].localeCompare(a[0])).map(([year,items])=>'<li class="mission-history-entry history-year" id="history-'+year+'"><div class="mission-history-date"><time datetime="'+year+'">'+year+'</time></div><ul class="history-items">'
    +[...items].sort(order).join('')+'</ul></li>').join('\n');
  return html.slice(0,from)+'\n'+body+'\n'+html.slice(to);
}
// SITE-HISTORY-MANAGE-001: 「사이트관리 › 연혁관리」에 저장된 연혁. 읽지 못했거나 비어 있으면 페이지에 적어 둔 연혁을 그대로 쓴다.
export function applyManagedMissionHistory(historyHtml,items){
  const html=String(historyHtml),years=new Map();
  for(const item of Array.isArray(items)?items:[]){
    if(!/^\d{4}$/.test(item?.year)||!item.title)continue;
    const monthOnly=/^\d{1,2}월/.test(item.day||'');
    const list=years.get(item.year)||[];years.set(item.year,list);
    list.push(row({keys:(item.keys||[]).join(' '),recurring:item.recurring===true,date:escape(String(item.date||'').slice(0,monthOnly?7:10)),day:escape(item.day),title:escape(item.title),link:item.link}));
  }
  return years.size?writeTimeline(html,years):html;
}
export function mergeMissionHistory(historyHtml,activitiesHtml,today=missionHistoryToday(),hidden=[]){
  const html=String(historyHtml),listed=new Set([...hidden,...[...html.matchAll(/\sdata-activity-keys="([^"]*)"/g)].flatMap(match=>match[1].split(/\s+/))]);
  const added=registeredMissionEvents(activitiesHtml).filter(event=>!listed.has(event.key)&&event.start<=today);
  if(!added.length)return html;
  const years=new Map();
  for(const [,year,items] of html.matchAll(/<li class="mission-history-entry history-year" id="history-(\d{4})">[\s\S]*?<ul class="history-items">([\s\S]*?)<\/ul><\/li>/g))years.set(year,items.match(/<li\b[\s\S]*?<\/li>/g)||[]);
  for(const event of added){const year=event.start.slice(0,4);years.set(year,[...(years.get(year)||[]),itemHtml(event)]);}
  return writeTimeline(html,years);
}
// 활동 페이지의 그 행사에 상세 페이지가 있으면 연혁 제목에 연결한다(관리 화면에서 정한 주소가 먼저다).
export function linkMissionHistory(historyHtml,activitiesHtml){
  const pages=new Map();
  for(const [,tag,body] of String(activitiesHtml).matchAll(/<article\b([^>]*\sdata-(?:event|activity)-item\b[^>]*)>([\s\S]*?)<\/article>/g)){
    const key=attr(tag,'data-activity-key'),href=body.match(/<a\b[^>]*\shref="(\/[^"\/][^"]*)"/)?.[1];
    if(key&&href&&!pages.has(key))pages.set(key,href);
  }
  return String(historyHtml).replace(/(<li data-activity-keys="([^"]*)"[^>]*>(?:<time\b[^>]*>[^<]*<\/time>|<span\b[^>]*><\/span>)<span>)([^<]+)(<\/span><\/li>)/g,(all,head,keys,title,tail)=>{
    const href=keys.split(/\s+/).map(key=>pages.get(key)).find(Boolean);
    return href?head+'<a href="'+href+'">'+title+'</a>'+tail:all;
  });
}
