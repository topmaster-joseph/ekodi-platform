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
const itemHtml=event=>{
  const day=missionHistoryDay(event.start,event.end);
  return '<li data-activity-keys="'+event.key+'">'+(day?'<time class="history-day" datetime="'+event.start+'">'+day+'</time>':'<span class="history-day" aria-hidden="true"></span>')+'<span>'+event.title+'</span></li>';
};
export function mergeMissionHistory(historyHtml,activitiesHtml,today=missionHistoryToday()){
  const html=String(historyHtml),listed=new Set([...html.matchAll(/\sdata-activity-keys="([^"]*)"/g)].flatMap(match=>match[1].split(/\s+/)));
  const added=registeredMissionEvents(activitiesHtml).filter(event=>!listed.has(event.key)&&event.start<=today);
  if(!added.length)return html;
  const open=html.indexOf('<ol class="mission-history-timeline'),from=html.indexOf('>',open)+1,to=html.indexOf('</ol>',from);
  if(open<0||to<0)return html;
  const years=new Map();
  for(const [,year,items] of html.slice(from,to).matchAll(/<li class="mission-history-entry history-year" id="history-(\d{4})">[\s\S]*?<ul class="history-items">([\s\S]*?)<\/ul><\/li>/g))years.set(year,items.match(/<li\b[\s\S]*?<\/li>/g)||[]);
  for(const event of added){const year=event.start.slice(0,4);years.set(year,[...(years.get(year)||[]),itemHtml(event)]);}
  const recurring=item=>/^<li\b[^>]*history-recurring/.test(item),date=item=>item.match(/<time\b[^>]*\sdatetime="([^"]*)"/)?.[1]||'';
  const order=(a,b)=>Number(recurring(b))-Number(recurring(a))||date(b).localeCompare(date(a));
  const body=[...years].sort((a,b)=>b[0].localeCompare(a[0])).map(([year,items])=>'<li class="mission-history-entry history-year" id="history-'+year+'"><div class="mission-history-date"><time datetime="'+year+'">'+year+'</time></div><ul class="history-items">'+items.sort(order).join('')+'</ul></li>').join('\n');
  return html.slice(0,from)+'\n'+body+'\n'+html.slice(to);
}
