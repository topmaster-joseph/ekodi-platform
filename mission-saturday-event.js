// 에코디선교회 토요모임 특별행사 안내·참석 신청 (#13091, 2026-12-23)
// - 행사 기본정보(날짜·시간·장소·제목·상태)의 원본은 기존 토요모임 원장 ekodi_mission_saturday_events 한 곳이다.
//   이 모듈은 그 행에 딸린 상세(주제·순서·신청 접수 여부)와 신청 명단만 더한다. 일정표·알림·홈은 같은 행을 읽는다.
// - 비로그인 신청자는 기기에서 만든 확인코드(약 50비트)로만 자기 신청을 열고 고친다. 서버에는 해시만 남긴다.
// - 명단·식사 요청·예산은 선교회 게시판 운영권한(manage)이 있는 계정에만 준다. 이 저장소는 공개이므로 예산 금액은 코드에 두지 않는다.
import { readShare, refreshShareScripture, shareSchema, shareSections, shareSeeds } from './mission-saturday-event-share.js';
import { HIDDEN_PHONE, activityApplicants, maskApplicantPhone } from './activity-applicants-core.js';
import { maskName } from './resident-petition-public-signers.js';
import { sendOperatorPush, operatorPushReady } from './operator-push.js';

const ROOT='/api/saturday/event';
export const MISSION_EVENT_RETENTION_DAYS=30;
export const MISSION_YEAREND_SATURDAY=Object.freeze({date:'2026-12-26',time:'17:00',venue:'채선당 목포남악점',title:'성탄·송년 토요모임'});
// 처음 한 번만 심는 기본값. 이후의 원본은 D1이며 관리자 화면에서 고친다.
const SEEDS=Object.freeze({[MISSION_YEAREND_SATURDAY.date]:Object.freeze({
  open:1,
  public:Object.freeze({
    theme:'은혜의 식탁, 소망의 동행',
    intro:'한 해의 은혜에 감사하며 따뜻한 식사와 삶의 나눔으로 새해를 함께 준비합니다.',
    endsAt:'20:00',
    address:'전남광주통합특별시 무안군 삼향읍 대죽서로 42, 2층',
    departure:'에코디교회에서 오후 4시 20분 출발',
    mapUrl:'https://map.naver.com/p/search/'+encodeURIComponent('채선당 목포남악점'),
    afterPlace:'인근 카페(추후 확정)',
    program:'저녁 식사, 말씀 묵상, 감사와 소망 나눔, 기도',
    noticeProgram:'저녁 식사, 카페 교제, 감사와 소망 나눔',
    scripture:'요한일서 4:14~21',
    venueNote:'',
    contact:'정찬균 010-3501-8542'
  }),
  private:Object.freeze({expected:8,budget:null,mealPrice:null,cafePrice:null})
})});
// 2026-12-25 대표 확인: 식당 예약 확정. 처음 심었던 이 문구가 그대로 남은 행에서만 지우고, 관리자가 고친 문구는 그대로 둔다.
const UNCONFIRMED_VENUE_NOTE='식당 예약은 확정 전입니다. 장소가 바뀌면 이 페이지에서 바로 안내합니다.';
// 2026-12-26 대표 지시: 말씀은 그날의 에코디 공통본문을 쓴다. 처음 심었던 본문이 그대로 남은 행만 바꾼다.
const REPLACED_SCRIPTURE='사도행전 2:46~47';
const TEXT_LIMITS=Object.freeze({theme:60,intro:300,address:120,departure:80,afterPlace:80,program:160,noticeProgram:160,scripture:60,venueNote:200,contact:60});
const MONEY=Object.freeze(['budget','mealPrice','cafePrice']);
const CONTROL=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const PRIVATE_IN_NAME=/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\d{3,4}[\s.-]?\d{4}/;
const stampNow=()=>new Date().toISOString();
const reply=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff',...headers}});
const fail=(error,status,extra={})=>reply({ok:false,error,...extra},status);
const parseJson=value=>{try{const v=JSON.parse(value||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}};

export function isMissionSaturdayEventPath(sub){return sub===ROOT||sub===ROOT+'/admin'||sub===ROOT+'/photo'||sub===ROOT+'/share'||sub===ROOT+'/applicants';}
// 자모 분리(NFD)로 들어온 한글도 완성형으로 저장하고, 비교용 이름은 공백·대소문자를 무시한다.
export function eventName(value){
  if(typeof value!=='string')return '';
  const name=value.normalize('NFC').replace(/\s+/g,' ').trim();
  // 초성·모음만 남은 이름(ㅈㅓㅇ)은 입력기 오류이므로 받지 않는다.
  if(!name||[...name].length>30||CONTROL.test(name)||/[<>]/.test(name)||/[\u1100-\u11ff\u3130-\u318f]/.test(name)||PRIVATE_IN_NAME.test(name))return '';
  return name;
}
export const eventNameKey=name=>name.replace(/\s+/g,'').toLowerCase();
// 연락처는 필수(대표 지시 2026-12-23). 국내 번호는 하이픈 형식으로 맞추고, 해외 번호는 +국가번호로 받는다.
export function eventPhone(value){
  if(typeof value!=='string'||!/^[+\d\s().-]{8,24}$/.test(value.trim()))return '';
  const raw=value.trim(),digits=raw.replace(/\D/g,'');
  const local=/^\+?82/.test(raw)?'0'+digits.slice(2).replace(/^0/,''):digits;
  if(/^01[016789]\d{7,8}$/.test(local))return local.replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3');
  if(/^02\d{7,8}$/.test(local))return local.replace(/^(\d{2})(\d{3,4})(\d{4})$/,'$1-$2-$3');
  if(/^0[3-7]\d{8,9}$/.test(local))return local.replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3');
  return raw.startsWith('+')&&!raw.startsWith('+82')&&/^[1-9]\d{7,14}$/.test(digits)?'+'+digits:'';
}
export function eventCode(value){
  const code=String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  return /^[A-HJKMNP-Z2-9]{10}$/.test(code)?code:'';
}
async function codeHash(date,code){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ekodi-mission-event:'+date+':'+code));
  return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
const headcountOf=row=>1+Number(row.companions||0);
export function eventSummary(rows,priv={}){
  const count={join:0,cancel:0,maybe:0},people={join:0,maybe:0};let companions=0;
  for(const row of rows){
    count[row.attendance]=(count[row.attendance]||0)+1;
    if(row.attendance==='cancel')continue;
    people[row.attendance]+=headcountOf(row);
    if(row.attendance==='join')companions+=Number(row.companions||0);
  }
  const price=key=>Number.isSafeInteger(priv[key])?priv[key]:null;
  const meal=price('mealPrice'),cafe=price('cafePrice'),budget=price('budget');
  const cost=n=>({meal:meal===null?null:meal*n,cafe:cafe===null?null:cafe*n,total:meal===null||cafe===null?null:(meal+cafe)*n});
  const joined=cost(people.join),withMaybe=cost(people.join+people.maybe);
  return {responses:rows.length,join:count.join,cancel:count.cancel,maybe:count.maybe,companions,headcount:people.join,maybeHeadcount:people.maybe,
    cost:joined,costWithMaybe:withMaybe,budgetLeft:budget===null||joined.total===null?null:budget-joined.total};
}

const READY=new WeakSet();
async function ensure(env,boardId){
  if(READY.has(env.DB))return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_mission_saturday_event_details (
      board_id TEXT NOT NULL, meeting_date TEXT NOT NULL, public_json TEXT NOT NULL DEFAULT '{}', private_json TEXT NOT NULL DEFAULT '{}',
      registration_open INTEGER NOT NULL DEFAULT 0 CHECK(registration_open IN (0,1)), photo TEXT NOT NULL DEFAULT '', photo_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(board_id,meeting_date))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_mission_saturday_event_rsvps (
      id INTEGER PRIMARY KEY AUTOINCREMENT, board_id TEXT NOT NULL, meeting_date TEXT NOT NULL,
      person_id TEXT, code_hash TEXT, name TEXT NOT NULL, name_key TEXT NOT NULL,
      attendance TEXT NOT NULL CHECK(attendance IN ('join','cancel','maybe')), companions INTEGER NOT NULL DEFAULT 0 CHECK(companions BETWEEN 0 AND 10),
      meal_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      CHECK(person_id IS NOT NULL OR code_hash IS NOT NULL),
      UNIQUE(board_id,meeting_date,person_id), UNIQUE(board_id,meeting_date,code_hash))`),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_mission_event_rsvps_name ON ekodi_mission_saturday_event_rsvps(board_id,meeting_date,name_key)'),
    shareSchema(env),...shareSeeds(env,boardId,stampNow()),
    ...Object.entries(SEEDS).map(([date,seed])=>env.DB.prepare(`INSERT OR IGNORE INTO ekodi_mission_saturday_event_details
      (board_id,meeting_date,public_json,private_json,registration_open,created_at,updated_at) VALUES (?,?,?,?,?,?,?)`)
      .bind(boardId,date,JSON.stringify(seed.public),JSON.stringify(seed.private),seed.open,stampNow(),stampNow()))
  ]);
  // 먼저 접수된 신청은 연락처 없이 그대로 둔다. 관리자 화면에 「연락처 없음」으로 보인다.
  // list_notice=1 은 「신청현황에 가려서 표시」 안내를 보고 저장한 신청이다. 그 전의 신청은 0 으로 남아 공개 목록에 이름이 나오지 않는다.
  for(const [name,type] of [['phone',"TEXT NOT NULL DEFAULT ''"],['list_notice','INTEGER NOT NULL DEFAULT 0']]){
    const has=()=>env.DB.prepare("SELECT 1 AS ok FROM pragma_table_info('ekodi_mission_saturday_event_rsvps') WHERE name=?").bind(name).first();
    if(await has())continue;
    try{await env.DB.prepare(`ALTER TABLE ekodi_mission_saturday_event_rsvps ADD COLUMN ${name} ${type}`).run();}
    catch(error){if(!await has())throw error;}
  }
  // 출발 안내는 나중에 더한 항목이다(대표 지시 2026-12-25). 항목이 아예 없는 행에만 한 번 채우고, 관리자가 고치거나 비운 값은 그대로 둔다.
  await env.DB.batch(Object.entries(SEEDS).map(([date,seed])=>env.DB.prepare(`UPDATE ekodi_mission_saturday_event_details
    SET public_json=json_set(public_json,'$.departure',?) WHERE board_id=? AND meeting_date=? AND json_type(public_json,'$.departure') IS NULL`)
    .bind(seed.public.departure,boardId,date)));
  await env.DB.prepare(`UPDATE ekodi_mission_saturday_event_details SET public_json=json_set(public_json,'$.venueNote','')
    WHERE board_id=? AND meeting_date=? AND json_extract(public_json,'$.venueNote')=?`).bind(boardId,MISSION_YEAREND_SATURDAY.date,UNCONFIRMED_VENUE_NOTE).run();
  const yearend=SEEDS[MISSION_YEAREND_SATURDAY.date].public.scripture;
  await env.DB.prepare(`UPDATE ekodi_mission_saturday_event_details SET public_json=json_set(public_json,'$.scripture',?)
    WHERE board_id=? AND meeting_date=? AND json_extract(public_json,'$.scripture')=?`).bind(yearend,boardId,MISSION_YEAREND_SATURDAY.date,REPLACED_SCRIPTURE).run();
  await refreshShareScripture(env,boardId,stampNow());
  READY.add(env.DB);
}
// 행사 뒤 30일이 지난 신청 명단은 지운다. 토요모임 화면을 읽을 때 날짜마다 한 번 실행한다.
let purgedOn='';
export async function purgeMissionEventRsvps(env,today){
  if(purgedOn===today)return;
  purgedOn=today;
  const cut=new Date(today+'T00:00:00Z');cut.setUTCDate(cut.getUTCDate()-MISSION_EVENT_RETENTION_DAYS);
  await env.DB.prepare('DELETE FROM ekodi_mission_saturday_event_rsvps WHERE meeting_date<?').bind(cut.toISOString().slice(0,10)).run().catch(()=>null);
}
async function readBody(request,max){
  if(!String(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return null;
  if(Number(request.headers.get('content-length')||0)>max)return null;
  const text=await request.text().catch(()=>'');
  if(!text||text.length>max)return null;
  try{const v=JSON.parse(text);return v&&typeof v==='object'&&!Array.isArray(v)?v:null;}catch{return null;}
}
function publicEvent(row,at=Date.now()){
  const data=parseJson(row.public_json),out={};
  for(const key of Object.keys(TEXT_LIMITS))out[key]=String(data[key]||'');
  const starts=Date.parse(row.meeting_date+'T'+row.starts_at+':00+09:00');
  const upcoming=row.status==='scheduled'&&at<starts;
  return {date:row.meeting_date,time:row.starts_at,endsAt:String(data.endsAt||''),title:row.title,venue:row.venue,status:row.status,...out,
    mapUrl:String(data.mapUrl||''),photoUrl:row.photo_at?'/mission/board'+ROOT+'/photo?date='+row.meeting_date+'&v='+encodeURIComponent(row.photo_at):'',
    upcoming,registrationOpen:upcoming&&Number(row.registration_open)===1};
}
const EVENT_SQL=`SELECT e.meeting_date,e.starts_at,e.venue,e.title,e.status,d.public_json,d.private_json,d.registration_open,d.photo_at
  FROM ekodi_mission_saturday_event_details d JOIN ekodi_mission_saturday_events e ON e.board_id=d.board_id AND e.meeting_date=d.meeting_date
  WHERE d.board_id=? AND d.meeting_date=? LIMIT 1`;
// SATURDAY-GUEST-RSVP-001 (대표 지시 2026-12-27): 평소 토요모임도 로그인 없이 이름·연락처로 신청한다.
// 행사 상세가 없는 「이번 모임」만 같은 신청 원장으로 받는다. 원본 명단은 운영자만 보고, 「참여 명단」에는 missionSaturdayRoster 가 가린 값만 준다.
const REGULAR_SQL=`SELECT meeting_date,starts_at,venue,title,status,'{}' AS public_json,'{}' AS private_json,1 AS registration_open,'' AS photo_at
  FROM ekodi_mission_saturday_events WHERE board_id=? AND meeting_date=? LIMIT 1`;
// CINEMA-GATHERING-001 (대표 지시 2027-01-01): 에코디영화 첫 모임은 그 주가 되기 전부터 신청을 받는다.
// 별도 명단을 만들지 않고 같은 토요모임 원장에 쌓이므로, 그 주가 되면 토요모임 화면에 그대로 이어진다.
export const MISSION_EARLY_SATURDAYS=Object.freeze(['2027-01-30']);
// CINEMA-MEMBER-SCREEN-001 (대표 지시 2027-01-02): 신청한 사람이 영화를 본다. 당일 모임 시작 뒤에 온 사람도 볼 수 있게 에코디영화 화면의 신청은 그날 자정까지 받는다.
// 집에서 보는 사람은 식사·참석 인원에 들지 않도록 'maybe' 로 두고 이 표시를 남긴다.
export const ONLINE_VIEWING='온라인 관람';
const screeningOpen=(date,row,at=Date.now())=>MISSION_EARLY_SATURDAYS.includes(date)&&row.status==='scheduled'&&at<Date.parse(date+'T00:00:00+09:00')+86400000;
// 일정 행은 매주 두 주 앞까지만 생긴다. 아직 없을 때만 매주 생기는 것과 같은 기본값으로 만든다.
async function ensureEarlySaturday(env,boardId,date){
  await env.DB.prepare(`INSERT OR IGNORE INTO ekodi_mission_saturday_events (board_id,meeting_date,starts_at,venue,title,status,created_at)
    VALUES (?,?,'11:00','에코디교회','토요 성경토론과 함께하는 식사','scheduled',?)`).bind(boardId,date,stampNow()).run();
}
// 비로그인 참석 신청 수. 로그인한 신청자는 비공개 참석 원장에 함께 적혀 이미 세어진다.
export async function missionSaturdayGuestJoin(env,boardId,date){
  const row=await env.DB.prepare(`SELECT COUNT(*) AS n FROM ekodi_mission_saturday_event_rsvps
    WHERE board_id=? AND meeting_date=? AND person_id IS NULL AND attendance='join'`).bind(boardId,date).first().catch(()=>null);
  return Number(row?.n||0);
}
// SATURDAY-ROSTER-001 (2027-01-01): 「참여 신청(n)」과 「참여 명단」의 숫자를 같은 기준으로 맞춘다.
// 2027-01-01 대표 결정: 로그인한 사람은 누구나 참여자 전원(안내 전 신청·정기참여 포함)을 가린 이름·연락처로 본다.
// 이름을 한 번도 적지 않은 정기참여 회원은 명단과 참여 인원에서 뺀다(같은 날 대표 지시). 정기참여 기록은 지우지 않는다.
// 원본 이름·연락처는 누구에게도 이 응답으로 주지 않는다. 로그인 전에는 명단이 없고, 불참은 인원만 센다.
export async function missionSaturdayRoster(env,boardId,date,{plannedJoin=0}={}){
  const all=(sql,...args)=>env.DB.prepare(sql).bind(...args).all().then(r=>r?.results||[]).catch(()=>[]);
  const replies=await all(`SELECT p.author_person_id AS person,p.display_name AS name,p.attendance AS said,o.attendance AS chosen
    FROM ekodi_mission_saturday_replies p LEFT JOIN ekodi_mission_saturday_private_rsvp o
      ON o.board_id=p.board_id AND o.meeting_date=p.meeting_date AND o.person_id=p.author_person_id
    WHERE p.board_id=? AND p.meeting_date=? AND p.status='published' ORDER BY p.created_at,p.id LIMIT 200`,boardId,date);
  const forms=await all(`SELECT r.person_id AS person,r.name,r.phone,COALESCE(o.attendance,r.attendance) AS attendance
    FROM ekodi_mission_saturday_event_rsvps r LEFT JOIN ekodi_mission_saturday_private_rsvp o
      ON o.board_id=r.board_id AND o.meeting_date=r.meeting_date AND o.person_id=r.person_id
    WHERE r.board_id=? AND r.meeting_date=? ORDER BY r.created_at,r.id LIMIT 200`,boardId,date);
  const members=await all(`SELECT COUNT(*) AS n FROM ekodi_mission_saturday_private_rsvp WHERE board_id=? AND meeting_date=? AND attendance='cancel'`,boardId,date);
  const open=kind=>replies.filter(row=>row.said===kind&&(!row.chosen||row.chosen===kind));
  const joined=open('join'),known=new Set(joined.map(row=>row.person));
  const applied=activityApplicants(forms.filter(row=>row.attendance==='join'&&!(row.person&&known.has(row.person)))
    .map(row=>({name:row.name,phone:row.phone,noticed:true})));
  const join=[...joined.map(row=>({name:row.name,phone:HIDDEN_PHONE})),...applied.rows.map(({name,phone})=>({name,phone}))];
  // 신청서 없이 정기참여나 홈에서 참석으로 표시한 회원. 위에서 이미 나온 사람은 다시 세지 않는다.
  const shown=new Set([...known,...forms.filter(row=>row.attendance==='join').map(row=>row.person)]);
  const regulars=(await all(`SELECT c.person_id AS person,
      COALESCE(NULLIF(TRIM(d.display_name),''),NULLIF(TRIM(m.display_name),''),
        (SELECT q.display_name FROM ekodi_mission_saturday_replies q WHERE q.board_id=? AND q.author_person_id=c.person_id
          AND q.status='published' ORDER BY q.updated_at DESC,q.id DESC LIMIT 1),'') AS name
    FROM (SELECT person_id FROM ekodi_mission_recurring_participation WHERE board_id=? AND enabled=1
      UNION SELECT person_id FROM ekodi_mission_saturday_private_rsvp WHERE board_id=? AND meeting_date=? AND attendance='join') c
    LEFT JOIN ekodi_mission_saturday_private_rsvp o ON o.board_id=? AND o.meeting_date=? AND o.person_id=c.person_id
    LEFT JOIN ekodi_mission_saturday_replies p ON p.board_id=? AND p.meeting_date=? AND p.author_person_id=c.person_id AND p.status='published'
    LEFT JOIN ekodi_board_display_names d ON d.board_id=? AND d.person_id=c.person_id
    LEFT JOIN ekodi_board_member_requests m ON m.board_id=? AND m.person_id=c.person_id
    WHERE COALESCE(o.attendance,CASE WHEN p.attendance='cancel' THEN 'cancel' ELSE 'join' END)='join'
    ORDER BY c.person_id LIMIT 200`,boardId,boardId,boardId,date,boardId,date,boardId,date,boardId,boardId)).filter(row=>!shown.has(row.person));
  let nameless=0;
  if(regulars.length){
    const contacts=new Map((await all(`SELECT person_id AS person,name,phone FROM ekodi_mission_saturday_event_rsvps
      WHERE board_id=? AND person_id IS NOT NULL ORDER BY updated_at,id`,boardId)).map(row=>[row.person,row]));
    for(const row of regulars){
      const last=contacts.get(row.person),name=maskName(row.name||last?.name);
      if(!name){nameless++;continue;}
      join.push({name,phone:maskApplicantPhone(last?.phone)});
    }
  }
  const cancel=open('cancel').map(row=>({name:row.name}));
  const cancelTotal=Number(members[0]?.n||0)+forms.filter(row=>!row.person&&row.attendance==='cancel').length+replies.filter(row=>row.said==='cancel'&&!row.chosen).length;
  const side=(rows,total)=>({total:Math.max(total,rows.length),unnamed:Math.max(0,total-rows.length),rows});
  return {join:side(join,Math.max(0,plannedJoin-nameless)),cancel:side(cancel,cancelTotal)};
}
const ownView=row=>row?{name:row.name,phone:row.phone||'',attendance:row.attendance,companions:Number(row.companions||0),mealNote:row.meal_note||'',online:row.attendance==='maybe'&&row.meal_note===ONLINE_VIEWING,linked:Boolean(row.person_id),updatedAt:row.updated_at}:null;
const rowBy=(env,boardId,date,column,value)=>value?env.DB.prepare(`SELECT * FROM ekodi_mission_saturday_event_rsvps WHERE board_id=? AND meeting_date=? AND ${column}=? LIMIT 1`).bind(boardId,date,value).first():null;

async function notifyOperator(env,event,summaryText){
  try{
    if(!env?.DB||!operatorPushReady(env))return;
    // 이름·연락처·식사 요청은 알림에 넣지 않는다.
    await Promise.race([sendOperatorPush(env,{title:event.title+' 새 참석 신청',body:summaryText,targetPath:event.regular?'/mission#saturday':'/mission/my/?tab=site&admin=yearend'}),new Promise(resolve=>setTimeout(resolve,2500))]);
  }catch{}
}

export async function handleMissionSaturdayEvent(request,env,{sub,who,instance,audit,regularDate='',displayName=async()=>''}){
  if(!isMissionSaturdayEventPath(sub))return null;
  if(instance?.status!=='active')return fail('board_unavailable',503);
  const url=new URL(request.url),method=request.method.toUpperCase(),boardId=instance.board_id;
  if(!['GET','POST','PUT','DELETE'].includes(method))return fail('method_not_allowed',405);
  if(method!=='GET'&&request.headers.get('origin')!==url.origin)return fail('origin_not_allowed',403);
  const date=url.searchParams.get('date')||MISSION_YEAREND_SATURDAY.date;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return fail('invalid_date',400);
  await ensure(env,boardId);
  let row=await env.DB.prepare(EVENT_SQL).bind(boardId,date).first();
  const early=!row&&MISSION_EARLY_SATURDAYS.includes(date)&&regularDate!==''&&date>regularDate;
  const regular=!row&&(date===regularDate||early);
  if(early)await ensureEarlySaturday(env,boardId,date);
  if(regular)row=await env.DB.prepare(REGULAR_SQL).bind(boardId,date).first();
  if(!row)return fail('event_not_found',404);
  if(regular&&sub!==ROOT&&sub!==ROOT+'/admin')return fail('event_not_found',404);
  if(regular&&sub===ROOT+'/admin'&&method==='PUT')return fail('regular_meeting',409);
  if(sub===ROOT+'/share')return eventShare(request,env,{method,who,instance,audit,date,row});
  if(sub===ROOT+'/photo')return eventPhoto(request,env,{method,who,instance,audit,date});
  if(sub===ROOT+'/applicants'){
    if(method!=='GET')return fail('method_not_allowed',405);
    const list=(await env.DB.prepare(`SELECT name,phone,list_notice FROM ekodi_mission_saturday_event_rsvps
      WHERE board_id=? AND meeting_date=? AND attendance<>'cancel' ORDER BY created_at,id`).bind(boardId,date).all()).results||[];
    return reply({ok:true,...activityApplicants(list.map(item=>({name:item.name,phone:item.phone,noticed:Number(item.list_notice)===1})),{operator:Boolean(who?.authenticated&&who.manage===true)})},200,{'x-robots-tag':'noindex, nofollow, noarchive'});
  }
  if(sub===ROOT+'/admin')return eventAdmin(request,env,{method,who,instance,audit,date,row});

  const event={...publicEvent(row),...(regular?{regular:true}:{}),...(MISSION_EARLY_SATURDAYS.includes(date)?{screeningOpen:screeningOpen(date,row)}:{}),shareOpen:Boolean((await readShare(env,boardId,date,row))?.open)},personId=who?.authenticated?who.personId:'';
  const code=eventCode(request.headers.get('x-ekodi-rsvp-code'));
  const hash=code?await codeHash(date,code):'';
  const mine=await rowBy(env,boardId,date,'person_id',personId);
  let byCode=await rowBy(env,boardId,date,'code_hash',hash);
  // 다른 계정에 연결된 신청은 확인코드만으로 열리지 않는다.
  if(byCode?.person_id&&byCode.person_id!==personId)byCode=null;
  const current=mine||byCode;

  // 로그인한 본인에게만, 지난번 본인 신청의 이름·연락처를 자동 입력용으로 돌려준다(보유기간 30일 안).
  const last=method==='GET'&&personId&&!current?await env.DB.prepare(`SELECT name,phone FROM ekodi_mission_saturday_event_rsvps
    WHERE board_id=? AND person_id=? AND phone<>'' ORDER BY updated_at DESC,id DESC LIMIT 1`).bind(boardId,personId).first():null;
  if(method==='GET')return reply({ok:true,event,me:{authenticated:Boolean(personId),displayName:personId&&!current?await displayName():'',...(last?{lastContact:{name:last.name,phone:last.phone}}:{})},own:ownView(current),codeFound:hash?Boolean(byCode):null,retentionDays:MISSION_EVENT_RETENTION_DAYS});
  if(method==='DELETE'){
    if(!event.upcoming)return fail('registration_closed',409);
    if(!current)return fail('application_not_found',404);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM ekodi_mission_saturday_event_rsvps WHERE id=? AND board_id=?').bind(current.id,boardId),
      ...(current.person_id?[env.DB.prepare('DELETE FROM ekodi_mission_saturday_private_rsvp WHERE board_id=? AND meeting_date=? AND person_id=?').bind(boardId,date,current.person_id)]:[])
    ]);
    await audit('saturday.event.cancel',date,{member:Boolean(current.person_id)});
    return reply({ok:true,event,own:null});
  }
  if(method!=='POST')return fail('method_not_allowed',405);
  const body=await readBody(request,4096);
  if(!event.registrationOpen&&!(body?.screening===true&&event.screeningOpen))return fail('registration_closed',409);
  if(!body||body.website)return fail('invalid_request',400);
  const name=eventName(body.name);
  if(!name)return fail('invalid_name',400);
  const phone=eventPhone(body.phone);
  if(!phone)return fail('invalid_phone',400);
  const online=body.online===true&&event.screeningOpen===true;
  if(online)Object.assign(body,{attendance:'maybe',companions:0,mealNote:''});
  if(!['join','cancel','maybe'].includes(body.attendance))return fail('invalid_attendance',400);
  const companions=body.attendance==='cancel'?0:body.companions;
  if(!Number.isInteger(companions)||companions<0||companions>10)return fail('invalid_companions',400);
  const requestNote=typeof body.mealNote==='string'?body.mealNote.normalize('NFC').trim():'';
  if([...requestNote].length>200||CONTROL.test(requestNote)||/[<>]/.test(requestNote))return fail('invalid_meal_note',400);
  if(body.privacyConsent!==true)return fail('privacy_consent_required',400);
  if(requestNote&&body.mealConsent!==true)return fail('meal_consent_required',400);
  const mealNote=online?ONLINE_VIEWING:requestNote;
  if(!personId&&!hash)return fail('confirmation_code_required',400);
  // 이미 있는 코드가 다른 계정의 것이면 새로 덮어쓰지 않는다.
  if(hash&&!byCode&&await rowBy(env,boardId,date,'code_hash',hash))return fail('login_required_for_application',409);
  const stamp=stampNow(),key=eventNameKey(name),noticed=body.listNotice===true?1:0;
  const mirror=person=>env.DB.prepare(`INSERT INTO ekodi_mission_saturday_private_rsvp (board_id,meeting_date,person_id,attendance,created_at,updated_at)
    VALUES (?,?,?,?,?,?) ON CONFLICT(board_id,meeting_date,person_id) DO UPDATE SET attendance=excluded.attendance,updated_at=excluded.updated_at`)
    .bind(boardId,date,person,body.attendance,stamp,stamp);
  let created=false;
  if(current){
    const person=current.person_id||personId||null;
    await env.DB.batch([
      env.DB.prepare(`UPDATE ekodi_mission_saturday_event_rsvps SET person_id=?,name=?,name_key=?,phone=?,attendance=?,companions=?,meal_note=?,list_notice=MAX(list_notice,?),updated_at=? WHERE id=? AND board_id=?`)
        .bind(person,name,key,phone,body.attendance,companions,mealNote,noticed,stamp,current.id,boardId),
      // 같은 사람이 로그인 전후로 낸 두 신청은 하나로 합친다.
      ...(mine&&byCode&&mine.id!==byCode.id?[env.DB.prepare('DELETE FROM ekodi_mission_saturday_event_rsvps WHERE id=? AND board_id=?').bind(byCode.id,boardId)]:[]),
      ...(person?[mirror(person)]:[])
    ]);
  }else{
    const recent=new Date(Date.now()-600000).toISOString();
    // 이름과 연락처가 모두 같으면 같은 사람으로 보고 막는다. 연락처 없이 먼저 접수된 동명 신청은 본인에게 한 번 확인한다.
    // 한 문장으로 중복·과다 접수를 막는다. 재전송은 같은 확인코드라서 위의 수정으로 처리된다.
    let result;
    try{
      result=await env.DB.prepare(`INSERT INTO ekodi_mission_saturday_event_rsvps
        (board_id,meeting_date,person_id,code_hash,name,name_key,phone,attendance,companions,meal_note,list_notice,created_at,updated_at)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?
        WHERE (SELECT COUNT(*) FROM ekodi_mission_saturday_event_rsvps WHERE board_id=? AND meeting_date=? AND created_at>=?)<30
          AND (SELECT COUNT(*) FROM ekodi_mission_saturday_event_rsvps WHERE board_id=? AND meeting_date=?)<200
          AND NOT EXISTS(SELECT 1 FROM ekodi_mission_saturday_event_rsvps WHERE board_id=? AND meeting_date=? AND name_key=? AND (phone=? OR (phone='' AND ?=0)))`)
        .bind(boardId,date,personId||null,personId?null:hash,name,key,phone,body.attendance,companions,mealNote,noticed,stamp,stamp,
          boardId,date,recent,boardId,date,boardId,date,key,phone,body.sameNameConfirmed===true?1:0).run();
    }catch(error){
      if(!/UNIQUE/i.test(String(error?.message||error)))throw error;
      return fail('please_retry',409);
    }
    if(result.meta?.changes!==1){
      const same=(await env.DB.prepare('SELECT phone FROM ekodi_mission_saturday_event_rsvps WHERE board_id=? AND meeting_date=? AND name_key=?').bind(boardId,date,key).all()).results||[];
      if(same.some(item=>item.phone===phone))return fail('duplicate_application',409);
      return same.some(item=>!item.phone)&&body.sameNameConfirmed!==true?fail('duplicate_name',409):fail('submission_limit',429);
    }
    created=true;
    if(personId)await mirror(personId).run();
  }
  const saved=personId?await rowBy(env,boardId,date,'person_id',personId):await rowBy(env,boardId,date,'code_hash',hash);
  if(!saved)return fail('save_not_confirmed',503);
  await audit(created?'saturday.event.apply':'saturday.event.update',date,{attendance:body.attendance,companions,member:Boolean(personId)});
  if(created)await notifyOperator(env,event,online?ONLINE_VIEWING:({join:'참석',cancel:'불참',maybe:'미정'})[body.attendance]+(companions?' · 동반 '+companions+'명':''));
  return reply({ok:true,created,event,own:ownView(saved)},created?201:200);
}

// 나눔 순서지: 공개 전에는 운영관리자만 읽고, 검토 뒤 공개하면 누구나 읽는다.
async function eventShare(request,env,{method,who,instance,audit,date,row}){
  const manager=Boolean(who?.authenticated&&who.manage===true);
  if(method==='PUT'){
    if(!who?.authenticated)return fail('authentication_required',401);
    if(!manager)return fail('forbidden',403);
    const body=await readBody(request,60000),sections=shareSections(body?.sections);
    if(!sections||typeof body.open!=='boolean')return fail('invalid_share',400);
    await env.DB.prepare('UPDATE ekodi_mission_saturday_event_share SET sections_json=?,is_open=?,updated_at=? WHERE board_id=? AND meeting_date=?')
      .bind(JSON.stringify(sections),body.open?1:0,stampNow(),instance.board_id,date).run();
    await audit('saturday.event.share',date,{open:body.open});
  }else if(method!=='GET')return fail('method_not_allowed',405);
  const share=await readShare(env,instance.board_id,date,row);
  if(!share)return fail('share_not_found',404);
  if(!share.open&&!manager)return fail('share_not_open',403);
  return reply({ok:true,event:publicEvent(row),share,manager});
}

async function eventPhoto(request,env,{method,who,instance,audit,date}){
  if(method==='GET'){
    const row=await env.DB.prepare('SELECT photo FROM ekodi_mission_saturday_event_details WHERE board_id=? AND meeting_date=?').bind(instance.board_id,date).first();
    const match=String(row?.photo||'').match(/^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if(!match)return fail('photo_not_found',404);
    const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
    return new Response(bytes,{headers:{'content-type':'image/'+match[1],'cache-control':'public, max-age=3600','x-content-type-options':'nosniff'}});
  }
  if(!who?.authenticated)return fail('authentication_required',401);
  if(who.manage!==true)return fail('forbidden',403);
  if(!['PUT','DELETE'].includes(method))return fail('method_not_allowed',405);
  let photo='';
  if(method==='PUT'){
    const body=await readBody(request,900000);
    // 휴대폰 사진은 화면에서 줄여 보낸다. 실제 JPEG·WebP 머리글자만 받는다.
    if(body?.rightsConfirmed!==true)return fail('photo_rights_required',400);
    if(typeof body.image!=='string'||!/^data:image\/(?:jpeg;base64,\/9j\/|webp;base64,UklGR)[A-Za-z0-9+/=]+$/.test(body.image))return fail('invalid_photo',400);
    photo=body.image;
  }
  const stamp=stampNow();
  await env.DB.prepare('UPDATE ekodi_mission_saturday_event_details SET photo=?,photo_at=?,updated_at=? WHERE board_id=? AND meeting_date=?')
    .bind(photo,photo?stamp:'',stamp,instance.board_id,date).run();
  await audit(photo?'saturday.event.photo':'saturday.event.photo_remove',date,{});
  return reply({ok:true,photoAt:photo?stamp:''});
}

async function eventAdmin(request,env,{method,who,instance,audit,date,row}){
  if(!who?.authenticated)return fail('authentication_required',401);
  if(who.manage!==true)return fail('forbidden',403);
  const boardId=instance.board_id;
  if(method==='DELETE'){
    const id=Number(new URL(request.url).searchParams.get('id'));
    if(!Number.isSafeInteger(id)||id<=0)return fail('invalid_id',400);
    const target=await env.DB.prepare('SELECT person_id FROM ekodi_mission_saturday_event_rsvps WHERE id=? AND board_id=? AND meeting_date=?').bind(id,boardId,date).first();
    if(!target)return fail('application_not_found',404);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM ekodi_mission_saturday_event_rsvps WHERE id=? AND board_id=?').bind(id,boardId),
      ...(target.person_id?[env.DB.prepare('DELETE FROM ekodi_mission_saturday_private_rsvp WHERE board_id=? AND meeting_date=? AND person_id=?').bind(boardId,date,target.person_id)]:[])
    ]);
    await audit('saturday.event.admin_remove',date,{id});
  }else if(method==='POST'){
    // 운영자가 대신 등록하거나(번호 없음) 고친다. 연락처는 여기서도 필수다(대표 지시 2026-12-26). 마감되었거나 지난 모임도 된다. 이름은 감사 기록에 남기지 않는다.
    const body=await readBody(request,4096),name=eventName(body?.name),phone=eventPhone(body?.phone);
    if(!body||!name)return fail('invalid_name',400);
    if(!phone)return fail('invalid_phone',400);
    if(!['join','cancel','maybe'].includes(body.attendance))return fail('invalid_attendance',400);
    const companions=body.attendance==='cancel'?0:body.companions;
    if(!Number.isInteger(companions)||companions<0||companions>10)return fail('invalid_companions',400);
    const stamp=stampNow(),key=eventNameKey(name);
    if(body.id===undefined||body.id===null){
      await env.DB.prepare(`INSERT INTO ekodi_mission_saturday_event_rsvps (board_id,meeting_date,person_id,code_hash,name,name_key,phone,attendance,companions,meal_note,list_notice,created_at,updated_at)
        VALUES (?,?,NULL,?,?,?,?,?,?,'',0,?,?)`).bind(boardId,date,'admin:'+crypto.randomUUID(),name,key,phone,body.attendance,companions,stamp,stamp).run();
      await audit('saturday.event.admin_add',date,{attendance:body.attendance,companions});
    }else{
      const id=Number(body.id);
      if(!Number.isSafeInteger(id)||id<=0)return fail('invalid_id',400);
      const target=await env.DB.prepare('SELECT person_id FROM ekodi_mission_saturday_event_rsvps WHERE id=? AND board_id=? AND meeting_date=?').bind(id,boardId,date).first();
      if(!target)return fail('application_not_found',404);
      await env.DB.batch([
        env.DB.prepare('UPDATE ekodi_mission_saturday_event_rsvps SET name=?,name_key=?,phone=?,attendance=?,companions=?,updated_at=? WHERE id=? AND board_id=?').bind(name,key,phone,body.attendance,companions,stamp,id,boardId),
        ...(target.person_id?[env.DB.prepare('UPDATE ekodi_mission_saturday_private_rsvp SET attendance=?,updated_at=? WHERE board_id=? AND meeting_date=? AND person_id=?').bind(body.attendance,stamp,boardId,date,target.person_id)]:[])
      ]);
      await audit('saturday.event.admin_edit',date,{id,attendance:body.attendance,companions});
    }
  }else if(method==='PUT'){
    const body=await readBody(request,8192);
    if(!body)return fail('invalid_request',400);
    const text=(value,max)=>typeof value==='string'&&[...value.trim()].length<=max&&!CONTROL.test(value)&&!/[<>]/.test(value)?value.normalize('NFC').trim():null;
    const title=text(body.title,80),venue=text(body.venue,80),time=String(body.time||''),endsAt=String(body.endsAt||'');
    const hhmm=/^([01]\d|2[0-3]):[0-5]\d$/;
    if(!title||!venue||!hhmm.test(time)||(endsAt&&(!hhmm.test(endsAt)||endsAt<=time)))return fail('invalid_event',400);
    const pub={endsAt};
    for(const [key,max] of Object.entries(TEXT_LIMITS)){const v=text(body[key]??'',max);if(v===null)return fail('invalid_event',400,{field:key});pub[key]=v;}
    let mapUrl='';
    if(body.mapUrl){try{const u=new URL(String(body.mapUrl));if(u.protocol!=='https:'||u.href.length>500)throw 0;mapUrl=u.href;}catch{return fail('invalid_event',400,{field:'mapUrl'});}}
    pub.mapUrl=mapUrl;
    const priv={};
    for(const key of [...MONEY,'expected']){
      const v=body[key];
      if(v===null||v===undefined||v===''){priv[key]=null;continue;}
      if(!Number.isSafeInteger(v)||v<0||v>100000000)return fail('invalid_event',400,{field:key});
      priv[key]=v;
    }
    if(typeof body.registrationOpen!=='boolean')return fail('invalid_event',400,{field:'registrationOpen'});
    const stamp=stampNow();
    await env.DB.batch([
      env.DB.prepare('UPDATE ekodi_mission_saturday_events SET starts_at=?,venue=?,title=? WHERE board_id=? AND meeting_date=?').bind(time,venue,title,boardId,date),
      env.DB.prepare('UPDATE ekodi_mission_saturday_event_details SET public_json=?,private_json=?,registration_open=?,updated_at=? WHERE board_id=? AND meeting_date=?')
        .bind(JSON.stringify(pub),JSON.stringify(priv),body.registrationOpen?1:0,stamp,boardId,date)
    ]);
    await audit('saturday.event.edit',date,{registrationOpen:body.registrationOpen});
    row=await env.DB.prepare(EVENT_SQL).bind(boardId,date).first();
  }else if(method!=='GET')return fail('method_not_allowed',405);
  const list=(await env.DB.prepare(`SELECT id,person_id,name,name_key,phone,attendance,companions,meal_note,created_at,updated_at FROM ekodi_mission_saturday_event_rsvps
    WHERE board_id=? AND meeting_date=? ORDER BY CASE attendance WHEN 'join' THEN 0 WHEN 'maybe' THEN 1 ELSE 2 END,created_at,id`).bind(boardId,date).all()).results||[];
  // 기존 홈·정기참여에서만 참석으로 표시하고 이 신청서는 내지 않은 회원 수(이름 없이 숫자만).
  const other=await env.DB.prepare(`SELECT COUNT(*) AS n FROM (
      SELECT person_id FROM ekodi_mission_recurring_participation WHERE board_id=? AND enabled=1
      UNION SELECT person_id FROM ekodi_mission_saturday_private_rsvp WHERE board_id=? AND meeting_date=? AND attendance='join') p
    LEFT JOIN ekodi_mission_saturday_private_rsvp o ON o.board_id=? AND o.meeting_date=? AND o.person_id=p.person_id
    WHERE COALESCE(o.attendance,'join')='join' AND NOT EXISTS(SELECT 1 FROM ekodi_mission_saturday_event_rsvps r WHERE r.board_id=? AND r.meeting_date=? AND r.person_id=p.person_id)`)
    .bind(boardId,boardId,date,boardId,date,boardId,date).first();
  const names=new Map();for(const item of list)names.set(item.name_key,(names.get(item.name_key)||0)+1);
  const priv=parseJson(row.private_json);
  return reply({ok:true,event:publicEvent(row),private:{expected:priv.expected??null,budget:priv.budget??null,mealPrice:priv.mealPrice??null,cafePrice:priv.cafePrice??null},
    registrationSwitch:Number(row.registration_open)===1,summary:eventSummary(list,priv),plannedWithoutForm:Number(other?.n||0),
    applicants:list.map(item=>({id:Number(item.id),name:item.name,phone:item.phone||'',attendance:item.attendance,companions:Number(item.companions||0),mealNote:item.meal_note||'',member:Boolean(item.person_id),sameName:names.get(item.name_key)>1,createdAt:item.created_at,updatedAt:item.updated_at}))});
}
