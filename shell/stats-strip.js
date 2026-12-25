/* EKODI-STATS-001 v4 (2026-12-26 owner revision): 「에코디통계 링크를 UTC 기준 옆 괄호 속으로, 클릭하면 기본통계와
   해당 사이트 관련 통계를 부드러운 팝업으로, 통계를 누르면 새 탭으로 에코디통계 사이트, 통계 밖을 누르면 자동으로 닫히게」.
   v3 (2026-12-25): the card is never inserted on its own — it appears only after the footer link is clicked.
   Link: inside the footer visit note as '(에코디통계)' (the footer marks the spot with [data-ekodi-stats-anchor]);
         pages without a visit note keep the link at the end of the footer links.
   Popup: this site's anonymous visit sessions (today · 7 days · 30 days · last 7 days by day) + the shared basic indicators.
         Every statistic is a link that opens https://ekodi.kr/stats in a new tab. Clicking outside the card, the close
         button or Escape closes it.
   Off : data-ekodi-stats="off" (customer subscription sites), private/admin paths, the /stats page itself.
   Data: https://ekodi.kr/stats/api/brief and the footer's own public visit summary, fetched only after the click
         (no credentials, failures → /stats page). Strict CSP: no inline style, textContent only, one stylesheet. */
(()=>{
'use strict';
if(window.__EKODI_STATS_STRIP_BOOTED)return;window.__EKODI_STATS_STRIP_BOOTED=true;
const VERSION='4',ORIGIN='https://ekodi.kr',API=ORIGIN+'/stats/api/brief',PAGE=ORIGIN+'/stats',ATTR='data-ekodi-stats-strip',LINK='data-ekodi-stats-link',BOX_ID='ekodi-stats-strip',ANCHOR='data-ekodi-stats-anchor';
const PRIVATE=new Set(['admin','auth','api','my','control','work','oauth','mail','messenger','mcp','login','logout','callback','pay','checkout','sign','stats','trend']);
const flag=()=>String(document.documentElement.dataset.ekodiStats||document.body?.dataset?.ekodiStats||'').trim().toLowerCase();
const en=()=>String(document.documentElement.lang||'').toLowerCase().startsWith('en');
let traffic=null;// {scope,data} from the shared footer's visit summary
window.addEventListener('ekodi:footer-traffic-ready',event=>{const d=event?.detail;if(d&&typeof d.scope==='string')traffic={scope:d.scope,data:d.data||null};});
function eligible(){
  if(flag()==='off')return false;
  const seg=(location.pathname.split('/').filter(Boolean)[0]||'').toLowerCase();
  return !PRIVATE.has(seg);
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;}
function footer(){return document.querySelector('[data-ekodi-user-ui-footer]')||document.querySelector('footer')||null;}
function linkHost(f){return f.querySelector('.ekodi-user-ui-footer__links')||f;}
function ensureStyle(){
  if(document.querySelector('link[data-ekodi-stats-strip-style="'+VERSION+'"]'))return;
  const l=document.createElement('link');l.rel='stylesheet';l.href=ORIGIN+'/shell/stats-strip.css?v='+VERSION;l.dataset.ekodiStatsStripStyle=VERSION;(document.head||document.documentElement).append(l);
}
function siteName(){
  const parts=String(document.querySelector('meta[property="og:site_name"]')?.content||document.title||'').split(/\s[|·\-–—]\s/).map(x=>x.trim()).filter(Boolean);
  const t=(en()?parts[parts.length-1]:parts.find(x=>/[가-힣]/.test(x))||parts[parts.length-1])||'';
  return t.slice(0,40)||(en()?'This site':'이 사이트');
}
function statLink(cls,label){const a=el('a',cls);a.href=PAGE;a.target='_blank';a.rel='noopener';a.title=(en()?'Open EKODI Statistics in a new tab':'에코디통계를 새 탭에서 엽니다')+(label?' · '+label:'');return a;}
const level=(v,max)=>v==null||!max?0:Math.max(1,Math.min(10,Math.round(v/max*10)));
function siteSection(data){
  if(data?.status!=='ready')return null;
  const sec=el('section','ekodi-stats-pop__section');
  sec.append(el('h3','ekodi-stats-pop__title',(en()?'Visits · ':'방문 · ')+siteName()));
  const row=statLink('ekodi-stats-pop__visits',en()?'site visits':'사이트 방문');
  for(const [ko,enLabel,m] of [['오늘','Today',data.today],['최근 7일','7 days',data.last7Days],['최근 30일','30 days',data.last30Days]]){
    const c=el('span','ekodi-stats-pop__visit');c.append(el('small','',en()?enLabel:ko),el('strong','',m?.label||'—'));row.append(c);
  }
  sec.append(row);
  const days=Array.isArray(data.recent7)?data.recent7.slice(-7):[];
  if(days.length){
    const max=Math.max(0,...days.map(d=>Number(d.value)||0));
    const chart=statLink('ekodi-stats-pop__bars',en()?'last 7 days':'최근 7일 일별');chart.setAttribute('aria-label',(en()?'Visits by day: ':'일별 방문: ')+days.map(d=>String(d.day).slice(5)+' '+d.label).join(', '));
    for(const d of days){const b=el('span','ekodi-stats-pop__bar');const fill=el('i','lvl-'+level(d.value==null?null:Number(d.value),max)+(d.suppressed?' is-masked':''));fill.title=String(d.day)+' · '+d.label;b.append(fill,el('small','',String(d.day).slice(8)));chart.append(b);}
    sec.append(chart);
  }
  sec.append(el('p','ekodi-stats-pop__note',en()?'Anonymous daily browser sessions (UTC). Small counts are shown as “under 5”.':'익명 브라우저 일일 세션(UTC 기준) · 5 미만은 숨김 표기'));
  return sec;
}
function briefSection(data){
  if(!data?.ok||!Array.isArray(data.items)||!data.items.length)return null;
  const sec=el('section','ekodi-stats-pop__section');
  sec.append(el('h3','ekodi-stats-pop__title',en()?'Basic indicators':'기본 통계'));
  const grid=el('div','ekodi-stats-pop__grid');
  for(const x of data.items.slice(0,6)){
    const c=statLink('ekodi-stats-pop__item',en()?x.en:x.ko);
    c.append(el('span','ekodi-stats-pop__label',en()?x.en:x.ko));
    const v=el('strong','ekodi-stats-pop__value',Number(x.value).toLocaleString('ko-KR',{maximumFractionDigits:2}));v.append(el('small','',x.unit));c.append(v);
    c.append(el('span','ekodi-stats-pop__basis',x.source+' · '+x.basis));grid.append(c);
  }
  sec.append(grid);return sec;
}
let lastFocus=null;
function close(){
  const box=document.getElementById(BOX_ID);if(!box)return;
  box.classList.remove('is-open');document.removeEventListener('keydown',onKey,true);
  document.querySelectorAll('a['+LINK+']').forEach(a=>a.setAttribute('aria-expanded','false'));
  setTimeout(()=>box.remove(),180);
  try{lastFocus?.focus?.({preventScroll:true})}catch{}
}
function onKey(event){if(event.key==='Escape'){event.preventDefault();close();}}
function buildPopup(site,brief){
  const box=el('div','ekodi-stats-pop');box.id=BOX_ID;box.setAttribute(ATTR,'v'+VERSION);
  const card=el('div','ekodi-stats-pop__card');card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label',en()?'EKODI Statistics':'에코디통계');
  const head=el('div','ekodi-stats-pop__head');head.append(el('strong','',en()?'EKODI Statistics':'에코디통계'));
  const x=el('button','ekodi-stats-pop__close','×');x.type='button';x.setAttribute('aria-label',en()?'Close':'닫기');x.addEventListener('click',close);head.append(x);card.append(head);
  if(site)card.append(site);if(brief)card.append(brief);
  const more=statLink('ekodi-stats-pop__more',en()?'all statistics':'전체 통계');more.textContent=en()?'Open EKODI Statistics ↗':'에코디통계에서 더 보기 ↗';card.append(more);
  box.append(card);
  // 통계(카드) 밖을 누르면 닫는다. 카드 안의 통계 링크는 새 탭으로 열리고 팝업은 그대로 둔다.
  box.addEventListener('click',event=>{if(!card.contains(event.target))close();});
  return {box,card};
}
let loading=false;
function toggle(link){
  if(document.getElementById(BOX_ID)){close();return;}
  if(loading)return;loading=true;ensureStyle();lastFocus=link;
  // 바닥글 방문 통계가 이 스크립트보다 먼저 준비됐으면 그 요소에 적힌 범위(사이트)를 그대로 쓴다.
  const scope=traffic?.scope||document.querySelector('[data-ekodi-traffic-scope]')?.dataset.ekodiTrafficScope||'';
  const siteRequest=scope?fetch(scope,{credentials:'omit',mode:'cors',cache:'default'}).then(r=>r.ok?r.json():null).catch(()=>null):Promise.resolve(null);
  Promise.all([fetch(API,{credentials:'omit',mode:'cors',cache:'default'}).then(r=>r.ok?r.json():null).catch(()=>null),siteRequest]).then(([brief,site])=>{
    loading=false;
    const siteSec=siteSection(site),briefSec=briefSection(brief);
    if(!siteSec&&!briefSec){window.open(PAGE,'_blank','noopener');return;}
    const {box,card}=buildPopup(siteSec,briefSec);
    (document.body||document.documentElement).append(box);
    link.setAttribute('aria-expanded','true');document.addEventListener('keydown',onKey,true);
    requestAnimationFrame(()=>{box.classList.add('is-open');try{card.querySelector('.ekodi-stats-pop__close')?.focus({preventScroll:true})}catch{}});
  }).catch(()=>{loading=false;window.open(PAGE,'_blank','noopener');});
}
function makeLink(){
  const a=el('a','ekodi-stats-link',en()?'EKODI Statistics':'에코디통계');
  a.href=PAGE;a.setAttribute(LINK,'v'+VERSION);a.setAttribute('aria-controls',BOX_ID);a.setAttribute('aria-expanded','false');a.setAttribute('aria-haspopup','dialog');
  a.addEventListener('click',event=>{event.preventDefault();toggle(a);});
  return a;
}
function addLink(){
  if(!eligible())return;
  const anchor=document.querySelector('['+ANCHOR+']');
  let a=document.querySelector('a['+LINK+']');
  if(anchor){
    // 방문 통계 줄 「익명 세션 · UTC 기준 (에코디통계)」: 괄호와 함께 그 자리에 한 번만 둔다.
    if(a&&anchor.contains(a))return;
    a?.remove();a=makeLink();a.classList.add('ekodi-stats-link--inline');
    anchor.replaceChildren(document.createTextNode(' ('),a,document.createTextNode(')'));
    return;
  }
  if(a)return;
  const f=footer();if(!f)return;
  linkHost(f).append(makeLink());
}
function boot(){
  addLink();
  // The shared footer renders and re-renders asynchronously; keep exactly one link without polling.
  if(typeof MutationObserver!=='function'||!document.body)return;
  let queued=false;
  new MutationObserver(()=>{if(queued)return;queued=true;setTimeout(()=>{queued=false;addLink();},120);}).observe(document.body,{childList:true,subtree:true});
}
window.EKODIStatsStrip=Object.freeze({version:VERSION,eligible,close});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,300),{once:true});else setTimeout(boot,300);
})();
