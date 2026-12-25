import COMMON_OCTOBER_2026 from './config/common-scripture/2026-10.json' with { type: 'json' };
import COMMON_NOVEMBER_2026 from './config/common-scripture/2026-11.json' with { type: 'json' };
import COMMON_DECEMBER_2026 from './config/common-scripture/2026-12.json' with { type: 'json' };
import COMMON_JANUARY_2027 from './config/common-scripture/2027-01.json' with { type: 'json' };
import OUTLINE_2027 from './config/common-scripture/2027-outline.json' with { type: 'json' };

// One file per month under config/common-scripture; register it here to publish it.
const REGISTRIES=Object.freeze({'2026-10':COMMON_OCTOBER_2026,'2026-11':COMMON_NOVEMBER_2026,'2026-12':COMMON_DECEMBER_2026,'2027-01':COMMON_JANUARY_2027});

// Yearly reference outlines (e.g. QTIN annual plan). Shown at the top of each month; never resolves a date.
const OUTLINES=Object.freeze({'2027':OUTLINE_2027});
export function commonScriptureOutline(month=''){
  const m=String(month).match(/^(\d{4})-(\d{2})$/);const outline=m&&OUTLINES[m[1]];
  const text=outline?.months?.[m?.[2]];
  return text?{month:String(month),text,status:outline.status||'reference',source:outline.source||'',id:outline.id||''}:null;
}

export function registeredCommonScriptureMonths(){return Object.keys(REGISTRIES).sort();}
export function commonScriptureRegistryId(month){return REGISTRIES[month]?.id||null;}

export function resolveCommonScripture(dateValue=''){
  const date=dateValue?String(dateValue):new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return {found:false,date,month:''};
  const month=date.slice(0,7),day=Number(date.slice(8,10)),registry=REGISTRIES[month];
  if(!registry||day<1||day>registry.readings.length)return {found:false,date,month};
  const title=Array.isArray(registry.titles)?registry.titles[day-1]||'':'';
  return {found:true,date,month,day,passage:registry.readings[day-1],...(title?{title}:{}),registryId:registry.id,schema:registry.schema,status:registry.status,authority:registry.authority,name:registry.nameKo};
}
export function commonScriptureSnapshot(month='2026-10'){
  const registry=REGISTRIES[month];
  if(!registry)return null;
  const outline=commonScriptureOutline(month);
  return {...registry,...(outline?{outline}:{}),readings:registry.readings.map((passage,index)=>({date:`${month}-${String(index+1).padStart(2,'0')}`,day:index+1,passage,...(registry.titles?.[index]?{title:registry.titles[index]}:{})}))};
}
export function handlePublicCommonScripture(request){
  const url=new URL(request.url);
  if(request.method!=='GET'||url.pathname.replace(/\/+$/,'')!=='/api/public/scripture/common')return null;
  const date=url.searchParams.get('date')||'';
  const month=url.searchParams.get('month')||'';
  const data=month?commonScriptureSnapshot(month):resolveCommonScripture(date);
  const outline=month&&!data?commonScriptureOutline(month):null;
  return new Response(JSON.stringify(data||{found:false,month,...(outline?{outline}:{})}),{status:data&&data.found!==false?200:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=300, s-maxage=900','x-ekodi-source-of-truth':'common-scripture-registry'}});
}
