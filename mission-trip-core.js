// EKODI Mission Trips — shared, dependency-free core (issue #12047).
// Used by the space worker (public API fallback + validation) and by tests.
// Every trip uses ONE common plan structure; per-trip data and permissions stay independent.

export const MISSION_TRIP_SCHEMA='ekodi-mission-trip/v1';
export const MISSION_TRIP_SLUG_RE=/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/;
export const MISSION_TRIP_LANGS=['ko','en','ja'];
export const MISSION_TRIP_ITEM_STATUSES=['confirmed','negotiating','tbd'];
export const MISSION_TRIP_PARTNER_STATUSES=['not_contacted','preparing','contacted','awaiting_reply','negotiating','visit_confirmed','visited'];
export const MISSION_TRIP_POST_KINDS=['opinion','question','prayer','schedule','notice'];
export const MISSION_TRIP_POST_STATUSES=['proposed','reviewing','planned','applied','held'];
export const MISSION_TRIP_INTEREST_LEVELS=['want','schedule_dependent','cost_dependent','considering','prayer_support'];
export const MISSION_TRIP_APPLICATION_TYPES=['participant','staff','family','partner'];
export const MISSION_TRIP_ROOM_TYPES=['twin','single','family','any'];
export const MISSION_TRIP_PLAN_SECTIONS=['basic','proposal','schedule','transport','lodging','partners','budget','polls','prep','education','prayer','records','ai'];

export function isMissionTripSlug(value){return MISSION_TRIP_SLUG_RE.test(String(value||''))}

// Localized text: either a plain string (Korean) or {ko,en,ja}. Missing languages fall back to Korean.
export function tripText(value,lang='ko'){
  if(value==null)return'';
  if(typeof value==='string'||typeof value==='number')return String(value);
  if(typeof value==='object'){
    const v=value[lang]??value.ko??value.en??value.ja;
    return v==null?'':String(v);
  }
  return'';
}

const clampInt=(value,min,max,fallback)=>{const n=Math.round(Number(value));return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback};

// Budget: per-person items scale with headcount, fixed items are split, room items follow room assignment.
export function computeMissionTripBudget(budget={},overrides={}){
  const people=clampInt(overrides.people??budget.people,1,500,10);
  const yenRate=Number(overrides.krwPer100Jpy??budget.fx?.krwPer100Jpy)||0;
  const lines=(Array.isArray(budget.items)?budget.items:[]).map(item=>{
    const kind=['per_person','fixed','room'].includes(item?.kind)?item.kind:'per_person';
    let total=0,rooms=0;
    if(kind==='per_person')total=clampInt(item.amount,0,100000000,0)*people;
    else if(kind==='fixed')total=clampInt(item.amount,0,1000000000,0);
    else{
      const capacity=clampInt(item.roomCapacity,1,20,2),nights=clampInt(item.nights,0,60,0);
      rooms=Math.ceil(people/capacity);total=rooms*nights*clampInt(item.amount,0,100000000,0);
    }
    const actual=item?.actual==null||item.actual===''?null:clampInt(item.actual,0,1000000000,0);
    return{key:String(item?.key||''),label:item?.label??'',kind,total,perPerson:Math.round(total/people),rooms,actual,quote:item?.quote??null};
  });
  const total=lines.reduce((sum,line)=>sum+line.total,0);
  const perPerson=Math.round(total/people);
  // subsidyRate(%)가 있으면 1인당 비용의 비율로 지원하고, 지원금은 천원 단위 반올림·참가비는 천원 단위 올림으로 맞춘다.
  const rate=overrides.subsidyPerPerson==null?clampInt(budget.subsidyRate,0,100,0):0;
  const subsidy=rate?Math.round(perPerson*rate/100000)*1000:clampInt(overrides.subsidyPerPerson??budget.subsidyPerPerson,0,100000000,0);
  const fee=rate?Math.ceil((perPerson-subsidy)/1000)*1000:Math.max(0,perPerson-subsidy);
  const actualTotal=lines.some(l=>l.actual!=null)?lines.reduce((s,l)=>s+(l.actual??0),0):null;
  const toJpy=krw=>yenRate>0?Math.round(krw/yenRate*100):null;
  return{people,lines,total,perPerson,subsidyRate:rate||null,subsidyPerPerson:subsidy,subsidyTotal:subsidy*people,feePerPerson:fee,feeTotal:fee*people,
    actualTotal,variance:actualTotal==null?null:actualTotal-total,krwPer100Jpy:yenRate||null,perPersonJpy:toJpy(perPerson),feePerPersonJpy:toJpy(fee)};
}

// Plan sanitizer: keeps the common structure, drops unknown sections and oversized values.
export function sanitizeMissionTripPlan(plan){
  if(!plan||typeof plan!=='object'||Array.isArray(plan))throw new Error('PLAN_INVALID');
  const out={schema:MISSION_TRIP_SCHEMA};
  for(const key of MISSION_TRIP_PLAN_SECTIONS)if(plan[key]!==undefined)out[key]=plan[key];
  const size=JSON.stringify(out).length;
  if(size>400000)throw new Error('PLAN_TOO_LARGE');
  for(const day of Array.isArray(out.schedule?.days)?out.schedule.days:[]){
    for(const item of Array.isArray(day.items)?day.items:[])if(item.status&&!MISSION_TRIP_ITEM_STATUSES.includes(item.status))throw new Error('ITEM_STATUS_INVALID');
  }
  for(const p of Array.isArray(out.partners?.items)?out.partners.items:[])if(p.contactStatus&&!MISSION_TRIP_PARTNER_STATUSES.includes(p.contactStatus))throw new Error('PARTNER_STATUS_INVALID');
  return out;
}

// Readiness for the header strip: share of prep tasks marked done.
export function missionTripReadiness(prep={}){
  const tasks=Array.isArray(prep.tasks)?prep.tasks:[];
  if(!tasks.length)return{done:0,total:0,percent:0};
  const done=tasks.filter(t=>t?.status==='done').length;
  return{done,total:tasks.length,percent:Math.round(done/tasks.length*100)};
}

// Public projection: what anonymous visitors may see. Ledger details stay operator-only.
export function publicMissionTripPlan(plan={}){
  const copy=JSON.parse(JSON.stringify(plan||{}));
  if(copy.budget){
    for(const item of Array.isArray(copy.budget.items)?copy.budget.items:[]){delete item.actual;delete item.receipts;delete item.privateNote}
    delete copy.budget.ledger;delete copy.budget.payments;
  }
  for(const p of Array.isArray(copy.partners?.items)?copy.partners.items:[]){delete p.privateLog;delete p.contactPerson}
  return copy;
}

export function missionTripPostError(input={}){
  const kind=String(input.kind||'');const body=String(input.body||'').trim();
  if(!MISSION_TRIP_POST_KINDS.includes(kind)||kind==='notice')return'POST_KIND_INVALID';
  if(body.length<2)return'POST_BODY_REQUIRED';
  if(body.length>2000)return'POST_BODY_TOO_LONG';
  if(input.target!=null&&!/^[a-z0-9:_-]{0,80}$/i.test(String(input.target)))return'POST_TARGET_INVALID';
  return'';
}

export function missionTripApplicationError(input={}){
  if(input.cancel===true)return'';
  if(input.consent!==true)return'PRIVACY_CONSENT_REQUIRED';
  const name=String(input.name||'').trim(),phone=String(input.phone||'').trim(),email=String(input.email||'').trim();
  if(name.length<2||name.length>40)return'NAME_REQUIRED';
  if(!/^[0-9+\-() ]{9,20}$/.test(phone))return'PHONE_INVALID';
  if(email&&!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email))return'EMAIL_INVALID';
  if(!MISSION_TRIP_APPLICATION_TYPES.includes(String(input.type||'participant')))return'TYPE_INVALID';
  if(!MISSION_TRIP_ROOM_TYPES.includes(String(input.room||'any')))return'ROOM_INVALID';
  const companions=Number(input.companions||0);if(!Number.isInteger(companions)||companions<0||companions>5)return'COMPANIONS_INVALID';
  return'';
}
