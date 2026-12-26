// First-party Church public news: verified "Community Announce" sections in the
// 2026 Sunday bulletins. No private prayers, contacts, attendance or bank details.
// Source-of-truth additions require a reviewed and protected EKODI source release.
export const CHURCH_WEEKLY_NEWS_2026=Object.freeze([
  {date:'2026-09-06',items:['9월 공통 매일묵상에 함께 참여하며 말씀을 삶에서 살아내는 공동체를 세워 갑니다.']},
  {date:'2026-09-13',items:['9월 공통 매일묵상을 이어 가며 말씀을 나누고 실천하도록 초대합니다.']},
  {date:'2026-09-20',items:['9월 공통 매일묵상으로 각자의 일상에서 말씀을 살아내도록 함께합니다.']},
  {date:'2026-09-27',items:['9월 26일 한가위 열린식탁·팟트럭·나눔마켓을 함께 섬겨 주신 모든 분께 감사드립니다.']},
  {date:'2026-10-04',items:['10월 3~4일 에코디 가을여행(고창·영광)에 동참하고 섬겨 주신 모든 분께 감사드립니다.']},
  {date:'2026-10-11',items:['어린이와 처음 온 이웃까지 함께 말씀을 듣고 배우는 공동체가 되도록 기도해 주세요.']},
  {date:'2026-10-18',items:['10월 18일은 직장선교주일입니다. 일터에서 복음을 살아내는 이웃을 위해 기도합니다.','10월 19~24일 기독교교육주간을 기억하며 교육과 다음 세대를 위해 기도합니다.']},
  {date:'2026-10-25',items:['10월 25일 종교개혁주일, 말씀과 은혜 앞에서 교회를 돌아보고 이웃과 함께하는 개혁을 다짐합니다.','형제의 고통을 외면하지 않고 회복의 기회를 함께 여는 공동체가 되도록 기도합니다.']},
  {date:'2026-11-01',items:['11월 1일은 학원선교주일입니다. 학교와 배움의 자리에서 복음을 심고 가꾸는 이들을 위해 기도합니다.','사람을 따라 나뉘지 않고 그리스도 안에서 함께 자라는 공동체를 소망합니다.']},
  {date:'2026-11-08',items:['11월 15일 주일모임 후 공동의회를 예고했습니다. 세례교인의 참석을 안내합니다.','주보에 안내된 안건: 2025년 결산·2026년 예산 승인, 교회 정관 제정, 에코디비즈의 교회 공간 일부 무상사용 승인, 2027년 목포노회 동반성장 자립화교회 지원 신청.']},
  {date:'2026-11-15',items:['11월 15일 주일모임 후 공동의회가 있음을 안내했습니다. 세례교인의 참석을 요청했습니다.','11월 22일 주일모임은 추수감사주일로 드린다고 예고했습니다.']},
  // 2026-12-26 소유자 지시: 12월 20일 교회소식에 마을총회 안내를 더한다(앞 여섯 줄은 주보에서 자동 게시된 내용 그대로).
  {date:'2026-12-20',items:['에코디교회·에코디선교회의 지역 섬김을 위해 함께 기도해 주세요.','오늘 12월 20일은 대림절 넷째 주일입니다. 지나가는 세상이 아니라 영원한 하나님의 뜻을 따르며 오실 주님을 기다립니다.','12월 24일까지 성탄 전 전도활동을 합니다. 기도해 주세요. 12월 25일(금)은 성탄예배입니다.','12월 27일(주일) 주일모임 후 2026년 제3회 공동의회가 있습니다. 자료는 교회 홈페이지 「공동의회」 화면(ekodi.kr/ekodichurch/assembly/2026)에서 미리 보실 수 있습니다. 세례교인께서는 참석해 주세요.','이번 주 매일묵상은 요한일서 2–4장입니다. 12월 25일 성탄절에는 하나님이 독생자를 보내신 사랑(요한일서 4:7–13)을 묵상합니다.','온라인 예배에서 다국어 자막(영어·중국어·일본어·베트남어·몽골어)을 제공합니다.','(추가 안내) 12월 26일(토) 오전 11시, 청계면 도림3리(백련동마을) 마을총회가 있습니다.']}
].map(x=>Object.freeze({date:x.date,items:Object.freeze(x.items)})));

export const CHURCH_NEWS_PUBLISHER='system:church-weekly-news';
export const CHURCH_NEWS_FIRST_SUNDAY='2026-09-06';
const KST='Asia/Seoul';
const monthName=value=>Number(value.split('-')[1])+'월';
const dayLabel=day=>Number(day.slice(5,7))+'월 '+Number(day.slice(8))+'일';

export function previousCompletedChurchSunday(at=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:KST,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at);
  const value=type=>parts.find(part=>part.type===type)?.value||'';
  const local=[value('year'),value('month'),value('day')].join('-');
  const date=new Date(local+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()-(date.getUTCDay()||7));
  return date.toISOString().slice(0,10);
}

// Weekly Church news is published every Sunday at 10:00 KST (one hour before
// the 11:00 Sunday service). Before 10:00 on a Sunday the previous week is due.
export const CHURCH_NEWS_PUBLISH_HOUR_KST=10;
export function dueChurchNewsSunday(at=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:KST,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(at);
  const value=type=>parts.find(part=>part.type===type)?.value||'';
  const date=new Date([value('year'),value('month'),value('day')].join('-')+'T00:00:00Z');
  const dow=date.getUTCDay();
  const back=dow===0?(Number(value('hour'))>=CHURCH_NEWS_PUBLISH_HOUR_KST?0:7):dow;
  date.setUTCDate(date.getUTCDate()-back);
  return date.toISOString().slice(0,10);
}
const publishStamp=day=>new Date(day+'T'+String(CHURCH_NEWS_PUBLISH_HOUR_KST).padStart(2,'0')+':00:00+09:00').toISOString();
const REGULAR_LINES=[
  '• 새로 나오신 분과 오랜만에 나오신 분을 주님의 이름으로 환영합니다.',
  '• 매주 화요일 오전 10시, 평공목(평생공부하는목회자) 모임이 있습니다.',
  '• 매주 토요일 오전 11시, 에코디 토요모임을 위해 기도합니다.'
];
function composeChurchNews(date,items,{hamchansa=true,source='주보 「Community Announce」'}={}){
  const body=[
    '2026년 '+dayLabel(date)+' 에코디교회 교회소식','','[공동체 정기 안내]',...REGULAR_LINES,
    ...(hamchansa?['• 매주 일요일, 함께찬양하는사람들(함찬사) 모임을 위해 기도합니다.']:[]),
    ...(items.length?['','[이번 주 주보 안내]',...items.map(item=>'• '+item)]:[]),
    '',date.slice(0,4)+'년 '+dayLabel(date)+' '+source+'를 기준으로 정리했습니다.'
  ].join('\n').trim();
  return Object.freeze({sourceKey:date,title:dayLabel(date)+' 교회소식',body,weekCount:1,publishedAt:publishStamp(date)});
}

export function approvedChurchWeeklyPublications(at=new Date()){
  const previousSunday=dueChurchNewsSunday(at);
  return CHURCH_WEEKLY_NEWS_2026
    .filter(week=>week.date<=previousSunday&&week.date>=CHURCH_NEWS_FIRST_SUNDAY)
    .map(week=>composeChurchNews(week.date,week.items,{hamchansa:week.date!=='2026-11-15'}));
}
// Automatic weekly news: from 2026-11-22 the Sunday bulletin itself is the
// source. At 10:00 KST each Sunday the "Community Announce" list of that day's
// bulletin is read from the canonical public Church source and published.
// Placeholders ("확인필요"), standing lines and personal prayer requests that
// name an individual are never published.
export const CHURCH_BULLETIN_SOURCE_DEFAULT='https://raw.githubusercontent.com/topmaster-joseph/ekodi-church/main/worship/';
export const CHURCH_AUTO_NEWS_FIRST_SUNDAY='2026-11-22';
const PUBLISHABLE_BULLETIN_STATES=new Set(['prepared','published','final','archived']);
const STANDING_ITEM=/환영합니다|평공목|토요모임|함찬사|함께찬양하는사람들/;
const PERSONAL_PRAYER=/(형제|자매|성도|집사|권사|장로|청년|학생|님|씨)(을|를|의)?\s*[^.。]{0,20}위해\s*기도/;
const decode=v=>v.replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
export function extractBulletinAnnouncements(html){
  const block=String(html||'').match(/data-b="announce"[^>]*>([\s\S]*?)<\/div>/);
  if(!block)return null;
  return [...block[1].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)]
    .map(m=>decode(m[1].replace(/<[^>]+>/g,'')).replace(/\s+/g,' ').trim())
    .filter(item=>item&&item.length<=300&&!/확인\s*필요/.test(item)&&!STANDING_ITEM.test(item)&&!PERSONAL_PRAYER.test(item));
}
export function automaticChurchNewsSundays(at=new Date(),covered=new Set(CHURCH_WEEKLY_NEWS_2026.map(w=>w.date))){
  const due=dueChurchNewsSunday(at),out=[];
  const d=new Date(due+'T00:00:00Z');
  for(let i=0;i<4&&d.toISOString().slice(0,10)>=CHURCH_AUTO_NEWS_FIRST_SUNDAY;i++,d.setUTCDate(d.getUTCDate()-7)){
    const day=d.toISOString().slice(0,10);
    if(!covered.has(day))out.push(day);
  }
  return out.reverse();
}
const recentAttempts=new Map();
export async function bulletinChurchWeeklyPublication(env,date,{fetcher=globalThis.fetch,now=Date.now()}={}){
  if(recentAttempts.has(date)&&now-recentAttempts.get(date)<10*60*1000)return null;
  recentAttempts.set(date,now);
  const base=String(env?.CHURCH_BULLETIN_SOURCE||CHURCH_BULLETIN_SOURCE_DEFAULT).replace(/\/?$/,'/');
  const get=async path=>{
    const r=await fetcher(base+path,{signal:AbortSignal.timeout(6000),headers:{accept:'text/html,application/json'}}).catch(()=>null);
    return r?.ok?r.text():null;
  };
  const index=await get('weekly.json').then(t=>t&&JSON.parse(t)).catch(()=>null);
  const entry=index?.services?.find?.(svc=>svc?.date===date);
  if(!entry||!PUBLISHABLE_BULLETIN_STATES.has(String(entry.status||'').toLowerCase()))return null;
  const items=extractBulletinAnnouncements(await get(date+'/index.html'));
  if(!items)return null;
  recentAttempts.delete(date);
  return composeChurchNews(date,items);
}

// Durable system publications on the already authorized Church board only.
// No HTTP write route is added. Incoming human POST/PATCH/DELETE still require
// an authenticated *board-local* editor/owner; anonymous writes remain forbidden.
// Every public board read calls this, so the settled case must stay cheap: one read-only query tells which
// weeks still need work. (Before 2026-12-23 each read ran ~60 sequential queries and took over 9 seconds.)
async function churchNewsState(DB,boardId){
  try{
    const rows=await DB.prepare(`SELECT p.author_person_id AS author,p.body,p.status,s.last_published_body AS tracked,
        EXISTS(SELECT 1 FROM ekodi_board_post_categories pc
          WHERE pc.board_id=p.board_id AND pc.post_id=p.id AND pc.category_id='notice') AS categorized
      FROM ekodi_board_posts p LEFT JOIN ekodi_board_auto_news_sources s
        ON s.board_id=p.board_id AND s.source_key=substr(p.author_person_id,8)
      WHERE p.board_id=? AND p.author_person_id GLOB 'system:church-weekly-news:*'`).bind(boardId).all();
    return new Map((rows.results||[]).map(row=>[row.author,row]));
  }catch{return null;} // First run (tables not there yet) or a failed read: take the full, idempotent path.
}
function churchNewsNeedsWork(state,item){
  const row=state.get(CHURCH_NEWS_PUBLISHER+':'+item.sourceKey);
  if(!row)return true;
  if(row.status!=='published')return false; // a human deletion is final
  if(!Number(row.categorized))return true;
  if(row.tracked===null||row.tracked===undefined)return row.body===item.body;
  return row.tracked!==item.body&&row.body===row.tracked;
}
export async function syncApprovedChurchWeeklyNotices(env,instance,at=new Date(),options={}){
  if(instance?.site_id!=='ekodichurch'||instance.status!=='active'||!env?.DB?.prepare)return {published:0,updated:0};
  const publications=[...approvedChurchWeeklyPublications(at)];
  const DB=env.DB;
  const state=await churchNewsState(DB,instance.board_id);
  for(const day of (String(env.CHURCH_BULLETIN_AUTO||'').toLowerCase()==='off'?[]:automaticChurchNewsSundays(at))){
    const exists=state?state.has(CHURCH_NEWS_PUBLISHER+':'+day):await DB.prepare(`SELECT id FROM ekodi_board_posts WHERE board_id=? AND author_person_id=? LIMIT 1`)
      .bind(instance.board_id,CHURCH_NEWS_PUBLISHER+':'+day).first().catch(()=>null);
    if(exists)continue;
    const item=await bulletinChurchWeeklyPublication(env,day,options).catch(()=>null);
    if(item)publications.push(item);
  }
  if(!publications.length)return {published:0,updated:0};
  const pending=state?publications.filter(item=>churchNewsNeedsWork(state,item)):publications;
  if(!pending.length)return {published:0,updated:0,weeks:publications.length};
  await DB.batch([
    DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_ekodi_board_church_weekly_news
      ON ekodi_board_posts(board_id,author_person_id)
      WHERE author_person_id GLOB 'system:church-weekly-news:*'`),
    DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_auto_news_sources(
      board_id TEXT NOT NULL,
      source_key TEXT NOT NULL,
      post_id INTEGER NOT NULL,
      last_published_body TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(board_id,source_key)
    )`)
  ]);
  const stamp=at.toISOString();
  const boardId=instance.board_id;
  await DB.prepare(`INSERT OR IGNORE INTO ekodi_board_categories
    (board_id,category_id,name,sort_order,status,created_at,updated_at)
    VALUES (?,'notice','공지사항',10,'active',?,?)`).bind(boardId,stamp,stamp).run();
  let published=0,updated=0;
  for(const item of pending){
    const sourceKey='church-weekly-news:'+item.sourceKey;
    const author=CHURCH_NEWS_PUBLISHER+':'+item.sourceKey;
    const old=await DB.prepare(`SELECT id,body,status FROM ekodi_board_posts
      WHERE board_id=? AND author_person_id=? LIMIT 1`).bind(boardId,author).first();
    let createdNow=false;
    if(!old){
      const result=await DB.prepare(`INSERT OR IGNORE INTO ekodi_board_posts
        (board_id,author_person_id,author_email,title,body,status,created_at,updated_at)
        VALUES (?,?,'',?,?,'published',?,?)`).bind(boardId,author,item.title,item.body,item.publishedAt||stamp,item.publishedAt||stamp).run();
      createdNow=Number(result?.meta?.changes||0)>0;
      if(createdNow)published++;
    }
    const post=await DB.prepare(`SELECT id,body,status FROM ekodi_board_posts
      WHERE board_id=? AND author_person_id=? LIMIT 1`).bind(boardId,author).first();
    // Deleting a post by a human editor must not be silently reversed.
    if(!post||post.status!=='published')continue;
    await DB.prepare(`INSERT OR IGNORE INTO ekodi_board_post_categories
      (board_id,post_id,category_id) VALUES (?,?,'notice')`).bind(boardId,post.id).run();
    if(createdNow){
      await DB.prepare(`INSERT INTO ekodi_board_audit
        (board_id,actor_person_id,action,target_type,target_id,detail_json,created_at)
        VALUES (?,?,'post.auto.create','post',?,?,?)`)
        .bind(boardId,author,String(post.id),JSON.stringify({sourceKey,weekCount:item.weekCount}),stamp).run();
    }
    const tracked=await DB.prepare(`SELECT last_published_body FROM ekodi_board_auto_news_sources
      WHERE board_id=? AND source_key=? LIMIT 1`).bind(boardId,sourceKey).first();
    if(!tracked){
      if(post.body===item.body){
        await DB.prepare(`INSERT OR IGNORE INTO ekodi_board_auto_news_sources
          (board_id,source_key,post_id,last_published_body,updated_at) VALUES (?,?,?,?,?)`)
          .bind(boardId,sourceKey,post.id,item.body,stamp).run();
      }
      continue;
    }
    if(tracked.last_published_body===item.body||post.body!==tracked.last_published_body)continue;
    const change=await DB.prepare(`UPDATE ekodi_board_posts SET body=?,updated_at=?
      WHERE board_id=? AND id=? AND status='published' AND body=?`)
      .bind(item.body,stamp,boardId,post.id,tracked.last_published_body).run();
    if(Number(change?.meta?.changes||0)<1)continue;
    await DB.prepare(`UPDATE ekodi_board_auto_news_sources SET last_published_body=?,updated_at=?
      WHERE board_id=? AND source_key=? AND post_id=?`)
      .bind(item.body,stamp,boardId,sourceKey,post.id).run();
    await DB.prepare(`INSERT INTO ekodi_board_audit
      (board_id,actor_person_id,action,target_type,target_id,detail_json,created_at)
      VALUES (?,?,'post.auto.update','post',?,?,?)`)
      .bind(boardId,author,String(post.id),JSON.stringify({sourceKey,weekCount:item.weekCount}),stamp).run();
    updated++;
  }
  return {published,updated,weeks:publications.length};
}
