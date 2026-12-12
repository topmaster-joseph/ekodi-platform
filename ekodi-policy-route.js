// EKODI POLICY: read-only public projection candidate. Not registered or routed yet.
// Reuse cabinet data without granting any external write, user profile or AI authority.
import { loadCabinetList } from './cabinet-council-route.js';
export const POLICY_ROUTE='ekodi-policy';
const PREFIX='/policy';
const CHECKED='2026-12-13';
const VIDEO='https://www.youtube.com/watch?v=QqhKk7GjR00';
const PRIMARY='https://www.president.go.kr/videos/jCj5WAqC';
const SOURCE_ROWS=[
 ['president','정부','청와대','https://www.president.go.kr/','공식 연설·영상·브리핑','directory_checked'],
 ['cabinet','정부','국무회의 브리핑','https://www.korea.kr/briefing/stateCouncilList.do','심의·의결 자료','directory_checked'],
 ['evaluation','평가','정부업무평가포털','https://www.evaluation.go.kr/web/index.do','국정과제·추진실적','directory_checked'],
 ['korea','정부','정책브리핑','https://www.korea.kr/','정부 정책·보도자료','link_only'],
 ['ktv','정부','KTV 국민방송','https://www.ktv.go.kr/','공개 영상·업무보고','link_only'],
 ['assembly','입법','국회','https://www.assembly.go.kr/','입법·의안','link_only'],
 ['law','입법','국가법령정보센터','https://www.law.go.kr/','법령 원문·시행일','link_only'],
 ['budget','평가','열린재정','https://www.openfiscaldata.go.kr/','예산·결산','link_only'],
 ['statistics','평가','국가통계포털','https://kosis.kr/','공식 통계','link_only'],
 ['data','연구','공공데이터포털','https://www.data.go.kr/','공공데이터','link_only'],
 ['kdi','연구','KDI','https://www.kdi.re.kr/','정책연구','link_only'],
 ['bizinfo','지원','기업마당','https://www.bizinfo.go.kr/','기업지원 공고','link_only'],
 ['startup','지원','K-Startup','https://www.k-startup.go.kr/','창업지원 공고','link_only'],
 ['jeonnam','지역','전라남도','https://www.jeonnam.go.kr/','도정·공고','link_only'],
 ['muan','지역','무안군','https://www.muan.go.kr/','군정·공고','link_only'],
 ['mokpo','지역','목포시','https://www.mokpo.go.kr/','시정·공고','link_only'],
 ['oecd','국제','OECD','https://www.oecd.org/','국제 비교·통계','link_only'],
 ['un','국제','UN','https://www.un.org/','국제기구 공개자료','link_only']
];
export const POLICY_SOURCES=Object.freeze(SOURCE_ROWS.map(([id,group,title,url,scope,status])=>Object.freeze({id,group,title,url,scope,status,checkedDate:status==='directory_checked'?CHECKED:null})));
export const POLICY_EXAMPLE=Object.freeze({id:'presidential-y-2',title:'대통령의 Y 2회 도약',kind:'official_statement',stage:'announcement',publishedDate:'2026-12-10',eventDate:'2026-12-09',sourceUrl:PRIMARY,videoUrl:VIDEO,checkedDate:CHECKED,videoVerification:'user_supplied_link',actualImplementationVerified:false,applicationEligibilityVerified:false});
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const CABINET_HOST='www.korea.kr';
function cabinetLink(v){try{const u=new URL(v);if(u.protocol!=='https:'||u.hostname!==CABINET_HOST||u.username||u.password||u.port||!['/briefing/stateCouncilView.do','/briefing/stateCouncilList.do'].includes(u.pathname))return null;return u.href}catch{return null}}
export function projectCabinet(raw={}){
 const items=(Array.isArray(raw.items)?raw.items:[]).filter(x=>x&&x.kind==='briefing').map(x=>({title:String(x.title??'').slice(0,120),publishedDate:/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')?x.date:null,sourceUrl:cabinetLink(x.url),stage:'meeting_briefing',actualImplementationVerified:false})).filter(x=>x.title&&x.sourceUrl).slice(0,10);
 const checkedAt=Number.isFinite(Date.parse(raw.fetchedAt||''))?raw.fetchedAt:null;
 const current=raw.ok===true&&items.length>0&&checkedAt&&!raw.stale&&!['stale','revalidating'].includes(raw.cache);
 return {status:current?'source_loaded':items.length?'delayed':'unavailable',checkedAt,items};
}
const TABS=[['overview','종합'],['government','대통령·정부'],['legislation','국회·법령'],['local','지역정책'],['international','국제정책'],['research','연구·평가'],['support','지원사업'],['proposal','정책제안'],['internal','에코디정책']];
const GROUPS={government:['정부'],legislation:['입법'],local:['지역'],international:['국제'],research:['연구','평가'],support:['지원']};
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const headers=(type,extra={})=>({'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','cache-control':'no-store','x-ekodi-route':POLICY_ROUTE,...extra});
const a=(url,label)=>'<a href="'+esc(url)+'" rel="noopener noreferrer">'+esc(label)+'</a>';
function sourceCards(sources){return '<div class="ep-grid">'+sources.map(s=>'<article class="ep-card"><p class="ep-meta">'+esc(s.group)+' · '+(s.checkedDate?'출처 페이지 확인 '+esc(s.checkedDate):'원문 링크 · 자동 수집 미연동')+'</p><h3>'+a(s.url,s.title)+'</h3><p>'+esc(s.scope)+'</p></article>').join('')+'</div>'}
function cabinetCards(c){return '<section><h2>국무회의 브리핑</h2><p class="ep-meta">'+(c.status==='source_loaded'?'원출처 목록 수신':c.status==='delayed'?'수집 지연 · 마지막 정상 목록':'수집 상태 확인 필요')+(c.checkedAt?' · 수집 '+esc(c.checkedAt):'')+'</p>'+ (c.items.length?'<ul class="ep-list">'+c.items.map(x=>'<li>'+a(x.sourceUrl,x.title)+' <small>'+esc(x.publishedDate||'날짜 미확인')+' · 시행 여부 별도 확인</small></li>').join('')+'</ul>':'<p>목록을 불러오지 못했습니다. 공식 원문을 확인해 주세요.</p>')+'<p>'+a('/cabinet','기존 에코디 국무회의 전체 화면')+'</p></section>'}
function videoCard(){return '<section class="ep-card"><p class="ep-meta">공식 발언 · 2026.12.10 공개 · 2026.12.09 촬영</p><h2>'+esc(POLICY_EXAMPLE.title)+'</h2><p>정책 설명 자료입니다. 법령 시행·예산 확정·신청 자격을 증명하지 않습니다.</p><p>'+a(PRIMARY,'청와대 공식 영상·자막')+' · '+a(VIDEO,'이용자가 제공한 유튜브 영상')+'</p></section>'}
export function policyHtml(tab='overview',cabinet={status:'unavailable',items:[]}){
 if(!TABS.some(([id])=>id===tab))tab='overview';
 const nav=TABS.map(([id,label])=>'<a href="/policy?tab='+id+'"'+(id===tab?' aria-current="page"':'')+'>'+label+'</a>').join('');
 const title=TABS.find(([id])=>id===tab)[1];
 let body='';
 if(tab==='overview'||tab==='government')body+=videoCard()+cabinetCards(cabinet);
 if(tab==='overview')body+='<section><h2>정책정보원</h2>'+sourceCards(POLICY_SOURCES)+'</section>';
 else if(GROUPS[tab])body+='<section><h2>'+esc(title)+' 원출처</h2>'+sourceCards(POLICY_SOURCES.filter(s=>GROUPS[tab].includes(s.group)))+'</section>';
 if(tab==='proposal')body+='<section class="ep-card"><h2>정책제안</h2><p>기존 제안서 작성 도구로 이동할 수 있습니다. 정책 신청·민원 제출 자동화는 연결되지 않았습니다.</p>'+a('/proposal/','제안서 작성 도구')+'</section>';
 if(tab==='internal')body+='<section class="ep-card"><h2>에코디 자체 정책</h2><p>공개 정부자료와 별도 관리합니다. 내부 규정·승인·개정 자료는 권한을 확인한 후 제공해야 하며 이 화면에서는 공개하지 않습니다.</p></section>';
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>에코디정책 | '+esc(title)+'</title><link rel="canonical" href="https://ekodi.kr/policy"><link rel="stylesheet" href="/policy/app.css"></head><body><main class="ep-wrap"><header class="ep-hero"><p>EKODI POLICY</p><h1>에코디정책</h1><p>정책을 읽고, 근거를 확인하고, 현장과 연결하다.</p><p class="ep-meta">독립적인 정책정보 안내 · 정부 공식 홈페이지가 아닙니다.</p></header><nav class="ep-tabs" aria-label="정책 메뉴">'+nav+'</nav><h2 class="ep-title">'+esc(title)+'</h2><p class="ep-note">공식 발언·정책 계획·법령·시행·공고·성과는 별개의 근거입니다. 링크 안내는 실제 지원자격이나 정책성과를 검증했다는 의미가 아닙니다.</p>'+body+'<footer class="ep-meta">정치적 중립 · 공개 원문 연결 · 정정 및 최신성 표시 · 개인 정치성향 수집 없음</footer></main></body></html>';
}
const CSS='.ep-wrap{max-width:1120px;margin:0 auto;padding:18px 16px 40px;font-family:system-ui,sans-serif;color:#172a40;line-height:1.55}.ep-hero{background:#17334d;color:#fff;border-radius:14px;padding:22px}.ep-hero h1{font-size:2rem;margin:0}.ep-hero p{margin:.3em 0}.ep-hero .ep-meta{color:#e1e9f2}.ep-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}.ep-tabs a{border:1px solid #b7c5d5;border-radius:8px;padding:8px 12px;color:#15344e;text-decoration:none}.ep-tabs a[aria-current]{background:#17334d;color:#fff}.ep-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px}.ep-card{border:1px solid #cdd8e3;border-radius:10px;padding:14px;background:#fff}.ep-card h3,.ep-card h2{margin:.2em 0}.ep-card p{margin:.4em 0}.ep-meta{color:#4b5f72;font-size:.86rem}.ep-note{border-left:3px solid #496c8e;padding:8px 12px;background:#f1f5f8}.ep-list{padding-left:20px}.ep-list li{margin:.4em 0}.ep-list small{display:block;color:#4b5f72}.ep-wrap a:focus-visible{outline:3px solid #ad6515;outline-offset:3px}.ep-wrap section{margin:15px 0}.ep-wrap footer{margin-top:20px}@media(max-width:760px){.ep-wrap{padding:8px 8px 26px}.ep-hero{padding:14px}.ep-hero h1{font-size:1.55rem}.ep-tabs a{padding:6px 9px;font-size:.9rem}.ep-card{padding:10px}}';
export function isEkodiPolicyPath(path=''){return path===PREFIX||path.startsWith(PREFIX+'/')}
export async function routeEkodiPolicy(request,env,ctx,{loadCabinet=loadCabinetList}={}){
 const u=new URL(request.url),head=request.method==='HEAD';
 if(!isEkodiPolicyPath(u.pathname))return null;
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
 const path=u.pathname.replace(/\/+$/,'');
 if(path===PREFIX+'/app.css')return new Response(head?null:CSS,{headers:headers('text/css; charset=utf-8')});
 if(![PREFIX,PREFIX+'/api/sources',PREFIX+'/api/cabinet'].includes(path))return new Response(head?null:'Not Found',{status:404,headers:headers('text/plain; charset=utf-8')});
 if(path===PREFIX+'/api/sources')return new Response(head?null:JSON.stringify({sources:POLICY_SOURCES,example:POLICY_EXAMPLE,automaticCollection:false}),{headers:headers('application/json; charset=utf-8')});
 const tab=u.searchParams.get('tab')||'overview';let cabinet={status:'unavailable',items:[]};
 if(!head&&(path.endsWith('/api/cabinet')||['overview','government'].includes(tab)))try{cabinet=projectCabinet(await loadCabinet({ctx}))}catch{}
 if(path.endsWith('/api/cabinet'))return new Response(head?null:JSON.stringify(cabinet),{status:head||cabinet.status!=='unavailable'?200:503,headers:headers('application/json; charset=utf-8')});
 return new Response(head?null:policyHtml(tab,cabinet),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}
