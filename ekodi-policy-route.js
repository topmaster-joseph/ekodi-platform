// EKODI POLICY (#12258): public, read-only policy intelligence portal at https://ekodi.kr/policy.
// Registered as a canonical service under CAPABILITY-BEFORE-SERVICE-001 (config/service-creation-evidence.json#policy).
// Reuses the existing cabinet adapter; grants no external write, user profiling, political targeting or AI authority.
// Honesty rules: link-only sources are never shown as automatically collected, unverified execution has no progress value,
// and public-policy facts are kept apart from EKODI's own value review.
import { loadCabinetList } from './cabinet-council-route.js';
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
export const POLICY_TABS=Object.freeze([['overview','종합 대시보드'],['government','대통령·정부'],['legislation','국회·법령'],['national','국가정책'],['local','지역정책'],['international','국제정책'],['research','정책연구'],['studio','정책제안 스튜디오'],['support','지원사업'],['action','정책실행'],['evaluation','정책평가'],['internal','에코디정책'],['my','마이페이지']].map(([id,label])=>Object.freeze({id,label})));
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
function sourceCards(rows){if(!rows.length)return '<p class="ep-empty">조건에 맞는 정보원이 없습니다.</p>';return '<div class="ep-grid">'+rows.map(s=>'<article class="ep-card"><p class="ep-meta">'+esc(s.group)+' · '+badge(SOURCE_STATUS_LABELS[s.status]||s.status,s.status)+(s.degraded?' '+badge('수집 지연','warn'):'')+'</p><h3>'+a(s.url,s.title)+'</h3><p>'+esc(s.scope)+'</p>'+(s.checkedDate?'<p class="ep-meta">최종 확인 '+esc(s.checkedDate)+'</p>':'')+'</article>').join('')+'</div>'}
function provenance(p){return '<dl class="ep-prov"><div><dt>원출처</dt><dd>'+a(p.sourceUrl,'원문 보기')+'</dd></div><div><dt>발행일</dt><dd>'+esc(p.publishedDate||'미확인')+'</dd></div><div><dt>수집일</dt><dd>'+esc(p.collectedDate||'미확인')+'</dd></div><div><dt>최종 검증일</dt><dd>'+esc(p.checkedDate||'미확인')+'</dd></div><div><dt>검증상태</dt><dd>'+(p.verification==='source_page_checked'?'원출처 확인':'확인필요')+'</dd></div><div><dt>정정이력</dt><dd>'+(p.corrections&&p.corrections.length?esc(p.corrections.join(' · ')):'없음')+'</dd></div></dl>'}
function videoCard(){const p=POLICY_EXAMPLE;return '<section class="ep-card ep-feature"><p class="ep-meta">'+badge(STAGE_LABEL[p.stage],'stage')+' '+esc(p.agency)+' · '+esc(p.publishedDate)+' 공개 · '+esc(p.eventDate)+' 촬영</p><h2>'+esc(p.title)+'</h2><p>공식 정책 설명 발언입니다. 법령 시행·예산 확정·지원 자격을 증명하지 않습니다.</p><p>'+a(PRIMARY,'청와대 공식 영상·자막')+' · '+a(VIDEO,'이용자가 제공한 유튜브 영상(직접 검증 전)')+'</p>'+provenance(p)+'</section>'}
function cabinetCards(c){return '<section><h2>최신 국무회의</h2><p class="ep-meta">'+(c.status==='source_loaded'?badge('자동 수집 정상','auto_collected'):c.status==='delayed'?badge('수집 지연 · 마지막 정상 목록','warn'):badge('수집 상태 확인 필요','warn'))+(c.checkedAt?' 수집 '+esc(c.checkedAt):'')+'</p>'+(c.items.length?'<ul class="ep-list">'+c.items.map(x=>'<li>'+a(x.sourceUrl,x.title)+' <small>'+badge(STAGE_LABEL[x.stage]||x.stage,'stage')+' '+esc(x.publishedDate||'날짜 미확인')+' · 시행 여부는 별도 근거 필요</small></li>').join('')+'</ul>':'<p>목록을 불러오지 못했습니다. 공식 원문을 확인해 주세요.</p>')+'<p>'+a('/cabinet','에코디 국무회의 전체 이력')+'</p></section>'}
function stageLegend(){return '<section><h2>정책 추진단계 구분</h2><p class="ep-meta">단계마다 필요한 근거가 다릅니다. 발언을 시행으로, 계획을 확정 예산으로 표시하지 않습니다.</p><ul class="ep-stages">'+POLICY_STAGES.map(s=>'<li>'+badge(s.label,'stage')+'</li>').join('')+'</ul></section>'}
function statusPanel(sum){return '<section><h2>공식 정보원 연결 상태</h2><div class="ep-kpis"><div><strong>'+sum.total+'</strong><span>등록 정보원</span></div><div><strong>'+sum.auto_collected+'</strong><span>자동 수집 작동</span></div><div><strong>'+sum.directory_checked+'</strong><span>출처 페이지 확인</span></div><div><strong>'+sum.link_only+'</strong><span>원문 링크만</span></div></div><p class="ep-meta">원문 링크만 연결된 정보원은 자동 수집되지 않습니다. 공식 API·RSS·이용약관 확인 후 순차 연동합니다.</p></section>'}
function pilotCards(){return '<section><h2>우선 실증</h2><div class="ep-grid">'+POLICY_PILOTS.map(p=>'<article class="ep-card"><p class="ep-meta">'+badge('실증 준비','warn')+'</p><h3>'+a(p.path,p.title)+'</h3><p>'+esc(p.scope)+'</p><p class="ep-meta">실행 결과 미확인 · 진행률 미표시</p></article>').join('')+'</div></section>'}
function partnerCards(){return '<section><h2>연계 에코디 서비스</h2><div class="ep-grid">'+POLICY_PARTNERS.map(p=>'<article class="ep-card"><h3>'+a(p.path,p.title)+'</h3><p>'+esc(p.role)+'</p></article>').join('')+'</div><p class="ep-meta">화면 연결 안내입니다. 사이트 AI 간 자동 실행과제 전달은 아직 연결되지 않았습니다.</p></section>'}
function searchForm(tab,q,group){const groups=[...new Set(POLICY_SOURCES.map(s=>s.group))];return '<form class="ep-search" method="get" action="/policy" role="search"><input type="hidden" name="tab" value="'+esc(tab)+'"><label><span>정보원 검색</span><input type="search" name="q" value="'+esc(q)+'" maxlength="60" placeholder="예: 법령, 지원, 무안"></label><label><span>분류</span><select name="group"><option value="">전체</option>'+groups.map(g=>'<option value="'+esc(g)+'"'+(g===group?' selected':'')+'>'+esc(g)+'</option>').join('')+'</select></label><button type="submit">조회</button></form>'}
function flowCard(title,steps,note){return '<section class="ep-card"><h2>'+esc(title)+'</h2><ol class="ep-flow">'+steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol><p class="ep-empty">'+esc(note)+'</p></section>'}
export function policyHtml(tab='overview',cabinet={status:'unavailable',items:[]},{q='',group=''}={}){
 if(!TAB_IDS.has(tab))tab='overview';
 const groupOk=POLICY_SOURCES.some(s=>s.group===group)?group:'';
 const sum=sourceSummary(cabinet.status);
 const nav=POLICY_TABS.map(t=>'<a href="/policy?tab='+t.id+'"'+(t.id===tab?' aria-current="page"':'')+'>'+esc(t.label)+'</a>').join('');
 const title=POLICY_TABS.find(t=>t.id===tab).label;
 let body='';
 if(tab==='overview')body+=statusPanel(sum)+videoCard()+cabinetCards(cabinet)+stageLegend()+pilotCards()+'<section><h2>정책정보원</h2>'+searchForm(tab,q,groupOk)+sourceCards(filterSources(sum.rows,{q,group:groupOk}))+'</section>'+partnerCards();
 else if(tab==='government')body+=videoCard()+cabinetCards(cabinet)+'<section><h2>정부 원출처</h2>'+sourceCards(sum.rows.filter(s=>GROUPS.government.includes(s.group)))+'</section>';
 else if(tab==='local')body+=pilotCards()+'<section><h2>지역 원출처</h2>'+sourceCards(sum.rows.filter(s=>GROUPS.local.includes(s.group)))+'</section>';
 else if(tab==='support')body+='<section class="ep-card"><h2>지원사업 찾기</h2><p>공고 탐색은 에코디 기회AI에서 제공합니다. 신청 자격과 마감일은 반드시 공고 원문에서 확인하세요.</p><p>'+a('/support/','에코디 기회AI 열기')+'</p></section><section><h2>지원사업 원출처</h2>'+sourceCards(sum.rows.filter(s=>GROUPS.support.includes(s.group)))+'</section>';
 else if(tab==='research')body+='<section class="ep-card"><h2>정책연구</h2><p>공식 통계와 연구자료만 인용합니다. AI가 통계값이나 연구결과를 만들어 내지 않도록 원출처가 없는 수치는 표시하지 않습니다.</p><p>'+a('/stats','에코디통계')+' · '+a('/trend','에코디트렌드')+' · '+a('/lab/','에코디연구소')+'</p></section><section><h2>연구·평가 원출처</h2>'+sourceCards(sum.rows.filter(s=>GROUPS.research.includes(s.group)))+'</section>';
 else if(GROUPS[tab])body+='<section><h2>'+esc(title)+' 원출처</h2>'+sourceCards(sum.rows.filter(s=>GROUPS[tab].includes(s.group)))+'</section>';
 if(tab==='legislation')body+='<p class="ep-note">국회 의안·입법예고·법령 자동 수집은 공식 오픈API 이용 승인 후 연결합니다. 현재는 원문 링크만 제공합니다.</p>';
 if(tab==='studio')body+='<section class="ep-card"><h2>정책제안 스튜디오</h2><p>국가정책 제안서, 지역발전계획서, 주민제안사업 계획서, 도시재생사업 제안서, 소상공인 지원사업 신청서, 교육사업 제안서 등은 기존 에코디 제안서 작업실에서 작성합니다.</p><p>'+a('/proposal/','제안서 작업실 열기')+'</p><p class="ep-meta">공식 기관 제출·대외 발송은 자동화하지 않으며 기존 승인 절차를 따릅니다. 구글 문서 연동 공동검토는 준비 중입니다.</p></section>';
 if(tab==='action')body+=flowCard('정책실행 흐름',['정책 발견','관련성 분석','실행과제 도출','담당 사이트·AI 지정','실행계획 수립','권한·승인 확인','실행','성과 측정','후속 개선'],'현재 확인된 실행과제 0건 · 임의의 진행률을 표시하지 않습니다.');
 if(tab==='evaluation')body+=flowCard('정책평가 항목',['목표','지표','일정','예산','담당자','추진현황','실제 성과','미해결 문제','개선계획'],'확인된 실적 근거가 등록되기 전까지 평가값을 표시하지 않습니다.');
 if(tab==='internal')body+='<section class="ep-card"><h2>에코디 자체 정책</h2><p>에코디헌법·운영원칙·사이트별 규정·개인정보 및 AI 운영정책은 외부 공공정책과 저장구조·권한을 분리해 관리합니다. 내부 자료는 권한 확인 후에만 제공하며, 일반 서비스 AI는 헌법과 보호된 정책을 변경할 수 없습니다.</p><p class="ep-meta">에클레시아·코이노니아·디아스포라·희년의 가치 평가는 에코디 내부 사업 평가에만 사용하며, 외부 정책의 사실 분석과 구분합니다.</p></section>';
 if(tab==='my')body+='<section class="ep-card"><h2>마이페이지</h2><p>에코디ID로 로그인하면 내 에코디에서 이용할 수 있습니다. 정책 저장·알림 기능은 준비 중이며 실제 작동 전에는 버튼을 제공하지 않습니다.</p><p>'+a('/my/','내 에코디')+'</p></section>';
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>에코디정책 | '+esc(title)+'</title><meta name="description" content="국가·지방자치단체·국제기구 정책을 원출처와 추진단계로 구분해 안내하는 독립 정책정보 플랫폼"><link rel="canonical" href="https://ekodi.kr/policy'+(tab==='overview'?'':'?tab='+tab)+'"><link rel="stylesheet" href="/policy/app.css"></head><body><main class="ep-wrap" id="ep-main"><header class="ep-hero"><p class="ep-kicker">EKODI POLICY · Policy Intelligence &amp; Action</p><h1>에코디정책</h1><p>정책을 읽고, 미래를 설계하고, 현장을 변화시키다.</p><p class="ep-meta">독립적인 정책정보 안내 · 정부 공식 홈페이지가 아닙니다 · 특정 정당·인물 홍보 없음</p></header><nav class="ep-tabs" aria-label="에코디정책 메뉴">'+nav+'</nav><h2 class="ep-title">'+esc(title)+'</h2><p class="ep-note">공식 발언·검토·계획·예산·법령·시행·공고·성과·에코디 제안은 별개의 근거입니다. 링크 안내는 지원 자격이나 정책 성과를 검증했다는 뜻이 아닙니다.</p>'+body+'<footer class="ep-meta">정치적 중립 · 원문 연결 · 정정 및 최신성 표시 · 개인 정치성향 수집 없음 · 공유 주소 '+esc('https://ekodi.kr/policy'+(tab==='overview'?'':'?tab='+tab))+'</footer></main></body></html>';
}
const CSS='.ep-wrap{max-width:1120px;margin:0 auto;padding:16px 14px 36px;font-family:system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#172a40;line-height:1.55;word-break:keep-all;overflow-wrap:anywhere}.ep-hero{background:linear-gradient(135deg,#132b44,#24496b);color:#fff;border-radius:14px;padding:22px}.ep-hero h1{font-size:2rem;margin:0}.ep-hero p{margin:.3em 0}.ep-kicker{letter-spacing:.06em;font-size:.8rem;color:#cfe0ef}.ep-hero .ep-meta{color:#e1e9f2}.ep-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}.ep-tabs a{border:1px solid #b7c5d5;border-radius:8px;padding:7px 11px;color:#15344e;text-decoration:none;white-space:nowrap}.ep-tabs a[aria-current]{background:#17334d;color:#fff;border-color:#17334d}.ep-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px}.ep-card{border:1px solid #cdd8e3;border-radius:10px;padding:14px;background:#fff;min-width:0}.ep-feature{border-color:#8fa9c2}.ep-card h3,.ep-card h2{margin:.2em 0}.ep-card p{margin:.4em 0}.ep-meta{color:#4b5f72;font-size:.86rem}.ep-note{border-left:3px solid #496c8e;padding:8px 12px;background:#f1f5f8}.ep-empty{color:#5b4a1d;background:#fbf6e8;border-radius:8px;padding:8px 10px}.ep-list{padding-left:20px}.ep-list li{margin:.45em 0}.ep-list small{display:block;color:#4b5f72}.ep-badge{display:inline-block;border-radius:999px;padding:1px 8px;font-size:.78rem;background:#e8eef4;color:#1f3d5a}.ep-auto_collected{background:#e3f4ea;color:#185c36}.ep-directory_checked{background:#e6eefb;color:#1d4580}.ep-link_only{background:#f0f0f0;color:#444}.ep-warn{background:#fdf0dc;color:#7a4b06}.ep-stage{background:#efe9f8;color:#4b2f7a}.ep-stages{display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0}.ep-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:8px}.ep-kpis div{border:1px solid #cdd8e3;border-radius:10px;padding:10px;background:#fff;text-align:center}.ep-kpis strong{display:block;font-size:1.5rem}.ep-kpis span{font-size:.85rem;color:#4b5f72}.ep-prov{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:6px 12px;margin:.6em 0 0;font-size:.86rem}.ep-prov dt{color:#4b5f72}.ep-prov dd{margin:0}.ep-search{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin:8px 0 12px}.ep-search label{display:flex;flex-direction:column;font-size:.85rem;flex:1 1 160px;min-width:0}.ep-search input,.ep-search select{font:inherit;padding:7px;border:1px solid #b7c5d5;border-radius:8px;min-width:0}.ep-search button{font:inherit;padding:8px 14px;border:0;border-radius:8px;background:#17334d;color:#fff}.ep-flow{padding-left:22px}.ep-wrap a:focus-visible,.ep-search :focus-visible{outline:3px solid #ad6515;outline-offset:3px}.ep-wrap section{margin:15px 0}.ep-wrap footer{margin-top:20px}@media(max-width:760px){.ep-wrap{padding:6px 6px 22px;line-height:1.45}.ep-hero{padding:13px}.ep-hero h1{font-size:1.5rem}.ep-tabs{gap:4px}.ep-tabs a{padding:5px 8px;font-size:.86rem}.ep-card{padding:10px}.ep-wrap section{margin:11px 0}}';
export function isEkodiPolicyPath(path=''){return path===PREFIX||path.startsWith(PREFIX+'/')}
const json=(head,body,status=200)=>new Response(head?null:JSON.stringify(body),{status,headers:headers('application/json; charset=utf-8')});
export async function routeEkodiPolicy(request,env,ctx,{loadCabinet=loadCabinetList,now=()=>new Date()}={}){
 const u=new URL(request.url),head=request.method==='HEAD';
 if(!isEkodiPolicyPath(u.pathname))return null;
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
 const path=u.pathname.replace(/\/+$/,'')||PREFIX;
 if(path===PREFIX+'/app.css')return new Response(head?null:CSS,{headers:headers('text/css; charset=utf-8')});
 if(![PREFIX,PREFIX+'/api/sources',PREFIX+'/api/cabinet',PREFIX+'/api/status'].includes(path))return new Response(head?null:'Not Found',{status:404,headers:headers('text/plain; charset=utf-8')});
 if(path===PREFIX+'/api/sources')return json(head,{sources:POLICY_SOURCES,statusLabels:SOURCE_STATUS_LABELS,stages:POLICY_STAGES,example:POLICY_EXAMPLE,pilots:POLICY_PILOTS,automaticCollection:POLICY_SOURCES.filter(s=>s.status==='auto_collected').map(s=>s.id)});
 const tab=TAB_IDS.has(u.searchParams.get('tab'))?u.searchParams.get('tab'):'overview';let cabinet={status:'unavailable',checkedAt:null,items:[]};
 const needsCabinet=path!==PREFIX||['overview','government'].includes(tab);
 if(!head&&needsCabinet)try{cabinet=projectCabinet(await loadCabinet({ctx,env}))}catch{}
 if(path===PREFIX+'/api/cabinet')return json(head,cabinet,head||cabinet.status!=='unavailable'?200:503);
 if(path===PREFIX+'/api/status'){const s=sourceSummary(cabinet.status);return json(head,{service:'policy',generatedAt:now().toISOString(),cabinet:{status:cabinet.status,checkedAt:cabinet.checkedAt,items:cabinet.items.length},sources:{total:s.total,auto_collected:s.auto_collected,directory_checked:s.directory_checked,link_only:s.link_only},verifiedExecutionTasks:0,progressFabricated:false})}
 return new Response(head?null:policyHtml(tab,cabinet,{q:u.searchParams.get('q')||'',group:u.searchParams.get('group')||''}),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}
