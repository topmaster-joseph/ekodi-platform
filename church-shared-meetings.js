// 교회·선교회 공유 일정의 정기모임 정리(2026-12-30 소유자 지시).
// 같은 모임이 정기 일정(주일예배·토요 성경토론)과 공개된 모임 자료(주일모임·에코디 토요모임) 두 이름으로 겹쳐 보이지 않게
// 표시 이름(label)을 「주일모임」·「토요모임」으로 하나로 맞추고, 공개된 말씀 제목을 description 으로 붙인다.
// title 은 같은 자료를 쓰는 다른 화면(에코디 동행 등)을 위해 바꾸지 않는다.
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const SATURDAY_DEFAULTS=new Set(['토요 성경토론과 함께하는 식사','토요 성경토론과 식사','에코디 토요모임']);
const text=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const clock=value=>/^([01]\d|2[0-3]):[0-5]\d/.test(String(value||''))?String(value).slice(0,5):'';
export const PAST_SCHEDULE_DAYS=92;
export function schedulePastStart(today,days=PAST_SCHEDULE_DAYS){
  const t=new Date(today+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-days);return t.toISOString().slice(0,10);
}
export function nameRegularMeetings(items){
  return items.map(item=>item.kind==='recurring-worship'?{...item,label:'주일모임'}
    :item.kind==='recurring-meeting'&&SATURDAY_DEFAULTS.has(item.title)?{...item,label:'토요모임'}:item);
}
// rows: 공개(is_published)된 모임 자료의 날짜·시간·제목만. 이미 있는 일정에는 말씀 제목만 붙이고, 없는 날짜는 새로 넣는다.
export function mergePublishedMeetings(items,rows,from){
  const out=[...items],done=new Set();
  for(const row of Array.isArray(rows)?rows:[]){
    const date=String(row?.service_date||''),type=row?.service_type;
    if(!DAY.test(date)||date<from||!['sunday','saturday'].includes(type)||done.has(type+date))continue;
    done.add(type+date);
    const topic=text(row.title,160),sunday=type==='sunday';
    const source=sunday?'ekodichurch':'ekodimission';
    const at=out.findIndex(x=>x.source===source&&x.date===date&&(sunday
      ?x.kind==='recurring-worship'||(/주일|연합예배/.test(x.title)&&!/(?:주일)?(?:예배|모임)\s*후/.test(x.title)):x.kind==='recurring-meeting'||/토요/.test(x.title)));
    if(at>=0){if(topic&&!out[at].description)out[at]={...out[at],description:topic};continue;}
    out.push({id:0,source,sourceLabel:sunday?'에코디교회':'에코디선교회',date,time:clock(row.service_time)||'11:00',venue:'에코디교회',
      title:sunday?'주일예배':'토요 성경토론과 함께하는 식사',label:sunday?'주일모임':'토요모임',...(topic?{description:topic}:{}),
      url:sunday?'/ekodichurch/worship/'+date+'/?view=bulletin':'/ekodimission?meeting='+date+'#saturday',
      kind:sunday?'recurring-worship':'recurring-meeting'});
  }
  return out;
}
// 주보 문장에서 읽은 행사는 이름이 조금씩 달라 같은 날 같은 행사가 여러 번 실릴 수 있다. 행사 종류가 같으면 하나만 남긴다.
const SAME_EVENT=[/공동의회/,/제직회/,/당회/,/성탄\S*예배/,/연탄/,/송구영신/,/연합예배/];
export function dropRepeatedBulletinEvents(items,others=[]){
  const isBulletin=x=>x.kind==='church-bulletin-event',kinds=x=>SAME_EVENT.filter(re=>re.test(x.title));
  const kept=[...items.filter(x=>!isBulletin(x)),...others],bulletin=[];
  // 시간이 적힌 소식을 먼저 살린다.
  for(const item of items.filter(isBulletin).sort((a,b)=>(b.time?1:0)-(a.time?1:0))){
    if([...kept,...bulletin].some(x=>x.date===item.date&&(!item.time||!x.time||x.time===item.time)&&kinds(item).some(re=>re.test(x.title))))continue;
    bulletin.push(item);
  }
  return items.filter(x=>!isBulletin(x)||bulletin.includes(x));
}
export async function readPublishedMeetings({url,apikey,from,fetcher=globalThis.fetch}){
  try{
    const query=new URLSearchParams({select:'service_type,service_date,service_time,title',is_published:'eq.true',
      service_type:'in.(sunday,saturday)',service_date:'gte.'+from,order:'service_date.asc',limit:'60'});
    const r=await fetcher(url+'/rest/v1/church_worship_materials?'+query,{headers:{apikey,accept:'application/json'},
      cache:'no-store',signal:AbortSignal.timeout(4000)});
    const rows=r.ok?await r.json():[];
    return Array.isArray(rows)?rows:[];
  }catch{return [];} // 자료를 읽지 못해도 주요일정은 계속 보인다.
}
