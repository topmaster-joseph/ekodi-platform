// CHURCH-HISTORY-EVENTS-001 (2026-12-27 소유자 지시): 교회 홈페이지에 등록된 교회 행사는 항상 교회 연혁에 넣는다.
// 원본: 교회 주요일정 게시글, 공식 단건 일정, 성탄예배, 교회 행사 사진 기록(ekodi-church/events).
// 매주·매일 반복되는 예배와 기도회, 선교회 행사는 넣지 않는다. 기록관리에서 쓴 연혁이 항상 우선한다.
import { parseEkodiPublicSchedule, christmasPublicScheduleItems, CHURCH_KEY_EVENTS } from './site-board-control.js';

const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const EVENT_PHOTOS_URL='https://ekodi-church.pages.dev/events/index.json';
const DATE=/^\d{4}-\d{2}-\d{2}$/;
export const churchHistoryToday=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(now);
// 연도와 교회 이름은 연혁에서 이미 보이므로 제목 앞에서 뺀다.
export const churchHistoryTitle=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,160)
  .replace(/^\d{4}년?\s+/,'').replace(/^에코디교회\s+/,'').replace(/\s*\(주일예배 후\)$/,'');
const same=value=>churchHistoryTitle(value).replace(/[^\p{L}\p{N}]/gu,'');

// 행사 내용을 볼 수 있는 공개 페이지. 로그인해야 열리는 게시글은 연결하지 않는다.
const EVENT_PAGES=Object.freeze([
  Object.freeze({date:'2026-12-27',match:/공동의회/,url:'/ekodichurch/assembly/2026/'}),
  Object.freeze({date:'2026-12-25',match:/성탄/,url:'/church/christmas/2026#event-guide'}),
]);
const eventPage=(date,title)=>EVENT_PAGES.find(page=>page.date===date&&page.match.test(title))?.url||'';

export function churchEventsFrom({posts=[],keyEvents=CHURCH_KEY_EVENTS,christmas=null,photos=null}={},today=churchHistoryToday()){
  const found=[
    ...posts.map(row=>parseEkodiPublicSchedule(row,'0000-00-00')).filter(Boolean),
    ...keyEvents,
    ...christmasPublicScheduleItems(christmas,'0000-00-00'),
    ...(Array.isArray(photos?.photos)?photos.photos:[]).filter(photo=>photo?.org==='church'),
  ].filter(item=>!item.source||item.source==='ekodichurch');
  const events=new Map();
  for(const item of found){
    const date=String(item.date||''),title=churchHistoryTitle(item.title);
    if(DATE.test(date)&&date<=today&&title)events.set(date+'|'+same(title),{start_date:date,title,visibility:'public',registered:true,link_url:eventPage(date,title)});
  }
  return [...events.values()];
}
export function mergeChurchHistory(entries,events){
  // 같은 날 같은 행사를 기록관리에 써 두었으면 그 기록만 보인다.
  return [...entries,...events.filter(event=>!entries.some(entry=>{
    if(entry.start_date!==event.start_date)return false;
    const a=same(entry.title),b=same(event.title);
    return a.includes(b)||b.includes(a);
  }))];
}
const optional=async(label,read,fallback)=>{try{return await read();}catch(error){console.error('church-history-events',label,error?.message);return fallback;}};
async function json(url,init={}){
  const response=await fetch(url,{...init,signal:AbortSignal.timeout(3000)});
  if(!response.ok)throw new Error('status_'+response.status);
  return response.json();
}
// 한 원본을 읽지 못해도 나머지와 기록관리 연혁은 그대로 보인다.
export async function readRegisteredChurchEvents(env,today=churchHistoryToday()){
  const [posts,christmas,photos]=await Promise.all([
    optional('posts',async()=>(await env.DB.prepare(`SELECT p.id,p.board_id,p.title,p.body,pc.category_id FROM ekodi_board_posts p
      JOIN ekodi_board_post_categories pc ON pc.board_id=p.board_id AND pc.post_id=p.id
      JOIN ekodi_board_instances b ON b.board_id=p.board_id
      WHERE p.status='published' AND b.status='active' AND b.visibility='public'
        AND p.board_id='site:ekodichurch:main' AND pc.category_id='schedule'
      ORDER BY p.id DESC LIMIT 1000`).all()).results||[],[]),
    optional('christmas',()=>json(SUPABASE_URL+'/rest/v1/rpc/mission_christmas_2026_public_catalog',{method:'POST',body:'{}',
      headers:{apikey:PUBLISHABLE_KEY,authorization:'Bearer '+PUBLISHABLE_KEY,'content-type':'application/json'}}),null),
    optional('photos',()=>json(EVENT_PHOTOS_URL,{cf:{cacheTtl:300}}),null),
  ]);
  return churchEventsFrom({posts,christmas,photos},today);
}
