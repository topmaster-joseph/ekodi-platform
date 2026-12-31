// EKODI-CONSTITUTION-AI-001: ekodi.kr/constitution — 쉬운 헌법, 에코디헌법AI 안내, 사이트별 적용 현황.
// 공개·읽기 전용. 질문은 브라우저 안에서만 처리하고 보내거나 저장하지 않는다. 유료 AI를 부르지 않는다.
import { ARTICLES, CHECKS, CONSTITUTION_SOURCE_URL, GUIDE_VERSION, PILLARS, PREAMBLE } from './constitution-ai-catalog.js';
const PREFIX='/constitution';
export const CONSTITUTION_SNAPSHOT_KEY='constitution/site-application.json';
const SCHEMA='ekodi-constitution-ai/1';
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const GUARD={auto:'매일 공개 화면에서 점검',code:'코드 자동검사로 보호',human:'사람의 승인으로 보호'};
const STATUS={pass:'지킴',fix:'고칠 점',unknown:'확인 필요'};
export function isConstitutionPath(p=''){return p===PREFIX||p.startsWith(PREFIX+'/')}
const headers=(type,extra={})=>({'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':'constitution','cache-control':'public, max-age=300',...extra});

export async function readConstitutionSnapshot(env){
  try{const o=await env?.TREND_SNAPSHOTS?.get(CONSTITUTION_SNAPSHOT_KEY);if(!o)return null;const j=await o.json();return j?.schema===SCHEMA&&Array.isArray(j.sites)&&j.summary?j:null}catch{return null}
}
const kst=iso=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,16).replace('T',' '):'확인 필요'};
function siteRows(s){
  return s.sites.map(x=>{
    const list=Object.keys(CHECKS).map(k=>[k,x.checks?.[k]||{status:'unknown',note:''}]);
    const n=st=>list.filter(([,c])=>c.status===st).length,worst=n('fix')?'fix':n('unknown')?'unknown':'pass';
    return `<details class="cs-site" data-site-name="${esc(x.name)}" data-state="${worst}" data-pass="${n('pass')}" data-fix="${n('fix')}" data-unknown="${n('unknown')}"><summary><b>${esc(x.name)}</b><span class="cs-badge ${worst}">${n('fix')?`고칠 점 ${n('fix')}`:n('unknown')?`지킴 ${n('pass')} · 확인 필요 ${n('unknown')}`:'모두 지킴'}</span></summary><ul>${list.map(([k,c])=>{const st=STATUS[c.status]?c.status:'unknown';return `<li><span class="cs-badge ${st}">${STATUS[st]}</span><span>${esc(CHECKS[k].label)}${c.note?`<small>${esc(c.note)}</small>`:''}</span></li>`}).join('')}</ul><a href="${esc(x.path)}">사이트 열기</a></details>`}).join('');
}
export function constitutionHtml(s=null,now=Date.now()){
  const stale=s&&now-Date.parse(s.generatedAt)>3*86400000;
  const articles=ARTICLES.map((a,i)=>`<article class="cs-article" id="a-${a.id}" data-keywords="${esc(a.keywords)}"><h3><span>${i+1}</span>${esc(a.title)}</h3><p class="cs-text">${esc(a.text)}</p><p class="cs-ex">예: ${esc(a.example)}</p><p class="cs-src">원문 §${esc(a.source)} · ${GUARD[a.guard]}</p></article>`).join('');
  const status=s?`<div class="cs-stats"><p><b>${s.summary.sites}</b>점검한 사이트</p><p><b>${s.summary.pass}</b>지킴</p><p><b>${s.summary.fix}</b>고칠 점</p><p><b>${s.summary.unknown}</b>확인 필요</p></div>
<p class="cs-note">${kst(s.generatedAt)} (한국시간) 점검 · 각 사이트 첫 화면을 로그인 없이 살핀 결과입니다. 로그인한 뒤의 화면은 포함하지 않습니다.${stale?' <strong>사흘 넘게 새 점검이 없어 지금과 다를 수 있습니다.</strong>':''}</p>
<p class="cs-note">고칠 점은 에코디헌법AI가 그 사이트의 사이트AI에게 수리작업으로 넘기고, 다음 점검에서 해결을 확인합니다.</p>
<label class="cs-filter"><input type="checkbox" id="onlyFix"> 고칠 점만 보기</label><div class="cs-sites">${siteRows(s)}</div>`:'<p class="cs-empty">첫 점검 결과를 기다리고 있습니다. 점검이 끝나기 전에는 지켜지고 있다고 표시하지 않습니다.</p>';
  const drift=s&&s.guideCurrent===false?`<p class="cs-warn">헌법 원문이 v${esc(s.constitutionVersion)}로 바뀌어 쉬운 풀이를 맞추는 중입니다. 다른 점이 있으면 원문이 우선합니다.</p>`:'';
  const history=s?.amendments?.length?`<ul class="cs-history">${s.amendments.map(a=>`<li><b>v${esc(a.version)}</b> <a href="https://github.com/topmaster-joseph/ekodi-platform/blob/main/governance/amendments/${encodeURIComponent(a.file)}">${esc(a.date)} 개정 기록</a></li>`).join('')}</ul>`:'<p><a href="https://github.com/topmaster-joseph/ekodi-platform/tree/main/governance/amendments">개정 기록 전체 보기</a></p>';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>에코디헌법 — 에코디가 지키는 약속</title><meta name="description" content="에코디의 모든 사이트가 함께 지키는 약속을 쉬운 말로 풀고, 사이트별로 지켜지는지 보여 드립니다."><link rel="canonical" href="https://ekodi.kr/constitution"><link rel="stylesheet" href="${PREFIX}/app.css"></head><body><main class="cs-wrap" id="constitutionPage">
<header class="cs-hero"><h1>에코디가 지키는 약속</h1><p>에코디의 모든 사이트는 하나의 헌법을 따릅니다.</p></header>
<nav class="cs-tabs" aria-label="에코디헌법 메뉴"><a href="#easy">쉬운 헌법</a><a href="#ask">헌법AI에게 묻기</a><a href="#sites">사이트별 적용</a><a href="#source">원문·개정</a></nav>
<section id="easy" class="cs-panel"><h2>쉬운 헌법</h2>${drift}<details class="cs-preamble"><summary>헌법 전문 읽기</summary>${PREAMBLE.map(p=>`<p>${esc(p)}</p>`).join('')}</details><div class="cs-pillars">${PILLARS.map(p=>`<div><b>${p.name}</b><span>${p.plain}</span><p>${p.means}</p></div>`).join('')}</div><div class="cs-articles">${articles}</div></section>
<section id="ask" class="cs-panel"><h2>에코디헌법AI에게 묻기</h2><p>궁금한 점을 적으면 관련된 조항을 찾아 쉬운 말로 알려 드립니다. 사이트 이름을 적으면 그 사이트의 점검 결과도 보여 드립니다.</p>
<div class="cs-ask"><label for="q">질문</label><input id="q" type="text" maxlength="200" autocomplete="off" placeholder="내 연락처가 다른 사이트에 넘어가나요?"><button id="askBtn" type="button">묻기</button></div>
<div class="cs-samples"><button type="button">구독을 끊으면 어떻게 되나요?</button><button type="button">AI가 마음대로 결정하나요?</button><button type="button">에코디교회는 잘 지키고 있나요?</button></div>
<div id="answer" aria-live="polite"></div><noscript><p>질문 기능에는 자바스크립트가 필요합니다. 쉬운 헌법에서 직접 찾아보실 수 있습니다.</p></noscript>
<p class="cs-note">헌법에 적힌 내용만 찾아 답하며, 없는 내용은 없다고 말합니다. 질문은 이 기기 안에서만 처리하고 보내거나 저장하지 않습니다. 법률 자문이 아닙니다.</p></section>
<section id="sites" class="cs-panel"><h2>사이트별 적용</h2>${status}</section>
<section id="source" class="cs-panel"><h2>원문과 개정 기록</h2><p>효력은 원문에 있습니다. 쉬운 헌법은 v${GUIDE_VERSION}을 풀어 쓴 안내입니다.</p><p><a class="cs-button" href="${CONSTITUTION_SOURCE_URL}">헌법 원문 읽기</a></p><h3>최근 개정</h3>${history}<h3>헌법AI가 할 수 없는 일</h3><p>에코디헌법AI는 살피고, 안내하고, 수리작업을 요청합니다. 헌법을 고치거나 권한을 늘리지 못합니다. 개정은 최고관리자의 승인으로만 이루어집니다.</p></section>
</main><script src="${PREFIX}/app.js" defer></script></body></html>`;
}

// 검색 점수: 조항의 낱말이 질문에 들어 있거나, 질문의 어간이 조항에 들어 있으면 오른다.
export const CONSTITUTION_JS=`(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const el=(t,x,c)=>{const n=document.createElement(t);if(x!=null)n.textContent=x;if(c)n.className=c;return n};
const panels=$$('.cs-panel'),tabs=$$('.cs-tabs a');
const show=id=>{const target=panels.some(p=>p.id===id)?id:'easy';panels.forEach(p=>{p.hidden=p.id!==target});tabs.forEach(a=>{const on=a.hash==='#'+target;a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')})};
const fromHash=()=>{const id=location.hash.slice(1),art=id.startsWith('a-')&&document.getElementById(id);show(art?'easy':id);if(art)art.scrollIntoView({block:'center'})};
tabs.forEach(a=>a.addEventListener('click',e=>{e.preventDefault();history.replaceState(null,'',a.hash);show(a.hash.slice(1))}));
addEventListener('hashchange',fromHash);fromHash();
const norm=s=>String(s).toLowerCase().replace(/[^0-9a-z가-힣 ]/g,' ').replace(/\\s+/g,' ').trim();
const STOP=new Set(['에코디','에코디는','사이트','사이트는','어떻게','되나요','있나요','하나요','무엇','정말','제가','저는','다른','나요','인가요','지키고','마음대로']);
const score=(q,a)=>{const flat=q.replace(/ /g,''),words=q.split(' ').filter(w=>w.length>1&&!STOP.has(w));let n=0;for(const k of a.dataset.keywords.split(' '))if(flat.includes(k))n+=3;const body=norm($('h3',a).textContent+' '+$('.cs-text',a).textContent);for(const w of words){const stem=w.length>2?w.slice(0,-1):w;if(body.includes(stem))n+=1}return n};
const siteFor=q=>{const flat=q.replace(/ /g,'');return $$('.cs-site').filter(d=>{const name=norm(d.dataset.siteName).replace(/ /g,'');return name.length>2&&flat.includes(name)}).sort((a,b)=>b.dataset.siteName.length-a.dataset.siteName.length)[0]};
const ask=text=>{const box=$('#answer'),q=norm(text);box.replaceChildren();if(!q){box.append(el('p','질문을 적어 주세요.'));return}
const site=siteFor(q);if(site){const d=site.dataset,c=el('div',null,'cs-answer');c.append(el('h3',d.siteName),el('p',(d.fix!=='0'?'고칠 점이 '+d.fix+'건 있어 수리작업을 요청하는 대상입니다.':'공개 첫 화면에서 고칠 점은 찾지 못했습니다.')+' 지킴 '+d.pass+', 확인 필요 '+d.unknown+'입니다.'));const b=el('button','점검 내용 보기');b.type='button';b.addEventListener('click',()=>{$('#onlyFix').checked=false;filter();history.replaceState(null,'','#sites');show('sites');site.open=true;site.scrollIntoView({block:'center'})});c.append(b);box.append(c)}
const hits=$$('.cs-article').map(a=>({a,n:score(q,a)})).filter(x=>x.n>=(site?3:2)).sort((x,y)=>y.n-x.n).slice(0,2);
for(const {a} of hits){const c=el('div',null,'cs-answer'),h=$('h3',a).cloneNode(true);$('span',h).remove();c.append(el('h3',h.textContent),el('p',$('.cs-text',a).textContent),el('p',$('.cs-ex',a).textContent,'cs-ex'),el('p',$('.cs-src',a).textContent,'cs-src'));box.append(c)}
if(!site&&!hits.length)box.append(el('p','헌법에서 이 질문에 맞는 조항을 찾지 못했습니다. 다른 낱말로 물어보시거나, 화면의 「도움」 버튼으로 의견을 남겨 주세요.'))};
const input=$('#q');$('#askBtn').addEventListener('click',()=>ask(input.value));input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)ask(input.value)});
$$('.cs-samples button').forEach(b=>b.addEventListener('click',()=>{input.value=b.textContent;ask(input.value)}));
const only=$('#onlyFix'),filter=()=>$$('.cs-site').forEach(d=>{d.hidden=only.checked&&d.dataset.state!=='fix'});if(only)only.addEventListener('change',filter);
})();`;

export const CONSTITUTION_CSS=`.cs-wrap{max-width:1040px;margin:0 auto;padding:14px 14px 40px;color:#1c2b2a;font-family:system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;line-height:1.5;word-break:keep-all;overflow-wrap:break-word}.cs-wrap [hidden]{display:none!important}
.cs-hero{background:#12403c;color:#fff;border-radius:12px;padding:26px 22px}.cs-hero h1{margin:0;font-size:1.9rem;line-height:1.25;color:#fff}.cs-hero p{margin:6px 0 0;color:#d5e6e1}
.cs-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:10px 0}.cs-tabs a{display:flex;align-items:center;justify-content:center;min-height:44px;padding:4px 6px;text-align:center;border:1px solid #b9cbc6;border-radius:8px;color:#12403c;background:#fff;text-decoration:none;font-weight:600}.cs-tabs a.on{background:#12403c;color:#fff;border-color:#12403c}
.cs-panel h2{margin:14px 0 8px;font-size:1.3rem}.cs-panel h3{margin:14px 0 4px;font-size:1.05rem}.cs-panel p{margin:4px 0}.cs-panel a{color:#0c5f56}
.cs-pillars{display:grid;grid-template-columns:repeat(4,1fr);border-top:2px solid #12403c;border-bottom:1px solid #cfdcd8;margin-bottom:12px}.cs-pillars div{padding:10px 12px;border-left:1px solid #cfdcd8}.cs-pillars div:first-child{border-left:0}.cs-pillars b{display:block;font-size:1.1rem;color:#12403c}.cs-pillars span{font-weight:600;font-size:.92rem}.cs-pillars p{font-size:.9rem;color:#4a5b58}
.cs-preamble{border:1px solid #cfdcd8;border-radius:8px;padding:0 14px;margin:0 0 10px}.cs-preamble summary{min-height:44px;display:flex;align-items:center;font-weight:600;color:#12403c;cursor:pointer}.cs-preamble p{margin:0 0 10px}
.cs-articles{display:grid;grid-template-columns:repeat(2,1fr);gap:0 26px}.cs-article{padding:10px 0;border-bottom:1px solid #dbe5e2;scroll-margin-top:90px}.cs-article h3{margin:0 0 4px;display:flex;gap:8px}.cs-article h3 span{color:#a4532a;min-width:1.2em}.cs-ex{color:#4a5b58;font-size:.94rem}.cs-src,.cs-note{color:#5c6d69;font-size:.85rem}
.cs-ask{display:grid;grid-template-columns:1fr auto;gap:6px;margin:10px 0}.cs-ask label{grid-column:1/-1;font-weight:600}.cs-ask input{min-width:0;min-height:46px;padding:0 12px;border:1px solid #8ea6a0;border-radius:8px;font:inherit}.cs-ask button,.cs-answer button,.cs-button{min-height:44px;padding:0 18px;border:0;border-radius:8px;background:#12403c;color:#fff!important;font:inherit;font-weight:600;cursor:pointer}.cs-button{display:inline-flex;align-items:center;text-decoration:none}
.cs-samples{display:flex;flex-wrap:wrap;gap:6px}.cs-samples button{min-height:40px;padding:4px 12px;border:1px solid #b9cbc6;border-radius:8px;background:#fff;color:#12403c;font:inherit;font-size:.92rem;cursor:pointer}#answer{margin:10px 0}.cs-answer{background:#eef5f2;border-radius:10px;padding:12px 14px;margin:8px 0}.cs-answer h3{margin:0 0 4px}
.cs-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.cs-stats p{margin:0;padding:8px;background:#eef5f2;border-radius:8px;text-align:center;font-size:.88rem}.cs-stats b{display:block;font-size:1.5rem;color:#12403c}
.cs-filter{display:flex;align-items:center;gap:8px;min-height:44px;font-weight:600}.cs-filter input{width:20px;height:20px}.cs-sites{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;align-items:start}.cs-site{border:1px solid #d3dfdc;border-radius:8px;padding:0 12px;background:#fff}.cs-site summary{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:46px;cursor:pointer;list-style:none}.cs-site summary::-webkit-details-marker{display:none}.cs-site ul{list-style:none;margin:0;padding:0}.cs-site li{display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-top:1px solid #e6eeeb}.cs-site li small{display:block;color:#5c6d69}.cs-site>a{display:inline-block;padding:10px 0}
.cs-badge{flex:none;font-size:.8rem;font-weight:600;border-radius:6px;padding:2px 8px;background:#e8eeec;color:#40514e}.cs-badge.pass{background:#dcefe6;color:#14573f}.cs-badge.fix{background:#fbe3d6;color:#8a3510}.cs-empty,.cs-warn{background:#fdf3e2;border-radius:8px;padding:12px}.cs-history{margin:4px 0;padding-left:1.1em}
.cs-wrap a:focus-visible,.cs-wrap button:focus-visible,.cs-wrap input:focus-visible,.cs-wrap summary:focus-visible{outline:3px solid #d98a4e;outline-offset:2px}
@media (max-width:720px){.cs-wrap{padding:8px 8px 28px}.cs-hero{padding:18px 14px}.cs-hero h1{font-size:1.5rem}.cs-tabs{grid-template-columns:repeat(2,1fr)}.cs-pillars{grid-template-columns:repeat(2,1fr)}.cs-pillars div:nth-child(3){border-left:0}.cs-pillars div:nth-child(n+3){border-top:1px solid #cfdcd8}.cs-articles,.cs-sites{grid-template-columns:1fr}.cs-stats p{padding:6px 2px;font-size:.8rem}}`;

export async function routeConstitution(request,env){
  const url=new URL(request.url);if(!isConstitutionPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
  const head=request.method==='HEAD',path=url.pathname.replace(/\/+$/,'')||PREFIX;
  if(path===PREFIX+'/app.css')return new Response(head?null:CONSTITUTION_CSS,{headers:headers('text/css; charset=utf-8')});
  if(path===PREFIX+'/app.js')return new Response(head?null:CONSTITUTION_JS,{headers:headers('text/javascript; charset=utf-8')});
  if(path!==PREFIX)return Response.redirect(new URL(PREFIX,url).toString(),302);
  return new Response(head?null:constitutionHtml(await readConstitutionSnapshot(env)),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}
