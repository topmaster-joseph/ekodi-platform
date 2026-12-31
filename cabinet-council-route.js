// CABINET-COUNCIL-LIVE-20261203: ekodi.kr/cabinet — 국무회의 이력·최신 결과를 실시간으로 모아 보는 공개 화면.
//
// /cabinet              → 공개 화면(서버에서 목록을 먼저 그려 JS 없이도 보임)
// /cabinet/api/list     → 국무회의 브리핑 목록 JSON (정책브리핑 원출처, 3분 캐시 + 실패 시 마지막 정상본)
// /cabinet/api/item?id= → 회차별 요약·안건 건수·안건명 JSON (원문 링크 포함, 1시간 캐시)
// /cabinet/app.js|css   → 이 화면 전용 자산(엄격 CSP: 인라인 스크립트 없음)
//
// 원출처: 대한민국 정책브리핑(korea.kr) 「국무회의 브리핑」. 정책브리핑 RSS는 2026-07-01 중단되어
// 목록 페이지를 직접 읽는다. 원문 전체를 복제하지 않고 회차·날짜·요약·안건명만 보여 주고 원문으로 연결한다.
// 2006년 이전 국무회의록은 국가기록원 기록정보콘텐츠로 연결한다.
// 외부 쓰기·로그인·비밀값 없음. 원출처를 읽지 못하면 마지막 정상본을 '지연' 표시와 함께 보여 준다.

export const CABINET_ROUTE='cabinet-council';
const PREFIX='/cabinet';
const SOURCE_ORIGIN='https://www.korea.kr';
export const CABINET_SOURCE_LIST=SOURCE_ORIGIN+'/briefing/stateCouncilList.do';
export const CABINET_ARCHIVE_URL='https://theme.archives.go.kr/next/cabinet/viewArchiveDescription.do';
const LIST_PAGES=8;            // 정책브리핑 목록은 1쪽 10건, 2026-12 기준 67건 → 8쪽까지 읽는다(3분 캐시).
const LIST_TTL=180;            // 초. 화면은 60초마다 다시 묻고, 원출처는 3분에 한 번만 읽는다.
const ITEM_TTL=3600;
const FETCH_TIMEOUT_MS=8000;
// KTV 국민방송 유튜브(@KTV_korea) — 국무회의 생중계·다시보기 원출처. 공공누리 제1유형 공개 영상.
export const KTV_CHANNEL_ID='UCIMOytYIzaUpoAM2bpT4JZQ';
export const KTV_FEED_URL=`https://www.youtube.com/feeds/videos.xml?channel_id=${KTV_CHANNEL_ID}`;
export const KTV_UPLOADS_FEED_URL=`https://www.youtube.com/feeds/videos.xml?playlist_id=UU${KTV_CHANNEL_ID.slice(2)}`;
export const KTV_LIVE_EMBED=`https://www.youtube-nocookie.com/embed/live_stream?channel=${KTV_CHANNEL_ID}`;
export const KTV_STREAMS_URL='https://www.youtube.com/@KTV_korea/streams';
export const KTV_CABINET_PAGE='https://www.ktv.go.kr/ktvmedia/T000043';
export const KTV_SEARCH_URL='https://www.youtube.com/@KTV_korea/search?query=%EA%B5%AD%EB%AC%B4%ED%9A%8C%EC%9D%98';

let lastGoodList=null;          // 같은 isolate 안의 마지막 정상본(원출처 장애 시 대체)
let refreshing=null;            // 같은 isolate 안에서 원출처 다시 읽기를 한 번만 진행
export function resetCabinetStateForTest(){lastGoodList=null;refreshing=null}

export function isCabinetCouncilPath(pathname){
  return pathname===PREFIX||pathname.startsWith(PREFIX+'/');
}

const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',middot:'·',hellip:'…',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',bull:'•',ndash:'–',mdash:'—'};
export function decodeEntities(text){
  return String(text||'').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(m,code)=>{
    if(code[0]==='#'){const n=code[1].toLowerCase()==='x'?parseInt(code.slice(2),16):parseInt(code.slice(1),10);return Number.isFinite(n)&&n>0&&n<0x110000?String.fromCodePoint(n):m}
    return ENTITIES[code.toLowerCase()]??m;
  });
}
export function htmlToText(html){
  return decodeEntities(String(html||'')
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi,' ')
    .replace(/<br\s*\/?>/gi,'\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|dd|dt|section|article)>/gi,'\n')
    .replace(/<[^>]+>/g,' '))
    .replace(/[ \t ]+/g,' ')
    .replace(/\s*\n\s*/g,'\n')
    .trim();
}
const oneLine=text=>String(text||'').replace(/\s+/g,' ').trim();

// 목록 HTML → 항목. 마크업(class) 변경에 견디도록 a 태그 속성 어디에 있든 newsId를 찾고,
// 날짜는 그 링크 뒤에서 가장 가까운 YYYY.MM.DD를 쓴다.
export function parseCabinetList(html){
  const out=[];const seen=new Set();const src=String(html||'');
  const anchor=/<a\b([^>]*)>([\s\S]*?)<\/a>/gi;let m;
  while((m=anchor.exec(src))){
    const attrs=m[1];
    const title=oneLine(htmlToText(m[2]).replace(/20\d{2}[.\-]\d{2}[.\-]\d{2}\.?/g,' ')).replace(/^(?:이전|다음)\s*(?:기사|글)?\s*[:：]?\s*/,'');
    if(!/국무회의/.test(title)||title.length>120)continue;
    const idMatch=/newsId=(\d{6,12})/.exec(attrs)||/['"(,=\s]\s*['"]?(1[45]\d{7})['"]?(?=[\s,)'"]|$)/.exec(attrs);
    // 정책브리핑 상단 '콘텐츠 영역'의 최신 회차는 newsId 없는 공통 링크(pageParam)로 나온다.
    // 이 경우 회차 번호로 식별하고 원출처 목록으로 연결한다(잘못된 원문 연결 방지).
    const roundOnly=!idMatch&&/제\s*\d{1,3}\s*회/.test(title)&&!/수어/.test(title);
    if(!idMatch&&!roundOnly)continue;
    const roundNo=(/제\s*(\d{1,3})\s*회/.exec(title)||[])[1];
    const id=idMatch?idMatch[1]:`r${roundNo}${/임시/.test(title)?'t':''}`;
    if(seen.has(id))continue;
    const tail=src.slice(m.index+m[0].length,m.index+m[0].length+900);
    const head=src.slice(Math.max(0,m.index-400),m.index);
    const d=/(20\d{2})[.\-](\d{2})[.\-](\d{2})/.exec(m[2])||/(20\d{2})[.\-](\d{2})[.\-](\d{2})/.exec(tail)||/(20\d{2})[.\-](\d{2})[.\-](\d{2})(?![\s\S]*20\d{2}[.\-]\d{2}[.\-]\d{2})/.exec(head);
    const date=d?`${d[1]}-${d[2]}-${d[3]}`:'';
    const sign=/수어/.test(title)||/policyBriefingView/.test(attrs);
    const round=/제\s*(\d{1,3})\s*회/.exec(title);
    const kind=sign?'sign':(/결과\s*브리핑|브리핑/.test(title)?'briefing':'other');
    const path=sign?'/briefing/policyBriefingView.do':'/briefing/stateCouncilView.do';
    seen.add(id);
    out.push({
      id,title,date,
      year:date?Number(date.slice(0,4)):null,
      round:round?Number(round[1]):null,
      extraordinary:/임시/.test(title),
      kind,
      detail:!roundOnly,
      url:roundOnly?CABINET_SOURCE_LIST:`${SOURCE_ORIGIN}${path}?newsId=${id}`,
    });
  }
  // 링크가 아닌 요소(버튼·스크립트 링크·이미지 대체텍스트)로만 보이는 회차도 놓치지 않도록
  // 본문 텍스트에서 「제N회 (임시) 국무회의 (결과) 브리핑 + 날짜」를 한 번 더 찾는다.
  const known=new Set(out.filter(x=>x.kind!=='sign'&&x.round).map(x=>`${x.round}${x.extraordinary?'t':''}`));
  const textOnly=src.replace(/<img\b[^>]*\balt=["']([^"']*)["'][^>]*>/gi,' $1 ');
  const flat=htmlToText(textOnly);
  const re=/제\s*(\d{1,3})\s*회\s*(임시\s*)?국무회의\s*(?:결과\s*)?브리핑/g;let t;
  while((t=re.exec(flat))){
    const before=flat.slice(Math.max(0,t.index-12),t.index);
    if(/수어|영상/.test(before))continue;
    const key=`${Number(t[1])}${t[2]?'t':''}`;
    if(known.has(key))continue;
    // 상단 영역은 제목 뒤에 긴 요약이 오고 날짜가 끝에 붙으므로, 다음 회차 언급 전까지(최대 1,500자)에서 찾는다.
    const after=flat.slice(t.index+t[0].length,t.index+t[0].length+1500);
    const nextRound=after.search(/제\s*\d{1,3}\s*회\s*(?:임시\s*)?국무회의/);
    const near=t[0]+(nextRound>=0?after.slice(0,nextRound):after);
    const d=/(20\d{2})[.\-](\d{2})[.\-](\d{2})/.exec(near);
    if(!d)continue;
    known.add(key);
    const date=`${d[1]}-${d[2]}-${d[3]}`;
    out.push({id:`r${key}`,title:oneLine(t[0]),date,year:Number(d[1]),round:Number(t[1]),extraordinary:!!t[2],kind:'briefing',detail:false,url:CABINET_SOURCE_LIST});
  }
  const realRounds=new Set(out.filter(x=>x.detail&&x.kind!=='sign'&&x.round).map(x=>`${x.round}${x.extraordinary?'t':''}`));
  return out.filter(x=>x.detail||!realRounds.has(`${x.round}${x.extraordinary?'t':''}`));
}

// 날짜를 아직 읽지 못한 회차(이전·다음 글로 찾은 원문)는 맨 뒤로 밀리지 않게, 같은 번호대에서
// 원문 번호가 바로 아래인 날짜 있는 회차의 날짜를 정렬 기준으로 쓴다(표시 날짜는 비워 둔다).
// 같은 번호대의 어떤 날짜 있는 원문보다도 번호가 크면 가장 최근 회차이므로 목록 전체의 최신 날짜를 쓴다.
function sortDate(x,dated,latest){
  if(x.date)return x.date;
  if(!/^\d+$/.test(String(x.id)))return '';
  const id=Number(x.id);let best=null,newest=true;
  for(const d of dated)if(String(d.id).length===String(x.id).length){if(Number(d.id)>id)newest=false;else if(!best||Number(d.id)>Number(best.id))best=d}
  if(!best)return '';
  return newest?latest:best.date;
}
export function sortCabinetItems(items){
  const dated=items.filter(x=>x.date&&/^\d+$/.test(String(x.id))&&x.kind!=='sign');
  const latest=items.reduce((m,x)=>x.date&&x.date>m?x.date:m,'');
  const key=new Map(items.map(x=>[x,sortDate(x,dated,latest)]));
  return [...items].sort((a,b)=>key.get(b).localeCompare(key.get(a))||(b.round||0)-(a.round||0)||(a.kind==='sign')-(b.kind==='sign')||String(b.id).localeCompare(String(a.id)));
}
// 같은 회차 번호는 해마다 되풀이되므로(2025년 제56회 ≠ 2026년 제56회) 회차 식별에 연도를 넣는다.
export const roundKey=x=>`${x.year||''}:${x.round}${x.extraordinary?'t':''}`;
// 상단 '콘텐츠 영역'(newsId 없음, 날짜 있음)의 날짜로, 날짜를 못 읽은 같은 회차 원문의 날짜를 채운다.
// 같은 회차 번호의 원문이 여럿이면 원문 번호가 가장 큰(가장 최근) 것에만 채운다.
export function fillUndatedRounds(items){
  const byRound=new Map();
  for(const x of items)if(x.detail!==false&&x.kind==='briefing'&&!x.date&&x.round&&/^\d+$/.test(String(x.id))){const k=`${x.round}${x.extraordinary?'t':''}`;const cur=byRound.get(k);if(!cur||Number(x.id)>Number(cur.id))byRound.set(k,x)}
  for(const r of items){
    if(r.detail!==false||!r.date||!r.round)continue;
    const x=byRound.get(`${r.round}${r.extraordinary?'t':''}`);
    if(!x)continue;
    const newerDated=items.some(y=>y!==x&&y.date&&y.kind==='briefing'&&/^\d+$/.test(String(y.id))&&String(y.id).length===String(x.id).length&&Number(y.id)>Number(x.id));
    if(newerDated)continue;
    x.date=r.date;x.year=Number(r.date.slice(0,4));
  }
  return items;
}

const AGENDA_KINDS=['법률공포안','법률안','대통령령안','총리령안','부령안','일반안건','보고안건','즉석안건','조약안','예산안'];
// 회차 원문 HTML → 요약·안건 건수·안건명·부처보고. 원문 전문은 싣지 않는다.
export function parseCabinetItem(html){
  const text=htmlToText(html);
  const titleMatch=/제\s*\d{1,3}\s*회\s*(?:임시\s*)?국무회의[^\n]{0,40}/.exec(text);
  const dateMatch=/(20\d{2})\.(\d{2})\.(\d{2})/.exec(text);
  const start=text.search(/(?:주재로|주재하에|주재)[^\n]{0,80}국무회의를\s*개최/);
  let summary='';
  if(start>=0){
    const lineStart=text.lastIndexOf('\n',start)+1;
    summary=oneLine(text.slice(lineStart,lineStart+700).split(/\n(?=▣|※|\*|심의·의결된|국무회의 심의)/)[0]);
  }
  if(!summary){const s=/[^\n]{0,120}국무회의를\s*개최[^\n]{0,500}/.exec(text);summary=s?oneLine(s[0]):''}
  if(summary.length>600)summary=summary.slice(0,600).replace(/\s\S*$/,'')+'…';
  const counts={};
  const countSrc=summary||text.slice(0,3000);
  for(const kind of AGENDA_KINDS){
    const r=new RegExp('(?:△|▲|·|,|\\s)'+kind+'\\s*(\\d{1,3})\\s*건');
    const c=r.exec(' '+countSrc);
    if(c)counts[kind]=Number(c[1]);
  }
  const reports=[];
  const reportBlock=/△?([^△▲\n]{4,80}?)\(([^()]{1,30})\)\s*(?:△|에\s*대한\s*부처보고|부처보고)/g;
  const reportSrc=(/△[^\n]*부처보고/.exec(summary)||[''])[0];
  let r;while((r=reportBlock.exec(reportSrc))&&reports.length<12){const t=oneLine(r[1]).replace(/^[△▲\s]+/,'');if(t&&!/건\s*$/.test(t))reports.push({title:t,ministry:oneLine(r[2])})}
  const agenda=[];const agendaSeen=new Set();
  const itemRe=/<\s*([^<>\n]{4,160}?(?:법률안|공포안|령안|규칙안|동의안|계획안|예산안|조약|협정|건|안))\s*>/g;
  let a;while((a=itemRe.exec(text))&&agenda.length<80){const t=oneLine(a[1]);if(!agendaSeen.has(t)){agendaSeen.add(t);agenda.push(t)}}
  return {
    title:titleMatch?oneLine(titleMatch[0]).replace(/\s+[-|].*$/,''):'',
    date:dateMatch?`${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`:'',
    summary,counts,reports,agenda,
  };
}

async function fetchText(url){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),FETCH_TIMEOUT_MS);
  try{
    const res=await fetch(url,{signal:controller.signal,redirect:'follow',headers:{'user-agent':'Mozilla/5.0 (compatible; EKODI-Cabinet/1.0; +https://ekodi.kr/cabinet)','accept':'text/html,application/xhtml+xml','accept-language':'ko-KR,ko;q=0.9'},cf:{cacheTtl:60,cacheEverything:true}});
    if(!res.ok)throw new Error('source_http_'+res.status);
    return await res.text();
  }finally{clearTimeout(timer)}
}

function cacheStore(){try{return globalThis.caches?.default||null}catch{return null}}
async function cacheGet(key){const c=cacheStore();if(!c)return null;try{const hit=await c.match(key);return hit?await hit.json():null}catch{return null}}
async function cachePut(key,value,ttl,ctx){
  const c=cacheStore();if(!c)return;
  const res=new Response(JSON.stringify(value),{headers:{'content-type':'application/json','cache-control':`public, max-age=${ttl}`}});
  const p=c.put(key,res).catch(()=>{});
  if(ctx?.waitUntil)ctx.waitUntil(p);else await p;
}
const LIST_KEY='https://ekodi.kr/__cache/cabinet/list/v7';
const LIST_STALE_KEY='https://ekodi.kr/__cache/cabinet/list-stale/v7';
const LEGACY_STALE_KEYS=['https://ekodi.kr/__cache/cabinet/list-stale/v6','https://ekodi.kr/__cache/cabinet/list-stale/v5','https://ekodi.kr/__cache/cabinet/list-stale/v4','https://ekodi.kr/__cache/cabinet/list-stale/v3','https://ekodi.kr/__cache/cabinet/list-stale/v2','https://ekodi.kr/__cache/cabinet/list-stale/v1'];
const itemKey=id=>`https://ekodi.kr/__cache/cabinet/item/v1/${id}`;

// 정책브리핑 '검색결과 목록'은 최신 회차를 늦게 싣는다(2026-12-04 확인: 제50회 원문은 있으나 목록은 제49회부터).
// 회차 원문의 이전·다음 글 링크를 따라 목록보다 새 회차를 찾는다(최대 hops회, 같은 원문 번호대만).
export async function discoverNewerRounds(items,{fetcher=fetchText,hops=4}={}){
  const real=items.filter(x=>x.detail!==false&&x.kind==='briefing'&&/^\d+$/.test(x.id));
  if(!real.length)return [];
  let current=real.reduce((a,b)=>Number(b.id)>Number(a.id)?b:a);
  const known=new Set(items.map(x=>x.id));const found=[];
  for(let hop=0;hop<hops;hop++){
    let html;try{html=await fetcher(`${SOURCE_ORIGIN}/briefing/stateCouncilView.do?newsId=${current.id}`)}catch{break}
    if(found.length&&found[found.length-1].id===current.id){
      const meta=parseCabinetItem(html);
      if(meta.date){current.date=meta.date;current.year=Number(meta.date.slice(0,4))}
    }
    const base=Number(current.id);
    const next=parseCabinetList(html)
      .filter(x=>x.kind==='briefing'&&x.detail!==false&&/^\d+$/.test(x.id)&&!known.has(x.id)&&Number(x.id)>base&&Number(x.id)-base<200000&&/stateCouncilView/.test(x.url))
      .sort((a,b)=>Number(a.id)-Number(b.id))[0];
    if(!next)break;
    next.date='';next.year=null;next.discovered=true;
    known.add(next.id);found.push(next);current=next;
  }
  // 마지막으로 찾은 회차의 날짜 확인(목록에는 날짜가 없으므로 원문에서 읽는다)
  const last=found[found.length-1];
  if(last&&!last.date){try{const meta=parseCabinetItem(await fetcher(`${SOURCE_ORIGIN}/briefing/stateCouncilView.do?newsId=${last.id}`));if(meta.date){last.date=meta.date;last.year=Number(meta.date.slice(0,4))}}catch{}}
  return found.filter(x=>x.date);
}

// KTV 유튜브 피드(Atom) → 국무회의 영상. 피드는 최근 15개만 주므로 이전에 찾은 영상과 합쳐 보관한다.
export function parseYoutubeFeed(xml){
  const out=[];
  for(const chunk of String(xml||'').split(/<entry\b/).slice(1)){
    const id=(/<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(chunk)||[])[1];
    const rawTitle=(/<title[^>]*>([\s\S]*?)<\/title>/.exec(chunk)||[])[1];
    if(!id||!rawTitle)continue;
    const title=oneLine(decodeEntities(rawTitle.replace(/<!\[CDATA\[|\]\]>/g,'')));
    if(!/국무회의/.test(title))continue;
    const published=(/<published>([^<]+)<\/published>/.exec(chunk)||[])[1]||'';
    out.push({id,title,published,round:Number((/제\s*(\d{1,3})\s*회/.exec(title)||[])[1])||null,thumb:`https://i.ytimg.com/vi/${id}/hqdefault.jpg`,url:`https://www.youtube.com/watch?v=${id}`});
  }
  return out;
}
export function mergeVideos(fresh,prev,now=Date.now()){
  const map=new Map();
  for(const v of [...(prev||[]),...(fresh||[])])map.set(v.id,{...map.get(v.id),...v});
  return [...map.values()]
    .map(v=>({...v,live:/생중계|LIVE|라이브|실시간/i.test(v.title)&&now-Date.parse(v.published||0)<6*3600*1000}))
    .sort((a,b)=>String(b.published).localeCompare(String(a.published)))
    .slice(0,24);
}

async function refreshCabinetList({fetcher,prev}){
  const readPage=async n=>{try{return {ok:true,items:parseCabinetList(await fetcher(`${CABINET_SOURCE_LIST}?pageIndex=${n}`))}}catch(e){return {ok:false,reason:e}}};
  let first=await readPage(1);
  if(!first.ok){await new Promise(r=>setTimeout(r,400));first=await readPage(1)}
  const merged=new Map();
  // 지난 회차는 바뀌지 않으므로 전체 쪽은 정상본이 아예 없을 때만 읽는다. 평소에는 1쪽·새 회차·영상만.
  const full=!prev?.items?.length;
  // 상단 영역 항목(newsId 없음)은 매번 1쪽에서 다시 읽으므로 이전 정상본에서는 이어 받지 않는다(낡은 회차가 남지 않게).
  if(!full)for(const it of prev.items)if(it.detail!==false)merged.set(it.id,it);
  let okPages=0;
  if(first.ok){
    if(first.items.length)okPages++;
    for(const it of first.items)merged.set(it.id,it);
    if(full){
      for(let n=2;n<=LIST_PAGES;n+=2){
        const batch=await Promise.all([readPage(n),...(n+1<=LIST_PAGES?[readPage(n+1)]:[])]);
        for(const b of batch){if(b.ok&&b.items.length)okPages++;if(b.ok)for(const it of b.items)if(!merged.has(it.id))merged.set(it.id,it)}
        if(batch.every(b=>b.ok&&!b.items.some(x=>x.detail!==false)))break; // 빈 쪽이면 끝
      }
    }
    try{for(const it of await discoverNewerRounds([...merged.values()],{fetcher}))merged.set(it.id,it)}catch{}
  }
  fillUndatedRounds([...merged.values()]);
  for(const x of [...merged.values()].filter(x=>x.detail!==false&&x.kind==='briefing'&&!x.date&&/^\d+$/.test(String(x.id))).sort((a,b)=>Number(b.id)-Number(a.id)).slice(0,2)){
    try{const meta=parseCabinetItem(await fetcher(`${SOURCE_ORIGIN}/briefing/stateCouncilView.do?newsId=${x.id}`));if(meta.date){x.date=meta.date;x.year=Number(meta.date.slice(0,4))}}catch{}
  }
  const realRounds=new Set([...merged.values()].filter(x=>x.detail!==false&&x.kind!=='sign'&&x.round).map(roundKey));
  for(const [k,x] of merged)if(x.detail===false&&realRounds.has(roundKey(x)))merged.delete(k);
  let videos=prev?.videos||[],videoSource='ok';
  try{let xml;try{xml=await fetcher(KTV_FEED_URL)}catch{xml=await fetcher(KTV_UPLOADS_FEED_URL)}const found=parseYoutubeFeed(xml);videos=mergeVideos(found,videos);if(!found.length)videoSource='feed_no_cabinet_videos'}
  catch(e){videos=mergeVideos([],videos);videoSource='feed_error:'+String(e?.message||e).slice(0,60)}
  if(!first.ok||!merged.size)return {ok:false,error:String(first.reason?.message||first.reason||'source_parse_empty'),videos,videoSource};
  const now=new Date().toISOString();
  return {ok:true,source:CABINET_SOURCE_LIST,fetchedAt:now,fullAt:full?now:(prev.fullAt||prev.fetchedAt),pagesRead:okPages,items:sortCabinetItems([...merged.values()]),videos,videoSource,videoFeed:KTV_FEED_URL};
}

async function refreshAndStore({ctx,fetcher,prev}){
  const body=await refreshCabinetList({fetcher,prev});
  if(!body.ok)return body;
  lastGoodList=body;
  await cachePut(LIST_KEY,body,LIST_TTL,ctx);
  await cachePut(LIST_STALE_KEY,body,30*24*3600,ctx);
  return body;
}

// 화면이 기다리지 않도록: 3분 안의 캐시는 그대로, 그보다 오래된 정상본은 바로 보여 주고 뒤에서 다시 읽는다.
export async function loadCabinetList({ctx,fetcher=fetchText,force=false}={}){
  const hit=await cacheGet(LIST_KEY);
  if(hit?.items?.length&&(!force||Date.now()-Date.parse(hit.fetchedAt||0)<30000))return {...hit,cache:'hit'};
  let stale=hit?.items?.length?hit:(lastGoodList||await cacheGet(LIST_STALE_KEY));
  for(const key of LEGACY_STALE_KEYS){if(stale?.items?.length)break;stale=await cacheGet(key)}
  // 즉시 응답은 현재 형식(영상 포함)의 정상본만. 이전 형식 캐시는 기다려서 새로 읽는다(1쪽만이라 빠름).
  if(stale?.items?.length&&Array.isArray(stale.videos)&&!force&&ctx?.waitUntil){
    if(!refreshing)refreshing=refreshAndStore({ctx,fetcher,prev:stale}).catch(()=>null).finally(()=>{refreshing=null});
    ctx.waitUntil(refreshing);
    return {...stale,cache:'revalidating'};
  }
  const body=await refreshAndStore({ctx,fetcher,prev:stale});
  if(body.ok)return {...body,cache:'miss'};
  if(stale?.items?.length)return {...stale,ok:true,stale:true,staleReason:body.error,cache:'stale'};
  return {ok:false,error:body.error,source:CABINET_SOURCE_LIST,items:[],videos:body.videos||[]};
}

export async function loadCabinetItem(id,{ctx,fetcher=fetchText}={}){
  const hit=await cacheGet(itemKey(id));if(hit?.id)return {...hit,cache:'hit'};
  const url=`${SOURCE_ORIGIN}/briefing/stateCouncilView.do?newsId=${id}`;
  const parsed=parseCabinetItem(await fetcher(url));
  const body={ok:true,id,url,fetchedAt:new Date().toISOString(),...parsed};
  if(parsed.summary||parsed.agenda.length)await cachePut(itemKey(id),body,ITEM_TTL,ctx);
  return {...body,cache:'miss'};
}

const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://i.ytimg.com; frame-src https://www.youtube-nocookie.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
function headers(type,extra={}){
  return {'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':CABINET_ROUTE,'cache-control':'no-store',...extra};
}
const json=(body,status=200,head=false)=>new Response(head?null:JSON.stringify(body),{status,headers:headers('application/json; charset=utf-8',{'cache-control':'public, max-age=30'})});

const rounds=items=>(items||[]).filter(x=>x.kind!=='sign');
export const shortTitle=t=>String(t||'').replace(/^제\s*\d{1,3}\s*회\s*/,'').replace(/^임시\s*/,'')||t;
const md=date=>{const m=/^\d{4}-(\d{2})-(\d{2})$/.exec(date||'');return m?`${Number(m[1])}.${Number(m[2])}`:'날짜 확인필요'};
export function rowHtml(it){
  const action=it.detail===false
    ?`<a class="cb-more is-link" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">원문</a>`
    :`<button type="button" class="cb-more" data-cabinet-detail="${esc(it.id)}" aria-expanded="false">요약</button>`;
  return `<li class="cb-item" data-id="${esc(it.id)}" data-year="${esc(it.year||'')}"><div class="cb-row"><span class="cb-date">${esc(md(it.date))}</span><span class="cb-round">${it.round?`제${esc(it.round)}회`:'–'}${it.extraordinary?'<b class="cb-tag">임시</b>':''}</span><a class="cb-title" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer" title="${esc(it.title)}">${esc(shortTitle(it.title))}</a>${action}</div><div class="cb-detail" hidden></div></li>`;
}
function listHtml(items){
  const rs=rounds(items);
  if(!rs.length)return '<p class="cb-empty">정책브리핑에서 목록을 불러오는 중입니다. 잠시 후 다시 확인합니다.</p>';
  let year=null;
  return `<ol class="cb-list">${rs.map(it=>{const head=it.year!==year?`<li class="cb-ygroup" data-year="${esc(it.year||'')}">${esc(it.year||'날짜 미상')}년</li>`:'';year=it.year;return head+rowHtml(it)}).join('')}</ol>`;
}
// 국무회의는 보통 화요일 오전(한국시간)에 열린다. 그 시간에는 KTV 생중계를 바로 띄운다.
export function isLiveWindow(now=Date.now()){
  const k=new Date(now+9*3600*1000);
  return k.getUTCDay()===2&&k.getUTCHours()>=9&&k.getUTCHours()<13;
}
export function pickPlayer(videos,now=Date.now()){
  const v=(videos||[])[0]||null;
  const recent=v&&(v.live||now-Date.parse(v.published||0)<6*24*3600*1000);
  if(recent)return {kind:'video',video:v};
  if(isLiveWindow(now))return {kind:'live'};
  if(v)return {kind:'video',video:v};
  return {kind:'card'};
}
const frame=(src,title)=>`<div class="cb-frame"><iframe id="cbFrame" src="${esc(src)}" title="${esc(title)}" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
export function playerHtml(pick,latest){
  if(pick.kind==='video'){const v=pick.video;return `<div class="cb-player">${frame(`https://www.youtube-nocookie.com/embed/${v.id}?rel=0&playsinline=1`,v.title)}<p class="cb-vtitle" id="cbVTitle">${v.live?'<b class="cb-live">LIVE</b>':''}<span>${esc(v.title)}</span> <time>${esc((v.published||'').slice(0,10))}</time></p></div>`}
  if(pick.kind==='live')return `<div class="cb-player">${frame(KTV_LIVE_EMBED,'KTV 국민방송 생중계')}<p class="cb-vtitle" id="cbVTitle"><b class="cb-live">LIVE</b><span>KTV 국민방송 생중계 · 국무회의는 보통 화요일 오전에 중계됩니다</span></p></div>`;
  return `<div class="cb-player is-empty"><p class="cb-ptitle">국무회의 영상</p><p>${latest?`최근 회의: 제${esc(latest.round||'')}회 (${esc(md(latest.date))}) · `:''}다음 생중계는 보통 화요일 오전이며, 그 시간에는 이 자리에서 바로 재생됩니다.</p><p class="cb-pbtns"><a href="${esc(KTV_STREAMS_URL)}" target="_blank" rel="noopener noreferrer">KTV 생중계</a><a href="${esc(KTV_CABINET_PAGE)}" target="_blank" rel="noopener noreferrer">KTV 국무회의 다시보기</a></p></div>`;
}
function videoOptions(videos,current){
  return (videos||[]).map(v=>`<option value="${esc(v.id)}"${current&&v.id===current.id?' selected':''}>${esc((v.published||'').slice(0,10))} · ${esc(v.title.slice(0,60))}</option>`).join('');
}
function videoGrid(videos){
  if(!(videos||[]).length)return `<p class="cb-empty">아직 모은 영상이 없습니다. <a href="${esc(KTV_SEARCH_URL)}" target="_blank" rel="noopener noreferrer">KTV 국민방송에서 보기</a></p>`;
  return `<ul class="cb-vgrid">${videos.map(v=>`<li><button type="button" class="cb-vcard" data-video="${esc(v.id)}"><img src="${esc(v.thumb)}" alt="" loading="lazy" width="480" height="360"><span>${v.live?'<b class="cb-live">LIVE</b> ':''}${esc(v.title)}</span><time>${esc((v.published||'').slice(0,10))}</time></button></li>`).join('')}</ul>`;
}

function pageHtml(list){
  const rs=rounds(list.items);
  const latest=rs[0];
  const pick=pickPlayer(list.videos);
  const video=pick.kind==='video'?pick.video:null;
  const years=[...new Set(rs.map(x=>x.year).filter(Boolean))].sort((a,b)=>b-a);
  const status=list.ok?(list.stale?'원출처 응답 지연 · 마지막 확인본':'정책브리핑·KTV 원출처 기준'):'원출처를 지금 읽지 못했습니다';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>에코디 국무회의 실시간·다시보기</title>
<meta name="description" content="국무회의 생중계·다시보기 영상과 회차별 결과(심의·의결 안건, 부처보고)를 정책브리핑·KTV 원출처 기준으로 한 화면에서 봅니다.">
<link rel="canonical" href="https://ekodi.kr/cabinet"><link rel="stylesheet" href="${PREFIX}/app.css">
</head><body>
<main class="cb-wrap" id="cabinetLive" data-cabinet-live>
<header class="cb-head">
<h1>에코디 국무회의 <span>실시간·다시보기</span></h1>
<p class="cb-status" aria-live="polite"><span class="cb-dot${list.ok&&!list.stale?' is-live':''}" id="cbDot"></span><span id="cbStatus">${esc(status)}</span><span class="cb-sep">·</span><span id="cbChecked">${esc(list.fetchedAt?new Date(list.fetchedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'확인필요')}</span><span class="cb-sep">·</span>최신 결과 <a id="cbLatest" href="${esc(latest?.url||CABINET_SOURCE_LIST)}" target="_blank" rel="noopener noreferrer">${latest?`제${esc(latest.round||'')}회 (${esc(md(latest.date))})`:'확인필요'}</a></p>
</header>
<div class="cb-layout">
<section class="cb-top" aria-label="최신 국무회의 영상">
${playerHtml(pick,latest)}
<label class="cb-vpick" id="cbVPick"${(list.videos||[]).length?'':' hidden'}><span>다른 영상</span><select id="cbVideoSelect"${(list.videos||[]).length>1?'':' disabled'}>${videoOptions(list.videos,video)||'<option>영상 없음</option>'}</select></label>
</section>
<div class="cb-side">
<nav class="cb-tabs" role="tablist" aria-label="보기 전환">
<button type="button" role="tab" id="tab-results" aria-controls="panel-results" aria-selected="true" class="is-on">회차별 결과 <b id="cbCount">${rs.length}</b></button>
<button type="button" role="tab" id="tab-videos" aria-controls="panel-videos" aria-selected="false">영상 다시보기 <b id="cbVCount">${(list.videos||[]).length}</b></button>
<button type="button" role="tab" id="tab-archive" aria-controls="panel-archive" aria-selected="false">이전 기록</button>
</nav>
<section class="cb-panel" id="panel-results" role="tabpanel" aria-labelledby="tab-results">
<form class="cb-tools" id="cbTools" role="search">
<select id="cbYear" aria-label="연도"><option value="">전체 연도</option>${years.map(y=>`<option value="${y}">${y}년</option>`).join('')}</select>
<input id="cbQuery" type="search" placeholder="회차·날짜·제목 찾기" autocomplete="off" aria-label="찾기">
<button type="button" id="cbRefresh">새로고침</button>
</form>
<div id="cbList">${listHtml(list.items)}</div>
</section>
<section class="cb-panel" id="panel-videos" role="tabpanel" aria-labelledby="tab-videos" hidden>
<div id="cbVideos">${videoGrid(list.videos)}</div>
<p class="cb-note">영상: KTV 국민방송 유튜브(공공누리 제1유형). 생중계는 보통 화요일 오전에 열리며 일정은 바뀔 수 있습니다.</p>
</section>
<section class="cb-panel" id="panel-archive" role="tabpanel" aria-labelledby="tab-archive" hidden>
<ul class="cb-links">
<li><a href="${esc(CABINET_SOURCE_LIST)}" target="_blank" rel="noopener noreferrer">정책브리핑 국무회의 브리핑 전체 목록</a><span>회차별 결과 원출처</span></li>
<li><a href="${esc(KTV_CABINET_PAGE)}" target="_blank" rel="noopener noreferrer">KTV 국민방송 국무회의 다시보기</a><span>회차별 전체 영상</span></li>
<li><a href="${esc(KTV_STREAMS_URL)}" target="_blank" rel="noopener noreferrer">KTV 국민방송 유튜브 생중계</a><span>생중계 원출처</span></li>
<li><a href="${esc(CABINET_ARCHIVE_URL)}" target="_blank" rel="noopener noreferrer">국가기록원 국무회의관계기록물</a><span>1949년 이후 국무회의록·안건철</span></li>
</ul>
<p class="cb-note">요약·안건명은 원문에서 자동 추출한 것으로 정확한 내용은 원문을 확인하세요. 추출하지 못한 항목은 ‘확인필요’로 표시합니다.</p>
</section>
</div>
</div>
</main>
<script src="${PREFIX}/app.js" defer></script></body></html>`;
}

export const CABINET_CSS=`.cb-wrap{max-width:1080px;margin:0 auto;padding:18px 16px 48px;font-family:"Pretendard","Noto Sans KR",system-ui,sans-serif;color:#1d232b;line-height:1.5}
.cb-head h1{margin:0 0 .3rem;font-size:clamp(1.35rem,3.2vw,1.9rem);letter-spacing:-.02em}
.cb-head h1 span{color:#1d5c45}
.cb-status{margin:0 0 .8rem;font-size:.86rem;color:#5b6573;display:flex;flex-wrap:wrap;gap:.3rem;align-items:center}
.cb-status a{color:#1d5c45;font-weight:700}
.cb-sep{color:#b7bec7}
.cb-dot{width:.55rem;height:.55rem;border-radius:50%;background:#c0841a;display:inline-block}
.cb-dot.is-live{background:#1f9d55;animation:cbPulse 2s infinite}
@keyframes cbPulse{0%{box-shadow:0 0 0 0 rgba(31,157,85,.45)}70%{box-shadow:0 0 0 .45rem rgba(31,157,85,0)}100%{box-shadow:0 0 0 0 rgba(31,157,85,0)}}
.cb-top{margin-bottom:.9rem;min-width:0}
.cb-side{min-width:0}
@media (min-width:960px){.cb-layout{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:1.2rem;align-items:start}.cb-top{position:sticky;top:84px;margin:0}.cb-panel{max-height:calc(100vh - 230px);min-height:420px;overflow:auto;padding-right:.2rem}.cb-vgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.cb-player{background:#0f1720;border-radius:14px;overflow:hidden}
.cb-frame{position:relative;aspect-ratio:16/9;background:#000}
.cb-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.cb-vtitle{margin:0;padding:.55rem .8rem;color:#e8edf2;font-size:.92rem;display:flex;gap:.4rem;align-items:baseline;flex-wrap:wrap}
.cb-vtitle time{color:#9aa7b4;font-size:.8rem}
.cb-player.is-empty{padding:1.3rem 1.2rem;color:#e8edf2;aspect-ratio:16/9;display:flex;flex-direction:column;justify-content:center;gap:.3rem}
.cb-player.is-empty p{margin:0}
.cb-ptitle{font-weight:700;font-size:1.1rem}
.cb-pbtns{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.6rem!important}
.cb-pbtns a{color:#0f1720;background:#9fe0bf;border-radius:9px;padding:.45rem .8rem;font-weight:700;text-decoration:none}
.cb-live{background:#d92d20;color:#fff;font-size:.72rem;padding:.05rem .4rem;border-radius:4px;letter-spacing:.04em}
.cb-vpick{display:flex;gap:.5rem;align-items:center;margin-top:.5rem;font-size:.85rem;color:#5b6573}
.cb-vpick select{flex:1;min-width:0}
.cb-vpick[hidden],.cb-panel[hidden],.cb-item[hidden],.cb-ygroup[hidden]{display:none}
.cb-tabs{display:flex;gap:.25rem;border-bottom:2px solid #e3e8ee;margin:0 0 .7rem;overflow-x:auto}
.cb-tabs button{border:0;background:none;padding:.6rem .8rem;font:inherit;font-weight:600;color:#5b6573;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px;white-space:nowrap}
.cb-tabs button b{font-weight:600;font-size:.78rem;background:#eef1f4;border-radius:999px;padding:0 .4rem;margin-left:.15rem}
.cb-tabs button.is-on{color:#1d5c45;border-bottom-color:#1d5c45}
.cb-tools{display:grid;grid-template-columns:auto 1fr auto;gap:.45rem;margin:0 0 .4rem;position:sticky;top:0;background:#fff;padding:.2rem 0;z-index:1}
.cb-tools select,.cb-tools input,.cb-vpick select{padding:.5rem .6rem;border:1px solid #cfd6de;border-radius:9px;font:inherit;background:#fff;min-width:0}
.cb-tools button,.cb-more{border:1px solid #1d5c45;background:#fff;color:#1d5c45;border-radius:9px;padding:.45rem .75rem;font:inherit;cursor:pointer;text-decoration:none;white-space:nowrap}
.cb-tools button:hover,.cb-more:hover{background:#1d5c45;color:#fff}
.cb-list{list-style:none;margin:0;padding:0}
.cb-item{border-bottom:1px solid #eef1f4}
.cb-ygroup{list-style:none;font-size:.8rem;font-weight:700;color:#1d5c45;padding:.55rem .1rem .2rem;border-bottom:1px solid #dfe5eb}
.cb-item.is-new{background:#fffbe8}
.cb-row{display:grid;grid-template-columns:3.4rem 4.4rem minmax(0,1fr) auto;gap:.5rem;align-items:center;padding:.42rem .1rem}
.cb-date{color:#6b7280;font-variant-numeric:tabular-nums;font-size:.9rem}
.cb-round{font-weight:700;font-size:.92rem;white-space:nowrap}
.cb-tag{font-size:.7rem;background:#fde8e8;color:#a42828;padding:0 .3rem;border-radius:5px;margin-left:.2rem;font-weight:600}
.cb-title{color:#1d232b;text-decoration:none;font-size:.95rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cb-title:hover{text-decoration:underline}
.cb-more{padding:.25rem .55rem;font-size:.82rem}
.cb-more.is-link{border-color:#cfd6de;color:#5b6573}
.cb-detail{margin:.1rem 0 .5rem;padding:.7rem .9rem;background:#f7f9fb;border-radius:10px;font-size:.93rem}
.cb-detail h3{font-size:.92rem;margin:.5rem 0 .25rem}
.cb-detail ul{margin:.2rem 0;padding-left:1.2rem}
.cb-counts{display:flex;flex-wrap:wrap;gap:.35rem;margin:.35rem 0}
.cb-counts span{background:#fff;border:1px solid #dfe5eb;border-radius:999px;padding:.05rem .55rem;font-size:.82rem}
.cb-vgrid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:.7rem}
.cb-vcard{display:flex;flex-direction:column;gap:.3rem;width:100%;border:0;background:none;padding:0;text-align:left;font:inherit;cursor:pointer;color:#1d232b}
.cb-vcard img{width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:10px;background:#e3e8ee}
.cb-vcard span{font-size:.9rem;line-height:1.35}
.cb-vcard time{font-size:.8rem;color:#6b7280}
.cb-links{list-style:none;padding:0;margin:0}
.cb-links li{padding:.6rem 0;border-bottom:1px solid #eef1f4;display:flex;flex-direction:column}
.cb-links a{color:#1d5c45;font-weight:700}
.cb-links span{font-size:.85rem;color:#6b7280}
.cb-note,.cb-empty{color:#6b7280;font-size:.85rem}
@media (max-width:640px){.cb-wrap{padding:12px 12px 40px}.cb-row{grid-template-columns:2.9rem auto minmax(0,1fr) auto;gap:.4rem}.cb-round{font-size:.88rem}.cb-title{font-size:.88rem;color:#4b5563}.cb-tools{grid-template-columns:7.2rem 1fr}.cb-tools button{grid-column:1/-1}}`;

export const CABINET_JS=`(()=>{'use strict';
const $=id=>document.getElementById(id);
const POLL_MS=60000;
let known=new Set([...document.querySelectorAll('.cb-item')].map(li=>li.dataset.id));
let items=[],videos=[],fails=0;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st=t=>String(t||'').replace(/^제\\s*\\d{1,3}\\s*회\\s*/,'').replace(/^임시\\s*/,'')||t;
const md=d=>{const m=/^\\d{4}-(\\d{2})-(\\d{2})$/.exec(d||'');return m?Number(m[1])+'.'+Number(m[2]):'날짜 확인필요'};
function fmt(iso){try{return new Date(iso).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}catch{return '확인필요'}}
function row(it,fresh){
  const act=it.detail===false?'<a class="cb-more is-link" href="'+esc(it.url)+'" target="_blank" rel="noopener noreferrer">원문</a>':'<button type="button" class="cb-more" data-cabinet-detail="'+esc(it.id)+'" aria-expanded="false">요약</button>';
  return '<li class="cb-item'+(fresh.has(it.id)?' is-new':'')+'" data-id="'+esc(it.id)+'" data-year="'+esc(it.year||'')+'"><div class="cb-row"><span class="cb-date">'+esc(md(it.date))+'</span><span class="cb-round">'+(it.round?'제'+esc(it.round)+'회':'–')+(it.extraordinary?'<b class="cb-tag">임시</b>':'')+(fresh.has(it.id)?'<b class="cb-tag">NEW</b>':'')+'</span><a class="cb-title" href="'+esc(it.url)+'" target="_blank" rel="noopener noreferrer" title="'+esc(it.title)+'">'+esc(st(it.title))+'</a>'+act+'</div><div class="cb-detail" hidden></div></li>';
}
function filtered(list){
  const q=($('cbQuery').value||'').trim().toLowerCase(),y=$('cbYear').value;
  return list.filter(x=>x.kind!=='sign').filter(x=>!y||String(x.year)===y).filter(x=>!q||(x.title+' '+x.date+' '+md(x.date)+' '+(x.round?'제'+x.round+'회':'')+(x.extraordinary?' 임시':'')).toLowerCase().includes(q));
}
function render(fresh){
  if(!items.length){filterDom();return}
  const rows=filtered(items);
  let yr=null;
  $('cbList').innerHTML=rows.length?'<ol class="cb-list">'+rows.map(x=>{const h=x.year!==yr?'<li class="cb-ygroup" data-year="'+esc(x.year||'')+'">'+esc(x.year||'날짜 미상')+'년</li>':'';yr=x.year;return h+row(x,fresh||new Set())}).join('')+'</ol>':'<p class="cb-empty">조건에 맞는 회차가 없습니다.</p>';
}
function filterDom(){const q=($('cbQuery').value||'').trim().toLowerCase(),y=$('cbYear').value;document.querySelectorAll('.cb-item').forEach(li=>{li.hidden=(!!y&&li.dataset.year!==y)||(!!q&&!li.textContent.toLowerCase().includes(q))});document.querySelectorAll('.cb-ygroup').forEach(g=>{g.hidden=!!y&&g.dataset.year!==y})}
function play(id){
  const v=videos.find(x=>x.id===id)||{id,title:'',published:''};
  const f=$('cbFrame');
  if(f)f.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id)+'?rel=0&playsinline=1&autoplay=1';
  const t=$('cbVTitle');if(t&&v.title)t.innerHTML=(v.live?'<b class="cb-live">LIVE</b>':'')+'<span>'+esc(v.title)+'</span> <time>'+esc((v.published||'').slice(0,10))+'</time>';
  const s=$('cbVideoSelect');if(s)s.value=id;
  document.querySelector('.cb-top').scrollIntoView({behavior:'smooth',block:'start'});
}
function renderVideos(){
  $('cbVCount').textContent=String(videos.length);
  if(!videos.length)return;
  const pk=$('cbVPick');if(pk)pk.hidden=false;
  const s=$('cbVideoSelect');const cur=s.value;
  s.innerHTML=videos.map(v=>'<option value="'+esc(v.id)+'">'+esc((v.published||'').slice(0,10))+' · '+esc(v.title.slice(0,60))+'</option>').join('');
  s.disabled=videos.length<2;if(cur&&videos.some(v=>v.id===cur))s.value=cur;
  $('cbVideos').innerHTML='<ul class="cb-vgrid">'+videos.map(v=>'<li><button type="button" class="cb-vcard" data-video="'+esc(v.id)+'"><img src="'+esc(v.thumb)+'" alt="" loading="lazy" width="480" height="360"><span>'+(v.live?'<b class="cb-live">LIVE</b> ':'')+esc(v.title)+'</span><time>'+esc((v.published||'').slice(0,10))+'</time></button></li>').join('')+'</ul>';
  if(!$('cbFrame')){const box=document.querySelector('.cb-player');if(box){box.classList.remove('is-empty');box.innerHTML='<div class="cb-frame"><iframe id="cbFrame" src="https://www.youtube-nocookie.com/embed/'+encodeURIComponent(videos[0].id)+'?rel=0&playsinline=1" title="'+esc(videos[0].title)+'" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div><p class="cb-vtitle" id="cbVTitle"><span>'+esc(videos[0].title)+'</span></p>'}}
}
function status(data){
  const live=data.ok&&!data.stale;
  $('cbDot').classList.toggle('is-live',live);
  $('cbStatus').textContent=data.ok?(data.stale?'원출처 응답 지연 · 마지막 확인본':'정책브리핑·KTV 원출처 기준'):'원출처를 지금 읽지 못했습니다';
  $('cbChecked').textContent=data.fetchedAt?fmt(data.fetchedAt):'확인필요';
  const rs=(data.items||[]).filter(x=>x.kind!=='sign');
  $('cbCount').textContent=String(rs.length);
  const l=$('cbLatest');if(l&&rs[0]){l.textContent='제'+(rs[0].round||'')+'회 ('+md(rs[0].date)+')';l.href=rs[0].url}
}
async function poll(manual){
  try{
    const r=await fetch('/cabinet/api/list'+(manual?'?refresh=1':''),{cache:'no-store',credentials:'omit'});
    const data=await r.json();fails=0;status(data);
    if(data.videos&&data.videos.length){const changed=JSON.stringify(data.videos.map(v=>v.id))!==JSON.stringify(videos.map(v=>v.id));videos=data.videos;if(changed)renderVideos()}
    if(!data.items||!data.items.length)return;
    const fresh=new Set(data.items.filter(x=>known.size&&!known.has(x.id)&&x.kind!=='sign').map(x=>x.id));
    items=data.items;known=new Set(items.map(x=>x.id));render(fresh);
    if(fresh.size)document.title='(새 회차) 에코디 국무회의 실시간·다시보기';
  }catch(e){fails++;if(fails>1){$('cbStatus').textContent='잠시 연결이 늦습니다 · 자동으로 다시 확인합니다';$('cbDot').classList.remove('is-live')}}
}
async function detail(btn){
  const li=btn.closest('.cb-item');const box=li.querySelector('.cb-detail');
  const open=box.hidden;box.hidden=!open;btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'닫기':'요약';if(!open||box.dataset.loaded)return;
  box.textContent='원문에서 요약을 읽는 중입니다…';
  try{
    const r=await fetch('/cabinet/api/item?id='+encodeURIComponent(btn.dataset.cabinetDetail),{credentials:'omit'});const d=await r.json();
    if(!d.ok)throw new Error(d.error||'fail');
    const counts=Object.entries(d.counts||{}).map(([k,v])=>'<span>'+esc(k)+' '+esc(v)+'건</span>').join('');
    box.innerHTML='<p>'+(d.summary?esc(d.summary):'요약: 확인필요 (원문을 확인하세요)')+'</p>'
      +(counts?'<div class="cb-counts">'+counts+'</div>':'')
      +((d.reports||[]).length?'<h3>부처보고</h3><ul>'+d.reports.map(x=>'<li>'+esc(x.title)+' ('+esc(x.ministry)+')</li>').join('')+'</ul>':'')
      +((d.agenda||[]).length?'<h3>주요 안건 ('+d.agenda.length+')</h3><ul>'+d.agenda.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')
      +'<p class="cb-note"><a href="'+esc(d.url)+'" target="_blank" rel="noopener noreferrer">정책브리핑 원문 보기</a></p>';
    box.dataset.loaded='1';
  }catch(e){box.innerHTML='요약을 지금 읽지 못했습니다(확인필요). <a href="https://www.korea.kr/briefing/stateCouncilView.do?newsId='+esc(btn.dataset.cabinetDetail)+'" target="_blank" rel="noopener noreferrer">원문 보기</a>'}
}
function tab(id){document.querySelectorAll('.cb-tabs [role=tab]').forEach(b=>{const on=b.id===id;b.classList.toggle('is-on',on);b.setAttribute('aria-selected',String(on));const p=$(b.getAttribute('aria-controls'));if(p)p.hidden=!on})}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-cabinet-detail]');if(b){e.preventDefault();detail(b);return}
  const v=e.target.closest('[data-video]');if(v){e.preventDefault();play(v.dataset.video);return}
  const t=e.target.closest('.cb-tabs [role=tab]');if(t){tab(t.id)}
});
$('cbVideoSelect').addEventListener('change',e=>{if(e.target.value)play(e.target.value)});
$('cbTools').addEventListener('submit',e=>e.preventDefault());
$('cbQuery').addEventListener('input',()=>render());
$('cbYear').addEventListener('change',()=>render());
$('cbRefresh').addEventListener('click',()=>poll(true));
poll(false);
setInterval(()=>{if(document.visibilityState==='visible')poll(false)},POLL_MS);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')poll(false)});
})();`;

export async function routeCabinetCouncil(request,env,ctx,{fetcher}={}){
  const url=new URL(request.url);
  if(!isCabinetCouncilPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
  const head=request.method==='HEAD';
  const path=url.pathname.replace(/\/+$/,'')||PREFIX;
  if(path===PREFIX+'/app.js')return new Response(head?null:CABINET_JS,{headers:headers('text/javascript; charset=utf-8',{'cache-control':'public, max-age=300'})});
  if(path===PREFIX+'/app.css')return new Response(head?null:CABINET_CSS,{headers:headers('text/css; charset=utf-8',{'cache-control':'public, max-age=300'})});
  if(path===PREFIX+'/api/list'){
    const list=await loadCabinetList({ctx,fetcher,force:url.searchParams.get('refresh')==='1'});
    return json(list,list.ok?200:503,head);
  }
  if(path===PREFIX+'/api/status'){
    const list=await loadCabinetList({ctx,fetcher});
    const rs=rounds(list.items);
    return json({ok:!!list.ok,fetchedAt:list.fetchedAt||null,cache:list.cache||null,stale:!!list.stale,rounds:rs.length,latest:rs[0]?{round:rs[0].round,date:rs[0].date}:null,videoSource:list.videoSource||null,videos:(list.videos||[]).length,latestVideo:(list.videos||[])[0]?{title:list.videos[0].title,published:list.videos[0].published}:null,player:pickPlayer(list.videos).kind},200,head);
  }
  if(path===PREFIX+'/api/item'){
    const id=String(url.searchParams.get('id')||'');
    if(!/^\d{6,12}$/.test(id))return json({ok:false,error:'invalid_id'},400,head);
    try{return json(await loadCabinetItem(id,{ctx,fetcher}),200,head)}
    catch(e){return json({ok:false,error:String(e?.message||'source_unreachable'),url:`${SOURCE_ORIGIN}/briefing/stateCouncilView.do?newsId=${id}`},502,head)}
  }
  if(path!==PREFIX)return Response.redirect(new URL(PREFIX,url).toString(),302);
  const list=await loadCabinetList({ctx,fetcher});
  return new Response(head?null:pageHtml(list),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP,'cache-control':'no-store'})});
}
