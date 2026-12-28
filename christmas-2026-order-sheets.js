// 2026 Christmas order-of-service sheets. Source of truth = the owner's Google Docs "원본"
// (joseph@ekodi.kr Drive). The page reads each original (published read-only export) so an edit
// to the original appears on the web; built-in copies below are the fail-closed fallback.
// Worship = 에코디교회, celebration meal = 에코디선교회 (owner decision 2026-12-11).
import {renderOrderWord} from './christmas-2026-order-word.js';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const LIVE_VIEWER_SRC='/live/church/?mode=viewer&embed=church-online';
// One button, one screen: video + worship guide + interpretation + participation (owner 2026-12-23).
export const LIVE_FULL_SRC=LIVE_VIEWER_SRC+'&view=full';
// 2026-12-24 소유자 승인: 최신 순서로 만든 새 원본(joseph@ekodi.kr 드라이브, 링크 보기 공개). 여기서 고치면 약 1분 뒤 웹에 반영된다.
export const ORDER_DOCS=Object.freeze({'order-worship':'19V86ruzY2Er5TzX2eUJIta5yiIYt8RRNjWAnCI6e8kU','order-meal':'15T82drkYh3j4Sqz-a2ejDagCiDcljTN-OFLNHc_UhRg'});
export const ORDER_SHEETS=Object.freeze([
 Object.freeze({id:'order-worship',org:'에코디교회 · 목포 언약교회 연합',title:'2026 성탄축하예배',sub:'Christmas Worship · 2026. 12. 25. (금) 오전 11:00',
  info:[['일시','2026년 12월 25일(금) 오전 11시'],['장소','에코디교회 (전남광주통합특별시 무안군 청계면 백련동1길 17-4)']], // 2026-12-23 소유자 지시: 인도·주관 줄 삭제
  head:['순서','내용','담당'],rows:[
   ['촛불 점화','어둠 속에 오신 빛을 기다리며 성탄 초를 밝힙니다','인도자'],['예배로의 부름','이사야 9:2, 6','인도자'],
   ['기쁨의 찬송','새찬송가 115장 「기쁘다 구주 오셨네」','다같이'],['성탄의 고백','함께 드리는 성탄의 고백 (아래 교독)','다같이'],
   // 2026-12-22 소유자 지시: 신앙고백·특별찬양·감사의 예물 삭제, 대표기도·성경봉독 담당 확정.
   ['대표기도','','언약교회 배인석 집사'],['성경봉독','누가복음 2:8–14','정성 자매'],
   ['성탄 찬양','새찬송가 122장 「참 반가운 성도여」','다같이'],['말씀','「우리에게 오신 예수님」','정찬균 목사'],
   ['기쁨의 응답','새찬송가 109장 「고요한 밤 거룩한 밤」','다같이'],
   ['파송의 고백','“이 기쁜 소식을 이웃과 함께 나누겠습니다.”','다같이'],['성탄 인사 · 광고','오후 축하모임 · 기념식사 안내','인도자'],
   ['송영 · 축도','','언약교회 정상록 목사']],
  // 2026-12-24 소유자 지시: 교독은 「인도 · 회중」으로 표시한다. 마지막 한 줄은 인도자와 회중이 함께 읽는다.
  confession:[['인도','어둠 속을 걷던 우리에게 큰 빛이 비치었습니다.'],['회중','우리가 그 빛, 예수 그리스도를 보았습니다.'],
   ['인도','하나님이 사람이 되어 우리 가운데 오셨습니다.'],['회중','임마누엘, 하나님이 우리와 함께 계십니다.'],
   ['인도','그분은 가장 낮은 곳, 구유에 누우셨습니다.'],['회중','우리도 낮은 곳의 이웃에게 곁을 내어주겠습니다.'],
   ['다같이','오늘 우리에게 구주가 나셨습니다. 이 기쁨에 함께 참여합니다. 아멘.']],
  notes:['예배 후 오후 3시, 에코디선교회 주관 「성탄 축하모임 · 기념식사」가 이어집니다 (비비큐 무안청계점).','누구나 환영 · 무료 | 사전등록 12월 23일(수)까지 ekodi.kr/mission/christmas/2026'],
  foot:'에코디교회 · 문의 010-3501-8542'}),
 Object.freeze({id:'order-meal',org:'에코디선교회 · 목포 언약교회 연합',title:'성탄 축하모임 · 기념식사',sub:'Christmas Celebration & Meal · 2026. 12. 25. (금) 15:00–17:00',
  info:[['일시','2026년 12월 25일(금) 오후 3시 – 5시'],['장소','비비큐 무안청계점'],['대상','누구나 환영 · 무료']], // 2026-12-23 소유자 지시: 주관·준비·협조 줄 삭제
  head:['시간','내용','담당'],rows:[
   // 2026-12-21 소유자 지시: 공동체 나눔(나에게 성탄은?) → 성탄기념 공동체 게임 → 16:00 기념식사, 마침 기도 생략.
   ['14:30','두 공동체 준비팀 도착 — 자리 배치 · 음식과 게임 준비','연합 준비팀'],['15:00','접수 · 환영 — 사전등록 확인, 명찰','접수팀'],
   ['15:10','여는 인사 · 성탄 축하','정찬균 목사'],['15:15','공동체 나눔 — 나에게 성탄은?','정찬균 목사'],
   ['15:30','성탄기념 공동체 게임 — 팀별 게임으로 함께 웃는 시간','박은희 권사'],['15:55','감사기도','언약교회 마신명 집사'],
   ['16:00','함께 기념식사 — 치킨 · 피자, 샐러드 · 다과','다같이'],
   ['16:55','기념사진 · 마침 — 함께 정리','연합 준비팀']],
  confession:[],
  notes:['에코디선교회와 목포 언약교회가 함께 준비하는 연합 모임입니다.','준비물: 함께 나눌 다과나 음식 (없어도 괜찮아요).','식사 인원은 사전등록 인원을 기준으로 준비합니다.','사전등록: 12월 23일(수)까지 ekodi.kr/mission/christmas/2026'],
  foot:'에코디선교회 · 문의 010-3501-8542'})
]);
const INFO_KEYS=/^(일시|장소|인도|대상|협조|주관|주최|준비)\s+(.+)$/;
const NAMED=Object.freeze({nbsp:' ',quot:'"',apos:"'",lt:'<',gt:'>',amp:'&',middot:'·',ndash:'–',mdash:'—',hellip:'…',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',laquo:'«',raquo:'»',bull:'•',times:'×',rarr:'→',larr:'←',sim:'∼',tilde:'˜',deg:'°',trade:'™',copy:'©',reg:'®',ensp:' ',emsp:' ',thinsp:' ',zwj:'',zwnj:'',shy:''});
// Google Docs exports named entities (&middot; &ndash; &mdash; …); decode them once, unknown names stay literal text.
const decode=s=>String(s).replace(/&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]{1,10});/gi,(m,e)=>e[0]==='#'?(()=>{const n=e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):+e.slice(1);return Number.isFinite(n)&&n>0&&n<0x110000?String.fromCodePoint(n):m})():(Object.hasOwn(NAMED,e.toLowerCase())?NAMED[e.toLowerCase()]:m));
const text=h=>decode(String(h).replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'')).replace(/[\s ]+/g,' ').trim();
const clip=(s,n)=>String(s).slice(0,n);
// Parse the Google Docs HTML export of an original sheet. Returns null unless the structure is intact.
export function parseOrderDocHtml(html,base){
 if(typeof html!=='string'||html.length>600000||!base)return null;
 const body=html.replace(/<head[\s\S]*?<\/head>/i,'').replace(/<style[\s\S]*?<\/style>/gi,'').replace(/<script[\s\S]*?<\/script>/gi,'');
 const tokens=[];const re=/<table[\s\S]*?<\/table>|<p\b[\s\S]*?<\/p>|<h[1-6]\b[\s\S]*?<\/h[1-6]>/gi;let m;
 while((m=re.exec(body)))tokens.push(m[0]);
 const paras=[];let table=null,afterTable=false;
 for(const tk of tokens){
  if(/^<table/i.test(tk)){if(table)continue;table=[...tk.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map(r=>[...r[0].matchAll(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi)].map(c=>text(c[0])));afterTable=true;continue;}
  const t=text(tk);if(t)paras.push({t,afterTable});
 }
 if(!table||table.length<3||table.some(r=>r.length<3))return null;
 const before=paras.filter(p=>!p.afterTable).map(p=>p.t),after=paras.filter(p=>p.afterTable).map(p=>p.t);
 if(before.length<3)return null;
 const out={id:base.id,org:clip(before[0],80),title:clip(before[1],80),sub:clip(before[2],140),info:[],head:table[0].slice(0,3).map(s=>clip(s,20)),
  rows:table.slice(1,41).map(r=>r.slice(0,3).map(s=>clip(s,160))).filter(r=>r[0]||r[1]),confession:[],notes:[],foot:base.foot,source:'google-doc'};
 for(const t of before.slice(3)){const k=t.match(INFO_KEYS);if(k)out.info.push([k[1],clip(k[2],160)]);}
 let mode='';
 for(const t of after){
  if(/^함께 드리는 성탄의 고백$|^성탄의 고백$/.test(t)){mode='confession';continue;}
  if(t==='안내'){mode='notes';continue;}
  if(/문의\s*\d{2,3}-\d{3,4}-\d{4}/.test(t)&&mode!=='confession'){out.foot=clip(t,120);continue;}
  if(mode==='confession'){const c=t.match(/^(인도|다같이|회중|인도자)\s*[:：]?\s+(.+)$/);if(c)out.confession.push([c[1],clip(c[2],200)]);continue;}
  if(mode==='notes'){out.notes.push(clip(t.replace(/^[·•\-]\s*/,''),220));}
 }
 if(!out.title||!out.rows.length||out.notes.length>12||out.confession.length>20)return null;
 return out;
}
// Fetch both originals (short timeout, edge-cached ~60s). Any failure keeps the built-in sheet.
// 2026-12-21: 소유자가 식탁나눔 순서를 바꿨지만 구글 원본은 이 작업 계정에 편집 권한이 없다(읽기 전용).
// 2026-12-22 소유자 지시(원본과 연동): 고정 대신 자동 연동. 원본에 아래 옛 문구가 하나라도 남아 있으면
// 옛 원본으로 보고 이 파일의 순서를 쓰고, 원본에서 모두 고쳐지면 배포 없이 원본을 그대로 따라간다.
export const ORDER_DOC_STALE=Object.freeze({
 'order-worship':Object.freeze(['ㅇㅇㅇ','(담당자)','사도신경','성탄 감사 봉헌','촛불을 들고','"주관"']),
 'order-meal':Object.freeze(['(담당자)','젠가','성탄 기쁨 나눔','마침 기도','게임 · 다과 · 샐러드 · 선물','장소 제공','가면무도회','총 50명'])
});
export const isStaleOrderDoc=sheet=>(ORDER_DOC_STALE[sheet?.id]||[]).some(t=>JSON.stringify([sheet.info,sheet.rows,sheet.notes]).includes(t));
export async function loadOrderSheets(fetchImpl=fetch){
 return Promise.all(ORDER_SHEETS.map(async base=>{
  try{const r=await fetchImpl('https://docs.google.com/document/d/'+ORDER_DOCS[base.id]+'/export?format=html',{redirect:'manual',signal:AbortSignal.timeout(3500),cf:{cacheTtl:60,cacheEverything:true}});
   if(r.status!==200||!/text\/html/i.test(r.headers.get('content-type')||''))return base;
   const parsed=parseOrderDocHtml(await r.text(),base);return parsed&&!isStaleOrderDoc(parsed)?parsed:base;}catch{return base;}
 }));
}
// 2026-12-21: 「제목 — 설명」은 설명을 다음 줄로, 정보의 「 / 」는 줄을 나눠 휴대폰에서도 읽기 쉽게.
const cell=v=>{const t=String(v||'');const i=t.indexOf(' — ');return i<0?esc(t):esc(t.slice(0,i))+'<span class="christmas-order-detail">'+esc(t.slice(i+3))+'</span>';};
const infoVal=v=>String(v||'').split(' / ').map(esc).join('<br>');
function sheet(s){
 return '<article class="christmas-order-sheet" id="'+esc(s.id)+'" data-christmas-order="'+esc(s.id)+'" data-order-source="'+(s.source==='google-doc'?'google-doc':'builtin')+'"><div class="christmas-order-front"><header><p class="christmas-order-org">'+esc(s.org)+'</p><h3>'+esc(s.title)+'</h3><p class="christmas-order-sub">'+esc(s.sub)+'</p></header>'+
  '<dl class="christmas-order-info">'+s.info.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+infoVal(v)+'</dd></div>').join('')+'</dl>'+
  '<table class="christmas-order-table"><thead><tr>'+s.head.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
  s.rows.map(r=>'<tr><th scope="row">'+esc(r[0])+'</th><td>'+cell(r[1])+'</td><td>'+esc(r[2]||'')+'</td></tr>').join('')+'</tbody></table>'+
  ((s.confession||[]).length?'<section class="christmas-order-confession"><h4>함께 드리는 성탄의 고백</h4><ol>'+s.confession.map(([w,l])=>'<li class="'+(w==='인도'||w==='인도자'?'lead':'all')+'"><b>'+esc(w)+'</b> '+esc(l)+'</li>').join('')+'</ol></section>':'')+
  '<ul class="christmas-order-notes">'+s.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul><p class="christmas-order-foot">'+esc(s.foot)+'</p></div>'+renderOrderWord(s.id)+
  '<div class="christmas-order-actions"><button type="button" class="button primary" data-christmas-print="'+esc(s.id)+'">이 순서지 인쇄</button><button type="button" class="button secondary" data-christmas-live-open="'+esc(LIVE_FULL_SRC)+'" aria-haspopup="dialog">라이브 방송 보기</button>'+
  '<a class="button secondary" data-christmas-order-admin hidden href="https://docs.google.com/document/d/'+ORDER_DOCS[s.id]+'/edit" target="_blank" rel="noopener">원본 수정 (구글 문서)</a></div></article>';
}
export function renderOrderSheets(english=false,sheets=ORDER_SHEETS){
 const t=(ko,en)=>english?en:ko;const list=Array.isArray(sheets)&&sheets.length===ORDER_SHEETS.length?sheets:ORDER_SHEETS;
 return '<section class="christmas-order-sheets" aria-labelledby="christmas-order-title"><div class="section-heading"><h2 id="christmas-order-title">'+t('예배 · 축하모임 순서지','Order of service')+'</h2><p>'+t('화면에서 보고, 바로 인쇄하고, 라이브 방송으로 함께하세요.','View, print and join the live broadcast.')+'</p></div><div class="christmas-order-grid">'+list.map(sheet).join('')+'</div></section>';
}
