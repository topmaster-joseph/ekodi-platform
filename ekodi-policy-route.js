// EKODI POLICY (#12258): public, read-only policy intelligence portal at https://ekodi.kr/policy.
// Registered as a canonical service under CAPABILITY-BEFORE-SERVICE-001 (config/service-creation-evidence.json#policy).
// Reuses the existing cabinet adapter; grants no external write, user profiling, political targeting or AI authority.
// Honesty rules: link-only sources are never shown as automatically collected, unverified execution has no progress value,
// and public-policy facts are kept apart from EKODI's own value review.
import { loadCabinetList, loadCabinetItem } from './cabinet-council-route.js';
export const POLICY_ROUTE='ekodi-policy';
const PREFIX='/policy';
const CHECKED='2026-12-13';
const VIDEO='https://www.youtube.com/watch?v=QqhKk7GjR00';
const PRIMARY='https://www.president.go.kr/videos/jCj5WAqC';
// status: auto_collected = an EKODI adapter actually fetches it; directory_checked = page reached and reviewed by hand; link_only = original link only.
const SOURCE_ROWS=[
 ['president','정부','청와대','https://www.president.go.kr/','공식 연설·영상·브리핑','directory_checked'],
 ['cabinet','정부','국무회의 브리핑','https://www.korea.kr/briefing/stateCouncilList.do','심의·의결 자료','auto_collected'],
 ['evaluation','평가','정부업무평가포털','https://www.evaluation.go.kr/web/index.do','국정과제·추진실적','directory_checked'],
 ['opm','정부','국무조정실','https://www.opm.go.kr/','국정과제 조정·점검','link_only'],
 ['korea','정부','정책브리핑','https://www.korea.kr/','정부 정책·보도자료','link_only'],
 ['ktv','정부','KTV 국민방송','https://www.ktv.go.kr/','공개 영상·업무보고','link_only'],
 ['assembly','입법','국회','https://www.assembly.go.kr/','입법·의안','link_only'],
 ['law','입법','국가법령정보센터','https://www.law.go.kr/','법령 원문·시행일','link_only'],
 ['budget','국가','열린재정','https://www.openfiscaldata.go.kr/','예산·결산','link_only'],
 ['statistics','연구','국가통계포털','https://kosis.kr/','공식 통계','link_only'],
 ['data','연구','공공데이터포털','https://www.data.go.kr/','공공데이터·오픈API','link_only'],
 ['kdi','연구','KDI','https://www.kdi.re.kr/','정책연구','link_only'],
 ['bizinfo','지원','기업마당','https://www.bizinfo.go.kr/','기업지원 공고','link_only'],
 ['startup','지원','K-Startup','https://www.k-startup.go.kr/','창업지원 공고','link_only'],
 ['jeonnam','지역','전라남도','https://www.jeonnam.go.kr/','도정·공고','link_only'],
 ['muan','지역','무안군','https://www.muan.go.kr/','군정·공고','link_only'],
 ['mokpo','지역','목포시','https://www.mokpo.go.kr/','시정·공고','link_only'],
 ['oecd','국제','OECD','https://www.oecd.org/','국제 비교·통계','link_only'],
 ['un','국제','UN','https://www.un.org/','국제기구 공개자료','link_only'],
 ['worldbank','국제','세계은행','https://www.worldbank.org/','개발 정책·데이터','link_only']
];
export const SOURCE_STATUS_LABELS=Object.freeze({auto_collected:'자동 수집 작동',directory_checked:'출처 페이지 확인',link_only:'원문 링크만 연결'});
export const POLICY_SOURCES=Object.freeze(SOURCE_ROWS.map(([id,group,title,url,scope,status])=>Object.freeze({id,group,title,url,scope,status,checkedDate:status==='link_only'?null:CHECKED})));
// Stage separation (#12258 B): each stage needs its own kind of evidence. Mirrors capability-sample-runtime POLICY_STAGE_EVIDENCE.
export const POLICY_STAGES=Object.freeze([
 ['announcement','공식 발언','official_statement'],['review','검토','review_document'],['plan','계획','approved_plan'],
 ['budget','예산 확정','enacted_budget'],['legislation','법제화','promulgated_law'],['implementation','시행','implementation_record'],
 ['application','지원사업 공고','official_application_notice'],['outcome','실제 성과','published_outcome_report'],['ekodi_proposal','에코디 자체 제안','internal_proposal'],
 ['meeting_briefing','국무회의 브리핑','official_briefing']
].map(([id,label,evidence])=>Object.freeze({id,label,evidence})));
const STAGE_LABEL=Object.fromEntries(POLICY_STAGES.map(s=>[s.id,s.label]));
export const POLICY_EXAMPLE=Object.freeze({id:'presidential-y-2',title:'대통령의 Y 2회 도약',agency:'대통령실',kind:'official_statement',stage:'announcement',publishedDate:'2026-12-10',eventDate:'2026-12-09',collectedDate:CHECKED,checkedDate:CHECKED,verification:'source_page_checked',corrections:[],sourceUrl:PRIMARY,videoUrl:VIDEO,videoVerification:'user_supplied_link',actualImplementationVerified:false,applicationEligibilityVerified:false});
// Pilots (#12258 §11). Links only to live EKODI surfaces; execution results are not yet verified.
export const POLICY_PILOTS=Object.freeze([
 Object.freeze({id:'cheonggye-regen',title:'청계면 도시재생·상권 활성화',scope:'국가 도시재생 정책 · 전라남도·무안군 정책 · 주민협의체 · 소상공인 디지털 전환',path:'/cgmurrc/',sources:['jeonnam','muan','law','budget'],state:'pilot_preparing'}),
 Object.freeze({id:'edu',title:'에코디교육',scope:'국가 AI교육 · 공공기관 AI 강사 모집 · 지방자치단체 위탁교육 · 디지털 포용',path:'/edu/',sources:['korea','data','jeonnam'],state:'pilot_preparing'}),
 Object.freeze({id:'biz',title:'에코디비즈',scope:'소상공인 경영지원 · AI·디지털 전환 · 창업지원 · 스마트상점 · 수출지원',path:'/biz/',sources:['bizinfo','startup','data'],state:'pilot_preparing'})
]);
// Existing EKODI surfaces the portal hands off to (verified 200 on 2026-12-13). Linking is not a claim of AI collaboration.
export const POLICY_PARTNERS=Object.freeze([
 ['cabinet','국무회의 이력','/cabinet','국무회의 브리핑 자동 수집 화면'],['support','에코디 기회AI','/support/','지원사업·공고 탐색'],
 ['proposal','제안서 작업실','/proposal/','정책·사업 제안서 작성'],['stats','에코디통계','/stats','공식 통계·지역 지표'],
 ['trend','에코디트렌드','/trend','국내외 변화·미래전략'],['lab','에코디연구소','/lab/','정책연구·근거검증'],
 ['ai','에코디 모두의 AI','/ai/','공통 AI 도구'],['edu','에코디교육','/edu/','AI교육·평생교육'],
 ['biz','에코디비즈','/biz/','소상공인·기업지원'],['cgmurrc','청계면 도시재생 주민협의체','/cgmurrc/','지역 실증 현장']
].map(([id,title,path,role])=>Object.freeze({id,title,path,role})));
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const CABINET_HOST='www.korea.kr';
function cabinetLink(v){try{const u=new URL(v);if(u.protocol!=='https:'||u.hostname!==CABINET_HOST||u.username||u.password||u.port||!['/briefing/stateCouncilView.do','/briefing/stateCouncilList.do'].includes(u.pathname))return null;return u.href}catch{return null}}
export function projectCabinet(raw={}){
 const items=(Array.isArray(raw.items)?raw.items:[]).filter(x=>x&&x.kind==='briefing').map(x=>({title:String(x.title??'').slice(0,120),publishedDate:/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')?x.date:null,sourceUrl:cabinetLink(x.url),stage:'meeting_briefing',actualImplementationVerified:false})).filter(x=>x.title&&x.sourceUrl).slice(0,10);
 const checkedAt=Number.isFinite(Date.parse(raw.fetchedAt||''))?raw.fetchedAt:null;
 const current=raw.ok===true&&items.length>0&&checkedAt&&!raw.stale&&!['stale','revalidating'].includes(raw.cache);
 return {status:current?'source_loaded':items.length?'delayed':'unavailable',checkedAt,items};
}
// ── 정책 내용(Policy contents): the agenda items themselves, classified by field and kind, each with its official source.
// Source of truth is the cabinet briefing detail already collected by cabinet-council-route (korea.kr). Classification is a
// transparent keyword rule on the agenda title, labelled as automatic; unmatched items stay '기타·확인필요', never guessed.
export const POLICY_TOPICS=Object.freeze([
 ['sme','중소기업·소상공인',['소상공인','중소','벤처','창업','모태펀드','전통시장','상권','중견기업']],
 ['digital','과학기술·AI·디지털',['인공지능','AI','디지털','정보통신','데이터','소프트웨어','반도체','과학기술','연구개발','우주','전파','방송통신','클라우드']],
 ['energy','에너지·환경·기후',['전기사업','에너지','원자력','탄소','기후','환경','폐기물','대기','수질','재생','태양광','자원안보','공기질','요금제']],
 ['fiscal','재정·조세·조달',['예산','기금','세법','조세','국세','지방세','관세','재정','국가를 당사자로 하는 계약','지방자치단체를 당사자로 하는 계약','조달','부담금']],
 ['land','국토·교통·해양',['국토','도시','주택','건축','토지','교통','도로','철도','항공','공항','선박','항만','해운','항로','해양','입항','물류','자동차','공간정보','택시','운송','도로명']],
 ['agri','농림·수산·지역',['농지','농업','농촌','농어','산림','어업','수산','축산','지방자치','지역','균형발전','인구감소']],
 ['welfare','복지·보건',['복지','보건','의료','건강','국민연금','장애','아동','노인','그냥드림','감염','식품','약사','돌봄','기초생활','저출산','보육','영유아','어린이','식생활','혜택']],
 ['edu_labor','교육·노동·청년',['교육','학교','대학','고용','노동','근로','청년','직업','산업안전']],
 ['justice','법무·안전·행정',['법무','촉법','형사','범죄','경찰','소방','재난','안전','공무원','행정','개인정보','정부조직','선거','민원','감사','재해','영예수여','기념일']],
 ['foreign','외교·국방·보훈',['외교','조약','협정','국방','국군','군인','병역','파견','통일','재외','방위','보훈','유공자','정상회의','G20','APEC','아세안','순방']],
 ['culture','문화·관광·체육',['문화','관광','체육','예술','콘텐츠','저작권','국가유산','문화재','미디어']],
 ['economy','경제·산업·금융',['산업','기업','무역','통상','수출','공정거래','금융','자본시장','보험','바이오','특허','소비자','상법','판매','유통','경제정책','민생','경제자유구역']]
].map(([id,label,keywords])=>Object.freeze({id,label,keywords:Object.freeze(keywords)})));
export const TOPIC_UNKNOWN=Object.freeze({id:'etc',label:'기타·확인필요'});
const TOPIC_LABEL=Object.fromEntries([...POLICY_TOPICS,TOPIC_UNKNOWN].map(t=>[t.id,t.label]));
export {lawName};
export function classifyTopic(title=''){const t=String(title);for(const topic of POLICY_TOPICS)if(topic.keywords.some(k=>t.includes(k)))return topic.id;return TOPIC_UNKNOWN.id}
const KIND_RULES=[[/공포안$/,'법률공포안'],[/법률안$/,'법률안'],[/총리령안$/,'총리령안'],[/부령안$|규칙안$/,'부령안'],[/령안$/,'대통령령안'],[/동의안$|조약|협정/,'조약·동의안'],[/예산안$|계획안$/,'계획·예산안']];
export function agendaKind(title=''){const t=String(title).trim();for(const [re,label] of KIND_RULES)if(re.test(t))return label;return '일반안건'}
const lawName=t=>String(t).split('\u2024')[0].trim().replace(/\s*공포안$/,'').replace(/\s*(일부|전부)개정(법률|령|규칙)안$/,'').replace(/\s*제정안$/,'').replace(/(시행령|시행규칙)안$/,'$1').replace(/법률안$/,'법률').replace(/령안$/,'령').slice(0,60);
const lawSearch=t=>'https://www.law.go.kr/LSW/lsSc.do?menuId=1&query='+encodeURIComponent(lawName(t));
export function projectContents(details=[]){
 const out=[];const seen=new Set();
 for(const d of details){
  if(!d||!d.ok)continue;const sourceUrl=cabinetLink(d.url);if(!sourceUrl)continue;
  const date=/^\d{4}-\d{2}-\d{2}$/.test(d.date||'')?d.date:null;const round=String(d.title||'').replace(/\s*브리핑$/,'');
  const base={round,publishedDate:date,sourceUrl,collectedAt:Number.isFinite(Date.parse(d.fetchedAt||''))?d.fetchedAt:null,verification:'official_source_auto',actualImplementationVerified:false};
  const fromSummary=[];const seg=(/또한,?([^。]*?)에\s*대한\s*부처보고/.exec(String(d.summary||''))||[])[1]||'';for(const m of seg.matchAll(/△\s*([^△]+)\(([^()]{1,20})\)/g))fromSummary.push({title:m[1].replace(/[,\s]+$/,'').trim(),ministry:m[2].trim()});
  for(const r of [...fromSummary,...(Array.isArray(d.reports)?d.reports:[])]){const title=String(r?.title||'').trim().slice(0,160);if(!title||seen.has(title))continue;seen.add(title);out.push({...base,title,ministry:String(r.ministry||'').slice(0,20)||null,kind:'부처보고',stage:'meeting_briefing',stageLabel:'국무회의 부처보고',topic:classifyTopic(title),lawSearchUrl:null})}
  for(const raw of Array.isArray(d.agenda)?d.agenda:[]){const title=String(raw||'').trim().slice(0,160);if(!title||seen.has(title))continue;seen.add(title);const kind=agendaKind(title);const legal=/법률|령안|규칙안|공포안/.test(kind+title);out.push({...base,title:title.replace(/\s*\u2024\s*/g,' · '),ministry:null,kind,stage:'meeting_briefing',stageLabel:'국무회의 심의·의결',topic:classifyTopic(title),lawSearchUrl:legal?lawSearch(title):null,lawName:legal?lawName(title):null})}
 }
 return out;
}
// Stored snapshots/caches keep the rules of the day they were built; re-apply today's classification on read and repair
// report rows where an older parser took the "(안)" suffix for the ministry (dropping the duplicate when the full title exists).
export function reviseContents(items=[]){
 const titles=new Set(items.map(it=>it&&it.title));
 return items.filter(it=>it&&!(it.kind==='부처보고'&&it.ministry==='안'&&titles.has(it.title+'(안)'))).map(it=>{
  const fixed=it.kind==='부처보고'&&it.ministry==='안'?{...it,title:it.title+'(안)',ministry:null}:it;
  return {...fixed,topic:classifyTopic(fixed.title)};
 });
}
export function topicCounts(items){const c={};for(const it of items)c[it.topic]=(c[it.topic]||0)+1;return [...POLICY_TOPICS,TOPIC_UNKNOWN].filter(t=>c[t.id]).map(t=>({id:t.id,label:t.label,count:c[t.id]}))}
export const POLICY_TABS=Object.freeze([['overview','종합 대시보드'],['contents','정책 내용'],['government','대통령·정부'],['legislation','국회·법령'],['national','국가정책'],['local','지역정책'],['international','국제정책'],['research','정책연구'],['studio','정책제안 스튜디오'],['support','지원사업'],['action','정책실행'],['evaluation','정책평가'],['internal','에코디정책'],['my','마이페이지']].map(([id,label])=>Object.freeze({id,label})));
const TAB_IDS=new Set(POLICY_TABS.map(t=>t.id));
const GROUPS={government:['정부'],legislation:['입법'],national:['국가','평가'],local:['지역'],international:['국제'],research:['연구','평가'],support:['지원']};
export function sourceSummary(cabinetStatus='unavailable'){
 const rows=POLICY_SOURCES.map(s=>s.id==='cabinet'&&cabinetStatus==='unavailable'?{...s,status:'directory_checked',degraded:true}:s);
 const count=k=>rows.filter(s=>s.status===k).length;
 return {total:rows.length,auto_collected:count('auto_collected'),directory_checked:count('directory_checked'),link_only:count('link_only'),cabinetStatus,rows};
}
export function filterSources(rows,{q='',group=''}={}){
 const query=String(q||'').trim().toLowerCase().slice(0,60);
 return rows.filter(s=>(!group||s.group===group)&&(!query||[s.title,s.scope,s.group,s.url].some(v=>String(v).toLowerCase().includes(query))));
}
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
const headers=(type,extra={})=>({'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','cache-control':'no-store','x-ekodi-route':POLICY_ROUTE,...extra});
const a=(url,label)=>{const external=/^https:/.test(url);return '<a href="'+esc(url)+'"'+(external?' rel="noopener noreferrer"':'')+'>'+esc(label)+'</a>'};
const badge=(text,kind='')=>'<span class="ep-badge'+(kind?' ep-'+kind:'')+'">'+esc(text)+'</span>';
const sec=(title,inner,extra='')=>'<section class="ep-sec"><h3>'+esc(title)+(extra?' <small>'+extra+'</small>':'')+'</h3>'+inner+'</section>';
// One-line rows: name · description · state · date. Rows wrap only when the screen is too narrow, never truncate.
const row=(parts)=>'<li>'+parts.filter(Boolean).join('')+'</li>';
const name=(url,label)=>'<b class="ep-name">'+a(url,label)+'</b>';
const desc=t=>'<span class="ep-desc">'+esc(t)+'</span>';
const tail=t=>'<span class="ep-tail">'+t+'</span>';
function sourceRows(rows){if(!rows.length)return '<p class="ep-empty">조건에 맞는 정보원이 없습니다.</p>';return '<ul class="ep-rows">'+rows.map(s=>row([name(s.url,s.title),desc(s.group+' · '+s.scope),tail(badge(SOURCE_STATUS_LABELS[s.status]||s.status,s.status)+(s.degraded?' '+badge('수집 지연','warn'):'')+(s.checkedDate?' <small>'+esc(s.checkedDate)+' 확인</small>':''))])).join('')+'</ul>'}
function provenance(p){const v=[['원출처',a(p.sourceUrl,'원문')],['발행',esc(p.publishedDate||'미확인')],['수집',esc(p.collectedDate||'미확인')],['검증',esc(p.checkedDate||'미확인')],['상태',p.verification==='source_page_checked'?'원출처 확인':'확인필요'],['정정',p.corrections&&p.corrections.length?esc(p.corrections.join(' · ')):'없음']];return '<p class="ep-prov">'+v.map(([k,x])=>'<span><em>'+k+'</em> '+x+'</span>').join('')+'</p>'}
function videoCard(){const p=POLICY_EXAMPLE;return sec('대통령 공식 발표','<ul class="ep-rows">'+row([name(PRIMARY,p.title),desc(p.agency+' · '+p.publishedDate+' 공개 · 시행·예산 근거 아님'),tail(badge(STAGE_LABEL[p.stage],'stage')+' '+a(VIDEO,'유튜브(직접 검증 전)'))])+'</ul>'+provenance(p))}
function cabinetCards(c){const state=c.status==='source_loaded'?badge('자동 수집 정상','auto_collected'):c.status==='delayed'?badge('수집 지연','warn'):badge('수집 확인 필요','warn');return sec('최신 국무회의',(c.items.length?'<ul class="ep-rows">'+c.items.map(x=>row([name(x.sourceUrl,x.title),tail(badge(STAGE_LABEL[x.stage]||x.stage,'stage')+' <small>'+esc(x.publishedDate||'날짜 미확인')+'</small>')])).join('')+'</ul>':'<p class="ep-empty">목록을 불러오지 못했습니다. 공식 원문을 확인해 주세요.</p>')+'<p class="ep-meta">브리핑은 심의 사실이며 시행 여부는 별도 근거가 필요합니다 · '+a('/cabinet','국무회의 전체 이력')+'</p>',state+(c.checkedAt?' '+esc(c.checkedAt.slice(0,16).replace('T',' '))+' UTC':''))}
function stageLegend(){return sec('정책 추진단계','<p class="ep-chips">'+POLICY_STAGES.map(s=>badge(s.label,'stage')).join('')+'</p><p class="ep-meta">단계마다 필요한 근거가 다릅니다. 발언을 시행으로, 계획을 확정 예산으로 표시하지 않습니다.</p>')}
function statusPanel(sum){return sec('공식 정보원 연결 상태','<p class="ep-kpis"><span><strong>'+sum.total+'</strong> 등록</span><span><strong>'+sum.auto_collected+'</strong> 자동 수집</span><span><strong>'+sum.directory_checked+'</strong> 출처 확인</span><span><strong>'+sum.link_only+'</strong> 링크만</span></p><p class="ep-meta">원문 링크만인 곳은 공식 API·이용약관 확인 후 순차 연동합니다.</p>')}
function pilotCards(){return sec('우선 실증','<ul class="ep-rows">'+POLICY_PILOTS.map(p=>row([name(p.path,p.title),desc(p.scope),tail(badge('실증 준비','warn')+' <small>실행 결과 미확인</small>')])).join('')+'</ul>')}
function partnerCards(){return sec('연계 에코디 서비스','<ul class="ep-rows">'+POLICY_PARTNERS.map(p=>row([name(p.path,p.title),desc(p.role)])).join('')+'</ul><p class="ep-meta">화면 연결 안내입니다. 사이트 AI 간 자동 실행과제 전달은 아직 연결되지 않았습니다.</p>')}
function searchForm(q,group){const groups=[...new Set(POLICY_SOURCES.map(s=>s.group))];return '<form class="ep-search" method="get" action="/policy" role="search"><input type="hidden" name="tab" value="overview"><input type="search" name="q" value="'+esc(q)+'" maxlength="60" aria-label="정보원 검색" placeholder="정보원 검색 (예: 법령, 지원, 무안)"><select name="group" aria-label="분류"><option value="">전체 분류</option>'+groups.map(g=>'<option value="'+esc(g)+'"'+(g===group?' selected':'')+'>'+esc(g)+'</option>').join('')+'</select><button type="submit">조회</button></form>'}
function flowCard(title,steps,note){return sec(title,'<p class="ep-chips">'+steps.map((s,i)=>'<span class="ep-step">'+(i+1)+'. '+esc(s)+'</span>').join('')+'</p><p class="ep-empty">'+esc(note)+'</p>')}
const info=(title,lines)=>sec(title,'<ul class="ep-lines">'+lines.map(l=>'<li>'+l+'</li>').join('')+'</ul>');
function contentRow(it){return row([name(it.sourceUrl,it.title),desc([it.ministry,(it.round||'').replace(/\s*국무회의$/,''),it.publishedDate&&it.publishedDate.slice(5).replace('-','.')].filter(Boolean).join(' · ')),tail(badge(TOPIC_LABEL[it.topic],'topic')+' '+badge(it.kind,'stage')+(it.law&&it.law.detailUrl?' '+a(it.law.detailUrl,'현행법령')+(it.law.effectiveDate?' <small title="안건이 개정하려는 현행 법령의 시행일입니다(개정안 시행일 아님)">현행 시행 '+esc(it.law.effectiveDate)+'</small>':''):it.lawSearchUrl?' '+a(it.lawSearchUrl,'법령'):''))]).replace('<li>','<li data-topic="'+esc(it.topic)+'">')}
function contentsPanel(contents,topic){
 const items=contents.items;const counts=topicCounts(items);const active=counts.some(c=>c.id===topic)?topic:'';
 if(!items.length)return sec('정책 내용','<p class="ep-empty">'+(contents.status==='unavailable'?'국무회의 안건을 불러오지 못했습니다. 잠시 후 다시 확인하거나 '+a('/cabinet','국무회의 이력')+'에서 원문을 보세요.':'아직 수집된 안건이 없습니다.')+'</p>');
 const chips='<p class="ep-chips ep-topics"><a href="/policy?tab=contents" data-topic-filter=""'+(active?'':' aria-current="true"')+'>전체 '+items.length+'</a>'+counts.map(c=>'<a href="/policy?tab=contents&amp;topic='+c.id+'" data-topic-filter="'+c.id+'"'+(c.id===active?' aria-current="true"':'')+'>'+esc(c.label)+' '+c.count+'</a>').join('')+'</p>';
 const list='<ul class="ep-rows ep-contents">'+items.map(it=>contentRow(it).replace('<li data-topic="'+esc(it.topic)+'">','<li data-topic="'+esc(it.topic)+'"'+(active&&it.topic!==active?' hidden':'')+'>')).join('')+'</ul>';
 return sec('정책 내용 — 분야별 분류',chips+list+'<p class="ep-meta">원천: 정책브리핑 국무회의 브리핑 원문(최근 '+contents.rounds+'회차의 부처보고·브리핑에 명시된 주요 안건, 자동 수집) · 분야는 안건명 기준 자동 분류이며 기관·출처 분류와 별개입니다 · 의결은 시행·예산 확정과 다른 단계입니다 · 법령 링크는 국가법령정보센터 검색입니다 · 「현행 시행」은 개정 대상 현행 법령의 시행일(법제처 공식 법령 MCP)이며 개정안의 시행일이 아닙니다.</p>','최근 국무회의 안건·부처보고 '+items.length+'건'+(contents.cache==='snapshot'?' · 정기 수집 '+esc(String(contents.savedAt||'').slice(0,16).replace('T',' '))+' UTC':contents.cache==='last_complete'?' · '+(contents.stale?'새 회차 수집 지연, ':'')+'마지막 완전 수집 '+esc(String(contents.savedAt||'').slice(0,16).replace('T',' '))+' UTC':''));
}
function contentsPreview(contents){if(!contents.items.length)return '';const counts=topicCounts(contents.items);return sec('정책 내용 한눈에','<p class="ep-chips ep-topics">'+counts.map(c=>'<a href="/policy?tab=contents&amp;topic='+c.id+'">'+esc(c.label)+' '+c.count+'</a>').join('')+'</p><ul class="ep-rows">'+contents.items.slice(0,5).map(contentRow).join('')+'</ul><p class="ep-meta"><a href="/policy?tab=contents" data-tab-link="contents">정책 내용 전체 보기</a></p>')}
function panelBody(tab,sum,cabinet,q,group,contents={items:[],rounds:0,status:'unavailable'},topic=''){
 const by=t=>sum.rows.filter(s=>GROUPS[t].includes(s.group));
 switch(tab){
  case 'overview':return statusPanel(sum)+contentsPreview(contents)+videoCard()+cabinetCards(cabinet)+stageLegend()+pilotCards()+sec('정책정보원',searchForm(q,group)+sourceRows(filterSources(sum.rows,{q,group})))+partnerCards();
  case 'contents':return contentsPanel(contents,topic);
  case 'government':return videoCard()+cabinetCards(cabinet)+sec('정부 원출처',sourceRows(by('government')));
  case 'legislation':return sec('국회·법령 원출처',sourceRows(by('legislation')))+'<p class="ep-note">국회 의안·입법예고·법령 자동 수집은 공식 오픈API 이용 승인 후 연결합니다. 현재는 원문 링크만 제공합니다.</p>';
  case 'national':return sec('국가정책·평가 원출처',sourceRows(by('national')));
  case 'local':return pilotCards()+sec('지역 원출처',sourceRows(by('local')));
  case 'international':return sec('국제기구 원출처',sourceRows(by('international')));
  case 'research':return info('정책연구',['공식 통계와 연구자료만 인용하며, 원출처가 없는 수치는 표시하지 않습니다(AI 임의 생성 금지).',a('/stats','에코디통계')+' · '+a('/trend','에코디트렌드')+' · '+a('/lab/','에코디연구소')])+sec('연구·평가 원출처',sourceRows(by('research')));
  case 'studio':return info('정책제안 스튜디오',['국가정책 제안서 · 지역발전계획서 · 주민제안사업 · 도시재생사업 제안서 · 소상공인 지원사업 신청서 · 교육사업 제안서',a('/proposal/','에코디 제안서 작업실 열기')+' — 공식 기관 제출·대외 발송은 자동화하지 않고 기존 승인 절차를 따릅니다.','구글 문서 연동 공동검토·버전관리는 준비 중입니다.']);
  case 'support':return info('지원사업 찾기',[a('/support/','에코디 기회AI 열기')+' — 신청 자격과 마감일은 반드시 공고 원문에서 확인하세요.'])+sec('지원사업 원출처',sourceRows(by('support')));
  case 'action':return flowCard('정책실행 흐름',['정책 발견','관련성 분석','실행과제 도출','담당 사이트·AI 지정','실행계획','권한·승인 확인','실행','성과 측정','후속 개선'],'현재 확인된 실행과제 0건 · 임의의 진행률을 표시하지 않습니다.');
  case 'evaluation':return flowCard('정책평가 항목',['목표','지표','일정','예산','담당자','추진현황','실제 성과','미해결 문제','개선계획'],'확인된 실적 근거가 등록되기 전까지 평가값을 표시하지 않습니다.');
  case 'internal':return info('에코디 자체 정책',['에코디헌법·운영원칙·사이트별 규정·개인정보·AI 운영정책은 외부 공공정책과 저장구조·권한을 분리해 관리합니다.','내부 자료는 권한 확인 후에만 제공하며, 일반 서비스 AI는 헌법과 보호된 정책을 변경할 수 없습니다.','에클레시아·코이노니아·디아스포라·희년 가치 평가는 내부 사업 평가에만 쓰며, 외부 정책의 사실 분석과 구분합니다.']);
  case 'my':return info('마이페이지',[a('/my/','내 에코디')+' — 에코디ID로 로그인해 이용합니다.','정책 저장·알림 기능은 준비 중이며, 실제 작동 전에는 버튼을 제공하지 않습니다.']);
 }
 return '';
}
export function policyHtml(tab='overview',cabinet={status:'unavailable',items:[]},{q='',group='',contents={items:[],rounds:0,status:'unavailable'},topic=''}={}){
 if(!TAB_IDS.has(tab))tab='overview';
 const groupOk=POLICY_SOURCES.some(s=>s.group===group)?group:'';
 const sum=sourceSummary(cabinet.status);
 const nav=POLICY_TABS.map(t=>'<a id="ep-tab-'+t.id+'" href="/policy?tab='+t.id+'" data-tab="'+t.id+'" aria-controls="ep-panel-'+t.id+'"'+(t.id===tab?' aria-current="page"':'')+'>'+esc(t.label)+'</a>').join('');
 const panels=POLICY_TABS.map(t=>'<div class="ep-panel" id="ep-panel-'+t.id+'" aria-labelledby="ep-tab-'+t.id+'" data-panel="'+t.id+'"'+(t.id===tab?'':' hidden')+'>'+panelBody(t.id,sum,cabinet,q,groupOk,contents,topic)+'</div>').join('');
 const title=POLICY_TABS.find(t=>t.id===tab).label;
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>에코디정책 | '+esc(title)+'</title><meta name="description" content="국가·지방자치단체·국제기구 정책을 원출처와 추진단계로 구분해 안내하는 독립 정책정보 플랫폼"><link rel="canonical" href="https://ekodi.kr/policy'+(tab==='overview'?'':'?tab='+tab)+'"><link rel="stylesheet" href="/policy/app.css"><script src="/policy/app.js" defer></script></head><body><main class="ep-wrap" id="ep-main"><div class="ep-hero"><h1>에코디정책 <span>EKODI POLICY</span></h1><p>정책을 읽고, 미래를 설계하고, 현장을 변화시키다. <small>독립 정책정보 · 정부 공식 홈페이지 아님 · 정당·인물 홍보 없음</small></p></div><nav class="ep-tabs" aria-label="에코디정책 메뉴">'+nav+'</nav><p class="ep-note">발언·계획·예산·법령·시행·공고·성과는 각각 다른 근거이며, 링크는 지원 자격·성과의 검증이 아닙니다.</p>'+panels+'<footer class="ep-meta">정치적 중립 · 원문 연결 · 정정 및 최신성 표시 · 개인 정치성향 수집 없음</footer></main></body></html>';
}
// Progressive enhancement: tabs switch in place (no reload) and keep a shareable ?tab= address; without JS the links still work.
const JS="(()=>{const main=document.getElementById('ep-main');const nav=document.querySelector('.ep-tabs');if(!main||!nav)return;const tabs=[...nav.querySelectorAll('[data-tab]')];const filter=topic=>{const box=document.querySelector('#ep-panel-contents .ep-topics');if(!box)return;box.querySelectorAll('[data-topic-filter]').forEach(c=>{if((c.dataset.topicFilter||'')===topic)c.setAttribute('aria-current','true');else c.removeAttribute('aria-current')});document.querySelectorAll('#ep-panel-contents [data-topic]').forEach(r=>{r.hidden=!!topic&&r.dataset.topic!==topic})};const show=(id,topic,push)=>{const cur=tabs.find(t=>t.dataset.tab===id);if(!cur)return false;tabs.forEach(t=>{if(t===cur)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current')});document.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==id});if(id==='contents')filter(topic||'');document.title='에코디정책 | '+cur.textContent;if(push){const u=new URL(location.href);const q=new URLSearchParams();if(id!=='overview')q.set('tab',id);if(id==='contents'&&topic)q.set('topic',topic);u.search=q.toString()?'?'+q:'';history.pushState({tab:id,topic},'',u)}if(nav.getBoundingClientRect().top<0)nav.scrollIntoView({block:'start'});return true};main.addEventListener('click',e=>{const t=e.target.closest('a[href^=\\'/policy\\']');if(!t||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;const u=new URL(t.href,location.href);if(u.pathname!=='/policy'||u.searchParams.has('q'))return;if(show(u.searchParams.get('tab')||'overview',u.searchParams.get('topic')||'',true))e.preventDefault()});addEventListener('popstate',()=>{const u=new URL(location.href);show(u.searchParams.get('tab')||'overview',u.searchParams.get('topic')||'',false)})})();";
const CSS='.ep-wrap{max-width:1200px;margin:0 auto;padding:12px 16px 32px;font-family:system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#172a40;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}.ep-hero{background:linear-gradient(135deg,#132b44,#24496b);color:#fff;border-radius:12px;padding:14px 18px}.ep-hero h1{font-size:1.6rem;margin:0}.ep-hero h1 span{font-size:.8rem;letter-spacing:.08em;color:#cfe0ef;font-weight:500;margin-left:6px}.ep-hero p{margin:.25em 0 0}.ep-hero small{color:#dbe5ef;margin-left:6px}.ep-tabs{position:sticky;top:var(--ekodi-shell-header-height,0px);z-index:5;display:flex;flex-wrap:wrap;gap:4px;margin:10px 0 8px;padding:6px 0;background:#fff;border-bottom:1px solid #d6e0ea}.ep-tabs a{flex:0 0 auto;border:1px solid #b7c5d5;border-radius:7px;padding:5px 8px;color:#15344e;text-decoration:none;white-space:nowrap;font-size:.88rem}.ep-tabs a[aria-current=page]{background:#17334d;color:#fff;border-color:#17334d}.ep-sec{margin:12px 0}.ep-sec h3{font-size:1.05rem;margin:0 0 6px;padding-bottom:4px;border-bottom:1px solid #e1e8ef}.ep-sec h3 small{font-weight:400;font-size:.8rem;color:#4b5f72}.ep-rows{list-style:none;margin:0;padding:0}.ep-rows li{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:14px;row-gap:2px;padding:6px 2px;border-bottom:1px dashed #e1e8ef}.ep-name{flex:0 1 auto;min-width:0;font-weight:600}.ep-desc{flex:1 1 280px;min-width:0;color:#33475b}.ep-tail{flex:0 0 auto;margin-left:auto;white-space:nowrap}.ep-tail small,.ep-meta{color:#4b5f72;font-size:.85rem}.ep-meta{margin:6px 0}.ep-note{border-left:3px solid #496c8e;padding:6px 10px;background:#f1f5f8;margin:8px 0;font-size:.92rem}.ep-empty{color:#5b4a1d;background:#fbf6e8;border-radius:7px;padding:6px 10px;margin:6px 0}.ep-badge{display:inline-block;border-radius:999px;padding:1px 8px;font-size:.78rem;background:#e8eef4;color:#1f3d5a;white-space:nowrap}.ep-auto_collected{background:#e3f4ea;color:#185c36}.ep-directory_checked{background:#e6eefb;color:#1d4580}.ep-link_only{background:#f0f0f0;color:#444}.ep-warn{background:#fdf0dc;color:#7a4b06}.ep-stage{background:#efe9f8;color:#4b2f7a}.ep-topic{background:#e4f2f4;color:#14545e}.ep-topics a{border:1px solid #b7c5d5;border-radius:999px;padding:2px 10px;font-size:.85rem;text-decoration:none;color:#15344e;white-space:nowrap}.ep-topics a[aria-current=true]{background:#14545e;border-color:#14545e;color:#fff}.ep-chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.ep-step{border:1px solid #cdd8e3;border-radius:7px;padding:2px 8px;font-size:.88rem;white-space:nowrap}.ep-kpis{display:flex;flex-wrap:wrap;gap:6px 20px;margin:2px 0}.ep-kpis span{white-space:nowrap;color:#33475b}.ep-kpis strong{font-size:1.35rem;color:#172a40;margin-right:2px}.ep-prov{display:flex;flex-wrap:wrap;gap:4px 16px;margin:4px 0 0;font-size:.85rem}.ep-prov span{white-space:nowrap}.ep-prov em{font-style:normal;color:#4b5f72}.ep-lines{margin:0;padding-left:18px}.ep-lines li{margin:4px 0}.ep-search{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.ep-search input{flex:1 1 240px;min-width:0}.ep-search input,.ep-search select{font:inherit;padding:6px 8px;border:1px solid #b7c5d5;border-radius:7px}.ep-search button{font:inherit;padding:6px 14px;border:0;border-radius:7px;background:#17334d;color:#fff}.ep-wrap a:focus-visible,.ep-search :focus-visible{outline:3px solid #ad6515;outline-offset:2px}.ep-wrap footer{margin-top:16px}@media(max-width:760px){.ep-wrap{padding:4px 6px 20px;line-height:1.42}.ep-hero{padding:10px 12px}.ep-hero h1{font-size:1.25rem}.ep-hero h1 span{font-size:.7rem}.ep-hero p{font-size:.9rem}.ep-hero small{display:block;margin:2px 0 0;font-size:.74rem}.ep-tabs{position:static;gap:4px;padding:2px 0 6px;margin:6px 0}.ep-tabs a{box-sizing:border-box;min-height:30px;display:inline-flex;align-items:center;padding:3px 7px;font-size:12.5px;border-radius:7px}.ep-note{font-size:.82rem;padding:4px 8px}.ep-rows li{column-gap:8px;padding:4px 0}.ep-desc{flex:1 1 auto;font-size:.88rem}.ep-tail small{font-size:.78rem}.ep-sec{margin:9px 0}.ep-kpis{gap:2px 12px}.ep-topics{gap:4px}.ep-topics a{font-size:.78rem;padding:1px 8px}.ep-kpis strong{font-size:1.1rem}}';
export function isEkodiPolicyPath(path=''){return path===PREFIX||path.startsWith(PREFIX+'/')}
const json=(head,body,status=200)=>new Response(head?null:JSON.stringify(body),{status,headers:headers('application/json; charset=utf-8')});
const CONTENT_ROUNDS=6,CONTENT_BUDGET_MS=4000;
export async function loadContents(raw,{ctx,env,loadItem=loadCabinetItem,budgetMs=CONTENT_BUDGET_MS}={}){
 const ids=(Array.isArray(raw?.items)?raw.items:[]).filter(x=>x&&x.kind==='briefing'&&x.detail!==false&&/^\d{6,12}$/.test(String(x.id||''))).slice(0,CONTENT_ROUNDS).map(x=>String(x.id));
 if(!ids.length)return {status:'unavailable',rounds:0,items:[]};
 let timer;const deadline=new Promise(res=>{timer=setTimeout(()=>res('timeout'),budgetMs)});
 const settled=ids.map(id=>Promise.resolve().then(()=>loadItem(id,{ctx,env})).catch(()=>null));
 const results=await Promise.race([Promise.all(settled),deadline.then(()=>Promise.all(settled.map(p=>Promise.race([p,Promise.resolve(null)]))))]);clearTimeout(timer);
 const details=results.filter(Boolean);const items=projectContents(details);
 return {status:details.length===ids.length?'source_loaded':details.length?'partial':'unavailable',rounds:details.length,items};
}
// Last complete contents snapshot (edge cache, per colo). A fresh, complete snapshot for the same briefing rounds is served
// without touching korea.kr; an incomplete fresh load never replaces a complete one, which is shown with its own time instead.
const CONTENTS_KEY='https://ekodi.kr/__ekodi_policy/contents/v1',CONTENTS_FRESH_MS=30*60*1000,CONTENTS_KEEP_S=86400;
export const roundIds=raw=>(Array.isArray(raw?.items)?raw.items:[]).filter(x=>x&&x.kind==='briefing'&&x.detail!==false&&/^\d{6,12}$/.test(String(x.id||''))).slice(0,CONTENT_ROUNDS).map(x=>String(x.id));
// Scheduled snapshot (GitHub runner → R2 ekodi-storage/policy/contents-snapshot.json, read via the existing
// ekodi-storage binding TREND_SNAPSHOTS). Only complete collections are published, so a valid one is always whole.
export const CONTENTS_SNAPSHOT_SCHEMA='ekodi-policy-contents-snapshot/1',CONTENTS_SNAPSHOT_KEY='policy/contents-snapshot.json',CONTENTS_SNAPSHOT_MAX_AGE_MS=48*3600*1000;
let snapshotMemo={at:0,value:null};
export function resetPolicySnapshotForTest(){snapshotMemo={at:0,value:null}}
export async function readContentsSnapshot(env={},now=Date.now()){
 if(!env?.TREND_SNAPSHOTS?.get)return null;
 if(now-snapshotMemo.at<10*60*1000)return snapshotMemo.value;
 let value=null;
 try{const obj=await env.TREND_SNAPSHOTS.get(CONTENTS_SNAPSHOT_KEY);if(obj){const j=await obj.json();if(j?.schema===CONTENTS_SNAPSHOT_SCHEMA&&j.status==='source_loaded'&&Array.isArray(j.items)&&Array.isArray(j.ids)&&now-Date.parse(j.generatedAt)<CONTENTS_SNAPSHOT_MAX_AGE_MS)value=j}}catch{value=null}
 snapshotMemo={at:now,value};return value;
}
function edgeCache(){try{return globalThis.caches?.default||null}catch{return null}}
export async function loadContentsCached(raw,opts={}){const r=await loadContentsCachedRaw(raw,opts);return Array.isArray(r?.items)?{...r,items:reviseContents(r.items)}:r}
async function loadContentsCachedRaw(raw,{ctx,env,loadItem=loadCabinetItem,cache=edgeCache(),now=()=>Date.now(),budgetMs,snapshot}={}){
 const ids=roundIds(raw);
 const sched=snapshot===undefined?await readContentsSnapshot(env,now()):snapshot;
 // The scheduled snapshot wins whenever it covers the current rounds (or the list itself is unavailable).
 if(sched&&(!ids.length||sched.ids.join(',')===ids.join(',')))return {status:'source_loaded',rounds:sched.rounds,items:sched.items,cache:'snapshot',savedAt:sched.generatedAt,lawApi:sched.lawApi||null};
 let snap=null;
 try{const hit=cache&&await cache.match(CONTENTS_KEY);if(hit)snap=await hit.json()}catch{snap=null}
 const sameRounds=snap&&Array.isArray(snap.ids)&&snap.ids.join(',')===ids.join(',');
 if(snap&&sameRounds&&snap.contents?.status==='source_loaded'&&now()-snap.savedAt<CONTENTS_FRESH_MS)return {...snap.contents,cache:'hit',savedAt:new Date(snap.savedAt).toISOString()};
 const fresh=await loadContents(raw,{ctx,env,loadItem,budgetMs});
 if(fresh.status==='source_loaded'){
  if(cache){const body=JSON.stringify({ids,savedAt:now(),contents:fresh});const p=Promise.resolve(cache.put(CONTENTS_KEY,new Response(body,{headers:{'content-type':'application/json','cache-control':'public, max-age='+CONTENTS_KEEP_S}}))).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(p);else await p}
  return {...fresh,cache:'miss',savedAt:new Date(now()).toISOString()};
 }
 if(sched&&sched.rounds>=fresh.rounds)return {status:'source_loaded',rounds:sched.rounds,items:sched.items,cache:'last_complete',stale:true,savedAt:sched.generatedAt,freshAttempt:{status:fresh.status,rounds:fresh.rounds}};
 if(snap?.contents?.items?.length&&(snap.contents.rounds>=fresh.rounds))return {...snap.contents,cache:'last_complete',stale:!sameRounds,savedAt:new Date(snap.savedAt).toISOString(),freshAttempt:{status:fresh.status,rounds:fresh.rounds}};
 return {...fresh,cache:'none'};
}
export async function routeEkodiPolicy(request,env,ctx,{loadCabinet=loadCabinetList,loadItem=loadCabinetItem,cache=edgeCache(),now=()=>new Date()}={}){
 const u=new URL(request.url),head=request.method==='HEAD';
 if(!isEkodiPolicyPath(u.pathname))return null;
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
 const path=u.pathname.replace(/\/+$/,'')||PREFIX;
 if(path===PREFIX+'/app.css')return new Response(head?null:CSS,{headers:headers('text/css; charset=utf-8')});
 if(path===PREFIX+'/app.js')return new Response(head?null:JS,{headers:headers('text/javascript; charset=utf-8')});
 if(![PREFIX,PREFIX+'/api/sources',PREFIX+'/api/cabinet',PREFIX+'/api/status',PREFIX+'/api/contents'].includes(path))return new Response(head?null:'Not Found',{status:404,headers:headers('text/plain; charset=utf-8')});
 if(path===PREFIX+'/api/sources')return json(head,{sources:POLICY_SOURCES,statusLabels:SOURCE_STATUS_LABELS,stages:POLICY_STAGES,example:POLICY_EXAMPLE,pilots:POLICY_PILOTS,automaticCollection:POLICY_SOURCES.filter(s=>s.status==='auto_collected').map(s=>s.id)});
 const tab=TAB_IDS.has(u.searchParams.get('tab'))?u.searchParams.get('tab'):'overview';let cabinet={status:'unavailable',checkedAt:null,items:[]};
 const needsCabinet=true; // every tab panel ships in one page, so the cabinet list is always rendered
 let raw=null;if(!head&&needsCabinet)try{raw=await loadCabinet({ctx,env});cabinet=projectCabinet(raw)}catch{}
 let contents={status:'unavailable',rounds:0,items:[]};
 if(!head&&raw&&(path===PREFIX||path===PREFIX+'/api/contents'))try{contents=await loadContentsCached(raw,{ctx,env,loadItem,cache})}catch{}
 if(path===PREFIX+'/api/contents')return json(head,{...contents,topics:topicCounts(contents.items),classification:'keyword_rule_on_agenda_title',source:'korea.kr stateCouncil briefing'},head||contents.status!=='unavailable'?200:503);
 if(path===PREFIX+'/api/cabinet')return json(head,cabinet,head||cabinet.status!=='unavailable'?200:503);
 if(path===PREFIX+'/api/status'){const s=sourceSummary(cabinet.status);return json(head,{service:'policy',generatedAt:now().toISOString(),cabinet:{status:cabinet.status,checkedAt:cabinet.checkedAt,items:cabinet.items.length},sources:{total:s.total,auto_collected:s.auto_collected,directory_checked:s.directory_checked,link_only:s.link_only},verifiedExecutionTasks:0,progressFabricated:false})}
 return new Response(head?null:policyHtml(tab,cabinet,{q:u.searchParams.get('q')||'',group:u.searchParams.get('group')||'',contents,topic:u.searchParams.get('topic')||''}),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}
