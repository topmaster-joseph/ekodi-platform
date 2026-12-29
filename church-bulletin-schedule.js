// 주보 「교회소식」의 날짜가 있는 행사·일정을 교회 주요일정에 자동 등록한다(2026-12-29 소유자 지시).
// 공개된 주보만 읽는다. 저장된 주보(교회소식)가 정본이고, 아직 저장 전인 주는 준비된 주보 페이지를 읽는다.
// 날짜·시간·장소는 주보에 적힌 것만 쓴다. 시간이 없으면 time='' 로 두고 추정하지 않는다.
import {CHURCH_BULLETIN_SOURCE_DEFAULT} from './church-monthly-official-news.js';

const PRIVATE=/회복|치유|투병|수술|입원|퇴원|병상|병원|질병|투석|항암|암\s*진단|건강을\s*위해|쾌유|확인\s*필요/;
const EVENT=/예배|모임|회의|총회|의회|행사|기도회|수련회|세미나|여행|식사|식탁|성찬|세례|절$|주일$|헌신|교육|봉사|심방|잔치|캠프|선교|특강|대회|축제|마켓|전도/;
const WEEKDAYS='일월화수목금토';
const iso=(y,m,d)=>{
  const t=new Date(Date.UTC(y,m-1,d));
  return t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):'';
};
const addDays=(day,n)=>{const t=new Date(day+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
const TIME=/(오전|오후|저녁|밤)\s*(\d{1,2})\s*(?:시(?:\s*(\d{1,2})\s*분|\s*(반))?|:(\d{2}))/;
function readTime(text){
  const m=text.match(TIME);
  if(!m)return '';
  let h=Number(m[2]);const min=m[4]?30:Number(m[3]||m[5]||0);
  if(m[1]!=='오전'&&h<12)h+=12;
  if(m[1]==='오전'&&h===12)h=0;
  return h<24&&min<60?String(h).padStart(2,'0')+':'+String(min).padStart(2,'0'):'';
}
function readVenue(text){
  if(/장소[^.)]*추후/.test(text))return '장소 추후 안내';
  const m=text.match(/장소\s*[:은는]\s*([^,.)·]{2,60})/)||text.match(/(?:^|[\s,)])([가-힣A-Za-z0-9]{2,20}(?:교회|센터|회관|광장|공원|대학교|식당|카페))에서/);
  return m?m[1].trim():'';
}
function readTitle(rest){
  let t=rest.replace(/\([^)]*(?:추후|시간|장소)[^)]*\)/g,'').replace(TIME,' ').replace(/^[\s,·:]*(?:은|는|에는|에|부터)?[\s,·:]+|^(?:은|는|에는|에)\s*/,'').trim();
  const union=t.match(/([가-힣A-Za-z0-9]+?)(?:와|과)\s*(?:함께\s*)?연합/);
  if(union&&/예배/.test(t))return union[1]+' 연합예배';
  t=t.replace(/[.!]+$/,'')
    .replace(/(?:이|가)\s*(?:있습니다|열립니다|진행됩니다)$|(?:을|를)\s*(?:드립니다|진행합니다|가집니다|엽니다|합니다)$|(?:으로|로)\s*(?:드립니다|모입니다)$|입니다$/,'')
    .replace(/^[\s,·:]+|[\s,·:]+$/g,'');
  return t.length<=60?t:'';
}
export function bulletinScheduleItems(serviceDate,announce){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(serviceDate||''))||!Array.isArray(announce))return [];
  const [year,month]=serviceDate.split('-').map(Number),out=[];
  const url='/ekodichurch/worship/'+serviceDate+'/?view=bulletin';
  for(const raw of announce){
    const line=String(raw||'').replace(/\s+/g,' ').trim();
    if(!line||line.length>300||PRIVATE.test(line)||/기도해\s*주세요/.test(line.split(/(?<=[다요)])\.\s/)[0]))continue;
    // 첫 문장에서 제목·날짜를, 줄 전체에서 시간·장소를 읽는다.
    const first=line.split(/(?<=[다요)])\.\s/)[0];
    let date='',rest='';
    const weekly=first.match(/^매주\s*([일월화수목금토])요일\s*(.*)$/);
    const dated=first.match(/^(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일\s*(?:\([^)]{1,4}\))?(.*)$/);
    const todayLine=first.match(/^오늘\s+(?!\d)(.*(?:이|가)\s*있습니다\.?)$/);
    if(weekly){
      if(!/있습니다\.?$/.test(first)||!readTime(first))continue;
      date=addDays(serviceDate,WEEKDAYS.indexOf(weekly[1]));rest=weekly[2];
    }else if(dated){
      if(/^\s*(?:까지|이전)/.test(dated[4]))continue;
      const m=Number(dated[2]);
      date=iso(Number(dated[1])||year+(m+6<month?1:0),m,Number(dated[3]));rest=dated[4];
    }else if(todayLine){date=serviceDate;rest=todayLine[1];}
    if(!date||date<serviceDate)continue;
    const title=readTitle(rest);
    if(!title||!EVENT.test(title))continue;
    out.push({id:0,source:'ekodichurch',sourceLabel:'에코디교회',date,time:readTime(line),venue:readVenue(line),
      title,url,kind:'church-bulletin-event'});
  }
  return out;
}
const key=v=>String(v||'').replace(/[\s·()「」]/g,'');
// 같은 날 같은 행사가 여러 주 주보에 실리면 가장 최근 주보가 이긴다. 이미 등록된 일정과도 겹치지 않게 한다.
export function mergeBulletinSchedule(items,weeks,today){
  const mine=[];
  for(const week of [...weeks].sort((a,b)=>b.service_date.localeCompare(a.service_date))){
    for(const event of bulletinScheduleItems(week.service_date,week.announce)){
      if(event.date<today)continue;
      const same=x=>x.date===event.date&&(key(x.title).includes(key(event.title))||key(event.title).includes(key(x.title)));
      if(mine.some(same)||items.some(x=>same(x)&&x.kind!=='recurring-worship'))continue;
      mine.push(event);
    }
  }
  // 연합예배로 드리는 주일에는 정기 「주일예배」를 겹쳐 표시하지 않는다.
  const union=new Set(mine.filter(e=>/연합예배/.test(e.title)&&new Date(e.date+'T00:00:00Z').getUTCDay()===0).map(e=>e.date));
  return [...items.filter(x=>!(x.kind==='recurring-worship'&&union.has(x.date))),...mine];
}
export function announceFromBulletinPage(html){
  const block=String(html||'').match(/data-b="announce"[^>]*>([\s\S]*?)<\/div>/);
  if(!block)return null;
  return [...block[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim()).filter(Boolean);
}
let cache={at:0,today:'',weeks:[]};
export async function readBulletinWeeks(env,{url,apikey,today,fetcher=globalThis.fetch,now=Date.now()}){
  if(cache.today===today&&now-cache.at<60_000)return cache.weeks;
  try{
    const query=new URLSearchParams({select:'service_date,announce:bulletin->announce',service_type:'eq.sunday',
      is_published:'eq.true',service_date:'gte.'+addDays(today,-35),order:'service_date.desc',limit:'8'});
    const r=await fetcher(url+'/rest/v1/church_worship_materials?'+query,{headers:{apikey,accept:'application/json'},
      cache:'no-store',signal:AbortSignal.timeout(4000)});
    if(!r.ok)return cache.weeks;
    const rows=await r.json();
    if(!Array.isArray(rows))return cache.weeks;
    const base=String(env?.CHURCH_BULLETIN_SOURCE||CHURCH_BULLETIN_SOURCE_DEFAULT).replace(/\/?$/,'/');
    const weeks=(await Promise.all(rows.map(async row=>{
      const service_date=String(row?.service_date||'');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(service_date))return null;
      if(Array.isArray(row.announce))return {service_date,announce:row.announce};
      const page=await fetcher(base+service_date+'/index.html',{signal:AbortSignal.timeout(4000)}).catch(()=>null);
      const announce=page?.ok?announceFromBulletinPage(await page.text()):null;
      return announce&&{service_date,announce};
    }))).filter(Boolean);
    cache={at:now,today,weeks};
    return weeks;
  }catch{return cache.weeks;} // 주보를 읽지 못해도 주요일정은 계속 보인다.
}
