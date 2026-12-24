/* EKODI-STATS-001 v3 (2026-12-25, owner: 「에코디통계가 왜 있지? 전체 플랫폼에 적용되지 않게 하고,
   모든 푸터에 링크로 추가해서 클릭 시 보이도록」): the '에코디통계 한눈에' card is never inserted on its own.
   Every public shared footer gets one quiet '에코디통계' link; clicking it opens (and closes) the card.
   Off : data-ekodi-stats="off" (customer subscription sites), private/admin paths, the /stats page itself.
   Data: https://ekodi.kr/stats/api/brief, fetched only after the click (no credentials, failures → /stats page).
   Strict CSP: no inline style, textContent only, one first-party stylesheet loaded on first open. */
(()=>{
'use strict';
if(window.__EKODI_STATS_STRIP_BOOTED)return;window.__EKODI_STATS_STRIP_BOOTED=true;
const VERSION='3',ORIGIN='https://ekodi.kr',API=ORIGIN+'/stats/api/brief',PAGE=ORIGIN+'/stats',ATTR='data-ekodi-stats-strip',LINK='data-ekodi-stats-link',BOX_ID='ekodi-stats-strip';
const PRIVATE=new Set(['admin','auth','api','my','control','work','oauth','mail','messenger','mcp','login','logout','callback','pay','checkout','sign','stats','trend']);
const flag=()=>String(document.documentElement.dataset.ekodiStats||document.body?.dataset?.ekodiStats||'').trim().toLowerCase();
const en=()=>String(document.documentElement.lang||'').toLowerCase().startsWith('en');
function eligible(){
  if(flag()==='off')return false;
  const seg=(location.pathname.split('/').filter(Boolean)[0]||'').toLowerCase();
  return !PRIVATE.has(seg);
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;}
function footer(){return document.querySelector('[data-ekodi-user-ui-footer]')||document.querySelector('footer')||null;}
function linkHost(f){return f.querySelector('.ekodi-user-ui-footer__links')||f;}
function ensureStyle(){
  if(document.querySelector('link[data-ekodi-stats-strip-style]'))return;
  const l=document.createElement('link');l.rel='stylesheet';l.href=ORIGIN+'/shell/stats-strip.css?v='+VERSION;l.dataset.ekodiStatsStripStyle=VERSION;(document.head||document.documentElement).append(l);
}
function buildCard(data){
  const box=el('section','ekodi-stats-strip');box.id=BOX_ID;box.setAttribute(ATTR,'v'+VERSION);box.setAttribute('aria-label',en()?'EKODI Statistics at a glance':'에코디통계 한눈에');
  const head=el('div','ekodi-stats-strip__head');head.append(el('strong','',en()?'EKODI Statistics':'에코디통계 한눈에'));
  const more=el('a','ekodi-stats-strip__more',en()?'More →':'더 보기 →');more.href=data.link||PAGE;head.append(more);box.append(head);
  const grid=el('div','ekodi-stats-strip__grid');
  for(const x of data.items.slice(0,5)){const c=el('div','ekodi-stats-strip__item');c.append(el('span','ekodi-stats-strip__label',en()?x.en:x.ko));
    const v=el('strong','ekodi-stats-strip__value',Number(x.value).toLocaleString('ko-KR',{maximumFractionDigits:2}));v.append(el('small','',x.unit));c.append(v);
    c.append(el('span','ekodi-stats-strip__basis',x.source+' · '+x.basis));grid.append(c);}
  box.append(grid);return box;
}
let loading=false;
function toggle(link){
  const open=document.getElementById(BOX_ID);
  if(open){open.remove();link.setAttribute('aria-expanded','false');return;}
  if(loading)return;loading=true;ensureStyle();
  fetch(API,{credentials:'omit',mode:'cors',cache:'default'}).then(r=>r.ok?r.json():null).then(data=>{
    loading=false;
    if(!data?.ok||!Array.isArray(data.items)||!data.items.length){location.href=PAGE;return;}
    const f=footer();const box=buildCard(data);
    if(f&&f.parentNode)f.parentNode.insertBefore(box,f);else (document.body||document.documentElement).append(box);
    link.setAttribute('aria-expanded','true');
    box.scrollIntoView({block:'nearest',behavior:'smooth'});
  }).catch(()=>{loading=false;location.href=PAGE;});
}
function addLink(){
  if(!eligible()||document.querySelector('a['+LINK+']'))return;
  const f=footer();if(!f)return;
  const a=el('a','ekodi-stats-link',en()?'EKODI Statistics':'에코디통계');
  a.href=PAGE;a.setAttribute(LINK,'v'+VERSION);a.setAttribute('aria-controls',BOX_ID);a.setAttribute('aria-expanded','false');
  a.addEventListener('click',event=>{event.preventDefault();toggle(a);});
  linkHost(f).append(a);
}
function boot(){
  addLink();
  // The shared footer renders and re-renders asynchronously; keep exactly one link without polling.
  if(typeof MutationObserver!=='function'||!document.body)return;
  let queued=false;
  new MutationObserver(()=>{if(queued)return;queued=true;setTimeout(()=>{queued=false;addLink();},120);}).observe(document.body,{childList:true,subtree:true});
}
window.EKODIStatsStrip=Object.freeze({version:VERSION,eligible});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,300),{once:true});else setTimeout(boot,300);
})();
