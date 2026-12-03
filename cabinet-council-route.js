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

let lastGoodList=null;          // 같은 isolate 안의 마지막 정상본(원출처 장애 시 대체)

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
    if(/수어/.test(before))continue;
    const key=`${Number(t[1])}${t[2]?'t':''}`;
    if(known.has(key))continue;
    const near=flat.slice(t.index,t.index+t[0].length+160);
    const d=/(20\d{2})[.\-](\d{2})[.\-](\d{2})/.exec(near);
    if(!d)continue;
    known.add(key);
    const date=`${d[1]}-${d[2]}-${d[3]}`;
    out.push({id:`r${key}`,title:oneLine(t[0]),date,year:Number(d[1]),round:Number(t[1]),extraordinary:!!t[2],kind:'briefing',detail:false,url:CABINET_SOURCE_LIST});
  }
  const realRounds=new Set(out.filter(x=>x.detail&&x.kind!=='sign'&&x.round).map(x=>`${x.round}${x.extraordinary?'t':''}`));
  return out.filter(x=>x.detail||!realRounds.has(`${x.round}${x.extraordinary?'t':''}`));
}

export function sortCabinetItems(items){
  return [...items].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.round||0)-(a.round||0)||(a.kind==='sign')-(b.kind==='sign')||String(b.id).localeCompare(String(a.id)));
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
const LIST_KEY='https://ekodi.kr/__cache/cabinet/list/v5';
const LIST_STALE_KEY='https://ekodi.kr/__cache/cabinet/list-stale/v5';
const LEGACY_STALE_KEYS=['https://ekodi.kr/__cache/cabinet/list-stale/v4','https://ekodi.kr/__cache/cabinet/list-stale/v3','https://ekodi.kr/__cache/cabinet/list-stale/v2','https://ekodi.kr/__cache/cabinet/list-stale/v1'];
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

export async function loadCabinetList({ctx,fetcher=fetchText,force=false}={}){
  // '지금 확인'도 30초 안에 다시 누르면 캐시본을 준다(원출처 과호출 방지).
  const hit=await cacheGet(LIST_KEY);
  if(hit?.items?.length&&(!force||Date.now()-Date.parse(hit.fetchedAt||0)<30000))return {...hit,cache:'hit'};
  // 원출처 과부하·차단을 피하려고 1쪽을 먼저(실패 시 1회 재시도) 읽고, 나머지는 2개씩 나눠 읽는다.
  const readPage=async n=>{try{return {status:'fulfilled',value:await fetcher(`${CABINET_SOURCE_LIST}?pageIndex=${n}`)}}catch(e){return {status:'rejected',reason:e}}};
  const pages=[];
  let first=await readPage(1);
  if(first.status==='rejected'){await new Promise(r=>setTimeout(r,400));first=await readPage(1)}
  pages.push(first);
  if(first.status==='fulfilled'){
    for(let n=2;n<=LIST_PAGES;n+=2){
      const batch=await Promise.all([readPage(n),...(n+1<=LIST_PAGES?[readPage(n+1)]:[])]);
      pages.push(...batch);
      if(batch.every(p=>p.status==='fulfilled'&&!parseCabinetList(p.value).some(x=>x.detail!==false)))break; // 빈 쪽이면 끝
    }
  }
  const merged=new Map();let okPages=0;
  for(const p of pages){if(p.status!=='fulfilled')continue;const items=parseCabinetList(p.value);if(items.length)okPages++;for(const it of items)if(!merged.has(it.id))merged.set(it.id,it)}
  if(merged.size&&pages[0].status==='fulfilled'){
    try{for(const it of await discoverNewerRounds([...merged.values()],{fetcher}))merged.set(it.id,it)}catch{}
  }
  const realRounds=new Set([...merged.values()].filter(x=>x.detail!==false&&x.kind!=='sign'&&x.round).map(x=>`${x.round}${x.extraordinary?'t':''}`));
  for(const [k,x] of merged)if(x.detail===false&&realRounds.has(`${x.round}${x.extraordinary?'t':''}`))merged.delete(k);
  if(merged.size&&pages[0].status==='fulfilled'){
    const body={ok:true,source:CABINET_SOURCE_LIST,fetchedAt:new Date().toISOString(),pagesRead:okPages,items:sortCabinetItems([...merged.values()])};
    lastGoodList=body;
    await cachePut(LIST_KEY,body,LIST_TTL,ctx);
    await cachePut(LIST_STALE_KEY,body,7*24*3600,ctx);
    return {...body,cache:'miss'};
  }
  let stale=lastGoodList||await cacheGet(LIST_STALE_KEY);
  for(const key of LEGACY_STALE_KEYS){if(stale?.items?.length)break;stale=await cacheGet(key)}
  const reason=pages[0].status==='rejected'?String(pages[0].reason?.message||pages[0].reason||'source_unreachable'):'source_parse_empty';
  if(stale?.items?.length)return {...stale,ok:true,stale:true,staleReason:reason,cache:'stale'};
  return {ok:false,error:reason,source:CABINET_SOURCE_LIST,items:[]};
}

export async function loadCabinetItem(id,{ctx,fetcher=fetchText}={}){
  const hit=await cacheGet(itemKey(id));if(hit?.id)return {...hit,cache:'hit'};
  const url=`${SOURCE_ORIGIN}/briefing/stateCouncilView.do?newsId=${id}`;
  const parsed=parseCabinetItem(await fetcher(url));
  const body={ok:true,id,url,fetchedAt:new Date().toISOString(),...parsed};
  if(parsed.summary||parsed.agenda.length)await cachePut(itemKey(id),body,ITEM_TTL,ctx);
  return {...body,cache:'miss'};
}

const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
function headers(type,extra={}){
  return {'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':CABINET_ROUTE,'cache-control':'no-store',...extra};
}
const json=(body,status=200,head=false)=>new Response(head?null:JSON.stringify(body),{status,headers:headers('application/json; charset=utf-8',{'cache-control':'public, max-age=30'})});

const KIND_LABEL={briefing:'결과 브리핑',sign:'수어 영상',other:'자료'};
function listRows(items){
  if(!items.length)return '<p class="cb-empty" id="cbEmpty">정책브리핑에서 목록을 불러오는 중입니다. 잠시 후 새로고침하세요.</p>';
  let year=null;const parts=[];
  for(const it of items.filter(x=>x.kind!=='sign')){
    if(it.year!==year){if(year!==null)parts.push('</ol>');year=it.year;parts.push(`<h2 class="cb-year">${esc(year||'날짜 미상')}년</h2><ol class="cb-list">`)}
    parts.push(`<li class="cb-item" data-id="${esc(it.id)}"><div class="cb-row"><span class="cb-date">${esc(it.date)}</span><span class="cb-round">${it.round?`제${esc(it.round)}회`:''}${it.extraordinary?' <b class="cb-tag">임시</b>':''}</span><a class="cb-title" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a>${it.detail===false?'<span class="cb-more is-pending">원출처에서 확인</span>':`<button type="button" class="cb-more" data-cabinet-detail="${esc(it.id)}" aria-expanded="false">요약·안건</button>`}</div><div class="cb-detail" hidden></div></li>`);
  }
  if(year!==null)parts.push('</ol>');
  return parts.join('');
}

function pageHtml(list){
  const latest=(list.items||[]).find(x=>x.kind!=='sign');
  const count=(list.items||[]).filter(x=>x.kind!=='sign').length;
  const status=list.ok?(list.stale?'원출처 응답 지연 — 마지막 확인본을 보여 드립니다':'정책브리핑 원출처 기준'):'원출처를 지금 읽지 못했습니다';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>국무회의 이력·실시간 | 에코디</title>
<meta name="description" content="대한민국 국무회의 회차별 결과 브리핑, 심의·의결 안건, 부처보고를 정책브리핑 원출처 기준으로 실시간 모아 봅니다.">
<link rel="canonical" href="https://ekodi.kr/cabinet"><link rel="stylesheet" href="${PREFIX}/app.css">
</head><body>
<main class="cb-wrap" id="cabinetLive" data-cabinet-live>
<header class="cb-head">
<p class="cb-eyebrow">에코디 공공정보 · 국무회의</p>
<h1>국무회의 이력·실시간 보기</h1>
<p class="cb-lede">정책브리핑에 올라온 국무회의 결과를 회차별로 모으고, 새 회차가 올라오면 이 화면에 바로 나타납니다.</p>
<div class="cb-status" aria-live="polite"><span class="cb-dot${list.ok&&!list.stale?' is-live':''}" id="cbDot"></span><span id="cbStatus">${esc(status)}</span> · <span id="cbChecked">${esc(list.fetchedAt?new Date(list.fetchedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'확인필요')}</span> · 현 정부 <b id="cbCount">${count}</b>회차</div>
${latest?`<p class="cb-latest">최신: <a href="${esc(latest.url)}" target="_blank" rel="noopener noreferrer" id="cbLatest">${esc(latest.title)} (${esc(latest.date)})</a></p>`:''}
</header>
<form class="cb-tools" id="cbTools" role="search"><label class="cb-search"><span>찾기</span><input id="cbQuery" type="search" placeholder="회차, 날짜, 제목 (예: 임시, 2026-11)" autocomplete="off"></label>
<button type="button" id="cbRefresh">지금 확인</button></form>
<section id="cbList" aria-label="국무회의 회차 목록">${listRows(list.items||[])}</section>
<section class="cb-archive"><h2>더 이전 기록</h2><ul>
<li><a href="${esc(CABINET_SOURCE_LIST)}" target="_blank" rel="noopener noreferrer">정책브리핑 국무회의 브리핑 전체 목록</a> — 이 화면의 원출처</li>
<li><a href="${esc(CABINET_ARCHIVE_URL)}" target="_blank" rel="noopener noreferrer">국가기록원 국무회의관계기록물(1949~)</a> — 정부수립 이후 국무회의록·안건철</li>
</ul>
<p class="cb-note">출처: 대한민국 정책브리핑(korea.kr) 「국무회의 브리핑」, 국가기록원. 요약과 안건명은 원문에서 자동 추출한 것으로 정확한 내용은 원문을 확인하세요. 추출하지 못한 항목은 ‘확인필요’로 표시됩니다.</p></section>
</main>
<script src="${PREFIX}/app.js" defer></script></body></html>`;
}

export const CABINET_CSS=`.cb-wrap{max-width:1080px;margin:0 auto;padding:28px 18px 56px;font-family:"Pretendard","Noto Sans KR",system-ui,sans-serif;color:#1d232b;line-height:1.55}
.cb-eyebrow{margin:0;color:#3b6e5a;font-weight:700;font-size:.9rem}
.cb-head h1{margin:.2rem 0 .4rem;font-size:clamp(1.5rem,3.6vw,2.1rem)}
.cb-lede{margin:0 0 .8rem;color:#4b5563}
.cb-status{font-size:.92rem;color:#4b5563;display:flex;flex-wrap:wrap;gap:.35rem;align-items:center}
.cb-dot{width:.6rem;height:.6rem;border-radius:50%;background:#c0841a;display:inline-block}
.cb-dot.is-live{background:#1f9d55;box-shadow:0 0 0 0 rgba(31,157,85,.5);animation:cbPulse 2s infinite}
@keyframes cbPulse{0%{box-shadow:0 0 0 0 rgba(31,157,85,.45)}70%{box-shadow:0 0 0 .5rem rgba(31,157,85,0)}100%{box-shadow:0 0 0 0 rgba(31,157,85,0)}}
.cb-latest{margin:.6rem 0 0;padding:.6rem .8rem;background:#eef6f2;border-radius:10px}
.cb-latest a{color:#1d5c45;font-weight:700}
.cb-tools{display:flex;gap:.6rem;align-items:end;margin:1.2rem 0 .4rem;flex-wrap:wrap}
.cb-search{display:flex;flex-direction:column;flex:1 1 260px;font-size:.85rem;color:#4b5563}
.cb-search input{margin-top:.25rem;padding:.6rem .7rem;border:1px solid #cfd6de;border-radius:10px;font:inherit;min-width:0}
.cb-tools button,.cb-more{border:1px solid #1d5c45;background:#fff;color:#1d5c45;border-radius:10px;padding:.55rem .9rem;font:inherit;cursor:pointer}
.cb-tools button:hover,.cb-more:hover{background:#1d5c45;color:#fff}
.cb-year{margin:1.4rem 0 .4rem;font-size:1.1rem;border-bottom:2px solid #e3e8ee;padding-bottom:.3rem}
.cb-list{list-style:none;margin:0;padding:0}
.cb-item{border-bottom:1px solid #eef1f4;padding:.55rem 0}
.cb-item.is-new{background:#fffbe8}
.cb-row{display:grid;grid-template-columns:7.2rem 5.4rem 1fr auto;gap:.6rem;align-items:center}
.cb-date{color:#6b7280;font-variant-numeric:tabular-nums}
.cb-round{font-weight:700}
.cb-tag{font-size:.75rem;background:#fde8e8;color:#a42828;padding:.05rem .35rem;border-radius:6px}
.cb-title{color:#1d232b;text-decoration:none;overflow-wrap:anywhere}
.cb-title:hover{text-decoration:underline}
.cb-more{padding:.35rem .6rem;font-size:.85rem}
.cb-more.is-pending,.cb-more.is-pending:hover{border-color:#cfd6de;color:#6b7280;cursor:default;background:#fff}
.cb-detail{margin:.5rem 0 .2rem;padding:.8rem 1rem;background:#f7f9fb;border-radius:10px;font-size:.95rem}
.cb-detail h3{font-size:.95rem;margin:.6rem 0 .3rem}
.cb-detail ul{margin:.2rem 0;padding-left:1.2rem}
.cb-counts{display:flex;flex-wrap:wrap;gap:.4rem;margin:.4rem 0}
.cb-counts span{background:#fff;border:1px solid #dfe5eb;border-radius:999px;padding:.1rem .6rem;font-size:.85rem}
.cb-archive{margin-top:2rem;padding-top:1rem;border-top:2px solid #e3e8ee}
.cb-archive h2{font-size:1.05rem}
.cb-note,.cb-empty{color:#6b7280;font-size:.88rem}
@media (max-width:640px){.cb-row{grid-template-columns:1fr auto;gap:.2rem .6rem}.cb-date{grid-column:1}.cb-round{grid-column:2;text-align:right}.cb-title{grid-column:1/-1}.cb-more{grid-column:1/-1;justify-self:start}}`;

export const CABINET_JS=`(()=>{'use strict';
const $=id=>document.getElementById(id);
const POLL_MS=60000;
let known=new Set([...document.querySelectorAll('.cb-item')].map(li=>li.dataset.id));
let items=[];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fmt(iso){try{return new Date(iso).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}catch{return '확인필요'}}
function render(list,fresh){
  const box=$('cbList');const q=($('cbQuery').value||'').trim().toLowerCase();
  const rows=list.filter(x=>x.kind!=='sign').filter(x=>!q||(x.title+' '+x.date+' '+(x.round?'제'+x.round+'회':'')+(x.extraordinary?' 임시':'')).toLowerCase().includes(q));
  if(!rows.length){box.innerHTML='<p class="cb-empty">조건에 맞는 회차가 없습니다.</p>';return}
  let year=null,html='';
  for(const it of rows){
    if(it.year!==year){if(year!==null)html+='</ol>';year=it.year;html+='<h2 class="cb-year">'+esc(year||'날짜 미상')+'년</h2><ol class="cb-list">'}
    html+='<li class="cb-item'+(fresh.has(it.id)?' is-new':'')+'" data-id="'+esc(it.id)+'"><div class="cb-row"><span class="cb-date">'+esc(it.date)+'</span><span class="cb-round">'+(it.round?'제'+esc(it.round)+'회':'')+(it.extraordinary?' <b class="cb-tag">임시</b>':'')+(fresh.has(it.id)?' <b class="cb-tag">NEW</b>':'')+'</span><a class="cb-title" href="'+esc(it.url)+'" target="_blank" rel="noopener noreferrer">'+esc(it.title)+'</a>'+(it.detail===false?'<span class="cb-more is-pending">원출처에서 확인</span>':'<button type="button" class="cb-more" data-cabinet-detail="'+esc(it.id)+'" aria-expanded="false">요약·안건</button>')+'</div><div class="cb-detail" hidden></div></li>';
  }
  box.innerHTML=html+'</ol>';
}
function status(data){
  const live=data.ok&&!data.stale;
  $('cbDot').classList.toggle('is-live',live);
  $('cbStatus').textContent=data.ok?(data.stale?'원출처 응답 지연 — 마지막 확인본':'정책브리핑 원출처 기준'):'원출처를 지금 읽지 못했습니다';
  $('cbChecked').textContent=data.fetchedAt?fmt(data.fetchedAt):'확인필요';
  $('cbCount').textContent=String((data.items||[]).filter(x=>x.kind!=='sign').length);
}
async function poll(manual){
  try{
    const r=await fetch('/cabinet/api/list'+(manual?'?refresh=1':''),{cache:'no-store',credentials:'omit'});
    const data=await r.json();status(data);
    if(!data.items||!data.items.length)return;
    const fresh=new Set(data.items.filter(x=>known.size&&!known.has(x.id)&&x.kind!=='sign').map(x=>x.id));
    items=data.items;known=new Set(items.map(x=>x.id));render(items,fresh);
    if(fresh.size){const first=items.find(x=>fresh.has(x.id));document.title='(새 회차) 국무회의 이력·실시간 | 에코디';const l=$('cbLatest');if(l&&first){l.textContent=first.title+' ('+first.date+')';l.href=first.url}}
  }catch(e){$('cbStatus').textContent='연결 확인 중… 잠시 후 다시 시도합니다';$('cbDot').classList.remove('is-live')}
}
async function detail(btn){
  const li=btn.closest('.cb-item');const box=li.querySelector('.cb-detail');
  const open=box.hidden;box.hidden=!open;btn.setAttribute('aria-expanded',String(open));if(!open||box.dataset.loaded)return;
  box.textContent='원문에서 요약을 읽는 중입니다…';
  try{
    const r=await fetch('/cabinet/api/item?id='+encodeURIComponent(btn.dataset.cabinetDetail),{credentials:'omit'});const d=await r.json();
    if(!d.ok)throw new Error(d.error||'fail');
    const counts=Object.entries(d.counts||{}).map(([k,v])=>'<span>'+esc(k)+' '+esc(v)+'건</span>').join('');
    box.innerHTML='<p>'+(d.summary?esc(d.summary):'요약: 확인필요 (원문을 확인하세요)')+'</p>'
      +(counts?'<div class="cb-counts">'+counts+'</div>':'')
      +((d.reports||[]).length?'<h3>부처보고</h3><ul>'+d.reports.map(x=>'<li>'+esc(x.title)+' ('+esc(x.ministry)+')</li>').join('')+'</ul>':'')
      +((d.agenda||[]).length?'<h3>주요 안건 ('+d.agenda.length+')</h3><ul>'+d.agenda.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')
      +'<p class="cb-note"><a href="'+esc(d.url)+'" target="_blank" rel="noopener noreferrer">정책브리핑 원문 보기</a> · 자동 추출 '+esc(fmt(d.fetchedAt))+'</p>';
    box.dataset.loaded='1';
  }catch(e){box.innerHTML='요약을 지금 읽지 못했습니다(확인필요). <a href="https://www.korea.kr/briefing/stateCouncilView.do?newsId='+esc(btn.dataset.cabinetDetail)+'" target="_blank" rel="noopener noreferrer">원문 보기</a>'}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-cabinet-detail]');if(b){e.preventDefault();detail(b)}});
$('cbTools').addEventListener('submit',e=>{e.preventDefault()});
$('cbQuery').addEventListener('input',()=>{if(items.length)render(items,new Set());else{const q=$('cbQuery').value.trim().toLowerCase();document.querySelectorAll('.cb-item').forEach(li=>{li.hidden=!!q&&!li.textContent.toLowerCase().includes(q)})}});
$('cbRefresh').addEventListener('click',()=>poll(true));
poll(false);
setInterval(()=>{if(document.visibilityState==='visible')poll(false)},POLL_MS);
if(!document.querySelector('.cb-item'))setTimeout(()=>poll(false),8000);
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
