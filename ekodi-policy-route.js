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
const sec=(title,inner,extra='')=>'<section class="ep-sec"><h3>'+esc(title)+(extra?' <small>'+extra+'</small>':'')+'</h3>'+inner+'</section>';
// One-line rows: name · description · state · date. Rows wrap only when the screen is too narrow, never truncate.
const row=(parts)=>'<li>'+parts.filter(Boolean).join('')+'</li>';
const name=(url,label)=>'<b class="ep-name">'+a(url,label)+'</b>';
const desc=t=>'<span class="ep-desc">'+esc(t)+'</span>';
const tail=t=>'<span class="ep-tail">'+t+'</span>';
function sourceRows(rows){if(!rows.length)return '<p class="ep-empty">조건에 맞는 정보원이 없습니다.</p>';return '<ul class="ep-rows">'+rows.map(s=>row([name(s.url,s.title),desc(s.group+' · '+s.scope),tail(badge(SOURCE_STATUS_LABELS[s.status]||s.status,s.status)+(s.degraded?' '+badge('수집 지연','warn'):'')+(s.checkedDate?' <small>'+esc(s.checkedDate)+' 확인</small>':''))])).join('')+'</ul>'}
function provenance(p){const v=[['원출처',a(p.sourceUrl,'원문')],['발행',esc(p.publishedDate||'미확인')],['수집',esc(p.collectedDate||'미확인')],['검증',esc(p.checkedDate||'미확인')],['상태',p.verification==='source_page_checked'?'원출처 확인':'확인필요'],['정정',p.corrections&&p.corrections.length?esc(p.corrections.join(' · ')):'없음']];return '<p class="ep-prov">'+v.map(([k,x])=>'<span><em>'+k+'</em> '+x+'</span>').join('')+'</p>'}
function videoCard(){const p=POLICY_EXAMPLE;return sec('대통령 공식 발표','<ul class="ep-rows">'+row([name(PRIMARY,p.title),desc(p.agency+' · '+p.publishedDate+' 공개 · 공식 발언(시행·예산·지원자격 증명 아님)'),tail(badge(STAGE_LABEL[p.stage],'stage')+' '+a(VIDEO,'유튜브(직접 검증 전)'))])+'</ul>'+provenance(p))}
function cabinetCards(c){const state=c.status==='source_loaded'?badge('자동 수집 정상','auto_collected'):c.status==='delayed'?badge('수집 지연','warn'):badge('수집 확인 필요','warn');return sec('최신 국무회의',(c.items.length?'<ul class="ep-rows">'+c.items.map(x=>row([name(x.sourceUrl,x.title),tail(badge(STAGE_LABEL[x.stage]||x.stage,'stage')+' <small>'+esc(x.publishedDate||'날짜 미확인')+'</small>')])).join('')+'</ul>':'<p class="ep-empty">목록을 불러오지 못했습니다. 공식 원문을 확인해 주세요.</p>')+'<p class="ep-meta">브리핑은 심의 사실이며 시행 여부는 별도 근거가 필요합니다 · '+a('/cabinet','국무회의 전체 이력')+'</p>',state+(c.checkedAt?' '+esc(c.checkedAt.slice(0,16).replace('T',' '))+' UTC':''))}
function stageLegend(){return sec('정책 추진단계','<p class="ep-chips">'+POLICY_STAGES.map(s=>badge(s.label,'stage')).join('')+'</p><p class="ep-meta">단계마다 필요한 근거가 다릅니다. 발언을 시행으로, 계획을 확정 예산으로 표시하지 않습니다.</p>')}
function statusPanel(sum){return sec('공식 정보원 연결 상태','<p class="ep-kpis"><span><strong>'+sum.total+'</strong> 등록</span><span><strong>'+sum.auto_collected+'</strong> 자동 수집 작동</span><span><strong>'+sum.directory_checked+'</strong> 출처 페이지 확인</span><span><strong>'+sum.link_only+'</strong> 원문 링크만</span></p><p class="ep-meta">원문 링크만 연결된 정보원은 자동 수집되지 않으며, 공식 API·RSS·이용약관 확인 후 순차 연동합니다.</p>')}
function pilotCards(){return sec('우선 실증','<ul class="ep-rows">'+POLICY_PILOTS.map(p=>row([name(p.path,p.title),desc(p.scope),tail(badge('실증 준비','warn')+' <small>실행 결과 미확인</small>')])).join('')+'</ul>')}
function partnerCards(){return sec('연계 에코디 서비스','<ul class="ep-rows">'+POLICY_PARTNERS.map(p=>row([name(p.path,p.title),desc(p.role)])).join('')+'</ul><p class="ep-meta">화면 연결 안내입니다. 사이트 AI 간 자동 실행과제 전달은 아직 연결되지 않았습니다.</p>')}
function searchForm(q,group){const groups=[...new Set(POLICY_SOURCES.map(s=>s.group))];return '<form class="ep-search" method="get" action="/policy" role="search"><input type="hidden" name="tab" value="overview"><input type="search" name="q" value="'+esc(q)+'" maxlength="60" aria-label="정보원 검색" placeholder="정보원 검색 (예: 법령, 지원, 무안)"><select name="group" aria-label="분류"><option value="">전체 분류</option>'+groups.map(g=>'<option value="'+esc(g)+'"'+(g===group?' selected':'')+'>'+esc(g)+'</option>').join('')+'</select><button type="submit">조회</button></form>'}
function flowCard(title,steps,note){return sec(title,'<p class="ep-chips">'+steps.map((s,i)=>'<span class="ep-step">'+(i+1)+'. '+esc(s)+'</span>').join('')+'</p><p class="ep-empty">'+esc(note)+'</p>')}
const info=(title,lines)=>sec(title,'<ul class="ep-lines">'+lines.map(l=>'<li>'+l+'</li>').join('')+'</ul>');
function panelBody(tab,sum,cabinet,q,group){
 const by=t=>sum.rows.filter(s=>GROUPS[t].includes(s.group));
 switch(tab){
  case 'overview':return statusPanel(sum)+videoCard()+cabinetCards(cabinet)+stageLegend()+pilotCards()+sec('정책정보원',searchForm(q,group)+sourceRows(filterSources(sum.rows,{q,group})))+partnerCards();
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
export function policyHtml(tab='overview',cabinet={status:'unavailable',items:[]},{q='',group=''}={}){
 if(!TAB_IDS.has(tab))tab='overview';
 const groupOk=POLICY_SOURCES.some(s=>s.group===group)?group:'';
 const sum=sourceSummary(cabinet.status);
 const nav=POLICY_TABS.map(t=>'<a role="tab" id="ep-tab-'+t.id+'" href="/policy?tab='+t.id+'" data-tab="'+t.id+'" aria-controls="ep-panel-'+t.id+'" aria-selected="'+(t.id===tab)+'"'+(t.id===tab?' aria-current="page"':' tabindex="-1"')+'>'+esc(t.label)+'</a>').join('');
 const panels=POLICY_TABS.map(t=>'<div class="ep-panel" role="tabpanel" id="ep-panel-'+t.id+'" aria-labelledby="ep-tab-'+t.id+'" data-panel="'+t.id+'"'+(t.id===tab?'':' hidden')+'>'+panelBody(t.id,sum,cabinet,q,groupOk)+'</div>').join('');
 const title=POLICY_TABS.find(t=>t.id===tab).label;
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>에코디정책 | '+esc(title)+'</title><meta name="description" content="국가·지방자치단체·국제기구 정책을 원출처와 추진단계로 구분해 안내하는 독립 정책정보 플랫폼"><link rel="canonical" href="https://ekodi.kr/policy'+(tab==='overview'?'':'?tab='+tab)+'"><link rel="stylesheet" href="/policy/app.css"><script src="/policy/app.js" defer></script></head><body><main class="ep-wrap" id="ep-main"><header class="ep-hero"><h1>에코디정책 <span>EKODI POLICY</span></h1><p>정책을 읽고, 미래를 설계하고, 현장을 변화시키다. <small>독립 정책정보 안내 · 정부 공식 홈페이지 아님 · 특정 정당·인물 홍보 없음</small></p></header><nav class="ep-tabs" role="tablist" aria-label="에코디정책 메뉴">'+nav+'</nav><p class="ep-note">공식 발언·검토·계획·예산·법령·시행·공고·성과·에코디 제안은 별개의 근거이며, 링크 안내는 지원 자격이나 성과의 검증이 아닙니다.</p>'+panels+'<footer class="ep-meta">정치적 중립 · 원문 연결 · 정정 및 최신성 표시 · 개인 정치성향 수집 없음</footer></main></body></html>';
}
// Progressive enhancement: tabs switch in place (no reload) and keep a shareable ?tab= address; without JS the links still work.
const JS="(()=>{const nav=document.querySelector('.ep-tabs');if(!nav)return;const tabs=[...nav.querySelectorAll('[data-tab]')];const show=(id,push)=>{let hit=false;tabs.forEach(t=>{const on=t.dataset.tab===id;hit=hit||on;t.setAttribute('aria-selected',on);if(on){t.setAttribute('aria-current','page');t.removeAttribute('tabindex')}else{t.removeAttribute('aria-current');t.setAttribute('tabindex','-1')}});if(!hit)return false;document.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==id});const cur=tabs.find(t=>t.dataset.tab===id);document.title='에코디정책 | '+cur.textContent;if(push){const u=new URL(location.href);u.search=id==='overview'?'':'?tab='+id;history.pushState({tab:id},'',u)}cur.scrollIntoView({block:'nearest',inline:'nearest'});return true};nav.addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(!t||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;if(show(t.dataset.tab,true))e.preventDefault()});nav.addEventListener('keydown',e=>{const i=tabs.indexOf(document.activeElement);if(i<0)return;const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(!k)return;e.preventDefault();const n=tabs[(i+k+tabs.length)%tabs.length];n.focus();show(n.dataset.tab,true)});addEventListener('popstate',()=>show(new URL(location.href).searchParams.get('tab')||'overview',false))})();";
const CSS='.ep-wrap{max-width:1200px;margin:0 auto;padding:12px 16px 32px;font-family:system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#172a40;line-height:1.5;word-break:keep-all;overflow-wrap:anywhere}.ep-hero{background:linear-gradient(135deg,#132b44,#24496b);color:#fff;border-radius:12px;padding:14px 18px}.ep-hero h1{font-size:1.6rem;margin:0}.ep-hero h1 span{font-size:.8rem;letter-spacing:.08em;color:#cfe0ef;font-weight:500;margin-left:6px}.ep-hero p{margin:.25em 0 0}.ep-hero small{color:#dbe5ef;margin-left:6px}.ep-tabs{position:sticky;top:var(--ekodi-shell-header-height,0px);z-index:5;display:flex;flex-wrap:wrap;gap:4px;margin:10px 0 8px;padding:6px 0;background:#fff;border-bottom:1px solid #d6e0ea}.ep-tabs a{flex:0 0 auto;border:1px solid #b7c5d5;border-radius:7px;padding:5px 10px;color:#15344e;text-decoration:none;white-space:nowrap;font-size:.92rem}.ep-tabs a[aria-selected=true]{background:#17334d;color:#fff;border-color:#17334d}.ep-sec{margin:12px 0}.ep-sec h3{font-size:1.05rem;margin:0 0 6px;padding-bottom:4px;border-bottom:1px solid #e1e8ef}.ep-sec h3 small{font-weight:400;font-size:.8rem;color:#4b5f72}.ep-rows{list-style:none;margin:0;padding:0}.ep-rows li{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:14px;row-gap:2px;padding:6px 2px;border-bottom:1px dashed #e1e8ef}.ep-name{flex:0 0 auto;font-weight:600}.ep-desc{flex:1 1 280px;min-width:0;color:#33475b}.ep-tail{flex:0 0 auto;margin-left:auto;white-space:nowrap}.ep-tail small,.ep-meta{color:#4b5f72;font-size:.85rem}.ep-meta{margin:6px 0}.ep-note{border-left:3px solid #496c8e;padding:6px 10px;background:#f1f5f8;margin:8px 0;font-size:.92rem}.ep-empty{color:#5b4a1d;background:#fbf6e8;border-radius:7px;padding:6px 10px;margin:6px 0}.ep-badge{display:inline-block;border-radius:999px;padding:1px 8px;font-size:.78rem;background:#e8eef4;color:#1f3d5a;white-space:nowrap}.ep-auto_collected{background:#e3f4ea;color:#185c36}.ep-directory_checked{background:#e6eefb;color:#1d4580}.ep-link_only{background:#f0f0f0;color:#444}.ep-warn{background:#fdf0dc;color:#7a4b06}.ep-stage{background:#efe9f8;color:#4b2f7a}.ep-chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.ep-step{border:1px solid #cdd8e3;border-radius:7px;padding:2px 8px;font-size:.88rem;white-space:nowrap}.ep-kpis{display:flex;flex-wrap:wrap;gap:6px 20px;margin:2px 0}.ep-kpis span{white-space:nowrap;color:#33475b}.ep-kpis strong{font-size:1.35rem;color:#172a40;margin-right:2px}.ep-prov{display:flex;flex-wrap:wrap;gap:4px 16px;margin:4px 0 0;font-size:.85rem}.ep-prov span{white-space:nowrap}.ep-prov em{font-style:normal;color:#4b5f72}.ep-lines{margin:0;padding-left:18px}.ep-lines li{margin:4px 0}.ep-search{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.ep-search input{flex:1 1 240px;min-width:0}.ep-search input,.ep-search select{font:inherit;padding:6px 8px;border:1px solid #b7c5d5;border-radius:7px}.ep-search button{font:inherit;padding:6px 14px;border:0;border-radius:7px;background:#17334d;color:#fff}.ep-wrap a:focus-visible,.ep-search :focus-visible{outline:3px solid #ad6515;outline-offset:2px}.ep-wrap footer{margin-top:16px}@media(max-width:760px){.ep-wrap{padding:4px 6px 20px;line-height:1.42}.ep-hero{padding:10px 12px}.ep-hero h1{font-size:1.3rem}.ep-hero small{display:block;margin:2px 0 0}.ep-tabs{position:static;gap:3px;padding:2px 0 6px;margin:6px 0}.ep-tabs a{padding:3px 6px;font-size:.8rem;border-radius:6px}.ep-note{font-size:.82rem;padding:4px 8px}.ep-rows li{column-gap:8px;padding:4px 0}.ep-desc{flex:1 1 auto;font-size:.88rem}.ep-tail small{font-size:.78rem}.ep-sec{margin:9px 0}.ep-kpis{gap:2px 12px}.ep-kpis strong{font-size:1.1rem}}';
export function isEkodiPolicyPath(path=''){return path===PREFIX||path.startsWith(PREFIX+'/')}
const json=(head,body,status=200)=>new Response(head?null:JSON.stringify(body),{status,headers:headers('application/json; charset=utf-8')});
export async function routeEkodiPolicy(request,env,ctx,{loadCabinet=loadCabinetList,now=()=>new Date()}={}){
 const u=new URL(request.url),head=request.method==='HEAD';
 if(!isEkodiPolicyPath(u.pathname))return null;
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
 const path=u.pathname.replace(/\/+$/,'')||PREFIX;
 if(path===PREFIX+'/app.css')return new Response(head?null:CSS,{headers:headers('text/css; charset=utf-8')});
 if(path===PREFIX+'/app.js')return new Response(head?null:JS,{headers:headers('text/javascript; charset=utf-8')});
 if(![PREFIX,PREFIX+'/api/sources',PREFIX+'/api/cabinet',PREFIX+'/api/status'].includes(path))return new Response(head?null:'Not Found',{status:404,headers:headers('text/plain; charset=utf-8')});
 if(path===PREFIX+'/api/sources')return json(head,{sources:POLICY_SOURCES,statusLabels:SOURCE_STATUS_LABELS,stages:POLICY_STAGES,example:POLICY_EXAMPLE,pilots:POLICY_PILOTS,automaticCollection:POLICY_SOURCES.filter(s=>s.status==='auto_collected').map(s=>s.id)});
 const tab=TAB_IDS.has(u.searchParams.get('tab'))?u.searchParams.get('tab'):'overview';let cabinet={status:'unavailable',checkedAt:null,items:[]};
 const needsCabinet=true; // every tab panel ships in one page, so the cabinet list is always rendered
 if(!head&&needsCabinet)try{cabinet=projectCabinet(await loadCabinet({ctx,env}))}catch{}
 if(path===PREFIX+'/api/cabinet')return json(head,cabinet,head||cabinet.status!=='unavailable'?200:503);
 if(path===PREFIX+'/api/status'){const s=sourceSummary(cabinet.status);return json(head,{service:'policy',generatedAt:now().toISOString(),cabinet:{status:cabinet.status,checkedAt:cabinet.checkedAt,items:cabinet.items.length},sources:{total:s.total,auto_collected:s.auto_collected,directory_checked:s.directory_checked,link_only:s.link_only},verifiedExecutionTasks:0,progressFabricated:false})}
 return new Response(head?null:policyHtml(tab,cabinet,{q:u.searchParams.get('q')||'',group:u.searchParams.get('group')||''}),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}
