(()=>{
  'use strict';
  // MISSION-HISTORY-EVENTS-001: 토요모임 달력에 따로 등록된 특별 모임(성탄·송년 모임 등)도 연혁에 넣는다.
  // 매주 같은 정기 토요모임은 「1월 ~ 현재 토요모임」 한 줄로 이미 있으므로 넣지 않는다.
  const timeline=document.querySelector('.mission-history-timeline');
  if(!timeline)return;
  const make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;};
  function yearItems(year){
    const found=document.getElementById('history-'+year);
    if(found)return found.querySelector('.history-items');
    const entry=make('li','mission-history-entry history-year');entry.id='history-'+year;
    const head=make('div','mission-history-date'),time=make('time','',year),items=make('ul','history-items');
    time.dateTime=year;head.append(time);entry.append(head,items);
    timeline.insertBefore(entry,[...timeline.children].find(node=>node.id<entry.id)||null);
    return items;
  }
  function add(meeting){
    const items=yearItems(meeting.date.slice(0,4)),rows=[...items.children];
    const day=row=>row.querySelector('time')?.dateTime||'';
    // 활동 페이지에도 등록된 같은 날 같은 행사는 한 번만 보인다.
    if(rows.some(row=>day(row)===meeting.date&&meeting.title.includes(row.lastElementChild.textContent)))return;
    const row=make('li'),time=make('time','history-day',meeting.date.slice(5).replace('-','.'));
    const title=make('span'),link=make('a','',meeting.title);
    // 활동 페이지의 토요모임 탭에서 그날 모임을 바로 연다.
    link.href='/ekodimission/activities?meeting='+meeting.date+'#saturday-'+meeting.date;title.append(link);time.dateTime=meeting.date;row.append(time,title);
    items.insertBefore(row,rows.find(node=>!node.classList.contains('history-recurring')&&day(node)<meeting.date)||null);
  }
  (async()=>{
    let cursor='';
    for(let page=0;page<20;page++){
      const response=await fetch('/ekodimission/board/api/saturday/history?special=1&limit=24'+(cursor?'&cursor='+cursor:''),{headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
      if(!response.ok)return;
      const data=await response.json();
      if(data.special!==true)return;
      for(const meeting of data.items||[])if(meeting.status!=='cancelled')add(meeting);
      cursor=data.nextCursor||'';
      if(!cursor)return;
    }
  })().catch(()=>{});
})();
